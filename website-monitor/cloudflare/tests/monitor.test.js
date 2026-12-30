/**
 * Website Monitor v6.2 — teste pe modulele reale.
 * Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)
 *
 * Fiecare .gs din src/ rulează neatins, ca script separat în același context global (exact cum
 * le încarcă Apps Script). Doar serviciile Google sunt dubluri în memorie. Dacă un test trece
 * aici, logica e bună; comportamentul exact al serverelor Google se confirmă din butoanele de test.
 *
 * Rulare: node tests/monitor.test.js [src]
 */
"use strict";
const path = require("path");
const vm = require("vm");
const crypto = require("crypto");
const assert = require("assert");
const { loadInto } = require("./loader");

const SRC = path.resolve(process.argv[2] || path.join(__dirname, "..", "src"));
const OWNER = "calin@gmail.com";
const URL1 = "https://www.tulceni.ro/";

function buildSandbox(opts = {}) {
  let clock = Date.UTC(2026, 11, 18, 8, 0, 0);
  const RealDate = Date;
  class FakeDate extends RealDate {
    constructor(...args) { super(...(args.length ? args : [clock])); }
    static now() { return clock; }
  }

  // Testele vechi sunt scrise pe pragul clasic de 2 eșecuri (o reverificare). Din v6.4 pragul vine din
  // setările rapide, deci îl fixăm explicit aici; testele noi îl schimbă prin opts.props când au nevoie.
  const props = Object.assign({ CONFIRMATION_RETRIES: "1" }, opts.props || {});
  const PropertiesService = {
    getScriptProperties: () => ({
      getProperties: () => Object.assign({}, props),
      getProperty: k => (k in props ? props[k] : null),
      setProperty: (k, v) => { props[k] = String(v); },
      setProperties: obj => { Object.entries(obj).forEach(([k, v]) => { props[k] = String(v); }); },
      deleteProperty: k => { delete props[k]; }
    })
  };
  const cacheStore = {};
  const CacheService = {
    getScriptCache: () => ({
      getAll: keys => { const o = {}; keys.forEach(k => { if (k in cacheStore) o[k] = cacheStore[k]; }); return o; },
      putAll: obj => Object.assign(cacheStore, obj),
      removeAll: keys => keys.forEach(k => delete cacheStore[k])
    })
  };

  const net = { down: new Set(), mode: "dns", telegram: [], telegramFail: false, hooks: [], hookStatus: 200, hookThrow: false, hookSeq: [], sleeps: [] };
  const resp = (code, body = "<html>ok</html>") => ({
    getResponseCode: () => code, getHeaders: () => ({}), getContentText: () => body
  });
  const UrlFetchApp = {
    fetch: (url, params) => {
      if (String(url).includes("api.telegram.org")) {
        const text = JSON.parse(params.payload).text;
        if (text.length > 4096) return resp(400, '{"ok":false,"description":"Bad Request: message is too long"}');
        if (net.telegramFail) throw new Error("Address unavailable: api.telegram.org");
        net.telegram.push(text);
        return resp(200, '{"ok":true}');
      }
      // Webhook-urile: orice POST/PUT, plus GET-urile spre /wm-get (webhook-ul custom în mod GET).
      const m = params && params.method;
      if (m === "post" || m === "put" || (m === "get" && String(url).includes("/wm-get"))) {
        if (net.hookThrow) throw new Error(`Exception: Address unavailable: ${url}`);
        net.hooks.push({ url, method: m, headers: params.headers || {}, body: params.payload, contentType: params.contentType, timeout: params.timeoutSeconds });
        // hookSeq: răspunsuri programate (de ex. 429 cu retry_after, apoi 200), consumate în ordine.
        if (net.hookSeq.length) { const r = net.hookSeq.shift(); return resp(r.code, r.body || "{}"); }
        return resp(net.hookStatus, "ok");
      }
      clock += 300;
      net.lastCheckParams = params;
      if (net.down.has(url)) {
        if (net.mode === "ssl") throw new Error(`Exception: SSL handshake failed, certificate expired: ${url}`);
        if (net.mode === "http") return resp(503);
        throw new Error(`Exception: Address unavailable: ${url}`);
      }
      return resp(200);
    },
    fetchAll: reqs => reqs.map(r => (net.down.has(r.url) ? resp(503) : resp(200)))
  };

  const mail = { sent: [], quota: 100, failWithAttachment: false };
  const MailApp = {
    getRemainingDailyQuota: () => mail.quota,
    sendEmail: payload => {
      if (mail.failWithAttachment && payload.attachments) throw new Error("Attachment too large");
      mail.sent.push(payload);
      mail.quota -= payload.to.split(",").length;
    }
  };
  const makeBlob = (data, type, name) => ({
    _text: typeof data === "string" ? data : null, _bytes: data, getName: () => name,
    getBytes: () => (typeof data === "string" ? Buffer.from(data, "utf8") : Buffer.from(data)), getContentType: () => type
  });
  const Utilities = {
    formatDate: (d, tz, fmt) => {
      const iso = new RealDate(d.getTime()).toISOString();
      if (fmt === "yyyy-MM-dd") return iso.slice(0, 10);
      if (fmt === "yyyy-MM-dd_HHmm") return iso.slice(0, 10) + "_" + iso.slice(11, 13) + iso.slice(14, 16);
      return iso.replace("T", " ").slice(0, 19);
    },
    sleep: ms => { clock += ms; net.sleeps.push(ms); },
    newBlob: makeBlob,
    base64Decode: s => Array.from(Buffer.from(s, "base64")),
    zip: (blobs, name) => ({ _zipped: blobs, getName: () => name, getBytes: () => Buffer.alloc(100) }),
    // Apps Script întoarce byte-uri cu semn (-128..127): imităm asta, ca să prindem bug-ul de conversie.
    Charset: { UTF_8: "UTF-8", US_ASCII: "US-ASCII" },
    computeHmacSha256Signature: (body, key, charset) => {
      // Ca Apps Script: cu Charset.UTF_8 octeții sunt UTF-8. Alt set de caractere aici ar fi o greșeală.
      if (charset !== undefined && charset !== "UTF-8") throw new Error(`unexpected charset ${charset}`);
      return Array.from(crypto.createHmac("sha256", key).update(body, "utf8").digest()).map(b => (b > 127 ? b - 256 : b));
    }
  };

  let idSeq = 0;
  function makeCalendar(id, name) {
    const store = new Map();
    const wrap = ev => ({
      getId: () => ev.id,
      getStartTime: () => new RealDate(ev.start.getTime()),
      setTime: (a, b) => { ev.start = new RealDate(a.getTime()); ev.end = new RealDate(b.getTime()); },
      setTitle: x => { ev.title = x; }, setColor: c => { ev.color = c; },
      setDescription: d => { ev.description = d; }, setTag: (k, v) => { ev.tags[k] = v; }
    });
    return {
      _store: store, _name: name, getId: () => id, getName: () => name,
      createEvent: (title, a, b, o) => {
        const ev = { id: `ev${++idSeq}`, title, start: new RealDate(a.getTime()), end: new RealDate(b.getTime()), description: (o && o.description) || "", color: null, tags: {} };
        store.set(ev.id, ev);
        return wrap(ev);
      },
      getEventById: x => (store.has(x) ? wrap(store.get(x)) : null)
    };
  }
  const calendars = new Map();
  const primary = makeCalendar(OWNER, "Călin");
  calendars.set(OWNER, primary);
  const CalendarApp = {
    EventColor: { RED: "11", GREEN: "10", CYAN: "7" },
    getDefaultCalendar: () => primary,
    getCalendarById: id => calendars.get(id) || null,
    getOwnedCalendarsByName: n => [...calendars.values()].filter(c => c._name === n),
    createCalendar: n => { const c = makeCalendar(`c${calendars.size}@group.calendar.google.com`, n); calendars.set(c.getId(), c); return c; }
  };

  function makeSheet(rows) {
    return {
      _rows: rows,
      getSheetId: () => 777,
      getLastRow: () => { let n = rows.length; while (n > 0 && rows[n - 1].every(v => v === "")) n--; return n; },
      getRange: (r, c, nr = 1, nc = 1) => ({
        getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => ((rows[r - 1 + i] || [])[c - 1 + j] ?? ""))),
        setValues: vals => vals.forEach((row, i) => { rows[r - 1 + i] = rows[r - 1 + i] || []; row.forEach((v, j) => { rows[r - 1 + i][c - 1 + j] = v; }); }),
        clearContent: () => { for (let i = 0; i < nr; i++) rows[r - 1 + i] = Array(nc).fill(""); },
        setFontWeight: () => {}, setBackground: () => {}, setFontColor: () => {}
      }),
      setFrozenRows: () => {}
    };
  }
  let sheet = opts.sheetRows ? makeSheet(opts.sheetRows.map(r => r.slice())) : null;
  const spreadsheet = {
    getName: () => "Website Monitor",
    getUrl: () => "https://docs.google.com/spreadsheets/d/abc123/edit",
    getSheetByName: () => sheet,
    insertSheet: () => { sheet = makeSheet([]); return sheet; }
  };
  const SpreadsheetApp = {
    getActiveSpreadsheet: () => (opts.noSpreadsheet ? null : spreadsheet),
    getUi: () => { throw new Error("no ui"); }
  };

  const session = { active: opts.activeUser === undefined ? OWNER : opts.activeUser };
  const Session = {
    getActiveUser: () => ({ getEmail: () => session.active }),
    getEffectiveUser: () => ({ getEmail: () => OWNER })
  };

  const lockState = { busy: false };
  const logs = [];
  const htmlOut = html => ({ _html: html, setTitle() { return this; }, addMetaTag() { return this; }, setXFrameOptionsMode() { return this; } });
  const sandbox = {
    Date: FakeDate,
    console: { log: m => logs.push(m), warn: m => logs.push(m), error: m => logs.push(m) },
    PropertiesService, CacheService, UrlFetchApp, CalendarApp, MailApp, Utilities, SpreadsheetApp, Session,
    LockService: { getScriptLock: () => ({ tryLock: () => !lockState.busy, releaseLock: () => {} }) },
    ScriptApp: { getProjectTriggers: () => [] },
    HtmlService: {
      createHtmlOutput: htmlOut,
      createHtmlOutputFromFile: () => htmlOut(""),
      createTemplateFromFile: () => ({ evaluate() { return htmlOut(`PANOU:${this.lang}`); } }),
      XFrameOptionsMode: { DEFAULT: "DEFAULT" }
    }
  };
  loadInto(sandbox, SRC, opts.seed || 0);
  return {
    sb: sandbox, net, mail, props, calendars, primary, logs, session, lockState,
    getSheet: () => sheet,
    advance: ms => { clock += ms; },
    c: expr => vm.runInContext(expr, sandbox)
  };
}

const st = (env, n = "tulceni_ro") => JSON.parse(env.props[`WM_V5_STATE_${n}`] || "null");
const run = env => env.sb.executeBatch(true, null);
const tgOn = env => { env.props.TELEGRAM_BOT_TOKEN = "123456789:ABCdefGHIjklMNOpqrSTUvwxYZ012345"; env.props.TELEGRAM_CHAT_ID = "123456"; };
const down2 = env => { run(env); env.advance(60000); run(env); };

const results = [];
function test(name, fn) {
  try { fn(); results.push(["PASS", name]); } catch (e) { results.push(["FAIL", name, e && e.stack]); }
}

// ================================================================ Modularitate
test("module: 40 ordini aleatoare de încărcare, zero erori, același rezultat", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const env = buildSandbox({ seed, noSpreadsheet: true });
    tgOn(env);
    env.net.down.add(URL1);
    down2(env);
    assert.strictEqual(env.net.telegram.length, 1, `seed ${seed}`);
  }
});

test("module: canalele sunt un registru, nu if-uri împrăștiate", () => {
  const env = buildSandbox();
  assert.deepStrictEqual(JSON.parse(env.c("JSON.stringify(getAlertChannels().map(c => c.id))")), ["telegram", "discord", "gchat", "email", "webhook", "customhook"]);
  tgOn(env);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(env.sb.apiGetDashboardData().channels)), ["telegram"]);
});

test("ui: scriptul panoului se compilează întreg, fără declarații duble între module", () => {
  // Modulele ui/js/* ajung în același <script>. Un „const” declarat în două module omoară tot
  // panoul la încărcare (v6.1 a prins așa un SVG_NS dublat). Compilăm exact ce primește browserul.
  const fs = require("fs");
  const html = fs.readFileSync(path.join(SRC, "Index.html"), "utf8");
  const resolved = html.replace(/<\?!= include\('([^']+)'\); \?>/g, (m, f) => fs.readFileSync(path.join(SRC, f + ".html"), "utf8"));
  const scripts = [...resolved.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1].replace(/<\?!= bootJson \?>/g, "{}"));
  assert.ok(scripts.length >= 1, "niciun <script> în panou");
  new vm.Script(scripts.join("\n;\n"), { filename: "Index.html" });
  assert.ok(/id="i-brand"/.test(resolved), "sprite-ul de iconițe lipsește din panou");
  for (const m of resolved.matchAll(/href="#i-([a-z-]+)"/g)) assert.ok(resolved.includes(`id="i-${m[1]}"`), `iconiță lipsă: ${m[1]}`);
});

// ================================================================ Limbi
test("limbă: engleza e implicită peste tot", () => {
  const env = buildSandbox({ noSpreadsheet: true });
  tgOn(env);
  env.net.down.add(URL1); down2(env);
  assert.ok(env.net.telegram[0].includes("tulceni_ro is down"), env.net.telegram[0]);
  assert.strictEqual(env.sb.apiGetDashboardData().lang, "en");
  assert.strictEqual(env.sb.doGet()._html, "PANOU:en");
});

test("limbă: schimbarea pe română traduce alertele, panoul și dicționarul", () => {
  const env = buildSandbox({ noSpreadsheet: true });
  tgOn(env);
  const r = env.sb.apiSetLanguage("ro");
  assert.strictEqual(r.i18n.lang, "ro");
  assert.strictEqual(r.dashboard.lang, "ro");
  assert.strictEqual(r.i18n.strings["ui.tab.settings"], "Setări");
  env.net.down.add(URL1); down2(env);
  const roHead = env.sb.t("head.down", { name: "tulceni_ro" }, "ro");
  assert.ok(env.net.telegram[0].includes(roHead), env.net.telegram[0]);
  assert.ok(!env.net.telegram[0].includes(" is down"), "fără engleză rătăcită");
});

test("limbă: toate cele 14 pachete se încarcă și au aceleași chei", () => {
  const env = buildSandbox();
  const langs = env.c("listLanguages().map(l => l.code)");
  assert.deepStrictEqual(Array.from(langs), ["en", "de", "fr", "es", "it", "pt", "pl", "ro", "nl", "uk", "ru", "cs", "hu", "el"]);
  const enKeys = Object.keys(env.c("globalThis.WM_I18N.en.strings")).sort().join();
  for (const l of langs) {
    assert.strictEqual(Object.keys(env.c(`globalThis.WM_I18N.${l}.strings`)).sort().join(), enKeys, l);
  }
});

test("limbă: cod necunoscut sau periculos → engleză, nu crash", () => {
  const env = buildSandbox();
  assert.strictEqual(env.sb.normalizeLang("xx"), "en");
  assert.strictEqual(env.sb.normalizeLang("__proto__"), "en");
  assert.strictEqual(env.sb.normalizeLang("RO-ro"), "ro");
});

test("limbă: pluralele CLDR (ro, pl, ru, cs, fr)", () => {
  const env = buildSandbox();
  const u = (lang, n) => env.sb.t("u.minute", { n }, lang);
  assert.strictEqual(u("ro", 1), "1 minut");
  assert.strictEqual(u("ro", 5), "5 minute");
  assert.strictEqual(u("ro", 20), "20 de minute");
  assert.strictEqual(u("ro", 101), "101 minute");
  assert.ok(/^22 /.test(u("pl", 22)) && u("pl", 22) !== u("pl", 25), "pl: 22 ≠ 25");
  assert.notStrictEqual(u("ru", 21), u("ru", 25).replace("25", "21"), "ru: 21 la singular");
  assert.notStrictEqual(u("cs", 3).replace("3", "5"), u("cs", 5), "cs: few ≠ other");
  assert.strictEqual(env.sb.t("u.minute", { n: 0 }, "fr").replace("0", "1"), env.sb.t("u.minute", { n: 1 }, "fr"), "fr: 0 la singular");
});

test("limbă: cheie lipsă apare ca atare, parametrii lipsă rămân vizibili", () => {
  const env = buildSandbox();
  assert.strictEqual(env.sb.t("nu.exista"), "nu.exista");
  assert.strictEqual(env.sb.t("head.down", {}), "{name} is down");
});

test("limbă: jurnalul vechi în română e înțeles după trecerea la v6", () => {
  const env = buildSandbox();
  assert.strictEqual(env.sb.normalizeErrorTypeCode("Domeniul nu poate fi găsit"), "DNS_FAILED");
  assert.strictEqual(env.sb.normalizeErrorTypeCode("TIMEOUT"), "TIMEOUT");
});

// ================================================================ Securitate
test("securitate: străinul primește „Access denied” la panou și la API", () => {
  const env = buildSandbox({ activeUser: "" });
  assert.ok(env.sb.doGet()._html.includes("Access denied"));
  for (const call of [
    () => env.sb.apiGetDashboardData(),
    () => env.sb.apiSaveEmailSettings(true, "spam@evil.com", "link"),
    () => env.sb.apiSaveWebhooks(true, [{ preset: "generic", url: "https://evil.example/x" }], null),
    () => env.sb.apiSetLanguage("de"),
    () => env.sb.apiSendTestWebhook(),
    () => env.sb.apiSaveCustomWebhook({ enabled: true, method: "POST", url: "https://evil.example/x" }),
    () => env.sb.apiSendTestCustomWebhook("abcdefgh"),
    () => env.sb.apiDeleteCustomWebhook("abcdefgh")
  ]) assert.throws(call, /Access denied/);
  env.session.active = OWNER;
  assert.ok(env.sb.doGet()._html.startsWith("PANOU"));
});

test("securitate: webhook doar https, fără adrese interne", () => {
  const env = buildSandbox();
  for (const bad of ["http://hook.example/x", "https://localhost/x", "https://127.0.0.1/x", "https://192.168.1.10/x", "javascript:alert(1)"]) {
    assert.throws(() => env.sb.apiSaveWebhooks(true, [{ preset: "generic", url: bad }], null), /https/, bad);
  }
  // v6.1: IP-uri scrise în hex/zecimal și rețeaua CGNAT 100.64/10 nu mai trec drept „domeniu”.
  for (const bad of ["https://0x7f.0.0.1/x", "https://100.64.0.1/x", "https://100.127.255.1/x", "https://127.1/x"]) {
    assert.strictEqual(env.sb.isValidHttpUrl(bad), false, bad);
  }
  assert.strictEqual(env.sb.isValidHttpUrl("https://100.128.0.1/x"), true, "100.128 e public");
  assert.strictEqual(env.sb.isValidHttpUrl("https://hook.eu1.make.com/x"), true);
});

test("securitate: URL-ul webhook nu ajunge niciodată în browser", () => {
  const env = buildSandbox();
  env.sb.apiSaveWebhooks(true, [{ preset: "ifttt", url: "https://maker.ifttt.com/trigger/site_down/with/key/SECRETKEY123456" }], null);
  const json = JSON.stringify(env.sb.apiGetDashboardData());
  assert.ok(!json.includes("SECRETKEY"), "cheia IFTTT a scăpat în payload");
  assert.ok(json.includes("maker.ifttt.com/••••"));
});

test("securitate: rând păstrat prin keep nu pierde URL-ul real", () => {
  const env = buildSandbox();
  const url = "https://hook.eu1.make.com/abcdefgh12345678";
  env.sb.apiSaveWebhooks(true, [{ preset: "generic", url }], null);
  env.sb.apiSaveWebhooks(true, [{ preset: "generic", url: "", keep: 0 }, { preset: "ntfy", url: "https://ntfy.sh/alerte-mele" }], null);
  const saved = JSON.parse(env.props.WM_V6_HOOKS_JSON);
  assert.strictEqual(saved[0].url, url);
  assert.strictEqual(saved[1].preset, "ntfy");
});

test("securitate: CSV fără injecție de formule", () => {
  const env = buildSandbox();
  assert.strictEqual(env.sb.csvCell("=HYPERLINK(\"x\")"), "\"'=HYPERLINK(\"\"x\"\")\"");
  assert.strictEqual(env.sb.csvCell("+40 cmd"), "'+40 cmd");
});

test("securitate: destinatari validați și plafonați", () => {
  const env = buildSandbox();
  assert.throws(() => env.sb.apiSaveEmailSettings(true, "not-an-email", "link"), /valid email/);
  const many = Array.from({ length: 11 }, (_, i) => `a${i}@x.ro`).join(",");
  assert.throws(() => env.sb.apiSaveEmailSettings(true, many, "link"), /Up to 10/);
});

test("securitate: boot JSON nu poate închide tag-ul <script>", () => {
  const env = buildSandbox();
  const boot = env.sb.buildUiBootJson();
  assert.ok(!boot.includes("</"), "</script> ar sparge pagina");
  assert.strictEqual(JSON.parse(boot).i18n.lang, "en");
});

// ================================================================ Webhook-uri
test("webhook: JSON generic cu câmp „speech” pentru Home Assistant + semnătură HMAC corectă", () => {
  const env = buildSandbox({ noSpreadsheet: true });
  const secret = "un-secret-lung-de-test-123";
  env.sb.apiSaveWebhooks(true, [{ preset: "generic", url: "https://ha.example/api/webhook/wm" }], secret);
  env.net.down.add(URL1); down2(env);
  assert.strictEqual(env.net.hooks.length, 1);
  const h = env.net.hooks[0];
  const body = JSON.parse(h.body);
  assert.strictEqual(body.event, "website_monitor.alert");
  assert.ok(body.speech.includes("tulceni_ro is down"), body.speech);
  const expected = "sha256=" + crypto.createHmac("sha256", secret).update(h.body).digest("hex");
  assert.strictEqual(h.headers["X-WM-Signature"], expected);
  assert.strictEqual(st(env).alertPending, false, "webhook-ul singur e canal suficient");
});

test("webhook: IFTTT primește value1..3, ntfy primește topic + prioritate", () => {
  const env = buildSandbox({ noSpreadsheet: true });
  env.sb.apiSaveWebhooks(true, [
    { preset: "ifttt", url: "https://maker.ifttt.com/trigger/site/with/key/abc" },
    { preset: "ntfy", url: "https://ntfy.sh/alerte-mele" }
  ], null);
  env.net.down.add(URL1); down2(env);
  const ifttt = env.net.hooks.find(x => x.url.includes("ifttt"));
  const ntfy = env.net.hooks.find(x => x.url.includes("ntfy"));
  const ib = JSON.parse(ifttt.body);
  assert.ok(ib.value1 && ib.value2 !== undefined && ib.value3 !== undefined);
  const nb = JSON.parse(ntfy.body);
  assert.strictEqual(ntfy.url, "https://ntfy.sh/", "ntfy JSON se trimite pe rădăcină");
  assert.strictEqual(nb.topic, "alerte-mele");
  assert.ok(nb.priority >= 4, "căderea e urgentă");
});

test("webhook: Discord și Slack primesc formatul lor", () => {
  const env = buildSandbox({ noSpreadsheet: true });
  env.sb.apiSaveWebhooks(true, [
    { preset: "discord", url: "https://discord.com/api/webhooks/1/abc" },
    { preset: "slack", url: "https://hooks.slack.com/services/T/B/x" }
  ], null);
  env.net.down.add(URL1); down2(env);
  const d = JSON.parse(env.net.hooks.find(x => x.url.includes("discord")).body);
  const s = JSON.parse(env.net.hooks.find(x => x.url.includes("slack")).body);
  assert.ok(Array.isArray(d.embeds) && typeof d.embeds[0].color === "number");
  assert.ok(typeof s.text === "string" && s.text.includes("tulceni_ro"));
});

test("webhook: testul raportează câte au ajuns; respins → eroare clară", () => {
  const env = buildSandbox();
  env.sb.apiSaveWebhooks(true, [{ preset: "generic", url: "https://hook.example/a" }], null);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(env.sb.apiSendTestWebhook())).ok, 1);
  env.net.hookStatus = 404;
  assert.throws(() => env.sb.apiSendTestWebhook(), /None of the webhooks|webhook/i);
});

// ================================================================ Webhook custom (v6.1)
const CW = "https://api.tulceni.ro/wm/alert";
const cwList = env => JSON.parse(JSON.stringify(env.sb.getCustomWebhookList()));
// Salvează PRIMUL webhook custom (sau îl creează). Testele vechi, pe un singur webhook, rămân la fel de stricte.
const cwSave = (env, cfg) => {
  const first = cwList(env)[0];
  return env.sb.apiSaveCustomWebhook(Object.assign({ id: first ? first.id : "", enabled: true, method: "POST", url: CW, template: "", headerName: "", headerValue: "" }, cfg));
};

test("webhook custom: doar adresa → POST cu JSON-ul standard, semnat, livrat", () => {
  const env = buildSandbox({ noSpreadsheet: true });
  const secret = "un-secret-lung-de-test-123";
  env.sb.apiSaveWebhooks(false, [], secret);
  cwSave(env, {});
  env.net.down.add(URL1); down2(env);
  assert.strictEqual(env.net.hooks.length, 1);
  const h = env.net.hooks[0];
  assert.strictEqual(h.url, CW);
  assert.strictEqual(h.method, "post");
  assert.strictEqual(JSON.parse(h.body).event, "website_monitor.alert");
  assert.strictEqual(h.headers["X-WM-Signature"], "sha256=" + crypto.createHmac("sha256", secret).update(h.body).digest("hex"));
  assert.strictEqual(st(env).alertPending, false, "webhook-ul custom singur e canal suficient");
  assert.deepStrictEqual(JSON.parse(JSON.stringify(env.sb.apiGetDashboardData().channels)), ["customhook"]);
});

test("webhook custom: șablon JSON → valorile cu ghilimele nu sparg JSON-ul, antetul pleacă", () => {
  const env = buildSandbox({ noSpreadsheet: true });
  cwSave(env, { method: "PUT", template: '{"text":"{{headline}}","why":"{{reason}}","code":{{http}},"lang":"{{lang}}"}', headerName: "Authorization", headerValue: "Bearer tok-123" });
  env.net.mode = "http";
  env.net.down.add(URL1); down2(env);
  const h = env.net.hooks[0];
  assert.strictEqual(h.method, "put");
  assert.strictEqual(h.contentType, "application/json");
  const body = JSON.parse(h.body);
  assert.ok(body.text.includes("tulceni_ro"), body.text);
  assert.strictEqual(body.code, 503);
  assert.strictEqual(body.lang, "en");
  assert.strictEqual(h.headers.Authorization, "Bearer tok-123");
  // Un motiv cu ghilimele, backslash și rând nou, randat direct: tot JSON valid, valoarea intactă.
  const nasty = 'x "y" \\ z\nnou';
  env.sb.__nasty = nasty;
  const out = env.c(`renderCustomTemplate('{"a":"{{reason}}"}', { reason: __nasty }, "json")`);
  assert.strictEqual(JSON.parse(out).a, nasty);
});

test("webhook custom: text simplu și GET cu câmpuri codate în adresă", () => {
  const env = buildSandbox({ noSpreadsheet: true });
  cwSave(env, { template: "ALERTA {{site}}: {{status}}" });
  env.net.down.add(URL1); down2(env);
  assert.strictEqual(env.net.hooks[0].contentType, "text/plain; charset=utf-8");
  assert.ok(env.net.hooks[0].body.startsWith("ALERTA tulceni_ro: "), env.net.hooks[0].body);

  const env2 = buildSandbox({ noSpreadsheet: true });
  cwSave(env2, { method: "GET", url: "https://api.tulceni.ro/wm-get?s={{site}}&h={{headline}}", template: "ignorat la GET" });
  env2.net.down.add(URL1); down2(env2);
  const g = env2.net.hooks[0];
  assert.strictEqual(g.method, "get");
  assert.strictEqual(g.body, undefined);
  assert.ok(g.url.startsWith("https://api.tulceni.ro/wm-get?s=tulceni_ro&h="), g.url);
  assert.ok(!/\s/.test(g.url), "spațiile trebuie codate");
  assert.strictEqual(cwList(env2)[0].template, "ignorat la GET", "GET din greșeală nu șterge șablonul (ARGUS #9)");
  // Limita oficială UrlFetch (2082): câmpurile lungi sunt tăiate în adresă, iar o adresă tot prea lungă nu pleacă.
  const long = env2.c(`renderCustomTemplate("https://a.ro/wm-get?r={{reason}}", { reason: "ă".repeat(5000) }, "url")`);
  assert.ok(long.length < 2082, String(long.length));
  const s2 = Object.assign({}, cwList(env2)[0], { url: "https://a.ro/wm-get?" + "x".repeat(2000) + "{{reason}}{{advice}}{{headline}}" });
  const res = env2.sb.deliverCustomHook(s2, [env2.sb.webhookTestView()], "");
  assert.ok(/URL too long/.test(res.error), res.error);
});

test("webhook custom: validare — https public, câmpuri doar după domeniu, antete curate", () => {
  const env = buildSandbox();
  const bad = [
    [{ url: "http://api.tulceni.ro/x" }, /https/],
    [{ url: "https://localhost/x" }, /https/],
    [{ url: "https://{{site}}.evil.example/x" }, /https/],
    [{ method: "DELETE" }, /POST, PUT or GET/],
    [{ template: "{{password}}" }, /Unknown field: password/],
    [{ template: '{"a": {{site}}' }, /valid JSON/],
    [{ headerName: "Host", headerValue: "x" }, /header/],
    [{ headerName: "X-Token", headerValue: "a\r\nX-Evil: 1" }, /header/],
    [{ template: "x".repeat(4001) }, /too long/]
  ];
  for (const [cfg, re] of bad) assert.throws(() => cwSave(env, cfg), re, JSON.stringify(cfg).slice(0, 80));
  assert.throws(() => env.sb.apiSaveCustomWebhook({ enabled: true, method: "POST", url: "" }), /Paste a webhook address/);
  assert.strictEqual(cwList(env).length, 0, "nimic salvat după refuzuri");
});

test("webhook custom: adresa și valoarea antetului nu ajung în browser; gol = păstrează, „-” = șterge", () => {
  const env = buildSandbox();
  const url = "https://api.tulceni.ro/wm/SECRETPATH9876";
  cwSave(env, { url, headerName: "Authorization", headerValue: "Bearer TOPSECRET" });
  const ui = JSON.stringify(env.sb.apiGetDashboardData());
  assert.ok(!ui.includes("SECRETPATH") && !ui.includes("TOPSECRET"), "secret scăpat în payload");
  const cw = env.sb.apiGetDashboardData().customHooks.hooks[0];
  assert.strictEqual(cw.hasUrl, true);
  assert.strictEqual(cw.hasHeaderValue, true);
  assert.ok(cw.masked.startsWith("api.tulceni.ro/••••"));

  cwSave(env, { url: "", headerName: "Authorization", headerValue: "", template: "{{site}}" });
  let saved = cwList(env)[0];
  assert.strictEqual(saved.url, url);
  assert.strictEqual(saved.headerValue, "Bearer TOPSECRET");
  cwSave(env, { url: "", headerName: "Authorization", headerValue: "-" });
  saved = cwList(env)[0];
  assert.strictEqual(saved.headerValue, "");
  // Oprit cu bifa: adresa rămâne, alertele nu mai pleacă.
  cwSave(env, { enabled: false, url: "" });
  assert.strictEqual(env.sb.apiGetDashboardData().customHooks.hooks[0].enabled, false);
  assert.strictEqual(cwList(env)[0].url, url);
});

test("webhook custom: testul merge și cu bifa oprită; eroarea nu dezvăluie adresa", () => {
  const env = buildSandbox();
  const url = "https://api.tulceni.ro/wm/SECRETPATH9876";
  cwSave(env, { enabled: false, url });
  assert.strictEqual(env.sb.apiSendTestCustomWebhook(cwList(env)[0].id).ok, true);
  assert.strictEqual(JSON.parse(env.net.hooks[0].body).alerts[0].status, "TEST");
  env.net.hookThrow = true;
  let msg = "";
  try { env.sb.apiSendTestCustomWebhook(cwList(env)[0].id); } catch (e) { msg = e.message; }
  assert.ok(/did not accept the test/.test(msg), msg);
  assert.ok(!msg.includes("SECRETPATH"), "adresa a scăpat în eroare: " + msg);
  assert.ok(!env.logs.join("\n").includes("SECRETPATH"), "adresa a scăpat în log");
});

test("webhook custom: picat nu blochează Telegram; configurație coruptă nu trimite nimic", () => {
  const env = buildSandbox({ noSpreadsheet: true });
  tgOn(env);
  cwSave(env, {});
  env.net.hookStatus = 500;
  env.net.down.add(URL1); down2(env);
  assert.strictEqual(env.net.telegram.length, 1);
  assert.strictEqual(st(env).alertPending, false);

  const env2 = buildSandbox({ noSpreadsheet: true, props: { WM_V61_CUSTOM_HOOK_JSON: JSON.stringify({ enabled: true, url: "http://10.0.0.1/x", method: "POST" }) } });
  assert.strictEqual(cwList(env2)[0].enabled, false, "config coruptă rămâne vizibilă, dar oprită");
  const env3 = buildSandbox({ noSpreadsheet: true, props: { WM_V61_CUSTOM_HOOK_JSON: "{nu e json" } });
  assert.strictEqual(cwList(env3).length, 0);
});

// ================================================================ Discord (v6.2)
const DC = "https://discord.com/api/webhooks/123456789012345678/kKDdjXa1g9tKNs0-_yOwLyALC9gydEWP6gr9sHabuK1vuofjhQDDnlOclJeRIvYK-pj_";
const dcSave = (env, cfg) => env.sb.apiSaveDiscord(Object.assign({ enabled: true, url: DC, mention: "none", mentionId: "", threadId: "", silentRecovery: true }, cfg));
const dcBodies = env => env.net.hooks.filter(h => h.url.startsWith("https://discord.com/")).map(h => JSON.parse(h.body));

test("webhook custom: listă de până la 10, fiecare în setarea lui; al 11-lea refuzat; ștergere", () => {
  const env = buildSandbox({ noSpreadsheet: true });
  for (let i = 0; i < 10; i++) {
    env.sb.apiSaveCustomWebhook({ id: "", label: `H${i}`, enabled: true, method: "POST", url: `https://api${i}.tulceni.ro/hook`, template: "" });
  }
  const list = cwList(env);
  assert.strictEqual(list.length, 10);
  assert.deepStrictEqual(list.map(h => h.label), ["H0", "H1", "H2", "H3", "H4", "H5", "H6", "H7", "H8", "H9"], "ordinea se păstrează");
  // Cota Properties e 9 KB pe valoare: fiecare webhook are cheia lui, indexul ține doar ID-uri.
  assert.strictEqual(JSON.parse(env.props.WM_V62_CW_INDEX).length, 10);
  list.forEach(h => assert.ok(env.props[`WM_V62_CW_${h.id}`], h.id));
  assert.throws(() => env.sb.apiSaveCustomWebhook({ id: "", enabled: true, method: "POST", url: "https://x.tulceni.ro/" }), /at most 10/);

  env.net.down.add(URL1); down2(env);
  assert.strictEqual(env.net.hooks.length, 10, "fiecare webhook pornit primește alerta");
  assert.strictEqual(st(env).alertPending, false);

  env.sb.apiDeleteCustomWebhook(list[3].id);
  assert.strictEqual(cwList(env).length, 9);
  assert.strictEqual(env.props[`WM_V62_CW_${list[3].id}`], undefined, "cheia ștearsă de tot");
  assert.throws(() => env.sb.apiDeleteCustomWebhook(list[3].id), /no longer exists/);
  assert.strictEqual(env.sb.apiGetDashboardData().customHooks.max, 10);
});

test("webhook custom: cel unic din v6.1 apare primul și e mutat în listă la prima salvare", () => {
  const legacy = JSON.stringify({ enabled: true, url: "https://api.tulceni.ro/vechi", method: "POST", template: "", headerName: "", headerValue: "" });
  const env = buildSandbox({ noSpreadsheet: true, props: { WM_V61_CUSTOM_HOOK_JSON: legacy } });
  assert.strictEqual(cwList(env).length, 1);
  assert.strictEqual(cwList(env)[0].enabled, true, "merge fără nicio salvare");
  env.net.down.add(URL1); down2(env);
  assert.strictEqual(env.net.hooks[0].url, "https://api.tulceni.ro/vechi");
  env.sb.apiSaveCustomWebhook({ id: "", enabled: true, method: "POST", url: "https://api.tulceni.ro/nou" });
  const list = cwList(env);
  assert.deepStrictEqual(list.map(h => h.url), ["https://api.tulceni.ro/vechi", "https://api.tulceni.ro/nou"]);
  assert.strictEqual(env.props.WM_V61_CUSTOM_HOOK_JSON, undefined, "cheia veche nu mai rămâne pe lângă");
});

test("webhook custom: limita de 9 KB, tokenul rămâne doar pe același server, redirecturi blocate cu antet", () => {
  const env = buildSandbox();
  assert.throws(() => cwSave(env, { template: "€".repeat(4000) }), /9 KB/);
  cwSave(env, { headerName: "Authorization", headerValue: "Bearer VECHI" });
  cwSave(env, { url: "https://alt-server.example/hook", headerName: "Authorization", headerValue: "" });
  assert.strictEqual(cwList(env)[0].headerValue, "", "tokenul vechi nu pleacă la serverul nou (ARGUS #6)");
  for (const h of ["Content-Type", "user-agent", "USER-AGENT"]) assert.throws(() => cwSave(env, { headerName: h, headerValue: "x" }), /header/, h);

  cwSave(env, { url: CW, headerName: "Authorization", headerValue: "Bearer NOU" });
  const r = env.sb.buildCustomHookRequest(cwList(env)[0], [env.sb.webhookTestView()]);
  assert.strictEqual(r.req.followRedirects, false, "cu antet secret nu urmăm redirecturi (ARGUS #5)");
  env.net.hookStatus = 302;
  let msg = "";
  try { env.sb.apiSendTestCustomWebhook(cwList(env)[0].id); } catch (e) { msg = e.message; }
  assert.ok(/redirect not followed/.test(msg), msg);
  // „-” șterge adresa salvată (ARGUS #8).
  env.net.hookStatus = 200;
  cwSave(env, { enabled: false, url: "-" });
  assert.strictEqual(cwList(env)[0].url, "");
  // ARGUS re-audit: fără adresă, numele și șablonul rămân (altfel următorul Salvează le-ar șterge).
  cwSave(env, { enabled: false, url: CW, label: "API", template: "{{site}} e jos" });
  cwSave(env, { enabled: false, url: "-", label: "API", template: "{{site}} e jos" });
  assert.strictEqual(cwList(env)[0].label, "API");
  assert.strictEqual(cwList(env)[0].template, "{{site}} e jos");
  // Lock: cât rulează o verificare, salvarea spune clar de ce nu merge.
  env.lockState.busy = true;
  assert.throws(() => cwSave(env, { url: CW }), /Another check is running/);
  env.lockState.busy = false;
});

test("ARGUS #2: un preset livrat parțial nu se retrimite; restul pleacă tura următoare", () => {
  const env = buildSandbox({ noSpreadsheet: true });
  env.sb.apiSaveWebhooks(true, [{ preset: "ntfy", url: "https://ntfy.sh/alerte-mele" }], null);
  const targets = ["a", "b", "c"].map(n => ({ name: `site_${n}`, url: `https://${n}.exemplu.ro/` }));
  env.sb.apiSaveTargets(targets);
  targets.forEach(x => env.net.down.add(x.url));
  env.net.hookSeq.push({ code: 200 }, { code: 500 }, { code: 500 });
  down2(env);
  const first = env.net.hooks.length;
  env.advance(60000); run(env);
  const resent = env.net.hooks.slice(first).map(h => JSON.parse(h.body).title || "").join("\n");
  assert.ok(!resent.includes("site_a"), "site_a deja livrat a fost retrimis");
  assert.ok(resent.includes("site_b") && resent.includes("site_c"), resent);
});

test("ARGUS #1/#10: preset Discord cu thread_id; discordapp.com = discord.com la deduplicare", () => {
  const env = buildSandbox({ noSpreadsheet: true });
  env.sb.apiSaveWebhooks(true, [{ preset: "discord", url: DC + "?thread_id=222222222222222222" }], null);
  env.net.down.add(URL1); down2(env);
  assert.strictEqual(env.net.hooks[0].url, DC + "?wait=true&thread_id=222222222222222222");

  const env2 = buildSandbox({ noSpreadsheet: true });
  dcSave(env2, {});
  env2.sb.apiSaveWebhooks(true, [{ preset: "discord", url: DC.replace("discord.com/api/", "discordapp.com/api/v10/") }], null);
  env2.net.down.add(URL1); down2(env2);
  assert.strictEqual(env2.net.hooks.length, 1, "același webhook, altă scriere a adresei → tot un mesaj");
});

test("ARGUS #3: după termenul de trimitere nu mai pornește nicio cerere; starea se salvează", () => {
  const env = buildSandbox({ noSpreadsheet: true });
  dcSave(env, {});
  tgOn(env);
  env.sb.setSendDeadline(1);
  const delivered = env.sb.dispatchNotifications([{ targetName: "x", url: URL1, status: "UNAVAILABLE", errorType: "TIMEOUT", lastStateChange: "2026-12-18 08:00:00" }], env.sb.PropertiesService.getScriptProperties().getProperties(), null);
  env.sb.setSendDeadline(0);
  assert.strictEqual(delivered.size, 0);
  assert.strictEqual(env.net.hooks.length + env.net.telegram.length, 0, "a pornit cereri după termen");
  assert.strictEqual(env.sb.hasSendBudget(), true, "fără termen = fără limită");
});

test("ARGUS #4: IPv6 literal și .internal refuzate", () => {
  const env = buildSandbox();
  for (const bad of ["https://[::ffff:7f00:1]/", "https://[::ffff:a9fe:a9fe]/", "https://[0:0:0:0:0:0:0:1]/", "https://[64:ff9b::7f00:1]/", "https://[fec0::1]/", "https://[2001:4860:4860::8888]/", "https://metadata.google.internal/x"]) {
    assert.strictEqual(env.sb.isValidHttpUrl(bad), false, bad);
  }
});

test("ARGUS #11/#12: durata unui lot nu e raportată drept timp de răspuns; Discord se oprește și cu ID gol", () => {
  const env = buildSandbox();
  const v = env.sb.webhookAlertView({ targetName: "x", status: "UNAVAILABLE", responseTime: 4200, isBatchDuration: true, errorType: "TIMEOUT", lastStateChange: "2026-12-18 08:00:00" });
  assert.strictEqual(v.responseTimeMs, 0);
  dcSave(env, {});
  env.sb.apiSaveDiscord({ enabled: false, url: "", mention: "role", mentionId: "" });
  assert.strictEqual(env.sb.getDiscordSettings().wanted, false);
  env.sb.apiSaveDiscord({ enabled: false, url: "-" });
  assert.strictEqual(env.sb.getDiscordSettings().url, "", "„-” șterge tokenul Discord");
});


test("discord: alertă → POST ?wait=true, embed colorat cu câmpuri, nimeni pingat implicit", () => {
  const env = buildSandbox({ noSpreadsheet: true });
  dcSave(env, {});
  env.net.mode = "http";
  env.net.down.add(URL1); down2(env);
  const h = env.net.hooks[0];
  assert.strictEqual(h.url, DC + "?wait=true", "fără wait=true un mesaj nesalvat nu dă eroare (doc Discord)");
  assert.strictEqual(h.timeout, 15);
  const b = JSON.parse(h.body);
  assert.strictEqual(b.embeds.length, 1);
  const e = b.embeds[0];
  assert.strictEqual(e.color, 14427686);
  assert.ok(e.title.includes("tulceni_ro"));
  assert.ok(e.fields.some(f => f.value === "503"), "codul HTTP e câmp");
  assert.ok(/^\d{4}-\d\d-\d\dT/.test(e.timestamp));
  // Din v6.4 versiunea nu mai pleacă în afară: subsolul e doar numele.
  assert.strictEqual(e.footer.text, "Website Monitor");
  assert.deepStrictEqual(b.allowed_mentions, { parse: [] }, "nimic nu are voie să pingeze");
  assert.strictEqual(b.content, undefined);
  assert.strictEqual(st(env).alertPending, false);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(env.sb.apiGetDashboardData().channels)), ["discord"]);
});

test("discord: rol pingat doar la probleme; revenirea vine fără sunet (flag 1<<12)", () => {
  const env = buildSandbox({ noSpreadsheet: true });
  dcSave(env, { mention: "role", mentionId: "987654321098765432" });
  env.net.down.add(URL1); down2(env);
  let b = dcBodies(env)[0];
  assert.strictEqual(b.content, "<@&987654321098765432>");
  assert.deepStrictEqual(b.allowed_mentions, { parse: [], roles: ["987654321098765432"] });
  env.net.down.delete(URL1); env.advance(8 * 60000); run(env);
  b = dcBodies(env)[1];
  assert.strictEqual(b.embeds[0].color, 1409085, "verde la revenire");
  assert.strictEqual(b.content, undefined, "revenirea nu pingează");
  assert.strictEqual(b.flags, 4096);
  // Cu sunetul cerut și la reveniri: fără flag.
  const env2 = buildSandbox({ noSpreadsheet: true });
  dcSave(env2, { mention: "everyone", silentRecovery: false });
  assert.strictEqual(JSON.parse(JSON.stringify(env2.sb.buildDiscordMessages([env2.sb.webhookTestView()], env2.sb.getDiscordSettings())))[0].body.flags, undefined);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(env2.sb.discordMentionParts(env2.sb.getDiscordSettings(), true))), { content: "@everyone", allowed: { parse: ["everyone"] } });
});

test("discord: 25 de site-uri picate → mesaje de max 10 embed-uri și 6000 caractere, niciunul pierdut", () => {
  for (const viaPreset of [false, true]) {
    const env = buildSandbox({ noSpreadsheet: true });
    if (viaPreset) env.sb.apiSaveWebhooks(true, [{ preset: "discord", url: DC }], null);
    else dcSave(env, {});
    const targets = Array.from({ length: 25 }, (_, i) => ({ name: `site_${i}`, url: `https://s${i}.exemplu.ro/` }));
    env.sb.apiSaveTargets(targets);
    targets.forEach(x => env.net.down.add(x.url));
    down2(env);
    const bodies = dcBodies(env);
    assert.ok(bodies.length >= 3, `${viaPreset ? "preset" : "card"}: ${bodies.length} mesaje`);
    for (const b of bodies) {
      assert.ok(b.embeds.length <= 10);
      assert.ok(env.sb.discordEmbedChars ? b.embeds.reduce((n, e) => n + env.sb.discordEmbedChars(e), 0) <= 6000 : true);
    }
    const titles = bodies.flatMap(b => b.embeds.map(e => e.title)).join("\n");
    targets.forEach(x => assert.ok(titles.includes(x.name), `${x.name} lipsește (${viaPreset ? "preset" : "card"})`));
  }
});

test("discord: 429 — ascultă retry_after scurt; peste 5 s renunță curat și reîncearcă tura următoare", () => {
  const env = buildSandbox({ noSpreadsheet: true });
  dcSave(env, {});
  env.net.hookSeq.push({ code: 429, body: '{"message":"You are being rate limited.","retry_after":0.64,"global":false}' });
  env.net.down.add(URL1); down2(env);
  assert.ok(env.net.sleeps.includes(640), "a așteptat exact cât a cerut Discord");
  assert.strictEqual(st(env).alertPending, false);

  const env2 = buildSandbox({ noSpreadsheet: true });
  dcSave(env2, {});
  env2.net.hookSeq.push({ code: 429, body: '{"retry_after":64.57}' });
  env2.net.down.add(URL1); down2(env2);
  assert.ok(!env2.net.sleeps.some(ms => ms > 5000), "nu ține tura pe loc un minut");
  assert.strictEqual(st(env2).alertPending, true, "alerta rămâne de trimis");
  env2.advance(60000); run(env2);
  assert.strictEqual(st(env2).alertPending, false, "a plecat tura următoare");
});

test("discord: validare, normalizare, fir, și tokenul nu iese niciodată spre browser sau log", () => {
  const env = buildSandbox();
  for (const [cfg, re] of [
    [{ url: "https://evil.example/api/webhooks/123456789012345678/abc" }, /isn't a Discord/],
    [{ url: "http://discord.com/api/webhooks/123456789012345678/" + "a".repeat(68) }, /isn't a Discord/],
    [{ url: "https://discord.com/api/webhooks/12/abc" }, /isn't a Discord/],
    [{ mention: "role", mentionId: "abc" }, /17–20 digits/],
    [{ threadId: "12x" }, /thread ID/]
  ]) assert.throws(() => dcSave(env, cfg), re, JSON.stringify(cfg));
  assert.throws(() => env.sb.apiSaveDiscord({ enabled: true, url: "" }), /Discord webhook address first/);

  dcSave(env, { url: DC + "?wait=false#x", threadId: "111111111111111111" });
  assert.strictEqual(JSON.parse(env.props.WM_V62_DISCORD_JSON).url, DC, "query-ul lipit din Discord e curățat");
  const ui = JSON.stringify(env.sb.apiGetDashboardData());
  assert.ok(!ui.includes("kKDdjXa1g9"), "tokenul a ajuns în browser");
  assert.ok(env.sb.apiGetDashboardData().discord.masked.startsWith("discord.com/••••"));
  assert.strictEqual(env.sb.apiSendTestDiscord().ok, true);
  assert.ok(env.net.hooks[0].url.endsWith("?wait=true&thread_id=111111111111111111"));
  // Gol = păstrează adresa.
  dcSave(env, { url: "" });
  assert.strictEqual(JSON.parse(env.props.WM_V62_DISCORD_JSON).url, DC);
  env.net.hookThrow = true;
  let msg = "";
  try { env.sb.apiSendTestDiscord(); } catch (e) { msg = e.message; }
  assert.ok(/Discord did not accept/.test(msg) && !msg.includes("kKDdjXa1g9"), msg);
  assert.ok(!env.logs.join("\n").includes("kKDdjXa1g9"), "tokenul a ajuns în log");
});

test("discord: aceeași adresă și pe card și ca preset → un singur mesaj; config coruptă nu trimite", () => {
  const env = buildSandbox({ noSpreadsheet: true });
  dcSave(env, {});
  env.sb.apiSaveWebhooks(true, [{ preset: "discord", url: DC + "?wait=true" }, { preset: "slack", url: "https://hooks.slack.com/services/T/B/x" }], null);
  env.net.down.add(URL1); down2(env);
  assert.strictEqual(dcBodies(env).length, 1, "dublură");
  assert.ok(env.net.hooks.some(h => h.url.includes("slack")), "celelalte webhook-uri pleacă normal");

  const bad = buildSandbox({ noSpreadsheet: true, props: { WM_V62_DISCORD_JSON: JSON.stringify({ enabled: true, url: "https://evil.example/x" }) } });
  assert.strictEqual(bad.sb.getDiscordSettings().enabled, false);
  assert.strictEqual(buildSandbox({ props: { WM_V62_DISCORD_JSON: "{" } }).sb.getDiscordSettings().enabled, false);
});

test("timeout: din setările rapide (implicit 10 s), nu 360 s implicit (UrlFetchApp.timeoutSeconds)", () => {
  const env = buildSandbox({ noSpreadsheet: true });
  env.net.down.add(URL1); run(env);
  assert.strictEqual(env.net.lastCheckParams.timeoutSeconds, 10);
  assert.strictEqual(env.sb.buildRequestParams({ url: URL1 }).timeoutSeconds, 10);
  const custom = buildSandbox({ noSpreadsheet: true, props: { FETCH_TIMEOUT_SECONDS: "25" } });
  assert.strictEqual(custom.sb.buildRequestParams({ url: URL1 }).timeoutSeconds, 25);
});

// ================================================================ E-mail
test("e-mail: link spre foaie ca în scriptul original, fără atașament", () => {
  const header = ["Timestamp", "Target", "Status", "HTTP Code", "Response Time (ms)", "Error Type", "Error Details", "Retry Stage", "Alert Sent"];
  const env = buildSandbox({ sheetRows: [header, ["2026-12-17 10:00:00", "tulceni_ro", "OPERATIONAL", 200, 180, "-", "-", "-", "NO"]] });
  env.sb.apiSaveEmailSettings(true, "", "link");
  env.net.down.add(URL1); down2(env);
  const m = env.mail.sent[0];
  assert.strictEqual(m.to, OWNER);
  assert.ok(m.subject.startsWith("🔴") && m.subject.includes("tulceni_ro is down"), m.subject);
  assert.ok(!m.attachments, "modul link nu atașează");
  assert.ok(m.htmlBody.includes("https://docs.google.com/spreadsheets/d/abc123/edit#gid=777"), "linkul spre foaie");
  const iTop = m.htmlBody.indexOf("leads nowhere");
  const iDet = m.htmlBody.indexOf("TECHNICAL DETAILS");
  const iLink = m.htmlBody.indexOf("#gid=777");
  assert.ok(iTop > 0 && iDet > iTop && iLink > iDet, "simplu → detalii → link jos");
  assert.ok(m.inlineImages && m.inlineImages.wm_logo && m.inlineImages.wm_down, "logo + pictograma inline");
  assert.ok(m.htmlBody.includes("cid:wm_logo"));
  assert.strictEqual(env.getSheet()._rows[0][0], "Date and time", "antetul foii în limba aleasă");
  assert.strictEqual(env.getSheet()._rows[2][2], "UNAVAILABLE", "în foaie stau coduri neutre");
});

test("e-mail: modul „both” → link + CSV traduse", () => {
  const env = buildSandbox({ sheetRows: [["x"]] });
  env.sb.apiSetLanguage("ro");
  env.sb.apiSaveEmailSettings(true, "", "both");
  env.net.down.add(URL1); down2(env);
  const m = env.mail.sent[0];
  assert.ok(m.htmlBody.includes("#gid=777"));
  const full = m.attachments.find(b => b.getName().includes("-full-"));
  assert.ok(full && full._text.startsWith("\uFEFFData și ora;"), full && full._text.slice(0, 40));
});

test("e-mail: fără foaie, „link” cade elegant pe atașament", () => {
  const env = buildSandbox({ noSpreadsheet: true });
  env.sb.apiSaveEmailSettings(true, "", "link");
  env.net.down.add(URL1); down2(env);
  assert.strictEqual(env.mail.sent.length, 1);
  assert.ok(!env.mail.sent[0].htmlBody.includes("docs.google.com"));
});

test("e-mail: SSL galben, revenire verde, cu durata", () => {
  const env = buildSandbox({ noSpreadsheet: true });
  env.sb.apiSaveEmailSettings(true, "a@x.ro, b@y.ro", "attach");
  env.net.mode = "ssl"; env.net.down.add(URL1); down2(env);
  const m = env.mail.sent[0];
  assert.strictEqual(m.to, "a@x.ro,b@y.ro");
  assert.ok(m.subject.startsWith("🟡"), m.subject);
  env.net.down.clear(); env.advance(7 * 60000); run(env);
  const up = env.mail.sent[1];
  assert.ok(up.subject.startsWith("✅") && up.subject.includes("is back up"), up.subject);
  assert.ok(up.inlineImages.wm_up);
});

test("e-mail: cod HTTP explicat omenește", () => {
  const env = buildSandbox({ noSpreadsheet: true });
  env.sb.apiSaveEmailSettings(true, "", "attach");
  env.net.mode = "http"; env.net.down.add(URL1); down2(env);
  assert.ok(env.mail.sent[0].htmlBody.includes("service unavailable"), "503 tradus");
});

test("e-mail: dacă atașamentul pică, alerta pleacă oricum", () => {
  const env = buildSandbox({ noSpreadsheet: true });
  env.sb.apiSaveEmailSettings(true, "", "attach");
  env.mail.failWithAttachment = true;
  env.net.down.add(URL1); down2(env);
  assert.strictEqual(env.mail.sent.length, 1);
  assert.ok(env.mail.sent[0].body.includes("couldn't be attached"));
});

test("e-mail: cotă epuizată → reîncearcă tura următoare", () => {
  const env = buildSandbox({ noSpreadsheet: true });
  env.sb.apiSaveEmailSettings(true, "", "attach");
  env.mail.quota = 0;
  env.net.down.add(URL1); down2(env);
  assert.strictEqual(env.mail.sent.length, 0);
  assert.strictEqual(st(env).alertPending, true);
  env.mail.quota = 100; env.advance(60000); run(env);
  assert.strictEqual(env.mail.sent.length, 1);
  assert.strictEqual(st(env).alertPending, false);
});

test("e-mail: testul arată toate culorile și linkul spre foaie", () => {
  const env = buildSandbox({ sheetRows: [["x"]] });
  env.sb.apiSaveEmailSettings(false, "", "link");
  const r = env.sb.apiSendTestEmail();
  assert.ok(r.ok && r.linked && r.attachments === 0);
  const h = env.mail.sent[0].htmlBody;
  ["#DC2626", "#FACC15", "#C2410C", "#15803D"].forEach(c => assert.ok(h.includes(c), c));
});

test("e-mail: setarea veche „atașează: true” devine „both”", () => {
  const env = buildSandbox({ props: { WM_V5_MAIL_ATTACH: "true" } });
  assert.strictEqual(env.c("getEmailSettings().historyMode"), "both");
});

// ================================================================ Calendar
test("calendar: ciclu complet roșu → extins → verde, în limba aleasă", () => {
  const env = buildSandbox();
  env.sb.apiSaveCalendarSettings(true, "default", "");
  env.net.down.add(URL1); down2(env);
  const id = st(env).calendarEventId;
  const ev = env.primary._store.get(id);
  assert.ok(ev && ev.color === "11" && ev.title.includes("DOWN"), ev && ev.title);
  const endBefore = ev.end.getTime();
  env.advance(7 * 60000); run(env);
  assert.ok(ev.end.getTime() > endBefore);
  env.net.down.clear(); env.advance(7 * 60000); run(env);
  assert.strictEqual(ev.color, "10");
  assert.ok(ev.title.includes("RESOLVED"));
});

test("calendar: calendarul dedicat vechi (Incidente) e refolosit, nu clonat", () => {
  const env = buildSandbox();
  env.sb.CalendarApp.createCalendar("Website Monitor — Incidente");
  env.sb.apiSaveCalendarSettings(true, "dedicated", "");
  const n = [...env.calendars.values()].filter(c => c._name.startsWith("Website Monitor")).length;
  assert.strictEqual(n, 1);
});

// ================================================================ Regresii din v5.3
test("regresie: URL cu „timeout” nu păcălește clasificarea", () => {
  const env = buildSandbox();
  assert.strictEqual(env.sb.classifyError("Exception: Address unavailable: https://timeout-shop.ro/"), "DNS_FAILED");
  assert.strictEqual(env.sb.classifyError("Exception: Timeout: https://ok.ro/"), "TIMEOUT");
});

test("regresie: Telegram împarte alerta lungă sub 4096", () => {
  const env = buildSandbox({ noSpreadsheet: true });
  tgOn(env);
  const targets = Array.from({ length: 30 }, (_, i) => ({ name: `site_cu_nume_destul_de_lung_${i}`, url: `https://site-cu-nume-lung-${i}.exemplu.ro/pagina/foarte/adanca/` }));
  env.sb.apiSaveTargets(targets);
  targets.forEach(x => env.net.down.add(x.url));
  down2(env);
  assert.ok(env.net.telegram.length >= 2);
  assert.ok(env.net.telegram.every(m => m.length <= 4096));
  const all = env.net.telegram.join("\n");
  targets.forEach(x => assert.ok(all.includes(x.name), x.name));
});

test("regresie: „Check now” spune clar când altă verificare rulează", () => {
  const env = buildSandbox();
  env.lockState.busy = true;
  assert.throws(() => env.sb.apiRunManualCheck(), /Another check is running/);
  assert.strictEqual(env.sb.executeBatch(false, null), false);
});

test("regresie: uptime pe 7 zile din contorul zilnic", () => {
  const env = buildSandbox({ noSpreadsheet: true });
  for (let i = 0; i < 9; i++) { run(env); env.advance(7 * 60000); }
  env.net.down.add(URL1); run(env);
  const d = env.sb.apiGetDashboardData();
  assert.strictEqual(d.targets[0].checks7d, 10);
  assert.strictEqual(d.targets[0].uptimePct, 90);
});

test("regresie: un canal picat, altul merge → livrat", () => {
  const env = buildSandbox({ noSpreadsheet: true });
  tgOn(env); env.net.telegramFail = true;
  env.sb.apiSaveEmailSettings(true, "", "attach");
  env.net.down.add(URL1); down2(env);
  assert.strictEqual(env.mail.sent.length, 1);
  assert.strictEqual(st(env).alertPending, false);
});

test("regresie: fără niciun canal, monitorul merge și avertizează", () => {
  const env = buildSandbox({ noSpreadsheet: true });
  env.net.down.add(URL1); down2(env);
  assert.strictEqual(st(env).status, "UNAVAILABLE");
  assert.ok(env.logs.some(l => String(l).includes("No alert channel")));
});

test("regresie: stare v5.1 fără câmpuri noi se citește curat", () => {
  const env = buildSandbox();
  const s = env.sb.normalizeState({ status: "OPERATIONAL" });
  assert.strictEqual(s.calendarEventId, null);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.daily)), {});
});

for (const [s, n, err] of results) {
  console.log(`${s}  ${n}`);
  if (err) console.log(err);
}
const failed = results.filter(r => r[0] === "FAIL").length;
console.log(`\n${results.length - failed}/${results.length} teste trecute`);
process.exit(failed ? 1 : 0);
