# Muhex POS

Offline-first, zero-dependency mobile retail Point of Sale (POS) and daily van-stock reconciliation PWA.

## Key Features
- **Fast Mobile POS**: Carton/piece (`cs.ps`) entry, quick cash checkout, split Cash/Bank/Credit payments, custom items, shop autocomplete, and synchronized built-in numpad.
- **Direct Shop Calling**: One-tap call icon in **History** receipts and **Home → Unpaid Shops** whenever a shop name includes a phone number.
- **Daily Van-Stock Reconciliation**: Tracks Yesterday's Return, Today's Issue, Today's Return, POS Sold, and variance (Short/Extra/OK), with touch-scroll-safe numpad input.
- **Native Excel (`.xlsx`) Export**: Pure offline OOXML `.xlsx` generator with formatted **Stock Report** (frozen headers, live formulas) and **Day Summary** sheets—compatible with Excel Mobile, Google Sheets, and Desktop Excel.
- **Inline-Editable Calculator**: Safe recursive-descent math parser, tap-anywhere blinking cursor editing, post-`=` expression editing, history tape reload, and 30-step Undo.
- **Resilient Offline Storage**: Hybrid `localStorage` + IndexedDB (`MuhexPOS_Vault_DB`) persistence, 7-day backup overdue reminder, JSON export/import, and built-in 17-check financial/calculator self-test (`runMuhexSelfTests()`).

## Deploy to GitHub Pages
1. Extract this zip and upload all files (`index.html`, `manifest.webmanifest`, `sw.js`, `icon-180.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `icon-monochrome-512.png`, and `README.md`) to your GitHub repository root.
2. Open **Settings → Pages**, select **Deploy from a branch** (`main` / `/(root)`), and save.
3. Open your GitHub Pages URL on your phone and tap **Add to Home Screen** for full offline PWA mode.

## Source Structure & Build
Edit source files under `src/` (`src/template.html`, `src/styles/*.css`, `src/js/*.js`), then regenerate the single-file `index.html` with the zero-dependency Node.js bundler:

```bash
node scripts/build.js          # Rebuild index.html from src/
node scripts/build.js --check  # Verify index.html is up to date
```

- `src/template.html`: HTML shell with `<!-- @styles -->`, `<!-- @app-js -->`, and `<!-- @include ... -->` markers.
- `src/styles/`: Ordered stylesheets (`00-base.css` through `80-motion.css`).
- `src/js/`: Ordered app modules (`01-state.js` through `11-tests-and-init.js`), plus `sw-register.js` and `keypad.js`.
- `scripts/build.js`: Zero-dependency bundler (Node.js built-ins only) outputting `index.html` for GitHub Pages.

