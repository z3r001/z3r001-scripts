// Paritatea celor 14 limbi + cheile folosite în cod (server și panou) care nu există în engleză.
const fs = require("fs");
const { createSim } = require("./gas-sim");
const sim = createSim("dist/Code.gs");
const packs = sim.eval("globalThis.WM_I18N");
const en = packs.en.strings;
const enKeys = Object.keys(en);
const placeholders = s => (typeof s === "string" ? s : Object.values(s).join(" ")).match(/\{\w+\}/g) || [];
const pluralForms = { one_other: ["one", "other"], fr: ["one", "other"], ro: ["one", "few", "other"], pl: ["one", "few", "many"], east_slavic: ["one", "few", "many"], cs: ["one", "few", "other"] };
let problems = 0;
for (const [code, p] of Object.entries(packs)) {
  const keys = Object.keys(p.strings);
  const missing = enKeys.filter(k => !(k in p.strings));
  const extra = keys.filter(k => !(k in en));
  const badParams = [];
  const badPlural = [];
  for (const k of enKeys) {
    if (!(k in p.strings)) continue;
    const a = new Set(placeholders(en[k])); const b = new Set(placeholders(p.strings[k]));
    const miss = [...a].filter(x => !b.has(x)); const add = [...b].filter(x => !a.has(x));
    if (miss.length || add.length) badParams.push(`${k} (-${miss.join(",")} +${add.join(",")})`);
    if (typeof en[k] === "object") {
      const need = pluralForms[p.meta.plural] || ["one", "other"];
      const v = p.strings[k];
      if (typeof v !== "object" || need.some(f => !(f in v))) badPlural.push(k);
    }
  }
  if (missing.length || extra.length || badParams.length || badPlural.length) {
    problems++;
    console.log(`[${code}] lipsă=${missing.length} în plus=${extra.length} parametri=${badParams.length} plural=${badPlural.length}`);
    if (missing.length) console.log("   lipsă:", missing.slice(0, 12).join(", "));
    if (extra.length) console.log("   în plus:", extra.slice(0, 12).join(", "));
    if (badParams.length) console.log("   parametri:", badParams.slice(0, 8).join(" | "));
    if (badPlural.length) console.log("   plural:", badPlural.slice(0, 8).join(", "));
  }
}
// Chei literale folosite în cod.
const code = fs.readFileSync("dist/Code.gs", "utf8").split("// ===== i18n/")[0] + fs.readFileSync("dist/Index.html", "utf8");
const used = new Set();
for (const m of code.matchAll(/\b(?:t|tHtml|setKey)\(\s*(?:[\w.]+\s*,\s*)?"([a-zA-Z][\w.]*\.[\w.]+)"/g)) used.add(m[1]);
for (const m of code.matchAll(/data-i18n(?:-[a-z]+)?="([\w.]+)"/g)) used.add(m[1]);
const unknown = [...used].filter(k => !(k in en));
console.log(`chei literale folosite: ${used.size}; inexistente în en: ${unknown.length}`);
if (unknown.length) console.log("   ", unknown.join(", "));
console.log(problems === 0 && unknown.length === 0 ? "I18N: PASS" : "I18N: FAIL");
