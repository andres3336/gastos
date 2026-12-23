import { describe, expect, test } from 'bun:test';
import {
  savingsCycleTotal,
  savingsCycleSeries,
  savingsCycleRows,
  savingsCyclePivot,
  savingsHistory,
} from '../lib/calc.js';
import { FIXED_SAVINGS } from '../lib/config.js';

/** Ahorros row helper (raw Ahorros shape). */
const saving = (fecha, descripcion, persona, monto) => ({
  categoria: 'Ahorros',
  fecha,
  persona,
  comercio: 'BCR',
  descripcion,
  monto,
});

const CALCULOS = {
  sobres: [
    { sobre: 'Ahorros', persona: 'Andres', descripcion: 'ASEIBM', mensual: 90000, anual: 1080000 },
    { sobre: 'Ahorros', persona: 'Andres', descripcion: 'Auto', mensual: 300000, anual: 3600000 },
    { sobre: 'Ahorros', persona: 'Andres', descripcion: 'Marchamo', mensual: 25000, anual: 300000 },
    { sobre: 'Ahorros', persona: 'Doris', descripcion: 'Marchamo', mensual: 8000, anual: 100000 },
    { sobre: 'Ahorros', persona: 'Mari', descripcion: 'Aguinaldo', mensual: 8000, anual: 100000 },
    { sobre: 'Ahorros', persona: 'Marvin', descripcion: 'Aguinaldo', mensual: 8000, anual: 100000 },
  ],
};

describe('savingsCycleTotal', () => {
  test('accumulates only rows inside the dic → nov cycle up to the month', () => {
    const rows = [
      saving('2025-11-01T10:00', 'Carro', 'Andres', 999999), // before cycle
      saving('2026-07-01T10:00', 'Carro', 'Andres', 300000),
      saving('2026-08-01T10:00', 'Carro', 'Andres', 300000),
      saving('2026-08-01T10:00', 'ASEIBM', 'Andres', 90000),
      saving('2026-08-01T10:00', 'Marchamo', 'Doris', 8000),
      saving('2026-09-01T10:00', 'Carro', 'Andres', 300000), // after selected month
    ];
    const totals = savingsCycleTotal(rows, CALCULOS, '2026-08');
    expect(totals.accumulated).toBe(698000);
    expect(totals.monthlyTarget).toBe(439000);
    expect(totals.annualTarget).toBe(5268000);
    expect(totals.monthsElapsed).toBe(9);
    expect(totals.monthsTotal).toBe(12);
    expect(totals.cycleStart).toBe('2025-12');
    expect(totals.cycleYear).toBe(2026);
    expect(totals.pct).toBeCloseTo(698000 / 5268000, 6);
  });

  test('without targets it returns pct null and zero targets', () => {
    const totals = savingsCycleTotal([], { sobres: [] }, '2026-08');
    expect(totals.accumulated).toBe(0);
    expect(totals.monthlyTarget).toBe(0);
    expect(totals.annualTarget).toBe(0);
    expect(totals.pct).toBeNull();
  });
});

describe('savingsCycleSeries', () => {
  const bills = FIXED_SAVINGS.slice(0, 2); // Carro + ASEIBM
  const annualTarget = (300000 + 90000) * 12; // 4,680,000

  test('returns 12 months dic → nov with real accumulations and projected future months', () => {
    const rows = [
      saving('2025-11-01T10:00', 'Carro', 'Andres', 999999), // antes del ciclo
      saving('2025-12-01T10:00', 'Carro', 'Andres', 300000),
      saving('2026-01-01T10:00', 'ASEIBM', 'Andres', 90000),
      saving('2026-07-01T10:00', 'Carro', 'Andres', 300000),
      saving('2026-08-01T10:00', 'Carro', 'Andres', 300000),
      saving('2026-08-01T10:00', 'ASEIBM', 'Andres', 90000),
      saving('2026-09-01T10:00', 'Carro', 'Andres', 300000), // después del mes actual
      saving('2026-10-01T10:00', 'ASEIBM', 'Andres', 90000), // futuro
    ];
    const series = savingsCycleSeries(rows, CALCULOS, '2026-08', bills);
    expect(series).toHaveLength(12);
    expect(series.map((e) => e.month)).toEqual([
      '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05',
      '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11',
    ]);
    const byMonth = Object.fromEntries(series.map((e) => [e.month, e]));
    expect(byMonth['2025-12']).toEqual({
      month: '2025-12', monthly: 300000, accumulated: 300000,
      pct: 300000 / annualTarget, projected: false,
    });
    expect(byMonth['2026-01']).toEqual({
      month: '2026-01', monthly: 90000, accumulated: 390000,
      pct: 390000 / annualTarget, projected: false,
    });
    expect(byMonth['2026-06']).toEqual({
      month: '2026-06', monthly: 0, accumulated: 390000,
      pct: 390000 / annualTarget, projected: false,
    });
    expect(byMonth['2026-08']).toEqual({
      month: '2026-08', monthly: 390000, accumulated: 1080000,
      pct: 1080000 / annualTarget, projected: false,
    });
    // Proyección: meta mensual = 4,680,000 / 12 = 390,000.
    expect(byMonth['2026-09']).toEqual({
      month: '2026-09', monthly: 390000, accumulated: 1470000,
      pct: 1470000 / annualTarget, projected: true,
    });
    expect(byMonth['2026-10']).toEqual({
      month: '2026-10', monthly: 390000, accumulated: 1860000,
      pct: 1860000 / annualTarget, projected: true,
    });
    expect(byMonth['2026-11']).toEqual({
      month: '2026-11', monthly: 390000, accumulated: 2250000,
      pct: 2250000 / annualTarget, projected: true,
    });
  });

  test('without annual target projects with the cycle monthly average and pct null', () => {
    const rows = [saving('2026-08-01T10:00', 'Carro', 'Andres', 300000)];
    const series = savingsCycleSeries(rows, { sobres: [] }, '2026-08', bills);
    const current = series.find((e) => e.month === '2026-08');
    expect(current).toEqual({
      month: '2026-08', monthly: 300000, accumulated: 300000, pct: null, projected: false,
    });
    // 9 meses transcurridos (dic→ago): 300,000 / 9 = 33,333 por mes.
    const next = series.find((e) => e.month === '2026-09');
    expect(next).toEqual({
      month: '2026-09', monthly: 33333, accumulated: 333333, pct: null, projected: true,
    });
    const last = series.find((e) => e.month === '2026-11');
    expect(last).toMatchObject({ monthly: 33333, accumulated: 399999, pct: null, projected: true });
  });
});

describe('savingsCycleRows', () => {
  const bills = FIXED_SAVINGS.slice(0, 2); // Carro + ASEIBM

  test('returns individual cycle rows newest first with running accumulated', () => {
    const rows = [
      saving('2025-11-30T10:00', 'Carro', 'Andres', 999999), // antes del ciclo
      saving('2025-12-01T10:00', 'Carro', 'Andres', 300000),
      saving('2026-01-01T10:00', 'ASEIBM', 'Andres', 90000),
      saving('2026-08-01T10:00', 'Carro', 'Andres', 300000),
      saving('2026-08-01T10:00', 'ASEIBM', 'Andres', 90000),
      saving('2026-08-15T10:00', 'Otro', 'Andres', 50000), // no matchea bills
      saving('2026-09-01T10:00', 'Carro', 'Andres', 300000), // futuro
    ];
    const out = savingsCycleRows(rows, '2026-08', bills);
    expect(out.map((r) => [r.fecha, r.descripcion, r.monto, r.accumulated])).toEqual([
      ['2026-08-01T10:00', 'ASEIBM', 90000, 780000],
      ['2026-08-01T10:00', 'Carro', 300000, 690000],
      ['2026-01-01T10:00', 'ASEIBM', 90000, 390000],
      ['2025-12-01T10:00', 'Carro', 300000, 300000],
    ]);
  });

  test('returns an empty list without savings rows in the cycle', () => {
    expect(savingsCycleRows([], '2026-08', bills)).toEqual([]);
  });
});

describe('savingsCyclePivot', () => {
  const bills = FIXED_SAVINGS.slice(0, 2); // Carro + ASEIBM

  test('pivots by motivo with monthly amount and accumulated per cycle month', () => {
    const rows = [
      saving('2025-11-01T10:00', 'Carro', 'Andres', 999999), // fuera del ciclo
      saving('2025-12-01T10:00', 'Carro', 'Andres', 300000),
      saving('2026-01-01T10:00', 'ASEIBM', 'Andres', 90000),
      saving('2026-07-01T10:00', 'Carro', 'Andres', 300000),
      saving('2026-08-01T10:00', 'Carro', 'Andres', 300000),
      saving('2026-08-01T10:00', 'ASEIBM', 'Andres', 90000),
      saving('2026-09-01T10:00', 'Carro', 'Andres', 300000), // futuro: no cuenta como real
    ];
    const pivot = savingsCyclePivot(rows, CALCULOS, '2026-08', bills);
    expect(pivot.months.map((m) => m.month)).toEqual([
      '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05',
      '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11',
    ]);
    expect(pivot.months.slice(-3).every((m) => m.projected)).toBe(true);
    const carro = pivot.rows[0];
    expect(carro.monthly).toBe(300000);
    expect(carro.values.map((v) => v.value)).toEqual([
      300000, 300000, 300000, 300000, 300000, 300000,
      300000, 600000, 900000, 1200000, 1500000, 1800000,
    ]);
    expect(carro.values.slice(-3).every((v) => v.projected)).toBe(true);
    const aseibm = pivot.rows[1];
    expect(aseibm.monthly).toBe(90000);
    expect(aseibm.values.map((v) => v.value)).toEqual([
      0, 90000, 90000, 90000, 90000, 90000,
      90000, 90000, 180000, 270000, 360000, 450000,
    ]);
  });

  test('without real rows falls back to the sheet monthly target', () => {
    const pivot = savingsCyclePivot([], CALCULOS, '2026-08', bills);
    expect(pivot.rows[0].monthly).toBe(300000);
    expect(pivot.rows[0].values.find((v) => v.month === '2026-09')).toEqual({
      month: '2026-09', value: 300000, projected: true,
    });
  });
});

describe('savingsHistory', () => {
  const bills = FIXED_SAVINGS.slice(0, 2); // Carro + ASEIBM
  const rows = [
    saving('2026-07-01T10:00', 'Carro', 'Andres', 300000),
    saving('2026-07-01T10:00', 'ASEIBM', 'Andres', 90000),
    saving('2026-08-01T10:00', 'Carro', 'Andres', 300000),
    saving('2026-06-01T10:00', 'Carro', 'Andres', 300000), // fuera de ventana
  ];

  test('per month totals and paid counts', () => {
    const history = savingsHistory(rows, bills, ['2026-07', '2026-08']);
    expect(history.months).toEqual([
      { month: '2026-07', total: 390000, paidCount: 2, billsCount: 2 },
      { month: '2026-08', total: 300000, paidCount: 1, billsCount: 2 },
    ]);
  });

  test('per motivo totals, paid months and average per active month', () => {
    const history = savingsHistory(rows, bills, ['2026-07', '2026-08']);
    expect(history.motivos.map((m) => m.bill.descripcion)).toEqual(['Carro', 'ASEIBM']);
    expect(history.motivos[0]).toMatchObject({
      total: 600000,
      paidMonths: 2,
      monthsCount: 2,
      average: 300000,
    });
    expect(history.motivos[1]).toMatchObject({
      total: 90000,
      paidMonths: 1,
      monthsCount: 2,
      average: 90000,
    });
  });
});
