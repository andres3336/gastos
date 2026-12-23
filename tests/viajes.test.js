import { describe, expect, test } from 'bun:test';
import {
  monthWindow,
  tripPersonBreakdown,
  tripMotiveBreakdown,
  tripRouteRankings,
  tripMonthlySummary,
  tripEssentialFloor,
  tripMonthlyByPerson,
} from '../lib/calc.js';
import { TRIP_ESSENTIAL_MOTIVES, TRIP_MOTIVE_LABELS, PERSONA_MASK } from '../lib/config.js';

/** Trip row helper (raw Viajes row shape). */
const trip = (fecha, persona, monto, extra = {}) => ({
  categoria: 'Viajes',
  fecha,
  persona,
  comercio: 'Uber',
  descripcion: '',
  monto,
  ...extra,
});

describe('monthWindow', () => {
  test('returns an ascending 6-month window ending at endMonth', () => {
    expect(monthWindow('2026-12', 6)).toEqual([
      '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12',
    ]);
  });

  test('respects fromMonth (never goes before it)', () => {
    expect(monthWindow('2026-07', 6, '2026-06')).toEqual(['2026-06', '2026-07']);
    expect(monthWindow('2026-05', 6, '2026-06')).toEqual([]);
  });

  test('count 0 (or negative) and endMonth before DATA_START_MONTH give []', () => {
    expect(monthWindow('2026-12', 0)).toEqual([]);
    expect(monthWindow('2026-12', -1)).toEqual([]);
    expect(monthWindow('2026-05', 6)).toEqual([]);
  });
});

describe('tripPersonBreakdown', () => {
  const trips = [
    trip('2026-08-03T08:00', 'Andres', 1000),
    trip('2026-08-04T09:00', 'Trabajo', 2000),
    trip('2026-08-08T21:00', 'Salidas', 3000),
    trip('2026-08-05T10:00', 'Mari', 5000),
    trip('2026-08-06T11:00', 'Medico', 1500),
  ];

  test('groups Andres/Trabajo/Salidas and Mari/Medico via PERSONA_MASK', () => {
    const out = tripPersonBreakdown(trips);
    expect(out.map((p) => p.persona)).toEqual(['Mari', 'Andres']);

    const andres = out.find((p) => p.persona === 'Andres');
    expect(andres.total).toBe(6000);
    expect(andres.count).toBe(3);
    expect(andres.average).toBe(2000);
    expect(andres.motives.map((m) => [m.motive, m.total, m.count])).toEqual([
      ['Salidas', 3000, 1],
      ['Trabajo', 2000, 1],
      ['Andres', 1000, 1],
    ]);
    expect(andres.motives[0].average).toBe(3000);

    const mari = out.find((p) => p.persona === 'Mari');
    expect(mari.total).toBe(6500);
    expect(mari.count).toBe(2);
    expect(mari.average).toBe(3250);
    expect(mari.motives.map((m) => m.motive)).toEqual(['Mari', 'Medico']);
  });

  test('sorts by total desc and breaks ties by persona A-Z', () => {
    const out = tripPersonBreakdown([
      trip('2026-08-01T08:00', 'Casa', 1000),
      trip('2026-08-02T08:00', 'Andres', 1000),
    ]);
    expect(out.map((p) => p.persona)).toEqual(['Andres', 'Casa']);
  });

  test('unmapped personas fall into Otros', () => {
    const out = tripPersonBreakdown([trip('2026-08-01T08:00', 'Zzz', 500)]);
    expect(out).toHaveLength(1);
    expect(out[0].persona).toBe('Otros');
  });
});

describe('tripMotiveBreakdown', () => {
  // 2026-08-03 es lunes; 2026-08-08 es sábado; 2026-08-09 es domingo.
  const trips = [
    trip('2026-08-03T08:00', 'Trabajo', 3000),
    trip('2026-08-08T10:00', 'Trabajo', 2000),
    trip('2026-08-09T10:00', 'Salidas', 4000),
  ];

  test('counts, averages and Monday-first weekday profile', () => {
    const out = tripMotiveBreakdown(trips);
    expect(out.map((m) => m.motive)).toEqual(['Trabajo', 'Salidas']);

    const trabajo = out[0];
    expect(trabajo.count).toBe(2);
    expect(trabajo.total).toBe(5000);
    expect(trabajo.average).toBe(2500);
    expect(trabajo.person).toBe('Andres');
    expect(trabajo.weekdays).toHaveLength(7);
    expect(trabajo.weekdays[0]).toEqual({ index: 0, label: 'Lun', count: 1, total: 3000 });
    expect(trabajo.weekdays[5]).toEqual({ index: 5, label: 'Sáb', count: 1, total: 2000 });
    expect(trabajo.weekdays[6].count).toBe(0);

    const salidas = out[1];
    expect(salidas.person).toBe('Andres');
    expect(salidas.weekdays[6]).toEqual({ index: 6, label: 'Dom', count: 1, total: 4000 });
  });

  test('averagePerMonth divides by the window length (null without months)', () => {
    expect(tripMotiveBreakdown(trips, null)[0].averagePerMonth).toBeNull();
    expect(tripMotiveBreakdown(trips, [])[0].averagePerMonth).toBeNull();
    expect(tripMotiveBreakdown(trips, ['2026-07', '2026-08'])[0].averagePerMonth).toBe(1);
  });

  test('blank motives fall back to "?" and Mari motives bucket to Mari', () => {
    const out = tripMotiveBreakdown([trip('2026-08-01T08:00', '', 100)]);
    expect(out[0].motive).toBe('?');
    expect(out[0].person).toBe('Otros');
    expect(tripMotiveBreakdown([trip('2026-08-01T08:00', 'Medico', 100)])[0].person).toBe('Mari');
  });
});

describe('tripRouteRankings', () => {
  const trips = [
    trip('2026-08-03T08:00', 'Trabajo', 3000, { descripcion: 'Casa - HSDJ' }),
    trip('2026-08-04T08:00', 'Andres', 2500, { descripcion: 'Casa - HSDJ' }),
    trip('2026-08-05T08:00', 'Trabajo', 1000, { descripcion: 'casa - hsdj' }),
    trip('2026-08-06T08:00', 'Salidas', 5000, { descripcion: 'HSDJ - Casa' }),
    trip('2026-08-07T08:00', 'Mari', 700, { descripcion: 'Casa - Hakkoda' }),
    trip('2026-08-08T08:00', 'Medico', 900, { descripcion: 'CASA - Hakkoda' }),
    trip('2026-08-09T08:00', 'Mari', 600, { comercio: 'Didi', descripcion: '' }),
  ];

  test('groups case-insensitively keeping the first spelling', () => {
    const out = tripRouteRankings(trips, 10);
    const hsdj = out.find((r) => r.descripcion === 'Casa - HSDJ');
    expect(hsdj.count).toBe(3);
    expect(hsdj.total).toBe(6500);
    expect(hsdj.average).toBeCloseTo(6500 / 3, 5);
    expect(out.find((r) => r.descripcion === 'Casa - Hakkoda').count).toBe(2);
  });

  test('separates outbound and return trips (direction stays in the name)', () => {
    const out = tripRouteRankings(trips, 10);
    expect(out.map((r) => r.descripcion)).toContain('HSDJ - Casa');
    const back = out.find((r) => r.descripcion === 'HSDJ - Casa');
    expect(back.count).toBe(1);
    expect(back.total).toBe(5000);
    expect(back.motive).toBe('Salidas');
  });

  test('orders by count desc, total desc and picks the dominant motive', () => {
    const out = tripRouteRankings(trips, 10);
    expect(out[0].descripcion).toBe('Casa - HSDJ');
    expect(out[0].motive).toBe('Trabajo'); // 2 viajes vs 1 de Andres
    // Empate de count: HSDJ - Casa (5,000) antes que Casa - Hakkoda (1,600).
    const tied = out.filter((r) => r.count === 1);
    expect(tied[0].descripcion).toBe('HSDJ - Casa');
    expect(tripRouteRankings(trips, 2)).toHaveLength(2);
  });

  test('blank descriptions fall back to the comercio', () => {
    const out = tripRouteRankings(trips, 10);
    expect(out.find((r) => r.descripcion === 'Didi')).toBeDefined();
  });
});

describe('tripMonthlySummary', () => {
  const months = ['2026-07', '2026-08', '2026-09'];
  const trips = [
    trip('2026-07-10T08:00', 'Trabajo', 10000),
    trip('2026-09-01T08:00', 'Trabajo', 20000),
    trip('2026-09-20T08:00', 'Salidas', 30000),
    trip('2026-06-15T08:00', 'Trabajo', 99999), // fuera de la ventana
  ];

  test('fills months without trips with 0', () => {
    const s = tripMonthlySummary(trips, months);
    expect(s.months).toEqual([
      { month: '2026-07', total: 10000, count: 1 },
      { month: '2026-08', total: 0, count: 0 },
      { month: '2026-09', total: 50000, count: 2 },
    ]);
    expect(s.monthsCount).toBe(3);
    expect(s.activeMonths).toBe(2);
  });

  test('min/max only consider active months (empty months never win)', () => {
    const s = tripMonthlySummary(trips, months);
    expect(s.min).toEqual({ month: '2026-07', total: 10000, count: 1 });
    expect(s.max).toEqual({ month: '2026-09', total: 50000, count: 2 });
  });

  test('averages divide by the window; fare by the trip count', () => {
    const s = tripMonthlySummary(trips, months);
    expect(s.total).toBe(60000); // la fila de junio queda fuera
    expect(s.count).toBe(3);
    expect(s.average).toBe(20000);
    expect(s.averageTrips).toBe(1);
    expect(s.averageFare).toBe(20000);
  });

  test('an empty window gives zeros, not NaN', () => {
    const s = tripMonthlySummary(trips, []);
    expect(s).toEqual({
      months: [],
      total: 0,
      count: 0,
      activeMonths: 0,
      monthsCount: 0,
      min: null,
      max: null,
      average: 0,
      averageTrips: 0,
      averageFare: 0,
    });
  });
});

describe('tripEssentialFloor', () => {
  const months = ['2026-07', '2026-08'];
  const trips = [
    trip('2026-07-05T08:00', 'Trabajo', 10000),
    trip('2026-07-06T08:00', 'Medico', 5000),
    trip('2026-08-05T08:00', 'Trabajo', 1000),
    trip('2026-08-06T08:00', 'Medico', 6000),
    trip('2026-08-07T21:00', 'Salidas', 99999), // no esencial
    trip('2026-08-08T08:00', 'Andres', 12345), // propios, no esencial
  ];

  test('defaults to Trabajo + Medico, excluding Salidas and propios', () => {
    const floor = tripEssentialFloor(trips, months);
    expect(floor.motives.map((m) => m.motive)).toEqual(TRIP_ESSENTIAL_MOTIVES);
    expect(floor.motives.map((m) => m.person)).toEqual(['Andres', 'Mari']);

    const trabajo = floor.motives[0].summary;
    expect(trabajo.total).toBe(11000);
    expect(trabajo.count).toBe(2);
    expect(trabajo.average).toBe(5500);
    expect(trabajo.min).toEqual({ month: '2026-08', total: 1000, count: 1 });

    const medico = floor.motives[1].summary;
    expect(medico.total).toBe(11000);
    expect(medico.min).toEqual({ month: '2026-07', total: 5000, count: 1 });

    expect(floor.total.total).toBe(22000); // sin Salidas ni propios
  });

  test('the combined total is a real month, not the sum of per-motive minimums', () => {
    const floor = tripEssentialFloor(trips, months);
    expect(floor.total.min).toEqual({ month: '2026-08', total: 7000, count: 2 });
    expect(floor.total.min.total).not.toBe(1000 + 5000); // suma de mínimos
    expect(floor.total.average).toBe(11000);
    expect(floor.months).toEqual(months);
  });

  test('includes every requested motive even with no trips', () => {
    const floor = tripEssentialFloor([], months);
    expect(floor.motives).toHaveLength(2);
    for (const m of floor.motives) {
      expect(m.summary.count).toBe(0);
      expect(m.summary.total).toBe(0);
      expect(m.summary.average).toBe(0);
      expect(m.summary.min).toBeNull();
    }
    expect(floor.total.count).toBe(0);
    expect(floor.total.average).toBe(0);
  });

  test('accepts a custom motive list', () => {
    const floor = tripEssentialFloor(trips, months, ['Salidas']);
    expect(floor.motives.map((m) => m.motive)).toEqual(['Salidas']);
    expect(floor.total.total).toBe(99999);
  });
});

describe('tripMonthlyByPerson', () => {
  const months = ['2026-07', '2026-08'];
  const trips = [
    trip('2026-07-05T08:00', 'Trabajo', 1000),
    trip('2026-07-06T08:00', 'Mari', 2000),
    trip('2026-07-07T21:00', 'Salidas', 500),
  ];

  test('returns totals, count and person breakdown per month', () => {
    const out = tripMonthlyByPerson(trips, months);
    expect(out).toHaveLength(2);

    const jul = out[0];
    expect(jul.month).toBe('2026-07');
    expect(jul.total).toBe(3500);
    expect(jul.count).toBe(3);
    expect(jul.people.map((p) => p.persona)).toEqual(['Mari', 'Andres']);
    const andres = jul.people[1];
    expect(andres.total).toBe(1500);
    expect(andres.count).toBe(2);
    expect(andres.motives.map((m) => m.motive).sort()).toEqual(['Salidas', 'Trabajo']);

    expect(out[1]).toEqual({ month: '2026-08', total: 0, count: 0, people: [] });
  });
});

describe('viajes config labels', () => {
  test('essential motives are Trabajo and Medico', () => {
    expect(TRIP_ESSENTIAL_MOTIVES).toEqual(['Trabajo', 'Medico']);
  });

  test('motive labels cover every raw Viajes motive', () => {
    expect(TRIP_MOTIVE_LABELS).toEqual({
      Andres: 'Propios',
      Mari: 'Propios',
      Trabajo: 'Trabajo',
      Salidas: 'Salidas',
      Medico: 'Médico',
    });
  });

  test('reuses PERSONA_MASK grouping (Andrés/Mari)', () => {
    expect(PERSONA_MASK.Andres).toBe('Andres');
    expect(PERSONA_MASK.Trabajo).toBe('Andres');
    expect(PERSONA_MASK.Salidas).toBe('Andres');
    expect(PERSONA_MASK.Mari).toBe('Mari');
    expect(PERSONA_MASK.Medico).toBe('Mari');
  });
});
