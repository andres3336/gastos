# Requisitos — Gastos PWA

## Propósito

Gastos es una **billetera personal de referencia** para Andrés (Costa Rica).
Es una PWA **solo lectura**: lee tres CSVs publicados de Google Sheets,
analiza los datos de gastos y presenta presupuestos, tendencias y avance de
sobres. **No hace pagos, no escribe nada y no tiene integraciones bancarias**:
todos los datos se ingresan a mano en los Google Sheets y la app solo los lee.

La app corre **en local**: un servidor Bun en la PC de la casa sirve la PWA a
un teléfono Android en la misma red Wi-Fi, donde se puede anclar a la
pantalla de inicio con Chrome.

## Usuarios

- **Andrés** — el único usuario. Analiza gastos, sigue los presupuestos,
  revisa facturas del super y las salidas en el teléfono.
- **Su mamá (Mari)** — su gasto es parte de los datos (persona `Mari`,
  `Medico`, `Casa`), pero ella no opera la app.

## Convención de idioma

- **Español** en toda la interfaz, documentación y textos visibles.
- **Verbatim** para los datos: categorías canónicas (`Recibos`, `Ahorros`,
  `Super`, `Comida`, `Viajes`, `Extras`), personas, comercios, nombres de
  productos y descripciones se muestran tal cual se escribieron en los
  sheets. `Ahorros` es una categoría derivada: se obtiene de las filas
  `Recibos` cuyo comercio es `BCR`, `Ahorros` o `Sobres` (y el alias legado
  `Ahorro`).
- El código (identificadores, comentarios, commits) se mantiene en inglés
  como convención técnica.

## Requisitos funcionales

| ID | Requisito |
|----|-----------|
| FR-1 | Leer tres fuentes por HTTPS: `raw` (bitácora principal de gastos), `calculos` (presupuestos/hoja de cálculo) y `pali` (detalle ítem por ítem del supermercado). |
| FR-2 | Re-traer las fuentes cada 15 minutos como máximo; guardar la última copia en disco y servirla cuando la red/Google no responde (flag `stale`). |
| FR-3 | Limpiar `raw.csv`: saltar el encabezado, filas en blanco, filas basura (`,,,,,,Dec`) y filas sin fecha/categoría/monto. Parsear fechas `MM/DD/YY hh:mm AM/PM` y montos CRC enteros (con o sin comillas). **Ahorros es una categoría derivada**: reclasificar como Ahorros las filas Recibos cuyo comercio sea `BCR`, `Ahorros` o `Sobres` (case-insensitive, lista `SAVINGS_COMERCIOS`; `Ahorro` se acepta como alias legado); nunca contarlas como Recibos. |
| FR-4 | Parsear los cuatro bloques de la hoja `calculos` (sobres, diciembre-por-persona, semáforo, resumen) aplicando la escala `num*1000` a los bloques 1–3 y dejando el bloque 4 como valores de exhibición. |
| FR-5 | **Mes** (`#today2`): sin navegación de mes, siempre muestra el mes actual (reflejado en el header junto a "Gastos") y no toca el mes compartido de las otras pestañas. Hero **Consumo** con Σ Topes consumibles, gasto, restante, delta vs mes pasado, barra con tono verde ≤60% / amarillo ≤80% / rojo >80% y chips solo para excepciones (categorías excedidas, recibos o ahorros atrasados; sin “Todo al día”). Después del hero va la card **Categorías** (ver FR-7), luego la tabla **Gastos por categoría** movida desde el tab Categorías (ver FR-6), las cards compactas **Recibos** y **Ahorros** (ver FR-13) y, como última card, **Calendario** (ver FR-7). Sin KPI separado ni tarjetas Distribución/Balance. |
| FR-6 | **Gastos por categoría** (tabla en Mes, después de la card Categorías): últimos 4 meses terminando en el mes actual (mes actual + 3 anteriores, del más nuevo al más viejo), sin navegación de mes, flechas ni selector. Tabla sin columna de total: filas **Ahorros, Recibos, Super, Viajes, Comida, Extras, Restante** y columnas **Categoría, Tope** y los 4 meses; la columna Tope muestra el Tope mensual de la categoría en miles (Restante `—`) y los valores de los meses van en miles. Color del valor según el % del Tope mensual de su categoría: ≤85% texto normal (`var(--text)`), >85% y ≤100% amarillo, >100% rojo; sin negrita en excedidos ni en Restante. La fila **Restante** por mes = `(categorías + Ahorros) − presupuesto total`, con signo (negativo si sobra, positivo si se pasó) y positivo en rojo sin negrita. Tooltip con monto exacto, % y excedido. Nota: `Normal ≤85% · Amarillo 85–100% · Rojo >100%`. Ahorros siempre está visible. Sin tarjeta Gastos por persona, Persona × categoría, resumen "Por categoría · \<mes\>" ni detalle de movimientos. |
| FR-7 | **Categorías** (card en Mes, después del hero Consumo y antes de Gastos por categoría; antes era la card “Porcentajes” de Calendario): 7 columnas y anchos conservados — Super, Comida, Viajes, Extras, Recibos, Ahorros y Restante — con valor consumido arriba en escala de miles, barra de 7px y nombre de categoría; ya no muestra porcentaje abajo (`.dist-pct` eliminado). Las barras `.dist-fill` usan semáforo verde/amarillo/rojo con `budgetTone` (verde ≤60%, amarillo ≤80%, rojo >80% del tope); sin tope, barra vacía/neutra; ya no usan color de identidad de categoría. El relleno es `consumo / tope` de la categoría (máximo 100%). Restante = presupuesto total − gasto real (mínimo 0), su ancho es `restante / presupuesto total` y su tono es `budgetTone(gastoTotal, presupuestoTotal)`. `title`/aria con monto exacto, % del total y % del tope; sin leyenda separada. **Calendario** (última card de Mes, después de Recibos y Ahorros; ya no es pestaña ni tiene card propia en la navegación): siempre sobre el mes actual, sin `monthNav`, flechas ni selector. Filtros desplegables de categoría (multi-select, solo consumibles), persona (multi-select, buckets de la máscara) y rango de monto (Pequeña / Mediana / Grande) que filtran colores y tabla a la vez; grid de días con tres tonos absolutos (semáforo: verde ≤10,000 / amarillo 10,001–30,000 / rojo >30,000); tabla con icono de categoría (SVG, ancho fijo), fecha/hora, detalle `comercio — persona — descripción` (persona con `PERSONA_LABELS`) y monto exacto, orden Z-A por fecha. Sin día seleccionado la tabla se agrupa en dos `<details>` colapsables — **Quincena 1** y **Quincena 2** — con el total filtrado en el encabezado; la quincena en curso va primero y se abre por defecto; los filtros solo recortan las filas dentro de los grupos. Tocar un día del grid filtra y desagrupa a ese día (total consumible); la ✕ limpia todos los filtros. Al pie, **Subtotal categorías** refleja las filas visibles. Se eliminó la antigua card **Sobres** de Calendario (duplicaba el tab Sobres). |
| FR-8 | **Super**: para el mes seleccionado (misma navegación de mes que Comida, Viajes y Extras, sin badge “pasado”), hero de **Consumo** con el mismo componente/formato de Mes (Tope Super del sheet, gasto, restante, delta vs mes pasado y tono 60/80); card **Grupos** con hint **Grupos N**: barras ordenadas de mayor a menor, de 12px de alto con radio de píldora, relativas al grupo más alto, con monto exacto y porcentaje del total, y un icono SVG de identidad por grupo coloreado con la paleta de grupos (variante clara/oscura; desconocidos con color estable por hash; solo presentación, fallback carrito). El campo `Grupo` se usa tal cual viene de `pali.csv` —sin filtros, reclasificación ni palabras clave en la PWA—. **Productos**: dos divisiones apiladas separadas por una línea horizontal, **Frecuentes** (top 5 por cantidad) y **Valor** (top 5 por precio promedio por compra), con cada fila formateada a la derecha como `cantidad × promedio = total`; sin bloque “Barato y frecuente”. **Facturas**: cabecera con **`Cantidad N`** (número de facturas del mes); dos `<details>` colapsables por quincena (1–15 / 16–fin) como Calendario, con la quincena en curso primero, abierta en el mes actual y ambas colapsadas en meses pasados; dentro de cada quincena todas las facturas se muestran expandidas (fecha/hora con el mismo formato de la tabla del calendario, cantidad de artículos y total) sin click por factura. Se removieron los resúmenes **Más gastado / Más comprado**. La tabla de tres columnas **Grupo · Descripción · Monto** se ordena Grupo A-Z y luego Descripción A-Z; la columna Grupo muestra solo un icono SVG y una leyenda sticky después del título traduce cada icono a su grupo; las descripciones se normalizan a frase para lectura. El encabezado de cada tarjeta (y la leyenda de Facturas) queda sticky debajo del header de la app. Sin tarjetas semanales, por clases ni histórico de ítems que no son super. |
| FR-9 | **Navegación**: 6 pestañas inferiores scrolleables horizontalmente — **Mes, Super, Comida, Viajes, Extras y Sobres** — con icono + etiqueta y la pestaña activa auto-centrada; Ajustes se abre desde el ícono de engranaje del header. Los hashes son `#today2` (Mes), `#super`, `#comida`, `#viajes`, `#extras` y `#sobres`; `#calendar`, `#categories`, `#recibos` y `#ahorros` ya no existen (se eliminaron los tabs Calendario, Categorías, Recibos y Ahorros). |
| FR-10 | **Ajustes**: modificar los montos de los sobres; meses con fuga a excluir (persistidos en localStorage); cambio de tema (oscuro/claro); editar las URLs CSV de las fuentes y guardarlas por dispositivo; notas de privacidad. Los datos se actualizan automáticamente al abrir la app o recargar el navegador. |
| FR-11 | **PWA**: instalable en Chrome de Android (manifest, íconos 192/512 + maskable), service worker con precache del shell y stale-while-revalidate para los datos, de modo que la app anclada funciona sin conexión con la última copia. |
| FR-12 | Mostrar el estado de sincronización: última actualización, estado sin conexión, banners de error y de datos viejos. |
| FR-13 | **Recibos** (card compacta en Mes): 6 columnas con el monto arriba, barra de estado de 7px y abajo comercio/persona; arriba a la derecha `N/6 pagados` en color de texto normal. La barra usa amarillo para no pagado (pendiente o atrasado), verde pagado y rojo pagado sobre la referencia; el monto es el pagado real o el promedio de los últimos 3 pagos anteriores si no se pagó (si no hay historial, monto mensual esperado del sheet, columna D; ESPH ↔ SINPE); orden por monto descendente y empate por título A-Z. **Ahorros** (card compacta en Mes): 6 columnas con monto arriba, barra de 7px y abajo nombre/persona — Carro Andrés, ASEIBM Andrés, Marchamo Andrés, Marchamo Doris, Aguinaldo Mari y Aguinaldo Marvin; arriba a la derecha `{mensual}/mes · {acumulado} acumulado` (mensual × mes del ciclo) en color de texto normal; barra gris pendiente, verde pagado y amarillo atrasado; monto = pago mensual de la hoja; mismo orden. Los recibos no entran en el Consumo ni en el grid del Calendario de Mes (su detalle vive en el tab Sobres). Los cálculos viven en `docs/logic.md`; sin tarjeta “Cómo se calcula”. |
| FR-17 | **Datos de prueba**: botón de dado junto a Ajustes que alterna entre datos reales y un set falso generado en memoria para el mes actual — consumibles aleatorios (Super, Comida, Viajes, Extras) y recibos variables ESPH/CNFL/AYA, preservando IPTV/Kolbi/Telecable y todas las filas de Ahorros; los meses anteriores no se tocan. La barra de estado muestra `Datos de prueba` y la hora de generación. No escribe en los sheets, la API ni localStorage; desactivar el botón, recargar o actualizar restaura los datos reales. |
| FR-18 | **Pestañas de categoría** (navegación de mes compartida con Super y Viajes, sin badge “pasado”): **Comida** (`#comida`) — hero Consumo con Tope Comida, Personas por mask (Andrés = Salidas/Trabajo, Casa = Express) con chips de motivos, Comercios en barras, Piso necesario solo con `Trabajo` (`FOOD_ESSENTIAL_MOTIVES`), Tendencias por motivo/mes, Lugares top 5 de descripciones y detalle por quincenas. **Extras** (`#extras`) — hero Consumo con Tope Extras, Personas por persona raw (sin mask), Comercios en barras, Productos Frecuentes/Valor, Tendencias por persona/mes y detalle por quincenas; sin Piso. Ambas reutilizan el mes compartido, helpers puros de `lib/calc.js` y datos crudos sin reclasificar. Las antiguas pestañas Recibos (`#recibos`) y Ahorros (`#ahorros`) se eliminaron. |
| FR-19 | **Sobres** (`#sobres`, reemplaza a Recibos y Ahorros): sin navegación de mes, siempre mes actual; sin tendencias, héroes de consumo, gauges, Piso necesario, quincenas ni detalle de movimientos. Card **Recibos** (enfoque en amortización del próximo mes, sin barras de progreso): una sola tabla **Servicio · Tipo · Monto** con los variables primero (AYA, CNFL, ESPH; promedio de los últimos 3 pagos, fallback monto esperado del sheet si no hay pagos) y los fijos después (Kolbi, Telecable, IPTV; monto fijo de referencia del sheet, fallback promedio); la columna **Tipo** indica `Variable` o `Fijo`; pie **A amortizar el próximo mes** = suma de todos los servicios en CRC. Sin estados pagado/atrasado, quincenas ni tendencias. Card **Ahorros**: ciclo dic→nov, hint `Ciclo Dic YYYY – Nov YYYY` y `Disponible Dic {cycleYear}`; acumulado del ciclo contra meta anual con barra y % (tonos ≤50 verde / ≤75 amarillo / >75 rojo); tabla pivote detalle × mes del ciclo dic→nov con columnas Detalle, Monto y una columna por mes (Dic…Nov) con el acumulado de cada mes; valores en miles redondeados hacia arriba con `fmtK`, meses futuros proyectados en gris con el monto mensual (último pago real o meta mensual del sheet), primera columna fija con scroll horizontal. Sin motivos individuales, tendencias ni detalle por quincenas. |

## Requisitos no funcionales

- **NFR-1 Runtime**: solo Bun (sin Node.js). Cero build step en el cliente.
- **NFR-2 Dependencias**: ninguna más allá del runtime de Bun y un Chart.js
  vendoreado. Sin CDNs, sin analíticas, sin servicios externos en runtime.
- **NFR-3 Privacidad**: los datos nunca salen de la red local; sin
  despliegue en la nube.
- **NFR-4 Rendimiento**: trivial (unos cientos de filas); la API debe
  responder desde caché sin bloquearse con Google.
- **NFR-5 Testeabilidad**: toda la lógica de cálculo es pura, independiente
  de la zona horaria y cubierta por `bun test`.
- **NFR-6 Portabilidad**: `lib/` es JavaScript sin frameworks para poder
  portar la lógica a una futura app Kotlin.
- **NFR-7 Consistencia de UI**: navegación, color, estilo, fuentes y lógica siguen los patrones compartidos de `docs/ui.md`; un pedido que se desvíe se señala en Plan mode y se alinea, se aplica a todos los tabs afectados, o se documenta como excepción.

## Fuera de alcance (decisiones explícitas)

- Comparación carro-vs-viajes (la mantiene privada el usuario).
- Cualquier flujo de pago, API bancaria o importación automática.
- Escribir de vuelta a los Google Sheets (los CSVs publicados son de solo
  lectura).
- Ingreso de gastos dentro de la app (solo lectura).
- Autenticación/autorización (solo LAN, uso personal).
- Hosting en internet público.

## Glosario (EN ↔ ES)

| Inglés | Español | Notas |
|---|---|---|
| Bills | Recibos | Servicios y suscripciones |
| Groceries | Super | Supermercado (Pali) |
| Food | Comida | Salidas a comer / delivery |
| Travel | Viajes | Viajes en Uber / Didi |
| Extras | Extras | Compras discrecionales |
| Envelope | Sobre | Chanchito virtual del BCR |
| Cap / Budget | Presupuesto / Tope | Presupuesto esperado de consumo mensual (columna L del sheet) |
| Spent | Gastado | Acumulado (sheet: Suma) |
| Left / Remaining | Restante | Tope menos gastado |
| Savings | Ahorros | Fondo del carro |
| Floor | Piso | Saldo mínimo de la cuenta principal (25,000) |
| Locked | Bloqueado | Fondo anti-fraude |
| Lawyer | Abogado | Fondo legal temporal |
| Persona | Salidas / Medico / Trabajo / Mari / Andres / Casa / Express | Valores de persona usados para desgloses |
