/**
 * Today: one month at a glance.
 * - Month navigation (‹ ›) with a shared selected-month state.
 * - Total spend + month-over-month comparison.
 * - Semaphore as spent-based gauges: sheet values for the current month,
 *   derived from raw + sheet budgets for past months.
 * - Sobres gauges and the Super slice gauges.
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
  return `<span class="delta ${cls}">${d > 0 ? '+' : ''}${d}% vs last month</span>`;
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

  // Month navigation.
  html.push(`<div class="month-nav">
    <button class="icon-btn small" id="month-prev" aria-label="Previous month" ${canPrev ? '' : 'disabled'}>‹</button>
    <h2 class="page-title month-title">${esc(fmtMonthLabel(month))}${isCurrent ? '' : ' <span class="muted">past</span>'}</h2>
    <button class="icon-btn small" id="month-next" aria-label="Next month" ${canNext ? '' : 'disabled'}>›</button>
  </div>`);

  // Total + comparison.
  html.push(`<div class="kpi"><div class="kpi-card">
    <span class="kpi-label">Spent in ${esc(monthName)}</span>
    <span class="kpi-value">${fmtK(spent)}</span>
    ${deltaBadge(spent, spentPrev)}
  </div></div>`);

  // Consumo mensual: gastado vs the sheet's Tope (calculos column L), per
  // category. Tope is the standing monthly budget, so this works for any
  // month — the sheet-specific Ahorros and Queda rows are skipped.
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
    html.push('<p class="note">Gastado · restante · bar · total (Tope del sheet, ×1,000). Green up to 50% spent, yellow to 75%, red as you approach the budget.</p>');
  } else {
    html.push('<p class="empty">The calculos sheet has no Tope values (column L).</p>');
  }
  html.push(`<p class="note">Keep at least ${fmtK(FLOOR_MIN_CRC)} (×1,000) in the main BCR account — that floor is never touched or moved into sobres.</p>`);
  html.push('</section>');

  // Super slices (current month only; past months live in the Super tab).
  if (isCurrent) {
    const slices = monthSpendBySlice(raw, month, ['Super']);
    const rule = scheme.super.weeklyRule;
    const today = new Date().getDate();
    html.push('<section class="card"><h3>Super slices</h3>');
    for (const s of slices) {
      const isNow = today >= s.slice.start && today <= s.slice.end;
      html.push(gaugeRow(`${s.slice.label}${isNow ? ' · now' : ''}`, s.total, rule));
    }
    html.push('<p class="note">Slices are fixed day-of-month weeks: 1–7, 8–14, 15–21, 22–end of month.</p>');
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
