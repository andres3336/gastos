/**
 * Viajes: detalle mensual de los trips (raw categoria "Viajes").
 *
 * Clona el patrón de Super pero sobre las filas de `raw`:
 * - Consumo: mismo hero que Mes/Super (Tope del sheet, gasto del mes,
 *   restante y delta vs mes pasado).
 * - Personas: barras agrupadas por la mask (Andrés = propios/trabajo/salidas,
 *   Mari = propios/médico) con motivos en chips.
 * - Piso necesario: mínimo y promedio mensual de los motivos esenciales
 *   (Trabajo + Médico) en la ventana de meses cerrados.
 * - Tendencias: motivo y mes, con patrón de días y tabla por persona.
 * - Trayectos: top de descripciones (ida y vuelta son rutas separadas).
 * - Viajes: tabla por quincena, como el Calendario.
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
  tripPersonBreakdown,
  tripMotiveBreakdown,
  tripRouteRankings,
  tripMonthlySummary,
  tripEssentialFloor,
  tripMonthlyByPerson,
} from '../../lib/calc.js';
import { PERSONA_LABELS, PERSONA_OTROS, TRIP_MOTIVE_LABELS } from '../../lib/config.js';

/** Color por persona (bucket de PERSONA_MASK). */
const PERSON_COLORS = {
  Andres: 'var(--group-purple)',
  Mari: 'var(--group-pink)',
};

/** Orden de personas en las tendencias: Andrés, Mari, resto. */
const PERSON_ORDER = { Andres: 0, Mari: 1 };

const personColor = (persona) => PERSON_COLORS[persona] || 'var(--muted)';
const personLabel = (persona) => PERSONA_LABELS[persona] || persona || PERSONA_OTROS;

/** Label de un motivo raw: TRIP_MOTIVE_LABELS, si no humanizado, si no "?". */
function motiveLabel(motive) {
  const raw = String(motive || '').trim();
  return TRIP_MOTIVE_LABELS[raw] || humanizeText(raw) || '?';
}

/** "Casa - Multi Escazu" -> "Casa → Multi Escazu" (rutas legibles). */
function routeLabel(descripcion) {
  return humanizeText(String(descripcion || '')).replace(/ - /g, ' → ');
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

export function render(root, state, ctx) {
  const data = state.data;
  if (!data) {
    root.innerHTML = emptyState();
    return;
  }

  const raw = data.raw || [];
  const nav = monthNavigator(raw, state.month);
  const month = nav.month;
  const monthTrips = monthRows(raw, month, null, ['Viajes']);
  // Ventana de análisis: 6 meses cerrados (el mes en curso no cuenta).
  const months = monthWindow(nav.isCurrent ? prevMonth(month) : month, 6);
  const allTrips = raw.filter((r) => r && r.categoria === 'Viajes');

  const html = [];
  html.push(monthNav(month, { ...nav, prefix: 'Viajes' }));

  const snapshot = categoryBudget(raw, data.calculos, month, 'Viajes');
  const previousSpent = monthSpend(raw, prevMonth(month), ['Viajes']);
  const attentionHtml = snapshot.over
    ? `<div class="budget-attention"><span class="budget-chip is-red">Viajes +${fmtK(-snapshot.restante)}</span></div>`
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

  html.push(personasCardHtml(monthTrips));
  html.push(floorCardHtml(allTrips, months, snapshot.tope));
  html.push(trendsCardHtml(allTrips, months));
  html.push(routesCardHtml(monthTrips));
  html.push(tripsCardHtml(monthTrips, nav.isCurrent));

  root.innerHTML = html.join('');
  bindMonthNav(root, ctx, nav);
}

/** Personas: barras agrupadas por mask + chips de motivos. */
function personasCardHtml(trips) {
  const persons = tripPersonBreakdown(trips);
  const total = persons.reduce((sum, p) => sum + p.total, 0);
  const maxTotal = persons.reduce((max, p) => Math.max(max, p.total), 0);
  const head = cardHead('Personas', { hint: `${persons.length} personas` });
  if (!trips.length) {
    return `<section class="card">${head}<p class="note">Sin viajes este mes.</p></section>`;
  }
  return `<section class="card">
    ${head}
    <p class="note">Agrupación: Andrés suma sus viajes, trabajo y salidas; Mari suma los suyos y el médico.</p>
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
          <div class="trip-person-meta">${p.count} viajes · ${fmtCRC(p.average)} prom.</div>
          <div class="trip-motive-chips">
            ${p.motives.map((m) => `<span class="trip-motive-chip">${esc(motiveLabel(m.motive))} · ${m.count} · <strong>${fmtCRC(m.total)}</strong></span>`).join('')}
          </div>
        </li>`;
      }).join('')}
    </ul>
    <div class="cal-plain-total"><span>Total · ${trips.length} viajes</span><strong>${fmtCRC(total)}</strong></div>
  </section>`;
}

/** Piso necesario: mínimo y promedio de Trabajo + Médico en meses cerrados. */
function floorCardHtml(trips, months, tope) {
  const head = cardHead('Piso necesario', { hint: `${months.length} meses cerrados` });
  const note = '<p class="note">Mínimo y promedio mensual de trabajo (Andrés) y médico (Mari); no incluye salidas ni propios; el mes en curso no cuenta.</p>';
  if (!months.length) {
    return `<section class="card">${head}${note}<p class="note">Sin meses cerrados en la ventana.</p></section>`;
  }
  const floor = tripEssentialFloor(trips, months);
  const rowHtml = (label, summary, isTotal = false) => {
    const min = summary.min
      ? `mín ${fmtCRC(summary.min.total)} · ${summary.min.count} viajes · ${fmtMonthLabel(summary.min.month)}`
      : 'mín —';
    const meta = [
      min,
      `${fmt1(summary.averageTrips)} viajes/mes`,
      `${fmtCRC(summary.averageFare)} por viaje`,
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
  const rows = floor.motives
    .map((m) => rowHtml(`${personLabel(m.person)} · ${motiveLabel(m.motive)}`, m.summary))
    .concat(rowHtml('Total necesario', floor.total, true));

  const avgTotal = floor.total.average;
  const bar = tope > 0
    ? `<div class="trip-floor-bar"><span style="width:${Math.min(100, Math.max(0, (avgTotal / tope) * 100))}%"></span></div>`
    : '';
  const footer = tope > 0
    ? `<p class="note">Promedio necesario ${fmtCRC(avgTotal)} · ${Math.round((avgTotal / tope) * 100)}% del Tope de Viajes (${fmtCRC(tope)})</p>`
    : `<p class="note">Promedio necesario ${fmtCRC(avgTotal)}</p>`;

  return `<section class="card">
    ${head}
    ${note}
    <div class="trip-floor-rows">${rows.join('')}</div>
    ${bar}
    ${footer}
  </section>`;
}

/** Tendencias: por motivo (patrón de días) y por mes (tabla por persona). */
function trendsCardHtml(trips, months) {
  const head = cardHead('Tendencias', { hint: `${months.length} meses cerrados` });
  if (!months.length) {
    return `<section class="card">${head}<p class="note">Sin meses cerrados en la ventana.</p></section>`;
  }
  const rowsWindow = trips.filter((t) => t && t.fecha && months.includes(monthKey(t.fecha)));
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
        <div class="trip-motive-meta">${fmt1(m.averagePerMonth)} viajes/mes · ${fmtCRC(m.average)} por viaje · ${esc(patternLabel(m))}</div>
        <div class="trip-motive-bar"><span style="width:${width}%;background:${color}"></span></div>
      </div>`;
    }).join('')
    : '<p class="note">Sin viajes en la ventana.</p>';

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
      const title = `${personLabel(p)} · ${fmtMonthLabel(m.month)}: ${fmtCRC(value)} CRC · ${count} viajes`;
      return `<td class="num" title="${esc(title)}">${fmtK(value)}<span class="trip-month-count">(${count})</span></td>`;
    }).join('');
    const totalTitle = `${fmtMonthLabel(m.month)}: ${fmtCRC(m.total)} CRC · ${m.count} viajes`;
    return `<tr><th scope="row">${esc(fmtMonthLabel(m.month))}</th>${cells}<td class="num" title="${esc(totalTitle)}">${fmtK(m.total)}<span class="trip-month-count">(${m.count})</span></td></tr>`;
  }).join('');

  const monthTable = months.length
    ? `<table class="table trip-month-table">
        <thead><tr>${headCells}</tr></thead>
        <tbody>${bodyRows}</tbody>
      </table>
      <p class="note">Montos en miles; viajes entre paréntesis. Promedio del período: ${fmtCRC(summary.average)}/mes · ${fmt1(summary.averageTrips)} viajes/mes.</p>`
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

/** Trayectos: top 5 de rutas con cantidad × promedio = total. */
function routesCardHtml(trips) {
  const routes = tripRouteRankings(trips, 5);
  const head = cardHead('Trayectos', { hint: 'Top 5' });
  if (!routes.length) {
    return `<section class="card">${head}<p class="note">Sin rutas este mes.</p></section>`;
  }
  return `<section class="card">
    ${head}
    <div class="product-rankings">
      <div class="product-ranking">
        <span class="ranking-title">Más pedidos</span>
        <ul class="ranking-list">
          ${routes.map((r) => {
            const name = routeLabel(r.descripcion);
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

/** Viajes del mes: quincenas colapsables con el detalle de cada trip. */
function tripsCardHtml(trips, isCurrent) {
  const head = cardHead('Viajes', { hint: `${trips.length} viajes` });
  if (!trips.length) {
    return `<section class="card">${head}<p class="note">Sin viajes este mes.</p></section>`;
  }
  const qOpen = quincenaOpenState(isCurrent);
  const groups = sortQuincenas(groupByQuincena(trips), currentQuincena());
  return `<section class="card">
    ${head}
    ${groups.map((group) => {
      const total = group.rows.reduce((sum, r) => sum + (r.monto || 0), 0);
      return `<details class="collapse-group"${qOpen[group.n] ? ' open' : ''}>
        <summary><span>${group.label}</span><strong>${fmtCRC(total)}</strong></summary>
        ${group.rows.length ? tripTable(group.rows) : '<p class="note">Sin viajes en esta quincena.</p>'}
      </details>`;
    }).join('')}
  </section>`;
}

/** Tabla de viajes: icono · fecha/hora · ruta + sublínea · monto exacto. */
function tripTable(rows) {
  return `<table class="cal-table"><tbody>${rows.map((r) => {
    const [datePart, timePart = ''] = fmtDateTimeLabel(r.fecha).split(' · ');
    const route = routeLabel(r.descripcion) || '—';
    const bucket = personaBucket(r.persona) || PERSONA_OTROS;
    const sub = [
      personLabel(bucket),
      motiveLabel(r.persona),
      humanizeText(r.comercio),
    ].filter(Boolean).join(' · ');
    return `<tr>
      <td class="ct-icon"><span class="cat-icon" style="color:var(--group-purple)">${categoryIconSvg('Viajes')}</span></td>
      <td class="ct-fecha"><span class="ct-d">${esc(datePart)}</span><span class="ct-t">${esc(timePart)}</span></td>
      <td class="ct-detalle"><span class="trip-route" title="${esc(route)}">${esc(route)}</span><span class="trip-sub" title="${esc(sub)}">${esc(sub)}</span></td>
      <td class="ct-monto">${fmtCRC(r.monto)}</td>
    </tr>`;
  }).join('')}</tbody></table>`;
}
