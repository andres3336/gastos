import { describe, expect, test } from 'bun:test';
import {
  billRows,
  billMonthlyForecast,
  expectedBillRows,
  tripMonthlySummary,
} from '../lib/calc.js';
import { FIXED_BILLS } from '../lib/config.js';

/** Recibos row helper (raw Recibos shape). */
const billRow = (fecha, comercio, monto, extra = {}) => ({
  categoria: 'Recibos',
  fecha,
  persona: 'Casa',
  comercio,
  descripcion: '',
  monto,
  ...extra,
});

const telecable = FIXED_BILLS.find((b) => b.comercio === 'Telecable');
const cnfl = FIXED_BILLS.find((b) => b.comercio === 'CNFL');
const iptv = FIXED_BILLS.find((b) => b.comercio === 'IPTV');

describe('billRows', () => {
  test('filters by the same bill matching rule as billCheck', () => {
    const rows = [
      billRow('2026-07-06T10:00', 'Telecable', 30000),
      billRow('2026-07-11T10:00', 'CNFL', 25000),
      { ...billRow('2026-07-01T10:00', 'BCR', 90000), categoria: 'Ahorros' },
    ];
    const out = billRows(rows, telecable);
    expect(out).toHaveLength(1);
    expect(out[0].comercio).toBe('Telecable');
    expect(billRows(rows, cnfl)).toHaveLength(1);
  });
});

describe('expectedBillRows', () => {
  const rows = [
    billRow('2026-05-06T10:00', 'Telecable', 28000),
    billRow('2026-06-06T10:00', 'Telecable', 30000),
    billRow('2026-07-06T10:00', 'Telecable', 32000),
    billRow('2026-08-11T10:00', 'CNFL', 26000),
  ];

  test('only includes unpaid bills with history, using the last 3 payments average', () => {
    const out = expectedBillRows(rows, [telecable, cnfl, iptv], '2026-08');
    expect(out).toHaveLength(1);
    expect(out[0]).toEqual({
      categoria: 'Recibos',
      comercio: 'Telecable',
      persona: '',
      descripcion: '',
      monto: 30000,
      fecha: '2026-08-06T10:00',
      estimado: true,
      promedio: true,
    });
  });

  test('does not mutate the input rows', () => {
    const copy = rows.map((r) => ({ ...r }));
    expectedBillRows(rows, [telecable, cnfl, iptv], '2026-08');
    expect(rows).toEqual(copy);
  });
});

describe('FIXED_BILLS classification', () => {
  test('splits fixed and variable bills', () => {
    const byKind = (kind) => FIXED_BILLS.filter((b) => b.kind === kind).map((b) => b.comercio).sort();
    expect(byKind('fijo')).toEqual(['IPTV', 'Kolbi', 'Telecable']);
    expect(byKind('variable')).toEqual(['AYA', 'CNFL', 'ESPH']);
    expect(FIXED_BILLS.every((b) => b.kind === 'fijo' || b.kind === 'variable')).toBe(true);
  });
});

describe('billMonthlyForecast', () => {
  const kolbi = FIXED_BILLS.find((b) => b.comercio === 'Kolbi');
  const esph = FIXED_BILLS.find((b) => b.comercio === 'ESPH');
  const aya = FIXED_BILLS.find((b) => b.comercio === 'AYA');
  const calc = (descripcion, mensual) => ({
    sobres: [{ sobre: 'Recibos', persona: '', descripcion, mensual, anual: mensual * 12 }],
  });
  const rows = [
    billRow('2026-05-06T10:00', 'Telecable', 10000),
    billRow('2026-06-06T10:00', 'Telecable', 28000),
    billRow('2026-07-06T10:00', 'Telecable', 30000),
    billRow('2026-08-06T10:00', 'Telecable', 32000),
    billRow('2026-09-06T10:00', 'Telecable', 99999), // after selected month
    billRow('2026-06-11T10:00', 'CNFL', 20000),
    billRow('2026-07-11T10:00', 'CNFL', 26000),
    billRow('2026-08-11T10:00', 'CNFL', 32000),
  ];

  test('fixed bill uses the sheet expected amount first', () => {
    const calculos = calc('Telecable', 35000);
    expect(billMonthlyForecast(rows, calculos, telecable, '2026-08')).toBe(35000);
  });

  test('fixed bill falls back to the average of the last 3 payments', () => {
    expect(billMonthlyForecast(rows, { sobres: [] }, telecable, '2026-08')).toBe(30000);
    expect(billMonthlyForecast(rows, { sobres: [] }, kolbi, '2026-08')).toBeNull();
  });

  test('variable bill uses the average of the last 3 payments first', () => {
    const calculos = calc('CNFL', 99999);
    expect(billMonthlyForecast(rows, calculos, cnfl, '2026-08')).toBe(26000);
  });

  test('variable bill falls back to the sheet expected amount without payments', () => {
    const calculos = calc('SINPE', 18000);
    expect(billMonthlyForecast([], calculos, esph, '2026-08')).toBe(18000);
  });

  test('returns null when there is neither history nor a sheet amount', () => {
    expect(billMonthlyForecast([], { sobres: [] }, aya, '2026-08')).toBeNull();
    expect(billMonthlyForecast([], { sobres: [] }, iptv, '2026-08')).toBeNull();
  });
});

describe('combined fixed-bill summary', () => {
  test('tripMonthlySummary works over concatenated bill rows', () => {
    const rows = [
      billRow('2026-07-06T10:00', 'Telecable', 30000),
      billRow('2026-07-11T10:00', 'CNFL', 25000),
      billRow('2026-07-07T10:00', 'IPTV', 12000),
      billRow('2026-08-06T10:00', 'Telecable', 31000),
    ];
    const combined = [
      ...billRows(rows, telecable),
      ...billRows(rows, cnfl),
      ...billRows(rows, iptv),
    ];
    const summary = tripMonthlySummary(combined, ['2026-07', '2026-08']);
    expect(summary.months).toEqual([
      { month: '2026-07', total: 67000, count: 3 },
      { month: '2026-08', total: 31000, count: 1 },
    ]);
    expect(summary.average).toBe(49000);
    expect(summary.averageFare).toBe(24500);
  });
});
