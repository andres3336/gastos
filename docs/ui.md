# Especificación de UI

App de una sola página, mobile-first, interfaz en español, tema oscuro por
defecto con modo claro en Ajustes (persistido por dispositivo, aplicado antes
del primer pintado para evitar parpadeo). Barra de pestañas inferior.

## Esqueleto del layout

```
┌─────────────────────────────┐
│ Gastos           [↻]         │  header fijo: título + línea de sync + actualizar
│ Actualizado hace 5 min      │
│ ⚠ banner (errores / viejos) │  oculto salvo que se necesite
├─────────────────────────────┤
│ vista (1 de 5 pestañas)     │  scrolleable, lista de tarjetas
├─────────────────────────────┤
│ Hoy Categorías Super        │  pestañas fijas inferiores
│ Sobres Ajustes              │
└─────────────────────────────┘
```

## Pantallas

### 1. Hoy (`#today`)
- **Navegación de mes**: flechas `‹ Dic 2026 ›`; un estado de mes compartido
  (también maneja Super y Sobres). Límites: primer mes con datos hasta el mes
  actual; los meses pasados se etiquetan "pasado".
- KPI de 3 columnas (solo consumibles): **Gastado en \<mes\>** ·
  **Restante en \<mes\>** (Σ Tope consumibles − gastado, negativo en rojo si
  el mes se pasó) · **Vs mes pasado** (`+12%` rojo si subió, `−8%` verde si
  bajó). Todo en escala de miles.
- **Tarjeta Consumo mensual**: una barra por categoría consumible (Super,
  Comida, Viajes, Extras) contra el Tope del sheet (columna L), estilo
  PowerBI — etiqueta, porcentaje, barra con el gastado como marcador dentro,
  rayita de ritmo y el total al final, todo en una línea (escala de miles);
  el color es por ritmo (verde atrás del ritmo, amarillo al día, rojo
  adelantado o pasado del Tope) y el % es absoluto. Tope es un presupuesto
  fijo, así que la tarjeta funciona para cualquier mes. Recibos y Ahorros
  quedan fuera: no son consumibles ni tienen tope de control. Sin textos
  helper debajo.
- **Tarjeta Calendario**: chips de categoría (**Todo · Recibos · Super ·
  Comida · Viajes · Extras**, cada uno con su icono SVG) y de persona
  (**Todo** + los buckets del mes según la máscara: **Andrés**
  [Andres/Salidas/Trabajo], **Mari** [Mari/Médico], **Casa**
  [Casa/Express], **Otros** [el resto]) que filtran **colores y tabla** a la
  vez (se combinan entre sí). El grid
  de días (Lun–Dom × semanas, 31 celdas fijas ancladas al día real del 1°)
  es el selector; tres tonos relativos al día de mayor gasto de la
  selección — verde (tranquilo), amarillo (medio), rojo (gasto fuerte),
  apagada = sin gasto; sin leyenda. Con **Todo** los colores usan solo
  consumibles (Recibos no pintan el día); con categoría/persona, solo esa
  selección. Debajo va una **tabla**: con Todo muestra todo el raw del mes;
  con filtros, solo lo que matchea. Icono de categoría (SVG inline, ancho
  fijo), fecha/hora (`12 Dic · 2:35 p. m.`), detalle `comercio — persona —
  descripción` (persona con `PERSONA_LABELS`) y monto exacto. Por defecto
  **sin filtro de día**: lista plana, sin agrupar, orden **Z-A por fecha**.
  Tocar un día del grid **agrupa** ese día (encabezado con la fecha + total
  ya filtrado) y filtra la tabla (día + categoría + persona combinados);
  aparece el botón **"✕ Quitar filtro"**, que limpia solo el día. Sin día
  preseleccionado; días sin movimientos muestran "Sin movimientos ese día."
- **Tarjeta Recibos**: grid 3×2 de tiles para los servicios (Kolbi,
  Telecable, IPTV, Marvin, CNFL, AYA) — monto grande arriba y comercio
  abajo; pagado → monto real + ✓ verde, sin registro → estimado (promedio
  3 pagos) en gris, atrasado → gris con etiqueta roja.
- **Tarjeta Ahorros**: grid 3×2 de tiles con el acumulado del ciclo por
  motivo (`descripcion persona` abajo) — ✓ verde si se pagó este mes, gris
  si no, rojo si atrasado.
- **Tarjeta Sobras** (meses cerrados): categorías consumibles con
  Tope − gastado > 0.

### 2. Categorías (`#categories`)
- **Tarjeta Totales mensuales**: gráfico de barras apilado, últimos 6 meses,
  un dataset por categoría (colores de categoría).
- Una tarjeta por categoría (Recibos, Super, Comida, Viajes, Extras):
  - KPIs: este mes (con delta vs mes pasado), promedio 6 meses.
  - Recibos: tabla de colchón por comercio + total sugerido + aviso de meses
    con fuga.
  - Comida: desglose por persona (Express / Salidas / Trabajo) del mes.
  - Viajes: cantidad de viajes + viaje promedio + desglose por persona.
  - Extras: compras más grandes de todo el histórico (top 5).
  - Super: totales por tramo del mes seleccionado.

### 3. Super (`#super`)
- Título: `Super · Dic 2026` (sensible al mes).
- **Tarjeta Super semanal**: SEMANA 1–4 como barras de una línea contra la
  regla de 60,000 (sin marcar la actual: si está en 0, es la semana en
  curso), más la nota explicativa.
- Total del mes + 5 tiles KPI (Super real / Hogar / Antojos / No es super /
  Sin clasificar) + gráfico de dona.
- **Por grupo de productos**: barras horizontales (top 10 grupos).
- **No es super (histórico)**: lista marcada de ítems `other`.
- **Facturas**: `<details>` colapsables por factura del mes seleccionado
  (fecha, hora, cantidad de artículos, total), líneas de ítems con grupo +
  monto.

### 4. Sobres (`#envelopes`)
- Una tarjeta por sobre: Recibos 70,000, Super 240,000, Extras 70,000,
  Comida 56,000, Viajes 101,000 — barra de una línea (etiqueta, gastado,
  barra, total) + nota.
- Tarjetas informativas de Bloqueado / Abogado / Ahorros (sin monto mensual).
- **Tarjeta Sobres del sheet**: filas del bloque de sobres del sheet
  agrupadas por sobre, con totales mensuales, más la nota de discrepancia de
  Recibos (124,000 vs 70,000).

### 5. Ajustes (`#settings`)
- **Sincronización de datos**: última actualización, estado (en línea / sin
  conexión / datos viejos), Actualizar ahora.
- **Tema**: botones Oscuro / Claro (persistido en el dispositivo).
- **Montos de los sobres**: inputs numéricos para Recibos, Super, regla por
  tramo de Super, Extras, Comida, Viajes + campo de meses con fuga a excluir;
  Guardar persiste en localStorage.
- **Fuentes de datos**: las tres URLs de Google Sheets (solo lectura).
- **Acerca de**: notas de privacidad y de fuera de alcance.

## Componentes

- **Tarjeta**: fondo `#171a21`, borde 1px `#262b36`, radio 14px.
- **Tile KPI**: etiqueta (mayúsculas, muted) + valor (bold 18px).
- **Barra (gauge, estilo PowerBI)**: una sola línea — etiqueta (mayúsculas)
  · porcentaje · barra con el valor del gastado como marcador dentro · total.
  En períodos activos incluye una **rayita de ritmo ideal** en
  `día ÷ días del mes` (misma posición en todas las barras: es el reloj del
  período) — el componente unificado de Consumo mensual, Sobres y Super
  semanal (Sobres, al ser vista absoluta, la omite).
- **Chip**: etiqueta pequeña con borde para categorías y fechas.
- **Navegación de mes**: header `‹ Mes ›` con estados deshabilitados en los
  límites de datos.
- **Badge de delta**: `+12% vs mes pasado` (rojo sube / verde baja).
- **Banner**: franja amarilla de aviso para errores y datos viejos.

## Colores de la barra (por ritmo)

- Verde `#2ecc71` — vas >10 pts atrás del ritmo (sobrado).
- Amarillo `#f1c40f` — al día (±10 pts).
- Rojo `#e74c3c` — >10 pts adelantado, o ya te pasaste del Tope.

## Estados

- **Cargando**: la línea de sync muestra "Cargando…".
- **Vacío**: tarjeta con mensaje muted (`Aún no hay datos…`).
- **Viejos/error**: banner con el mensaje; los datos se siguen mostrando
  desde caché.
- **Sin conexión**: la línea de sync agrega "sin conexión"; la app sigue
  funcionando con la caché del service worker.

## Interacciones

- Las pestañas inferiores cambian de vista por hash de URL (`#today`,
  `#categories`, …).
- El botón de actualizar del header fuerza re-traer los sheets.
- Guardar en Ajustes re-renderiza las vistas afectadas al instante.
- Las facturas se expanden/colapsan en el lugar.

## Accesibilidad y ergonomía

- Stack de fuentes del sistema; targets de toque grandes (botones de 40px,
  filas de ancho completo).
- `aria-label` en botones de ícono; `<table>`, `<details>`, `<nav>`
  semánticos.
- Safe-areas respetadas (notch / barra de gestos) vía
  `env(safe-area-inset-*)`.
- Numerales tabulares en todos los montos.
