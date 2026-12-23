#!/usr/bin/env node
/**
 * Tiny zero-dependency single-file bundler for Muhex POS.
 *
 * Reads src/template.html, inlines sorted src/styles/*.css and src/js/NN-*.js
 * modules plus explicit <!-- @include ... --> files, and writes index.html.
 *
 * Usage:
 *   node scripts/build.js          # Rebuild index.html
 *   node scripts/build.js --check  # Exit non-zero if index.html is out of sync
 */
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const TEMPLATE_PATH = path.join(ROOT, "src", "template.html");
const STYLES_DIR = path.join(ROOT, "src", "styles");
const JS_DIR = path.join(ROOT, "src", "js");
const OUT_PATH = path.join(ROOT, "index.html");

function readDirSorted(dir, filterFn) {
  return fs
    .readdirSync(dir)
    .filter(filterFn)
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
}

function buildHtml() {
  const cssFiles = readDirSorted(STYLES_DIR, (f) => f.endsWith(".css"));
  const appJsFiles = readDirSorted(JS_DIR, (f) => /^\d{2}[a-z]?-.*\.js$/.test(f));

  if (cssFiles.length === 0) throw new Error("No CSS files found in src/styles/");
  if (appJsFiles.length === 0) throw new Error("No app JS modules found in src/js/");

  const stylesBundle = cssFiles
    .map((f) => fs.readFileSync(path.join(STYLES_DIR, f), "utf8"))
    .join("");

  const appJsBundle = appJsFiles
    .map((f) => fs.readFileSync(path.join(JS_DIR, f), "utf8"))
    .join("");

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const swSrc = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  const swMatch = swSrc.match(/CACHE_NAME\s*=\s*['"][^'"]*-(v\d+)['"]/);
  const appVersion = String(pkg.version || "1.0.0");
  const swVersion = swMatch ? swMatch[1] : "v1";

  let html = fs.readFileSync(TEMPLATE_PATH, "utf8");

  html = html.replace("<!-- @styles -->\n", () => stylesBundle);
  html = html.replace("<!-- @app-js -->\n", () => appJsBundle);
  html = html.replace(/<!-- @include ([^\s]+) -->\n/g, (_, relPath) => {
    const absPath = path.resolve(ROOT, relPath);
    if (!absPath.startsWith(ROOT + path.sep)) {
      throw new Error("Disallowed include path outside repo: " + relPath);
    }
    return fs.readFileSync(absPath, "utf8");
  });
  html = html.replaceAll("<!-- @app-version -->", appVersion);
  html = html.replaceAll("<!-- @sw-version -->", swVersion);

  if (/<!-- @(?:styles|app-js|include\b|app-version|sw-version)/.test(html)) {
    throw new Error("Unresolved bundle marker remained in output HTML");
  }

  return { html, cssCount: cssFiles.length, jsCount: appJsFiles.length, appVersion, swVersion };
}

const checkOnly = process.argv.includes("--check");
const { html, cssCount, jsCount } = buildHtml();

if (checkOnly) {
  const existing = fs.existsSync(OUT_PATH) ? fs.readFileSync(OUT_PATH, "utf8") : "";
  if (existing !== html) {
    console.error("index.html is out of sync with src/. Run: node scripts/build.js");
    process.exit(1);
  }
  console.log(`OK: index.html matches src/ (${cssCount} CSS, ${jsCount} app JS, ${(Buffer.byteLength(html) / 1024).toFixed(1)} KB).`);
} else {
  fs.writeFileSync(OUT_PATH, html, "utf8");
  console.log(`Built index.html from ${cssCount} CSS + ${jsCount} app JS modules (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB).`);
}
