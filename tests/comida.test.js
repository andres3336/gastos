import { describe, expect, test } from 'bun:test';
import {
  merchantBreakdown,
  tripPersonBreakdown,
  tripRouteRankings,
  tripEssentialFloor,
} from '../lib/calc.js';
import { FOOD_ESSENTIAL_MOTIVES } from '../lib/config.js';

/** Meal row helper (raw Comida shape). */
const meal = (fecha, persona, monto, extra = {}) => ({
  categoria: 'Comida',
  fecha,
  persona,
  comercio: 'KFC',
  descripcion: 'Multi',
  monto,
  ...extra,
});

describe('merchantBreakdown', () => {
  test('groups case-insensitively keeping the first spelling', () => {
    const out = merchantBreakdown([
      meal('2026-08-01T12:00', 'Salidas', 6000, { comercio: 'Burber King' }),
      meal('2026-08-02T12:00', 'Express', 4000, { comercio: 'burber king' }),
      meal('2026-08-03T12:00', 'Trabajo', 2000, { comercio: '  Burber   King ' }),
      meal('2026-08-04T12:00', 'Salidas', 5000, { comercio: 'KFC' }),
    ]);
    expect(out.map((m) => m.comercio)).toEqual(['Burber King', 'KFC']);
    expect(out[0]).toEqual({ comercio: 'Burber King', total: 12000, count: 3, average: 4000 });
    expect(out[1].average).toBe(5000);
  });

  test('blank comercios fall back to "?" and ties break by count then A-Z', () => {
    const out = merchantBreakdown([
      meal('2026-08-01T12:00', 'Salidas', 1000, { comercio: '' }),
      meal('2026-08-02T12:00', 'Salidas', 1000, { comercio: 'Zeta' }),
      meal('2026-08-03T12:00', 'Salidas', 1000, { comercio: 'Alfa' }),
      meal('2026-08-04T12:00', 'Salidas', 1000, { comercio: 'Alfa' }),
    ]);
    expect(out.map((m) => [m.comercio, m.count])).toEqual([
      ['Alfa', 2], ['?', 1], ['Zeta', 1],
    ]);
  });
});

describe('Comida person breakdown', () => {
  test('groups Andrés (Salidas/Trabajo) and Casa (Express) via PERSONA_MASK', () => {
    const out = tripPersonBreakdown([
      meal('2026-08-01T12:00', 'Salidas', 6000),
      meal('2026-08-02T12:00', 'Trabajo', 4000),
      meal('2026-08-03T12:00', 'Express', 5000),
    ]);
    expect(out.map((p) => p.persona)).toEqual(['Andres', 'Casa']);
    expect(out[0].total).toBe(10000);
    expect(out[0].count).toBe(2);
    expect(out[0].motives.map((m) => m.motive)).toEqual(['Salidas', 'Trabajo']);
    expect(out[1].motives.map((m) => m.motive)).toEqual(['Express']);
  });
});

describe('Comida places (description rankings)', () => {
  test('groups descriptions case-insensitively and keeps the dominant motive', () => {
    const out = tripRouteRankings([
      meal('2026-08-01T12:00', 'Express', 5000, { descripcion: 'Uber Eats' }),
      meal('2026-08-02T12:00', 'Express', 6000, { descripcion: 'uber eats' }),
      meal('2026-08-03T12:00', 'Salidas', 7000, { descripcion: 'Lagunilla' }),
    ], 5);
    expect(out.map((r) => r.descripcion)).toEqual(['Uber Eats', 'Lagunilla']);
    expect(out[0].count).toBe(2);
    expect(out[0].average).toBe(5500);
    expect(out[0].motive).toBe('Express');
  });
});

describe('Comida essential floor', () => {
  test('only Trabajo counts as essential', () => {
    expect(FOOD_ESSENTIAL_MOTIVES).toEqual(['Trabajo']);
    const months = ['2026-07', '2026-08'];
    const floor = tripEssentialFloor([
      meal('2026-07-05T12:00', 'Trabajo', 4000),
      meal('2026-08-05T12:00', 'Trabajo', 6000),
      meal('2026-08-06T12:00', 'Salidas', 99999),
      meal('2026-08-07T12:00', 'Express', 88888),
    ], months, FOOD_ESSENTIAL_MOTIVES);
    expect(floor.motives.map((m) => m.motive)).toEqual(['Trabajo']);
    expect(floor.motives[0].person).toBe('Andres');
    expect(floor.total.total).toBe(10000);
    expect(floor.total.min).toEqual({ month: '2026-07', total: 4000, count: 1 });
    expect(floor.total.average).toBe(5000);
  });
});
