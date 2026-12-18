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

import { PALI_GROUP_BASE, PALI_KEYWORDS, ENVELOPES } from './config.js';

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

// ---------- Puntaje del mes ----------

/**
 * Monthly score (0-100): budget adherence vs the pro-rated Tope.
 *
 * - `dayOfMonth`: current day of the month for pace-awareness; pass null
 *   (or omit) for past months to compare against the full Tope.
 * - Penalty: for each category, `exceso = max(0, gastado − topePrr)` and the
 *   score loses `100 × exceso / Σ topePrr` points (rounded).
 * - Savings bonus: +2 per category that actually spent something and stays
 *   at ≤70% of its pro-rated Tope (max +10 with five categories). Empty
 *   categories get no bonus — mid-month zeros are not savings.
 * - Clamped to [0, 100]. Returns { score, detalles } with per-category
 *   points (negative = penalty, positive = bonus).
 */
export function monthScore(rows, month, topes, dayOfMonth = null) {
  const [y, m] = String(month).split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const day = dayOfMonth === null ? daysInMonth : Math.min(Math.max(1, dayOfMonth), daysInMonth);
  const ratio = day / daysInMonth;

  const per = [];
  for (const [categoria, tope] of Object.entries(topes || {})) {
    if (!tope) continue;
    const topeProrr = tope * ratio;
    const gastado = monthSpend(rows, month, [categoria]);
    const exceso = Math.max(0, gastado - topeProrr);
    const saving = gastado > 0 && gastado <= 0.7 * topeProrr;
    per.push({ categoria, topeProrr, gastado, exceso, saving });
  }

  const totalTope = per.reduce((s, p) => s + p.topeProrr, 0);
  if (!totalTope) return { score: null, detalles: [] };

  let score = 100;
  const detalles = [];
  for (const p of per) {
    if (p.exceso > 0) {
      const pts = Math.round((100 * p.exceso) / totalTope);
      score -= pts;
      detalles.push({ categoria: p.categoria, puntos: -pts });
    }
    if (p.saving) {
      score += 2;
      detalles.push({ categoria: p.categoria, puntos: 2 });
    }
  }
  score = Math.max(0, Math.min(100, Math.round(score)));
  return { score, detalles };
}

/** Score color zones (higher is better): ≥90 green, 70-89 yellow, <70 red. */
export function scoreStatus(score) {
  if (score === null || score === undefined) return { key: 'na' };
  if (score >= 90) return { key: 'green' };
  if (score >= 70) return { key: 'yellow' };
  return { key: 'red' };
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
 * Gauge color based on how much of the budget has been spent
 * (Gastado / Presupuesto):
 *   0%–50% spent    -> green
 *   >50%–75% spent  -> yellow
 *   >75% spent      -> red (approaching 100% of the budget catches attention)
 * Over budget stays red. Zero/unknown budget -> "na".
 */
export function spendStatus(spent, budget) {
  if (!budget || budget <= 0) return { key: 'na', ratio: null };
  const ratio = spent / budget;
  if (ratio <= 0.5) return { key: 'green', ratio };
  if (ratio <= 0.75) return { key: 'yellow', ratio };
  return { key: 'red', ratio };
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

// ---------- Events (outings) ----------

/**
 * Group the expense log by day, and split each day into "outings":
 * an outing starts on a travel row leaving home (descripcion like
 * "Casa - X") and ends on a travel row returning home ("X - Casa").
 * Everything in between belongs to that outing. Transactions before the
 * first trip (or days without trips) form an "En casa" outing.
 */
export function buildEvents(rows, { maxDays = 60 } = {}) {
  const days = new Map();
  for (const r of rows) {
    if (!r || !r.fecha || !r.categoria) continue;
    const key = dayKey(r.fecha);
    if (!days.has(key)) days.set(key, []);
    days.get(key).push(r);
  }
  const out = [];
  for (const [key, entries] of days) {
    entries.sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
    const outings = [];
    let current = null;
    for (const e of entries) {
      const isTrip = e.categoria === 'Viajes';
      const desc = String(e.descripcion || '');
      const startsHome = isTrip && /^casa\b/i.test(desc);
      const endsHome = isTrip && /-\s*casa$/i.test(desc);
      if (isTrip && startsHome && !endsHome) {
        if (current) outings.push(current);
        current = { label: desc, entries: [e] };
      } else if (isTrip && endsHome) {
        if (current) {
          current.entries.push(e);
          outings.push(current);
          current = null;
        } else {
          outings.push({ label: 'Viaje de vuelta', entries: [e] });
        }
      } else {
        if (!current) current = { label: 'En casa', entries: [] };
        current.entries.push(e);
      }
    }
    if (current) outings.push(current);
    const total = entries.reduce((s, e) => s + (e.monto || 0), 0);
    out.push({ day: key, outings, total, count: entries.length });
  }
  out.sort((a, b) => (a.day < b.day ? 1 : -1)); // most recent first
  return out.slice(0, maxDays);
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
