/**
 * Super: item-level Pali data for the selected month.
 * Fixed day-of-month slices (1-7, 8-14, 15-21, 22-end) vs the 60k rule,
 * real-vs-treats split, product-group breakdown and per-receipt detail.
 */

import { fmtCRC, esc } from '../format.js';
import { emptyState } from '../ui.js';
import { loadChart, themeColors } from '../charts.js';
import {
  currentMonthKey,
  classifyPali,
  paliClassTotals,
  semaforoStatus,
  monthSpendBySlice,
  fmtMonthLabel,
  fmtDateLabel,
  fmtTimeLabel,
} from '../../lib/calc.js';
import { PALI_CLASSES } from '../../lib/config.js';

let donut = null;
let bar = null;

export function render(root, state) {
  const data = state.data;
  if (!data) {
    root.innerHTML = emptyState();
    return;
  }

  const pali = data.pali || [];
  const month = state.month || currentMonthKey();
  const isCurrent = month === currentMonthKey();
  const monthItems = pali
    .filter((p) => p.fecha.startsWith(`${month}-`))
    .map((p) => ({ ...p, cls: classifyPali(p) }));
  const allItems = pali.map((p) => ({ ...p, cls: classifyPali(p) }));
  const totals = paliClassTotals(monthItems);
  const monthTotal = Object.values(totals).reduce((s, v) => s + v, 0);

  const html = [];
  html.push(`<h2 class="page-title">Super · ${esc(fmtMonthLabel(month))}</h2>`);

  // Slices vs the rule.
  const rule = state.settings?.envelopes?.weekly ?? 60000;
  const slices = monthSpendBySlice(data.raw, month, ['Super']);
  const today = new Date().getDate();
  html.push('<section class="card"><h3>Slices</h3>');
  for (const s of slices) {
    const isNow = isCurrent && today >= s.slice.start && today <= s.slice.end;
    const status = semaforoStatus(rule - s.total, rule);
    const pct = rule ? Math.min(100, Math.round((s.total / rule) * 100)) : 0;
    html.push(`<div class="row status-${status.key}">
      <div class="row-main"><span class="row-label">${esc(s.slice.label)}${isNow ? ' · now' : ''}</span>
      <span class="row-value">${fmtCRC(s.total)} <span class="muted">/ ${fmtCRC(rule)}</span></span></div>
      <div class="bar"><div class="bar-fill" style="width:${pct}%"></div></div>
    </div>`);
  }
  html.push('<p class="note">Slices are fixed day-of-month weeks: 1–7, 8–14, 15–21, 22–end of month — a Saturday 31st and Sunday 1st never split a slice.</p>');
  html.push('</section>');

  // Class totals + donut.
  html.push(`<section class="card"><h3>Month total: ${fmtCRC(monthTotal)}</h3><div class="kpi">`);
  for (const cls of ['grocery', 'household', 'treat', 'other', 'unknown']) {
    const v = totals[cls] || 0;
    html.push(`<div class="kpi-card"><span class="kpi-label">${esc(PALI_CLASSES[cls].label)}</span><span class="kpi-value color-${cls}">${fmtCRC(v)}</span></div>`);
  }
  html.push('</div><div class="chart-box"><canvas id="super-donut"></canvas></div></section>');

  // Product-group breakdown.
  html.push('<section class="card"><h3>By product group</h3><div class="chart-box"><canvas id="super-groups"></canvas></div></section>');

  // Flagged non-grocery items (all time).
  const other = allItems.filter((p) => p.cls === 'other');
  if (other.length) {
    html.push('<section class="card"><h3>No es super (all time)</h3><ul class="entry-list">');
    for (const p of other) {
      html.push(`<li><span class="chip">${esc(fmtDateLabel(p.fecha))}</span><div class="entry-main">${esc(p.descripcion)}</div><strong>${fmtCRC(p.monto)}</strong></li>`);
    }
    html.push('</ul><p class="note">These inflate the Super total (toys, electronics, etc. on a supermarket receipt).</p></section>');
  }

  // Receipts of the selected month.
  html.push('<section class="card"><h3>Receipts</h3>');
  const byReceipt = new Map();
  for (const p of monthItems) {
    if (!byReceipt.has(p.fechaRaw)) byReceipt.set(p.fechaRaw, []);
    byReceipt.get(p.fechaRaw).push(p);
  }
  const receipts = [...byReceipt.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  if (!receipts.length) html.push('<p class="empty">No item-level data for this month.</p>');
  for (const [, ps] of receipts) {
    const total = ps.reduce((s, p) => s + p.monto, 0);
    html.push(`<details class="invoice"><summary><span>${esc(fmtDateLabel(ps[0].fecha))} · ${esc(fmtTimeLabel(ps[0].fecha))} · ${ps.length} items</span><strong>${fmtCRC(total)}</strong></summary><ul>`);
    for (const p of ps) {
      html.push(`<li><span>${esc(p.descripcion)} <span class="muted">${esc(p.grupo || '?')}</span></span><span class="muted">${fmtCRC(p.monto)}</span></li>`);
    }
    html.push('</ul></details>');
  }
  html.push('</section>');

  root.innerHTML = html.join('');
  renderCharts(monthItems);
}

async function renderCharts(monthItems) {
  try {
    const Chart = await loadChart();
    const tc = themeColors();

    const donutEl = document.getElementById('super-donut');
    if (donutEl) {
      const totals = paliClassTotals(monthItems);
      const classes = Object.keys(PALI_CLASSES).filter((c) => totals[c]);
      if (donut) donut.destroy();
      donut = new Chart(donutEl, {
        type: 'doughnut',
        data: {
          labels: classes.map((c) => PALI_CLASSES[c].label),
          datasets: [{
            data: classes.map((c) => totals[c]),
            backgroundColor: classes.map((c) => PALI_CLASSES[c].color),
            borderColor: tc.card,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom', labels: { color: tc.muted, boxWidth: 10, font: { size: 10 } } } },
        },
      });
    }

    const barEl = document.getElementById('super-groups');
    if (barEl) {
      const byGroup = new Map();
      for (const p of monthItems) {
        const g = p.grupo || 'Unknown';
        byGroup.set(g, (byGroup.get(g) || 0) + p.monto);
      }
      const groups = [...byGroup.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
      if (bar) bar.destroy();
      bar = new Chart(barEl, {
        type: 'bar',
        data: {
          labels: groups.map(([g]) => g),
          datasets: [{ data: groups.map(([, v]) => v), backgroundColor: '#3b82f6' }],
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: tc.muted, font: { size: 10 }, callback: (v) => `${Math.round(v / 1000)}k` }, grid: { color: tc.grid } },
            y: { ticks: { color: tc.muted, font: { size: 10 } }, grid: { display: false } },
          },
        },
      });
    }
  } catch {
    /* charting is optional */
  }
}
