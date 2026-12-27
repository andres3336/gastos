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

const updatedFmt = new Intl.DateTimeFormat('es-CR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Absolute local date-time for the sync line, e.g. "21/12/2026, 17:19". */
export function fmtUpdatedAt(iso) {
  if (!iso) return 'nunca';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'desconocido';
  return updatedFmt.format(d);
}

/** Thousands scale, rounded up, no suffix: 91,000 -> "91", 26,654 -> "27". */
export function fmtK(n) {
  if (n === null || n === undefined || n === '' || Number.isNaN(Number(n))) return '—';
  return String(Math.ceil(Number(n) / 1000));
}

/**
 * Restante label in thousands: "+5" when the budget was exceeded, "-12" when
 * there is room left, "0" exactly at the limit. Mirrors the Mes hero.
 */
export function fmtRestanteK(diff) {
  const k = Math.round(Math.abs(Number(diff) || 0) / 1000);
  if (diff < 0) return `+${Math.max(1, k)}`;
  return k > 0 ? `-${k}` : '0';
}

/**
 * Signed amount already expressed in thousands: "+19" when there is room
 * left, "0" when exactly at the limit, "-8" when over budget.
 */
export function fmtSignedThousands(k) {
  if (k === null || k === undefined || Number.isNaN(Number(k))) return '—';
  const value = Math.round(Number(k));
  if (value === 0) return '0';
  return `${value > 0 ? '+' : '-'}${Math.abs(value)}`;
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
