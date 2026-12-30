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
