// -----------------------------------------------------------------------------
// Registrul canalelor de alertă
// -----------------------------------------------------------------------------
// Fiecare canal are același contract:
//   id                       — nume scurt, apare în loguri și în panou
//   isReady(allProps)        — are tot ce-i trebuie ca să trimită?
//   send(alerts, ctx)        — întoarce Set-ul cu numele site-urilor livrate
//
// Un canal nou (Pushover, Signal, SMS…) = un fișier 6x_Nume.gs + o linie în getAlertChannels().
// E funcție și nu const: la încărcare, fișierele celorlalte canale s-ar putea să nu existe încă.
//
// Calendarul nu e aici intenționat: el nu „livrează” o alertă, ci sincronizează un bloc cu starea
// site-ului (vezi 63_Calendar), deci rulează separat și nu influențează reîncercarea alertelor.

function getAlertChannels() {
  return [
    {
      id: "telegram",
      isReady: props => getTelegramCredentials(props).isValid,
      send: (alerts, ctx) => sendTelegramAlerts(alerts, getTelegramCredentials(ctx.allProps))
    },
    {
      id: "discord",
      isReady: props => getDiscordSettings(props).enabled,
      send: (alerts, ctx) => sendDiscordAlerts(alerts, getDiscordSettings(ctx.allProps))
    },
    {
      id: "gchat",
      isReady: props => getGoogleChatSettings(props).enabled,
      send: (alerts, ctx) => sendGoogleChatAlerts(alerts, getGoogleChatSettings(ctx.allProps))
    },
    {
      id: "email",
      isReady: props => getEmailSettings(props).enabled,
      send: (alerts, ctx) => sendEmailAlerts(alerts, getEmailSettings(ctx.allProps), ctx.freshStates)
    },
    {
      id: "webhook",
      isReady: props => getWebhookSettings(props).enabled,
      send: (alerts, ctx) => {
        // Aceeași adresă pusă și pe cardul ei, și în listă = un singur mesaj, nu două.
        const dc = getDiscordSettings(ctx.allProps);
        const gc = getGoogleChatSettings(ctx.allProps);
        const skip = [];
        if (dc.enabled) skip.push(discordWebhookKey(dc.url, dc.threadId));
        if (gc.enabled) skip.push(googleChatWebhookKey(gc.url));
        return sendWebhookAlerts(alerts, getWebhookSettings(ctx.allProps), skip);
      }
    },
    {
      // Semnează cu același secret ca webhook-urile cu preset: un singur secret de ținut minte.
      id: "customhook",
      isReady: props => getCustomWebhookList(props).some(h => h.enabled),
      send: (alerts, ctx) => sendCustomWebhookAlerts(alerts, getCustomWebhookList(ctx.allProps), getWebhookSettings(ctx.allProps).secret)
    }
  ];
}

function getReadyChannelIds(allProps) {
  return getAlertChannels().filter(ch => {
    try {
      return ch.isReady(allProps);
    } catch (_) {
      return false;
    }
  }).map(ch => ch.id);
}

// Ora până la care avem voie să PORNIM o cerere spre un canal (ms). 0 = fără limită (teste, apeluri din panou).
// Apps Script oprește rularea la 6 minute fără milă; dacă se întâmplă înainte de saveAllTargetStates,
// alertele deja livrate nu sunt marcate și pleacă din nou la fiecare tură. Mai bine amânăm restul.
let WM_SEND_DEADLINE_MS = 0;

function setSendDeadline(ms) {
  WM_SEND_DEADLINE_MS = ms || 0;
}

function hasSendBudget() {
  return !WM_SEND_DEADLINE_MS || Date.now() < WM_SEND_DEADLINE_MS;
}

/**
 * O alertă e „livrată” dacă a ajuns pe cel puțin un canal. Altfel rămâne alertPending
 * și se reîncearcă la tura următoare pe toate canalele pregătite.
 * Un canal care aruncă excepție nu le oprește pe celelalte: fiecare are try/catch propriu.
 */
function dispatchNotifications(alerts, allProps, freshStates = null) {
  const delivered = new Set();
  if (!Array.isArray(alerts) || alerts.length === 0) return delivered;

  const ctx = { allProps: allProps, freshStates: freshStates };
  const ready = getAlertChannels().filter(ch => {
    try {
      return ch.isReady(allProps);
    } catch (_) {
      return false;
    }
  });

  if (ready.length === 0) {
    logMessage("No alert channel is configured (email, Telegram, Discord, Google Chat, webhook or custom webhook).", "WARN");
    return delivered;
  }

  for (const channel of ready) {
    if (!hasSendBudget()) {
      logMessage(`Time budget spent; channel ${channel.id} and the rest move to the next run.`, "WARN");
      break;
    }
    try {
      channel.send(alerts, ctx).forEach(name => delivered.add(name));
    } catch (err) {
      logMessage(`Channel ${channel.id} failed: ${err.toString()}`, "WARN");
    }
  }
  return delivered;
}
