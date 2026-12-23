/**
 * Comida: detalle mensual del consumo de comida (raw categoria "Comida").
 *
 * Clona el patrón de Viajes sobre las filas de `raw`:
 * - Consumo: mismo hero que Mes/Super/Viajes (Tope del sheet, gasto, restante).
 * - Personas: barras agrupadas por la mask (Andrés = propios/trabajo/salidas,
 *   Casa = delivery/express) con motivos en chips.
 * - Comercios: barras por comercio, patrón Grupos de Super.
 * - Piso necesario: promedio mensual de las comidas de trabajo en la ventana
 *   de meses cerrados.
 * - Tendencias: motivo y mes, con tabla por persona.
 * - Lugares: top de descripciones.
 * - Comida: tabla por quincena, como el Calendario.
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
  personaBucket,
  monthWindow,
  merchantBreakdown,
  tripPersonBreakdown,
  tripMotiveBreakdown,
  tripRouteRankings,
  tripMonthlySummary,
  tripEssentialFloor,
  tripMonthlyByPerson,
} from '../../lib/calc.js';
import {
  CATEGORIES,
  FOOD_ESSENTIAL_MOTIVES,
  PERSONA_LABELS,
  PERSONA_OTROS,
} from '../../lib/config.js';

/** Color por persona (bucket de PERSONA_MASK). */
const PERSON_COLORS = {
  Andres: 'var(--group-purple)',
  Mari: 'var(--group-pink)',
  Casa: 'var(--group-orange)',
};

/** Orden de personas en las tendencias: Andrés, Mari, resto. */
const PERSON_ORDER = { Andres: 0, Mari: 1 };

const personColor = (persona) => PERSON_COLORS[persona] || 'var(--muted)';
const personLabel = (persona) => PERSONA_LABELS[persona] || persona || PERSONA_OTROS;

/** Label de un motivo raw: PERSONA_LABELS, si no humanizado, si no "?". */
function motiveLabel(motive) {
  const raw = String(motive || '').trim();
  return PERSONA_LABELS[raw] || humanizeText(raw) || '?';
}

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
  const monthComidas = monthRows(raw, month, null, ['Comida']);
  // Ventana de análisis: 6 meses cerrados (el mes en curso no cuenta).
  const months = monthWindow(nav.isCurrent ? prevMonth(month) : month, 6);
  const allComidas = raw.filter((r) => r && r.categoria === 'Comida');

  const html = [];
  html.push(monthNav(month, { ...nav, prefix: 'Comida' }));

  const snapshot = categoryBudget(raw, data.calculos, month, 'Comida');
  const previousSpent = monthSpend(raw, prevMonth(month), ['Comida']);
  const attentionHtml = snapshot.over
    ? `<div class="budget-attention"><span class="budget-chip is-red">Comida +${fmtK(-snapshot.restante)}</span></div>`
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

  html.push(personasCardHtml(monthComidas));
  html.push(merchantsCardHtml(monthComidas));
  html.push(floorCardHtml(allComidas, months, snapshot.tope));
  html.push(trendsCardHtml(allComidas, months));
  html.push(placesCardHtml(monthComidas));
  html.push(foodCardHtml(monthComidas, nav.isCurrent));

  root.innerHTML = html.join('');
  bindMonthNav(root, ctx, nav);
}

/** Personas: barras agrupadas por mask + chips de motivos. */
function personasCardHtml(rows) {
  const persons = tripPersonBreakdown(rows);
  const total = persons.reduce((sum, p) => sum + p.total, 0);
  const maxTotal = persons.reduce((max, p) => Math.max(max, p.total), 0);
  const head = cardHead('Personas', { hint: `${persons.length} personas` });
  if (!rows.length) {
    return `<section class="card">${head}<p class="note">Sin comidas este mes.</p></section>`;
  }
  return `<section class="card">
    ${head}
    <p class="note">Andrés suma salidas y trabajo; Casa suma delivery exprés.</p>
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
          <div class="trip-person-meta">${p.count} comidas · ${fmtCRC(p.average)} prom.</div>
          <div class="trip-motive-chips">
            ${p.motives.map((m) => `<span class="trip-motive-chip">${esc(motiveLabel(m.motive))} · ${m.count} · <strong>${fmtCRC(m.total)}</strong></span>`).join('')}
          </div>
        </li>`;
      }).join('')}
    </ul>
    <div class="cal-plain-total"><span>Total · ${rows.length} comidas</span><strong>${fmtCRC(total)}</strong></div>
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

/** Piso necesario: promedio de las comidas de trabajo en meses cerrados. */
function floorCardHtml(rows, months, tope) {
  const head = cardHead('Piso necesario', { hint: `${months.length} meses cerrados` });
  const note = '<p class="note">Solo comidas de trabajo; no incluye salidas ni delivery exprés; el mes en curso no cuenta.</p>';
  if (!months.length) {
    return `<section class="card">${head}${note}<p class="note">Sin meses cerrados en la ventana.</p></section>`;
  }
  const floor = tripEssentialFloor(rows, months, FOOD_ESSENTIAL_MOTIVES);
  const rowHtml = (label, summary, isTotal = false) => {
    const min = summary.min
      ? `mín ${fmtCRC(summary.min.total)} · ${summary.min.count} comidas · ${fmtMonthLabel(summary.min.month)}`
      : 'mín —';
    const meta = [
      min,
      `${fmt1(summary.averageTrips)} comidas/mes`,
      `${fmtCRC(summary.averageFare)} por comida`,
      `${summary.activeMonths}/${summary.monthsCount} activos`,
    ].join(' · ');
    return `<div class="trip-floor-row${isTotal ? ' trip-floor-total' : ''}">
      <div class="trip-floor-head">
        <span class="trip-floor-name">${esc(label)}</span>
        <span class="trip-floor-avg" title="${fmtCRC(summary.average)} CRC/mes">${fmtCRC(summary.average)}</span>
      </div>
      <div class="trip-floor-meta">${esc(meta)}</div>
    </div>`;
  };
  const rowsHtml = floor.motives
    .map((m) => rowHtml(`${personLabel(m.person)} · ${motiveLabel(m.motive)}`, m.summary))
    .concat(rowHtml('Total necesario', floor.total, true));

  const avgTotal = floor.total.average;
  const bar = tope > 0
    ? `<div class="trip-floor-bar"><span style="width:${Math.min(100, Math.max(0, (avgTotal / tope) * 100))}%"></span></div>`
    : '';
  const footer = tope > 0
    ? `<p class="note">Promedio necesario ${fmtCRC(avgTotal)} · ${Math.round((avgTotal / tope) * 100)}% del Tope de Comida (${fmtCRC(tope)})</p>`
    : `<p class="note">Promedio necesario ${fmtCRC(avgTotal)}</p>`;

  return `<section class="card">
    ${head}
    ${note}
    <div class="trip-floor-rows">${rowsHtml.join('')}</div>
    ${bar}
    ${footer}
  </section>`;
}

/** Tendencias: por motivo (patrón de días) y por mes (tabla por persona). */
function trendsCardHtml(rows, months) {
  const head = cardHead('Tendencias', { hint: `${months.length} meses cerrados` });
  if (!months.length) {
    return `<section class="card">${head}<p class="note">Sin meses cerrados en la ventana.</p></section>`;
  }
  const rowsWindow = rows.filter((r) => r && r.fecha && months.includes(monthKey(r.fecha)));
  const motives = tripMotiveBreakdown(rowsWindow, months).sort((a, b) => {
    const pa = PERSON_ORDER[a.person] ?? 2;
    const pb = PERSON_ORDER[b.person] ?? 2;
    return pa - pb || b.count - a.count || a.motive.localeCompare(b.motive, 'es');
  });
  const maxCount = motives.reduce((max, m) => Math.max(max, m.count), 0);

  const motiveRows = motives.length
    ? motives.map((m) => {
      const color = personColor(m.person);
      const width = maxCount > 0 ? Math.max(1.5, Math.min(100, (m.count / maxCount) * 100)) : 0;
      const spendPerMonth = m.total / months.length;
      return `<div class="trip-motive-row">
        <div class="trip-motive-head">
          <span class="trip-motive-name"><span class="trip-person-dot" style="background:${color}"></span>${esc(`${personLabel(m.person)} · ${motiveLabel(m.motive)}`)}</span>
          <span class="trip-motive-spend" title="${fmtCRC(m.total)} CRC en ${months.length} meses">${fmtK(spendPerMonth)}</span>
        </div>
        <div class="trip-motive-meta">${fmt1(m.averagePerMonth)} comidas/mes · ${fmtCRC(m.average)} por comida · ${esc(patternLabel(m))}</div>
        <div class="trip-motive-bar"><span style="width:${width}%;background:${color}"></span></div>
      </div>`;
    }).join('')
    : '<p class="note">Sin comidas en la ventana.</p>';

  const byMonth = tripMonthlyByPerson(rowsWindow, months);
  const persons = [...new Set(byMonth.flatMap((m) => m.people.map((p) => p.person)))]
    .sort((a, b) => {
      const pa = PERSON_ORDER[a] ?? 2;
      const pb = PERSON_ORDER[b] ?? 2;
      return pa - pb || personLabel(a).localeCompare(personLabel(b), 'es');
    });
  const summary = tripMonthlySummary(rowsWindow, months);

  const headCells = [
    '<th scope="col">Mes</th>',
    ...persons.map((p) => `<th scope="col" class="num">${esc(personLabel(p))}</th>`),
    '<th scope="col" class="num">Total</th>',
  ].join('');
  const bodyRows = byMonth.map((m) => {
    const byPerson = new Map(m.people.map((p) => [p.person, p]));
    const cells = persons.map((p) => {
      const entry = byPerson.get(p);
      const value = entry ? entry.total : 0;
      const count = entry ? entry.count : 0;
      const title = `${personLabel(p)} · ${fmtMonthLabel(m.month)}: ${fmtCRC(value)} CRC · ${count} comidas`;
      return `<td class="num" title="${esc(title)}">${fmtK(value)}<span class="trip-month-count">(${count})</span></td>`;
    }).join('');
    const totalTitle = `${fmtMonthLabel(m.month)}: ${fmtCRC(m.total)} CRC · ${m.count} comidas`;
    return `<tr><th scope="row">${esc(fmtMonthLabel(m.month))}</th>${cells}<td class="num" title="${esc(totalTitle)}">${fmtK(m.total)}<span class="trip-month-count">(${m.count})</span></td></tr>`;
  }).join('');

  const monthTable = months.length
    ? `<table class="table trip-month-table">
        <thead><tr>${headCells}</tr></thead>
        <tbody>${bodyRows}</tbody>
      </table>
      <p class="note">Montos en miles; comidas entre paréntesis. Promedio del período: ${fmtCRC(summary.average)}/mes · ${fmt1(summary.averageTrips)} comidas/mes.</p>`
    : '<p class="note">Sin meses en la ventana.</p>';

  return `<section class="card">
    ${head}
    <div class="product-rankings">
      <div class="product-ranking">
        <span class="ranking-title">Por motivo</span>
        <div class="trip-motive-rows">${motiveRows}</div>
      </div>
      <div class="product-ranking">
        <span class="ranking-title">Por mes</span>
        ${monthTable}
      </div>
    </div>
  </section>`;
}

/** Lugares: top 5 de descripciones con cantidad × promedio = total. */
function placesCardHtml(rows) {
  const places = tripRouteRankings(rows, 5);
  const head = cardHead('Lugares', { hint: 'Top 5' });
  if (!places.length) {
    return `<section class="card">${head}<p class="note">Sin lugares este mes.</p></section>`;
  }
  return `<section class="card">
    ${head}
    <div class="product-rankings">
      <div class="product-ranking">
        <span class="ranking-title">Más visitados</span>
        <ul class="ranking-list">
          ${places.map((r) => {
            const name = humanizeText(r.descripcion);
            return `<li>
              <span class="ranking-name" title="${esc(name)}">${esc(name)}<span class="trip-route-motive">${esc(motiveLabel(r.motive))}</span></span>
              <span class="ranking-value"><span class="ranking-qty">${r.count} ×</span> ${fmtCRC(r.average)} <span class="ranking-eq">=</span> <strong>${fmtCRC(r.total)}</strong></span>
            </li>`;
          }).join('')}
        </ul>
      </div>
    </div>
  </section>`;
}

/** Comida del mes: quincenas colapsables con el detalle de cada fila. */
function foodCardHtml(rows, isCurrent) {
  const head = cardHead('Comida', { hint: `${rows.length} comidas` });
  if (!rows.length) {
    return `<section class="card">${head}<p class="note">Sin comidas este mes.</p></section>`;
  }
  const qOpen = quincenaOpenState(isCurrent);
  const groups = sortQuincenas(groupByQuincena(rows), currentQuincena());
  return `<section class="card">
    ${head}
    ${groups.map((group) => {
      const total = group.rows.reduce((sum, r) => sum + (r.monto || 0), 0);
      return `<details class="collapse-group"${qOpen[group.n] ? ' open' : ''}>
        <summary><span>${group.label}</span><strong>${fmtCRC(total)}</strong></summary>
        ${group.rows.length ? foodTable(group.rows) : '<p class="note">Sin comidas en esta quincena.</p>'}
      </details>`;
    }).join('')}
  </section>`;
}

/** Tabla de comidas: icono · fecha/hora · comercio + sublínea · monto. */
function foodTable(rows) {
  return `<table class="cal-table"><tbody>${rows.map((r) => {
    const [datePart, timePart = ''] = fmtDateTimeLabel(r.fecha).split(' · ');
    const main = humanizeText(r.comercio) || '—';
    const bucket = personaBucket(r.persona) || PERSONA_OTROS;
    const sub = [
      personLabel(bucket),
      motiveLabel(r.persona),
      humanizeText(r.descripcion),
    ].filter(Boolean).join(' · ');
    return `<tr>
      <td class="ct-icon"><span class="cat-icon" style="color:${CATEGORIES.Comida.color}">${categoryIconSvg('Comida')}</span></td>
      <td class="ct-fecha"><span class="ct-d">${esc(datePart)}</span><span class="ct-t">${esc(timePart)}</span></td>
      <td class="ct-detalle"><span class="trip-route" title="${esc(main)}">${esc(main)}</span><span class="trip-sub" title="${esc(sub)}">${esc(sub)}</span></td>
      <td class="ct-monto">${fmtCRC(r.monto)}</td>
    </tr>`;
  }).join('')}</tbody></table>`;
}
