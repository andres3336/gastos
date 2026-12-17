/**
 * Today: one month at a glance.
 * - Month navigation (‹ ›) with a shared selected-month state.
 * - Total spend + month-over-month comparison.
 * - Breakdown: categories (with share), top merchants, most frequent.
 * - Semaphore: sheet values for the current month, derived from raw + sheet
 *   budgets for past months.
 * - Sobres summary and the Super slice rule.
 */

import { fmtCRC, esc } from '../format.js';
import { emptyState } from '../ui.js';
import {
  currentMonthKey,
  monthSpend,
  semaforoStatus,
  decorateSemaphore,
  envelopeScheme,
  monthsInData,
  prevMonth,
  nextMonth,
  monthDelta,
  monthCategoryBreakdown,
  topMerchants,
  frequentMerchants,
  monthSpendBySlice,
  deriveSemaphore,
  fmtMonthLabel,
} from '../../lib/calc.js';
import { SEMAFORO_LABELS, FLOOR_MIN_CRC, CATEGORIES } from '../../lib/config.js';

function deltaBadge(current, previous) {
  if (!previous || !Number.isFinite(previous)) return '';
  const d = monthDelta(current, previous);
  if (d === null) return '';
  const cls = d > 0 ? 'delta-up' : 'delta-down';
  return `<span class="delta ${cls}">${d > 0 ? '+' : ''}${d}% vs last month</span>`;
}

function sobreRow(env, spent) {
  const status = semaforoStatus(env.amount - spent, env.amount);
  const pct = env.amount ? Math.min(100, Math.round((spent / env.amount) * 100)) : 0;
  const badge = spent > env.amount
    ? `<span class="badge badge-over">${fmtCRC(spent - env.amount)} over</span>`
    : `<span class="badge badge-under">${fmtCRC(env.amount - spent)} left</span>`;
  return `<div class="row status-${status.key}">
    <div class="row-main"><span class="row-label">${esc(env.label)}</span>
    <span class="row-value">${fmtCRC(spent)} <span class="muted">/ ${fmtCRC(env.amount)}</span> ${badge}</span></div>
    <div class="bar"><div class="bar-fill" style="width:${pct}%"></div></div>
  </div>`;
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
    <span class="kpi-value">${fmtCRC(spent)}</span>
    ${deltaBadge(spent, spentPrev)}
  </div></div>`);

  // Breakdown: on what?
  html.push('<section class="card"><h3>Breakdown</h3>');
  const breakdown = monthCategoryBreakdown(raw, month);
  if (breakdown.length) {
    html.push('<h4>By category</h4>');
    for (const b of breakdown) {
      const meta = CATEGORIES[b.categoria] || {};
      html.push(`<div class="row-main"><span><span class="dot" style="background:${meta.color}"></span> ${esc(meta.label || b.categoria)}</span><span class="row-value">${fmtCRC(b.total)} <span class="muted">${Math.round(b.share * 100)}%</span></span></div>`);
    }
  }
  const topM = topMerchants(raw, month, 5);
  if (topM.length) {
    html.push('<h4>Top merchants</h4>');
    for (const m of topM) {
      html.push(`<div class="row-main"><span>${esc(m.comercio)}</span><span class="row-value">${fmtCRC(m.total)}</span></div>`);
    }
  }
  const freqM = frequentMerchants(raw, month, 5);
  if (freqM.length) {
    html.push('<h4>Most frequent</h4>');
    for (const m of freqM) {
      html.push(`<div class="row-main"><span>${esc(m.comercio)}</span><span class="row-value">${m.count}× <span class="muted">${fmtCRC(m.total)}</span></span></div>`);
    }
  }
  html.push('</section>');

  // Semaphore: sheet values for the current month, derived for past months.
  let semaforo;
  let derived = false;
  if (isCurrent) {
    semaforo = decorateSemaphore(data.calculos?.semaforo || []);
  } else {
    const topes = {};
    for (const r of data.calculos?.semaforo || []) {
      if (r.tope && !['Ahorros', 'Queda'].includes(r.categoria)) topes[r.categoria] = r.tope;
    }
    semaforo = decorateSemaphore(deriveSemaphore(raw, month, topes));
    derived = true;
  }
  if (semaforo.length) {
    html.push(`<section class="card"><h3>Semáforo ${derived ? '<span class="muted">derived: raw spend vs sheet budgets</span>' : '<span class="muted">sheet values</span>'}</h3>`);
    html.push('<table class="table"><thead><tr><th></th><th class="num">Presupuesto</th><th class="num">Gastado</th><th class="num">Sobrante</th><th></th></tr></thead><tbody>');
    for (const r of semaforo) {
      const label = SEMAFORO_LABELS[r.categoria] || r.categoria;
      const pct = r.tope ? Math.min(100, Math.round((r.suma / r.tope) * 100)) : 0;
      html.push(`<tr class="status-${r.status.key}">
        <td>${esc(label)}</td>
        <td class="num muted">${fmtCRC(r.tope)}</td>
        <td class="num">${fmtCRC(r.suma)}</td>
        <td class="num"><strong>${fmtCRC(r.restante)}</strong></td>
        <td class="bar-cell"><div class="bar"><div class="bar-fill" style="width:${pct}%"></div></div></td>
      </tr>`);
    }
    html.push('</tbody></table></section>');
  } else {
    html.push('<section class="card"><p class="empty">The calculos sheet has no semaphore rows.</p></section>');
  }

  // Sobres summary.
  html.push('<section class="card"><h3>Sobres</h3>');
  for (const id of ['recibos', 'super', 'extras', 'comida', 'viajes']) {
    const env = scheme[id];
    const spentEnv = monthSpend(raw, month, env.categories);
    html.push(sobreRow(env, spentEnv));
  }
  html.push(`<p class="note">Keep at least ${fmtCRC(FLOOR_MIN_CRC)} in the main BCR account — that floor is never touched or moved into sobres.</p>`);
  html.push('</section>');

  // Super slices (current month only; past months live in the Super tab).
  if (isCurrent) {
    const slices = monthSpendBySlice(raw, month, ['Super']);
    const rule = scheme.super.weeklyRule;
    const today = new Date().getDate();
    html.push('<section class="card"><h3>Super slices</h3>');
    for (const s of slices) {
      const isNow = today >= s.slice.start && today <= s.slice.end;
      const status = semaforoStatus(rule - s.total, rule);
      const pct = rule ? Math.min(100, Math.round((s.total / rule) * 100)) : 0;
      html.push(`<div class="row status-${status.key}">
        <div class="row-main"><span class="row-label">${esc(s.slice.label)}${isNow ? ' · now' : ''}</span>
        <span class="row-value">${fmtCRC(s.total)} <span class="muted">/ ${fmtCRC(rule)}</span></span></div>
        <div class="bar"><div class="bar-fill" style="width:${pct}%"></div></div>
      </div>`);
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
