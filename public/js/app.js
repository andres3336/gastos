/**
 * Gastos app entry point: tabs, hash routing, data loading, PWA registration.
 */

import { fetchData, refreshData } from './api.js';
import { loadSettings, saveSettings } from './settings-store.js';
import { fmtUpdatedAt } from './format.js';
import { buildFakeData } from './fake-data.js';
import { currentMonthKey, fmtMonthLabel } from '../lib/calc.js';
import * as today2View from './views/today2.js';
import * as superView from './views/superview.js';
import * as comidaView from './views/comida.js';
import * as viajesView from './views/viajes.js';
import * as extrasView from './views/extras.js';
import * as sobresView from './views/sobres.js';
import * as settingsView from './views/settings.js';

const VIEWS = {
  today2: today2View,
  super: superView,
  comida: comidaView,
  viajes: viajesView,
  extras: extrasView,
  sobres: sobresView,
  settings: settingsView,
};

const ICONS = {
  wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18M15 14.5h3.5"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4M7.5 14h2M11.5 14h2M15.5 14h2M7.5 17.5h2M11.5 17.5h2M15.5 17.5h2"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 20h16M7 20v-6M12 20V8M17 20v-9"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="5" cy="6" r="1.4"/><circle cx="5" cy="12" r="1.4"/><circle cx="5" cy="18" r="1.4"/><path d="M9 6h12M9 12h12M9 18h12"/></svg>',
  cart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.6"/><circle cx="17" cy="20" r="1.6"/><path d="M3 4h2l2.4 11h10.2L21 8H6"/></svg>',
  food: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3v6a2 2 0 0 0 4 0V3M10 3v18M17 3c-1.8 2.5-2 5.5 0 8v10"/></svg>',
  car: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14.5 5.6 9.4A2 2 0 0 1 7.5 8h9a2 2 0 0 1 1.9 1.4L20 14.5"/><rect x="3" y="14" width="18" height="4" rx="1.5"/><circle cx="7.5" cy="18.5" r="1.5"/><circle cx="16.5" cy="18.5" r="1.5"/></svg>',
  gift: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10" width="16" height="11" rx="1.5"/><path d="M3 7h18v3H3zM12 7v14M12 7C9.5 7 8 5.8 8 4.4S9.4 2.2 10.6 3 12 5.6 12 7zm0 0c2.5 0 4-1.2 4-2.6S14.6 2.2 13.4 3 12 5.6 12 7z"/></svg>',
  receipt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/></svg>',
  savings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18M15 14.5h3.5"/></svg>',
};

const TABS = [
  { id: 'today2', label: 'Mes', icon: ICONS.wallet },
  { id: 'super', label: 'Super', icon: ICONS.cart },
  { id: 'comida', label: 'Comida', icon: ICONS.food },
  { id: 'viajes', label: 'Viajes', icon: ICONS.car },
  { id: 'extras', label: 'Extras', icon: ICONS.gift },
  { id: 'sobres', label: 'Sobres', icon: ICONS.savings },
];

const state = {
  data: null,
  realData: null,
  fake: false,
  settings: loadSettings(),
  lastError: null,
  loading: false,
  view: 'today2',
  month: currentMonthKey(),
};

const $ = (sel) => document.querySelector(sel);

function currentViewFromHash() {
  const id = location.hash.replace(/^#/, '');
  return VIEWS[id] ? id : 'today2';
}

async function load(force = false) {
  state.loading = true;
  renderStatus();
  try {
    const data = await (force ? refreshData(state.settings.sources) : fetchData());
    state.realData = data;
    state.fake = false;
    state.data = data;
    state.lastError = data?.error || null;
  } catch (err) {
    state.lastError = String((err && err.message) || err);
  } finally {
    state.loading = false;
    renderStatus();
    renderView();
  }
}

function renderStatus() {
  const line = $('#status-line');
  const banner = $('#banner');
  if (state.loading) {
    line.textContent = 'Cargando…';
  } else if (state.data) {
    const parts = [];
    if (state.fake) parts.push('Datos de prueba');
    parts.push(`Actualizado ${fmtUpdatedAt(state.data.fetchedAt)}`);
    if (!navigator.onLine) parts.push('sin conexión');
    else if (state.data.stale) parts.push('datos viejos');
    line.textContent = parts.join(' · ');
  } else {
    line.textContent = 'Sin datos';
  }
  if (state.lastError) {
    banner.hidden = false;
    banner.textContent = `⚠ ${state.lastError}`;
  } else {
    banner.hidden = true;
  }
  renderFakeButton();
}

function renderFakeButton() {
  const btn = $('#fake-btn');
  if (!btn) return;
  btn.disabled = state.loading || !state.realData;
  btn.classList.toggle('active', state.fake);
  btn.setAttribute('aria-pressed', state.fake ? 'true' : 'false');
  const label = state.fake ? 'Quitar datos de prueba' : 'Generar datos de prueba';
  btn.title = label;
  btn.setAttribute('aria-label', label);
}

function toggleFakeData() {
  if (!state.realData || state.loading) return;
  if (state.fake) {
    state.fake = false;
    state.data = state.realData;
  } else {
    state.fake = true;
    state.data = buildFakeData(state.realData, currentMonthKey());
  }
  renderStatus();
  renderView();
}

function renderTabs() {
  const nav = $('#tabs');
  nav.innerHTML = `<div class="tabs-inner">${TABS.map(
    (t) => `<button class="tab" data-view="${t.id}" aria-label="${t.label}"><span class="tab-icon">${t.icon}</span><span class="tab-label">${t.label}</span></button>`
  ).join('')}</div>`;
  nav.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      location.hash = btn.dataset.view;
    });
  });
}

function renderView() {
  const view = VIEWS[state.view];
  const root = $('#view');
  // Mes and Sobres always show the current month, but do not clobber the
  // shared month selection used by Super/Comida/Viajes/Extras.
  const headerMonth = $('#header-month');
  const headerKey = state.view === 'today2' || state.view === 'sobres'
    ? currentMonthKey()
    : (state.month || currentMonthKey());
  if (headerMonth) headerMonth.textContent = fmtMonthLabel(headerKey);
  const tabsNav = $('#tabs');
  tabsNav.querySelectorAll('.tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === state.view);
  });
  tabsNav.querySelector('.tab.active')?.scrollIntoView?.({ inline: 'center', block: 'nearest' });
  $('#settings-btn').classList.toggle('active', state.view === 'settings');
  if (!view) return;
  root.innerHTML = '';
  try {
    view.render(root, state, context());
  } catch (err) {
    console.error(err);
    root.innerHTML = `<section class="card"><p class="error">No se pudo mostrar: ${String(err && err.message || err)}</p></section>`;
  }
}

function context() {
  return {
    reload: (force = true) => load(force),
    setMonth: (next) => {
      state.month = next;
      renderView();
    },
    saveSettings: (next) => {
      state.settings = next;
      saveSettings(next);
      applyTheme(next.theme);
      renderView();
    },
  };
}

/** Apply the active theme to the document and the browser chrome color. */
function applyTheme(theme) {
  const isLight = theme === 'light';
  document.documentElement.dataset.theme = isLight ? 'light' : 'dark';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', isLight ? '#f4f5f7' : '#0f1115');
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('/sw.js').catch(() => {
    /* Non-secure context without the Chrome flag — app still works, no offline. */
  });
}

window.addEventListener('hashchange', () => {
  state.view = currentViewFromHash();
  renderView();
});
window.addEventListener('online', renderStatus);
window.addEventListener('offline', renderStatus);
$('#settings-btn').addEventListener('click', () => {
  if (state.view !== 'settings') location.hash = 'settings';
});
$('#fake-btn')?.addEventListener('click', toggleFakeData);

renderTabs();
registerServiceWorker();
state.view = currentViewFromHash();
applyTheme(state.settings.theme);
renderStatus();
load(true);
