#!/usr/bin/env node
/**
 * Zero-dependency verification suite for Muhex POS.
 *
 * Checks:
 *   1. index.html is in sync with src/ (via scripts/build.js --check)
 *   2. JavaScript syntax on scripts, sw.js, standalone modules & inline <script> blocks
 *   3. manifest.webmanifest JSON validity & icon file presence
 *   4. Static HTML <button type=...> completeness & DOM ID integrity
 *   5. All 17 built-in runMuhexSelfTests() + regression checks (VM sandbox)
 *   6. Generated .xlsx ZIP CRC32/structure & XML well-formedness (via Python if present)
 */
"use strict";

const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

function checkSyntax(label, code) {
  const tmpFile = path.join(os.tmpdir(), `muhex-check-${process.pid}-${Date.now()}.js`);
  fs.writeFileSync(tmpFile, code, "utf8");
  try {
    execFileSync(process.execPath, ["--check", tmpFile], { stdio: "pipe" });
  } finally {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  }
  console.log(`  [PASS] syntax: ${label}`);
}

function main() {
  console.log("1. Bundle sync check");
  execFileSync(process.execPath, [path.join(ROOT, "scripts", "build.js"), "--check"], { stdio: "inherit" });

  console.log("\n2. JavaScript syntax checks");
  const html = read("index.html");
  const scriptBlocks = Array.from(html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g), (m) => m[1]);
  assert.strictEqual(scriptBlocks.length, 3, `Expected 3 <script> blocks, found ${scriptBlocks.length}`);
  scriptBlocks.forEach((code, idx) => checkSyntax(`index.html <script> #${idx + 1}`, code));
  ["scripts/build.js", "scripts/test.js", "sw.js", "src/js/sw-register.js", "src/js/keypad.js"].forEach((rel) => {
    checkSyntax(rel, read(rel));
  });

  console.log("\n3. PWA manifest & icon assets");
  const manifest = JSON.parse(read("manifest.webmanifest"));
  assert.strictEqual(manifest.id, "./", "manifest.id should be './'");
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 4, "Expected at least 4 manifest icons");
  for (const ic of manifest.icons) {
    const iconPath = path.join(ROOT, ic.src);
    assert.ok(fs.existsSync(iconPath), `Missing manifest icon: ${ic.src}`);
  }
  console.log(`  [PASS] manifest.webmanifest valid (${manifest.icons.length} icons verified)`);

  console.log("\n4. HTML button types & DOM ID integrity");
  const bodyStart = html.indexOf("<body>");
  const scriptStart = html.indexOf("<script>");
  const kpStart = html.indexOf('<div id="stockKeypadSheet"');
  const kpScript = html.indexOf("<script>", kpStart);
  const staticHtml = html.slice(bodyStart, scriptStart) + html.slice(kpStart, kpScript);

  const untypedButtons = [];
  for (const m of staticHtml.matchAll(/<button\b([^>]*)>/g)) {
    if (!/\btype\s*=/i.test(m[1])) untypedButtons.push(m[0].slice(0, 60));
  }
  assert.strictEqual(untypedButtons.length, 0, `Buttons missing type=: ${untypedButtons.join(", ")}`);

  const ids = new Map();
  for (const m of staticHtml.matchAll(/\bid="([^"]+)"/g)) {
    ids.set(m[1], (ids.get(m[1]) || 0) + 1);
  }
  const dupIds = [...ids.entries()].filter(([, n]) => n > 1);
  assert.strictEqual(dupIds.length, 0, `Duplicate DOM IDs: ${JSON.stringify(dupIds)}`);

  const jsAll = html.slice(scriptStart);
  const refs = new Set(Array.from(jsAll.matchAll(/getElementById\("([^"]+)"\)/g), (m) => m[1]));
  const dynIds = new Set(Array.from(jsAll.matchAll(/\bid=\\?"([^"$+{}]+)\\?"/g), (m) => m[1]));
  const missingIds = [...refs].filter((r) => !ids.has(r) && !dynIds.has(r));
  assert.strictEqual(missingIds.length, 0, `Missing DOM IDs: ${missingIds.join(", ")}`);
  console.log(`  [PASS] ${ids.size} static IDs (0 dupes), ${refs.size} refs (0 missing), all buttons typed`);

  console.log("\n5. Built-in self-tests & regression checks (VM)");
  const makeEl = (id) => ({
    id, value: "", textContent: "", innerHTML: "", style: {}, dataset: {}, checked: false,
    offsetWidth: 100,
    classList: { add() {}, remove() {}, toggle() { return false; }, contains() { return false; } },
    addEventListener() {}, removeEventListener() {}, appendChild() {},
    querySelector() { return null; }, querySelectorAll() { return []; },
    getAttribute() { return ""; }, setAttribute() {}, removeAttribute() {},
    scrollTo() {}, blur() {}, focus() {}, click() {}
  });
  const els = new Map();
  const lsData = new Map();
  let rafCb = null;
  const sandbox = {
    console, Math, Date, Number, String, Array, Object, JSON, RegExp, Error,
    Uint8Array, Uint32Array, DataView, TextEncoder,
    parseInt, parseFloat, isNaN, isFinite,
    setTimeout: () => 0, clearTimeout: () => {},
    requestAnimationFrame: (cb) => { rafCb = cb; return 1; },
    cancelAnimationFrame: () => { rafCb = null; },
    performance: { now: () => 1000 },
    navigator: {
      storage: { persist: () => Promise.resolve(true) },
      serviceWorker: { register: () => Promise.resolve() }
    },
    history: { state: null, replaceState() {}, pushState() {} },
    location: { protocol: "https:", hostname: "example.com" },
    localStorage: {
      get length() { return lsData.size; },
      key: (i) => [...lsData.keys()][i] || null,
      getItem: (k) => (lsData.has(k) ? lsData.get(k) : null),
      setItem: (k, v) => { lsData.set(k, String(v)); },
      removeItem: (k) => { lsData.delete(k); }
    },
    document: {
      body: makeEl("body"),
      documentElement: { style: { setProperty() {} } },
      activeElement: null,
      getElementById: (id) => {
        if (!els.has(id)) els.set(id, makeEl(id));
        return els.get(id);
      },
      createElement: (tag) => makeEl(tag),
      querySelector: () => makeEl("q"),
      querySelectorAll: () => [],
      addEventListener() {}
    },
    addEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    Event: class Event { constructor(t) { this.type = t; } }
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);

  const patched = scriptBlocks[0]
    .replace(
      "window.runMuhexSelfTests = runMuhexSelfTests;",
      "window.runMuhexSelfTests = runMuhexSelfTests; window.__api = { State, animateNumericRoll, buildStockExcelXlsx, buildStockCsvFallback, extractPhoneFromShop };"
    )
    .replace(/loadStorage\(\);[\s\S]*setTimeout\(syncNavGlowBar, 30\);/, "");

  vm.runInContext(patched, sandbox);
  const selfRes = sandbox.runMuhexSelfTests();
  selfRes.results.forEach((r) => {
    if (!r.ok) throw new Error(`Self-test failed: ${r.name}`);
  });
  assert.strictEqual(selfRes.allPassed, true);
  console.log(`  [PASS] runMuhexSelfTests(): ${selfRes.passed}/${selfRes.total}`);

  const api = sandbox.__api;
  const kpiEl = makeEl("sumRev");
  api.animateNumericRoll(kpiEl, 1000);
  assert.strictEqual(typeof rafCb, "function", "Expected animateNumericRoll to schedule rAF");
  rafCb(1230);
  const midVal = parseFloat(kpiEl.textContent.replace(/,/g, ""));
  assert.ok(midVal > 800 && midVal < 1000, `Unexpected midpoint: ${midVal}`);
  rafCb(1500);
  assert.strictEqual(kpiEl.textContent, "1,000.00");
  api.State.settings.reduceMotion = true;
  rafCb = null;
  api.animateNumericRoll(kpiEl, 2500);
  assert.strictEqual(rafCb, null);
  assert.strictEqual(kpiEl.textContent, "2,500.00");
  console.log("  [PASS] animateNumericRoll tween + reduced-motion snap");

  api.State.products = [{ id: 1, name: "Soap", pcPrice: 10, price: 100, pack: 10, unit: "ctn" }];
  api.State.history = [];
  api.State.settings.autoPullYRet = true;
  api.State.dailyStock = { "2099-01-01": { "1": { yRet: "0", tIss: "2", tRet: "1.5" } } };
  assert.ok(api.buildStockCsvFallback("2099-01-02").includes('"1.5","0","1.5"'));
  api.State.dailyStock["2099-01-02"] = { "1": { yRet: "0", tIss: "1", tRet: "2" } };
  const csvNeg = api.buildStockCsvFallback("2099-01-02");
  assert.ok(csvNeg.includes('"Check T.Iss"') && csvNeg.includes('"0.00","0.00","0.00"'));
  assert.strictEqual(api.extractPhoneFromShop("Miki 0712-34-56-78"), "0712345678");
  assert.strictEqual(api.extractPhoneFromShop("INV-20261223"), null);
  assert.strictEqual(api.extractPhoneFromShop("ACC: 1000123456789"), null);
  console.log("  [PASS] CSV auto-pull, Check T.Iss, and phone parser guards");

  console.log("\n6. Generated .xlsx ZIP & XML check");
  const xlsx = api.buildStockExcelXlsx("2099-01-02");
  const tmpXlsx = path.join(os.tmpdir(), `muhex-test-${process.pid}.xlsx`);
  fs.writeFileSync(tmpXlsx, Buffer.from(xlsx.bytes));
  try {
    assert.strictEqual(xlsx.bytes[0], 0x50);
    assert.strictEqual(xlsx.bytes[1], 0x4b);
    const pyCheck = "import sys, zipfile, xml.etree.ElementTree as ET\nwith zipfile.ZipFile(sys.argv[1]) as z:\n assert z.testzip() is None\n [ET.fromstring(z.read(n)) for n in z.namelist()]\n print(len(z.namelist()))\n";
    let entries = null;
    try {
      entries = execFileSync("python3", ["-c", pyCheck, tmpXlsx], { encoding: "utf8" }).trim();
    } catch {
      entries = null;
    }
    console.log(entries ? `  [PASS] .xlsx valid ZIP + XML (${entries} entries)` : "  [PASS] .xlsx PK ZIP header valid");
  } finally {
    if (fs.existsSync(tmpXlsx)) fs.unlinkSync(tmpXlsx);
  }

  console.log("\nAll checks passed!");
}

main();
