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

## 5. Semaphore (corrected color scale)

Per-row traffic light on `ratio = Restante / Tope`:

| Ratio | Color |
|-------|-------|
| ≤ 25% | red |
| > 25% and < 75% | yellow |
| ≥ 75% | green |
| Restante negative (overspent) | red |
| Tope ≤ 0 or missing | "na" (no color) |

This replaces the confusing whole-column scale in the original sheet
(N2:N8) with a per-row rule.

## 6. Envelopes (proposed BCR scheme)

| Envelope | Amount | Counted categories | Notes |
|----------|--------|--------------------|-------|
| Bills | 70,000/mo | Recibos | Real base ~67k: Telecable 27.7k + Kolbi 10.6k + CNFL ~24.5k + IPTV 4k |
| Groceries | 240,000/mo | Super | Plus weekly rule of 60,000/week |
| Daily spending | 230,000/mo | Extras + Comida + Viajes | Suggested split: extras 70k, food 56k, travel 101k |
| Locked / Lawyer / Savings | — | — | No monthly amount; funds live outside the main account |

- **Floor**: at least 25,000 CRC stays in the main BCR account; never moved
  into envelopes.
- Amounts are editable in Settings (stored per device in localStorage) and
  override the defaults above.
- Known discrepancy: the sheet's semaphore budgets Bills at 124k (incl. AYA
  30k + SINPE 20k). The app shows both and does not decide — the user does.

## 7. Bills: leak detection and cushions

- A month is a **leak month** when any Recibos/AYA row's description contains
  "fuga". Extra months can be excluded manually (Settings).
- **Cushion** per bill comercio (Telecable, Kolbi, CNFL, AYA, IPTV):
  - Bills paid "for several months" (e.g. IPTV "3 meses") are spread over
    those months before averaging.
  - Average of the last 6 monthly contributions, excluding leak months
    (method from gastos.md: average of the last 3–6 months as a cushion).

## 8. Pali classification (Groceries tab)

Each Pali item is classified into one of five classes:

| Class | Meaning | Color |
|-------|---------|-------|
| `grocery` | Real supermarket food | green |
| `household` | Cleaning/hygiene | blue |
| `treat` | Sweets, snacks, sodas ("antojos") | orange |
| `other` | Not groceries (toys, electronics…) | red |
| `unknown` | Could not be classified | gray |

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

- CRC amounts: `Intl.NumberFormat('en-US')`, 0 decimals → `1,234,567`.
- Month label `2026-06` → `Jun 2026`; day `2026-12-17` → `Thu, Dec 17`;
  time `2026-06-01T14:35` → `2:35 PM`.
- Percentages are clamped to 100 for progress bars.

## 11. Weekly rule

- Week starts Monday (local device time).
- "Groceries this week" = sum of `Super` rows with `fecha >= week start`,
  compared against the weekly rule (default 60,000) with the same
  red/yellow/green logic as the semaphore.
