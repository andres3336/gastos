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
  classifyPali,
  findLeakMonths,
  billsMonthlyAverage,
  monthRows,
  personaBucket,
  billCheck,
  billAverage,
  estimatedBillDate,
  savingsCycle,
  savingsAccumulated,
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
  monthSlices,
  sliceOf,
  monthSpendBySlice,
  monthDelta,
  monthCategoryBreakdown,
  topMerchants,
  frequentMerchants,
  deriveSemaphore,
  monthDayTotals,
  calendarGrid,
} from '../lib/calc.js';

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

describe('classifyPali', () => {
  test('treat keywords override group base', () => {
    expect(classifyPali({ grupo: 'Harinas', descripcion: 'GALLETAS OREO' })).toBe('treat');
  });
  test('postres are treats', () => {
    expect(classifyPali({ grupo: 'Postres', descripcion: 'HELADOS' })).toBe('treat');
  });
  test('hogar is household', () => {
    expect(classifyPali({ grupo: 'Hogar', descripcion: 'PAPEL HIGIENICO' })).toBe('household');
  });
  test('unknown "Casa" group falls back to keywords', () => {
    expect(classifyPali({ grupo: 'Casa', descripcion: 'PAPEL HIGIENICO' })).toBe('household');
    expect(classifyPali({ grupo: 'Casa', descripcion: 'HELADOS' })).toBe('treat');
    expect(classifyPali({ grupo: 'Casa', descripcion: 'SALCHICHON' })).toBe('grocery');
  });
  test('non-grocery items are flagged', () => {
    expect(classifyPali({ grupo: 'X', descripcion: 'TECLADO MECANICO' })).toBe('other');
  });
  test('meat is grocery', () => {
    expect(classifyPali({ grupo: 'Carnes', descripcion: 'PECHUGA' })).toBe('grocery');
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
  const s = envelopeScheme({ recibos: 80000, weekly: 50000 });
  expect(s.recibos.amount).toBe(80000);
  expect(s.super.amount).toBe(240000);
  expect(s.super.weeklyRule).toBe(50000);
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

describe('month slices (fixed day-of-month weeks)', () => {
  test('31-day month: 1-7, 8-14, 15-21, 22-31', () => {
    const slices = monthSlices('2026-12');
    expect(slices.map((s) => [s.start, s.end])).toEqual([[1, 7], [8, 14], [15, 21], [22, 31]]);
    expect(slices[0].label).toBe('Semana 1');
  });

  test('February: last slice ends at 28', () => {
    expect(monthSlices('2026-02')[3].end).toBe(28);
  });

  test('sliceOf lands each day in its slice', () => {
    expect(sliceOf('2026-12-07T12:00').key).toBe('2026-12-s1');
    expect(sliceOf('2026-12-08T12:00').key).toBe('2026-12-s2');
    expect(sliceOf('2026-12-21T12:00').key).toBe('2026-12-s3');
    expect(sliceOf('2026-12-31T12:00').key).toBe('2026-12-s4');
  });

  test('a Saturday 31st and Sunday 1st land in different month slices', () => {
    expect(sliceOf('2026-01-31T23:59').key).toBe('2026-01-s4');
    expect(sliceOf('2026-02-01T00:01').key).toBe('2026-02-s1');
  });

  test('monthSpendBySlice sums per slice', () => {
    const rows = [
      row('Super', '2026-12-02T12:00', 10000),
      row('Super', '2026-12-10T12:00', 5000),
      row('Super', '2026-12-30T12:00', 7000),
    ];
    const totals = monthSpendBySlice(rows, '2026-12', ['Super']);
    expect(totals.map((t) => t.total)).toEqual([10000, 5000, 0, 7000]);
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

  test('calendarGrid anchors day 1 at its weekday and pads to 7 columns', () => {
    // 1 dic 2026 es martes → 1 celda vacía de guía (lunes)
    const totals = monthDayTotals([], '2026-12');
    const grid = calendarGrid('2026-12', totals);
    expect(grid[0].day).toBeNull();
    expect(grid[1].day).toBe(1);
    expect(grid.length % 7).toBe(0);
    expect(grid.filter((c) => c.day !== null)).toHaveLength(31);
  });

  test('levels are three fixed tones relative to the max day', () => {
    const rows = [
      row('Super', '2026-12-06T12:00', 1510), // verde (tranquilo)
      row('Super', '2026-12-09T12:00', 56000), // máximo del mes → rojo
      row('Super', '2026-12-11T12:00', 11000), // amarillo (medio)
      row('Super', '2026-12-14T12:00', 14000), // amarillo (medio)
    ];
    const grid = calendarGrid('2026-12', monthDayTotals(rows, '2026-12'));
    // max = 56,000; verde < 8,400 · amarillo 8,400–28,000 · rojo ≥ 28,000
    expect(grid.find((c) => c.day === 6).level).toBe(1);
    expect(grid.find((c) => c.day === 9).level).toBe(3);
    expect(grid.find((c) => c.day === 11).level).toBe(2);
    expect(grid.find((c) => c.day === 14).level).toBe(2);
    expect(grid.find((c) => c.day === 10).level).toBe(0); // sin gasto → apagada
  });
});
