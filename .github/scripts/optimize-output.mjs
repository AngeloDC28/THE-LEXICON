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

console.log(`LEXICON_OPTIMIZE_OUTPUT ok (${pages} pages, ${graph.size} preloads, ${minified} files minified ${Math.round(before / 1024)}KB → ${Math.round(after / 1024)}KB)`);
