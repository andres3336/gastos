/**
 * Super: month-scoped Pali detail.
 *
 * - Presupuesto: mismo hero que Mes (Tope del sheet, consumo del mes, restante,
 *   tono y delta vs mes pasado). Mes y Super comparten `budgetHero`.
 * - Grupos: barras ordenadas de mayor a menor, relativas al grupo más alto,
 *   con monto exacto y porcentaje del total.
 * - Productos: dos divisiones — Frecuentes (cantidad) y Valor (precio promedio
 *   por compra), con el cálculo cantidad × promedio = total alineado a la
 *   derecha.
 * - Facturas: dos bloques colapsables por quincena (como Calendario). Dentro,
 *   todas las facturas se muestran expandidas; el encabezado y la leyenda de
 *   grupos quedan sticky. La columna Grupo usa solo un icono SVG.
 */

import { fmtK, fmtCRC, esc } from '../format.js';
import { groupIconSvg, groupColor } from '../icons.js';
import {
  emptyState,
  monthNav,
  bindMonthNav,
  monthNavigator,
  budgetHero,
  cardHead,
  currentQuincena,
  quincenaOpenState,
  sortQuincenas,
} from '../ui.js';
import {
  monthSpend,
  prevMonth,
  categoryBudget,
  paliGroupBreakdown,
  paliProductRankings,
  paliReceipts,
  humanizeText,
  fmtDateTimeLabel,
  fmtLongMonthLabel,
  groupByQuincena,
} from '../../lib/calc.js';

/** Group name for labels/tooltips: verbatim from the sheet, humanized for reading. */
function groupLabel(grupo) {
  return humanizeText(String(grupo || '?').trim() || '?');
}

/** "1 artículo" / "N artículos". */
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

  const pali = data.pali || [];
  const raw = data.raw || [];
  const nav = monthNavigator([...pali, ...raw], state.month);
  const month = nav.month;
  const monthItems = pali.filter((p) => p.fecha && p.fecha.startsWith(`${month}-`));

  const html = [];
  html.push(monthNav(month, { ...nav, prefix: 'Super' }));

  if (!monthItems.length) {
    html.push(`<section class="card">${cardHead('Super')}<p class="empty">Sin detalle de Super este mes.</p></section>`);
    root.innerHTML = html.join('');
    bindMonthNav(root, ctx, nav);
    return;
  }

  const groups = paliGroupBreakdown(monthItems);
  const total = groups.reduce((sum, group) => sum + group.total, 0);
  const maxGroup = groups.reduce((max, group) => Math.max(max, group.total), 0);
  const snapshot = categoryBudget(raw, data.calculos, month, 'Super');
  const previousSpent = monthSpend(raw, prevMonth(month), ['Super']);
  const attentionHtml = snapshot.over
    ? `<div class="budget-attention"><span class="budget-chip is-red">Super +${fmtK(-snapshot.restante)}</span></div>`
    : '';

  html.push(budgetHero({
    title: 'Consumo',
    hint: 'Restante',
    periodLabel: fmtLongMonthLabel(month),
    spent: snapshot.gastado,
    budget: snapshot.tope,
    previousSpent,
    attentionHtml,
  }));

  html.push(`<section class="card">
    ${cardHead('Grupos', { hint: `Grupos ${groups.length}` })}
    <p class="note">Barra relativa al grupo más alto; el porcentaje es del total del mes.</p>
    <ul class="super-group-bars">
      ${groups.map((group) => {
        const width = maxGroup > 0 ? Math.max(1.5, Math.min(100, (group.total / maxGroup) * 100)) : 0;
        return `<li class="super-group-row">
          <div class="super-group-head">
            <span class="super-group-name"><span class="group-icon" aria-hidden="true" style="color:${groupColor(group.grupo)}">${groupIconSvg(group.grupo)}</span> ${esc(groupLabel(group.grupo))}</span>
            <span class="super-group-amount">${fmtCRC(group.total)}</span>
            <span class="super-group-share">${shareLabel(group.total, total)}</span>
          </div>
          <div class="super-group-bar"><span style="width:${width}%"></span></div>
        </li>`;
      }).join('')}
    </ul>
  </section>`);

  html.push(productsCardHtml(paliProductRankings(monthItems)));

  const receipts = paliReceipts(monthItems);
  html.push(invoicesCardHtml(receipts, groups, nav.isCurrent));

  root.innerHTML = html.join('');
  bindMonthNav(root, ctx, nav);
}

/** Month product rankings: two divisions, value formatted as count × avg = total. */
function productsCardHtml({ byCount, byPrice }) {
  return `<section class="card">
    ${cardHead('Productos', { hint: 'Top 5' })}
    <div class="product-rankings">
      ${rankingHtml('Frecuentes', byCount)}
      ${rankingHtml('Valor', byPrice)}
    </div>
  </section>`;
}

function rankingHtml(title, products) {
  return `<div class="product-ranking">
    <span class="ranking-title">${esc(title)}</span>
    <ul class="ranking-list">
      ${products.map((product) => {
        const name = humanizeText(product.descripcion);
        return `<li>
          <span class="ranking-name" title="${esc(name)}">${esc(name)}</span>
          <span class="ranking-value"><span class="ranking-qty">${product.count} ×</span> ${fmtCRC(product.average)} <span class="ranking-eq">=</span> <strong>${fmtCRC(product.total)}</strong></span>
        </li>`;
      }).join('')}
    </ul>
  </div>`;
}

/** Facturas: quincenas colapsables con todas las facturas expandidas dentro. */
function invoicesCardHtml(receipts, groups, isCurrent) {
  const legend = `<div class="group-legend" aria-label="Leyenda de grupos de productos">
    ${groups.map((group) => `<span class="group-legend-item"><span class="group-icon" aria-hidden="true" style="color:${groupColor(group.grupo)}">${groupIconSvg(group.grupo)}</span>${esc(groupLabel(group.grupo))}</span>`).join('')}
  </div>`;

  if (!receipts.length) {
    return `<section class="card invoices-card">
      ${cardHead('Facturas', { hint: 'Cantidad 0', extra: legend })}
      <p class="note">Sin facturas este mes.</p>
    </section>`;
  }

  const currentQ = currentQuincena();
  const qOpen = quincenaOpenState(isCurrent);
  const qGroups = sortQuincenas(groupByQuincena(receipts), currentQ);

  return `<section class="card invoices-card">
    ${cardHead('Facturas', { hint: `Cantidad ${receipts.length}`, extra: legend })}
    ${qGroups.map((group) => {
      const groupTotal = group.rows.reduce((sum, receipt) => sum + receiptTotal(receipt), 0);
      return `<details class="collapse-group"${qOpen[group.n] ? ' open' : ''}>
        <summary><span>${group.label}</span><strong>${fmtCRC(groupTotal)}</strong></summary>
        ${group.rows.length
          ? group.rows.map(invoiceHtml).join('')
          : '<p class="note">Sin facturas en esta quincena.</p>'}
      </details>`;
    }).join('')}
  </section>`;
}

function invoiceHtml(receipt) {
  const [datePart, timePart = ''] = fmtDateTimeLabel(receipt.fecha).split(' · ');
  return `<div class="invoice">
    <div class="invoice-head">
      <span class="inv-when"><span class="ct-d">${esc(datePart)}</span><span class="ct-t">${esc(timePart)}</span></span>
      <span class="inv-count">${articlesLabel(receipt.items.length)}</span>
      <strong>${fmtCRC(receiptTotal(receipt))}</strong>
    </div>
    <table class="invoice-table">
      <thead><tr><th aria-label="Grupo"></th><th>Descripción</th><th class="num">Monto</th></tr></thead>
      <tbody>
        ${receipt.items.map((item) => {
          const label = groupLabel(item.grupo);
          return `<tr>
            <td class="inv-group" title="${esc(label)}" aria-label="${esc(label)}"><span class="group-icon" aria-hidden="true" style="color:${groupColor(item.grupo)}">${groupIconSvg(item.grupo)}</span></td>
            <td class="inv-desc">${esc(humanizeText(item.descripcion))}</td>
            <td class="num">${fmtCRC(item.monto)}</td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>
  </div>`;
}

/** "21%" / "<1%" (0 when there is no total). */
function shareLabel(part, whole) {
  if (!whole) return '—';
  const pct = (part / whole) * 100;
  if (pct > 0 && pct < 1) return '<1%';
  return `${Math.round(pct)}%`;
}
