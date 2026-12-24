#!/usr/bin/env node
/**
 * Scaffold a new entry in one command. Usage:
 *   npm run new-entry <slug>
 *   npm run new-entry galliano-dior-aw00
 *
 * Does five things, refuses to clobber existing files:
 *   1. Copies content/entries/_template.json → content/entries/<slug>.json
 *      with the {{ID}} placeholders replaced by <slug>.
 *   2. Creates public/THE-LEXICON-ASSETS/<slug>/ if it doesn't exist.
 *   3. Appends <slug> to content/order.json if absent.
 *   4. Copies content/research/_template.json → content/research/<slug>.json
 *      (the photo matches and fact-by-fact sources: see docs/adding-a-show.md).
 *   5. Prints the exact next steps so the user knows what to do.
 * The entry's published date is set to today: audit-shows.mjs holds every
 * show that is not in content/audit-legacy.json to the full standard.
 *
 * Slug validation matches the entry.schema.json pattern: ^[a-z0-9-]+$
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT     = fileURLToPath(new URL('../../', import.meta.url));
const TEMPLATE = join(ROOT, 'content', 'entries', '_template.json');
const ORDER    = join(ROOT, 'content', 'order.json');
const RESEARCH_TEMPLATE = join(ROOT, 'content', 'research', '_template.json');
const today = new Date().toISOString().slice(0, 10);

const slug = process.argv[2];
if (!slug) {
  console.error('Usage: npm run new-entry <slug>');
  console.error('Example: npm run new-entry galliano-dior-aw00');
  process.exit(1);
}
if (!/^[a-z0-9-]+$/.test(slug)) {
  console.error(`Invalid slug "${slug}". Use lowercase letters, digits, and hyphens only.`);
  process.exit(1);
}

const entryPath = join(ROOT, 'content', 'entries', slug + '.json');
const assetDir  = join(ROOT, 'public', 'THE-LEXICON-ASSETS', slug);

let created = 0;

// 1. Entry JSON
if (existsSync(entryPath)) {
  console.log(`✓ entry already exists: content/entries/${slug}.json`);
} else {
  const tpl = readFileSync(TEMPLATE, 'utf8');
  const populated = tpl
    .replace(/REPLACE-WITH-KEBAB-CASE-ID/g, slug)
    .replace(/REPLACE-WITH-ID/g, slug)
    .replace(/"published": "\d{4}-\d{2}-\d{2}"/, `"published": "${today}"`);
  writeFileSync(entryPath, populated, 'utf8');
  console.log(`✓ created  content/entries/${slug}.json`);
  created++;
}

// 2. Asset folder
if (existsSync(assetDir)) {
  console.log(`✓ asset folder already exists: public/THE-LEXICON-ASSETS/${slug}/`);
} else {
  mkdirSync(assetDir, { recursive: true });
  console.log(`✓ created  public/THE-LEXICON-ASSETS/${slug}/`);
  created++;
}

// 2b. Research file
const researchPath = join(ROOT, 'content', 'research', slug + '.json');
if (existsSync(researchPath)) {
  console.log(`✓ research file already exists: content/research/${slug}.json`);
} else {
  writeFileSync(researchPath, readFileSync(RESEARCH_TEMPLATE, 'utf8').replace(/REPLACE-WITH-ID/g, slug).replace('"checked": "YYYY-MM-DD"', `"checked": "${today}"`), 'utf8');
  console.log(`✓ created  content/research/${slug}.json`);
  created++;
}

// 3. Order registration
const order = JSON.parse(readFileSync(ORDER, 'utf8'));
if (order.includes(slug)) {
  console.log(`✓ already registered in content/order.json`);
} else {
  order.push(slug);
  writeFileSync(ORDER, JSON.stringify(order, null, 2) + '\n', 'utf8');
  console.log(`✓ appended to content/order.json (position ${order.length})`);
  created++;
}

// 4. Next steps
console.log('');
if (created === 0) {
  console.log('Nothing to do — this entry is already scaffolded.');
} else {
  console.log('Next steps (docs/adding-a-show.md has the detail):');
  console.log(`  1. Read the gallery into content/research/${slug}.json (url, credit, look ids)`);
  console.log(`  2. npm run gallery -- fetch ${slug} <look numbers>   # 13–20 looks, with the go-ahead to download`);
  console.log(`  3. npm run optimize-images`);
  console.log(`  4. Research, then write content/entries/${slug}.json and the claims in the research file`);
  console.log(`  5. npm run show:sheet -- ${slug}   # check every hotspot on its photo`);
  console.log(`  6. npm run audit -- ${slug}, then npm run preflight, test:flows, test:mobile, verify-deploy`);
}
