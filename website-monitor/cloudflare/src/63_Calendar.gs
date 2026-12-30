// -----------------------------------------------------------------------------
// Jurnal de incidente în Google Calendar (din v5.2)
// -----------------------------------------------------------------------------
// Modelul e simplu și idempotent: starea fiecărui target ține un singur calendarEventId.
// Down confirmat fără eveniment -> creăm. Down cu eveniment -> îi împingem capătul spre "acum".
// Up cu eveniment -> îl închidem la ora revenirii. Tot ce contează e starea curentă, nu tranziția,
// deci o tură ratată (quota, timeout, Calendar căzut) se repară singură la tura următoare.

let calendarRuntimeCache_ = null;

function getCalendarSettings(allProps = null) {
  const props = allProps || PropertiesService.getScriptProperties().getProperties();
  const rawMode = String(props[STORAGE.CAL_MODE] || CALENDAR_MODE.DEDICATED);
  const mode = Object.values(CALENDAR_MODE).includes(rawMode) ? rawMode : CALENDAR_MODE.DEDICATED;
  return {
    enabled: props[STORAGE.CAL_ENABLED] === "true",
    mode: mode,
    calendarId: String(props[STORAGE.CAL_ID] || "").trim()
  };
}

function isPlausibleCalendarId(id) {
  // ID-urile Google Calendar arată ca adrese de email: user@gmail.com sau xyz@group.calendar.google.com
  return typeof id === "string" && id.length <= 254 && /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(id);
}

/**
 * Găsește (sau creează, pentru modul dedicat) calendarul în care scriem.
 * Rezultatul se ține în memorie pe durata execuției, ca să nu lovim CalendarApp de N ori pe tură.
 */
function resolveIncidentCalendar(settings, createIfMissing = true) {
  const cacheKey = `${settings.mode}|${settings.calendarId}`;
  if (calendarRuntimeCache_ && calendarRuntimeCache_.key === cacheKey) {
    return calendarRuntimeCache_.calendar;
  }

  let calendar = null;

  if (settings.mode === CALENDAR_MODE.DEFAULT) {
    calendar = CalendarApp.getDefaultCalendar();
  } else if (settings.mode === CALENDAR_MODE.CUSTOM) {
    if (!isPlausibleCalendarId(settings.calendarId)) {
      throw new Error(t("err.calCustomMissing"));
    }
    calendar = CalendarApp.getCalendarById(settings.calendarId);
    if (!calendar) {
      throw new Error(t("err.calNotFound", { id: settings.calendarId }));
    }
  } else {
    if (settings.calendarId) {
      calendar = CalendarApp.getCalendarById(settings.calendarId);
    }
    if (!calendar) {
      // ID-ul salvat a dispărut (calendar șters manual) -> căutăm după nume înainte să facem altul,
      // altfel am umple contul cu clone "Website Monitor — Incidente".
      for (const name of [CONFIG.CALENDAR.DEDICATED_NAME].concat(CONFIG.CALENDAR.LEGACY_DEDICATED_NAMES)) {
        const byName = CalendarApp.getOwnedCalendarsByName(name);
        if (byName && byName.length > 0) {
          calendar = byName[0];
          break;
        }
      }
    }
    if (!calendar && createIfMissing) {
      calendar = CalendarApp.createCalendar(CONFIG.CALENDAR.DEDICATED_NAME, {
        description: t("cal.desc"),
        color: CONFIG.CALENDAR.DEDICATED_COLOR,
        timeZone: CONFIG.SYSTEM.TIMEZONE
      });
      logMessage(`Created dedicated calendar "${CONFIG.CALENDAR.DEDICATED_NAME}".`, "LOG");
    }
    if (calendar && calendar.getId() !== settings.calendarId) {
      PropertiesService.getScriptProperties().setProperty(STORAGE.CAL_ID, calendar.getId());
    }
  }

  if (calendar) {
    // Numele îl ținem în proprietăți ca panoul să nu bată în CalendarApp la fiecare refresh de 60s.
    const name = calendar.getName();
    const props = PropertiesService.getScriptProperties();
    if (props.getProperty(STORAGE.CAL_NAME) !== name) props.setProperty(STORAGE.CAL_NAME, name);
  }
  calendarRuntimeCache_ = { key: cacheKey, calendar: calendar };
  return calendar;
}

function buildIncidentDescription(target, state, closing) {
  const lines = [
    t("cal.l.site", { v: target.name }),
    t("cal.l.url", { v: target.url }),
    t("cal.l.start", { v: formatTimestamp(new Date(state.outageStartedAtMs || state.lastCheckMs)) })
  ];
  if (closing) {
    lines.push(t("cal.l.back", { v: formatTimestamp(new Date(state.lastCheckMs)) }));
    lines.push(t("cal.l.total", { v: humanDuration(state.lastOutageDurationMs) }));
    lines.push(t("cal.l.firstOk", { code: describeHttpCode(state.httpCode), ms: msHuman(state.responseTime) }));
  } else {
    const info = getErrorInfo(state.lastErrorType);
    lines.push(t("cal.l.what", { v: info.label }));
    lines.push(t("cal.l.http", { v: describeHttpCode(state.httpCode) }));
    lines.push(t("cal.l.advice", { v: info.advice }));
    if (state.lastErrorDetails) lines.push(t("cal.l.detail", { v: state.lastErrorDetails }));
    lines.push(t("cal.l.failures", { v: state.consecutiveFailures }));
    lines.push(t("cal.l.lastCheck", { v: state.lastCheckTime }));
  }
  lines.push("");
  lines.push("— Website Monitor");
  return lines.join("\n");
}

function incidentWindow(state, endMs) {
  const startMs = state.outageStartedAtMs > 0 ? state.outageStartedAtMs : endMs;
  const safeEnd = Math.max(endMs, startMs + CONFIG.CALENDAR.MIN_EVENT_MS);
  return { start: new Date(startMs), end: new Date(safeEnd) };
}

function openIncidentEvent(calendar, target, state) {
  const win = incidentWindow(state, state.lastCheckMs || Date.now());
  const event = calendar.createEvent(`🔴 ${t("cal.t.down", { name: target.name })}`, win.start, win.end, {
    description: buildIncidentDescription(target, state, false)
  });
  event.setColor(CalendarApp.EventColor.RED);
  event.setTag(CONFIG.CALENDAR.TAG_KEY, target.name);
  logMessage(`[${target.name}] Calendar incident opened.`, "LOG");
  return event.getId();
}

function extendIncidentEvent(calendar, target, state) {
  const event = calendar.getEventById(state.calendarEventId);
  if (!event) {
    // Cineva l-a șters din Calendar în timpul incidentului: îl refacem, nu murim.
    return openIncidentEvent(calendar, target, state);
  }
  const win = incidentWindow(state, state.lastCheckMs || Date.now());
  event.setTime(event.getStartTime(), win.end);
  event.setDescription(buildIncidentDescription(target, state, false));
  return state.calendarEventId;
}

function closeIncidentEvent(calendar, target, state) {
  const recoveredAtMs = state.lastCheckMs || Date.now();
  const title = `✅ ${t("cal.t.up", { name: target.name, d: humanDuration(state.lastOutageDurationMs) })}`;
  let event = calendar.getEventById(state.calendarEventId);

  if (event) {
    const startMs = event.getStartTime().getTime();
    const endMs = Math.max(recoveredAtMs, startMs + CONFIG.CALENDAR.MIN_EVENT_MS);
    event.setTime(event.getStartTime(), new Date(endMs));
  } else {
    // Eveniment dispărut -> scriem incidentul retroactiv, ca istoricul să rămână complet.
    const startMs = recoveredAtMs - (state.lastOutageDurationMs || 0);
    const endMs = Math.max(recoveredAtMs, startMs + CONFIG.CALENDAR.MIN_EVENT_MS);
    event = calendar.createEvent(title, new Date(startMs), new Date(endMs));
    event.setTag(CONFIG.CALENDAR.TAG_KEY, target.name);
  }

  event.setTitle(title);
  event.setColor(CalendarApp.EventColor.GREEN);
  event.setDescription(buildIncidentDescription(target, Object.assign({}, state, {
    outageStartedAtMs: event.getStartTime().getTime()
  }), true));
  logMessage(`[${target.name}] Calendar incident closed (${formatDurationMs(state.lastOutageDurationMs)}).`, "LOG");
}

/**
 * Rulează după calculul stărilor. Mută calendarEventId direct în updatedStates;
 * orice eroare Calendar e înghițită per-target, monitorizarea nu are voie să cadă din cauza ei.
 */
function syncCalendarIncidents(evaluatedTargets, updatedStates, allProps) {
  const settings = getCalendarSettings(allProps);
  if (!settings.enabled) return 0;

  const failureThreshold = getFailureThreshold_(allProps);
  const work = [];
  for (const target of evaluatedTargets) {
    const st = updatedStates[target.name];
    if (!st) continue;
    const confirmedDown = st.status === STATUS.UNAVAILABLE && st.consecutiveFailures >= failureThreshold;
    const recoveredWithEvent = st.status === STATUS.OPERATIONAL && Boolean(st.calendarEventId);
    if (confirmedDown || recoveredWithEvent) {
      work.push({ target: target, state: st, confirmedDown: confirmedDown });
    }
  }
  if (work.length === 0) return 0;

  let calendar;
  try {
    calendar = resolveIncidentCalendar(settings, true);
  } catch (err) {
    logMessage(`Calendar indisponibil: ${err.toString()}`, "WARN");
    return 0;
  }
  if (!calendar) return 0;

  let touched = 0;
  for (const job of work) {
    try {
      if (job.confirmedDown) {
        job.state.calendarEventId = job.state.calendarEventId
          ? extendIncidentEvent(calendar, job.target, job.state)
          : openIncidentEvent(calendar, job.target, job.state);
      } else {
        closeIncidentEvent(calendar, job.target, job.state);
        job.state.calendarEventId = null;
      }
      touched++;
    } catch (err) {
      // ID-ul rămâne în stare: tura următoare reîncearcă exact aceeași operație.
      logMessage(`[${job.target.name}] Calendar refused the operation: ${err.toString()}`, "WARN");
    }
  }
  return touched;
}

function setCalendarSettings(enabled, mode, customId) {
  const cleanMode = Object.values(CALENDAR_MODE).includes(mode) ? mode : CALENDAR_MODE.DEDICATED;
  const payload = {
    [STORAGE.CAL_ENABLED]: enabled ? "true" : "false",
    [STORAGE.CAL_MODE]: cleanMode
  };

  const current = getCalendarSettings();
  if (cleanMode === CALENDAR_MODE.CUSTOM) {
    const id = String(customId || "").trim();
    if (!isPlausibleCalendarId(id)) {
      throw new Error(t("err.calIdInvalid"));
    }
    payload[STORAGE.CAL_ID] = id;
  } else if (cleanMode === CALENDAR_MODE.DEFAULT) {
    payload[STORAGE.CAL_ID] = "";
  } else if (current.mode !== CALENDAR_MODE.DEDICATED) {
    // Venim din alt mod: uităm ID-ul vechi, cel dedicat se regăsește după nume.
    payload[STORAGE.CAL_ID] = "";
  }

  const next = {
    enabled: Boolean(enabled),
    mode: cleanMode,
    calendarId: payload[STORAGE.CAL_ID] !== undefined ? payload[STORAGE.CAL_ID] : current.calendarId
  };

  // Validăm accesul înainte să salvăm, ca UI-ul să afle acum că ID-ul e greșit, nu la primul incident.
  if (next.enabled) {
    calendarRuntimeCache_ = null;
    resolveIncidentCalendar(next, true);
  }

  PropertiesService.getScriptProperties().setProperties(payload, false);
  calendarRuntimeCache_ = null;
  logMessage(`Calendar settings saved (enabled=${next.enabled}, mode=${cleanMode}).`, "LOG");
}

function describeCalendarForUi(allProps) {
  const settings = getCalendarSettings(allProps);
  return {
    enabled: settings.enabled,
    mode: settings.mode,
    calendarId: settings.mode === CALENDAR_MODE.CUSTOM ? settings.calendarId : "",
    calendarName: settings.enabled
      ? (allProps[STORAGE.CAL_NAME] || t("cal.pending"))
      : ""
  };
}
