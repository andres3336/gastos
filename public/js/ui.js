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
 *   Recibos   70 (56%)   [ ▓▓▓▓▓░░░░ ]
 *
 * Label, gastado with its percentage of the budget in parentheses, and the
 * colored bar — all on one line. The bar fills in the spent-based zone
 * color (green ≤50% spent, yellow ≤75%, red approaching the budget), with
 * the marker dot at the fill tip. Over budget the percentage exceeds 100
 * (e.g. `(105%)`). Numbers are on the thousands scale (×1,000 CRC).
 */
export function gaugeRow(label, gastado, presupuesto) {
  const status = spendStatus(gastado, presupuesto);
  const pct = presupuesto ? Math.min(100, Math.max(0, (gastado / presupuesto) * 100)) : 0;
  const pctSpent = presupuesto ? Math.round((gastado / presupuesto) * 100) : null;
  return `<div class="gauge-row status-${status.key}">
    <span class="gauge-label">${esc(label)}</span>
    <span class="gauge-spent">${fmtK(gastado)}${pctSpent !== null ? ` <span class="gauge-pct">(${pctSpent}%)</span>` : ''}</span>
    <div class="gauge-bar"><div class="gauge-fill" style="width:${pct}%"></div><div class="gauge-dot" style="left:${pct}%"></div></div>
  </div>`;
}
