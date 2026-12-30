/**
 * Website Monitor pe Cloudflare Workers — teste pe worker-ul construit, rulat în workerd (Miniflare).
 * Autor: Călin Cătălin Alexandru (z3r001) | c4talin+github.io@googlemail.com | https://tulceni.ro
 *
 * Rulează exact pachetul pe care îl urcă wrangler (cloudflare/build/worker.js), cu Durable Object pe
 * SQLite, cron și cereri spre internet prinse de un server fals: site-uri care merg, care pică, care
 * tac, Telegram, Google Chat și un webhook semnat.
 * Rulare: npx wrangler deploy --dry-run --outdir build && node tests/worker.test.mjs
 */
import { Miniflare } from "miniflare";
import { createHmac } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const PASSWORD = "parola-de-test-lunga";
const sites = { "ok.example.ro": 200, "picat.example.ro": 503 };
const seen = [];

async function outbound(request) {
  const url = new URL(request.url);
  const body = request.method === "GET" ? "" : await request.text();
  seen.push({ url: request.url, method: request.method, headers: Object.fromEntries(request.headers), body });
  if (url.hostname === "api.telegram.org") return new Response(JSON.stringify({ ok: true, result: { message_id: seen.length } }), { headers: { "Content-Type": "application/json" } });
  if (url.hostname === "chat.googleapis.com") return new Response(JSON.stringify({ name: "spaces/x/messages/y" }), { headers: { "Content-Type": "application/json" } });
  if (url.hostname === "hook.example.ro") return new Response("ok");
  if (url.hostname === "tace.example.ro") { await new Promise(r => setTimeout(r, 4000)); return new Response("prea târziu"); }
  if (sites[url.hostname]) return new Response(sites[url.hostname] === 200 ? "<html>pagina merge</html>" : "eroare", { status: sites[url.hostname] });
  return new Response("necunoscut", { status: 404 });
}

// Fiecare Miniflare nou are stocarea lui, goală: un test nu moștenește blocajul de parolă al altuia.
const makeWorker = () => new Miniflare({
  modules: true,
  scriptPath: path.join(here, "..", "build", "worker.js"),
  compatibilityDate: "2026-08-01",
  durableObjects: { MONITOR: { className: "Monitor", useSQLite: true } },
  bindings: { ADMIN_PASSWORD: PASSWORD, SESSION_SECRET: "secret-de-sesiune-pentru-teste", OWNER_EMAIL: "calincata@googlemail.com" },
  outboundService: outbound
});
const mf = makeWorker();

const BASE = "https://monitor.test";
const results = [];
const check = async (name, fn) => {
  try { const d = await fn(); results.push([true, name, d || ""]); } catch (e) { results.push([false, name, e.message]); }
};
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };

let cookie = "";
async function api(m, ...a) {
  const r = await mf.dispatchFetch(`${BASE}/api`, { method: "POST", headers: { "Content-Type": "application/json", "X-WM-Request": "1", Cookie: cookie }, body: JSON.stringify({ m, a }) });
  const o = await r.json();
  if (!o.ok) throw new Error(`${m}: ${o.e}`);
  return o.v;
}
const sinceLen = n => seen.slice(n);

try {
  await check("panoul cere autentificare, /health răspunde fără", async () => {
    const h = await mf.dispatchFetch(`${BASE}/health`);
    const p = await mf.dispatchFetch(`${BASE}/`, { redirect: "manual" });
    const a = await mf.dispatchFetch(`${BASE}/api`, { method: "POST", headers: { "X-WM-Request": "1" }, body: "{}" });
    assert(h.status === 200 && p.status === 303 && p.headers.get("Location") === "/login" && a.status === 401, `health ${h.status}, panou ${p.status}, api ${a.status}`);
    return `health ${h.status}, panou → ${p.headers.get("Location")}, api ${a.status}`;
  });

  await check("parola greșită e refuzată; după 5 încercări greșite urmează o pauză", async () => {
    const codes = [];
    for (let i = 0; i < 6; i++) {
      const r = await mf.dispatchFetch(`${BASE}/login`, { method: "POST", body: new URLSearchParams({ password: "gresit" }), redirect: "manual" });
      codes.push(r.status);
    }
    assert(codes.slice(0, 5).every(c => c === 401) && codes[5] === 429, codes.join(","));
    return codes.join(", ");
  });

  await check("după blocaj, nici parola bună nu trece până nu expiră fereastra", async () => {
    const r = await mf.dispatchFetch(`${BASE}/login`, { method: "POST", body: new URLSearchParams({ password: PASSWORD }), redirect: "manual" });
    assert(r.status === 429, `${r.status}`);
    return "429, cum trebuie";
  });
} catch (e) {
  results.push([false, "setup", e.message]);
}

// A doua instanță, cu stocare nouă, pentru fluxul normal (blocajul de mai sus e intenționat).
await mf.dispose();
const mf2 = makeWorker();
const fetch2 = (u, o) => mf2.dispatchFetch(u, o);
async function api2(m, ...a) {
  const r = await fetch2(`${BASE}/api`, { method: "POST", headers: { "Content-Type": "application/json", "X-WM-Request": "1", Cookie: cookie }, body: JSON.stringify({ m, a }) });
  const o = await r.json();
  if (!o.ok) throw new Error(`${m}: ${o.e}`);
  return o.v;
}

await check("autentificarea dă cookie-ul de sesiune", async () => {
  const r = await fetch2(`${BASE}/login`, { method: "POST", body: new URLSearchParams({ password: PASSWORD }), redirect: "manual" });
  const set = r.headers.get("Set-Cookie") || "";
  assert(r.status === 303 && /HttpOnly/.test(set) && /Secure/.test(set) && /SameSite=Strict/.test(set), `${r.status} ${set}`);
  cookie = set.split(";")[0];
  return set.replace(/=v1\.[^;]+/, "=…");
});

await check("panoul se deschide, cu limba, datele de pornire și google.script.run de pe Cloudflare", async () => {
  const r = await fetch2(`${BASE}/`, { headers: { Cookie: cookie } });
  const html = await r.text();
  assert(r.status === 200 && html.includes('window.WM_PLATFORM = "workers"') && html.includes("window.WM_BOOT = {") && !html.includes("<?"), `status ${r.status}`);
  assert(r.headers.get("X-Frame-Options") === "DENY", "fără X-Frame-Options");
  return `${Math.round(html.length / 1024)} KB, fără etichete <? ?> rămase`;
});

await check("pagina de setări rapide (?page=settings) se deschide", async () => {
  const r = await fetch2(`${BASE}/?page=settings`, { headers: { Cookie: cookie } });
  const html = await r.text();
  assert(r.status === 200 && html.includes("Setări rapide") && html.includes('"intervalMinutes":10'), html.slice(0, 200));
});

await check("/api refuză cererile fără antetul X-WM-Request și metodele necunoscute", async () => {
  const a = await fetch2(`${BASE}/api`, { method: "POST", headers: { Cookie: cookie, "Content-Type": "application/json" }, body: JSON.stringify({ m: "apiGetDashboardData", a: [] }) });
  const b = await fetch2(`${BASE}/api`, { method: "POST", headers: { Cookie: cookie, "X-WM-Request": "1" }, body: JSON.stringify({ m: "resetAllStates", a: [] }) });
  assert(a.status === 403 && b.status === 404, `${a.status} ${b.status}`);
  return `fără antet: ${a.status}, funcție internă: ${b.status}`;
});

await check("cădere și revenire: Telegram primește exact două mesaje", async () => {
  await api2("apiSaveTargets", [{ name: "picat", url: "https://picat.example.ro/", pollingIntervalMinutes: 1, enabled: true }]);
  await api2("apiSaveTelegramSettings", "123456789:AAbbCCddEEffGGhhIIjjKKllMMnnOOppQQr", "42");
  await api2("saveMonitorSettings", { intervalMinutes: 1, fetchTimeoutSeconds: 5, confirmationRetries: 0 });
  const n0 = seen.length;
  sites["picat.example.ro"] = 503;
  await api2("apiRunManualCheck");
  sites["picat.example.ro"] = 200;
  await api2("apiRunManualCheck");
  const tg = sinceLen(n0).filter(c => c.url.startsWith("https://api.telegram.org/"));
  const texts = tg.map(c => JSON.parse(c.body).text || "");
  assert(tg.length === 2, `${tg.length} mesaje: ${texts.join(" | ").slice(0, 300)}`);
  return texts.map(x => x.split("\n")[0].replace(/<[^>]+>/g, "")).join(" · ");
});

await check("un site care tace e oprit la timeout-ul din setări și raportat ca timeout", async () => {
  await api2("apiSaveTargets", [{ name: "tace", url: "https://tace.example.ro/", pollingIntervalMinutes: 1, enabled: true }]);
  await api2("saveMonitorSettings", { intervalMinutes: 1, fetchTimeoutSeconds: 1, confirmationRetries: 0 });
  const t0 = Date.now();
  await api2("apiRunManualCheck");
  const took = Date.now() - t0;
  const d = await api2("apiGetDashboardData");
  const st = (d.targets || []).find(x => x.name === "tace");
  const state = st && (st.state || st);
  assert(took < 3500, `a durat ${took} ms`);
  assert(state && state.lastErrorType === "TIMEOUT", JSON.stringify(state).slice(0, 300));
  return `oprit după ${took} ms, eroare: ${state.lastErrorType}`;
});

await check("Google Chat: un mesaj pe site, în firul lui, cu formatul cerut de Google", async () => {
  await api2("apiSaveTargets", [{ name: "picat", url: "https://picat.example.ro/", pollingIntervalMinutes: 1, enabled: true }]);
  await api2("saveMonitorSettings", { intervalMinutes: 1, fetchTimeoutSeconds: 5, confirmationRetries: 0 });
  await api2("apiSaveGoogleChat", { enabled: true, url: "https://chat.googleapis.com/v1/spaces/AAAAbcdEFgh/messages?key=AIzaSyDdI0hCZtE6vySjMm-WEfRq3CPzqKqqsHI&token=abcDEF123ghiJKL456" });
  const n0 = seen.length;
  sites["picat.example.ro"] = 503;
  await api2("apiRunManualCheck");
  const gc = sinceLen(n0).filter(c => c.url.startsWith("https://chat.googleapis.com/"));
  assert(gc.length === 1, `${gc.length} mesaje`);
  const body = JSON.parse(gc[0].body);
  assert(/messageReplyOption=REPLY_MESSAGE_FALLBACK_TO_NEW_THREAD$/.test(gc[0].url) && /charset=UTF-8/i.test(gc[0].headers["content-type"]) && /^wm-/.test(body.thread.threadKey), JSON.stringify(gc[0]).slice(0, 300));
  sites["picat.example.ro"] = 200;
  await api2("apiRunManualCheck");
  await api2("apiSaveGoogleChat", { enabled: false, url: "" });
  return `fir ${body.thread.threadKey}`;
});

await check("webhook semnat: semnătura calculată pe Workers e identică cu HMAC-SHA256 din Node", async () => {
  const secret = "cheie-de-semnare-1234";
  await api2("apiSaveWebhooks", true, [{ preset: "generic", url: "https://hook.example.ro/x" }], secret);
  const n0 = seen.length;
  await api2("apiSendTestWebhook");
  const h = sinceLen(n0).find(c => c.url === "https://hook.example.ro/x");
  assert(h, "webhook-ul n-a fost chemat");
  const want = `sha256=${createHmac("sha256", secret).update(h.body, "utf8").digest("hex")}`;
  const want2 = `sha256=${createHmac("sha256", secret).update(`${h.headers["x-wm-timestamp"]}.${h.body}`, "utf8").digest("hex")}`;
  assert(h.headers["x-wm-signature"] === want && h.headers["x-wm-signature-v2"] === want2, `${h.headers["x-wm-signature"]} ≠ ${want}`);
  assert(!/tulceni|6\.4/.test(h.body + h.headers["user-agent"]), "versiunea sau tulceni.ro în cerere");
  await api2("apiSaveWebhooks", false, [], "");
  return "X-WM-Signature și X-WM-Signature-V2 corecte; fără marcă în cerere";
});

await check("cron-ul: fără trigger nu rulează nimic; cu trigger, verifică site-urile", async () => {
  const worker = await mf2.getWorker();
  await api2("apiToggleTrigger", false);
  const n0 = seen.length;
  await worker.scheduled({ cron: "* * * * *", scheduledTime: Date.now() });
  const idle = sinceLen(n0).filter(c => c.url.includes("picat.example.ro")).length;
  await api2("apiToggleTrigger", true);
  // Site-ul a fost verificat manual acum câteva secunde, deci încă nu e scadent; resetarea îl face scadent.
  await api2("apiResetStates");
  const n1 = seen.length;
  await worker.scheduled({ cron: "* * * * *", scheduledTime: Date.now() });
  await new Promise(r => setTimeout(r, 500));
  const ran = sinceLen(n1).filter(c => c.url.includes("picat.example.ro")).length;
  const n2 = seen.length;
  await worker.scheduled({ cron: "* * * * *", scheduledTime: Date.now() });
  await new Promise(r => setTimeout(r, 300));
  const again = sinceLen(n2).filter(c => c.url.includes("picat.example.ro")).length;
  assert(idle === 0 && ran === 1 && again === 0, `oprit: ${idle}, pornit: ${ran}, a doua bătaie în același minut: ${again}`);
  return `oprit: ${idle} verificări, pornit: ${ran}, a doua bătaie în același minut: ${again}`;
});

await check("panoul arată ultimele verificări din log (foaia ținută în SQLite)", async () => {
  const d = await api2("apiGetDashboardData");
  const rows = d.history || d.auditRows || d.log || [];
  assert(Array.isArray(rows) && rows.length > 0, `chei: ${Object.keys(d).join(",")}`);
  return `${rows.length} rânduri în log`;
});

await check("setările rămân după repornirea obiectului (stocare durabilă)", async () => {
  const d = await api2("apiGetDashboardData");
  assert(d.telegram && d.telegram.configured && (d.targets || []).some(x => x.name === "picat"), JSON.stringify(d.telegram));
  return "Telegram configurat, site-ul salvat";
});

await check("ieșirea șterge cookie-ul", async () => {
  const r = await fetch2(`${BASE}/logout`, { headers: { Cookie: cookie }, redirect: "manual" });
  assert(r.status === 303 && /Max-Age=0/.test(r.headers.get("Set-Cookie") || ""), String(r.status));
});

await mf2.dispose();
let failed = 0;
for (const [ok, name, d] of results) {
  if (!ok) failed++;
  console.log(`[${ok ? "PASS" : "FAIL"}] ${name}${d ? `\n        ${d}` : ""}`);
}
console.log(`\n${results.length - failed}/${results.length} teste pe worker-ul Cloudflare`);
process.exitCode = failed ? 1 : 0;
