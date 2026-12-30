// -----------------------------------------------------------------------------
// Canal Discord: webhook de canal, mesaje cu embed-uri colorate, mențiuni controlate
// -----------------------------------------------------------------------------
// Totul aici e scris după documentația oficială Discord (developers/resources/webhook.mdx,
// message.mdx, topics/rate-limits.mdx), nu din memorie. Regulile care contează:
//
//   • POST /api/webhooks/{id}/{token}?wait=true
//       Fără wait=true, Discord răspunde 204 și „un mesaj care nu a fost salvat nu întoarce
//       eroare”. Adică am fi marcat alerta drept livrată când ea nu a ajuns nicăieri. Cu wait=true
//       primim 200 + mesajul creat, sau o eroare adevărată.
//   • maximum 10 embed-uri pe mesaj și 6000 de caractere în total (title + description +
//       field.name + field.value + footer.text + author.name, pe toate embed-urile). Peste = 400.
//       Preset-ul vechi din v6.0 tăia la 10 embed-uri și marca restul livrate: alerte pierdute.
//       Aici împărțim în mai multe mesaje, după ambele limite.
//   • în webhook-uri, Discord parsează implicit doar mențiunile de utilizator. Trimitem mereu
//       allowed_mentions explicit, ca un nume de site de tipul „@everyone” să nu poată pinga nimic.
//   • mențiunile din embed nu notifică pe nimeni: ping-ul merge doar în `content`.
//   • flags = 1 << 12 (SUPPRESS_NOTIFICATIONS): revenirile pot sosi fără sunet. Cine e treaz
//       vede verdele; cine doarme nu e trezit ca să afle că totul e bine.
//   • 429: Discord spune cât să aștepți (`retry_after`, secunde, în corp; `Retry-After` în antet).
//       Ascultăm. Dacă e mai mult decât merită să ținem tura pe loc, renunțăm curat și alerta
//       rămâne în așteptare pentru tura următoare.

const DISCORD_URL_RE = /^https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api(?:\/v\d{1,2})?\/webhooks\/(\d{17,20})\/([A-Za-z0-9_-]{30,100})$/;
const DISCORD_SNOWFLAKE_RE = /^\d{17,20}$/;
const DISCORD_MENTIONS = Object.freeze(["none", "here", "everyone", "role", "user"]);
const DISCORD_MAX_EMBEDS = 10;
const DISCORD_MAX_TOTAL = 6000;
const DISCORD_FLAG_SILENT = 1 << 12;
// Peste atât nu ținem tura pe loc: bugetul unei rulări e de 6 minute și mai sunt și alte canale.
const DISCORD_MAX_RETRY_WAIT_MS = 5000;
// Culorile sunt întregi, nu #hex. Aceleași nuanțe ca în e-mail și ca preset-ul din v6.0.
const DISCORD_COLOR = Object.freeze({ down: 14427686, ssl: 16436245, content: 12730636, up: 1409085, info: 2450411 });

function normalizeDiscordUrl(raw) {
  // Linkul copiat din Discord vine uneori cu ?wait sau ?thread_id lipite; le punem noi, corect.
  return String(raw || "").trim().replace(/[?#].*$/, "").replace(/\/+$/, "");
}

/** thread_id lipit în adresă (așa îl pun mulți în lista de webhook-uri din v6.0). Doar snowflake valid. */
function discordThreadFromUrl(raw) {
  const m = /[?&]thread_id=(\d{17,20})(?:&|#|$)/.exec(String(raw || ""));
  return m ? m[1] : "";
}

/**
 * Identitatea unui webhook Discord = {id, token, fir}. discordapp.com și discord.com, /api/ și
 * /api/v10/ sunt același webhook; comparăm identitatea, nu textul adresei.
 */
function discordWebhookKey(url, threadId) {
  const m = DISCORD_URL_RE.exec(normalizeDiscordUrl(url));
  return m ? `${m[1]}/${m[2]}#${threadId || ""}` : "";
}

function isValidDiscordUrl(url) {
  return DISCORD_URL_RE.test(url) && isValidHttpUrl(url);
}

function getDiscordSettings(allProps = null) {
  const props = allProps || PropertiesService.getScriptProperties().getProperties();
  const empty = { enabled: false, wanted: false, url: "", threadId: "", mention: "none", mentionId: "", silentRecovery: true };
  let raw;
  try {
    raw = JSON.parse(props[STORAGE.DISCORD_JSON] || "null");
  } catch (_) {
    raw = null;
  }
  if (!raw || typeof raw !== "object") return empty;
  const url = normalizeDiscordUrl(raw.url);
  const mention = DISCORD_MENTIONS.includes(raw.mention) ? raw.mention : "none";
  const mentionId = DISCORD_SNOWFLAKE_RE.test(String(raw.mentionId || "")) ? String(raw.mentionId) : "";
  const threadId = DISCORD_SNOWFLAKE_RE.test(String(raw.threadId || "")) ? String(raw.threadId) : "";
  const urlOk = isValidDiscordUrl(url);
  return {
    // O configurație editată de mână greșit nu trimite nimic: adresă invalidă = canal oprit.
    enabled: Boolean(raw.enabled) && urlOk,
    wanted: Boolean(raw.enabled),
    url: urlOk ? url : "",
    threadId: threadId,
    // Rol sau utilizator fără ID valid = nicio mențiune, nu o mențiune ghicită.
    mention: (mention === "role" || mention === "user") && !mentionId ? "none" : mention,
    mentionId: mentionId,
    silentRecovery: raw.silentRecovery !== false
  };
}

/**
 * input = { enabled, url, threadId, mention, mentionId, silentRecovery }
 * url gol = păstrează adresa salvată (browserul n-o vede niciodată, tokenul din ea e o parolă).
 */
function setDiscordSettings(input) {
  const cur = getDiscordSettings();
  const rawUrl = String((input && input.url) || "").trim();
  // „-” șterge adresa salvată de tot (ca la antetul webhook-ului custom): tokenul nu rămâne pe veci.
  const clear = rawUrl === "-";
  const inUrl = clear ? "" : normalizeDiscordUrl(rawUrl);
  const url = clear ? "" : (inUrl || cur.url);
  if (inUrl && !isValidDiscordUrl(inUrl)) throw new Error(t("err.dcUrl"));
  const enabled = Boolean(input && input.enabled);
  if (enabled && !url) throw new Error(t("err.dcNone"));

  let mention = DISCORD_MENTIONS.includes(input && input.mention) ? input.mention : "none";
  const mentionId = String((input && input.mentionId) || "").trim();
  if ((mention === "role" || mention === "user") && !DISCORD_SNOWFLAKE_RE.test(mentionId)) {
    // Oprirea canalului nu are voie să fie blocată de un câmp de ID gol: oprit, nu pingăm pe nimeni oricum.
    if (enabled) throw new Error(t("err.dcMentionId"));
    mention = "none";
  }
  const threadId = String((input && input.threadId) || "").trim() || discordThreadFromUrl(rawUrl);
  if (threadId && !DISCORD_SNOWFLAKE_RE.test(threadId)) throw new Error(t("err.dcThread"));

  const clean = {
    enabled: enabled,
    url: url,
    threadId: threadId,
    mention: mention,
    mentionId: (mention === "role" || mention === "user") ? mentionId : "",
    silentRecovery: !(input && input.silentRecovery === false)
  };
  PropertiesService.getScriptProperties().setProperty(STORAGE.DISCORD_JSON, JSON.stringify(clean));
  logMessage(`Discord saved (enabled=${clean.enabled}, mention=${clean.mention}, thread=${Boolean(clean.threadId)}).`, "LOG");
}

function describeDiscordForUi(allProps) {
  const s = getDiscordSettings(allProps);
  return {
    enabled: s.enabled,
    wanted: s.wanted,
    hasUrl: Boolean(s.url),
    masked: s.url ? maskWebhookUrl(s.url) : "",
    threadId: s.threadId,
    mention: s.mention,
    mentionId: s.mentionId,
    silentRecovery: s.silentRecovery,
    mentions: DISCORD_MENTIONS.slice()
  };
}

// ---------- Mesajul ----------

function clipText(s, max) {
  const str = String(s || "").trim();
  return str.length <= max ? str : `${str.slice(0, Math.max(0, max - 1))}…`;
}

/** Caracterele care contează la limita de 6000, numărate exact cum le numără Discord. */
function discordEmbedChars(e) {
  let n = (e.title || "").length + (e.description || "").length + ((e.footer && e.footer.text) || "").length + ((e.author && e.author.name) || "").length;
  (e.fields || []).forEach(f => { n += f.name.length + f.value.length; });
  return n;
}

function discordEmbed(v) {
  const isProblem = v.category !== "up" && v.category !== "info";
  const fields = [{ name: t("dc.f.status"), value: t(`mail.label.${v.category}`), inline: true }];
  if (v.httpCode) fields.push({ name: t("dc.f.http"), value: String(v.httpCode), inline: true });
  if (v.responseTimeMs) fields.push({ name: t("dc.f.ms"), value: `${v.responseTimeMs} ms`, inline: true });
  if (!isProblem && v.downtimeMs) fields.push({ name: t("dc.f.down"), value: formatDurationMs(v.downtimeMs), inline: true });
  if (isProblem && v.advice) fields.push({ name: t("dc.f.advice"), value: clipText(v.advice, 1024), inline: false });

  const embed = {
    title: clipText(v.headline, 256),
    // Descriere scurtă la propriu: 1500, nu 4096. Zece alerte tot trebuie să încapă în 6000.
    description: clipText([v.reason, `**${v.when}**`].filter(Boolean).join("\n"), 1500),
    color: DISCORD_COLOR[v.category] || DISCORD_COLOR.info,
    fields: fields,
    footer: { text: "Website Monitor" },
    timestamp: new Date().toISOString()
  };
  // Discord acceptă doar http(s) aici; un URL ciudat ar face 400 tot mesajul.
  if (/^https?:\/\//i.test(v.url || "")) embed.url = v.url;
  return embed;
}

/** Împarte embed-urile în mesaje care respectă AMBELE limite: 10 bucăți și 6000 de caractere. */
function chunkDiscordEmbeds(items) {
  const chunks = [];
  let cur = [];
  let chars = 0;
  for (const it of items) {
    const n = discordEmbedChars(it.embed);
    if (cur.length && (cur.length >= DISCORD_MAX_EMBEDS || chars + n > DISCORD_MAX_TOTAL)) {
      chunks.push(cur);
      cur = [];
      chars = 0;
    }
    cur.push(it);
    chars += n;
  }
  if (cur.length) chunks.push(cur);
  return chunks;
}

/**
 * Ping-ul stă în `content`, iar allowed_mentions spune EXACT pe cine are voie să atingă.
 * Fără mențiune configurată, `parse: []` blochează tot, inclusiv un „@everyone” ascuns într-un nume de site.
 */
function discordMentionParts(settings, wantPing) {
  if (!wantPing || settings.mention === "none") return { content: "", allowed: { parse: [] } };
  if (settings.mention === "everyone") return { content: "@everyone", allowed: { parse: ["everyone"] } };
  if (settings.mention === "here") return { content: "@here", allowed: { parse: ["everyone"] } };
  if (settings.mention === "role") return { content: `<@&${settings.mentionId}>`, allowed: { parse: [], roles: [settings.mentionId] } };
  return { content: `<@${settings.mentionId}>`, allowed: { parse: [], users: [settings.mentionId] } };
}

function buildDiscordMessages(views, settings) {
  const items = views.map(v => ({ view: v, embed: discordEmbed(v) }));
  return chunkDiscordEmbeds(items).map(chunk => {
    const anyProblem = chunk.some(it => it.view.category !== "up" && it.view.category !== "info");
    const mention = discordMentionParts(settings, anyProblem);
    const body = {
      username: "Website Monitor",
      content: mention.content,
      embeds: chunk.map(it => it.embed),
      allowed_mentions: mention.allowed
    };
    // Un mesaj doar cu reveniri (sau doar test) sosește fără notificare, dacă așa vrei.
    if (!anyProblem && settings.silentRecovery) body.flags = DISCORD_FLAG_SILENT;
    if (!body.content) delete body.content;
    return { sites: chunk.map(it => it.view.site), body: body };
  });
}

function discordEndpoint(settings) {
  return `${settings.url}?wait=true${settings.threadId ? `&thread_id=${settings.threadId}` : ""}`;
}

/** Cât cere Discord să așteptăm, în ms: corpul (`retry_after`, secunde, cu zecimale) bate antetul. */
function discordRetryAfterMs(response) {
  try {
    const body = JSON.parse(response.getContentText() || "{}");
    if (typeof body.retry_after === "number") return Math.ceil(body.retry_after * 1000);
  } catch (_) { /* corp gol sau HTML de la un proxy: trecem la antet */ }
  const headers = response.getHeaders ? response.getHeaders() : {};
  const h = Number(headers["Retry-After"] || headers["retry-after"]);
  return Number.isFinite(h) ? Math.ceil(h * 1000) : 1000;
}

function postDiscord(settings, body) {
  const url = discordEndpoint(settings);
  const params = {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify(body),
    headers: { "User-Agent": "Website-Monitor" },
    muteHttpExceptions: true,
    timeoutSeconds: CONFIG.RESILIENCE.HOOK_TIMEOUT_S
  };
  for (let attempt = 1; attempt <= 2; attempt++) {
    let response;
    try {
      response = UrlFetchApp.fetch(url, params);
    } catch (err) {
      // Excepția UrlFetch conține adresa, deci și tokenul. Iese doar masca.
      return { ok: false, code: 0, error: redactSecrets(String(err).split(settings.url).join(maskWebhookUrl(settings.url))) };
    }
    const code = response.getResponseCode();
    if (code >= 200 && code < 300) return { ok: true, code: code, error: "" };
    if (code === 429 && attempt === 1) {
      const wait = discordRetryAfterMs(response);
      if (wait <= DISCORD_MAX_RETRY_WAIT_MS) {
        Utilities.sleep(wait);
        continue;
      }
      return { ok: false, code: code, error: `HTTP 429 (retry in ${Math.ceil(wait / 1000)}s)` };
    }
    if (code >= 500 && attempt === 1) {
      Utilities.sleep(800);
      continue;
    }
    // 4xx nu se repară cu încă o încercare: 401/404 = webhook șters sau token schimbat.
    return { ok: false, code: code, error: code === 404 || code === 401 ? `HTTP ${code} (webhook deleted?)` : `HTTP ${code}` };
  }
  return { ok: false, code: 0, error: "retry exhausted" };
}

/** Folosită și de preset-ul „discord” din 64_Webhook: un singur constructor, o singură corectitudine. */
function deliverDiscord(settings, views) {
  const delivered = [];
  let lastError = "";
  for (const msg of buildDiscordMessages(views, settings)) {
    if (!hasSendBudget()) {
      lastError = "time budget spent";
      break;
    }
    const res = postDiscord(settings, msg.body);
    if (!res.ok) {
      lastError = res.error;
      logMessage(`Discord (${maskWebhookUrl(settings.url)}) refused: ${res.error}`, "WARN");
      // Dacă un mesaj e refuzat, nici următoarele n-au șanse (token, rate limit). Tura viitoare reîncearcă.
      break;
    }
    msg.sites.forEach(s => delivered.push(s));
  }
  return { delivered: delivered, error: lastError };
}

function sendDiscordAlerts(alerts, settings) {
  const delivered = new Set();
  if (!settings.enabled || alerts.length === 0) return delivered;
  const views = sortBySeverity(alerts).map(webhookAlertView);
  deliverDiscord(settings, views).delivered.forEach(s => delivered.add(s));
  return delivered;
}

function sendDiscordTest(settings) {
  const res = deliverDiscord(Object.assign({}, settings, { enabled: true }), [webhookTestView()]);
  return { ok: res.delivered.length > 0, error: res.error };
}
