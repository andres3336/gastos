/** API client: local Bun server first, static CSV fallback for GitHub Pages. */

import { DATA_START_MONTH } from '../../lib/config.js';
import { parseCSV } from '../../lib/csv.js';
import { cleanRaw, cleanPali, parseCalculosSheet } from '../../lib/calc.js';

const SOURCE_KEYS = ['raw', 'calculos', 'pali'];
const STATIC_HOST = location.protocol === 'file:' || location.hostname.endsWith('github.io');

/** Drop raw rows before the configured data floor (June 2026). */
function applyRawFloor(data) {
  if (!data || !Array.isArray(data.raw)) return data;
  return {
    ...data,
    raw: data.raw.filter((r) => r && r.fecha && r.fecha.slice(0, 7) >= DATA_START_MONTH),
  };
}

function sourceList(sources = {}) {
  const missing = SOURCE_KEYS.filter((key) => !sources[key]);
  if (missing.length) {
    throw new Error(`Configurá las URLs de los sheets en Ajustes (${missing.join(', ')})`);
  }
  return SOURCE_KEYS.map((key) => sources[key]);
}

async function fetchCsv(url) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

/** Static mode: fetch the three published CSVs directly from the browser. */
async function fetchStaticData(sources) {
  const [rawCsv, calculosCsv, paliCsv] = await Promise.all(sourceList(sources).map(fetchCsv));
  return applyRawFloor({
    fetchedAt: new Date().toISOString(),
    sources,
    raw: cleanRaw(parseCSV(rawCsv)),
    calculos: parseCalculosSheet(parseCSV(calculosCsv)),
    pali: cleanPali(parseCSV(paliCsv)),
  });
}

export async function fetchData(sources = {}) {
  if (STATIC_HOST) return fetchStaticData(sources);
  try {
    const res = await fetch('/api/data');
    if (res.ok) return applyRawFloor(await res.json());
  } catch {
    /* Static hosting fallback below. */
  }
  return fetchStaticData(sources);
}

/** Force re-fetch. Uses the local server when available, else direct CSVs. */
export async function refreshData(sources = {}) {
  if (STATIC_HOST) return fetchStaticData(sources);
  const params = new URLSearchParams();
  for (const key of SOURCE_KEYS) {
    if (sources[key]) params.set(key, sources[key]);
  }
  const query = params.toString();
  try {
    const res = await fetch(`/api/refresh${query ? `?${query}` : ''}`);
    const data = await res.json().catch(() => ({}));
    if (res.ok || data.raw) return applyRawFloor(data);
  } catch {
    /* Static hosting fallback below. */
  }
  return fetchStaticData(sources);
}
