/** Small shared UI helpers for the views. */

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

import { fmtK, fmtCRC, fmtRestanteK, esc } from './format.js';
import {
  spendStatus,
  fmtMonthLabel,
  prevMonth,
  nextMonth,
  currentMonthKey,
  monthKeysInData,
  budgetTone,
  monthDelta,
} from '../../lib/calc.js';

export function emptyState(message = 'Aún no hay datos. Tocá el botón de actualizar para sincronizar.') {
  return `<section class="card"><p class="empty">${message}</p></section>`;
}

/**
 * Shared card header. Sticky below the app header on every tab so the card
 * title (and any chips/legend passed in `extra`) stays visible while its
 * content scrolls. `tools` is raw HTML for interactive controls; `hint` is a
 * plain-text right-side label. `extra` is rendered below the title row but
 * inside the same sticky block (e.g. the invoice group legend).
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
 * Default open state of the two quincena groups, shared by Calendario and
 * Super: in the current month the current quincena starts open; in past
 * months both start collapsed.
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

/**
 * Shared month navigation (‹ Pestaña · Mes ›) used by Calendario and Super.
 * `prefix` (optional) is prepended, e.g. "Super · Dic 2026".
 * When `months` (sorted "YYYY-MM" keys) is given, the title becomes a native
 * select so any month in the data is directly reachable, not only via arrows.
 */
export function monthNav(month, { canPrev = false, canNext = false, prefix = '', months = null } = {}) {
  const prefixHtml = prefix ? `${esc(prefix)} · ` : '';
  const title = Array.isArray(months) && months.length
    ? `<select class="month-select" id="month-select" aria-label="Elegir mes" title="Cambiar mes">
        ${months.map((m) => `<option value="${esc(m)}"${m === month ? ' selected' : ''}>${esc(fmtMonthLabel(m))}</option>`).join('')}
      </select>`
    : esc(fmtMonthLabel(month));
  return `<div class="month-nav">
    <button class="icon-btn small" id="month-prev" aria-label="Mes anterior" ${canPrev ? '' : 'disabled'}>‹</button>
    <h2 class="page-title month-title">${prefixHtml}${title}</h2>
    <button class="icon-btn small" id="month-next" aria-label="Mes siguiente" ${canNext ? '' : 'disabled'}>›</button>
  </div>`;
}

/**
 * Shared month state for the navigable tabs (Calendario, Super):
 * sorted months present in the data, plus the selected month and arrow limits.
 * The selected month is always included so the title and the select agree even
 * when that month has no rows.
 */
export function monthNavigator(rows, month = currentMonthKey()) {
  const selected = month || currentMonthKey();
  const months = monthKeysInData(rows);
  if (!months.includes(selected)) {
    months.push(selected);
    months.sort();
  }
  const first = months[0] || null;
  const last = months[months.length - 1] || null;
  const current = currentMonthKey();
  return {
    month: selected,
    months,
    isCurrent: selected === current,
    canPrev: Boolean(first) && selected > first,
    canNext: Boolean(last) && selected < current && selected < last,
  };
}

/** Bind the shared month arrows and dropdown to the view context. */
export function bindMonthNav(root, ctx, { month, canPrev = false, canNext = false } = {}) {
  root.querySelector('#month-prev')?.addEventListener('click', () => {
    if (canPrev) ctx?.setMonth(prevMonth(month));
  });
  root.querySelector('#month-next')?.addEventListener('click', () => {
    if (canNext) ctx?.setMonth(nextMonth(month));
  });
  root.querySelector('#month-select')?.addEventListener('change', (e) => {
    const next = e.target.value;
    if (next && next !== month) ctx?.setMonth(next);
  });
}

/**
 * Shared budget hero (Mes and Super). Same source (calculos.semaforo + the
 * month's spend), same format (thousands) and same restante/tone logic.
 */
export function budgetHero({
  title = 'Consumo',
  hint = 'Restante',
  periodLabel,
  spent,
  budget,
  previousSpent = null,
  attentionHtml = '',
} = {}) {
  const total = Number(budget) || 0;
  const value = Number(spent) || 0;
  const pct = total > 0 ? Math.min(100, Math.max(0, (value / total) * 100)) : 0;
  const tone = budgetTone(value, total);
  const remaining = total > 0 ? total - value : null;
  const remainingOver = remaining !== null && remaining < 0;
  const remainingValue = remaining === null ? '—' : fmtRestanteK(remaining);
  const remainingAria = remaining === null
    ? 'sin restante'
    : remaining < 0 ? `excedido ${fmtCRC(-remaining)}` : `faltan ${fmtCRC(remaining)}`;
  const delta = previousSpent !== null && previousSpent !== undefined && previousSpent > 0
    ? monthDelta(value, previousSpent)
    : null;
  const deltaText = delta === null ? '—' : `${delta > 0 ? '+' : ''}${delta}%`;
  const deltaClass = delta === null ? '' : delta > 0 ? 'is-up' : delta < 0 ? 'is-down' : '';
  return `<section class="card budget-hero">
    ${cardHead(title, { hint })}
    <div class="budget-row-head">
      <span class="budget-label">${esc(periodLabel || '')}</span>
      <span class="budget-nums"><strong>${fmtK(value)}</strong> / ${total ? fmtK(total) : '—'}</span>
      <span class="budget-restante${remainingOver ? ' is-over' : ''}" aria-label="${esc(remainingAria)}">${remainingValue}</span>
    </div>
    <div class="budget-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}" aria-label="Consumo: ${fmtCRC(value)} de ${total ? fmtCRC(total) : 'sin Tope'}; ${remainingAria}">
      <div class="budget-fill is-${tone}" style="width:${pct}%"></div>
    </div>
    <div class="budget-legend">
      <span class="budget-delta ${deltaClass}">${deltaText} <span class="budget-muted">vs mes pasado</span></span>
    </div>
    ${attentionHtml}
  </section>`;
}

/**
 * Unified single-row gauge (PowerBI style) used by Consumo and the sobres:
 *
 *   RECIBOS   56%   [ ▓▓▓▓▓▓▓▓70▓▓░░░ ]   124
 *
 * Uppercase label, percentage of the budget before the bar, the gastado as
 * a data-label marker INSIDE the bar (pill with the zone color, clamped so
 * it never leaves the bar) and the total at the end — all on one line.
 * Fill color: green ≤50% spent, yellow ≤75%, red approaching the budget.
 * Over budget the percentage exceeds 100 (e.g. `105%`).
 *
 * `options` is optional: `{ className, title, labelLines, icon }` adds a
 * variant class to the row, a tooltip on the (possibly truncated) label, an
 * optional multi-line label (first line normal, following lines muted) and
 * an inline SVG icon after the label.
 */
export function gaugeRow(label, gastado, presupuesto, elapsed = 1, statusOverride = null, previous = null, options = {}) {
  const { className = '', title = null, labelLines = null, icon = null } = options || {};
  const status = statusOverride || spendStatus(gastado, presupuesto, elapsed);
  const pct = presupuesto ? Math.min(100, Math.max(0, (gastado / presupuesto) * 100)) : 0;
  const pctSpent = presupuesto ? Math.round((gastado / presupuesto) * 100) : null;
  const markerLeft = Math.min(Math.max(pct, 8), 92);
  const idealPct = elapsed !== null && elapsed !== undefined ? Math.min(100, Math.max(0, elapsed * 100)) : null;
  const prevPct = (previous !== null && previous !== undefined && previous > 0 && presupuesto)
    ? Math.min(100, Math.max(0, (previous / presupuesto) * 100))
    : null;
  const markerText = gastado > 0 ? fmtK(gastado) : '—';
  const labelHtml = Array.isArray(labelLines) && labelLines.length
    ? labelLines.map((line, i) => `<span class="gauge-label-line${i > 0 ? ' is-sub' : ''}">${esc(line)}</span>`).join('')
    : esc(label);
  const iconHtml = icon ? `<span class="gauge-icon" aria-hidden="true">${icon}</span>` : '';
  return `<div class="gauge-row status-${status.key}${className ? ` ${className}` : ''}">
    <span class="gauge-label"${title ? ` title="${esc(title)}"` : ''}>${labelHtml}${iconHtml}</span>
    <span class="gauge-pct">${pctSpent !== null ? `${pctSpent}%` : '—'}</span>
    <div class="gauge-bar">
      <div class="gauge-fill" style="width:${pct}%"></div>
      ${prevPct !== null ? `<span class="gauge-prev" style="width:${prevPct}%" title="Mes anterior: ${fmtK(previous)}"></span>` : ''}
      ${idealPct !== null && idealPct > 0 && idealPct < 100 ? `<span class="gauge-ideal" style="left:${idealPct}%"></span>` : ''}
      <span class="gauge-value" style="left:${markerLeft}%">${markerText}</span>
    </div>
    <span class="gauge-total">${presupuesto ? fmtK(presupuesto) : '—'}</span>
  </div>`;
}


