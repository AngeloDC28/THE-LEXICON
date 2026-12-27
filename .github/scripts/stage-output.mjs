#!/usr/bin/env node
/**
 * stage-output.mjs
 *
 * Copies the files the website actually serves into out/, which is what
 * Vercel deploys (vercel.json → "outputDirectory": "out").
 *
 * Until this existed the output directory was the repository root, so
 * everything in the repo was publicly downloadable: vercel.json,
 * package.json, CLAUDE.md, the internal briefs, every content/*.json source
 * file, the CI config, and a 7MB "files 3.zip". It also meant there was no
 * real 404 — the catch-all rewrite sent any made-up path to the homepage.
 *
 * The list below is an allowlist on purpose: a new file in the repo root is
 * private until it is added here. Serverless functions in api/ are built by
 * Vercel from the project root and are unaffected.
 *
 * Runs as the last step of `npm run preflight` (Vercel's build command).
 * Zero dependencies.
 */
import { cpSync, existsSync, rmSync, mkdirSync, readdirSync, statSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT  = join(ROOT, 'out');

// On Vercel the photos are not uploaded: a second, free site (Cloudflare Pages
// project "lexicon-photos", built from this repository) serves them, and
// vercel.json passes /public/THE-LEXICON-ASSETS/ through to it. Uploading
// ~770MB of photos with every deploy filled Vercel's storage allowance.
// Local builds still copy them, so tests run without the network.
const PHOTOS = 'public/THE-LEXICON-ASSETS';
const PHOTO_HOST = 'https://lexicon-photos.pages.dev/THE-LEXICON-ASSETS';
const REMOTE_PHOTOS = !!process.env.VERCEL;

/** Every photo this build expects the photo site to have, with its size. */
function listPhotos(dir, held, prefix = '') {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = join(dir, d.name);
    if (held.includes(p)) return [];
    return d.isDirectory() ? listPhotos(p, held, prefix + d.name + '/') : [{ url: prefix + d.name, size: statSync(p).size }];
  });
}

/**
 * Cloudflare builds the same commit at the same time as Vercel. Wait until it
 * has every photo, so the site never goes live pointing at pictures that are
 * not there yet; if they never arrive, fail and keep the last deploy live.
 */
async function waitForPhotos(photos) {
  const deadline = Date.now() + 12 * 60 * 1000;
  let left = photos;
  for (;;) {
    const still = [];
    let i = 0;
    await Promise.all(Array.from({ length: 40 }, async () => {
      while (i < left.length) {
        const p = left[i++];
        try {
          const r = await fetch(`${PHOTO_HOST}/${encodeURI(p.url)}`, { method: 'HEAD', headers: { 'accept-encoding': 'identity' }, signal: AbortSignal.timeout(20000) });
          const size = Number(r.headers.get('content-length') || p.size);
          if (!r.ok || size !== p.size) still.push(p);
        } catch { still.push(p); }
      }
    }));
    left = still;
    if (!left.length) return console.log(`LEXICON_PHOTO_HOST ok (${photos.length} photos on the photo site)`);
    if (Date.now() > deadline) {
      console.error(`LEXICON_PHOTO_HOST failed: ${left.length} photo(s) missing or out of date on ${PHOTO_HOST}, e.g. ${left.slice(0, 5).map((p) => p.url).join(', ')}. Check the lexicon-photos build in Cloudflare, then redeploy.`);
      process.exit(1);
    }
    console.log(`LEXICON_PHOTO_HOST waiting: ${left.length} photo(s) not there yet`);
    await new Promise((r) => setTimeout(r, 30000));
  }
}

const FILES = [
  'index.html', '404.html', '404.css', 'pages.css', 'index.css', 'database.js',
  'favicon.svg', 'site.webmanifest', 'sw.js',
  'robots.txt', 'sitemap.xml', 'sitemap-index.xml', 'feed.xml',
  'public/tailwind.css',
];
// Only the archive's own images from public/: public/data (unreferenced
// source images, ~90MB) and stray files there are not part of the site.
const DIRS = ['js', 'data', 'public/THE-LEXICON-ASSETS', 'public/fonts', 'entry', 'about', 'glossary', 'privacy', 'terms', '.well-known'];

// Required for the site to work at all — fail the build rather than ship a
// deploy that is missing one.
const REQUIRED = ['index.html', '404.html', 'index.css', 'database.js', 'data', 'js', 'public/tailwind.css', 'public/THE-LEXICON-ASSETS', 'entry', 'about', 'glossary', 'privacy', 'terms'];

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const missing = [];
let files = 0;
const count = (p) => statSync(p).isDirectory()
  ? readdirSync(p).reduce((n, c) => n + count(join(p, c)), 0)
  : 1;

for (const name of [...FILES, ...DIRS]) {
  const src = join(ROOT, name);
  if (!existsSync(src)) {
    if (REQUIRED.includes(name)) missing.push(name);
    continue;
  }
  // Photos still waiting for a credit (entry.withheld_images) are not published.
  const held = name === 'public/THE-LEXICON-ASSETS'
    ? readdirSync(join(ROOT, 'content', 'entries')).filter(f => f.endsWith('.json') && !f.startsWith('_'))
      .filter(f => JSON.parse(readFileSync(join(ROOT, 'content', 'entries', f), 'utf8')).withheld_images)
      .flatMap(f => {
        // Photos moved aside live in withheld/<id>/; a show still on the
        // placeholder also keeps them in its own folder.
        const e = JSON.parse(readFileSync(join(ROOT, 'content', 'entries', f), 'utf8'));
        const aside = join(src, 'withheld', e.id);
        return e.images[0]?.src.includes('/withheld/') ? [aside, join(src, e.id)] : [aside];
      })
    : [];
  if (name === PHOTOS && REMOTE_PHOTOS) { await waitForPhotos(listPhotos(src, held)); continue; }
  cpSync(src, join(OUT, name), { recursive: true, filter: (from) => !held.includes(from) });
  files += count(src) - held.filter(existsSync).reduce((n, dir) => n + count(dir), 0);
}

if (missing.length) {
  console.error(`LEXICON_STAGE_OUTPUT failed — missing: ${missing.join(', ')}`);
  process.exit(1);
}
console.log(`LEXICON_STAGE_OUTPUT ok (${files} files → out/)`);
