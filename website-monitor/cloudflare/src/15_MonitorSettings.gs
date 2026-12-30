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
