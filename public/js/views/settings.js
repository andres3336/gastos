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
  html.push(`<section class="card"><h3>Sobre amounts (CRC)</h3>
    <form id="envelope-form">
      <div class="field"><label for="f-recibos">Recibos / month</label><input id="f-recibos" type="number" inputmode="numeric" min="0" step="1000" value="${env.recibos}"></div>
      <div class="field"><label for="f-super">Super / month</label><input id="f-super" type="number" inputmode="numeric" min="0" step="1000" value="${env.super}"></div>
      <div class="field"><label for="f-weekly">Super slice rule (1–7, 8–14, 15–21, 22–end)</label><input id="f-weekly" type="number" inputmode="numeric" min="0" step="1000" value="${env.weekly}"></div>
      <div class="field"><label for="f-extras">Extras / month</label><input id="f-extras" type="number" inputmode="numeric" min="0" step="1000" value="${env.extras}"></div>
      <div class="field"><label for="f-comida">Comida / month</label><input id="f-comida" type="number" inputmode="numeric" min="0" step="1000" value="${env.comida}"></div>
      <div class="field"><label for="f-viajes">Viajes / month</label><input id="f-viajes" type="number" inputmode="numeric" min="0" step="1000" value="${env.viajes}"></div>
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
    <p class="note">Viewer-only reference wallet: no payments, no write-back to the sheets, no cloud services, no analytics. Data stays on your local network and on this device. The UI shell is English; money concepts use Spanish (Recibos, Super, Sobres, Presupuesto…) and raw data values (merchants, items) are shown exactly as entered in the sheets.</p>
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
        recibos: num('f-recibos') ?? state.settings.envelopes.recibos,
        super: num('f-super') ?? state.settings.envelopes.super,
        weekly: num('f-weekly') ?? state.settings.envelopes.weekly,
        extras: num('f-extras') ?? state.settings.envelopes.extras,
        comida: num('f-comida') ?? state.settings.envelopes.comida,
        viajes: num('f-viajes') ?? state.settings.envelopes.viajes,
      },
      leakExclude,
    });
  });
}
