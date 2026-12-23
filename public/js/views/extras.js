/**
 * Extras: detalle mensual de las compras discrecionales (raw "Extras").
 *
 * Misma estructura que Comida, sin Piso:
 * - Consumo: hero compartido (Tope del sheet, gasto, restante).
 * - Personas: barras por persona RAW (sin mask: Marvin y Miriam se ven solos).
 * - Comercios: barras por comercio, patrón Grupos de Super.
 * - Productos: ranking Frecuentes / Valor, como Super.
 * - Tendencias: persona raw y mes, con tabla por mes.
 * - Extras: tabla por quincena, como el Calendario.
 */

import { fmtK, fmtCRC, esc } from '../format.js';
import { categoryIconSvg } from '../icons.js';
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
  monthRows,
  monthSpend,
  prevMonth,
  categoryBudget,
  humanizeText,
  fmtDateTimeLabel,
  fmtLongMonthLabel,
  fmtMonthLabel,
  groupByQuincena,
  monthKey,
  monthWindow,
  merchantBreakdown,
  rawPersonBreakdown,
  monthlyByRawPerson,
  paliProductRankings,
  tripMotiveBreakdown,
  tripMonthlySummary,
} from '../../lib/calc.js';
import { CATEGORIES, PERSONA_LABELS } from '../../lib/config.js';

/** Color por persona raw (no usa PERSONA_MASK). */
const PERSON_COLORS = {
  Andres: 'var(--group-purple)',
  Mari: 'var(--group-pink)',
  Marvin: 'var(--group-sky)',
  Miriam: 'var(--group-orange)',
};

const personColor = (persona) => PERSON_COLORS[persona] || 'var(--muted)';

/** Label de una persona raw: PERSONA_LABELS, si no humanizado, si no "?". */
const personLabel = (persona) => PERSONA_LABELS[persona] || humanizeText(persona) || '?';

/** "21" / "21.5" (one decimal, no float noise). */
function fmt1(n) {
  return (Math.round((n || 0) * 10) / 10).toFixed(1);
}

/** "21%" / "<1%" (— when there is no total). */
function shareLabel(part, whole) {
  if (!whole) return '—';
  const pct = (part / whole) * 100;
  if (pct > 0 && pct < 1) return '<1%';
  return `${Math.round(pct)}%`;
}

/** Patrón de días de un motivo: fin de semana o el día dominante. */
function patternLabel(motive) {
  if (!motive.count) return '—';
  const weekend = motive.weekdays[5].count + motive.weekdays[6].count;
  if (weekend / motive.count >= 0.4) {
    return `Fin de semana ${Math.round((weekend / motive.count) * 100)}%`;
  }
  const top = motive.weekdays.reduce((best, d) => (d.count > best.count ? d : best), motive.weekdays[0]);
  if (!top.count) return '—';
  return `${top.label} ${Math.round((top.count / motive.count) * 100)}%`;
}

export function render(root, state, ctx) {
  const data = state.data;
  if (!data) {
    root.innerHTML = emptyState();
    return;
  }

  const raw = data.raw || [];
  const nav = monthNavigator(raw, state.month);
  const month = nav.month;
  const monthExtras = monthRows(raw, month, null, ['Extras']);
  // Ventana de análisis: 6 meses cerrados (el mes en curso no cuenta).
  const months = monthWindow(nav.isCurrent ? prevMonth(month) : month, 6);
  const allExtras = raw.filter((r) => r && r.categoria === 'Extras');

  const html = [];
  html.push(monthNav(month, { ...nav, prefix: 'Extras' }));

  const snapshot = categoryBudget(raw, data.calculos, month, 'Extras');
  const previousSpent = monthSpend(raw, prevMonth(month), ['Extras']);
  const attentionHtml = snapshot.over
    ? `<div class="budget-attention"><span class="budget-chip is-red">Extras +${fmtK(-snapshot.restante)}</span></div>`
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

  html.push(personasCardHtml(monthExtras));
  html.push(merchantsCardHtml(monthExtras));
  html.push(productsCardHtml(monthExtras));
  html.push(trendsCardHtml(allExtras, months));
  html.push(extrasCardHtml(monthExtras, nav.isCurrent));

  root.innerHTML = html.join('');
  bindMonthNav(root, ctx, nav);
}

/** Personas: barras por persona raw, con monto, % y promedio por compra. */
function personasCardHtml(rows) {
  const persons = rawPersonBreakdown(rows);
  const total = persons.reduce((sum, p) => sum + p.total, 0);
  const maxTotal = persons.reduce((max, p) => Math.max(max, p.total), 0);
  const head = cardHead('Personas', { hint: `${persons.length} personas` });
  if (!rows.length) {
    return `<section class="card">${head}<p class="note">Sin extras este mes.</p></section>`;
  }
  return `<section class="card">
    ${head}
    <ul class="super-group-bars">
      ${persons.map((p) => {
        const color = personColor(p.persona);
        const width = maxTotal > 0 ? Math.max(1.5, Math.min(100, (p.total / maxTotal) * 100)) : 0;
        return `<li class="super-group-row">
          <div class="super-group-head">
            <span class="super-group-name">${esc(personLabel(p.persona))}</span>
            <span class="super-group-amount">${fmtCRC(p.total)}</span>
            <span class="super-group-share">${shareLabel(p.total, total)}</span>
          </div>
          <div class="super-group-bar"><span style="width:${width}%;background:${color}"></span></div>
          <div class="trip-person-meta">${p.count} compras · ${fmtCRC(p.average)} prom.</div>
        </li>`;
      }).join('')}
    </ul>
    <div class="cal-plain-total"><span>Total · ${rows.length} compras</span><strong>${fmtCRC(total)}</strong></div>
  </section>`;
}

/** Comercios: barras por comercio, patrón Grupos de Super. */
function merchantsCardHtml(rows) {
  const merchants = merchantBreakdown(rows);
  const total = merchants.reduce((sum, m) => sum + m.total, 0);
  const maxTotal = merchants.reduce((max, m) => Math.max(max, m.total), 0);
  const head = cardHead('Comercios', { hint: `Comercios ${merchants.length}` });
  if (!rows.length) {
    return `<section class="card">${head}<p class="note">Sin comercios este mes.</p></section>`;
  }
  return `<section class="card">
    ${head}
    <ul class="super-group-bars">
      ${merchants.map((m) => {
        const width = maxTotal > 0 ? Math.max(1.5, Math.min(100, (m.total / maxTotal) * 100)) : 0;
        return `<li class="super-group-row">
          <div class="super-group-head">
            <span class="super-group-name">${esc(humanizeText(m.comercio))}</span>
            <span class="super-group-amount">${fmtCRC(m.total)}</span>
            <span class="super-group-share">${shareLabel(m.total, total)}</span>
          </div>
          <div class="super-group-bar"><span style="width:${width}%"></span></div>
          <div class="trip-person-meta">${m.count} compras · ${fmtCRC(m.average)} prom.</div>
        </li>`;
      }).join('')}
    </ul>
    <div class="cal-plain-total"><span>Total · ${rows.length} compras</span><strong>${fmtCRC(total)}</strong></div>
  </section>`;
}

/** Productos: dos divisiones — Frecuentes (cantidad) y Valor (promedio). */
function productsCardHtml(rows) {
  const head = cardHead('Productos', { hint: 'Top 5' });
  if (!rows.length) {
    return `<section class="card">${head}<p class="note">Sin productos este mes.</p></section>`;
  }
  const { byCount, byPrice } = paliProductRankings(rows);
  return `<section class="card">
    ${head}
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

/** Tendencias: por persona raw (patrón de días) y por mes. */
function trendsCardHtml(rows, months) {
  const head = cardHead('Tendencias', { hint: `${months.length} meses cerrados` });
  if (!months.length) {
    return `<section class="card">${head}<p class="note">Sin meses cerrados en la ventana.</p></section>`;
  }
  const rowsWindow = rows.filter((r) => r && r.fecha && months.includes(monthKey(r.fecha)));
  const motives = tripMotiveBreakdown(rowsWindow, months);
  const maxCount = motives.reduce((max, m) => Math.max(max, m.count), 0);

  const motiveRows = motives.length
    ? motives.map((m) => {
      const color = personColor(m.motive);
      const width = maxCount > 0 ? Math.max(1.5, Math.min(100, (m.count / maxCount) * 100)) : 0;
      const spendPerMonth = m.total / months.length;
      return `<div class="trip-motive-row">
        <div class="trip-motive-head">
          <span class="trip-motive-name"><span class="trip-person-dot" style="background:${color}"></span>${esc(personLabel(m.motive))}</span>
          <span class="trip-motive-spend" title="${fmtCRC(m.total)} CRC en ${months.length} meses">${fmtK(spendPerMonth)}</span>
        </div>
        <div class="trip-motive-meta">${fmt1(m.averagePerMonth)} compras/mes · ${fmtCRC(m.average)} por compra · ${esc(patternLabel(m))}</div>
        <div class="trip-motive-bar"><span style="width:${width}%;background:${color}"></span></div>
      </div>`;
    }).join('')
    : '<p class="note">Sin compras en la ventana.</p>';

  const byMonth = monthlyByRawPerson(rowsWindow, months);
  const persons = rawPersonBreakdown(rowsWindow).map((p) => p.persona);
  const summary = tripMonthlySummary(rowsWindow, months);

  const headCells = [
    '<th scope="col">Mes</th>',
    ...persons.map((p) => `<th scope="col" class="num">${esc(personLabel(p))}</th>`),
    '<th scope="col" class="num">Total</th>',
  ].join('');
  const bodyRows = byMonth.map((m) => {
    const byPerson = new Map(m.people.map((p) => [p.persona, p]));
    const cells = persons.map((p) => {
      const entry = byPerson.get(p);
      const value = entry ? entry.total : 0;
      const count = entry ? entry.count : 0;
      const title = `${personLabel(p)} · ${fmtMonthLabel(m.month)}: ${fmtCRC(value)} CRC · ${count} compras`;
      return `<td class="num" title="${esc(title)}">${fmtK(value)}<span class="trip-month-count">(${count})</span></td>`;
    }).join('');
    const totalTitle = `${fmtMonthLabel(m.month)}: ${fmtCRC(m.total)} CRC · ${m.count} compras`;
    return `<tr><th scope="row">${esc(fmtMonthLabel(m.month))}</th>${cells}<td class="num" title="${esc(totalTitle)}">${fmtK(m.total)}<span class="trip-month-count">(${m.count})</span></td></tr>`;
  }).join('');

  const monthTable = `<table class="table trip-month-table">
      <thead><tr>${headCells}</tr></thead>
      <tbody>${bodyRows}</tbody>
    </table>
    <p class="note">Montos en miles; compras entre paréntesis. Promedio del período: ${fmtCRC(summary.average)}/mes · ${fmt1(summary.averageTrips)} compras/mes.</p>`;

  return `<section class="card">
    ${head}
    <div class="product-rankings">
      <div class="product-ranking">
        <span class="ranking-title">Por persona</span>
        <div class="trip-motive-rows">${motiveRows}</div>
      </div>
      <div class="product-ranking">
        <span class="ranking-title">Por mes</span>
        ${monthTable}
      </div>
    </div>
  </section>`;
}

/** Extras del mes: quincenas colapsables con el detalle de cada fila. */
function extrasCardHtml(rows, isCurrent) {
  const head = cardHead('Extras', { hint: `${rows.length} compras` });
  if (!rows.length) {
    return `<section class="card">${head}<p class="note">Sin extras este mes.</p></section>`;
  }
  const qOpen = quincenaOpenState(isCurrent);
  const groups = sortQuincenas(groupByQuincena(rows), currentQuincena());
  return `<section class="card">
    ${head}
    ${groups.map((group) => {
      const total = group.rows.reduce((sum, r) => sum + (r.monto || 0), 0);
      return `<details class="collapse-group"${qOpen[group.n] ? ' open' : ''}>
        <summary><span>${group.label}</span><strong>${fmtCRC(total)}</strong></summary>
        ${group.rows.length ? extrasTable(group.rows) : '<p class="note">Sin compras en esta quincena.</p>'}
      </details>`;
    }).join('')}
  </section>`;
}

/** Tabla de extras: icono · fecha/hora · comercio + sublínea · monto. */
function extrasTable(rows) {
  return `<table class="cal-table"><tbody>${rows.map((r) => {
    const [datePart, timePart = ''] = fmtDateTimeLabel(r.fecha).split(' · ');
    const main = humanizeText(r.comercio) || '—';
    const sub = [personLabel(r.persona), humanizeText(r.descripcion)].filter(Boolean).join(' · ');
    return `<tr>
      <td class="ct-icon"><span class="cat-icon" style="color:${CATEGORIES.Extras.color}">${categoryIconSvg('Extras')}</span></td>
      <td class="ct-fecha"><span class="ct-d">${esc(datePart)}</span><span class="ct-t">${esc(timePart)}</span></td>
      <td class="ct-detalle"><span class="trip-route" title="${esc(main)}">${esc(main)}</span><span class="trip-sub" title="${esc(sub)}">${esc(sub)}</span></td>
      <td class="ct-monto">${fmtCRC(r.monto)}</td>
    </tr>`;
  }).join('')}</tbody></table>`;
}
