/**
 * Settings: sync status, envelope overrides, leak-month exclusions, data
 * sources and privacy notes. Changes persist in localStorage (this device).
 */

import { esc, relativeTime } from '../format.js';

const $ = (sel) => document.querySelector(sel);

export function render(root, state, ctx) {
  const s = state.settings;
  const env = s.envelopes;
  const leak = (s.leakExclude || []).join(', ');
  const html = [];

  html.push('<h2 class="page-title">Settings</h2>');

  // Sync status.
  html.push(`<section class="card"><h3>Data sync</h3>
    <div class="row-main"><span>Last updated</span><span class="row-value">${esc(state.data ? relativeTime(state.data.fetchedAt) : 'never')}</span></div>
    <div class="row-main"><span>Status</span><span class="row-value">${state.data?.stale ? 'stale cache' : (navigator.onLine ? 'online' : 'offline')}</span></div>
    <button class="btn" id="settings-refresh">Refresh now</button>
    <p class="note">The server re-fetches the Google Sheets every 15 minutes at most and keeps the last copy on disk — the pinned app works offline with that copy.</p>
  </section>`);

  // Envelope overrides.
  html.push(`<section class="card"><h3>Envelope amounts (CRC)</h3>
    <form id="envelope-form">
      <div class="field"><label for="f-bills">Bills / month</label><input id="f-bills" type="number" inputmode="numeric" min="0" step="1000" value="${env.bills}"></div>
      <div class="field"><label for="f-groceries">Groceries / month</label><input id="f-groceries" type="number" inputmode="numeric" min="0" step="1000" value="${env.groceries}"></div>
      <div class="field"><label for="f-weekly">Groceries weekly rule</label><input id="f-weekly" type="number" inputmode="numeric" min="0" step="1000" value="${env.weekly}"></div>
      <div class="field"><label for="f-daily">Daily spending / month</label><input id="f-daily" type="number" inputmode="numeric" min="0" step="1000" value="${env.daily}"></div>
      <div class="field"><label for="f-leak">Water-leak months to exclude (e.g. 2026-08, 2026-09)</label><input id="f-leak" type="text" value="${esc(leak)}"></div>
      <button class="btn" type="submit">Save</button>
    </form>
  </section>`);

  // Theme.
  html.push(`<section class="card"><h3>Theme</h3>
    <div class="kpi">
      <button class="btn btn-outline theme-btn" data-theme="dark" type="button">Dark</button>
      <button class="btn btn-outline theme-btn" data-theme="light" type="button">Light</button>
    </div>
    <p class="note">Stored on this device only.</p>
  </section>`);

  // Sources.
  const sources = state.data?.sources || {};
  html.push('<section class="card"><h3>Data sources</h3><div class="link-list">');
  for (const key of ['raw', 'calculos', 'pali']) {
    html.push(`<div><strong>${esc(key)}</strong><br><code>${esc(sources?.[key] || 'unavailable')}</code></div>`);
  }
  html.push('</div><p class="note">Published Google Sheets CSV endpoints (read-only).</p></section>');

  // About / privacy.
  html.push(`<section class="card"><h3>About</h3>
    <p class="note">Viewer-only reference wallet: no payments, no write-back to the sheets, no cloud services, no analytics. Data stays on your local network and on this device. The UI is English; raw data values (categories, merchants, items) are shown exactly as entered in the sheets.</p>
    <p class="note">Out of scope by design: car-vs-travel comparison, bank APIs, multi-user sync.</p>
  </section>`);

  root.innerHTML = html.join('');

  $('#settings-refresh')?.addEventListener('click', () => ctx.reload(true));

  root.querySelectorAll('.theme-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.theme === (state.settings.theme || 'dark'));
    btn.addEventListener('click', () => {
      ctx.saveSettings({ ...state.settings, theme: btn.dataset.theme });
    });
  });

  $('#envelope-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const num = (id) => {
      const v = Number(document.getElementById(id)?.value);
      return Number.isFinite(v) && v >= 0 ? Math.round(v) : null;
    };
    const leakRaw = document.getElementById('f-leak')?.value || '';
    const leakExclude = leakRaw.split(/[,\s]+/).filter((x) => /^\d{4}-\d{2}$/.test(x));
    ctx.saveSettings({
      ...state.settings,
      envelopes: {
        bills: num('f-bills') ?? state.settings.envelopes.bills,
        groceries: num('f-groceries') ?? state.settings.envelopes.groceries,
        weekly: num('f-weekly') ?? state.settings.envelopes.weekly,
        daily: num('f-daily') ?? state.settings.envelopes.daily,
      },
      leakExclude,
    });
  });
}
