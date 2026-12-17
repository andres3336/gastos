/** Small shared UI helpers for the views. */

import { fmtK, esc } from './format.js';
import { spendStatus } from '../../lib/calc.js';

export function emptyState(message = 'No data yet. Tap the refresh button to sync.') {
  return `<section class="card"><p class="empty">${message}</p></section>`;
}

/**
 * Unified gauge row used by the semaphore, the sobres and the Super slices:
 * label + "Gastado / Presupuesto" in thousands + a spent-based colored dot
 * on a track + a "left"/"over" badge.
 */
export function gaugeRow(label, gastado, presupuesto) {
  const status = spendStatus(gastado, presupuesto);
  const pct = presupuesto ? Math.min(100, Math.max(0, (gastado / presupuesto) * 100)) : 0;
  const badge = presupuesto
    ? (gastado > presupuesto
        ? `<span class="badge badge-over">${fmtK(gastado - presupuesto)} over</span>`
        : `<span class="badge badge-under">${fmtK(presupuesto - gastado)} left</span>`)
    : '';
  return `<div class="row status-${status.key}">
    <div class="row-main"><span class="row-label">${esc(label)}</span>
    <span class="row-value">${fmtK(gastado)} <span class="muted">/ ${fmtK(presupuesto)}</span> ${badge}</span></div>
    <div class="gauge"><div class="gauge-track"></div><div class="gauge-dot" style="left:${pct}%"></div></div>
  </div>`;
}
