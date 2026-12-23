#!/usr/bin/env node
/**
 * Fill missing translation keys in content/translations/<lang>.json.
 * For every key in en.json that a target language lacks (or has empty), ask a
 * model to translate it and write the result.
 *
 * Providers:
 *
 *   anthropic (default) → Claude, through the official SDK (@anthropic-ai/sdk).
 *                         Credentials: an `ant auth login` sign-in, or
 *                         ANTHROPIC_API_KEY. Model: TRANSLATE_MODEL, default
 *                         claude-haiku-5-5 (cheapest). For the best prose use
 *                         TRANSLATE_MODEL=claude-opus-5-5.
 *   gemini              → Google Gemini via GEMINI_API_KEY (free tier).
 *
 * Replies are structured JSON (one string per input), so multi-paragraph
 * notes come back whole. The old numbered-line format kept only the first
 * paragraph of each note.
 *
 * Every translation is checked before it is saved: same number of paragraphs,
 * same {placeholders} and same HTML tags as the English. Anything that fails
 * is left missing (the site falls back to English) and reported.
 *
 * Idempotent and resumable: existing translations are never overwritten, and
 * the file is written after every batch.
 *
 * Usage:
 *   node .github/scripts/translate-content.mjs --dry-run          # counts only, no API calls
 *   node .github/scripts/translate-content.mjs fr                 # one language
 *   node .github/scripts/translate-content.mjs                    # all non-English languages
 *   TRANSLATE_PROVIDER=gemini GEMINI_API_KEY=... node .github/scripts/translate-content.mjs fr
 *
 * en-gb is never a target by default (en.json is already British English, and
 * missing keys fall back to it). en-us runs only when named.
 *
 * Run npm run sync-content-keys FIRST so en.json reflects current entries.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema';

const ROOT  = fileURLToPath(new URL('../../', import.meta.url));
const DIR   = join(ROOT, 'content', 'translations');
const ORDER = JSON.parse(readFileSync(join(DIR, '_order.json'), 'utf8'));
const en    = JSON.parse(readFileSync(join(DIR, 'en.json'), 'utf8'));

const args    = process.argv.slice(2);
const dryRun  = args.includes('--dry-run');
const named   = args.filter(a => !a.startsWith('--'));
const targets = named.length ? named : ORDER.filter(l => !['en', 'en-gb', 'en-us'].includes(l));

const provider = process.env.TRANSLATE_PROVIDER || (process.env.GEMINI_API_KEY ? 'gemini' : 'anthropic');
const MODEL = process.env.TRANSLATE_MODEL || (provider === 'gemini' ? 'gemini-2.5-flash-lite' : 'claude-haiku-5-5');

const LANG_NAMES = {
  'en-gb': 'British English', 'en-us': 'American English',
  fr: 'French', es: 'Spanish', it: 'Italian', de: 'German',
  pt: 'Portuguese', ru: 'Russian', zh: 'Simplified Chinese',
  ja: 'Japanese', ko: 'Korean'
};

// Batch by size: a few long notes or many short labels per request.
const MAX_BATCH_CHARS = 9000;
const MAX_BATCH_KEYS  = 40;
const GEMINI_DELAY_MS = 4500; // free tier: 15 requests a minute

const SYSTEM = `You translate text for THE LEXICON, an online archive of fashion runway shows with sourced critical notes.

Rules:
- Translate every input string into the target language. Return exactly one translation per input, in the same order.
- Write natural, fluent prose for an educated reader of fashion criticism, not a word-for-word rendering. Keep the meaning, tone and every fact exactly.
- Keep paragraph breaks: an input with blank lines between paragraphs must come back with the same number of paragraphs.
- Do not translate: designer, brand and label names; people's names; publication, museum and venue names; show and collection titles already given in another language (e.g. "No. 13", "Afterwords"); museum object numbers; garment names that the fashion press in the target language keeps in English or French.
- Titles of articles and quoted words in quotation marks: translate the quotation, keep the person it is attributed to.
- Keep placeholders such as {q}, {words} and {mins}, and HTML tags such as <strong>, exactly as written.
- Season codes like "SS 1995" and "AW 2014" stay as they are.
- Short labels (tags, hotspot titles, interface text) stay short.
- Output only the JSON. No notes or explanations.`;

const SCHEMA = {
  type: 'object',
  properties: { translations: { type: 'array', items: { type: 'string' } } },
  required: ['translations'],
  additionalProperties: false
};

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const paragraphs = (s) => String(s).split(/\n\s*\n/).filter(p => p.trim()).length;
const tokens = (s) => (String(s).match(/\{[a-z_]+\}|<\/?[a-z]+[^>]*>/gi) || []).map(t => t.replace(/\s.*>/, '>')).sort().join('|');

function check(source, out) {
  if (typeof out !== 'string' || !out.trim()) return 'empty';
  if (paragraphs(source) !== paragraphs(out)) return `paragraphs ${paragraphs(source)} vs ${paragraphs(out)}`;
  if (tokens(source) !== tokens(out)) return 'placeholders or HTML changed';
  return null;
}

function userPrompt(strings, langName) {
  return `Target language: ${langName}\n\nTranslate each string in this JSON array and return {"translations": [...]} with ${strings.length} items:\n\n${JSON.stringify(strings, null, 1)}`;
}

let client;
async function translateAnthropic(strings, langName) {
  client ||= new Anthropic();
  const response = await client.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    system: SYSTEM,
    messages: [{ role: 'user', content: userPrompt(strings, langName) }],
    output_config: { format: jsonSchemaOutputFormat(SCHEMA), effort: 'medium' }
  });
  if (response.stop_reason === 'max_tokens') return { split: true };
  if (response.stop_reason === 'refusal') return { refused: response.stop_details?.category || 'unspecified' };
  return { list: response.parsed_output?.translations, usage: response.usage };
}

async function translateGemini(strings, langName) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY || '')}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ parts: [{ text: userPrompt(strings, langName) }] }],
      generationConfig: { maxOutputTokens: 32000, temperature: 0.2, responseMimeType: 'application/json' }
    })
  });
  if (!res.ok) throw new Error(`Gemini API ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const json = await res.json();
  const cand = json.candidates?.[0];
  if (cand?.finishReason === 'MAX_TOKENS') return { split: true };
  const text = cand?.content?.parts?.map(p => p.text).join('') || '';
  try { return { list: JSON.parse(text).translations }; } catch { return { list: null }; }
}

const translate = provider === 'gemini' ? translateGemini : translateAnthropic;

function batches(keys) {
  const out = [];
  let cur = [], size = 0;
  for (const k of keys) {
    const len = String(en[k]).length;
    if (cur.length && (size + len > MAX_BATCH_CHARS || cur.length >= MAX_BATCH_KEYS)) { out.push(cur); cur = []; size = 0; }
    cur.push(k); size += len;
  }
  if (cur.length) out.push(cur);
  return out;
}

async function run(lang, data, path, keys, langName, stats) {
  const result = await translate(keys.map(k => en[k]), langName);
  const halve = async () => {
    const mid = Math.ceil(keys.length / 2);
    await run(lang, data, path, keys.slice(0, mid), langName, stats);
    await run(lang, data, path, keys.slice(mid), langName, stats);
  };
  if (result.split) {
    if (keys.length === 1) stats.failed.push(`${keys[0].slice(0, 60)}: too long for one reply`);
    else await halve();
    return;
  }
  if (result.refused) { stats.failed.push(`${keys.length} key(s): model declined (${result.refused})`); return; }
  const list = result.list;
  if (!Array.isArray(list) || list.length !== keys.length) {
    // A miscounted reply: retry in halves until each string stands alone.
    if (keys.length > 1) await halve();
    else stats.failed.push(`${keys[0].slice(0, 60)}: unusable reply`);
    return;
  }
  keys.forEach((k, i) => {
    const problem = check(en[k], list[i]);
    if (problem) stats.failed.push(`${k.slice(0, 60)}: ${problem}`);
    else { data[k] = list[i].trim(); stats.done++; }
  });
  if (result.usage) { stats.input += result.usage.input_tokens || 0; stats.output += result.usage.output_tokens || 0; }
  writeFileSync(path, JSON.stringify(data, null, 2) + '\n', 'utf8');
  if (provider === 'gemini') await sleep(GEMINI_DELAY_MS);
}

if (!dryRun) console.log(`Provider: ${provider} · model: ${MODEL}`);
let grandChars = 0;
for (const lang of targets) {
  const path = join(DIR, lang + '.json');
  const data = JSON.parse(readFileSync(path, 'utf8'));
  const langName = LANG_NAMES[lang] || lang;
  const missing = Object.keys(en).filter(k => !data[k]);
  const chars = missing.reduce((n, k) => n + String(en[k]).length, 0);
  grandChars += chars;
  if (!missing.length) { console.log(`[${lang}] complete`); continue; }
  const plan = batches(missing);
  console.log(`[${lang}] ${missing.length} missing keys, ${chars.toLocaleString()} characters, ${plan.length} requests` + (dryRun ? ' (dry run)' : ''));
  if (dryRun) continue;

  const stats = { done: 0, failed: [], input: 0, output: 0 };
  for (let b = 0; b < plan.length; b++) {
    process.stdout.write(`  ${lang} ${b + 1}/${plan.length} (${plan[b].length} keys) `);
    try {
      await run(lang, data, path, plan[b], langName, stats);
      console.log(`ok · ${stats.done} saved so far`);
    } catch (e) {
      console.log('');
      if (e instanceof Anthropic.AuthenticationError || /credentials|api key|apiKey|authentication/i.test(e.message)) {
        console.error('No working Anthropic credentials. Sign in with `ant auth login`, or set ANTHROPIC_API_KEY, then re-run.');
      } else if (e instanceof Anthropic.RateLimitError) {
        console.error('Rate limited. Progress is saved: re-run to resume.');
      } else {
        console.error(`Request failed: ${e.message}. Progress is saved: re-run to resume.`);
      }
      process.exit(1);
    }
  }
  console.log(`[${lang}] saved ${stats.done}/${missing.length}` + (stats.input ? ` · tokens in ${stats.input.toLocaleString()}, out ${stats.output.toLocaleString()}` : ''));
  if (stats.failed.length) {
    console.log(`[${lang}] ${stats.failed.length} left in English (re-run to retry):`);
    for (const f of stats.failed.slice(0, 15)) console.log('    - ' + f);
  }
}
if (dryRun) console.log(`Total: ${grandChars.toLocaleString()} characters of English to translate.`);
