/**
 * Website Monitor — test de capăt la capăt al panoului, în Chromium.
 * Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)
 *
 * Panoul adevărat (dist/Index.html) + serverul adevărat (dist/Code.gs) rulat în simulator. google.script.run
 * e un pod spre funcțiile api* din simulator, exact cum le-ar chema Apps Script.
 * Rulare: node tests/e2e-ui.js [lang] [cale-captură.png]
 */
"use strict";
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const { createSim, makeResponse } = require("./gas-sim");

const LANG = process.argv[2] || "ro";
const SHOT = process.argv[3] || null;
const root = path.resolve(__dirname, "..");

(async () => {
  const sim = createSim(path.join(root, "dist/Code.gs"), {
    props: {
      WM_V6_LANG: LANG,
      WM_V5_TARGETS_JSON: JSON.stringify([
        { name: "tulceni_ro", url: "https://www.tulceni.ro/", pollingIntervalMinutes: 10, enabled: true },
        { name: "z3r0", url: "http://z3r0.go.ro/", pollingIntervalMinutes: 10, enabled: true }
      ])
    }
  });
  sim.fetchHandler = url => (url.includes("z3r0") ? new Error(`Exception: Timeout: ${url}`) : makeResponse(200, "ok"));
  sim.ctx.executeBatch(true); sim.now += 60000; sim.ctx.executeBatch(true);

  const html = fs.readFileSync(path.join(root, "dist/Index.html"), "utf8")
    .replace("<?= lang ?>", sim.ctx.getLanguage())
    .replace("<?!= bootJson ?>", sim.ctx.buildUiBootJson())
    .replace("<head>", "<head><script>window.__api=(m,a)=>window.__bridge(m,JSON.stringify(a));window.google={script:{get run(){let ok=()=>{},bad=()=>{};const r=new Proxy({},{get(_,k){if(k==='withSuccessHandler')return f=>(ok=f,r);if(k==='withFailureHandler')return f=>(bad=f,r);return (...a)=>window.__api(k,a).then(x=>{const o=JSON.parse(x);o.e?bad(new Error(o.e)):ok(o.v)});}});return r;}}};</script>");

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: SHOT ? 2 : 1 });
  const errors = [];
  page.on("pageerror", e => errors.push(`pageerror: ${e.message}`));
  page.on("console", m => { if (m.type() === "error") errors.push(`console: ${m.text()}`); });
  await page.exposeFunction("__bridge", (method, argsJson) => {
    try {
      if (!/^api[A-Z]/.test(method)) throw new Error(`metodă necunoscută ${method}`);
      return JSON.stringify({ v: sim.ctx[method](...JSON.parse(argsJson)) });
    } catch (e) {
      return JSON.stringify({ e: e.message });
    }
  });
  await page.setContent(html, { waitUntil: "load" });
  const checks = [];
  const step = async (name, fn) => {
    try { await fn(); checks.push([true, name]); } catch (e) { checks.push([false, `${name}: ${e.message.split("\n")[0]}`]); }
  };

  await step("panoul pornește și arată cele 2 site-uri", async () => {
    await page.waitForFunction(() => document.querySelectorAll(".target-card").length === 2, null, { timeout: 8000 });
  });
  await step("site-ul picat e marcat ca picat", async () => {
    const cat = await page.locator(".target-card[data-cat]").count();
    if (cat !== 1) throw new Error(`${cat} carduri marcate`);
  });
  await step(`limba panoului e ${LANG}`, async () => {
    const lang = await page.evaluate(() => document.documentElement.lang);
    if (lang !== LANG) throw new Error(lang);
  });
  if (SHOT) { await page.waitForTimeout(1800); await page.screenshot({ path: SHOT, fullPage: true }); }
  await step("adaug un site doar cu domeniul (fără https://)", async () => {
    await page.click("#tab-config");
    await page.fill("#f-name", "exemplu");
    await page.fill("#f-url", "exemplu.ro");
    await page.click("#btn-save-target");
    await page.waitForFunction(() => document.querySelectorAll(".target-card").length === 3, null, { timeout: 8000 });
    const saved = JSON.parse(sim.props.WM_V5_TARGETS_JSON).find(t => t.name === "exemplu");
    if (!saved || saved.url !== "https://exemplu.ro") throw new Error(`salvat: ${saved && saved.url}`);
  });
  await step("„Verifică acum” rulează fără eroare", async () => {
    const before = sim.fetchCalls.length;
    const ok = await page.evaluate(() => new Promise(res => google.script.run.withSuccessHandler(() => res(true)).withFailureHandler(e => res(e.message)).apiRunManualCheck()));
    if (ok !== true) throw new Error(ok);
    if (sim.fetchCalls.length <= before) throw new Error("nicio verificare");
  });
  await step("nicio eroare JavaScript în pagină", async () => { if (errors.length) throw new Error(errors.join(" | ")); });

  await browser.close();
  let failed = 0;
  for (const [ok, name] of checks) { if (!ok) failed++; console.log(`[${ok ? "PASS" : "FAIL"}] UI ${LANG} — ${name}`); }
  console.log(`${checks.length - failed}/${checks.length} verificări UI trecute`);
  process.exitCode = failed ? 1 : 0;
})();
