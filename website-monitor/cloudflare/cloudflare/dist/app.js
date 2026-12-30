// Generat de cloudflare/tools/build-worker.cjs din dist/Code.gs. Nu-l edita de mână: modifici src/ și rulezi build-ul.
// Website Monitor — Călin Cătălin Alexandru (z3r001) | c4talin+github.io@googlemail.com | https://tulceni.ro
import { PropertiesService, CacheService, LockService, UrlFetchApp, Utilities, MailApp, ScriptApp, Session, HtmlService, SpreadsheetApp, CalendarApp, Logger, HTML_FILES } from "../src/gas-runtime.js";
const WM_PLATFORM = "workers";
/**
 * Website Monitor v6.4 — build într-un singur fișier
 * Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)
 * Generat din src/ de tools/build-dist.js. Pentru modificări editează modulele din src/.
 */
// ===== 00_Config.gs =====
/**
 * Website Monitor v6.4 — configurație și constante (Google Apps Script)
 * Autor: Călin Cătălin Alexandru (z3r001) | c4talin+github.io@googlemail.com | https://tulceni.ro
 * Licență: Proprietar și Confidențial - Toate drepturile rezervate.
 *
 * "În mijlocul haosului se află și oportunitatea." — Sun Tzu, Arta Războiului
 *
 * Decizii arhitecturale cheie:
 * - Dual-mode nativ: rulează standalone ca Web App (doGet -> Index.html) sau legat de un Google Sheet.
 * - Target-urile editate din UI persistă în ScriptProperties (WM_V5_TARGETS_JSON), iar CONFIG.TARGETS
 *   servește doar ca seed inițial la prima rulare.
 * - Trigger-ul bate la intervalul ales în setări (1, 5 sau 10 minute, implicit 10), iar planificatorul
 *   evaluează fiecare site la intervalul propriu, niciodată mai des decât trigger-ul.
 * - Anti-SSRF activ: blochează loopback, link-local (169.254.0.0/16) și clasele private RFC1918.
 * - v5.2: fiecare incident confirmat devine un bloc real în Google Calendar, care crește cât timp
 *   site-ul e jos și se închide singur la revenire. Ideea vine din Website Monitor 5.0 al lui
 *   Amit Agarwal (labnol/website-monitor, MIT), dar acolo era un eveniment de 0 minute cu reminder
 *   SMS, mort de când Google a tăiat SMS-urile din Calendar. Aici e scris de la zero.
 * - v5.3: alertă pe e-mail colorată pe tip de problemă, cu istoricul complet atașat ca CSV.
 * - v6.0: istoricul vine implicit ca link spre foaie, exact ca la labnol (card jos, arată ca un atașament);
 *   CSV-ul atașat rămâne opțiune („attach” / „both”).
 *   Tot ce vede omul e scris într-o română normală, nu în coduri de stare.
 * - Panoul și API-ul răspund doar proprietarului scriptului, oricum ar fi publicat Web App-ul.
 * - v6.0: proiect modular (un fișier pe responsabilitate, independent de ordinea de încărcare),
 *   14 limbi europene cu engleza implicit și canal Webhook pentru IFTTT, Make, Zapier, n8n,
 *   Home Assistant, Discord, Slack, Google Chat și ntfy.
 * - v6.1: webhook custom (orice adresă, POST/PUT/GET, șablon cu {{câmpuri}}, antet opțional),
 *   identitatea vizuală integrată (monograma WM, iconițe semantice, comutatoare iOS, sticlă mată),
 *   anti-SSRF întărit (IP-uri deghizate în hex sau scurte, CGNAT 100.64/10).
 * - v6.3: reparațiile din auditul v6.2. Cota de 90 min/zi nu mai moare în timpul unei căderi
 *   (timeout 20 s, 10 s pentru site-urile deja picate, trigger la 5 min când intervalele permit,
 *   guvernator de rulare); o eroare a lui Google nu mai e „site picat”; Telegram numără livrarea pe
 *   bucată; Cache-ul vechi nu mai bate Properties; panoul salvează sub blocaj; pauza nu e cădere.
 * - v6.4: plafon de cotă care nu se poate depăși, oricare ar fi intervalul (inclusiv 1 minut) și oricât
 *   ar tăcea un site: înainte de fiecare tură socotim cât ar costa în cel mai rău caz și o tăiem dacă nu
 *   încape. Pornirile goale ale trigger-ului ies aproape gratis (o singură citire din Cache). Interval,
 *   timeout și reverificări din pagina de setări rapide (?page=settings). Mesajele trimise în afară nu
 *   mai poartă versiunea și numele autorului.
 *
 * Harta modulelor:
 *   00_Config        constante, chei de stocare, setări implicite
 *   01_I18n          motorul de traduceri; i18n/xx.gs = un fișier pe limbă
 *   05_Language      ce frază se potrivește cărei situații (fără texte brute)
 *   10_Util          formatare, escapare, loguri, validare URL
 *   15_MonitorSettings  interval, timeout, reverificări (pagina de setări rapide)
 *   20_Targets       lista de site-uri
 *   30_State         starea fiecărui site + statistici zilnice
 *   31_Transitions   mașina de stări: picat / revenit / reverificare
 *   40_Checks        verificarea HTTP, SSL și conținut
 *   50_Engine        tura de verificare: blocaj, planificator, salvare
 *   60_Channels      registrul canalelor de alertă
 *   61_Telegram, 62_Email, 63_Calendar, 64_Webhook, 65_CustomWebhook, 66_Discord, 67_GoogleChat   câte un canal
 *   70_AuditLog      jurnalul din Google Sheets
 *   80_WebApp        doGet, include(), meniu, acces doar pentru proprietar
 *   81_Api           funcțiile apelate din panou
 *   90_Admin         funcții de rulat direct din editor
 *   Settings.html    pagina de setări rapide, accesibilă cu cititor de ecran
 *   Index.html       scheletul panoului; ui/Styles + ui/StylesV6 + ui/StylesV61 = CSS, ui/Icons = sprite SVG,
 *                    ui/js/* = JS pe module
 *   appsscript.json  manifestul: V8, fus orar, web app doar pentru proprietar
 *
 * Regula de aur: la nivel de fișier nu se apelează nimic din alt fișier. Doar declarații.
 * Apps Script încarcă fișierele în ordinea din proiect, iar ordinea aia nu o controlezi după un copy-paste.
 */

const APP_VERSION = "6.4";

// -----------------------------------------------------------------------------
// Configurație implicită (seed la prima pornire, înainte de editarea din UI)
// -----------------------------------------------------------------------------
const CONFIG = {
  TARGETS: [
    {
      name: "tulceni_ro",
      url: "https://www.tulceni.ro/",
      expectedCodes: [200],
      expectedBodySubstring: "",
      forbiddenBodySubstrings: [
        "error establishing a database connection",
        "fatal error:",
        "account suspended"
      ],
      pollingIntervalMinutes: 10,
      validateSsl: true,
      followRedirects: true,
      enabled: true
    }
  ],
  TELEGRAM: {
    BOT_TOKEN: "YOUR_BOT_TOKEN_HERE",
    CHAT_ID: "YOUR_CHAT_ID_HERE",
    API_URL: "https://api.telegram.org/bot"
  },
  RESILIENCE: {
    DEFAULT_POLLING_MINUTES: 10,
    JITTER_TOLERANCE_MS: 15000,
    PARALLEL_THRESHOLD: 6,
    EXECUTION_BUDGET_GUARD_MS: 240000,
    INITIAL_BACKOFF_MS: 60000,
    MAX_BACKOFF_MS: 300000,
    JITTER_FACTOR: 0.15,
    MAX_BODY_INSPECT_BYTES: 32768,
    // Timeout-ul și reverificările vin din pagina de setări (15_MonitorSettings, implicit 10 s și 2).
    // Pentru un site deja anunțat ca picat vrem doar să aflăm dacă a revenit: cel mult atât.
    CONFIRMED_DOWN_TIMEOUT_S: 10,
    // Telegram, Discord, webhook-uri: un serviciu de notificare care nu răspunde în 15 s nu
    // trebuie să țină pe loc celelalte canale.
    HOOK_TIMEOUT_S: 15,
    // După 4,5 minute nu mai pornim nicio cerere de alertă. Apps Script taie la 6, iar cea mai lungă
    // cerere pornită chiar la termen (Telegram: încercare 15 s + așteptare 15 s + încercare 15 s) se
    // termină cu destul timp înainte de salvarea stării.
    SEND_DEADLINE_MS: 270000,
    // Peste pragul blând din QUOTA, un site deja anunțat ca picat se mai verifică cel mult o dată la atât
    // (pasul crește cu câte 20 min la fiecare 3 site-uri picate). Revenirea se află cu întârziere,
    // dar scriptul nu e oprit de Google până mâine.
    THROTTLED_DOWN_INTERVAL_MINUTES: 20
  },
  // Cota Google „Triggers total runtime”: 90 de minute pe zi pe cont gratuit (6 ore pe Workspace).
  // Peste ea, Google nu mai pornește scriptul până a doua zi și nu scrie nicio eroare: așa s-a oprit
  // monitorul pe 27 decembrie 2026 la 16:53. Socoteala de mai jos ține cont de cel mai rău caz.
  QUOTA: {
    DAILY_TRIGGER_RUNTIME_MS: 90 * 60000,
    // Rezervă pe care nu o atingem niciodată: erori de măsură, o rulare din editor, o zi proastă la Google.
    SAFETY_MS: 10 * 60000,
    // Cât costă, pus larg, o pornire în care nu e nimic de verificat. Cu poarta din Cache durează de
    // obicei sub o zecime din atât; rezerva e socotită ca și cum n-ar exista poarta.
    IDLE_RUN_RESERVE_MS: 1500,
    // Peste timpul de așteptare al site-urilor: blocaj, Properties, Sheet, Calendar, alerte.
    RUN_OVERHEAD_MS: 15000,
    // Când consumul pe 24 de ore trece de atâta din buget, site-urile deja picate se verifică mai rar.
    SOFT_THROTTLE_RATIO: 0.6,
    // Când bugetul nu mai lasă nicio verificare, nu mai încercăm la fiecare minut: abia peste atât.
    POSTPONE_MS: 5 * 60000
  },
  CONCURRENCY: {
    LOCK_WAIT_MS: 5000,
    // Trigger-ul nu stă la coadă după o tură lungă: renunță aproape imediat și lasă cota în pace.
    TRIGGER_LOCK_WAIT_MS: 500,
    // Panoul poate aștepta mai mult decât trigger-ul: omul a apăsat Salvează și vrea să se salveze.
    UI_LOCK_WAIT_MS: 30000
  },
  PERSISTENCE: {
    SPREADSHEET_ID: "",
    CACHE_TTL_SECONDS: 21600,
    LOG_RETENTION_DAYS: 90,
    LOG_SHEET_NAME: "Website Monitor Logs",
    CLEANUP_INTERVAL_HOURS: 24
  },
  ALERTING: {
    // Pragul de cădere nu mai stă aici: e 1 + reverificările din pagina de setări (getFailureThreshold_).
    CONSECUTIVE_RECOVERIES: 1,
    BATCH_NOTIFICATIONS: true
  },
  EMAIL: {
    SENDER_NAME: "Website Monitor",
    MAX_RECIPIENTS: 10,
    ZIP_ABOVE_BYTES: 1500000,
    HISTORY_FILE_PREFIX: "website-monitor-history"
  },
  WEBHOOK: {
    MAX_HOOKS: 10
  },
  STATS: {
    DAILY_BUCKET_DAYS: 35
  },
  CALENDAR: {
    DEDICATED_NAME: "Website Monitor — Incidents",
    // Numele folosit de v5.2/v5.3. Îl căutăm ca să nu facem un calendar nou peste cel existent.
    LEGACY_DEDICATED_NAMES: ["Website Monitor — Incidente"],
    DEDICATED_COLOR: "#DC2626",
    MIN_EVENT_MS: 60000,
    TAG_KEY: "wm_target",
    TEST_EVENT_MINUTES: 15
  },
  SYSTEM: {
    TIMEZONE: "Europe/Bucharest",
    DEFAULT_LANG: "en",
    VERBOSE_LOGGING: true,
    ENABLE_AUDIT_LOG: true
  }
};

// -----------------------------------------------------------------------------
// Constante și tipuri de erori
// -----------------------------------------------------------------------------
const ERROR_TYPE = Object.freeze({
  TIMEOUT: "TIMEOUT",
  DNS_FAILED: "DNS_FAILED",
  CERT_INVALID: "CERT_INVALID",
  CONNECTION_REFUSED: "CONNECTION_REFUSED",
  HTTP_ERROR: "HTTP_ERROR",
  CONTENT_MISMATCH: "CONTENT_MISMATCH",
  UNKNOWN: "UNKNOWN"
});

const STATUS = Object.freeze({
  OPERATIONAL: "OPERATIONAL",
  UNAVAILABLE: "UNAVAILABLE",
  ERROR: "ERROR"
});

const STORAGE = Object.freeze({
  TARGETS_KEY: "WM_V5_TARGETS_JSON",
  STATE_PREFIX: "WM_V5_STATE_",
  LEGACY_PREFIXES: [
    "WM_V4_STATE_",
    "WM_V3_STATE_",
    "WM_V2_STATE_",
    "STATE_V1_",
    "STATE_",
    "LAST_CHECK_",
    "RETRY_STATE_"
  ],
  LAST_CLEANUP_TS: "WM_V5_LAST_CLEANUP_TS",
  // {"<oră UNIX>": ms} — cât au mâncat turele cu verificări în ultimele 24 de ore (guvernatorul de cotă).
  RUNTIME_24H: "WM_V63_RUNTIME_24H",
  // Cadența trigger-ului instalat (minute), ca panoul s-o poată arăta.
  TRIGGER_MINUTES: "WM_V63_TRIGGER_MINUTES",
  // În CacheService, nu în Properties: momentul de la care are rost o tură nouă (poarta ieftină).
  NEXT_DUE_CACHE: "WM_V64_NEXT_DUE_MS",
  TG_TOKEN: "TELEGRAM_BOT_TOKEN",
  TG_CHAT_ID: "TELEGRAM_CHAT_ID",
  CAL_ENABLED: "WM_V5_CAL_ENABLED",
  CAL_MODE: "WM_V5_CAL_MODE",
  CAL_ID: "WM_V5_CAL_ID",
  CAL_NAME: "WM_V5_CAL_NAME",
  MAIL_ENABLED: "WM_V5_MAIL_ENABLED",
  MAIL_TO: "WM_V5_MAIL_TO",
  MAIL_ATTACH: "WM_V5_MAIL_ATTACH",
  LANG: "WM_V6_LANG",
  HOOKS_JSON: "WM_V6_HOOKS_JSON",
  HOOKS_ENABLED: "WM_V6_HOOKS_ENABLED",
  HOOKS_SECRET: "WM_V6_HOOKS_SECRET",
  CUSTOM_HOOK_JSON: "WM_V61_CUSTOM_HOOK_JSON",
  DISCORD_JSON: "WM_V62_DISCORD_JSON",
  GCHAT_JSON: "WM_V64_GCHAT_JSON",
  // Webhook-urile custom: index + câte o cheie pe webhook (cota Properties e 9 KB pe valoare).
  CUSTOM_HOOK_INDEX: "WM_V62_CW_INDEX",
  CUSTOM_HOOK_PREFIX: "WM_V62_CW_"
});

const CALENDAR_MODE = Object.freeze({
  DEDICATED: "dedicated",
  DEFAULT: "default",
  CUSTOM: "custom"
});

// Antetul foii e tradus în limba aleasă; valorile din rânduri sunt coduri neutre
// (OPERATIONAL, TIMEOUT, YES), ca jurnalul să rămână citibil când schimbi limba.
const AUDIT_COLUMN_KEYS = Object.freeze(["time", "site", "status", "http", "ms", "type", "details", "retry", "alert"]);

function getAuditHeaders(lang = null) {
  return AUDIT_COLUMN_KEYS.map(k => t(`csv.h.${k}`, null, lang));
}

// Valorile scrise de v5.3 (în română). Le recunoaștem la citire, nu le mai scriem.
const LEGACY_AUDIT_VALUE = Object.freeze({
  UP: "FUNCȚIONEAZĂ",
  DOWN: "PICAT",
  YES: "DA"
});

// ===== 01_I18n.gs =====
/**
 * Website Monitor — motorul de traduceri (i18n)
 * Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)
 *
 * O singură sursă de adevăr pentru server și browser: fiecare limbă e un fișier `i18n/xx.gs`
 * care se înregistrează singur în globalThis.WM_I18N. Panoul primește același dicționar la
 * încărcare, deci un text se traduce într-un singur loc și apare la fel în panou, e-mail,
 * Telegram și Calendar.
 *
 * De ce globalThis și nu un const: Apps Script rulează fișierele .gs în ordinea din proiect,
 * pe care nu o controlezi după un copy-paste. Un pachet de limbă care ar apela o funcție
 * definită mai jos ar crăpa la încărcare. Așa, ordinea nu mai contează deloc.
 *
 * Adaugi o limbă nouă: copiezi i18n/en.gs în i18n/xx.gs, traduci valorile, pui codul în
 * I18N_LANGS. Atât. Cheile lipsă cad automat pe engleză, deci nimic nu se strică pe jumătate.
 */

const I18N_DEFAULT = "en";

// Ordinea de aici e ordinea din selectorul de limbă.
const I18N_LANGS = Object.freeze(["en", "de", "fr", "es", "it", "pt", "pl", "ro", "nl", "uk", "ru", "cs", "hu", "el"]);

// Regulile CLDR de plural, doar pentru numere întregi (atât ne trebuie: minute, site-uri, verificări).
// Româna are „20 de minute”, poloneza/rusa/ucraineana au trei forme, franceza pune 0 la singular.
const I18N_PLURAL_RULES = Object.freeze({
  one_other: n => (n === 1 ? "one" : "other"),
  fr: n => (n === 0 || n === 1 ? "one" : "other"),
  ro: n => {
    if (n === 1) return "one";
    const m = n % 100;
    return (n === 0 || (m >= 1 && m <= 19)) ? "few" : "other";
  },
  pl: n => {
    if (n === 1) return "one";
    const m10 = n % 10;
    const m100 = n % 100;
    return (m10 >= 2 && m10 <= 4 && !(m100 >= 12 && m100 <= 14)) ? "few" : "many";
  },
  east_slavic: n => {
    const m10 = n % 10;
    const m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return "one";
    if (m10 >= 2 && m10 <= 4 && !(m100 >= 12 && m100 <= 14)) return "few";
    return "many";
  },
  cs: n => (n === 1 ? "one" : (n >= 2 && n <= 4 ? "few" : "other"))
});

let i18nRuntimeLang_ = null;

function i18nPacks() {
  return globalThis.WM_I18N || {};
}

function normalizeLang(code) {
  const c = String(code || "").toLowerCase().slice(0, 2);
  return I18N_LANGS.includes(c) && i18nPacks()[c] ? c : I18N_DEFAULT;
}

/** Limba salvată în proprietăți; o citim o singură dată pe execuție. */
function getLanguage(allProps = null) {
  if (i18nRuntimeLang_ && !allProps) return i18nRuntimeLang_;
  const props = allProps || PropertiesService.getScriptProperties().getProperties();
  i18nRuntimeLang_ = normalizeLang(props[STORAGE.LANG]);
  return i18nRuntimeLang_;
}

function setRuntimeLanguage(code) {
  i18nRuntimeLang_ = normalizeLang(code);
  return i18nRuntimeLang_;
}

function i18nRaw(key, lang) {
  const packs = i18nPacks();
  const own = packs[lang] && packs[lang].strings[key];
  if (own !== undefined) return own;
  const fallback = packs[I18N_DEFAULT] && packs[I18N_DEFAULT].strings[key];
  // Cheia lipsă se vede ca atare: mai bine „mail.footer” pe ecran decât un câmp gol care ascunde bug-ul.
  return fallback !== undefined ? fallback : key;
}

function i18nFill(template, params) {
  if (!params) return String(template);
  return String(template).replace(/\{(\w+)\}/g, (m, name) => (
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : m
  ));
}

function pluralCategory(n, lang) {
  const meta = (i18nPacks()[lang] || i18nPacks()[I18N_DEFAULT]).meta;
  const rule = I18N_PLURAL_RULES[meta.plural] || I18N_PLURAL_RULES.one_other;
  return rule(Math.abs(Math.trunc(Number(n) || 0)));
}

/**
 * t("head.down", {name: "x"}) pentru text simplu.
 * Dacă valoarea din pachet e un obiect de plural, params.n alege forma.
 */
function t(key, params = null, lang = null) {
  const L = lang ? normalizeLang(lang) : getLanguage();
  const raw = i18nRaw(key, L);
  if (raw && typeof raw === "object") {
    const n = params && params.n !== undefined ? params.n : 0;
    const cat = pluralCategory(n, L);
    const form = raw[cat] !== undefined ? raw[cat] : (raw.other !== undefined ? raw.other : (raw.many !== undefined ? raw.many : raw.one));
    return i18nFill(form, params);
  }
  return i18nFill(raw, params);
}

/** Variantă pentru HTML: traducerea se escapează, parametrii (deja HTML sigur) intră ca atare. */
function tHtml(key, htmlParams = null, lang = null) {
  const L = lang ? normalizeLang(lang) : getLanguage();
  const raw = i18nRaw(key, L);
  const template = (raw && typeof raw === "object")
    ? (raw[pluralCategory(htmlParams && htmlParams.n, L)] || raw.other || raw.many || raw.one)
    : raw;
  return i18nFill(escapeHtml(template), htmlParams);
}

/** 99.41 -> "99,41" unde limba cere virgulă. */
function fmtDecimal(value, decimals = 2, lang = null) {
  const L = lang ? normalizeLang(lang) : getLanguage();
  const meta = (i18nPacks()[L] || i18nPacks()[I18N_DEFAULT]).meta;
  const str = Number(value || 0).toFixed(decimals);
  return meta.dec === "," ? str.replace(".", ",") : str;
}

function listLanguages() {
  const packs = i18nPacks();
  return I18N_LANGS.filter(c => packs[c]).map(c => ({ code: c, name: packs[c].meta.name }));
}

/** Tot dicționarul unei limbi, pentru browser (fallback-ul englez e completat aici, nu în client). */
function getUiDictionary(lang) {
  const L = normalizeLang(lang);
  const packs = i18nPacks();
  return {
    lang: L,
    meta: packs[L].meta,
    strings: Object.assign({}, packs[I18N_DEFAULT].strings, packs[L].strings)
  };
}

// ===== 05_Language.gs =====
// -----------------------------------------------------------------------------
// Limbaj uman: tot ce ajunge la om trece pe aici, nu prin coduri brute
// -----------------------------------------------------------------------------
// Textele stau în i18n/*.gs; aici e doar logica: ce frază se potrivește cărei situații.
// category decide culoarea peste tot (e-mail, Telegram, UI): down = roșu, ssl = galben,
// content = portocaliu. Un certificat expirat nu e același lucru cu un server mort și nu trebuie
// să arate la fel: unul se repară în 2 minute din panou, celălalt cere telefon la hosting.

const ERROR_CATEGORY = Object.freeze({
  TIMEOUT: "down",
  DNS_FAILED: "down",
  CERT_INVALID: "ssl",
  CONNECTION_REFUSED: "down",
  HTTP_ERROR: "down",
  CONTENT_MISMATCH: "content",
  UNKNOWN: "down"
});

// Coduri cu explicație proprie în dicționar (http.<cod>). Restul primesc o etichetă de familie.
const HTTP_EXPLAINED = Object.freeze([301, 302, 400, 401, 403, 404, 408, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524, 525, 526]);

// Aceeași categorie, același semn: în subiectul e-mailului, pe Telegram, pe telefon.
const CATEGORY_EMOJI = Object.freeze({ down: "🔴", ssl: "🟡", content: "🟠", up: "✅", info: "🔵" });

// Ordinea în care le vede omul: întâi ce e mort de tot, la urmă ce s-a rezolvat.
const SEVERITY_ORDER = Object.freeze({ down: 0, content: 1, ssl: 2, info: 3, up: 4 });

function getErrorInfo(errorType, lang = null) {
  const type = ERROR_CATEGORY[errorType] ? errorType : "UNKNOWN";
  return {
    type: type,
    category: ERROR_CATEGORY[type],
    label: t(`err.${type}.label`, null, lang),
    plain: t(`err.${type}.plain`, null, lang),
    advice: t(`err.${type}.advice`, null, lang)
  };
}

function describeHttpCode(code, lang = null) {
  const n = Number(code) || 0;
  if (n <= 0) return t("http.none", null, lang);
  let meaning;
  if (HTTP_EXPLAINED.includes(n)) meaning = t(`http.${n}`, null, lang);
  else if (n >= 200 && n < 300) meaning = t("http.ok", null, lang);
  else if (n >= 500) meaning = t("http.server", null, lang);
  else if (n >= 400) meaning = t("http.client", null, lang);
  return meaning ? `${n} (${meaning})` : String(n);
}

/**
 * „14 minutes”, „20 de minute”, „5 минут”, „1 Stunde und 5 Minuten”.
 * Mesajele de alertă se citesc cu ochii cârpiți la 3 noaptea: „14m 00s” e pentru loguri.
 */
function unitText(unit, n, lang = null) {
  return t(`u.${unit}`, { n: n }, lang);
}

function humanDuration(ms, lang = null) {
  const totalMin = Math.floor(Math.max(0, Number(ms) || 0) / 60000);
  if (totalMin < 1) {
    return unitText("second", Math.max(1, Math.round((Number(ms) || 0) / 1000)), lang);
  }
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;
  const pair = (a, b) => t("dur.and", { a: a, b: b }, lang);
  if (days > 0) return hours > 0 ? pair(unitText("day", days, lang), unitText("hour", hours, lang)) : unitText("day", days, lang);
  if (hours > 0) return mins > 0 ? pair(unitText("hour", hours, lang), unitText("minute", mins, lang)) : unitText("hour", hours, lang);
  return unitText("minute", mins, lang);
}

function msHuman(ms, lang = null) {
  const n = Math.max(0, Math.round(Number(ms) || 0));
  if (n < 1000) return `${n} ms`;
  if (n < 10000) return t("dur.secDec", { n: fmtDecimal(n / 1000, 1, lang) }, lang);
  return unitText("second", Math.round(n / 1000), lang);
}

function alertCategory(alert) {
  if (alert.status === STATUS.OPERATIONAL) return "up";
  return getErrorInfo(alert.errorType).category;
}

function sortBySeverity(alerts) {
  return alerts.slice().sort((a, b) => SEVERITY_ORDER[alertCategory(a)] - SEVERITY_ORDER[alertCategory(b)]);
}

function humanStatus(status, errorType = null) {
  if (status === STATUS.OPERATIONAL) return t("status.up");
  const cat = getErrorInfo(errorType).category;
  if (cat === "ssl") return t("status.ssl");
  if (cat === "content") return t("status.content");
  return t("status.down");
}

/** „Picat de la” doar când chiar e picat; un certificat expirat sau o pagină greșită nu înseamnă site mort. */
function sinceLabel(alert) {
  return alertCategory(alert) === "down" ? t("since.down") : t("since.issue");
}

function downtimeHuman(alert) {
  if (alert.downtimeMs > 0) return humanDuration(alert.downtimeMs);
  return alert.downtimeFormatted || "";
}

/** Fraza scurtă pentru omul grăbit: ce s-a întâmplat, fără coduri. */
function plainReason(alert) {
  if (alert.status === STATUS.OPERATIONAL) {
    const d = downtimeHuman(alert);
    return d ? t("reason.upAfter", { d: d }) : t("reason.up");
  }
  if (alert.errorType === ERROR_TYPE.HTTP_ERROR && alert.httpCode) {
    return t("reason.http", { code: describeHttpCode(alert.httpCode) });
  }
  return getErrorInfo(alert.errorType).plain;
}

function headlineFor(alert) {
  const name = alert.targetName;
  if (alert.status === STATUS.OPERATIONAL) return t("head.up", { name: name });
  const cat = alertCategory(alert);
  if (cat === "ssl") return t("head.ssl", { name: name });
  if (cat === "content") return t("head.content", { name: name });
  return t("head.down", { name: name });
}

/** „Picat de la 04:12, adică de 14 minute” — aceeași frază în e-mail și pe Telegram. */
function sinceSentence(alert) {
  const time = shortTime(alert.lastStateChange);
  if (alert.outageStartedAtMs > 0) {
    return t("alert.sinceFor", { since: sinceLabel(alert), t: time, d: humanDuration(Date.now() - alert.outageStartedAtMs) });
  }
  return `${sinceLabel(alert)} ${time}`;
}

function shortTime(tsString) {
  // "2026-12-18 04:12:33" -> "04:12", dar păstrăm data dacă incidentul nu e de azi
  const str = String(tsString || "");
  const today = formatTimestamp().slice(0, 10);
  return str.slice(0, 10) === today ? str.slice(11, 16) : str.slice(0, 16);
}

/** Etichetă din jurnal, oricum ar fi fost scrisă: cod nou, etichetă v5.3 în română sau cod vechi. */
function normalizeErrorTypeCode(raw) {
  const v = String(raw || "").trim();
  if (!v || v === "-") return "";
  if (ERROR_CATEGORY[v]) return v;
  for (const code of Object.keys(ERROR_CATEGORY)) {
    for (const lang of I18N_LANGS) {
      if (i18nPacks()[lang] && t(`err.${code}.label`, null, lang) === v) return code;
    }
  }
  return "UNKNOWN";
}

// ===== 10_Util.gs =====
// -----------------------------------------------------------------------------
// Utilitare, formatare și protecție date
// -----------------------------------------------------------------------------
function formatTimestamp(dateObj = new Date()) {
  return Utilities.formatDate(dateObj, CONFIG.SYSTEM.TIMEZONE, "yyyy-MM-dd HH:mm:ss");
}

function formatDurationMs(durationMs) {
  const totalSec = Math.max(0, Math.floor((Number(durationMs) || 0) / 1000));
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, "0")}m ${String(seconds).padStart(2, "0")}s`;
  }
  if (minutes > 0) {
    return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
  }
  return `${seconds}s`;
}

function redactSecrets(text) {
  return String(text || "").replace(/bot\d+:[A-Za-z0-9_-]+/g, "bot***REDACTED***");
}

function logMessage(message, level = "LOG") {
  if (!CONFIG.SYSTEM.VERBOSE_LOGGING && level === "LOG") return;
  const line = `[${formatTimestamp()}] [${level}] ${redactSecrets(message)}`;
  if (level === "ERROR") {
    console.error(line);
  } else if (level === "WARN") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

function truncate(str, max = 200) {
  if (str === null || str === undefined) return "";
  return String(str).substring(0, max);
}

function escapeHtml(unsafe) {
  if (unsafe === null || unsafe === undefined) return "";
  return String(unsafe)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getBackoffDelayMs(attemptNumber) {
  const attempt = Math.max(1, Number(attemptNumber) || 1);
  const exp = Math.pow(2, attempt - 1) * CONFIG.RESILIENCE.INITIAL_BACKOFF_MS;
  const capped = Math.min(exp, CONFIG.RESILIENCE.MAX_BACKOFF_MS);
  const jitter = capped * CONFIG.RESILIENCE.JITTER_FACTOR * Math.random();
  return Math.floor(capped + jitter);
}

/**
 * Google scrie mesajele de eroare în limba contului: pe un cont în română, un timeout vine ca
 * „Exception: Expirare: https://…”. v6.2 căuta doar „timeout” și raporta „motivul nu e clar”
 * (așa au venit alertele din 25 și 26 decembrie 2026). Acum:
 *   1) timpul bate limba: o cerere care a picat după ~90 % din timeout e un timeout, în orice limbă;
 *   2) cuvintele se caută în engleză și în română, fără diacritice, ca „Adresă” și „Adresa” să fie la fel.
 * timing = { durationMs, timeoutMs }, opțional.
 */
function foldForMatch(text) {
  return String(text || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function classifyError(errorMsg, timing = null) {
  if (timing && timing.timeoutMs > 0 && Number(timing.durationMs) >= timing.timeoutMs * 0.9) {
    return ERROR_TYPE.TIMEOUT;
  }
  // Scoatem URL-urile înainte de potrivire: https://timeout-shop.ro nu e un timeout.
  const msg = foldForMatch(errorMsg).replace(/https?:\/\/\S+/g, " ");
  if (/timeout|timed out|deadline|expirare|a expirat|expirat/.test(msg)) {
    return ERROR_TYPE.TIMEOUT;
  }
  if (/dns|enotfound|address unavailable|adresa indisponibila|adresa nu este disponibila/.test(msg)) {
    return ERROR_TYPE.DNS_FAILED;
  }
  if (/certificate|certificat|ssl|tls|pkix/.test(msg)) {
    return ERROR_TYPE.CERT_INVALID;
  }
  if (/refused|econnrefused|reset|refuzat|resetat/.test(msg)) {
    return ERROR_TYPE.CONNECTION_REFUSED;
  }
  if (msg.includes("content_mismatch")) {
    return ERROR_TYPE.CONTENT_MISMATCH;
  }
  if (msg.includes("http")) {
    return ERROR_TYPE.HTTP_ERROR;
  }
  return ERROR_TYPE.UNKNOWN;
}

/**
 * Erori care vin de la Google, nu de la site-ul tău: cota UrlFetch epuizată, serviciu indisponibil,
 * prea multe cereri deodată. v6.2 le punea la „UNKNOWN” = site picat și trimitea e-mail fals.
 * Acum tura respectivă e „neverificată”: starea site-ului rămâne exact cum era.
 * „Unexpected error” NU intră aici: UrlFetch îl dă și când serverul țintă închide conexiunea urât.
 */
const GOOGLE_SERVICE_ERROR_RE = /service invoked too many times|bandwidth quota exceeded|too many simultaneous invocations|a server error occurred|exceeded maximum execution time|de prea multe ori|latime de banda|prea multe invocari simultane|a aparut o eroare de server|timpul maxim de executie/;

/**
 * Pe lângă frazele cunoscute (în engleză și în română), o regulă care nu depinde de limbă: o eroare
 * despre site-ul tău conține mereu adresa lui („Exception: Expirare: https://…”), iar una despre
 * serviciul Google numește serviciul („…: urlfetch.”). Dacă după ce scoatem adresele rămâne cuvântul
 * „urlfetch”, problema e la Google, nu la tine.
 */
function isGoogleServiceError(errorMsg) {
  const msg = foldForMatch(errorMsg).replace(/https?:\/\/\S+/g, " ");
  return GOOGLE_SERVICE_ERROR_RE.test(msg) || /\burlfetch\b/.test(msg);
}

/**
 * Același blocaj ca motorul de verificare, pentru tot ce scrie din panou în liste sau stări.
 * Fără el, o salvare făcută în timpul unei ture era suprascrisă de tură (site șters care reapare,
 * reset anulat). Panoul așteaptă mai mult decât trigger-ul: omul a apăsat un buton.
 */
function withScriptLock(fn, waitMs = CONFIG.CONCURRENCY.UI_LOCK_WAIT_MS) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(waitMs)) throw new Error(t("err.busy"));
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

/**
 * „z3r0.go.ro” → „https://z3r0.go.ro/”. Foaia Setări promitea că merge și doar domeniul; panoul îl
 * refuza. Punem schema doar când lipsește de tot și ce rămâne arată a nume de server.
 */
function normalizeUrlInput(raw) {
  const s = String(raw || "").trim();
  if (!s || /^[a-z][a-z0-9+.-]*:\/\//i.test(s)) return s;
  return /^[a-z0-9.-]+\.[a-z][a-z0-9-]*(?::\d{1,5})?(?:[/?#].*)?$/i.test(s)
    ? `https://${s.includes("/") || s.includes("?") || s.includes("#") ? s : `${s}/`}`
    : s;
}

function isSuccessStatus(code, expectedCodes) {
  if (Array.isArray(expectedCodes) && expectedCodes.length > 0) {
    return expectedCodes.includes(code);
  }
  return code >= 200 && code < 400;
}

/**
 * Validare URL cu protecție anti-SSRF (OWASP Top 10:2025 #1):
 * respinge scheme non-HTTP, userinfo în URL, localhost, loopback și rețele private/link-local.
 */
function isValidHttpUrl(url) {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  const match = trimmed.match(/^https?:\/\/([^/?#]+)(?:[/?#]|$)/i);
  if (!match) return false;

  const authority = match[1];
  // Interzicem credențiale inline de tip http://user:pass@host
  if (authority.includes("@")) return false;

  // Extragem hostname-ul fără port
  let host = authority;
  if (host.startsWith("[")) {
    // IPv6 literal: refuzat întreg. Are prea multe aliasuri pentru adrese interne ([::ffff:7f00:1],
    // [64:ff9b::a9fe:a9fe] = 169.254.169.254, [0:0:0:0:0:0:0:1], [fec0::]) ca o listă neagră să fie
    // completă. Un server public are mereu și un nume; monitorizează-l după nume.
    return false;
  }

  host = host.split(":")[0].toLowerCase();
  if (!host || !host.includes(".") || host.endsWith(".")) return false;
  // .internal = rețelele interne ale furnizorilor de cloud (metadata.google.internal & co).
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    return false;
  }

  // Verificare clase IPv4 rezervate / interne
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const octets = ipv4.slice(1).map(Number);
    if (octets.some(o => o < 0 || o > 255)) return false;
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a >= 224) return false;
    // 100.64.0.0/10 (CGNAT): adrese interne de operator, nu servere publice.
    if (a === 100 && b >= 64 && b <= 127) return false;
    return true;
  }

  // Ultima etichetă a unui domeniu real începe cu literă (ro, com, dev). Altfel e un IP deghizat:
  // „0x7f.0.0.1” sau „127.1” sunt citite de multe biblioteci HTTP drept 127.0.0.1.
  const tld = host.slice(host.lastIndexOf(".") + 1);
  if (!/^[a-z][a-z0-9-]*$/.test(tld)) return false;

  return /^[a-z0-9.-]+$/.test(host);
}

function getEffectivePollingMinutes(target) {
  const raw = target.pollingIntervalMinutes !== undefined
    ? target.pollingIntervalMinutes
    : target.pollingInterval;
  const parsed = parseInt(raw, 10);
  return (!isNaN(parsed) && parsed >= 1) ? parsed : CONFIG.RESILIENCE.DEFAULT_POLLING_MINUTES;
}

// ===== 15_MonitorSettings.gs =====
// -----------------------------------------------------------------------------
// Website Monitor — setările de ritm: cât de des bate trigger-ul, cât așteptăm un site,
// de câte ori reverificăm înainte să anunțăm o cădere.
// Autor: Călin Cătălin Alexandru (z3r001) | c4talin+github.io@googlemail.com | https://tulceni.ro
//
// Cele trei valori stau în Script Properties, cu aceleași chei pe care le-a folosit pagina de setări
// rapide din 28 decembrie 2026, ca nimic din ce ai salvat acolo să nu se piardă la actualizare.
// Funcțiile cu „_” la final sunt private în Apps Script: panoul nu le poate chema direct.
// -----------------------------------------------------------------------------

const MONITOR_SETTING_KEYS = Object.freeze({
  INTERVAL: "MONITOR_INTERVAL_MINUTES",
  TIMEOUT: "FETCH_TIMEOUT_SECONDS",
  RETRIES: "CONFIRMATION_RETRIES"
});

// 1, 5 și 10 sunt pașii pe care îi acceptă ScriptApp.everyMinutes() și care au sens pentru uptime.
const MONITOR_INTERVAL_CHOICES = Object.freeze([1, 5, 10]);

const MONITOR_DEFAULTS = Object.freeze({
  intervalMinutes: 10,
  fetchTimeoutSeconds: 10,
  confirmationRetries: 2
});

const MONITOR_LIMITS = Object.freeze({
  TIMEOUT_MIN: 1,
  TIMEOUT_MAX: 30,
  RETRIES_MIN: 0,
  RETRIES_MAX: 5
});

function readIntProperty_(allProps, key, fallback, min, max) {
  const raw = allProps ? allProps[key] : PropertiesService.getScriptProperties().getProperty(key);
  const n = parseInt(raw, 10);
  if (!Number.isFinite(n) || n < min || n > max) return fallback;
  return n;
}

function getMonitorIntervalMinutes_(allProps = null) {
  const n = readIntProperty_(allProps, MONITOR_SETTING_KEYS.INTERVAL, MONITOR_DEFAULTS.intervalMinutes, 1, 10);
  return MONITOR_INTERVAL_CHOICES.includes(n) ? n : MONITOR_DEFAULTS.intervalMinutes;
}

function getFetchTimeoutSeconds_(allProps = null) {
  return readIntProperty_(allProps, MONITOR_SETTING_KEYS.TIMEOUT, MONITOR_DEFAULTS.fetchTimeoutSeconds,
    MONITOR_LIMITS.TIMEOUT_MIN, MONITOR_LIMITS.TIMEOUT_MAX);
}

function getConfirmationRetries_(allProps = null) {
  return readIntProperty_(allProps, MONITOR_SETTING_KEYS.RETRIES, MONITOR_DEFAULTS.confirmationRetries,
    MONITOR_LIMITS.RETRIES_MIN, MONITOR_LIMITS.RETRIES_MAX);
}

/**
 * Câte eșecuri la rând înseamnă „picat”: primul eșec, plus reverificările de confirmare.
 * 0 reverificări = alertă din primul eșec. 2 reverificări = alertă după al treilea eșec la rând.
 * Până în v6.3 „reîncercările” doar plafonau programarea, iar pragul stătea fix pe 2, deci
 * cifra din pagina de setări nu schimba de fapt nimic. Acum cifra e exact ce scrie lângă ea.
 */
function getFailureThreshold_(allProps = null) {
  return 1 + getConfirmationRetries_(allProps);
}

/** Pentru un site deja anunțat ca picat vrem doar să aflăm dacă a revenit: un server viu răspunde repede. */
function getConfirmedDownTimeoutSeconds_(allProps = null) {
  return Math.min(getFetchTimeoutSeconds_(allProps), CONFIG.RESILIENCE.CONFIRMED_DOWN_TIMEOUT_S);
}

/** Ce arată pagina de setări rapide și secțiunea „Verificare” din panou. */
function describeMonitorSettings_(allProps) {
  const interval = getMonitorIntervalMinutes_(allProps);
  const nowMs = Date.now();
  return {
    intervalMinutes: interval,
    fetchTimeoutSeconds: getFetchTimeoutSeconds_(allProps),
    confirmationRetries: getConfirmationRetries_(allProps),
    intervalChoices: MONITOR_INTERVAL_CHOICES.slice(),
    limits: Object.assign({}, MONITOR_LIMITS),
    triggerActive: ScriptApp.getProjectTriggers().some(tr => tr.getHandlerFunction() === "executeBatch"),
    quota: {
      usedMinutes: Math.round(parseRuntimeToday(allProps, nowMs) / 60000),
      budgetMinutes: Math.floor(workBudgetMs(interval) / 60000),
      googleMinutes: Math.round(CONFIG.QUOTA.DAILY_TRIGGER_RUNTIME_MS / 60000)
    }
  };
}

function getMonitorSettings() {
  assertOwner();
  return describeMonitorSettings_(PropertiesService.getScriptProperties().getProperties());
}

/**
 * Salvează cele trei valori și pune trigger-ul pe noul interval. Respinge tot ce e în afara
 * limitelor în loc să „corecteze” pe tăcute: omul trebuie să știe ce s-a salvat de fapt.
 * Din pagina de setări rapide, salvarea pornește verificarea automată (acolo e un singur buton).
 * Din panou, unde pornirea și oprirea au butonul lor, keepStopped = true: o verificare oprită rămâne oprită.
 */
function saveMonitorSettings(input, keepStopped) {
  assertOwner();
  const src = input && typeof input === "object" ? input : {};
  const interval = Number(src.intervalMinutes);
  const timeout = Number(src.fetchTimeoutSeconds);
  const retries = Number(src.confirmationRetries);

  if (!MONITOR_INTERVAL_CHOICES.includes(interval)) {
    throw new Error(t("set.err.interval", { list: MONITOR_INTERVAL_CHOICES.join(", ") }));
  }
  if (!Number.isInteger(timeout) || timeout < MONITOR_LIMITS.TIMEOUT_MIN || timeout > MONITOR_LIMITS.TIMEOUT_MAX) {
    throw new Error(t("set.err.timeout", { a: MONITOR_LIMITS.TIMEOUT_MIN, b: MONITOR_LIMITS.TIMEOUT_MAX }));
  }
  if (!Number.isInteger(retries) || retries < MONITOR_LIMITS.RETRIES_MIN || retries > MONITOR_LIMITS.RETRIES_MAX) {
    throw new Error(t("set.err.retries", { a: MONITOR_LIMITS.RETRIES_MIN, b: MONITOR_LIMITS.RETRIES_MAX }));
  }

  withScriptLock(() => {
    PropertiesService.getScriptProperties().setProperties({
      [MONITOR_SETTING_KEYS.INTERVAL]: String(interval),
      [MONITOR_SETTING_KEYS.TIMEOUT]: String(timeout),
      [MONITOR_SETTING_KEYS.RETRIES]: String(retries)
    }, false);
    const running = ScriptApp.getProjectTriggers().some(tr => tr.getHandlerFunction() === "executeBatch");
    if (running || !keepStopped) installTrigger();
    else invalidateNextDueGate();
  });
  logMessage(`Monitor settings saved: every ${interval} min, timeout ${timeout} s, ${retries} confirmation re-check(s).`, "LOG");
  return describeMonitorSettings_(PropertiesService.getScriptProperties().getProperties());
}

/** Același lucru, chemat din panoul principal (secțiunea Verificare). */
function apiSaveMonitorSettings(input) {
  saveMonitorSettings(input, true);
  return apiGetDashboardData();
}

// ===== 20_Targets.gs =====
// -----------------------------------------------------------------------------
// Gestionare target-uri dinamice (ScriptProperties + fallback CONFIG.TARGETS)
// -----------------------------------------------------------------------------
function sanitizeTargetDefinition(raw) {
  if (!raw || typeof raw !== "object") return null;

  const cleanName = String(raw.name || "")
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 60);

  const cleanUrl = normalizeUrlInput(raw.url);
  if (!cleanName || !isValidHttpUrl(cleanUrl)) {
    return null;
  }

  let codes = [200];
  if (Array.isArray(raw.expectedCodes)) {
    const valid = raw.expectedCodes
      .map(c => parseInt(c, 10))
      .filter(n => !isNaN(n) && n >= 100 && n <= 599);
    if (valid.length > 0) codes = Array.from(new Set(valid));
  }

  let forbidden = [];
  if (Array.isArray(raw.forbiddenBodySubstrings)) {
    forbidden = raw.forbiddenBodySubstrings
      .map(s => String(s || "").trim())
      .filter(s => s.length > 0)
      .slice(0, 20);
  }

  const interval = Math.min(
    1440,
    Math.max(1, parseInt(raw.pollingIntervalMinutes, 10) || CONFIG.RESILIENCE.DEFAULT_POLLING_MINUTES)
  );

  return {
    name: cleanName,
    url: cleanUrl,
    expectedCodes: codes,
    expectedBodySubstring: String(raw.expectedBodySubstring || "").trim().slice(0, 200),
    forbiddenBodySubstrings: forbidden,
    pollingIntervalMinutes: interval,
    validateSsl: raw.validateSsl !== false,
    followRedirects: raw.followRedirects !== false,
    enabled: raw.enabled !== false
  };
}

function getConfiguredTargets(allProps = null) {
  const props = allProps || PropertiesService.getScriptProperties().getProperties();
  const rawJson = props[STORAGE.TARGETS_KEY];
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (Array.isArray(parsed)) {
        const seen = new Set();
        const sanitized = [];
        for (const item of parsed) {
          const clean = sanitizeTargetDefinition(item);
          if (clean && !seen.has(clean.name)) {
            seen.add(clean.name);
            sanitized.push(clean);
          }
        }
        return sanitized;
      }
    } catch (err) {
      logMessage(`Saved target list is unreadable (${err.toString()}); falling back to the default list.`, "WARN");
    }
  }
  return CONFIG.TARGETS.map(sanitizeTargetDefinition).filter(Boolean);
}

/**
 * Salvează lista de target-uri și migrează starea dacă un site a fost redenumit,
 * ca să nu pierdem contoarele de uptime/incidente la o simplă schimbare de nume.
 */
function saveConfiguredTargets(targetsList, renameMap = null) {
  if (!Array.isArray(targetsList)) {
    throw new Error(t("err.targetsArray"));
  }

  const seen = new Set();
  const sanitized = [];
  for (const item of targetsList) {
    const clean = sanitizeTargetDefinition(item);
    if (!clean) {
      throw new Error(
        t("err.targetInvalid", { name: (item && item.name) || "?" })
      );
    }
    if (seen.has(clean.name)) {
      throw new Error(t("err.targetDuplicate", { name: clean.name }));
    }
    seen.add(clean.name);
    sanitized.push(clean);
  }

  const props = PropertiesService.getScriptProperties();
  const allProps = props.getProperties();

  if (renameMap && typeof renameMap === "object") {
    const migratedPayload = {};
    for (const [oldName, newName] of Object.entries(renameMap)) {
      const cleanOld = String(oldName || "").trim().replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 60);
      const cleanNew = String(newName || "").trim().replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 60);
      if (cleanOld && cleanNew && cleanOld !== cleanNew && seen.has(cleanNew)) {
        const oldKey = `${STORAGE.STATE_PREFIX}${cleanOld}`;
        const newKey = `${STORAGE.STATE_PREFIX}${cleanNew}`;
        if (allProps[oldKey] && !allProps[newKey]) {
          migratedPayload[newKey] = allProps[oldKey];
        }
      }
    }
    if (Object.keys(migratedPayload).length > 0) {
      props.setProperties(migratedPayload, false);
    }
  }

  pauseStatesOfDisabledTargets(sanitized, allProps);
  props.setProperty(STORAGE.TARGETS_KEY, JSON.stringify(sanitized));
  pruneOrphanedStates(sanitized);
  invalidateNextDueGate();
  logMessage(`Saved ${sanitized.length} site(s) from the dashboard.`, "LOG");
  return sanitized;
}

/**
 * Oprirea unui site din panou e o pauză, nu o cădere. v6.2 lăsa căderea „deschisă”: repornit după
 * trei săptămâni, site-ul raporta „a fost picat 21 de zile”. Acum, la oprire, închidem căderea:
 * blocul din Calendar se termină la ultima verificare care l-a văzut picat, contoarele de cădere se
 * golesc, iar la repornire site-ul e verificat imediat, de la zero. Statistica zilnică rămâne.
 */
function pauseStatesOfDisabledTargets(sanitized, allProps) {
  const payload = {};
  const touchedKeys = [];
  let calendar = null;
  let calendarTried = false;
  for (const target of sanitized) {
    if (target.enabled) continue;
    const key = `${STORAGE.STATE_PREFIX}${target.name}`;
    if (!allProps[key]) continue;
    let st;
    try {
      st = normalizeState(JSON.parse(allProps[key]));
    } catch (_) {
      continue;
    }
    const inOutage = st.status !== STATUS.OPERATIONAL || st.notifiedStatus !== STATUS.OPERATIONAL ||
      st.outageStartedAtMs > 0 || st.alertPending || Boolean(st.calendarEventId) || st.retryAttempt > 0;
    if (!inOutage) continue;

    if (st.calendarEventId) {
      if (!calendarTried) {
        calendarTried = true;
        try {
          const cal = getCalendarSettings(allProps);
          calendar = cal.enabled ? resolveIncidentCalendar(cal, false) : null;
        } catch (err) {
          logMessage(`Calendar unavailable while pausing sites: ${err.toString()}`, "WARN");
        }
      }
      if (calendar) {
        try {
          const ev = calendar.getEventById(st.calendarEventId);
          if (ev) {
            const startMs = ev.getStartTime().getTime();
            ev.setTime(ev.getStartTime(), new Date(Math.max(st.lastCheckMs || startMs, startMs + CONFIG.CALENDAR.MIN_EVENT_MS)));
          }
        } catch (err) {
          logMessage(`[${target.name}] Could not close the Calendar block while pausing: ${err.toString()}`, "WARN");
        }
      }
    }

    const fresh = createDefaultState();
    fresh.daily = st.daily;
    fresh.lastCheckTime = st.lastCheckTime;
    payload[key] = JSON.stringify(Object.assign(fresh, { lastCheckMs: 0, savedAtMs: Date.now() }));
    touchedKeys.push(key);
    logMessage(`[${target.name}] Paused from the dashboard; its open outage was closed.`, "LOG");
  }
  if (touchedKeys.length === 0) return;
  PropertiesService.getScriptProperties().setProperties(payload, false);
  try {
    CacheService.getScriptCache().removeAll(touchedKeys);
  } catch (_) { /* savedAtMs din Properties câștigă oricum în fața unui Cache rămas în urmă */ }
}

// ===== 30_State.gs =====
// -----------------------------------------------------------------------------
// Stări persistente și planificator la 7 minute
// -----------------------------------------------------------------------------
function createDefaultState() {
  const nowStr = formatTimestamp();
  return {
    status: STATUS.OPERATIONAL,
    notifiedStatus: STATUS.OPERATIONAL,
    lastStateChange: nowStr,
    outageStartedAtMs: 0,
    lastOutageDurationMs: 0,
    lastCheckTime: nowStr,
    lastCheckMs: 0,
    lastCheckStartMs: 0,
    consecutiveFailures: 0,
    consecutiveSuccesses: 0,
    retryAttempt: 0,
    nextRetryAtMs: 0,
    alertPending: false,
    unreportedOutageStart: null,
    httpCode: 0,
    responseTime: 0,
    lastErrorType: null,
    lastErrorDetails: null,
    calendarEventId: null,
    savedAtMs: 0,
    daily: {}
  };
}

function normalizeState(raw) {
  const base = createDefaultState();
  if (!raw || typeof raw !== "object") return base;

  const status = Object.values(STATUS).includes(raw.status) ? raw.status : STATUS.OPERATIONAL;
  const notified = Object.values(STATUS).includes(raw.notifiedStatus) ? raw.notifiedStatus : status;

  return {
    status: status,
    notifiedStatus: notified,
    lastStateChange: raw.lastStateChange || base.lastStateChange,
    outageStartedAtMs: Number(raw.outageStartedAtMs) || 0,
    lastOutageDurationMs: Number(raw.lastOutageDurationMs) || 0,
    lastCheckTime: raw.lastCheckTime || base.lastCheckTime,
    lastCheckMs: Number(raw.lastCheckMs) || 0,
    lastCheckStartMs: Number(raw.lastCheckStartMs) || 0,
    consecutiveFailures: Number(raw.consecutiveFailures) || 0,
    consecutiveSuccesses: Number(raw.consecutiveSuccesses) || 0,
    retryAttempt: Number(raw.retryAttempt) || 0,
    nextRetryAtMs: Number(raw.nextRetryAtMs) || 0,
    alertPending: Boolean(raw.alertPending),
    unreportedOutageStart: raw.unreportedOutageStart || null,
    httpCode: Number(raw.httpCode) || 0,
    responseTime: Number(raw.responseTime) || 0,
    lastErrorType: raw.lastErrorType || null,
    lastErrorDetails: raw.lastErrorDetails ? truncate(raw.lastErrorDetails, 200) : null,
    calendarEventId: typeof raw.calendarEventId === "string" && raw.calendarEventId !== ""
      ? raw.calendarEventId
      : null,
    savedAtMs: Number(raw.savedAtMs) || 0,
    daily: sanitizeDailyBuckets(raw.daily)
  };
}

// -----------------------------------------------------------------------------
// Statistici zilnice: uptime real pe 24h / 7 / 30 de zile, fără să citim foaia de calcul
// -----------------------------------------------------------------------------
// Înainte, uptime-ul de pe card venea din ultimele 120 de rânduri din Sheet, adică vreo 3 ore
// când ai 5 site-uri. Acum fiecare site își ține singur un contor pe zi: [reușite, total].
// 35 de chei × ~25 de octeți încap lejer în limita de 9 KB a unei proprietăți.
function dayKey(ms) {
  return Utilities.formatDate(new Date(ms), CONFIG.SYSTEM.TIMEZONE, "yyyy-MM-dd");
}

function sanitizeDailyBuckets(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  const keys = Object.keys(raw).filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k)).sort();
  for (const k of keys.slice(-CONFIG.STATS.DAILY_BUCKET_DAYS)) {
    const v = raw[k];
    if (Array.isArray(v) && v.length === 2) {
      const ok = Math.max(0, parseInt(v[0], 10) || 0);
      const total = Math.max(ok, parseInt(v[1], 10) || 0);
      if (total > 0) out[k] = [ok, total];
    }
  }
  return out;
}

function recordDailyCheck(state, healthy, atMs) {
  const daily = Object.assign({}, state.daily || {});
  const key = dayKey(atMs);
  const prev = daily[key] || [0, 0];
  daily[key] = [prev[0] + (healthy ? 1 : 0), prev[1] + 1];
  state.daily = sanitizeDailyBuckets(daily);
}

function uptimeFromDaily(daily, days, nowMs) {
  const cutoff = dayKey(nowMs - (days - 1) * 86400000);
  let ok = 0;
  let total = 0;
  for (const [k, v] of Object.entries(daily || {})) {
    if (k >= cutoff) {
      ok += v[0];
      total += v[1];
    }
  }
  return total > 0 ? { pct: Number(((ok / total) * 100).toFixed(2)), ok: ok, total: total } : null;
}

function loadAllTargetStates(targets, allProps) {
  const keys = targets.map(t => `${STORAGE.STATE_PREFIX}${t.name}`);
  let cachedMap = {};
  try {
    if (keys.length > 0) {
      cachedMap = CacheService.getScriptCache().getAll(keys) || {};
    }
  } catch (cacheErr) {
    logMessage(`CacheService did not answer (${cacheErr.toString()}); reading straight from Properties.`, "WARN");
  }

  const stateMap = {};
  for (const target of targets) {
    const key = `${STORAGE.STATE_PREFIX}${target.name}`;
    // v6.2 lua Cache-ul dacă exista, chiar și când era mai vechi decât Properties (scriere în Cache
    // eșuată, site șters și readăugat). Acum fiecare stare poartă savedAtMs și câștigă cea mai nouă;
    // la egalitate câștigă Properties, care e sursa durabilă. O cheie fără Properties nu se ia din
    // Cache: dacă a fost ștearsă din Properties, a fost ștearsă intenționat.
    let fromCache = null;
    let fromProps = null;
    if (cachedMap[key]) {
      try {
        fromCache = JSON.parse(cachedMap[key]);
      } catch (_) {}
    }
    if (allProps[key]) {
      try {
        fromProps = JSON.parse(allProps[key]);
      } catch (_) {}
    }
    let parsed = fromProps;
    if (fromCache && fromProps && (Number(fromCache.savedAtMs) || 0) > (Number(fromProps.savedAtMs) || 0)) {
      parsed = fromCache;
    }
    if (!parsed) {
      for (const legacyPrefix of ["WM_V4_STATE_", "WM_V3_STATE_", "WM_V2_STATE_", "STATE_V1_", "STATE_"]) {
        const legacyRaw = allProps[`${legacyPrefix}${target.name}`];
        if (legacyRaw) {
          try {
            parsed = JSON.parse(legacyRaw);
            break;
          } catch (_) {}
        }
      }
    }
    stateMap[target.name] = normalizeState(parsed);
  }
  return stateMap;
}

async function saveAllTargetStates(stateMap) {
  const cachePayload = {};
  const propsPayload = {};
  const savedAtMs = Date.now();
  for (const [targetName, stateObj] of Object.entries(stateMap)) {
    const key = `${STORAGE.STATE_PREFIX}${targetName}`;
    stateObj.savedAtMs = savedAtMs;
    const serialized = JSON.stringify(stateObj);
    cachePayload[key] = serialized;
    propsPayload[key] = serialized;
  }

  if (Object.keys(propsPayload).length === 0) return;

  const props = PropertiesService.getScriptProperties();
  let saved = false;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      props.setProperties(propsPayload, false);
      saved = true;
      break;
    } catch (err) {
      logMessage(`Properties write failed (attempt ${attempt}/3): ${err.toString()}`, "WARN");
      if (attempt < 3) (await Utilities.sleep(300 * attempt));
    }
  }

  if (!saved) {
    throw new Error("Could not save states to ScriptProperties after 3 attempts.");
  }

  try {
    CacheService.getScriptCache().putAll(cachePayload, CONFIG.PERSISTENCE.CACHE_TTL_SECONDS);
  } catch (cacheErr) {
    // Un Cache rămas în urmă nu mai poate câștiga (savedAtMs), dar îl golim ca să nu stea 6 ore degeaba.
    logMessage(`CacheService write failed (${cacheErr.toString()}); state is safe in Properties.`, "WARN");
    try {
      CacheService.getScriptCache().removeAll(Object.keys(cachePayload));
    } catch (_) {}
  }
}

// ---------------------------------------------------------------------------------------------
// Guvernatorul de cotă: Google dă 90 de minute pe zi de rulare pentru triggere (cont gratuit).
// Ținem o fereastră glisantă de 24 de ore, pe ore: nu știm sigur când își resetează Google numărătoarea,
// iar o fereastră glisantă e corectă oricum ar fi. Stocare: {"<oră UNIX>": ms}, maximum 24 de chei.
// ---------------------------------------------------------------------------------------------
function readRuntimeBuckets(allProps, nowMs) {
  let raw;
  try {
    raw = JSON.parse((allProps && allProps[STORAGE.RUNTIME_24H]) || "{}");
  } catch (_) {
    raw = {};
  }
  const nowHour = Math.floor(nowMs / 3600000);
  const out = {};
  for (const [k, v] of Object.entries(raw && typeof raw === "object" ? raw : {})) {
    const h = parseInt(k, 10);
    const ms = Math.max(0, parseInt(v, 10) || 0);
    if (h > nowHour - 24 && h <= nowHour && ms > 0) out[h] = ms;
  }
  return out;
}

function parseRuntimeToday(allProps, nowMs) {
  return Object.values(readRuntimeBuckets(allProps, nowMs)).reduce((a, v) => a + v, 0);
}

function addRuntimeToday(allProps, nowMs, elapsedMs) {
  // Citim din nou: între timp panoul sau altă tură ar fi putut scrie (suntem sub blocaj, dar e ieftin).
  const fresh = PropertiesService.getScriptProperties().getProperty(STORAGE.RUNTIME_24H);
  const buckets = readRuntimeBuckets({ [STORAGE.RUNTIME_24H]: fresh }, nowMs);
  const hour = Math.floor(nowMs / 3600000);
  buckets[hour] = (buckets[hour] || 0) + Math.max(0, Math.round(elapsedMs));
  try {
    PropertiesService.getScriptProperties().setProperty(STORAGE.RUNTIME_24H, JSON.stringify(buckets));
  } catch (err) {
    logMessage(`Could not store the 24 h runtime: ${err.toString()}`, "WARN");
  }
  return Object.values(buckets).reduce((a, v) => a + v, 0);
}

/**
 * Cât avem voie să cheltuim pe ture cu verificări în 24 de ore, ca TOTALUL să rămână sub cota Google.
 * Din 90 de minute scădem rezerva de siguranță și costul tuturor pornirilor goale ale trigger-ului,
 * socotite larg. La 1 minut sunt 1 440 de porniri pe zi, deci rămân 44 de minute pentru verificări;
 * la 10 minute rămân 76. Cu cât trigger-ul bate mai des, cu atât e mai mic bugetul de lucru.
 */
function workBudgetMs(intervalMinutes) {
  const runsPerDay = Math.ceil(1440 / Math.max(1, Number(intervalMinutes) || 1));
  const idleMs = runsPerDay * CONFIG.QUOTA.IDLE_RUN_RESERVE_MS;
  return Math.max(5 * 60000, CONFIG.QUOTA.DAILY_TRIGGER_RUNTIME_MS - CONFIG.QUOTA.SAFETY_MS - idleMs);
}

function isRuntimeThrottled(allProps, nowMs, intervalMinutes = getMonitorIntervalMinutes_(allProps)) {
  return parseRuntimeToday(allProps, nowMs) >= workBudgetMs(intervalMinutes) * CONFIG.QUOTA.SOFT_THROTTLE_RATIO;
}

/**
 * Plafonul tare. Înainte să pornim vreo cerere socotim cel mai rău caz: fiecare site scadent tace până
 * la timeout (pe rând, fiindcă fetchAll cade pe varianta secvențială exact când un site nu răspunde),
 * plus regia turei. Intră doar câte site-uri încap în ce a mai rămas din buget, întâi cele așteptate
 * de cel mai mult timp, ca niciunul să nu rămână pe dinafară la nesfârșit.
 * Rezultat: chiar dacă toate site-urile tac toată ziua, turele cu verificări nu trec de buget, iar
 * Google nu mai are motiv să oprească scriptul. Ce nu încape acum intră când se eliberează ora cea
 * mai veche din fereastra de 24 de ore.
 */
function fitTargetsIntoBudget(targetsDue, stateMap, usedMs, budgetMs, timeouts, downNames) {
  const down = new Set(downNames || []);
  const order = targetsDue.slice().sort((a, b) => {
    const sa = stateMap[a.name] || {};
    const sb = stateMap[b.name] || {};
    return (sa.lastCheckStartMs || sa.lastCheckMs || 0) - (sb.lastCheckStartMs || sb.lastCheckMs || 0);
  });
  const fit = [];
  let costMs = CONFIG.QUOTA.RUN_OVERHEAD_MS;
  for (const target of order) {
    const worstMs = (down.has(target.name) ? timeouts.down : timeouts.normal) * 1000;
    if (usedMs + costMs + worstMs > budgetMs) continue;
    fit.push(target);
    costMs += worstMs;
  }
  return { fit: fit, dropped: targetsDue.filter(t => !fit.includes(t)), worstCaseMs: fit.length ? costMs : 0 };
}

// ---------------------------------------------------------------------------------------------
// Poarta ieftină: o singură citire din Cache spune dacă are rost tura. 90 % din pornirile trigger-ului
// la 1 minut nu au nimic de verificat; fără poartă fiecare ar lua blocajul și ar citi toate Properties.
// Dacă Cache-ul pică sau e gol, tura merge pe drumul normal: poarta doar scurtează, nu decide.
// ---------------------------------------------------------------------------------------------
function readNextDueGate() {
  try {
    const n = parseInt(CacheService.getScriptCache().get(STORAGE.NEXT_DUE_CACHE), 10);
    return Number.isFinite(n) ? n : 0;
  } catch (_) {
    return 0;
  }
}

function writeNextDueGate(dueMs) {
  try {
    CacheService.getScriptCache().put(STORAGE.NEXT_DUE_CACHE, String(Math.round(dueMs)), CONFIG.PERSISTENCE.CACHE_TTL_SECONDS);
  } catch (_) {}
}

/** De chemat după orice schimbare de listă, stări sau setări: tura următoare se uită din nou la tot. */
function invalidateNextDueGate() {
  try {
    CacheService.getScriptCache().remove(STORAGE.NEXT_DUE_CACHE);
  } catch (_) {}
}

/** Peste prag, pasul crește cu numărul de site-uri picate: 3 picate = 20 min, 10 picate = 80 min. */
function throttledDownIntervalMinutes(downCount) {
  return CONFIG.RESILIENCE.THROTTLED_DOWN_INTERVAL_MINUTES * Math.max(1, Math.ceil(downCount / 3));
}

/** Momentul de la care site-ul e scadent. 0 = acum (nu a fost verificat niciodată). */
function targetDueAtMs(target, state, throttled = false, downCount = 1) {
  if (state.retryAttempt > 0 && state.nextRetryAtMs > 0) {
    return state.nextRetryAtMs - 2000;
  }
  if (!state.lastCheckMs || state.lastCheckMs <= 0) {
    return 0;
  }

  let intervalMinutes = getEffectivePollingMinutes(target);
  // Aproape de cota zilnică: un site deja anunțat ca picat se verifică mai rar. Restul, normal.
  if (throttled && state.status === STATUS.UNAVAILABLE && state.notifiedStatus === STATUS.UNAVAILABLE) {
    intervalMinutes = Math.max(intervalMinutes, throttledDownIntervalMinutes(downCount));
  }
  // Măsurăm de la PORNIREA verificării anterioare. v6.2 măsura de la sfârșit: un site care a tăcut
  // 20 de secunde ajungea „prea devreme” la tura următoare și sărea un interval întreg.
  const anchorMs = state.lastCheckStartMs > 0 ? state.lastCheckStartMs : state.lastCheckMs;
  return anchorMs + (intervalMinutes * 60000) - CONFIG.RESILIENCE.JITTER_TOLERANCE_MS;
}

function shouldEvaluateTarget(target, state, nowMs, throttled = false, downCount = 1) {
  const dueMs = targetDueAtMs(target, state, throttled, downCount);
  if (nowMs >= dueMs) return true;
  if (state.retryAttempt > 0 && state.nextRetryAtMs > 0) {
    logMessage(`[${target.name}] Confirmation re-check #${state.retryAttempt} in ${Math.ceil((dueMs - nowMs) / 1000)}s.`, "LOG");
  }
  return false;
}

/** Cel mai apropiat moment scadent dintre site-uri; Infinity dacă nu e niciunul activ. */
function computeNextDueMs(targets, stateMap, throttled, downCount) {
  let next = Infinity;
  for (const target of targets) {
    const st = stateMap[target.name];
    if (!st) return 0;
    next = Math.min(next, targetDueAtMs(target, st, throttled, downCount));
  }
  return next;
}

// ===== 31_Transitions.gs =====
// -----------------------------------------------------------------------------
// Tranziții de stare și calcul downtime
// -----------------------------------------------------------------------------
/**
 * policy vine din setările rapide: failureThreshold = 1 + reverificări, maxRetries = reverificări.
 * Motorul le citește o dată pe tură și le dă aici, ca toate site-urile din tură să judece la fel.
 */
function computeNextTargetState(oldState, checkResult, completedAtMs, startedAtMs = completedAtMs, policy = null) {
  const rules = policy || { failureThreshold: getFailureThreshold_(), maxRetries: getConfirmationRetries_() };
  const next = Object.assign({}, oldState);
  next.lastCheckStartMs = Math.min(startedAtMs, completedAtMs);
  const ts = formatTimestamp(new Date(completedAtMs));
  const failureThreshold = Math.max(1, Number(rules.failureThreshold) || 1);
  const recoveryThreshold = Math.max(1, Number(CONFIG.ALERTING.CONSECUTIVE_RECOVERIES) || 1);

  next.lastCheckTime = ts;
  next.lastCheckMs = completedAtMs;
  next.httpCode = checkResult.code;
  next.responseTime = checkResult.responseTime;

  if (checkResult.isHealthy) {
    const wasDown = oldState.status !== STATUS.OPERATIONAL;
    const outageDurationMs = oldState.outageStartedAtMs > 0
      ? Math.max(0, completedAtMs - oldState.outageStartedAtMs)
      : (oldState.lastOutageDurationMs || 0);

    if (wasDown) {
      next.lastStateChange = ts;
    }

    next.status = STATUS.OPERATIONAL;
    next.consecutiveSuccesses = oldState.consecutiveSuccesses + 1;
    next.consecutiveFailures = 0;
    next.retryAttempt = 0;
    next.nextRetryAtMs = 0;
    next.lastErrorType = null;
    next.lastErrorDetails = null;
    next.lastOutageDurationMs = outageDurationMs;

    if (next.consecutiveSuccesses >= recoveryThreshold) {
      next.outageStartedAtMs = 0;
    }

    const hadUnreportedOutage = Boolean(oldState.unreportedOutageStart);
    const shouldAlertRecovery =
      (oldState.notifiedStatus !== STATUS.OPERATIONAL && next.consecutiveSuccesses >= recoveryThreshold) ||
      (oldState.alertPending && oldState.status === STATUS.OPERATIONAL) ||
      (hadUnreportedOutage && next.consecutiveSuccesses >= recoveryThreshold);

    next.alertPending = shouldAlertRecovery;
  } else {
    if (oldState.status !== STATUS.UNAVAILABLE) {
      next.lastStateChange = ts;
      next.outageStartedAtMs = completedAtMs;
    } else if (!next.outageStartedAtMs) {
      next.outageStartedAtMs = completedAtMs;
    }

    next.status = STATUS.UNAVAILABLE;
    next.consecutiveFailures = oldState.consecutiveFailures + 1;
    next.consecutiveSuccesses = 0;
    next.lastErrorType = checkResult.errorType;
    next.lastErrorDetails = checkResult.error ? truncate(checkResult.error, 200) : null;
    next.lastOutageDurationMs = 0;

    const thresholdReached = next.consecutiveFailures >= failureThreshold;
    if (!thresholdReached && oldState.retryAttempt < rules.maxRetries) {
      next.retryAttempt = oldState.retryAttempt + 1;
      next.nextRetryAtMs = completedAtMs + getBackoffDelayMs(next.retryAttempt);
    } else {
      next.retryAttempt = 0;
      next.nextRetryAtMs = 0;
    }

    if (thresholdReached && oldState.notifiedStatus === STATUS.OPERATIONAL && !next.unreportedOutageStart) {
      next.unreportedOutageStart = next.lastStateChange;
    }

    const shouldAlertFailure =
      (oldState.notifiedStatus !== STATUS.UNAVAILABLE && thresholdReached) ||
      (oldState.alertPending && oldState.status === STATUS.UNAVAILABLE);

    next.alertPending = shouldAlertFailure;
  }

  return next;
}

// ===== 40_Checks.gs =====
// -----------------------------------------------------------------------------
// Verificare HTTP, TLS și conținut pagină
// -----------------------------------------------------------------------------
function buildRequestParams(target, timeoutS = getFetchTimeoutSeconds_()) {
  return {
    url: target.url.trim(),
    method: "get",
    headers: {
      // Fără versiune și fără adresa autorului: serverul tău vede doar cine bate la ușă, nu cine l-a scris.
      "User-Agent": "Website-Monitor",
      "Cache-Control": "no-cache"
    },
    muteHttpExceptions: true,
    validateHttpsCertificates: target.validateSsl !== false,
    followRedirects: target.followRedirects !== false,
    timeoutSeconds: timeoutS
  };
}

async function executeSingleFetch(entry) {
  const t0 = Date.now();
  const timeoutMs = (Number(entry.params.timeoutSeconds) || 0) * 1000;
  try {
    const response = (await UrlFetchApp.fetch(entry.params.url, entry.params));
    return {
      target: entry.target,
      response: response,
      durationMs: Date.now() - t0,
      timeoutMs: timeoutMs,
      isBatchDuration: false,
      error: null
    };
  } catch (err) {
    return {
      target: entry.target,
      response: null,
      durationMs: Date.now() - t0,
      timeoutMs: timeoutMs,
      isBatchDuration: false,
      error: err.toString()
    };
  }
}

/**
 * downNames = site-urile deja anunțate ca picate. Pentru ele întrebarea e doar „a revenit?”, iar un
 * server care revine răspunde repede: le dăm cel mult CONFIRMED_DOWN_TIMEOUT_S în loc de timeout-ul din setări.
 * timeouts = { normal, down } în secunde, socotite o dată pe tură de motor.
 * Un site picat toată ziua costă astfel de 3 ori mai puțin din cota de 90 de minute.
 * (fetchAll nu ajută aici: aruncă excepție dacă UNA dintre cereri pică, iar v6.2 o lua atunci de la capăt pe rând.)
 */
async function performHealthChecks(targets, batchStartMs, downNames = null, timeouts = null) {
  if (!Array.isArray(targets) || targets.length === 0) return {};
  const down = new Set(downNames || []);
  const tmo = timeouts || { normal: getFetchTimeoutSeconds_(), down: getConfirmedDownTimeoutSeconds_() };
  const entries = targets.map(target => ({
    target: target,
    params: buildRequestParams(target, down.has(target.name) ? tmo.down : tmo.normal)
  }));
  return entries.length < CONFIG.RESILIENCE.PARALLEL_THRESHOLD
    ? (await fetchEntriesOneByOne(entries, batchStartMs))
    : (await fetchEntriesInParallel(entries, batchStartMs));
}

async function fetchEntriesOneByOne(entries, batchStartMs) {
  const results = {};
  for (const entry of entries) {
    if ((Date.now() - batchStartMs) > CONFIG.RESILIENCE.EXECUTION_BUDGET_GUARD_MS) {
      logMessage(
        `Time limit reached (${Math.round((Date.now() - batchStartMs) / 1000)}s). The rest moves to the next run.`,
        "WARN"
      );
      break;
    }
    results[entry.target.name] = (await executeSingleFetch(entry));
  }
  return results;
}

async function fetchEntriesInParallel(entries, batchStartMs) {
  const results = {};
  const parallelStart = Date.now();
  try {
    const responses = (await UrlFetchApp.fetchAll(entries.map(e => e.params)));
    const batchDuration = Date.now() - parallelStart;
    for (let i = 0; i < entries.length; i++) {
      results[entries[i].target.name] = {
        target: entries[i].target,
        response: responses[i],
        durationMs: batchDuration,
        isBatchDuration: true,
        error: null
      };
    }
  } catch (batchErr) {
    logMessage(`fetchAll failed (${batchErr.toString()}); switching to one-by-one checks.`, "WARN");
    for (const entry of entries) {
      if ((Date.now() - batchStartMs) > CONFIG.RESILIENCE.EXECUTION_BUDGET_GUARD_MS) {
        logMessage("Time budget hit during fallback. Remaining targets move to the next run.", "WARN");
        break;
      }
      results[entry.target.name] = (await executeSingleFetch(entry));
    }
  }

  return results;
}

function extractSafeBodySample(response) {
  try {
    const headers = response.getHeaders() || {};
    const contentLength = parseInt(headers["Content-Length"] || headers["content-length"] || "0", 10);
    if (!isNaN(contentLength) && contentLength > 5 * 1024 * 1024) {
      return "";
    }
    return response.getContentText().slice(0, CONFIG.RESILIENCE.MAX_BODY_INSPECT_BYTES);
  } catch (_) {
    return "";
  }
}

function evaluateHealthResults(rawResults) {
  const evaluated = {};

  for (const [targetName, raw] of Object.entries(rawResults)) {
    const durationMs = Math.max(0, Number(raw.durationMs) || 0);
    const target = raw.target;

    if (raw.error && isGoogleServiceError(raw.error)) {
      // Google nu a lăsat cererea să plece (cotă, serviciu căzut). Nu știm nimic despre site:
      // nu-i schimbăm starea, nu trimitem alertă, nu stricăm statistica. Tura următoare reîncearcă.
      logMessage(`[${targetName}] NOT CHECKED — Google refused the request: ${raw.error}`, "WARN");
      evaluated[targetName] = { skipped: true, error: raw.error };
      continue;
    }

    if (raw.error || !raw.response) {
      const errStr = raw.error || "Empty HTTP response";
      // La un lot fetchAll durata e a lotului, nu a site-ului: acolo nu judecăm după timp.
      const errType = classifyError(errStr, raw.isBatchDuration ? null : { durationMs: durationMs, timeoutMs: raw.timeoutMs });
      logMessage(`[${targetName}] DOWN (${errType}) in ${durationMs}ms: ${errStr}`, "WARN");
      evaluated[targetName] = {
        isHealthy: false,
        status: STATUS.UNAVAILABLE,
        code: 0,
        responseTime: durationMs,
        isBatchDuration: raw.isBatchDuration,
        error: errStr,
        errorType: errType
      };
      continue;
    }

    const code = raw.response.getResponseCode();
    if (!isSuccessStatus(code, target.expectedCodes)) {
      logMessage(`[${targetName}] PICAT — HTTP ${code} (${durationMs}ms)`, "WARN");
      evaluated[targetName] = {
        isHealthy: false,
        status: STATUS.UNAVAILABLE,
        code: code,
        responseTime: durationMs,
        isBatchDuration: raw.isBatchDuration,
        error: `Unexpected HTTP status: ${code}`,
        errorType: ERROR_TYPE.HTTP_ERROR
      };
      continue;
    }

    const expectedSub = typeof target.expectedBodySubstring === "string"
      ? target.expectedBodySubstring.trim()
      : "";
    const forbiddenList = Array.isArray(target.forbiddenBodySubstrings)
      ? target.forbiddenBodySubstrings.filter(s => typeof s === "string" && s.trim() !== "")
      : [];

    if (expectedSub !== "" || forbiddenList.length > 0) {
      const bodySample = extractSafeBodySample(raw.response);

      if (expectedSub !== "" && !bodySample.includes(expectedSub)) {
        const mismatchMsg = `CONTENT_MISMATCH: missing "${truncate(expectedSub, 40)}"`;
        logMessage(`[${targetName}] PICAT — ${mismatchMsg} (${durationMs}ms)`, "WARN");
        evaluated[targetName] = {
          isHealthy: false,
          status: STATUS.UNAVAILABLE,
          code: code,
          responseTime: durationMs,
          isBatchDuration: raw.isBatchDuration,
          error: mismatchMsg,
          errorType: ERROR_TYPE.CONTENT_MISMATCH
        };
        continue;
      }

      const lowerBody = bodySample.toLowerCase();
      const matchedForbidden = forbiddenList.find(bad => lowerBody.includes(bad.trim().toLowerCase()));
      if (matchedForbidden) {
        const mismatchMsg = `CONTENT_MISMATCH: found "${truncate(matchedForbidden, 40)}"`;
        logMessage(`[${targetName}] PICAT — ${mismatchMsg} (${durationMs}ms)`, "WARN");
        evaluated[targetName] = {
          isHealthy: false,
          status: STATUS.UNAVAILABLE,
          code: code,
          responseTime: durationMs,
          isBatchDuration: raw.isBatchDuration,
          error: mismatchMsg,
          errorType: ERROR_TYPE.CONTENT_MISMATCH
        };
        continue;
      }
    }

    logMessage(`[${targetName}] OK — HTTP ${code} (${durationMs}ms)`, "LOG");
    evaluated[targetName] = {
      isHealthy: true,
      status: STATUS.OPERATIONAL,
      code: code,
      responseTime: durationMs,
      isBatchDuration: raw.isBatchDuration,
      error: null,
      errorType: null
    };
  }

  return evaluated;
}

// ===== 50_Engine.gs =====
// -----------------------------------------------------------------------------
// Execuție batch și sondare selectivă
// -----------------------------------------------------------------------------
async function executeBatch(forceAllArg = false, singleTargetArg = null) {
  // Trigger-ul de timp cheamă funcția cu un obiect-eveniment ({authMode, triggerUid, minute…}).
  // v6.2 îl lua drept forceAll = adevărat: fiecare tură verifica TOATE site-urile, ignorând intervalul
  // (10 min devenea 1 min), reverificările programate și cota zilnică. Acum doar un `true` adevărat forțează.
  const forceAll = forceAllArg === true;
  const singleTargetName = typeof singleTargetArg === "string" && singleTargetArg !== "" ? singleTargetArg : null;
  const byTrigger = !forceAll && !singleTargetName;

  // Poarta: dacă știm din tura trecută că nu e nimic scadent, ieșim înainte de blocaj și de Properties.
  if (byTrigger && Date.now() < readNextDueGate()) {
    return true;
  }

  const lock = LockService.getScriptLock();
  // Trigger-ul nu așteaptă la coadă: fiecare secundă de așteptare se scade din cota zilnică.
  if (!lock.tryLock(byTrigger ? CONFIG.CONCURRENCY.TRIGGER_LOCK_WAIT_MS : CONFIG.CONCURRENCY.LOCK_WAIT_MS)) {
    logMessage("Another check is already running; skipping this run.", "WARN");
    // Trigger-ul poate sări liniștit o tură; omul care a apăsat un buton trebuie să afle de ce nu s-a întâmplat nimic.
    if (forceAll || singleTargetName) {
      throw new Error(t("err.busy"));
    }
    return false;
  }

  try {
    const batchStartMs = Date.now();
    const allProps = PropertiesService.getScriptProperties().getProperties();
    const configuredTargets = getConfiguredTargets(allProps);

    let candidateTargets = configuredTargets;
    if (singleTargetName) {
      candidateTargets = configuredTargets.filter(t => t.name === singleTargetName);
      if (candidateTargets.length === 0) {
        throw new Error(t("err.targetNotFound", { name: singleTargetName }));
      }
    } else {
      candidateTargets = configuredTargets.filter(t => t.enabled);
    }

    if (candidateTargets.length === 0) {
      logMessage("No active site in the list.", "WARN");
      if (byTrigger) writeNextDueGate(batchStartMs + 6 * 3600000);
      return true;
    }

    // Setările de ritm se citesc o dată pe tură: toate site-urile din tură judecă după aceleași reguli.
    const intervalMinutes = getMonitorIntervalMinutes_(allProps);
    const timeouts = { normal: getFetchTimeoutSeconds_(allProps), down: getConfirmedDownTimeoutSeconds_(allProps) };
    const policy = { failureThreshold: getFailureThreshold_(allProps), maxRetries: getConfirmationRetries_(allProps) };

    const stateMap = loadAllTargetStates(candidateTargets, allProps);
    const throttled = isRuntimeThrottled(allProps, batchStartMs, intervalMinutes);
    const downCount = candidateTargets.filter(t => stateMap[t.name].status === STATUS.UNAVAILABLE).length;
    let targetsDue = byTrigger
      ? candidateTargets.filter(t => shouldEvaluateTarget(t, stateMap[t.name], batchStartMs, throttled, downCount))
      : candidateTargets;

    if (targetsDue.length === 0) {
      if (byTrigger) writeNextDueGate(computeNextDueMs(candidateTargets, stateMap, throttled, downCount));
      return true;
    }
    if (throttled) {
      logMessage("Close to Google's daily runtime quota: sites already reported down are checked every " +
        `${throttledDownIntervalMinutes(downCount)} min until the 24 h usage drops.`, "WARN");
    }

    const downNames = targetsDue
      .filter(t => stateMap[t.name].status === STATUS.UNAVAILABLE && stateMap[t.name].notifiedStatus === STATUS.UNAVAILABLE)
      .map(t => t.name);

    // Plafonul tare, doar pentru trigger: butoanele din panou rulează ca web app, iar Google nu le
    // numără la cota triggerelor. Ce nu încape în buget rămâne scadent pentru o tură viitoare.
    let budgetLimited = false;
    if (byTrigger) {
      const usedMs = parseRuntimeToday(allProps, batchStartMs);
      const budgetMs = workBudgetMs(intervalMinutes);
      const plan = fitTargetsIntoBudget(targetsDue, stateMap, usedMs, budgetMs, timeouts, downNames);
      if (plan.dropped.length > 0) {
        budgetLimited = true;
        logMessage(
          `Daily quota guard: ${Math.round(usedMs / 60000)} of ${Math.round(budgetMs / 60000)} min used in the last 24 h. ` +
          `Postponed: ${plan.dropped.map(t => t.name).join(", ")}.`,
          "WARN"
        );
      }
      targetsDue = plan.fit;
      if (targetsDue.length === 0) {
        writeNextDueGate(batchStartMs + CONFIG.QUOTA.POSTPONE_MS);
        return true;
      }
    }

    logMessage(`Checking ${targetsDue.length} site(s)...`, "LOG");
    const rawResults = (await performHealthChecks(targetsDue, batchStartMs, downNames, timeouts));
    const evaluated = evaluateHealthResults(rawResults);
    const completedAtMs = Date.now();

    const pendingAlerts = [];
    const updatedStates = {};
    // Un site „neverificat” (Google a refuzat cererea) nu intră nicăieri: nici stare, nici alertă, nici jurnal.
    const evaluatedTargets = targetsDue.filter(t => Boolean(evaluated[t.name]) && !evaluated[t.name].skipped);

    for (const target of evaluatedTargets) {
      const check = evaluated[target.name];
      const oldState = stateMap[target.name];
      const nextState = computeNextTargetState(oldState, check, completedAtMs, batchStartMs, policy);
      recordDailyCheck(nextState, check.isHealthy, completedAtMs);
      updatedStates[target.name] = nextState;

      if (nextState.alertPending) {
        pendingAlerts.push({
          targetName: target.name,
          url: target.url,
          status: nextState.status,
          httpCode: check.code,
          responseTime: check.responseTime,
          isBatchDuration: check.isBatchDuration,
          errorType: check.errorType,
          errorDetails: check.error,
          consecutiveFailures: nextState.consecutiveFailures,
          pollingMinutes: getEffectivePollingMinutes(target),
          validateSsl: target.validateSsl,
          lastStateChange: nextState.lastStateChange,
          outageStartedAt: oldState.outageStartedAtMs > 0
            ? formatTimestamp(new Date(oldState.outageStartedAtMs))
            : null,
          outageStartedAtMs: nextState.outageStartedAtMs || oldState.outageStartedAtMs || 0,
          downtimeMs: nextState.lastOutageDurationMs || 0,
          downtimeFormatted: nextState.lastOutageDurationMs > 0
            ? formatDurationMs(nextState.lastOutageDurationMs)
            : null,
          unreportedOutageStart: nextState.unreportedOutageStart,
          uptime7d: uptimeFromDaily(nextState.daily, 7, completedAtMs),
          daily: nextState.daily
        });
      }
    }

    // Ultimul moment în care pornim o cerere de alertă: 5 minute din cele 6. Cererile au timeout de
    // 15 s, deci ce a pornit se termină, iar salvarea stării are timp să se facă.
    setSendDeadline(batchStartMs + CONFIG.RESILIENCE.SEND_DEADLINE_MS);
    let deliveredTargets;
    try {
      deliveredTargets = (await dispatchNotifications(pendingAlerts, allProps, updatedStates));
    } finally {
      setSendDeadline(0);
    }
    const auditEvents = [];
    let okCount = 0;

    for (const target of evaluatedTargets) {
      const check = evaluated[target.name];
      const nextState = updatedStates[target.name];
      const wasDelivered = deliveredTargets.has(target.name);

      if (wasDelivered) {
        nextState.notifiedStatus = nextState.status;
        nextState.alertPending = false;
        nextState.unreportedOutageStart = null;
      }

      if (check.isHealthy) okCount++;

      auditEvents.push({
        timestamp: nextState.lastCheckTime,
        target: target.name,
        status: check.status,
        httpCode: check.code,
        responseTime: check.responseTime,
        errorType: check.errorType,
        errorDetails: check.error,
        retryAttempt: nextState.retryAttempt,
        alertSent: wasDelivered
      });
    }

    // Starea se salvează ÎNAINTE de Calendar: dacă timpul se termină în Calendar, alertele livrate
    // sunt deja marcate și nu pleacă din nou. Calendarul doar adaugă ID-uri de eveniment, salvate după.
    (await saveAllTargetStates(updatedStates));
    flushAuditEvents(auditEvents, allProps);

    // Calendar-ul merge pe canal propriu: un Telegram picat nu trebuie să lase incidentul nescris.
    if ((Date.now() - batchStartMs) < CONFIG.RESILIENCE.EXECUTION_BUDGET_GUARD_MS) {
      syncCalendarIncidents(evaluatedTargets, updatedStates, allProps);
      (await saveAllTargetStates(updatedStates));
    } else {
      logMessage("Time budget spent; Calendar sync moves to the next run.", "WARN");
    }

    if (byTrigger) {
      const todayMs = addRuntimeToday(allProps, batchStartMs, Date.now() - batchStartMs);
      const merged = Object.assign({}, stateMap, updatedStates);
      const nextDueMs = computeNextDueMs(candidateTargets, merged, throttled, downCount);
      writeNextDueGate(budgetLimited ? Math.max(nextDueMs, Date.now() + CONFIG.QUOTA.POSTPONE_MS) : nextDueMs);
      logMessage(
        `Done: ${okCount}/${evaluatedTargets.length} online | ${deliveredTargets.size} alert(s) sent | ` +
        `${Math.round(todayMs / 60000)} of ${Math.round(workBudgetMs(intervalMinutes) / 60000)} min used in the last 24 h.`,
        "LOG"
      );
    } else {
      // O verificare manuală schimbă ce e scadent: trigger-ul trebuie să se uite din nou.
      invalidateNextDueGate();
      logMessage(`Done: ${okCount}/${evaluatedTargets.length} online | ${deliveredTargets.size} alert(s) sent.`, "LOG");
    }
    return true;
  } catch (globalErr) {
    logMessage(`CRITICAL ERROR: ${globalErr.toString()}`, "ERROR");
    throw globalErr;
  } finally {
    lock.releaseLock();
  }
}

// ===== 60_Channels.gs =====
// -----------------------------------------------------------------------------
// Registrul canalelor de alertă
// -----------------------------------------------------------------------------
// Fiecare canal are același contract:
//   id                       — nume scurt, apare în loguri și în panou
//   isReady(allProps)        — are tot ce-i trebuie ca să trimită?
//   send(alerts, ctx)        — întoarce Set-ul cu numele site-urilor livrate
//
// Un canal nou (Pushover, Signal, SMS…) = un fișier 6x_Nume.gs + o linie în getAlertChannels().
// E funcție și nu const: la încărcare, fișierele celorlalte canale s-ar putea să nu existe încă.
//
// Calendarul nu e aici intenționat: el nu „livrează” o alertă, ci sincronizează un bloc cu starea
// site-ului (vezi 63_Calendar), deci rulează separat și nu influențează reîncercarea alertelor.

function getAlertChannels() {
  return [
    {
      id: "telegram",
      isReady: props => getTelegramCredentials(props).isValid,
      send: async (alerts, ctx) => (await sendTelegramAlerts(alerts, getTelegramCredentials(ctx.allProps)))
    },
    {
      id: "discord",
      isReady: props => getDiscordSettings(props).enabled,
      send: async (alerts, ctx) => (await sendDiscordAlerts(alerts, getDiscordSettings(ctx.allProps)))
    },
    {
      id: "gchat",
      isReady: props => getGoogleChatSettings(props).enabled,
      send: async (alerts, ctx) => (await sendGoogleChatAlerts(alerts, getGoogleChatSettings(ctx.allProps)))
    },
    {
      id: "email",
      isReady: props => getEmailSettings(props).enabled,
      send: async (alerts, ctx) => (await sendEmailAlerts(alerts, getEmailSettings(ctx.allProps), ctx.freshStates))
    },
    {
      id: "webhook",
      isReady: props => getWebhookSettings(props).enabled,
      send: async (alerts, ctx) => {
        // Aceeași adresă pusă și pe cardul ei, și în listă = un singur mesaj, nu două.
        const dc = getDiscordSettings(ctx.allProps);
        const gc = getGoogleChatSettings(ctx.allProps);
        const skip = [];
        if (dc.enabled) skip.push(discordWebhookKey(dc.url, dc.threadId));
        if (gc.enabled) skip.push(googleChatWebhookKey(gc.url));
        return (await sendWebhookAlerts(alerts, getWebhookSettings(ctx.allProps), skip));
      }
    },
    {
      // Semnează cu același secret ca webhook-urile cu preset: un singur secret de ținut minte.
      id: "customhook",
      isReady: props => getCustomWebhookList(props).some(h => h.enabled),
      send: async (alerts, ctx) => (await sendCustomWebhookAlerts(alerts, getCustomWebhookList(ctx.allProps), getWebhookSettings(ctx.allProps).secret))
    }
  ];
}

function getReadyChannelIds(allProps) {
  return getAlertChannels().filter(ch => {
    try {
      return ch.isReady(allProps);
    } catch (_) {
      return false;
    }
  }).map(ch => ch.id);
}

// Ora până la care avem voie să PORNIM o cerere spre un canal (ms). 0 = fără limită (teste, apeluri din panou).
// Apps Script oprește rularea la 6 minute fără milă; dacă se întâmplă înainte de saveAllTargetStates,
// alertele deja livrate nu sunt marcate și pleacă din nou la fiecare tură. Mai bine amânăm restul.
let WM_SEND_DEADLINE_MS = 0;

function setSendDeadline(ms) {
  WM_SEND_DEADLINE_MS = ms || 0;
}

function hasSendBudget() {
  return !WM_SEND_DEADLINE_MS || Date.now() < WM_SEND_DEADLINE_MS;
}

/**
 * O alertă e „livrată” dacă a ajuns pe cel puțin un canal. Altfel rămâne alertPending
 * și se reîncearcă la tura următoare pe toate canalele pregătite.
 * Un canal care aruncă excepție nu le oprește pe celelalte: fiecare are try/catch propriu.
 */
async function dispatchNotifications(alerts, allProps, freshStates = null) {
  const delivered = new Set();
  if (!Array.isArray(alerts) || alerts.length === 0) return delivered;

  const ctx = { allProps: allProps, freshStates: freshStates };
  const ready = getAlertChannels().filter(ch => {
    try {
      return ch.isReady(allProps);
    } catch (_) {
      return false;
    }
  });

  if (ready.length === 0) {
    logMessage("No alert channel is configured (email, Telegram, Discord, Google Chat, webhook or custom webhook).", "WARN");
    return delivered;
  }

  for (const channel of ready) {
    if (!hasSendBudget()) {
      logMessage(`Time budget spent; channel ${channel.id} and the rest move to the next run.`, "WARN");
      break;
    }
    try {
      (await channel.send(alerts, ctx)).forEach(name => delivered.add(name));
    } catch (err) {
      logMessage(`Channel ${channel.id} failed: ${err.toString()}`, "WARN");
    }
  }
  return delivered;
}

// ===== 61_Telegram.gs =====
// -----------------------------------------------------------------------------
// Credențiale Telegram (izolate în ScriptProperties)
// -----------------------------------------------------------------------------
function getTelegramCredentials(allProps = null) {
  const props = allProps || PropertiesService.getScriptProperties().getProperties();
  const propToken = props[STORAGE.TG_TOKEN];
  const propChatId = props[STORAGE.TG_CHAT_ID];

  const token = (propToken && propToken.trim() !== "") ? propToken.trim() : CONFIG.TELEGRAM.BOT_TOKEN;
  const chatId = (propChatId && propChatId.trim() !== "") ? propChatId.trim() : CONFIG.TELEGRAM.CHAT_ID;

  const isTokenValid = Boolean(token) && !token.includes("YOUR_") && /^\d+:[A-Za-z0-9_-]{20,}$/.test(token);
  const isChatValid = Boolean(chatId) && !String(chatId).includes("YOUR_") && /^-?\d+$/.test(String(chatId));

  let maskedToken = "";
  if (isTokenValid) {
    maskedToken = `${token.slice(0, 6)}••••••••${token.slice(-4)}`;
  }

  return {
    token: token,
    chatId: String(chatId),
    maskedToken: maskedToken,
    isValid: isTokenValid && isChatValid
  };
}

function setTelegramCredentials(botToken, chatId) {
  if (!botToken || !chatId) {
    throw new Error(t("err.tgBoth"));
  }
  const cleanToken = String(botToken).trim();
  const cleanChat = String(chatId).trim();

  if (!/^\d+:[A-Za-z0-9_-]{20,}$/.test(cleanToken)) {
    throw new Error(t("err.tgToken"));
  }
  if (!/^-?\d+$/.test(cleanChat)) {
    throw new Error(t("err.tgChat"));
  }

  PropertiesService.getScriptProperties().setProperties({
    [STORAGE.TG_TOKEN]: cleanToken,
    [STORAGE.TG_CHAT_ID]: cleanChat
  });
  logMessage("Telegram credentials saved to ScriptProperties.", "LOG");
}

// -----------------------------------------------------------------------------
// Alerte Telegram
// -----------------------------------------------------------------------------
function formatTelegramAlertBlock(alert) {
  const cat = alertCategory(alert);
  const lines = [`${CATEGORY_EMOJI[cat]} <b>${escapeHtml(headlineFor(alert))}</b>`];
  lines.push(escapeHtml(plainReason(alert)));

  if (alert.status === STATUS.OPERATIONAL) {
    const from = alert.unreportedOutageStart || alert.outageStartedAt;
    if (from) {
      lines.push(tHtml("alert.between", {
        a: `<b>${escapeHtml(shortTime(from))}</b>`,
        b: `<b>${escapeHtml(shortTime(alert.lastStateChange))}</b>`
      }));
    }
    const batch = alert.isBatchDuration ? ` (${escapeHtml(t("alert.batch"))})` : "";
    lines.push(`<i>${tHtml("alert.nowResponse", { code: escapeHtml(describeHttpCode(alert.httpCode)), ms: escapeHtml(msHuman(alert.responseTime)) })}${batch}</i>`);
  } else {
    lines.push(`<b>${escapeHtml(sinceSentence(alert))}</b>`);
    const info = getErrorInfo(alert.errorType);
    lines.push(`<i>${tHtml("alert.whatToDo", { advice: escapeHtml(info.advice) })}</i>`);
    const tech = [escapeHtml(alert.errorType || ERROR_TYPE.UNKNOWN), alert.httpCode ? escapeHtml(t("alert.code", { code: alert.httpCode })) : escapeHtml(t("http.none"))];
    lines.push(`<code>${tech.join(" · ")}</code>`);
    // La HTTP_ERROR mesajul tehnic e doar codul repetat; îl arătăm doar când spune ceva nou.
    if (alert.errorDetails && alert.errorType !== ERROR_TYPE.HTTP_ERROR) {
      lines.push(`<code>${escapeHtml(truncate(alert.errorDetails, 180))}</code>`);
    }
  }
  if (alert.url) lines.push(escapeHtml(alert.url));
  return lines.join("\n");
}

/**
 * Mesajul pe bucăți, fiecare cu site-urile din ea. Telegram refuză peste 4096 de caractere, deci
 * la o cădere de hosting (20 de site-uri) alerta se împarte. Fiecare bucată știe ce site-uri duce:
 * v6.2 număra livrarea pe tot lotul, iar dacă a doua bucată pica, prima se retrimitea la fiecare tură.
 */
function formatTelegramParts(alerts) {
  if (!Array.isArray(alerts) || alerts.length === 0) return [];
  const down = alerts.filter(a => a.status !== STATUS.OPERATIONAL).length;
  const up = alerts.length - down;
  const summary = [];
  if (down > 0) summary.push(t("alert.nDown", { n: down }));
  if (up > 0) summary.push(t("alert.nUp", { n: up }));

  const header = alerts.length > 1 ? `<b>Website Monitor</b> · ${escapeHtml(summary.join(", "))}` : "";
  // Fără versiune și fără domeniul autorului: alerta e a omului care o primește, nu reclamă.
  const footer = "<i>Website Monitor</i>";
  const LIMIT = 3800;
  const parts = [];
  let current = { text: header, sites: [] };
  for (const alert of sortBySeverity(alerts)) {
    // Un bloc are maximum ~2 500 de caractere (adresa poate avea 2 048), deci încape mereu singur.
    // Nu-l tăiem niciodată: o tăietură în mijlocul unui <b> face Telegram să respingă tot mesajul.
    const block = formatTelegramAlertBlock(alert);
    const candidate = current.text ? `${current.text}\n\n${block}` : block;
    if (candidate.length > LIMIT && current.sites.length > 0) {
      parts.push(current);
      current = { text: block, sites: [alert.targetName] };
    } else {
      current = { text: candidate, sites: current.sites.concat([alert.targetName]) };
    }
  }
  if (current.sites.length > 0) parts.push(current);
  if (parts.length > 0) parts[parts.length - 1].text += `\n\n${footer}`;
  return parts;
}

/** Compatibilitate: doar textele. */
function formatTelegramMessages(alerts) {
  return formatTelegramParts(alerts).map(p => p.text);
}

async function sendTelegramAlerts(alerts, creds) {
  const delivered = new Set();
  if (!creds.isValid || alerts.length === 0) return delivered;

  const groups = CONFIG.ALERTING.BATCH_NOTIFICATIONS ? [alerts] : alerts.map(a => [a]);
  for (const group of groups) {
    for (const part of formatTelegramParts(group)) {
      if (!hasSendBudget() || !(await sendTelegramHtml(part.text, group.length > 1 ? "LOT" : group[0].targetName, creds))) {
        // Bucățile deja trimise rămân livrate; restul pleacă tura viitoare, singure.
        break;
      }
      part.sites.forEach(name => delivered.add(name));
    }
  }
  return delivered;
}

async function sendTelegramHtml(htmlMessage, context, creds) {
  const url = `${CONFIG.TELEGRAM.API_URL}${creds.token}/sendMessage`;
  const payload = {
    chat_id: creds.chatId,
    text: htmlMessage,
    parse_mode: "HTML",
    disable_web_page_preview: true
  };

  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    // Fiecare reîncercare poate dura 15 s plus așteptarea; după termen nu mai pornim nimic.
    if (attempt > 1 && !hasSendBudget()) {
      logMessage(`[${context}] Time budget spent; Telegram retry moves to the next run.`, "WARN");
      return false;
    }
    try {
      const response = (await UrlFetchApp.fetch(url, {
        method: "post",
        contentType: "application/json",
        payload: JSON.stringify(payload),
        muteHttpExceptions: true,
        timeoutSeconds: CONFIG.RESILIENCE.HOOK_TIMEOUT_S
      }));
      const code = response.getResponseCode();
      const body = response.getContentText();

      if (code === 200) {
        logMessage(`[${context}] Telegram message sent.`, "LOG");
        return true;
      }

      let parsed = null;
      try {
        parsed = JSON.parse(body);
      } catch (_) {}

      if (code === 429 && parsed && parsed.parameters && parsed.parameters.retry_after) {
        const waitSec = Math.min(Number(parsed.parameters.retry_after) || 5, 15);
        logMessage(`[${context}] Telegram rate limit (429). Waiting ${waitSec}s...`, "WARN");
        if (attempt < maxAttempts) {
          (await Utilities.sleep(waitSec * 1000));
          continue;
        }
      }

      const desc = (parsed && parsed.description) ? parsed.description : `HTTP ${code}`;
      logMessage(`[${context}] Telegram a respins mesajul: ${desc}`, "ERROR");
      return false;
    } catch (err) {
      logMessage(`[${context}] Telegram network error (attempt ${attempt}): ${err.toString()}`, "WARN");
      if (attempt < maxAttempts) {
        (await Utilities.sleep(1000 * attempt));
      }
    }
  }
  return false;
}

// ===== 62_Email.gs =====
// -----------------------------------------------------------------------------
// Alerte pe e-mail (din v5.3): alertă scurtă sus, detalii tehnice jos, istoric complet atașat
// -----------------------------------------------------------------------------
// De la labnol am păstrat două lucruri bune: verificarea cotei MailApp înainte de trimitere și lista
// de destinatari separați prin virgulă. Restul e nou: el trimitea un link spre Sheet, aici primești
// fișierul. Iar HTML-ul e construit pe tabele cu stiluri inline, pentru că Gmail, Outlook și
// aplicațiile de telefon aruncă orice <style> sau CSS modern.

// Culori cu contrast verificat (text alb pe fundal >= 4.5:1, iar pe galben textul e închis la culoare).
const MAIL_PALETTE = Object.freeze({
  down:    { solid: "#DC2626", text: "#FFFFFF", soft: "#FEF2F2", ink: "#7F1D1D" },
  ssl:     { solid: "#FACC15", text: "#422006", soft: "#FEFCE8", ink: "#713F12" },
  content: { solid: "#C2410C", text: "#FFFFFF", soft: "#FFF7ED", ink: "#7C2D12" },
  up:      { solid: "#15803D", text: "#FFFFFF", soft: "#F0FDF4", ink: "#14532D" },
  info:    { solid: "#2563EB", text: "#FFFFFF", soft: "#EFF6FF", ink: "#1E3A8A" }
});

function parseRecipients(raw) {
  const list = String(raw || "")
    .split(/[,;\s]+/)
    .map(x => x.trim().toLowerCase())
    .filter(Boolean);
  const unique = Array.from(new Set(list));
  const bad = unique.find(e => !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(e));
  if (bad) throw new Error(t("err.mailInvalid", { addr: bad }));
  if (unique.length > CONFIG.EMAIL.MAX_RECIPIENTS) {
    throw new Error(t("err.mailMax", { n: CONFIG.EMAIL.MAX_RECIPIENTS }));
  }
  return unique;
}

function getOwnerEmail() {
  try {
    return String(Session.getEffectiveUser().getEmail() || "");
  } catch (_) {
    return "";
  }
}

function getEmailSettings(allProps = null) {
  const props = allProps || PropertiesService.getScriptProperties().getProperties();
  let recipients = [];
  try {
    recipients = parseRecipients(props[STORAGE.MAIL_TO] || getOwnerEmail());
  } catch (_) {
    recipients = [];
  }
  // Cum ajunge istoricul în e-mail. „link” e varianta lui Amit: un link spre foaia ta Google,
  // pe care Gmail îl arată ca un card jos, ca pe un atașament. Valorile vechi true/false (v5.3)
  // se citesc ca „both” / „link”.
  const raw = String(props[STORAGE.MAIL_ATTACH] || "link");
  const historyMode = MAIL_HISTORY_MODES.includes(raw) ? raw : (raw === "true" ? "both" : "link");
  return {
    enabled: props[STORAGE.MAIL_ENABLED] === "true" && recipients.length > 0,
    wanted: props[STORAGE.MAIL_ENABLED] === "true",
    recipients: recipients,
    historyMode: historyMode,
    attachHistory: historyMode === "attach" || historyMode === "both",
    linkHistory: historyMode === "link" || historyMode === "both"
  };
}

const MAIL_HISTORY_MODES = Object.freeze(["link", "attach", "both"]);

function setEmailSettings(enabled, recipientsRaw, historyMode) {
  const mode = MAIL_HISTORY_MODES.includes(historyMode) ? historyMode : "link";
  let recipients;
  try {
    recipients = parseRecipients(String(recipientsRaw || "").trim() || getOwnerEmail());
  } catch (err) {
    // v6.2 nu te lăsa nici să OPREȘTI e-mailul cu o adresă greșită în câmp. Oprirea trebuie să meargă
    // mereu; adresa rămâne cea salvată înainte, ca s-o corectezi când îl repornești.
    if (enabled) throw err;
    PropertiesService.getScriptProperties().setProperties({
      [STORAGE.MAIL_ENABLED]: "false",
      [STORAGE.MAIL_ATTACH]: mode
    }, false);
    logMessage("Email alerts turned off (the address in the field was invalid and was not saved).", "LOG");
    return;
  }
  if (enabled && recipients.length === 0) {
    throw new Error(t("err.mailNone"));
  }
  PropertiesService.getScriptProperties().setProperties({
    [STORAGE.MAIL_ENABLED]: enabled ? "true" : "false",
    [STORAGE.MAIL_TO]: recipients.join(", "),
    [STORAGE.MAIL_ATTACH]: mode
  }, false);
  logMessage(`Email settings saved (enabled=${Boolean(enabled)}, ${recipients.length} recipient(s)).`, "LOG");
}

// --- Atașamente ---------------------------------------------------------------

function csvCell(value) {
  let str = value === null || value === undefined ? "" : String(value);
  if (value instanceof Date) str = formatTimestamp(value);
  // Anti CSV-injection (OWASP): o celulă care începe cu = + - @ e executată ca formulă de Excel.
  if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
  return /[";\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

function toCsv(rows) {
  // BOM + ; ca separator: Excel în română deschide direct cu diacritice și coloane corecte.
  return "\uFEFF" + rows.map(r => r.map(csvCell).join(";")).join("\r\n") + "\r\n";
}

function readFullAuditRows() {
  const sheet = getAuditSheet(false);
  if (!sheet) return null;
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  // Foaia ține coduri neutre; exportul le traduce în limba aleasă. Rândurile v5.3 (în română) trec prin aceleași normalizări.
  return sheet.getRange(2, 1, lastRow - 1, AUDIT_COLUMN_KEYS.length).getValues()
    .filter(r => String(r[0]).trim() !== "")
    .map(r => {
      const copy = r.slice();
      copy[2] = normalizeAuditStatus(copy[2]) === STATUS.OPERATIONAL ? t("csv.up") : t("csv.down");
      const code = normalizeErrorTypeCode(copy[5]);
      copy[5] = code ? t(`err.${code}.label`) : "-";
      copy[7] = /^\D*(\d+)$/.test(String(copy[7])) ? t("csv.retry", { n: String(copy[7]).replace(/\D/g, "") }) : copy[7];
      copy[8] = normalizeAuditYes(copy[8]) ? t("csv.yes") : t("csv.no");
      return copy;
    });
}

function buildDailySummaryRows(allProps, freshStates = null) {
  const targets = getConfiguredTargets(allProps);
  // freshStates vine din tura curentă, încă nesalvată: fără el, rezumatul ar rămâne cu o verificare în urmă.
  const states = Object.assign(loadAllTargetStates(targets, allProps), freshStates || {});
  const rows = [["site", "day", "checks", "ok", "pct"].map(k => t(`csv.d.${k}`))];
  for (const tg of targets) {
    const daily = (states[tg.name] && states[tg.name].daily) || {};
    for (const day of Object.keys(daily).sort()) {
      const [ok, total] = daily[day];
      rows.push([tg.name, day, total, ok, fmtDecimal((ok / total) * 100, 2)]);
    }
  }
  return rows;
}

/**
 * Foaia de calcul în care trăiește scriptul (varianta labnol). Null când scriptul e standalone:
 * atunci nu avem ce link să dăm și cădem automat pe atașament.
 */
function getHistorySheetInfo() {
  if (WM_PLATFORM === "workers") return null;
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) return null;
    const sheet = ss.getSheetByName(CONFIG.PERSISTENCE.LOG_SHEET_NAME);
    return {
      name: ss.getName(),
      url: sheet ? `${ss.getUrl()}#gid=${sheet.getSheetId()}` : ss.getUrl()
    };
  } catch (_) {
    return null;
  }
}

/** Cardul care arată ca un atașament, dar e un link: pictogramă, nume, buton. */
function mailSheetCard(info) {
  if (!info) return "";
  return [
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:4px 0 14px 0;background:#FFFFFF;border:1px solid #D1D5DB;border-radius:12px;">`,
    `<tr><td width="52" valign="middle" style="padding:12px 0 12px 12px;">`,
    `<a href="${escapeHtml(info.url)}" style="text-decoration:none;">${mailImg("sheet", 40, "Google Sheets")}</a></td>`,
    `<td valign="middle" style="padding:12px;font-family:${MAIL_FONT};">`,
    `<div style="font-size:14px;font-weight:700;color:#111827;">${escapeHtml(info.name)}</div>`,
    `<div style="font-size:12px;color:#6B7280;margin-top:2px;">${escapeHtml(t("mail.sheet.note"))}</div></td>`,
    `<td align="right" valign="middle" style="padding:12px;">`,
    `<a href="${escapeHtml(info.url)}" style="display:inline-block;background:#15803D;color:#FFFFFF;font-family:${MAIL_FONT};font-size:13px;font-weight:700;text-decoration:none;padding:9px 14px;border-radius:8px;">${escapeHtml(t("mail.sheet.open"))}</a>`,
    `</td></tr></table>`
  ].join("");
}

function maybeZip(blob, baseName) {
  return blob.getBytes().length > CONFIG.EMAIL.ZIP_ABOVE_BYTES
    ? Utilities.zip([blob], `${baseName}.zip`)
    : blob;
}

/** Întoarce { blobs, note }; note e fraza care explică în e-mail ce e atașat. */
function buildHistoryAttachments(allProps, freshStates = null) {
  const stamp = Utilities.formatDate(new Date(), CONFIG.SYSTEM.TIMEZONE, "yyyy-MM-dd_HHmm");
  const blobs = [];
  const notes = [];

  try {
    const rows = readFullAuditRows();
    if (rows && rows.length > 0) {
      const name = `${CONFIG.EMAIL.HISTORY_FILE_PREFIX}-full-${stamp}`;
      const blob = Utilities.newBlob(toCsv([getAuditHeaders()].concat(rows)), "text/csv", `${name}.csv`);
      const packed = maybeZip(blob, name);
      blobs.push(packed);
      notes.push(t("mail.att.full", { n: rows.length, zip: packed !== blob ? t("mail.att.zip") : "" }));
    }
  } catch (err) {
    logMessage(`Could not read the history for the attachment: ${err.toString()}`, "WARN");
  }

  const summary = buildDailySummaryRows(allProps, freshStates);
  if (summary.length > 1) {
    const name = `${CONFIG.EMAIL.HISTORY_FILE_PREFIX}-daily-${stamp}`;
    blobs.push(Utilities.newBlob(toCsv(summary), "text/csv", `${name}.csv`));
    notes.push(t("mail.att.daily", { n: summary.length - 1 }));
  }

  return {
    blobs: blobs,
    note: notes.length > 0
      ? t("mail.att.note", { list: notes.join(t("mail.att.and")) })
      : t("mail.att.none")
  };
}

/**
 * Ce pleacă cu e-mailul despre istoric: cardul-link spre foaie, fișierele atașate, sau ambele.
 * Dacă ai cerut link dar scriptul nu stă într-o foaie Google, cădem pe atașament: altfel ai rămâne fără istoric.
 */
function prepareHistory(settings, allProps, freshStates = null) {
  const sheet = settings.linkHistory ? getHistorySheetInfo() : null;
  const wantAttach = settings.attachHistory || (settings.linkHistory && !sheet);
  const attach = wantAttach ? buildHistoryAttachments(allProps, freshStates) : { blobs: [], note: "" };
  return {
    blobs: attach.blobs,
    note: attach.note,
    sheet: sheet,
    card: mailSheetCard(sheet)
  };
}

// --- Șablon HTML ---------------------------------------------------------------
// Tot e construit pe tabele cu stiluri inline: Gmail și Outlook aruncă blocurile <style>,
// iar Outlook pe Windows randează cu motorul Word, care nu știe flexbox sau grid.
// Graficele (banda de 30 de zile) sunt celule colorate, nu imagini: se văd chiar și cu
// imaginile blocate, iar la cititoarele de ecran au text alternativ.

const MAIL_FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif";
const MAIL_MONO = "ui-monospace,Menlo,Consolas,monospace";

function mailImg(name, size, alt) {
  return `<img src="cid:wm_${name}" width="${size}" height="${size}" alt="${escapeHtml(alt)}" style="display:block;border:0;outline:none;width:${size}px;height:${size}px;">`;
}

/** Fraza de deschidere, ca între oameni: întâi dacă e de bine sau de rău, apoi detaliile. */
function mailLead(alerts) {
  const bad = alerts.filter(a => a.status !== STATUS.OPERATIONAL).length;
  if (bad === 0) return t("mail.lead.good", { n: alerts.length });
  if (bad === alerts.length) return t("mail.lead.bad", { n: bad });
  return t("mail.lead.mixed", { n: bad, m: alerts.length - bad });
}

/** Trei căsuțe cu cifrele care contează. */
function mailStatTiles(alert) {
  const cat = alertCategory(alert);
  const pal = MAIL_PALETTE[cat];
  const tiles = [];
  if (alert.status === STATUS.OPERATIONAL) {
    tiles.push([t("mail.s.wasDown"), downtimeHuman(alert) || "-"]);
  } else {
    tiles.push([t("mail.s.downFor"), alert.outageStartedAtMs > 0 ? humanDuration(Date.now() - alert.outageStartedAtMs) : "-"]);
  }
  tiles.push([t("mail.s.response"), alert.httpCode ? msHuman(alert.responseTime) : t("http.none")]);
  tiles.push([t("mail.s.uptime"), alert.uptime7d ? `${fmtDecimal(alert.uptime7d.pct, 2)}%` : "-"]);
  const cells = tiles.map(([label, value]) => [
    `<td width="33%" valign="top" style="padding:0 4px;">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:10px;">`,
    `<tr><td style="padding:10px 12px;font-family:${MAIL_FONT};">`,
    `<div style="font-size:11px;line-height:1.3;color:#6B7280;text-transform:uppercase;letter-spacing:.6px;">${escapeHtml(label)}</div>`,
    `<div style="font-size:17px;line-height:1.3;font-weight:700;color:${pal.ink};margin-top:3px;">${escapeHtml(value)}</div>`,
    `</td></tr></table></td>`
  ].join("")).join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:12px 0 0 0;"><tr>${cells}</tr></table>`;
}

/**
 * Banda de 30 de zile: un pătrățel pe zi, colorat după disponibilitate. Aceeași idee ca pe paginile
 * de status publice, dar făcută din celule de tabel ca să meargă în orice client de e-mail.
 */
function mailUptimeStrip(alert) {
  const daily = alert.daily || {};
  if (Object.keys(daily).length === 0) return "";
  const nowMs = Date.now();
  const cells = [];
  for (let i = 29; i >= 0; i--) {
    const key = dayKey(nowMs - i * 86400000);
    const v = daily[key];
    let color = "#E5E7EB";
    let label = `${key}: ${t("mail.strip.noData")}`;
    if (v && v[1] > 0) {
      const pct = (v[0] / v[1]) * 100;
      color = pct >= 99.5 ? "#22C55E" : (pct >= 97 ? "#FACC15" : "#EF4444");
      label = `${key}: ${fmtDecimal(pct, 1)}%`;
    }
    cells.push(`<td width="3%" title="${escapeHtml(label)}" style="background:${color};height:26px;font-size:0;line-height:0;border-right:2px solid #F9FAFB;border-radius:2px;">&nbsp;</td>`);
  }
  return [
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:14px 0 0 0;">`,
    `<tr><td style="font-family:${MAIL_FONT};font-size:12px;color:#374151;font-weight:600;padding:0 4px 6px 4px;">${escapeHtml(t("mail.strip.title"))}</td></tr>`,
    `<tr><td style="padding:0 4px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;table-layout:fixed;"><tr>${cells.join("")}</tr></table></td></tr>`,
    `<tr><td style="padding:4px 4px 0 4px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>`,
    `<td style="font-family:${MAIL_FONT};font-size:11px;color:#9CA3AF;">${escapeHtml(t("mail.strip.ago"))}</td>`,
    `<td align="right" style="font-family:${MAIL_FONT};font-size:11px;color:#9CA3AF;">${escapeHtml(t("mail.strip.today"))}</td>`,
    `</tr></table></td></tr></table>`
  ].join("");
}

function mailBanner(alert) {
  const cat = alertCategory(alert);
  const pal = MAIL_PALETTE[cat];
  const when = alert.status === STATUS.OPERATIONAL
    ? t("alert.recoveredAt", { t: shortTime(alert.lastStateChange) })
    : sinceSentence(alert);
  return [
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:0 0 16px 0;background:${pal.soft};border:1px solid ${pal.solid};border-radius:14px;">`,
    `<tr><td style="padding:16px 16px 6px 16px;">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>`,
    `<td width="48" valign="top" style="padding-right:12px;">${mailImg(cat, 44, t(`mail.label.${cat}`))}</td>`,
    `<td valign="middle" style="font-family:${MAIL_FONT};">`,
    `<div style="display:inline-block;background:${pal.solid};color:${pal.text};font-size:10px;font-weight:700;letter-spacing:1px;padding:3px 8px;border-radius:999px;">${escapeHtml(t(`mail.label.${cat}`))}</div>`,
    `<div style="font-size:20px;line-height:1.3;font-weight:700;color:#111827;margin-top:6px;">${escapeHtml(headlineFor(alert))}</div>`,
    `</td></tr></table></td></tr>`,
    `<tr><td style="padding:6px 16px 0 16px;font-family:${MAIL_FONT};font-size:15px;line-height:1.55;color:${pal.ink};">`,
    `${escapeHtml(plainReason(alert))}<br><b>${escapeHtml(when)}</b>`,
    `</td></tr>`,
    `<tr><td style="padding:2px 12px 16px 12px;">${mailStatTiles(alert)}${mailUptimeStrip(alert)}</td></tr>`,
    `</table>`
  ].join("");
}

function mailDetailRow(label, value, mono) {
  // Doar URL-urile și mesajele tehnice au voie să fie rupte oriunde; textul normal se rupe la spații.
  const font = mono ? MAIL_MONO : MAIL_FONT;
  const wrap = mono ? "overflow-wrap:anywhere;word-break:break-word;" : "";
  return `<tr><td style="padding:7px 12px;border-top:1px solid #F3F4F6;color:#6B7280;font-family:${MAIL_FONT};font-size:13px;width:38%;vertical-align:top;">${escapeHtml(label)}</td>` +
    `<td style="padding:7px 12px;border-top:1px solid #F3F4F6;color:#111827;font-family:${font};font-size:13px;${wrap}">${escapeHtml(value)}</td></tr>`;
}

function mailDetailTable(alert) {
  const cat = alertCategory(alert);
  const pal = MAIL_PALETTE[cat];
  const info = getErrorInfo(alert.errorType);
  const rows = [
    mailDetailRow(t("mail.r.address"), alert.url || "-", true),
    mailDetailRow(t("mail.r.status"), humanStatus(alert.status, alert.errorType), false),
    mailDetailRow(t("mail.r.http"), describeHttpCode(alert.httpCode), false),
    mailDetailRow(t("mail.r.response"), `${msHuman(alert.responseTime)}${alert.isBatchDuration ? ` (${t("alert.batch")})` : ""}`, false)
  ];
  if (alert.status === STATUS.OPERATIONAL) {
    if (alert.downtimeFormatted) rows.push(mailDetailRow(t("mail.r.downExact"), alert.downtimeFormatted, false));
    if (alert.unreportedOutageStart) rows.push(mailDetailRow(t("mail.r.unreported"), `${alert.unreportedOutageStart} → ${alert.lastStateChange}`, true));
  } else {
    rows.push(mailDetailRow(t("mail.r.type"), info.label, false));
    rows.push(mailDetailRow(t("mail.r.internal"), alert.errorType || ERROR_TYPE.UNKNOWN, true));
    if (alert.errorDetails) rows.push(mailDetailRow(t("mail.r.message"), truncate(alert.errorDetails, 300), true));
    rows.push(mailDetailRow(t("mail.r.failures"), String(alert.consecutiveFailures || "-"), false));
    rows.push(mailDetailRow(t("mail.r.advice"), info.advice, false));
  }
  if (alert.uptime7d) {
    rows.push(mailDetailRow(t("mail.r.uptime7"), t("mail.v.uptime7", { pct: fmtDecimal(alert.uptime7d.pct, 2), ok: alert.uptime7d.ok, total: alert.uptime7d.total, n: alert.uptime7d.total }), false));
  }
  rows.push(mailDetailRow(t("mail.r.interval"), unitText("minute", alert.pollingMinutes || CONFIG.RESILIENCE.DEFAULT_POLLING_MINUTES), false));
  rows.push(mailDetailRow(t("mail.r.ssl"), alert.validateSsl === false ? t("mail.v.off") : t("mail.v.on"), false));

  return [
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:0 0 14px 0;background:#FFFFFF;border:1px solid #E5E7EB;border-left:4px solid ${pal.solid};border-radius:10px;">`,
    `<tr><td colspan="2" style="padding:10px 12px;font-family:${MAIL_FONT};font-size:14px;font-weight:700;color:#111827;">${escapeHtml(alert.targetName)}</td></tr>`,
    rows.join(""),
    `</table>`
  ].join("");
}

function wrapMailDocument(preheader, lead, topHtml, detailsHtml, history) {
  return [
    `<!DOCTYPE html><html lang="${getLanguage()}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">`,
    `<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>Website Monitor</title></head>`,
    `<body style="margin:0;padding:0;background:#EEF2F6;">`,
    // Preheader: rândul gri din inbox. Primul lucru pe care îl vede omul, deci e alerta în sine.
    `<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${escapeHtml(preheader)}</div>`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF2F6;"><tr><td align="center" style="padding:24px 10px;">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;">`,
    // Antet: logo + nume, pe fundal închis — identitate clară chiar și în lista de 40 de e-mailuri.
    `<tr><td style="background:#0F172A;border-radius:16px 16px 0 0;padding:18px 22px;">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>`,
    `<td width="44" valign="middle" style="padding-right:12px;">${mailImg("logo", 40, "Website Monitor")}</td>`,
    `<td valign="middle" style="font-family:${MAIL_FONT};">`,
    `<div style="font-size:17px;font-weight:700;color:#F8FAFC;letter-spacing:.2px;">Website Monitor</div>`,
    `<div style="font-size:12px;color:#94A3B8;margin-top:2px;">${escapeHtml(formatTimestamp())}</div>`,
    `</td></tr></table></td></tr>`,
    `<tr><td style="background:#FFFFFF;padding:22px 22px 6px 22px;">`,
    `<div style="font-family:${MAIL_FONT};font-size:15px;line-height:1.55;color:#374151;margin:0 0 16px 0;">${escapeHtml(lead)}</div>`,
    topHtml,
    `</td></tr>`,
    `<tr><td style="background:#F9FAFB;padding:18px 22px 8px 22px;border-top:1px solid #E5E7EB;">`,
    `<div style="font-family:${MAIL_FONT};font-size:11px;font-weight:700;letter-spacing:1.2px;color:#6B7280;margin-bottom:12px;">${escapeHtml(t("mail.details"))}</div>`,
    detailsHtml,
    `</td></tr>`,
    // Ca la labnol: istoricul stă jos, unde omul caută atașamentele.
    history.card ? `<tr><td style="background:#F9FAFB;padding:0 22px;">${history.card}</td></tr>` : "",
    `<tr><td style="background:#F9FAFB;border-radius:0 0 16px 16px;padding:6px 22px 22px 22px;font-family:${MAIL_FONT};font-size:12px;line-height:1.6;color:#6B7280;">`,
    `${history.note ? `${escapeHtml(history.note)}<br>` : ""}${escapeHtml(t("mail.footer", { t: formatTimestamp() }))}`,
    `</td></tr></table></td></tr></table></body></html>`
  ].join("");
}

function buildAlertEmail(alerts, history) {
  const down = alerts.filter(a => a.status !== STATUS.OPERATIONAL);
  const up = alerts.filter(a => a.status === STATUS.OPERATIONAL);
  let subject;
  if (alerts.length === 1) {
    const a = alerts[0];
    const icon = CATEGORY_EMOJI[alertCategory(a)];
    subject = a.status === STATUS.OPERATIONAL
      ? `${icon} ${downtimeHuman(a) ? t("mail.subj.upAfter", { name: a.targetName, d: downtimeHuman(a) }) : headlineFor(a)}`
      : `${icon} ${headlineFor(a)}`;
  } else {
    const parts = [];
    if (down.length) parts.push(t("alert.nDown", { n: down.length }));
    if (up.length) parts.push(t("alert.nUp", { n: up.length }));
    subject = `${down.length ? "🔴" : "✅"} Website Monitor: ${parts.join(", ")}`;
  }

  // Picatele primele: cine deschide e-mailul trebuie să vadă întâi ce arde.
  const ordered = sortBySeverity(alerts);
  const preheader = ordered.map(a => `${headlineFor(a)}. ${plainReason(a)}`).join(" ");
  const images = ["logo"].concat(Array.from(new Set(ordered.map(alertCategory)))).concat(history.card ? ["sheet"] : []);
  const html = wrapMailDocument(
    preheader,
    mailLead(ordered),
    ordered.map(mailBanner).join(""),
    ordered.map(mailDetailTable).join(""),
    history
  );

  const text = [mailLead(ordered), ""].concat(ordered.map(a => {
    const lines = [headlineFor(a).toUpperCase(), plainReason(a)];
    lines.push(a.status === STATUS.OPERATIONAL ? t("alert.recoveredAt", { t: a.lastStateChange }) : `${sinceLabel(a)} ${a.lastStateChange}`);
    lines.push(`${t("mail.r.address")}: ${a.url || "-"}`);
    lines.push(`${t("mail.r.http")}: ${describeHttpCode(a.httpCode)} · ${msHuman(a.responseTime)}`);
    if (a.status !== STATUS.OPERATIONAL) {
      lines.push(`${t("mail.r.advice")}: ${getErrorInfo(a.errorType).advice}`);
      if (a.errorDetails) lines.push(`${t("mail.r.message")}: ${truncate(a.errorDetails, 300)}`);
    }
    return lines.join("\n");
  }).join("\n\n----\n\n")).join("\n") + mailTextFooter(history);

  return { subject: subject, html: html, text: text, images: images };
}

async function sendMail(settings, message, attachments) {
  // Cota consumer e de ~100 de destinatari pe zi. Verificăm înainte, ca să nu ardem o execuție pe o excepție.
  const quota = MailApp.getRemainingDailyQuota();
  if (quota < settings.recipients.length) {
    logMessage(`Daily email quota exhausted (${quota} left).`, "WARN");
    return false;
  }
  const payload = {
    to: settings.recipients.join(","),
    subject: message.subject,
    body: message.text,
    htmlBody: message.html,
    name: CONFIG.EMAIL.SENDER_NAME
  };
  // Logo și pictograme ca imagini încorporate (cid:), nu atașamente vizibile.
  if (message.images && message.images.length > 0) payload.inlineImages = getMailInlineImages(message.images);
  if (attachments && attachments.length > 0) payload.attachments = attachments;

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      (await MailApp.sendEmail(payload));
      return true;
    } catch (err) {
      logMessage(`Email not sent (attempt ${attempt}/2): ${err.toString()}`, "WARN");
      if (attempt === 1 && attachments && attachments.length > 0) {
        // Cel mai des pică din cauza atașamentului (prea mare). Mai bine alertă fără fișier decât nicio alertă.
        delete payload.attachments;
        payload.body += `\n\n${t("mail.att.failed")}`;
      } else if (attempt === 1) {
        (await Utilities.sleep(1000));
      }
    }
  }
  return false;
}

async function sendEmailAlerts(alerts, settings, freshStates = null) {
  const delivered = new Set();
  if (!settings.enabled || alerts.length === 0) return delivered;

  const history = prepareHistory(settings, PropertiesService.getScriptProperties().getProperties(), freshStates);

  const groups = CONFIG.ALERTING.BATCH_NOTIFICATIONS ? [alerts] : alerts.map(a => [a]);
  for (const group of groups) {
    const msg = buildAlertEmail(group, history);
    if ((await sendMail(settings, msg, history.blobs))) {
      group.forEach(a => delivered.add(a.targetName));
      logMessage(`Email sent to ${settings.recipients.length} recipient(s): ${msg.subject}`, "LOG");
    }
  }
  return delivered;
}

function mailTextFooter(history) {
  const parts = [""];
  if (history.sheet) parts.push(`${t("mail.sheet.open")}: ${history.sheet.url}`);
  if (history.note) parts.push(history.note);
  parts.push("Website Monitor");
  return parts.join("\n");
}

function buildTestEmail(history) {
  const now = formatTimestamp();
  // O bandă de 30 de zile inventată, ca testul să arate exact cum va arăta o alertă reală.
  const fakeDaily = {};
  for (let i = 0; i < 30; i++) {
    const k = dayKey(Date.now() - i * 86400000);
    fakeDaily[k] = i === 3 ? [180, 206] : (i === 11 ? [203, 206] : [206, 206]);
  }
  const u7 = { pct: 98.12, ok: 1416, total: 1443 };
  const samples = [
    { targetName: "example-down", status: STATUS.UNAVAILABLE, errorType: ERROR_TYPE.TIMEOUT, httpCode: 0, responseTime: 30000, lastStateChange: now, outageStartedAtMs: Date.now() - 14 * 60000, url: "https://example.com/", consecutiveFailures: 2, daily: fakeDaily, uptime7d: u7 },
    { targetName: "example-ssl", status: STATUS.UNAVAILABLE, errorType: ERROR_TYPE.CERT_INVALID, httpCode: 0, responseTime: 410, lastStateChange: now, outageStartedAtMs: Date.now() - 3 * 60000, url: "https://example.com/", consecutiveFailures: 2 },
    { targetName: "example-content", status: STATUS.UNAVAILABLE, errorType: ERROR_TYPE.CONTENT_MISMATCH, httpCode: 200, responseTime: 620, lastStateChange: now, outageStartedAtMs: Date.now() - 7 * 60000, url: "https://example.com/", consecutiveFailures: 2 },
    { targetName: "example-recovered", status: STATUS.OPERATIONAL, httpCode: 200, responseTime: 280, lastStateChange: now, downtimeMs: 750000, downtimeFormatted: "12m 30s", url: "https://example.com/", daily: fakeDaily, uptime7d: u7 }
  ];
  const pal = MAIL_PALETTE.info;
  const top = [
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:0 0 18px 0;background:${pal.soft};border:1px solid ${pal.solid};border-radius:14px;">`,
    `<tr><td style="padding:16px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>`,
    `<td width="48" valign="top" style="padding-right:12px;">${mailImg("info", 44, "Info")}</td>`,
    `<td style="font-family:${MAIL_FONT};">`,
    `<div style="font-size:20px;font-weight:700;color:#111827;">${escapeHtml(t("mail.test.title"))}</div>`,
    `<div style="font-size:14px;line-height:1.5;color:${pal.ink};margin-top:4px;">${escapeHtml(t("mail.test.body"))}</div>`,
    `</td></tr></table></td></tr></table>`
  ].join("") + samples.map(mailBanner).join("");
  return {
    subject: `🔵 ${t("mail.test.subject")}`,
    html: wrapMailDocument(t("mail.test.pre"), t("mail.test.lead"), top, samples.map(mailDetailTable).join(""), history),
    text: `${t("mail.test.title")}\n${mailTextFooter(history)}`,
    images: ["logo", "info", "down", "ssl", "content", "up"].concat(history.card ? ["sheet"] : [])
  };
}

// ===== 62_EmailAssets.gs =====
// -----------------------------------------------------------------------------
// Imagini încorporate în e-mail (PNG, 96×96, afișate la 48 px pentru ecrane retina)
// -----------------------------------------------------------------------------
// De ce PNG și nu SVG: Gmail (web și aplicațiile Android/iOS cu cont Google) nu afișează SVG,
// nici inline, nici ca <img>. Un e-mail de alertă care arată goluri pe telefon e un e-mail ratat.
// PNG-urile pleacă drept „inline images” (cid:), deci apar în corpul mesajului, nu ca atașamente.
// Generate cu assets/draw.py (cairo), regenerabile oricând.
const MAIL_IMAGES_B64 = Object.freeze({
  logo: "iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAAABmJLR0QA/wD/AP+gvaeTAAAOpklEQVR4nO2da3BUx5XH/6d7ZiQNkpBGCMkgQEjYFi/ZWDIOGzsgy4Y4sYPtBHtJdovyujbZTbYSV6VcqdTWZl15fHCSSiWpFHbVbrbWCU68wc6GVJIFbDDB3rWNDcbCDtigBwIBA3qh94zu7bMfrmY0o9vzvtIIMb9PUt9+6Z7u06dPn74CcuS4nqF0Ci1fd/cyl8J9iqmGwJVgVDCxcL57sxvBNMgCHQAdgwjuO/Pua1dSrSNpAVRt2FCQN1zwFQJ9AeBbU+7t3Mdkpr0C/P3TJw4eTrZQEgJ4Sqyof+0xgJ8CUBVuzTAwHhyFMg0oHk+/29cwBAmXxwNP3jwQRSgAxi4m19dbW/ZfTlxHHFav3lQYkHIXwFsBgBVjZKgHY8P9CAZGAbAjf8i1DhEhz1uMecXl8OR5Q8l9DPp8a8uBvXHLxnpQu2bzEhLGHwGsBYDRoT4M9l2CaV6foz1ZvIWlKCpdBCElAIyD8PiZ9w7+MlZ+qUtcvXpToZJ8AEA9s8JA73kM9vvBrKaz73OC8eAYRof7kFdQCCndEsCDvsrqc73+jnd1+TWWy1MiIOUunnj5vf4OjAz2zUDX5w7KNNBzsRXBsSEAIDDtvLG+6Q5dXpsAJhbcrQAw0NsVqiRHioQGrxEcA4A8Br1YV9dcNjVflAqq2rChwDXueglA8ehQHwb7/TPZ5zkIIzA2BG9hKYhEMQsU9F5u/5/IHFEzIG+44CsAqlgxBvsuzXh35yLmeCA8kJnwpdrVm1ZEPo8SgLXJAkaGenLWjoOMDPbCMIIA4CEpvhH5LCyAuls3VYd2uGPD/Vno5tyFWWH4anfo14cbGhrcoV/CAjCUuA8TO1xrk5XDScZG+gFmAPD1B+ffE0oPC4CJqwHAGM/tcKcDZRoIBkcAAERYH0oPC4CAxQBgGjndP12Y40HrB6alobSIRZgWAoBSRha6dn0wadhw2Kk5KQDFbgBgzqmf6WLy3bInlHbdHaLMNnICyDI5AWSZnACyTE4AWSYngCyTE0CWyQkgy+QEkGVyAsgyOQFkmYwFQGVFoNoKwKWNcHEEWloGWmo7z46ZPm1UzActLwcorZBaLa5MCovtGyAfagCIwJcHYHx3D3DRwdM0j4TrG/eD6i3vLbd0wnj6DwBgSze//0dwYJo8uUSQ/3QPxCfqrPbar8D47u+AgbGMq057BlD1AsiHG8OjgRYWQ/7tnRl3KBKxeW34JQMA1S+FuHctxL2a9Mc2Otp2JPLhxvDLBwBaXg758Pq4ZZIlfRW0qNRe2ZrFjk5PWrPEnraoRKt2RPMq0IYbHWs73N7NlRDb7C+bljmj+tIXgE7VFHhAi0oy61EEVLvQlsaXrsYUsutLTaDyIsfax7w8yCe2AFLzmoQzAy1tAfC5XnDQtKVTbUWmfbLqKSsClXht6XwmTrDYvDzIr9/nmEEg/34TaEGxI3XFIv0ZYJhAZ7ctmWrKM+zSRD0r7KMfzOB2e5tR5WortCojVcQ9ayA+flPG9SRsJ5PC3GofjU7NANRo1M/5XmAsmLCofKgBtNa+fiQLVfkgHrsr7fKpkJkA2jRXomrK9TozRYRO/7cmvHBiQQTXVzcDGhWWELeEfGILyJORhZ40mQlAo4/J4wJV2S0kwLLrxfYNkN/bBvnle0C+wph103KNANqSFAAAlHgh/7E5ZatM7rgTtGxBSmUyITMBdPWBg/bND2nUBwDIxzZaNvVNlRBNKyH/Zat2ttDCYqA4315Ba2qXEMVt1RCfqk8+//oaiC3J53eCzHSFqQCNGtKZj8j3QGysi85X5QOtqbLn1ZU3FfhsbAFwz6A2XX7h45b7IAHkK4T8h7tTqtsJMlbWOrWgW4jpliWA224eisZqe1qMBTieq4FbzkMd+MD+wC3hemILKM+tKzbRoID82hagqMBe7/FOqFdPxi6bIZkLQLMw0rIFNltc3L5cW54aa2x6mm60C5BPJ74sYv7Hn8GdPfYHi0oh/u4TMcvJzzaCVi2yP7g6CnPnK9MaKjstMwBuCVrii2hFQKyLIYAFRdGuBSJQtUZl6CyuqQRNmD/ep50p4u5VEHfdbG9/5Q0Qn73dXhczzJ2vgPuGE7ebAZkLoKsPGLXb5pFqiOoq9YtqqBORs+OGEmBeni2PakvuuhSf64Ha9b/aZ/KLTVb9IeblQX51s9YQUL9/F+pYR1JtZkLmBjuzdj9AtZOjWDToR384b+Pkc539D8PUq5YYqL0tUEfa7A/y3XB9bXNYPbq+2KR1NXDbZZgvvJl0e5ngyIlYoh2xaEwggJqFoLLC8M+2+s92A+N2v1M8zJ0HwN1264VqKyAeXW+5uv9K4z0dG4fxk32Wq2UGcEYAuhmwxAd4JLCoROu6js5MoHWWNaT1gCaj/6cyPAbzZy8Dyn65XG5tgNihdzWY/3YIuDBzV7QcEYDSzAC4JGhZOURjTVJ1UONySxAam103w5KBP+iC+dt3NI0RyGM3idWhk1CHT6XVVro4cyjvHwCG7cdzVLNQr/81dxBoTZWlfvLt9nrSPiAN6sW3wScvJs54sR/mz/+cdjvp4owAYi3EtywF3VxpS1cH/2LPm+eyzpenVh0wwOd60++bqWD+dJ92gIQxTBg/3geMzfz1LMfCUnRqSDRW6028l94GX9EskOvt6orPdlsujwzg7kEYOw/GfG7+6o3UHH0O4pgA+IzmD9B4IvlsN/jKIPhtjZmo81zGOwFLpX9HWqFeft+Wro53Qv3huCNtpINzgVlJeirVUWtzo95pTyo/t6dhAcXA/M/D4PfPT9Z9tgfmT/dr16SZwrFTB+4eAAZGgWK7Qysq38TI55MXgJEA4LXveqPyZ7AA2wiaML79O9CKCsAjwacuZqzeMsXR0ESV4GVx3/DkCzVM8PHO+BWOjVuuDidhBp++BP6gK+svH04LINFo5aPtUdM9kRritivajdRcwtng3AQOM57ywtWxjrhb/nQ3YNcSzs6AOD57DhjgE+ejE4cD4I9if5coW6bhTOKsAPpHwL16/zm3dGrPj+OpoURrylzA8fsBsdYBPqp/0Vq3MWBZSJeuOtm1WYnzFzR06wAz+GiMww3/VSvgamqRtitZtc8joWnsh+MCUKfsji/+8BK4fyR2Gc0sUKcuxG7kykByaQ6hc5uw35n2nFdBH3RF6XUOGjB//X9xy6g/HY/6g9g/ALW3JWZ+c/8JW35z/4mM+x4LfuN0tEU2MAa156gjdYedLyvWNr0Kok2D/X4MZfq5SiEgbl0KlHrB753TnkzZyPeET87UO+2JY0Cn5BfNKyE+vQ7mz/aD/xJn9qSLW4JuqwZ5PZY7ZSD1z7oVllSgqKQCYD505sSrTXDSFRGFUqkfaI8FoV7/ML38JV6I7RtAeW7IxzfBePIF5zdw4yb4rVbHI1Rm3S1J8hUmFckWiXywIRx4RUvLIJpWTlPvnGdWCYDKiuD6wXa4nn4U4qYbkixTCLp3LTDhawIA8dcf056szUZmjwDkRHhgcT5ABPFocpcsxEMNII8E9w3D+NffgoMGqMQLsdV+ujYbmTUCEI/cAVo5OeqpXn+cGQktKIZoXg0AUP/9DnCxH+r31lfixWfWxQ1/ny3MCgHQqsWQD94GAFB7joXvHcht2i++hxGfux1wSXDvMHjinFntOQruGwZ5XBDbPzYDvc+M7AuguMC6iSgEuNUP84U3oXYfAUKH+is1QbOwbq2LjVasp9p9ZDIedGwc6jdvAQDExrqYdxVmC9kVAJF1U6Z0HjASgPmjvYBhQh3rmJwFusBZAPKR9dbo7x6AOhQdPq4OngSf7bHq3+Hs5XGnSW8f4M0DVc7PuHFaXwPRYEXEGc8eBF+e3N2q3W9BfvMz4dAW/nDSbU2LSyHutG4wqt8csZ8pKAVz1+tw/fNW0KrFEM2rHT1b1sGXrloOxBRJXQBCwPWjz4djOZ1Avfw++I0z0WnHzkKc8YNWVEA+cgeM7+yZ7MK29YAQwIV+qMP6zRsf7wQf7wTdujTmzRcn4Z4hGF9+LuUNYOoqiBkYSl3SMatr9UM995r2mdpt6fJIi4iWlUFMBNWaLx6Je65rPvdaWqMyLYYCaXlvU58BzDCe/HXCaIakiROxppsFYtsd1tdZzvdCvf5R/K6e78X44z8H4l1PcoqRjAVAQUz8U7KEMMcP9XMQtfsI5DcfsL6I8ulbICai58z/ejO5P9gwZyzUPBHhdysoHAMZqYK6AEDKmbmgnCxRFtGOu6zR39ENfivGSdosRoiJmcgUPjSZFAChEwCkO/ZVomwR2heEQhdVsqN/liFdE4Ob2C4AxXwEADyeAohZPAu41R8Ob7y2ILg9VtQgKw5P37AACtSCVwD0gQj53sxtfKcxnz0AdfgUzGcOXJOj350fHtgMdof/l1jUiruivunfAXrcNIK40vVR7n9HOsh832J4i8sA4OiZloONofSofYASrqcBjEuXB94in66eHGkgXR4UhN4n8/ORz6IE0Hb85dPEeBYAikoqIN0O2frXOUWllSETtNMY5Gcin9l2wuRR3wZwnoSEr3xZ9H+KzpEy3kIfCuZZl8MZ9K2OjkNRGyjb2/3o6KFuAn8OQMDlyYevojonhDTJyy9Ccdniid/opdaWA7+Ymkf7dbtef0eXr6LmIoAHpMtDed4ijI0M5BblFPAW+lBSvsQavIT3vHA94Pe32mJtYn5esNff/q6vcnkbgPuldEtvoQ+sDIwHZ8YFca0ipQfzFyxGYclCS+8T3gOr+0+2HNB+ayGh46e2vvmTBH4egA8AgoFhDF/tRmB0IPc/x8IQ3PkF8HpLUVDki/Cn0UteyB0tLftjfnIlqQ+q1dZvXkgwfgjgb0JlmBWCgWGY4wGYpprzN1lsCAEp3ZAuF9x270Eng741ofPjjtKUvmh3U33zXQr8JIBPxVNf1ykM4BiYnzcG+Zmp1k4s0vr+bl1dc5npVluY6DYGlgM8vZ+XnYUQkwLBD8IFArUrU/6p9f3957Ldrxw5ri3+HwMSYtXXmOMNAAAAAElFTkSuQmCC",
  down: "iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAAABmJLR0QA/wD/AP+gvaeTAAAKj0lEQVR4nO2dbWxT1xnH/8+xQ1JIQkbHEFnbQWL7hlmElZdqbEwQyoe2MIQ6uhWBSIBJq9R+qsLavUjrpk5dl66aOk3tPoDCy7qyaVth68tWRojabhKjaCk12Dd2QEsJooNBExpiYp9nH2JneXGS+3aur2N+UpTYvvc8T56/77nnnvOccwgeJVFTMxt+f0gSaQTUEXOIgTsBzMr8fCrzGwA+AXA18/sTArqZSGcgKphjSKX02q6uj/P8L+WE8u1Alkg4XF42OPhFCawjYB2AuwEIB010ATjKREdnzJhx9HOnT191sGzL5FWAcwsWVKVnzPg6gG0AvgTA55LpNAHvMnDQd/Pm7xaeP3/NJbvjcF0ABkRXMHg/E20HsBFAmds+jGEAwBEC9tXo+psESDeNuyYAAyIeCKwnn+8pMC91y65JIgB+2l1d/XLD8eMpNwwqF6BtzRr/HT09TQQ8CaBWtT2HiDPRTz6cP3+faiGUCpDQtOXM/CKA5SrtqIKBDiJ6NBCLvavKhhIBusPhOclU6gdgfszhlkw+YAAHkU43BxKJj5wu3HEB4qHQJgb2EDDH6bLzzBUm2hWMxQ47WahjAmTq+qcJ+Ha+m7cKYRD9Iun37w5HIjedKNCRQEU1baGf+RCAFU6U53UYOOEX4hsLo9HzdsuyLUDmRvs6gLl2yyokGPgvpNwQjMf/YaccWzfIuKatZeZjxRZ8DH1z5wgh3opr2n12yrEsQCIYfBBD3/wKOw4UMgzMAvPhRDC4xWoZlqqgRDC4hYkOToMmplNIAFsDuv6K2RNNC5AIhe5l4DUApWbPneYMshBfDUajfzFzkikBEqHQCgaOASg37V4xQNTP6fQ6MzdmwwJkmponAHzasoPFwX98QtxjtIlqqA4/uWxZiR/49a3gG2JuWsrfRsLhGUYONiRAVW9vC5hX2nateFhRNjj4jJEDp6yCEsHgBiY6Mo27F1TBAB4M6Pqrkx00aVA7A4G5ECI6DTvW3OJKGqjTdP3yRAdMXgX5fM/eCr4tbvcBk1ZFE14BcU37MpjfvlX12EaylKsmaprmvALa1qzxM/MvbwXfEQQJ8au2NWv8OT/M9eadPT07CFii3LXiYfFdFy9uz/XBOAEY8IF5tytuFRHM/N1cV8G4N7o07WEwB1U7VFpfj9uWDmWn3Dh1Csn331dtMt/2a++6cOEhAL8Z+eYoARighJRPgtRV/aK8HPOefx4zV68e9X5/ezsuNTdD9vYqsw0AorIS8557Lrf9xx+HvH5dmW0m+j4Dh0Ymf42KdCIYXM9Ef1bmAYD5L72EmQ0NOT9LRiLoaWpSJoKorER1aytKw+Gcn/e3teHiI48osT2CBwK6/sawT6M+ImpUablsyZIJgw8ApeEwqltbISorHbc9VfABYGZDA8qWKG97jLoZDwuQqKmZzcAGlZbLlk6dkahCBCPBz2LER5tsOrdgQdWwb9k/2Od7GMBtqq0bwUkRzATfJcpSpaVfy774fxVEtFW15YFTpwwf64QIVoJvxkerkJTbsn8LZGejDOXnK2WgowP9bW2Gj7cjgpXg97e1YaCjw7Qt0xCt6gwEKpEVQJaUrHZrcsSl3buRjEQMH29FBCvBT0YiuLTbtedPvyD6CoarICknbpo4jOzrQ09Tk6kHn9JwGNX798NXVTXlsaKyEtV795oL/pkzuLhzJ2Rfn+Fz7MJEDcgKQERrXbMMQPb2omfXLnMiLFqE+a2tk4owHPzFiw2XmzxzBhd37ED6muuzlNYCACVqamaz3381Hz2forIS1Xv2oLS+3vA5ybNncbGpaVzACiz4ACBTRFWC/H4tX93OTl0JBRh8ABB+opBIA1q+PIADIhRo8AEAlE5rFNe0p8H8vbx6YqPlgsxN2sw5KvubzMDAjwRJmdcrIIvs7bXUOrLU2vFA8DFU72uChfhsvh3JYqU6MopXqp0x3CHA7HzXow1UiODR4ANAhfBioq2TIng4+CCgQrBHJ1g4IYKXg4+hm3CFIA9eAVmGRTDRd5QlGYmgp7HRs8HPUFEYM1ykhfUzhAAJ7/97ggF1o9A2sfKQlcVI35EH6BMEuNcFaAI7wc/idREI6BPw4BXgRPCzeFkEBvoEiLzxWJjByeBn8bAIfYKkvJBvL7KoCH4Wj4rwoWAhYvn2AiM748z0akYi5oY3Fy3C/L17leQdWYGBmGDmvAtgZxhR5fCmagRzTPiAvApgtz9f1fCmG7DPFxNpKaOZCWWu49RgSoGKIFPMugjG470ATrtt3emRrAIUoaMuFusTGJo8cMxNy6qGEQtKBKK/YTgvSAjj6Wo2ERUVllo7RjvWrHTgDbeOKtzrGCbmNmQFEIOD7QDSbhie19KifAx3eHjTZAbevJYWw8fbJCWlfAdZAWq7uj4mQNnamFmmmh8wFjsD6FZEcGl+AAC8nbn3jkhPH1qMQylmcu+dyF6wIoIL8wNAQ4tdASMFoFTqEIAbyq0bwMnUESsiKGZAJJN/yL4YFiCzwcGflFo2kHuvIm/HjAguzA94deRy+aOGjAjYp9LyVPMDVCZNGRHBpfkB+0e+GCVAja6/AeYPVFq/1NyM/vb2ce/3t7crz1jLijCR/UvNzcpsZzhTq+uj1pQbl5Sb0LStzHxw7PtOU4QTtQFgy9iVFccJwIAvEQyeBZHy2fJFRrxW1+tozPPWuLQBAtIsxLOuulYMMP94bPAx0bwABnxdodBJBr7ginPTHaJTtbHYPbkEyJk4Q0O7DH0LLm9oM02RnE4/liv4mGzJshpdP8HMrUpdKw72TLaQ66SpY5LoCQBXlLhVHFweFOI7kx0wqQCarl8m5sZ8jZgVOMxE31wUjU76BZ4yebK2s/M1An7uqGvFANHPjOw3Yyh79WpFxRMgsrVTRDHBwImk329o3p3h6ann6uoWpKU8UYy7ZZjkI0qlVtR2df3byMGG87cXRqPniegBeDSZ1yP0sZT3Gw0+zO6AURuLnQTRJgBJS+5Nb26ylJuD8bip/mzTMxgCsdgxAE23HtJGIQFsD8bjfzV7oqUpJAFdf4WYH8psBVvs3MzsH3PIysm21oiIa9paMP8RgDeyXd3nOgux2ey+MSOxvUhHvK5uGaR8HcBn7JZVYFyCEOsD0eh7dgqxPYstEI2+h3R6OYC/2y2rgPhnimil3eDDqX3AAolEd3d19WoGfjjNb84MoheSJSWr6mKxc04U6Pg6QZ2atpGY9wK43emy88xllnJnMB53NHPE8Ym0wVjsSElpaRBEL0yTq4EBHGApP+908KF6pazMDfrFQt3mloB/sRCPBqJRZfc35UuVMeDr0rRGHlqVvVAG+nUwP1Pb2XlgopEsp3BtrTgGRDwQWE8+31NgVp+AaQXmD0DU0l1d/XLD8eMpN0y6vlgfA5QIhe4D0AhgowfWq74B4DCA/bW6/ia5PPiU1016EjU1s2VJyWaSchuIVuXa0UMRKTC/Q0IcwODg7zN5sXnBM7skddTXzyofGFgpgXUErANwt8OttC4AR5noqD+ZfGtkgmw+8YwAY4lqWkUJoEHKEAN1INIA3JFZ4aucgarsWkcMXCfgWmbdi+sAusGsExBlny+WYtbrYjFPjmP8D83c4DuLlfSGAAAAAElFTkSuQmCC",
  ssl: "iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAAABmJLR0QA/wD/AP+gvaeTAAALQUlEQVR4nO2de3BU1R3HP79z924SkgiYDWgrtRYlWrWI2fBocXzRKT7HdxUdwOqMf+g/tqX10U7taFtfnTrYju10dEBRUcd3fVQRhhHkkQS1Ykt4WlEr2YUIBJLs3Xt//YME89qwm727d8PmM5OZfdz7O9+c355zfvfc3z1HKFC0YfRIxzMT1LJqQE80ygSFcUB5599okPLOo/cBLcA+YJ/Adk/YCLJBXLfJNt5GibbsDvp/6g8JWkAX+nF1RXK/meqJN0NgBjAJMD4WsRWVJSq6JBxOLJHv7W7x0fagCdQB+v6oUY4XugqV64DvA1aeinZRVmJ0kW2Sz8mkr77KU7l9yLsDVDFuY+Q8D5kNXAyU5ltDL9qBV4yy0IrG3hTBy2fheXOAKqZjXeQCo3IXcHq+ys0M/Rg199utzU/J2STzUWLOHaDLCDmVkbkgtwHjc12eT2xGuddujS3MtSNy6oDEukgUVx5BiOaynBzyoajcbNc1r8xVATlxgL53xJFOuOQ3wC0+RzJBoIguskPWz2Xijma/jfvugI6GMZcIPAp6pN+2A2anqrmhpG7Hy34a9c0BuoxQorL6HoFfBB3e5hAFHrbLYvPkZBJ+GPSlotrWjD3OCnnPoNT5Ya/wkbWuZX5cNunLT7K2lK2BxLpIFE9eB6qztTW0kF1iuNA+vXlVNlayGiCdxqpz8GRp8VU+gB6pnr7tNFbPzMbKoB3Q0TjmMlXzOlCZjYAhTrmqvNxRH7lmsAYG1QV11EeuEZFFh0GI6Reeql5bUhdfnOmJGTvAWTf2XPW814CSTM89zHFE5CK7tvmfmZyUkQMSa6vqMGYpUJGxvOJgvxiZkcnAnLYD2taMPc6yvLVAZNDyioOYa1mT0w1R0+rDtQHbMt6Tw5WfFtWW5z6rHxNO5+C0HOBQ/QDCtKylFQtKndM25g/pHHrILijZGLnQU3nlMJ5eyBWqyGUl0eaXBjpowErVdUdVO5634TCcWMsXO23sEyX6RTzVAQN2QY7r3jdc+VlR5eAM2BWlbAFO/ZgfqOi7w11P1nhiZHqq0LTfFqDLCKnoX4Yr3xeMevo3XUao3y/7+9A5InI9MDHn0oqHU52K6tn9fdHHAfosFirz8iKrmBDu6K8V9HFAYnzkauCEvAkrHsYnKiJX9v6whwNUEVG5La+yiggR8yvVnnXeY5BNNkQu8JB/5F1ZBuxvUzZvc9kZV1r2KACjjxAiEWH8cRYjygo7bjDK+aG62Btd73v0SYrMCUTVIXAcZclyh5WrHT5YnySZIlXKtoWJp1hMn2oz48wwoX7jjmDxDLOBgw44+HPRhtEjHUL/A8oCU9cLVVix2uHRRe18uSOzlM1IlTDrilJmnhvGFNZto3bbco7uSgg+6IBEfeQmRP4aqLRutLUr989vY9VaJys7dZNC3HbrCMpHFFDXpNwYros9So9BWOTaIDV1pznmcevt+7KufID695P87M59xOLqizZfEK77+uXX3c/OPObnp2R/u/LTO/bxyaeur3bHHWN46PcVhdISknbSrZKpu/YYgA61ziyEylcP7vvTft8rH2D7Zx4PPtyGFkZDCLkhcwZdUZBBzg5aEcCyFQnWNB46G7yyQjjt1BDVkQO/5uaY8uH6JHtbB67dVfUOy1c6nDXd9k3zYPEwZwOvHQjUhHOCFuQ4ysLFHQMeM2qkMHdWKTPOChPq1V6TLry1NMHjT3fw1Z7UEdOCp9uZPtUugBBVzwEw2jB6JHBq0HKWLHfY0Zy64r49zuLP91cy89y+lQ8QsuD8H4aZf1853xqXOu78cofHO8t9yavNlom6IlJpHDU1hTDtvHJ16ohn1Ejh7jvLiVQdWuaYasM9d5QzsjK1E1auyT668gHjlDHBgFUTtJJ9+5UP1qfu++fOKj3Y36fDmGrD7GtSJyW8/5HL/vbgR2NVaowaDdwBW7Z5KacXKiuEGWelleHRgx+dW0JFef9Ocxxly1b/I63MMTXGKIE7YFdL6r5/4imhfvv8QxGy4LRTU4+0u1qCbwGiWmNU+WbQQuK7Ujvg6LGDn8gZOyZ1txXfGbwDEI6RRENkPcjJQWlYVe/w9wUdfLEjv13CN44y3DS3jCnRQOPRf0miIfIJyLFBlP7Yonaefakz9td+YrH+PsuUQ9i9+vIS5l4T2MP62wyYQB6wWFXvfF35dFZI917Bj8pPw+7i5zvSuvrOEZUmqFTzF1/t52JIUrzOlkPYfeHVdh8Ly4gBrlZyzKaCCAMPsGlzXtfn6IEBWoMouK0ALoS6CPCibK8Bb29QpQ/D3sBawDBwwAEqe4JWUcTsDYnweeH0xulx7DiLubNKOKnmwBzFf5pcFjzVwX+3F87AnhbKZyFPaJIh5IGa4y0euLucsP11PDmtzlB7Woh5v95H0+ah4wQVaTLiSVPQQjJhzqzSHpXfRdgW5swKevm5TPGaDLhDygEnTUg9NTrQd4WICE3GdnVDr4v1YfKDZ7ex0cjUXXuAj4JWky4fb0jdxw/0XQHyoUyP7z0wFaEsDVpNuix8up2ORN8G25FQFj4d2JxOxij6Dl2piR66LGhB6bJpi8st81pZudqhZbfSsltZudrhlnmtbNoydFqApbKMrsSsEnGXO4TcQsiOS4ftn3vc/eD+oGVkQ9Jy3RV0tQCJtuxGydnamMP04d3OsbdbdrTRJ4NUVFQoi7peHnSAre4zQFtgooqHdjvkvND15qADOjc4eDUwWcWC8FL35fJ73BEzysJARBURxuPxHu+7v7GisTeA9fkQUlYaeDrqQfL3ZKX824rGeqwp1/OZVUFV9N58SDlhfOE8OTfh+PxoUfXu7r1BRJ+Sw1vii4FNuRZz+UWFM3N56YV50bI5vC3+XO8P+zhArsJFuS/XaqZEQ1x9efArX866vIQptXnIjhN+J1fR51K9385Pn8VyvlPdAJyWa11rGpO88Go7Gzd7ecuUKCsVak4wXHphaX4qH9bZW2OT03YAQKK+ajJiVg2vjps1mS/YBBCu27kWYUFOpRUF8uhAC7kO+Ou21f4lsDMnuoqDuO3atw90wIAOkOgXcYPOGb5jNihU1dwoUz4f8Ad8yP49FI2/hshDvkorAhT9Yzr7zaR1CagN2I5WLx9ePTddZK1d1nxGOvvMpBXhSBTHDVmzgJgv+g5vml2cK9Pd5CftELNs0pefYPR8YDiZNzV7Qc8ri7Z8mu4JGcX44dPjDSLeJcDAawoUJZIQ5IpwNL4uk7Myvsiya3cuVdW5kN9dRwscT0Vn29HmtzI9cVBXuSV18cUqcmXnVrBFjiRU9dqS2tgzgzo7m6KdxqpzVM2LwBHZ2BnCtIrIFZnuG9Od7Ddya4zUovI6MCZbW0OMHYheEK6NN2ZjJOuJtnBtvDHpuVGE97K1NWQQ6l3XTMu28vFrpnPE5F3b7T2xM1Xlt4f54KzAfLs0Nr1syo5tfhj0/WZoe33kYiPyGFDlt+2AiXuiPymtjfuaOeL7XH9pXfwVO5w4AZh/mLQGRfQJ21jf9bvyyfmW5o2RWpBHhvA2tx+IJzfbk5tzNr7l9G5XuDbeaG+JTUO5IR83+n1kI8L19tZYNJeVTz7XilPFdKyLXGBU7gJOz1e5GbIelQfs1uan5GzysoJH3rOjVBG3oXqmB3MQLi6AxcLbEF42Ho9b0dibIvm9+RRoepo2jB7paOiKzrWUp/deTj+HJIEVKE/Ykny+My82EAomP1A/HFueTDDNE2+GwAxgks9j1FZUlqjokrDlvN09QTZICsYBvdEVkUpnBDXqMQHMiYLWIByDUnFgjSMZ1W2to1bQr4BWhFY8tqvIRvA2iNBkt7FRpscL8j7G/wHx9tvahu3F/AAAAABJRU5ErkJggg==",
  content: "iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAAABmJLR0QA/wD/AP+gvaeTAAAKxElEQVR4nO2de3BU1R3Hv79zFxJ2s0kIRKY1/mFTEgdLVR4Ckmx2YyygljIWKBbru48R7fCHQfuYaTqtU9u0Mw60aEd0VPCZKQUcXhKzmwdYUBC0WhLEWgHlEULC3WziZu/99Y9kY0I2697sPXt3s/n8s9lz7j2/b85v7z3nnvM75xKSlD0VE3PG8RdFQqNiFnQVMYoYuIIIDjAcACYCcPQd3gngAgidzOgk4AQTWkjno7rCzT2U0XJT7YUOi/+liJDVAsJ43flZNgTm6gIVxKIC4OsACBNNfMxArSDUIqjUljZ1XDCx7BFjqQO87txcG2nLwXwHE24AoCTItAZgL4g2abpS4/G1tyfI7hAS7gCugmisz15E0O9kYDGAzERruIRuArbp0J93lQV2URX0RBpPmAO4CqKpwXkLM1cBmJEouwb5gMB/CnHnSx4fQokwKN0BXjdsCpx3g/hRAIWy7ZnER8z0uA71edmOkOqAJrd9lkbKkwSeJdOORI4AtMrlVffKMiDFAfsWZOf1BPXfEPCgyT0ZK2CANinj+OH5b/jPml246Q5ocDuXgPgZAHlml20x5wG6z+VVt5pZqGkO8LphE8Lxe2JaY3X3ViLMwLrJk/2VV9cgaEaBplRUvSvnShL6qyCebUZ5yQ8f0HjcDzy+9k/iLSluBzS57bN0EjsA5MdbVorRpgu61f2m+lY8hcTVQNaXZ5XrJOrSsPIBIE/o+p5Gt2NhPIWM2AH1nqzbiLEDgDMeAakNOZhoa2O54/YRlzCSkxrLHbcz06ZR0MU0Cx2MlS6f/xWjJxp2QIPHcSNA2wFkGD13lNMD8Hdd3s7dRk4y5ADfjfbZQhd1ALIMy0sPArqgCiMNc8wOqHflXEmKdgDA5BHLSw/OaWy7PtYuakz38HdmYhwJ7cWxyo+JfAXaax8sw/hYDo7JAV05WdUgzItbWrpAPPt8q/MPMR36VQc0up23MvG2UTy8IAsG020un7ol2kFRK7WhNCsfNhyVObCm2J0oWLEak+YuRGbBN6Fk2mWZAgBo3QF0nTiGtv278dnmp9DTfk6mufMa01Uen9o63AHRHeBxPAvQPVKkAcid4UbRmvXIuOwKWSaiogVUtFQ/gNb6qD/S+CBscNX5fzx89jA0eJzzAW6UdevJneHG9OptAFl8Z2PG+5WL0X7IJ8uCrgsqGa5rGrER9rphA/hvsipfsTtRtGa99ZUPAEQoeuQp2LJyZFkQgvnvvXUaITNSoiKc9wC4RpaighWrLbvtRCIj/3JcvvRBeQYY023kvDNS1hAHvLYMCsCV8tQAk+Ytkln8iJh0w81Sy2fwLyNdBUMSppxzrABhqkwxmV//RsT0w6s8UP/zjkzTcE6bjWv/WhezJhMptAnHMqDz5YGJg64ABkgQPSpbiTLBETFdduUDgPrh2xHTFbv84S1m+jVXDa7zQV8aPdk3M/At6UrSl2l7G+wLBiZc0gbodyVYUNqhQwxqjPsdsKdiYg6AWy1RlU4wlnjdubnhr/2N8PhQzwoQJlgmzCATCgqRN6f3am7bvxtdJ49bLSlWMgW07wN4BgMdIICVbKmu2Pna4vtR+FA1SOmVf+XPHsPxdZX4fNsGq6XFBBHfEXaAQN/tpy8+P+mZUFA4qPIBgBQbCh+qxoSCVIn9Rcm/FuVlI+yA8VqoLIGLI+Iib87CQZUfhhQb8ubEFSGSSGzB7lApwg4gZo/VimIl2piNxPEc0yHqrfPeXhCh3GpB6QaDywFA9HU/p1stKO1gXNM0f7JTZOha8dh0oyUIHh8oEgSt2Gol6YoOKhY6aMwBFkGgYkHAmAOso1hAx+VWq0hjCgQI2VarSGOcAqCxQFvLYKcAOI0XWFgNOcVYqLmlOMdWuFiMAOC3WkQaowqAVKtVpC+sCoDHrgDLIFWAcdFqGUYI+Yff+i1aXpKiCgicslqFEdr27wJrQ7fwYS2Etv27LNEUBycFA81WqzBC18njOL6ucpATWAvh+LrKVIqMCNNsE+BmTrHpgM+3bUD7IW+qhqX0w+BmG0NpRmL3qTOFrpPHcerkeqtlxIUAN9vGZ9iOBruDnGqzYrnXupA7szeW4MLBOnQcbrRaklF0CtpbbHN3tl1s8GS9D+DbViuKCSIUrXkSUxas7E+6YuXDOLNzI1qqH7BUmiEIR0r2tqq9QxGMoQHzSUre3AWDKj/MlEU/6m8TUgKd3kQ4LIWJvFbriZXca13D5uVcN3xessGkeRF2QFCx1fdt5ztGYghlZGY2IeyAvp3Fpe2NaSbt79YPn3do+LxkghiNc3e2XcTA9QEEetFSVTHStv8NnN7xwpD009ufw4UDb1iiyTBEm8J/9ke5diu2VzO0nieAJF8jwIxjf16Fs3te7u2GMqP9oBcd76XEBQwA3SFWNoe/9DvgptoLHY2erNcZWG6ZNAN0HGlCx5Emq2UYh7DF4/1yu/xBM2I69OcToUHr6oyY7pwmf9vR7KvnREzXAokZlRfQB90/Bz39MkBNnqz3ZK+UnPH0PjgKkyse2H/sCN79aYlsMx+WlvmnD3xHwaArgADWmR+XreL8WztlmzDM+X3b5Rth/O7SF0QMmZQ/k9/5CgjHZOr4bPNT0ALJMxPa/fn/cKpmnWwzH53O99dcmjjEActroLFOf5SppKf9XO+4DSfBskDWcaz6AfltANNjy2uGPuxGDEs5k68+x8BhmXpa67fgyOoF6Dr1sUwzUfnizKd4v/J7aD/cINvUodP56sZIGcNv2FSefT1Yf0v27riK3YmC5T9H3ryFmFAwddh9JMxCC/jRdeojtO3biZM1axPR+4m6YVPUOYB6j+MZAt0rTVp68LTL6//JcJlRf906i0d63xwxxghpDQr6RbQDojqgd7c/cVfvI8IYBmGA7q94U436A/7K+7vLe3E7QE+YKi0dYPpLLO+biamBtV9UHwEjrjdFpBd8YFK++qtYjozJAbMOokeD7YcApO5yOko4KxR9Wawv+Ym5i+nxtX8iWL8ZQPI8wiYfKkhfVFLb9WmsJxjq45f4Au8wYQmAL0Ykb3QTZOKlrrrAISMnGX7IKqvz14FxN1IxmkseOjPuLKvrNDwlN6KnXJfP/woDywB0j+T8UUYQjJVlPv+rIzk5rmi4+vKscmL8E0jbpa5+gJcafW/MQOIOR2z02GcyxA4Al8VbVirBwBkB/ZZSb+BgPOXEPdBW6g0cZE2bBWBfvGWlDExvQ1PmxVv5MGuks6yh64TG/jIm/HaUN87MwNpJ+WpJWUPHf80o0PSI6HqPczGBnwUwyeyyLaaViO4trVNfN7NQ08f6y7zqNupRpjKwdpRcDQzQRoQwzezKh+w1AY0e+0xm5clUfc0tA4dBtKqsTpXWvkmd7Sr1Bg6ezlfnEeg+2RP9JtMCpnvOTPbPkln5SOSqGK6CaGpw3sLMVQBmJMquEQj4N8DVIe58yePD0KWYcmwmFgZob7l9oc7iLgCLkyAWtQuErQL6C/PrArsowZNPlq4L21MxMWd8KLS0by/lkkhv9JBECEATgTZ2K7Z/9IXnW0LSLMzb/Z0pDnvQP08XqCAWFQBfZ3Ib9TEDtYJQG9Jtezy+LwNkrSRpHHApTfMnOzEuUKwRFRHoKgKKGSjo298oC0DugL2O/ADa+z79AE4AaGHwUQFupqC9pWRva1LOY/wfyAKc6zS40kwAAAAASUVORK5CYII=",
  up: "iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAAABmJLR0QA/wD/AP+gvaeTAAALjklEQVR4nO2de3QU1RnAf/fuJiSGAIENj0ahaiGAWgqC8kgw0hyLxQdFQN601XPoEeuxVXm1kAGtgBxftS2HU+mRRxDJARHrO2IkgSIqakGQgMjDCCSBBEJCXju3fyRL82Zmd2Z2yfL7J9mZb+737fft3Hvnu48RhChxS1Lby8qqXi5dT1SI3kAv4BpQMUAMECdq/qKgFCgCSkGUAseBXIH6xivlAT0yIrdoTubZYH+nphDBNsBHvJbSVlI9WEemgkoF+gPSQhWHBSJTCT2zMpLMs3Nziiws22+CGoAOWkoHN9XjBUwBMRRwOaTaC2xXgrXVypVRrGUVO6S3Ec4HQEN6RPKdQqlpIO4Bohy3oT7loLaAXFXAtnfR0J1U7lwANKRHJI0SSmjAAMf0mkDB1xL1TD7udWhZ1U7otD8AWorbg/fXAuYA19uuzxoOIcSSAiVX2R0IWwPg0YYNFLiWgxpopx4b+UpIZuYvyN5ulwJbAtBOG9KxDRFpoB62uCcTDJSCtS68j5/SduRbXbjlAeisJY8GViroaHXZQea0FDxwKi37DSsLtS4AWoo7Hv0pULOC3b21EQXipQJOP4H2daUVBVriqC5PDr9W96rXgEFWlBfqCNglcd1/Uss6YkFZgVHT0Mq3gfhAy7qcEHAGKe/KX/DxfwIpJ6AGspM2fIRAbg0351NTF3VUuv5BvJY0MpBy/H7076wNHyNQm4CrAjHgMidSIMZH397927KsY3v9KcCvAHgWJk0E1gMR/lzfynAJxK+uSumR608QTLcBXRYm/1xXvAW0MXttK6dKCO7OT8t+z8xFpgLQadFtg6SubwXamjYvPCgTUqaaaZgNB6C2q7kL8PhtXnhQ4MJ1i9EuqrFe0IqbI3SvSr/ifEPEe/FuQLsh0oiwoQDEn4heBgwJ2LTwYVBnOi42InjJKsijJd0lEFtacXrBLpSAMfla9uaWhFp0atenk+P1Sr5phYk1pzgdgav3D1pWYXMCLVZB3kqWXnF+QHSqwttiVdTsHdB5UfIwpZN9peoJGF1ImdRc17TpO0BLcSudv19xviVIpesr0FLcTZ5s6qBHeH8D9LPdtPDhpniqpzV1onEANoxzCcUTTlgVXoh5Td0FjQLg2X9qAtDTMbvCh+s9onpcw4MNAyCE0uc4Z1N4IZX4M1p9n9dLR3sWJo8SiEcdtywEGJDQh3tvGMHAq29AVzonSprtugdCfIy45pOyrOOHfAfq1UlCiemg7FAcssS2iWHFfWmk9hxc73jmwZ3M2LiQkopSaxUqOQ14x/fxYjczbklqe3d5xQkg2lqNoUukK4INU59laI+fNXn+/dwdTHnV8hq5vApXN9+E4Iv1kauickI4OV8g+Ovouc06H+COXkMZkNDXatVREUK/z/fhYgCE0idbrSmUmTviQcbcmHpJuVu732S9cqWm+P6V1FY/tfPzw4LJ/UfxaPLUYJqQ1FG7tR2+ALjKK29zcHFEUEm5fhDP3PWYYflPju2xwwy3FJHJ+AIgULfboSXU6NP5OlaOW0SEbDIt04jMgzvZnbfPFlukqvG5rw0YYYuWEKJL206kT1pKbJsYQ/JHivL4/eanbbNHIUYAiNruZ1FrznxGR0Tx+vQXGZDQx5B80YVz3Pny7zh85ns7zdJVtN5ByvKKxNbsfJeQrLhvgWHnV1RXMuXVOXY7H0BSIXpJl1CJdmsKJk+NfISRiUmGZJVSPLplCZ8e92uWoXl0mSiVkq02ADOHTuSBW8YYll+YuZyNezJttakuEpUooXXeAXf3TWF+6gzD8mt2v8k/dqy31aaGKEiUQIKjWh2g/49687fR85DC2LyzDw/tZPZbz9luVxNcLRW0C4Zmu+jeoRvpk5YSHWFs/feekwd5MCONat1ru21NEOt2aqLtgIQ+3HJNTV5l1/E97M7bb7mOuOh2rJ+yDE9MnCH5vHP5TF43m9LKC5bbYpBYt4RYO0cAWsq3P7TpSYrLSyzRE+mKYNWEp/lJp+6G5EsqSpmUPouT9gy8GCVW2n0HLB8zv5HzAVJ7DiZj2nN0iIoNWIcvtTy4+08NyVfp1TyQsYD9+YcD1h0gsbYuoh6Q0Jc7ejWfZO3XLdGSIBhNLfuY9e9nyfr204B0WoUEzttVuJFceqBBMJtafiF7DelfvOWXLhsokTpYUwkHgL9BMJta3rQ3k8VbX/bDQtsosfUOMJNLNxsEs6nlncf+yyObF6NCa9JBiRRwzq7Sd+ft4/3cHYbljQaha6yHdZOfMZxaPnT6GNPXz6PSW2XYFocokUCenRoe2vQkX504YFj+UkGIiYwmfdJSEtp1NlTe6bJiJqXPpuiCbb+zQPhegjDuHT84V1HK2NV/MPXg1a9bIpumv0BcdP2HdJeQLB8zn5u6Gps5WVFdybT18zhSZOtvzG8EHJBC6LYGAOBs+XnuX/uYqSDc2LUnG6c9Xy8IIZ1a9gMdcUB6lb13gI9AgxDqqWW/kPoB0VG7tZ2LyGKnRsU6RMWSMe05+nUzngX/7kwePeK6Gc5uvvLZZmYFJ7tphpohyTPaJ+cAW+ZeNEVxeYnpNuHajgmmUsvz3nkxAAsd46vC2dtLfN9qq5Oa/amOjBDk1LIpFHyIb1qKQnzktAFny88zYe3jprqoLRECqWVTiFqfSwBvVOTHtdv5OkpxeQnjVv8x4CCESGrZDNVeKnLwBaB2Z3Hb9sZsCX/ahLqEUGrZBCq7tu39/+xohUoPljmBVEehlFo2wVrfPxcD4I2Keg0IWgXqz53wfPbqUEotG6W8Cvcm34eLAaiphtSbQTPLZO/oja8/YsnWlY7YZTGb626X36BzLVcFwaB6GKmOdhz9kpmvPxVqqWVjCH113Y/1AlCgbXsHVNCTJ77eUebBnY3OZR7cydRX54ZiavmSCNhXoLa/1+BYfTwLh08WSq1teDxYODGdxSkUTCzUsutNv2uc/9kwzhW/7+T+K6vlLedQQd+uvRmfUe95q3GCZXyGFyGWOmlZmPCXhs6nud1SCvp0eQXEl46YFR7sLujbdU1TJ5pOMY7P8OqoGeDsC21aKbqQ8uGmfv20tGXZaS17F4hXbDUtDBCwsqWNXFtMskcgZwOnbbEsPCiMiIyc25JAiwH4QcsqVILphNsOHtagpODBvHkftvgDvuTi7LKsYwfbpvRof2XjVnMoeLZAy37pUnKGxvnyu5XNBgJ6U0Q4IWBXIWf+ZETW2EDrjM+rXLgmAQWBGhcG5Fehxhl9yY/h6ekntawjCv2XhMBk3hCmRMGdRVrOMaMXmFofUKht/0xHjAYq/DKvFSOgUiDGFmrZu81cZ3qHlAtZR7+7KqXHIQFjWvMKe5PoCDGlQNu2xeyFfm1RU5Z1bG/blB/vBe5tuO9cuCGgUsHUQi37NT+v959O2vAREvU6rWypqwnOC8FYs++NqUvgL3JblHSz0MXbgLH54q0GdUpJRhUuyPk8kFICXqRXuCDnc69bDASMr8S4/PlUuuSQQJ2PVduUXdh69FxZynWr29akLIa34sa59mWeZyaWpn1mSY7Mckd5tOH3CNS/gE5Wlx1kCpVQvy1My7F05ojlG/WVZR09EPGL7v90eWV07dtVL/e7QSlY647k3vz5OV9YXbi9rzSvaaCXX76vuRVfCpiZr22zrX2z/9e5YZwrft+J6SDmXEYD/bnA4oK+Xdc0N5JlFc5VDxrSI5JGCSU0YIBjek2h9gpYlo97HVpWtRMag1E/i/iFw0ai5HTgnhDYr/oC8AZCX12Qtv1dpwefgtpAxi1Jbe+uqBxbu5dykoNpjWogB9Sa6qiojbXT84NCyPRQuiy7I4bSsiE6MhVUKtDfigfFOhwWiEwl9Mwq5f6g7gTZYBIyAWiIZ+mwWC6QCK5eEtVboRJBXF27v1FbAR3q7HV0XkFx7b4X54HjAnJ1xDdI/QBtVG7h7O0hOY7xP46sHjpnfgjYAAAAAElFTkSuQmCC",
  sheet: "iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAAABmJLR0QA/wD/AP+gvaeTAAABqElEQVR4nO3csU3DYBBA4QOxArREiuiDRBGCIAyQJTyERUkoEQXKBJklUEDBJDAENKAgBCaxf/8vkd/X53Tyk11ckQhJkiRJXbOTeuD+9Pw99cw2TCaT5/nJ1Sm9xy69AOWo3x8WL7dP9B6dDRAbEqHTAWIDInQ+QMARDPCJimCAb4gIBvghdwQD/CJnBAP8IVcEA1TIEcEA/2g7ggFW0GYEA6yorQgGWEMbEQywptQRDFBDyggGqClVhL0062yf+9ksxZhh0wG+ATADwAwAMwDMADADwAwAMwDMADADwAwAMwDMADD0Gvp6/VD7twc3FxERUY6LKC+LhFstZ+fgGwAzAMwAMAPADAAzAMwAMAPADAAzAKyzf1WQytv0sdEz9A2Aoce4clz/iHa3mEdExNnhcYx6g4RbLWfnwAZocMX8ekij3iD5NTRnAD9BMAPADAAzAMwAMAPADAAzAMxbUEPegract6CK2Tl4C6qYnYOfIJgBYAaAGQBmAJgBYAaAGQBmAJjHuIY8xm05A8AMADMAzAAwA8AMADMAzAAwA8AMIEmSJEmZfQAIG2fK8sHwwwAAAABJRU5ErkJggg==",
  info: "iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAAABmJLR0QA/wD/AP+gvaeTAAAJiklEQVR4nO2da3BTxxXH/2clC2fAQCzfkADxBLAsBgpMeE1ISXnUM00CpTTghJQUiG38oemXTtKGTjtTd9pOkqZMO+l0SP0KzwyEKQFaaNpQKEkIHVqYAElqCdlhMFCCBATLFD909/SDZOqX5Cvr6q5k6fdJV3fv7t/n+O6u9p49l5CiTKy8PsrOslgy3MSYTEAxQ97PJIYT83AC7mZgOAAQcIuBG0x0i1jeIohmBrxMaBAET4iEt6k6/6bqv6k/SLWALqZ+5+qIzjbxEEiWAFTCwIMAhIlNNIFxiIkPdTgchy5sGn3DxLoHjVIHPLDuxmiHPfQkM54B8DAAm0VN6wCOEWN7h7TvPr/57i8sarcP1jugioWrOfAYEdYwYxmAXMs19KSNCPsB3uIdr72DKpJWNm6dA6pYFDUHlhChCoyZlrUbH58Q0y/HFjrf/HsVhaxoMOkOWFjF9svNgXUMbAAwKdntmYSPmV8eX6htSbYjkuoAd5l/tk7YRMDsZLaTRE4LyOc8dWOOJauBpDhgavnN/A7u/AmIv2vyTEYFTMB2PUd/ofH1e6+aXbnpDiguDyxncB2AfLPrVgtfYxLlvtqCfWbWapoDwn29/+cM+oHq6W0SYTD91hF0fv+T3dRhRoWmGMpdcWWClLZdIMwxo7404IRNDz3VsPm+84lWlLAD3GX+2ZJwEICWaF1pxnVmsdRX7zyeSCUJDZDuisBiSTicgcYHgHwi+e6k8quPJlLJoB3gqgg8IZkPAshLRECaM1yA9rkq/E8PtoJBdUGuCv/TYGwfAlNMs5AErPbWaTvjvTBuBxSXB77K4AMAhsV77RCnk4X8uq9mzF/iuSguBxSvD8xhyYcBjIhbXmbwX2ZREs/AbNgB7oorEyTbTgAoGLS8zMBv00NzjU5RDfXhsyo5R7LYkTW+ITRd2N+aWsoOI4UNOaBFv/YqQPMSlpYpEOa0jwy8ZKzoALjW+5dCYv8QXl5IFkygJ7x1BXtjFYpp1KJn/6ORsDcMvYU1q+BrZAtN9laPDUQrEbMLIsp5JWv8RCCn1HNidkVR7wB3+edflhDvZ7uehJHMYn60qWm/d8DCKrZLiN9ljW8KAoJ/v7CK7f2d7PfLyxcCz4IwI+nSBgER8M2Hc7FqQS4mjw9HsTRc1LHzaBve/rANzKoV9oWYp11s9q8BUN/nXJ/SpWxzjQz8G4DLKoFGEQT8an0els7tfxXkTyfa8UJNEDIFnQCgcdz9BZN7P+Tv0wUV5QVWpaLxAWDF/NyoxgeApXOHYcV81WFGUZl06WKgtPeXvRzARMQbLBQVF08+MrBxjZRRBuPHqOIeNu9x4CoPPA7QlywXZpDicQNHLroMlFHIlOIL/q91/6KHAwi01nJJcWCka0/FQbg7TLSm+/EdB0ysvD6KiZcqUWWQc5f0gctcHriMYpY/sO7G6K6DOw6w6foqMO5SJssAu95rG7DMWwbKKCbXLjpXdB1074JWq9FjnD3H2rDvH+1Rz+893o49x1LeASCiZ+58RqT7sen6NQvj8wcNEfCNh4bhqa/kYkph+HfkpxdC2PVe2DmpPgZECHGbcPp2OFvsACBC+gJQ6hsfkUF27/F27D0e/U5IA+yUKx8BcEAAAAksUq0o02AO2zw8BjAWqxaUaRCFbU6R/v9GduXTcqRgjLbbdenmNDT+9Al2zCrKAQCc9HXizGeW7CgyExESKLZLwJ1O1h9xF+HXlXlYMK1n0MHRsx34XnUQrbfTYxoEAILhFgS4VQuJh43r+xofABZMc2Dj+vQKUyXALcDp44AZE+1YND16uM2i6Q7MmNjvM6aURAJuAZLjVAsxysxIn59omRRivABopGoVRhmRO/BoZaRMqkBAnuBsoK1K8gRl9gYL1eSJbKi5UvKyO1wUIwC0qhaRwQQFA0HVKjKYoKDsHaCSoAC4RbWKTIWBoACLS6qFZDAXBQge1SoyFQF4BCPrAFUw4BEi6wBlSIJHyDZqMBj1l8VcpF3CK3w7nC0AzqpWk4Gc9tRrwfBSRDjlTBZr+Ru6wlJY4ohqNZkGER9BlwOk3XY0ks43izWE5G3bB+hyQCSzeNJyY2bpCQHvR8be/0dHE2GHUlUZhARv7/p8xwEhYdsFwm1lqjKHtpCes6fr4I4DmqrzbxLwR2WyMoe93dPl994luUWBoIyCmLd2P+7hAG+t9meAP7ZcVebwqbdQ65FTrtcdQMxML1ssyjCtbQOvmBgpowoCftb7BRF9Hsr7ggU7AZyzVJlBTvk6TSmjCJ+3pWB37y/7RkXsJp2ZX7FKVTycbgrhyJnoObOPnOnA6aYUDVNn/gV2U58fu/2GpfiC2mYAH1kiLE6erwni6Nm+Tjh6tgPP16RofAHh1Lmgtq3/U1EoLg/MZfDxVM2Om0YbNGImbIoZyeoqD9QBXJY0aRkAAzW+Oq0y2vnYOeNsHS8CfC0pyjKDgL1z2A9jFYjpgHC2P1qbfWI2KJiJKhq2joz5Dzxg/36uTjtAwG9MlZYZbDTyvhlDA2yereBFhAfkLMY44Wgp+JGRgoYccLKaOm26/i0A/oSlDXUYV3WbrdToS34MTzEbNt93XjAeRzaYNxZBZjzWVJ1/wegFcc3xPfXavwTRcgBpnSkjSXQwi5W+N7RT8VwU948sT23BYQLWhXdZZokgiXiNr97513gvHNSvXG+dthNEpQBSPztS8ukgYLW39p5dg7k4oT2d7orAYsn8NoC02epqMq0s5Mp43xvTnYQ31U6q8M8SEgdBuCfRutKMzyVhSWOtdjKRShJeaGus1U5KFrOJ6cNE60obGP8UpM9L1Pgwa6Wz8Q1n89hC5wIi/HSID84MptccwYL5ntp7PzOjQtP39ReV+ZcRcT1ATrPrVkyAgTJfnWZq5Ijpa/2+em1/u8PhAtNrQ+RuYAK2sQxNMdv4SHaassgAvSmNX3P7kRTyucaaMUkb35KfWqSUbUUj/WsJtCFV0+L3hgEvMb90Lqht6+85rplYl9ulikVRc2AJEarAmGlZu3HBHxOLV8cWOt/s/aKFZKEguQ5TcZn/UUm0lgjLlOerJtwGYx8xb/XWa+8AZOnDJ6XZjSZWXh8lQqGVkVzK86O90yYJhAB8wOBt0mb/QyQ8Xwkpk15q+revDG/Lsc8DyRKAShh40ORZWhMYh5j4UEjPebd7gKxKUsYBvXGX+fMAuCWhGIzJJOCGpPFMPCKS42h0t1xHrQC+ANBKTK2SuJkYXhAaJMFjl/B66rWUfI7xP/gCOGTjcrvHAAAAAElFTkSuQmCC"
});

/** Blob-urile pentru MailApp.inlineImages, doar cele folosite efectiv în mesaj. */
function getMailInlineImages(names) {
  const out = {};
  for (const n of names) {
    if (MAIL_IMAGES_B64[n]) out[`wm_${n}`] = Utilities.newBlob(Utilities.base64Decode(MAIL_IMAGES_B64[n]), "image/png", `wm_${n}.png`);
  }
  return out;
}

// ===== 63_Calendar.gs =====
// -----------------------------------------------------------------------------
// Jurnal de incidente în Google Calendar (din v5.2)
// -----------------------------------------------------------------------------
// Modelul e simplu și idempotent: starea fiecărui target ține un singur calendarEventId.
// Down confirmat fără eveniment -> creăm. Down cu eveniment -> îi împingem capătul spre "acum".
// Up cu eveniment -> îl închidem la ora revenirii. Tot ce contează e starea curentă, nu tranziția,
// deci o tură ratată (quota, timeout, Calendar căzut) se repară singură la tura următoare.

let calendarRuntimeCache_ = null;

function getCalendarSettings(allProps = null) {
  const props = allProps || PropertiesService.getScriptProperties().getProperties();
  const rawMode = String(props[STORAGE.CAL_MODE] || CALENDAR_MODE.DEDICATED);
  const mode = Object.values(CALENDAR_MODE).includes(rawMode) ? rawMode : CALENDAR_MODE.DEDICATED;
  return {
    enabled: props[STORAGE.CAL_ENABLED] === "true",
    mode: mode,
    calendarId: String(props[STORAGE.CAL_ID] || "").trim()
  };
}

function isPlausibleCalendarId(id) {
  // ID-urile Google Calendar arată ca adrese de email: user@gmail.com sau xyz@group.calendar.google.com
  return typeof id === "string" && id.length <= 254 && /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(id);
}

/**
 * Găsește (sau creează, pentru modul dedicat) calendarul în care scriem.
 * Rezultatul se ține în memorie pe durata execuției, ca să nu lovim CalendarApp de N ori pe tură.
 */
function resolveIncidentCalendar(settings, createIfMissing = true) {
  const cacheKey = `${settings.mode}|${settings.calendarId}`;
  if (calendarRuntimeCache_ && calendarRuntimeCache_.key === cacheKey) {
    return calendarRuntimeCache_.calendar;
  }

  let calendar = null;

  if (settings.mode === CALENDAR_MODE.DEFAULT) {
    calendar = CalendarApp.getDefaultCalendar();
  } else if (settings.mode === CALENDAR_MODE.CUSTOM) {
    if (!isPlausibleCalendarId(settings.calendarId)) {
      throw new Error(t("err.calCustomMissing"));
    }
    calendar = CalendarApp.getCalendarById(settings.calendarId);
    if (!calendar) {
      throw new Error(t("err.calNotFound", { id: settings.calendarId }));
    }
  } else {
    if (settings.calendarId) {
      calendar = CalendarApp.getCalendarById(settings.calendarId);
    }
    if (!calendar) {
      // ID-ul salvat a dispărut (calendar șters manual) -> căutăm după nume înainte să facem altul,
      // altfel am umple contul cu clone "Website Monitor — Incidente".
      for (const name of [CONFIG.CALENDAR.DEDICATED_NAME].concat(CONFIG.CALENDAR.LEGACY_DEDICATED_NAMES)) {
        const byName = CalendarApp.getOwnedCalendarsByName(name);
        if (byName && byName.length > 0) {
          calendar = byName[0];
          break;
        }
      }
    }
    if (!calendar && createIfMissing) {
      calendar = CalendarApp.createCalendar(CONFIG.CALENDAR.DEDICATED_NAME, {
        description: t("cal.desc"),
        color: CONFIG.CALENDAR.DEDICATED_COLOR,
        timeZone: CONFIG.SYSTEM.TIMEZONE
      });
      logMessage(`Created dedicated calendar "${CONFIG.CALENDAR.DEDICATED_NAME}".`, "LOG");
    }
    if (calendar && calendar.getId() !== settings.calendarId) {
      PropertiesService.getScriptProperties().setProperty(STORAGE.CAL_ID, calendar.getId());
    }
  }

  if (calendar) {
    // Numele îl ținem în proprietăți ca panoul să nu bată în CalendarApp la fiecare refresh de 60s.
    const name = calendar.getName();
    const props = PropertiesService.getScriptProperties();
    if (props.getProperty(STORAGE.CAL_NAME) !== name) props.setProperty(STORAGE.CAL_NAME, name);
  }
  calendarRuntimeCache_ = { key: cacheKey, calendar: calendar };
  return calendar;
}

function buildIncidentDescription(target, state, closing) {
  const lines = [
    t("cal.l.site", { v: target.name }),
    t("cal.l.url", { v: target.url }),
    t("cal.l.start", { v: formatTimestamp(new Date(state.outageStartedAtMs || state.lastCheckMs)) })
  ];
  if (closing) {
    lines.push(t("cal.l.back", { v: formatTimestamp(new Date(state.lastCheckMs)) }));
    lines.push(t("cal.l.total", { v: humanDuration(state.lastOutageDurationMs) }));
    lines.push(t("cal.l.firstOk", { code: describeHttpCode(state.httpCode), ms: msHuman(state.responseTime) }));
  } else {
    const info = getErrorInfo(state.lastErrorType);
    lines.push(t("cal.l.what", { v: info.label }));
    lines.push(t("cal.l.http", { v: describeHttpCode(state.httpCode) }));
    lines.push(t("cal.l.advice", { v: info.advice }));
    if (state.lastErrorDetails) lines.push(t("cal.l.detail", { v: state.lastErrorDetails }));
    lines.push(t("cal.l.failures", { v: state.consecutiveFailures }));
    lines.push(t("cal.l.lastCheck", { v: state.lastCheckTime }));
  }
  lines.push("");
  lines.push("— Website Monitor");
  return lines.join("\n");
}

function incidentWindow(state, endMs) {
  const startMs = state.outageStartedAtMs > 0 ? state.outageStartedAtMs : endMs;
  const safeEnd = Math.max(endMs, startMs + CONFIG.CALENDAR.MIN_EVENT_MS);
  return { start: new Date(startMs), end: new Date(safeEnd) };
}

function openIncidentEvent(calendar, target, state) {
  const win = incidentWindow(state, state.lastCheckMs || Date.now());
  const event = calendar.createEvent(`🔴 ${t("cal.t.down", { name: target.name })}`, win.start, win.end, {
    description: buildIncidentDescription(target, state, false)
  });
  event.setColor(CalendarApp.EventColor.RED);
  event.setTag(CONFIG.CALENDAR.TAG_KEY, target.name);
  logMessage(`[${target.name}] Calendar incident opened.`, "LOG");
  return event.getId();
}

function extendIncidentEvent(calendar, target, state) {
  const event = calendar.getEventById(state.calendarEventId);
  if (!event) {
    // Cineva l-a șters din Calendar în timpul incidentului: îl refacem, nu murim.
    return openIncidentEvent(calendar, target, state);
  }
  const win = incidentWindow(state, state.lastCheckMs || Date.now());
  event.setTime(event.getStartTime(), win.end);
  event.setDescription(buildIncidentDescription(target, state, false));
  return state.calendarEventId;
}

function closeIncidentEvent(calendar, target, state) {
  const recoveredAtMs = state.lastCheckMs || Date.now();
  const title = `✅ ${t("cal.t.up", { name: target.name, d: humanDuration(state.lastOutageDurationMs) })}`;
  let event = calendar.getEventById(state.calendarEventId);

  if (event) {
    const startMs = event.getStartTime().getTime();
    const endMs = Math.max(recoveredAtMs, startMs + CONFIG.CALENDAR.MIN_EVENT_MS);
    event.setTime(event.getStartTime(), new Date(endMs));
  } else {
    // Eveniment dispărut -> scriem incidentul retroactiv, ca istoricul să rămână complet.
    const startMs = recoveredAtMs - (state.lastOutageDurationMs || 0);
    const endMs = Math.max(recoveredAtMs, startMs + CONFIG.CALENDAR.MIN_EVENT_MS);
    event = calendar.createEvent(title, new Date(startMs), new Date(endMs));
    event.setTag(CONFIG.CALENDAR.TAG_KEY, target.name);
  }

  event.setTitle(title);
  event.setColor(CalendarApp.EventColor.GREEN);
  event.setDescription(buildIncidentDescription(target, Object.assign({}, state, {
    outageStartedAtMs: event.getStartTime().getTime()
  }), true));
  logMessage(`[${target.name}] Calendar incident closed (${formatDurationMs(state.lastOutageDurationMs)}).`, "LOG");
}

/**
 * Rulează după calculul stărilor. Mută calendarEventId direct în updatedStates;
 * orice eroare Calendar e înghițită per-target, monitorizarea nu are voie să cadă din cauza ei.
 */
function syncCalendarIncidents(evaluatedTargets, updatedStates, allProps) {
  const settings = getCalendarSettings(allProps);
  if (!settings.enabled) return 0;

  const failureThreshold = getFailureThreshold_(allProps);
  const work = [];
  for (const target of evaluatedTargets) {
    const st = updatedStates[target.name];
    if (!st) continue;
    const confirmedDown = st.status === STATUS.UNAVAILABLE && st.consecutiveFailures >= failureThreshold;
    const recoveredWithEvent = st.status === STATUS.OPERATIONAL && Boolean(st.calendarEventId);
    if (confirmedDown || recoveredWithEvent) {
      work.push({ target: target, state: st, confirmedDown: confirmedDown });
    }
  }
  if (work.length === 0) return 0;

  let calendar;
  try {
    calendar = resolveIncidentCalendar(settings, true);
  } catch (err) {
    logMessage(`Calendar indisponibil: ${err.toString()}`, "WARN");
    return 0;
  }
  if (!calendar) return 0;

  let touched = 0;
  for (const job of work) {
    try {
      if (job.confirmedDown) {
        job.state.calendarEventId = job.state.calendarEventId
          ? extendIncidentEvent(calendar, job.target, job.state)
          : openIncidentEvent(calendar, job.target, job.state);
      } else {
        closeIncidentEvent(calendar, job.target, job.state);
        job.state.calendarEventId = null;
      }
      touched++;
    } catch (err) {
      // ID-ul rămâne în stare: tura următoare reîncearcă exact aceeași operație.
      logMessage(`[${job.target.name}] Calendar refused the operation: ${err.toString()}`, "WARN");
    }
  }
  return touched;
}

function setCalendarSettings(enabled, mode, customId) {
  const cleanMode = Object.values(CALENDAR_MODE).includes(mode) ? mode : CALENDAR_MODE.DEDICATED;
  const payload = {
    [STORAGE.CAL_ENABLED]: enabled ? "true" : "false",
    [STORAGE.CAL_MODE]: cleanMode
  };

  const current = getCalendarSettings();
  if (cleanMode === CALENDAR_MODE.CUSTOM) {
    const id = String(customId || "").trim();
    if (!isPlausibleCalendarId(id)) {
      throw new Error(t("err.calIdInvalid"));
    }
    payload[STORAGE.CAL_ID] = id;
  } else if (cleanMode === CALENDAR_MODE.DEFAULT) {
    payload[STORAGE.CAL_ID] = "";
  } else if (current.mode !== CALENDAR_MODE.DEDICATED) {
    // Venim din alt mod: uităm ID-ul vechi, cel dedicat se regăsește după nume.
    payload[STORAGE.CAL_ID] = "";
  }

  const next = {
    enabled: Boolean(enabled),
    mode: cleanMode,
    calendarId: payload[STORAGE.CAL_ID] !== undefined ? payload[STORAGE.CAL_ID] : current.calendarId
  };

  // Validăm accesul înainte să salvăm, ca UI-ul să afle acum că ID-ul e greșit, nu la primul incident.
  if (next.enabled) {
    calendarRuntimeCache_ = null;
    resolveIncidentCalendar(next, true);
  }

  PropertiesService.getScriptProperties().setProperties(payload, false);
  calendarRuntimeCache_ = null;
  logMessage(`Calendar settings saved (enabled=${next.enabled}, mode=${cleanMode}).`, "LOG");
}

function describeCalendarForUi(allProps) {
  const settings = getCalendarSettings(allProps);
  return {
    enabled: settings.enabled,
    mode: settings.mode,
    calendarId: settings.mode === CALENDAR_MODE.CUSTOM ? settings.calendarId : "",
    calendarName: settings.enabled
      ? (allProps[STORAGE.CAL_NAME] || t("cal.pending"))
      : ""
  };
}

// ===== 64_Webhook.gs =====
// -----------------------------------------------------------------------------
// Canal Webhook: IFTTT, Make, Zapier, n8n, Home Assistant, Discord, Slack, Google Chat, ntfy
// -----------------------------------------------------------------------------
// Un singur canal, mai multe „dialecte”. Fiecare preset știe două lucruri: cum arată corpul cererii
// și dacă trimite tot lotul deodată sau câte o cerere pe site (IFTTT și ntfy vor câte o notificare
// pe eveniment, altfel pe telefon apare un singur mesaj cu 5 site-uri amestecate).
//
// Adăugi un serviciu nou: încă o intrare în WEBHOOK_PRESETS. Restul (validare, retry, semnătură,
// panou, traduceri) vine gratis.
//
// Google Home / Nest nu are API public prin care un script din cloud să-l facă să vorbească.
// Drumul care merge: preset-ul JSON → webhook Home Assistant → tts.speak pe difuzorul Nest.

const WEBHOOK_PRESET_IDS = Object.freeze(["generic", "ifttt", "discord", "slack", "gchat", "ntfy"]);

// Culorile Discord sunt întregi, nu #hex. Aceleași nuanțe ca în e-mail.
const WEBHOOK_DISCORD_COLOR = Object.freeze({ down: 14427686, ssl: 16436245, content: 12730636, up: 1409085, info: 2450411 });
const WEBHOOK_NTFY_TAGS = Object.freeze({ down: "rotating_light", ssl: "lock", content: "warning", up: "white_check_mark", info: "information_source" });
const WEBHOOK_NTFY_PRIORITY = Object.freeze({ down: 5, content: 4, ssl: 4, up: 3, info: 3 });

/** Datele unei alerte, neutre, gata de pus în orice format. */
function webhookAlertView(alert) {
  const cat = alertCategory(alert);
  return {
    site: alert.targetName,
    url: alert.url || "",
    status: alert.status,
    category: cat,
    headline: headlineFor(alert),
    reason: plainReason(alert),
    when: alert.status === STATUS.OPERATIONAL ? t("alert.recoveredAt", { t: shortTime(alert.lastStateChange) }) : sinceSentence(alert),
    advice: alert.status === STATUS.OPERATIONAL ? "" : getErrorInfo(alert.errorType).advice,
    errorType: alert.status === STATUS.OPERATIONAL ? null : (alert.errorType || ERROR_TYPE.UNKNOWN),
    httpCode: alert.httpCode || 0,
    // Timpul unui fetchAll e al întregului lot, nu al site-ului. Mai bine nimic decât o cifră falsă.
    responseTimeMs: alert.isBatchDuration ? 0 : (alert.responseTime || 0),
    downtimeMs: alert.downtimeMs || 0,
    changedAt: alert.lastStateChange || formatTimestamp()
  };
}

function webhookPlainText(v) {
  return [v.headline, v.reason, v.when, v.advice, v.url].filter(Boolean).join("\n");
}

function getWebhookPresets() {
  return {
    // Make, Zapier, n8n, Home Assistant, Node-RED: toate primesc JSON curat și îl desfac cum vor.
    generic: {
      perAlert: false,
      build: views => ({
        event: "website_monitor.alert",
        lang: getLanguage(),
        sentAt: new Date(Date.now()).toISOString(),
        summary: views.map(v => v.headline).join(" · "),
        // Câmp gata de citit cu voce (Home Assistant tts.speak) fără să mai compui tu fraza.
        speech: views.map(v => `${v.headline}. ${v.reason}`).join(" "),
        alerts: views
      })
    },
    // IFTTT Webhooks acceptă exact value1..value3. URL-ul conține deja evenimentul și cheia.
    ifttt: {
      perAlert: true,
      build: views => ({ value1: views[0].headline, value2: `${views[0].reason} ${views[0].when}`, value3: views[0].url })
    },
    discord: {
      perAlert: false,
      build: views => ({
        username: "Website Monitor",
        embeds: views.slice(0, 10).map(v => ({
          title: v.headline,
          description: [v.reason, `**${v.when}**`, v.advice ? `_${v.advice}_` : ""].filter(Boolean).join("\n").slice(0, 4000),
          url: v.url || undefined,
          color: WEBHOOK_DISCORD_COLOR[v.category]
        }))
      })
    },
    // Slack „incoming webhook”; merge și pe Mattermost / Rocket.Chat, care acceptă același format.
    slack: {
      perAlert: false,
      build: views => ({ text: views.map(v => `*${v.headline}*\n${v.reason}\n${v.when}${v.url ? `\n${v.url}` : ""}`).join("\n\n") })
    },
    gchat: {
      perAlert: false,
      build: views => ({ text: views.map(v => `*${v.headline}*\n${v.reason}\n${v.when}${v.url ? `\n${v.url}` : ""}`).join("\n\n") })
    },
    // ntfy: notificare push pe telefon, gratis, fără cont. Publicăm JSON la rădăcina serverului,
    // nu în URL-ul topicului: așa titlul cu diacritice nu trece prin antete HTTP.
    ntfy: {
      perAlert: true,
      build: (views, hook) => ({
        topic: hook.ntfyTopic,
        title: views[0].headline,
        message: [views[0].reason, views[0].when, views[0].advice].filter(Boolean).join("\n"),
        tags: [WEBHOOK_NTFY_TAGS[views[0].category]],
        priority: WEBHOOK_NTFY_PRIORITY[views[0].category],
        click: views[0].url || undefined
      }),
      endpoint: hook => hook.ntfyBase
    }
  };
}

/** https://ntfy.sh/alerte-mele -> { base: "https://ntfy.sh/", topic: "alerte-mele" } */
function parseNtfyUrl(url) {
  const m = String(url).match(/^(https:\/\/[^/?#]+(?:\/[^?#]*)?\/)([A-Za-z0-9_-]{1,64})\/?$/);
  return m ? { base: m[1], topic: m[2] } : null;
}

function validateWebhookEntry(entry) {
  const preset = WEBHOOK_PRESET_IDS.includes(entry.preset) ? entry.preset : null;
  const url = String(entry.url || "").trim();
  if (!preset || !/^https:\/\//i.test(url) || url.length > 2048 || !isValidHttpUrl(url)) {
    throw new Error(t("err.hookUrl"));
  }
  if (preset === "ntfy" && !parseNtfyUrl(url)) {
    throw new Error(t("err.hookNtfy"));
  }
  return { preset: preset, url: url };
}

function getWebhookSettings(allProps = null) {
  const props = allProps || PropertiesService.getScriptProperties().getProperties();
  let hooks = [];
  try {
    const raw = JSON.parse(props[STORAGE.HOOKS_JSON] || "[]");
    hooks = Array.isArray(raw) ? raw.map(h => {
      try {
        return validateWebhookEntry(h);
      } catch (_) {
        return null;
      }
    }).filter(Boolean) : [];
  } catch (_) {
    hooks = [];
  }
  hooks = hooks.map(h => {
    if (h.preset !== "ntfy") return h;
    const p = parseNtfyUrl(h.url);
    return Object.assign({}, h, { ntfyBase: p.base, ntfyTopic: p.topic });
  });
  return {
    enabled: props[STORAGE.HOOKS_ENABLED] === "true" && hooks.length > 0,
    wanted: props[STORAGE.HOOKS_ENABLED] === "true",
    hooks: hooks,
    secret: String(props[STORAGE.HOOKS_SECRET] || "")
  };
}

/**
 * URL-urile de webhook SUNT parole (cheia IFTTT, tokenul Discord stau în ele), deci browserul
 * primește doar o mască. La salvare, un rând cu url gol și keep = index păstrează adresa veche.
 */
function setWebhookSettings(enabled, entries, secret) {
  const current = getWebhookSettings();
  if (entries.length > CONFIG.WEBHOOK.MAX_HOOKS) {
    throw new Error(t("err.hookMax", { n: CONFIG.WEBHOOK.MAX_HOOKS }));
  }
  const hooks = entries.map(e => {
    const url = String((e && e.url) || "").trim();
    const keep = Number(e && e.keep);
    if (!url && Number.isInteger(keep) && current.hooks[keep]) {
      return validateWebhookEntry({ preset: e.preset, url: current.hooks[keep].url });
    }
    return validateWebhookEntry({ preset: e && e.preset, url: url });
  });
  if (enabled && hooks.length === 0) throw new Error(t("err.hookNone"));

  const hooksJson = JSON.stringify(hooks.map(h => ({ preset: h.preset, url: h.url })));
  // Cota Properties: 9 KB pe valoare. Zece adrese obișnuite încap lejer; zece de 2000 de caractere, nu.
  if (utf8Bytes(hooksJson) > PROPERTY_MAX_BYTES) throw new Error(t("err.hookTooBig"));
  const payload = {
    [STORAGE.HOOKS_ENABLED]: enabled ? "true" : "false",
    [STORAGE.HOOKS_JSON]: hooksJson
  };
  // secret === null -> nu atingem; "" -> ștergem; altfel -> salvăm.
  if (secret !== null && secret !== undefined) {
    const clean = String(secret).trim();
    if (clean.length > 0 && clean.length < 16) throw new Error(t("err.hookSecret"));
    payload[STORAGE.HOOKS_SECRET] = clean;
  }
  PropertiesService.getScriptProperties().setProperties(payload, false);
  logMessage(`Webhooks saved (enabled=${Boolean(enabled)}, ${hooks.length} hook(s)).`, "LOG");
}

function maskWebhookUrl(url) {
  const m = String(url).match(/^https:\/\/([^/]+)(.*)$/);
  if (!m) return "••••";
  const tail = m[2].length > 4 ? m[2].slice(-4) : "";
  return `${m[1]}/••••${tail}`;
}

function describeWebhooksForUi(allProps) {
  const s = getWebhookSettings(allProps);
  return {
    enabled: s.enabled,
    wanted: s.wanted,
    hasSecret: s.secret.length > 0,
    max: CONFIG.WEBHOOK.MAX_HOOKS,
    presets: WEBHOOK_PRESET_IDS.slice(),
    hooks: s.hooks.map((h, i) => ({ index: i, preset: h.preset, masked: maskWebhookUrl(h.url) }))
  };
}

function hmacHex(body, secret) {
  // UTF-8 explicit: documentația Google nu spune ce set folosește varianta cu două argumente, iar
  // alertele au diacritice. Cine verifică semnătura în Node/PHP/Python lucrează în UTF-8.
  return Utilities.computeHmacSha256Signature(String(body), String(secret), Utilities.Charset.UTF_8)
    .map(b => (b < 0 ? b + 256 : b).toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Orice cerere spre un webhook trece pe aici: retry scurt, semnătură, erori fără secrete.
 * signTarget = ce semnăm: corpul pentru POST/PUT, URL-ul final pentru GET (n-are corp).
 * Întoarce { ok, code, error }.
 */
async function fetchHookWithRetry(url, req, secret) {
  const method = String(req.method || "post").toLowerCase();
  const headers = Object.assign({ "User-Agent": "Website-Monitor" }, req.headers || {});
  // Semnătura HMAC: cine primește poate verifica că cererea vine chiar de la tine, nu de la cineva
  // care a ghicit URL-ul (Make și n8n o pot verifica într-un pas de filtrare).
  if (secret) {
    const signed = method === "get" ? url : req.body;
    // X-WM-Signature rămâne exact ca în v6.0–v6.2, ca verificările tale existente să meargă în continuare.
    headers["X-WM-Signature"] = `sha256=${hmacHex(signed, secret)}`;
    // Nou în v6.3: ora semnată. Refuză la tine cererile mai vechi de câteva minute și o cerere prinsă
    // pe drum nu mai poate fi retrimisă mâine. Semnătura v2 = HMAC(secret, "<timestamp>.<corp sau URL>").
    const ts = String(Math.floor(Date.now() / 1000));
    headers["X-WM-Timestamp"] = ts;
    headers["X-WM-Signature-V2"] = `sha256=${hmacHex(`${ts}.${signed}`, secret)}`;
  }

  const follow = req.followRedirects !== false;
  const params = { method: method, headers: headers, muteHttpExceptions: true, followRedirects: follow, timeoutSeconds: CONFIG.RESILIENCE.HOOK_TIMEOUT_S };
  if (method !== "get") {
    params.contentType = req.contentType || "application/json";
    params.payload = req.body;
  }

  let last = { ok: false, code: 0, error: "" };
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const code = (await UrlFetchApp.fetch(url, params)).getResponseCode();
      if (code >= 200 && code < 300) return { ok: true, code: code, error: "" };
      if (!follow && code >= 300 && code < 400) {
        return { ok: false, code: code, error: `HTTP ${code} (redirect not followed: it would carry your header to another address)` };
      }
      last = { ok: false, code: code, error: `HTTP ${code}` };
      // 4xx nu se repară cu încă o încercare (URL greșit, cheie revocată), doar 429/5xx merită.
      if (code < 500 && code !== 429) break;
    } catch (err) {
      // UrlFetchApp pune adresa completă în mesajul de eroare. Adresa e o parolă: o mascăm.
      last = { ok: false, code: 0, error: redactSecrets(String(err).split(url).join(maskWebhookUrl(url))) };
    }
    if (attempt === 1) (await Utilities.sleep(800));
  }
  return last;
}

async function postWebhook(url, payloadObj, secret) {
  return (await fetchHookWithRetry(url, { method: "post", body: JSON.stringify(payloadObj), contentType: "application/json" }, secret));
}

async function deliverToHook(hook, views, secret) {
  // Discord are reguli proprii (10 embed-uri, 6000 de caractere, wait=true, retry_after). Le știe
  // canalul Discord; preset-ul doar îl împrumută, ca să nu existe două implementări care diverg.
  if (hook.preset === "discord") {
    // thread_id lipit în adresă se păstrează: altfel alerta ar cădea în canalul-părinte (sau 400 la forum).
    const res = (await deliverDiscord({ url: normalizeDiscordUrl(hook.url), threadId: discordThreadFromUrl(hook.url), mention: "none", mentionId: "", silentRecovery: true }, views));
    return { ok: res.delivered.length === views.length, delivered: res.delivered, error: res.error };
  }
  const preset = getWebhookPresets()[hook.preset];
  const endpoint = preset.endpoint ? preset.endpoint(hook) : hook.url;
  const batches = preset.perAlert ? views.map(v => [v]) : [views];
  // Livrarea se numără pe site, nu pe webhook: dacă ntfy a primit 2 din 3, cele 2 nu se mai retrimit.
  const delivered = [];
  for (const batch of batches) {
    if (!hasSendBudget()) return { ok: false, delivered: delivered, error: "time budget spent" };
    const res = (await postWebhook(endpoint, preset.build(batch, hook), secret));
    if (!res.ok) {
      logMessage(`Webhook ${hook.preset} (${maskWebhookUrl(hook.url)}) refused: ${res.error}`, "WARN");
      return { ok: false, delivered: delivered, error: res.error };
    }
    batch.forEach(v => delivered.push(v.site));
  }
  return { ok: true, delivered: delivered, error: "" };
}

/**
 * skipKeys = identitățile Discord ({id/token#fir}) trimise deja de cardul Discord. Același webhook
 * pus și pe card și ca preset ar însemna mesaj dublu; discordapp.com = discord.com, /api/v10/ = /api/.
 * Livrat = reuniunea pe site a tuturor webhook-urilor: un ntfy căzut nu dublează alerta pe Slack,
 * iar ce a ajuns parțial nu se mai retrimite tura următoare.
 */
async function sendWebhookAlerts(alerts, settings, skipKeys) {
  const delivered = new Set();
  if (!settings.enabled || alerts.length === 0) return delivered;
  const views = sortBySeverity(alerts).map(webhookAlertView);
  const skip = new Set(skipKeys || []);
  for (const hook of settings.hooks) {
    if (hook.preset === "discord" && skip.has(discordWebhookKey(hook.url, discordThreadFromUrl(hook.url)))) continue;
    if (hook.preset === "gchat" && skip.has(googleChatWebhookKey(hook.url))) continue;
    if (!hasSendBudget()) {
      logMessage("Time budget spent; remaining webhooks move to the next run.", "WARN");
      break;
    }
    (await deliverToHook(hook, views, settings.secret)).delivered.forEach(name => delivered.add(name));
  }
  return delivered;
}

/** Alerta de probă: aceeași formă ca una reală, ca template-urile să fie testate pe date adevărate. */
function webhookTestView() {
  return {
    site: "test",
    url: "https://example.com/",
    status: "TEST",
    category: "info",
    headline: t("hook.test.title"),
    reason: t("hook.test.body"),
    when: t("common.serverTime", { t: formatTimestamp() }),
    advice: "",
    errorType: null,
    httpCode: 200,
    responseTimeMs: 0,
    downtimeMs: 0,
    changedAt: formatTimestamp()
  };
}

async function sendWebhookTest(settings) {
  const view = webhookTestView();
  let ok = 0;
  let lastError = "";
  for (const hook of settings.hooks) {
    const res = (await deliverToHook(hook, [view], settings.secret));
    if (res.ok) ok++;
    else lastError = `${hook.preset}: ${res.error}`;
  }
  return { ok: ok, lastError: lastError };
}

// ===== 65_CustomWebhook.gs =====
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

async function deliverCustomHook(settings, views, secret) {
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
      : (await fetchHookWithRetry(r.url, r.req, secret));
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
async function sendCustomWebhookAlerts(alerts, list, secret) {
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
    (await deliverCustomHook(hook, views, secret)).delivered.forEach(name => delivered.add(name));
  }
  return delivered;
}

async function sendCustomWebhookTest(settings, secret) {
  const res = (await deliverCustomHook(settings, [webhookTestView()], secret));
  return { ok: res.delivered.length > 0, error: res.error };
}

// ===== 66_Discord.gs =====
// -----------------------------------------------------------------------------
// Canal Discord: webhook de canal, mesaje cu embed-uri colorate, mențiuni controlate
// -----------------------------------------------------------------------------
// Totul aici e scris după documentația oficială Discord (developers/resources/webhook.mdx,
// message.mdx, topics/rate-limits.mdx), nu din memorie. Regulile care contează:
//
//   • POST /api/webhooks/{id}/{token}?wait=true
//       Fără wait=true, Discord răspunde 204 și „un mesaj care nu a fost salvat nu întoarce
//       eroare”. Adică am fi marcat alerta drept livrată când ea nu a ajuns nicăieri. Cu wait=true
//       primim 200 + mesajul creat, sau o eroare adevărată.
//   • maximum 10 embed-uri pe mesaj și 6000 de caractere în total (title + description +
//       field.name + field.value + footer.text + author.name, pe toate embed-urile). Peste = 400.
//       Preset-ul vechi din v6.0 tăia la 10 embed-uri și marca restul livrate: alerte pierdute.
//       Aici împărțim în mai multe mesaje, după ambele limite.
//   • în webhook-uri, Discord parsează implicit doar mențiunile de utilizator. Trimitem mereu
//       allowed_mentions explicit, ca un nume de site de tipul „@everyone” să nu poată pinga nimic.
//   • mențiunile din embed nu notifică pe nimeni: ping-ul merge doar în `content`.
//   • flags = 1 << 12 (SUPPRESS_NOTIFICATIONS): revenirile pot sosi fără sunet. Cine e treaz
//       vede verdele; cine doarme nu e trezit ca să afle că totul e bine.
//   • 429: Discord spune cât să aștepți (`retry_after`, secunde, în corp; `Retry-After` în antet).
//       Ascultăm. Dacă e mai mult decât merită să ținem tura pe loc, renunțăm curat și alerta
//       rămâne în așteptare pentru tura următoare.

const DISCORD_URL_RE = /^https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api(?:\/v\d{1,2})?\/webhooks\/(\d{17,20})\/([A-Za-z0-9_-]{30,100})$/;
const DISCORD_SNOWFLAKE_RE = /^\d{17,20}$/;
const DISCORD_MENTIONS = Object.freeze(["none", "here", "everyone", "role", "user"]);
const DISCORD_MAX_EMBEDS = 10;
const DISCORD_MAX_TOTAL = 6000;
const DISCORD_FLAG_SILENT = 1 << 12;
// Peste atât nu ținem tura pe loc: bugetul unei rulări e de 6 minute și mai sunt și alte canale.
const DISCORD_MAX_RETRY_WAIT_MS = 5000;
// Culorile sunt întregi, nu #hex. Aceleași nuanțe ca în e-mail și ca preset-ul din v6.0.
const DISCORD_COLOR = Object.freeze({ down: 14427686, ssl: 16436245, content: 12730636, up: 1409085, info: 2450411 });

function normalizeDiscordUrl(raw) {
  // Linkul copiat din Discord vine uneori cu ?wait sau ?thread_id lipite; le punem noi, corect.
  return String(raw || "").trim().replace(/[?#].*$/, "").replace(/\/+$/, "");
}

/** thread_id lipit în adresă (așa îl pun mulți în lista de webhook-uri din v6.0). Doar snowflake valid. */
function discordThreadFromUrl(raw) {
  const m = /[?&]thread_id=(\d{17,20})(?:&|#|$)/.exec(String(raw || ""));
  return m ? m[1] : "";
}

/**
 * Identitatea unui webhook Discord = {id, token, fir}. discordapp.com și discord.com, /api/ și
 * /api/v10/ sunt același webhook; comparăm identitatea, nu textul adresei.
 */
function discordWebhookKey(url, threadId) {
  const m = DISCORD_URL_RE.exec(normalizeDiscordUrl(url));
  return m ? `${m[1]}/${m[2]}#${threadId || ""}` : "";
}

function isValidDiscordUrl(url) {
  return DISCORD_URL_RE.test(url) && isValidHttpUrl(url);
}

function getDiscordSettings(allProps = null) {
  const props = allProps || PropertiesService.getScriptProperties().getProperties();
  const empty = { enabled: false, wanted: false, url: "", threadId: "", mention: "none", mentionId: "", silentRecovery: true };
  let raw;
  try {
    raw = JSON.parse(props[STORAGE.DISCORD_JSON] || "null");
  } catch (_) {
    raw = null;
  }
  if (!raw || typeof raw !== "object") return empty;
  const url = normalizeDiscordUrl(raw.url);
  const mention = DISCORD_MENTIONS.includes(raw.mention) ? raw.mention : "none";
  const mentionId = DISCORD_SNOWFLAKE_RE.test(String(raw.mentionId || "")) ? String(raw.mentionId) : "";
  const threadId = DISCORD_SNOWFLAKE_RE.test(String(raw.threadId || "")) ? String(raw.threadId) : "";
  const urlOk = isValidDiscordUrl(url);
  return {
    // O configurație editată de mână greșit nu trimite nimic: adresă invalidă = canal oprit.
    enabled: Boolean(raw.enabled) && urlOk,
    wanted: Boolean(raw.enabled),
    url: urlOk ? url : "",
    threadId: threadId,
    // Rol sau utilizator fără ID valid = nicio mențiune, nu o mențiune ghicită.
    mention: (mention === "role" || mention === "user") && !mentionId ? "none" : mention,
    mentionId: mentionId,
    silentRecovery: raw.silentRecovery !== false
  };
}

/**
 * input = { enabled, url, threadId, mention, mentionId, silentRecovery }
 * url gol = păstrează adresa salvată (browserul n-o vede niciodată, tokenul din ea e o parolă).
 */
function setDiscordSettings(input) {
  const cur = getDiscordSettings();
  const rawUrl = String((input && input.url) || "").trim();
  // „-” șterge adresa salvată de tot (ca la antetul webhook-ului custom): tokenul nu rămâne pe veci.
  const clear = rawUrl === "-";
  const inUrl = clear ? "" : normalizeDiscordUrl(rawUrl);
  const url = clear ? "" : (inUrl || cur.url);
  if (inUrl && !isValidDiscordUrl(inUrl)) throw new Error(t("err.dcUrl"));
  const enabled = Boolean(input && input.enabled);
  if (enabled && !url) throw new Error(t("err.dcNone"));

  let mention = DISCORD_MENTIONS.includes(input && input.mention) ? input.mention : "none";
  const mentionId = String((input && input.mentionId) || "").trim();
  if ((mention === "role" || mention === "user") && !DISCORD_SNOWFLAKE_RE.test(mentionId)) {
    // Oprirea canalului nu are voie să fie blocată de un câmp de ID gol: oprit, nu pingăm pe nimeni oricum.
    if (enabled) throw new Error(t("err.dcMentionId"));
    mention = "none";
  }
  const threadId = String((input && input.threadId) || "").trim() || discordThreadFromUrl(rawUrl);
  if (threadId && !DISCORD_SNOWFLAKE_RE.test(threadId)) throw new Error(t("err.dcThread"));

  const clean = {
    enabled: enabled,
    url: url,
    threadId: threadId,
    mention: mention,
    mentionId: (mention === "role" || mention === "user") ? mentionId : "",
    silentRecovery: !(input && input.silentRecovery === false)
  };
  PropertiesService.getScriptProperties().setProperty(STORAGE.DISCORD_JSON, JSON.stringify(clean));
  logMessage(`Discord saved (enabled=${clean.enabled}, mention=${clean.mention}, thread=${Boolean(clean.threadId)}).`, "LOG");
}

function describeDiscordForUi(allProps) {
  const s = getDiscordSettings(allProps);
  return {
    enabled: s.enabled,
    wanted: s.wanted,
    hasUrl: Boolean(s.url),
    masked: s.url ? maskWebhookUrl(s.url) : "",
    threadId: s.threadId,
    mention: s.mention,
    mentionId: s.mentionId,
    silentRecovery: s.silentRecovery,
    mentions: DISCORD_MENTIONS.slice()
  };
}

// ---------- Mesajul ----------

function clipText(s, max) {
  const str = String(s || "").trim();
  return str.length <= max ? str : `${str.slice(0, Math.max(0, max - 1))}…`;
}

/** Caracterele care contează la limita de 6000, numărate exact cum le numără Discord. */
function discordEmbedChars(e) {
  let n = (e.title || "").length + (e.description || "").length + ((e.footer && e.footer.text) || "").length + ((e.author && e.author.name) || "").length;
  (e.fields || []).forEach(f => { n += f.name.length + f.value.length; });
  return n;
}

function discordEmbed(v) {
  const isProblem = v.category !== "up" && v.category !== "info";
  const fields = [{ name: t("dc.f.status"), value: t(`mail.label.${v.category}`), inline: true }];
  if (v.httpCode) fields.push({ name: t("dc.f.http"), value: String(v.httpCode), inline: true });
  if (v.responseTimeMs) fields.push({ name: t("dc.f.ms"), value: `${v.responseTimeMs} ms`, inline: true });
  if (!isProblem && v.downtimeMs) fields.push({ name: t("dc.f.down"), value: formatDurationMs(v.downtimeMs), inline: true });
  if (isProblem && v.advice) fields.push({ name: t("dc.f.advice"), value: clipText(v.advice, 1024), inline: false });

  const embed = {
    title: clipText(v.headline, 256),
    // Descriere scurtă la propriu: 1500, nu 4096. Zece alerte tot trebuie să încapă în 6000.
    description: clipText([v.reason, `**${v.when}**`].filter(Boolean).join("\n"), 1500),
    color: DISCORD_COLOR[v.category] || DISCORD_COLOR.info,
    fields: fields,
    footer: { text: "Website Monitor" },
    timestamp: new Date().toISOString()
  };
  // Discord acceptă doar http(s) aici; un URL ciudat ar face 400 tot mesajul.
  if (/^https?:\/\//i.test(v.url || "")) embed.url = v.url;
  return embed;
}

/** Împarte embed-urile în mesaje care respectă AMBELE limite: 10 bucăți și 6000 de caractere. */
function chunkDiscordEmbeds(items) {
  const chunks = [];
  let cur = [];
  let chars = 0;
  for (const it of items) {
    const n = discordEmbedChars(it.embed);
    if (cur.length && (cur.length >= DISCORD_MAX_EMBEDS || chars + n > DISCORD_MAX_TOTAL)) {
      chunks.push(cur);
      cur = [];
      chars = 0;
    }
    cur.push(it);
    chars += n;
  }
  if (cur.length) chunks.push(cur);
  return chunks;
}

/**
 * Ping-ul stă în `content`, iar allowed_mentions spune EXACT pe cine are voie să atingă.
 * Fără mențiune configurată, `parse: []` blochează tot, inclusiv un „@everyone” ascuns într-un nume de site.
 */
function discordMentionParts(settings, wantPing) {
  if (!wantPing || settings.mention === "none") return { content: "", allowed: { parse: [] } };
  if (settings.mention === "everyone") return { content: "@everyone", allowed: { parse: ["everyone"] } };
  if (settings.mention === "here") return { content: "@here", allowed: { parse: ["everyone"] } };
  if (settings.mention === "role") return { content: `<@&${settings.mentionId}>`, allowed: { parse: [], roles: [settings.mentionId] } };
  return { content: `<@${settings.mentionId}>`, allowed: { parse: [], users: [settings.mentionId] } };
}

function buildDiscordMessages(views, settings) {
  const items = views.map(v => ({ view: v, embed: discordEmbed(v) }));
  return chunkDiscordEmbeds(items).map(chunk => {
    const anyProblem = chunk.some(it => it.view.category !== "up" && it.view.category !== "info");
    const mention = discordMentionParts(settings, anyProblem);
    const body = {
      username: "Website Monitor",
      content: mention.content,
      embeds: chunk.map(it => it.embed),
      allowed_mentions: mention.allowed
    };
    // Un mesaj doar cu reveniri (sau doar test) sosește fără notificare, dacă așa vrei.
    if (!anyProblem && settings.silentRecovery) body.flags = DISCORD_FLAG_SILENT;
    if (!body.content) delete body.content;
    return { sites: chunk.map(it => it.view.site), body: body };
  });
}

function discordEndpoint(settings) {
  return `${settings.url}?wait=true${settings.threadId ? `&thread_id=${settings.threadId}` : ""}`;
}

/** Cât cere Discord să așteptăm, în ms: corpul (`retry_after`, secunde, cu zecimale) bate antetul. */
function discordRetryAfterMs(response) {
  try {
    const body = JSON.parse(response.getContentText() || "{}");
    if (typeof body.retry_after === "number") return Math.ceil(body.retry_after * 1000);
  } catch (_) { /* corp gol sau HTML de la un proxy: trecem la antet */ }
  const headers = response.getHeaders ? response.getHeaders() : {};
  const h = Number(headers["Retry-After"] || headers["retry-after"]);
  return Number.isFinite(h) ? Math.ceil(h * 1000) : 1000;
}

async function postDiscord(settings, body) {
  const url = discordEndpoint(settings);
  const params = {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify(body),
    headers: { "User-Agent": "Website-Monitor" },
    muteHttpExceptions: true,
    timeoutSeconds: CONFIG.RESILIENCE.HOOK_TIMEOUT_S
  };
  for (let attempt = 1; attempt <= 2; attempt++) {
    let response;
    try {
      response = (await UrlFetchApp.fetch(url, params));
    } catch (err) {
      // Excepția UrlFetch conține adresa, deci și tokenul. Iese doar masca.
      return { ok: false, code: 0, error: redactSecrets(String(err).split(settings.url).join(maskWebhookUrl(settings.url))) };
    }
    const code = response.getResponseCode();
    if (code >= 200 && code < 300) return { ok: true, code: code, error: "" };
    if (code === 429 && attempt === 1) {
      const wait = discordRetryAfterMs(response);
      if (wait <= DISCORD_MAX_RETRY_WAIT_MS) {
        (await Utilities.sleep(wait));
        continue;
      }
      return { ok: false, code: code, error: `HTTP 429 (retry in ${Math.ceil(wait / 1000)}s)` };
    }
    if (code >= 500 && attempt === 1) {
      (await Utilities.sleep(800));
      continue;
    }
    // 4xx nu se repară cu încă o încercare: 401/404 = webhook șters sau token schimbat.
    return { ok: false, code: code, error: code === 404 || code === 401 ? `HTTP ${code} (webhook deleted?)` : `HTTP ${code}` };
  }
  return { ok: false, code: 0, error: "retry exhausted" };
}

/** Folosită și de preset-ul „discord” din 64_Webhook: un singur constructor, o singură corectitudine. */
async function deliverDiscord(settings, views) {
  const delivered = [];
  let lastError = "";
  for (const msg of buildDiscordMessages(views, settings)) {
    if (!hasSendBudget()) {
      lastError = "time budget spent";
      break;
    }
    const res = (await postDiscord(settings, msg.body));
    if (!res.ok) {
      lastError = res.error;
      logMessage(`Discord (${maskWebhookUrl(settings.url)}) refused: ${res.error}`, "WARN");
      // Dacă un mesaj e refuzat, nici următoarele n-au șanse (token, rate limit). Tura viitoare reîncearcă.
      break;
    }
    msg.sites.forEach(s => delivered.push(s));
  }
  return { delivered: delivered, error: lastError };
}

async function sendDiscordAlerts(alerts, settings) {
  const delivered = new Set();
  if (!settings.enabled || alerts.length === 0) return delivered;
  const views = sortBySeverity(alerts).map(webhookAlertView);
  (await deliverDiscord(settings, views)).delivered.forEach(s => delivered.add(s));
  return delivered;
}

async function sendDiscordTest(settings) {
  const res = (await deliverDiscord(Object.assign({}, settings, { enabled: true }), [webhookTestView()]));
  return { ok: res.delivered.length > 0, error: res.error };
}

// ===== 67_GoogleChat.gs =====
// -----------------------------------------------------------------------------
// Canal Google Chat: webhook de spațiu, un fir de discuție pentru fiecare site
// -----------------------------------------------------------------------------
// Scris după documentația oficială Google (developers.google.com/workspace/chat/quickstart/webhooks):
//
//   • adresa: https://chat.googleapis.com/v1/spaces/SPACE_ID/messages?key=KEY&token=TOKEN.
//       Tokenul e o parolă: browserul nu-l vede niciodată, în log apare mascat.
//   • POST, Content-Type: application/json; charset=UTF-8, corpul { text, thread: { threadKey } }.
//   • messageReplyOption=REPLY_MESSAGE_FALLBACK_TO_NEW_THREAD: răspunde în firul cu acel threadKey,
//       iar dacă firul nu există încă îl pornește. Așa, căderea și revenirea unui site stau împreună.
//   • cota: 1 mesaj pe secundă pe spațiu, comună tuturor webhook-urilor din spațiu. Lăsăm 1,1 s
//       între mesaje și reîncercăm o dată la 429 / 5xx.
//   • doar conturile Google Workspace Business și Enterprise pot crea webhook-uri; pe un cont
//       personal butonul „Add webhooks” nu există. Panoul spune asta pe față.

const GCHAT_URL_RE = /^https:\/\/chat\.googleapis\.com\/v1\/spaces\/([A-Za-z0-9_-]{6,64})\/messages\?(?=[^#]*\bkey=[A-Za-z0-9_-]{10,100})(?=[^#]*\btoken=[A-Za-z0-9_%=-]{10,200})[^#\s]*$/;
const GCHAT_SPACING_MS = 1100;
const GCHAT_MAX_MESSAGES_PER_RUN = 20;
const GCHAT_ICON = Object.freeze({ down: "🔴", ssl: "🟡", content: "🟠", up: "✅", info: "🔵" });

/** Lipim doar key și token: un messageReplyOption sau threadKey copiat greșit în link nu ne strică firul. */
function normalizeGoogleChatUrl(raw) {
  const s = String(raw || "").trim();
  const m = /^(https:\/\/chat\.googleapis\.com\/v1\/spaces\/[A-Za-z0-9_-]+\/messages)\?([^#\s]*)/.exec(s);
  if (!m) return s.replace(/#.*$/, "");
  const keep = m[2].split("&").filter(p => /^(key|token)=/.test(p));
  return `${m[1]}?${keep.join("&")}`;
}

function isValidGoogleChatUrl(url) {
  return GCHAT_URL_RE.test(url) && isValidHttpUrl(url);
}

/** Același spațiu = același webhook, oricum ar fi ordonați parametrii. Folosit ca să nu trimitem de două ori. */
function googleChatWebhookKey(url) {
  const n = normalizeGoogleChatUrl(url);
  const m = /\/spaces\/([A-Za-z0-9_-]+)\/messages\?(.*)$/.exec(n);
  if (!m) return "";
  const token = (/(?:^|&)token=([^&]+)/.exec(m[2]) || [])[1] || "";
  return token ? `${m[1]}#${token}` : "";
}

function getGoogleChatSettings(allProps = null) {
  const props = allProps || PropertiesService.getScriptProperties().getProperties();
  const empty = { enabled: false, wanted: false, url: "", threadPerSite: true };
  let raw;
  try {
    raw = JSON.parse(props[STORAGE.GCHAT_JSON] || "null");
  } catch (_) {
    raw = null;
  }
  if (!raw || typeof raw !== "object") return empty;
  const url = normalizeGoogleChatUrl(raw.url);
  const urlOk = isValidGoogleChatUrl(url);
  return {
    // Adresă stricată în setări = canal oprit, nu cereri care pică la fiecare tură.
    enabled: Boolean(raw.enabled) && urlOk,
    wanted: Boolean(raw.enabled),
    url: urlOk ? url : "",
    threadPerSite: raw.threadPerSite !== false
  };
}

/** input = { enabled, url, threadPerSite }. url gol = păstrează adresa salvată, „-” = o șterge. */
function setGoogleChatSettings(input) {
  const cur = getGoogleChatSettings();
  const rawUrl = String((input && input.url) || "").trim();
  const clear = rawUrl === "-";
  const inUrl = clear ? "" : normalizeGoogleChatUrl(rawUrl);
  if (inUrl && !isValidGoogleChatUrl(inUrl)) throw new Error(t("err.gcUrl"));
  const url = clear ? "" : (inUrl || cur.url);
  const enabled = Boolean(input && input.enabled);
  if (enabled && !url) throw new Error(t("err.gcNone"));
  const clean = { enabled: enabled, url: url, threadPerSite: !(input && input.threadPerSite === false) };
  PropertiesService.getScriptProperties().setProperty(STORAGE.GCHAT_JSON, JSON.stringify(clean));
  logMessage(`Google Chat saved (enabled=${clean.enabled}, threadPerSite=${clean.threadPerSite}).`, "LOG");
}

function describeGoogleChatForUi(allProps) {
  const s = getGoogleChatSettings(allProps);
  return { enabled: s.enabled, wanted: s.wanted, hasUrl: Boolean(s.url), masked: s.url ? maskWebhookUrl(s.url) : "", threadPerSite: s.threadPerSite };
}

// ---------- Mesajul ----------

/**
 * Google Chat are propriul markdown: *aldin*, _cursiv_, <adresă|text>. Un nume de site cu „*” sau „<”
 * ar strica formatarea, așa că le scoatem din textul nostru, nu din adresă.
 */
function googleChatSafe(s) {
  return String(s || "").replace(/[*_~`<>|]/g, "");
}

function googleChatText(v) {
  const lines = [`${GCHAT_ICON[v.category] || GCHAT_ICON.info} *${googleChatSafe(v.headline)}*`];
  if (v.reason) lines.push(googleChatSafe(v.reason));
  if (v.when) lines.push(googleChatSafe(v.when));
  if (v.advice) lines.push(`_${googleChatSafe(v.advice)}_`);
  if (/^https?:\/\//i.test(v.url || "")) lines.push(`<${v.url}|${googleChatSafe(v.site)}>`);
  // Limita oficială e 32 000 de octeți; cu marjă pentru diacritice și emoji.
  return clipText(lines.join("\n"), 4000);
}

/** Cheia firului: aceeași pentru același site, scurtă și fără caractere pe care Chat le-ar putea refuza. */
function googleChatThreadKey(site) {
  return `wm-${hmacHex(String(site || ""), "website-monitor-thread").slice(0, 24)}`;
}

function googleChatEndpoint(url, threaded) {
  return threaded ? `${url}&messageReplyOption=REPLY_MESSAGE_FALLBACK_TO_NEW_THREAD` : url;
}

async function postGoogleChat(url, body, threaded) {
  const params = {
    method: "post",
    contentType: "application/json; charset=UTF-8",
    payload: JSON.stringify(body),
    muteHttpExceptions: true,
    followRedirects: false,
    timeoutSeconds: CONFIG.RESILIENCE.HOOK_TIMEOUT_S
  };
  const endpoint = googleChatEndpoint(url, threaded);
  let last = { ok: false, code: 0, error: "" };
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const code = (await UrlFetchApp.fetch(endpoint, params)).getResponseCode();
      if (code >= 200 && code < 300) return { ok: true, code: code, error: "" };
      last = { ok: false, code: code, error: code === 403 || code === 404 ? `HTTP ${code} (webhook removed from the space?)` : `HTTP ${code}` };
      if (code < 500 && code !== 429) break;
    } catch (err) {
      last = { ok: false, code: 0, error: redactSecrets(String(err).split(endpoint).join(maskWebhookUrl(url)).split(url).join(maskWebhookUrl(url))) };
    }
    // 429 = am trecut de 1 mesaj/secundă pe spațiu. Încă o încercare după o pauză, apoi tura următoare.
    if (attempt === 1) (await Utilities.sleep(1500));
  }
  return last;
}

/** Un mesaj pe site, ca fiecare să intre în firul lui. Livrarea se numără pe site. */
async function deliverGoogleChat(settings, views) {
  const delivered = [];
  let lastError = "";
  const list = views.slice(0, GCHAT_MAX_MESSAGES_PER_RUN);
  for (let i = 0; i < list.length; i++) {
    const v = list[i];
    if (!hasSendBudget()) {
      lastError = "time budget spent";
      break;
    }
    if (i > 0) (await Utilities.sleep(GCHAT_SPACING_MS));
    const body = { text: googleChatText(v) };
    if (settings.threadPerSite) body.thread = { threadKey: googleChatThreadKey(v.site) };
    const res = (await postGoogleChat(settings.url, body, settings.threadPerSite));
    if (!res.ok) {
      lastError = res.error;
      logMessage(`Google Chat (${maskWebhookUrl(settings.url)}) refused: ${res.error}`, "WARN");
      break;
    }
    delivered.push(v.site);
  }
  if (views.length > list.length) logMessage(`Google Chat: ${views.length - list.length} alerts move to the next run (1 message per second per space).`, "WARN");
  return { delivered: delivered, error: lastError };
}

async function sendGoogleChatAlerts(alerts, settings) {
  const delivered = new Set();
  if (!settings.enabled || alerts.length === 0) return delivered;
  const views = sortBySeverity(alerts).map(webhookAlertView);
  (await deliverGoogleChat(settings, views)).delivered.forEach(s => delivered.add(s));
  return delivered;
}

async function sendGoogleChatTest(settings) {
  const res = (await deliverGoogleChat(Object.assign({}, settings, { enabled: true }), [webhookTestView()]));
  return { ok: res.delivered.length > 0, error: res.error };
}

// ===== 70_AuditLog.gs =====
// -----------------------------------------------------------------------------
// Log-uri în Google Sheets
// -----------------------------------------------------------------------------
function getAuditSheet(createIfMissing = true) {
  let spreadsheet;
  if (CONFIG.PERSISTENCE.SPREADSHEET_ID && CONFIG.PERSISTENCE.SPREADSHEET_ID.trim() !== "") {
    spreadsheet = SpreadsheetApp.openById(CONFIG.PERSISTENCE.SPREADSHEET_ID.trim());
  } else {
    spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  }

  if (!spreadsheet) {
    return null;
  }

  let sheet = spreadsheet.getSheetByName(CONFIG.PERSISTENCE.LOG_SHEET_NAME);
  if (sheet && createIfMissing) {
    // Foile create de v5.1 au antetul în engleză. Rescriem doar rândul 1, datele rămân.
    // Antetul urmează limba aleasă (rescriem doar rândul 1). Datele rămân coduri neutre.
    const headers = getAuditHeaders();
    const head = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
    if (String(head[0]) !== headers[0]) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    }
  }
  if (!sheet && createIfMissing) {
    logMessage(`Creez foaia "${CONFIG.PERSISTENCE.LOG_SHEET_NAME}"...`, "LOG");
    sheet = spreadsheet.insertSheet(CONFIG.PERSISTENCE.LOG_SHEET_NAME);
    const headerRange = sheet.getRange(1, 1, 1, AUDIT_COLUMN_KEYS.length);
    headerRange.setValues([getAuditHeaders()]);
    headerRange.setFontWeight("bold");
    headerRange.setBackground("#0f172a");
    headerRange.setFontColor("#ffffff");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function flushAuditEvents(events, allProps) {
  if (!CONFIG.SYSTEM.ENABLE_AUDIT_LOG || !Array.isArray(events) || events.length === 0) {
    return;
  }

  try {
    const sheet = getAuditSheet(true);
    if (!sheet) return;

    const rows = events.map(ev => [
      ev.timestamp || formatTimestamp(),
      ev.target || "unknown",
      ev.status === STATUS.OPERATIONAL ? STATUS.OPERATIONAL : STATUS.UNAVAILABLE,
      ev.httpCode || "-",
      typeof ev.responseTime === "number" ? ev.responseTime : "-",
      ev.errorType || "-",
      ev.errorDetails ? truncate(ev.errorDetails, 200) : "-",
      ev.retryAttempt > 0 ? `RETRY_${ev.retryAttempt}` : "-",
      ev.alertSent ? "YES" : "NO"
    ]);

    const startRow = sheet.getLastRow() + 1;
    sheet.getRange(startRow, 1, rows.length, AUDIT_COLUMN_KEYS.length).setValues(rows);
    maybeCleanupAuditLogs(sheet, allProps);
  } catch (err) {
    logMessage("Could not write to Google Sheets: " + err.toString(), "WARN");
  }
}

function maybeCleanupAuditLogs(sheet, allProps) {
  try {
    const lastCleanupStr = allProps[STORAGE.LAST_CLEANUP_TS];
    const lastCleanupMs = lastCleanupStr ? parseInt(lastCleanupStr, 10) : 0;
    const intervalMs = CONFIG.PERSISTENCE.CLEANUP_INTERVAL_HOURS * 3600 * 1000;

    if (!isNaN(lastCleanupMs) && (Date.now() - lastCleanupMs) < intervalMs) {
      return;
    }

    const lastRow = sheet.getLastRow();
    if (lastRow <= 1) {
      PropertiesService.getScriptProperties().setProperty(STORAGE.LAST_CLEANUP_TS, String(Date.now()));
      return;
    }

    const retentionMs = CONFIG.PERSISTENCE.LOG_RETENTION_DAYS * 24 * 60 * 60 * 1000;
    const cutoffMs = Date.now() - retentionMs;
    const numRows = lastRow - 1;
    const numCols = AUDIT_COLUMN_KEYS.length;
    const range = sheet.getRange(2, 1, numRows, numCols);
    const values = range.getValues();

    const retained = values.filter(row => {
      const val = row[0];
      if (val instanceof Date) return val.getTime() >= cutoffMs;
      const parsed = Date.parse(String(val).trim().replace(" ", "T"));
      return isNaN(parsed) ? true : parsed >= cutoffMs;
    });

    const deletedCount = values.length - retained.length;
    if (deletedCount > 0) {
      if (retained.length > 0) {
        sheet.getRange(2, 1, retained.length, numCols).setValues(retained);
      }
      sheet.getRange(2 + retained.length, 1, deletedCount, numCols).clearContent();
      logMessage(`Pruned ${deletedCount} log rows older than ${CONFIG.PERSISTENCE.LOG_RETENTION_DAYS} days.`, "LOG");
    }

    PropertiesService.getScriptProperties().setProperty(STORAGE.LAST_CLEANUP_TS, String(Date.now()));
  } catch (err) {
    logMessage("Warning while pruning the log: " + err.toString(), "WARN");
  }
}

function normalizeAuditStatus(raw) {
  const v = String(raw || "").trim().toUpperCase();
  return (v === "OPERATIONAL" || v === LEGACY_AUDIT_VALUE.UP) ? STATUS.OPERATIONAL : STATUS.UNAVAILABLE;
}

function normalizeAuditYes(raw) {
  const v = String(raw || "").trim().toUpperCase();
  return v === "YES" || v === LEGACY_AUDIT_VALUE.YES;
}

function getRecentAuditHistory(limit = 120) {
  try {
    const sheet = getAuditSheet(false);
    if (!sheet) return [];

    const lastRow = sheet.getLastRow();
    if (lastRow <= 1) return [];

    const count = Math.min(limit, lastRow - 1);
    const startRow = lastRow - count + 1;
    const values = sheet.getRange(startRow, 1, count, AUDIT_COLUMN_KEYS.length).getValues();

    return values.map(row => ({
      timestamp: row[0] instanceof Date ? formatTimestamp(row[0]) : String(row[0] || ""),
      target: String(row[1] || ""),
      status: normalizeAuditStatus(row[2]),
      httpCode: row[3] === "-" ? 0 : Number(row[3]) || 0,
      responseTime: row[4] === "-" ? 0 : Number(row[4]) || 0,
      // Codul pleacă spre browser; panoul îl traduce cu același dicționar.
      errorType: normalizeErrorTypeCode(row[5]),
      errorDetails: String(row[6] || "-"),
      retryStage: String(row[7] || "-"),
      alertSent: normalizeAuditYes(row[8])
    }));
  } catch (_) {
    return [];
  }
}

// ===== 80_WebApp.gs =====
// -----------------------------------------------------------------------------
// Puncte de intrare Web App și Google Sheets UI
// -----------------------------------------------------------------------------
/**
 * Panoul controlează Telegram, e-mailul, webhook-urile și lista de site-uri. Dacă cineva publică
 * Web App-ul cu acces „Anyone”, fără gardul ăsta oricine cu linkul ar putea trimite spam din contul tău.
 * Cu „Execute as: Me”, getActiveUser() e gol pentru oricine nu e proprietarul.
 */
function isOwnerSession() {
  try {
    const active = String(Session.getActiveUser().getEmail() || "").toLowerCase();
    const owner = String(Session.getEffectiveUser().getEmail() || "").toLowerCase();
    return active !== "" && active === owner;
  } catch (_) {
    return false;
  }
}

function assertOwner() {
  if (!isOwnerSession()) {
    throw new Error(t("err.access"));
  }
}

/** Folosit din Index.html: <?!= include('ui/Styles'); ?> — așa fiecare bucată de UI stă în fișierul ei. */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * Datele cu care pornește panoul, injectate direct în pagină: limba, dicționarul, lista de limbi.
 * Fără ele, primul ecran ar apărea în engleză și apoi ar „sări” în limba aleasă.
 * Escapăm „<” ca un text tradus care conține „</script>” să nu poată rupe pagina.
 */
function buildUiBootJson() {
  const lang = getLanguage();
  const boot = {
    version: APP_VERSION,
    i18n: getUiDictionary(lang),
    languages: listLanguages()
  };
  return JSON.stringify(boot).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

function renderDashboardHtml() {
  const template = HtmlService.createTemplateFromFile("Index");
  template.bootJson = buildUiBootJson();
  template.lang = getLanguage();
  return template.evaluate();
}

/** Pagina de setări rapide, cu datele deja în ea. */
function renderSettingsHtml() {
  const template = HtmlService.createTemplateFromFile("Settings");
  let panelUrl = "";
  try {
    panelUrl = ScriptApp.getService().getUrl() || "";
  } catch (_) {}
  template.bootJson = JSON.stringify({
    settings: describeMonitorSettings_(PropertiesService.getScriptProperties().getProperties()),
    panelUrl: panelUrl
  }).replace(/</g, "\\u003c");
  return template.evaluate()
    .setTitle("Website Monitor — setări rapide")
    .addMetaTag("viewport", "width=device-width, initial-scale=1");
}

function doGet(e) {
  if (!isOwnerSession()) {
    const title = escapeHtml(t("web.denied.title"));
    return HtmlService.createHtmlOutput(
      `<!DOCTYPE html><meta charset='utf-8'><title>${title}</title>` +
      `<p style='font-family:sans-serif;padding:2rem'>${escapeHtml(t("web.denied.body"))}</p>`
    ).setTitle(t("web.denied.title"));
  }
  // ?page=settings → setările rapide; orice altceva → panoul. Garda de proprietar e mai sus, pentru ambele.
  const page = e && e.parameter ? String(e.parameter.page || "") : "";
  if (page === "settings") return renderSettingsHtml();
  return renderDashboardHtml()
    .setTitle(t("app.title"))
    .addMetaTag("viewport", "width=device-width, initial-scale=1")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu("Website Monitor")
      .addItem(t("menu.open"), "openDashboardModal")
      .addSeparator()
      .addItem(t("menu.run"), "runNow")
      .addItem(t("menu.trigger"), "installTrigger")
      .addToUi();
  } catch (_) {
    // Ignorăm când scriptul rulează standalone fără container Sheet activ
  }
}

function openDashboardModal() {
  const html = renderDashboardHtml()
    .setWidth(1280)
    .setHeight(840);
  SpreadsheetApp.getUi().showModalDialog(html, t("app.title"));
}

// ===== 81_Api.gs =====
// -----------------------------------------------------------------------------
// API RPC pentru Interfața Grafică (google.script.run)
// -----------------------------------------------------------------------------
function apiGetDashboardData() {
  assertOwner();
  const allProps = PropertiesService.getScriptProperties().getProperties();
  const targets = getConfiguredTargets(allProps);
  const stateMap = loadAllTargetStates(targets, allProps);
  const creds = getTelegramCredentials(allProps);
  const triggers = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === "executeBatch");
  const history = getRecentAuditHistory(120);

  // Calculăm disponibilitatea pe fiecare target din fereastra de audit
  const statsByTarget = {};
  for (const row of history) {
    if (!statsByTarget[row.target]) {
      statsByTarget[row.target] = { total: 0, ok: 0 };
    }
    statsByTarget[row.target].total++;
    if (row.status === STATUS.OPERATIONAL) {
      statsByTarget[row.target].ok++;
    }
  }

  const nowMs = Date.now();
  const mail = getEmailSettings(allProps);
  return {
    version: APP_VERSION,
    serverTime: formatTimestamp(),
    timezone: CONFIG.SYSTEM.TIMEZONE,
    email: {
      enabled: mail.enabled,
      wanted: mail.wanted,
      recipients: mail.recipients.join(", "),
      historyMode: mail.historyMode,
      sheetLinked: Boolean(getHistorySheetInfo()),
      ownerEmail: getOwnerEmail()
    },
    defaultPollingMinutes: CONFIG.RESILIENCE.DEFAULT_POLLING_MINUTES,
    failureThreshold: getFailureThreshold_(allProps),
    monitor: describeMonitorSettings_(allProps),
    quickSettingsUrl: quickSettingsUrl_(),
    triggerActive: triggers.length > 0,
    triggerMinutes: parseInt(allProps[STORAGE.TRIGGER_MINUTES], 10) || 1,
    runtimeTodayMin: Math.round(parseRuntimeToday(allProps, nowMs) / 60000),
    runtimeThrottled: isRuntimeThrottled(allProps, nowMs),
    lang: getLanguage(),
    channels: getReadyChannelIds(allProps),
    webhooks: describeWebhooksForUi(allProps),
    customHooks: describeCustomWebhooksForUi(allProps),
    discord: describeDiscordForUi(allProps),
    googleChat: describeGoogleChatForUi(allProps),
    calendar: describeCalendarForUi(allProps),
    telegram: {
      configured: creds.isValid,
      maskedToken: creds.maskedToken,
      chatId: creds.isValid ? creds.chatId : ""
    },
    targets: targets.map(t => {
      const s = stateMap[t.name] || createDefaultState();
      const st = statsByTarget[t.name];
      const u7 = uptimeFromDaily(s.daily, 7, nowMs);
      const u30 = uptimeFromDaily(s.daily, 30, nowMs);
      const u1 = uptimeFromDaily(s.daily, 1, nowMs);
      // Contorul zilnic e sursa bună; jurnalul din Sheet rămâne doar plasă pentru stări vechi fără contor.
      const uptimePct = u7
        ? u7.pct
        : (st && st.total > 0
          ? Number(((st.ok / st.total) * 100).toFixed(1))
          : (s.lastCheckMs > 0 ? (s.status === STATUS.OPERATIONAL ? 100 : 0) : null));

      return {
        name: t.name,
        url: t.url,
        expectedCodes: t.expectedCodes,
        expectedBodySubstring: t.expectedBodySubstring,
        forbiddenBodySubstrings: t.forbiddenBodySubstrings,
        pollingIntervalMinutes: t.pollingIntervalMinutes,
        validateSsl: t.validateSsl,
        followRedirects: t.followRedirects,
        enabled: t.enabled,
        uptimePct: uptimePct,
        uptimeToday: u1 ? u1.pct : null,
        uptime30d: u30 ? u30.pct : null,
        checks7d: u7 ? u7.total : 0,
        state: {
          status: s.status,
          notifiedStatus: s.notifiedStatus,
          httpCode: s.httpCode,
          responseTime: s.responseTime,
          lastCheckTime: s.lastCheckTime,
          lastCheckMs: s.lastCheckMs,
          lastStateChange: s.lastStateChange,
          consecutiveFailures: s.consecutiveFailures,
          retryAttempt: s.retryAttempt,
          lastErrorType: s.lastErrorType,
          lastErrorLabel: s.lastErrorType ? getErrorInfo(s.lastErrorType).label : null,
          errorCategory: s.status === STATUS.OPERATIONAL ? "up" : getErrorInfo(s.lastErrorType).category,
          calendarIncidentOpen: Boolean(s.calendarEventId)
        }
      };
    }),
    history: history
  };
}

function apiSaveTargets(targetsList, renameMap = null) {
  assertOwner();
  // Sub blocaj: o tură care rulează acum nu mai poate rescrie starea unui site șters sau redenumit.
  withScriptLock(() => saveConfiguredTargets(targetsList, renameMap));
  return apiGetDashboardData();
}

function apiSaveTelegramSettings(botToken, chatId) {
  assertOwner();
  const allProps = PropertiesService.getScriptProperties().getProperties();
  const current = getTelegramCredentials(allProps);
  const effectiveToken = (botToken && String(botToken).trim() !== "")
    ? String(botToken).trim()
    : (current.isValid ? current.token : "");

  setTelegramCredentials(effectiveToken, chatId);
  return apiGetDashboardData();
}

async function apiSendTestTelegram() {
  assertOwner();
  const allProps = PropertiesService.getScriptProperties().getProperties();
  const creds = getTelegramCredentials(allProps);
  if (!creds.isValid) {
    throw new Error(t("err.tgNotConfigured"));
  }

  const msg = [
    `🔵 <b>${escapeHtml(t("tg.test.title"))}</b>`,
    escapeHtml(t("tg.test.body")),
    `<i>${escapeHtml(t("common.serverTime", { t: formatTimestamp() }))}</i>`,
    "",
    "<i>Website Monitor</i>"
  ].join("\n");

  const ok = (await sendTelegramHtml(msg, "TEST_UI", creds));
  if (!ok) {
    throw new Error(t("err.tgRejected"));
  }
  return { ok: true, sentAt: formatTimestamp() };
}

function apiSaveCalendarSettings(enabled, mode, customId) {
  assertOwner();
  setCalendarSettings(Boolean(enabled), String(mode || ""), customId);
  return apiGetDashboardData();
}

function apiSendTestCalendarEvent() {
  assertOwner();
  const settings = getCalendarSettings();
  if (!settings.enabled) {
    throw new Error(t("err.calNotEnabled"));
  }
  const calendar = resolveIncidentCalendar(settings, true);
  const start = new Date();
  const end = new Date(start.getTime() + CONFIG.CALENDAR.TEST_EVENT_MINUTES * 60000);
  const event = calendar.createEvent(`🧪 ${t("cal.t.test")}`, start, end, {
    description: [
      t("cal.test.l1"),
      t("common.serverTime", { t: formatTimestamp(start) }),
      t("cal.test.l2"),
      "",
      "— Website Monitor"
    ].join("\n")
  });
  event.setColor(CalendarApp.EventColor.CYAN);
  return { ok: true, calendarName: calendar.getName(), start: formatTimestamp(start) };
}

function apiSaveEmailSettings(enabled, recipients, historyMode) {
  assertOwner();
  setEmailSettings(Boolean(enabled), recipients, String(historyMode || "link"));
  return apiGetDashboardData();
}

async function apiSendTestEmail() {
  assertOwner();
  const allProps = PropertiesService.getScriptProperties().getProperties();
  const settings = getEmailSettings(allProps);
  if (settings.recipients.length === 0) {
    throw new Error(t("err.mailSaveFirst"));
  }
  const history = prepareHistory(settings, allProps);
  if (!(await sendMail(settings, buildTestEmail(history), history.blobs))) {
    throw new Error(t("err.mailFailed"));
  }
  return { ok: true, to: settings.recipients.join(", "), attachments: history.blobs.length, linked: Boolean(history.sheet) };
}

function apiSaveWebhooks(enabled, hooks, secret) {
  assertOwner();
  setWebhookSettings(Boolean(enabled), Array.isArray(hooks) ? hooks : [], secret);
  return apiGetDashboardData();
}

async function apiSendTestWebhook() {
  assertOwner();
  const settings = getWebhookSettings();
  if (settings.hooks.length === 0) {
    throw new Error(t("err.hookNone"));
  }
  const result = (await sendWebhookTest(settings));
  if (result.ok === 0) {
    throw new Error(t("err.hookFailed", { detail: result.lastError || "-" }));
  }
  return { ok: result.ok, total: settings.hooks.length, lastError: result.lastError };
}

/** Canalul Discord. cfg = { enabled, url, threadId, mention, mentionId, silentRecovery }; url gol = păstrează. */
function apiSaveDiscord(cfg) {
  assertOwner();
  setDiscordSettings(cfg && typeof cfg === "object" ? cfg : {});
  return apiGetDashboardData();
}

async function apiSendTestDiscord() {
  assertOwner();
  const settings = getDiscordSettings();
  if (!settings.url) throw new Error(t("err.dcNone"));
  // Ca la webhook-ul custom: testul merge și cu comutatorul oprit.
  const res = (await sendDiscordTest(settings));
  if (!res.ok) throw new Error(t("err.dcFailed", { detail: res.error || "-" }));
  return { ok: true };
}

/** Canalul Google Chat. cfg = { enabled, url, threadPerSite }; url gol = păstrează, „-” = șterge. */
function apiSaveGoogleChat(cfg) {
  assertOwner();
  withScriptLock(() => setGoogleChatSettings(cfg && typeof cfg === "object" ? cfg : {}));
  return apiGetDashboardData();
}

async function apiSendTestGoogleChat() {
  assertOwner();
  const settings = getGoogleChatSettings();
  if (!settings.url) throw new Error(t("err.gcNone"));
  const res = (await sendGoogleChatTest(settings));
  if (!res.ok) throw new Error(t("err.gcFailed", { detail: res.error || "-" }));
  return { ok: true };
}

/**
 * Webhook-urile custom (maximum 10). cfg = { id, label, enabled, url, method, template, headerName, headerValue }.
 * id gol = adaugă unul nou. url gol = păstrează adresa, „-” = o șterge; headerValue la fel.
 */
function apiSaveCustomWebhook(cfg) {
  assertOwner();
  saveCustomWebhook(cfg && typeof cfg === "object" ? cfg : {});
  return apiGetDashboardData();
}

function apiDeleteCustomWebhook(id) {
  assertOwner();
  deleteCustomWebhook(String(id || ""));
  return apiGetDashboardData();
}

async function apiSendTestCustomWebhook(id) {
  assertOwner();
  const hook = getCustomWebhookList().find(h => h.id === String(id || ""));
  if (!hook) throw new Error(t("err.cwGone"));
  if (!hook.url) throw new Error(t("err.cwNone"));
  // Testul merge și cu comutatorul oprit: vrei să vezi că adresa e bună înainte să pornești alertele.
  const res = (await sendCustomWebhookTest(Object.assign({}, hook, { enabled: true }), getWebhookSettings().secret));
  if (!res.ok) throw new Error(t("err.cwFailed", { detail: res.error || "-" }));
  return { ok: true, method: hook.method };
}

/**
 * Schimbă limba peste tot: panou, alerte, e-mail, Calendar, antetul foii.
 * Întoarce dicționarul nou + datele panoului, ca browserul să se re-traducă fără reîncărcare.
 */
function apiSetLanguage(code) {
  assertOwner();
  const lang = normalizeLang(code);
  PropertiesService.getScriptProperties().setProperty(STORAGE.LANG, lang);
  setRuntimeLanguage(lang);
  return { i18n: getUiDictionary(lang), dashboard: apiGetDashboardData() };
}

function apiToggleTrigger(enable) {
  assertOwner();
  if (enable) {
    installTrigger();
  } else {
    const existing = ScriptApp.getProjectTriggers();
    for (const trigger of existing) {
      if (trigger.getHandlerFunction() === "executeBatch") {
        ScriptApp.deleteTrigger(trigger);
      }
    }
    logMessage("Automatic trigger stopped from the dashboard.", "LOG");
  }
  return apiGetDashboardData();
}

async function apiRunManualCheck() {
  assertOwner();
  (await executeBatch(true, null));
  return apiGetDashboardData();
}

async function apiRunSingleTargetCheck(targetName) {
  assertOwner();
  (await executeBatch(true, targetName));
  return apiGetDashboardData();
}

function apiResetStates() {
  assertOwner();
  // Sub blocaj: în v6.2 tura în curs salva peste reset și contoarele reveneau.
  withScriptLock(() => resetAllStates());
  return apiGetDashboardData();
}

/** Adresa paginii de setări rapide. Goală când web app-ul nu e publicat (panoul deschis din foaie). */
function quickSettingsUrl_() {
  try {
    const url = ScriptApp.getService().getUrl();
    return url ? `${url}?page=settings` : "";
  } catch (_) {
    return "";
  }
}

// ===== 90_Admin.gs =====
// -----------------------------------------------------------------------------
// Funcții administrative directe din editorul GAS
// -----------------------------------------------------------------------------
/**
 * Trigger-ul bate la intervalul din pagina de setări rapide (1, 5 sau 10 minute, implicit 10).
 * v6.3 îl alegea singur după intervalele site-urilor; acum decizia e a ta, iar plafonul de cotă din
 * 30_State are grijă ca nici la 1 minut Google să nu oprească scriptul.
 * Argumentul e ignorat: meniul sau un trigger pot pasa un obiect-eveniment.
 */
function installTrigger() {
  const minutes = getMonitorIntervalMinutes_();
  let removed = 0;
  for (const trigger of ScriptApp.getProjectTriggers()) {
    if (trigger.getHandlerFunction() === "executeBatch") {
      ScriptApp.deleteTrigger(trigger);
      removed++;
    }
  }

  ScriptApp.newTrigger("executeBatch")
    .timeBased()
    .everyMinutes(minutes)
    .create();
  PropertiesService.getScriptProperties().setProperty(STORAGE.TRIGGER_MINUTES, String(minutes));
  invalidateNextDueGate();

  logMessage(`Trigger installed every ${minutes} min (${removed} old removed).`, "LOG");
  return minutes;
}

async function runNow() {
  (await executeBatch(true, null));
}

function pruneOrphanedStates(knownTargets = null) {
  const props = PropertiesService.getScriptProperties();
  const allProps = props.getProperties();
  const list = knownTargets || getConfiguredTargets(allProps);
  const validKeys = new Set(list.map(t => `${STORAGE.STATE_PREFIX}${t.name}`));

  let deleted = 0;
  const orphanStateKeys = [];
  for (const key of Object.keys(allProps)) {
    const isLegacy = STORAGE.LEGACY_PREFIXES.some(p => key.startsWith(p));
    const isOrphan = key.startsWith(STORAGE.STATE_PREFIX) && !validKeys.has(key);
    if (isLegacy || isOrphan) {
      props.deleteProperty(key);
      deleted++;
      if (isOrphan) orphanStateKeys.push(key);
    }
  }
  // v6.2 ștergea doar din Properties. Copia din Cache trăia încă 6 ore: un site șters și readăugat
  // pornea cu starea veche („deja anunțat ca picat”) și nu mai trimitea alerta de cădere.
  if (orphanStateKeys.length > 0) {
    try {
      CacheService.getScriptCache().removeAll(orphanStateKeys);
    } catch (_) { /* fără Properties, loadAllTargetStates nu mai ia nimic din Cache oricum */ }
  }

  if (deleted > 0) {
    logMessage(`Deleted ${deleted} stale or orphan keys.`, "LOG");
  }
}

function resetAllStates() {
  const cache = CacheService.getScriptCache();
  const props = PropertiesService.getScriptProperties();
  const targets = getConfiguredTargets(props.getProperties());
  const keys = targets.map(t => `${STORAGE.STATE_PREFIX}${t.name}`);

  if (keys.length > 0) {
    try {
      cache.removeAll(keys);
    } catch (_) {}
    keys.forEach(k => props.deleteProperty(k));
  }

  pruneOrphanedStates(targets);
  invalidateNextDueGate();
  logMessage("States reset.", "LOG");
}

// ===== i18n/cs.gs =====
// Website Monitor — Čeština
// Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)
(globalThis.WM_I18N = globalThis.WM_I18N || {}).cs = {
  meta: { name: "Čeština", plural: "cs", dec: "," },
  strings: {
    "app.title": "Website Monitor — Přehled",
    "web.denied.title": "Přístup odepřen",
    "web.denied.body": "Přístup odepřen. Tento přehled je soukromý.",
    "menu.open": "Otevřít přehled",
    "menu.run": "Zkontrolovat všechny weby teď",
    "menu.trigger": "Spustit automatickou kontrolu",

    "err.TIMEOUT.label": "Neodpovídá včas",
    "err.TIMEOUT.plain": "Server neodpověděl včas. Návštěvníci vidí stránku, která se donekonečna načítá.",
    "err.TIMEOUT.advice": "Zkontroluj, jestli server není přetížený nebo zastavený. Pokud běží u hostingu, mrkni na jejich stavovou stránku.",
    "err.DNS_FAILED.label": "Doménu nelze najít",
    "err.DNS_FAILED.plain": "Adresa webu nikam nevede. Návštěvníci dostanou „web není dostupný“.",
    "err.DNS_FAILED.advice": "Ověř, že doména nevypršela a že DNS záznamy u registrátora jsou správně.",
    "err.CERT_INVALID.label": "Neplatný SSL certifikát",
    "err.CERT_INVALID.plain": "Web běží, ale jeho bezpečnostní certifikát vypršel nebo je špatný. Prohlížeče ukazují červené varování, které návštěvníky odradí.",
    "err.CERT_INVALID.advice": "Obnov certifikát (Let's Encrypt, Cloudflare nebo hosting) a ujisti se, že pokrývá přesně tuto doménu.",
    "err.CONNECTION_REFUSED.label": "Server odmítá spojení",
    "err.CONNECTION_REFUSED.plain": "Server tam je, ale zavírá dveře všem. Obvykle je zastavená webová služba.",
    "err.CONNECTION_REFUSED.advice": "Restartuj webový server (Apache/Nginx) nebo zkontroluj firewall.",
    "err.HTTP_ERROR.label": "Server odpovídá chybou",
    "err.HTTP_ERROR.plain": "Server odpovídá, ale chybovým kódem místo stránky.",
    "err.HTTP_ERROR.advice": "Podívej se do logů serveru nebo aplikace (PHP, databáze).",
    "err.CONTENT_MISMATCH.label": "Špatná stránka",
    "err.CONTENT_MISMATCH.plain": "Stránka se načte, ale obsah nesedí: chybí očekávaný text nebo se objeví chybová hláška.",
    "err.CONTENT_MISMATCH.advice": "Otevři web v prohlížeči. Nejčastěji spadla databáze nebo je hostingový účet pozastavený.",
    "err.UNKNOWN.label": "Neznámá chyba",
    "err.UNKNOWN.plain": "Web se nepodařilo zkontrolovat a důvod není jasný.",
    "err.UNKNOWN.advice": "Otevři web sám a projdi logy.",

    "http.none": "bez odpovědi",
    "http.ok": "OK",
    "http.server": "chyba serveru",
    "http.client": "chyba požadavku",
    "http.301": "trvale přesunuto",
    "http.302": "dočasné přesměrování",
    "http.400": "chybný požadavek",
    "http.401": "vyžaduje přihlášení",
    "http.403": "přístup zakázán",
    "http.404": "stránka nenalezena",
    "http.408": "vypršel čas požadavku",
    "http.429": "příliš mnoho požadavků, server brzdí",
    "http.500": "vnitřní chyba serveru",
    "http.502": "chybná brána, server za ní neodpovídá",
    "http.503": "služba nedostupná, přetížená nebo v údržbě",
    "http.504": "vypršel čas brány",
    "http.520": "Cloudflare: neznámá chyba ze serveru",
    "http.521": "Cloudflare: server nejede",
    "http.522": "Cloudflare: vypršelo spojení",
    "http.523": "Cloudflare: server nedosažitelný",
    "http.524": "Cloudflare: server odpovídal příliš dlouho",
    "http.525": "Cloudflare: selhal SSL handshake",
    "http.526": "Cloudflare: neplatný certifikát na serveru",

    "u.second": { one: "{n} sekunda", few: "{n} sekundy", other: "{n} sekund" },
    "u.minute": { one: "{n} minuta", few: "{n} minuty", other: "{n} minut" },
    "u.hour": { one: "{n} hodina", few: "{n} hodiny", other: "{n} hodin" },
    "u.day": { one: "{n} den", few: "{n} dny", other: "{n} dní" },
    "dur.and": "{a} a {b}",
    "dur.secDec": "{n} sekundy",

    "status.up": "Běží",
    "status.down": "Nejede",
    "status.ssl": "Běží, ale s neplatným certifikátem",
    "status.content": "Načte se, ale ukazuje špatný obsah",
    "head.up": "{name} zase běží",
    "head.down": "{name} nejede",
    "head.ssl": "{name}: problém se SSL certifikátem",
    "head.content": "{name}: stránka ukazuje špatný obsah",
    "reason.upAfter": "Web nejel {d}. Návštěvníci ho zase můžou používat.",
    "reason.up": "Návštěvníci ho zase můžou používat.",
    "reason.http": "Server odpovídá chybou {code}. Návštěvníci web nevidí.",
    "since.down": "Nejede od",
    "since.issue": "Problém od",
    "alert.sinceFor": "{since} {t}, tedy už {d}",
    "alert.recoveredAt": "Zase běží od {t}",
    "alert.between": "Mezi {a} a {b}.",
    "alert.nowResponse": "Teď odpovídá: {code}, za {ms}",
    "alert.batch": "měřeno hromadně",
    "alert.whatToDo": "Co můžeš udělat: {advice}",
    "alert.code": "kód {code}",
    "alert.nDown": { one: "{n} web nejede", few: "{n} weby nejedou", other: "{n} webů nejede" },
    "alert.nUp": { one: "{n} zase běží", few: "{n} zase běží", other: "{n} zase běží" },
    "common.serverTime": "Čas serveru: {t}",

    "tg.test.title": "Telegram je připojený",
    "tg.test.body": "Odteď ti sem přijde upozornění, když web spadne a když se vrátí.",

    "mail.label.down": "NEJEDE",
    "mail.label.ssl": "SSL CERTIFIKÁT",
    "mail.label.content": "ŠPATNÝ OBSAH",
    "mail.label.up": "ZASE BĚŽÍ",
    "mail.label.info": "INFO",
    "mail.lead.bad": { one: "Pozor: jeden z tvých webů potřebuje pozornost. Tohle se děje.", few: "Pozor: {n} tvoje weby potřebují pozornost. Tohle se děje.", other: "Pozor: {n} tvých webů potřebuje pozornost. Tohle se děje." },
    "mail.lead.good": { one: "Dobrá zpráva: všechno je zase v pořádku.", few: "Dobrá zpráva: všechny {n} weby jsou zase v pořádku.", other: "Dobrá zpráva: všech {n} webů je zase v pořádku." },
    "mail.lead.mixed": "Smíšené zprávy: potíže má ještě {n}, vrátilo se {m}. Nejhorší jsou nahoře.",
    "mail.s.downFor": "Nejede už",
    "mail.s.wasDown": "Nejel",
    "mail.s.response": "Odpověď",
    "mail.s.uptime": "Dostupnost 7 dní",
    "mail.strip.title": "Posledních 30 dní",
    "mail.strip.ago": "před 30 dny",
    "mail.strip.today": "Dnes",
    "mail.strip.noData": "bez dat",
    "mail.details": "TECHNICKÉ PODROBNOSTI",
    "mail.r.address": "Adresa",
    "mail.r.status": "Stav",
    "mail.r.http": "Kód HTTP",
    "mail.r.response": "Doba odezvy",
    "mail.r.downExact": "Přesná délka výpadku",
    "mail.r.unreported": "Výpadek nenahlášen včas",
    "mail.r.type": "Druh problému",
    "mail.r.internal": "Interní kód",
    "mail.r.message": "Technická zpráva",
    "mail.r.failures": "Chyb za sebou",
    "mail.r.advice": "Co můžeš udělat",
    "mail.r.uptime7": "Dostupnost, posledních 7 dní",
    "mail.r.interval": "Kontrolováno každých",
    "mail.r.ssl": "Kontrola SSL certifikátu",
    "mail.v.uptime7": "{pct} % ({ok} z {total} kontrol v pořádku)",
    "mail.v.on": "zapnutá",
    "mail.v.off": "vypnutá",
    "mail.footer": "Odesláno z Website Monitor · čas serveru {t}",
    "mail.subj.upAfter": "{name} zase běží po {d}",
    "mail.att.none": "Zatím není co přiložit.",
    "mail.att.off": "Přílohy s historií jsou v nastavení vypnuté.",
    "mail.att.full": "kompletní historie kontrol ({n} řádků{zip})",
    "mail.att.zip": ", zabalená do ZIP, protože je velká",
    "mail.att.daily": "denní přehled dostupnosti (webo-dnů: {n})",
    "mail.att.note": "V příloze: {list}. Oba soubory se otevřou rovnou v Excelu nebo Google Tabulkách.",
    "mail.att.and": " a ",
    "mail.sheet.open": "Otevřít v Google Tabulkách",
    "mail.sheet.note": "Každá kontrola, živě, ve tvé Google Tabulce",
    "mail.att.failed": "(Historii se tentokrát nepodařilo přiložit.)",
    "mail.test.subject": "Website Monitor: test vyšel",
    "mail.test.title": "Upozorňovací e-maily fungují",
    "mail.test.body": "Níže vidíš, jak vypadá každý druh upozornění. Jsou to jen ukázky: tvoje weby jsou v pořádku.",
    "mail.test.pre": "Test vyšel. Takhle vypadají tvoje upozornění.",
    "mail.test.lead": "Ahoj! Tohle je jen test, nic se nerozbilo. Posíláme ho, abys věděl, jak bude vypadat skutečné upozornění.",

    "csv.h.time": "Datum a čas",
    "csv.h.site": "Web",
    "csv.h.status": "Stav",
    "csv.h.http": "Kód HTTP",
    "csv.h.ms": "Doba odezvy (ms)",
    "csv.h.type": "Druh problému",
    "csv.h.details": "Podrobnosti",
    "csv.h.retry": "Krok potvrzení",
    "csv.h.alert": "Upozornění odesláno",
    "csv.d.site": "Web",
    "csv.d.day": "Den",
    "csv.d.checks": "Kontroly",
    "csv.d.ok": "V pořádku",
    "csv.d.pct": "Dostupnost %",
    "csv.up": "BĚŽÍ",
    "csv.down": "NEJEDE",
    "csv.yes": "ANO",
    "csv.no": "NE",
    "csv.retry": "Opakovaná kontrola {n}",

    "cal.desc": "Výpadky automaticky zjištěné nástrojem Website Monitor.",
    "cal.pending": "(vytvoří se při prvním výpadku)",
    "cal.t.down": "NEJEDE · {name}",
    "cal.t.up": "VYŘEŠENO · {name} · {d}",
    "cal.t.test": "TEST · Website Monitor",
    "cal.l.site": "Web: {v}",
    "cal.l.url": "URL: {v}",
    "cal.l.start": "Začátek výpadku: {v}",
    "cal.l.back": "Zase běží: {v}",
    "cal.l.total": "Celková délka: {v}",
    "cal.l.firstOk": "První dobrá odpověď: {code} za {ms}",
    "cal.l.what": "Co se děje: {v}",
    "cal.l.http": "Kód HTTP: {v}",
    "cal.l.advice": "Co můžeš udělat: {v}",
    "cal.l.detail": "Detail: {v}",
    "cal.l.failures": "Chyb za sebou: {v}",
    "cal.l.lastCheck": "Poslední kontrola: {v}",
    "cal.test.l1": "Testovací událost vytvořená z přehledu Website Monitor.",
    "cal.test.l2": "Když ji vidíš, skutečné výpadky budou chodit přesně do tohoto kalendáře. Klidně ji smaž.",

    "hook.test.title": "Webhook připojen",
    "hook.test.body": "Odteď bude Website Monitor posílat upozornění i sem.",

    "err.access": "Přístup odepřen. Tento přehled může používat jen vlastník skriptu.",
    "err.targetsArray": "Seznam webů musí být seznam.",
    "err.targetInvalid": "Neplatné nastavení pro „{name}“. Zkontroluj název a veřejnou adresu (http/https).",
    "err.targetDuplicate": "Web s názvem „{name}“ už existuje. Používej jedinečné názvy.",
    "err.targetNotFound": "Web „{name}“ v seznamu není.",
    "err.tgBoth": "Je potřeba token bota i Chat ID.",
    "err.tgToken": "Token bota nevypadá správně (má tvar 123456789:ABCdef...).",
    "err.tgChat": "Chat ID musí být číslo, např. 123456789 nebo -100...",
    "err.tgNotConfigured": "Nejdřív ulož token bota a Chat ID.",
    "err.tgRejected": "Telegram zprávu odmítl. Zkontroluj, že jsi botovi poslal /start a že ID je správně.",
    "err.mailInvalid": "„{addr}“ nevypadá jako platná e-mailová adresa.",
    "err.mailMax": "Nejvýš {n} příjemců. Google omezuje, kolik e-mailů může skript denně poslat.",
    "err.mailNone": "Zadej aspoň jednu e-mailovou adresu.",
    "err.mailSaveFirst": "Nejdřív ulož aspoň jednu e-mailovou adresu.",
    "err.mailFailed": "E-mail neodešel. Zkontroluj adresu nebo denní kvótu Googlu (viz Executions v editoru).",
    "err.calCustomMissing": "ID vlastního kalendáře chybí nebo má špatný tvar.",
    "err.calNotFound": "Kalendář „{id}“ neexistuje nebo k němu nemáš přístup.",
    "err.calIdInvalid": "Neplatné ID kalendáře. Najdeš ho v Kalendáři Google → Nastavení kalendáře → Integrace kalendáře.",
    "err.calNotEnabled": "Nejdřív zapni a ulož zápis do kalendáře.",
    "err.busy": "Právě běží jiná kontrola. Zkus to znovu za pár sekund.",
    "err.hookUrl": "Adresa webhooku musí začínat https:// a vést na veřejný server.",
    "err.hookNtfy": "Pro ntfy použij celou adresu tématu, např. https://ntfy.sh/moje-upozorneni.",
    "err.hookMax": "Nejvýš {n} webhooků.",
    "err.hookNone": "Nejdřív přidej aspoň jednu adresu webhooku.",
    "err.hookSecret": "Podpisové tajemství musí mít aspoň 16 znaků, nebo zůstat prázdné.",
    "err.hookFailed": "Žádný webhook test nepřijal ({detail}). Zkontroluj adresu.",

    "ui.loading": "Načítání...",
    "ui.updatedAt": "Aktualizováno v {t}",
    "ui.navAria": "Hlavní části",
    "ui.tab.dashboard": "Přehled",
    "ui.tab.settings": "Nastavení",
    "ui.auto.title": "Přehled se sám obnovuje každou minutu",
    "ui.auto.off": "Auto: vyp.",
    "ui.auto.on": "Auto: každou minutu",
    "ui.auto.toast": "Přehled se teď sám obnovuje každou minutu.",
    "ui.theme.aria": "Přepnout mezi tmavým a světlým motivem",
    "ui.theme.dark": "Motiv: tmavý",
    "ui.theme.light": "Motiv: světlý",
    "ui.lang.aria": "Jazyk",
    "ui.lang.toast": "Jazyk změněn.",
    "ui.refresh": "Obnovit",
    "ui.runNow": "Zkontrolovat teď",
    "ui.busy.loading": "Načítám...",
    "ui.busy.checking": "Kontroluji...",
    "ui.busy.saving": "Ukládám...",
    "ui.busy.sending": "Odesílám...",
    "ui.busy.creating": "Vytvářím...",
    "ui.busy.applying": "Používám...",
    "ui.busy.resetting": "Nuluji...",
    "ui.busy.verifying": "Ověřuji přístup...",
    "ui.toast.allChecked": "Všechny weby zkontrolovány.",
    "ui.toast.loadFail": "Data se nepodařilo načíst: {msg}",
    "ui.common.save": "Uložit",
    "ui.common.sendTest": "Poslat test",
    "ui.common.off": "Vypnuto",
    "ui.common.active": "Aktivní",
    "ui.common.error": "Chyba",

    "kpi.uptime.label": "Dostupnost · 7 dní",
    "kpi.uptime.meta0": "Všechny aktivní weby",
    "kpi.uptime.checks": { one: "{n} kontrola za posledních 7 dní", few: "{n} kontroly za posledních 7 dní", other: "{n} kontrol za posledních 7 dní" },
    "kpi.uptime.none": "Objeví se po prvních kontrolách",
    "kpi.online.label": "Weby, které běží",
    "kpi.online.problems": { one: "{n} web má potíže", few: "{n} weby mají potíže", other: "{n} webů má potíže" },
    "kpi.online.allPaused": "všechny běží · pozastaveno: {n}",
    "kpi.online.all": "všechny běží",
    "kpi.lat.label": "Průměrná doba odezvy",
    "kpi.lat.meta0": "Jak dlouho návštěvník čeká na první bajt",
    "kpi.lat.range": "nejrychlejší {a} ms · nejpomalejší {b} ms",
    "kpi.lat.none": "Stiskni „Zkontrolovat teď“ pro měření",
    "kpi.eng.label": "Automatická kontrola",
    "kpi.eng.on": "Zapnutá",
    "kpi.eng.off": "Vypnutá",
    "kpi.eng.channels": "Upozornění přes {list}",
    "kpi.eng.none": "Žádná upozornění nejsou nastavená: nedozvíš se, když web spadne!",
    "ch.telegram": "Telegram",
    "ch.email": "e-mail",
    "ch.webhook": "webhooky",
    "ch.calendar": "Kalendář",

    "chart.title": "Doba odezvy, kontrola po kontrole",
    "chart.desc": "Najeď myší nebo klepni na graf. Červená tečka = nejede, žlutá = pomalé (přes 1,5 sekundy).",
    "chart.filterAria": "Filtrovat graf podle webu",
    "chart.aria": "Graf doby odezvy",
    "chart.all": "Všechny weby",
    "chart.empty": "Stiskni „Zkontrolovat teď“ a uvidíš první body.",
    "chart.summary": "Co graf ukazuje, bod po bodu: {list}.",
    "chart.up": "běží",
    "chart.down": "nejede",
    "chart.code": "kód {code} · {ms} ms",

    "sites.title": "Tvoje weby",
    "sites.desc": "Jak je na tom každý web teď a jak běžel posledních 7 dní.",
    "sites.add": "+ Přidat web",
    "sites.empty": "Zatím žádné weby. Stiskni „+ Přidat web“ a přidej první.",
    "badge.paused": "Pozastaveno",
    "badge.down": "Nejede",
    "badge.ssl": "Problém se SSL",
    "badge.content": "Špatný obsah",
    "badge.up": "Běží",
    "badge.unchecked": "Nezkontrolováno",
    "m.code": "Kód",
    "m.response": "Odpověď",
    "m.days7": "7 dní",
    "m.every": "Každých",
    "m.everyVal": "{n} min",
    "card.reason": "{label} · od {t}",
    "tag.sslOn": "SSL kontrolováno",
    "tag.sslOff": "SSL ignorováno",
    "tag.redirOn": "Sleduje přesměrování",
    "tag.redirOff": "Bez přesměrování",
    "tag.content": "Kontroluje obsah",
    "tag.calendar": "Výpadek v kalendáři",
    "tag.failsRow": { one: "{n} chyba za sebou", few: "{n} chyby za sebou", other: "{n} chyb za sebou" },
    "tag.failOf": "Chyba {n} z {m} do upozornění",
    "card.last": "Poslední kontrola: {t}",
    "card.never": "Zatím nezkontrolováno",
    "card.check": "Zkontrolovat",
    "card.edit": "Upravit",
    "card.checkedToast": "„{name}“ zkontrolováno.",

    "log.title": "Poslední kontroly",
    "log.desc": "Posledních 30 řádků z tabulky, nejnovější nahoře.",
    "log.h.when": "Kdy",
    "log.h.site": "Web",
    "log.h.status": "Stav",
    "log.h.code": "Kód",
    "log.h.resp": "Odpověď",
    "log.h.what": "Co se stalo",
    "log.h.alert": "Upozornění",
    "log.empty": "Zatím žádné řádky. Záznam se píše, jen když je skript propojený s Google Tabulkou.",
    "log.ok": "Vše v pořádku",
    "log.sent": "Odesláno",

    "cfg.sites.title": "Weby",
    "cfg.sites.desc": "Pozastav, uprav nebo smaž kterýkoli web.",
    "cfg.sites.new": "+ Nový web",
    "cfg.sites.empty": "Seznam je prázdný. Web přidáš formulářem níže.",
    "cfg.sub": "{url} · každých {n} min · SSL {ssl}",
    "cfg.ssl.on": "kontrolováno",
    "cfg.ssl.off": "ignorováno",
    "cfg.pause": "Pozastavit",
    "cfg.resume": "Obnovit",
    "cfg.delete": "Smazat",
    "cfg.confirmDelete": "Určitě? Stiskni znovu",

    "ed.addTitle": "Přidat web",
    "ed.editTitle": "Úprava: {name}",
    "ed.desc": "Uloží se do skriptu, jakmile stiskneš tlačítko dole.",
    "ed.cancel": "Zrušit",
    "ed.name": "Krátký název *",
    "ed.namePh": "např. muj_web",
    "ed.nameHint": "Jen písmena, číslice, _ nebo -. Tak se zobrazí v upozorněních.",
    "ed.url": "Adresa webu *",
    "ed.urlHint": "S http:// nebo https:// na začátku.",
    "ed.codes": "Kódy odpovědi, které znamenají „běží“",
    "ed.codesHint": "Oddělené čárkami. Obvykle jen 200.",
    "ed.interval": "Kontrolovat každých (minut)",
    "ed.intervalHint": "Výchozí 10. Ne častěji než automatická kontrola výše. Nejvýše 1440 (den).",
    "ed.expect": "Text, který musí být na stránce (volitelné)",
    "ed.expectPh": "Např. název webu v patičce",
    "ed.expectHint": "Když se stránka načte, ale tento text chybí, web se počítá jako nejedoucí.",
    "ed.forbid": "Text, který znamená rozbitou stránku (volitelné)",
    "ed.forbidHint": "Oddělené čárkami. Odhalí stránky se spadlou databází nebo pozastaveným účtem, které by jinak vypadaly v pořádku.",
    "ed.enabled": "Kontrolovat tento web",
    "ed.ssl": "Kontrolovat i SSL certifikát (doporučeno)",
    "ed.redir": "Sledovat přesměrování (301 / 302)",
    "ed.add": "Přidat web",
    "ed.save": "Uložit změny",
    "ed.invalid": "Zadej název a adresu začínající http:// nebo https://",
    "ed.savedToast": "„{name}“ uloženo.",
    "ed.addedToast": "„{name}“ přidáno. Stiskni „Zkontrolovat teď“ a otestuj ho.",
    "ed.resumedToast": "„{name}“ se zase kontroluje.",
    "ed.pausedToast": "„{name}“ je pozastaveno.",
    "ed.deletedToast": "„{name}“ smazáno.",

    "tg.title": "Upozornění v Telegramu",
    "tg.desc": "Token zůstává skrytý v nastavení skriptu. Není v kódu a nikdy se nedostane do prohlížeče.",
    "tg.badge.off": "Nenastaveno",
    "tg.token": "Token bota (od @BotFather)",
    "tg.show": "Ukázat",
    "tg.hide": "Skrýt",
    "tg.showAria": "Ukázat nebo skrýt token",
    "tg.tokenHint": "Vlož celý token, který jsi dostal od @BotFather.",
    "tg.tokenSaved": "Token je uložený ({mask}). Nech prázdné, aby zůstal.",
    "tg.chat": "Chat ID (tvoje nebo skupiny)",
    "tg.chatPh": "např. 123456789 nebo -1001234567890",
    "tg.chatHint": "Před prvním testem pošli botovi /start, jinak Telegram zprávu odmítne.",
    "tg.noChat": "Chybí Chat ID.",
    "tg.savedToast": "Telegram uložen. Stiskni „Poslat test“ a ověř to.",
    "tg.testOk": "Testovací zpráva dorazila do Telegramu.",

    "mailui.title": "Upozornění e-mailem",
    "mailui.desc": "Nahoře krátce, co se stalo, pod tím technické podrobnosti. Celá historie přijde jako odkaz na tvou tabulku nebo jako příloha.",
    "mailui.legendAria": "Co znamenají barvy v e-mailu",
    "mailui.leg.down": "Nejede",
    "mailui.leg.ssl": "SSL certifikát",
    "mailui.leg.content": "Špatný obsah",
    "mailui.leg.up": "Zase běží",
    "mailui.enabled": "Posílat upozornění i e-mailem",
    "mailui.hist": "Historie v e-mailu",
    "mailui.hist.link": "Odkaz na mou Google Tabulku (jako původní skript)",
    "mailui.hist.attach": "Přiložené CSV soubory",
    "mailui.hist.both": "Obojí",
    "mailui.hist.noSheet": "Tento skript není uvnitř Google Tabulky, takže dostaneš soubory v příloze.",
    "mailui.to": "Komu",
    "mailui.toPh": "ty@priklad.cz",
    "mailui.toHint": "Víc adres oddělených čárkami, nejvýš 10. Prázdné = adresa tvého účtu Google.",
    "mailui.noAddr": "Bez adresy",
    "mailui.onToast": "Upozornění e-mailem jsou zapnutá.",
    "mailui.offToast": "Upozornění e-mailem jsou vypnutá.",
    "mailui.saveFirst": "Nejdřív ulož změny, pak pošli test.",
    "mailui.testOk": "Test odeslán na {to}.",
    "mailui.testLinked": "Test odeslán na {to}, s odkazem na tvou Google Tabulku.",
    "mailui.testOkAtt": { one: "Test odeslán na {to}, s {n} přílohou.", few: "Test odeslán na {to}, s {n} přílohami.", other: "Test odeslán na {to}, s {n} přílohami." },

    "calui.title": "Výpadky v Kalendáři Google",
    "calui.desc": "Každý potvrzený výpadek se stane červeným blokem, který roste, dokud web nejede, a zezelená, když se vrátí.",
    "calui.enabled": "Zapisovat výpadky do Kalendáře Google",
    "calui.which": "Který kalendář",
    "calui.optDedicated": "Vlastní kalendář „Website Monitor — Incidents“ (doporučeno)",
    "calui.optDefault": "Můj hlavní kalendář",
    "calui.optCustom": "Jiný kalendář (podle ID)",
    "calui.hint": "Vlastní kalendář se vytvoří automaticky; můžeš ho skrýt nebo mu dát vlastní barvu.",
    "calui.writesTo": "Zapisuje do: {name}",
    "calui.id": "ID kalendáře",
    "calui.idHint": "Kalendář Google → Nastavení kalendáře → Integrace kalendáře → ID kalendáře.",
    "calui.test": "Vytvořit testovací událost",
    "calui.open": { one: "{n} otevřený výpadek", few: "{n} otevřené výpadky", other: "{n} otevřených výpadků" },
    "calui.needId": "Zadej ID kalendáře nebo vyber jinou možnost.",
    "calui.onToast": "Hotovo, výpadky teď jdou do kalendáře.",
    "calui.offToast": "Kalendář je vypnutý.",
    "calui.testOk": "Testovací událost přidána do „{name}“ v {t}.",

    "hookui.title": "Webhooky: IFTTT, Make, Zapier, Home Assistant…",
    "hookui.desc": "Pošle každé upozornění do automatizační služby. Odtamtud se dostaneš k telefonům, chytrým reproduktorům, světlům, Slacku a tisícům aplikací.",
    "hookui.uses": "S čím ho můžeš propojit: IFTTT (zavolá ti na telefon nebo pošle SMS), Make a Zapier (zapíšou řádek do tabulky, pošlou e-mail nebo zprávu v tisících aplikací), n8n (automatizace na tvém vlastním serveru), Home Assistant (rozsvítí červené světlo nebo to ohlásí na chytrém reproduktoru), Slack, Google Chat a Discord (zpráva v kanálu týmu), ntfy (upozornění na telefon, bez účtu). Vyber službu, vlož adresu, kterou ti dá, a stiskni „Poslat test“.",
    "hookui.enabled": "Posílat upozornění na webhooky",
    "hookui.preset": "Formát",
    "hookui.url": "Adresa",
    "hookui.urlPh": "https://…",
    "hookui.saved": "Uloženo ({mask}). Nech prázdné, aby zůstalo.",
    "hookui.add": "+ Přidat webhook",
    "hookui.remove": "Odebrat",
    "hookui.hint": "Adresy webhooků obsahují tajné klíče, proto zůstávají skryté v nastavení skriptu. Nejvýš 10.",
    "hookui.secret": "Podpisové tajemství (volitelné)",
    "hookui.secretPh": "aspoň 16 znaků",
    "hookui.secretSaved": "Tajemství je uložené. Nech prázdné, aby zůstalo, napiš „-“ pro smazání.",
    "hookui.secretHint": "Když je nastavené, každý požadavek nese hlavičku X-WM-Signature (HMAC-SHA256), aby si příjemce ověřil, že je od tebe.",
    "hookui.p.generic": "JSON — Make, Zapier, n8n, Home Assistant",
    "hookui.p.ifttt": "IFTTT (Webhooks)",
    "hookui.p.discord": "Discord",
    "hookui.p.slack": "Slack / Mattermost",
    "hookui.p.gchat": "Google Chat",
    "hookui.p.ntfy": "ntfy — upozornění na telefon",
    "hookui.onToast": "Webhooky uloženy.",
    "hookui.testOk": { one: "Test dorazil na {k} z {n} webhooku.", few: "Test dorazil na {k} z {n} webhooků.", other: "Test dorazil na {k} z {n} webhooků." },
    "hookui.none": "Zatím žádné webhooky.",

    "ch.customhook": "vlastní webhook",
    "err.cwMethod": "Zvol POST, PUT nebo GET.",
    "err.cwUrl": "Adresa vlastního webhooku musí začínat https://, vést na veřejný server a pole smí obsahovat jen za doménou.",
    "err.cwTooLong": "Šablona je příliš dlouhá (nejvýše {n} znaků).",
    "err.cwField": "Neznámé pole: {name}. Používej jen pole uvedená pod šablonou.",
    "err.cwJson": "Šablona začíná jako JSON, ale není to platný JSON. Zkontroluj čárky, uvozovky a závorky.",
    "err.cwHeader": "Dodatečná hlavička má neplatný název nebo hodnotu (jen písmena, číslice a pomlčky; bez zalomení řádku).",
    "err.cwNone": "Nejdřív vlož adresu webhooku.",
    "err.cwFailed": "Tvůj webhook test nepřijal ({detail}). Zkontroluj adresu a metodu.",
    "cwui.title": "Vlastní webhooky",
    "cwui.desc": "Vlož libovolnou adresu a Website Monitor ji zavolá při každém upozornění: tvoje API, Node-RED, PHP skript, cokoli, co mluví HTTPS.",
    "cwui.enabled": "Používat vlastní webhook",
    "cwui.url": "Adresa webhooku",
    "cwui.urlPh": "https://tvuj-server.example/hook",
    "cwui.saved": "Uloženo ({mask}). Nech prázdné, aby zůstala.",
    "cwui.method": "Metoda",
    "cwui.template": "Tělo požadavku (volitelné)",
    "cwui.templatePh": "Prázdné = standardní JSON se všemi upozorněními.",
    "cwui.templateHint": "Začíná { nebo [ → odešle se jako JSON, hodnoty se escapují automaticky. Jinak → prostý text. Jeden požadavek na web.",
    "cwui.fields": "Pole — klepni pro vložení",
    "cwui.getHint": "GET nemá tělo. Dej pole do adresy, např. ?site={{site}}&status={{status}}.",
    "cwui.header": "Dodatečná hlavička (volitelné)",
    "cwui.headerName": "Název hlavičky, např. Authorization",
    "cwui.headerValue": "Hodnota hlavičky, např. Bearer …",
    "cwui.headerSaved": "Hodnota je uložena. Nech prázdné, aby zůstala, napiš „-“ pro smazání.",
    "cwui.headerHint": "Pro token, který tvůj server očekává. Hodnota zůstává skrytá v nastavení skriptu.",
    "cwui.signHint": "Podepsáno stejným tajemstvím jako webhooky výše (X-WM-Signature), pokud je nastavené.",
    "cwui.onToast": "Vlastní webhook uložen.",
    "cwui.testOk": "Test dorazil na tvůj webhook ({method}).",
    "cwui.advanced": "Pokročilé",
    "err.cwMax": "Můžeš mít nejvýš {n} vlastních webhooků.",
    "err.cwGone": "Tento webhook už neexistuje. Obnov stránku.",
    "err.cwTooBig": "Tento webhook je příliš velký na uložení (Google drží nejvýš 9 KB na nastavení). Zkrať tělo.",
    "err.hookTooBig": "Seznam webhooků je příliš velký na uložení (Google drží nejvýš 9 KB na nastavení). Odeber pár nebo použij kratší adresy.",
    "cwui.add": "+ Přidat další webhook",
    "cwui.label": "Název (volitelné)",
    "cwui.labelPh": "např. Node-RED, moje API",
    "cwui.delete": "Smazat",
    "cwui.deleted": "Webhook smazán.",
    "cwui.unnamed": "Webhook {n}",
    "cwui.empty": "Zatím žádný vlastní webhook. Přidej jeden a vlož jeho adresu.",
    "cwui.unsaved": "Nový, zatím neuložený",
    "cwui.count": "{k} z {n}",
    "cwui.clearHint": "Napiš „-“ pro smazání uložené adresy.",
    "cwui.retype": "Uložená adresa je skrytá. Vlož znovu celou adresu a pak do ní přidej pole.",
    "ch.discord": "Discord",
    "err.dcUrl": "Tohle není webhook kanálu Discord. Má vypadat takto: https://discord.com/api/webhooks/123…/abc…",
    "err.dcNone": "Nejdřív vlož adresu webhooku Discord.",
    "err.dcMentionId": "ID role nebo uživatele má 17–20 číslic. V Discordu: Nastavení → Pokročilé → Vývojářský režim, pak pravý klik → Kopírovat ID.",
    "err.dcThread": "ID vlákna má 17–20 číslic.",
    "err.dcFailed": "Discord test nepřijal ({detail}).",
    "dc.f.status": "Stav",
    "dc.f.http": "Kód HTTP",
    "dc.f.ms": "Odezva",
    "dc.f.down": "Byl mimo provoz",
    "dc.f.advice": "Co dělat",
    "dcui.title": "Discord",
    "dcui.desc": "Barevná upozornění přímo do kanálu Discord, s pingem, když se něco rozbije.",
    "dcui.enabled": "Posílat upozornění na Discord",
    "dcui.silent": "Obnovení přicházejí potichu",
    "dcui.url": "Adresa webhooku kanálu",
    "dcui.urlPh": "https://discord.com/api/webhooks/…",
    "dcui.howTo": "Discord → nastavení kanálu → Integrace → Webhooky → Nový webhook → Kopírovat URL.",
    "dcui.saved": "Uloženo ({mask}). Nech prázdné, aby zůstala.",
    "dcui.mention": "Ping při problémech",
    "dcui.m.none": "Nikoho",
    "dcui.m.here": "@here",
    "dcui.m.everyone": "@everyone",
    "dcui.m.role": "Roli",
    "dcui.m.user": "Osobu",
    "dcui.mentionId": "ID role nebo uživatele",
    "dcui.mentionHint": "Pingují jen problémy. Obnovení a testy nikdy.",
    "dcui.thread": "ID vlákna (volitelné)",
    "dcui.threadHint": "Nutné u fórových kanálů; jinak nech prázdné.",
    "dcui.dupHint": "Tato adresa je i v seznamu webhooků. Posílá se jen jednou, odsud.",
    "dcui.onToast": "Discord uložen.",
    "dcui.testOk": "Test dorazil na Discord.",
    "gcui.title": "Google Chat",
    "gcui.desc": "Upozornění v prostoru Google Chat. Výpadek i návrat každého webu přijdou do stejného vlákna.",
    "gcui.enabled": "Posílat upozornění do Google Chat",
    "gcui.thread": "Každý web ve vlastním vlákně",
    "gcui.url": "Adresa webhooku prostoru",
    "gcui.urlPh": "https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "gcui.howTo": "Google Chat na počítači → tvůj prostor → šipka vedle názvu → Aplikace a integrace → Přidat webhooky → Uložit → Kopírovat odkaz.",
    "gcui.workspace": "Funguje jen s Google Workspace Business nebo Enterprise. Na běžném účtu Gmail tlačítko „Přidat webhooky“ chybí.",
    "gcui.saved": "Uloženo ({mask}). Nech prázdné, aby zůstala.",
    "gcui.dupHint": "Tato adresa je i v seznamu webhooků. Odejde jen jednou, odsud.",
    "gcui.onToast": "Google Chat uložen.",
    "gcui.testOk": "Test dorazil do Google Chat.",
    "err.gcUrl": "Tohle není webhook Google Chat. Měl by vypadat takto: https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "err.gcNone": "Nejdřív vlož adresu webhooku z Google Chat.",
    "err.gcFailed": "Google Chat test nepřijal ({detail}).",
    "mon.legend": "Interval kontroly",
    "mon.m1": "1 minuta",
    "mon.m5": "5 minut",
    "mon.m10": "10 minut",
    "mon.intervalHint": "Čím častěji kontroluješ, tím dřív to víš, ale Google dává jen 90 minut běhu denně. Website Monitor si ten čas rozdělí sám, aby se nikdy nezastavil.",
    "mon.timeout": "Časový limit v sekundách",
    "mon.timeoutHint": "Jak dlouho čekat na odpověď webu. Od 1 do 30. Web, který neodpoví včas, se počítá jako nedostupný.",
    "mon.retries": "Potvrzovací kontroly",
    "mon.retriesHint": "Kolik kontrol navíc po první chybě, než odejde upozornění. Od 0 do 5. Nula = upozornění hned při první chybě.",
    "mon.save": "Uložit nastavení",
    "mon.savedToast": "Nastavení kontroly uloženo.",
    "grp.nav": "Oddíly nastavení",
    "grp.sites": "Weby",
    "grp.sitesD": "Co Website Monitor hlídá.",
    "grp.when": "Kontrola",
    "grp.whenD": "Kdy kontroly běží.",
    "grp.alerts": "Upozornění",
    "grp.alertsD": "Kde se dozvíš o problémech. Zapni jich, kolik chceš.",
    "grp.history": "Historie",
    "grp.historyD": "Každý incident, uložený v tvém kalendáři.",
    "grp.care": "Údržba",
    "grp.careD": "Záloha, reset a podpora.",
    "hero.ok": "Všechno funguje",
    "hero.bad": "Něco potřebuje tvou pozornost",
    "hero.idle": "Automatická kontrola je vypnutá",
    "hero.empty": "Zatím není co hlídat",
    "hero.emptySub": "Přidej první web v Nastavení.",
    "grp.sitesT": "Co hlídáš",
    "grp.whenT": "Kdy kontroluje",
    "grp.alertsT": "Kam jdou upozornění",
    "grp.historyT": "Historie incidentů",
    "grp.careT": "Údržba",
    "hero.sub": "{a} z {b} webů online · {meta}",

    "trg.title": "Automatická kontrola",
    "trg.desc": "Zapni nebo vypni kontrolu a vyber, jak často běží, jak dlouho čeká na odpověď a kolikrát potvrzuje výpadek.",
    "trg.summary": "Interval: {n} min · Časový limit: {s} s · Opakované kontroly před upozorněním: {r} · Využito za posledních 24 h: {u} z {b} min",
    "trg.quick": "Otevřít rychlé nastavení na samostatné stránce",
    "set.err.interval": "Zvol interval kontroly: {list} minut.",
    "set.err.timeout": "Časový limit musí být celé číslo od {a} do {b} sekund.",
    "set.err.retries": "Počet opakovaných kontrol musí být celé číslo od {a} do {b}.",
    "trg.start": "Spustit automatickou kontrolu",
    "trg.stop": "Zastavit automatickou kontrolu",
    "trg.onToast": "Automatická kontrola je zapnutá.",
    "trg.offToast": "Automatická kontrola je vypnutá. Upozornění už nepřijdou.",

    "bk.title": "Záloha",
    "bk.desc": "Ulož seznam webů jako text JSON, nebo ho vrať zpět.",
    "bk.copy": "Kopírovat seznam",
    "bk.paste": "Vložit seznam",
    "bk.apply": "Nahradit seznam tímto",
    "bk.copied": "Seznam zkopírován. Vlož ho někam do bezpečí jako zálohu.",
    "bk.shown": "Seznam je v poli níže. Zkopíruj ho odtud.",
    "bk.empty": "Pole je prázdné. Vlož seznam, který jsi dřív zkopíroval.",
    "bk.notArray": "musí to být seznam v hranatých závorkách [ ... ].",
    "bk.applied": { one: "Nový seznam použit: {n} web.", few: "Nový seznam použit: {n} weby.", other: "Nový seznam použit: {n} webů." },
    "bk.invalid": "Ten text není platný seznam: {msg}",

    "don.title": "Líbí se ti Website Monitor?",
    "don.body": "Je zdarma, bez reklam a dělá ho jediný člověk z Tulcey ve volném čase. Jestli tě ušetřil špatné noci, káva ho udrží naživu.",
    "don.btn": "Přispět přes PayPal",
    "don.note": "Otevře PayPal na nové kartě. Karta nebo účet PayPal, libovolná částka.",
    "don.made": "Vyrobeno s péčí v Tulcei v Rumunsku",

    "fold.switch": "Sbalit vypnuté služby",

    "fold.hint": "Vypnutá služba ukazuje jen svůj název a tlačítko, které ji otevře. Zapnuté zůstávají na očích.",

    "fold.open": "Otevřít",

    "fold.close": "Sbalit",

    "about.title": "O autorovi",

    "about.lead": "Călin Cătălin Alexandru (z3r001) je systémový architekt a programátor samouk z rumunské Tulcey s více než 20 lety v sítích, IT bezpečnosti a rádiovém spektru.",

    "about.p1": "Píše v C, C++, Pythonu, PHP a JavaScriptu na Linuxu, Windows a macOS. Víc než tlačítka vepředu ho zajímá mechanismus vzadu: jak tečou data, kde se něco může rozbít a jak tomu zabránit.",

    "about.p2": "Website Monitor vznikl z jeho vlastní potřeby: dozvědět se první, když mu weby spadnou, bez serveru a bez předplatného. Každá verze byla vyzkoušena na skutečných výpadcích, ne jen na papíře.",

    "about.motto": "„Taktika bez strategie je hluk před porážkou.“ — Sun-c’",

    "about.more": "Číst dál",

    "about.less": "Zobrazit méně",

    "rst.title": "Vynulovat počítadla",
    "rst.desc": "Smaže počítadla chyb, denní statistiky a paměť výpadků. Tabulka zůstane nedotčená.",
    "rst.btn": "Vynulovat počítadla",
    "rst.confirm": "Určitě? Stiskni znovu do 4 sekund",
    "rst.done": "Počítadla vynulována."
  }
};

// ===== i18n/de.gs =====
// Website Monitor — Deutsch
// Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)
(globalThis.WM_I18N = globalThis.WM_I18N || {}).de = {
  meta: { name: "Deutsch", plural: "one_other", dec: "," },
  strings: {
    "app.title": "Website Monitor — Übersicht",
    "web.denied.title": "Zugriff verweigert",
    "web.denied.body": "Zugriff verweigert. Diese Übersicht ist privat.",
    "menu.open": "Übersicht öffnen",
    "menu.run": "Alle Websites jetzt prüfen",
    "menu.trigger": "Automatische Prüfung starten",

    "err.TIMEOUT.label": "Antwortet nicht rechtzeitig",
    "err.TIMEOUT.plain": "Der Server hat nicht rechtzeitig geantwortet. Besucher sehen eine Seite, die endlos lädt.",
    "err.TIMEOUT.advice": "Prüfe, ob der Server überlastet oder gestoppt ist. Bei einem Hoster lohnt ein Blick auf dessen Statusseite.",
    "err.DNS_FAILED.label": "Domain nicht auffindbar",
    "err.DNS_FAILED.plain": "Die Adresse der Website führt ins Leere. Besucher bekommen „Website nicht erreichbar“.",
    "err.DNS_FAILED.advice": "Prüfe, ob die Domain abgelaufen ist und ob die DNS-Einträge beim Registrar stimmen.",
    "err.CERT_INVALID.label": "Ungültiges SSL-Zertifikat",
    "err.CERT_INVALID.plain": "Die Website läuft, aber ihr Sicherheitszertifikat ist abgelaufen oder falsch. Browser zeigen eine rote Warnung, die Besucher abschreckt.",
    "err.CERT_INVALID.advice": "Erneuere das Zertifikat (Let's Encrypt, Cloudflare oder Hoster) und achte darauf, dass es genau diese Domain abdeckt.",
    "err.CONNECTION_REFUSED.label": "Server verweigert die Verbindung",
    "err.CONNECTION_REFUSED.plain": "Der Server ist da, lässt aber niemanden herein. Meist ist der Webdienst gestoppt.",
    "err.CONNECTION_REFUSED.advice": "Starte den Webserver (Apache/Nginx) neu oder prüfe die Firewall.",
    "err.HTTP_ERROR.label": "Server antwortet mit Fehler",
    "err.HTTP_ERROR.plain": "Der Server antwortet, aber mit einem Fehlercode statt mit der Seite.",
    "err.HTTP_ERROR.advice": "Sieh dir die Logs des Servers oder der Anwendung an (PHP, Datenbank).",
    "err.CONTENT_MISMATCH.label": "Falsche Seite",
    "err.CONTENT_MISMATCH.plain": "Die Seite lädt, aber der Inhalt stimmt nicht: Der erwartete Text fehlt oder eine Fehlermeldung erscheint.",
    "err.CONTENT_MISMATCH.advice": "Öffne die Website im Browser. Meist ist die Datenbank ausgefallen oder das Hosting-Konto gesperrt.",
    "err.UNKNOWN.label": "Unbekannter Fehler",
    "err.UNKNOWN.plain": "Die Website konnte nicht geprüft werden, und der Grund ist unklar.",
    "err.UNKNOWN.advice": "Öffne die Website selbst und sieh in die Logs.",

    "http.none": "keine Antwort",
    "http.ok": "OK",
    "http.server": "Serverfehler",
    "http.client": "Anfragefehler",
    "http.301": "dauerhaft verschoben",
    "http.302": "vorübergehende Weiterleitung",
    "http.400": "fehlerhafte Anfrage",
    "http.401": "Anmeldung erforderlich",
    "http.403": "Zugriff verboten",
    "http.404": "Seite nicht gefunden",
    "http.408": "Zeitüberschreitung der Anfrage",
    "http.429": "zu viele Anfragen, der Server bremst",
    "http.500": "interner Serverfehler",
    "http.502": "Bad Gateway, der Server dahinter antwortet nicht",
    "http.503": "Dienst nicht verfügbar, überlastet oder in Wartung",
    "http.504": "Gateway-Zeitüberschreitung",
    "http.520": "Cloudflare: unbekannter Fehler vom Server",
    "http.521": "Cloudflare: der Server ist down",
    "http.522": "Cloudflare: Verbindung abgelaufen",
    "http.523": "Cloudflare: Server nicht erreichbar",
    "http.524": "Cloudflare: Server hat zu lange gebraucht",
    "http.525": "Cloudflare: SSL-Handshake fehlgeschlagen",
    "http.526": "Cloudflare: ungültiges Zertifikat auf dem Server",

    "u.second": { one: "{n} Sekunde", other: "{n} Sekunden" },
    "u.minute": { one: "{n} Minute", other: "{n} Minuten" },
    "u.hour": { one: "{n} Stunde", other: "{n} Stunden" },
    "u.day": { one: "{n} Tag", other: "{n} Tage" },
    "dur.and": "{a} und {b}",
    "dur.secDec": "{n} Sekunden",

    "status.up": "Läuft",
    "status.down": "Down",
    "status.ssl": "Läuft, aber mit ungültigem Zertifikat",
    "status.content": "Lädt, zeigt aber falschen Inhalt",
    "head.up": "{name} läuft wieder",
    "head.down": "{name} ist down",
    "head.ssl": "{name}: Problem mit dem SSL-Zertifikat",
    "head.content": "{name}: die Seite zeigt falschen Inhalt",
    "reason.upAfter": "Sie war {d} lang down. Besucher können sie wieder nutzen.",
    "reason.up": "Besucher können sie wieder nutzen.",
    "reason.http": "Der Server antwortet mit Fehler {code}. Besucher sehen die Website nicht.",
    "since.down": "Down seit",
    "since.issue": "Problem seit",
    "alert.sinceFor": "{since} {t}, also seit {d}",
    "alert.recoveredAt": "Wieder da um {t}",
    "alert.between": "Zwischen {a} und {b}.",
    "alert.nowResponse": "Antwortet jetzt: {code}, in {ms}",
    "alert.batch": "im Stapel gemessen",
    "alert.whatToDo": "Was du tun kannst: {advice}",
    "alert.code": "Code {code}",
    "alert.nDown": { one: "{n} Website down", other: "{n} Websites down" },
    "alert.nUp": { one: "{n} wieder da", other: "{n} wieder da" },
    "common.serverTime": "Serverzeit: {t}",

    "tg.test.title": "Telegram ist verbunden",
    "tg.test.body": "Ab jetzt bekommst du hier eine Meldung, wenn eine Website ausfällt und wenn sie zurück ist.",

    "mail.label.down": "DOWN",
    "mail.label.ssl": "SSL-ZERTIFIKAT",
    "mail.label.content": "FALSCHER INHALT",
    "mail.label.up": "WIEDER DA",
    "mail.label.info": "INFO",
    "mail.lead.bad": { one: "Achtung: Eine deiner Websites braucht dich. Das ist los.", other: "Achtung: {n} deiner Websites brauchen dich. Das ist los." },
    "mail.lead.good": { one: "Gute Nachricht: Alles ist wieder normal.", other: "Gute Nachricht: Alle {n} Websites laufen wieder normal." },
    "mail.lead.mixed": "Gemischte Nachrichten: {n} haben noch Probleme, {m} sind wieder da. Die schlimmsten stehen oben.",
    "mail.s.downFor": "Down seit",
    "mail.s.wasDown": "War down",
    "mail.s.response": "Antwort",
    "mail.s.uptime": "Uptime 7 Tage",
    "mail.strip.title": "Letzte 30 Tage",
    "mail.strip.ago": "vor 30 Tagen",
    "mail.strip.today": "Heute",
    "mail.strip.noData": "keine Daten",
    "mail.details": "TECHNISCHE DETAILS",
    "mail.r.address": "Adresse",
    "mail.r.status": "Status",
    "mail.r.http": "HTTP-Code",
    "mail.r.response": "Antwortzeit",
    "mail.r.downExact": "Genaue Ausfalldauer",
    "mail.r.unreported": "Ausfall nicht rechtzeitig gemeldet",
    "mail.r.type": "Art des Problems",
    "mail.r.internal": "Interner Code",
    "mail.r.message": "Technische Meldung",
    "mail.r.failures": "Fehler in Folge",
    "mail.r.advice": "Was du tun kannst",
    "mail.r.uptime7": "Verfügbarkeit, letzte 7 Tage",
    "mail.r.interval": "Geprüft alle",
    "mail.r.ssl": "SSL-Zertifikatsprüfung",
    "mail.v.uptime7": "{pct} % ({ok} von {total} Prüfungen OK)",
    "mail.v.on": "an",
    "mail.v.off": "aus",
    "mail.footer": "Gesendet von Website Monitor · Serverzeit {t}",
    "mail.subj.upAfter": "{name} läuft wieder nach {d}",
    "mail.att.none": "Noch kein Verlauf zum Anhängen.",
    "mail.att.off": "Verlaufsanhänge sind in den Einstellungen aus.",
    "mail.att.full": "der vollständige Prüfverlauf ({n} Zeilen{zip})",
    "mail.att.zip": ", gezippt, weil er groß ist",
    "mail.att.daily": "die tägliche Verfügbarkeitsübersicht ({n} Website-Tage)",
    "mail.att.note": "Angehängt: {list}. Beide öffnen sich direkt in Excel oder Google Sheets.",
    "mail.att.and": " und ",
    "mail.sheet.open": "In Google Sheets öffnen",
    "mail.sheet.note": "Jede Prüfung, live, in deinem Google Sheet",
    "mail.att.failed": "(Der Verlauf konnte diesmal nicht angehängt werden.)",
    "mail.test.subject": "Website Monitor: Test hat geklappt",
    "mail.test.title": "Alarm-E-Mails funktionieren",
    "mail.test.body": "Unten siehst du, wie jede Art von Meldung aussieht. Nur Beispiele – deine Websites sind in Ordnung.",
    "mail.test.pre": "Test hat geklappt. So sehen deine Meldungen aus.",
    "mail.test.lead": "Hallo! Das ist nur ein Test, nichts ist kaputt. Damit du weißt, wie eine echte Meldung aussieht.",

    "csv.h.time": "Datum und Uhrzeit",
    "csv.h.site": "Website",
    "csv.h.status": "Status",
    "csv.h.http": "HTTP-Code",
    "csv.h.ms": "Antwortzeit (ms)",
    "csv.h.type": "Art des Problems",
    "csv.h.details": "Details",
    "csv.h.retry": "Bestätigungsschritt",
    "csv.h.alert": "Meldung gesendet",
    "csv.d.site": "Website",
    "csv.d.day": "Tag",
    "csv.d.checks": "Prüfungen",
    "csv.d.ok": "OK",
    "csv.d.pct": "Verfügbarkeit %",
    "csv.up": "LÄUFT",
    "csv.down": "DOWN",
    "csv.yes": "JA",
    "csv.no": "NEIN",
    "csv.retry": "Nachprüfung {n}",

    "cal.desc": "Ausfälle, automatisch erkannt von Website Monitor.",
    "cal.pending": "(wird beim ersten Ausfall angelegt)",
    "cal.t.down": "DOWN · {name}",
    "cal.t.up": "BEHOBEN · {name} · {d}",
    "cal.t.test": "TEST · Website Monitor",
    "cal.l.site": "Website: {v}",
    "cal.l.url": "URL: {v}",
    "cal.l.start": "Ausfall begann: {v}",
    "cal.l.back": "Wieder da: {v}",
    "cal.l.total": "Gesamtdauer: {v}",
    "cal.l.firstOk": "Erste gute Antwort: {code} in {ms}",
    "cal.l.what": "Was los ist: {v}",
    "cal.l.http": "HTTP-Code: {v}",
    "cal.l.advice": "Was du tun kannst: {v}",
    "cal.l.detail": "Detail: {v}",
    "cal.l.failures": "Fehler in Folge: {v}",
    "cal.l.lastCheck": "Letzte Prüfung: {v}",
    "cal.test.l1": "Testtermin, angelegt aus der Website-Monitor-Übersicht.",
    "cal.test.l2": "Wenn du ihn siehst, landen echte Ausfälle genau in diesem Kalender. Du kannst ihn ruhig löschen.",

    "hook.test.title": "Webhook verbunden",
    "hook.test.body": "Ab jetzt schickt Website Monitor seine Meldungen auch hierher.",

    "err.access": "Zugriff verweigert. Nur der Eigentümer des Skripts kann diese Übersicht nutzen.",
    "err.targetsArray": "Die Website-Liste muss eine Liste sein.",
    "err.targetInvalid": "Ungültige Einstellungen für „{name}“. Prüfe Namen und öffentliche Adresse (http/https).",
    "err.targetDuplicate": "Es gibt schon eine Website namens „{name}“. Nutze eindeutige Namen.",
    "err.targetNotFound": "Website „{name}“ ist nicht in der Liste.",
    "err.tgBoth": "Bot-Token und Chat-ID werden beide gebraucht.",
    "err.tgToken": "Der Bot-Token sieht nicht richtig aus (Form 123456789:ABCdef...).",
    "err.tgChat": "Die Chat-ID muss eine Zahl sein, z. B. 123456789 oder -100...",
    "err.tgNotConfigured": "Speichere zuerst Bot-Token und Chat-ID.",
    "err.tgRejected": "Telegram hat die Nachricht abgelehnt. Prüfe, ob du dem Bot /start geschickt hast und die ID stimmt.",
    "err.mailInvalid": "„{addr}“ sieht nicht wie eine gültige E-Mail-Adresse aus.",
    "err.mailMax": "Höchstens {n} Empfänger. Google begrenzt, wie viele E-Mails ein Skript pro Tag senden darf.",
    "err.mailNone": "Gib mindestens eine E-Mail-Adresse an.",
    "err.mailSaveFirst": "Speichere zuerst mindestens eine E-Mail-Adresse.",
    "err.mailFailed": "Die E-Mail ging nicht raus. Prüfe die Adresse oder das Tageskontingent von Google (siehe Executions im Editor).",
    "err.calCustomMissing": "Die eigene Kalender-ID fehlt oder ist fehlerhaft.",
    "err.calNotFound": "Kalender „{id}“ existiert nicht oder du hast keinen Zugriff.",
    "err.calIdInvalid": "Ungültige Kalender-ID. Du findest sie in Google Kalender → Kalendereinstellungen → Kalender integrieren.",
    "err.calNotEnabled": "Schalte das Kalenderprotokoll zuerst ein und speichere.",
    "err.busy": "Gerade läuft schon eine Prüfung. Versuch es in ein paar Sekunden noch mal.",
    "err.hookUrl": "Eine Webhook-Adresse muss mit https:// beginnen und auf einen öffentlichen Server zeigen.",
    "err.hookNtfy": "Für ntfy die volle Topic-Adresse nutzen, z. B. https://ntfy.sh/meine-meldungen.",
    "err.hookMax": "Höchstens {n} Webhooks.",
    "err.hookNone": "Füge zuerst mindestens eine Webhook-Adresse hinzu.",
    "err.hookSecret": "Das Signatur-Geheimnis braucht mindestens 16 Zeichen – oder bleibt leer.",
    "err.hookFailed": "Kein Webhook hat den Test angenommen ({detail}). Prüfe die Adresse.",

    "ui.loading": "Wird geladen...",
    "ui.updatedAt": "Aktualisiert um {t}",
    "ui.navAria": "Hauptbereiche",
    "ui.tab.dashboard": "Übersicht",
    "ui.tab.settings": "Einstellungen",
    "ui.auto.title": "Die Übersicht aktualisiert sich jede Minute selbst",
    "ui.auto.off": "Auto: aus",
    "ui.auto.on": "Auto: jede Minute",
    "ui.auto.toast": "Die Übersicht aktualisiert sich jetzt jede Minute selbst.",
    "ui.theme.aria": "Zwischen dunklem und hellem Design wechseln",
    "ui.theme.dark": "Design: dunkel",
    "ui.theme.light": "Design: hell",
    "ui.lang.aria": "Sprache",
    "ui.lang.toast": "Sprache geändert.",
    "ui.refresh": "Aktualisieren",
    "ui.runNow": "Jetzt prüfen",
    "ui.busy.loading": "Lädt...",
    "ui.busy.checking": "Prüfe...",
    "ui.busy.saving": "Speichere...",
    "ui.busy.sending": "Sende...",
    "ui.busy.creating": "Lege an...",
    "ui.busy.applying": "Übernehme...",
    "ui.busy.resetting": "Setze zurück...",
    "ui.busy.verifying": "Prüfe Zugriff...",
    "ui.toast.allChecked": "Alle Websites geprüft.",
    "ui.toast.loadFail": "Daten konnten nicht geladen werden: {msg}",
    "ui.common.save": "Speichern",
    "ui.common.sendTest": "Test senden",
    "ui.common.off": "Aus",
    "ui.common.active": "Aktiv",
    "ui.common.error": "Fehler",

    "kpi.uptime.label": "Verfügbarkeit · 7 Tage",
    "kpi.uptime.meta0": "Alle aktiven Websites",
    "kpi.uptime.checks": { one: "{n} Prüfung in den letzten 7 Tagen", other: "{n} Prüfungen in den letzten 7 Tagen" },
    "kpi.uptime.none": "Erscheint nach den ersten Prüfungen",
    "kpi.online.label": "Websites, die laufen",
    "kpi.online.problems": { one: "{n} Website hat Probleme", other: "{n} Websites haben Probleme" },
    "kpi.online.allPaused": "alle laufen · {n} pausiert",
    "kpi.online.all": "alle laufen",
    "kpi.lat.label": "Mittlere Antwortzeit",
    "kpi.lat.meta0": "Wie lange ein Besucher auf das erste Byte wartet",
    "kpi.lat.range": "schnellste {a} ms · langsamste {b} ms",
    "kpi.lat.none": "Drück „Jetzt prüfen“ zum Messen",
    "kpi.eng.label": "Automatische Prüfung",
    "kpi.eng.on": "An",
    "kpi.eng.off": "Aus",
    "kpi.eng.channels": "Meldungen über {list}",
    "kpi.eng.none": "Keine Meldungen eingerichtet: Du merkst nicht, wenn eine Website ausfällt!",
    "ch.telegram": "Telegram",
    "ch.email": "E-Mail",
    "ch.webhook": "Webhooks",
    "ch.calendar": "Kalender",

    "chart.title": "Antwortzeit, Prüfung für Prüfung",
    "chart.desc": "Mit der Maus drüberfahren oder tippen. Roter Punkt = down, gelber Punkt = langsam (über 1,5 Sekunden).",
    "chart.filterAria": "Diagramm nach Website filtern",
    "chart.aria": "Diagramm der Antwortzeit",
    "chart.all": "Alle Websites",
    "chart.empty": "Drück „Jetzt prüfen“, um die ersten Punkte zu sehen.",
    "chart.summary": "Was das Diagramm zeigt, Punkt für Punkt: {list}.",
    "chart.up": "läuft",
    "chart.down": "down",
    "chart.code": "Code {code} · {ms} ms",

    "sites.title": "Deine Websites",
    "sites.desc": "Wie es jeder Website gerade geht und wie sie in den letzten 7 Tagen lief.",
    "sites.add": "+ Website hinzufügen",
    "sites.empty": "Noch keine Websites. Drück „+ Website hinzufügen“ für die erste.",
    "badge.paused": "Pausiert",
    "badge.down": "Down",
    "badge.ssl": "SSL-Problem",
    "badge.content": "Falscher Inhalt",
    "badge.up": "Läuft",
    "badge.unchecked": "Ungeprüft",
    "m.code": "Code",
    "m.response": "Antwort",
    "m.days7": "7 Tage",
    "m.every": "Alle",
    "m.everyVal": "{n} Min.",
    "card.reason": "{label} · seit {t}",
    "tag.sslOn": "SSL geprüft",
    "tag.sslOff": "SSL ignoriert",
    "tag.redirOn": "Folgt Weiterleitungen",
    "tag.redirOff": "Keine Weiterleitungen",
    "tag.content": "Prüft Inhalt",
    "tag.calendar": "Ausfall im Kalender",
    "tag.failsRow": { one: "{n} Fehler in Folge", other: "{n} Fehler in Folge" },
    "tag.failOf": "Fehler {n} von {m} bis zur Meldung",
    "card.last": "Letzte Prüfung: {t}",
    "card.never": "Noch nicht geprüft",
    "card.check": "Prüfen",
    "card.edit": "Bearbeiten",
    "card.checkedToast": "„{name}“ geprüft.",

    "log.title": "Letzte Prüfungen",
    "log.desc": "Die letzten 30 Zeilen aus der Tabelle, neueste zuerst.",
    "log.h.when": "Wann",
    "log.h.site": "Website",
    "log.h.status": "Status",
    "log.h.code": "Code",
    "log.h.resp": "Antwort",
    "log.h.what": "Was passiert ist",
    "log.h.alert": "Meldung",
    "log.empty": "Noch keine Zeilen. Das Protokoll wird nur geschrieben, wenn das Skript an ein Google Sheet gebunden ist.",
    "log.ok": "Alles gut",
    "log.sent": "Gesendet",

    "cfg.sites.title": "Websites",
    "cfg.sites.desc": "Jede Website pausieren, bearbeiten oder löschen.",
    "cfg.sites.new": "+ Neue Website",
    "cfg.sites.empty": "Die Liste ist leer. Mit dem Formular unten fügst du eine Website hinzu.",
    "cfg.sub": "{url} · alle {n} Min. · SSL {ssl}",
    "cfg.ssl.on": "geprüft",
    "cfg.ssl.off": "ignoriert",
    "cfg.pause": "Pausieren",
    "cfg.resume": "Fortsetzen",
    "cfg.delete": "Löschen",
    "cfg.confirmDelete": "Sicher? Noch mal drücken",

    "ed.addTitle": "Website hinzufügen",
    "ed.editTitle": "Bearbeiten: {name}",
    "ed.desc": "Wird im Skript gespeichert, sobald du unten auf den Knopf drückst.",
    "ed.cancel": "Abbrechen",
    "ed.name": "Kurzname *",
    "ed.namePh": "z. B. meine_seite",
    "ed.nameHint": "Nur Buchstaben, Ziffern, _ oder -. So erscheint sie in Meldungen.",
    "ed.url": "Adresse der Website *",
    "ed.urlHint": "Mit http:// oder https:// davor.",
    "ed.codes": "Antwortcodes, die „läuft“ bedeuten",
    "ed.codesHint": "Durch Kommas getrennt. Meist nur 200.",
    "ed.interval": "Prüfen alle (Minuten)",
    "ed.intervalHint": "Standard 10. Nicht öfter als die automatische Prüfung oben. Höchstens 1440 (ein Tag).",
    "ed.expect": "Text, der auf der Seite stehen muss (optional)",
    "ed.expectPh": "z. B. der Seitenname im Footer",
    "ed.expectHint": "Lädt die Seite, aber dieser Text fehlt, gilt die Website als down.",
    "ed.forbid": "Text, der eine kaputte Seite bedeutet (optional)",
    "ed.forbidHint": "Durch Kommas getrennt. Fängt Seiten mit toter Datenbank oder gesperrtem Konto ab, die sonst gut aussähen.",
    "ed.enabled": "Diese Website prüfen",
    "ed.ssl": "Auch das SSL-Zertifikat prüfen (empfohlen)",
    "ed.redir": "Weiterleitungen folgen (301 / 302)",
    "ed.add": "Website hinzufügen",
    "ed.save": "Änderungen speichern",
    "ed.invalid": "Gib einen Namen und eine Adresse mit http:// oder https:// ein",
    "ed.savedToast": "„{name}“ gespeichert.",
    "ed.addedToast": "„{name}“ hinzugefügt. Drück „Jetzt prüfen“ zum Testen.",
    "ed.resumedToast": "„{name}“ wird wieder geprüft.",
    "ed.pausedToast": "„{name}“ ist pausiert.",
    "ed.deletedToast": "„{name}“ gelöscht.",

    "tg.title": "Telegram-Meldungen",
    "tg.desc": "Der Token bleibt versteckt in den Skript-Einstellungen. Er steht nicht im Code und kommt nie im Browser an.",
    "tg.badge.off": "Nicht eingerichtet",
    "tg.token": "Bot-Token (von @BotFather)",
    "tg.show": "Zeigen",
    "tg.hide": "Verbergen",
    "tg.showAria": "Token zeigen oder verbergen",
    "tg.tokenHint": "Füge den vollständigen Token von @BotFather ein.",
    "tg.tokenSaved": "Der Token ist gespeichert ({mask}). Leer lassen, um ihn zu behalten.",
    "tg.chat": "Chat-ID (deine oder die einer Gruppe)",
    "tg.chatPh": "z. B. 123456789 oder -1001234567890",
    "tg.chatHint": "Schick dem Bot vor dem ersten Test /start, sonst lehnt Telegram die Nachricht ab.",
    "tg.noChat": "Die Chat-ID fehlt.",
    "tg.savedToast": "Telegram gespeichert. Drück „Test senden“ zum Prüfen.",
    "tg.testOk": "Die Testnachricht ist bei Telegram angekommen.",

    "mailui.title": "E-Mail-Meldungen",
    "mailui.desc": "Oben kurz, was passiert ist, darunter die technischen Details. Der volle Verlauf kommt als Link zu deiner Tabelle oder als Anhang.",
    "mailui.legendAria": "Was die Farben in der E-Mail bedeuten",
    "mailui.leg.down": "Down",
    "mailui.leg.ssl": "SSL-Zertifikat",
    "mailui.leg.content": "Falscher Inhalt",
    "mailui.leg.up": "Wieder da",
    "mailui.enabled": "Meldungen auch per E-Mail senden",
    "mailui.hist": "Verlauf in der E-Mail",
    "mailui.hist.link": "Link zu meinem Google Sheet (wie im Original-Skript)",
    "mailui.hist.attach": "Angehängte CSV-Dateien",
    "mailui.hist.both": "Beides",
    "mailui.hist.noSheet": "Dieses Skript liegt in keinem Google Sheet, daher bekommst du die Dateien als Anhang.",
    "mailui.to": "An",
    "mailui.toPh": "du@beispiel.de",
    "mailui.toHint": "Mehrere Adressen durch Kommas getrennt, höchstens 10. Leer = Adresse deines Google-Kontos.",
    "mailui.noAddr": "Keine Adresse",
    "mailui.onToast": "E-Mail-Meldungen sind an.",
    "mailui.offToast": "E-Mail-Meldungen sind aus.",
    "mailui.saveFirst": "Speichere zuerst deine Änderungen, dann sende den Test.",
    "mailui.testOk": "Test gesendet an {to}.",
    "mailui.testLinked": "Test gesendet an {to}, mit dem Link zu deinem Google Sheet.",
    "mailui.testOkAtt": { one: "Test gesendet an {to}, mit {n} Datei im Anhang.", other: "Test gesendet an {to}, mit {n} Dateien im Anhang." },

    "calui.title": "Ausfälle im Google Kalender",
    "calui.desc": "Jeder bestätigte Ausfall wird ein roter Block, der wächst, solange die Website down ist, und grün wird, wenn sie zurück ist.",
    "calui.enabled": "Ausfälle in den Google Kalender eintragen",
    "calui.which": "Welcher Kalender",
    "calui.optDedicated": "Eigener Kalender „Website Monitor — Incidents“ (empfohlen)",
    "calui.optDefault": "Mein Hauptkalender",
    "calui.optCustom": "Anderer Kalender (per ID)",
    "calui.hint": "Der eigene Kalender wird automatisch angelegt; du kannst ihn ausblenden oder einfärben.",
    "calui.writesTo": "Schreibt in: {name}",
    "calui.id": "Kalender-ID",
    "calui.idHint": "Google Kalender → Kalendereinstellungen → Kalender integrieren → Kalender-ID.",
    "calui.test": "Testtermin anlegen",
    "calui.open": { one: "{n} offener Ausfall", other: "{n} offene Ausfälle" },
    "calui.needId": "Gib die Kalender-ID ein oder wähle eine andere Option.",
    "calui.onToast": "Fertig, Ausfälle landen jetzt im Kalender.",
    "calui.offToast": "Kalender ist aus.",
    "calui.testOk": "Testtermin in „{name}“ um {t} angelegt.",

    "hookui.title": "Webhooks: IFTTT, Make, Zapier, Home Assistant…",
    "hookui.desc": "Schickt jede Meldung an einen Automatisierungsdienst. Von dort erreichst du Handys, smarte Lautsprecher, Lampen, Slack und tausende Apps.",
    "hookui.uses": "Womit du es verbinden kannst: IFTTT (ruft dein Handy an oder schickt eine SMS), Make und Zapier (schreiben in eine Tabelle, schicken eine E-Mail oder Nachricht in tausende Apps), n8n (Automatisierungen auf deinem eigenen Server), Home Assistant (schaltet eine Lampe auf Rot oder sagt es über einen smarten Lautsprecher an), Slack, Google Chat und Discord (eine Nachricht im Team-Kanal), ntfy (Benachrichtigung aufs Handy, ohne Konto). Dienst wählen, die Adresse von dort einfügen und „Test senden“ drücken.",
    "hookui.enabled": "Meldungen an Webhooks senden",
    "hookui.preset": "Format",
    "hookui.url": "Adresse",
    "hookui.urlPh": "https://…",
    "hookui.saved": "Gespeichert ({mask}). Leer lassen, um sie zu behalten.",
    "hookui.add": "+ Webhook hinzufügen",
    "hookui.remove": "Entfernen",
    "hookui.hint": "Webhook-Adressen enthalten geheime Schlüssel und bleiben deshalb versteckt in den Skript-Einstellungen. Höchstens 10.",
    "hookui.secret": "Signatur-Geheimnis (optional)",
    "hookui.secretPh": "mindestens 16 Zeichen",
    "hookui.secretSaved": "Ein Geheimnis ist gespeichert. Leer lassen zum Behalten, „-“ zum Entfernen.",
    "hookui.secretHint": "Wenn gesetzt, trägt jede Anfrage den Header X-WM-Signature (HMAC-SHA256), damit der Empfänger prüfen kann, dass sie von dir kommt.",
    "hookui.p.generic": "JSON — Make, Zapier, n8n, Home Assistant",
    "hookui.p.ifttt": "IFTTT (Webhooks)",
    "hookui.p.discord": "Discord",
    "hookui.p.slack": "Slack / Mattermost",
    "hookui.p.gchat": "Google Chat",
    "hookui.p.ntfy": "ntfy — Push aufs Handy",
    "hookui.onToast": "Webhooks gespeichert.",
    "hookui.testOk": { one: "Der Test hat {k} von {n} Webhook erreicht.", other: "Der Test hat {k} von {n} Webhooks erreicht." },
    "hookui.none": "Noch keine Webhooks.",

    "ch.customhook": "eigener Webhook",
    "err.cwMethod": "Wähle POST, PUT oder GET.",
    "err.cwUrl": "Die Adresse des eigenen Webhooks muss mit https:// beginnen, auf einen öffentlichen Server zeigen und darf Felder nur nach der Domain enthalten.",
    "err.cwTooLong": "Die Vorlage ist zu lang (höchstens {n} Zeichen).",
    "err.cwField": "Unbekanntes Feld: {name}. Nutze nur die Felder unter der Vorlage.",
    "err.cwJson": "Die Vorlage beginnt wie JSON, ist aber kein gültiges JSON. Prüfe Kommas, Anführungszeichen und Klammern.",
    "err.cwHeader": "Der zusätzliche Header hat einen ungültigen Namen oder Wert (nur Buchstaben, Ziffern, Bindestriche; keine Zeilenumbrüche).",
    "err.cwNone": "Füge zuerst eine Webhook-Adresse ein.",
    "err.cwFailed": "Dein Webhook hat den Test nicht angenommen ({detail}). Prüfe Adresse und Methode.",
    "cwui.title": "Eigene Webhooks",
    "cwui.desc": "Füge eine beliebige Adresse ein, Website Monitor ruft sie bei jedem Alarm auf: deine API, Node-RED, ein PHP-Skript, alles, was HTTPS spricht.",
    "cwui.enabled": "Eigenen Webhook verwenden",
    "cwui.url": "Webhook-Adresse",
    "cwui.urlPh": "https://dein-server.example/hook",
    "cwui.saved": "Gespeichert ({mask}). Leer lassen, um sie zu behalten.",
    "cwui.method": "Methode",
    "cwui.template": "Anfrage-Body (optional)",
    "cwui.templatePh": "Leer = Standard-JSON mit allen Alarmen.",
    "cwui.templateHint": "Beginnt mit { oder [ → wird als JSON gesendet, Werte automatisch escaped. Alles andere → Klartext. Eine Anfrage pro Website.",
    "cwui.fields": "Felder — tippen zum Einfügen",
    "cwui.getHint": "GET hat keinen Body. Setze die Felder in die Adresse, z. B. ?site={{site}}&status={{status}}.",
    "cwui.header": "Zusätzlicher Header (optional)",
    "cwui.headerName": "Header-Name, z. B. Authorization",
    "cwui.headerValue": "Header-Wert, z. B. Bearer …",
    "cwui.headerSaved": "Ein Wert ist gespeichert. Leer lassen zum Behalten, „-“ eingeben zum Löschen.",
    "cwui.headerHint": "Für ein Token, das dein Server erwartet. Der Wert bleibt in den Skripteinstellungen verborgen.",
    "cwui.signHint": "Signiert mit demselben Geheimnis wie die Webhooks oben (X-WM-Signature), falls gesetzt.",
    "cwui.onToast": "Eigener Webhook gespeichert.",
    "cwui.testOk": "Der Test hat deinen Webhook erreicht ({method}).",
    "cwui.advanced": "Erweitert",
    "err.cwMax": "Du kannst höchstens {n} eigene Webhooks haben.",
    "err.cwGone": "Dieser Webhook existiert nicht mehr. Lade die Seite neu.",
    "err.cwTooBig": "Dieser Webhook ist zu groß zum Speichern (Google speichert höchstens 9 KB pro Einstellung). Kürze den Body.",
    "err.hookTooBig": "Die Webhook-Liste ist zu groß zum Speichern (Google speichert höchstens 9 KB pro Einstellung). Entferne einige oder nutze kürzere Adressen.",
    "cwui.add": "+ Noch einen Webhook hinzufügen",
    "cwui.label": "Name (optional)",
    "cwui.labelPh": "z. B. Node-RED, meine API",
    "cwui.delete": "Löschen",
    "cwui.deleted": "Webhook gelöscht.",
    "cwui.unnamed": "Webhook {n}",
    "cwui.empty": "Noch kein eigener Webhook. Füge einen hinzu und setze seine Adresse ein.",
    "cwui.unsaved": "Neu, noch nicht gespeichert",
    "cwui.count": "{k} von {n}",
    "cwui.clearHint": "Gib „-“ ein, um die gespeicherte Adresse zu entfernen.",
    "cwui.retype": "Die gespeicherte Adresse ist verborgen. Füge die ganze Adresse erneut ein und ergänze dann die Felder.",
    "ch.discord": "Discord",
    "err.dcUrl": "Das ist kein Discord-Kanal-Webhook. So sieht er aus: https://discord.com/api/webhooks/123…/abc…",
    "err.dcNone": "Füge zuerst die Discord-Webhook-Adresse ein.",
    "err.dcMentionId": "Die Rollen- oder Benutzer-ID hat 17–20 Ziffern. In Discord: Einstellungen → Erweitert → Entwicklermodus, dann Rechtsklick → ID kopieren.",
    "err.dcThread": "Die Thread-ID hat 17–20 Ziffern.",
    "err.dcFailed": "Discord hat den Test nicht angenommen ({detail}).",
    "dc.f.status": "Status",
    "dc.f.http": "HTTP-Code",
    "dc.f.ms": "Antwort",
    "dc.f.down": "War down für",
    "dc.f.advice": "Was tun",
    "dcui.title": "Discord",
    "dcui.desc": "Farbige Alarme direkt in einen Discord-Kanal, mit Ping, wenn etwas kaputtgeht.",
    "dcui.enabled": "Alarme an Discord senden",
    "dcui.silent": "Erholungen kommen lautlos",
    "dcui.url": "Webhook-Adresse des Kanals",
    "dcui.urlPh": "https://discord.com/api/webhooks/…",
    "dcui.howTo": "Discord → Kanaleinstellungen → Integrationen → Webhooks → Neuer Webhook → URL kopieren.",
    "dcui.saved": "Gespeichert ({mask}). Leer lassen, um sie zu behalten.",
    "dcui.mention": "Ping bei Problemen",
    "dcui.m.none": "Niemand",
    "dcui.m.here": "@here",
    "dcui.m.everyone": "@everyone",
    "dcui.m.role": "Eine Rolle",
    "dcui.m.user": "Eine Person",
    "dcui.mentionId": "Rollen- oder Benutzer-ID",
    "dcui.mentionHint": "Nur Probleme pingen. Erholungen und Tests nie.",
    "dcui.thread": "Thread-ID (optional)",
    "dcui.threadHint": "Nötig für Forenkanäle; sonst leer lassen.",
    "dcui.dupHint": "Diese Adresse steht auch in der Webhook-Liste. Sie wird nur einmal gesendet, von hier.",
    "dcui.onToast": "Discord gespeichert.",
    "dcui.testOk": "Der Test hat Discord erreicht.",
    "gcui.title": "Google Chat",
    "gcui.desc": "Meldungen in einem Google-Chat-Bereich. Ausfall und Rückkehr jeder Website landen im selben Thread.",
    "gcui.enabled": "Meldungen an Google Chat senden",
    "gcui.thread": "Jede Website in ihrem eigenen Thread",
    "gcui.url": "Webhook-Adresse des Bereichs",
    "gcui.urlPh": "https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "gcui.howTo": "Google Chat am Computer → dein Bereich → Pfeil neben dem Namen → Apps und Integrationen → Webhooks hinzufügen → Speichern → Link kopieren.",
    "gcui.workspace": "Funktioniert nur mit Google Workspace Business oder Enterprise. Bei einem normalen Gmail-Konto fehlt die Schaltfläche „Webhooks hinzufügen“.",
    "gcui.saved": "Gespeichert ({mask}). Leer lassen, um sie zu behalten.",
    "gcui.dupHint": "Diese Adresse steht auch in der Webhook-Liste. Sie wird nur einmal benachrichtigt, von hier.",
    "gcui.onToast": "Google Chat gespeichert.",
    "gcui.testOk": "Der Test ist in Google Chat angekommen.",
    "err.gcUrl": "Das ist kein Google-Chat-Webhook. So sollte er aussehen: https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "err.gcNone": "Füge zuerst die Webhook-Adresse aus Google Chat ein.",
    "err.gcFailed": "Google Chat hat den Test nicht angenommen ({detail}).",
    "mon.legend": "Prüfabstand",
    "mon.m1": "1 Minute",
    "mon.m5": "5 Minuten",
    "mon.m10": "10 Minuten",
    "mon.intervalHint": "Je öfter du prüfst, desto schneller weißt du Bescheid, aber Google gibt nur 90 Minuten Laufzeit am Tag. Website Monitor teilt diese Zeit selbst ein, damit es nie stehen bleibt.",
    "mon.timeout": "Fetch-Timeout in Sekunden",
    "mon.timeoutHint": "Wie lange auf eine Antwort der Website gewartet wird. Zwischen 1 und 30. Wer in dieser Zeit nicht antwortet, gilt als ausgefallen.",
    "mon.retries": "Nachprüfungen zur Bestätigung",
    "mon.retriesHint": "Wie oft nach dem ersten Fehler noch geprüft wird, bevor die Meldung rausgeht. Zwischen 0 und 5. Null heißt Meldung beim ersten Fehler.",
    "mon.save": "Einstellungen speichern",
    "mon.savedToast": "Prüfeinstellungen gespeichert.",
    "grp.nav": "Bereiche der Einstellungen",
    "grp.sites": "Websites",
    "grp.sitesD": "Was Website Monitor überwacht.",
    "grp.when": "Prüfung",
    "grp.whenD": "Wann die Prüfungen laufen.",
    "grp.alerts": "Alarme",
    "grp.alertsD": "Wo du von Problemen erfährst. Schalte so viele ein, wie du willst.",
    "grp.history": "Verlauf",
    "grp.historyD": "Jeder Vorfall, in deinem Kalender.",
    "grp.care": "Wartung",
    "grp.careD": "Sicherung, Zurücksetzen und Unterstützung.",
    "hero.ok": "Alles läuft",
    "hero.bad": "Etwas braucht deine Aufmerksamkeit",
    "hero.idle": "Die automatische Prüfung ist aus",
    "hero.empty": "Noch nichts zu überwachen",
    "hero.emptySub": "Füge deine erste Website in den Einstellungen hinzu.",
    "grp.sitesT": "Was du überwachst",
    "grp.whenT": "Wann geprüft wird",
    "grp.alertsT": "Wohin Alarme gehen",
    "grp.historyT": "Verlauf der Vorfälle",
    "grp.careT": "Wartung",
    "hero.sub": "{a} von {b} Websites online · {meta}",

    "trg.title": "Automatische Prüfung",
    "trg.desc": "Prüfung starten oder stoppen und festlegen, wie oft sie läuft, wie lange sie auf eine Antwort wartet und wie oft sie einen Ausfall bestätigt.",
    "trg.summary": "Abstand: {n} Min. · Timeout: {s} s · Nachprüfungen vor einer Warnung: {r} · Verbraucht in den letzten 24 h: {u} von {b} Min.",
    "trg.quick": "Schnelleinstellungen auf eigener Seite öffnen",
    "set.err.interval": "Wähle einen Prüfabstand: {list} Minuten.",
    "set.err.timeout": "Der Timeout muss eine ganze Zahl zwischen {a} und {b} Sekunden sein.",
    "set.err.retries": "Die Nachprüfungen müssen eine ganze Zahl zwischen {a} und {b} sein.",
    "trg.start": "Automatische Prüfung starten",
    "trg.stop": "Automatische Prüfung stoppen",
    "trg.onToast": "Automatische Prüfung ist an.",
    "trg.offToast": "Automatische Prüfung ist aus. Du bekommst keine Meldungen mehr.",

    "bk.title": "Sicherung",
    "bk.desc": "Speichere die Website-Liste als JSON-Text oder spiel sie zurück.",
    "bk.copy": "Liste kopieren",
    "bk.paste": "Liste einfügen",
    "bk.apply": "Liste hiermit ersetzen",
    "bk.copied": "Liste kopiert. Leg sie als Sicherung irgendwo ab.",
    "bk.shown": "Die Liste steht im Feld unten. Kopier sie von dort.",
    "bk.empty": "Das Feld ist leer. Füge eine früher kopierte Liste ein.",
    "bk.notArray": "es muss eine Liste in eckigen Klammern [ ... ] sein.",
    "bk.applied": { one: "Neue Liste übernommen: {n} Website.", other: "Neue Liste übernommen: {n} Websites." },
    "bk.invalid": "Der Text ist keine gültige Liste: {msg}",

    "don.title": "Gefällt dir Website Monitor?",
    "don.body": "Kostenlos, werbefrei und von einer einzigen Person in Tulcea in ihrer Freizeit gebaut. Wenn er dir eine schlimme Nacht erspart hat, hält ein Kaffee ihn am Leben.",
    "don.btn": "Mit PayPal spenden",
    "don.note": "Öffnet PayPal in einem neuen Tab. Karte oder PayPal-Konto, jeder Betrag.",
    "don.made": "Mit Sorgfalt gemacht in Tulcea, Rumänien",

    "fold.switch": "Ausgeschaltete Dienste einklappen",

    "fold.hint": "Ein ausgeschalteter Dienst zeigt nur seinen Namen und eine Schaltfläche zum Öffnen. Eingeschaltete bleiben sichtbar.",

    "fold.open": "Öffnen",

    "fold.close": "Einklappen",

    "about.title": "Über den Autor",

    "about.lead": "Călin Cătălin Alexandru (z3r001) ist Systemarchitekt und autodidaktischer Programmierer aus Tulcea, Rumänien, mit über 20 Jahren in Netzwerken, IT-Sicherheit und Funkspektrum.",

    "about.p1": "Er schreibt C, C++, Python, PHP und JavaScript unter Linux, Windows und macOS. Ihn interessiert die Mechanik dahinter mehr als die Knöpfe davor: wie Daten fließen, wo etwas brechen kann und wie man das verhindert.",

    "about.p2": "Website Monitor entstand aus eigenem Bedarf: als Erster zu wissen, wenn seine Websites ausfallen, ohne Server und ohne Abo. Jede Version wurde an echten Ausfällen erprobt, nicht nur auf dem Papier.",

    "about.motto": "„Taktik ohne Strategie ist das Getöse vor der Niederlage.“ — Sunzi",

    "about.more": "Weiterlesen",

    "about.less": "Weniger anzeigen",

    "rst.title": "Zähler zurücksetzen",
    "rst.desc": "Leert die Fehlerzähler, die Tagesstatistik und das Ausfallgedächtnis. Die Tabelle bleibt unberührt.",
    "rst.btn": "Zähler zurücksetzen",
    "rst.confirm": "Sicher? Innerhalb von 4 Sekunden noch mal drücken",
    "rst.done": "Zähler geleert."
  }
};

// ===== i18n/el.gs =====
// Website Monitor — Ελληνικά
// Συγγραφέας: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)
(globalThis.WM_I18N = globalThis.WM_I18N || {}).el = {
  meta: { name: "Ελληνικά", plural: "one_other", dec: "," },
  strings: {
    "app.title": "Website Monitor — Πίνακας",
    "web.denied.title": "Δεν επιτρέπεται η πρόσβαση",
    "web.denied.body": "Δεν επιτρέπεται η πρόσβαση. Αυτός ο πίνακας είναι ιδιωτικός.",
    "menu.open": "Άνοιγμα πίνακα",
    "menu.run": "Έλεγχος όλων των ιστότοπων τώρα",
    "menu.trigger": "Έναρξη αυτόματου ελέγχου",

    "err.TIMEOUT.label": "Δεν απαντά εγκαίρως",
    "err.TIMEOUT.plain": "Ο διακομιστής δεν απάντησε εγκαίρως. Οι επισκέπτες βλέπουν μια σελίδα που φορτώνει ατελείωτα.",
    "err.TIMEOUT.advice": "Δες αν ο διακομιστής είναι υπερφορτωμένος ή σταματημένος. Αν είναι σε φιλοξενία, κοίτα τη σελίδα κατάστασής τους.",
    "err.DNS_FAILED.label": "Ο τομέας δεν βρίσκεται",
    "err.DNS_FAILED.plain": "Η διεύθυνση του ιστότοπου δεν οδηγεί πουθενά. Οι επισκέπτες βλέπουν «δεν είναι δυνατή η πρόσβαση στον ιστότοπο».",
    "err.DNS_FAILED.advice": "Έλεγξε ότι ο τομέας δεν έχει λήξει και ότι οι εγγραφές DNS στον καταχωρητή είναι σωστές.",
    "err.CERT_INVALID.label": "Μη έγκυρο πιστοποιητικό SSL",
    "err.CERT_INVALID.plain": "Ο ιστότοπος λειτουργεί, αλλά το πιστοποιητικό ασφαλείας έχει λήξει ή είναι λάθος. Οι περιηγητές δείχνουν κόκκινη προειδοποίηση που διώχνει τους επισκέπτες.",
    "err.CERT_INVALID.advice": "Ανανέωσε το πιστοποιητικό (Let's Encrypt, Cloudflare ή φιλοξενία) και βεβαιώσου ότι καλύπτει ακριβώς αυτόν τον τομέα.",
    "err.CONNECTION_REFUSED.label": "Ο διακομιστής αρνείται τη σύνδεση",
    "err.CONNECTION_REFUSED.plain": "Ο διακομιστής υπάρχει, αλλά κλείνει την πόρτα σε όλους. Συνήθως η υπηρεσία web έχει σταματήσει.",
    "err.CONNECTION_REFUSED.advice": "Επανεκκίνησε τον διακομιστή web (Apache/Nginx) ή έλεγξε το τείχος προστασίας.",
    "err.HTTP_ERROR.label": "Ο διακομιστής απαντά με σφάλμα",
    "err.HTTP_ERROR.plain": "Ο διακομιστής απαντά, αλλά με κωδικό σφάλματος αντί για τη σελίδα.",
    "err.HTTP_ERROR.advice": "Δες τα αρχεία καταγραφής του διακομιστή ή της εφαρμογής (PHP, βάση δεδομένων).",
    "err.CONTENT_MISMATCH.label": "Λάθος σελίδα",
    "err.CONTENT_MISMATCH.plain": "Η σελίδα φορτώνει, αλλά το περιεχόμενο δεν είναι το σωστό: λείπει το αναμενόμενο κείμενο ή εμφανίζεται μήνυμα σφάλματος.",
    "err.CONTENT_MISMATCH.advice": "Άνοιξε τον ιστότοπο σε περιηγητή. Συνήθως έχει πέσει η βάση δεδομένων ή έχει ανασταλεί ο λογαριασμός φιλοξενίας.",
    "err.UNKNOWN.label": "Άγνωστο σφάλμα",
    "err.UNKNOWN.plain": "Ο ιστότοπος δεν μπόρεσε να ελεγχθεί και ο λόγος δεν είναι σαφής.",
    "err.UNKNOWN.advice": "Άνοιξε μόνος σου τον ιστότοπο και δες τα αρχεία καταγραφής.",

    "http.none": "καμία απάντηση",
    "http.ok": "OK",
    "http.server": "σφάλμα διακομιστή",
    "http.client": "σφάλμα αιτήματος",
    "http.301": "μετακινήθηκε μόνιμα",
    "http.302": "προσωρινή ανακατεύθυνση",
    "http.400": "λάθος αίτημα",
    "http.401": "απαιτείται σύνδεση",
    "http.403": "απαγορεύεται η πρόσβαση",
    "http.404": "η σελίδα δεν βρέθηκε",
    "http.408": "έληξε ο χρόνος του αιτήματος",
    "http.429": "πάρα πολλά αιτήματα, ο διακομιστής περιορίζει",
    "http.500": "εσωτερικό σφάλμα διακομιστή",
    "http.502": "λάθος πύλη, ο διακομιστής πίσω της δεν απαντά",
    "http.503": "η υπηρεσία δεν είναι διαθέσιμη, υπερφορτωμένη ή σε συντήρηση",
    "http.504": "έληξε ο χρόνος της πύλης",
    "http.520": "Cloudflare: άγνωστο σφάλμα από τον διακομιστή",
    "http.521": "Cloudflare: ο διακομιστής είναι εκτός λειτουργίας",
    "http.522": "Cloudflare: έληξε ο χρόνος σύνδεσης",
    "http.523": "Cloudflare: ο διακομιστής δεν είναι προσβάσιμος",
    "http.524": "Cloudflare: ο διακομιστής άργησε πολύ",
    "http.525": "Cloudflare: αποτυχία χειραψίας SSL",
    "http.526": "Cloudflare: μη έγκυρο πιστοποιητικό στον διακομιστή",

    "u.second": { one: "{n} δευτερόλεπτο", other: "{n} δευτερόλεπτα" },
    "u.minute": { one: "{n} λεπτό", other: "{n} λεπτά" },
    "u.hour": { one: "{n} ώρα", other: "{n} ώρες" },
    "u.day": { one: "{n} μέρα", other: "{n} μέρες" },
    "dur.and": "{a} και {b}",
    "dur.secDec": "{n} δευτερόλεπτα",

    "status.up": "Λειτουργεί",
    "status.down": "Εκτός λειτουργίας",
    "status.ssl": "Λειτουργεί, αλλά με μη έγκυρο πιστοποιητικό",
    "status.content": "Φορτώνει, αλλά δείχνει λάθος περιεχόμενο",
    "head.up": "Το {name} λειτουργεί ξανά",
    "head.down": "Το {name} είναι εκτός λειτουργίας",
    "head.ssl": "{name}: πρόβλημα με το πιστοποιητικό SSL",
    "head.content": "{name}: η σελίδα δείχνει λάθος περιεχόμενο",
    "reason.upAfter": "Ήταν εκτός λειτουργίας για {d}. Οι επισκέπτες μπορούν να το χρησιμοποιήσουν ξανά.",
    "reason.up": "Οι επισκέπτες μπορούν να το χρησιμοποιήσουν ξανά.",
    "reason.http": "Ο διακομιστής απαντά με σφάλμα {code}. Οι επισκέπτες δεν βλέπουν τον ιστότοπο.",
    "since.down": "Εκτός λειτουργίας από",
    "since.issue": "Πρόβλημα από",
    "alert.sinceFor": "{since} {t}, δηλαδή εδώ και {d}",
    "alert.recoveredAt": "Ξανά σε λειτουργία στις {t}",
    "alert.between": "Μεταξύ {a} και {b}.",
    "alert.nowResponse": "Απαντά τώρα: {code}, σε {ms}",
    "alert.batch": "μετρημένο ομαδικά",
    "alert.whatToDo": "Τι μπορείς να κάνεις: {advice}",
    "alert.code": "κωδικός {code}",
    "alert.nDown": { one: "{n} ιστότοπος εκτός λειτουργίας", other: "{n} ιστότοποι εκτός λειτουργίας" },
    "alert.nUp": { one: "{n} ξανά σε λειτουργία", other: "{n} ξανά σε λειτουργία" },
    "common.serverTime": "Ώρα διακομιστή: {t}",

    "tg.test.title": "Το Telegram συνδέθηκε",
    "tg.test.body": "Από τώρα θα λαμβάνεις εδώ ειδοποίηση όταν ένας ιστότοπος πέφτει και όταν επιστρέφει.",

    "mail.label.down": "ΕΚΤΟΣ",
    "mail.label.ssl": "ΠΙΣΤΟΠΟΙΗΤΙΚΟ SSL",
    "mail.label.content": "ΛΑΘΟΣ ΠΕΡΙΕΧΟΜΕΝΟ",
    "mail.label.up": "ΞΑΝΑ ΣΕ ΛΕΙΤΟΥΡΓΙΑ",
    "mail.label.info": "ΠΛΗΡΟΦΟΡΙΑ",
    "mail.lead.bad": { one: "Προσοχή: ένας από τους ιστότοπούς σου χρειάζεται βοήθεια. Δες τι συμβαίνει.", other: "Προσοχή: {n} από τους ιστότοπούς σου χρειάζονται βοήθεια. Δες τι συμβαίνει." },
    "mail.lead.good": { one: "Καλά νέα: όλα επανήλθαν στο κανονικό.", other: "Καλά νέα: και οι {n} ιστότοποι επανήλθαν στο κανονικό." },
    "mail.lead.mixed": "Ανάμεικτα νέα: {n} έχουν ακόμα πρόβλημα, {m} επανήλθαν. Τα πιο σοβαρά είναι πρώτα.",
    "mail.s.downFor": "Εκτός εδώ και",
    "mail.s.wasDown": "Ήταν εκτός",
    "mail.s.response": "Απόκριση",
    "mail.s.uptime": "Διαθεσιμότητα 7 ημερών",
    "mail.strip.title": "Τελευταίες 30 μέρες",
    "mail.strip.ago": "πριν από 30 μέρες",
    "mail.strip.today": "Σήμερα",
    "mail.strip.noData": "χωρίς δεδομένα",
    "mail.details": "ΤΕΧΝΙΚΕΣ ΛΕΠΤΟΜΕΡΕΙΕΣ",
    "mail.r.address": "Διεύθυνση",
    "mail.r.status": "Κατάσταση",
    "mail.r.http": "Κωδικός HTTP",
    "mail.r.response": "Χρόνος απόκρισης",
    "mail.r.downExact": "Ακριβής διάρκεια διακοπής",
    "mail.r.unreported": "Διακοπή που δεν αναφέρθηκε εγκαίρως",
    "mail.r.type": "Είδος προβλήματος",
    "mail.r.internal": "Εσωτερικός κωδικός",
    "mail.r.message": "Τεχνικό μήνυμα",
    "mail.r.failures": "Αποτυχίες στη σειρά",
    "mail.r.advice": "Τι μπορείς να κάνεις",
    "mail.r.uptime7": "Διαθεσιμότητα, τελευταίες 7 μέρες",
    "mail.r.interval": "Έλεγχος κάθε",
    "mail.r.ssl": "Έλεγχος πιστοποιητικού SSL",
    "mail.v.uptime7": "{pct}% ({ok} από {total} έλεγχοι OK)",
    "mail.v.on": "ενεργός",
    "mail.v.off": "ανενεργός",
    "mail.footer": "Στάλθηκε από το Website Monitor · ώρα διακομιστή {t}",
    "mail.subj.upAfter": "Το {name} λειτουργεί ξανά μετά από {d}",
    "mail.att.none": "Δεν υπάρχει ακόμα ιστορικό για επισύναψη.",
    "mail.att.off": "Τα συνημμένα ιστορικού είναι απενεργοποιημένα στις ρυθμίσεις.",
    "mail.att.full": "το πλήρες ιστορικό ελέγχων ({n} γραμμές{zip})",
    "mail.att.zip": ", συμπιεσμένο σε ZIP επειδή είναι μεγάλο",
    "mail.att.daily": "η ημερήσια σύνοψη διαθεσιμότητας ({n} ημέρες-ιστότοπου)",
    "mail.att.note": "Συνημμένα: {list}. Ανοίγουν κατευθείαν στο Excel ή στα Google Sheets.",
    "mail.att.and": " και ",
    "mail.sheet.open": "Άνοιγμα στα Google Sheets",
    "mail.sheet.note": "Κάθε έλεγχος, ζωντανά, στο Google Sheet σου",
    "mail.att.failed": "(Αυτή τη φορά δεν ήταν δυνατή η επισύναψη του ιστορικού.)",
    "mail.test.subject": "Website Monitor: η δοκιμή πέτυχε",
    "mail.test.title": "Τα email ειδοποίησης λειτουργούν",
    "mail.test.body": "Παρακάτω βλέπεις πώς είναι κάθε είδος ειδοποίησης. Είναι μόνο παραδείγματα: οι ιστότοποί σου είναι εντάξει.",
    "mail.test.pre": "Η δοκιμή πέτυχε. Έτσι είναι οι ειδοποιήσεις σου.",
    "mail.test.lead": "Γεια! Είναι απλώς μια δοκιμή, δεν χάλασε τίποτα. Σου έρχεται για να ξέρεις πώς θα μοιάζει μια πραγματική ειδοποίηση.",

    "csv.h.time": "Ημερομηνία και ώρα",
    "csv.h.site": "Ιστότοπος",
    "csv.h.status": "Κατάσταση",
    "csv.h.http": "Κωδικός HTTP",
    "csv.h.ms": "Χρόνος απόκρισης (ms)",
    "csv.h.type": "Είδος προβλήματος",
    "csv.h.details": "Λεπτομέρειες",
    "csv.h.retry": "Βήμα επιβεβαίωσης",
    "csv.h.alert": "Ειδοποίηση στάλθηκε",
    "csv.d.site": "Ιστότοπος",
    "csv.d.day": "Ημέρα",
    "csv.d.checks": "Έλεγχοι",
    "csv.d.ok": "OK",
    "csv.d.pct": "Διαθεσιμότητα %",
    "csv.up": "ΛΕΙΤΟΥΡΓΕΙ",
    "csv.down": "ΕΚΤΟΣ",
    "csv.yes": "ΝΑΙ",
    "csv.no": "ΟΧΙ",
    "csv.retry": "Επανέλεγχος {n}",

    "cal.desc": "Διακοπές που εντοπίστηκαν αυτόματα από το Website Monitor.",
    "cal.pending": "(δημιουργείται στην πρώτη διακοπή)",
    "cal.t.down": "ΕΚΤΟΣ · {name}",
    "cal.t.up": "ΕΠΙΛΥΘΗΚΕ · {name} · {d}",
    "cal.t.test": "ΔΟΚΙΜΗ · Website Monitor",
    "cal.l.site": "Ιστότοπος: {v}",
    "cal.l.url": "URL: {v}",
    "cal.l.start": "Έναρξη διακοπής: {v}",
    "cal.l.back": "Ξανά σε λειτουργία: {v}",
    "cal.l.total": "Συνολική διάρκεια: {v}",
    "cal.l.firstOk": "Πρώτη καλή απόκριση: {code} σε {ms}",
    "cal.l.what": "Τι συμβαίνει: {v}",
    "cal.l.http": "Κωδικός HTTP: {v}",
    "cal.l.advice": "Τι μπορείς να κάνεις: {v}",
    "cal.l.detail": "Λεπτομέρεια: {v}",
    "cal.l.failures": "Αποτυχίες στη σειρά: {v}",
    "cal.l.lastCheck": "Τελευταίος έλεγχος: {v}",
    "cal.test.l1": "Δοκιμαστικό συμβάν από τον πίνακα του Website Monitor.",
    "cal.test.l2": "Αν το βλέπεις, οι πραγματικές διακοπές θα μπαίνουν ακριβώς σε αυτό το ημερολόγιο. Μπορείς να το σβήσεις άφοβα.",

    "hook.test.title": "Το webhook συνδέθηκε",
    "hook.test.body": "Από τώρα το Website Monitor θα στέλνει τις ειδοποιήσεις του και εδώ.",

    "err.access": "Δεν επιτρέπεται η πρόσβαση. Μόνο ο κάτοχος του script μπορεί να χρησιμοποιεί αυτόν τον πίνακα.",
    "err.targetsArray": "Η λίστα ιστότοπων πρέπει να είναι λίστα.",
    "err.targetInvalid": "Μη έγκυρες ρυθμίσεις για «{name}». Έλεγξε το όνομα και τη δημόσια διεύθυνση (http/https).",
    "err.targetDuplicate": "Υπάρχει ήδη ιστότοπος με όνομα «{name}». Χρησιμοποίησε μοναδικά ονόματα.",
    "err.targetNotFound": "Ο ιστότοπος «{name}» δεν είναι στη λίστα.",
    "err.tgBoth": "Χρειάζονται και το token του bot και το Chat ID.",
    "err.tgToken": "Το token του bot δεν φαίνεται σωστό (μοιάζει με 123456789:ABCdef...).",
    "err.tgChat": "Το Chat ID πρέπει να είναι αριθμός, π.χ. 123456789 ή -100...",
    "err.tgNotConfigured": "Αποθήκευσε πρώτα το token του bot και το Chat ID.",
    "err.tgRejected": "Το Telegram απέρριψε το μήνυμα. Έλεγξε ότι έστειλες /start στο bot και ότι το ID είναι σωστό.",
    "err.mailInvalid": "Το «{addr}» δεν μοιάζει με έγκυρη διεύθυνση email.",
    "err.mailMax": "Έως {n} παραλήπτες. Η Google περιορίζει πόσα email μπορεί να στείλει ένα script την ημέρα.",
    "err.mailNone": "Βάλε τουλάχιστον μία διεύθυνση email.",
    "err.mailSaveFirst": "Αποθήκευσε πρώτα τουλάχιστον μία διεύθυνση email.",
    "err.mailFailed": "Το email δεν στάλθηκε. Έλεγξε τη διεύθυνση ή το ημερήσιο όριο της Google (δες Executions στον επεξεργαστή).",
    "err.calCustomMissing": "Το ID του προσαρμοσμένου ημερολογίου λείπει ή είναι λάθος.",
    "err.calNotFound": "Το ημερολόγιο «{id}» δεν υπάρχει ή δεν έχεις πρόσβαση.",
    "err.calIdInvalid": "Μη έγκυρο ID ημερολογίου. Θα το βρεις στο Google Calendar → Ρυθμίσεις ημερολογίου → Ενσωμάτωση ημερολογίου.",
    "err.calNotEnabled": "Ενεργοποίησε και αποθήκευσε πρώτα την καταγραφή στο ημερολόγιο.",
    "err.busy": "Τρέχει ήδη άλλος έλεγχος. Δοκίμασε ξανά σε λίγα δευτερόλεπτα.",
    "err.hookUrl": "Η διεύθυνση ενός webhook πρέπει να ξεκινά με https:// και να δείχνει σε δημόσιο διακομιστή.",
    "err.hookNtfy": "Για το ntfy βάλε την πλήρη διεύθυνση του θέματος, π.χ. https://ntfy.sh/my-alerts.",
    "err.hookMax": "Έως {n} webhooks.",
    "err.hookNone": "Πρόσθεσε πρώτα τουλάχιστον μία διεύθυνση webhook.",
    "err.hookSecret": "Το μυστικό υπογραφής πρέπει να έχει τουλάχιστον 16 χαρακτήρες ή να μείνει κενό.",
    "err.hookFailed": "Κανένα webhook δεν δέχτηκε τη δοκιμή ({detail}). Έλεγξε τη διεύθυνση.",

    "ui.loading": "Φόρτωση...",
    "ui.updatedAt": "Ενημερώθηκε στις {t}",
    "ui.navAria": "Κύριες ενότητες",
    "ui.tab.dashboard": "Πίνακας",
    "ui.tab.settings": "Ρυθμίσεις",
    "ui.auto.title": "Ο πίνακας ανανεώνεται μόνος του κάθε λεπτό",
    "ui.auto.off": "Αυτόματα: όχι",
    "ui.auto.on": "Αυτόματα: κάθε λεπτό",
    "ui.auto.toast": "Ο πίνακας ανανεώνεται πλέον μόνος του κάθε λεπτό.",
    "ui.theme.aria": "Εναλλαγή σκούρου και φωτεινού θέματος",
    "ui.theme.dark": "Θέμα: σκούρο",
    "ui.theme.light": "Θέμα: φωτεινό",
    "ui.lang.aria": "Γλώσσα",
    "ui.lang.toast": "Η γλώσσα άλλαξε.",
    "ui.refresh": "Ανανέωση",
    "ui.runNow": "Έλεγχος τώρα",
    "ui.busy.loading": "Φόρτωση...",
    "ui.busy.checking": "Έλεγχος...",
    "ui.busy.saving": "Αποθήκευση...",
    "ui.busy.sending": "Αποστολή...",
    "ui.busy.creating": "Δημιουργία...",
    "ui.busy.applying": "Εφαρμογή...",
    "ui.busy.resetting": "Μηδενισμός...",
    "ui.busy.verifying": "Έλεγχος πρόσβασης...",
    "ui.toast.allChecked": "Όλοι οι ιστότοποι ελέγχθηκαν.",
    "ui.toast.loadFail": "Δεν ήταν δυνατή η φόρτωση των δεδομένων: {msg}",
    "ui.common.save": "Αποθήκευση",
    "ui.common.sendTest": "Αποστολή δοκιμής",
    "ui.common.off": "Ανενεργό",
    "ui.common.active": "Ενεργό",
    "ui.common.error": "Σφάλμα",

    "kpi.uptime.label": "Διαθεσιμότητα · 7 μέρες",
    "kpi.uptime.meta0": "Όλοι οι ενεργοί ιστότοποι",
    "kpi.uptime.checks": { one: "{n} έλεγχος τις τελευταίες 7 μέρες", other: "{n} έλεγχοι τις τελευταίες 7 μέρες" },
    "kpi.uptime.none": "Εμφανίζεται μετά τους πρώτους ελέγχους",
    "kpi.online.label": "Ιστότοποι που λειτουργούν",
    "kpi.online.problems": { one: "{n} ιστότοπος έχει πρόβλημα", other: "{n} ιστότοποι έχουν πρόβλημα" },
    "kpi.online.allPaused": "όλοι λειτουργούν · {n} σε παύση",
    "kpi.online.all": "όλοι λειτουργούν",
    "kpi.lat.label": "Μέσος χρόνος απόκρισης",
    "kpi.lat.meta0": "Πόσο περιμένει ένας επισκέπτης το πρώτο byte",
    "kpi.lat.range": "ταχύτερος {a} ms · πιο αργός {b} ms",
    "kpi.lat.none": "Πάτησε «Έλεγχος τώρα» για μέτρηση",
    "kpi.eng.label": "Αυτόματος έλεγχος",
    "kpi.eng.on": "Ενεργός",
    "kpi.eng.off": "Ανενεργός",
    "kpi.eng.channels": "Ειδοποιήσεις μέσω {list}",
    "kpi.eng.none": "Δεν έχουν ρυθμιστεί ειδοποιήσεις: δεν θα μάθεις πότε πέφτει ένας ιστότοπος!",
    "ch.telegram": "Telegram",
    "ch.email": "email",
    "ch.webhook": "webhooks",
    "ch.calendar": "Ημερολόγιο",

    "chart.title": "Χρόνος απόκρισης, έλεγχο προς έλεγχο",
    "chart.desc": "Πέρασε το ποντίκι ή άγγιξε το γράφημα. Κόκκινη κουκκίδα = εκτός, κίτρινη = αργό (πάνω από 1,5 δευτερόλεπτο).",
    "chart.filterAria": "Φιλτράρισμα γραφήματος ανά ιστότοπο",
    "chart.aria": "Γράφημα χρόνου απόκρισης",
    "chart.all": "Όλοι οι ιστότοποι",
    "chart.empty": "Πάτησε «Έλεγχος τώρα» για να δεις τα πρώτα σημεία.",
    "chart.summary": "Τι δείχνει το γράφημα, σημείο προς σημείο: {list}.",
    "chart.up": "λειτουργεί",
    "chart.down": "εκτός",
    "chart.code": "κωδικός {code} · {ms} ms",

    "sites.title": "Οι ιστότοποί σου",
    "sites.desc": "Πώς είναι τώρα κάθε ιστότοπος και πώς πήγε τις τελευταίες 7 μέρες.",
    "sites.add": "+ Προσθήκη ιστότοπου",
    "sites.empty": "Δεν υπάρχουν ακόμα ιστότοποι. Πάτησε «+ Προσθήκη ιστότοπου» για τον πρώτο.",
    "badge.paused": "Σε παύση",
    "badge.down": "Εκτός",
    "badge.ssl": "Πρόβλημα SSL",
    "badge.content": "Λάθος περιεχόμενο",
    "badge.up": "Λειτουργεί",
    "badge.unchecked": "Δεν ελέγχθηκε",
    "m.code": "Κωδικός",
    "m.response": "Απόκριση",
    "m.days7": "7 μέρες",
    "m.every": "Κάθε",
    "m.everyVal": "{n} λεπτά",
    "card.reason": "{label} · από {t}",
    "tag.sslOn": "SSL ελέγχεται",
    "tag.sslOff": "SSL αγνοείται",
    "tag.redirOn": "Ακολουθεί ανακατευθύνσεις",
    "tag.redirOff": "Χωρίς ανακατευθύνσεις",
    "tag.content": "Ελέγχει το περιεχόμενο",
    "tag.calendar": "Διακοπή στο ημερολόγιο",
    "tag.failsRow": { one: "{n} αποτυχία στη σειρά", other: "{n} αποτυχίες στη σειρά" },
    "tag.failOf": "Αποτυχία {n} από {m} πριν την ειδοποίηση",
    "card.last": "Τελευταίος έλεγχος: {t}",
    "card.never": "Δεν έχει ελεγχθεί ακόμα",
    "card.check": "Έλεγχος",
    "card.edit": "Επεξεργασία",
    "card.checkedToast": "Το «{name}» ελέγχθηκε.",

    "log.title": "Τελευταίοι έλεγχοι",
    "log.desc": "Οι τελευταίες 30 γραμμές από το υπολογιστικό φύλλο, οι νεότερες πάνω.",
    "log.h.when": "Πότε",
    "log.h.site": "Ιστότοπος",
    "log.h.status": "Κατάσταση",
    "log.h.code": "Κωδικός",
    "log.h.resp": "Απόκριση",
    "log.h.what": "Τι έγινε",
    "log.h.alert": "Ειδοποίηση",
    "log.empty": "Δεν υπάρχουν ακόμα γραμμές. Το αρχείο γράφεται μόνο αν το script είναι συνδεδεμένο με ένα Google Sheet.",
    "log.ok": "Όλα καλά",
    "log.sent": "Στάλθηκε",

    "cfg.sites.title": "Ιστότοποι",
    "cfg.sites.desc": "Βάλε σε παύση, επεξεργάσου ή διάγραψε οποιονδήποτε ιστότοπο.",
    "cfg.sites.new": "+ Νέος ιστότοπος",
    "cfg.sites.empty": "Η λίστα είναι κενή. Πρόσθεσε έναν ιστότοπο με τη φόρμα παρακάτω.",
    "cfg.sub": "{url} · κάθε {n} λεπτά · SSL {ssl}",
    "cfg.ssl.on": "ελέγχεται",
    "cfg.ssl.off": "αγνοείται",
    "cfg.pause": "Παύση",
    "cfg.resume": "Συνέχεια",
    "cfg.delete": "Διαγραφή",
    "cfg.confirmDelete": "Σίγουρα; Πάτησε ξανά",

    "ed.addTitle": "Προσθήκη ιστότοπου",
    "ed.editTitle": "Επεξεργασία: {name}",
    "ed.desc": "Αποθηκεύεται στο script μόλις πατήσεις το κουμπί από κάτω.",
    "ed.cancel": "Άκυρο",
    "ed.name": "Σύντομο όνομα *",
    "ed.namePh": "π.χ. my_site",
    "ed.nameHint": "Μόνο λατινικά γράμματα, ψηφία, _ ή -. Έτσι εμφανίζεται στις ειδοποιήσεις.",
    "ed.url": "Διεύθυνση ιστότοπου *",
    "ed.urlHint": "Με http:// ή https:// μπροστά.",
    "ed.codes": "Κωδικοί απόκρισης που σημαίνουν «λειτουργεί»",
    "ed.codesHint": "Χωρισμένοι με κόμμα. Συνήθως μόνο 200.",
    "ed.interval": "Έλεγχος κάθε (λεπτά)",
    "ed.intervalHint": "Προεπιλογή 10. Όχι πιο συχνά από τον αυτόματο έλεγχο παραπάνω. Έως 1440 (μία μέρα).",
    "ed.expect": "Κείμενο που πρέπει να υπάρχει στη σελίδα (προαιρετικό)",
    "ed.expectPh": "Π.χ. το όνομα του ιστότοπου στο υποσέλιδο",
    "ed.expectHint": "Αν η σελίδα φορτώνει αλλά λείπει αυτό το κείμενο, ο ιστότοπος θεωρείται εκτός.",
    "ed.forbid": "Κείμενο που σημαίνει χαλασμένη σελίδα (προαιρετικό)",
    "ed.forbidHint": "Χωρισμένα με κόμμα. Πιάνει σελίδες με νεκρή βάση δεδομένων ή ανασταλμένο λογαριασμό που αλλιώς θα φαίνονταν κανονικές.",
    "ed.enabled": "Έλεγχος αυτού του ιστότοπου",
    "ed.ssl": "Έλεγχος και του πιστοποιητικού SSL (συνιστάται)",
    "ed.redir": "Ακολούθηση ανακατευθύνσεων (301 / 302)",
    "ed.add": "Προσθήκη ιστότοπου",
    "ed.save": "Αποθήκευση αλλαγών",
    "ed.invalid": "Γράψε ένα όνομα και μια διεύθυνση που ξεκινά με http:// ή https://",
    "ed.savedToast": "Το «{name}» αποθηκεύτηκε.",
    "ed.addedToast": "Το «{name}» προστέθηκε. Πάτησε «Έλεγχος τώρα» για δοκιμή.",
    "ed.resumedToast": "Το «{name}» ελέγχεται ξανά.",
    "ed.pausedToast": "Το «{name}» είναι σε παύση.",
    "ed.deletedToast": "Το «{name}» διαγράφηκε.",

    "tg.title": "Ειδοποιήσεις Telegram",
    "tg.desc": "Το token μένει κρυφό στις ρυθμίσεις του script. Δεν υπάρχει στον κώδικα και δεν φτάνει ποτέ στον περιηγητή.",
    "tg.badge.off": "Δεν ρυθμίστηκε",
    "tg.token": "Token του bot (από @BotFather)",
    "tg.show": "Εμφάνιση",
    "tg.hide": "Απόκρυψη",
    "tg.showAria": "Εμφάνιση ή απόκρυψη του token",
    "tg.tokenHint": "Επικόλλησε ολόκληρο το token από το @BotFather.",
    "tg.tokenSaved": "Το token αποθηκεύτηκε ({mask}). Άφησέ το κενό για να μείνει ίδιο.",
    "tg.chat": "Chat ID (το δικό σου ή μιας ομάδας)",
    "tg.chatPh": "π.χ. 123456789 ή -1001234567890",
    "tg.chatHint": "Στείλε /start στο bot πριν την πρώτη δοκιμή, αλλιώς το Telegram θα απορρίψει το μήνυμα.",
    "tg.noChat": "Λείπει το Chat ID.",
    "tg.savedToast": "Το Telegram αποθηκεύτηκε. Πάτησε «Αποστολή δοκιμής» για έλεγχο.",
    "tg.testOk": "Το δοκιμαστικό μήνυμα έφτασε στο Telegram.",

    "mailui.title": "Ειδοποιήσεις μέσω email",
    "mailui.desc": "Πάνω, μια σύντομη περίληψη του τι έγινε· από κάτω, οι τεχνικές λεπτομέρειες. Το πλήρες ιστορικό έρχεται ως σύνδεσμος στο φύλλο σου ή ως συνημμένο.",
    "mailui.legendAria": "Τι σημαίνουν τα χρώματα στο email",
    "mailui.leg.down": "Εκτός",
    "mailui.leg.ssl": "Πιστοποιητικό SSL",
    "mailui.leg.content": "Λάθος περιεχόμενο",
    "mailui.leg.up": "Ξανά σε λειτουργία",
    "mailui.enabled": "Αποστολή ειδοποιήσεων και με email",
    "mailui.hist": "Ιστορικό στο email",
    "mailui.hist.link": "Σύνδεσμος στο Google Sheet μου (όπως στο αρχικό script)",
    "mailui.hist.attach": "Συνημμένα αρχεία CSV",
    "mailui.hist.both": "Και τα δύο",
    "mailui.hist.noSheet": "Αυτό το script δεν βρίσκεται μέσα σε Google Sheet, οπότε θα λαμβάνεις τα αρχεία ως συνημμένα.",
    "mailui.to": "Προς",
    "mailui.toPh": "esy@paradeigma.gr",
    "mailui.toHint": "Πολλές διευθύνσεις χωρισμένες με κόμμα, έως 10. Κενό = η διεύθυνση του λογαριασμού σου Google.",
    "mailui.noAddr": "Χωρίς διεύθυνση",
    "mailui.onToast": "Οι ειδοποιήσεις email είναι ενεργές.",
    "mailui.offToast": "Οι ειδοποιήσεις email είναι ανενεργές.",
    "mailui.saveFirst": "Αποθήκευσε πρώτα τις αλλαγές και μετά στείλε τη δοκιμή.",
    "mailui.testOk": "Η δοκιμή στάλθηκε στο {to}.",
    "mailui.testLinked": "Η δοκιμή στάλθηκε στο {to}, με τον σύνδεσμο προς το Google Sheet σου.",
    "mailui.testOkAtt": { one: "Η δοκιμή στάλθηκε στο {to}, με {n} συνημμένο αρχείο.", other: "Η δοκιμή στάλθηκε στο {to}, με {n} συνημμένα αρχεία." },

    "calui.title": "Διακοπές στο Google Calendar",
    "calui.desc": "Κάθε επιβεβαιωμένη διακοπή γίνεται ένα κόκκινο μπλοκ που μεγαλώνει όσο ο ιστότοπος είναι εκτός και γίνεται πράσινο όταν επιστρέψει.",
    "calui.enabled": "Καταγραφή διακοπών στο Google Calendar",
    "calui.which": "Ποιο ημερολόγιο",
    "calui.optDedicated": "Ξεχωριστό ημερολόγιο «Website Monitor — Incidents» (συνιστάται)",
    "calui.optDefault": "Το κύριο ημερολόγιό μου",
    "calui.optCustom": "Άλλο ημερολόγιο (με ID)",
    "calui.hint": "Το ξεχωριστό ημερολόγιο δημιουργείται αυτόματα· μπορείς να το κρύψεις ή να του δώσεις δικό του χρώμα.",
    "calui.writesTo": "Γράφει στο: {name}",
    "calui.id": "ID ημερολογίου",
    "calui.idHint": "Google Calendar → Ρυθμίσεις ημερολογίου → Ενσωμάτωση ημερολογίου → Αναγνωριστικό ημερολογίου.",
    "calui.test": "Δημιουργία δοκιμαστικού συμβάντος",
    "calui.open": { one: "{n} ανοιχτή διακοπή", other: "{n} ανοιχτές διακοπές" },
    "calui.needId": "Γράψε το ID του ημερολογίου ή διάλεξε άλλη επιλογή.",
    "calui.onToast": "Έτοιμο, οι διακοπές πηγαίνουν πλέον στο ημερολόγιο.",
    "calui.offToast": "Το ημερολόγιο είναι ανενεργό.",
    "calui.testOk": "Το δοκιμαστικό συμβάν προστέθηκε στο «{name}» στις {t}.",

    "hookui.title": "Webhooks: IFTTT, Make, Zapier, Home Assistant…",
    "hookui.desc": "Στέλνει κάθε ειδοποίηση σε μια υπηρεσία αυτοματισμού. Από εκεί φτάνεις σε τηλέφωνα, έξυπνα ηχεία, φώτα, Slack και χιλιάδες εφαρμογές.",
    "hookui.uses": "Με τι μπορείς να το συνδέσεις: IFTTT (καλεί το τηλέφωνό σου ή στέλνει SMS), Make και Zapier (γράφουν μια γραμμή σε φύλλο, στέλνουν email ή μήνυμα σε χιλιάδες εφαρμογές), n8n (αυτοματισμοί στον δικό σου διακομιστή), Home Assistant (ανάβει κόκκινο φως ή το ανακοινώνει σε έξυπνο ηχείο), Slack, Google Chat και Discord (μήνυμα στο κανάλι της ομάδας), ntfy (ειδοποίηση στο τηλέφωνο, χωρίς λογαριασμό). Διάλεξε την υπηρεσία, επικόλλησε τη διεύθυνση που σου δίνει και πάτησε «Αποστολή δοκιμής».",
    "hookui.enabled": "Αποστολή ειδοποιήσεων σε webhooks",
    "hookui.preset": "Μορφή",
    "hookui.url": "Διεύθυνση",
    "hookui.urlPh": "https://…",
    "hookui.saved": "Αποθηκεύτηκε ({mask}). Άφησέ το κενό για να μείνει.",
    "hookui.add": "+ Προσθήκη webhook",
    "hookui.remove": "Αφαίρεση",
    "hookui.hint": "Οι διευθύνσεις webhook περιέχουν μυστικά κλειδιά, γι' αυτό μένουν κρυφές στις ρυθμίσεις του script. Έως 10.",
    "hookui.secret": "Μυστικό υπογραφής (προαιρετικό)",
    "hookui.secretPh": "τουλάχιστον 16 χαρακτήρες",
    "hookui.secretSaved": "Υπάρχει αποθηκευμένο μυστικό. Άφησέ το κενό για να μείνει, γράψε «-» για να σβηστεί.",
    "hookui.secretHint": "Αν οριστεί, κάθε αίτημα φέρει την κεφαλίδα X-WM-Signature (HMAC-SHA256), ώστε ο παραλήπτης να ελέγξει ότι προέρχεται από σένα.",
    "hookui.p.generic": "JSON — Make, Zapier, n8n, Home Assistant",
    "hookui.p.ifttt": "IFTTT (Webhooks)",
    "hookui.p.discord": "Discord",
    "hookui.p.slack": "Slack / Mattermost",
    "hookui.p.gchat": "Google Chat",
    "hookui.p.ntfy": "ntfy — ειδοποίηση στο κινητό",
    "hookui.onToast": "Τα webhooks αποθηκεύτηκαν.",
    "hookui.testOk": { one: "Η δοκιμή έφτασε σε {k} από {n} webhook.", other: "Η δοκιμή έφτασε σε {k} από {n} webhooks." },
    "hookui.none": "Δεν υπάρχουν ακόμα webhooks.",

    "ch.customhook": "προσαρμοσμένο webhook",
    "err.cwMethod": "Διάλεξε POST, PUT ή GET.",
    "err.cwUrl": "Η διεύθυνση του προσαρμοσμένου webhook πρέπει να ξεκινά με https://, να δείχνει σε δημόσιο διακομιστή και επιτρέπει πεδία μόνο μετά το domain.",
    "err.cwTooLong": "Το πρότυπο είναι πολύ μεγάλο (έως {n} χαρακτήρες).",
    "err.cwField": "Άγνωστο πεδίο: {name}. Χρησιμοποίησε μόνο τα πεδία κάτω από το πρότυπο.",
    "err.cwJson": "Το πρότυπο ξεκινά σαν JSON αλλά δεν είναι έγκυρο JSON. Έλεγξε κόμματα, εισαγωγικά και αγκύλες.",
    "err.cwHeader": "Η επιπλέον κεφαλίδα έχει άκυρο όνομα ή τιμή (μόνο γράμματα, ψηφία και παύλες· χωρίς αλλαγή γραμμής).",
    "err.cwNone": "Επικόλλησε πρώτα μια διεύθυνση webhook.",
    "err.cwFailed": "Το webhook σου δεν δέχτηκε τη δοκιμή ({detail}). Έλεγξε διεύθυνση και μέθοδο.",
    "cwui.title": "Προσαρμοσμένα webhooks",
    "cwui.desc": "Επικόλλησε οποιαδήποτε διεύθυνση και το Website Monitor θα την καλεί σε κάθε ειδοποίηση: το API σου, Node-RED, ένα PHP script, ό,τι μιλά HTTPS.",
    "cwui.enabled": "Χρήση προσαρμοσμένου webhook",
    "cwui.url": "Διεύθυνση webhook",
    "cwui.urlPh": "https://o-server-sou.example/hook",
    "cwui.saved": "Αποθηκεύτηκε ({mask}). Άφησέ το κενό για να μείνει.",
    "cwui.method": "Μέθοδος",
    "cwui.template": "Σώμα αιτήματος (προαιρετικό)",
    "cwui.templatePh": "Κενό = τυπικό JSON με όλες τις ειδοποιήσεις.",
    "cwui.templateHint": "Ξεκινά με { ή [ → στέλνεται ως JSON, οι τιμές γίνονται escape αυτόματα. Αλλιώς → απλό κείμενο. Ένα αίτημα ανά site.",
    "cwui.fields": "Πεδία — πάτησε για εισαγωγή",
    "cwui.getHint": "Το GET δεν έχει σώμα. Βάλε τα πεδία στη διεύθυνση, π.χ. ?site={{site}}&status={{status}}.",
    "cwui.header": "Επιπλέον κεφαλίδα (προαιρετικό)",
    "cwui.headerName": "Όνομα κεφαλίδας, π.χ. Authorization",
    "cwui.headerValue": "Τιμή κεφαλίδας, π.χ. Bearer …",
    "cwui.headerSaved": "Υπάρχει αποθηκευμένη τιμή. Άφησέ το κενό για να μείνει, γράψε «-» για διαγραφή.",
    "cwui.headerHint": "Για ένα token που περιμένει ο διακομιστής σου. Η τιμή μένει κρυφή στις ρυθμίσεις του script.",
    "cwui.signHint": "Υπογεγραμμένο με το ίδιο μυστικό με τα παραπάνω webhooks (X-WM-Signature), αν έχεις ορίσει.",
    "cwui.onToast": "Το προσαρμοσμένο webhook αποθηκεύτηκε.",
    "cwui.testOk": "Η δοκιμή έφτασε στο webhook σου ({method}).",
    "cwui.advanced": "Για προχωρημένους",
    "err.cwMax": "Μπορείς να έχεις έως {n} προσαρμοσμένα webhooks.",
    "err.cwGone": "Αυτό το webhook δεν υπάρχει πια. Ανανέωσε τη σελίδα.",
    "err.cwTooBig": "Το webhook είναι πολύ μεγάλο για αποθήκευση (το Google κρατά έως 9 KB ανά ρύθμιση). Συντόμευσε το σώμα.",
    "err.hookTooBig": "Η λίστα webhooks είναι πολύ μεγάλη για αποθήκευση (το Google κρατά έως 9 KB ανά ρύθμιση). Αφαίρεσε μερικά ή χρησιμοποίησε μικρότερες διευθύνσεις.",
    "cwui.add": "+ Πρόσθεσε άλλο ένα webhook",
    "cwui.label": "Όνομα (προαιρετικό)",
    "cwui.labelPh": "π.χ. Node-RED, το API μου",
    "cwui.delete": "Διαγραφή",
    "cwui.deleted": "Το webhook διαγράφηκε.",
    "cwui.unnamed": "Webhook {n}",
    "cwui.empty": "Δεν υπάρχει ακόμη προσαρμοσμένο webhook. Πρόσθεσε ένα και επικόλλησε τη διεύθυνσή του.",
    "cwui.unsaved": "Νέο, δεν έχει αποθηκευτεί",
    "cwui.count": "{k} από {n}",
    "cwui.clearHint": "Γράψε «-» για να διαγράψεις την αποθηκευμένη διεύθυνση.",
    "cwui.retype": "Η αποθηκευμένη διεύθυνση είναι κρυφή. Επικόλλησε ξανά ολόκληρη τη διεύθυνση και μετά πρόσθεσε τα πεδία.",
    "ch.discord": "Discord",
    "err.dcUrl": "Αυτό δεν είναι webhook καναλιού Discord. Πρέπει να μοιάζει έτσι: https://discord.com/api/webhooks/123…/abc…",
    "err.dcNone": "Επικόλλησε πρώτα τη διεύθυνση του webhook Discord.",
    "err.dcMentionId": "Το ID ρόλου ή χρήστη έχει 17–20 ψηφία. Στο Discord: Ρυθμίσεις → Για προχωρημένους → Λειτουργία προγραμματιστή, μετά δεξί κλικ → Αντιγραφή ID.",
    "err.dcThread": "Το ID του νήματος έχει 17–20 ψηφία.",
    "err.dcFailed": "Το Discord δεν δέχτηκε τη δοκιμή ({detail}).",
    "dc.f.status": "Κατάσταση",
    "dc.f.http": "Κωδικός HTTP",
    "dc.f.ms": "Απόκριση",
    "dc.f.down": "Ήταν εκτός για",
    "dc.f.advice": "Τι να κάνεις",
    "dcui.title": "Discord",
    "dcui.desc": "Χρωματιστές ειδοποιήσεις κατευθείαν σε κανάλι Discord, με ping όταν κάτι χαλάει.",
    "dcui.enabled": "Αποστολή ειδοποιήσεων στο Discord",
    "dcui.silent": "Οι αποκαταστάσεις έρχονται αθόρυβα",
    "dcui.url": "Διεύθυνση webhook του καναλιού",
    "dcui.urlPh": "https://discord.com/api/webhooks/…",
    "dcui.howTo": "Discord → ρυθμίσεις καναλιού → Ενσωματώσεις → Webhooks → Νέο webhook → Αντιγραφή URL.",
    "dcui.saved": "Αποθηκεύτηκε ({mask}). Άφησέ το κενό για να μείνει.",
    "dcui.mention": "Ping σε προβλήματα",
    "dcui.m.none": "Κανείς",
    "dcui.m.here": "@here",
    "dcui.m.everyone": "@everyone",
    "dcui.m.role": "Ένας ρόλος",
    "dcui.m.user": "Ένα άτομο",
    "dcui.mentionId": "ID ρόλου ή χρήστη",
    "dcui.mentionHint": "Μόνο τα προβλήματα κάνουν ping. Ποτέ οι αποκαταστάσεις ή οι δοκιμές.",
    "dcui.thread": "ID νήματος (προαιρετικό)",
    "dcui.threadHint": "Χρειάζεται σε κανάλια φόρουμ· αλλιώς άφησέ το κενό.",
    "dcui.dupHint": "Αυτή η διεύθυνση υπάρχει και στη λίστα webhooks. Στέλνεται μόνο μία φορά, από εδώ.",
    "dcui.onToast": "Το Discord αποθηκεύτηκε.",
    "dcui.testOk": "Η δοκιμή έφτασε στο Discord.",
    "gcui.title": "Google Chat",
    "gcui.desc": "Ειδοποιήσεις σε έναν χώρο του Google Chat. Η πτώση και η επαναφορά κάθε ιστότοπου μπαίνουν στο ίδιο νήμα.",
    "gcui.enabled": "Αποστολή ειδοποιήσεων στο Google Chat",
    "gcui.thread": "Κάθε ιστότοπος στο δικό του νήμα",
    "gcui.url": "Διεύθυνση webhook του χώρου",
    "gcui.urlPh": "https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "gcui.howTo": "Google Chat σε υπολογιστή → ο χώρος σου → το βέλος δίπλα στο όνομα → Εφαρμογές και ενοποιήσεις → Προσθήκη webhook → Αποθήκευση → Αντιγραφή συνδέσμου.",
    "gcui.workspace": "Λειτουργεί μόνο σε λογαριασμούς Google Workspace Business ή Enterprise. Σε απλό λογαριασμό Gmail το κουμπί «Προσθήκη webhook» δεν υπάρχει.",
    "gcui.saved": "Αποθηκεύτηκε ({mask}). Άφησέ το κενό για να μείνει.",
    "gcui.dupHint": "Αυτή η διεύθυνση είναι και στη λίστα webhook. Φεύγει μία φορά, από εδώ.",
    "gcui.onToast": "Το Google Chat αποθηκεύτηκε.",
    "gcui.testOk": "Η δοκιμή έφτασε στο Google Chat.",
    "err.gcUrl": "Αυτό δεν είναι webhook του Google Chat. Θα έπρεπε να μοιάζει έτσι: https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "err.gcNone": "Επικόλλησε πρώτα τη διεύθυνση webhook από το Google Chat.",
    "err.gcFailed": "Το Google Chat δεν δέχτηκε τη δοκιμή ({detail}).",
    "mon.legend": "Διάστημα ελέγχου",
    "mon.m1": "1 λεπτό",
    "mon.m5": "5 λεπτά",
    "mon.m10": "10 λεπτά",
    "mon.intervalHint": "Όσο πιο συχνά ελέγχεις, τόσο πιο γρήγορα μαθαίνεις, αλλά η Google δίνει μόνο 90 λεπτά εκτέλεσης τη μέρα. Το Website Monitor μοιράζει μόνο του αυτόν τον χρόνο για να μη σταματήσει ποτέ.",
    "mon.timeout": "Χρονικό όριο σε δευτερόλεπτα",
    "mon.timeoutHint": "Πόσο περιμένει απάντηση από τον ιστότοπο. Από 1 έως 30. Όποιος δεν απαντά εγκαίρως μετράει ως εκτός λειτουργίας.",
    "mon.retries": "Επανέλεγχοι επιβεβαίωσης",
    "mon.retriesHint": "Πόσοι επιπλέον έλεγχοι μετά το πρώτο σφάλμα πριν φύγει η ειδοποίηση. Από 0 έως 5. Μηδέν = ειδοποίηση από το πρώτο σφάλμα.",
    "mon.save": "Αποθήκευση ρυθμίσεων",
    "mon.savedToast": "Οι ρυθμίσεις ελέγχου αποθηκεύτηκαν.",
    "grp.nav": "Ενότητες ρυθμίσεων",
    "grp.sites": "Ιστότοποι",
    "grp.sitesD": "Τι παρακολουθεί το Website Monitor.",
    "grp.when": "Έλεγχος",
    "grp.whenD": "Πότε τρέχουν οι έλεγχοι.",
    "grp.alerts": "Ειδοποιήσεις",
    "grp.alertsD": "Πού μαθαίνεις για τα προβλήματα. Άνοιξε όσες θέλεις.",
    "grp.history": "Ιστορικό",
    "grp.historyD": "Κάθε περιστατικό, στο ημερολόγιό σου.",
    "grp.care": "Συντήρηση",
    "grp.careD": "Αντίγραφο ασφαλείας, επαναφορά και υποστήριξη.",
    "hero.ok": "Όλα λειτουργούν",
    "hero.bad": "Κάτι χρειάζεται την προσοχή σου",
    "hero.idle": "Ο αυτόματος έλεγχος είναι κλειστός",
    "hero.empty": "Τίποτα για παρακολούθηση ακόμη",
    "hero.emptySub": "Πρόσθεσε τον πρώτο ιστότοπο στις Ρυθμίσεις.",
    "grp.sitesT": "Τι παρακολουθείς",
    "grp.whenT": "Πότε ελέγχει",
    "grp.alertsT": "Πού πάνε οι ειδοποιήσεις",
    "grp.historyT": "Ιστορικό περιστατικών",
    "grp.careT": "Συντήρηση",
    "hero.sub": "{a} από {b} ιστότοποι online · {meta}",

    "trg.title": "Αυτόματος έλεγχος",
    "trg.desc": "Ξεκίνα ή σταμάτα τον έλεγχο και διάλεξε πόσο συχνά τρέχει, πόσο περιμένει απάντηση και πόσες φορές επιβεβαιώνει μια πτώση.",
    "trg.summary": "Διάστημα: {n} λεπ. · Χρονικό όριο: {s} δευτ. · Επανέλεγχοι πριν από ειδοποίηση: {r} · Χρήση τις τελευταίες 24 ώρες: {u} από {b} λεπ.",
    "trg.quick": "Άνοιγμα γρήγορων ρυθμίσεων σε ξεχωριστή σελίδα",
    "set.err.interval": "Διάλεξε διάστημα ελέγχου: {list} λεπτά.",
    "set.err.timeout": "Το χρονικό όριο πρέπει να είναι ακέραιος από {a} έως {b} δευτερόλεπτα.",
    "set.err.retries": "Οι επανέλεγχοι πρέπει να είναι ακέραιος από {a} έως {b}.",
    "trg.start": "Έναρξη αυτόματου ελέγχου",
    "trg.stop": "Διακοπή αυτόματου ελέγχου",
    "trg.onToast": "Ο αυτόματος έλεγχος είναι ενεργός.",
    "trg.offToast": "Ο αυτόματος έλεγχος σταμάτησε. Δεν θα λαμβάνεις πια ειδοποιήσεις.",

    "bk.title": "Αντίγραφο ασφαλείας",
    "bk.desc": "Αποθήκευσε τη λίστα ιστότοπων ως κείμενο JSON ή επανάφερέ την.",
    "bk.copy": "Αντιγραφή λίστας",
    "bk.paste": "Επικόλληση λίστας",
    "bk.apply": "Αντικατάσταση της λίστας με αυτή",
    "bk.copied": "Η λίστα αντιγράφηκε. Βάλ' τη κάπου ασφαλές ως αντίγραφο.",
    "bk.shown": "Η λίστα είναι στο πλαίσιο παρακάτω. Αντέγραψέ τη από εκεί.",
    "bk.empty": "Το πλαίσιο είναι κενό. Επικόλλησε μια λίστα που αντέγραψες νωρίτερα.",
    "bk.notArray": "πρέπει να είναι λίστα σε αγκύλες [ ... ].",
    "bk.applied": { one: "Η νέα λίστα εφαρμόστηκε: {n} ιστότοπος.", other: "Η νέα λίστα εφαρμόστηκε: {n} ιστότοποι." },
    "bk.invalid": "Αυτό το κείμενο δεν είναι έγκυρη λίστα: {msg}",

    "don.title": "Σου αρέσει το Website Monitor;",
    "don.body": "Είναι δωρεάν, χωρίς διαφημίσεις, και το φτιάχνει ένας άνθρωπος στην Τούλτσεα στον ελεύθερο χρόνο του. Αν σε γλίτωσε από μια κακή νύχτα, ένας καφές το κρατά ζωντανό.",
    "don.btn": "Δωρεά με PayPal",
    "don.note": "Ανοίγει το PayPal σε νέα καρτέλα. Κάρτα ή λογαριασμός PayPal, οποιοδήποτε ποσό.",
    "don.made": "Φτιαγμένο με φροντίδα στην Τούλτσεα, Ρουμανία",

    "fold.switch": "Σύμπτυξη των υπηρεσιών που είναι κλειστές",

    "fold.hint": "Μια κλειστή υπηρεσία δείχνει μόνο το όνομά της και ένα κουμπί που την ανοίγει. Οι ανοιχτές μένουν σε κοινή θέα.",

    "fold.open": "Άνοιγμα",

    "fold.close": "Σύμπτυξη",

    "about.title": "Για τον δημιουργό",

    "about.lead": "Ο Călin Cătălin Alexandru (z3r001) είναι αρχιτέκτονας συστημάτων και αυτοδίδακτος προγραμματιστής από την Τούλτσεα της Ρουμανίας, με πάνω από 20 χρόνια σε δίκτυα, ασφάλεια πληροφορικής και ραδιοφάσμα.",

    "about.p1": "Γράφει C, C++, Python, PHP και JavaScript σε Linux, Windows και macOS. Τον ενδιαφέρει περισσότερο ο μηχανισμός από πίσω παρά τα κουμπιά μπροστά: πώς κινούνται τα δεδομένα, πού μπορεί να σπάσει κάτι και πώς να μη σπάσει.",

    "about.p2": "Το Website Monitor ξεκίνησε από δική του ανάγκη: να μαθαίνει πρώτος όταν πέφτουν οι ιστότοποί του, χωρίς διακομιστή και χωρίς συνδρομή. Κάθε έκδοση δοκιμάστηκε σε πραγματικές πτώσεις, όχι μόνο στα χαρτιά.",

    "about.motto": "«Η τακτική χωρίς στρατηγική είναι ο θόρυβος πριν από την ήττα.» — Σουν Τζου",

    "about.more": "Διάβασε περισσότερα",

    "about.less": "Λιγότερα",

    "rst.title": "Μηδενισμός μετρητών",
    "rst.desc": "Καθαρίζει τους μετρητές σφαλμάτων, τα ημερήσια στατιστικά και τη μνήμη διακοπών. Το φύλλο μένει ανέγγιχτο.",
    "rst.btn": "Μηδενισμός μετρητών",
    "rst.confirm": "Σίγουρα; Πάτησε ξανά μέσα σε 4 δευτερόλεπτα",
    "rst.done": "Οι μετρητές μηδενίστηκαν."
  }
};

// ===== i18n/en.gs =====
// Website Monitor — English (master language: every other pack falls back to these keys)
// Author: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)
(globalThis.WM_I18N = globalThis.WM_I18N || {}).en = {
  meta: { name: "English", plural: "one_other", dec: "." },
  strings: {
    "app.title": "Website Monitor — Dashboard",
    "web.denied.title": "Access denied",
    "web.denied.body": "Access denied. This dashboard is private.",
    "menu.open": "Open dashboard",
    "menu.run": "Check all sites now",
    "menu.trigger": "Start automatic checking",

    "err.TIMEOUT.label": "Not responding in time",
    "err.TIMEOUT.plain": "The server didn't answer in time. Visitors see the page loading forever.",
    "err.TIMEOUT.advice": "Check whether the server is overloaded or stopped. If it's hosted, look at your host's status page.",
    "err.DNS_FAILED.label": "Domain can't be found",
    "err.DNS_FAILED.plain": "The site's address leads nowhere. Visitors get a “site can't be reached” page.",
    "err.DNS_FAILED.advice": "Check that the domain hasn't expired and that the DNS records at your registrar are correct.",
    "err.CERT_INVALID.label": "Invalid SSL certificate",
    "err.CERT_INVALID.plain": "The site works, but its security certificate is expired or wrong. Browsers show a red warning that scares visitors away.",
    "err.CERT_INVALID.advice": "Renew the certificate (Let's Encrypt, Cloudflare or your host) and make sure it covers this exact domain.",
    "err.CONNECTION_REFUSED.label": "Server refuses the connection",
    "err.CONNECTION_REFUSED.plain": "The server is there, but it shuts the door on everyone. Usually the web service has stopped.",
    "err.CONNECTION_REFUSED.advice": "Restart the web server (Apache/Nginx) or check the firewall.",
    "err.HTTP_ERROR.label": "Server answers with an error",
    "err.HTTP_ERROR.plain": "The server answers, but with an error code instead of the page.",
    "err.HTTP_ERROR.advice": "Look at the server or application logs (PHP, database).",
    "err.CONTENT_MISMATCH.label": "Wrong page",
    "err.CONTENT_MISMATCH.plain": "The page loads, but the content isn't right: the expected text is missing or an error message shows up.",
    "err.CONTENT_MISMATCH.advice": "Open the site in a browser. Usually the database is down or the hosting account is suspended.",
    "err.UNKNOWN.label": "Unknown error",
    "err.UNKNOWN.plain": "The site couldn't be checked, and the reason isn't clear.",
    "err.UNKNOWN.advice": "Open the site yourself and check the logs.",

    "http.none": "no response",
    "http.ok": "OK",
    "http.server": "server error",
    "http.client": "request error",
    "http.301": "moved permanently",
    "http.302": "temporary redirect",
    "http.400": "bad request",
    "http.401": "login required",
    "http.403": "access forbidden",
    "http.404": "page not found",
    "http.408": "request timed out",
    "http.429": "too many requests, the server is throttling",
    "http.500": "internal server error",
    "http.502": "bad gateway, the server behind it isn't answering",
    "http.503": "service unavailable, overloaded or under maintenance",
    "http.504": "gateway timeout",
    "http.520": "Cloudflare: unknown error from the server",
    "http.521": "Cloudflare: the server is down",
    "http.522": "Cloudflare: connection timed out",
    "http.523": "Cloudflare: server unreachable",
    "http.524": "Cloudflare: server took too long",
    "http.525": "Cloudflare: SSL handshake failed",
    "http.526": "Cloudflare: invalid certificate on the server",

    "u.second": { one: "{n} second", other: "{n} seconds" },
    "u.minute": { one: "{n} minute", other: "{n} minutes" },
    "u.hour": { one: "{n} hour", other: "{n} hours" },
    "u.day": { one: "{n} day", other: "{n} days" },
    "dur.and": "{a} and {b}",
    "dur.secDec": "{n} seconds",

    "status.up": "Working",
    "status.down": "Down",
    "status.ssl": "Up, but with an invalid certificate",
    "status.content": "Loads, but shows the wrong content",
    "head.up": "{name} is back up",
    "head.down": "{name} is down",
    "head.ssl": "{name}: SSL certificate problem",
    "head.content": "{name}: the page shows the wrong content",
    "reason.upAfter": "It was down for {d}. Visitors can use it again.",
    "reason.up": "Visitors can use it again.",
    "reason.http": "The server answers with error {code}. Visitors can't see the site.",
    "since.down": "Down since",
    "since.issue": "Problem since",
    "alert.sinceFor": "{since} {t}, that's {d} now",
    "alert.recoveredAt": "Back up at {t}",
    "alert.between": "Between {a} and {b}.",
    "alert.nowResponse": "Answering now: {code}, in {ms}",
    "alert.batch": "measured as a batch",
    "alert.whatToDo": "What you can do: {advice}",
    "alert.code": "code {code}",
    "alert.nDown": { one: "{n} site down", other: "{n} sites down" },
    "alert.nUp": { one: "{n} back up", other: "{n} back up" },
    "common.serverTime": "Server time: {t}",

    "tg.test.title": "Telegram is connected",
    "tg.test.body": "From now on you'll get an alert here when a site goes down and when it comes back.",

    "mail.label.down": "DOWN",
    "mail.label.ssl": "SSL CERTIFICATE",
    "mail.label.content": "WRONG CONTENT",
    "mail.label.up": "BACK UP",
    "mail.label.info": "INFO",
    "mail.lead.bad": { one: "Heads up: one of your sites needs attention. Here's what's going on.", other: "Heads up: {n} of your sites need attention. Here's what's going on." },
    "mail.lead.good": { one: "Good news: everything is back to normal.", other: "Good news: all {n} sites are back to normal." },
    "mail.lead.mixed": "Mixed news: {n} still need attention, {m} recovered. The worst ones are first.",
    "mail.s.downFor": "Down for",
    "mail.s.wasDown": "Was down",
    "mail.s.response": "Response",
    "mail.s.uptime": "7-day uptime",
    "mail.strip.title": "Last 30 days",
    "mail.strip.ago": "30 days ago",
    "mail.strip.today": "Today",
    "mail.strip.noData": "no data",
    "mail.details": "TECHNICAL DETAILS",
    "mail.r.address": "Address",
    "mail.r.status": "Status",
    "mail.r.http": "HTTP code",
    "mail.r.response": "Response time",
    "mail.r.downExact": "Exact outage length",
    "mail.r.unreported": "Outage not reported in time",
    "mail.r.type": "Problem type",
    "mail.r.internal": "Internal code",
    "mail.r.message": "Technical message",
    "mail.r.failures": "Failures in a row",
    "mail.r.advice": "What you can do",
    "mail.r.uptime7": "Availability, last 7 days",
    "mail.r.interval": "Checked every",
    "mail.r.ssl": "SSL certificate check",
    "mail.v.uptime7": "{pct}% ({ok} of {total} checks OK)",
    "mail.v.on": "on",
    "mail.v.off": "off",
    "mail.footer": "Sent by Website Monitor · server time {t}",
    "mail.subj.upAfter": "{name} is back up after {d}",
    "mail.att.none": "No history to attach yet.",
    "mail.att.off": "History attachments are turned off in settings.",
    "mail.att.full": "the full check history ({n} rows{zip})",
    "mail.att.zip": ", zipped because it's large",
    "mail.att.daily": "the daily availability summary ({n} site-days)",
    "mail.att.note": "Attached: {list}. Both open straight in Excel or Google Sheets.",
    "mail.att.and": " and ",
    "mail.sheet.open": "Open in Google Sheets",
    "mail.sheet.note": "Every check, live, in your Google Sheet",
    "mailui.hist": "History in the email",
    "mailui.hist.link": "Link to my Google Sheet (like the original script)",
    "mailui.hist.attach": "Attached CSV files",
    "mailui.hist.both": "Both",
    "mailui.hist.noSheet": "This script isn't inside a Google Sheet, so you'll get the files attached instead.",
    "mailui.testLinked": "Test sent to {to}, with the link to your Google Sheet.",
    "mail.att.failed": "(The history couldn't be attached this time.)",
    "mail.test.subject": "Website Monitor: test worked",
    "mail.test.title": "Alert emails are working",
    "mail.test.body": "Below is what each kind of alert looks like. They're only examples; your sites are fine.",
    "mail.test.pre": "Test worked. This is what your alerts look like.",
    "mail.test.lead": "Hi! This is a test, nothing is broken. It's here so you know what a real alert will look like.",

    "csv.h.time": "Date and time",
    "csv.h.site": "Site",
    "csv.h.status": "Status",
    "csv.h.http": "HTTP code",
    "csv.h.ms": "Response time (ms)",
    "csv.h.type": "Problem type",
    "csv.h.details": "Details",
    "csv.h.retry": "Confirmation step",
    "csv.h.alert": "Alert sent",
    "csv.d.site": "Site",
    "csv.d.day": "Day",
    "csv.d.checks": "Checks",
    "csv.d.ok": "OK",
    "csv.d.pct": "Availability %",
    "csv.up": "WORKING",
    "csv.down": "DOWN",
    "csv.yes": "YES",
    "csv.no": "NO",
    "csv.retry": "Re-check {n}",

    "cal.desc": "Incidents detected automatically by Website Monitor.",
    "cal.pending": "(created at the first incident)",
    "cal.t.down": "DOWN · {name}",
    "cal.t.up": "RESOLVED · {name} · {d}",
    "cal.t.test": "TEST · Website Monitor",
    "cal.l.site": "Site: {v}",
    "cal.l.url": "URL: {v}",
    "cal.l.start": "Incident started: {v}",
    "cal.l.back": "Back up: {v}",
    "cal.l.total": "Total length: {v}",
    "cal.l.firstOk": "First good response: {code} in {ms}",
    "cal.l.what": "What's happening: {v}",
    "cal.l.http": "HTTP code: {v}",
    "cal.l.advice": "What you can do: {v}",
    "cal.l.detail": "Detail: {v}",
    "cal.l.failures": "Failures in a row: {v}",
    "cal.l.lastCheck": "Last check: {v}",
    "cal.test.l1": "Test event created from the Website Monitor dashboard.",
    "cal.test.l2": "If you can see it, real incidents will land in exactly this calendar. Feel free to delete it.",

    "hook.test.title": "Webhook connected",
    "hook.test.body": "From now on Website Monitor will send its alerts here.",

    "err.access": "Access denied. Only the script owner can use this dashboard.",
    "err.targetsArray": "The site list must be a list.",
    "err.targetInvalid": "Invalid settings for “{name}”. Check the name and the public address (http/https).",
    "err.targetDuplicate": "There's already a site called “{name}”. Use unique names.",
    "err.targetNotFound": "Site “{name}” isn't in the list.",
    "err.tgBoth": "Both the bot token and the Chat ID are needed.",
    "err.tgToken": "The bot token doesn't look right (it should look like 123456789:ABCdef...).",
    "err.tgChat": "The Chat ID must be a number, e.g. 123456789 or -100...",
    "err.tgNotConfigured": "Save the bot token and Chat ID first.",
    "err.tgRejected": "Telegram refused the message. Make sure you sent /start to the bot and that the ID is right.",
    "err.mailInvalid": "“{addr}” doesn't look like a valid email address.",
    "err.mailMax": "Up to {n} recipients. Google limits how many emails a script can send per day.",
    "err.mailNone": "Add at least one email address.",
    "err.mailSaveFirst": "Save at least one email address first.",
    "err.mailFailed": "The email didn't go out. Check the address or Google's daily quota (see Executions in the editor).",
    "err.calCustomMissing": "The custom calendar ID is missing or malformed.",
    "err.calNotFound": "Calendar “{id}” doesn't exist or you don't have access to it.",
    "err.calIdInvalid": "Invalid calendar ID. You'll find it in Google Calendar → Calendar settings → Integrate calendar.",
    "err.calNotEnabled": "Turn on and save the Calendar log first.",
    "err.busy": "Another check is running right now. Try again in a few seconds.",
    "err.hookUrl": "A webhook address must start with https:// and point to a public server.",
    "err.hookNtfy": "For ntfy, use the full topic address, e.g. https://ntfy.sh/my-alerts.",
    "err.hookMax": "Up to {n} webhooks.",
    "err.hookNone": "Add at least one webhook address first.",
    "err.hookSecret": "The signing secret must be at least 16 characters, or empty.",
    "err.hookFailed": "No webhook accepted the test ({detail}). Check the address.",

    "ui.loading": "Loading...",
    "ui.updatedAt": "Updated at {t}",
    "ui.navAria": "Main sections",
    "ui.tab.dashboard": "Dashboard",
    "ui.tab.settings": "Settings",
    "ui.auto.title": "The dashboard refreshes itself every minute",
    "ui.auto.off": "Auto: off",
    "ui.auto.on": "Auto: every minute",
    "ui.auto.toast": "The dashboard now refreshes itself every minute.",
    "ui.theme.aria": "Switch between dark and light theme",
    "ui.theme.dark": "Theme: dark",
    "ui.theme.light": "Theme: light",
    "ui.lang.aria": "Language",
    "ui.lang.toast": "Language changed.",
    "ui.refresh": "Refresh",
    "ui.runNow": "Check now",
    "ui.busy.loading": "Loading...",
    "ui.busy.checking": "Checking...",
    "ui.busy.saving": "Saving...",
    "ui.busy.sending": "Sending...",
    "ui.busy.creating": "Creating...",
    "ui.busy.applying": "Applying...",
    "ui.busy.resetting": "Resetting...",
    "ui.busy.verifying": "Checking access...",
    "ui.toast.allChecked": "All sites checked.",
    "ui.toast.loadFail": "Couldn't load the data: {msg}",
    "ui.common.save": "Save",
    "ui.common.sendTest": "Send a test",
    "ui.common.off": "Off",
    "ui.common.active": "Active",
    "ui.common.error": "Error",

    "kpi.uptime.label": "Availability · 7 days",
    "kpi.uptime.meta0": "All active sites",
    "kpi.uptime.checks": { one: "{n} check in the last 7 days", other: "{n} checks in the last 7 days" },
    "kpi.uptime.none": "Shows up after the first checks",
    "kpi.online.label": "Sites working",
    "kpi.online.problems": { one: "{n} site has problems", other: "{n} sites have problems" },
    "kpi.online.allPaused": "all working · {n} paused",
    "kpi.online.all": "all working",
    "kpi.lat.label": "Average response time",
    "kpi.lat.meta0": "How long a visitor waits for the first byte",
    "kpi.lat.range": "fastest {a} ms · slowest {b} ms",
    "kpi.lat.none": "Press “Check now” to measure",
    "kpi.eng.label": "Automatic checking",
    "kpi.eng.on": "On",
    "kpi.eng.off": "Off",
    "kpi.eng.channels": "Alerts via {list}",
    "kpi.eng.none": "No alerts set up: you won't know when a site goes down!",
    "ch.telegram": "Telegram",
    "ch.email": "email",
    "ch.webhook": "webhooks",
    "ch.calendar": "Calendar",

    "chart.title": "Response time, check by check",
    "chart.desc": "Hover or tap the chart. Red dot = down, yellow dot = slow (over 1.5 seconds).",
    "chart.filterAria": "Filter the chart by site",
    "chart.aria": "Response time chart",
    "chart.all": "All sites",
    "chart.empty": "Press “Check now” to see the first points.",
    "chart.summary": "What the chart shows, point by point: {list}.",
    "chart.up": "up",
    "chart.down": "down",
    "chart.code": "code {code} · {ms} ms",

    "sites.title": "Your sites",
    "sites.desc": "How each site is doing right now and how it ran over the last 7 days.",
    "sites.add": "+ Add site",
    "sites.empty": "No sites yet. Press “+ Add site” to add the first one.",
    "badge.paused": "Paused",
    "badge.down": "Down",
    "badge.ssl": "SSL problem",
    "badge.content": "Wrong content",
    "badge.up": "Working",
    "badge.unchecked": "Not checked",
    "m.code": "Code",
    "m.response": "Response",
    "m.days7": "7 days",
    "m.every": "Every",
    "m.everyVal": "{n} min",
    "card.reason": "{label} · since {t}",
    "tag.sslOn": "SSL checked",
    "tag.sslOff": "SSL ignored",
    "tag.redirOn": "Follows redirects",
    "tag.redirOff": "No redirects",
    "tag.content": "Checks content",
    "tag.calendar": "Incident in Calendar",
    "tag.failsRow": { one: "{n} failure in a row", other: "{n} failures in a row" },
    "tag.failOf": "Failure {n} of {m} before alerting",
    "card.last": "Last check: {t}",
    "card.never": "Not checked yet",
    "card.check": "Check",
    "card.edit": "Edit",
    "card.checkedToast": "Checked “{name}”.",

    "log.title": "Latest checks",
    "log.desc": "The latest 30 rows from the spreadsheet, newest first.",
    "log.h.when": "When",
    "log.h.site": "Site",
    "log.h.status": "Status",
    "log.h.code": "Code",
    "log.h.resp": "Response",
    "log.h.what": "What happened",
    "log.h.alert": "Alert",
    "log.empty": "No rows yet. The log is only written if the script is bound to a Google Sheet.",
    "log.ok": "All good",
    "log.sent": "Sent",

    "cfg.sites.title": "Sites",
    "cfg.sites.desc": "Pause, edit or delete any site.",
    "cfg.sites.new": "+ New site",
    "cfg.sites.empty": "The list is empty. Use the form below to add a site.",
    "cfg.sub": "{url} · every {n} min · SSL {ssl}",
    "cfg.ssl.on": "checked",
    "cfg.ssl.off": "ignored",
    "cfg.pause": "Pause",
    "cfg.resume": "Resume",
    "cfg.delete": "Delete",
    "cfg.confirmDelete": "Sure? Press again",

    "ed.addTitle": "Add a site",
    "ed.editTitle": "Edit: {name}",
    "ed.desc": "Saved to the script the moment you press the button below.",
    "ed.cancel": "Cancel",
    "ed.name": "Short name *",
    "ed.namePh": "e.g. my_site",
    "ed.nameHint": "Letters, digits, _ or - only. This is how it shows up in alerts.",
    "ed.url": "Site address *",
    "ed.urlHint": "With http:// or https:// in front.",
    "ed.codes": "Response codes that mean “working”",
    "ed.codesHint": "Comma-separated. Usually just 200.",
    "ed.interval": "Check every (minutes)",
    "ed.intervalHint": "Default 10. Can't be more often than the automatic checking above. Maximum 1440 (a day).",
    "ed.expect": "Text that must be on the page (optional)",
    "ed.expectPh": "E.g. the site name in the footer",
    "ed.expectHint": "If the page loads but this text is missing, the site counts as down.",
    "ed.forbid": "Text that means the page is broken (optional)",
    "ed.forbidHint": "Comma-separated. Catches pages with a dead database or a suspended account that would otherwise look fine.",
    "ed.enabled": "Check this site",
    "ed.ssl": "Also check the SSL certificate (recommended)",
    "ed.redir": "Follow redirects (301 / 302)",
    "ed.add": "Add site",
    "ed.save": "Save changes",
    "ed.invalid": "Enter a name and an address that starts with http:// or https://",
    "ed.savedToast": "Saved “{name}”.",
    "ed.addedToast": "Added “{name}”. Press “Check now” to test it.",
    "ed.resumedToast": "“{name}” is being checked again.",
    "ed.pausedToast": "“{name}” is paused.",
    "ed.deletedToast": "Deleted “{name}”.",

    "tg.title": "Telegram alerts",
    "tg.desc": "The token stays hidden in the script settings. It's not in the code and never reaches the browser.",
    "tg.badge.off": "Not set",
    "tg.token": "Bot token (from @BotFather)",
    "tg.show": "Show",
    "tg.hide": "Hide",
    "tg.showAria": "Show or hide the token",
    "tg.tokenHint": "Paste the full token you got from @BotFather.",
    "tg.tokenSaved": "The token is saved ({mask}). Leave this empty to keep it.",
    "tg.chat": "Chat ID (yours or a group's)",
    "tg.chatPh": "e.g. 123456789 or -1001234567890",
    "tg.chatHint": "Send /start to the bot before the first test, or Telegram will refuse the message.",
    "tg.noChat": "The Chat ID is missing.",
    "tg.savedToast": "Telegram saved. Press “Send a test” to check it.",
    "tg.testOk": "The test message reached Telegram.",

    "mailui.title": "Email alerts",
    "mailui.desc": "A short summary of what happened at the top, the technical details below. The full history comes as a link to your sheet or as an attachment.",
    "mailui.legendAria": "What the email colours mean",
    "mailui.leg.down": "Down",
    "mailui.leg.ssl": "SSL certificate",
    "mailui.leg.content": "Wrong content",
    "mailui.leg.up": "Back up",
    "mailui.enabled": "Also send alerts by email",
    "mailui.to": "To",
    "mailui.toPh": "you@example.com",
    "mailui.toHint": "Several addresses separated by commas, up to 10. Empty = your Google account address.",
    "mailui.noAddr": "No address",
    "mailui.onToast": "Email alerts are on.",
    "mailui.offToast": "Email alerts are off.",
    "mailui.saveFirst": "Save your changes first, then send the test.",
    "mailui.testOk": "Test sent to {to}.",
    "mailui.testOkAtt": { one: "Test sent to {to}, with {n} file attached.", other: "Test sent to {to}, with {n} files attached." },

    "calui.title": "Incidents in Google Calendar",
    "calui.desc": "Every confirmed outage becomes a red block that grows while the site is down and turns green when it's back.",
    "calui.enabled": "Put incidents in Google Calendar",
    "calui.which": "Which calendar",
    "calui.optDedicated": "Dedicated “Website Monitor — Incidents” calendar (recommended)",
    "calui.optDefault": "My main calendar",
    "calui.optCustom": "Another calendar (by ID)",
    "calui.hint": "The dedicated calendar is created automatically; you can hide it or give it its own colour.",
    "calui.writesTo": "Writes to: {name}",
    "calui.id": "Calendar ID",
    "calui.idHint": "Google Calendar → Calendar settings → Integrate calendar → Calendar ID.",
    "calui.test": "Create a test event",
    "calui.open": { one: "{n} open incident", other: "{n} open incidents" },
    "calui.needId": "Enter the calendar ID or pick another option.",
    "calui.onToast": "Done, incidents now go to Calendar.",
    "calui.offToast": "Calendar is off.",
    "calui.testOk": "Added a test event to “{name}” at {t}.",

    "hookui.title": "Webhooks: IFTTT, Make, Zapier, Home Assistant…",
    "hookui.desc": "Sends every alert to an automation service. From there you can reach phones, smart speakers, lights, Slack and thousands of apps.",
    "hookui.uses": "What you can connect it to: IFTTT (calls your phone or sends a text), Make and Zapier (add a row to a sheet, send an email or a message in thousands of apps), n8n (automations on your own server), Home Assistant (turn a light red or speak on a smart speaker), Slack, Google Chat and Discord (a message in your team's channel), ntfy (a phone notification, no account needed). Pick the service, paste the address it gives you and press “Send a test”.",
    "hookui.enabled": "Send alerts to webhooks",
    "hookui.preset": "Format",
    "hookui.url": "Address",
    "hookui.urlPh": "https://…",
    "hookui.saved": "Saved ({mask}). Leave empty to keep it.",
    "hookui.add": "+ Add webhook",
    "hookui.remove": "Remove",
    "hookui.hint": "Webhook addresses contain secret keys, so they stay hidden in the script settings. Up to 10.",
    "hookui.secret": "Signing secret (optional)",
    "hookui.secretPh": "at least 16 characters",
    "hookui.secretSaved": "A secret is saved. Leave empty to keep it, type “-” to remove it.",
    "hookui.secretHint": "If set, every request carries an X-WM-Signature header (HMAC-SHA256) so the receiver can verify it came from you.",
    "hookui.p.generic": "JSON — Make, Zapier, n8n, Home Assistant",
    "hookui.p.ifttt": "IFTTT (Webhooks)",
    "hookui.p.discord": "Discord",
    "hookui.p.slack": "Slack / Mattermost",
    "hookui.p.gchat": "Google Chat",
    "hookui.p.ntfy": "ntfy — push to your phone",
    "hookui.onToast": "Webhooks saved.",
    "hookui.testOk": { one: "The test reached {k} of {n} webhook.", other: "The test reached {k} of {n} webhooks." },
    "hookui.none": "No webhooks yet.",

    "ch.customhook": "custom webhook",
    "err.cwMethod": "Choose POST, PUT or GET.",
    "err.cwUrl": "The custom webhook address must start with https://, point to a public server, and may use fields only after the domain.",
    "err.cwTooLong": "The template is too long (maximum {n} characters).",
    "err.cwField": "Unknown field: {name}. Use only the fields listed under the template.",
    "err.cwJson": "The template starts like JSON but isn't valid JSON. Check commas, quotes and braces.",
    "err.cwHeader": "The extra header has an invalid name or value (letters, digits and dashes only; no line breaks).",
    "err.cwNone": "Paste a webhook address first.",
    "err.cwFailed": "Your webhook did not accept the test ({detail}). Check the address and method.",
    "cwui.title": "Custom webhooks",
    "cwui.desc": "Paste any address and Website Monitor will call it on every alert: your own API, Node-RED, a PHP script, anything that speaks HTTPS.",
    "cwui.enabled": "Use custom webhook",
    "cwui.url": "Webhook address",
    "cwui.urlPh": "https://your-server.example/hook",
    "cwui.saved": "Saved ({mask}). Leave empty to keep it.",
    "cwui.method": "Method",
    "cwui.template": "Request body (optional)",
    "cwui.templatePh": "Empty = standard JSON with all alerts.",
    "cwui.templateHint": "Starts with { or [ → sent as JSON, values escaped automatically. Anything else → plain text. One request per site.",
    "cwui.fields": "Fields — tap to insert",
    "cwui.getHint": "GET has no body. Put the fields in the address, e.g. ?site={{site}}&status={{status}}.",
    "cwui.header": "Extra header (optional)",
    "cwui.headerName": "Header name, e.g. Authorization",
    "cwui.headerValue": "Header value, e.g. Bearer …",
    "cwui.headerSaved": "A value is saved. Leave empty to keep it, type “-” to remove it.",
    "cwui.headerHint": "Use it for a token your server expects. The value stays hidden in the script settings.",
    "cwui.signHint": "Signed with the same secret as the webhooks above (X-WM-Signature), if you set one.",
    "cwui.onToast": "Custom webhook saved.",
    "cwui.testOk": "The test reached your webhook ({method}).",
    "cwui.advanced": "Advanced",
    "err.cwMax": "You can have at most {n} custom webhooks.",
    "err.cwGone": "That webhook no longer exists. Refresh the page.",
    "err.cwTooBig": "This webhook is too big to save (Google keeps at most 9 KB per setting). Shorten the body.",
    "err.hookTooBig": "The webhook list is too big to save (Google keeps at most 9 KB per setting). Remove a few or use shorter addresses.",
    "cwui.add": "+ Add another webhook",
    "cwui.label": "Name (optional)",
    "cwui.labelPh": "e.g. Node-RED, my API",
    "cwui.delete": "Delete",
    "cwui.deleted": "Webhook deleted.",
    "cwui.unnamed": "Webhook {n}",
    "cwui.empty": "No custom webhook yet. Add one and paste its address.",
    "cwui.unsaved": "New, not saved yet",
    "cwui.count": "{k} of {n}",
    "cwui.clearHint": "Type “-” to remove the saved address.",
    "cwui.retype": "The saved address is hidden. Paste the full address again, then add fields to it.",
    "ch.discord": "Discord",
    "err.dcUrl": "That isn't a Discord channel webhook. It should look like https://discord.com/api/webhooks/123…/abc…",
    "err.dcNone": "Paste the Discord webhook address first.",
    "err.dcMentionId": "The role or user ID must be 17–20 digits. In Discord: Settings → Advanced → Developer Mode, then right-click → Copy ID.",
    "err.dcThread": "The thread ID must be 17–20 digits.",
    "err.dcFailed": "Discord did not accept the test ({detail}).",
    "dc.f.status": "Status",
    "dc.f.http": "HTTP code",
    "dc.f.ms": "Response",
    "dc.f.down": "Was down for",
    "dc.f.advice": "What to do",
    "dcui.title": "Discord",
    "dcui.desc": "Colored alerts straight into a Discord channel, with a ping when something breaks.",
    "dcui.enabled": "Send alerts to Discord",
    "dcui.silent": "Recoveries arrive silently",
    "dcui.url": "Channel webhook address",
    "dcui.urlPh": "https://discord.com/api/webhooks/…",
    "dcui.howTo": "Discord → channel settings → Integrations → Webhooks → New webhook → Copy URL.",
    "dcui.saved": "Saved ({mask}). Leave empty to keep it.",
    "dcui.mention": "Ping on problems",
    "dcui.m.none": "Nobody",
    "dcui.m.here": "@here",
    "dcui.m.everyone": "@everyone",
    "dcui.m.role": "A role",
    "dcui.m.user": "A person",
    "dcui.mentionId": "Role or user ID",
    "dcui.mentionHint": "Only problems ping. Recoveries and tests never do.",
    "dcui.thread": "Thread ID (optional)",
    "dcui.threadHint": "Needed for forum channels; otherwise leave empty.",
    "dcui.dupHint": "This address is also in the webhook list. It is sent only once, from here.",
    "dcui.onToast": "Discord saved.",
    "dcui.testOk": "The test reached Discord.",
    "gcui.title": "Google Chat",
    "gcui.desc": "Alerts in a Google Chat space. Each site's outage and recovery land in the same thread.",
    "gcui.enabled": "Send alerts to Google Chat",
    "gcui.thread": "Each site in its own thread",
    "gcui.url": "Space webhook address",
    "gcui.urlPh": "https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "gcui.howTo": "Google Chat on a computer → your space → the arrow next to its name → Apps & integrations → Add webhooks → Save → Copy link.",
    "gcui.workspace": "Works only on Google Workspace Business or Enterprise accounts. On a regular Gmail account the “Add webhooks” button isn't there.",
    "gcui.saved": "Saved ({mask}). Leave empty to keep it.",
    "gcui.dupHint": "This address is also in the webhook list. It goes out once, from here.",
    "gcui.onToast": "Google Chat saved.",
    "gcui.testOk": "The test reached Google Chat.",
    "err.gcUrl": "That isn't a Google Chat webhook. It should look like this: https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "err.gcNone": "Paste the Google Chat webhook address first.",
    "err.gcFailed": "Google Chat didn't accept the test ({detail}).",
    "mon.legend": "Check interval",
    "mon.m1": "1 minute",
    "mon.m5": "5 minutes",
    "mon.m10": "10 minutes",
    "mon.intervalHint": "The more often you check, the sooner you know, but Google gives only 90 minutes of run time a day. Website Monitor splits that time itself so it never stops.",
    "mon.timeout": "Fetch timeout in seconds",
    "mon.timeoutHint": "How long to wait for the site to answer. Between 1 and 30. A site that doesn't answer in time counts as down.",
    "mon.retries": "Confirmation re-checks",
    "mon.retriesHint": "How many more checks after the first failure before the alert goes out. Between 0 and 5. Zero means alert on the first failure.",
    "mon.save": "Save settings",
    "mon.savedToast": "Check settings saved.",
    "grp.nav": "Settings sections",
    "grp.sites": "Sites",
    "grp.sitesD": "What Website Monitor watches.",
    "grp.when": "Checking",
    "grp.whenD": "When the checks run.",
    "grp.alerts": "Alerts",
    "grp.alertsD": "Where you hear about problems. Turn on as many as you like.",
    "grp.history": "History",
    "grp.historyD": "Every incident, kept in your calendar.",
    "grp.care": "Maintenance",
    "grp.careD": "Backup, reset and support.",
    "hero.ok": "Everything is working",
    "hero.bad": "Something needs your attention",
    "hero.idle": "Automatic checking is off",
    "hero.empty": "Nothing to watch yet",
    "hero.emptySub": "Add your first site in Settings.",
    "grp.sitesT": "What you're watching",
    "grp.whenT": "When it checks",
    "grp.alertsT": "Where alerts go",
    "grp.historyT": "Incident history",
    "grp.careT": "Maintenance",
    "hero.sub": "{a} of {b} sites online · {meta}",

    "trg.title": "Automatic checking",
    "trg.desc": "Start or stop checking, and choose how often it runs, how long it waits for an answer and how many times it confirms an outage.",
    "trg.summary": "Interval: {n} min · Timeout: {s} s · Re-checks before an alert: {r} · Used in the last 24 h: {u} of {b} min",
    "trg.quick": "Open quick settings on a separate page",
    "set.err.interval": "Choose a check interval: {list} minutes.",
    "set.err.timeout": "The timeout must be a whole number between {a} and {b} seconds.",
    "set.err.retries": "Re-checks must be a whole number between {a} and {b}.",
    "trg.start": "Start automatic checking",
    "trg.stop": "Stop automatic checking",
    "trg.onToast": "Automatic checking is on.",
    "trg.offToast": "Automatic checking is off. You won't get alerts anymore.",

    "bk.title": "Backup",
    "bk.desc": "Save the site list as JSON text, or put it back.",
    "bk.copy": "Copy list",
    "bk.paste": "Paste a list",
    "bk.apply": "Replace the list with this",
    "bk.copied": "List copied. Paste it somewhere safe as a backup.",
    "bk.shown": "The list is in the box below. Copy it from there.",
    "bk.empty": "The box is empty. Paste a list you copied earlier.",
    "bk.notArray": "it has to be a list in square brackets [ ... ].",
    "bk.applied": { one: "New list in place: {n} site.", other: "New list in place: {n} sites." },
    "bk.invalid": "That text isn't a valid list: {msg}",

    "don.title": "Like Website Monitor?",
    "don.body": "It's free, ad-free, and built by one person in Tulcea in his spare time. If it saved you a bad night, a coffee keeps it alive and growing.",
    "don.btn": "Donate with PayPal",
    "don.note": "Opens PayPal in a new tab. Card or PayPal account, any amount.",
    "don.made": "Made with care in Tulcea, Romania",

    "fold.switch": "Fold away services that are off",

    "fold.hint": "A service that is off shows only its name and a button that opens it. The ones that are on stay in view.",

    "fold.open": "Open",

    "fold.close": "Fold",

    "about.title": "About the author",

    "about.lead": "Călin Cătălin Alexandru (z3r001) is a systems architect and self-taught programmer from Tulcea, Romania, with more than 20 years in networking, IT security and the radio spectrum.",

    "about.p1": "He writes C, C++, Python, PHP and JavaScript on Linux, Windows and macOS. He cares more about the machinery behind than the buttons in front: how data moves, where something can break and how to keep it from breaking.",

    "about.p2": "Website Monitor grew out of his own need: to be the first to know when his sites go down, with no server and no subscription. Every version has been tried on real outages, not just on paper.",

    "about.motto": "“Tactics without strategy is the noise before defeat.” — Sun Tzu",

    "about.more": "Read more",

    "about.less": "Show less",

    "rst.title": "Reset counters",
    "rst.desc": "Clears the error counters, the daily stats and the incident memory. The spreadsheet stays untouched.",
    "rst.btn": "Reset counters",
    "rst.confirm": "Sure? Press again within 4 seconds",
    "rst.done": "Counters cleared."
  }
};

// ===== i18n/es.gs =====
// Website Monitor — Español
// Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)
(globalThis.WM_I18N = globalThis.WM_I18N || {}).es = {
  meta: { name: "Español", plural: "one_other", dec: "," },
  strings: {
    "app.title": "Website Monitor — Panel",
    "web.denied.title": "Acceso denegado",
    "web.denied.body": "Acceso denegado. Este panel es privado.",
    "menu.open": "Abrir el panel",
    "menu.run": "Comprobar todos los sitios ahora",
    "menu.trigger": "Iniciar la comprobación automática",

    "err.TIMEOUT.label": "No responde a tiempo",
    "err.TIMEOUT.plain": "El servidor no respondió a tiempo. Los visitantes ven una página que carga sin parar.",
    "err.TIMEOUT.advice": "Comprueba si el servidor está saturado o detenido. Si está en un hosting, mira su página de estado.",
    "err.DNS_FAILED.label": "No se encuentra el dominio",
    "err.DNS_FAILED.plain": "La dirección del sitio no lleva a ninguna parte. Los visitantes ven «no se puede acceder al sitio».",
    "err.DNS_FAILED.advice": "Comprueba que el dominio no haya caducado y que los registros DNS en tu registrador sean correctos.",
    "err.CERT_INVALID.label": "Certificado SSL no válido",
    "err.CERT_INVALID.plain": "El sitio funciona, pero su certificado de seguridad está caducado o es incorrecto. Los navegadores muestran un aviso rojo que espanta a los visitantes.",
    "err.CERT_INVALID.advice": "Renueva el certificado (Let's Encrypt, Cloudflare o tu hosting) y asegúrate de que cubra exactamente este dominio.",
    "err.CONNECTION_REFUSED.label": "El servidor rechaza la conexión",
    "err.CONNECTION_REFUSED.plain": "El servidor está ahí, pero le cierra la puerta a todo el mundo. Normalmente el servicio web está parado.",
    "err.CONNECTION_REFUSED.advice": "Reinicia el servidor web (Apache/Nginx) o revisa el cortafuegos.",
    "err.HTTP_ERROR.label": "El servidor responde con un error",
    "err.HTTP_ERROR.plain": "El servidor responde, pero con un código de error en lugar de la página.",
    "err.HTTP_ERROR.advice": "Revisa los registros del servidor o de la aplicación (PHP, base de datos).",
    "err.CONTENT_MISMATCH.label": "Página incorrecta",
    "err.CONTENT_MISMATCH.plain": "La página carga, pero el contenido no es el correcto: falta el texto esperado o aparece un mensaje de error.",
    "err.CONTENT_MISMATCH.advice": "Abre el sitio en un navegador. Casi siempre es la base de datos caída o la cuenta de hosting suspendida.",
    "err.UNKNOWN.label": "Error desconocido",
    "err.UNKNOWN.plain": "No se pudo comprobar el sitio y el motivo no está claro.",
    "err.UNKNOWN.advice": "Abre el sitio tú mismo y revisa los registros.",

    "http.none": "sin respuesta",
    "http.ok": "OK",
    "http.server": "error del servidor",
    "http.client": "error de la solicitud",
    "http.301": "movido de forma permanente",
    "http.302": "redirección temporal",
    "http.400": "solicitud incorrecta",
    "http.401": "requiere iniciar sesión",
    "http.403": "acceso prohibido",
    "http.404": "página no encontrada",
    "http.408": "tiempo de solicitud agotado",
    "http.429": "demasiadas solicitudes, el servidor limita",
    "http.500": "error interno del servidor",
    "http.502": "puerta de enlace incorrecta, el servidor de detrás no responde",
    "http.503": "servicio no disponible, saturado o en mantenimiento",
    "http.504": "tiempo de espera de la puerta de enlace agotado",
    "http.520": "Cloudflare: error desconocido del servidor",
    "http.521": "Cloudflare: el servidor está caído",
    "http.522": "Cloudflare: tiempo de conexión agotado",
    "http.523": "Cloudflare: servidor inalcanzable",
    "http.524": "Cloudflare: el servidor tardó demasiado",
    "http.525": "Cloudflare: falló el saludo SSL",
    "http.526": "Cloudflare: certificado no válido en el servidor",

    "u.second": { one: "{n} segundo", other: "{n} segundos" },
    "u.minute": { one: "{n} minuto", other: "{n} minutos" },
    "u.hour": { one: "{n} hora", other: "{n} horas" },
    "u.day": { one: "{n} día", other: "{n} días" },
    "dur.and": "{a} y {b}",
    "dur.secDec": "{n} segundos",

    "status.up": "Funciona",
    "status.down": "Caído",
    "status.ssl": "Funciona, pero con un certificado no válido",
    "status.content": "Carga, pero muestra contenido incorrecto",
    "head.up": "{name} vuelve a funcionar",
    "head.down": "{name} está caído",
    "head.ssl": "{name}: problema con el certificado SSL",
    "head.content": "{name}: la página muestra contenido incorrecto",
    "reason.upAfter": "Estuvo caído {d}. Los visitantes ya pueden usarlo.",
    "reason.up": "Los visitantes ya pueden usarlo.",
    "reason.http": "El servidor responde con el error {code}. Los visitantes no ven el sitio.",
    "since.down": "Caído desde las",
    "since.issue": "Problema desde las",
    "alert.sinceFor": "{since} {t}, o sea, desde hace {d}",
    "alert.recoveredAt": "De vuelta a las {t}",
    "alert.between": "Entre {a} y {b}.",
    "alert.nowResponse": "Responde ahora: {code}, en {ms}",
    "alert.batch": "medido en lote",
    "alert.whatToDo": "Qué puedes hacer: {advice}",
    "alert.code": "código {code}",
    "alert.nDown": { one: "{n} sitio caído", other: "{n} sitios caídos" },
    "alert.nUp": { one: "{n} recuperado", other: "{n} recuperados" },
    "common.serverTime": "Hora del servidor: {t}",

    "tg.test.title": "Telegram está conectado",
    "tg.test.body": "A partir de ahora recibirás aquí un aviso cuando un sitio caiga y cuando vuelva.",

    "mail.label.down": "CAÍDO",
    "mail.label.ssl": "CERTIFICADO SSL",
    "mail.label.content": "CONTENIDO INCORRECTO",
    "mail.label.up": "RECUPERADO",
    "mail.label.info": "INFO",
    "mail.lead.bad": { one: "Ojo: uno de tus sitios necesita atención. Esto es lo que pasa.", other: "Ojo: {n} de tus sitios necesitan atención. Esto es lo que pasa." },
    "mail.lead.good": { one: "Buenas noticias: todo ha vuelto a la normalidad.", other: "Buenas noticias: los {n} sitios han vuelto a la normalidad." },
    "mail.lead.mixed": "Noticias mezcladas: {n} siguen con problemas, {m} se han recuperado. Los más graves van primero.",
    "mail.s.downFor": "Caído desde hace",
    "mail.s.wasDown": "Estuvo caído",
    "mail.s.response": "Respuesta",
    "mail.s.uptime": "Disponibilidad 7 días",
    "mail.strip.title": "Últimos 30 días",
    "mail.strip.ago": "hace 30 días",
    "mail.strip.today": "Hoy",
    "mail.strip.noData": "sin datos",
    "mail.details": "DETALLES TÉCNICOS",
    "mail.r.address": "Dirección",
    "mail.r.status": "Estado",
    "mail.r.http": "Código HTTP",
    "mail.r.response": "Tiempo de respuesta",
    "mail.r.downExact": "Duración exacta de la caída",
    "mail.r.unreported": "Caída no avisada a tiempo",
    "mail.r.type": "Tipo de problema",
    "mail.r.internal": "Código interno",
    "mail.r.message": "Mensaje técnico",
    "mail.r.failures": "Fallos seguidos",
    "mail.r.advice": "Qué puedes hacer",
    "mail.r.uptime7": "Disponibilidad, últimos 7 días",
    "mail.r.interval": "Comprobado cada",
    "mail.r.ssl": "Comprobación del certificado SSL",
    "mail.v.uptime7": "{pct} % ({ok} de {total} comprobaciones correctas)",
    "mail.v.on": "activada",
    "mail.v.off": "desactivada",
    "mail.footer": "Enviado por Website Monitor · hora del servidor {t}",
    "mail.subj.upAfter": "{name} vuelve a funcionar tras {d}",
    "mail.att.none": "Todavía no hay historial que adjuntar.",
    "mail.att.off": "Los adjuntos del historial están desactivados en la configuración.",
    "mail.att.full": "el historial completo de comprobaciones ({n} filas{zip})",
    "mail.att.zip": ", comprimido en ZIP porque es grande",
    "mail.att.daily": "el resumen diario de disponibilidad ({n} días-sitio)",
    "mail.att.note": "Adjunto: {list}. Ambos se abren directamente en Excel o Google Sheets.",
    "mail.att.and": " y ",
    "mail.sheet.open": "Abrir en Google Sheets",
    "mail.sheet.note": "Cada comprobación, al día, en tu Google Sheet",
    "mail.att.failed": "(Esta vez no se pudo adjuntar el historial.)",
    "mail.test.subject": "Website Monitor: la prueba ha funcionado",
    "mail.test.title": "Los correos de aviso funcionan",
    "mail.test.body": "Abajo ves cómo es cada tipo de aviso. Son solo ejemplos: tus sitios están bien.",
    "mail.test.pre": "La prueba ha funcionado. Así son tus avisos.",
    "mail.test.lead": "¡Hola! Es solo una prueba, no se ha roto nada. Te llega para que sepas cómo será un aviso de verdad.",

    "csv.h.time": "Fecha y hora",
    "csv.h.site": "Sitio",
    "csv.h.status": "Estado",
    "csv.h.http": "Código HTTP",
    "csv.h.ms": "Tiempo de respuesta (ms)",
    "csv.h.type": "Tipo de problema",
    "csv.h.details": "Detalles",
    "csv.h.retry": "Paso de confirmación",
    "csv.h.alert": "Aviso enviado",
    "csv.d.site": "Sitio",
    "csv.d.day": "Día",
    "csv.d.checks": "Comprobaciones",
    "csv.d.ok": "Correctas",
    "csv.d.pct": "Disponibilidad %",
    "csv.up": "FUNCIONA",
    "csv.down": "CAÍDO",
    "csv.yes": "SÍ",
    "csv.no": "NO",
    "csv.retry": "Recomprobación {n}",

    "cal.desc": "Incidencias detectadas automáticamente por Website Monitor.",
    "cal.pending": "(se crea con la primera incidencia)",
    "cal.t.down": "CAÍDO · {name}",
    "cal.t.up": "RESUELTO · {name} · {d}",
    "cal.t.test": "PRUEBA · Website Monitor",
    "cal.l.site": "Sitio: {v}",
    "cal.l.url": "URL: {v}",
    "cal.l.start": "Inicio de la incidencia: {v}",
    "cal.l.back": "De vuelta: {v}",
    "cal.l.total": "Duración total: {v}",
    "cal.l.firstOk": "Primera respuesta correcta: {code} en {ms}",
    "cal.l.what": "Qué pasa: {v}",
    "cal.l.http": "Código HTTP: {v}",
    "cal.l.advice": "Qué puedes hacer: {v}",
    "cal.l.detail": "Detalle: {v}",
    "cal.l.failures": "Fallos seguidos: {v}",
    "cal.l.lastCheck": "Última comprobación: {v}",
    "cal.test.l1": "Evento de prueba creado desde el panel de Website Monitor.",
    "cal.test.l2": "Si lo ves, las incidencias reales llegarán justo a este calendario. Puedes borrarlo sin problema.",

    "hook.test.title": "Webhook conectado",
    "hook.test.body": "A partir de ahora Website Monitor también enviará sus avisos aquí.",

    "err.access": "Acceso denegado. Solo el propietario del script puede usar este panel.",
    "err.targetsArray": "La lista de sitios tiene que ser una lista.",
    "err.targetInvalid": "Configuración no válida para «{name}». Revisa el nombre y la dirección pública (http/https).",
    "err.targetDuplicate": "Ya existe un sitio llamado «{name}». Usa nombres únicos.",
    "err.targetNotFound": "El sitio «{name}» no está en la lista.",
    "err.tgBoth": "Hacen falta el token del bot y el Chat ID.",
    "err.tgToken": "El token del bot no parece correcto (tiene la forma 123456789:ABCdef...).",
    "err.tgChat": "El Chat ID tiene que ser un número, p. ej. 123456789 o -100...",
    "err.tgNotConfigured": "Guarda primero el token del bot y el Chat ID.",
    "err.tgRejected": "Telegram rechazó el mensaje. Comprueba que le enviaste /start al bot y que el ID es correcto.",
    "err.mailInvalid": "«{addr}» no parece una dirección de correo válida.",
    "err.mailMax": "Como máximo {n} destinatarios. Google limita cuántos correos puede enviar un script al día.",
    "err.mailNone": "Añade al menos una dirección de correo.",
    "err.mailSaveFirst": "Guarda primero al menos una dirección de correo.",
    "err.mailFailed": "El correo no salió. Revisa la dirección o la cuota diaria de Google (mira Executions en el editor).",
    "err.calCustomMissing": "Falta el ID del calendario personalizado o tiene un formato incorrecto.",
    "err.calNotFound": "El calendario «{id}» no existe o no tienes acceso.",
    "err.calIdInvalid": "ID de calendario no válido. Lo encontrarás en Google Calendar → Configuración del calendario → Integrar el calendario.",
    "err.calNotEnabled": "Activa y guarda primero el registro en el calendario.",
    "err.busy": "Ahora mismo hay otra comprobación en marcha. Vuelve a intentarlo en unos segundos.",
    "err.hookUrl": "La dirección de un webhook debe empezar por https:// y apuntar a un servidor público.",
    "err.hookNtfy": "Para ntfy usa la dirección completa del tema, p. ej. https://ntfy.sh/mis-avisos.",
    "err.hookMax": "Como máximo {n} webhooks.",
    "err.hookNone": "Añade primero al menos una dirección de webhook.",
    "err.hookSecret": "El secreto de firma debe tener al menos 16 caracteres, o dejarse vacío.",
    "err.hookFailed": "Ningún webhook aceptó la prueba ({detail}). Revisa la dirección.",

    "ui.loading": "Cargando...",
    "ui.updatedAt": "Actualizado a las {t}",
    "ui.navAria": "Secciones principales",
    "ui.tab.dashboard": "Panel",
    "ui.tab.settings": "Configuración",
    "ui.auto.title": "El panel se actualiza solo cada minuto",
    "ui.auto.off": "Auto: no",
    "ui.auto.on": "Auto: cada minuto",
    "ui.auto.toast": "Ahora el panel se actualiza solo cada minuto.",
    "ui.theme.aria": "Cambiar entre tema oscuro y claro",
    "ui.theme.dark": "Tema: oscuro",
    "ui.theme.light": "Tema: claro",
    "ui.lang.aria": "Idioma",
    "ui.lang.toast": "Idioma cambiado.",
    "ui.refresh": "Actualizar",
    "ui.runNow": "Comprobar ahora",
    "ui.busy.loading": "Cargando...",
    "ui.busy.checking": "Comprobando...",
    "ui.busy.saving": "Guardando...",
    "ui.busy.sending": "Enviando...",
    "ui.busy.creating": "Creando...",
    "ui.busy.applying": "Aplicando...",
    "ui.busy.resetting": "Reiniciando...",
    "ui.busy.verifying": "Comprobando acceso...",
    "ui.toast.allChecked": "Todos los sitios comprobados.",
    "ui.toast.loadFail": "No se pudieron cargar los datos: {msg}",
    "ui.common.save": "Guardar",
    "ui.common.sendTest": "Enviar una prueba",
    "ui.common.off": "Desactivado",
    "ui.common.active": "Activo",
    "ui.common.error": "Error",

    "kpi.uptime.label": "Disponibilidad · 7 días",
    "kpi.uptime.meta0": "Todos los sitios activos",
    "kpi.uptime.checks": { one: "{n} comprobación en los últimos 7 días", other: "{n} comprobaciones en los últimos 7 días" },
    "kpi.uptime.none": "Aparece tras las primeras comprobaciones",
    "kpi.online.label": "Sitios que funcionan",
    "kpi.online.problems": { one: "{n} sitio tiene problemas", other: "{n} sitios tienen problemas" },
    "kpi.online.allPaused": "todos funcionan · {n} en pausa",
    "kpi.online.all": "todos funcionan",
    "kpi.lat.label": "Tiempo medio de respuesta",
    "kpi.lat.meta0": "Cuánto espera un visitante al primer byte",
    "kpi.lat.range": "el más rápido {a} ms · el más lento {b} ms",
    "kpi.lat.none": "Pulsa «Comprobar ahora» para medir",
    "kpi.eng.label": "Comprobación automática",
    "kpi.eng.on": "Activada",
    "kpi.eng.off": "Desactivada",
    "kpi.eng.channels": "Avisos por {list}",
    "kpi.eng.none": "No hay avisos configurados: ¡no sabrás cuándo cae un sitio!",
    "ch.telegram": "Telegram",
    "ch.email": "correo",
    "ch.webhook": "webhooks",
    "ch.calendar": "Calendar",

    "chart.title": "Tiempo de respuesta, comprobación a comprobación",
    "chart.desc": "Pasa el ratón o toca el gráfico. Punto rojo = caído, punto amarillo = lento (más de 1,5 segundos).",
    "chart.filterAria": "Filtrar el gráfico por sitio",
    "chart.aria": "Gráfico del tiempo de respuesta",
    "chart.all": "Todos los sitios",
    "chart.empty": "Pulsa «Comprobar ahora» para ver los primeros puntos.",
    "chart.summary": "Lo que muestra el gráfico, punto por punto: {list}.",
    "chart.up": "funciona",
    "chart.down": "caído",
    "chart.code": "código {code} · {ms} ms",

    "sites.title": "Tus sitios",
    "sites.desc": "Cómo está cada sitio ahora mismo y cómo ha ido en los últimos 7 días.",
    "sites.add": "+ Añadir sitio",
    "sites.empty": "Aún no hay sitios. Pulsa «+ Añadir sitio» para añadir el primero.",
    "badge.paused": "En pausa",
    "badge.down": "Caído",
    "badge.ssl": "Problema SSL",
    "badge.content": "Contenido incorrecto",
    "badge.up": "Funciona",
    "badge.unchecked": "Sin comprobar",
    "m.code": "Código",
    "m.response": "Respuesta",
    "m.days7": "7 días",
    "m.every": "Cada",
    "m.everyVal": "{n} min",
    "card.reason": "{label} · desde las {t}",
    "tag.sslOn": "SSL comprobado",
    "tag.sslOff": "SSL ignorado",
    "tag.redirOn": "Sigue redirecciones",
    "tag.redirOff": "Sin redirecciones",
    "tag.content": "Comprueba el contenido",
    "tag.calendar": "Incidencia en Calendar",
    "tag.failsRow": { one: "{n} fallo seguido", other: "{n} fallos seguidos" },
    "tag.failOf": "Fallo {n} de {m} antes del aviso",
    "card.last": "Última comprobación: {t}",
    "card.never": "Aún sin comprobar",
    "card.check": "Comprobar",
    "card.edit": "Editar",
    "card.checkedToast": "«{name}» comprobado.",

    "log.title": "Últimas comprobaciones",
    "log.desc": "Las últimas 30 filas de la hoja de cálculo, las más recientes arriba.",
    "log.h.when": "Cuándo",
    "log.h.site": "Sitio",
    "log.h.status": "Estado",
    "log.h.code": "Código",
    "log.h.resp": "Respuesta",
    "log.h.what": "Qué pasó",
    "log.h.alert": "Aviso",
    "log.empty": "Aún no hay filas. El registro solo se escribe si el script está vinculado a un Google Sheet.",
    "log.ok": "Todo bien",
    "log.sent": "Enviado",

    "cfg.sites.title": "Sitios",
    "cfg.sites.desc": "Pausa, edita o borra cualquier sitio.",
    "cfg.sites.new": "+ Nuevo sitio",
    "cfg.sites.empty": "La lista está vacía. Usa el formulario de abajo para añadir un sitio.",
    "cfg.sub": "{url} · cada {n} min · SSL {ssl}",
    "cfg.ssl.on": "comprobado",
    "cfg.ssl.off": "ignorado",
    "cfg.pause": "Pausar",
    "cfg.resume": "Reanudar",
    "cfg.delete": "Borrar",
    "cfg.confirmDelete": "¿Seguro? Pulsa otra vez",

    "ed.addTitle": "Añadir un sitio",
    "ed.editTitle": "Editar: {name}",
    "ed.desc": "Se guarda en el script en cuanto pulsas el botón de abajo.",
    "ed.cancel": "Cancelar",
    "ed.name": "Nombre corto *",
    "ed.namePh": "p. ej. mi_sitio",
    "ed.nameHint": "Solo letras, números, _ o -. Así aparece en los avisos.",
    "ed.url": "Dirección del sitio *",
    "ed.urlHint": "Con http:// o https:// delante.",
    "ed.codes": "Códigos de respuesta que significan «funciona»",
    "ed.codesHint": "Separados por comas. Normalmente solo 200.",
    "ed.interval": "Comprobar cada (minutos)",
    "ed.intervalHint": "Por defecto 10. No puede ser más a menudo que la comprobación automática de arriba. Máximo 1440 (un día).",
    "ed.expect": "Texto que debe aparecer en la página (opcional)",
    "ed.expectPh": "P. ej. el nombre del sitio en el pie",
    "ed.expectHint": "Si la página carga pero falta este texto, el sitio cuenta como caído.",
    "ed.forbid": "Texto que indica que la página está rota (opcional)",
    "ed.forbidHint": "Separados por comas. Detecta páginas con la base de datos caída o la cuenta suspendida que de otro modo parecerían normales.",
    "ed.enabled": "Comprobar este sitio",
    "ed.ssl": "Comprobar también el certificado SSL (recomendado)",
    "ed.redir": "Seguir redirecciones (301 / 302)",
    "ed.add": "Añadir sitio",
    "ed.save": "Guardar cambios",
    "ed.invalid": "Escribe un nombre y una dirección que empiece por http:// o https://",
    "ed.savedToast": "«{name}» guardado.",
    "ed.addedToast": "«{name}» añadido. Pulsa «Comprobar ahora» para probarlo.",
    "ed.resumedToast": "«{name}» vuelve a comprobarse.",
    "ed.pausedToast": "«{name}» está en pausa.",
    "ed.deletedToast": "«{name}» borrado.",

    "tg.title": "Avisos por Telegram",
    "tg.desc": "El token se guarda oculto en la configuración del script. No está en el código y nunca llega al navegador.",
    "tg.badge.off": "Sin configurar",
    "tg.token": "Token del bot (de @BotFather)",
    "tg.show": "Mostrar",
    "tg.hide": "Ocultar",
    "tg.showAria": "Mostrar u ocultar el token",
    "tg.tokenHint": "Pega el token completo que te dio @BotFather.",
    "tg.tokenSaved": "El token está guardado ({mask}). Déjalo vacío para conservarlo.",
    "tg.chat": "Chat ID (el tuyo o el de un grupo)",
    "tg.chatPh": "p. ej. 123456789 o -1001234567890",
    "tg.chatHint": "Envía /start al bot antes de la primera prueba, o Telegram rechazará el mensaje.",
    "tg.noChat": "Falta el Chat ID.",
    "tg.savedToast": "Telegram guardado. Pulsa «Enviar una prueba» para comprobarlo.",
    "tg.testOk": "El mensaje de prueba llegó a Telegram.",

    "mailui.title": "Avisos por correo",
    "mailui.desc": "Arriba, un breve resumen de lo que pasó; abajo, los detalles técnicos. El historial completo llega como enlace a tu hoja o como adjunto.",
    "mailui.legendAria": "Qué significan los colores del correo",
    "mailui.leg.down": "Caído",
    "mailui.leg.ssl": "Certificado SSL",
    "mailui.leg.content": "Contenido incorrecto",
    "mailui.leg.up": "Recuperado",
    "mailui.enabled": "Enviar los avisos también por correo",
    "mailui.hist": "Historial en el correo",
    "mailui.hist.link": "Enlace a mi Google Sheet (como el script original)",
    "mailui.hist.attach": "Archivos CSV adjuntos",
    "mailui.hist.both": "Ambos",
    "mailui.hist.noSheet": "Este script no está dentro de un Google Sheet, así que recibirás los archivos adjuntos.",
    "mailui.to": "Para",
    "mailui.toPh": "tu@ejemplo.es",
    "mailui.toHint": "Varias direcciones separadas por comas, como máximo 10. Vacío = la dirección de tu cuenta de Google.",
    "mailui.noAddr": "Sin dirección",
    "mailui.onToast": "Los avisos por correo están activados.",
    "mailui.offToast": "Los avisos por correo están desactivados.",
    "mailui.saveFirst": "Guarda primero los cambios y luego envía la prueba.",
    "mailui.testOk": "Prueba enviada a {to}.",
    "mailui.testLinked": "Prueba enviada a {to}, con el enlace a tu Google Sheet.",
    "mailui.testOkAtt": { one: "Prueba enviada a {to}, con {n} archivo adjunto.", other: "Prueba enviada a {to}, con {n} archivos adjuntos." },

    "calui.title": "Incidencias en Google Calendar",
    "calui.desc": "Cada caída confirmada se convierte en un bloque rojo que crece mientras el sitio está caído y se vuelve verde cuando regresa.",
    "calui.enabled": "Poner las incidencias en Google Calendar",
    "calui.which": "Qué calendario",
    "calui.optDedicated": "Calendario propio «Website Monitor — Incidents» (recomendado)",
    "calui.optDefault": "Mi calendario principal",
    "calui.optCustom": "Otro calendario (por ID)",
    "calui.hint": "El calendario propio se crea automáticamente; puedes ocultarlo o darle su propio color.",
    "calui.writesTo": "Escribe en: {name}",
    "calui.id": "ID del calendario",
    "calui.idHint": "Google Calendar → Configuración del calendario → Integrar el calendario → ID del calendario.",
    "calui.test": "Crear un evento de prueba",
    "calui.open": { one: "{n} incidencia abierta", other: "{n} incidencias abiertas" },
    "calui.needId": "Escribe el ID del calendario o elige otra opción.",
    "calui.onToast": "Listo, ahora las incidencias van a Calendar.",
    "calui.offToast": "Calendar está desactivado.",
    "calui.testOk": "Evento de prueba añadido a «{name}» a las {t}.",

    "hookui.title": "Webhooks: IFTTT, Make, Zapier, Home Assistant…",
    "hookui.desc": "Envía cada aviso a un servicio de automatización. Desde ahí llegas a móviles, altavoces inteligentes, luces, Slack y miles de apps.",
    "hookui.uses": "Con qué puedes conectarlo: IFTTT (llama a tu móvil o envía un SMS), Make y Zapier (añaden una fila a una hoja, envían un correo o un mensaje en miles de apps), n8n (automatizaciones en tu propio servidor), Home Assistant (pone una luz en rojo o lo anuncia en un altavoz inteligente), Slack, Google Chat y Discord (un mensaje en el canal del equipo), ntfy (notificación en el móvil, sin cuenta). Elige el servicio, pega la dirección que te da y pulsa «Enviar una prueba».",
    "hookui.enabled": "Enviar los avisos a webhooks",
    "hookui.preset": "Formato",
    "hookui.url": "Dirección",
    "hookui.urlPh": "https://…",
    "hookui.saved": "Guardado ({mask}). Déjalo vacío para conservarlo.",
    "hookui.add": "+ Añadir webhook",
    "hookui.remove": "Quitar",
    "hookui.hint": "Las direcciones de webhook contienen claves secretas, así que se guardan ocultas en la configuración del script. Como máximo 10.",
    "hookui.secret": "Secreto de firma (opcional)",
    "hookui.secretPh": "al menos 16 caracteres",
    "hookui.secretSaved": "Hay un secreto guardado. Déjalo vacío para conservarlo, escribe «-» para quitarlo.",
    "hookui.secretHint": "Si lo pones, cada solicitud lleva la cabecera X-WM-Signature (HMAC-SHA256) para que el receptor compruebe que viene de ti.",
    "hookui.p.generic": "JSON — Make, Zapier, n8n, Home Assistant",
    "hookui.p.ifttt": "IFTTT (Webhooks)",
    "hookui.p.discord": "Discord",
    "hookui.p.slack": "Slack / Mattermost",
    "hookui.p.gchat": "Google Chat",
    "hookui.p.ntfy": "ntfy — aviso en el móvil",
    "hookui.onToast": "Webhooks guardados.",
    "hookui.testOk": { one: "La prueba llegó a {k} de {n} webhook.", other: "La prueba llegó a {k} de {n} webhooks." },
    "hookui.none": "Aún no hay webhooks.",

    "ch.customhook": "webhook personalizado",
    "err.cwMethod": "Elige POST, PUT o GET.",
    "err.cwUrl": "La dirección del webhook personalizado debe empezar por https://, apuntar a un servidor público y solo puede usar campos después del dominio.",
    "err.cwTooLong": "La plantilla es demasiado larga (máximo {n} caracteres).",
    "err.cwField": "Campo desconocido: {name}. Usa solo los campos listados bajo la plantilla.",
    "err.cwJson": "La plantilla empieza como JSON pero no es JSON válido. Revisa comas, comillas y llaves.",
    "err.cwHeader": "La cabecera extra tiene un nombre o valor no válido (solo letras, dígitos y guiones; sin saltos de línea).",
    "err.cwNone": "Pega primero una dirección de webhook.",
    "err.cwFailed": "Tu webhook no aceptó la prueba ({detail}). Revisa la dirección y el método.",
    "cwui.title": "Webhooks personalizados",
    "cwui.desc": "Pega cualquier dirección y Website Monitor la llamará en cada alerta: tu API, Node-RED, un script PHP, cualquier cosa que hable HTTPS.",
    "cwui.enabled": "Usar webhook personalizado",
    "cwui.url": "Dirección del webhook",
    "cwui.urlPh": "https://tu-servidor.example/hook",
    "cwui.saved": "Guardada ({mask}). Déjala vacía para conservarla.",
    "cwui.method": "Método",
    "cwui.template": "Cuerpo de la petición (opcional)",
    "cwui.templatePh": "Vacío = JSON estándar con todas las alertas.",
    "cwui.templateHint": "Empieza por { o [ → se envía como JSON, valores escapados automáticamente. Cualquier otra cosa → texto plano. Una petición por sitio.",
    "cwui.fields": "Campos — toca para insertar",
    "cwui.getHint": "GET no tiene cuerpo. Pon los campos en la dirección, p. ej. ?site={{site}}&status={{status}}.",
    "cwui.header": "Cabecera extra (opcional)",
    "cwui.headerName": "Nombre de la cabecera, p. ej. Authorization",
    "cwui.headerValue": "Valor de la cabecera, p. ej. Bearer …",
    "cwui.headerSaved": "Hay un valor guardado. Déjalo vacío para conservarlo, escribe «-» para borrarlo.",
    "cwui.headerHint": "Para un token que espera tu servidor. El valor queda oculto en la configuración del script.",
    "cwui.signHint": "Firmado con el mismo secreto que los webhooks de arriba (X-WM-Signature), si has puesto uno.",
    "cwui.onToast": "Webhook personalizado guardado.",
    "cwui.testOk": "La prueba llegó a tu webhook ({method}).",
    "cwui.advanced": "Avanzado",
    "err.cwMax": "Puedes tener como máximo {n} webhooks personalizados.",
    "err.cwGone": "Ese webhook ya no existe. Recarga la página.",
    "err.cwTooBig": "Este webhook es demasiado grande para guardarlo (Google guarda como máximo 9 KB por ajuste). Acorta el cuerpo.",
    "err.hookTooBig": "La lista de webhooks es demasiado grande para guardarla (Google guarda como máximo 9 KB por ajuste). Quita algunos o usa direcciones más cortas.",
    "cwui.add": "+ Añadir otro webhook",
    "cwui.label": "Nombre (opcional)",
    "cwui.labelPh": "p. ej. Node-RED, mi API",
    "cwui.delete": "Eliminar",
    "cwui.deleted": "Webhook eliminado.",
    "cwui.unnamed": "Webhook {n}",
    "cwui.empty": "Aún no hay webhooks personalizados. Añade uno y pega su dirección.",
    "cwui.unsaved": "Nuevo, sin guardar",
    "cwui.count": "{k} de {n}",
    "cwui.clearHint": "Escribe «-» para borrar la dirección guardada.",
    "cwui.retype": "La dirección guardada está oculta. Vuelve a pegar la dirección completa y luego añade los campos.",
    "ch.discord": "Discord",
    "err.dcUrl": "Eso no es un webhook de canal de Discord. Debe parecerse a https://discord.com/api/webhooks/123…/abc…",
    "err.dcNone": "Pega primero la dirección del webhook de Discord.",
    "err.dcMentionId": "El ID del rol o del usuario tiene 17–20 dígitos. En Discord: Ajustes → Avanzado → Modo desarrollador, luego clic derecho → Copiar ID.",
    "err.dcThread": "El ID del hilo tiene 17–20 dígitos.",
    "err.dcFailed": "Discord no aceptó la prueba ({detail}).",
    "dc.f.status": "Estado",
    "dc.f.http": "Código HTTP",
    "dc.f.ms": "Respuesta",
    "dc.f.down": "Estuvo caído",
    "dc.f.advice": "Qué hacer",
    "dcui.title": "Discord",
    "dcui.desc": "Alertas de colores directamente en un canal de Discord, con mención cuando algo se rompe.",
    "dcui.enabled": "Enviar alertas a Discord",
    "dcui.silent": "Las recuperaciones llegan en silencio",
    "dcui.url": "Dirección del webhook del canal",
    "dcui.urlPh": "https://discord.com/api/webhooks/…",
    "dcui.howTo": "Discord → ajustes del canal → Integraciones → Webhooks → Nuevo webhook → Copiar URL.",
    "dcui.saved": "Guardada ({mask}). Déjala vacía para conservarla.",
    "dcui.mention": "Mencionar ante problemas",
    "dcui.m.none": "Nadie",
    "dcui.m.here": "@here",
    "dcui.m.everyone": "@everyone",
    "dcui.m.role": "Un rol",
    "dcui.m.user": "Una persona",
    "dcui.mentionId": "ID del rol o del usuario",
    "dcui.mentionHint": "Solo los problemas mencionan. Nunca las recuperaciones ni las pruebas.",
    "dcui.thread": "ID del hilo (opcional)",
    "dcui.threadHint": "Necesario en canales de foro; si no, déjalo vacío.",
    "dcui.dupHint": "Esta dirección también está en la lista de webhooks. Se envía una sola vez, desde aquí.",
    "dcui.onToast": "Discord guardado.",
    "dcui.testOk": "La prueba llegó a Discord.",
    "gcui.title": "Google Chat",
    "gcui.desc": "Avisos en un espacio de Google Chat. La caída y la vuelta de cada sitio llegan al mismo hilo.",
    "gcui.enabled": "Enviar avisos a Google Chat",
    "gcui.thread": "Cada sitio en su propio hilo",
    "gcui.url": "Dirección del webhook del espacio",
    "gcui.urlPh": "https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "gcui.howTo": "Google Chat en el ordenador → tu espacio → la flecha junto al nombre → Aplicaciones e integraciones → Añadir webhooks → Guardar → Copiar enlace.",
    "gcui.workspace": "Solo funciona con Google Workspace Business o Enterprise. En una cuenta normal de Gmail no aparece el botón «Añadir webhooks».",
    "gcui.saved": "Guardada ({mask}). Déjala vacía para conservarla.",
    "gcui.dupHint": "Esta dirección también está en la lista de webhooks. Sale una sola vez, desde aquí.",
    "gcui.onToast": "Google Chat guardado.",
    "gcui.testOk": "La prueba llegó a Google Chat.",
    "err.gcUrl": "Eso no es un webhook de Google Chat. Debería verse así: https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "err.gcNone": "Pega primero la dirección del webhook de Google Chat.",
    "err.gcFailed": "Google Chat no aceptó la prueba ({detail}).",
    "mon.legend": "Intervalo de comprobación",
    "mon.m1": "1 minuto",
    "mon.m5": "5 minutos",
    "mon.m10": "10 minutos",
    "mon.intervalHint": "Cuanto más a menudo compruebas, antes te enteras, pero Google da solo 90 minutos de ejecución al día. Website Monitor reparte ese tiempo solo para no pararse nunca.",
    "mon.timeout": "Tiempo de espera en segundos",
    "mon.timeoutHint": "Cuánto espera la respuesta del sitio. Entre 1 y 30. Un sitio que no responde a tiempo cuenta como caído.",
    "mon.retries": "Recomprobaciones de confirmación",
    "mon.retriesHint": "Cuántas comprobaciones más tras el primer fallo antes de enviar el aviso. Entre 0 y 5. Cero = aviso en el primer fallo.",
    "mon.save": "Guardar ajustes",
    "mon.savedToast": "Ajustes de comprobación guardados.",
    "grp.nav": "Secciones de ajustes",
    "grp.sites": "Sitios",
    "grp.sitesD": "Lo que vigila Website Monitor.",
    "grp.when": "Comprobación",
    "grp.whenD": "Cuándo se ejecutan las comprobaciones.",
    "grp.alerts": "Alertas",
    "grp.alertsD": "Dónde te enteras de los problemas. Activa las que quieras.",
    "grp.history": "Historial",
    "grp.historyD": "Cada incidente, guardado en tu calendario.",
    "grp.care": "Mantenimiento",
    "grp.careD": "Copia de seguridad, reinicio y apoyo.",
    "hero.ok": "Todo funciona",
    "hero.bad": "Algo necesita tu atención",
    "hero.idle": "La comprobación automática está apagada",
    "hero.empty": "Aún no hay nada que vigilar",
    "hero.emptySub": "Añade tu primer sitio en Ajustes.",
    "grp.sitesT": "Lo que vigilas",
    "grp.whenT": "Cuándo comprueba",
    "grp.alertsT": "Adónde van las alertas",
    "grp.historyT": "Historial de incidentes",
    "grp.careT": "Mantenimiento",
    "hero.sub": "{a} de {b} sitios en línea · {meta}",

    "trg.title": "Comprobación automática",
    "trg.desc": "Inicia o detén la comprobación y elige cada cuánto se ejecuta, cuánto espera una respuesta y cuántas veces confirma una caída.",
    "trg.summary": "Intervalo: {n} min · Tiempo de espera: {s} s · Recomprobaciones antes de avisar: {r} · Usado en las últimas 24 h: {u} de {b} min",
    "trg.quick": "Abrir los ajustes rápidos en una página aparte",
    "set.err.interval": "Elige un intervalo de comprobación: {list} minutos.",
    "set.err.timeout": "El tiempo de espera debe ser un número entero entre {a} y {b} segundos.",
    "set.err.retries": "Las recomprobaciones deben ser un número entero entre {a} y {b}.",
    "trg.start": "Iniciar la comprobación automática",
    "trg.stop": "Detener la comprobación automática",
    "trg.onToast": "La comprobación automática está activada.",
    "trg.offToast": "La comprobación automática está detenida. Ya no recibirás avisos.",

    "bk.title": "Copia de seguridad",
    "bk.desc": "Guarda la lista de sitios como texto JSON o vuelve a ponerla.",
    "bk.copy": "Copiar la lista",
    "bk.paste": "Pegar una lista",
    "bk.apply": "Sustituir la lista por esta",
    "bk.copied": "Lista copiada. Pégala en un sitio seguro como copia de seguridad.",
    "bk.shown": "La lista está en el cuadro de abajo. Cópiala desde ahí.",
    "bk.empty": "El cuadro está vacío. Pega una lista que copiaste antes.",
    "bk.notArray": "tiene que ser una lista entre corchetes [ ... ].",
    "bk.applied": { one: "Nueva lista aplicada: {n} sitio.", other: "Nueva lista aplicada: {n} sitios." },
    "bk.invalid": "Ese texto no es una lista válida: {msg}",

    "don.title": "¿Te gusta Website Monitor?",
    "don.body": "Es gratis, sin anuncios y lo hace una sola persona en Tulcea en su tiempo libre. Si te ahorró una mala noche, un café lo mantiene vivo.",
    "don.btn": "Donar con PayPal",
    "don.note": "Abre PayPal en una pestaña nueva. Tarjeta o cuenta PayPal, cualquier importe.",
    "don.made": "Hecho con cariño en Tulcea, Rumanía",

    "fold.switch": "Plegar los servicios apagados",

    "fold.hint": "Un servicio apagado muestra solo su nombre y un botón para abrirlo. Los encendidos siguen a la vista.",

    "fold.open": "Abrir",

    "fold.close": "Plegar",

    "about.title": "Sobre el autor",

    "about.lead": "Călin Cătălin Alexandru (z3r001) es arquitecto de sistemas y programador autodidacta de Tulcea, Rumanía, con más de 20 años en redes, seguridad informática y espectro radioeléctrico.",

    "about.p1": "Escribe C, C++, Python, PHP y JavaScript en Linux, Windows y macOS. Le interesa más el mecanismo de detrás que los botones de delante: cómo circulan los datos, dónde puede romperse algo y cómo evitarlo.",

    "about.p2": "Website Monitor nació de una necesidad propia: enterarse el primero cuando sus sitios caen, sin servidor y sin suscripción. Cada versión se ha probado en caídas reales, no solo sobre el papel.",

    "about.motto": "«La táctica sin estrategia es el ruido antes de la derrota.» — Sun Tzu",

    "about.more": "Leer más",

    "about.less": "Mostrar menos",

    "rst.title": "Reiniciar contadores",
    "rst.desc": "Vacía los contadores de errores, las estadísticas diarias y la memoria de incidencias. La hoja de cálculo no se toca.",
    "rst.btn": "Reiniciar contadores",
    "rst.confirm": "¿Seguro? Pulsa otra vez antes de 4 segundos",
    "rst.done": "Contadores vaciados."
  }
};

// ===== i18n/fr.gs =====
// Website Monitor — Français
// Auteur : Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)
(globalThis.WM_I18N = globalThis.WM_I18N || {}).fr = {
  meta: { name: "Français", plural: "fr", dec: "," },
  strings: {
    "app.title": "Website Monitor — Tableau de bord",
    "web.denied.title": "Accès refusé",
    "web.denied.body": "Accès refusé. Ce tableau de bord est privé.",
    "menu.open": "Ouvrir le tableau de bord",
    "menu.run": "Vérifier tous les sites maintenant",
    "menu.trigger": "Lancer la vérification automatique",

    "err.TIMEOUT.label": "Ne répond pas à temps",
    "err.TIMEOUT.plain": "Le serveur n'a pas répondu à temps. Les visiteurs voient une page qui charge sans fin.",
    "err.TIMEOUT.advice": "Vérifiez si le serveur est surchargé ou arrêté. S'il est chez un hébergeur, regardez sa page d'état.",
    "err.DNS_FAILED.label": "Domaine introuvable",
    "err.DNS_FAILED.plain": "L'adresse du site ne mène nulle part. Les visiteurs voient « site inaccessible ».",
    "err.DNS_FAILED.advice": "Vérifiez que le domaine n'a pas expiré et que les enregistrements DNS chez le registraire sont corrects.",
    "err.CERT_INVALID.label": "Certificat SSL invalide",
    "err.CERT_INVALID.plain": "Le site fonctionne, mais son certificat de sécurité est expiré ou erroné. Les navigateurs affichent un avertissement rouge qui fait fuir les visiteurs.",
    "err.CERT_INVALID.advice": "Renouvelez le certificat (Let's Encrypt, Cloudflare ou hébergeur) et vérifiez qu'il couvre exactement ce domaine.",
    "err.CONNECTION_REFUSED.label": "Le serveur refuse la connexion",
    "err.CONNECTION_REFUSED.plain": "Le serveur est là, mais il ferme la porte à tout le monde. En général, le service web est arrêté.",
    "err.CONNECTION_REFUSED.advice": "Redémarrez le serveur web (Apache/Nginx) ou vérifiez le pare-feu.",
    "err.HTTP_ERROR.label": "Le serveur répond par une erreur",
    "err.HTTP_ERROR.plain": "Le serveur répond, mais avec un code d'erreur au lieu de la page.",
    "err.HTTP_ERROR.advice": "Consultez les journaux du serveur ou de l'application (PHP, base de données).",
    "err.CONTENT_MISMATCH.label": "Mauvaise page",
    "err.CONTENT_MISMATCH.plain": "La page se charge, mais le contenu n'est pas le bon : le texte attendu manque ou un message d'erreur apparaît.",
    "err.CONTENT_MISMATCH.advice": "Ouvrez le site dans un navigateur. Le plus souvent, la base de données est en panne ou le compte d'hébergement suspendu.",
    "err.UNKNOWN.label": "Erreur inconnue",
    "err.UNKNOWN.plain": "Le site n'a pas pu être vérifié, et la raison n'est pas claire.",
    "err.UNKNOWN.advice": "Ouvrez le site vous-même et consultez les journaux.",

    "http.none": "aucune réponse",
    "http.ok": "OK",
    "http.server": "erreur serveur",
    "http.client": "erreur de requête",
    "http.301": "déplacé définitivement",
    "http.302": "redirection temporaire",
    "http.400": "requête invalide",
    "http.401": "connexion requise",
    "http.403": "accès interdit",
    "http.404": "page introuvable",
    "http.408": "délai de la requête dépassé",
    "http.429": "trop de requêtes, le serveur limite",
    "http.500": "erreur interne du serveur",
    "http.502": "passerelle incorrecte, le serveur derrière ne répond pas",
    "http.503": "service indisponible, surchargé ou en maintenance",
    "http.504": "délai de passerelle dépassé",
    "http.520": "Cloudflare : erreur inconnue du serveur",
    "http.521": "Cloudflare : le serveur est hors ligne",
    "http.522": "Cloudflare : délai de connexion dépassé",
    "http.523": "Cloudflare : serveur injoignable",
    "http.524": "Cloudflare : le serveur a mis trop de temps",
    "http.525": "Cloudflare : échec de la négociation SSL",
    "http.526": "Cloudflare : certificat invalide sur le serveur",

    "u.second": { one: "{n} seconde", other: "{n} secondes" },
    "u.minute": { one: "{n} minute", other: "{n} minutes" },
    "u.hour": { one: "{n} heure", other: "{n} heures" },
    "u.day": { one: "{n} jour", other: "{n} jours" },
    "dur.and": "{a} et {b}",
    "dur.secDec": "{n} secondes",

    "status.up": "En ligne",
    "status.down": "Hors ligne",
    "status.ssl": "En ligne, mais certificat invalide",
    "status.content": "Se charge, mais affiche un mauvais contenu",
    "head.up": "{name} est de nouveau en ligne",
    "head.down": "{name} est hors ligne",
    "head.ssl": "{name} : problème de certificat SSL",
    "head.content": "{name} : la page affiche un mauvais contenu",
    "reason.upAfter": "Il est resté hors ligne {d}. Les visiteurs peuvent à nouveau l'utiliser.",
    "reason.up": "Les visiteurs peuvent à nouveau l'utiliser.",
    "reason.http": "Le serveur répond par l'erreur {code}. Les visiteurs ne voient pas le site.",
    "since.down": "Hors ligne depuis",
    "since.issue": "Problème depuis",
    "alert.sinceFor": "{since} {t}, soit {d}",
    "alert.recoveredAt": "De retour à {t}",
    "alert.between": "Entre {a} et {b}.",
    "alert.nowResponse": "Répond maintenant : {code}, en {ms}",
    "alert.batch": "mesuré par lot",
    "alert.whatToDo": "Ce que vous pouvez faire : {advice}",
    "alert.code": "code {code}",
    "alert.nDown": { one: "{n} site hors ligne", other: "{n} sites hors ligne" },
    "alert.nUp": { one: "{n} de retour", other: "{n} de retour" },
    "common.serverTime": "Heure du serveur : {t}",

    "tg.test.title": "Telegram est connecté",
    "tg.test.body": "Désormais, vous recevrez ici une alerte quand un site tombe et quand il revient.",

    "mail.label.down": "HORS LIGNE",
    "mail.label.ssl": "CERTIFICAT SSL",
    "mail.label.content": "MAUVAIS CONTENU",
    "mail.label.up": "DE RETOUR",
    "mail.label.info": "INFO",
    "mail.lead.bad": { one: "Attention : un de vos sites a besoin de vous. Voici ce qui se passe.", other: "Attention : {n} de vos sites ont besoin de vous. Voici ce qui se passe." },
    "mail.lead.good": { one: "Bonne nouvelle : tout est rentré dans l'ordre.", other: "Bonne nouvelle : les {n} sites sont rentrés dans l'ordre." },
    "mail.lead.mixed": "Nouvelles mitigées : {n} ont encore un problème, {m} sont revenus. Les plus graves sont en premier.",
    "mail.s.downFor": "Hors ligne depuis",
    "mail.s.wasDown": "Durée de la panne",
    "mail.s.response": "Réponse",
    "mail.s.uptime": "Disponibilité 7 j",
    "mail.strip.title": "30 derniers jours",
    "mail.strip.ago": "il y a 30 jours",
    "mail.strip.today": "Aujourd'hui",
    "mail.strip.noData": "pas de données",
    "mail.details": "DÉTAILS TECHNIQUES",
    "mail.r.address": "Adresse",
    "mail.r.status": "État",
    "mail.r.http": "Code HTTP",
    "mail.r.response": "Temps de réponse",
    "mail.r.downExact": "Durée exacte de la panne",
    "mail.r.unreported": "Panne non signalée à temps",
    "mail.r.type": "Type de problème",
    "mail.r.internal": "Code interne",
    "mail.r.message": "Message technique",
    "mail.r.failures": "Échecs consécutifs",
    "mail.r.advice": "Ce que vous pouvez faire",
    "mail.r.uptime7": "Disponibilité, 7 derniers jours",
    "mail.r.interval": "Vérifié toutes les",
    "mail.r.ssl": "Vérification du certificat SSL",
    "mail.v.uptime7": "{pct} % ({ok} vérifications réussies sur {total})",
    "mail.v.on": "activée",
    "mail.v.off": "désactivée",
    "mail.footer": "Envoyé par Website Monitor · heure du serveur {t}",
    "mail.subj.upAfter": "{name} est de retour après {d}",
    "mail.att.none": "Pas encore d'historique à joindre.",
    "mail.att.off": "Les pièces jointes d'historique sont désactivées dans les réglages.",
    "mail.att.full": "l'historique complet des vérifications ({n} lignes{zip})",
    "mail.att.zip": ", compressé en ZIP car volumineux",
    "mail.att.daily": "le résumé quotidien de disponibilité ({n} jours-site)",
    "mail.att.note": "En pièce jointe : {list}. Les deux s'ouvrent directement dans Excel ou Google Sheets.",
    "mail.att.and": " et ",
    "mail.sheet.open": "Ouvrir dans Google Sheets",
    "mail.sheet.note": "Chaque vérification, en direct, dans votre Google Sheet",
    "mail.att.failed": "(L'historique n'a pas pu être joint cette fois.)",
    "mail.test.subject": "Website Monitor : le test a marché",
    "mail.test.title": "Les e-mails d'alerte fonctionnent",
    "mail.test.body": "Voici à quoi ressemble chaque type d'alerte. Ce ne sont que des exemples : vos sites vont bien.",
    "mail.test.pre": "Le test a marché. Voici à quoi ressemblent vos alertes.",
    "mail.test.lead": "Bonjour ! C'est un simple test, rien n'est cassé. C'est pour que vous sachiez à quoi ressemblera une vraie alerte.",

    "csv.h.time": "Date et heure",
    "csv.h.site": "Site",
    "csv.h.status": "État",
    "csv.h.http": "Code HTTP",
    "csv.h.ms": "Temps de réponse (ms)",
    "csv.h.type": "Type de problème",
    "csv.h.details": "Détails",
    "csv.h.retry": "Étape de confirmation",
    "csv.h.alert": "Alerte envoyée",
    "csv.d.site": "Site",
    "csv.d.day": "Jour",
    "csv.d.checks": "Vérifications",
    "csv.d.ok": "OK",
    "csv.d.pct": "Disponibilité %",
    "csv.up": "EN LIGNE",
    "csv.down": "HORS LIGNE",
    "csv.yes": "OUI",
    "csv.no": "NON",
    "csv.retry": "Nouvelle vérification {n}",

    "cal.desc": "Incidents détectés automatiquement par Website Monitor.",
    "cal.pending": "(créé au premier incident)",
    "cal.t.down": "HORS LIGNE · {name}",
    "cal.t.up": "RÉSOLU · {name} · {d}",
    "cal.t.test": "TEST · Website Monitor",
    "cal.l.site": "Site : {v}",
    "cal.l.url": "URL : {v}",
    "cal.l.start": "Début de l'incident : {v}",
    "cal.l.back": "De retour : {v}",
    "cal.l.total": "Durée totale : {v}",
    "cal.l.firstOk": "Première réponse correcte : {code} en {ms}",
    "cal.l.what": "Ce qui se passe : {v}",
    "cal.l.http": "Code HTTP : {v}",
    "cal.l.advice": "Ce que vous pouvez faire : {v}",
    "cal.l.detail": "Détail : {v}",
    "cal.l.failures": "Échecs consécutifs : {v}",
    "cal.l.lastCheck": "Dernière vérification : {v}",
    "cal.test.l1": "Événement de test créé depuis le tableau de bord Website Monitor.",
    "cal.test.l2": "Si vous le voyez, les vrais incidents arriveront exactement dans ce calendrier. Vous pouvez le supprimer.",

    "hook.test.title": "Webhook connecté",
    "hook.test.body": "Désormais, Website Monitor enverra aussi ses alertes ici.",

    "err.access": "Accès refusé. Seul le propriétaire du script peut utiliser ce tableau de bord.",
    "err.targetsArray": "La liste des sites doit être une liste.",
    "err.targetInvalid": "Réglages invalides pour « {name} ». Vérifiez le nom et l'adresse publique (http/https).",
    "err.targetDuplicate": "Un site nommé « {name} » existe déjà. Utilisez des noms uniques.",
    "err.targetNotFound": "Le site « {name} » n'est pas dans la liste.",
    "err.tgBoth": "Il faut à la fois le jeton du bot et le Chat ID.",
    "err.tgToken": "Le jeton du bot n'a pas l'air correct (il ressemble à 123456789:ABCdef...).",
    "err.tgChat": "Le Chat ID doit être un nombre, par ex. 123456789 ou -100...",
    "err.tgNotConfigured": "Enregistrez d'abord le jeton du bot et le Chat ID.",
    "err.tgRejected": "Telegram a refusé le message. Vérifiez que vous avez envoyé /start au bot et que l'ID est correct.",
    "err.mailInvalid": "« {addr} » ne ressemble pas à une adresse e-mail valide.",
    "err.mailMax": "{n} destinataires au maximum. Google limite le nombre d'e-mails qu'un script peut envoyer par jour.",
    "err.mailNone": "Indiquez au moins une adresse e-mail.",
    "err.mailSaveFirst": "Enregistrez d'abord au moins une adresse e-mail.",
    "err.mailFailed": "L'e-mail n'est pas parti. Vérifiez l'adresse ou le quota quotidien de Google (voir Executions dans l'éditeur).",
    "err.calCustomMissing": "L'ID du calendrier personnalisé manque ou est mal formé.",
    "err.calNotFound": "Le calendrier « {id} » n'existe pas ou vous n'y avez pas accès.",
    "err.calIdInvalid": "ID de calendrier invalide. Vous le trouverez dans Google Agenda → Paramètres de l'agenda → Intégrer l'agenda.",
    "err.calNotEnabled": "Activez et enregistrez d'abord le journal dans le calendrier.",
    "err.busy": "Une autre vérification est en cours. Réessayez dans quelques secondes.",
    "err.hookUrl": "Une adresse de webhook doit commencer par https:// et pointer vers un serveur public.",
    "err.hookNtfy": "Pour ntfy, utilisez l'adresse complète du sujet, par ex. https://ntfy.sh/mes-alertes.",
    "err.hookMax": "{n} webhooks au maximum.",
    "err.hookNone": "Ajoutez d'abord au moins une adresse de webhook.",
    "err.hookSecret": "Le secret de signature doit faire au moins 16 caractères, ou rester vide.",
    "err.hookFailed": "Aucun webhook n'a accepté le test ({detail}). Vérifiez l'adresse.",

    "ui.loading": "Chargement...",
    "ui.updatedAt": "Mis à jour à {t}",
    "ui.navAria": "Sections principales",
    "ui.tab.dashboard": "Tableau de bord",
    "ui.tab.settings": "Réglages",
    "ui.auto.title": "Le tableau de bord s'actualise tout seul chaque minute",
    "ui.auto.off": "Auto : non",
    "ui.auto.on": "Auto : chaque minute",
    "ui.auto.toast": "Le tableau de bord s'actualise désormais tout seul chaque minute.",
    "ui.theme.aria": "Basculer entre thème sombre et clair",
    "ui.theme.dark": "Thème : sombre",
    "ui.theme.light": "Thème : clair",
    "ui.lang.aria": "Langue",
    "ui.lang.toast": "Langue modifiée.",
    "ui.refresh": "Actualiser",
    "ui.runNow": "Vérifier maintenant",
    "ui.busy.loading": "Chargement...",
    "ui.busy.checking": "Vérification...",
    "ui.busy.saving": "Enregistrement...",
    "ui.busy.sending": "Envoi...",
    "ui.busy.creating": "Création...",
    "ui.busy.applying": "Application...",
    "ui.busy.resetting": "Réinitialisation...",
    "ui.busy.verifying": "Vérification de l'accès...",
    "ui.toast.allChecked": "Tous les sites ont été vérifiés.",
    "ui.toast.loadFail": "Impossible de charger les données : {msg}",
    "ui.common.save": "Enregistrer",
    "ui.common.sendTest": "Envoyer un test",
    "ui.common.off": "Désactivé",
    "ui.common.active": "Actif",
    "ui.common.error": "Erreur",

    "kpi.uptime.label": "Disponibilité · 7 jours",
    "kpi.uptime.meta0": "Tous les sites actifs",
    "kpi.uptime.checks": { one: "{n} vérification sur les 7 derniers jours", other: "{n} vérifications sur les 7 derniers jours" },
    "kpi.uptime.none": "Apparaît après les premières vérifications",
    "kpi.online.label": "Sites en ligne",
    "kpi.online.problems": { one: "{n} site a un problème", other: "{n} sites ont un problème" },
    "kpi.online.allPaused": "tous en ligne · {n} en pause",
    "kpi.online.all": "tous en ligne",
    "kpi.lat.label": "Temps de réponse moyen",
    "kpi.lat.meta0": "Combien de temps un visiteur attend le premier octet",
    "kpi.lat.range": "le plus rapide {a} ms · le plus lent {b} ms",
    "kpi.lat.none": "Appuyez sur « Vérifier maintenant » pour mesurer",
    "kpi.eng.label": "Vérification automatique",
    "kpi.eng.on": "Activée",
    "kpi.eng.off": "Désactivée",
    "kpi.eng.channels": "Alertes via {list}",
    "kpi.eng.none": "Aucune alerte configurée : vous ne saurez pas quand un site tombe !",
    "ch.telegram": "Telegram",
    "ch.email": "e-mail",
    "ch.webhook": "webhooks",
    "ch.calendar": "Calendrier",

    "chart.title": "Temps de réponse, vérification par vérification",
    "chart.desc": "Survolez ou touchez le graphique. Point rouge = hors ligne, point jaune = lent (plus de 1,5 seconde).",
    "chart.filterAria": "Filtrer le graphique par site",
    "chart.aria": "Graphique du temps de réponse",
    "chart.all": "Tous les sites",
    "chart.empty": "Appuyez sur « Vérifier maintenant » pour voir les premiers points.",
    "chart.summary": "Ce que montre le graphique, point par point : {list}.",
    "chart.up": "en ligne",
    "chart.down": "hors ligne",
    "chart.code": "code {code} · {ms} ms",

    "sites.title": "Vos sites",
    "sites.desc": "Comment va chaque site en ce moment et comment il a tourné ces 7 derniers jours.",
    "sites.add": "+ Ajouter un site",
    "sites.empty": "Aucun site pour l'instant. Appuyez sur « + Ajouter un site » pour le premier.",
    "badge.paused": "En pause",
    "badge.down": "Hors ligne",
    "badge.ssl": "Problème SSL",
    "badge.content": "Mauvais contenu",
    "badge.up": "En ligne",
    "badge.unchecked": "Non vérifié",
    "m.code": "Code",
    "m.response": "Réponse",
    "m.days7": "7 jours",
    "m.every": "Toutes les",
    "m.everyVal": "{n} min",
    "card.reason": "{label} · depuis {t}",
    "tag.sslOn": "SSL vérifié",
    "tag.sslOff": "SSL ignoré",
    "tag.redirOn": "Suit les redirections",
    "tag.redirOff": "Sans redirections",
    "tag.content": "Vérifie le contenu",
    "tag.calendar": "Incident dans le calendrier",
    "tag.failsRow": { one: "{n} échec consécutif", other: "{n} échecs consécutifs" },
    "tag.failOf": "Échec {n} sur {m} avant l'alerte",
    "card.last": "Dernière vérification : {t}",
    "card.never": "Pas encore vérifié",
    "card.check": "Vérifier",
    "card.edit": "Modifier",
    "card.checkedToast": "« {name} » vérifié.",

    "log.title": "Dernières vérifications",
    "log.desc": "Les 30 dernières lignes de la feuille de calcul, les plus récentes en haut.",
    "log.h.when": "Quand",
    "log.h.site": "Site",
    "log.h.status": "État",
    "log.h.code": "Code",
    "log.h.resp": "Réponse",
    "log.h.what": "Ce qui s'est passé",
    "log.h.alert": "Alerte",
    "log.empty": "Aucune ligne pour l'instant. Le journal n'est écrit que si le script est lié à un Google Sheet.",
    "log.ok": "Tout va bien",
    "log.sent": "Envoyée",

    "cfg.sites.title": "Sites",
    "cfg.sites.desc": "Mettez en pause, modifiez ou supprimez n'importe quel site.",
    "cfg.sites.new": "+ Nouveau site",
    "cfg.sites.empty": "La liste est vide. Utilisez le formulaire ci-dessous pour ajouter un site.",
    "cfg.sub": "{url} · toutes les {n} min · SSL {ssl}",
    "cfg.ssl.on": "vérifié",
    "cfg.ssl.off": "ignoré",
    "cfg.pause": "Mettre en pause",
    "cfg.resume": "Reprendre",
    "cfg.delete": "Supprimer",
    "cfg.confirmDelete": "Sûr ? Appuyez encore",

    "ed.addTitle": "Ajouter un site",
    "ed.editTitle": "Modifier : {name}",
    "ed.desc": "Enregistré dans le script dès que vous appuyez sur le bouton ci-dessous.",
    "ed.cancel": "Annuler",
    "ed.name": "Nom court *",
    "ed.namePh": "ex. mon_site",
    "ed.nameHint": "Lettres, chiffres, _ ou - uniquement. C'est ainsi qu'il apparaît dans les alertes.",
    "ed.url": "Adresse du site *",
    "ed.urlHint": "Avec http:// ou https:// devant.",
    "ed.codes": "Codes de réponse qui signifient « en ligne »",
    "ed.codesHint": "Séparés par des virgules. En général, juste 200.",
    "ed.interval": "Vérifier toutes les (minutes)",
    "ed.intervalHint": "Par défaut 10. Pas plus souvent que la vérification automatique ci-dessus. Maximum 1440 (un jour).",
    "ed.expect": "Texte qui doit figurer sur la page (facultatif)",
    "ed.expectPh": "Ex. le nom du site en pied de page",
    "ed.expectHint": "Si la page se charge mais que ce texte manque, le site est considéré hors ligne.",
    "ed.forbid": "Texte qui signifie que la page est cassée (facultatif)",
    "ed.forbidHint": "Séparés par des virgules. Repère les pages avec une base de données morte ou un compte suspendu qui sembleraient normales.",
    "ed.enabled": "Vérifier ce site",
    "ed.ssl": "Vérifier aussi le certificat SSL (recommandé)",
    "ed.redir": "Suivre les redirections (301 / 302)",
    "ed.add": "Ajouter le site",
    "ed.save": "Enregistrer les modifications",
    "ed.invalid": "Saisissez un nom et une adresse commençant par http:// ou https://",
    "ed.savedToast": "« {name} » enregistré.",
    "ed.addedToast": "« {name} » ajouté. Appuyez sur « Vérifier maintenant » pour le tester.",
    "ed.resumedToast": "« {name} » est de nouveau vérifié.",
    "ed.pausedToast": "« {name} » est en pause.",
    "ed.deletedToast": "« {name} » supprimé.",

    "tg.title": "Alertes Telegram",
    "tg.desc": "Le jeton reste caché dans les réglages du script. Il n'est pas dans le code et n'arrive jamais dans le navigateur.",
    "tg.badge.off": "Non configuré",
    "tg.token": "Jeton du bot (de @BotFather)",
    "tg.show": "Afficher",
    "tg.hide": "Masquer",
    "tg.showAria": "Afficher ou masquer le jeton",
    "tg.tokenHint": "Collez le jeton complet reçu de @BotFather.",
    "tg.tokenSaved": "Le jeton est enregistré ({mask}). Laissez vide pour le garder.",
    "tg.chat": "Chat ID (le vôtre ou celui d'un groupe)",
    "tg.chatPh": "ex. 123456789 ou -1001234567890",
    "tg.chatHint": "Envoyez /start au bot avant le premier test, sinon Telegram refusera le message.",
    "tg.noChat": "Le Chat ID manque.",
    "tg.savedToast": "Telegram enregistré. Appuyez sur « Envoyer un test » pour vérifier.",
    "tg.testOk": "Le message de test est arrivé sur Telegram.",

    "mailui.title": "Alertes par e-mail",
    "mailui.desc": "En haut, un court résumé de ce qui s'est passé ; en dessous, les détails techniques. L'historique complet arrive en lien vers votre feuille ou en pièce jointe.",
    "mailui.legendAria": "Ce que signifient les couleurs de l'e-mail",
    "mailui.leg.down": "Hors ligne",
    "mailui.leg.ssl": "Certificat SSL",
    "mailui.leg.content": "Mauvais contenu",
    "mailui.leg.up": "De retour",
    "mailui.enabled": "Envoyer aussi les alertes par e-mail",
    "mailui.hist": "Historique dans l'e-mail",
    "mailui.hist.link": "Lien vers mon Google Sheet (comme le script d'origine)",
    "mailui.hist.attach": "Fichiers CSV en pièce jointe",
    "mailui.hist.both": "Les deux",
    "mailui.hist.noSheet": "Ce script n'est pas dans un Google Sheet, vous recevrez donc les fichiers en pièce jointe.",
    "mailui.to": "À",
    "mailui.toPh": "vous@exemple.fr",
    "mailui.toHint": "Plusieurs adresses séparées par des virgules, 10 au maximum. Vide = adresse de votre compte Google.",
    "mailui.noAddr": "Aucune adresse",
    "mailui.onToast": "Les alertes par e-mail sont activées.",
    "mailui.offToast": "Les alertes par e-mail sont désactivées.",
    "mailui.saveFirst": "Enregistrez d'abord vos modifications, puis envoyez le test.",
    "mailui.testOk": "Test envoyé à {to}.",
    "mailui.testLinked": "Test envoyé à {to}, avec le lien vers votre Google Sheet.",
    "mailui.testOkAtt": { one: "Test envoyé à {to}, avec {n} fichier joint.", other: "Test envoyé à {to}, avec {n} fichiers joints." },

    "calui.title": "Incidents dans Google Agenda",
    "calui.desc": "Chaque panne confirmée devient un bloc rouge qui s'allonge tant que le site est hors ligne et devient vert à son retour.",
    "calui.enabled": "Mettre les incidents dans Google Agenda",
    "calui.which": "Quel calendrier",
    "calui.optDedicated": "Calendrier dédié « Website Monitor — Incidents » (recommandé)",
    "calui.optDefault": "Mon calendrier principal",
    "calui.optCustom": "Un autre calendrier (par ID)",
    "calui.hint": "Le calendrier dédié est créé automatiquement ; vous pouvez le masquer ou lui donner sa propre couleur.",
    "calui.writesTo": "Écrit dans : {name}",
    "calui.id": "ID du calendrier",
    "calui.idHint": "Google Agenda → Paramètres de l'agenda → Intégrer l'agenda → ID de l'agenda.",
    "calui.test": "Créer un événement de test",
    "calui.open": { one: "{n} incident ouvert", other: "{n} incidents ouverts" },
    "calui.needId": "Saisissez l'ID du calendrier ou choisissez une autre option.",
    "calui.onToast": "C'est fait, les incidents vont désormais dans le calendrier.",
    "calui.offToast": "Le calendrier est désactivé.",
    "calui.testOk": "Événement de test ajouté à « {name} » à {t}.",

    "hookui.title": "Webhooks : IFTTT, Make, Zapier, Home Assistant…",
    "hookui.desc": "Envoie chaque alerte à un service d'automatisation. De là, vous touchez téléphones, enceintes connectées, lampes, Slack et des milliers d'applis.",
    "hookui.uses": "Ce que vous pouvez y brancher : IFTTT (appelle votre téléphone ou envoie un SMS), Make et Zapier (ajoutent une ligne à un tableau, envoient un e-mail ou un message dans des milliers d'applis), n8n (automatisations sur votre propre serveur), Home Assistant (passe une lampe au rouge ou l'annonce sur une enceinte connectée), Slack, Google Chat et Discord (un message dans le canal de l'équipe), ntfy (notification sur le téléphone, sans compte). Choisissez le service, collez l'adresse qu'il vous donne et appuyez sur « Envoyer un test ».",
    "hookui.enabled": "Envoyer les alertes aux webhooks",
    "hookui.preset": "Format",
    "hookui.url": "Adresse",
    "hookui.urlPh": "https://…",
    "hookui.saved": "Enregistré ({mask}). Laissez vide pour le garder.",
    "hookui.add": "+ Ajouter un webhook",
    "hookui.remove": "Retirer",
    "hookui.hint": "Les adresses de webhook contiennent des clés secrètes, elles restent donc cachées dans les réglages du script. 10 au maximum.",
    "hookui.secret": "Secret de signature (facultatif)",
    "hookui.secretPh": "au moins 16 caractères",
    "hookui.secretSaved": "Un secret est enregistré. Laissez vide pour le garder, tapez « - » pour le supprimer.",
    "hookui.secretHint": "S'il est défini, chaque requête porte un en-tête X-WM-Signature (HMAC-SHA256) pour que le destinataire vérifie qu'elle vient de vous.",
    "hookui.p.generic": "JSON — Make, Zapier, n8n, Home Assistant",
    "hookui.p.ifttt": "IFTTT (Webhooks)",
    "hookui.p.discord": "Discord",
    "hookui.p.slack": "Slack / Mattermost",
    "hookui.p.gchat": "Google Chat",
    "hookui.p.ntfy": "ntfy — notification sur le téléphone",
    "hookui.onToast": "Webhooks enregistrés.",
    "hookui.testOk": { one: "Le test a atteint {k} webhook sur {n}.", other: "Le test a atteint {k} webhooks sur {n}." },
    "hookui.none": "Aucun webhook pour l'instant.",

    "ch.customhook": "webhook personnalisé",
    "err.cwMethod": "Choisissez POST, PUT ou GET.",
    "err.cwUrl": "L'adresse du webhook personnalisé doit commencer par https://, viser un serveur public et ne peut contenir des champs qu'après le domaine.",
    "err.cwTooLong": "Le modèle est trop long ({n} caractères maximum).",
    "err.cwField": "Champ inconnu : {name}. Utilisez uniquement les champs listés sous le modèle.",
    "err.cwJson": "Le modèle commence comme du JSON mais n'est pas du JSON valide. Vérifiez virgules, guillemets et accolades.",
    "err.cwHeader": "L'en-tête supplémentaire a un nom ou une valeur invalide (lettres, chiffres et tirets ; pas de retour à la ligne).",
    "err.cwNone": "Collez d'abord une adresse de webhook.",
    "err.cwFailed": "Votre webhook n'a pas accepté le test ({detail}). Vérifiez l'adresse et la méthode.",
    "cwui.title": "Webhooks personnalisés",
    "cwui.desc": "Collez n'importe quelle adresse : Website Monitor l'appelle à chaque alerte. Votre API, Node-RED, un script PHP, tout ce qui parle HTTPS.",
    "cwui.enabled": "Utiliser un webhook personnalisé",
    "cwui.url": "Adresse du webhook",
    "cwui.urlPh": "https://votre-serveur.example/hook",
    "cwui.saved": "Enregistrée ({mask}). Laissez vide pour la garder.",
    "cwui.method": "Méthode",
    "cwui.template": "Corps de la requête (facultatif)",
    "cwui.templatePh": "Vide = JSON standard avec toutes les alertes.",
    "cwui.templateHint": "Commence par { ou [ → envoyé en JSON, valeurs échappées automatiquement. Sinon → texte brut. Une requête par site.",
    "cwui.fields": "Champs — touchez pour insérer",
    "cwui.getHint": "GET n'a pas de corps. Mettez les champs dans l'adresse, par ex. ?site={{site}}&status={{status}}.",
    "cwui.header": "En-tête supplémentaire (facultatif)",
    "cwui.headerName": "Nom de l'en-tête, ex. Authorization",
    "cwui.headerValue": "Valeur de l'en-tête, ex. Bearer …",
    "cwui.headerSaved": "Une valeur est enregistrée. Laissez vide pour la garder, tapez « - » pour la supprimer.",
    "cwui.headerHint": "Pour un jeton attendu par votre serveur. La valeur reste cachée dans les paramètres du script.",
    "cwui.signHint": "Signé avec le même secret que les webhooks ci-dessus (X-WM-Signature), s'il est défini.",
    "cwui.onToast": "Webhook personnalisé enregistré.",
    "cwui.testOk": "Le test a atteint votre webhook ({method}).",
    "cwui.advanced": "Avancé",
    "err.cwMax": "Vous pouvez avoir au plus {n} webhooks personnalisés.",
    "err.cwGone": "Ce webhook n'existe plus. Rechargez la page.",
    "err.cwTooBig": "Ce webhook est trop gros pour être enregistré (Google garde 9 Ko maximum par réglage). Raccourcissez le corps.",
    "err.hookTooBig": "La liste des webhooks est trop grosse pour être enregistrée (Google garde 9 Ko maximum par réglage). Retirez-en quelques-uns ou utilisez des adresses plus courtes.",
    "cwui.add": "+ Ajouter un autre webhook",
    "cwui.label": "Nom (facultatif)",
    "cwui.labelPh": "ex. Node-RED, mon API",
    "cwui.delete": "Supprimer",
    "cwui.deleted": "Webhook supprimé.",
    "cwui.unnamed": "Webhook {n}",
    "cwui.empty": "Aucun webhook personnalisé pour l'instant. Ajoutez-en un et collez son adresse.",
    "cwui.unsaved": "Nouveau, pas encore enregistré",
    "cwui.count": "{k} sur {n}",
    "cwui.clearHint": "Tapez « - » pour supprimer l'adresse enregistrée.",
    "cwui.retype": "L'adresse enregistrée est masquée. Recollez l'adresse complète, puis ajoutez-y les champs.",
    "ch.discord": "Discord",
    "err.dcUrl": "Ce n'est pas un webhook de salon Discord. Il ressemble à https://discord.com/api/webhooks/123…/abc…",
    "err.dcNone": "Collez d'abord l'adresse du webhook Discord.",
    "err.dcMentionId": "L'ID du rôle ou de l'utilisateur fait 17 à 20 chiffres. Dans Discord : Paramètres → Avancés → Mode développeur, puis clic droit → Copier l'identifiant.",
    "err.dcThread": "L'ID du fil fait 17 à 20 chiffres.",
    "err.dcFailed": "Discord n'a pas accepté le test ({detail}).",
    "dc.f.status": "État",
    "dc.f.http": "Code HTTP",
    "dc.f.ms": "Réponse",
    "dc.f.down": "Hors ligne pendant",
    "dc.f.advice": "Que faire",
    "dcui.title": "Discord",
    "dcui.desc": "Des alertes colorées directement dans un salon Discord, avec une mention quand quelque chose casse.",
    "dcui.enabled": "Envoyer les alertes sur Discord",
    "dcui.silent": "Les rétablissements arrivent en silence",
    "dcui.url": "Adresse du webhook du salon",
    "dcui.urlPh": "https://discord.com/api/webhooks/…",
    "dcui.howTo": "Discord → paramètres du salon → Intégrations → Webhooks → Nouveau webhook → Copier l'URL.",
    "dcui.saved": "Enregistrée ({mask}). Laissez vide pour la garder.",
    "dcui.mention": "Mentionner en cas de problème",
    "dcui.m.none": "Personne",
    "dcui.m.here": "@here",
    "dcui.m.everyone": "@everyone",
    "dcui.m.role": "Un rôle",
    "dcui.m.user": "Une personne",
    "dcui.mentionId": "ID du rôle ou de l'utilisateur",
    "dcui.mentionHint": "Seuls les problèmes mentionnent. Jamais les rétablissements ni les tests.",
    "dcui.thread": "ID du fil (facultatif)",
    "dcui.threadHint": "Requis pour les salons forum ; sinon laissez vide.",
    "dcui.dupHint": "Cette adresse figure aussi dans la liste des webhooks. Elle n'est envoyée qu'une fois, d'ici.",
    "dcui.onToast": "Discord enregistré.",
    "dcui.testOk": "Le test est arrivé sur Discord.",
    "gcui.title": "Google Chat",
    "gcui.desc": "Alertes dans un espace Google Chat. La panne et le retour de chaque site arrivent dans le même fil.",
    "gcui.enabled": "Envoyer les alertes sur Google Chat",
    "gcui.thread": "Chaque site dans son propre fil",
    "gcui.url": "Adresse du webhook de l'espace",
    "gcui.urlPh": "https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "gcui.howTo": "Google Chat sur ordinateur → votre espace → la flèche à côté du nom → Applications et intégrations → Ajouter des webhooks → Enregistrer → Copier le lien.",
    "gcui.workspace": "Fonctionne seulement avec Google Workspace Business ou Enterprise. Sur un compte Gmail ordinaire, le bouton « Ajouter des webhooks » n'existe pas.",
    "gcui.saved": "Enregistrée ({mask}). Laissez vide pour la garder.",
    "gcui.dupHint": "Cette adresse est aussi dans la liste des webhooks. Elle part une seule fois, d'ici.",
    "gcui.onToast": "Google Chat enregistré.",
    "gcui.testOk": "Le test est arrivé dans Google Chat.",
    "err.gcUrl": "Ce n'est pas un webhook Google Chat. Il devrait ressembler à ceci : https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "err.gcNone": "Collez d'abord l'adresse du webhook Google Chat.",
    "err.gcFailed": "Google Chat n'a pas accepté le test ({detail}).",
    "mon.legend": "Intervalle de vérification",
    "mon.m1": "1 minute",
    "mon.m5": "5 minutes",
    "mon.m10": "10 minutes",
    "mon.intervalHint": "Plus vous vérifiez souvent, plus vous savez vite, mais Google ne donne que 90 minutes d'exécution par jour. Website Monitor répartit ce temps lui-même pour ne jamais s'arrêter.",
    "mon.timeout": "Délai de réponse en secondes",
    "mon.timeoutHint": "Combien de temps attendre la réponse du site. Entre 1 et 30. Un site qui ne répond pas à temps est compté en panne.",
    "mon.retries": "Revérifications de confirmation",
    "mon.retriesHint": "Combien de vérifications en plus après le premier échec avant d'envoyer l'alerte. Entre 0 et 5. Zéro = alerte dès le premier échec.",
    "mon.save": "Enregistrer les réglages",
    "mon.savedToast": "Réglages de vérification enregistrés.",
    "grp.nav": "Sections des paramètres",
    "grp.sites": "Sites",
    "grp.sitesD": "Ce que Website Monitor surveille.",
    "grp.when": "Vérification",
    "grp.whenD": "Quand les vérifications ont lieu.",
    "grp.alerts": "Alertes",
    "grp.alertsD": "Où vous apprenez les problèmes. Activez-en autant que vous voulez.",
    "grp.history": "Historique",
    "grp.historyD": "Chaque incident, gardé dans votre agenda.",
    "grp.care": "Maintenance",
    "grp.careD": "Sauvegarde, réinitialisation et soutien.",
    "hero.ok": "Tout fonctionne",
    "hero.bad": "Quelque chose demande votre attention",
    "hero.idle": "La vérification automatique est désactivée",
    "hero.empty": "Rien à surveiller pour l'instant",
    "hero.emptySub": "Ajoutez votre premier site dans les paramètres.",
    "grp.sitesT": "Ce que vous surveillez",
    "grp.whenT": "Quand ça vérifie",
    "grp.alertsT": "Où partent les alertes",
    "grp.historyT": "Historique des incidents",
    "grp.careT": "Maintenance",
    "hero.sub": "{a} sur {b} sites en ligne · {meta}",

    "trg.title": "Vérification automatique",
    "trg.desc": "Démarrez ou arrêtez la vérification et choisissez sa fréquence, combien de temps elle attend une réponse et combien de fois elle confirme une panne.",
    "trg.summary": "Intervalle : {n} min · Délai : {s} s · Revérifications avant une alerte : {r} · Utilisé ces dernières 24 h : {u} sur {b} min",
    "trg.quick": "Ouvrir les réglages rapides sur une page séparée",
    "set.err.interval": "Choisis un intervalle de vérification : {list} minutes.",
    "set.err.timeout": "Le délai doit être un nombre entier entre {a} et {b} secondes.",
    "set.err.retries": "Les revérifications doivent être un nombre entier entre {a} et {b}.",
    "trg.start": "Lancer la vérification automatique",
    "trg.stop": "Arrêter la vérification automatique",
    "trg.onToast": "La vérification automatique est activée.",
    "trg.offToast": "La vérification automatique est arrêtée. Vous ne recevrez plus d'alertes.",

    "bk.title": "Sauvegarde",
    "bk.desc": "Enregistrez la liste des sites en texte JSON, ou remettez-la en place.",
    "bk.copy": "Copier la liste",
    "bk.paste": "Coller une liste",
    "bk.apply": "Remplacer la liste par celle-ci",
    "bk.copied": "Liste copiée. Collez-la en lieu sûr comme sauvegarde.",
    "bk.shown": "La liste est dans le champ ci-dessous. Copiez-la depuis là.",
    "bk.empty": "Le champ est vide. Collez une liste copiée auparavant.",
    "bk.notArray": "il faut une liste entre crochets [ ... ].",
    "bk.applied": { one: "Nouvelle liste en place : {n} site.", other: "Nouvelle liste en place : {n} sites." },
    "bk.invalid": "Ce texte n'est pas une liste valide : {msg}",

    "don.title": "Website Monitor vous plaît ?",
    "don.body": "Gratuit, sans pub, et construit par une seule personne à Tulcea sur son temps libre. S'il vous a évité une mauvaise nuit, un café le garde en vie.",
    "don.btn": "Faire un don avec PayPal",
    "don.note": "Ouvre PayPal dans un nouvel onglet. Carte ou compte PayPal, n'importe quel montant.",
    "don.made": "Fait avec soin à Tulcea, Roumanie",

    "fold.switch": "Replier les services éteints",

    "fold.hint": "Un service éteint n'affiche que son nom et un bouton pour l'ouvrir. Ceux qui sont allumés restent visibles.",

    "fold.open": "Ouvrir",

    "fold.close": "Replier",

    "about.title": "À propos de l'auteur",

    "about.lead": "Călin Cătălin Alexandru (z3r001) est architecte système et programmeur autodidacte à Tulcea, en Roumanie, avec plus de 20 ans dans les réseaux, la sécurité informatique et le spectre radio.",

    "about.p1": "Il écrit en C, C++, Python, PHP et JavaScript sous Linux, Windows et macOS. Il s'intéresse plus à la mécanique derrière qu'aux boutons devant : comment circulent les données, où quelque chose peut casser et comment l'éviter.",

    "about.p2": "Website Monitor est né de son propre besoin : savoir le premier quand ses sites tombent, sans serveur et sans abonnement. Chaque version a été essayée sur de vraies pannes, pas seulement sur le papier.",

    "about.motto": "« La tactique sans stratégie est le bruit avant la défaite. » — Sun Tzu",

    "about.more": "Lire la suite",

    "about.less": "Afficher moins",

    "rst.title": "Réinitialiser les compteurs",
    "rst.desc": "Vide les compteurs d'erreurs, les statistiques quotidiennes et la mémoire des incidents. La feuille de calcul reste intacte.",
    "rst.btn": "Réinitialiser les compteurs",
    "rst.confirm": "Sûr ? Appuyez encore dans les 4 secondes",
    "rst.done": "Compteurs vidés."
  }
};

// ===== i18n/hu.gs =====
// Website Monitor — Magyar
// Szerző: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)
(globalThis.WM_I18N = globalThis.WM_I18N || {}).hu = {
  meta: { name: "Magyar", plural: "one_other", dec: "," },
  strings: {
    "app.title": "Website Monitor — Irányítópult",
    "web.denied.title": "Hozzáférés megtagadva",
    "web.denied.body": "Hozzáférés megtagadva. Ez az irányítópult privát.",
    "menu.open": "Irányítópult megnyitása",
    "menu.run": "Minden oldal ellenőrzése most",
    "menu.trigger": "Automatikus ellenőrzés indítása",

    "err.TIMEOUT.label": "Nem válaszol időben",
    "err.TIMEOUT.plain": "A szerver nem válaszolt időben. A látogatók egy végtelenül töltődő oldalt látnak.",
    "err.TIMEOUT.advice": "Nézd meg, nincs-e túlterhelve vagy leállítva a szerver. Ha tárhelyszolgáltatónál fut, nézd meg az állapotoldalukat.",
    "err.DNS_FAILED.label": "A domain nem található",
    "err.DNS_FAILED.plain": "Az oldal címe sehová sem vezet. A látogatók azt látják: „a webhely nem érhető el”.",
    "err.DNS_FAILED.advice": "Ellenőrizd, hogy nem járt-e le a domain, és jók-e a DNS-rekordok a regisztrátornál.",
    "err.CERT_INVALID.label": "Érvénytelen SSL-tanúsítvány",
    "err.CERT_INVALID.plain": "Az oldal működik, de a biztonsági tanúsítványa lejárt vagy hibás. A böngészők piros figyelmeztetést mutatnak, ami elriasztja a látogatókat.",
    "err.CERT_INVALID.advice": "Újítsd meg a tanúsítványt (Let's Encrypt, Cloudflare vagy tárhely), és figyelj, hogy pontosan ezt a domaint fedje le.",
    "err.CONNECTION_REFUSED.label": "A szerver elutasítja a kapcsolatot",
    "err.CONNECTION_REFUSED.plain": "A szerver ott van, de mindenki előtt bezárja az ajtót. Általában leállt a webszolgáltatás.",
    "err.CONNECTION_REFUSED.advice": "Indítsd újra a webszervert (Apache/Nginx), vagy nézd meg a tűzfalat.",
    "err.HTTP_ERROR.label": "A szerver hibával válaszol",
    "err.HTTP_ERROR.plain": "A szerver válaszol, de az oldal helyett hibakóddal.",
    "err.HTTP_ERROR.advice": "Nézd meg a szerver vagy az alkalmazás naplóit (PHP, adatbázis).",
    "err.CONTENT_MISMATCH.label": "Rossz oldal",
    "err.CONTENT_MISMATCH.plain": "Az oldal betöltődik, de a tartalom nem stimmel: hiányzik a várt szöveg, vagy hibaüzenet jelenik meg.",
    "err.CONTENT_MISMATCH.advice": "Nyisd meg az oldalt böngészőben. Leggyakrabban leállt az adatbázis, vagy fel van függesztve a tárhelyfiók.",
    "err.UNKNOWN.label": "Ismeretlen hiba",
    "err.UNKNOWN.plain": "Az oldalt nem sikerült ellenőrizni, és nem világos, miért.",
    "err.UNKNOWN.advice": "Nyisd meg magad az oldalt, és nézd át a naplókat.",

    "http.none": "nincs válasz",
    "http.ok": "OK",
    "http.server": "szerverhiba",
    "http.client": "kéréshiba",
    "http.301": "véglegesen áthelyezve",
    "http.302": "ideiglenes átirányítás",
    "http.400": "hibás kérés",
    "http.401": "bejelentkezés szükséges",
    "http.403": "hozzáférés megtiltva",
    "http.404": "az oldal nem található",
    "http.408": "a kérés ideje lejárt",
    "http.429": "túl sok kérés, a szerver korlátoz",
    "http.500": "belső szerverhiba",
    "http.502": "hibás átjáró, a mögötte lévő szerver nem válaszol",
    "http.503": "a szolgáltatás nem érhető el, túlterhelt vagy karbantartás alatt",
    "http.504": "átjáró-időtúllépés",
    "http.520": "Cloudflare: ismeretlen hiba a szervertől",
    "http.521": "Cloudflare: a szerver leállt",
    "http.522": "Cloudflare: a kapcsolat időtúllépése",
    "http.523": "Cloudflare: a szerver elérhetetlen",
    "http.524": "Cloudflare: a szerver túl sokáig válaszolt",
    "http.525": "Cloudflare: sikertelen SSL-kézfogás",
    "http.526": "Cloudflare: érvénytelen tanúsítvány a szerveren",

    "u.second": { one: "{n} másodperc", other: "{n} másodperc" },
    "u.minute": { one: "{n} perc", other: "{n} perc" },
    "u.hour": { one: "{n} óra", other: "{n} óra" },
    "u.day": { one: "{n} nap", other: "{n} nap" },
    "dur.and": "{a} {b}",
    "dur.secDec": "{n} másodperc",

    "status.up": "Működik",
    "status.down": "Leállt",
    "status.ssl": "Működik, de érvénytelen tanúsítvánnyal",
    "status.content": "Betöltődik, de rossz tartalmat mutat",
    "head.up": "{name} újra működik",
    "head.down": "{name} leállt",
    "head.ssl": "{name}: gond van az SSL-tanúsítvánnyal",
    "head.content": "{name}: az oldal rossz tartalmat mutat",
    "reason.upAfter": "{d} volt leállva. A látogatók újra használhatják.",
    "reason.up": "A látogatók újra használhatják.",
    "reason.http": "A szerver {code} hibával válaszol. A látogatók nem látják az oldalt.",
    "since.down": "Leállt ekkor:",
    "since.issue": "Gond van ekkor óta:",
    "alert.sinceFor": "{since} {t}, vagyis már {d}",
    "alert.recoveredAt": "Újra működik ekkortól: {t}",
    "alert.between": "{a} és {b} között.",
    "alert.nowResponse": "Most így válaszol: {code}, {ms} alatt",
    "alert.batch": "kötegben mérve",
    "alert.whatToDo": "Mit tehetsz: {advice}",
    "alert.code": "kód: {code}",
    "alert.nDown": { one: "{n} oldal leállt", other: "{n} oldal leállt" },
    "alert.nUp": { one: "{n} újra működik", other: "{n} újra működik" },
    "common.serverTime": "Szerveridő: {t}",

    "tg.test.title": "A Telegram csatlakoztatva",
    "tg.test.body": "Mostantól itt kapsz értesítést, amikor egy oldal leáll, és amikor visszajön.",

    "mail.label.down": "LEÁLLT",
    "mail.label.ssl": "SSL-TANÚSÍTVÁNY",
    "mail.label.content": "ROSSZ TARTALOM",
    "mail.label.up": "ÚJRA MŰKÖDIK",
    "mail.label.info": "INFÓ",
    "mail.lead.bad": { one: "Figyelem: az egyik oldalad gondban van. Íme, mi történik.", other: "Figyelem: {n} oldalad gondban van. Íme, mi történik." },
    "mail.lead.good": { one: "Jó hír: minden visszaállt a rendes kerékvágásba.", other: "Jó hír: mind a(z) {n} oldal újra rendben van." },
    "mail.lead.mixed": "Vegyes hírek: {n} még gondban van, {m} helyreállt. A legsúlyosabbak vannak felül.",
    "mail.s.downFor": "Leállva már",
    "mail.s.wasDown": "Ennyit állt",
    "mail.s.response": "Válasz",
    "mail.s.uptime": "7 napos rendelkezésre állás",
    "mail.strip.title": "Az elmúlt 30 nap",
    "mail.strip.ago": "30 napja",
    "mail.strip.today": "Ma",
    "mail.strip.noData": "nincs adat",
    "mail.details": "MŰSZAKI RÉSZLETEK",
    "mail.r.address": "Cím",
    "mail.r.status": "Állapot",
    "mail.r.http": "HTTP-kód",
    "mail.r.response": "Válaszidő",
    "mail.r.downExact": "A leállás pontos hossza",
    "mail.r.unreported": "Időben nem jelzett leállás",
    "mail.r.type": "A probléma fajtája",
    "mail.r.internal": "Belső kód",
    "mail.r.message": "Műszaki üzenet",
    "mail.r.failures": "Hibák egymás után",
    "mail.r.advice": "Mit tehetsz",
    "mail.r.uptime7": "Rendelkezésre állás, elmúlt 7 nap",
    "mail.r.interval": "Ellenőrizve ennyi időnként",
    "mail.r.ssl": "SSL-tanúsítvány ellenőrzése",
    "mail.v.uptime7": "{pct}% ({total} ellenőrzésből {ok} sikeres)",
    "mail.v.on": "be",
    "mail.v.off": "ki",
    "mail.footer": "Küldte: Website Monitor · szerveridő {t}",
    "mail.subj.upAfter": "{name} újra működik {d} után",
    "mail.att.none": "Még nincs csatolható előzmény.",
    "mail.att.off": "Az előzmények csatolása ki van kapcsolva a beállításokban.",
    "mail.att.full": "a teljes ellenőrzési előzmény ({n} sor{zip})",
    "mail.att.zip": ", ZIP-be tömörítve, mert nagy",
    "mail.att.daily": "a napi rendelkezésre állási összesítő ({n} oldal-nap)",
    "mail.att.note": "Csatolva: {list}. Mindkettő közvetlenül megnyílik Excelben vagy a Google Táblázatokban.",
    "mail.att.and": " és ",
    "mail.sheet.open": "Megnyitás a Google Táblázatokban",
    "mail.sheet.note": "Minden ellenőrzés, élőben, a Google-táblázatodban",
    "mail.att.failed": "(Az előzményeket most nem sikerült csatolni.)",
    "mail.test.subject": "Website Monitor: a teszt sikerült",
    "mail.test.title": "A riasztó e-mailek működnek",
    "mail.test.body": "Lent látod, hogyan néz ki minden riasztástípus. Csak példák: az oldalaid rendben vannak.",
    "mail.test.pre": "A teszt sikerült. Így néznek ki a riasztásaid.",
    "mail.test.lead": "Szia! Ez csak egy teszt, semmi sem romlott el. Azért kapod, hogy lásd, milyen lesz egy igazi riasztás.",

    "csv.h.time": "Dátum és idő",
    "csv.h.site": "Oldal",
    "csv.h.status": "Állapot",
    "csv.h.http": "HTTP-kód",
    "csv.h.ms": "Válaszidő (ms)",
    "csv.h.type": "A probléma fajtája",
    "csv.h.details": "Részletek",
    "csv.h.retry": "Megerősítési lépés",
    "csv.h.alert": "Riasztás elküldve",
    "csv.d.site": "Oldal",
    "csv.d.day": "Nap",
    "csv.d.checks": "Ellenőrzések",
    "csv.d.ok": "Sikeres",
    "csv.d.pct": "Rendelkezésre állás %",
    "csv.up": "MŰKÖDIK",
    "csv.down": "LEÁLLT",
    "csv.yes": "IGEN",
    "csv.no": "NEM",
    "csv.retry": "Újraellenőrzés {n}",

    "cal.desc": "A Website Monitor által automatikusan észlelt leállások.",
    "cal.pending": "(az első leálláskor jön létre)",
    "cal.t.down": "LEÁLLT · {name}",
    "cal.t.up": "MEGOLDVA · {name} · {d}",
    "cal.t.test": "TESZT · Website Monitor",
    "cal.l.site": "Oldal: {v}",
    "cal.l.url": "URL: {v}",
    "cal.l.start": "A leállás kezdete: {v}",
    "cal.l.back": "Újra működik: {v}",
    "cal.l.total": "Teljes hossz: {v}",
    "cal.l.firstOk": "Első jó válasz: {code}, {ms} alatt",
    "cal.l.what": "Mi történik: {v}",
    "cal.l.http": "HTTP-kód: {v}",
    "cal.l.advice": "Mit tehetsz: {v}",
    "cal.l.detail": "Részlet: {v}",
    "cal.l.failures": "Hibák egymás után: {v}",
    "cal.l.lastCheck": "Utolsó ellenőrzés: {v}",
    "cal.test.l1": "Tesztesemény a Website Monitor irányítópultjáról.",
    "cal.test.l2": "Ha látod, a valódi leállások pontosan ebbe a naptárba kerülnek. Nyugodtan törölheted.",

    "hook.test.title": "Webhook csatlakoztatva",
    "hook.test.body": "Mostantól a Website Monitor ide is elküldi a riasztásait.",

    "err.access": "Hozzáférés megtagadva. Az irányítópultot csak a szkript tulajdonosa használhatja.",
    "err.targetsArray": "Az oldallistának listának kell lennie.",
    "err.targetInvalid": "Érvénytelen beállítások ehhez: „{name}”. Ellenőrizd a nevet és a nyilvános címet (http/https).",
    "err.targetDuplicate": "Már van „{name}” nevű oldal. Használj egyedi neveket.",
    "err.targetNotFound": "„{name}” nincs a listában.",
    "err.tgBoth": "A bot tokenje és a Chat ID is kell.",
    "err.tgToken": "A bot tokenje nem tűnik jónak (formája: 123456789:ABCdef...).",
    "err.tgChat": "A Chat ID-nak számnak kell lennie, pl. 123456789 vagy -100...",
    "err.tgNotConfigured": "Előbb mentsd el a bot tokenjét és a Chat ID-t.",
    "err.tgRejected": "A Telegram elutasította az üzenetet. Nézd meg, küldtél-e /start-ot a botnak, és jó-e az ID.",
    "err.mailInvalid": "„{addr}” nem tűnik érvényes e-mail-címnek.",
    "err.mailMax": "Legfeljebb {n} címzett. A Google korlátozza, hány e-mailt küldhet egy szkript naponta.",
    "err.mailNone": "Adj meg legalább egy e-mail-címet.",
    "err.mailSaveFirst": "Előbb ments el legalább egy e-mail-címet.",
    "err.mailFailed": "Az e-mail nem ment el. Ellenőrizd a címet vagy a Google napi keretét (lásd: Executions a szerkesztőben).",
    "err.calCustomMissing": "Az egyéni naptár azonosítója hiányzik vagy hibás.",
    "err.calNotFound": "A(z) „{id}” naptár nem létezik, vagy nincs hozzá hozzáférésed.",
    "err.calIdInvalid": "Érvénytelen naptárazonosító. A Google Naptár → Naptárbeállítások → Naptár integrálása részben találod.",
    "err.calNotEnabled": "Előbb kapcsold be és mentsd el a naptárnaplót.",
    "err.busy": "Épp fut egy másik ellenőrzés. Próbáld újra pár másodperc múlva.",
    "err.hookUrl": "A webhook címének https://-sel kell kezdődnie, és nyilvános szerverre kell mutatnia.",
    "err.hookNtfy": "Az ntfy-hoz a téma teljes címét add meg, pl. https://ntfy.sh/riasztasaim.",
    "err.hookMax": "Legfeljebb {n} webhook.",
    "err.hookNone": "Előbb adj meg legalább egy webhookcímet.",
    "err.hookSecret": "Az aláíró titoknak legalább 16 karakteresnek kell lennie, vagy maradjon üres.",
    "err.hookFailed": "Egyik webhook sem fogadta el a tesztet ({detail}). Ellenőrizd a címet.",

    "ui.loading": "Betöltés...",
    "ui.updatedAt": "Frissítve: {t}",
    "ui.navAria": "Fő részek",
    "ui.tab.dashboard": "Irányítópult",
    "ui.tab.settings": "Beállítások",
    "ui.auto.title": "Az irányítópult percenként magától frissül",
    "ui.auto.off": "Auto: ki",
    "ui.auto.on": "Auto: percenként",
    "ui.auto.toast": "Az irányítópult mostantól percenként magától frissül.",
    "ui.theme.aria": "Váltás sötét és világos téma között",
    "ui.theme.dark": "Téma: sötét",
    "ui.theme.light": "Téma: világos",
    "ui.lang.aria": "Nyelv",
    "ui.lang.toast": "Nyelv módosítva.",
    "ui.refresh": "Frissítés",
    "ui.runNow": "Ellenőrzés most",
    "ui.busy.loading": "Betöltés...",
    "ui.busy.checking": "Ellenőrzés...",
    "ui.busy.saving": "Mentés...",
    "ui.busy.sending": "Küldés...",
    "ui.busy.creating": "Létrehozás...",
    "ui.busy.applying": "Alkalmazás...",
    "ui.busy.resetting": "Nullázás...",
    "ui.busy.verifying": "Hozzáférés ellenőrzése...",
    "ui.toast.allChecked": "Minden oldal ellenőrizve.",
    "ui.toast.loadFail": "Nem sikerült betölteni az adatokat: {msg}",
    "ui.common.save": "Mentés",
    "ui.common.sendTest": "Teszt küldése",
    "ui.common.off": "Kikapcsolva",
    "ui.common.active": "Aktív",
    "ui.common.error": "Hiba",

    "kpi.uptime.label": "Rendelkezésre állás · 7 nap",
    "kpi.uptime.meta0": "Minden aktív oldal",
    "kpi.uptime.checks": { one: "{n} ellenőrzés az elmúlt 7 napban", other: "{n} ellenőrzés az elmúlt 7 napban" },
    "kpi.uptime.none": "Az első ellenőrzések után jelenik meg",
    "kpi.online.label": "Működő oldalak",
    "kpi.online.problems": { one: "{n} oldallal gond van", other: "{n} oldallal gond van" },
    "kpi.online.allPaused": "mind működik · {n} szüneteltetve",
    "kpi.online.all": "mind működik",
    "kpi.lat.label": "Átlagos válaszidő",
    "kpi.lat.meta0": "Mennyit vár egy látogató az első bájtra",
    "kpi.lat.range": "leggyorsabb {a} ms · leglassabb {b} ms",
    "kpi.lat.none": "Nyomd meg az „Ellenőrzés most” gombot a méréshez",
    "kpi.eng.label": "Automatikus ellenőrzés",
    "kpi.eng.on": "Be",
    "kpi.eng.off": "Ki",
    "kpi.eng.channels": "Riasztások: {list}",
    "kpi.eng.none": "Nincs beállított riasztás: nem fogod tudni, ha egy oldal leáll!",
    "ch.telegram": "Telegram",
    "ch.email": "e-mail",
    "ch.webhook": "webhookok",
    "ch.calendar": "Naptár",

    "chart.title": "Válaszidő, ellenőrzésről ellenőrzésre",
    "chart.desc": "Vidd fölé az egeret, vagy koppints a grafikonra. Piros pont = leállt, sárga pont = lassú (1,5 másodperc felett).",
    "chart.filterAria": "Grafikon szűrése oldal szerint",
    "chart.aria": "A válaszidő grafikonja",
    "chart.all": "Minden oldal",
    "chart.empty": "Nyomd meg az „Ellenőrzés most” gombot az első pontokért.",
    "chart.summary": "Amit a grafikon mutat, pontról pontra: {list}.",
    "chart.up": "működik",
    "chart.down": "leállt",
    "chart.code": "kód {code} · {ms} ms",

    "sites.title": "Az oldalaid",
    "sites.desc": "Hogy áll most minden oldal, és hogyan működött az elmúlt 7 napban.",
    "sites.add": "+ Oldal hozzáadása",
    "sites.empty": "Még nincs oldal. Nyomd meg a „+ Oldal hozzáadása” gombot az elsőhöz.",
    "badge.paused": "Szüneteltetve",
    "badge.down": "Leállt",
    "badge.ssl": "SSL-gond",
    "badge.content": "Rossz tartalom",
    "badge.up": "Működik",
    "badge.unchecked": "Nincs ellenőrizve",
    "m.code": "Kód",
    "m.response": "Válasz",
    "m.days7": "7 nap",
    "m.every": "Időköz",
    "m.everyVal": "{n} perc",
    "card.reason": "{label} · {t} óta",
    "tag.sslOn": "SSL ellenőrizve",
    "tag.sslOff": "SSL figyelmen kívül",
    "tag.redirOn": "Követi az átirányítást",
    "tag.redirOff": "Nincs átirányítás",
    "tag.content": "Tartalmat ellenőriz",
    "tag.calendar": "Leállás a naptárban",
    "tag.failsRow": { one: "{n} hiba egymás után", other: "{n} hiba egymás után" },
    "tag.failOf": "{m}-ből {n}. hiba a riasztásig",
    "card.last": "Utolsó ellenőrzés: {t}",
    "card.never": "Még nincs ellenőrizve",
    "card.check": "Ellenőrzés",
    "card.edit": "Szerkesztés",
    "card.checkedToast": "„{name}” ellenőrizve.",

    "log.title": "Legutóbbi ellenőrzések",
    "log.desc": "A táblázat utolsó 30 sora, legújabb felül.",
    "log.h.when": "Mikor",
    "log.h.site": "Oldal",
    "log.h.status": "Állapot",
    "log.h.code": "Kód",
    "log.h.resp": "Válasz",
    "log.h.what": "Mi történt",
    "log.h.alert": "Riasztás",
    "log.empty": "Még nincs sor. A napló csak akkor íródik, ha a szkript Google-táblázathoz van kötve.",
    "log.ok": "Minden rendben",
    "log.sent": "Elküldve",

    "cfg.sites.title": "Oldalak",
    "cfg.sites.desc": "Bármelyik oldalt szüneteltetheted, szerkesztheted vagy törölheted.",
    "cfg.sites.new": "+ Új oldal",
    "cfg.sites.empty": "A lista üres. Az alábbi űrlappal adhatsz hozzá oldalt.",
    "cfg.sub": "{url} · {n} percenként · SSL {ssl}",
    "cfg.ssl.on": "ellenőrizve",
    "cfg.ssl.off": "figyelmen kívül",
    "cfg.pause": "Szüneteltetés",
    "cfg.resume": "Folytatás",
    "cfg.delete": "Törlés",
    "cfg.confirmDelete": "Biztos? Nyomd meg újra",

    "ed.addTitle": "Oldal hozzáadása",
    "ed.editTitle": "Szerkesztés: {name}",
    "ed.desc": "Abban a pillanatban mentődik a szkriptbe, ahogy megnyomod a lenti gombot.",
    "ed.cancel": "Mégse",
    "ed.name": "Rövid név *",
    "ed.namePh": "pl. az_oldalam",
    "ed.nameHint": "Csak betűk, számok, _ vagy -. Így jelenik meg a riasztásokban.",
    "ed.url": "Az oldal címe *",
    "ed.urlHint": "Elején http:// vagy https://.",
    "ed.codes": "Válaszkódok, amelyek azt jelentik: „működik”",
    "ed.codesHint": "Vesszővel elválasztva. Általában csak 200.",
    "ed.interval": "Ellenőrzés ennyi percenként",
    "ed.intervalHint": "Alapértelmezés 10. Nem lehet gyakoribb a fenti automatikus ellenőrzésnél. Legfeljebb 1440 (egy nap).",
    "ed.expect": "Szöveg, aminek szerepelnie kell az oldalon (nem kötelező)",
    "ed.expectPh": "Pl. az oldal neve a láblécben",
    "ed.expectHint": "Ha az oldal betöltődik, de ez a szöveg hiányzik, leálltnak számít.",
    "ed.forbid": "Szöveg, ami hibás oldalt jelent (nem kötelező)",
    "ed.forbidHint": "Vesszővel elválasztva. Elkapja a halott adatbázisú vagy felfüggesztett fiókú oldalakat, amelyek egyébként rendben lévőnek tűnnének.",
    "ed.enabled": "Ennek az oldalnak az ellenőrzése",
    "ed.ssl": "Az SSL-tanúsítvány ellenőrzése is (ajánlott)",
    "ed.redir": "Átirányítások követése (301 / 302)",
    "ed.add": "Oldal hozzáadása",
    "ed.save": "Módosítások mentése",
    "ed.invalid": "Adj meg egy nevet és egy http://-vel vagy https://-sel kezdődő címet",
    "ed.savedToast": "„{name}” elmentve.",
    "ed.addedToast": "„{name}” hozzáadva. Nyomd meg az „Ellenőrzés most” gombot a teszthez.",
    "ed.resumedToast": "„{name}” ellenőrzése folytatódik.",
    "ed.pausedToast": "„{name}” szüneteltetve.",
    "ed.deletedToast": "„{name}” törölve.",

    "tg.title": "Telegram-riasztások",
    "tg.desc": "A token rejtve marad a szkript beállításaiban. Nincs a kódban, és sosem jut el a böngészőbe.",
    "tg.badge.off": "Nincs beállítva",
    "tg.token": "Bot token (a @BotFathertől)",
    "tg.show": "Mutat",
    "tg.hide": "Elrejt",
    "tg.showAria": "Token megjelenítése vagy elrejtése",
    "tg.tokenHint": "Illeszd be a @BotFathertől kapott teljes tokent.",
    "tg.tokenSaved": "A token el van mentve ({mask}). Hagyd üresen, ha megtartanád.",
    "tg.chat": "Chat ID (a tiéd vagy egy csoporté)",
    "tg.chatPh": "pl. 123456789 vagy -1001234567890",
    "tg.chatHint": "Az első teszt előtt küldj /start-ot a botnak, különben a Telegram elutasítja az üzenetet.",
    "tg.noChat": "Hiányzik a Chat ID.",
    "tg.savedToast": "Telegram elmentve. Nyomd meg a „Teszt küldése” gombot az ellenőrzéshez.",
    "tg.testOk": "A tesztüzenet megérkezett a Telegramra.",

    "mailui.title": "E-mail-riasztások",
    "mailui.desc": "Felül röviden, mi történt, alatta a műszaki részletek. A teljes előzmény hivatkozásként a táblázatodra vagy csatolmányként érkezik.",
    "mailui.legendAria": "Mit jelentenek az e-mail színei",
    "mailui.leg.down": "Leállt",
    "mailui.leg.ssl": "SSL-tanúsítvány",
    "mailui.leg.content": "Rossz tartalom",
    "mailui.leg.up": "Újra működik",
    "mailui.enabled": "Riasztások küldése e-mailben is",
    "mailui.hist": "Előzmények az e-mailben",
    "mailui.hist.link": "Hivatkozás a Google-táblázatomra (mint az eredeti szkriptben)",
    "mailui.hist.attach": "Csatolt CSV-fájlok",
    "mailui.hist.both": "Mindkettő",
    "mailui.hist.noSheet": "Ez a szkript nincs Google-táblázatban, ezért a fájlokat csatolva kapod.",
    "mailui.to": "Címzett",
    "mailui.toPh": "te@pelda.hu",
    "mailui.toHint": "Több cím vesszővel elválasztva, legfeljebb 10. Üres = a Google-fiókod címe.",
    "mailui.noAddr": "Nincs cím",
    "mailui.onToast": "Az e-mail-riasztások bekapcsolva.",
    "mailui.offToast": "Az e-mail-riasztások kikapcsolva.",
    "mailui.saveFirst": "Előbb mentsd a módosításokat, aztán küldd a tesztet.",
    "mailui.testOk": "Teszt elküldve ide: {to}.",
    "mailui.testLinked": "Teszt elküldve ide: {to}, a Google-táblázatod hivatkozásával.",
    "mailui.testOkAtt": { one: "Teszt elküldve ide: {to}, {n} csatolt fájllal.", other: "Teszt elküldve ide: {to}, {n} csatolt fájllal." },

    "calui.title": "Leállások a Google Naptárban",
    "calui.desc": "Minden megerősített leállás piros blokk lesz, ami nő, amíg az oldal áll, és zöldre vált, amikor visszajön.",
    "calui.enabled": "Leállások beírása a Google Naptárba",
    "calui.which": "Melyik naptár",
    "calui.optDedicated": "Külön „Website Monitor — Incidents” naptár (ajánlott)",
    "calui.optDefault": "A fő naptáram",
    "calui.optCustom": "Másik naptár (azonosító alapján)",
    "calui.hint": "A külön naptár automatikusan létrejön; elrejtheted vagy saját színt adhatsz neki.",
    "calui.writesTo": "Ide ír: {name}",
    "calui.id": "Naptárazonosító",
    "calui.idHint": "Google Naptár → Naptárbeállítások → Naptár integrálása → Naptárazonosító.",
    "calui.test": "Tesztesemény létrehozása",
    "calui.open": { one: "{n} nyitott leállás", other: "{n} nyitott leállás" },
    "calui.needId": "Add meg a naptárazonosítót, vagy válassz másik lehetőséget.",
    "calui.onToast": "Kész, a leállások mostantól a naptárba kerülnek.",
    "calui.offToast": "A naptár kikapcsolva.",
    "calui.testOk": "Tesztesemény hozzáadva ide: „{name}”, {t} időpontra.",

    "hookui.title": "Webhookok: IFTTT, Make, Zapier, Home Assistant…",
    "hookui.desc": "Minden riasztást elküld egy automatizálási szolgáltatásnak. Onnan elérsz telefonokat, okoshangszórókat, lámpákat, Slacket és több ezer alkalmazást.",
    "hookui.uses": "Mivel kötheted össze: IFTTT (felhívja a telefonodat vagy SMS-t küld), Make és Zapier (sort írnak egy táblázatba, e-mailt vagy üzenetet küldenek több ezer alkalmazásba), n8n (automatizálás a saját szervereden), Home Assistant (pirosra kapcsol egy lámpát vagy bemondja egy okoshangszórón), Slack, Google Chat és Discord (üzenet a csapat csatornáján), ntfy (értesítés a telefonra, fiók nélkül). Válaszd ki a szolgáltatást, illeszd be a tőle kapott címet, és nyomd meg a „Teszt küldése” gombot.",
    "hookui.enabled": "Riasztások küldése webhookokra",
    "hookui.preset": "Formátum",
    "hookui.url": "Cím",
    "hookui.urlPh": "https://…",
    "hookui.saved": "Elmentve ({mask}). Hagyd üresen, ha megtartanád.",
    "hookui.add": "+ Webhook hozzáadása",
    "hookui.remove": "Eltávolítás",
    "hookui.hint": "A webhookcímek titkos kulcsokat tartalmaznak, ezért rejtve maradnak a szkript beállításaiban. Legfeljebb 10.",
    "hookui.secret": "Aláíró titok (nem kötelező)",
    "hookui.secretPh": "legalább 16 karakter",
    "hookui.secretSaved": "Van elmentett titok. Hagyd üresen a megtartáshoz, írj „-” jelet a törléshez.",
    "hookui.secretHint": "Ha be van állítva, minden kérés X-WM-Signature fejlécet visz (HMAC-SHA256), így a fogadó ellenőrizheti, hogy tőled jön.",
    "hookui.p.generic": "JSON — Make, Zapier, n8n, Home Assistant",
    "hookui.p.ifttt": "IFTTT (Webhooks)",
    "hookui.p.discord": "Discord",
    "hookui.p.slack": "Slack / Mattermost",
    "hookui.p.gchat": "Google Chat",
    "hookui.p.ntfy": "ntfy — push a telefonra",
    "hookui.onToast": "Webhookok elmentve.",
    "hookui.testOk": { one: "A teszt {n} webhookból {k} helyre ért el.", other: "A teszt {n} webhookból {k} helyre ért el." },
    "hookui.none": "Még nincs webhook.",

    "ch.customhook": "egyéni webhook",
    "err.cwMethod": "Válassz: POST, PUT vagy GET.",
    "err.cwUrl": "Az egyéni webhook címének https://-sel kell kezdődnie, nyilvános szerverre kell mutatnia, és mezőket csak a domain után tartalmazhat.",
    "err.cwTooLong": "A sablon túl hosszú (legfeljebb {n} karakter).",
    "err.cwField": "Ismeretlen mező: {name}. Csak a sablon alatt felsorolt mezőket használd.",
    "err.cwJson": "A sablon JSON-ként kezdődik, de nem érvényes JSON. Ellenőrizd a vesszőket, idézőjeleket és zárójeleket.",
    "err.cwHeader": "A további fejléc neve vagy értéke érvénytelen (csak betű, szám és kötőjel; sortörés nélkül).",
    "err.cwNone": "Először illessz be egy webhook-címet.",
    "err.cwFailed": "A webhookod nem fogadta el a tesztet ({detail}). Ellenőrizd a címet és a metódust.",
    "cwui.title": "Egyéni webhookok",
    "cwui.desc": "Illessz be bármilyen címet, és a Website Monitor minden riasztásnál meghívja: saját API, Node-RED, PHP-szkript, bármi, ami HTTPS-en beszél.",
    "cwui.enabled": "Egyéni webhook használata",
    "cwui.url": "Webhook-cím",
    "cwui.urlPh": "https://sajat-szerver.example/hook",
    "cwui.saved": "Mentve ({mask}). Hagyd üresen a megtartáshoz.",
    "cwui.method": "Metódus",
    "cwui.template": "Kérés törzse (nem kötelező)",
    "cwui.templatePh": "Üres = szabványos JSON az összes riasztással.",
    "cwui.templateHint": "{ vagy [ jellel kezdődik → JSON-ként megy, az értékek automatikusan escape-elve. Más → sima szöveg. Oldalanként egy kérés.",
    "cwui.fields": "Mezők — koppints a beszúráshoz",
    "cwui.getHint": "A GET-nek nincs törzse. Tedd a mezőket a címbe, pl. ?site={{site}}&status={{status}}.",
    "cwui.header": "További fejléc (nem kötelező)",
    "cwui.headerName": "Fejléc neve, pl. Authorization",
    "cwui.headerValue": "Fejléc értéke, pl. Bearer …",
    "cwui.headerSaved": "Van mentett érték. Hagyd üresen a megtartáshoz, írj „-” jelet a törléshez.",
    "cwui.headerHint": "Olyan tokenhez, amit a szervered vár. Az érték rejtve marad a szkript beállításaiban.",
    "cwui.signHint": "Ugyanazzal a titokkal aláírva, mint a fenti webhookok (X-WM-Signature), ha beállítottad.",
    "cwui.onToast": "Egyéni webhook mentve.",
    "cwui.testOk": "A teszt elérte a webhookodat ({method}).",
    "cwui.advanced": "Speciális",
    "err.cwMax": "Legfeljebb {n} egyéni webhookod lehet.",
    "err.cwGone": "Ez a webhook már nem létezik. Töltsd újra az oldalt.",
    "err.cwTooBig": "Ez a webhook túl nagy a mentéshez (a Google beállításonként legfeljebb 9 KB-ot tárol). Rövidítsd a törzset.",
    "err.hookTooBig": "A webhook-lista túl nagy a mentéshez (a Google beállításonként legfeljebb 9 KB-ot tárol). Törölj néhányat vagy használj rövidebb címeket.",
    "cwui.add": "+ Még egy webhook hozzáadása",
    "cwui.label": "Név (nem kötelező)",
    "cwui.labelPh": "pl. Node-RED, saját API",
    "cwui.delete": "Törlés",
    "cwui.deleted": "Webhook törölve.",
    "cwui.unnamed": "{n}. webhook",
    "cwui.empty": "Még nincs egyéni webhook. Adj hozzá egyet, és illeszd be a címét.",
    "cwui.unsaved": "Új, még nincs mentve",
    "cwui.count": "{n}-ből {k}",
    "cwui.clearHint": "Írj „-” jelet a mentett cím törléséhez.",
    "cwui.retype": "A mentett cím rejtett. Illeszd be újra a teljes címet, aztán add hozzá a mezőket.",
    "ch.discord": "Discord",
    "err.dcUrl": "Ez nem Discord-csatorna webhook. Így kell kinéznie: https://discord.com/api/webhooks/123…/abc…",
    "err.dcNone": "Először illeszd be a Discord webhook címét.",
    "err.dcMentionId": "A szerep- vagy felhasználó-azonosító 17–20 számjegy. Discordban: Beállítások → Speciális → Fejlesztői mód, majd jobb klikk → Azonosító másolása.",
    "err.dcThread": "A szál azonosítója 17–20 számjegy.",
    "err.dcFailed": "A Discord nem fogadta el a tesztet ({detail}).",
    "dc.f.status": "Állapot",
    "dc.f.http": "HTTP-kód",
    "dc.f.ms": "Válasz",
    "dc.f.down": "Ennyi ideig volt leállva",
    "dc.f.advice": "Teendő",
    "dcui.title": "Discord",
    "dcui.desc": "Színes riasztások egyenesen egy Discord-csatornába, pinggel, ha valami elromlik.",
    "dcui.enabled": "Riasztások küldése Discordra",
    "dcui.silent": "A helyreállások hang nélkül érkeznek",
    "dcui.url": "A csatorna webhook címe",
    "dcui.urlPh": "https://discord.com/api/webhooks/…",
    "dcui.howTo": "Discord → csatorna beállításai → Integrációk → Webhookok → Új webhook → URL másolása.",
    "dcui.saved": "Mentve ({mask}). Hagyd üresen a megtartáshoz.",
    "dcui.mention": "Ping hiba esetén",
    "dcui.m.none": "Senki",
    "dcui.m.here": "@here",
    "dcui.m.everyone": "@everyone",
    "dcui.m.role": "Egy szerep",
    "dcui.m.user": "Egy személy",
    "dcui.mentionId": "Szerep- vagy felhasználó-azonosító",
    "dcui.mentionHint": "Csak a hibák pingelnek. A helyreállások és tesztek soha.",
    "dcui.thread": "Szál azonosító (nem kötelező)",
    "dcui.threadHint": "Fórum-csatornákhoz kell; egyébként hagyd üresen.",
    "dcui.dupHint": "Ez a cím a webhook-listában is szerepel. Csak egyszer megy ki, innen.",
    "dcui.onToast": "Discord mentve.",
    "dcui.testOk": "A teszt megérkezett a Discordra.",
    "gcui.title": "Google Chat",
    "gcui.desc": "Riasztások egy Google Chat-térben. Minden oldal leállása és visszatérése ugyanabba a szálba kerül.",
    "gcui.enabled": "Riasztások küldése a Google Chatbe",
    "gcui.thread": "Minden oldal a saját szálában",
    "gcui.url": "A tér webhook-címe",
    "gcui.urlPh": "https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "gcui.howTo": "Google Chat számítógépen → a tered → a név melletti nyíl → Alkalmazások és integrációk → Webhookok hozzáadása → Mentés → Link másolása.",
    "gcui.workspace": "Csak Google Workspace Business vagy Enterprise fiókkal működik. Sima Gmail-fiókon nincs „Webhookok hozzáadása” gomb.",
    "gcui.saved": "Elmentve ({mask}). Hagyd üresen, hogy megmaradjon.",
    "gcui.dupHint": "Ez a cím a webhookok listájában is szerepel. Csak egyszer megy ki, innen.",
    "gcui.onToast": "Google Chat elmentve.",
    "gcui.testOk": "A teszt megérkezett a Google Chatbe.",
    "err.gcUrl": "Ez nem Google Chat-webhook. Így kellene kinéznie: https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "err.gcNone": "Először illeszd be a Google Chat webhook-címét.",
    "err.gcFailed": "A Google Chat nem fogadta el a tesztet ({detail}).",
    "mon.legend": "Ellenőrzési gyakoriság",
    "mon.m1": "1 perc",
    "mon.m5": "5 perc",
    "mon.m10": "10 perc",
    "mon.intervalHint": "Minél gyakrabban ellenőrzöl, annál hamarabb tudod meg, de a Google naponta csak 90 perc futásidőt ad. A Website Monitor maga osztja be ezt az időt, hogy soha ne álljon le.",
    "mon.timeout": "Időkorlát másodpercben",
    "mon.timeoutHint": "Meddig várjon az oldal válaszára. 1 és 30 között. Ami ennyi idő alatt nem válaszol, leállt oldalnak számít.",
    "mon.retries": "Megerősítő újraellenőrzések",
    "mon.retriesHint": "Hány további ellenőrzés legyen az első hiba után, mielőtt kimegy a riasztás. 0 és 5 között. A nulla azt jelenti: riasztás már az első hibánál.",
    "mon.save": "Beállítások mentése",
    "mon.savedToast": "Az ellenőrzési beállítások elmentve.",
    "grp.nav": "A beállítások részei",
    "grp.sites": "Oldalak",
    "grp.sitesD": "Amit a Website Monitor figyel.",
    "grp.when": "Ellenőrzés",
    "grp.whenD": "Mikor futnak az ellenőrzések.",
    "grp.alerts": "Riasztások",
    "grp.alertsD": "Ahol értesülsz a hibákról. Kapcsolj be ahányat akarsz.",
    "grp.history": "Előzmények",
    "grp.historyD": "Minden incidens, a naptáradban.",
    "grp.care": "Karbantartás",
    "grp.careD": "Mentés, nullázás és támogatás.",
    "hero.ok": "Minden működik",
    "hero.bad": "Valami a figyelmedre vár",
    "hero.idle": "Az automatikus ellenőrzés ki van kapcsolva",
    "hero.empty": "Még nincs mit figyelni",
    "hero.emptySub": "Add hozzá az első oldalt a Beállításokban.",
    "grp.sitesT": "Amit figyelsz",
    "grp.whenT": "Mikor ellenőriz",
    "grp.alertsT": "Hová mennek a riasztások",
    "grp.historyT": "Incidensek előzményei",
    "grp.careT": "Karbantartás",
    "hero.sub": "{b} oldalból {a} online · {meta}",

    "trg.title": "Automatikus ellenőrzés",
    "trg.desc": "Indítsd el vagy állítsd le az ellenőrzést, és válaszd ki, milyen gyakran fut, meddig vár válaszra és hányszor erősít meg egy leállást.",
    "trg.summary": "Időköz: {n} perc · Időkorlát: {s} mp · Újraellenőrzések riasztás előtt: {r} · Felhasználva az elmúlt 24 órában: {u} / {b} perc",
    "trg.quick": "Gyorsbeállítások megnyitása külön oldalon",
    "set.err.interval": "Válassz ellenőrzési időközt: {list} perc.",
    "set.err.timeout": "Az időkorlát {a} és {b} másodperc közötti egész szám legyen.",
    "set.err.retries": "Az újraellenőrzések száma {a} és {b} közötti egész szám legyen.",
    "trg.start": "Automatikus ellenőrzés indítása",
    "trg.stop": "Automatikus ellenőrzés leállítása",
    "trg.onToast": "Az automatikus ellenőrzés bekapcsolva.",
    "trg.offToast": "Az automatikus ellenőrzés leállítva. Nem kapsz több riasztást.",

    "bk.title": "Biztonsági mentés",
    "bk.desc": "Mentsd el az oldallistát JSON-szövegként, vagy tedd vissza.",
    "bk.copy": "Lista másolása",
    "bk.paste": "Lista beillesztése",
    "bk.apply": "Lista cseréje erre",
    "bk.copied": "Lista kimásolva. Tedd el valahová biztonsági mentésként.",
    "bk.shown": "A lista a lenti mezőben van. Onnan másold ki.",
    "bk.empty": "A mező üres. Illessz be egy korábban kimásolt listát.",
    "bk.notArray": "szögletes zárójelek közötti listának kell lennie [ ... ].",
    "bk.applied": { one: "Új lista alkalmazva: {n} oldal.", other: "Új lista alkalmazva: {n} oldal." },
    "bk.invalid": "Ez a szöveg nem érvényes lista: {msg}",

    "don.title": "Tetszik a Website Monitor?",
    "don.body": "Ingyenes, reklámmentes, és egyetlen ember építi Tulceában a szabadidejében. Ha megkímélt egy rossz éjszakától, egy kávé életben tartja.",
    "don.btn": "Támogatás PayPallal",
    "don.note": "Új lapon nyitja meg a PayPalt. Kártya vagy PayPal-fiók, bármilyen összeg.",
    "don.made": "Gondosan készült Tulceában, Romániában",

    "fold.switch": "Kikapcsolt szolgáltatások összecsukása",

    "fold.hint": "A kikapcsolt szolgáltatásnak csak a neve és egy megnyitó gomb látszik. A bekapcsoltak szem előtt maradnak.",

    "fold.open": "Megnyitás",

    "fold.close": "Összecsukás",

    "about.title": "A szerzőről",

    "about.lead": "Călin Cătălin Alexandru (z3r001) rendszertervező és autodidakta programozó a romániai Tulceából, több mint 20 év tapasztalattal hálózatokban, IT-biztonságban és rádióspektrumban.",

    "about.p1": "C, C++, Python, PHP és JavaScript nyelven ír Linuxon, Windowson és macOS-en. Jobban érdekli a háttérben működő gépezet, mint az elöl lévő gombok: hogyan áramlanak az adatok, hol törhet el valami, és hogyan lehet ezt megakadályozni.",

    "about.p2": "A Website Monitor saját igényből született: elsőként tudja meg, ha leállnak az oldalai, szerver és előfizetés nélkül. Minden verziót valódi leállásokon próbált ki, nem csak papíron.",

    "about.motto": "„A stratégia nélküli taktika a vereség előtti zaj.” — Szun-Ce",

    "about.more": "Tovább",

    "about.less": "Kevesebb",

    "rst.title": "Számlálók nullázása",
    "rst.desc": "Törli a hibaszámlálókat, a napi statisztikát és a leállások emlékét. A táblázat érintetlen marad.",
    "rst.btn": "Számlálók nullázása",
    "rst.confirm": "Biztos? Nyomd meg újra 4 másodpercen belül",
    "rst.done": "Számlálók nullázva."
  }
};

// ===== i18n/it.gs =====
// Website Monitor — Italiano
// Autore: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)
(globalThis.WM_I18N = globalThis.WM_I18N || {}).it = {
  meta: { name: "Italiano", plural: "one_other", dec: "," },
  strings: {
    "app.title": "Website Monitor — Pannello",
    "web.denied.title": "Accesso negato",
    "web.denied.body": "Accesso negato. Questo pannello è privato.",
    "menu.open": "Apri il pannello",
    "menu.run": "Controlla subito tutti i siti",
    "menu.trigger": "Avvia il controllo automatico",

    "err.TIMEOUT.label": "Non risponde in tempo",
    "err.TIMEOUT.plain": "Il server non ha risposto in tempo. I visitatori vedono una pagina che carica all'infinito.",
    "err.TIMEOUT.advice": "Controlla se il server è sovraccarico o fermo. Se è su un hosting, guarda la loro pagina di stato.",
    "err.DNS_FAILED.label": "Dominio non trovato",
    "err.DNS_FAILED.plain": "L'indirizzo del sito non porta da nessuna parte. I visitatori vedono «impossibile raggiungere il sito».",
    "err.DNS_FAILED.advice": "Verifica che il dominio non sia scaduto e che i record DNS presso il registrar siano corretti.",
    "err.CERT_INVALID.label": "Certificato SSL non valido",
    "err.CERT_INVALID.plain": "Il sito funziona, ma il certificato di sicurezza è scaduto o errato. I browser mostrano un avviso rosso che fa scappare i visitatori.",
    "err.CERT_INVALID.advice": "Rinnova il certificato (Let's Encrypt, Cloudflare o hosting) e assicurati che copra esattamente questo dominio.",
    "err.CONNECTION_REFUSED.label": "Il server rifiuta la connessione",
    "err.CONNECTION_REFUSED.plain": "Il server c'è, ma chiude la porta a tutti. Di solito il servizio web è fermo.",
    "err.CONNECTION_REFUSED.advice": "Riavvia il server web (Apache/Nginx) o controlla il firewall.",
    "err.HTTP_ERROR.label": "Il server risponde con un errore",
    "err.HTTP_ERROR.plain": "Il server risponde, ma con un codice di errore invece della pagina.",
    "err.HTTP_ERROR.advice": "Guarda i log del server o dell'applicazione (PHP, database).",
    "err.CONTENT_MISMATCH.label": "Pagina sbagliata",
    "err.CONTENT_MISMATCH.plain": "La pagina si carica, ma il contenuto non è quello giusto: manca il testo atteso o compare un messaggio di errore.",
    "err.CONTENT_MISMATCH.advice": "Apri il sito nel browser. Quasi sempre è il database giù o l'account di hosting sospeso.",
    "err.UNKNOWN.label": "Errore sconosciuto",
    "err.UNKNOWN.plain": "Non è stato possibile controllare il sito e il motivo non è chiaro.",
    "err.UNKNOWN.advice": "Apri il sito di persona e controlla i log.",

    "http.none": "nessuna risposta",
    "http.ok": "OK",
    "http.server": "errore del server",
    "http.client": "errore della richiesta",
    "http.301": "spostato in modo permanente",
    "http.302": "reindirizzamento temporaneo",
    "http.400": "richiesta non valida",
    "http.401": "accesso richiesto",
    "http.403": "accesso vietato",
    "http.404": "pagina non trovata",
    "http.408": "tempo della richiesta scaduto",
    "http.429": "troppe richieste, il server rallenta",
    "http.500": "errore interno del server",
    "http.502": "gateway errato, il server dietro non risponde",
    "http.503": "servizio non disponibile, sovraccarico o in manutenzione",
    "http.504": "timeout del gateway",
    "http.520": "Cloudflare: errore sconosciuto dal server",
    "http.521": "Cloudflare: il server è giù",
    "http.522": "Cloudflare: connessione scaduta",
    "http.523": "Cloudflare: server irraggiungibile",
    "http.524": "Cloudflare: il server ci ha messo troppo",
    "http.525": "Cloudflare: handshake SSL fallito",
    "http.526": "Cloudflare: certificato non valido sul server",

    "u.second": { one: "{n} secondo", other: "{n} secondi" },
    "u.minute": { one: "{n} minuto", other: "{n} minuti" },
    "u.hour": { one: "{n} ora", other: "{n} ore" },
    "u.day": { one: "{n} giorno", other: "{n} giorni" },
    "dur.and": "{a} e {b}",
    "dur.secDec": "{n} secondi",

    "status.up": "Funziona",
    "status.down": "Giù",
    "status.ssl": "Funziona, ma con un certificato non valido",
    "status.content": "Si carica, ma mostra il contenuto sbagliato",
    "head.up": "{name} è di nuovo online",
    "head.down": "{name} è giù",
    "head.ssl": "{name}: problema con il certificato SSL",
    "head.content": "{name}: la pagina mostra il contenuto sbagliato",
    "reason.upAfter": "È rimasto giù per {d}. I visitatori possono usarlo di nuovo.",
    "reason.up": "I visitatori possono usarlo di nuovo.",
    "reason.http": "Il server risponde con l'errore {code}. I visitatori non vedono il sito.",
    "since.down": "Giù dalle",
    "since.issue": "Problema dalle",
    "alert.sinceFor": "{since} {t}, cioè da {d}",
    "alert.recoveredAt": "Di nuovo online alle {t}",
    "alert.between": "Tra {a} e {b}.",
    "alert.nowResponse": "Risponde ora: {code}, in {ms}",
    "alert.batch": "misurato in blocco",
    "alert.whatToDo": "Cosa puoi fare: {advice}",
    "alert.code": "codice {code}",
    "alert.nDown": { one: "{n} sito giù", other: "{n} siti giù" },
    "alert.nUp": { one: "{n} tornato online", other: "{n} tornati online" },
    "common.serverTime": "Ora del server: {t}",

    "tg.test.title": "Telegram è collegato",
    "tg.test.body": "D'ora in poi riceverai qui un avviso quando un sito va giù e quando torna.",

    "mail.label.down": "GIÙ",
    "mail.label.ssl": "CERTIFICATO SSL",
    "mail.label.content": "CONTENUTO SBAGLIATO",
    "mail.label.up": "DI NUOVO ONLINE",
    "mail.label.info": "INFO",
    "mail.lead.bad": { one: "Attenzione: uno dei tuoi siti ha bisogno di te. Ecco cosa succede.", other: "Attenzione: {n} dei tuoi siti hanno bisogno di te. Ecco cosa succede." },
    "mail.lead.good": { one: "Buone notizie: è tutto tornato alla normalità.", other: "Buone notizie: tutti i {n} siti sono tornati alla normalità." },
    "mail.lead.mixed": "Notizie miste: {n} hanno ancora problemi, {m} sono tornati. I più gravi sono in cima.",
    "mail.s.downFor": "Giù da",
    "mail.s.wasDown": "È stato giù",
    "mail.s.response": "Risposta",
    "mail.s.uptime": "Uptime 7 giorni",
    "mail.strip.title": "Ultimi 30 giorni",
    "mail.strip.ago": "30 giorni fa",
    "mail.strip.today": "Oggi",
    "mail.strip.noData": "nessun dato",
    "mail.details": "DETTAGLI TECNICI",
    "mail.r.address": "Indirizzo",
    "mail.r.status": "Stato",
    "mail.r.http": "Codice HTTP",
    "mail.r.response": "Tempo di risposta",
    "mail.r.downExact": "Durata esatta del disservizio",
    "mail.r.unreported": "Disservizio non segnalato in tempo",
    "mail.r.type": "Tipo di problema",
    "mail.r.internal": "Codice interno",
    "mail.r.message": "Messaggio tecnico",
    "mail.r.failures": "Errori di fila",
    "mail.r.advice": "Cosa puoi fare",
    "mail.r.uptime7": "Disponibilità, ultimi 7 giorni",
    "mail.r.interval": "Controllato ogni",
    "mail.r.ssl": "Controllo del certificato SSL",
    "mail.v.uptime7": "{pct}% ({ok} controlli riusciti su {total})",
    "mail.v.on": "attivo",
    "mail.v.off": "disattivato",
    "mail.footer": "Inviato da Website Monitor · ora del server {t}",
    "mail.subj.upAfter": "{name} è di nuovo online dopo {d}",
    "mail.att.none": "Ancora nessuno storico da allegare.",
    "mail.att.off": "Gli allegati dello storico sono disattivati nelle impostazioni.",
    "mail.att.full": "lo storico completo dei controlli ({n} righe{zip})",
    "mail.att.zip": ", compresso in ZIP perché è grande",
    "mail.att.daily": "il riepilogo giornaliero della disponibilità ({n} giorni-sito)",
    "mail.att.note": "In allegato: {list}. Si aprono direttamente in Excel o Google Sheets.",
    "mail.att.and": " e ",
    "mail.sheet.open": "Apri in Google Sheets",
    "mail.sheet.note": "Ogni controllo, aggiornato, nel tuo Google Sheet",
    "mail.att.failed": "(Questa volta non è stato possibile allegare lo storico.)",
    "mail.test.subject": "Website Monitor: il test ha funzionato",
    "mail.test.title": "Le e-mail di avviso funzionano",
    "mail.test.body": "Qui sotto vedi come appare ogni tipo di avviso. Sono solo esempi: i tuoi siti stanno bene.",
    "mail.test.pre": "Il test ha funzionato. Ecco come appaiono i tuoi avvisi.",
    "mail.test.lead": "Ciao! È solo un test, non si è rotto niente. Serve a farti vedere come sarà un avviso vero.",

    "csv.h.time": "Data e ora",
    "csv.h.site": "Sito",
    "csv.h.status": "Stato",
    "csv.h.http": "Codice HTTP",
    "csv.h.ms": "Tempo di risposta (ms)",
    "csv.h.type": "Tipo di problema",
    "csv.h.details": "Dettagli",
    "csv.h.retry": "Fase di conferma",
    "csv.h.alert": "Avviso inviato",
    "csv.d.site": "Sito",
    "csv.d.day": "Giorno",
    "csv.d.checks": "Controlli",
    "csv.d.ok": "Riusciti",
    "csv.d.pct": "Disponibilità %",
    "csv.up": "FUNZIONA",
    "csv.down": "GIÙ",
    "csv.yes": "SÌ",
    "csv.no": "NO",
    "csv.retry": "Ricontrollo {n}",

    "cal.desc": "Disservizi rilevati automaticamente da Website Monitor.",
    "cal.pending": "(viene creato al primo disservizio)",
    "cal.t.down": "GIÙ · {name}",
    "cal.t.up": "RISOLTO · {name} · {d}",
    "cal.t.test": "TEST · Website Monitor",
    "cal.l.site": "Sito: {v}",
    "cal.l.url": "URL: {v}",
    "cal.l.start": "Inizio del disservizio: {v}",
    "cal.l.back": "Di nuovo online: {v}",
    "cal.l.total": "Durata totale: {v}",
    "cal.l.firstOk": "Prima risposta buona: {code} in {ms}",
    "cal.l.what": "Cosa succede: {v}",
    "cal.l.http": "Codice HTTP: {v}",
    "cal.l.advice": "Cosa puoi fare: {v}",
    "cal.l.detail": "Dettaglio: {v}",
    "cal.l.failures": "Errori di fila: {v}",
    "cal.l.lastCheck": "Ultimo controllo: {v}",
    "cal.test.l1": "Evento di prova creato dal pannello di Website Monitor.",
    "cal.test.l2": "Se lo vedi, i disservizi reali finiranno proprio in questo calendario. Puoi cancellarlo tranquillamente.",

    "hook.test.title": "Webhook collegato",
    "hook.test.body": "D'ora in poi Website Monitor invierà i suoi avvisi anche qui.",

    "err.access": "Accesso negato. Solo il proprietario dello script può usare questo pannello.",
    "err.targetsArray": "L'elenco dei siti deve essere un elenco.",
    "err.targetInvalid": "Impostazioni non valide per «{name}». Controlla il nome e l'indirizzo pubblico (http/https).",
    "err.targetDuplicate": "Esiste già un sito chiamato «{name}». Usa nomi univoci.",
    "err.targetNotFound": "Il sito «{name}» non è nell'elenco.",
    "err.tgBoth": "Servono sia il token del bot sia il Chat ID.",
    "err.tgToken": "Il token del bot non sembra corretto (ha la forma 123456789:ABCdef...).",
    "err.tgChat": "Il Chat ID deve essere un numero, ad es. 123456789 o -100...",
    "err.tgNotConfigured": "Salva prima il token del bot e il Chat ID.",
    "err.tgRejected": "Telegram ha rifiutato il messaggio. Controlla di aver inviato /start al bot e che l'ID sia giusto.",
    "err.mailInvalid": "«{addr}» non sembra un indirizzo e-mail valido.",
    "err.mailMax": "Al massimo {n} destinatari. Google limita quante e-mail può inviare uno script al giorno.",
    "err.mailNone": "Aggiungi almeno un indirizzo e-mail.",
    "err.mailSaveFirst": "Salva prima almeno un indirizzo e-mail.",
    "err.mailFailed": "L'e-mail non è partita. Controlla l'indirizzo o la quota giornaliera di Google (vedi Executions nell'editor).",
    "err.calCustomMissing": "L'ID del calendario personalizzato manca o è malformato.",
    "err.calNotFound": "Il calendario «{id}» non esiste o non hai accesso.",
    "err.calIdInvalid": "ID calendario non valido. Lo trovi in Google Calendar → Impostazioni del calendario → Integra calendario.",
    "err.calNotEnabled": "Attiva e salva prima il registro nel calendario.",
    "err.busy": "In questo momento è in corso un altro controllo. Riprova tra qualche secondo.",
    "err.hookUrl": "L'indirizzo di un webhook deve iniziare con https:// e puntare a un server pubblico.",
    "err.hookNtfy": "Per ntfy usa l'indirizzo completo dell'argomento, ad es. https://ntfy.sh/i-miei-avvisi.",
    "err.hookMax": "Al massimo {n} webhook.",
    "err.hookNone": "Aggiungi prima almeno un indirizzo di webhook.",
    "err.hookSecret": "Il segreto di firma deve avere almeno 16 caratteri, oppure restare vuoto.",
    "err.hookFailed": "Nessun webhook ha accettato il test ({detail}). Controlla l'indirizzo.",

    "ui.loading": "Caricamento...",
    "ui.updatedAt": "Aggiornato alle {t}",
    "ui.navAria": "Sezioni principali",
    "ui.tab.dashboard": "Pannello",
    "ui.tab.settings": "Impostazioni",
    "ui.auto.title": "Il pannello si aggiorna da solo ogni minuto",
    "ui.auto.off": "Auto: no",
    "ui.auto.on": "Auto: ogni minuto",
    "ui.auto.toast": "Ora il pannello si aggiorna da solo ogni minuto.",
    "ui.theme.aria": "Passa dal tema scuro a quello chiaro",
    "ui.theme.dark": "Tema: scuro",
    "ui.theme.light": "Tema: chiaro",
    "ui.lang.aria": "Lingua",
    "ui.lang.toast": "Lingua cambiata.",
    "ui.refresh": "Aggiorna",
    "ui.runNow": "Controlla ora",
    "ui.busy.loading": "Caricamento...",
    "ui.busy.checking": "Controllo...",
    "ui.busy.saving": "Salvataggio...",
    "ui.busy.sending": "Invio...",
    "ui.busy.creating": "Creazione...",
    "ui.busy.applying": "Applico...",
    "ui.busy.resetting": "Azzeramento...",
    "ui.busy.verifying": "Verifica accesso...",
    "ui.toast.allChecked": "Tutti i siti controllati.",
    "ui.toast.loadFail": "Impossibile caricare i dati: {msg}",
    "ui.common.save": "Salva",
    "ui.common.sendTest": "Invia un test",
    "ui.common.off": "Disattivato",
    "ui.common.active": "Attivo",
    "ui.common.error": "Errore",

    "kpi.uptime.label": "Disponibilità · 7 giorni",
    "kpi.uptime.meta0": "Tutti i siti attivi",
    "kpi.uptime.checks": { one: "{n} controllo negli ultimi 7 giorni", other: "{n} controlli negli ultimi 7 giorni" },
    "kpi.uptime.none": "Compare dopo i primi controlli",
    "kpi.online.label": "Siti che funzionano",
    "kpi.online.problems": { one: "{n} sito ha problemi", other: "{n} siti hanno problemi" },
    "kpi.online.allPaused": "tutti funzionano · {n} in pausa",
    "kpi.online.all": "tutti funzionano",
    "kpi.lat.label": "Tempo medio di risposta",
    "kpi.lat.meta0": "Quanto aspetta un visitatore il primo byte",
    "kpi.lat.range": "il più veloce {a} ms · il più lento {b} ms",
    "kpi.lat.none": "Premi «Controlla ora» per misurare",
    "kpi.eng.label": "Controllo automatico",
    "kpi.eng.on": "Attivo",
    "kpi.eng.off": "Disattivato",
    "kpi.eng.channels": "Avvisi via {list}",
    "kpi.eng.none": "Nessun avviso impostato: non saprai quando un sito va giù!",
    "ch.telegram": "Telegram",
    "ch.email": "e-mail",
    "ch.webhook": "webhook",
    "ch.calendar": "Calendar",

    "chart.title": "Tempo di risposta, controllo per controllo",
    "chart.desc": "Passa il mouse o tocca il grafico. Punto rosso = giù, punto giallo = lento (oltre 1,5 secondi).",
    "chart.filterAria": "Filtra il grafico per sito",
    "chart.aria": "Grafico del tempo di risposta",
    "chart.all": "Tutti i siti",
    "chart.empty": "Premi «Controlla ora» per vedere i primi punti.",
    "chart.summary": "Cosa mostra il grafico, punto per punto: {list}.",
    "chart.up": "funziona",
    "chart.down": "giù",
    "chart.code": "codice {code} · {ms} ms",

    "sites.title": "I tuoi siti",
    "sites.desc": "Come sta ogni sito adesso e come è andato negli ultimi 7 giorni.",
    "sites.add": "+ Aggiungi sito",
    "sites.empty": "Ancora nessun sito. Premi «+ Aggiungi sito» per il primo.",
    "badge.paused": "In pausa",
    "badge.down": "Giù",
    "badge.ssl": "Problema SSL",
    "badge.content": "Contenuto sbagliato",
    "badge.up": "Funziona",
    "badge.unchecked": "Non controllato",
    "m.code": "Codice",
    "m.response": "Risposta",
    "m.days7": "7 giorni",
    "m.every": "Ogni",
    "m.everyVal": "{n} min",
    "card.reason": "{label} · dalle {t}",
    "tag.sslOn": "SSL controllato",
    "tag.sslOff": "SSL ignorato",
    "tag.redirOn": "Segue i reindirizzamenti",
    "tag.redirOff": "Senza reindirizzamenti",
    "tag.content": "Controlla il contenuto",
    "tag.calendar": "Disservizio in Calendar",
    "tag.failsRow": { one: "{n} errore di fila", other: "{n} errori di fila" },
    "tag.failOf": "Errore {n} di {m} prima dell'avviso",
    "card.last": "Ultimo controllo: {t}",
    "card.never": "Non ancora controllato",
    "card.check": "Controlla",
    "card.edit": "Modifica",
    "card.checkedToast": "«{name}» controllato.",

    "log.title": "Ultimi controlli",
    "log.desc": "Le ultime 30 righe del foglio di calcolo, le più recenti in alto.",
    "log.h.when": "Quando",
    "log.h.site": "Sito",
    "log.h.status": "Stato",
    "log.h.code": "Codice",
    "log.h.resp": "Risposta",
    "log.h.what": "Cosa è successo",
    "log.h.alert": "Avviso",
    "log.empty": "Ancora nessuna riga. Il registro viene scritto solo se lo script è collegato a un Google Sheet.",
    "log.ok": "Tutto bene",
    "log.sent": "Inviato",

    "cfg.sites.title": "Siti",
    "cfg.sites.desc": "Metti in pausa, modifica o elimina qualsiasi sito.",
    "cfg.sites.new": "+ Nuovo sito",
    "cfg.sites.empty": "L'elenco è vuoto. Usa il modulo qui sotto per aggiungere un sito.",
    "cfg.sub": "{url} · ogni {n} min · SSL {ssl}",
    "cfg.ssl.on": "controllato",
    "cfg.ssl.off": "ignorato",
    "cfg.pause": "Metti in pausa",
    "cfg.resume": "Riprendi",
    "cfg.delete": "Elimina",
    "cfg.confirmDelete": "Sicuro? Premi di nuovo",

    "ed.addTitle": "Aggiungi un sito",
    "ed.editTitle": "Modifica: {name}",
    "ed.desc": "Viene salvato nello script appena premi il pulsante qui sotto.",
    "ed.cancel": "Annulla",
    "ed.name": "Nome breve *",
    "ed.namePh": "es. il_mio_sito",
    "ed.nameHint": "Solo lettere, cifre, _ o -. È così che appare negli avvisi.",
    "ed.url": "Indirizzo del sito *",
    "ed.urlHint": "Con http:// o https:// davanti.",
    "ed.codes": "Codici di risposta che significano «funziona»",
    "ed.codesHint": "Separati da virgole. Di solito solo 200.",
    "ed.interval": "Controlla ogni (minuti)",
    "ed.intervalHint": "Predefinito 10. Non più spesso del controllo automatico qui sopra. Massimo 1440 (un giorno).",
    "ed.expect": "Testo che deve comparire nella pagina (facoltativo)",
    "ed.expectPh": "Es. il nome del sito nel footer",
    "ed.expectHint": "Se la pagina si carica ma questo testo manca, il sito conta come giù.",
    "ed.forbid": "Testo che indica una pagina rotta (facoltativo)",
    "ed.forbidHint": "Separati da virgole. Becca le pagine con il database morto o l'account sospeso che altrimenti sembrerebbero a posto.",
    "ed.enabled": "Controlla questo sito",
    "ed.ssl": "Controlla anche il certificato SSL (consigliato)",
    "ed.redir": "Segui i reindirizzamenti (301 / 302)",
    "ed.add": "Aggiungi sito",
    "ed.save": "Salva le modifiche",
    "ed.invalid": "Inserisci un nome e un indirizzo che inizi con http:// o https://",
    "ed.savedToast": "«{name}» salvato.",
    "ed.addedToast": "«{name}» aggiunto. Premi «Controlla ora» per provarlo.",
    "ed.resumedToast": "«{name}» viene di nuovo controllato.",
    "ed.pausedToast": "«{name}» è in pausa.",
    "ed.deletedToast": "«{name}» eliminato.",

    "tg.title": "Avvisi Telegram",
    "tg.desc": "Il token resta nascosto nelle impostazioni dello script. Non è nel codice e non arriva mai nel browser.",
    "tg.badge.off": "Non impostato",
    "tg.token": "Token del bot (da @BotFather)",
    "tg.show": "Mostra",
    "tg.hide": "Nascondi",
    "tg.showAria": "Mostra o nascondi il token",
    "tg.tokenHint": "Incolla il token completo ricevuto da @BotFather.",
    "tg.tokenSaved": "Il token è salvato ({mask}). Lascia vuoto per mantenerlo.",
    "tg.chat": "Chat ID (il tuo o quello di un gruppo)",
    "tg.chatPh": "es. 123456789 o -1001234567890",
    "tg.chatHint": "Invia /start al bot prima del primo test, altrimenti Telegram rifiuta il messaggio.",
    "tg.noChat": "Manca il Chat ID.",
    "tg.savedToast": "Telegram salvato. Premi «Invia un test» per verificare.",
    "tg.testOk": "Il messaggio di prova è arrivato su Telegram.",

    "mailui.title": "Avvisi via e-mail",
    "mailui.desc": "In alto un breve riepilogo dell'accaduto, sotto i dettagli tecnici. Lo storico completo arriva come link al tuo foglio o come allegato.",
    "mailui.legendAria": "Cosa significano i colori dell'e-mail",
    "mailui.leg.down": "Giù",
    "mailui.leg.ssl": "Certificato SSL",
    "mailui.leg.content": "Contenuto sbagliato",
    "mailui.leg.up": "Di nuovo online",
    "mailui.enabled": "Invia gli avvisi anche via e-mail",
    "mailui.hist": "Storico nell'e-mail",
    "mailui.hist.link": "Link al mio Google Sheet (come lo script originale)",
    "mailui.hist.attach": "File CSV allegati",
    "mailui.hist.both": "Entrambi",
    "mailui.hist.noSheet": "Questo script non è dentro un Google Sheet, quindi riceverai i file in allegato.",
    "mailui.to": "A",
    "mailui.toPh": "tu@esempio.it",
    "mailui.toHint": "Più indirizzi separati da virgole, al massimo 10. Vuoto = indirizzo del tuo account Google.",
    "mailui.noAddr": "Nessun indirizzo",
    "mailui.onToast": "Gli avvisi via e-mail sono attivi.",
    "mailui.offToast": "Gli avvisi via e-mail sono disattivati.",
    "mailui.saveFirst": "Salva prima le modifiche, poi invia il test.",
    "mailui.testOk": "Test inviato a {to}.",
    "mailui.testLinked": "Test inviato a {to}, con il link al tuo Google Sheet.",
    "mailui.testOkAtt": { one: "Test inviato a {to}, con {n} file allegato.", other: "Test inviato a {to}, con {n} file allegati." },

    "calui.title": "Disservizi in Google Calendar",
    "calui.desc": "Ogni disservizio confermato diventa un blocco rosso che cresce finché il sito è giù e diventa verde quando torna.",
    "calui.enabled": "Metti i disservizi in Google Calendar",
    "calui.which": "Quale calendario",
    "calui.optDedicated": "Calendario dedicato «Website Monitor — Incidents» (consigliato)",
    "calui.optDefault": "Il mio calendario principale",
    "calui.optCustom": "Un altro calendario (per ID)",
    "calui.hint": "Il calendario dedicato viene creato automaticamente; puoi nasconderlo o dargli un colore suo.",
    "calui.writesTo": "Scrive in: {name}",
    "calui.id": "ID calendario",
    "calui.idHint": "Google Calendar → Impostazioni del calendario → Integra calendario → ID calendario.",
    "calui.test": "Crea un evento di prova",
    "calui.open": { one: "{n} disservizio aperto", other: "{n} disservizi aperti" },
    "calui.needId": "Inserisci l'ID del calendario o scegli un'altra opzione.",
    "calui.onToast": "Fatto, ora i disservizi finiscono in Calendar.",
    "calui.offToast": "Calendar è disattivato.",
    "calui.testOk": "Evento di prova aggiunto a «{name}» alle {t}.",

    "hookui.title": "Webhook: IFTTT, Make, Zapier, Home Assistant…",
    "hookui.desc": "Invia ogni avviso a un servizio di automazione. Da lì raggiungi telefoni, altoparlanti smart, luci, Slack e migliaia di app.",
    "hookui.uses": "Con cosa puoi collegarlo: IFTTT (chiama il tuo telefono o manda un SMS), Make e Zapier (aggiungono una riga a un foglio, mandano un'e-mail o un messaggio in migliaia di app), n8n (automazioni sul tuo server), Home Assistant (accende una luce rossa o lo annuncia su un altoparlante smart), Slack, Google Chat e Discord (un messaggio nel canale del team), ntfy (notifica sul telefono, senza account). Scegli il servizio, incolla l'indirizzo che ti dà e premi «Invia una prova».",
    "hookui.enabled": "Invia gli avvisi ai webhook",
    "hookui.preset": "Formato",
    "hookui.url": "Indirizzo",
    "hookui.urlPh": "https://…",
    "hookui.saved": "Salvato ({mask}). Lascia vuoto per mantenerlo.",
    "hookui.add": "+ Aggiungi webhook",
    "hookui.remove": "Rimuovi",
    "hookui.hint": "Gli indirizzi dei webhook contengono chiavi segrete, quindi restano nascosti nelle impostazioni dello script. Al massimo 10.",
    "hookui.secret": "Segreto di firma (facoltativo)",
    "hookui.secretPh": "almeno 16 caratteri",
    "hookui.secretSaved": "C'è un segreto salvato. Lascia vuoto per mantenerlo, scrivi «-» per toglierlo.",
    "hookui.secretHint": "Se impostato, ogni richiesta porta l'intestazione X-WM-Signature (HMAC-SHA256), così chi riceve può verificare che arrivi da te.",
    "hookui.p.generic": "JSON — Make, Zapier, n8n, Home Assistant",
    "hookui.p.ifttt": "IFTTT (Webhooks)",
    "hookui.p.discord": "Discord",
    "hookui.p.slack": "Slack / Mattermost",
    "hookui.p.gchat": "Google Chat",
    "hookui.p.ntfy": "ntfy — notifica sul telefono",
    "hookui.onToast": "Webhook salvati.",
    "hookui.testOk": { one: "Il test ha raggiunto {k} webhook su {n}.", other: "Il test ha raggiunto {k} webhook su {n}." },
    "hookui.none": "Ancora nessun webhook.",

    "ch.customhook": "webhook personalizzato",
    "err.cwMethod": "Scegli POST, PUT o GET.",
    "err.cwUrl": "L'indirizzo del webhook personalizzato deve iniziare con https://, puntare a un server pubblico e può usare campi solo dopo il dominio.",
    "err.cwTooLong": "Il modello è troppo lungo (massimo {n} caratteri).",
    "err.cwField": "Campo sconosciuto: {name}. Usa solo i campi elencati sotto il modello.",
    "err.cwJson": "Il modello inizia come JSON ma non è JSON valido. Controlla virgole, virgolette e parentesi.",
    "err.cwHeader": "L'intestazione extra ha un nome o un valore non valido (solo lettere, cifre e trattini; niente a capo).",
    "err.cwNone": "Incolla prima un indirizzo webhook.",
    "err.cwFailed": "Il tuo webhook non ha accettato il test ({detail}). Controlla indirizzo e metodo.",
    "cwui.title": "Webhook personalizzati",
    "cwui.desc": "Incolla qualsiasi indirizzo e Website Monitor lo chiamerà a ogni avviso: la tua API, Node-RED, uno script PHP, tutto ciò che parla HTTPS.",
    "cwui.enabled": "Usa webhook personalizzato",
    "cwui.url": "Indirizzo del webhook",
    "cwui.urlPh": "https://tuo-server.example/hook",
    "cwui.saved": "Salvato ({mask}). Lascia vuoto per tenerlo.",
    "cwui.method": "Metodo",
    "cwui.template": "Corpo della richiesta (facoltativo)",
    "cwui.templatePh": "Vuoto = JSON standard con tutti gli avvisi.",
    "cwui.templateHint": "Inizia con { o [ → inviato come JSON, valori escapati automaticamente. Altro → testo semplice. Una richiesta per sito.",
    "cwui.fields": "Campi — tocca per inserire",
    "cwui.getHint": "GET non ha corpo. Metti i campi nell'indirizzo, es. ?site={{site}}&status={{status}}.",
    "cwui.header": "Intestazione extra (facoltativa)",
    "cwui.headerName": "Nome intestazione, es. Authorization",
    "cwui.headerValue": "Valore intestazione, es. Bearer …",
    "cwui.headerSaved": "Un valore è salvato. Lascia vuoto per tenerlo, scrivi «-» per rimuoverlo.",
    "cwui.headerHint": "Per un token che il tuo server si aspetta. Il valore resta nascosto nelle impostazioni dello script.",
    "cwui.signHint": "Firmato con lo stesso segreto dei webhook sopra (X-WM-Signature), se impostato.",
    "cwui.onToast": "Webhook personalizzato salvato.",
    "cwui.testOk": "Il test ha raggiunto il tuo webhook ({method}).",
    "cwui.advanced": "Avanzate",
    "err.cwMax": "Puoi avere al massimo {n} webhook personalizzati.",
    "err.cwGone": "Quel webhook non esiste più. Ricarica la pagina.",
    "err.cwTooBig": "Questo webhook è troppo grande per essere salvato (Google tiene al massimo 9 KB per impostazione). Accorcia il corpo.",
    "err.hookTooBig": "La lista dei webhook è troppo grande per essere salvata (Google tiene al massimo 9 KB per impostazione). Togline qualcuno o usa indirizzi più corti.",
    "cwui.add": "+ Aggiungi un altro webhook",
    "cwui.label": "Nome (facoltativo)",
    "cwui.labelPh": "es. Node-RED, la mia API",
    "cwui.delete": "Elimina",
    "cwui.deleted": "Webhook eliminato.",
    "cwui.unnamed": "Webhook {n}",
    "cwui.empty": "Ancora nessun webhook personalizzato. Aggiungine uno e incolla il suo indirizzo.",
    "cwui.unsaved": "Nuovo, non ancora salvato",
    "cwui.count": "{k} di {n}",
    "cwui.clearHint": "Scrivi «-» per rimuovere l'indirizzo salvato.",
    "cwui.retype": "L'indirizzo salvato è nascosto. Incolla di nuovo l'indirizzo completo, poi aggiungi i campi.",
    "ch.discord": "Discord",
    "err.dcUrl": "Questo non è un webhook di canale Discord. Dovrebbe essere così: https://discord.com/api/webhooks/123…/abc…",
    "err.dcNone": "Incolla prima l'indirizzo del webhook Discord.",
    "err.dcMentionId": "L'ID del ruolo o dell'utente ha 17–20 cifre. In Discord: Impostazioni → Avanzate → Modalità sviluppatore, poi clic destro → Copia ID.",
    "err.dcThread": "L'ID del thread ha 17–20 cifre.",
    "err.dcFailed": "Discord non ha accettato il test ({detail}).",
    "dc.f.status": "Stato",
    "dc.f.http": "Codice HTTP",
    "dc.f.ms": "Risposta",
    "dc.f.down": "È stato giù per",
    "dc.f.advice": "Cosa fare",
    "dcui.title": "Discord",
    "dcui.desc": "Avvisi colorati direttamente in un canale Discord, con una menzione quando qualcosa si rompe.",
    "dcui.enabled": "Invia gli avvisi su Discord",
    "dcui.silent": "I ripristini arrivano in silenzio",
    "dcui.url": "Indirizzo del webhook del canale",
    "dcui.urlPh": "https://discord.com/api/webhooks/…",
    "dcui.howTo": "Discord → impostazioni del canale → Integrazioni → Webhook → Nuovo webhook → Copia URL.",
    "dcui.saved": "Salvato ({mask}). Lascia vuoto per tenerlo.",
    "dcui.mention": "Menziona in caso di problemi",
    "dcui.m.none": "Nessuno",
    "dcui.m.here": "@here",
    "dcui.m.everyone": "@everyone",
    "dcui.m.role": "Un ruolo",
    "dcui.m.user": "Una persona",
    "dcui.mentionId": "ID del ruolo o dell'utente",
    "dcui.mentionHint": "Solo i problemi menzionano. Mai i ripristini o i test.",
    "dcui.thread": "ID del thread (facoltativo)",
    "dcui.threadHint": "Necessario per i canali forum; altrimenti lascia vuoto.",
    "dcui.dupHint": "Questo indirizzo è anche nella lista dei webhook. Viene inviato una sola volta, da qui.",
    "dcui.onToast": "Discord salvato.",
    "dcui.testOk": "Il test è arrivato su Discord.",
    "gcui.title": "Google Chat",
    "gcui.desc": "Avvisi in uno spazio Google Chat. Caduta e ritorno di ogni sito finiscono nello stesso thread.",
    "gcui.enabled": "Invia gli avvisi su Google Chat",
    "gcui.thread": "Ogni sito nel suo thread",
    "gcui.url": "Indirizzo del webhook dello spazio",
    "gcui.urlPh": "https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "gcui.howTo": "Google Chat da computer → il tuo spazio → la freccia accanto al nome → App e integrazioni → Aggiungi webhook → Salva → Copia link.",
    "gcui.workspace": "Funziona solo con Google Workspace Business o Enterprise. Su un normale account Gmail il pulsante «Aggiungi webhook» non c'è.",
    "gcui.saved": "Salvato ({mask}). Lascia vuoto per tenerlo.",
    "gcui.dupHint": "Questo indirizzo è anche nella lista dei webhook. Parte una sola volta, da qui.",
    "gcui.onToast": "Google Chat salvato.",
    "gcui.testOk": "La prova è arrivata su Google Chat.",
    "err.gcUrl": "Questo non è un webhook di Google Chat. Dovrebbe essere così: https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "err.gcNone": "Incolla prima l'indirizzo del webhook di Google Chat.",
    "err.gcFailed": "Google Chat non ha accettato la prova ({detail}).",
    "mon.legend": "Intervallo di controllo",
    "mon.m1": "1 minuto",
    "mon.m5": "5 minuti",
    "mon.m10": "10 minuti",
    "mon.intervalHint": "Più spesso controlli, prima lo sai, ma Google concede solo 90 minuti di esecuzione al giorno. Website Monitor divide da solo quel tempo per non fermarsi mai.",
    "mon.timeout": "Timeout in secondi",
    "mon.timeoutHint": "Quanto aspettare la risposta del sito. Tra 1 e 30. Un sito che non risponde in tempo conta come caduto.",
    "mon.retries": "Ricontrolli di conferma",
    "mon.retriesHint": "Quanti controlli in più dopo il primo errore prima di inviare l'avviso. Tra 0 e 5. Zero = avviso al primo errore.",
    "mon.save": "Salva le impostazioni",
    "mon.savedToast": "Impostazioni di controllo salvate.",
    "grp.nav": "Sezioni delle impostazioni",
    "grp.sites": "Siti",
    "grp.sitesD": "Cosa controlla Website Monitor.",
    "grp.when": "Controllo",
    "grp.whenD": "Quando partono i controlli.",
    "grp.alerts": "Avvisi",
    "grp.alertsD": "Dove vieni a sapere dei problemi. Attivane quanti vuoi.",
    "grp.history": "Cronologia",
    "grp.historyD": "Ogni incidente, conservato nel tuo calendario.",
    "grp.care": "Manutenzione",
    "grp.careD": "Backup, azzeramento e sostegno.",
    "hero.ok": "Funziona tutto",
    "hero.bad": "Qualcosa richiede la tua attenzione",
    "hero.idle": "Il controllo automatico è spento",
    "hero.empty": "Ancora niente da controllare",
    "hero.emptySub": "Aggiungi il primo sito nelle Impostazioni.",
    "grp.sitesT": "Cosa stai controllando",
    "grp.whenT": "Quando controlla",
    "grp.alertsT": "Dove vanno gli avvisi",
    "grp.historyT": "Cronologia degli incidenti",
    "grp.careT": "Manutenzione",
    "hero.sub": "{a} di {b} siti online · {meta}",

    "trg.title": "Controllo automatico",
    "trg.desc": "Avvia o ferma il controllo e scegli ogni quanto gira, quanto aspetta una risposta e quante volte conferma una caduta.",
    "trg.summary": "Intervallo: {n} min · Timeout: {s} s · Ricontrolli prima di un avviso: {r} · Usati nelle ultime 24 h: {u} su {b} min",
    "trg.quick": "Apri le impostazioni rapide in una pagina a parte",
    "set.err.interval": "Scegli un intervallo di controllo: {list} minuti.",
    "set.err.timeout": "Il timeout deve essere un numero intero tra {a} e {b} secondi.",
    "set.err.retries": "I ricontrolli devono essere un numero intero tra {a} e {b}.",
    "trg.start": "Avvia il controllo automatico",
    "trg.stop": "Ferma il controllo automatico",
    "trg.onToast": "Il controllo automatico è attivo.",
    "trg.offToast": "Il controllo automatico è fermo. Non riceverai più avvisi.",

    "bk.title": "Backup",
    "bk.desc": "Salva l'elenco dei siti come testo JSON o rimettilo al suo posto.",
    "bk.copy": "Copia l'elenco",
    "bk.paste": "Incolla un elenco",
    "bk.apply": "Sostituisci l'elenco con questo",
    "bk.copied": "Elenco copiato. Incollalo in un posto sicuro come backup.",
    "bk.shown": "L'elenco è nel riquadro qui sotto. Copialo da lì.",
    "bk.empty": "Il riquadro è vuoto. Incolla un elenco copiato prima.",
    "bk.notArray": "deve essere un elenco tra parentesi quadre [ ... ].",
    "bk.applied": { one: "Nuovo elenco applicato: {n} sito.", other: "Nuovo elenco applicato: {n} siti." },
    "bk.invalid": "Quel testo non è un elenco valido: {msg}",

    "don.title": "Ti piace Website Monitor?",
    "don.body": "È gratis, senza pubblicità e lo costruisce una sola persona a Tulcea nel tempo libero. Se ti ha risparmiato una brutta notte, un caffè lo tiene in vita.",
    "don.btn": "Dona con PayPal",
    "don.note": "Apre PayPal in una nuova scheda. Carta o conto PayPal, qualsiasi importo.",
    "don.made": "Fatto con cura a Tulcea, Romania",

    "fold.switch": "Ripiega i servizi spenti",

    "fold.hint": "Un servizio spento mostra solo il nome e un pulsante per aprirlo. Quelli accesi restano in vista.",

    "fold.open": "Apri",

    "fold.close": "Ripiega",

    "about.title": "L'autore",

    "about.lead": "Călin Cătălin Alexandru (z3r001) è architetto di sistemi e programmatore autodidatta di Tulcea, in Romania, con oltre 20 anni di reti, sicurezza informatica e spettro radio.",

    "about.p1": "Scrive C, C++, Python, PHP e JavaScript su Linux, Windows e macOS. Gli interessa più il meccanismo dietro che i pulsanti davanti: come viaggiano i dati, dove qualcosa può rompersi e come evitarlo.",

    "about.p2": "Website Monitor è nato da un suo bisogno: sapere per primo quando i suoi siti cadono, senza server e senza abbonamento. Ogni versione è stata provata su cadute vere, non solo sulla carta.",

    "about.motto": "«La tattica senza strategia è il rumore prima della sconfitta.» — Sun Tzu",

    "about.more": "Leggi di più",

    "about.less": "Mostra meno",

    "rst.title": "Azzera i contatori",
    "rst.desc": "Svuota i contatori di errori, le statistiche giornaliere e la memoria dei disservizi. Il foglio di calcolo resta intatto.",
    "rst.btn": "Azzera i contatori",
    "rst.confirm": "Sicuro? Premi di nuovo entro 4 secondi",
    "rst.done": "Contatori azzerati."
  }
};

// ===== i18n/nl.gs =====
// Website Monitor — Nederlands
// Auteur: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)
(globalThis.WM_I18N = globalThis.WM_I18N || {}).nl = {
  meta: { name: "Nederlands", plural: "one_other", dec: "," },
  strings: {
    "app.title": "Website Monitor — Dashboard",
    "web.denied.title": "Toegang geweigerd",
    "web.denied.body": "Toegang geweigerd. Dit dashboard is privé.",
    "menu.open": "Dashboard openen",
    "menu.run": "Alle sites nu controleren",
    "menu.trigger": "Automatische controle starten",

    "err.TIMEOUT.label": "Reageert niet op tijd",
    "err.TIMEOUT.plain": "De server antwoordde niet op tijd. Bezoekers zien een pagina die eindeloos blijft laden.",
    "err.TIMEOUT.advice": "Kijk of de server overbelast of gestopt is. Draait hij bij een host, kijk dan op hun statuspagina.",
    "err.DNS_FAILED.label": "Domein niet te vinden",
    "err.DNS_FAILED.plain": "Het adres van de site leidt nergens heen. Bezoekers krijgen ‘site niet bereikbaar’.",
    "err.DNS_FAILED.advice": "Controleer of het domein niet verlopen is en of de DNS-records bij je registrar kloppen.",
    "err.CERT_INVALID.label": "Ongeldig SSL-certificaat",
    "err.CERT_INVALID.plain": "De site werkt, maar het beveiligingscertificaat is verlopen of fout. Browsers tonen een rode waarschuwing die bezoekers wegjaagt.",
    "err.CERT_INVALID.advice": "Vernieuw het certificaat (Let's Encrypt, Cloudflare of je host) en zorg dat het precies dit domein dekt.",
    "err.CONNECTION_REFUSED.label": "Server weigert de verbinding",
    "err.CONNECTION_REFUSED.plain": "De server is er wel, maar houdt de deur voor iedereen dicht. Meestal is de webdienst gestopt.",
    "err.CONNECTION_REFUSED.advice": "Herstart de webserver (Apache/Nginx) of controleer de firewall.",
    "err.HTTP_ERROR.label": "Server antwoordt met een fout",
    "err.HTTP_ERROR.plain": "De server antwoordt, maar met een foutcode in plaats van de pagina.",
    "err.HTTP_ERROR.advice": "Kijk in de logs van de server of de applicatie (PHP, database).",
    "err.CONTENT_MISMATCH.label": "Verkeerde pagina",
    "err.CONTENT_MISMATCH.plain": "De pagina laadt, maar de inhoud klopt niet: de verwachte tekst ontbreekt of er verschijnt een foutmelding.",
    "err.CONTENT_MISMATCH.advice": "Open de site in een browser. Meestal ligt de database plat of is het hostingaccount geblokkeerd.",
    "err.UNKNOWN.label": "Onbekende fout",
    "err.UNKNOWN.plain": "De site kon niet worden gecontroleerd en de reden is onduidelijk.",
    "err.UNKNOWN.advice": "Open de site zelf en bekijk de logs.",

    "http.none": "geen antwoord",
    "http.ok": "OK",
    "http.server": "serverfout",
    "http.client": "fout in het verzoek",
    "http.301": "permanent verplaatst",
    "http.302": "tijdelijke doorverwijzing",
    "http.400": "ongeldig verzoek",
    "http.401": "inloggen vereist",
    "http.403": "toegang verboden",
    "http.404": "pagina niet gevonden",
    "http.408": "time-out van het verzoek",
    "http.429": "te veel verzoeken, de server remt af",
    "http.500": "interne serverfout",
    "http.502": "bad gateway, de server erachter antwoordt niet",
    "http.503": "dienst niet beschikbaar, overbelast of in onderhoud",
    "http.504": "gateway-time-out",
    "http.520": "Cloudflare: onbekende fout van de server",
    "http.521": "Cloudflare: de server ligt plat",
    "http.522": "Cloudflare: verbinding verlopen",
    "http.523": "Cloudflare: server onbereikbaar",
    "http.524": "Cloudflare: server deed er te lang over",
    "http.525": "Cloudflare: SSL-handshake mislukt",
    "http.526": "Cloudflare: ongeldig certificaat op de server",

    "u.second": { one: "{n} seconde", other: "{n} seconden" },
    "u.minute": { one: "{n} minuut", other: "{n} minuten" },
    "u.hour": { one: "{n} uur", other: "{n} uur" },
    "u.day": { one: "{n} dag", other: "{n} dagen" },
    "dur.and": "{a} en {b}",
    "dur.secDec": "{n} seconden",

    "status.up": "Werkt",
    "status.down": "Plat",
    "status.ssl": "Werkt, maar met een ongeldig certificaat",
    "status.content": "Laadt, maar toont verkeerde inhoud",
    "head.up": "{name} werkt weer",
    "head.down": "{name} ligt plat",
    "head.ssl": "{name}: probleem met het SSL-certificaat",
    "head.content": "{name}: de pagina toont verkeerde inhoud",
    "reason.upAfter": "Hij lag {d} plat. Bezoekers kunnen hem weer gebruiken.",
    "reason.up": "Bezoekers kunnen hem weer gebruiken.",
    "reason.http": "De server antwoordt met fout {code}. Bezoekers zien de site niet.",
    "since.down": "Plat sinds",
    "since.issue": "Probleem sinds",
    "alert.sinceFor": "{since} {t}, dus al {d}",
    "alert.recoveredAt": "Terug om {t}",
    "alert.between": "Tussen {a} en {b}.",
    "alert.nowResponse": "Antwoordt nu: {code}, in {ms}",
    "alert.batch": "gemeten als batch",
    "alert.whatToDo": "Wat je kunt doen: {advice}",
    "alert.code": "code {code}",
    "alert.nDown": { one: "{n} site plat", other: "{n} sites plat" },
    "alert.nUp": { one: "{n} terug", other: "{n} terug" },
    "common.serverTime": "Servertijd: {t}",

    "tg.test.title": "Telegram is verbonden",
    "tg.test.body": "Vanaf nu krijg je hier een melding wanneer een site platgaat en wanneer hij terug is.",

    "mail.label.down": "PLAT",
    "mail.label.ssl": "SSL-CERTIFICAAT",
    "mail.label.content": "VERKEERDE INHOUD",
    "mail.label.up": "TERUG",
    "mail.label.info": "INFO",
    "mail.lead.bad": { one: "Let op: een van je sites heeft aandacht nodig. Dit is er aan de hand.", other: "Let op: {n} van je sites hebben aandacht nodig. Dit is er aan de hand." },
    "mail.lead.good": { one: "Goed nieuws: alles is weer normaal.", other: "Goed nieuws: alle {n} sites zijn weer normaal." },
    "mail.lead.mixed": "Gemengd nieuws: {n} hebben nog problemen, {m} zijn terug. De ergste staan bovenaan.",
    "mail.s.downFor": "Plat sinds",
    "mail.s.wasDown": "Lag plat",
    "mail.s.response": "Antwoord",
    "mail.s.uptime": "Uptime 7 dagen",
    "mail.strip.title": "Laatste 30 dagen",
    "mail.strip.ago": "30 dagen geleden",
    "mail.strip.today": "Vandaag",
    "mail.strip.noData": "geen gegevens",
    "mail.details": "TECHNISCHE DETAILS",
    "mail.r.address": "Adres",
    "mail.r.status": "Status",
    "mail.r.http": "HTTP-code",
    "mail.r.response": "Reactietijd",
    "mail.r.downExact": "Exacte duur van de storing",
    "mail.r.unreported": "Storing niet op tijd gemeld",
    "mail.r.type": "Soort probleem",
    "mail.r.internal": "Interne code",
    "mail.r.message": "Technische melding",
    "mail.r.failures": "Fouten op rij",
    "mail.r.advice": "Wat je kunt doen",
    "mail.r.uptime7": "Beschikbaarheid, laatste 7 dagen",
    "mail.r.interval": "Gecontroleerd elke",
    "mail.r.ssl": "Controle SSL-certificaat",
    "mail.v.uptime7": "{pct}% ({ok} van {total} controles OK)",
    "mail.v.on": "aan",
    "mail.v.off": "uit",
    "mail.footer": "Verzonden door Website Monitor · servertijd {t}",
    "mail.subj.upAfter": "{name} werkt weer na {d}",
    "mail.att.none": "Nog geen geschiedenis om bij te voegen.",
    "mail.att.off": "Bijlagen met geschiedenis staan uit in de instellingen.",
    "mail.att.full": "de volledige controlegeschiedenis ({n} rijen{zip})",
    "mail.att.zip": ", gezipt omdat hij groot is",
    "mail.att.daily": "het dagelijkse beschikbaarheidsoverzicht ({n} site-dagen)",
    "mail.att.note": "Bijgevoegd: {list}. Beide openen direct in Excel of Google Sheets.",
    "mail.att.and": " en ",
    "mail.sheet.open": "Openen in Google Sheets",
    "mail.sheet.note": "Elke controle, actueel, in je Google Sheet",
    "mail.att.failed": "(De geschiedenis kon deze keer niet worden bijgevoegd.)",
    "mail.test.subject": "Website Monitor: test geslaagd",
    "mail.test.title": "Meldingsmails werken",
    "mail.test.body": "Hieronder zie je hoe elk soort melding eruitziet. Alleen voorbeelden: je sites zijn in orde.",
    "mail.test.pre": "Test geslaagd. Zo zien je meldingen eruit.",
    "mail.test.lead": "Hoi! Dit is maar een test, er is niets kapot. Zo weet je hoe een echte melding eruitziet.",

    "csv.h.time": "Datum en tijd",
    "csv.h.site": "Site",
    "csv.h.status": "Status",
    "csv.h.http": "HTTP-code",
    "csv.h.ms": "Reactietijd (ms)",
    "csv.h.type": "Soort probleem",
    "csv.h.details": "Details",
    "csv.h.retry": "Bevestigingsstap",
    "csv.h.alert": "Melding verzonden",
    "csv.d.site": "Site",
    "csv.d.day": "Dag",
    "csv.d.checks": "Controles",
    "csv.d.ok": "OK",
    "csv.d.pct": "Beschikbaarheid %",
    "csv.up": "WERKT",
    "csv.down": "PLAT",
    "csv.yes": "JA",
    "csv.no": "NEE",
    "csv.retry": "Hercontrole {n}",

    "cal.desc": "Storingen, automatisch gevonden door Website Monitor.",
    "cal.pending": "(wordt aangemaakt bij de eerste storing)",
    "cal.t.down": "PLAT · {name}",
    "cal.t.up": "OPGELOST · {name} · {d}",
    "cal.t.test": "TEST · Website Monitor",
    "cal.l.site": "Site: {v}",
    "cal.l.url": "URL: {v}",
    "cal.l.start": "Storing begonnen: {v}",
    "cal.l.back": "Terug: {v}",
    "cal.l.total": "Totale duur: {v}",
    "cal.l.firstOk": "Eerste goede antwoord: {code} in {ms}",
    "cal.l.what": "Wat er speelt: {v}",
    "cal.l.http": "HTTP-code: {v}",
    "cal.l.advice": "Wat je kunt doen: {v}",
    "cal.l.detail": "Detail: {v}",
    "cal.l.failures": "Fouten op rij: {v}",
    "cal.l.lastCheck": "Laatste controle: {v}",
    "cal.test.l1": "Testafspraak, aangemaakt vanuit het Website Monitor-dashboard.",
    "cal.test.l2": "Zie je hem, dan komen echte storingen precies in deze agenda. Je mag hem gerust verwijderen.",

    "hook.test.title": "Webhook verbonden",
    "hook.test.body": "Vanaf nu stuurt Website Monitor zijn meldingen ook hierheen.",

    "err.access": "Toegang geweigerd. Alleen de eigenaar van het script kan dit dashboard gebruiken.",
    "err.targetsArray": "De sitelijst moet een lijst zijn.",
    "err.targetInvalid": "Ongeldige instellingen voor ‘{name}’. Controleer de naam en het openbare adres (http/https).",
    "err.targetDuplicate": "Er bestaat al een site met de naam ‘{name}’. Gebruik unieke namen.",
    "err.targetNotFound": "Site ‘{name}’ staat niet in de lijst.",
    "err.tgBoth": "Zowel de bottoken als de Chat-ID zijn nodig.",
    "err.tgToken": "De bottoken ziet er niet goed uit (vorm 123456789:ABCdef...).",
    "err.tgChat": "De Chat-ID moet een getal zijn, bv. 123456789 of -100...",
    "err.tgNotConfigured": "Sla eerst de bottoken en de Chat-ID op.",
    "err.tgRejected": "Telegram weigerde het bericht. Controleer of je /start naar de bot hebt gestuurd en of de ID klopt.",
    "err.mailInvalid": "‘{addr}’ lijkt geen geldig e-mailadres.",
    "err.mailMax": "Maximaal {n} ontvangers. Google beperkt hoeveel e-mails een script per dag mag versturen.",
    "err.mailNone": "Vul minstens één e-mailadres in.",
    "err.mailSaveFirst": "Sla eerst minstens één e-mailadres op.",
    "err.mailFailed": "De e-mail is niet verstuurd. Controleer het adres of de dagelijkse limiet van Google (zie Executions in de editor).",
    "err.calCustomMissing": "De eigen agenda-ID ontbreekt of is ongeldig.",
    "err.calNotFound": "Agenda ‘{id}’ bestaat niet of je hebt er geen toegang toe.",
    "err.calIdInvalid": "Ongeldige agenda-ID. Je vindt hem in Google Agenda → Agenda-instellingen → Agenda integreren.",
    "err.calNotEnabled": "Zet het agendalogboek eerst aan en sla op.",
    "err.busy": "Er loopt nu al een andere controle. Probeer het over een paar seconden opnieuw.",
    "err.hookUrl": "Een webhookadres moet met https:// beginnen en naar een openbare server wijzen.",
    "err.hookNtfy": "Gebruik voor ntfy het volledige topicadres, bv. https://ntfy.sh/mijn-meldingen.",
    "err.hookMax": "Maximaal {n} webhooks.",
    "err.hookNone": "Voeg eerst minstens één webhookadres toe.",
    "err.hookSecret": "Het ondertekeningsgeheim moet minstens 16 tekens hebben, of leeg blijven.",
    "err.hookFailed": "Geen enkele webhook accepteerde de test ({detail}). Controleer het adres.",

    "ui.loading": "Laden...",
    "ui.updatedAt": "Bijgewerkt om {t}",
    "ui.navAria": "Hoofdonderdelen",
    "ui.tab.dashboard": "Dashboard",
    "ui.tab.settings": "Instellingen",
    "ui.auto.title": "Het dashboard ververst zichzelf elke minuut",
    "ui.auto.off": "Auto: uit",
    "ui.auto.on": "Auto: elke minuut",
    "ui.auto.toast": "Het dashboard ververst zichzelf nu elke minuut.",
    "ui.theme.aria": "Wisselen tussen donker en licht thema",
    "ui.theme.dark": "Thema: donker",
    "ui.theme.light": "Thema: licht",
    "ui.lang.aria": "Taal",
    "ui.lang.toast": "Taal gewijzigd.",
    "ui.refresh": "Verversen",
    "ui.runNow": "Nu controleren",
    "ui.busy.loading": "Laden...",
    "ui.busy.checking": "Controleren...",
    "ui.busy.saving": "Opslaan...",
    "ui.busy.sending": "Versturen...",
    "ui.busy.creating": "Aanmaken...",
    "ui.busy.applying": "Toepassen...",
    "ui.busy.resetting": "Resetten...",
    "ui.busy.verifying": "Toegang controleren...",
    "ui.toast.allChecked": "Alle sites gecontroleerd.",
    "ui.toast.loadFail": "Gegevens konden niet worden geladen: {msg}",
    "ui.common.save": "Opslaan",
    "ui.common.sendTest": "Test versturen",
    "ui.common.off": "Uit",
    "ui.common.active": "Actief",
    "ui.common.error": "Fout",

    "kpi.uptime.label": "Beschikbaarheid · 7 dagen",
    "kpi.uptime.meta0": "Alle actieve sites",
    "kpi.uptime.checks": { one: "{n} controle in de laatste 7 dagen", other: "{n} controles in de laatste 7 dagen" },
    "kpi.uptime.none": "Verschijnt na de eerste controles",
    "kpi.online.label": "Sites die werken",
    "kpi.online.problems": { one: "{n} site heeft problemen", other: "{n} sites hebben problemen" },
    "kpi.online.allPaused": "alles werkt · {n} gepauzeerd",
    "kpi.online.all": "alles werkt",
    "kpi.lat.label": "Gemiddelde reactietijd",
    "kpi.lat.meta0": "Hoe lang een bezoeker op de eerste byte wacht",
    "kpi.lat.range": "snelste {a} ms · traagste {b} ms",
    "kpi.lat.none": "Druk op ‘Nu controleren’ om te meten",
    "kpi.eng.label": "Automatische controle",
    "kpi.eng.on": "Aan",
    "kpi.eng.off": "Uit",
    "kpi.eng.channels": "Meldingen via {list}",
    "kpi.eng.none": "Geen meldingen ingesteld: je merkt niet wanneer een site platgaat!",
    "ch.telegram": "Telegram",
    "ch.email": "e-mail",
    "ch.webhook": "webhooks",
    "ch.calendar": "Agenda",

    "chart.title": "Reactietijd, controle na controle",
    "chart.desc": "Beweeg met de muis of tik op de grafiek. Rode stip = plat, gele stip = traag (meer dan 1,5 seconde).",
    "chart.filterAria": "Grafiek filteren op site",
    "chart.aria": "Grafiek van de reactietijd",
    "chart.all": "Alle sites",
    "chart.empty": "Druk op ‘Nu controleren’ om de eerste punten te zien.",
    "chart.summary": "Wat de grafiek toont, punt voor punt: {list}.",
    "chart.up": "werkt",
    "chart.down": "plat",
    "chart.code": "code {code} · {ms} ms",

    "sites.title": "Je sites",
    "sites.desc": "Hoe het nu met elke site gaat en hoe hij de laatste 7 dagen draaide.",
    "sites.add": "+ Site toevoegen",
    "sites.empty": "Nog geen sites. Druk op ‘+ Site toevoegen’ voor de eerste.",
    "badge.paused": "Gepauzeerd",
    "badge.down": "Plat",
    "badge.ssl": "SSL-probleem",
    "badge.content": "Verkeerde inhoud",
    "badge.up": "Werkt",
    "badge.unchecked": "Niet gecontroleerd",
    "m.code": "Code",
    "m.response": "Antwoord",
    "m.days7": "7 dagen",
    "m.every": "Elke",
    "m.everyVal": "{n} min",
    "card.reason": "{label} · sinds {t}",
    "tag.sslOn": "SSL gecontroleerd",
    "tag.sslOff": "SSL genegeerd",
    "tag.redirOn": "Volgt doorverwijzingen",
    "tag.redirOff": "Geen doorverwijzingen",
    "tag.content": "Controleert inhoud",
    "tag.calendar": "Storing in agenda",
    "tag.failsRow": { one: "{n} fout op rij", other: "{n} fouten op rij" },
    "tag.failOf": "Fout {n} van {m} vóór melding",
    "card.last": "Laatste controle: {t}",
    "card.never": "Nog niet gecontroleerd",
    "card.check": "Controleren",
    "card.edit": "Bewerken",
    "card.checkedToast": "‘{name}’ gecontroleerd.",

    "log.title": "Laatste controles",
    "log.desc": "De laatste 30 rijen uit de spreadsheet, nieuwste bovenaan.",
    "log.h.when": "Wanneer",
    "log.h.site": "Site",
    "log.h.status": "Status",
    "log.h.code": "Code",
    "log.h.resp": "Antwoord",
    "log.h.what": "Wat er gebeurde",
    "log.h.alert": "Melding",
    "log.empty": "Nog geen rijen. Het logboek wordt alleen geschreven als het script aan een Google Sheet gekoppeld is.",
    "log.ok": "Alles goed",
    "log.sent": "Verzonden",

    "cfg.sites.title": "Sites",
    "cfg.sites.desc": "Pauzeer, bewerk of verwijder elke site.",
    "cfg.sites.new": "+ Nieuwe site",
    "cfg.sites.empty": "De lijst is leeg. Voeg met het formulier hieronder een site toe.",
    "cfg.sub": "{url} · elke {n} min · SSL {ssl}",
    "cfg.ssl.on": "gecontroleerd",
    "cfg.ssl.off": "genegeerd",
    "cfg.pause": "Pauzeren",
    "cfg.resume": "Hervatten",
    "cfg.delete": "Verwijderen",
    "cfg.confirmDelete": "Zeker? Druk nog eens",

    "ed.addTitle": "Site toevoegen",
    "ed.editTitle": "Bewerken: {name}",
    "ed.desc": "Wordt in het script opgeslagen zodra je op de knop hieronder drukt.",
    "ed.cancel": "Annuleren",
    "ed.name": "Korte naam *",
    "ed.namePh": "bv. mijn_site",
    "ed.nameHint": "Alleen letters, cijfers, _ of -. Zo verschijnt hij in meldingen.",
    "ed.url": "Adres van de site *",
    "ed.urlHint": "Met http:// of https:// ervoor.",
    "ed.codes": "Antwoordcodes die ‘werkt’ betekenen",
    "ed.codesHint": "Gescheiden door komma's. Meestal alleen 200.",
    "ed.interval": "Controleren elke (minuten)",
    "ed.intervalHint": "Standaard 10. Niet vaker dan de automatische controle hierboven. Maximaal 1440 (een dag).",
    "ed.expect": "Tekst die op de pagina moet staan (optioneel)",
    "ed.expectPh": "Bv. de sitenaam in de footer",
    "ed.expectHint": "Laadt de pagina maar ontbreekt deze tekst, dan telt de site als plat.",
    "ed.forbid": "Tekst die betekent dat de pagina kapot is (optioneel)",
    "ed.forbidHint": "Gescheiden door komma's. Vangt pagina's met een dode database of geblokkeerd account die er anders goed uitzien.",
    "ed.enabled": "Deze site controleren",
    "ed.ssl": "Ook het SSL-certificaat controleren (aanbevolen)",
    "ed.redir": "Doorverwijzingen volgen (301 / 302)",
    "ed.add": "Site toevoegen",
    "ed.save": "Wijzigingen opslaan",
    "ed.invalid": "Vul een naam in en een adres dat met http:// of https:// begint",
    "ed.savedToast": "‘{name}’ opgeslagen.",
    "ed.addedToast": "‘{name}’ toegevoegd. Druk op ‘Nu controleren’ om hem te testen.",
    "ed.resumedToast": "‘{name}’ wordt weer gecontroleerd.",
    "ed.pausedToast": "‘{name}’ is gepauzeerd.",
    "ed.deletedToast": "‘{name}’ verwijderd.",

    "tg.title": "Telegram-meldingen",
    "tg.desc": "De token blijft verborgen in de scriptinstellingen. Hij staat niet in de code en komt nooit in de browser.",
    "tg.badge.off": "Niet ingesteld",
    "tg.token": "Bottoken (van @BotFather)",
    "tg.show": "Tonen",
    "tg.hide": "Verbergen",
    "tg.showAria": "Token tonen of verbergen",
    "tg.tokenHint": "Plak de volledige token die je van @BotFather kreeg.",
    "tg.tokenSaved": "De token is opgeslagen ({mask}). Laat leeg om hem te houden.",
    "tg.chat": "Chat-ID (van jou of van een groep)",
    "tg.chatPh": "bv. 123456789 of -1001234567890",
    "tg.chatHint": "Stuur /start naar de bot vóór de eerste test, anders weigert Telegram het bericht.",
    "tg.noChat": "De Chat-ID ontbreekt.",
    "tg.savedToast": "Telegram opgeslagen. Druk op ‘Test versturen’ om te controleren.",
    "tg.testOk": "Het testbericht is aangekomen op Telegram.",

    "mailui.title": "E-mailmeldingen",
    "mailui.desc": "Bovenaan kort wat er gebeurde, daaronder de technische details. De volledige geschiedenis komt als link naar je spreadsheet of als bijlage.",
    "mailui.legendAria": "Wat de kleuren in de e-mail betekenen",
    "mailui.leg.down": "Plat",
    "mailui.leg.ssl": "SSL-certificaat",
    "mailui.leg.content": "Verkeerde inhoud",
    "mailui.leg.up": "Terug",
    "mailui.enabled": "Meldingen ook per e-mail versturen",
    "mailui.hist": "Geschiedenis in de e-mail",
    "mailui.hist.link": "Link naar mijn Google Sheet (zoals het originele script)",
    "mailui.hist.attach": "Bijgevoegde CSV-bestanden",
    "mailui.hist.both": "Allebei",
    "mailui.hist.noSheet": "Dit script zit niet in een Google Sheet, dus je krijgt de bestanden als bijlage.",
    "mailui.to": "Aan",
    "mailui.toPh": "jij@voorbeeld.nl",
    "mailui.toHint": "Meerdere adressen gescheiden door komma's, maximaal 10. Leeg = het adres van je Google-account.",
    "mailui.noAddr": "Geen adres",
    "mailui.onToast": "E-mailmeldingen staan aan.",
    "mailui.offToast": "E-mailmeldingen staan uit.",
    "mailui.saveFirst": "Sla eerst je wijzigingen op en verstuur dan de test.",
    "mailui.testOk": "Test verstuurd naar {to}.",
    "mailui.testLinked": "Test verstuurd naar {to}, met de link naar je Google Sheet.",
    "mailui.testOkAtt": { one: "Test verstuurd naar {to}, met {n} bijlage.", other: "Test verstuurd naar {to}, met {n} bijlagen." },

    "calui.title": "Storingen in Google Agenda",
    "calui.desc": "Elke bevestigde storing wordt een rood blok dat groeit zolang de site plat ligt en groen wordt als hij terug is.",
    "calui.enabled": "Storingen in Google Agenda zetten",
    "calui.which": "Welke agenda",
    "calui.optDedicated": "Eigen agenda ‘Website Monitor — Incidents’ (aanbevolen)",
    "calui.optDefault": "Mijn hoofdagenda",
    "calui.optCustom": "Een andere agenda (via ID)",
    "calui.hint": "De eigen agenda wordt automatisch aangemaakt; je kunt hem verbergen of een eigen kleur geven.",
    "calui.writesTo": "Schrijft naar: {name}",
    "calui.id": "Agenda-ID",
    "calui.idHint": "Google Agenda → Agenda-instellingen → Agenda integreren → Agenda-ID.",
    "calui.test": "Testafspraak aanmaken",
    "calui.open": { one: "{n} open storing", other: "{n} open storingen" },
    "calui.needId": "Vul de agenda-ID in of kies een andere optie.",
    "calui.onToast": "Klaar, storingen gaan nu naar de agenda.",
    "calui.offToast": "Agenda staat uit.",
    "calui.testOk": "Testafspraak toegevoegd aan ‘{name}’ om {t}.",

    "hookui.title": "Webhooks: IFTTT, Make, Zapier, Home Assistant…",
    "hookui.desc": "Stuurt elke melding naar een automatiseringsdienst. Van daaruit bereik je telefoons, slimme speakers, lampen, Slack en duizenden apps.",
    "hookui.uses": "Waarmee je het kunt koppelen: IFTTT (belt je telefoon of stuurt een sms), Make en Zapier (zetten een rij in een sheet, sturen een e-mail of bericht in duizenden apps), n8n (automatiseringen op je eigen server), Home Assistant (zet een lamp op rood of meldt het op een slimme speaker), Slack, Google Chat en Discord (een bericht in het teamkanaal), ntfy (melding op je telefoon, zonder account). Kies de dienst, plak het adres dat je daar krijgt en druk op ‘Test versturen’.",
    "hookui.enabled": "Meldingen naar webhooks sturen",
    "hookui.preset": "Formaat",
    "hookui.url": "Adres",
    "hookui.urlPh": "https://…",
    "hookui.saved": "Opgeslagen ({mask}). Laat leeg om hem te houden.",
    "hookui.add": "+ Webhook toevoegen",
    "hookui.remove": "Verwijderen",
    "hookui.hint": "Webhookadressen bevatten geheime sleutels en blijven daarom verborgen in de scriptinstellingen. Maximaal 10.",
    "hookui.secret": "Ondertekeningsgeheim (optioneel)",
    "hookui.secretPh": "minstens 16 tekens",
    "hookui.secretSaved": "Er is een geheim opgeslagen. Laat leeg om het te houden, typ ‘-’ om het te verwijderen.",
    "hookui.secretHint": "Als het is ingesteld, draagt elk verzoek een X-WM-Signature-header (HMAC-SHA256), zodat de ontvanger kan nagaan dat het van jou komt.",
    "hookui.p.generic": "JSON — Make, Zapier, n8n, Home Assistant",
    "hookui.p.ifttt": "IFTTT (Webhooks)",
    "hookui.p.discord": "Discord",
    "hookui.p.slack": "Slack / Mattermost",
    "hookui.p.gchat": "Google Chat",
    "hookui.p.ntfy": "ntfy — push naar je telefoon",
    "hookui.onToast": "Webhooks opgeslagen.",
    "hookui.testOk": { one: "De test bereikte {k} van {n} webhook.", other: "De test bereikte {k} van {n} webhooks." },
    "hookui.none": "Nog geen webhooks.",

    "ch.customhook": "eigen webhook",
    "err.cwMethod": "Kies POST, PUT of GET.",
    "err.cwUrl": "Het adres van de eigen webhook moet met https:// beginnen, naar een openbare server wijzen en mag velden alleen na het domein gebruiken.",
    "err.cwTooLong": "Het sjabloon is te lang (maximaal {n} tekens).",
    "err.cwField": "Onbekend veld: {name}. Gebruik alleen de velden onder het sjabloon.",
    "err.cwJson": "Het sjabloon begint als JSON maar is geen geldige JSON. Controleer komma's, aanhalingstekens en accolades.",
    "err.cwHeader": "De extra header heeft een ongeldige naam of waarde (alleen letters, cijfers en streepjes; geen regeleinden).",
    "err.cwNone": "Plak eerst een webhook-adres.",
    "err.cwFailed": "Je webhook accepteerde de test niet ({detail}). Controleer adres en methode.",
    "cwui.title": "Eigen webhooks",
    "cwui.desc": "Plak een willekeurig adres en Website Monitor roept het bij elke melding aan: je eigen API, Node-RED, een PHP-script, alles wat HTTPS spreekt.",
    "cwui.enabled": "Eigen webhook gebruiken",
    "cwui.url": "Webhook-adres",
    "cwui.urlPh": "https://jouw-server.example/hook",
    "cwui.saved": "Opgeslagen ({mask}). Laat leeg om te behouden.",
    "cwui.method": "Methode",
    "cwui.template": "Request-body (optioneel)",
    "cwui.templatePh": "Leeg = standaard-JSON met alle meldingen.",
    "cwui.templateHint": "Begint met { of [ → verstuurd als JSON, waarden automatisch ge-escaped. Anders → platte tekst. Eén verzoek per site.",
    "cwui.fields": "Velden — tik om in te voegen",
    "cwui.getHint": "GET heeft geen body. Zet de velden in het adres, bijv. ?site={{site}}&status={{status}}.",
    "cwui.header": "Extra header (optioneel)",
    "cwui.headerName": "Headernaam, bijv. Authorization",
    "cwui.headerValue": "Headerwaarde, bijv. Bearer …",
    "cwui.headerSaved": "Er is een waarde opgeslagen. Laat leeg om te behouden, typ „-” om te verwijderen.",
    "cwui.headerHint": "Voor een token dat je server verwacht. De waarde blijft verborgen in de scriptinstellingen.",
    "cwui.signHint": "Ondertekend met hetzelfde geheim als de webhooks hierboven (X-WM-Signature), als je er een hebt ingesteld.",
    "cwui.onToast": "Eigen webhook opgeslagen.",
    "cwui.testOk": "De test heeft je webhook bereikt ({method}).",
    "cwui.advanced": "Geavanceerd",
    "err.cwMax": "Je kunt maximaal {n} eigen webhooks hebben.",
    "err.cwGone": "Die webhook bestaat niet meer. Vernieuw de pagina.",
    "err.cwTooBig": "Deze webhook is te groot om op te slaan (Google bewaart maximaal 9 KB per instelling). Maak de body korter.",
    "err.hookTooBig": "De webhooklijst is te groot om op te slaan (Google bewaart maximaal 9 KB per instelling). Verwijder er een paar of gebruik kortere adressen.",
    "cwui.add": "+ Nog een webhook toevoegen",
    "cwui.label": "Naam (optioneel)",
    "cwui.labelPh": "bijv. Node-RED, mijn API",
    "cwui.delete": "Verwijderen",
    "cwui.deleted": "Webhook verwijderd.",
    "cwui.unnamed": "Webhook {n}",
    "cwui.empty": "Nog geen eigen webhook. Voeg er een toe en plak het adres.",
    "cwui.unsaved": "Nieuw, nog niet opgeslagen",
    "cwui.count": "{k} van {n}",
    "cwui.clearHint": "Typ „-” om het opgeslagen adres te verwijderen.",
    "cwui.retype": "Het opgeslagen adres is verborgen. Plak het volledige adres opnieuw en voeg dan de velden toe.",
    "ch.discord": "Discord",
    "err.dcUrl": "Dat is geen Discord-kanaalwebhook. Hij ziet er zo uit: https://discord.com/api/webhooks/123…/abc…",
    "err.dcNone": "Plak eerst het Discord-webhookadres.",
    "err.dcMentionId": "De rol- of gebruikers-ID heeft 17–20 cijfers. In Discord: Instellingen → Geavanceerd → Ontwikkelaarsmodus, dan rechtsklik → ID kopiëren.",
    "err.dcThread": "De thread-ID heeft 17–20 cijfers.",
    "err.dcFailed": "Discord accepteerde de test niet ({detail}).",
    "dc.f.status": "Status",
    "dc.f.http": "HTTP-code",
    "dc.f.ms": "Reactie",
    "dc.f.down": "Was down",
    "dc.f.advice": "Wat te doen",
    "dcui.title": "Discord",
    "dcui.desc": "Gekleurde meldingen rechtstreeks in een Discord-kanaal, met een ping als er iets stukgaat.",
    "dcui.enabled": "Meldingen naar Discord sturen",
    "dcui.silent": "Herstel komt geluidloos binnen",
    "dcui.url": "Webhookadres van het kanaal",
    "dcui.urlPh": "https://discord.com/api/webhooks/…",
    "dcui.howTo": "Discord → kanaalinstellingen → Integraties → Webhooks → Nieuwe webhook → URL kopiëren.",
    "dcui.saved": "Opgeslagen ({mask}). Laat leeg om te behouden.",
    "dcui.mention": "Ping bij problemen",
    "dcui.m.none": "Niemand",
    "dcui.m.here": "@here",
    "dcui.m.everyone": "@everyone",
    "dcui.m.role": "Een rol",
    "dcui.m.user": "Een persoon",
    "dcui.mentionId": "Rol- of gebruikers-ID",
    "dcui.mentionHint": "Alleen problemen pingen. Herstel en tests nooit.",
    "dcui.thread": "Thread-ID (optioneel)",
    "dcui.threadHint": "Nodig voor forumkanalen; anders leeg laten.",
    "dcui.dupHint": "Dit adres staat ook in de webhooklijst. Het wordt maar één keer verstuurd, vanaf hier.",
    "dcui.onToast": "Discord opgeslagen.",
    "dcui.testOk": "De test is aangekomen op Discord.",
    "gcui.title": "Google Chat",
    "gcui.desc": "Meldingen in een Google Chat-ruimte. Storing en herstel van elke site komen in dezelfde thread.",
    "gcui.enabled": "Meldingen naar Google Chat sturen",
    "gcui.thread": "Elke site in een eigen thread",
    "gcui.url": "Webhookadres van de ruimte",
    "gcui.urlPh": "https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "gcui.howTo": "Google Chat op de computer → je ruimte → het pijltje naast de naam → Apps en integraties → Webhooks toevoegen → Opslaan → Link kopiëren.",
    "gcui.workspace": "Werkt alleen met Google Workspace Business of Enterprise. Bij een gewoon Gmail-account ontbreekt de knop ‘Webhooks toevoegen’.",
    "gcui.saved": "Opgeslagen ({mask}). Laat leeg om het te houden.",
    "gcui.dupHint": "Dit adres staat ook in de webhooklijst. Het gaat één keer de deur uit, vanaf hier.",
    "gcui.onToast": "Google Chat opgeslagen.",
    "gcui.testOk": "De test is aangekomen in Google Chat.",
    "err.gcUrl": "Dat is geen Google Chat-webhook. Zo hoort hij eruit te zien: https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "err.gcNone": "Plak eerst het webhookadres uit Google Chat.",
    "err.gcFailed": "Google Chat heeft de test niet geaccepteerd ({detail}).",
    "mon.legend": "Controle-interval",
    "mon.m1": "1 minuut",
    "mon.m5": "5 minuten",
    "mon.m10": "10 minuten",
    "mon.intervalHint": "Hoe vaker je controleert, hoe sneller je het weet, maar Google geeft maar 90 minuten looptijd per dag. Website Monitor verdeelt die tijd zelf, zodat hij nooit stopt.",
    "mon.timeout": "Time-out in seconden",
    "mon.timeoutHint": "Hoelang op een antwoord van de site wordt gewacht. Tussen 1 en 30. Wie niet op tijd antwoordt, telt als offline.",
    "mon.retries": "Bevestigingscontroles",
    "mon.retriesHint": "Hoeveel extra controles na de eerste fout voordat de melding vertrekt. Tussen 0 en 5. Nul = melding bij de eerste fout.",
    "mon.save": "Instellingen opslaan",
    "mon.savedToast": "Controle-instellingen opgeslagen.",
    "grp.nav": "Onderdelen van de instellingen",
    "grp.sites": "Sites",
    "grp.sitesD": "Wat Website Monitor in de gaten houdt.",
    "grp.when": "Controle",
    "grp.whenD": "Wanneer de controles draaien.",
    "grp.alerts": "Meldingen",
    "grp.alertsD": "Waar je over problemen hoort. Zet er zoveel aan als je wilt.",
    "grp.history": "Geschiedenis",
    "grp.historyD": "Elk incident, bewaard in je agenda.",
    "grp.care": "Onderhoud",
    "grp.careD": "Back-up, reset en steun.",
    "hero.ok": "Alles werkt",
    "hero.bad": "Iets heeft je aandacht nodig",
    "hero.idle": "Automatische controle staat uit",
    "hero.empty": "Nog niets om te bewaken",
    "hero.emptySub": "Voeg je eerste site toe in Instellingen.",
    "grp.sitesT": "Wat je bewaakt",
    "grp.whenT": "Wanneer het controleert",
    "grp.alertsT": "Waar meldingen heen gaan",
    "grp.historyT": "Geschiedenis van incidenten",
    "grp.careT": "Onderhoud",
    "hero.sub": "{a} van {b} sites online · {meta}",

    "trg.title": "Automatische controle",
    "trg.desc": "Start of stop de controle en kies hoe vaak die loopt, hoelang hij op een antwoord wacht en hoe vaak hij een storing bevestigt.",
    "trg.summary": "Interval: {n} min · Time-out: {s} s · Hercontroles vóór een melding: {r} · Gebruikt in de laatste 24 u: {u} van {b} min",
    "trg.quick": "Snelle instellingen op een aparte pagina openen",
    "set.err.interval": "Kies een controle-interval: {list} minuten.",
    "set.err.timeout": "De time-out moet een geheel getal tussen {a} en {b} seconden zijn.",
    "set.err.retries": "Het aantal hercontroles moet een geheel getal tussen {a} en {b} zijn.",
    "trg.start": "Automatische controle starten",
    "trg.stop": "Automatische controle stoppen",
    "trg.onToast": "Automatische controle staat aan.",
    "trg.offToast": "Automatische controle staat uit. Je krijgt geen meldingen meer.",

    "bk.title": "Back-up",
    "bk.desc": "Sla de sitelijst op als JSON-tekst, of zet hem terug.",
    "bk.copy": "Lijst kopiëren",
    "bk.paste": "Lijst plakken",
    "bk.apply": "Lijst hiermee vervangen",
    "bk.copied": "Lijst gekopieerd. Plak hem ergens veilig als back-up.",
    "bk.shown": "De lijst staat in het vak hieronder. Kopieer hem daaruit.",
    "bk.empty": "Het vak is leeg. Plak een lijst die je eerder kopieerde.",
    "bk.notArray": "het moet een lijst tussen vierkante haken zijn [ ... ].",
    "bk.applied": { one: "Nieuwe lijst toegepast: {n} site.", other: "Nieuwe lijst toegepast: {n} sites." },
    "bk.invalid": "Die tekst is geen geldige lijst: {msg}",

    "don.title": "Vind je Website Monitor goed?",
    "don.body": "Gratis, zonder reclame en gebouwd door één persoon in Tulcea in zijn vrije tijd. Heeft hij je een slechte nacht bespaard, dan houdt een koffie hem in leven.",
    "don.btn": "Doneren met PayPal",
    "don.note": "Opent PayPal in een nieuw tabblad. Kaart of PayPal-account, elk bedrag.",
    "don.made": "Met zorg gemaakt in Tulcea, Roemenië",

    "fold.switch": "Uitgeschakelde diensten inklappen",

    "fold.hint": "Een uitgeschakelde dienst toont alleen zijn naam en een knop om hem te openen. Ingeschakelde blijven zichtbaar.",

    "fold.open": "Openen",

    "fold.close": "Inklappen",

    "about.title": "Over de maker",

    "about.lead": "Călin Cătălin Alexandru (z3r001) is systeemarchitect en autodidact programmeur uit Tulcea, Roemenië, met meer dan 20 jaar in netwerken, IT-beveiliging en het radiospectrum.",

    "about.p1": "Hij schrijft C, C++, Python, PHP en JavaScript op Linux, Windows en macOS. Hij is meer geïnteresseerd in het mechaniek erachter dan in de knoppen ervoor: hoe data stroomt, waar iets kan breken en hoe je dat voorkomt.",

    "about.p2": "Website Monitor ontstond uit een eigen behoefte: als eerste weten wanneer zijn sites platgaan, zonder server en zonder abonnement. Elke versie is uitgeprobeerd op echte storingen, niet alleen op papier.",

    "about.motto": "‘Tactiek zonder strategie is het lawaai voor de nederlaag.’ — Sun Tzu",

    "about.more": "Lees meer",

    "about.less": "Minder tonen",

    "rst.title": "Tellers resetten",
    "rst.desc": "Wist de fouttellers, de dagstatistieken en het storingsgeheugen. De spreadsheet blijft onaangeroerd.",
    "rst.btn": "Tellers resetten",
    "rst.confirm": "Zeker? Druk binnen 4 seconden nog eens",
    "rst.done": "Tellers gewist."
  }
};

// ===== i18n/pl.gs =====
// Website Monitor — Polski
// Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)
(globalThis.WM_I18N = globalThis.WM_I18N || {}).pl = {
  meta: { name: "Polski", plural: "pl", dec: "," },
  strings: {
    "app.title": "Website Monitor — Panel",
    "web.denied.title": "Odmowa dostępu",
    "web.denied.body": "Odmowa dostępu. Ten panel jest prywatny.",
    "menu.open": "Otwórz panel",
    "menu.run": "Sprawdź teraz wszystkie strony",
    "menu.trigger": "Włącz automatyczne sprawdzanie",

    "err.TIMEOUT.label": "Nie odpowiada na czas",
    "err.TIMEOUT.plain": "Serwer nie odpowiedział na czas. Odwiedzający widzą stronę, która ładuje się bez końca.",
    "err.TIMEOUT.advice": "Sprawdź, czy serwer nie jest przeciążony albo zatrzymany. Jeśli to hosting, zajrzyj na jego stronę statusu.",
    "err.DNS_FAILED.label": "Nie można znaleźć domeny",
    "err.DNS_FAILED.plain": "Adres strony prowadzi donikąd. Odwiedzający widzą „nie można połączyć się z witryną”.",
    "err.DNS_FAILED.advice": "Sprawdź, czy domena nie wygasła i czy rekordy DNS u rejestratora są poprawne.",
    "err.CERT_INVALID.label": "Nieważny certyfikat SSL",
    "err.CERT_INVALID.plain": "Strona działa, ale certyfikat bezpieczeństwa wygasł albo jest błędny. Przeglądarki pokazują czerwone ostrzeżenie, które odstrasza odwiedzających.",
    "err.CERT_INVALID.advice": "Odnów certyfikat (Let's Encrypt, Cloudflare albo hosting) i upewnij się, że obejmuje dokładnie tę domenę.",
    "err.CONNECTION_REFUSED.label": "Serwer odrzuca połączenie",
    "err.CONNECTION_REFUSED.plain": "Serwer istnieje, ale zamyka drzwi przed wszystkimi. Zwykle usługa WWW jest zatrzymana.",
    "err.CONNECTION_REFUSED.advice": "Uruchom ponownie serwer WWW (Apache/Nginx) albo sprawdź zaporę.",
    "err.HTTP_ERROR.label": "Serwer odpowiada błędem",
    "err.HTTP_ERROR.plain": "Serwer odpowiada, ale kodem błędu zamiast stroną.",
    "err.HTTP_ERROR.advice": "Zajrzyj do logów serwera albo aplikacji (PHP, baza danych).",
    "err.CONTENT_MISMATCH.label": "Zła strona",
    "err.CONTENT_MISMATCH.plain": "Strona się ładuje, ale treść jest nie ta: brakuje oczekiwanego tekstu albo pojawia się komunikat o błędzie.",
    "err.CONTENT_MISMATCH.advice": "Otwórz stronę w przeglądarce. Najczęściej padła baza danych albo konto hostingowe jest zawieszone.",
    "err.UNKNOWN.label": "Nieznany błąd",
    "err.UNKNOWN.plain": "Nie udało się sprawdzić strony, a powód nie jest jasny.",
    "err.UNKNOWN.advice": "Otwórz stronę samodzielnie i przejrzyj logi.",

    "http.none": "brak odpowiedzi",
    "http.ok": "OK",
    "http.server": "błąd serwera",
    "http.client": "błąd żądania",
    "http.301": "przeniesiono na stałe",
    "http.302": "tymczasowe przekierowanie",
    "http.400": "błędne żądanie",
    "http.401": "wymagane logowanie",
    "http.403": "dostęp zabroniony",
    "http.404": "nie znaleziono strony",
    "http.408": "przekroczono czas żądania",
    "http.429": "za dużo żądań, serwer ogranicza ruch",
    "http.500": "wewnętrzny błąd serwera",
    "http.502": "zła brama, serwer za nią nie odpowiada",
    "http.503": "usługa niedostępna, przeciążona albo w konserwacji",
    "http.504": "przekroczono czas bramy",
    "http.520": "Cloudflare: nieznany błąd serwera",
    "http.521": "Cloudflare: serwer nie działa",
    "http.522": "Cloudflare: przekroczono czas połączenia",
    "http.523": "Cloudflare: serwer nieosiągalny",
    "http.524": "Cloudflare: serwer odpowiadał za długo",
    "http.525": "Cloudflare: nieudane uzgadnianie SSL",
    "http.526": "Cloudflare: nieważny certyfikat na serwerze",

    "u.second": { one: "{n} sekunda", few: "{n} sekundy", many: "{n} sekund" },
    "u.minute": { one: "{n} minuta", few: "{n} minuty", many: "{n} minut" },
    "u.hour": { one: "{n} godzina", few: "{n} godziny", many: "{n} godzin" },
    "u.day": { one: "{n} dzień", few: "{n} dni", many: "{n} dni" },
    "dur.and": "{a} i {b}",
    "dur.secDec": "{n} sekundy",

    "status.up": "Działa",
    "status.down": "Nie działa",
    "status.ssl": "Działa, ale z nieważnym certyfikatem",
    "status.content": "Ładuje się, ale pokazuje złą treść",
    "head.up": "{name} znów działa",
    "head.down": "{name} nie działa",
    "head.ssl": "{name}: problem z certyfikatem SSL",
    "head.content": "{name}: strona pokazuje złą treść",
    "reason.upAfter": "Nie działała przez {d}. Odwiedzający znów mogą z niej korzystać.",
    "reason.up": "Odwiedzający znów mogą z niej korzystać.",
    "reason.http": "Serwer odpowiada błędem {code}. Odwiedzający nie widzą strony.",
    "since.down": "Nie działa od",
    "since.issue": "Problem od",
    "alert.sinceFor": "{since} {t}, czyli od {d}",
    "alert.recoveredAt": "Znów działa od {t}",
    "alert.between": "Między {a} a {b}.",
    "alert.nowResponse": "Teraz odpowiada: {code}, w {ms}",
    "alert.batch": "zmierzone zbiorczo",
    "alert.whatToDo": "Co możesz zrobić: {advice}",
    "alert.code": "kod {code}",
    "alert.nDown": { one: "{n} strona nie działa", few: "{n} strony nie działają", many: "{n} stron nie działa" },
    "alert.nUp": { one: "{n} znów działa", few: "{n} znów działają", many: "{n} znów działa" },
    "common.serverTime": "Czas serwera: {t}",

    "tg.test.title": "Telegram jest połączony",
    "tg.test.body": "Od teraz dostaniesz tu powiadomienie, gdy strona padnie i gdy wróci.",

    "mail.label.down": "NIE DZIAŁA",
    "mail.label.ssl": "CERTYFIKAT SSL",
    "mail.label.content": "ZŁA TREŚĆ",
    "mail.label.up": "ZNÓW DZIAŁA",
    "mail.label.info": "INFO",
    "mail.lead.bad": { one: "Uwaga: jedna z twoich stron potrzebuje pomocy. Oto, co się dzieje.", few: "Uwaga: {n} twoje strony potrzebują pomocy. Oto, co się dzieje.", many: "Uwaga: {n} twoich stron potrzebuje pomocy. Oto, co się dzieje." },
    "mail.lead.good": { one: "Dobra wiadomość: wszystko wróciło do normy.", few: "Dobra wiadomość: wszystkie {n} strony wróciły do normy.", many: "Dobra wiadomość: wszystkie {n} stron wróciło do normy." },
    "mail.lead.mixed": "Wieści mieszane: nadal problemy {n}, wróciło {m}. Najgorsze są na górze.",
    "mail.s.downFor": "Nie działa od",
    "mail.s.wasDown": "Nie działała",
    "mail.s.response": "Odpowiedź",
    "mail.s.uptime": "Dostępność 7 dni",
    "mail.strip.title": "Ostatnie 30 dni",
    "mail.strip.ago": "30 dni temu",
    "mail.strip.today": "Dziś",
    "mail.strip.noData": "brak danych",
    "mail.details": "SZCZEGÓŁY TECHNICZNE",
    "mail.r.address": "Adres",
    "mail.r.status": "Stan",
    "mail.r.http": "Kod HTTP",
    "mail.r.response": "Czas odpowiedzi",
    "mail.r.downExact": "Dokładny czas awarii",
    "mail.r.unreported": "Awaria niezgłoszona na czas",
    "mail.r.type": "Rodzaj problemu",
    "mail.r.internal": "Kod wewnętrzny",
    "mail.r.message": "Komunikat techniczny",
    "mail.r.failures": "Błędy pod rząd",
    "mail.r.advice": "Co możesz zrobić",
    "mail.r.uptime7": "Dostępność, ostatnie 7 dni",
    "mail.r.interval": "Sprawdzane co",
    "mail.r.ssl": "Sprawdzanie certyfikatu SSL",
    "mail.v.uptime7": "{pct}% ({ok} z {total} sprawdzeń OK)",
    "mail.v.on": "włączone",
    "mail.v.off": "wyłączone",
    "mail.footer": "Wysłane przez Website Monitor · czas serwera {t}",
    "mail.subj.upAfter": "{name} znów działa po {d}",
    "mail.att.none": "Nie ma jeszcze historii do załączenia.",
    "mail.att.off": "Załączniki z historią są wyłączone w ustawieniach.",
    "mail.att.full": "pełna historia sprawdzeń (wierszy: {n}{zip})",
    "mail.att.zip": ", spakowana do ZIP, bo jest duża",
    "mail.att.daily": "dzienne podsumowanie dostępności (dni-stron: {n})",
    "mail.att.note": "W załączniku: {list}. Oba pliki otwierają się od razu w Excelu lub Arkuszach Google.",
    "mail.att.and": " oraz ",
    "mail.sheet.open": "Otwórz w Arkuszach Google",
    "mail.sheet.note": "Każde sprawdzenie, na bieżąco, w twoim Arkuszu Google",
    "mail.att.failed": "(Tym razem nie udało się załączyć historii.)",
    "mail.test.subject": "Website Monitor: test się udał",
    "mail.test.title": "E-maile z alertami działają",
    "mail.test.body": "Poniżej widzisz, jak wygląda każdy rodzaj alertu. To tylko przykłady: twoje strony mają się dobrze.",
    "mail.test.pre": "Test się udał. Tak wyglądają twoje alerty.",
    "mail.test.lead": "Cześć! To tylko test, nic się nie zepsuło. Dostajesz go, żeby wiedzieć, jak wygląda prawdziwy alert.",

    "csv.h.time": "Data i godzina",
    "csv.h.site": "Strona",
    "csv.h.status": "Stan",
    "csv.h.http": "Kod HTTP",
    "csv.h.ms": "Czas odpowiedzi (ms)",
    "csv.h.type": "Rodzaj problemu",
    "csv.h.details": "Szczegóły",
    "csv.h.retry": "Etap potwierdzenia",
    "csv.h.alert": "Alert wysłany",
    "csv.d.site": "Strona",
    "csv.d.day": "Dzień",
    "csv.d.checks": "Sprawdzenia",
    "csv.d.ok": "OK",
    "csv.d.pct": "Dostępność %",
    "csv.up": "DZIAŁA",
    "csv.down": "NIE DZIAŁA",
    "csv.yes": "TAK",
    "csv.no": "NIE",
    "csv.retry": "Ponowne sprawdzenie {n}",

    "cal.desc": "Awarie wykryte automatycznie przez Website Monitor.",
    "cal.pending": "(powstanie przy pierwszej awarii)",
    "cal.t.down": "NIE DZIAŁA · {name}",
    "cal.t.up": "ROZWIĄZANE · {name} · {d}",
    "cal.t.test": "TEST · Website Monitor",
    "cal.l.site": "Strona: {v}",
    "cal.l.url": "URL: {v}",
    "cal.l.start": "Początek awarii: {v}",
    "cal.l.back": "Znów działa: {v}",
    "cal.l.total": "Łączny czas: {v}",
    "cal.l.firstOk": "Pierwsza dobra odpowiedź: {code} w {ms}",
    "cal.l.what": "Co się dzieje: {v}",
    "cal.l.http": "Kod HTTP: {v}",
    "cal.l.advice": "Co możesz zrobić: {v}",
    "cal.l.detail": "Szczegół: {v}",
    "cal.l.failures": "Błędy pod rząd: {v}",
    "cal.l.lastCheck": "Ostatnie sprawdzenie: {v}",
    "cal.test.l1": "Wydarzenie testowe utworzone z panelu Website Monitor.",
    "cal.test.l2": "Jeśli je widzisz, prawdziwe awarie trafią dokładnie do tego kalendarza. Możesz je spokojnie usunąć.",

    "hook.test.title": "Webhook połączony",
    "hook.test.body": "Od teraz Website Monitor będzie wysyłać alerty także tutaj.",

    "err.access": "Odmowa dostępu. Z panelu może korzystać tylko właściciel skryptu.",
    "err.targetsArray": "Lista stron musi być listą.",
    "err.targetInvalid": "Błędne ustawienia dla „{name}”. Sprawdź nazwę i publiczny adres (http/https).",
    "err.targetDuplicate": "Strona o nazwie „{name}” już istnieje. Używaj unikalnych nazw.",
    "err.targetNotFound": "Strony „{name}” nie ma na liście.",
    "err.tgBoth": "Potrzebny jest i token bota, i Chat ID.",
    "err.tgToken": "Token bota wygląda źle (powinien mieć postać 123456789:ABCdef...).",
    "err.tgChat": "Chat ID musi być liczbą, np. 123456789 albo -100...",
    "err.tgNotConfigured": "Najpierw zapisz token bota i Chat ID.",
    "err.tgRejected": "Telegram odrzucił wiadomość. Sprawdź, czy wysłałeś botowi /start i czy ID jest poprawne.",
    "err.mailInvalid": "„{addr}” nie wygląda na poprawny adres e-mail.",
    "err.mailMax": "Maksymalnie {n} odbiorców. Google ogranicza, ile e-maili skrypt może wysłać dziennie.",
    "err.mailNone": "Podaj co najmniej jeden adres e-mail.",
    "err.mailSaveFirst": "Najpierw zapisz co najmniej jeden adres e-mail.",
    "err.mailFailed": "E-mail nie wyszedł. Sprawdź adres albo dzienny limit Google (zobacz Executions w edytorze).",
    "err.calCustomMissing": "Brakuje ID własnego kalendarza albo ma zły format.",
    "err.calNotFound": "Kalendarz „{id}” nie istnieje albo nie masz do niego dostępu.",
    "err.calIdInvalid": "Nieprawidłowe ID kalendarza. Znajdziesz je w Kalendarzu Google → Ustawienia kalendarza → Integracja kalendarza.",
    "err.calNotEnabled": "Najpierw włącz i zapisz zapis w kalendarzu.",
    "err.busy": "Właśnie trwa inne sprawdzanie. Spróbuj ponownie za kilka sekund.",
    "err.hookUrl": "Adres webhooka musi zaczynać się od https:// i prowadzić do publicznego serwera.",
    "err.hookNtfy": "Dla ntfy podaj pełny adres tematu, np. https://ntfy.sh/moje-alerty.",
    "err.hookMax": "Maksymalnie {n} webhooków.",
    "err.hookNone": "Najpierw dodaj co najmniej jeden adres webhooka.",
    "err.hookSecret": "Sekret podpisu musi mieć co najmniej 16 znaków albo zostać pusty.",
    "err.hookFailed": "Żaden webhook nie przyjął testu ({detail}). Sprawdź adres.",

    "ui.loading": "Wczytywanie...",
    "ui.updatedAt": "Zaktualizowano o {t}",
    "ui.navAria": "Główne sekcje",
    "ui.tab.dashboard": "Panel",
    "ui.tab.settings": "Ustawienia",
    "ui.auto.title": "Panel odświeża się sam co minutę",
    "ui.auto.off": "Auto: wył.",
    "ui.auto.on": "Auto: co minutę",
    "ui.auto.toast": "Panel odświeża się teraz sam co minutę.",
    "ui.theme.aria": "Przełącz między ciemnym a jasnym motywem",
    "ui.theme.dark": "Motyw: ciemny",
    "ui.theme.light": "Motyw: jasny",
    "ui.lang.aria": "Język",
    "ui.lang.toast": "Zmieniono język.",
    "ui.refresh": "Odśwież",
    "ui.runNow": "Sprawdź teraz",
    "ui.busy.loading": "Wczytuję...",
    "ui.busy.checking": "Sprawdzam...",
    "ui.busy.saving": "Zapisuję...",
    "ui.busy.sending": "Wysyłam...",
    "ui.busy.creating": "Tworzę...",
    "ui.busy.applying": "Stosuję...",
    "ui.busy.resetting": "Resetuję...",
    "ui.busy.verifying": "Sprawdzam dostęp...",
    "ui.toast.allChecked": "Sprawdzono wszystkie strony.",
    "ui.toast.loadFail": "Nie udało się wczytać danych: {msg}",
    "ui.common.save": "Zapisz",
    "ui.common.sendTest": "Wyślij test",
    "ui.common.off": "Wyłączone",
    "ui.common.active": "Aktywne",
    "ui.common.error": "Błąd",

    "kpi.uptime.label": "Dostępność · 7 dni",
    "kpi.uptime.meta0": "Wszystkie aktywne strony",
    "kpi.uptime.checks": { one: "{n} sprawdzenie w ostatnich 7 dniach", few: "{n} sprawdzenia w ostatnich 7 dniach", many: "{n} sprawdzeń w ostatnich 7 dniach" },
    "kpi.uptime.none": "Pojawi się po pierwszych sprawdzeniach",
    "kpi.online.label": "Działające strony",
    "kpi.online.problems": { one: "{n} strona ma problemy", few: "{n} strony mają problemy", many: "{n} stron ma problemy" },
    "kpi.online.allPaused": "wszystkie działają · wstrzymane: {n}",
    "kpi.online.all": "wszystkie działają",
    "kpi.lat.label": "Średni czas odpowiedzi",
    "kpi.lat.meta0": "Ile odwiedzający czeka na pierwszy bajt",
    "kpi.lat.range": "najszybsza {a} ms · najwolniejsza {b} ms",
    "kpi.lat.none": "Naciśnij „Sprawdź teraz”, żeby zmierzyć",
    "kpi.eng.label": "Automatyczne sprawdzanie",
    "kpi.eng.on": "Włączone",
    "kpi.eng.off": "Wyłączone",
    "kpi.eng.channels": "Alerty przez {list}",
    "kpi.eng.none": "Brak ustawionych alertów: nie dowiesz się, gdy strona padnie!",
    "ch.telegram": "Telegram",
    "ch.email": "e-mail",
    "ch.webhook": "webhooki",
    "ch.calendar": "Kalendarz",

    "chart.title": "Czas odpowiedzi, sprawdzenie po sprawdzeniu",
    "chart.desc": "Najedź myszą albo dotknij wykresu. Czerwona kropka = nie działa, żółta = wolno (ponad 1,5 sekundy).",
    "chart.filterAria": "Filtruj wykres według strony",
    "chart.aria": "Wykres czasu odpowiedzi",
    "chart.all": "Wszystkie strony",
    "chart.empty": "Naciśnij „Sprawdź teraz”, żeby zobaczyć pierwsze punkty.",
    "chart.summary": "Co pokazuje wykres, punkt po punkcie: {list}.",
    "chart.up": "działa",
    "chart.down": "nie działa",
    "chart.code": "kod {code} · {ms} ms",

    "sites.title": "Twoje strony",
    "sites.desc": "Jak każda strona radzi sobie teraz i jak działała przez ostatnie 7 dni.",
    "sites.add": "+ Dodaj stronę",
    "sites.empty": "Nie masz jeszcze stron. Naciśnij „+ Dodaj stronę”, żeby dodać pierwszą.",
    "badge.paused": "Wstrzymana",
    "badge.down": "Nie działa",
    "badge.ssl": "Problem z SSL",
    "badge.content": "Zła treść",
    "badge.up": "Działa",
    "badge.unchecked": "Niesprawdzona",
    "m.code": "Kod",
    "m.response": "Odpowiedź",
    "m.days7": "7 dni",
    "m.every": "Co",
    "m.everyVal": "{n} min",
    "card.reason": "{label} · od {t}",
    "tag.sslOn": "SSL sprawdzany",
    "tag.sslOff": "SSL pomijany",
    "tag.redirOn": "Podąża za przekierowaniami",
    "tag.redirOff": "Bez przekierowań",
    "tag.content": "Sprawdza treść",
    "tag.calendar": "Awaria w kalendarzu",
    "tag.failsRow": { one: "{n} błąd pod rząd", few: "{n} błędy pod rząd", many: "{n} błędów pod rząd" },
    "tag.failOf": "Błąd {n} z {m} przed alertem",
    "card.last": "Ostatnie sprawdzenie: {t}",
    "card.never": "Jeszcze nie sprawdzona",
    "card.check": "Sprawdź",
    "card.edit": "Edytuj",
    "card.checkedToast": "Sprawdzono „{name}”.",

    "log.title": "Ostatnie sprawdzenia",
    "log.desc": "Ostatnie 30 wierszy z arkusza, najnowsze na górze.",
    "log.h.when": "Kiedy",
    "log.h.site": "Strona",
    "log.h.status": "Stan",
    "log.h.code": "Kod",
    "log.h.resp": "Odpowiedź",
    "log.h.what": "Co się stało",
    "log.h.alert": "Alert",
    "log.empty": "Brak wierszy. Dziennik zapisuje się tylko wtedy, gdy skrypt jest powiązany z Arkuszem Google.",
    "log.ok": "Wszystko dobrze",
    "log.sent": "Wysłany",

    "cfg.sites.title": "Strony",
    "cfg.sites.desc": "Wstrzymaj, edytuj albo usuń dowolną stronę.",
    "cfg.sites.new": "+ Nowa strona",
    "cfg.sites.empty": "Lista jest pusta. Dodaj stronę formularzem poniżej.",
    "cfg.sub": "{url} · co {n} min · SSL {ssl}",
    "cfg.ssl.on": "sprawdzany",
    "cfg.ssl.off": "pomijany",
    "cfg.pause": "Wstrzymaj",
    "cfg.resume": "Wznów",
    "cfg.delete": "Usuń",
    "cfg.confirmDelete": "Na pewno? Naciśnij jeszcze raz",

    "ed.addTitle": "Dodaj stronę",
    "ed.editTitle": "Edycja: {name}",
    "ed.desc": "Zapisuje się w skrypcie od razu po naciśnięciu przycisku na dole.",
    "ed.cancel": "Anuluj",
    "ed.name": "Krótka nazwa *",
    "ed.namePh": "np. moja_strona",
    "ed.nameHint": "Tylko litery, cyfry, _ albo -. Tak będzie widoczna w alertach.",
    "ed.url": "Adres strony *",
    "ed.urlHint": "Z http:// albo https:// na początku.",
    "ed.codes": "Kody odpowiedzi oznaczające „działa”",
    "ed.codesHint": "Oddzielone przecinkami. Zwykle tylko 200.",
    "ed.interval": "Sprawdzaj co (minuty)",
    "ed.intervalHint": "Domyślnie 10. Nie częściej niż automatyczne sprawdzanie wyżej. Najwyżej 1440 (doba).",
    "ed.expect": "Tekst, który musi być na stronie (opcjonalnie)",
    "ed.expectPh": "Np. nazwa strony w stopce",
    "ed.expectHint": "Jeśli strona się ładuje, ale tego tekstu brak, uznajemy ją za niedziałającą.",
    "ed.forbid": "Tekst oznaczający zepsutą stronę (opcjonalnie)",
    "ed.forbidHint": "Oddzielone przecinkami. Wyłapuje strony z padniętą bazą danych albo zawieszonym kontem, które inaczej wyglądałyby dobrze.",
    "ed.enabled": "Sprawdzaj tę stronę",
    "ed.ssl": "Sprawdzaj też certyfikat SSL (zalecane)",
    "ed.redir": "Podążaj za przekierowaniami (301 / 302)",
    "ed.add": "Dodaj stronę",
    "ed.save": "Zapisz zmiany",
    "ed.invalid": "Podaj nazwę i adres zaczynający się od http:// albo https://",
    "ed.savedToast": "Zapisano „{name}”.",
    "ed.addedToast": "Dodano „{name}”. Naciśnij „Sprawdź teraz”, żeby ją przetestować.",
    "ed.resumedToast": "„{name}” znów jest sprawdzana.",
    "ed.pausedToast": "„{name}” jest wstrzymana.",
    "ed.deletedToast": "Usunięto „{name}”.",

    "tg.title": "Alerty w Telegramie",
    "tg.desc": "Token jest ukryty w ustawieniach skryptu. Nie ma go w kodzie i nigdy nie trafia do przeglądarki.",
    "tg.badge.off": "Nieustawiony",
    "tg.token": "Token bota (od @BotFather)",
    "tg.show": "Pokaż",
    "tg.hide": "Ukryj",
    "tg.showAria": "Pokaż lub ukryj token",
    "tg.tokenHint": "Wklej cały token otrzymany od @BotFather.",
    "tg.tokenSaved": "Token jest zapisany ({mask}). Zostaw puste, żeby go zachować.",
    "tg.chat": "Chat ID (twój albo grupy)",
    "tg.chatPh": "np. 123456789 albo -1001234567890",
    "tg.chatHint": "Przed pierwszym testem wyślij botowi /start, inaczej Telegram odrzuci wiadomość.",
    "tg.noChat": "Brakuje Chat ID.",
    "tg.savedToast": "Zapisano Telegram. Naciśnij „Wyślij test”, żeby sprawdzić.",
    "tg.testOk": "Wiadomość testowa dotarła do Telegrama.",

    "mailui.title": "Alerty e-mail",
    "mailui.desc": "Na górze krótko, co się stało, niżej szczegóły techniczne. Pełna historia przychodzi jako link do twojego arkusza albo jako załącznik.",
    "mailui.legendAria": "Co znaczą kolory w e-mailu",
    "mailui.leg.down": "Nie działa",
    "mailui.leg.ssl": "Certyfikat SSL",
    "mailui.leg.content": "Zła treść",
    "mailui.leg.up": "Znów działa",
    "mailui.enabled": "Wysyłaj alerty także e-mailem",
    "mailui.hist": "Historia w e-mailu",
    "mailui.hist.link": "Link do mojego Arkusza Google (jak w oryginalnym skrypcie)",
    "mailui.hist.attach": "Załączone pliki CSV",
    "mailui.hist.both": "Oba",
    "mailui.hist.noSheet": "Ten skrypt nie jest w Arkuszu Google, więc dostaniesz pliki w załączniku.",
    "mailui.to": "Do",
    "mailui.toPh": "ty@przyklad.pl",
    "mailui.toHint": "Kilka adresów oddzielonych przecinkami, maksymalnie 10. Puste = adres twojego konta Google.",
    "mailui.noAddr": "Brak adresu",
    "mailui.onToast": "Alerty e-mail są włączone.",
    "mailui.offToast": "Alerty e-mail są wyłączone.",
    "mailui.saveFirst": "Najpierw zapisz zmiany, potem wyślij test.",
    "mailui.testOk": "Test wysłany do {to}.",
    "mailui.testLinked": "Test wysłany do {to}, z linkiem do twojego Arkusza Google.",
    "mailui.testOkAtt": { one: "Test wysłany do {to}, z {n} załącznikiem.", few: "Test wysłany do {to}, z {n} załącznikami.", many: "Test wysłany do {to}, z {n} załącznikami." },

    "calui.title": "Awarie w Kalendarzu Google",
    "calui.desc": "Każda potwierdzona awaria staje się czerwonym blokiem, który rośnie, dopóki strona nie działa, i zmienia kolor na zielony, gdy wraca.",
    "calui.enabled": "Wpisuj awarie do Kalendarza Google",
    "calui.which": "Który kalendarz",
    "calui.optDedicated": "Osobny kalendarz „Website Monitor — Incidents” (zalecane)",
    "calui.optDefault": "Mój główny kalendarz",
    "calui.optCustom": "Inny kalendarz (po ID)",
    "calui.hint": "Osobny kalendarz tworzy się automatycznie; możesz go ukryć albo nadać mu własny kolor.",
    "calui.writesTo": "Zapisuje w: {name}",
    "calui.id": "ID kalendarza",
    "calui.idHint": "Kalendarz Google → Ustawienia kalendarza → Integracja kalendarza → Identyfikator kalendarza.",
    "calui.test": "Utwórz wydarzenie testowe",
    "calui.open": { one: "{n} otwarta awaria", few: "{n} otwarte awarie", many: "{n} otwartych awarii" },
    "calui.needId": "Podaj ID kalendarza albo wybierz inną opcję.",
    "calui.onToast": "Gotowe, awarie trafiają teraz do kalendarza.",
    "calui.offToast": "Kalendarz jest wyłączony.",
    "calui.testOk": "Dodano wydarzenie testowe do „{name}” o {t}.",

    "hookui.title": "Webhooki: IFTTT, Make, Zapier, Home Assistant…",
    "hookui.desc": "Wysyła każdy alert do usługi automatyzacji. Stamtąd dotrzesz do telefonów, inteligentnych głośników, świateł, Slacka i tysięcy aplikacji.",
    "hookui.uses": "Z czym możesz go połączyć: IFTTT (dzwoni na telefon albo wysyła SMS), Make i Zapier (dopisują wiersz do arkusza, wysyłają e-mail lub wiadomość w tysiącach aplikacji), n8n (automatyzacje na twoim serwerze), Home Assistant (zapala czerwone światło albo ogłasza to na inteligentnym głośniku), Slack, Google Chat i Discord (wiadomość na kanale zespołu), ntfy (powiadomienie na telefon, bez konta). Wybierz usługę, wklej adres, który od niej dostaniesz, i naciśnij „Wyślij test”.",
    "hookui.enabled": "Wysyłaj alerty do webhooków",
    "hookui.preset": "Format",
    "hookui.url": "Adres",
    "hookui.urlPh": "https://…",
    "hookui.saved": "Zapisano ({mask}). Zostaw puste, żeby zachować.",
    "hookui.add": "+ Dodaj webhook",
    "hookui.remove": "Usuń",
    "hookui.hint": "Adresy webhooków zawierają tajne klucze, więc są ukryte w ustawieniach skryptu. Maksymalnie 10.",
    "hookui.secret": "Sekret podpisu (opcjonalnie)",
    "hookui.secretPh": "co najmniej 16 znaków",
    "hookui.secretSaved": "Sekret jest zapisany. Zostaw puste, żeby go zachować, wpisz „-”, żeby go usunąć.",
    "hookui.secretHint": "Jeśli go ustawisz, każde żądanie ma nagłówek X-WM-Signature (HMAC-SHA256), więc odbiorca może sprawdzić, że pochodzi od ciebie.",
    "hookui.p.generic": "JSON — Make, Zapier, n8n, Home Assistant",
    "hookui.p.ifttt": "IFTTT (Webhooks)",
    "hookui.p.discord": "Discord",
    "hookui.p.slack": "Slack / Mattermost",
    "hookui.p.gchat": "Google Chat",
    "hookui.p.ntfy": "ntfy — powiadomienie na telefon",
    "hookui.onToast": "Zapisano webhooki.",
    "hookui.testOk": { one: "Test dotarł do {k} z {n} webhooka.", few: "Test dotarł do {k} z {n} webhooków.", many: "Test dotarł do {k} z {n} webhooków." },
    "hookui.none": "Nie ma jeszcze webhooków.",

    "ch.customhook": "własny webhook",
    "err.cwMethod": "Wybierz POST, PUT lub GET.",
    "err.cwUrl": "Adres własnego webhooka musi zaczynać się od https://, prowadzić do publicznego serwera i może używać pól tylko po domenie.",
    "err.cwTooLong": "Szablon jest za długi (maksymalnie {n} znaków).",
    "err.cwField": "Nieznane pole: {name}. Używaj tylko pól wymienionych pod szablonem.",
    "err.cwJson": "Szablon zaczyna się jak JSON, ale nie jest poprawnym JSON-em. Sprawdź przecinki, cudzysłowy i nawiasy.",
    "err.cwHeader": "Dodatkowy nagłówek ma niepoprawną nazwę lub wartość (tylko litery, cyfry i myślniki; bez nowych linii).",
    "err.cwNone": "Najpierw wklej adres webhooka.",
    "err.cwFailed": "Twój webhook nie przyjął testu ({detail}). Sprawdź adres i metodę.",
    "cwui.title": "Własne webhooki",
    "cwui.desc": "Wklej dowolny adres, a Website Monitor wywoła go przy każdym alercie: twoje API, Node-RED, skrypt PHP, wszystko, co mówi HTTPS.",
    "cwui.enabled": "Używaj własnego webhooka",
    "cwui.url": "Adres webhooka",
    "cwui.urlPh": "https://twoj-serwer.example/hook",
    "cwui.saved": "Zapisany ({mask}). Zostaw puste, aby go zachować.",
    "cwui.method": "Metoda",
    "cwui.template": "Treść żądania (opcjonalnie)",
    "cwui.templatePh": "Puste = standardowy JSON ze wszystkimi alertami.",
    "cwui.templateHint": "Zaczyna się od { lub [ → wysyłane jako JSON, wartości escapowane automatycznie. Inaczej → zwykły tekst. Jedno żądanie na stronę.",
    "cwui.fields": "Pola — dotknij, aby wstawić",
    "cwui.getHint": "GET nie ma treści. Umieść pola w adresie, np. ?site={{site}}&status={{status}}.",
    "cwui.header": "Dodatkowy nagłówek (opcjonalnie)",
    "cwui.headerName": "Nazwa nagłówka, np. Authorization",
    "cwui.headerValue": "Wartość nagłówka, np. Bearer …",
    "cwui.headerSaved": "Wartość jest zapisana. Zostaw puste, aby ją zachować, wpisz „-”, aby usunąć.",
    "cwui.headerHint": "Na token, którego oczekuje twój serwer. Wartość pozostaje ukryta w ustawieniach skryptu.",
    "cwui.signHint": "Podpisany tym samym sekretem co webhooki powyżej (X-WM-Signature), jeśli go ustawiłeś.",
    "cwui.onToast": "Własny webhook zapisany.",
    "cwui.testOk": "Test dotarł do twojego webhooka ({method}).",
    "cwui.advanced": "Zaawansowane",
    "err.cwMax": "Możesz mieć najwyżej {n} własnych webhooków.",
    "err.cwGone": "Ten webhook już nie istnieje. Odśwież stronę.",
    "err.cwTooBig": "Ten webhook jest za duży do zapisania (Google trzyma maks. 9 KB na ustawienie). Skróć treść.",
    "err.hookTooBig": "Lista webhooków jest za duża do zapisania (Google trzyma maks. 9 KB na ustawienie). Usuń kilka albo użyj krótszych adresów.",
    "cwui.add": "+ Dodaj kolejny webhook",
    "cwui.label": "Nazwa (opcjonalnie)",
    "cwui.labelPh": "np. Node-RED, moje API",
    "cwui.delete": "Usuń",
    "cwui.deleted": "Webhook usunięty.",
    "cwui.unnamed": "Webhook {n}",
    "cwui.empty": "Nie ma jeszcze własnych webhooków. Dodaj jeden i wklej jego adres.",
    "cwui.unsaved": "Nowy, jeszcze niezapisany",
    "cwui.count": "{k} z {n}",
    "cwui.clearHint": "Wpisz „-”, aby usunąć zapisany adres.",
    "cwui.retype": "Zapisany adres jest ukryty. Wklej ponownie cały adres, a potem dodaj pola.",
    "ch.discord": "Discord",
    "err.dcUrl": "To nie jest webhook kanału Discord. Powinien wyglądać tak: https://discord.com/api/webhooks/123…/abc…",
    "err.dcNone": "Najpierw wklej adres webhooka Discord.",
    "err.dcMentionId": "ID roli lub użytkownika ma 17–20 cyfr. W Discordzie: Ustawienia → Zaawansowane → Tryb dewelopera, potem prawy klik → Kopiuj ID.",
    "err.dcThread": "ID wątku ma 17–20 cyfr.",
    "err.dcFailed": "Discord nie przyjął testu ({detail}).",
    "dc.f.status": "Stan",
    "dc.f.http": "Kod HTTP",
    "dc.f.ms": "Odpowiedź",
    "dc.f.down": "Nie działała przez",
    "dc.f.advice": "Co zrobić",
    "dcui.title": "Discord",
    "dcui.desc": "Kolorowe alerty prosto na kanał Discord, z pingiem, gdy coś się psuje.",
    "dcui.enabled": "Wysyłaj alerty na Discord",
    "dcui.silent": "Powroty przychodzą bez dźwięku",
    "dcui.url": "Adres webhooka kanału",
    "dcui.urlPh": "https://discord.com/api/webhooks/…",
    "dcui.howTo": "Discord → ustawienia kanału → Integracje → Webhooki → Nowy webhook → Kopiuj URL.",
    "dcui.saved": "Zapisany ({mask}). Zostaw puste, aby go zachować.",
    "dcui.mention": "Ping przy problemach",
    "dcui.m.none": "Nikt",
    "dcui.m.here": "@here",
    "dcui.m.everyone": "@everyone",
    "dcui.m.role": "Rola",
    "dcui.m.user": "Osoba",
    "dcui.mentionId": "ID roli lub użytkownika",
    "dcui.mentionHint": "Pingują tylko problemy. Nigdy powroty ani testy.",
    "dcui.thread": "ID wątku (opcjonalnie)",
    "dcui.threadHint": "Wymagane na kanałach forum; w innym razie zostaw puste.",
    "dcui.dupHint": "Ten adres jest też na liście webhooków. Wysyłany jest tylko raz, stąd.",
    "dcui.onToast": "Discord zapisany.",
    "dcui.testOk": "Test dotarł na Discord.",
    "gcui.title": "Google Chat",
    "gcui.desc": "Alerty w pokoju Google Chat. Awaria i powrót każdej strony trafiają do tego samego wątku.",
    "gcui.enabled": "Wysyłaj alerty do Google Chat",
    "gcui.thread": "Każda strona we własnym wątku",
    "gcui.url": "Adres webhooka pokoju",
    "gcui.urlPh": "https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "gcui.howTo": "Google Chat na komputerze → twój pokój → strzałka obok nazwy → Aplikacje i integracje → Dodaj webhooki → Zapisz → Kopiuj link.",
    "gcui.workspace": "Działa tylko na kontach Google Workspace Business lub Enterprise. Na zwykłym koncie Gmail przycisku „Dodaj webhooki” nie ma.",
    "gcui.saved": "Zapisany ({mask}). Zostaw puste, żeby go zachować.",
    "gcui.dupHint": "Ten adres jest też na liście webhooków. Wysyłamy tylko raz, stąd.",
    "gcui.onToast": "Google Chat zapisany.",
    "gcui.testOk": "Test dotarł do Google Chat.",
    "err.gcUrl": "To nie jest webhook Google Chat. Powinien wyglądać tak: https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "err.gcNone": "Najpierw wklej adres webhooka z Google Chat.",
    "err.gcFailed": "Google Chat nie przyjął testu ({detail}).",
    "mon.legend": "Częstotliwość sprawdzania",
    "mon.m1": "1 minuta",
    "mon.m5": "5 minut",
    "mon.m10": "10 minut",
    "mon.intervalHint": "Im częściej sprawdzasz, tym szybciej wiesz, ale Google daje tylko 90 minut działania dziennie. Website Monitor sam dzieli ten czas, żeby nigdy nie stanąć.",
    "mon.timeout": "Limit czasu w sekundach",
    "mon.timeoutHint": "Jak długo czekać na odpowiedź strony. Od 1 do 30. Strona, która nie odpowie w tym czasie, liczy się jako niedostępna.",
    "mon.retries": "Ponowne sprawdzenia",
    "mon.retriesHint": "Ile dodatkowych sprawdzeń po pierwszym błędzie, zanim wyjdzie alert. Od 0 do 5. Zero = alert przy pierwszym błędzie.",
    "mon.save": "Zapisz ustawienia",
    "mon.savedToast": "Ustawienia sprawdzania zapisane.",
    "grp.nav": "Sekcje ustawień",
    "grp.sites": "Strony",
    "grp.sitesD": "Co obserwuje Website Monitor.",
    "grp.when": "Sprawdzanie",
    "grp.whenD": "Kiedy działają sprawdzenia.",
    "grp.alerts": "Alerty",
    "grp.alertsD": "Gdzie dowiadujesz się o problemach. Włącz ile chcesz.",
    "grp.history": "Historia",
    "grp.historyD": "Każdy incydent, zapisany w twoim kalendarzu.",
    "grp.care": "Konserwacja",
    "grp.careD": "Kopia zapasowa, reset i wsparcie.",
    "hero.ok": "Wszystko działa",
    "hero.bad": "Coś wymaga twojej uwagi",
    "hero.idle": "Automatyczne sprawdzanie jest wyłączone",
    "hero.empty": "Jeszcze nic do obserwowania",
    "hero.emptySub": "Dodaj pierwszą stronę w Ustawieniach.",
    "grp.sitesT": "Co obserwujesz",
    "grp.whenT": "Kiedy sprawdza",
    "grp.alertsT": "Dokąd idą alerty",
    "grp.historyT": "Historia incydentów",
    "grp.careT": "Konserwacja",
    "hero.sub": "{a} z {b} stron online · {meta}",

    "trg.title": "Automatyczne sprawdzanie",
    "trg.desc": "Włącz lub wyłącz sprawdzanie i wybierz, jak często działa, jak długo czeka na odpowiedź i ile razy potwierdza awarię.",
    "trg.summary": "Odstęp: {n} min · Limit czasu: {s} s · Ponowne sprawdzenia przed alertem: {r} · Zużyte w ostatnich 24 h: {u} z {b} min",
    "trg.quick": "Otwórz szybkie ustawienia na osobnej stronie",
    "set.err.interval": "Wybierz odstęp sprawdzania: {list} minut.",
    "set.err.timeout": "Limit czasu musi być liczbą całkowitą od {a} do {b} sekund.",
    "set.err.retries": "Liczba ponownych sprawdzeń musi być liczbą całkowitą od {a} do {b}.",
    "trg.start": "Włącz automatyczne sprawdzanie",
    "trg.stop": "Wyłącz automatyczne sprawdzanie",
    "trg.onToast": "Automatyczne sprawdzanie jest włączone.",
    "trg.offToast": "Automatyczne sprawdzanie jest wyłączone. Nie będziesz już dostawać alertów.",

    "bk.title": "Kopia zapasowa",
    "bk.desc": "Zapisz listę stron jako tekst JSON albo przywróć ją.",
    "bk.copy": "Kopiuj listę",
    "bk.paste": "Wklej listę",
    "bk.apply": "Zastąp listę tą",
    "bk.copied": "Lista skopiowana. Wklej ją w bezpieczne miejsce jako kopię zapasową.",
    "bk.shown": "Lista jest w polu poniżej. Skopiuj ją stamtąd.",
    "bk.empty": "Pole jest puste. Wklej listę skopiowaną wcześniej.",
    "bk.notArray": "musi to być lista w nawiasach kwadratowych [ ... ].",
    "bk.applied": { one: "Nowa lista zastosowana: {n} strona.", few: "Nowa lista zastosowana: {n} strony.", many: "Nowa lista zastosowana: {n} stron." },
    "bk.invalid": "Ten tekst nie jest poprawną listą: {msg}",

    "don.title": "Podoba ci się Website Monitor?",
    "don.body": "Jest darmowy, bez reklam i tworzy go jedna osoba z Tulczy w wolnym czasie. Jeśli oszczędził ci złej nocy, kawa utrzyma go przy życiu.",
    "don.btn": "Wesprzyj przez PayPal",
    "don.note": "Otwiera PayPal w nowej karcie. Karta lub konto PayPal, dowolna kwota.",
    "don.made": "Zrobione z troską w Tulczy w Rumunii",

    "fold.switch": "Zwiń wyłączone usługi",

    "fold.hint": "Wyłączona usługa pokazuje tylko nazwę i przycisk, który ją otwiera. Włączone zostają na widoku.",

    "fold.open": "Otwórz",

    "fold.close": "Zwiń",

    "about.title": "O autorze",

    "about.lead": "Călin Cătălin Alexandru (z3r001) to architekt systemów i programista samouk z Tulczy w Rumunii, z ponad 20-letnim doświadczeniem w sieciach, bezpieczeństwie IT i widmie radiowym.",

    "about.p1": "Pisze w C, C++, Pythonie, PHP i JavaScripcie na Linuksie, Windowsie i macOS. Bardziej niż przyciski z przodu interesuje go mechanizm z tyłu: jak płyną dane, gdzie coś może pęknąć i jak temu zapobiec.",

    "about.p2": "Website Monitor powstał z jego własnej potrzeby: dowiadywać się pierwszy, gdy jego strony padają, bez serwera i bez abonamentu. Każda wersja była sprawdzana na prawdziwych awariach, nie tylko na papierze.",

    "about.motto": "„Taktyka bez strategii to hałas przed porażką.” — Sun Tzu",

    "about.more": "Czytaj dalej",

    "about.less": "Pokaż mniej",

    "rst.title": "Wyzeruj liczniki",
    "rst.desc": "Czyści liczniki błędów, statystyki dzienne i pamięć awarii. Arkusz zostaje nietknięty.",
    "rst.btn": "Wyzeruj liczniki",
    "rst.confirm": "Na pewno? Naciśnij ponownie w ciągu 4 sekund",
    "rst.done": "Liczniki wyczyszczone."
  }
};

// ===== i18n/pt.gs =====
// Website Monitor — Português (Portugal)
// Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)
(globalThis.WM_I18N = globalThis.WM_I18N || {}).pt = {
  meta: { name: "Português", plural: "one_other", dec: "," },
  strings: {
    "app.title": "Website Monitor — Painel",
    "web.denied.title": "Acesso negado",
    "web.denied.body": "Acesso negado. Este painel é privado.",
    "menu.open": "Abrir o painel",
    "menu.run": "Verificar todos os sites agora",
    "menu.trigger": "Iniciar a verificação automática",

    "err.TIMEOUT.label": "Não responde a tempo",
    "err.TIMEOUT.plain": "O servidor não respondeu a tempo. Os visitantes veem uma página que nunca acaba de carregar.",
    "err.TIMEOUT.advice": "Vê se o servidor está sobrecarregado ou parado. Se estiver num alojamento, consulta a página de estado deles.",
    "err.DNS_FAILED.label": "Domínio não encontrado",
    "err.DNS_FAILED.plain": "O endereço do site não leva a lado nenhum. Os visitantes recebem «não é possível aceder ao site».",
    "err.DNS_FAILED.advice": "Confirma que o domínio não expirou e que os registos DNS no registador estão certos.",
    "err.CERT_INVALID.label": "Certificado SSL inválido",
    "err.CERT_INVALID.plain": "O site funciona, mas o certificado de segurança expirou ou está errado. Os browsers mostram um aviso vermelho que afasta os visitantes.",
    "err.CERT_INVALID.advice": "Renova o certificado (Let's Encrypt, Cloudflare ou alojamento) e garante que cobre exatamente este domínio.",
    "err.CONNECTION_REFUSED.label": "O servidor recusa a ligação",
    "err.CONNECTION_REFUSED.plain": "O servidor está lá, mas fecha a porta a toda a gente. Normalmente o serviço web parou.",
    "err.CONNECTION_REFUSED.advice": "Reinicia o servidor web (Apache/Nginx) ou verifica a firewall.",
    "err.HTTP_ERROR.label": "O servidor responde com erro",
    "err.HTTP_ERROR.plain": "O servidor responde, mas com um código de erro em vez da página.",
    "err.HTTP_ERROR.advice": "Consulta os registos do servidor ou da aplicação (PHP, base de dados).",
    "err.CONTENT_MISMATCH.label": "Página errada",
    "err.CONTENT_MISMATCH.plain": "A página carrega, mas o conteúdo não é o certo: falta o texto esperado ou aparece uma mensagem de erro.",
    "err.CONTENT_MISMATCH.advice": "Abre o site no browser. Quase sempre é a base de dados em baixo ou a conta de alojamento suspensa.",
    "err.UNKNOWN.label": "Erro desconhecido",
    "err.UNKNOWN.plain": "Não foi possível verificar o site e o motivo não é claro.",
    "err.UNKNOWN.advice": "Abre o site tu mesmo e consulta os registos.",

    "http.none": "sem resposta",
    "http.ok": "OK",
    "http.server": "erro do servidor",
    "http.client": "erro do pedido",
    "http.301": "movido permanentemente",
    "http.302": "redirecionamento temporário",
    "http.400": "pedido inválido",
    "http.401": "é preciso iniciar sessão",
    "http.403": "acesso proibido",
    "http.404": "página não encontrada",
    "http.408": "o pedido expirou",
    "http.429": "pedidos a mais, o servidor está a limitar",
    "http.500": "erro interno do servidor",
    "http.502": "gateway inválido, o servidor por trás não responde",
    "http.503": "serviço indisponível, sobrecarregado ou em manutenção",
    "http.504": "tempo limite do gateway",
    "http.520": "Cloudflare: erro desconhecido do servidor",
    "http.521": "Cloudflare: o servidor está em baixo",
    "http.522": "Cloudflare: a ligação expirou",
    "http.523": "Cloudflare: servidor inacessível",
    "http.524": "Cloudflare: o servidor demorou demasiado",
    "http.525": "Cloudflare: falha no handshake SSL",
    "http.526": "Cloudflare: certificado inválido no servidor",

    "u.second": { one: "{n} segundo", other: "{n} segundos" },
    "u.minute": { one: "{n} minuto", other: "{n} minutos" },
    "u.hour": { one: "{n} hora", other: "{n} horas" },
    "u.day": { one: "{n} dia", other: "{n} dias" },
    "dur.and": "{a} e {b}",
    "dur.secDec": "{n} segundos",

    "status.up": "A funcionar",
    "status.down": "Em baixo",
    "status.ssl": "A funcionar, mas com certificado inválido",
    "status.content": "Carrega, mas mostra o conteúdo errado",
    "head.up": "{name} voltou a funcionar",
    "head.down": "{name} está em baixo",
    "head.ssl": "{name}: problema com o certificado SSL",
    "head.content": "{name}: a página mostra o conteúdo errado",
    "reason.upAfter": "Esteve em baixo durante {d}. Os visitantes já o podem usar.",
    "reason.up": "Os visitantes já o podem usar.",
    "reason.http": "O servidor responde com o erro {code}. Os visitantes não veem o site.",
    "since.down": "Em baixo desde as",
    "since.issue": "Problema desde as",
    "alert.sinceFor": "{since} {t}, ou seja, há {d}",
    "alert.recoveredAt": "De volta às {t}",
    "alert.between": "Entre {a} e {b}.",
    "alert.nowResponse": "Responde agora: {code}, em {ms}",
    "alert.batch": "medido em lote",
    "alert.whatToDo": "O que podes fazer: {advice}",
    "alert.code": "código {code}",
    "alert.nDown": { one: "{n} site em baixo", other: "{n} sites em baixo" },
    "alert.nUp": { one: "{n} recuperado", other: "{n} recuperados" },
    "common.serverTime": "Hora do servidor: {t}",

    "tg.test.title": "O Telegram está ligado",
    "tg.test.body": "A partir de agora recebes aqui um alerta quando um site cai e quando volta.",

    "mail.label.down": "EM BAIXO",
    "mail.label.ssl": "CERTIFICADO SSL",
    "mail.label.content": "CONTEÚDO ERRADO",
    "mail.label.up": "RECUPERADO",
    "mail.label.info": "INFO",
    "mail.lead.bad": { one: "Atenção: um dos teus sites precisa de ti. Eis o que se passa.", other: "Atenção: {n} dos teus sites precisam de ti. Eis o que se passa." },
    "mail.lead.good": { one: "Boas notícias: está tudo normal outra vez.", other: "Boas notícias: os {n} sites estão normais outra vez." },
    "mail.lead.mixed": "Notícias mistas: {n} ainda têm problemas, {m} recuperaram. Os mais graves aparecem primeiro.",
    "mail.s.downFor": "Em baixo há",
    "mail.s.wasDown": "Esteve em baixo",
    "mail.s.response": "Resposta",
    "mail.s.uptime": "Uptime 7 dias",
    "mail.strip.title": "Últimos 30 dias",
    "mail.strip.ago": "há 30 dias",
    "mail.strip.today": "Hoje",
    "mail.strip.noData": "sem dados",
    "mail.details": "DETALHES TÉCNICOS",
    "mail.r.address": "Endereço",
    "mail.r.status": "Estado",
    "mail.r.http": "Código HTTP",
    "mail.r.response": "Tempo de resposta",
    "mail.r.downExact": "Duração exata da falha",
    "mail.r.unreported": "Falha não comunicada a tempo",
    "mail.r.type": "Tipo de problema",
    "mail.r.internal": "Código interno",
    "mail.r.message": "Mensagem técnica",
    "mail.r.failures": "Falhas seguidas",
    "mail.r.advice": "O que podes fazer",
    "mail.r.uptime7": "Disponibilidade, últimos 7 dias",
    "mail.r.interval": "Verificado a cada",
    "mail.r.ssl": "Verificação do certificado SSL",
    "mail.v.uptime7": "{pct}% ({ok} de {total} verificações OK)",
    "mail.v.on": "ligada",
    "mail.v.off": "desligada",
    "mail.footer": "Enviado pelo Website Monitor · hora do servidor {t}",
    "mail.subj.upAfter": "{name} voltou a funcionar após {d}",
    "mail.att.none": "Ainda não há histórico para anexar.",
    "mail.att.off": "Os anexos de histórico estão desligados nas definições.",
    "mail.att.full": "o histórico completo de verificações ({n} linhas{zip})",
    "mail.att.zip": ", comprimido em ZIP por ser grande",
    "mail.att.daily": "o resumo diário de disponibilidade ({n} dias-site)",
    "mail.att.note": "Em anexo: {list}. Ambos abrem diretamente no Excel ou no Google Sheets.",
    "mail.att.and": " e ",
    "mail.sheet.open": "Abrir no Google Sheets",
    "mail.sheet.note": "Cada verificação, atualizada, na tua folha Google",
    "mail.att.failed": "(Desta vez não foi possível anexar o histórico.)",
    "mail.test.subject": "Website Monitor: o teste resultou",
    "mail.test.title": "Os e-mails de alerta funcionam",
    "mail.test.body": "Em baixo vês como fica cada tipo de alerta. São só exemplos: os teus sites estão bem.",
    "mail.test.pre": "O teste resultou. É assim que ficam os teus alertas.",
    "mail.test.lead": "Olá! É só um teste, nada avariou. Recebes isto para saberes como será um alerta a sério.",

    "csv.h.time": "Data e hora",
    "csv.h.site": "Site",
    "csv.h.status": "Estado",
    "csv.h.http": "Código HTTP",
    "csv.h.ms": "Tempo de resposta (ms)",
    "csv.h.type": "Tipo de problema",
    "csv.h.details": "Detalhes",
    "csv.h.retry": "Passo de confirmação",
    "csv.h.alert": "Alerta enviado",
    "csv.d.site": "Site",
    "csv.d.day": "Dia",
    "csv.d.checks": "Verificações",
    "csv.d.ok": "OK",
    "csv.d.pct": "Disponibilidade %",
    "csv.up": "A FUNCIONAR",
    "csv.down": "EM BAIXO",
    "csv.yes": "SIM",
    "csv.no": "NÃO",
    "csv.retry": "Nova verificação {n}",

    "cal.desc": "Falhas detetadas automaticamente pelo Website Monitor.",
    "cal.pending": "(criado na primeira falha)",
    "cal.t.down": "EM BAIXO · {name}",
    "cal.t.up": "RESOLVIDO · {name} · {d}",
    "cal.t.test": "TESTE · Website Monitor",
    "cal.l.site": "Site: {v}",
    "cal.l.url": "URL: {v}",
    "cal.l.start": "Início da falha: {v}",
    "cal.l.back": "De volta: {v}",
    "cal.l.total": "Duração total: {v}",
    "cal.l.firstOk": "Primeira resposta boa: {code} em {ms}",
    "cal.l.what": "O que se passa: {v}",
    "cal.l.http": "Código HTTP: {v}",
    "cal.l.advice": "O que podes fazer: {v}",
    "cal.l.detail": "Detalhe: {v}",
    "cal.l.failures": "Falhas seguidas: {v}",
    "cal.l.lastCheck": "Última verificação: {v}",
    "cal.test.l1": "Evento de teste criado a partir do painel do Website Monitor.",
    "cal.test.l2": "Se o vês, as falhas reais vão aparecer exatamente neste calendário. Podes apagá-lo à vontade.",

    "hook.test.title": "Webhook ligado",
    "hook.test.body": "A partir de agora o Website Monitor também envia os alertas para aqui.",

    "err.access": "Acesso negado. Só o dono do script pode usar este painel.",
    "err.targetsArray": "A lista de sites tem de ser uma lista.",
    "err.targetInvalid": "Definições inválidas para «{name}». Verifica o nome e o endereço público (http/https).",
    "err.targetDuplicate": "Já existe um site chamado «{name}». Usa nomes únicos.",
    "err.targetNotFound": "O site «{name}» não está na lista.",
    "err.tgBoth": "São precisos o token do bot e o Chat ID.",
    "err.tgToken": "O token do bot não parece certo (tem a forma 123456789:ABCdef...).",
    "err.tgChat": "O Chat ID tem de ser um número, por ex. 123456789 ou -100...",
    "err.tgNotConfigured": "Guarda primeiro o token do bot e o Chat ID.",
    "err.tgRejected": "O Telegram recusou a mensagem. Confirma que enviaste /start ao bot e que o ID está certo.",
    "err.mailInvalid": "«{addr}» não parece um endereço de e-mail válido.",
    "err.mailMax": "No máximo {n} destinatários. O Google limita quantos e-mails um script pode enviar por dia.",
    "err.mailNone": "Indica pelo menos um endereço de e-mail.",
    "err.mailSaveFirst": "Guarda primeiro pelo menos um endereço de e-mail.",
    "err.mailFailed": "O e-mail não saiu. Verifica o endereço ou a quota diária do Google (vê Executions no editor).",
    "err.calCustomMissing": "Falta o ID do calendário personalizado ou está mal formado.",
    "err.calNotFound": "O calendário «{id}» não existe ou não tens acesso.",
    "err.calIdInvalid": "ID de calendário inválido. Encontras em Google Calendar → Definições do calendário → Integrar calendário.",
    "err.calNotEnabled": "Liga e guarda primeiro o registo no calendário.",
    "err.busy": "Está a decorrer outra verificação. Tenta outra vez daqui a uns segundos.",
    "err.hookUrl": "O endereço de um webhook tem de começar por https:// e apontar para um servidor público.",
    "err.hookNtfy": "Para o ntfy usa o endereço completo do tópico, por ex. https://ntfy.sh/os-meus-alertas.",
    "err.hookMax": "No máximo {n} webhooks.",
    "err.hookNone": "Adiciona primeiro pelo menos um endereço de webhook.",
    "err.hookSecret": "O segredo de assinatura tem de ter pelo menos 16 caracteres, ou ficar vazio.",
    "err.hookFailed": "Nenhum webhook aceitou o teste ({detail}). Verifica o endereço.",

    "ui.loading": "A carregar...",
    "ui.updatedAt": "Atualizado às {t}",
    "ui.navAria": "Secções principais",
    "ui.tab.dashboard": "Painel",
    "ui.tab.settings": "Definições",
    "ui.auto.title": "O painel atualiza-se sozinho a cada minuto",
    "ui.auto.off": "Auto: não",
    "ui.auto.on": "Auto: a cada minuto",
    "ui.auto.toast": "O painel passa a atualizar-se sozinho a cada minuto.",
    "ui.theme.aria": "Alternar entre tema escuro e claro",
    "ui.theme.dark": "Tema: escuro",
    "ui.theme.light": "Tema: claro",
    "ui.lang.aria": "Idioma",
    "ui.lang.toast": "Idioma alterado.",
    "ui.refresh": "Atualizar",
    "ui.runNow": "Verificar agora",
    "ui.busy.loading": "A carregar...",
    "ui.busy.checking": "A verificar...",
    "ui.busy.saving": "A guardar...",
    "ui.busy.sending": "A enviar...",
    "ui.busy.creating": "A criar...",
    "ui.busy.applying": "A aplicar...",
    "ui.busy.resetting": "A repor...",
    "ui.busy.verifying": "A verificar o acesso...",
    "ui.toast.allChecked": "Todos os sites verificados.",
    "ui.toast.loadFail": "Não foi possível carregar os dados: {msg}",
    "ui.common.save": "Guardar",
    "ui.common.sendTest": "Enviar um teste",
    "ui.common.off": "Desligado",
    "ui.common.active": "Ativo",
    "ui.common.error": "Erro",

    "kpi.uptime.label": "Disponibilidade · 7 dias",
    "kpi.uptime.meta0": "Todos os sites ativos",
    "kpi.uptime.checks": { one: "{n} verificação nos últimos 7 dias", other: "{n} verificações nos últimos 7 dias" },
    "kpi.uptime.none": "Aparece depois das primeiras verificações",
    "kpi.online.label": "Sites a funcionar",
    "kpi.online.problems": { one: "{n} site com problemas", other: "{n} sites com problemas" },
    "kpi.online.allPaused": "todos a funcionar · {n} em pausa",
    "kpi.online.all": "todos a funcionar",
    "kpi.lat.label": "Tempo médio de resposta",
    "kpi.lat.meta0": "Quanto tempo um visitante espera pelo primeiro byte",
    "kpi.lat.range": "o mais rápido {a} ms · o mais lento {b} ms",
    "kpi.lat.none": "Carrega em «Verificar agora» para medir",
    "kpi.eng.label": "Verificação automática",
    "kpi.eng.on": "Ligada",
    "kpi.eng.off": "Desligada",
    "kpi.eng.channels": "Alertas por {list}",
    "kpi.eng.none": "Nenhum alerta configurado: não vais saber quando um site cai!",
    "ch.telegram": "Telegram",
    "ch.email": "e-mail",
    "ch.webhook": "webhooks",
    "ch.calendar": "Calendar",

    "chart.title": "Tempo de resposta, verificação a verificação",
    "chart.desc": "Passa o rato ou toca no gráfico. Ponto vermelho = em baixo, ponto amarelo = lento (mais de 1,5 segundos).",
    "chart.filterAria": "Filtrar o gráfico por site",
    "chart.aria": "Gráfico do tempo de resposta",
    "chart.all": "Todos os sites",
    "chart.empty": "Carrega em «Verificar agora» para ver os primeiros pontos.",
    "chart.summary": "O que o gráfico mostra, ponto a ponto: {list}.",
    "chart.up": "a funcionar",
    "chart.down": "em baixo",
    "chart.code": "código {code} · {ms} ms",

    "sites.title": "Os teus sites",
    "sites.desc": "Como está cada site agora e como correu nos últimos 7 dias.",
    "sites.add": "+ Adicionar site",
    "sites.empty": "Ainda não há sites. Carrega em «+ Adicionar site» para juntar o primeiro.",
    "badge.paused": "Em pausa",
    "badge.down": "Em baixo",
    "badge.ssl": "Problema SSL",
    "badge.content": "Conteúdo errado",
    "badge.up": "A funcionar",
    "badge.unchecked": "Por verificar",
    "m.code": "Código",
    "m.response": "Resposta",
    "m.days7": "7 dias",
    "m.every": "A cada",
    "m.everyVal": "{n} min",
    "card.reason": "{label} · desde as {t}",
    "tag.sslOn": "SSL verificado",
    "tag.sslOff": "SSL ignorado",
    "tag.redirOn": "Segue redirecionamentos",
    "tag.redirOff": "Sem redirecionamentos",
    "tag.content": "Verifica o conteúdo",
    "tag.calendar": "Falha no Calendar",
    "tag.failsRow": { one: "{n} falha seguida", other: "{n} falhas seguidas" },
    "tag.failOf": "Falha {n} de {m} antes do alerta",
    "card.last": "Última verificação: {t}",
    "card.never": "Ainda não verificado",
    "card.check": "Verificar",
    "card.edit": "Editar",
    "card.checkedToast": "«{name}» verificado.",

    "log.title": "Últimas verificações",
    "log.desc": "As últimas 30 linhas da folha de cálculo, as mais recentes em cima.",
    "log.h.when": "Quando",
    "log.h.site": "Site",
    "log.h.status": "Estado",
    "log.h.code": "Código",
    "log.h.resp": "Resposta",
    "log.h.what": "O que aconteceu",
    "log.h.alert": "Alerta",
    "log.empty": "Ainda não há linhas. O registo só é escrito se o script estiver ligado a uma folha Google.",
    "log.ok": "Tudo bem",
    "log.sent": "Enviado",

    "cfg.sites.title": "Sites",
    "cfg.sites.desc": "Põe em pausa, edita ou apaga qualquer site.",
    "cfg.sites.new": "+ Novo site",
    "cfg.sites.empty": "A lista está vazia. Usa o formulário em baixo para adicionar um site.",
    "cfg.sub": "{url} · a cada {n} min · SSL {ssl}",
    "cfg.ssl.on": "verificado",
    "cfg.ssl.off": "ignorado",
    "cfg.pause": "Pausar",
    "cfg.resume": "Retomar",
    "cfg.delete": "Apagar",
    "cfg.confirmDelete": "Tens a certeza? Carrega outra vez",

    "ed.addTitle": "Adicionar um site",
    "ed.editTitle": "Editar: {name}",
    "ed.desc": "Fica guardado no script assim que carregares no botão em baixo.",
    "ed.cancel": "Cancelar",
    "ed.name": "Nome curto *",
    "ed.namePh": "ex.: o_meu_site",
    "ed.nameHint": "Só letras, algarismos, _ ou -. É assim que aparece nos alertas.",
    "ed.url": "Endereço do site *",
    "ed.urlHint": "Com http:// ou https:// à frente.",
    "ed.codes": "Códigos de resposta que significam «a funcionar»",
    "ed.codesHint": "Separados por vírgulas. Normalmente só 200.",
    "ed.interval": "Verificar a cada (minutos)",
    "ed.intervalHint": "Por omissão 10. Não pode ser mais frequente que a verificação automática acima. Máximo 1440 (um dia).",
    "ed.expect": "Texto que tem de aparecer na página (opcional)",
    "ed.expectPh": "Ex.: o nome do site no rodapé",
    "ed.expectHint": "Se a página carregar mas este texto faltar, o site conta como em baixo.",
    "ed.forbid": "Texto que indica que a página está avariada (opcional)",
    "ed.forbidHint": "Separados por vírgulas. Apanha páginas com a base de dados em baixo ou a conta suspensa que de outra forma pareceriam normais.",
    "ed.enabled": "Verificar este site",
    "ed.ssl": "Verificar também o certificado SSL (recomendado)",
    "ed.redir": "Seguir redirecionamentos (301 / 302)",
    "ed.add": "Adicionar site",
    "ed.save": "Guardar alterações",
    "ed.invalid": "Escreve um nome e um endereço que comece por http:// ou https://",
    "ed.savedToast": "«{name}» guardado.",
    "ed.addedToast": "«{name}» adicionado. Carrega em «Verificar agora» para o testar.",
    "ed.resumedToast": "«{name}» volta a ser verificado.",
    "ed.pausedToast": "«{name}» está em pausa.",
    "ed.deletedToast": "«{name}» apagado.",

    "tg.title": "Alertas no Telegram",
    "tg.desc": "O token fica escondido nas definições do script. Não está no código e nunca chega ao browser.",
    "tg.badge.off": "Por configurar",
    "tg.token": "Token do bot (do @BotFather)",
    "tg.show": "Mostrar",
    "tg.hide": "Esconder",
    "tg.showAria": "Mostrar ou esconder o token",
    "tg.tokenHint": "Cola o token completo que recebeste do @BotFather.",
    "tg.tokenSaved": "O token está guardado ({mask}). Deixa vazio para o manter.",
    "tg.chat": "Chat ID (o teu ou o de um grupo)",
    "tg.chatPh": "ex.: 123456789 ou -1001234567890",
    "tg.chatHint": "Envia /start ao bot antes do primeiro teste, senão o Telegram recusa a mensagem.",
    "tg.noChat": "Falta o Chat ID.",
    "tg.savedToast": "Telegram guardado. Carrega em «Enviar um teste» para confirmar.",
    "tg.testOk": "A mensagem de teste chegou ao Telegram.",

    "mailui.title": "Alertas por e-mail",
    "mailui.desc": "Em cima, um resumo curto do que aconteceu; em baixo, os detalhes técnicos. O histórico completo vem como ligação para a tua folha ou como anexo.",
    "mailui.legendAria": "O que significam as cores do e-mail",
    "mailui.leg.down": "Em baixo",
    "mailui.leg.ssl": "Certificado SSL",
    "mailui.leg.content": "Conteúdo errado",
    "mailui.leg.up": "Recuperado",
    "mailui.enabled": "Enviar os alertas também por e-mail",
    "mailui.hist": "Histórico no e-mail",
    "mailui.hist.link": "Ligação para a minha folha Google (como o script original)",
    "mailui.hist.attach": "Ficheiros CSV em anexo",
    "mailui.hist.both": "Ambos",
    "mailui.hist.noSheet": "Este script não está dentro de uma folha Google, por isso vais receber os ficheiros em anexo.",
    "mailui.to": "Para",
    "mailui.toPh": "tu@exemplo.pt",
    "mailui.toHint": "Vários endereços separados por vírgulas, no máximo 10. Vazio = endereço da tua conta Google.",
    "mailui.noAddr": "Sem endereço",
    "mailui.onToast": "Os alertas por e-mail estão ligados.",
    "mailui.offToast": "Os alertas por e-mail estão desligados.",
    "mailui.saveFirst": "Guarda primeiro as alterações e depois envia o teste.",
    "mailui.testOk": "Teste enviado para {to}.",
    "mailui.testLinked": "Teste enviado para {to}, com a ligação para a tua folha Google.",
    "mailui.testOkAtt": { one: "Teste enviado para {to}, com {n} ficheiro em anexo.", other: "Teste enviado para {to}, com {n} ficheiros em anexo." },

    "calui.title": "Falhas no Google Calendar",
    "calui.desc": "Cada falha confirmada torna-se um bloco vermelho que cresce enquanto o site está em baixo e fica verde quando volta.",
    "calui.enabled": "Pôr as falhas no Google Calendar",
    "calui.which": "Que calendário",
    "calui.optDedicated": "Calendário próprio «Website Monitor — Incidents» (recomendado)",
    "calui.optDefault": "O meu calendário principal",
    "calui.optCustom": "Outro calendário (por ID)",
    "calui.hint": "O calendário próprio é criado automaticamente; podes escondê-lo ou dar-lhe a sua cor.",
    "calui.writesTo": "Escreve em: {name}",
    "calui.id": "ID do calendário",
    "calui.idHint": "Google Calendar → Definições do calendário → Integrar calendário → ID do calendário.",
    "calui.test": "Criar um evento de teste",
    "calui.open": { one: "{n} falha aberta", other: "{n} falhas abertas" },
    "calui.needId": "Escreve o ID do calendário ou escolhe outra opção.",
    "calui.onToast": "Feito, as falhas passam a ir para o Calendar.",
    "calui.offToast": "O Calendar está desligado.",
    "calui.testOk": "Evento de teste adicionado a «{name}» às {t}.",

    "hookui.title": "Webhooks: IFTTT, Make, Zapier, Home Assistant…",
    "hookui.desc": "Envia cada alerta para um serviço de automação. A partir daí chegas a telemóveis, colunas inteligentes, luzes, Slack e milhares de apps.",
    "hookui.uses": "Com o que o podes ligar: IFTTT (liga para o teu telemóvel ou envia um SMS), Make e Zapier (acrescentam uma linha a uma folha, enviam um e-mail ou uma mensagem em milhares de apps), n8n (automatizações no teu próprio servidor), Home Assistant (põe uma luz a vermelho ou anuncia numa coluna inteligente), Slack, Google Chat e Discord (uma mensagem no canal da equipa), ntfy (notificação no telemóvel, sem conta). Escolhe o serviço, cola o endereço que ele te dá e carrega em «Enviar um teste».",
    "hookui.enabled": "Enviar os alertas para webhooks",
    "hookui.preset": "Formato",
    "hookui.url": "Endereço",
    "hookui.urlPh": "https://…",
    "hookui.saved": "Guardado ({mask}). Deixa vazio para o manter.",
    "hookui.add": "+ Adicionar webhook",
    "hookui.remove": "Remover",
    "hookui.hint": "Os endereços de webhook contêm chaves secretas, por isso ficam escondidos nas definições do script. No máximo 10.",
    "hookui.secret": "Segredo de assinatura (opcional)",
    "hookui.secretPh": "pelo menos 16 caracteres",
    "hookui.secretSaved": "Há um segredo guardado. Deixa vazio para o manter, escreve «-» para o remover.",
    "hookui.secretHint": "Se o definires, cada pedido leva o cabeçalho X-WM-Signature (HMAC-SHA256) para quem recebe confirmar que vem de ti.",
    "hookui.p.generic": "JSON — Make, Zapier, n8n, Home Assistant",
    "hookui.p.ifttt": "IFTTT (Webhooks)",
    "hookui.p.discord": "Discord",
    "hookui.p.slack": "Slack / Mattermost",
    "hookui.p.gchat": "Google Chat",
    "hookui.p.ntfy": "ntfy — notificação no telemóvel",
    "hookui.onToast": "Webhooks guardados.",
    "hookui.testOk": { one: "O teste chegou a {k} de {n} webhook.", other: "O teste chegou a {k} de {n} webhooks." },
    "hookui.none": "Ainda não há webhooks.",

    "ch.customhook": "webhook personalizado",
    "err.cwMethod": "Escolhe POST, PUT ou GET.",
    "err.cwUrl": "O endereço do webhook personalizado tem de começar por https://, apontar para um servidor público e só pode usar campos depois do domínio.",
    "err.cwTooLong": "O modelo é demasiado longo (máximo {n} caracteres).",
    "err.cwField": "Campo desconhecido: {name}. Usa apenas os campos listados por baixo do modelo.",
    "err.cwJson": "O modelo começa como JSON mas não é JSON válido. Verifica vírgulas, aspas e chavetas.",
    "err.cwHeader": "O cabeçalho extra tem um nome ou valor inválido (só letras, dígitos e hífenes; sem quebras de linha).",
    "err.cwNone": "Cola primeiro um endereço de webhook.",
    "err.cwFailed": "O teu webhook não aceitou o teste ({detail}). Verifica o endereço e o método.",
    "cwui.title": "Webhooks personalizados",
    "cwui.desc": "Cola qualquer endereço e o Website Monitor chama-o em cada alerta: a tua API, Node-RED, um script PHP, tudo o que fale HTTPS.",
    "cwui.enabled": "Usar webhook personalizado",
    "cwui.url": "Endereço do webhook",
    "cwui.urlPh": "https://o-teu-servidor.example/hook",
    "cwui.saved": "Guardado ({mask}). Deixa vazio para o manter.",
    "cwui.method": "Método",
    "cwui.template": "Corpo do pedido (opcional)",
    "cwui.templatePh": "Vazio = JSON padrão com todos os alertas.",
    "cwui.templateHint": "Começa por { ou [ → enviado como JSON, valores escapados automaticamente. Outra coisa → texto simples. Um pedido por site.",
    "cwui.fields": "Campos — toca para inserir",
    "cwui.getHint": "GET não tem corpo. Põe os campos no endereço, ex. ?site={{site}}&status={{status}}.",
    "cwui.header": "Cabeçalho extra (opcional)",
    "cwui.headerName": "Nome do cabeçalho, ex. Authorization",
    "cwui.headerValue": "Valor do cabeçalho, ex. Bearer …",
    "cwui.headerSaved": "Há um valor guardado. Deixa vazio para o manter, escreve «-» para o apagar.",
    "cwui.headerHint": "Para um token que o teu servidor espera. O valor fica escondido nas definições do script.",
    "cwui.signHint": "Assinado com o mesmo segredo dos webhooks acima (X-WM-Signature), se definiste um.",
    "cwui.onToast": "Webhook personalizado guardado.",
    "cwui.testOk": "O teste chegou ao teu webhook ({method}).",
    "cwui.advanced": "Avançado",
    "err.cwMax": "Podes ter no máximo {n} webhooks personalizados.",
    "err.cwGone": "Esse webhook já não existe. Recarrega a página.",
    "err.cwTooBig": "Este webhook é demasiado grande para guardar (o Google guarda no máximo 9 KB por definição). Encurta o corpo.",
    "err.hookTooBig": "A lista de webhooks é demasiado grande para guardar (o Google guarda no máximo 9 KB por definição). Remove alguns ou usa endereços mais curtos.",
    "cwui.add": "+ Adicionar outro webhook",
    "cwui.label": "Nome (opcional)",
    "cwui.labelPh": "ex. Node-RED, a minha API",
    "cwui.delete": "Apagar",
    "cwui.deleted": "Webhook apagado.",
    "cwui.unnamed": "Webhook {n}",
    "cwui.empty": "Ainda não há webhooks personalizados. Adiciona um e cola o endereço.",
    "cwui.unsaved": "Novo, ainda não guardado",
    "cwui.count": "{k} de {n}",
    "cwui.clearHint": "Escreve «-» para apagar o endereço guardado.",
    "cwui.retype": "O endereço guardado está escondido. Cola de novo o endereço completo e depois adiciona os campos.",
    "ch.discord": "Discord",
    "err.dcUrl": "Isso não é um webhook de canal Discord. Deve ser assim: https://discord.com/api/webhooks/123…/abc…",
    "err.dcNone": "Cola primeiro o endereço do webhook do Discord.",
    "err.dcMentionId": "O ID do cargo ou do utilizador tem 17–20 dígitos. No Discord: Definições → Avançado → Modo de programador, depois clique direito → Copiar ID.",
    "err.dcThread": "O ID da thread tem 17–20 dígitos.",
    "err.dcFailed": "O Discord não aceitou o teste ({detail}).",
    "dc.f.status": "Estado",
    "dc.f.http": "Código HTTP",
    "dc.f.ms": "Resposta",
    "dc.f.down": "Esteve em baixo",
    "dc.f.advice": "O que fazer",
    "dcui.title": "Discord",
    "dcui.desc": "Alertas coloridos diretamente num canal Discord, com menção quando algo avaria.",
    "dcui.enabled": "Enviar alertas para o Discord",
    "dcui.silent": "As recuperações chegam em silêncio",
    "dcui.url": "Endereço do webhook do canal",
    "dcui.urlPh": "https://discord.com/api/webhooks/…",
    "dcui.howTo": "Discord → definições do canal → Integrações → Webhooks → Novo webhook → Copiar URL.",
    "dcui.saved": "Guardado ({mask}). Deixa vazio para o manter.",
    "dcui.mention": "Mencionar em problemas",
    "dcui.m.none": "Ninguém",
    "dcui.m.here": "@here",
    "dcui.m.everyone": "@everyone",
    "dcui.m.role": "Um cargo",
    "dcui.m.user": "Uma pessoa",
    "dcui.mentionId": "ID do cargo ou do utilizador",
    "dcui.mentionHint": "Só os problemas mencionam. Nunca as recuperações nem os testes.",
    "dcui.thread": "ID da thread (opcional)",
    "dcui.threadHint": "Necessário em canais de fórum; caso contrário deixa vazio.",
    "dcui.dupHint": "Este endereço também está na lista de webhooks. É enviado só uma vez, daqui.",
    "dcui.onToast": "Discord guardado.",
    "dcui.testOk": "O teste chegou ao Discord.",
    "gcui.title": "Google Chat",
    "gcui.desc": "Alertas num espaço do Google Chat. A queda e o regresso de cada site ficam no mesmo fio.",
    "gcui.enabled": "Enviar alertas para o Google Chat",
    "gcui.thread": "Cada site no seu próprio fio",
    "gcui.url": "Endereço do webhook do espaço",
    "gcui.urlPh": "https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "gcui.howTo": "Google Chat no computador → o teu espaço → a seta ao lado do nome → Apps e integrações → Adicionar webhooks → Guardar → Copiar link.",
    "gcui.workspace": "Só funciona em contas Google Workspace Business ou Enterprise. Numa conta Gmail normal o botão «Adicionar webhooks» não aparece.",
    "gcui.saved": "Guardado ({mask}). Deixa vazio para o manter.",
    "gcui.dupHint": "Este endereço também está na lista de webhooks. Sai uma só vez, daqui.",
    "gcui.onToast": "Google Chat guardado.",
    "gcui.testOk": "O teste chegou ao Google Chat.",
    "err.gcUrl": "Isto não é um webhook do Google Chat. Devia ser assim: https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "err.gcNone": "Cola primeiro o endereço do webhook do Google Chat.",
    "err.gcFailed": "O Google Chat não aceitou o teste ({detail}).",
    "mon.legend": "Intervalo de verificação",
    "mon.m1": "1 minuto",
    "mon.m5": "5 minutos",
    "mon.m10": "10 minutos",
    "mon.intervalHint": "Quanto mais vezes verificas, mais cedo sabes, mas a Google dá só 90 minutos de execução por dia. O Website Monitor reparte esse tempo sozinho para nunca parar.",
    "mon.timeout": "Tempo de espera em segundos",
    "mon.timeoutHint": "Quanto tempo espera a resposta do site. Entre 1 e 30. Um site que não responde a tempo conta como em baixo.",
    "mon.retries": "Reverificações de confirmação",
    "mon.retriesHint": "Quantas verificações mais depois da primeira falha antes de enviar o alerta. Entre 0 e 5. Zero = alerta na primeira falha.",
    "mon.save": "Guardar definições",
    "mon.savedToast": "Definições de verificação guardadas.",
    "grp.nav": "Secções das definições",
    "grp.sites": "Sites",
    "grp.sitesD": "O que o Website Monitor vigia.",
    "grp.when": "Verificação",
    "grp.whenD": "Quando correm as verificações.",
    "grp.alerts": "Alertas",
    "grp.alertsD": "Onde ficas a saber dos problemas. Ativa quantos quiseres.",
    "grp.history": "Histórico",
    "grp.historyD": "Cada incidente, guardado no teu calendário.",
    "grp.care": "Manutenção",
    "grp.careD": "Cópia de segurança, reposição e apoio.",
    "hero.ok": "Está tudo a funcionar",
    "hero.bad": "Algo precisa da tua atenção",
    "hero.idle": "A verificação automática está desligada",
    "hero.empty": "Ainda nada para vigiar",
    "hero.emptySub": "Adiciona o primeiro site nas Definições.",
    "grp.sitesT": "O que estás a vigiar",
    "grp.whenT": "Quando verifica",
    "grp.alertsT": "Para onde vão os alertas",
    "grp.historyT": "Histórico de incidentes",
    "grp.careT": "Manutenção",
    "hero.sub": "{a} de {b} sites online · {meta}",

    "trg.title": "Verificação automática",
    "trg.desc": "Liga ou desliga a verificação e escolhe de quanto em quanto tempo corre, quanto espera por uma resposta e quantas vezes confirma uma queda.",
    "trg.summary": "Intervalo: {n} min · Tempo limite: {s} s · Reverificações antes de um alerta: {r} · Usado nas últimas 24 h: {u} de {b} min",
    "trg.quick": "Abrir as definições rápidas numa página à parte",
    "set.err.interval": "Escolhe um intervalo de verificação: {list} minutos.",
    "set.err.timeout": "O tempo limite tem de ser um número inteiro entre {a} e {b} segundos.",
    "set.err.retries": "As reverificações têm de ser um número inteiro entre {a} e {b}.",
    "trg.start": "Iniciar a verificação automática",
    "trg.stop": "Parar a verificação automática",
    "trg.onToast": "A verificação automática está ligada.",
    "trg.offToast": "A verificação automática parou. Deixas de receber alertas.",

    "bk.title": "Cópia de segurança",
    "bk.desc": "Guarda a lista de sites como texto JSON ou repõe-na.",
    "bk.copy": "Copiar a lista",
    "bk.paste": "Colar uma lista",
    "bk.apply": "Substituir a lista por esta",
    "bk.copied": "Lista copiada. Cola-a num sítio seguro como cópia de segurança.",
    "bk.shown": "A lista está na caixa em baixo. Copia-a dali.",
    "bk.empty": "A caixa está vazia. Cola uma lista que tenhas copiado antes.",
    "bk.notArray": "tem de ser uma lista entre parênteses retos [ ... ].",
    "bk.applied": { one: "Nova lista aplicada: {n} site.", other: "Nova lista aplicada: {n} sites." },
    "bk.invalid": "Esse texto não é uma lista válida: {msg}",

    "don.title": "Gostas do Website Monitor?",
    "don.body": "É grátis, sem anúncios e feito por uma só pessoa em Tulcea nas horas vagas. Se te poupou uma má noite, um café mantém-no vivo.",
    "don.btn": "Doar com PayPal",
    "don.note": "Abre o PayPal num novo separador. Cartão ou conta PayPal, qualquer valor.",
    "don.made": "Feito com cuidado em Tulcea, Roménia",

    "fold.switch": "Recolher os serviços desligados",

    "fold.hint": "Um serviço desligado mostra só o nome e um botão para o abrir. Os ligados ficam à vista.",

    "fold.open": "Abrir",

    "fold.close": "Recolher",

    "about.title": "Sobre o autor",

    "about.lead": "Călin Cătălin Alexandru (z3r001) é arquiteto de sistemas e programador autodidata de Tulcea, na Roménia, com mais de 20 anos em redes, segurança informática e espectro de rádio.",

    "about.p1": "Escreve C, C++, Python, PHP e JavaScript em Linux, Windows e macOS. Interessa-lhe mais o mecanismo por trás do que os botões à frente: como os dados circulam, onde algo pode partir e como evitar que parta.",

    "about.p2": "O Website Monitor nasceu de uma necessidade dele: saber primeiro quando os seus sites caem, sem servidor e sem assinatura. Cada versão foi experimentada em quedas reais, não só no papel.",

    "about.motto": "«A tática sem estratégia é o ruído antes da derrota.» — Sun Tzu",

    "about.more": "Ler mais",

    "about.less": "Mostrar menos",

    "rst.title": "Repor contadores",
    "rst.desc": "Limpa os contadores de erros, as estatísticas diárias e a memória das falhas. A folha de cálculo fica intacta.",
    "rst.btn": "Repor contadores",
    "rst.confirm": "Tens a certeza? Carrega outra vez nos próximos 4 segundos",
    "rst.done": "Contadores limpos."
  }
};

// ===== i18n/ro.gs =====
// Website Monitor — Română
// Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)
(globalThis.WM_I18N = globalThis.WM_I18N || {}).ro = {
  meta: { name: "Română", plural: "ro", dec: "," },
  strings: {
    "app.title": "Website Monitor — Panou",
    "web.denied.title": "Acces refuzat",
    "web.denied.body": "Acces refuzat. Acest panou e privat.",
    "menu.open": "Deschide panoul",
    "menu.run": "Verifică acum toate site-urile",
    "menu.trigger": "Pornește verificarea automată",

    "err.TIMEOUT.label": "Nu răspunde la timp",
    "err.TIMEOUT.plain": "Serverul nu a răspuns în timp util. Vizitatorii văd pagina încărcându-se la nesfârșit.",
    "err.TIMEOUT.advice": "Verifică dacă serverul e supraîncărcat sau oprit. Dacă e la hosting, vezi pagina lor de status.",
    "err.DNS_FAILED.label": "Domeniul nu poate fi găsit",
    "err.DNS_FAILED.plain": "Adresa site-ului nu mai duce nicăieri. Vizitatorii primesc „site-ul nu poate fi găsit”.",
    "err.DNS_FAILED.advice": "Verifică dacă domeniul a expirat și dacă setările DNS de la registrar sunt corecte.",
    "err.CERT_INVALID.label": "Certificat SSL invalid",
    "err.CERT_INVALID.plain": "Site-ul merge, dar certificatul de securitate e expirat sau greșit. Browserele afișează un avertisment roșu și sperie vizitatorii.",
    "err.CERT_INVALID.advice": "Reînnoiește certificatul (Let's Encrypt, Cloudflare sau hosting) și verifică să acopere exact domeniul.",
    "err.CONNECTION_REFUSED.label": "Serverul refuză conexiunea",
    "err.CONNECTION_REFUSED.plain": "Serverul există, dar închide ușa în fața oricui. De obicei serviciul web e oprit.",
    "err.CONNECTION_REFUSED.advice": "Repornește serverul web (Apache/Nginx) sau verifică firewall-ul.",
    "err.HTTP_ERROR.label": "Serverul răspunde cu eroare",
    "err.HTTP_ERROR.plain": "Serverul răspunde, dar cu un cod de eroare în loc de pagină.",
    "err.HTTP_ERROR.advice": "Uită-te în logurile serverului sau ale aplicației (PHP, bază de date).",
    "err.CONTENT_MISMATCH.label": "Pagină greșită",
    "err.CONTENT_MISMATCH.plain": "Pagina se încarcă, dar conținutul nu e cel bun: lipsește textul așteptat sau apare un mesaj de eroare.",
    "err.CONTENT_MISMATCH.advice": "Deschide site-ul în browser. De obicei e baza de date picată sau contul de hosting suspendat.",
    "err.UNKNOWN.label": "Eroare necunoscută",
    "err.UNKNOWN.plain": "Site-ul nu a putut fi verificat, iar motivul nu e clar.",
    "err.UNKNOWN.advice": "Deschide site-ul manual și verifică logurile.",

    "http.none": "fără răspuns",
    "http.ok": "OK",
    "http.server": "eroare de server",
    "http.client": "eroare de cerere",
    "http.301": "mutat permanent",
    "http.302": "redirecționare temporară",
    "http.400": "cerere greșită",
    "http.401": "cere autentificare",
    "http.403": "acces interzis",
    "http.404": "pagina nu există",
    "http.408": "timpul cererii a expirat",
    "http.429": "prea multe cereri, serverul limitează",
    "http.500": "eroare internă a serverului",
    "http.502": "gateway greșit, serverul din spate nu răspunde",
    "http.503": "serviciu indisponibil, suprasolicitat sau în mentenanță",
    "http.504": "gateway timeout",
    "http.520": "Cloudflare: eroare necunoscută de la server",
    "http.521": "Cloudflare: serverul e oprit",
    "http.522": "Cloudflare: conexiunea a expirat",
    "http.523": "Cloudflare: serverul nu poate fi atins",
    "http.524": "Cloudflare: serverul a răspuns prea greu",
    "http.525": "Cloudflare: handshake SSL eșuat",
    "http.526": "Cloudflare: certificat invalid pe server",

    "u.second": { one: "{n} secundă", few: "{n} secunde", other: "{n} de secunde" },
    "u.minute": { one: "{n} minut", few: "{n} minute", other: "{n} de minute" },
    "u.hour": { one: "{n} oră", few: "{n} ore", other: "{n} de ore" },
    "u.day": { one: "{n} zi", few: "{n} zile", other: "{n} de zile" },
    "dur.and": "{a} și {b}",
    "dur.secDec": "{n} secunde",

    "status.up": "Funcționează",
    "status.down": "Picat",
    "status.ssl": "Merge, dar cu certificat invalid",
    "status.content": "Se încarcă, dar cu conținut greșit",
    "head.up": "{name} merge din nou",
    "head.down": "{name} nu merge",
    "head.ssl": "{name}: problemă la certificatul SSL",
    "head.content": "{name}: pagina afișează conținut greșit",
    "reason.upAfter": "A stat picat {d}. Vizitatorii îl pot folosi din nou.",
    "reason.up": "Vizitatorii îl pot folosi din nou.",
    "reason.http": "Serverul răspunde cu eroarea {code}. Vizitatorii nu văd site-ul.",
    "since.down": "Picat de la",
    "since.issue": "Problema există de la",
    "alert.sinceFor": "{since} {t}, adică de {d}",
    "alert.recoveredAt": "Revenit la {t}",
    "alert.between": "Între {a} și {b}.",
    "alert.nowResponse": "Răspunde acum: {code}, în {ms}",
    "alert.batch": "măsurat în lot",
    "alert.whatToDo": "Ce poți face: {advice}",
    "alert.code": "cod {code}",
    "alert.nDown": { one: "{n} site picat", few: "{n} site-uri picate", other: "{n} de site-uri picate" },
    "alert.nUp": { one: "{n} revenit", few: "{n} revenite", other: "{n} de revenite" },
    "common.serverTime": "Ora serverului: {t}",

    "tg.test.title": "Telegramul e conectat",
    "tg.test.body": "De acum primești aici alerta când pică un site și când revine.",

    "mail.label.down": "PICAT",
    "mail.label.ssl": "CERTIFICAT SSL",
    "mail.label.content": "CONȚINUT GREȘIT",
    "mail.label.up": "REVENIT",
    "mail.label.info": "INFO",
    "mail.lead.bad": { one: "Atenție: unul dintre site-urile tale are nevoie de tine. Uite ce se întâmplă.", few: "Atenție: {n} dintre site-urile tale au nevoie de tine. Uite ce se întâmplă.", other: "Atenție: {n} de site-uri au nevoie de tine. Uite ce se întâmplă." },
    "mail.lead.good": { one: "Vești bune: totul a revenit la normal.", few: "Vești bune: toate cele {n} site-uri au revenit la normal.", other: "Vești bune: toate cele {n} de site-uri au revenit la normal." },
    "mail.lead.mixed": "Vești amestecate: {n} încă au probleme, {m} și-au revenit. Cele mai grave sunt primele.",
    "mail.s.downFor": "Picat de",
    "mail.s.wasDown": "A stat picat",
    "mail.s.response": "Răspuns",
    "mail.s.uptime": "Uptime 7 zile",
    "mail.strip.title": "Ultimele 30 de zile",
    "mail.strip.ago": "acum 30 de zile",
    "mail.strip.today": "Azi",
    "mail.strip.noData": "fără date",
    "mail.details": "DETALII TEHNICE",
    "mail.r.address": "Adresă",
    "mail.r.status": "Stare",
    "mail.r.http": "Cod HTTP",
    "mail.r.response": "Timp de răspuns",
    "mail.r.downExact": "Durata exactă a căderii",
    "mail.r.unreported": "Incident neanunțat la timp",
    "mail.r.type": "Tip problemă",
    "mail.r.internal": "Cod intern",
    "mail.r.message": "Mesaj tehnic",
    "mail.r.failures": "Eșecuri la rând",
    "mail.r.advice": "Ce poți face",
    "mail.r.uptime7": "Disponibilitate pe 7 zile",
    "mail.r.interval": "Verificat la fiecare",
    "mail.r.ssl": "Verificare certificat SSL",
    "mail.v.uptime7": "{pct}% ({ok} din {total} verificări reușite)",
    "mail.v.on": "pornită",
    "mail.v.off": "oprită",
    "mail.footer": "Trimis de Website Monitor · ora serverului {t}",
    "mail.subj.upAfter": "{name} merge din nou după {d}",
    "mail.att.none": "Nu există încă istoric de atașat.",
    "mail.att.off": "Atașarea istoricului e oprită din setări.",
    "mail.att.full": "istoricul complet al verificărilor ({n} rânduri{zip})",
    "mail.att.zip": ", arhivat ZIP fiindcă e mare",
    "mail.att.daily": "rezumatul zilnic de disponibilitate ({n} zile-site)",
    "mail.att.note": "Atașat: {list}. Se deschid direct în Excel sau Google Sheets.",
    "mail.att.and": " și ",
    "mail.sheet.open": "Deschide în Google Sheets",
    "mail.sheet.note": "Fiecare verificare, la zi, în foaia ta Google",
    "mail.att.failed": "(Istoricul nu a putut fi atașat de data asta.)",
    "mail.test.subject": "Website Monitor: test reușit",
    "mail.test.title": "E-mailurile de alertă funcționează",
    "mail.test.body": "Mai jos vezi cum arată fiecare tip de alertă. Sunt doar exemple, site-urile tale n-au nimic.",
    "mail.test.pre": "Test reușit. Așa arată alertele tale.",
    "mail.test.lead": "Salut! E doar un test, nu s-a stricat nimic. Îl primești ca să știi cum arată o alertă adevărată.",

    "csv.h.time": "Data și ora",
    "csv.h.site": "Site",
    "csv.h.status": "Stare",
    "csv.h.http": "Cod HTTP",
    "csv.h.ms": "Timp răspuns (ms)",
    "csv.h.type": "Tip problemă",
    "csv.h.details": "Detalii",
    "csv.h.retry": "Etapă confirmare",
    "csv.h.alert": "Alertă trimisă",
    "csv.d.site": "Site",
    "csv.d.day": "Zi",
    "csv.d.checks": "Verificări",
    "csv.d.ok": "Reușite",
    "csv.d.pct": "Disponibilitate %",
    "csv.up": "FUNCȚIONEAZĂ",
    "csv.down": "PICAT",
    "csv.yes": "DA",
    "csv.no": "NU",
    "csv.retry": "Reverificare {n}",

    "cal.desc": "Incidente detectate automat de Website Monitor.",
    "cal.pending": "(se creează la primul incident)",
    "cal.t.down": "PICAT · {name}",
    "cal.t.up": "REZOLVAT · {name} · {d}",
    "cal.t.test": "TEST · Website Monitor",
    "cal.l.site": "Site: {v}",
    "cal.l.url": "URL: {v}",
    "cal.l.start": "Început incident: {v}",
    "cal.l.back": "Revenit: {v}",
    "cal.l.total": "Durată totală: {v}",
    "cal.l.firstOk": "Primul răspuns bun: {code} în {ms}",
    "cal.l.what": "Ce se întâmplă: {v}",
    "cal.l.http": "Cod HTTP: {v}",
    "cal.l.advice": "Ce poți face: {v}",
    "cal.l.detail": "Detaliu: {v}",
    "cal.l.failures": "Eșecuri la rând: {v}",
    "cal.l.lastCheck": "Ultima verificare: {v}",
    "cal.test.l1": "Eveniment de test creat din panoul Website Monitor.",
    "cal.test.l2": "Dacă îl vezi, incidentele reale vor apărea exact în acest calendar. Îl poți șterge liniștit.",

    "hook.test.title": "Webhook conectat",
    "hook.test.body": "De acum Website Monitor își trimite alertele și aici.",

    "err.access": "Acces refuzat. Doar proprietarul scriptului poate folosi panoul.",
    "err.targetsArray": "Lista de site-uri trebuie să fie o listă.",
    "err.targetInvalid": "Setări invalide pentru „{name}”. Verifică numele și adresa publică (http/https).",
    "err.targetDuplicate": "Există deja un site numit „{name}”. Folosește nume unice.",
    "err.targetNotFound": "Site-ul „{name}” nu e în listă.",
    "err.tgBoth": "E nevoie și de tokenul botului, și de Chat ID.",
    "err.tgToken": "Tokenul botului nu arată bine (trebuie să fie de forma 123456789:ABCdef...).",
    "err.tgChat": "Chat ID-ul trebuie să fie un număr, de ex. 123456789 sau -100...",
    "err.tgNotConfigured": "Salvează mai întâi tokenul botului și Chat ID-ul.",
    "err.tgRejected": "Telegram a refuzat mesajul. Verifică dacă i-ai scris botului /start și dacă ID-ul e corect.",
    "err.mailInvalid": "„{addr}” nu arată ca o adresă de e-mail validă.",
    "err.mailMax": "Maximum {n} destinatari. Google limitează câte e-mailuri poate trimite un script pe zi.",
    "err.mailNone": "Pune cel puțin o adresă de e-mail.",
    "err.mailSaveFirst": "Salvează mai întâi cel puțin o adresă de e-mail.",
    "err.mailFailed": "E-mailul nu a plecat. Verifică adresa sau cota zilnică Google (vezi Executions în editor).",
    "err.calCustomMissing": "ID-ul calendarului personalizat lipsește sau are format greșit.",
    "err.calNotFound": "Calendarul „{id}” nu există sau nu ai acces la el.",
    "err.calIdInvalid": "ID de calendar invalid. Îl găsești în Google Calendar → Setări calendar → Integrare calendar.",
    "err.calNotEnabled": "Pornește și salvează mai întâi jurnalul în Calendar.",
    "err.busy": "Chiar acum rulează o altă verificare. Mai încearcă în câteva secunde.",
    "err.hookUrl": "Adresa unui webhook trebuie să înceapă cu https:// și să ducă la un server public.",
    "err.hookNtfy": "La ntfy pune adresa completă a topicului, de ex. https://ntfy.sh/alertele-mele.",
    "err.hookMax": "Maximum {n} webhook-uri.",
    "err.hookNone": "Pune mai întâi cel puțin o adresă de webhook.",
    "err.hookSecret": "Cheia de semnare trebuie să aibă minimum 16 caractere, sau să lipsească.",
    "err.hookFailed": "Niciun webhook n-a acceptat testul ({detail}). Verifică adresa.",

    "ui.loading": "Se încarcă...",
    "ui.updatedAt": "Actualizat la {t}",
    "ui.navAria": "Secțiuni principale",
    "ui.tab.dashboard": "Panou",
    "ui.tab.settings": "Setări",
    "ui.auto.title": "Panoul se actualizează singur la fiecare minut",
    "ui.auto.off": "Auto: oprit",
    "ui.auto.on": "Auto: la 1 min",
    "ui.auto.toast": "Panoul se actualizează singur la fiecare minut.",
    "ui.theme.aria": "Schimbă între temă întunecată și luminoasă",
    "ui.theme.dark": "Temă: întunecată",
    "ui.theme.light": "Temă: luminoasă",
    "ui.lang.aria": "Limbă",
    "ui.lang.toast": "Limba a fost schimbată.",
    "ui.refresh": "Actualizează",
    "ui.runNow": "Verifică acum",
    "ui.busy.loading": "Încarc...",
    "ui.busy.checking": "Verific...",
    "ui.busy.saving": "Salvez...",
    "ui.busy.sending": "Trimit...",
    "ui.busy.creating": "Creez...",
    "ui.busy.applying": "Aplic...",
    "ui.busy.resetting": "Resetez...",
    "ui.busy.verifying": "Verific accesul...",
    "ui.toast.allChecked": "Am verificat toate site-urile.",
    "ui.toast.loadFail": "Nu am putut încărca datele: {msg}",
    "ui.common.save": "Salvează",
    "ui.common.sendTest": "Trimite un test",
    "ui.common.off": "Oprit",
    "ui.common.active": "Activ",
    "ui.common.error": "Eroare",

    "kpi.uptime.label": "Disponibilitate · 7 zile",
    "kpi.uptime.meta0": "Toate site-urile active",
    "kpi.uptime.checks": { one: "{n} verificare în ultimele 7 zile", few: "{n} verificări în ultimele 7 zile", other: "{n} de verificări în ultimele 7 zile" },
    "kpi.uptime.none": "Apare după primele verificări",
    "kpi.online.label": "Site-uri care merg",
    "kpi.online.problems": { one: "{n} site are probleme", few: "{n} site-uri au probleme", other: "{n} de site-uri au probleme" },
    "kpi.online.allPaused": "toate merg · {n} pe pauză",
    "kpi.online.all": "toate merg",
    "kpi.lat.label": "Timp mediu de răspuns",
    "kpi.lat.meta0": "Cât așteaptă un vizitator primul răspuns",
    "kpi.lat.range": "cel mai rapid {a} ms · cel mai lent {b} ms",
    "kpi.lat.none": "Apasă „Verifică acum” ca să măsori",
    "kpi.eng.label": "Verificare automată",
    "kpi.eng.on": "Pornită",
    "kpi.eng.off": "Oprită",
    "kpi.eng.channels": "Alerte pe {list}",
    "kpi.eng.none": "Nicio alertă setată: nu vei afla când pică!",
    "ch.telegram": "Telegram",
    "ch.email": "e-mail",
    "ch.webhook": "webhook-uri",
    "ch.calendar": "Calendar",

    "chart.title": "Timpul de răspuns, verificare cu verificare",
    "chart.desc": "Treci cu mouse-ul sau atinge graficul. Punct roșu = picat, punct galben = lent (peste 1,5 secunde).",
    "chart.filterAria": "Filtrează graficul pe site",
    "chart.aria": "Graficul timpului de răspuns",
    "chart.all": "Toate site-urile",
    "chart.empty": "Apasă „Verifică acum” ca să apară primele puncte.",
    "chart.summary": "Ce arată graficul, punct cu punct: {list}.",
    "chart.up": "merge",
    "chart.down": "picat",
    "chart.code": "cod {code} · {ms} ms",

    "sites.title": "Site-urile tale",
    "sites.desc": "Starea fiecărui site acum și cât a mers în ultimele 7 zile.",
    "sites.add": "+ Adaugă site",
    "sites.empty": "Nu ai încă niciun site. Apasă „+ Adaugă site” ca să-l pui pe primul.",
    "badge.paused": "Pauză",
    "badge.down": "Picat",
    "badge.ssl": "Problemă SSL",
    "badge.content": "Conținut greșit",
    "badge.up": "Merge",
    "badge.unchecked": "Neverificat",
    "m.code": "Cod",
    "m.response": "Răspuns",
    "m.days7": "7 zile",
    "m.every": "La fiecare",
    "m.everyVal": "{n} min",
    "card.reason": "{label} · de la {t}",
    "tag.sslOn": "SSL verificat",
    "tag.sslOff": "SSL ignorat",
    "tag.redirOn": "Urmează redirect",
    "tag.redirOff": "Fără redirect",
    "tag.content": "Verifică conținutul",
    "tag.calendar": "Incident în Calendar",
    "tag.failsRow": { one: "{n} eșec la rând", few: "{n} eșecuri la rând", other: "{n} de eșecuri la rând" },
    "tag.failOf": "Eșec {n} din {m} până la alertă",
    "card.last": "Ultima verificare: {t}",
    "card.never": "Încă neverificat",
    "card.check": "Verifică",
    "card.edit": "Editează",
    "card.checkedToast": "Am verificat „{name}”.",

    "log.title": "Ultimele verificări",
    "log.desc": "Ultimele 30 de rânduri din foaia de calcul, cele mai noi sus.",
    "log.h.when": "Când",
    "log.h.site": "Site",
    "log.h.status": "Stare",
    "log.h.code": "Cod",
    "log.h.resp": "Răspuns",
    "log.h.what": "Ce s-a întâmplat",
    "log.h.alert": "Alertă",
    "log.empty": "Încă nu există rânduri. Jurnalul se scrie doar dacă scriptul e legat de un Google Sheet.",
    "log.ok": "În regulă",
    "log.sent": "Trimisă",

    "cfg.sites.title": "Site-uri",
    "cfg.sites.desc": "Pune pe pauză, editează sau șterge orice site.",
    "cfg.sites.new": "+ Site nou",
    "cfg.sites.empty": "Lista e goală. Folosește formularul de mai jos ca să adaugi un site.",
    "cfg.sub": "{url} · la {n} min · SSL {ssl}",
    "cfg.ssl.on": "verificat",
    "cfg.ssl.off": "ignorat",
    "cfg.pause": "Pune pe pauză",
    "cfg.resume": "Pornește",
    "cfg.delete": "Șterge",
    "cfg.confirmDelete": "Sigur? Apasă iar",

    "ed.addTitle": "Adaugă un site",
    "ed.editTitle": "Editează: {name}",
    "ed.desc": "Se salvează în script imediat ce apeși butonul de jos.",
    "ed.cancel": "Renunță",
    "ed.name": "Nume scurt *",
    "ed.namePh": "ex: site_ul_meu",
    "ed.nameHint": "Doar litere, cifre, _ sau -. Așa apare în alerte.",
    "ed.url": "Adresa site-ului *",
    "ed.urlHint": "Cu http:// sau https:// în față.",
    "ed.codes": "Coduri de răspuns care înseamnă „merge”",
    "ed.codesHint": "Separate prin virgulă. De obicei doar 200.",
    "ed.interval": "Verifică la fiecare (minute)",
    "ed.intervalHint": "Implicit 10. Nu poate fi mai des decât verificarea automată de mai sus. Maximum 1440 (o zi).",
    "ed.expect": "Text care trebuie să apară în pagină (opțional)",
    "ed.expectPh": "Ex.: numele site-ului din subsol",
    "ed.expectHint": "Dacă pagina se încarcă, dar textul ăsta lipsește, site-ul e considerat picat.",
    "ed.forbid": "Texte care înseamnă că pagina e stricată (opțional)",
    "ed.forbidHint": "Separate prin virgulă. Prind paginile cu baza de date căzută sau contul suspendat, care altfel par „în regulă”.",
    "ed.enabled": "Verifică acest site",
    "ed.ssl": "Verifică și certificatul SSL (recomandat)",
    "ed.redir": "Urmează redirecționările (301 / 302)",
    "ed.add": "Adaugă site-ul",
    "ed.save": "Salvează modificările",
    "ed.invalid": "Pune un nume și o adresă care începe cu http:// sau https://",
    "ed.savedToast": "Am salvat „{name}”.",
    "ed.addedToast": "Am adăugat „{name}”. Apasă „Verifică acum” ca să-l testezi.",
    "ed.resumedToast": "„{name}” se verifică din nou.",
    "ed.pausedToast": "„{name}” e pe pauză.",
    "ed.deletedToast": "Am șters „{name}”.",

    "tg.title": "Alerte pe Telegram",
    "tg.desc": "Tokenul stă ascuns în setările scriptului. Nu e în cod și nu ajunge niciodată în browser.",
    "tg.badge.off": "Nesetat",
    "tg.token": "Tokenul botului (de la @BotFather)",
    "tg.show": "Arată",
    "tg.hide": "Ascunde",
    "tg.showAria": "Arată sau ascunde tokenul",
    "tg.tokenHint": "Lipește tokenul întreg primit de la @BotFather.",
    "tg.tokenSaved": "Tokenul e salvat ({mask}). Lasă gol ca să rămână același.",
    "tg.chat": "Chat ID (al tău sau al unui grup)",
    "tg.chatPh": "ex: 123456789 sau -1001234567890",
    "tg.chatHint": "Scrie-i botului /start înainte de primul test, altfel Telegram refuză mesajul.",
    "tg.noChat": "Lipsește Chat ID-ul.",
    "tg.savedToast": "Telegram salvat. Apasă „Trimite un test” ca să verifici.",
    "tg.testOk": "Mesajul de test a ajuns pe Telegram.",

    "mailui.title": "Alerte pe e-mail",
    "mailui.desc": "Sus scrie pe scurt ce s-a întâmplat, jos sunt detaliile tehnice. Istoricul complet vine ca link spre foaia ta sau ca fișier atașat.",
    "mailui.legendAria": "Ce înseamnă culorile din e-mail",
    "mailui.leg.down": "Picat",
    "mailui.leg.ssl": "Certificat SSL",
    "mailui.leg.content": "Conținut greșit",
    "mailui.leg.up": "Revenit",
    "mailui.enabled": "Trimite alertele și pe e-mail",
    "mailui.hist": "Istoricul din e-mail",
    "mailui.hist.link": "Link spre foaia mea Google (ca în scriptul original)",
    "mailui.hist.attach": "Fișiere CSV atașate",
    "mailui.hist.both": "Amândouă",
    "mailui.hist.noSheet": "Scriptul nu stă într-un Google Sheet, așa că vei primi fișierele atașate.",
    "mailui.to": "Către",
    "mailui.toPh": "tu@exemplu.ro",
    "mailui.toHint": "Mai multe adrese separate prin virgulă, maximum 10. Gol = adresa contului Google.",
    "mailui.noAddr": "Fără adresă",
    "mailui.onToast": "Alertele pe e-mail sunt pornite.",
    "mailui.offToast": "Alertele pe e-mail sunt oprite.",
    "mailui.saveFirst": "Salvează întâi modificările, apoi trimite testul.",
    "mailui.testOk": "Test trimis către {to}.",
    "mailui.testLinked": "Test trimis către {to}, cu linkul spre foaia ta Google.",
    "mailui.testOkAtt": { one: "Test trimis către {to}, cu {n} fișier atașat.", few: "Test trimis către {to}, cu {n} fișiere atașate.", other: "Test trimis către {to}, cu {n} de fișiere atașate." },

    "calui.title": "Incidente în Google Calendar",
    "calui.desc": "Fiecare cădere confirmată devine un bloc roșu care crește cât stă site-ul jos și se face verde la revenire.",
    "calui.enabled": "Pune incidentele în Google Calendar",
    "calui.which": "În ce calendar",
    "calui.optDedicated": "Calendar dedicat „Website Monitor — Incidents” (recomandat)",
    "calui.optDefault": "Calendarul meu principal",
    "calui.optCustom": "Alt calendar (după ID)",
    "calui.hint": "Calendarul dedicat se creează automat și îl poți ascunde sau colora separat.",
    "calui.writesTo": "Scrie în: {name}",
    "calui.id": "ID calendar",
    "calui.idHint": "Google Calendar → Setări calendar → Integrare calendar → ID calendar.",
    "calui.test": "Creează un eveniment de test",
    "calui.open": { one: "{n} incident deschis", few: "{n} incidente deschise", other: "{n} de incidente deschise" },
    "calui.needId": "Pune ID-ul calendarului sau alege altă variantă.",
    "calui.onToast": "Gata, incidentele se scriu în Calendar.",
    "calui.offToast": "Calendarul e oprit.",
    "calui.testOk": "Am pus un eveniment de test în „{name}”, la {t}.",

    "hookui.title": "Webhook-uri: IFTTT, Make, Zapier, Home Assistant…",
    "hookui.desc": "Trimite fiecare alertă la un serviciu de automatizare. De acolo ajungi la telefoane, boxe inteligente, becuri, Slack și mii de aplicații.",
    "hookui.uses": "Cu ce îl poți lega: IFTTT (te sună pe telefon sau îți trimite SMS), Make și Zapier (scriu într-un tabel, trimit un e-mail sau un mesaj în mii de aplicații), n8n (automatizări pe serverul tău), Home Assistant (aprinde un bec roșu sau anunță pe boxa din casă), Slack, Google Chat și Discord (mesaj în canalul echipei), ntfy (notificare pe telefon, fără cont). Alegi serviciul, lipești adresa primită de la el și apeși „Trimite un test”.",
    "hookui.enabled": "Trimite alertele la webhook-uri",
    "hookui.preset": "Format",
    "hookui.url": "Adresă",
    "hookui.urlPh": "https://…",
    "hookui.saved": "Salvat ({mask}). Lasă gol ca să rămână.",
    "hookui.add": "+ Adaugă webhook",
    "hookui.remove": "Scoate",
    "hookui.hint": "Adresele de webhook conțin chei secrete, așa că stau ascunse în setările scriptului. Maximum 10.",
    "hookui.secret": "Cheie de semnare (opțional)",
    "hookui.secretPh": "minimum 16 caractere",
    "hookui.secretSaved": "Ai o cheie salvată. Lasă gol ca să rămână, scrie „-” ca s-o ștergi.",
    "hookui.secretHint": "Dacă o pui, fiecare cerere are antetul X-WM-Signature (HMAC-SHA256), ca destinatarul să verifice că vine de la tine.",
    "hookui.p.generic": "JSON — Make, Zapier, n8n, Home Assistant",
    "hookui.p.ifttt": "IFTTT (Webhooks)",
    "hookui.p.discord": "Discord",
    "hookui.p.slack": "Slack / Mattermost",
    "hookui.p.gchat": "Google Chat",
    "hookui.p.ntfy": "ntfy — notificare pe telefon",
    "hookui.onToast": "Webhook-urile au fost salvate.",
    "hookui.testOk": { one: "Testul a ajuns la {k} din {n} webhook.", few: "Testul a ajuns la {k} din {n} webhook-uri.", other: "Testul a ajuns la {k} din {n} de webhook-uri." },
    "hookui.none": "Încă nu ai niciun webhook.",

    "ch.customhook": "webhook custom",
    "err.cwMethod": "Alege POST, PUT sau GET.",
    "err.cwUrl": "Adresa webhook-ului custom trebuie să înceapă cu https://, să ducă la un server public și poate folosi câmpuri doar după domeniu.",
    "err.cwTooLong": "Șablonul e prea lung (maximum {n} caractere).",
    "err.cwField": "Câmp necunoscut: {name}. Folosește doar câmpurile din lista de sub șablon.",
    "err.cwJson": "Șablonul începe ca JSON, dar nu e JSON valid. Verifică virgulele, ghilimelele și acoladele.",
    "err.cwHeader": "Antetul suplimentar are nume sau valoare greșită (doar litere, cifre și cratimă; fără rânduri noi).",
    "err.cwNone": "Lipește mai întâi adresa webhook-ului.",
    "err.cwFailed": "Webhook-ul tău n-a acceptat testul ({detail}). Verifică adresa și metoda.",
    "cwui.title": "Webhook-uri custom",
    "cwui.desc": "Lipești orice adresă și Website Monitor o apelează la fiecare alertă: API-ul tău, Node-RED, un script PHP, orice vorbește HTTPS.",
    "cwui.enabled": "Folosește webhook custom",
    "cwui.url": "Adresa webhook-ului",
    "cwui.urlPh": "https://serverul-tau.ro/hook",
    "cwui.saved": "Salvată ({mask}). Las-o goală ca s-o păstrezi.",
    "cwui.method": "Metodă",
    "cwui.template": "Corpul cererii (opțional)",
    "cwui.templatePh": "Gol = JSON-ul standard cu toate alertele.",
    "cwui.templateHint": "Începe cu { sau [ → pleacă drept JSON, valorile sunt escapate automat. Orice altceva → text simplu. O cerere pe site.",
    "cwui.fields": "Câmpuri — atinge ca să le inserezi",
    "cwui.getHint": "GET n-are corp. Pune câmpurile în adresă, de ex. ?site={{site}}&status={{status}}.",
    "cwui.header": "Antet suplimentar (opțional)",
    "cwui.headerName": "Numele antetului, de ex. Authorization",
    "cwui.headerValue": "Valoarea antetului, de ex. Bearer …",
    "cwui.headerSaved": "Există o valoare salvată. Las-o goală ca s-o păstrezi, scrie „-” ca s-o ștergi.",
    "cwui.headerHint": "Pentru un token pe care îl cere serverul tău. Valoarea rămâne ascunsă în setările scriptului.",
    "cwui.signHint": "Semnat cu același secret ca webhook-urile de mai sus (X-WM-Signature), dacă ai pus unul.",
    "cwui.onToast": "Webhook-ul custom a fost salvat.",
    "cwui.testOk": "Testul a ajuns la webhook-ul tău ({method}).",
    "cwui.advanced": "Avansat",
    "err.cwMax": "Poți avea cel mult {n} webhook-uri custom.",
    "err.cwGone": "Webhook-ul ăsta nu mai există. Reîncarcă pagina.",
    "err.cwTooBig": "Webhook-ul e prea mare ca să fie salvat (Google ține maximum 9 KB pe setare). Scurtează corpul.",
    "err.hookTooBig": "Lista de webhook-uri e prea mare ca să fie salvată (Google ține maximum 9 KB pe setare). Scoate câteva sau folosește adrese mai scurte.",
    "cwui.add": "+ Adaugă încă un webhook",
    "cwui.label": "Nume (opțional)",
    "cwui.labelPh": "de ex. Node-RED, API-ul meu",
    "cwui.delete": "Șterge",
    "cwui.deleted": "Webhook șters.",
    "cwui.unnamed": "Webhook {n}",
    "cwui.empty": "Niciun webhook custom încă. Adaugă unul și lipește-i adresa.",
    "cwui.unsaved": "Nou, nesalvat încă",
    "cwui.count": "{k} din {n}",
    "cwui.clearHint": "Scrie „-” ca să ștergi adresa salvată.",
    "cwui.retype": "Adresa salvată e ascunsă. Lipește din nou adresa întreagă, apoi adaugă câmpurile.",
    "ch.discord": "Discord",
    "err.dcUrl": "Asta nu e un webhook de canal Discord. Ar trebui să arate așa: https://discord.com/api/webhooks/123…/abc…",
    "err.dcNone": "Lipește mai întâi adresa webhook-ului Discord.",
    "err.dcMentionId": "ID-ul rolului sau al persoanei are 17–20 de cifre. În Discord: Setări → Avansat → Mod dezvoltator, apoi clic dreapta → Copiază ID-ul.",
    "err.dcThread": "ID-ul firului are 17–20 de cifre.",
    "err.dcFailed": "Discord n-a acceptat testul ({detail}).",
    "dc.f.status": "Stare",
    "dc.f.http": "Cod HTTP",
    "dc.f.ms": "Răspuns",
    "dc.f.down": "A fost picat",
    "dc.f.advice": "Ce poți face",
    "dcui.title": "Discord",
    "dcui.desc": "Alerte colorate direct într-un canal Discord, cu ping când se strică ceva.",
    "dcui.enabled": "Trimite alertele pe Discord",
    "dcui.silent": "Revenirile vin fără sunet",
    "dcui.url": "Adresa webhook-ului de canal",
    "dcui.urlPh": "https://discord.com/api/webhooks/…",
    "dcui.howTo": "Discord → setările canalului → Integrări → Webhook-uri → Webhook nou → Copiază URL-ul.",
    "dcui.saved": "Salvată ({mask}). Las-o goală ca s-o păstrezi.",
    "dcui.mention": "Ping la probleme",
    "dcui.m.none": "Nimeni",
    "dcui.m.here": "@here",
    "dcui.m.everyone": "@everyone",
    "dcui.m.role": "Un rol",
    "dcui.m.user": "O persoană",
    "dcui.mentionId": "ID-ul rolului sau al persoanei",
    "dcui.mentionHint": "Doar problemele dau ping. Revenirile și testele, niciodată.",
    "dcui.thread": "ID fir (opțional)",
    "dcui.threadHint": "Necesar la canalele de tip forum; altfel lasă gol.",
    "dcui.dupHint": "Adresa asta e și în lista de webhook-uri. Pleacă o singură dată, de aici.",
    "dcui.onToast": "Discord salvat.",
    "dcui.testOk": "Testul a ajuns pe Discord.",
    "gcui.title": "Google Chat",
    "gcui.desc": "Alerte într-un spațiu Google Chat. Căderea și revenirea fiecărui site apar în același fir de discuție.",
    "gcui.enabled": "Trimite alertele pe Google Chat",
    "gcui.thread": "Fiecare site în firul lui de discuție",
    "gcui.url": "Adresa webhook-ului din spațiu",
    "gcui.urlPh": "https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "gcui.howTo": "Google Chat pe calculator → spațiul tău → săgeata de lângă nume → Aplicații și integrări → Adaugă webhook-uri → Salvează → Copiază linkul.",
    "gcui.workspace": "Merge doar pe conturile Google Workspace Business sau Enterprise. Pe un cont Gmail obișnuit, butonul „Adaugă webhook-uri” nu apare.",
    "gcui.saved": "Salvată ({mask}). Las-o goală ca s-o păstrezi.",
    "gcui.dupHint": "Adresa asta e și în lista de webhook-uri. Pleacă o singură dată, de aici.",
    "gcui.onToast": "Google Chat salvat.",
    "gcui.testOk": "Testul a ajuns în Google Chat.",
    "err.gcUrl": "Asta nu e un webhook Google Chat. Ar trebui să arate așa: https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "err.gcNone": "Lipește mai întâi adresa webhook-ului din Google Chat.",
    "err.gcFailed": "Google Chat n-a acceptat testul ({detail}).",
    "mon.legend": "Interval de verificare",
    "mon.m1": "1 minut",
    "mon.m5": "5 minute",
    "mon.m10": "10 minute",
    "mon.intervalHint": "Cu cât verifici mai des, cu atât afli mai repede, dar Google dă doar 90 de minute de rulare pe zi. Website Monitor împarte singur timpul ăsta ca să nu se oprească.",
    "mon.timeout": "Timeout de fetch în secunde",
    "mon.timeoutHint": "Cât așteaptă un răspuns de la site. Între 1 și 30. Un site care nu răspunde în timpul ăsta e socotit picat.",
    "mon.retries": "Număr de reîncercări de confirmare",
    "mon.retriesHint": "De câte ori mai verifică după primul eșec, înainte să trimită alerta. Între 0 și 5. Zero înseamnă alertă din primul eșec.",
    "mon.save": "Salvează setările",
    "mon.savedToast": "Setările de verificare au fost salvate.",
    "grp.nav": "Secțiunile setărilor",
    "grp.sites": "Site-uri",
    "grp.sitesD": "Ce urmărește Website Monitor.",
    "grp.when": "Verificare",
    "grp.whenD": "Când rulează verificările.",
    "grp.alerts": "Alerte",
    "grp.alertsD": "Unde afli de probleme. Pornește câte vrei.",
    "grp.history": "Istoric",
    "grp.historyD": "Fiecare incident, păstrat în calendar.",
    "grp.care": "Întreținere",
    "grp.careD": "Copie de siguranță, resetare și susținere.",
    "hero.ok": "Totul funcționează",
    "hero.bad": "Ceva are nevoie de tine",
    "hero.idle": "Verificarea automată e oprită",
    "hero.empty": "Nimic de urmărit încă",
    "hero.emptySub": "Adaugă primul site din Setări.",
    "grp.sitesT": "Ce urmărești",
    "grp.whenT": "Când verifică",
    "grp.alertsT": "Unde pleacă alertele",
    "grp.historyT": "Istoricul incidentelor",
    "grp.careT": "Întreținere",
    "hero.sub": "{a} din {b} site-uri online · {meta}",

    "trg.title": "Verificare automată",
    "trg.desc": "Pornește sau oprește verificarea și alege cât de des rulează, cât așteaptă un răspuns și de câte ori confirmă o cădere.",
    "trg.summary": "Interval: {n} min · Timeout: {s} s · Reverificări înainte de alertă: {r} · Folosit în ultimele 24 de ore: {u} din {b} min",
    "trg.quick": "Deschide setările rapide într-o pagină separată",
    "set.err.interval": "Alege un interval de verificare: {list} minute.",
    "set.err.timeout": "Timeout-ul trebuie să fie un număr întreg între {a} și {b} secunde.",
    "set.err.retries": "Numărul de reverificări trebuie să fie un număr întreg între {a} și {b}.",
    "trg.start": "Pornește verificarea automată",
    "trg.stop": "Oprește verificarea automată",
    "trg.onToast": "Verificarea automată e pornită.",
    "trg.offToast": "Verificarea automată e oprită. Nu mai primești alerte.",

    "bk.title": "Copie de siguranță",
    "bk.desc": "Salvează lista de site-uri ca text JSON sau pune-o înapoi.",
    "bk.copy": "Copiază lista",
    "bk.paste": "Pune o listă",
    "bk.apply": "Înlocuiește lista cu asta",
    "bk.copied": "Lista e copiată. O poți lipi oriunde ca rezervă.",
    "bk.shown": "Lista e în caseta de mai jos. Copiaz-o de acolo.",
    "bk.empty": "Caseta e goală. Lipește lista copiată anterior.",
    "bk.notArray": "trebuie să fie o listă între paranteze pătrate [ ... ].",
    "bk.applied": { one: "Am pus lista nouă: {n} site.", few: "Am pus lista nouă: {n} site-uri.", other: "Am pus lista nouă: {n} de site-uri." },
    "bk.invalid": "Textul nu e o listă validă: {msg}",

    "don.title": "Îți place Website Monitor?",
    "don.body": "E gratuit, fără reclame și îl face un singur om din Tulcea, în timpul liber. Dacă te-a scăpat de o noapte proastă, o cafea îl ține în viață.",
    "don.btn": "Donează cu PayPal",
    "don.note": "Deschide PayPal într-un tab nou. Card sau cont PayPal, orice sumă.",
    "don.made": "Făcut cu grijă în Tulcea, România",

    "fold.switch": "Strânge serviciile oprite",

    "fold.hint": "Un serviciu oprit arată doar numele și un buton care îl deschide. Cele pornite rămân la vedere.",

    "fold.open": "Deschide",

    "fold.close": "Strânge",

    "about.title": "Despre autor",

    "about.lead": "Călin Cătălin Alexandru (z3r001) e arhitect de sisteme și programator autodidact din Tulcea, cu peste 20 de ani în rețelistică, securitate IT și spectru radio.",

    "about.p1": "Scrie C, C++, Python, PHP și JavaScript pe Linux, Windows și macOS. Îl interesează mai mult mecanismul din spate decât butoanele din față: cum circulă datele, unde se poate rupe ceva și cum faci să nu se rupă.",

    "about.p2": "Website Monitor a pornit dintr-o nevoie proprie: să afle primul când îi pică site-urile, fără server și fără abonament. Fiecare versiune a fost încercată pe căderi adevărate, nu doar pe hârtie.",

    "about.motto": "„Tactica fără strategie este zgomotul de dinaintea înfrângerii.” — Sun Tzu",

    "about.more": "Citește mai mult",

    "about.less": "Arată mai puțin",

    "rst.title": "Resetare contoare",
    "rst.desc": "Golește contoarele de erori, statisticile pe zile și memoria incidentelor. Foaia de calcul rămâne neatinsă.",
    "rst.btn": "Resetează contoarele",
    "rst.confirm": "Sigur? Apasă iar în 4 secunde",
    "rst.done": "Contoarele au fost golite."
  }
};

// ===== i18n/ru.gs =====
// Website Monitor — Русский
// Автор: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)
(globalThis.WM_I18N = globalThis.WM_I18N || {}).ru = {
  meta: { name: "Русский", plural: "east_slavic", dec: "," },
  strings: {
    "app.title": "Website Monitor — Панель",
    "web.denied.title": "Доступ запрещён",
    "web.denied.body": "Доступ запрещён. Эта панель личная.",
    "menu.open": "Открыть панель",
    "menu.run": "Проверить все сайты сейчас",
    "menu.trigger": "Включить автоматическую проверку",

    "err.TIMEOUT.label": "Не отвечает вовремя",
    "err.TIMEOUT.plain": "Сервер не ответил вовремя. Посетители видят страницу, которая грузится бесконечно.",
    "err.TIMEOUT.advice": "Проверь, не перегружен ли сервер и не остановлен ли он. Если это хостинг, загляни на их страницу статуса.",
    "err.DNS_FAILED.label": "Домен не найден",
    "err.DNS_FAILED.plain": "Адрес сайта никуда не ведёт. Посетители видят «не удаётся открыть сайт».",
    "err.DNS_FAILED.advice": "Проверь, не истёк ли домен и верны ли DNS-записи у регистратора.",
    "err.CERT_INVALID.label": "Недействительный SSL-сертификат",
    "err.CERT_INVALID.plain": "Сайт работает, но сертификат безопасности просрочен или неверен. Браузеры показывают красное предупреждение, которое отпугивает посетителей.",
    "err.CERT_INVALID.advice": "Обнови сертификат (Let's Encrypt, Cloudflare или хостинг) и убедись, что он покрывает именно этот домен.",
    "err.CONNECTION_REFUSED.label": "Сервер отклоняет соединение",
    "err.CONNECTION_REFUSED.plain": "Сервер есть, но закрывает дверь перед всеми. Обычно веб-служба остановлена.",
    "err.CONNECTION_REFUSED.advice": "Перезапусти веб-сервер (Apache/Nginx) или проверь файрвол.",
    "err.HTTP_ERROR.label": "Сервер отвечает ошибкой",
    "err.HTTP_ERROR.plain": "Сервер отвечает, но кодом ошибки вместо страницы.",
    "err.HTTP_ERROR.advice": "Посмотри журналы сервера или приложения (PHP, база данных).",
    "err.CONTENT_MISMATCH.label": "Не та страница",
    "err.CONTENT_MISMATCH.plain": "Страница открывается, но содержимое не то: нет ожидаемого текста или появляется сообщение об ошибке.",
    "err.CONTENT_MISMATCH.advice": "Открой сайт в браузере. Чаще всего упала база данных или хостинг-аккаунт приостановлен.",
    "err.UNKNOWN.label": "Неизвестная ошибка",
    "err.UNKNOWN.plain": "Сайт не удалось проверить, и причина непонятна.",
    "err.UNKNOWN.advice": "Открой сайт сам и просмотри журналы.",

    "http.none": "нет ответа",
    "http.ok": "OK",
    "http.server": "ошибка сервера",
    "http.client": "ошибка запроса",
    "http.301": "перемещено навсегда",
    "http.302": "временное перенаправление",
    "http.400": "неверный запрос",
    "http.401": "нужен вход",
    "http.403": "доступ запрещён",
    "http.404": "страница не найдена",
    "http.408": "время запроса истекло",
    "http.429": "слишком много запросов, сервер ограничивает",
    "http.500": "внутренняя ошибка сервера",
    "http.502": "плохой шлюз, сервер за ним не отвечает",
    "http.503": "служба недоступна, перегружена или на обслуживании",
    "http.504": "истекло время ожидания шлюза",
    "http.520": "Cloudflare: неизвестная ошибка сервера",
    "http.521": "Cloudflare: сервер не работает",
    "http.522": "Cloudflare: время соединения истекло",
    "http.523": "Cloudflare: сервер недоступен",
    "http.524": "Cloudflare: сервер отвечал слишком долго",
    "http.525": "Cloudflare: сбой SSL-рукопожатия",
    "http.526": "Cloudflare: недействительный сертификат на сервере",

    "u.second": { one: "{n} секунда", few: "{n} секунды", many: "{n} секунд" },
    "u.minute": { one: "{n} минута", few: "{n} минуты", many: "{n} минут" },
    "u.hour": { one: "{n} час", few: "{n} часа", many: "{n} часов" },
    "u.day": { one: "{n} день", few: "{n} дня", many: "{n} дней" },
    "dur.and": "{a} и {b}",
    "dur.secDec": "{n} секунды",

    "status.up": "Работает",
    "status.down": "Не работает",
    "status.ssl": "Работает, но с недействительным сертификатом",
    "status.content": "Открывается, но показывает не то",
    "head.up": "{name} снова работает",
    "head.down": "{name} не работает",
    "head.ssl": "{name}: проблема с SSL-сертификатом",
    "head.content": "{name}: страница показывает не то содержимое",
    "reason.upAfter": "Сайт не работал {d}. Посетители снова могут им пользоваться.",
    "reason.up": "Посетители снова могут им пользоваться.",
    "reason.http": "Сервер отвечает ошибкой {code}. Посетители не видят сайт.",
    "since.down": "Не работает с",
    "since.issue": "Проблема с",
    "alert.sinceFor": "{since} {t}, то есть уже {d}",
    "alert.recoveredAt": "Снова работает с {t}",
    "alert.between": "Между {a} и {b}.",
    "alert.nowResponse": "Сейчас отвечает: {code}, за {ms}",
    "alert.batch": "измерено пакетом",
    "alert.whatToDo": "Что можно сделать: {advice}",
    "alert.code": "код {code}",
    "alert.nDown": { one: "{n} сайт не работает", few: "{n} сайта не работают", many: "{n} сайтов не работают" },
    "alert.nUp": { one: "{n} снова работает", few: "{n} снова работают", many: "{n} снова работают" },
    "common.serverTime": "Время сервера: {t}",

    "tg.test.title": "Telegram подключён",
    "tg.test.body": "Теперь здесь будут приходить уведомления, когда сайт падает и когда возвращается.",

    "mail.label.down": "НЕ РАБОТАЕТ",
    "mail.label.ssl": "SSL-СЕРТИФИКАТ",
    "mail.label.content": "НЕ ТО СОДЕРЖИМОЕ",
    "mail.label.up": "СНОВА РАБОТАЕТ",
    "mail.label.info": "ИНФО",
    "mail.lead.bad": { one: "Внимание: одному из твоих сайтов нужна помощь. Вот что происходит.", few: "Внимание: {n} твоим сайтам нужна помощь. Вот что происходит.", many: "Внимание: {n} твоим сайтам нужна помощь. Вот что происходит." },
    "mail.lead.good": { one: "Хорошая новость: всё снова в норме.", few: "Хорошая новость: все {n} сайта снова в норме.", many: "Хорошая новость: все {n} сайтов снова в норме." },
    "mail.lead.mixed": "Новости разные: с проблемами ещё {n}, вернулись {m}. Самые серьёзные — сверху.",
    "mail.s.downFor": "Не работает уже",
    "mail.s.wasDown": "Не работал",
    "mail.s.response": "Ответ",
    "mail.s.uptime": "Доступность 7 дней",
    "mail.strip.title": "Последние 30 дней",
    "mail.strip.ago": "30 дней назад",
    "mail.strip.today": "Сегодня",
    "mail.strip.noData": "нет данных",
    "mail.details": "ТЕХНИЧЕСКИЕ ПОДРОБНОСТИ",
    "mail.r.address": "Адрес",
    "mail.r.status": "Состояние",
    "mail.r.http": "Код HTTP",
    "mail.r.response": "Время ответа",
    "mail.r.downExact": "Точная длительность сбоя",
    "mail.r.unreported": "Сбой не сообщён вовремя",
    "mail.r.type": "Тип проблемы",
    "mail.r.internal": "Внутренний код",
    "mail.r.message": "Техническое сообщение",
    "mail.r.failures": "Ошибок подряд",
    "mail.r.advice": "Что можно сделать",
    "mail.r.uptime7": "Доступность за 7 дней",
    "mail.r.interval": "Проверяется каждые",
    "mail.r.ssl": "Проверка SSL-сертификата",
    "mail.v.uptime7": "{pct}% ({ok} из {total} проверок успешны)",
    "mail.v.on": "включена",
    "mail.v.off": "выключена",
    "mail.footer": "Отправлено Website Monitor · время сервера {t}",
    "mail.subj.upAfter": "{name} снова работает спустя {d}",
    "mail.att.none": "Пока нет истории для вложения.",
    "mail.att.off": "Вложения с историей выключены в настройках.",
    "mail.att.full": "полная история проверок (строк: {n}{zip})",
    "mail.att.zip": ", сжата в ZIP, потому что большая",
    "mail.att.daily": "ежедневная сводка доступности (сайто-дней: {n})",
    "mail.att.note": "Во вложении: {list}. Оба файла сразу открываются в Excel или Google Таблицах.",
    "mail.att.and": " и ",
    "mail.sheet.open": "Открыть в Google Таблицах",
    "mail.sheet.note": "Каждая проверка, вживую, в твоей Google Таблице",
    "mail.att.failed": "(В этот раз не удалось вложить историю.)",
    "mail.test.subject": "Website Monitor: тест прошёл",
    "mail.test.title": "Письма-уведомления работают",
    "mail.test.body": "Ниже видно, как выглядит каждый тип уведомления. Это только примеры: с твоими сайтами всё в порядке.",
    "mail.test.pre": "Тест прошёл. Вот как выглядят твои уведомления.",
    "mail.test.lead": "Привет! Это просто тест, ничего не сломалось. Он нужен, чтобы ты знал, как будет выглядеть настоящее уведомление.",

    "csv.h.time": "Дата и время",
    "csv.h.site": "Сайт",
    "csv.h.status": "Состояние",
    "csv.h.http": "Код HTTP",
    "csv.h.ms": "Время ответа (мс)",
    "csv.h.type": "Тип проблемы",
    "csv.h.details": "Подробности",
    "csv.h.retry": "Этап подтверждения",
    "csv.h.alert": "Уведомление отправлено",
    "csv.d.site": "Сайт",
    "csv.d.day": "День",
    "csv.d.checks": "Проверки",
    "csv.d.ok": "Успешные",
    "csv.d.pct": "Доступность %",
    "csv.up": "РАБОТАЕТ",
    "csv.down": "НЕ РАБОТАЕТ",
    "csv.yes": "ДА",
    "csv.no": "НЕТ",
    "csv.retry": "Повторная проверка {n}",

    "cal.desc": "Сбои, автоматически найденные Website Monitor.",
    "cal.pending": "(создастся при первом сбое)",
    "cal.t.down": "НЕ РАБОТАЕТ · {name}",
    "cal.t.up": "РЕШЕНО · {name} · {d}",
    "cal.t.test": "ТЕСТ · Website Monitor",
    "cal.l.site": "Сайт: {v}",
    "cal.l.url": "URL: {v}",
    "cal.l.start": "Начало сбоя: {v}",
    "cal.l.back": "Снова работает: {v}",
    "cal.l.total": "Общая длительность: {v}",
    "cal.l.firstOk": "Первый хороший ответ: {code} за {ms}",
    "cal.l.what": "Что происходит: {v}",
    "cal.l.http": "Код HTTP: {v}",
    "cal.l.advice": "Что можно сделать: {v}",
    "cal.l.detail": "Подробность: {v}",
    "cal.l.failures": "Ошибок подряд: {v}",
    "cal.l.lastCheck": "Последняя проверка: {v}",
    "cal.test.l1": "Тестовое событие, созданное из панели Website Monitor.",
    "cal.test.l2": "Если ты его видишь, настоящие сбои будут попадать именно в этот календарь. Его можно спокойно удалить.",

    "hook.test.title": "Вебхук подключён",
    "hook.test.body": "Теперь Website Monitor будет отправлять уведомления и сюда.",

    "err.access": "Доступ запрещён. Пользоваться панелью может только владелец скрипта.",
    "err.targetsArray": "Список сайтов должен быть списком.",
    "err.targetInvalid": "Неверные настройки для «{name}». Проверь название и публичный адрес (http/https).",
    "err.targetDuplicate": "Сайт с названием «{name}» уже есть. Используй уникальные названия.",
    "err.targetNotFound": "Сайта «{name}» нет в списке.",
    "err.tgBoth": "Нужны и токен бота, и Chat ID.",
    "err.tgToken": "Токен бота выглядит неверно (должен быть вида 123456789:ABCdef...).",
    "err.tgChat": "Chat ID должен быть числом, напр. 123456789 или -100...",
    "err.tgNotConfigured": "Сначала сохрани токен бота и Chat ID.",
    "err.tgRejected": "Telegram отклонил сообщение. Проверь, отправил ли ты боту /start и верен ли ID.",
    "err.mailInvalid": "«{addr}» не похоже на действительный адрес e-mail.",
    "err.mailMax": "Не более {n} получателей. Google ограничивает, сколько писем скрипт может отправить в день.",
    "err.mailNone": "Укажи хотя бы один адрес e-mail.",
    "err.mailSaveFirst": "Сначала сохрани хотя бы один адрес e-mail.",
    "err.mailFailed": "Письмо не ушло. Проверь адрес или дневную квоту Google (см. Executions в редакторе).",
    "err.calCustomMissing": "ID своего календаря отсутствует или в неверном формате.",
    "err.calNotFound": "Календаря «{id}» не существует или у тебя нет доступа.",
    "err.calIdInvalid": "Неверный ID календаря. Его можно найти в Google Календаре → Настройки календаря → Интеграция календаря.",
    "err.calNotEnabled": "Сначала включи и сохрани журнал в календаре.",
    "err.busy": "Сейчас уже идёт другая проверка. Попробуй снова через несколько секунд.",
    "err.hookUrl": "Адрес вебхука должен начинаться с https:// и вести на публичный сервер.",
    "err.hookNtfy": "Для ntfy укажи полный адрес темы, напр. https://ntfy.sh/my-alerts.",
    "err.hookMax": "Не более {n} вебхуков.",
    "err.hookNone": "Сначала добавь хотя бы один адрес вебхука.",
    "err.hookSecret": "Секрет подписи должен быть не короче 16 символов или пустым.",
    "err.hookFailed": "Ни один вебхук не принял тест ({detail}). Проверь адрес.",

    "ui.loading": "Загрузка...",
    "ui.updatedAt": "Обновлено в {t}",
    "ui.navAria": "Основные разделы",
    "ui.tab.dashboard": "Панель",
    "ui.tab.settings": "Настройки",
    "ui.auto.title": "Панель обновляется сама каждую минуту",
    "ui.auto.off": "Авто: выкл.",
    "ui.auto.on": "Авто: каждую минуту",
    "ui.auto.toast": "Теперь панель обновляется сама каждую минуту.",
    "ui.theme.aria": "Переключить тёмную или светлую тему",
    "ui.theme.dark": "Тема: тёмная",
    "ui.theme.light": "Тема: светлая",
    "ui.lang.aria": "Язык",
    "ui.lang.toast": "Язык изменён.",
    "ui.refresh": "Обновить",
    "ui.runNow": "Проверить сейчас",
    "ui.busy.loading": "Загружаю...",
    "ui.busy.checking": "Проверяю...",
    "ui.busy.saving": "Сохраняю...",
    "ui.busy.sending": "Отправляю...",
    "ui.busy.creating": "Создаю...",
    "ui.busy.applying": "Применяю...",
    "ui.busy.resetting": "Сбрасываю...",
    "ui.busy.verifying": "Проверяю доступ...",
    "ui.toast.allChecked": "Все сайты проверены.",
    "ui.toast.loadFail": "Не удалось загрузить данные: {msg}",
    "ui.common.save": "Сохранить",
    "ui.common.sendTest": "Отправить тест",
    "ui.common.off": "Выключено",
    "ui.common.active": "Активно",
    "ui.common.error": "Ошибка",

    "kpi.uptime.label": "Доступность · 7 дней",
    "kpi.uptime.meta0": "Все активные сайты",
    "kpi.uptime.checks": { one: "{n} проверка за последние 7 дней", few: "{n} проверки за последние 7 дней", many: "{n} проверок за последние 7 дней" },
    "kpi.uptime.none": "Появится после первых проверок",
    "kpi.online.label": "Работающие сайты",
    "kpi.online.problems": { one: "{n} сайт с проблемами", few: "{n} сайта с проблемами", many: "{n} сайтов с проблемами" },
    "kpi.online.allPaused": "все работают · на паузе: {n}",
    "kpi.online.all": "все работают",
    "kpi.lat.label": "Среднее время ответа",
    "kpi.lat.meta0": "Сколько посетитель ждёт первый байт",
    "kpi.lat.range": "самый быстрый {a} мс · самый медленный {b} мс",
    "kpi.lat.none": "Нажми «Проверить сейчас», чтобы измерить",
    "kpi.eng.label": "Автоматическая проверка",
    "kpi.eng.on": "Включена",
    "kpi.eng.off": "Выключена",
    "kpi.eng.channels": "Уведомления через {list}",
    "kpi.eng.none": "Уведомления не настроены: ты не узнаешь, когда сайт упадёт!",
    "ch.telegram": "Telegram",
    "ch.email": "e-mail",
    "ch.webhook": "вебхуки",
    "ch.calendar": "Календарь",

    "chart.title": "Время ответа, проверка за проверкой",
    "chart.desc": "Наведи мышь или коснись графика. Красная точка = не работает, жёлтая = медленно (более 1,5 секунды).",
    "chart.filterAria": "Фильтровать график по сайту",
    "chart.aria": "График времени ответа",
    "chart.all": "Все сайты",
    "chart.empty": "Нажми «Проверить сейчас», чтобы увидеть первые точки.",
    "chart.summary": "Что показывает график, точка за точкой: {list}.",
    "chart.up": "работает",
    "chart.down": "не работает",
    "chart.code": "код {code} · {ms} мс",

    "sites.title": "Твои сайты",
    "sites.desc": "Как чувствует себя каждый сайт сейчас и как он работал последние 7 дней.",
    "sites.add": "+ Добавить сайт",
    "sites.empty": "Пока нет сайтов. Нажми «+ Добавить сайт», чтобы добавить первый.",
    "badge.paused": "На паузе",
    "badge.down": "Не работает",
    "badge.ssl": "Проблема SSL",
    "badge.content": "Не то содержимое",
    "badge.up": "Работает",
    "badge.unchecked": "Не проверен",
    "m.code": "Код",
    "m.response": "Ответ",
    "m.days7": "7 дней",
    "m.every": "Каждые",
    "m.everyVal": "{n} мин",
    "card.reason": "{label} · с {t}",
    "tag.sslOn": "SSL проверяется",
    "tag.sslOff": "SSL игнорируется",
    "tag.redirOn": "Следует перенаправлениям",
    "tag.redirOff": "Без перенаправлений",
    "tag.content": "Проверяет содержимое",
    "tag.calendar": "Сбой в календаре",
    "tag.failsRow": { one: "{n} ошибка подряд", few: "{n} ошибки подряд", many: "{n} ошибок подряд" },
    "tag.failOf": "Ошибка {n} из {m} до уведомления",
    "card.last": "Последняя проверка: {t}",
    "card.never": "Ещё не проверен",
    "card.check": "Проверить",
    "card.edit": "Изменить",
    "card.checkedToast": "«{name}» проверен.",

    "log.title": "Последние проверки",
    "log.desc": "Последние 30 строк из таблицы, новые сверху.",
    "log.h.when": "Когда",
    "log.h.site": "Сайт",
    "log.h.status": "Состояние",
    "log.h.code": "Код",
    "log.h.resp": "Ответ",
    "log.h.what": "Что случилось",
    "log.h.alert": "Уведомление",
    "log.empty": "Пока нет строк. Журнал пишется, только если скрипт привязан к Google Таблице.",
    "log.ok": "Всё хорошо",
    "log.sent": "Отправлено",

    "cfg.sites.title": "Сайты",
    "cfg.sites.desc": "Поставь на паузу, измени или удали любой сайт.",
    "cfg.sites.new": "+ Новый сайт",
    "cfg.sites.empty": "Список пуст. Добавь сайт с помощью формы ниже.",
    "cfg.sub": "{url} · каждые {n} мин · SSL {ssl}",
    "cfg.ssl.on": "проверяется",
    "cfg.ssl.off": "игнорируется",
    "cfg.pause": "Пауза",
    "cfg.resume": "Возобновить",
    "cfg.delete": "Удалить",
    "cfg.confirmDelete": "Точно? Нажми ещё раз",

    "ed.addTitle": "Добавить сайт",
    "ed.editTitle": "Изменение: {name}",
    "ed.desc": "Сохраняется в скрипте сразу, как только нажмёшь кнопку внизу.",
    "ed.cancel": "Отмена",
    "ed.name": "Короткое название *",
    "ed.namePh": "напр. my_site",
    "ed.nameHint": "Только латинские буквы, цифры, _ или -. Так сайт будет называться в уведомлениях.",
    "ed.url": "Адрес сайта *",
    "ed.urlHint": "С http:// или https:// в начале.",
    "ed.codes": "Коды ответа, означающие «работает»",
    "ed.codesHint": "Через запятую. Обычно только 200.",
    "ed.interval": "Проверять каждые (минут)",
    "ed.intervalHint": "По умолчанию 10. Не чаще, чем автоматическая проверка выше. Максимум 1440 (сутки).",
    "ed.expect": "Текст, который должен быть на странице (необязательно)",
    "ed.expectPh": "Напр. название сайта в подвале",
    "ed.expectHint": "Если страница открывается, но этого текста нет, сайт считается неработающим.",
    "ed.forbid": "Текст, означающий сломанную страницу (необязательно)",
    "ed.forbidHint": "Через запятую. Ловит страницы с упавшей базой данных или приостановленным аккаунтом, которые иначе выглядели бы нормально.",
    "ed.enabled": "Проверять этот сайт",
    "ed.ssl": "Проверять и SSL-сертификат (рекомендуется)",
    "ed.redir": "Следовать перенаправлениям (301 / 302)",
    "ed.add": "Добавить сайт",
    "ed.save": "Сохранить изменения",
    "ed.invalid": "Укажи название и адрес, начинающийся с http:// или https://",
    "ed.savedToast": "«{name}» сохранён.",
    "ed.addedToast": "«{name}» добавлен. Нажми «Проверить сейчас», чтобы протестировать.",
    "ed.resumedToast": "«{name}» снова проверяется.",
    "ed.pausedToast": "«{name}» на паузе.",
    "ed.deletedToast": "«{name}» удалён.",

    "tg.title": "Уведомления в Telegram",
    "tg.desc": "Токен спрятан в настройках скрипта. Его нет в коде, и он никогда не попадает в браузер.",
    "tg.badge.off": "Не настроен",
    "tg.token": "Токен бота (от @BotFather)",
    "tg.show": "Показать",
    "tg.hide": "Скрыть",
    "tg.showAria": "Показать или скрыть токен",
    "tg.tokenHint": "Вставь полный токен, полученный от @BotFather.",
    "tg.tokenSaved": "Токен сохранён ({mask}). Оставь пустым, чтобы не менять.",
    "tg.chat": "Chat ID (твой или группы)",
    "tg.chatPh": "напр. 123456789 или -1001234567890",
    "tg.chatHint": "Перед первым тестом отправь боту /start, иначе Telegram отклонит сообщение.",
    "tg.noChat": "Не хватает Chat ID.",
    "tg.savedToast": "Telegram сохранён. Нажми «Отправить тест», чтобы проверить.",
    "tg.testOk": "Тестовое сообщение дошло в Telegram.",

    "mailui.title": "Уведомления по почте",
    "mailui.desc": "Сверху — коротко, что случилось, ниже — технические подробности. Полная история приходит ссылкой на твою таблицу или вложением.",
    "mailui.legendAria": "Что означают цвета в письме",
    "mailui.leg.down": "Не работает",
    "mailui.leg.ssl": "SSL-сертификат",
    "mailui.leg.content": "Не то содержимое",
    "mailui.leg.up": "Снова работает",
    "mailui.enabled": "Отправлять уведомления и по почте",
    "mailui.hist": "История в письме",
    "mailui.hist.link": "Ссылка на мою Google Таблицу (как в оригинальном скрипте)",
    "mailui.hist.attach": "Вложенные CSV-файлы",
    "mailui.hist.both": "Оба варианта",
    "mailui.hist.noSheet": "Этот скрипт не внутри Google Таблицы, поэтому ты получишь файлы вложением.",
    "mailui.to": "Кому",
    "mailui.toPh": "ty@primer.ru",
    "mailui.toHint": "Несколько адресов через запятую, не более 10. Пусто = адрес твоего аккаунта Google.",
    "mailui.noAddr": "Нет адреса",
    "mailui.onToast": "Уведомления по почте включены.",
    "mailui.offToast": "Уведомления по почте выключены.",
    "mailui.saveFirst": "Сначала сохрани изменения, потом отправь тест.",
    "mailui.testOk": "Тест отправлен на {to}.",
    "mailui.testLinked": "Тест отправлен на {to}, со ссылкой на твою Google Таблицу.",
    "mailui.testOkAtt": { one: "Тест отправлен на {to}, с {n} вложенным файлом.", few: "Тест отправлен на {to}, с {n} вложенными файлами.", many: "Тест отправлен на {to}, с {n} вложенными файлами." },

    "calui.title": "Сбои в Google Календаре",
    "calui.desc": "Каждый подтверждённый сбой становится красным блоком, который растёт, пока сайт не работает, и зеленеет, когда он возвращается.",
    "calui.enabled": "Записывать сбои в Google Календарь",
    "calui.which": "Какой календарь",
    "calui.optDedicated": "Отдельный календарь «Website Monitor — Incidents» (рекомендуется)",
    "calui.optDefault": "Мой основной календарь",
    "calui.optCustom": "Другой календарь (по ID)",
    "calui.hint": "Отдельный календарь создаётся автоматически; его можно скрыть или дать ему свой цвет.",
    "calui.writesTo": "Записывает в: {name}",
    "calui.id": "ID календаря",
    "calui.idHint": "Google Календарь → Настройки календаря → Интеграция календаря → Идентификатор календаря.",
    "calui.test": "Создать тестовое событие",
    "calui.open": { one: "{n} открытый сбой", few: "{n} открытых сбоя", many: "{n} открытых сбоев" },
    "calui.needId": "Укажи ID календаря или выбери другой вариант.",
    "calui.onToast": "Готово, сбои теперь попадают в календарь.",
    "calui.offToast": "Календарь выключен.",
    "calui.testOk": "Тестовое событие добавлено в «{name}» в {t}.",

    "hookui.title": "Вебхуки: IFTTT, Make, Zapier, Home Assistant…",
    "hookui.desc": "Отправляет каждое уведомление в сервис автоматизации. Оттуда можно достучаться до телефонов, умных колонок, света, Slack и тысяч приложений.",
    "hookui.uses": "С чем это можно связать: IFTTT (звонит на телефон или присылает SMS), Make и Zapier (добавляют строку в таблицу, отправляют письмо или сообщение в тысячи приложений), n8n (автоматизации на твоём сервере), Home Assistant (включает красный свет или объявляет через умную колонку), Slack, Google Chat и Discord (сообщение в канале команды), ntfy (уведомление на телефон, без аккаунта). Выбери сервис, вставь адрес, который он даст, и нажми «Отправить тест».",
    "hookui.enabled": "Отправлять уведомления на вебхуки",
    "hookui.preset": "Формат",
    "hookui.url": "Адрес",
    "hookui.urlPh": "https://…",
    "hookui.saved": "Сохранено ({mask}). Оставь пустым, чтобы не менять.",
    "hookui.add": "+ Добавить вебхук",
    "hookui.remove": "Убрать",
    "hookui.hint": "Адреса вебхуков содержат секретные ключи, поэтому они спрятаны в настройках скрипта. Не более 10.",
    "hookui.secret": "Секрет подписи (необязательно)",
    "hookui.secretPh": "не менее 16 символов",
    "hookui.secretSaved": "Секрет сохранён. Оставь пустым, чтобы не менять, впиши «-», чтобы удалить.",
    "hookui.secretHint": "Если он задан, каждый запрос несёт заголовок X-WM-Signature (HMAC-SHA256), чтобы получатель мог проверить, что он от тебя.",
    "hookui.p.generic": "JSON — Make, Zapier, n8n, Home Assistant",
    "hookui.p.ifttt": "IFTTT (Webhooks)",
    "hookui.p.discord": "Discord",
    "hookui.p.slack": "Slack / Mattermost",
    "hookui.p.gchat": "Google Chat",
    "hookui.p.ntfy": "ntfy — push на телефон",
    "hookui.onToast": "Вебхуки сохранены.",
    "hookui.testOk": { one: "Тест дошёл до {k} из {n} вебхука.", few: "Тест дошёл до {k} из {n} вебхуков.", many: "Тест дошёл до {k} из {n} вебхуков." },
    "hookui.none": "Пока нет вебхуков.",

    "ch.customhook": "свой вебхук",
    "err.cwMethod": "Выбери POST, PUT или GET.",
    "err.cwUrl": "Адрес своего вебхука должен начинаться с https://, вести на публичный сервер и может содержать поля только после домена.",
    "err.cwTooLong": "Шаблон слишком длинный (максимум {n} символов).",
    "err.cwField": "Неизвестное поле: {name}. Используй только поля из списка под шаблоном.",
    "err.cwJson": "Шаблон начинается как JSON, но это невалидный JSON. Проверь запятые, кавычки и скобки.",
    "err.cwHeader": "У дополнительного заголовка неверное имя или значение (только буквы, цифры и дефисы; без переносов строки).",
    "err.cwNone": "Сначала вставь адрес вебхука.",
    "err.cwFailed": "Твой вебхук не принял тест ({detail}). Проверь адрес и метод.",
    "cwui.title": "Свои вебхуки",
    "cwui.desc": "Вставь любой адрес, и Website Monitor будет вызывать его при каждом оповещении: твой API, Node-RED, PHP-скрипт, всё, что говорит по HTTPS.",
    "cwui.enabled": "Использовать свой вебхук",
    "cwui.url": "Адрес вебхука",
    "cwui.urlPh": "https://tvoj-server.example/hook",
    "cwui.saved": "Сохранён ({mask}). Оставь пустым, чтобы сохранить.",
    "cwui.method": "Метод",
    "cwui.template": "Тело запроса (необязательно)",
    "cwui.templatePh": "Пусто = стандартный JSON со всеми оповещениями.",
    "cwui.templateHint": "Начинается с { или [ → отправляется как JSON, значения экранируются автоматически. Иначе → простой текст. Один запрос на сайт.",
    "cwui.fields": "Поля — нажми, чтобы вставить",
    "cwui.getHint": "У GET нет тела. Помести поля в адрес, напр. ?site={{site}}&status={{status}}.",
    "cwui.header": "Дополнительный заголовок (необязательно)",
    "cwui.headerName": "Имя заголовка, напр. Authorization",
    "cwui.headerValue": "Значение заголовка, напр. Bearer …",
    "cwui.headerSaved": "Значение сохранено. Оставь пустым, чтобы сохранить, введи «-», чтобы удалить.",
    "cwui.headerHint": "Для токена, который ждёт твой сервер. Значение остаётся скрытым в настройках скрипта.",
    "cwui.signHint": "Подписано тем же секретом, что и вебхуки выше (X-WM-Signature), если ты его задал.",
    "cwui.onToast": "Свой вебхук сохранён.",
    "cwui.testOk": "Тест дошёл до твоего вебхука ({method}).",
    "cwui.advanced": "Дополнительно",
    "err.cwMax": "Можно иметь не больше {n} своих вебхуков.",
    "err.cwGone": "Этого вебхука уже нет. Обнови страницу.",
    "err.cwTooBig": "Вебхук слишком большой для сохранения (Google хранит не больше 9 КБ на настройку). Сократи тело.",
    "err.hookTooBig": "Список вебхуков слишком большой для сохранения (Google хранит не больше 9 КБ на настройку). Убери несколько или используй адреса короче.",
    "cwui.add": "+ Добавить ещё один вебхук",
    "cwui.label": "Название (необязательно)",
    "cwui.labelPh": "напр. Node-RED, мой API",
    "cwui.delete": "Удалить",
    "cwui.deleted": "Вебхук удалён.",
    "cwui.unnamed": "Вебхук {n}",
    "cwui.empty": "Своих вебхуков пока нет. Добавь один и вставь его адрес.",
    "cwui.unsaved": "Новый, ещё не сохранён",
    "cwui.count": "{k} из {n}",
    "cwui.clearHint": "Введи «-», чтобы удалить сохранённый адрес.",
    "cwui.retype": "Сохранённый адрес скрыт. Вставь полный адрес заново, а потом добавь поля.",
    "ch.discord": "Discord",
    "err.dcUrl": "Это не вебхук канала Discord. Он должен выглядеть так: https://discord.com/api/webhooks/123…/abc…",
    "err.dcNone": "Сначала вставь адрес вебхука Discord.",
    "err.dcMentionId": "ID роли или пользователя состоит из 17–20 цифр. В Discord: Настройки → Расширенные → Режим разработчика, затем правый клик → Копировать ID.",
    "err.dcThread": "ID ветки состоит из 17–20 цифр.",
    "err.dcFailed": "Discord не принял тест ({detail}).",
    "dc.f.status": "Статус",
    "dc.f.http": "Код HTTP",
    "dc.f.ms": "Ответ",
    "dc.f.down": "Был недоступен",
    "dc.f.advice": "Что делать",
    "dcui.title": "Discord",
    "dcui.desc": "Цветные оповещения прямо в канал Discord, с пингом, когда что-то ломается.",
    "dcui.enabled": "Отправлять оповещения в Discord",
    "dcui.silent": "Восстановления приходят без звука",
    "dcui.url": "Адрес вебхука канала",
    "dcui.urlPh": "https://discord.com/api/webhooks/…",
    "dcui.howTo": "Discord → настройки канала → Интеграция → Вебхуки → Новый вебхук → Копировать URL.",
    "dcui.saved": "Сохранён ({mask}). Оставь пустым, чтобы сохранить.",
    "dcui.mention": "Пинг при проблемах",
    "dcui.m.none": "Никого",
    "dcui.m.here": "@here",
    "dcui.m.everyone": "@everyone",
    "dcui.m.role": "Роль",
    "dcui.m.user": "Человека",
    "dcui.mentionId": "ID роли или пользователя",
    "dcui.mentionHint": "Пингуют только проблемы. Восстановления и тесты — никогда.",
    "dcui.thread": "ID ветки (необязательно)",
    "dcui.threadHint": "Нужно для каналов-форумов; иначе оставь пустым.",
    "dcui.dupHint": "Этот адрес есть и в списке вебхуков. Отправляется только один раз, отсюда.",
    "dcui.onToast": "Discord сохранён.",
    "dcui.testOk": "Тест дошёл до Discord.",
    "gcui.title": "Google Chat",
    "gcui.desc": "Оповещения в пространстве Google Chat. Падение и восстановление каждого сайта попадают в одну ветку.",
    "gcui.enabled": "Отправлять оповещения в Google Chat",
    "gcui.thread": "Каждый сайт в своей ветке",
    "gcui.url": "Адрес веб-хука пространства",
    "gcui.urlPh": "https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "gcui.howTo": "Google Chat на компьютере → твоё пространство → стрелка рядом с названием → Приложения и интеграции → Добавить веб-хуки → Сохранить → Копировать ссылку.",
    "gcui.workspace": "Работает только в аккаунтах Google Workspace Business или Enterprise. В обычном аккаунте Gmail кнопки «Добавить веб-хуки» нет.",
    "gcui.saved": "Сохранён ({mask}). Оставь пустым, чтобы сохранить.",
    "gcui.dupHint": "Этот адрес есть и в списке веб-хуков. Уходит один раз, отсюда.",
    "gcui.onToast": "Google Chat сохранён.",
    "gcui.testOk": "Тест дошёл до Google Chat.",
    "err.gcUrl": "Это не веб-хук Google Chat. Он должен выглядеть так: https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "err.gcNone": "Сначала вставь адрес веб-хука из Google Chat.",
    "err.gcFailed": "Google Chat не принял тест ({detail}).",
    "mon.legend": "Интервал проверки",
    "mon.m1": "1 минута",
    "mon.m5": "5 минут",
    "mon.m10": "10 минут",
    "mon.intervalHint": "Чем чаще проверяешь, тем быстрее узнаёшь, но Google даёт только 90 минут работы в день. Website Monitor сам распределяет это время, чтобы никогда не останавливаться.",
    "mon.timeout": "Тайм-аут в секундах",
    "mon.timeoutHint": "Сколько ждать ответа сайта. От 1 до 30. Сайт, не ответивший вовремя, считается упавшим.",
    "mon.retries": "Повторные проверки",
    "mon.retriesHint": "Сколько ещё проверок после первой ошибки, прежде чем уйдёт оповещение. От 0 до 5. Ноль = оповещение сразу при первой ошибке.",
    "mon.save": "Сохранить настройки",
    "mon.savedToast": "Настройки проверки сохранены.",
    "grp.nav": "Разделы настроек",
    "grp.sites": "Сайты",
    "grp.sitesD": "Что отслеживает Website Monitor.",
    "grp.when": "Проверка",
    "grp.whenD": "Когда запускаются проверки.",
    "grp.alerts": "Оповещения",
    "grp.alertsD": "Где ты узнаёшь о проблемах. Включай сколько хочешь.",
    "grp.history": "История",
    "grp.historyD": "Каждый инцидент, сохранённый в твоём календаре.",
    "grp.care": "Обслуживание",
    "grp.careD": "Резервная копия, сброс и поддержка.",
    "hero.ok": "Всё работает",
    "hero.bad": "Что-то требует твоего внимания",
    "hero.idle": "Автоматическая проверка выключена",
    "hero.empty": "Пока нечего отслеживать",
    "hero.emptySub": "Добавь первый сайт в Настройках.",
    "grp.sitesT": "Что ты отслеживаешь",
    "grp.whenT": "Когда проверяет",
    "grp.alertsT": "Куда уходят оповещения",
    "grp.historyT": "История инцидентов",
    "grp.careT": "Обслуживание",
    "hero.sub": "{a} из {b} сайтов онлайн · {meta}",

    "trg.title": "Автоматическая проверка",
    "trg.desc": "Включи или выключи проверку и выбери, как часто она работает, сколько ждёт ответа и сколько раз подтверждает падение.",
    "trg.summary": "Интервал: {n} мин · Тайм-аут: {s} с · Повторные проверки перед оповещением: {r} · Использовано за последние 24 ч: {u} из {b} мин",
    "trg.quick": "Открыть быстрые настройки на отдельной странице",
    "set.err.interval": "Выбери интервал проверки: {list} минут.",
    "set.err.timeout": "Тайм-аут должен быть целым числом от {a} до {b} секунд.",
    "set.err.retries": "Число повторных проверок должно быть целым числом от {a} до {b}.",
    "trg.start": "Включить автоматическую проверку",
    "trg.stop": "Выключить автоматическую проверку",
    "trg.onToast": "Автоматическая проверка включена.",
    "trg.offToast": "Автоматическая проверка выключена. Уведомлений больше не будет.",

    "bk.title": "Резервная копия",
    "bk.desc": "Сохрани список сайтов как текст JSON или верни его обратно.",
    "bk.copy": "Копировать список",
    "bk.paste": "Вставить список",
    "bk.apply": "Заменить список этим",
    "bk.copied": "Список скопирован. Сохрани его в надёжном месте как резервную копию.",
    "bk.shown": "Список в поле ниже. Скопируй его оттуда.",
    "bk.empty": "Поле пустое. Вставь список, скопированный раньше.",
    "bk.notArray": "это должен быть список в квадратных скобках [ ... ].",
    "bk.applied": { one: "Новый список применён: {n} сайт.", few: "Новый список применён: {n} сайта.", many: "Новый список применён: {n} сайтов." },
    "bk.invalid": "Этот текст не является списком: {msg}",

    "don.title": "Нравится Website Monitor?",
    "don.body": "Он бесплатный, без рекламы, и его делает один человек из Тулчи в свободное время. Если он уберёг тебя от плохой ночи, чашка кофе поддержит его.",
    "don.btn": "Поддержать через PayPal",
    "don.note": "Откроет PayPal в новой вкладке. Карта или аккаунт PayPal, любая сумма.",
    "don.made": "Сделано с заботой в Тулче, Румыния",

    "fold.switch": "Сворачивать выключенные сервисы",

    "fold.hint": "У выключенного сервиса видно только название и кнопку, которая его открывает. Включённые остаются на виду.",

    "fold.open": "Открыть",

    "fold.close": "Свернуть",

    "about.title": "Об авторе",

    "about.lead": "Călin Cătălin Alexandru (z3r001) — системный архитектор и программист-самоучка из Тулчи (Румыния), более 20 лет в сетях, ИТ-безопасности и радиоспектре.",

    "about.p1": "Пишет на C, C++, Python, PHP и JavaScript под Linux, Windows и macOS. Его больше интересует механизм позади, чем кнопки впереди: как движутся данные, где что-то может сломаться и как этого не допустить.",

    "about.p2": "Website Monitor вырос из его собственной нужды: первым узнавать, когда падают его сайты, без сервера и без подписки. Каждая версия проверена на настоящих падениях, а не только на бумаге.",

    "about.motto": "«Тактика без стратегии — это шум перед поражением». — Сунь-цзы",

    "about.more": "Читать дальше",

    "about.less": "Свернуть текст",

    "rst.title": "Сбросить счётчики",
    "rst.desc": "Очищает счётчики ошибок, ежедневную статистику и память сбоев. Таблица остаётся нетронутой.",
    "rst.btn": "Сбросить счётчики",
    "rst.confirm": "Точно? Нажми ещё раз в течение 4 секунд",
    "rst.done": "Счётчики очищены."
  }
};

// ===== i18n/uk.gs =====
// Website Monitor — Українська
// Автор: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)
(globalThis.WM_I18N = globalThis.WM_I18N || {}).uk = {
  meta: { name: "Українська", plural: "east_slavic", dec: "," },
  strings: {
    "app.title": "Website Monitor — Панель",
    "web.denied.title": "Доступ заборонено",
    "web.denied.body": "Доступ заборонено. Ця панель приватна.",
    "menu.open": "Відкрити панель",
    "menu.run": "Перевірити всі сайти зараз",
    "menu.trigger": "Увімкнути автоматичну перевірку",

    "err.TIMEOUT.label": "Не відповідає вчасно",
    "err.TIMEOUT.plain": "Сервер не відповів вчасно. Відвідувачі бачать сторінку, яка вантажиться без кінця.",
    "err.TIMEOUT.advice": "Перевір, чи сервер не перевантажений або не зупинений. Якщо це хостинг, глянь на їхню сторінку статусу.",
    "err.DNS_FAILED.label": "Домен не знайдено",
    "err.DNS_FAILED.plain": "Адреса сайту нікуди не веде. Відвідувачі бачать «не вдається відкрити сайт».",
    "err.DNS_FAILED.advice": "Перевір, чи не закінчився термін домену і чи правильні DNS-записи в реєстратора.",
    "err.CERT_INVALID.label": "Недійсний SSL-сертифікат",
    "err.CERT_INVALID.plain": "Сайт працює, але сертифікат безпеки прострочений або неправильний. Браузери показують червоне попередження, яке відлякує відвідувачів.",
    "err.CERT_INVALID.advice": "Онови сертифікат (Let's Encrypt, Cloudflare або хостинг) і переконайся, що він покриває саме цей домен.",
    "err.CONNECTION_REFUSED.label": "Сервер відхиляє з'єднання",
    "err.CONNECTION_REFUSED.plain": "Сервер є, але зачиняє двері перед усіма. Зазвичай вебслужба зупинена.",
    "err.CONNECTION_REFUSED.advice": "Перезапусти вебсервер (Apache/Nginx) або перевір брандмауер.",
    "err.HTTP_ERROR.label": "Сервер відповідає помилкою",
    "err.HTTP_ERROR.plain": "Сервер відповідає, але кодом помилки замість сторінки.",
    "err.HTTP_ERROR.advice": "Подивись журнали сервера або застосунку (PHP, база даних).",
    "err.CONTENT_MISMATCH.label": "Не та сторінка",
    "err.CONTENT_MISMATCH.plain": "Сторінка відкривається, але вміст не той: немає очікуваного тексту або з'являється повідомлення про помилку.",
    "err.CONTENT_MISMATCH.advice": "Відкрий сайт у браузері. Найчастіше впала база даних або хостинг-акаунт призупинено.",
    "err.UNKNOWN.label": "Невідома помилка",
    "err.UNKNOWN.plain": "Сайт не вдалося перевірити, і причина незрозуміла.",
    "err.UNKNOWN.advice": "Відкрий сайт сам і переглянь журнали.",

    "http.none": "немає відповіді",
    "http.ok": "OK",
    "http.server": "помилка сервера",
    "http.client": "помилка запиту",
    "http.301": "переміщено назавжди",
    "http.302": "тимчасове перенаправлення",
    "http.400": "неправильний запит",
    "http.401": "потрібен вхід",
    "http.403": "доступ заборонено",
    "http.404": "сторінку не знайдено",
    "http.408": "час запиту вичерпано",
    "http.429": "забагато запитів, сервер обмежує",
    "http.500": "внутрішня помилка сервера",
    "http.502": "поганий шлюз, сервер за ним не відповідає",
    "http.503": "служба недоступна, перевантажена або на обслуговуванні",
    "http.504": "час очікування шлюзу вичерпано",
    "http.520": "Cloudflare: невідома помилка сервера",
    "http.521": "Cloudflare: сервер не працює",
    "http.522": "Cloudflare: час з'єднання вичерпано",
    "http.523": "Cloudflare: сервер недосяжний",
    "http.524": "Cloudflare: сервер відповідав надто довго",
    "http.525": "Cloudflare: збій SSL-рукостискання",
    "http.526": "Cloudflare: недійсний сертифікат на сервері",

    "u.second": { one: "{n} секунда", few: "{n} секунди", many: "{n} секунд" },
    "u.minute": { one: "{n} хвилина", few: "{n} хвилини", many: "{n} хвилин" },
    "u.hour": { one: "{n} година", few: "{n} години", many: "{n} годин" },
    "u.day": { one: "{n} день", few: "{n} дні", many: "{n} днів" },
    "dur.and": "{a} і {b}",
    "dur.secDec": "{n} секунди",

    "status.up": "Працює",
    "status.down": "Не працює",
    "status.ssl": "Працює, але з недійсним сертифікатом",
    "status.content": "Відкривається, але показує не той вміст",
    "head.up": "{name} знову працює",
    "head.down": "{name} не працює",
    "head.ssl": "{name}: проблема з SSL-сертифікатом",
    "head.content": "{name}: сторінка показує не той вміст",
    "reason.upAfter": "Сайт не працював {d}. Відвідувачі знову можуть ним користуватися.",
    "reason.up": "Відвідувачі знову можуть ним користуватися.",
    "reason.http": "Сервер відповідає помилкою {code}. Відвідувачі не бачать сайт.",
    "since.down": "Не працює з",
    "since.issue": "Проблема з",
    "alert.sinceFor": "{since} {t}, тобто вже {d}",
    "alert.recoveredAt": "Знову працює з {t}",
    "alert.between": "Між {a} і {b}.",
    "alert.nowResponse": "Зараз відповідає: {code}, за {ms}",
    "alert.batch": "виміряно пакетом",
    "alert.whatToDo": "Що можна зробити: {advice}",
    "alert.code": "код {code}",
    "alert.nDown": { one: "{n} сайт не працює", few: "{n} сайти не працюють", many: "{n} сайтів не працюють" },
    "alert.nUp": { one: "{n} знову працює", few: "{n} знову працюють", many: "{n} знову працюють" },
    "common.serverTime": "Час сервера: {t}",

    "tg.test.title": "Telegram підключено",
    "tg.test.body": "Відтепер ти отримуватимеш тут сповіщення, коли сайт падає і коли повертається.",

    "mail.label.down": "НЕ ПРАЦЮЄ",
    "mail.label.ssl": "SSL-СЕРТИФІКАТ",
    "mail.label.content": "НЕ ТОЙ ВМІСТ",
    "mail.label.up": "ЗНОВУ ПРАЦЮЄ",
    "mail.label.info": "ІНФО",
    "mail.lead.bad": { one: "Увага: одному з твоїх сайтів потрібна допомога. Ось що відбувається.", few: "Увага: {n} твоїм сайтам потрібна допомога. Ось що відбувається.", many: "Увага: {n} твоїм сайтам потрібна допомога. Ось що відбувається." },
    "mail.lead.good": { one: "Гарна новина: усе знову в нормі.", few: "Гарна новина: усі {n} сайти знову в нормі.", many: "Гарна новина: усі {n} сайтів знову в нормі." },
    "mail.lead.mixed": "Новини різні: з проблемами ще {n}, повернулися {m}. Найгірші — зверху.",
    "mail.s.downFor": "Не працює вже",
    "mail.s.wasDown": "Не працював",
    "mail.s.response": "Відповідь",
    "mail.s.uptime": "Доступність 7 днів",
    "mail.strip.title": "Останні 30 днів",
    "mail.strip.ago": "30 днів тому",
    "mail.strip.today": "Сьогодні",
    "mail.strip.noData": "немає даних",
    "mail.details": "ТЕХНІЧНІ ПОДРОБИЦІ",
    "mail.r.address": "Адреса",
    "mail.r.status": "Стан",
    "mail.r.http": "Код HTTP",
    "mail.r.response": "Час відповіді",
    "mail.r.downExact": "Точна тривалість збою",
    "mail.r.unreported": "Збій не повідомлено вчасно",
    "mail.r.type": "Тип проблеми",
    "mail.r.internal": "Внутрішній код",
    "mail.r.message": "Технічне повідомлення",
    "mail.r.failures": "Помилок поспіль",
    "mail.r.advice": "Що можна зробити",
    "mail.r.uptime7": "Доступність за 7 днів",
    "mail.r.interval": "Перевіряється кожні",
    "mail.r.ssl": "Перевірка SSL-сертифіката",
    "mail.v.uptime7": "{pct}% ({ok} з {total} перевірок успішні)",
    "mail.v.on": "увімкнена",
    "mail.v.off": "вимкнена",
    "mail.footer": "Надіслано Website Monitor · час сервера {t}",
    "mail.subj.upAfter": "{name} знову працює через {d}",
    "mail.att.none": "Поки немає історії для вкладення.",
    "mail.att.off": "Вкладення з історією вимкнені в налаштуваннях.",
    "mail.att.full": "повна історія перевірок (рядків: {n}{zip})",
    "mail.att.zip": ", стиснуто в ZIP, бо файл великий",
    "mail.att.daily": "щоденне зведення доступності (сайто-днів: {n})",
    "mail.att.note": "У вкладенні: {list}. Обидва файли відкриваються одразу в Excel або Google Таблицях.",
    "mail.att.and": " і ",
    "mail.sheet.open": "Відкрити в Google Таблицях",
    "mail.sheet.note": "Кожна перевірка, наживо, у твоїй Google Таблиці",
    "mail.att.failed": "(Цього разу не вдалося вкласти історію.)",
    "mail.test.subject": "Website Monitor: тест вдався",
    "mail.test.title": "Листи-сповіщення працюють",
    "mail.test.body": "Нижче видно, як виглядає кожен тип сповіщення. Це лише приклади: з твоїми сайтами все гаразд.",
    "mail.test.pre": "Тест вдався. Ось як виглядають твої сповіщення.",
    "mail.test.lead": "Привіт! Це лише тест, нічого не зламалося. Він тут, щоб ти знав, як виглядатиме справжнє сповіщення.",

    "csv.h.time": "Дата й час",
    "csv.h.site": "Сайт",
    "csv.h.status": "Стан",
    "csv.h.http": "Код HTTP",
    "csv.h.ms": "Час відповіді (мс)",
    "csv.h.type": "Тип проблеми",
    "csv.h.details": "Подробиці",
    "csv.h.retry": "Етап підтвердження",
    "csv.h.alert": "Сповіщення надіслано",
    "csv.d.site": "Сайт",
    "csv.d.day": "День",
    "csv.d.checks": "Перевірки",
    "csv.d.ok": "Успішні",
    "csv.d.pct": "Доступність %",
    "csv.up": "ПРАЦЮЄ",
    "csv.down": "НЕ ПРАЦЮЄ",
    "csv.yes": "ТАК",
    "csv.no": "НІ",
    "csv.retry": "Повторна перевірка {n}",

    "cal.desc": "Збої, автоматично виявлені Website Monitor.",
    "cal.pending": "(створиться під час першого збою)",
    "cal.t.down": "НЕ ПРАЦЮЄ · {name}",
    "cal.t.up": "ВИРІШЕНО · {name} · {d}",
    "cal.t.test": "ТЕСТ · Website Monitor",
    "cal.l.site": "Сайт: {v}",
    "cal.l.url": "URL: {v}",
    "cal.l.start": "Початок збою: {v}",
    "cal.l.back": "Знову працює: {v}",
    "cal.l.total": "Загальна тривалість: {v}",
    "cal.l.firstOk": "Перша добра відповідь: {code} за {ms}",
    "cal.l.what": "Що відбувається: {v}",
    "cal.l.http": "Код HTTP: {v}",
    "cal.l.advice": "Що можна зробити: {v}",
    "cal.l.detail": "Подробиця: {v}",
    "cal.l.failures": "Помилок поспіль: {v}",
    "cal.l.lastCheck": "Остання перевірка: {v}",
    "cal.test.l1": "Тестова подія, створена з панелі Website Monitor.",
    "cal.test.l2": "Якщо ти її бачиш, справжні збої потраплятимуть саме в цей календар. Її можна сміливо видалити.",

    "hook.test.title": "Webhook підключено",
    "hook.test.body": "Відтепер Website Monitor надсилатиме сповіщення і сюди.",

    "err.access": "Доступ заборонено. Цією панеллю може користуватися лише власник скрипта.",
    "err.targetsArray": "Список сайтів має бути списком.",
    "err.targetInvalid": "Неправильні налаштування для «{name}». Перевір назву й публічну адресу (http/https).",
    "err.targetDuplicate": "Сайт із назвою «{name}» уже є. Використовуй унікальні назви.",
    "err.targetNotFound": "Сайту «{name}» немає в списку.",
    "err.tgBoth": "Потрібні і токен бота, і Chat ID.",
    "err.tgToken": "Токен бота виглядає неправильно (має бути вигляду 123456789:ABCdef...).",
    "err.tgChat": "Chat ID має бути числом, напр. 123456789 або -100...",
    "err.tgNotConfigured": "Спершу збережи токен бота й Chat ID.",
    "err.tgRejected": "Telegram відхилив повідомлення. Перевір, чи ти надіслав боту /start і чи правильний ID.",
    "err.mailInvalid": "«{addr}» не схоже на дійсну адресу e-mail.",
    "err.mailMax": "Щонайбільше {n} одержувачів. Google обмежує, скільки листів скрипт може надіслати за день.",
    "err.mailNone": "Вкажи принаймні одну адресу e-mail.",
    "err.mailSaveFirst": "Спершу збережи принаймні одну адресу e-mail.",
    "err.mailFailed": "Лист не надіслано. Перевір адресу або денну квоту Google (див. Executions у редакторі).",
    "err.calCustomMissing": "ID власного календаря відсутній або має неправильний формат.",
    "err.calNotFound": "Календар «{id}» не існує або ти не маєш доступу.",
    "err.calIdInvalid": "Неправильний ID календаря. Його можна знайти в Google Календарі → Налаштування календаря → Інтегрувати календар.",
    "err.calNotEnabled": "Спершу увімкни й збережи журнал у календарі.",
    "err.busy": "Зараз уже триває інша перевірка. Спробуй ще раз за кілька секунд.",
    "err.hookUrl": "Адреса вебхука має починатися з https:// і вести на публічний сервер.",
    "err.hookNtfy": "Для ntfy вкажи повну адресу теми, напр. https://ntfy.sh/my-alerts.",
    "err.hookMax": "Щонайбільше {n} вебхуків.",
    "err.hookNone": "Спершу додай принаймні одну адресу вебхука.",
    "err.hookSecret": "Секрет підпису має містити щонайменше 16 символів або бути порожнім.",
    "err.hookFailed": "Жоден вебхук не прийняв тест ({detail}). Перевір адресу.",

    "ui.loading": "Завантаження...",
    "ui.updatedAt": "Оновлено о {t}",
    "ui.navAria": "Основні розділи",
    "ui.tab.dashboard": "Панель",
    "ui.tab.settings": "Налаштування",
    "ui.auto.title": "Панель оновлюється сама щохвилини",
    "ui.auto.off": "Авто: вимк.",
    "ui.auto.on": "Авто: щохвилини",
    "ui.auto.toast": "Тепер панель оновлюється сама щохвилини.",
    "ui.theme.aria": "Перемкнути темну або світлу тему",
    "ui.theme.dark": "Тема: темна",
    "ui.theme.light": "Тема: світла",
    "ui.lang.aria": "Мова",
    "ui.lang.toast": "Мову змінено.",
    "ui.refresh": "Оновити",
    "ui.runNow": "Перевірити зараз",
    "ui.busy.loading": "Завантажую...",
    "ui.busy.checking": "Перевіряю...",
    "ui.busy.saving": "Зберігаю...",
    "ui.busy.sending": "Надсилаю...",
    "ui.busy.creating": "Створюю...",
    "ui.busy.applying": "Застосовую...",
    "ui.busy.resetting": "Скидаю...",
    "ui.busy.verifying": "Перевіряю доступ...",
    "ui.toast.allChecked": "Усі сайти перевірено.",
    "ui.toast.loadFail": "Не вдалося завантажити дані: {msg}",
    "ui.common.save": "Зберегти",
    "ui.common.sendTest": "Надіслати тест",
    "ui.common.off": "Вимкнено",
    "ui.common.active": "Активно",
    "ui.common.error": "Помилка",

    "kpi.uptime.label": "Доступність · 7 днів",
    "kpi.uptime.meta0": "Усі активні сайти",
    "kpi.uptime.checks": { one: "{n} перевірка за останні 7 днів", few: "{n} перевірки за останні 7 днів", many: "{n} перевірок за останні 7 днів" },
    "kpi.uptime.none": "З'явиться після перших перевірок",
    "kpi.online.label": "Сайти, що працюють",
    "kpi.online.problems": { one: "{n} сайт має проблеми", few: "{n} сайти мають проблеми", many: "{n} сайтів мають проблеми" },
    "kpi.online.allPaused": "усі працюють · на паузі: {n}",
    "kpi.online.all": "усі працюють",
    "kpi.lat.label": "Середній час відповіді",
    "kpi.lat.meta0": "Скільки відвідувач чекає на перший байт",
    "kpi.lat.range": "найшвидший {a} мс · найповільніший {b} мс",
    "kpi.lat.none": "Натисни «Перевірити зараз», щоб виміряти",
    "kpi.eng.label": "Автоматична перевірка",
    "kpi.eng.on": "Увімкнена",
    "kpi.eng.off": "Вимкнена",
    "kpi.eng.channels": "Сповіщення через {list}",
    "kpi.eng.none": "Сповіщення не налаштовані: ти не дізнаєшся, коли сайт впаде!",
    "ch.telegram": "Telegram",
    "ch.email": "e-mail",
    "ch.webhook": "вебхуки",
    "ch.calendar": "Календар",

    "chart.title": "Час відповіді, перевірка за перевіркою",
    "chart.desc": "Наведи мишку або торкнись графіка. Червона точка = не працює, жовта = повільно (понад 1,5 секунди).",
    "chart.filterAria": "Фільтрувати графік за сайтом",
    "chart.aria": "Графік часу відповіді",
    "chart.all": "Усі сайти",
    "chart.empty": "Натисни «Перевірити зараз», щоб побачити перші точки.",
    "chart.summary": "Що показує графік, точка за точкою: {list}.",
    "chart.up": "працює",
    "chart.down": "не працює",
    "chart.code": "код {code} · {ms} мс",

    "sites.title": "Твої сайти",
    "sites.desc": "Як почувається кожен сайт зараз і як він працював останні 7 днів.",
    "sites.add": "+ Додати сайт",
    "sites.empty": "Поки немає сайтів. Натисни «+ Додати сайт», щоб додати перший.",
    "badge.paused": "На паузі",
    "badge.down": "Не працює",
    "badge.ssl": "Проблема SSL",
    "badge.content": "Не той вміст",
    "badge.up": "Працює",
    "badge.unchecked": "Не перевірено",
    "m.code": "Код",
    "m.response": "Відповідь",
    "m.days7": "7 днів",
    "m.every": "Кожні",
    "m.everyVal": "{n} хв",
    "card.reason": "{label} · з {t}",
    "tag.sslOn": "SSL перевіряється",
    "tag.sslOff": "SSL ігнорується",
    "tag.redirOn": "Іде за перенаправленнями",
    "tag.redirOff": "Без перенаправлень",
    "tag.content": "Перевіряє вміст",
    "tag.calendar": "Збій у календарі",
    "tag.failsRow": { one: "{n} помилка поспіль", few: "{n} помилки поспіль", many: "{n} помилок поспіль" },
    "tag.failOf": "Помилка {n} з {m} до сповіщення",
    "card.last": "Остання перевірка: {t}",
    "card.never": "Ще не перевірено",
    "card.check": "Перевірити",
    "card.edit": "Змінити",
    "card.checkedToast": "«{name}» перевірено.",

    "log.title": "Останні перевірки",
    "log.desc": "Останні 30 рядків із таблиці, найновіші зверху.",
    "log.h.when": "Коли",
    "log.h.site": "Сайт",
    "log.h.status": "Стан",
    "log.h.code": "Код",
    "log.h.resp": "Відповідь",
    "log.h.what": "Що сталося",
    "log.h.alert": "Сповіщення",
    "log.empty": "Поки немає рядків. Журнал пишеться лише тоді, коли скрипт прив'язаний до Google Таблиці.",
    "log.ok": "Усе гаразд",
    "log.sent": "Надіслано",

    "cfg.sites.title": "Сайти",
    "cfg.sites.desc": "Признач паузу, зміни або видали будь-який сайт.",
    "cfg.sites.new": "+ Новий сайт",
    "cfg.sites.empty": "Список порожній. Додай сайт за допомогою форми нижче.",
    "cfg.sub": "{url} · кожні {n} хв · SSL {ssl}",
    "cfg.ssl.on": "перевіряється",
    "cfg.ssl.off": "ігнорується",
    "cfg.pause": "Пауза",
    "cfg.resume": "Відновити",
    "cfg.delete": "Видалити",
    "cfg.confirmDelete": "Точно? Натисни ще раз",

    "ed.addTitle": "Додати сайт",
    "ed.editTitle": "Зміна: {name}",
    "ed.desc": "Зберігається в скрипті одразу, щойно натиснеш кнопку внизу.",
    "ed.cancel": "Скасувати",
    "ed.name": "Коротка назва *",
    "ed.namePh": "напр. my_site",
    "ed.nameHint": "Лише латинські літери, цифри, _ або -. Так сайт називатиметься в сповіщеннях.",
    "ed.url": "Адреса сайту *",
    "ed.urlHint": "З http:// або https:// на початку.",
    "ed.codes": "Коди відповіді, що означають «працює»",
    "ed.codesHint": "Через кому. Зазвичай лише 200.",
    "ed.interval": "Перевіряти кожні (хвилин)",
    "ed.intervalHint": "Типово 10. Не частіше за автоматичну перевірку вище. Максимум 1440 (доба).",
    "ed.expect": "Текст, який має бути на сторінці (необов'язково)",
    "ed.expectPh": "Напр. назва сайту у футері",
    "ed.expectHint": "Якщо сторінка відкривається, але цього тексту немає, сайт вважається непрацюючим.",
    "ed.forbid": "Текст, що означає зламану сторінку (необов'язково)",
    "ed.forbidHint": "Через кому. Ловить сторінки з мертвою базою даних або призупиненим акаунтом, які інакше виглядали б нормально.",
    "ed.enabled": "Перевіряти цей сайт",
    "ed.ssl": "Перевіряти й SSL-сертифікат (рекомендовано)",
    "ed.redir": "Іти за перенаправленнями (301 / 302)",
    "ed.add": "Додати сайт",
    "ed.save": "Зберегти зміни",
    "ed.invalid": "Вкажи назву й адресу, що починається з http:// або https://",
    "ed.savedToast": "«{name}» збережено.",
    "ed.addedToast": "«{name}» додано. Натисни «Перевірити зараз», щоб протестувати.",
    "ed.resumedToast": "«{name}» знову перевіряється.",
    "ed.pausedToast": "«{name}» на паузі.",
    "ed.deletedToast": "«{name}» видалено.",

    "tg.title": "Сповіщення в Telegram",
    "tg.desc": "Токен прихований у налаштуваннях скрипта. Його немає в коді, і він ніколи не потрапляє в браузер.",
    "tg.badge.off": "Не налаштовано",
    "tg.token": "Токен бота (від @BotFather)",
    "tg.show": "Показати",
    "tg.hide": "Сховати",
    "tg.showAria": "Показати або сховати токен",
    "tg.tokenHint": "Встав повний токен, отриманий від @BotFather.",
    "tg.tokenSaved": "Токен збережено ({mask}). Залиш порожнім, щоб не змінювати.",
    "tg.chat": "Chat ID (твій або групи)",
    "tg.chatPh": "напр. 123456789 або -1001234567890",
    "tg.chatHint": "Перед першим тестом надішли боту /start, інакше Telegram відхилить повідомлення.",
    "tg.noChat": "Бракує Chat ID.",
    "tg.savedToast": "Telegram збережено. Натисни «Надіслати тест», щоб перевірити.",
    "tg.testOk": "Тестове повідомлення дійшло в Telegram.",

    "mailui.title": "Сповіщення поштою",
    "mailui.desc": "Угорі — коротко, що сталося, нижче — технічні подробиці. Повна історія приходить посиланням на твою таблицю або вкладенням.",
    "mailui.legendAria": "Що означають кольори в листі",
    "mailui.leg.down": "Не працює",
    "mailui.leg.ssl": "SSL-сертифікат",
    "mailui.leg.content": "Не той вміст",
    "mailui.leg.up": "Знову працює",
    "mailui.enabled": "Надсилати сповіщення й поштою",
    "mailui.hist": "Історія в листі",
    "mailui.hist.link": "Посилання на мою Google Таблицю (як в оригінальному скрипті)",
    "mailui.hist.attach": "Вкладені CSV-файли",
    "mailui.hist.both": "Обидва варіанти",
    "mailui.hist.noSheet": "Цей скрипт не всередині Google Таблиці, тому ти отримаєш файли вкладенням.",
    "mailui.to": "Кому",
    "mailui.toPh": "ty@pryklad.ua",
    "mailui.toHint": "Кілька адрес через кому, щонайбільше 10. Порожньо = адреса твого акаунта Google.",
    "mailui.noAddr": "Немає адреси",
    "mailui.onToast": "Сповіщення поштою увімкнено.",
    "mailui.offToast": "Сповіщення поштою вимкнено.",
    "mailui.saveFirst": "Спершу збережи зміни, потім надішли тест.",
    "mailui.testOk": "Тест надіслано на {to}.",
    "mailui.testLinked": "Тест надіслано на {to}, з посиланням на твою Google Таблицю.",
    "mailui.testOkAtt": { one: "Тест надіслано на {to}, із {n} вкладеним файлом.", few: "Тест надіслано на {to}, із {n} вкладеними файлами.", many: "Тест надіслано на {to}, із {n} вкладеними файлами." },

    "calui.title": "Збої в Google Календарі",
    "calui.desc": "Кожен підтверджений збій стає червоним блоком, що росте, поки сайт не працює, і зеленіє, коли він повертається.",
    "calui.enabled": "Записувати збої в Google Календар",
    "calui.which": "Який календар",
    "calui.optDedicated": "Окремий календар «Website Monitor — Incidents» (рекомендовано)",
    "calui.optDefault": "Мій основний календар",
    "calui.optCustom": "Інший календар (за ID)",
    "calui.hint": "Окремий календар створюється автоматично; його можна сховати або дати йому свій колір.",
    "calui.writesTo": "Записує в: {name}",
    "calui.id": "ID календаря",
    "calui.idHint": "Google Календар → Налаштування календаря → Інтегрувати календар → Ідентифікатор календаря.",
    "calui.test": "Створити тестову подію",
    "calui.open": { one: "{n} відкритий збій", few: "{n} відкриті збої", many: "{n} відкритих збоїв" },
    "calui.needId": "Вкажи ID календаря або вибери інший варіант.",
    "calui.onToast": "Готово, збої тепер потрапляють у календар.",
    "calui.offToast": "Календар вимкнено.",
    "calui.testOk": "Тестову подію додано в «{name}» о {t}.",

    "hookui.title": "Вебхуки: IFTTT, Make, Zapier, Home Assistant…",
    "hookui.desc": "Надсилає кожне сповіщення в сервіс автоматизації. Звідти можна дістатися телефонів, розумних колонок, світла, Slack і тисяч застосунків.",
    "hookui.uses": "З чим це можна з’єднати: IFTTT (дзвонить на телефон або надсилає SMS), Make і Zapier (додають рядок у таблицю, надсилають лист або повідомлення в тисячі застосунків), n8n (автоматизації на твоєму сервері), Home Assistant (вмикає червоне світло або оголошує через розумну колонку), Slack, Google Chat і Discord (повідомлення в каналі команди), ntfy (сповіщення на телефон, без акаунта). Обери сервіс, встав адресу, яку він дасть, і натисни «Надіслати тест».",
    "hookui.enabled": "Надсилати сповіщення на вебхуки",
    "hookui.preset": "Формат",
    "hookui.url": "Адреса",
    "hookui.urlPh": "https://…",
    "hookui.saved": "Збережено ({mask}). Залиш порожнім, щоб не змінювати.",
    "hookui.add": "+ Додати вебхук",
    "hookui.remove": "Прибрати",
    "hookui.hint": "Адреси вебхуків містять секретні ключі, тому вони приховані в налаштуваннях скрипта. Щонайбільше 10.",
    "hookui.secret": "Секрет підпису (необов'язково)",
    "hookui.secretPh": "щонайменше 16 символів",
    "hookui.secretSaved": "Секрет збережено. Залиш порожнім, щоб не змінювати, впиши «-», щоб видалити.",
    "hookui.secretHint": "Якщо його задано, кожен запит має заголовок X-WM-Signature (HMAC-SHA256), щоб одержувач міг перевірити, що він від тебе.",
    "hookui.p.generic": "JSON — Make, Zapier, n8n, Home Assistant",
    "hookui.p.ifttt": "IFTTT (Webhooks)",
    "hookui.p.discord": "Discord",
    "hookui.p.slack": "Slack / Mattermost",
    "hookui.p.gchat": "Google Chat",
    "hookui.p.ntfy": "ntfy — push на телефон",
    "hookui.onToast": "Вебхуки збережено.",
    "hookui.testOk": { one: "Тест дійшов до {k} з {n} вебхука.", few: "Тест дійшов до {k} з {n} вебхуків.", many: "Тест дійшов до {k} з {n} вебхуків." },
    "hookui.none": "Поки немає вебхуків.",

    "ch.customhook": "власний вебхук",
    "err.cwMethod": "Обери POST, PUT або GET.",
    "err.cwUrl": "Адреса власного вебхука має починатися з https://, вести на публічний сервер і може містити поля лише після домену.",
    "err.cwTooLong": "Шаблон задовгий (максимум {n} символів).",
    "err.cwField": "Невідоме поле: {name}. Використовуй лише поля зі списку під шаблоном.",
    "err.cwJson": "Шаблон починається як JSON, але це невалідний JSON. Перевір коми, лапки й дужки.",
    "err.cwHeader": "Додатковий заголовок має неправильну назву або значення (лише літери, цифри й дефіси; без переносів рядка).",
    "err.cwNone": "Спочатку встав адресу вебхука.",
    "err.cwFailed": "Твій вебхук не прийняв тест ({detail}). Перевір адресу й метод.",
    "cwui.title": "Власні вебхуки",
    "cwui.desc": "Встав будь-яку адресу, і Website Monitor викликатиме її при кожному сповіщенні: твій API, Node-RED, PHP-скрипт, усе, що працює через HTTPS.",
    "cwui.enabled": "Використовувати власний вебхук",
    "cwui.url": "Адреса вебхука",
    "cwui.urlPh": "https://tvij-server.example/hook",
    "cwui.saved": "Збережено ({mask}). Залиш порожнім, щоб зберегти.",
    "cwui.method": "Метод",
    "cwui.template": "Тіло запиту (необов'язково)",
    "cwui.templatePh": "Порожньо = стандартний JSON з усіма сповіщеннями.",
    "cwui.templateHint": "Починається з { або [ → надсилається як JSON, значення екрануються автоматично. Інакше → простий текст. Один запит на сайт.",
    "cwui.fields": "Поля — торкнись, щоб вставити",
    "cwui.getHint": "GET не має тіла. Додай поля в адресу, напр. ?site={{site}}&status={{status}}.",
    "cwui.header": "Додатковий заголовок (необов'язково)",
    "cwui.headerName": "Назва заголовка, напр. Authorization",
    "cwui.headerValue": "Значення заголовка, напр. Bearer …",
    "cwui.headerSaved": "Значення збережено. Залиш порожнім, щоб зберегти, введи «-», щоб видалити.",
    "cwui.headerHint": "Для токена, який очікує твій сервер. Значення лишається прихованим у налаштуваннях скрипта.",
    "cwui.signHint": "Підписано тим самим секретом, що й вебхуки вище (X-WM-Signature), якщо ти його задав.",
    "cwui.onToast": "Власний вебхук збережено.",
    "cwui.testOk": "Тест дійшов до твого вебхука ({method}).",
    "cwui.advanced": "Розширені",
    "err.cwMax": "Можна мати щонайбільше {n} власних вебхуків.",
    "err.cwGone": "Цього вебхука вже немає. Онови сторінку.",
    "err.cwTooBig": "Вебхук завеликий для збереження (Google зберігає щонайбільше 9 КБ на налаштування). Скороти тіло.",
    "err.hookTooBig": "Список вебхуків завеликий для збереження (Google зберігає щонайбільше 9 КБ на налаштування). Прибери кілька або використай коротші адреси.",
    "cwui.add": "+ Додати ще один вебхук",
    "cwui.label": "Назва (необов'язково)",
    "cwui.labelPh": "напр. Node-RED, мій API",
    "cwui.delete": "Видалити",
    "cwui.deleted": "Вебхук видалено.",
    "cwui.unnamed": "Вебхук {n}",
    "cwui.empty": "Ще немає власних вебхуків. Додай один і встав його адресу.",
    "cwui.unsaved": "Новий, ще не збережений",
    "cwui.count": "{k} з {n}",
    "cwui.clearHint": "Введи «-», щоб видалити збережену адресу.",
    "cwui.retype": "Збережена адреса прихована. Встав повну адресу знову, а потім додай поля.",
    "ch.discord": "Discord",
    "err.dcUrl": "Це не вебхук каналу Discord. Він має виглядати так: https://discord.com/api/webhooks/123…/abc…",
    "err.dcNone": "Спочатку встав адресу вебхука Discord.",
    "err.dcMentionId": "ID ролі або користувача має 17–20 цифр. У Discord: Налаштування → Розширені → Режим розробника, потім правий клік → Копіювати ID.",
    "err.dcThread": "ID гілки має 17–20 цифр.",
    "err.dcFailed": "Discord не прийняв тест ({detail}).",
    "dc.f.status": "Стан",
    "dc.f.http": "Код HTTP",
    "dc.f.ms": "Відповідь",
    "dc.f.down": "Не працював",
    "dc.f.advice": "Що зробити",
    "dcui.title": "Discord",
    "dcui.desc": "Кольорові сповіщення просто в канал Discord, з пінгом, коли щось ламається.",
    "dcui.enabled": "Надсилати сповіщення в Discord",
    "dcui.silent": "Відновлення надходять без звуку",
    "dcui.url": "Адреса вебхука каналу",
    "dcui.urlPh": "https://discord.com/api/webhooks/…",
    "dcui.howTo": "Discord → налаштування каналу → Інтеграції → Вебхуки → Новий вебхук → Копіювати URL.",
    "dcui.saved": "Збережено ({mask}). Залиш порожнім, щоб зберегти.",
    "dcui.mention": "Пінг при проблемах",
    "dcui.m.none": "Нікого",
    "dcui.m.here": "@here",
    "dcui.m.everyone": "@everyone",
    "dcui.m.role": "Роль",
    "dcui.m.user": "Людину",
    "dcui.mentionId": "ID ролі або користувача",
    "dcui.mentionHint": "Пінгують лише проблеми. Відновлення й тести — ніколи.",
    "dcui.thread": "ID гілки (необов'язково)",
    "dcui.threadHint": "Потрібно для каналів-форумів; інакше залиш порожнім.",
    "dcui.dupHint": "Ця адреса є і в списку вебхуків. Надсилається лише раз, звідси.",
    "dcui.onToast": "Discord збережено.",
    "dcui.testOk": "Тест дійшов до Discord.",
    "gcui.title": "Google Chat",
    "gcui.desc": "Сповіщення в просторі Google Chat. Падіння і відновлення кожного сайту потрапляють в одну гілку.",
    "gcui.enabled": "Надсилати сповіщення в Google Chat",
    "gcui.thread": "Кожен сайт у своїй гілці",
    "gcui.url": "Адреса вебхука простору",
    "gcui.urlPh": "https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "gcui.howTo": "Google Chat на комп’ютері → твій простір → стрілка біля назви → Застосунки й інтеграції → Додати вебхуки → Зберегти → Копіювати посилання.",
    "gcui.workspace": "Працює лише в акаунтах Google Workspace Business або Enterprise. У звичайному акаунті Gmail кнопки «Додати вебхуки» немає.",
    "gcui.saved": "Збережено ({mask}). Залиш порожнім, щоб зберегти.",
    "gcui.dupHint": "Ця адреса є й у списку вебхуків. Іде один раз, звідси.",
    "gcui.onToast": "Google Chat збережено.",
    "gcui.testOk": "Тест дійшов до Google Chat.",
    "err.gcUrl": "Це не вебхук Google Chat. Він має виглядати так: https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…",
    "err.gcNone": "Спершу встав адресу вебхука з Google Chat.",
    "err.gcFailed": "Google Chat не прийняв тест ({detail}).",
    "mon.legend": "Інтервал перевірки",
    "mon.m1": "1 хвилина",
    "mon.m5": "5 хвилин",
    "mon.m10": "10 хвилин",
    "mon.intervalHint": "Що частіше перевіряєш, то швидше дізнаєшся, але Google дає лише 90 хвилин роботи на день. Website Monitor сам розподіляє цей час, щоб ніколи не зупинятися.",
    "mon.timeout": "Тайм-аут у секундах",
    "mon.timeoutHint": "Скільки чекати на відповідь сайту. Від 1 до 30. Сайт, що не відповів вчасно, вважається недоступним.",
    "mon.retries": "Повторні перевірки",
    "mon.retriesHint": "Скільки ще перевірок після першої помилки, перш ніж піде сповіщення. Від 0 до 5. Нуль = сповіщення одразу при першій помилці.",
    "mon.save": "Зберегти налаштування",
    "mon.savedToast": "Налаштування перевірки збережено.",
    "grp.nav": "Розділи налаштувань",
    "grp.sites": "Сайти",
    "grp.sitesD": "Що відстежує Website Monitor.",
    "grp.when": "Перевірка",
    "grp.whenD": "Коли запускаються перевірки.",
    "grp.alerts": "Сповіщення",
    "grp.alertsD": "Де ти дізнаєшся про проблеми. Вмикай скільки хочеш.",
    "grp.history": "Історія",
    "grp.historyD": "Кожен інцидент, збережений у твоєму календарі.",
    "grp.care": "Обслуговування",
    "grp.careD": "Резервна копія, скидання й підтримка.",
    "hero.ok": "Усе працює",
    "hero.bad": "Щось потребує твоєї уваги",
    "hero.idle": "Автоматичну перевірку вимкнено",
    "hero.empty": "Поки нічого відстежувати",
    "hero.emptySub": "Додай перший сайт у Налаштуваннях.",
    "grp.sitesT": "Що ти відстежуєш",
    "grp.whenT": "Коли перевіряє",
    "grp.alertsT": "Куди йдуть сповіщення",
    "grp.historyT": "Історія інцидентів",
    "grp.careT": "Обслуговування",
    "hero.sub": "{a} з {b} сайтів онлайн · {meta}",

    "trg.title": "Автоматична перевірка",
    "trg.desc": "Увімкни або вимкни перевірку й обери, як часто вона працює, скільки чекає на відповідь і скільки разів підтверджує падіння.",
    "trg.summary": "Інтервал: {n} хв · Тайм-аут: {s} с · Повторні перевірки перед сповіщенням: {r} · Використано за останні 24 год: {u} з {b} хв",
    "trg.quick": "Відкрити швидкі налаштування на окремій сторінці",
    "set.err.interval": "Вибери інтервал перевірки: {list} хвилин.",
    "set.err.timeout": "Тайм-аут має бути цілим числом від {a} до {b} секунд.",
    "set.err.retries": "Кількість повторних перевірок має бути цілим числом від {a} до {b}.",
    "trg.start": "Увімкнути автоматичну перевірку",
    "trg.stop": "Вимкнути автоматичну перевірку",
    "trg.onToast": "Автоматичну перевірку увімкнено.",
    "trg.offToast": "Автоматичну перевірку вимкнено. Сповіщень більше не буде.",

    "bk.title": "Резервна копія",
    "bk.desc": "Збережи список сайтів як текст JSON або поверни його назад.",
    "bk.copy": "Копіювати список",
    "bk.paste": "Вставити список",
    "bk.apply": "Замінити список цим",
    "bk.copied": "Список скопійовано. Збережи його в надійному місці як резервну копію.",
    "bk.shown": "Список у полі нижче. Скопіюй його звідти.",
    "bk.empty": "Поле порожнє. Встав список, скопійований раніше.",
    "bk.notArray": "це має бути список у квадратних дужках [ ... ].",
    "bk.applied": { one: "Новий список застосовано: {n} сайт.", few: "Новий список застосовано: {n} сайти.", many: "Новий список застосовано: {n} сайтів." },
    "bk.invalid": "Цей текст не є дійсним списком: {msg}",

    "don.title": "Подобається Website Monitor?",
    "don.body": "Він безкоштовний, без реклами, і його робить одна людина з Тульчі у вільний час. Якщо він вберіг тебе від поганої ночі, кава тримає його живим.",
    "don.btn": "Підтримати через PayPal",
    "don.note": "Відкриває PayPal у новій вкладці. Картка або акаунт PayPal, будь-яка сума.",
    "don.made": "Зроблено з турботою в Тульчі, Румунія",

    "fold.switch": "Згортати вимкнені сервіси",

    "fold.hint": "У вимкненого сервісу видно лише назву й кнопку, яка його відкриває. Увімкнені лишаються на виду.",

    "fold.open": "Відкрити",

    "fold.close": "Згорнути",

    "about.title": "Про автора",

    "about.lead": "Călin Cătălin Alexandru (z3r001) — системний архітектор і програміст-самоук із Тульчі (Румунія), понад 20 років у мережах, ІТ-безпеці та радіоспектрі.",

    "about.p1": "Пише на C, C++, Python, PHP і JavaScript під Linux, Windows і macOS. Його більше цікавить механізм позаду, ніж кнопки попереду: як рухаються дані, де щось може зламатися і як цього не допустити.",

    "about.p2": "Website Monitor виріс із його власної потреби: першим дізнаватися, коли падають його сайти, без сервера й без підписки. Кожну версію перевірено на справжніх падіннях, а не лише на папері.",

    "about.motto": "«Тактика без стратегії — це шум перед поразкою». — Сунь-цзи",

    "about.more": "Читати далі",

    "about.less": "Згорнути текст",

    "rst.title": "Скинути лічильники",
    "rst.desc": "Очищує лічильники помилок, щоденну статистику й пам'ять збоїв. Таблиця лишається недоторканою.",
    "rst.btn": "Скинути лічильники",
    "rst.confirm": "Точно? Натисни ще раз протягом 4 секунд",
    "rst.done": "Лічильники очищено."
  }
};

HTML_FILES.Index = "<!DOCTYPE html>\n<html lang=\"<?= lang ?>\" data-theme=\"dark\">\n<head>\n  <meta charset=\"UTF-8\">\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">\n  <title>Website Monitor</title>\n  <!--\n    Website Monitor v6.4 — panoul\n    Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)\n\n    Pagina e asamblată pe server din bucăți (include): stilurile, apoi markup-ul de aici, apoi\n    modulele JS. Textele din markup sunt în engleză doar ca plasă de siguranță: la pornire,\n    ui/js/I18n le înlocuiește cu limba aleasă, folosind dicționarul injectat în WM_BOOT.\n  -->\n    <style>\n    /* -------------------------------------------------------------------------\n       Design Tokens — Industrial Precision Observability (WCAG AA >= 4.5:1)\n       ------------------------------------------------------------------------- */\n    :root {\n      --font-sans: ui-sans-serif, -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif;\n      --font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, \"Liberation Mono\", monospace;\n      --space-1: 0.25rem;\n      --space-2: 0.5rem;\n      --space-3: 0.75rem;\n      --space-4: 1rem;\n      --space-5: 1.25rem;\n      --space-6: 1.5rem;\n      --space-8: 2rem;\n      --radius-sm: 6px;\n      --radius-md: 10px;\n      --radius-lg: 14px;\n      --radius-pill: 9999px;\n      --transition-fast: 140ms cubic-bezier(0.2, 0, 0, 1);\n    }\n\n    [data-theme=\"dark\"] {\n      --color-bg-canvas: #0B0E14;\n      --color-bg-surface: #121722;\n      --color-bg-elevated: #182030;\n      --color-bg-input: #0E131D;\n      --color-border: #242E42;\n      --color-border-strong: #33415C;\n      --color-text-primary: #F1F5F9;\n      --color-text-secondary: #94A3B8;\n      --color-text-muted: #8B98AC;\n      --color-accent: #10B981;\n      --color-accent-hover: #059669;\n      --color-accent-text: #042F2E;\n      --color-accent-soft: rgba(16, 185, 129, 0.14);\n      --color-info: #38BDF8;\n      --color-warn: #F59E0B;\n      --color-warn-soft: rgba(245, 158, 11, 0.15);\n      --color-danger: #F87171;\n      --color-danger-soft: rgba(248, 113, 113, 0.15);\n      --color-ssl: #FACC15;\n      --color-ssl-soft: rgba(250, 204, 21, 0.15);\n      --color-content: #FB923C;\n      --color-content-soft: rgba(251, 146, 60, 0.15);\n      --color-focus-ring: #38BDF8;\n      --shadow-card: 0 1px 2px rgba(0, 0, 0, 0.45);\n    }\n\n    [data-theme=\"light\"] {\n      --color-bg-canvas: #F1F5F9;\n      --color-bg-surface: #FFFFFF;\n      --color-bg-elevated: #F8FAFC;\n      --color-bg-input: #FFFFFF;\n      --color-border: #CBD5E1;\n      --color-border-strong: #94A3B8;\n      --color-text-primary: #0F172A;\n      --color-text-secondary: #334155;\n      --color-text-muted: #526075;\n      --color-accent: #047857;\n      --color-accent-hover: #065F46;\n      --color-accent-text: #FFFFFF;\n      --color-accent-soft: rgba(4, 120, 87, 0.12);\n      --color-info: #0284C7;\n      --color-warn: #B45309;\n      --color-warn-soft: rgba(180, 83, 9, 0.12);\n      --color-danger: #B91C1C;\n      --color-danger-soft: rgba(185, 28, 28, 0.10);\n      --color-ssl: #854D0E;\n      --color-ssl-soft: rgba(202, 138, 4, 0.14);\n      --color-content: #C2410C;\n      --color-content-soft: rgba(194, 65, 12, 0.12);\n      --color-focus-ring: #0284C7;\n      --shadow-card: 0 1px 3px rgba(15, 23, 42, 0.08);\n    }\n\n    *, *::before, *::after {\n      box-sizing: border-box;\n    }\n\n    /* Orice clasă cu display:flex bătea atributul hidden (caseta de import stătea mereu deschisă). */\n    [hidden] {\n      display: none !important;\n    }\n\n    html, body {\n      margin: 0;\n      padding: 0;\n      background-color: var(--color-bg-canvas);\n      color: var(--color-text-primary);\n      font-family: var(--font-sans);\n      font-size: 15px;\n      line-height: 1.5;\n      -webkit-font-smoothing: antialiased;\n    }\n\n    .tabular {\n      font-variant-numeric: tabular-nums;\n      font-family: var(--font-mono);\n    }\n\n    :focus-visible {\n      outline: 2px solid var(--color-focus-ring);\n      outline-offset: 2px;\n    }\n\n    /* -------------------------------------------------------------------------\n       Top Command Bar\n       ------------------------------------------------------------------------- */\n    .topbar {\n      position: sticky;\n      top: 0;\n      z-index: 40;\n      background-color: var(--color-bg-surface);\n      border-bottom: 1px solid var(--color-border);\n      padding: var(--space-3) var(--space-6);\n    }\n\n    .topbar-inner {\n      max-width: 1360px;\n      margin: 0 auto;\n      display: flex;\n      align-items: center;\n      justify-content: space-between;\n      gap: var(--space-4);\n      flex-wrap: wrap;\n    }\n\n    .brand-group {\n      display: flex;\n      align-items: center;\n      gap: var(--space-3);\n    }\n\n    .brand-mark {\n      width: 34px;\n      height: 34px;\n      border-radius: var(--radius-sm);\n      background-color: var(--color-accent-soft);\n      border: 1px solid var(--color-accent);\n      color: var(--color-accent);\n      display: grid;\n      place-items: center;\n      font-family: var(--font-mono);\n      font-weight: 700;\n      font-size: 13px;\n      letter-spacing: -0.04em;\n    }\n\n    .brand-title {\n      margin: 0;\n      font-size: 1.05rem;\n      font-weight: 700;\n      letter-spacing: -0.01em;\n    }\n\n    .brand-sub {\n      font-size: 0.78rem;\n      color: var(--color-text-secondary);\n      font-family: var(--font-mono);\n    }\n\n    .nav-tabs {\n      display: inline-flex;\n      background-color: var(--color-bg-input);\n      border: 1px solid var(--color-border);\n      border-radius: var(--radius-md);\n      padding: 3px;\n      gap: 4px;\n    }\n\n    .nav-tab {\n      appearance: none;\n      border: 0;\n      background: transparent;\n      color: var(--color-text-secondary);\n      font-family: var(--font-sans);\n      font-size: 0.875rem;\n      font-weight: 600;\n      padding: 7px 14px;\n      border-radius: var(--radius-sm);\n      cursor: pointer;\n      transition: background-color var(--transition-fast), color var(--transition-fast);\n      min-height: 36px;\n    }\n\n    .nav-tab:hover {\n      color: var(--color-text-primary);\n    }\n\n    .nav-tab[aria-current=\"page\"] {\n      background-color: var(--color-bg-elevated);\n      color: var(--color-text-primary);\n      box-shadow: inset 0 0 0 1px var(--color-border-strong);\n    }\n\n    .actions-group {\n      display: flex;\n      align-items: center;\n      gap: var(--space-2);\n      flex-wrap: wrap;\n    }\n\n    /* -------------------------------------------------------------------------\n       Buttons & Controls\n       ------------------------------------------------------------------------- */\n    .btn {\n      appearance: none;\n      display: inline-flex;\n      align-items: center;\n      justify-content: center;\n      gap: 7px;\n      font-family: var(--font-sans);\n      font-size: 0.875rem;\n      font-weight: 600;\n      line-height: 1;\n      padding: 10px 15px;\n      min-height: 40px;\n      border-radius: var(--radius-sm);\n      border: 1px solid var(--color-border);\n      background-color: var(--color-bg-elevated);\n      color: var(--color-text-primary);\n      cursor: pointer;\n      transition: background-color var(--transition-fast), border-color var(--transition-fast), opacity var(--transition-fast);\n      white-space: nowrap;\n    }\n\n    .btn:hover:not(:disabled) {\n      border-color: var(--color-border-strong);\n    }\n\n    .btn:disabled {\n      opacity: 0.55;\n      cursor: not-allowed;\n    }\n\n    .btn-primary {\n      background-color: var(--color-accent);\n      border-color: var(--color-accent);\n      color: var(--color-accent-text);\n    }\n\n    .btn-primary:hover:not(:disabled) {\n      background-color: var(--color-accent-hover);\n      border-color: var(--color-accent-hover);\n    }\n\n    .btn-danger {\n      background-color: var(--color-danger-soft);\n      border-color: var(--color-danger);\n      color: var(--color-danger);\n    }\n\n    .btn-danger:hover:not(:disabled) {\n      background-color: var(--color-danger);\n      color: #FFFFFF;\n    }\n\n    .btn-sm {\n      min-height: 32px;\n      padding: 6px 10px;\n      font-size: 0.8rem;\n    }\n\n    .btn[aria-pressed=\"true\"] {\n      border-color: var(--color-accent);\n      color: var(--color-accent);\n      background-color: var(--color-accent-soft);\n    }\n\n    /* -------------------------------------------------------------------------\n       Main Container & Views\n       ------------------------------------------------------------------------- */\n    .container {\n      max-width: 1360px;\n      margin: 0 auto;\n      padding: var(--space-6);\n      display: flex;\n      flex-direction: column;\n      gap: var(--space-6);\n    }\n\n    .view-panel[hidden] {\n      display: none;\n    }\n\n    .kpi-grid {\n      display: grid;\n      grid-template-columns: repeat(4, minmax(0, 1fr));\n      gap: var(--space-4);\n    }\n\n    .card {\n      background-color: var(--color-bg-surface);\n      border: 1px solid var(--color-border);\n      border-radius: var(--radius-md);\n      padding: var(--space-5);\n      box-shadow: var(--shadow-card);\n    }\n\n    .kpi-label {\n      font-size: 0.78rem;\n      font-weight: 600;\n      text-transform: uppercase;\n      letter-spacing: 0.05em;\n      color: var(--color-text-secondary);\n      margin-bottom: var(--space-2);\n    }\n\n    .kpi-value {\n      font-size: 1.75rem;\n      font-weight: 700;\n      line-height: 1.15;\n      letter-spacing: -0.02em;\n    }\n\n    .kpi-meta {\n      margin-top: var(--space-2);\n      font-size: 0.8rem;\n      color: var(--color-text-secondary);\n      display: flex;\n      align-items: center;\n      gap: 6px;\n    }\n\n    .badge {\n      display: inline-flex;\n      align-items: center;\n      gap: 6px;\n      padding: 3px 9px;\n      border-radius: var(--radius-pill);\n      font-family: var(--font-mono);\n      font-size: 0.74rem;\n      font-weight: 700;\n      letter-spacing: 0.02em;\n      border: 1px solid transparent;\n    }\n\n    .badge-dot {\n      width: 7px;\n      height: 7px;\n      border-radius: 50%;\n      background-color: currentColor;\n    }\n\n    .badge-ok {\n      background-color: var(--color-accent-soft);\n      color: var(--color-accent);\n      border-color: rgba(16, 185, 129, 0.35);\n    }\n\n    .badge-down {\n      background-color: var(--color-danger-soft);\n      color: var(--color-danger);\n      border-color: rgba(239, 68, 68, 0.35);\n    }\n\n    .badge-warn {\n      background-color: var(--color-warn-soft);\n      color: var(--color-warn);\n      border-color: rgba(245, 158, 11, 0.35);\n    }\n\n    .badge-ssl {\n      background-color: var(--color-ssl-soft);\n      color: var(--color-ssl);\n      border-color: var(--color-ssl);\n    }\n\n    .badge-content {\n      background-color: var(--color-content-soft);\n      color: var(--color-content);\n      border-color: var(--color-content);\n    }\n\n    .legend {\n      display: flex;\n      flex-wrap: wrap;\n      gap: 6px;\n    }\n\n    .target-reason {\n      font-size: 0.82rem;\n      line-height: 1.4;\n      padding: 8px 10px;\n      border-radius: var(--radius-sm);\n      background-color: var(--color-danger-soft);\n      color: var(--color-text-primary);\n      border-left: 3px solid var(--color-danger);\n    }\n\n    .target-reason[data-cat=\"ssl\"] {\n      background-color: var(--color-ssl-soft);\n      border-left-color: var(--color-ssl);\n    }\n\n    .target-reason[data-cat=\"content\"] {\n      background-color: var(--color-content-soft);\n      border-left-color: var(--color-content);\n    }\n\n    .version-tag {\n      font-family: var(--font-mono);\n      font-size: 0.7rem;\n      font-weight: 600;\n      color: var(--color-text-muted);\n      margin-left: 6px;\n    }\n\n    .badge-muted {\n      background-color: var(--color-bg-elevated);\n      color: var(--color-text-secondary);\n      border-color: var(--color-border);\n    }\n\n    /* -------------------------------------------------------------------------\n       Telemetry Chart Section\n       ------------------------------------------------------------------------- */\n    .section-header {\n      display: flex;\n      align-items: center;\n      justify-content: space-between;\n      gap: var(--space-4);\n      flex-wrap: wrap;\n      margin-bottom: var(--space-4);\n    }\n\n    .section-title {\n      margin: 0;\n      font-size: 1rem;\n      font-weight: 700;\n      letter-spacing: -0.01em;\n    }\n\n    .section-desc {\n      margin: 2px 0 0;\n      font-size: 0.82rem;\n      color: var(--color-text-secondary);\n    }\n\n    .pill-group {\n      display: flex;\n      align-items: center;\n      gap: 6px;\n      flex-wrap: wrap;\n    }\n\n    .pill-btn {\n      appearance: none;\n      display: inline-flex;\n      align-items: center;\n      gap: 6px;\n      border: 1px solid var(--color-border);\n      background-color: var(--color-bg-input);\n      color: var(--color-text-secondary);\n      font-family: var(--font-mono);\n      font-size: 0.78rem;\n      font-weight: 600;\n      padding: 5px 11px;\n      min-height: 32px;\n      border-radius: var(--radius-pill);\n      cursor: pointer;\n    }\n\n    .pill-btn:hover {\n      color: var(--color-text-primary);\n      border-color: var(--color-border-strong);\n    }\n\n    .pill-btn[aria-pressed=\"true\"] {\n      background-color: var(--color-accent-soft);\n      border-color: var(--color-accent);\n      color: var(--color-accent);\n    }\n\n    .series-swatch {\n      width: 8px;\n      height: 8px;\n      border-radius: 50%;\n      flex-shrink: 0;\n    }\n\n    .chart-shell {\n      position: relative;\n      width: 100%;\n      height: 250px;\n      background-color: var(--color-bg-input);\n      border: 1px solid var(--color-border);\n      border-radius: var(--radius-sm);\n      overflow: hidden;\n      touch-action: pan-y;\n    }\n\n    .chart-svg {\n      width: 100%;\n      height: 100%;\n      display: block;\n    }\n\n    .chart-tooltip {\n      position: absolute;\n      pointer-events: none;\n      background-color: var(--color-bg-surface);\n      border: 1px solid var(--color-border-strong);\n      border-radius: var(--radius-sm);\n      padding: 8px 10px;\n      font-size: 0.78rem;\n      box-shadow: 0 6px 18px rgba(0, 0, 0, 0.35);\n      z-index: 10;\n      min-width: 185px;\n    }\n\n    .chart-tooltip[hidden] {\n      display: none;\n    }\n\n    /* -------------------------------------------------------------------------\n       Target Cards Grid & Audit Table\n       ------------------------------------------------------------------------- */\n    .targets-grid {\n      display: grid;\n      grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));\n      gap: var(--space-4);\n    }\n\n    .target-card {\n      background-color: var(--color-bg-surface);\n      border: 1px solid var(--color-border);\n      border-radius: var(--radius-md);\n      padding: var(--space-4);\n      display: flex;\n      flex-direction: column;\n      gap: var(--space-3);\n      box-shadow: var(--shadow-card);\n    }\n\n    /* Un site pus pe pauză se recunoaște după chenarul punctat și fundalul stins, nu după opacitate:\n       opacitatea scădea contrastul textului sub 3:1 și eticheta nu se mai putea citi. */\n    .target-card.is-disabled {\n      border-style: dashed;\n      background-color: var(--color-bg-elevated);\n      box-shadow: none;\n    }\n\n    .target-top {\n      display: flex;\n      align-items: flex-start;\n      justify-content: space-between;\n      gap: var(--space-2);\n    }\n\n    .target-name {\n      margin: 0;\n      font-size: 0.98rem;\n      font-weight: 700;\n      word-break: break-word;\n    }\n\n    .target-url {\n      display: inline-block;\n      margin-top: 2px;\n      font-family: var(--font-mono);\n      font-size: 0.78rem;\n      color: var(--color-info);\n      text-decoration: none;\n      word-break: break-all;\n    }\n\n    .target-url:hover {\n      text-decoration: underline;\n    }\n\n    .target-metrics {\n      display: grid;\n      grid-template-columns: repeat(4, 1fr);\n      gap: var(--space-2);\n      background-color: var(--color-bg-input);\n      border: 1px solid var(--color-border);\n      border-radius: var(--radius-sm);\n      padding: var(--space-2) var(--space-3);\n    }\n\n    .metric-cell-label {\n      font-size: 0.68rem;\n      text-transform: uppercase;\n      color: var(--color-text-muted);\n      font-weight: 600;\n    }\n\n    .metric-cell-val {\n      font-size: 0.86rem;\n      font-weight: 700;\n      margin-top: 1px;\n    }\n\n    .cap-strip {\n      display: flex;\n      align-items: center;\n      gap: 6px;\n      flex-wrap: wrap;\n    }\n\n    .cap-tag {\n      font-family: var(--font-mono);\n      font-size: 0.7rem;\n      padding: 2px 7px;\n      border-radius: 4px;\n      background-color: var(--color-bg-elevated);\n      border: 1px solid var(--color-border);\n      color: var(--color-text-secondary);\n    }\n\n    .cap-tag.is-alert {\n      border-color: var(--color-danger);\n      color: var(--color-danger);\n      background-color: var(--color-danger-soft);\n    }\n\n    .target-footer {\n      display: flex;\n      align-items: center;\n      justify-content: space-between;\n      gap: var(--space-2);\n      padding-top: var(--space-2);\n      border-top: 1px solid var(--color-border);\n      font-size: 0.76rem;\n      color: var(--color-text-secondary);\n      flex-wrap: wrap;\n    }\n\n    .target-actions {\n      display: flex;\n      align-items: center;\n      gap: 6px;\n    }\n\n    .table-wrap {\n      width: 100%;\n      overflow-x: auto;\n      border: 1px solid var(--color-border);\n      border-radius: var(--radius-sm);\n    }\n\n    table {\n      width: 100%;\n      border-collapse: collapse;\n      text-align: left;\n      font-size: 0.83rem;\n    }\n\n    th {\n      background-color: var(--color-bg-elevated);\n      color: var(--color-text-secondary);\n      font-weight: 700;\n      font-size: 0.74rem;\n      text-transform: uppercase;\n      letter-spacing: 0.04em;\n      padding: 10px 12px;\n      border-bottom: 1px solid var(--color-border);\n      white-space: nowrap;\n    }\n\n    td {\n      padding: 9px 12px;\n      border-bottom: 1px solid var(--color-border);\n      vertical-align: middle;\n    }\n\n    tr:last-child td {\n      border-bottom: 0;\n    }\n\n    /* -------------------------------------------------------------------------\n       Configuration View\n       ------------------------------------------------------------------------- */\n    .config-layout {\n      display: grid;\n      grid-template-columns: 1.55fr 1fr;\n      gap: var(--space-6);\n      align-items: start;\n    }\n\n    .stack-col {\n      display: flex;\n      flex-direction: column;\n      gap: var(--space-5);\n    }\n\n    .form-grid {\n      display: grid;\n      grid-template-columns: repeat(2, minmax(0, 1fr));\n      gap: var(--space-4);\n    }\n\n    .field-full {\n      grid-column: 1 / -1;\n    }\n\n    .field-label {\n      display: block;\n      font-size: 0.8rem;\n      font-weight: 600;\n      margin-bottom: 5px;\n      color: var(--color-text-primary);\n    }\n\n    .field-hint {\n      display: block;\n      font-size: 0.75rem;\n      color: var(--color-text-secondary);\n      margin-top: 4px;\n    }\n\n    .input, .textarea {\n      width: 100%;\n      min-height: 40px;\n      padding: 8px 12px;\n      background-color: var(--color-bg-input);\n      border: 1px solid var(--color-border);\n      border-radius: var(--radius-sm);\n      color: var(--color-text-primary);\n      font-family: var(--font-sans);\n      font-size: 0.88rem;\n      transition: border-color var(--transition-fast);\n    }\n\n    .textarea {\n      min-height: 92px;\n      resize: vertical;\n      line-height: 1.4;\n    }\n\n    .input.mono, .textarea.mono {\n      font-family: var(--font-mono);\n      font-size: 0.82rem;\n    }\n\n    .input:focus, .textarea:focus {\n      border-color: var(--color-focus-ring);\n      outline: none;\n    }\n\n    .input-row {\n      display: flex;\n      gap: var(--space-2);\n    }\n\n    .switch-list {\n      display: flex;\n      flex-direction: column;\n      gap: var(--space-3);\n      padding: var(--space-3);\n      background-color: var(--color-bg-input);\n      border: 1px solid var(--color-border);\n      border-radius: var(--radius-sm);\n    }\n\n    .switch-item {\n      display: flex;\n      align-items: center;\n      justify-content: space-between;\n      gap: var(--space-3);\n      cursor: pointer;\n      font-size: 0.85rem;\n      font-weight: 500;\n    }\n\n    .switch-item input[type=\"checkbox\"] {\n      width: 18px;\n      height: 18px;\n      accent-color: var(--color-accent);\n      cursor: pointer;\n    }\n\n    .config-target-row {\n      display: flex;\n      align-items: center;\n      justify-content: space-between;\n      gap: var(--space-3);\n      padding: var(--space-3) var(--space-4);\n      background-color: var(--color-bg-input);\n      border: 1px solid var(--color-border);\n      border-radius: var(--radius-sm);\n      flex-wrap: wrap;\n    }\n\n    .toast {\n      position: fixed;\n      right: 20px;\n      bottom: 20px;\n      z-index: 60;\n      max-width: 420px;\n      background-color: var(--color-bg-surface);\n      border: 1px solid var(--color-border-strong);\n      border-left: 4px solid var(--color-accent);\n      border-radius: var(--radius-sm);\n      padding: 12px 16px;\n      font-size: 0.86rem;\n      font-weight: 500;\n      box-shadow: 0 10px 25px rgba(0, 0, 0, 0.45);\n    }\n\n    .toast.is-error {\n      border-left-color: var(--color-danger);\n    }\n\n    .toast[hidden] {\n      display: none;\n    }\n\n    @media (prefers-reduced-motion: reduce) {\n      * {\n        transition: none !important;\n      }\n    }\n\n    @media (max-width: 1024px) {\n      .kpi-grid {\n        grid-template-columns: repeat(2, minmax(0, 1fr));\n      }\n      .config-layout {\n        grid-template-columns: 1fr;\n      }\n    }\n\n    @media (max-width: 640px) {\n      .topbar {\n        padding: var(--space-3) var(--space-4);\n      }\n      .container {\n        padding: var(--space-4);\n      }\n      .kpi-grid {\n        grid-template-columns: 1fr;\n      }\n      .form-grid {\n        grid-template-columns: 1fr;\n      }\n      .targets-grid {\n        grid-template-columns: 1fr;\n      }\n      .target-metrics {\n        grid-template-columns: repeat(2, 1fr);\n      }\n      .toast {\n        left: 12px;\n        right: 12px;\n        bottom: 12px;\n        max-width: none;\n      }\n      .actions-group .btn {\n        flex: 1 1 auto;\n      }\n    }\n  </style>\n    <style>\n    /* ===================================================================================\n     * ui/StylesV6 — ce a adus v6.0 peste stilurile v5.3: limbă, webhook-uri, cardul de susținere.\n     * Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)\n     *\n     * Fișier separat intenționat: Styles e baza testată, aici stă tot ce e nou. Un diff curat\n     * la următoarea versiune, și nimic din v5.3 nu se strică dacă tai un bloc de aici.\n     * =================================================================================== */\n\n    :root {\n      --donate-ink: #34D399;\n      --donate-ink-2: #38BDF8;\n      --donate-bg-a: rgba(52, 211, 153, 0.10);\n      --donate-bg-b: rgba(56, 189, 248, 0.08);\n    }\n    [data-theme=\"light\"] {\n      --donate-ink: #047857;\n      --donate-ink-2: #0369A1;\n      --donate-bg-a: rgba(4, 120, 87, 0.08);\n      --donate-bg-b: rgba(3, 105, 161, 0.06);\n    }\n\n    .brand-mark svg { display: block; }\n\n    /* ---------- Selectorul de limbă: un buton, nu un select gri din 1998 ---------- */\n    .lang-picker {\n      position: relative;\n      display: inline-flex;\n      align-items: center;\n      gap: 6px;\n      height: 32px;\n      padding: 0 10px;\n      border: 1px solid var(--color-border);\n      border-radius: var(--radius-sm);\n      background-color: var(--color-bg-elevated);\n      color: var(--color-text-secondary);\n      transition: border-color var(--transition-fast);\n    }\n    .lang-picker:hover { border-color: var(--color-border-strong); }\n    .lang-picker:focus-within { outline: 2px solid var(--color-focus-ring); outline-offset: 2px; }\n    .lang-picker select {\n      appearance: none;\n      border: 0;\n      background: transparent;\n      color: var(--color-text-primary);\n      font: 600 0.82rem var(--font-sans);\n      padding-right: 2px;\n      cursor: pointer;\n      outline: none;\n      max-width: 11ch;\n    }\n    .lang-picker select option { color: #0F172A; }\n\n    /* ---------- Rânduri mici în lista de setări ---------- */\n    .config-title-line { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }\n    .config-sub { font-size: 0.78rem; color: var(--color-text-secondary); overflow-wrap: anywhere; }\n    .config-btns { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }\n    .empty-card { color: var(--color-text-secondary); }\n\n    /* Cardul unui site picat primește o bară colorată pe stânga: se vede din colțul ochiului. */\n    .target-card[data-cat] { box-shadow: inset 3px 0 0 var(--color-danger), var(--shadow-card); }\n    .target-card[data-cat=\"ssl\"] { box-shadow: inset 3px 0 0 var(--color-ssl), var(--shadow-card); }\n    .target-card[data-cat=\"content\"] { box-shadow: inset 3px 0 0 var(--color-content), var(--shadow-card); }\n\n    .btn-ghost { background: transparent; border-color: transparent; color: var(--color-text-secondary); }\n    .btn-ghost:hover:not(:disabled) { color: var(--color-danger); border-color: var(--color-border); }\n\n    /* ---------- Webhook-uri ---------- */\n    .hook-logos { display: flex; flex-wrap: wrap; gap: 6px; }\n    .hook-logos span {\n      font: 600 0.7rem var(--font-mono);\n      letter-spacing: 0.02em;\n      color: var(--color-text-secondary);\n      border: 1px dashed var(--color-border-strong);\n      border-radius: var(--radius-pill);\n      padding: 2px 9px;\n    }\n    .hook-row {\n      display: grid;\n      grid-template-columns: minmax(200px, 1fr) minmax(0, 1.8fr) auto;\n      gap: 8px;\n      align-items: center;\n      padding: 10px;\n      border: 1px solid var(--color-border);\n      border-radius: var(--radius-sm);\n      background-color: var(--color-bg-input);\n    }\n    .hook-row .hook-saved { grid-column: 1 / -1; margin: 0; }\n    @media (max-width: 560px) {\n      .hook-row { grid-template-columns: 1fr auto; }\n      .hook-row select { grid-column: 1 / -1; }\n    }\n\n    /* ---------- Cardul de susținere ----------\n     * Ideea grafică: pulsul din logo intră în card, desenează o inimă și iese mai departe.\n     * Monitorul „bate” pentru tine, iar tu poți să-l ții în viață. Animația rulează o singură dată\n     * la apariție (nu clipește la nesfârșit lângă formulare) și dispare cu prefers-reduced-motion. */\n    .donate-card {\n      position: relative;\n      overflow: hidden;\n      display: grid;\n      grid-template-columns: 1fr;\n      gap: var(--space-4);\n      border-color: color-mix(in srgb, var(--donate-ink) 35%, var(--color-border));\n      background:\n        radial-gradient(120% 90% at 0% 0%, var(--donate-bg-a), transparent 60%),\n        radial-gradient(120% 90% at 100% 100%, var(--donate-bg-b), transparent 60%),\n        var(--color-bg-surface);\n    }\n    .donate-art {\n      height: 112px;\n      color: var(--color-text-primary);\n      border-radius: var(--radius-sm);\n      background-color: color-mix(in srgb, var(--color-bg-canvas) 60%, transparent);\n      border: 1px solid var(--color-border);\n    }\n    .donate-art svg { display: block; }\n    .donate-pulse {\n      stroke-dasharray: 1000;\n      stroke-dashoffset: 1000;\n      animation: donate-draw 2.4s cubic-bezier(0.65, 0, 0.35, 1) 0.2s forwards;\n      filter: drop-shadow(0 0 6px rgba(52, 211, 153, 0.45));\n    }\n    .donate-dot { opacity: 0; animation: donate-dot 2.6s ease 0.2s forwards; }\n    .donate-glow { opacity: 0; animation: donate-glow 1.2s ease 1.4s forwards; transform-origin: 110px 60px; }\n    @keyframes donate-draw { to { stroke-dashoffset: 0; } }\n    @keyframes donate-dot { 0%, 85% { opacity: 0; } 100% { opacity: 1; } }\n    @keyframes donate-glow { from { opacity: 0; transform: scale(0.6); } to { opacity: 1; transform: scale(1); } }\n\n    .donate-body { display: flex; flex-direction: column; gap: 10px; align-items: flex-start; }\n    .donate-body .section-desc { max-width: 52ch; }\n\n    /* Butonul: auriul PayPal ar fi strigat peste tot panoul; verdele-cyan al brandului se potrivește\n       cu logo-ul și cu pulsul, iar contrastul textului închis pe el trece WCAG AA. */\n    .donate-btn {\n      display: inline-flex;\n      align-items: center;\n      gap: 9px;\n      padding: 11px 18px;\n      border-radius: var(--radius-pill);\n      font: 700 0.92rem var(--font-sans);\n      text-decoration: none;\n      color: #04211A;\n      background: linear-gradient(135deg, #34D399 0%, #2DD4BF 55%, #38BDF8 100%);\n      box-shadow: 0 6px 18px -6px rgba(45, 212, 191, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.35);\n      transition: transform var(--transition-fast), box-shadow var(--transition-fast), filter var(--transition-fast);\n    }\n    .donate-btn:hover { transform: translateY(-1px); filter: saturate(1.1); box-shadow: 0 10px 24px -8px rgba(45, 212, 191, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.4); }\n    .donate-btn:active { transform: translateY(0); }\n    .donate-btn:focus-visible { outline: 2px solid var(--color-focus-ring); outline-offset: 3px; }\n    .donate-btn svg:first-child { color: #BE123C; }\n    .donate-arrow { opacity: 0.7; transition: transform var(--transition-fast); }\n    .donate-btn:hover .donate-arrow { transform: translate(2px, -2px); }\n    .donate-note { font-size: 0.75rem; color: var(--color-text-muted); }\n\n    @media (min-width: 640px) {\n      .donate-card { grid-template-columns: 200px 1fr; align-items: center; }\n      .donate-art { height: 120px; }\n    }\n\n    /* Subsolul de sub jurnal: discret, o linie. */\n    .made-with {\n      display: flex;\n      flex-wrap: wrap;\n      justify-content: center;\n      align-items: center;\n      gap: 6px 14px;\n      padding: var(--space-4) 0 var(--space-2);\n      font-size: 0.78rem;\n      color: var(--color-text-muted);\n    }\n    .made-with-link {\n      display: inline-flex;\n      align-items: center;\n      gap: 5px;\n      color: var(--color-text-secondary);\n      text-decoration: none;\n      border-bottom: 1px dashed var(--color-border-strong);\n      padding-bottom: 1px;\n    }\n    .made-with-link svg { color: #F43F5E; }\n    .made-with-link:hover { color: var(--color-accent); border-color: var(--color-accent); }\n\n    @media (prefers-reduced-motion: reduce) {\n      .donate-pulse { animation: none; stroke-dashoffset: 0; }\n      .donate-dot, .donate-glow { animation: none; opacity: 1; }\n      .donate-btn, .donate-btn:hover { transform: none; }\n    }\n  </style>\n    <style>\n    /* ===================================================================================\n     * ui/StylesV61 — stratul de brand din v6.1: „camera de control, liniștită”.\n     * Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)\n     *\n     * Ideea: un panou de monitorizare stă deschis ore întregi. Nu are voie să țipe. Tot spectacolul\n     * vine din trei lucruri ieftine: lumină (un halou verde abia ghicit, ca un ecran radar în\n     * întuneric), materiale (sticlă mată pe bară, suprafețe cu o muchie de lumină sus) și mișcare\n     * care răspunde la deget (comutatoare cu arc, ca pe iPhone). Zero imagini, zero fonturi\n     * descărcate, zero JavaScript în plus: totul e CSS peste markup-ul existent.\n     *\n     * Paleta e fix cea din pachetul grafic: #0B0E14 · #121722 · #182030 · #242E42 ·\n     * emerald #10B981 · sky #38BDF8 · amber #F59E0B · red #EF4444.\n     * Fișier separat ca să poată fi scos întreg: fără el, panoul arată exact ca v6.0.\n     * =================================================================================== */\n\n    :root {\n      --radius-md: 14px;\n      --radius-lg: 20px;\n      --radius-sm: 10px;\n      /* Arcul de iPhone: depășește puțin ținta și revine. 0.34/1.56 e curba aia „vie”. */\n      --ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);\n      --ease-out: cubic-bezier(0.22, 1, 0.36, 1);\n      --switch-w: 51px;\n      --switch-h: 31px;\n      --switch-knob: 27px;\n    }\n\n    [data-theme=\"dark\"] {\n      --brand-tile: #0B0E14;\n      --brand-tile-edge: #242E42;\n      --surface-sheen: linear-gradient(180deg, rgba(255, 255, 255, 0.035), rgba(255, 255, 255, 0) 42%);\n      --edge-light: inset 0 1px 0 rgba(255, 255, 255, 0.05);\n      --glass: rgba(14, 18, 27, 0.72);\n      --ambient-a: rgba(16, 185, 129, 0.10);\n      --ambient-b: rgba(56, 189, 248, 0.06);\n      --grid-line: rgba(148, 163, 184, 0.045);\n      --switch-off: #2A3448;\n      --knob: #F8FAFC;\n      --glow-accent: 0 0 0 1px rgba(16, 185, 129, 0.35), 0 8px 24px -8px rgba(16, 185, 129, 0.55);\n      --shadow-card: 0 1px 0 rgba(255, 255, 255, 0.02), 0 18px 40px -24px rgba(0, 0, 0, 0.8);\n      --shadow-float: 0 24px 60px -20px rgba(0, 0, 0, 0.75);\n    }\n\n    [data-theme=\"light\"] {\n      --brand-tile: #0B0E14;\n      --brand-tile-edge: #0B0E14;\n      --surface-sheen: linear-gradient(180deg, rgba(255, 255, 255, 0.9), rgba(255, 255, 255, 0) 40%);\n      --edge-light: inset 0 1px 0 rgba(255, 255, 255, 0.9);\n      --glass: rgba(255, 255, 255, 0.72);\n      --ambient-a: rgba(4, 120, 87, 0.08);\n      --ambient-b: rgba(2, 132, 199, 0.06);\n      --grid-line: rgba(15, 23, 42, 0.04);\n      --switch-off: #D5DCE6;\n      --knob: #FFFFFF;\n      --glow-accent: 0 0 0 1px rgba(4, 120, 87, 0.30), 0 8px 22px -10px rgba(4, 120, 87, 0.45);\n      --shadow-card: 0 1px 2px rgba(15, 23, 42, 0.05), 0 16px 36px -26px rgba(15, 23, 42, 0.35);\n      --shadow-float: 0 24px 60px -24px rgba(15, 23, 42, 0.35);\n      --color-bg-canvas: #EEF2F7;\n    }\n\n    /* ---------- Atmosfera ----------\n     * Un strat fix, desenat o dată de compozitor: două halouri și grila din afișul hero.\n     * position:fixed + pointer-events:none = nu costă nimic la scroll și nu fură click-uri. */\n    body { background-color: var(--color-bg-canvas); }\n    .wm-ambient {\n      position: fixed;\n      inset: 0;\n      z-index: 0;\n      pointer-events: none;\n      background:\n        radial-gradient(900px 520px at 12% -8%, var(--ambient-a), transparent 70%),\n        radial-gradient(800px 600px at 105% 110%, var(--ambient-b), transparent 70%),\n        linear-gradient(var(--grid-line) 1px, transparent 1px) 0 0 / 48px 48px,\n        linear-gradient(90deg, var(--grid-line) 1px, transparent 1px) 0 0 / 48px 48px;\n      /* Grila se stinge spre margini: se simte, nu se vede. */\n      -webkit-mask-image: radial-gradient(ellipse 90% 75% at 50% 30%, #000 40%, transparent 100%);\n      mask-image: radial-gradient(ellipse 90% 75% at 50% 30%, #000 40%, transparent 100%);\n    }\n    .topbar, .container, .toast { position: relative; z-index: 1; }\n    .topbar { position: sticky; z-index: 40; }\n    .toast { position: fixed; z-index: 60; }\n\n    /* ---------- Bara de sus: sticlă mată ---------- */\n    .topbar {\n      background-color: var(--glass);\n      -webkit-backdrop-filter: saturate(160%) blur(16px);\n      backdrop-filter: saturate(160%) blur(16px);\n      border-bottom: 1px solid color-mix(in srgb, var(--color-border) 70%, transparent);\n    }\n    .brand-mark {\n      position: relative;\n      width: 38px;\n      height: 38px;\n      padding: 0;\n      border: 0;\n      background: none;\n      border-radius: 11px;\n      box-shadow: 0 6px 18px -6px rgba(16, 185, 129, 0.45);\n    }\n    .brand-logo { width: 38px; height: 38px; display: block; }\n    /* Punctul „viu” din colț: bate încet cât timp verificarea automată merge. */\n    .brand-live {\n      position: absolute;\n      right: -2px;\n      top: -2px;\n      width: 9px;\n      height: 9px;\n      border-radius: 50%;\n      background: var(--color-accent);\n      box-shadow: 0 0 0 2px var(--color-bg-canvas);\n    }\n    .brand-live::after {\n      content: \"\";\n      position: absolute;\n      inset: 0;\n      border-radius: 50%;\n      background: var(--color-accent);\n      animation: wm-ping 2.4s var(--ease-out) infinite;\n    }\n    [data-engine=\"off\"] .brand-live { background: var(--color-warn); }\n    [data-engine=\"off\"] .brand-live::after { animation: none; opacity: 0; }\n    .brand-title { font-size: 1.08rem; letter-spacing: -0.02em; }\n    .version-tag {\n      margin-left: 8px;\n      padding: 2px 7px;\n      border-radius: 999px;\n      font: 600 0.66rem var(--font-mono);\n      color: var(--color-accent);\n      background: var(--color-accent-soft);\n      vertical-align: 2px;\n    }\n\n    /* ---------- Tab-urile: control segmentat cu cursor care alunecă ----------\n     * Cursorul e un ::before mutat cu :has(). Fără JS: switchTab() schimbă doar aria-current. */\n    .nav-tabs {\n      position: relative;\n      isolation: isolate;\n      padding: 3px;\n      border-radius: 12px;\n      background: color-mix(in srgb, var(--color-bg-input) 80%, transparent);\n    }\n    .nav-tabs::before {\n      content: \"\";\n      position: absolute;\n      z-index: -1;\n      top: 3px;\n      bottom: 3px;\n      left: 3px;\n      width: calc(50% - 5px);\n      border-radius: 9px;\n      background: var(--color-bg-elevated);\n      box-shadow: var(--edge-light), 0 1px 3px rgba(0, 0, 0, 0.3), inset 0 0 0 1px var(--color-border-strong);\n      transition: transform 380ms var(--ease-spring);\n    }\n    .nav-tabs:has(#tab-config[aria-current=\"page\"])::before { transform: translateX(calc(100% + 4px)); }\n    .nav-tab {\n      flex: 1 1 0;\n      min-width: 112px;\n      border-radius: 9px;\n    }\n    /* Cursorul care alunecă cere :has(). Browserele fără el (Firefox < 121) păstrează\n       evidențierea clasică pe tab, deci nu ajung niciodată cu cursorul pe tab-ul greșit. */\n    .nav-tabs::before { display: none; }\n    @supports selector(:has(a)) {\n      .nav-tabs::before { display: block; }\n      .nav-tab[aria-current=\"page\"] { background: transparent; box-shadow: none; }\n    }\n\n    /* ---------- Butoane ---------- */\n    .btn {\n      border-radius: var(--radius-sm);\n      transition: background-color 160ms, border-color 160ms, color 160ms, box-shadow 220ms var(--ease-out), transform 120ms var(--ease-out);\n      box-shadow: var(--edge-light);\n    }\n    .btn:active:not(:disabled) { transform: scale(0.97); }\n    .btn-primary {\n      background-image: linear-gradient(180deg, rgba(255, 255, 255, 0.16), rgba(255, 255, 255, 0) 55%);\n      box-shadow: var(--edge-light), 0 6px 18px -8px rgba(16, 185, 129, 0.7);\n    }\n    .btn-primary:hover:not(:disabled) { box-shadow: var(--glow-accent); }\n    .btn-sm { border-radius: 9px; }\n\n    /* ---------- Carduri ---------- */\n    .card {\n      position: relative;\n      border-radius: var(--radius-lg);\n      background-image: var(--surface-sheen);\n      box-shadow: var(--edge-light), var(--shadow-card);\n      transition: border-color 240ms var(--ease-out);\n    }\n    .card:hover { border-color: var(--color-border-strong); }\n    .section-header { align-items: flex-start; }\n    .section-title { display: flex; align-items: center; gap: 10px; font-size: 1.02rem; letter-spacing: -0.015em; }\n\n    /* Iconițele din titluri stau într-o „plăcuță” mică, ca aplicațiile din Setările iOS. */\n    .wm-icon { width: 18px; height: 18px; flex: 0 0 auto; display: inline-block; vertical-align: middle; }\n    .section-title > .wm-icon {\n      width: 30px;\n      height: 30px;\n      padding: 6px;\n      border-radius: 9px;\n      color: var(--color-accent);\n      background: var(--color-accent-soft);\n      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-accent) 22%, transparent);\n    }\n\n    /* ---------- KPI ---------- */\n    .kpi-head { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; }\n    .kpi-head .kpi-label { margin: 0; }\n    .kpi-icon {\n      display: grid;\n      place-items: center;\n      width: 34px;\n      height: 34px;\n      border-radius: 10px;\n      color: var(--color-accent);\n      background: var(--color-accent-soft);\n      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-accent) 22%, transparent);\n    }\n    .kpi-icon svg { width: 18px; height: 18px; }\n    .kpi-grid .card:nth-child(3) .kpi-icon {\n      color: var(--color-info);\n      background: color-mix(in srgb, var(--color-info) 14%, transparent);\n      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-info) 25%, transparent);\n    }\n    .kpi-value { font-size: 2.1rem; letter-spacing: -0.035em; font-weight: 700; }\n    .kpi-label { letter-spacing: 0.08em; font-size: 0.72rem; }\n\n    /* ---------- Insigne de stare ---------- */\n    .badge { padding: 4px 10px 4px 8px; font-weight: 600; letter-spacing: 0.01em; }\n    .badge-icon { width: 13px; height: 13px; flex: 0 0 auto; }\n    /* „Funcționează” respiră încet. Un panou unde totul e verde trebuie totuși să pară viu. */\n    .target-card .badge-ok .badge-icon { animation: wm-breathe 3.2s ease-in-out infinite; }\n\n    /* ---------- Cardurile de site ---------- */\n    .target-card {\n      border-radius: var(--radius-lg);\n      background-image: var(--surface-sheen);\n      transition: transform 260ms var(--ease-out), border-color 240ms, box-shadow 260ms var(--ease-out);\n    }\n    .target-card:hover { transform: translateY(-2px); border-color: var(--color-border-strong); }\n    .target-metrics { border-radius: 12px; }\n\n    /* ---------- Comutatoare iOS ----------\n     * Un checkbox real (tastatură, cititor de ecran, form.reset() funcționează), îmbrăcat ca switch.\n     * role=\"switch\" e pus în markup: cititorul de ecran spune „pornit / oprit”, nu „bifat”. */\n    .switch-item input[type=\"checkbox\"] {\n      -webkit-appearance: none;\n      appearance: none;\n      position: relative;\n      flex: 0 0 auto;\n      width: var(--switch-w);\n      height: var(--switch-h);\n      margin: 0;\n      border-radius: 999px;\n      background: var(--switch-off);\n      box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.12);\n      cursor: pointer;\n      transition: background-color 260ms var(--ease-out), box-shadow 260ms var(--ease-out);\n    }\n    .switch-item input[type=\"checkbox\"]::before {\n      content: \"\";\n      position: absolute;\n      top: 2px;\n      left: 2px;\n      width: var(--switch-knob);\n      height: var(--switch-knob);\n      border-radius: 50%;\n      background: var(--knob);\n      box-shadow: 0 3px 8px rgba(0, 0, 0, 0.28), 0 1px 1px rgba(0, 0, 0, 0.16);\n      transition: transform 340ms var(--ease-spring), width 200ms var(--ease-out);\n    }\n    /* Ca pe iPhone: cât ții degetul apăsat, bila se lățește spre direcția în care va pleca. */\n    .switch-item input[type=\"checkbox\"]:active::before { width: calc(var(--switch-knob) + 6px); }\n    .switch-item input[type=\"checkbox\"]:checked {\n      background: var(--color-accent);\n      box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.06), 0 0 18px -4px color-mix(in srgb, var(--color-accent) 70%, transparent);\n    }\n    .switch-item input[type=\"checkbox\"]:checked::before { transform: translateX(calc(var(--switch-w) - var(--switch-knob) - 4px)); }\n    .switch-item input[type=\"checkbox\"]:checked:active::before { transform: translateX(calc(var(--switch-w) - var(--switch-knob) - 10px)); }\n    .switch-item input[type=\"checkbox\"]:focus-visible { outline: 2px solid var(--color-focus-ring); outline-offset: 3px; }\n    .switch-item input[type=\"checkbox\"]:disabled { opacity: 0.45; cursor: not-allowed; }\n\n    /* Lista de comutatoare = „inset grouped list” din Setările iOS: rânduri cu linii subțiri între ele. */\n    .switch-list { gap: 0; padding: 0 14px; border-radius: 14px; }\n    .switch-item { min-height: 54px; padding: 10px 0; font-size: 0.9rem; }\n    .switch-item + .switch-item { border-top: 1px solid var(--color-border); }\n\n    /* ---------- Câmpuri ---------- */\n    .input, .textarea, select.input {\n      border-radius: var(--radius-sm);\n      transition: border-color 160ms, box-shadow 220ms var(--ease-out), background-color 160ms;\n    }\n    .input:focus, .textarea:focus {\n      border-color: var(--color-accent);\n      box-shadow: 0 0 0 4px color-mix(in srgb, var(--color-accent) 18%, transparent);\n      outline: none;\n    }\n\n    /* ---------- Filtre grafic și tabel ---------- */\n    .pill-btn { transition: background-color 160ms, border-color 160ms, color 160ms, transform 120ms var(--ease-out); }\n    .pill-btn:active { transform: scale(0.96); }\n    .chart-shell { border-radius: 14px; }\n    .table-wrap { border-radius: 14px; }\n\n    /* ---------- Webhook custom ---------- */\n    .cw-url-row { display: grid; grid-template-columns: 112px minmax(0, 1fr); gap: 10px; }\n    .cw-header-row { display: grid; grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr); gap: 10px; }\n    .cw-fields { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }\n    .cw-chip {\n      min-height: 28px;\n      padding: 4px 10px;\n      border-radius: 999px;\n      font: 500 0.74rem var(--font-mono);\n      color: var(--color-info);\n      background: color-mix(in srgb, var(--color-info) 9%, transparent);\n      border-color: color-mix(in srgb, var(--color-info) 26%, transparent);\n      box-shadow: none;\n    }\n    .cw-chip:hover:not(:disabled) { border-color: var(--color-info); }\n    .cw-advanced {\n      border: 1px solid var(--color-border);\n      border-radius: 14px;\n      padding: 12px 14px;\n      background: var(--color-bg-input);\n    }\n    .cw-advanced summary {\n      cursor: pointer;\n      font-weight: 600;\n      font-size: 0.86rem;\n      color: var(--color-text-secondary);\n      list-style: none;\n      display: flex;\n      align-items: center;\n      gap: 8px;\n    }\n    .cw-advanced summary::-webkit-details-marker { display: none; }\n    .cw-advanced summary::before {\n      content: \"\";\n      width: 7px;\n      height: 7px;\n      border-right: 2px solid currentColor;\n      border-bottom: 2px solid currentColor;\n      transform: rotate(-45deg);\n      transition: transform 240ms var(--ease-spring);\n    }\n    .cw-advanced[open] summary::before { transform: rotate(45deg); }\n    .cw-body { min-height: 120px; resize: vertical; }\n\n    /* Lista de webhook-uri custom: fiecare e o „foaie” mai joasă în card, numerotată ca pașii. */\n    .cw-list { gap: 14px; margin-top: 4px; }\n    .cw-item {\n      gap: 14px;\n      padding: 16px;\n      border-radius: 16px;\n      border: 1px solid var(--color-border);\n      background: color-mix(in srgb, var(--color-bg-input) 60%, transparent);\n      animation: wm-enter 360ms var(--ease-out) both;\n    }\n    .cw-item[data-dirty=\"1\"] { border-color: color-mix(in srgb, var(--color-warn) 45%, var(--color-border)); }\n    .cw-item-head { display: flex; align-items: center; gap: 10px; }\n    .cw-item-num {\n      flex: 0 0 auto;\n      display: grid;\n      place-items: center;\n      width: 26px;\n      height: 26px;\n      border-radius: 50%;\n      font: 700 0.76rem var(--font-mono);\n      color: var(--color-info);\n      box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--color-info) 50%, transparent);\n    }\n    .cw-label { flex: 1 1 auto; min-width: 0; font-weight: 600; }\n    .cw-item-head .badge { white-space: nowrap; flex: 0 0 auto; }\n    .cw-actions { display: flex; gap: 10px; flex-wrap: wrap; }\n    .btn-ghost-danger {\n      margin-left: auto;\n      color: var(--color-danger);\n      background: transparent;\n      border-color: transparent;\n      box-shadow: none;\n    }\n    .btn-ghost-danger:hover:not(:disabled) { background: color-mix(in srgb, var(--color-danger) 10%, transparent); border-color: color-mix(in srgb, var(--color-danger) 35%, transparent); }\n    .cw-add {\n      width: 100%;\n      min-height: 46px;\n      border-style: dashed;\n      border-width: 1.5px;\n      color: var(--color-accent);\n      background: transparent;\n      box-shadow: none;\n    }\n    .cw-add:hover:not(:disabled) { background: var(--color-accent-soft); border-color: var(--color-accent); }\n    .cw-empty { text-align: center; padding: 8px 0; }\n\n    /* ---------- Toast: plutește de jos, din sticlă ---------- */\n    .toast {\n      border-radius: 14px;\n      background-color: var(--glass);\n      -webkit-backdrop-filter: saturate(160%) blur(16px);\n      backdrop-filter: saturate(160%) blur(16px);\n      box-shadow: var(--shadow-float);\n      animation: wm-rise 420ms var(--ease-spring);\n    }\n\n    /* ---------- Intrarea ----------\n     * O singură dată, la încărcare: cardurile urcă 8 px, decalat. Fără bucle, fără scroll-jacking. */\n    .kpi-grid > .card, .view-panel .stack-col > .card, .view-panel .stack-col > section {\n      animation: wm-enter 620ms var(--ease-out) both;\n    }\n    .kpi-grid > .card:nth-child(2) { animation-delay: 50ms; }\n    .kpi-grid > .card:nth-child(3) { animation-delay: 100ms; }\n    .kpi-grid > .card:nth-child(4) { animation-delay: 150ms; }\n    .view-panel .stack-col > :nth-child(2) { animation-delay: 180ms; }\n    .view-panel .stack-col > :nth-child(3) { animation-delay: 240ms; }\n    .view-panel .stack-col > :nth-child(n+4) { animation-delay: 300ms; }\n\n    @keyframes wm-enter { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }\n    @keyframes wm-rise { from { opacity: 0; transform: translateY(14px) scale(0.98); } to { opacity: 1; transform: none; } }\n    @keyframes wm-ping { 0% { transform: scale(1); opacity: 0.7; } 80%, 100% { transform: scale(2.6); opacity: 0; } }\n    @keyframes wm-breathe { 0%, 100% { opacity: 1; } 50% { opacity: 0.55; } }\n\n    /* ===================================================================================\n     * v6.2 — ordinea logică și „momentul” de la deschidere\n     * =================================================================================== */\n\n    /* ---------- Hero: starea într-o frază ----------\n     * Culoarea vine dintr-o singură variabilă (--hero-c), schimbată de data-state. Radarul, inelele,\n     * marginea și haloul o moștenesc toate: o stare nouă = o linie de CSS. */\n    .hero {\n      --hero-c: var(--color-accent);\n      position: relative;\n      display: flex;\n      align-items: center;\n      gap: 22px;\n      padding: 22px 26px;\n      border-radius: 24px;\n      border: 1px solid color-mix(in srgb, var(--hero-c) 30%, var(--color-border));\n      background:\n        radial-gradient(520px 220px at 0% 50%, color-mix(in srgb, var(--hero-c) 16%, transparent), transparent 70%),\n        var(--surface-sheen),\n        var(--color-bg-surface);\n      box-shadow: var(--edge-light), var(--shadow-card);\n      overflow: hidden;\n      animation: wm-enter 620ms var(--ease-out) both;\n    }\n    .hero[data-state=\"bad\"] { --hero-c: var(--color-danger); }\n    .hero[data-state=\"idle\"], .hero[data-state=\"empty\"] { --hero-c: var(--color-warn); }\n    .hero-radar {\n      position: relative;\n      flex: 0 0 auto;\n      display: grid;\n      place-items: center;\n      width: 64px;\n      height: 64px;\n      border-radius: 50%;\n      color: var(--hero-c);\n      background: color-mix(in srgb, var(--hero-c) 14%, transparent);\n      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--hero-c) 35%, transparent), 0 0 32px -6px color-mix(in srgb, var(--hero-c) 60%, transparent);\n    }\n    .hero-glyph { width: 30px; height: 30px; }\n    .hero-ring {\n      position: absolute;\n      inset: 0;\n      border-radius: 50%;\n      border: 1.5px solid var(--hero-c);\n      opacity: 0;\n      animation: wm-radar 3s var(--ease-out) infinite;\n    }\n    .hero-ring + .hero-ring { animation-delay: 1.5s; }\n    /* Când totul e oprit sau gol, radarul nu „scanează”: n-ar fi adevărat. */\n    .hero[data-state=\"idle\"] .hero-ring, .hero[data-state=\"empty\"] .hero-ring { animation: none; }\n    .hero[data-state=\"bad\"] .hero-ring { animation-duration: 1.6s; }\n    .hero-title { margin: 0; font-size: clamp(1.25rem, 1rem + 1.2vw, 1.7rem); font-weight: 700; letter-spacing: -0.03em; line-height: 1.15; }\n    .hero-sub { margin: 6px 0 0; color: var(--color-text-secondary); font-size: 0.9rem; font-variant-numeric: tabular-nums; }\n\n    /* ---------- Graficul ---------- */\n    .chart-line { filter: drop-shadow(0 4px 10px color-mix(in srgb, var(--color-accent) 35%, transparent)); }\n    .chart-now { transform-box: fill-box; transform-origin: center; animation: wm-now 2.4s ease-out infinite; }\n\n    /* ---------- Setări: navigare + grupe numerotate ---------- */\n    #panel-config { display: flex; flex-direction: column; gap: 34px; }\n    .cfg-nav {\n      position: sticky;\n      top: 76px;\n      z-index: 20;\n      display: flex;\n      gap: 4px;\n      align-self: center;\n      padding: 4px;\n      border-radius: 999px;\n      background: var(--glass);\n      -webkit-backdrop-filter: saturate(160%) blur(16px);\n      backdrop-filter: saturate(160%) blur(16px);\n      border: 1px solid var(--color-border);\n      box-shadow: var(--shadow-float);\n      overflow-x: auto;\n      scrollbar-width: none;\n      max-width: 100%;\n    }\n    .cfg-nav::-webkit-scrollbar { display: none; }\n    .cfg-nav a {\n      flex: 0 0 auto;\n      padding: 7px 14px;\n      border-radius: 999px;\n      font-size: 0.82rem;\n      font-weight: 600;\n      color: var(--color-text-secondary);\n      text-decoration: none;\n      transition: background-color 200ms var(--ease-out), color 200ms;\n    }\n    .cfg-nav a:hover { color: var(--color-text-primary); }\n    .cfg-nav a[aria-current] { color: var(--color-accent); background: var(--color-accent-soft); }\n    .cfg-nav a:focus-visible { outline: 2px solid var(--color-focus-ring); outline-offset: 2px; }\n\n    .cfg-group { position: relative; scroll-margin-top: 140px; }\n    .cfg-group-head { display: flex; align-items: flex-start; gap: 14px; margin: 0 0 16px 2px; }\n    /* Pașii 1–5 legați printr-o linie: setările se citesc ca un traseu, nu ca o grămadă. */\n    .cfg-step {\n      position: relative;\n      flex: 0 0 auto;\n      display: grid;\n      place-items: center;\n      width: 30px;\n      height: 30px;\n      border-radius: 50%;\n      font: 700 0.82rem var(--font-mono);\n      color: var(--color-accent);\n      background: var(--color-bg-canvas);\n      box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--color-accent) 55%, transparent), 0 0 18px -6px var(--color-accent);\n    }\n    .cfg-group:not(:last-of-type) .cfg-step::after {\n      content: \"\";\n      position: absolute;\n      top: 34px;\n      left: 50%;\n      width: 1.5px;\n      height: 26px;\n      transform: translateX(-50%);\n      background: linear-gradient(var(--color-accent), transparent);\n      opacity: 0.45;\n    }\n    .cfg-group-title { margin: 3px 0 0; font-size: 1.18rem; font-weight: 700; letter-spacing: -0.02em; }\n    .cfg-group-desc { margin: 3px 0 0; color: var(--color-text-secondary); font-size: 0.88rem; }\n\n    .cfg-pair { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 18px; align-items: start; }\n    .cfg-single { display: grid; }\n    /* Un card singur pe toată lățimea: butonul nu se lățește după el. Un buton roșu de 900 px țipă. */\n    .cfg-single .card .btn { align-self: flex-start; width: auto; }\n    /* Zidărie fără JavaScript: coloane CSS. Ordinea de citire rămâne cea logică, sus-jos, stânga-dreapta. */\n    .cfg-masonry { column-count: 2; column-gap: 18px; }\n    .cfg-masonry > .card { break-inside: avoid; margin: 0 0 18px; }\n    .cfg-masonry > .card:last-child { margin-bottom: 0; }\n    .cfg-group .card { animation: none; }\n    .card > .section-header .section-title { font-size: 1rem; }\n\n    /* Discord: ID-urile sunt lungi, câmpul de mențiune stă lângă alegere. */\n    .dc-mention-row { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }\n    .dc-dup { color: var(--color-warn); }\n\n    @keyframes wm-radar { 0% { transform: scale(1); opacity: 0.6; } 100% { transform: scale(1.9); opacity: 0; } }\n    @keyframes wm-now { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }\n\n    @media (max-width: 980px) {\n      .cfg-pair { grid-template-columns: 1fr; }\n      .cfg-masonry { column-count: 1; }\n    }\n\n    @media (max-width: 640px) {\n      /* Pe telefon bara de sus are trei rânduri: lipită sus ar mânca un sfert din ecran. Aici defilează. */\n      .topbar { position: relative; }\n      .nav-tabs { width: 100%; order: 3; }\n      .nav-tab { min-width: 0; }\n      /* KPI-urile în 2×2: cele patru cifre importante încap într-un singur ecran. */\n      .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }\n      .kpi-grid .card { padding: 14px; }\n      .kpi-head { margin-bottom: 10px; gap: 8px; }\n      .kpi-icon { width: 28px; height: 28px; border-radius: 8px; }\n      .kpi-icon svg { width: 15px; height: 15px; }\n      .kpi-label { font-size: 0.62rem; letter-spacing: 0.06em; }\n      .kpi-value { font-size: 1.45rem; }\n      .kpi-meta { font-size: 0.72rem; }\n      .cw-url-row, .cw-header-row, .dc-mention-row { grid-template-columns: 1fr; }\n      .hero { padding: 16px 18px; gap: 14px; border-radius: 20px; }\n      .hero-radar { width: 48px; height: 48px; }\n      .hero-glyph { width: 22px; height: 22px; }\n      .cfg-nav { top: 8px; align-self: stretch; justify-content: space-between; gap: 0; }\n      /* Toate cele cinci încap pe 360 px: un meniu ascuns după margine e un meniu pe care nu-l găsește nimeni. */\n      .cfg-nav a { padding: 7px 8px; font-size: 0.74rem; }\n      .cfg-group { scroll-margin-top: 70px; }\n    }\n\n    /* Mișcarea e decor. Cine a cerut-o oprită din sistem o primește oprită complet. */\n    @media (prefers-reduced-motion: reduce) {\n      *, *::before, *::after { animation: none !important; transition: none !important; }\n    }\n      /* Setările de verificare din „Când verifică”: radio-urile pe un rând, cifrele alături, pe telefon una sub alta. */\n    .mon-form { margin-top: 6px; padding-top: 16px; border-top: 1px solid var(--color-border); }\n    .mon-choices { border: 0; margin: 0; padding: 0; min-width: 0; display: flex; flex-direction: column; gap: 8px; }\n    .mon-radios { display: flex; flex-wrap: wrap; gap: 8px; }\n    .mon-radio {\n      display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 6px 14px;\n      border: 1px solid var(--color-border); border-radius: 999px; cursor: pointer;\n      color: var(--color-text-primary); background: var(--color-bg-input);\n    }\n    .mon-radio input { width: 18px; height: 18px; margin: 0; accent-color: var(--color-accent); }\n    .mon-radio:has(input:checked) { border-color: var(--color-accent); background: var(--color-accent-soft); }\n    .mon-radio:has(input:focus-visible) { outline: 3px solid var(--color-accent); outline-offset: 2px; }\n    .mon-numbers { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }\n    @media (max-width: 640px) { .mon-numbers { grid-template-columns: 1fr; } }\n    /* Cerința de cont Workspace se vede înainte de comutator: nu afli abia după ce n-ai găsit butonul în Chat. */\n    .gc-workspace { margin: 0; padding: 10px 12px; border-left: 3px solid var(--color-warn); background: var(--color-warn-soft); border-radius: 8px; color: var(--color-text-primary); }\n\n    /* Serviciu oprit și strâns: rămân titlul, insigna și butonul care îl deschide. */\n    .card.is-folded > :not(.section-header) { display: none; }\n    .card.is-folded .section-desc { display: none; }\n    .card.is-folded { padding-top: 14px; padding-bottom: 14px; gap: 0; }\n    .card.is-folded > .section-header { margin-bottom: 0; align-items: center; }\n    .card > .section-header { flex-wrap: wrap; }\n    .fold-btn { margin-left: auto; }\n    .collapse-switch { margin: 0 0 18px; }\n    .fold-hint { display: block; margin-top: 2px; }\n    .brand-by { display: inline-block; font-size: 0.75rem; color: var(--color-text-secondary); text-decoration: none; }\n    .brand-by:hover, .brand-by:focus-visible { color: var(--color-accent); text-decoration: underline; }\n    /* Despre autor: o frază la vedere, restul după buton. */\n    .about-card { display: flex; flex-direction: column; gap: 10px; }\n    .about-brand { margin: 0; font-weight: 600; color: var(--color-text-primary); }\n    .about-lead, .about-more p { margin: 0; color: var(--color-text-secondary); line-height: 1.6; }\n    .about-more { display: flex; flex-direction: column; gap: 10px; }\n    .about-more[hidden] { display: none; }\n    .about-motto { font-style: italic; }\n    .about-card a { color: var(--color-accent); }\n    .about-toggle { align-self: flex-start; }\n\n    /* Text doar pentru cititorul de ecran: există în pagină, dar nu ocupă loc pe ecran. */\n    .sr-only {\n      position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;\n      overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; border: 0;\n    }\n</style>\n</head>\n<body>\n  <!-- ui/Icons — generat de tools/build-brand.py. Nu edita de mână: editează ICON_DEFS acolo.\n     Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com) -->\n<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"0\" height=\"0\" style=\"position:absolute;width:0;height:0;overflow:hidden\" aria-hidden=\"true\" focusable=\"false\">\n    <symbol id=\"i-brand\" viewBox=\"0 0 512 512\"><rect x=\"18\" y=\"18\" width=\"476\" height=\"476\" rx=\"76\" style=\"fill:var(--brand-tile,#0B0E14);stroke:var(--brand-tile-edge,#242E42)\" stroke-width=\"12\"/><path d=\"M92 178l32 157 34-112 34 112 32-157M256 178v157m0-157 75 103 75-103v157\" fill=\"none\" style=\"stroke:var(--color-accent,#10B981)\" stroke-width=\"28\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M75 405h95l28-38 34 68 42-82 29 52h134\" fill=\"none\" style=\"stroke:var(--color-accent,#10B981)\" stroke-width=\"12\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></symbol>\n    <symbol id=\"i-online\" viewBox=\"0 0 64 64\"><g fill=\"none\" stroke=\"currentColor\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"32\" cy=\"32\" r=\"22\"/><path d=\"m20 32 8 8 17-18\"/></g></symbol>\n    <symbol id=\"i-offline\" viewBox=\"0 0 64 64\"><g fill=\"none\" stroke=\"currentColor\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"32\" cy=\"32\" r=\"22\"/><path d=\"m23 23 18 18m0-18L23 41\"/></g></symbol>\n    <symbol id=\"i-warning\" viewBox=\"0 0 64 64\"><g fill=\"none\" stroke=\"currentColor\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M32 8 58 54H6Z\"/><path d=\"M32 24v14m0 7v1\"/></g></symbol>\n    <symbol id=\"i-shield\" viewBox=\"0 0 64 64\"><g fill=\"none\" stroke=\"currentColor\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M32 6 54 15v17c0 14-9 23-22 30C19 55 10 46 10 32V15Z\"/><path d=\"m21 32 8 8 15-17\"/></g></symbol>\n    <symbol id=\"i-latency\" viewBox=\"0 0 64 64\"><g fill=\"none\" stroke=\"currentColor\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M6 35h12l8-18 12 34 8-16h10\"/></g></symbol>\n    <symbol id=\"i-timer\" viewBox=\"0 0 64 64\"><g fill=\"none\" stroke=\"currentColor\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"32\" cy=\"35\" r=\"22\"/><path d=\"M32 13V6m-8 0h16m-8 16v14l10 6\"/></g></symbol>\n    <symbol id=\"i-bell\" viewBox=\"0 0 64 64\"><g fill=\"none\" stroke=\"currentColor\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M14 45h36l-5-7V27a13 13 0 0 0-26 0v11Z\"/><path d=\"M26 52a7 7 0 0 0 12 0\"/></g></symbol>\n    <symbol id=\"i-telegram\" viewBox=\"0 0 64 64\"><g fill=\"none\" stroke=\"currentColor\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"m7 29 49-20-13 47-14-15-9 9 2-17Z\"/><path d=\"m22 33 34-24\"/></g></symbol>\n    <symbol id=\"i-sheets\" viewBox=\"0 0 64 64\"><g fill=\"none\" stroke=\"currentColor\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M15 7h25l12 12v39H15Z\"/><path d=\"M40 7v13h12M15 29h37M15 41h37M28 29v29M41 29v29\"/></g></symbol>\n    <symbol id=\"i-json\" viewBox=\"0 0 64 64\"><g fill=\"none\" stroke=\"currentColor\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M24 10c-9 0-9 7-9 13v5c0 5-3 7-8 7 5 0 8 2 8 7v5c0 6 0 13 9 13m16-50c9 0 9 7 9 13v5c0 5 3 7 8 7-5 0-8 2-8 7v5c0 6 0 13-9 13\"/></g></symbol>\n    <symbol id=\"i-document\" viewBox=\"0 0 64 64\"><g fill=\"none\" stroke=\"currentColor\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"10\" y=\"9\" width=\"44\" height=\"46\" rx=\"5\"/><path d=\"M18 22h28M18 32h20M18 42h24\"/></g></symbol>\n    <symbol id=\"i-mail\" viewBox=\"0 0 64 64\"><g fill=\"none\" stroke=\"currentColor\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"7\" y=\"14\" width=\"50\" height=\"36\" rx=\"5\"/><path d=\"m9 18 23 18 23-18\"/></g></symbol>\n    <symbol id=\"i-calendar\" viewBox=\"0 0 64 64\"><g fill=\"none\" stroke=\"currentColor\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"8\" y=\"12\" width=\"48\" height=\"44\" rx=\"6\"/><path d=\"M8 26h48M21 6v12M43 6v12\"/><path d=\"m24 42 6 6 11-12\"/></g></symbol>\n    <symbol id=\"i-webhook\" viewBox=\"0 0 64 64\"><g fill=\"none\" stroke=\"currentColor\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"18\" cy=\"46\" r=\"7\"/><circle cx=\"46\" cy=\"46\" r=\"7\"/><circle cx=\"32\" cy=\"18\" r=\"7\"/><path d=\"M28 24 21 39m15-15 7 15M25 46h14\"/></g></symbol>\n    <symbol id=\"i-pulse\" viewBox=\"0 0 64 64\"><g fill=\"none\" stroke=\"currentColor\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 34h12l5-10 7 22 8-30 6 18h18\"/></g></symbol>\n    <symbol id=\"i-chat\" viewBox=\"0 0 64 64\"><g fill=\"none\" stroke=\"currentColor\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M10 14h44a4 4 0 0 1 4 4v24a4 4 0 0 1-4 4H30l-12 10v-10h-8a4 4 0 0 1-4-4V18a4 4 0 0 1 4-4Z\"/><path d=\"M24 30h1m14 0h1\"/></g></symbol>\n    <symbol id=\"i-arrow\" viewBox=\"0 0 64 64\"><g fill=\"none\" stroke=\"currentColor\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M14 32h36m-14-14 14 14-14 14\"/></g></symbol>\n    <symbol id=\"i-settings\" viewBox=\"0 0 64 64\"><g fill=\"none\" stroke=\"currentColor\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"32\" cy=\"32\" r=\"8\"/><path d=\"M32 6v8m0 36v8M6 32h8m36 0h8M13.6 13.6l5.7 5.7m25.4 25.4 5.7 5.7m0-36.8-5.7 5.7M19.3 44.7l-5.7 5.7\"/></g></symbol>\n</svg>\n  <div class=\"wm-ambient\" aria-hidden=\"true\"></div>\n  <header class=\"topbar\">\n    <div class=\"topbar-inner\">\n      <div class=\"brand-group\">\n        <div class=\"brand-mark\" aria-hidden=\"true\">\n          <svg class=\"brand-logo\" viewBox=\"0 0 512 512\"><use href=\"#i-brand\"></use></svg>\n          <span class=\"brand-live\"></span>\n        </div>\n        <div>\n          <h1 class=\"brand-title\">Website Monitor<span class=\"version-tag\" id=\"app-version\"></span></h1>\n          <a class=\"brand-by\" href=\"https://z3r001.github.io/\" target=\"_blank\" rel=\"noopener noreferrer\">by z3r001.github.io</a>\n          <div class=\"brand-sub\" id=\"server-clock\" data-i18n=\"ui.loading\">Loading...</div>\n        </div>\n      </div>\n\n      <nav class=\"nav-tabs\" data-i18n-aria=\"ui.navAria\" aria-label=\"Main sections\">\n        <button type=\"button\" class=\"nav-tab\" id=\"tab-dashboard\" aria-current=\"page\" aria-controls=\"panel-dashboard\" data-i18n=\"ui.tab.dashboard\">Dashboard</button>\n        <button type=\"button\" class=\"nav-tab\" id=\"tab-config\" aria-controls=\"panel-config\" data-i18n=\"ui.tab.settings\">Settings</button>\n      </nav>\n\n      <div class=\"actions-group\">\n        <label class=\"lang-picker\">\n          <svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" width=\"16\" height=\"16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18\"/></svg>\n          <select id=\"lang-select\" data-i18n-aria=\"ui.lang.aria\" aria-label=\"Language\"></select>\n        </label>\n        <button type=\"button\" class=\"btn btn-sm\" id=\"btn-auto-refresh\" aria-pressed=\"false\" data-i18n-title=\"ui.auto.title\" title=\"The dashboard refreshes itself every minute\" data-i18n=\"ui.auto.off\">Auto: off</button>\n        <button type=\"button\" class=\"btn btn-sm\" id=\"btn-theme\" data-i18n=\"ui.theme.dark\">Theme: dark</button>\n        <button type=\"button\" class=\"btn btn-sm\" id=\"btn-refresh\" data-i18n=\"ui.refresh\">Refresh</button>\n        <button type=\"button\" class=\"btn btn-primary\" id=\"btn-run-now\" data-i18n=\"ui.runNow\">Check now</button>\n      </div>\n    </div>\n  </header>\n\n  <main class=\"container\">\n    <!-- PANOU -->\n    <section id=\"panel-dashboard\" class=\"view-panel\" aria-labelledby=\"tab-dashboard\">\n      <div class=\"stack-col\">\n        <!-- Starea într-o frază: primul lucru pe care îl vezi. Restul panoului e dovada. -->\n        <section class=\"hero\" id=\"hero\" data-state=\"idle\" aria-live=\"polite\" aria-labelledby=\"hero-title\">\n          <div class=\"hero-radar\" aria-hidden=\"true\">\n            <span class=\"hero-ring\"></span><span class=\"hero-ring\"></span>\n            <svg class=\"hero-glyph\"><use id=\"hero-glyph\" href=\"#i-pulse\"></use></svg>\n          </div>\n          <div class=\"hero-text\">\n            <h2 class=\"hero-title\" id=\"hero-title\" data-i18n=\"ui.loading\">Loading...</h2>\n            <p class=\"hero-sub\" id=\"hero-sub\"></p>\n          </div>\n        </section>\n\n        <div class=\"kpi-grid\">\n          <article class=\"card\">\n            <div class=\"kpi-head\"><span class=\"kpi-icon\" aria-hidden=\"true\"><svg><use href=\"#i-shield\"></use></svg></span><div class=\"kpi-label\" data-i18n=\"kpi.uptime.label\">Availability · 7 days</div></div>\n            <div class=\"kpi-value tabular\" id=\"kpi-uptime\">--%</div>\n            <div class=\"kpi-meta\" id=\"kpi-uptime-meta\" data-i18n=\"kpi.uptime.meta0\">All active sites</div>\n          </article>\n          <article class=\"card\">\n            <div class=\"kpi-head\"><span class=\"kpi-icon\" aria-hidden=\"true\"><svg><use href=\"#i-online\"></use></svg></span><div class=\"kpi-label\" data-i18n=\"kpi.online.label\">Sites working</div></div>\n            <div class=\"kpi-value tabular\" id=\"kpi-online\">- / -</div>\n            <div class=\"kpi-meta\" id=\"kpi-online-meta\" data-i18n=\"ui.loading\">Loading...</div>\n          </article>\n          <article class=\"card\">\n            <div class=\"kpi-head\"><span class=\"kpi-icon\" aria-hidden=\"true\"><svg><use href=\"#i-latency\"></use></svg></span><div class=\"kpi-label\" data-i18n=\"kpi.lat.label\">Average response time</div></div>\n            <div class=\"kpi-value tabular\" id=\"kpi-latency\">-- ms</div>\n            <div class=\"kpi-meta\" id=\"kpi-latency-meta\" data-i18n=\"kpi.lat.meta0\">How long a visitor waits for the first byte</div>\n          </article>\n          <article class=\"card\">\n            <div class=\"kpi-head\"><span class=\"kpi-icon\" aria-hidden=\"true\"><svg><use href=\"#i-timer\"></use></svg></span><div class=\"kpi-label\" data-i18n=\"kpi.eng.label\">Automatic checking</div></div>\n            <div class=\"kpi-value\" id=\"kpi-engine-status\" style=\"font-size:1.25rem;\">--</div>\n            <div class=\"kpi-meta\" id=\"kpi-engine-meta\" data-i18n=\"ui.loading\">Loading...</div>\n          </article>\n        </div>\n\n        <section>\n          <div class=\"section-header\">\n            <div>\n              <h2 class=\"section-title\"><svg class=\"wm-icon\" aria-hidden=\"true\"><use href=\"#i-online\"></use></svg><span data-i18n=\"sites.title\">Your sites</span></h2>\n              <p class=\"section-desc\" data-i18n=\"sites.desc\">How each site is doing right now.</p>\n            </div>\n            <button type=\"button\" class=\"btn btn-sm\" id=\"btn-jump-add\" data-i18n=\"sites.add\">+ Add site</button>\n          </div>\n          <div class=\"targets-grid\" id=\"targets-cards-grid\"></div>\n        </section>\n\n        <article class=\"card\">\n          <div class=\"section-header\">\n            <div>\n              <h2 class=\"section-title\"><svg class=\"wm-icon\" aria-hidden=\"true\"><use href=\"#i-latency\"></use></svg><span data-i18n=\"chart.title\">Response time, check by check</span></h2>\n              <p class=\"section-desc\" data-i18n=\"chart.desc\">Hover or tap the chart.</p>\n            </div>\n            <div class=\"pill-group\" id=\"chart-filter-pills\" role=\"group\" data-i18n-aria=\"chart.filterAria\" aria-label=\"Filter the chart by site\"></div>\n          </div>\n          <div class=\"chart-shell\" id=\"chart-shell\">\n            <svg class=\"chart-svg\" id=\"latency-svg\" viewBox=\"0 0 920 250\" preserveAspectRatio=\"none\" role=\"img\" data-i18n-aria=\"chart.aria\" aria-label=\"Response time chart\" aria-describedby=\"chart-summary\"></svg>\n            <p class=\"sr-only\" id=\"chart-summary\"></p>\n            <div class=\"chart-tooltip\" id=\"chart-tooltip\" hidden></div>\n          </div>\n        </article>\n\n        <article class=\"card\">\n          <div class=\"section-header\">\n            <div>\n              <h2 class=\"section-title\"><svg class=\"wm-icon\" aria-hidden=\"true\"><use href=\"#i-sheets\"></use></svg><span data-i18n=\"log.title\">Latest checks</span></h2>\n              <p class=\"section-desc\" data-i18n=\"log.desc\">The latest 30 rows from the spreadsheet.</p>\n            </div>\n          </div>\n          <div class=\"table-wrap\">\n            <table>\n              <thead>\n                <tr>\n                  <th scope=\"col\" data-i18n=\"log.h.when\">When</th>\n                  <th scope=\"col\" data-i18n=\"log.h.site\">Site</th>\n                  <th scope=\"col\" data-i18n=\"log.h.status\">Status</th>\n                  <th scope=\"col\" data-i18n=\"log.h.code\">Code</th>\n                  <th scope=\"col\" data-i18n=\"log.h.resp\">Response</th>\n                  <th scope=\"col\" data-i18n=\"log.h.what\">What happened</th>\n                  <th scope=\"col\" data-i18n=\"log.h.alert\">Alert</th>\n                </tr>\n              </thead>\n              <tbody id=\"audit-table-body\"></tbody>\n            </table>\n          </div>\n        </article>\n\n        <!-- Subsol discret: mulțumirea stă aici, nu în fața graficelor. Cardul mare e în Setări. -->\n        <footer class=\"made-with\">\n          <span class=\"made-with-text\" data-i18n=\"don.made\">Made with care in Tulcea, Romania</span>\n          <a class=\"made-with-link\" id=\"footer-donate\" href=\"https://www.paypal.com/donate/?hosted_button_id=N8EEJ3QKF86NC\" target=\"_blank\" rel=\"noopener noreferrer\">\n            <svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" width=\"14\" height=\"14\"><path fill=\"currentColor\" d=\"M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.6 1.1 4.4 2.6h1.8c.8-1.5 2.3-2.6 4.4-2.6 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z\"/></svg>\n            <span data-i18n=\"don.btn\">Donate with PayPal</span>\n          </a>\n        </footer>\n      </div>\n    </section>\n\n    <!-- SETĂRI -->\n    <section id=\"panel-config\" class=\"view-panel\" aria-labelledby=\"tab-config\" hidden>\n      <nav class=\"cfg-nav\" aria-label=\"Settings sections\" data-i18n-aria=\"grp.nav\">\n        <a href=\"#grp-sites\" data-i18n=\"grp.sites\">Sites</a>\n        <a href=\"#grp-when\" data-i18n=\"grp.when\">Checking</a>\n        <a href=\"#grp-alerts\" data-i18n=\"grp.alerts\">Alerts</a>\n        <a href=\"#grp-history\" data-i18n=\"grp.history\">History</a>\n        <a href=\"#grp-care\" data-i18n=\"grp.care\">Maintenance</a>\n      </nav>\n      <section class=\"cfg-group\" id=\"grp-sites\" aria-labelledby=\"grp-sites-h\">\n        <header class=\"cfg-group-head\">\n          <span class=\"cfg-step\" aria-hidden=\"true\">1</span>\n          <div>\n            <h2 class=\"cfg-group-title\" id=\"grp-sites-h\" data-i18n=\"grp.sitesT\">sites</h2>\n            <p class=\"cfg-group-desc\" data-i18n=\"grp.sitesD\">.</p>\n          </div>\n        </header>\n        <div class=\"cfg-pair\">\n          <article class=\"card\">\n            <div class=\"section-header\">\n              <div>\n                <h3 class=\"section-title\"><svg class=\"wm-icon\" aria-hidden=\"true\"><use href=\"#i-document\"></use></svg><span data-i18n=\"cfg.sites.title\">Sites</span></h3>\n                <p class=\"section-desc\" data-i18n=\"cfg.sites.desc\">Pause, edit or delete any site.</p>\n              </div>\n              <button type=\"button\" class=\"btn btn-primary btn-sm\" id=\"btn-new-target\" data-i18n=\"cfg.sites.new\">+ New site</button>\n            </div>\n            <div class=\"stack-col\" style=\"gap:10px;\" id=\"config-targets-list\"></div>\n          </article>\n          <article class=\"card\" id=\"target-editor-card\">\n            <div class=\"section-header\">\n              <div>\n                <h3 class=\"section-title\" id=\"editor-heading\" data-i18n=\"ed.addTitle\">Add a site</h3>\n                <p class=\"section-desc\" data-i18n=\"ed.desc\">Saved the moment you press the button below.</p>\n              </div>\n              <button type=\"button\" class=\"btn btn-sm\" id=\"btn-cancel-edit\" hidden data-i18n=\"ed.cancel\">Cancel</button>\n            </div>\n\n            <form id=\"target-form\" class=\"form-grid\" novalidate>\n              <div>\n                <label class=\"field-label\" for=\"f-name\" data-i18n=\"ed.name\">Short name *</label>\n                <input class=\"input mono\" id=\"f-name\" type=\"text\" data-i18n-ph=\"ed.namePh\" placeholder=\"e.g. my_site\" required maxlength=\"60\">\n                <span class=\"field-hint\" data-i18n=\"ed.nameHint\">Letters, digits, _ or - only.</span>\n              </div>\n              <div>\n                <label class=\"field-label\" for=\"f-url\" data-i18n=\"ed.url\">Site address *</label>\n                <input class=\"input mono\" id=\"f-url\" type=\"text\" inputmode=\"url\" autocomplete=\"off\" spellcheck=\"false\" placeholder=\"https://www.example.com/\" required>\n                <span class=\"field-hint\" data-i18n=\"ed.urlHint\">With http:// or https:// in front.</span>\n              </div>\n              <div>\n                <label class=\"field-label\" for=\"f-interval\" data-i18n=\"ed.interval\">Check every (minutes)</label>\n                <input class=\"input mono\" id=\"f-interval\" type=\"number\" min=\"1\" max=\"1440\" value=\"10\">\n                <span class=\"field-hint\" data-i18n=\"ed.intervalHint\">Default 7.</span>\n              </div>\n              <div>\n                <label class=\"field-label\" for=\"f-codes\" data-i18n=\"ed.codes\">Response codes that mean “working”</label>\n                <input class=\"input mono\" id=\"f-codes\" type=\"text\" value=\"200\" placeholder=\"200, 204\">\n                <span class=\"field-hint\" data-i18n=\"ed.codesHint\">Comma-separated. Usually just 200.</span>\n              </div>\n              <div class=\"field-full\">\n                <label class=\"field-label\" for=\"f-expected-body\" data-i18n=\"ed.expect\">Text that must be on the page (optional)</label>\n                <input class=\"input\" id=\"f-expected-body\" type=\"text\" data-i18n-ph=\"ed.expectPh\" placeholder=\"E.g. the site name in the footer\">\n                <span class=\"field-hint\" data-i18n=\"ed.expectHint\">If the page loads but this text is missing, the site counts as down.</span>\n              </div>\n              <div class=\"field-full\">\n                <label class=\"field-label\" for=\"f-forbidden-body\" data-i18n=\"ed.forbid\">Text that means the page is broken (optional)</label>\n                <input class=\"input\" id=\"f-forbidden-body\" type=\"text\" value=\"error establishing a database connection, fatal error:, account suspended\">\n                <span class=\"field-hint\" data-i18n=\"ed.forbidHint\">Comma-separated.</span>\n              </div>\n              <div class=\"field-full switch-list\">\n                <label class=\"switch-item\"><span data-i18n=\"ed.enabled\">Check this site</span><input type=\"checkbox\" role=\"switch\" id=\"f-enabled\" checked></label>\n                <label class=\"switch-item\"><span data-i18n=\"ed.ssl\">Also check the SSL certificate (recommended)</span><input type=\"checkbox\" role=\"switch\" id=\"f-ssl\" checked></label>\n                <label class=\"switch-item\"><span data-i18n=\"ed.redir\">Follow redirects (301 / 302)</span><input type=\"checkbox\" role=\"switch\" id=\"f-redirects\" checked></label>\n              </div>\n              <div class=\"field-full\" style=\"display:flex; gap:10px; flex-wrap:wrap;\">\n                <button type=\"submit\" class=\"btn btn-primary\" id=\"btn-save-target\" data-i18n=\"ed.add\">Add site</button>\n              </div>\n            </form>\n          </article>\n        </div>\n      </section>\n      <section class=\"cfg-group\" id=\"grp-when\" aria-labelledby=\"grp-when-h\">\n        <header class=\"cfg-group-head\">\n          <span class=\"cfg-step\" aria-hidden=\"true\">2</span>\n          <div>\n            <h2 class=\"cfg-group-title\" id=\"grp-when-h\" data-i18n=\"grp.whenT\">when</h2>\n            <p class=\"cfg-group-desc\" data-i18n=\"grp.whenD\">.</p>\n          </div>\n        </header>\n        <div class=\"cfg-single\">\n          <article class=\"card\">\n            <div class=\"section-header\">\n              <div>\n                <h3 class=\"section-title\"><svg class=\"wm-icon\" aria-hidden=\"true\"><use href=\"#i-timer\"></use></svg><span data-i18n=\"trg.title\">Automatic checking</span></h3>\n                <p class=\"section-desc\" data-i18n=\"trg.desc\">Google starts the script every minute.</p>\n              </div>\n              <span class=\"badge badge-muted\" id=\"trigger-badge\" data-i18n=\"kpi.eng.off\">Off</span>\n            </div>\n            <p class=\"section-desc\" id=\"monitor-summary\"></p>\n            <button type=\"button\" class=\"btn btn-primary\" id=\"btn-toggle-trigger\" data-i18n=\"trg.start\">Start automatic checking</button>\n            <form id=\"mon-form\" class=\"stack-col mon-form\" style=\"gap:16px;\" novalidate>\n              <fieldset class=\"mon-choices\">\n                <legend class=\"field-label\" data-i18n=\"mon.legend\">Check interval</legend>\n                <div class=\"mon-radios\" aria-describedby=\"mon-interval-hint\">\n                  <label class=\"mon-radio\"><input type=\"radio\" name=\"mon-interval\" id=\"mon-interval-1\" value=\"1\"><span data-i18n=\"mon.m1\">1 minute</span></label>\n                  <label class=\"mon-radio\"><input type=\"radio\" name=\"mon-interval\" id=\"mon-interval-5\" value=\"5\"><span data-i18n=\"mon.m5\">5 minutes</span></label>\n                  <label class=\"mon-radio\"><input type=\"radio\" name=\"mon-interval\" id=\"mon-interval-10\" value=\"10\"><span data-i18n=\"mon.m10\">10 minutes</span></label>\n                </div>\n                <span class=\"field-hint\" id=\"mon-interval-hint\" data-i18n=\"mon.intervalHint\">Google gives only 90 minutes of run time a day.</span>\n              </fieldset>\n              <div class=\"mon-numbers\">\n                <div>\n                  <label class=\"field-label\" for=\"mon-timeout\" data-i18n=\"mon.timeout\">Fetch timeout in seconds</label>\n                  <input class=\"input mono\" id=\"mon-timeout\" type=\"number\" inputmode=\"numeric\" min=\"1\" max=\"30\" step=\"1\" value=\"10\" aria-describedby=\"mon-timeout-hint\">\n                  <span class=\"field-hint\" id=\"mon-timeout-hint\" data-i18n=\"mon.timeoutHint\">Between 1 and 30.</span>\n                </div>\n                <div>\n                  <label class=\"field-label\" for=\"mon-retries\" data-i18n=\"mon.retries\">Confirmation re-checks</label>\n                  <input class=\"input mono\" id=\"mon-retries\" type=\"number\" inputmode=\"numeric\" min=\"0\" max=\"5\" step=\"1\" value=\"2\" aria-describedby=\"mon-retries-hint\">\n                  <span class=\"field-hint\" id=\"mon-retries-hint\" data-i18n=\"mon.retriesHint\">Between 0 and 5.</span>\n                </div>\n              </div>\n              <div style=\"display:flex; gap:10px; flex-wrap:wrap; align-items:center;\">\n                <button type=\"submit\" class=\"btn btn-primary\" id=\"btn-save-mon\" data-i18n=\"mon.save\">Save settings</button>\n                <a class=\"btn btn-ghost\" id=\"link-quick-settings\" href=\"#\" target=\"_top\" hidden data-i18n=\"trg.quick\">Open quick settings on a separate page</a>\n              </div>\n            </form>\n          </article>\n        </div>\n      </section>\n      <section class=\"cfg-group\" id=\"grp-alerts\" aria-labelledby=\"grp-alerts-h\">\n        <header class=\"cfg-group-head\">\n          <span class=\"cfg-step\" aria-hidden=\"true\">3</span>\n          <div>\n            <h2 class=\"cfg-group-title\" id=\"grp-alerts-h\" data-i18n=\"grp.alertsT\">alerts</h2>\n            <p class=\"cfg-group-desc\" data-i18n=\"grp.alertsD\">.</p>\n          </div>\n        </header>\n        <!-- Serviciile oprite se strâng într-un rând: setările rămân aerisite, iar ce folosești stă la vedere. -->\n        <div class=\"switch-list collapse-switch\">\n          <label class=\"switch-item\"><span><span data-i18n=\"fold.switch\">Fold away services that are off</span><span class=\"field-hint fold-hint\" data-i18n=\"fold.hint\">A service that is off shows only its name and a button that opens it.</span></span><input type=\"checkbox\" role=\"switch\" id=\"fold-off\"></label>\n        </div>\n        <div class=\"cfg-masonry\">\n          <article class=\"card\" id=\"mail-card\">\n            <div class=\"section-header\">\n              <div>\n                <h3 class=\"section-title\"><svg class=\"wm-icon\" aria-hidden=\"true\"><use href=\"#i-mail\"></use></svg><span data-i18n=\"mailui.title\">Email alerts</span></h3>\n                <p class=\"section-desc\" data-i18n=\"mailui.desc\">A short summary at the top, the technical details below.</p>\n              </div>\n              <span class=\"badge badge-muted\" id=\"mail-status-badge\" data-i18n=\"ui.common.off\">Off</span>\n            </div>\n            <form id=\"mail-form\" class=\"stack-col\" style=\"gap:14px;\" novalidate>\n              <div class=\"legend\" data-i18n-aria=\"mailui.legendAria\" aria-label=\"What the email colours mean\">\n                <span class=\"badge badge-down\"><span class=\"badge-dot\"></span><span data-i18n=\"mailui.leg.down\">Down</span></span>\n                <span class=\"badge badge-ssl\"><span class=\"badge-dot\"></span><span data-i18n=\"mailui.leg.ssl\">SSL certificate</span></span>\n                <span class=\"badge badge-content\"><span class=\"badge-dot\"></span><span data-i18n=\"mailui.leg.content\">Wrong content</span></span>\n                <span class=\"badge badge-ok\"><span class=\"badge-dot\"></span><span data-i18n=\"mailui.leg.up\">Back up</span></span>\n              </div>\n              <div class=\"switch-list\">\n                <label class=\"switch-item\"><span data-i18n=\"mailui.enabled\">Also send alerts by email</span><input type=\"checkbox\" role=\"switch\" id=\"mail-enabled\"></label>\n              </div>\n              <div>\n                <label class=\"field-label\" for=\"mail-history\" data-i18n=\"mailui.hist\">History in the email</label>\n                <select class=\"input\" id=\"mail-history\">\n                  <option value=\"link\" data-i18n=\"mailui.hist.link\">Link to my Google Sheet (like the original script)</option>\n                  <option value=\"attach\" data-i18n=\"mailui.hist.attach\">Attached CSV files</option>\n                  <option value=\"both\" data-i18n=\"mailui.hist.both\">Both</option>\n                </select>\n                <span class=\"field-hint\" id=\"mail-history-hint\" hidden data-i18n=\"mailui.hist.noSheet\">This script isn't inside a Google Sheet.</span>\n              </div>\n              <div>\n                <label class=\"field-label\" for=\"mail-to\" data-i18n=\"mailui.to\">To</label>\n                <input class=\"input mono\" id=\"mail-to\" type=\"text\" autocomplete=\"email\" inputmode=\"email\" data-i18n-ph=\"mailui.toPh\" placeholder=\"you@example.com\">\n                <span class=\"field-hint\" id=\"mail-hint\" data-i18n=\"mailui.toHint\">Several addresses separated by commas, up to 10.</span>\n              </div>\n              <div style=\"display:flex; gap:10px; flex-wrap:wrap;\">\n                <button type=\"submit\" class=\"btn btn-primary\" id=\"btn-save-mail\" data-i18n=\"ui.common.save\">Save</button>\n                <button type=\"button\" class=\"btn\" id=\"btn-test-mail\" data-i18n=\"ui.common.sendTest\">Send a test</button>\n              </div>\n            </form>\n          </article>\n          <article class=\"card\" id=\"tg-card\">\n            <div class=\"section-header\">\n              <div>\n                <h3 class=\"section-title\"><svg class=\"wm-icon\" aria-hidden=\"true\"><use href=\"#i-telegram\"></use></svg><span data-i18n=\"tg.title\">Telegram alerts</span></h3>\n                <p class=\"section-desc\" data-i18n=\"tg.desc\">The token stays hidden in the script settings.</p>\n              </div>\n              <span class=\"badge badge-muted\" id=\"tg-status-badge\" data-i18n=\"tg.badge.off\">Not set</span>\n            </div>\n            <form id=\"telegram-form\" class=\"stack-col\" style=\"gap:14px;\" novalidate>\n              <div>\n                <label class=\"field-label\" for=\"tg-token\" data-i18n=\"tg.token\">Bot token (from @BotFather)</label>\n                <div class=\"input-row\">\n                  <input class=\"input mono\" id=\"tg-token\" type=\"password\" autocomplete=\"off\" placeholder=\"123456789:ABCdefGHIjklMNO...\">\n                  <button type=\"button\" class=\"btn btn-sm\" id=\"btn-toggle-token\" data-i18n-aria=\"tg.showAria\" aria-label=\"Show or hide the token\" data-i18n=\"tg.show\">Show</button>\n                </div>\n                <span class=\"field-hint\" id=\"tg-token-hint\" data-i18n=\"tg.tokenHint\">Paste the full token you got from @BotFather.</span>\n              </div>\n              <div>\n                <label class=\"field-label\" for=\"tg-chat\" data-i18n=\"tg.chat\">Chat ID (yours or a group's)</label>\n                <input class=\"input mono\" id=\"tg-chat\" type=\"text\" data-i18n-ph=\"tg.chatPh\" placeholder=\"e.g. 123456789 or -1001234567890\">\n                <span class=\"field-hint\" data-i18n=\"tg.chatHint\">Send /start to the bot before the first test.</span>\n              </div>\n              <div style=\"display:flex; gap:10px; flex-wrap:wrap;\">\n                <button type=\"submit\" class=\"btn btn-primary\" id=\"btn-save-tg\" data-i18n=\"ui.common.save\">Save</button>\n                <button type=\"button\" class=\"btn\" id=\"btn-test-tg\" data-i18n=\"ui.common.sendTest\">Send a test</button>\n              </div>\n            </form>\n          </article>\n          <!-- Discord: un canal al lui, nu un rând printre webhook-uri. Embed-uri colorate, ping controlat. -->\n          <article class=\"card\" id=\"dc-card\">\n            <div class=\"section-header\">\n              <div>\n                <h3 class=\"section-title\"><svg class=\"wm-icon\" aria-hidden=\"true\"><use href=\"#i-chat\"></use></svg><span data-i18n=\"dcui.title\">Discord</span></h3>\n                <p class=\"section-desc\" data-i18n=\"dcui.desc\">Colored alerts in a Discord channel.</p>\n              </div>\n              <span class=\"badge badge-muted\" id=\"dc-status-badge\" data-i18n=\"ui.common.off\">Off</span>\n            </div>\n            <form id=\"dc-form\" class=\"stack-col\" style=\"gap:14px;\" novalidate>\n              <div class=\"switch-list\">\n                <label class=\"switch-item\"><span data-i18n=\"dcui.enabled\">Send alerts to Discord</span><input type=\"checkbox\" role=\"switch\" id=\"dc-enabled\"></label>\n                <label class=\"switch-item\"><span data-i18n=\"dcui.silent\">Recoveries arrive silently</span><input type=\"checkbox\" role=\"switch\" id=\"dc-silent\"></label>\n              </div>\n              <div>\n                <label class=\"field-label\" for=\"dc-url\" data-i18n=\"dcui.url\">Channel webhook address</label>\n                <input class=\"input mono\" id=\"dc-url\" type=\"url\" inputmode=\"url\" autocomplete=\"off\" spellcheck=\"false\" data-i18n-ph=\"dcui.urlPh\" placeholder=\"https://discord.com/api/webhooks/…\">\n                <span class=\"field-hint\" id=\"dc-url-hint\" data-i18n=\"dcui.howTo\">Discord → channel settings → Integrations → Webhooks → Copy URL.</span>\n              </div>\n              <div class=\"cw-url-row dc-mention-row\">\n                <div>\n                  <label class=\"field-label\" for=\"dc-mention\" data-i18n=\"dcui.mention\">Ping on problems</label>\n                  <select class=\"input\" id=\"dc-mention\">\n                    <option value=\"none\" data-i18n=\"dcui.m.none\">Nobody</option>\n                    <option value=\"here\" data-i18n=\"dcui.m.here\">@here</option>\n                    <option value=\"everyone\" data-i18n=\"dcui.m.everyone\">@everyone</option>\n                    <option value=\"role\" data-i18n=\"dcui.m.role\">A role</option>\n                    <option value=\"user\" data-i18n=\"dcui.m.user\">A person</option>\n                  </select>\n                </div>\n                <div id=\"dc-mention-id-box\" hidden>\n                  <label class=\"field-label\" for=\"dc-mention-id\" data-i18n=\"dcui.mentionId\">Role or user ID</label>\n                  <input class=\"input mono\" id=\"dc-mention-id\" type=\"text\" inputmode=\"numeric\" autocomplete=\"off\" spellcheck=\"false\" maxlength=\"20\" placeholder=\"123456789012345678\">\n                </div>\n              </div>\n              <span class=\"field-hint\" data-i18n=\"dcui.mentionHint\">Only problems ping. Recoveries never do.</span>\n              <details class=\"cw-advanced\">\n                <summary data-i18n=\"cwui.advanced\">Advanced</summary>\n                <div class=\"stack-col\" style=\"gap:8px; margin-top:10px;\">\n                  <label class=\"field-label\" for=\"dc-thread\" data-i18n=\"dcui.thread\">Thread ID (optional)</label>\n                  <input class=\"input mono\" id=\"dc-thread\" type=\"text\" inputmode=\"numeric\" autocomplete=\"off\" spellcheck=\"false\" maxlength=\"20\" placeholder=\"123456789012345678\">\n                  <span class=\"field-hint\" data-i18n=\"dcui.threadHint\">Required for forum channels.</span>\n                </div>\n              </details>\n              <p class=\"field-hint dc-dup\" id=\"dc-dup-hint\" data-i18n=\"dcui.dupHint\" hidden>This address is also in the webhook list.</p>\n              <div style=\"display:flex; gap:10px; flex-wrap:wrap;\">\n                <button type=\"submit\" class=\"btn btn-primary\" id=\"btn-save-dc\" data-i18n=\"ui.common.save\">Save</button>\n                <button type=\"button\" class=\"btn\" id=\"btn-test-dc\" data-i18n=\"ui.common.sendTest\">Send a test</button>\n              </div>\n            </form>\n          </article>\n          <!-- Google Chat: un canal al lui, ca Discord. Fiecare site are firul lui de discuție în spațiu. -->\n          <article class=\"card\" id=\"gc-card\">\n            <div class=\"section-header\">\n              <div>\n                <h3 class=\"section-title\"><svg class=\"wm-icon\" aria-hidden=\"true\"><use href=\"#i-chat\"></use></svg><span data-i18n=\"gcui.title\">Google Chat</span></h3>\n                <p class=\"section-desc\" data-i18n=\"gcui.desc\">Alerts in a Google Chat space.</p>\n              </div>\n              <span class=\"badge badge-muted\" id=\"gc-status-badge\" data-i18n=\"ui.common.off\">Off</span>\n            </div>\n            <form id=\"gc-form\" class=\"stack-col\" style=\"gap:14px;\" novalidate>\n              <p class=\"field-hint gc-workspace\" data-i18n=\"gcui.workspace\">Works only on Google Workspace Business or Enterprise accounts.</p>\n              <div class=\"switch-list\">\n                <label class=\"switch-item\"><span data-i18n=\"gcui.enabled\">Send alerts to Google Chat</span><input type=\"checkbox\" role=\"switch\" id=\"gc-enabled\"></label>\n                <label class=\"switch-item\"><span data-i18n=\"gcui.thread\">Each site in its own thread</span><input type=\"checkbox\" role=\"switch\" id=\"gc-thread\" checked></label>\n              </div>\n              <div>\n                <label class=\"field-label\" for=\"gc-url\" data-i18n=\"gcui.url\">Space webhook address</label>\n                <input class=\"input mono\" id=\"gc-url\" type=\"url\" inputmode=\"url\" autocomplete=\"off\" spellcheck=\"false\" data-i18n-ph=\"gcui.urlPh\" placeholder=\"https://chat.googleapis.com/v1/spaces/…/messages?key=…&amp;token=…\" aria-describedby=\"gc-url-hint\">\n                <span class=\"field-hint\" id=\"gc-url-hint\" data-i18n=\"gcui.howTo\">Google Chat → your space → Apps &amp; integrations → Add webhooks → Copy link.</span>\n              </div>\n              <p class=\"field-hint dc-dup\" id=\"gc-dup-hint\" data-i18n=\"gcui.dupHint\" hidden>This address is also in the webhook list.</p>\n              <div style=\"display:flex; gap:10px; flex-wrap:wrap;\">\n                <button type=\"submit\" class=\"btn btn-primary\" id=\"btn-save-gc\" data-i18n=\"ui.common.save\">Save</button>\n                <button type=\"button\" class=\"btn\" id=\"btn-test-gc\" data-i18n=\"ui.common.sendTest\">Send a test</button>\n              </div>\n            </form>\n          </article>\n          <!-- Webhook-uri: o listă de rânduri preset + adresă, construită din ui/js/Settings -->\n          <article class=\"card\" id=\"hook-card\">\n            <div class=\"section-header\">\n              <div>\n                <h3 class=\"section-title\"><svg class=\"wm-icon\" aria-hidden=\"true\"><use href=\"#i-webhook\"></use></svg><span data-i18n=\"hookui.title\">Webhooks</span></h3>\n                <p class=\"section-desc\" data-i18n=\"hookui.desc\">Sends every alert to an automation service.</p>\n              </div>\n              <span class=\"badge badge-muted\" id=\"hook-status-badge\" data-i18n=\"ui.common.off\">Off</span>\n            </div>\n            <form id=\"hook-form\" class=\"stack-col\" style=\"gap:14px;\" novalidate>\n              <div class=\"hook-logos\" aria-hidden=\"true\">\n                <span>IFTTT</span><span>Make</span><span>Zapier</span><span>n8n</span><span>Home Assistant</span><span>Slack</span><span>Google Chat</span><span>Discord</span><span>ntfy</span>\n              </div>\n              <!-- Siglele de mai sus sunt doar decor; aici spunem în cuvinte ce face fiecare serviciu, ca să știi ce alegi. -->\n              <p class=\"field-hint hook-uses\" id=\"hook-uses\" data-i18n=\"hookui.uses\">What you can connect it to: IFTTT, Make, Zapier, n8n, Home Assistant, Slack, Google Chat, Discord, ntfy.</p>\n              <div class=\"switch-list\">\n                <label class=\"switch-item\"><span data-i18n=\"hookui.enabled\">Send alerts to webhooks</span><input type=\"checkbox\" role=\"switch\" id=\"hook-enabled\"></label>\n              </div>\n              <div id=\"hook-rows\" class=\"stack-col\" style=\"gap:10px;\"></div>\n              <div>\n                <button type=\"button\" class=\"btn btn-sm\" id=\"btn-add-hook\" data-i18n=\"hookui.add\">+ Add webhook</button>\n              </div>\n              <span class=\"field-hint\" data-i18n=\"hookui.hint\">Webhook addresses contain secret keys.</span>\n              <div>\n                <label class=\"field-label\" for=\"hook-secret\" data-i18n=\"hookui.secret\">Signing secret (optional)</label>\n                <input class=\"input mono\" id=\"hook-secret\" type=\"password\" autocomplete=\"off\" data-i18n-ph=\"hookui.secretPh\" placeholder=\"at least 16 characters\">\n                <span class=\"field-hint\" id=\"hook-secret-hint\" data-i18n=\"hookui.secretHint\">Adds an X-WM-Signature header.</span>\n              </div>\n              <div style=\"display:flex; gap:10px; flex-wrap:wrap;\">\n                <button type=\"submit\" class=\"btn btn-primary\" id=\"btn-save-hooks\" data-i18n=\"ui.common.save\">Save</button>\n                <button type=\"button\" class=\"btn\" id=\"btn-test-hooks\" data-i18n=\"ui.common.sendTest\">Send a test</button>\n              </div>\n            </form>\n          </article>\n          <!-- Webhook custom: o singură adresă lipită de tine, cu metodă, șablon și antet opțional -->\n          <article class=\"card\" id=\"cw-card\">\n            <div class=\"section-header\">\n              <div>\n                <h3 class=\"section-title\"><svg class=\"wm-icon\" aria-hidden=\"true\"><use href=\"#i-json\"></use></svg><span data-i18n=\"cwui.title\">Custom webhook</span></h3>\n                <p class=\"section-desc\" data-i18n=\"cwui.desc\">Paste any address and Website Monitor will call it on every alert.</p>\n              </div>\n              <span class=\"badge badge-muted\" id=\"cw-status-badge\" data-i18n=\"ui.common.off\">Off</span>\n            </div>\n            <!-- Lista de webhook-uri custom. Fiecare rând e o copie a <template>-ului de mai jos:\n                 un formular al lui, cu Salvează / Test / Șterge proprii. ID-urile nu se repetă,\n                 pentru că în copie nu există id-uri, doar data-role. -->\n            <div id=\"cw-list\" class=\"stack-col cw-list\"></div>\n            <p class=\"field-hint cw-empty\" id=\"cw-empty\" data-i18n=\"cwui.empty\" hidden>No custom webhook yet.</p>\n            <button type=\"button\" class=\"btn cw-add\" id=\"btn-add-cw\" data-i18n=\"cwui.add\">+ Add another webhook</button>\n            <template id=\"cw-item-template\">\n              <form class=\"cw-item stack-col\" novalidate>\n                <div class=\"cw-item-head\">\n                  <span class=\"cw-item-num\" data-role=\"num\">1</span>\n                  <input class=\"input cw-label\" data-role=\"label\" type=\"text\" maxlength=\"40\" autocomplete=\"off\" data-i18n-ph=\"cwui.labelPh\" data-i18n-aria=\"cwui.label\" placeholder=\"e.g. Node-RED\" aria-label=\"Name\">\n                  <span class=\"badge badge-muted\" data-role=\"badge\">Off</span>\n                </div>\n                <div class=\"switch-list\">\n                  <label class=\"switch-item\"><span data-i18n=\"cwui.enabled\">Use custom webhook</span><input type=\"checkbox\" role=\"switch\" data-role=\"enabled\"></label>\n                </div>\n                <div class=\"cw-url-row\">\n                  <div>\n                    <label class=\"field-label\" data-i18n=\"cwui.method\">Method</label>\n                    <select class=\"input mono\" data-role=\"method\" data-i18n-aria=\"cwui.method\" aria-label=\"Method\">\n                      <option value=\"POST\">POST</option>\n                      <option value=\"PUT\">PUT</option>\n                      <option value=\"GET\">GET</option>\n                    </select>\n                  </div>\n                  <div>\n                    <label class=\"field-label\" data-i18n=\"cwui.url\">Webhook address</label>\n                    <input class=\"input mono\" data-role=\"url\" type=\"url\" inputmode=\"url\" autocomplete=\"off\" spellcheck=\"false\" data-i18n-aria=\"cwui.url\" aria-label=\"Webhook address\">\n                  </div>\n                </div>\n                <span class=\"field-hint\" data-role=\"url-hint\" hidden></span>\n                <div data-role=\"body-block\">\n                  <label class=\"field-label\" data-i18n=\"cwui.template\">Request body (optional)</label>\n                  <textarea class=\"textarea mono cw-body\" data-role=\"template\" rows=\"5\" spellcheck=\"false\" data-i18n-ph=\"cwui.templatePh\" data-i18n-aria=\"cwui.template\" placeholder=\"Empty = standard JSON.\" aria-label=\"Request body\"></textarea>\n                  <span class=\"field-hint\" data-i18n=\"cwui.templateHint\">Starts with { or [ → sent as JSON.</span>\n                </div>\n                <p class=\"field-hint\" data-role=\"get-hint\" data-i18n=\"cwui.getHint\" hidden>GET has no body.</p>\n                <div>\n                  <span class=\"field-label\" data-i18n=\"cwui.fields\">Fields — tap to insert</span>\n                  <div class=\"cw-fields\" data-role=\"fields\" role=\"group\" data-i18n-aria=\"cwui.fields\" aria-label=\"Fields\"></div>\n                </div>\n                <details class=\"cw-advanced\">\n                  <summary data-i18n=\"cwui.advanced\">Advanced</summary>\n                  <div class=\"stack-col\" style=\"gap:10px; margin-top:10px;\">\n                    <span class=\"field-label\" data-i18n=\"cwui.header\">Extra header (optional)</span>\n                    <div class=\"cw-header-row\">\n                      <input class=\"input mono\" data-role=\"header-name\" type=\"text\" autocomplete=\"off\" spellcheck=\"false\" maxlength=\"64\" data-i18n-ph=\"cwui.headerName\" data-i18n-aria=\"cwui.headerName\" placeholder=\"Header name\" aria-label=\"Header name\">\n                      <input class=\"input mono\" data-role=\"header-value\" type=\"password\" autocomplete=\"off\" spellcheck=\"false\" maxlength=\"1024\" data-i18n-ph=\"cwui.headerValue\" data-i18n-aria=\"cwui.headerValue\" placeholder=\"Header value\" aria-label=\"Header value\">\n                    </div>\n                    <span class=\"field-hint\" data-role=\"header-hint\" data-i18n=\"cwui.headerHint\">Use it for a token your server expects.</span>\n                    <span class=\"field-hint\" data-i18n=\"cwui.signHint\">Signed with the same secret as the webhooks above.</span>\n                  </div>\n                </details>\n                <div class=\"cw-actions\">\n                  <button type=\"submit\" class=\"btn btn-primary\" data-role=\"save\" data-i18n=\"ui.common.save\">Save</button>\n                  <button type=\"button\" class=\"btn\" data-role=\"test\" data-i18n=\"ui.common.sendTest\">Send a test</button>\n                  <button type=\"button\" class=\"btn btn-ghost-danger\" data-role=\"delete\" data-i18n=\"cwui.delete\">Delete</button>\n                </div>\n              </form>\n            </template>\n          </article>\n        </div>\n      </section>\n      <section class=\"cfg-group\" id=\"grp-history\" aria-labelledby=\"grp-history-h\">\n        <header class=\"cfg-group-head\">\n          <span class=\"cfg-step\" aria-hidden=\"true\">4</span>\n          <div>\n            <h2 class=\"cfg-group-title\" id=\"grp-history-h\" data-i18n=\"grp.historyT\">history</h2>\n            <p class=\"cfg-group-desc\" data-i18n=\"grp.historyD\">.</p>\n          </div>\n        </header>\n        <div class=\"cfg-single\">\n          <article class=\"card\" id=\"cal-card\">\n            <div class=\"section-header\">\n              <div>\n                <h3 class=\"section-title\"><svg class=\"wm-icon\" aria-hidden=\"true\"><use href=\"#i-calendar\"></use></svg><span data-i18n=\"calui.title\">Incidents in Google Calendar</span></h3>\n                <p class=\"section-desc\" data-i18n=\"calui.desc\">Every confirmed outage becomes a red block.</p>\n              </div>\n              <span class=\"badge badge-muted\" id=\"cal-status-badge\" data-i18n=\"ui.common.off\">Off</span>\n            </div>\n            <form id=\"calendar-form\" class=\"stack-col\" style=\"gap:14px;\" novalidate>\n              <div class=\"switch-list\">\n                <label class=\"switch-item\"><span data-i18n=\"calui.enabled\">Put incidents in Google Calendar</span><input type=\"checkbox\" role=\"switch\" id=\"cal-enabled\"></label>\n              </div>\n              <div>\n                <label class=\"field-label\" for=\"cal-mode\" data-i18n=\"calui.which\">Which calendar</label>\n                <select class=\"input\" id=\"cal-mode\">\n                  <option value=\"dedicated\" data-i18n=\"calui.optDedicated\">Dedicated calendar (recommended)</option>\n                  <option value=\"default\" data-i18n=\"calui.optDefault\">My main calendar</option>\n                  <option value=\"custom\" data-i18n=\"calui.optCustom\">Another calendar (by ID)</option>\n                </select>\n                <span class=\"field-hint\" id=\"cal-target-hint\" data-i18n=\"calui.hint\">The dedicated calendar is created automatically.</span>\n              </div>\n              <div id=\"cal-custom-box\" hidden>\n                <label class=\"field-label\" for=\"cal-custom-id\" data-i18n=\"calui.id\">Calendar ID</label>\n                <input class=\"input mono\" id=\"cal-custom-id\" type=\"text\" autocomplete=\"off\" placeholder=\"abc123@group.calendar.google.com\">\n                <span class=\"field-hint\" data-i18n=\"calui.idHint\">Google Calendar → Calendar settings → Integrate calendar.</span>\n              </div>\n              <div style=\"display:flex; gap:10px; flex-wrap:wrap;\">\n                <button type=\"submit\" class=\"btn btn-primary\" id=\"btn-save-cal\" data-i18n=\"ui.common.save\">Save</button>\n                <button type=\"button\" class=\"btn\" id=\"btn-test-cal\" data-i18n=\"calui.test\">Create a test event</button>\n              </div>\n            </form>\n          </article>\n        </div>\n      </section>\n      <section class=\"cfg-group\" id=\"grp-care\" aria-labelledby=\"grp-care-h\">\n        <header class=\"cfg-group-head\">\n          <span class=\"cfg-step\" aria-hidden=\"true\">5</span>\n          <div>\n            <h2 class=\"cfg-group-title\" id=\"grp-care-h\" data-i18n=\"grp.careT\">care</h2>\n            <p class=\"cfg-group-desc\" data-i18n=\"grp.careD\">.</p>\n          </div>\n        </header>\n        <div class=\"cfg-masonry\">\n          <article class=\"card\">\n            <div class=\"section-header\">\n              <div>\n                <h3 class=\"section-title\"><svg class=\"wm-icon\" aria-hidden=\"true\"><use href=\"#i-document\"></use></svg><span data-i18n=\"bk.title\">Backup</span></h3>\n                <p class=\"section-desc\" data-i18n=\"bk.desc\">Save the site list as JSON text, or put it back.</p>\n              </div>\n            </div>\n            <div class=\"stack-col\" style=\"gap:10px;\">\n              <div style=\"display:flex; gap:8px; flex-wrap:wrap;\">\n                <button type=\"button\" class=\"btn btn-sm\" id=\"btn-export-json\" data-i18n=\"bk.copy\">Copy list</button>\n                <button type=\"button\" class=\"btn btn-sm\" id=\"btn-toggle-import\" data-i18n=\"bk.paste\">Paste a list</button>\n              </div>\n              <div id=\"import-box\" class=\"stack-col\" style=\"gap:8px;\" hidden>\n                <textarea class=\"textarea mono\" id=\"import-json-text\" placeholder='[{\"name\":\"my_site\",\"url\":\"https://www.example.com/\"}]'></textarea>\n                <button type=\"button\" class=\"btn btn-primary btn-sm\" id=\"btn-apply-import\" data-i18n=\"bk.apply\">Replace the list with this</button>\n              </div>\n            </div>\n          </article>\n          <article class=\"card\">\n            <div class=\"section-header\">\n              <div>\n                <h3 class=\"section-title\"><svg class=\"wm-icon\" aria-hidden=\"true\"><use href=\"#i-warning\"></use></svg><span data-i18n=\"rst.title\">Reset counters</span></h3>\n                <p class=\"section-desc\" data-i18n=\"rst.desc\">Clears the error counters.</p>\n              </div>\n            </div>\n            <button type=\"button\" class=\"btn btn-danger\" id=\"btn-reset-states\" data-i18n=\"rst.btn\">Reset counters</button>\n          </article>\n          <!--\n            Cardul de susținere. Labnol avea un buton PayPal GIF din 2010; aici e o ilustrație vectorială\n            proprie: pulsul din logo se transformă într-o inimă. Fără imagini externe (CSP curat, merge offline\n            în editor), fără sigla PayPal (e marca lor; textul e suficient). Linkul e exact butonul găzduit al lui Călin.\n          -->\n          <article class=\"card donate-card\" aria-labelledby=\"donate-title\">\n            <div class=\"donate-art\" aria-hidden=\"true\">\n              <svg viewBox=\"0 0 220 120\" width=\"100%\" height=\"100%\">\n                <defs>\n                  <linearGradient id=\"dg-stroke\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0\">\n                    <stop offset=\"0\" stop-color=\"#34D399\"/>\n                    <stop offset=\"0.55\" stop-color=\"#2DD4BF\"/>\n                    <stop offset=\"1\" stop-color=\"#38BDF8\"/>\n                  </linearGradient>\n                  <radialGradient id=\"dg-glow\" cx=\"0.5\" cy=\"0.5\" r=\"0.5\">\n                    <stop offset=\"0\" stop-color=\"#34D399\" stop-opacity=\"0.35\"/>\n                    <stop offset=\"1\" stop-color=\"#34D399\" stop-opacity=\"0\"/>\n                  </radialGradient>\n                </defs>\n                <circle cx=\"110\" cy=\"60\" r=\"58\" fill=\"url(#dg-glow)\" class=\"donate-glow\"/>\n                <g class=\"donate-grid\" stroke=\"currentColor\" stroke-opacity=\"0.08\" stroke-width=\"1\">\n                  <path d=\"M0 30H220M0 60H220M0 90H220M30 0V120M70 0V120M110 0V120M150 0V120M190 0V120\"/>\n                </g>\n                <!-- Linia de puls intră din stânga, desenează inima, iese în dreapta: monitorul „bate” pentru tine. -->\n                <path class=\"donate-pulse\" pathLength=\"1000\" fill=\"none\" stroke=\"url(#dg-stroke)\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"\n                  d=\"M4 66 H46 L54 50 L62 80 L70 60 L78 66 H84 L89 58 L110 88 L131 58\n                     C137 43 121 30 110 45 C99 30 83 43 89 58\n                     M131 58 L136 66 H142 L148 52 L156 78 L163 66 H216\"/>\n                <circle class=\"donate-dot\" cx=\"216\" cy=\"66\" r=\"5\" fill=\"#38BDF8\"/>\n              </svg>\n            </div>\n            <div class=\"donate-body\">\n              <h3 class=\"section-title\" id=\"donate-title\" data-i18n=\"don.title\">Like Website Monitor?</h3>\n              <p class=\"section-desc\" data-i18n=\"don.body\">It's free, ad-free, and built by one person in Tulcea in his spare time.</p>\n              <a class=\"donate-btn\" id=\"donate-btn\" href=\"https://www.paypal.com/donate/?hosted_button_id=N8EEJ3QKF86NC\" target=\"_blank\" rel=\"noopener noreferrer\">\n                <svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" width=\"18\" height=\"18\"><path fill=\"currentColor\" d=\"M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.6 1.1 4.4 2.6h1.8c.8-1.5 2.3-2.6 4.4-2.6 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z\"/></svg>\n                <span data-i18n=\"don.btn\">Donate with PayPal</span>\n                <svg aria-hidden=\"true\" class=\"donate-arrow\" viewBox=\"0 0 24 24\" width=\"16\" height=\"16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M7 17 17 7M9 7h8v8\"/></svg>\n              </a>\n              <span class=\"donate-note\" data-i18n=\"don.note\">Opens PayPal in a new tab.</span>\n            </div>\n          </article>\n          <!-- Despre autor: o frază la vedere, restul după „Citește mai mult”, ca la profilurile de pe tulceni.ro. -->\n          <article class=\"card about-card\" aria-labelledby=\"about-title\">\n            <h3 class=\"section-title\" id=\"about-title\"><svg class=\"wm-icon\" aria-hidden=\"true\"><use href=\"#i-document\"></use></svg><span data-i18n=\"about.title\">About the author</span></h3>\n            <p class=\"about-brand\">Website Monitor by <a href=\"https://z3r001.github.io/\" target=\"_blank\" rel=\"noopener noreferrer\">z3r001.github.io</a></p>\n            <p class=\"about-lead\" data-i18n=\"about.lead\">Călin Cătălin Alexandru (z3r001) is a systems architect and self-taught programmer from Tulcea.</p>\n            <div class=\"about-more\" id=\"about-more\" hidden>\n              <p data-i18n=\"about.p1\">He writes C, C++, Python, PHP and JavaScript.</p>\n              <p data-i18n=\"about.p2\">Website Monitor started from his own need.</p>\n              <p class=\"about-motto\" data-i18n=\"about.motto\">“Tactics without strategy is the noise before defeat.” — Sun Tzu</p>\n              <p class=\"about-links\"><a href=\"https://www.tulceni.ro/\" target=\"_blank\" rel=\"noopener noreferrer\">tulceni.ro</a> · <a href=\"https://github.com/z3r001\" target=\"_blank\" rel=\"noopener noreferrer\">GitHub: z3r001</a></p>\n            </div>\n            <button type=\"button\" class=\"btn btn-sm about-toggle\" id=\"about-toggle\" aria-expanded=\"false\" aria-controls=\"about-more\" data-i18n=\"about.more\">Read more</button>\n          </article>\n        </div>\n      </section>\n    </section>\n  </main>\n\n  <div class=\"toast\" id=\"toast\" role=\"status\" aria-live=\"polite\" hidden></div>\n\n  <!-- Datele de pornire: limba + dicționarul, injectate de server (80_WebApp.buildUiBootJson). -->\n  <script>window.WM_BOOT = <?!= bootJson ?>;</script>\n  <script>\n    (function () {\n      \"use strict\";\n      // Modulele de mai jos sunt bucăți ale aceluiași scope: împart `state`, `el` și funcțiile.\n      // Ordinea contează doar pentru constante; funcțiile sunt ridicate (hoisted) oricum.\n      /* ===================================================================================\n * ui/js/I18n — traducerile din browser\n * Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)\n *\n * Oglinda lui 01_I18n.gs: aceleași reguli de plural, același format {param}.\n * Dicționarul vine gata îmbinat de pe server (engleza umple golurile), așa că aici\n * nu există fallback de limbă: o cheie lipsă apare ca atare, ca s-o vezi și s-o repari.\n * =================================================================================== */\n\nconst I18N_RULES = {\n  one_other: n => (n === 1 ? \"one\" : \"other\"),\n  fr: n => (n === 0 || n === 1 ? \"one\" : \"other\"),\n  ro: n => {\n    if (n === 1) return \"one\";\n    const m = n % 100;\n    return (n === 0 || (m >= 1 && m <= 19)) ? \"few\" : \"other\";\n  },\n  pl: n => {\n    if (n === 1) return \"one\";\n    const m10 = n % 10;\n    const m100 = n % 100;\n    return (m10 >= 2 && m10 <= 4 && !(m100 >= 12 && m100 <= 14)) ? \"few\" : \"many\";\n  },\n  east_slavic: n => {\n    const m10 = n % 10;\n    const m100 = n % 100;\n    if (m10 === 1 && m100 !== 11) return \"one\";\n    if (m10 >= 2 && m10 <= 4 && !(m100 >= 12 && m100 <= 14)) return \"few\";\n    return \"many\";\n  },\n  cs: n => (n === 1 ? \"one\" : (n >= 2 && n <= 4 ? \"few\" : \"other\"))\n};\n\nconst BOOT = window.WM_BOOT || { i18n: { lang: \"en\", meta: { plural: \"one_other\", dec: \".\" }, strings: {} }, languages: [] };\nlet DICT = BOOT.i18n;\n\nfunction t(key, params) {\n  let raw = DICT.strings[key];\n  if (raw === undefined) return key;\n  if (raw && typeof raw === \"object\") {\n    const n = params && params.n !== undefined ? params.n : 0;\n    const rule = I18N_RULES[DICT.meta.plural] || I18N_RULES.one_other;\n    const cat = rule(Math.abs(Math.trunc(Number(n) || 0)));\n    raw = raw[cat] !== undefined ? raw[cat] : (raw.other !== undefined ? raw.other : (raw.many !== undefined ? raw.many : raw.one));\n  }\n  if (!params) return String(raw);\n  return String(raw).replace(/\\{(\\w+)\\}/g, (m, k) => (params[k] !== undefined && params[k] !== null ? String(params[k]) : m));\n}\n\n/** 99.5 -> \"99,5\" în limbile cu virgulă. toFixed întâi, separatorul după. */\nfunction fmtNum(value, digits) {\n  return Number(value).toFixed(digits).replace(\".\", DICT.meta.dec || \".\");\n}\n\n/**\n * Re-traduce tot markup-ul static. data-i18n = text, -ph = placeholder, -title, -aria.\n * textContent, nu innerHTML: un pachet de limbă stricat nu poate injecta nimic în pagină.\n */\nfunction applyStaticTranslations(root) {\n  const scope = root || document;\n  scope.querySelectorAll(\"[data-i18n]\").forEach(n => { n.textContent = t(n.getAttribute(\"data-i18n\")); });\n  scope.querySelectorAll(\"[data-i18n-ph]\").forEach(n => { n.setAttribute(\"placeholder\", t(n.getAttribute(\"data-i18n-ph\"))); });\n  scope.querySelectorAll(\"[data-i18n-title]\").forEach(n => { n.setAttribute(\"title\", t(n.getAttribute(\"data-i18n-title\"))); });\n  scope.querySelectorAll(\"[data-i18n-aria]\").forEach(n => { n.setAttribute(\"aria-label\", t(n.getAttribute(\"data-i18n-aria\"))); });\n  document.documentElement.lang = DICT.lang;\n  document.title = t(\"app.title\");\n}\n\nfunction setDictionary(dict) {\n  DICT = dict;\n  applyStaticTranslations();\n}\n      /* ===================================================================================\n * ui/js/Core — starea, referințele DOM și uneltele mărunte folosite de toți\n * Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)\n * =================================================================================== */\n\n// Seriile de pe grafic nu au voie să folosească roșu, galben sau portocaliu: alea înseamnă\n// „picat”, „lent”, „SSL”. Un site colorat întâmplător în galben ar arăta mereu ca o problemă.\nconst SERIES_PALETTE = [\"#38BDF8\", \"#2DD4BF\", \"#F472B6\", \"#A3E635\", \"#60A5FA\", \"#94A3B8\"];\n\nconst CATEGORY_BADGE = { down: \"down\", ssl: \"ssl\", content: \"content\", up: \"ok\" };\nconst CATEGORY_LABEL_KEY = { down: \"badge.down\", ssl: \"badge.ssl\", content: \"badge.content\" };\n\nconst state = {\n  data: null,\n  activeTab: \"dashboard\",\n  chartFilter: \"ALL\",\n  editingIndex: -1,\n  pendingDeleteIndex: -1,\n  pendingResetConfirm: false,\n  autoRefreshEnabled: false,\n  autoRefreshTimer: null,\n  chartPoints: [],\n  calendarDirty: false,\n  mailDirty: false,\n  hooksDirty: false,\n  hookRows: [],\n  cwMeta: { max: 10, methods: [], fields: [] },\n  cwHooks: [],\n  dcDirty: false,\n  gcDirty: false,\n  foldOff: true,\n  unfolded: new Set(),\n  monDirty: false,\n  pointerFrame: 0,\n  theme: \"dark\"\n};\n\nconst $ = id => document.getElementById(id);\n\nconst el = {\n  serverClock: $(\"server-clock\"),\n  tabDashboard: $(\"tab-dashboard\"),\n  tabConfig: $(\"tab-config\"),\n  panelDashboard: $(\"panel-dashboard\"),\n  panelConfig: $(\"panel-config\"),\n  langSelect: $(\"lang-select\"),\n  btnAutoRefresh: $(\"btn-auto-refresh\"),\n  btnTheme: $(\"btn-theme\"),\n  btnRefresh: $(\"btn-refresh\"),\n  btnRunNow: $(\"btn-run-now\"),\n  btnJumpAdd: $(\"btn-jump-add\"),\n  hero: $(\"hero\"),\n  heroTitle: $(\"hero-title\"),\n  heroSub: $(\"hero-sub\"),\n  heroGlyph: $(\"hero-glyph\"),\n  kpiUptime: $(\"kpi-uptime\"),\n  kpiUptimeMeta: $(\"kpi-uptime-meta\"),\n  kpiOnline: $(\"kpi-online\"),\n  kpiOnlineMeta: $(\"kpi-online-meta\"),\n  kpiLatency: $(\"kpi-latency\"),\n  kpiLatencyMeta: $(\"kpi-latency-meta\"),\n  kpiEngineStatus: $(\"kpi-engine-status\"),\n  kpiEngineMeta: $(\"kpi-engine-meta\"),\n  chartFilterPills: $(\"chart-filter-pills\"),\n  chartShell: $(\"chart-shell\"),\n  latencySvg: $(\"latency-svg\"),\n  chartSummary: $(\"chart-summary\"),\n  chartTooltip: $(\"chart-tooltip\"),\n  targetsCardsGrid: $(\"targets-cards-grid\"),\n  auditTableBody: $(\"audit-table-body\"),\n  configTargetsList: $(\"config-targets-list\"),\n  btnNewTarget: $(\"btn-new-target\"),\n  editorHeading: $(\"editor-heading\"),\n  btnCancelEdit: $(\"btn-cancel-edit\"),\n  targetForm: $(\"target-form\"),\n  fName: $(\"f-name\"),\n  fUrl: $(\"f-url\"),\n  fCodes: $(\"f-codes\"),\n  fInterval: $(\"f-interval\"),\n  fExpectedBody: $(\"f-expected-body\"),\n  fForbiddenBody: $(\"f-forbidden-body\"),\n  fEnabled: $(\"f-enabled\"),\n  fSsl: $(\"f-ssl\"),\n  fRedirects: $(\"f-redirects\"),\n  btnSaveTarget: $(\"btn-save-target\"),\n  tgStatusBadge: $(\"tg-status-badge\"),\n  telegramForm: $(\"telegram-form\"),\n  tgToken: $(\"tg-token\"),\n  tgTokenHint: $(\"tg-token-hint\"),\n  btnToggleToken: $(\"btn-toggle-token\"),\n  tgChat: $(\"tg-chat\"),\n  btnSaveTg: $(\"btn-save-tg\"),\n  btnTestTg: $(\"btn-test-tg\"),\n  calStatusBadge: $(\"cal-status-badge\"),\n  calendarForm: $(\"calendar-form\"),\n  calEnabled: $(\"cal-enabled\"),\n  calMode: $(\"cal-mode\"),\n  calTargetHint: $(\"cal-target-hint\"),\n  calCustomBox: $(\"cal-custom-box\"),\n  calCustomId: $(\"cal-custom-id\"),\n  btnSaveCal: $(\"btn-save-cal\"),\n  btnTestCal: $(\"btn-test-cal\"),\n  mailStatusBadge: $(\"mail-status-badge\"),\n  mailForm: $(\"mail-form\"),\n  mailEnabled: $(\"mail-enabled\"),\n  mailHistory: $(\"mail-history\"),\n  mailHistoryHint: $(\"mail-history-hint\"),\n  mailTo: $(\"mail-to\"),\n  btnSaveMail: $(\"btn-save-mail\"),\n  btnTestMail: $(\"btn-test-mail\"),\n  hookStatusBadge: $(\"hook-status-badge\"),\n  hookForm: $(\"hook-form\"),\n  hookEnabled: $(\"hook-enabled\"),\n  hookRows: $(\"hook-rows\"),\n  btnAddHook: $(\"btn-add-hook\"),\n  hookSecret: $(\"hook-secret\"),\n  hookSecretHint: $(\"hook-secret-hint\"),\n  btnSaveHooks: $(\"btn-save-hooks\"),\n  btnTestHooks: $(\"btn-test-hooks\"),\n  dcStatusBadge: $(\"dc-status-badge\"),\n  dcForm: $(\"dc-form\"),\n  dcEnabled: $(\"dc-enabled\"),\n  dcSilent: $(\"dc-silent\"),\n  dcUrl: $(\"dc-url\"),\n  dcUrlHint: $(\"dc-url-hint\"),\n  dcMention: $(\"dc-mention\"),\n  dcMentionIdBox: $(\"dc-mention-id-box\"),\n  dcMentionId: $(\"dc-mention-id\"),\n  dcThread: $(\"dc-thread\"),\n  dcDupHint: $(\"dc-dup-hint\"),\n  gcStatusBadge: $(\"gc-status-badge\"),\n  gcForm: $(\"gc-form\"),\n  gcEnabled: $(\"gc-enabled\"),\n  gcThread: $(\"gc-thread\"),\n  gcUrl: $(\"gc-url\"),\n  gcUrlHint: $(\"gc-url-hint\"),\n  gcDupHint: $(\"gc-dup-hint\"),\n  btnSaveGc: $(\"btn-save-gc\"),\n  btnTestGc: $(\"btn-test-gc\"),\n  btnSaveDc: $(\"btn-save-dc\"),\n  btnTestDc: $(\"btn-test-dc\"),\n  cwStatusBadge: $(\"cw-status-badge\"),\n  cwList: $(\"cw-list\"),\n  cwEmpty: $(\"cw-empty\"),\n  btnAddCw: $(\"btn-add-cw\"),\n  cwItemTemplate: $(\"cw-item-template\"),\n  appVersion: $(\"app-version\"),\n  triggerBadge: $(\"trigger-badge\"),\n  btnToggleTrigger: $(\"btn-toggle-trigger\"),\n  monitorSummary: $(\"monitor-summary\"),\n  linkQuickSettings: $(\"link-quick-settings\"),\n  monForm: $(\"mon-form\"),\n  foldOffSwitch: $(\"fold-off\"),\n  aboutToggle: $(\"about-toggle\"),\n  aboutMore: $(\"about-more\"),\n  monTimeout: $(\"mon-timeout\"),\n  monRetries: $(\"mon-retries\"),\n  btnSaveMon: $(\"btn-save-mon\"),\n  btnExportJson: $(\"btn-export-json\"),\n  btnToggleImport: $(\"btn-toggle-import\"),\n  importBox: $(\"import-box\"),\n  importJsonText: $(\"import-json-text\"),\n  btnApplyImport: $(\"btn-apply-import\"),\n  btnResetStates: $(\"btn-reset-states\"),\n  toast: $(\"toast\")\n};\n\nlet toastTimer = null;\n\nfunction showToast(message, isError) {\n  el.toast.textContent = String(message || \"\");\n  el.toast.classList.toggle(\"is-error\", Boolean(isError));\n  el.toast.hidden = false;\n  if (toastTimer) clearTimeout(toastTimer);\n  toastTimer = setTimeout(() => { el.toast.hidden = true; }, 4200);\n}\n\nfunction errText(err) {\n  return (err && err.message) || String(err);\n}\n\n/**\n * Butoanele își țin eticheta ca cheie de traducere (data-i18n), nu ca text.\n * Așa „ocupat” → „liber” revine la textul corect chiar dacă între timp s-a schimbat limba.\n */\nfunction setButtonBusy(button, busy, busyKey) {\n  if (!button) return;\n  button.disabled = busy;\n  button.setAttribute(\"aria-busy\", busy ? \"true\" : \"false\");\n  if (busy && busyKey) {\n    button.textContent = t(busyKey);\n  } else if (!busy) {\n    const key = button.getAttribute(\"data-i18n\");\n    if (key) button.textContent = t(key);\n  }\n}\n\n/** Schimbă cheia unui element și îl re-traduce pe loc. */\nfunction setKey(node, key) {\n  node.setAttribute(\"data-i18n\", key);\n  node.textContent = t(key);\n}\n\n/** Apel la server cu buton ocupat + toast de eroare: tiparul repetat de 15 ori, scris o dată. */\nfunction callApi(method, args, opts) {\n  const o = opts || {};\n  if (o.button) setButtonBusy(o.button, true, o.busyKey || \"ui.busy.saving\");\n  const runner = google.script.run\n    .withSuccessHandler(res => {\n      if (o.button) setButtonBusy(o.button, false);\n      if (o.onOk) o.onOk(res);\n    })\n    .withFailureHandler(err => {\n      if (o.button) setButtonBusy(o.button, false);\n      if (o.onFail) o.onFail(err);\n      else showToast(errText(err), true);\n    });\n  // runner[method](...) și nu .apply(null): runner-ul Google își vrea `this`.\n  runner[method](...(args || []));\n}\n\nfunction switchTab(tabName) {\n  state.activeTab = tabName;\n  const isDash = tabName === \"dashboard\";\n  // Butoane într-un <nav>, nu taburi ARIA: aria-current spune cititorului de ecran unde ești.\n  if (isDash) { el.tabDashboard.setAttribute(\"aria-current\", \"page\"); el.tabConfig.removeAttribute(\"aria-current\"); }\n  else { el.tabConfig.setAttribute(\"aria-current\", \"page\"); el.tabDashboard.removeAttribute(\"aria-current\"); }\n  el.panelDashboard.hidden = !isDash;\n  el.panelConfig.hidden = isDash;\n}\n\n// Iconița spune starea și fără culoare: daltoniștii văd un X, nu doar „un roșu”.\n// SVG_NS vine din ui/js/Chart (toate modulele împart același scope global).\nconst BADGE_ICON = { ok: \"online\", down: \"offline\", ssl: \"shield\", content: \"warning\", warn: \"warning\" };\n\nfunction makeIcon(name, className) {\n  const svg = document.createElementNS(SVG_NS, \"svg\");\n  svg.setAttribute(\"class\", className || \"wm-icon\");\n  svg.setAttribute(\"aria-hidden\", \"true\");\n  const use = document.createElementNS(SVG_NS, \"use\");\n  use.setAttribute(\"href\", `#i-${name}`);\n  svg.appendChild(use);\n  return svg;\n}\n\nfunction fillBadge(node, text, variant) {\n  clearNode(node);\n  const icon = BADGE_ICON[variant];\n  if (icon) {\n    node.appendChild(makeIcon(icon, \"badge-icon\"));\n  } else {\n    const dot = document.createElement(\"span\");\n    dot.className = \"badge-dot\";\n    node.appendChild(dot);\n  }\n  node.appendChild(document.createTextNode(text));\n}\n\nfunction createBadge(text, variant) {\n  const span = document.createElement(\"span\");\n  span.className = `badge badge-${variant}`;\n  fillBadge(span, text, variant);\n  return span;\n}\n\nfunction setBadge(node, text, variant) {\n  node.className = `badge badge-${variant}`;\n  node.removeAttribute(\"data-i18n\");\n  fillBadge(node, text, variant);\n}\n\nfunction clearNode(node) {\n  while (node.firstChild) node.removeChild(node.firstChild);\n}\n\nfunction makeButton(label, className, onClick) {\n  const b = document.createElement(\"button\");\n  b.type = \"button\";\n  b.className = className;\n  b.textContent = label;\n  b.addEventListener(\"click\", onClick);\n  return b;\n}\n\nfunction getTargetColor(targetName) {\n  const targets = (state.data && state.data.targets) || [];\n  const idx = targets.findIndex(x => x.name === targetName);\n  return SERIES_PALETTE[(idx < 0 ? 0 : idx) % SERIES_PALETTE.length];\n}\n\n/** Eticheta tipului de eroare din jurnal: codul neutru (TIMEOUT...) devine text în limba curentă. */\nfunction errorLabel(code) {\n  if (!code || code === \"-\") return t(\"badge.down\");\n  const key = `err.${code}.label`;\n  const txt = t(key);\n  return txt === key ? code : txt;\n}\n      /* ===================================================================================\n * ui/js/Chart — graficul timpului de răspuns (SVG desenat de mână, zero biblioteci)\n * Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)\n *\n * De ce fără Chart.js: 200 KB pentru o linie și câteva puncte e taxă pe fiecare deschidere\n * a panoului, iar CSP-ul Apps Script ar mai cere și un CDN extern. SVG-ul e gata în 2 ms.\n * =================================================================================== */\n\nconst SVG_NS = \"http://www.w3.org/2000/svg\";\nconst CHART_W = 920;\nconst CHART_H = 250;\n\nfunction svgNode(tag, attrs) {\n  const n = document.createElementNS(SVG_NS, tag);\n  for (const k in attrs) n.setAttribute(k, String(attrs[k]));\n  return n;\n}\n\nfunction renderChartFilters(targets) {\n  clearNode(el.chartFilterPills);\n  const options = [{ id: \"ALL\", label: t(\"chart.all\"), color: null }].concat(\n    targets.map((x, idx) => ({ id: x.name, label: x.name, color: SERIES_PALETTE[idx % SERIES_PALETTE.length] }))\n  );\n\n  for (const opt of options) {\n    const btn = document.createElement(\"button\");\n    btn.type = \"button\";\n    btn.className = \"pill-btn\";\n    btn.setAttribute(\"aria-pressed\", state.chartFilter === opt.id ? \"true\" : \"false\");\n    if (opt.color) {\n      const swatch = document.createElement(\"span\");\n      swatch.className = \"series-swatch\";\n      swatch.style.backgroundColor = opt.color;\n      btn.appendChild(swatch);\n    }\n    btn.appendChild(document.createTextNode(opt.label));\n    btn.addEventListener(\"click\", () => {\n      state.chartFilter = opt.id;\n      renderChartFilters(targets);\n      renderLatencyChart();\n    });\n    el.chartFilterPills.appendChild(btn);\n  }\n}\n\nfunction collectChartPoints() {\n  let pts = (state.data.history || []).filter(h => {\n    if (state.chartFilter !== \"ALL\" && h.target !== state.chartFilter) return false;\n    return Number(h.responseTime) > 0 || h.status === \"UNAVAILABLE\";\n  });\n  if (pts.length > 0) return pts;\n\n  // Fără foaie de calcul nu avem istoric: arătăm măcar ultima măsurătoare a fiecărui site.\n  return (state.data.targets || [])\n    .filter(x => state.chartFilter === \"ALL\" || x.name === state.chartFilter)\n    .filter(x => x.state && (x.state.responseTime > 0 || x.state.lastCheckMs > 0))\n    .map(x => ({\n      timestamp: x.state.lastCheckTime,\n      target: x.name,\n      status: x.state.status,\n      httpCode: x.state.httpCode,\n      responseTime: x.state.responseTime\n    }));\n}\n\nfunction renderLatencyChart() {\n  const svg = el.latencySvg;\n  clearNode(svg);\n  el.chartTooltip.hidden = true;\n  state.chartPoints = [];\n  el.chartSummary.textContent = \"\";\n  if (!state.data) return;\n\n  const rawPoints = collectChartPoints();\n  // Graficul e un desen; cine folosește cititorul de ecran primește aceleași puncte spuse în cuvinte.\n  el.chartSummary.textContent = rawPoints.length\n    ? t(\"chart.summary\", {\n        list: rawPoints.map(p => {\n          const up = p.status === \"OPERATIONAL\";\n          // Un site care n-a răspuns deloc nu are cod și nici timp; „cod —, 0 ms” ar suna ca o măsurătoare.\n          const measured = up || p.httpCode ? `, ${t(\"chart.code\", { code: p.httpCode || \"—\", ms: p.responseTime })}` : \"\";\n          return `${p.target}, ${up ? t(\"chart.up\") : t(\"chart.down\")}${measured}, ${p.timestamp}`;\n        }).join(\"; \")\n      })\n    : t(\"chart.empty\");\n  const padL = 56, padR = 24, padT = 24, padB = 34;\n  const plotW = CHART_W - padL - padR;\n  const plotH = CHART_H - padT - padB;\n\n  if (rawPoints.length === 0) {\n    const txt = svgNode(\"text\", {\n      x: CHART_W / 2, y: CHART_H / 2, \"text-anchor\": \"middle\",\n      fill: \"var(--color-text-secondary)\", \"font-size\": 13\n    });\n    txt.textContent = t(\"chart.empty\");\n    svg.appendChild(txt);\n    return;\n  }\n\n  const maxMs = Math.max(200, ...rawPoints.map(p => Number(p.responseTime) || 0));\n  const yMax = Math.ceil(maxMs * 1.18 / 50) * 50;\n\n  [0, 0.5, 1].forEach(ratio => {\n    const y = padT + plotH - ratio * plotH;\n    svg.appendChild(svgNode(\"line\", {\n      x1: padL, x2: CHART_W - padR, y1: y, y2: y,\n      stroke: \"var(--color-border)\", \"stroke-dasharray\": ratio === 0 ? \"none\" : \"4 4\"\n    }));\n    const label = svgNode(\"text\", {\n      x: padL - 8, y: y + 4, \"text-anchor\": \"end\", fill: \"var(--color-text-muted)\",\n      \"font-family\": \"var(--font-mono)\", \"font-size\": 11\n    });\n    label.textContent = `${Math.round(ratio * yMax)}ms`;\n    svg.appendChild(label);\n  });\n\n  const coords = rawPoints.map((pt, idx) => {\n    const x = rawPoints.length === 1 ? padL + plotW / 2 : padL + (idx / (rawPoints.length - 1)) * plotW;\n    const val = Math.max(0, Number(pt.responseTime) || 0);\n    return { x, y: padT + plotH - (val / yMax) * plotH, raw: pt, seriesColor: getTargetColor(pt.target) };\n  });\n  state.chartPoints = coords;\n\n  // Grupăm pe site, ca să nu tragem linii false între domenii diferite în modul „toate”.\n  const byTarget = new Map();\n  coords.forEach(c => {\n    if (!byTarget.has(c.raw.target)) byTarget.set(c.raw.target, []);\n    byTarget.get(c.raw.target).push(c);\n  });\n\n  byTarget.forEach((series, name) => {\n    if (series.length < 2) return;\n    const stroke = state.chartFilter === \"ALL\" ? getTargetColor(name) : \"var(--color-accent)\";\n    const poly = series.map(c => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(\" \");\n    if (byTarget.size === 1) {\n      const base = padT + plotH;\n      // Gradient vertical: plin sub vârfuri, transparent la bază. Arată „volumul” timpului de răspuns.\n      const defs = svgNode(\"defs\", {});\n      const grad = svgNode(\"linearGradient\", { id: \"wm-area\", x1: 0, y1: 0, x2: 0, y2: 1 });\n      grad.appendChild(svgNode(\"stop\", { offset: \"0%\", \"stop-color\": stroke, \"stop-opacity\": 0.32 }));\n      grad.appendChild(svgNode(\"stop\", { offset: \"100%\", \"stop-color\": stroke, \"stop-opacity\": 0 }));\n      defs.appendChild(grad);\n      svg.appendChild(defs);\n      svg.appendChild(svgNode(\"polygon\", {\n        points: `${series[0].x.toFixed(1)},${base} ${poly} ${series[series.length - 1].x.toFixed(1)},${base}`,\n        fill: \"url(#wm-area)\"\n      }));\n    }\n    svg.appendChild(svgNode(\"polyline\", {\n      points: poly, fill: \"none\", stroke: stroke, \"stroke-width\": 2.2, \"stroke-linejoin\": \"round\", \"stroke-linecap\": \"round\",\n      class: \"chart-line\"\n    }));\n    // Ultima măsurătoare are un inel care bate: „aici suntem acum”.\n    const last = series[series.length - 1];\n    svg.appendChild(svgNode(\"circle\", { cx: last.x.toFixed(1), cy: last.y.toFixed(1), r: 4, fill: stroke, class: \"chart-now\" }));\n  });\n\n  svg.appendChild(svgNode(\"line\", {\n    id: \"chart-crosshair\", y1: padT, y2: padT + plotH,\n    stroke: \"var(--color-text-muted)\", \"stroke-dasharray\": \"3 3\", visibility: \"hidden\"\n  }));\n\n  coords.forEach((c, idx) => {\n    const isDown = c.raw.status !== \"OPERATIONAL\";\n    const isSlow = Number(c.raw.responseTime) > 1500;\n    const color = isDown ? \"var(--color-danger)\"\n      : (isSlow ? \"var(--color-warn)\" : (byTarget.size > 1 ? c.seriesColor : \"var(--color-accent)\"));\n    const circle = svgNode(\"circle\", {\n      cx: c.x.toFixed(1), cy: c.y.toFixed(1), r: coords.length > 45 ? 3.2 : 4.6,\n      fill: color, stroke: \"var(--color-bg-surface)\", \"stroke-width\": 1.4\n    });\n    circle.style.cursor = \"pointer\";\n    circle.addEventListener(\"mouseenter\", () => showChartPointTooltip(idx));\n    circle.addEventListener(\"click\", () => showChartPointTooltip(idx));\n    svg.appendChild(circle);\n  });\n\n  const axisLabel = (x, anchor, text) => {\n    const n = svgNode(\"text\", {\n      x: x, y: CHART_H - 10, \"text-anchor\": anchor, fill: \"var(--color-text-muted)\",\n      \"font-family\": \"var(--font-mono)\", \"font-size\": 10\n    });\n    n.textContent = String(text || \"\").slice(5, 16);\n    svg.appendChild(n);\n  };\n  axisLabel(padL, \"start\", rawPoints[0].timestamp);\n  if (rawPoints.length > 1) axisLabel(CHART_W - padR, \"end\", rawPoints[rawPoints.length - 1].timestamp);\n}\n\nfunction snapChartPointer(clientX) {\n  if (!state.chartPoints.length) return;\n  const rect = el.chartShell.getBoundingClientRect();\n  if (rect.width <= 0) return;\n  const svgX = ((clientX - rect.left) / rect.width) * CHART_W;\n  let best = 0;\n  let bestDist = Infinity;\n  for (let i = 0; i < state.chartPoints.length; i++) {\n    const d = Math.abs(state.chartPoints[i].x - svgX);\n    if (d < bestDist) { bestDist = d; best = i; }\n  }\n  showChartPointTooltip(best);\n}\n\nfunction showChartPointTooltip(index) {\n  const pt = state.chartPoints[index];\n  if (!pt) return;\n\n  const crosshair = document.getElementById(\"chart-crosshair\");\n  if (crosshair) {\n    crosshair.setAttribute(\"x1\", pt.x.toFixed(1));\n    crosshair.setAttribute(\"x2\", pt.x.toFixed(1));\n    crosshair.setAttribute(\"visibility\", \"visible\");\n  }\n\n  clearNode(el.chartTooltip);\n  const line = (text, cls, style) => {\n    const d = document.createElement(\"div\");\n    if (cls) d.className = cls;\n    if (style) Object.assign(d.style, style);\n    d.textContent = text;\n    el.chartTooltip.appendChild(d);\n  };\n  line(`${pt.raw.target} · ${pt.raw.status === \"OPERATIONAL\" ? t(\"chart.up\") : t(\"chart.down\")}`, \"\", { fontWeight: \"700\" });\n  line(pt.raw.timestamp, \"tabular\", { color: \"var(--color-text-secondary)\" });\n  line(t(\"chart.code\", { code: pt.raw.httpCode || \"—\", ms: pt.raw.responseTime }), \"tabular\", { marginTop: \"4px\" });\n\n  const shellRect = el.chartShell.getBoundingClientRect();\n  const leftPx = (pt.x / CHART_W) * shellRect.width;\n  el.chartTooltip.style.left = `${Math.min(Math.max(12, leftPx - 92), Math.max(12, shellRect.width - 205))}px`;\n  el.chartTooltip.style.top = \"12px\";\n  el.chartTooltip.hidden = false;\n}\n\nfunction hideChartPointer() {\n  el.chartTooltip.hidden = true;\n  const crosshair = document.getElementById(\"chart-crosshair\");\n  if (crosshair) crosshair.setAttribute(\"visibility\", \"hidden\");\n}\n      /* ===================================================================================\n * ui/js/Dashboard — tab-ul „Panou”: KPI-uri, cardurile site-urilor, jurnalul\n * Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)\n * =================================================================================== */\n\nfunction renderKpis(data) {\n  const targets = data.targets || [];\n  const active = targets.filter(x => x.enabled);\n  const online = active.filter(x => x.state && x.state.status === \"OPERATIONAL\" && x.state.httpCode > 0);\n  const down = active.filter(x => x.state && x.state.status === \"UNAVAILABLE\");\n  const paused = targets.length - active.length;\n\n  // Media ponderată pe numărul de verificări: un site verificat la 1 minut cântărește\n  // mai mult decât unul verificat la o oră, exact cum ar trebui.\n  let okSum = 0;\n  let totalSum = 0;\n  active.forEach(x => {\n    if (typeof x.uptimePct === \"number\" && x.checks7d > 0) {\n      okSum += (x.uptimePct / 100) * x.checks7d;\n      totalSum += x.checks7d;\n    }\n  });\n  if (totalSum > 0) {\n    el.kpiUptime.textContent = `${fmtNum((okSum / totalSum) * 100, 2)}%`;\n    el.kpiUptimeMeta.textContent = t(\"kpi.uptime.checks\", { n: totalSum });\n  } else {\n    el.kpiUptime.textContent = \"--%\";\n    el.kpiUptimeMeta.textContent = t(\"kpi.uptime.none\");\n  }\n\n  el.kpiOnline.textContent = `${online.length} / ${active.length}`;\n  el.kpiOnlineMeta.textContent = down.length > 0\n    ? t(\"kpi.online.problems\", { n: down.length })\n    : (paused > 0 ? t(\"kpi.online.allPaused\", { n: paused }) : t(\"kpi.online.all\"));\n  el.kpiOnline.style.color = down.length > 0 ? \"var(--color-danger)\" : \"\";\n\n  const latencies = online.map(x => Number(x.state.responseTime) || 0).filter(ms => ms > 0);\n  if (latencies.length > 0) {\n    el.kpiLatency.textContent = `${Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)} ms`;\n    el.kpiLatencyMeta.textContent = t(\"kpi.lat.range\", { a: Math.min(...latencies), b: Math.max(...latencies) });\n  } else {\n    el.kpiLatency.textContent = \"-- ms\";\n    el.kpiLatencyMeta.textContent = t(\"kpi.lat.none\");\n  }\n\n  el.kpiEngineStatus.textContent = data.triggerActive ? t(\"kpi.eng.on\") : t(\"kpi.eng.off\");\n  el.kpiEngineStatus.style.color = data.triggerActive ? \"var(--color-accent)\" : \"var(--color-warn)\";\n  // Punctul viu de lângă logo bate doar cât verificarea automată chiar rulează.\n  document.documentElement.setAttribute(\"data-engine\", data.triggerActive ? \"on\" : \"off\");\n\n  // Canalele vin de la server (60_Channels): o singură sursă de adevăr pentru „cine primește alerte”.\n  const names = (data.channels || []).map(id => t(`ch.${id}`));\n  if (data.calendar && data.calendar.enabled) names.push(t(\"ch.calendar\"));\n  el.kpiEngineMeta.textContent = names.length > 0 ? t(\"kpi.eng.channels\", { list: names.join(\", \") }) : t(\"kpi.eng.none\");\n  el.kpiEngineMeta.style.color = names.length > 0 ? \"\" : \"var(--color-danger)\";\n\n  renderHero({ active: active.length, online: online.length, down: down.length, triggerActive: data.triggerActive, meta: el.kpiOnlineMeta.textContent });\n}\n\n/**\n * O frază, o culoare, un semn. Ordinea contează: o problemă reală bate „verificarea e oprită”,\n * pentru că un site picat e picat și când nu-l mai verifici.\n */\nfunction renderHero(s) {\n  let mode = \"ok\";\n  if (s.active === 0) mode = \"empty\";\n  else if (s.down > 0) mode = \"bad\";\n  else if (!s.triggerActive) mode = \"idle\";\n  el.hero.setAttribute(\"data-state\", mode);\n  setTextKeyless(el.heroTitle, t(`hero.${mode}`));\n  el.heroSub.textContent = s.active === 0 ? t(\"hero.emptySub\") : t(\"hero.sub\", { a: s.online, b: s.active, meta: s.meta });\n  el.heroGlyph.setAttribute(\"href\", { ok: \"#i-online\", bad: \"#i-offline\", idle: \"#i-timer\", empty: \"#i-pulse\" }[mode]);\n}\n\nfunction runSingleProbe(name, button) {\n  callApi(\"apiRunSingleTargetCheck\", [name], {\n    button: button,\n    busyKey: \"ui.busy.checking\",\n    onOk: payload => {\n      applyDashboardPayload(payload);\n      showToast(t(\"card.checkedToast\", { name: name }));\n    }\n  });\n}\n\nfunction targetBadge(x) {\n  const s = x.state || {};\n  const cat = s.errorCategory || \"down\";\n  if (!x.enabled) return createBadge(t(\"badge.paused\"), \"muted\");\n  if (s.status === \"UNAVAILABLE\") return createBadge(t(CATEGORY_LABEL_KEY[cat] || \"badge.down\"), CATEGORY_BADGE[cat] || \"down\");\n  if (s.httpCode > 0) return createBadge(t(\"badge.up\"), \"ok\");\n  return createBadge(t(\"badge.unchecked\"), \"warn\");\n}\n\nfunction renderTargetCards(targets) {\n  clearNode(el.targetsCardsGrid);\n\n  if (!targets || targets.length === 0) {\n    const empty = document.createElement(\"div\");\n    empty.className = \"card empty-card\";\n    empty.textContent = t(\"sites.empty\");\n    el.targetsCardsGrid.appendChild(empty);\n    return;\n  }\n\n  const failThreshold = (state.data && state.data.failureThreshold) || 2;\n\n  targets.forEach((x, index) => {\n    const s = x.state || {};\n    const card = document.createElement(\"article\");\n    card.className = `target-card${x.enabled ? \"\" : \" is-disabled\"}`;\n    if (x.enabled && s.status === \"UNAVAILABLE\") card.setAttribute(\"data-cat\", s.errorCategory || \"down\");\n\n    const top = document.createElement(\"div\");\n    top.className = \"target-top\";\n    const titleWrap = document.createElement(\"div\");\n    const h3 = document.createElement(\"h3\");\n    h3.className = \"target-name\";\n    h3.textContent = x.name;\n    const link = document.createElement(\"a\");\n    link.className = \"target-url\";\n    link.href = x.url;\n    link.target = \"_blank\";\n    link.rel = \"noopener noreferrer\";\n    link.textContent = x.url;\n    titleWrap.appendChild(h3);\n    titleWrap.appendChild(link);\n    top.appendChild(titleWrap);\n    top.appendChild(targetBadge(x));\n    card.appendChild(top);\n\n    const metrics = document.createElement(\"div\");\n    metrics.className = \"target-metrics\";\n    [\n      { label: t(\"m.code\"), val: s.httpCode ? String(s.httpCode) : \"-\" },\n      { label: t(\"m.response\"), val: s.responseTime ? `${s.responseTime} ms` : \"-\" },\n      { label: t(\"m.days7\"), val: typeof x.uptimePct === \"number\" ? `${fmtNum(x.uptimePct, 1)}%` : \"-\" },\n      { label: t(\"m.every\"), val: t(\"m.everyVal\", { n: x.pollingIntervalMinutes }) }\n    ].forEach(c => {\n      const cell = document.createElement(\"div\");\n      const l = document.createElement(\"div\");\n      l.className = \"metric-cell-label\";\n      l.textContent = c.label;\n      const v = document.createElement(\"div\");\n      v.className = \"metric-cell-val tabular\";\n      v.textContent = c.val;\n      cell.appendChild(l);\n      cell.appendChild(v);\n      metrics.appendChild(cell);\n    });\n    card.appendChild(metrics);\n\n    if (x.enabled && s.status === \"UNAVAILABLE\") {\n      const reason = document.createElement(\"div\");\n      reason.className = \"target-reason\";\n      reason.setAttribute(\"data-cat\", s.errorCategory || \"down\");\n      reason.textContent = t(\"card.reason\", {\n        label: s.lastErrorLabel || t(\"badge.down\"),\n        t: String(s.lastStateChange || \"\").slice(11, 16) || \"?\"\n      });\n      card.appendChild(reason);\n    }\n\n    // Ce verificăm la site-ul ăsta și cât mai e până la alertă.\n    const capStrip = document.createElement(\"div\");\n    capStrip.className = \"cap-strip\";\n    const tags = [x.validateSsl ? t(\"tag.sslOn\") : t(\"tag.sslOff\"), x.followRedirects ? t(\"tag.redirOn\") : t(\"tag.redirOff\")];\n    if (x.expectedBodySubstring || (x.forbiddenBodySubstrings && x.forbiddenBodySubstrings.length > 0)) tags.push(t(\"tag.content\"));\n    if (s.calendarIncidentOpen) tags.push(t(\"tag.calendar\"));\n    tags.forEach(label => {\n      const tag = document.createElement(\"span\");\n      tag.className = \"cap-tag\";\n      tag.textContent = label;\n      capStrip.appendChild(tag);\n    });\n    if (s.consecutiveFailures > 0) {\n      const failTag = document.createElement(\"span\");\n      failTag.className = \"cap-tag is-alert\";\n      failTag.textContent = s.consecutiveFailures >= failThreshold\n        ? t(\"tag.failsRow\", { n: s.consecutiveFailures })\n        : t(\"tag.failOf\", { n: s.consecutiveFailures, m: failThreshold });\n      capStrip.appendChild(failTag);\n    }\n    card.appendChild(capStrip);\n\n    const footer = document.createElement(\"div\");\n    footer.className = \"target-footer\";\n    const lastChk = document.createElement(\"span\");\n    lastChk.className = \"tabular\";\n    lastChk.textContent = s.lastCheckMs > 0 ? t(\"card.last\", { t: s.lastCheckTime }) : t(\"card.never\");\n\n    const actions = document.createElement(\"div\");\n    actions.className = \"target-actions\";\n    const probeBtn = makeButton(t(\"card.check\"), \"btn btn-sm\", () => runSingleProbe(x.name, probeBtn));\n    probeBtn.setAttribute(\"data-i18n\", \"card.check\");\n    actions.appendChild(probeBtn);\n    actions.appendChild(makeButton(t(\"card.edit\"), \"btn btn-sm\", () => {\n      switchTab(\"config\");\n      loadTargetIntoEditor(index);\n    }));\n    footer.appendChild(lastChk);\n    footer.appendChild(actions);\n    card.appendChild(footer);\n\n    el.targetsCardsGrid.appendChild(card);\n  });\n}\n\nfunction renderAuditTable(history) {\n  clearNode(el.auditTableBody);\n  const rows = (history || []).slice().reverse().slice(0, 30);\n\n  if (rows.length === 0) {\n    const tr = document.createElement(\"tr\");\n    const td = document.createElement(\"td\");\n    td.colSpan = 7;\n    td.style.color = \"var(--color-text-secondary)\";\n    td.textContent = t(\"log.empty\");\n    tr.appendChild(td);\n    el.auditTableBody.appendChild(tr);\n    return;\n  }\n\n  rows.forEach(row => {\n    const tr = document.createElement(\"tr\");\n    const cell = (text, cls) => {\n      const td = document.createElement(\"td\");\n      if (cls) td.className = cls;\n      td.textContent = text;\n      tr.appendChild(td);\n      return td;\n    };\n    const ok = row.status === \"OPERATIONAL\";\n\n    cell(row.timestamp, \"tabular\");\n    cell(row.target).style.fontWeight = \"600\";\n    const tdStatus = document.createElement(\"td\");\n    tdStatus.appendChild(createBadge(ok ? t(\"badge.up\") : t(\"badge.down\"), ok ? \"ok\" : \"down\"));\n    tr.appendChild(tdStatus);\n    cell(row.httpCode ? String(row.httpCode) : \"-\", \"tabular\");\n    cell(row.responseTime ? `${row.responseTime} ms` : \"-\", \"tabular\");\n\n    // Întâi eticheta pe înțelesul oricui, apoi mesajul tehnic pentru cine îl vrea.\n    const detail = row.errorDetails && row.errorDetails !== \"-\" ? row.errorDetails : \"\";\n    const label = ok ? t(\"log.ok\") : errorLabel(row.errorType);\n    const tdErr = cell(!ok && detail ? `${label} — ${detail}` : label);\n    tdErr.style.color = \"var(--color-text-secondary)\";\n    if (!ok && detail) tdErr.title = detail;\n\n    cell(row.alertSent === true ? t(\"log.sent\") : \"-\", \"tabular\");\n    el.auditTableBody.appendChild(tr);\n  });\n}\n      /* ===================================================================================\n * ui/js/Settings — tab-ul „Setări”: site-uri, editor, canale de alertă, întreținere\n * Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)\n *\n * Regula formularelor: cât timp omul scrie într-un card (flag-ul *Dirty), auto-refresh-ul\n * nu-i suprascrie câmpurile. Altfel, la fiecare minut, i-ar dispărea ce a tastat.\n * =================================================================================== */\n\nconst DEFAULT_FORBIDDEN = \"error establishing a database connection, fatal error:, account suspended\";\n\n/* ---------- Lista de site-uri ---------- */\n\nfunction renderConfigTargets(targets) {\n  clearNode(el.configTargetsList);\n  if (targets.length === 0) {\n    const p = document.createElement(\"p\");\n    p.style.color = \"var(--color-text-secondary)\";\n    p.textContent = t(\"cfg.sites.empty\");\n    el.configTargetsList.appendChild(p);\n    return;\n  }\n\n  targets.forEach((x, idx) => {\n    const row = document.createElement(\"div\");\n    row.className = \"config-target-row\";\n\n    const info = document.createElement(\"div\");\n    const titleLine = document.createElement(\"div\");\n    titleLine.className = \"config-title-line\";\n    const strong = document.createElement(\"strong\");\n    strong.textContent = x.name;\n    titleLine.appendChild(strong);\n    titleLine.appendChild(createBadge(x.enabled ? t(\"ui.common.active\") : t(\"badge.paused\"), x.enabled ? \"ok\" : \"muted\"));\n    const sub = document.createElement(\"div\");\n    sub.className = \"tabular config-sub\";\n    sub.textContent = t(\"cfg.sub\", { url: x.url, n: x.pollingIntervalMinutes, ssl: x.validateSsl ? t(\"cfg.ssl.on\") : t(\"cfg.ssl.off\") });\n    info.appendChild(titleLine);\n    info.appendChild(sub);\n\n    const btns = document.createElement(\"div\");\n    btns.className = \"config-btns\";\n    btns.appendChild(makeButton(x.enabled ? t(\"cfg.pause\") : t(\"cfg.resume\"), \"btn btn-sm\", () => toggleTargetEnabled(idx)));\n    btns.appendChild(makeButton(t(\"card.edit\"), \"btn btn-sm\", () => loadTargetIntoEditor(idx)));\n    btns.appendChild(makeButton(\n      state.pendingDeleteIndex === idx ? t(\"cfg.confirmDelete\") : t(\"cfg.delete\"),\n      \"btn btn-danger btn-sm\",\n      () => handleDeleteTarget(idx)\n    ));\n\n    row.appendChild(info);\n    row.appendChild(btns);\n    el.configTargetsList.appendChild(row);\n  });\n}\n\nfunction renderConfigView(data) {\n  renderConfigTargets(data.targets || []);\n  renderTelegramCard(data.telegram || {});\n  renderMailCard(data.email || {});\n  renderCalendarCard(data.calendar || {}, data.targets || []);\n  renderHookCard(data.webhooks || { hooks: [], presets: [], max: 5 });\n  renderDiscordCard(data.discord || {}, data.webhooks || { hooks: [] });\n  renderGoogleChatCard(data.googleChat || {}, data.webhooks || { hooks: [] });\n  renderCustomHookCard(data.customHooks || { hooks: [] });\n  applyFolding(data);\n\n  setBadge(el.triggerBadge, data.triggerActive ? t(\"kpi.eng.on\") : t(\"kpi.eng.off\"), data.triggerActive ? \"ok\" : \"warn\");\n  setKey(el.btnToggleTrigger, data.triggerActive ? \"trg.stop\" : \"trg.start\");\n  el.btnToggleTrigger.className = data.triggerActive ? \"btn btn-danger\" : \"btn btn-primary\";\n  // Ritmul verificărilor, în cuvinte, lângă butonul care îl pornește: omul vede ce a ales fără să mai deschidă altă pagină.\n  const m = data.monitor;\n  if (m) {\n    el.monitorSummary.textContent = t(\"trg.summary\", {\n      n: m.intervalMinutes, s: m.fetchTimeoutSeconds, r: m.confirmationRetries, u: m.quota.usedMinutes, b: m.quota.budgetMinutes\n    });\n    if (!state.monDirty) fillMonitorForm(m);\n  }\n  if (data.quickSettingsUrl) {\n    el.linkQuickSettings.href = data.quickSettingsUrl;\n    el.linkQuickSettings.hidden = false;\n  } else {\n    el.linkQuickSettings.hidden = true;\n  }\n}\n\n/* ---------- Serviciile oprite se strâng ----------\n * Un serviciu e „oprit” doar când nu e nici pornit, nici pe jumătate configurat: unul pornit cu o\n * adresă lipsă are o problemă de rezolvat, deci rămâne deschis. Ce deschizi tu rămâne deschis\n * până reîncarci pagina, chiar dacă datele se reîmprospătează între timp.\n */\nfunction serviceStates(d) {\n  const any = (x, ...keys) => Boolean(x) && keys.some(k => Boolean(x[k]));\n  return [\n    [\"mail-card\", any(d.email, \"enabled\", \"wanted\")],\n    [\"tg-card\", any(d.telegram, \"configured\")],\n    [\"dc-card\", any(d.discord, \"enabled\", \"wanted\")],\n    [\"gc-card\", any(d.googleChat, \"enabled\", \"wanted\")],\n    [\"hook-card\", any(d.webhooks, \"enabled\", \"wanted\")],\n    [\"cw-card\", Boolean(d.customHooks && (d.customHooks.hooks || []).some(h => h.enabled))],\n    [\"cal-card\", any(d.calendar, \"enabled\")]\n  ];\n}\n\nfunction foldButtonFor(card) {\n  let btn = card.querySelector(\":scope > .section-header > .fold-btn\");\n  if (!btn) {\n    btn = document.createElement(\"button\");\n    btn.type = \"button\";\n    btn.className = \"btn btn-sm fold-btn\";\n    btn.setAttribute(\"aria-controls\", card.id);\n    btn.addEventListener(\"click\", () => {\n      if (state.unfolded.has(card.id)) state.unfolded.delete(card.id);\n      else state.unfolded.add(card.id);\n      applyFolding(state.data || {});\n      // După ce se deschide, cititorul de ecran ajunge direct la primul câmp al serviciului.\n      if (state.unfolded.has(card.id)) {\n        const first = card.querySelector(\"form input, form select, form textarea, .btn-add, button:not(.fold-btn)\");\n        if (first) first.focus();\n      }\n    });\n    card.querySelector(\":scope > .section-header\").appendChild(btn);\n  }\n  return btn;\n}\n\nfunction applyFolding(d) {\n  el.foldOffSwitch.checked = state.foldOff;\n  serviceStates(d).forEach(([id, on]) => {\n    const card = $(id);\n    if (!card) return;\n    const off = !on;\n    const btn = foldButtonFor(card);\n    const folded = state.foldOff && off && !state.unfolded.has(id);\n    card.classList.toggle(\"is-folded\", folded);\n    btn.hidden = !(state.foldOff && off);\n    btn.setAttribute(\"aria-expanded\", folded ? \"false\" : \"true\");\n    const name = card.querySelector(\".section-title\").textContent.trim();\n    btn.textContent = t(folded ? \"fold.open\" : \"fold.close\");\n    btn.setAttribute(\"aria-label\", `${t(folded ? \"fold.open\" : \"fold.close\")}: ${name}`);\n  });\n}\n\n/* ---------- Setările de verificare (aceleași ca pagina de setări rapide) ---------- */\n\nfunction fillMonitorForm(m) {\n  const radio = $(`mon-interval-${m.intervalMinutes}`);\n  if (radio) radio.checked = true;\n  el.monTimeout.value = String(m.fetchTimeoutSeconds);\n  el.monRetries.value = String(m.confirmationRetries);\n  [el.monTimeout, el.monRetries].forEach(f => f.removeAttribute(\"aria-invalid\"));\n}\n\n/** Aceleași limite ca serverul, verificate înainte de trimitere: focusul ajunge direct pe câmpul greșit. */\nfunction readMonitorForm() {\n  [el.monTimeout, el.monRetries].forEach(f => f.removeAttribute(\"aria-invalid\"));\n  const picked = el.monForm.querySelector('input[name=\"mon-interval\"]:checked');\n  const m = (state.data && state.data.monitor) || {};\n  const L = m.limits || {};\n  const lim = { timeout: [L.TIMEOUT_MIN || 1, L.TIMEOUT_MAX || 30], retries: [L.RETRIES_MIN || 0, L.RETRIES_MAX || 5] };\n  const choices = m.intervalChoices || [1, 5, 10];\n  const bad = (field, message) => {\n    if (field.tagName === \"INPUT\" && field.type !== \"radio\") field.setAttribute(\"aria-invalid\", \"true\");\n    field.focus();\n    showToast(message, true);\n    return null;\n  };\n  if (!picked) return bad($(\"mon-interval-10\"), t(\"set.err.interval\", { list: choices.join(\", \") }));\n  const timeout = Number(el.monTimeout.value);\n  if (!Number.isInteger(timeout) || timeout < lim.timeout[0] || timeout > lim.timeout[1]) {\n    return bad(el.monTimeout, t(\"set.err.timeout\", { a: lim.timeout[0], b: lim.timeout[1] }));\n  }\n  const retries = Number(el.monRetries.value);\n  if (!Number.isInteger(retries) || retries < lim.retries[0] || retries > lim.retries[1]) {\n    return bad(el.monRetries, t(\"set.err.retries\", { a: lim.retries[0], b: lim.retries[1] }));\n  }\n  return { intervalMinutes: Number(picked.value), fetchTimeoutSeconds: timeout, confirmationRetries: retries };\n}\n\nfunction handleMonitorSubmit(e) {\n  e.preventDefault();\n  const input = readMonitorForm();\n  if (!input) return;\n  callApi(\"apiSaveMonitorSettings\", [input], {\n    button: el.btnSaveMon,\n    onOk: payload => {\n      state.monDirty = false;\n      applyDashboardPayload(payload);\n      showToast(`${t(\"mon.savedToast\")} ${el.monitorSummary.textContent}`);\n    }\n  });\n}\n\n/* ---------- Editorul de site ---------- */\n\nfunction resetEditorForm() {\n  state.editingIndex = -1;\n  setKey(el.editorHeading, \"ed.addTitle\");\n  setKey(el.btnSaveTarget, \"ed.add\");\n  el.btnCancelEdit.hidden = true;\n  el.targetForm.reset();\n  el.fCodes.value = \"200\";\n  el.fInterval.value = \"10\";\n  el.fForbiddenBody.value = DEFAULT_FORBIDDEN;\n  el.fEnabled.checked = true;\n  el.fSsl.checked = true;\n  el.fRedirects.checked = true;\n}\n\nfunction loadTargetIntoEditor(index) {\n  const x = ((state.data && state.data.targets) || [])[index];\n  if (!x) return;\n  state.editingIndex = index;\n  // Titlul are parametru, deci nu poate trăi într-un data-i18n simplu: îl scriem direct.\n  el.editorHeading.removeAttribute(\"data-i18n\");\n  el.editorHeading.textContent = t(\"ed.editTitle\", { name: x.name });\n  setKey(el.btnSaveTarget, \"ed.save\");\n  el.btnCancelEdit.hidden = false;\n\n  el.fName.value = x.name;\n  el.fUrl.value = x.url;\n  el.fCodes.value = (x.expectedCodes || [200]).join(\", \");\n  el.fInterval.value = String(x.pollingIntervalMinutes || 10);\n  el.fExpectedBody.value = x.expectedBodySubstring || \"\";\n  el.fForbiddenBody.value = (x.forbiddenBodySubstrings || []).join(\", \");\n  el.fEnabled.checked = Boolean(x.enabled);\n  el.fSsl.checked = x.validateSsl !== false;\n  el.fRedirects.checked = x.followRedirects !== false;\n  el.targetForm.scrollIntoView({ behavior: \"smooth\", block: \"start\" });\n  el.fName.focus({ preventScroll: true });\n}\n\nfunction serializeCurrentTargets() {\n  return ((state.data && state.data.targets) || []).map(x => ({\n    name: x.name,\n    url: x.url,\n    expectedCodes: x.expectedCodes,\n    expectedBodySubstring: x.expectedBodySubstring,\n    forbiddenBodySubstrings: x.forbiddenBodySubstrings,\n    pollingIntervalMinutes: x.pollingIntervalMinutes,\n    validateSsl: x.validateSsl,\n    followRedirects: x.followRedirects,\n    enabled: x.enabled\n  }));\n}\n\nfunction persistTargetsArray(list, successMsg, renameMap) {\n  callApi(\"apiSaveTargets\", [list, renameMap || null], {\n    button: el.btnSaveTarget,\n    onOk: payload => {\n      resetEditorForm();\n      applyDashboardPayload(payload);\n      showToast(successMsg);\n    }\n  });\n}\n\nfunction handleTargetFormSubmit(e) {\n  e.preventDefault();\n  const name = el.fName.value.trim();\n  // Merge și doar domeniul („z3r0.go.ro”); punem https:// în față, cum face și serverul.\n  const typed = el.fUrl.value.trim();\n  const url = typed && !/^[a-z][a-z0-9+.-]*:\\/\\//i.test(typed) ? `https://${typed}` : typed;\n  if (!name || !/^https?:\\/\\/[^\\s/$.?#].[^\\s]*$/i.test(url)) {\n    showToast(t(\"ed.invalid\"), true);\n    return;\n  }\n\n  const codes = el.fCodes.value.split(\",\").map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n) && n >= 100 && n <= 599);\n  const target = {\n    name: name,\n    url: url,\n    expectedCodes: codes.length > 0 ? codes : [200],\n    expectedBodySubstring: el.fExpectedBody.value.trim(),\n    forbiddenBodySubstrings: el.fForbiddenBody.value.split(\",\").map(s => s.trim()).filter(Boolean),\n    pollingIntervalMinutes: Math.min(1440, Math.max(1, parseInt(el.fInterval.value, 10) || 10)),\n    validateSsl: el.fSsl.checked,\n    followRedirects: el.fRedirects.checked,\n    enabled: el.fEnabled.checked\n  };\n\n  const current = serializeCurrentTargets();\n  if (state.editingIndex >= 0 && state.editingIndex < current.length) {\n    const oldName = current[state.editingIndex].name;\n    current[state.editingIndex] = target;\n    persistTargetsArray(current, t(\"ed.savedToast\", { name: name }), oldName !== name ? { [oldName]: name } : null);\n  } else {\n    current.push(target);\n    persistTargetsArray(current, t(\"ed.addedToast\", { name: name }));\n  }\n}\n\nfunction toggleTargetEnabled(index) {\n  const current = serializeCurrentTargets();\n  if (!current[index]) return;\n  current[index].enabled = !current[index].enabled;\n  const name = current[index].name;\n  persistTargetsArray(current, current[index].enabled ? t(\"ed.resumedToast\", { name: name }) : t(\"ed.pausedToast\", { name: name }));\n}\n\nfunction handleDeleteTarget(index) {\n  if (state.pendingDeleteIndex !== index) {\n    state.pendingDeleteIndex = index;\n    renderConfigTargets((state.data && state.data.targets) || []);\n    return;\n  }\n  const current = serializeCurrentTargets();\n  const removed = current.splice(index, 1)[0];\n  persistTargetsArray(current, t(\"ed.deletedToast\", { name: removed ? removed.name : \"\" }));\n}\n\n/* ---------- Telegram ---------- */\n\nfunction renderTelegramCard(tg) {\n  setBadge(el.tgStatusBadge, tg.configured ? t(\"ui.common.active\") : t(\"tg.badge.off\"), tg.configured ? \"ok\" : \"warn\");\n  if (tg.configured) {\n    el.tgToken.placeholder = tg.maskedToken || \"••••\";\n    setTextKeyless(el.tgTokenHint, t(\"tg.tokenSaved\", { mask: tg.maskedToken }));\n    if (!el.tgChat.value) el.tgChat.value = tg.chatId || \"\";\n  } else {\n    el.tgToken.placeholder = \"123456789:ABCdefGHIjklMNO...\";\n    setKey(el.tgTokenHint, \"tg.tokenHint\");\n  }\n}\n\n/** Text cu parametri: scoatem data-i18n ca re-traducerea statică să nu-l calce cu șablonul brut. */\nfunction setTextKeyless(node, text) {\n  node.removeAttribute(\"data-i18n\");\n  node.textContent = text;\n}\n\nfunction handleTelegramSubmit(e) {\n  e.preventDefault();\n  const token = el.tgToken.value.trim();\n  const chat = el.tgChat.value.trim();\n  if (!chat) {\n    showToast(t(\"tg.noChat\"), true);\n    return;\n  }\n  callApi(\"apiSaveTelegramSettings\", [token, chat], {\n    button: el.btnSaveTg,\n    onOk: payload => {\n      el.tgToken.value = \"\";\n      applyDashboardPayload(payload);\n      showToast(t(\"tg.savedToast\"));\n    }\n  });\n}\n\n/* ---------- E-mail ---------- */\n\nfunction renderMailCard(mail) {\n  if (mail.enabled) setBadge(el.mailStatusBadge, t(\"ui.common.active\"), \"ok\");\n  else if (mail.wanted) setBadge(el.mailStatusBadge, t(\"mailui.noAddr\"), \"warn\");\n  else setBadge(el.mailStatusBadge, t(\"ui.common.off\"), \"muted\");\n\n  if (!state.mailDirty) {\n    el.mailEnabled.checked = Boolean(mail.wanted);\n    el.mailHistory.value = mail.historyMode || \"link\";\n    el.mailTo.value = mail.recipients || \"\";\n  }\n  // Fără foaie legată, „link” nu are spre ce arăta: serverul trimite atașament, iar noi spunem de ce.\n  el.mailHistoryHint.hidden = Boolean(mail.sheetLinked) || el.mailHistory.value === \"attach\";\n  if (mail.ownerEmail) el.mailTo.placeholder = mail.ownerEmail;\n}\n\nfunction handleMailSubmit(e) {\n  e.preventDefault();\n  const enabled = el.mailEnabled.checked;\n  callApi(\"apiSaveEmailSettings\", [enabled, el.mailTo.value.trim(), el.mailHistory.value], {\n    button: el.btnSaveMail,\n    onOk: payload => {\n      state.mailDirty = false;\n      applyDashboardPayload(payload);\n      showToast(enabled ? t(\"mailui.onToast\") : t(\"mailui.offToast\"));\n    }\n  });\n}\n\nfunction handleMailTest() {\n  if (state.mailDirty) {\n    showToast(t(\"mailui.saveFirst\"), true);\n    return;\n  }\n  callApi(\"apiSendTestEmail\", [], {\n    button: el.btnTestMail,\n    busyKey: \"ui.busy.sending\",\n    onOk: res => {\n      if (res.attachments > 0) showToast(t(\"mailui.testOkAtt\", { to: res.to, n: res.attachments }));\n      else if (res.linked) showToast(t(\"mailui.testLinked\", { to: res.to }));\n      else showToast(t(\"mailui.testOk\", { to: res.to }));\n    }\n  });\n}\n\n/* ---------- Calendar ---------- */\n\nfunction renderCalendarCard(cal, targets) {\n  const open = targets.filter(x => x.state && x.state.calendarIncidentOpen).length;\n  if (!cal.enabled) setBadge(el.calStatusBadge, t(\"ui.common.off\"), \"muted\");\n  else if (open > 0) setBadge(el.calStatusBadge, t(\"calui.open\", { n: open }), \"warn\");\n  else setBadge(el.calStatusBadge, t(\"ui.common.active\"), \"ok\");\n\n  if (!state.calendarDirty) {\n    el.calEnabled.checked = Boolean(cal.enabled);\n    el.calMode.value = cal.mode || \"dedicated\";\n    el.calCustomId.value = cal.calendarId || \"\";\n    syncCalendarModeUi();\n  }\n  if (cal.enabled && cal.calendarName) setTextKeyless(el.calTargetHint, t(\"calui.writesTo\", { name: cal.calendarName }));\n  else setKey(el.calTargetHint, \"calui.hint\");\n}\n\nfunction syncCalendarModeUi() {\n  el.calCustomBox.hidden = el.calMode.value !== \"custom\";\n}\n\nfunction handleCalendarSubmit(e) {\n  e.preventDefault();\n  const enabled = el.calEnabled.checked;\n  const mode = el.calMode.value;\n  const customId = el.calCustomId.value.trim();\n  if (enabled && mode === \"custom\" && !customId) {\n    showToast(t(\"calui.needId\"), true);\n    return;\n  }\n  callApi(\"apiSaveCalendarSettings\", [enabled, mode, customId], {\n    button: el.btnSaveCal,\n    busyKey: \"ui.busy.verifying\",\n    onOk: payload => {\n      state.calendarDirty = false;\n      applyDashboardPayload(payload);\n      showToast(enabled ? t(\"calui.onToast\") : t(\"calui.offToast\"));\n    }\n  });\n}\n\nfunction handleCalendarTest() {\n  callApi(\"apiSendTestCalendarEvent\", [], {\n    button: el.btnTestCal,\n    busyKey: \"ui.busy.creating\",\n    onOk: res => showToast(t(\"calui.testOk\", { name: res.calendarName, t: String(res.start || \"\").slice(11, 16) }))\n  });\n}\n\n/* ---------- Webhook-uri ---------- */\n\nfunction renderHookCard(hk) {\n  if (hk.enabled) setBadge(el.hookStatusBadge, t(\"ui.common.active\"), \"ok\");\n  else if (hk.wanted) setBadge(el.hookStatusBadge, t(\"hookui.none\"), \"warn\");\n  else setBadge(el.hookStatusBadge, t(\"ui.common.off\"), \"muted\");\n\n  // Ordinea din listă urmează fraza de pe card: întâi serviciile de automatizare, apoi chat-urile.\n  const ORDER = [\"ifttt\", \"generic\", \"ntfy\", \"slack\", \"gchat\", \"discord\"];\n  const rank = id => (ORDER.includes(id) ? ORDER.indexOf(id) : ORDER.length);\n  state.hookPresets = (hk.presets || []).slice().sort((a, b) => rank(a) - rank(b));\n  state.hookMax = hk.max || 5;\n  if (!state.hooksDirty) {\n    el.hookEnabled.checked = Boolean(hk.wanted);\n    el.hookSecret.value = \"\";\n    state.hookRows = (hk.hooks || []).map(h => ({ preset: h.preset, url: \"\", keep: h.index, masked: h.masked }));\n  }\n  if (hk.hasSecret) setTextKeyless(el.hookSecretHint, t(\"hookui.secretSaved\"));\n  else setKey(el.hookSecretHint, \"hookui.secretHint\");\n  renderHookRows();\n}\n\nfunction renderHookRows() {\n  clearNode(el.hookRows);\n  if (state.hookRows.length === 0) {\n    const p = document.createElement(\"p\");\n    p.className = \"field-hint\";\n    p.textContent = t(\"hookui.none\");\n    el.hookRows.appendChild(p);\n  }\n\n  state.hookRows.forEach((row, i) => {\n    const wrap = document.createElement(\"div\");\n    wrap.className = \"hook-row\";\n\n    const sel = document.createElement(\"select\");\n    sel.className = \"input\";\n    sel.setAttribute(\"aria-label\", t(\"hookui.preset\"));\n    (state.hookPresets || []).forEach(id => {\n      const o = document.createElement(\"option\");\n      o.value = id;\n      o.textContent = t(`hookui.p.${id}`);\n      sel.appendChild(o);\n    });\n    sel.value = row.preset;\n\n    const input = document.createElement(\"input\");\n    input.className = \"input mono\";\n    input.type = \"url\";\n    input.autocomplete = \"off\";\n    input.setAttribute(\"aria-label\", t(\"hookui.url\"));\n    input.value = row.url;\n    const placeholderFor = p => (row.masked ? row.masked : (p === \"ntfy\" ? \"https://ntfy.sh/my-alerts\" : t(\"hookui.urlPh\")));\n    input.placeholder = placeholderFor(row.preset);\n\n    sel.addEventListener(\"change\", () => {\n      row.preset = sel.value;\n      input.placeholder = placeholderFor(row.preset);\n      state.hooksDirty = true;\n    });\n    input.addEventListener(\"input\", () => {\n      row.url = input.value;\n      state.hooksDirty = true;\n    });\n\n    const del = makeButton(t(\"hookui.remove\"), \"btn btn-sm btn-ghost\", () => {\n      state.hookRows.splice(i, 1);\n      state.hooksDirty = true;\n      renderHookRows();\n    });\n\n    wrap.appendChild(sel);\n    wrap.appendChild(input);\n    wrap.appendChild(del);\n    if (row.masked) {\n      const hint = document.createElement(\"span\");\n      hint.className = \"field-hint hook-saved\";\n      hint.textContent = t(\"hookui.saved\", { mask: row.masked });\n      wrap.appendChild(hint);\n    }\n    el.hookRows.appendChild(wrap);\n  });\n\n  el.btnAddHook.disabled = state.hookRows.length >= (state.hookMax || 5);\n}\n\nfunction handleHookSubmit(e) {\n  e.preventDefault();\n  const enabled = el.hookEnabled.checked;\n  // Un rând salvat și neatins pleacă doar cu indexul (keep): URL-ul real nu trece niciodată prin browser.\n  const hooks = state.hookRows\n    .map(r => ({ preset: r.preset, url: r.url.trim(), keep: r.url.trim() ? null : r.keep }))\n    .filter(r => r.url || Number.isInteger(r.keep));\n  const raw = el.hookSecret.value.trim();\n  const secret = raw === \"\" ? null : (raw === \"-\" ? \"\" : raw);\n\n  callApi(\"apiSaveWebhooks\", [enabled, hooks, secret], {\n    button: el.btnSaveHooks,\n    onOk: payload => {\n      state.hooksDirty = false;\n      applyDashboardPayload(payload);\n      showToast(t(\"hookui.onToast\"));\n    }\n  });\n}\n\nfunction handleHookTest() {\n  if (state.hooksDirty) {\n    showToast(t(\"mailui.saveFirst\"), true);\n    return;\n  }\n  callApi(\"apiSendTestWebhook\", [], {\n    button: el.btnTestHooks,\n    busyKey: \"ui.busy.sending\",\n    onOk: res => showToast(t(\"hookui.testOk\", { k: res.ok, n: res.total }))\n  });\n}\n\n/* ---------- Discord ---------- */\n\nfunction renderDiscordCard(dc, webhooks) {\n  if (dc.enabled) setBadge(el.dcStatusBadge, t(\"ui.common.active\"), \"ok\");\n  else if (dc.wanted) setBadge(el.dcStatusBadge, t(\"err.dcNone\"), \"warn\");\n  else setBadge(el.dcStatusBadge, t(\"ui.common.off\"), \"muted\");\n\n  if (!state.dcDirty) {\n    el.dcEnabled.checked = Boolean(dc.wanted);\n    el.dcSilent.checked = dc.silentRecovery !== false;\n    el.dcUrl.value = \"\";\n    el.dcMention.value = dc.mention || \"none\";\n    el.dcMentionId.value = dc.mentionId || \"\";\n    el.dcThread.value = dc.threadId || \"\";\n  }\n  el.dcUrl.placeholder = dc.hasUrl ? dc.masked : t(\"dcui.urlPh\");\n  if (dc.hasUrl) setTextKeyless(el.dcUrlHint, t(\"dcui.saved\", { mask: dc.masked }));\n  else setKey(el.dcUrlHint, \"dcui.howTo\");\n\n  // Aceeași adresă și în lista de webhook-uri: serverul o trimite o singură dată, aici spunem de ce.\n  const dupe = dc.hasUrl && (webhooks.hooks || []).some(h => h.preset === \"discord\" && h.masked === dc.masked);\n  el.dcDupHint.hidden = !dupe;\n  syncDiscordMentionUi();\n}\n\nfunction syncDiscordMentionUi() {\n  const needsId = el.dcMention.value === \"role\" || el.dcMention.value === \"user\";\n  el.dcMentionIdBox.hidden = !needsId;\n}\n\nfunction handleDiscordSubmit(e) {\n  e.preventDefault();\n  const cfg = {\n    enabled: el.dcEnabled.checked,\n    silentRecovery: el.dcSilent.checked,\n    url: el.dcUrl.value.trim(),\n    mention: el.dcMention.value,\n    mentionId: el.dcMentionId.value.trim(),\n    threadId: el.dcThread.value.trim()\n  };\n  callApi(\"apiSaveDiscord\", [cfg], {\n    button: el.btnSaveDc,\n    onOk: payload => {\n      state.dcDirty = false;\n      applyDashboardPayload(payload);\n      showToast(t(\"dcui.onToast\"));\n    }\n  });\n}\n\nfunction handleDiscordTest() {\n  if (state.dcDirty) {\n    showToast(t(\"mailui.saveFirst\"), true);\n    return;\n  }\n  callApi(\"apiSendTestDiscord\", [], {\n    button: el.btnTestDc,\n    busyKey: \"ui.busy.sending\",\n    onOk: () => showToast(t(\"dcui.testOk\"))\n  });\n}\n\n/* ---------- Google Chat ---------- */\n\nfunction renderGoogleChatCard(gc, webhooks) {\n  if (gc.enabled) setBadge(el.gcStatusBadge, t(\"ui.common.active\"), \"ok\");\n  else if (gc.wanted) setBadge(el.gcStatusBadge, t(\"err.gcNone\"), \"warn\");\n  else setBadge(el.gcStatusBadge, t(\"ui.common.off\"), \"muted\");\n\n  if (!state.gcDirty) {\n    el.gcEnabled.checked = Boolean(gc.wanted);\n    el.gcThread.checked = gc.threadPerSite !== false;\n    el.gcUrl.value = \"\";\n  }\n  el.gcUrl.placeholder = gc.hasUrl ? gc.masked : t(\"gcui.urlPh\");\n  if (gc.hasUrl) setTextKeyless(el.gcUrlHint, t(\"gcui.saved\", { mask: gc.masked }));\n  else setKey(el.gcUrlHint, \"gcui.howTo\");\n  const dupe = gc.hasUrl && (webhooks.hooks || []).some(h => h.preset === \"gchat\" && h.masked === gc.masked);\n  el.gcDupHint.hidden = !dupe;\n}\n\nfunction handleGoogleChatSubmit(e) {\n  e.preventDefault();\n  const cfg = { enabled: el.gcEnabled.checked, threadPerSite: el.gcThread.checked, url: el.gcUrl.value.trim() };\n  callApi(\"apiSaveGoogleChat\", [cfg], {\n    button: el.btnSaveGc,\n    onOk: payload => {\n      state.gcDirty = false;\n      applyDashboardPayload(payload);\n      showToast(t(\"gcui.onToast\"));\n    }\n  });\n}\n\nfunction handleGoogleChatTest() {\n  if (state.gcDirty) {\n    showToast(t(\"mailui.saveFirst\"), true);\n    return;\n  }\n  callApi(\"apiSendTestGoogleChat\", [], {\n    button: el.btnTestGc,\n    busyKey: \"ui.busy.sending\",\n    onOk: () => showToast(t(\"gcui.testOk\"))\n  });\n}\n\n/* ---------- Webhook-uri custom (listă, maximum 10) ----------\n * Fiecare rând e o copie a <template id=\"cw-item-template\">. Elementele se găsesc după data-role,\n * în interiorul rândului, deci zece rânduri nu au id-uri duplicate.\n * Un rând modificat (data-dirty) nu e redesenat la reîncărcarea datelor: nu-ți pierzi ce scriai.\n * Ciornele (rânduri noi, nesalvate) au data-id=\"\".\n */\n\nfunction cwRole(item, role) {\n  return item.querySelector(`[data-role=\"${role}\"]`);\n}\n\nfunction renderCustomHookCard(data) {\n  state.cwMeta = { max: data.max || 10, methods: data.methods || [], fields: data.fields || [] };\n  const hooks = data.hooks || [];\n  state.cwHooks = hooks;\n  const keep = new Map();\n  el.cwList.querySelectorAll(\".cw-item\").forEach(item => {\n    if (item.getAttribute(\"data-dirty\") === \"1\") keep.set(item.getAttribute(\"data-id\") || `draft-${Math.random()}`, item);\n  });\n  clearNode(el.cwList);\n  hooks.forEach((h, idx) => {\n    const kept = keep.get(h.id);\n    const item = kept || buildCustomHookItem(h);\n    keep.delete(h.id);\n    cwRole(item, \"num\").textContent = String(idx + 1);\n    if (!kept) fillCustomHookItem(item, h, idx);\n    // Rândul în editare nu e redesenat, dar traducerea i-a resetat placeholder-ele: punem masca la loc.\n    else if (h.hasUrl) cwRole(item, \"url\").placeholder = h.masked;\n    el.cwList.appendChild(item);\n  });\n  // Ciornele nesalvate rămân la coadă; un rând șters între timp pe server dispare.\n  keep.forEach((item, key) => { if (String(key).startsWith(\"draft-\")) el.cwList.appendChild(item); });\n  syncCustomHookListUi(hooks);\n}\n\n// Insigna cardului numără ce e PORNIT pe server; ciornele din browser nu schimbă ce primește alerte.\nfunction syncCustomHookListUi(hooksArg) {\n  const hooks = hooksArg || state.cwHooks || [];\n  const items = el.cwList.querySelectorAll(\".cw-item\");\n  const active = (hooks || []).filter(h => h.enabled).length;\n  if (active > 0) setBadge(el.cwStatusBadge, t(\"cwui.count\", { k: active, n: (hooks || []).length }), \"ok\");\n  else setBadge(el.cwStatusBadge, t(\"ui.common.off\"), \"muted\");\n  el.cwEmpty.hidden = items.length > 0;\n  el.btnAddCw.hidden = items.length >= state.cwMeta.max;\n  items.forEach((item, idx) => { cwRole(item, \"num\").textContent = String(idx + 1); });\n}\n\nfunction buildCustomHookItem(h) {\n  const item = el.cwItemTemplate.content.firstElementChild.cloneNode(true);\n  item.setAttribute(\"data-id\", h ? h.id : \"\");\n  applyStaticTranslations(item);\n  const fields = cwRole(item, \"fields\");\n  (state.cwMeta.fields || []).forEach(name => {\n    fields.appendChild(makeButton(`{{${name}}}`, \"btn btn-sm cw-chip mono\", () => insertCustomHookField(item, name)));\n  });\n  const dirty = () => item.setAttribute(\"data-dirty\", \"1\");\n  item.querySelectorAll(\"input, select, textarea\").forEach(n => {\n    n.addEventListener(\"input\", dirty);\n    n.addEventListener(\"change\", dirty);\n  });\n  cwRole(item, \"method\").addEventListener(\"change\", () => syncCustomHookMethodUi(item));\n  item.addEventListener(\"submit\", ev => { ev.preventDefault(); handleCustomHookSave(item); });\n  cwRole(item, \"test\").addEventListener(\"click\", () => handleCustomHookTest(item));\n  cwRole(item, \"delete\").addEventListener(\"click\", () => handleCustomHookDelete(item));\n  return item;\n}\n\nfunction fillCustomHookItem(item, h, idx) {\n  item.removeAttribute(\"data-dirty\");\n  cwRole(item, \"label\").value = h.label || \"\";\n  cwRole(item, \"label\").placeholder = t(\"cwui.unnamed\", { n: idx + 1 });\n  cwRole(item, \"enabled\").checked = Boolean(h.wanted);\n  cwRole(item, \"method\").value = h.method || \"POST\";\n  cwRole(item, \"url\").value = \"\";\n  cwRole(item, \"template\").value = h.template || \"\";\n  cwRole(item, \"header-name\").value = h.headerName || \"\";\n  cwRole(item, \"header-value\").value = \"\";\n  const urlInput = cwRole(item, \"url\");\n  const hint = cwRole(item, \"url-hint\");\n  item.setAttribute(\"data-has-url\", h.hasUrl ? \"1\" : \"0\");\n  // Adresa salvată nu se întoarce niciodată în browser: doar masca, ca indiciu.\n  urlInput.placeholder = h.hasUrl ? h.masked : t(\"cwui.urlPh\");\n  hint.hidden = !h.hasUrl;\n  if (h.hasUrl) hint.textContent = `${t(\"cwui.saved\", { mask: h.masked })} ${t(\"cwui.clearHint\")}`;\n  const headerHint = cwRole(item, \"header-hint\");\n  if (h.hasHeaderValue) setTextKeyless(headerHint, t(\"cwui.headerSaved\"));\n  else setKey(headerHint, \"cwui.headerHint\");\n  const badge = cwRole(item, \"badge\");\n  if (h.enabled) setBadge(badge, t(\"ui.common.active\"), \"ok\");\n  else if (h.wanted) setBadge(badge, t(\"err.cwNone\"), \"warn\");\n  else setBadge(badge, t(\"ui.common.off\"), \"muted\");\n  cwRole(item, \"test\").disabled = !h.hasUrl;\n  syncCustomHookMethodUi(item);\n}\n\nfunction addCustomHookDraft() {\n  if (el.cwList.querySelectorAll(\".cw-item\").length >= state.cwMeta.max) return;\n  const item = buildCustomHookItem(null);\n  const idx = el.cwList.querySelectorAll(\".cw-item\").length;\n  fillCustomHookItem(item, { wanted: true, method: \"POST\" }, idx);\n  setBadge(cwRole(item, \"badge\"), t(\"cwui.unsaved\"), \"warn\");\n  // O ciornă e „murdară” din naștere: o reîncărcare a datelor n-are voie s-o șteargă.\n  item.setAttribute(\"data-dirty\", \"1\");\n  el.cwList.appendChild(item);\n  syncCustomHookListUi(null);\n  cwRole(item, \"url\").focus();\n}\n\n/** La GET câmpurile merg în adresă; altfel în corp, exact unde e cursorul. */\nfunction insertCustomHookField(item, name) {\n  const isGet = cwRole(item, \"method\").value === \"GET\";\n  const target = isGet ? cwRole(item, \"url\") : cwRole(item, \"template\");\n  // Adresa salvată e ascunsă: un {{site}} singur în câmp ar deveni adresa nouă și ar fi refuzat.\n  if (isGet && !target.value.trim() && item.getAttribute(\"data-has-url\") === \"1\") {\n    showToast(t(\"cwui.retype\"), true);\n    target.focus();\n    return;\n  }\n  const token = `{{${name}}}`;\n  const start = typeof target.selectionStart === \"number\" ? target.selectionStart : target.value.length;\n  const end = typeof target.selectionEnd === \"number\" ? target.selectionEnd : target.value.length;\n  target.value = target.value.slice(0, start) + token + target.value.slice(end);\n  target.focus();\n  target.setSelectionRange(start + token.length, start + token.length);\n  item.setAttribute(\"data-dirty\", \"1\");\n}\n\nfunction syncCustomHookMethodUi(item) {\n  const isGet = cwRole(item, \"method\").value === \"GET\";\n  cwRole(item, \"body-block\").hidden = isGet;\n  cwRole(item, \"get-hint\").hidden = !isGet;\n}\n\nfunction readCustomHookItem(item) {\n  return {\n    id: item.getAttribute(\"data-id\") || \"\",\n    label: cwRole(item, \"label\").value.trim(),\n    enabled: cwRole(item, \"enabled\").checked,\n    method: cwRole(item, \"method\").value,\n    url: cwRole(item, \"url\").value.trim(),\n    template: cwRole(item, \"template\").value,\n    headerName: cwRole(item, \"header-name\").value.trim(),\n    headerValue: cwRole(item, \"header-value\").value\n  };\n}\n\nfunction handleCustomHookSave(item) {\n  callApi(\"apiSaveCustomWebhook\", [readCustomHookItem(item)], {\n    button: cwRole(item, \"save\"),\n    onOk: payload => {\n      // Rândul salvat nu mai e ciornă: îl scoatem, iar datele noi îl redesenează la locul lui.\n      item.removeAttribute(\"data-dirty\");\n      item.remove();\n      applyDashboardPayload(payload);\n      showToast(t(\"cwui.onToast\"));\n    }\n  });\n}\n\nfunction handleCustomHookTest(item) {\n  if (item.getAttribute(\"data-dirty\") === \"1\") {\n    showToast(t(\"mailui.saveFirst\"), true);\n    return;\n  }\n  callApi(\"apiSendTestCustomWebhook\", [item.getAttribute(\"data-id\")], {\n    button: cwRole(item, \"test\"),\n    busyKey: \"ui.busy.sending\",\n    onOk: res => showToast(t(\"cwui.testOk\", { method: res.method }))\n  });\n}\n\nfunction handleCustomHookDelete(item) {\n  const id = item.getAttribute(\"data-id\");\n  // O ciornă nu există pe server: o scoatem direct, fără confirmare.\n  if (!id) {\n    item.remove();\n    syncCustomHookListUi(null);\n    return;\n  }\n  const name = cwRole(item, \"label\").value.trim() || t(\"cwui.unnamed\", { n: cwRole(item, \"num\").textContent });\n  if (!window.confirm(`${t(\"cwui.delete\")}: ${name}?`)) return;\n  callApi(\"apiDeleteCustomWebhook\", [id], {\n    button: cwRole(item, \"delete\"),\n    onOk: payload => {\n      item.removeAttribute(\"data-dirty\");\n      item.remove();\n      applyDashboardPayload(payload);\n      showToast(t(\"cwui.deleted\"));\n    }\n  });\n}\n\n/* ---------- Copie de siguranță și resetare ---------- */\n\nfunction handleExport() {\n  const json = JSON.stringify(serializeCurrentTargets(), null, 2);\n  el.importBox.hidden = false;\n  el.importJsonText.value = json;\n  if (navigator.clipboard && navigator.clipboard.writeText) {\n    navigator.clipboard.writeText(json).then(() => showToast(t(\"bk.copied\"))).catch(() => showToast(t(\"bk.shown\")));\n  } else {\n    showToast(t(\"bk.shown\"));\n  }\n}\n\nfunction handleImport() {\n  const raw = el.importJsonText.value.trim();\n  if (!raw) {\n    showToast(t(\"bk.empty\"), true);\n    return;\n  }\n  try {\n    const parsed = JSON.parse(raw);\n    if (!Array.isArray(parsed)) throw new Error(t(\"bk.notArray\"));\n    persistTargetsArray(parsed, t(\"bk.applied\", { n: parsed.length }));\n    el.importBox.hidden = true;\n  } catch (err) {\n    showToast(t(\"bk.invalid\", { msg: err.message }), true);\n  }\n}\n\nfunction handleReset() {\n  if (!state.pendingResetConfirm) {\n    state.pendingResetConfirm = true;\n    setKey(el.btnResetStates, \"rst.confirm\");\n    setTimeout(() => {\n      state.pendingResetConfirm = false;\n      setKey(el.btnResetStates, \"rst.btn\");\n    }, 4000);\n    return;\n  }\n  state.pendingResetConfirm = false;\n  setKey(el.btnResetStates, \"rst.btn\");\n  callApi(\"apiResetStates\", [], {\n    button: el.btnResetStates,\n    busyKey: \"ui.busy.resetting\",\n    onOk: payload => {\n      applyDashboardPayload(payload);\n      showToast(t(\"rst.done\"));\n    }\n  });\n}\n\nfunction handleTriggerToggle() {\n  const active = Boolean(state.data && state.data.triggerActive);\n  callApi(\"apiToggleTrigger\", [!active], {\n    button: el.btnToggleTrigger,\n    busyKey: \"ui.busy.applying\",\n    onOk: payload => {\n      applyDashboardPayload(payload);\n      showToast(payload.triggerActive ? t(\"trg.onToast\") : t(\"trg.offToast\"));\n    }\n  });\n}\n      /* ===================================================================================\n * ui/js/Main — legăturile: date → randare, butoane → acțiuni, pornirea paginii\n * Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)\n * =================================================================================== */\n\nfunction applyDashboardPayload(payload) {\n  state.data = payload;\n  state.pendingDeleteIndex = -1;\n  el.serverClock.removeAttribute(\"data-i18n\");\n  el.serverClock.textContent = t(\"ui.updatedAt\", { t: String(payload.serverTime).slice(11, 19) });\n  el.appVersion.textContent = payload.version ? `v${payload.version}` : \"\";\n\n  renderKpis(payload);\n  renderChartFilters(payload.targets || []);\n  renderLatencyChart();\n  renderTargetCards(payload.targets || []);\n  renderAuditTable(payload.history || []);\n  renderConfigView(payload);\n}\n\nfunction loadDashboard(silent) {\n  callApi(\"apiGetDashboardData\", [], {\n    button: silent ? null : el.btnRefresh,\n    busyKey: \"ui.busy.loading\",\n    onOk: applyDashboardPayload,\n    onFail: err => showToast(t(\"ui.toast.loadFail\", { msg: errText(err) }), true)\n  });\n}\n\n/* ---------- Temă și auto-refresh ---------- */\n\n// localStorage poate arunca în iframe-ul sandbox al Apps Script (cookies terțe blocate): try/catch, mereu.\nfunction storeGet(key) {\n  try { return window.localStorage.getItem(key); } catch (e) { return null; }\n}\nfunction storeSet(key, value) {\n  try { window.localStorage.setItem(key, value); } catch (e) { /* fără memorie, fără supărare */ }\n}\n\nfunction applyTheme(theme) {\n  state.theme = theme === \"light\" ? \"light\" : \"dark\";\n  document.documentElement.setAttribute(\"data-theme\", state.theme);\n  setKey(el.btnTheme, state.theme === \"dark\" ? \"ui.theme.dark\" : \"ui.theme.light\");\n}\n\nfunction toggleTheme() {\n  applyTheme(state.theme === \"dark\" ? \"light\" : \"dark\");\n  storeSet(\"wm.theme\", state.theme);\n  if (state.data) renderLatencyChart();\n}\n\nfunction toggleAutoRefresh() {\n  state.autoRefreshEnabled = !state.autoRefreshEnabled;\n  el.btnAutoRefresh.setAttribute(\"aria-pressed\", state.autoRefreshEnabled ? \"true\" : \"false\");\n  setKey(el.btnAutoRefresh, state.autoRefreshEnabled ? \"ui.auto.on\" : \"ui.auto.off\");\n  if (state.autoRefreshTimer) {\n    clearInterval(state.autoRefreshTimer);\n    state.autoRefreshTimer = null;\n  }\n  if (state.autoRefreshEnabled) {\n    state.autoRefreshTimer = setInterval(() => {\n      // Nu întrerupem omul cât editează în Setări sau când tab-ul browserului e ascuns.\n      if (!document.hidden && state.activeTab === \"dashboard\") loadDashboard(true);\n    }, 60000);\n    showToast(t(\"ui.auto.toast\"));\n  }\n}\n\n/* ---------- Limba ---------- */\n\nfunction renderLanguagePicker() {\n  clearNode(el.langSelect);\n  (BOOT.languages || []).forEach(l => {\n    const o = document.createElement(\"option\");\n    o.value = l.code;\n    o.textContent = l.name;\n    el.langSelect.appendChild(o);\n  });\n  el.langSelect.value = DICT.lang;\n}\n\nfunction handleLanguageChange() {\n  const code = el.langSelect.value;\n  el.langSelect.disabled = true;\n  callApi(\"apiSetLanguage\", [code], {\n    onOk: res => {\n      el.langSelect.disabled = false;\n      setDictionary(res.i18n);\n      // Rândurile de webhook se redesenează din stare: textele lor sunt create în JS, nu în markup.\n      applyDashboardPayload(res.dashboard);\n      showToast(t(\"ui.lang.toast\"));\n    },\n    onFail: err => {\n      el.langSelect.disabled = false;\n      el.langSelect.value = DICT.lang;\n      showToast(errText(err), true);\n    }\n  });\n}\n\n/* ---------- Legături ---------- */\n\n/**\n * Navigarea din Setări: linkurile duc lin la grupă, iar grupa vizibilă e evidențiată.\n * IntersectionObserver în loc de scroll listener: zero muncă pe firul principal când stai pe loc.\n */\nfunction initSettingsNav() {\n  const nav = document.querySelector(\".cfg-nav\");\n  if (!nav) return;\n  const links = Array.from(nav.querySelectorAll(\"a[href^='#grp-']\"));\n  links.forEach(a => a.addEventListener(\"click\", ev => {\n    ev.preventDefault();\n    const target = document.getElementById(a.getAttribute(\"href\").slice(1));\n    if (target) target.scrollIntoView({ behavior: matchMedia(\"(prefers-reduced-motion: reduce)\").matches ? \"auto\" : \"smooth\", block: \"start\" });\n  }));\n  if (!(\"IntersectionObserver\" in window)) return;\n  const io = new IntersectionObserver(entries => {\n    entries.forEach(en => {\n      if (!en.isIntersecting) return;\n      links.forEach(a => a.toggleAttribute(\"aria-current\", a.getAttribute(\"href\") === `#${en.target.id}`));\n    });\n  }, { rootMargin: \"-30% 0px -60% 0px\" });\n  links.forEach(a => {\n    const g = document.getElementById(a.getAttribute(\"href\").slice(1));\n    if (g) io.observe(g);\n  });\n}\n\nfunction markDirty(nodes, flag) {\n  nodes.forEach(node => {\n    node.addEventListener(\"input\", () => { state[flag] = true; });\n    node.addEventListener(\"change\", () => { state[flag] = true; });\n  });\n}\n\nfunction bindEvents() {\n  el.tabDashboard.addEventListener(\"click\", () => switchTab(\"dashboard\"));\n  el.tabConfig.addEventListener(\"click\", () => switchTab(\"config\"));\n  el.langSelect.addEventListener(\"change\", handleLanguageChange);\n  el.btnAutoRefresh.addEventListener(\"click\", toggleAutoRefresh);\n  el.btnTheme.addEventListener(\"click\", toggleTheme);\n  el.btnRefresh.addEventListener(\"click\", () => loadDashboard(false));\n  el.btnJumpAdd.addEventListener(\"click\", () => {\n    switchTab(\"config\");\n    resetEditorForm();\n    el.fName.focus();\n  });\n\n  el.btnRunNow.addEventListener(\"click\", () => {\n    callApi(\"apiRunManualCheck\", [], {\n      button: el.btnRunNow,\n      busyKey: \"ui.busy.checking\",\n      onOk: payload => {\n        applyDashboardPayload(payload);\n        showToast(t(\"ui.toast.allChecked\"));\n      }\n    });\n  });\n\n  // Un singur calcul pe cadru: mousemove vine de 100+ ori pe secundă, ecranul se redesenează de 60.\n  el.chartShell.addEventListener(\"mousemove\", e => {\n    const x = e.clientX;\n    if (state.pointerFrame) cancelAnimationFrame(state.pointerFrame);\n    state.pointerFrame = requestAnimationFrame(() => {\n      state.pointerFrame = 0;\n      snapChartPointer(x);\n    });\n  });\n  el.chartShell.addEventListener(\"touchstart\", e => {\n    if (e.touches && e.touches[0]) snapChartPointer(e.touches[0].clientX);\n  }, { passive: true });\n  el.chartShell.addEventListener(\"mouseleave\", hideChartPointer);\n\n  el.btnNewTarget.addEventListener(\"click\", () => {\n    resetEditorForm();\n    el.fName.focus();\n  });\n  el.btnCancelEdit.addEventListener(\"click\", resetEditorForm);\n  el.targetForm.addEventListener(\"submit\", handleTargetFormSubmit);\n\n  el.btnToggleToken.addEventListener(\"click\", () => {\n    const isPass = el.tgToken.type === \"password\";\n    el.tgToken.type = isPass ? \"text\" : \"password\";\n    setKey(el.btnToggleToken, isPass ? \"tg.hide\" : \"tg.show\");\n  });\n  el.telegramForm.addEventListener(\"submit\", handleTelegramSubmit);\n  el.btnTestTg.addEventListener(\"click\", () => {\n    callApi(\"apiSendTestTelegram\", [], {\n      button: el.btnTestTg,\n      busyKey: \"ui.busy.sending\",\n      onOk: () => showToast(t(\"tg.testOk\"))\n    });\n  });\n\n  el.mailForm.addEventListener(\"submit\", handleMailSubmit);\n  el.btnTestMail.addEventListener(\"click\", handleMailTest);\n  markDirty([el.mailEnabled, el.mailHistory, el.mailTo], \"mailDirty\");\n  el.mailHistory.addEventListener(\"change\", () => {\n    el.mailHistoryHint.hidden = Boolean(state.data && state.data.email && state.data.email.sheetLinked) || el.mailHistory.value === \"attach\";\n  });\n\n  el.calendarForm.addEventListener(\"submit\", handleCalendarSubmit);\n  el.btnTestCal.addEventListener(\"click\", handleCalendarTest);\n  markDirty([el.calEnabled, el.calMode, el.calCustomId], \"calendarDirty\");\n  el.calMode.addEventListener(\"change\", syncCalendarModeUi);\n\n  el.hookForm.addEventListener(\"submit\", handleHookSubmit);\n  el.btnTestHooks.addEventListener(\"click\", handleHookTest);\n  markDirty([el.hookEnabled, el.hookSecret], \"hooksDirty\");\n  el.btnAddHook.addEventListener(\"click\", () => {\n    if (state.hookRows.length >= (state.hookMax || 5)) return;\n    state.hookRows.push({ preset: (state.hookPresets && state.hookPresets[0]) || \"generic\", url: \"\", keep: null, masked: \"\" });\n    state.hooksDirty = true;\n    renderHookRows();\n    const inputs = el.hookRows.querySelectorAll(\"input\");\n    if (inputs.length) inputs[inputs.length - 1].focus();\n  });\n\n  el.dcForm.addEventListener(\"submit\", handleDiscordSubmit);\n  el.btnTestDc.addEventListener(\"click\", handleDiscordTest);\n  markDirty([el.dcEnabled, el.dcSilent, el.dcUrl, el.dcMention, el.dcMentionId, el.dcThread], \"dcDirty\");\n  el.dcMention.addEventListener(\"change\", syncDiscordMentionUi);\n\n  el.gcForm.addEventListener(\"submit\", handleGoogleChatSubmit);\n  el.btnTestGc.addEventListener(\"click\", handleGoogleChatTest);\n  markDirty([el.gcEnabled, el.gcThread, el.gcUrl], \"gcDirty\");\n\n  state.foldOff = storeGet(\"wm.foldOff\") !== \"0\";\n  el.foldOffSwitch.checked = state.foldOff;\n  el.foldOffSwitch.addEventListener(\"change\", () => {\n    state.foldOff = el.foldOffSwitch.checked;\n    storeSet(\"wm.foldOff\", state.foldOff ? \"1\" : \"0\");\n    applyFolding(state.data || {});\n  });\n\n  el.aboutToggle.addEventListener(\"click\", () => {\n    const open = el.aboutMore.hidden;\n    el.aboutMore.hidden = !open;\n    el.aboutToggle.setAttribute(\"aria-expanded\", open ? \"true\" : \"false\");\n    setKey(el.aboutToggle, open ? \"about.less\" : \"about.more\");\n  });\n\n  el.monForm.addEventListener(\"submit\", handleMonitorSubmit);\n  markDirty([el.monTimeout, el.monRetries, ...el.monForm.querySelectorAll('input[name=\"mon-interval\"]')], \"monDirty\");\n\n  el.btnAddCw.addEventListener(\"click\", addCustomHookDraft);\n\n  el.btnToggleTrigger.addEventListener(\"click\", handleTriggerToggle);\n  el.btnExportJson.addEventListener(\"click\", handleExport);\n  el.btnToggleImport.addEventListener(\"click\", () => {\n    el.importBox.hidden = !el.importBox.hidden;\n    if (!el.importBox.hidden) el.importJsonText.focus();\n  });\n  el.btnApplyImport.addEventListener(\"click\", handleImport);\n  el.btnResetStates.addEventListener(\"click\", handleReset);\n}\n\n/* ---------- Pornire ---------- */\n\napplyStaticTranslations();\nrenderLanguagePicker();\napplyTheme(storeGet(\"wm.theme\") || (window.matchMedia && window.matchMedia(\"(prefers-color-scheme: light)\").matches ? \"light\" : \"dark\"));\nbindEvents();\ninitSettingsNav();\nloadDashboard(true);\n    })();\n  </script>\n</body>\n</html>\n";
HTML_FILES.Settings = "<!DOCTYPE html>\n<html lang=\"ro\">\n<head>\n  <base target=\"_top\">\n  <meta charset=\"utf-8\">\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n  <title>Website Monitor — setări rapide</title>\n  <!--\n    Website Monitor — pagina de setări rapide (?page=settings)\n    Autor: Călin Cătălin Alexandru (z3r001) | c4talin+github.io@googlemail.com | https://tulceni.ro\n\n    Scrisă pentru cititor de ecran întâi, pentru ochi apoi: fiecare câmp are eticheta lui vizibilă,\n    iar textul citit cu voce tare e exact textul de pe ecran (fără aria-label care spune altceva).\n    Mesajele de stare vin într-o zonă aria-live=\"polite\", deci se citesc fără să furi focusul.\n    O greșeală mută focusul pe câmpul greșit și spune de ce, în cuvinte.\n  -->\n  <style>\n    :root {\n      --bg: #EEF0F3;\n      --card: #FFFFFF;\n      --text: #000000;\n      --muted: #333333;\n      --border: #8A8F98;\n      --blue: #0B57D0;\n      --blue-dark: #0842A0;\n      --focus: #C65400;\n      --ok: #0B6B2E;\n      --bad: #A50E0E;\n    }\n    * { box-sizing: border-box; }\n    html { font-size: 100%; }\n    body {\n      margin: 0;\n      background: var(--bg);\n      color: var(--text);\n      font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;\n      font-size: 1.0625rem;\n      line-height: 1.55;\n    }\n    main {\n      max-width: 640px;\n      margin: 2rem auto;\n      padding: 0 1rem;\n    }\n    .card {\n      background: var(--card);\n      border: 1px solid #D5D8DD;\n      border-radius: 12px;\n      padding: 1.5rem 1.5rem 1.75rem;\n    }\n    h1 { font-size: 1.5rem; margin: 0 0 0.5rem; }\n    p { margin: 0 0 1rem; }\n    .intro { color: var(--muted); }\n    fieldset {\n      border: 1px solid var(--border);\n      border-radius: 8px;\n      margin: 0 0 1.5rem;\n      padding: 0.75rem 1rem 1rem;\n    }\n    legend { font-weight: 700; padding: 0 0.25rem; }\n    .radio { display: flex; align-items: center; gap: 0.6rem; margin: 0.5rem 0; }\n    .radio input { width: 1.25rem; height: 1.25rem; margin: 0; }\n    .field { margin: 0 0 1.5rem; }\n    .field label { display: block; font-weight: 700; margin-bottom: 0.35rem; }\n    .hint { display: block; color: var(--muted); font-size: 0.95rem; margin-top: 0.35rem; }\n    input[type=\"number\"] {\n      width: 8rem;\n      font: inherit;\n      color: var(--text);\n      padding: 0.5rem 0.6rem;\n      border: 2px solid var(--border);\n      border-radius: 6px;\n      background: #FFFFFF;\n    }\n    input[aria-invalid=\"true\"] { border-color: var(--bad); }\n    button {\n      font: inherit;\n      font-weight: 700;\n      color: #FFFFFF;\n      background: var(--blue);\n      border: 0;\n      border-radius: 8px;\n      padding: 0.75rem 1.4rem;\n      cursor: pointer;\n    }\n    button:hover { background: var(--blue-dark); }\n    button[disabled] { background: #5F6368; cursor: wait; }\n    /* Conturul portocaliu se vede pe orice fundal din pagină și nu dispare la clic cu mouse-ul. */\n    :focus { outline: 3px solid var(--focus); outline-offset: 3px; }\n    :focus:not(:focus-visible) { outline: 3px solid var(--focus); }\n    #status { margin-top: 1.25rem; min-height: 1.5em; font-weight: 700; }\n    #status[data-kind=\"ok\"] { color: var(--ok); }\n    #status[data-kind=\"error\"] { color: var(--bad); }\n    .summary {\n      margin-top: 1.5rem;\n      padding-top: 1rem;\n      border-top: 1px solid #D5D8DD;\n      color: var(--muted);\n    }\n    a { color: var(--blue-dark); }\n    .now-title { font-size: 1rem; margin: 20px 0 4px; }\n    .now { margin: 0 0 20px; padding: 12px 14px; background: #F1F4F8; border-radius: 8px; line-height: 1.5; }\n    .sr-only {\n      position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;\n      overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;\n    }\n  </style>\n</head>\n<body>\n  <main>\n    <div class=\"card\">\n      <h1>Setări rapide</h1>\n      <p class=\"intro\">Cât de des verifică Website Monitor site-urile tale, cât așteaptă un răspuns și de câte ori mai verifică înainte să-ți spună că un site a picat.</p>\n      <!-- Starea de acum stă înaintea câmpurilor: întâi afli ce e setat, apoi schimbi. -->\n      <h2 class=\"now-title\">Acum</h2>\n      <p id=\"summary\" class=\"now\"></p>\n\n      <form id=\"settings-form\" novalidate>\n        <fieldset>\n          <legend>Interval de verificare</legend>\n          <div class=\"radio\">\n            <input type=\"radio\" id=\"interval-1\" name=\"interval\" value=\"1\">\n            <label for=\"interval-1\">1 minut</label>\n          </div>\n          <div class=\"radio\">\n            <input type=\"radio\" id=\"interval-5\" name=\"interval\" value=\"5\">\n            <label for=\"interval-5\">5 minute</label>\n          </div>\n          <div class=\"radio\">\n            <input type=\"radio\" id=\"interval-10\" name=\"interval\" value=\"10\">\n            <label for=\"interval-10\">10 minute</label>\n          </div>\n          <span class=\"hint\" id=\"interval-hint\">Cu cât verifici mai des, cu atât afli mai repede, dar Google dă doar 90 de minute de rulare pe zi. Website Monitor împarte singur timpul ăsta ca să nu se oprească.</span>\n        </fieldset>\n\n        <div class=\"field\">\n          <label for=\"timeout\">Timeout de fetch în secunde</label>\n          <input type=\"number\" id=\"timeout\" name=\"timeout\" min=\"1\" max=\"30\" step=\"1\" inputmode=\"numeric\" aria-describedby=\"timeout-hint\" required>\n          <span class=\"hint\" id=\"timeout-hint\">Cât așteaptă un răspuns de la site. Între 1 și 30. Un site care nu răspunde în timpul ăsta e socotit picat.</span>\n        </div>\n\n        <div class=\"field\">\n          <label for=\"retries\">Număr de reîncercări de confirmare</label>\n          <input type=\"number\" id=\"retries\" name=\"retries\" min=\"0\" max=\"5\" step=\"1\" inputmode=\"numeric\" aria-describedby=\"retries-hint\" required>\n          <span class=\"hint\" id=\"retries-hint\">De câte ori mai verifică după primul eșec, înainte să trimită alerta. Între 0 și 5. Zero înseamnă alertă din primul eșec.</span>\n        </div>\n\n        <button type=\"submit\" id=\"save\">Salvează setările</button>\n        <p id=\"status\" role=\"status\" aria-live=\"polite\"></p>\n      </form>\n\n      <div class=\"summary\">\n        <p><a id=\"back\" href=\"#\">Înapoi la panou</a></p>\n      </div>\n    </div>\n  </main>\n\n  <script>\n    // Datele vin direct din server, ca pagina să apară gata completată, fără „se încarcă…”.\n    const BOOT = <?!= bootJson ?>;\n    const form = document.getElementById(\"settings-form\");\n    const statusEl = document.getElementById(\"status\");\n    const saveBtn = document.getElementById(\"save\");\n    const timeoutEl = document.getElementById(\"timeout\");\n    const retriesEl = document.getElementById(\"retries\");\n    const summaryEl = document.getElementById(\"summary\");\n\n    function plural(n, one, many) {\n      return n === 1 ? `${n} ${one}` : `${n} ${many}`;\n    }\n\n    /** Ce înseamnă setările, spus în cuvinte: când pleacă alerta și cât din cota zilnică e folosit. */\n    function describe(s) {\n      const failures = s.confirmationRetries + 1;\n      const alertAfter = s.confirmationRetries * s.intervalMinutes;\n      const when = s.confirmationRetries === 0\n        ? \"Alerta de cădere pleacă din primul eșec.\"\n        : `Alerta de cădere pleacă după al ${failures}-lea eșec la rând, cam la ${plural(alertAfter, \"minut\", \"minute\")} după prima problemă.`;\n      const engine = s.triggerActive ? `Verificarea automată rulează la fiecare ${plural(s.intervalMinutes, \"minut\", \"minute\")}.` : \"Verificarea automată e oprită.\";\n      const quota = `În ultimele 24 de ore verificările au folosit ${plural(s.quota.usedMinutes, \"minut\", \"minute\")} din ${s.quota.budgetMinutes} pe care Website Monitor și le permite, ca să rămână sub limita de ${s.quota.googleMinutes} a lui Google.`;\n      return `${engine} ${when} ${quota}`;\n    }\n\n    function fill(s) {\n      const radio = document.getElementById(`interval-${s.intervalMinutes}`);\n      if (radio) radio.checked = true;\n      timeoutEl.value = String(s.fetchTimeoutSeconds);\n      retriesEl.value = String(s.confirmationRetries);\n      summaryEl.textContent = describe(s);\n    }\n\n    function setStatus(text, kind) {\n      statusEl.textContent = \"\";\n      statusEl.removeAttribute(\"data-kind\");\n      // Golim întâi, apoi scriem: cititorul de ecran anunță și același mesaj pus a doua oară.\n      window.setTimeout(() => {\n        statusEl.textContent = text;\n        if (kind) statusEl.setAttribute(\"data-kind\", kind);\n      }, 50);\n    }\n\n    function invalid(field, message) {\n      field.setAttribute(\"aria-invalid\", \"true\");\n      field.focus();\n      setStatus(message, \"error\");\n      return false;\n    }\n\n    function readForm() {\n      [timeoutEl, retriesEl].forEach(f => f.removeAttribute(\"aria-invalid\"));\n      const picked = form.querySelector('input[name=\"interval\"]:checked');\n      if (!picked) {\n        document.getElementById(\"interval-10\").focus();\n        setStatus(\"Alege un interval de verificare: 1, 5 sau 10 minute.\", \"error\");\n        return null;\n      }\n      const timeout = Number(timeoutEl.value);\n      if (!Number.isInteger(timeout) || timeout < 1 || timeout > 30) {\n        invalid(timeoutEl, \"Timeout-ul trebuie să fie un număr întreg între 1 și 30 de secunde.\");\n        return null;\n      }\n      const retries = Number(retriesEl.value);\n      if (!Number.isInteger(retries) || retries < 0 || retries > 5) {\n        invalid(retriesEl, \"Numărul de reîncercări trebuie să fie un număr întreg între 0 și 5.\");\n        return null;\n      }\n      return { intervalMinutes: Number(picked.value), fetchTimeoutSeconds: timeout, confirmationRetries: retries };\n    }\n\n    form.addEventListener(\"submit\", e => {\n      e.preventDefault();\n      const input = readForm();\n      if (!input) return;\n      saveBtn.disabled = true;\n      saveBtn.textContent = \"Se salvează…\";\n      setStatus(\"Se salvează setările.\", null);\n      google.script.run\n        .withSuccessHandler(s => {\n          saveBtn.disabled = false;\n          saveBtn.textContent = \"Salvează setările\";\n          fill(s);\n          setStatus(`Setările au fost salvate. ${describe(s)}`, \"ok\");\n        })\n        .withFailureHandler(err => {\n          saveBtn.disabled = false;\n          saveBtn.textContent = \"Salvează setările\";\n          setStatus(`Setările nu au fost salvate: ${err && err.message ? err.message : \"eroare necunoscută\"}. Ce era salvat înainte a rămas neschimbat.`, \"error\");\n        })\n        .saveMonitorSettings(input);\n    });\n\n    const back = document.getElementById(\"back\");\n    if (BOOT.panelUrl) back.href = BOOT.panelUrl; else back.parentNode.hidden = true;\n\n    fill(BOOT.settings);\n  </script>\n</body>\n</html>\n";
export const API_METHODS = Object.freeze(["getMonitorSettings","saveMonitorSettings","apiSaveMonitorSettings","apiGetDashboardData","apiSaveTargets","apiSaveTelegramSettings","apiSendTestTelegram","apiSaveCalendarSettings","apiSendTestCalendarEvent","apiSaveEmailSettings","apiSendTestEmail","apiSaveWebhooks","apiSendTestWebhook","apiSaveDiscord","apiSendTestDiscord","apiSaveGoogleChat","apiSendTestGoogleChat","apiSaveCustomWebhook","apiDeleteCustomWebhook","apiSendTestCustomWebhook","apiSetLanguage","apiToggleTrigger","apiRunManualCheck","apiRunSingleTargetCheck","apiResetStates"]);
export { getLanguage, t, getMonitorSettings, saveMonitorSettings, apiSaveMonitorSettings, executeBatch, doGet, apiGetDashboardData, apiSaveTargets, apiSaveTelegramSettings, apiSendTestTelegram, apiSaveCalendarSettings, apiSendTestCalendarEvent, apiSaveEmailSettings, apiSendTestEmail, apiSaveWebhooks, apiSendTestWebhook, apiSaveDiscord, apiSendTestDiscord, apiSaveGoogleChat, apiSendTestGoogleChat, apiSaveCustomWebhook, apiDeleteCustomWebhook, apiSendTestCustomWebhook, apiSetLanguage, apiToggleTrigger, apiRunManualCheck, apiRunSingleTargetCheck, apiResetStates, installTrigger };
