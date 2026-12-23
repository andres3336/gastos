/**
 * Sobres: Recibos + Ahorros en una sola pestaña, sin navegación de mes
 * (siempre el mes actual).
 *
 * - Recibos: promedio/amortización del próximo mes. Variables (AYA, CNFL,
 *   ESPH) con el promedio de los últimos 3 pagos y fijos (Kolbi, Telecable,
 *   IPTV) con su monto de referencia, más el total a amortizar. Sin estados
 *   de pago, quincenas ni tendencias.
 * - Ahorros: acumulado del ciclo dic → nov contra la meta anual, con barra
 *   de avance y tabla pivote por detalle: monto mensual + acumulado por cada
 *   mes del ciclo (meses futuros proyectados en gris).
 */

import { fmtK, fmtCRC, esc } from '../format.js';
import { emptyState, cardHead } from '../ui.js';
import {
  currentMonthKey,
  billMonthlyForecast,
  savingsCycleTotal,
  savingsCyclePivot,
  fmtMonthLabel,
  humanizeText,
} from '../../lib/calc.js';
import { FIXED_BILLS, FIXED_SAVINGS, PERSONA_LABELS } from '../../lib/config.js';

const VARIABLE_BILLS = FIXED_BILLS.filter((bill) => bill.kind === 'variable');
const FIXED_KIND_BILLS = FIXED_BILLS.filter((bill) => bill.kind === 'fijo');

export function render(root, state) {
  const data = state.data;
  if (!data) {
    root.innerHTML = emptyState();
    return;
  }

  const raw = data.raw || [];
  // Sin navegación de mes: Sobres siempre trabaja sobre el mes actual.
  const month = currentMonthKey();

  root.innerHTML = [
    receiptsCardHtml(raw, data.calculos, month),
    savingsCardHtml(raw, data.calculos, month),
  ].join('');
}

/** Filas de la tabla de recibos: servicio + tipo (variable/fijo) + monto. */
function forecastRowsHtml(list) {
  return list.map(({ bill, forecast }) => {
    const amount = forecast === null ? '—' : fmtCRC(forecast);
    const basis = bill.kind === 'variable' ? 'promedio últimos 3 pagos' : 'monto fijo de referencia';
    const kind = bill.kind === 'variable' ? 'Variable' : 'Fijo';
    const title = forecast === null
      ? `${bill.comercio}: sin referencia`
      : `${bill.comercio}: ${fmtCRC(forecast)} CRC · ${basis}`;
    return `<tr>
      <th scope="row">${esc(bill.comercio)}</th>
      <td class="sobres-kind">${kind}</td>
      <td class="num" title="${esc(title)}">${amount}</td>
    </tr>`;
  }).join('');
}

function forecastList(bills, raw, calculos, month) {
  return bills.map((bill) => ({
    bill,
    forecast: billMonthlyForecast(raw, calculos, bill, month),
  }));
}

/** Card Recibos: una sola tabla con tipo variable/fijo y el total a amortizar. */
function receiptsCardHtml(raw, calculos, month) {
  const bills = [...VARIABLE_BILLS, ...FIXED_KIND_BILLS];
  const rows = forecastList(bills, raw, calculos, month);
  const total = rows.reduce((sum, { forecast }) => sum + (forecast ?? 0), 0);

  return `<section class="card">
    ${cardHead('Recibos', { hint: 'Próximo mes' })}
    <table class="table sobres-table">
      <thead><tr><th scope="col">Servicio</th><th scope="col">Tipo</th><th scope="col" class="num">Monto</th></tr></thead>
      <tbody>${forecastRowsHtml(rows)}</tbody>
    </table>
    <p class="note sobres-total">A amortizar el próximo mes: <strong>${fmtCRC(total)} CRC</strong></p>
  </section>`;
}

/** Card Ahorros: acumulado del ciclo contra meta + pivote detalle × mes. */
function savingsCardHtml(raw, calculos, month) {
  const totals = savingsCycleTotal(raw, calculos, month, FIXED_SAVINGS);
  const pivot = savingsCyclePivot(raw, calculos, month, FIXED_SAVINGS);
  const period = `Ciclo ${fmtMonthLabel(totals.cycleStart)} – ${fmtMonthLabel(`${totals.cycleYear}-11`)}`;
  const available = `Disponible Dic ${totals.cycleYear}`;
  const pctValue = totals.pct !== null ? totals.pct * 100 : 0;
  const width = Math.min(100, Math.max(0, pctValue));
  const tone = totals.pct === null || totals.pct <= 0.5
    ? 'green'
    : totals.pct <= 0.75 ? 'yellow' : 'red';
  const pctLabel = totals.pct !== null ? `${Math.round(pctValue)}%` : '—';
  const restante = Math.max(0, totals.annualTarget - totals.accumulated);
  const aria = `Acumulado ${fmtCRC(totals.accumulated)} de ${totals.annualTarget ? fmtCRC(totals.annualTarget) : 'sin meta anual'} (${pctLabel})`;

  const monthHeads = pivot.months.map((entry) => {
    const short = fmtMonthLabel(entry.month).split(' ')[0];
    const cls = entry.projected ? ' class="num is-future"' : ' class="num"';
    return `<th scope="col"${cls} title="${esc(fmtMonthLabel(entry.month))}">${esc(short)}</th>`;
  }).join('');
  const rows = pivot.rows.map(({ bill, monthly, values }) => {
    const main = humanizeText(bill.descripcion) || '—';
    const person = PERSONA_LABELS[bill.persona] || humanizeText(bill.persona) || '';
    const detail = person ? `${main} · ${person}` : main;
    const cells = values.map((entry) => {
      const cls = `num${entry.projected ? ' is-future' : ''}`;
      return `<td class="${cls}" title="${fmtCRC(entry.value)} CRC">${fmtK(entry.value)}</td>`;
    }).join('');
    return `<tr>
      <th scope="row">${esc(detail)}</th>
      <td class="num" title="${fmtCRC(monthly)} CRC/mes">${fmtK(monthly)}</td>
      ${cells}
    </tr>`;
  }).join('');

  return `<section class="card">
    ${cardHead('Ahorros', { hint: period })}
    <div class="budget-row-head">
      <span class="budget-label">${esc(available)}</span>
      <span class="budget-nums"><strong>${fmtK(totals.accumulated)}</strong> / ${totals.annualTarget ? fmtK(totals.annualTarget) : '—'}</span>
      <span class="budget-restante">${fmtK(restante)}</span>
    </div>
    <div class="budget-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(width)}" aria-label="${esc(aria)}">
      <div class="budget-fill is-${tone}" style="width:${width}%"></div>
    </div>
    <p class="note">${pctLabel} de la meta · meta mensual ${totals.annualTarget ? fmtCRC(totals.monthlyTarget) : '—'} · restante ${fmtCRC(restante)} · valores en miles (redondeo hacia arriba)</p>
    <div class="sobres-table-scroll">
      <table class="table sobres-table sobres-pivot">
        <thead><tr><th scope="col">Detalle</th><th scope="col" class="num">Monto</th>${monthHeads}</tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  </section>`;
}
