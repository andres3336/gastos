/**
 * Mes: budget-first view. It keeps its label and wallet icon.
 *
 * - Presupuesto: table with rows Ahorros, Comida, Extras, Recibos, Super,
 *   Viajes and Restante. Available (tope − gastado) shows negative values in
 *   red without a plus sign; amounts are shown in thousands. Consumo is a
 *   sparkline of daily spend across the 31 days of the month.
 * - Sobres: same table format for Recibos (one row per service) plus every
 *   Ahorros group (Ahorros/Sobres/BCR treated as one monthly payment on day
 *   1). Rows are sorted by day then name. Recibos use the sheet's monthly
 *   budget as Sobre and previous months as the Consumo trend; every Ahorros row
 *   uses its monthly target and the daily trend 1–31 like Presupuesto.
 */

import { fmtK, fmtCRC, esc, fmtSignedThousands } from '../format.js';
import {
  emptyState,
  cardHead,
  currentQuincena,
  quincenaOpenState,
  sortQuincenas,
} from '../ui.js';
import {
  currentMonthKey,
  monthDistributionBreakdown,
  budgetDistribution,
  budgetCardItems,
  budgetTone,
  billExpected,
  billMonthlyForecast,
  billRows,
  monthKey,
  monthWindow,
  prevMonth,
  savingsCyclePivot,
  savingsTarget,
  categoryDonut,
  merchantBreakdown,
  humanizeText,
  groupByQuincena,
  personaBucket,
  transactionsMonthRows,
} from '../../lib/calc.js';
import { CATEGORIES, FIXED_BILLS, FIXED_SAVINGS, PERSONA_LABELS } from '../../lib/config.js';
import { categoryIconSvg, personColor, groupColor } from '../icons.js';

const TONE_WORDS = { green: 'verde', yellow: 'amarillo', red: 'rojo' };
const WARNING_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2.5 20h19L12 3z"/><path d="M12 9v5M12 17h.01"/></svg>';
const CLOCK_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';

/** Colored category icon used in the Presupuesto/Sobres tables. */
function categoryIconHtml(label) {
  const key = label === 'Restante' ? null : label;
  const color = key && CATEGORIES[key] ? CATEGORIES[key].color : 'var(--muted)';
  return `<span class="mes2-budget-icon" style="color:${color}" aria-hidden="true">${categoryIconSvg(key || 'Restante')}</span>`;
}

export function render(root, state) {
  const data = state.data;
  if (!data) {
    root.innerHTML = emptyState();
    return;
  }

  const raw = data.raw;
  // Mes siempre muestra el mes actual; no toca el mes compartido de las otras
  // pestañas.
  const month = currentMonthKey();
  const breakdown = monthDistributionBreakdown(raw, month);
  const budget = budgetDistribution(data.calculos);

  root.innerHTML = [
    budgetCardHtml(raw, month, breakdown, budget),
    sobresCardHtml(raw, data.calculos, month),
    categoriesBalanceTableHtml(raw, data.calculos, month),
    transactionsCardHtml(raw, month),
  ].join('');
  bindTransactionFilters(root, raw, month);
}

function txPersonLabel(persona) {
  const raw = String(persona || '').trim();
  if (!raw) return '';
  if (raw === 'Medico') return 'Médico';
  return PERSONA_LABELS[raw] || humanizeText(raw);
}

function txRouteLabel(descripcion) {
  return humanizeText(String(descripcion || '')).replace(/ - /g, ' → ');
}

const TX_MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

/** "YYYY-MM-DDTHH:mm" -> { date: "Dic 06", time: "HH:mm tt" }. */
function fmtTxDate(fecha) {
  const s = String(fecha || '');
  const [y, m, d] = s.slice(0, 10).split('-');
  const [hh, mm] = s.slice(11, 16).split(':').map(Number);
  if (!y || !m || !d || Number.isNaN(hh) || Number.isNaN(mm)) {
    return { date: s, time: '' };
  }
  const ampm = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 || 12;
  return {
    date: `${TX_MONTHS[Number(m) - 1]} ${String(d).padStart(2, '0')}`,
    time: `${String(h12).padStart(2, '0')}:${String(mm).padStart(2, '0')} ${ampm}`,
  };
}

const TX_AMOUNT_OPTIONS = [
  { value: 'pequena', short: 'Pequeña', label: 'Pequeña 10,000 CRC', min: 1, max: 10000 },
  { value: 'mediana', short: 'Mediana', label: 'Mediana 30,000 CRC', min: 10001, max: 30000 },
  { value: 'grande', short: 'Grande', label: 'Grande +30,000 CRC', min: 30001, max: null },
];

const txFilter = { cats: [], personas: [], amount: null, query: '' };

function txNorm(value) {
  return String(value ?? '')
    .trim()
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function monthTxRows(raw, month) {
  return transactionsMonthRows(raw, month);
}

function txRowHtml(r) {
  const when = fmtTxDate(r.fecha);
  const color = CATEGORIES[r.categoria]?.color || 'var(--muted)';
  const isSuper = r.categoria === 'Super';
  const main = r.categoria === 'Viajes'
    ? (txRouteLabel(r.descripcion) || humanizeText(r.comercio) || '—')
    : (humanizeText(r.comercio) || humanizeText(r.descripcion) || '—');
  let sub;
  if (r.categoria === 'Viajes') {
    sub = [txPersonLabel(r.persona), humanizeText(r.comercio)].filter(Boolean).join(' · ');
  } else if (isSuper && r.itemCount) {
    const countLabel = r.itemCount === 1 ? '1 artículo' : `${r.itemCount} artículos`;
    sub = [txPersonLabel(r.persona), countLabel].filter(Boolean).join(' · ');
  } else {
    sub = [txPersonLabel(r.persona), humanizeText(r.descripcion)].filter(Boolean).join(' · ');
  }
  const fullDetail = sub ? `${main} · ${sub}` : main;
  return `<tr>
    <td class="ct-icon"><span class="cat-icon" style="color:${color}">${categoryIconSvg(r.categoria)}</span></td>
    <td class="ct-fecha"><span class="ct-d">${esc(when.date)}</span>${when.time ? `<span class="ct-t">${esc(when.time)}</span>` : ''}</td>
    <td class="ct-detalle" title="${esc(fullDetail)}"><span class="mes2-tx-main">${esc(main)}</span>${sub ? `<span class="mes2-tx-sub"> · ${esc(sub)}</span>` : ''}</td>
    <td class="ct-monto">${fmtCRC(r.monto)}</td>
  </tr>`;
}

function transactionsBodyHtml(rows, month) {
  if (!rows.length) {
    const filtered = txFilter.cats.length || txFilter.personas.length
      || txFilter.amount !== null || txFilter.query.trim();
    return `<p class="note">${filtered ? 'Sin transacciones con esos filtros.' : 'Sin transacciones este mes.'}</p>`;
  }
  const qOpen = quincenaOpenState(true);
  const groups = sortQuincenas(groupByQuincena(rows), currentQuincena());
  return groups.map((group) => {
    const total = group.rows.reduce((sum, r) => (
      r.categoria === 'Sobres' || r.categoria === 'Recibos' || r.categoria === 'Ahorros'
        ? sum
        : sum + (r.monto || 0)
    ), 0);
    return `<details class="collapse-group"${qOpen[group.n] ? ' open' : ''}>
      <summary><span>${group.label}</span><strong>${fmtCRC(total)}</strong></summary>
      ${group.rows.length
        ? `<table class="cal-table mes2-tx-table">
            <thead><tr>
              <th class="ct-icon" scope="col" aria-label="Categoría"></th>
              <th class="ct-fecha" scope="col">Fecha</th>
              <th scope="col">Detalle</th>
              <th class="ct-monto num" scope="col">Monto</th>
            </tr></thead>
            <tbody>${group.rows.map(txRowHtml).join('')}</tbody>
          </table>`
        : '<p class="note">Sin transacciones en esta quincena.</p>'}
    </details>`;
  }).join('');
}

function txCategoryOptions(rows) {
  const present = [...new Set(rows.map((r) => r.categoria).filter(Boolean))];
  return [...Object.keys(CATEGORIES), ...present.filter((c) => !CATEGORIES[c])]
    .sort((a, b) => a.localeCompare(b, 'es'));
}

function txPersonaOptions(rows) {
  return [...new Set(rows.map((r) => personaBucket(r.persona)).filter(Boolean))]
    .sort((a, b) => (PERSONA_LABELS[a] || a).localeCompare(PERSONA_LABELS[b] || b, 'es'));
}

function transactionsFiltersHtml(catOptions, personaOptions) {
  const active = txFilter.cats.length || txFilter.personas.length
    || txFilter.amount !== null || txFilter.query.trim();
  return `<div class="cal-filters" id="mes-tx-filters">
    <div class="cal-filter">
      <button type="button" class="cal-filter-trigger${txFilter.cats.length ? ' has-value' : ''}" data-toggle="cat" aria-expanded="false" aria-controls="mes-tx-menu-cat">${txFilter.cats.length ? `Categorías · ${txFilter.cats.length}` : 'Categorías'}</button>
      <div class="cal-filter-menu" data-menu="cat" id="mes-tx-menu-cat" hidden>
        ${catOptions.map((c) => `<label class="cal-filter-option"><input type="checkbox" value="${esc(c)}"${txFilter.cats.includes(c) ? ' checked' : ''}><span class="opt-label">${esc(CATEGORIES[c]?.label || c)}</span><span class="opt-count"></span></label>`).join('')}
      </div>
    </div>
    <div class="cal-filter">
      <button type="button" class="cal-filter-trigger${txFilter.personas.length ? ' has-value' : ''}" data-toggle="persona" aria-expanded="false" aria-controls="mes-tx-menu-persona">${txFilter.personas.length ? `Personas · ${txFilter.personas.length}` : 'Personas'}</button>
      <div class="cal-filter-menu" data-menu="persona" id="mes-tx-menu-persona" hidden>
        ${personaOptions.map((p) => `<label class="cal-filter-option"><input type="checkbox" value="${esc(p)}"${txFilter.personas.includes(p) ? ' checked' : ''}><span class="opt-label">${esc(PERSONA_LABELS[p] || p)}</span><span class="opt-count"></span></label>`).join('')}
      </div>
    </div>
    <div class="cal-filter">
      <button type="button" class="cal-filter-trigger${txFilter.amount ? ' has-value' : ''}" data-toggle="monto" aria-expanded="false" aria-controls="mes-tx-menu-monto">${txFilter.amount ? txFilter.amount.short : 'Monto'}</button>
      <div class="cal-filter-menu" data-menu="monto" id="mes-tx-menu-monto" hidden>
        ${TX_AMOUNT_OPTIONS.map((o) => `<label class="cal-filter-option"><input type="radio" name="mes-tx-amount" value="${o.value}"${txFilter.amount?.value === o.value ? ' checked' : ''}><span class="opt-label">${esc(o.label)}</span></label>`).join('')}
      </div>
    </div>
    <button type="button" class="filter-clear" id="mes-tx-clear" title="Limpiar filtros" aria-label="Limpiar filtros"${active ? '' : ' disabled'}>✕</button>
  </div>`;
}

/** All categories transactions for the current month (quincena-collapsible). */
function transactionsCardHtml(raw, month) {
  const rows = monthTxRows(raw, month);
  const head = cardHead('Transacciones', { hint: `Cantidad ${rows.length}` });
  const filters = transactionsFiltersHtml(txCategoryOptions(rows), txPersonaOptions(rows));
  return `<section class="card" id="mes-tx-card">
    ${head}
    ${filters}
    <div class="mes2-tx-search-wrap">
      <input id="mes-tx-search" class="mes2-tx-search" type="search" placeholder="Buscar transacciones…" aria-label="Buscar transacciones" autocomplete="off" value="${esc(txFilter.query)}">
    </div>
    <div id="mes-tx-body">${transactionsBodyHtml(rows, month)}</div>
  </section>`;
}

function bindTransactionFilters(root, raw, month) {
  const allRows = monthTxRows(raw, month);
  const section = root.querySelector('#mes-tx-card');
  if (!section) return;
  const filtersEl = section.querySelector('#mes-tx-filters');
  const bodyEl = section.querySelector('#mes-tx-body');
  const hintEl = section.querySelector('.card-hint');
  const clearEl = section.querySelector('#mes-tx-clear');
  const searchEl = section.querySelector('#mes-tx-search');
  const catTrigger = section.querySelector('[data-toggle="cat"]');
  const personaTrigger = section.querySelector('[data-toggle="persona"]');
  const amountTrigger = section.querySelector('[data-toggle="monto"]');
  const menus = [...section.querySelectorAll('.cal-filter-menu')];
  const catMenu = section.querySelector('.cal-filter-menu[data-menu="cat"]');
  const personaMenu = section.querySelector('.cal-filter-menu[data-menu="persona"]');
  const amountMenu = section.querySelector('.cal-filter-menu[data-menu="monto"]');

  const inAmount = (r, amount) => {
    if (!amount) return true;
    const value = r.monto || 0;
    return value >= (amount.min ?? Number.NEGATIVE_INFINITY)
      && (amount.max === null || amount.max === undefined || value <= amount.max);
  };
  const matchesCats = (r) => !txFilter.cats.length || txFilter.cats.includes(r.categoria);
  const matchesPersonas = (r) => !txFilter.personas.length
    || txFilter.personas.includes(personaBucket(r.persona));
  const matchesAmount = (r) => inAmount(r, txFilter.amount);
  const matchesQuery = (r) => {
    const needle = txNorm(txFilter.query);
    if (!needle) return true;
    const haystack = txNorm([
      r.categoria,
      CATEGORIES[r.categoria]?.label,
      r.comercio,
      r.descripcion,
      r.productos,
      r.persona,
      PERSONA_LABELS[r.persona],
    ].filter(Boolean).join(' '));
    return haystack.includes(needle);
  };

  const closeMenus = (except = null) => {
    for (const menu of menus) {
      if (menu.dataset.menu === except) continue;
      menu.hidden = true;
      const trigger = section.querySelector(`.cal-filter-trigger[data-toggle="${menu.dataset.menu}"]`);
      trigger?.setAttribute('aria-expanded', 'false');
    }
  };

  const countBy = (rows, keyOf) => {
    const counts = new Map();
    for (const r of rows) {
      const key = keyOf(r);
      if (key) counts.set(key, (counts.get(key) || 0) + 1);
    }
    return counts;
  };
  const applyCounts = (menu, counts) => {
    menu.querySelectorAll('.cal-filter-option').forEach((label) => {
      const input = label.querySelector('input[type="checkbox"]');
      if (!input) return;
      const n = counts.get(input.value) || 0;
      label.querySelector('.opt-count').textContent = String(n);
      input.disabled = n === 0;
      label.classList.toggle('is-disabled', n === 0);
    });
  };

  const syncAvailability = () => {
    let catCounts = countBy(
      allRows.filter((r) => matchesPersonas(r) && matchesAmount(r)),
      (r) => r.categoria,
    );
    let personCounts = countBy(
      allRows.filter((r) => matchesCats(r) && matchesAmount(r)),
      (r) => personaBucket(r.persona),
    );
    txFilter.cats = txFilter.cats.filter((c) => (catCounts.get(c) || 0) > 0);
    txFilter.personas = txFilter.personas.filter((p) => (personCounts.get(p) || 0) > 0);
    catCounts = countBy(
      allRows.filter((r) => matchesPersonas(r) && matchesAmount(r)),
      (r) => r.categoria,
    );
    personCounts = countBy(
      allRows.filter((r) => matchesCats(r) && matchesAmount(r)),
      (r) => personaBucket(r.persona),
    );
    applyCounts(catMenu, catCounts);
    applyCounts(personaMenu, personCounts);
    catMenu.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      cb.checked = txFilter.cats.includes(cb.value);
    });
    personaMenu.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      cb.checked = txFilter.personas.includes(cb.value);
    });
  };

  const updateUi = () => {
    catTrigger.textContent = txFilter.cats.length ? `Categorías · ${txFilter.cats.length}` : 'Categorías';
    personaTrigger.textContent = txFilter.personas.length ? `Personas · ${txFilter.personas.length}` : 'Personas';
    catTrigger.classList.toggle('has-value', txFilter.cats.length > 0);
    personaTrigger.classList.toggle('has-value', txFilter.personas.length > 0);
    amountTrigger.textContent = txFilter.amount ? txFilter.amount.short : 'Monto';
    amountTrigger.classList.toggle('has-value', txFilter.amount !== null);
    clearEl.disabled = !(txFilter.cats.length || txFilter.personas.length
      || txFilter.amount !== null || txFilter.query.trim());
    const filtered = allRows.filter((r) => (
      matchesCats(r) && matchesPersonas(r) && matchesAmount(r) && matchesQuery(r)
    ));
    if (hintEl) hintEl.textContent = `Cantidad ${filtered.length}`;
    bodyEl.innerHTML = transactionsBodyHtml(filtered, month);
  };

  catMenu.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
    cb.addEventListener('change', () => {
      txFilter.cats = [...catMenu.querySelectorAll('input[type="checkbox"]:checked')].map((x) => x.value);
      syncAvailability();
      updateUi();
    });
  });
  personaMenu.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
    cb.addEventListener('change', () => {
      txFilter.personas = [...personaMenu.querySelectorAll('input[type="checkbox"]:checked')].map((x) => x.value);
      syncAvailability();
      updateUi();
    });
  });
  amountMenu.querySelectorAll('input[type="radio"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      txFilter.amount = TX_AMOUNT_OPTIONS.find((o) => o.value === radio.value) || null;
      closeMenus();
      syncAvailability();
      updateUi();
    });
  });
  searchEl?.addEventListener('input', () => {
    txFilter.query = searchEl.value;
    updateUi();
  });

  clearEl.addEventListener('click', () => {
    txFilter.cats = [];
    txFilter.personas = [];
    txFilter.amount = null;
    txFilter.query = '';
    if (searchEl) searchEl.value = '';
    amountMenu.querySelectorAll('input[type="radio"]').forEach((radio) => { radio.checked = false; });
    for (const menu of menus) {
      menu.querySelectorAll('input[type="checkbox"]').forEach((cb) => { cb.checked = false; });
    }
    closeMenus();
    syncAvailability();
    updateUi();
  });

  filtersEl.addEventListener('click', (e) => {
    const trigger = e.target.closest('.cal-filter-trigger[data-toggle]');
    if (trigger) {
      const key = trigger.dataset.toggle;
      const menu = section.querySelector(`.cal-filter-menu[data-menu="${key}"]`);
      const willOpen = menu.hidden;
      closeMenus(willOpen ? key : null);
      menu.hidden = !willOpen;
      trigger.setAttribute('aria-expanded', String(willOpen));
      return;
    }
    if (!e.target.closest('.cal-filter')) closeMenus();
  });
  if (root._txDocClick) document.removeEventListener('click', root._txDocClick);
  root._txDocClick = (e) => {
    if (!e.target.closest('#mes-tx-filters')) closeMenus();
  };
  document.addEventListener('click', root._txDocClick);

  syncAvailability();
  updateUi();
}

const CATEGORY_BALANCE_ORDER = ['Comida', 'Extras', 'Super', 'Viajes'];

/** Combined Categories table: one group per category, one row per detail. */
function categoriesBalanceTableHtml(raw, calculos, month) {
  const groups = CATEGORY_BALANCE_ORDER.map((category) => {
    let donut;
    if (category === 'Super') {
      // Super slices by comercio (Pali, etc.), not by product group.
      const superRows = (raw || []).filter((r) => (
        r && r.categoria === 'Super' && r.fecha && monthKey(r.fecha) === month
      ));
      const commerce = merchantBreakdown(superRows).map((entry) => ({
        grupo: entry.comercio,
        total: entry.total,
      }));
      donut = categoryDonut(raw, calculos, month, 'Super', { groups: commerce });
    } else {
      donut = categoryDonut(raw, calculos, month, category);
    }
    const labelFor = (slice) => {
      if (slice.kind === 'restante' || category === 'Super') return slice.label;
      if (slice.key === 'Medico') return 'Médico';
      return PERSONA_LABELS[slice.key] || slice.key;
    };
    const colorFor = (slice) => {
      if (slice.kind === 'restante') return 'var(--cat-restante)';
      return category === 'Super' ? groupColor(slice.key) : personColor(slice.key);
    };
    const slices = donut.slices.map((slice) => {
      const label = labelFor(slice);
      const pct = donut.base > 0 ? Math.round((slice.total / donut.base) * 100) : 0;
      return {
        label,
        key: slice.key,
        kind: slice.kind,
        total: slice.total,
        color: colorFor(slice),
        pct,
        tip: `${label} · ${pct}% · ${fmtCRC(slice.total)}`,
      };
    });
    return { category, donut, slices };
  });

  const body = groups.map(({ category, donut, slices }) => {
    const centerTotal = donut.tope > 0 ? fmtK(donut.tope) : '—';
    const centerPct = donut.pct === null ? '—' : `${donut.pct}%`;
    const tone = donut.tope > 0 ? budgetTone(donut.gastado, donut.tope) : null;
    const toneClass = tone ? `is-${tone}` : 'is-neutral';
    const categoryRows = (raw || []).filter((r) => (
      r && r.categoria === category && r.fecha && monthKey(r.fecha) === month
    ));
    const rows = slices.length
      ? slices.map((slice, idx) => {
        let sliceRows = categoryRows;
        if (slice.kind !== 'restante') {
          if (category === 'Super') {
            const key = String(slice.key || '').trim().toLowerCase() || '?';
            sliceRows = categoryRows.filter((r) => (
              (String(r.comercio || '').trim().toLowerCase() || '?') === key
            ));
          } else {
            const key = String(slice.key || '').trim() || '?';
            sliceRows = categoryRows.filter((r) => (
              (String(r.persona || '').trim() || '?') === key
            ));
          }
        }
        const spark = sparklineHtml(dailyRowsSeries(sliceRows, month), slice.label, toneClass, {
          seriesLabel: 'consumo diario 1–31',
        });
        const rowClasses = [
          donut.over ? 'is-over' : '',
          slice.kind === 'restante' ? 'is-rest-row' : '',
        ].filter(Boolean).join(' ');
        return `<tr${rowClasses ? ` class="${rowClasses}"` : ''}>
          ${idx === 0 ? `<th scope="rowgroup" rowspan="${slices.length}" class="mes2-cat-group">
            <span class="mes2-budget-cat">${categoryIconHtml(category)}${esc(category)}</span>
            <span class="mes2-cat-group-meta">${fmtK(donut.gastado)} / ${centerTotal} · ${centerPct}</span>
          </th>` : ''}
          <td class="num mes2-cat-detail" title="${esc(slice.tip)}">${esc(slice.label)}</td>
          <td class="num">${fmtK(slice.total)}</td>
          <td class="num mes2-budget-pct">${slice.pct}%</td>
          <td class="mes2-budget-consumo-cell">${spark}</td>
        </tr>`;
      }).join('')
      : `<tr><th scope="rowgroup" class="mes2-cat-group"><span class="mes2-budget-cat">${categoryIconHtml(category)}${esc(category)}</span></th><td class="mes2-cat-detail">Sin consumo</td><td class="num">—</td><td class="num">—</td><td class="mes2-budget-consumo-cell">—</td></tr>`;
    return rows;
  }).join('');

  const total = groups.reduce((sum, { slices }) => (
    sum + slices
      .filter((slice) => slice.kind !== 'restante')
      .reduce((subtotal, slice) => subtotal + slice.total, 0)
  ), 0);

  return `<section class="card mes2-budget-card mes2-categories-card">
    ${cardHead('Categorías', { hint: total > 0 ? `Total ${fmtK(total)}` : '' })}
    <table class="table mes2-budget-table mes2-categories-table" aria-label="Categorías: consumo de Comida, Extras, Super y Viajes por persona o comercio, con monto, porcentaje y consumo diario">
      <thead><tr><th scope="col">Categoría</th><th scope="col" class="num">Detalle</th><th scope="col" class="num">Monto</th><th scope="col" class="num">Porcentaje</th><th scope="col" class="mes2-budget-consumo-head">Consumo</th></tr></thead>
      <tbody>${body}</tbody>
    </table>
  </section>`;
}

/**
 * Presupuesto: table in alphabetical order with Restante at the end.
 * Columns: category, disponible (tope − gastado, signed), % spent, spent,
 * presupuesto and Consumo sparkline (days 1–31). Restante is the sum of
 * the category rows in every column (sobre, gastado, disponible and %).
 */
function budgetCardHtml(raw, month, breakdown, budget) {
  const totalBudget = budget.total || 0;
  const items = budgetCardItems(breakdown, budget);
  const allCategories = items.filter((item) => !item.rest).map((item) => item.label);
  const seriesByCategory = new Map();
  const seriesFor = (labels) => {
    const key = labels.join('|');
    if (!seriesByCategory.has(key)) {
      seriesByCategory.set(key, dailyConsumption(raw, month, labels));
    }
    return seriesByCategory.get(key);
  };

  const itemTitle = (item) => {
    const toneText = item.tone ? ` · ${TONE_WORDS[item.tone]}` : '';
    const disponible = item.disponible === null
      ? 'sin tope'
      : `disponible ${fmtCRC(item.disponible)} colones`;
    const topeText = item.tope > 0 ? ` de ${fmtCRC(item.tope)}` : '';
    const pctText = item.pct !== null ? ` · ${item.pct}% del tope` : '';
    if (item.rest) {
      return `Restante: ${disponible} · gastado ${fmtCRC(item.spent)} de ${fmtCRC(item.tope)}${pctText}${toneText}`;
    }
    return `${item.label}: ${disponible}${topeText} · gastado ${fmtCRC(item.spent)}${pctText}${toneText}`;
  };

  const rows = items.map((item) => {
    const negative = item.disponibleK !== null && item.disponibleK < 0;
    const availableClass = negative ? ' is-negative' : '';
    const toneClass = item.tone ? `is-${item.tone}` : 'is-neutral';
    const available = fmtSignedThousands(item.disponibleK).replace(/^\+/, '');
    const pct = item.pct !== null ? `${item.pct}%` : '—';
    const tope = item.topeK > 0 ? item.topeK : '—';
    const title = itemTitle(item);
    const series = seriesFor(item.rest ? allCategories : [item.label]);
    const spark = sparklineHtml(series, item.label, toneClass);
    return `<tr class="mes2-budget-row${item.rest ? ' mes2-budget-rest' : ''}${negative ? ' is-over' : ''}" title="${esc(title)}" aria-label="${esc(title)}">
      <th scope="row"><span class="mes2-budget-cat">${categoryIconHtml(item.label)}${esc(item.label)}${negative ? `<span class="mes2-budget-warn" title="Sin disponible">${WARNING_ICON}</span>` : ''}</span></th>
      <td class="num mes2-budget-available${availableClass}">${available}</td>
      <td class="num mes2-budget-pct">${pct}</td>
      <td class="num">${item.spentK}</td>
      <td class="num">${tope}</td>
      <td class="mes2-budget-consumo-cell">${spark}</td>
    </tr>`;
  }).join('');

  return `<section class="card mes2-budget-card">
    ${cardHead('Presupuesto', { hint: totalBudget ? `Total ${fmtK(totalBudget)}` : '' })}
    <table class="table mes2-budget-table" aria-label="Presupuesto por categoría: disponible, porcentaje gastado, gastado, sobre y consumo diario en miles">
      <thead><tr><th scope="col">Categoría</th><th scope="col" class="num">Disponible</th><th scope="col" class="num">Porcentaje</th><th scope="col" class="num">Gastado</th><th scope="col" class="num">Sobre</th><th scope="col" class="mes2-budget-consumo-head">Consumo</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </section>`;
}

/**
 * Sobres: Recibos services + every Ahorros group (one monthly payment each).
 * Same table format as Presupuesto, with Persona and Día columns, sorted by
 * day then A-Z. Recibos trends use the previous 6 months; Ahorros uses the
 * cycle accumulated. Sparklines stay neutral unless spent > sobre (red).
 */
function sobresCardHtml(raw, calculos, month) {
  const todayDay = new Date().getDate();
  const previousMonths = monthWindow(prevMonth(month), 6);
  const sumRowsInMonth = (rows, targetMonth) => rows
    .filter((r) => r && r.fecha && monthKey(r.fecha) === targetMonth)
    .reduce((sum, r) => sum + (r.monto || 0), 0);

  const sheetPerson = (bill) => {
    const desc = bill.meta || bill.comercio;
    const row = (calculos?.sobres || []).find((r) => (
      String(r.sobre || '').trim().toLowerCase() === 'recibos'
      && r.descripcion === desc
      && (!bill.persona || r.persona === bill.persona)
    ));
    return row?.persona || null;
  };
  const latestPerson = (rows) => {
    const latest = [...rows]
      .filter((r) => r && r.fecha && r.persona)
      .sort((a, b) => (a.fecha < b.fecha ? 1 : -1))[0];
    return latest?.persona || null;
  };
  const personLabel = (persona) => (
    persona ? (PERSONA_LABELS[persona] || persona) : '—'
  );

  const billItems = FIXED_BILLS.map((bill) => {
    const rows = billRows(raw, bill);
    const monthRows = rows.filter((r) => r && r.fecha && monthKey(r.fecha) === month);
    const gastado = monthRows.reduce((sum, r) => sum + (r.monto || 0), 0);
    // Sobre = presupuesto mensual del sheet (columna D); el pronóstico
    // (promedio para variables) solo queda como fallback si falta en el sheet.
    const sobre = billExpected(calculos, bill) ?? billMonthlyForecast(raw, calculos, bill, month);
    return {
      label: bill.comercio,
      person: personLabel(latestPerson(rows) || sheetPerson(bill)),
      day: bill.dia,
      sobre,
      gastado,
      paid: monthRows.length > 0,
      trend: previousMonths.map((m) => sumRowsInMonth(rows, m)),
      savings: false,
    };
  });

  const savingsPivot = savingsCyclePivot(raw, calculos, month, FIXED_SAVINGS);
  const savingsItems = savingsPivot.rows.map(({ bill, monthly }) => {
    const rows = billRows(raw, bill);
    const monthRows = rows.filter((r) => r && r.fecha && monthKey(r.fecha) === month);
    const gastado = monthRows.reduce((sum, r) => sum + (r.monto || 0), 0);
    const target = savingsTarget(calculos, bill);
    const sobre = typeof target === 'number' && target > 0
      ? Math.round(target / 12)
      : monthly;
    return {
      label: bill.descripcion,
      person: personLabel(bill.persona),
      day: 1,
      sobre,
      gastado,
      paid: monthRows.length > 0,
      trend: dailyRowsSeries(rows, month),
      savings: true,
    };
  });

  const items = [...billItems, ...savingsItems].sort((a, b) => (
    a.day - b.day
    || a.label.localeCompare(b.label, 'es')
    || a.person.localeCompare(b.person, 'es')
  ));
  const totalSobre = items.reduce((sum, item) => sum + (item.sobre || 0), 0);

  const itemTitle = (item) => {
    const sobre = item.sobre !== null && item.sobre !== undefined && item.sobre > 0 ? item.sobre : null;
    const pct = sobre !== null ? Math.round((item.gastado / sobre) * 100) : null;
    const pctText = pct !== null ? ` · ${pct}% del sobre` : '';
    const prefix = item.savings
      ? `${item.label} · ${item.person} (pago único mensual)`
      : `${item.label} · ${item.person}`;
    return `${prefix}: día ${String(item.day).padStart(2, '0')} · gastado ${fmtCRC(item.gastado)}${sobre !== null ? ` de ${fmtCRC(sobre)}` : ''}${pctText}`;
  };

  const rows = items.map((item) => {
    const hasSobre = item.sobre !== null && item.sobre !== undefined && item.sobre > 0;
    const sobre = hasSobre ? item.sobre : null;
    const sobreK = sobre !== null ? Math.round(sobre / 1000) : null;
    const spentK = Math.round(item.gastado / 1000);
    const over = !item.savings && sobre !== null && item.gastado > sobre;
    const toneClass = over ? 'is-red' : 'is-neutral';
    const day = String(item.day).padStart(2, '0');
    const pending = !item.paid && todayDay <= item.day;
    const title = itemTitle(item);
    const spark = sparklineHtml(item.trend, item.label, toneClass, {
      seriesLabel: item.savings ? 'consumo diario 1–31' : 'gastos de los últimos 6 meses',
    });
    const icon = categoryIconHtml('Sobres');
    const warn = over
      ? `<span class="mes2-budget-warn" title="Sobre excedido">${WARNING_ICON}</span>`
      : '';
    return `<tr class="mes2-budget-row${over ? ' is-over' : ''}" title="${esc(title)}" aria-label="${esc(title)}">
      <th scope="row"><span class="mes2-budget-cat">${icon}${esc(item.label)}${warn}</span></th>
      <td class="num mes2-budget-persona">${esc(item.person)}</td>
      <td class="num mes2-budget-day">${day}${pending ? `<span class="mes2-budget-clock" title="Pago pendiente">${CLOCK_ICON}</span>` : ''}</td>
      <td class="num">${spentK}</td>
      <td class="num">${sobreK !== null ? sobreK : '—'}</td>
      <td class="mes2-budget-consumo-cell">${spark}</td>
    </tr>`;
  }).join('');

  return `<section class="card mes2-budget-card mes2-sobres-card">
    ${cardHead('Sobres', { hint: totalSobre ? `Total ${fmtK(totalSobre)}` : '' })}
    <table class="table mes2-budget-table mes2-sobres-table" aria-label="Sobres: recibos y ahorros por categoría, con persona, día de pago, gastado, sobre y consumo">
      <thead><tr><th scope="col">Categoría</th><th scope="col" class="num">Persona</th><th scope="col" class="num">Día</th><th scope="col" class="num">Gastado</th><th scope="col" class="num">Sobre</th><th scope="col" class="mes2-budget-consumo-head">Consumo</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </section>`;
}

/** Daily spend for days 1–31 of `month` across the given categories. */
function dailyConsumption(raw, month, labels) {
  const values = Array(31).fill(0);
  for (const r of raw || []) {
    if (!r || !r.fecha || !r.fecha.startsWith(`${month}-`)) continue;
    if (!labels.includes(r.categoria)) continue;
    const day = Number(r.fecha.slice(8, 10));
    if (day >= 1 && day <= 31) values[day - 1] += r.monto || 0;
  }
  return values;
}

/** Daily spend for days 1–31 of `month` across a specific set of rows. */
function dailyRowsSeries(rows, month) {
  const values = Array(31).fill(0);
  for (const r of rows || []) {
    if (!r || !r.fecha || !r.fecha.startsWith(`${month}-`)) continue;
    const day = Number(r.fecha.slice(8, 10));
    if (day >= 1 && day <= 31) values[day - 1] += r.monto || 0;
  }
  return values;
}

/** Sparkline line (no axes); tone via currentColor. */
function sparklineHtml(values, label, toneClass, { seriesLabel = 'consumo diario 1–31', total = undefined } = {}) {
  if (!Array.isArray(values) || !values.length) return '—';
  const max = Math.max(...values, 0);
  const height = 18;
  const pad = 2;
  const points = values.map((value, i) => {
    const x = values.length > 1 ? (i / (values.length - 1)) * 100 : 50;
    const y = max > 0
      ? height - pad - (value / max) * (height - pad * 2)
      : height - pad;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  const sum = values.reduce((acc, value) => acc + value, 0);
  const totalText = fmtCRC(total !== undefined ? total : sum);
  const title = `${label}: ${seriesLabel}, total ${totalText} colones`;
  return `<svg class="mes2-budget-spark ${toneClass}" viewBox="0 0 100 ${height}" preserveAspectRatio="none" role="img" aria-label="${esc(title)}">
    <title>${esc(title)}</title>
    <polyline points="${points}" vector-effect="non-scaling-stroke"/>
  </svg>`;
}
