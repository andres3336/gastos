/**
 * Categories: monthly trend chart plus one stat card per category with the
 * patterns called out in gastos.md (bill cushions, leak months, food/travel
 * splits, big extras).
 */

import { fmtCRC, esc } from '../format.js';
import { emptyState } from '../ui.js';
import { loadChart, themeColors } from '../charts.js';
import {
  currentMonthKey,
  monthSpend,
  groupByMonth,
  averageLastMonths,
  monthTotalsByCategory,
  findLeakMonths,
  billsMonthlyAverage,
  monthSpendBySlice,
  prevMonth,
  monthDelta,
  fmtMonthLabel,
  fmtDateLabel,
} from '../../lib/calc.js';
import { CATEGORIES, CATEGORY_ORDER, PERSONA_LABELS } from '../../lib/config.js';

let chart = null;

export function render(root, state) {
  const data = state.data;
  if (!data) {
    root.innerHTML = emptyState();
    return;
  }
  const raw = data.raw;
  const month = state.month || currentMonthKey();
  const html = [];

  html.push('<h2 class="page-title">Categories</h2>');
  html.push('<section class="card"><h3>Monthly totals</h3><div class="chart-box"><canvas id="categories-chart"></canvas></div></section>');

  for (const cat of CATEGORY_ORDER) {
    const meta = CATEGORIES[cat];
    const series = groupByMonth(raw, cat);
    const spent = monthSpend(raw, month, [cat]);
    const spentPrev = monthSpend(raw, prevMonth(month), [cat]);
    const avg = averageLastMonths(series, 6);
    const delta = monthDelta(spent, spentPrev);
    const deltaHtml = delta !== null && spentPrev > 0
      ? `<span class="delta ${delta > 0 ? 'delta-up' : 'delta-down'}">${delta > 0 ? '+' : ''}${delta}% vs ${esc(fmtMonthLabel(prevMonth(month)))}</span>`
      : '';
    html.push(`<section class="card"><h3><span class="dot" style="background:${meta.color}"></span>${esc(meta.label)} <span class="muted">${esc(cat)}</span></h3>`);
    html.push(`<div class="kpi"><div class="kpi-card"><span class="kpi-label">This month</span><span class="kpi-value">${fmtCRC(spent)}</span>${deltaHtml}</div><div class="kpi-card"><span class="kpi-label">6-mo average</span><span class="kpi-value">${fmtCRC(avg)}</span></div></div>`);
    html.push(categoryExtra(cat, raw, state, month));
    html.push('</section>');
  }

  root.innerHTML = html.join('');
  renderChart(raw);
}

async function renderChart(raw) {
  try {
    const Chart = await loadChart();
    const el = document.getElementById('categories-chart');
    if (!el) return;
    const totals = monthTotalsByCategory(raw).slice(-6);
    const labels = totals.map(([m]) => fmtMonthLabel(m));
    const datasets = CATEGORY_ORDER.map((cat) => ({
      label: CATEGORIES[cat].label,
      data: totals.map(([, t]) => t[cat] || 0),
      backgroundColor: CATEGORIES[cat].color,
    }));
    if (chart) chart.destroy();
    const tc = themeColors();
    chart = new Chart(el, {
      type: 'bar',
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: tc.muted, boxWidth: 10, font: { size: 10 } } } },
        scales: {
          x: { stacked: true, ticks: { color: tc.muted, font: { size: 10 } }, grid: { display: false } },
          y: { stacked: true, ticks: { color: tc.muted, font: { size: 10 }, callback: (v) => `${Math.round(v / 1000)}k` }, grid: { color: tc.grid } },
        },
      },
    });
  } catch {
    /* charting is optional — the numbers remain visible */
  }
}

function categoryExtra(cat, raw, state, month) {
  switch (cat) {
    case 'Recibos':
      return billsExtra(raw, state);
    case 'Comida':
      return splitExtra(raw, month, 'Comida');
    case 'Viajes':
      return travelExtra(raw, month);
    case 'Extras':
      return topItemsExtra(raw, 'Extras');
    case 'Super': {
      const slices = monthSpendBySlice(raw, month, ['Super'])
        .map((s) => `${esc(s.slice.label)}: ${fmtCRC(s.total)}`)
        .join(' · ');
      return `<p class="note">${slices}</p>`;
    }
    default:
      return '';
  }
}

function billsExtra(raw, state) {
  const { excluded, flagged } = findLeakMonths(raw, state.settings?.leakExclude || []);
  const cushions = billsMonthlyAverage(raw, { months: 6, excluded });
  const rows = cushions
    .map((c) => `<div class="row-main"><span>${esc(c.comercio)}</span><span class="row-value">${fmtCRC(c.avg)}/mo</span></div>`)
    .join('');
  const total = cushions.reduce((s, c) => s + c.avg, 0);
  let leak = '';
  if (flagged.length) {
    const list = flagged.map((f) => `${esc(fmtMonthLabel(f.month))} (${esc(f.descripcion)})`).join(', ');
    leak = `<p class="note">⚠ Water-leak months excluded from AYA: ${list}</p>`;
  }
  return `<div class="card"><h4>Cushion per bill (last 6 mo, leaks excluded)</h4>${rows}<p class="note">Suggested monthly cushion ≈ ${fmtCRC(total)}.</p>${leak}</div>`;
}

function splitExtra(raw, month, categoria) {
  const map = new Map();
  for (const r of raw) {
    if (r.categoria !== categoria || !r.fecha.startsWith(`${month}-`)) continue;
    const key = r.persona || 'Other';
    map.set(key, (map.get(key) || 0) + r.monto);
  }
  const rows = [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `<div class="row-main"><span>${esc(PERSONA_LABELS[k] || k)}</span><span class="row-value">${fmtCRC(v)}</span></div>`)
    .join('');
  return `<div class="card"><h4>This month by person</h4>${rows}</div>`;
}

function travelExtra(raw, month) {
  const trips = raw.filter((r) => r.categoria === 'Viajes' && r.fecha.startsWith(`${month}-`));
  const total = trips.reduce((s, r) => s + r.monto, 0);
  const avg = trips.length ? Math.round(total / trips.length) : 0;
  return `<div class="card"><h4>This month</h4>
    <div class="row-main"><span>Trip count</span><span class="row-value">${trips.length}</span></div>
    <div class="row-main"><span>Average trip</span><span class="row-value">${fmtCRC(avg)}</span></div>
    ${splitExtra(raw, month, 'Viajes')}</div>`;
}

function topItemsExtra(raw, categoria) {
  const items = raw
    .filter((r) => r.categoria === categoria)
    .sort((a, b) => b.monto - a.monto)
    .slice(0, 5);
  const rows = items
    .map((r) => `<div class="row-main"><span>${esc(r.descripcion || r.comercio)} <span class="muted">${esc(fmtDateLabel(r.fecha))}</span></span><span class="row-value">${fmtCRC(r.monto)}</span></div>`)
    .join('');
  return `<div class="card"><h4>Largest purchases (all time)</h4>${rows}</div>`;
}
