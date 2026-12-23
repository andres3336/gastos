/**
 * Ajustes: estado de sincronización, tema, montos de los sobres, exclusiones
 * de fugas, fuentes de datos y notas de privacidad. Los cambios se guardan en
 * localStorage (solo este dispositivo).
 */

import { esc, relativeTime } from '../format.js';
import { cardHead } from '../ui.js';

const $ = (sel) => document.querySelector(sel);

export function render(root, state, ctx) {
  const s = state.settings;
  const env = s.envelopes;
  const leak = (s.leakExclude || []).join(', ');
  const sources = s.sources || state.data?.sources || {};
  const html = [];

  html.push('<h2 class="page-title">Ajustes</h2>');

  // Sincronización.
  html.push(`<section class="card">${cardHead('Sincronización de datos')}
    <div class="row-main"><span>Última actualización</span><span class="row-value">${esc(state.data ? relativeTime(state.data.fetchedAt) : 'nunca')}</span></div>
    <div class="row-main"><span>Estado</span><span class="row-value">${state.data?.stale ? 'datos viejos' : (navigator.onLine ? 'en línea' : 'sin conexión')}</span></div>
    <p class="note">Los sheets se vuelven a traer automáticamente al abrir la app o recargar el navegador. El servidor guarda la última copia en disco — la app funciona sin conexión con esa copia.</p>
  </section>`);

  // Tema.
  html.push(`<section class="card">${cardHead('Tema')}
    <div class="kpi">
      <button class="btn btn-outline theme-btn" data-theme="dark" type="button">Oscuro</button>
      <button class="btn btn-outline theme-btn" data-theme="light" type="button">Claro</button>
    </div>
    <p class="note">Se guarda solo en este dispositivo.</p>
  </section>`);

  // Montos de los sobres.
  html.push(`<section class="card">${cardHead('Montos de los sobres (CRC)')}
    <form id="envelope-form">
      <div class="field"><label for="f-recibos">Recibos / mes</label><input id="f-recibos" type="number" inputmode="numeric" min="0" step="1000" value="${env.recibos}"></div>
      <div class="field"><label for="f-super">Super / mes</label><input id="f-super" type="number" inputmode="numeric" min="0" step="1000" value="${env.super}"></div>
      <div class="field"><label for="f-extras">Extras / mes</label><input id="f-extras" type="number" inputmode="numeric" min="0" step="1000" value="${env.extras}"></div>
      <div class="field"><label for="f-comida">Comida / mes</label><input id="f-comida" type="number" inputmode="numeric" min="0" step="1000" value="${env.comida}"></div>
      <div class="field"><label for="f-viajes">Viajes / mes</label><input id="f-viajes" type="number" inputmode="numeric" min="0" step="1000" value="${env.viajes}"></div>
      <div class="field"><label for="f-leak">Meses con fuga de agua a excluir (ej. 2026-08, 2026-09)</label><input id="f-leak" type="text" value="${esc(leak)}"></div>
      <button class="btn" type="submit">Guardar</button>
    </form>
  </section>`);

  // Fuentes de datos.
  html.push(`<section class="card">${cardHead('Fuentes de datos')}
    <form id="sources-form">
      <div class="field"><label for="f-source-raw">raw</label><input id="f-source-raw" type="url" spellcheck="false" placeholder="https://…/pub?…&output=csv" value="${esc(sources.raw || '')}"></div>
      <div class="field"><label for="f-source-calculos">calculos</label><input id="f-source-calculos" type="url" spellcheck="false" placeholder="https://…/pub?…&output=csv" value="${esc(sources.calculos || '')}"></div>
      <div class="field"><label for="f-source-pali">pali</label><input id="f-source-pali" type="url" spellcheck="false" placeholder="https://…/pub?…&output=csv" value="${esc(sources.pali || '')}"></div>
      <button class="btn" type="submit">Guardar y actualizar</button>
    </form>
    <p class="note">Pegá la URL CSV publicada de cada Google Sheet. Se guardan solo en este dispositivo y se usan al actualizar los datos.</p>
  </section>`);

  // Acerca de / privacidad.
  html.push(`<section class="card">${cardHead('Acerca de')}
    <p class="note">Billetera de referencia, solo lectura: sin pagos, sin escritura de vuelta a los sheets, sin servicios en la nube, sin analíticas. Los datos se quedan en tu red local y en este dispositivo. Los valores crudos (comercios, artículos) se muestran tal cual se escribieron en los sheets.</p>
    <p class="note">Fuera de alcance por diseño: comparación carro-vs-viajes, APIs bancarias, sincronización multiusuario.</p>
  </section>`);

  root.innerHTML = html.join('');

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
        extras: num('f-extras') ?? state.settings.envelopes.extras,
        comida: num('f-comida') ?? state.settings.envelopes.comida,
        viajes: num('f-viajes') ?? state.settings.envelopes.viajes,
      },
      leakExclude,
    });
  });

  $('#sources-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const nextSources = { ...state.settings.sources };
    for (const key of ['raw', 'calculos', 'pali']) {
      const value = document.getElementById(`f-source-${key}`)?.value.trim();
      if (value) nextSources[key] = value;
    }
    ctx.saveSettings({ ...state.settings, sources: nextSources });
    ctx.reload(true);
  });
}
