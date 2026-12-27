import { describe, expect, test } from 'bun:test';
import { categoryDonut, dailyStackedSeries, dailyCumulativeSeries, dailyCumulativeByKey, weeklyStackedSeries, topGroupsWithOthers } from '../lib/calc.js';

const row = (categoria, fecha, monto, extra = {}) => ({
  categoria,
  fecha,
  monto,
  persona: 'Casa',
  comercio: 'Pali',
  descripcion: 'x',
  ...extra,
});

const calculos = (categoria, tope) => ({ semaforo: [{ categoria, tope }] });

describe('categoryDonut', () => {
  test('Super: Compras + Restante over the tope', () => {
    const out = categoryDonut(
      [
        row('Super', '2026-12-02T10:00', 60000),
        row('Super', '2026-12-10T10:00', 41000),
      ],
      calculos('Super', 230000),
      '2026-12',
      'Super'
    );
    expect(out.gastado).toBe(101000);
    expect(out.tope).toBe(230000);
    expect(out.pct).toBe(44);
    expect(out.over).toBe(false);
    expect(out.excedente).toBe(0);
    expect(out.base).toBe(230000);
    expect(out.slices).toEqual([
      { key: 'Compras', label: 'Compras', total: 101000, kind: 'spend' },
      { key: 'Restante', label: 'Restante', total: 129000, kind: 'restante' },
    ]);
  });

  test('Super with groups: one slice per group + Restante', () => {
    const out = categoryDonut(
      [
        row('Super', '2026-12-02T10:00', 60000),
        row('Super', '2026-12-10T10:00', 41000),
      ],
      calculos('Super', 230000),
      '2026-12',
      'Super',
      {
        groups: [
          { grupo: 'Carnes', total: 41000, count: 1 },
          { grupo: 'Lacteos', total: 60000, count: 1 },
        ],
      }
    );
    expect(out.base).toBe(230000);
    expect(out.slices).toEqual([
      { key: 'Carnes', label: 'Carnes', total: 41000, kind: 'spend' },
      { key: 'Lacteos', label: 'Lacteos', total: 60000, kind: 'spend' },
      { key: 'Restante', label: 'Restante', total: 129000, kind: 'restante' },
    ]);
  });

  test('Comida: every raw person (no mask) + Restante', () => {
    const out = categoryDonut(
      [
        row('Comida', '2026-12-01T10:00', 20000, { persona: 'Salidas' }),
        row('Comida', '2026-12-02T10:00', 25000, { persona: 'Express' }),
        row('Comida', '2026-12-03T10:00', 10000, { persona: 'Trabajo' }),
        row('Comida', '2026-11-03T10:00', 99999, { persona: 'Express' }),
      ],
      calculos('Comida', 100000),
      '2026-12',
      'Comida'
    );
    expect(out.gastado).toBe(55000);
    expect(out.slices.map((s) => [s.key, s.total, s.kind])).toEqual([
      ['Express', 25000, 'spend'],
      ['Salidas', 20000, 'spend'],
      ['Trabajo', 10000, 'spend'],
      ['Restante', 45000, 'restante'],
    ]);
    expect(out.slices.reduce((sum, s) => sum + s.total, 0)).toBe(100000);
  });

  test('over budget: full ring of spend, excedente instead of Restante', () => {
    const out = categoryDonut(
      [
        row('Viajes', '2026-12-01T10:00', 100000, { persona: 'Andres' }),
        row('Viajes', '2026-12-02T10:00', 50000, { persona: 'Medico' }),
      ],
      calculos('Viajes', 110000),
      '2026-12',
      'Viajes'
    );
    expect(out.over).toBe(true);
    expect(out.gastado).toBe(150000);
    expect(out.pct).toBe(136);
    expect(out.excedente).toBe(40000);
    expect(out.base).toBe(150000);
    expect(out.slices.some((s) => s.kind === 'restante')).toBe(false);
    expect(out.slices.reduce((sum, s) => sum + s.total, 0)).toBe(150000);
  });

  test('no tope: ring by spend, pct null and no Restante', () => {
    const out = categoryDonut(
      [row('Extras', '2026-12-01T10:00', 30000, { persona: 'Marvin' })],
      { semaforo: [] },
      '2026-12',
      'Extras'
    );
    expect(out.tope).toBe(0);
    expect(out.pct).toBeNull();
    expect(out.over).toBe(false);
    expect(out.base).toBe(30000);
    expect(out.slices).toEqual([
      { key: 'Marvin', label: 'Marvin', total: 30000, kind: 'spend' },
    ]);
  });
});

describe('dailyStackedSeries', () => {
  test('always returns 31 days and stacks same-day rows by key', () => {
    const out = dailyStackedSeries(
      [
        row('Viajes', '2026-02-03T08:00', 1000, { persona: 'Andres' }),
        row('Viajes', '2026-02-03T09:00', 2000, { persona: 'Andres' }),
        row('Viajes', '2026-02-03T10:00', 500, { persona: 'Mari' }),
        row('Viajes', '2026-02-28T10:00', 700, { persona: 'Mari' }),
        row('Viajes', '2026-03-01T10:00', 9999, { persona: 'Andres' }),
      ],
      '2026-02'
    );
    expect(out.days).toHaveLength(31);
    expect(out.keys.map((k) => k.key)).toEqual(['Andres', 'Mari']);
    expect(out.days[2]).toEqual({
      day: 3,
      total: 3500,
      segments: [
        { key: 'Andres', total: 3000 },
        { key: 'Mari', total: 500 },
      ],
    });
    expect(out.days[27]).toEqual({
      day: 28,
      total: 700,
      segments: [{ key: 'Mari', total: 700 }],
    });
    expect(out.days[30]).toEqual({ day: 31, total: 0, segments: [] });
  });

  test('supports the pali grupo field for Super', () => {
    const out = dailyStackedSeries(
      [
        { fecha: '2026-12-05T10:00', grupo: 'Carnes', monto: 4000 },
        { fecha: '2026-12-05T11:00', grupo: 'Vegetales', monto: 1000 },
        { fecha: '2026-12-05T12:00', grupo: 'Carnes', monto: 2000 },
      ],
      '2026-12',
      'grupo'
    );
    expect(out.days[4].segments).toEqual([
      { key: 'Carnes', total: 6000 },
      { key: 'Vegetales', total: 1000 },
    ]);
    expect(out.days[0].segments).toEqual([]);
  });
});

describe('dailyCumulativeSeries', () => {
  test('accumulates spend over 31 fixed days and prorates the tope', () => {
    const out = dailyCumulativeSeries(
      [
        row('Extras', '2026-02-03T10:00', 30000),
        row('Extras', '2026-02-03T11:00', 10000),
        row('Extras', '2026-02-20T10:00', 20000),
        row('Extras', '2026-03-01T10:00', 99999),
      ],
      '2026-02',
      310000
    );
    expect(out.tope).toBe(310000);
    expect(out.days).toHaveLength(31);
    expect(out.days[2]).toEqual({
      day: 3,
      amount: 40000,
      cumulative: 40000,
      pace: 30000,
    });
    expect(out.days[1]).toEqual({ day: 2, amount: 0, cumulative: 0, pace: 20000 });
    expect(out.days[30]).toEqual({ day: 31, amount: 0, cumulative: 60000, pace: 310000 });
  });

  test('no tope: pace stays zero', () => {
    const out = dailyCumulativeSeries(
      [row('Super', '2026-12-09T10:00', 50000)],
      '2026-12',
      0
    );
    expect(out.days[8].cumulative).toBe(50000);
    expect(out.days[8].pace).toBe(0);
    expect(out.days[30].cumulative).toBe(50000);
  });
});

describe('dailyCumulativeByKey', () => {
  test('keeps cumulative totals per key across 31 days in legend order', () => {
    const out = dailyCumulativeByKey(
      [
        row('Viajes', '2026-12-02T10:00', 5000, { persona: 'Mari' }),
        row('Viajes', '2026-12-02T11:00', 3000, { persona: 'Andres' }),
        row('Viajes', '2026-12-05T10:00', 2000, { persona: 'Andres' }),
      ],
      '2026-12'
    );
    expect(out.days).toHaveLength(31);
    expect(out.keys.map((k) => k.key)).toEqual(['Andres', 'Mari']);
    expect(out.days[1]).toEqual({
      day: 2,
      total: 8000,
      segments: [
        { key: 'Andres', amount: 3000, total: 3000 },
        { key: 'Mari', amount: 5000, total: 5000 },
      ],
    });
    expect(out.days[4]).toEqual({
      day: 5,
      total: 10000,
      segments: [
        { key: 'Andres', amount: 2000, total: 5000 },
        { key: 'Mari', amount: 0, total: 5000 },
      ],
    });
    expect(out.days[30].total).toBe(10000);
  });
});

describe('weeklyStackedSeries', () => {
  test('groups 31 days into 1–7, 8–15, 16–23, 24–31 with stacked segments', () => {
    const out = weeklyStackedSeries(
      [
        row('Viajes', '2026-02-07T10:00', 1000, { persona: 'Andres' }),
        row('Viajes', '2026-02-08T10:00', 2000, { persona: 'Mari' }),
        row('Viajes', '2026-02-15T10:00', 500, { persona: 'Mari' }),
        row('Viajes', '2026-02-28T10:00', 700, { persona: 'Andres' }),
        row('Viajes', '2026-03-01T10:00', 9999, { persona: 'Andres' }),
      ],
      '2026-02'
    );
    expect(out.weeks.map((w) => [w.label, w.from, w.to, w.total])).toEqual([
      ['Sem 1', 1, 7, 1000],
      ['Sem 2', 8, 15, 2500],
      ['Sem 3', 16, 23, 0],
      ['Sem 4', 24, 31, 700],
    ]);
    expect(out.weeks[1].segments).toEqual([
      { key: 'Mari', total: 2500 },
      { key: 'Andres', total: 0 },
    ].filter((s) => s.total > 0));
  });

  test('supports pali grupo for Super', () => {
    const out = weeklyStackedSeries(
      [
        { fecha: '2026-12-09T10:00', grupo: 'Carnes', monto: 4000 },
        { fecha: '2026-12-09T11:00', grupo: 'Vegetales', monto: 1000 },
        { fecha: '2026-12-24T11:00', grupo: 'Carnes', monto: 2000 },
      ],
      '2026-12',
      'grupo'
    );
    expect(out.weeks[1].segments).toEqual([
      { key: 'Carnes', total: 4000 },
      { key: 'Vegetales', total: 1000 },
    ]);
    expect(out.weeks[3].segments).toEqual([{ key: 'Carnes', total: 2000 }]);
  });
});

describe('topGroupsWithOthers', () => {
  test('keeps top 5 by total and folds the rest into Otros', () => {
    const groups = [
      { grupo: 'A', total: 600, count: 1 },
      { grupo: 'B', total: 500, count: 1 },
      { grupo: 'C', total: 400, count: 1 },
      { grupo: 'D', total: 300, count: 2 },
      { grupo: 'E', total: 200, count: 1 },
      { grupo: 'F', total: 150, count: 3 },
      { grupo: 'G', total: 50, count: 1 },
    ];
    const out = topGroupsWithOthers(groups, 5);
    expect(out.map((g) => g.grupo)).toEqual(['A', 'B', 'C', 'D', 'E', 'Otros']);
    expect(out[5]).toEqual({ grupo: 'Otros', total: 200, count: 4 });
  });

  test('returns groups unchanged when there are 5 or fewer', () => {
    const groups = [
      { grupo: 'A', total: 100, count: 1 },
      { grupo: 'B', total: 50, count: 1 },
    ];
    expect(topGroupsWithOthers(groups, 5)).toEqual(groups);
  });
});
