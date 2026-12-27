#!/usr/bin/env node
/**
 * optimize-output.mjs
 *
 * Runs after stage-output.mjs, on out/ only (the repository's own files
 * stay readable). It makes the deployed site load in fewer, smaller steps:
 *
 *  1. Versions every stylesheet and the boot script in every page (?v=<sha>),
 *     so vercel.json can let browsers keep them for a year: a new deploy
 *     changes the URL, which is the only thing that makes a copy stale.
 *  2. Minifies the JavaScript, CSS and JSON the site serves.
 *  3. Adds <link rel="modulepreload"> for every module app.js needs at start,
 *     and for database.js. Without them the browser found the modules one
 *     layer at a time (app.js, then its 20 imports, then theirs, then the
 *     show data), each layer waiting for the one before: about four extra
 *     round trips before the first show could be drawn.
 *  4. Fails the build if a page references an unversioned stylesheet or
 *     script, because those are now cached for a year.
 *
 * Uses esbuild (a declared devDependency). If esbuild can't load on the build
 * machine, JS and CSS are left unminified with a warning instead of failing
 * the deploy: the site works the same, only a little larger.
 */
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, extname, dirname, posix } from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = join(ROOT, 'out');
if (!existsSync(OUT)) { console.error('LEXICON_OPTIMIZE_OUTPUT failed: run stage-output first'); process.exit(1); }

let version;
try { version = execSync('git rev-parse --short HEAD', { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); }
catch { version = Math.floor(Date.now() / 1000).toString(36); }

const walk = (dir) => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  return statSync(p).isDirectory() ? walk(p) : [p];
});
const all = walk(OUT);
const rel = (p) => '/' + p.slice(OUT.length + 1).split('\\').join('/');

// ── 1. Module graph (read before minifying, while imports are easy to see) ──
const graph = new Set();
function visit(urlPath) {
  const clean = urlPath.split('?')[0];
  if (graph.has(urlPath)) return;
  const file = join(OUT, clean);
  if (!existsSync(file)) return;
  graph.add(urlPath);
  const src = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const specs = [
    ...src.matchAll(/\bfrom\s*['"]([^'"]+\.js(?:\?[^'"]*)?)['"]/g),
    ...src.matchAll(/(?:^|[;\s])import\s*['"]([^'"]+\.js(?:\?[^'"]*)?)['"]/g),
  ].map((m) => m[1]);
  for (const s of specs) {
    if (!s.startsWith('.')) continue;
    visit(posix.normalize(posix.join(posix.dirname(clean), s)));
  }
}
const appSrc = readFileSync(join(OUT, 'js/app.js'), 'utf8');
visit(`/js/app.js?v=${version}`);
// database.js is a dynamic import in app.js, but nothing renders without it.
const db = appSrc.match(/import\(\s*['"](\.\.\/database\.js[^'"]*)['"]\s*\)/);
if (db) graph.add(posix.normalize(posix.join('/js', db[1])));
graph.delete(`/js/app.js?v=${version}`);
const preloads = [...graph].map((u) => `<link rel="modulepreload" href="${u}">`).join('\n  ');

// ── 2. Pages: version assets, add preloads ──
const STAMP = /((?:href|src)=")(\/(?:index\.css|pages\.css|404\.css|public\/tailwind\.css|public\/fonts\/fonts\.css|js\/boot\.js|js\/page-theme\.js|js\/app\.js))(?:\?v=[^"]*)?(")/g;
let pages = 0;
for (const f of all.filter((p) => extname(p) === '.html')) {
  let html = readFileSync(f, 'utf8');
  html = html.replace(STAMP, `$1$2?v=${version}$3`);
  if (html.includes('/js/app.js?v=') && !html.includes('rel="modulepreload"')) {
    html = html.replace('</head>', `  ${preloads}\n</head>`);
  }
  writeFileSync(f, html);
  pages++;
}

// ── 2b. Home page: write the first featured show into the HTML ──
// Without this the hero photo and its text only appear once every script and
// the show data have loaded (about 1.5s later on a slow phone). The choice is
// the app's own (hero-picks.js), so when the scripts arrive they find the same
// show already there and carry on rotating from it.
let heroNote = 'no hero';
{
  const home = join(OUT, 'index.html');
  const url = (p) => new URL('file:///' + join(ROOT, p).split('\\').join('/')).href;
  try {
    const [{ archiveData }, { pickHeroEntries }, cats, cu] = await Promise.all([
      import(url('out/database.js')), import(url('js/modules/hero-picks.js')),
      import(url('js/modules/categories.js')), import(url('js/modules/core-utils.js')),
    ]);
    const picks = pickHeroEntries(archiveData);
    const e = picks[0];
    const cover = e && cats.safeCover(e);
    if (e && cover?.src) {
      const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      // resolveImgSrc reads the asset base from <meta name="asset-base"> (or
      // window.LEXICON_ASSET_BASE) in the browser: give it the page's own value.
      const base = (readFileSync(home, 'utf8').match(/<meta name="asset-base" content="([^"]*)"/) || [])[1] || '';
      globalThis.window = { LEXICON_ASSET_BASE: base };
      let full, small;
      try {
        full = cu.webpSrc(cu.resolveImgSrc(cover));
        small = cu.resolveImgSrc({ src: cu.thumbSrc(cover) });
      } finally { delete globalThis.window; }
      for (const p of [full, small]) if (![OUT, ROOT].some((d) => existsSync(join(d, p.split('?')[0])))) throw new Error('missing ' + p);
      const cat = cats.getTagCategory(e.tags?.politics || '');
      const fill = (html, id, inner) => {
        const re = new RegExp(`(<([a-z]+)[^>]*\\bid="${id}"[^>]*>)[\\s\\S]*?(</\\2>)`);
        if (!re.test(html)) throw new Error('no #' + id);
        return html.replace(re, `$1${inner}$3`);
      };
      let html = readFileSync(home, 'utf8');
      const img = /<img id="hero-bg-img" class="hero-bg-img front"([^>]*)>/;
      if (!img.test(html)) throw new Error('no #hero-bg-img');
      html = html.replace(img, `<img id="hero-bg-img" class="hero-bg-img front loaded"$1 src="${full}" srcset="${small} 480w, ${full} 1000w" sizes="(min-width: 1280px) 32vw, (min-width: 768px) 45vw, 100vw">`);
      html = fill(html, 'hero-tag-label', esc(cats.categoryPlain(cat).toUpperCase()));
      html = fill(html, 'hero-featured-title', `<em>${esc(e.title)}</em>`);
      html = html.replace(/(<a class="hero-featured-title" id="hero-featured-title" href=")[^"]*"/, `$1/entry/${e.id}"`);
      html = fill(html, 'hero-featured-brand', esc(`${(e.tags?.brand || '').toUpperCase()} · ${cu.seasonLong(e.season)} ${e.year || '—'}`.trim()));
      html = fill(html, 'hero-featured-desc', esc(cu.entrySummary(e, (t) => t, 220)));
      html = fill(html, 'hero-look', `LOOK 01 / ${String(picks.length).padStart(2, '0')}`);
      writeFileSync(home, html);
      heroNote = 'hero ' + e.id;
    }
  } catch (err) {
    // Not fatal: the scripts fill the hero as before.
    console.warn(`LEXICON_OPTIMIZE_OUTPUT warn: hero not prerendered (${err.message})`);
  }
}

// ── 3. Minify ──
let transformSync = null;
try { ({ transformSync } = await import('esbuild')); }
catch (e) { console.warn(`LEXICON_OPTIMIZE_OUTPUT warn: esbuild unavailable (${e.message.split('\n')[0]}); JS/CSS left unminified`); }
let before = 0, after = 0, minified = 0;
const shrink = (f, out) => { before += statSync(f).size; writeFileSync(f, out); after += Buffer.byteLength(out); minified++; };
// LEXICON_NO_MINIFY=1 keeps out/ readable, for profiling with real function names.
for (const f of process.env.LEXICON_NO_MINIFY ? [] : all) {
  const ext = extname(f), r = rel(f);
  try {
    if (transformSync && ext === '.js' && (r.startsWith('/js/') || r === '/database.js' || r.startsWith('/data/'))) {
      shrink(f, transformSync(readFileSync(f, 'utf8'), { loader: 'js', minify: true, target: 'es2020', legalComments: 'none' }).code);
    } else if (transformSync && ext === '.css') {
      shrink(f, transformSync(readFileSync(f, 'utf8'), { loader: 'css', minify: true, legalComments: 'none' }).code);
    } else if (ext === '.json' && (r.startsWith('/data/') || r.startsWith('/js/i18n/'))) {
      shrink(f, JSON.stringify(JSON.parse(readFileSync(f, 'utf8'))));
    }
  } catch (e) {
    // A syntax error in the site's own code: stop here, so Vercel keeps the last good deploy live.
    console.error(`LEXICON_OPTIMIZE_OUTPUT failed on ${r}: ${e.message.split('\n')[0]}`);
    process.exit(1);
  }
}

// ── 4. Guard: nothing long-cached may be referenced without a version ──
const bad = [];
for (const f of all.filter((p) => extname(p) === '.html')) {
  const html = readFileSync(f, 'utf8');
  for (const m of html.matchAll(/(?:href|src)="(\/(?:[^"?]+\.(?:css|js)))"/g)) bad.push(`${rel(f)} → ${m[1]}`);
}
if (bad.length) {
  console.error(`LEXICON_OPTIMIZE_OUTPUT failed: unversioned assets\n  ${bad.slice(0, 10).join('\n  ')}`);
  process.exit(1);
}

console.log(`LEXICON_OPTIMIZE_OUTPUT ok (${heroNote}, ${pages} pages, ${graph.size} preloads, ${minified} files minified ${Math.round(before / 1024)}KB → ${Math.round(after / 1024)}KB)`);
