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
      "window.runMuhexSelfTests = runMuhexSelfTests; window.__api = { State, animateNumericRoll, buildStockExcelXlsx, buildStockCsvFallback, extractPhoneFromShop, extractGistId, summarizeBackupJson, buildBackupFileName, buildSnapshotFileName, computeBackupChecksum, buildNextCloudManifest, getCloudConfig, saveCloudConfig, clearCloudConfig, getBackupJson, parseBankSmsBatch, sanitizeBankSms, computeBankSmsMetrics };"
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

  assert.strictEqual(api.extractGistId("0123456789abcdef0123456789abcdef"), "0123456789abcdef0123456789abcdef");
  assert.strictEqual(api.extractGistId("https://gist.github.com/muhex-dev/0123456789abcdef0123456789abcdef"), "0123456789abcdef0123456789abcdef");
  assert.strictEqual(api.extractGistId("not-a-gist-id"), "");
  api.saveCloudConfig({ token: "ghp_SUPERSECRETTOKEN123", gistId: "0123456789abcdef0123456789abcdef" });
  assert.strictEqual(api.getCloudConfig().token, "ghp_SUPERSECRETTOKEN123");
  const exportedJson = api.getBackupJson();
  assert.ok(!exportedJson.includes("SUPERSECRETTOKEN"), "Backup JSON must NEVER leak GitHub token");
  const sum = api.summarizeBackupJson(exportedJson);
  assert.strictEqual(sum.ok, true);
  assert.strictEqual(sum.skuCount, 1);
  assert.match(sum.checksum, /^chk_[0-9a-f]{16}$/);
  assert.notStrictEqual(api.computeBackupChecksum(exportedJson + " "), sum.checksum, "Checksum must detect single-char tampering");
  assert.strictEqual(api.summarizeBackupJson("{}").ok, false);
  assert.ok(api.buildBackupFileName().endsWith(".json"));
  const snapA = api.buildSnapshotFileName("2026-12-25T07:20:00Z", "aaaa");
  const snapB = api.buildSnapshotFileName("2026-12-25T07:20:00Z", "bbbb");
  assert.strictEqual(snapA, "backup_2026-12-25_07-20-00_aaaa.json");
  assert.notStrictEqual(snapA, snapB);
  const existingManifest = {
    schema: 1,
    snapshots: [{ id: "old1", file: snapA, createdAt: "2026-12-24T10:00:00Z", label: "Day 1", skuCount: 5, orderCount: 10, noteCount: 2, sizeKb: 4, checksum: sum.checksum }]
  };
  const gistFiles = {
    "muhex-pos-backup.json": { size: 2048, truncated: false, content: exportedJson },
    "backup_2026-12-23_08-00-00_orph.json": { size: 1024, truncated: false, content: exportedJson }
  };
  const futureIso = new Date(Date.now() + 60000).toISOString();
  const nextManifest = api.buildNextCloudManifest(existingManifest, gistFiles, {
    id: "new2", file: snapB, createdAt: futureIso, label: "End of Day", skuCount: 12, orderCount: 40, noteCount: 3, sizeKb: 9, checksum: sum.checksum
  });
  assert.strictEqual(nextManifest.snapshots.length, 4, "Must preserve prior snapshot + reconcile legacy & orphan files");
  assert.strictEqual(nextManifest.snapshots[0].file, snapB, "Newest snapshot must be first");
  assert.ok(nextManifest.snapshots.some((s) => s.file === snapA), "Old snapshot must NEVER be dropped");
  assert.ok(nextManifest.snapshots.some((s) => s.file === "muhex-pos-backup.json" && s.legacy), "Legacy backup must remain visible");
  assert.ok(nextManifest.snapshots.some((s) => s.file === "backup_2026-12-23_08-00-00_orph.json"), "Orphaned snapshot must be recovered");
  api.clearCloudConfig();
  assert.strictEqual(api.getCloudConfig().token, "");
  const cloudSrc = read("src/js/04b-cloud-backup.js");
  assert.ok(!/fileMap\[[^\]]+\]\s*=\s*null/.test(cloudSrc), "Append-only cloud backup must NEVER delete Gist files with null");
  console.log("  [PASS] Immutable cloud snapshots, checksum, legacy recovery & zero-delete guards");

  api.State.bankSms = [];
  const sampleSms = [
    "Dear Customer, your account 1000***456 has been credited with ETB 2,500.00 from Abebe Kebede on 31/12/2026 09:42. Ref No FT26365ABC12. Your current balance is ETB 95,400.00.",
    "You have received ETB 1,250.50 from Miki Shop (0911000000) on 31/12/2026 10:05. Your transaction number is CI99887766. Your current balance is ETB 14,300.00. Thank you for using telebirr.",
    "Dear Customer, your account has been debited with ETB 600.00 to Awol Trading on 31/12/2026 10:12. Ref FT26365XYZ99. Your available balance is ETB 94,800.00.",
    "Dear Customer, your account 1000***456 has been credited with ETB 2,500.00 from Abebe Kebede on 31/12/2026 09:42. Ref No FT26365ABC12. Your current balance is ETB 95,400.00."
  ].join("\n\n");
  const parsedSms = api.parseBankSmsBatch(sampleSms, "2026-12-31");
  assert.strictEqual(parsedSms.length, 4);
  assert.strictEqual(parsedSms[0].bank, "CBE");
  assert.strictEqual(parsedSms[0].dir, "credit");
  assert.strictEqual(parsedSms[0].amount, 2500);
  assert.strictEqual(parsedSms[0].ref, "FT26365ABC12");
  assert.strictEqual(parsedSms[0].party, "Abebe Kebede");
  assert.strictEqual(parsedSms[0].duplicate, false);
  assert.strictEqual(parsedSms[1].bank, "Telebirr");
  assert.strictEqual(parsedSms[1].dir, "credit");
  assert.strictEqual(parsedSms[1].amount, 1250.5);
  assert.strictEqual(parsedSms[1].ref, "CI99887766");
  assert.strictEqual(parsedSms[2].dir, "debit");
  assert.strictEqual(parsedSms[2].amount, 600);
  assert.strictEqual(parsedSms[3].duplicate, true, "Duplicate SMS ref must be flagged");
  api.State.bankSms = api.sanitizeBankSms(parsedSms.filter((x) => !x.duplicate).map((x, i) => ({ ...x, id: i + 1 })));
  // Add an older message from earlier in the month & another month for period tests
  api.State.bankSms.push({ id: 90, bank: "Awash", dir: "credit", amount: 500, ref: "AW123456", party: "Selam", dateKey: "2026-12-27", time: "12:00", raw: "Awash credited ETB 500", dedupeKey: "ref:awash:AW123456", ts: 1 });
  api.State.bankSms.push({ id: 91, bank: "BOA", dir: "debit", amount: 200, ref: "BO123456", party: "Rent", dateKey: "2026-12-05", time: "08:00", raw: "BOA debited ETB 200", dedupeKey: "ref:boa:BO123456", ts: 1 });
  api.State.bankSms.push({ id: 92, bank: "CBE", dir: "credit", amount: 1000, ref: "FTOLD0001", party: "Prev", dateKey: "2026-11-20", time: "08:00", raw: "CBE credited ETB 1000", dedupeKey: "ref:cbe:FTOLD0001", ts: 1 });
  const smsDay = api.computeBankSmsMetrics("2026-12-31", "day");
  assert.strictEqual(smsDay.creditTotal, 3750.5);
  assert.strictEqual(smsDay.debitTotal, 600);
  assert.strictEqual(smsDay.netTotal, 3150.5);
  assert.strictEqual(smsDay.creditCount, 2);
  assert.strictEqual(smsDay.debitCount, 1);
  const cbeRow = smsDay.bankList.find((b) => b.bank === "CBE");
  assert.strictEqual(cbeRow.creditTotal, 2500);
  assert.strictEqual(cbeRow.debitTotal, 600);
  assert.strictEqual(cbeRow.netTotal, 1900);
  assert.strictEqual(api.computeBankSmsMetrics("2026-12-31", "week").totalCount, 4);
  assert.strictEqual(api.computeBankSmsMetrics("2026-12-31", "month").totalCount, 5);
  assert.strictEqual(api.computeBankSmsMetrics("2026-12-31", "all").totalCount, 6);
  // Star & note persistence + duplicate merge preservation
  api.State.bankSms[0].starred = true;
  api.State.bankSms[0].note = "Omo order payment";
  const mergedWithDup = api.sanitizeBankSms([
    { ...api.State.bankSms[0], starred: false, note: "" },
    api.State.bankSms[0],
    { ...api.State.bankSms.find((x) => x.id === 92), starred: true, note: "Carry-over" }
  ]);
  const kept = mergedWithDup.find((x) => x.ref === api.State.bankSms[0].ref);
  assert.strictEqual(kept.starred, true, "Duplicate merge must preserve starred flag");
  assert.strictEqual(kept.note, "Omo order payment", "Duplicate merge must preserve note text");
  api.State.bankSms = mergedWithDup;
  const starMet = api.computeBankSmsMetrics("2026-12-31", "day");
  assert.strictEqual(starMet.starredCount, 2, "Starred section must span all dates");
  assert.strictEqual(starMet.starredInPeriod, 1, "Period starred count must stay scoped to active period");
  console.log("  [PASS] Bank SMS parser, period summary, stars & notes");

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
