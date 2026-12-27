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
