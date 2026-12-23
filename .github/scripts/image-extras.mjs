#!/usr/bin/env node
/**
 * image-extras.mjs — two small things that make images feel faster.
 *
 *  1. A colour for every archive image (content/image-colors.json), the
 *     average of the photo. measure-images.mjs passes it to the browser with
 *     the image's size, and the grid paints it where the photo will appear,
 *     so a tile that is still loading looks like a blurred version of itself
 *     instead of a black box.
 *  2. A 160px-wide WebP of each show's cover (foo-01.t160.webp), for places
 *     that draw a cover small: the sidebar list (a 32px thumbnail that used
 *     to download the 480px one) and the home page's line-up.
 *
 * Run with `npm run optimize-images` after adding photos; the results are
 * committed, so the Vercel build never needs sharp for this. Cached by file
 * size, so a re-run only reads new or changed photos.
 */
import { readdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const ASSETS = join(ROOT, 'public', 'THE-LEXICON-ASSETS');
const ENTRIES = join(ROOT, 'content', 'entries');
const COLORS = join(ROOT, 'content', 'image-colors.json');
const SMALL_W = 160;
sharp.cache(false);

const derived = /\.t\d+\.webp$/i;
const hex = (n) => n.toString(16).padStart(2, '0');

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
    if (cache[rel] && cache[rel].size === size) { out[rel] = cache[rel]; continue; }
    // the 480px thumbnail is the same picture and much faster to decode
    const t480 = file.replace(/\.(jpe?g|png|webp)$/i, '.t480.webp');
    const src = existsSync(t480) ? t480 : file;
    try {
      const { channels } = await sharp(src, { failOn: 'none' }).resize(24, 24, { fit: 'cover' }).stats();
      const [r, g, b] = channels.map((c) => Math.round(c.mean));
      out[rel] = { c: `#${hex(r)}${hex(g)}${hex(b)}`, size };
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
