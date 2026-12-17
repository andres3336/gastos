/**
 * Ajustes: estado de sincronización, montos de los sobres, exclusiones de
 * fugas, fuentes de datos y notas de privacidad. Los cambios se guardan en
 * localStorage (solo este dispositivo).
 */

import { esc, relativeTime } from '../format.js';

const $ = (sel) => document.querySelector(sel);

export function render(root, state, ctx) {
  const s = state.settings;
  const env = s.envelopes;
  const leak = (s.leakExclude || []).join(', ');
  const html = [];

  html.push('<h2 class="page-title">Ajustes</h2>');

  // Sincronización.
  html.push(`<section class="card"><h3>Sincronización de datos</h3>
    <div class="row-main"><span>Última actualización</span><span class="row-value">${esc(state.data ? relativeTime(state.data.fetchedAt) : 'nunca')}</span></div>
    <div class="row-main"><span>Estado</span><span class="row-value">${state.data?.stale ? 'datos viejos' : (navigator.onLine ? 'en línea' : 'sin conexión')}</span></div>
    <button class="btn" id="settings-refresh">Actualizar ahora</button>
    <p class="note">El servidor vuelve a traer los Google Sheets cada 15 minutos como máximo y guarda la última copia en disco — la app funciona sin conexión con esa copia.</p>
  </section>`);

  // Montos de los sobres.
  html.push(`<section class="card"><h3>Montos de los sobres (CRC)</h3>
    <form id="envelope-form">
      <div class="field"><label for="f-recibos">Recibos / mes</label><input id="f-recibos" type="number" inputmode="numeric" min="0" step="1000" value="${env.recibos}"></div>
      <div class="field"><label for="f-super">Super / mes</label><input id="f-super" type="number" inputmode="numeric" min="0" step="1000" value="${env.super}"></div>
      <div class="field"><label for="f-weekly">Regla por tramo de Super (1–7, 8–14, 15–21, 22–fin)</label><input id="f-weekly" type="number" inputmode="numeric" min="0" step="1000" value="${env.weekly}"></div>
      <div class="field"><label for="f-extras">Extras / mes</label><input id="f-extras" type="number" inputmode="numeric" min="0" step="1000" value="${env.extras}"></div>
      <div class="field"><label for="f-comida">Comida / mes</label><input id="f-comida" type="number" inputmode="numeric" min="0" step="1000" value="${env.comida}"></div>
      <div class="field"><label for="f-viajes">Viajes / mes</label><input id="f-viajes" type="number" inputmode="numeric" min="0" step="1000" value="${env.viajes}"></div>
      <div class="field"><label for="f-leak">Meses con fuga de agua a excluir (ej. 2026-08, 2026-09)</label><input id="f-leak" type="text" value="${esc(leak)}"></div>
      <button class="btn" type="submit">Guardar</button>
    </form>
  </section>`);

  // Tema.
  html.push(`<section class="card"><h3>Tema</h3>
    <div class="kpi">
      <button class="btn btn-outline theme-btn" data-theme="dark" type="button">Oscuro</button>
      <button class="btn btn-outline theme-btn" data-theme="light" type="button">Claro</button>
    </div>
    <p class="note">Se guarda solo en este dispositivo.</p>
  </section>`);

  // Fuentes de datos.
  const sources = state.data?.sources || {};
  html.push('<section class="card"><h3>Fuentes de datos</h3><div class="link-list">');
  for (const key of ['raw', 'calculos', 'pali']) {
    html.push(`<div><strong>${esc(key)}</strong><br><code>${esc(sources?.[key] || 'no disponible')}</code></div>`);
  }
  html.push('</div><p class="note">CSVs públicos de Google Sheets (solo lectura).</p></section>');

  // Acerca de / privacidad.
  html.push(`<section class="card"><h3>Acerca de</h3>
    <p class="note">Billetera de referencia, solo lectura: sin pagos, sin escritura de vuelta a los sheets, sin servicios en la nube, sin analíticas. Los datos se quedan en tu red local y en este dispositivo. Los valores crudos (comercios, artículos) se muestran tal cual se escribieron en los sheets.</p>
    <p class="note">Fuera de alcance por diseño: comparación carro-vs-viajes, APIs bancarias, sincronización multiusuario.</p>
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
