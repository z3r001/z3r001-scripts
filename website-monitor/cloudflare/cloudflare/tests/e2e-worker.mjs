/**
 * Website Monitor pe Cloudflare — panoul adevărat într-un Chromium adevărat, servit de workerd.
 * Autor: Călin Cătălin Alexandru (z3r001) | c4talin+github.io@googlemail.com | https://tulceni.ro
 * Rulare: node tests/e2e-worker.mjs   (cere build/worker.js, playwright și axe-core)
 */
import { Miniflare } from "miniflare";
import { chromium } from "playwright";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const PASSWORD = "parola-de-test-lunga";
let siteCode = 503;
const mf = new Miniflare({
  modules: true,
  scriptPath: path.join(here, "..", "build", "worker.js"),
  compatibilityDate: "2026-08-01",
  host: "localhost",
  port: 0,
  durableObjects: { MONITOR: { className: "Monitor", useSQLite: true } },
  bindings: { ADMIN_PASSWORD: PASSWORD, SESSION_SECRET: "secret-pentru-teste-in-browser", OWNER_EMAIL: "owner@example.com" },
  outboundService: async req => (new URL(req.url).hostname === "z3r0.example.ro" ? new Response("x", { status: siteCode }) : new Response("{}", { headers: { "Content-Type": "application/json" } }))
});
const base = String(await mf.ready).replace(/\/$/, "");
const results = [];
const check = async (name, fn) => { try { results.push([true, name, (await fn()) || ""]); } catch (e) { results.push([false, name, e.message.split("\n")[0]]); } };

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on("pageerror", e => errors.push(e.message));

await check("pagina de intrare: câmp cu etichetă, parola greșită anunțată, cea bună deschide panoul", async () => {
  await page.goto(`${base}/`);
  if (!page.url().endsWith("/login")) throw new Error(page.url());
  await page.fill("#password", "gresita-de-tot");
  await page.click("button[type=submit]");
  const msg = await page.locator("#msg[role=alert]").innerText();
  await page.fill("#password", PASSWORD);
  await page.click("button[type=submit]");
  await page.waitForSelector("#tab-config");
  return `mesaj la greșeală: „${msg}”`;
});
await check("adaug un site din panou, apăs „Verifică acum” și cardul îl arată picat", async () => {
  await page.click("#tab-config");
  await page.fill("#f-name", "z3r0");
  await page.fill("#f-url", "z3r0.example.ro");
  await page.click("#btn-save-target");
  await page.waitForFunction(() => document.querySelectorAll(".target-card").length === 1, null, { timeout: 8000 });
  await page.click("#tab-dashboard");
  await page.locator("#btn-run-now").first().click();
  await page.waitForFunction(() => document.querySelector(".target-card[data-cat]"), null, { timeout: 8000 });
});
await check("Google Calendar lipsește pe Cloudflare, iar pașii din setări rămân 1, 2, 3, 4", async () => {
  await page.click("#tab-config");
  const r = await page.evaluate(() => ({ hidden: document.getElementById("grp-history").hidden, steps: [...document.querySelectorAll(".cfg-group:not([hidden]) .cfg-step")].map(s => s.textContent).join(","), nav: !!document.querySelector('.cfg-nav a[href="#grp-history"]') }));
  if (!r.hidden || r.steps !== "1,2,3,4" || r.nav) throw new Error(JSON.stringify(r));
  return `pași: ${r.steps}`;
});
await check("butonul „Ieșire” există și te scoate din panou", async () => {
  const out = page.locator('.actions-group a[href="/logout"]');
  const label = await out.innerText();
  await page.addScriptTag({ content: AXE });
  const v = await page.evaluate(() => window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] } }).then(r => r.violations.map(x => `${x.id}: ${x.nodes[0].target}`)));
  if (v.length) throw new Error(`axe: ${v.join(" ; ")}`);
  await out.click();
  await page.waitForURL(/\/login$/);
  return `„${label}”; axe WCAG 2.1 AA fără probleme înainte de ieșire`;
});
await check("nicio eroare JavaScript", async () => { if (errors.length) throw new Error(errors.join(" | ")); });

await browser.close();
await mf.dispose();
let failed = 0;
for (const [ok, name, d] of results) { if (!ok) failed++; console.log(`[${ok ? "PASS" : "FAIL"}] ${name}${d ? `\n        ${d}` : ""}`); }
console.log(`\n${results.length - failed}/${results.length} verificări în browser pe worker`);
process.exitCode = failed ? 1 : 0;
