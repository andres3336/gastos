# Gastos — Personal Wallet PWA

Viewer-only personal expense reference wallet for Andrés (Costa Rica).
Reads three published Google Sheets CSVs, analyzes the data and shows it as a
phone PWA served from the home PC over the local network. No payments, no
writes, no cloud. English UI shell; Spanish money terms (Recibos, Super,
Sobres, Presupuesto…); sheet data shown verbatim.

- Runtime: **Bun only** (no Node.js) — `Bun.serve` + zero-dependency client.
- Data: `raw` (expense log), `calculos` (budget/semaphore), `pali` (item-level
  supermarket detail).
- Offline: service worker caches the app shell and the last data snapshot.

## Quickstart (PC)

```bash
# 1. Install Bun (once)
curl -fsSL https://bun.sh/install | bash

# 2. Run the server
bun run dev          # serves on 0.0.0.0:8080
```

The startup log prints the LAN address, e.g.:

```
http://192.168.100.52:8080   <-- open this on your phone (same Wi-Fi)
```

The server re-fetches the sheets at most every 15 minutes and keeps the last
copy in `.cache/` (git-ignored), so the app still opens when Google is
unreachable.

## Phone setup (Android / Chrome, once)

1. Connect the phone to the **same Wi-Fi** as the PC.
2. Open `http://<PC-IP>:8080` in Chrome (see the address the server prints).
3. Enable one flag so Chrome treats the local origin as secure:
   - open `chrome://flags/#unsafely-treat-insecure-origin-as-secure`
   - enter `http://<PC-IP>:8080` in the box, enable, relaunch Chrome.
4. Re-open the app; Chrome menu → **Add to Home screen** (or the install
   prompt). The app now runs standalone and keeps working offline with the
   last synced data.

> Keep the PC's IP stable (DHCP reservation on the router), otherwise the
> pinned app stops finding the server. Without the flag, the app still works
> in the browser but can't be installed or used offline.

## Scripts

| Command | What it does |
|---------|--------------|
| `bun run dev` / `bun run start` | Start the server on port 8080 |
| `bun test` | Run the calc/csv test suite |
| `bun run scripts/make-icons.js` | Regenerate the PWA icons (PNGs, no deps) |

Environment variables: `PORT` (default `8080`), `HOST` (default `0.0.0.0`).

## Project layout

```
lib/        pure logic + config (shared server/client/tests; Kotlin-portable)
server/     Bun server: sheets fetch, parse, cache, static serving
public/     PWA shell: html, manifest, service worker, css, js views, icons
scripts/    make-icons.js
tests/      bun test suite
docs/       requirements, logic, ui, constraints, architecture
.cache/     fetched data cache (git-ignored)
```

## Documentation

| Doc | Contents |
|-----|----------|
| [docs/requirements.md](docs/requirements.md) | Purpose, FR/NFR lists, out of scope, EN↔ES glossary |
| [docs/logic.md](docs/logic.md) | Every calculation rule (semaphore scale, envelopes, leak months, Pali classification, events) |
| [docs/ui.md](docs/ui.md) | Screen-by-screen UI spec, components, states |
| [docs/constraints.md](docs/constraints.md) | Domain/technical limits, data quirks, watch items |
| [docs/architecture.md](docs/architecture.md) | Modules, data flow, caching layers, Kotlin portability |

## Privacy

Everything stays on your home network and on your phone. No analytics, no
CDNs (Chart.js is vendored), no cloud services. Do **not** forward the port to
the internet: the sheet links are public URLs and the app has no auth.

## Git

Local-only repository, no remote. `.cache/`, `node_modules/` and `.env` are
ignored. UI and docs are English; commit messages are English.
