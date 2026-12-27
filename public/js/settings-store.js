/** User settings persisted in localStorage (this device only). */

import { ENVELOPES, SHEET_URLS } from '../../lib/config.js';

const KEY = 'gastos:settings';

function defaults() {
  return {
    theme: 'light',
    envelopes: {
      recibos: ENVELOPES.recibos.amount,
      super: ENVELOPES.super.amount,
      extras: ENVELOPES.extras.amount,
      comida: ENVELOPES.comida.amount,
      viajes: ENVELOPES.viajes.amount,
    },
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
    // Drop stale preferences from removed controls.
    if (parsed && typeof parsed === 'object') {
      delete parsed.showAhorros;
      delete parsed.leakExclude;
    }
    return {
      ...d,
      ...parsed,
      envelopes: { ...d.envelopes, ...(parsed.envelopes || {}) },
      sources: {
        ...d.sources,
        ...Object.fromEntries(
          Object.entries(parsed.sources || {}).filter(([, value]) => typeof value === 'string' && value),
        ),
      },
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
