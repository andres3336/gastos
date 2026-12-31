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

import {
  ENVELOPES,
  PERSONA_MASK,
  PERSONA_OTROS,
  SAVINGS_COMERCIOS,
  CONSUMABLE_CATEGORIES,
  DATA_START_MONTH,
  TRIP_ESSENTIAL_MOTIVES,
  FIXED_SAVINGS,
} from './config.js';

const MONTHS_ES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const MONTHS_LONG_ES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const DAYS_ES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const SAVINGS_COMERCIO_SET = new Set(SAVINGS_COMERCIOS.map((c) => c.toLowerCase()));

const isSavingsComercio = (comercio) => SAVINGS_COMERCIO_SET.has(String(comercio || '').trim().toLowerCase());

/** True for any row in the merged Sobres category (current or legacy labels). */
function isSobresRow(r) {
  if (!r) return false;
  return r.categoria === 'Sobres' || r.categoria === 'Recibos' || r.categoria === 'Ahorros';
}

/** True when a raw row belongs to Ahorros (current or legacy raw labels). */
function isSavingsRow(r) {
  if (!r) return false;
  if (r.categoria === 'Ahorros') return true;
  return (r.categoria === 'Sobres' || r.categoria === 'Recibos') && isSavingsComercio(r.comercio);
}

/** True for a fixed-bill row inside Sobres (not savings). */
function isServiceSobresRow(r) {
  return isSobresRow(r) && !isSavingsRow(r);
}

/** True when a fixed-bill entry describes an Ahorros motivo. */
function isSavingsBill(bill) {
  return isSavingsComercio(bill?.comercio);
}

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
    const rawCategoria = String(cells[0] || '').trim();
    const fechaRaw = String(cells[1] || '').trim();
    if (!rawCategoria || !fechaRaw) continue;
    const fecha = parseFecha(fechaRaw);
    const monto = parseMonto(cells[5]);
    if (!fecha || monto === null) continue;
    const comercio = String(cells[3] || '').trim();
    // Recibos and Ahorros were merged into a single Sobres category. Normalize
    // legacy raw labels too (savings rows keep comercio BCR / Sobres / Ahorro).
    const categoria = rawCategoria === 'Recibos' || rawCategoria === 'Ahorros' || rawCategoria === 'Sobres'
      ? 'Sobres'
      : rawCategoria;
    out.push({
      categoria,
      fecha,
      fechaRaw,
      persona: String(cells[2] || '').trim(),
      comercio,
      descripcion: String(cells[4] || '').trim(),
      monto,
    });
  }
  return out;
}

/**
 * Clean the pali.csv rows (item-level supermarket detail).
 * Columns: Fecha,Grupo,Comercio,Descripcion,Monto
 * The Grupo value is kept verbatim: the PWA never reclassifies or filters
 * items, the sheet is the single source of truth (the "Casa" quirk included).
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

/** Normalize a single persona bucket or an array into a Set (empty = all). */
function personaFilter(persona) {
  if (persona === null || persona === undefined || persona === '') return null;
  const list = Array.isArray(persona) ? persona.filter(Boolean) : [persona];
  return list.length ? new Set(list) : null;
}

/** True when a monto falls inside an inclusive { min, max } range. */
function inAmountRange(monto, range) {
  if (!range) return true;
  const value = monto || 0;
  return value >= (range.min ?? Number.NEGATIVE_INFINITY)
    && (range.max === null || range.max === undefined || value <= range.max);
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

/** Full month label: "2026-12" -> "Diciembre 2026". */
export function fmtLongMonthLabel(month) {
  const [y, m] = String(month).split('-').map(Number);
  if (!y || !m) return '';
  return `${MONTHS_LONG_ES[m - 1]} ${y}`;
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

/**
 * Readable label for the sheet's ALL-CAPS text: collapses whitespace and
 * turns "LECHE ENTERA 1L" into "Leche entera 1L". Mixed-case text is kept
 * as-is, and tokens with digits (units like 1L / 500ML) keep their casing.
 */
export function humanizeText(value) {
  const s = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!s || s !== s.toUpperCase()) return s;
  return s.split(' ').map((word, i) => {
    if (/\d/.test(word)) return word;
    const lower = word.toLocaleLowerCase('es');
    return i === 0
      ? lower.charAt(0).toLocaleUpperCase('es') + lower.slice(1)
      : lower;
  }).join(' ');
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

/**
 * Budget color tone from the spent/budget ratio: green ≤60%, yellow ≤80%,
 * red above 80%. No budget -> green (the bar stays neutral/empty).
 */
export function budgetTone(spent, budget) {
  if (!budget || budget <= 0) return 'green';
  const pct = (spent / budget) * 100;
  return pct <= 60 ? 'green' : pct <= 80 ? 'yellow' : 'red';
}

/**
 * Shared snapshot for one category: the sheet's Tope, the month's spend and
 * the derived restante/pct/tone. This is the single source Mes and Super use
 * for their budget hero.
 */
export function categoryBudget(rows, calculos, month, categoria) {
  const tope = (calculos?.semaforo || []).find(
    (r) => r && r.categoria === categoria && typeof r.tope === 'number' && r.tope > 0
  )?.tope || 0;
  const gastado = monthSpend(rows, month, [categoria]);
  return {
    categoria,
    tope,
    gastado,
    over: tope > 0 && gastado > tope,
    restante: tope > 0 ? tope - gastado : null,
    pct: tope > 0 ? Math.min(100, Math.max(0, (gastado / tope) * 100)) : 0,
    tone: budgetTone(gastado, tope),
  };
}

/**
 * Donut breakdown for one category/month.
 *
 * - Super: one slice per product group when `groups` (paliGroupBreakdown) is
 *   given; otherwise falls back to a single "Compras" slice.
 * - Other categories: one slice per RAW persona (no mask, all included).
 * - Under budget: adds a "Restante" slice (tope - gastado) so slices sum to
 *   the budget.
 * - Over budget: no Restante; `excedente` is the amount over the tope and the
 *   ring is scaled to the spend (full circle).
 * - No tope: ring scaled to the spend, no Restante.
 *
 * `base` is the denominator for slice arcs; `pct` is the real (unclamped)
 * percentage of budget spent, or null when there is no tope.
 */
export function categoryDonut(rows, calculos, month, categoria, { groups = null } = {}) {
  const snap = categoryBudget(rows, calculos, month, categoria);
  const monthList = monthRows(rows, month, null, [categoria]);
  let parts;
  if (categoria === 'Super') {
    parts = Array.isArray(groups) && groups.length
      ? groups.map((group) => ({
        key: group.grupo,
        label: humanizeText(String(group.grupo || '?').trim() || '?'),
        total: group.total,
      }))
      : [{ key: 'Compras', label: 'Compras', total: snap.gastado }];
  } else {
    parts = rawPersonBreakdown(monthList).map((p) => ({ key: p.persona, label: p.persona, total: p.total }));
  }
  const slices = parts
    .filter((p) => p.total > 0)
    .map((p) => ({ ...p, kind: 'spend' }));
  const restante = snap.tope > 0 && !snap.over ? Math.max(0, snap.tope - snap.gastado) : 0;
  if (restante > 0) {
    slices.push({ key: 'Restante', label: 'Restante', total: restante, kind: 'restante' });
  }
  const base = snap.tope > 0
    ? (snap.over ? snap.gastado : snap.tope)
    : snap.gastado;
  const pct = snap.tope > 0 ? Math.round((snap.gastado / snap.tope) * 100) : null;
  return {
    categoria,
    tope: snap.tope,
    gastado: snap.gastado,
    pct,
    over: snap.over,
    restante: snap.restante,
    excedente: snap.over ? snap.gastado - snap.tope : 0,
    base,
    slices,
  };
}

/**
 * Daily stacked series for the compact bar chart (always days 1–31, even on
 * shorter months). `rows` are pali items (Super, keyField "grupo") or raw
 * rows (other categories, keyField "persona"). Keys are sorted by total desc,
 * count desc, key A-Z (same order as the donut/legend); each day's segments
 * follow that order and skip zero amounts.
 */
export function dailyStackedSeries(rows, month, keyField = 'persona') {
  const DAYS = 31;
  const prefix = `${month}-`;
  const dayMaps = Array.from({ length: DAYS }, () => new Map());
  const totals = new Map();
  const counts = new Map();
  for (const r of rows || []) {
    if (!r || !r.fecha || !r.fecha.startsWith(prefix)) continue;
    const day = Number(r.fecha.slice(8, 10));
    if (!(day >= 1 && day <= DAYS)) continue;
    const key = String(r[keyField] || '').trim() || '?';
    const monto = r.monto || 0;
    const map = dayMaps[day - 1];
    map.set(key, (map.get(key) || 0) + monto);
    totals.set(key, (totals.get(key) || 0) + monto);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const keys = [...totals.entries()]
    .sort((a, b) => b[1] - a[1]
      || (counts.get(b[0]) || 0) - (counts.get(a[0]) || 0)
      || a[0].localeCompare(b[0], 'es'))
    .map(([key, total]) => ({ key, total }));
  const days = dayMaps.map((map, i) => {
    const segments = keys
      .map(({ key }) => ({ key, total: map.get(key) || 0 }))
      .filter((s) => s.total > 0);
    return {
      day: i + 1,
      total: segments.reduce((sum, s) => sum + s.total, 0),
      segments,
    };
  });
  return { days, keys };
}

/**
 * Cumulative monthly spend vs budget pace for days 1–31 (fixed 31 days).
 * `pace` is the straight line tope × day / 31. Returns one entry per day with
 * that day's amount, the running cumulative and the pace value.
 */
export function dailyCumulativeSeries(rows, month, tope = 0) {
  const DAYS = 31;
  const prefix = `${month}-`;
  const perDay = new Array(DAYS).fill(0);
  for (const r of rows || []) {
    if (!r || !r.fecha || !r.fecha.startsWith(prefix)) continue;
    const day = Number(r.fecha.slice(8, 10));
    if (!(day >= 1 && day <= DAYS)) continue;
    perDay[day - 1] += r.monto || 0;
  }
  const budget = Number(tope) || 0;
  let cumulative = 0;
  const days = perDay.map((amount, i) => {
    const day = i + 1;
    cumulative += amount;
    return {
      day,
      amount,
      cumulative,
      pace: budget > 0 ? (budget * day) / DAYS : 0,
    };
  });
  return { tope: budget, days };
}

/**
 * Cumulative daily spend split by entity (days 1–31): stacked areas for the
 * "Por persona / Por grupo" card. Key order matches dailyStackedSeries; each
 * day carries every key with its cumulative `total` and that day's `amount`.
 */
export function dailyCumulativeByKey(rows, month, keyField = 'persona') {
  const DAYS = 31;
  const prefix = `${month}-`;
  const dayAmounts = Array.from({ length: DAYS }, () => new Map());
  const totals = new Map();
  const counts = new Map();
  for (const r of rows || []) {
    if (!r || !r.fecha || !r.fecha.startsWith(prefix)) continue;
    const day = Number(r.fecha.slice(8, 10));
    if (!(day >= 1 && day <= DAYS)) continue;
    const key = String(r[keyField] || '').trim() || '?';
    const monto = r.monto || 0;
    const map = dayAmounts[day - 1];
    map.set(key, (map.get(key) || 0) + monto);
    totals.set(key, (totals.get(key) || 0) + monto);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const keys = [...totals.entries()]
    .sort((a, b) => b[1] - a[1]
      || (counts.get(b[0]) || 0) - (counts.get(a[0]) || 0)
      || a[0].localeCompare(b[0], 'es'))
    .map(([key, total]) => ({ key, total }));
  const running = new Map(keys.map(({ key }) => [key, 0]));
  const days = dayAmounts.map((map, i) => {
    const segments = keys.map(({ key }) => {
      const amount = map.get(key) || 0;
      const total = running.get(key) + amount;
      running.set(key, total);
      return { key, amount, total };
    });
    return {
      day: i + 1,
      total: segments.reduce((sum, s) => sum + s.total, 0),
      segments,
    };
  });
  return { keys, days };
}

/**
 * Keep the top `n` groups by total and fold the rest into a single "Otros"
 * group (total/count summed). Input is expected sorted largest first
 * (paliGroupBreakdown); when there are ≤ n groups it returns them unchanged.
 */
export function topGroupsWithOthers(groups, n = 5) {
  const sorted = [...(groups || [])].sort((a, b) => (b.total || 0) - (a.total || 0));
  if (sorted.length <= n) return sorted;
  const top = sorted.slice(0, n);
  const rest = sorted.slice(n);
  const total = rest.reduce((sum, g) => sum + (g.total || 0), 0);
  if (total <= 0) return top;
  const count = rest.reduce((sum, g) => sum + (g.count || 0), 0);
  return [...top, { grupo: 'Otros', total, count }];
}

/**
 * Weekly stacked series for the compact bar chart: 31 days split into 4
 * weeks (1–7, 8–15, 16–23, 24–31). Key order matches dailyStackedSeries;
 * each week's segments skip zero amounts.
 */
export function weeklyStackedSeries(rows, month, keyField = 'persona') {
  const WEEKS = [
    { n: 1, from: 1, to: 7 },
    { n: 2, from: 8, to: 15 },
    { n: 3, from: 16, to: 23 },
    { n: 4, from: 24, to: 31 },
  ];
  const prefix = `${month}-`;
  const weekMaps = WEEKS.map(() => new Map());
  const totals = new Map();
  const counts = new Map();
  for (const r of rows || []) {
    if (!r || !r.fecha || !r.fecha.startsWith(prefix)) continue;
    const day = Number(r.fecha.slice(8, 10));
    const weekIndex = WEEKS.findIndex((w) => day >= w.from && day <= w.to);
    if (weekIndex < 0) continue;
    const key = String(r[keyField] || '').trim() || '?';
    const monto = r.monto || 0;
    const map = weekMaps[weekIndex];
    map.set(key, (map.get(key) || 0) + monto);
    totals.set(key, (totals.get(key) || 0) + monto);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const keys = [...totals.entries()]
    .sort((a, b) => b[1] - a[1]
      || (counts.get(b[0]) || 0) - (counts.get(a[0]) || 0)
      || a[0].localeCompare(b[0], 'es'))
    .map(([key, total]) => ({ key, total }));
  const weeks = WEEKS.map((w, i) => {
    const map = weekMaps[i];
    const segments = keys
      .map(({ key }) => ({ key, total: map.get(key) || 0 }))
      .filter((s) => s.total > 0);
    return {
      ...w,
      label: `Sem ${w.n}`,
      total: segments.reduce((sum, s) => sum + s.total, 0),
      segments,
    };
  });
  return { weeks, keys };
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

/** Sorted month keys present in the rows. */
export function monthKeysInData(rows) {
  return [...new Set((rows || []).map((r) => r && monthKey(r.fecha)).filter(Boolean))].sort();
}

/** First and last month keys present in the data. */
export function monthsInData(rows) {
  const keys = monthKeysInData(rows);
  return { first: keys[0] || null, last: keys[keys.length - 1] || null };
}

// ---------- Calendario de gasto (estilo GitHub) ----------

/**
 * Daily totals of a month: [{ day, total }] for each day that exists in the
 * real month (1..28/29/30/31), optionally filtered to `categorias`, to one
 * persona bucket or an array of buckets (see `personaBucket`), and to an
 * inclusive `amountRange` ({ min, max }; max null = no upper limit). Days
 * without rows get total 0.
 */
export function monthDayTotals(rows, month, categorias = null, persona = null, amountRange = null) {
  const personas = personaFilter(persona);
  const map = new Map();
  for (const r of rows) {
    if (!r || !r.fecha || !r.fecha.startsWith(`${month}-`)) continue;
    if (categorias && !categorias.includes(r.categoria)) continue;
    if (personas && !personas.has(personaBucket(r.persona))) continue;
    if (!inAmountRange(r.monto, amountRange)) continue;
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
 * Levels are THREE FIXED TONES (traffic light) based on the day's total spend:
 *   0 = no spend that day (dim cell)
 *   1 = green  — 1–10,000
 *   2 = yellow — 10,001–30,000
 *   3 = red    — 30,001 and above
 */
export function calendarGrid(month, totals) {
  const [y, m] = String(month).split('-').map(Number);
  const firstDow = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); // 0=Sun..6=Sat
  const lead = (firstDow + 6) % 7; // Monday-first index

  const cells = [];
  for (let i = 0; i < lead; i++) {
    cells.push({ day: null, total: 0, level: 0, empty: true });
  }
  for (const t of totals) {
    let level = 0;
    if (t.total > 0) {
      level = t.total <= 10000 ? 1 : t.total <= 30000 ? 2 : 3;
    }
    cells.push({ day: t.day, total: t.total, level, empty: false });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ day: null, total: 0, level: 0, empty: true });
  }
  return cells;
}

// ---------- Quincenas (día 1–15 y 16–fin) ----------

/** Quincena number (1 or 2) of a normalized `YYYY-MM-DDTHH:mm` date. */
export function quincenaOf(fecha) {
  const day = Number(String(fecha || '').slice(8, 10));
  if (!day) return null;
  return day <= 15 ? 1 : 2;
}

/**
 * Split items into the two monthly quincenas:
 * - Quincena 1: days 1–15
 * - Quincena 2: days 16–end
 * `getFecha` defaults to `item.fecha`. Items without a valid day are skipped.
 */
export function groupByQuincena(items, getFecha = (item) => item && item.fecha) {
  const groups = [
    { n: 1, label: 'Quincena 1', rows: [] },
    { n: 2, label: 'Quincena 2', rows: [] },
  ];
  for (const item of items || []) {
    const q = quincenaOf(getFecha(item));
    if (q) groups[q - 1].rows.push(item);
  }
  return groups;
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

/** Sheet Tope for Sobres, falling back to the legacy Recibos + Ahorros rows. */
function semaforoTope(topes, categoria) {
  if (categoria === 'Sobres') {
    if (topes.has('Sobres')) return topes.get('Sobres') || 0;
    return (topes.get('Recibos') || 0) + (topes.get('Ahorros') || 0);
  }
  return topes.get(categoria) || 0;
}

/**
 * Actual month totals broken down by consumable category plus Sobres
 * (fixed bills + savings merged).
 */
export function monthDistributionBreakdown(rows, month) {
  const breakdown = Object.fromEntries(CONSUMABLE_CATEGORIES.map((c) => [c, 0]));
  let sobres = 0;
  for (const r of rows) {
    if (!r || !r.fecha || !r.fecha.startsWith(`${month}-`)) continue;
    const monto = r.monto || 0;
    if (CONSUMABLE_CATEGORIES.includes(r.categoria)) breakdown[r.categoria] += monto;
    else if (isSobresRow(r)) sobres += monto;
  }
  const total = CONSUMABLE_CATEGORIES.reduce((sum, c) => sum + breakdown[c], 0) + sobres;
  return { ...breakdown, sobres, total };
}

/**
 * Actual month totals for the distribution bar/donut: consumables aggregated
 * plus Sobres. Uses `monthDistributionBreakdown` for consistent totals.
 */
export function monthDistribution(rows, month) {
  const breakdown = monthDistributionBreakdown(rows, month);
  const consumo = CONSUMABLE_CATEGORIES
    .reduce((sum, categoria) => sum + breakdown[categoria], 0);
  return {
    consumo,
    sobres: breakdown.sobres,
    total: breakdown.total,
  };
}

/**
 * Budget breakdown for the distribution bar/donuts: consumibles and Sobres
 * from the sheet's Topes (calculos column L), plus whatever remains
 * (Queda / other rows). `total` is the sum of every Tope and the fixed centre.
 */
export function budgetDistribution(calculos) {
  const topes = new Map(
    (calculos?.semaforo || []).map((r) => [r.categoria, r.tope || 0])
  );
  const total = [...topes.values()].reduce((s, v) => s + v, 0);
  const consumo = CONSUMABLE_CATEGORIES.reduce((s, c) => s + (topes.get(c) || 0), 0);
  const sobres = semaforoTope(topes, 'Sobres');
  const topePorCategoria = Object.fromEntries(
    (calculos?.semaforo || []).map((r) => [r.categoria, r.tope || 0])
  );
  return {
    consumo,
    sobres,
    restante: Math.max(0, total - consumo - sobres),
    total,
    topes: topePorCategoria,
  };
}

/**
 * Columns for the Mes Presupuesto card. Every column is centered on the
 * available amount (tope − gastado): positive/zero means room left, negative
 * means over budget. Ahorros keeps a neutral tone (saving is not bad).
 *
 * Restante is the column-wise sum of the six category rows: sobre =
 * Σ category topes, gastado = Σ category spent (including excess) and
 * disponible = sobre − gastado, so every column adds up.
 * `*K` fields are the same values in thousands rounded to nearest, used for
 * the card so every column's numbers add up visually.
 */
export function budgetCardItems(breakdown, budget) {
  const totalBudget = budget.total || 0;
  const rawItems = [
    {
      label: 'Sobres',
      spent: breakdown.sobres || 0,
      tope: budget.sobres || 0,
    },
    ...CONSUMABLE_CATEGORIES.map((categoria) => ({
      label: categoria,
      spent: breakdown[categoria] || 0,
      tope: budget.topes?.[categoria] || 0,
    })),
  ].sort((a, b) => a.label.localeCompare(b.label, 'es'));

  const items = rawItems.map((item) => {
    const tope = item.tope || 0;
    const spent = item.spent || 0;
    const hasTope = tope > 0;
    const tone = item.gray ? null
      : hasTope ? budgetTone(spent, tope) : null;
    const pct = hasTope ? Math.round((spent / tope) * 100) : null;
    const disponible = hasTope ? tope - spent : null;
    const rawFill = hasTope ? (spent / tope) * 100 : 0;
    const fill = spent <= 0 ? 0 : Math.min(100, Math.max(0, rawFill));
    const spentK = Math.round(spent / 1000);
    const topeK = Math.round(tope / 1000);
    const disponibleK = hasTope ? topeK - spentK : null;
    return { ...item, tope, spent, disponible, disponibleK, spentK, topeK, tone, pct, fill };
  });

  const totalSpent = items.reduce((sum, item) => sum + item.spent, 0);
  const totalSpentK = items.reduce((sum, item) => sum + item.spentK, 0);
  const totalTope = items.reduce((sum, item) => sum + item.tope, 0);
  const totalTopeK = items.reduce((sum, item) => sum + item.topeK, 0);
  const rest = {
    label: 'Restante',
    rest: true,
    spent: totalSpent,
    tope: totalTope,
    spentK: totalSpentK,
    topeK: totalTopeK,
    disponible: totalTope > 0 ? totalTope - totalSpent : null,
    disponibleK: totalTopeK > 0 ? totalTopeK - totalSpentK : null,
    tone: totalTope > 0 ? budgetTone(totalSpent, totalTope) : null,
    pct: totalTope > 0 ? Math.round((totalSpent / totalTope) * 100) : null,
    fill: totalTope > 0
      ? Math.min(100, Math.max(0, (totalSpent / totalTope) * 100))
      : 0,
  };
  return [...items, rest];
}

/**
 * Spend per category for the Balance bar chart, in a fixed display order:
 * the consumables (Super, Comida, Viajes, Extras), then Sobres.
 * `presupuesto` is that category's Tope in the sheet (0 when missing).
 */
export function balanceCategories(calculos, rows, month) {
  const topes = new Map(
    (calculos?.semaforo || []).map((r) => [r.categoria, r.tope || 0])
  );
  const actual = monthDistribution(rows, month);
  const spent = new Map(
    CONSUMABLE_CATEGORIES.map((c) => [c, monthSpend(rows, month, [c])])
  );
  spent.set('Sobres', actual.sobres);
  return [...CONSUMABLE_CATEGORIES, 'Sobres'].map((categoria) => ({
    categoria,
    gastado: spent.get(categoria) || 0,
    presupuesto: semaforoTope(topes, categoria),
  }));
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
    if (!isSobresRow(r)) continue;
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
    if (!isServiceSobresRow(r)) continue;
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

// ---------- Pali product groups ----------

/**
 * Totals and item counts per product group for a list of Pali items. The
 * `grupo` value is used verbatim from the sheet; missing/blank groups fall
 * back to "?". Sorted from largest to smallest, ties A-Z.
 */
export function paliGroupBreakdown(items) {
  const map = new Map();
  for (const item of items || []) {
    const grupo = String(item.grupo || '').trim() || '?';
    const entry = map.get(grupo) || { grupo, total: 0, count: 0 };
    entry.total += item.monto || 0;
    entry.count += 1;
    map.set(grupo, entry);
  }
  return [...map.values()]
    .sort((a, b) => b.total - a.total || a.grupo.localeCompare(b.grupo, 'es'));
}

/** Totals per product group ({ grupo, total }), largest first, ties A-Z. */
export function paliGroupTotals(items) {
  return paliGroupBreakdown(items).map(({ grupo, total }) => ({ grupo, total }));
}

/**
 * Month-level product rankings for the Super tab.
 * - `byCount`: most purchased descriptions (appearances).
 * - `byPrice`: highest average amount per purchase (price proxy — the sheet
 *   has no unit price).
 * Descriptions are grouped case-insensitively; the first spelling is kept.
 */
export function paliProductRankings(items, n = 5) {
  const map = new Map();
  for (const item of items || []) {
    const descripcion = String(item.descripcion || '').trim() || '—';
    const key = descripcion.toLocaleLowerCase('es');
    const entry = map.get(key) || { descripcion, count: 0, total: 0 };
    entry.count += 1;
    entry.total += item.monto || 0;
    map.set(key, entry);
  }
  const products = [...map.values()].map((product) => ({
    ...product,
    average: product.count > 0 ? product.total / product.count : 0,
  }));
  const byCount = [...products]
    .sort((a, b) => b.count - a.count
      || b.total - a.total
      || a.descripcion.localeCompare(b.descripcion, 'es'))
    .slice(0, n);
  const byPrice = [...products]
    .sort((a, b) => b.average - a.average
      || b.count - a.count
      || a.descripcion.localeCompare(b.descripcion, 'es'))
    .slice(0, n);
  return { byCount, byPrice };
}

/** Group A-Z, then description A-Z; blank groups go last. */
export function sortPaliItems(items) {
  const groupKey = (item) => String(item.grupo || '').trim() || '\uffff';
  return [...(items || [])].sort((a, b) => {
    const byGroup = groupKey(a).localeCompare(groupKey(b), 'es', { sensitivity: 'base' });
    if (byGroup) return byGroup;
    return String(a.descripcion || '').localeCompare(String(b.descripcion || ''), 'es', { sensitivity: 'base' });
  });
}

/**
 * Group Pali items by receipt (same normalized timestamp). Receipts are
 * newest first and each receipt's items come sorted Group A-Z / Description
 * A-Z, ready for the invoice table.
 */
export function paliReceipts(items) {
  const byReceipt = new Map();
  for (const item of items || []) {
    if (!item || !item.fecha) continue;
    if (!byReceipt.has(item.fecha)) {
      byReceipt.set(item.fecha, { fecha: item.fecha, items: [] });
    }
    byReceipt.get(item.fecha).items.push(item);
  }
  return [...byReceipt.values()]
    .map((receipt) => ({ ...receipt, items: sortPaliItems(receipt.items) }))
    .sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0));
}

// ---------- Movimientos del mes (tabla del calendario) ----------

/**
 * Raw rows of a month (optionally a single `day`), newest first — Z-A by
 * normalized `fecha`. Optionally filtered to `categorias`, to one persona
 * bucket or an array of buckets (see `personaBucket`), and to an inclusive
 * `amountRange` ({ min, max }; max null = no upper limit). No default
 * category filter: no filters means the whole raw (Recibos included). Sorting
 * on the fixed "YYYY-MM-DDTHH:mm" strings is chronological, so a plain string
 * comparison gives the Z-A order.
 */
export function monthRows(rows, month, day = null, categorias = null, persona = null, amountRange = null) {
  const prefix = day === null || day === undefined
    ? `${month}-`
    : `${month}-${String(day).padStart(2, '0')}`;
  const personas = personaFilter(persona);
  return rows
    .filter((r) => r && r.fecha && r.fecha.startsWith(prefix)
      && (!categorias || categorias.includes(r.categoria))
      && (!personas || personas.has(personaBucket(r.persona)))
      && inAmountRange(r.monto, amountRange))
    .sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
}

/**
 * Collapse item-level Super rows into one row per purchase (same normalized
 * timestamp, comercio and persona), summing `monto`. Non-Super rows pass
 * through unchanged. Purchase rows carry `itemCount` and a search-only
 * `productos` string (the product detail is not shown in the table).
 */
export function groupSuperPurchases(rows) {
  const out = [];
  const purchases = new Map();
  for (const r of rows || []) {
    if (!r) continue;
    if (r.categoria !== 'Super') {
      out.push(r);
      continue;
    }
    const key = [
      r.fecha || '',
      String(r.comercio || '').trim().toLowerCase(),
      String(r.persona || '').trim().toLowerCase(),
    ].join('|');
    let entry = purchases.get(key);
    if (!entry) {
      entry = { ...r, descripcion: '', monto: 0, itemCount: 0, productos: '' };
      purchases.set(key, entry);
      out.push(entry);
    }
    entry.monto += r.monto || 0;
    entry.itemCount += 1;
    const desc = String(r.descripcion || '').trim();
    if (desc) entry.productos = entry.productos ? `${entry.productos} ${desc}` : desc;
  }
  return out;
}

/**
 * Rows of a month ready for the Transacciones table: Super collapses to one
 * row per purchase, newest first.
 */
export function transactionsMonthRows(raw, month) {
  const rows = (raw || []).filter((r) => r && r.fecha && r.fecha.startsWith(`${month}-`));
  return groupSuperPurchases(rows).sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
}

// ---------- Recibos del mes (checklist de pagos fijos) ----------

/** Match a raw row against a savings motivo (descripcion + persona). */
function savingsRowMatches(r, bill) {
  if (!isSavingsRow(r)) return false;
  if (bill.descripcion && r.descripcion !== bill.descripcion) return false;
  if (bill.persona && r.persona !== bill.persona) return false;
  return true;
}

/** Match a raw row against a fixed bill or savings motivo. */
function billRowMatches(r, bill) {
  if (isSavingsBill(bill)) return savingsRowMatches(r, bill);
  return isServiceSobresRow(r)
    && r.comercio === bill.comercio
    && (!bill.descripcion || r.descripcion === bill.descripcion)
    && (!bill.persona || r.persona === bill.persona);
}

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
    (r) => billRowMatches(r, bill)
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
    .filter((r) => billRowMatches(r, bill)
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

/**
 * Expected monthly amount for a fixed bill from the sheet's Recibos block
 * (calculos columna D). Matches by `bill.meta` (sheet alias, e.g. ESPH →
 * SINPE) or `bill.comercio`, plus persona when given. Null when absent.
 */
export function billExpected(calculos, bill) {
  const desc = bill.meta || bill.comercio;
  const row = (calculos?.sobres || []).find((r) => (
    String(r.sobre || '').trim().toLowerCase() === 'recibos'
    && r.descripcion === desc
    && (!bill.persona || r.persona === bill.persona)
    && typeof r.mensual === 'number'
    && r.mensual > 0
  ));
  return row ? row.mensual : null;
}

/**
 * Next-month forecast for a fixed bill: a single CRC number or null when
 * there is no reference at all.
 * - Variable (AYA, CNFL, ESPH): the average of the last `n` payments; the
 *   sheet's expected amount only when there are no payments yet.
 * - Fijo (Kolbi, Telecable, IPTV): the sheet's expected amount first; the
 *   average of the last `n` payments when the sheet has no row for it.
 */
export function billMonthlyForecast(rows, calculos, bill, month, n = 3) {
  if (bill.kind === 'variable') {
    const average = billAverage(rows, bill, month, n);
    return average !== null ? average : billExpected(calculos, bill);
  }
  const expected = billExpected(calculos, bill);
  return expected !== null ? expected : billAverage(rows, bill, month, n);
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
 * Accumulated sum of a savings motivo (Ahorros rows, including legacy raw
 * rows under Recibos with comercio BCR / Sobres / Ahorro) within the dic→nov
 * cycle of the given month. Rows before the cycle start are excluded (the
 * annual reset).
 */
export function savingsAccumulated(rows, bill, month) {
  const { start } = savingsCycle(month);
  let total = 0;
  for (const r of rows) {
    if (!savingsRowMatches(r, bill)) continue;
    const k = monthKey(r.fecha);
    if (k < start || k > month) continue;
    total += r.monto || 0;
  }
  return total;
}

/**
 * Annual savings target for a fixed savings motivo, taken from the sheet's
 * monthly amount (calculos columna D) × 12. Matches the sheet Ahorros row by
 * motivo (`bill.meta`, falling back to `descripcion`) and persona. Returns
 * null when the sheet has no monthly amount for it.
 */
export function savingsTarget(calculos, bill) {
  const meta = bill.meta || bill.descripcion;
  const row = (calculos?.sobres || []).find((r) => (
    String(r.sobre || '').trim().toLowerCase() === 'ahorros'
    && r.descripcion === meta
    && (!bill.persona || r.persona === bill.persona)
    && typeof r.mensual === 'number'
    && r.mensual > 0
  ));
  return row ? row.mensual * 12 : null;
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
    },
    extras: { ...ENVELOPES.extras, amount: o.extras ?? ENVELOPES.extras.amount },
    comida: { ...ENVELOPES.comida, amount: o.comida ?? ENVELOPES.comida.amount },
    viajes: { ...ENVELOPES.viajes, amount: o.viajes ?? ENVELOPES.viajes.amount },
    bloqueado: { ...ENVELOPES.bloqueado },
    abogado: { ...ENVELOPES.abogado },
    ahorros: { ...ENVELOPES.ahorros },
  };
}

// ---------- Viajes (trips) ----------

/** Weekday labels, Monday first (index 0 = Lun). */
const TRIP_DOW_LABELS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

/**
 * Ascending window of `count` month keys ending at `endMonth`, never going
 * before `fromMonth` (DATA_START_MONTH by default). An endMonth before
 * fromMonth or a non-positive count gives [].
 */
export function monthWindow(endMonth, count = 6, fromMonth = DATA_START_MONTH) {
  if (!endMonth || !(count > 0)) return [];
  if (endMonth < fromMonth) return [];
  const months = [endMonth];
  while (months.length < count) {
    const prev = prevMonth(months[months.length - 1]);
    if (prev < fromMonth) break;
    months.push(prev);
  }
  return months.reverse();
}

/**
 * Trips grouped by person bucket (PERSONA_MASK: Andres/Trabajo/Salidas →
 * Andres, Mari/Medico → Mari). Each person carries its raw motives sorted by
 * total (ties A-Z). People sorted by total desc, ties A-Z.
 */
export function tripPersonBreakdown(trips) {
  const map = new Map();
  for (const t of trips || []) {
    if (!t) continue;
    const persona = personaBucket(t.persona) || PERSONA_OTROS;
    let entry = map.get(persona);
    if (!entry) {
      entry = { total: 0, count: 0, motives: new Map() };
      map.set(persona, entry);
    }
    const monto = t.monto || 0;
    entry.total += monto;
    entry.count += 1;
    const motive = String(t.persona || '').trim() || '?';
    let motiveEntry = entry.motives.get(motive);
    if (!motiveEntry) {
      motiveEntry = { motive, total: 0, count: 0 };
      entry.motives.set(motive, motiveEntry);
    }
    motiveEntry.total += monto;
    motiveEntry.count += 1;
  }
  return [...map.entries()]
    .map(([persona, entry]) => ({
      persona,
      total: entry.total,
      count: entry.count,
      average: entry.count > 0 ? entry.total / entry.count : 0,
      motives: [...entry.motives.values()]
        .map((m) => ({ ...m, average: m.count > 0 ? m.total / m.count : 0 }))
        .sort((a, b) => b.total - a.total || a.motive.localeCompare(b.motive, 'es')),
    }))
    .sort((a, b) => b.total - a.total || a.persona.localeCompare(b.persona, 'es'));
}

/**
 * Trips grouped by raw motive (`persona`, trimmed, "?" when empty): totals,
 * counts, averages, trips per month over `months` (null → null) and a
 * Monday-first weekday profile computed from the normalized date in UTC
 * (timezone-proof). Sorted by count desc, total desc, motive A-Z.
 */
export function tripMotiveBreakdown(trips, months = null) {
  const map = new Map();
  for (const t of trips || []) {
    if (!t) continue;
    const motive = String(t.persona || '').trim() || '?';
    let entry = map.get(motive);
    if (!entry) {
      entry = {
        total: 0,
        count: 0,
        weekdays: TRIP_DOW_LABELS.map((label, index) => ({ index, label, count: 0, total: 0 })),
      };
      map.set(motive, entry);
    }
    const monto = t.monto || 0;
    entry.total += monto;
    entry.count += 1;
    const [y, m, d] = String(t.fecha || '').slice(0, 10).split('-').map(Number);
    if (y && m && d) {
      const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Dom..6=Sáb
      const index = (dow + 6) % 7; // Monday-first
      entry.weekdays[index].count += 1;
      entry.weekdays[index].total += monto;
    }
  }
  const monthsLength = Array.isArray(months) ? months.length : 0;
  return [...map.entries()]
    .map(([motive, entry]) => ({
      motive,
      person: personaBucket(motive) || PERSONA_OTROS,
      total: entry.total,
      count: entry.count,
      average: entry.count > 0 ? entry.total / entry.count : 0,
      averagePerMonth: monthsLength > 0 ? entry.count / monthsLength : null,
      weekdays: entry.weekdays,
    }))
    .sort((a, b) => b.count - a.count || b.total - a.total || a.motive.localeCompare(b.motive, 'es'));
}

/**
 * Top routes by trip count: descriptions grouped case-insensitively
 * (first spelling kept, whitespace collapsed; blank → comercio or "—").
 * The dominant motive is the raw motive with most trips (ties by total).
 * Ida/vuelta are separate routes because each description carries its own
 * direction. Sorted by count desc, total desc, description A-Z.
 */
export function tripRouteRankings(trips, n = 5) {
  const map = new Map();
  for (const t of trips || []) {
    if (!t) continue;
    const trimmed = String(t.descripcion || '').replace(/\s+/g, ' ').trim();
    const descripcion = trimmed || String(t.comercio || '').trim() || '—';
    const key = descripcion.toLocaleLowerCase('es');
    let entry = map.get(key);
    if (!entry) {
      entry = { descripcion, count: 0, total: 0, motives: new Map() };
      map.set(key, entry);
    }
    const monto = t.monto || 0;
    entry.count += 1;
    entry.total += monto;
    const motive = String(t.persona || '').trim() || '?';
    const motiveEntry = entry.motives.get(motive) || { count: 0, total: 0 };
    motiveEntry.count += 1;
    motiveEntry.total += monto;
    entry.motives.set(motive, motiveEntry);
  }
  return [...map.values()]
    .map((entry) => {
      let dominant = null;
      for (const [motive, stats] of entry.motives) {
        if (!dominant
          || stats.count > dominant.count
          || (stats.count === dominant.count && stats.total > dominant.total)) {
          dominant = { motive, count: stats.count, total: stats.total };
        }
      }
      return {
        descripcion: entry.descripcion,
        count: entry.count,
        total: entry.total,
        average: entry.count > 0 ? entry.total / entry.count : 0,
        motive: dominant ? dominant.motive : '?',
      };
    })
    .sort((a, b) => b.count - a.count || b.total - a.total || a.descripcion.localeCompare(b.descripcion, 'es'))
    .slice(0, n);
}

/**
 * Monthly trip summary over an explicit `months` window (missing months get
 * 0). min/max only consider months with at least one trip (by total);
 * averages divide by the whole window (averageFare by the trip count).
 */
export function tripMonthlySummary(trips, months) {
  const keys = Array.isArray(months) ? months : [];
  const byMonth = new Map();
  for (const t of trips || []) {
    if (!t || !t.fecha) continue;
    const k = monthKey(t.fecha);
    const entry = byMonth.get(k) || { total: 0, count: 0 };
    entry.total += t.monto || 0;
    entry.count += 1;
    byMonth.set(k, entry);
  }
  const list = keys.map((month) => ({
    month,
    total: byMonth.get(month)?.total || 0,
    count: byMonth.get(month)?.count || 0,
  }));
  const total = list.reduce((sum, m) => sum + m.total, 0);
  const count = list.reduce((sum, m) => sum + m.count, 0);
  const active = list.filter((m) => m.count > 0);
  let min = null;
  let max = null;
  for (const m of active) {
    if (!min || m.total < min.total) min = m;
    if (!max || m.total > max.total) max = m;
  }
  const monthsCount = keys.length;
  return {
    months: list,
    total,
    count,
    activeMonths: active.length,
    monthsCount,
    min,
    max,
    average: monthsCount > 0 ? total / monthsCount : 0,
    averageTrips: monthsCount > 0 ? count / monthsCount : 0,
    averageFare: count > 0 ? total / count : 0,
  };
}

/**
 * Essential floor (trabajo + médico by default): per-motive monthly
 * summaries plus the combined total. Every requested motive is included even
 * with no trips; the combined total sums all essential rows per month (so its
 * min is a real month, never a sum of per-motive minimums).
 */
export function tripEssentialFloor(trips, months, motives = TRIP_ESSENTIAL_MOTIVES) {
  const keys = Array.isArray(months) ? months : [];
  const rows = (trips || []).filter((t) => t && motives.includes(String(t.persona || '').trim()));
  return {
    months: keys,
    motives: motives.map((motive) => ({
      motive,
      person: personaBucket(motive) || PERSONA_OTROS,
      summary: tripMonthlySummary(
        rows.filter((t) => String(t.persona || '').trim() === motive),
        keys
      ),
    })),
    total: tripMonthlySummary(rows, keys),
  };
}

/** Per-month totals, count and person breakdown for a window of months. */
export function tripMonthlyByPerson(trips, months) {
  const keys = Array.isArray(months) ? months : [];
  const byMonth = new Map();
  for (const t of trips || []) {
    if (!t || !t.fecha) continue;
    const k = monthKey(t.fecha);
    if (!byMonth.has(k)) byMonth.set(k, []);
    byMonth.get(k).push(t);
  }
  return keys.map((month) => {
    const rows = byMonth.get(month) || [];
    return {
      month,
      total: rows.reduce((sum, t) => sum + (t.monto || 0), 0),
      count: rows.length,
      people: tripPersonBreakdown(rows),
    };
  });
}

// ---------- Comida / Extras / Recibos / Ahorros ----------

/**
 * Rows grouped by `comercio` (whitespace collapsed, case-insensitive with the
 * first spelling kept, blank -> "?"): totals, counts and averages. Sorted by
 * total desc, count desc, comercio A-Z. Used by Comida and Extras.
 */
export function merchantBreakdown(rows) {
  const map = new Map();
  for (const r of rows || []) {
    if (!r) continue;
    const trimmed = String(r.comercio || '').replace(/\s+/g, ' ').trim();
    const comercio = trimmed || '?';
    const key = comercio.toLocaleLowerCase('es');
    const entry = map.get(key) || { comercio, total: 0, count: 0 };
    entry.total += r.monto || 0;
    entry.count += 1;
    map.set(key, entry);
  }
  return [...map.values()]
    .map((entry) => ({ ...entry, average: entry.count > 0 ? entry.total / entry.count : 0 }))
    .sort((a, b) => b.total - a.total
      || b.count - a.count
      || a.comercio.localeCompare(b.comercio, 'es'));
}

/**
 * Rows grouped by the RAW `persona` (trimmed, blank -> "?") — no PERSONA_MASK.
 * Totals, counts and averages; sorted by total desc, count desc, persona A-Z.
 * Used by Extras.
 */
export function rawPersonBreakdown(rows) {
  const map = new Map();
  for (const r of rows || []) {
    if (!r) continue;
    const persona = String(r.persona || '').trim() || '?';
    const entry = map.get(persona) || { persona, total: 0, count: 0 };
    entry.total += r.monto || 0;
    entry.count += 1;
    map.set(persona, entry);
  }
  return [...map.values()]
    .map((entry) => ({ ...entry, average: entry.count > 0 ? entry.total / entry.count : 0 }))
    .sort((a, b) => b.total - a.total
      || b.count - a.count
      || a.persona.localeCompare(b.persona, 'es'));
}

/** Per-month totals, count and raw-person breakdown for a window of months. */
export function monthlyByRawPerson(rows, months) {
  const keys = Array.isArray(months) ? months : [];
  const byMonth = new Map();
  for (const r of rows || []) {
    if (!r || !r.fecha) continue;
    const k = monthKey(r.fecha);
    if (!byMonth.has(k)) byMonth.set(k, []);
    byMonth.get(k).push(r);
  }
  return keys.map((month) => {
    const list = byMonth.get(month) || [];
    return {
      month,
      total: list.reduce((sum, r) => sum + (r.monto || 0), 0),
      count: list.length,
      people: rawPersonBreakdown(list),
    };
  });
}

/** Rows matching one fixed bill (same rules as billCheck/billAverage). */
export function billRows(rows, bill) {
  return (rows || []).filter((r) => r && billRowMatches(r, bill));
}

/**
 * Estimated rows for the fixed bills without a real payment in `month` (same
 * matching as billCheck): the average of the last 3 payments up to `month`.
 * Bills without any history are omitted. Shape matches the Calendario's
 * estimated rows (fecha at 10:00 on the bill's day, `estimado`/`promedio`).
 * Never mutates `rows`.
 */
export function expectedBillRows(rows, bills, month) {
  const out = [];
  for (const bill of bills || []) {
    if (billCheck(rows, month, bill, null).estado === 'pagado') continue;
    const promedio = billAverage(rows, bill, month);
    if (promedio === null) continue;
    out.push({
      categoria: 'Sobres',
      comercio: bill.comercio,
      persona: '',
      descripcion: '',
      monto: promedio,
      fecha: `${month}-${pad2(bill.dia)}T10:00`,
      estimado: true,
      promedio: true,
    });
  }
  return out;
}

/**
 * Savings cycle totals for the Ahorros tab: accumulated sum plus the annual /
 * monthly targets of every motivo (null targets count as 0), the cycle's
 * position (dic → nov, 12 months) and the accumulated/annual ratio.
 */
export function savingsCycleTotal(rows, calculos, month, bills = FIXED_SAVINGS) {
  const { cycleYear, index, start } = savingsCycle(month);
  let accumulated = 0;
  let annualTarget = 0;
  for (const bill of bills || []) {
    accumulated += savingsAccumulated(rows, bill, month);
    const target = savingsTarget(calculos, bill);
    if (typeof target === 'number') annualTarget += target;
  }
  return {
    accumulated,
    monthlyTarget: annualTarget / 12,
    annualTarget,
    monthsElapsed: index,
    monthsTotal: 12,
    cycleStart: start,
    cycleYear,
    pct: annualTarget > 0 ? accumulated / annualTarget : null,
  };
}

/**
 * Month-by-month savings progress of the dic → nov cycle of `month`:
 * exactly 12 entries, from `savingsCycle(month).start` (dic) through
 * november of the cycle year, ascending.
 * - Past/current months: `{ month, monthly, accumulated, pct, projected: false }`
 *   where `monthly` is that month's total (each row counted once even when it
 *   matches several bills), `accumulated` runs from the cycle start and
 *   `pct` is accumulated / annualTarget (null without a target).
 * - Future months: projected entries `{ month, monthly, accumulated, pct,
 *   projected: true }` using the monthly target as the future rate (or the
 *   cycle's actual monthly average when there is no target); `accumulated`
 *   continues from the last real month. The UI renders them in gray.
 * Rows outside the cycle (or after `month`) are never counted.
 */
export function savingsCycleSeries(rows, calculos, month, bills = FIXED_SAVINGS) {
  const { cycleYear, start } = savingsCycle(month);
  const list = (bills || []).filter(Boolean);
  const annualTarget = list.reduce((sum, bill) => {
    const target = savingsTarget(calculos, bill);
    return typeof target === 'number' ? sum + target : sum;
  }, 0);
  const months = [start];
  while (months.length < 12 && months[months.length - 1] < `${cycleYear}-11`) {
    months.push(nextMonth(months[months.length - 1]));
  }
  const monthlyByMonth = new Map(months.map((key) => [key, 0]));
  for (const r of rows || []) {
    if (!r || !r.fecha) continue;
    const key = monthKey(r.fecha);
    // Solo el ciclo y hasta el mes actual (los futuros son proyección).
    if (!monthlyByMonth.has(key) || key > month) continue;
    // Cada fila se cuenta una sola vez aunque matchee más de un bill.
    if (!list.some((bill) => savingsRowMatches(r, bill))) continue;
    monthlyByMonth.set(key, (monthlyByMonth.get(key) || 0) + (r.monto || 0));
  }
  let accumulated = 0;
  const real = months
    .filter((key) => key <= month)
    .map((key) => {
      accumulated += monthlyByMonth.get(key) || 0;
      return {
        month: key,
        monthly: monthlyByMonth.get(key) || 0,
        accumulated,
        pct: annualTarget > 0 ? accumulated / annualTarget : null,
        projected: false,
      };
    });
  const elapsed = real.length;
  const monthlyProjection = annualTarget > 0
    ? Math.round(annualTarget / 12)
    : (elapsed > 0 ? Math.round(accumulated / elapsed) : 0);
  let projectedAccumulated = accumulated;
  const future = months
    .filter((key) => key > month)
    .map((key) => {
      projectedAccumulated += monthlyProjection;
      return {
        month: key,
        monthly: monthlyProjection,
        accumulated: projectedAccumulated,
        pct: annualTarget > 0 ? projectedAccumulated / annualTarget : null,
        projected: true,
      };
    });
  return [...real, ...future];
}

/**
 * Individual savings rows inside the dic → nov cycle up to `month`, sorted
 * newest first, each with its running `accumulated` total since the cycle
 * start (each row counted once even when it matches several bills).
 * Rows after `month` are excluded (future months are projected separately).
 */
export function savingsCycleRows(rows, month, bills = FIXED_SAVINGS) {
  const { start } = savingsCycle(month);
  const list = (bills || []).filter(Boolean);
  const matching = (rows || [])
    .filter((r) => {
      if (!r || !r.fecha) return false;
      const key = monthKey(r.fecha);
      if (key < start || key > month) return false;
      return list.some((bill) => savingsRowMatches(r, bill));
    })
    .sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
  let accumulated = 0;
  return matching
    .map((r) => {
      accumulated += r.monto || 0;
      return { ...r, accumulated };
    })
    .reverse();
}

/**
 * Pivot of savings by motivo (FIXED_SAVINGS) and cycle month (dic → nov):
 * one row per motivo/persona with its monthly amount and the cumulative
 * accumulated value at each of the 12 cycle months. Past/current months use
 * real rows; future months project with the latest actual monthly payment
 * (fallback: annual sheet target / 12) and are flagged `projected: true`.
 * `monthly` is the latest real payment in the cycle up to `month` (fallback:
 * sheet target / 12, or 0).
 */
export function savingsCyclePivot(rows, calculos, month, bills = FIXED_SAVINGS) {
  const { cycleYear, start } = savingsCycle(month);
  const list = (bills || []).filter(Boolean);
  const months = [start];
  while (months.length < 12 && months[months.length - 1] < `${cycleYear}-11`) {
    months.push(nextMonth(months[months.length - 1]));
  }
  const monthSet = new Set(months);
  const out = list.map((bill) => {
    const actualByMonth = new Map();
    let latest = null;
    for (const r of rows || []) {
      if (!r || !r.fecha || !savingsRowMatches(r, bill)) continue;
      const key = monthKey(r.fecha);
      if (!monthSet.has(key) || key > month) continue;
      actualByMonth.set(key, (actualByMonth.get(key) || 0) + (r.monto || 0));
      if (!latest || String(r.fecha) > String(latest.fecha)) latest = r;
    }
    const target = savingsTarget(calculos, bill);
    const monthly = latest
      ? (latest.monto || 0)
      : (typeof target === 'number' ? Math.round(target / 12) : 0);
    let cumulative = 0;
    const values = months.map((key) => {
      if (key > month) {
        cumulative += monthly;
        return { month: key, value: cumulative, projected: true };
      }
      cumulative += actualByMonth.get(key) || 0;
      return { month: key, value: cumulative, projected: false };
    });
    return { bill, monthly, values };
  });
  return { months: months.map((key) => ({ month: key, projected: key > month })), rows: out };
}

/**
 * Savings history over a window of months: per month, the total of rows that
 * match any bill (each row counted once) and how many bills are paid; per
 * motivo, the window total, paid months and average per active month.
 * Motivos sorted by total desc, then descripcion+persona A-Z.
 */
export function savingsHistory(rows, bills, months) {
  const keys = Array.isArray(months) ? months : [];
  const list = (bills || []).filter(Boolean);
  const monthEntries = keys.map((month) => ({
    month,
    total: 0,
    paidCount: 0,
    billsCount: list.length,
  }));
  const monthIndex = new Map(keys.map((month, i) => [month, i]));
  const perBill = new Map(list.map((bill) => [bill, { total: 0, paidMonths: 0 }]));

  for (const r of rows || []) {
    if (!r || !r.fecha) continue;
    const idx = monthIndex.get(monthKey(r.fecha));
    if (idx === undefined) continue;
    const matching = list.filter((bill) => billRowMatches(r, bill));
    if (!matching.length) continue;
    monthEntries[idx].total += r.monto || 0;
    for (const bill of matching) perBill.get(bill).total += r.monto || 0;
  }

  for (const month of keys) {
    const entry = monthEntries[monthIndex.get(month)];
    for (const bill of list) {
      if (billCheck(rows, month, bill, null).estado === 'pagado') {
        entry.paidCount += 1;
        perBill.get(bill).paidMonths += 1;
      }
    }
  }

  const motivos = list.map((bill) => {
    const stats = perBill.get(bill);
    return {
      bill,
      total: stats.total,
      paidMonths: stats.paidMonths,
      monthsCount: keys.length,
      average: stats.paidMonths > 0 ? stats.total / stats.paidMonths : 0,
    };
  }).sort((a, b) => b.total - a.total
    || `${a.bill.descripcion || ''}${a.bill.persona || ''}`
      .localeCompare(`${b.bill.descripcion || ''}${b.bill.persona || ''}`, 'es'));

  return { months: monthEntries, motivos };
}
