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
- KPI: **Spent in \<month\>** with a delta badge vs the previous month
  (`+12% vs last month`, red = up, green = down).
- **Breakdown card**: by category (with share %), top merchants by total
  (top 5), most frequent merchants by transaction count (top 5).
- **Semáforo card**: table — rows per category, columns Presupuesto /
  Gastado / Sobrante + progress bar, corrected red/yellow/green scale.
  Current month uses the sheet's values; past months are derived from the
  raw log + the sheet's budgets (marked "derived").
- **Sobres card**: progress rows for Recibos, Super, Extras, Comida, Viajes
  with over/under badges, plus the 25k floor note.
- **Super slices card** (current month only): the four day-of-month slices
  (1–7, 8–14, 15–21, 22–end) vs the slice rule, current slice marked "now".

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
- **Slices card**: all four day-of-month slices vs the 60k rule, current
  slice marked "now", plus the explanation note.
- Month total + 5 KPI tiles (Super real / Hogar / Antojos / No es super /
  Sin clasificar) + donut chart.
- **By product group**: horizontal bar chart (top 10 groups).
- **No es super (all time)**: flagged list of `other` items.
- **Receipts**: collapsible `<details>` per receipt of the selected month
  (date, time, item count, total), item lines with group + amount.

### 5. Sobres (`#envelopes`)
- One card per sobre: Recibos 70k, Super 240k, Extras 70k, Comida 56k,
  Viajes 101k — month progress bar + over/under badge
  (`+40,000 over` / `30,000 left`) + note.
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
- **Progress bar**: 6px rounded; fill color = status color.
- **Chip**: small bordered tag for categories and dates.
- **Table**: semaphore only; right-aligned numeric columns.
- **Month nav**: `‹ Month ›` header with disabled states at data bounds.
- **Delta badge**: `+12% vs last month` (red up / green down).
- **Over/under badge**: `+40,000 over` (red) / `30,000 left` (green).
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
