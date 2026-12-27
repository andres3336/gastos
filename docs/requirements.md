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
| FR-5 | **Mes** (`#mes`, alias legado `#today2`): sin navegación de mes, siempre muestra el mes actual (reflejado en el header). Cards en orden: **Presupuesto**, **Sobres**, **Categorías** y **Transacciones**. No hay barra inferior de pestañas: el header tiene Mes, tema y Ajustes; “Gastos Dic 2026” navega a Mes. |
| FR-6 | **Presupuesto**: tabla con filas por categoría + **Restante** y columnas `Categoría · Disponible · Porcentaje · Gastado · Sobre · Consumo`. Montos en miles; disponible negativo en rojo; sparkline de consumo diario `1–31`; fila excedida con fondo rojo tenue. **Restante** es la suma real de las categorías en cada columna y se muestra en gris como total. |
| FR-7 | **Sobres**: tabla con Recibos (Kolbi, Telecable, IPTV, ESPH, CNFL, AYA) y Ahorros por grupo; columnas `Categoría · Persona · Día · Gastado · Sobre · Consumo`, orden Día A-Z. El Sobre de Recibos viene del presupuesto mensual del sheet; Ahorros usa el pago único mensual del sheet y su día es 01. La columna Consumo es consumo diario `1–31`. Filas que se pasan del sobre llevan fondo rojo tenue. |
| FR-8 | **Categorías**: tabla con una fila por detalle dentro de Comida, Extras, Super y Viajes. Comida/Extras/Viajes agrupan por persona con sus colores personales; Super agrupa por comercio. Columnas `Categoría · Detalle · Monto · Porcentaje · Consumo`, con el resumen `gastado / sobre · %` bajo el nombre de categoría y Restante en gris. |
| FR-9 | **Transacciones**: incluye **todas** las categorías raw excepto **Ahorros** (Comida, Extras, Recibos, Super y Viajes), agrupadas por quincena colapsable. Así las aportaciones de ahorro no inflan la sumatoria de la quincena. Filtros **Categorías**, **Personas** y **Monto** con botón **✕**, más búsqueda por comercio/persona/descripción/categoría. Fecha con `Dic 06` arriba y `HH:mm tt` abajo; detalle en una sola línea. |
| FR-10 | **Navegación**: header con botón Mes (calendario), botón de tema y Ajustes. Sin tabs inferiores. `#today2` queda como alias de Mes. |
| FR-11 | **Tema**: claros/oscuros/sistema (`light`, `dark`, `system`), default **claro**. El botón del header cicla entre los tres. |
| FR-12 | **Ajustes**: Datos de prueba como primera card, sincronización, montos de sobres solo para Recibos/Super/Extras/Comida/Viajes en miles (`70` = 70,000), fuentes CSV y privacidad. No hay campo de meses con fuga. |
| FR-13 | **PWA**: instalable en Chrome de Android (manifest, íconos 192/512 + maskable), service worker con precache del shell y stale-while-revalidate para los datos, de modo que la app anclada funciona sin conexión con la última copia. |
| FR-14 | Mostrar el estado de sincronización: última actualización, estado sin conexión, banners de error y de datos viejos. |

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
