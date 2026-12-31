# Muhex POS

Offline-first, zero-dependency mobile retail Point of Sale (POS) and daily van-stock reconciliation PWA.

## Key Features
- **Fast Mobile POS**: Carton/piece (`cs.ps`) entry, quick cash checkout, split Cash/Bank/Credit payments, custom items, shop autocomplete, in-place card updates, and synchronized built-in numpad.
- **Direct Shop Calling**: One-tap call icon in **History** receipts and **Home → Unpaid Shops** whenever a shop name includes a phone number (ignoring `TIN`/`INV`/`ID`/`REF`/`ACC` numbers).
- **Daily Van-Stock Reconciliation**: Tracks Yesterday's Return (auto-pulled consistently across UI, Excel, CSV, Copy Report, and Auto-Fill), Today's Issue, Today's Return, POS Sold, and variance (`Short` / `Extra` / `OK` / `Check T.Iss`).
- **Native Excel (`.xlsx`) Export**: Pure offline OOXML `.xlsx` generator with formatted **Stock Report** (frozen headers, live formulas) and **Day Summary** sheets, plus formula-safe CSV fallback.
- **Inline-Editable Calculator**: Safe recursive-descent math parser (chained percentages, nested `√`, implicit multiplication, division-by-zero feedback), blinking cursor editing, history tape reload, and 30-step Undo.
- **Premium Multi-Theme UI**: Minimal outline SVG icon system, 4 surfaces (`Light`, `Warm`, `Dark`, `AMOLED`), 6 accent themes, frosted glass header/dock, spring motion with reduced-motion safety, and rolling KPI counters.
- **Dual Ethiopian + Gregorian Date Picker**: Toolbar day steppers (`‹` / `›`) plus a bottom-sheet calendar with `GC` / `EC` toggle, Pagume leap-year support, quick pills (`Today`, `Yesterday`, `Last Active`, `All Dates`), and color-coded activity dots.
- **Resilient Offline Storage**: Hybrid `localStorage` + IndexedDB (`MuhexPOS_Vault_DB`) persistence, undo safety snapshots, 7-day backup overdue reminder, JSON export/import, and built-in 18-check self-test (`runMuhexSelfTests()`).

## Development & Verification

Zero external packages are required — only Node.js `>=18`.

```bash
npm run build   # Rebuild single-file index.html from src/
npm run check   # Verify index.html matches src/
npm test        # Run sync, syntax, manifest, DOM, 18 self-tests & XLSX checks
```

GitHub Actions (`.github/workflows/ci.yml`) runs `npm test` automatically on every push and pull request to `main`.

## Project Structure

| Path | Description |
| :--- | :--- |
| `src/template.html` | HTML shell with `<!-- @styles -->`, `<!-- @app-js -->`, and `<!-- @include ... -->` markers |
| `src/styles/` | Ordered stylesheets (`00-base.css` through `95-date-picker.css`) |
| `src/js/` | Ordered app modules (`01-state.js`–`11-tests-and-init.js`, including `02b-ethiopian-calendar.js`, `06b-date-picker.js`, per-view `07a`–`07g`, and event binders `10a`–`10f`), plus `sw-register.js` and `keypad.js` |
| `scripts/build.js` | Zero-dependency bundler outputting single-file `index.html` |
| `scripts/test.js` | Standalone verification suite (build sync, syntax, manifest, DOM IDs, self-tests, `.xlsx` check) |
| `index.html` | Generated single-file PWA deployed to GitHub Pages |
| `sw.js` | Service worker (`muhex-pos-v15`): network-first HTML, stale-while-revalidate assets |
| `manifest.webmanifest` | PWA manifest with `any`, `maskable`, and `monochrome` icons |
| `icon-*.png` | App icons (`180`, `192`, `512`, `maskable-512`, `monochrome-512`) |
| `android/` | Kotlin WebView APK wrapper for **automatic Ethiopian bank SMS reading** (built via GitHub Actions `Build Android APK`) |

## Deploy to GitHub Pages
1. Keep all root deployment files (`index.html`, `manifest.webmanifest`, `sw.js`, `icon-180.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `icon-monochrome-512.png`, and `README.md`) in your repository root.
2. Open **Settings → Pages**, select **Deploy from a branch** (`main` / `/(root)`), and save.
3. Open your GitHub Pages URL on your phone and tap **Add to Home Screen** for full offline PWA mode.
