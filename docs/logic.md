# Logic — calculation rules

All rules below are implemented as pure functions in `lib/calc.js`
(shared server/client/tests). Amounts are CRC integers without decimals.

## 1. Data sources

| Key | Sheet | Columns |
|-----|-------|---------|
| `raw` | Main expense log | `Categoria, Fecha, Persona, Comercio, Descripcion, Monto, Mes` |
| `calculos` | Budget view (4 blocks) | see §4 |
| `pali` | Item-level supermarket detail | `Fecha, Grupo, Comercio, Descripcion, Monto` |

## 2. Cleaning rules (raw.csv)

- Skip the header row.
- Skip blank rows and junk rows (e.g. `,,,,,,Dec`).
- Skip rows with empty `Categoria` or `Fecha`, or unparseable date/amount.
- Amounts may be quoted (`"6,000"`) or unquoted (`652`) — strip commas,
  round to an integer.
- The `Mes` column is ignored; month is derived from `Fecha`.

## 3. Dates (Costa Rica wall time)

- Input format: `MM/DD/YY hh:mm AM/PM` (Google Sheets locale export).
- Normalized to a fixed, sortable string `YYYY-MM-DDTHH:mm` (24h), with
  12 AM → 00 and 12 PM → 12 handled.
- The string is **timezone-free wall time** (CR is UTC-6 with no DST). No
  `Date` object is ever built from sheet timestamps, so month/day/hour math
  and lexicographic comparison are identical on the server, the phone and in
  tests. Only "now"-based helpers (`currentMonthKey`, `weekStart`) use the
  device clock, and they only ever run on a CR phone.

## 4. The calculos sheet (4 blocks side by side)

| Block | Columns | Meaning | Scale |
|-------|---------|---------|-------|
| 1. sobres | A–E | Sobre / Persona / Descripcion / Mensual / Anual | `num*1000` |
| 2. december-by-person | G–I | Categoria / Persona / Suma | `num*1000` |
| 3. semaphore | K–N | Categoria / Tope / Suma / Restante | `num*1000` |
| 4. summary | P–R | Categoria / Descripcion / Suma | **display-only** (full CRC strings like `13,200,000`) |

- Blocks 1–3: value `90` means `90,000 CRC` → multiply by 1,000.
- Block 4 is mixed/full amounts written by hand; it is never interpreted,
  only formatted for display.
- Blocks are parsed by header name, not hardcoded column numbers, so
  reordering columns in the sheet does not break the parser.

## 5. Spending gauge (semaphore color scale)

Each budget row renders as a slider gauge (track + dot). The dot position is
the spent ratio (`Gastado / Presupuesto`, clamped to the track) and its color
comes from how much of the budget has been spent:

| Spent | Color |
|-------|-------|
| 0–50% | green |
| >50–75% | yellow |
| >75% | red |

Approaching 100% of the budget turns red to catch attention; overspent stays
red (restante goes negative). Zero/unknown budget is gray ("na"). The same
gauge is used for the Sobres and the Super slices, so all budget rows are
visually unified. Layout is a game loading bar: label on top, gastado left
of the bar, right number after the bar — the semaphore shows restante on the
right, the sobres show the sobre total on the right (spent left, total
right). The sheet's aggregate "Queda" row is dropped from the gauge list —
each semaphore row already shows its own restante.

## 6. Sobres (BCR envelope scheme)

One sobre per category; amounts are editable in Settings.

| Sobre | Amount | Counted categories | Notes |
|-------|--------|--------------------|-------|
| Recibos | 70,000/mo | Recibos | Real base ~67k: Telecable 27.7k + Kolbi 10.6k + CNFL ~24.5k + IPTV 4k |
| Super | 240,000/mo | Super | Plus the slice rule of 60,000/slice |
| Extras | 70,000/mo | Extras | Gifts are seasonal |
| Comida | 56,000/mo | Comida | Eating out and delivery |
| Viajes | 101,000/mo | Viajes | Uber/Didi trips |
| Bloqueado / Abogado / Ahorros | — | — | No monthly amount; funds live outside the main account |

- **Floor**: at least 25,000 CRC stays in the main BCR account; never moved
  into sobres.
- Every sobre uses the same gauge row (gastado | bar | sobre total).
- Known discrepancy: the sheet's semaphore budgets Recibos at 124k (incl. AYA
  30k + SINPE 20k). The app shows both and does not decide — the user does.

## 7. Recibos: leak detection and cushions

- A month is a **leak month** when any Recibos/AYA row's description contains
  "fuga". Extra months can be excluded manually (Settings).
- **Cushion** per bill comercio (Telecable, Kolbi, CNFL, AYA, IPTV):
  - Bills paid "for several months" (e.g. IPTV "3 meses") are spread over
    those months before averaging.
  - Average of the last 6 monthly contributions, excluding leak months
    (method from gastos.md: average of the last 3–6 months as a cushion).

## 8. Pali classification (Super tab)

Each Pali item is classified into one of five classes:

| Class | Meaning | Color |
|-------|---------|-------|
| `grocery` | Super real (food) | green |
| `household` | Hogar (cleaning/hygiene) | blue |
| `treat` | Antojos (sweets, snacks, sodas) | orange |
| `other` | No es super (toys, electronics…) | red |
| `unknown` | Sin clasificar | gray |

Precedence:

1. `other` keywords (e.g. TECLADO, MUÑECA, TENNIS) — always win.
2. `treat` keywords (e.g. GALLETA, HELADO, GINGERALE) — override the group.
3. Pali product group base (`Carnes/Granos/Lacteos/Vegetales/Salsas/Harinas/
   Bebidas` → grocery, `Hogar` → household, `Postres` → treat).
4. Unknown groups (the `Casa` data-entry quirk) fall back to
   `household` then `grocery` keyword lists over the description.

Example from gastos.md: a 100,000 receipt containing an 85,000 mechanical
keyboard is **not** groceries — the `other` class flags exactly that.

## 9. Events (outings)

- Group all rows by day, sorted by time.
- A new **outing** starts on a travel row whose description starts with
  `Casa` (e.g. `Casa - Rhomoser`) and ends on a travel row whose description
  ends with `- Casa`.
- Everything between belongs to that outing (food, purchases, extra trips).
- Rows before the first trip (or days without trips) form an "At home"
  outing; an orphan return trip gets its own "Return trip" block.
- Days are listed most recent first (last 45 by default).

## 10. Formatting

- Aggregates display on the **thousands scale, rounded up, no suffix**:
  `91,000` → `91`, `26,654` → `27` (the value is always ×1,000 CRC, like
  the sheet's own Tope column).
- Transaction-level amounts (events, receipts, single purchases) stay exact
  CRC with thousands separators and 0 decimals (`1,234,567`).
- Month label `2026-06` → `Jun 2026`; day `2026-12-17` → `Thu, Dec 17`;
  time `2026-06-01T14:35` → `2:35 PM`.
- Percentages are clamped to 100 for progress bars.

## 11. Super slice rule (fixed day-of-month weeks)

- The month is divided into fixed slices: **1–7, 8–14, 15–21, 22–end of
  month**. The last slice absorbs months with 28/29/30/31 days.
- Calendar-week boundaries can never split a slice: a Saturday the 31st and
  a Sunday the 1st belong to different months' slices, so no slice is
  artificially "masked".
- Each slice is compared against the slice rule (default 60,000) with the
  same red/yellow/green logic as the semaphore.

## 12. Month navigation and comparison

- **Month navigation**: Today has ‹ › arrows with a shared selected-month
  state (Today, Sobres and Super are month-aware). Bounds: first month with
  data to the current month.
- **Month-over-month**: `delta = (current − previous) / previous`, rounded to
  a whole percent; shown on the total and per category. Red when spending
  went up, green when down. Null when the previous month has no data.

## 13. Derived semaphore for past months

The sheet's semaphore only carries the current month's accumulation. For
past months the app derives the same table from the raw log: per category,
`Gastado` = that month's raw spend, `Presupuesto` = the sheet's standing
Tope value, `Sobrante = Presupuesto − Gastado`. The sheet-specific rows
(Ahorros, Queda/Sobrante) are not derived. The UI marks the table as
"derived".
