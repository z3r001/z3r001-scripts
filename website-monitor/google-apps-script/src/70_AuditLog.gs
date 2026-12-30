// -----------------------------------------------------------------------------
// Log-uri în Google Sheets
// -----------------------------------------------------------------------------
function getAuditSheet(createIfMissing = true) {
  let spreadsheet;
  if (CONFIG.PERSISTENCE.SPREADSHEET_ID && CONFIG.PERSISTENCE.SPREADSHEET_ID.trim() !== "") {
    spreadsheet = SpreadsheetApp.openById(CONFIG.PERSISTENCE.SPREADSHEET_ID.trim());
  } else {
    spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  }

  if (!spreadsheet) {
    return null;
  }

  let sheet = spreadsheet.getSheetByName(CONFIG.PERSISTENCE.LOG_SHEET_NAME);
  if (sheet && createIfMissing) {
    // Foile create de v5.1 au antetul în engleză. Rescriem doar rândul 1, datele rămân.
    // Antetul urmează limba aleasă (rescriem doar rândul 1). Datele rămân coduri neutre.
    const headers = getAuditHeaders();
    const head = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
    if (String(head[0]) !== headers[0]) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    }
  }
  if (!sheet && createIfMissing) {
    logMessage(`Creez foaia "${CONFIG.PERSISTENCE.LOG_SHEET_NAME}"...`, "LOG");
    sheet = spreadsheet.insertSheet(CONFIG.PERSISTENCE.LOG_SHEET_NAME);
    const headerRange = sheet.getRange(1, 1, 1, AUDIT_COLUMN_KEYS.length);
    headerRange.setValues([getAuditHeaders()]);
    headerRange.setFontWeight("bold");
    headerRange.setBackground("#0f172a");
    headerRange.setFontColor("#ffffff");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function flushAuditEvents(events, allProps) {
  if (!CONFIG.SYSTEM.ENABLE_AUDIT_LOG || !Array.isArray(events) || events.length === 0) {
    return;
  }

  try {
    const sheet = getAuditSheet(true);
    if (!sheet) return;

    const rows = events.map(ev => [
      ev.timestamp || formatTimestamp(),
      ev.target || "unknown",
      ev.status === STATUS.OPERATIONAL ? STATUS.OPERATIONAL : STATUS.UNAVAILABLE,
      ev.httpCode || "-",
      typeof ev.responseTime === "number" ? ev.responseTime : "-",
      ev.errorType || "-",
      ev.errorDetails ? truncate(ev.errorDetails, 200) : "-",
      ev.retryAttempt > 0 ? `RETRY_${ev.retryAttempt}` : "-",
      ev.alertSent ? "YES" : "NO"
    ]);

    const startRow = sheet.getLastRow() + 1;
    sheet.getRange(startRow, 1, rows.length, AUDIT_COLUMN_KEYS.length).setValues(rows);
    maybeCleanupAuditLogs(sheet, allProps);
  } catch (err) {
    logMessage("Could not write to Google Sheets: " + err.toString(), "WARN");
  }
}

function maybeCleanupAuditLogs(sheet, allProps) {
  try {
    const lastCleanupStr = allProps[STORAGE.LAST_CLEANUP_TS];
    const lastCleanupMs = lastCleanupStr ? parseInt(lastCleanupStr, 10) : 0;
    const intervalMs = CONFIG.PERSISTENCE.CLEANUP_INTERVAL_HOURS * 3600 * 1000;

    if (!isNaN(lastCleanupMs) && (Date.now() - lastCleanupMs) < intervalMs) {
      return;
    }

    const lastRow = sheet.getLastRow();
    if (lastRow <= 1) {
      PropertiesService.getScriptProperties().setProperty(STORAGE.LAST_CLEANUP_TS, String(Date.now()));
      return;
    }

    const retentionMs = CONFIG.PERSISTENCE.LOG_RETENTION_DAYS * 24 * 60 * 60 * 1000;
    const cutoffMs = Date.now() - retentionMs;
    const numRows = lastRow - 1;
    const numCols = AUDIT_COLUMN_KEYS.length;
    const range = sheet.getRange(2, 1, numRows, numCols);
    const values = range.getValues();

    const retained = values.filter(row => {
      const val = row[0];
      if (val instanceof Date) return val.getTime() >= cutoffMs;
      const parsed = Date.parse(String(val).trim().replace(" ", "T"));
      return isNaN(parsed) ? true : parsed >= cutoffMs;
    });

    const deletedCount = values.length - retained.length;
    if (deletedCount > 0) {
      if (retained.length > 0) {
        sheet.getRange(2, 1, retained.length, numCols).setValues(retained);
      }
      sheet.getRange(2 + retained.length, 1, deletedCount, numCols).clearContent();
      logMessage(`Pruned ${deletedCount} log rows older than ${CONFIG.PERSISTENCE.LOG_RETENTION_DAYS} days.`, "LOG");
    }

    PropertiesService.getScriptProperties().setProperty(STORAGE.LAST_CLEANUP_TS, String(Date.now()));
  } catch (err) {
    logMessage("Warning while pruning the log: " + err.toString(), "WARN");
  }
}

function normalizeAuditStatus(raw) {
  const v = String(raw || "").trim().toUpperCase();
  return (v === "OPERATIONAL" || v === LEGACY_AUDIT_VALUE.UP) ? STATUS.OPERATIONAL : STATUS.UNAVAILABLE;
}

function normalizeAuditYes(raw) {
  const v = String(raw || "").trim().toUpperCase();
  return v === "YES" || v === LEGACY_AUDIT_VALUE.YES;
}

function getRecentAuditHistory(limit = 120) {
  try {
    const sheet = getAuditSheet(false);
    if (!sheet) return [];

    const lastRow = sheet.getLastRow();
    if (lastRow <= 1) return [];

    const count = Math.min(limit, lastRow - 1);
    const startRow = lastRow - count + 1;
    const values = sheet.getRange(startRow, 1, count, AUDIT_COLUMN_KEYS.length).getValues();

    return values.map(row => ({
      timestamp: row[0] instanceof Date ? formatTimestamp(row[0]) : String(row[0] || ""),
      target: String(row[1] || ""),
      status: normalizeAuditStatus(row[2]),
      httpCode: row[3] === "-" ? 0 : Number(row[3]) || 0,
      responseTime: row[4] === "-" ? 0 : Number(row[4]) || 0,
      // Codul pleacă spre browser; panoul îl traduce cu același dicționar.
      errorType: normalizeErrorTypeCode(row[5]),
      errorDetails: String(row[6] || "-"),
      retryStage: String(row[7] || "-"),
      alertSent: normalizeAuditYes(row[8])
    }));
  } catch (_) {
    return [];
  }
}
