// Verifică fiecare pachet de limbă față de engleză: chei, {parametri}, forme de plural.
"use strict";
const { loadInto } = require("./loader.js");
const sb = { Date, Math, JSON, Object, Array, String, Number, Boolean, Set, Map, Error, parseInt, isNaN, RegExp, console };
loadInto(sb, process.argv[2] || "src");
const packs = sb.WM_I18N;
const en = packs.en.strings;
const FORMS = { one_other: ["one", "other"], fr: ["one", "other"], ro: ["one", "few", "other"], pl: ["one", "few", "many"], east_slavic: ["one", "few", "many"], cs: ["one", "few", "other"] };
const params = s => (String(s).match(/\{\w+\}/g) || []).sort().join(",");
let problems = 0;
const report = [];
const LANGS = require("vm").runInContext("I18N_LANGS", sb);
for (const code of LANGS) {
  const p = packs[code];
  if (!p) { report.push(`${code}: MISSING PACK`); problems++; continue; }
  const need = FORMS[p.meta.plural];
  if (!need) { report.push(`${code}: unknown plural rule ${p.meta.plural}`); problems++; }
  const s = p.strings;
  const missing = Object.keys(en).filter(k => !(k in s));
  const extra = Object.keys(s).filter(k => !(k in en));
  const bad = [];
  for (const k of Object.keys(en)) {
    if (!(k in s)) continue;
    const a = en[k], b = s[k];
    if (typeof a === "object") {
      if (typeof b !== "object") { bad.push(`${k}: not plural`); continue; }
      for (const f of need || []) if (!(f in b)) bad.push(`${k}: no form "${f}"`);
      // O formă de plural poate omite {n} („unul dintre site-uri”), dar nu are voie să piardă alt parametru.
      const strip = x => x.split(",").filter(v => v && v !== "{n}").join(",");
      const pa = strip(params(a.other)), pb = Object.values(b).map(v => strip(params(v)));
      if (pb.some(x => x !== pa)) bad.push(`${k}: params ${pa} vs ${pb.join("|")}`);
    } else {
      if (typeof b !== "string" || !b.trim()) bad.push(`${k}: empty`);
      else if (params(a) !== params(b)) bad.push(`${k}: params "${params(a)}" vs "${params(b)}"`);
    }
  }
  problems += missing.length + extra.length + bad.length;
  report.push(`${code} (${p.meta.name}): ${Object.keys(s).length} keys, missing ${missing.length}, extra ${extra.length}, bad ${bad.length}` +
    (missing.length ? `\n   missing: ${missing.slice(0, 12).join(", ")}${missing.length > 12 ? " …" : ""}` : "") +
    (extra.length ? `\n   extra: ${extra.join(", ")}` : "") +
    (bad.length ? `\n   ${bad.slice(0, 12).join("\n   ")}` : ""));
}
console.log(report.join("\n"));
console.log(problems === 0 ? "\nI18N OK" : `\n${problems} problem(s)`);
process.exit(problems ? 1 : 0);
