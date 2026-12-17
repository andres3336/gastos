/** Number and text formatting helpers (client-side). */

const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/** Format a CRC amount: 1234567 -> "1,234,567". No decimals, ever. */
export function fmtCRC(n) {
  if (n === null || n === undefined || n === '' || Number.isNaN(Number(n))) return '—';
  return nf.format(Math.round(Number(n)));
}

/** "actualizado justo ahora / hace 5 min / hace 2 h / hace 3 d". */
export function relativeTime(iso) {
  if (!iso) return 'nunca';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return 'desconocido';
  const s = Math.max(0, Math.round((Date.now() - then) / 1000));
  if (s < 60) return 'justo ahora';
  const m = Math.round(s / 60);
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  return `hace ${Math.round(h / 24)} d`;
}

/** Thousands scale, rounded up, no suffix: 91,000 -> "91", 26,654 -> "27". */
export function fmtK(n) {
  if (n === null || n === undefined || n === '' || Number.isNaN(Number(n))) return '—';
  return String(Math.ceil(Number(n) / 1000));
}

/** Percentage of part over total, clamped to 100. */
export function pctOf(part, total) {
  if (!total) return 0;
  return Math.min(100, Math.round((part / total) * 100));
}

/** Escape user data before injecting into HTML. */
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
