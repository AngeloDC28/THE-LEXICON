#!/usr/bin/env node
/**
 * cover-colors.mjs
 *
 * Writes content/cover-colors.json: { "<entry id>": "#rrggbb" }, the average
 * colour of each show's cover thumbnail. build-data.mjs copies it into
 * database.js as `cover_color`, and the grid paints each card in that colour
 * while its photo loads, so a phone on a slow connection sees a wall of the
 * shows' own tones instead of empty grey boxes (mobile spec 4.3 and §6).
 *
 * Uses sharp, like resize-images.mjs; it is NOT part of preflight (Vercel's
 * build), because the colours only change when a cover image changes. It
 * runs as part of `npm run optimize-images`, or on its own:
 *
 *   node .github/scripts/cover-colors.mjs
 *
 * Idempotent: rewrites the file from scratch, sorted by id, so an unchanged
 * set of covers gives an unchanged file.
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT    = fileURLToPath(new URL('../../', import.meta.url));
const ENTRIES = join(ROOT, 'content', 'entries');
const OUT     = join(ROOT, 'content', 'cover-colors.json');

const hex = (n) => Math.round(n).toString(16).padStart(2, '0');
const colors = {};
const ids = readdirSync(ENTRIES).filter(f => f.endsWith('.json') && !f.startsWith('_')).map(f => f.slice(0, -5)).sort();

for (const id of ids) {
  const entry = JSON.parse(readFileSync(join(ENTRIES, `${id}.json`), 'utf8'));
  const src = entry.images?.[0]?.src;
  if (!src) continue;
  const full  = join(ROOT, 'public', src);
  const thumb = full.replace(/\.(jpe?g|png|webp)$/i, '.t480.webp');
  const file  = existsSync(thumb) ? thumb : full;
  if (!existsSync(file)) { console.warn(`  skip ${id}: ${src} not found`); continue; }
  const { channels } = await sharp(file).stats();
  colors[id] = `#${hex(channels[0].mean)}${hex(channels[1].mean)}${hex(channels[2].mean)}`;
}

writeFileSync(OUT, JSON.stringify(colors, null, 2) + '\n', 'utf8');
console.log(`LEXICON_COVER_COLORS ok (${Object.keys(colors).length} covers → content/cover-colors.json)`);
