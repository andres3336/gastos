import { describe, expect, test } from 'bun:test';
import {
  rawPersonBreakdown,
  monthlyByRawPerson,
  paliProductRankings,
} from '../lib/calc.js';

/** Extras row helper (raw Extras shape). */
const extra = (fecha, persona, monto, extraFields = {}) => ({
  categoria: 'Extras',
  fecha,
  persona,
  comercio: 'Universal',
  descripcion: 'Compra',
  monto,
  ...extraFields,
});

describe('rawPersonBreakdown', () => {
  test('keeps raw persons separate (Marvin/Miriam stay apart)', () => {
    const out = rawPersonBreakdown([
      extra('2026-08-01T12:00', 'Andres', 10000),
      extra('2026-08-02T12:00', 'Mari', 5000),
      extra('2026-08-03T12:00', 'Marvin', 3000),
      extra('2026-08-04T12:00', 'Miriam', 2000),
      extra('2026-08-05T12:00', 'Andres', 20000),
    ]);
    expect(out.map((p) => p.persona)).toEqual(['Andres', 'Mari', 'Marvin', 'Miriam']);
    expect(out[0]).toEqual({ persona: 'Andres', total: 30000, count: 2, average: 15000 });
  });

  test('blank persona falls back to "?", order is total desc then count then A-Z', () => {
    const out = rawPersonBreakdown([
      extra('2026-08-01T12:00', '', 1000),
      extra('2026-08-02T12:00', 'Zeta', 1000),
      extra('2026-08-03T12:00', 'Alfa', 1000),
      extra('2026-08-04T12:00', 'Alfa', 1000),
    ]);
    expect(out.map((p) => [p.persona, p.count])).toEqual([
      ['Alfa', 2], ['?', 1], ['Zeta', 1],
    ]);
  });
});

describe('monthlyByRawPerson', () => {
  test('fills months without rows with zeros and keeps raw people per month', () => {
    const out = monthlyByRawPerson([
      extra('2026-07-01T12:00', 'Andres', 1000),
      extra('2026-07-02T12:00', 'Marvin', 500),
      extra('2026-06-01T12:00', 'Andres', 9999),
    ], ['2026-07', '2026-08']);
    expect(out).toHaveLength(2);
    expect(out[0].month).toBe('2026-07');
    expect(out[0].total).toBe(1500);
    expect(out[0].count).toBe(2);
    expect(out[0].people.map((p) => p.persona)).toEqual(['Andres', 'Marvin']);
    expect(out[1]).toEqual({ month: '2026-08', total: 0, count: 0, people: [] });
  });
});

describe('Extras product rankings', () => {
  test('reuses paliProductRankings over descriptions', () => {
    const { byCount, byPrice } = paliProductRankings([
      extra('2026-08-01T12:00', 'Andres', 10000, { descripcion: 'Tennis' }),
      extra('2026-08-02T12:00', 'Andres', 20000, { descripcion: 'tennis' }),
      extra('2026-08-03T12:00', 'Mari', 50000, { descripcion: 'Botella Agua' }),
    ]);
    expect(byCount[0]).toMatchObject({ descripcion: 'Tennis', count: 2, total: 30000, average: 15000 });
    expect(byPrice[0]).toMatchObject({ descripcion: 'Botella Agua', count: 1, average: 50000 });
  });
});
