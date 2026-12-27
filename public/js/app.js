/**
 * Gastos app entry point: routing, data loading, PWA registration.
 */

import { fetchData, refreshData } from './api.js';
import { loadSettings, saveSettings } from './settings-store.js';
import { fmtUpdatedAt } from './format.js';
import { buildFakeData } from './fake-data.js';
import { currentMonthKey, fmtMonthLabel } from '../lib/calc.js';
import * as mesView from './views/mes.js';
import * as categoriasView from './views/categorias.js';
import * as settingsView from './views/settings.js';

const VIEWS = {
  mes: mesView,
  categorias: categoriasView,
  settings: settingsView,
};

/** Category hashes still work for direct links, even without bottom tabs. */
const CATEGORY_IDS = {
  super: 'super',
  comida: 'comida',
  viajes: 'viajes',
  extras: 'extras',
};

const state = {
  data: null,
  realData: null,
  fake: false,
  settings: loadSettings(),
  lastError: null,
  loading: false,
  view: 'mes',
  category: 'super',
};

const $ = (sel) => document.querySelector(sel);

function parseHash() {
  const [rawId, sub] = location.hash.replace(/^#/, '').split('/');
  const id = rawId === 'today2' ? 'mes' : rawId;
  if (CATEGORY_IDS[id]) return { view: 'categorias', category: CATEGORY_IDS[id] };
  if (id === 'categorias') {
    return { view: 'categorias', category: CATEGORY_IDS[sub] || 'super' };
  }
  return { view: VIEWS[id] ? id : 'mes', category: null };
}

async function load(force = false) {
  state.loading = true;
  renderStatus();
  try {
    const data = await (force ? refreshData(state.settings.sources) : fetchData(state.settings.sources));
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

function renderView() {
  const view = VIEWS[state.view];
  const root = $('#view');
  // Mes and Categorías always show the current month.
  const headerMonth = $('#header-month');
  const headerKey = currentMonthKey();
  if (headerMonth) headerMonth.textContent = fmtMonthLabel(headerKey);
  $('#mes-btn')?.classList.toggle('active', state.view === 'mes');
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
    saveSettings: (next) => {
      state.settings = next;
      saveSettings(next);
      applyTheme(next.theme);
      renderView();
    },
    toggleFake: () => toggleFakeData(),
  };
}

const THEME_MODES = ['light', 'dark', 'system'];
const THEME_LABELS = { light: 'Claro', dark: 'Oscuro', system: 'Sistema' };
const THEME_ICONS = {
  light: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  dark: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 15.5A8.5 8.5 0 0 1 8.5 4a8.5 8.5 0 1 0 11.5 11.5z"/></svg>',
  system: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3v18"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" stroke="none"/></svg>',
};

/** Apply the active theme to the document and the browser chrome color. */
function applyTheme(theme) {
  const mode = THEME_MODES.includes(theme) ? theme : 'light';
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const resolved = mode === 'system' ? (prefersDark ? 'dark' : 'light') : mode;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.dataset.themeMode = mode;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', resolved === 'light' ? '#f4f5f7' : '#0f1115');
  const btn = $('#theme-btn');
  if (btn) {
    btn.innerHTML = THEME_ICONS[mode];
    const label = THEME_LABELS[mode];
    const next = THEME_MODES[(THEME_MODES.indexOf(mode) + 1) % THEME_MODES.length];
    btn.title = `Tema: ${label} · siguiente: ${THEME_LABELS[next]}`;
    btn.setAttribute('aria-label', `Cambiar tema (actual: ${label})`);
    btn.dataset.theme = mode;
  }
}

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    reloading = true;
    location.reload();
  });
  try {
    const reg = await navigator.serviceWorker.register(
      new URL('../sw.js', import.meta.url),
      { updateViaCache: 'none' },
    );
    const checkForUpdate = () => {
      if (document.visibilityState !== 'visible') return;
      reg.update().catch(() => {
        /* offline or transient network error */
      });
    };
    checkForUpdate();
    document.addEventListener('visibilitychange', checkForUpdate);
    window.addEventListener('focus', checkForUpdate);
    setInterval(checkForUpdate, 60_000);
  } catch {
    /* Non-secure context without the Chrome flag — app still works, no offline. */
  }
}

window.addEventListener('hashchange', () => {
  const parsed = parseHash();
  state.view = parsed.view;
  if (parsed.view === 'categorias' && parsed.category) state.category = parsed.category;
  renderView();
});
window.addEventListener('online', renderStatus);
window.addEventListener('offline', renderStatus);
$('#mes-btn')?.addEventListener('click', () => {
  if (state.view !== 'mes') location.hash = 'mes';
});
$('#settings-btn').addEventListener('click', () => {
  if (state.view !== 'settings') location.hash = 'settings';
});
$('#theme-btn')?.addEventListener('click', () => {
  const current = THEME_MODES.includes(state.settings.theme) ? state.settings.theme : 'light';
  const next = THEME_MODES[(THEME_MODES.indexOf(current) + 1) % THEME_MODES.length];
  state.settings = { ...state.settings, theme: next };
  saveSettings(state.settings);
  applyTheme(next);
});
const goHome = () => {
  if (state.view !== 'mes') location.hash = 'mes';
};
$('#home-btn')?.addEventListener('click', goHome);
$('#home-btn')?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    goHome();
  }
});
window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
  if (state.settings.theme === 'system') applyTheme('system');
});

registerServiceWorker();
{
  const parsed = parseHash();
  state.view = parsed.view;
  if (parsed.view === 'categorias' && parsed.category) state.category = parsed.category;
}
applyTheme(state.settings.theme);
renderStatus();
load(true);
