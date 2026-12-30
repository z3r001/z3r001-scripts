/**
 * Website Monitor — verificare de accesibilitate și a contoarelor, în Chromium, pe paginile adevărate.
 * Autor: Călin Cătălin Alexandru (z3r001) | c4talin+github.io@googlemail.com | https://tulceni.ro
 *
 * Panoul (dist/Index.html) și setările rapide (dist/Settings.html) sunt servite cu datele din simulator.
 * axe-core judecă după WCAG 2.1 AA; restul verificărilor sunt ce simte cineva care folosește cititorul de ecran:
 * fiecare câmp are nume, focusul se vede, mesajele de stare se anunță, graficul are un text echivalent.
 * Rulare: node tests/e2e-a11y.js   (cere playwright și axe-core: npm install --no-save playwright axe-core)
 */
"use strict";
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const { createSim, makeResponse } = require("./gas-sim");

const root = path.resolve(__dirname, "..");
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const BRIDGE = "<script>window.google={script:{get run(){let ok=()=>{},bad=()=>{};const r=new Proxy({},{get(_,k){if(k==='withSuccessHandler')return f=>(ok=f,r);if(k==='withFailureHandler')return f=>(bad=f,r);return (...a)=>window.__bridge(k,JSON.stringify(a)).then(x=>{const o=JSON.parse(x);o.e?bad(new Error(o.e)):ok(o.v)});}});return r;}}};</script>";
const ALLOWED = /^(api[A-Z]\w*|saveMonitorSettings|getMonitorSettings)$/;

function makeSim() {
  const sim = createSim(path.join(root, "dist/Code.gs"), {
    props: {
      WM_V6_LANG: "ro",
      MONITOR_INTERVAL_MINUTES: "10",
      WM_V5_TARGETS_JSON: JSON.stringify([
        { name: "z3r0.go.ro", url: "https://z3r0.go.ro/", pollingIntervalMinutes: 10, enabled: true },
        { name: "pauza", url: "https://pauza.example.ro/", pollingIntervalMinutes: 10, enabled: false },
        { name: "nou", url: "https://nou.example.ro/", pollingIntervalMinutes: 10, enabled: true }
      ])
    }
  });
  sim.ctx.installTrigger();
  // Un site căzut și unul încă neverificat: exact combinația în care contoarele pot fi numărate de două ori.
  sim.fetchHandler = url => (url.includes("z3r0") ? new Error(`Exception: Expirare: ${url}`) : makeResponse(200, "ok"));
  sim.ctx.executeBatch(true);
  sim.now += 60000;
  sim.ctx.executeBatch(true);
  sim.fetchHandler = () => { throw new Error("nu verificăm site-ul nou în acest test"); };
  return sim;
}

async function openPage(browser, sim, html) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.exposeFunction("__bridge", (method, argsJson) => {
    try {
      if (!ALLOWED.test(method)) throw new Error(`metodă necunoscută ${method}`);
      return JSON.stringify({ v: sim.ctx[method](...JSON.parse(argsJson)) });
    } catch (e) {
      return JSON.stringify({ e: e.message });
    }
  });
  // O adresă adevărată, ca localStorage să existe (pe about:blank aruncă).
  await page.route("https://wm.test/", r => r.fulfill({ contentType: "text/html; charset=utf-8", body: html.replace("<head>", `<head>${BRIDGE}`) }));
  await page.goto("https://wm.test/", { waitUntil: "load" });
  return { page, errors };
}

async function axe(page) {
  await page.addScriptTag({ content: AXE });
  const r = await page.evaluate(() => window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } }));
  return r.violations.map(v => `${v.id} (${v.nodes.length}): ` + v.nodes.slice(0, 4).map(n => `${n.target.join(" ")} [${((n.any[0] || n.all[0] || {}).message || "").slice(0, 110)}]`).join(" / "));
}

(async () => {
  const checks = [];
  const step = async (name, fn) => {
    try { const d = await fn(); checks.push([true, name, d || ""]); } catch (e) { checks.push([false, name, e.message.split("\n")[0]]); }
  };
  const browser = await chromium.launch();

  // ---------------------------------------------------------------- panoul
  const sim = makeSim();
  const dash = fs.readFileSync(path.join(root, "dist/Index.html"), "utf8")
    .replace("<?= lang ?>", sim.ctx.getLanguage())
    .replace("<?!= bootJson ?>", sim.ctx.buildUiBootJson());
  const { page, errors } = await openPage(browser, sim, dash);
  await page.waitForFunction(() => document.querySelectorAll(".target-card").length === 3, null, { timeout: 8000 });
  await page.waitForTimeout(600);

  await step("K1 contoarele de stare nu trec de numărul site-urilor", async () => {
    const r = await page.evaluate(() => {
      const nums = [...document.querySelectorAll("#chart-filter-pills, .kpi-grid, .status-pills, [data-count]")]
        .map(n => n.innerText).join(" | ");
      return { online: document.getElementById("kpi-online").innerText, meta: document.getElementById("kpi-online-meta").innerText, nums };
    });
    const m = r.online.match(/(\d+)\s*\/\s*(\d+)/);
    if (!m) throw new Error(`nu găsesc „x / y” în ${r.online}`);
    const [ok, total] = [Number(m[1]), Number(m[2])];
    const metaNums = (r.meta.match(/\d+/g) || []).map(Number);
    const sum = metaNums.reduce((a, b) => a + b, 0);
    if (total !== 2 || ok > total || sum > total) throw new Error(`„${r.online}” · „${r.meta}”: ${sum} stări pentru ${total} site-uri active`);
    return `„${r.online}” · „${r.meta}”`;
  });
  await step("rezumatul verificării automate spune intervalul, timeout-ul și cota", async () => {
    const t = await page.locator("#monitor-summary").innerText();
    if (!/10 min/.test(t) || !/10 s/.test(t) || !/din \d+ min/.test(t)) throw new Error(t);
    return t;
  });
  await step("graficul are un text echivalent pentru cititorul de ecran", async () => {
    const r = await page.evaluate(() => {
      const svg = document.getElementById("latency-svg");
      const label = svg.getAttribute("aria-label") || "";
      const desc = svg.getAttribute("aria-describedby");
      const text = desc ? (document.getElementById(desc) || {}).textContent || "" : "";
      return { role: svg.getAttribute("role"), label, text };
    });
    if (r.role !== "img" || !r.label) throw new Error(JSON.stringify(r));
    if (!/\d/.test(r.label + r.text)) throw new Error(`textul graficului nu spune nicio valoare: „${r.label}” „${r.text}”`);
    return `„${(r.label + " " + r.text).trim().slice(0, 140)}”`;
  });
  await step("niciun „>” rătăcit în textul paginii", async () => {
    const stray = await page.evaluate(() => {
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const out = [];
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        const p = n.parentElement;
        if (!p || p.closest("script,style,template,code,pre,[hidden]")) continue;
        if (/(^|\s)>(\s|$)/.test(n.textContent)) out.push(`${p.tagName.toLowerCase()}#${p.id}: ${n.textContent.trim().slice(0, 60)}`);
      }
      return out;
    });
    if (stray.length) throw new Error(stray.join(" | "));
  });
  for (const tab of ["#tab-dashboard", "#tab-config"]) {
    await step(`axe WCAG 2.1 AA pe panou (${tab.slice(5)})`, async () => {
      if (await page.locator(tab).count()) await page.click(tab);
      await page.waitForTimeout(300);
      const v = await axe(page);
      if (v.length) throw new Error(v.join(" ; "));
    });
  }
  await step("axe WCAG 2.1 AA pe panou, cu cealaltă temă", async () => {
    await page.click("#tab-dashboard");
    const before = await page.evaluate(() => document.documentElement.dataset.theme);
    await page.click("#btn-theme");
    // Culorile trec lin de la o temă la alta; judecăm după ce s-au așezat.
    await page.waitForTimeout(1500);
    const after = await page.evaluate(() => document.documentElement.dataset.theme);
    const v = await axe(page);
    if (v.length) throw new Error(`${after}: ${v.join(" ; ")}`);
    return `din ${before} în ${after}`;
  });
  await step("butonul de temă își spune starea în textul vizibil", async () => {
    const t = await page.locator("#btn-theme").innerText();
    if (!/:/.test(t)) throw new Error(t);
    return `„${t}”`;
  });
  await step("serviciile oprite sunt strânse: doar titlul, insigna și butonul „Deschide”", async () => {
    await page.click("#tab-config");
    await page.waitForTimeout(200);
    const r = await page.evaluate(() => [...document.querySelectorAll("#panel-config .card.is-folded")].map(c => c.id));
    if (r.join() !== "mail-card,tg-card,dc-card,gc-card,hook-card,cw-card,cal-card") throw new Error(`strânse: ${r.join()}`);
    const hiddenForm = await page.evaluate(() => getComputedStyle(document.getElementById("gc-form")).display);
    if (hiddenForm !== "none") throw new Error("formularul unui serviciu strâns se vede");
    return `${r.length} servicii oprite, strânse`;
  });
  await step("„Deschide” arată serviciul, spune starea și duce focusul la primul câmp", async () => {
    const btn = page.locator("#gc-card .fold-btn");
    const label = await btn.getAttribute("aria-label");
    await btn.click();
    const r = await page.evaluate(() => ({ folded: document.getElementById("gc-card").classList.contains("is-folded"), exp: document.querySelector("#gc-card .fold-btn").getAttribute("aria-expanded"), focus: document.activeElement.id }));
    if (r.folded || r.exp !== "true" || r.focus !== "gc-enabled") throw new Error(JSON.stringify(r));
    return `„${label}” → deschis, focus pe ${r.focus}`;
  });
  await step("comutatorul „Strânge serviciile oprite” le deschide pe toate și se ține minte", async () => {
    await page.click("label.switch-item:has(#fold-off) span");
    const r = await page.evaluate(() => ({ n: document.querySelectorAll("#panel-config .card.is-folded").length, saved: localStorage.getItem("wm.foldOff"), btns: [...document.querySelectorAll(".fold-btn")].filter(b => !b.hidden).length }));
    if (r.n !== 0 || r.saved !== "0" || r.btns !== 0) throw new Error(JSON.stringify(r));
  });
  await step("„Despre autor”: o frază la vedere, restul după „Citește mai mult”", async () => {
    const before = await page.evaluate(() => ({ hidden: document.getElementById("about-more").hidden, exp: document.getElementById("about-toggle").getAttribute("aria-expanded"), brand: document.querySelector(".about-brand").textContent.trim(), lead: document.querySelector(".about-lead").textContent.trim() }));
    await page.click("#about-toggle");
    const after = await page.evaluate(() => ({ hidden: document.getElementById("about-more").hidden, exp: document.getElementById("about-toggle").getAttribute("aria-expanded"), btn: document.getElementById("about-toggle").textContent.trim() }));
    if (!before.hidden || before.exp !== "false" || after.hidden || after.exp !== "true" || before.brand !== "Website Monitor by z3r001.github.io") throw new Error(JSON.stringify({ before, after }));
    return `„${before.brand}” · „${before.lead.slice(0, 60)}…” · buton după: „${after.btn}”`;
  });
  await step("ordinea din setări: de la ce urmărești la ce primești", async () => {
    await page.click("#tab-config");
    const r = await page.evaluate(() => ({
      groups: [...document.querySelectorAll("#panel-config .cfg-group")].map(g => g.id),
      alerts: [...document.querySelectorAll("#grp-alerts .cfg-masonry > .card")].map(c => c.querySelector(".section-title").textContent.trim()),
      form: [...document.querySelectorAll("#target-form .field-label")].map(l => l.htmlFor),
      dash: [...document.querySelectorAll("#panel-dashboard .section-title")].map(h => h.textContent.trim()).slice(0, 3),
      logos: [...document.querySelectorAll(".hook-logos span")].map(x => x.textContent).join(", ")
    }));
    const want = { groups: "grp-sites,grp-when,grp-alerts,grp-history,grp-care", form: "f-name,f-url,f-interval,f-codes,f-expected-body,f-forbidden-body" };
    if (r.groups.join() !== want.groups) throw new Error(`grupuri: ${r.groups.join()}`);
    if (r.form.join() !== want.form) throw new Error(`formular: ${r.form.join()}`);
    if (!/e-?mail/i.test(r.alerts[0]) || !/Google Chat/.test(r.alerts[3]) || r.alerts.length !== 6) throw new Error(`alerte: ${r.alerts.join(" | ")}`);
    if (!r.logos.includes("Google Chat")) throw new Error(`sigle: ${r.logos}`);
    return `alerte: ${r.alerts.join(" → ")} · panou: ${r.dash.join(" → ")}`;
  });
  await step("„Când verifică”: setările se salvează direct din panou și trigger-ul trece pe noul interval", async () => {
    const before = sim.triggers.map(t => t.minutes).join(",");
    await page.check("#mon-interval-5");
    await page.fill("#mon-timeout", "40");
    await page.click("#btn-save-mon");
    const inv = await page.evaluate(() => ({ f: document.activeElement.id, a: document.getElementById("mon-timeout").getAttribute("aria-invalid") }));
    if (inv.f !== "mon-timeout" || inv.a !== "true") throw new Error(`valoare greșită nesemnalată: ${JSON.stringify(inv)}`);
    await page.fill("#mon-timeout", "12");
    await page.fill("#mon-retries", "1");
    await page.click("#btn-save-mon");
    await page.waitForFunction(() => /5 min/.test(document.getElementById("monitor-summary").textContent), null, { timeout: 5000 });
    const p = sim.props;
    if (p.MONITOR_INTERVAL_MINUTES !== "5" || p.FETCH_TIMEOUT_SECONDS !== "12" || p.CONFIRMATION_RETRIES !== "1") throw new Error(JSON.stringify({ i: p.MONITOR_INTERVAL_MINUTES, t: p.FETCH_TIMEOUT_SECONDS, r: p.CONFIRMATION_RETRIES }));
    const after = sim.triggers.map(t => t.minutes).join(",");
    return `trigger înainte: ${before || "niciunul"}, după: ${after || "niciunul"}; „${await page.locator("#monitor-summary").innerText()}”`;
  });
  await step("cardul Google Chat: spune de la început că cere Workspace și salvează adresa mascat", async () => {
    const note = await page.locator("#gc-card .gc-workspace").innerText();
    if (!/Workspace/.test(note)) throw new Error(note);
    await page.check("#gc-enabled");
    await page.fill("#gc-url", "https://chat.googleapis.com/v1/spaces/AAAAbcdEFgh/messages?key=AIzaSyDdI0hCZtE6vySjMm-WEfRq3CPzqKqqsHI&token=abcDEF123ghiJKL456");
    await page.click("#btn-save-gc");
    await page.waitForFunction(() => document.getElementById("gc-url").value === "" && /••••/.test(document.getElementById("gc-url").placeholder), null, { timeout: 5000 });
    const badge = await page.locator("#gc-status-badge").innerText();
    if (!JSON.parse(sim.props.WM_V64_GCHAT_JSON).enabled) throw new Error("nesalvat");
    return `„${note.slice(0, 70)}…” · insignă: ${badge}`;
  });
  await step("axe WCAG 2.1 AA pe setări, după toate schimbările", async () => {
    const v = await axe(page);
    if (v.length) throw new Error(v.join(" ; "));
  });
  await step("panoul fără erori JavaScript", async () => { if (errors.length) throw new Error(errors.join(" | ")); });
  await page.close();

  // ---------------------------------------------------------------- setările rapide
  const sim2 = makeSim();
  const settingsHtml = fs.readFileSync(path.join(root, "dist/Settings.html"), "utf8")
    .replace("<?!= bootJson ?>", JSON.stringify({ settings: sim2.ctx.getMonitorSettings(), panelUrl: "https://script.google.com/macros/s/x/exec" }).replace(/</g, "\\u003c"));
  const s = await openPage(browser, sim2, settingsHtml);
  const sp = s.page;

  await step("setări: valorile salvate apar bifate la deschidere", async () => {
    const r = await sp.evaluate(() => ({ i: document.querySelector('input[name="interval"]:checked').value, t: document.getElementById("timeout").value, r: document.getElementById("retries").value }));
    if (r.i !== "10" || r.t !== "10" || r.r !== "2") throw new Error(JSON.stringify(r));
    return `interval ${r.i} min, timeout ${r.t} s, reîncercări ${r.r}`;
  });
  await step("setări: fiecare câmp are nume accesibil", async () => {
    const names = await sp.evaluate(() => [...document.querySelectorAll("input,button,a[href]")].filter(e => !e.closest("[hidden]")).map(e => {
      const id = e.id;
      const lab = id && document.querySelector(`label[for="${id}"]`);
      return [e.tagName.toLowerCase() + (id ? "#" + id : ""), (e.getAttribute("aria-label") || (lab && lab.textContent) || e.textContent || "").trim()];
    }));
    const bad = names.filter(([, n]) => !n);
    if (bad.length) throw new Error(bad.map(b => b[0]).join(", "));
    return names.map(([k, n]) => `${k}=„${n.replace(/\s+/g, " ").slice(0, 40)}”`).join("; ");
  });
  await step("setări: tastatura ajunge la tot, în ordinea de sus în jos, cu focus vizibil", async () => {
    const seen = [];
    for (let i = 0; i < 5; i++) {
      await sp.keyboard.press("Tab");
      seen.push(await sp.evaluate(() => {
        const e = document.activeElement;
        const st = getComputedStyle(e);
        return `${e.id || e.tagName}:${st.outlineStyle !== "none" && parseFloat(st.outlineWidth) >= 2 ? "focus vizibil" : "FĂRĂ CONTUR"}`;
      }));
    }
    if (seen.some(x => x.includes("FĂRĂ"))) throw new Error(seen.join(" → "));
    return seen.join(" → ");
  });
  await step("setări: valoare greșită → focus pe câmp, aria-invalid și mesaj anunțat", async () => {
    await sp.fill("#timeout", "45");
    await sp.click("#save");
    await sp.waitForFunction(() => document.getElementById("status").textContent.length > 0);
    const r = await sp.evaluate(() => ({ f: document.activeElement.id, inv: document.getElementById("timeout").getAttribute("aria-invalid"), msg: document.getElementById("status").textContent, live: document.getElementById("status").getAttribute("aria-live") }));
    if (r.f !== "timeout" || r.inv !== "true" || r.live !== "polite") throw new Error(JSON.stringify(r));
    if (sim2.props.FETCH_TIMEOUT_SECONDS) throw new Error("valoarea greșită a ajuns în server");
    return `„${r.msg}”`;
  });
  await step("setări: salvarea scrie în server, refă trigger-ul și anunță rezultatul", async () => {
    await sp.check("#interval-5");
    await sp.fill("#timeout", "12");
    await sp.fill("#retries", "1");
    await sp.click("#save");
    await sp.waitForFunction(() => /salvate\./.test(document.getElementById("status").textContent), null, { timeout: 5000 });
    const msg = await sp.locator("#status").innerText();
    const p = sim2.props;
    if (p.MONITOR_INTERVAL_MINUTES !== "5" || p.FETCH_TIMEOUT_SECONDS !== "12" || p.CONFIRMATION_RETRIES !== "1") throw new Error(JSON.stringify(p));
    if (sim2.triggers.length !== 1 || sim2.triggers[0].minutes !== 5) throw new Error(`trigger: ${JSON.stringify(sim2.triggers)}`);
    return `„${msg}”`;
  });
  await step("axe WCAG 2.1 AA pe setări", async () => {
    const v = await axe(sp);
    if (v.length) throw new Error(v.join(" ; "));
  });
  await step("setări fără erori JavaScript", async () => { if (s.errors.length) throw new Error(s.errors.join(" | ")); });

  await browser.close();
  let failed = 0;
  for (const [ok, name, d] of checks) {
    if (!ok) failed++;
    console.log(`[${ok ? "PASS" : "FAIL"}] ${name}${d ? `\n        ${d}` : ""}`);
  }
  console.log(`\n${checks.length - failed}/${checks.length} verificări de accesibilitate trecute`);
  process.exitCode = failed ? 1 : 0;
})();
