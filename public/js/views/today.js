/**
 * Hoy: un mes de un vistazo.
 * - Navegación de mes (‹ ›) con estado de mes compartido.
 * - Total gastado + comparación mes a mes.
 * - Consumo mensual: barras gastado vs Tope del sheet (columna L).
 * - Tramos de Super (solo el mes actual).
 */

import { fmtK, esc } from '../format.js';
import { emptyState, gaugeRow } from '../ui.js';
import {
  currentMonthKey,
  monthSpend,
  envelopeScheme,
  monthsInData,
  prevMonth,
  nextMonth,
  monthDelta,
  monthSpendBySlice,
  deriveSemaphore,
  fmtMonthLabel,
} from '../../lib/calc.js';
import { FLOOR_MIN_CRC } from '../../lib/config.js';

function deltaBadge(current, previous) {
  if (!previous || !Number.isFinite(previous)) return '';
  const d = monthDelta(current, previous);
  if (d === null) return '';
  const cls = d > 0 ? 'delta-up' : 'delta-down';
  return `<span class="delta ${cls}">${d > 0 ? '+' : ''}${d}% vs mes pasado</span>`;
}

export function render(root, state, ctx) {
  const data = state.data;
  if (!data) {
    root.innerHTML = emptyState();
    return;
  }

  const raw = data.raw;
  const month = state.month || currentMonthKey();
  const monthName = fmtMonthLabel(month).split(' ')[0];
  const { first, last } = monthsInData(raw);
  const isCurrent = month === currentMonthKey();
  const canPrev = month > first;
  const canNext = month < currentMonthKey() && month < last;

  const scheme = envelopeScheme(state.settings?.envelopes);
  const spent = monthSpend(raw, month);
  const spentPrev = monthSpend(raw, prevMonth(month));

  const html = [];

  // Navegación de mes.
  html.push(`<div class="month-nav">
    <button class="icon-btn small" id="month-prev" aria-label="Mes anterior" ${canPrev ? '' : 'disabled'}>‹</button>
    <h2 class="page-title month-title">${esc(fmtMonthLabel(month))}${isCurrent ? '' : ' <span class="muted">pasado</span>'}</h2>
    <button class="icon-btn small" id="month-next" aria-label="Mes siguiente" ${canNext ? '' : 'disabled'}>›</button>
  </div>`);

  // Total + comparación.
  html.push(`<div class="kpi"><div class="kpi-card">
    <span class="kpi-label">Gastado en ${esc(monthName)}</span>
    <span class="kpi-value">${fmtK(spent)}</span>
    ${deltaBadge(spent, spentPrev)}
  </div></div>`);

  // Consumo mensual: gastado vs el Tope del sheet (calculos, columna L),
  // por categoría. El Tope es un presupuesto fijo, así que funciona para
  // cualquier mes — se saltan las filas Ahorros y Queda del sheet.
  const topes = {};
  for (const r of data.calculos?.semaforo || []) {
    if (r.tope && !['Ahorros', 'Queda'].includes(r.categoria)) topes[r.categoria] = r.tope;
  }
  const consumo = deriveSemaphore(raw, month, topes);
  html.push('<section class="card"><h3>Consumo mensual</h3>');
  if (consumo.length) {
    for (const r of consumo) {
      html.push(gaugeRow(r.categoria, r.suma, r.tope));
    }
    html.push('<p class="note">Porcentaje del Tope · valor dentro de la barra · total al final. Verde hasta 50% gastado, amarillo hasta 75%, rojo al acercarte al presupuesto.</p>');
  } else {
    html.push('<p class="empty">La hoja calculos no tiene valores Tope (columna L).</p>');
  }
  html.push(`<p class="note">Mantené al menos ${fmtK(FLOOR_MIN_CRC)} (×1,000) en la cuenta principal del BCR — ese piso nunca se toca ni se mueve a los sobres.</p>`);
  html.push('</section>');

  // Tramos de Super (solo el mes actual; meses pasados viven en la pestaña Super).
  if (isCurrent) {
    const slices = monthSpendBySlice(raw, month, ['Super']);
    const rule = scheme.super.weeklyRule;
    const today = new Date().getDate();
    html.push('<section class="card"><h3>Tramos de Super</h3>');
    for (const s of slices) {
      const isNow = today >= s.slice.start && today <= s.slice.end;
      html.push(gaugeRow(`${s.slice.label}${isNow ? ' · actual' : ''}`, s.total, rule));
    }
    html.push('<p class="note">Los tramos son semanas fijas por días del mes: 1–7, 8–14, 15–21, 22–fin de mes.</p>');
    html.push('</section>');
  }

  root.innerHTML = html.join('');

  root.querySelector('#month-prev')?.addEventListener('click', () => {
    if (canPrev) ctx.setMonth(prevMonth(month));
  });
  root.querySelector('#month-next')?.addEventListener('click', () => {
    if (canNext) ctx.setMonth(nextMonth(month));
  });
}
