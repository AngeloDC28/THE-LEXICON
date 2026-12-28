/**
 * search-engine.js
 * Logic for filtering entries and interacting with the taxonomy system.
 */

import { $, scrollMotion } from './core-utils.js?v=3de72646';
import { AppState, taxonomyData, YEAR_BOUNDS, isYearFiltered } from './core-state.js?v=3de72646';
import { getTranslation } from './translations.js?v=3de72646';
import { getTagCategory } from './render-index-view.js?v=3de72646';
import { searchTextFor, searchTextLoaded } from './entry-data.js?v=3de72646';

let searchCache = new Map();

/** Call after any folder mutation (create/delete/save/remove) so the
 * filtered-entry cache doesn't return stale results when an entry is
 * added to or removed from the currently active folder. */
export function invalidateSearchCache() {
  searchCache.clear();
}

// ── Free-text search ────────────────────────────────────────────────────
// Everything a reader might remember about a show: names, season, the
// plain summary, the three notes, every hotspot note, tags and vibes. Built
// once per entry rather than on every keystroke, and once more when
// data/search.json (the notes and hotspot text, which database.js leaves
// out) has arrived.
const _haystacks = new WeakMap();
const fold = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
function haystack(entry) {
  let h = _haystacks.get(entry);
  if (h && (h.full || !searchTextLoaded())) return h;
  const hotspots = (entry.images || []).flatMap(im => (im?.hotspots || []).map(s => `${s.label || ''} ${s.description || ''}`));
  const text = fold([
    entry.id, entry.title, entry.subtitle, entry.summary_plain,
    entry.year != null ? String(entry.year) : '', entry.season,
    ...Object.values(entry.tags || {}), ...Object.values(entry.notes || {}),
    ...(entry.vibes || []), ...hotspots, searchTextFor(entry.id),
  ].filter(Boolean).join(' ').toLowerCase());
  h = { text, compact: text.replace(/[^a-z0-9]/g, ''), full: searchTextLoaded() };
  _haystacks.set(entry, h);
  return h;
}

// Light stemming so a reader's word finds the archive's word: "robots" ->
// "robot" (matches "robotic"), "dresses" -> "dress", "punks" -> "punk".
// A stem is never shorter than 4 letters, so short words aren't mangled.
function stems(token) {
  const out = [token];
  for (const suffix of ['ies', 'es', 's', 'ing', 'ed']) {
    if (token.endsWith(suffix) && token.length - suffix.length >= 4) {
      out.push(token.slice(0, -suffix.length) + (suffix === 'ies' ? 'y' : ''));
    }
  }
  return out;
}

/** True when every word of `query` appears in the entry (any order, any
 *  field). Accents are ignored ("garcons" finds "Garçons"), and a
 *  spacing/punctuation-free fallback lets "mcqueen" find "McQueen". */
export function matchesText(entry, query) {
  const q = fold(String(query || '').toLowerCase().trim());
  if (!q) return true;
  const h = haystack(entry);
  if (h.text.includes(q)) return true;
  return q.split(/\s+/).filter(Boolean).every(tok => stems(tok).some(s => {
    if (h.text.includes(s)) return true;
    const c = s.replace(/[^a-z0-9]/g, '');
    return c.length >= 3 && h.compact.includes(c);
  }));
}

export function getFilteredEntries(archiveData) {
  const q = (AppState.searchQuery || '').toLowerCase();
  const folId = AppState.activeFolderId;
  const filterKey = JSON.stringify(AppState.filters);
  // Fold folder membership into the cache key so adding/removing entries
  // from the active folder produces a different key and forces a recompute.
  const folRev = folId
    ? (AppState.archivalFolders.find(f => f.id === folId)?.lookIds || []).length
    : 0;
  const yr = AppState.yearRange || { ...YEAR_BOUNDS };
  const bookmarksOnly = !!AppState.bookmarksOnly;
  const cacheKey = `${q}|${folId}|${folRev}|${filterKey}|${AppState.analyticalCat}|${AppState.sortMode}|${yr.min}-${yr.max}|bm:${bookmarksOnly}`;

  if (searchCache.has(cacheKey)) {
    return searchCache.get(cacheKey);
  }

  let entries = archiveData;

  // 1. Filter by folder if active. Guard lookIds in case a legacy or
  // imported folder document is missing the array.
  if (folId) {
    const fol = AppState.archivalFolders.find(v => v.id === folId);
    if (fol) {
      const ids = fol.lookIds || [];
      entries = entries.filter(e => ids.includes(e.id));
    }
  }

  // 1b. Bookmarks-only filter (independent of folders).
  if (bookmarksOnly) {
    try {
      const bm = JSON.parse(localStorage.getItem('lexicon-bookmarks') || '[]');
      const bmSet = new Set(bm);
      entries = entries.filter(e => bmSet.has(e.id));
    } catch (e) { /* localStorage unavailable */ }
  }

  // 2a. Filter by year range (if narrowed from defaults)
  if (isYearFiltered(yr)) {
    entries = entries.filter(e => {
      const y = e.year;
      return y && y >= yr.min && y <= yr.max;
    });
  }

  // 1c. Filter by analytical category (sidebar category header click)
  if (AppState.analyticalCat) {
    entries = entries.filter(e => getTagCategory(e.tags?.politics || '') === AppState.analyticalCat);
  }

  // 2. Filter by taxonomy tags
  // AppState.filters[key] is a pipe-separated string of selected values (multi-select).
  // An entry matches if its tag value equals ANY of the selected filter values,
  // checking both the whole tag and its own pipe-separated parts.
  entries = entries.filter(entry => {
    if (!entry.tags) return false;
    for (const [key, val] of Object.entries(AppState.filters)) {
      if (!val) continue;
      const tag = entry.tags[key];
      if (!tag) return false;
      const filterVals = val.split('|').map(s => s.trim());
      const tagParts = tag.split('|').map(s => s.trim());
      if (!filterVals.some(fv => fv === tag || tagParts.includes(fv))) return false;
    }
    return true;
  });

  // 3. Filter by search query (supports field operators: tag:, brand:, year:, designer:, era:, format:)
  if (q) {
    // Extract field operators
    const opRe = /(tag|brand|year|designer|era|format|movement):([^\s]+)/gi;
    const ops = {};
    // A chip click asks for exactly the shows carrying that chip.
    const chip = q.match(/chip:"([^"]*)"/);
    if (chip) entries = entries.filter(e => (e.vibes || []).includes(chip[1]));
    let freeText = chip ? q.replace(chip[0], '').trim() : q;
    let m;
    while ((m = opRe.exec(q)) !== null) {
      ops[m[1].toLowerCase()] = m[2].toLowerCase();
      freeText = freeText.replace(m[0], '').trim();
    }

    entries = entries.filter(entry => {
      const t = entry.tags || {};
      if (ops.year   && String(entry.year || '') !== ops.year) return false;
      if (ops.brand  && !(t.brand || '').toLowerCase().includes(ops.brand)) return false;
      if (ops.designer && !(t.designer || '').toLowerCase().includes(ops.designer)) return false;
      if (ops.tag    && !(t.politics || '').toLowerCase().includes(ops.tag)) return false;
      if (ops.era    && !(t.era || '').toLowerCase().includes(ops.era)) return false;
      if (ops.format && !(t.format || '').toLowerCase().includes(ops.format)) return false;
      if (ops.movement && !(t.theories || '').toLowerCase().includes(ops.movement)) return false;
      if (freeText && !matchesText(entry, freeText)) return false;
      return true;
    });
  }

  // 4. Sort
  // Ties fall back to the editor's order (the order the entries arrive in;
  // Array.prototype.sort is stable), so equal dates never jump around.
  // Within one year a Spring/Summer collection comes before Autumn/Winter:
  // SS shows are held the September before, AW shows in February/March.
  const mode = AppState.sortMode || 'default';
  const seasonRank = (e) => /^SS/i.test(e.season || '') ? 0 : /^(AW|FW)/i.test(e.season || '') ? 1 : 2;
  const brand = (e) => e.tags?.brand || e.title || '';
  const pos = new Map(entries.map((e, i) => [e.id, i]));
  const byYear = (a, b) => (a.year || 0) - (b.year || 0) || seasonRank(a) - seasonRank(b);
  const byAdded = (a, b) => String(a.published || '').localeCompare(String(b.published || '')) || pos.get(a.id) - pos.get(b.id);
  if (mode === 'year-asc')        entries = [...entries].sort(byYear);
  else if (mode === 'year-desc')  entries = [...entries].sort((a, b) => byYear(b, a));
  else if (mode === 'added-asc')  entries = [...entries].sort(byAdded);
  else if (mode === 'added-desc') entries = [...entries].sort((a, b) => byAdded(b, a));
  else if (mode === 'brand-az')   entries = [...entries].sort((a, b) => brand(a).localeCompare(brand(b)) || byYear(a, b));
  else if (mode === 'brand-za')   entries = [...entries].sort((a, b) => brand(b).localeCompare(brand(a)) || byYear(a, b));

  searchCache.set(cacheKey, entries);
  if (searchCache.size > 20) searchCache.delete(searchCache.keys().next().value);
  return entries;
}

export function renderTaxonomyGrid() {
  const container = $('taxonomy-grid');
  if (!container) return;

  const lang = AppState.language;
  const t = (key) => getTranslation(key, lang);

  // Render order matches the user's intended layout: two columns per row,
  // last cell ("Format & Medium") spans both columns.
  const types = [
    { key: 'brand',     label: t('tax_brand') },
    { key: 'designer',  label: t('tax_designer') },
    { key: 'era',       label: t('tax_era') },
    { key: 'politics',  label: t('tax_politics') },
    { key: 'theories',  label: t('tax_theories') },
    { key: 'gender',    label: t('tax_gender') },
    { key: 'materials', label: t('tax_materials') },
    { key: 'geography', label: t('tax_geography') },
    { key: 'anatomy',   label: t('tax_anatomy') },
    { key: 'format',    label: t('tax_format') },
    { key: 'moment',    label: t('tax_moment'), span: true }
  ];

  container.innerHTML = types.map(type => {
    const isActive = AppState.activeTaxonomy === type.key;
    const filterVal = AppState.filters && AppState.filters[type.key];
    const isFiltered = !!filterVal;
    const activeValsCount = isFiltered ? filterVal.split('|').filter(Boolean).length : 0;
    const activeClass = isActive
      ? 'bg-black text-white dark:bg-white dark:text-black'
      : (isFiltered ? 'bg-acid text-onacid' : '');
    const spanClass = type.span ? 'taxonomy-cell--full' : '';
    const activeLabel = isFiltered
      ? ` <span class="taxonomy-cell-filter">· ${activeValsCount > 1 ? `${activeValsCount} selected` : getTranslation(filterVal, lang)}</span>`
      : '';
    return `<button
      type="button"
      class="taxonomy-cell ${spanClass} ${activeClass}"
      data-taxonomy-type="${type.key}"
      aria-pressed="${isActive}"
      aria-current="${isFiltered ? 'true' : 'false'}"
    >${type.label}${activeLabel}</button>`;
  }).join('');
}

// Designers are listed by surname. Names written family name first, and
// two-word surnames without a particle, are given here.
const SURNAME_AS = { 'Guo Pei': 'Guo', 'Woo Youngmi': 'Woo', 'Yves Saint Laurent': 'Saint Laurent', 'Hubert de Givenchy': 'Givenchy', 'Grace Wales Bonner': 'Wales Bonner' };
function surnameKey(name) {
  if (name === 'In-house Design Team') return '\uffff'; // not a person: last
  if (SURNAME_AS[name]) return `${SURNAME_AS[name]} ${name}`;
  const words = name.split(' ');
  const particle = words.findIndex((w, i) => i > 0 && /^(van|von|de|di|del|da|du|le)$/i.test(w));
  return `${words.slice(particle > 0 ? particle : words.length - 1).join(' ')} ${name}`;
}

export function renderTaxonomySub(callbacks, archiveData) {
  const container = $('taxonomy-sub');
  const grid = $('taxonomy-grid');
  if (!container || !grid) return;

  const type = AppState.activeTaxonomy;
  if (!type || !taxonomyData[type]) {
    container.classList.add('hidden');
    return;
  }

  // Show sub-panel above the grid (grid stays visible — they're stacked).
  container.classList.remove('hidden');
  // Scroll into view so the sub-panel is visible even on short sidebars where
  // users are looking at the category cells below.
  requestAnimationFrame(() => container.scrollIntoView({ behavior: scrollMotion(), block: 'nearest' }));

  const all = taxonomyData[type];
  const lang = AppState.language;
  const currentFilter = AppState.filters[type];
  const activeVals = currentFilter ? currentFilter.split('|').map(s => s.trim()).filter(Boolean) : [];

  // Build per-value entry count map if archiveData is provided
  const countMap = new Map();
  if (archiveData && archiveData.length) {
    all.forEach(val => {
      const count = archiveData.filter(e => {
        const tag = e.tags?.[type] || '';
        return tag === val || tag.split('|').map(s => s.trim()).includes(val);
      }).length;
      if (count > 0) countMap.set(val, count);
    });
  }

  // Only offer options that some show actually has.
  const values = all.filter(v => !archiveData?.length || countMap.has(v) || activeVals.includes(v));
  if (type === 'designer') values.sort((a, b) => surnameKey(a).localeCompare(surnameKey(b)));

  container.innerHTML = `
    <div class="taxonomy-sub-header flex items-center justify-between gap-3 mb-3 pb-2 border-b border-black/10 dark:border-white/10">
      <span class="t-chrome-xs font-medium tracking-[0.2em] uppercase opacity-70">
        ${getTranslation('tax_' + type, lang)}${activeVals.length ? ` <span class="opacity-50 font-normal normal-case tracking-normal">· ${activeVals.length} selected</span>` : ''}
      </span>
      <div class="flex items-center gap-2">
        ${activeVals.length ? `<button type="button" class="focus-ring t-chrome-xs font-mono tracking-widest uppercase opacity-60 hover:opacity-100 border border-acid text-acid px-2 py-1 transition-opacity" data-taxonomy-clear="${type}" aria-label="Clear all ${type} filters">[ Clear all ]</button>` : ''}
        <button type="button" class="focus-ring t-chrome-xs font-mono tracking-widest uppercase opacity-60 hover:opacity-100 border border-current px-2 py-1 transition-opacity" data-taxonomy-back="1" aria-label="Close filter panel">[ Close ]</button>
      </div>
    </div>
    <div class="taxonomy-sub-values flex flex-wrap gap-1.5">
      ${values.map(val => {
        const isActive = activeVals.includes(val);
        const count = countMap.get(val);
        const countBadge = count ? ` <span class="opacity-50 text-[8px] font-normal normal-case">${count}</span>` : '';
        const activeClass = isActive
          ? 'border-acid bg-acid text-onacid hover:opacity-80'
          : 'border-black/30 dark:border-white/30 hover:border-black dark:hover:border-white hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black';
        const zeroClass = !count ? ' opacity-30' : '';
        return `<button type="button"
          class="taxonomy-val-btn px-2.5 py-1.5 t-mono-xs tracking-wider uppercase font-mono border transition-colors ${activeClass}${zeroClass}"
          data-taxonomy-type="${type}"
          data-taxonomy-val="${val}"
          aria-pressed="${isActive}"
          ${!count ? 'disabled aria-disabled="true"' : ''}
        >${isActive ? '✓ ' : ''}${getTranslation(val, AppState.language)}${countBadge}</button>`;
      }).join('')}
    </div>
  `;
}

export function setActiveTaxonomy(type) {
  if (AppState.activeTaxonomy === type) {
    AppState.activeTaxonomy = null;
  } else {
    AppState.activeTaxonomy = type;
  }
}
