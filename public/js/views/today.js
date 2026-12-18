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
  dayRows,
  monthProgress,
  billCheck,
  billAverage,
  estimatedBillDate,
  savingsCycle,
  savingsTotals,
  fmtMonthLabel,
  fmtDayLabel,
} from '../../lib/calc.js';
import { CATEGORIES, CONSUMABLE_CATEGORIES, FIXED_BILLS } from '../../lib/config.js';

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
  html.push('<p class="note">Color por ritmo: verde = vas atrás del ritmo del mes · amarillo = al día · rojo = adelantado (o ya te pasaste). El % es del Tope.</p>');
  html.push('</section>');

  // Recibos del mes: filas icono | datetime | comercio | monto.
  const todayDay = isCurrent ? new Date().getDate() : null;
  html.push('<section class="card"><h3>Recibos del mes</h3>');
  for (const bill of FIXED_BILLS) {
    const check = billCheck(raw, month, bill, todayDay);
    const est = estimatedBillDate(month, bill.dia);
    const avg = billAverage(raw, bill.comercio, month);
    let icon;
    let dateText;
    let nameText;
    let montoText;
    let cls;
    if (check.estado === 'pagado') {
      icon = '✓';
      cls = 'bill-ok';
      dateText = check.pago.fechaRaw;
      nameText = bill.comercio;
      montoText = fmtCRC(check.pago.monto);
    } else if (check.estado === 'pendiente') {
      icon = '✗';
      cls = 'bill-pend';
      dateText = est;
      nameText = `${bill.comercio} [estimado]`;
      montoText = `≈ ${avg === null ? '—' : fmtCRC(avg)}`;
    } else if (check.estado === 'atrasado') {
      icon = '✗';
      cls = 'bill-late';
      dateText = est;
      nameText = `${bill.comercio} [estimado]`;
      montoText = `≈ ${avg === null ? '—' : fmtCRC(avg)}`;
    } else {
      icon = '✗';
      cls = 'bill-nopay';
      dateText = '—';
      nameText = bill.comercio;
      montoText = '—';
    }
    html.push(`<div class="bill-row ${cls}">
      <span class="bill-icon">${icon}</span>
      <span class="bill-date">${esc(dateText)}</span>
      <span class="bill-name">${esc(nameText)}</span>
      <span class="bill-monto">${esc(montoText)}</span>
    </div>`);
  }
  html.push('<p class="note">Pagado = fecha y monto reales del sheet. [estimado] = día de facturación estimado (10:00 AM) y promedio de los últimos 3 recibos. Amarillo = dentro del límite (día+3) · rojo = atrasado.</p>');
  html.push('</section>');

  // Ahorros del mes: acumulado REAL del registro manual (categoría Ahorros
  // en el raw, motivo en Comercio) dentro del ciclo dic→nov, vs la meta
  // (mensual × mes del ciclo) del sheet.
  const ciclo = savingsCycle(month);
  const metas = (data.calculos?.sobres || []).filter((s) => s.sobre === 'Ahorros');
  const reales = savingsTotals(raw, month);
  html.push(`<section class="card"><h3>Ahorros del mes · ciclo ${ciclo.cycleYear}</h3>`);
  const seen = new Set();
  const filas = [];
  for (const m of metas) {
    const real = reales.find((r) => r.motivo === m.descripcion && r.persona === m.persona);
    if (real) seen.add(`${real.motivo}|${real.persona}`);
    filas.push({
      motivo: m.descripcion,
      persona: m.persona,
      meta: m.mensual,
      real: real ? real.total : 0,
      lastRaw: real ? real.lastRaw : null,
    });
  }
  for (const r of reales) {
    if (!seen.has(`${r.motivo}|${r.persona}`)) {
      filas.push({ motivo: r.motivo, persona: r.persona, meta: null, real: r.total, lastRaw: r.lastRaw });
    }
  }
  if (filas.length) {
    for (const f of filas) {
      const alDia = f.meta === null || f.real >= f.meta;
      const cls = alDia ? 'bill-ok' : 'bill-pend';
      const icon = alDia ? '✓' : '✗';
      const montoText = f.meta === null ? fmtCRC(f.real) : `${fmtCRC(f.real)} | ${fmtCRC(f.meta)}`;
      html.push(`<div class="bill-row ${cls}">
        <span class="bill-icon">${icon}</span>
        <span class="bill-date">${esc(f.lastRaw || '—')}</span>
        <span class="bill-name">${esc(`${f.motivo} ${f.persona}`)}</span>
        <span class="bill-monto">${esc(montoText)}</span>
      </div>`);
    }
    html.push('<p class="note">Acumulado real (registro manual, incluye abonos extraordinarios) | meta = mensual × mes del ciclo (dic = mes 1). Verde = al día · amarillo = vas atrás.</p>');
  } else {
    html.push('<p class="empty">Sin filas de ahorros todavía.</p>');
  }
  html.push('</section>');

  // Sobras del mes (solo meses cerrados): lo que sobró del Tope por
  // categoría, disponible para abonos extraordinarios.
  if (!isCurrent) {
    const sobras = consumo.filter((r) => r.restante > 0);
    if (sobras.length) {
      html.push('<section class="card"><h3>Sobras para abonos extraordinarios</h3>');
      for (const s of sobras) {
        html.push(`<div class="row-main"><span>${esc(s.categoria)}</span><span class="row-value delta-down">+${fmtCRC(s.restante)}</span></div>`);
      }
      html.push('<p class="note">Lo que sobró del Tope este mes: movelo al sobre que querás y registralo en el sheet como Abono Extraordinario (Ahorros). Plata con nombre no se gasta.</p>');
      html.push('</section>');
    }
  }

  // Calendario de gasto (estilo GitHub): tres tonos fijos relativos al día
  // de mayor gasto del mes — verde = tranquilo, amarillo = medio, rojo =
  // gasto fuerte. Solo categorías consumibles: los recibos no pintan el día.
  // Todos los meses se asumen de 31 días.
  const grid = calendarGrid(month, monthDayTotals(raw, month, CONSUMABLE_CATEGORIES));
  const dows = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  html.push(`<section class="card"><h3>Calendario de gasto</h3>
    <div class="cal-dows">${dows.map((d) => `<span>${d}</span>`).join('')}</div>
    <div class="cal-grid">
      ${grid.map((c) => {
        const cls = c.empty ? 'cal-cell empty' : `cal-cell lv${c.level}`;
        const dayAttr = c.empty ? '' : ` data-day="${c.day}" data-total="${c.total}"`;
        return `<button type="button" class="${cls}"${dayAttr}>${c.day ?? ''}</button>`;
      }).join('')}
    </div>
    <div class="cal-detail" id="cal-detail">Tocá un día para ver el gasto.</div>
    <div id="cal-rows"></div>
    <div class="cal-legend"><span class="muted">Menos</span><span class="cal-cell lv1"></span><span class="cal-cell lv2"></span><span class="cal-cell lv3"></span><span class="muted">Más</span></div>
    <p class="note">Tres tonos fijos según el día de mayor gasto del mes: verde = tranquilo · amarillo = medio · rojo = gasto fuerte. Apagada = sin gasto consumible ese día.</p>
  </section>`);

  root.innerHTML = html.join('');

  const detailEl = root.querySelector('#cal-detail');
  const rowsEl = root.querySelector('#cal-rows');
  const showDay = (btn) => {
    const day = Number(btn.dataset.day);
    const total = Number(btn.dataset.total);
    if (detailEl) {
      detailEl.textContent = `${fmtDayLabel(`${month}-${String(day).padStart(2, '0')}`)} · ${fmtCRC(total)}`;
    }
    if (rowsEl) {
      const rows = dayRows(raw, month, day, CONSUMABLE_CATEGORIES);
      if (!rows.length) {
        rowsEl.innerHTML = '<p class="note">Sin movimientos ese día.</p>';
      } else {
        rowsEl.innerHTML = `<ul class="entry-list">${rows.map((r) => {
          const meta = CATEGORIES[r.categoria] || {};
          const where = r.comercio || r.descripcion;
          return `<li>
            <span class="chip" style="border-color:${meta.color}">${esc(meta.label || r.categoria)}</span>
            <div class="entry-main"><span class="muted">${esc(r.fechaRaw)}</span> ${esc(where)}${r.descripcion && r.comercio ? ` <span class="muted">— ${esc(r.descripcion)}</span>` : ''}</div>
            <strong>${fmtCRC(r.monto)}</strong>
          </li>`;
        }).join('')}</ul>`;
      }
    }
    root.querySelectorAll('.cal-cell').forEach((b) => b.classList.remove('sel'));
    btn.classList.add('sel');
  };

  root.querySelectorAll('.cal-cell[data-day]').forEach((btn) => {
    btn.addEventListener('click', () => showDay(btn));
  });

  // En el mes actual, preseleccionar hoy.
  if (isCurrent) {
    root.querySelector(`.cal-cell[data-day="${new Date().getDate()}"]`)?.click();
  }

  root.querySelector('#month-prev')?.addEventListener('click', () => {
    if (canPrev) ctx.setMonth(prevMonth(month));
  });
  root.querySelector('#month-next')?.addEventListener('click', () => {
    if (canNext) ctx.setMonth(nextMonth(month));
  });
}
