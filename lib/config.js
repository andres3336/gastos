/**
 * Shared configuration: data sources, category metadata, envelopes and
 * classification rules.
 *
 * This module is pure data, so the exact same file runs on the server (Bun),
 * in the browser and in tests. Keep it free of platform APIs.
 *
 * Amounts are always CRC (Costa Rican colones), integers, no decimals.
 */

/**
 * Sheet sources are user private. Keep them out of the public repo: serve
 * them by environment variables ( Bun server ) or paste them in Ajustes; the
 * browser stores those overrides only in localStorage.
 * Env names: GASTOS_SHEET_RAW, GASTOS_SHEET_CALCULOS, GASTOS_SHEET_PALI.
 */
export const SHEET_URLS = {
  raw: '',
  calculos: '',
  pali: '',
};

/** How long server-side sheet data is considered fresh (15 minutes). */
export const CACHE_TTL_MS = 15 * 60 * 1000;

/**
 * Raw rows before this month are ignored everywhere (charts, averages,
 * navigation). The user tracks data from June 2026 onward.
 */
export const DATA_START_MONTH = '2026-06';

/** Minimum balance to keep in the BCR main account, in CRC. */
export const FLOOR_MIN_CRC = 25000;

/**
 * Canonical categories -> display metadata (Spanish money terms).
 * Ahorros is not always a raw category: cleanRaw() derives it from Recibos
 * rows whose comercio is BCR / Ahorros / Sobres (legacy Ahorro included).
 */
export const CATEGORIES = {
  Recibos: { label: 'Recibos', color: '#3498db' },
  Ahorros: { label: 'Ahorros', color: '#16a085' },
  Super: { label: 'Super', color: '#27ae60' },
  Comida: { label: 'Comida', color: '#e74c3c' },
  Viajes: { label: 'Viajes', color: '#9b59b6' },
  Extras: { label: 'Extras', color: '#f39c12' },
};

/** All six categories, in display order (Ahorros included). */
export const CATEGORY_ORDER = ['Recibos', 'Ahorros', 'Super', 'Comida', 'Viajes', 'Extras'];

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
  { comercio: 'Kolbi', dia: 5, kind: 'fijo' },
  { comercio: 'Telecable', dia: 6, kind: 'fijo' },
  { comercio: 'IPTV', dia: 7, kind: 'fijo' },
  { comercio: 'ESPH', meta: 'SINPE', dia: 14, kind: 'variable' },
  { comercio: 'CNFL', dia: 11, kind: 'variable' },
  { comercio: 'AYA', dia: 20, kind: 'variable' },
];

/**
 * Comercios que, aunque el raw los tenga en la categoría Recibos, son
 * realmente Ahorros (pagos a uno mismo / transferencias a sobres).
 */
export const SAVINGS_COMERCIOS = ['Ahorros', 'Ahorro', 'BCR', 'Sobres'];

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
  Queda: 'Restante',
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
  Delivery: 'Casa',
  Express: 'Casa',
};

export const PERSONA_OTROS = 'Otros';

/**
 * Motivos esenciales de Viajes (trabajo y médico): lo que no es ocio ni
 * propios. El "piso necesario" del mes se calcula solo con estos.
 */
export const TRIP_ESSENTIAL_MOTIVES = ['Trabajo', 'Medico'];

/**
 * Motivo esencial de Comida (trabajo): el "piso necesario" de la pestaña
 * Comida se calcula solo con estas comidas — no incluye salidas ni delivery.
 */
export const FOOD_ESSENTIAL_MOTIVES = ['Trabajo'];

/** Motivo raw de Viajes -> label corto para la pestaña Viajes. */
export const TRIP_MOTIVE_LABELS = {
  Andres: 'Propios',
  Mari: 'Propios',
  Trabajo: 'Trabajo',
  Salidas: 'Salidas',
  Medico: 'Médico',
};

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
    note: 'Presupuesto mensual del supermercado (detalle ítem por ítem en la pestaña Super).',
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
