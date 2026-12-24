/**
 * entry-data.js
 *
 * database.js holds every show without its long text (see
 * .github/scripts/build-data.mjs). This module fetches the rest on demand:
 *
 *   loadFullEntry(entry)  fetches data/entries/<id>.json once and merges the
 *                         notes, sources and hotspots into the
 *                         entry object the rest of the app already holds,
 *                         so every module keeps reading entry.notes etc.
 *   loadSearchText()      fetches data/search.json once (notes + hotspot
 *                         text per show) for free-text search.
 *
 * Both are cached per page load and keyed on the build version, so a deploy
 * never serves an old show file next to a new database.js.
 */

// The version is the ?v= this module was imported with (bust-cache.mjs).
const VERSION = new URL(import.meta.url).searchParams.get('v');
const withVersion = (path) => VERSION ? `${path}?v=${VERSION}` : path;

const _pending = new Map();

export const isFullEntry = (entry) => entry?._full === true;

/** A photo's hotspot count, before or after the show's file has loaded. */
export const hotspotCount = (img) => img?.hotspots ? img.hotspots.length : (img?.hs || 0);

export function loadFullEntry(entry) {
  if (!entry) return Promise.resolve(entry);
  if (isFullEntry(entry)) return Promise.resolve(entry);
  if (_pending.has(entry.id)) return _pending.get(entry.id);
  const p = fetch(withVersion(`/data/entries/${encodeURIComponent(entry.id)}.json`))
    .then(r => { if (!r.ok) throw new Error(`${r.status} for ${entry.id}`); return r.json(); })
    .then(full => {
      entry.notes = full.notes || {};
      entry.sources = full.sources || [];
      // database.js carries only each photo's hotspot count (hs); the spots
      // themselves (position, label, description) arrive here.
      (full.images || []).forEach((img, i) => {
        const mine = entry.images?.[i];
        if (mine) mine.hotspots = img.hotspots || [];
      });
      Object.defineProperty(entry, '_full', { value: true, enumerable: false });
      return entry;
    })
    .catch(err => {
      _pending.delete(entry.id); // let a later attempt retry
      console.warn('[LEXICON] could not load show text:', err.message);
      return entry;
    });
  _pending.set(entry.id, p);
  return p;
}

let _searchText = null;
let _searchPromise = null;

export function loadSearchText() {
  if (!_searchPromise) {
    _searchPromise = fetch(withVersion('/data/search.json'))
      .then(r => r.ok ? r.json() : {})
      .then(j => { _searchText = j; return j; })
      .catch(() => { _searchPromise = null; return {}; });
  }
  return _searchPromise;
}

/** Notes + hotspot text for one show, or '' until search.json has loaded. */
export const searchTextFor = (id) => _searchText?.[id] || '';
export const searchTextLoaded = () => _searchText !== null;
