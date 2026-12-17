# Architecture

## Overview

```
Google Sheets (published CSVs)
        │  HTTPS, every ≤15 min
        ▼
┌───────────────────────────┐
│ server/index.js (Bun)     │  fetch + parse + cache
│  · /api/data              │  ──► .cache/sheets.json (disk)
│  · /api/refresh           │
│  · static: public/ + lib/ │
└───────────┬───────────────┘
            │  JSON over HTTP (LAN)
            ▼
┌───────────────────────────┐
│ Phone browser (Chrome)    │
│  · sw.js (app shell +     │
│    stale-while-revalidate)│
│  · js/views/* (6 tabs)    │
│  · lib/calc.js (pure)     │
└───────────────────────────┘
```

## Modules

| Path | Role |
|------|------|
| `lib/config.js` | Pure data: sheet URLs, category metadata, envelope scheme, Pali classification rules, floor. Runs everywhere. |
| `lib/csv.js` | Dependency-free CSV parser (quotes, escaped quotes, CRLF, BOM). Server + tests. |
| `lib/calc.js` | All calculation logic: cleaning, date normalization, semaphore, envelopes, leak detection, cushions, classification, events. Pure; the Kotlin-portability layer. |
| `server/index.js` | Bun HTTP server: static serving, `/api/data`, `/api/refresh`, `/api/health`, disk+memory cache, LAN IP listing. |
| `public/` | PWA shell: `index.html`, `manifest.webmanifest`, `sw.js`, `css/`, `js/`, `icons/`. |
| `public/js/app.js` | Entry: tabs, hash routing, load/save settings, SW registration, status/banner. |
| `public/js/views/*.js` | One module per tab. Views import `lib/` directly (served at `/lib/...`). |
| `public/js/vendor/chart.umd.js` | Chart.js v4 vendored (MIT). Loaded lazily by `charts.js`. |
| `scripts/make-icons.js` | Regenerates the PNG icons (own rasterizer + node:zlib). |
| `tests/*.test.js` | `bun test` suite for csv/calc. |

## Data flow

1. Phone opens `/` → app shell loads → `/api/data` request.
2. Server: if the in-memory/disk cache is < 15 min old, serve it; otherwise
   fetch all three sheets in parallel (15 s timeout, one retry), parse and
   normalize, write `.cache/sheets.json`, serve.
3. On fetch failure with a cache present: serve the cache with
   `stale: true` + error message.
4. Client renders views from the JSON; all analysis runs client-side in
   `lib/calc.js`.
5. Service worker: `/api/data` = stale-while-revalidate; `/api/refresh`
   = network-first (its success response is also stored under `/api/data`);
   everything else = cache-first from the precached shell.

## Caching layers

| Layer | What | When |
|-------|------|------|
| Server memory + `.cache/sheets.json` | Parsed JSON | 15-min TTL; fallback on failure |
| Service worker cache | App shell + last `/api/data` | Precached on install; updated on every successful fetch |
| localStorage | Settings (envelope overrides, leak exclusions) | Per device, immediate |

## Date semantics

Sheet timestamps are normalized to timezone-free CR wall-time strings
(`YYYY-MM-DDTHH:mm`) in `lib/calc.js`. No `Date` is constructed from sheet
data, so grouping/formatting is identical everywhere. Only "now"-based
helpers use the device clock. See `docs/logic.md` §3.

## Error handling

- Server: fetch errors → stale cache + `error` field; no cache → 500 JSON.
- Client: banner with the message; views keep rendering whatever data exists.
- Charts are optional: if Chart.js fails to load, the numbers remain.

## Security

- Static path traversal guarded (`safeJoin` + URL normalization).
- No secrets in the repo (`.env` ignored, none used).
- LAN-only by design; no auth — do not expose the port to the internet.

## Portability to Kotlin (future)

- `lib/calc.js` is dependency-free pure JavaScript with a small, documented
  API — port function-by-function to Kotlin.
- The server's output schema (`fetchedAt`, `raw[]`, `calculos{}`, `pali[]`)
  is the contract a native app would consume (or re-fetch directly, since
  the sheets are CORS-friendly published CSVs).
- Keep `lib/config.js` as the single place for business rules so any port
  starts from the same defaults.

## Deployment options (future)

- **Today**: local Bun server + Chrome flag (documented in README).
- **Later**: the same `public/` folder is static — it could be hosted behind
  HTTPS (e.g. a private tunnel with a token) with the server acting only as
  the data proxy; or a static host + client-side CSV fetch, trading the
  server-side cache for direct Google access.
