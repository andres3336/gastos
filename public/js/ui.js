/** Small shared UI helpers for the views. */

import { fmtCRC, esc } from './format.js';
import { spendStatus } from '../../lib/calc.js';

export function emptyState(message = 'No data yet. Tap the refresh button to sync.') {
  return `<section class="card"><p class="empty">${message}</p></section>`;
}

/**
 * Unified gauge row used by the semaphore, the sobres and the Super slices.
 * Game-loading-bar layout: label on top, gastado left of the bar, restante
 * right of the bar (exact CRC). The bar fills in the spent-based zone color
 * (green ≤50% spent, yellow ≤75%, red approaching the budget), with the
 * marker dot at the fill tip. Over budget shows a negative restante.
 */
export function gaugeRow(label, gastado, presupuesto) {
  const status = spendStatus(gastado, presupuesto);
  const pct = presupuesto ? Math.min(100, Math.max(0, (gastado / presupuesto) * 100)) : 0;
  const restante = presupuesto ? presupuesto - gastado : null;
  return `<div class="gauge-row status-${status.key}">
    <div class="gauge-label">${esc(label)}</div>
    <div class="gauge-line">
      <span class="gauge-num">${fmtCRC(gastado)}</span>
      <div class="gauge-bar"><div class="gauge-fill" style="width:${pct}%"></div><div class="gauge-dot" style="left:${pct}%"></div></div>
      <span class="gauge-num">${restante === null ? '—' : fmtCRC(restante)}</span>
    </div>
  </div>`;
}
