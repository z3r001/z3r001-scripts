/**
 * Website Monitor — teste de regresie pe codul REAL (dist/Code.gs), rulat în simulatorul GAS.
 * Autor: Călin Cătălin Alexandru (z3r001) | c4talin+github.io@googlemail.com | https://tulceni.ro
 *
 * F0–F9 sunt defectele găsite la auditul v6.2 (pe v6.2 trebuie să pice). Q*, S*, B*, E*, R* acoperă
 * ce aduce v6.4: plafonul de cotă, setările rapide, mesajele fără marcă, erorile în română.
 * C* verifică faptul că fluxul normal a rămas neatins.
 *
 * Rulare:  node tests/regression.test.js                 (dist/Code.gs)
 *          node tests/regression.test.js cale/Code.gs    (orice build, de ex. originalul v6.2)
 */
"use strict";
const { createSim, makeResponse } = require("./gas-sim");
const CODE = process.argv[2] || "dist/Code.gs";
const TOKEN = "123456789:AAbbCCddEEffGGhhIIjjKKllMMnnOOppQQr";
const minute = 60000;
const tests = [];
const test = (id, title, fn) => tests.push({ id, title, fn });
const isTelegram = url => url.startsWith("https://api.telegram.org/");

function baseProps(targets, extra = {}) {
  return Object.assign({
    WM_V5_TARGETS_JSON: JSON.stringify(targets),
    TELEGRAM_BOT_TOKEN: TOKEN,
    TELEGRAM_CHAT_ID: "42",
    // Pragul clasic de 2 eșecuri și trigger la 1 minut, ca testele vechi să judece ca înainte.
    CONFIRMATION_RETRIES: "1",
    MONITOR_INTERVAL_MINUTES: "1"
  }, extra);
}
function site(name, interval = 7, extra = {}) {
  return Object.assign({ name, url: `https://${name}.example.ro/`, expectedCodes: [200], pollingIntervalMinutes: interval, enabled: true }, extra);
}
const loadState = (sim, name) => sim.eval("loadAllTargetStates(getConfiguredTargets(), PropertiesService.getScriptProperties().getProperties())")[name];
const has = (sim, expr) => { try { return typeof sim.eval(expr) === "function"; } catch (_) { return false; } };

// Ce primește executeBatch de la un trigger de timp adevărat (documentația Google, „Time-driven events”).
const TRIGGER_EVENT = () => ({ authMode: "FULL", "day-of-month": 20, "day-of-week": 7, hour: 11, minute: 0, month: 12, second: 0, timezone: "UTC", triggerUid: "4034124084959907503", "week-of-year": 51, year: 2026 });

// ------------------------------------------------------------------ defectele din audit
test("F0", "Trigger-ul de timp respectă intervalul fiecărui site", () => {
  const sim = createSim(CODE, { props: baseProps([site("t10", 10)]) });
  sim.fetchHandler = () => makeResponse(200, "ok");
  for (let m = 0; m < 30; m++) { sim.ctx.executeBatch(TRIGGER_EVENT()); sim.now += minute; }
  const n = sim.fetchCalls.length;
  return { ok: n === 3, detail: `site la 10 min, 30 de minute de trigger: ${n} verificări (corect: 3)` };
});

test("F1", "Telegram nu retrimite bucățile deja livrate", () => {
  const sim = createSim(CODE, { props: baseProps(Array.from({ length: 30 }, (_, i) => site(`s${String(i).padStart(2, "0")}`))) });
  let tg = 0;
  sim.fetchHandler = url => {
    if (!isTelegram(url)) return makeResponse(503, "down");
    tg++;
    return tg % 2 === 0 ? makeResponse(400, '{"ok":false,"description":"Bad Request"}') : makeResponse(200, '{"ok":true}');
  };
  const firstPartTexts = [];
  for (let i = 0; i < 6; i++) { sim.ctx.executeBatch(true); sim.now += minute; }
  sim.fetchCalls.filter(c => isTelegram(c.url)).forEach(c => firstPartTexts.push(JSON.parse(c.params.payload).text));
  // Un site din prima bucată (cel mai sever, primul sortat) nu are voie să apară în mai mult de un mesaj REUȘIT.
  const okTexts = firstPartTexts.filter((_, i) => i % 2 === 0);
  const s00 = okTexts.filter(t => t.includes("<b>s00 ")).length;
  return { ok: s00 === 1, detail: `s00 a ajuns în ${s00} mesaj(e) reușite pe Telegram` };
});

test("F2", "Un Cache rămas în urmă nu mai bate Properties", () => {
  const sim = createSim(CODE, { props: baseProps([site("alpha")]) });
  sim.fetchHandler = () => makeResponse(200, "ok");
  sim.ctx.executeBatch(true);
  sim.now += 10 * minute;
  sim.cachePutFails = true;
  sim.fetchHandler = () => makeResponse(503, "x");
  sim.ctx.executeBatch(true);
  const props = JSON.parse(sim.props.WM_V5_STATE_alpha).consecutiveFailures;
  const loaded = loadState(sim, "alpha").consecutiveFailures;
  return { ok: props === 1 && loaded === 1, detail: `Properties=${props}, motorul citește=${loaded}` };
});

test("F3", "Site șters și readăugat pornește curat", () => {
  const sim = createSim(CODE, { props: baseProps([site("beta")]) });
  sim.fetchHandler = url => (isTelegram(url) ? makeResponse(200, "{}") : makeResponse(503, "x"));
  for (let i = 0; i < 2; i++) { sim.ctx.executeBatch(true); sim.now += minute; }
  sim.ctx.saveConfiguredTargets([]);
  sim.ctx.saveConfiguredTargets([site("beta")]);
  const st = loadState(sim, "beta");
  return { ok: st.notifiedStatus === "OPERATIONAL" && st.status === "OPERATIONAL", detail: `stare după readăugare: ${st.status}/${st.notifiedStatus}` };
});

test("F4", "Salvarea din panou nu mai e suprascrisă de tura în curs", () => {
  // În GAS blocajul serializează cele două. Simulatorul nu are fire, deci verificăm că panoul cere blocajul.
  const sim = createSim(CODE, { props: baseProps([site("gamma"), site("delta")]) });
  let locked = 0;
  sim.ctx.LockService.getScriptLock = () => ({ tryLock: () => { locked++; return true; }, releaseLock: () => {} });
  sim.ctx.apiSaveTargets([site("delta")]);
  return { ok: locked >= 1, detail: `apiSaveTargets a cerut blocajul de ${locked} ori` };
});

test("F5", "Reset-ul din panou ia blocajul", () => {
  const sim = createSim(CODE, { props: baseProps([site("eps")]) });
  let locked = 0;
  sim.ctx.LockService.getScriptLock = () => ({ tryLock: () => { locked++; return true; }, releaseLock: () => {} });
  sim.ctx.apiResetStates();
  return { ok: locked >= 1, detail: `apiResetStates a cerut blocajul de ${locked} ori` };
});

function simulateDay(nSites, interval, timeoutS, siteInterval = 1) {
  const sim = createSim(CODE, { props: baseProps(Array.from({ length: nSites }, (_, i) => site(`d${i}`, siteInterval)),
    { MONITOR_INTERVAL_MINUTES: String(interval), FETCH_TIMEOUT_SECONDS: String(timeoutS) }) });
  const start = sim.now;
  let waited = 0;
  let checks = 0;
  sim.fetchHandler = (url, params) => {
    if (isTelegram(url)) return makeResponse(200, "{}");
    const ms = (params.timeoutSeconds || 360) * 1000;
    sim.now += ms; waited += ms; checks++;
    return new Error(`Exception: Expirare: ${url}`);
  };
  let runs = 0;
  for (let m = 0; m < 1440; m += interval) {
    sim.now = Math.max(sim.now, start + m * minute);
    sim.ctx.executeBatch(TRIGGER_EVENT());
    runs++;
  }
  // Rezerva pentru pornirile goale, cum o socotește și codul: 1,5 s fiecare, ca și cum n-ar exista poarta.
  const totalMin = (waited + runs * 1500) / 60000;
  return { waitedMin: Math.round(waited / 60000), totalMin: Math.round(totalMin), runs, checks };
}
test("F6", "Cota Google de 90 min/zi nu se poate termina, oricare ar fi intervalul și oricât ar tăcea site-urile", () => {
  const cases = [[1, 1, 10], [1, 3, 30], [5, 3, 30], [10, 1, 10], [10, 5, 30]].map(([iv, n, tmo]) => ({ iv, n, tmo, r: simulateDay(n, iv, tmo) }));
  const worst = Math.max(...cases.map(c => c.r.totalMin));
  const alive = cases.every(c => c.r.checks >= 40);
  return {
    ok: worst <= 80 && alive,
    detail: cases.map(c => `${c.n} site(s) căzute, la ${c.iv} min, timeout ${c.tmo} s: ${c.r.totalMin} min/zi, ${c.r.checks} verificări`).join("; ")
  };
});

test("F7", "Cota UrlFetch epuizată nu mai e „site picat”", () => {
  const sim = createSim(CODE, { props: baseProps([site("zeta")], { WM_V5_MAIL_ENABLED: "true", WM_V5_MAIL_TO: "owner@gmail.com" }) });
  sim.fetchHandler = () => makeResponse(200, "ok");
  sim.ctx.executeBatch(true);
  sim.now += 10 * minute;
  sim.fetchHandler = () => new Error("Exception: Service invoked too many times for one day: urlfetch.");
  for (let i = 0; i < 3; i++) { sim.ctx.executeBatch(true); sim.now += minute; }
  const st = JSON.parse(sim.props.WM_V5_STATE_zeta);
  return { ok: st.status === "OPERATIONAL" && sim.mails.length === 0, detail: `stare ${st.status}, e-mailuri trimise: ${sim.mails.length}` };
});

test("F8", "Pauza din panou nu se mai numără drept cădere", () => {
  const sim = createSim(CODE, { props: baseProps([site("eta")], { WM_V5_CAL_ENABLED: "true" }) });
  sim.fetchHandler = url => (isTelegram(url) ? makeResponse(200, "{}") : makeResponse(503, "x"));
  for (let i = 0; i < 2; i++) { sim.ctx.executeBatch(true); sim.now += minute; }
  const evId = JSON.parse(sim.props.WM_V5_STATE_eta).calendarEventId;
  sim.ctx.saveConfiguredTargets([site("eta", 7, { enabled: false })]);
  sim.now += 21 * 1440 * minute;
  sim.ctx.saveConfiguredTargets([site("eta")]);
  sim.fetchHandler = url => (isTelegram(url) ? makeResponse(200, "{}") : makeResponse(200, "ok"));
  const tgBefore = sim.fetchCalls.filter(c => isTelegram(c.url)).length;
  sim.ctx.executeBatch(true);
  const st = JSON.parse(sim.props.WM_V5_STATE_eta);
  const tgAfter = sim.fetchCalls.filter(c => isTelegram(c.url)).length - tgBefore;
  const ev = evId ? sim.events[evId] : null;
  const evDays = ev ? (ev.end - ev.start) / 86400000 : 0;
  return {
    ok: st.lastOutageDurationMs < 86400000 && tgAfter === 0 && evDays < 1,
    detail: `durata raportată: ${Math.round(st.lastOutageDurationMs / 60000)} min, alerte de revenire: ${tgAfter}, blocul din Calendar: ${evDays.toFixed(3)} zile`
  };
});

// ------------------------------------------------------------------ ce aduce v6.3
test("N3", "Guvernatorul rărește site-urile picate aproape de cotă", () => {
  const sim = createSim(CODE, { props: baseProps([site("g", 1)]) });
  if (!has(sim, "isRuntimeThrottled")) return { ok: false, detail: "guvernatorul lipsește" };
  sim.fetchHandler = url => (isTelegram(url) ? makeResponse(200, "{}") : makeResponse(503, "x"));
  for (let i = 0; i < 3; i++) { sim.ctx.executeBatch(TRIGGER_EVENT()); sim.now += minute; }
  const day = sim.eval(`dayKey(${sim.now})`);
  // 61 % din bugetul de lucru la 1 minut: peste pragul blând de 60 %.
  const budget = sim.eval("workBudgetMs(1)");
  sim.props.WM_V63_RUNTIME_24H = JSON.stringify({ [Math.floor(sim.now / 3600000)]: Math.ceil(budget * 0.61) });
  sim.ctx.invalidateNextDueGate();
  const before = sim.fetchCalls.length;
  for (let i = 0; i < 14; i++) { sim.ctx.executeBatch(TRIGGER_EVENT()); sim.now += minute; }
  const checks = sim.fetchCalls.slice(before).filter(c => !isTelegram(c.url)).length;
  return { ok: checks <= 1, detail: `site picat, interval 1 min, peste prag: ${checks} verificări în 14 minute` };
});

test("N4", "Doar domeniul („z3r0.go.ro”) e acceptat și primește https://", () => {
  const sim = createSim(CODE, {});
  const t = sim.ctx.sanitizeTargetDefinition({ name: "z3r0", url: "z3r0.go.ro" });
  const keep = sim.ctx.sanitizeTargetDefinition({ name: "x", url: "http://z3r0.go.ro/" });
  const bad = sim.ctx.sanitizeTargetDefinition({ name: "y", url: "localhost" });
  return { ok: Boolean(t) && t.url === "https://z3r0.go.ro/" && keep.url === "http://z3r0.go.ro/" && bad === null, detail: `z3r0.go.ro → ${t && t.url}` };
});

test("N5", "Semnătura webhook: UTF-8 explicit + oră semnată, cea veche neschimbată", () => {
  const sim = createSim(CODE, { props: baseProps([site("h")], { WM_V6_HOOKS_ENABLED: "true", WM_V6_HOOKS_JSON: JSON.stringify([{ preset: "generic", url: "https://hook.example.ro/x" }]), WM_V6_HOOKS_SECRET: "secret-de-test-1234" }) });
  sim.fetchHandler = () => makeResponse(200, "{}");
  sim.ctx.sendWebhookTest(sim.ctx.getWebhookSettings());
  const call = sim.fetchCalls.find(c => c.url === "https://hook.example.ro/x");
  const h = call.params.headers;
  const crypto = require("crypto");
  const v1 = "sha256=" + crypto.createHmac("sha256", "secret-de-test-1234").update(call.params.payload, "utf8").digest("hex");
  const v2 = h["X-WM-Timestamp"] ? "sha256=" + crypto.createHmac("sha256", "secret-de-test-1234").update(`${h["X-WM-Timestamp"]}.${call.params.payload}`, "utf8").digest("hex") : null;
  return { ok: h["X-WM-Signature"] === v1 && h["X-WM-Signature-V2"] === v2 && sim.hmacCharsets.every(c => c === "UTF-8"), detail: `v1 ${h["X-WM-Signature"] === v1 ? "ok" : "greșit"}, v2 ${h["X-WM-Signature-V2"] === v2 && v2 ? "ok" : "lipsă/greșit"}, set de caractere: ${[...new Set(sim.hmacCharsets)].join(",")}` };
});

test("N6", "E-mailul se poate opri chiar dacă în câmp e o adresă greșită", () => {
  const sim = createSim(CODE, { props: baseProps([site("m")], { WM_V5_MAIL_ENABLED: "true", WM_V5_MAIL_TO: "owner@gmail.com" }) });
  let err = null;
  try { sim.ctx.setEmailSettings(false, "nu-e-adresa", "link"); } catch (e) { err = e.message; }
  return { ok: !err && sim.props.WM_V5_MAIL_ENABLED === "false" && sim.props.WM_V5_MAIL_TO === "owner@gmail.com", detail: err ? `eroare: ${err}` : `oprit, adresa păstrată: ${sim.props.WM_V5_MAIL_TO}` };
});

test("N7", "Intervalul se măsoară de la pornirea verificării (un site lent nu sare un slot)", () => {
  const sim = createSim(CODE, { props: baseProps([site("slow", 10)]) });
  const start = sim.now;
  sim.fetchHandler = (url) => { if (!isTelegram(url)) sim.now += 19000; return makeResponse(200, "ok"); };
  const checkedAt = [];
  for (let m = 0; m <= 30; m += 5) {
    sim.now = Math.max(sim.now, start + m * minute);
    const before = sim.fetchCalls.length;
    sim.ctx.executeBatch(TRIGGER_EVENT());
    if (sim.fetchCalls.length > before) checkedAt.push(m);
  }
  return { ok: checkedAt.join(",") === "0,10,20,30", detail: `verificat la minutele: ${checkedAt.join(",")}` };
});

test("N8", "Timeout-ul vine din setări; un site deja picat primește cel mult 10 s", () => {
  const sim = createSim(CODE, { props: baseProps([site("p", 1)], { FETCH_TIMEOUT_SECONDS: "25" }) });
  sim.fetchHandler = (url) => (isTelegram(url) ? makeResponse(200, "{}") : new Error(`Exception: Timeout: ${url}`));
  for (let i = 0; i < 4; i++) { sim.ctx.executeBatch(TRIGGER_EVENT()); sim.now += minute; }
  const t = sim.fetchCalls.filter(c => !isTelegram(c.url)).map(c => c.params.timeoutSeconds);
  return { ok: t[0] === 25 && t[t.length - 1] === 10, detail: `timeout pe verificări: ${t.join(",")} s` };
});

// ------------------------------------------------------------------ v6.4: cotă, setări, marcă, limbă
test("Q1", "Pornirile goale trec doar prin poartă: fără blocaj, fără citirea Properties", () => {
  const sim = createSim(CODE, { props: baseProps([site("g", 10)]) });
  sim.fetchHandler = () => makeResponse(200, "ok");
  sim.ctx.executeBatch(TRIGGER_EVENT());
  const before = { locks: sim.lockTakes, reads: sim.propReads, fetches: sim.fetchCalls.length };
  for (let m = 1; m < 9; m++) { sim.now += minute; sim.ctx.executeBatch(TRIGGER_EVENT()); }
  const idle = { locks: sim.lockTakes - before.locks, reads: sim.propReads - before.reads, fetches: sim.fetchCalls.length - before.fetches };
  sim.now += 2 * minute; sim.ctx.executeBatch(TRIGGER_EVENT());
  const due = sim.fetchCalls.length - before.fetches;
  return { ok: idle.locks === 0 && idle.reads === 0 && idle.fetches === 0 && due === 1, detail: `8 porniri goale: ${idle.locks} blocaje, ${idle.reads} citiri Properties; la minutul 10: ${due} verificare` };
});

test("Q2", "Poarta se redeschide imediat după o schimbare din panou", () => {
  const sim = createSim(CODE, { props: baseProps([site("g", 10)]) });
  sim.fetchHandler = () => makeResponse(200, "ok");
  sim.ctx.executeBatch(TRIGGER_EVENT());
  sim.now += minute;
  sim.ctx.saveConfiguredTargets([site("g", 10), site("nou", 10)]);
  sim.ctx.executeBatch(TRIGGER_EVENT());
  const checkedNew = sim.fetchCalls.some(c => c.url.includes("nou."));
  return { ok: checkedNew, detail: checkedNew ? "site-ul adăugat e verificat la tura următoare" : "site-ul nou a așteptat poarta" };
});

test("Q3", "Bugetul amână site-urile care nu încap și le verifică pe rând, nu le uită", () => {
  const sim = createSim(CODE, { props: baseProps([site("a", 1), site("b", 1), site("c", 1)], { FETCH_TIMEOUT_SECONDS: "30" }) });
  const budget = sim.eval("workBudgetMs(1)");
  sim.props.WM_V63_RUNTIME_24H = JSON.stringify({ [Math.floor(sim.now / 3600000)]: budget - 50000 });
  sim.fetchHandler = () => makeResponse(200, "ok");
  sim.ctx.executeBatch(TRIGGER_EVENT());
  const first = sim.fetchCalls.map(c => c.url.split("//")[1][0]);
  return { ok: first.length === 1, detail: `cu 50 s rămase din buget, timeout 30 s: ${first.length} site verificat (${first.join(",")}), restul amânate` };
});

test("S1", "Setări rapide: validează, salvează cheile vechi, pune trigger-ul pe intervalul ales", () => {
  const sim = createSim(CODE, { props: baseProps([site("s", 10)]) });
  const errs = [];
  for (const bad of [{ intervalMinutes: 3, fetchTimeoutSeconds: 10, confirmationRetries: 2 }, { intervalMinutes: 5, fetchTimeoutSeconds: 31, confirmationRetries: 2 }, { intervalMinutes: 5, fetchTimeoutSeconds: 10, confirmationRetries: 6 }, { intervalMinutes: 5, fetchTimeoutSeconds: 2.5, confirmationRetries: 1 }]) {
    try { sim.ctx.saveMonitorSettings(bad); errs.push("acceptat"); } catch (e) { errs.push("respins"); }
  }
  const res = sim.ctx.saveMonitorSettings({ intervalMinutes: 5, fetchTimeoutSeconds: 12, confirmationRetries: 0 });
  const ok = errs.every(e => e === "respins") && sim.props.MONITOR_INTERVAL_MINUTES === "5" && sim.props.FETCH_TIMEOUT_SECONDS === "12" &&
    sim.props.CONFIRMATION_RETRIES === "0" && sim.triggers.length === 1 && sim.triggers[0].minutes === 5 && res.intervalMinutes === 5;
  const outsider = createSim(CODE, { activeUser: "" });
  let refused = false;
  try { outsider.ctx.saveMonitorSettings({ intervalMinutes: 1, fetchTimeoutSeconds: 1, confirmationRetries: 0 }); } catch (_) { refused = true; }
  return { ok: ok && refused, detail: `valori greșite: ${errs.join(", ")}; trigger: ${sim.triggers.map(t => t.minutes).join(",")} min; străin: ${refused ? "refuzat" : "ACCEPTAT"}` };
});

test("S2", "Reverificările din setări chiar schimbă pragul: 0 → alertă din primul eșec, 2 → după al treilea", () => {
  const count = retries => {
    const sim = createSim(CODE, { props: baseProps([site("r", 1)], { CONFIRMATION_RETRIES: String(retries) }) });
    sim.fetchHandler = url => (isTelegram(url) ? makeResponse(200, "{}") : makeResponse(503, "x"));
    let at = null;
    for (let m = 1; m <= 6 && at === null; m++) {
      sim.ctx.executeBatch(TRIGGER_EVENT());
      if (sim.fetchCalls.some(c => isTelegram(c.url))) at = sim.fetchCalls.filter(c => !isTelegram(c.url)).length;
      sim.now += 2 * minute;
    }
    return at;
  };
  const r0 = count(0), r1 = count(1), r2 = count(2);
  return { ok: r0 === 1 && r1 === 2 && r2 === 3, detail: `alerta pleacă după eșecul nr.: 0 reverificări → ${r0}, 1 → ${r1}, 2 → ${r2}` };
});

test("B1", "Nimic din ce pleacă în afară nu poartă versiunea sau tulceni.ro", () => {
  const sim = createSim(CODE, { props: baseProps([site("b", 1)], {
    WM_V5_MAIL_ENABLED: "true", WM_V5_MAIL_TO: "owner@gmail.com", WM_V5_CAL_ENABLED: "true",
    WM_V6_HOOKS_ENABLED: "true", WM_V6_HOOKS_SECRET: "secret-de-test-1234",
    WM_V6_HOOKS_JSON: JSON.stringify([{ preset: "generic", url: "https://hook.example.ro/g" }, { preset: "ntfy", url: "https://ntfy.sh/wm-test" }, { preset: "slack", url: "https://hooks.slack.com/services/T/B/x" }]),
    WM_V62_DISCORD_JSON: JSON.stringify({ enabled: true, url: "https://discord.com/api/webhooks/1/abc" }),
    WM_V64_GCHAT_JSON: JSON.stringify({ enabled: true, url: "https://chat.googleapis.com/v1/spaces/AAAAbcdEFgh/messages?key=AIzaSyDdI0hCZtE6vySjMm-WEfRq3CPzqKqqsHI&token=abcDEF123ghiJKL456" }),
    WM_V62_CW_INDEX: JSON.stringify(["cw0001"]),
    WM_V62_CW_cw0001: JSON.stringify({ id: "cw0001", enabled: true, method: "POST", url: "https://cw.example.ro/x", template: "", headerName: "", headerValue: "" })
  }) });
  let down = true;
  sim.fetchHandler = url => (url.includes("b.example.ro") ? (down ? makeResponse(503, "x") : makeResponse(200, "ok")) : makeResponse(200, '{"ok":true}'));
  for (let m = 0; m < 6; m++) { if (m === 4) down = false; sim.ctx.executeBatch(TRIGGER_EVENT()); sim.now += minute; }
  sim.ctx.sendWebhookTest(sim.ctx.getWebhookSettings());
  const version = sim.eval("APP_VERSION");
  const blobs = [];
  sim.fetchCalls.forEach(c => blobs.push(JSON.stringify({ u: c.url.includes("b.example.ro") ? "" : c.url, h: c.params && c.params.headers, p: c.params && c.params.payload })));
  sim.fetchCalls.filter(c => c.url.includes("b.example.ro")).forEach(c => blobs.push(JSON.stringify(c.params.headers)));
  sim.mails.forEach(m => blobs.push(`${m.subject}\n${m.body}\n${m.htmlBody}`));
  Object.values(sim.events).forEach(e => blobs.push(`${e.title}\n${e.desc}`));
  const leaks = blobs.filter(b => /tulceni/i.test(b) || b.includes(`v${version}`) || b.includes(`"version":"${version}"`) || b.includes(`/${version}`));
  const sentKinds = { fetch: sim.fetchCalls.length, mails: sim.mails.length, events: Object.keys(sim.events).length };
  return { ok: leaks.length === 0 && sentKinds.mails >= 2 && sentKinds.events >= 1, detail: `${blobs.length} mesaje verificate (${sentKinds.mails} e-mailuri, ${sentKinds.events} evenimente), scăpări: ${leaks.length}${leaks.length ? " — " + leaks[0].slice(0, 160) : ""}` };
});

test("E1", "Timeout-ul în română („Expirare”) e raportat ca timeout, nu „motiv neclar”", () => {
  const sim = createSim(CODE, {});
  const byWord = sim.ctx.classifyError("Exception: Expirare: https://z3r0.go.ro/");
  const byTime = sim.ctx.classifyError("Exception: Ceva necunoscut: https://z3r0.go.ro/", { durationMs: 29400, timeoutMs: 30000 });
  const dns = sim.ctx.classifyError("Exception: Adresă indisponibilă: https://z3r0.go.ro/");
  const fast = sim.ctx.classifyError("Exception: Ceva necunoscut: https://z3r0.go.ro/", { durationMs: 300, timeoutMs: 30000 });
  const site = sim.ctx.classifyError("Exception: Unexpected error: https://timeout-shop.ro/");
  return { ok: byWord === "TIMEOUT" && byTime === "TIMEOUT" && dns === "DNS_FAILED" && fast === "UNKNOWN" && site === "UNKNOWN", detail: `Expirare → ${byWord}; 29,4 s din 30 → ${byTime}; Adresă indisponibilă → ${dns}; eroare rapidă → ${fast}; „timeout-shop.ro” → ${site}` };
});

test("E2", "Cota epuizată în română sau în altă limbă: tura e neverificată, nu „site picat”", () => {
  const sim = createSim(CODE, {});
  const cases = ["Exception: Serviciul a fost apelat de prea multe ori într-o zi: urlfetch.", "Exception: Service invoked too many times for one day: urlfetch.", "Ausnahme: Dienst wurde zu oft aufgerufen: urlfetch.", "Exception: Expirare: https://z3r0.go.ro/"];
  const got = cases.map(c => sim.ctx.isGoogleServiceError(c));
  return { ok: got.join() === "true,true,true,false", detail: got.map((g, i) => `${cases[i].slice(11, 40)}… → ${g ? "Google" : "site"}`).join("; ") };
});

test("R1", "Alerta de revenire pleacă și după 14 ore în care scriptul n-a rulat (noaptea 27–28 decembrie)", () => {
  const sim = createSim(CODE, { props: baseProps([{ name: "z3r0.go.ro", url: "https://z3r0.go.ro/", pollingIntervalMinutes: 10, enabled: true }], { WM_V5_MAIL_ENABLED: "true", WM_V5_MAIL_TO: "owner@gmail.com", MONITOR_INTERVAL_MINUTES: "10" }) });
  sim.fetchHandler = url => (isTelegram(url) ? makeResponse(200, "{}") : new Error("Exception: Expirare: https://z3r0.go.ro/"));
  for (let i = 0; i < 4; i++) { sim.ctx.executeBatch(TRIGGER_EVENT()); sim.now += 10 * minute; }
  const downMails = sim.mails.length;
  sim.now += 14 * 3600000;
  sim.fetchHandler = url => (isTelegram(url) ? makeResponse(200, "{}") : makeResponse(200, "ok"));
  sim.ctx.executeBatch(TRIGGER_EVENT());
  const back = sim.mails.slice(downMails).map(m => m.subject);
  const st = JSON.parse(sim.props["WM_V5_STATE_z3r0.go.ro"]);
  return { ok: downMails === 1 && back.length === 1 && st.lastErrorType === null, detail: `la cădere: ${downMails} e-mail; la revenire: ${back.join(" | ") || "NIMIC"}` };
});

test("G1", "Google Chat: adresa se validează și se curăță; tokenul nu ajunge în panou", () => {
  const sim = createSim(CODE, { props: baseProps([site("g", 1)]) });
  const good = "https://chat.googleapis.com/v1/spaces/AAAAbcdEFgh/messages?key=AIzaSyDdI0hCZtE6vySjMm-WEfRq3CPzqKqqsHI&token=abcDEF123ghiJKL456-xyz%3D";
  const bad = ["https://chat.google.com/v1/spaces/AAAAbcdEFgh/messages?key=x&token=y", "https://chat.googleapis.com/v1/spaces/AAAAbcdEFgh/messages?key=AIzaSyDdI0hCZtE6vySjMm", "http://chat.googleapis.com/v1/spaces/AAAAbcdEFgh/messages?key=AIzaSyDdI0hCZtE6vySjMm-WEf&token=abcDEF123ghiJKL"];
  const refused = bad.map(u => { try { sim.ctx.apiSaveGoogleChat({ enabled: true, url: u }); return "acceptat"; } catch (_) { return "respins"; } });
  sim.ctx.apiSaveGoogleChat({ enabled: true, url: `${good}&messageReplyOption=REPLY_MESSAGE_OR_FAIL` });
  const stored = JSON.parse(sim.props.WM_V64_GCHAT_JSON);
  const ui = JSON.stringify(sim.ctx.apiGetDashboardData().googleChat);
  const ok = refused.every(r => r === "respins") && stored.url === good && stored.enabled && !ui.includes("abcDEF123") && JSON.parse(ui).enabled;
  return { ok, detail: `adrese greșite: ${refused.join(", ")}; parametru străin scos: ${stored.url === good}; token în panou: ${ui.includes("abcDEF123") ? "DA" : "nu"}` };
});

test("G2", "Google Chat: un mesaj pe site, în firul lui, cu formatul cerut de Google", () => {
  const url = "https://chat.googleapis.com/v1/spaces/AAAAbcdEFgh/messages?key=AIzaSyDdI0hCZtE6vySjMm-WEfRq3CPzqKqqsHI&token=abcDEF123ghiJKL456";
  const sim = createSim(CODE, { props: baseProps([site("a", 1), site("b", 1)], { TELEGRAM_BOT_TOKEN: "", WM_V64_GCHAT_JSON: JSON.stringify({ enabled: true, url, threadPerSite: true }) }) });
  let down = true;
  sim.fetchHandler = u => (u.includes("example.ro") ? (down ? makeResponse(503, "x") : makeResponse(200, "ok")) : makeResponse(200, '{"name":"spaces/x/messages/y"}'));
  for (let m = 0; m < 3; m++) { sim.ctx.executeBatch(TRIGGER_EVENT()); sim.now += minute; }
  down = false;
  for (let m = 0; m < 2; m++) { sim.ctx.executeBatch(TRIGGER_EVENT()); sim.now += minute; }
  const calls = sim.fetchCalls.filter(c => c.url.startsWith("https://chat.googleapis.com/"));
  const bodies = calls.map(c => JSON.parse(c.params.payload));
  const keyOf = name => bodies.filter(b => b.text.includes(`${name}.example.ro`) || b.text.includes(` ${name} `) || b.text.includes(`|${name}>`)).map(b => b.thread && b.thread.threadKey);
  const ka = keyOf("a"), kb = keyOf("b");
  const ok = calls.length === 4 && calls.every(c => c.url.endsWith("&messageReplyOption=REPLY_MESSAGE_FALLBACK_TO_NEW_THREAD") && c.params.contentType === "application/json; charset=UTF-8")
    && ka.length === 2 && ka[0] === ka[1] && kb.length === 2 && kb[0] === kb[1] && ka[0] !== kb[0];
  return { ok, detail: `${calls.length} mesaje (2 căderi + 2 reveniri); fir a: ${ka.join("=")}; fir b: ${kb.join("=")}` };
});

test("G3", "Google Chat pus și pe card, și în lista de webhook-uri: pleacă o singură dată", () => {
  const url = "https://chat.googleapis.com/v1/spaces/AAAAbcdEFgh/messages?key=AIzaSyDdI0hCZtE6vySjMm-WEfRq3CPzqKqqsHI&token=abcDEF123ghiJKL456";
  const sim = createSim(CODE, { props: baseProps([site("d", 1)], { TELEGRAM_BOT_TOKEN: "",
    WM_V64_GCHAT_JSON: JSON.stringify({ enabled: true, url }),
    WM_V6_HOOKS_ENABLED: "true", WM_V6_HOOKS_JSON: JSON.stringify([{ preset: "gchat", url: url.replace("key=AIzaSyDdI0hCZtE6vySjMm-WEfRq3CPzqKqqsHI&token=abcDEF123ghiJKL456", "token=abcDEF123ghiJKL456&key=AIzaSyDdI0hCZtE6vySjMm-WEfRq3CPzqKqqsHI") }]) }) });
  sim.fetchHandler = u => (u.includes("example.ro") ? makeResponse(503, "x") : makeResponse(200, "{}"));
  for (let m = 0; m < 3; m++) { sim.ctx.executeBatch(TRIGGER_EVENT()); sim.now += minute; }
  const n = sim.fetchCalls.filter(c => c.url.startsWith("https://chat.googleapis.com/")).length;
  return { ok: n === 1, detail: `${n} mesaj(e) în Google Chat pentru o cădere` };
});

test("S3", "Din panou, salvarea setărilor nu pornește o verificare oprită; din pagina rapidă, da", () => {
  const sim = createSim(CODE, { props: baseProps([site("s", 10)]) });
  sim.ctx.apiSaveMonitorSettings({ intervalMinutes: 5, fetchTimeoutSeconds: 10, confirmationRetries: 2 });
  const fromPanel = sim.triggers.length;
  sim.ctx.installTrigger();
  sim.ctx.apiSaveMonitorSettings({ intervalMinutes: 1, fetchTimeoutSeconds: 10, confirmationRetries: 2 });
  const runningMin = sim.triggers.map(t => t.minutes).join(",");
  sim.ctx.removeTrigger ? sim.ctx.removeTrigger() : (sim.triggers.length = 0);
  sim.ctx.saveMonitorSettings({ intervalMinutes: 10, fetchTimeoutSeconds: 10, confirmationRetries: 2 });
  const fromPage = sim.triggers.length;
  return { ok: fromPanel === 0 && runningMin === "1" && fromPage === 1 && sim.props.MONITOR_INTERVAL_MINUTES === "10", detail: `oprită + salvat din panou: ${fromPanel} trigger; pornită + salvat: la ${runningMin} min; din pagina rapidă: ${fromPage} trigger` };
});

// ------------------------------------------------------------------ control: ce mergea trebuie să meargă
test("C1", "O cădere + o revenire = exact 2 mesaje Telegram", () => {
  const sim = createSim(CODE, { props: baseProps([site("ok1", 7)]) });
  let down = true;
  sim.fetchHandler = url => (isTelegram(url) ? makeResponse(200, "{}") : (down ? makeResponse(503, "x") : makeResponse(200, "ok")));
  for (let m = 0; m < 40; m++) { if (m === 25) down = false; sim.ctx.executeBatch(TRIGGER_EVENT()); sim.now += minute; }
  const n = sim.fetchCalls.filter(c => isTelegram(c.url)).length;
  return { ok: n === 2, detail: `${n} mesaje` };
});

test("C2", "Un singur eșec scurt nu trimite nicio alertă", () => {
  const sim = createSim(CODE, { props: baseProps([site("blip", 7)]) });
  let k = 0;
  sim.fetchHandler = url => (isTelegram(url) ? makeResponse(200, "{}") : (k++ === 1 ? makeResponse(503, "x") : makeResponse(200, "ok")));
  for (let m = 0; m < 30; m++) { sim.ctx.executeBatch(TRIGGER_EVENT()); sim.now += minute; }
  const n = sim.fetchCalls.filter(c => isTelegram(c.url)).length;
  return { ok: n === 0, detail: `${n} mesaje` };
});

test("C3", "Redenumirea păstrează istoricul site-ului", () => {
  const sim = createSim(CODE, { props: baseProps([site("vechi", 7)]) });
  sim.fetchHandler = () => makeResponse(200, "ok");
  for (let i = 0; i < 3; i++) { sim.ctx.executeBatch(true); sim.now += 10 * minute; }
  sim.ctx.saveConfiguredTargets([site("nou", 7)], { vechi: "nou" });
  const st = loadState(sim, "nou");
  const checks = Object.values(st.daily).reduce((a, v) => a + v[1], 0);
  return { ok: checks === 3 && !("WM_V5_STATE_vechi" in sim.props), detail: `verificări moștenite: ${checks}` };
});

test("C4", "Telegram la 30 de site-uri: fiecare site apare o dată, nicio bucată peste 4096", () => {
  const sim = createSim(CODE, {});
  const alerts = Array.from({ length: 30 }, (_, i) => ({ targetName: `s${i}`, status: "UNAVAILABLE", errorType: "HTTP_ERROR", httpCode: 503, lastStateChange: "2026-12-20 11:00:00", outageStartedAtMs: 1, url: `https://s${i}.example.ro/` }));
  const msgs = sim.ctx.formatTelegramMessages(alerts);
  const all = msgs.join("\n");
  const each = alerts.every(a => all.split(`<b>${a.targetName} `).length === 2);
  return { ok: each && msgs.every(m => m.length <= 4096), detail: `${msgs.length} bucăți, cea mai lungă ${Math.max(...msgs.map(m => m.length))} caractere` };
});

test("C5", "Panoul refuză pe oricine nu e proprietarul", () => {
  const sim = createSim(CODE, { activeUser: "" });
  let refused = false;
  try { sim.ctx.apiGetDashboardData(); } catch (_) { refused = true; }
  return { ok: refused, detail: refused ? "refuzat" : "ACCES PERMIS" };
});

let failed = 0;
for (const tc of tests) {
  let r;
  try { r = tc.fn(); } catch (e) { r = { ok: false, detail: `excepție: ${e.message}` }; }
  if (!r.ok) failed++;
  console.log(`[${r.ok ? "PASS" : "FAIL"}] ${tc.id} — ${tc.title}\n        ${r.detail}`);
}
console.log(`\n${tests.length - failed}/${tests.length} teste trecute pe ${CODE}`);
process.exitCode = failed ? 1 : 0;
