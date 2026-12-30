// -----------------------------------------------------------------------------
// Canal „Webhook custom”: lipești orice adresă, alegi metoda, scrii corpul cum vrei tu
// -----------------------------------------------------------------------------
// Preset-urile din 64_Webhook acoperă serviciile cunoscute. Ăsta e pentru restul lumii: un API
// de-al tău, un Node-RED, un PHP pe tulceni.ro, un bot care vrea exact trei câmpuri și nimic altceva.
//
// Trei moduri, în funcție de ce completezi:
//   • doar adresa          → POST cu JSON-ul standard (același ca preset-ul „generic”), un lot pe tură
//   • adresa + șablon      → câte o cerere pe site, corpul e șablonul tău cu {{câmpuri}} completate
//   • metoda GET           → fără corp; câmpurile intră în adresă, codate URL (?site={{site}}&s={{status}})
//
// Escaparea depinde de unde ajunge valoarea, nu de ce crede omul că a scris:
//   șablon care începe cu { sau [  → JSON; valorile sunt escapate JSON, rezultatul TREBUIE să fie JSON valid
//   alt șablon                     → text simplu, valorile intră brute
//   adresă                         → encodeURIComponent, mereu
// Așa un motiv de eroare cu ghilimele („"fatal error"”) nu-ți sparge JSON-ul la 3 noaptea.

const CUSTOM_HOOK_METHODS = Object.freeze(["POST", "PUT", "GET"]);
const CUSTOM_HOOK_FIELDS = Object.freeze([
  "site", "url", "status", "category", "headline", "reason", "when", "advice",
  "error", "http", "ms", "downtime", "time", "lang"
]);
// {{version}} a existat până în v6.3. Un șablon vechi care îl folosește se salvează în continuare,
// dar câmpul iese gol: versiunea nu mai pleacă în afară.
const CUSTOM_HOOK_LEGACY_FIELDS = Object.freeze(["version"]);
// Antete pe care le pune UrlFetchApp sau semnătura noastră. Suprascrierea lor ar strica cererea.
// Content-Type are câmpul lui (contentType), User-Agent îl punem noi: dublate, cererea pleacă cu două valori.
const CUSTOM_HOOK_FORBIDDEN_HEADERS = Object.freeze(["host", "content-length", "transfer-encoding", "connection", "x-wm-signature", "x-wm-signature-v2", "x-wm-timestamp", "content-type", "user-agent"]);
const CUSTOM_HOOK_PLACEHOLDER = /\{\{\s*([A-Za-z]+)\s*\}\}/g;
const CUSTOM_HOOK_MAX_TEMPLATE = 4000;
// UrlFetchApp: referința spune „up to 2,082 characters”, pagina de cote spune „2 KB / call”.
// Luăm valoarea mai mică dintre cele două surse oficiale.
const URLFETCH_MAX_URL = 2048;
const CUSTOM_HOOK_MAX = 10;
// Cota Properties: 9 KB pe valoare. Lăsăm loc de siguranță; un șablon cu chirilice ocupă 2 octeți pe literă.
const PROPERTY_MAX_BYTES = 8500;
const CUSTOM_HOOK_ID_RE = /^[a-z0-9]{6,16}$/;

function customHookFields(view) {
  return {
    site: view.site,
    url: view.url || "",
    status: view.status,
    category: view.category,
    headline: view.headline,
    reason: view.reason,
    when: view.when,
    advice: view.advice || "",
    error: view.errorType || "",
    http: String(view.httpCode || 0),
    ms: String(view.responseTimeMs || 0),
    downtime: view.downtimeMs ? formatDurationMs(view.downtimeMs) : "",
    time: view.changedAt,
    lang: getLanguage()
  };
}

// Câmpurile care sunt mereu numere. Doar pe ele le poți scrie fără ghilimele în JSON: "code": {{http}}.
const CUSTOM_HOOK_NUMERIC = Object.freeze(["http", "ms"]);

/**
 * Date de probă cu tot ce strică de obicei un șablon: ghilimele, backslash, rând nou, diacritice, &.
 * Numerele primesc un număr: așa "code": {{http}} trece, iar "site": {{site}} (fără ghilimele) pică
 * la salvare, nu la 3 noaptea când chiar pică site-ul.
 */
function customHookProbeFields() {
  const nasty = "Șir \"cu\" ghilimele \\ și\nrând nou & ?=#";
  const out = {};
  CUSTOM_HOOK_FIELDS.forEach(f => { out[f] = CUSTOM_HOOK_NUMERIC.includes(f) ? "503" : nasty; });
  return out;
}

function customHookBodyKind(template) {
  const s = String(template || "").trim();
  if (!s) return "standard";
  // „{{site}} e picat” începe cu acoladă, dar e text: un JSON nu începe niciodată cu „{{”.
  return (s[0] === "[" || (s[0] === "{" && s[1] !== "{")) ? "json" : "text";
}

function renderCustomTemplate(template, fields, mode) {
  return String(template).replace(CUSTOM_HOOK_PLACEHOLDER, (m, name) => {
    const v = String(fields[name] === undefined ? "" : fields[name]);
    if (mode === "json") return JSON.stringify(v).slice(1, -1);
    // În adresă tăiem valorile lungi înainte de codare: UrlFetchApp refuză adrese peste 2082 de caractere.
    if (mode === "url") return encodeURIComponent(v.length > 240 ? `${v.slice(0, 239)}…` : v);
    return v;
  });
}

function unknownPlaceholders(text) {
  const bad = [];
  String(text || "").replace(CUSTOM_HOOK_PLACEHOLDER, (m, name) => {
    if (!CUSTOM_HOOK_FIELDS.includes(name) && !CUSTOM_HOOK_LEGACY_FIELDS.includes(name) && !bad.includes(name)) bad.push(name);
    return m;
  });
  return bad;
}

/**
 * Validează tot ce vine din panou. Aruncă erori traduse, pe înțelesul omului.
 * Nu atinge stocarea: saveCustomWebhook decide ce păstrează.
 */
function validateCustomHook(cfg) {
  const method = CUSTOM_HOOK_METHODS.includes(String(cfg.method || "").toUpperCase()) ? String(cfg.method).toUpperCase() : null;
  if (!method) throw new Error(t("err.cwMethod"));

  const url = String(cfg.url || "").trim();
  // Placeholder-ele au voie doar după domeniu. Un {{site}} în numele serverului ar trimite
  // alerta la o adresă construită din date pe care nu le controlezi.
  const authorityEnd = url.replace(/^https:\/\//i, "").search(/[/?#]/);
  const authority = authorityEnd === -1 ? url.replace(/^https:\/\//i, "") : url.replace(/^https:\/\//i, "").slice(0, authorityEnd);
  const probeUrl = renderCustomTemplate(url, customHookProbeFields(), "url");
  if (!/^https:\/\//i.test(url) || url.length > 2048 || authority.includes("{") || !isValidHttpUrl(probeUrl)) {
    throw new Error(t("err.cwUrl"));
  }

  const template = String(cfg.template || "");
  if (template.length > CUSTOM_HOOK_MAX_TEMPLATE) throw new Error(t("err.cwTooLong", { n: CUSTOM_HOOK_MAX_TEMPLATE }));
  const unknown = unknownPlaceholders(url + template);
  if (unknown.length) throw new Error(t("err.cwField", { name: unknown.join(", ") }));
  // La GET corpul nu pleacă, dar NU îl ștergem: cine a ales GET din greșeală nu-și pierde șablonul.
  if (method !== "GET" && customHookBodyKind(template) === "json") {
    try {
      JSON.parse(renderCustomTemplate(template, customHookProbeFields(), "json"));
    } catch (_) {
      throw new Error(t("err.cwJson"));
    }
  }

  const headerName = String(cfg.headerName || "").trim();
  const headerValue = String(cfg.headerValue || "");
  if (headerName) {
    if (!/^[A-Za-z0-9-]{1,64}$/.test(headerName) || CUSTOM_HOOK_FORBIDDEN_HEADERS.includes(headerName.toLowerCase())) {
      throw new Error(t("err.cwHeader"));
    }
    // CR/LF într-un antet = request smuggling. Nu negociem.
    if (/[\r\n]/.test(headerValue) || headerValue.length > 1024) throw new Error(t("err.cwHeader"));
  }

  const label = String(cfg.label || "").trim().replace(/\s+/g, " ").slice(0, 40);
  return {
    label: label,
    enabled: Boolean(cfg.enabled),
    url: url,
    method: method,
    template: template,
    headerName: headerName,
    headerValue: headerName ? headerValue : ""
  };
}

function utf8Bytes(str) {
  return unescape(encodeURIComponent(String(str))).length;
}

function hostOf(url) {
  const m = /^https:\/\/([^/?#]+)/i.exec(String(url || ""));
  return m ? m[1].toLowerCase() : "";
}

// ---------- Stocarea: o listă, fiecare webhook în setarea lui ----------
// De ce nu un singur JSON cu toată lista: zece șabloane de 4000 de caractere înseamnă 40 KB, iar o
// setare Apps Script ține 9 KB. Cu o cheie pe webhook, fiecare are cei 9 KB ai lui, iar indexul
// (WM_V62_CW_INDEX) e doar o listă de ID-uri scurte.

function customHookStorageKey(id) {
  return `${STORAGE.CUSTOM_HOOK_PREFIX}${id}`;
}

/** Webhook-ul unic din v6.1 apare ca primul din listă până la prima salvare, apoi e mutat în format nou. */
function legacyCustomHook(props) {
  let raw;
  try {
    raw = JSON.parse(props[STORAGE.CUSTOM_HOOK_JSON] || "null");
  } catch (_) {
    raw = null;
  }
  return raw && typeof raw === "object" && raw.url ? Object.assign({ id: "legacy01" }, raw) : null;
}

function readCustomHookIndex(props) {
  let ids;
  try {
    ids = JSON.parse(props[STORAGE.CUSTOM_HOOK_INDEX] || "null");
  } catch (_) {
    ids = null;
  }
  if (!Array.isArray(ids)) return null;
  return ids.filter(id => CUSTOM_HOOK_ID_RE.test(String(id))).slice(0, CUSTOM_HOOK_MAX);
}

function rawCustomHooks(props) {
  const ids = readCustomHookIndex(props);
  if (ids === null) {
    const legacy = legacyCustomHook(props);
    return legacy ? [legacy] : [];
  }
  return ids.map(id => {
    let raw;
    try {
      raw = JSON.parse(props[customHookStorageKey(id)] || "null");
    } catch (_) {
      raw = null;
    }
    return Object.assign({}, raw && typeof raw === "object" ? raw : {}, { id: id });
  });
}

function normalizeStoredCustomHook(raw, index) {
  const base = {
    id: raw.id, label: "", position: index + 1, enabled: false, wanted: Boolean(raw.enabled), url: "", method: "POST",
    template: "", headerName: "", headerValue: ""
  };
  if (!raw.url) {
    // Fără adresă nu trimite nimic, dar numele și șablonul tău rămân (altfel următorul Salvează le-ar șterge).
    try {
      const kept = validateCustomHook(Object.assign({}, raw, { url: "https://example.com/" }));
      return Object.assign(base, { label: kept.label, method: kept.method, template: kept.template, headerName: kept.headerName, headerValue: kept.headerValue });
    } catch (_) {
      return base;
    }
  }
  try {
    const clean = validateCustomHook(raw);
    return Object.assign(base, clean, { enabled: clean.enabled, wanted: clean.enabled });
  } catch (_) {
    // O intrare stricată (editată de mână în Script Properties) rămâne în listă, oprită, ca s-o poți șterge.
    return base;
  }
}

function getCustomWebhookList(allProps = null) {
  const props = allProps || PropertiesService.getScriptProperties().getProperties();
  return rawCustomHooks(props).map(normalizeStoredCustomHook);
}

function newCustomHookId(taken) {
  let id;
  do {
    id = (Date.now().toString(36) + Math.random().toString(36).slice(2)).slice(-10);
  } while (!CUSTOM_HOOK_ID_RE.test(id) || taken.includes(id));
  return id;
}

/** Mută webhook-ul din v6.1 în formatul listă. Idempotent: nu face nimic dacă indexul există. */
function migrateLegacyCustomHook(store, props) {
  if (readCustomHookIndex(props) !== null) return;
  const legacy = legacyCustomHook(props);
  const payload = { [STORAGE.CUSTOM_HOOK_INDEX]: JSON.stringify(legacy ? [legacy.id] : []) };
  if (legacy) {
    const copy = Object.assign({}, legacy);
    delete copy.id;
    payload[customHookStorageKey(legacy.id)] = JSON.stringify(copy);
  }
  store.setProperties(payload, false);
  if (legacy) store.deleteProperty(STORAGE.CUSTOM_HOOK_JSON);
}

/**
 * input = { id, label, enabled, url, method, template, headerName, headerValue }
 * id gol = webhook nou. url gol = păstrează adresa; „-” = șterge adresa (și oprește webhook-ul).
 * headerValue gol = păstrează valoarea, dar NUMAI dacă numele antetului și serverul au rămas aceleași:
 * un token pentru API-ul vechi nu pleacă la serverul nou doar pentru că ai schimbat adresa.
 * Întoarce id-ul salvat.
 */
/**
 * Indexul e citit, modificat și rescris: două taburi care salvează deodată ar pierde un webhook.
 * Folosim același lock ca motorul de verificare; dacă o verificare rulează, aștepți câteva secunde.
 */
function withCustomHookLock(fn) {
  // v6.2 aștepta 5 s și răspundea „ocupat” cât rula o verificare. Panoul așteaptă acum până la 30 s.
  return withScriptLock(fn);
}

function saveCustomWebhook(input) {
  return withCustomHookLock(() => saveCustomWebhookUnlocked(input));
}

function saveCustomWebhookUnlocked(input) {
  const store = PropertiesService.getScriptProperties();
  migrateLegacyCustomHook(store, store.getProperties());
  const props = store.getProperties();
  const ids = readCustomHookIndex(props) || [];
  const inId = String((input && input.id) || "");
  const isNew = !inId;
  if (!isNew && !ids.includes(inId)) throw new Error(t("err.cwGone"));
  if (isNew && ids.length >= CUSTOM_HOOK_MAX) throw new Error(t("err.cwMax", { n: CUSTOM_HOOK_MAX }));

  const cur = isNew ? normalizeStoredCustomHook({ id: "" }, 0) : normalizeStoredCustomHook(rawCustomHooks(props).find(h => h.id === inId), 0);
  const rawUrl = String((input && input.url) || "").trim();
  const url = rawUrl === "-" ? "" : (rawUrl || cur.url);
  const enabled = Boolean(input && input.enabled) && Boolean(url);
  if (Boolean(input && input.enabled) && !url) throw new Error(t("err.cwNone"));

  const headerName = String((input && input.headerName) || "").trim();
  const rawValue = String((input && input.headerValue) || "");
  let headerValue = rawValue;
  if (rawValue === "-") headerValue = "";
  else if (rawValue === "" && headerName && headerName.toLowerCase() === cur.headerName.toLowerCase() && hostOf(url) === hostOf(cur.url)) {
    headerValue = cur.headerValue;
  }

  const fields = {
    label: input && input.label,
    enabled: enabled,
    method: (input && input.method) || "POST",
    template: input && input.template,
    headerName: headerName,
    headerValue: headerValue
  };
  // Fără adresă nu are ce valida la URL; păstrăm restul ca să nu-ți pierzi șablonul.
  const clean = url ? validateCustomHook(Object.assign({ url: url }, fields)) : Object.assign(validateCustomHook(Object.assign({ url: "https://example.com/" }, fields)), { url: "", enabled: false });
  const json = JSON.stringify(clean);
  if (utf8Bytes(json) > PROPERTY_MAX_BYTES) throw new Error(t("err.cwTooBig"));

  const id = isNew ? newCustomHookId(ids) : inId;
  const nextIds = isNew ? ids.concat([id]) : ids;
  store.setProperties({ [customHookStorageKey(id)]: json, [STORAGE.CUSTOM_HOOK_INDEX]: JSON.stringify(nextIds) }, false);
  logMessage(`Custom webhook ${id} saved (enabled=${clean.enabled}, ${clean.method}, body=${customHookBodyKind(clean.template)}).`, "LOG");
  return id;
}

function deleteCustomWebhook(id) {
  return withCustomHookLock(() => deleteCustomWebhookUnlocked(id));
}

function deleteCustomWebhookUnlocked(id) {
  const store = PropertiesService.getScriptProperties();
  migrateLegacyCustomHook(store, store.getProperties());
  const ids = readCustomHookIndex(store.getProperties()) || [];
  if (!ids.includes(id)) throw new Error(t("err.cwGone"));
  store.setProperty(STORAGE.CUSTOM_HOOK_INDEX, JSON.stringify(ids.filter(x => x !== id)));
  store.deleteProperty(customHookStorageKey(id));
  logMessage(`Custom webhook ${id} deleted.`, "LOG");
}

function describeCustomWebhooksForUi(allProps) {
  return {
    hooks: getCustomWebhookList(allProps).map(h => ({
      id: h.id,
      label: h.label,
      position: h.position,
      enabled: h.enabled,
      wanted: h.wanted,
      hasUrl: Boolean(h.url),
      masked: h.url ? maskWebhookUrl(h.url) : "",
      method: h.method,
      template: h.template,
      headerName: h.headerName,
      hasHeaderValue: h.headerValue.length > 0
    })),
    max: CUSTOM_HOOK_MAX,
    methods: CUSTOM_HOOK_METHODS.slice(),
    fields: CUSTOM_HOOK_FIELDS.slice()
  };
}

/** O cerere: pentru lot (JSON standard) sau pentru un singur site (șablon / GET / URL cu câmpuri). */
function buildCustomHookRequest(settings, views) {
  const one = customHookFields(views[0]);
  const url = renderCustomTemplate(settings.url, one, "url");
  const headers = settings.headerName ? { [settings.headerName]: settings.headerValue } : {};
  // Cu un antet secret NU urmăm redirecționări: UrlFetch ar duce tokenul la orice adresă indică serverul.
  const follow = !settings.headerName;
  if (settings.method === "GET") return { url: url, req: { method: "get", headers: headers, followRedirects: follow } };

  const kind = customHookBodyKind(settings.template);
  if (kind === "standard") {
    return {
      url: url,
      req: { method: settings.method.toLowerCase(), headers: headers, followRedirects: follow, contentType: "application/json", body: JSON.stringify(getWebhookPresets().generic.build(views)) }
    };
  }
  return {
    url: url,
    req: {
      method: settings.method.toLowerCase(),
      headers: headers,
      followRedirects: follow,
      contentType: kind === "json" ? "application/json" : "text/plain; charset=utf-8",
      body: renderCustomTemplate(settings.template, one, kind === "json" ? "json" : "text")
    }
  };
}

/** Un lot are sens doar pentru JSON-ul standard. Orice {{câmp}} cere un site concret. */
function customHookIsPerAlert(settings) {
  return settings.method === "GET" ||
    customHookBodyKind(settings.template) !== "standard" ||
    /\{\{\s*[A-Za-z]+\s*\}\}/.test(settings.url);
}

function deliverCustomHook(settings, views, secret) {
  const batches = customHookIsPerAlert(settings) ? views.map(v => [v]) : [views];
  const delivered = [];
  let lastError = "";
  for (const batch of batches) {
    if (!hasSendBudget()) {
      lastError = "time budget spent";
      break;
    }
    const r = buildCustomHookRequest(settings, batch);
    // Un GET cu multe câmpuri lungi poate depăși limita UrlFetch. Eroare clară, nu o excepție oarbă.
    const res = r.url.length > URLFETCH_MAX_URL
      ? { ok: false, code: 0, error: `URL too long after filling fields (${r.url.length} > ${URLFETCH_MAX_URL})` }
      : fetchHookWithRetry(r.url, r.req, secret);
    if (res.ok) {
      batch.forEach(v => delivered.push(v.site));
    } else {
      lastError = res.error;
      logMessage(`Custom webhook (${maskWebhookUrl(settings.url)}) refused: ${res.error}`, "WARN");
      // Serverul care a refuzat un site le refuză și pe celelalte (cheie greșită, server căzut).
      // Nu-l mai bombardăm: site-urile rămase sunt reîncercate la tura următoare.
      break;
    }
  }
  return { delivered: delivered, error: lastError };
}

/** Livrat = reuniunea pe site a tuturor webhook-urilor custom pornite. Fiecare își are lotul lui. */
function sendCustomWebhookAlerts(alerts, list, secret) {
  const delivered = new Set();
  const active = (list || []).filter(h => h.enabled);
  if (active.length === 0 || alerts.length === 0) return delivered;
  const views = sortBySeverity(alerts).map(webhookAlertView);
  for (const hook of active) {
    if (!hasSendBudget()) {
      logMessage("Time budget spent; remaining custom webhooks move to the next run.", "WARN");
      break;
    }
    // Pe site, nu pe lot: dacă serverul tău refuză doar un site, celelalte rămân livrate.
    deliverCustomHook(hook, views, secret).delivered.forEach(name => delivered.add(name));
  }
  return delivered;
}

function sendCustomWebhookTest(settings, secret) {
  const res = deliverCustomHook(settings, [webhookTestView()], secret);
  return { ok: res.delivered.length > 0, error: res.error };
}
