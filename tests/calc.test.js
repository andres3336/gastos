import { describe, expect, test } from 'bun:test';
import {
  parseFecha,
  parseMonto,
  monthKey,
  dayKey,
  currentMonthKey,
  weekStartKey,
  cleanRaw,
  cleanPali,
  parseCalculosSheet,
  spendStatus,
  monthProgress,
  paliGroupTotals,
  paliGroupBreakdown,
  sortPaliItems,
  paliReceipts,
  paliProductRankings,
  humanizeText,
  monthKeysInData,
  fmtLongMonthLabel,
  budgetTone,
  categoryBudget,
  findLeakMonths,
  billsMonthlyAverage,
  monthRows,
  personaBucket,
  billCheck,
  billAverage,
  billExpected,
  estimatedBillDate,
  savingsCycle,
  savingsAccumulated,
  savingsTarget,
  monthSpend,
  spendSince,
  groupByMonth,
  monthTotalsByCategory,
  averageLastMonths,
  envelopeScheme,
  fmtMonthLabel,
  fmtDayLabel,
  fmtTimeLabel,
  fmtDateTimeLabel,
  prevMonth,
  nextMonth,
  monthsInData,
  monthDelta,
  monthCategoryBreakdown,
  topMerchants,
  frequentMerchants,
  deriveSemaphore,
  monthDistribution,
  monthDistributionBreakdown,
  groupByQuincena,
  budgetDistribution,
  budgetCardItems,
  balanceCategories,
  monthDayTotals,
  calendarGrid,
  groupSuperPurchases,
  transactionsMonthRows,
} from '../lib/calc.js';
import { fmtSignedThousands } from '../public/js/format.js';

const row = (categoria, fecha, monto, extra = {}) => ({
  categoria,
  fecha,
  monto,
  persona: '',
  comercio: '',
  descripcion: '',
  ...extra,
});

describe('parseFecha', () => {
  test('parses PM and normalizes to 24h wall time', () => {
    expect(parseFecha('06/01/26 02:35 PM')).toBe('2026-06-01T14:35');
  });
  test('handles noon and midnight edges', () => {
    expect(parseFecha('06/01/26 12:00 PM')).toBe('2026-06-01T12:00');
    expect(parseFecha('06/01/26 12:05 AM')).toBe('2026-06-01T00:05');
  });
  test('rejects junk', () => {
    expect(parseFecha('')).toBeNull();
    expect(parseFecha('nope')).toBeNull();
  });
});

describe('parseMonto', () => {
  test('strips commas and quotes', () => {
    expect(parseMonto('"6,000"')).toBe(6000);
    expect(parseMonto('652')).toBe(652);
  });
  test('rejects junk', () => {
    expect(parseMonto('')).toBeNull();
    expect(parseMonto('abc')).toBeNull();
  });
});

test('monthKey and dayKey', () => {
  expect(monthKey('2026-06-01T14:35')).toBe('2026-06');
  expect(dayKey('2026-06-01T14:35')).toBe('2026-06-01');
});

test('currentMonthKey and weekStartKey (Thursday 2026-12-17)', () => {
  const thursday = new Date(2026, 11, 17);
  expect(currentMonthKey(thursday)).toBe('2026-12');
  expect(weekStartKey(thursday)).toBe('2026-12-14');
});

describe('cleanRaw', () => {
  test('skips header, blank rows and rows without fecha', () => {
    const rows = [
      ['Categoria', 'Fecha', 'Persona', 'Comercio', 'Descripcion', 'Monto', 'Mes'],
      ['Comida', '06/01/26 12:34 PM', 'Salidas', 'KFC', 'Multi Escazu', '6,000', 'Jun'],
      ['', '', '', '', '', '', 'Jun'],
      [',,,,,,Dec'],
      ['Comida', '', 'Salidas', 'KFC', 'x', '1,000', 'Jun'],
    ];
    const out = cleanRaw(rows);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      categoria: 'Comida',
      fecha: '2026-06-01T12:34',
      monto: 6000,
      persona: 'Salidas',
    });
  });

  test('normalizes Recibos, Ahorros and Sobres into one Sobres category', () => {
    const rows = [
      ['Categoria', 'Fecha', 'Persona', 'Comercio', 'Descripcion', 'Monto', 'Mes'],
      ['Recibos', '12/01/26 10:00 AM', 'Andres', 'BCR', 'Carro', '300000', 'Dic'],
      ['Ahorros', '12/01/26 10:00 AM', 'Andres', 'Sobres', 'Marchamo', '8333', 'Dic'],
      ['Sobres', '12/01/26 10:00 AM', 'Mari', 'Ahorro', 'Aguinaldo', '5000', 'Dic'],
      ['Sobres', '12/01/26 10:00 AM', 'Casa', 'Telecable', 'Internet', '27677', 'Dic'],
      ['Comida', '12/02/26 10:00 AM', 'Andres', 'BCR', 'Almuerzo', '4000', 'Dic'],
    ];
    const out = cleanRaw(rows);
    expect(out.map((r) => [r.categoria, r.comercio])).toEqual([
      ['Sobres', 'BCR'],
      ['Sobres', 'Sobres'],
      ['Sobres', 'Ahorro'],
      ['Sobres', 'Telecable'],
      ['Comida', 'BCR'],
    ]);
  });
});

describe('cleanPali', () => {
  test('keeps rows with unknown groups (the "Casa" quirk)', () => {
    const rows = [
      ['Fecha', 'Grupo', 'Comercio', 'Descripcion', 'Monto'],
      ['12/17/26 12:36 PM', 'Casa', 'Pali', 'PAPEL HIGIENICO', '5,000'],
    ];
    const out = cleanPali(rows);
    expect(out[0]).toMatchObject({ grupo: 'Casa', monto: 5000 });
  });
});

describe('parseCalculosSheet', () => {
  const rows = [
    ['Sobre', 'Persona', 'Descripcion', 'Mensual', 'Anual', '', 'Categoria', 'Persona', 'Suma', '', 'Categoria', 'Tope', 'Suma', 'Restante', '', 'Categoria', 'Descripcion', 'Suma'],
    ['Recibos', 'Casa', 'Telecable', '30', '360', '', 'Comida', 'Express', '24', '', 'Recibos', '124', '69', '51', '', 'Ahorros', ' 2026++', '13,200,000'],
  ];
  const parsed = parseCalculosSheet(rows);

  test('scales blocks 1-3 by 1000', () => {
    expect(parsed.sobres[0]).toMatchObject({ mensual: 30000, anual: 360000 });
    expect(parsed.decemberByPerson[0]).toMatchObject({ suma: 24000 });
    expect(parsed.semaforo[0]).toMatchObject({ tope: 124000, suma: 69000, restante: 51000 });
  });

  test('keeps block 4 display values unscaled', () => {
    expect(parsed.summary[0]).toMatchObject({ value: 13200000 });
  });
});

describe('spendStatus (pace-aware)', () => {
  test('behind pace >10 pts is green (mid-month examples)', () => {
    expect(spendStatus(32, 100, 0.55).key).toBe('green'); // viajes a mitad de mes
    expect(spendStatus(6, 100, 0.55).key).toBe('green'); // extras a mitad de mes
  });
  test('on pace ±10 pts is yellow', () => {
    expect(spendStatus(55, 100, 0.55).key).toBe('yellow');
    expect(spendStatus(64, 100, 0.55).key).toBe('yellow'); // +9 pts
  });
  test('ahead of pace ≥10 pts is red', () => {
    expect(spendStatus(66, 100, 0.55).key).toBe('red'); // +11 pts
    expect(spendStatus(100, 100, 0.55).key).toBe('red'); // ya se pasó del tope
  });
  test('closed month (elapsed 1): green until 90%, yellow to 100%, red over', () => {
    expect(spendStatus(60, 100, 1).key).toBe('green');
    expect(spendStatus(95, 100, 1).key).toBe('yellow');
    expect(spendStatus(105, 100, 1).key).toBe('red');
  });
  test('default elapsed is 1; null elapsed or zero budget is na', () => {
    expect(spendStatus(60, 100).key).toBe('green');
    expect(spendStatus(10, 100, null).key).toBe('na');
    expect(spendStatus(50, 0).key).toBe('na');
  });
});

describe('monthProgress', () => {
  test('day 17 of December is 17/31; null closes the month', () => {
    expect(monthProgress('2026-12', 17)).toBeCloseTo(17 / 31);
    expect(monthProgress('2026-12')).toBe(1);
  });
});

describe('paliGroupTotals', () => {
  test('sums by grupo verbatim, sorted desc with A-Z ties', () => {
    const items = [
      { grupo: 'Carnes', monto: 1000 },
      { grupo: 'Casa', monto: 500 },
      { grupo: 'Carnes', monto: 2000 },
      { grupo: 'Bebidas', monto: 500 },
    ];
    expect(paliGroupTotals(items)).toEqual([
      { grupo: 'Carnes', total: 3000 },
      { grupo: 'Bebidas', total: 500 },
      { grupo: 'Casa', total: 500 },
    ]);
  });

  test('keeps unknown or blank groups instead of reclassifying them', () => {
    const items = [
      { grupo: 'Casa', monto: 100 },
      { grupo: '', monto: 50 },
    ];
    expect(paliGroupTotals(items)).toEqual([
      { grupo: 'Casa', total: 100 },
      { grupo: '?', total: 50 },
    ]);
  });
});

describe('pali breakdown and receipts', () => {
  const items = [
    { fecha: '2026-12-09T10:49', grupo: 'Harinas', descripcion: 'HARINA', monto: 1000 },
    { fecha: '2026-12-09T10:49', grupo: 'Harinas', descripcion: 'HARINA', monto: 2000 },
    { fecha: '2026-12-09T10:49', grupo: 'Carnes', descripcion: 'POLLO', monto: 5000 },
    { fecha: '2026-12-09T10:49', grupo: 'Bebidas', descripcion: 'JUGO', monto: 500 },
    { fecha: '2026-12-01T12:24', grupo: 'Casa', descripcion: 'JABON', monto: 700 },
  ];

  test('breakdown adds item counts and keeps total order', () => {
    expect(paliGroupBreakdown(items.slice(0, 4))).toEqual([
      { grupo: 'Carnes', total: 5000, count: 1 },
      { grupo: 'Harinas', total: 3000, count: 2 },
      { grupo: 'Bebidas', total: 500, count: 1 },
    ]);
  });

  test('sorts items by group A-Z then description A-Z', () => {
    const sorted = sortPaliItems(items.slice(0, 4));
    expect(sorted.map((i) => `${i.grupo}:${i.descripcion}`)).toEqual([
      'Bebidas:JUGO',
      'Carnes:POLLO',
      'Harinas:HARINA',
      'Harinas:HARINA',
    ]);
  });

  test('groups receipts newest first with sorted items', () => {
    const receipts = paliReceipts(items);
    expect(receipts.map((r) => r.fecha)).toEqual([
      '2026-12-09T10:49',
      '2026-12-01T12:24',
    ]);
    expect(receipts[0].items.map((i) => i.grupo)).toEqual(['Bebidas', 'Carnes', 'Harinas', 'Harinas']);
  });
});

describe('humanizeText', () => {
  test('turns ALL CAPS into readable sentence case', () => {
    expect(humanizeText('LECHE  DELACTOMY')).toBe('Leche delactomy');
    expect(humanizeText('MANTEQUILLA')).toBe('Mantequilla');
  });

  test('keeps mixed-case text and digit tokens intact', () => {
    expect(humanizeText('Pali Select')).toBe('Pali Select');
    expect(humanizeText('LECHE 1L')).toBe('Leche 1L');
    expect(humanizeText('')).toBe('');
  });
});

describe('monthKeysInData', () => {
  test('returns sorted unique month keys', () => {
    expect(monthKeysInData([
      { fecha: '2026-12-09T10:49' },
      { fecha: '2026-06-01T12:00' },
      { fecha: '2026-12-01T12:00' },
      { fecha: null },
    ])).toEqual(['2026-06', '2026-12']);
  });
});

describe('shared budget snapshot', () => {
  test('formats long month labels', () => {
    expect(fmtLongMonthLabel('2026-12')).toBe('Diciembre 2026');
    expect(fmtLongMonthLabel('')).toBe('');
  });

  test('uses the 60/80 tones', () => {
    expect(budgetTone(60, 100)).toBe('green');
    expect(budgetTone(61, 100)).toBe('yellow');
    expect(budgetTone(80, 100)).toBe('yellow');
    expect(budgetTone(81, 100)).toBe('red');
    expect(budgetTone(100, 0)).toBe('green');
  });

  test('categoryBudget reads the sheet Tope and the month spend', () => {
    const rows = [
      row('Super', '2026-12-01T10:00', 100000),
      row('Super', '2026-12-02T10:00', 50000),
      row('Comida', '2026-12-03T10:00', 99999),
    ];
    const calculos = { semaforo: [{ categoria: 'Super', tope: 230000 }] };
    expect(categoryBudget(rows, calculos, '2026-12', 'Super')).toEqual({
      categoria: 'Super',
      tope: 230000,
      gastado: 150000,
      over: false,
      restante: 80000,
      pct: 65.21739130434783,
      tone: 'yellow',
    });
  });
});

describe('paliProductRankings', () => {
  const items = [
    { descripcion: 'HUEVOS', monto: 1000 },
    { descripcion: 'HUEVOS', monto: 1200 },
    { descripcion: 'LECHE', monto: 1500 },
    { descripcion: 'LECHE', monto: 1500 },
    { descripcion: 'CARNE', monto: 8000 },
    { descripcion: 'PAN', monto: 500 },
  ];

  test('ranks by count and by average price', () => {
    const { byCount, byPrice } = paliProductRankings(items, 3);
    expect(byCount.map((p) => [p.descripcion, p.count])).toEqual([
      ['LECHE', 2],
      ['HUEVOS', 2],
      ['CARNE', 1],
    ]);
    expect(byPrice[0]).toMatchObject({ descripcion: 'CARNE', average: 8000, count: 1 });
  });
});

describe('bills', () => {
  const rows = [
    row('Recibos', '2026-06-01T10:00', 26369, { comercio: 'Telecable' }),
    row('Recibos', '2026-07-01T10:00', 26369, { comercio: 'Telecable' }),
    row('Recibos', '2026-03-01T10:00', 12582, { comercio: 'IPTV', descripcion: '3 meses' }),
    row('Recibos', '2026-08-01T10:00', 53084, { comercio: 'AYA', descripcion: 'Se descubre fuga 33m' }),
  ];

  test('detects leak months from description', () => {
    const { excluded, flagged } = findLeakMonths(rows);
    expect(excluded).toContain('2026-08');
    expect(flagged).toHaveLength(1);
  });

  test('spreads quarterly bills and excludes leak months', () => {
    const avg = billsMonthlyAverage(rows, { months: 6, excluded: ['2026-08'] });
    const telecable = avg.find((a) => a.comercio === 'Telecable');
    const iptv = avg.find((a) => a.comercio === 'IPTV');
    expect(telecable.avg).toBe(26369);
    expect(iptv.avg).toBe(4194); // 12,582 / 3
    expect(avg.find((a) => a.comercio === 'AYA')).toBeUndefined();
  });
});

describe('personaBucket (máscara de personas)', () => {
  test('groups sheet personas into a few owners, rest to Otros', () => {
    expect(personaBucket('Andres')).toBe('Andres');
    expect(personaBucket('Salidas')).toBe('Andres');
    expect(personaBucket('Trabajo')).toBe('Andres');
    expect(personaBucket('Mari')).toBe('Mari');
    expect(personaBucket('Medico')).toBe('Mari');
    expect(personaBucket('Casa')).toBe('Casa');
    expect(personaBucket('Delivery')).toBe('Casa');
    expect(personaBucket('Express')).toBe('Casa');
    expect(personaBucket('Marvin')).toBe('Otros');
    expect(personaBucket('')).toBeNull();
  });
});

describe('monthRows', () => {
  test('lists the whole month newest first (Z-A by fecha)', () => {
    const rows = [
      row('Comida', '2026-06-07T21:15', 6500, { descripcion: 'Salidas' }),
      row('Viajes', '2026-06-07T19:58', 2804, { descripcion: 'Casa - Rhomoser' }),
      row('Comida', '2026-06-08T10:00', 3000),
      row('Super', '2026-05-31T10:00', 1000),
    ];
    const month = monthRows(rows, '2026-06');
    expect(month).toHaveLength(3);
    expect(month[0]).toMatchObject({ categoria: 'Comida', fecha: '2026-06-08T10:00' });
    expect(month[1]).toMatchObject({ categoria: 'Comida', descripcion: 'Salidas' });
    expect(month[2]).toMatchObject({ categoria: 'Viajes' });
  });

  test('monthRows can filter one day (also newest first)', () => {
    const rows = [
      row('Comida', '2026-06-07T21:15', 6500),
      row('Recibos', '2026-06-07T09:00', 27677, { comercio: 'Telecable' }),
      row('Comida', '2026-06-08T10:00', 3000),
    ];
    const day = monthRows(rows, '2026-06', 7);
    expect(day).toHaveLength(2);
    expect(day[0]).toMatchObject({ categoria: 'Comida' });
    expect(day[1]).toMatchObject({ categoria: 'Recibos' });
  });

  test('monthRows can filter categories (calendar tag + day combined)', () => {
    const rows = [
      row('Super', '2026-06-07T12:00', 5000),
      row('Recibos', '2026-06-07T14:00', 27677),
      row('Super', '2026-06-08T12:00', 3000),
    ];
    expect(monthRows(rows, '2026-06', null, ['Super'])).toHaveLength(2);
    const day = monthRows(rows, '2026-06', 7, ['Super']);
    expect(day).toHaveLength(1);
    expect(day[0].categoria).toBe('Super');
  });

  test('monthRows can filter persona (and combine with day + category)', () => {
    const rows = [
      row('Super', '2026-06-07T12:00', 5000, { persona: 'Andres' }),
      row('Comida', '2026-06-07T14:00', 3000, { persona: 'Mari' }),
      row('Super', '2026-06-08T12:00', 2000, { persona: 'Mari' }),
    ];
    expect(monthRows(rows, '2026-06', null, null, 'Mari')).toHaveLength(2);
    expect(monthRows(rows, '2026-06', 7, ['Super'], 'Andres')).toHaveLength(1);
    expect(monthRows(rows, '2026-06', 7, ['Super'], 'Mari')).toHaveLength(0);
  });

  test('monthRows persona filter uses the persona mask (mask buckets)', () => {
    const rows = [
      row('Comida', '2026-06-07T12:00', 5000, { persona: 'Salidas' }),
      row('Comida', '2026-06-07T13:00', 4000, { persona: 'Trabajo' }),
      row('Comida', '2026-06-07T14:00', 3000, { persona: 'Marvin' }),
      row('Comida', '2026-06-07T15:00', 2000, { persona: '' }),
    ];
    expect(monthRows(rows, '2026-06', null, null, 'Andres')).toHaveLength(2);
    expect(monthRows(rows, '2026-06', null, null, 'Otros')).toHaveLength(1);
  });

  test('monthRows can filter multiple personas and an amount range', () => {
    const rows = [
      row('Super', '2026-06-07T12:00', 5000, { persona: 'Andres' }),
      row('Comida', '2026-06-07T13:00', 3000, { persona: 'Mari' }),
      row('Comida', '2026-06-07T14:00', 2000, { persona: 'Marvin' }),
    ];
    expect(monthRows(rows, '2026-06', null, null, ['Andres', 'Mari'])).toHaveLength(2);
    expect(monthRows(rows, '2026-06', null, null, ['Andres', 'Mari'], { min: 1, max: 4000 })).toHaveLength(1);
    expect(monthRows(rows, '2026-06', 7, ['Super', 'Comida'], ['Andres', 'Mari'], { min: 1, max: 4000 })).toHaveLength(1);
  });

  test('amount ranges are inclusive at both ends', () => {
    const rows = [9999, 10000, 10001, 24999, 25000, 30000, 30001, 50000]
      .map((monto) => row('Comida', '2026-06-07T12:00', monto));
    const amounts = (range) => monthRows(rows, '2026-06', null, null, null, range)
      .map((r) => r.monto)
      .sort((a, b) => a - b);
    expect(amounts({ min: 1, max: 10000 })).toEqual([9999, 10000]);
    expect(amounts({ min: 10001, max: 30000 })).toEqual([10001, 24999, 25000, 30000]);
    expect(amounts({ min: 30001, max: null })).toEqual([30001, 50000]);
  });
});

describe('billCheck', () => {
  const rows = [
    row('Recibos', '2026-12-03T12:00', 27677, { comercio: 'Telecable' }),
  ];

  test('paid when a Recibos row exists in the month (and returns it)', () => {
    const check = billCheck(rows, '2026-12', { comercio: 'Telecable', dia: 6 }, 17);
    expect(check.estado).toBe('pagado');
    expect(check.pago).toMatchObject({ comercio: 'Telecable', monto: 27677 });
  });

  test('pending while today <= dia+3; overdue after', () => {
    const bill = { comercio: 'AYA', dia: 20 }; // límite = 23
    expect(billCheck(rows, '2026-12', bill, 22).estado).toBe('pendiente');
    expect(billCheck(rows, '2026-12', bill, 23).estado).toBe('pendiente');
    expect(billCheck(rows, '2026-12', bill, 24).estado).toBe('atrasado');
  });

  test('past months show no-pagado when unpaid', () => {
    expect(billCheck(rows, '2026-12', { comercio: 'AYA', dia: 20 }, null).estado).toBe('no-pagado');
  });

  test('matches savings entries by descripcion and persona', () => {
    const rows = [
      row('Recibos', '2026-12-01T12:00', 300000, { comercio: 'Ahorros', descripcion: 'Carro', persona: 'Andres' }),
      row('Recibos', '2026-12-01T12:00', 8333, { comercio: 'Ahorros', descripcion: 'Marchamo', persona: 'Doris' }),
    ];
    const marchamoAndres = { comercio: 'Ahorros', descripcion: 'Marchamo', persona: 'Andres', dia: 1 }; // límite 4
    expect(billCheck(rows, '2026-12', { comercio: 'Ahorros', descripcion: 'Carro', persona: 'Andres', dia: 1 }, 17).estado).toBe('pagado');
    expect(billCheck(rows, '2026-12', marchamoAndres, 4).estado).toBe('pendiente');
    expect(billCheck(rows, '2026-12', marchamoAndres, 17).estado).toBe('atrasado');
  });
});

describe('billAverage and estimatedBillDate', () => {
  const rows = [
    row('Recibos', '2026-09-01T12:00', 27677, { comercio: 'Telecable' }),
    row('Recibos', '2026-10-01T12:00', 27677, { comercio: 'Telecable' }),
    row('Recibos', '2026-11-01T12:00', 29677, { comercio: 'Telecable' }),
    row('Recibos', '2026-12-01T12:00', 30677, { comercio: 'Telecable' }),
    row('Recibos', '2026-11-01T12:00', 10560, { comercio: 'Kolbi' }),
  ];

  test('averages the last 3 payments of the bill', () => {
    expect(billAverage(rows, { comercio: 'Telecable' }, '2026-12')).toBe(29344); // (27677+29677+30677)/3
  });

  test('averages what exists when fewer than 3', () => {
    expect(billAverage(rows, { comercio: 'Kolbi' }, '2026-12')).toBe(10560);
  });

  test('returns null without payments', () => {
    expect(billAverage(rows, { comercio: 'AYA' }, '2026-12')).toBeNull();
  });

  test('averages savings motivos separately by persona', () => {
    const savings = [
      row('Recibos', '2026-11-01T12:00', 300000, { comercio: 'Ahorros', descripcion: 'Carro', persona: 'Andres' }),
      row('Recibos', '2026-12-01T12:00', 300000, { comercio: 'Ahorros', descripcion: 'Carro', persona: 'Andres' }),
      row('Recibos', '2026-12-01T12:00', 8333, { comercio: 'Ahorros', descripcion: 'Marchamo', persona: 'Doris' }),
    ];
    expect(billAverage(savings, { comercio: 'Ahorros', descripcion: 'Carro', persona: 'Andres' }, '2026-12')).toBe(300000);
    expect(billAverage(savings, { comercio: 'Ahorros', descripcion: 'Marchamo', persona: 'Doris' }, '2026-12')).toBe(8333);
  });

  test('estimated date uses the sheet raw format at 10:00 AM', () => {
    expect(estimatedBillDate('2026-12', 20)).toBe('12/20/26 10:00 AM');
  });

  test('billExpected reads the sheet monthly Recibos amount (meta alias)', () => {
    const calculos = {
      sobres: [
        { sobre: 'Recibos', persona: 'Andres', descripcion: 'Kolbi', mensual: 10000 },
        { sobre: 'Recibos', persona: 'Casa', descripcion: 'Telecable', mensual: 30000 },
        { sobre: 'Recibos', persona: 'Marvin', descripcion: 'SINPE', mensual: 20000 },
        { sobre: 'Ahorros', persona: 'Andres', descripcion: 'Marchamo', mensual: 25000 },
      ],
    };
    expect(billExpected(calculos, { comercio: 'Kolbi' })).toBe(10000);
    expect(billExpected(calculos, { comercio: 'Telecable' })).toBe(30000);
    expect(billExpected(calculos, { comercio: 'Marvin', meta: 'SINPE' })).toBe(20000);
    expect(billExpected(calculos, { comercio: 'AYA' })).toBeNull();
    expect(billExpected(null, { comercio: 'Kolbi' })).toBeNull();
  });
});

describe('savings (acumulado del ciclo)', () => {
  test('savingsCycle: December is month 1 of the next year', () => {
    expect(savingsCycle('2026-12')).toEqual({ cycleYear: 2027, index: 1, start: '2026-12' });
    expect(savingsCycle('2027-06')).toEqual({ cycleYear: 2027, index: 7, start: '2026-12' });
    expect(savingsCycle('2027-01')).toEqual({ cycleYear: 2027, index: 2, start: '2026-12' });
  });

  test('savingsAccumulated sums only within the cycle', () => {
    const carro = { comercio: 'Ahorros', descripcion: 'Carro', persona: 'Andres' };
    const rows = [
      row('Recibos', '2025-11-01T12:00', 99999, { comercio: 'Ahorros', descripcion: 'Carro', persona: 'Andres' }), // ciclo anterior → no cuenta
      row('Recibos', '2026-12-01T12:00', 300000, { comercio: 'Ahorros', descripcion: 'Carro', persona: 'Andres' }),
      row('Recibos', '2027-01-15T12:00', 300000, { comercio: 'Ahorros', descripcion: 'Carro', persona: 'Andres' }),
      row('Recibos', '2027-01-15T12:00', 8333, { comercio: 'Ahorros', descripcion: 'Marchamo', persona: 'Doris' }),
    ];
    expect(savingsAccumulated(rows, carro, '2026-12')).toBe(300000);
    expect(savingsAccumulated(rows, carro, '2027-01')).toBe(600000);
    expect(savingsAccumulated(rows, { comercio: 'Ahorros', descripcion: 'Marchamo', persona: 'Doris' }, '2027-01')).toBe(8333);
  });

  test('treats BCR, Sobres and Ahorro rows as Ahorros', () => {
    const carro = { comercio: 'Ahorros', descripcion: 'Carro', persona: 'Andres', dia: 1 };
    const rows = [
      row('Ahorros', '2026-12-01T12:00', 300000, { comercio: 'BCR', descripcion: 'Carro', persona: 'Andres' }),
      row('Recibos', '2026-12-01T12:00', 200000, { comercio: 'Sobres', descripcion: 'Carro', persona: 'Andres' }),
      row('Recibos', '2026-12-01T12:00', 100000, { comercio: 'Ahorro', descripcion: 'Carro', persona: 'Andres' }),
    ];
    expect(billCheck(rows, '2026-12', carro, 1).estado).toBe('pagado');
    expect(savingsAccumulated(rows, carro, '2026-12')).toBe(600000);
  });

  test('savingsTarget is 12 x the sheet monthly amount, by motivo and persona', () => {
    const calculos = {
      sobres: [
        { sobre: 'Ahorros', persona: 'Andres', descripcion: 'Marchamo', mensual: 25000, anual: 300000 },
        { sobre: 'Ahorros', persona: 'Doris', descripcion: 'Marchamo', mensual: 8000, anual: 100000 },
        { sobre: 'Ahorros', persona: 'Andres', descripcion: 'Auto', mensual: 300000, anual: 3600000 },
      ],
    };
    expect(savingsTarget(calculos, { meta: 'Marchamo', persona: 'Andres' })).toBe(300000);
    expect(savingsTarget(calculos, { meta: 'Marchamo', persona: 'Doris' })).toBe(96000);
    expect(savingsTarget(calculos, { meta: 'Auto', persona: 'Andres' })).toBe(3600000);
    expect(savingsTarget(calculos, { meta: 'Carro', persona: 'Andres' })).toBeNull();
    expect(savingsTarget(null, { meta: 'Marchamo', persona: 'Andres' })).toBeNull();
  });
});

describe('aggregations', () => {
  const rows = [
    row('Super', '2026-06-01T12:00', 10000),
    row('Super', '2026-06-05T12:00', 5000),
    row('Viajes', '2026-07-01T12:00', 3000),
  ];

  test('monthSpend', () => {
    expect(monthSpend(rows, '2026-06', ['Super'])).toBe(15000);
  });

  test('spendSince', () => {
    expect(spendSince(rows, '2026-06-02')).toBe(8000);
  });

  test('groupByMonth', () => {
    expect(groupByMonth(rows, 'Super')).toEqual([{ month: '2026-06', total: 15000 }]);
  });

  test('monthTotalsByCategory', () => {
    const totals = monthTotalsByCategory(rows);
    expect(totals[0][1]).toMatchObject({ Super: 15000 });
    expect(totals[1][1]).toMatchObject({ Viajes: 3000 });
  });

  test('averageLastMonths', () => {
    expect(averageLastMonths([{ total: 10 }, { total: 20 }, { total: 30 }], 2)).toBe(25);
  });
});

test('envelopeScheme applies overrides', () => {
  const s = envelopeScheme({ recibos: 80000, super: 250000 });
  expect(s.recibos.amount).toBe(80000);
  expect(s.super.amount).toBe(250000);
  expect(s.extras.amount).toBe(70000);
  expect(s.comida.amount).toBe(56000);
  expect(s.viajes.amount).toBe(101000);
  expect(s.bloqueado.amount).toBeNull();
});

describe('formatting helpers', () => {
  test('labels', () => {
    expect(fmtMonthLabel('2026-06')).toBe('Jun 2026');
    expect(fmtDayLabel('2026-12-17')).toBe('Jue, 17 Dic');
    expect(fmtTimeLabel('2026-06-01T14:35')).toBe('2:35 p. m.');
    expect(fmtDateTimeLabel('2026-12-12T14:35')).toBe('12 Dic · 2:35 p. m.');
  });
});

describe('month navigation', () => {
  test('prev/next across year boundaries', () => {
    expect(prevMonth('2026-01')).toBe('2025-12');
    expect(nextMonth('2026-12')).toBe('2027-01');
    expect(prevMonth('2026-06')).toBe('2026-05');
  });

  test('monthsInData', () => {
    const rows = [row('Super', '2026-06-01T12:00', 100), row('Super', '2026-12-01T12:00', 200)];
    expect(monthsInData(rows)).toEqual({ first: '2026-06', last: '2026-12' });
  });
});

describe('comparisons and breakdowns', () => {
  const rows = [
    row('Super', '2026-06-01T12:00', 10000, { comercio: 'Pali' }),
    row('Super', '2026-06-05T12:00', 5000, { comercio: 'Pali' }),
    row('Viajes', '2026-06-02T12:00', 3000, { comercio: 'Uber' }),
    row('Viajes', '2026-07-01T12:00', 4000, { comercio: 'Uber' }),
  ];

  test('monthDelta', () => {
    expect(monthDelta(120, 100)).toBe(20);
    expect(monthDelta(75, 100)).toBe(-25);
    expect(monthDelta(50, 0)).toBeNull();
  });

  test('monthCategoryBreakdown with shares', () => {
    const b = monthCategoryBreakdown(rows, '2026-06');
    expect(b[0]).toMatchObject({ categoria: 'Super', total: 15000 });
    expect(b[0].share).toBeCloseTo(15 / 18);
  });

  test('topMerchants by total and frequentMerchants by count', () => {
    expect(topMerchants(rows, '2026-06', 5)[0]).toMatchObject({ comercio: 'Pali', total: 15000, count: 2 });
    expect(frequentMerchants(rows, '2026-06', 5)[0]).toMatchObject({ comercio: 'Pali', count: 2 });
  });

  test('deriveSemaphore applies the sheet Tope budgets to raw spend', () => {
    const s = deriveSemaphore(rows, '2026-06', { Super: 230000, Extras: 100000 });
    expect(s[0]).toMatchObject({ categoria: 'Super', tope: 230000, suma: 15000, restante: 215000 });
    expect(s[1]).toMatchObject({ categoria: 'Extras', suma: 0 });
  });

  test('monthDistribution counts both services and savings as Sobres', () => {
    const rows = [
      row('Recibos', '2026-12-01T12:00', 300000, { comercio: 'BCR', descripcion: 'Carro' }),
      row('Ahorros', '2026-12-01T12:00', 90000, { comercio: 'Sobres', descripcion: 'ASEIBM' }),
      row('Sobres', '2026-12-01T12:00', 25000, { comercio: 'Ahorros', descripcion: 'Marchamo' }),
      row('Sobres', '2026-12-05T12:00', 10560, { comercio: 'Kolbi' }),
      row('Super', '2026-12-02T12:00', 15000),
      row('Comida', '2026-12-03T12:00', 5000),
    ];
    expect(monthDistribution(rows, '2026-12')).toEqual({
      consumo: 20000,
      sobres: 425560,
      total: 445560,
    });
    expect(monthDistributionBreakdown(rows, '2026-12')).toEqual({
      Super: 15000,
      Comida: 5000,
      Viajes: 0,
      Extras: 0,
      sobres: 425560,
      total: 445560,
    });
  });

  test('budgetDistribution splits Topes into consumo/sobres/restante', () => {
    const calculos = {
      semaforo: [
        { categoria: 'Sobres', tope: 565000 },
        { categoria: 'Extras', tope: 100000 },
        { categoria: 'Comida', tope: 100000 },
        { categoria: 'Super', tope: 230000 },
        { categoria: 'Viajes', tope: 110000 },
        { categoria: 'Queda', tope: 145000 },
      ],
    };
    expect(budgetDistribution(calculos)).toEqual({
      consumo: 540000,
      sobres: 565000,
      restante: 145000,
      total: 1250000,
      topes: {
        Sobres: 565000,
        Extras: 100000,
        Comida: 100000,
        Super: 230000,
        Viajes: 110000,
        Queda: 145000,
      },
    });
  });

  test('budgetDistribution sums legacy Recibos + Ahorros Topes when Sobres is absent', () => {
    const calculos = {
      semaforo: [
        { categoria: 'Ahorros', tope: 440000 },
        { categoria: 'Recibos', tope: 125000 },
        { categoria: 'Queda', tope: 145000 },
      ],
    };
    const out = budgetDistribution(calculos);
    expect(out.sobres).toBe(565000);
    expect(out.restante).toBe(145000);
  });

  test('balanceCategories returns spend and Tope per category in display order', () => {
    const calculos = {
      semaforo: [
        { categoria: 'Sobres', tope: 565000 },
        { categoria: 'Extras', tope: 100000 },
        { categoria: 'Comida', tope: 100000 },
        { categoria: 'Super', tope: 230000 },
        { categoria: 'Viajes', tope: 110000 },
        { categoria: 'Queda', tope: 145000 },
      ],
    };
    const rows = [
      row('Super', '2026-12-02T12:00', 15000),
      row('Comida', '2026-12-03T12:00', 5000),
      row('Sobres', '2026-12-01T12:00', 10560, { comercio: 'Kolbi' }),
      row('Sobres', '2026-12-01T12:00', 440000, { comercio: 'BCR', descripcion: 'Carro' }),
    ];
    expect(balanceCategories(calculos, rows, '2026-12')).toEqual([
      { categoria: 'Super', gastado: 15000, presupuesto: 230000 },
      { categoria: 'Comida', gastado: 5000, presupuesto: 100000 },
      { categoria: 'Viajes', gastado: 0, presupuesto: 110000 },
      { categoria: 'Extras', gastado: 0, presupuesto: 100000 },
      { categoria: 'Sobres', gastado: 450560, presupuesto: 565000 },
    ]);
  });

  test('balanceCategories ignores other months and missing Topes', () => {
    const rows = [
      row('Super', '2026-11-02T12:00', 9000),
      row('Super', '2026-12-02T12:00', 3000),
    ];
    const out = balanceCategories({ semaforo: [] }, rows, '2026-12');
    expect(out[0]).toEqual({ categoria: 'Super', gastado: 3000, presupuesto: 0 });
    expect(out).toHaveLength(5);
  });
});

describe('budgetCardItems', () => {
  const calculos = {
    semaforo: [
      { categoria: 'Sobres', tope: 565000 },
      { categoria: 'Extras', tope: 100000 },
      { categoria: 'Comida', tope: 100000 },
      { categoria: 'Super', tope: 230000 },
      { categoria: 'Viajes', tope: 110000 },
      { categoria: 'Queda', tope: 145000 },
    ],
  };
  const breakdown = {
    Super: 119000,
    Comida: 82000,
    Viajes: 50000,
    Extras: 120000,
    sobres: 500000,
    total: 871000,
  };

  test('centers each column on disponible (tope − gastado), signed', () => {
    const items = budgetCardItems(breakdown, budgetDistribution(calculos));
    expect(items.map((item) => item.label)).toEqual([
      'Comida', 'Extras', 'Sobres', 'Super', 'Viajes', 'Restante',
    ]);
    const byLabel = Object.fromEntries(items.map((item) => [item.label, item]));
    expect(byLabel.Sobres.disponible).toBe(65000);
    expect(byLabel.Sobres.tone).toBe('red');
    expect(byLabel.Sobres.fill).toBeCloseTo((500000 / 565000) * 100, 6);
    expect(byLabel.Comida.disponible).toBe(18000);
    expect(byLabel.Comida.tone).toBe('red');
    expect(byLabel.Comida.fill).toBe(82);
    expect(byLabel.Extras.disponible).toBe(-20000);
    expect(byLabel.Extras.tone).toBe('red');
    expect(byLabel.Extras.fill).toBe(100);
  });

  test('Restante is the column-wise sum of every category row', () => {
    const items = budgetCardItems(breakdown, budgetDistribution(calculos));
    const rest = items.find((item) => item.rest);
    const rows = items.filter((item) => !item.rest);
    const sumSpent = rows.reduce((sum, item) => sum + item.spent, 0);
    const sumTope = rows.reduce((sum, item) => sum + item.tope, 0);
    expect(rest.spent).toBe(sumSpent);
    expect(rest.tope).toBe(sumTope);
    expect(rest.spent).toBe(871000);
    expect(rest.tope).toBe(1105000);
    expect(rest.disponible).toBe(1105000 - 871000);
    expect(rest.fill).toBeCloseTo((871000 / 1105000) * 100, 6);
    expect(rest.tone).toBe('yellow');
  });

  test('nearest-thousand display values add up per column and in Restante', () => {
    const realBreakdown = {
      Super: 160102,
      Comida: 81344,
      Viajes: 66663,
      Extras: 37440,
      sobres: 572918,
      total: 918467,
    };
    const items = budgetCardItems(realBreakdown, budgetDistribution(calculos));
    const byLabel = Object.fromEntries(items.map((item) => [item.label, item]));
    expect(byLabel.Sobres.disponibleK).toBe(-8);
    expect([byLabel.Comida.spentK, byLabel.Comida.topeK, byLabel.Comida.disponibleK])
      .toEqual([81, 100, 19]);
    expect([byLabel.Sobres.spentK, byLabel.Sobres.topeK, byLabel.Sobres.disponibleK])
      .toEqual([573, 565, -8]);
    expect([byLabel.Super.spentK, byLabel.Super.disponibleK]).toEqual([160, 70]);
    expect([byLabel.Viajes.spentK, byLabel.Viajes.disponibleK]).toEqual([67, 43]);
    expect([byLabel.Extras.spentK, byLabel.Extras.disponibleK]).toEqual([37, 63]);
    const rest = byLabel.Restante;
    const rows = items.filter((item) => !item.rest);
    const sumSpentK = rows.reduce((sum, item) => sum + item.spentK, 0);
    const sumTopeK = rows.reduce((sum, item) => sum + item.topeK, 0);
    const sumDisponibleK = rows.reduce((sum, item) => sum + item.disponibleK, 0);
    expect(rest.spentK).toBe(sumSpentK);
    expect(rest.topeK).toBe(sumTopeK);
    expect(rest.disponibleK).toBe(sumDisponibleK);
    expect([rest.spentK, rest.topeK, rest.disponibleK]).toEqual([918, 1105, 187]);
  });

  test('no tope yields null disponible and no tone/fill', () => {
    const items = budgetCardItems(breakdown, budgetDistribution({ semaforo: [] }));
    const comida = items.find((item) => item.label === 'Comida');
    expect(comida.disponible).toBeNull();
    expect(comida.disponibleK).toBeNull();
    expect(comida.tone).toBeNull();
    expect(comida.fill).toBe(0);
  });
});

describe('groupSuperPurchases / transactionsMonthRows', () => {
  test('collapses item-level Super rows into one row per purchase', () => {
    const rows = [
      row('Super', '2026-12-23T18:56', 1000, { comercio: 'Pali', persona: 'Casa', descripcion: 'SALCHICHAS' }),
      row('Super', '2026-12-23T18:56', 1820, { comercio: 'Pali', persona: 'Casa', descripcion: 'MASA' }),
      row('Super', '2026-12-24T19:06', 2240, { comercio: 'Pali', persona: 'Casa', descripcion: 'SMIRNOFF' }),
      row('Super', '2026-12-23T18:56', 5000, { comercio: 'Walmart', persona: 'Casa', descripcion: 'LECHE' }),
      row('Comida', '2026-12-23T18:56', 3000, { comercio: 'KFC', descripcion: 'Almuerzo' }),
    ];
    const out = groupSuperPurchases(rows);
    expect(out).toHaveLength(4);
    const pali = out.find((r) => r.fecha === '2026-12-23T18:56' && r.comercio === 'Pali');
    expect(pali).toMatchObject({ monto: 2820, itemCount: 2, descripcion: '' });
    expect(pali.productos).toContain('SALCHICHAS');
    expect(pali.productos).toContain('MASA');
    expect(out.find((r) => r.comercio === 'Walmart')).toMatchObject({ monto: 5000, itemCount: 1 });
    expect(out.find((r) => r.categoria === 'Comida')).toEqual(rows[4]);
  });

  test('transactionsMonthRows filters by month and sorts newest first', () => {
    const rows = [
      row('Super', '2026-12-23T18:56', 1000, { comercio: 'Pali', persona: 'Casa', descripcion: 'A' }),
      row('Super', '2026-12-23T18:56', 2000, { comercio: 'Pali', persona: 'Casa', descripcion: 'B' }),
      row('Comida', '2026-12-24T12:00', 5000, { comercio: 'KFC' }),
      row('Super', '2026-11-30T18:56', 9999, { comercio: 'Pali', persona: 'Casa', descripcion: 'Viejo' }),
    ];
    const out = transactionsMonthRows(rows, '2026-12');
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ categoria: 'Comida', comercio: 'KFC' });
    expect(out[1]).toMatchObject({ categoria: 'Super', monto: 3000, itemCount: 2 });
  });
});

describe('fmtSignedThousands', () => {
  test('formats signed thousands', () => {
    expect(fmtSignedThousands(19)).toBe('+19');
    expect(fmtSignedThousands(0)).toBe('0');
    expect(fmtSignedThousands(-8)).toBe('-8');
    expect(fmtSignedThousands(null)).toBe('—');
  });
});

describe('calendario de gasto', () => {
  test('monthDayTotals sums per day and covers the real month length', () => {
    const rows = [
      row('Super', '2026-12-02T12:00', 10000),
      row('Viajes', '2026-12-02T14:00', 5000),
      row('Super', '2026-12-10T12:00', 7000),
    ];
    const totals = monthDayTotals(rows, '2026-12');
    expect(totals).toHaveLength(31);
    expect(totals.find((t) => t.day === 2).total).toBe(15000);
    expect(totals.find((t) => t.day === 10).total).toBe(7000);
    expect(totals.find((t) => t.day === 1).total).toBe(0);
  });

  test('monthDayTotals can filter to consumable categories', () => {
    const rows = [
      row('Super', '2026-12-02T12:00', 10000),
      row('Recibos', '2026-12-02T14:00', 50000), // pago fijo, no pinta el día
    ];
    const totals = monthDayTotals(rows, '2026-12', ['Super', 'Comida', 'Viajes', 'Extras']);
    expect(totals.find((t) => t.day === 2).total).toBe(10000);
  });

  test('monthDayTotals can filter persona', () => {
    const rows = [
      row('Super', '2026-12-02T12:00', 10000, { persona: 'Andres' }),
      row('Comida', '2026-12-02T14:00', 5000, { persona: 'Mari' }),
    ];
    const totals = monthDayTotals(rows, '2026-12', null, 'Mari');
    expect(totals.find((t) => t.day === 2).total).toBe(5000);
  });

  test('monthDayTotals can combine multiple personas with an amount range', () => {
    const rows = [
      row('Super', '2026-12-02T12:00', 10000, { persona: 'Andres' }),
      row('Comida', '2026-12-02T14:00', 5000, { persona: 'Mari' }),
      row('Comida', '2026-12-03T14:00', 20000, { persona: 'Mari' }),
    ];
    const totals = monthDayTotals(rows, '2026-12', null, ['Andres', 'Mari'], { min: 5001, max: 20000 });
    expect(totals.find((t) => t.day === 2).total).toBe(10000);
    expect(totals.find((t) => t.day === 3).total).toBe(20000);
  });

  test('calendarGrid anchors day 1 at its weekday and pads to 7 columns', () => {
    // 1 dic 2026 es martes → 1 celda vacía de guía (lunes)
    const totals = monthDayTotals([], '2026-12');
    const grid = calendarGrid('2026-12', totals);
    expect(grid[0].day).toBeNull();
    expect(grid[1].day).toBe(1);
    expect(grid.length % 7).toBe(0);
    expect(grid.filter((c) => c.day !== null)).toHaveLength(31);
  });

  test('levels use absolute daily totals, not relative to the max day', () => {
    const rows = [
      row('Super', '2026-12-06T12:00', 1510), // verde
      row('Super', '2026-12-09T12:00', 56000), // rojo
      row('Super', '2026-12-11T12:00', 11000), // amarillo
      row('Super', '2026-12-14T12:00', 14000), // amarillo
      row('Super', '2026-12-15T12:00', 7000), // verde
    ];
    const grid = calendarGrid('2026-12', monthDayTotals(rows, '2026-12'));
    expect(grid.find((c) => c.day === 6).level).toBe(1);
    expect(grid.find((c) => c.day === 9).level).toBe(3);
    expect(grid.find((c) => c.day === 11).level).toBe(2);
    expect(grid.find((c) => c.day === 14).level).toBe(2);
    expect(grid.find((c) => c.day === 15).level).toBe(1);
    expect(grid.find((c) => c.day === 10).level).toBe(0); // sin gasto → apagada
  });

  test('level boundaries switch at 10,000 / 30,000', () => {
    const totals = [
      { day: 1, total: 9999 },
      { day: 2, total: 10000 },
      { day: 3, total: 10001 },
      { day: 4, total: 30000 },
      { day: 5, total: 30001 },
    ];
    const grid = calendarGrid('2026-12', totals);
    const level = (day) => grid.find((c) => c.day === day).level;
    expect([1, 2, 3, 4, 5].map(level)).toEqual([1, 1, 2, 2, 3]);
  });

  test('groupByQuincena splits days 1–15 and 16–end, skipping invalid dates', () => {
    const items = [
      { fecha: '2026-12-01T10:00' },
      { fecha: '2026-12-15T10:00' },
      { fecha: '2026-12-16T10:00' },
      { fecha: '2026-12-31T10:00' },
      { fecha: null },
    ];
    const groups = groupByQuincena(items);
    expect(groups[0].rows).toHaveLength(2);
    expect(groups[1].rows).toHaveLength(2);
    expect(groups[1].rows[0].fecha).toBe('2026-12-16T10:00');
  });
});
