// -----------------------------------------------------------------------------
// Execuție batch și sondare selectivă
// -----------------------------------------------------------------------------
function executeBatch(forceAllArg = false, singleTargetArg = null) {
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
    const rawResults = performHealthChecks(targetsDue, batchStartMs, downNames, timeouts);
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
      deliveredTargets = dispatchNotifications(pendingAlerts, allProps, updatedStates);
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
    saveAllTargetStates(updatedStates);
    flushAuditEvents(auditEvents, allProps);

    // Calendar-ul merge pe canal propriu: un Telegram picat nu trebuie să lase incidentul nescris.
    if ((Date.now() - batchStartMs) < CONFIG.RESILIENCE.EXECUTION_BUDGET_GUARD_MS) {
      syncCalendarIncidents(evaluatedTargets, updatedStates, allProps);
      saveAllTargetStates(updatedStates);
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
