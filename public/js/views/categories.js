/**
 * Categorías: tendencia mensual (barras apiladas) y un resumen gráfico por
 * categoría (este mes vs promedio de 6 meses). Sin sub-cards: el detalle de
 * cada movimiento vive en la tabla del calendario (Mes) y en Super.
 */

import { fmtK, esc } from '../format.js';
import { emptyState } from '../ui.js';
import { loadChart, themeColors } from '../charts.js';
import {
  currentMonthKey,
  monthSpend,
  groupByMonth,
  averageLastMonths,
  monthTotalsByCategory,
  prevMonth,
  monthDelta,
  fmtMonthLabel,
} from '../../lib/calc.js';
import { CATEGORIES, CATEGORY_ORDER } from '../../lib/config.js';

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

  html.push('<h2 class="page-title">Categorías</h2>');
  html.push('<section class="card"><h3>Totales mensuales</h3><div class="chart-box"><canvas id="categories-chart"></canvas></div></section>');

  // Resumen gráfico: una fila por categoría — punto de color, nombre,
  // mini-barra (este mes vs promedio 6m), este mes + Δ vs mes pasado y el
  // promedio. La barra se clava en 100% para no desbordar.
  html.push(`<section class="card"><h3>Por categoría · ${esc(fmtMonthLabel(month))}</h3>`);
  for (const cat of CATEGORY_ORDER) {
    const meta = CATEGORIES[cat];
    const spent = monthSpend(raw, month, [cat]);
    const spentPrev = monthSpend(raw, prevMonth(month), [cat]);
    const avg = averageLastMonths(groupByMonth(raw, cat), 6);
    const delta = spentPrev > 0 ? monthDelta(spent, spentPrev) : null;
    const pct = avg > 0 ? Math.min(100, Math.round((spent / avg) * 100)) : 0;
    const deltaHtml = delta === null
      ? ''
      : ` <span class="delta ${delta > 0 ? 'delta-up' : 'delta-down'}">${delta > 0 ? '+' : ''}${delta}%</span>`;
    html.push(`<div class="cat-sum">
      <span class="dot" style="background:${meta.color}"></span>
      <span class="cat-sum-label">${esc(meta.label)}</span>
      <div class="cat-sum-bar"><div class="cat-sum-fill" style="width:${pct}%;background:${meta.color}"></div></div>
      <span class="cat-sum-nums"><span class="cat-sum-value">${fmtK(spent)}${deltaHtml}</span><span class="muted">prom ${fmtK(avg)}</span></span>
    </div>`);
  }
  html.push('</section>');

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
