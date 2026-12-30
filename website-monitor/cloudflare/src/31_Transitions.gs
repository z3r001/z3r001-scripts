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
