# Requirements — Gastos PWA

## Purpose

Gastos is a **personal reference wallet** for Andrés (Costa Rica). It is a
**viewer-only** Progressive Web App: it reads three published Google Sheets CSV
exports, analyzes the expense data, and presents budgets, trends and envelope
progress. It performs **no payments, no writes and no bank integrations** —
all data is entered manually in the Google Sheets and the app only reads it.

The app runs **locally**: a Bun server on the home PC serves the PWA to an
Android phone on the same Wi-Fi network, where it can be pinned to the home
screen with Chrome.

## Users

- **Andrés** — the only user. Analyzes spending, tracks envelope budgets,
  reviews grocery receipts and outing timelines on his phone.
- **His mother (Mari)** — her spending is part of the data (persona `Mari`,
  `Medico`, `Casa`), but she does not operate the app.

## Language convention

- **English** for the UI shell (tabs Today/Categories/Events/Settings,
  buttons, notes), docs, code, comments, commit messages and tests.
- **Spanish for money concepts**, matching the user's vocabulary and the
  sheet data: sobres and categories are labeled Recibos, Super, Extras,
  Comida, Viajes, Ahorros, Bloqueado, Abogado; the semaphore columns are
  Presupuesto / Gastado / Sobrante.
- **Verbatim** for data: personas, merchants, product names and descriptions
  are displayed exactly as entered in the sheets.

## Functional requirements

| ID | Requirement |
|----|-------------|
| FR-1 | Read three data sources over HTTPS: `raw` (main expense log), `calculos` (budget/semaphore sheet), `pali` (item-level supermarket detail). |
| FR-2 | Re-fetch sources at most every 15 minutes; keep the last successful copy on disk and serve it when the network/Google is unreachable (`stale` flag). |
| FR-3 | Clean `raw.csv`: skip the header, blank rows, junk rows (`,,,,,,Dec`) and rows with missing date/category/amount. Parse `MM/DD/YY hh:mm AM/PM` timestamps and integer CRC amounts (quoted or unquoted). |
| FR-4 | Parse the `calculos` sheet's four blocks (sobres, December-by-person, semaphore, summary) applying the `num*1000` scale to blocks 1–3 and keeping block 4 as display values. |
| FR-5 | **Today**: month navigation (‹ ›, shared selected-month state, bounded by data); monthly total on the thousands scale (rounded up) with a month-over-month delta; the semaphore as spent-based gauges in a game-loading-bar layout (label on top, gastado left of the bar, restante right, fill colored green ≤50% spent / yellow ≤75% / red approaching the budget) — sheet values for the current month (minus the aggregate Queda row), derived from raw + sheet budgets for past months; the same unified gauges for the sobres (gastado left, sobre total right); the Super slice gauges; the 25,000 CRC account floor reminder. |
| FR-6 | **Categories**: 6-month stacked trend chart plus per-category stats for the selected month: monthly total with a vs-last-month delta, 6-month average, bill cushions with leak-month exclusion, food/travel splits by person, largest Extras purchases, Super slice totals. |
| FR-7 | **Events**: group the log by day and split each day into outings (trip leaving home → … → trip back home), shown as timelines with category chips. |
| FR-8 | **Super**: for the selected month, the four fixed day-of-month slices (1–7, 8–14, 15–21, 22–end) vs the 60k rule; the item split (Super real / Hogar / Antojos / No es super / Sin clasificar) with a donut, product-group breakdown, flagged non-grocery items, and per-receipt detail lists. |
| FR-9 | **Sobres**: one sobre per category — Recibos 70,000, Super 240,000, Extras 70,000, Comida 56,000, Viajes 101,000 — each with a month gauge (gastado left, sobre total right, thousands scale), plus Bloqueado/Abogado/Ahorros info cards, the sheet's own sobre rows for comparison, and the floor note. |
| FR-10 | **Settings**: refresh now; override the five sobre amounts and the slice rule; leak-month exclusions (persisted in localStorage); theme toggle (dark/light); show source URLs and privacy notes. |
| FR-11 | **PWA**: installable on Android Chrome (manifest, icons 192/512 + maskable), service worker with app-shell precache and stale-while-revalidate data so the pinned app works offline with the last cached data. |
| FR-12 | Show sync status: last update time, offline state, stale-cache and error banners. |

## Non-functional requirements

- **NFR-1 Runtime**: Bun only (no Node.js). Zero build step for the client.
- **NFR-2 Dependencies**: none beyond the Bun runtime and a vendored Chart.js
  bundle. No CDNs, no analytics, no external services at runtime.
- **NFR-3 Privacy**: data never leaves the local network; no cloud deployment.
- **NFR-4 Performance**: trivial (a few hundred rows); the API must respond
  from cache without blocking on Google.
- **NFR-5 Testability**: all calculation logic is pure, timezone-independent
  and covered by `bun test`.
- **NFR-6 Portability**: `lib/` is framework-free JavaScript so the logic can
  be ported to a future Kotlin app.

## Out of scope (explicit decisions)

- Car-vs-travel cost comparison (kept private by the user).
- Any payment flow, bank API, or automatic import.
- Writing anything back to the Google Sheets (published CSVs are read-only).
- In-app expense entry (viewer-only).
- Authentication/authorization (LAN-only, personal use).
- Public internet hosting.

## Glossary (EN ↔ ES)

| English (UI shell) | Spanish (money concepts / data) | Notes |
|---|---|---|
| Bills | Recibos | Utilities & subscriptions |
| Groceries | Super | Supermarket (Pali) |
| Food | Comida | Eating out / delivery |
| Travel | Viajes | Uber / Didi trips |
| Extras | Extras | Discretionary purchases |
| Envelope | Sobre | BCR virtual stash ("chanchito") |
| Cap / Budget | Presupuesto | Expected monthly consumption budget (sheet: Tope) |
| Spent | Gastado | Accumulated amount (sheet: Suma) |
| Left / Remaining | Sobrante | Presupuesto minus gastado (sheet: Restante) |
| Slice | Tramo | Fixed day-of-month period: 1–7, 8–14, 15–21, 22–end |
| Savings | Ahorros | Car fund |
| Floor | Piso | Minimum main-account balance (25k) |
| Locked | Bloqueado | Fraud-safe stash |
| Lawyer | Abogado | Temporary legal fund |
| Outing / Trip home | Salidas / Medico / Trabajo / Mari / Andres / Casa / Express | Persona values used for splits |
