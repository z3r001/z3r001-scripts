// -----------------------------------------------------------------------------
// Alerte pe e-mail (din v5.3): alertă scurtă sus, detalii tehnice jos, istoric complet atașat
// -----------------------------------------------------------------------------
// De la labnol am păstrat două lucruri bune: verificarea cotei MailApp înainte de trimitere și lista
// de destinatari separați prin virgulă. Restul e nou: el trimitea un link spre Sheet, aici primești
// fișierul. Iar HTML-ul e construit pe tabele cu stiluri inline, pentru că Gmail, Outlook și
// aplicațiile de telefon aruncă orice <style> sau CSS modern.

// Culori cu contrast verificat (text alb pe fundal >= 4.5:1, iar pe galben textul e închis la culoare).
const MAIL_PALETTE = Object.freeze({
  down:    { solid: "#DC2626", text: "#FFFFFF", soft: "#FEF2F2", ink: "#7F1D1D" },
  ssl:     { solid: "#FACC15", text: "#422006", soft: "#FEFCE8", ink: "#713F12" },
  content: { solid: "#C2410C", text: "#FFFFFF", soft: "#FFF7ED", ink: "#7C2D12" },
  up:      { solid: "#15803D", text: "#FFFFFF", soft: "#F0FDF4", ink: "#14532D" },
  info:    { solid: "#2563EB", text: "#FFFFFF", soft: "#EFF6FF", ink: "#1E3A8A" }
});

function parseRecipients(raw) {
  const list = String(raw || "")
    .split(/[,;\s]+/)
    .map(x => x.trim().toLowerCase())
    .filter(Boolean);
  const unique = Array.from(new Set(list));
  const bad = unique.find(e => !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(e));
  if (bad) throw new Error(t("err.mailInvalid", { addr: bad }));
  if (unique.length > CONFIG.EMAIL.MAX_RECIPIENTS) {
    throw new Error(t("err.mailMax", { n: CONFIG.EMAIL.MAX_RECIPIENTS }));
  }
  return unique;
}

function getOwnerEmail() {
  try {
    return String(Session.getEffectiveUser().getEmail() || "");
  } catch (_) {
    return "";
  }
}

function getEmailSettings(allProps = null) {
  const props = allProps || PropertiesService.getScriptProperties().getProperties();
  let recipients = [];
  try {
    recipients = parseRecipients(props[STORAGE.MAIL_TO] || getOwnerEmail());
  } catch (_) {
    recipients = [];
  }
  // Cum ajunge istoricul în e-mail. „link” e varianta lui Amit: un link spre foaia ta Google,
  // pe care Gmail îl arată ca un card jos, ca pe un atașament. Valorile vechi true/false (v5.3)
  // se citesc ca „both” / „link”.
  const raw = String(props[STORAGE.MAIL_ATTACH] || "link");
  const historyMode = MAIL_HISTORY_MODES.includes(raw) ? raw : (raw === "true" ? "both" : "link");
  return {
    enabled: props[STORAGE.MAIL_ENABLED] === "true" && recipients.length > 0,
    wanted: props[STORAGE.MAIL_ENABLED] === "true",
    recipients: recipients,
    historyMode: historyMode,
    attachHistory: historyMode === "attach" || historyMode === "both",
    linkHistory: historyMode === "link" || historyMode === "both"
  };
}

const MAIL_HISTORY_MODES = Object.freeze(["link", "attach", "both"]);

function setEmailSettings(enabled, recipientsRaw, historyMode) {
  const mode = MAIL_HISTORY_MODES.includes(historyMode) ? historyMode : "link";
  let recipients;
  try {
    recipients = parseRecipients(String(recipientsRaw || "").trim() || getOwnerEmail());
  } catch (err) {
    // v6.2 nu te lăsa nici să OPREȘTI e-mailul cu o adresă greșită în câmp. Oprirea trebuie să meargă
    // mereu; adresa rămâne cea salvată înainte, ca s-o corectezi când îl repornești.
    if (enabled) throw err;
    PropertiesService.getScriptProperties().setProperties({
      [STORAGE.MAIL_ENABLED]: "false",
      [STORAGE.MAIL_ATTACH]: mode
    }, false);
    logMessage("Email alerts turned off (the address in the field was invalid and was not saved).", "LOG");
    return;
  }
  if (enabled && recipients.length === 0) {
    throw new Error(t("err.mailNone"));
  }
  PropertiesService.getScriptProperties().setProperties({
    [STORAGE.MAIL_ENABLED]: enabled ? "true" : "false",
    [STORAGE.MAIL_TO]: recipients.join(", "),
    [STORAGE.MAIL_ATTACH]: mode
  }, false);
  logMessage(`Email settings saved (enabled=${Boolean(enabled)}, ${recipients.length} recipient(s)).`, "LOG");
}

// --- Atașamente ---------------------------------------------------------------

function csvCell(value) {
  let str = value === null || value === undefined ? "" : String(value);
  if (value instanceof Date) str = formatTimestamp(value);
  // Anti CSV-injection (OWASP): o celulă care începe cu = + - @ e executată ca formulă de Excel.
  if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
  return /[";\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

function toCsv(rows) {
  // BOM + ; ca separator: Excel în română deschide direct cu diacritice și coloane corecte.
  return "\uFEFF" + rows.map(r => r.map(csvCell).join(";")).join("\r\n") + "\r\n";
}

function readFullAuditRows() {
  const sheet = getAuditSheet(false);
  if (!sheet) return null;
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  // Foaia ține coduri neutre; exportul le traduce în limba aleasă. Rândurile v5.3 (în română) trec prin aceleași normalizări.
  return sheet.getRange(2, 1, lastRow - 1, AUDIT_COLUMN_KEYS.length).getValues()
    .filter(r => String(r[0]).trim() !== "")
    .map(r => {
      const copy = r.slice();
      copy[2] = normalizeAuditStatus(copy[2]) === STATUS.OPERATIONAL ? t("csv.up") : t("csv.down");
      const code = normalizeErrorTypeCode(copy[5]);
      copy[5] = code ? t(`err.${code}.label`) : "-";
      copy[7] = /^\D*(\d+)$/.test(String(copy[7])) ? t("csv.retry", { n: String(copy[7]).replace(/\D/g, "") }) : copy[7];
      copy[8] = normalizeAuditYes(copy[8]) ? t("csv.yes") : t("csv.no");
      return copy;
    });
}

function buildDailySummaryRows(allProps, freshStates = null) {
  const targets = getConfiguredTargets(allProps);
  // freshStates vine din tura curentă, încă nesalvată: fără el, rezumatul ar rămâne cu o verificare în urmă.
  const states = Object.assign(loadAllTargetStates(targets, allProps), freshStates || {});
  const rows = [["site", "day", "checks", "ok", "pct"].map(k => t(`csv.d.${k}`))];
  for (const tg of targets) {
    const daily = (states[tg.name] && states[tg.name].daily) || {};
    for (const day of Object.keys(daily).sort()) {
      const [ok, total] = daily[day];
      rows.push([tg.name, day, total, ok, fmtDecimal((ok / total) * 100, 2)]);
    }
  }
  return rows;
}

/**
 * Foaia de calcul în care trăiește scriptul (varianta labnol). Null când scriptul e standalone:
 * atunci nu avem ce link să dăm și cădem automat pe atașament.
 */
function getHistorySheetInfo() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) return null;
    const sheet = ss.getSheetByName(CONFIG.PERSISTENCE.LOG_SHEET_NAME);
    return {
      name: ss.getName(),
      url: sheet ? `${ss.getUrl()}#gid=${sheet.getSheetId()}` : ss.getUrl()
    };
  } catch (_) {
    return null;
  }
}

/** Cardul care arată ca un atașament, dar e un link: pictogramă, nume, buton. */
function mailSheetCard(info) {
  if (!info) return "";
  return [
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:4px 0 14px 0;background:#FFFFFF;border:1px solid #D1D5DB;border-radius:12px;">`,
    `<tr><td width="52" valign="middle" style="padding:12px 0 12px 12px;">`,
    `<a href="${escapeHtml(info.url)}" style="text-decoration:none;">${mailImg("sheet", 40, "Google Sheets")}</a></td>`,
    `<td valign="middle" style="padding:12px;font-family:${MAIL_FONT};">`,
    `<div style="font-size:14px;font-weight:700;color:#111827;">${escapeHtml(info.name)}</div>`,
    `<div style="font-size:12px;color:#6B7280;margin-top:2px;">${escapeHtml(t("mail.sheet.note"))}</div></td>`,
    `<td align="right" valign="middle" style="padding:12px;">`,
    `<a href="${escapeHtml(info.url)}" style="display:inline-block;background:#15803D;color:#FFFFFF;font-family:${MAIL_FONT};font-size:13px;font-weight:700;text-decoration:none;padding:9px 14px;border-radius:8px;">${escapeHtml(t("mail.sheet.open"))}</a>`,
    `</td></tr></table>`
  ].join("");
}

function maybeZip(blob, baseName) {
  return blob.getBytes().length > CONFIG.EMAIL.ZIP_ABOVE_BYTES
    ? Utilities.zip([blob], `${baseName}.zip`)
    : blob;
}

/** Întoarce { blobs, note }; note e fraza care explică în e-mail ce e atașat. */
function buildHistoryAttachments(allProps, freshStates = null) {
  const stamp = Utilities.formatDate(new Date(), CONFIG.SYSTEM.TIMEZONE, "yyyy-MM-dd_HHmm");
  const blobs = [];
  const notes = [];

  try {
    const rows = readFullAuditRows();
    if (rows && rows.length > 0) {
      const name = `${CONFIG.EMAIL.HISTORY_FILE_PREFIX}-full-${stamp}`;
      const blob = Utilities.newBlob(toCsv([getAuditHeaders()].concat(rows)), "text/csv", `${name}.csv`);
      const packed = maybeZip(blob, name);
      blobs.push(packed);
      notes.push(t("mail.att.full", { n: rows.length, zip: packed !== blob ? t("mail.att.zip") : "" }));
    }
  } catch (err) {
    logMessage(`Could not read the history for the attachment: ${err.toString()}`, "WARN");
  }

  const summary = buildDailySummaryRows(allProps, freshStates);
  if (summary.length > 1) {
    const name = `${CONFIG.EMAIL.HISTORY_FILE_PREFIX}-daily-${stamp}`;
    blobs.push(Utilities.newBlob(toCsv(summary), "text/csv", `${name}.csv`));
    notes.push(t("mail.att.daily", { n: summary.length - 1 }));
  }

  return {
    blobs: blobs,
    note: notes.length > 0
      ? t("mail.att.note", { list: notes.join(t("mail.att.and")) })
      : t("mail.att.none")
  };
}

/**
 * Ce pleacă cu e-mailul despre istoric: cardul-link spre foaie, fișierele atașate, sau ambele.
 * Dacă ai cerut link dar scriptul nu stă într-o foaie Google, cădem pe atașament: altfel ai rămâne fără istoric.
 */
function prepareHistory(settings, allProps, freshStates = null) {
  const sheet = settings.linkHistory ? getHistorySheetInfo() : null;
  const wantAttach = settings.attachHistory || (settings.linkHistory && !sheet);
  const attach = wantAttach ? buildHistoryAttachments(allProps, freshStates) : { blobs: [], note: "" };
  return {
    blobs: attach.blobs,
    note: attach.note,
    sheet: sheet,
    card: mailSheetCard(sheet)
  };
}

// --- Șablon HTML ---------------------------------------------------------------
// Tot e construit pe tabele cu stiluri inline: Gmail și Outlook aruncă blocurile <style>,
// iar Outlook pe Windows randează cu motorul Word, care nu știe flexbox sau grid.
// Graficele (banda de 30 de zile) sunt celule colorate, nu imagini: se văd chiar și cu
// imaginile blocate, iar la cititoarele de ecran au text alternativ.

const MAIL_FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif";
const MAIL_MONO = "ui-monospace,Menlo,Consolas,monospace";

function mailImg(name, size, alt) {
  return `<img src="cid:wm_${name}" width="${size}" height="${size}" alt="${escapeHtml(alt)}" style="display:block;border:0;outline:none;width:${size}px;height:${size}px;">`;
}

/** Fraza de deschidere, ca între oameni: întâi dacă e de bine sau de rău, apoi detaliile. */
function mailLead(alerts) {
  const bad = alerts.filter(a => a.status !== STATUS.OPERATIONAL).length;
  if (bad === 0) return t("mail.lead.good", { n: alerts.length });
  if (bad === alerts.length) return t("mail.lead.bad", { n: bad });
  return t("mail.lead.mixed", { n: bad, m: alerts.length - bad });
}

/** Trei căsuțe cu cifrele care contează. */
function mailStatTiles(alert) {
  const cat = alertCategory(alert);
  const pal = MAIL_PALETTE[cat];
  const tiles = [];
  if (alert.status === STATUS.OPERATIONAL) {
    tiles.push([t("mail.s.wasDown"), downtimeHuman(alert) || "-"]);
  } else {
    tiles.push([t("mail.s.downFor"), alert.outageStartedAtMs > 0 ? humanDuration(Date.now() - alert.outageStartedAtMs) : "-"]);
  }
  tiles.push([t("mail.s.response"), alert.httpCode ? msHuman(alert.responseTime) : t("http.none")]);
  tiles.push([t("mail.s.uptime"), alert.uptime7d ? `${fmtDecimal(alert.uptime7d.pct, 2)}%` : "-"]);
  const cells = tiles.map(([label, value]) => [
    `<td width="33%" valign="top" style="padding:0 4px;">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:10px;">`,
    `<tr><td style="padding:10px 12px;font-family:${MAIL_FONT};">`,
    `<div style="font-size:11px;line-height:1.3;color:#6B7280;text-transform:uppercase;letter-spacing:.6px;">${escapeHtml(label)}</div>`,
    `<div style="font-size:17px;line-height:1.3;font-weight:700;color:${pal.ink};margin-top:3px;">${escapeHtml(value)}</div>`,
    `</td></tr></table></td>`
  ].join("")).join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:12px 0 0 0;"><tr>${cells}</tr></table>`;
}

/**
 * Banda de 30 de zile: un pătrățel pe zi, colorat după disponibilitate. Aceeași idee ca pe paginile
 * de status publice, dar făcută din celule de tabel ca să meargă în orice client de e-mail.
 */
function mailUptimeStrip(alert) {
  const daily = alert.daily || {};
  if (Object.keys(daily).length === 0) return "";
  const nowMs = Date.now();
  const cells = [];
  for (let i = 29; i >= 0; i--) {
    const key = dayKey(nowMs - i * 86400000);
    const v = daily[key];
    let color = "#E5E7EB";
    let label = `${key}: ${t("mail.strip.noData")}`;
    if (v && v[1] > 0) {
      const pct = (v[0] / v[1]) * 100;
      color = pct >= 99.5 ? "#22C55E" : (pct >= 97 ? "#FACC15" : "#EF4444");
      label = `${key}: ${fmtDecimal(pct, 1)}%`;
    }
    cells.push(`<td width="3%" title="${escapeHtml(label)}" style="background:${color};height:26px;font-size:0;line-height:0;border-right:2px solid #F9FAFB;border-radius:2px;">&nbsp;</td>`);
  }
  return [
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:14px 0 0 0;">`,
    `<tr><td style="font-family:${MAIL_FONT};font-size:12px;color:#374151;font-weight:600;padding:0 4px 6px 4px;">${escapeHtml(t("mail.strip.title"))}</td></tr>`,
    `<tr><td style="padding:0 4px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;table-layout:fixed;"><tr>${cells.join("")}</tr></table></td></tr>`,
    `<tr><td style="padding:4px 4px 0 4px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>`,
    `<td style="font-family:${MAIL_FONT};font-size:11px;color:#9CA3AF;">${escapeHtml(t("mail.strip.ago"))}</td>`,
    `<td align="right" style="font-family:${MAIL_FONT};font-size:11px;color:#9CA3AF;">${escapeHtml(t("mail.strip.today"))}</td>`,
    `</tr></table></td></tr></table>`
  ].join("");
}

function mailBanner(alert) {
  const cat = alertCategory(alert);
  const pal = MAIL_PALETTE[cat];
  const when = alert.status === STATUS.OPERATIONAL
    ? t("alert.recoveredAt", { t: shortTime(alert.lastStateChange) })
    : sinceSentence(alert);
  return [
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:0 0 16px 0;background:${pal.soft};border:1px solid ${pal.solid};border-radius:14px;">`,
    `<tr><td style="padding:16px 16px 6px 16px;">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>`,
    `<td width="48" valign="top" style="padding-right:12px;">${mailImg(cat, 44, t(`mail.label.${cat}`))}</td>`,
    `<td valign="middle" style="font-family:${MAIL_FONT};">`,
    `<div style="display:inline-block;background:${pal.solid};color:${pal.text};font-size:10px;font-weight:700;letter-spacing:1px;padding:3px 8px;border-radius:999px;">${escapeHtml(t(`mail.label.${cat}`))}</div>`,
    `<div style="font-size:20px;line-height:1.3;font-weight:700;color:#111827;margin-top:6px;">${escapeHtml(headlineFor(alert))}</div>`,
    `</td></tr></table></td></tr>`,
    `<tr><td style="padding:6px 16px 0 16px;font-family:${MAIL_FONT};font-size:15px;line-height:1.55;color:${pal.ink};">`,
    `${escapeHtml(plainReason(alert))}<br><b>${escapeHtml(when)}</b>`,
    `</td></tr>`,
    `<tr><td style="padding:2px 12px 16px 12px;">${mailStatTiles(alert)}${mailUptimeStrip(alert)}</td></tr>`,
    `</table>`
  ].join("");
}

function mailDetailRow(label, value, mono) {
  // Doar URL-urile și mesajele tehnice au voie să fie rupte oriunde; textul normal se rupe la spații.
  const font = mono ? MAIL_MONO : MAIL_FONT;
  const wrap = mono ? "overflow-wrap:anywhere;word-break:break-word;" : "";
  return `<tr><td style="padding:7px 12px;border-top:1px solid #F3F4F6;color:#6B7280;font-family:${MAIL_FONT};font-size:13px;width:38%;vertical-align:top;">${escapeHtml(label)}</td>` +
    `<td style="padding:7px 12px;border-top:1px solid #F3F4F6;color:#111827;font-family:${font};font-size:13px;${wrap}">${escapeHtml(value)}</td></tr>`;
}

function mailDetailTable(alert) {
  const cat = alertCategory(alert);
  const pal = MAIL_PALETTE[cat];
  const info = getErrorInfo(alert.errorType);
  const rows = [
    mailDetailRow(t("mail.r.address"), alert.url || "-", true),
    mailDetailRow(t("mail.r.status"), humanStatus(alert.status, alert.errorType), false),
    mailDetailRow(t("mail.r.http"), describeHttpCode(alert.httpCode), false),
    mailDetailRow(t("mail.r.response"), `${msHuman(alert.responseTime)}${alert.isBatchDuration ? ` (${t("alert.batch")})` : ""}`, false)
  ];
  if (alert.status === STATUS.OPERATIONAL) {
    if (alert.downtimeFormatted) rows.push(mailDetailRow(t("mail.r.downExact"), alert.downtimeFormatted, false));
    if (alert.unreportedOutageStart) rows.push(mailDetailRow(t("mail.r.unreported"), `${alert.unreportedOutageStart} → ${alert.lastStateChange}`, true));
  } else {
    rows.push(mailDetailRow(t("mail.r.type"), info.label, false));
    rows.push(mailDetailRow(t("mail.r.internal"), alert.errorType || ERROR_TYPE.UNKNOWN, true));
    if (alert.errorDetails) rows.push(mailDetailRow(t("mail.r.message"), truncate(alert.errorDetails, 300), true));
    rows.push(mailDetailRow(t("mail.r.failures"), String(alert.consecutiveFailures || "-"), false));
    rows.push(mailDetailRow(t("mail.r.advice"), info.advice, false));
  }
  if (alert.uptime7d) {
    rows.push(mailDetailRow(t("mail.r.uptime7"), t("mail.v.uptime7", { pct: fmtDecimal(alert.uptime7d.pct, 2), ok: alert.uptime7d.ok, total: alert.uptime7d.total, n: alert.uptime7d.total }), false));
  }
  rows.push(mailDetailRow(t("mail.r.interval"), unitText("minute", alert.pollingMinutes || CONFIG.RESILIENCE.DEFAULT_POLLING_MINUTES), false));
  rows.push(mailDetailRow(t("mail.r.ssl"), alert.validateSsl === false ? t("mail.v.off") : t("mail.v.on"), false));

  return [
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:0 0 14px 0;background:#FFFFFF;border:1px solid #E5E7EB;border-left:4px solid ${pal.solid};border-radius:10px;">`,
    `<tr><td colspan="2" style="padding:10px 12px;font-family:${MAIL_FONT};font-size:14px;font-weight:700;color:#111827;">${escapeHtml(alert.targetName)}</td></tr>`,
    rows.join(""),
    `</table>`
  ].join("");
}

function wrapMailDocument(preheader, lead, topHtml, detailsHtml, history) {
  return [
    `<!DOCTYPE html><html lang="${getLanguage()}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">`,
    `<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>Website Monitor</title></head>`,
    `<body style="margin:0;padding:0;background:#EEF2F6;">`,
    // Preheader: rândul gri din inbox. Primul lucru pe care îl vede omul, deci e alerta în sine.
    `<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${escapeHtml(preheader)}</div>`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF2F6;"><tr><td align="center" style="padding:24px 10px;">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;">`,
    // Antet: logo + nume, pe fundal închis — identitate clară chiar și în lista de 40 de e-mailuri.
    `<tr><td style="background:#0F172A;border-radius:16px 16px 0 0;padding:18px 22px;">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>`,
    `<td width="44" valign="middle" style="padding-right:12px;">${mailImg("logo", 40, "Website Monitor")}</td>`,
    `<td valign="middle" style="font-family:${MAIL_FONT};">`,
    `<div style="font-size:17px;font-weight:700;color:#F8FAFC;letter-spacing:.2px;">Website Monitor</div>`,
    `<div style="font-size:12px;color:#94A3B8;margin-top:2px;">${escapeHtml(formatTimestamp())}</div>`,
    `</td></tr></table></td></tr>`,
    `<tr><td style="background:#FFFFFF;padding:22px 22px 6px 22px;">`,
    `<div style="font-family:${MAIL_FONT};font-size:15px;line-height:1.55;color:#374151;margin:0 0 16px 0;">${escapeHtml(lead)}</div>`,
    topHtml,
    `</td></tr>`,
    `<tr><td style="background:#F9FAFB;padding:18px 22px 8px 22px;border-top:1px solid #E5E7EB;">`,
    `<div style="font-family:${MAIL_FONT};font-size:11px;font-weight:700;letter-spacing:1.2px;color:#6B7280;margin-bottom:12px;">${escapeHtml(t("mail.details"))}</div>`,
    detailsHtml,
    `</td></tr>`,
    // Ca la labnol: istoricul stă jos, unde omul caută atașamentele.
    history.card ? `<tr><td style="background:#F9FAFB;padding:0 22px;">${history.card}</td></tr>` : "",
    `<tr><td style="background:#F9FAFB;border-radius:0 0 16px 16px;padding:6px 22px 22px 22px;font-family:${MAIL_FONT};font-size:12px;line-height:1.6;color:#6B7280;">`,
    `${history.note ? `${escapeHtml(history.note)}<br>` : ""}${escapeHtml(t("mail.footer", { t: formatTimestamp() }))}`,
    `</td></tr></table></td></tr></table></body></html>`
  ].join("");
}

function buildAlertEmail(alerts, history) {
  const down = alerts.filter(a => a.status !== STATUS.OPERATIONAL);
  const up = alerts.filter(a => a.status === STATUS.OPERATIONAL);
  let subject;
  if (alerts.length === 1) {
    const a = alerts[0];
    const icon = CATEGORY_EMOJI[alertCategory(a)];
    subject = a.status === STATUS.OPERATIONAL
      ? `${icon} ${downtimeHuman(a) ? t("mail.subj.upAfter", { name: a.targetName, d: downtimeHuman(a) }) : headlineFor(a)}`
      : `${icon} ${headlineFor(a)}`;
  } else {
    const parts = [];
    if (down.length) parts.push(t("alert.nDown", { n: down.length }));
    if (up.length) parts.push(t("alert.nUp", { n: up.length }));
    subject = `${down.length ? "🔴" : "✅"} Website Monitor: ${parts.join(", ")}`;
  }

  // Picatele primele: cine deschide e-mailul trebuie să vadă întâi ce arde.
  const ordered = sortBySeverity(alerts);
  const preheader = ordered.map(a => `${headlineFor(a)}. ${plainReason(a)}`).join(" ");
  const images = ["logo"].concat(Array.from(new Set(ordered.map(alertCategory)))).concat(history.card ? ["sheet"] : []);
  const html = wrapMailDocument(
    preheader,
    mailLead(ordered),
    ordered.map(mailBanner).join(""),
    ordered.map(mailDetailTable).join(""),
    history
  );

  const text = [mailLead(ordered), ""].concat(ordered.map(a => {
    const lines = [headlineFor(a).toUpperCase(), plainReason(a)];
    lines.push(a.status === STATUS.OPERATIONAL ? t("alert.recoveredAt", { t: a.lastStateChange }) : `${sinceLabel(a)} ${a.lastStateChange}`);
    lines.push(`${t("mail.r.address")}: ${a.url || "-"}`);
    lines.push(`${t("mail.r.http")}: ${describeHttpCode(a.httpCode)} · ${msHuman(a.responseTime)}`);
    if (a.status !== STATUS.OPERATIONAL) {
      lines.push(`${t("mail.r.advice")}: ${getErrorInfo(a.errorType).advice}`);
      if (a.errorDetails) lines.push(`${t("mail.r.message")}: ${truncate(a.errorDetails, 300)}`);
    }
    return lines.join("\n");
  }).join("\n\n----\n\n")).join("\n") + mailTextFooter(history);

  return { subject: subject, html: html, text: text, images: images };
}

function sendMail(settings, message, attachments) {
  // Cota consumer e de ~100 de destinatari pe zi. Verificăm înainte, ca să nu ardem o execuție pe o excepție.
  const quota = MailApp.getRemainingDailyQuota();
  if (quota < settings.recipients.length) {
    logMessage(`Daily email quota exhausted (${quota} left).`, "WARN");
    return false;
  }
  const payload = {
    to: settings.recipients.join(","),
    subject: message.subject,
    body: message.text,
    htmlBody: message.html,
    name: CONFIG.EMAIL.SENDER_NAME
  };
  // Logo și pictograme ca imagini încorporate (cid:), nu atașamente vizibile.
  if (message.images && message.images.length > 0) payload.inlineImages = getMailInlineImages(message.images);
  if (attachments && attachments.length > 0) payload.attachments = attachments;

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      MailApp.sendEmail(payload);
      return true;
    } catch (err) {
      logMessage(`Email not sent (attempt ${attempt}/2): ${err.toString()}`, "WARN");
      if (attempt === 1 && attachments && attachments.length > 0) {
        // Cel mai des pică din cauza atașamentului (prea mare). Mai bine alertă fără fișier decât nicio alertă.
        delete payload.attachments;
        payload.body += `\n\n${t("mail.att.failed")}`;
      } else if (attempt === 1) {
        Utilities.sleep(1000);
      }
    }
  }
  return false;
}

function sendEmailAlerts(alerts, settings, freshStates = null) {
  const delivered = new Set();
  if (!settings.enabled || alerts.length === 0) return delivered;

  const history = prepareHistory(settings, PropertiesService.getScriptProperties().getProperties(), freshStates);

  const groups = CONFIG.ALERTING.BATCH_NOTIFICATIONS ? [alerts] : alerts.map(a => [a]);
  for (const group of groups) {
    const msg = buildAlertEmail(group, history);
    if (sendMail(settings, msg, history.blobs)) {
      group.forEach(a => delivered.add(a.targetName));
      logMessage(`Email sent to ${settings.recipients.length} recipient(s): ${msg.subject}`, "LOG");
    }
  }
  return delivered;
}

function mailTextFooter(history) {
  const parts = [""];
  if (history.sheet) parts.push(`${t("mail.sheet.open")}: ${history.sheet.url}`);
  if (history.note) parts.push(history.note);
  parts.push("Website Monitor");
  return parts.join("\n");
}

function buildTestEmail(history) {
  const now = formatTimestamp();
  // O bandă de 30 de zile inventată, ca testul să arate exact cum va arăta o alertă reală.
  const fakeDaily = {};
  for (let i = 0; i < 30; i++) {
    const k = dayKey(Date.now() - i * 86400000);
    fakeDaily[k] = i === 3 ? [180, 206] : (i === 11 ? [203, 206] : [206, 206]);
  }
  const u7 = { pct: 98.12, ok: 1416, total: 1443 };
  const samples = [
    { targetName: "example-down", status: STATUS.UNAVAILABLE, errorType: ERROR_TYPE.TIMEOUT, httpCode: 0, responseTime: 30000, lastStateChange: now, outageStartedAtMs: Date.now() - 14 * 60000, url: "https://example.com/", consecutiveFailures: 2, daily: fakeDaily, uptime7d: u7 },
    { targetName: "example-ssl", status: STATUS.UNAVAILABLE, errorType: ERROR_TYPE.CERT_INVALID, httpCode: 0, responseTime: 410, lastStateChange: now, outageStartedAtMs: Date.now() - 3 * 60000, url: "https://example.com/", consecutiveFailures: 2 },
    { targetName: "example-content", status: STATUS.UNAVAILABLE, errorType: ERROR_TYPE.CONTENT_MISMATCH, httpCode: 200, responseTime: 620, lastStateChange: now, outageStartedAtMs: Date.now() - 7 * 60000, url: "https://example.com/", consecutiveFailures: 2 },
    { targetName: "example-recovered", status: STATUS.OPERATIONAL, httpCode: 200, responseTime: 280, lastStateChange: now, downtimeMs: 750000, downtimeFormatted: "12m 30s", url: "https://example.com/", daily: fakeDaily, uptime7d: u7 }
  ];
  const pal = MAIL_PALETTE.info;
  const top = [
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:0 0 18px 0;background:${pal.soft};border:1px solid ${pal.solid};border-radius:14px;">`,
    `<tr><td style="padding:16px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>`,
    `<td width="48" valign="top" style="padding-right:12px;">${mailImg("info", 44, "Info")}</td>`,
    `<td style="font-family:${MAIL_FONT};">`,
    `<div style="font-size:20px;font-weight:700;color:#111827;">${escapeHtml(t("mail.test.title"))}</div>`,
    `<div style="font-size:14px;line-height:1.5;color:${pal.ink};margin-top:4px;">${escapeHtml(t("mail.test.body"))}</div>`,
    `</td></tr></table></td></tr></table>`
  ].join("") + samples.map(mailBanner).join("");
  return {
    subject: `🔵 ${t("mail.test.subject")}`,
    html: wrapMailDocument(t("mail.test.pre"), t("mail.test.lead"), top, samples.map(mailDetailTable).join(""), history),
    text: `${t("mail.test.title")}\n${mailTextFooter(history)}`,
    images: ["logo", "info", "down", "ssl", "content", "up"].concat(history.card ? ["sheet"] : [])
  };
}
