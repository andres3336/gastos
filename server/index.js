/**
 * Gastos local server (Bun, zero dependencies).
 *
 * - Serves the PWA shell from public/ and shared logic from lib/
 * - /api/data    -> parsed Google Sheets data (cached on disk, 15 min TTL)
 * - /api/refresh -> force re-fetch of the three sheets
 * - /api/health  -> liveness probe
 *
 * Run with: bun run dev  (defaults to port 8080, binds 0.0.0.0 so a phone on
 * the same Wi-Fi can reach it).
 */

import { parseCSV } from '../lib/csv.js';
import { CACHE_TTL_MS } from '../lib/config.js';
import { cleanRaw, cleanPali, parseCalculosSheet } from '../lib/calc.js';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

// Sheet URLs are private and stay out of the repo. Configure them through
// .env (or Ajustes overrides in the browser).
const SHEET_URLS = {
  raw: process.env.GASTOS_SHEET_RAW || '',
  calculos: process.env.GASTOS_SHEET_CALCULOS || '',
  pali: process.env.GASTOS_SHEET_PALI || '',
};

const PORT = Number(process.env.PORT || 8080);
const HOSTNAME = process.env.HOST || '0.0.0.0';
const ROOT = path.join(import.meta.dir, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const LIB_DIR = path.join(ROOT, 'lib');
const CACHE_FILE = path.join(ROOT, '.cache', 'sheets.json');

const FETCH_TIMEOUT_MS = 15000;

async function fetchSheet(name, url) {
  if (!url) throw new Error(`No hay URL configurada para el sheet "${name}"`);
  let lastError;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (err) {
      lastError = err;
      if (attempt === 1) await Bun.sleep(1000);
    }
  }
  throw new Error(`Sheet "${name}" unreachable: ${lastError?.message || lastError}`);
}

async function buildData(sources = SHEET_URLS) {
  const [rawCsv, calculosCsv, paliCsv] = await Promise.all([
    fetchSheet('raw', sources.raw),
    fetchSheet('calculos', sources.calculos),
    fetchSheet('pali', sources.pali),
  ]);
  return {
    fetchedAt: new Date().toISOString(),
    sources,
    raw: cleanRaw(parseCSV(rawCsv)),
    calculos: parseCalculosSheet(parseCSV(calculosCsv)),
    pali: cleanPali(parseCSV(paliCsv)),
  };
}

/** Read and validate per-request source overrides; fall back per key. */
function sourcesFromRequest(url) {
  const params = new URL(url, 'http://localhost').searchParams;
  const sources = {};
  for (const key of ['raw', 'calculos', 'pali']) {
    const value = params.get(key);
    sources[key] = /^https?:\/\//i.test(value || '') ? value : SHEET_URLS[key];
  }
  return sources;
}

async function readCache() {
  try {
    return JSON.parse(await readFile(CACHE_FILE, 'utf8'));
  } catch {
    return null;
  }
}

async function writeCache(data) {
  await mkdir(path.dirname(CACHE_FILE), { recursive: true });
  await writeFile(CACHE_FILE, JSON.stringify(data));
}

let memory = null;

/**
 * Return sheet data, preferring the fresh cache. On fetch failure, fall back
 * to the stale cache and expose the error so the UI can show a warning.
 */
async function getData(force = false, sources = SHEET_URLS) {
  const cached = memory ?? (await readCache());
  const fresh = Boolean(cached) && !force && Date.now() - Date.parse(cached.fetchedAt) < CACHE_TTL_MS;
  if (fresh) return { data: cached, stale: false };
  try {
    const data = await buildData(sources);
    memory = data;
    await writeCache(data);
    console.log(`[gastos] sheets refreshed (${data.raw.length} raw rows, ${data.pali.length} pali rows)`);
    return { data, stale: false };
  } catch (err) {
    if (cached) return { data: cached, stale: true, error: String(err?.message || err) };
    throw err;
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

async function serveFile(filePath, noCache = false) {
  const file = Bun.file(filePath);
  if (!(await file.exists())) return null;
  const ext = path.extname(filePath).toLowerCase();
  const headers = { 'content-type': MIME[ext] || 'application/octet-stream' };
  if (noCache) headers['cache-control'] = 'no-cache';
  return new Response(file, { headers });
}

function safeJoin(root, rel) {
  const target = path.normalize(path.join(root, rel));
  if (target !== root && !target.startsWith(root + path.sep)) return null;
  return target;
}

async function handleStatic(url) {
  const pathname = decodeURIComponent(new URL(url, 'http://localhost').pathname);

  if (pathname === '/' || pathname === '/index.html') {
    return serveFile(path.join(PUBLIC_DIR, 'index.html'), true);
  }
  if (pathname === '/favicon.ico') {
    return serveFile(path.join(PUBLIC_DIR, 'icons', 'icon-192.png'));
  }
  if (pathname.startsWith('/lib/')) {
    const target = safeJoin(LIB_DIR, pathname.slice('/lib/'.length));
    return target ? serveFile(target) : null;
  }
  // Static asset (the app uses hash routing, so no SPA fallback is needed;
  // unknown paths are 404s).
  const target = safeJoin(PUBLIC_DIR, pathname.slice(1));
  if (target) {
    return serveFile(target, pathname === '/sw.js');
  }
  return null;
}

function lanAddresses() {
  const out = [];
  for (const addrs of Object.values(os.networkInterfaces())) {
    for (const a of addrs || []) {
      if (a.family === 'IPv4' && !a.internal) out.push(a.address);
    }
  }
  return out;
}

const server = Bun.serve({
  port: PORT,
  hostname: HOSTNAME,
  async fetch(req) {
    const { pathname } = new URL(req.url);
    try {
      if (pathname === '/api/data') {
        const { data, stale, error } = await getData(false);
        return Response.json({ ...data, stale, error }, { headers: { 'cache-control': 'no-store' } });
      }
      if (pathname === '/api/refresh') {
        const { data, stale, error } = await getData(true, sourcesFromRequest(req.url));
        return Response.json({ ...data, stale, error }, { headers: { 'cache-control': 'no-store' } });
      }
      if (pathname === '/api/health') {
        return Response.json({ ok: true, uptime: Bun.nanoseconds() / 1e9 });
      }
      const response = await handleStatic(req.url);
      if (response) return response;
      return new Response('Not found', { status: 404 });
    } catch (err) {
      console.error('[gastos] request failed:', err);
      return Response.json({ error: String(err?.message || err) }, { status: 500 });
    }
  },
});

console.log('[gastos] serving the Gastos PWA:');
console.log(`  http://localhost:${server.port}`);
for (const ip of lanAddresses()) {
  console.log(`  http://${ip}:${server.port}   <-- open this on your phone (same Wi-Fi)`);
}
