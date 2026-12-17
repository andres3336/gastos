/**
 * Sobres: the BCR envelope scheme — one sobre per category — with month
 * gauges, the 25k floor, and the sheet's envelope rows for comparison.
 */

import { fmtK, esc } from '../format.js';
import { emptyState, gaugeRow } from '../ui.js';
import { currentMonthKey, monthSpend, envelopeScheme } from '../../lib/calc.js';
import { ENVELOPE_ORDER, FLOOR_MIN_CRC } from '../../lib/config.js';

export function render(root, state) {
  const data = state.data;
  if (!data) {
    root.innerHTML = emptyState();
    return;
  }

  const month = state.month || currentMonthKey();
  const scheme = envelopeScheme(state.settings?.envelopes);
  const html = [];
  html.push('<h2 class="page-title">Sobres</h2>');
  html.push('<p class="note">One sobre per category (amounts editable in Settings). Each gauge: gastado on the left, sobre total on the right — thousands scale, rounded up. Sobres are frozen virtual stashes tied to the main BCR account.</p>');

  for (const id of ENVELOPE_ORDER) {
    const env = scheme[id];
    if (env.amount) {
      const spent = monthSpend(data.raw, month, env.categories);
      html.push(`<section class="card"><h3>${esc(env.label)}</h3>${gaugeRow(env.label, spent, env.amount, 'total')}<p class="note">${esc(env.note)}</p></section>`);
    } else {
      html.push(`<section class="card"><h3>${esc(env.label)}</h3><p class="note">${esc(env.note)}</p></section>`);
    }
  }

  html.push(`<section class="card"><h3>Floor</h3><p class="note">Keep ${fmtK(FLOOR_MIN_CRC)} (×1,000) in the main BCR account — never touched, never moved into sobres.</p></section>`);

  // Sheet sobres (calculos block A-E) for comparison.
  const sobres = data.calculos?.sobres || [];
  if (sobres.length) {
    const bySobre = new Map();
    for (const s of sobres) {
      if (!bySobre.has(s.sobre)) bySobre.set(s.sobre, []);
      bySobre.get(s.sobre).push(s);
    }
    html.push('<section class="card"><h3>Sheet sobres <span class="muted">(calculos sheet)</span></h3>');
    for (const [sobre, rows] of bySobre) {
      const total = rows.reduce((s, r) => s + (r.mensual || 0), 0);
      html.push(`<h4>${esc(sobre)} <span class="muted">${fmtK(total)}/mo</span></h4>`);
      html.push(rows.map((r) => `<div class="row-main"><span class="muted">${esc(r.descripcion || r.persona)}</span><span class="row-value">${fmtK(r.mensual)}</span></div>`).join(''));
    }
    html.push('<p class="note">The sheet budgets Recibos at ~124,000 (incl. AYA 30,000 + SINPE 20,000) while the sobre above is 70,000. Both are shown on purpose — adjust the sobre amounts in Settings.</p>');
    html.push('</section>');
  }

  root.innerHTML = html.join('');
}
