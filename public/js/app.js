/**
 * Gastos app entry point: tabs, hash routing, data loading, PWA registration.
 */

import { fetchData, refreshData } from './api.js';
import { loadSettings, saveSettings } from './settings-store.js';
import { relativeTime } from './format.js';
import { currentMonthKey } from '../lib/calc.js';
import * as todayView from './views/today.js';
import * as categoriesView from './views/categories.js';
import * as eventsView from './views/events.js';
import * as superView from './views/superview.js';
import * as envelopesView from './views/envelopes.js';
import * as settingsView from './views/settings.js';

const VIEWS = {
  today: todayView,
  categories: categoriesView,
  events: eventsView,
  super: superView,
  envelopes: envelopesView,
  settings: settingsView,
};

const ICONS = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V21h-6v-6h-6v6H3z"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 20h16M7 20v-6M12 20V8M17 20v-9"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="5" cy="6" r="1.4"/><circle cx="5" cy="12" r="1.4"/><circle cx="5" cy="18" r="1.4"/><path d="M9 6h12M9 12h12M9 18h12"/></svg>',
  cart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.6"/><circle cx="17" cy="20" r="1.6"/><path d="M3 4h2l2.4 11h10.2L21 8H6"/></svg>',
  wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18M15 14.5h3.5"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/></svg>',
};

const TABS = [
  { id: 'today', label: 'Hoy', icon: ICONS.home },
  { id: 'categories', label: 'Categorías', icon: ICONS.chart },
  { id: 'events', label: 'Eventos', icon: ICONS.list },
  { id: 'super', label: 'Super', icon: ICONS.cart },
  { id: 'envelopes', label: 'Sobres', icon: ICONS.wallet },
  { id: 'settings', label: 'Ajustes', icon: ICONS.gear },
];

const state = {
  data: null,
  settings: loadSettings(),
  lastError: null,
  loading: false,
  view: 'today',
  month: currentMonthKey(),
};

const $ = (sel) => document.querySelector(sel);

function currentViewFromHash() {
  const id = location.hash.replace(/^#/, '');
  return VIEWS[id] ? id : 'today';
}

async function load(force = false) {
  state.loading = true;
  renderStatus();
  try {
    const data = await (force ? refreshData() : fetchData());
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
    const parts = [`Actualizado ${relativeTime(state.data.fetchedAt)}`];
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
}

function renderTabs() {
  const nav = $('#tabs');
  nav.innerHTML = TABS.map(
    (t) => `<button class="tab" data-view="${t.id}" aria-label="${t.label}"><span class="tab-icon">${t.icon}</span><span class="tab-label">${t.label}</span></button>`
  ).join('');
  nav.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      location.hash = btn.dataset.view;
    });
  });
}

function renderView() {
  const view = VIEWS[state.view];
  const root = $('#view');
  $('#tabs').querySelectorAll('.tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === state.view);
  });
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
$('#refresh-btn').addEventListener('click', () => load(true));

renderTabs();
registerServiceWorker();
state.view = currentViewFromHash();
applyTheme(state.settings.theme);
renderStatus();
load();
