/**
 * Envelopes: the proposed BCR envelope scheme with month progress, the 25k
 * floor, and the envelope rows from the calculos sheet for comparison.
 */

import { fmtCRC, esc } from '../format.js';
import { emptyState } from '../ui.js';
import { currentMonthKey, monthSpend, semaforoStatus, envelopeScheme } from '../../lib/calc.js';
import { ENVELOPE_ORDER, FLOOR_MIN_CRC } from '../../lib/config.js';

export function render(root, state) {
  const data = state.data;
  if (!data) {
    root.innerHTML = emptyState();
    return;
  }

  const month = currentMonthKey();
  const scheme = envelopeScheme(state.settings?.envelopes);
  const html = [];
  html.push('<h2 class="page-title">Envelopes</h2>');
  html.push('<p class="note">Proposed BCR scheme (amounts editable in Settings). Envelopes are frozen virtual stashes tied to the main account.</p>');

  for (const id of ENVELOPE_ORDER) {
    const env = scheme[id];
    let row = '<p class="note">No monthly amount — funds live outside the main account.</p>';
    if (env.amount) {
      const spent = monthSpend(data.raw, month, env.categories);
      const status = semaforoStatus(env.amount - spent, env.amount);
      const pct = Math.min(100, Math.round((spent / env.amount) * 100));
      row = `<div class="row status-${status.key}">
        <div class="row-main"><span class="row-label">Spent this month</span><span class="row-value">${fmtCRC(spent)} <span class="muted">/ ${fmtCRC(env.amount)}</span></span></div>
        <div class="bar"><div class="bar-fill" style="width:${pct}%"></div></div>
      </div>`;
    }
    let split = '';
    if (env.split) {
      split = `<p class="note">Suggested split: extras ${fmtCRC(env.split.extras)} · food ${fmtCRC(env.split.food)} · travel ${fmtCRC(env.split.travel)}</p>`;
    }
    html.push(`<section class="card"><h3>${esc(env.label)} <span class="muted">${esc(env.esLabel)}</span></h3>${row}${split}<p class="note">${esc(env.note)}</p></section>`);
  }

  html.push(`<section class="card"><h3>Floor</h3><p class="note">Keep ${fmtCRC(FLOOR_MIN_CRC)} in the main BCR account — never touched, never moved into envelopes.</p></section>`);

  // Sheet envelopes (calculos block A-E) for comparison.
  const sobres = data.calculos?.sobres || [];
  if (sobres.length) {
    const bySobre = new Map();
    for (const s of sobres) {
      if (!bySobre.has(s.sobre)) bySobre.set(s.sobre, []);
      bySobre.get(s.sobre).push(s);
    }
    html.push('<section class="card"><h3>Sheet envelopes <span class="muted">(calculos sheet)</span></h3>');
    for (const [sobre, rows] of bySobre) {
      const total = rows.reduce((s, r) => s + (r.mensual || 0), 0);
      html.push(`<h4>${esc(sobre)} <span class="muted">${fmtCRC(total)}/mo</span></h4>`);
      html.push(rows.map((r) => `<div class="row-main"><span class="muted">${esc(r.descripcion || r.persona)}</span><span class="row-value">${fmtCRC(r.mensual)}</span></div>`).join(''));
    }
    html.push('<p class="note">The sheet budgets Bills at ~124k (incl. AYA 30k + SINPE 20k) while the proposed envelope above is 70k. Both are shown on purpose — adjust the scheme in Settings.</p>');
    html.push('</section>');
  }

  root.innerHTML = html.join('');
}
