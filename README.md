# Uqdah

Hackathon prototype of underwriting decision support for event cancellation insurance: it detects when a new application shares a supplier or venue with insured events, calculates the exposure, suggests mitigations, simulates them and supports the underwriter's decision. Live at https://uqdah.vercel.app

- `index.html` is the whole app (EN/AR, light/dark, no backend). `sw.js` adds offline use.
- `build.js` rebuilds the in-browser model files (`dist/ai/`) from pinned npm packages, copies the page and service worker, and checks every file's sha1. Vercel runs `node build.js` on every push. After changing `index.html` or `sw.js`, update its hash in `build.js`.
- `FEATURES.md` describes every feature, rule and measured result.
- `tests/`: labelled cases and test scripts (Playwright). After `node build.js`: `node tests/eval.js`, `node tests/calc.js`, `node tests/ui.js`.

Run locally (also works offline once prepared in Settings): `node build.js && node tests/serve.js dist 8080`, then open http://localhost:8080.

All data in the prototype is synthetic. Imported CSV data stays in the browser.

Pushes to `main` deploy automatically to Vercel.
