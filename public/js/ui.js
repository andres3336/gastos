/** Small shared UI helpers for the views. */

import { fmtK, esc } from './format.js';
import { spendStatus } from '../../lib/calc.js';

export function emptyState(message = 'Aún no hay datos. Tocá el botón de actualizar para sincronizar.') {
  return `<section class="card"><p class="empty">${message}</p></section>`;
}

/**
 * Unified single-row gauge (PowerBI style) used by Consumo mensual, the
 * sobres and the Super slices:
 *
 *   RECIBOS   56%   [ ▓▓▓▓▓▓▓▓70▓▓░░░ ]   124
 *
 * Uppercase label, percentage of the budget before the bar, the gastado as
 * a data-label marker INSIDE the bar (pill with the zone color, clamped so
 * it never leaves the bar) and the total at the end — all on one line.
 * Fill color: green ≤50% spent, yellow ≤75%, red approaching the budget.
 * Over budget the percentage exceeds 100 (e.g. `105%`).
 */
export function gaugeRow(label, gastado, presupuesto, elapsed = 1, statusOverride = null) {
  const status = statusOverride || spendStatus(gastado, presupuesto, elapsed);
  const pct = presupuesto ? Math.min(100, Math.max(0, (gastado / presupuesto) * 100)) : 0;
  const pctSpent = presupuesto ? Math.round((gastado / presupuesto) * 100) : null;
  const markerLeft = Math.min(Math.max(pct, 8), 92);
  const idealPct = elapsed !== null && elapsed !== undefined ? Math.min(100, Math.max(0, elapsed * 100)) : null;
  const markerText = gastado > 0 ? fmtK(gastado) : '—';
  return `<div class="gauge-row status-${status.key}">
    <span class="gauge-label">${esc(label)}</span>
    <span class="gauge-pct">${pctSpent !== null ? `${pctSpent}%` : '—'}</span>
    <div class="gauge-bar">
      <div class="gauge-fill" style="width:${pct}%"></div>
      ${idealPct !== null && idealPct > 0 && idealPct < 100 ? `<span class="gauge-ideal" style="left:${idealPct}%"></span>` : ''}
      <span class="gauge-value" style="left:${markerLeft}%">${markerText}</span>
    </div>
    <span class="gauge-total">${presupuesto ? fmtK(presupuesto) : '—'}</span>
  </div>`;
}

/**
 * Binary bill gauge (Recibos del mes): no percentage, no pace tick.
 * Llena = pagado · vacía = pendiente. Data-label = monto pagado (o —),
 * última etiqueta = promedio de los últimos 3 meses (escala ×1,000).
 * `estadoKey`: green (pagado) / yellow (pendiente) / red (atrasado) / na.
 */
export function billGauge(label, pagado, montoPagado, promedio, estadoKey = 'green') {
  const pct = pagado ? 100 : 0;
  const markerLeft = pagado ? 92 : 8;
  const markerText = pagado ? fmtK(montoPagado) : '—';
  return `<div class="gauge-row status-${estadoKey}">
    <span class="gauge-label">${esc(label)}</span>
    <span class="gauge-pct"></span>
    <div class="gauge-bar">
      <div class="gauge-fill" style="width:${pct}%"></div>
      <span class="gauge-value" style="left:${markerLeft}%">${markerText}</span>
    </div>
    <span class="gauge-total">${promedio === null || promedio === undefined ? '—' : fmtK(promedio)}</span>
  </div>`;
}
