// -----------------------------------------------------------------------------
// API RPC pentru Interfața Grafică (google.script.run)
// -----------------------------------------------------------------------------
function apiGetDashboardData() {
  assertOwner();
  const allProps = PropertiesService.getScriptProperties().getProperties();
  const targets = getConfiguredTargets(allProps);
  const stateMap = loadAllTargetStates(targets, allProps);
  const creds = getTelegramCredentials(allProps);
  const triggers = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === "executeBatch");
  const history = getRecentAuditHistory(120);

  // Calculăm disponibilitatea pe fiecare target din fereastra de audit
  const statsByTarget = {};
  for (const row of history) {
    if (!statsByTarget[row.target]) {
      statsByTarget[row.target] = { total: 0, ok: 0 };
    }
    statsByTarget[row.target].total++;
    if (row.status === STATUS.OPERATIONAL) {
      statsByTarget[row.target].ok++;
    }
  }

  const nowMs = Date.now();
  const mail = getEmailSettings(allProps);
  return {
    version: APP_VERSION,
    serverTime: formatTimestamp(),
    timezone: CONFIG.SYSTEM.TIMEZONE,
    email: {
      enabled: mail.enabled,
      wanted: mail.wanted,
      recipients: mail.recipients.join(", "),
      historyMode: mail.historyMode,
      sheetLinked: Boolean(getHistorySheetInfo()),
      ownerEmail: getOwnerEmail()
    },
    defaultPollingMinutes: CONFIG.RESILIENCE.DEFAULT_POLLING_MINUTES,
    failureThreshold: getFailureThreshold_(allProps),
    monitor: describeMonitorSettings_(allProps),
    quickSettingsUrl: quickSettingsUrl_(),
    triggerActive: triggers.length > 0,
    triggerMinutes: parseInt(allProps[STORAGE.TRIGGER_MINUTES], 10) || 1,
    runtimeTodayMin: Math.round(parseRuntimeToday(allProps, nowMs) / 60000),
    runtimeThrottled: isRuntimeThrottled(allProps, nowMs),
    lang: getLanguage(),
    channels: getReadyChannelIds(allProps),
    webhooks: describeWebhooksForUi(allProps),
    customHooks: describeCustomWebhooksForUi(allProps),
    discord: describeDiscordForUi(allProps),
    googleChat: describeGoogleChatForUi(allProps),
    calendar: describeCalendarForUi(allProps),
    telegram: {
      configured: creds.isValid,
      maskedToken: creds.maskedToken,
      chatId: creds.isValid ? creds.chatId : ""
    },
    targets: targets.map(t => {
      const s = stateMap[t.name] || createDefaultState();
      const st = statsByTarget[t.name];
      const u7 = uptimeFromDaily(s.daily, 7, nowMs);
      const u30 = uptimeFromDaily(s.daily, 30, nowMs);
      const u1 = uptimeFromDaily(s.daily, 1, nowMs);
      // Contorul zilnic e sursa bună; jurnalul din Sheet rămâne doar plasă pentru stări vechi fără contor.
      const uptimePct = u7
        ? u7.pct
        : (st && st.total > 0
          ? Number(((st.ok / st.total) * 100).toFixed(1))
          : (s.lastCheckMs > 0 ? (s.status === STATUS.OPERATIONAL ? 100 : 0) : null));

      return {
        name: t.name,
        url: t.url,
        expectedCodes: t.expectedCodes,
        expectedBodySubstring: t.expectedBodySubstring,
        forbiddenBodySubstrings: t.forbiddenBodySubstrings,
        pollingIntervalMinutes: t.pollingIntervalMinutes,
        validateSsl: t.validateSsl,
        followRedirects: t.followRedirects,
        enabled: t.enabled,
        uptimePct: uptimePct,
        uptimeToday: u1 ? u1.pct : null,
        uptime30d: u30 ? u30.pct : null,
        checks7d: u7 ? u7.total : 0,
        state: {
          status: s.status,
          notifiedStatus: s.notifiedStatus,
          httpCode: s.httpCode,
          responseTime: s.responseTime,
          lastCheckTime: s.lastCheckTime,
          lastCheckMs: s.lastCheckMs,
          lastStateChange: s.lastStateChange,
          consecutiveFailures: s.consecutiveFailures,
          retryAttempt: s.retryAttempt,
          lastErrorType: s.lastErrorType,
          lastErrorLabel: s.lastErrorType ? getErrorInfo(s.lastErrorType).label : null,
          errorCategory: s.status === STATUS.OPERATIONAL ? "up" : getErrorInfo(s.lastErrorType).category,
          calendarIncidentOpen: Boolean(s.calendarEventId)
        }
      };
    }),
    history: history
  };
}

function apiSaveTargets(targetsList, renameMap = null) {
  assertOwner();
  // Sub blocaj: o tură care rulează acum nu mai poate rescrie starea unui site șters sau redenumit.
  withScriptLock(() => saveConfiguredTargets(targetsList, renameMap));
  return apiGetDashboardData();
}

function apiSaveTelegramSettings(botToken, chatId) {
  assertOwner();
  const allProps = PropertiesService.getScriptProperties().getProperties();
  const current = getTelegramCredentials(allProps);
  const effectiveToken = (botToken && String(botToken).trim() !== "")
    ? String(botToken).trim()
    : (current.isValid ? current.token : "");

  setTelegramCredentials(effectiveToken, chatId);
  return apiGetDashboardData();
}

function apiSendTestTelegram() {
  assertOwner();
  const allProps = PropertiesService.getScriptProperties().getProperties();
  const creds = getTelegramCredentials(allProps);
  if (!creds.isValid) {
    throw new Error(t("err.tgNotConfigured"));
  }

  const msg = [
    `🔵 <b>${escapeHtml(t("tg.test.title"))}</b>`,
    escapeHtml(t("tg.test.body")),
    `<i>${escapeHtml(t("common.serverTime", { t: formatTimestamp() }))}</i>`,
    "",
    "<i>Website Monitor</i>"
  ].join("\n");

  const ok = sendTelegramHtml(msg, "TEST_UI", creds);
  if (!ok) {
    throw new Error(t("err.tgRejected"));
  }
  return { ok: true, sentAt: formatTimestamp() };
}

function apiSaveCalendarSettings(enabled, mode, customId) {
  assertOwner();
  setCalendarSettings(Boolean(enabled), String(mode || ""), customId);
  return apiGetDashboardData();
}

function apiSendTestCalendarEvent() {
  assertOwner();
  const settings = getCalendarSettings();
  if (!settings.enabled) {
    throw new Error(t("err.calNotEnabled"));
  }
  const calendar = resolveIncidentCalendar(settings, true);
  const start = new Date();
  const end = new Date(start.getTime() + CONFIG.CALENDAR.TEST_EVENT_MINUTES * 60000);
  const event = calendar.createEvent(`🧪 ${t("cal.t.test")}`, start, end, {
    description: [
      t("cal.test.l1"),
      t("common.serverTime", { t: formatTimestamp(start) }),
      t("cal.test.l2"),
      "",
      "— Website Monitor"
    ].join("\n")
  });
  event.setColor(CalendarApp.EventColor.CYAN);
  return { ok: true, calendarName: calendar.getName(), start: formatTimestamp(start) };
}

function apiSaveEmailSettings(enabled, recipients, historyMode) {
  assertOwner();
  setEmailSettings(Boolean(enabled), recipients, String(historyMode || "link"));
  return apiGetDashboardData();
}

function apiSendTestEmail() {
  assertOwner();
  const allProps = PropertiesService.getScriptProperties().getProperties();
  const settings = getEmailSettings(allProps);
  if (settings.recipients.length === 0) {
    throw new Error(t("err.mailSaveFirst"));
  }
  const history = prepareHistory(settings, allProps);
  if (!sendMail(settings, buildTestEmail(history), history.blobs)) {
    throw new Error(t("err.mailFailed"));
  }
  return { ok: true, to: settings.recipients.join(", "), attachments: history.blobs.length, linked: Boolean(history.sheet) };
}

function apiSaveWebhooks(enabled, hooks, secret) {
  assertOwner();
  setWebhookSettings(Boolean(enabled), Array.isArray(hooks) ? hooks : [], secret);
  return apiGetDashboardData();
}

function apiSendTestWebhook() {
  assertOwner();
  const settings = getWebhookSettings();
  if (settings.hooks.length === 0) {
    throw new Error(t("err.hookNone"));
  }
  const result = sendWebhookTest(settings);
  if (result.ok === 0) {
    throw new Error(t("err.hookFailed", { detail: result.lastError || "-" }));
  }
  return { ok: result.ok, total: settings.hooks.length, lastError: result.lastError };
}

/** Canalul Discord. cfg = { enabled, url, threadId, mention, mentionId, silentRecovery }; url gol = păstrează. */
function apiSaveDiscord(cfg) {
  assertOwner();
  setDiscordSettings(cfg && typeof cfg === "object" ? cfg : {});
  return apiGetDashboardData();
}

function apiSendTestDiscord() {
  assertOwner();
  const settings = getDiscordSettings();
  if (!settings.url) throw new Error(t("err.dcNone"));
  // Ca la webhook-ul custom: testul merge și cu comutatorul oprit.
  const res = sendDiscordTest(settings);
  if (!res.ok) throw new Error(t("err.dcFailed", { detail: res.error || "-" }));
  return { ok: true };
}

/** Canalul Google Chat. cfg = { enabled, url, threadPerSite }; url gol = păstrează, „-” = șterge. */
function apiSaveGoogleChat(cfg) {
  assertOwner();
  withScriptLock(() => setGoogleChatSettings(cfg && typeof cfg === "object" ? cfg : {}));
  return apiGetDashboardData();
}

function apiSendTestGoogleChat() {
  assertOwner();
  const settings = getGoogleChatSettings();
  if (!settings.url) throw new Error(t("err.gcNone"));
  const res = sendGoogleChatTest(settings);
  if (!res.ok) throw new Error(t("err.gcFailed", { detail: res.error || "-" }));
  return { ok: true };
}

/**
 * Webhook-urile custom (maximum 10). cfg = { id, label, enabled, url, method, template, headerName, headerValue }.
 * id gol = adaugă unul nou. url gol = păstrează adresa, „-” = o șterge; headerValue la fel.
 */
function apiSaveCustomWebhook(cfg) {
  assertOwner();
  saveCustomWebhook(cfg && typeof cfg === "object" ? cfg : {});
  return apiGetDashboardData();
}

function apiDeleteCustomWebhook(id) {
  assertOwner();
  deleteCustomWebhook(String(id || ""));
  return apiGetDashboardData();
}

function apiSendTestCustomWebhook(id) {
  assertOwner();
  const hook = getCustomWebhookList().find(h => h.id === String(id || ""));
  if (!hook) throw new Error(t("err.cwGone"));
  if (!hook.url) throw new Error(t("err.cwNone"));
  // Testul merge și cu comutatorul oprit: vrei să vezi că adresa e bună înainte să pornești alertele.
  const res = sendCustomWebhookTest(Object.assign({}, hook, { enabled: true }), getWebhookSettings().secret);
  if (!res.ok) throw new Error(t("err.cwFailed", { detail: res.error || "-" }));
  return { ok: true, method: hook.method };
}

/**
 * Schimbă limba peste tot: panou, alerte, e-mail, Calendar, antetul foii.
 * Întoarce dicționarul nou + datele panoului, ca browserul să se re-traducă fără reîncărcare.
 */
function apiSetLanguage(code) {
  assertOwner();
  const lang = normalizeLang(code);
  PropertiesService.getScriptProperties().setProperty(STORAGE.LANG, lang);
  setRuntimeLanguage(lang);
  return { i18n: getUiDictionary(lang), dashboard: apiGetDashboardData() };
}

function apiToggleTrigger(enable) {
  assertOwner();
  if (enable) {
    installTrigger();
  } else {
    const existing = ScriptApp.getProjectTriggers();
    for (const trigger of existing) {
      if (trigger.getHandlerFunction() === "executeBatch") {
        ScriptApp.deleteTrigger(trigger);
      }
    }
    logMessage("Automatic trigger stopped from the dashboard.", "LOG");
  }
  return apiGetDashboardData();
}

function apiRunManualCheck() {
  assertOwner();
  executeBatch(true, null);
  return apiGetDashboardData();
}

function apiRunSingleTargetCheck(targetName) {
  assertOwner();
  executeBatch(true, targetName);
  return apiGetDashboardData();
}

function apiResetStates() {
  assertOwner();
  // Sub blocaj: în v6.2 tura în curs salva peste reset și contoarele reveneau.
  withScriptLock(() => resetAllStates());
  return apiGetDashboardData();
}

/** Adresa paginii de setări rapide. Goală când web app-ul nu e publicat (panoul deschis din foaie). */
function quickSettingsUrl_() {
  try {
    const url = ScriptApp.getService().getUrl();
    return url ? `${url}?page=settings` : "";
  } catch (_) {
    return "";
  }
}
