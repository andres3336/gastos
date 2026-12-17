# Constraints

Constraints that shaped the design, and known limitations to keep in mind.

## Domain constraints

- **Viewer-only.** The Google Sheets are published read-only CSVs; the app
  cannot write back. The sheets are the single source of truth; the app is a
  window into them. Manual entry means *manual entry in the sheets*.
- **No payments, no bank APIs.** This is a reference wallet, not a payment
  tool. No card, bank or wallet integrations — ever, by design.
- **No car-vs-travel comparison.** Explicitly excluded by the user.
- **No multi-user sync.** Settings (envelope overrides, leak exclusions)
  live in the phone's localStorage only. Reinstalling the app or clearing
  site data resets them to the defaults in `lib/config.js`.
- **Privacy by construction.** No analytics, no CDNs, no cloud. The only
  runtime dependency (Chart.js) is vendored into the repo. The app is served
  on the LAN and data never leaves it.
- **Public sheet URLs.** The Google URLs are already public links. The app
  does not make them worse, but it also doesn't protect them: never expose
  the server to the internet (no port forwarding) — use it on the trusted
  home Wi-Fi only.

## Technical constraints

- **Bun only.** No Node.js. Runtime is the Bun binary; server uses
  `Bun.serve`, `Bun.file`, `AbortSignal.timeout`.
- **Zero build step.** The client is plain ES modules served as-is. There is
  no bundler; keep imports as relative/absolute ES module paths.
- **HTTP on the LAN.** Service workers and PWA install require a secure
  context. On the phone this is enabled once via the Chrome flag
  `chrome://flags/#unsafely-treat-insecure-origin-as-secure` with the origin
  `http://<PC-IP>:8080`. Without the flag, the app still works in the
  browser but cannot be installed or used offline.
- **Static IP required in practice.** The pinned app points at the PC's LAN
  IP. If DHCP hands the PC a different address, the phone shows "can't
  reach". Reserve the IP in the router (or set it manually on the PC).
- **The PC must be running for fresh data.** The phone caches the last
  successful sync (service worker), so it still opens and shows data
  offline/with the PC off — but it can only refresh when the server is up.
- **Offline = last snapshot.** Offline views use the last cached `/api/data`
  JSON; the banner shows "offline" / "stale cache".

## Data quirks (known, handled defensively)

- **raw.csv junk rows.** ~700 trailing rows like `,,,,,,Dec` — skipped.
- **Mixed quoting.** Amounts are sometimes quoted (`"6,000"`), sometimes not
  (`652`) — the parser handles both.
- **calculos block 4.** Mixed scales (full CRC amounts) — treated as
  display-only, never multiplied.
- **pali.csv "Casa" group.** Recent rows carry `Casa` in the Grupo column
  (copy-paste from the other sheet). They are kept and classified via
  keyword fallbacks; truly unknown items land in "Unclassified".
- **AYA water leak (Aug–Oct 2026).** Distorts the water average; leak months
  are detected from the description ("fuga") and excluded from cushions.
  The house also had an eviction process — do not read too much into the
  last 12 months of water data.
- **Date format assumption.** Parsing expects `MM/DD/YY hh:mm AM/PM`. If the
  sheet's locale export changes, `parseFecha` must be updated.
- **Missing data.** Trips lack km/duration (mostly in Gmail). Not used by
  the app; may feed a future car analysis.

## Risks / watch items

- Google may change the published-CSV format or require auth; the server
  falls back to the last cached copy and surfaces the error.
- Sheet layout edits (renamed headers, moved blocks) can silently break the
  `calculos` parser — the parser is header-driven, but the blocks' column
  offsets are fixed.
- Classification lists in `lib/config.js` are heuristics; new products may
  need new keywords (check "Unclassified" in the Groceries tab periodically).
- Service worker cache: bump `VERSION` in `public/sw.js` whenever the app
  shell files change, or the phone may keep serving the old shell.
