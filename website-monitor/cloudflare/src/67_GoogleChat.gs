// -----------------------------------------------------------------------------
// Canal Google Chat: webhook de spațiu, un fir de discuție pentru fiecare site
// -----------------------------------------------------------------------------
// Scris după documentația oficială Google (developers.google.com/workspace/chat/quickstart/webhooks):
//
//   • adresa: https://chat.googleapis.com/v1/spaces/SPACE_ID/messages?key=KEY&token=TOKEN.
//       Tokenul e o parolă: browserul nu-l vede niciodată, în log apare mascat.
//   • POST, Content-Type: application/json; charset=UTF-8, corpul { text, thread: { threadKey } }.
//   • messageReplyOption=REPLY_MESSAGE_FALLBACK_TO_NEW_THREAD: răspunde în firul cu acel threadKey,
//       iar dacă firul nu există încă îl pornește. Așa, căderea și revenirea unui site stau împreună.
//   • cota: 1 mesaj pe secundă pe spațiu, comună tuturor webhook-urilor din spațiu. Lăsăm 1,1 s
//       între mesaje și reîncercăm o dată la 429 / 5xx.
//   • doar conturile Google Workspace Business și Enterprise pot crea webhook-uri; pe un cont
//       personal butonul „Add webhooks” nu există. Panoul spune asta pe față.

const GCHAT_URL_RE = /^https:\/\/chat\.googleapis\.com\/v1\/spaces\/([A-Za-z0-9_-]{6,64})\/messages\?(?=[^#]*\bkey=[A-Za-z0-9_-]{10,100})(?=[^#]*\btoken=[A-Za-z0-9_%=-]{10,200})[^#\s]*$/;
const GCHAT_SPACING_MS = 1100;
const GCHAT_MAX_MESSAGES_PER_RUN = 20;
const GCHAT_ICON = Object.freeze({ down: "🔴", ssl: "🟡", content: "🟠", up: "✅", info: "🔵" });

/** Lipim doar key și token: un messageReplyOption sau threadKey copiat greșit în link nu ne strică firul. */
function normalizeGoogleChatUrl(raw) {
  const s = String(raw || "").trim();
  const m = /^(https:\/\/chat\.googleapis\.com\/v1\/spaces\/[A-Za-z0-9_-]+\/messages)\?([^#\s]*)/.exec(s);
  if (!m) return s.replace(/#.*$/, "");
  const keep = m[2].split("&").filter(p => /^(key|token)=/.test(p));
  return `${m[1]}?${keep.join("&")}`;
}

function isValidGoogleChatUrl(url) {
  return GCHAT_URL_RE.test(url) && isValidHttpUrl(url);
}

/** Același spațiu = același webhook, oricum ar fi ordonați parametrii. Folosit ca să nu trimitem de două ori. */
function googleChatWebhookKey(url) {
  const n = normalizeGoogleChatUrl(url);
  const m = /\/spaces\/([A-Za-z0-9_-]+)\/messages\?(.*)$/.exec(n);
  if (!m) return "";
  const token = (/(?:^|&)token=([^&]+)/.exec(m[2]) || [])[1] || "";
  return token ? `${m[1]}#${token}` : "";
}

function getGoogleChatSettings(allProps = null) {
  const props = allProps || PropertiesService.getScriptProperties().getProperties();
  const empty = { enabled: false, wanted: false, url: "", threadPerSite: true };
  let raw;
  try {
    raw = JSON.parse(props[STORAGE.GCHAT_JSON] || "null");
  } catch (_) {
    raw = null;
  }
  if (!raw || typeof raw !== "object") return empty;
  const url = normalizeGoogleChatUrl(raw.url);
  const urlOk = isValidGoogleChatUrl(url);
  return {
    // Adresă stricată în setări = canal oprit, nu cereri care pică la fiecare tură.
    enabled: Boolean(raw.enabled) && urlOk,
    wanted: Boolean(raw.enabled),
    url: urlOk ? url : "",
    threadPerSite: raw.threadPerSite !== false
  };
}

/** input = { enabled, url, threadPerSite }. url gol = păstrează adresa salvată, „-” = o șterge. */
function setGoogleChatSettings(input) {
  const cur = getGoogleChatSettings();
  const rawUrl = String((input && input.url) || "").trim();
  const clear = rawUrl === "-";
  const inUrl = clear ? "" : normalizeGoogleChatUrl(rawUrl);
  if (inUrl && !isValidGoogleChatUrl(inUrl)) throw new Error(t("err.gcUrl"));
  const url = clear ? "" : (inUrl || cur.url);
  const enabled = Boolean(input && input.enabled);
  if (enabled && !url) throw new Error(t("err.gcNone"));
  const clean = { enabled: enabled, url: url, threadPerSite: !(input && input.threadPerSite === false) };
  PropertiesService.getScriptProperties().setProperty(STORAGE.GCHAT_JSON, JSON.stringify(clean));
  logMessage(`Google Chat saved (enabled=${clean.enabled}, threadPerSite=${clean.threadPerSite}).`, "LOG");
}

function describeGoogleChatForUi(allProps) {
  const s = getGoogleChatSettings(allProps);
  return { enabled: s.enabled, wanted: s.wanted, hasUrl: Boolean(s.url), masked: s.url ? maskWebhookUrl(s.url) : "", threadPerSite: s.threadPerSite };
}

// ---------- Mesajul ----------

/**
 * Google Chat are propriul markdown: *aldin*, _cursiv_, <adresă|text>. Un nume de site cu „*” sau „<”
 * ar strica formatarea, așa că le scoatem din textul nostru, nu din adresă.
 */
function googleChatSafe(s) {
  return String(s || "").replace(/[*_~`<>|]/g, "");
}

function googleChatText(v) {
  const lines = [`${GCHAT_ICON[v.category] || GCHAT_ICON.info} *${googleChatSafe(v.headline)}*`];
  if (v.reason) lines.push(googleChatSafe(v.reason));
  if (v.when) lines.push(googleChatSafe(v.when));
  if (v.advice) lines.push(`_${googleChatSafe(v.advice)}_`);
  if (/^https?:\/\//i.test(v.url || "")) lines.push(`<${v.url}|${googleChatSafe(v.site)}>`);
  // Limita oficială e 32 000 de octeți; cu marjă pentru diacritice și emoji.
  return clipText(lines.join("\n"), 4000);
}

/** Cheia firului: aceeași pentru același site, scurtă și fără caractere pe care Chat le-ar putea refuza. */
function googleChatThreadKey(site) {
  return `wm-${hmacHex(String(site || ""), "website-monitor-thread").slice(0, 24)}`;
}

function googleChatEndpoint(url, threaded) {
  return threaded ? `${url}&messageReplyOption=REPLY_MESSAGE_FALLBACK_TO_NEW_THREAD` : url;
}

function postGoogleChat(url, body, threaded) {
  const params = {
    method: "post",
    contentType: "application/json; charset=UTF-8",
    payload: JSON.stringify(body),
    muteHttpExceptions: true,
    followRedirects: false,
    timeoutSeconds: CONFIG.RESILIENCE.HOOK_TIMEOUT_S
  };
  const endpoint = googleChatEndpoint(url, threaded);
  let last = { ok: false, code: 0, error: "" };
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const code = UrlFetchApp.fetch(endpoint, params).getResponseCode();
      if (code >= 200 && code < 300) return { ok: true, code: code, error: "" };
      last = { ok: false, code: code, error: code === 403 || code === 404 ? `HTTP ${code} (webhook removed from the space?)` : `HTTP ${code}` };
      if (code < 500 && code !== 429) break;
    } catch (err) {
      last = { ok: false, code: 0, error: redactSecrets(String(err).split(endpoint).join(maskWebhookUrl(url)).split(url).join(maskWebhookUrl(url))) };
    }
    // 429 = am trecut de 1 mesaj/secundă pe spațiu. Încă o încercare după o pauză, apoi tura următoare.
    if (attempt === 1) Utilities.sleep(1500);
  }
  return last;
}

/** Un mesaj pe site, ca fiecare să intre în firul lui. Livrarea se numără pe site. */
function deliverGoogleChat(settings, views) {
  const delivered = [];
  let lastError = "";
  const list = views.slice(0, GCHAT_MAX_MESSAGES_PER_RUN);
  for (let i = 0; i < list.length; i++) {
    const v = list[i];
    if (!hasSendBudget()) {
      lastError = "time budget spent";
      break;
    }
    if (i > 0) Utilities.sleep(GCHAT_SPACING_MS);
    const body = { text: googleChatText(v) };
    if (settings.threadPerSite) body.thread = { threadKey: googleChatThreadKey(v.site) };
    const res = postGoogleChat(settings.url, body, settings.threadPerSite);
    if (!res.ok) {
      lastError = res.error;
      logMessage(`Google Chat (${maskWebhookUrl(settings.url)}) refused: ${res.error}`, "WARN");
      break;
    }
    delivered.push(v.site);
  }
  if (views.length > list.length) logMessage(`Google Chat: ${views.length - list.length} alerts move to the next run (1 message per second per space).`, "WARN");
  return { delivered: delivered, error: lastError };
}

function sendGoogleChatAlerts(alerts, settings) {
  const delivered = new Set();
  if (!settings.enabled || alerts.length === 0) return delivered;
  const views = sortBySeverity(alerts).map(webhookAlertView);
  deliverGoogleChat(settings, views).delivered.forEach(s => delivered.add(s));
  return delivered;
}

function sendGoogleChatTest(settings) {
  const res = deliverGoogleChat(Object.assign({}, settings, { enabled: true }), [webhookTestView()]);
  return { ok: res.delivered.length > 0, error: res.error };
}
