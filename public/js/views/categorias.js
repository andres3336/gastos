/**
 * Categorías: view for the four consumable category hashes.
 *
 * - Sticky legend: category composition (100% = tope).
 *     · Super: comercio + Restante.
 *     · Comida / Viajes / Extras: every RAW person + Restante.
 *     · Over budget: legend shows "Excedente +X" in red.
 * - Balance: compact 100% stacked bar.
 * - Semanal: compact weekly stacked bars.
 */

import { fmtK, fmtCRC, esc } from '../format.js';
import {
  groupIconSvg,
  groupColor,
  personIconSvg,
  personColor,
} from '../icons.js';
import {
  emptyState,
  cardHead,
  stackedBarHtml,
} from '../ui.js';
import {
  currentMonthKey,
  monthRows,
  categoryDonut,
  weeklyStackedSeries,
  topGroupsWithOthers,
  paliGroupBreakdown,
  humanizeText,
} from '../../lib/calc.js';
import { PERSONA_LABELS } from '../../lib/config.js';

const CATEGORY_KEYS = ['Super', 'Comida', 'Viajes', 'Extras'];
const CATEGORY_SLUGS = { Super: 'super', Comida: 'comida', Viajes: 'viajes', Extras: 'extras' };

function resolveCategory(value) {
  const wanted = String(value || '').trim().toLowerCase();
  return CATEGORY_KEYS.find((key) => CATEGORY_SLUGS[key] === wanted) || 'Super';
}

/** Label for a raw persona/motive: PERSONA_LABELS, humanized, or "?". */
function personLabel(persona) {
  const raw = String(persona || '').trim();
  if (raw === 'Medico') return 'Médico';
  return PERSONA_LABELS[raw] || humanizeText(raw) || '?';
}

/** "21%" / "<1%" (— when there is no total). */
function shareLabel(part, whole) {
  if (!whole) return '—';
  const pct = (part / whole) * 100;
  if (pct > 0 && pct < 1) return '<1%';
  return `${Math.round(pct)}%`;
}

export function render(root, state) {
  const data = state.data;
  if (!data) {
    root.innerHTML = emptyState();
    return;
  }

  const category = resolveCategory(state.category);
  const raw = data.raw || [];
  const pali = data.pali || [];
  const month = currentMonthKey();
  const monthItems = category === 'Super'
    ? pali.filter((p) => p.fecha && p.fecha.startsWith(`${month}-`))
    : [];
  const groups = category === 'Super'
    ? topGroupsWithOthers(paliGroupBreakdown(monthItems), 5)
    : [];
  const topGroupKeys = new Set(
    groups.filter((g) => g.grupo !== 'Otros').map((g) => g.grupo)
  );
  const resolveGroup = (grupo) => {
    const key = String(grupo || '').trim() || '?';
    return topGroupKeys.has(key) ? key : 'Otros';
  };
  const rows = category === 'Super' ? [] : monthRows(raw, month, null, [category]);
  const donut = categoryDonut(raw, data.calculos, month, category, { groups });

  const html = [];
  html.push(`<div class="cat-sticky-bar">
    ${legendHtml(donut, category)}
  </div>`);
  const weekly = category === 'Super'
    ? weeklyStackedSeries(
      monthItems.map((item) => ({ ...item, grupo: resolveGroup(item.grupo) })),
      month,
      'grupo'
    )
    : weeklyStackedSeries(rows, month, 'persona');
  html.push(`<div class="cat-grid">
    ${donutCardHtml(donut, category)}
    ${weeklyCardHtml(weekly, category)}
  </div>`);
  html.push('<div class="cat-tip" hidden></div>');

  root.innerHTML = html.join('');
  bindTips(root);
}

/** Sticky legend under the header (single legend for the two cards). */
function legendHtml(donut, category) {
  const items = [];
  for (const slice of donut.slices) {
    const label = category === 'Super' || slice.kind === 'restante'
      ? slice.label
      : personLabel(slice.key);
    const color = slice.kind === 'restante'
      ? 'var(--cat-restante)'
      : category === 'Super' ? groupColor(slice.key) : personColor(slice.key);
    const tip = `${label} · ${shareLabel(slice.total, donut.base)}`;
    let marker;
    if (slice.kind === 'restante') {
      marker = `<span class="cat-donut-dot" style="background:${color}"></span>`;
    } else if (category === 'Super') {
      marker = `<span class="group-icon" aria-hidden="true" style="color:${color}">${groupIconSvg(slice.key)}</span>`;
    } else {
      marker = `<span class="group-icon" aria-hidden="true" style="color:${color}">${personIconSvg(slice.key)}</span>`;
    }
    items.push(`<li class="cat-legend-item" data-tip="${esc(tip)}">${marker}<span>${esc(label)}</span></li>`);
  }
  if (donut.over && donut.excedente > 0) {
    items.push(`<li class="cat-legend-item is-over">
      <span class="cat-donut-dot" style="background:var(--red)"></span>
      <span>Excedente +${fmtK(donut.excedente)}</span>
    </li>`);
  }
  if (!items.length) return '';
  return `<ul class="cat-legend">${items.join('')}</ul>`;
}

/** Hover/click tooltip shared by balance segments and weekly bars. */
function bindTips(root) {
  const tip = root.querySelector('.cat-tip');
  if (!tip) return;
  let pinned = null;
  const show = (el, x, y) => {
    const text = el.getAttribute('data-tip');
    if (!text) return;
    tip.textContent = text;
    tip.hidden = false;
    if (x !== null && y !== null) {
      tip.style.left = `${Math.min(Math.max(x, 40), window.innerWidth - 40)}px`;
      tip.style.top = `${y}px`;
    } else {
      const rect = el.getBoundingClientRect();
      tip.style.left = `${rect.left + rect.width / 2}px`;
      tip.style.top = `${rect.top}px`;
    }
  };
  const clearPinned = () => {
    if (pinned) pinned.classList.remove('is-pinned');
    pinned = null;
  };
  root.querySelectorAll('[data-tip]').forEach((el) => {
    el.addEventListener('mouseenter', (e) => show(el, e.clientX, e.clientY));
    el.addEventListener('mousemove', (e) => { if (!pinned) show(el, e.clientX, e.clientY); });
    el.addEventListener('mouseleave', () => { if (!pinned) tip.hidden = true; });
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      if (pinned === el) {
        clearPinned();
        tip.hidden = true;
        return;
      }
      clearPinned();
      pinned = el;
      el.classList.add('is-pinned');
      show(el, null, null);
    });
  });
  if (root._catTipDocClick) document.removeEventListener('click', root._catTipDocClick);
  root._catTipDocClick = () => {
    clearPinned();
    tip.hidden = true;
  };
  document.addEventListener('click', root._catTipDocClick);
}

/** Compact horizontal weekly stacked bars (weeks on Y, thousands on X). */
function weeklyCardHtml(series, category) {
  const W = 170;
  const H = 150;
  const left = 34;
  const right = 22;
  const top = 8;
  const bottom = 16;
  const plotW = W - left - right;
  const plotH = H - top - bottom;
  const slot = plotH / 4;
  const barH = Math.min(20, slot - 10);
  const maxTotal = series.weeks.reduce((max, w) => Math.max(max, w.total), 0);
  const maxK = maxTotal / 1000;
  const stepK = niceStep(maxK / 3 || 1);
  const ceilK = Math.max(stepK, Math.ceil(maxK / stepK) * stepK);
  const scaleX = (value) => left + plotW * ((value / 1000) / ceilK);

  const gridParts = [];
  for (let tick = 0; tick <= ceilK + 1e-9; tick += stepK) {
    const x = scaleX(tick * 1000);
    gridParts.push(`<line class="cat-chart-grid" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${top}" y2="${H - bottom}" />`);
    gridParts.push(`<text class="cat-chart-tick" x="${x.toFixed(1)}" y="${H - 4}" text-anchor="middle">${Number(tick.toFixed(1))}</text>`);
  }

  const bars = [];
  const yLabels = [];
  const valueLabels = [];
  series.weeks.forEach((week, i) => {
    const y = top + i * slot + (slot - barH) / 2;
    let cum = 0;
    for (const seg of week.segments) {
      const w = plotW * ((seg.total / 1000) / ceilK);
      if (w <= 0) continue;
      const x = scaleX(cum);
      const color = category === 'Super' ? groupColor(seg.key) : personColor(seg.key);
      const label = category === 'Super'
        ? humanizeText(String(seg.key || '?').trim() || '?')
        : personLabel(seg.key);
      const tip = `${week.label} · ${label} · ${fmtCRC(seg.total)}`;
      bars.push(`<rect class="cat-chart-bar" x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w.toFixed(2)}" height="${barH.toFixed(2)}" fill="${color}" data-tip="${esc(tip)}" />`);
      cum += seg.total;
    }
    yLabels.push(`<text class="cat-chart-day" x="${left - 4}" y="${(y + barH / 2 + 3.5).toFixed(1)}" text-anchor="end">${week.label}</text>`);
    if (week.total > 0) {
      const endX = scaleX(week.total);
      valueLabels.push(`<text class="cat-chart-value" x="${(endX + 3).toFixed(1)}" y="${(y + barH / 2 + 3.5).toFixed(1)}">${fmtK(week.total)}</text>`);
    }
  });

  return `<section class="card cat-chart-card">
    ${cardHead('Semanal')}
    <svg class="cat-chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gasto semanal en miles">
      ${gridParts.join('')}
      ${bars.join('')}
      ${yLabels.join('')}
      ${valueLabels.join('')}
    </svg>
  </section>`;
}

/** Nice tick step (1, 2 or 5 × 10^n). */
function niceStep(raw) {
  if (!(raw > 0)) return 1;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const f = raw / pow;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
  return nice * pow;
}

/** Balance card: compact 100% stacked bar (or horizontal bars if slices are tiny). */
function donutCardHtml(donut, category) {
  const colorFor = (slice) => {
    if (slice.kind === 'restante') return 'var(--cat-restante)';
    if (category === 'Super') return groupColor(slice.key);
    return personColor(slice.key);
  };
  const labelFor = (slice) => (
    slice.kind === 'restante' || category === 'Super'
      ? slice.label
      : personLabel(slice.key)
  );
  const slices = donut.slices.map((slice) => {
    const label = labelFor(slice);
    const color = colorFor(slice);
    const pct = shareLabel(slice.total, donut.base);
    return {
      label,
      total: slice.total,
      color,
      tip: `${label} · ${pct} · ${fmtCRC(slice.total)}`,
    };
  });
  const centerTotal = donut.tope > 0 ? fmtK(donut.tope) : '—';
  const centerPct = donut.pct === null ? '—' : `${donut.pct}%`;
  return `<section class="card cat-donut-card cat-balance-card">
    ${cardHead(category, { hint: `${fmtK(donut.gastado)} / ${centerTotal} · ${centerPct}` })}
    ${stackedBarHtml(slices, donut.base, {
      ariaLabel: `Consumo de ${category}: ${fmtCRC(donut.gastado)} de ${donut.tope ? fmtCRC(donut.tope) : 'sin tope'}`,
      emptyLabel: 'Sin consumo este mes.',
    })}
  </section>`;
}
