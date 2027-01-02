#!/usr/bin/env node
/**
 * audit-shows.mjs — the quality bar for every show's photos and research.
 *
 *   npm run audit                 all shows: fails on problems in shows held
 *                                 to the standard, summarises the rest
 *   npm run audit -- <id>         one show, every finding listed
 *   npm run audit -- --legacy     every finding on the older shows too
 *
 * Runs in `npm run check` (so in every build). docs/adding-a-show.md
 * explains each rule and how to fix it.
 *
 * Which shows are held to the standard: every show NOT listed in
 * content/audit-legacy.json. That file holds the shows written before this
 * audit existed; their findings are reported as warnings so the build keeps
 * working. When an older show is brought up to standard, take it off the
 * list and the audit holds it to every rule from then on.
 *
 * Photos (content/entries/<id>.json, content/image-dimensions.json, and the
 * fingerprints in content/image-colors.json):
 *   - 13 to 20 photos, each at least 800×1200, portrait, 1.4 to 1.6 times
 *     as tall as wide (the archive's 2:3 runway frame)
 *   - no photo twice in a show, and none shared with another show
 *   - every photo has a hotspot; hotspots are not stacked on one spot
 *   - a photo credit and the page the photos came from
 *   Notes (printed, never fail the build): a photo that looks soft next to
 *   the rest of the archive, or that has a solid black edge band. Dim shows
 *   and dark 1990s scans trip these too, so a person looks and decides.
 * Template (the entry is written like every other show):
 *   - title "Brand SS 2023" (season and year matching the show)
 *   - summary 30–45 words; provenance 90–350 words; strategy and critique
 *     90–300 words (120–300 once a show is on the second format,
 *     content/format-v2.json, docs/strategy-critique-plan.md)
 *   - 1–3 hotspots per photo, labels up to 7 words, descriptions 8–70 words
 *   - all nine tags filled; 3 to 5 chips ("vibes") from content/chips.json
 * Research (content/research/<id>.json, made by `npm run new-entry`):
 *   - every photo matched to its look in the show's gallery, and unchanged
 *     since (fingerprints)
 *   - at least 10 claims, each citing sources listed on the show
 *   - every listed source is used by a claim; none is in "unread"
 *   - at least 3 sources from 2 or more publications, including a museum or
 *     archive record, or a source from the time of the show
 * Theory (notes.theory, docs/theory-plan.md): checked whenever a show has
 * one, and required for every show published on or after
 * THEORY_REQUIRED_FROM (until then, shows without one are only counted):
 *   - 180–380 words, naming at least one theorist from THEORISTS and citing
 *     the work with its year
 *   - at least 2 claims in the research file with "in": "theory"
 *   - different thinking for different houses: two shows by different
 *     brands may not rest on the same set of theorists
 * A show can change the photo limits with photo_limits in its research
 * file, with a reason: { "min": 9, "why": "the show had nine looks" }.
 * Keys: min, max, min_long_side, min_short_side, min_ratio, max_ratio.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hamming, SAME_PHOTO } from './lib/hamming.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const read = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const args = process.argv.slice(2);
const only = args.find((a) => !a.startsWith('--'));
const showLegacy = args.includes('--legacy');

const DEFAULTS = { min: 13, max: 20, min_long_side: 1200, min_short_side: 800, min_ratio: 1.4, max_ratio: 1.6 };
const SOFT = 32;          // sharpness score below this: worth a look (archive median 68, 5th percentile 38)
const TAGS = ['brand', 'designer', 'era', 'politics', 'theories', 'gender', 'materials', 'geography', 'anatomy', 'format'];
const words = (t) => String(t || '').replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(Boolean).length;
const MIN_CLAIMS = 10;
const MIN_SOURCES = 3;
const PHOTO_CHANGED = 12; // fingerprint drift allowed after re-compression (of 256 bits)

const legacy = new Set((read('content/audit-legacy.json').shows) || []);
const dims = read('content/image-dimensions.json');
const prints = existsSync(join(ROOT, 'content/image-colors.json')) ? read('content/image-colors.json') : {};
const pending = existsSync(join(ROOT, 'content/credits-pending.json')) ? read('content/credits-pending.json') : {};
const pendingIds = new Set(Array.isArray(pending) ? pending : (pending.pending || []));

const entries = readdirSync(join(ROOT, 'content/entries'))
  .filter((f) => f.endsWith('.json') && !f.startsWith('_'))
  .map((f) => read('content/entries/' + f));
const key = (src) => String(src || '').replace(/^\/?(public\/)?/, '');
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

// every photo's fingerprint, for duplicates across shows
const allPhotos = [];
for (const e of entries) (e.images || []).forEach((im, i) => {
  const h = prints[key(im.src)]?.h;
  if (h) allPhotos.push({ id: e.id, n: i + 1, h });
});

// Press, critics and retail names that never appear in show text, on top of
// each show's own non-archive source publications.
// Names that may appear even when a source comes from them: companies that
// took part in a show (made it, or are its subject), award bodies, and museums.
const PARTICIPANTS = new Set(['Materialise', 'DHL', 'CFDA', 'National Gallery of Victoria', 'Vivienne Westwood']);

const PRESS_TERMS = [
  'critic', 'critics', 'Critic', 'Critics', 'reviewer', 'reviewers', 'Reviewers', 'journalist', 'journalists',
  'one review', 'the reviews', 'The reviews', 'reviews said', 'Reviews',
  'Vogue Runway', 'WWD', "Women's Wear Daily", 'Business of Fashion', 'BoF', 'Dazed', 'AnOther', 'i-D',
  'Hypebeast', 'Highsnobiety', 'Grazia', "Harper's Bazaar", 'Elle', 'GQ', 'Esquire', 'Vanity Fair',
  'FashionNetwork', 'FashionUnited', 'Fashionista', 'Refinery29', 'The Cut', 'SHOWstudio', 'Dezeen',
  'Associated Press', 'Reuters', 'Agence France-Presse', 'AFP',
  'Wallpaper', 'The New York Times', 'New York Times', 'The Guardian', 'The Telegraph', 'The Independent',
  'Lyst', 'Cathy Horyn', 'Suzy Menkes', 'Sarah Mower', 'Tim Blanks', 'Nicole Phelps',
  'Robin Givhan', 'Vanessa Friedman', 'Guy Trebay', 'Amy Spindler', 'Hilary Alexander', 'Alexander Fury',
  'Anders Christian Madsen', 'Luke Leitch', 'Jo Ellison', 'Sally Brampton', 'Rachel Tashjian', 'Angelo Flaccavento',
  'Vogue', 'Telegraph', 'Daily Telegraph', 'Marie Claire', 'nss', 'Designboom', "L'Officiel", 'Newsweek', 'PAPER', 'TIME',
  'The Wall Street Journal', 'The Gentlewoman', 'The Impression', 'Cool Hunting', 'Style Bubble', 'Primadonna Zine',
  'Irenebrination', 'Archive PDF', 'Daily Front Row', 'The Zoe Report', 'Culture Type', 'The FADER',
  'Horyn', 'Menkes', 'Mower', 'Blanks', 'Givhan', 'Fury', 'Frankel', 'Susannah Frankel', 'Maya Singer', 'Miles Socha',
  'Socha', 'Godfrey Deeny', 'Deeny', 'Brampton', 'Patrick McCarthy', 'Anna Wintour', 'Wintour', 'Grace Coddington',
  'Maureen Dowd', 'Alessandra Turra', 'Katie Trotter', 'Victoria L. Valentine',
];
// Proper names that contain a press name but are not attributions (awards, designers).
const ALLOWED_PHRASES = ['CFDA/Vogue Fashion Fund', 'Vogue Fashion Fund', 'Maria Grazia Chiuri'];

// ── Theory ────────────────────────────────────────────────────────────────
// Shows published on or after this date must have notes.theory. Set when the
// backfill starts (docs/theory-plan.md); null = not yet required.
const THEORY_REQUIRED_FROM = '2026-12-25';
// Strategy as the business case and Critique as the site's opinion
// (docs/strategy-critique-plan.md). Shows rewritten that way are listed in
// content/format-v2.json; new shows from this date must be on the list.
const FORMAT_V2_FROM = '2026-12-26';
const FORMAT_V2 = new Set(existsSync(join(ROOT, 'content', 'format-v2.json')) ? JSON.parse(readFileSync(join(ROOT, 'content', 'format-v2.json'), 'utf8')) : []);
// Culture theorists and academics the Theory section may rest on. Ambiguous
// surnames are listed in full. Add a name here when a show genuinely needs
// someone new; the list is a check on spelling and variety, not a canon.
const THEORISTS = [
  'Abhinavagupta', 'Carol J. Adams', 'Adorno', 'Agamben', 'Sara Ahmed', 'Albers', 'Benedict Anderson', 'Elijah Anderson', 'Oswald de Andrade', 'Anzaldúa', 'Appadurai', 'Appiah', 'Arendt', 'Ariès', 'Assmann', 'Augé', 'Austin', 'Bachelard', 'Annette Baier', 'Bakhtin', 'James Baldwin', 'Banet-Weiser', 'Barad', 'Ruth Barcan', 'Barthes', 'Bataille',
  'Batchelor', 'Baudelaire', 'Baudrillard', 'Bauman', 'Beardsley', 'Ulrich Beck', 'Ernest Becker', 'Howard Becker', 'Walter Benjamin', 'Jane Bennett', 'John Berger', 'Bergson', 'Berlant', 'Bhabha', 'Claire Bishop', 'Max Black', 'Bloch', 'Harold Bloom', 'Bogost', 'Boltanski',
  'Boorstin', 'Bordo', 'Bourdieu', 'Bourriaud', 'Boym', 'Brah', 'Braidotti', 'Breward', 'Denise Scott Brown', 'Simone Browne', 'Edmund Burke', 'Butler', 'Caillois', 'Canetti', 'Canguilhem', 'Noël Carroll', 'Casanova', 'Terry Castle', 'Celant', 'Chakrabarty', 'Chevannes', 'Chiapello', 'Adrienne Childs', 'Cixous', 'Jeffrey Jerome Cohen', 'Connell', 'Carolyn Cooper', 'Craik', 'Crenshaw', 'de Beauvoir',
  'de Certeau', 'Currid-Halkett', 'Danto', 'Debord', 'Deleuze', 'Deloria', 'Derrida', 'Dickie', 'van Dooren', 'Mary Douglas', 'Du Bois', 'Durkheim', 'Richard Dyer', 'Eco', 'Edelman', 'Brent Hayes Edwards', 'Norbert Elias', 'T. S. Eliot', 'Entwistle',
  'Erikson', 'Caroline Evans', 'Fanon', 'Federici', 'Fischler', 'Flügel', 'Vilém Flusser', 'Hal Foster', 'Foucault', 'Fouché', 'Nancy Fraser', 'Freud', 'Simon Frith', 'Buckminster Fuller', 'Gadamer', 'Garber', 'Garland-Thomson', 'Charles Garnier', 'Louis Gates', 'Geczy', 'Alfred Gell', 'van Gennep', 'Gilroy', 'Girard', 'Glissant', 'Goethe', 'Goffman', 'Gombrich', 'Goodman', 'Jack Goody', 'Gramsci',
  'Granata', 'Clement Greenberg', 'Grosz', 'Guattari', 'Le Guin', 'Gundle', 'Halberstam', 'Halbwachs', 'Stuart Hall', 'Haraway', 'Pogue Harrison', 'Saidiya Hartman', 'Hebdige', 'Heidegger', 'Heywood', 'Hirschman', 'Hobsbawm', 'Hochschild', 'Hollander',
  'hooks', 'Huizinga', 'Hutcheon', 'Lewis Hyde', 'Ingold', 'Irigaray', 'Iwabuchi', 'Jameson', 'Henry Jenkins', 'Sun Jung', 'Kantorowicz', 'Karaminas', 'Kawamura', 'Kinsella', 'Dennis Klass', 'Kondo', 'Kopytoff', 'Kracauer', 'Kleist', 'Krauss', 'Kristeva', 'Kubler', 'Lacan', 'Laozi', 'Latour',
  'Laver', 'Lefebvre', 'Leibniz', 'Lévi-Strauss', 'Levinas', 'Lipovetsky', 'Loos', 'Audre Lorde', 'Lukes', 'Lurie', 'Lyotard', 'Mahmood', 'P. David Marshall', 'Marx', 'Mauss', 'Mbembe', 'McLuhan',
  'McRobbie', 'Mears', 'Kobena Mercer', 'Merleau-Ponty', 'Monica L. Miller', 'Jessica Mitford', 'Timothy Morton', 'Mudimbe', 'Mulvey', 'Muñoz', 'Thomas Nail', 'Ndebele', 'Newton', 'Ngai', 'Nguyen', 'Nietzsche', 'Rob Nixon', 'Pierre Nora', 'Nussbaum', 'Ortiz', 'Oyěwùmí', 'Pallasmaa', 'Erwin Panofsky', 'Rozsika Parker', 'Pateman', 'Whitney Phillips', 'Polhemus', 'Preciado', 'Puar', 'David Pye', 'Ramose', 'Rancière', 'Ritzer', 'Riviere', 'Tobing Rony', 'Hartmut Rosa', 'Tricia Rose', 'Kathleen Rowe', 'Gayle Rubin',
  'Rudofsky', 'Ruskin', 'Edward Said', 'Saito', 'Sandel', 'Schumacher', 'Sedgwick', 'Victor Segalen', 'Gottfried Semper', 'Senghor', 'Sennett', 'Christina Sharpe', 'Simmel', 'Sloterdijk', 'Slotkin', 'Rebecca Solnit', 'Sontag', 'Kate Soper', 'Spivak', 'Catherine Spooner', 'Stallybrass', 'Steedman', 'Valerie Steele', 'Susan Stewart', 'Strohl', 'Stryker', 'Bernard Suits', 'Svendsen',
  'Tanizaki', 'Diana Taylor', 'Lou Taylor', 'Michael Thompson', 'Thornton', 'Tronto', 'Michel-Rolph Trouillot', 'Tsing', 'Victor Turner', 'Twigg', 'Uexküll', 'Carole Vance', 'Veblen', 'Vinken', 'Virilio', 'Volonté', 'Voloshinov', 'Warburg', 'Marina Warner', 'Max Weber', 'Simone Weil', 'Raymond Williams', 'Deborah Willis', 'Elizabeth Wilson', 'Wimsatt', 'Wittig', 'Wollen',
  'Yoshihara', 'Iris Marion Young', 'Yusoff', 'Žižek',
];
const escRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const theoristsIn = (txt) => THEORISTS.filter((n) => new RegExp('(?<![\\p{L}-])' + escRe(n) + '(?![\\p{L}-])', 'u').test(txt || '')).sort();
const theoryKey = new Map(entries.filter((x) => x.notes?.theory).map((x) => [x.id, theoristsIn(x.notes.theory).join(' + ')]));

function auditShow(e) {
  const issues = [];
  const notes = [];
  const add = (msg) => issues.push(msg);
  const note = (msg) => notes.push(msg);
  const images = e.images || [];
  const researchPath = `content/research/${e.id}.json`;
  const research = existsSync(join(ROOT, researchPath)) ? read(researchPath) : null;
  const limits = { ...DEFAULTS, ...(research?.photo_limits || {}) };
  if (research?.photo_limits && !(String(research.photo_limits.why || '').length >= 10)) {
    add('photo_limits needs a reason ("why") saying what is different about this show');
  }

  // ── Photos ──
  if (images.length < limits.min) add(`${images.length} photos: at least ${limits.min} needed`);
  if (images.length > limits.max) add(`${images.length} photos: at most ${limits.max}`);
  const pairs = new Map();
  images.forEach((im, i) => {
    const n = i + 1;
    const d = dims[key(im.src)];
    if (!d) add(`photo ${n}: no size recorded (run npm run optimize-images)`);
    else {
      const long = Math.max(d.w, d.h), short = Math.min(d.w, d.h);
      // the site keeps photos at most 1000×1500, so "long side" is checked
      // against what the source gave us before that cap: a capped photo is fine
      const capped = d.w >= 1000 || d.h >= 1500;
      if (!capped && (long < limits.min_long_side || short < limits.min_short_side)) {
        add(`photo ${n}: ${d.w}×${d.h} is too small (at least ${limits.min_short_side}×${limits.min_long_side})`);
      }
      const ratio = d.h / d.w;
      if (ratio < limits.min_ratio || ratio > limits.max_ratio) {
        add(`photo ${n}: ${d.w}×${d.h} is not the archive's portrait frame (height ÷ width ${ratio.toFixed(2)}, wanted ${limits.min_ratio}–${limits.max_ratio})`);
      }
    }
    const q = prints[key(im.src)] || {};
    if (q.s !== undefined && q.s < SOFT) note(`photo ${n} looks soft (sharpness ${q.s}): is there a sharper copy?`);
    if (q.b) note(`photo ${n} has a solid black band along an edge: a screenshot or scan border? crop it if so`);
    const h = prints[key(im.src)]?.h;
    if (!h) add(`photo ${n}: no fingerprint (run npm run optimize-images)`);
    else {
      images.forEach((other, j) => {
        if (j <= i) return;
        const h2 = prints[key(other.src)]?.h;
        if (h2 && hamming(h, h2) <= SAME_PHOTO) add(`photos ${n} and ${j + 1} are the same picture`);
      });
      for (const p of allPhotos) {
        if (p.id === e.id) continue;
        const k = `${p.id}#${p.n}`;
        if (!pairs.has(k) && hamming(h, p.h) <= SAME_PHOTO) {
          pairs.set(k, true);
          add(`photo ${n} is the same picture as photo ${p.n} of ${p.id}`);
        }
      }
    }
    const hs = im.hotspots || [];
    if (!hs.length) add(`photo ${n}: no hotspot`);
    if (hs.length > 3) add(`photo ${n}: ${hs.length} hotspots (at most 3)`);
    hs.forEach((h, j) => {
      if (words(h.label) > 7) add(`hotspot ${n}.${j + 1}: label over 7 words`);
      const dw = words(h.description);
      if (dw < 8 || dw > 70) add(`hotspot ${n}.${j + 1}: description ${dw} words (8–70)`);
    });
  });
  // hotspots stacked at one default position (the old template problem)
  const spots = images.flatMap((im) => (im.hotspots || []).map((s) => `${s.x},${s.y}`));
  const counts = {};
  for (const s of spots) counts[s] = (counts[s] || 0) + 1;
  const [topSpot, topN] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0] || [];
  if (topN >= 4 && topN / spots.length > 0.4) {
    add(`${topN} of ${spots.length} hotspots sit at exactly (${topSpot}): place each one on its photo`);
  }
  if (!String(e.photo_credit || '').trim()) add(pendingIds.has(e.id) ? 'photo credit still pending' : 'no photo credit');
  if (!e.image_source?.url) add('no image_source url (the page the photos came from)');

  // ── Template ──
  const season = String(e.season || '').replace(/^Couture-/, '');
  const couture = /^Couture-/.test(e.season || '');
  const wantEnd = `${season} ${e.year}${couture ? ' Couture' : ''}`;
  if (!String(e.title || '').endsWith(' ' + wantEnd)) add(`title "${e.title}" should end with "${wantEnd}"`);
  const sw = words(e.summary_plain);
  if (sw < 30 || sw > 45) add(`summary ${sw} words (30–45)`);
  const v2 = FORMAT_V2.has(e.id);
  for (const k of ['provenance', 'strategy', 'critique']) {
    const w = words(e.notes?.[k]);
    const lo = v2 && k !== 'provenance' ? 120 : 90, hi = k === 'provenance' ? 350 : 300;
    if (w < lo || w > hi) add(`${k} ${w} words (${lo}–${hi})`);
  }
  if (!v2 && String(e.published || '') >= FORMAT_V2_FROM) add('Strategy and Critique not in the second format: docs/strategy-critique-plan.md, then add the id to content/format-v2.json');
  if (v2 && !research?.claims?.some((c) => /strategy/.test(c.in || ''))) add('second format: no research claim with "in": "strategy" (the business case needs sources, or say in the text that it reasons from what is visible and add a claim for what it reasons from)');
  const missingTags = TAGS.filter((t) => !String(e.tags?.[t] || '').trim());
  if (missingTags.length) add(`tags missing: ${missingTags.join(', ')}`);
  const theory = e.notes?.theory;
  if (!theory) {
    if (THEORY_REQUIRED_FROM && String(e.published || '') >= THEORY_REQUIRED_FROM) add('no Theory section (notes.theory): docs/theory-plan.md');
  } else {
    const tw = words(theory);
    if (tw < 180 || tw > 380) add(`theory ${tw} words (180–380)`);
    const who = theoristsIn(theory);
    if (!who.length) add('theory names no theorist from THEORISTS (audit-shows.mjs): add the name there if it is genuinely missing');
    if (!/\b(1[5-9]\d\d|20[0-2]\d)\b/.test(theory)) add('theory cites no work: give the title and year of the book or essay');
    const twin = [...theoryKey].find(([id, key]) => id !== e.id && key && key === who.join(' + ')
      && entries.find((x) => x.id === id)?.tags?.brand !== e.tags?.brand);
    // Sharing is allowed since 2 January 2027, so this is a note, not a failure.
    if (twin) note(`theory shares its thinkers with ${twin[0]} (${twin[1]}): fine if the angle is this show's own`);
  }

  // ── Voice: the show text is the site's own analysis. It never names the
  // press, critics or retailers it drew on (they stay in `sources`).
  // Museums and archives (type "archive"/"catalogue"/"book") may be named.
  // "Associated Press (via KSAT)" counts as both names.
  const pressNames = new Set(PRESS_TERMS);
  for (const src of e.sources || []) {
    if (!['archive', 'catalogue', 'book', 'press-release'].includes(src.type) && src.publication && !PARTICIPANTS.has(src.publication)) {
      for (const part of String(src.publication).replace(/\s*\(via\s+([^)]*)\)/, ' via $1').split(/\s+via\s+|\s*[/,]\s*/)) if (part.trim().length > 2) pressNames.add(part.trim());
    }
  }
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pressRe = new RegExp('(?<![\\w-])(' + [...pressNames].sort((x, y) => y.length - x.length).map(esc).join('|') + ')(?![\\w-])');
  const voiceTexts = [['summary', e.summary_plain], ...['provenance', 'strategy', 'critique', 'theory'].map((k) => [k, e.notes?.[k]])];
  images.forEach((im, i) => (im.hotspots || []).forEach((h, j) => voiceTexts.push([`hotspot ${i + 1}.${j + 1}`, `${h.label || ''} ${h.description || ''}`])));
  for (const [where, txt] of voiceTexts) {
    const m = ALLOWED_PHRASES.reduce((t, p) => t.split(p).join(''), String(txt || '')).match(pressRe);
    if (m) add(`${where}: names "${m[1]}": write it in the site's own voice (docs/adding-a-show.md, House style)`);
  }

  // ── Research ──
  if (!research) {
    add(`no research file (${researchPath}): see docs/adding-a-show.md`);
    return { issues, notes };
  }
  // An older show not yet brought up to standard may have a research file
  // holding only its Theory claims (docs/theory-plan.md). Check those, and
  // count the rest as the one missing-research finding it had before.
  const theoryOnly = legacy.has(e.id) && !(research.photos || []).length
    && (research.claims || []).length > 0 && (research.claims || []).every((c) => c.in === 'theory');
  if (theoryOnly) {
    add(`research file holds only Theory claims (${researchPath}): photos and facts not yet recorded`);
    const srcUrls = new Set((e.sources || []).map((x) => x.url));
    if (research.claims.length < 2) add('fewer than 2 claims with "in": "theory"');
    for (const c of research.claims) if (!(c.sources || []).length || (c.sources || []).some((u) => !srcUrls.has(u))) add(`theory claim cites a source not listed on the show: "${String(c.claim).slice(0, 60)}"`);
    return { issues, notes };
  }
  if (research.id !== e.id) add(`research file id "${research.id}" doesn't match`);
  const photos = research.photos || [];
  const galleryIds = research.gallery?.ids || [];
  if (photos.length !== images.length) {
    add(`research lists ${photos.length} photos, the show has ${images.length}: run npm run gallery -- match ${e.id} --write`);
  } else {
    const seen = new Map();
    photos.forEach((p, i) => {
      const n = i + 1;
      if (Number.isInteger(p.look)) {
        if (galleryIds.length && (p.look < 1 || p.look > galleryIds.length)) add(`photo ${n}: look ${p.look} is not in the gallery (1–${galleryIds.length})`);
        if (seen.has(p.look)) add(`photos ${seen.get(p.look)} and ${n} are both look ${p.look}`);
        seen.set(p.look, n);
      } else if (!/^https?:\/\//.test(p.ref || '')) {
        add(`photo ${n}: not matched to a look in the gallery (or a ref link for photos from elsewhere)`);
      }
      const now = prints[key(images[i]?.src)]?.h;
      if (!p.h) add(`photo ${n}: no fingerprint in the research file: run npm run gallery -- match ${e.id} --write`);
      else if (now && hamming(p.h, now) > PHOTO_CHANGED) add(`photo ${n} changed after it was matched to the gallery: match it again`);
    });
    if (!research.photos_verified) add('photos_verified date missing');
  }
  const sources = e.sources || [];
  const urls = new Set(sources.map((s) => s.url).filter(Boolean));
  const claims = research.claims || [];
  if (claims.length < MIN_CLAIMS) add(`${claims.length} claims recorded: at least ${MIN_CLAIMS} (every fact in the text, with its source)`);
  if (e.notes?.theory && claims.filter((c) => c.in === 'theory').length < 2) add('fewer than 2 claims with "in": "theory": record what each thinker argued and where you checked it');
  const cited = new Set();
  claims.forEach((c, i) => {
    if (String(c.claim || '').length < 15) add(`claim ${i + 1}: write out the fact`);
    const cs = c.sources || [];
    if (!cs.length) add(`claim ${i + 1}: no source`);
    for (const u of cs) {
      if (!urls.has(u)) add(`claim ${i + 1} cites ${u}, which is not in the show's sources`);
      else cited.add(u);
    }
  });
  for (const s of sources) {
    if (s.url && !cited.has(s.url)) add(`source "${s.title}" is listed but no claim uses it (list only what you read and used)`);
  }
  for (const u of (research.unread || []).map((x) => x.url)) {
    if (urls.has(u)) add(`${u} is listed as a source but marked unread`);
  }
  if (sources.length < MIN_SOURCES) add(`${sources.length} sources: at least ${MIN_SOURCES}`);
  const pubs = new Set(sources.map((s) => (s.publication || hostOf(s.url) || s.title).toLowerCase()));
  if (pubs.size < 2) add('sources come from only one publication: find an independent second');
  const year = Number(e.year);
  const strong = sources.some((s) => ['archive', 'catalogue'].includes(s.type)
    || (s.date && Math.abs(Number(String(s.date).slice(0, 4)) - year) <= 1));
  if (!strong) add('no museum or archive record and no source from the time of the show');
  if (!research.checked) add('checked date missing');
  return { issues, notes };
}

let strictFail = 0, legacyWarn = 0, noteCount = 0;
const lines = [];
for (const e of entries) {
  if (only && e.id !== only) continue;
  const { issues, notes } = auditShow(e);
  const isLegacy = legacy.has(e.id);
  const noteLines = notes.map((m) => `        · ${m}`);
  if (!issues.length) {
    if (only) lines.push(`ok    ${e.id}`, ...noteLines);
    else if (notes.length && !isLegacy) { noteCount += notes.length; lines.push(`note  ${e.id}`, ...noteLines); }
    continue;
  }
  if (isLegacy) {
    legacyWarn += issues.length;
    if (only || showLegacy) lines.push(`older ${e.id}`, ...issues.map((m) => `        - ${m}`), ...noteLines);
  } else {
    strictFail += issues.length;
    lines.push(`FAIL  ${e.id}`, ...issues.map((m) => `        - ${m}`), ...noteLines);
  }
}
// Every tag value must be on the official list (js/modules/core-state.js), for
// old and new shows alike, so the filters and the Nexus stay tidy.
const { taxonomyData } = await import(new URL('../../js/modules/core-state.js', import.meta.url));
const offList = entries.filter((e) => !only || e.id === only).flatMap((e) => TAGS.flatMap((t) =>
  String(e.tags?.[t] || '').split('|').map((v) => v.trim()).filter((v) => v && !taxonomyData[t].includes(v))
    .map((v) => `  ${e.id}: tags.${t} "${v}" is not on the list`)));
// Tagging rules (docs/adding-a-show.md). The decade follows the collection
// year. A reviewed show quotes its own text as evidence for each material,
// theory, silhouette and moment tag; new shows must be reviewed.
const TAGS_REVIEWED_FROM = '2026-12-27';
const CHIPS = new Set(JSON.parse(readFileSync(join(ROOT, 'content', 'chips.json'), 'utf8')));
const reviewedPath = join(ROOT, 'content', 'tags-reviewed.json');
const reviewed = existsSync(reviewedPath) ? JSON.parse(readFileSync(reviewedPath, 'utf8')) : {};
const EVIDENCE = ['materials', 'theories', 'anatomy', 'moment'];
const list = (v) => String(v || '').split('|').map((x) => x.trim()).filter(Boolean);
const plain = (s) => String(s).replace(/\s+/g, ' ').toLowerCase();
const tagProblems = [];
for (const e of entries.filter((x) => !only || x.id === only)) {
  const bad = (m) => tagProblems.push(`  ${e.id}: ${m}`);
  const decade = `${Math.floor(e.year / 10) * 10}s`;
  if (e.tags?.era !== decade) bad(`tags.era is "${e.tags?.era}", the year ${e.year} is in the ${decade}`);
  for (const v of list(e.tags?.moment)) if (!taxonomyData.moment.includes(v)) bad(`tags.moment "${v}" is not on the list`);
  const chips = e.vibes || [];
  if (chips.length < 3 || chips.length > 5) bad(`${chips.length} chips (3 to 5)`);
  for (const c of chips) if (!CHIPS.has(c)) bad(`chip "${c}" is not in content/chips.json`);
  const proof = reviewed[e.id];
  if (!proof) {
    if (String(e.published || '') >= TAGS_REVIEWED_FROM) bad('tags not reviewed: add its evidence to content/tags-reviewed.json');
    continue;
  }
  const text = plain([e.summary_plain, e.subtitle, ...Object.values(e.notes || {}),
    ...(e.images || []).flatMap((i) => (i.hotspots || []).flatMap((h) => [h.label, h.description]))].join(' \n '));
  for (const k of EVIDENCE) {
    const values = list(e.tags?.[k]);
    if (values.length > 3) bad(`tags.${k} has ${values.length} values, the most is 3`);
    for (const v of values) {
      const quote = proof[`${k}: ${v}`];
      if (!quote || quote.length < 12) bad(`no evidence quoted for ${k} "${v}"`);
      else if (!text.includes(plain(quote))) bad(`the evidence for ${k} "${v}" is not in the show's text: "${quote}"`);
    }
  }
}
if (tagProblems.length) {
  console.error(tagProblems.join('\n'));
  console.error(`LEXICON_AUDIT FAIL (${tagProblems.length} tagging problems)`);
  process.exit(1);
}

if (offList.length) {
  console.error(offList.join('\n'));
  console.error(`LEXICON_AUDIT FAIL (${offList.length} tag values are not in taxonomyData: use a listed value, or add it there on purpose)`);
  process.exit(1);
}

if (only && !entries.some((e) => e.id === only)) { console.error(`LEXICON_AUDIT FAIL (no show "${only}")`); process.exit(1); }
if (lines.length) console.log(lines.join('\n'));
const shown = only ? 1 : entries.length;
const tail = legacyWarn && !only && !showLegacy ? `; ${legacyWarn} findings on older shows (npm run audit -- --legacy)` : legacyWarn ? `; ${legacyWarn} findings on older shows` : '';
if (strictFail) {
  console.error(`LEXICON_AUDIT FAIL (${strictFail} problems in shows held to the standard${tail})`);
  process.exit(1);
}
const noTheory = only ? '' : `; ${entries.filter((x) => !x.notes?.theory).length} still need a Theory section; ${entries.filter((x) => !FORMAT_V2.has(x.id)).length} still on the old Strategy/Critique format`;
console.log(`LEXICON_AUDIT ok (${shown} show${shown === 1 ? '' : 's'}, ${shown - [...legacy].filter((id) => !only || id === only).length} held to the standard${tail}${noTheory})`);
