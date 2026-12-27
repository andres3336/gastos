# Gastos — Billetera personal (PWA)

Billetera personal de referencia para Andrés (Costa Rica), **solo lectura**.
Lee tres CSVs publicados de Google Sheets, analiza los datos y los muestra
como una PWA servida desde la PC de la casa en la red local. Sin pagos, sin
escrituras, sin nube. Interfaz en español; los datos del sheet se muestran
tal cual (solo se normalizan mayúsculas de descripciones para lectura).

- Runtime: **solo Bun** (sin Node.js) — `Bun.serve` + cliente sin
  dependencias.
- Datos: `raw` (bitácora de gastos), `calculos` (presupuestos/Tope) y `pali`
  (detalle ítem por ítem del super).
- Categorías: `Recibos`, `Ahorros`, `Super`, `Comida`, `Viajes` y `Extras`.
  `Ahorros` es derivada: sale de las filas `Recibos` cuyo comercio es
  `BCR`, `Ahorros` o `Sobres` (más el alias legado `Ahorro`).
- Sin conexión: el service worker cachea el shell y la última copia de datos.

## Inicio rápido (PC)

```bash
# 1. Instalar Bun (una vez)
curl -fsSL https://bun.sh/install | bash

# 2. Correr el servidor
bun run dev          # sirve en 0.0.0.0:8080
```

El log de arranque imprime la dirección LAN, por ejemplo:

```
http://192.168.100.52:8080   <-- abrí esta URL en tu teléfono (mismo Wi-Fi)
```

El servidor re-trae los sheets cada 15 minutos como máximo y guarda la última
copia en `.cache/` (ignorada por git), así la app sigue abriendo aunque
Google no responda.

## Configuración del teléfono (Android / Chrome, una vez)

1. Conectá el teléfono al **mismo Wi-Fi** que la PC.
2. Abrí `http://<IP-de-la-PC>:8080` en Chrome (la dirección que imprime el
   servidor).
3. Habilitá un flag para que Chrome trate el origen local como seguro:
   - abrí `chrome://flags/#unsafely-treat-insecure-origin-as-secure`
   - escribí `http://<IP-de-la-PC>:8080` en la caja, habilitá y reiniciá
     Chrome.
4. Reabrí la app; menú de Chrome → **Añadir a pantalla de inicio** (o el
   prompt de instalación). La app queda standalone y sigue funcionando sin
   conexión con la última copia sincronizada.

> Mantené estable la IP de la PC (reserva DHCP en el router), o la app
> anclada deja de encontrar el servidor. Sin el flag, la app funciona en el
> navegador pero no se puede instalar ni usar sin conexión.

## GitHub Pages

La app estática se publica en:

**https://andres3336.github.io/gastos/**

En Pages no hay servidor Bun. El build de Pages embebe las URLs de los
sheets desde **GitHub Actions Secrets**, así que no hay que configurarlas en
cada dispositivo. Como el sitio es público, esas URLs quedan visibles en el
bundle de Pages para quien las inspeccione.

En local las URLs se cambian con `.env` o desde **Ajustes**. En Pages se leen
directo desde Google Sheets (CORS habilitado).

Workflow: `.github/workflows/pages.yml`; build local:

```bash
bun run build:pages   # genera dist/
```

## Configuración de fuentes (una vez)

Las URLs de los Google Sheets son privadas y **no** están en el repo.

```bash
cp .env.example .env
# Pegá las tres URLs publicadas de tus sheets en .env:
# GASTOS_SHEET_RAW, GASTOS_SHEET_CALCULOS y GASTOS_SHEET_PALI
```

También podés pegarlas desde **Ajustes** en la app; esa override queda solo en
localStorage del dispositivo.

## Scripts

| Comando | Qué hace |
|---------|----------|
| `bun run dev` / `bun run start` | Arranca el servidor en el puerto 8080 |
| `bun test` | Corre la suite de tests de calc/csv |
| `bun run scripts/make-icons.js` | Regenera los íconos PWA (PNGs, sin dependencias) |

Variables de entorno: `GASTOS_SHEET_RAW`, `GASTOS_SHEET_CALCULOS` y
`GASTOS_SHEET_PALI`; también `PORT` (default `8080`) y `HOST` (default
`0.0.0.0`).

## Estructura del proyecto

```
lib/        lógica pura + configuración (compartido servidor/cliente/tests; portable a Kotlin)
server/     servidor Bun: fetch de sheets, parse, caché, estáticos
public/     shell PWA: html, manifest, service worker, css, vistas js, íconos
scripts/    make-icons.js
tests/      suite de bun test
docs/       requisitos, lógica, ui, restricciones, arquitectura
.cache/     caché de datos traídos (ignorada por git)
```

## Documentación

| Doc | Contenido |
|-----|-----------|
| [docs/requirements.md](docs/requirements.md) | Propósito, listas FR/NFR, fuera de alcance, glosario |
| [docs/logic.md](docs/logic.md) | Cada regla de cálculo (barra de consumo, sobres, fugas, grupos Pali, eventos) |
| [docs/ui.md](docs/ui.md) | Especificación pantalla por pantalla, componentes, estados |
| [docs/constraints.md](docs/constraints.md) | Límites de dominio/técnicos, quirks de datos, cosas a vigilar |
| [docs/architecture.md](docs/architecture.md) | Módulos, flujo de datos, capas de caché, portabilidad a Kotlin |

## Privacidad

Todo se queda en tu red de la casa y en tu teléfono. Sin analíticas, sin CDNs
ni servicios en la nube. **No** hagas port forwarding hacia internet: los
links de los sheets son URLs públicas y la app no tiene auth. Estas URLs no se
guarden en el repo.

## Git

Código público en GitHub, pero `.cache/`, `node_modules/` y `.env` están
ignorados. `prompt.md` es archivo de trabajo local. La interfaz y la
documentación están en español; los commits están en inglés como convención
técnica.
