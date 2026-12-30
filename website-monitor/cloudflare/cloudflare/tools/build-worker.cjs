#!/usr/bin/env node
/**
 * Website Monitor — construiește varianta pentru Cloudflare Workers din același cod ca Apps Script.
 * Autor: Călin Cătălin Alexandru (z3r001) | c4talin+github.io@googlemail.com | https://tulceni.ro
 *
 * Apps Script e sincron: UrlFetchApp.fetch întoarce răspunsul pe loc. Pe Workers, fetch() e asincron.
 * În loc să rescriem 13 000 de rânduri de mână (și să ținem două coduri care se despart), facem
 * schimbarea mecanic și verificabil:
 *   1. găsim operațiile care pe Workers sunt asincrone: UrlFetchApp.fetch/fetchAll, Utilities.sleep,
 *      MailApp.sendEmail și canal.send() din registrul de canale;
 *   2. urcăm prin graful de apeluri: orice funcție care cheamă una dintre ele devine async;
 *   3. punem `(await …)` în jurul fiecărui apel spre o funcție async.
 * Scriptul se oprește cu eroare dacă un apel async ar ajunge într-un callback (forEach, map...), unde
 * un await nu ar aștepta nimic. Așa nu poate ieși pe tăcute o variantă care pierde alerte.
 *
 * Rulare: node cloudflare/tools/build-worker.cjs   (după node tools/build-dist.js)
 * Cere acorn, acorn-walk și magic-string (npm install --no-save acorn acorn-walk magic-string).
 */
"use strict";
const fs = require("fs");
const path = require("path");
const acorn = require("acorn");
const walk = require("acorn-walk");
const MagicString = require("magic-string").default || require("magic-string");

const ROOT = path.resolve(__dirname, "..", "..");
const OUT_DIR = path.join(ROOT, "cloudflare", "dist");
const code = fs.readFileSync(path.join(ROOT, "dist", "Code.gs"), "utf8");

// ---------------------------------------------------------------- 1. ce e asincron pe Workers
const ASYNC_MEMBERS = new Set(["UrlFetchApp.fetch", "UrlFetchApp.fetchAll", "Utilities.sleep", "MailApp.sendEmail", "channel.send"]);
const ast = acorn.parse(code, { ecmaVersion: 2022, sourceType: "script", locations: true });
const memberName = n => (n.type === "MemberExpression" && !n.computed && n.object.type === "Identifier" ? `${n.object.name}.${n.property.name}` : null);
const isFn = n => n.type === "FunctionDeclaration" || n.type === "FunctionExpression" || n.type === "ArrowFunctionExpression";
const innermostFn = anc => { for (let i = anc.length - 1; i >= 0; i--) if (isFn(anc[i])) return anc[i]; return null; };

const topLevel = new Map(); // nume → nod funcție (doar funcțiile de la nivelul de sus)
for (const st of ast.body) {
  if (st.type === "FunctionDeclaration") topLevel.set(st.id.name, st);
}

const calls = [];
walk.fullAncestor(ast, (node, anc) => {
  if (node.type !== "CallExpression") return;
  calls.push({ node, fn: innermostFn(anc.slice(0, -1)), parent: anc[anc.length - 2] });
});

const asyncFns = new Set();
const callIsAsync = c => {
  const m = memberName(c.node.callee);
  if (m && ASYNC_MEMBERS.has(m)) return true;
  return c.node.callee.type === "Identifier" && topLevel.has(c.node.callee.name) && asyncFns.has(topLevel.get(c.node.callee.name));
};
for (let changed = true; changed;) {
  changed = false;
  for (const c of calls) {
    if (c.fn && !asyncFns.has(c.fn) && callIsAsync(c)) {
      asyncFns.add(c.fn);
      changed = true;
    }
  }
}

// ---------------------------------------------------------------- 2. un callback async nu e așteptat de nimeni
const problems = [];
for (const fn of asyncFns) {
  if (fn.type === "FunctionDeclaration") continue;
  // Excepția cunoscută: send: (alerts, ctx) => ... din getAlertChannels, așteptat prin channel.send.
  let ok = false;
  walk.fullAncestor(ast, (node, anc) => {
    if (node !== fn) return;
    const p = anc[anc.length - 2];
    if (p && p.type === "Property" && p.key && p.key.name === "send") ok = true;
  });
  if (!ok) problems.push(`line ${fn.loc.start.line}: an async callback nobody awaits`);
}
if (problems.length) {
  console.error("build-worker: refusing to build, these would lose awaits:\n  " + problems.join("\n  "));
  process.exit(1);
}

// ---------------------------------------------------------------- 3. rescrierea
const s = new MagicString(code);
for (const fn of asyncFns) s.appendLeft(fn.start, "async ");
let awaited = 0;
for (const c of calls) {
  if (!callIsAsync(c)) continue;
  if (!c.fn || !asyncFns.has(c.fn)) {
    console.error(`build-worker: async call outside an async function at line ${c.node.loc.start.line}`);
    process.exit(1);
  }
  s.appendLeft(c.node.start, "(await ");
  s.appendRight(c.node.end, ")");
  awaited++;
}

// Pe Workers foaia de log nu are adresă proprie: istoricul pleacă atașat, nu ca link.
const historyAnchor = "function getHistorySheetInfo() {";
const hi = code.indexOf(historyAnchor);
if (hi < 0) { console.error("build-worker: getHistorySheetInfo not found"); process.exit(1); }
s.appendLeft(hi + historyAnchor.length, "\n  if (WM_PLATFORM === \"workers\") return null;");

const exported = [...topLevel.keys()].filter(n => /^api[A-Z]/.test(n) || ["executeBatch", "doGet", "saveMonitorSettings", "getMonitorSettings", "getLanguage", "t", "installTrigger"].includes(n));

const header = `// Generat de cloudflare/tools/build-worker.cjs din dist/Code.gs. Nu-l edita de mână: modifici src/ și rulezi build-ul.
// Website Monitor — Călin Cătălin Alexandru (z3r001) | c4talin+github.io@googlemail.com | https://tulceni.ro
import { PropertiesService, CacheService, LockService, UrlFetchApp, Utilities, MailApp, ScriptApp, Session, HtmlService, SpreadsheetApp, CalendarApp, Logger, HTML_FILES } from "../src/gas-runtime.js";
const WM_PLATFORM = "workers";
`;
const html = {
  Index: fs.readFileSync(path.join(ROOT, "dist", "Index.html"), "utf8"),
  Settings: fs.readFileSync(path.join(ROOT, "dist", "Settings.html"), "utf8")
};
const footer = `
HTML_FILES.Index = ${JSON.stringify(html.Index)};
HTML_FILES.Settings = ${JSON.stringify(html.Settings)};
export const API_METHODS = Object.freeze(${JSON.stringify(exported.filter(n => /^api[A-Z]/.test(n) || n === "saveMonitorSettings" || n === "getMonitorSettings"))});
export { ${exported.join(", ")} };
`;
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(path.join(OUT_DIR, "app.js"), header + s.toString() + footer);
const asyncNamed = [...asyncFns].filter(f => f.type === "FunctionDeclaration").map(f => f.id.name);
console.log(`cloudflare/dist/app.js: ${asyncNamed.length} async functions, ${awaited} awaits, ${exported.length} exports`);
