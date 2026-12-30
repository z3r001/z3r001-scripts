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
