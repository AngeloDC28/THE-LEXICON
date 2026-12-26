#!/usr/bin/env node
/**
 * Walk every entry JSON, pull out all editorial English strings (titles,
 * subtitles, summary_plain, hotspot labels + descriptions, notes.{provenance,critique,strategy}),
 * and make sure each one exists as a key in content/translations/en.json with
 * key === value (the passthrough pattern getTranslation() already uses).
 *
 * Idempotent: only inserts MISSING keys, never overwrites existing translations.
 * Run after editing entries, before npm run translate-content.
 *
 * The render code calls getTranslation(rawEnglishString, lang) for every
 * editorial field — so the English string itself doubles as the translation
 * key. This script keeps en.json honest with the entries on disk.
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT    = fileURLToPath(new URL('../../', import.meta.url));
const ENTRIES = join(ROOT, 'content', 'entries');
const EN      = join(ROOT, 'content', 'translations', 'en.json');

const en = JSON.parse(readFileSync(EN, 'utf8'));

const collected = new Set();
function add(v) {
  if (typeof v === 'string' && v.trim()) collected.add(v.trim());
}

const files = readdirSync(ENTRIES).filter(f => f.endsWith('.json') && !f.startsWith('_'));
for (const f of files) {
  const e = JSON.parse(readFileSync(join(ENTRIES, f), 'utf8'));
  add(e.title);
  add(e.subtitle);
  add(e.summary_plain);
  for (const v of e.vibes || []) add(v);
  if (e.notes) {
    add(e.notes.provenance);
    add(e.notes.critique);
    add(e.notes.strategy);
    add(e.notes.theory);
  }
  for (const img of e.images || []) {
    for (const hs of img.hotspots || []) {
      add(hs.label);
      add(hs.description);
    }
  }
  // Tag values are pipe-separated; tokenize each tag value so individual
  // taxonomy strings (e.g. "Vetements", "Post-postmodernism") land in
  // en.json as discrete translation keys. The UI renders tag tokens via
  // getTranslation(), so each token needs to be its own key for the
  // translation pipeline to reach it.
  for (const v of Object.values(e.tags || {})) {
    if (typeof v !== 'string') continue;
    for (const token of v.split('|')) add(token.trim());
  }
}

let added = 0;
for (const v of collected) {
  if (!(v in en)) { en[v] = v; added++; }
}

// ── Prune editorial keys nothing uses any more ─────────────────────────
// Rewriting a note leaves its old text behind as a key (and its old
// translations in every language). A key is removed only when all hold:
//   - it is an editorial identity key (key === English value; UI keys like
//     "nav_about" never are),
//   - no entry uses it, counting vibes and content notes too,
//   - its text appears nowhere in the app code, index.html or build scripts
//     (some UI strings use the same key-is-the-text pattern).
const inUse = new Set(collected);
for (const f of files) {
  const e = JSON.parse(readFileSync(join(ENTRIES, f), 'utf8'));
  for (const v of e.vibes || []) inUse.add(String(v).trim());
  for (const img of e.images || []) if (img.content_note) inUse.add(img.content_note.trim());
}
const codeFiles = [
  join(ROOT, 'index.html'),
  ...readdirSync(join(ROOT, 'js')).filter(f => f.endsWith('.js')).map(f => join(ROOT, 'js', f)),
  ...readdirSync(join(ROOT, 'js', 'modules')).filter(f => f.endsWith('.js') && f !== 'translations.js').map(f => join(ROOT, 'js', 'modules', f)),
  ...readdirSync(join(ROOT, '.github', 'scripts')).filter(f => f.endsWith('.mjs')).map(f => join(ROOT, '.github', 'scripts', f)),
];
const code = codeFiles.map(p => readFileSync(p, 'utf8')).join('\n');
const stale = Object.keys(en).filter(k => en[k] === k && !inUse.has(k) && !code.includes(k));
for (const k of stale) delete en[k];

// The same keys in the other languages are translations of text that no
// longer exists.
const TR_DIR = join(ROOT, 'content', 'translations');
let prunedElsewhere = 0;
if (stale.length) {
  for (const f of readdirSync(TR_DIR).filter(f => f.endsWith('.json') && !f.startsWith('_') && f !== 'en.json')) {
    const p = join(TR_DIR, f);
    const map = JSON.parse(readFileSync(p, 'utf8'));
    let n = 0;
    for (const k of stale) if (k in map) { delete map[k]; n++; }
    if (n) { writeFileSync(p, JSON.stringify(map, null, 2) + '\n', 'utf8'); prunedElsewhere += n; }
  }
}

if (added === 0 && stale.length === 0) {
  console.log(`LEXICON_SYNC_CONTENT_KEYS ok (no changes; en.json covers ${collected.size} editorial strings)`);
  process.exit(0);
}

writeFileSync(EN, JSON.stringify(en, null, 2) + '\n', 'utf8');
console.log(`LEXICON_SYNC_CONTENT_KEYS ok (added ${added}, pruned ${stale.length} unused (+${prunedElsewhere} in other languages); en.json now ${Object.keys(en).length} keys)`);
