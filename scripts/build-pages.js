/**
 * Build the static GitHub Pages artifact.
 *
 * Copies the PWA shell plus the shared lib (browser-safe) into dist/.
 * The deployed app stores sheet URLs in localStorage, not in the build.
 */

import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.join(import.meta.dir, '..');
const DIST = path.join(ROOT, 'dist');

await rm(DIST, { recursive: true, force: true });
await mkdir(DIST, { recursive: true });
await cp(path.join(ROOT, 'public'), DIST, { recursive: true });
await cp(path.join(ROOT, 'lib'), path.join(DIST, 'lib'), { recursive: true });

// Embed the private CSV URLs into the deployed bundle only. They stay out of
// git; GitHub Actions supplies them through repository secrets.
const configFile = path.join(DIST, 'lib', 'config.js');
let configSource = await readFile(configFile, 'utf8');
const urls = {
  raw: process.env.GASTOS_SHEET_RAW || '',
  calculos: process.env.GASTOS_SHEET_CALCULOS || '',
  pali: process.env.GASTOS_SHEET_PALI || '',
};
const urlBlock = `export const SHEET_URLS = {
  raw: ${JSON.stringify(urls.raw)},
  calculos: ${JSON.stringify(urls.calculos)},
  pali: ${JSON.stringify(urls.pali)},
};`;
configSource = configSource.replace(/export const SHEET_URLS = \{[\s\S]*?\n\};/, urlBlock);
await writeFile(configFile, configSource);
if (!urls.raw || !urls.calculos || !urls.pali) {
  console.warn('[gastos] warning: missing GASTOS_SHEET_* env values; Pages will need Ajustes');
}

// The Bun server serves lib at /lib. On project Pages the app lives under
// /<repo>/, so top-level modules must reach /<repo>/lib instead.
for (const entry of await readdir(path.join(DIST, 'js'), { withFileTypes: true })) {
  if (!entry.isFile() || !entry.name.endsWith('.js')) continue;
  const file = path.join(DIST, 'js', entry.name);
  const source = await readFile(file, 'utf8');
  const rewritten = source.replaceAll("'../../lib/", "'../lib/");
  if (rewritten !== source) await writeFile(file, rewritten);
}

await writeFile(path.join(DIST, '.nojekyll'), '');

console.log('[gastos] static Pages build -> dist/');
