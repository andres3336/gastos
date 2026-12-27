/**
 * Ajustes: datos de prueba, sincronización, montos de los sobres, fuentes de
 * datos y notas de privacidad. Los cambios se guardan en localStorage (solo
 * este dispositivo).
 */

import { esc, relativeTime } from '../format.js';
import { cardHead } from '../ui.js';

const $ = (sel) => document.querySelector(sel);

export function render(root, state, ctx) {
  const s = state.settings;
  const env = s.envelopes;
  const inThousands = (value) => Math.round((Number(value) || 0) / 1000);
  const sources = s.sources || state.data?.sources || {};
  const html = [];

  html.push('<h2 class="page-title">Ajustes</h2>');

  // Datos de prueba (primero).
  const fakeDisabled = state.loading || !state.realData;
  const fakeLabel = state.fake ? 'Quitar datos de prueba' : 'Generar datos de prueba';
  html.push(`<section class="card">${cardHead('Datos de prueba')}
    <button class="btn btn-outline${state.fake ? ' active' : ''}" id="fake-btn" type="button" aria-pressed="${state.fake ? 'true' : 'false'}"${fakeDisabled ? ' disabled' : ''}>${fakeLabel}</button>
    <p class="note">Genera datos falsos solo para el mes actual en memoria; no escribe en los sheets ni en localStorage.</p>
  </section>`);

  // Sincronización.
  html.push(`<section class="card">${cardHead('Sincronización de datos')}
    <div class="row-main"><span>Última actualización</span><span class="row-value">${esc(state.data ? relativeTime(state.data.fetchedAt) : 'nunca')}</span></div>
    <div class="row-main"><span>Estado</span><span class="row-value">${state.data?.stale ? 'datos viejos' : (navigator.onLine ? 'en línea' : 'sin conexión')}</span></div>
    <p class="note">Los sheets se vuelven a traer automáticamente al abrir la app o recargar el navegador. El servidor guarda la última copia en disco — la app funciona sin conexión con esa copia.</p>
  </section>`);

  // Montos de los sobres (escala en miles de colones).
  html.push(`<section class="card">${cardHead('Montos de los sobres (miles CRC)')}
    <form id="envelope-form">
      <div class="field"><label for="f-recibos">Recibos</label><input id="f-recibos" type="number" inputmode="numeric" min="0" step="1" value="${inThousands(env.recibos)}"></div>
      <div class="field"><label for="f-super">Super</label><input id="f-super" type="number" inputmode="numeric" min="0" step="1" value="${inThousands(env.super)}"></div>
      <div class="field"><label for="f-extras">Extras</label><input id="f-extras" type="number" inputmode="numeric" min="0" step="1" value="${inThousands(env.extras)}"></div>
      <div class="field"><label for="f-comida">Comida</label><input id="f-comida" type="number" inputmode="numeric" min="0" step="1" value="${inThousands(env.comida)}"></div>
      <div class="field"><label for="f-viajes">Viajes</label><input id="f-viajes" type="number" inputmode="numeric" min="0" step="1" value="${inThousands(env.viajes)}"></div>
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

  $('#fake-btn')?.addEventListener('click', () => {
    ctx.toggleFake();
  });

  $('#envelope-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const num = (id) => {
      const v = Number(document.getElementById(id)?.value);
      return Number.isFinite(v) && v >= 0 ? Math.round(v * 1000) : null;
    };
    ctx.saveSettings({
      ...state.settings,
      envelopes: {
        recibos: num('f-recibos') ?? state.settings.envelopes.recibos,
        super: num('f-super') ?? state.settings.envelopes.super,
        extras: num('f-extras') ?? state.settings.envelopes.extras,
        comida: num('f-comida') ?? state.settings.envelopes.comida,
        viajes: num('f-viajes') ?? state.settings.envelopes.viajes,
      },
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
