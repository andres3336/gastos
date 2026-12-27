# Lógica — reglas de cálculo

Todas las reglas están implementadas como funciones puras en `lib/calc.js`
(compartido servidor/cliente/tests). Los montos son CRC enteros sin decimales.

## 1. Fuentes de datos

| Clave | Hoja | Columnas |
|-------|------|----------|
| `raw` | Bitácora principal | `Categoria, Fecha, Persona, Comercio, Descripcion, Monto, Mes` |
| `calculos` | Vista de presupuesto (4 bloques) | ver §4 |
| `pali` | Detalle ítem por ítem del super | `Fecha, Grupo, Comercio, Descripcion, Monto` |

### Categorías canónicas

La app trabaja con seis categorías, en este orden de presentación:

`Recibos`, `Ahorros`, `Super`, `Comida`, `Viajes`, `Extras`.

- **Ahorros es una categoría derivada**: no depende de que el raw la escriba
  así. `cleanRaw()` reclasifica como Ahorros toda fila `Recibos` cuyo
  `comercio` sea `BCR`, `Ahorros` o `Sobres` (comparación case-insensitive;
  `Ahorro` se mantiene como alias legado). La lista vive en
  `SAVINGS_COMERCIOS` (`lib/config.js`).
- **Consumibles** son solo `Super`, `Comida`, `Viajes` y `Extras`
  (`CONSUMABLE_CATEGORIES`): son las que tienen Tope de control en Consumo,
  el hero de Consumo y el grid del Calendario. Recibos y Ahorros son pagos
  fijos / ahorro, y se muestran en sus tarjetas propias.
- La tabla **Gastos por categoría** vive en la pestaña **Otros**
  (`otros.js`) y muestra las seis categorías (Ahorros siempre visible) más
  `Restante` por los últimos 4 meses; ver §20.

## 2. Reglas de limpieza (raw.csv)

- Saltar la fila de encabezado.
- Saltar filas en blanco y filas basura (ej. `,,,,,,Dec`).
- Saltar filas sin `Categoria` o `Fecha`, o con fecha/monto no parseable.
- Los montos pueden venir entre comillas (`"6,000"`) o sin ellas (`652`):
  se quitan comas y se redondea a entero.
- La columna `Mes` se ignora; el mes se deriva de `Fecha`.

## 3. Fechas (hora de Costa Rica)

- Formato de entrada: `MM/DD/YY hh:mm AM/PM` (export de Google Sheets).
- Se normaliza a un string fijo y ordenable `YYYY-MM-DDTHH:mm` (24h),
  manejando 12 AM → 00 y 12 PM → 12.
- El string es **hora de pared sin zona horaria** (CR es UTC-6 sin horario
  de verano). Nunca se construye un `Date` a partir de timestamps del sheet,
  así que la matemática de mes/día/hora y la comparación lexicográfica son
  idénticas en el servidor, el teléfono y los tests. Solo los helpers "ahora"
  (`currentMonthKey`, `weekStart`) usan el reloj del dispositivo, y solo
  corren en un teléfono de CR.

## 4. La hoja calculos (4 bloques lado a lado)

| Bloque | Columnas | Significado | Escala |
|--------|----------|-------------|--------|
| 1. sobres | A–E | Sobre / Persona / Descripcion / Mensual / Anual | `num*1000` |
| 2. diciembre-por-persona | G–I | Categoria / Persona / Suma | `num*1000` |
| 3. semáforo | K–N | Categoria / Tope / Suma / Restante | `num*1000` |
| 4. resumen | P–R | Categoria / Descripcion / Suma | **solo exhibición** (CRC completos como `13,200,000`) |

- Bloques 1–3: el valor `90` significa `90,000 CRC` → multiplicar por 1,000.
- Bloque 4: montos mixtos/completos escritos a mano; nunca se interpretan,
  solo se formatean para exhibir.
- Los bloques se parsean por nombre de encabezado, no por número de columna,
  de modo que reordenar columnas no rompe el parser.

## 5. Consumo (barra de gasto)

Una tarjeta en Mes con **una barra por categoría consumible**, comparada
contra el **Tope del sheet (calculos, columna L)**: Extras 100, Comida 120,
Super 230, Viajes 110 (×1,000 CRC). Recibos y Ahorros quedan fuera: no son
consumibles ni tienen tope de control — son lo que son. El Tope es un
presupuesto fijo, así que la tarjeta funciona igual para cualquier mes: el
gastado sale de la bitácora del mes seleccionado, restante = Tope − gastado.

Cada fila es una sola línea, estilo PowerBI — etiqueta, porcentaje del
presupuesto, barra con el valor del gastado como marcador dentro y el total
al final:

```
RECIBOS   56%   [ ▓▓▓▓▓▓▓▓70▓▓░░░ ]   124
```

El marcador lleva el color de la zona (verde/amarillo/rojo) y nunca se sale
de la barra (se pega a los bordes). Si te pasás del presupuesto, el
porcentaje supera el 100 (ej. `105%`) y la barra queda roja.

El color del relleno es **por ritmo** (pace-aware), no absoluto:

- `elapsed` = progreso del período (mes actual: día ÷ días del mes; mes
  cerrado: 1).
- `diff = gastado% − ritmo ideal`:
  - gastado ≥ 100% del Tope → rojo (ya se pasó)
  - diff ≤ −10 pts → verde (vas atrás del ritmo)
  - ±10 pts → amarillo (al día)
  - diff ≥ +10 pts → rojo (adelantado — vas a reventar el tope)
- El % mostrado sigue siendo absoluto (cuánto del Tope te comiste); el color
  dice cómo vas. En meses cerrados (elapsed = 1): verde hasta 90%, amarillo
  90–100%, rojo al pasarse. Presupuesto cero/desconocido: gris ("na").
  En períodos activos la barra muestra una rayita en el ritmo ideal
  (`elapsed`), la misma posición en todas las filas.

## 6. Sobres (esquema del BCR)

Un sobre por categoría; los montos se editan en Ajustes.

| Sobre | Monto | Categorías contadas | Notas |
|-------|-------|---------------------|-------|
| Recibos | 70,000/mes | Recibos | Base real ~67,000: Telecable 27.7k + Kolbi 10.6k + CNFL ~24.5k + IPTV 4k |
| Super | 240,000/mes | Super | Presupuesto mensual del supermercado |
| Extras | 70,000/mes | Extras | Los regalos son de temporada |
| Comida | 56,000/mes | Comida | Salidas y delivery |
| Viajes | 101,000/mes | Viajes | Uber/Didi |
| Bloqueado / Abogado / Ahorros | — | — | Sin monto mensual; fondos fuera de la cuenta principal |

- **Piso**: al menos 25,000 CRC se quedan en la cuenta principal del BCR;
  nunca se mueven a los sobres.
- Recibos y Ahorros no son consumibles: no tienen tope de control, son lo
  que son (pagos fijos y ahorro) — por eso quedan fuera del tracking de
  consumo y de Consumo. Nunca pintan el grid ni entran a los filtros o
  totales del Calendario; se muestran en las tarjetas **Recibos** y
  **Ahorros** de la pestaña **Sobres** (detalle y estado compacto al final).
- Cada sobre usa la misma barra de una línea (gastado | barra | total).
- Discrepancia conocida: el sheet presupuesta Recibos en ~124,000 (incl. AYA
  30,000 + SINPE 20,000). La app muestra ambos y no decide — decide el
  usuario.

## 7. Recibos: detección de fugas y colchones

- Un mes es **mes con fuga** cuando la descripción de alguna fila
  Recibos/AYA contiene "fuga". Se pueden excluir meses extra manualmente
  (Ajustes).
- **Colchón** por comercio de recibo (Telecable, Kolbi, CNFL, AYA, IPTV):
  - Los recibos pagados "por varios meses" (ej. IPTV "3 meses") se reparten
    entre esos meses antes de promediar.
  - Promedio de las últimas 6 contribuciones mensuales, excluyendo los meses
    con fuga (método de gastos.md: promedio de los últimos 3–6 meses como
    colchón).

## 8. Grupos de producto (pestaña Super)

- La pestaña Super usa el detalle Pali (`data.pali`) para grupos, productos y
  facturas, filtrado al mes seleccionado. El hero de presupuesto usa la misma
  fuente que Mes (`monthSpend` sobre `raw`); en los datos actuales ambos
  totales coinciden.
- Cada ítem conserva el `Grupo` **tal cual viene del sheet**: la PWA no
  filtra, no reclasifica y no interpreta palabras clave. Un grupo raro como
  `Casa` se muestra como un grupo más.
- `paliGroupBreakdown(items)` suma `monto` por `grupo`, cuenta los artículos y
  ordena de mayor a menor, desempatando A-Z. `paliGroupTotals` es la misma
  lista sin el conteo.
- Con muchas categorías una dona llena de colores no se distingue: los grupos
  se muestran como **barras ordenadas** de 12px de alto con radio de píldora
  (igual que el hero de Consumo). La barra de cada grupo es relativa al grupo
  de mayor monto (ese llena el ancho) y al lado va el monto exacto en CRC y el
  porcentaje del total del mes. Así se comparan tanto los grupos grandes como
  los que casi no se consumen. Cada grupo lleva un icono SVG de identidad
  coloreado por grupo (paleta con variante de tema; los desconocidos usan un
  hash estable de la paleta), solo presentación: el nombre sigue viniendo del
  sheet.
- El hero superior es el mismo de Mes (`budgetHero`): Tope `Super` de
  `calculos.semaforo`, gasto del mes (`monthSpend`) y restante = Tope − gasto.
  Formato en miles (`fmtK`), tono 60/80 y delta vs mes pasado. Sin Tope, el
  restante queda en `—`. `categoryBudget` centraliza este snapshot para Mes y
  Super.
- `paliProductRankings(items)` agrupa por descripción y devuelve:
  **top 5 por cantidad** (para la división **Frecuentes**) y **top 5 por
  precio** (monto promedio por compra, para la división **Valor**; el sheet no
  trae precio unitario). La UI muestra ambas listas como
  `cantidad × promedio = total`, alineado a la derecha. Ya no se calcula el
  “más barato entre los 10 más comprados”.
- Los ítems sin grupo caen en `?`; no se inventan categorías.

## 9. Movimientos del mes (tabla del calendario)

- La tarjeta Calendario lista solo las filas consumibles del mes, con
  `monthRows`: filas del mes ordenadas **Z-A por `fecha`** (más reciente
  primero) y filtradas por categorías, personas y rango de monto cuando hay
  filtros activos. Agrupada por quincena por defecto (ver §13).
- Cada fila: icono de categoría (SVG inline de ancho fijo), fecha/hora
  (`12 Dic · 2:35 p. m.` desde el `fecha` normalizado), detalle
  `comercio — persona — descripción` (partes vacías se omiten; persona vía
  `PERSONA_LABELS`, fallback al valor crudo) y monto exacto en CRC.
- Los desplegables **Categorías** (multi-select, sin iconos), **Personas**
  (multi-select, buckets del mes, ver §13) y **Monto** (single-select: Pequeña
  10,000 / Mediana 30,000 / Grande +30,000 CRC; rangos inclusivos, Grande sin
  tope superior)
  filtran tabla y colores del grid a la vez y se combinan entre sí; dentro de
  cada filtro los valores suman (OR). Cada opción de Categorías/Personas
  muestra el conteo de filas que matchea con el otro filtro; las de conteo 0
  quedan visibles pero deshabilitadas, y una selección que deja de existir al
  cambiar el otro filtro se limpia sola. Tocar un día filtra además por día
  (`monthRows(rows, month, day, categorias, personas, amountRange)` — todos
  los filtros se combinan), agrupa con un encabezado (día + total ya
  filtrado). La **✕** limpia categorías, personas, monto y día de una vez.
- Días sin movimientos muestran "Sin movimientos ese día."; meses sin
  movimientos, "Sin movimientos ese mes."

## 10. Formateo

- Los agregados se muestran en **escala de miles, redondeados hacia arriba,
  sin sufijo**: `91,000` → `91`, `26,654` → `27` (el valor siempre es
  ×1,000 CRC, como la columna Tope del sheet). Excepción: el detalle de Super
  (grupos, productos y facturas) muestra los totales exactos en CRC.
- Los montos a nivel de transacción (eventos, facturas, compras individuales)
  se muestran exactos en CRC con separadores de miles y 0 decimales
  (`1,234,567`).
- Etiqueta de mes `2026-06` → `Jun 2026`; día `2026-12-17` → `Jue, 17 Dic`;
  hora `2026-06-01T14:35` → `2:35 p. m.`
- Los porcentajes se limitan a 100 para las barras.

## 11. Facturas del super (pestaña Super)

- Las facturas del mes se agrupan por `fecha` normalizada (misma marca de
  tiempo = misma factura) con `paliReceipts` y se ordenan de la más reciente a
  la más vieja.
- Después se agrupan en dos quincenas con `groupByQuincena` (día 1–15 y
  16–fin). La quincena en curso va primero (`sortQuincenas`) y su estado
  abierto/cerrado sale de `quincenaOpenState`: en el mes actual se abre la
  quincena en curso; en meses pasados ambas inician colapsadas. Es el mismo
  patrón del Calendario.
- Dentro de cada quincena, todas las facturas se muestran expandidas. El
  encabezado de cada factura usa `fmtDateTimeLabel`: `12 Dic · 2:35 p. m.`,
  el mismo formato de la tabla del calendario, más la cantidad de artículos
  (`1 artículo` / `N artículos`) y el total.
- La cabecera de la tarjeta muestra `Cantidad N` con el número de facturas del
  mes. Ya no existe el resumen **Más gastado / Más comprado**
  (`paliReceiptInsights` se removió).
- La tabla de tres columnas **Grupo · Descripción · Monto** usa
  `sortPaliItems`: Grupo A-Z y luego Descripción A-Z (grupos vacíos al final).
  Los montos van exactos en CRC tal como vienen del sheet.
- La columna Grupo muestra solo un icono SVG de identidad coloreado por grupo
  (paleta con variante de tema; desconocidos con hash estable); el nombre del
  grupo va en `title`/`aria-label` y en la leyenda sticky de la tarjeta. El
  mapa de iconos y colores es solo presentación (fallback carrito); el grupo
  sigue siendo el del sheet y no se reclasifica.
- Las descripciones se muestran con `humanizeText`: el sheet las trae en
  mayúsculas y se pasan a frase (`LECHE 1L` → `Leche 1L`), conservando tokens
  con dígitos y el texto que ya viene en minúsculas/mixto. Es solo
  presentación: el dato crudo no se reescribe.
- No se agrupan ni se filtran los ítems por clase: el grupo es el del sheet.

## 12. Navegación de mes y comparación

- **Navegación de mes**: Super, Comida, Viajes y Extras tienen flechas ‹ › y
  un `<select>` con todos los meses presentes en los datos (Comida, Viajes y
  Extras: `raw`; Super: unión `pali` + `raw`), para saltar directo a
  cualquier mes anterior sin borrar ni ocultar meses. `monthNavigator`
  calcula la lista y los límites; `monthNav`/`bindMonthNav` pintan y conectan
  el mismo componente en esas cuatro pestañas. No se muestra un badge
  “pasado”: el mes seleccionado ya está en el título. **Mes** (`today2`),
  **Otros** (`otros`) y **Sobres** no navegan: siempre muestran el mes actual
  (`currentMonthKey()`); lo reflejan en el header junto a "Gastos", sin borrar
  el mes compartido de las otras pestañas. El piso de datos es junio 2026.
- **Barra de pestañas**: las 7 pestañas — **Mes** (`today2`), **Sobres**
  (`sobres`), **Comida** (`comida`), **Extras** (`extras`), **Super**
  (`super`), **Viajes** (`viajes`) y **Otros** (`otros`) — viven en una fila
  inferior horizontalmente scrolleable (icono + etiqueta, ancho mínimo, activa
  centrada con `scrollIntoView`). Calendario ya no es pestaña: su tarjeta se
  monta al final de Otros. Categorías, Recibos y Ahorros tampoco son pestañas
  separadas: la tabla de categorías está en Otros, Recibos/Ahorros en Sobres
  (las cards compactas de estado también se movieron a Sobres).
- **Mes a mes**: `delta = (actual − anterior) / anterior`, redondeado a un
  porcentaje entero; se muestra en el total y por categoría. Rojo cuando el
  gasto subió, verde cuando bajó. Null cuando el mes anterior no tiene datos.

## 13. Presupuesto, Otros y Calendario

- La única card de `today2.js` es **Presupuesto** (reemplazó las cards
  Consumo y Categorías en Mes). Usa `monthDistributionBreakdown(raw, month)`
  (desglose por Super, Comida, Viajes, Extras, Recibos y Ahorros; aplica la
  regla de Ahorros) y `budgetDistribution(calculos)` (total 1,250 y mapa
  `topes`). `budgetCardItems(breakdown, budget)` arma las 7 columnas:
  - 7 columnas de igual ancho (1/7) en orden alfabético Ahorros, Comida,
    Extras, Recibos, Super, Viajes y Restante (Restante al final).
  - Arriba **disponible = Tope − gastado** en miles (`fmtSignedThousands`):
    positivo o cero con `+`/`0`, negativo con `-` en rojo. Sin tope queda
    `null` (`—`). Ej.: Ahorros 440−440 = `0`; Comida 100−81 = `+19`;
    Recibos 125−133 = `-8`.
  - Los campos `spentK`, `topeK` y `disponibleK` usan **redondeo al millar
    más cercano** para que los números visibles de cada columna cuadren.
  - Barra de 7 px llena en proporción a gastado/tope (track neutro) con
    `budgetTone(gastado, tope)` — verde ≤60%, amarillo ≤80%, rojo >80% —;
    **Ahorros** gris/neutro.
  - Debajo: nombre en negrita (600) + `gastado/tope` en miles a 10 px
    (`81/100`).
  - **Restante** = suma de sobrantes positivos por categoría + Queda (145):
    cada categoría cuenta como máximo su Tope, así que un **excedente no
    reduce el Restante** (queda visible solo en su columna en rojo). Con los
    datos reales da `+340` (`145 + 19 + 63 + 70 + 43`), barra con el gasto
    dentro de topes (`910/1250`) y `budgetTone(gastadoConTope, total)`; abajo
    `usado/total`; tampoco usa `∞`.
  - `title` y `aria-label` llevan el monto exacto, el disponible, el % del
    tope y el tono.
- La pestaña **Otros** (`public/js/views/otros.js`, `#otros`) agrupa al
  inicio **Semanal**, luego **Gastos por categoría** y al final **Calendario**,
  siempre sobre el mes actual y sin sección colapsable.
- La tarjeta **Calendario** ya no es una pestaña: `public/js/views/calendar.js`
  exporta `mountCalendar(root, raw, month)`, que la inserta al final de Otros
  y arma sus filtros, grid y tabla. Siempre usa
  el mes actual (`currentMonthKey()`), sin `monthNav`, `monthNavigator` ni
  `bindMonthNav`; `isCurrent` es siempre `true` y la quincena actual queda
  abierta por defecto. Se eliminó la antigua tarjeta **Sobres** duplicada
  dentro de Calendario.
- El grid de días es el selector (Lun–Dom, anclado al día real del 1°; la
  grilla siempre tiene las celdas del mes real y rellena con vacías).
- La tarjeta **Calendario** trabaja solo con Super, Comida, Viajes y Extras:
  Recibos y Ahorros nunca entran al grid, a los filtros ni a sus totales.
- Desplegables de categoría (multi-select, sin icono, solo consumibles),
  persona (multi-select) y rango de monto; colorean y filtran el grid y la
  tabla consumible. Cada opción muestra cuántas filas matchea con el otro
  filtro; las opciones con 0 se deshabilitan (ej. Casa → Extras 0).
- **Máscara de personas** (`personaBucket` + `PERSONA_MASK` en
  `lib/config.js`): agrupa los valores del sheet en pocos dueños para que
  los filtros no se llenen — Andres/Salidas/Trabajo → **Andrés**,
  Mari/Medico → **Mari**, Casa/Delivery/Express → **Casa**, cualquier otro →
  **Otros**. Persona vacía no entra en los filtros del calendario.
  **Tres tonos** absolutos (semáforo) según el total consumible filtrado del
  día: sin gasto = celda apagada, `≤ 10,000` = verde,
  `10,001–30,000` = amarillo, `> 30,000` = rojo.
- Debajo, la tabla de consumibles (ver §9); Z-A por fecha. Sin día
  seleccionado se agrupa en dos `<details>` colapsables: **Quincena 1** y
  **Quincena 2**, cada una con su total filtrado en el encabezado. La
  quincena en curso va primero y se abre por defecto; los filtros solo
  recortan las filas dentro de los grupos y el estado abierto/cerrado se
  conserva al filtrar.
- Tocar una celda filtra la tabla a ese día (combinado con los demás
  filtros), la desagrupa y muestra el encabezado con la fecha y el total
  consumible; la **✕** del filtro limpia todo y vuelve a las quincenas.
  Al pie de la tarjeta, **Subtotal categorías** refleja las filas visibles.

## 14. Sobres: Recibos (pronóstico próximo mes)

- La pestaña **Sobres** (`#sobres`, `views/sobres.js`) reemplaza las antiguas
  pestañas Recibos y Ahorros. Siempre trabaja con el mes actual
  (`currentMonthKey()`), sin `monthNav` ni navegación de mes.
- Al final muestra las dos **cards compactas de estado** movidas de Mes
  (`paymentsStatusHtml` → `statCardHtml`): Recibos (pagados/atrasados) y
  Ahorros (mensual/acumulado), después de las cards detalladas.
- `FIXED_BILLS` (`lib/config.js`) clasifica cada servicio con `kind`:
  - `variable`: AYA, CNFL y ESPH (ESPH ↔ `SINPE` en el sheet).
  - `fijo`: Kolbi, Telecable e IPTV.
  - `dia` sigue siendo un estimado del día de facturación; el límite de pago
    es `dia + 3` (3 días de gracia).
- `billMonthlyForecast(rows, calculos, bill, month, n = 3)` devuelve el
  pronóstico mensual en CRC o `null` cuando no hay ninguna referencia:
  - `variable`: promedio de los últimos `n` pagos (`billAverage`) primero,
    con fallback a `billExpected` (columna D del sheet, bloque Recibos).
  - `fijo`: `billExpected` primero, con fallback a `billAverage`.
- Card **Recibos** (hint “Próximo mes”): una sola tabla **Servicio · Tipo ·
  Monto** con el pronóstico por servicio, variables primero y luego fijos; la
  columna **Tipo** muestra `Variable` o `Fijo` (promedio de los últimos 3
  pagos para variables, monto de referencia del sheet para fijos); al pie
  muestra el **total a amortizar el próximo mes** (suma de todos los
  servicios). Sin referencia se muestra `—`. Sin subtotales por bloque,
  estados de pago, quincenas ni tendencias.
  Los recibos siguen sin ser consumibles: no entran al grid ni a los totales
  consumibles del Calendario.

## 15. Sobres: Ahorros (ciclo anual)

> **Regla fija de Ahorros:** toda fila con categoría `Recibos` cuyo `comercio`
> sea `BCR`, `Ahorros`, `Sobres` o `Ahorro` se cuenta como **Ahorros**, nunca
> como Recibos. La comparación es case-insensitive y la lista vive en
> `SAVINGS_COMERCIOS` (`lib/config.js`); la aplican `cleanRaw`,
> `savingsRowMatches` y `monthDistribution`, así que también vale para los
> donuts de Distribución.

- Los ahorros son **recibos que te pagás a vos mismo**: filas con
  `comercio = Ahorros` (o, en el raw legado, filas Recibos con comercio
  `BCR`, `Sobres` o `Ahorro` — se reclasifican como Ahorros al limpiar el
  CSV), motivo en `descripcion` y dueño en `persona` (Carro, ASEIBM,
  Marchamo Andres/Doris, Aguinaldo Mari/Marvin), siempre el día 1. Cuando un
  motivo se convierta en préstamo real (ej. el carro), la fila no cambia:
  cambia el monto y a quién se le paga, no la lógica.
- `savingsCycle(month)` define el ciclo **dic → nov** (diciembre es el mes 1
  del ciclo del año siguiente; `cycleYear`, `index`, `start`).
  `savingsAccumulated(rows, bill, month)` suma los pagos del motivo+persona
  dentro del ciclo hasta el mes; filas antes del ciclo o posteriores al mes no
  cuentan (reinicio anual).
- `savingsTarget(calculos, bill)` = **12 × el monto mensual del sheet**
  (`calculos.sobres`, bloque Ahorros, columna D; match por `meta` o
  `descripcion` + persona). Ej.: Marchamo/Andrés 25,000 × 12 = 300,000. Sin
  meta devuelve `null`. El motivo del raw puede diferir del sheet:
  `FIXED_SAVINGS` mapea con `meta` (ej. raw "Carro" ↔ sheet "Auto").
- `savingsCycleTotal(rows, calculos, month, bills = FIXED_SAVINGS)` devuelve
  `accumulated`, `monthlyTarget`, `annualTarget`, `monthsElapsed`,
  `monthsTotal: 12`, `cycleStart`, `cycleYear` y `pct` (acumulado / meta
  anual, `null` sin meta). Lo usa la card **Ahorros**.
- `savingsCycleSeries(rows, calculos, month, bills = FIXED_SAVINGS)` devuelve
  12 entradas dic → nov ascendentes `{ month, monthly, accumulated, pct }`:
  - meses pasados y el actual: total mensual, acumulado desde el inicio del
    ciclo y `pct` de la meta anual (`null` sin meta);
  - meses futuros: proyección `{ monthly, accumulated, pct, projected: true }`
    usando la meta mensual (`annualTarget / 12`) como ritmo, o el promedio
    mensual real del ciclo si no hay meta; `accumulated` continúa desde el
    último mes real (la UI muestra solo la proyección final a noviembre en
    gris);
- `savingsCycleRows(rows, month, bills = FIXED_SAVINGS)` devuelve las filas
  individuales del ciclo dic→nov hasta `month`, más nuevas primero, cada una
  con su `accumulated` corrido desde el inicio del ciclo (cada fila cuenta una
  sola vez).
- `savingsCyclePivot(rows, calculos, month, bills = FIXED_SAVINGS)` devuelve
  `{ months, rows }`: 12 meses del ciclo con flag `projected`, y por cada
  motivo/persona `{ bill, monthly, values }` con el último pago real del ciclo
  (fallback meta mensual del sheet) y el acumulado de cada mes; los meses
  futuros se proyectan en gris con ese `monthly`.
  - cada fila cuenta una sola vez (aunque matchee varios bills) y se ignoran
    las filas fuera del ciclo o posteriores al mes actual.
- Card **Ahorros** (hint `Ciclo Dic YYYY – Nov YYYY`): muestra acumulado vs
  meta anual en miles, restante, barra de avance con umbrales ≤50% verde,
  ≤75% amarillo, >75% rojo (en ahorros, rojo es avance alto, no sobregasto;
  sin meta, `—` y barra en 0) y la tabla mes a mes **Mes · Aportado ·
  Acumulado** de `savingsCycleSeries`, con el mes actual resaltado y los
  futuros en gris con la proyección. Sin motivos ni gauges, tendencias ni quincenas.

## 16. Excedentes del mes (meses cerrados)

- Por categoría consumible con `Tope − gastado > 0`, muestra cuánto sobró
  para mover a un sobre. Plata con nombre no se gasta.

## 17. Distribución (dos donuts)

- Card de Distribución, solo mes actual. Ambos donuts comparten el centro
  **1,250k** = suma de todos los Tope de `calculos.semaforo`.
- **Gastado**: Consumo real (`monthSpend` de Super/Comida/Viajes/Extras),
  Recibos reales del mes, Ahorros reales del mes y `Restante` gris =
  1,250k − esos tres. Si el gasto real supera 1,250k, el centro pasa a ser la
  suma real y el Restante queda en 0.
- **Presupuesto** (`budgetDistribution`): Consumo = Σ Tope consumibles,
  Recibos = Tope Recibos, Ahorros = Tope Ahorros y Restante = Queda / lo que
  no cae en esos tres. Con el sheet actual: 540k + 125k + 440k + 145k =
  1,250k.
- Como Ahorros vale 440k en ambos y el total es el mismo, su porción queda en
  ~35% en los dos donuts.
- Leyenda compacta debajo de cada donut: punto de color, etiqueta, monto en
  miles y porcentaje sobre el centro.
- **Balance**: `balanceCategories` devuelve el gasto del mes por categoría en
  orden fijo — Super, Comida, Viajes, Extras, Recibos y Ahorros — con su Tope
  del sheet. El gráfico usa barras apiladas: gasto en verde + restante del
  Tope en gris (= presupuesto de la categoría); si el gasto supera el Tope,
  la barra completa va en rojo. Ahorros también se dibuja como barra porque
  se paga completo el día 1.

## 18. Mes y Otros (resumen de consumo y pagos)

### Mes (`#today2`)

- **Presupuesto**: única card de Mes; reemplaza las antiguas cards Consumo y
  Categorías. Usa `monthDistributionBreakdown(raw, month)` +
  `budgetDistribution(calculos)` (total 1,250 = suma de todos los topes) +
  `budgetCardItems`. Encabezado `Presupuesto` con hint `Total 1,250` como
  referencia del tope del mes. 7 columnas iguales (1/7) en orden alfabético:
  Ahorros, Comida, Extras, Recibos, Super, Viajes y Restante; **disponible**
  (tope − gastado) arriba con signo y `fmtSignedThousands` (+19, 0, -8;
  negativo en rojo), barra de 7 px llena en proporción a gastado/tope con
  `budgetTone` (verde ≤60%, amarillo ≤80%, rojo >80%; Ahorros gris/neutro) y
  abajo nombre en negrita (600) + `gastado/tope` a 10 px. Redondeo al millar
  más cercano para que cada columna cuadre. **Restante** = Queda 145 +
  sobrantes positivos de cada categoría (los excedentes no restan), barra con
  el gasto limitado a topes (`910/1250`) y tono global; abajo `usado/total`;
  no usa `∞`. Solo lectura.
- **Recibos/Ahorros**: las cards compactas de estado se movieron al tab
  **Sobres** (después de Recibos/Ahorros detallados, tal cual estaban). Sus
  cálculos viven en `sobres.js` (`paymentsStatusHtml`, §14–15): Recibos con
  `billCheck` + `billAverage`/`billExpected` y Ahorros por grupo con
  `savingsTarget` ÷ 12 y `savingsCycle`.
- Los cálculos viven acá, no en una tarjeta “Cómo se calcula” dentro de la
  UI.

### Otros (`#otros`)

- **Semanal** (antes Días): primera card; compacta de solo lectura con los
  días 01–31 agrupados por semana (lun–dom) en filas de 7. Reutiliza
  `monthDayTotals(raw, month, CONSUMABLE_CATEGORIES)` y los niveles de
  `calendarGrid` (sin gasto apagada, ≤10,000 verde, 10,001–30,000 amarillo,
  >30,000 rojo); Recibos y Ahorros no pintan el día. No filtra transacciones.
- **Gastos por categoría**: la tabla de 4 meses descrita en §20; siempre usa
  `currentMonthKey()` (mes actual + 3 anteriores) y no tiene navegador de mes.
- **Calendario**: card montada por `mountCalendar(container, raw, month)` (ver
  §13), siempre sobre el mes actual.
- Orden de cards en Otros: **Semanal**, **Gastos por categoría** y
  **Calendario**. No hay sección colapsable “Más”.

## 19. Datos de prueba (cliente)

- El botón de dado junto a Ajustes activa un modo de datos falsos para el
  mes actual. Todo ocurre en memoria: no escribe en los sheets, la API ni
  localStorage.
- `buildFakeData(data, month)` reemplaza las filas del mes actual:
  - **conserva** IPTV, Kolbi, Telecable y todas las filas de Ahorros;
  - **conserva** los meses anteriores (la comparación vs mes pasado y los
    promedios de recibos siguen usando datos reales);
  - **genera** consumibles (Super, Comida, Viajes, Extras) con fechas del día
    1 al día actual y montos objetivo entre 35% y 125% del Tope de cada
    categoría, para poder ver los estados verde/amarillo/rojo;
  - **genera** ESPH, CNFL y AYA a veces pagados (monto entre 80% y 130% del
    promedio de los últimos 3 pagos) y a veces sin pago, para ver pendiente,
    atrasado y “sobre la referencia”.
- El set falso actualiza `fetchedAt` a la hora de generación; la barra de
  estado muestra `Datos de prueba · Actualizado …`.
- El detalle Pali (`data.pali`) no se modifica: el botón solo reemplaza filas
  de `data.raw`.
- Al desactivar el botón se restaura `state.realData`. Recargar la app o
  actualizar las fuentes también vuelve a los datos reales.

## 20. Mes: Gastos por categoría (4 meses)

- La tabla **Gastos por categoría** vive en `public/js/views/otros.js`
  (constantes y lógica movidas de la ex `views/categories.js`, eliminada) y
  se muestra en la pestaña **Otros**. Usa `currentMonthKey()` y los últimos
  4 meses (actual + 3 anteriores, del más nuevo al más viejo), sin navegador
  de mes.
- Tabla sin columna de total, filas **Ahorros, Recibos, Super, Viajes,
  Comida, Extras, Restante** y columnas **Tope, Dic, Nov, Oct, Sep**. La
  columna Tope muestra el Tope mensual de la categoría en miles (Restante
  `—`). Ahorros siempre está visible.
- Cada celda de mes muestra el monto en miles y su color sale del porcentaje
  del Tope mensual: ≤85% texto por defecto, >85% y ≤100% amarillo, >100%
  rojo. Sin negrita en los valores excedidos ni en Restante. Sin Tope, el
  valor queda en color de texto normal. El tooltip lleva el monto exacto, el
  porcentaje y si se excedió.
- **Restante** = suma de las categorías + Ahorros con cada categoría
  **limitada a su Tope** − presupuesto total, por mes, con signo (negativo si
  sobra presupuesto, positivo si se pasó); positivo va en rojo sin negrita.
  Los excedentes de una categoría no cuentan para el Restante.
  `presupuestoTotal` es la suma de Topes del sheet (1,250k con los datos
  actuales) y el gasto sale de `monthSpend(rows, month, [categoria])` por
  categoría de `CATEGORY_FLOW_ORDER`.
- Los montos se muestran en miles: `fmtK` para los totales y `signedK` para
  Restante (-443, +12, 0).

## 21. Comida y Extras

Comida y Extras trabajan sobre `raw` (sin `pali`), comparten la navegación
de mes y reutilizan los helpers puros de Viajes/Super (`monthWindow`,
`tripPersonBreakdown`, `tripMotiveBreakdown`, `tripMonthlySummary`,
`tripRouteRankings`, `tripEssentialFloor`, `categoryBudget`, `monthSpend`).

- **Comida** (`categoria === 'Comida'`):
  - Personas por `PERSONA_MASK` (Andrés = Salidas/Trabajo, Casa = Express) con
    motivos raw en chips; `tripPersonBreakdown`.
  - Comercios con `merchantBreakdown(rows)`: agrupa `comercio` trim + espacios
    colapsados + case-insensitive conservando la primera grafía; vacío `?`;
    `{comercio,total,count,average}`, orden total desc, count desc, A–Z.
  - Piso necesario con `tripEssentialFloor(allComidas, months,
    FOOD_ESSENTIAL_MOTIVES)` y `FOOD_ESSENTIAL_MOTIVES = ['Trabajo']`; ventana
    de 6 meses cerrados; el total combinado es por mes real.
  - Lugares con `tripRouteRankings(monthComidas, 5)` (top 5 de
    `descripcion`, case-insensitive, primera grafía, motivo dominante).
  - Tendencias: `tripMotiveBreakdown` + `tripMonthlyByPerson` en la ventana
    de 6 meses cerrados; patrón de día con sáb+dom ≥40% → fin de semana.
- **Extras** (`categoria === 'Extras'`):
  - Personas con `rawPersonBreakdown(rows)`: agrupa la `persona` raw (trim;
    vacío `?`) sin `PERSONA_MASK` (Marvin/Miriam no se mezclan en Otros),
    `{persona,total,count,average}`, orden total desc, count desc, A–Z.
  - Tendencias por mes con `monthlyByRawPerson(rows, months)`: un
    `{month,total,count,people: rawPersonBreakdown(rowsDelMes)}` por mes,
    meses vacíos en 0.
  - Productos reutiliza `paliProductRankings(rows)` sobre `descripcion`
    (Frecuentes por cantidad, Valor por promedio).
  - Comercios con `merchantBreakdown`; sin Piso necesario.
