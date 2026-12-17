/** Small shared UI helpers for the views. */

import { fmtK, esc } from './format.js';
import { spendStatus } from '../../lib/calc.js';

export function emptyState(message = 'No data yet. Tap the refresh button to sync.') {
  return `<section class="card"><p class="empty">${message}</p></section>`;
}

/**
 * Unified single-row gauge used by Consumo mensual, the sobres and the
 * Super slices:
 *
 *   Label   gastado   [ ▓▓▓▓▓░░░░ ]   total
 *
 * All on one line. The bar fills in the spent-based zone color (green
 * ≤50% spent, yellow ≤75%, red approaching the budget), with the marker
 * dot at the fill tip. Numbers are on the thousands scale (×1,000 CRC).
 */
export function gaugeRow(label, gastado, presupuesto) {
  const status = spendStatus(gastado, presupuesto);
  const pct = presupuesto ? Math.min(100, Math.max(0, (gastado / presupuesto) * 100)) : 0;
  return `<div class="gauge-row status-${status.key}">
    <span class="gauge-label">${esc(label)}</span>
    <span class="gauge-spent">${fmtK(gastado)}</span>
    <div class="gauge-bar"><div class="gauge-fill" style="width:${pct}%"></div><div class="gauge-dot" style="left:${pct}%"></div></div>
    <span class="gauge-total">${presupuesto ? fmtK(presupuesto) : '—'}</span>
  </div>`;
}
