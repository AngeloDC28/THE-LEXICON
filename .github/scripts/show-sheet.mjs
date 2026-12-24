#!/usr/bin/env node
/**
 * show-sheet.mjs — see a show the way a checker should: every photo in a
 * row with its hotspots drawn on as numbered dots, and every hotspot's
 * text listed under its number.
 *
 *   npm run show:sheet -- <id> [photos per sheet, default 6]
 *
 * Writes tests/.sheets/<id>/sheet1.jpg, sheet2.jpg… (not committed) and
 * prints the show's text. Use it to confirm, photo by photo, that each dot
 * sits on what its label names and that the description matches what is
 * visible. This is how hotspots attached to the wrong photos were caught.
 */
import { readFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

sharp.cache(false);
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const [id, perArg] = process.argv.slice(2);
if (!id) { console.error('usage: npm run show:sheet -- <id> [photos per sheet]'); process.exit(1); }
const file = join(ROOT, 'content/entries', `${id}.json`);
if (!existsSync(file)) { console.error(`no show ${id}`); process.exit(1); }
const e = JSON.parse(readFileSync(file, 'utf8'));
const per = Math.max(1, parseInt(perArg || '6', 10));
const OUT = join(ROOT, 'tests/.sheets', id);
const H = 520;

console.log(`${e.title}${e.subtitle ? ` — ${e.subtitle}` : ''}\n${e.summary_plain}\n`);
for (const [k, v] of Object.entries(e.notes || {})) console.log(`[${k}]\n${v}\n`);
(e.images || []).forEach((im, i) => {
  console.log(`#${String(i + 1).padStart(2, '0')}${im.content_note ? ' [content note]' : ''}`);
  (im.hotspots || []).forEach((h, j) => console.log(`    ${j + 1} (${h.x},${h.y}) ${h.label}: ${h.description || ''}`));
});

const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const tiles = [];
for (const [i, im] of (e.images || []).entries()) {
  const src = join(ROOT, 'public', im.src.replace(/^\/?(public\/)?/, ''));
  const m = await sharp(src).metadata();
  const W = Math.round((m.width * H) / m.height);
  const dots = (im.hotspots || []).map((h, j) => {
    const x = (h.x / 100) * W, y = (h.y / 100) * H;
    return `<circle cx="${x}" cy="${y}" r="13" fill="#ff00aa" stroke="#fff" stroke-width="3"/>`
      + `<text x="${x}" y="${y + 5}" font-size="15" font-family="Arial" font-weight="bold" fill="#fff" text-anchor="middle">${j + 1}</text>`;
  }).join('');
  const svg = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">`
    + `<rect width="46" height="30" fill="#000"/><text x="8" y="22" font-size="20" font-family="Arial" font-weight="bold" fill="#CCFF00">${esc(i + 1)}</text>${dots}</svg>`);
  tiles.push({ w: W, buf: await sharp(src).resize({ width: W, height: H, fit: 'fill' }).composite([{ input: svg, top: 0, left: 0 }]).jpeg({ quality: 82 }).toBuffer() });
}
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
let sheets = 0;
for (let s = 0; s * per < tiles.length; s++) {
  const set = tiles.slice(s * per, s * per + per);
  let x = 0;
  const comp = set.map((t) => { const o = { input: t.buf, left: x, top: 0 }; x += t.w + 8; return o; });
  await sharp({ create: { width: x - 8, height: H, channels: 3, background: '#777' } }).composite(comp).jpeg({ quality: 82 }).toFile(join(OUT, `sheet${s + 1}.jpg`));
  sheets++;
}
console.log(`\nshow:sheet ${sheets} sheet${sheets === 1 ? '' : 's'} in tests/.sheets/${id}/`);
