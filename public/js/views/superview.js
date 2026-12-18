/**
 * Super: item-level Pali data for the selected month.
 * Fixed day-of-month slices (1-7, 8-14, 15-21, 22-end) vs the 60k rule,
 * real-vs-treats split, product-group breakdown and per-receipt detail.
 */

import { fmtCRC, fmtK, esc } from '../format.js';
import { emptyState, gaugeRow } from '../ui.js';
import { loadChart, themeColors } from '../charts.js';
import {
  currentMonthKey,
  classifyPali,
  paliClassTotals,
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

  // Super semanal vs la regla, con color por ritmo dentro de la semana:
  // semanas pasadas cerradas (elapsed 1), la actual con su fracción, las
  // futuras grises.
  const rule = state.settings?.envelopes?.weekly ?? 60000;
  const slices = monthSpendBySlice(data.raw, month, ['Super']);
  const todayDay = new Date().getDate();
  html.push('<section class="card"><h3>Super semanal</h3>');
  for (const s of slices) {
    let elapsed;
    if (!isCurrent || todayDay < s.slice.start) {
      elapsed = null; // futura → gris
    } else if (todayDay > s.slice.end) {
      elapsed = 1; // cerrada
    } else {
      elapsed = (todayDay - s.slice.start + 1) / (s.slice.end - s.slice.start + 1);
    }
    html.push(gaugeRow(s.slice.label, s.total, rule, elapsed));
  }
  html.push('<p class="note">Semana 1: días 1–7 · semana 2: 8–14 · semana 3: 15–21 · semana 4: 22–fin de mes — un sábado 31 y un domingo 1 nunca dividen una semana. Si la semana en curso está en 0, es porque apenas empieza. Color por ritmo dentro de la semana.</p>');
  html.push('</section>');

  // Totales por clase + dona.
  html.push(`<section class="card"><h3>Total del mes: ${fmtK(monthTotal)}</h3><div class="kpi">`);
  for (const cls of ['grocery', 'household', 'treat', 'other', 'unknown']) {
    const v = totals[cls] || 0;
    html.push(`<div class="kpi-card"><span class="kpi-label">${esc(PALI_CLASSES[cls].label)}</span><span class="kpi-value color-${cls}">${fmtK(v)}</span></div>`);
  }
  html.push('</div><div class="chart-box"><canvas id="super-donut"></canvas></div></section>');

  // Desglose por grupo de productos.
  html.push('<section class="card"><h3>Por grupo de productos</h3><div class="chart-box"><canvas id="super-groups"></canvas></div></section>');

  // Artículos que no son super (histórico).
  const other = allItems.filter((p) => p.cls === 'other');
  if (other.length) {
    html.push('<section class="card"><h3>No es super (histórico)</h3><ul class="entry-list">');
    for (const p of other) {
      html.push(`<li><span class="chip">${esc(fmtDateLabel(p.fecha))}</span><div class="entry-main">${esc(p.descripcion)}</div><strong>${fmtCRC(p.monto)}</strong></li>`);
    }
    html.push('</ul><p class="note">Estos inflan el total del Super (juguetes, electrónica, etc. en una factura del supermercado).</p></section>');
  }

  // Facturas del mes seleccionado.
  html.push('<section class="card"><h3>Facturas</h3>');
  const byReceipt = new Map();
  for (const p of monthItems) {
    if (!byReceipt.has(p.fechaRaw)) byReceipt.set(p.fechaRaw, []);
    byReceipt.get(p.fechaRaw).push(p);
  }
  const receipts = [...byReceipt.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  if (!receipts.length) html.push('<p class="empty">Sin detalle por producto este mes.</p>');
  for (const [, ps] of receipts) {
    const total = ps.reduce((s, p) => s + p.monto, 0);
    html.push(`<details class="invoice"><summary><span>${esc(fmtDateLabel(ps[0].fecha))} · ${esc(fmtTimeLabel(ps[0].fecha))} · ${ps.length} artículos</span><strong>${fmtCRC(total)}</strong></summary><ul>`);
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
        const g = p.grupo || '?';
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
