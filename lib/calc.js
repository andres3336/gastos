/**
 * Pure calculation logic for the Gastos app.
 *
 * Runs unchanged on the server (Bun), in the browser and in tests — this
 * module is the portability layer for a future Kotlin rewrite.
 *
 * DATE SEMANTICS (important): Google Sheets timestamps are Costa Rica wall
 * time (UTC-6, no DST). To keep month/day/hour math identical regardless of
 * the machine timezone, dates are normalized to a fixed sortable string
 * "YYYY-MM-DDTHH:mm" (CR wall time, 24h) and never passed through `Date`.
 * String comparison on this format is chronological. The only `Date` usage
 * here is for "now"-based helpers (current month / current week), which are
 * only ever called with the device's local clock (a CR phone).
 */

import { PALI_GROUP_BASE, PALI_KEYWORDS, ENVELOPES, PERSONA_MASK, PERSONA_OTROS } from './config.js';

const MONTHS_ES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const DAYS_ES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

const pad2 = (n) => String(n).padStart(2, '0');

/**
 * Parse a Google Sheets timestamp like "06/01/26 02:35 PM" into a normalized
 * CR wall-time string "2026-06-01T14:35". Returns null when it doesn't match.
 */
export function parseFecha(raw) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2})\s+(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(String(raw || '').trim());
  if (!m) return null;
  const [, mm, dd, yy, hh, mi, ap] = m;
  let h = Number(hh);
  if (ap.toUpperCase() === 'PM' && h !== 12) h += 12;
  if (ap.toUpperCase() === 'AM' && h === 12) h = 0;
  return `${2000 + Number(yy)}-${pad2(Number(mm))}-${pad2(Number(dd))}T${pad2(h)}:${pad2(Number(mi))}`;
}

/** Parse an integer amount: "6,000" -> 6000, 652 -> 652. Returns null when invalid. */
export function parseMonto(v) {
  if (v === null || v === undefined || v === '') return null;
  const stripped = String(v).replace(/[^0-9.-]/g, '');
  if (!stripped) return null;
  const n = Number(stripped);
  return Number.isFinite(n) ? Math.round(n) : null;
}

/** True when a CSV row has no meaningful content (junk rows like ",,,,,,Dec"). */
export function isBlankRow(cells) {
  return !cells || cells.length === 0 || cells.every((c) => !c || !String(c).trim());
}

/**
 * Clean the raw.csv rows (main expense log).
 * Columns: Categoria,Fecha,Persona,Comercio,Descripcion,Monto,Mes
 * Rules: skip the header, blank rows and rows without category/date/amount.
 */
export function cleanRaw(rows) {
  const out = [];
  for (let i = 1; i < rows.length; i++) {
    const cells = rows[i];
    if (!cells || isBlankRow(cells)) continue;
    const categoria = String(cells[0] || '').trim();
    const fechaRaw = String(cells[1] || '').trim();
    if (!categoria || !fechaRaw) continue;
    const fecha = parseFecha(fechaRaw);
    const monto = parseMonto(cells[5]);
    if (!fecha || monto === null) continue;
    out.push({
      categoria,
      fecha,
      fechaRaw,
      persona: String(cells[2] || '').trim(),
      comercio: String(cells[3] || '').trim(),
      descripcion: String(cells[4] || '').trim(),
      monto,
    });
  }
  return out;
}

/**
 * Clean the pali.csv rows (item-level supermarket detail).
 * Columns: Fecha,Grupo,Comercio,Descripcion,Monto
 * Note: recent rows may carry "Casa" in the Grupo column (data-entry quirk);
 * they are kept — classifyPali() handles unknown groups via keywords.
 */
export function cleanPali(rows) {
  const out = [];
  for (let i = 1; i < rows.length; i++) {
    const cells = rows[i];
    if (!cells || isBlankRow(cells)) continue;
    const fechaRaw = String(cells[0] || '').trim();
    if (!fechaRaw) continue;
    const fecha = parseFecha(fechaRaw);
    const monto = parseMonto(cells[4]);
    if (!fecha || monto === null) continue;
    out.push({
      fecha,
      fechaRaw,
      grupo: String(cells[1] || '').trim(),
      comercio: String(cells[2] || '').trim(),
      descripcion: String(cells[3] || '').trim(),
      monto,
    });
  }
  return out;
}

/**
 * Parse the calculos sheet (budget view). It carries four blocks side by side:
 *   A-E: sobres          (Sobre, Persona, Descripcion, Mensual, Anual)
 *   G-I: decemberByPerson(Categoria, Persona, Suma)
 *   K-N: semaforo        (Categoria, Tope, Suma, Restante)
 *   P-R: summary         (Categoria, Descripcion, Suma)  [display-only values]
 * Blocks 1-3 use the num*1000 scale (90 = 90,000 CRC). Block 4 is display-only.
 */
export function parseCalculosSheet(rows) {
  const sobres = [];
  const decemberByPerson = [];
  const semaforo = [];
  const summary = [];
  for (let i = 1; i < rows.length; i++) {
    const c = rows[i] || [];
    const scaled = (v) => {
      const n = parseMonto(v);
      return n === null ? null : n * 1000;
    };
    if (String(c[0] || '').trim()) {
      sobres.push({
        sobre: String(c[0]).trim(),
        persona: String(c[1] || '').trim(),
        descripcion: String(c[2] || '').trim(),
        mensual: scaled(c[3]),
        anual: scaled(c[4]),
      });
    }
    if (String(c[6] || '').trim()) {
      decemberByPerson.push({
        categoria: String(c[6]).trim(),
        persona: String(c[7] || '').trim(),
        suma: scaled(c[8]),
      });
    }
    if (String(c[10] || '').trim()) {
      semaforo.push({
        categoria: String(c[10]).trim(),
        tope: scaled(c[11]),
        suma: scaled(c[12]),
        restante: scaled(c[13]),
      });
    }
    if (String(c[15] || '').trim()) {
      summary.push({
        categoria: String(c[15]).trim(),
        descripcion: String(c[16] || '').trim(),
        value: parseMonto(c[17]),
      });
    }
  }
  return { sobres, decemberByPerson, semaforo, summary };
}

/** "2026-06" key from a normalized fecha string. */
export function monthKey(fecha) {
  return String(fecha || '').slice(0, 7);
}

/** "2026-06-01" key from a normalized fecha string. */
export function dayKey(fecha) {
  return String(fecha || '').slice(0, 10);
}

/**
 * Bucket de persona para el filtro del calendario (mask de `PERSONA_MASK`).
 * Vacío -> null (no entra en los chips); cualquier valor no mapeado -> "Otros".
 */
export function personaBucket(persona) {
  if (!persona) return null;
  return PERSONA_MASK[persona] || PERSONA_OTROS;
}

/** Current month key from a (local) Date, e.g. "2026-12". */
export function currentMonthKey(date = new Date()) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

/** Start of the current week (Monday 00:00 local time). */
export function weekStart(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

/** Week-start key "YYYY-MM-DD" from a (local) Date. */
export function weekStartKey(date = new Date()) {
  const d = weekStart(date);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

// ---------- Formatting helpers (pure, timezone-proof) ----------

export function fmtMonthLabel(month) {
  const [y, m] = String(month).split('-').map(Number);
  return `${MONTHS_ES[m - 1]} ${y}`;
}

export function fmtDayLabel(day) {
  const [y, m, d] = String(day).split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${DAYS_ES[dow]}, ${d} ${MONTHS_ES[m - 1]}`;
}

export function fmtTimeLabel(fecha) {
  const s = String(fecha || '');
  const h24 = Number(s.slice(11, 13));
  if (!Number.isFinite(h24)) return '';
  const mi = s.slice(14, 16);
  const ap = h24 >= 12 ? 'p. m.' : 'a. m.';
  const h = h24 % 12 || 12;
  return `${h}:${mi} ${ap}`;
}

export function fmtDateLabel(fecha) {
  const [y, m, d] = String(fecha || '').slice(0, 10).split('-').map(Number);
  if (!y) return '';
  return `${MONTHS_ES[m - 1]} ${d}, ${y}`;
}

/** Table cell label "12 Dic · 2:35 p. m." from a normalized fecha. */
export function fmtDateTimeLabel(fecha) {
  const [y, m, d] = String(fecha || '').slice(0, 10).split('-').map(Number);
  if (!y) return '';
  const time = fmtTimeLabel(fecha);
  return `${d} ${MONTHS_ES[m - 1]}${time ? ` · ${time}` : ''}`;
}

// ---------- Aggregations ----------

/** Monthly totals (optionally for one category) as [{month, total}], ascending. */
export function groupByMonth(rows, categoria = null) {
  const map = new Map();
  for (const r of rows) {
    if (!r || !r.fecha) continue;
    if (categoria && r.categoria !== categoria) continue;
    const k = monthKey(r.fecha);
    map.set(k, (map.get(k) || 0) + (r.monto || 0));
  }
  return [...map.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([month, total]) => ({ month, total }));
}

/** Totals per month per category: [[month, { Categoria: total, ... }], ...] ascending. */
export function monthTotalsByCategory(rows) {
  const map = new Map();
  for (const r of rows) {
    if (!r || !r.fecha) continue;
    const k = monthKey(r.fecha);
    if (!map.has(k)) map.set(k, {});
    const o = map.get(k);
    o[r.categoria] = (o[r.categoria] || 0) + (r.monto || 0);
  }
  return [...map.entries()].sort(([a], [b]) => (a < b ? -1 : 1));
}

/** Total spend of one month ("2026-06"), optionally filtered to categories. */
export function monthSpend(rows, month, categorias = null) {
  let total = 0;
  for (const r of rows) {
    if (!r || !r.fecha || !r.fecha.startsWith(`${month}-`)) continue;
    if (categorias && !categorias.includes(r.categoria)) continue;
    total += r.monto || 0;
  }
  return total;
}

/** Total spend since a "YYYY-MM-DD" key (inclusive), optionally filtered. */
export function spendSince(rows, fromKey, categorias = null) {
  const from = `${fromKey}T00:00`;
  let total = 0;
  for (const r of rows) {
    if (!r || !r.fecha || r.fecha < from) continue;
    if (categorias && !categorias.includes(r.categoria)) continue;
    total += r.monto || 0;
  }
  return total;
}

/** Average of the last n monthly totals of a series. */
export function averageLastMonths(series, n = 6) {
  const tail = series.slice(-n);
  if (!tail.length) return 0;
  return Math.round(tail.reduce((s, x) => s + x.total, 0) / tail.length);
}

// ---------- Month navigation ----------

/** Previous month key: "2026-01" -> "2025-12". */
export function prevMonth(month) {
  const [y, m] = String(month).split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 2, 1));
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}`;
}

/** Next month key: "2026-12" -> "2027-01". */
export function nextMonth(month) {
  const [y, m] = String(month).split('-').map(Number);
  const d = new Date(Date.UTC(y, m, 1));
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}`;
}

/** First and last month keys present in the data. */
export function monthsInData(rows) {
  const keys = [...new Set(rows.map((r) => r && monthKey(r.fecha)).filter(Boolean))].sort();
  return { first: keys[0] || null, last: keys[keys.length - 1] || null };
}

// ---------- Day-of-month budget slices ----------

/**
 * Fixed day-of-month slices for a month: 1-7, 8-14, 15-21, 22-end of month.
 * The last slice absorbs months with 28/29/30/31 days, so a calendar-week
 * boundary (e.g. Sat 31st -> Sun 1st) can never split a slice.
 */
export function monthSlices(month) {
  const [y, m] = String(month).split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const bounds = [
    [1, 7],
    [8, 14],
    [15, 21],
    [22, daysInMonth],
  ];
  return bounds.map(([start, end], i) => ({
    key: `${month}-s${i + 1}`,
    start,
    end,
    label: `Semana ${i + 1}`,
  }));
}

/** Which slice a row's date falls into (by day of month). */
export function sliceOf(fecha) {
  const month = monthKey(fecha);
  const day = Number(String(fecha).slice(8, 10));
  const slices = monthSlices(month);
  return slices.find((s) => day >= s.start && day <= s.end) || slices[slices.length - 1];
}

/** Totals per slice for one month, optionally filtered to categories. */
export function monthSpendBySlice(rows, month, categorias = null) {
  const slices = monthSlices(month);
  const totals = slices.map((s) => ({ slice: s, total: 0 }));
  for (const r of rows) {
    if (!r || !r.fecha || !r.fecha.startsWith(`${month}-`)) continue;
    if (categorias && !categorias.includes(r.categoria)) continue;
    const day = Number(r.fecha.slice(8, 10));
    const idx = day <= 7 ? 0 : day <= 14 ? 1 : day <= 21 ? 2 : 3;
    totals[idx].total += r.monto || 0;
  }
  return totals;
}

// ---------- Calendario de gasto (estilo GitHub) ----------

/**
 * Daily totals of a month: [{ day, total }] for each day that exists in the
 * real month (1..28/29/30/31), optionally filtered to `categorias` and to a
 * persona bucket (see `personaBucket`). Days without rows get total 0.
 */
export function monthDayTotals(rows, month, categorias = null, persona = null) {
  const map = new Map();
  for (const r of rows) {
    if (!r || !r.fecha || !r.fecha.startsWith(`${month}-`)) continue;
    if (categorias && !categorias.includes(r.categoria)) continue;
    if (persona && personaBucket(r.persona) !== persona) continue;
    const day = Number(r.fecha.slice(8, 10));
    map.set(day, (map.get(day) || 0) + (r.monto || 0));
  }
  const [y, m] = String(month).split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const out = [];
  for (let d = 1; d <= daysInMonth; d++) {
    out.push({ day: d, total: map.get(d) || 0 });
  }
  return out;
}

/**
 * GitHub-style calendar grid: every month is assumed to have 31 slots.
 * The grid is anchored at the real weekday of day 1 (Monday-first),
 * fills days 1..N of the actual month and pads with empty cells to a full
 * 7-column grid.
 *
 * Levels are THREE FIXED TONES relative to the month's heaviest day
 * (consumable spend only):
 *   0 = no spend that day (dim cell)
 *   1 = green  — < 15% of the max day
 *   2 = yellow — 15–50% of the max day
 *   3 = red    — ≥ 50% of the max day (días de gasto fuerte)
 */
export function calendarGrid(month, totals) {
  const [y, m] = String(month).split('-').map(Number);
  const firstDow = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); // 0=Sun..6=Sat
  const lead = (firstDow + 6) % 7; // Monday-first index
  const max = Math.max(0, ...totals.map((t) => t.total));

  const cells = [];
  for (let i = 0; i < lead; i++) {
    cells.push({ day: null, total: 0, level: 0, empty: true });
  }
  for (const t of totals) {
    let level = 0;
    if (t.total > 0 && max > 0) {
      const ratio = t.total / max;
      level = ratio < 0.15 ? 1 : ratio < 0.5 ? 2 : 3;
    }
    cells.push({ day: t.day, total: t.total, level, empty: false });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ day: null, total: 0, level: 0, empty: true });
  }
  return cells;
}

// ---------- Comparisons and breakdowns ----------

/** Percent change of current vs previous; null when previous is 0/missing. */
export function monthDelta(current, previous) {
  if (!previous || !Number.isFinite(previous)) return null;
  return Math.round(((current - previous) / previous) * 100);
}

/** Category breakdown for a month: [{categoria, total, share}] sorted desc. */
export function monthCategoryBreakdown(rows, month) {
  const totals = monthTotalsByCategory(rows).find(([k]) => k === month);
  if (!totals) return [];
  const [, byCat] = totals;
  const grand = Object.values(byCat).reduce((s, v) => s + v, 0);
  return Object.entries(byCat)
    .map(([categoria, total]) => ({ categoria, total, share: grand ? total / grand : 0 }))
    .sort((a, b) => b.total - a.total);
}

/** Top merchants of a month by total spend: [{comercio, total, count}]. */
export function topMerchants(rows, month, n = 5) {
  const map = new Map();
  for (const r of rows) {
    if (!r || !r.fecha || !r.fecha.startsWith(`${month}-`)) continue;
    const key = r.comercio || '?';
    const entry = map.get(key) || { comercio: key, total: 0, count: 0 };
    entry.total += r.monto || 0;
    entry.count += 1;
    map.set(key, entry);
  }
  return [...map.values()].sort((a, b) => b.total - a.total).slice(0, n);
}

/** Most frequent merchants of a month by transaction count. */
export function frequentMerchants(rows, month, n = 5) {
  return topMerchants(rows, month, Infinity)
    .sort((a, b) => b.count - a.count)
    .slice(0, n);
}

/**
 * Consumption rows for any month: raw spend per category vs the sheet's
 * standing budgets (calculos column L "Tope"). The sheet-specific rows
 * (Ahorros, Queda) are excluded by the caller, not here.
 */
export function deriveSemaphore(rows, month, topes) {
  return Object.entries(topes || {})
    .filter(([, tope]) => tope)
    .map(([categoria, tope]) => {
      const suma = monthSpend(rows, month, [categoria]);
      return { categoria, tope, suma, restante: tope - suma };
    });
}

// ---------- Spending gauge (color scale) ----------

/**
 * Gauge color based on spending PACE, not the absolute budget:
 * - `elapsed` = progress of the period (0..1). Current month: day/days of
 *   month; closed months: 1. Null = unknown (gray).
 * - `diff = spentRatio − elapsed`: behind pace by >10 pts → green (you have
 *   headroom), within ±10 pts → yellow (on pace), ahead by ≥10 pts → red
 *   (you'll blow the budget). Spending ≥100% of the budget is always red.
 * Zero/unknown budget -> "na".
 */
export function spendStatus(spent, budget, elapsed = 1) {
  if (!budget || budget <= 0) return { key: 'na', ratio: null };
  const ratio = spent / budget;
  if (elapsed === null || elapsed === undefined) return { key: 'na', ratio };
  if (ratio >= 1) return { key: 'red', ratio };
  const diff = ratio - elapsed;
  if (diff <= -0.1) return { key: 'green', ratio };
  if (diff < 0.1) return { key: 'yellow', ratio };
  return { key: 'red', ratio };
}

/**
 * Progress of a month (0..1). `dayOfMonth` null → closed month (1).
 */
export function monthProgress(month, dayOfMonth = null) {
  const [y, m] = String(month).split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (dayOfMonth === null || dayOfMonth === undefined) return 1;
  return Math.min(1, Math.max(0, dayOfMonth / daysInMonth));
}

// ---------- Bills: leak detection and cushion average ----------

/**
 * Months where the AYA water bill is distorted by the pipe leak.
 * A month is flagged when any Recibos/AYA row description mentions "fuga";
 * extra months can be excluded manually (Settings -> leak exclusions).
 */
export function findLeakMonths(rows, extraExcluded = []) {
  const excluded = new Set(extraExcluded);
  const flagged = [];
  for (const r of rows) {
    if (r.categoria !== 'Recibos') continue;
    const k = monthKey(r.fecha);
    if (!k) continue;
    if (String(r.descripcion || '').toLowerCase().includes('fuga')) {
      excluded.add(k);
      if (!flagged.some((f) => f.month === k)) flagged.push({ month: k, descripcion: r.descripcion });
    }
  }
  return { excluded: [...excluded].sort(), flagged };
}

/**
 * Monthly cushion per bill comercio (Telecable, Kolbi, CNFL, AYA, IPTV...).
 * - Bills paid "for several months" (e.g. IPTV "3 meses") are spread out.
 * - Leak months are excluded (AYA fuga).
 * - Average of the last `months` monthly contributions (default 6).
 */
export function billsMonthlyAverage(rows, { months = 6, excluded = [] } = {}) {
  const perComercio = new Map();
  for (const r of rows) {
    if (r.categoria !== 'Recibos') continue;
    const k = monthKey(r.fecha);
    if (!k || excluded.includes(k)) continue;
    const multi = /(\d+)\s*mes/i.exec(String(r.descripcion || ''));
    const spread = multi ? Number(multi[1]) : 1;
    const eq = (r.monto || 0) / spread;
    const m = perComercio.get(r.comercio) || new Map();
    m.set(k, (m.get(k) || 0) + eq);
    perComercio.set(r.comercio, m);
  }
  const out = [];
  for (const [comercio, m] of perComercio) {
    const sorted = [...m.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).slice(-months);
    const avg = sorted.reduce((s, [, v]) => s + v, 0) / Math.max(1, sorted.length);
    out.push({ comercio, avg: Math.round(avg), monthsUsed: sorted.length });
  }
  return out.sort((a, b) => b.avg - a.avg);
}

// ---------- Pali classification ----------

/**
 * Classify a Pali item into grocery | household | treat | other | unknown.
 * Precedence: "other" > "treat" > group base > "household" > "grocery".
 * Items whose Grupo is missing/unknown (e.g. the "Casa" quirk) fall back to
 * keywords derived from the description.
 */
export function classifyPali(item) {
  const desc = String(item.descripcion || '').toUpperCase();
  const has = (list) => list.some((kw) => desc.includes(kw));
  if (has(PALI_KEYWORDS.other)) return 'other';
  if (has(PALI_KEYWORDS.treat)) return 'treat';
  const base = PALI_GROUP_BASE[item.grupo];
  if (base) return base;
  if (has(PALI_KEYWORDS.household)) return 'household';
  if (has(PALI_KEYWORDS.grocery)) return 'grocery';
  return 'unknown';
}

/** Totals per class for a list of Pali items. */
export function paliClassTotals(items) {
  const totals = {};
  for (const item of items) {
    const cls = classifyPali(item);
    totals[cls] = (totals[cls] || 0) + (item.monto || 0);
  }
  return totals;
}

// ---------- Movimientos del mes (tabla del calendario) ----------

/**
 * Raw rows of a month (optionally a single `day`), newest first — Z-A by
 * normalized `fecha`. Optionally filtered to `categorias` and to a persona
 * bucket (see `personaBucket`). No default category filter: "Todo" in the
 * calendar table shows the whole raw (Recibos included). Sorting on the
 * fixed "YYYY-MM-DDTHH:mm" strings is chronological, so a plain string
 * comparison gives the Z-A order.
 */
export function monthRows(rows, month, day = null, categorias = null, persona = null) {
  const prefix = day === null || day === undefined
    ? `${month}-`
    : `${month}-${String(day).padStart(2, '0')}`;
  return rows
    .filter((r) => r && r.fecha && r.fecha.startsWith(prefix)
      && (!categorias || categorias.includes(r.categoria))
      && (!persona || personaBucket(r.persona) === persona))
    .sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
}

// ---------- Recibos del mes (checklist de pagos fijos) ----------

/**
 * Checklist state of a fixed bill for a month. Returns the paid row (for
 * its real fecha/monto) when found. A bill may match by `comercio` only
 * (utilities) or additionally by `descripcion` + `persona` (savings motivos
 * under comercio "Ahorros"):
 * - 'pagado'    → there is a Recibos row of that bill in the month.
 * - 'pendiente' → unpaid and today ≤ dia+3 (the estimate has 3 days of grace).
 * - 'atrasado'  → unpaid and today > dia+3.
 * - 'no-pagado' → past month without a payment (no due date applies).
 */
export function billCheck(rows, month, bill, todayDay = null) {
  const pago = rows.find(
    (r) => r.categoria === 'Recibos'
      && r.comercio === bill.comercio
      && (!bill.descripcion || r.descripcion === bill.descripcion)
      && (!bill.persona || r.persona === bill.persona)
      && monthKey(r.fecha) === month
  ) || null;
  const limite = bill.dia + 3;
  if (pago) return { estado: 'pagado', limite, pago };
  if (todayDay === null || todayDay === undefined) return { estado: 'no-pagado', limite, pago };
  return todayDay > limite ? { estado: 'atrasado', limite, pago } : { estado: 'pendiente', limite, pago };
}

/**
 * Average of the last `n` payments of a bill up to and including the given
 * month (rounded). Same matching rules as billCheck. Null when there are
 * none.
 */
export function billAverage(rows, bill, month, n = 3) {
  const candidates = rows
    .filter((r) => r.categoria === 'Recibos'
      && r.comercio === bill.comercio
      && (!bill.descripcion || r.descripcion === bill.descripcion)
      && (!bill.persona || r.persona === bill.persona)
      && monthKey(r.fecha) <= month)
    .sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  const last = candidates.slice(-n);
  if (!last.length) return null;
  return Math.round(last.reduce((s, r) => s + (r.monto || 0), 0) / last.length);
}

/**
 * Estimated billing datetime for a fixed bill: the estimated day at
 * 10:00 AM, in the sheet's raw format ("12/20/26 10:00 AM").
 */
export function estimatedBillDate(month, day) {
  const [y, m] = String(month).split('-').map(Number);
  return `${pad2(m)}/${pad2(day)}/${String(y).slice(2)} 10:00 AM`;
}

// ---------- Ahorros (acumulado del ciclo) ----------

/**
 * Savings cycle: December is month 1 of the NEXT calendar year
 * (dic → nov = 12 months), so the pot is complete by November.
 * Returns { cycleYear, index, start } — start is the cycle's first month
 * key ("YYYY-12").
 */
export function savingsCycle(month) {
  const [y, m] = String(month).split('-').map(Number);
  const isDec = m === 12;
  return {
    cycleYear: isDec ? y + 1 : y,
    index: isDec ? 1 : m + 1,
    start: `${isDec ? y : y - 1}-12`,
  };
}

/**
 * Accumulated sum of a savings motivo (Recibos rows with comercio "Ahorros"
 * + descripcion + persona) within the dic→nov cycle of the given month.
 * Rows before the cycle start are excluded (the annual reset).
 */
export function savingsAccumulated(rows, bill, month) {
  const { start } = savingsCycle(month);
  let total = 0;
  for (const r of rows) {
    if (r.categoria !== 'Recibos' || r.comercio !== bill.comercio) continue;
    if (bill.descripcion && r.descripcion !== bill.descripcion) continue;
    if (bill.persona && r.persona !== bill.persona) continue;
    const k = monthKey(r.fecha);
    if (k < start || k > month) continue;
    total += r.monto || 0;
  }
  return total;
}

// ---------- Envelopes ----------

/** Envelope scheme (sobres) with optional user overrides merged in. */
export function envelopeScheme(overrides = {}) {
  const o = overrides || {};
  return {
    recibos: { ...ENVELOPES.recibos, amount: o.recibos ?? ENVELOPES.recibos.amount },
    super: {
      ...ENVELOPES.super,
      amount: o.super ?? ENVELOPES.super.amount,
      weeklyRule: o.weekly ?? ENVELOPES.super.weeklyRule,
    },
    extras: { ...ENVELOPES.extras, amount: o.extras ?? ENVELOPES.extras.amount },
    comida: { ...ENVELOPES.comida, amount: o.comida ?? ENVELOPES.comida.amount },
    viajes: { ...ENVELOPES.viajes, amount: o.viajes ?? ENVELOPES.viajes.amount },
    bloqueado: { ...ENVELOPES.bloqueado },
    abogado: { ...ENVELOPES.abogado },
    ahorros: { ...ENVELOPES.ahorros },
  };
}
