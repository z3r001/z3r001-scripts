/**
 * Website Monitor pe Cloudflare Workers — serviciile Google Apps Script refăcute peste un Durable Object.
 * Autor: Călin Cătălin Alexandru (z3r001) | c4talin+github.io@googlemail.com | https://tulceni.ro
 *
 * Același cod de server ca în Apps Script (dist/Code.gs) rulează aici neschimbat la logică. Ce Google
 * dădea gata făcut, facem noi, cu aceleași semnături:
 *   PropertiesService → cheile „p:*” din stocarea SQLite a Durable Object-ului, citite sincron
 *   CacheService      → memorie, cu expirare; Cache-ul era oricum doar o scurtătură
 *   LockService       → un singur blocaj în memorie: Durable Object-ul are o singură instanță
 *   UrlFetchApp       → fetch(), cu timeoutSeconds prin AbortSignal și corpul citit dinainte
 *   MailApp           → legătura send_email (Cloudflare Email Service), cu imaginile inline
 *   ScriptApp         → „trigger-ul” e o înregistrare; cron-ul Worker-ului bate la minut și o respectă
 *   SpreadsheetApp    → foaia de log ține rândurile într-un tabel SQLite
 *   Session, HtmlService, Utilities → ce folosește proiectul, nimic în plus
 * Calendarul Google nu există aici: ar cere OAuth pe contul tău Google. Panoul ascunde secțiunea.
 */

export const RT = {
  ctx: null,
  env: {},
  origin: "",
  activeEmail: "",
  lockHeld: false,
  cache: new Map()
};

export function bindRuntime(ctx, env) {
  RT.ctx = ctx;
  RT.env = env || {};
  ensureTables();
}

function kv() {
  if (!RT.ctx) throw new Error("runtime not bound");
  return RT.ctx.storage.kv;
}

function sql() {
  return RT.ctx.storage.sql;
}

function ensureTables() {
  sql().exec("CREATE TABLE IF NOT EXISTS sheet_rows (sheet TEXT NOT NULL, row INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (sheet, row))");
}

// ---------------------------------------------------------------- PropertiesService

const PROP_PREFIX = "p:";

function propertyStore() {
  return {
    getProperty(key) {
      const v = kv().get(PROP_PREFIX + key);
      return v === undefined ? null : String(v);
    },
    setProperty(key, value) {
      kv().put(PROP_PREFIX + key, String(value));
      return this;
    },
    deleteProperty(key) {
      kv().delete(PROP_PREFIX + key);
      return this;
    },
    getProperties() {
      const out = {};
      for (const [k, v] of kv().list({ prefix: PROP_PREFIX })) out[k.slice(PROP_PREFIX.length)] = String(v);
      return out;
    },
    getKeys() {
      return Object.keys(this.getProperties());
    },
    setProperties(map, deleteAllOthers) {
      if (deleteAllOthers) this.deleteAllProperties();
      for (const [k, v] of Object.entries(map || {})) kv().put(PROP_PREFIX + k, String(v));
      return this;
    },
    deleteAllProperties() {
      for (const [k] of kv().list({ prefix: PROP_PREFIX })) kv().delete(k);
      return this;
    }
  };
}

export const PropertiesService = {
  getScriptProperties: propertyStore,
  getUserProperties: propertyStore,
  getDocumentProperties: propertyStore
};

// ---------------------------------------------------------------- CacheService

function cacheStore() {
  const now = () => Date.now();
  const live = key => {
    const e = RT.cache.get(key);
    if (!e) return null;
    if (e.exp <= now()) {
      RT.cache.delete(key);
      return null;
    }
    return e.v;
  };
  return {
    get: key => live(key),
    getAll(keys) {
      const out = {};
      for (const k of keys || []) {
        const v = live(k);
        if (v !== null) out[k] = v;
      }
      return out;
    },
    put(key, value, ttl) {
      RT.cache.set(key, { v: String(value), exp: now() + 1000 * Math.min(21600, ttl || 600) });
    },
    putAll(map, ttl) {
      for (const [k, v] of Object.entries(map || {})) this.put(k, v, ttl);
    },
    remove: key => { RT.cache.delete(key); },
    removeAll(keys) {
      for (const k of keys || []) RT.cache.delete(k);
    }
  };
}

export const CacheService = { getScriptCache: cacheStore, getUserCache: cacheStore, getDocumentCache: cacheStore };

// ---------------------------------------------------------------- LockService

// Codul Apps Script ia blocajul sincron, cu tryLock(ms). Aici nu avem ce aștepta sincron: dacă o tură
// rulează deja, răspundem imediat „ocupat”, exact ce ar fi făcut Google după expirarea așteptării.
function scriptLock() {
  let mine = false;
  return {
    tryLock() {
      if (RT.lockHeld) return false;
      RT.lockHeld = true;
      mine = true;
      return true;
    },
    waitLock(ms) {
      if (!this.tryLock(ms)) throw new Error("Lock timeout: another process was holding the lock for too long.");
    },
    hasLock: () => mine,
    releaseLock() {
      if (mine) {
        RT.lockHeld = false;
        mine = false;
      }
    }
  };
}

export const LockService = { getScriptLock: scriptLock, getUserLock: scriptLock, getDocumentLock: scriptLock };

// ---------------------------------------------------------------- Utilities

const enc = new TextEncoder();
const dec = new TextDecoder();

const toSigned = bytes => Array.from(bytes, b => (b > 127 ? b - 256 : b));
const toUnsigned = arr => Uint8Array.from(arr, b => (b < 0 ? b + 256 : b));
const asBytes = data => (typeof data === "string" ? enc.encode(data) : data instanceof Uint8Array ? data : toUnsigned(data));

/** SHA-256 sincron (FIPS 180-4). WebCrypto e doar asincron, iar semnătura webhook-ului se cere sincron. */
const K256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]);

export function sha256(data) {
  const msg = asBytes(data);
  const bitLen = msg.length * 8;
  const padded = new Uint8Array(((msg.length + 9 + 63) >> 6) << 6);
  padded.set(msg);
  padded[msg.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(bitLen / 0x100000000));
  view.setUint32(padded.length - 4, bitLen >>> 0);
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K256[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
  }
  const out = new Uint8Array(32);
  const ov = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) ov.setUint32(i * 4, h[i]);
  return out;
}

export function hmacSha256(message, key) {
  let k = asBytes(key);
  if (k.length > 64) k = sha256(k);
  const block = new Uint8Array(64);
  block.set(k);
  const ipad = block.map(b => b ^ 0x36);
  const opad = block.map(b => b ^ 0x5c);
  const m = asBytes(message);
  const inner = new Uint8Array(64 + m.length);
  inner.set(ipad);
  inner.set(m, 64);
  const ih = sha256(inner);
  const outer = new Uint8Array(96);
  outer.set(opad);
  outer.set(ih, 64);
  return sha256(outer);
}

function b64encode(bytes) {
  let s = "";
  const u = asBytes(bytes);
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}

function b64decode(str) {
  const bin = atob(String(str));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

class GasBlob {
  constructor(data, contentType, name) {
    this.bytes = data === undefined ? new Uint8Array(0) : asBytes(data);
    this.type = contentType || "application/octet-stream";
    this.name = name || "";
  }
  getBytes() { return toSigned(this.bytes); }
  getRawBytes() { return this.bytes; }
  getDataAsString() { return dec.decode(this.bytes); }
  getContentType() { return this.type; }
  setContentType(t) { this.type = t; return this; }
  getName() { return this.name; }
  setName(n) { this.name = n; return this; }
  getAs() { return this; }
  copyBlob() { return new GasBlob(this.bytes.slice(), this.type, this.name); }
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Arhivă ZIP fără compresie (metoda „stored”): CSV-ul de istoric e mic, iar orice program o deschide. */
function zipBlobs(blobs, name) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const blob of blobs) {
    const data = blob.getRawBytes();
    const fname = enc.encode(blob.getName() || "file");
    const crc = crc32(data);
    const local = new Uint8Array(30 + fname.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true);
    lv.setUint32(14, crc, true); lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true);
    lv.setUint16(26, fname.length, true);
    local.set(fname, 30);
    const cen = new Uint8Array(46 + fname.length);
    const cv = new DataView(cen.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true);
    cv.setUint32(16, crc, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true);
    cv.setUint16(28, fname.length, true); cv.setUint32(42, offset, true);
    cen.set(fname, 46);
    parts.push(local, data);
    central.push(cen);
    offset += local.length + data.length;
  }
  const cenSize = central.reduce((a, c) => a + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, blobs.length, true); ev.setUint16(10, blobs.length, true);
  ev.setUint32(12, cenSize, true); ev.setUint32(16, offset, true);
  const all = [...parts, ...central, end];
  const out = new Uint8Array(all.reduce((a, c) => a + c.length, 0));
  let p = 0;
  for (const c of all) { out.set(c, p); p += c.length; }
  return new GasBlob(out, "application/zip", name || "archive.zip");
}

/** Doar tiparele folosite de proiect: yyyy MM dd HH mm ss, cu orice separatori între ele. */
function formatDate(date, timeZone, pattern) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone: timeZone || "UTC", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
  }).formatToParts(date instanceof Date ? date : new Date(date)).map(p => [p.type, p.value]));
  return String(pattern).replace(/yyyy|MM|dd|HH|mm|ss/g, tok => ({ yyyy: parts.year, MM: parts.month, dd: parts.day, HH: parts.hour, mm: parts.minute, ss: parts.second })[tok]);
}

export const Utilities = {
  Charset: Object.freeze({ UTF_8: "UTF-8", US_ASCII: "US-ASCII" }),
  DigestAlgorithm: Object.freeze({ SHA_256: "SHA_256" }),
  sleep: ms => new Promise(resolve => setTimeout(resolve, Math.max(0, Number(ms) || 0))),
  computeHmacSha256Signature: (value, key) => toSigned(hmacSha256(value, key)),
  computeDigest: (alg, value) => toSigned(sha256(value)),
  base64Encode: data => b64encode(data),
  base64EncodeWebSafe: data => b64encode(data).replace(/\+/g, "-").replace(/\//g, "_"),
  base64Decode: str => toSigned(b64decode(str)),
  base64DecodeWebSafe: str => toSigned(b64decode(String(str).replace(/-/g, "+").replace(/_/g, "/"))),
  newBlob: (data, contentType, name) => new GasBlob(data, contentType, name),
  zip: (blobs, name) => zipBlobs(blobs, name),
  formatDate: formatDate,
  getUuid: () => crypto.randomUUID()
};

// ---------------------------------------------------------------- UrlFetchApp

const MAX_BODY_BYTES = 1024 * 1024;

class FetchResponse {
  constructor(status, headers, bytes) {
    this.status = status;
    this.headerMap = headers;
    this.bytes = bytes;
  }
  getResponseCode() { return this.status; }
  getHeaders() { return Object.assign({}, this.headerMap); }
  getAllHeaders() { return Object.assign({}, this.headerMap); }
  getContentText() { return dec.decode(this.bytes); }
  getContent() { return toSigned(this.bytes); }
  getBlob() { return new GasBlob(this.bytes, this.headerMap["Content-Type"] || "", ""); }
}

/** Citim corpul până la 1 MB: verificarea de conținut caută într-o bucată de început, nu în tot site-ul. */
async function readCapped(res) {
  if (!res.body) return new Uint8Array(0);
  const reader = res.body.getReader();
  const chunks = [];
  let size = 0;
  while (size < MAX_BODY_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
  }
  if (size >= MAX_BODY_BYTES) reader.cancel().catch(() => {});
  const out = new Uint8Array(Math.min(size, MAX_BODY_BYTES));
  let p = 0;
  for (const c of chunks) {
    const take = Math.min(c.length, out.length - p);
    out.set(c.subarray(0, take), p);
    p += take;
    if (p >= out.length) break;
  }
  return out;
}

function toRequestInit(params) {
  const p = params || {};
  const method = String(p.method || "get").toUpperCase();
  const headers = new Headers();
  for (const [k, v] of Object.entries(p.headers || {})) headers.set(k, String(v));
  let body;
  if (method !== "GET" && method !== "HEAD" && p.payload !== undefined && p.payload !== null) {
    if (typeof p.payload === "string") {
      body = p.payload;
      if (!headers.has("Content-Type")) headers.set("Content-Type", p.contentType || "application/x-www-form-urlencoded");
    } else if (p.payload instanceof GasBlob) {
      body = p.payload.getRawBytes();
      if (!headers.has("Content-Type")) headers.set("Content-Type", p.contentType || p.payload.getContentType());
    } else {
      body = new URLSearchParams(Object.entries(p.payload).map(([k, v]) => [k, String(v)])).toString();
      if (!headers.has("Content-Type")) headers.set("Content-Type", "application/x-www-form-urlencoded");
    }
  }
  if (!headers.has("User-Agent")) headers.set("User-Agent", "Website-Monitor");
  const ms = 1000 * Math.min(360, Math.max(1, Number(p.timeoutSeconds) || 360));
  return { method, headers, body, redirect: p.followRedirects === false ? "manual" : "follow", signal: AbortSignal.timeout(ms), mute: Boolean(p.muteHttpExceptions) };
}

async function fetchOne(url, params) {
  const init = toRequestInit(params);
  let res;
  try {
    res = await fetch(url, { method: init.method, headers: init.headers, body: init.body, redirect: init.redirect, signal: init.signal });
  } catch (err) {
    // Mesajele în stilul celor de la Google, ca 10_Util.classifyError să le încadreze la fel.
    const name = err && err.name;
    if (name === "TimeoutError" || name === "AbortError") throw new Error(`Exception: Timeout: ${url}`);
    throw new Error(`Exception: ${err && err.message ? err.message : "Request failed"}: ${url}`);
  }
  const headers = {};
  res.headers.forEach((v, k) => {
    // Google întoarce numele de antet cu majuscule la început (Content-Type, Location).
    headers[k.replace(/(^|-)([a-z])/g, (m, a, b) => a + b.toUpperCase())] = v;
  });
  const bytes = init.method === "HEAD" ? new Uint8Array(0) : await readCapped(res);
  const out = new FetchResponse(res.status, headers, bytes);
  if (!init.mute && res.status >= 400) {
    throw new Error(`Exception: Request failed for ${url} returned code ${res.status}. Truncated server response: ${out.getContentText().slice(0, 200)}`);
  }
  return out;
}

export const UrlFetchApp = {
  fetch: (url, params) => fetchOne(url, params),
  // Ca la Google: dacă o singură cerere aruncă excepție, aruncă tot lotul. Codul are deja drumul de rezervă.
  fetchAll: requests => Promise.all((requests || []).map(r => (typeof r === "string" ? fetchOne(r, {}) : fetchOne(r.url, r))))
};

// ---------------------------------------------------------------- MailApp

function mailList(s) {
  return String(s || "").split(",").map(x => x.trim()).filter(Boolean);
}

async function sendEmail(a, b, c, d) {
  const m = typeof a === "object" ? a : Object.assign({ to: a, subject: b, body: c }, d || {});
  if (!RT.env.EMAIL || typeof RT.env.EMAIL.send !== "function") {
    throw new Error("Email is not configured on Cloudflare: add the send_email binding named EMAIL and set MAIL_FROM.");
  }
  const from = RT.env.MAIL_FROM;
  if (!from) throw new Error("MAIL_FROM is not set: Cloudflare needs a sender on a domain onboarded to Email Service.");
  const attachments = [];
  for (const [cid, blob] of Object.entries(m.inlineImages || {})) {
    attachments.push({ content: blob.getRawBytes(), filename: blob.getName() || `${cid}.png`, type: blob.getContentType(), disposition: "inline", contentId: cid });
  }
  for (const blob of m.attachments || []) {
    attachments.push({ content: blob.getRawBytes(), filename: blob.getName() || "file", type: blob.getContentType(), disposition: "attachment" });
  }
  const msg = {
    from: m.name ? { email: from, name: String(m.name) } : from,
    to: mailList(m.to),
    subject: String(m.subject || ""),
    text: String(m.body || ""),
    attachments: attachments.length ? attachments : undefined
  };
  if (m.htmlBody) msg.html = String(m.htmlBody);
  if (m.cc) msg.cc = mailList(m.cc);
  if (m.bcc) msg.bcc = mailList(m.bcc);
  if (m.replyTo) msg.replyTo = String(m.replyTo);
  await RT.env.EMAIL.send(msg);
}

export const MailApp = {
  sendEmail: sendEmail,
  // Cloudflare nu are un contor citibil de aici; limitele sunt în contul tău Email Service.
  getRemainingDailyQuota: () => 100
};

// ---------------------------------------------------------------- ScriptApp

const TRIGGER_KEY = "sys:trigger";

class TimeTrigger {
  constructor(rec) { this.rec = rec; }
  getHandlerFunction() { return this.rec.handler; }
  getUniqueId() { return this.rec.id; }
  getEventType() { return "CLOCK"; }
  getTriggerSource() { return "CLOCK"; }
}

export const ScriptApp = {
  EventType: Object.freeze({ CLOCK: "CLOCK" }),
  getProjectTriggers() {
    const rec = kv().get(TRIGGER_KEY);
    return rec ? [new TimeTrigger(rec)] : [];
  },
  deleteTrigger(tr) {
    const rec = kv().get(TRIGGER_KEY);
    if (rec && (!tr || tr.getUniqueId() === rec.id)) kv().delete(TRIGGER_KEY);
  },
  newTrigger(handler) {
    const spec = { handler: String(handler), minutes: 10 };
    const builder = {
      timeBased: () => builder,
      everyMinutes: n => { spec.minutes = Number(n) || 10; return builder; },
      everyHours: n => { spec.minutes = 60 * (Number(n) || 1); return builder; },
      create: () => {
        const rec = { id: crypto.randomUUID(), handler: spec.handler, minutes: spec.minutes, createdMs: Date.now(), lastRunMs: 0 };
        kv().put(TRIGGER_KEY, rec);
        return new TimeTrigger(rec);
      }
    };
    return builder;
  },
  getService: () => ({ getUrl: () => (RT.origin ? `${RT.origin}/` : "") }),
  getOAuthToken: () => ""
};

/** Cron-ul bate la fiecare minut; trigger-ul cerut (1, 5 sau 10 min) hotărăște dacă tura asta rulează. */
export function triggerDue(nowMs) {
  const rec = kv().get(TRIGGER_KEY);
  if (!rec) return null;
  // 20 s marjă: cron-ul nu bate fix la secundă, iar o tură de 10 minute nu trebuie să sară în 11.
  if (rec.lastRunMs && nowMs - rec.lastRunMs < rec.minutes * 60000 - 20000) return null;
  rec.lastRunMs = nowMs;
  kv().put(TRIGGER_KEY, rec);
  return rec;
}

// ---------------------------------------------------------------- Session

export const Session = {
  getActiveUser: () => ({ getEmail: () => RT.activeEmail || "" }),
  getEffectiveUser: () => ({ getEmail: () => String(RT.env.OWNER_EMAIL || "owner@website-monitor.local") }),
  getScriptTimeZone: () => "Europe/Bucharest",
  getActiveUserLocale: () => ""
};

// ---------------------------------------------------------------- HtmlService

export const HTML_FILES = {};

class HtmlOutput {
  constructor(content) {
    this.content = String(content || "");
    this.title = "";
    this.metas = [];
  }
  getContent() { return this.content; }
  setContent(c) { this.content = String(c); return this; }
  append(c) { this.content += String(c); return this; }
  setTitle(t) { this.title = String(t); return this; }
  getTitle() { return this.title; }
  addMetaTag(name, content) { this.metas.push([name, content]); return this; }
  setXFrameOptionsMode() { return this; }
  setSandboxMode() { return this; }
  setWidth() { return this; }
  setHeight() { return this; }
  setFaviconUrl() { return this; }
}

const escapeHtmlText = s => String(s === undefined || s === null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

class HtmlTemplate {
  constructor(source) { this.source = source; }
  evaluate() {
    // Doar ce folosesc paginile proiectului: <?= nume ?> (scăpat) și <?!= nume ?> (brut).
    const html = this.source
      .replace(/<\?!=\s*([A-Za-z_$][\w$]*)\s*;?\s*\?>/g, (m, k) => String(this[k] === undefined ? "" : this[k]))
      .replace(/<\?=\s*([A-Za-z_$][\w$]*)\s*;?\s*\?>/g, (m, k) => escapeHtmlText(this[k]));
    return new HtmlOutput(html);
  }
  getRawContent() { return this.source; }
}

function htmlFile(name) {
  const src = HTML_FILES[name];
  if (src === undefined) throw new Error(`No HTML file named ${name}`);
  return src;
}

export const HtmlService = {
  XFrameOptionsMode: Object.freeze({ DEFAULT: "DEFAULT", ALLOWALL: "ALLOWALL" }),
  SandboxMode: Object.freeze({ IFRAME: "IFRAME" }),
  createHtmlOutput: c => new HtmlOutput(c),
  createHtmlOutputFromFile: name => new HtmlOutput(htmlFile(name)),
  createTemplateFromFile: name => new HtmlTemplate(htmlFile(name)),
  createTemplate: src => new HtmlTemplate(src)
};

/** Pagina finală: titlul și meta-urile cerute de cod ajung în <head>, cum face Google. */
export function finishHtml(output) {
  let html = output.getContent();
  const head = [];
  if (output.getTitle()) {
    if (/<title>[\s\S]*?<\/title>/i.test(html)) html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlText(output.getTitle())}</title>`);
    else head.push(`<title>${escapeHtmlText(output.getTitle())}</title>`);
  }
  for (const [n, c] of output.metas) {
    if (!new RegExp(`<meta[^>]+name=["']${n}["']`, "i").test(html)) head.push(`<meta name="${escapeHtmlText(n)}" content="${escapeHtmlText(c)}">`);
  }
  if (head.length) html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, m => `${m}\n${head.join("\n")}`) : head.join("\n") + html;
  return html;
}

// ---------------------------------------------------------------- SpreadsheetApp

// Foaia de log și nimic altceva: rândurile stau în tabelul sheet_rows, rând cu rând, ca valorile să
// nu atingă limita de 2 MB a unei chei.
class SheetRange {
  constructor(sheet, row, col, numRows, numCols) {
    Object.assign(this, { sheet, row, col, numRows: numRows || 1, numCols: numCols || 1 });
  }
  readRow(r) {
    const hit = sql().exec("SELECT data FROM sheet_rows WHERE sheet = ? AND row = ?", this.sheet.name, r).toArray()[0];
    return hit ? JSON.parse(hit.data) : [];
  }
  getValues() {
    const rows = sql().exec("SELECT row, data FROM sheet_rows WHERE sheet = ? AND row >= ? AND row < ? ORDER BY row", this.sheet.name, this.row, this.row + this.numRows).toArray();
    const byRow = new Map(rows.map(r => [r.row, JSON.parse(r.data)]));
    const out = [];
    for (let i = 0; i < this.numRows; i++) {
      const src = byRow.get(this.row + i) || [];
      const line = [];
      for (let j = 0; j < this.numCols; j++) {
        const v = src[this.col - 1 + j];
        line.push(v === undefined || v === null ? "" : v);
      }
      out.push(line);
    }
    return out;
  }
  getValue() { return this.getValues()[0][0]; }
  setValues(values) {
    values.forEach((vals, i) => {
      const r = this.row + i;
      const cur = this.readRow(r);
      vals.forEach((v, j) => { cur[this.col - 1 + j] = v instanceof Date ? v.toISOString() : v; });
      sql().exec("INSERT OR REPLACE INTO sheet_rows (sheet, row, data) VALUES (?, ?, ?)", this.sheet.name, r, JSON.stringify(cur));
    });
    return this;
  }
  setValue(v) { return this.setValues([[v]]); }
  clearContent() {
    sql().exec("DELETE FROM sheet_rows WHERE sheet = ? AND row >= ? AND row < ?", this.sheet.name, this.row, this.row + this.numRows);
    return this;
  }
  clear() { return this.clearContent(); }
  setFontWeight() { return this; }
  setBackground() { return this; }
  setFontColor() { return this; }
  setNumberFormat() { return this; }
  setHorizontalAlignment() { return this; }
}

class Sheet {
  constructor(name) { this.name = name; }
  getName() { return this.name; }
  getSheetId() { return 0; }
  getLastRow() {
    const r = sql().exec("SELECT MAX(row) AS m FROM sheet_rows WHERE sheet = ?", this.name).toArray()[0];
    return r && r.m ? Number(r.m) : 0;
  }
  getLastColumn() { return 1; }
  getRange(row, col, numRows, numCols) { return new SheetRange(this, row, col, numRows, numCols); }
  appendRow(values) { this.getRange(this.getLastRow() + 1, 1, 1, values.length).setValues([values]); return this; }
  setFrozenRows() { return this; }
  autoResizeColumns() { return this; }
  setColumnWidth() { return this; }
  deleteRows(start, count) {
    sql().exec("DELETE FROM sheet_rows WHERE sheet = ? AND row >= ? AND row < ?", this.name, start, start + count);
    sql().exec("UPDATE sheet_rows SET row = row - ? WHERE sheet = ? AND row >= ?", count, this.name, start + count);
    return this;
  }
}

const spreadsheet = {
  getName: () => "Website Monitor",
  getUrl: () => (RT.origin ? `${RT.origin}/` : ""),
  getId: () => "cloudflare",
  getSheetByName(name) {
    const known = kv().get(`sys:sheet:${name}`);
    return known ? new Sheet(name) : null;
  },
  insertSheet(name) {
    kv().put(`sys:sheet:${name}`, true);
    return new Sheet(name);
  }
};

export const SpreadsheetApp = {
  getActiveSpreadsheet: () => spreadsheet,
  openById: () => spreadsheet,
  getUi: () => { throw new Error("There is no spreadsheet menu on Cloudflare."); },
  flush: () => {}
};

// ---------------------------------------------------------------- CalendarApp

const noCalendar = () => { throw new Error("Google Calendar is not available on Cloudflare Workers."); };

export const CalendarApp = {
  EventColor: Object.freeze({ RED: "11", GREEN: "10", YELLOW: "5", ORANGE: "6", BLUE: "9", GRAY: "8" }),
  getCalendarById: noCalendar,
  getDefaultCalendar: noCalendar,
  getOwnedCalendarsByName: noCalendar,
  createCalendar: noCalendar
};

export const Logger = { log: (...a) => console.log(...a) };
