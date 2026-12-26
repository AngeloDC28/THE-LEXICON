/**
 * ui-extras.js
 * Timeline matrix, filter chips, and metadata.
 */

import { $, resolveImgSrc, imgAttrs, webpSrc, thumbSrc, escapeHtml, BROKEN_ASSET } from './core-utils.js?v=b6f98659';
import { AppState, YEAR_BOUNDS, isYearFiltered } from './core-state.js?v=b6f98659';
import { getTranslation } from './translations.js?v=b6f98659';
import { invalidateSearchCache } from './search-engine.js?v=b6f98659';
import { safeCover } from './categories.js?v=b6f98659';

export function renderTimeline(archiveData, callbacks) {
  const container = $('timeline-matrix');
  if (!container) return;

  const years = {};
  archiveData.forEach(e => {
    if (!years[e.year]) years[e.year] = [];
    years[e.year].push(e);
  });

  const sortedYears = Object.keys(years).sort((a, b) => a - b);

  // Insert gap markers between non-consecutive years (bug 7.1b)
  const items = [];
  sortedYears.forEach((year, idx) => {
    if (idx > 0) {
      const gap = Number(year) - Number(sortedYears[idx - 1]) - 1;
      if (gap > 0) items.push({ type: 'gap', gap });
    }
    items.push({ type: 'year', year, entries: years[year] });
  });

  container.innerHTML = items.map(item => {
    if (item.type === 'gap') {
      return `<div class="flex-shrink-0 w-16 h-full flex flex-col items-center justify-center opacity-20 border-r border-black/10 dark:border-white/10">
        <div class="text-[7px] font-mono uppercase tracking-widest timeline-gap-label">· · · ${item.gap} ${item.gap === 1 ? 'yr' : 'yrs'} · · ·</div>
      </div>`;
    }
    const { year, entries } = item;
    return `
      <div class="flex-shrink-0 w-64 h-full border-r border-black/10 dark:border-white/10 flex flex-col p-4 bg-overlay/20 dark:bg-darkSurface/20">
        <div class="flex justify-between items-baseline mb-6 shrink-0">
          <h3 class="text-3xl font-bold font-mono tracking-tighter text-acid">${year}</h3>
          <span class="text-[8px] uppercase tracking-widest opacity-40">${entries.length} ${entries.length === 1 ? getTranslation('label_artifact_singular', AppState.language) : getTranslation('label_artifacts', AppState.language)}</span>
        </div>
        <div class="flex-1 overflow-y-auto space-y-4 pr-2 custom-scrollbar">
          ${entries.map((e, i) => `
            <div class="timeline-item group relative aspect-[3/4] overflow-hidden border border-black/5 dark:border-white/5 cursor-crosshair bg-black/5 dark:bg-white/5 opacity-0"
                 data-id="${e.id}" role="button" tabindex="0"
                 aria-label="${getTranslation(e.tags.brand, AppState.language)} ${e.year} — ${getTranslation(e.title, AppState.language)}"
                 data-delay="${Math.min(i * 0.1, 1.5)}">
              <picture>
                <source type="image/webp" srcset="${resolveImgSrc({src: thumbSrc(safeCover(e))})}">
                <img src="${resolveImgSrc(safeCover(e))}"${imgAttrs(safeCover(e))}
                     alt="${getTranslation(e.tags.brand, AppState.language)} ${e.year}"
                     class="w-full h-full object-cover group-hover:scale-105 transition-all duration-500 opacity-0"
                     loading="lazy" />
              </picture>
              <div class="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity p-3 flex flex-col justify-end">
                <p class="t-mono-xs text-white font-bold uppercase tracking-wider truncate">${getTranslation(e.tags.brand, AppState.language)}</p>
                <p class="text-[7px] text-white/60 uppercase truncate">${getTranslation(e.title, AppState.language)}</p>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }).join('');

  // Attach Listeners
  container.querySelectorAll('.timeline-item').forEach(el => {
    el.style.transitionDelay = `${el.dataset.delay}s`;
    const activate = () => { if (callbacks && callbacks.openDetail) callbacks.openDetail(el.dataset.id); };
    el.addEventListener('click', activate);
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(); } });
  });

  container.querySelectorAll('.timeline-item img').forEach(img => {
    img.addEventListener('load', () => {
      img.classList.add('loaded');
      img.closest('.timeline-item')?.classList.add('loaded');
    });
    img.addEventListener('error', () => {
      img.src = BROKEN_ASSET;
      img.classList.add('loaded', 'broken-asset');
      img.closest('.timeline-item')?.classList.add('loaded');
    }, { once: true });
  });
}

export function renderFilterChips(callbacks) {
  const container = $('filter-chips');
  if (!container) return;
  
  let chips = [];
  if (AppState.searchQuery) {
    chips.push({ label: `${getTranslation('search_prefix', AppState.language)}: ${AppState.searchQuery}`, type: 'search', value: '' });
  }

  const yr = AppState.yearRange || { ...YEAR_BOUNDS };
  if (isYearFiltered(yr)) {
    chips.push({ label: `YEAR: ${yr.min}–${yr.max}`, type: 'yearRange', value: '' });
  }

  Object.entries(AppState.filters).forEach(([type, val]) => {
    if (!val) return;
    const translatedType = getTranslation(`tax_${type}`, AppState.language);
    val.split('|').map(s => s.trim()).filter(Boolean).forEach(v => {
      const translatedVal = getTranslation(v, AppState.language);
      chips.push({ label: `${translatedType.toUpperCase()}: ${translatedVal}`, type, value: v });
    });
  });

  if (chips.length === 0) {
    // Nothing to say when nothing is filtered ("No active filters" was a
    // near-invisible 1.7:1 line that only added noise).
    container.innerHTML = '';
    return;
  }

  container.innerHTML = chips.map(c => `
    <button type="button" class="filter-chip focus-ring bg-black text-white dark:bg-white dark:text-black px-2 py-0.5 text-[8px] font-bold uppercase tracking-widest flex items-center gap-2 hover:opacity-80 transition-opacity"
            data-type="${c.type}" data-value="${escapeHtml(c.value)}"
            aria-label="Remove filter: ${escapeHtml(c.label)}">
      ${escapeHtml(c.label)}
      <span aria-hidden="true" class="opacity-50">✕</span>
    </button>
  `).join('');

  container.querySelectorAll('.filter-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      const type = btn.dataset.type;
      if (type === 'search') {
        AppState.searchQuery = '';
        if ($('search-input')) $('search-input').value = '';
      } else if (type === 'yearRange') {
        AppState.yearRange = { ...YEAR_BOUNDS };
        invalidateSearchCache();
      } else {
        const removedVal = btn.dataset.value;
        const current = AppState.filters[type] || '';
        const remaining = current.split('|').map(s => s.trim()).filter(v => v && v !== removedVal);
        AppState.filters[type] = remaining.length ? remaining.join('|') : null;
      }
      // switchView('grid') already calls callbacks.onUpdate → refreshUI(),
      // so no separate lexicon-refresh dispatch is needed. Removing it
      // eliminates a double-refresh on every chip click.
      if (callbacks && callbacks.switchView) callbacks.switchView('grid');
    });
  });
}

export function updateMetaForEntry(entry) {
  if (!entry) return;
  const title = `${entry.tags.brand} ${entry.year} — THE LEXICON`;
  document.title = title;

  // OG Tags
  const ogTitle = document.querySelector('meta[property="og:title"]');
  if (ogTitle) ogTitle.content = title;

  const ogDesc = document.querySelector('meta[property="og:description"]');
  if (ogDesc) ogDesc.content = entry.summary_plain || `${entry.tags.brand} (${entry.year}), explained.`;
  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc && entry.summary_plain) metaDesc.content = entry.summary_plain;

  // Never a look with a content note as the preview image.
  const cover = (entry.images || []).find(im => !im.content_note) || null;
  const ogImg = document.querySelector('meta[property="og:image"]');
  if (ogImg && cover) ogImg.content = resolveImgSrc(cover);

  // Twitter Tags
  const twTitle = document.querySelector('meta[name="twitter:title"]');
  if (twTitle) twTitle.content = title;

  const twImg = document.querySelector('meta[name="twitter:image"]');
  if (twImg && cover) twImg.content = resolveImgSrc(cover);
}

export function resetMeta() {
  document.title = 'THE LEXICON';
  const ogTitle = document.querySelector('meta[property="og:title"]');
  if (ogTitle) ogTitle.content = 'THE LEXICON';
}

export function extractAccentColor(imgEl) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1; canvas.height = 1;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(imgEl, 0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    const glow = $('accent-glow');
    if (glow) glow.style.boxShadow = `inset 0 0 120px 40px rgba(${r},${g},${b},0.3)`;
  } catch(e) { /* CORS */ }
}
