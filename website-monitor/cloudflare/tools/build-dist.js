// Construiește varianta „copy-paste”: un singur Code.gs + un singur Index.html.
// Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)
//
// Pentru cine nu vrea clasp: lipești două fișiere în editorul Apps Script și gata.
// Sursa adevărată rămâne src/ (modulară); dist/ se regenerează, nu se editează de mână.
// Folosire: node tools/build-dist.js
"use strict";
const fs = require("fs");
const path = require("path");
const { listGs } = require("../tests/loader");

const ROOT = path.join(__dirname, "..");
const SRC = path.join(ROOT, "src");
const DIST = path.join(ROOT, "dist");
fs.mkdirSync(DIST, { recursive: true });

const files = listGs(SRC);
const banner = [
  "/**",
  " * Website Monitor v" + /APP_VERSION = "([^"]+)"/.exec(fs.readFileSync(path.join(SRC, "00_Config.gs"), "utf8"))[1] + " — build într-un singur fișier",
  " * Autor: Călin Cătălin Alexandru (tulceni.ro | c4talin+github.io@googlemail.com)",
  " * Generat din src/ de tools/build-dist.js. Pentru modificări editează modulele din src/.",
  " */",
  ""
].join("\n");
const code = banner + files.map(f => `// ===== ${path.relative(SRC, f)} =====\n${fs.readFileSync(f, "utf8").trimEnd()}\n`).join("\n");
fs.writeFileSync(path.join(DIST, "Code.gs"), code);

// Index.html: include-urile se rezolvă acum; scriptlet-urile cu date (lang, bootJson) rămân pentru server.
let html = fs.readFileSync(path.join(SRC, "Index.html"), "utf8");
html = html.replace(/<\?!= include\('([^']+)'\); \?>/g, (m, f) => fs.readFileSync(path.join(SRC, f + ".html"), "utf8").trimEnd());
fs.writeFileSync(path.join(DIST, "Index.html"), html);
fs.copyFileSync(path.join(SRC, "appsscript.json"), path.join(DIST, "appsscript.json"));
// Pagina de setări rapide (?page=settings) e un fișier HTML de sine stătător, fără include-uri.
fs.copyFileSync(path.join(SRC, "Settings.html"), path.join(DIST, "Settings.html"));

console.log(`dist/Code.gs: ${files.length} module, ${code.split("\n").length} linii`);
console.log(`dist/Index.html: ${html.split("\n").length} linii`);
