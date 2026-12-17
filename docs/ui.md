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
│ Super Sobres Settings       │
└─────────────────────────────┘
```

## Screens

### 1. Today (`#today`)
- **Month navigation**: `‹ Dec 2026 ›` arrows; one shared selected-month
  state (also drives Super and Sobres). Bounds: first month with data to the
  current month; past months are tagged "past".
- KPI: **Spent in \<month\>** (thousands scale, e.g. `520`) with a delta
  badge vs the previous month (`+12% vs last month`, red = up, green = down).
- **Semáforo card**: one gauge per category — game loading bar with the
  label on top, gastado left of the bar and restante right of the bar
  (thousands scale), filled in the spent-based zone color (green up to 50%
  spent, yellow to 75%, red as it approaches the budget). Current month uses
  the sheet's values (minus the aggregate Queda row); past months are
  derived from the raw log + the sheet's budgets (marked "derived").
- **Sobres card**: the same unified gauge rows for Recibos, Super, Extras,
  Comida, Viajes, plus the 25k floor note.
- **Super slices card** (current month only): the four day-of-month slices
  (1–7, 8–14, 15–21, 22–end) as gauge rows vs the slice rule, current slice
  marked "now".

### 2. Categories (`#categories`)
- **Monthly totals card**: stacked bar chart, last 6 months, one dataset per
  category (chart colors = category colors).
- One card per category (Recibos, Super, Comida, Viajes, Extras):
  - KPIs: this month (with vs-last-month delta), 6-month average.
  - Recibos: cushion table per comercio + suggested total + leak-month warning.
  - Comida: split by person (Express / Salidas / Trabajo) this month.
  - Viajes: trip count + average trip + split by person.
  - Extras: largest purchases of all time (top 5).
  - Super: slice totals for the selected month.

### 3. Events (`#events`)
- Day cards (most recent first): header `Thu, Dec 17` + day total.
- Inside, one **outing** block per outing: title (e.g. `Casa - Rhomoser`) +
  outing total, then a timeline of entries: colored category chip, time,
  merchant (+ description), amount.
- "At home" blocks hold delivery food and home purchases.

### 4. Super (`#super`)
- Title: `Super · Dec 2026` (month-aware).
- **Slices card**: all four day-of-month slices as gauge rows vs the 60k
  rule, current slice marked "now", plus the explanation note.
- Month total + 5 KPI tiles (Super real / Hogar / Antojos / No es super /
  Sin clasificar) + donut chart.
- **By product group**: horizontal bar chart (top 10 groups).
- **No es super (all time)**: flagged list of `other` items.
- **Receipts**: collapsible `<details>` per receipt of the selected month
  (date, time, item count, total), item lines with group + amount.

### 5. Sobres (`#envelopes`)
- One card per sobre: Recibos 70,000, Super 240,000, Extras 70,000,
  Comida 56,000, Viajes 101,000 — gauge row with gastado on the left and the
  sobre total on the right (thousands scale) + note.
- Bloqueado / Abogado / Ahorros info cards (no monthly amount).
- **Floor card**: 25,000 CRC main-account rule.
- **Sheet sobres card**: rows from the calculos sobres block grouped by
  sobre, with monthly totals, plus the Recibos 124k-vs-70k discrepancy note.

### 6. Settings (`#settings`)
- **Data sync**: last updated, status (online/offline/stale), Refresh now.
- **Theme**: Dark / Light toggle (persisted on the device).
- **Sobre amounts**: number inputs for Recibos, Super, Super slice rule,
  Extras, Comida, Viajes + leak-month exclusions text field; Save persists
  to localStorage on the device.
- **Data sources**: the three Google Sheets URLs (read-only).
- **About**: privacy and out-of-scope notes.

## Components

- **Card**: `#171a21` background, 1px `#262b36` border, 14px radius.
- **KPI tile**: label (uppercase, muted) + value (bold 18px).
- **Gauge**: label + (gastado | colored progress bar | right value —
  restante in the semaphore, sobre total in the sobres) — the unified
  component for semaphore, sobres and slices.
- **Chip**: small bordered tag for categories and dates.
- **Month nav**: `‹ Month ›` header with disabled states at data bounds.
- **Delta badge**: `+12% vs last month` (red up / green down).
- **Banner**: yellow warning strip for errors and stale cache.

## Gauge colors (spent-based)

- Green `#2ecc71` — up to 50% of the budget spent.
- Yellow `#f1c40f` — >50–75% spent.
- Red `#e74c3c` — >75% spent (approaching/over budget).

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
