/**
 * Every show photo (.jpg/.png) has derived copies the site actually serves:
 * foo.webp (main photo), foo.t480.webp (phones, grid) and, for covers,
 * foo.t160.webp. If a photo is replaced but a copy is not, the site shows
 * the old picture under the new hotspots. This compares each copy with its
 * source by a small perceptual fingerprint and lists any that differ.
 *   node .github/scripts/check-derivatives.mjs          report
 *   node .github/scripts/check-derivatives.mjs --fix    rebuild stale copies
 */
import { readdirSync, existsSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ASSETS = join(ROOT, 'public', 'THE-LEXICON-ASSETS');
const FIX = process.argv.includes('--fix');
const SIZE = 16;
// Windows keeps a file sharp has opened locked, so read bytes ourselves
// and never let sharp hold the copy it is about to replace.
sharp.cache(false);

async function print(file) {
  const { data } = await sharp(readFileSync(file), { failOn: 'none' }).rotate().resize(SIZE, SIZE * 1.5 | 0, { fit: 'fill' }).greyscale().raw().toBuffer({ resolveWithObject: true });
  return data;
}
const diff = (a, b) => { let d = 0; for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]); return d / a.length; };

const derivs = [
  ['.webp', (src) => sharp(src, { failOn: 'none' }).rotate().webp({ quality: 78, effort: 4 })],
  ['.t480.webp', (src) => sharp(src, { failOn: 'none' }).rotate().resize({ width: 480, withoutEnlargement: true }).webp({ quality: 72, effort: 4 })],
  ['.t160.webp', (src) => sharp(src, { failOn: 'none' }).rotate().resize({ width: 160, withoutEnlargement: true }).webp({ quality: 70, effort: 4 })],
];
const stale = [];
let checked = 0;
for (const dir of readdirSync(ASSETS)) {
  const d = join(ASSETS, dir);
  if (!statSync(d).isDirectory()) continue;
  for (const name of readdirSync(d)) {
    if (!/\.(jpe?g|png)$/i.test(name)) continue;
    const src = join(d, name);
    const fp = await print(src);
    for (const [ext, make] of derivs) {
      const out = src.replace(/\.(jpe?g|png)$/i, ext);
      if (!existsSync(out)) continue;
      checked++;
      const score = diff(fp, await print(out));
      if (score > 10) {
        stale.push(`${dir}/${name.replace(/\.\w+$/, ext)} (difference ${score.toFixed(1)})`);
        if (FIX) writeFileSync(out, await make(readFileSync(src)).toBuffer());
      }
    }
  }
}
console.log(stale.join('\n'));
console.log(`LEXICON_DERIVATIVES ${stale.length ? (FIX ? 'fixed' : 'STALE') : 'ok'}: ${checked} copies checked, ${stale.length} ${FIX ? 'rebuilt' : 'stale'}`);
if (stale.length && !FIX) process.exitCode = 1;
