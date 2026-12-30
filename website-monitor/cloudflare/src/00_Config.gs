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
