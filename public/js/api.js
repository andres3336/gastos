/** Thin API client for the local Bun server. */

import { DATA_START_MONTH } from '../../lib/config.js';

/** Drop raw rows before the configured data floor (June 2026). */
function applyRawFloor(data) {
  if (!data || !Array.isArray(data.raw)) return data;
  return {
    ...data,
    raw: data.raw.filter((r) => r && r.fecha && r.fecha.slice(0, 7) >= DATA_START_MONTH),
  };
}

export async function fetchData() {
  const res = await fetch('/api/data');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return applyRawFloor(await res.json());
}

/** Force re-fetch of the configured CSVs. Returns data even when stale. */
export async function refreshData(sources = {}) {
  const params = new URLSearchParams();
  for (const key of ['raw', 'calculos', 'pali']) {
    if (sources[key]) params.set(key, sources[key]);
  }
  const query = params.toString();
  const res = await fetch(`/api/refresh${query ? `?${query}` : ''}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok && !data.raw) throw new Error(data.error || `HTTP ${res.status}`);
  return applyRawFloor(data);
}
