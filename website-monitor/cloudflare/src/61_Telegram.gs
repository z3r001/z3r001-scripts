// -----------------------------------------------------------------------------
// Credențiale Telegram (izolate în ScriptProperties)
// -----------------------------------------------------------------------------
function getTelegramCredentials(allProps = null) {
  const props = allProps || PropertiesService.getScriptProperties().getProperties();
  const propToken = props[STORAGE.TG_TOKEN];
  const propChatId = props[STORAGE.TG_CHAT_ID];

  const token = (propToken && propToken.trim() !== "") ? propToken.trim() : CONFIG.TELEGRAM.BOT_TOKEN;
  const chatId = (propChatId && propChatId.trim() !== "") ? propChatId.trim() : CONFIG.TELEGRAM.CHAT_ID;

  const isTokenValid = Boolean(token) && !token.includes("YOUR_") && /^\d+:[A-Za-z0-9_-]{20,}$/.test(token);
  const isChatValid = Boolean(chatId) && !String(chatId).includes("YOUR_") && /^-?\d+$/.test(String(chatId));

  let maskedToken = "";
  if (isTokenValid) {
    maskedToken = `${token.slice(0, 6)}••••••••${token.slice(-4)}`;
  }

  return {
    token: token,
    chatId: String(chatId),
    maskedToken: maskedToken,
    isValid: isTokenValid && isChatValid
  };
}

function setTelegramCredentials(botToken, chatId) {
  if (!botToken || !chatId) {
    throw new Error(t("err.tgBoth"));
  }
  const cleanToken = String(botToken).trim();
  const cleanChat = String(chatId).trim();

  if (!/^\d+:[A-Za-z0-9_-]{20,}$/.test(cleanToken)) {
    throw new Error(t("err.tgToken"));
  }
  if (!/^-?\d+$/.test(cleanChat)) {
    throw new Error(t("err.tgChat"));
  }

  PropertiesService.getScriptProperties().setProperties({
    [STORAGE.TG_TOKEN]: cleanToken,
    [STORAGE.TG_CHAT_ID]: cleanChat
  });
  logMessage("Telegram credentials saved to ScriptProperties.", "LOG");
}

// -----------------------------------------------------------------------------
// Alerte Telegram
// -----------------------------------------------------------------------------
function formatTelegramAlertBlock(alert) {
  const cat = alertCategory(alert);
  const lines = [`${CATEGORY_EMOJI[cat]} <b>${escapeHtml(headlineFor(alert))}</b>`];
  lines.push(escapeHtml(plainReason(alert)));

  if (alert.status === STATUS.OPERATIONAL) {
    const from = alert.unreportedOutageStart || alert.outageStartedAt;
    if (from) {
      lines.push(tHtml("alert.between", {
        a: `<b>${escapeHtml(shortTime(from))}</b>`,
        b: `<b>${escapeHtml(shortTime(alert.lastStateChange))}</b>`
      }));
    }
    const batch = alert.isBatchDuration ? ` (${escapeHtml(t("alert.batch"))})` : "";
    lines.push(`<i>${tHtml("alert.nowResponse", { code: escapeHtml(describeHttpCode(alert.httpCode)), ms: escapeHtml(msHuman(alert.responseTime)) })}${batch}</i>`);
  } else {
    lines.push(`<b>${escapeHtml(sinceSentence(alert))}</b>`);
    const info = getErrorInfo(alert.errorType);
    lines.push(`<i>${tHtml("alert.whatToDo", { advice: escapeHtml(info.advice) })}</i>`);
    const tech = [escapeHtml(alert.errorType || ERROR_TYPE.UNKNOWN), alert.httpCode ? escapeHtml(t("alert.code", { code: alert.httpCode })) : escapeHtml(t("http.none"))];
    lines.push(`<code>${tech.join(" · ")}</code>`);
    // La HTTP_ERROR mesajul tehnic e doar codul repetat; îl arătăm doar când spune ceva nou.
    if (alert.errorDetails && alert.errorType !== ERROR_TYPE.HTTP_ERROR) {
      lines.push(`<code>${escapeHtml(truncate(alert.errorDetails, 180))}</code>`);
    }
  }
  if (alert.url) lines.push(escapeHtml(alert.url));
  return lines.join("\n");
}

/**
 * Mesajul pe bucăți, fiecare cu site-urile din ea. Telegram refuză peste 4096 de caractere, deci
 * la o cădere de hosting (20 de site-uri) alerta se împarte. Fiecare bucată știe ce site-uri duce:
 * v6.2 număra livrarea pe tot lotul, iar dacă a doua bucată pica, prima se retrimitea la fiecare tură.
 */
function formatTelegramParts(alerts) {
  if (!Array.isArray(alerts) || alerts.length === 0) return [];
  const down = alerts.filter(a => a.status !== STATUS.OPERATIONAL).length;
  const up = alerts.length - down;
  const summary = [];
  if (down > 0) summary.push(t("alert.nDown", { n: down }));
  if (up > 0) summary.push(t("alert.nUp", { n: up }));

  const header = alerts.length > 1 ? `<b>Website Monitor</b> · ${escapeHtml(summary.join(", "))}` : "";
  // Fără versiune și fără domeniul autorului: alerta e a omului care o primește, nu reclamă.
  const footer = "<i>Website Monitor</i>";
  const LIMIT = 3800;
  const parts = [];
  let current = { text: header, sites: [] };
  for (const alert of sortBySeverity(alerts)) {
    // Un bloc are maximum ~2 500 de caractere (adresa poate avea 2 048), deci încape mereu singur.
    // Nu-l tăiem niciodată: o tăietură în mijlocul unui <b> face Telegram să respingă tot mesajul.
    const block = formatTelegramAlertBlock(alert);
    const candidate = current.text ? `${current.text}\n\n${block}` : block;
    if (candidate.length > LIMIT && current.sites.length > 0) {
      parts.push(current);
      current = { text: block, sites: [alert.targetName] };
    } else {
      current = { text: candidate, sites: current.sites.concat([alert.targetName]) };
    }
  }
  if (current.sites.length > 0) parts.push(current);
  if (parts.length > 0) parts[parts.length - 1].text += `\n\n${footer}`;
  return parts;
}

/** Compatibilitate: doar textele. */
function formatTelegramMessages(alerts) {
  return formatTelegramParts(alerts).map(p => p.text);
}

function sendTelegramAlerts(alerts, creds) {
  const delivered = new Set();
  if (!creds.isValid || alerts.length === 0) return delivered;

  const groups = CONFIG.ALERTING.BATCH_NOTIFICATIONS ? [alerts] : alerts.map(a => [a]);
  for (const group of groups) {
    for (const part of formatTelegramParts(group)) {
      if (!hasSendBudget() || !sendTelegramHtml(part.text, group.length > 1 ? "LOT" : group[0].targetName, creds)) {
        // Bucățile deja trimise rămân livrate; restul pleacă tura viitoare, singure.
        break;
      }
      part.sites.forEach(name => delivered.add(name));
    }
  }
  return delivered;
}

function sendTelegramHtml(htmlMessage, context, creds) {
  const url = `${CONFIG.TELEGRAM.API_URL}${creds.token}/sendMessage`;
  const payload = {
    chat_id: creds.chatId,
    text: htmlMessage,
    parse_mode: "HTML",
    disable_web_page_preview: true
  };

  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    // Fiecare reîncercare poate dura 15 s plus așteptarea; după termen nu mai pornim nimic.
    if (attempt > 1 && !hasSendBudget()) {
      logMessage(`[${context}] Time budget spent; Telegram retry moves to the next run.`, "WARN");
      return false;
    }
    try {
      const response = UrlFetchApp.fetch(url, {
        method: "post",
        contentType: "application/json",
        payload: JSON.stringify(payload),
        muteHttpExceptions: true,
        timeoutSeconds: CONFIG.RESILIENCE.HOOK_TIMEOUT_S
      });
      const code = response.getResponseCode();
      const body = response.getContentText();

      if (code === 200) {
        logMessage(`[${context}] Telegram message sent.`, "LOG");
        return true;
      }

      let parsed = null;
      try {
        parsed = JSON.parse(body);
      } catch (_) {}

      if (code === 429 && parsed && parsed.parameters && parsed.parameters.retry_after) {
        const waitSec = Math.min(Number(parsed.parameters.retry_after) || 5, 15);
        logMessage(`[${context}] Telegram rate limit (429). Waiting ${waitSec}s...`, "WARN");
        if (attempt < maxAttempts) {
          Utilities.sleep(waitSec * 1000);
          continue;
        }
      }

      const desc = (parsed && parsed.description) ? parsed.description : `HTTP ${code}`;
      logMessage(`[${context}] Telegram a respins mesajul: ${desc}`, "ERROR");
      return false;
    } catch (err) {
      logMessage(`[${context}] Telegram network error (attempt ${attempt}): ${err.toString()}`, "WARN");
      if (attempt < maxAttempts) {
        Utilities.sleep(1000 * attempt);
      }
    }
  }
  return false;
}
