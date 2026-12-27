# Arquitectura

## Vista general

```
Google Sheets (CSVs publicados)
        │  HTTPS, cada ≤15 min
        ▼
┌───────────────────────────┐
│ server/index.js (Bun)     │  fetch + parse + caché
│  · /api/data              │  ──► .cache/sheets.json (disco)
│  · /api/refresh           │
│  · estáticos: public/ + lib/ │
└───────────┬───────────────┘
            │  JSON sobre HTTP (LAN)
            ▼
┌───────────────────────────┐
│ Navegador del teléfono    │
│  (Chrome)                 │
│  · sw.js (shell +         │
│    stale-while-revalidate)│
│  · js/views/* (7 pestañas │
│    + Ajustes; Calendario  │
│    dentro de Otros)       │
│  · lib/calc.js (puro)     │
└───────────────────────────┘
```

## Módulos

| Ruta | Rol |
|------|-----|
| `lib/config.js` | Datos puros: URLs de los sheets, metadatos de categorías, `FIXED_BILLS` (con `kind: fijo`/`variable`), `FIXED_SAVINGS`, esquema de sobres, piso. Corre en todos lados. |
| `lib/csv.js` | Parser CSV sin dependencias (comillas, comillas escapadas, CRLF, BOM). Servidor + tests. |
| `lib/calc.js` | Toda la lógica de cálculo: limpieza, normalización de fechas, barra de gasto, sobres, detección de fugas, colchones, pronóstico de recibos (`billMonthlyForecast`), ciclo de ahorros (`savingsCycleTotal`, `savingsCycleSeries`), totales por grupo Pali, eventos. Puro; la capa portable a Kotlin. |
| `server/index.js` | Servidor HTTP de Bun: estáticos, `/api/data`, `/api/refresh`, `/api/health`, caché en disco+memoria, listado de IPs LAN. |
| `public/` | Shell PWA: `index.html`, `manifest.webmanifest`, `sw.js`, `css/`, `js/`, `icons/`. |
| `public/js/app.js` | Entrada: pestañas, routing por hash, carga/guardado de ajustes, registro del SW, estado/banners y toggle de datos de prueba. |
| `public/js/ui.js` | Componentes compartidos: navegación de mes (estado compartido solo para Super, Comida, Viajes y Extras; Mes, Otros y Sobres usan siempre `currentMonthKey()`), `cardHead` sticky, `budgetHero`, gauges y helpers de quincena. |
| `public/js/icons.js` | Iconos SVG inline compartidos (categorías y grupos de producto, con color estable por grupo). |
| `public/js/fake-data.js` | Generador en memoria de transacciones falsas para el mes actual (consumibles y ESPH/CNFL/AYA), preservando IPTV/Kolbi/Telecable y Ahorros. |
| `public/js/views/*.js` | Un módulo por vista: `today2.js` (Mes: Presupuesto), `otros.js` (Otros: Semanal, Gastos por categoría y Calendario), `calendar.js` (exporta `mountCalendar(root, raw, month)`; no es pestaña), `superview.js`, `comida.js`, `viajes.js`, `extras.js`, `sobres.js` (cards compactas Recibos/Ahorros movidas de Mes + detalle de Recibos y Ahorros) y `settings.js`. Las vistas importan `lib/` directamente (servido en `/lib/...`). |
| `public/sw.js` | Service worker `gastos-v190`: precachea el shell, incluidos `views/otros.js` y `views/calendar.js` (importado por Otros) y `views/sobres.js` (ya sin `categories.js`, `recibos.js` ni `ahorros.js`). |
| `public/js/vendor/chart.umd.js` | Chart.js v4 vendoreado (MIT). Se carga lazy desde `charts.js`. |
| `scripts/make-icons.js` | Regenera los íconos PNG (rasterizador propio + node:zlib). |
| `tests/*.test.js` | Suite de `bun test` para csv/calc/fake-data. |

## Flujo de datos

1. El teléfono abre `/` → carga el shell → pide `/api/data`.
2. El servidor: si la caché (memoria/disco) tiene < 15 min, la sirve; si no,
   trae las tres hojas en paralelo (timeout de 15 s, un retry), parsea y
   normaliza, escribe `.cache/sheets.json` y sirve.
3. Si el fetch falla y hay caché: sirve la caché con `stale: true` + mensaje
   de error.
4. El cliente renderiza las vistas desde el JSON; todo el análisis corre en
   el cliente con `lib/calc.js`.
5. Service worker (`gastos-v190`): `/api/data` = stale-while-revalidate;
   `/api/refresh` = network-first (su respuesta exitosa también se guarda bajo
   `/api/data`); el resto = cache-first desde el shell precacheado, que incluye
   `views/otros.js`, `views/calendar.js` (importado por `views/otros.js`) y
   `views/sobres.js`, y ya no `categories.js`, `recibos.js` ni `ahorros.js`.

## Capas de caché

| Capa | Qué | Cuándo |
|------|-----|--------|
| Memoria del servidor + `.cache/sheets.json` | JSON parseado | TTL 15 min; fallback ante fallos |
| Caché del service worker | Shell de la app + último `/api/data` | Precache al instalar; se actualiza en cada fetch exitoso |
| localStorage | Ajustes (fuentes CSV, montos de sobres, exclusiones de fugas, tema) | Por dispositivo, inmediato |

## Semántica de fechas

Los timestamps del sheet se normalizan a strings de hora de pared CR sin zona
horaria (`YYYY-MM-DDTHH:mm`) en `lib/calc.js`. Nunca se construye un `Date`
desde datos del sheet, así que agrupar/formatear es idéntico en todos lados.
Solo los helpers "ahora" usan el reloj del dispositivo. Ver `docs/logic.md`
§3.

## Manejo de errores

- Servidor: errores de fetch → caché vieja + campo `error`; sin caché → 500
  JSON.
- Cliente: banner con el mensaje; las vistas siguen mostrando los datos que
  haya.
- Los gráficos son opcionales: si Chart.js falla, los números permanecen.

## Seguridad

- Traversal de rutas estáticas protegido (`safeJoin` + normalización de URL).
- Sin secretos en el repo (`.env` ignorado, no se usa ninguno).
- Solo LAN por diseño; sin auth — no expongas el puerto a internet.

## Portabilidad a Kotlin (futuro)

- `lib/calc.js` es JavaScript puro sin dependencias con una API pequeña y
  documentada — se porta función por función a Kotlin.
- El esquema de salida del servidor (`fetchedAt`, `raw[]`, `calculos{}`,
  `pali[]`) es el contrato que una app nativa consumiría (o re-traería
  directo, porque los sheets publicados son amigables con CORS).
- Mantener `lib/config.js` como el único lugar de reglas de negocio para que
  cualquier port arranque desde los mismos defaults.

## Opciones de despliegue (futuro)

- **Hoy**: servidor Bun local + flag de Chrome (documentado en el README).
- **Después**: la misma carpeta `public/` es estática — se podría servir
  detrás de HTTPS (ej. un túnel privado con token) dejando al servidor solo
  como proxy de datos; o un host estático + fetch de CSVs en el cliente,
  cambiando la caché del servidor por acceso directo a Google.
