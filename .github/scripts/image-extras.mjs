#!/usr/bin/env node
/**
 * image-extras.mjs — two small things that make images feel faster.
 *
 *  1. A colour for every archive image (content/image-colors.json), the
 *     average of the photo. measure-images.mjs passes it to the browser with
 *     the image's size, and the grid paints it where the photo will appear,
 *     so a tile that is still loading looks like a blurred version of itself
 *     instead of a black box.
 *     It also stores, for audit-shows.mjs: each photo's fingerprint (h), to
 *     catch the same photo used twice or in two shows; a sharpness score
 *     (s), to catch blurry or enlarged photos; and b: 1 when the photo has
 *     black bars along an edge (a screenshot or a letterboxed video frame).
 *  2. A 160px-wide WebP of each show's cover (foo-01.t160.webp), for places
 *     that draw a cover small: the sidebar list (a 32px thumbnail that used
 *     to download the 480px one).
 *
 * Run with `npm run optimize-images` after adding photos; the results are
 * committed, so the Vercel build never needs sharp for this. Cached by file
 * size, so a re-run only reads new or changed photos.
 */
import { readdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { dhash } from './lib/dhash.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const ASSETS = join(ROOT, 'public', 'THE-LEXICON-ASSETS');
const ENTRIES = join(ROOT, 'content', 'entries');
const COLORS = join(ROOT, 'content', 'image-colors.json');
const SMALL_W = 160;
sharp.cache(false);

const derived = /\.t\d+\.webp$/i;
const hex = (n) => n.toString(16).padStart(2, '0');

// Sharpness: spread of a Laplacian (edge) filter over the photo scaled to
// 600px tall, so every photo is judged at the same size. Black bars: an
// edge band at least 2% deep of solid, noise-free black (a dark backdrop
// has texture and grain; a screenshot or letterboxed video frame doesn't).
async function quality(file) {
  const H = 600;
  const grey = sharp(file, { failOn: 'none' }).rotate().greyscale().resize({ height: H });
  const lap = await grey.clone().convolve({ width: 3, height: 3, kernel: [0, 1, 0, 1, -4, 1, 0, 1, 0], offset: 128 }).stats();
  const { data, info } = await grey.clone().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, rows = info.height;
  const dark = (vals) => { let min = 255, max = 0; for (const v of vals) { if (v < min) min = v; if (v > max) max = v; } return max <= 10 && max - min <= 4; };
  const row = (y) => data.subarray(y * W, (y + 1) * W);
  const col = (x) => { const c = new Uint8Array(rows); for (let y = 0; y < rows; y++) c[y] = data[y * W + x]; return c; };
  const band = (n, get) => { const need = Math.max(3, Math.round(n * 0.02)); for (let i = 0; i < need; i++) if (!dark(get(i))) return false; return true; };
  const bars = band(rows, row) || band(rows, (i) => row(rows - 1 - i)) || band(W, col) || band(W, (i) => col(W - 1 - i));
  return { s: Math.round(lap.channels[0].stdev * 10) / 10, b: bars ? 1 : 0 };
}

// ── 1. Colours ──
const cache = existsSync(COLORS) ? JSON.parse(readFileSync(COLORS, 'utf8')) : {};
const out = {};
let computed = 0;
for (const dir of readdirSync(ASSETS)) {
  const d = join(ASSETS, dir);
  if (!statSync(d).isDirectory()) continue;
  for (const name of readdirSync(d)) {
    if (!/\.(jpe?g|png|webp)$/i.test(name) || derived.test(name)) continue;
    const rel = `THE-LEXICON-ASSETS/${dir}/${name}`;
    const file = join(d, name);
    const size = statSync(file).size;
    if (cache[rel] && cache[rel].size === size && cache[rel].h?.length === 64 && cache[rel].s !== undefined && cache[rel].q === 2) { out[rel] = cache[rel]; continue; }
    // the 480px thumbnail is the same picture and much faster to decode
    const t480 = file.replace(/\.(jpe?g|png|webp)$/i, '.t480.webp');
    const src = existsSync(t480) ? t480 : file;
    try {
      const { channels } = await sharp(src, { failOn: 'none' }).resize(24, 24, { fit: 'cover' }).stats();
      const [r, g, b] = channels.map((c) => Math.round(c.mean));
      // fingerprint from the full photo, as gallery.mjs does
      const q = await quality(file);
      out[rel] = { c: `#${hex(r)}${hex(g)}${hex(b)}`, h: await dhash(file), s: q.s, ...(q.b ? { b: 1 } : {}), q: 2, size };
      computed++;
    } catch (e) {
      console.warn(`  WARN: no colour for ${rel}: ${e.message}`);
    }
  }
}
writeFileSync(COLORS, JSON.stringify(out, null, 0).replace(/},"/g, '},\n"') + '\n');

// ── 2. Small covers ──
let small = 0;
for (const f of readdirSync(ENTRIES).filter((n) => n.endsWith('.json'))) {
  const e = JSON.parse(readFileSync(join(ENTRIES, f), 'utf8'));
  const cover = (e.images || []).find((i) => !i.content_note) || (e.images || [])[0];
  if (!cover?.src || /REPLACE/.test(e.id || '')) continue; // skip the new-entry template
  const file = join(ROOT, 'public', cover.src.replace(/^\/?(public\/)?/, ''));
  if (!existsSync(file)) { console.warn(`  WARN: cover missing for ${e.id}: ${cover.src}`); continue; }
  const t = file.replace(/\.(jpe?g|png|webp)$/i, `.t${SMALL_W}.webp`);
  if (existsSync(t) && statSync(t).mtimeMs >= statSync(file).mtimeMs) continue;
  writeFileSync(t, await sharp(readFileSync(file), { failOn: 'none' }).rotate().resize({ width: SMALL_W, withoutEnlargement: true }).webp({ quality: 70, effort: 5 }).toBuffer());
  small++;
}

console.log(`LEXICON_IMAGE_EXTRAS ok (${computed} colours computed, ${Object.keys(out).length} total; ${small} small covers written)`);
