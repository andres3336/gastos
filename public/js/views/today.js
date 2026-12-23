/**
 * Mes: un mes de un vistazo.
 * - KPI: gastado · restante · vs mes pasado.
 * - Consumo: barras gastado vs Tope del sheet (columna L).
 * - Recibos: fijos en filas compactas; CNFL/AYA con gauge (son los únicos que varían).
 * - Ahorros: progreso por motivo contra 12 × el monto mensual del sheet.
 */

import { fmtK, fmtCRC, esc } from '../format.js';
import { emptyState, gaugeRow } from '../ui.js';
import { loadChart, themeColors } from '../charts.js';
import {
  currentMonthKey,
  monthSpend,
  prevMonth,
  monthDelta,
  deriveSemaphore,
  monthProgress,
  billCheck,
  billAverage,
  billExpected,
  savingsAccumulated,
  savingsTarget,
  monthDistribution,
  budgetDistribution,
  balanceCategories,
  fmtMonthLabel,
} from '../../lib/calc.js';
import { CONSUMABLE_CATEGORIES, DATA_START_MONTH, FIXED_BILLS, FIXED_SAVINGS, PERSONA_LABELS } from '../../lib/config.js';

/** Reloj inline para marcar un recibo sin registro (monto esperado). */
const CLOCK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';

const DONUT_COLORS = {
  consumo: '#f39c12',
  recibos: '#3498db',
  ahorros: '#16a085',
  restante: '#4a5160',
};

let distribucionActual = null;
let distribucionPresupuesto = null;
let balanceChart = null;

export function render(root, state, ctx) {
  const data = state.data;
  if (!data) {
    root.innerHTML = emptyState();
    return;
  }
  if (distribucionActual) {
    distribucionActual.destroy();
    distribucionActual = null;
  }
  if (distribucionPresupuesto) {
    distribucionPresupuesto.destroy();
    distribucionPresupuesto = null;
  }
  if (balanceChart) {
    balanceChart.destroy();
    balanceChart = null;
  }

  const raw = data.raw;
  const month = state.month || currentMonthKey();
  const current = currentMonthKey();
  const monthName = fmtMonthLabel(month).split(' ')[0];
  const isCurrent = month === current;

  const spent = monthSpend(raw, month, CONSUMABLE_CATEGORIES);
  const spentPrev = monthSpend(raw, prevMonth(month), CONSUMABLE_CATEGORIES);

  // Topes del sheet (columna L), solo consumibles — Recibos y Ahorros no
  // tienen tope de control y quedan fuera del tracking.
  const topes = {};
  for (const r of data.calculos?.semaforo || []) {
    if (r.tope && CONSUMABLE_CATEGORIES.includes(r.categoria)) topes[r.categoria] = r.tope;
  }
  const totalTope = Object.values(topes).reduce((s, v) => s + v, 0);
  const restanteTotal = totalTope ? totalTope - spent : null;
  const delta = spentPrev > 0 ? monthDelta(spent, spentPrev) : null;
  const deltaCls = delta === null ? '' : (delta > 0 ? 'delta-up' : 'delta-down');
  const deltaText = delta === null ? '—' : `${delta > 0 ? '+' : ''}${delta}%`;

  const html = [];

  // KPI de 3 columnas: gastado · restante · vs mes pasado.
  html.push(`<div class="kpi kpi-3">
    <div class="kpi-card"><span class="kpi-label">Gastado en ${esc(monthName)}</span><span class="kpi-value">${fmtK(spent)}</span></div>
    <div class="kpi-card"><span class="kpi-label">Restante en ${esc(monthName)}</span><span class="kpi-value ${restanteTotal !== null && restanteTotal < 0 ? 'delta-up' : ''}">${restanteTotal === null ? '—' : fmtK(restanteTotal)}</span></div>
    <div class="kpi-card"><span class="kpi-label">Vs mes pasado</span><span class="kpi-value ${deltaCls}">${deltaText}</span></div>
  </div>`);

  // Consumo: gastado vs el Tope del sheet (calculos, columna L),
  // solo categorías consumibles. El Tope es un presupuesto fijo, así que
  // funciona para cualquier mes — Recibos y Ahorros quedan fuera: no son
  // consumibles ni tienen tope de control.
  const consumo = deriveSemaphore(raw, month, topes);
  const elapsed = monthProgress(month, isCurrent ? new Date().getDate() : null);
  // Referencia del mes anterior como marca gris en la misma barra.
  const prev = prevMonth(month);
  const prevByCat = {};
  if (isCurrent && prev >= DATA_START_MONTH) {
    for (const r of deriveSemaphore(raw, prev, topes)) prevByCat[r.categoria] = r.suma;
  }
  html.push('<section class="card"><h3>Consumo</h3>');
  if (consumo.length) {
    for (const r of consumo) {
      html.push(gaugeRow(r.categoria, r.suma, r.tope, elapsed, null, prevByCat[r.categoria] ?? null));
    }
    html.push('<p class="note">Consumo del mes, por día promedio comparado con total del mes anterior.</p>');
  } else {
    html.push('<p class="empty">La hoja calculos no tiene valores Tope (columna L).</p>');
  }
  html.push('</section>');

  // Recibos y Ahorros: solo en el mes actual. En el mes anterior la vista es
  // únicamente de consumo (son pagos fijos, sin valor histórico).
  const todayDay = isCurrent ? new Date().getDate() : null;
  let actualDonutItems = null;
  let actualDonutCenter = 0;
  let budgetDonutItems = null;
  let budgetDonutCenter = 0;
  let balanceData = null;
  if (isCurrent) {
    // Recibos: fila gauge para todos los servicios. El monto es el pago real
    // del mes; si no hay registro, el esperado (promedio previo o el sheet).
    // La referencia es el promedio de los 3 pagos anteriores: si el pago se
    // pasó de la referencia, la fila va en rojo.
    html.push('<section class="card"><h3>Recibos</h3>');
    for (const bill of FIXED_BILLS) {
      const check = billCheck(raw, month, bill, todayDay);
      const pagado = check.estado === 'pagado';
      const late = check.estado === 'atrasado';
      const prior = billAverage(raw, bill, prevMonth(month));
      const expected = prior ?? billExpected(data.calculos, bill) ?? billAverage(raw, bill, month);
      const monto = pagado ? check.pago.monto : expected;
      const ratio = expected ? monto / expected : null;
      const status = pagado
        ? (ratio !== null && ratio > 1 ? { key: 'red' } : { key: 'green' })
        : (late ? { key: 'red' } : { key: 'na' });
      const suffix = pagado
        ? ' ✓'
        : (late ? ' · atrasado' : (expected !== null ? '' : ' · sin hist.'));
      const waitIcon = !pagado && !late && expected !== null ? CLOCK_ICON : null;
      html.push(gaugeRow(
        `${bill.comercio}${suffix}`,
        monto,
        expected,
        null,
        status,
        null,
        { className: 'gauge-receipts', title: waitIcon ? `${bill.comercio} · esperado` : bill.comercio, icon: waitIcon },
      ));
    }
    html.push('<p class="note">Referencia: promedio de los últimos 3 pagos.</p></section>');

    // Ahorros: misma fila gauge que Consumo — etiqueta, %, barra con el
    // acumulado dentro y la meta anual (12 × mensual del sheet) al final.
    // Sin marcador de ritmo: el color solo divide el avance 50/75.
    html.push('<section class="card"><h3>Ahorros</h3>');
    for (const bill of FIXED_SAVINGS) {
      const check = billCheck(raw, month, bill, todayDay);
      const pagado = check.estado === 'pagado';
      const late = check.estado === 'atrasado';
      const acumulado = savingsAccumulated(raw, bill, month);
      const target = savingsTarget(data.calculos, bill);
      const ratio = target ? acumulado / target : null;
      const status = ratio === null
        ? { key: 'na' }
        : (ratio <= 0.5 ? { key: 'green' } : (ratio <= 0.75 ? { key: 'yellow' } : { key: 'red' }));
      const person = PERSONA_LABELS[bill.persona] || bill.persona;
      const baseLabel = `${bill.descripcion} · ${person}`;
      const labelLines = [
        `${bill.descripcion}${pagado ? ' ✓' : ''}`,
        `${person}${late ? ' · atrasado' : ''}`,
      ];
      html.push(gaugeRow(baseLabel, acumulado, target, null, status, null, {
        className: `gauge-savings${late ? ' is-late' : ''}`,
        title: baseLabel,
        labelLines,
      }));
    }
    html.push('<p class="note">Meta anual a final de diciembre</p></section>');

    // Distribución: dos donuts con el mismo total mensual (suma de Topes).
    // Izquierda: gasto real; derecha: presupuesto. El Restante gris completa
    // el círculo para que ambos sumen 100%.
    const budget = budgetDistribution(data.calculos);
    // monthDistribution aplica la regla: Recibos con comercio BCR / Ahorros /
    // Sobres / Ahorro cuenta como Ahorros, no como Recibos.
    const actual = monthDistribution(raw, month);
    const actualSum = actual.total;
    actualDonutCenter = actualSum > budget.total ? actualSum : budget.total;
    if (!actualDonutCenter) actualDonutCenter = actualSum;
    actualDonutItems = [
      { label: 'Consumo', value: actual.consumo, color: DONUT_COLORS.consumo },
      { label: 'Recibos', value: actual.recibos, color: DONUT_COLORS.recibos },
      { label: 'Ahorros', value: actual.ahorros, color: DONUT_COLORS.ahorros },
      { label: 'Restante', value: Math.max(0, actualDonutCenter - actualSum), color: DONUT_COLORS.restante, muted: true },
    ];
    budgetDonutCenter = budget.total;
    budgetDonutItems = [
      { label: 'Consumo', value: budget.consumo, color: DONUT_COLORS.consumo },
      { label: 'Recibos', value: budget.recibos, color: DONUT_COLORS.recibos },
      { label: 'Ahorros', value: budget.ahorros, color: DONUT_COLORS.ahorros },
      { label: 'Restante', value: budget.restante, color: DONUT_COLORS.restante, muted: true },
    ];

    html.push(`<section class="card"><h3>Distribución</h3><div class="donut-grid">
      <div class="donut-panel">
        <h4>Gastado</h4>
        <div class="donut-box"><canvas id="donut-actual"></canvas><div class="donut-center"><strong>${fmtK(actualDonutCenter)}</strong><span>Total</span></div></div>
        ${donutLegend(actualDonutItems, actualDonutCenter)}
      </div>
      <div class="donut-panel">
        <h4>Presupuesto</h4>
        <div class="donut-box"><canvas id="donut-presupuesto"></canvas><div class="donut-center"><strong>${fmtK(budgetDonutCenter)}</strong><span>Total</span></div></div>
        ${donutLegend(budgetDonutItems, budgetDonutCenter)}
      </div>
    </div></section>`);

    // Balance: gasto del mes por categoría (consumibles + Recibos + Ahorros).
    // Ahorros se paga completo el día 1, así que se dibuja como un solo punto
    // en vez de una barra.
    balanceData = {
      categories: balanceCategories(data.calculos, raw, month),
    };
    html.push(`<section class="card"><h3>Balance</h3>
      <div class="chart-box balance-box"><canvas id="balance-chart"></canvas></div>
      <p class="note">Gastado en verde, restante del presupuesto en gris y rojo si se excede. Ahorros se paga completo el día 1.</p>
    </section>`);
  }

  // Excedentes del mes (solo meses cerrados): lo que sobró del Tope por
  // categoría consumible, disponible para mover a un sobre.
  if (!isCurrent) {
    const excedentes = consumo.filter((r) => r.restante > 0);
    if (excedentes.length) {
      html.push('<section class="card"><h3>Excedentes</h3>');
      for (const s of excedentes) {
        html.push(`<div class="row-main"><span>${esc(s.categoria)}</span><span class="row-value delta-down">+${fmtCRC(s.restante)}</span></div>`);
      }
      html.push('</section>');
    }
  }

  root.innerHTML = html.join('');
  if (actualDonutItems) {
    renderDistribucion(actualDonutItems, actualDonutCenter, budgetDonutItems, budgetDonutCenter);
  }
  if (balanceData) renderBalance(balanceData);
}

/** Signed thousands rounded to nearest unit (1 CRC difference → 0). */
function fmtSignedK(v) {
  const k = v < 0 ? -Math.round(Math.abs(v) / 1000) : Math.round(v / 1000);
  return `${k > 0 ? '+' : ''}${k}`;
}

/** Compact legend under each distribution donut. */
function donutLegend(items, center) {
  const pct = (v) => (center ? Math.round((v / center) * 100) : 0);
  return `<ul class="donut-legend">${items.map((i) => `<li>
    <span class="donut-dot" style="background:${i.color};opacity:${i.muted ? 0.6 : 1}"></span>
    <span class="donut-name">${esc(i.label)}</span>
    <span class="donut-amount">${fmtK(i.value)} · ${pct(i.value)}%</span>
  </li>`).join('')}</ul>`;
}

/** Render the two distribution doughnuts (actual vs budget). */
async function renderDistribucion(actualItems, actualCenter, budgetItems, budgetCenter) {
  try {
    const Chart = await loadChart();
    const actualEl = document.getElementById('donut-actual');
    const budgetEl = document.getElementById('donut-presupuesto');
    if (!actualEl || !budgetEl || !actualEl.isConnected || !budgetEl.isConnected) return;
    const tc = themeColors();
    if (distribucionActual) distribucionActual.destroy();
    if (distribucionPresupuesto) distribucionPresupuesto.destroy();

    const make = (el, items, center) => new Chart(el, {
      type: 'doughnut',
      data: {
        labels: items.map((i) => i.label),
        datasets: [{
          data: items.map((i) => i.value),
          backgroundColor: items.map((i) => i.color),
          borderColor: tc.card,
          borderWidth: 2,
          hoverOffset: 3,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '62%',
        rotation: 0,
        circumference: 360,
        circular: true,
        animation: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const pct = center ? Math.round((ctx.parsed / center) * 100) : 0;
                return `${ctx.label}: ${fmtCRC(ctx.parsed)} · ${pct}%`;
              },
            },
          },
        },
      },
    });

    distribucionActual = make(actualEl, actualItems, actualCenter);
    distribucionPresupuesto = make(budgetEl, budgetItems, budgetCenter);
  } catch {
    /* Chart.js is optional — the legends still show every amount. */
  }
}

/**
 * Stacked bar chart of monthly spend per category. Each bar is the category's
 * gasto (green) plus the remaining Tope (gray); when gasto exceeds the Tope,
 * the whole bar turns red. Ahorros also uses a bar (it is paid on day 1).
 */
async function renderBalance({ categories }) {
  try {
    const Chart = await loadChart();
    const el = document.getElementById('balance-chart');
    if (!el || !el.isConnected) return;
    const tc = themeColors();
    if (balanceChart) balanceChart.destroy();

    const labels = categories.map((c) => c.categoria);
    const spent = categories.map((c) => c.gastado);
    const rest = categories.map((c) => (c.presupuesto > c.gastado ? c.presupuesto - c.gastado : 0));
    const over = categories.map((c) => c.presupuesto > 0 && c.gastado > c.presupuesto);
    const spentColors = categories.map((c, i) => {
      if (!c.presupuesto) return tc.prev;
      return over[i] ? tc.red : tc.green;
    });

    balanceChart = new Chart(el, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Gastado',
            data: spent,
            backgroundColor: spentColors,
            stack: 'presupuesto',
            maxBarThickness: 56,
            borderSkipped: false,
            borderRadius: (ctx) => (rest[ctx.dataIndex] > 0
              ? { bottomLeft: 5, bottomRight: 5 }
              : 5),
          },
          {
            label: 'Restante',
            data: rest,
            backgroundColor: tc.prev,
            stack: 'presupuesto',
            maxBarThickness: 56,
            borderSkipped: false,
            borderRadius: { topLeft: 5, topRight: 5 },
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            filter: (item) => item.parsed.y > 0,
            callbacks: {
              label: (ctx) => {
                const c = categories[ctx.dataIndex];
                if (ctx.dataset.label === 'Restante') return `Restante: ${fmtCRC(ctx.parsed.y)}`;
                if (c.presupuesto > 0 && c.gastado > c.presupuesto) {
                  return `Gastado: ${fmtCRC(ctx.parsed.y)} · +${fmtCRC(c.gastado - c.presupuesto)} sobre el Tope`;
                }
                return `Gastado: ${fmtCRC(ctx.parsed.y)}`;
              },
            },
          },
        },
        scales: {
          x: {
            stacked: true,
            ticks: { color: tc.muted, font: { size: 10 } },
            grid: { display: false },
          },
          y: {
            stacked: true,
            beginAtZero: true,
            ticks: {
              color: tc.muted,
              font: { size: 10 },
              callback: (v) => (v === 0 ? '0' : fmtSignedK(v)),
            },
            grid: { color: tc.grid },
          },
        },
      },
    });
  } catch {
    /* Chart.js is optional — the note above still explains the card. */
  }
}
