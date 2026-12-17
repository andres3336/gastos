/** User settings persisted in localStorage (this device only). */

import { ENVELOPES } from '../../lib/config.js';

const KEY = 'gastos:settings';

function defaults() {
  return {
    theme: 'dark',
    envelopes: {
      recibos: ENVELOPES.recibos.amount,
      super: ENVELOPES.super.amount,
      weekly: ENVELOPES.super.weeklyRule,
      extras: ENVELOPES.extras.amount,
      comida: ENVELOPES.comida.amount,
      viajes: ENVELOPES.viajes.amount,
    },
    leakExclude: [],
    maxDays: 45,
  };
}

export function loadSettings() {
  const d = defaults();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return d;
    const parsed = JSON.parse(raw);
    return {
      ...d,
      ...parsed,
      envelopes: { ...d.envelopes, ...(parsed.envelopes || {}) },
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
