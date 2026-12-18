/**
 * Hoy: un mes de un vistazo.
 * - Navegación de mes (‹ ›) con estado de mes compartido.
 * - KPI: gastado · restante · vs mes pasado.
 * - Consumo mensual: barras gastado vs Tope del sheet (columna L).
 */

import { fmtK, fmtCRC, esc } from '../format.js';
import { emptyState, gaugeRow } from '../ui.js';
import {
  currentMonthKey,
  monthSpend,
  monthsInData,
  prevMonth,
  nextMonth,
  monthDelta,
  deriveSemaphore,
  monthDayTotals,
  calendarGrid,
  monthRows,
  personaBucket,
  monthProgress,
  billCheck,
  billAverage,
  savingsAccumulated,
  fmtMonthLabel,
  fmtDayLabel,
  fmtDateTimeLabel,
} from '../../lib/calc.js';
import { CATEGORIES, CATEGORY_ORDER, CONSUMABLE_CATEGORIES, FIXED_BILLS, FIXED_SAVINGS, PERSONA_LABELS } from '../../lib/config.js';

/** Iconos de categoría: SVG inline (no emoji), mismo tamaño para todas. */
const CAT_ICONS = {
  Recibos: '<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/></svg>',
  Super: '<svg viewBox="0 0 24 24"><path d="M3 4h2l2.4 10.2a1 1 0 0 0 1 .8h8.2a1 1 0 0 0 1-.8L20 7H6"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/></svg>',
  Comida: '<svg viewBox="0 0 24 24"><path d="M8 3v6a2 2 0 0 0 4 0V3M10 3v18M17 3c-1.8 2.5-2 5.5 0 8v10"/></svg>',
  Viajes: '<svg viewBox="0 0 24 24"><path d="M4 14.5 5.6 9.4A2 2 0 0 1 7.5 8h9a2 2 0 0 1 1.9 1.4L20 14.5"/><rect x="3" y="14" width="18" height="4" rx="1.5"/><circle cx="7.5" cy="18.5" r="1.5"/><circle cx="16.5" cy="18.5" r="1.5"/></svg>',
  Extras: '<svg viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="11" rx="1.5"/><path d="M3 7h18v3H3zM12 7v14M12 7C9.5 7 8 5.8 8 4.4S9.4 2.2 10.6 3 12 5.6 12 7zm0 0c2.5 0 4-1.2 4-2.6S14.6 2.2 13.4 3 12 5.6 12 7z"/></svg>',
  _: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3" fill="currentColor" stroke="none"/></svg>',
};

/** Icono de persona (SVG inline, no emoji) para los chips del calendario. */
const PERSON_ICON = '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-3.5 3.1-5.5 7-5.5s7 2 7 5.5"/></svg>';

/** Tabla de movimientos (fecha/hora · icono · comercio — persona — descripción · monto). */
function movTable(rows) {
  return `<table class="cal-table"><tbody>${rows.map((r) => {
    const meta = CATEGORIES[r.categoria] || {};
    const detail = [r.comercio, PERSONA_LABELS[r.persona] || r.persona, r.descripcion]
      .map((v) => (v ? String(v).trim() : ''))
      .filter(Boolean)
      .join(' — ') || '—';
    const [datePart, timePart = ''] = fmtDateTimeLabel(r.fecha).split(' · ');
    return `<tr>
      <td class="ct-icon"><span class="cat-icon" style="color:${meta.color || 'var(--muted)'}">${CAT_ICONS[r.categoria] || CAT_ICONS._}</span></td>
      <td class="ct-fecha"><span class="ct-d">${esc(datePart)}</span><span class="ct-t">${esc(timePart)}</span></td>
      <td class="ct-detalle">${esc(detail)}</td>
      <td class="ct-monto">${fmtCRC(r.monto)}</td>
    </tr>`;
  }).join('')}</tbody></table>`;
}

export function render(root, state, ctx) {
  const data = state.data;
  if (!data) {
    root.innerHTML = emptyState();
    return;
  }

  const raw = data.raw;
  const month = state.month || currentMonthKey();
  const monthName = fmtMonthLabel(month).split(' ')[0];
  const { first, last } = monthsInData(raw);
  const isCurrent = month === currentMonthKey();
  const canPrev = month > first;
  const canNext = month < currentMonthKey() && month < last;

  const spent = monthSpend(raw, month, CONSUMABLE_CATEGORIES);
  const spentPrev = monthSpend(raw, prevMonth(month), CONSUMABLE_CATEGORIES);

  // Topes del sheet (columna L), solo consumibles — Recibos y Ahorros no
  // tienen tope de control y quedan fuera del tracking.
  const topes = {};
  for (const r of data.calculos?.semaforo || []) {
    if (r.tope && CONSUMABLE_CATEGORIES.includes(r.categoria)) topes[r.categoria] = r.tope;
  }
  const totalTope = Object.values(topes).reduce((s, v) => s + v, 0);
  const restanteTotal = totalTope ? totalTope - spent : null;
  const delta = spentPrev > 0 ? monthDelta(spent, spentPrev) : null;
  const deltaCls = delta === null ? '' : (delta > 0 ? 'delta-up' : 'delta-down');
  const deltaText = delta === null ? '—' : `${delta > 0 ? '+' : ''}${delta}%`;

  const html = [];

  // Navegación de mes.
  html.push(`<div class="month-nav">
    <button class="icon-btn small" id="month-prev" aria-label="Mes anterior" ${canPrev ? '' : 'disabled'}>‹</button>
    <h2 class="page-title month-title">${esc(fmtMonthLabel(month))}${isCurrent ? '' : ' <span class="muted">pasado</span>'}</h2>
    <button class="icon-btn small" id="month-next" aria-label="Mes siguiente" ${canNext ? '' : 'disabled'}>›</button>
  </div>`);

  // KPI de 3 columnas: gastado · restante · vs mes pasado.
  html.push(`<div class="kpi kpi-3">
    <div class="kpi-card"><span class="kpi-label">Gastado en ${esc(monthName)}</span><span class="kpi-value">${fmtK(spent)}</span></div>
    <div class="kpi-card"><span class="kpi-label">Restante en ${esc(monthName)}</span><span class="kpi-value ${restanteTotal !== null && restanteTotal < 0 ? 'delta-up' : ''}">${restanteTotal === null ? '—' : fmtK(restanteTotal)}</span></div>
    <div class="kpi-card"><span class="kpi-label">Vs mes pasado</span><span class="kpi-value ${deltaCls}">${deltaText}</span></div>
  </div>`);

  // Consumo mensual: gastado vs el Tope del sheet (calculos, columna L),
  // solo categorías consumibles. El Tope es un presupuesto fijo, así que
  // funciona para cualquier mes — Recibos y Ahorros quedan fuera: no son
  // consumibles ni tienen tope de control.
  const consumo = deriveSemaphore(raw, month, topes);
  const elapsed = monthProgress(month, isCurrent ? new Date().getDate() : null);
  html.push('<section class="card"><h3>Consumo mensual</h3>');
  if (consumo.length) {
    for (const r of consumo) {
      html.push(gaugeRow(r.categoria, r.suma, r.tope, elapsed));
    }
  } else {
    html.push('<p class="empty">La hoja calculos no tiene valores Tope (columna L).</p>');
  }
  html.push('</section>');

  // Recibos y Ahorros: grids 3x2 de tiles (un card cada uno). Sin progreso:
  // un pago fijo es un check (pagado / sin registro).
  const todayDay = isCurrent ? new Date().getDate() : null;
  html.push('<section class="card"><h3>Recibos</h3><div class="fix-grid">');
  for (const bill of FIXED_BILLS) {
    const check = billCheck(raw, month, bill, todayDay);
    const pagado = check.estado === 'pagado';
    const estimado = billAverage(raw, bill, month);
    const monto = pagado ? check.pago.monto : estimado;
    const cls = pagado ? 'tile-ok' : (check.estado === 'atrasado' ? 'tile-late' : 'tile-gray');
    html.push(`<div class="fix-tile ${cls}">
      <span class="fix-monto">${monto === null ? '—' : fmtCRC(monto)}${pagado ? ' <span class="fix-check">✓</span>' : ''}</span>
      <span class="fix-label">${esc(bill.comercio)}</span>
    </div>`);
  }
  html.push('</div></section>');

  html.push('<section class="card"><h3>Ahorros</h3><div class="fix-grid">');
  for (const bill of FIXED_SAVINGS) {
    const check = billCheck(raw, month, bill, todayDay);
    const pagado = check.estado === 'pagado';
    const acumulado = savingsAccumulated(raw, bill, month);
    const cls = pagado ? 'tile-ok' : (check.estado === 'atrasado' ? 'tile-late' : 'tile-gray');
    html.push(`<div class="fix-tile ${cls}">
      <span class="fix-monto">${fmtCRC(acumulado)}${pagado ? ' <span class="fix-check">✓</span>' : ''}</span>
      <span class="fix-label">${esc(`${bill.descripcion} ${bill.persona}`)}</span>
    </div>`);
  }
  html.push('</div></section>');

  // Sobras del mes (solo meses cerrados): lo que sobró del Tope por
  // categoría consumible, disponible para mover a un sobre.
  if (!isCurrent) {
    const sobras = consumo.filter((r) => r.restante > 0);
    if (sobras.length) {
      html.push('<section class="card"><h3>Sobras</h3>');
      for (const s of sobras) {
        html.push(`<div class="row-main"><span>${esc(s.categoria)}</span><span class="row-value delta-down">+${fmtCRC(s.restante)}</span></div>`);
      }
      html.push('</section>');
    }
  }

  // Calendario: chips de categoría y de persona + grid de días como selector
  // + tabla. Por defecto "Todo": los colores usan solo consumibles (los
  // Recibos no pintan el día, como antes) y la tabla muestra todo el raw.
  // Elegir categoría y/o persona filtra colores (3 tonos relativos al máximo
  // de la selección) y tabla a la vez. Tocar un día agrupa (encabezado +
  // total ya filtrado) y filtra por día; "Quitar filtro" limpia solo el día.
  const dows = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const tagCats = [null, ...CATEGORY_ORDER];
  // Personas del mes visible agrupadas por la mask (Salidas/Trabajo →
  // Andrés, Médico → Mari, Express → Casa, resto → Otros), en orden
  // alfabético por su etiqueta.
  const personas = [...new Set(
    raw.filter((r) => r && r.fecha && r.fecha.startsWith(`${month}-`)).map((r) => personaBucket(r.persona))
  )].filter(Boolean)
    .sort((a, b) => (PERSONA_LABELS[a] || a).localeCompare(PERSONA_LABELS[b] || b, 'es'));
  html.push(`<section class="card"><h3>Calendario</h3>
    <div class="cal-tags" id="cal-tags">${tagCats.map((c) => {
      const label = c === null ? 'Todo' : (CATEGORIES[c]?.label || c);
      const icon = c === null ? '' : `<span class="cat-icon">${CAT_ICONS[c] || CAT_ICONS._}</span>`;
      return `<button type="button" class="cal-tag${c === null ? ' active' : ''}" data-cat="${c ?? ''}">${icon}<span class="tag-label">${esc(label)}</span></button>`;
    }).join('')}</div>
    <div class="cal-tags" id="cal-personas">${[null, ...personas].map((p) => {
      const label = p === null ? 'Todo' : (PERSONA_LABELS[p] || p);
      return `<button type="button" class="cal-tag${p === null ? ' active' : ''}" data-persona="${esc(p ?? '')}"><span class="cat-icon">${PERSON_ICON}</span><span class="tag-label">${esc(label)}</span></button>`;
    }).join('')}</div>
    <div class="cal-dows">${dows.map((d) => `<span>${d}</span>`).join('')}</div>
    <div class="cal-grid" id="cal-grid"></div>
    <div id="cal-filter"></div>
    <div id="cal-table"></div>
  </section>`);

  root.innerHTML = html.join('');

  const tagsEl = root.querySelector('#cal-tags');
  const personasEl = root.querySelector('#cal-personas');
  const gridEl = root.querySelector('#cal-grid');
  const filterEl = root.querySelector('#cal-filter');
  const tableEl = root.querySelector('#cal-table');
  let catSel = null;       // null = Todo
  let personaSel = null;   // null = Todo
  let selectedDay = null;

  const tableCats = () => (catSel ? [catSel] : null);
  const colorCats = () => (catSel ? [catSel] : CONSUMABLE_CATEGORIES);

  const renderGrid = () => {
    const grid = calendarGrid(month, monthDayTotals(raw, month, colorCats(), personaSel));
    gridEl.innerHTML = grid.map((c) => {
      if (c.empty) return '<button type="button" class="cal-cell empty"></button>';
      const selCls = c.day === selectedDay ? ' sel' : '';
      return `<button type="button" class="cal-cell lv${c.level}${selCls}" data-day="${c.day}">${c.day}</button>`;
    }).join('');
  };

  const renderTable = () => {
    if (selectedDay === null) {
      filterEl.innerHTML = '';
      const rows = monthRows(raw, month, null, tableCats(), personaSel);
      tableEl.innerHTML = rows.length ? movTable(rows) : '<p class="note">Sin movimientos ese mes.</p>';
      return;
    }
    const rows = monthRows(raw, month, selectedDay, tableCats(), personaSel);
    const total = rows.reduce((s, r) => s + (r.monto || 0), 0);
    const dayKey = `${month}-${String(selectedDay).padStart(2, '0')}`;
    filterEl.innerHTML = '<button type="button" class="filter-chip" id="cal-clear">✕ Quitar filtro</button>';
    filterEl.querySelector('#cal-clear').addEventListener('click', () => {
      selectedDay = null;
      renderGrid();
      renderTable();
    });
    const head = `<div class="cal-day-head"><span>${esc(fmtDayLabel(dayKey))}</span><strong>${fmtCRC(total)}</strong></div>`;
    tableEl.innerHTML = head + (rows.length ? movTable(rows) : '<p class="note">Sin movimientos ese día.</p>');
  };

  tagsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.cal-tag');
    if (!btn) return;
    catSel = btn.dataset.cat || null;
    tagsEl.querySelectorAll('.cal-tag').forEach((b) => b.classList.toggle('active', b === btn));
    renderGrid();
    renderTable();
  });

  personasEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.cal-tag');
    if (!btn) return;
    personaSel = btn.dataset.persona || null;
    personasEl.querySelectorAll('.cal-tag').forEach((b) => b.classList.toggle('active', b === btn));
    renderGrid();
    renderTable();
  });

  gridEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.cal-cell[data-day]');
    if (!btn) return;
    selectedDay = Number(btn.dataset.day);
    renderGrid();
    renderTable();
  });

  renderGrid();
  renderTable();

  root.querySelector('#month-prev')?.addEventListener('click', () => {
    if (canPrev) ctx.setMonth(prevMonth(month));
  });
  root.querySelector('#month-next')?.addEventListener('click', () => {
    if (canNext) ctx.setMonth(nextMonth(month));
  });
}
