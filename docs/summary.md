# Resumen — estado actual (base para v3)

Síntesis de `requirements.md`, `constraints.md`, `architecture.md`,
`logic.md` y `ui.md`. Sirve como punto de partida para diseñar la v3; el
detalle normativo sigue viviendo en esos documentos.

## 1. Qué es la app hoy

- **Billetera personal de referencia, solo lectura**, para Andrés (Costa
  Rica): lee tres CSVs publicados de Google Sheets y presenta presupuestos,
  tendencias y sobres. No paga, no escribe, no se integra con bancos.
- **PWA mobile-first** en español, hoy tema oscuro por defecto con modo claro
  en Ajustes (la v3 invierte el default a claro, ver §8.1), servida por un
  **servidor Bun local** (`server/index.js`) en la LAN
  a un teléfono Android. Instalable; funciona sin conexión con la última copia
  cacheada.
- **Ajustes** (engranaje del header, `#settings`): sincronización, tema,
  montos de sobres + meses con fuga, URLs CSV y notas de privacidad. Todo
  persiste en `localStorage`.
- **Datos de prueba** (dado junto a Ajustes): set falso en memoria para el mes
  actual; conserva fijos, ahorros y meses anteriores; no escribe en disco/API.

## 2. Fuentes y reglas de datos

| Fuente | Contenido | Notas |
|--------|-----------|-------|
| `raw` | Bitácora: Categoria, Fecha, Persona, Comercio, Descripcion, Monto, Mes | Mes se deriva de Fecha; se saltan encabezado, filas basura y filas sin datos |
| `calculos` | 4 bloques: sobres, diciembre-por-persona, semáforo, resumen | Bloques 1–3 ×1,000; bloque 4 solo exhibición; parser por encabezado |
| `pali` | Detalle ítem por ítem del super | Fecha, Grupo, Comercio, Descripcion, Monto; sin filtros ni reclasificación |

- **6 categorías canónicas**: Recibos, Ahorros, Super, Comida, Viajes, Extras.
  **Ahorros es derivada**: filas Recibos con comercio `BCR`/`Ahorros`/`Sobres`
  (alias `Ahorro`) se reclasifican siempre en `cleanRaw`.
- **Consumibles** = Super, Comida, Viajes, Extras. Recibos y Ahorros no son
  consumibles: no pintan el grid, no entran a filtros ni a totales de
  Calendario/Consumo; viven en Sobres y en Presupuesto/Distribución.
- **Fechas**: se normalizan a `YYYY-MM-DDTHH:mm` de hora de pared CR sin zona;
  nunca se construye `Date` desde datos del sheet. Solo los helpers "ahora"
  usan el reloj del dispositivo.
- **Pisos y metas**: topes fijos en `calculos.semaforo` (Extras 100, Comida
  120, Super 230, Viajes 110; total 1,250k); piso de 25,000 CRC en la cuenta
  principal; sobres editables en Ajustes.
- **Comportamiento defensivo**: quirk de `Casa` en pali se muestra tal cual;
  fugas de AYA se excluyen de promedios; cambios de layout del sheet pueden
  romper el parser; subir `VERSION` de `sw.js` al cambiar el shell.

## 3. Pantallas actuales (7 pestañas + Ajustes)

| Pestaña | Hash | Navegación de mes | Contenido principal |
|---------|------|-------------------|---------------------|
| Mes | `#today2` | No (siempre mes actual) | Presupuesto (7 columnas 1/7, disponible arriba con signo y Restante global) |
| Otros | `#otros` | No (siempre mes actual) | Semanal (01–31), Gastos por categoría (4 meses) y Calendario |
| Sobres | `#sobres` | No (siempre mes actual) | Cards compactas Recibos y Ahorros al final; card Recibos (tabla Servicio·Tipo·Monto, pronóstico próximo mes); card Ahorros (ciclo dic–nov, pivote 12 meses) |
| Comida | `#comida` | Sí (compartida) | Consumo, Personas, Comercios, Piso necesario, Tendencias, Lugares, detalle por quincenas |
| Extras | `#extras` | Sí (compartida) | Consumo, Personas (raw), Comercios, Productos, Tendencias, detalle por quincenas |
| Super | `#super` | Sí (compartida) | Consumo, Grupos (barras con icono), Productos (Frecuentes/Valor), Facturas por quincena |
| Viajes | `#viajes` | Sí (compartida) | Consumo, Personas y motivos, Piso necesario, Tendencias, Trayectos, detalle por quincenas |

- Barra inferior horizontalmente scrolleable; la activa se centra.
- Hashes viejos `#calendar`, `#categories`, `#recibos`, `#ahorros` ya no
  existen; Calendario se monta dentro de Otros con `mountCalendar()`.

## 4. Reglas de cálculo clave (`lib/calc.js`, puro)

- **Formato**: agregados en miles redondeados hacia arriba sin sufijo (`fmtK`);
  transacciones exactas en CRC; porcentajes de barra limitados a 100.
- **Consumo / barra estilo PowerBI por ritmo**: gastado vs Tope; color según
  `gastado% − ritmo ideal` (±10 pts verde/amarillo/rojo) y rojo si ≥100%;
  meses cerrados usan 90/100; hay marca de ritmo ideal en períodos activos.
- **Presupuesto (Mes)**: `budgetDistribution` + `monthDistributionBreakdown` +
  `budgetCardItems`; arriba disponible = tope − gastado con signo (`+19`, `0`,
  `-8`; negativo en rojo) en millares redondeados al más cercano, abajo
  gastado/tope; `budgetTone` verde ≤60%, amarillo ≤80%, rojo >80%; Ahorros
  gris; Restante = Queda 145 + sobrantes positivos (los excedentes de una
  categoría no reducen el Restante).
- **Gastos por categoría**: 4 meses; tonos ≤85% normal, ≤100% amarillo, >100%
  rojo; Restante con signo, positivo en rojo, con cada categoría limitada a su
  Tope.
- **Calendario / Semanal**: semáforo diario consumible ≤10k verde,
  10–30k amarillo, >30k rojo; filtros combinables (categorías, personas con
  `PERSONA_MASK`, monto); quincenas 1–15 / 16–fin con la actual primero y
  abierta en el mes actual.
- **Sobres Recibos**: `FIXED_BILLS` con `kind` fijo/variable; variables =
  promedio últimos 3 pagos con fallback al sheet; fijos = monto del sheet con
  fallback al promedio; límite de pago `dia + 3`; pronóstico próximo mes
  (`billMonthlyForecast`). Detección de fugas por descripción "fuga" y
  colchones promediando 6 contribuciones sin fugas.
- **Sobres Ahorros**: ciclo dic→nov; meta anual = 12 × monto mensual del
  sheet; `FIXED_SAVINGS` mapea motivo raw ↔ sheet; series/pivote proyectan
  meses futuros en gris.
- **Piso necesario** (Viajes/Comida): ventana de 6 meses cerrados y motivos
  esenciales (`Trabajo`, `Medico` / solo `Trabajo` en Comida); promedio y
  mínimo, total real por mes.
- **Distribución y Balance** (§17 en `logic.md`): dos donuts con centro
  1,250k y barras apiladas — describen lógica que hoy no está montada en la
  pestaña Mes (ver §7).
- **Quincenas**: helpers únicos `groupByQuincena`, `sortQuincenas`,
  `quincenaOpenState`; Calendario y Super comparten el patrón.

## 5. Patrones de UI obligatorios (`docs/ui.md`)

- Tarjeta estándar, `cardHead()` sticky, `collapse-group` para `<details>`,
  tabla con montos a la derecha y `tabular-nums`, `cantidad × promedio =
  total`.
- **Color**: semántico solo para estado (60/80, 85/100, 50/75, semáforo del
  grid); identidad solo para categorías/grupos (iconos SVG inline, paleta con
  variante de tema, hash estable para desconocidos). Iconos nunca emoji.
- **Datos del sheet verbatim**: no se reclasifican grupos, comercios,
  descripciones ni personas; `humanizeText` es solo presentación.
- **Cálculos puros en `lib/calc.js`**; las vistas formatean y presentan. Las
  reglas no se duplican en views.
- Fuente del sistema, escala 9–20px, sin fuentes nuevas; targets de 40px;
  safe-areas; `aria-label` en botones de icono.

## 6. Restricciones que definen la v3

- **Solo lectura** y **sin pagos/APIs bancarias**; sin comparación
  carro-vs-viajes.
- **Solo Bun, cero build step**, sin dependencias salvo Chart.js vendoreado;
  sin CDNs, analíticas ni nube.
- **Privacidad y LAN**: sin auth; no exponer a internet. Sin conexión se usa
  la última copia cacheada (servidor en disco/memoria TTL 15 min + service
  worker).
- **Portabilidad futura a Kotlin**: `lib/` sin frameworks, `lib/config.js`
  como fuente única de reglas y defaults.
- **Idioma**: UI y docs en español; código/commits en inglés.
- **Cache busting**: subir `VERSION` en `public/sw.js` con cada cambio del
  shell.
- **Fuera de alcance**: escritura en sheets, ingreso de gastos, auth, hosting
  público.

## 7. Deuda y observaciones detectadas (para tener en cuenta en v3)

- **Docs vs código**: `views/categorias.js` sigue existiendo y `app.js` la
  importa como wrapper de las pestañas de categoría, aunque `logic.md`/`ui.md`
  dicen que fue eliminada. `views/today.js` (vieja pestaña con Distribución y
  Balance) quedó como código muerto y no está referenciado.
- **Distribución/Balance**: `logic.md` §17 los describe con detalle, pero UI
  dice explícitamente que Mes no tiene cards Distribución/Balance; hay que
  decidir si entran o se elimina la sección.
- **Barra de Consumo**: `logic.md` §5 define colores por ritmo con marca de
  ritmo ideal; `ui.md` (sección Componentes) todavía menciona promedio diario
  grueso, tinte gris hasta el gasto del mes anterior y leyenda — conviene
  unificar la especificación antes de portarla a v3.
- **Ejemplo desactualizado** en `logic.md` §5 (fila `RECIBOS 56%`) cuando
  Recibos no es consumible.
- **Duplicación narrativa** entre `logic.md` y `ui.md` (Presupuesto,
  Calendario, Sobres): riesgoso para mantener sincronizado; en v3 conviene
  una sola fuente por regla.
- **Meses hardcodeados** en ejemplos de tabla (`Dic, Nov, Oct, Sep`) y
  referencias a "hoy" con datos de dic 2026; revisar si el diseño v3 asume
  mes actual fijo o no.
- **IDs de requisitos** con huecos (FR-14 a FR-16 inexistentes); limpiar al
  reescribir la especificación v3.
- **Estado compartido de mes**: solo Super/Comida/Viajes/Extras navegan; Mes,
  Sobres y Calendario siempre usan el mes actual. Confirmar si v3 mantiene esa
  división.
- **Dependencias de presentación**: paleta/iconos de grupos y `PERSONA_MASK`
  están en config/UI y se repiten en docs; centralizar en v3.

## 8. Reglas pedidas para la v3 (feedback)

Estas cuatro reglas son requisitos transversales de la v3; aplican a todas
las vistas y reemplazan las excepciones actuales por vista. El plan de
implementación concreto está en `docs/v3.md`.

### 8.1 Tema claro por defecto

- La v3 arranca en **tema claro** cuando no hay preferencia guardada.
- El usuario puede cambiarlo a oscuro en Ajustes y la elección persiste por
  dispositivo.
- Hoy el default es oscuro en tres lugares que hay que invertir de forma
  coordinada: `public/index.html` (pre-paint), `public/js/app.js`
  (`applyTheme` / carga de settings) y `public/js/views/settings.js` (botón
  activo); el CSS debe dejar de asumir `:root` oscuro como base.

### 8.2 Tipografía y colores de texto estándar

- Definir **tokens únicos** para `h1`, `h2`, `h3`, cuerpo, hint/caption y
  label, con tamaño, peso, color (`--text` / `--muted`) y `line-height`
  fijos. Ninguna vista define su propio tamaño o color de encabezado.
- Hoy hay decenas de `font-size` hardcodeados en `app.css` y `mes2.css`
  (encabezados de 14/16/18/20 px, títulos de card de 12/13/13.5 px, etc.), lo
  que produce títulos de tarjeta distintos entre pestañas. Migrar todo a
  tokens/clases semánticas.

### 8.3 Escala fija para data-labels

- Una sola escala de **data-labels** (valores numéricos, etiquetas de datos,
  hints, unidades) para toda la app; nada de 7, 8, 9, 10, 11 px elegidos por
  vista.
- Hoy los tamaños oscilan entre 7 px y 18 px con casos de 7/8 px en CSS
  responsive (`mes2.css`) y `9px` repetido en muchas reglas. Unificar en
  tokens (`--fs-data`, `--fs-data-sm`, etc.) y verificar contraste/tamaño
  mínimo legible en móvil.

### 8.4 Un solo conditional-color-formatting

- Una única función/regla de color condicional para toda la app, con los
  mismos umbrales y el mismo lenguaje visual. Hoy conviven:
  - `budgetTone` **60/80/100** (Presupuesto de Mes, héroes de Consumo, chips);
  - `spendStatus` **por ritmo** ±10 pts (barra de Consumo);
  - tabla Gastos por categoría **85/100**;
  - Ahorros **50/75/100**;
  - semáforo del Calendario/Semanal **10k/30k** (absoluto).
- En particular, **Ahorros cambia de color según la vista**: gris/neutro en
  Presupuesto de Mes, 50/75/100 en la card de Sobres, y el mismo concepto
  aparece con reglas distintas. En v3 hay que definir una tabla de tonos
  canónica (por tipo de métrica: gasto vs tope, avance de meta, umbral
  absoluto diario) y que todas las vistas la consuman desde `lib/calc.js` o
  un helper compartido, sin umbrales duplicados en views/CSS.
- El color debe seguir siendo semántico (siempre con texto/porcentaje) y no
  mezclarse con la paleta de identidad de categorías/grupos.
