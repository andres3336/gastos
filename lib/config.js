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

/** Raw CSV categories -> display metadata (Spanish money terms). */
export const CATEGORIES = {
  Extras: { label: 'Extras', color: '#f39c12' },
  Comida: { label: 'Comida', color: '#e74c3c' },
  Recibos: { label: 'Recibos', color: '#3498db' },
  Super: { label: 'Super', color: '#2ecc71' },
  Viajes: { label: 'Viajes', color: '#9b59b6' },
};

export const CATEGORY_ORDER = ['Recibos', 'Super', 'Comida', 'Viajes', 'Extras'];

/**
 * Categorías consumibles — las que tienen tope de control y se trackean en
 * el calendario y el consumo mensual. Recibos (pagos fijos) y Ahorros no son
 * consumibles: no tienen tope de control, son lo que son.
 */
export const CONSUMABLE_CATEGORIES = ['Super', 'Comida', 'Viajes', 'Extras'];

/**
 * Pagos fijos (servicios) para la checklist "Recibos del mes".
 * `dia` es un estimado del día de facturación; el límite real es día + 3.
 */
export const FIXED_BILLS = [
  { comercio: 'Kolbi', dia: 5 },
  { comercio: 'Telecable', dia: 6 },
  { comercio: 'IPTV', dia: 7 },
  { comercio: 'Marvin', dia: 10 },
  { comercio: 'CNFL', dia: 11 },
  { comercio: 'AYA', dia: 20 },
];

/**
 * Ahorros: recibos que te pagás a vos mismo (comercio "Ahorros", motivo en
 * descripcion, persona = dueño del ahorro). Se pagan el día 1 de cada mes.
 * Cuando un motivo se convierta en préstamo real (ej. el carro), la fila
 * sigue igual: cambia el monto y a quién se le paga, no la lógica.
 */
export const FIXED_SAVINGS = [
  { comercio: 'Ahorros', descripcion: 'Carro', meta: 'Auto', persona: 'Andres', dia: 1 },
  { comercio: 'Ahorros', descripcion: 'ASEIBM', meta: 'ASEIBM', persona: 'Andres', dia: 1 },
  { comercio: 'Ahorros', descripcion: 'Marchamo', meta: 'Marchamo', persona: 'Andres', dia: 1 },
  { comercio: 'Ahorros', descripcion: 'Marchamo', meta: 'Marchamo', persona: 'Doris', dia: 1 },
  { comercio: 'Ahorros', descripcion: 'Aguinaldo', meta: 'Aguinaldo', persona: 'Mari', dia: 1 },
  { comercio: 'Ahorros', descripcion: 'Aguinaldo', meta: 'Aguinaldo', persona: 'Marvin', dia: 1 },
];

/** Spanish category names used in the calculos sheet -> display labels. */
export const SEMAFORO_LABELS = {
  Ahorros: 'Ahorros',
  Recibos: 'Recibos',
  Extras: 'Extras',
  Comida: 'Comida',
  Super: 'Super',
  Viajes: 'Viajes',
  Queda: 'Sobrante',
};

/** Spanish persona names -> display labels. */
export const PERSONA_LABELS = {
  Andres: 'Andrés',
  Mari: 'Mari',
  Marvin: 'Marvin',
  Casa: 'Casa',
  Salidas: 'Salidas',
  Express: 'Express',
  Trabajo: 'Trabajo',
  Medico: 'Médico (Mari)',
};

/**
 * Máscara de personas para el filtro del calendario: agrupa los valores del
 * sheet en pocos dueños (así los chips no se llenan de variantes). Lo que no
 * esté acá cae en `PERSONA_OTROS`.
 */
export const PERSONA_MASK = {
  Andres: 'Andres',
  Salidas: 'Andres',
  Trabajo: 'Andres',
  Mari: 'Mari',
  Medico: 'Mari',
  Casa: 'Casa',
  Express: 'Casa',
};

export const PERSONA_OTROS = 'Otros';

/**
 * BCR envelope scheme (sobres), from gastos.md — one sobre per category.
 * `amount` = CRC per month, editable in Settings. `categories` = raw CSV
 * categories that count against the sobre.
 */
export const ENVELOPES = {
  recibos: {
    id: 'recibos',
    label: 'Recibos',
    amount: 70000,
    categories: ['Recibos'],
    note: 'Telecable + Kolbi + CNFL + IPTV (base real ~67,000).',
  },
  super: {
    id: 'super',
    label: 'Super',
    amount: 240000,
    categories: ['Super'],
    weeklyRule: 60000,
    note: 'Regla: 60,000 por tramo (días 1–7, 8–14, 15–21, 22–fin de mes).',
  },
  extras: {
    id: 'extras',
    label: 'Extras',
    amount: 70000,
    categories: ['Extras'],
    note: 'Compras discrecionales; los regalos son de temporada — presupuestalos con anticipación.',
  },
  comida: {
    id: 'comida',
    label: 'Comida',
    amount: 56000,
    categories: ['Comida'],
    note: 'Salidas a comer y delivery.',
  },
  viajes: {
    id: 'viajes',
    label: 'Viajes',
    amount: 101000,
    categories: ['Viajes'],
    note: 'Viajes en Uber/Didi.',
  },
  bloqueado: {
    id: 'bloqueado',
    label: 'Bloqueado',
    amount: null,
    categories: [],
    note: 'Fondos fuera de la cuenta principal por si hay fraude.',
  },
  abogado: {
    id: 'abogado',
    label: 'Abogado',
    amount: null,
    categories: [],
    note: 'Fondo del proceso legal; se borra al terminar.',
  },
  ahorros: {
    id: 'ahorros',
    label: 'Ahorros',
    amount: null,
    categories: [],
    note: 'Fondo del carro; las compras grandes viven acá, no en Extras.',
  },
};

export const ENVELOPE_ORDER = ['recibos', 'super', 'extras', 'comida', 'viajes', 'bloqueado', 'abogado', 'ahorros'];

/** Pali item classification classes (Spanish money terms). */
export const PALI_CLASSES = {
  grocery: { label: 'Super real', color: '#2ecc71' },
  household: { label: 'Hogar', color: '#3498db' },
  treat: { label: 'Antojos', color: '#f39c12' },
  other: { label: 'No es super', color: '#e74c3c' },
  unknown: { label: 'Sin clasificar', color: '#7f8c8d' },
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
