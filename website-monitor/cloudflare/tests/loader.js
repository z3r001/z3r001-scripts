// Încarcă modulele .gs ca scripturi separate în același context global, exact ca Apps Script:
// fiecare fișier e un script, constantele top-level sunt vizibile între fișiere, ordinea e cea din proiect.
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

function listGs(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listGs(p));
    else if (e.name.endsWith(".gs")) out.push(p);
  }
  return out.sort();
}

function shuffle(arr, seed) {
  const a = arr.slice();
  let x = seed || 1;
  for (let i = a.length - 1; i > 0; i--) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    const j = x % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** srcDir: folderul cu module; seed: 0 = ordine alfabetică, altfel amestecată determinist. */
function loadInto(sandbox, srcDir, seed = 0) {
  vm.createContext(sandbox);
  sandbox.globalThis = sandbox;
  const files = seed ? shuffle(listGs(srcDir), seed) : listGs(srcDir);
  for (const f of files) {
    vm.runInContext(fs.readFileSync(f, "utf8"), sandbox, { filename: path.relative(srcDir, f) });
  }
  return files;
}

module.exports = { loadInto, listGs };
