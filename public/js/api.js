/** Thin API client for the local Bun server. */

export async function fetchData() {
  const res = await fetch('/api/data');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** Force re-fetch of the Google Sheets. Returns data even when stale. */
export async function refreshData() {
  const res = await fetch('/api/refresh');
  const data = await res.json().catch(() => ({}));
  if (!res.ok && !data.raw) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}
