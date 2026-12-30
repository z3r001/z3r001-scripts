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

function runNow() {
  executeBatch(true, null);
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
