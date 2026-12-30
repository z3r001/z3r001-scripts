// Asamblează panoul exact cum o face HtmlService (include + scriptlet-uri) și îl leagă de un
// google.script.run fals, ca să-l putem deschide în Chrome și fotografia în orice limbă.
// Folosire: node tests/preview-ui.js <lang> <out.html> [config]
"use strict";
const fs = require("fs");
const path = require("path");
const { loadInto } = require("./loader");

const SRC = path.join(__dirname, "..", "src");
const lang = process.argv[2] || "en";
const out = process.argv[3] || "/tmp/ui.html";
const openConfig = process.argv[4] === "config";

const props = { WM_V6_LANG: lang };
const sb = {
  console,
  PropertiesService: { getScriptProperties: () => ({ getProperties: () => props, getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
  Session: { getActiveUser: () => ({ getEmail: () => "me@x.ro" }), getEffectiveUser: () => ({ getEmail: () => "me@x.ro" }), getScriptTimeZone: () => "Europe/Bucharest" },
  HtmlService: { createHtmlOutputFromFile: f => ({ getContent: () => fs.readFileSync(path.join(SRC, f + ".html"), "utf8") }) }
};
loadInto(sb, SRC);
sb.setRuntimeLanguage(lang);

function render(file) {
  let h = fs.readFileSync(path.join(SRC, file + ".html"), "utf8");
  h = h.replace(/<\?!= include\('([^']+)'\); \?>/g, (m, f) => sb.include(f));
  h = h.replace("<?= lang ?>", lang).replace("<?!= bootJson ?>", sb.buildUiBootJson());
  if (/<\?/.test(h)) throw new Error("scriptlet neînlocuit în " + file);
  return h;
}

const now = "2026-12-18 04:52:10";
const names = ["tulceni_ro", "magazin_ro", "blog_ro"];
const history = Array.from({ length: 36 }, (_, i) => {
  const ok = !(i > 30 && i % 3 === 0);
  return {
    timestamp: `2026-12-18 0${3 + Math.floor(i / 12)}:${String((i * 5) % 60).padStart(2, "0")}:00`,
    target: names[i % 3], status: ok ? "OPERATIONAL" : "UNAVAILABLE", httpCode: ok ? 200 : 503,
    responseTime: 250 + Math.round(Math.sin(i) * 120 + i * 6),
    errorType: ok ? "-" : "HTTP_ERROR", errorDetails: ok ? "-" : "Unexpected HTTP status: 503", alertSent: !ok
  };
});
const lbl = c => sb.getErrorInfo(c).label;
const payload = {
  version: require("vm").runInContext("APP_VERSION", sb), serverTime: now, lang, failureThreshold: 2, triggerActive: true,
  channels: ["telegram", "discord", "email", "webhook", "customhook"],
  email: { enabled: true, wanted: true, recipients: "calin@example.com", historyMode: "link", sheetLinked: true, ownerEmail: "calin@example.com" },
  calendar: { enabled: true, mode: "dedicated", calendarId: "", calendarName: "Website Monitor — Incidents" },
  telegram: { configured: true, maskedToken: "123456••••••••abcd", chatId: "123456" },
  webhooks: { enabled: true, wanted: true, hasSecret: true, max: 5, presets: require("vm").runInContext("WEBHOOK_PRESET_IDS.slice()", sb),
    hooks: [{ index: 0, preset: "ifttt", masked: "maker.ifttt.com/••••abcd" }, { index: 1, preset: "ntfy", masked: "ntfy.sh/••••erts" }] },
  discord: { enabled: true, wanted: true, hasUrl: true, masked: "discord.com/••••pj_", threadId: "", mention: "role", mentionId: "987654321098765432",
    silentRecovery: true, mentions: ["none", "here", "everyone", "role", "user"] },
  customHooks: { max: 10, methods: ["POST", "PUT", "GET"], fields: require("vm").runInContext("CUSTOM_HOOK_FIELDS.slice()", sb), hooks: [
    { id: "a1b2c3d4", label: "Node-RED", position: 1, enabled: true, wanted: true, hasUrl: true, masked: "api.tulceni.ro/••••lert", method: "POST",
      template: '{\n  "text": "{{headline}}",\n  "site": "{{site}}",\n  "code": {{http}}\n}', headerName: "Authorization", hasHeaderValue: true },
    { id: "e5f6g7h8", label: "", position: 2, enabled: false, wanted: false, hasUrl: true, masked: "hooks.exemplu.ro/••••ping", method: "GET",
      template: "", headerName: "", hasHeaderValue: false }
  ] },
  targets: [
    { name: "tulceni_ro", url: "https://www.tulceni.ro/", expectedCodes: [200], forbiddenBodySubstrings: ["fatal error:"], pollingIntervalMinutes: 7, validateSsl: true, followRedirects: true, enabled: true, uptimePct: 98.7, checks7d: 1400,
      state: { status: "UNAVAILABLE", httpCode: 503, responseTime: 1840, lastCheckTime: now, lastCheckMs: 1, lastStateChange: "2026-12-18 04:38:00", consecutiveFailures: 3, lastErrorLabel: lbl("HTTP_ERROR"), errorCategory: "down", calendarIncidentOpen: true } },
    { name: "magazin_ro", url: "https://magazin.example/", expectedCodes: [200], forbiddenBodySubstrings: [], pollingIntervalMinutes: 7, validateSsl: true, followRedirects: true, enabled: true, uptimePct: 99.9, checks7d: 1400,
      state: { status: "UNAVAILABLE", httpCode: 0, responseTime: 410, lastCheckTime: now, lastCheckMs: 1, lastStateChange: "2026-12-18 04:49:00", consecutiveFailures: 1, lastErrorLabel: lbl("CERT_INVALID"), errorCategory: "ssl" } },
    { name: "blog_ro", url: "https://blog.example/", expectedCodes: [200], forbiddenBodySubstrings: [], pollingIntervalMinutes: 15, validateSsl: true, followRedirects: true, enabled: true, uptimePct: 100, checks7d: 670,
      state: { status: "OPERATIONAL", httpCode: 200, responseTime: 280, lastCheckTime: now, lastCheckMs: 1, consecutiveFailures: 0, errorCategory: "up" } }
  ],
  history
};

// Runner fals: fiecare apel răspunde cu payload-ul; apiSetLanguage cere dicționarul real de la module.
const stub = `<script>
window.__P = ${JSON.stringify(payload)};
window.__DICTS = ${JSON.stringify(Object.fromEntries(sb.listLanguages().map(l => [l.code, sb.getUiDictionary(l.code)])))};
window.__calls = [];
function runner(){ let ok=null, fail=null; const r = new Proxy({}, { get(_, k){
  if (k==="withSuccessHandler") return f => { ok=f; return r; };
  if (k==="withFailureHandler") return f => { fail=f; return r; };
  return (...a) => { window.__calls.push([k, a]); setTimeout(() => {
    if (k==="apiSetLanguage") ok && ok({ i18n: window.__DICTS[a[0]], dashboard: window.__P });
    else if (k==="apiSendTestWebhook") ok && ok({ ok: 2, total: 2 });
    else ok && ok(window.__P); }, 0); };
}}); return r; }
window.google = { script: { run: new Proxy({}, { get(_, k){ return runner()[k]; } }) } };
</script>`;

let html = render("Index").replace("<body>", "<body>" + stub);
if (openConfig) html = html.replace("</body>", "<script>setTimeout(()=>document.getElementById('tab-config').click(),60)</script></body>");
fs.writeFileSync(out, html);
console.log("ok", out, html.length);
