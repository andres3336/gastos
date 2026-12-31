import { describe, expect, test } from 'bun:test';
import { buildFakeData } from '../public/js/fake-data.js';

const MONTH = '2026-12';
const DAY = 21;

function seededRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function row(categoria, fecha, comercio, monto, extra = {}) {
  return {
    categoria,
    fecha,
    fechaRaw: '',
    persona: extra.persona || 'Casa',
    comercio,
    descripcion: extra.descripcion || '',
    monto,
  };
}

const fixedRows = [
  row('Sobres', `${MONTH}-05T10:00`, 'Kolbi', 10560, { persona: 'Andres' }),
  row('Sobres', `${MONTH}-06T10:00`, 'Telecable', 27677),
  row('Sobres', `${MONTH}-07T10:00`, 'IPTV', 12000),
];
const realSavings = row('Sobres', `${MONTH}-01T10:00`, 'Sobres', 25000, {
  persona: 'Andres',
  descripcion: 'Carro',
});
const realEspn = row('Sobres', `${MONTH}-14T10:00`, 'ESPH', 24000, {
  persona: 'Marvin',
  descripcion: 'REAL-ESPH',
});
const realSuper = row('Super', `${MONTH}-10T12:00`, 'Pali', 100000, {
  descripcion: 'REAL-SUPER',
});
const prevSuper = row('Super', '2026-11-10T12:00', 'Pali', 50000);

const priorBills = [];
for (let i = 0; i < 3; i++) {
  const monthKey = ['2026-09', '2026-10', '2026-11'][i];
  priorBills.push(row('Sobres', `${monthKey}-14T10:00`, 'ESPH', 20000 + i * 1000, { persona: 'Marvin' }));
  priorBills.push(row('Sobres', `${monthKey}-11T10:00`, 'CNFL', 22000 + i * 500));
  priorBills.push(row('Sobres', `${monthKey}-20T10:00`, 'AYA', 30000 + i * 1000));
}

const data = {
  raw: [prevSuper, ...priorBills, ...fixedRows, realSavings, realEspn, realSuper],
  calculos: {
    semaforo: [
      { categoria: 'Super', tope: 230000 },
      { categoria: 'Comida', tope: 100000 },
      { categoria: 'Viajes', tope: 110000 },
      { categoria: 'Extras', tope: 100000 },
    ],
    sobres: [],
  },
  pali: [{ fecha: `${MONTH}-10T12:00`, grupo: 'Carnes', comercio: 'Pali', descripcion: 'Carne', monto: 10000 }],
  sources: { raw: 'raw', calculos: 'calculos', pali: 'pali' },
};

function currentRows(fake) {
  return fake.raw.filter((r) => r.fecha.startsWith(`${MONTH}-`));
}

describe('buildFakeData', () => {
  test('preserves real history, fixed bills and all Ahorros rows', () => {
    const fake = buildFakeData(data, MONTH, { rng: seededRng(42), todayDay: DAY });
    const current = currentRows(fake);

    expect(fake.fake).toBe(true);
    expect(fake.fakeMonth).toBe(MONTH);
    expect(fake.calculos).toBe(data.calculos);
    expect(fake.pali).toBe(data.pali);

    for (const preserved of [...fixedRows, realSavings]) {
      expect(current.includes(preserved)).toBe(true);
    }
    expect(current.filter((r) => r.comercio === 'Sobres')).toHaveLength(1);

    expect(current.some((r) => r.descripcion === 'REAL-SUPER')).toBe(false);
    expect(current.some((r) => r.descripcion === 'REAL-ESPH')).toBe(false);

    const beforeHistory = data.raw.filter((r) => !r.fecha.startsWith(`${MONTH}-`));
    const afterHistory = fake.raw.filter((r) => !r.fecha.startsWith(`${MONTH}-`));
    expect(afterHistory).toHaveLength(beforeHistory.length);
    for (const preserved of beforeHistory) expect(afterHistory.includes(preserved)).toBe(true);
  });

  test('generates current-month consumibles and variable bills only', () => {
    const fake = buildFakeData(data, MONTH, { rng: seededRng(7), todayDay: DAY });
    const current = currentRows(fake);

    for (const categoria of ['Super', 'Comida', 'Viajes', 'Extras']) {
      expect(current.some((r) => r.categoria === categoria)).toBe(true);
    }

    expect(current.every((r) => Number.isInteger(r.monto) && r.monto > 0)).toBe(true);
    expect(current.every((r) => Number(r.fecha.slice(8, 10)) <= DAY)).toBe(true);

    const variable = current.filter((r) => (
      r.categoria === 'Sobres' && ['ESPH', 'CNFL', 'AYA'].includes(r.comercio)
    ));
    for (const comercio of ['ESPH', 'CNFL', 'AYA']) {
      expect(variable.filter((r) => r.comercio === comercio).length).toBeLessThanOrEqual(1);
    }

    const otherBills = current.filter((r) => (
      r.categoria === 'Sobres'
      && ['Kolbi', 'Telecable', 'IPTV'].includes(r.comercio)
    ));
    expect(otherBills).toHaveLength(fixedRows.length);
    expect(current.filter((r) => r.comercio === 'Sobres').length).toBeGreaterThan(0);
  });

  test('is deterministic for the same rng seed and day', () => {
    const a = buildFakeData(data, MONTH, { rng: seededRng(99), todayDay: DAY });
    const b = buildFakeData(data, MONTH, { rng: seededRng(99), todayDay: DAY });
    expect(a.raw).toEqual(b.raw);
  });
});
