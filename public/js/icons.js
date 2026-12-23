/**
 * Inline SVG icons shared by the views. Same visual language as the calendar
 * table: 24×24, no fill, currentColor stroke, rounded caps.
 */

/** Category icons (Calendario table, group rows, etc.). */
export const CATEGORY_ICONS = {
  Recibos: '<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/></svg>',
  Ahorros: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18M15 14.5h3.5"/></svg>',
  Super: '<svg viewBox="0 0 24 24"><path d="M3 4h2l2.4 10.2a1 1 0 0 0 1 .8h8.2a1 1 0 0 0 1-.8L20 7H6"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/></svg>',
  Comida: '<svg viewBox="0 0 24 24"><path d="M8 3v6a2 2 0 0 0 4 0V3M10 3v18M17 3c-1.8 2.5-2 5.5 0 8v10"/></svg>',
  Viajes: '<svg viewBox="0 0 24 24"><path d="M4 14.5 5.6 9.4A2 2 0 0 1 7.5 8h9a2 2 0 0 1 1.9 1.4L20 14.5"/><rect x="3" y="14" width="18" height="4" rx="1.5"/><circle cx="7.5" cy="18.5" r="1.5"/><circle cx="16.5" cy="18.5" r="1.5"/></svg>',
  Extras: '<svg viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="11" rx="1.5"/><path d="M3 7h18v3H3zM12 7v14M12 7C9.5 7 8 5.8 8 4.4S9.4 2.2 10.6 3 12 5.6 12 7zm0 0c2.5 0 4-1.2 4-2.6S14.6 2.2 13.4 3 12 5.6 12 7z"/></svg>',
  _: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3" fill="currentColor" stroke="none"/></svg>',
};

/**
 * Product-group icons (Super). The group value is kept verbatim from the
 * sheet; this map is presentation only.
 */
export const GROUP_ICONS = {
  Vegetales: '<svg viewBox="0 0 24 24"><path d="M20 4C12 4 6 8 6 15c0 2 1 4 3 5 6-1 10-6 11-16z"/><path d="M6 20c2-5 5-8 9-10"/></svg>',
  Verduras: '<svg viewBox="0 0 24 24"><path d="M20 4C12 4 6 8 6 15c0 2 1 4 3 5 6-1 10-6 11-16z"/><path d="M6 20c2-5 5-8 9-10"/></svg>',
  Carnes: '<svg viewBox="0 0 24 24"><path d="M5 8c2-3 5-4 8-3 4 1 7 5 6 9-1 3-4 5-8 4-4-1-7-5-6-10z"/><path d="M8 11c2-1 5-1 7 0M9 15c2-1 4-1 6 0"/></svg>',
  Hogar: '<svg viewBox="0 0 24 24"><path d="M9 8h6l1 3v9H8v-9l1-3z"/><path d="M10 8V5h4v3M16 6l2-2M16 9l3-1M6 12H4"/></svg>',
  Harinas: '<svg viewBox="0 0 24 24"><path d="M5 9c0-3 3-5 7-5s7 2 7 5v7c0 2-2 3-4 3H9c-2 0-4-1-4-3V9z"/><path d="M8 8c1-1 2-1 3 0M13 8c1-1 2-1 3 0"/></svg>',
  Lacteos: '<svg viewBox="0 0 24 24"><path d="M8 3h8l2 4v14H6V7l2-4z"/><path d="M6 7h12M9 3v4M15 3v4"/></svg>',
  Postres: '<svg viewBox="0 0 24 24"><path d="M4 20h16M6 20v-6l6-4 6 4v6"/><path d="M12 10V7"/><circle cx="12" cy="5" r="1"/></svg>',
  Bebidas: '<svg viewBox="0 0 24 24"><path d="M6 5h12l-1 15H7L6 5z"/><path d="M5 5h14M9 9h6"/></svg>',
  Salsas: '<svg viewBox="0 0 24 24"><path d="M7 8h10v12H7z"/><path d="M8 8V5h8v3M9 12h6"/></svg>',
  Granos: '<svg viewBox="0 0 24 24"><path d="M12 21V6"/><path d="M12 9c-2 0-3-1-3-3 2 0 3 1 3 3zm0 0c2 0 3-1 3-3-2 0-3 1-3 3zm0 5c-2 0-3-1-3-3 2 0 3 1 3 3zm0 0c2 0 3-1 3-3-2 0-3 1-3 3z"/></svg>',
  Casa: '<svg viewBox="0 0 24 24"><path d="M4 10h16l-2 9H6l-2-9z"/><path d="M8 10l1-6M16 10l-1-6"/></svg>',
};

/** Fallback for unknown product groups. */
export const GROUP_ICON_FALLBACK = '<svg viewBox="0 0 24 24"><path d="M3 4h2l2.4 10.2a1 1 0 0 0 1 .8h8.2a1 1 0 0 0 1-.8L20 7H6"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/></svg>';

const normalize = (value) => String(value || '')
  .trim()
  .toLocaleLowerCase('es')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '');

/** SVG for a product group (case-insensitive), with a cart fallback. */
export function groupIconSvg(grupo) {
  const key = normalize(grupo);
  const match = Object.entries(GROUP_ICONS)
    .find(([name]) => normalize(name) === key);
  return match ? match[1] : GROUP_ICON_FALLBACK;
}

/** Color palette for product groups (mirrors the --group-* CSS variables). */
export const GROUP_COLORS = {
  Vegetales: 'var(--group-green)',
  Verduras: 'var(--group-green)',
  Carnes: 'var(--group-red)',
  Hogar: 'var(--group-orange)',
  Harinas: 'var(--group-yellow)',
  Lacteos: 'var(--group-sky)',
  Postres: 'var(--group-pink)',
  Bebidas: 'var(--group-teal)',
  Salsas: 'var(--group-tomato)',
  Granos: 'var(--group-brown)',
  Casa: 'var(--group-purple)',
};

/** Same palette as a list, used to hash unknown groups deterministically. */
const GROUP_COLOR_PALETTE = [
  'var(--group-green)',
  'var(--group-red)',
  'var(--group-orange)',
  'var(--group-yellow)',
  'var(--group-sky)',
  'var(--group-pink)',
  'var(--group-teal)',
  'var(--group-tomato)',
  'var(--group-brown)',
  'var(--group-purple)',
];

/**
 * Color for a product group (case-insensitive). Unknown groups get a stable
 * color from the palette via a deterministic hash of the normalized name —
 * never muted/white, so the icon always stays visible on both themes.
 */
export function groupColor(grupo) {
  const key = normalize(grupo);
  const match = Object.entries(GROUP_COLORS)
    .find(([name]) => normalize(name) === key);
  if (match) return match[1];
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (Math.imul(hash, 31) + key.charCodeAt(i)) | 0;
  }
  return GROUP_COLOR_PALETTE[Math.abs(hash) % GROUP_COLOR_PALETTE.length];
}

/** SVG for a category, with the neutral dot fallback. */
export function categoryIconSvg(categoria) {
  return CATEGORY_ICONS[categoria] || CATEGORY_ICONS._;
}
