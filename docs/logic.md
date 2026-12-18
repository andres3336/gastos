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

Una tarjeta en Hoy con **una barra por categoría**, comparada contra el
**Tope del sheet (calculos, columna L)** — el presupuesto esperado de consumo
mensual: Recibos 124, Extras 100, Comida 120, Super 230, Viajes 110
(×1,000 CRC; se saltan las filas Ahorros y Queda). El Tope es un presupuesto
fijo, así que la tarjeta funciona igual para cualquier mes: el gastado sale
de la bitácora del mes seleccionado, restante = Tope − gastado.

Cada fila es una sola línea, estilo PowerBI — etiqueta, porcentaje del
presupuesto, barra con el valor del gastado como marcador dentro y el total
al final:

```
RECIBOS   56%   [ ▓▓▓▓▓▓▓▓70▓▓░░░ ]   124
```

El marcador lleva el color de la zona (verde/amarillo/rojo) y nunca se sale
de la barra (se pega a los bordes). Si te pasás del presupuesto, el
porcentaje supera el 100 (ej. `105%`) y la barra queda roja.

El color del relleno depende de cuánto del presupuesto se ha gastado
(`Gastado / Tope`):

| Gastado | Color |
|---------|-------|
| 0–50% | verde |
| >50–75% | amarillo |
| >75% | rojo |

Acercarse al 100% del presupuesto lo pone rojo para llamar la atención; si
se pasó, sigue rojo. Presupuesto cero/desconocido es gris ("na"). La misma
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

## 9. Eventos (salidas)

- Agrupar todas las filas por día, ordenadas por hora.
- Una **salida** empieza en un viaje cuya descripción comienza con `Casa`
  (ej. `Casa - Rhomoser`) y termina en un viaje cuya descripción termina con
  `- Casa`.
- Todo lo del medio pertenece a esa salida (comida, compras, viajes extra).
- Las filas antes del primer viaje (o los días sin viajes) forman una salida
  "En casa"; un viaje de vuelta huérfano es un bloque "Viaje de vuelta".
- Los días se listan del más reciente al más viejo (45 por defecto).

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
  lógica verde/amarillo/rojo del consumo mensual.
- No se marca la semana actual: si la semana en curso (o las siguientes)
  está en 0, es porque apenas empieza.

## 12. Navegación de mes y comparación

- **Navegación de mes**: Hoy tiene flechas ‹ › con un estado de mes
  compartido (Hoy, Sobres y Super son sensibles al mes). Límites: primer mes
  con datos hasta el mes actual.
- **Mes a mes**: `delta = (actual − anterior) / anterior`, redondeado a un
  porcentaje entero; se muestra en el total y por categoría. Rojo cuando el
  gasto subió, verde cuando bajó. Null cuando el mes anterior no tiene datos.
- **KPI de Hoy**: cuatro columnas — gastado del mes, restante del mes
  (`Σ Tope − gastado`, con los mismos Tope de Consumo mensual; negativo en
  rojo si el mes se pasó), el delta vs el mes pasado y la **puntuación del
  mes** (ver §13).

## 13. Puntuación del mes (0–100)

Índice de adherencia al presupuesto, sensible al ritmo del mes:

```
días del mes = D · día actual = d (meses pasados: d = D, tope completo)
tope_prorrᵢ = topeᵢ × d/D
excesoᵢ = max(0, gastadoᵢ − tope_prorrᵢ)
penalización = 100 × Σ excesos / Σ tope_prorr
bonificación = +2 por categoría con gastado entre 0 y 70% de su tope_prorr
               (máx +10; categorías sin gasto no cuentan — un cero a mitad
               de mes no es ahorro)
puntuación = clamp(0–100, 100 − penalización + bonificación)
```

- Solo penaliza ir **adelantado al ritmo** del presupuesto (o pasarse del
  Tope completo en meses cerrados); estar bajo presupuesto no resta.
- Colores propios (acá el verde es bueno): ≥90 verde, 70–89 amarillo,
  <70 rojo.
- El KPI muestra el desglose de puntos por categoría (ej. `Super: −4 ·
  Comida: +2`).
- No es un juego: el 100 perfecto también puede significar que se recortó lo
  necesario. Es un espejo del orden del mes, no una meta.
