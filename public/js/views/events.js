/**
 * Events: the expense log grouped by day and split into outings.
 * An outing starts on a trip leaving home ("Casa - X") and ends on the trip
 * back ("X - Casa"); everything between belongs to that outing.
 */

import { fmtCRC, esc } from '../format.js';
import { emptyState } from '../ui.js';
import { buildEvents, fmtDayLabel, fmtTimeLabel } from '../../lib/calc.js';
import { CATEGORIES } from '../../lib/config.js';

export function render(root, state) {
  const data = state.data;
  if (!data) {
    root.innerHTML = emptyState();
    return;
  }

  const days = buildEvents(data.raw, { maxDays: state.settings?.maxDays || 45 });
  const html = [];
  html.push('<h2 class="page-title">Eventos</h2>');
  html.push('<p class="note">Cada día se divide en salidas: empiezan con el viaje de ida desde casa y terminan con el viaje de vuelta.</p>');
  if (!days.length) html.push(emptyState('No hay movimientos.'));

  for (const day of days) {
    html.push(`<section class="card"><div class="day-head"><h3>${esc(fmtDayLabel(day.day))}</h3><strong>${fmtCRC(day.total)}</strong></div>`);
    for (const outing of day.outings) {
      const outingTotal = outing.entries.reduce((s, e) => s + (e.monto || 0), 0);
      html.push(`<div class="outing"><h4>${esc(outing.label)} <span class="muted">${fmtCRC(outingTotal)}</span></h4><ul class="entry-list">`);
      for (const e of outing.entries) {
        const meta = CATEGORIES[e.categoria] || {};
        const where = e.comercio || e.descripcion;
        html.push(`<li>
          <span class="chip" style="border-color:${meta.color}">${esc(meta.label || e.categoria)}</span>
          <div class="entry-main"><span class="muted">${esc(fmtTimeLabel(e.fecha))}</span> ${esc(where)}${e.descripcion && e.comercio ? ` <span class="muted">— ${esc(e.descripcion)}</span>` : ''}</div>
          <strong>${fmtCRC(e.monto)}</strong>
        </li>`);
      }
      html.push('</ul></div>');
    }
    html.push('</section>');
  }

  root.innerHTML = html.join('');
}
