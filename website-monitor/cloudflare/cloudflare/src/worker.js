/**
 * Website Monitor pe Cloudflare Workers — intrarea: autentificare, rutele panoului și cron-ul.
 * Autor: Călin Cătălin Alexandru (z3r001) | c4talin+github.io@googlemail.com | https://tulceni.ro
 *
 * Tot ce ține de date stă într-un singur Durable Object („Monitor”): o singură instanță în toată
 * lumea, cu stocare tranzacțională. Worker-ul doar îi pasează cererile și bătăile cron-ului.
 *
 * Ce trebuie setat (wrangler secret put …):
 *   ADMIN_PASSWORD   parola panoului (minimum 12 caractere)
 *   SESSION_SECRET   o cheie lungă, aleatoare, pentru cookie-ul de sesiune (opțională, dar recomandată)
 * Variabile (wrangler.toml):
 *   OWNER_EMAIL      adresa ta; e destinatarul implicit al e-mailurilor
 *   MAIL_FROM        expeditorul, pe un domeniu adăugat în Cloudflare Email Service (doar dacă vrei e-mail)
 */
import { DurableObject } from "cloudflare:workers";
import { RT, bindRuntime, triggerDue, finishHtml, hmacSha256 } from "./gas-runtime.js";
import * as app from "../dist/app.js";

const SESSION_COOKIE = "wm_session";
const SESSION_DAYS = 30;
const LOGIN_WINDOW_MS = 15 * 60000;
const LOGIN_MAX_FAILS = 5;
const MAX_API_BODY = 256 * 1024;

const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");

/** Comparare în timp constant: o parolă greșită nu trebuie să se ghicească după cât durează răspunsul. */
function sameText(a, b) {
  const x = String(a);
  const y = String(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x.charCodeAt(i) || 0) ^ (y.charCodeAt(i) || 0);
  return diff === 0;
}

function sessionKey(env) {
  return String(env.SESSION_SECRET || `wm-session:${env.ADMIN_PASSWORD || ""}`);
}

function makeSession(env, nowMs) {
  const exp = nowMs + SESSION_DAYS * 86400000;
  return `v1.${exp}.${hex(hmacSha256(`session:${exp}`, sessionKey(env)))}`;
}

function validSession(env, value, nowMs) {
  const m = /^v1\.(\d{13})\.([0-9a-f]{64})$/.exec(String(value || ""));
  if (!m || Number(m[1]) < nowMs) return false;
  return sameText(m[2], hex(hmacSha256(`session:${m[1]}`, sessionKey(env))));
}

function readCookie(request, name) {
  const raw = request.headers.get("Cookie") || "";
  for (const part of raw.split(/;\s*/)) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i) === name) return decodeURIComponent(part.slice(i + 1));
  }
  return "";
}

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Cache-Control": "no-store"
};

function respond(body, status, type, extra) {
  return new Response(body, { status, headers: Object.assign({ "Content-Type": type }, SECURITY_HEADERS, extra || {}) });
}

const json = (obj, status = 200) => respond(JSON.stringify(obj), status, "application/json; charset=utf-8");

const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function loginPage(lang, message) {
  const ro = lang === "ro";
  const text = ro
    ? { title: "Intră în Website Monitor", label: "Parola", button: "Intră", note: "Parola e cea pusă cu wrangler secret put ADMIN_PASSWORD." }
    : { title: "Sign in to Website Monitor", label: "Password", button: "Sign in", note: "The password is the one set with wrangler secret put ADMIN_PASSWORD." };
  return `<!DOCTYPE html>
<html lang="${ro ? "ro" : "en"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(text.title)}</title>
<style>
  body { margin: 0; font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; background: #F1F4F8; color: #111; }
  main { max-width: 420px; margin: 12vh auto; background: #fff; border: 1px solid #D5D8DD; border-radius: 12px; padding: 28px; }
  h1 { font-size: 1.4rem; margin: 0 0 18px; }
  label { display: block; font-weight: bold; margin-bottom: 6px; }
  input { width: 100%; box-sizing: border-box; font-size: 1rem; padding: 10px 12px; border: 2px solid #6B7280; border-radius: 8px; }
  button { margin-top: 16px; font-size: 1rem; font-weight: bold; color: #fff; background: #0B57D0; border: 0; border-radius: 8px; padding: 12px 20px; cursor: pointer; }
  :focus-visible { outline: 3px solid #C65400; outline-offset: 2px; }
  #msg { color: #A30000; min-height: 1.4em; margin: 12px 0 0; }
  .note { color: #4B5563; font-size: 0.9rem; margin-top: 18px; }
</style>
</head>
<body>
<main>
  <h1>${escapeHtml(text.title)}</h1>
  <form method="post" action="/login">
    <label for="password">${escapeHtml(text.label)}</label>
    <input id="password" name="password" type="password" autocomplete="current-password" required autofocus aria-describedby="msg">
    <button type="submit">${escapeHtml(text.button)}</button>
    <p id="msg" role="alert">${message ? escapeHtml(message) : ""}</p>
  </form>
  <p class="note">${escapeHtml(text.note)}</p>
</main>
</body>
</html>`;
}

/**
 * google.script.run pe Cloudflare: aceeași formă (withSuccessHandler, withFailureHandler, metoda),
 * dar apelul pleacă la /api. Antetul X-WM-Request obligă browserul la o cerere „preflight”, deci o
 * pagină străină nu poate trimite comenzi în numele tău chiar dacă ai cookie-ul.
 */
const CLIENT_SHIM = `<script>
(function () {
  "use strict";
  window.WM_PLATFORM = "workers";
  function call(method, args, ok, bad) {
    fetch("/api", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "X-WM-Request": "1" }, body: JSON.stringify({ m: method, a: args }) })
      .then(function (r) {
        if (r.status === 401) { window.location.href = "/login"; throw new Error("Session expired"); }
        return r.json();
      })
      .then(function (o) { if (o.ok) ok(o.v); else bad(new Error(o.e || "Error")); })
      .catch(function (e) { bad(e); });
  }
  function runner() {
    var ok = function () {}, bad = function (e) { console.error(e); };
    var r = new Proxy({}, { get: function (_, k) {
      if (k === "withSuccessHandler") return function (f) { ok = f; return r; };
      if (k === "withFailureHandler") return function (f) { bad = f; return r; };
      if (k === "withUserObject") return function () { return r; };
      return function () { call(String(k), Array.prototype.slice.call(arguments), ok, bad); };
    } });
    return r;
  }
  window.google = { script: { get run() { return runner(); }, host: { close: function () {} } } };
  // Google Calendar nu există pe Cloudflare: scoatem grupa „Istoricul incidentelor” și renumerotăm pașii.
  document.addEventListener("DOMContentLoaded", function () {
    var hist = document.getElementById("grp-history");
    if (hist) {
      hist.hidden = true;
      var link = document.querySelector('.cfg-nav a[href="#grp-history"]');
      if (link) link.parentNode.removeChild(link);
      var n = 1;
      document.querySelectorAll(".cfg-group").forEach(function (g) { if (!g.hidden) { var s = g.querySelector(".cfg-step"); if (s) s.textContent = String(n++); } });
    }
    var actions = document.querySelector(".actions-group");
    if (actions) {
      var out = document.createElement("a");
      out.href = "/logout";
      out.className = "btn btn-sm";
      out.textContent = document.documentElement.lang === "ro" ? "Ieșire" : "Sign out";
      actions.appendChild(out);
    }
  });
})();
</script>`;

function injectShim(html) {
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, m => `${m}\n${CLIENT_SHIM}`) : CLIENT_SHIM + html;
}

export class Monitor extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    bindRuntime(ctx, env);
  }

  currentLang() {
    try { return app.getLanguage(); } catch (_) { return "en"; }
  }

  loginBlocked(nowMs) {
    const rec = this.ctx.storage.kv.get("sys:login") || { fails: 0, since: nowMs };
    if (nowMs - rec.since > LOGIN_WINDOW_MS) return false;
    return rec.fails >= LOGIN_MAX_FAILS;
  }

  noteLogin(ok, nowMs) {
    if (ok) {
      this.ctx.storage.kv.delete("sys:login");
      return;
    }
    const rec = this.ctx.storage.kv.get("sys:login") || { fails: 0, since: nowMs };
    if (nowMs - rec.since > LOGIN_WINDOW_MS) { rec.fails = 0; rec.since = nowMs; }
    rec.fails++;
    this.ctx.storage.kv.put("sys:login", rec);
  }

  async fetch(request) {
    const url = new URL(request.url);
    const nowMs = Date.now();
    RT.origin = this.env.PUBLIC_URL ? String(this.env.PUBLIC_URL).replace(/\/+$/, "") : url.origin;
    RT.activeEmail = "";
    const lang = this.currentLang();

    if (url.pathname === "/health") return respond("ok", 200, "text/plain; charset=utf-8");

    if (!this.env.ADMIN_PASSWORD || String(this.env.ADMIN_PASSWORD).length < 12) {
      return respond("ADMIN_PASSWORD is missing or shorter than 12 characters. Set it with: wrangler secret put ADMIN_PASSWORD", 503, "text/plain; charset=utf-8");
    }

    if (url.pathname === "/login") {
      if (request.method === "GET") return respond(loginPage(lang, ""), 200, "text/html; charset=utf-8");
      if (request.method !== "POST") return respond("Method not allowed", 405, "text/plain");
      if (this.loginBlocked(nowMs)) {
        return respond(loginPage(lang, lang === "ro" ? "Prea multe încercări. Mai încearcă peste 15 minute." : "Too many attempts. Try again in 15 minutes."), 429, "text/html; charset=utf-8");
      }
      const form = await request.formData().catch(() => null);
      const given = form ? String(form.get("password") || "") : "";
      // Comparăm amprentele, nu textele: lungimea parolei adevărate nu se scurge prin timp.
      const ok = sameText(hex(hmacSha256(given, sessionKey(this.env))), hex(hmacSha256(String(this.env.ADMIN_PASSWORD), sessionKey(this.env))));
      this.noteLogin(ok, nowMs);
      if (!ok) return respond(loginPage(lang, lang === "ro" ? "Parolă greșită." : "Wrong password."), 401, "text/html; charset=utf-8");
      const cookie = `${SESSION_COOKIE}=${makeSession(this.env, nowMs)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_DAYS * 86400}`;
      return respond("", 303, "text/plain", { Location: "/", "Set-Cookie": cookie });
    }

    if (url.pathname === "/logout") {
      return respond("", 303, "text/plain", { Location: "/login", "Set-Cookie": `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0` });
    }

    const authed = validSession(this.env, readCookie(request, SESSION_COOKIE), nowMs);
    if (!authed) {
      if (url.pathname === "/api") return json({ ok: false, e: "Not signed in" }, 401);
      return respond("", 303, "text/plain", { Location: "/login" });
    }
    RT.activeEmail = String(this.env.OWNER_EMAIL || "owner@website-monitor.local");

    if (url.pathname === "/api") {
      if (request.method !== "POST") return json({ ok: false, e: "Method not allowed" }, 405);
      if (request.headers.get("X-WM-Request") !== "1") return json({ ok: false, e: "Missing X-WM-Request header" }, 403);
      const raw = await request.text();
      if (raw.length > MAX_API_BODY) return json({ ok: false, e: "Request too large" }, 413);
      let body;
      try { body = JSON.parse(raw); } catch (_) { return json({ ok: false, e: "Bad JSON" }, 400); }
      const method = String(body && body.m || "");
      const args = Array.isArray(body && body.a) ? body.a.slice(0, 5) : [];
      if (!app.API_METHODS.includes(method) || typeof app[method] !== "function") return json({ ok: false, e: `Unknown method ${method}` }, 404);
      try {
        const value = await app[method](...args);
        return json({ ok: true, v: value === undefined ? null : value });
      } catch (err) {
        return json({ ok: false, e: String(err && err.message ? err.message : err) });
      }
    }

    if (url.pathname === "/" && request.method === "GET") {
      const out = app.doGet({ parameter: Object.fromEntries(url.searchParams) });
      return respond(injectShim(finishHtml(out)), 200, "text/html; charset=utf-8");
    }

    return respond("Not found", 404, "text/plain; charset=utf-8");
  }

  /** Bătaia cron-ului: rulează tura doar dacă trigger-ul cerut din panou e pornit și e momentul. */
  async tick(nowMs) {
    RT.origin = this.env.PUBLIC_URL ? String(this.env.PUBLIC_URL).replace(/\/+$/, "") : RT.origin;
    RT.activeEmail = "";
    const rec = triggerDue(nowMs || Date.now());
    if (!rec) return { ran: false };
    const d = new Date();
    await app.executeBatch({ authMode: "FULL", triggerUid: rec.id, minute: d.getUTCMinutes(), hour: d.getUTCHours(), year: d.getUTCFullYear(), timezone: "UTC" });
    return { ran: true };
  }
}

function monitorStub(env) {
  return env.MONITOR.get(env.MONITOR.idFromName("website-monitor"));
}

export default {
  async fetch(request, env) {
    return monitorStub(env).fetch(request);
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(monitorStub(env).tick(event.scheduledTime));
  }
};
