# UI specification

Mobile-first single-page app, English UI, bottom tab bar. Dark theme by
default with a light mode toggle in Settings (persisted per device, applied
before first paint to avoid a flash).

## Layout skeleton

```
┌─────────────────────────────┐
│ Gastos          [↻]         │  sticky header: title + sync line + refresh
│ Dec 2026 · updated 5 min ago│
│ ⚠ banner (errors / stale)   │  hidden unless needed
├─────────────────────────────┤
│ view (one of 6 tabs)        │  scrollable, card list
├─────────────────────────────┤
│ Today Categories Events     │  fixed bottom tabs
│ Groceries Envelopes Settings│
└─────────────────────────────┘
```

## Screens

### 1. Today (`#today`)
- Page title = current month (`Dec 2026`).
- KPI: **Spent this month** (all categories).
- **Semaphore card**: table from the calculos sheet — rows Savings, Bills,
  Extras, Food, Groceries, Travel, Remaining; columns Cap / Spent / Left +
  progress bar. Row text and bar use the corrected red/yellow/green scale.
- **Envelopes this month card**: progress rows for Bills, Groceries, Daily
  spending (spent vs envelope amount), plus the 25k floor note.
- **Groceries this week card**: weekly rule progress.

### 2. Categories (`#categories`)
- **Monthly totals card**: stacked bar chart, last 6 months, one dataset per
  category (chart colors = category colors).
- One card per category (Bills, Groceries, Food, Travel, Extras):
  - KPIs: this month, 6-month average.
  - Bills: cushion table per comercio + suggested total + leak-month warning.
  - Food: split by person (Delivery / Outings / Work) this month.
  - Travel: trip count + average trip + split by person.
  - Extras: largest purchases of all time (top 5).
  - Groceries: weekly figure + pointer to the Groceries tab.

### 3. Events (`#events`)
- Day cards (most recent first): header `Thu, Dec 17` + day total.
- Inside, one **outing** block per outing: title (e.g. `Casa - Rhomoser`) +
  outing total, then a timeline of entries: colored category chip, time,
  merchant (+ description), amount.
- "At home" blocks hold delivery food and home purchases.

### 4. Groceries (`#super`)
- Weekly rule progress row.
- Month total + 5 KPI tiles (Groceries / Household / Treats / Not
  groceries / Unclassified) + donut chart.
- **By product group**: horizontal bar chart (top 10 groups).
- **Not groceries (all time)**: flagged list of `other` items.
- **Receipts this month**: collapsible `<details>` per receipt (date, time,
  item count, total), item lines with group + amount.

### 5. Envelopes (`#envelopes`)
- One card per envelope: label (EN) + sheet name (ES), monthly progress bar
  (if it has an amount), notes and the daily split.
- **Floor card**: 25,000 CRC main-account rule.
- **Sheet envelopes card**: rows from the calculos sobres block grouped by
  sobre, with monthly totals, plus the Bills 124k-vs-70k discrepancy note.

### 6. Settings (`#settings`)
- **Data sync**: last updated, status (online/offline/stale), Refresh now.
- **Theme**: Dark / Light toggle (persisted on the device).
- **Envelope amounts**: number inputs for Bills, Groceries, weekly rule,
  Daily spending + leak-month exclusions text field; Save persists to
  localStorage on the device.
- **Data sources**: the three Google Sheets URLs (read-only).
- **About**: privacy and out-of-scope notes.

## Components

- **Card**: `#171a21` background, 1px `#262b36` border, 14px radius.
- **KPI tile**: label (uppercase, muted) + value (bold 18px).
- **Progress bar**: 6px rounded; fill color = status color.
- **Chip**: small bordered tag for categories and dates.
- **Table**: semaphore only; right-aligned numeric columns.
- **Banner**: yellow warning strip for errors and stale cache.

## Status colors (semaphore)

- Red `#e74c3c` — ≤25% left (or overspent).
- Yellow `#f1c40f` — 25–75% left.
- Green `#2ecc71` — ≥75% left.

## States

- **Loading**: sync line shows "Loading…"; views render empty skeletons.
- **Empty**: card with a muted message (`No data yet…`).
- **Stale/error**: banner with the message; data still renders from cache.
- **Offline**: sync line appends "offline"; app keeps working from the
  service worker cache.

## Interactions

- Bottom tabs switch views via URL hash (`#today`, `#categories`, …).
- Header refresh button forces a sheet re-fetch.
- Settings save re-renders affected views immediately.
- Receipts expand/collapse in place.

## Accessibility & ergonomics

- System font stack; large touch targets (40px buttons, full-width rows).
- `aria-label` on icon buttons; semantic `<table>`, `<details>`, `<nav>`.
- Safe-area insets respected (notch / gesture bar) via
  `env(safe-area-inset-*)`.
- Tabular numerals for all amounts.
