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
  html.push('<p class="note">Un sobre por categoría (montos editables en Ajustes). En cada barra: gastado a la izquierda, total del sobre a la derecha — escala de miles, redondeada hacia arriba. Los sobres son chanchitos virtuales congelados, atados a la cuenta principal del BCR.</p>');

  for (const id of ENVELOPE_ORDER) {
    const env = scheme[id];
    if (env.amount) {
      const spent = monthSpend(data.raw, month, env.categories);
      html.push(`<section class="card">${gaugeRow(env.label, spent, env.amount)}<p class="note">${esc(env.note)}</p></section>`);
    } else {
      html.push(`<section class="card"><h3>${esc(env.label)}</h3><p class="note">${esc(env.note)}</p></section>`);
    }
  }

  html.push(`<section class="card"><h3>Piso</h3><p class="note">Mantené ${fmtK(FLOOR_MIN_CRC)} (×1,000) en la cuenta principal del BCR — nunca se toca, nunca se mueve a los sobres.</p></section>`);

  // Sheet sobres (calculos block A-E) for comparison.
  const sobres = data.calculos?.sobres || [];
  if (sobres.length) {
    const bySobre = new Map();
    for (const s of sobres) {
      if (!bySobre.has(s.sobre)) bySobre.set(s.sobre, []);
      bySobre.get(s.sobre).push(s);
    }
    html.push('<section class="card"><h3>Sobres del sheet <span class="muted">(hoja calculos)</span></h3>');
    for (const [sobre, rows] of bySobre) {
      const total = rows.reduce((s, r) => s + (r.mensual || 0), 0);
      html.push(`<h4>${esc(sobre)} <span class="muted">${fmtK(total)}/mes</span></h4>`);
      html.push(rows.map((r) => `<div class="row-main"><span class="muted">${esc(r.descripcion || r.persona)}</span><span class="row-value">${fmtK(r.mensual)}</span></div>`).join(''));
    }
    html.push('<p class="note">El sheet presupuesta Recibos en ~124,000 (incl. AYA 30,000 + SINPE 20,000) mientras el sobre de arriba es 70,000. Se muestran ambos a propósito — ajustá los montos en Ajustes.</p>');
    html.push('</section>');
  }

  root.innerHTML = html.join('');
}
