/** Small shared UI helpers for the remaining views. */

import { fmtK, esc } from './format.js';

/**
 * Compact 100% stacked horizontal bar (or simple horizontal bars when any
 * slice is under 8% so tiny percentages do not get crammed).
 * `slices`: [{ label, total, color, tip? }], `base`: denominator.
 */
export function stackedBarHtml(slices, base, { ariaLabel = '', emptyLabel = 'Sin datos.', forceStack = false } = {}) {
  const visible = (slices || []).filter((s) => s && s.total > 0);
  const totalBase = Number(base) || 0;
  if (!totalBase || !visible.length) return `<p class="note">${esc(emptyLabel)}</p>`;
  const pctOf = (value) => (value / totalBase) * 100;
  const pctLabel = (pct) => (pct > 0 && pct < 1 ? '<1%' : `${Math.round(pct)}%`);
  const valueLabel = (s) => s.valueLabel || fmtK(s.total);
  const tipFor = (s) => s.tip || `${s.label} · ${pctLabel(pctOf(s.total))}`;
  const tiny = !forceStack && visible.some((s) => pctOf(s.total) < 8);
  if (tiny) {
    const ordered = [...visible].sort((a, b) => b.total - a.total);
    return `<ul class="stack-hbars"${ariaLabel ? ` aria-label="${esc(ariaLabel)}"` : ''}>
      ${ordered.map((s) => {
        const pct = pctOf(s.total);
        const tip = tipFor(s);
        return `<li class="stack-hbar-row" data-tip="${esc(tip)}" title="${esc(tip)}">
          <span class="stack-hbar-label"><span class="stack-dot" style="background:${s.color}"></span>${esc(s.label)}</span>
          <span class="stack-hbar-track"><span style="width:${Math.max(1, Math.min(100, pct)).toFixed(1)}%;background:${s.color}"></span></span>
          <span class="stack-hbar-pct">${valueLabel(s)}</span>
        </li>`;
      }).join('')}
    </ul>`;
  }
  return `<div class="stack-bar" role="img" aria-label="${esc(ariaLabel)}">
    ${visible.map((s) => {
      const pct = pctOf(s.total);
      const tip = tipFor(s);
      return `<span class="stack-seg" style="width:${pct.toFixed(2)}%;background:${s.color}" data-tip="${esc(tip)}" title="${esc(tip)}">${pct >= 8 ? `<span class="stack-seg-label">${valueLabel(s)}</span>` : ''}</span>`;
    }).join('')}
  </div>`;
}

export function emptyState(message = 'Aún no hay datos. Tocá el botón de actualizar para sincronizar.') {
  return `<section class="card"><p class="empty">${message}</p></section>`;
}

/**
 * Shared card header. Sticky below the app header on every card so the title
 * (and any chips/legend passed in `extra`) stays visible while the content
 * scrolls. `tools` is raw HTML for interactive controls; `hint` is a
 * plain-text right-side label.
 */
export function cardHead(title, { hint = '', tools = '', extra = '' } = {}) {
  const right = tools || (hint ? `<span class="card-hint">${esc(hint)}</span>` : '');
  return `<div class="card-sticky-head">
    <div class="card-head"><h3>${esc(title)}</h3>${right}</div>
    ${extra}
  </div>`;
}

/** Current quincena number for a day of month (1–15 = 1, 16–end = 2). */
export function currentQuincena(day = new Date().getDate()) {
  return day <= 15 ? 1 : 2;
}

/**
 * Quincena groups start open only in the current month, and only the quincena
 * currently in progress.
 */
export function quincenaOpenState(isCurrent, day = new Date().getDate()) {
  const current = currentQuincena(day);
  return isCurrent
    ? { 1: current === 1, 2: current === 2 }
    : { 1: false, 2: false };
}

/** Put the current quincena first in every month (stable for the other). */
export function sortQuincenas(groups, currentQ) {
  return [...groups].sort((a, b) => (b.n === currentQ) - (a.n === currentQ));
}
