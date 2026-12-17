/**
 * Shared configuration: data sources, category metadata, envelopes and
 * classification rules.
 *
 * This module is pure data, so the exact same file runs on the server (Bun),
 * in the browser and in tests. Keep it free of platform APIs.
 *
 * Amounts are always CRC (Costa Rican colones), integers, no decimals.
 */

/** Published Google Sheets CSV endpoints (read-only). */
export const SHEET_URLS = {
  raw: '<REDACTED_SHEET_URL>',
  calculos: '<REDACTED_SHEET_URL>',
  pali: '<REDACTED_SHEET_URL>',
};

/** How long server-side sheet data is considered fresh (15 minutes). */
export const CACHE_TTL_MS = 15 * 60 * 1000;

/** Minimum balance to keep in the BCR main account, in CRC. */
export const FLOOR_MIN_CRC = 25000;

/** Raw CSV categories -> display metadata. */
export const CATEGORIES = {
  Extras: { label: 'Extras', color: '#f39c12' },
  Comida: { label: 'Food', color: '#e74c3c' },
  Recibos: { label: 'Bills', color: '#3498db' },
  Super: { label: 'Groceries', color: '#2ecc71' },
  Viajes: { label: 'Travel', color: '#9b59b6' },
};

export const CATEGORY_ORDER = ['Recibos', 'Super', 'Comida', 'Viajes', 'Extras'];

/** Spanish category names used in the calculos sheet -> English labels. */
export const SEMAFORO_LABELS = {
  Ahorros: 'Savings',
  Recibos: 'Bills',
  Extras: 'Extras',
  Comida: 'Food',
  Super: 'Groceries',
  Viajes: 'Travel',
  Queda: 'Remaining',
};

/** Spanish persona names -> English labels. */
export const PERSONA_LABELS = {
  Andres: 'Andrés',
  Mari: 'Mari',
  Marvin: 'Marvin',
  Casa: 'Household',
  Salidas: 'Outings',
  Express: 'Delivery',
  Trabajo: 'Work',
  Medico: 'Medical (Mari)',
};

/**
 * Proposed BCR envelope scheme (from gastos.md, editable in Settings).
 * `amount` = CRC per month. `categories` = raw CSV categories that count
 * against the envelope.
 */
export const ENVELOPES = {
  bills: {
    id: 'bills',
    label: 'Bills',
    esLabel: 'Recibos',
    amount: 70000,
    categories: ['Recibos'],
    note: 'Telecable + Kolbi + CNFL + IPTV (real base ~67k).',
  },
  groceries: {
    id: 'groceries',
    label: 'Groceries',
    esLabel: 'Super',
    amount: 240000,
    categories: ['Super'],
    weeklyRule: 60000,
    note: 'Weekly rule: 60,000 per week.',
  },
  daily: {
    id: 'daily',
    label: 'Daily spending',
    esLabel: 'Gastos diarios',
    amount: 230000,
    categories: ['Extras', 'Comida', 'Viajes'],
    split: { extras: 70000, food: 56000, travel: 101000 },
    note: 'Extras ~70k + food ~56k + travel ~101k.',
  },
  locked: {
    id: 'locked',
    label: 'Locked (fraud-safe stash)',
    esLabel: 'Bloqueado',
    amount: null,
    categories: [],
    note: 'Funds kept outside the main account in case of fraud.',
  },
  lawyer: {
    id: 'lawyer',
    label: 'Lawyer (temporary)',
    esLabel: 'Abogado',
    amount: null,
    categories: [],
    note: 'Legal process fund; will be removed when it ends.',
  },
  savings: {
    id: 'savings',
    label: 'Savings (car)',
    esLabel: 'Ahorros',
    amount: null,
    categories: [],
    note: 'Car fund; large purchases live here, not in Extras.',
  },
};

export const ENVELOPE_ORDER = ['bills', 'groceries', 'daily', 'locked', 'lawyer', 'savings'];

/** Pali item classification classes. */
export const PALI_CLASSES = {
  grocery: { label: 'Groceries', color: '#2ecc71' },
  household: { label: 'Household', color: '#3498db' },
  treat: { label: 'Treats', color: '#f39c12' },
  other: { label: 'Not groceries', color: '#e74c3c' },
  unknown: { label: 'Unclassified', color: '#7f8c8d' },
};

/** Default class per Pali product group. */
export const PALI_GROUP_BASE = {
  Carnes: 'grocery',
  Granos: 'grocery',
  Lacteos: 'grocery',
  Vegetales: 'grocery',
  Salsas: 'grocery',
  Harinas: 'grocery',
  Bebidas: 'grocery',
  Hogar: 'household',
  Postres: 'treat',
};

/**
 * Keyword rules, matched as uppercase substrings on the item description.
 * Order of precedence in classifyPali(): other > treat > group base >
 * household > grocery > unknown.
 */
export const PALI_KEYWORDS = {
  other: [
    'TECLADO', 'MUÑEC', 'JUGUETE', 'TENNIS', 'ZAPATO', 'AUDIFONO', 'PERFUME',
    'SARTEN', 'OLLA', 'FREIDORA', 'LICUADORA', 'TARJETA MEMORIA', 'CARGADOR',
    'ELECTRONIC',
  ],
  treat: [
    'GALLETA', 'HELADO', 'CEREAL', 'CHOCOLATE', 'GINGERALE', 'TROPICAL',
    'FRESCA', 'ZARZA', 'MAS TE', 'TE NEGRO', 'JUGO NARANJA', 'SMIRNOFF',
    'ELECTROLIT', 'ARROLLADITO', 'ROMPOPE', 'QUEQUE', 'LECHE CONDENSADA',
    'LECHE EVAPORADA', 'GELATINA', 'CREMA DULCE', 'CHIKY', 'TRIJUELAS',
    'ZUCARITAS', 'OREO', 'CHIPS AHOY', 'SORBETOS', 'BOKITAS', 'YUMMY',
    'CAMPECHANAS', 'CREMITAS', 'YIPPY', 'YEMMA', 'MERENDINA', 'MINIBARRITAS',
    'PAPAS CONGELADAS',
  ],
  household: [
    'PAPEL HIGIENICO', 'TOALLA', 'BAYGON', 'PASTA DIENTES', 'CEPILLO DIENTES',
    'ACONDICIONADOR', 'DETERGENTE', 'JABON', 'CLORO', 'DESINFECTANTE',
    'SUAVIZANTE', 'ESPONJA', 'LAVAPLATOS', 'DESODORANTE', 'PRESTOBARBA',
    'KOTEX', 'SALANDREWS', 'SANIODOR', 'GLADE', 'VANISH', 'ENJUAGE',
    'ALCOHOL', 'BOLSA', 'SERVILLETA',
  ],
  grocery: [
    'PAPA', 'CEBOLLA', 'TOMATE', 'SALCHICH', 'ARROZ', 'FRIJOL', 'HUEVO',
    'LECHE', 'QUESO', 'CARNE', 'POLLO', 'MANZANA', 'MANGA', 'LIMON',
    'ZANAHORIA', 'PAN', 'TORTILLA', 'HARINA', 'AZUCAR', 'CAFE', 'ACEITE',
    'ATUN', 'SALMON', 'CERDO', 'CHULETA', 'JAMON', 'TOCINETA', 'PECHUGA',
    'MOLIDA', 'BISTEC', 'CULANTRO', 'APIO', 'AYOTE', 'CAMOTE', 'PLATANO',
    'PAPAYA', 'PINA', 'MELON', 'SANDIA', 'REPOLLO', 'LECHUGA', 'CHILE',
    'HONGO', 'MAIZ', 'TIQUISQUE', 'PEPINO', 'COLIFLOR', 'REMOLACHA',
    'GUAYABA',
  ],
};
