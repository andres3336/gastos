/**
 * Mes: summary-first view (formerly the experimental Mes 2 tab). It replaced
 * the original Mes tab and keeps its label and wallet icon.
 *
 * - Hero: consumable budget status + what needs attention.
 * - Categories: "Gastos por categoría" table — the current month plus the
 *   three previous months (no month navigation), colored vs each Tope.
 * - Payments: Recibos + Ahorros status cards.
 */

import { fmtK, fmtCRC, esc } from '../format.js';
import { emptyState, budgetHero, cardHead } from '../ui.js';
import { mountCalendar } from './calendar.js';
import {
  currentMonthKey,
  monthSpend,
  monthTotalsByCategory,
  prevMonth,
  categoryBudget,
  billCheck,
  billAverage,
  billExpected,
  savingsTarget,
  savingsCycle,
  budgetDistribution,
  monthDistributionBreakdown,
  budgetTone,
  fmtMonthLabel,
  fmtLongMonthLabel,
} from '../../lib/calc.js';
import {
  CATEGORIES,
  CONSUMABLE_CATEGORIES,
  FIXED_BILLS,
  FIXED_SAVINGS,
  PERSONA_LABELS,
} from '../../lib/config.js';

const SAVINGS_GROUPS = [
  { label: 'Carro', descripcion: 'Carro', persona: 'Andres' },
  { label: 'ASEIBM', descripcion: 'ASEIBM', persona: 'Andres' },
  { label: 'Marchamo', descripcion: 'Marchamo', persona: 'Andres' },
  { label: 'Marchamo', descripcion: 'Marchamo', persona: 'Doris' },
  { label: 'Aguinaldo', descripcion: 'Aguinaldo', persona: 'Mari' },
  { label: 'Aguinaldo', descripcion: 'Aguinaldo', persona: 'Marvin' },
];

const MONTHS_SHOWN = 4;
// Umbrales del color del valor en la tabla (sin negrita): ≤85% normal,
// 85–100% amarillo, >100% rojo.
const TONE_YELLOW_MAX = 85;
const TONE_RED_MIN = 100;
const CATEGORY_FLOW_ORDER = ['Ahorros', 'Recibos', 'Super', 'Viajes', 'Comida', 'Extras'];

export function render(root, state) {
  const data = state.data;
  if (!data) {
    root.innerHTML = emptyState();
    return;
  }

  const raw = data.raw;
  // Mes siempre muestra el mes actual; no toca el mes compartido de las otras
  // pestañas.
  const month = currentMonthKey();
  const isCurrent = true;
  const todayDay = isCurrent ? new Date().getDate() : null;
  const monthLabel = fmtLongMonthLabel(month);

  const budgetRows = CONSUMABLE_CATEGORIES.map(
    (categoria) => categoryBudget(raw, data.calculos, month, categoria)
  );

  const totalTope = budgetRows.reduce((s, r) => s + r.tope, 0);
  const spent = budgetRows.reduce((s, r) => s + r.gastado, 0);
  const spentPrev = monthSpend(raw, prevMonth(month), CONSUMABLE_CATEGORIES);

  const bills = FIXED_BILLS.map((bill) => {
    const check = billCheck(raw, month, bill, todayDay);
    const expected = billAverage(raw, bill, prevMonth(month)) ?? billExpected(data.calculos, bill);
    const paid = check.estado === 'pagado';
    const late = check.estado === 'atrasado';
    const known = latestBillPersona(raw, bill);
    const personaRaw = paid ? (check.pago.persona || known) : known;
    return {
      bill,
      expected,
      amount: paid ? check.pago.monto : expected,
      persona: personaRaw ? (PERSONA_LABELS[personaRaw] || personaRaw) : null,
      paid,
      late,
    };
  });

  const savings = FIXED_SAVINGS.map((bill) => {
    const check = billCheck(raw, month, bill, todayDay);
    const target = savingsTarget(data.calculos, bill);
    return {
      bill,
      paid: check.estado === 'pagado',
      late: check.estado === 'atrasado',
      monthly: target ? target / 12 : null,
    };
  });

  const savingsGroups = SAVINGS_GROUPS.map((group) => {
    const items = savings.filter((s) => (
      s.bill.descripcion === group.descripcion
      && (!group.persona || s.bill.persona === group.persona)
    ));
    const monthly = items.reduce((sum, s) => sum + (s.monthly || 0), 0);
    const anyLate = items.some((s) => s.late);
    const allPaid = items.length > 0 && items.every((s) => s.paid);
    return {
      label: group.label,
      person: group.persona ? (PERSONA_LABELS[group.persona] || group.persona) : null,
      amount: monthly || null,
      status: anyLate ? 'late' : allPaid ? 'paid' : 'pending',
    };
  });

  const attention = [];
  for (const r of budgetRows) {
    if (r.over) attention.push({ tone: 'red', text: `${r.categoria} +${fmtK(r.gastado - r.tope)}` });
  }
  const lateBillItems = bills.filter((b) => b.late);
  if (lateBillItems.length === 1) {
    attention.push({ tone: 'yellow', text: `${lateBillItems[0].bill.comercio} atrasado` });
  } else if (lateBillItems.length > 1) {
    attention.push({ tone: 'yellow', text: `${lateBillItems.length} recibos atrasados` });
  }
  const lateSavingsItems = savings.filter((s) => s.late);
  if (lateSavingsItems.length === 1) {
    attention.push({ tone: 'yellow', text: `${lateSavingsItems[0].bill.descripcion} atrasado` });
  } else if (lateSavingsItems.length > 1) {
    attention.push({ tone: 'yellow', text: `${lateSavingsItems.length} ahorros atrasados` });
  }
  const visibleAttention = attention.slice(0, 4);
  const moreAttention = attention.length - visibleAttention.length;
  const attentionHtml = (visibleAttention.length || moreAttention > 0)
    ? `<div class="budget-attention">${visibleAttention.map((a) => `<span class="budget-chip is-${a.tone}">${esc(a.text)}</span>`).join('')}${moreAttention > 0 ? `<span class="budget-chip is-muted">+${moreAttention} más</span>` : ''}</div>`
    : '';

  // Tabla "Gastos por categoría": mes actual + los 3 anteriores, siempre
  // anclada al mes actual (sin navegación de mes).
  const months = lastMonthsDesc(month, MONTHS_SHOWN);
  const totalBudget = budgetDistribution(data.calculos).total || 1250000;
  const topes = new Map(
    (data.calculos?.semaforo || []).map((r) => [r.categoria, r.tope || 0]),
  );
  const categoryTableRows = buildCategoryTableRows(raw, months, totalBudget);
  const ahorrosTope = topes.get('Ahorros') || 0;
  const savingsMonthlyK = Math.round(
    (ahorrosTope || savingsGroups.reduce((sum, g) => sum + (g.amount || 0), 0)) / 1000,
  );
  const savingsAccumK = savingsMonthlyK * savingsCycle(month).index;

  const billCells = bills.map((b) => {
    const status = b.paid
      ? (b.expected !== null && b.amount !== null && b.amount > b.expected ? 'over' : 'paid')
      : (b.late ? 'late' : 'pending');
    const statusLabel = { over: 'sobre la referencia', paid: 'pagado', late: 'atrasado', pending: 'pendiente' }[status];
    const amountLabel = b.amount === null || b.amount === undefined ? 'sin monto' : `${fmtCRC(b.amount)} colones`;
    return {
      label: b.bill.comercio,
      person: b.persona,
      amount: b.amount,
      status,
      aria: `${statusLabel}, ${amountLabel}`,
    };
  }).sort(sortCells);

  const savingsCells = savingsGroups.map((g) => {
    const statusLabel = { paid: 'pagado', late: 'atrasado', pending: 'pendiente' }[g.status];
    const amountLabel = g.amount === null || g.amount === undefined ? 'sin monto' : `${fmtCRC(g.amount)} colones`;
    return {
      label: g.label,
      person: g.person,
      amount: g.amount,
      status: g.status,
      aria: `${statusLabel}, ${amountLabel}`,
    };
  }).sort(sortCells);

  const paidBills = bills.filter((b) => b.paid).length;
  const billsHint = `${paidBills}/${bills.length} pagados`;

  const savingsHint = `${savingsMonthlyK}/mes · ${savingsAccumK} acumulado`;

  const html = [];

  html.push(budgetHero({
    title: 'Consumo',
    hint: 'Restante',
    periodLabel: monthLabel,
    spent,
    budget: totalTope,
    previousSpent: spentPrev,
    attentionHtml,
  }));

  const breakdown = monthDistributionBreakdown(raw, month);
  const budget = budgetDistribution(data.calculos);
  html.push(categoriesDistributionCardHtml(breakdown, budget));

  html.push(categoryTableHtml('Gastos por categoría', categoryTableRows, months, topes));

  html.push(statCardHtml('Recibos', billCells, billsHint));
  html.push(statCardHtml('Ahorros', savingsCells, savingsHint));

  root.innerHTML = html.join('');
  mountCalendar(root, raw, month);
}

/**
 * Categorías: 7 columnas con el valor del mes, barra semáforo vs su tope y
 * nombre. Sin porcentaje debajo. Movida desde la antigua card Porcentajes
 * de Calendario.
 */
function categoriesDistributionCardHtml(breakdown, budget) {
  const totalBudget = budget.total || 0;
  const restante = Math.max(0, totalBudget - breakdown.total);
  const items = [
    ...CONSUMABLE_CATEGORIES.map((categoria) => ({
      label: categoria,
      value: breakdown[categoria] || 0,
      tope: budget.topes?.[categoria] || 0,
      tone: budget.topes?.[categoria] > 0
        ? budgetTone(breakdown[categoria] || 0, budget.topes[categoria])
        : null,
    })),
    {
      label: 'Recibos',
      value: breakdown.recibos || 0,
      tope: budget.topes?.Recibos || 0,
      tone: budget.topes?.Recibos > 0 ? budgetTone(breakdown.recibos || 0, budget.topes.Recibos) : null,
    },
    {
      label: 'Ahorros',
      value: breakdown.ahorros || 0,
      tope: budget.topes?.Ahorros || 0,
      tone: budget.topes?.Ahorros > 0 ? budgetTone(breakdown.ahorros || 0, budget.topes.Ahorros) : null,
    },
    {
      label: 'Restante',
      value: restante,
      tope: totalBudget,
      tone: totalBudget > 0 ? budgetTone(breakdown.total, totalBudget) : null,
    },
  ];
  const total = Math.max(totalBudget, breakdown.total, 1);
  const sharePct = (value) => (value / total) * 100;
  const fillPct = (value, tope) => (tope > 0 ? Math.min(100, Math.max(0, (value / tope) * 100)) : 0);
  const topeLabel = (value, tope) => (tope > 0
    ? `${Math.round(fillPct(value, tope))}% del tope`
    : 'sin tope');
  const aria = items
    .map((item) => `${item.label}: ${fmtCRC(item.value)} · ${Math.round(sharePct(item.value))}% del total · ${topeLabel(item.value, item.tope)}`)
    .join('; ');
  return `<section class="card dist-card">
    ${cardHead('Categorías')}
    <div class="dist-grid" role="group" aria-label="Categorías del mes: ${esc(aria)}">
      ${items.map((item) => {
        const share = sharePct(item.value);
        const fill = fillPct(item.value, item.tope);
        const title = `${item.label}: ${fmtCRC(item.value)} · ${Math.round(share)}% del total · ${topeLabel(item.value, item.tope)}`;
        return `<div class="dist-item" title="${esc(title)}">
          <span class="dist-value">${fmtK(item.value)}</span>
          <span class="dist-track" aria-hidden="true"><span class="dist-fill${item.tone ? ` is-${item.tone}` : ''}" style="width:${fill}%"></span></span>
          <span class="dist-name">${esc(item.label)}</span>
        </div>`;
      }).join('')}
    </div>
  </section>`;
}

/** Last `n` months ending at `end` (inclusive), newest first. */
function lastMonthsDesc(end, n) {
  const months = [end];
  while (months.length < n) months.push(prevMonth(months[months.length - 1]));
  return months;
}

/**
 * Rows for the category table, in the fixed order Ahorros → Extras plus the
 * monthly Restante. Restante always uses all six categories including Ahorros.
 */
function buildCategoryTableRows(raw, months, totalBudget) {
  const totals = new Map(monthTotalsByCategory(raw));
  const rows = CATEGORY_FLOW_ORDER.map((categoria) => ({
    label: categoria,
    values: months.map((m) => totals.get(m)?.[categoria] || 0),
  }));
  rows.push({
    label: 'Restante',
    values: months.map((m) => restante(raw, m, totalBudget)),
    rest: true,
  });
  return rows;
}

/**
 * Category table: one row per category, one column per month, plus the
 * monthly Tope. The value color is the category's percentage of its monthly
 * Tope (85/100 thresholds); no bold anywhere.
 */
function categoryTableHtml(title, rows, months, topes) {
  const monthHeads = months
    .map((m) => `<th scope="col" class="num">${esc(monthShort(m))}</th>`)
    .join('');
  const body = rows.map((row) => {
    if (row.rest) {
      return restRowHtml(row, months, '<td class="num flow-tope">—</td>');
    }
    const tope = topes.get(row.label) || 0;
    const topeCell = `<td class="num flow-tope">${tope > 0 ? fmtK(tope) : '—'}</td>`;
    const cells = row.values.map((value, i) => {
      const pct = tope > 0 ? (value / tope) * 100 : null;
      const exceeded = pct !== null && pct > TONE_RED_MIN;
      const tone = pct === null || pct <= TONE_YELLOW_MAX
        ? ''
        : pct <= TONE_RED_MIN ? ' is-yellow' : ' is-red';
      const pctText = pct === null ? '' : ` · ${Math.round(pct)}% del Tope${exceeded ? ' · excedido' : ''}`;
      const label = `${row.label} · ${fmtMonthLabel(months[i])}: ${fmtCRC(value)} colones${pctText}`;
      return `<td class="num${tone}" title="${esc(label)}">${fmtK(value)}</td>`;
    }).join('');
    return `<tr><th scope="row">${esc(row.label)}</th>${topeCell}${cells}</tr>`;
  }).join('');
  return `<section class="card flow-card">
    ${cardHead(title)}
    <table class="table flow-table">
      <thead><tr><th scope="col">Categoría</th><th scope="col" class="num">Tope</th>${monthHeads}</tr></thead>
      <tbody>${body}</tbody>
    </table>
    <p class="note flow-scale">Normal ≤${TONE_YELLOW_MAX}% · Amarillo ${TONE_YELLOW_MAX}–100% · Rojo >100% del Tope. Restante = (categorías + Ahorros) − presupuesto total; rojo si es positivo.</p>
  </section>`;
}

/** Shared Restante row: red when the month went over budget (no bold). */
function restRowHtml(row, months, prefix = '') {
  const cells = row.values.map((value, i) => {
    const label = `Restante · ${fmtMonthLabel(months[i])}: ${fmtCRC(value)} colones`;
    return `<td class="num${value > 0 ? ' is-red' : ''}" title="${esc(label)}">${signedK(value)}</td>`;
  }).join('');
  return `<tr class="flow-rest-row"><th scope="row">${esc(row.label)}</th>${prefix}${cells}</tr>`;
}

function restante(raw, month, totalBudget) {
  return monthSpend(raw, month, CATEGORY_FLOW_ORDER) - totalBudget;
}

/** Signed thousands: -443, +12, 0. */
function signedK(value) {
  const k = Math.round(Math.abs(value) / 1000);
  if (value > 0) return `+${k}`;
  if (value < 0) return `-${k}`;
  return '0';
}

/** "Dic 2026" -> "Dic". */
function monthShort(month) {
  return fmtMonthLabel(month).split(' ')[0];
}

/** Latest known persona for a fixed bill (paid row first, else history). */
function latestBillPersona(rows, bill) {
  let latest = null;
  for (const r of rows) {
    if (!r || r.categoria !== 'Recibos' || r.comercio !== bill.comercio || !r.persona) continue;
    if (!latest || String(r.fecha) > String(latest.fecha)) latest = r;
  }
  return latest ? latest.persona : null;
}

/** Descending amount; ties by title (including person) A-Z. */
function sortCells(a, b) {
  const av = a.amount ?? -1;
  const bv = b.amount ?? -1;
  if (bv !== av) return bv - av;
  const at = `${a.label} ${a.person ?? ''}`;
  const bt = `${b.label} ${b.person ?? ''}`;
  return at.localeCompare(bt, 'es');
}

/** One card with amount, 7px status bar and name/person per column. */
function statCardHtml(title, cells, hint = '') {
  const columns = cells.length;
  const gridStyle = `grid-template-columns:repeat(${columns},minmax(0,1fr))`;
  const stats = cells.map((c) => {
    const amount = c.amount === null || c.amount === undefined ? '—' : fmtK(c.amount);
    const name = c.person
      ? `${esc(c.label)}<span class="mes2-stat-person">${esc(c.person)}</span>`
      : esc(c.label);
    return `<div class="mes2-stat">
      <span class="mes2-stat-amount" aria-label="${esc(c.aria)}">${amount}</span>
      <span class="mes2-stat-bar is-${c.status}" aria-hidden="true"></span>
      <span class="mes2-stat-name">${name}</span>
    </div>`;
  }).join('');
  return `<section class="card mes2-stat-card">
    ${cardHead(title, { hint })}
    <div class="mes2-statgrid" style="${gridStyle}">${stats}</div>
  </section>`;
}
