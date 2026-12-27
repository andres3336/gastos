/**
 * Categorías: one tab for the four consumable categories.
 *
 * - Title line carries the category select and the shared month select
 *   (`‹ [Super ▾] · [Dic 2026 ▾] ›`).
 * - Donut card: budget composition (100% = tope).
 *     · Super: Compras + Restante.
 *     · Comida / Viajes / Extras: every RAW person + Restante.
 *     · Over budget: full ring of spend, legend shows "Excedente +X" in red.
 * - Transacciones: same quincena-collapsible block for every category.
 *     · Super keeps the invoice table and colored group icons/legend.
 *     · Other categories use colored person icons (from the donut palette).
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
  currentQuincena,
  quincenaOpenState,
  sortQuincenas,
  stackedBarHtml,
} from '../ui.js';
import {
  currentMonthKey,
  monthRows,
  categoryDonut,
  weeklyStackedSeries,
  topGroupsWithOthers,
  paliGroupBreakdown,
  paliReceipts,
  humanizeText,
  fmtDateTimeLabel,
  groupByQuincena,
} from '../../lib/calc.js';
import { PERSONA_LABELS } from '../../lib/config.js';

const CATEGORY_KEYS = ['Super', 'Comida', 'Viajes', 'Extras'];
const CATEGORY_SLUGS = { Super: 'super', Comida: 'comida', Viajes: 'viajes', Extras: 'extras' };

/** Active legend filter for the Transacciones table (single selection). */
let activeFilter = null;

/** Raw persona key used by rawPersonBreakdown (trimmed, blank -> "?"). */
function personKey(persona) {
  return String(persona || '').trim() || '?';
}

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

/** "Casa - Multi Escazu" -> "Casa → Multi Escazu" (rutas legibles). */
function routeLabel(descripcion) {
  return humanizeText(String(descripcion || '')).replace(/ - /g, ' → ');
}

/** "21%" / "<1%" (— when there is no total). */
function shareLabel(part, whole) {
  if (!whole) return '—';
  const pct = (part / whole) * 100;
  if (pct > 0 && pct < 1) return '<1%';
  return `${Math.round(pct)}%`;
}

function articlesLabel(count) {
  return `${count} ${count === 1 ? 'artículo' : 'artículos'}`;
}

function receiptTotal(receipt) {
  return receipt.items.reduce((sum, item) => sum + (item.monto || 0), 0);
}

export function render(root, state, ctx) {
  const data = state.data;
  if (!data) {
    root.innerHTML = emptyState();
    return;
  }

  const category = resolveCategory(state.category);
  if (activeFilter && activeFilter.category !== category) activeFilter = null;
  const filter = activeFilter ? activeFilter.key : null;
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
  let rows = category === 'Super' ? [] : monthRows(raw, month, null, [category]);
  const filterLabel = filter
    ? (category === 'Super' ? humanizeText(String(filter).trim() || '?') : personLabel(filter))
    : null;

  const donut = categoryDonut(raw, data.calculos, month, category, { groups });

  const html = [];
  html.push(`<div class="cat-sticky-bar">
    ${legendHtml(donut, category, filter)}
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
  root.querySelectorAll('.cat-legend-item[data-filter]').forEach((item) => {
    item.addEventListener('click', (e) => {
      e.stopPropagation();
      const key = item.dataset.filter;
      if (activeFilter && activeFilter.category === category && activeFilter.key === key) {
        activeFilter = null;
      } else {
        activeFilter = { category, key };
      }
      render(root, state, ctx);
    });
  });
  bindTips(root);
}

/** Sticky legend under the header (single legend for donut + rows). */
function legendHtml(donut, category, filter) {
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
    if (slice.kind === 'spend') {
      const active = filter === slice.key;
      items.push(`<li class="cat-legend-item${active ? ' is-active' : ''}" data-tip="${esc(tip)}" data-filter="${esc(slice.key)}" role="button" aria-pressed="${active ? 'true' : 'false'}">${marker}<span>${esc(label)}</span></li>`);
    } else {
      items.push(`<li class="cat-legend-item" data-tip="${esc(tip)}">${marker}<span>${esc(label)}</span></li>`);
    }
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

/** Hover/click tooltip shared by donut slices, legend items and chart bars. */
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
      if (el.hasAttribute('data-filter')) return;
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

/** Super transactions: invoices by quincena with colored group icons. */
function superTransactionsHtml(receipts, resolveGroup, filterLabel = null) {
  const head = cardHead('Transacciones', { hint: `Cantidad ${receipts.length}` });
  if (!receipts.length) {
    const empty = filterLabel
      ? `Sin transacciones de ${filterLabel} este mes.`
      : 'Sin transacciones este mes.';
    return `<section class="card invoices-card">${head}<p class="note">${esc(empty)}</p></section>`;
  }
  const qOpen = quincenaOpenState(true);
  const qGroups = sortQuincenas(groupByQuincena(receipts), currentQuincena());
  return `<section class="card invoices-card">
    ${head}
    ${qGroups.map((group) => {
      const groupTotal = group.rows.reduce((sum, receipt) => sum + receiptTotal(receipt), 0);
      return `<details class="collapse-group"${qOpen[group.n] ? ' open' : ''}>
        <summary><span>${group.label}</span><strong>${fmtCRC(groupTotal)}</strong></summary>
        ${group.rows.length
          ? group.rows.map((receipt) => invoiceHtml(receipt, resolveGroup)).join('')
          : '<p class="note">Sin transacciones en esta quincena.</p>'}
      </details>`;
    }).join('')}
  </section>`;
}

function invoiceHtml(receipt, resolveGroup) {
  const [datePart, timePart = ''] = fmtDateTimeLabel(receipt.fecha).split(' · ');
  return `<div class="invoice">
    <div class="invoice-head">
      <span class="inv-when"><span class="ct-d">${esc(datePart)}</span><span class="ct-t">${esc(timePart)}</span></span>
      <span class="inv-count">${articlesLabel(receipt.items.length)}</span>
      <strong>${fmtCRC(receiptTotal(receipt))}</strong>
    </div>
    <table class="invoice-table">
      <tbody>
        ${receipt.items.map((item) => {
          const bucket = resolveGroup(item.grupo);
          const label = humanizeText(bucket);
          return `<tr>
            <td class="inv-group" title="${esc(label)}" aria-label="${esc(label)}"><span class="group-icon" aria-hidden="true" style="color:${groupColor(bucket)}">${groupIconSvg(bucket)}</span></td>
            <td class="inv-desc">${esc(humanizeText(item.descripcion))}</td>
            <td class="num">${fmtCRC(item.monto)}</td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>
  </div>`;
}

/** Comida / Viajes / Extras transactions: colored person icons. */
function rowsTransactionsHtml(rows, category, filterLabel = null) {
  const head = cardHead('Transacciones', { hint: `Cantidad ${rows.length}` });
  if (!rows.length) {
    const empty = filterLabel
      ? `Sin transacciones de ${filterLabel} este mes.`
      : 'Sin transacciones este mes.';
    return `<section class="card">${head}<p class="note">${esc(empty)}</p></section>`;
  }
  const qOpen = quincenaOpenState(true);
  const groups = sortQuincenas(groupByQuincena(rows), currentQuincena());
  return `<section class="card">
    ${head}
    ${groups.map((group) => {
      const total = group.rows.reduce((sum, r) => sum + (r.monto || 0), 0);
      return `<details class="collapse-group"${qOpen[group.n] ? ' open' : ''}>
        <summary><span>${group.label}</span><strong>${fmtCRC(total)}</strong></summary>
        ${group.rows.length
          ? rowsTable(group.rows, category)
          : '<p class="note">Sin transacciones en esta quincena.</p>'}
      </details>`;
    }).join('')}
  </section>`;
}

/** Table rows: colored person icon · fecha/hora · main + subline · monto. */
function rowsTable(rows, category) {
  return `<table class="cal-table"><tbody>${rows.map((r) => {
    const [datePart, timePart = ''] = fmtDateTimeLabel(r.fecha).split(' · ');
    const main = category === 'Viajes'
      ? (routeLabel(r.descripcion) || '—')
      : (humanizeText(r.comercio) || '—');
    const sub = category === 'Viajes'
      ? [personLabel(r.persona), humanizeText(r.comercio)].filter(Boolean).join(' · ')
      : [personLabel(r.persona), humanizeText(r.descripcion)].filter(Boolean).join(' · ');
    return `<tr>
      <td class="ct-icon"><span class="cat-icon" style="color:${personColor(r.persona)}">${personIconSvg(r.persona)}</span></td>
      <td class="ct-fecha"><span class="ct-d">${esc(datePart)}</span><span class="ct-t">${esc(timePart)}</span></td>
      <td class="ct-detalle"><span class="trip-route" title="${esc(main)}">${esc(main)}</span><span class="trip-sub" title="${esc(sub)}">${esc(sub)}</span></td>
      <td class="ct-monto">${fmtCRC(r.monto)}</td>
    </tr>`;
  }).join('')}</tbody></table>`;
}
