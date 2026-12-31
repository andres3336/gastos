/**
 * Client-side fake data for the current month.
 *
 * Nothing here touches the sheets or the server: it returns a shallow copy of
 * the loaded data with the current month's raw rows replaced. Fixed bills
 * (IPTV, Kolbi, Telecable) and every Ahorros row are preserved verbatim.
 */

import { CONSUMABLE_CATEGORIES, FIXED_BILLS, SAVINGS_COMERCIOS as SAVINGS_COMERCIOS_LIST } from '../../lib/config.js';
import {
  billAverage,
  billExpected,
  currentMonthKey,
  prevMonth,
} from '../../lib/calc.js';

const FIXED_BILL_COMERCIOS = new Set(['iptv', 'kolbi', 'telecable']);
const VARIABLE_BILL_COMERCIOS = ['ESPH', 'CNFL', 'AYA'];
const SOBRES_CATEGORIES = new Set(['Sobres', 'Recibos', 'Ahorros']);
const SAVINGS_COMERCIOS = new Set(SAVINGS_COMERCIOS_LIST.map((c) => c.toLowerCase()));
const REPLACE_CATEGORIES = new Set([...CONSUMABLE_CATEGORIES, ...SOBRES_CATEGORIES]);

const isSobresRow = (row) => Boolean(row && SOBRES_CATEGORIES.has(row.categoria));
const isSavingsRow = (row) => Boolean(row && (
  row.categoria === 'Ahorros'
  || (isSobresRow(row) && SAVINGS_COMERCIOS.has(String(row.comercio || '').trim().toLowerCase()))
));
const isServiceSobresRow = (row) => isSobresRow(row) && !isSavingsRow(row);

const DEFAULT_TOPES = {
  Super: 230000,
  Comida: 100000,
  Viajes: 110000,
  Extras: 100000,
};
const DEFAULT_BILL = 20000;
const TARGET_RATIOS = [0.35, 0.5, 0.65, 0.8, 0.95, 1.1, 1.25];
const TX_COUNT = {
  Super: [3, 6],
  Comida: [2, 5],
  Viajes: [1, 4],
  Extras: [1, 3],
};

const SAMPLES = {
  Super: [
    { comercio: 'Pali', descripcion: 'Super semanal', persona: 'Casa' },
    { comercio: 'Pali', descripcion: 'Frutas y verduras', persona: 'Casa' },
    { comercio: 'Pali', descripcion: 'Carnes y lácteos', persona: 'Casa' },
    { comercio: 'Walmart', descripcion: 'Mandado', persona: 'Casa' },
  ],
  Comida: [
    { comercio: 'KFC', descripcion: 'Almuerzo', persona: 'Salidas' },
    { comercio: 'Mcdonalds', descripcion: 'Cena', persona: 'Express' },
    { comercio: 'Teriyaki', descripcion: 'Almuerzo', persona: 'Trabajo' },
    { comercio: 'Pizza Hut', descripcion: 'Cena', persona: 'Salidas' },
    { comercio: 'Uber Eats', descripcion: 'Delivery', persona: 'Casa' },
  ],
  Viajes: [
    { comercio: 'Uber', descripcion: 'Casa - Multi Escazu', persona: 'Andres' },
    { comercio: 'Uber', descripcion: 'Casa - HSDJ', persona: 'Mari' },
    { comercio: 'Didi', descripcion: 'Casa - Rhomoser', persona: 'Salidas' },
    { comercio: 'Didi', descripcion: 'Casa - Hakkoda', persona: 'Medico' },
    { comercio: 'Uber', descripcion: 'Casa - Doris', persona: 'Trabajo' },
  ],
  Extras: [
    { comercio: 'Universal', descripcion: 'Compra', persona: 'Andres' },
    { comercio: 'Bath Body', descripcion: 'Compra', persona: 'Mari' },
    { comercio: 'Unimart', descripcion: 'Compra', persona: 'Mari' },
    { comercio: 'Cinepolis', descripcion: 'Cine', persona: 'Marvin' },
  ],
};

const pad2 = (n) => String(n).padStart(2, '0');

function randomInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

function pick(rng, items) {
  const i = Math.min(items.length - 1, Math.floor(rng() * items.length));
  return items[i];
}

function roundTo(value, step) {
  return Math.round(value / step) * step;
}

function daysInMonth(month) {
  const [y, m] = String(month).split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

/** Normalized "YYYY-MM-DDTHH:mm" -> sheet-style "MM/DD/YY hh:mm AM/PM". */
function toFechaRaw(fecha) {
  const [date, time] = fecha.split('T');
  const [y, m, d] = date.split('-');
  const [h24, mi] = time.split(':').map(Number);
  const ap = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 || 12;
  return `${m}/${d}/${y.slice(2)} ${pad2(h12)}:${pad2(mi)} ${ap}`;
}

function randomFecha(month, maxDay, rng) {
  const day = randomInt(rng, 1, Math.max(1, maxDay));
  const hh = randomInt(rng, 7, 21);
  const mi = randomInt(rng, 0, 59);
  return `${month}-${pad2(day)}T${pad2(hh)}:${pad2(mi)}`;
}

/** Keep anything outside the current month plus savings and fixed bills. */
function preserveRow(row, monthPrefix) {
  if (!row || !row.fecha || !row.fecha.startsWith(monthPrefix)) return true;
  if (isSavingsRow(row)) return true;
  if (isServiceSobresRow(row) && FIXED_BILL_COMERCIOS.has(String(row.comercio || '').trim().toLowerCase())) return true;
  return !REPLACE_CATEGORIES.has(row.categoria);
}

function latestPersona(rows, comercio) {
  let latest = null;
  const target = comercio.toLowerCase();
  for (const r of rows) {
    if (!r || !isServiceSobresRow(r) || !r.persona) continue;
    if (String(r.comercio || '').toLowerCase() !== target) continue;
    if (!latest || String(r.fecha) > String(latest.fecha)) latest = r;
  }
  return latest ? latest.persona : null;
}

function fakeConsumibles(data, month, maxDay, rng) {
  const topes = {};
  for (const r of data?.calculos?.semaforo || []) {
    if (r && r.tope && CONSUMABLE_CATEGORIES.includes(r.categoria)) {
      topes[r.categoria] = r.tope;
    }
  }

  const rows = [];
  for (const categoria of CONSUMABLE_CATEGORIES) {
    const tope = topes[categoria] || DEFAULT_TOPES[categoria] || 100000;
    const target = Math.max(1000, roundTo(tope * pick(rng, TARGET_RATIOS), 500));
    const [minTx, maxTx] = TX_COUNT[categoria] || [1, 3];
    const count = randomInt(rng, minTx, maxTx);
    const weights = Array.from({ length: count }, () => 0.4 + rng());
    const weightSum = weights.reduce((s, w) => s + w, 0);
    let assigned = 0;

    for (let i = 0; i < count; i++) {
      const monto = i === count - 1
        ? Math.max(100, roundTo(target - assigned, 100))
        : Math.max(100, roundTo((target * weights[i]) / weightSum, 100));
      if (i < count - 1) assigned += monto;

      const sample = pick(rng, SAMPLES[categoria]);
      const fecha = randomFecha(month, maxDay, rng);
      rows.push({
        categoria,
        fecha,
        fechaRaw: toFechaRaw(fecha),
        persona: sample.persona,
        comercio: sample.comercio,
        descripcion: sample.descripcion,
        monto,
      });
    }
  }
  return rows;
}

function fakeVariableBills(data, month, maxDay, rng, realRaw) {
  const rows = [];
  for (const comercio of VARIABLE_BILL_COMERCIOS) {
    const bill = FIXED_BILLS.find((b) => b.comercio === comercio);
    if (!bill) continue;

    const dueDay = Number(bill.dia) || 1;
    const late = maxDay > dueDay + 3;
    const paid = rng() < (late ? 0.7 : 0.45);
    if (!paid) continue;

    const day = Math.max(1, Math.min(maxDay, dueDay + randomInt(rng, -2, 2)));
    const reference = billAverage(realRaw, bill, prevMonth(month))
      ?? billExpected(data?.calculos, bill)
      ?? DEFAULT_BILL;
    const monto = Math.max(1000, roundTo(reference * (0.8 + rng() * 0.5), 100));
    const persona = latestPersona(realRaw, comercio) || pick(rng, ['Casa', 'Marvin', 'Andres']);
    const fecha = `${month}-${pad2(day)}T10:00`;
    rows.push({
      categoria: 'Sobres',
      fecha,
      fechaRaw: toFechaRaw(fecha),
      persona,
      comercio,
      descripcion: '',
      monto,
    });
  }
  return rows;
}

/**
 * Replace the current month's variable raw rows with fake ones.
 *
 * @param {object} data loaded API data ({ raw, calculos, pali, ... })
 * @param {string} [month] month key, defaults to the current month
 * @param {{ rng?: () => number, todayDay?: number }} [options] test hooks
 */
export function buildFakeData(data, month = currentMonthKey(), options = {}) {
  const rng = options.rng || Math.random;
  const todayDay = options.todayDay
    ?? (month === currentMonthKey() ? new Date().getDate() : daysInMonth(month));
  const maxDay = Math.max(1, Math.min(daysInMonth(month), todayDay));
  const monthPrefix = `${month}-`;
  const realRaw = Array.isArray(data?.raw) ? data.raw : [];
  const preserved = realRaw.filter((row) => preserveRow(row, monthPrefix));
  const fakeRows = [
    ...fakeConsumibles(data, month, maxDay, rng),
    ...fakeVariableBills(data, month, maxDay, rng, realRaw),
  ];

  return {
    ...data,
    raw: [...preserved, ...fakeRows].sort((a, b) => (
      a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0
    )),
    fetchedAt: new Date().toISOString(),
    fake: true,
    fakeMonth: month,
  };
}
