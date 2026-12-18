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
- **Verbatim** para los datos: categorías (`Extras`, `Comida`, `Recibos`,
  `Super`, `Viajes`), personas, comercios, nombres de productos y
  descripciones se muestran tal cual se escribieron en los sheets.
- El código (identificadores, comentarios, commits) se mantiene en inglés
  como convención técnica.

## Requisitos funcionales

| ID | Requisito |
|----|-----------|
| FR-1 | Leer tres fuentes por HTTPS: `raw` (bitácora principal de gastos), `calculos` (presupuestos/hoja de cálculo) y `pali` (detalle ítem por ítem del supermercado). |
| FR-2 | Re-traer las fuentes cada 15 minutos como máximo; guardar la última copia en disco y servirla cuando la red/Google no responde (flag `stale`). |
| FR-3 | Limpiar `raw.csv`: saltar el encabezado, filas en blanco, filas basura (`,,,,,,Dec`) y filas sin fecha/categoría/monto. Parsear fechas `MM/DD/YY hh:mm AM/PM` y montos CRC enteros (con o sin comillas). |
| FR-4 | Parsear los cuatro bloques de la hoja `calculos` (sobres, diciembre-por-persona, semáforo, resumen) aplicando la escala `num*1000` a los bloques 1–3 y dejando el bloque 4 como valores de exhibición. |
| FR-5 | **Mes**: navegación de mes (‹ ›, estado de mes compartido, limitado por los datos); KPI de tres columnas en escala de miles, solo categorías consumibles — gastado del mes, restante del mes (Σ Tope consumibles − gastado, negativo en rojo) y delta vs mes pasado; la tarjeta **Consumo mensual** con una barra por categoría consumible (Super, Comida, Viajes, Extras) contra el Tope del sheet (columna L), estilo PowerBI — etiqueta, porcentaje, barra con el gastado como marcador dentro, rayita de ritmo ideal en períodos activos y el total al final en una sola línea; color por ritmo (verde >10 pts atrás del ritmo / amarillo al día / rojo >10 pts adelantado o pasado del Tope; meses cerrados usan la escala cerrada) — igual para meses pasados; la tarjeta **Calendario**: chips de categoría (Todo · Recibos · Super · Comida · Viajes · Extras, con icono SVG) y de persona (Todo + buckets de la máscara: Andrés, Mari, Casa, Otros) que filtran colores y tabla a la vez y se combinan; el grid de días es el selector (tres tonos relativos al día de mayor gasto de la selección, sin leyenda; con Todo solo consumibles); debajo una tabla con el raw del mes (con Todo todo el raw; con filtros solo lo que matchea), Z-A por fecha, sin filtro de día ni agrupación por defecto; tocar un día filtra y agrupa ese día (encabezado + total filtrado) y el botón "Quitar filtro" limpia solo el día. |
| FR-6 | **Categorías**: gráfico apilado de 6 meses más un resumen gráfico por categoría para el mes seleccionado — una fila por categoría (Recibos, Super, Comida, Viajes, Extras) con punto de color, mini-barra (este mes vs promedio 6 meses, clamp 100%), este mes con delta vs mes pasado y promedio 6 meses. Sin sub-cards de detalle (la tabla del calendario y Super cubren el detalle). |
| FR-7 | **Tabla del calendario**: icono de categoría (SVG, ancho fijo), fecha/hora, detalle `comercio — persona — descripción` (persona con `PERSONA_LABELS`) y monto exacto; orden Z-A por fecha; filtrada por los chips de categoría y persona y por el día seleccionado (todos combinados); sin agrupación por defecto. Tocar un día del grid filtra y agrupa ese día (total ya filtrado), con botón para quitar el filtro de día. |
| FR-8 | **Super**: para el mes seleccionado, las cuatro semanas fijas por días del mes (Semana 1: 1–7 · 2: 8–14 · 3: 15–21 · 4: 22–fin) contra la regla de 60,000; el desglose de ítems (Super real / Hogar / Antojos / No es super / Sin clasificar) con dona, desglose por grupo de productos, ítems marcados que no son super y las facturas ítem por ítem. |
| FR-9 | **Sobres**: un sobre por categoría — Recibos 70,000, Super 240,000, Extras 70,000, Comida 56,000, Viajes 101,000 — cada uno con barra mensual estilo PowerBI (etiqueta, porcentaje, barra con marcador, total), más las tarjetas informativas de Bloqueado/Abogado/Ahorros y los sobres del sheet para comparar. |
| FR-10 | **Ajustes**: actualizar ahora; modificar los montos de los sobres y la regla por tramo; meses con fuga a excluir (persistidos en localStorage); cambio de tema (oscuro/claro); ver las URLs de las fuentes y las notas de privacidad. |
| FR-11 | **PWA**: instalable en Chrome de Android (manifest, íconos 192/512 + maskable), service worker con precache del shell y stale-while-revalidate para los datos, de modo que la app anclada funciona sin conexión con la última copia. |
| FR-12 | Mostrar el estado de sincronización: última actualización, estado sin conexión, banners de error y de datos viejos. |
| FR-13 | **Recibos** (card en Mes): grid 3×2 de tiles para los servicios (Kolbi, Telecable, IPTV, Marvin, CNFL, AYA) — monto grande arriba, comercio abajo; pagado → monto real + ✓ verde, sin registro → estimado (promedio de los últimos 3 pagos) en gris, atrasado → gris con etiqueta roja. **Ahorros** (card aparte): grid 3×2 con el acumulado del ciclo por motivo (✓ verde si se pagó este mes, gris si no, rojo si atrasado). Los recibos no entran en el KPI ni en Consumo mensual (no son consumibles), pero sí aparecen en la tabla del calendario (que muestra todo el raw). |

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
| Slice | Tramo | Período fijo por días del mes: 1–7, 8–14, 15–21, 22–fin |
| Savings | Ahorros | Fondo del carro |
| Floor | Piso | Saldo mínimo de la cuenta principal (25,000) |
| Locked | Bloqueado | Fondo anti-fraude |
| Lawyer | Abogado | Fondo legal temporal |
| Persona | Salidas / Medico / Trabajo / Mari / Andres / Casa / Express | Valores de persona usados para desgloses |
