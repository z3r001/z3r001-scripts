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

function executeSingleFetch(entry) {
  const t0 = Date.now();
  const timeoutMs = (Number(entry.params.timeoutSeconds) || 0) * 1000;
  try {
    const response = UrlFetchApp.fetch(entry.params.url, entry.params);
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
function performHealthChecks(targets, batchStartMs, downNames = null, timeouts = null) {
  if (!Array.isArray(targets) || targets.length === 0) return {};
  const down = new Set(downNames || []);
  const tmo = timeouts || { normal: getFetchTimeoutSeconds_(), down: getConfirmedDownTimeoutSeconds_() };
  const entries = targets.map(target => ({
    target: target,
    params: buildRequestParams(target, down.has(target.name) ? tmo.down : tmo.normal)
  }));
  return entries.length < CONFIG.RESILIENCE.PARALLEL_THRESHOLD
    ? fetchEntriesOneByOne(entries, batchStartMs)
    : fetchEntriesInParallel(entries, batchStartMs);
}

function fetchEntriesOneByOne(entries, batchStartMs) {
  const results = {};
  for (const entry of entries) {
    if ((Date.now() - batchStartMs) > CONFIG.RESILIENCE.EXECUTION_BUDGET_GUARD_MS) {
      logMessage(
        `Time limit reached (${Math.round((Date.now() - batchStartMs) / 1000)}s). The rest moves to the next run.`,
        "WARN"
      );
      break;
    }
    results[entry.target.name] = executeSingleFetch(entry);
  }
  return results;
}

function fetchEntriesInParallel(entries, batchStartMs) {
  const results = {};
  const parallelStart = Date.now();
  try {
    const responses = UrlFetchApp.fetchAll(entries.map(e => e.params));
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
      results[entry.target.name] = executeSingleFetch(entry);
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
