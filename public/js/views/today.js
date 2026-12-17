/**
 * Today: current month at a glance — total spend, corrected semaphore from the
 * calculos sheet, envelope progress and the weekly groceries rule.
 */

import { fmtCRC, esc } from '../format.js';
import { emptyState } from '../ui.js';
import {
  currentMonthKey,
  monthSpend,
  semaforoStatus,
  decorateSemaphore,
  envelopeScheme,
  weekStartKey,
  spendSince,
  fmtMonthLabel,
} from '../../lib/calc.js';
import { SEMAFORO_LABELS, FLOOR_MIN_CRC } from '../../lib/config.js';

function progressRow(label, spent, amount, status) {
  const pct = amount ? Math.min(100, Math.round((spent / amount) * 100)) : 0;
  return `<div class="row status-${status.key}">
    <div class="row-main"><span class="row-label">${esc(label)}</span>
    <span class="row-value">${fmtCRC(spent)} <span class="muted">/ ${fmtCRC(amount)}</span></span></div>
    <div class="bar"><div class="bar-fill" style="width:${pct}%"></div></div>
  </div>`;
}

export function render(root, state) {
  const data = state.data;
  if (!data) {
    root.innerHTML = emptyState();
    return;
  }

  const raw = data.raw;
  const month = currentMonthKey();
  const scheme = envelopeScheme(state.settings?.envelopes);
  const html = [];

  html.push(`<h2 class="page-title">${esc(fmtMonthLabel(month))}</h2>`);

  const spentThisMonth = monthSpend(raw, month);
  html.push(`<div class="kpi"><div class="kpi-card"><span class="kpi-label">Spent this month</span><span class="kpi-value">${fmtCRC(spentThisMonth)}</span></div></div>`);

  // Semaphore straight from the calculos sheet, with the corrected color scale.
  const semaforo = decorateSemaphore(data.calculos?.semaforo || []);
  if (semaforo.length) {
    html.push('<section class="card"><h3>Semaphore <span class="muted">(sheet values · corrected scale)</span></h3>');
    html.push('<table class="table"><thead><tr><th></th><th class="num">Cap</th><th class="num">Spent</th><th class="num">Left</th><th></th></tr></thead><tbody>');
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

  // Envelope progress for the month.
  html.push('<section class="card"><h3>Envelopes this month</h3>');
  for (const id of ['bills', 'groceries', 'daily']) {
    const env = scheme[id];
    const spent = monthSpend(raw, month, env.categories);
    const status = semaforoStatus(env.amount - spent, env.amount);
    html.push(progressRow(env.label, spent, env.amount, status));
  }
  html.push(`<p class="note">Keep at least ${fmtCRC(FLOOR_MIN_CRC)} in the main BCR account — that floor is never touched or moved into envelopes.</p>`);
  html.push('</section>');

  // Weekly groceries rule (60k/week).
  const weeklySpent = spendSince(raw, weekStartKey(), ['Super']);
  const rule = scheme.groceries.weeklyRule;
  html.push('<section class="card"><h3>Groceries this week</h3>');
  html.push(progressRow('Weekly rule', weeklySpent, rule, semaforoStatus(rule - weeklySpent, rule)));
  html.push('</section>');

  root.innerHTML = html.join('');
}
