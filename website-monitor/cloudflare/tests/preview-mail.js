// Randează e-mailul de test într-o limbă, cu imaginile cid: înlocuite prin data: ca să-l vezi în browser.
// Folosire: node tests/preview-mail.js <lang> <out.html>
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { loadInto } = require("./loader");

const SRC = path.join(__dirname, "..", "src");
const lang = process.argv[2] || "en";
const out = process.argv[3] || `/tmp/mail-${lang}.html`;
const props = { WM_V6_LANG: lang };
const sb = {
  console,
  PropertiesService: { getScriptProperties: () => ({ getProperties: () => props, getProperty: k => props[k] || null }) },
  Utilities: { formatDate: d => new Date(d).toISOString().replace("T", " ").slice(0, 19) },
  Session: { getActiveUser: () => ({ getEmail: () => "me@x.ro" }), getEffectiveUser: () => ({ getEmail: () => "me@x.ro" }) }
};
loadInto(sb, SRC);
sb.setRuntimeLanguage(lang);
const info = { name: "Website Monitor", url: "https://docs.google.com/spreadsheets/d/abc/edit#gid=1" };
const history = { blobs: [], note: "", sheet: info, card: sb.mailSheetCard(info) };
const msg = sb.buildTestEmail(history);
const imgs = vm.runInContext("MAIL_IMAGES_B64", sb);
const html = msg.html.replace(/cid:wm_(\w+)/g, (m, n) => `data:image/png;base64,${imgs[n]}`);
fs.writeFileSync(out, `<!-- ${msg.subject} -->\n` + html);
console.log(msg.subject);
