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
