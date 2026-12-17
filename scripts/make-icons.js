/**
 * Generates the PWA icons as plain PNGs with zero external dependencies:
 * a tiny rasterizer (signed-distance functions + 1px anti-aliasing) and a
 * minimal PNG encoder built on node:zlib.
 *
 * Design: dark navy background, off-white rounded wallet, green accent dot.
 * The glyph stays inside the 80% safe zone, so the same art works as a
 * maskable icon.
 *
 * Run once with: bun run scripts/make-icons.js
 * Output: public/icons/icon-192.png, icon-512.png, maskable-512.png
 */

import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'public', 'icons');

// Palette
const BG = [15, 17, 21]; // #0f1115
const WALLET = [232, 234, 240]; // #e8eaf0
const DOT = [46, 204, 113]; // #2ecc71

// --- geometry (signed distance functions) ---
function sdRoundRect(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - (hw - r);
  const qy = Math.abs(py - cy) - (hh - r);
  const ax = Math.max(qx, 0);
  const ay = Math.max(qy, 0);
  return Math.hypot(ax, ay) + Math.min(Math.max(qx, qy), 0) - r;
}

function sdCircle(px, py, cx, cy, r) {
  return Math.hypot(px - cx, py - cy) - r;
}

function coverage(d) {
  return Math.max(0, Math.min(1, 0.5 - d));
}

function blend(px, i, color, a) {
  px[i] = Math.round(px[i] + (color[0] - px[i]) * a);
  px[i + 1] = Math.round(px[i + 1] + (color[1] - px[i + 1]) * a);
  px[i + 2] = Math.round(px[i + 2] + (color[2] - px[i + 2]) * a);
}

function renderIcon(size) {
  const px = new Uint8Array(size * size * 4);
  const cx = size / 2;
  const wallet = { cy: size * 0.5, hw: size * 0.3, hh: size * 0.17, r: size * 0.075 };
  const slot = { cy: size * 0.435, hw: size * 0.21, hh: size * 0.01, r: size * 0.01 };
  const dot = { cy: size * 0.585, r: size * 0.05 };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const pxx = x + 0.5;
      const pyy = y + 0.5;
      px[i] = BG[0];
      px[i + 1] = BG[1];
      px[i + 2] = BG[2];
      px[i + 3] = 255;

      const cw = coverage(sdRoundRect(pxx, pyy, cx, wallet.cy, wallet.hw, wallet.hh, wallet.r));
      if (cw > 0) blend(px, i, WALLET, cw);

      const cs = coverage(sdRoundRect(pxx, pyy, cx, slot.cy, slot.hw, slot.hh, slot.r));
      if (cs > 0) blend(px, i, BG, cs);

      const cd = coverage(sdCircle(pxx, pyy, cx, dot.cy, dot.r));
      if (cd > 0) blend(px, i, DOT, cd);
    }
  }
  return px;
}

// --- minimal PNG encoder ---
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(8 + data.length + 4);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function encodePNG(size, pixels) {
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y++) {
    raw[y * stride] = 0; // filter: none
    Buffer.from(pixels.buffer, pixels.byteOffset + y * size * 4, size * 4).copy(raw, y * stride + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

mkdirSync(OUT_DIR, { recursive: true });
const icon512 = encodePNG(512, renderIcon(512));
writeFileSync(path.join(OUT_DIR, 'icon-512.png'), icon512);
writeFileSync(path.join(OUT_DIR, 'maskable-512.png'), icon512);
writeFileSync(path.join(OUT_DIR, 'icon-192.png'), encodePNG(192, renderIcon(192)));
console.log('[make-icons] wrote icon-192.png, icon-512.png, maskable-512.png');
