/**
 * render-index-view.js
 * Phase 2: Brutalist Index View — text-only sortable table mode.
 *
 * Mockup reference: 02-index-view.html / 02-index-view.png
 * Spec: thelexicon-code-review-v2.md §2.1 "Brutalist Index Toggle"
 *
 * Renders a dense data table with: ID, DESIGNER, YEAR, SEASON, ANALYTICAL TAG,
 * PROVENANCE, STATUS. Color-coded analytical tags per the accent palette.
 * Keyboard-navigable (j/k for rows, Enter to open, /, ?, V, I).
 * Toggle persists in localStorage as 'lexicon.view-mode' (visual | index).
 */
import { $, pad, withViewTransition, escapeHtml, excerpt, scrollMotion } from './core-utils.js?v=8c5e43b';
import { AppState } from './core-state.js?v=8c5e43b';
import { getFilteredEntries } from './search-engine.js?v=8c5e43b';
import { getTranslation } from './translations.js?v=8c5e43b';

// Axis mapping and names live in categories.js (shared with the build
// scripts); re-exported here so existing imports keep working.
import { getTagCategory, CATEGORY_LABELS, categoryLabel, CATEGORY_PLAIN, categoryPlain, seasonName } from './categories.js?v=8c5e43b';
export { getTagCategory, CATEGORY_LABELS, categoryLabel, CATEGORY_PLAIN, categoryPlain, seasonName };

// Extract a short label from a long politics tag.
// "Body Politics & Corporeal Interventions" → "Corporeal Intervention"
function shortTagLabel(politicsTag = '') {
  // Categorise the whole tag string, exactly as getTagCategory() callers do
  // for colour — categorising only the first value could label a row with
  // one axis and colour it as another.
  // Plain name ("Changing the body"), like every other surface; the theory
  // name is kept on the row as a tooltip.
  return CATEGORY_PLAIN[getTagCategory(politicsTag)]?.title || politicsTag.split('|')[0].trim();
}

let _focusedRowIndex = 0;
let _currentPage = 1;
const PAGE_SIZE = 25;

// { col: 'year'|'designer'|'tag'|'season', dir: 'asc'|'desc' }
let _indexSort = { col: 'year', dir: 'desc' };
// Reference to archiveData for re-sorting without full re-render
let _lastArchiveData = null;

const SORT_COLS = {
  year:     { label: 'YEAR',             width: '70px'  },
  designer: { label: 'DESIGNER / BRAND', width: '200px' },
  tag:      { label: 'ANALYTICAL TAG',   width: '240px' },
  season:   { label: 'SEASON',           width: '140px' },
};

function sortEntries(entries, lang) {
  return [...entries].sort((a, b) => {
    const dir = _indexSort.dir === 'asc' ? 1 : -1;
    switch (_indexSort.col) {
      case 'designer':
        return dir * (a.tags?.brand || '').localeCompare(b.tags?.brand || '');
      case 'season':
        return dir * (a.season || '').localeCompare(b.season || '');
      case 'tag':
        return dir * (a.tags?.politics || '').localeCompare(b.tags?.politics || '');
      case 'year':
      default:
        return dir * ((a.year || 0) - (b.year || 0));
    }
  });
}

function buildPagination(totalPages) {
  const pages = [];
  for (let p = 1; p <= totalPages; p++) {
    if (totalPages <= 7 || p === 1 || p === totalPages || Math.abs(p - _currentPage) <= 1) {
      const isCurrent = p === _currentPage;
      pages.push(`<button type="button" class="idx-page-btn${isCurrent ? ' active' : ''}" data-page="${p}" aria-label="Page ${p}"${isCurrent ? ' aria-current="page"' : ''}>${p}</button>`);
    } else if (pages[pages.length - 1] !== '…') {
      pages.push('<span aria-hidden="true">…</span>');
    }
  }
  return `<nav class="idx-pagination" role="navigation" aria-label="Pagination">
    <button type="button" class="idx-page-btn" data-page="${_currentPage - 1}" aria-label="Previous page"${_currentPage <= 1 ? ' disabled aria-disabled="true"' : ''}>PREV</button>
    ${pages.join('')}
    <button type="button" class="idx-page-btn" data-page="${_currentPage + 1}" aria-label="Next page"${_currentPage >= totalPages ? ' disabled aria-disabled="true"' : ''}>NEXT</button>
  </nav>`;
}

function sortIndicator(col) {
  if (_indexSort.col !== col) return '<span class="sort-icon" aria-hidden="true">↕</span>';
  return `<span class="sort-icon active" aria-hidden="true">${_indexSort.dir === 'asc' ? '↑' : '↓'}</span>`;
}

function buildHeaderRow() {
  const cols = [
    { key: 'designer', label: 'DESIGNER / BRAND', width: '200px' },
    { key: 'year',     label: 'YEAR',        width: '70px'  },
    { key: 'season',   label: 'SEASON',      width: '140px' },
    { key: 'tag',      label: 'ANALYTICAL TAG', width: '240px' },
    { key: null,       label: 'PROVENANCE',  width: null    },
    { key: null,       label: 'STATUS',      width: '120px' },
  ];
  const colClass = { designer: 'idx-col-designer', year: 'idx-col-year', season: 'idx-col-season', tag: 'idx-col-tag', status: 'idx-col-status' };
  return cols.map(({ key, label, width }) => {
    const cls = colClass[key] || (label === 'STATUS' ? colClass.status : '');
    const c = cls ? ` class="${cls}"` : '';
    if (!key) return `<th scope="col"${c}>${label}</th>`;
    const active = _indexSort.col === key ? ' sort-active' : '';
    const ariaSort = _indexSort.col === key
      ? (_indexSort.dir === 'asc' ? 'ascending' : 'descending')
      : 'none';
    return `<th scope="col" class="sortable${active}${cls ? ' ' + cls : ''}" data-sort-col="${key}" aria-sort="${ariaSort}" tabindex="0" role="columnheader" aria-label="Sort by ${label}">${label} ${sortIndicator(key)}</th>`;
  }).join('');
}

function csvEscape(val) {
  const s = String(val ?? '').replace(/"/g, '""');
  return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s}"` : s;
}

function exportCsv(entries, lang) {
  const headers = ['ID', 'BRAND', 'YEAR', 'SEASON', 'ANALYTICAL_TAG', 'SUMMARY'];
  const rows = entries.map(e => [
    `N-${e.id.slice(0, 6).toUpperCase()}`,
    e.tags?.brand || '',
    e.year || '',
    e.season || '',
    e.tags?.politics || '',
    // The notes are not in database.js; the plain summary is, and reads better in a sheet.
    e.summary_plain || '',
  ].map(csvEscape).join(','));
  const blob = new Blob([headers.join(',') + '\n' + rows.join('\n')], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: 'lexicon-export.csv' }).click();
  URL.revokeObjectURL(url);
}

function exportBibtex(entries, lang) {
  const bib = entries.map(e => {
    const key = `${(e.tags?.brand || 'Unknown').replace(/\s+/g, '')}_${e.year || '0000'}`;
    const brand = e.tags?.brand || 'Unknown';
    const year = e.year || '';
    const season = e.season || '';
    const politics = e.tags?.politics || '';
    return `@misc{${key},\n  author = {${brand}},\n  title = {${season} Collection${politics ? ' — ' + politics : ''}},\n  year = {${year}},\n  howpublished = {THE LEXICON Archive}\n}`;
  }).join('\n\n');
  const blob = new Blob([bib], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: 'lexicon-export.bib' }).click();
  URL.revokeObjectURL(url);
}

export function renderIndexView(archiveData, resetPage = false) {
  const container = $('index-table-view');
  if (!container) return;
  _lastArchiveData = archiveData;
  if (resetPage) _currentPage = 1;

  const entries = getFilteredEntries(archiveData);
  const lang = AppState.language;

  const sortedEntries = sortEntries(entries, lang);

  if (sortedEntries.length === 0) {
    const hasActiveFilters = Object.values(AppState.filters || {}).some(Boolean) ||
                             AppState.searchQuery ||
                             (AppState.yearRange && (AppState.yearRange.min > 1980 || AppState.yearRange.max < 2025));
    container.innerHTML = `
      <div class="index-empty" role="status" aria-live="polite">
        <div class="index-empty-title">${getTranslation('null_set', lang)}</div>
        <div class="index-empty-desc">${getTranslation('null_set_desc', lang)}</div>
        ${hasActiveFilters ? `<button type="button" id="btn-clear-all-filters-index" class="index-empty-action focus-ring">${getTranslation('clear_all_filters', lang) || 'CLEAR ALL FILTERS'}</button>` : ''}
      </div>`;
    return;
  }

  // Paginate
  const totalFiltered = sortedEntries.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / PAGE_SIZE));
  _currentPage = Math.min(_currentPage, totalPages);
  const pageStart = (_currentPage - 1) * PAGE_SIZE;
  const pageEntries = sortedEntries.slice(pageStart, pageStart + PAGE_SIZE);

  const rows = pageEntries.map((entry, idx) => {
    const brand = entry.tags?.brand
      ? getTranslation(entry.tags.brand, lang)
      : getTranslation('brand_unknown', lang);
    const year = entry.year || '----';
    // "Spring/Summer", not "SS": newcomers don't know the shorthand.
    const season = seasonName(entry.season) || '—';
    // The show's own name ("No. 13"), not the full title, which repeats the
    // brand and year already in the row and was cut off mid-word at 30 chars.
    const title = entry.subtitle ? getTranslation(entry.subtitle, lang) : '';
    const politics = entry.tags?.politics || '';
    const tagCat = getTagCategory(politics);
    const tagLabel = shortTagLabel(politics);
    // The plain summary reads better than the opening of the provenance note.
    const provenance = entry.summary_plain
      ? excerpt(getTranslation(entry.summary_plain, lang), 110)
      : entry.notes?.provenance ? excerpt(getTranslation(entry.notes.provenance, lang), 80) : '—';
    const seasonLabel = title ? `${season} · "${title}"` : season;
    const focused = idx === _focusedRowIndex ? 'focused' : '';

    // STATUS: hotspot count + note completeness
    const hotspotCount = (entry.images || []).reduce((sum, img) => sum + (img?.hotspots?.length || 0), 0);
    const noteCount = (entry.note_keys || ['provenance', 'critique', 'strategy'].filter(k => entry.notes?.[k])).length;
    const statusParts = [];
    if (hotspotCount > 0) statusParts.push(`◉ ${hotspotCount} notes`);
    // Every entry has all three notes, so "✦ FULL" on every row said nothing.
    if (noteCount > 0 && noteCount < 3) statusParts.push(`${noteCount}/3 NOTES`);
    const statusClass = hotspotCount > 0 ? 'td-status cited' : 'td-status';
    const statusText = statusParts.length ? statusParts.join(' · ') : '● ARCHIVED';

    return `
      <tr class="${focused}"
          data-entry-id="${entry.id}"
          data-row-index="${idx}"
          tabindex="0"
          aria-label="Open entry: ${brand}, ${year}, ${tagLabel}">
        <td class="td-designer">${brand.toUpperCase()}</td>
        <td class="td-year">${year}</td>
        <td class="td-season">${seasonLabel.toUpperCase()}</td>
        <td><span class="td-tag ${tagCat}" title="${escapeHtml(categoryLabel(tagCat))}">${tagLabel.toUpperCase()}</span></td>
        <td class="td-prov">${provenance}</td>
        <td class="${statusClass}">${statusText}</td>
      </tr>`;
  }).join('');

  const total = archiveData.length;
  const filtered = totalFiltered;

  // Build active filter chips for index view header
  const activeFilterChips = Object.entries(AppState.filters)
    .filter(([, v]) => v)
    .flatMap(([key, val]) =>
      val.split('|').map(v => v.trim()).filter(Boolean).map(v => {
        // Shorten long politics tag values to category label
        const displayVal = key === 'politics' ? shortTagLabel(v).toUpperCase() : v.toUpperCase();
        return `<button type="button" class="idx-filter-chip focus-ring" data-type="${key}" data-val="${escapeHtml(v)}" aria-label="Remove filter ${key} ${escapeHtml(v)}">${key.toUpperCase()}: ${escapeHtml(displayVal)} ×</button>`;
      })
    ).join('');
  const searchChip = AppState.searchQuery
    ? `<button type="button" class="idx-filter-chip focus-ring" data-type="search" data-val="" aria-label="Clear search">${escapeHtml(AppState.searchQuery)} ×</button>`
    : '';
  const filterBar = (activeFilterChips || searchChip)
    ? `<div class="index-filter-bar">${searchChip}${activeFilterChips}</div>`
    : '';

  container.innerHTML = `
    ${filterBar}

    <table class="index-table" role="table" aria-label="Archive entries, text-only index view">
      <thead>
        <tr>${buildHeaderRow()}</tr>
      </thead>
      <tbody id="index-table-body">${rows}</tbody>
    </table>

    <div class="index-toolbar">
      <span class="index-showing">SHOWING ${pageStart + 1}–${Math.min(pageStart + PAGE_SIZE, filtered)} OF ${filtered} FILTERED / ${total} TOTAL</span>
      ${totalPages > 1 ? buildPagination(totalPages) : ''}
      <span class="index-export">
        <button type="button" class="idx-export-btn focus-ring" data-export="csv" aria-label="Export as CSV">EXPORT CSV</button>
        <span class="opacity-30" aria-hidden="true">·</span>
        <button type="button" class="idx-export-btn focus-ring" data-export="bibtex" aria-label="Export as BibTeX">BIBTEX</button>
      </span>
    </div>
    <div class="index-kbd-bar">
      <span class="index-mode-tag">INDEX</span>
      <span class="opacity-30" aria-hidden="true">·</span>
      <span><kbd>↑↓</kbd> NAVIGATE</span>
      <span>·</span>
      <span><kbd>⏎</kbd> OPEN</span>
      <span>·</span>
      <span><kbd>/</kbd> SEARCH</span>
      <span>·</span>
      <span><kbd>⌘K</kbd> COMMAND</span>
      <span>·</span>
      <span><kbd>V</kbd> VISUAL</span>
      <span>·</span>
      <span><kbd>S</kbd> SAVE</span>
      <span>·</span>
      <span><kbd>B</kbd> BOOKMARK</span>
      <span>·</span>
      <span><kbd>?</kbd> HELP</span>
    </div>`;

  // Bind row click and keyboard activation
  container.querySelectorAll('tbody tr').forEach((tr) => {
    const activate = () => { const id = tr.dataset.entryId; if (id) document.dispatchEvent(new CustomEvent('lexicon:navigate', { detail: { id, idx: 0 } })); };
    tr.addEventListener('click', activate);
    tr.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(); } });
  });

  // Bind index filter chip dismissal
  container.querySelectorAll('.idx-filter-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const type = chip.dataset.type;
      if (type === 'search') {
        AppState.searchQuery = '';
        const si = document.getElementById('search-input');
        if (si) si.value = '';
      } else {
        const removedVal = chip.dataset.val;
        const current = AppState.filters[type] || '';
        const remaining = current.split('|').map(s => s.trim()).filter(v => v && v !== removedVal);
        AppState.filters[type] = remaining.length ? remaining.join('|') : null;
      }
      renderIndexView(_lastArchiveData);
      document.dispatchEvent(new CustomEvent('lexicon-refresh'));
    });
  });

  // Bind pagination
  container.querySelectorAll('.idx-page-btn[data-page]').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = parseInt(btn.dataset.page);
      if (!isNaN(p) && p >= 1 && p <= totalPages && p !== _currentPage) {
        _currentPage = p;
        _focusedRowIndex = 0;
        renderIndexView(_lastArchiveData);
        container.scrollTo({ top: 0, behavior: scrollMotion() });
      }
    });
  });

  // Bind export buttons
  container.querySelectorAll('.idx-export-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.dataset.export === 'csv') exportCsv(sortedEntries, lang);
      else if (btn.dataset.export === 'bibtex') exportBibtex(sortedEntries, lang);
    });
  });

  // Bind sortable column headers
  container.querySelectorAll('th[data-sort-col]').forEach((th) => {
    const col = th.dataset.sortCol;
    const activate = () => {
      if (_indexSort.col === col) {
        _indexSort.dir = _indexSort.dir === 'desc' ? 'asc' : 'desc';
      } else {
        _indexSort.col = col;
        _indexSort.dir = col === 'year' ? 'desc' : 'asc';
      }
      renderIndexView(_lastArchiveData);
    };
    th.addEventListener('click', activate);
    th.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(); }
    });
  });
}

export function indexNavigateRow(direction) {
  const rows = document.querySelectorAll('#index-table-view tbody tr');
  if (rows.length === 0) return;
  _focusedRowIndex = Math.max(0, Math.min(rows.length - 1, _focusedRowIndex + direction));
  rows.forEach((tr, idx) => {
    tr.classList.toggle('focused', idx === _focusedRowIndex);
    if (idx === _focusedRowIndex) {
      tr.focus();
      tr.scrollIntoView({ block: 'nearest', behavior: scrollMotion() });
    }
  });
}

export function indexActivateRow() {
  const rows = document.querySelectorAll('#index-table-view tbody tr');
  const tr = rows[_focusedRowIndex];
  if (tr) {
    const id = tr.dataset.entryId;
    if (id) document.dispatchEvent(new CustomEvent('lexicon:navigate', { detail: { id, idx: 0 } }));
  }
}

// View mode persistence
const VIEW_MODE_KEY = 'lexicon.view-mode';

export function getViewMode() {
  try {
    return localStorage.getItem(VIEW_MODE_KEY) || 'visual';
  } catch (e) {
    return 'visual';
  }
}

export function setViewMode(mode) {
  try {
    localStorage.setItem(VIEW_MODE_KEY, mode);
  } catch (e) {}
  AppState.viewMode = mode;
  applyViewMode(mode);
}

export function applyViewMode(mode) {
  withViewTransition(() => {
    const gridView = $('grid-view');
    const indexView = $('index-table-view');
    const visualBtn = $('btn-mode-visual');
    const indexBtn = $('btn-mode-index');
    const imagePanel = $('image-panel');

    // Visual / Index is a choice between two ways of showing the archive
    // list. It used to ignore the Grid / Timeline choice: Visual always
    // un-hid the grid (so after a reload on the Timeline both were stacked,
    // the grid as a blank block above the years) and Index left the
    // Timeline showing underneath the table.
    const onTimelineOrFolders = AppState.currentView === 'timeline' || AppState.currentView === 'folders';
    if (mode === 'index') {
      if (gridView) gridView.classList.add('hidden');
      if (onTimelineOrFolders) {
        // The table replaces whichever list view was showing.
        $('timeline-view')?.classList.add('hidden');
        $('folders-view')?.classList.add('hidden');
        AppState.currentView = 'grid';
        $('btn-toggle-grid')?.classList.add('active');
        $('btn-toggle-timeline')?.classList.remove('active');
      }
      if (indexView) indexView.classList.remove('hidden');
      if (imagePanel) imagePanel.setAttribute('data-view-mode', 'index');
      if (visualBtn) { visualBtn.classList.remove('active'); visualBtn.setAttribute('aria-pressed', 'false'); }
      if (indexBtn) { indexBtn.classList.add('active'); indexBtn.setAttribute('aria-pressed', 'true'); }
    } else {
      if (gridView && !onTimelineOrFolders) gridView.classList.remove('hidden');
      if (indexView) indexView.classList.add('hidden');
      if (imagePanel) imagePanel.setAttribute('data-view-mode', 'visual');
      if (visualBtn) { visualBtn.classList.add('active'); visualBtn.setAttribute('aria-pressed', 'true'); }
      if (indexBtn) { indexBtn.classList.remove('active'); indexBtn.setAttribute('aria-pressed', 'false'); }
    }
  });
}
