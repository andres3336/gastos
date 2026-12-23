/**
 * Calendario (bloque dentro de Mes): gasto del mes actual por día + tabla de
 * movimientos. Siempre trabaja sobre el mes actual, sin navegación de meses.
 * - Selector de días (grid estilo GitHub) con filtros de categorías,
 *   personas y monto.
 * - Sin día seleccionado, la tabla se agrupa por quincena (1–15 y 16–fin).
 */

import { fmtCRC, esc } from '../format.js';
import { categoryIconSvg } from '../icons.js';
import {
  cardHead,
  currentQuincena,
  quincenaOpenState,
  sortQuincenas,
} from '../ui.js';
import {
  monthDayTotals,
  calendarGrid,
  monthRows,
  personaBucket,
  fmtDayLabel,
  fmtDateTimeLabel,
  groupByQuincena,
} from '../../lib/calc.js';
import { CATEGORIES, CONSUMABLE_CATEGORIES, PERSONA_LABELS } from '../../lib/config.js';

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
      <td class="ct-icon"><span class="cat-icon" style="color:${meta.color || 'var(--muted)'}">${categoryIconSvg(r.categoria)}</span></td>
      <td class="ct-fecha"><span class="ct-d">${esc(datePart)}</span><span class="ct-t">${esc(timePart)}</span></td>
      <td class="ct-detalle">${esc(detail)}</td>
      <td class="ct-monto">${r.estimado ? '<span class="est-chip">prom.</span>' : ''}${fmtCRC(r.monto)}</td>
    </tr>`;
  }).join('')}</tbody></table>`;
}

/**
 * Adds the Calendario card at the end of `root` and wires its filters, grid
 * and table. Always uses `month` (the current month from Mes).
 */
export function mountCalendar(root, raw, month) {
  const dows = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const monthRowsAll = (raw || []).filter((r) => r && r.fecha && r.fecha.startsWith(`${month}-`));
  const consumableRows = monthRowsAll.filter((r) => CONSUMABLE_CATEGORIES.includes(r.categoria));
  const monthCats = [...new Set(consumableRows.map((r) => r.categoria))].filter(Boolean);
  const catOptions = [...CONSUMABLE_CATEGORIES, ...monthCats.filter((c) => !CONSUMABLE_CATEGORIES.includes(c)).sort()];
  // Personas del mes agrupadas por la mask (Salidas/Trabajo → Andrés,
  // Médico → Mari, Express → Casa, resto → Otros), en orden alfabético.
  const personas = [...new Set(consumableRows.map((r) => personaBucket(r.persona)))]
    .filter(Boolean)
    .sort((a, b) => (PERSONA_LABELS[a] || a).localeCompare(PERSONA_LABELS[b] || b, 'es'));
  const amountOptions = [
    { value: 'pequena', short: 'Pequeña', label: 'Pequeña 10,000 CRC', min: 1, max: 10000 },
    { value: 'mediana', short: 'Mediana', label: 'Mediana 30,000 CRC', min: 10001, max: 30000 },
    { value: 'grande', short: 'Grande', label: 'Grande +30,000 CRC', min: 30001, max: null },
  ];

  root.insertAdjacentHTML('beforeend', `<section class="card" id="cal-section">${cardHead('Calendario')}
    <div class="cal-filters" id="cal-filters">
      <div class="cal-filter">
        <button type="button" class="cal-filter-trigger" data-toggle="cat" aria-expanded="false" aria-controls="cal-menu-cat">Categorías</button>
        <div class="cal-filter-menu" data-menu="cat" id="cal-menu-cat" hidden>
          ${catOptions.map((c) => `<label class="cal-filter-option"><input type="checkbox" value="${esc(c)}"><span class="opt-label">${esc(CATEGORIES[c]?.label || c)}</span><span class="opt-count"></span></label>`).join('')}
        </div>
      </div>
      <div class="cal-filter">
        <button type="button" class="cal-filter-trigger" data-toggle="persona" aria-expanded="false" aria-controls="cal-menu-persona">Personas</button>
        <div class="cal-filter-menu" data-menu="persona" id="cal-menu-persona" hidden>
          ${personas.map((p) => `<label class="cal-filter-option"><input type="checkbox" value="${esc(p)}"><span class="opt-label">${esc(PERSONA_LABELS[p] || p)}</span><span class="opt-count"></span></label>`).join('')}
        </div>
      </div>
      <div class="cal-filter">
        <button type="button" class="cal-filter-trigger" data-toggle="monto" aria-expanded="false" aria-controls="cal-menu-monto">Monto</button>
        <div class="cal-filter-menu" data-menu="monto" id="cal-menu-monto" hidden>
          ${amountOptions.map((o) => `<label class="cal-filter-option"><input type="radio" name="cal-amount" value="${o.value}"><span class="opt-label">${esc(o.label)}</span></label>`).join('')}
        </div>
      </div>
      <button type="button" class="filter-clear" id="cal-clear" title="Limpiar filtros" aria-label="Limpiar filtros" disabled>✕</button>
    </div>
    <div class="cal-dows">${dows.map((d) => `<span>${d}</span>`).join('')}</div>
    <div class="cal-grid" id="cal-grid"></div>
    <div id="cal-table"></div>
    <div class="cal-plain-total"><span>Subtotal categorías</span><strong id="cal-consumable-subtotal">—</strong></div>
  </section>`);

  const sectionEl = root.querySelector('#cal-section');
  const gridEl = sectionEl.querySelector('#cal-grid');
  const tableEl = sectionEl.querySelector('#cal-table');
  const consumeSubtotalEl = sectionEl.querySelector('#cal-consumable-subtotal');
  const clearEl = sectionEl.querySelector('#cal-clear');
  const amountTrigger = sectionEl.querySelector('[data-toggle="monto"]');
  const catTrigger = sectionEl.querySelector('[data-toggle="cat"]');
  const personaTrigger = sectionEl.querySelector('[data-toggle="persona"]');
  const menus = [...sectionEl.querySelectorAll('.cal-filter-menu')];
  const catMenu = sectionEl.querySelector('.cal-filter-menu[data-menu="cat"]');
  const personaMenu = sectionEl.querySelector('.cal-filter-menu[data-menu="persona"]');
  const amountMenu = sectionEl.querySelector('.cal-filter-menu[data-menu="monto"]');
  let catSel = [];       // [] = todas
  let personaSel = [];   // [] = todas
  let amountSel = null;  // null = cualquier monto
  let selectedDay = null;

  // En el mes actual se abre la quincena en curso; la quincena en curso va
  // primero. El estado se conserva al cambiar los filtros.
  const currentQ = currentQuincena();
  const qOpen = quincenaOpenState(true);

  const countBy = (rows, keyOf) => {
    const counts = new Map();
    for (const r of rows) {
      const key = keyOf(r);
      if (key) counts.set(key, (counts.get(key) || 0) + 1);
    }
    return counts;
  };

  const rowsForPersonas = () => (personaSel.length
    ? consumableRows.filter((r) => personaSel.includes(personaBucket(r.persona)))
    : consumableRows);

  const rowsForCats = () => (catSel.length
    ? consumableRows.filter((r) => catSel.includes(r.categoria))
    : consumableRows);

  const computeOptionCounts = () => ({
    cat: countBy(rowsForPersonas(), (r) => r.categoria),
    persona: countBy(rowsForCats(), (r) => personaBucket(r.persona)),
  });

  const applyOptionCounts = (menu, counts) => {
    menu.querySelectorAll('.cal-filter-option').forEach((label) => {
      const input = label.querySelector('input[type="checkbox"]');
      const n = counts.get(input.value) || 0;
      label.querySelector('.opt-count').textContent = String(n);
      input.disabled = n === 0;
      label.classList.toggle('is-disabled', n === 0);
    });
  };

  const syncFilterAvailability = () => {
    let counts = computeOptionCounts();
    // Un valor seleccionado que deja de existir al cambiar el otro filtro
    // se limpia. Se repite una vez por si el recorte cambia el otro lado.
    for (let i = 0; i < 2; i++) {
      const nextCats = catSel.filter((c) => (counts.cat.get(c) || 0) > 0);
      const nextPersonas = personaSel.filter((p) => (counts.persona.get(p) || 0) > 0);
      const changed = nextCats.length !== catSel.length || nextPersonas.length !== personaSel.length;
      catSel = nextCats;
      personaSel = nextPersonas;
      counts = computeOptionCounts();
      if (!changed) break;
    }
    applyOptionCounts(catMenu, counts.cat);
    applyOptionCounts(personaMenu, counts.persona);
    for (const menu of menus) {
      menu.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
        cb.checked = (menu.dataset.menu === 'cat' ? catSel : personaSel).includes(cb.value);
      });
    }
  };

  const tableCats = () => (catSel.length ? catSel : null);
  const tablePersonas = () => (personaSel.length ? personaSel : null);
  const colorCats = () => (catSel.length ? catSel : null);
  const amountRange = () => (amountSel ? { min: amountSel.min, max: amountSel.max } : null);

  const closeMenus = (except = null) => {
    for (const menu of menus) {
      if (menu.dataset.menu === except) continue;
      menu.hidden = true;
      const trigger = sectionEl.querySelector(`.cal-filter-trigger[data-toggle="${menu.dataset.menu}"]`);
      trigger?.setAttribute('aria-expanded', 'false');
    }
  };

  const updateFilterUi = () => {
    catTrigger.textContent = catSel.length ? `Categorías · ${catSel.length}` : 'Categorías';
    personaTrigger.textContent = personaSel.length ? `Personas · ${personaSel.length}` : 'Personas';
    catTrigger.classList.toggle('has-value', catSel.length > 0);
    personaTrigger.classList.toggle('has-value', personaSel.length > 0);
    amountTrigger.textContent = amountSel ? amountSel.short : 'Monto';
    amountTrigger.classList.toggle('has-value', amountSel !== null);
    clearEl.disabled = !(catSel.length || personaSel.length || amountSel !== null || selectedDay !== null);
  };

  const renderGrid = () => {
    const grid = calendarGrid(month, monthDayTotals(consumableRows, month, colorCats(), tablePersonas(), amountRange()));
    gridEl.innerHTML = grid.map((c) => {
      if (c.empty) return '<button type="button" class="cal-cell empty"></button>';
      const selCls = c.day === selectedDay ? ' sel' : '';
      return `<button type="button" class="cal-cell lv${c.level}${selCls}" data-day="${c.day}">${c.day}</button>`;
    }).join('');
  };

  const renderGroups = (rows) => {
    const groups = sortQuincenas(groupByQuincena(rows), currentQ);
    tableEl.innerHTML = groups.map((g) => {
      const total = g.rows.reduce((s, r) => s + (r.monto || 0), 0);
      return `<details class="collapse-group" data-q="${g.n}"${qOpen[g.n] ? ' open' : ''}>
        <summary><span>${g.label}</span><strong>${fmtCRC(total)}</strong></summary>
        ${g.rows.length ? movTable(g.rows) : '<p class="note">Sin movimientos en esta quincena.</p>'}
      </details>`;
    }).join('');
    tableEl.querySelectorAll('details.collapse-group[data-q]').forEach((d) => {
      d.addEventListener('toggle', () => { qOpen[Number(d.dataset.q)] = d.open; });
    });
  };

  const renderTable = () => {
    if (selectedDay === null) {
      const rows = monthRows(consumableRows, month, null, tableCats(), tablePersonas(), amountRange());
      consumeSubtotalEl.textContent = fmtCRC(rows.reduce((s, r) => s + (r.monto || 0), 0));
      renderGroups(rows);
      return;
    }
    const rows = monthRows(consumableRows, month, selectedDay, tableCats(), tablePersonas(), amountRange());
    const total = rows.reduce((s, r) => s + (r.monto || 0), 0);
    consumeSubtotalEl.textContent = fmtCRC(total);
    const dayKey = `${month}-${String(selectedDay).padStart(2, '0')}`;
    const head = `<div class="cal-day-head"><span>${esc(fmtDayLabel(dayKey))}</span><strong>${fmtCRC(total)}</strong></div>`;
    tableEl.innerHTML = head + (rows.length ? movTable(rows) : '<p class="note">Sin movimientos ese día.</p>');
  };

  for (const menu of menus) {
    menu.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const values = [...menu.querySelectorAll('input[type="checkbox"]:checked')].map((x) => x.value);
        if (menu.dataset.menu === 'cat') catSel = values;
        else personaSel = values;
        syncFilterAvailability();
        updateFilterUi();
        renderGrid();
        renderTable();
      });
    });
  }

  amountMenu.querySelectorAll('input[type="radio"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      amountSel = amountOptions.find((o) => o.value === radio.value) || null;
      closeMenus();
      updateFilterUi();
      renderGrid();
      renderTable();
    });
  });

  clearEl.addEventListener('click', () => {
    catSel = [];
    personaSel = [];
    amountSel = null;
    selectedDay = null;
    amountMenu.querySelectorAll('input[type="radio"]').forEach((radio) => { radio.checked = false; });
    for (const menu of menus) {
      menu.querySelectorAll('input[type="checkbox"]').forEach((cb) => { cb.checked = false; });
    }
    closeMenus();
    syncFilterAvailability();
    updateFilterUi();
    renderGrid();
    renderTable();
  });

  gridEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.cal-cell[data-day]');
    if (!btn) return;
    selectedDay = Number(btn.dataset.day);
    closeMenus();
    updateFilterUi();
    renderGrid();
    renderTable();
  });

  // Abre/cierra los desplegables y los cierra al tocar fuera de ellos.
  sectionEl.addEventListener('click', (e) => {
    const trigger = e.target.closest('.cal-filter-trigger[data-toggle]');
    if (trigger) {
      const key = trigger.dataset.toggle;
      const menu = sectionEl.querySelector(`.cal-filter-menu[data-menu="${key}"]`);
      const willOpen = menu.hidden;
      closeMenus(willOpen ? key : null);
      menu.hidden = !willOpen;
      trigger.setAttribute('aria-expanded', String(willOpen));
      return;
    }
    if (!e.target.closest('.cal-filter')) closeMenus();
  });

  syncFilterAvailability();
  updateFilterUi();
  renderGrid();
  renderTable();
}
