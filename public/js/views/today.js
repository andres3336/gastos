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
  monthScore,
  scoreStatus,
  fmtMonthLabel,
} from '../../lib/calc.js';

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

  // Topes del sheet (los mismos de Consumo mensual, columna L).
  const topes = {};
  for (const r of data.calculos?.semaforo || []) {
    if (r.tope && !['Ahorros', 'Queda'].includes(r.categoria)) topes[r.categoria] = r.tope;
  }
  const totalTope = Object.values(topes).reduce((s, v) => s + v, 0);
  const restanteTotal = totalTope ? totalTope - spent : null;
  const delta = spentPrev > 0 ? monthDelta(spent, spentPrev) : null;
  const deltaCls = delta === null ? '' : (delta > 0 ? 'delta-up' : 'delta-down');
  const deltaText = delta === null ? '—' : `${delta > 0 ? '+' : ''}${delta}%`;
  const { score, detalles } = monthScore(raw, month, topes, isCurrent ? new Date().getDate() : null);
  const scoreCls = score === null ? '' : `score-${scoreStatus(score).key}`;

  const html = [];

  // Navegación de mes.
  html.push(`<div class="month-nav">
    <button class="icon-btn small" id="month-prev" aria-label="Mes anterior" ${canPrev ? '' : 'disabled'}>‹</button>
    <h2 class="page-title month-title">${esc(fmtMonthLabel(month))}${isCurrent ? '' : ' <span class="muted">pasado</span>'}</h2>
    <button class="icon-btn small" id="month-next" aria-label="Mes siguiente" ${canNext ? '' : 'disabled'}>›</button>
  </div>`);

  // KPI de 4 columnas: gastado · restante · vs mes pasado · puntuación.
  html.push(`<div class="kpi kpi-4">
    <div class="kpi-card"><span class="kpi-label">Gastado en ${esc(monthName)}</span><span class="kpi-value">${fmtK(spent)}</span></div>
    <div class="kpi-card"><span class="kpi-label">Restante en ${esc(monthName)}</span><span class="kpi-value ${restanteTotal !== null && restanteTotal < 0 ? 'delta-up' : ''}">${restanteTotal === null ? '—' : fmtK(restanteTotal)}</span></div>
    <div class="kpi-card"><span class="kpi-label">Vs mes pasado</span><span class="kpi-value ${deltaCls}">${deltaText}</span></div>
    <div class="kpi-card"><span class="kpi-label">Puntuación</span><span class="kpi-value ${scoreCls}">${score === null ? '—' : score}</span></div>
  </div>`);
  if (detalles.length) {
    html.push(`<p class="note">${detalles.map((d) => `${esc(d.categoria)}: ${d.puntos > 0 ? '+' : ''}${d.puntos}`).join(' · ')}</p>`);
  }

  // Consumo mensual: gastado vs el Tope del sheet (calculos, columna L),
  // por categoría. El Tope es un presupuesto fijo, así que funciona para
  // cualquier mes — se saltan las filas Ahorros y Queda del sheet.
  const consumo = deriveSemaphore(raw, month, topes);
  html.push('<section class="card"><h3>Consumo mensual</h3>');
  if (consumo.length) {
    for (const r of consumo) {
      html.push(gaugeRow(r.categoria, r.suma, r.tope));
    }
  } else {
    html.push('<p class="empty">La hoja calculos no tiene valores Tope (columna L).</p>');
  }
  html.push('</section>');

  // Super semanal (solo el mes actual; meses pasados viven en la pestaña Super).
  if (isCurrent) {
    const slices = monthSpendBySlice(raw, month, ['Super']);
    const rule = scheme.super.weeklyRule;
    html.push('<section class="card"><h3>Super semanal</h3>');
    for (const s of slices) {
      html.push(gaugeRow(s.slice.label, s.total, rule));
    }
    html.push('<p class="note">Semana 1: días 1–7 · semana 2: 8–14 · semana 3: 15–21 · semana 4: 22–fin de mes. Si la semana en curso (o las siguientes) está en 0, es porque apenas empieza.</p>');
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
