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

function saveAllTargetStates(stateMap) {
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
      if (attempt < 3) Utilities.sleep(300 * attempt);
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
