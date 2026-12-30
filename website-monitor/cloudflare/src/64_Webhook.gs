// -----------------------------------------------------------------------------
// Canal Webhook: IFTTT, Make, Zapier, n8n, Home Assistant, Discord, Slack, Google Chat, ntfy
// -----------------------------------------------------------------------------
// Un singur canal, mai multe „dialecte”. Fiecare preset știe două lucruri: cum arată corpul cererii
// și dacă trimite tot lotul deodată sau câte o cerere pe site (IFTTT și ntfy vor câte o notificare
// pe eveniment, altfel pe telefon apare un singur mesaj cu 5 site-uri amestecate).
//
// Adăugi un serviciu nou: încă o intrare în WEBHOOK_PRESETS. Restul (validare, retry, semnătură,
// panou, traduceri) vine gratis.
//
// Google Home / Nest nu are API public prin care un script din cloud să-l facă să vorbească.
// Drumul care merge: preset-ul JSON → webhook Home Assistant → tts.speak pe difuzorul Nest.

const WEBHOOK_PRESET_IDS = Object.freeze(["generic", "ifttt", "discord", "slack", "gchat", "ntfy"]);

// Culorile Discord sunt întregi, nu #hex. Aceleași nuanțe ca în e-mail.
const WEBHOOK_DISCORD_COLOR = Object.freeze({ down: 14427686, ssl: 16436245, content: 12730636, up: 1409085, info: 2450411 });
const WEBHOOK_NTFY_TAGS = Object.freeze({ down: "rotating_light", ssl: "lock", content: "warning", up: "white_check_mark", info: "information_source" });
const WEBHOOK_NTFY_PRIORITY = Object.freeze({ down: 5, content: 4, ssl: 4, up: 3, info: 3 });

/** Datele unei alerte, neutre, gata de pus în orice format. */
function webhookAlertView(alert) {
  const cat = alertCategory(alert);
  return {
    site: alert.targetName,
    url: alert.url || "",
    status: alert.status,
    category: cat,
    headline: headlineFor(alert),
    reason: plainReason(alert),
    when: alert.status === STATUS.OPERATIONAL ? t("alert.recoveredAt", { t: shortTime(alert.lastStateChange) }) : sinceSentence(alert),
    advice: alert.status === STATUS.OPERATIONAL ? "" : getErrorInfo(alert.errorType).advice,
    errorType: alert.status === STATUS.OPERATIONAL ? null : (alert.errorType || ERROR_TYPE.UNKNOWN),
    httpCode: alert.httpCode || 0,
    // Timpul unui fetchAll e al întregului lot, nu al site-ului. Mai bine nimic decât o cifră falsă.
    responseTimeMs: alert.isBatchDuration ? 0 : (alert.responseTime || 0),
    downtimeMs: alert.downtimeMs || 0,
    changedAt: alert.lastStateChange || formatTimestamp()
  };
}

function webhookPlainText(v) {
  return [v.headline, v.reason, v.when, v.advice, v.url].filter(Boolean).join("\n");
}

function getWebhookPresets() {
  return {
    // Make, Zapier, n8n, Home Assistant, Node-RED: toate primesc JSON curat și îl desfac cum vor.
    generic: {
      perAlert: false,
      build: views => ({
        event: "website_monitor.alert",
        lang: getLanguage(),
        sentAt: new Date(Date.now()).toISOString(),
        summary: views.map(v => v.headline).join(" · "),
        // Câmp gata de citit cu voce (Home Assistant tts.speak) fără să mai compui tu fraza.
        speech: views.map(v => `${v.headline}. ${v.reason}`).join(" "),
        alerts: views
      })
    },
    // IFTTT Webhooks acceptă exact value1..value3. URL-ul conține deja evenimentul și cheia.
    ifttt: {
      perAlert: true,
      build: views => ({ value1: views[0].headline, value2: `${views[0].reason} ${views[0].when}`, value3: views[0].url })
    },
    discord: {
      perAlert: false,
      build: views => ({
        username: "Website Monitor",
        embeds: views.slice(0, 10).map(v => ({
          title: v.headline,
          description: [v.reason, `**${v.when}**`, v.advice ? `_${v.advice}_` : ""].filter(Boolean).join("\n").slice(0, 4000),
          url: v.url || undefined,
          color: WEBHOOK_DISCORD_COLOR[v.category]
        }))
      })
    },
    // Slack „incoming webhook”; merge și pe Mattermost / Rocket.Chat, care acceptă același format.
    slack: {
      perAlert: false,
      build: views => ({ text: views.map(v => `*${v.headline}*\n${v.reason}\n${v.when}${v.url ? `\n${v.url}` : ""}`).join("\n\n") })
    },
    gchat: {
      perAlert: false,
      build: views => ({ text: views.map(v => `*${v.headline}*\n${v.reason}\n${v.when}${v.url ? `\n${v.url}` : ""}`).join("\n\n") })
    },
    // ntfy: notificare push pe telefon, gratis, fără cont. Publicăm JSON la rădăcina serverului,
    // nu în URL-ul topicului: așa titlul cu diacritice nu trece prin antete HTTP.
    ntfy: {
      perAlert: true,
      build: (views, hook) => ({
        topic: hook.ntfyTopic,
        title: views[0].headline,
        message: [views[0].reason, views[0].when, views[0].advice].filter(Boolean).join("\n"),
        tags: [WEBHOOK_NTFY_TAGS[views[0].category]],
        priority: WEBHOOK_NTFY_PRIORITY[views[0].category],
        click: views[0].url || undefined
      }),
      endpoint: hook => hook.ntfyBase
    }
  };
}

/** https://ntfy.sh/alerte-mele -> { base: "https://ntfy.sh/", topic: "alerte-mele" } */
function parseNtfyUrl(url) {
  const m = String(url).match(/^(https:\/\/[^/?#]+(?:\/[^?#]*)?\/)([A-Za-z0-9_-]{1,64})\/?$/);
  return m ? { base: m[1], topic: m[2] } : null;
}

function validateWebhookEntry(entry) {
  const preset = WEBHOOK_PRESET_IDS.includes(entry.preset) ? entry.preset : null;
  const url = String(entry.url || "").trim();
  if (!preset || !/^https:\/\//i.test(url) || url.length > 2048 || !isValidHttpUrl(url)) {
    throw new Error(t("err.hookUrl"));
  }
  if (preset === "ntfy" && !parseNtfyUrl(url)) {
    throw new Error(t("err.hookNtfy"));
  }
  return { preset: preset, url: url };
}

function getWebhookSettings(allProps = null) {
  const props = allProps || PropertiesService.getScriptProperties().getProperties();
  let hooks = [];
  try {
    const raw = JSON.parse(props[STORAGE.HOOKS_JSON] || "[]");
    hooks = Array.isArray(raw) ? raw.map(h => {
      try {
        return validateWebhookEntry(h);
      } catch (_) {
        return null;
      }
    }).filter(Boolean) : [];
  } catch (_) {
    hooks = [];
  }
  hooks = hooks.map(h => {
    if (h.preset !== "ntfy") return h;
    const p = parseNtfyUrl(h.url);
    return Object.assign({}, h, { ntfyBase: p.base, ntfyTopic: p.topic });
  });
  return {
    enabled: props[STORAGE.HOOKS_ENABLED] === "true" && hooks.length > 0,
    wanted: props[STORAGE.HOOKS_ENABLED] === "true",
    hooks: hooks,
    secret: String(props[STORAGE.HOOKS_SECRET] || "")
  };
}

/**
 * URL-urile de webhook SUNT parole (cheia IFTTT, tokenul Discord stau în ele), deci browserul
 * primește doar o mască. La salvare, un rând cu url gol și keep = index păstrează adresa veche.
 */
function setWebhookSettings(enabled, entries, secret) {
  const current = getWebhookSettings();
  if (entries.length > CONFIG.WEBHOOK.MAX_HOOKS) {
    throw new Error(t("err.hookMax", { n: CONFIG.WEBHOOK.MAX_HOOKS }));
  }
  const hooks = entries.map(e => {
    const url = String((e && e.url) || "").trim();
    const keep = Number(e && e.keep);
    if (!url && Number.isInteger(keep) && current.hooks[keep]) {
      return validateWebhookEntry({ preset: e.preset, url: current.hooks[keep].url });
    }
    return validateWebhookEntry({ preset: e && e.preset, url: url });
  });
  if (enabled && hooks.length === 0) throw new Error(t("err.hookNone"));

  const hooksJson = JSON.stringify(hooks.map(h => ({ preset: h.preset, url: h.url })));
  // Cota Properties: 9 KB pe valoare. Zece adrese obișnuite încap lejer; zece de 2000 de caractere, nu.
  if (utf8Bytes(hooksJson) > PROPERTY_MAX_BYTES) throw new Error(t("err.hookTooBig"));
  const payload = {
    [STORAGE.HOOKS_ENABLED]: enabled ? "true" : "false",
    [STORAGE.HOOKS_JSON]: hooksJson
  };
  // secret === null -> nu atingem; "" -> ștergem; altfel -> salvăm.
  if (secret !== null && secret !== undefined) {
    const clean = String(secret).trim();
    if (clean.length > 0 && clean.length < 16) throw new Error(t("err.hookSecret"));
    payload[STORAGE.HOOKS_SECRET] = clean;
  }
  PropertiesService.getScriptProperties().setProperties(payload, false);
  logMessage(`Webhooks saved (enabled=${Boolean(enabled)}, ${hooks.length} hook(s)).`, "LOG");
}

function maskWebhookUrl(url) {
  const m = String(url).match(/^https:\/\/([^/]+)(.*)$/);
  if (!m) return "••••";
  const tail = m[2].length > 4 ? m[2].slice(-4) : "";
  return `${m[1]}/••••${tail}`;
}

function describeWebhooksForUi(allProps) {
  const s = getWebhookSettings(allProps);
  return {
    enabled: s.enabled,
    wanted: s.wanted,
    hasSecret: s.secret.length > 0,
    max: CONFIG.WEBHOOK.MAX_HOOKS,
    presets: WEBHOOK_PRESET_IDS.slice(),
    hooks: s.hooks.map((h, i) => ({ index: i, preset: h.preset, masked: maskWebhookUrl(h.url) }))
  };
}

function hmacHex(body, secret) {
  // UTF-8 explicit: documentația Google nu spune ce set folosește varianta cu două argumente, iar
  // alertele au diacritice. Cine verifică semnătura în Node/PHP/Python lucrează în UTF-8.
  return Utilities.computeHmacSha256Signature(String(body), String(secret), Utilities.Charset.UTF_8)
    .map(b => (b < 0 ? b + 256 : b).toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Orice cerere spre un webhook trece pe aici: retry scurt, semnătură, erori fără secrete.
 * signTarget = ce semnăm: corpul pentru POST/PUT, URL-ul final pentru GET (n-are corp).
 * Întoarce { ok, code, error }.
 */
function fetchHookWithRetry(url, req, secret) {
  const method = String(req.method || "post").toLowerCase();
  const headers = Object.assign({ "User-Agent": "Website-Monitor" }, req.headers || {});
  // Semnătura HMAC: cine primește poate verifica că cererea vine chiar de la tine, nu de la cineva
  // care a ghicit URL-ul (Make și n8n o pot verifica într-un pas de filtrare).
  if (secret) {
    const signed = method === "get" ? url : req.body;
    // X-WM-Signature rămâne exact ca în v6.0–v6.2, ca verificările tale existente să meargă în continuare.
    headers["X-WM-Signature"] = `sha256=${hmacHex(signed, secret)}`;
    // Nou în v6.3: ora semnată. Refuză la tine cererile mai vechi de câteva minute și o cerere prinsă
    // pe drum nu mai poate fi retrimisă mâine. Semnătura v2 = HMAC(secret, "<timestamp>.<corp sau URL>").
    const ts = String(Math.floor(Date.now() / 1000));
    headers["X-WM-Timestamp"] = ts;
    headers["X-WM-Signature-V2"] = `sha256=${hmacHex(`${ts}.${signed}`, secret)}`;
  }

  const follow = req.followRedirects !== false;
  const params = { method: method, headers: headers, muteHttpExceptions: true, followRedirects: follow, timeoutSeconds: CONFIG.RESILIENCE.HOOK_TIMEOUT_S };
  if (method !== "get") {
    params.contentType = req.contentType || "application/json";
    params.payload = req.body;
  }

  let last = { ok: false, code: 0, error: "" };
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const code = UrlFetchApp.fetch(url, params).getResponseCode();
      if (code >= 200 && code < 300) return { ok: true, code: code, error: "" };
      if (!follow && code >= 300 && code < 400) {
        return { ok: false, code: code, error: `HTTP ${code} (redirect not followed: it would carry your header to another address)` };
      }
      last = { ok: false, code: code, error: `HTTP ${code}` };
      // 4xx nu se repară cu încă o încercare (URL greșit, cheie revocată), doar 429/5xx merită.
      if (code < 500 && code !== 429) break;
    } catch (err) {
      // UrlFetchApp pune adresa completă în mesajul de eroare. Adresa e o parolă: o mascăm.
      last = { ok: false, code: 0, error: redactSecrets(String(err).split(url).join(maskWebhookUrl(url))) };
    }
    if (attempt === 1) Utilities.sleep(800);
  }
  return last;
}

function postWebhook(url, payloadObj, secret) {
  return fetchHookWithRetry(url, { method: "post", body: JSON.stringify(payloadObj), contentType: "application/json" }, secret);
}

function deliverToHook(hook, views, secret) {
  // Discord are reguli proprii (10 embed-uri, 6000 de caractere, wait=true, retry_after). Le știe
  // canalul Discord; preset-ul doar îl împrumută, ca să nu existe două implementări care diverg.
  if (hook.preset === "discord") {
    // thread_id lipit în adresă se păstrează: altfel alerta ar cădea în canalul-părinte (sau 400 la forum).
    const res = deliverDiscord({ url: normalizeDiscordUrl(hook.url), threadId: discordThreadFromUrl(hook.url), mention: "none", mentionId: "", silentRecovery: true }, views);
    return { ok: res.delivered.length === views.length, delivered: res.delivered, error: res.error };
  }
  const preset = getWebhookPresets()[hook.preset];
  const endpoint = preset.endpoint ? preset.endpoint(hook) : hook.url;
  const batches = preset.perAlert ? views.map(v => [v]) : [views];
  // Livrarea se numără pe site, nu pe webhook: dacă ntfy a primit 2 din 3, cele 2 nu se mai retrimit.
  const delivered = [];
  for (const batch of batches) {
    if (!hasSendBudget()) return { ok: false, delivered: delivered, error: "time budget spent" };
    const res = postWebhook(endpoint, preset.build(batch, hook), secret);
    if (!res.ok) {
      logMessage(`Webhook ${hook.preset} (${maskWebhookUrl(hook.url)}) refused: ${res.error}`, "WARN");
      return { ok: false, delivered: delivered, error: res.error };
    }
    batch.forEach(v => delivered.push(v.site));
  }
  return { ok: true, delivered: delivered, error: "" };
}

/**
 * skipKeys = identitățile Discord ({id/token#fir}) trimise deja de cardul Discord. Același webhook
 * pus și pe card și ca preset ar însemna mesaj dublu; discordapp.com = discord.com, /api/v10/ = /api/.
 * Livrat = reuniunea pe site a tuturor webhook-urilor: un ntfy căzut nu dublează alerta pe Slack,
 * iar ce a ajuns parțial nu se mai retrimite tura următoare.
 */
function sendWebhookAlerts(alerts, settings, skipKeys) {
  const delivered = new Set();
  if (!settings.enabled || alerts.length === 0) return delivered;
  const views = sortBySeverity(alerts).map(webhookAlertView);
  const skip = new Set(skipKeys || []);
  for (const hook of settings.hooks) {
    if (hook.preset === "discord" && skip.has(discordWebhookKey(hook.url, discordThreadFromUrl(hook.url)))) continue;
    if (hook.preset === "gchat" && skip.has(googleChatWebhookKey(hook.url))) continue;
    if (!hasSendBudget()) {
      logMessage("Time budget spent; remaining webhooks move to the next run.", "WARN");
      break;
    }
    deliverToHook(hook, views, settings.secret).delivered.forEach(name => delivered.add(name));
  }
  return delivered;
}

/** Alerta de probă: aceeași formă ca una reală, ca template-urile să fie testate pe date adevărate. */
function webhookTestView() {
  return {
    site: "test",
    url: "https://example.com/",
    status: "TEST",
    category: "info",
    headline: t("hook.test.title"),
    reason: t("hook.test.body"),
    when: t("common.serverTime", { t: formatTimestamp() }),
    advice: "",
    errorType: null,
    httpCode: 200,
    responseTimeMs: 0,
    downtimeMs: 0,
    changedAt: formatTimestamp()
  };
}

function sendWebhookTest(settings) {
  const view = webhookTestView();
  let ok = 0;
  let lastError = "";
  for (const hook of settings.hooks) {
    const res = deliverToHook(hook, [view], settings.secret);
    if (res.ok) ok++;
    else lastError = `${hook.preset}: ${res.error}`;
  }
  return { ok: ok, lastError: lastError };
}
