/** Small shared UI helpers for the views. */

import { fmtK, esc } from './format.js';
import { spendStatus } from '../../lib/calc.js';

export function emptyState(message = 'Aún no hay datos. Tocá el botón de actualizar para sincronizar.') {
  return `<section class="card"><p class="empty">${message}</p></section>`;
}

/**
 * Unified single-row gauge used by Consumo mensual, the sobres and the
 * Super slices:
 *
 *   Label   gastado   restante   [ ▓▓▓▓▓░░░░ ]   total
 *
 * All on one line: restante sits next to the gastado (negative and red when
 * over budget), the bar fills in the spent-based zone color (green ≤50%
 * spent, yellow ≤75%, red approaching the budget), and the total is the
 * budget itself (sheet Tope for Consumo mensual, sobre amount for sobres,
 * slice rule for slices). Numbers are on the thousands scale (×1,000 CRC).
 */
export function gaugeRow(label, gastado, presupuesto) {
  const status = spendStatus(gastado, presupuesto);
  const pct = presupuesto ? Math.min(100, Math.max(0, (gastado / presupuesto) * 100)) : 0;
  const restante = presupuesto ? presupuesto - gastado : null;
  const overClass = restante !== null && restante < 0 ? ' over' : '';
  return `<div class="gauge-row status-${status.key}">
    <span class="gauge-label">${esc(label)}</span>
    <span class="gauge-spent">${fmtK(gastado)}</span>
    <span class="gauge-restante${overClass}">${restante === null ? '—' : fmtK(restante)}</span>
    <div class="gauge-bar"><div class="gauge-fill" style="width:${pct}%"></div><div class="gauge-dot" style="left:${pct}%"></div></div>
    <span class="gauge-total">${presupuesto ? fmtK(presupuesto) : '—'}</span>
  </div>`;
}
