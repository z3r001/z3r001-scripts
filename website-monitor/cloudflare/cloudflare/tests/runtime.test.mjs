/**
 * Website Monitor pe Cloudflare — teste pe serviciile refăcute (gas-runtime.js), în Node.
 * Autor: Călin Cătălin Alexandru (z3r001) | c4talin+github.io@googlemail.com | https://tulceni.ro
 * Rulare: node tests/runtime.test.mjs
 */
import { createHash, createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { sha256, hmacSha256, Utilities, MailApp, RT } from "../src/gas-runtime.js";

const results = [];
const check = async (name, fn) => { try { results.push([true, name, (await fn()) || ""]); } catch (e) { results.push([false, name, e.message]); } };
const hex = b => Buffer.from(b).toString("hex");

await check("SHA-256 identic cu Node pe 300 de mesaje, de la 0 la 299 de octeți, cu diacritice", () => {
  for (let n = 0; n < 300; n++) {
    const m = "ăîșțâ€😀".repeat(n).slice(0, n);
    if (hex(sha256(m)) !== createHash("sha256").update(m, "utf8").digest("hex")) throw new Error(`diferă la ${n}`);
  }
});
await check("HMAC-SHA256 identic cu Node, inclusiv cu chei mai lungi de 64 de octeți", () => {
  for (const key of ["k", "cheie-de-semnare-1234", "x".repeat(200)]) {
    const m = "corp „cu” diacritice";
    if (hex(hmacSha256(m, key)) !== createHmac("sha256", key).update(m, "utf8").digest("hex")) throw new Error(key.length);
  }
});
await check("computeHmacSha256Signature întoarce octeți cu semn, ca la Google", () => {
  const sig = Utilities.computeHmacSha256Signature("a", "b", Utilities.Charset.UTF_8);
  if (sig.length !== 32 || !sig.some(x => x < 0) || sig.some(x => x < -128 || x > 127)) throw new Error(sig.join(","));
});
await check("arhiva ZIP se deschide cu unzip și are conținutul corect", () => {
  const blob = Utilities.newBlob("\uFEFFdata;stare\r\n2026-12-28;picat\r\n", "text/csv", "istoric.csv");
  const zip = Utilities.zip([blob], "istoric.zip");
  const dir = mkdtempSync(path.join(tmpdir(), "wmzip-"));
  const file = path.join(dir, "istoric.zip");
  writeFileSync(file, zip.getRawBytes());
  const test = execFileSync("unzip", ["-t", file]).toString();
  const out = execFileSync("unzip", ["-p", file, "istoric.csv"]).toString();
  if (!/No errors/.test(test) || !out.includes("2026-12-28;picat")) throw new Error(test);
  return "unzip -t: No errors";
});
await check("formatDate pe ora României, iarna și vara", () => {
  const w = Utilities.formatDate(new Date("2026-12-28T10:05:09Z"), "Europe/Bucharest", "yyyy-MM-dd HH:mm:ss");
  const s = Utilities.formatDate(new Date("2026-07-01T23:30:00Z"), "Europe/Bucharest", "yyyy-MM-dd_HHmm");
  if (w !== "2026-12-28 12:05:09" || s !== "2026-07-02_0230") throw new Error(`${w} ${s}`);
  return `${w} · ${s}`;
});
await check("MailApp.sendEmail ajunge la send_email cu HTML, text, imagini inline și atașamente", async () => {
  let sent = null;
  RT.env = { MAIL_FROM: "monitor@exemplu.ro", EMAIL: { send: async m => { sent = m; return { messageId: "x" }; } } };
  await MailApp.sendEmail({
    to: "a@exemplu.ro, b@exemplu.ro", subject: "🔴 picat", body: "text", htmlBody: "<b>html</b>", name: "Website Monitor",
    inlineImages: { wm_down: Utilities.newBlob(Utilities.base64Decode("iVBORw0KGgo="), "image/png", "wm_down.png") },
    attachments: [Utilities.newBlob("a;b", "text/csv", "istoric.csv")]
  });
  const inl = sent.attachments.find(a => a.disposition === "inline");
  const att = sent.attachments.find(a => a.disposition === "attachment");
  if (sent.to.length !== 2 || sent.html !== "<b>html</b>" || sent.from.name !== "Website Monitor" || inl.contentId !== "wm_down" || att.filename !== "istoric.csv") throw new Error(JSON.stringify(sent).slice(0, 300));
  RT.env = {};
  let refused = "";
  try { await MailApp.sendEmail({ to: "a@b.ro", subject: "x", body: "y" }); } catch (e) { refused = e.message; }
  if (!/send_email/.test(refused)) throw new Error("fără legătură trebuia refuzat clar");
  return "2 destinatari, 1 imagine inline (cid:wm_down), 1 atașament; fără legătură: refuz clar";
});

let failed = 0;
for (const [ok, name, d] of results) { if (!ok) failed++; console.log(`[${ok ? "PASS" : "FAIL"}] ${name}${d ? `\n        ${d}` : ""}`); }
console.log(`\n${results.length - failed}/${results.length} teste pe serviciile refăcute`);
process.exitCode = failed ? 1 : 0;
