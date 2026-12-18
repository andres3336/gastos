# Lógica — reglas de cálculo

Todas las reglas están implementadas como funciones puras en `lib/calc.js`
(compartido servidor/cliente/tests). Los montos son CRC enteros sin decimales.

## 1. Fuentes de datos

| Clave | Hoja | Columnas |
|-------|------|----------|
| `raw` | Bitácora principal | `Categoria, Fecha, Persona, Comercio, Descripcion, Monto, Mes` |
| `calculos` | Vista de presupuesto (4 bloques) | ver §4 |
| `pali` | Detalle ítem por ítem del super | `Fecha, Grupo, Comercio, Descripcion, Monto` |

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

## 5. Consumo mensual (barra de gasto)

Una tarjeta en Hoy con **una barra por categoría consumible**, comparada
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
  - diff ≤ −10 pts → verde (vas atrás del ritmo — sobrado)
  - ±10 pts → amarillo (al día)
  - diff ≥ +10 pts → rojo (adelantado — vas a reventar el tope)
- El % mostrado sigue siendo absoluto (cuánto del Tope te comiste); el color
  dice cómo vas. En meses cerrados (elapsed = 1): verde hasta 90%, amarillo
  90–100%, rojo al pasarse. Presupuesto cero/desconocido: gris ("na").
  En períodos activos la barra muestra una rayita en el ritmo ideal
  (`elapsed`), la misma posición en todas las filas. La misma
barra de una línea se usa en la pestaña Sobres (número derecho = monto del
sobre) y en el Super semanal (número derecho = regla de la semana).

## 6. Sobres (esquema del BCR)

Un sobre por categoría; los montos se editan en Ajustes.

| Sobre | Monto | Categorías contadas | Notas |
|-------|-------|---------------------|-------|
| Recibos | 70,000/mes | Recibos | Base real ~67,000: Telecable 27.7k + Kolbi 10.6k + CNFL ~24.5k + IPTV 4k |
| Super | 240,000/mes | Super | Más la regla de 60,000 por tramo |
| Extras | 70,000/mes | Extras | Los regalos son de temporada |
| Comida | 56,000/mes | Comida | Salidas y delivery |
| Viajes | 101,000/mes | Viajes | Uber/Didi |
| Bloqueado / Abogado / Ahorros | — | — | Sin monto mensual; fondos fuera de la cuenta principal |

- **Piso**: al menos 25,000 CRC se quedan en la cuenta principal del BCR;
  nunca se mueven a los sobres.
- Recibos y Ahorros no son consumibles: no tienen tope de control, son lo
  que son (pagos fijos y ahorro) — por eso quedan fuera del tracking de
  consumo y de Consumo mensual. La tabla del calendario sí los muestra
  (muestra todo el raw).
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

## 8. Clasificación Pali (pestaña Super)

Cada ítem del Pali se clasifica en una de cinco clases:

| Clase | Significado | Color |
|-------|-------------|-------|
| `grocery` | Super real (comida) | verde |
| `household` | Hogar (limpieza/higiene) | azul |
| `treat` | Antojos (dulces, snacks, gaseosas) | naranja |
| `other` | No es super (juguetes, electrónica…) | rojo |
| `unknown` | Sin clasificar | gris |

Precedencia:

1. Palabras clave `other` (ej. TECLADO, MUÑECA, TENNIS) — siempre ganan.
2. Palabras clave `treat` (ej. GALLETA, HELADO, GINGERALE) — pisan al grupo.
3. Grupo base del Pali (`Carnes/Granos/Lacteos/Vegetales/Salsas/Harinas/
   Bebidas` → grocery, `Hogar` → household, `Postres` → treat).
4. Grupos desconocidos (el quirk de `Casa`) caen a las listas `household` y
   luego `grocery` sobre la descripción.

Ejemplo de gastos.md: una factura de 100,000 con un teclado mecánico de
85,000 **no es** super — la clase `other` marca exactamente eso.

## 9. Movimientos del mes (tabla del calendario)

- La tabla del calendario lista el raw del mes, con `monthRows`: filas del
  mes ordenadas **Z-A por `fecha`** (más reciente primero) y filtradas por
  categoría cuando hay un chip activo. Con el chip **Todo** no hay filtro de
  categoría (todo el raw, Recibos incluidos). Sin agrupación por defecto.
- Cada fila: icono de categoría (SVG inline de ancho fijo), fecha/hora
  (`12 Dic · 2:35 p. m.` desde el `fecha` normalizado), detalle
  `comercio — persona — descripción` (partes vacías se omiten; persona vía
  `PERSONA_LABELS`, fallback al valor crudo) y monto exacto en CRC.
- Los chips **Todo / Recibos / Super / Comida / Viajes / Extras** (con icono
  SVG) y los de **persona** (Todo + los buckets del mes, ver §13) filtran
  tabla y colores del grid a la vez y se combinan entre sí. Tocar un día
  filtra además por día (`monthRows(rows, month, day, [categoria], persona)`
  — todos los filtros se combinan), agrupa con un encabezado (día + total ya
  filtrado) y muestra "Quitar filtro", que limpia solo el día; los chips se
  mantienen.
- Días sin movimientos muestran "Sin movimientos ese día."; meses sin
  movimientos, "Sin movimientos ese mes."

## 10. Formateo

- Los agregados se muestran en **escala de miles, redondeados hacia arriba,
  sin sufijo**: `91,000` → `91`, `26,654` → `27` (el valor siempre es
  ×1,000 CRC, como la columna Tope del sheet).
- Los montos a nivel de transacción (eventos, facturas, compras individuales)
  se muestran exactos en CRC con separadores de miles y 0 decimales
  (`1,234,567`).
- Etiqueta de mes `2026-06` → `Jun 2026`; día `2026-12-17` → `Jue, 17 Dic`;
  hora `2026-06-01T14:35` → `2:35 p. m.`
- Los porcentajes se limitan a 100 para las barras.

## 11. Super semanal (semanas fijas por días del mes)

- El mes se divide en semanas fijas: **Semana 1** (1–7), **Semana 2** (8–14),
  **Semana 3** (15–21) y **Semana 4** (22–fin de mes). La última absorbe los
  meses de 28/29/30/31 días.
- Los límites de semana calendario nunca dividen una semana: un sábado 31 y
  un domingo 1 caen en semanas de meses distintos, así ninguna se "enmascara"
  artificialmente.
- Cada semana se compara contra la regla (60,000 por defecto) con la misma
  lógica verde/amarillo/rojo **por ritmo** del consumo mensual, pero dentro
  de la semana: la semana en curso usa su fracción transcurrida, las pasadas
  quedan cerradas y las futuras grises.
- No se marca la semana actual: si la semana en curso (o las siguientes)
  está en 0, es porque apenas empieza.

## 12. Navegación de mes y comparación

- **Navegación de mes**: Hoy tiene flechas ‹ › con un estado de mes
  compartido (Hoy, Sobres y Super son sensibles al mes). Límites: primer mes
  con datos hasta el mes actual.
- **Mes a mes**: `delta = (actual − anterior) / anterior`, redondeado a un
  porcentaje entero; se muestra en el total y por categoría. Rojo cuando el
  gasto subió, verde cuando bajó. Null cuando el mes anterior no tiene datos.
- **KPI de Hoy**: tres columnas, solo categorías consumibles — gastado del
  mes, restante del mes (`Σ Tope − gastado`, con los mismos Tope de Consumo
  mensual; negativo en rojo si el mes se pasó) y el delta vs el mes pasado.

## 13. Calendario: selector de días + tabla

- El grid de días es el selector (Lun–Dom, anclado al día real del 1°; la
  grilla siempre tiene las celdas del mes real y rellena con vacías).
- Chips de categoría (con icono) y de persona: **Todo** (por defecto)
  colorea solo con consumibles (Recibos no pintan el día, como antes);
  categoría y/o persona colorean solo con esa selección (combinación AND).
- **Máscara de personas** (`personaBucket` + `PERSONA_MASK` en
  `lib/config.js`): agrupa los valores del sheet en pocos dueños para que
  los chips no se llenen — Andres/Salidas/Trabajo → **Andrés**,
  Mari/Medico → **Mari**, Casa/Express → **Casa**, cualquier otro →
  **Otros**. Persona vacía no entra en los chips.
  **Tres tonos** relativos al día de mayor gasto de la selección (`max`):
  sin gasto = celda apagada, `< 15% del max` = verde (tranquilo),
  `15–50%` = amarillo (medio), `≥ 50%` = rojo (día fuerte).
- Debajo, la tabla de datos (ver §9); con Todo muestra todo el raw del mes,
  con una categoría solo esa; Z-A por fecha, sin agrupación por defecto.
- Tocar una celda filtra la tabla a ese día (combinado con el chip), muestra
  el encabezado con la fecha y el total filtrado, y el botón "Quitar filtro"
  (limpia solo el día).
- Sigue la navegación de mes (por defecto, el mes actual).

## 14. Recibos del mes (checklist de servicios)

- Los recibos no son consumibles: no entran en el KPI ni en Consumo mensual.
  En el calendario no pintan el día (los colores de "Todo" son solo
  consumibles), pero sí aparecen en la tabla cuando el chip es Todo. Su
  tracking es una **checklist** en Hoy, alimentada por `FIXED_BILLS`
  (const en `lib/config.js`): Kolbi 5, Telecable 6, IPTV 7, Marvin 10,
  CNFL 11, AYA 20.
- `dia` es un estimado del día de facturación; el límite real es `dia + 3`
  (3 días de gracia).
- Estados del mes actual: **pagado** (hay fila Recibos que matchea en el
  mes), **pendiente** (hoy ≤ día+3), **atrasado** (hoy > día+3). Meses
  pasados: pagado / no pagado.
- Representación: **grid 3×2 de tiles** — monto grande arriba, comercio
  abajo. Pagado → monto real + ✓ verde · sin registro → estimado (promedio
  de los últimos 3 pagos) en gris · atrasado → gris con la etiqueta en
  rojo. Sin progreso: para un pago fijo es un check (sí/no).

## 15. Ahorros del mes (barras con progreso del ciclo)

- Los ahorros son **recibos que te pagás a vos mismo**: filas Recibos con
  `comercio = Ahorros`, motivo en `descripcion` y dueño en `persona`
  (Carro, ASEIBM, Marchamo Andres/Doris, Aguinaldo Mari/Marvin), siempre el
  día 1. Cuando un motivo se convierta en préstamo real (ej. el carro), la
  fila no cambia: cambia el monto y a quién se le paga, no la lógica.
- Representación: **grid 3×2 de tiles** — monto grande arriba (acumulado
  del ciclo), etiqueta `descripcion persona` abajo. Pagado este mes → + ✓
  verde · sin registro este mes → acumulado en gris · atrasado → rojo. Es
  un check (sí/no), no un progreso.
- **Acumulado real** = suma de los pagos del motivo+persona dentro del ciclo
  dic→nov (`savingsAccumulated`); filas antes del ciclo no cuentan (reinicio
  anual). El ciclo (`savingsCycle`) también da el año en el separador del
  card. El motivo del raw puede diferir del sheet: `FIXED_SAVINGS` mapea con
  `meta` (ej. raw "Carro" ↔ sheet "Auto").

## 16. Sobras del mes (meses cerrados)

- Por categoría consumible con `Tope − gastado > 0`, muestra cuánto sobró
  para mover a un sobre. Plata con nombre no se gasta.
