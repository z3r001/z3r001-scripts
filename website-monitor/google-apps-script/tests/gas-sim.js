/**
 * Simulator minimal de Google Apps Script pentru auditul Website Monitor v6.2.
 * Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)
 *
 * Nu imită Google perfect. Imită exact atât cât folosește codul: Properties, Cache, Lock,
 * UrlFetch, Utilities, MailApp, Calendar, Session. Fiecare serviciu poate fi „stricat” la comandă,
 * ca să vedem ce face codul când Google nu răspunde ca la carte.
 */
"use strict";
const fs = require("fs");
const vm = require("vm");
const crypto = require("crypto");

function fmtDate(date, tz, pattern) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
  }).formatToParts(date).reduce((o, p) => (o[p.type] = p.value, o), {});
  return pattern
    .replace("yyyy", parts.year).replace("MM", parts.month).replace("dd", parts.day)
    .replace("HH", parts.hour).replace("mm", parts.minute).replace("ss", parts.second);
}

function makeResponse(code, body = "", headers = {}) {
  return {
    getResponseCode: () => code,
    getContentText: () => body,
    getHeaders: () => headers
  };
}

function createSim(codePath, opts = {}) {
  const log = [];
  const props = Object.assign({}, opts.props || {});
  const cache = {};
  const sim = {
    log, props, cache,
    now: opts.now || Date.UTC(2026, 11, 20, 9, 0, 0),
    cachePutFails: false,
    fetchHandler: () => makeResponse(200, "ok"),
    fetchCalls: [],
    mails: [],
    events: {},
    calCalls: 0,
    hmacCharsets: [],
    cacheGets: 0,
    propReads: 0,
    lockTakes: 0,
    triggers: [],
    hookDuringFetch: null
  };

  const PropertiesService = {
    getScriptProperties: () => ({
      getProperties: () => { sim.propReads++; return Object.assign({}, props); },
      getProperty: k => (k in props ? props[k] : null),
      setProperty: (k, v) => { props[k] = String(v); },
      setProperties: (o, deleteOthers) => {
        if (deleteOthers) Object.keys(props).forEach(k => delete props[k]);
        Object.entries(o).forEach(([k, v]) => { props[k] = String(v); });
      },
      deleteProperty: k => { delete props[k]; }
    })
  };
  const CacheService = {
    getScriptCache: () => ({
      get: k => { sim.cacheGets++; return k in cache ? cache[k] : null; },
      put: (k, v) => { if (sim.cachePutFails) throw new Error("Cache service unavailable"); cache[k] = String(v); },
      remove: k => { delete cache[k]; },
      getAll: keys => keys.reduce((o, k) => (k in cache ? (o[k] = cache[k], o) : o), {}),
      putAll: (o) => {
        if (sim.cachePutFails) throw new Error("Cache service unavailable");
        Object.assign(cache, o);
      },
      removeAll: keys => keys.forEach(k => delete cache[k])
    })
  };
  const LockService = { getScriptLock: () => ({ tryLock: () => { sim.lockTakes++; return true; }, releaseLock: () => {} }) };
  const UrlFetchApp = {
    fetch: (url, params) => {
      sim.fetchCalls.push({ url, params });
      if (sim.hookDuringFetch) { const h = sim.hookDuringFetch; sim.hookDuringFetch = null; h(); }
      const r = sim.fetchHandler(url, params, sim.fetchCalls.length);
      if (r instanceof Error) throw r;
      return r;
    },
    fetchAll: reqs => reqs.map(r => UrlFetchApp.fetch(r.url, r))
  };
  const Utilities = {
    formatDate: fmtDate,
    sleep: () => {},
    base64Decode: s => Array.from(Buffer.from(s, "base64")),
    newBlob: (data, type, name) => ({ getBytes: () => Buffer.from(String(data)), type, name }),
    zip: (blobs, name) => ({ name, zipped: true, getBytes: () => Buffer.alloc(10) }),
    Charset: { UTF_8: "UTF-8", US_ASCII: "US-ASCII" },
    computeHmacSha256Signature: (value, key, charset) => {
      sim.hmacCharsets.push(charset || null);
      return Array.from(crypto.createHmac("sha256", key).update(value, "utf8").digest()).map(b => (b > 127 ? b - 256 : b));
    }
  };
  const MailApp = {
    getRemainingDailyQuota: () => 100,
    sendEmail: p => { sim.mails.push(p); }
  };
  let evId = 0;
  const mkEvent = (title, start, end) => {
    const id = `ev${++evId}`;
    const ev = {
      id, title, start, end, color: null, desc: "",
      getId: () => id, getStartTime: () => ev.start,
      setTime: (s, e) => { sim.calCalls++; ev.start = s; ev.end = e; },
      setTitle: t => { ev.title = t; }, setColor: c => { ev.color = c; },
      setTag: () => {}, setDescription: d => { sim.calCalls++; ev.desc = d; }
    };
    sim.events[id] = ev;
    return ev;
  };
  const calendar = {
    getId: () => "cal@group.calendar.google.com", getName: () => "Website Monitor — Incidents",
    createEvent: (t, s, e) => { sim.calCalls++; return mkEvent(t, s, e); },
    getEventById: id => sim.events[id] || null
  };
  const CalendarApp = {
    EventColor: { RED: "11", GREEN: "10", CYAN: "7" },
    getDefaultCalendar: () => calendar, getCalendarById: () => calendar,
    getOwnedCalendarsByName: () => [calendar], createCalendar: () => calendar
  };
  const Session = {
    getEffectiveUser: () => ({ getEmail: () => "owner@gmail.com" }),
    getActiveUser: () => ({ getEmail: () => opts.activeUser === undefined ? "owner@gmail.com" : opts.activeUser })
  };
  const SpreadsheetApp = { getActiveSpreadsheet: () => null, openById: () => null };
  const ScriptApp = {
    getProjectTriggers: () => sim.triggers.map(t => ({ getHandlerFunction: () => t.fn, _t: t })),
    deleteTrigger: tr => { sim.triggers = sim.triggers.filter(t => t !== tr._t); },
    newTrigger: fn => {
      const t = { fn, minutes: null };
      const b = { timeBased: () => b, everyMinutes: m => { t.minutes = m; return b; }, create: () => { sim.triggers.push(t); return t; } };
      return b;
    }
  };
  const HtmlService = {};

  const RealDate = Date;
  class FakeDate extends RealDate {
    constructor(...a) { if (a.length === 0) super(sim.now); else super(...a); }
    static now() { return sim.now; }
  }
  const ctx = {
    PropertiesService, CacheService, LockService, UrlFetchApp, Utilities, MailApp, CalendarApp,
    Session, SpreadsheetApp, ScriptApp, HtmlService,
    console: { log: m => log.push(m), warn: m => log.push(m), error: m => log.push(m) },
    Date: FakeDate, Math, JSON, Object, Array, String, Number, Boolean, Set, Map, Error, RegExp,
    parseInt, isNaN, encodeURIComponent, unescape, Intl, Infinity
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(codePath, "utf8"), ctx, { filename: "Code.gs" });
  sim.ctx = ctx;
  sim.eval = code => vm.runInContext(code, ctx);
  sim.makeResponse = makeResponse;
  return sim;
}

module.exports = { createSim, makeResponse };
