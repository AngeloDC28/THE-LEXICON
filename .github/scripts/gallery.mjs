#!/usr/bin/env node
/**
 * gallery.mjs — photos straight from the show's own gallery, and proof that
 * every photo is from the show it says.
 *
 *   npm run gallery -- fetch <id> <looks>     e.g. fetch rocha-aw23 1,3,6,9,…
 *   npm run gallery -- fetch <id> <looks> --replace
 *   npm run gallery -- match <id> [--write]
 *
 * Both read the gallery from content/research/<id>.json:
 *   "gallery": { "url": "…/slideshow/collection", "credit": "…", "ids": [ … ] }
 * where ids are the gallery's look photos in running order (look 1 first).
 * docs/adding-a-show.md shows how to read them off a Vogue Runway gallery.
 *
 * fetch: downloads each chosen look at full size, makes it a JPEG within
 *   1000×1500 (the archive's size), saves it as <id>-01.jpg, <id>-02.jpg…
 *   in public/THE-LEXICON-ASSETS/<id>/, points the show's images at them
 *   (keeping any hotspots already written), and records each photo's look
 *   and fingerprint in the research file. Downloading needs the
 *   maintainer's go-ahead for the show.
 * match: fingerprints a small preview of every look in the gallery and finds
 *   each of the show's photos among them. --write records the result when
 *   every photo is found. Previews are kept in memory, never saved.
 *
 * Then run `npm run optimize-images` and `npm run audit -- <id>`.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { dhash, hamming, SAME_PHOTO } from './lib/dhash.mjs';

sharp.cache(false);
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const [cmd, id, looksArg] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const flags = new Set(process.argv.slice(2).filter((a) => a.startsWith('--')));
const MAX_W = 1000, MAX_H = 1500; // same cap as resize-images.mjs
const today = new Date().toISOString().slice(0, 10);

function die(msg) { console.error(`gallery: ${msg}`); process.exit(1); }
if (!['fetch', 'match'].includes(cmd) || !id) {
  die('usage: npm run gallery -- fetch <id> <look numbers, e.g. 1,4,7>  |  npm run gallery -- match <id> [--write]');
}
const entryPath = join(ROOT, 'content/entries', `${id}.json`);
const researchPath = join(ROOT, 'content/research', `${id}.json`);
if (!existsSync(entryPath)) die(`no show ${id} (run npm run new-entry ${id} first)`);
if (!existsSync(researchPath)) die(`no research file content/research/${id}.json (npm run new-entry ${id} makes one)`);
const entryRaw = readFileSync(entryPath, 'utf8');
const entry = JSON.parse(entryRaw);
const research = JSON.parse(readFileSync(researchPath, 'utf8'));
const ids = research.gallery?.ids || [];
if (!ids.length) die('the research file has no gallery ids yet: see docs/adding-a-show.md, "Read the gallery"');
const indentOf = (raw) => ((raw.match(/\n( +)"/) || [, '  '])[1].length);
const save = () => {
  writeFileSync(researchPath, JSON.stringify(research, null, 2) + '\n');
  writeFileSync(entryPath, JSON.stringify(entry, null, indentOf(entryRaw)) + '\n');
};
// Vogue's image server: a size in the path; it sends the largest it has up to that
const lookUrl = (n, w) => `https://assets.vogue.com/photos/${ids[n - 1]}/master/w_${w},c_limit/look.jpg`;

async function download(url) {
  const res = await fetch(url, { headers: { Accept: 'image/jpeg,image/*;q=0.8' } });
  if (!res.ok) throw new Error(`${res.status} for ${url}`);
  const type = res.headers.get('content-type') || '';
  if (!type.startsWith('image/')) throw new Error(`not an image (${type}) for ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

if (cmd === 'fetch') {
  const looks = String(looksArg || '').split(',').map((s) => parseInt(s, 10)).filter(Number.isInteger);
  if (!looks.length) die('give the look numbers to download, e.g. 1,4,7,10');
  const bad = looks.filter((n) => n < 1 || n > ids.length);
  if (bad.length) die(`looks ${bad.join(', ')} are not in the gallery (1–${ids.length})`);
  if (new Set(looks).size !== looks.length) die('a look is listed twice');
  const dir = join(ROOT, 'public/THE-LEXICON-ASSETS', id);
  mkdirSync(dir, { recursive: true });
  const existing = readdirSync(dir).filter((f) => new RegExp(`^${id}-\\d+\\.jpg$`).test(f));
  if (existing.length && !flags.has('--replace')) die(`${existing.length} photos already in ${id}/ (add --replace to overwrite them)`);
  const photos = [];
  const images = [];
  for (const [i, n] of looks.entries()) {
    const buf = await download(lookUrl(n, 2000));
    const meta = await sharp(buf, { failOn: 'none' }).metadata();
    const jpg = await sharp(buf, { failOn: 'none' }).rotate()
      .resize({ width: MAX_W, height: MAX_H, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 86, progressive: true, mozjpeg: true }).toBuffer();
    const name = `${id}-${String(i + 1).padStart(2, '0')}.jpg`;
    writeFileSync(join(dir, name), jpg);
    const out = await sharp(jpg).metadata();
    photos.push({ look: n, h: await dhash(jpg) });
    const src = `THE-LEXICON-ASSETS/${id}/${name}`;
    const kept = (entry.images || []).find((im) => im.src === src);
    images.push({ ...(kept || {}), src, hotspots: kept?.hotspots || [] });
    console.log(`  look ${String(n).padStart(2)} → ${name}  ${meta.width}×${meta.height} source, saved ${out.width}×${out.height}`);
  }
  entry.images = images;
  research.photos = photos;
  research.photos_verified = today;
  save();
  console.log(`gallery: ${looks.length} photos saved and recorded. Next: npm run optimize-images, then npm run show:sheet -- ${id}`);
}

if (cmd === 'match') {
  const ours = [];
  for (const im of entry.images || []) {
    const file = join(ROOT, 'public', im.src.replace(/^\/?(public\/)?/, ''));
    if (!existsSync(file)) die(`missing photo ${im.src}`);
    ours.push(await dhash(readFileSync(file)));
  }
  console.log(`gallery: fingerprinting ${ids.length} looks…`);
  const theirs = new Array(ids.length);
  let next = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (next < ids.length) {
      const i = next++;
      try { theirs[i] = await dhash(await download(lookUrl(i + 1, 240))); } catch (e) { theirs[i] = null; console.warn(`  look ${i + 1}: ${e.message}`); }
    }
  }));
  const photos = [];
  let missing = 0;
  let unclear = 0;
  ours.forEach((h, i) => {
    let best = { d: 999, look: 0 }, second = 999;
    theirs.forEach((t, j) => {
      if (!t) return;
      const d = hamming(h, t);
      if (d < best.d) { second = best.d; best = { d, look: j + 1 }; } else if (d < second) second = d;
    });
    const ok = best.d <= SAME_PHOTO;
    // a clear match: the next-closest look is nowhere near (another photo of
    // the same look, e.g. a second angle, would be close: check it by eye)
    const clear = second > SAME_PHOTO;
    if (!ok) missing++; else if (!clear) unclear++;
    photos.push({ look: best.look, h });
    console.log(`  photo ${String(i + 1).padStart(2)}  ${ok ? `look ${String(best.look).padEnd(3)}` : 'NOT IN THIS GALLERY'}  distance ${best.d}, next closest ${second}${ok && !clear ? '  ← two looks are close: check by eye' : ''}`);
  });
  if (unclear) console.log(`gallery: ${unclear} photo${unclear > 1 ? 's match' : ' matches'} two looks closely; open the gallery and confirm which`);
  const looks = photos.map((p) => p.look);
  const dup = looks.find((l, i) => looks.indexOf(l) !== i);
  if (missing) die(`${missing} photo${missing > 1 ? 's are' : ' is'} not in this gallery: wrong show or season, or a different photographer's picture`);
  if (dup) die(`two photos match look ${dup}: one is a duplicate`);
  if (flags.has('--write')) {
    research.photos = photos;
    research.photos_verified = today;
    save();
    console.log('gallery: every photo found; recorded in the research file');
  } else console.log('gallery: every photo found (add --write to record it)');
}
