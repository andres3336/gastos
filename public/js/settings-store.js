/** User settings persisted in localStorage (this device only). */

import { ENVELOPES, SHEET_URLS } from '../../lib/config.js';

const KEY = 'gastos:settings';

function defaults() {
  return {
    theme: 'dark',
    envelopes: {
      recibos: ENVELOPES.recibos.amount,
      super: ENVELOPES.super.amount,
      extras: ENVELOPES.extras.amount,
      comida: ENVELOPES.comida.amount,
      viajes: ENVELOPES.viajes.amount,
    },
    leakExclude: [],
    maxDays: 45,
    sources: { ...SHEET_URLS },
  };
}

export function loadSettings() {
  const d = defaults();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return d;
    const parsed = JSON.parse(raw);
    // The Ahorros visibility switch was removed; drop the stale preference.
    if (parsed && typeof parsed === 'object') delete parsed.showAhorros;
    return {
      ...d,
      ...parsed,
      envelopes: { ...d.envelopes, ...(parsed.envelopes || {}) },
      sources: { ...d.sources, ...(parsed.sources || {}) },
    };
  } catch {
    return d;
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* storage unavailable — settings simply won't persist */
  }
}
