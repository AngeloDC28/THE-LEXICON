/**
 * app.js
 * Entry point for THE LEXICON.
 * Orchestrates module initialization and global event delegation.
 */

// archiveData is populated asynchronously by loadArchiveData() below.
// All module-level callbacks close over this binding by reference, so they
// receive the live value once DOMContentLoaded resolves it.
let archiveData = [];

const FOCUSABLE_SELECTORS = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
import { imageDimensions } from './modules/image-dimensions.js?v=de38bd12';
// Must load before the popstate listener below: phone Back closes an open sheet first.
import './modules/sheet-history.js?v=b082dfc';
import { $, $$, debounce, initCustomCursor, showToast, resolveImgSrc, setImageDimensions, webpSrc, thumbSrc, escapeHtml, excerpt, entrySummary, seasonLong, shortBrand, pageScroller, scrollMotion, focusRegion, viewportAtLeast, imgColor, smallSrc, imgAttrs, applyPlaceholders } from './modules/core-utils.js?v=de38bd12';
setImageDimensions(imageDimensions);
import { AppState, emptyFilters, FILTER_KEYS, YEAR_BOUNDS, setYearBounds, isYearFiltered } from './modules/core-state.js?v=de38bd12';
import { renderTaxonomyGrid, renderTaxonomySub, getFilteredEntries, setActiveTaxonomy, invalidateSearchCache } from './modules/search-engine.js?v=de38bd12';
import { renderImageGrid, renderEntryList, renderFeaturedStrip } from './modules/render-grid.js?v=de38bd12';
import { openDetail, closeDetail, navigateEntry, updateStatusBar } from './modules/render-detail.js?v=de38bd12';
import { initHotspotInteractions, cleanupHotspots, toggleMobileHotspots } from './modules/hotspots.js?v=de38bd12';
// sticky-notes module reserved for future use; previous exports were dead.
import { switchView } from './modules/navigation.js?v=de38bd12';
import { openConnectionMatrix, closeConnectionMatrix } from './modules/connection-matrix.js?v=de38bd12';
import { initHeaderTypewriter } from './modules/telemetry.js?v=de38bd12';
import { initAuth, toggleAuth, sendSignInLink, signOut, createArchivalFolder, saveToFolder, deleteAccount, currentUser, fetchArchivalFolders, requireAuth } from './modules/auth.js?v=de38bd12';
import { addRecentlyViewed, toggleBookmark, isBookmarked, getBookmarks, getSavedSearches, saveSearch, deleteSavedSearch } from './modules/storage.js?v=de38bd12';
import { toggleCmdPalette, handleCmdKeydown, renderCmdResults } from './modules/command-palette.js?v=de38bd12';
import { renderTimeline, renderFilterChips, updateMetaForEntry, resetMeta, extractAccentColor } from './modules/ui-extras.js?v=de38bd12';
import { getTranslation, supportedLanguages, loadLanguage, translations } from './modules/translations.js?v=de38bd12';
import { translate as domTranslate, restoreAll as domRestore, ALL_LANGS, GOOGLE_LANG } from './modules/dom-translator.js?v=de38bd12';
import { renderIndexView, setViewMode, getViewMode, applyViewMode, indexNavigateRow, indexActivateRow, getTagCategory, categoryLabel, categoryPlain, CATEGORY_PLAIN } from './modules/render-index-view.js?v=de38bd12';
import { renderGlossaryModal } from './modules/glossary.js?v=de38bd12';
import { loadFullEntry, isFullEntry, loadSearchText, searchTextLoaded } from './modules/entry-data.js?v=de38bd12';
import { pickHeroEntries } from './modules/hero-picks.js?v=de38bd12';
import { safeCover } from './modules/categories.js?v=de38bd12';

const INTRO_DISMISSED_KEY = 'lexicon-intro-dismissed-v2';

// --- Shared Callbacks ---
const callbacks = {
  openDetail: (id, idx = 0) => openDetail(id, idx, archiveData, callbacks),
  closeDetail: () => closeDetail(callbacks, archiveData),
  navigateEntry: (dir) => navigateEntry(dir, archiveData, callbacks),
  showToast: showToast,
  renderFolders: () => renderFoldersView(),
  // Two separate jobs that used to be one callback. auth.js calls
  // renderFolderOptions after every folder fetch (including the one on page
  // load) purely to refresh the list; only an explicit save intent should
  // open the dialog.
  renderFolderOptions: () => renderSaveFolderModal(),
  openSaveFolder: (entryId) => openSaveFolderModal(entryId),
  updateBookmarkUI: (id) => {
    const btn = $('btn-bookmark-entry');
    const saved = isBookmarked(id);
    if (btn && id === AppState.selectedEntryId) {
      btn.style.opacity = saved ? '1' : '0.4';
      btn.setAttribute('aria-pressed', String(saved));
    }
    // The bookmark list lives in localStorage, outside the search cache
    // key — without this the "Saved" view kept showing an entry after it
    // was un-bookmarked.
    invalidateSearchCache();
    if (AppState.bookmarksOnly) refreshContent();
  },
  closeModal: (id) => {
    const modal = $(id + '-modal');
    if (modal) { modal.classList.add('hidden'); restoreFocus(); }
  },
  addRecentlyViewed: (id) => addRecentlyViewed(id, archiveData, callbacks),
  updateMetaForEntry: updateMetaForEntry,
  extractAccentColor: extractAccentColor,
  resetMeta: resetMeta,
  switchView: (view) => switchView(view, callbacks),
  onUpdate: () => refreshUI()
};

// ── Data loading ─────────────────────────────────────────────────────────────
/**
 * Loads archiveData from the static database.js (generated by preflight from
 * content/entries/). Entries are static; the Neon backend stores only user
 * email + folders (data minimisation), never entry content.
 */
async function loadArchiveData() {
  const { archiveData: staticData } = await import('../database.js?v=de38bd12');
  archiveData = staticData;
  setYearBounds(archiveData);
  for (const id of ['mbs-year-min', 'mbs-year-max']) {
    const el = document.getElementById(id);
    if (el) { el.min = YEAR_BOUNDS.min; el.max = YEAR_BOUNDS.max; }
  }
  const bounds = document.querySelectorAll('.mbs-range-bounds span');
  if (bounds.length === 2) { bounds[0].textContent = YEAR_BOUNDS.min; bounds[1].textContent = YEAR_BOUNDS.max; }
  console.log(`[LEXICON] Loaded ${archiveData.length} entries from database.js.`);
}

// --- Initialization ---
// popstate handles browser back/forward for both /entry/ path and hash navigation
window.addEventListener('popstate', handleRouting);
// Decoupled navigation: other modules dispatch this event instead of mutating location.hash
document.addEventListener('lexicon:navigate', (e) => {
  const { id, idx = 0 } = e.detail || {};
  if (id) openDetail(id, idx, archiveData, callbacks);
});
document.addEventListener('lexicon:entry-nav', (e) => {
  const { dir } = e.detail || {};
  if (dir) navigateEntry(dir, archiveData, callbacks, true);
});
document.addEventListener('lexicon:close-detail', () => {
  closeDetail(callbacks, archiveData);
  syncHashFromState();
});
document.addEventListener('DOMContentLoaded', async () => {
  // ?lang=<code> URL param lets users escape a stuck language (e.g. ?lang=en)
  try {
    const _urlLang = new URLSearchParams(window.location.search).get('lang');
    // Only accept codes the language menu actually offers — an arbitrary
    // value used to be persisted and sent to the translator on every load.
    if (_urlLang && ALL_LANGS.some(l => l.code === _urlLang)) {
      AppState.language = _urlLang;
      localStorage.setItem('lexicon-lang', _urlLang);
      // Strip ?lang= from URL so it doesn't linger
      const _clean = window.location.pathname + window.location.hash;
      history.replaceState(null, '', _clean);
    }
  } catch(e) {}

  // FIX-5: Bind UI events immediately so buttons work even if init throws
  setupEventListeners();
  setupAccessibleNavigation();
  try {
  // Resolve archive data before any rendering (static database.js)
  // The chosen language's strings (js/i18n/<lang>.json) load alongside the
  // data, so the first render is already in that language.
  await Promise.all([loadArchiveData(), loadLanguage(AppState.language)]);
  if (!archiveData || archiveData.length === 0) return;

  // Initial State — folders are populated by auth hydration; start empty (not a Promise)
  AppState.archivalFolders = [];

  // Systems — gate cursor on pointer devices only (skip on mobile/touch)
  if (window.matchMedia('(pointer: fine)').matches) {
    initCustomCursor();
  }
  initHeaderTypewriter(archiveData);
  // Hotspot interactions are deferred until first detail view open (Phase 3 perf trim)
  let _hotspotsInitialized = false;
  document.addEventListener('lexicon-detail-opened', () => {
    if (!_hotspotsInitialized) {
      initHotspotInteractions(archiveData);
      _hotspotsInitialized = true;
    }
  }, { once: true });
  initAuth(callbacks);

  // Phase 1/2: Restore view mode preference (visual | index) from localStorage
  applyViewMode(getViewMode());

  // Replay pending entry route now that data is loaded (fixes direct-link cold boot)
  if (_pendingEntryRoute) {
    const { id, idx } = _pendingEntryRoute;
    _pendingEntryRoute = null;
    const entry = archiveData.find(e => e.id === id);
    if (entry) {
      switchView('grid', callbacks);
      openDetail(id, idx, archiveData, callbacks);
    } else {
      history.replaceState(null, '', '/');
      switchView('grid', callbacks);
      showToast(getTranslation('entry_not_found', AppState.language) || 'Entry not found — returning to archive');
    }
  } else {
    // Only run full routing if no pending entry was replayed
    handleRouting();
  }

  // Detect if we're in an entry deep-link boot — skip heavy landing renders
  const _isEntryDeepLink = !!AppState.selectedEntryId || !!window.__LEXICON_BOOT_ENTRY__;

  // Orientation Panel Logic — run BEFORE renderHero so the hero only reveals
  // sections that should be visible on this visit. Eliminates the flash of
  // landing content for returning users and the mobile auto-dismiss case.
  // The intro used to be auto-dismissed (permanently) on phones, so a
  // newcomer on mobile never saw what the site is. Phones now get the intro
  // too, in a compact form (index.css, max-width 767px). The key was renamed
  // so visitors who were auto-dismissed under the old rule see it once.
  var dismissed;
  try { dismissed = localStorage.getItem(INTRO_DISMISSED_KEY); } catch(e) {}
  if (dismissed) {
    const op = $('orientation-panel');
    if (op) op.classList.add('hidden');
    const how = $('how-it-works');
    const featHead = $('featured-strip-head');
    const whoEl = $('who-section');
    if (how) how.style.display = 'none';
    if (featHead) featHead.style.display = 'none';
    if (whoEl) whoEl.style.display = 'none';
    const axesEl = $('axes-browse');
    if (axesEl) axesEl.style.display = 'none';
    const eowEl = $('entry-of-week');
    if (eowEl) eowEl.style.display = 'none';
    const nexusTEl = $('nexus-teaser');
    if (nexusTEl) nexusTEl.style.display = 'none';
    $('featured-strip')?.classList.add('hidden');
  }

  // Initial Render — for entry deep links, skip the full grid/taxonomy render
  // since the detail view is the target. Defer grid rendering to idle time.
  if (_isEntryDeepLink) {
    // Chrome/taxonomy/status bar only — the detail view is already open
    refreshChrome();
    updateStatusBar(archiveData);
  } else {
    refreshUI();
    renderHero(archiveData);
  }
  syncMobileSheetChips();

  // Restore DOM translation if a non-English language was saved
  if (AppState.language && AppState.language !== 'en') {
    const googleCode = GOOGLE_LANG[AppState.language] || AppState.language;
    domTranslate(googleCode, ownStrings(AppState.language));
  }

  // Shorten search placeholder on mobile — full query syntax hint overflows at 375px
  if (!viewportAtLeast(768)) {
    const si = $('search-input');
    if (si) si.placeholder = 'Search archive...';
  }

  // Boot overlay is already hidden by inline script — nothing to do here
  $('boot-overlay')?.classList.add('hidden');

  // Deferred grid render: if we entered via a deep link, render the grid
  // in the background so it's ready when the user closes the entry view.
  if (_isEntryDeepLink) {
    requestAnimationFrame(() => {
      refreshUI();
      if (!dismissed) renderHero(archiveData);
    });
  }

  // Search inside notes needs data/search.json (~150KB compressed). Fetch it
  // only for readers who search: as soon as the search box gets focus (it
  // usually lands before the first word is typed). A search in the URL is
  // handled in applyStateFromQuery.
  $('search-input')?.addEventListener('focus', ensureSearchText, { once: true });
    } catch(e) { console.error('LEXICON_BOOT_ERROR:', e); }
});

// ─── Service Worker ──────────────────────────────────────────────────
if ('serviceWorker' in navigator) {
  // A page that already has a controller is a returning visit; only then
  // does an activating worker mean "there is a newer version". On a first
  // ever visit the worker installs and activates too, and announcing that
  // as an update told brand-new visitors to reload.
  const hadControllerAtLoad = !!navigator.serviceWorker.controller;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
  // Listen for version update notifications from sw.js
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data?.type === 'SW_UPDATED' && hadControllerAtLoad) {
      showToast('New version available — reload for the latest update');
    }
  });
}

// ─────────────────────────────────────────────────────────────────────
// REFRESH PIPELINE
// Split into three layers so hot paths (search keystroke, sort cycle,
// filter chip toggle) don't re-render invariant chrome:
//
//   refreshChrome()   button labels + modal bodies + sort label — only
//                     changes on language switch or auth state change.
//                     Rebuilds 5 modal innerHTMLs, so keep it off hot paths.
//
//   refreshTaxonomy() #taxonomy-grid + #taxonomy-sub — fires when the
//                     active category or applied filter changes.
//
//   refreshContent()  grid view + entry list + filter chips + status bar
//                     — fires on search / sort / filter / folder mutation.
//
//   refreshUI()       calls all three; safe fallback for any caller that
//                     doesn't know which subset it actually changed.
// ─────────────────────────────────────────────────────────────────────

function refreshChrome() {
  const lang = AppState.language;
  const t = (key) => getTranslation(key, lang);

  // --- Header ---
  const btnAuth = $('btn-auth-toggle');
  const btnAuthMobile = $('btn-auth-toggle-mobile');
  const authText = currentUser ? t('nav_signout') : t('nav_signin');
  if (btnAuth) btnAuth.textContent = authText.toUpperCase();
  if (btnAuthMobile) btnAuthMobile.textContent = authText.toUpperCase();

  const btnAbout = $('btn-about');
  const btnAboutMobile = $('btn-about-mobile');
  if (btnAbout) btnAbout.textContent = t('nav_about').toUpperCase();
  if (btnAboutMobile) btnAboutMobile.textContent = t('nav_about_mobile').toUpperCase();

  const btnContact = $('btn-contact');
  const btnContactMobile = $('btn-contact-mobile');
  if (btnContact) btnContact.textContent = t('nav_contact').toUpperCase();
  if (btnContactMobile) btnContactMobile.textContent = t('nav_contact_mobile').toUpperCase();

  const btnLangLabel = $('btn-lang-toggle-label');
  const btnLangMobile = $('btn-lang-toggle-mobile');
  if (btnLangLabel) btnLangLabel.textContent = lang.toUpperCase() + ' ▾';
  if (btnLangMobile) btnLangMobile.textContent = (t('nav_language') + ': ' + lang.toUpperCase()).toUpperCase();
  renderLangDropdown();

  const btnTheme = $('btn-theme-toggle');
  const btnThemeMobile = $('btn-theme-toggle-mobile');
  const isDark = document.documentElement.classList.contains('dark');
  const themeText = isDark ? t('nav_theme_dark') : t('nav_theme_light');
  if (btnTheme) btnTheme.textContent = themeText.toUpperCase();
  if (btnThemeMobile) btnThemeMobile.textContent = t('nav_theme_mobile').toUpperCase();

  const btnFoldersMobile = $('btn-folders-toggle-mobile');
  if (btnFoldersMobile) btnFoldersMobile.textContent = t('nav_folders_mobile').toUpperCase();

  // Telemetry text is owned by initHeaderTypewriter — overwriting it
  // every keystroke/filter change made the typewriter flicker. The
  // typewriter handles language switches on its own next tick.

  // --- Index Panel ---
  const indexTitle = $('index-panel-title');
  if (indexTitle) indexTitle.textContent = t('index_title');

  const btnBookmarks = $('btn-show-bookmarks');
  if (btnBookmarks) btnBookmarks.textContent = t('index_saved');

  const recentTitle = $('recent-title-label');
  if (recentTitle) recentTitle.textContent = t('index_recent');

  const searchInput = $('search-input');
  if (searchInput) {
    // Mobile gets a shorter placeholder so it doesn't truncate behind
    // the CLEAR button — the full prompt only fits on desktop.
    const fullPh  = t('search_placeholder');
    const shortPh = t('search_placeholder_short') || 'Search archive…';
    searchInput.placeholder = !viewportAtLeast(768) ? shortPh : fullPh;
  }

  const btnClearDir = $('btn-clear-directory');
  if (btnClearDir) btnClearDir.textContent = t('search_clear');

  const btnSaveSearch = $('btn-save-search');
  if (btnSaveSearch) btnSaveSearch.textContent = t('search_save');

  // Cookie banner buttons — hardcoded HTML so they need explicit JS translation
  const cookiePairs = [
    ['btn-accept-cookies', 'btn_cookie_accept'],
    ['btn-reject-cookies', 'btn_cookie_reject'],
    ['btn-privacy-link',   'btn_cookie_privacy'],
    ['btn-terms-link',     'btn_cookie_terms'],
  ];
  cookiePairs.forEach(([id, key]) => {
    const el = $(id);
    if (el) el.textContent = t(key);
  });

  // --- Status Ribbon labels (Brand/Year/Season/Entry sub-labels) ---
  const statusLabels = {
    'status-brand-label':  'status_brand',
    'status-year-label':   'status_year',
    'status-season-label': 'status_season',
    'status-entry-label':  'status_entry'
  };
  Object.entries(statusLabels).forEach(([id, key]) => {
    const el = $(id);
    if (el) el.textContent = t(key);
  });

  // --- View switcher ---
  const btnGrid     = $('btn-toggle-grid');
  const btnTimeline = $('btn-toggle-timeline');
  if (btnGrid)     btnGrid.textContent     = t('label_grid_view');
  if (btnTimeline) btnTimeline.textContent = t('label_timeline');

  // --- Orientation panel (hero layout) — text is baked into HTML; no dynamic i18n needed here ---
  const btnDismissOri = $('btn-dismiss-orientation');
  if (btnDismissOri) btnDismissOri.textContent = t('orientation_proceed') || 'Start exploring →';

  // --- Active Entry Detail ---
  const btnSaveFolder       = $('btn-save-to-folder');
  if (btnSaveFolder) btnSaveFolder.textContent = t('btn_save_folder');
  // Mobile action-bar buttons use icon + short label structure. Target
  // only the .btn-label-mobile child so the icon span is preserved and
  // the short label doesn't wrap at 65px column width.
  const setMobileLabel = (btnId, shortKey) => {
    const span = document.querySelector('#' + btnId + ' .btn-label-mobile');
    if (span) span.textContent = t(shortKey);
  };
  setMobileLabel('btn-save-folder-mobile',     'btn_save_mobile');
  setMobileLabel('btn-notes-mobile',           'btn_notes_mobile');
  setMobileLabel('btn-toggle-hotspots-mobile', 'btn_hotspots_mobile_short');
  setMobileLabel('btn-nexus-mobile',           'btn_nexus_mobile');
  setMobileLabel('btn-back-grid-mobile',       'btn_back_mobile');

  const btnNexus = $('btn-open-matrix');
  if (btnNexus) btnNexus.textContent = t('btn_view_nexus');

  const btnCopyLink = $('btn-copy-link');
  if (btnCopyLink) btnCopyLink.textContent = t('btn_copy_link');

  const btnCite = $('btn-cite-entry');
  if (btnCite) btnCite.textContent = t('btn_cite_entry');
  const citeTitle = $('cite-modal-title');
  if (citeTitle) citeTitle.textContent = t('cite_modal_title');
  const citeSub = $('cite-modal-subtitle');
  if (citeSub) citeSub.textContent = t('cite_modal_subtitle');
  const citeChicago = $('cite-chicago-label');
  if (citeChicago) citeChicago.textContent = t('cite_chicago_label');
  const citeBibtex = $('cite-bibtex-label');
  if (citeBibtex) citeBibtex.textContent = t('cite_bibtex_label');
  const citeUrl = $('cite-url-label');
  if (citeUrl) citeUrl.textContent = t('cite_url_label');
  document.querySelectorAll('.cite-copy-btn').forEach(b => {
    if (!b.classList.contains('btn-copied')) b.textContent = t('cite_copy');
  });

  const btnBackGrid = $('btn-back-grid');
  if (btnBackGrid) btnBackGrid.textContent = t('btn_back_grid');

  const btnFullscreen = $('btn-fullscreen-toggle');
  if (btnFullscreen) btnFullscreen.textContent = '[ ' + t('btn_fullscreen') + ' ]';

  const payloadLabel = $$('#analytical-payload .node-label')[0];
  if (payloadLabel) payloadLabel.textContent = '[ ' + t('label_analysis') + ' ]';

  // --- Mobile detail actions ---
  // (btn-toggle-hotspots-mobile label handled by setMobileLabel above — DON'T
  // overwrite the whole textContent here, that destroys the icon+label structure.)

  // --- Technical specs label ---
  const techSpecsLabel = $('tech-specs-title');
  if (techSpecsLabel) techSpecsLabel.textContent = t('tech_specs');

  // --- Related entries label ---
  const relatedLabel = $('related-entries-title');
  if (relatedLabel) relatedLabel.textContent = t('related_artifacts');



  // --- Folders View ---
  const folderTitle = $$('#folders-view h1')[0];
  if (folderTitle) folderTitle.textContent = t('folders_title');

  const btnExport = $('btn-export-all-folders');
  if (btnExport) btnExport.textContent = t('folders_export');

  const folderCount = $('folders-count');
  if (folderCount) folderCount.textContent = `${AppState.archivalFolders.length} ${t('folders_initialized')}`;

  const btnClearFolderFilter = $('btn-clear-folder-filter');
  if (btnClearFolderFilter) btnClearFolderFilter.textContent = t('btn_clear_filter');

  // --- Modals ---
  const bootText = $('boot-text');
  if (bootText) bootText.textContent = t('loading');

  const cookieText = $('cookie-notice-text');
  if (cookieText) cookieText.textContent = t('cookie_notice');

  // Auth Modal
  const authTitle = $$('#auth-modal h2')[0];
  if (authTitle) authTitle.textContent = t('modal_terminal_access');

  const authDesc = $$('#auth-form-container p')[0];
  if (authDesc) authDesc.textContent = t('modal_auth_desc');

  const btnSubmitAuth = $('btn-submit-auth');
  if (btnSubmitAuth) btnSubmitAuth.textContent = t('modal_auth_transmit');

  // Save to Folder Modal
  const saveFolderTitle = $$('#save-folder-modal h2')[0];
  if (saveFolderTitle) saveFolderTitle.textContent = t('btn_save_folder');

  const newFolderLabel = $$('#save-folder-modal label')[0];
  if (newFolderLabel) newFolderLabel.textContent = t('btn_initialize').replace('[ ', '').replace(' ]', '');

  const btnInitialize = $('btn-create-folder');
  if (btnInitialize) btnInitialize.textContent = t('btn_initialize');

  // About Modal
  const aboutTitle = $('about-modal-title');
  if (aboutTitle) aboutTitle.textContent = t('modal_about_title');

  // (The About text comes from js/modules/about-content.js: fillAboutModal.)

  // Contact Modal
  const contactTitle = $('contact-modal-title');
  if (contactTitle) contactTitle.textContent = t('modal_contact_title');

  const contactBody = $('contact-modal-body');
  if (contactBody) {
    const v = t('modal_contact_body');
    contactBody.innerHTML = (Array.isArray(v) ? v : [v]).map(p => `<p>${p}</p>`).join('');
  }

  // Legal Modals
  const privacyTitle = $('privacy-modal-title');
  if (privacyTitle) privacyTitle.textContent = t('legal_privacy_title');

  const privacyBody = $('privacy-modal-body');
  if (privacyBody) {
    const v = t('legal_privacy_body');
    privacyBody.innerHTML = (Array.isArray(v) ? v : [v]).map(p => `<p>${p}</p>`).join('');
  }

  const termsTitle = $('terms-modal-title');
  if (termsTitle) termsTitle.textContent = t('legal_terms_title');

  const termsBody = $('terms-modal-body');
  if (termsBody) {
    const v = t('legal_terms_body');
    termsBody.innerHTML = (Array.isArray(v) ? v : [v]).map(p => `<p>${p}</p>`).join('');
  }

  // --- Sort menu and Surprise me labels
  refreshSortLabel();

  // --- ARIA attribute translations (static HTML elements) ---
  // These are not picked up by the DOM text-node translator, so we
  // update them explicitly on every language change via refreshChrome().
  const ariaAttrs = [
    ['search-input',         'aria-label', 'aria_search'],
    ['btn-clear-directory',  'aria-label', 'aria_clear_search'],
    ['btn-theme-toggle',     'aria-label', 'aria_toggle_theme'],
    ['btn-hamburger',        'aria-label', 'aria_toggle_menu'],
    ['btn-mobile-filter',    'aria-label', 'aria_open_filters'],
    ['btn-mobile-filter-close', 'aria-label', 'aria_close_filters'],
    ['btn-mode-visual',      'aria-label', 'aria_mode_visual'],
    ['btn-mode-index',       'aria-label', 'aria_mode_index'],
  ];
  ariaAttrs.forEach(([id, attr, key]) => {
    const el = $(id);
    if (el) el.setAttribute(attr, t(key));
  });
}

function refreshTaxonomy() {
  const lang = AppState.language;
  const taxHeading = $('taxonomy-heading');
  if (taxHeading) taxHeading.textContent = getTranslation('taxonomy_heading', lang) || 'Categories';
  renderTaxonomyGrid();
  renderTaxonomySub(callbacks, archiveData);
}

const SORT_LABEL_KEYS = {
  'default': 'sort_editor', 'year-desc': 'sort_year_desc', 'year-asc': 'sort_year_asc',
  'added-desc': 'sort_added_desc', 'added-asc': 'sort_added_asc',
  'brand-az': 'sort_brand_az', 'brand-za': 'sort_brand_za',
};
function refreshSortLabel() {
  const lang = AppState.language;
  const t = (key) => getTranslation(key, lang);
  for (const sel of [$('sort-select'), $('mbs-sort-select')]) {
    if (!sel) continue;
    for (const opt of sel.options) if (SORT_LABEL_KEYS[opt.value]) opt.textContent = t(SORT_LABEL_KEYS[opt.value]);
    for (const g of sel.querySelectorAll('optgroup[data-i18n-group]')) g.label = t(g.dataset.i18nGroup);
    if (sel.id === 'sort-select') sel.setAttribute('aria-label', t('sort_aria'));
    sel.value = SORT_LABEL_KEYS[AppState.sortMode] ? AppState.sortMode : 'added-desc';
  }
  const lbl = $('sort-select-label');
  if (lbl) lbl.textContent = `${t('sort_label')}:`;
  for (const sur of [$('btn-surprise'), $('btn-mbs-surprise')]) {
    if (!sur) continue;
    sur.setAttribute('aria-label', t('surprise_aria'));
    sur.title = t('surprise_aria');
    const txt = sur.querySelector('span:last-child');
    if (txt) txt.textContent = t('surprise_me');
  }
}

function refreshContent() {
  syncHashFromState();
  refreshSortLabel();
  const filtered = getFilteredEntries(archiveData);
  renderEntryList(archiveData, callbacks);

  if (AppState.currentView === 'grid') {
    renderImageGrid(archiveData, callbacks);
    renderFeaturedStrip(archiveData);
    // Phase 2: also render the Brutalist Index View (toggled by V/I)
    // resetPage=true so filter changes always go back to page 1
    renderIndexView(archiveData, true);
  } else if (AppState.currentView === 'timeline') {
    renderTimeline(filtered, callbacks);
  } else if (AppState.currentView === 'folders') {
    if (callbacks.renderFolders) callbacks.renderFolders();
  }

  renderFilterChips(callbacks);
  updateStatusBar(archiveData);

  // Update filtered result count badge in the filter chip bar
  const countEl = $('filter-result-count');
  const filteredEntries = getFilteredEntries(archiveData);
  if (countEl) {
    const hasFilter = filteredEntries.length !== archiveData.length;
    countEl.textContent = hasFilter ? `${filteredEntries.length} / ${archiveData.length} ENTRIES` : '';
    countEl.classList.toggle('hidden', !hasFilter);
  }

  // Announce result count to screen readers when filters are active
  const announcer = $('aria-announcer');
  if (announcer) {
    const hasActiveFilter = filteredEntries.length !== archiveData.length
      || Object.values(AppState.filters).some(Boolean)
      || AppState.searchQuery;
    announcer.textContent = hasActiveFilter
      ? `${filteredEntries.length} entries shown`
      : '';
  }

  // Saved-search bar: show "Save" when there's something to save
  updateSaveSearchBar();
}

// ── SAVED SEARCHES (local-only — see storage.js) ──
function captureSearchState() {
  return {
    searchQuery: AppState.searchQuery || '',
    filters: { ...AppState.filters },
    analyticalCat: AppState.analyticalCat || null,
    yearRange: { ...(AppState.yearRange || { ...YEAR_BOUNDS }) },
    sortMode: AppState.sortMode || 'default',
    bookmarksOnly: !!AppState.bookmarksOnly,
  };
}

function isSearchActive(s) {
  return !!(s.searchQuery
    || s.analyticalCat
    || s.bookmarksOnly
    || Object.values(s.filters).some(Boolean)
    || isYearFiltered(s.yearRange));
}

function buildSearchName(s) {
  const parts = [];
  if (s.searchQuery) parts.push(`"${s.searchQuery}"`);
  if (s.analyticalCat) parts.push(s.analyticalCat);
  for (const v of Object.values(s.filters)) {
    if (v) v.split('|').filter(Boolean).forEach(x => parts.push(getTranslation(x, AppState.language)));
  }
  if (s.bookmarksOnly) parts.push('saved');
  if (isYearFiltered(s.yearRange)) parts.push(`${s.yearRange.min}–${s.yearRange.max}`);
  const name = parts.slice(0, 3).join(' · ');
  return name.length > 42 ? name.slice(0, 41) + '…' : (name || 'Custom search');
}

function applySearchState(s) {
  AppState.searchQuery   = s.searchQuery || '';
  AppState.filters       = { ...emptyFilters(), ...(s.filters || {}) };
  AppState.analyticalCat = s.analyticalCat || null;
  AppState.yearRange     = { ...(s.yearRange || { ...YEAR_BOUNDS }) };
  AppState.sortMode      = s.sortMode || 'default';
  AppState.bookmarksOnly = !!s.bookmarksOnly;
  AppState.activeFolderId = null;
  const si = $('search-input');
  if (si) si.value = AppState.searchQuery;
  const bmBtn = $('btn-show-bookmarks');
  if (bmBtn) bmBtn.setAttribute('aria-pressed', String(AppState.bookmarksOnly));
  invalidateSearchCache();
  refreshTaxonomy();
  refreshContent();
}

function updateSaveSearchBar() {
  const btn = $('btn-save-search');
  if (btn) btn.classList.toggle('hidden', !isSearchActive(captureSearchState()));
  renderSavedSearches();
}

function renderSavedSearches() {
  const list = $('saved-search-list');
  if (!list) return;
  const saved = getSavedSearches();
  list.innerHTML = saved.map(s => `
    <span class="saved-search-chip" role="listitem">
      <button type="button" class="ssc-apply" data-saved-apply="${escapeHtml(s.id)}" aria-label="Apply saved search: ${escapeHtml(s.name)}">${escapeHtml(s.name)}</button>
      <button type="button" class="ssc-del" data-saved-del="${escapeHtml(s.id)}" aria-label="Delete saved search: ${escapeHtml(s.name)}">×</button>
    </span>`).join('');
}

function refreshUI() {
  refreshChrome();
  refreshTaxonomy();
  refreshContent();
}

let _suppressHashSync = false;

const SORT_MODES = ['added-desc', 'added-asc', 'year-desc', 'year-asc', 'brand-az', 'brand-za', 'default'];

// The hash is the source of truth for filter state, so this is a full
// restore: a parameter that is absent means "not set", not "leave whatever
// was there". The old version only ever added state, which made Back and
// Forward unable to undo a filter or a search.
function applyStateFromQuery(params) {
  if (params.has('sort') && SORT_MODES.includes(params.get('sort'))) AppState.sortMode = params.get('sort');
  AppState.searchQuery = params.get('q') || '';
  // A search arriving in the URL (e.g. the 404 page's links) also needs
  // the notes text to match against.
  if (AppState.searchQuery) ensureSearchText();
  const si = $('search-input');
  if (si && si.value !== AppState.searchQuery) si.value = AppState.searchQuery;
  for (const key of FILTER_KEYS) {
    AppState.filters[key] = params.get(key) || null;
  }
  // Year range from URL (y_min / y_max)
  const yMin = params.has('y_min') ? parseInt(params.get('y_min')) : YEAR_BOUNDS.min;
  const yMax = params.has('y_max') ? parseInt(params.get('y_max')) : YEAR_BOUNDS.max;
  if (!isNaN(yMin) && !isNaN(yMax)) AppState.yearRange = { min: yMin, max: yMax };

  AppState.bookmarksOnly = params.get('saved') === '1';
  $('btn-show-bookmarks')?.setAttribute('aria-pressed', String(AppState.bookmarksOnly));
  AppState.analyticalCat = params.get('cat') || null;
  invalidateSearchCache();
  // Phase 2: view mode (visual | index) is URL-shareable
  if (params.has('mode')) {
    const mode = params.get('mode');
    if (mode === 'index' || mode === 'visual') setViewMode(mode);
  }
}

export function syncHashFromState() {
  if (_suppressHashSync) return;
  // Detail view manages its own URL (/entry/...); don't overwrite it here.
  if (AppState.selectedEntryId) return;
  if (window.location.pathname.startsWith('/entry/')) return;
  const params = new URLSearchParams();
  if (AppState.sortMode && AppState.sortMode !== 'added-desc') params.set('sort', AppState.sortMode);
  if (AppState.searchQuery) params.set('q', AppState.searchQuery);
  for (const [k, v] of Object.entries(AppState.filters)) {
    if (v) params.set(k, v);
  }
  const yr = AppState.yearRange || { ...YEAR_BOUNDS };
  if (yr.min > YEAR_BOUNDS.min) params.set('y_min', yr.min);
  if (yr.max < YEAR_BOUNDS.max) params.set('y_max', yr.max);
  if (AppState.bookmarksOnly) params.set('saved', '1');
  if (AppState.analyticalCat) params.set('cat', AppState.analyticalCat);
  // Phase 2: encode view mode (only if non-default)
  if (AppState.viewMode === 'index') params.set('mode', 'index');
  const view = AppState.currentView || 'grid';
  const qs = params.toString();
  const newHash = '#' + view + (qs ? '?' + qs : '');
  if (window.location.hash === newHash || (view === 'grid' && !qs && !window.location.hash)) return;
  _suppressHashSync = true;
  history.replaceState(null, '', window.location.pathname + window.location.search + newHash);
  setTimeout(() => { _suppressHashSync = false; }, 0);
}

// Pending route: set when handleRouting() runs before archiveData is loaded.
// Replayed by DOMContentLoaded after loadArchiveData() resolves.
let _pendingEntryRoute = null;

// The About text is shared with the static /about page
// (js/modules/about-content.js), loaded the first time the pop-up opens.
let _aboutFilled = false;
// True when the pop-up was opened from inside the app (an /about entry was
// pushed onto history), so closing it can step back instead of adding '/'.
let _aboutPushed = false;
function leaveAboutUrl() {
  if (window.location.pathname !== '/about') return;
  if (_aboutPushed) { _aboutPushed = false; history.back(); }
  else history.replaceState(null, '', '/'); // arrived on /about directly: don't add history
}
async function fillAboutModal() {
  const body = $('about-modal-body');
  if (!body || _aboutFilled) return;
  _aboutFilled = true;
  try {
    const { aboutHtml } = await import('./modules/about-content.js?v=de38bd12');
    const years = archiveData.map(e => e.year).filter(Boolean);
    const span = years.length ? `${Math.min(...years)}–${Math.max(...years)}` : '';
    body.innerHTML = aboutHtml(archiveData.length, span, { headingTag: 'p' });
  } catch (err) {
    _aboutFilled = false;
    console.error('LEXICON_ABOUT_LOAD_FAILED', err);
  }
}

// Every About link in the app (header, phone menu, footer) opens the pop-up
// instead of leaving for the static page. The address still becomes /about,
// so it can be shared, and Back closes it.
document.addEventListener('click', (ev) => {
  if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
  const link = ev.target.closest && ev.target.closest('a[href="/about"]');
  if (!link) return;
  ev.preventDefault();
  // opened from the phone menu: close the menu first
  if ($('index-panel')?.classList.contains('translate-x-0') && $('index-panel').contains(link)) toggleHamburger(true);
  if (window.location.pathname !== '/about') { history.pushState(null, '', '/about'); _aboutPushed = true; }
  handleRouting();
});

function handleRouting() {
  if (_suppressHashSync) return;

  // Back/Forward away from /about closes the About pop-up
  if (window.location.pathname !== '/about') {
    const about = $('about-modal');
    if (about && !about.classList.contains('hidden')) {
      about.classList.add('hidden');
      _aboutPushed = false;
      restoreFocus();
    }
  }

  // /about as a routable URL
  if (window.location.pathname === '/about') {
    document.title = 'About — THE LEXICON';
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) canonical.setAttribute('href', 'https://thelexicon.xyz/about');
    const aboutModal = $('about-modal');
    fillAboutModal();
    if (aboutModal && aboutModal.classList.contains('hidden')) {
      const focusEl = aboutModal.querySelector('[data-modal-close]') || aboutModal.querySelector('button');
      aboutModal.classList.remove('hidden');
      if (focusEl) requestAnimationFrame(() => focusEl.focus());
      trapFocus(aboutModal);
    }
    switchView('grid', callbacks);
    return;
  }

  // Path-based entry routes: /entry/{slug}/{imageIndex}
  const entryMatch = window.location.pathname.match(/^\/entry\/([^/]+)(?:\/(\d+))?/);
  if (entryMatch) {
    const id  = entryMatch[1];
    const idx = entryMatch[2] ? parseInt(entryMatch[2]) : 0;

    // Normalize: /entry/slug/0 → /entry/slug (canonical form)
    if (entryMatch[2] === '0') {
      history.replaceState(null, '', `/entry/${id}`);
    }

    const entry = archiveData.find(e => e.id === id);
    if (entry) {
      _pendingEntryRoute = null;
      switchView('grid', callbacks);
      openDetail(id, idx, archiveData, callbacks);
    } else if (archiveData.length > 0) {
      // Data is loaded but slug doesn't exist — genuine 404. Drop the dead
      // path so the address bar, canonical and any later share don't keep
      // pointing at an entry that isn't there.
      _pendingEntryRoute = null;
      history.replaceState(null, '', '/');
      switchView('grid', callbacks);
      showToast(getTranslation('entry_not_found', AppState.language) || 'Entry not found — returning to archive');
    } else {
      // archiveData not yet loaded — store pending route for replay after load
      _pendingEntryRoute = { id, idx };
    }
    return;
  }

  // Hash-based routing for grid/filter/view state
  const raw = window.location.hash.slice(1); // strip #
  if (!raw) { switchView('grid', callbacks); return; }

  const [path, query] = raw.split('?');
  const params = new URLSearchParams(query || '');

  // Legacy support: #detail/... hash links still work
  if (path.startsWith('detail/')) {
    const parts = path.replace('detail/', '').split('/');
    const id  = parts[0];
    const idx = parts[1] ? parseInt(parts[1]) : 0;
    openDetail(id, idx, archiveData, callbacks);
    return;
  }

  // Apply persisted filters/sort/search BEFORE switching view
  applyStateFromQuery(params);

  if (path === 'folders')   { switchView('folders', callbacks); return; }
  if (path === 'timeline')  { switchView('timeline', callbacks); return; }
  if (path === 'grid' || path === '') { switchView('grid', callbacks); return; }

  // Fallback: maybe it's a bare entry id in the hash
  const entry = archiveData.find(e => e.id === path);
  if (entry) {
    openDetail(path, 0, archiveData, callbacks);
  } else {
    switchView('grid', callbacks);
  }
}

function setupEventListeners() {
  // Global Click Delegation
  document.addEventListener('click', (e) => {

    // Analytical category header click (index sidebar) — toggle category filter
    const catFilter = e.target.closest('[data-cat-filter]');
    if (catFilter) {
      const cat = catFilter.dataset.catFilter;
      AppState.analyticalCat = AppState.analyticalCat === cat ? null : cat;
      refreshContent();
      syncHashFromState();
      // When triggered from the landing axis cards, dismiss the hero and drop
      // the user into the filtered grid so they see results immediately.
      if (catFilter.classList.contains('axis-card') && !$('orientation-panel')?.classList.contains('hidden')) {
        dismissOrientation();
        $('image-grid')?.scrollIntoView({ behavior: scrollMotion() });
      }
      return;
    }

    // Vibe chip click (grid card or entry sidebar) — search the archive by that
    // plain-language tag. stopPropagation so a card-cell click doesn't also open
    // the entry. Vibes are indexed in the search engine, so this just runs a query.
    const vibeBtn = e.target.closest('[data-vibe]');
    if (vibeBtn) {
      e.stopPropagation();
      e.preventDefault();
      const vibe = vibeBtn.dataset.vibe || '';
      AppState.searchQuery = `chip:"${vibe}"`;
      AppState.analyticalCat = null;
      const si = $('search-input');
      if (si) si.value = AppState.searchQuery;
      // If an entry detail is open, return to the grid to show results.
      if (AppState.selectedEntryId) { closeDetail(callbacks, archiveData); }
      switchView('grid', callbacks);
      invalidateSearchCache();
      refreshContent();
      syncHashFromState();
      $('image-grid')?.scrollIntoView({ behavior: scrollMotion() });
      return;
    }

    // Grid Cell Click (aria-hidden only suppresses tab/SR focus; mouse clicks are fine)
    const gridCell = e.target.closest('.grid-cell');
    if (gridCell && gridCell.dataset.entryId) {
      const id  = gridCell.dataset.entryId;
      const idx = parseInt(gridCell.dataset.imgIndex) || 0;
      openDetail(id, idx, archiveData, callbacks);
      return;
    }

    // Entry Item Click (A-Z Index)
    const entryItem = e.target.closest('.entry-item');
    if (entryItem) {
      const id = entryItem.dataset.id;
      openDetail(id, 0, archiveData, callbacks);
      return;
    }

    // Recent Entry Click
    const recentItem = e.target.closest('[data-recent-id]');
    if (recentItem) {
      openDetail(recentItem.dataset.recentId, 0, archiveData, callbacks);
      return;
    }

    // ── Taxonomy Navigation ──────────────────────────────────────
    // Scope to the taxonomy section so unrelated buttons elsewhere with
    // overlapping data-attributes (filter chips, metadata tags, etc.)
    // don't accidentally toggle the filter panel.
    const inTaxonomy = e.target.closest('#taxonomy-grid, #taxonomy-sub');

    // Tier 1: category type button (has data-taxonomy-type but NOT data-taxonomy-val)
    const taxType = inTaxonomy ? e.target.closest('[data-taxonomy-type]') : null;
    if (taxType && !taxType.dataset.taxonomyVal) {
      const type = taxType.dataset.taxonomyType;
      setActiveTaxonomy(type);
      renderTaxonomyGrid();
      renderTaxonomySub(callbacks, archiveData);
      return;
    }

    // Tier 2: value button (has both data-taxonomy-type and data-taxonomy-val)
    // Allow these from anywhere — chips outside the taxonomy section
    // (e.g., metadata-tag-btn on detail view) should still apply filters.
    const taxVal = e.target.closest('[data-taxonomy-val]');
    if (taxVal) {
      const type = taxVal.dataset.taxonomyType;
      const val  = taxVal.dataset.taxonomyVal;
      // Multi-select: toggle this value within the pipe-separated filter string
      const current = AppState.filters[type] || '';
      const activeVals = current.split('|').map(s => s.trim()).filter(Boolean);
      const idx = activeVals.indexOf(val);
      if (idx >= 0) {
        activeVals.splice(idx, 1);
      } else {
        activeVals.push(val);
      }
      AppState.filters[type] = activeVals.length ? activeVals.join('|') : null;
      // Re-render sub-panel to update checked state; keep panel open for multi-select.
      renderTaxonomySub(callbacks, archiveData);
      renderTaxonomyGrid();
      // refreshContent() already writes the new filter state into the URL.
      // This used to be followed by updateHash('grid'), which assigned
      // location.hash: that pushed an extra history entry per click, fired a
      // hashchange that re-ran routing, and left Back cycling through
      // identical states instead of leaving the page.
      refreshContent();
      return;
    }

    // Clear-all button for a single taxonomy axis
    const taxClear = e.target.closest('[data-taxonomy-clear]');
    if (taxClear) {
      AppState.filters[taxClear.dataset.taxonomyClear] = null;
      renderTaxonomySub(callbacks, archiveData);
      renderTaxonomyGrid();
      refreshContent();
      return;
    }

    // Back button inside taxonomy sub-panel
    if (e.target.closest('[data-taxonomy-back]') || e.target.id === 'btn-taxonomy-back') {
      AppState.activeTaxonomy = null;
      renderTaxonomyGrid();
      renderTaxonomySub(callbacks, archiveData);
      return;
    }
    // ────────────────────────────────────────────────────────────

  });

  // Header Title — navigates home but preserves filter state.
  // Use the explicit Clear buttons to destroy filters.
  // It is a real link to / (so it opens in a new tab and reads as a link);
  // a plain click is handled in place to keep the filter state.
  $('header-title')?.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    if (AppState.selectedEntryId) { closeDetail(callbacks, archiveData); }
    switchView('grid', callbacks);
    syncHashFromState();
  });

  // Toggles
  // Signed out, "My folders" used to open an empty view: a dead click. Ask
  // to sign in instead, and come back to the folders afterwards.
  const openFolders = () => {
    if (!currentUser) { requireAuth('/#folders', 'Sign in to save shows into your own folders.'); return; }
    switchView('folders', callbacks);
  };
  $('btn-folders-toggle')?.addEventListener('click', openFolders);
  $('btn-folders-toggle-mobile')?.addEventListener('click', () => { toggleHamburger(); openFolders(); });
  $('btn-theme-toggle')?.addEventListener('click', toggleTheme);
  $('btn-lang-toggle')?.addEventListener('click', toggleLangDropdown);
  document.addEventListener('click', (e) => {
    const dd = $('lang-dropdown');
    if (!dd || dd.classList.contains('hidden')) return;
    if (!e.target.closest('#lang-dropdown') && !e.target.closest('#btn-lang-toggle')) {
      dd.classList.add('hidden');
      $('btn-lang-toggle')?.setAttribute('aria-expanded', 'false');
    }
  });
  $('btn-auth-toggle')?.addEventListener('click', () => {
    // Close lang dropdown first — when open, its 160px width can physically overlap
    // this button (it's positioned right-0 to the lang toggle, which is to our right).
    const dd = $('lang-dropdown');
    if (dd && !dd.classList.contains('hidden')) {
      dd.classList.add('hidden');
      $('btn-lang-toggle')?.setAttribute('aria-expanded', 'false');
    }
    toggleAuth();
    const authModal = $('auth-modal');
    if (authModal && !authModal.classList.contains('hidden')) {
      const focusTarget = currentUser ? $('btn-sign-out-account') : $('auth-email');
      if (focusTarget) setTimeout(() => focusTarget.focus(), 50);
      trapFocus(authModal);
    }
  });
  $('btn-sign-out-account')?.addEventListener('click', () => signOut(callbacks));
  $('btn-delete-account')?.addEventListener('click', () => {
    $('auth-delete-confirm')?.classList.remove('hidden');
    $('btn-delete-account')?.classList.add('hidden');
    setTimeout(() => $('auth-delete-email-input')?.focus(), 50);
  });
  $('btn-delete-account-cancel')?.addEventListener('click', () => {
    $('auth-delete-confirm')?.classList.add('hidden');
    $('btn-delete-account')?.classList.remove('hidden');
    $('auth-delete-email-input').value = '';
  });
  $('btn-delete-account-confirm')?.addEventListener('click', () => {
    const email = $('auth-delete-email-input')?.value || '';
    deleteAccount(email, callbacks);
  });
  $('auth-delete-email-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); $('btn-delete-account-confirm')?.click(); }
  });
  $('btn-theme-toggle-mobile')?.addEventListener('click', toggleTheme);
  $('btn-lang-toggle-mobile')?.addEventListener('click', toggleLanguage);
  $('btn-auth-toggle-mobile')?.addEventListener('click', () => {
    // Close drawer first so the modal isn't competing with it visually
    const panel = $('index-panel');
    if (panel?.classList.contains('translate-x-0')) toggleHamburger();
    toggleAuth();
    const authModal = $('auth-modal');
    if (authModal && !authModal.classList.contains('hidden')) {
      setTimeout(() => $('auth-email')?.focus(), 50);
      trapFocus(authModal);
    }
  });

  $('btn-contact')?.addEventListener('click', () => openModal('contact-modal'));
  $('btn-contact-mobile')?.addEventListener('click', () => { openModal('contact-modal'); toggleHamburger(); });
  document.querySelectorAll('[data-open-glossary]').forEach(btn => {
    btn.addEventListener('click', () => { renderGlossaryModal(); openModal('glossary-modal'); });
  });

  // Auth form
  $('auth-form')?.addEventListener('submit', (e) => { e.preventDefault(); sendSignInLink(null, callbacks); });
  $('btn-auth-use-different')?.addEventListener('click', () => toggleAuth());

  // Create folder
  const createFolder = () => { const name = $('new-folder-name')?.value?.trim(); if (name) createArchivalFolder(name, callbacks); };
  $('btn-create-folder')?.addEventListener('click', createFolder);
  $('new-folder-name')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); createFolder(); } });

  $('btn-hamburger')?.addEventListener('click', toggleHamburger);
  $('drawer-backdrop')?.addEventListener('click', toggleHamburger);

  // Categories header is a collapse toggle on mobile (CSS uses the
  // .taxonomy-expanded class on #taxonomy-section). No-op visually on
  // desktop because the grid is always shown there.
  // On desktop the taxonomy panel is always visible; reflect that in aria-expanded.
  if (viewportAtLeast(1024)) {
    $('btn-taxonomy-collapse')?.setAttribute('aria-expanded', 'true');
  }
  $('btn-taxonomy-collapse')?.addEventListener('click', () => {
    if (viewportAtLeast(1024)) return;
    const section = $('taxonomy-section');
    const toggle  = $('btn-taxonomy-collapse');
    if (!section) return;
    const willExpand = !section.classList.contains('taxonomy-expanded');
    section.classList.toggle('taxonomy-expanded', willExpand);
    toggle?.setAttribute('aria-expanded', willExpand ? 'true' : 'false');
  });

  // Focus-restore: track the last element focused OUTSIDE any modal.
  // When a modal closes, restore focus there so keyboard users don't
  // get stranded at the document body.
  document.addEventListener('focusin', (e) => {
    if (!e.target.closest?.('[role="dialog"], .modal-backdrop, #image-lightbox')) {
      _lastNonModalFocus = e.target;
    }
  }, true);

  document.querySelectorAll('[data-modal-backdrop]').forEach(el => {
    el.addEventListener('click', () => {
      const modalId = el.getAttribute('data-modal-backdrop');
      $(modalId + '-modal').classList.add('hidden');
      if (modalId === 'about') leaveAboutUrl();
      restoreFocus();
    });
  });
  document.querySelectorAll('[data-modal-close]').forEach(el => {
    el.addEventListener('click', () => {
      const modalId = el.getAttribute('data-modal-close');
      $(modalId + '-modal').classList.add('hidden');
      if (modalId === 'about') leaveAboutUrl();
      restoreFocus();
    });
  });

  // Search: Esc clears query (first press), or blurs if already empty (second press)
  $('search-input')?.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const input = e.currentTarget;
    if (input.value) {
      e.preventDefault();
      e.stopPropagation();
      input.value = '';
      AppState.searchQuery = '';
      invalidateSearchCache();
      refreshContent();
    } else {
      input.blur();
    }
  });

  // Search — only content re-renders (chrome is invariant to the query)
  $('search-input')?.addEventListener('input', debounce((e) => {
    AppState.searchQuery = e.target.value;
    refreshContent();
    ensureSearchText();
  }, 300));

  const clearAllFilters = () => {
    AppState.filters = emptyFilters();
    AppState.analyticalCat = null;
    AppState.searchQuery = '';
    AppState.activeFolderId = null;
    AppState.yearRange = { ...YEAR_BOUNDS };
    AppState.bookmarksOnly = false;
    if ($('search-input')) $('search-input').value = '';
    const bmBtn = $('btn-show-bookmarks');
    if (bmBtn) bmBtn.setAttribute('aria-pressed', 'false');
    invalidateSearchCache();
    refreshTaxonomy();
    refreshContent();
  };
  $('btn-clear-directory')?.addEventListener('click', clearAllFilters);
  // Empty-state "Clear filters" buttons are rendered dynamically — delegate.
  document.addEventListener('click', (e) => {
    const id = e.target?.id;
    if (id === 'btn-clear-all-filters' || id === 'btn-clear-all-filters-index') clearAllFilters();
  });

  // Saved searches (local-only)
  $('btn-save-search')?.addEventListener('click', () => {
    const state = captureSearchState();
    if (!isSearchActive(state)) return;
    const id = saveSearch(buildSearchName(state), state);
    renderSavedSearches();
    showToast(id
      ? getTranslation('search_saved', AppState.language) || 'Search saved'
      : getTranslation('search_already_saved', AppState.language) || 'Already saved');
  });
  $('saved-search-list')?.addEventListener('click', (e) => {
    const applyBtn = e.target.closest('[data-saved-apply]');
    if (applyBtn) {
      const s = getSavedSearches().find(x => x.id === applyBtn.dataset.savedApply);
      if (s) { applySearchState(s.state); showToast(getTranslation('search_applied', AppState.language) || 'Search applied'); }
      return;
    }
    const delBtn = e.target.closest('[data-saved-del]');
    if (delBtn) {
      deleteSavedSearch(delBtn.dataset.savedDel);
      renderSavedSearches();
    }
  });

  $('btn-clear-folder-filter')?.addEventListener('click', () => {
    AppState.activeFolderId = null;
    refreshContent();
  });

  // --- Orientation ---
  const dismissOrientation = () => {
    const op = $('orientation-panel');
    if (op) op.classList.add('hidden');
    // Hide the "How It Works" section and featured strip header when hero is dismissed
    const how = $('how-it-works');
    const featHead = $('featured-strip-head');
    if (how) how.style.display = 'none';
    if (featHead) featHead.style.display = 'none';
    const whoEl = $('who-section');
    if (whoEl) whoEl.style.display = 'none';
    const axesEl = $('axes-browse');
    if (axesEl) axesEl.style.display = 'none';
    const eowEl = $('entry-of-week');
    if (eowEl) eowEl.style.display = 'none';
    const nexusTEl = $('nexus-teaser');
    if (nexusTEl) nexusTEl.style.display = 'none';
    $('featured-strip')?.classList.add('hidden');
    try { localStorage.setItem(INTRO_DISMISSED_KEY, 'true'); } catch(e) {}
    // Scroll the right panel back to the top so the grid is immediately visible
    // after all the landing sections collapse (user may have scrolled down).
    pageScroller().scrollTop = 0;
    // Move focus into the archive so keyboard users land somewhere meaningful.
    requestAnimationFrame(() => {
      const firstCell = document.querySelector('#image-grid .grid-cell');
      if (firstCell) firstCell.focus({ preventScroll: true });
      else $('search-input')?.focus();
    });
  };
  $('btn-dismiss-orientation')?.addEventListener('click', dismissOrientation);
  $('btn-close-orientation')?.addEventListener('click', dismissOrientation);
  // "VIEW ALL ENTRIES →" collapses the landing sections and scrolls to grid
  $('btn-hide-featured')?.addEventListener('click', () => {
    dismissOrientation();
    $('image-grid')?.scrollIntoView({ behavior: scrollMotion() });
  });

  // Reading mode toggle + TOC scroll spy
  $('btn-reading-mode')?.addEventListener('click', () => {
    const container = $('sticky-note-container');
    const btn = $('btn-reading-mode');
    if (!container) return;
    const isReading = container.classList.toggle('reading-mode');
    if (btn) {
      btn.classList.toggle('active', isReading);
      btn.setAttribute('aria-pressed', String(isReading));
    }
    try { localStorage.setItem('lexicon-reading-mode', isReading ? '1' : '0'); } catch(e) {}
  });
  // Restore reading mode preference
  try {
    if (localStorage.getItem('lexicon-reading-mode') === '1') {
      $('sticky-note-container')?.classList.add('reading-mode');
      const btn = $('btn-reading-mode');
      if (btn) { btn.classList.add('active'); btn.setAttribute('aria-pressed', 'true'); }
    }
  } catch(e) {}

  // TOC scroll-spy: highlight active note section as sidebar scrolls
  const sidebar = $('detail-metadata-sidebar');
  if (sidebar && window.IntersectionObserver) {
    const tocObs = new IntersectionObserver((entries) => {
      entries.forEach(ent => {
        const id = ent.target.id?.replace('note-', '');
        const link = document.querySelector(`.notes-toc-link[data-toc-target="${id}"]`);
        if (link) link.classList.toggle('toc-active', ent.isIntersecting);
      });
    }, { root: sidebar, threshold: 0.3 });
    // Re-observe whenever the notes are (re)drawn: on open, and again when
    // the show's text arrives from data/entries/<id>.json.
    const observeNotes = () => document.querySelectorAll('[id^="note-"]').forEach(el => tocObs.observe(el));
    document.addEventListener('lexicon-detail-opened', observeNotes);
    document.addEventListener('lexicon-detail-text-loaded', observeNotes);
  }

  // --- Entry list hover preview (desktop only) ---
  initEntryHoverPreview();

  // --- Mobile touch gestures ---
  initMobileGestures();

  // --- View Toggles ---
  $('btn-toggle-grid')?.addEventListener('click', () => switchView('grid', callbacks));
  $('btn-toggle-timeline')?.addEventListener('click', () => switchView('timeline', callbacks));

  // Phase 1/2: Visual / Index Mode Toggle
  $('btn-mode-visual')?.addEventListener('click', () => setViewMode('visual'));
  $('btn-mode-index')?.addEventListener('click', () => {
    setViewMode('index');
    renderIndexView(archiveData);
  });

  // Command palette CustomEvents
  document.addEventListener('lexicon-set-view-mode', (e) => {
    setViewMode(e.detail);
    if (e.detail === 'index') renderIndexView(archiveData);
  });
  document.addEventListener('lexicon-kbd-help', showKeyboardHelp);

  // Sort menu: content-only, the order is part of the shareable URL
  for (const id of ['sort-select', 'mbs-sort-select']) $(id)?.addEventListener('change', (e) => {
    const v = e.target.value;
    if (!SORT_MODES.includes(v)) return;
    AppState.sortMode = v;
    try { localStorage.setItem('lexicon.sort', v); } catch(e) {}
    refreshContent();
    syncHashFromState();
  });

  // Surprise me: a random show from the current results (filters are kept),
  // skipping ones already opened this way until every show has had a turn.
  for (const id of ['btn-surprise', 'btn-mbs-surprise']) $(id)?.addEventListener('click', () => {
    if (id === 'btn-mbs-surprise') $('btn-mobile-filter-close')?.click();
    const pool = getFilteredEntries(archiveData);
    const list = pool.length ? pool : archiveData;
    if (!list.length) return;
    let seen = [];
    try { seen = JSON.parse(sessionStorage.getItem('lexicon.surprise-seen') || '[]'); } catch(e) {}
    let fresh = list.filter((x) => !seen.includes(x.id) && x.id !== AppState.selectedEntryId);
    if (!fresh.length) { seen = []; fresh = list.filter((x) => x.id !== AppState.selectedEntryId); }
    if (!fresh.length) fresh = list;
    const pick = fresh[Math.floor(Math.random() * fresh.length)];
    seen.push(pick.id);
    try { sessionStorage.setItem('lexicon.surprise-seen', JSON.stringify(seen)); } catch(e) {}
    openDetail(pick.id, 0, archiveData, callbacks);
  });

  // Detail
  $('btn-back-grid')?.addEventListener('click', () => { closeDetail(callbacks, archiveData); syncHashFromState(); });
  $('btn-back-grid-mobile')?.addEventListener('click', () => { closeDetail(callbacks, archiveData); syncHashFromState(); });
  $('btn-toggle-hotspots-mobile')?.addEventListener('click', toggleMobileHotspots);
  function openNexus() {
    if (!AppState.selectedEntryId) return;
    openConnectionMatrix(AppState.selectedEntryId, archiveData, callbacks);
    const matrix = $('connection-matrix');
    if (matrix && !matrix.classList.contains('hidden')) {
      const closeBtn = $('btn-close-matrix');
      if (closeBtn) requestAnimationFrame(() => closeBtn.focus());
      trapFocus(matrix);
    }
  }
  $('btn-nexus-mobile')?.addEventListener('click', openNexus);
  $('btn-related-open-nexus')?.addEventListener('click', openNexus);
  $('btn-notes-mobile')?.addEventListener('click', () => openMobileNotes());
  $('btn-close-mobile-notes')?.addEventListener('click', () => {
    $('mobile-notes-sheet')?.classList.add('hidden');
    restoreFocus();
  });
  document.querySelectorAll('.mobile-note-tab').forEach(tab => {
    tab.addEventListener('click', () => showMobileNote(tab.dataset.mobileNote));
  });
  $('btn-viewer-prev')?.addEventListener('click', () => navigateEntry(-1, archiveData, callbacks));
  $('btn-viewer-next')?.addEventListener('click', () => navigateEntry(1, archiveData, callbacks));

  $('btn-bookmark-entry')?.addEventListener('click', () => {
    if (AppState.selectedEntryId) toggleBookmark(AppState.selectedEntryId, callbacks);
  });

  // Filter the archive to show only bookmarked entries. Toggle to clear.
  $('btn-show-bookmarks')?.addEventListener('click', () => {
    AppState.bookmarksOnly = !AppState.bookmarksOnly;
    const btn = $('btn-show-bookmarks');
    if (btn) btn.setAttribute('aria-pressed', String(AppState.bookmarksOnly));
    refreshUI();
    showToast(AppState.bookmarksOnly
      ? getTranslation('showing_bookmarks', AppState.language) || 'Showing bookmarked entries'
      : getTranslation('showing_all', AppState.language) || 'Showing all entries');
  });

  $('btn-copy-link')?.addEventListener('click', () => {
    const lang = AppState.language;
    const btn = $('btn-copy-link');
    const url = `${window.location.origin}/entry/${AppState.selectedEntryId}${AppState.currentImageIndex ? `/${AppState.currentImageIndex}` : ''}`;
    const flashCopied = () => {
      if (!btn) return;
      const original = btn.textContent;
      btn.textContent = '✓ ' + getTranslation('link_copied', lang).replace('.','').toUpperCase();
      btn.classList.add('btn-copied');
      showToast(getTranslation('link_copied', lang));
      setTimeout(() => {
        btn.textContent = original;
        btn.classList.remove('btn-copied');
      }, 1500);
    };
    if (!navigator.clipboard) { showToast(url); return; }
    navigator.clipboard.writeText(url).then(flashCopied).catch(() => {
      showToast(url);
    });
  });

  function openCmdPalette() {
    toggleCmdPalette(archiveData, callbacks);
    const pal = $('cmd-palette');
    if (pal && !pal.classList.contains('hidden')) trapFocus(pal);
  }
  $('btn-cmd-palette-hint')?.addEventListener('click', openCmdPalette);
  $('btn-hero-search')?.addEventListener('click', openCmdPalette);
  $('btn-kbd-help-footer')?.addEventListener('click', showKeyboardHelp);

  // Cite Entry modal: build BibTeX + Chicago + permalink for the active entry
  $('btn-cite-entry')?.addEventListener('click', () => openCiteModal());
  document.querySelectorAll('.cite-copy-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const which = btn.dataset.citeCopy;
      const el = $('cite-' + which);
      if (!el) return;
      if (!navigator.clipboard) return;
      navigator.clipboard.writeText(el.textContent).then(() => {
        const original = btn.textContent;
        btn.textContent = '✓ ' + getTranslation('link_copied', AppState.language).replace('.','').toUpperCase();
        btn.classList.add('btn-copied');
        showToast(getTranslation('link_copied', AppState.language));
        setTimeout(() => { btn.textContent = original; btn.classList.remove('btn-copied'); }, 1400);
      });
    });
  });

  // Print / Save as PDF — close the citation modal first so it isn't part of
  // the print, then trigger the browser print dialog (print stylesheet
  // linearises the open entry into a reader-friendly document).
  $('btn-print-entry')?.addEventListener('click', () => {
    $('cite-modal')?.classList.add('hidden');
    requestAnimationFrame(() => window.print());
  });

  // Lightbox: click the image wrapper to open fullscreen view.
  // picture/img have pointer-events:none so clicks pass through to the wrapper.
  $('detail-image-wrapper')?.addEventListener('click', (e) => {
    if (e.target.closest('.hotspot-btn')) return;
    // Don't open if a sticky note panel or analytical payload is already active
    if ($('sticky-note-panel')?.classList.contains('visible')) return;
    openLightbox();
  });
  $('btn-close-lightbox')?.addEventListener('click', () => closeLightbox());
  $('btn-lightbox-prev')?.addEventListener('click', () => navigateLightbox(-1));
  $('btn-lightbox-next')?.addEventListener('click', () => navigateLightbox(1));
  $('lightbox-stage')?.addEventListener('click', (e) => {
    // Suppress click-to-zoom and click-to-close while a pinch zoom is
    // active so a fingers-up touchend doesn't synthesise a stray click.
    if (_lightboxZoomed && _pinchState) return;
    if (e.target.id === 'lightbox-stage') { closeLightbox(); return; }
    toggleLightboxZoom(e);
  });

  // Click-to-filter from detail metadata grid: tap any tag → filter archive
  $('metadata-grid')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.metadata-tag-btn');
    if (!btn) return;
    const type  = btn.dataset.taxType;
    const value = btn.dataset.taxValue;
    if (!type || !value) return;
    // Toggle this tag value within its axis (multi-select); keep other axes.
    const current = AppState.filters[type] || '';
    const activeVals = current.split('|').map(s => s.trim()).filter(Boolean);
    const idx = activeVals.indexOf(value);
    if (idx >= 0) { activeVals.splice(idx, 1); } else { activeVals.push(value); }
    AppState.filters[type] = activeVals.length ? activeVals.join('|') : null;
    closeDetail(callbacks, archiveData);
    // switchView's onUpdate already calls refreshUI; just refresh the
    // category cells to reflect the new active filter.
    switchView('grid', callbacks);
    refreshTaxonomy();
    showToast(getTranslation('filtering_label', AppState.language) + ' ' + value);
  });

  $('btn-open-matrix')?.addEventListener('click', openNexus);
  $('btn-close-matrix')?.addEventListener('click', () => { closeConnectionMatrix(); restoreFocus(); });
  $('matrix-backdrop')?.addEventListener('click', () => { closeConnectionMatrix(); restoreFocus(); });

  $('btn-save-to-folder')?.addEventListener('click', () => {
    openSaveFolderModal();
  });
  $('btn-save-folder-mobile')?.addEventListener('click', () => {
    openSaveFolderModal();
  });

  $('btn-export-all-folders')?.addEventListener('click', () => exportAllFolders());

  // Hotspot interaction is now handled in render-detail.js per-render.


  // Keyboard
  window.addEventListener('keydown', (e) => {
    // A more specific handler (e.g. hotspot Escape in hotspots.js) already
    // consumed this keypress — don't also close the surface beneath it.
    if (e.defaultPrevented) return;
    // Lightbox takes priority — Esc closes it, arrows navigate inside it
    const lightbox = $('image-lightbox');
    if (lightbox && !lightbox.classList.contains('hidden')) {
      if (e.key === 'Escape')     { e.preventDefault(); closeLightbox(); return; }
      if (e.key === 'ArrowLeft')  { e.preventDefault(); navigateLightbox(-1); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); navigateLightbox(1); return; }
    }
    // Generic: Escape closes any open dialog-style modal
    if (e.key === 'Escape') {
      // Connection matrix needs its own close path for body overflow cleanup
      const matrix = $('connection-matrix');
      if (matrix && !matrix.classList.contains('hidden')) {
        closeConnectionMatrix(); restoreFocus(); e.preventDefault(); return;
      }
      const openDialog = document.querySelector('[role="dialog"]:not(.hidden):not([hidden]):not(#image-lightbox)');
      if (openDialog) {
        openDialog.classList.add('hidden');
        document.body.style.overflow = '';
        // Same URL clean-up the About close button does — otherwise the
        // address stays on /about and a reload reopens the dialog.
        if (openDialog.id === 'about-modal') leaveAboutUrl();
        restoreFocus();
        e.preventDefault();
        return;
      }
    }
    // Ctrl+K and command palette navigation must work regardless of what's focused.
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); openCmdPalette(); return; }
    handleCmdKeydown(e, archiveData, callbacks);
    if (e.defaultPrevented) return;
    // Don't swallow typing in form fields
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) return;
    // Single-letter shortcuts must not fire behind an open dialog (typing
    // "i" with the About panel open used to flip the archive into index
    // mode underneath it), nor hijack browser shortcuts such as Ctrl+V.
    if (document.querySelector('[role="dialog"]:not(.hidden):not([hidden])')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Use detail DOM state as fallback: AppState.selectedEntryId may not reflect
    // detail-mode-active when module instances diverge in some hosting environments.
    const _detailOpen = AppState.selectedEntryId ||
      (!$('detail-image-view')?.classList.contains('hidden') && $('app-root')?.classList.contains('detail-mode-active'));
    if (_detailOpen) {
      if (e.key === 'ArrowLeft')       { e.preventDefault(); navigateEntry(-1, archiveData, callbacks); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); navigateEntry(1, archiveData, callbacks); }
      else if (e.key === 'Escape')     { closeDetail(callbacks, archiveData); syncHashFromState(); }
    }
    // Grid cell keyboard activation — only first image per entry has tabindex=0
    if ((e.key === 'Enter' || e.key === ' ') && document.activeElement?.classList.contains('grid-cell')) {
      e.preventDefault();
      const id = document.activeElement.dataset.entryId;
      if (id) openDetail(id, 0, archiveData, callbacks);
    }
    // Entry-item (A-Z compact list) keyboard activation
    if ((e.key === 'Enter' || e.key === ' ') && document.activeElement?.classList.contains('entry-item')) {
      e.preventDefault();
      const id = document.activeElement.dataset.id;
      if (id) openDetail(id, 0, archiveData, callbacks);
    }
    // Phase 1/2 Keyboard Shortcuts
    if (e.key === '?') {
      e.preventDefault();
      showKeyboardHelp();
    }
    if (e.key === '/') {
      e.preventDefault();
      const searchInput = $('search-input');
      if (searchInput) searchInput.focus();
    }
    if (e.key === 'v' || e.key === 'V') {
      e.preventDefault();
      setViewMode('visual');
    }
    if (e.key === 'i' || e.key === 'I') {
      e.preventDefault();
      setViewMode('index');
      renderIndexView(archiveData);
    }
    if ((e.key === 'r' || e.key === 'R') && _detailOpen) {
      const container = $('sticky-note-container');
      const btn = $('btn-reading-mode');
      if (container) {
        e.preventDefault();
        const isReading = container.classList.toggle('reading-mode');
        if (btn) { btn.classList.toggle('active', isReading); btn.setAttribute('aria-pressed', String(isReading)); }
        try { localStorage.setItem('lexicon-reading-mode', isReading ? '1' : '0'); } catch(ex) {}
      }
    }
    if ((e.key === 'n' || e.key === 'N') && AppState.selectedEntryId && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      openNexus();
    }
    if ((e.key === 'p' || e.key === 'P') && AppState.selectedEntryId && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      $('btn-copy-link')?.click();
    }
    if ((e.key === 'b' || e.key === 'B') && AppState.selectedEntryId && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      toggleBookmark(AppState.selectedEntryId, callbacks);
    }
    // Brutalist Index View: j/k row navigation when index mode is active.
    // Not while an entry is open on top of it: there the arrow keys scroll
    // and B bookmarks the open entry (this block used to run as well, so B
    // toggled the bookmark twice and left it unchanged).
    if (AppState.viewMode === 'index' && !_detailOpen) {
      if (e.key === 'j' || e.key === 'ArrowDown') {
        e.preventDefault();
        indexNavigateRow(1);
      } else if (e.key === 'k' || e.key === 'ArrowUp') {
        e.preventDefault();
        indexNavigateRow(-1);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        indexActivateRow();
      } else if ((e.key === 's' || e.key === 'S') && !e.metaKey && !e.ctrlKey) {
        // Save focused row entry to folder
        const focusedRow = document.querySelector('#index-table-view tbody tr.focused');
        if (focusedRow?.dataset.entryId) {
          e.preventDefault();
          // Pass the id instead of writing it into AppState.selectedEntryId:
          // that field means "an entry is open", and setting it with no
          // entry open froze URL syncing and re-routed the arrow keys.
          openSaveFolderModal(focusedRow.dataset.entryId);
        }
      } else if ((e.key === 'c' || e.key === 'C') && !e.ctrlKey && !e.metaKey) {
        // Cite focused row entry
        const focusedRow = document.querySelector('#index-table-view tbody tr.focused');
        if (focusedRow?.dataset.entryId) {
          e.preventDefault();
          openCiteModal(focusedRow.dataset.entryId);
        }
      } else if (e.key === 'b' || e.key === 'B') {
        // Bookmark focused row entry
        const focusedRow = document.querySelector('#index-table-view tbody tr.focused');
        if (focusedRow?.dataset.entryId) {
          e.preventDefault();
          toggleBookmark(focusedRow.dataset.entryId, callbacks);
        }
      }
    }
  });

  $('cmd-input')?.addEventListener('input', (e) => {
    renderCmdResults(e.target.value, archiveData, callbacks);
  });
  $('cmd-palette-backdrop')?.addEventListener('click', () => toggleCmdPalette(archiveData, callbacks));

  // Cookie Banner (GDPR compliance) — show until the user makes any choice.
  // It is the only thing a first-time visitor has to dismiss: the full-screen
  // welcome overlay was removed (the homepage hero already says what the site
  // is and how it works, so the overlay repeated it in front of the pictures).
  // Expose the banner's height as a CSS var so bottom-anchored controls
  // (e.g. the mobile filter FAB) can sit above it instead of being blocked.
  const syncCookieBannerHeight = () => {
    const b = $('cookie-banner');
    const h = (b && !b.classList.contains('hidden')) ? b.offsetHeight : 0;
    document.documentElement.style.setProperty('--cookie-banner-h', h + 'px');
  };
  const showCookieBanner = () => {
    $('cookie-banner')?.classList.remove('hidden');
    requestAnimationFrame(syncCookieBannerHeight);
  };
  const hideCookieBanner = () => {
    $('cookie-banner')?.classList.add('hidden');
    syncCookieBannerHeight();
  };
  window.addEventListener('resize', syncCookieBannerHeight);

  var cookieChoice;
  try { cookieChoice = localStorage.getItem('lexicon-terms-accepted'); } catch(e) {}
  if (!cookieChoice) showCookieBanner();
  // Populate cookie notice text from translations
  const cookieNotice = $('cookie-notice-text');
  if (cookieNotice) {
    cookieNotice.textContent = getTranslation('cookie_notice', AppState.language);
  }
  $('btn-accept-cookies')?.addEventListener('click', () => {
    try { localStorage.setItem('lexicon-terms-accepted', 'true'); } catch(e) {}
    hideCookieBanner();
  });
  $('btn-reject-cookies')?.addEventListener('click', () => {
    try { localStorage.setItem('lexicon-terms-accepted', 'rejected'); } catch(e) {}
    hideCookieBanner();
  });

  // Custom Refresh Event
  document.addEventListener('lexicon-refresh', refreshUI);

  // ── Mobile bottom-sheet filter ──
  const openMobileSheet = () => {
    const sheet = $('mobile-filter-sheet');
    if (!sheet) return;
    sheet.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    syncMobileSheetChips();
    syncYearRangeSlider();
    updateMobileSheetUrl();
    updateMbsResultCount();
    const closeBtn = $('btn-mobile-filter-close');
    if (closeBtn) requestAnimationFrame(() => closeBtn.focus());
    trapFocus(sheet);
  };
  const closeMobileSheet = () => {
    const sheet = $('mobile-filter-sheet');
    const wasOpen = sheet && !sheet.classList.contains('hidden');
    if (sheet) sheet.classList.add('hidden');
    document.body.style.overflow = '';
    restoreFocus();
    // Chips and the year slider write straight into AppState as they are
    // toggled, so dismissing the sheet without pressing Apply used to leave
    // the grid showing the old results under new filter state.
    if (wasOpen) { invalidateSearchCache(); refreshTaxonomy(); refreshContent(); }
  };

  $('btn-mobile-filter')?.addEventListener('click', openMobileSheet);
  $('btn-mobile-filter-close')?.addEventListener('click', closeMobileSheet);
  $('mobile-sheet-backdrop')?.addEventListener('click', closeMobileSheet);

  // Chip toggle in bottom sheet
  document.querySelectorAll('.mbs-chip[data-mbs-filter]').forEach(chip => {
    chip.addEventListener('click', () => {
      const filterKey = chip.dataset.mbsFilter;
      const val = chip.dataset.mbsVal;
      const current = AppState.filters[filterKey] || '';
      const activeVals = current.split('|').map(s => s.trim()).filter(Boolean);
      // A theme button's value lists every topic filed under it, pipe-separated.
      const parts = val.split('|');
      const on = parts.every(p => activeVals.includes(p));
      const next = activeVals.filter(v => !parts.includes(v)).concat(on ? [] : parts);
      AppState.filters[filterKey] = next.length ? next.join('|') : null;
      syncMobileSheetChips();
      updateMobileSheetUrl();
      updateMbsResultCount();
    });
  });

  $('btn-mbs-clear')?.addEventListener('click', () => {
    AppState.filters = emptyFilters();
    AppState.yearRange = { ...YEAR_BOUNDS };
    syncMobileSheetChips();
    syncYearRangeSlider();
    updateMobileSheetUrl();
    updateMbsResultCount();
  });

  $('btn-mbs-apply')?.addEventListener('click', closeMobileSheet);

  // Year range dual-thumb slider
  const minInput = $('mbs-year-min');
  const maxInput = $('mbs-year-max');
  function updateYearRangeUI() {
    if (!minInput || !maxInput) return;
    const mn = parseInt(minInput.value);
    const mx = parseInt(maxInput.value);
    const span = Math.max(1, YEAR_BOUNDS.max - YEAR_BOUNDS.min);
    const fill = $('mbs-year-fill');
    if (fill) {
      fill.style.left  = ((mn - YEAR_BOUNDS.min) / span * 100) + '%';
      fill.style.right = ((YEAR_BOUNDS.max - mx) / span * 100) + '%';
    }
    const label = $('mbs-year-label');
    if (label) label.textContent = (mn <= YEAR_BOUNDS.min && mx >= YEAR_BOUNDS.max) ? 'ALL' : `${mn}–${mx}`;
    AppState.yearRange = { min: mn, max: mx };
    invalidateSearchCache();
    updateMobileSheetUrl();
    updateMbsResultCount();
  }
  minInput?.addEventListener('input', () => {
    if (parseInt(minInput.value) >= parseInt(maxInput.value)) minInput.value = parseInt(maxInput.value) - 1;
    updateYearRangeUI();
  });
  maxInput?.addEventListener('input', () => {
    if (parseInt(maxInput.value) <= parseInt(minInput.value)) maxInput.value = parseInt(minInput.value) + 1;
    updateYearRangeUI();
  });
}

// ── Mobile bottom-sheet helpers ──────────────────────────────────────
function syncMobileSheetChips() {
  document.querySelectorAll('.mbs-chip[data-mbs-filter]').forEach(chip => {
    const filterKey = chip.dataset.mbsFilter;
    const val = chip.dataset.mbsVal;
    const current = AppState.filters[filterKey] || '';
    const activeVals = current.split('|').map(s => s.trim()).filter(Boolean);
    const isActive = val.split('|').every(p => activeVals.includes(p));
    chip.classList.toggle('active', isActive);
    chip.setAttribute('aria-pressed', String(isActive));
  });
  // Update the mobile filter badge count (includes year range if active)
  const tagTotal = Object.values(AppState.filters).filter(Boolean)
    .flatMap(v => v.split('|').filter(Boolean)).length;
  const yr = AppState.yearRange || { ...YEAR_BOUNDS };
  const yearActive = yr.min > YEAR_BOUNDS.min || yr.max < YEAR_BOUNDS.max ? 1 : 0;
  const total = tagTotal + yearActive;
  const badge = $('mobile-filter-count');
  if (badge) {
    badge.textContent = total;
    badge.classList.toggle('hidden', total === 0);
  }
}

function syncYearRangeSlider() {
  const minInput = $('mbs-year-min');
  const maxInput = $('mbs-year-max');
  if (!minInput || !maxInput) return;
  const { min, max } = AppState.yearRange || { ...YEAR_BOUNDS };
  minInput.value = min;
  maxInput.value = max;
  const span = Math.max(1, YEAR_BOUNDS.max - YEAR_BOUNDS.min);
  const fill = $('mbs-year-fill');
  if (fill) {
    fill.style.left  = ((min - YEAR_BOUNDS.min) / span * 100) + '%';
    fill.style.right = ((YEAR_BOUNDS.max - max) / span * 100) + '%';
  }
  const label = $('mbs-year-label');
  if (label) label.textContent = (min <= YEAR_BOUNDS.min && max >= YEAR_BOUNDS.max) ? 'ALL' : `${min}–${max}`;
}

function updateMobileSheetUrl() {
  const urlEl = $('mbs-shareable-url');
  if (!urlEl) return;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(AppState.filters)) {
    if (v) params.set(k, v);
  }
  const yr = AppState.yearRange || { ...YEAR_BOUNDS };
  if (yr.min > YEAR_BOUNDS.min) params.set('y_min', yr.min);
  if (yr.max < YEAR_BOUNDS.max) params.set('y_max', yr.max);
  const qs = params.toString();
  urlEl.textContent = qs ? `${window.location.origin}/#grid?${qs}` : '—';
}

function updateMbsResultCount() {
  const countEl = $('mbs-result-count');
  if (!countEl || !archiveData) return;
  countEl.textContent = `· ${getFilteredEntries(archiveData).length} RESULTS`;
}

// ── HERO (Phase 1 — populates right column with featured entry) ──
function renderHero(archiveData) {
  // Update live stats
  const statEl = $('stat-entries');
  if (statEl) statEl.textContent = archiveData.length.toLocaleString();
  const statYears = $('stat-years');
  if (statYears) {
    const years = archiveData.map(e => e.year).filter(Boolean);
    if (years.length) statYears.textContent = `${Math.min(...years)}–${Math.max(...years)}`;
  }
  const ghost = $('hero-ghost');
  if (ghost) ghost.textContent = String(archiveData.length);

  // Populate landing section content (always — so they're ready when shown)
  renderAxesBrowse(archiveData);
  renderEntryOfWeek(archiveData);
  renderNexusTeaser(archiveData);

  // Only reveal landing sections and hero content when the orientation panel
  // is actually going to be shown. Returning users (panel dismissed) get none
  // of this — the grid is their immediate landing state.
  const panel = $('orientation-panel');
  if (!panel || panel.classList.contains('hidden')) return;

  const featHead = $('featured-strip-head');
  const how = $('how-it-works');
  const who = $('who-section');
  if (featHead) featHead.style.display = 'flex';
  if (how) how.style.display = 'block';
  if (who) who.style.display = 'block';

  const axes = $('axes-browse');
  const eow = $('entry-of-week');
  const nexusT = $('nexus-teaser');
  if (axes) axes.style.display = 'block';
  if (eow) eow.style.display = 'block';
  if (nexusT) nexusT.style.display = 'block';

  // One show per big idea, newest first (shared with the build: hero-picks.js)
  const picks = pickHeroEntries(archiveData);

  if (picks.length === 0) return;

  // ── Rotation ──
  // Two stacked photo layers: the next show's photo is downloaded ahead,
  // decoded, then dissolves in over the current one (no fade to black).
  // A Web Animation drives the progress line, and its end moves to the next
  // show, so pausing the animation pauses the rotation. It pauses on hover,
  // when focus moves inside (until play is pressed), when the panel is off
  // screen or the tab hidden, and with the pause button; with reduced motion it never moves by itself.
  const INTERVAL = 6000;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const slot = $('hero-featured-slot');
  const layers = [$('hero-bg-img'), $('hero-bg-img-b')].filter(Boolean);
  const content = $('hero-featured-content');
  const bar = $('hero-progress-bar');
  const pauseBtn = $('hero-pause');
  let heroIndex = 0;
  let front = 0;                 // which layer is showing
  let userPaused = reduceMotion; // reduced motion: start paused, the reader can press play
  let hover = false, offscreen = false;
  let anim = null, fadeTimer = 0, textTimer = 0;

  const coverOf = (c) => (c.images || []).find((im) => !im.content_note) || (c.images || [])[0];
  const SIZES = '(min-width: 1280px) 32vw, (min-width: 768px) 45vw, 100vw';
  const sources = (c) => {
    const im = coverOf(c);
    return im ? { full: webpSrc(resolveImgSrc(im)), small: resolveImgSrc({ src: thumbSrc(im) }), ph: imgColor(im) } : null;
  };
  const setImg = (el, src, priority) => {
    if (el.getAttribute('src') === src.full) return;
    el.sizes = SIZES;
    el.srcset = `${src.small} 480w, ${src.full} 1000w`;
    el.src = src.full;
    el.fetchPriority = priority;
  };
  // Warm the cache for a show's photo without showing it (a detached image
  // picks the same srcset candidate the layer will).
  const warm = (c) => {
    const src = c && sources(c);
    if (!src) return;
    const pre = new Image();
    pre.fetchPriority = 'low';
    pre.sizes = SIZES;
    pre.srcset = `${src.small} 480w, ${src.full} 1000w`;
  };

  function fillText(candidate, idx) {
    const cat = getTagCategory(candidate.tags?.politics || '');
    const brand = (candidate.tags?.brand || '').toUpperCase();
    const tagEl = $('hero-tag-label');
    if (tagEl) {
      tagEl.textContent = categoryPlain(cat).toUpperCase();
      tagEl.style.borderColor = `var(--c-${cat})`;
      tagEl.style.color = `var(--c-${cat})`;
    }
    const titleEl = $('hero-featured-title');
    if (titleEl) {
      titleEl.innerHTML = `<em>${escapeHtml(candidate.title || '')}</em>`;
      titleEl.href = `/entry/${candidate.id}`;
      titleEl.setAttribute('aria-label', `Open ${candidate.tags?.brand || ''} ${seasonLong(candidate.season)} ${candidate.year || ''}`.replace(/\s+/g, ' ').trim());
    }
    const brandEl = $('hero-featured-brand');
    if (brandEl) brandEl.textContent = `${brand} · ${seasonLong(candidate.season)} ${candidate.year || '—'}`.trim();
    const descEl = $('hero-featured-desc');
    if (descEl) descEl.textContent = entrySummary(candidate, (s) => getTranslation(s, AppState.language), 220);
    const lookEl = $('hero-look');
    if (lookEl) lookEl.textContent = `LOOK ${String(idx + 1).padStart(2, '0')} / ${String(picks.length).padStart(2, '0')}`;
  }

  async function goTo(idx, { user = false } = {}) {
    idx = (idx + picks.length) % picks.length;
    const candidate = picks[idx];
    const src = candidate && sources(candidate);
    if (!src || !layers.length) return;
    heroIndex = idx;
    const incoming = layers.length > 1 ? layers[1 - front] : layers[0];
    const outgoing = layers[front];
    setImg(incoming, src, user ? 'high' : 'auto');
    try { await incoming.decode(); } catch { /* still loading or failed: show anyway */ }
    if (heroIndex !== idx) return; // the reader moved on while it loaded
    if (slot && src.ph) slot.style.setProperty('--ph', src.ph);
    clearTimeout(fadeTimer);
    incoming.classList.add('front', 'loaded');
    if (incoming !== outgoing) {
      outgoing.classList.remove('front');
      // keep the old photo underneath until the new one has fully faded in
      fadeTimer = setTimeout(() => outgoing.classList.remove('loaded'), reduceMotion ? 0 : 1300);
      front = 1 - front;
    }
    // text: a quick fade out, swap, fade in
    if (content) {
      content.setAttribute('aria-live', user ? 'polite' : 'off');
      clearTimeout(textTimer);
      content.classList.add('is-swapping');
      textTimer = setTimeout(() => { fillText(candidate, idx); content.classList.remove('is-swapping'); }, reduceMotion ? 0 : 220);
    } else fillText(candidate, idx);
    restart();
    warm(picks[(idx + 1) % picks.length]);
  }

  const running = () => !userPaused && !hover && !offscreen && !document.hidden;
  function sync() {
    if (anim) running() ? anim.play() : anim.pause();
    slot?.classList.toggle('is-paused', !running());
  }
  function restart() {
    anim?.cancel();
    anim = null;
    if (!bar || picks.length < 2 || typeof bar.animate !== 'function') return;
    anim = bar.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: INTERVAL, easing: 'linear', fill: 'forwards' });
    anim.onfinish = () => goTo(heroIndex + 1);
    sync();
  }

  // The first show is already in the page (the build writes it in): just
  // bring its text up to date (language) and start the clock.
  fillText(picks[0], 0);
  const first = sources(picks[0]);
  if (first && layers[0]) {
    setImg(layers[0], first, 'high');
    layers[0].classList.add('front');
    if (layers[0].complete && layers[0].naturalWidth) layers[0].classList.add('loaded');
    else layers[0].addEventListener('load', () => layers[0].classList.add('loaded'), { once: true });
    if (slot && first.ph) slot.style.setProperty('--ph', first.ph);
  }

  // Wire the controls once, even if the hero is rendered again.
  if (slot?.dataset.rotation) return;
  if (slot) slot.dataset.rotation = '1';
  const controls = slot?.querySelector('.hero-controls');
  if (picks.length < 2) { if (controls) controls.hidden = true; return; }

  $('hero-prev')?.addEventListener('click', (e) => { e.stopPropagation(); goTo(heroIndex - 1, { user: true }); });
  $('hero-next')?.addEventListener('click', (e) => { e.stopPropagation(); goTo(heroIndex + 1, { user: true }); });
  const setPaused = (p) => {
    userPaused = p;
    if (pauseBtn) {
      pauseBtn.setAttribute('aria-pressed', String(p));
      pauseBtn.setAttribute('aria-label', p ? 'Play the rotation' : 'Pause the rotation');
    }
    if (!p && (!anim || anim.playState === 'finished')) restart();
    sync();
  };
  pauseBtn?.addEventListener('click', (e) => { e.stopPropagation(); setPaused(!userPaused); });
  setPaused(userPaused);

  // Open the show: the title is the link (keyboard, screen readers); a click
  // anywhere else on the photo does the same.
  const openCurrent = () => openDetail(picks[heroIndex].id, 0, archiveData, callbacks);
  $('hero-featured-title')?.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // new tab etc.
    e.preventDefault(); e.stopPropagation(); openCurrent();
  });
  if (slot) {
    slot.style.cursor = 'pointer';
    slot.addEventListener('click', (e) => { if (!e.target.closest('.hero-controls, a, button')) openCurrent(); });
    slot.addEventListener('mouseenter', () => { hover = true; sync(); });
    slot.addEventListener('mouseleave', () => { hover = false; sync(); });
    // Keyboard focus moving into the panel stops the rotation until the
    // reader presses play (the usual rule for rotating panels). Only keyboard
    // focus: a mouse click on Next also focuses the button, and must not
    // leave the rotation paused (hover already pauses it for mouse users).
    // The play button itself is exempt, or pressing it would pause it again.
    slot.addEventListener('focusin', (e) => {
      const keyboard = e.target.matches?.(':focus-visible');
      if (keyboard && e.target !== pauseBtn && !userPaused) setPaused(true);
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([en]) => { offscreen = !en.isIntersecting; sync(); }).observe(slot);
    }
  }
  document.addEventListener('visibilitychange', sync);

  // Start once the page has loaded, so the second photo doesn't compete with
  // the first for the connection.
  const begin = () => { restart(); warm(picks[1]); };
  if (document.readyState === 'complete') begin();
  else window.addEventListener('load', begin, { once: true });
}

// ── BROWSE BY ANALYTICAL AXIS (second door — enter by lens, not designer) ──
// Plain title first (for newcomers), theory name underneath (for experts).
const AXIS_DEFS = ['corporeal', 'critique', 'subculture', 'strategy', 'semiotic', 'provenance']
  .map(key => ({ key, title: CATEGORY_PLAIN[key].title, theory: categoryLabel(key), blurb: CATEGORY_PLAIN[key].blurb }));

function renderAxesBrowse(archiveData) {
  const grid = $('axes-grid');
  if (!grid) return;
  const counts = new Map();
  archiveData.forEach(e => {
    const c = getTagCategory(e.tags?.politics || '');
    counts.set(c, (counts.get(c) || 0) + 1);
  });
  grid.innerHTML = AXIS_DEFS.map(a => {
    const n = counts.get(a.key) || 0;
    return `<button type="button" role="listitem" class="axis-card" data-cat-filter="${a.key}" aria-label="${a.title} (${a.theory}): ${n} ${n === 1 ? 'show' : 'shows'}">
      <span class="axis-bar" aria-hidden="true"></span>
      <span class="axis-label">${a.title}</span>
      <span class="axis-theory">${a.theory}</span>
      <span class="axis-blurb">${a.blurb}</span>
      <span class="axis-count">${n} ${n === 1 ? 'show' : 'shows'} →</span>
    </button>`;
  }).join('');
}

// ── ENTRY OF THE WEEK (deterministic weekly rotation — return-visit novelty) ──
function renderEntryOfWeek(archiveData) {
  const card = $('eow-card');
  if (!card || !archiveData.length) return;
  // ISO week number as a stable seed so the pick changes weekly but is
  // identical for every visitor within the same week.
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 1);
  const week = Math.floor((now - start) / (7 * 24 * 60 * 60 * 1000));
  const seed = now.getFullYear() * 53 + week;
  const pick = archiveData[seed % archiveData.length];
  if (!pick) return;

  const cat = getTagCategory(pick.tags?.politics || '');
  const tagEl = $('eow-tag');
  if (tagEl) {
    tagEl.textContent = categoryPlain(cat).toUpperCase();
    tagEl.style.color = `var(--c-${cat})`;
    tagEl.style.borderColor = `var(--c-${cat})`;
  }
  const titleEl = $('eow-title');
  if (titleEl) titleEl.innerHTML = pick.title ? `<em>${escapeHtml(pick.title)}</em>` : '';
  const brandEl = $('eow-brand');
  if (brandEl) brandEl.textContent = `${(pick.tags?.brand || '').toUpperCase()} · ${seasonLong(pick.season)} ${pick.year || ''}`.trim();
  const sumEl = $('eow-summary');
  if (sumEl) sumEl.textContent = entrySummary(pick, s => getTranslation(s, AppState.language), 220);
  const vibesEl = $('eow-vibes');
  if (vibesEl) {
    const vibes = Array.isArray(pick.vibes) ? pick.vibes.slice(0, 4) : [];
    vibesEl.innerHTML = vibes.map(v => `<span class="eow-vibe">${getTranslation(v, AppState.language)}</span>`).join('');
  }
  const bgEl = $('eow-bg');
  // Never use a look with a content note as a background nobody chose to see.
  const bgImg = (pick.images || []).find(im => !im.content_note);
  if (bgEl && bgImg) {
    bgEl.style.backgroundImage = `url(${webpSrc(resolveImgSrc(bgImg))})`;
  }
  card.onclick = () => openDetail(pick.id, 0, archiveData, callbacks);
}

// ── NEXUS TEASER (landing preview of the connection graph) ──
function renderNexusTeaser(archiveData) {
  const viz = $('nexus-teaser-svg');
  const cardEl = $('nexus-teaser-card');
  if (!viz || !cardEl || archiveData.length < 4) return;

  const tagKeys = ['politics', 'theories', 'era', 'format', 'brand', 'designer', 'materials', 'geography', 'anatomy'];
  const shared = (a, b) => {
    let s = 0;
    for (const k of tagKeys) if (a.tags?.[k] && a.tags[k] === b.tags?.[k]) s++;
    return s;
  };

  // Pick the most-connected entry as the hub — the densest node makes the
  // best illustration of the graph.
  let hub = null, hubLinks = [];
  for (const e of archiveData) {
    if (!e.tags) continue;
    const links = archiveData
      .filter(o => o.id !== e.id && o.tags)
      .map(o => ({ o, s: shared(e, o) }))
      .filter(x => x.s > 0)
      .sort((a, b) => b.s - a.s);
    if (links.length > hubLinks.length) { hub = e; hubLinks = links; }
  }
  if (!hub || hubLinks.length === 0) return;

  const peers = hubLinks.slice(0, 6).map(x => x.o);
  const cat = getTagCategory(hub.tags?.politics || '');
  const W = 440, H = 260, cx = W / 2, cy = H / 2, R = 96;
  const short = (e) => shortBrand(e.tags?.brand || e.id).toUpperCase();

  const pts = peers.map((p, i) => {
    const ang = (-90 + (360 / peers.length) * i) * Math.PI / 180;
    return { p, x: cx + Math.cos(ang) * R, y: cy + Math.sin(ang) * R };
  });

  const lines = pts.map(pt =>
    `<line x1="${cx}" y1="${cy}" x2="${pt.x.toFixed(1)}" y2="${pt.y.toFixed(1)}" class="ntz-link" />`
  ).join('');

  const peerNodes = pts.map(pt => `
    <g class="ntz-node">
      <circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="5" class="ntz-dot" />
      <text x="${pt.x.toFixed(1)}" y="${(pt.y + (pt.y < cy ? -10 : 16)).toFixed(1)}" class="ntz-label" text-anchor="middle">${short(pt.p)}</text>
    </g>`).join('');

  viz.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" class="ntz-svg" role="img" aria-label="Preview of the Nexus connection graph">
      <g>${lines}</g>
      ${peerNodes}
      <g class="ntz-hub">
        <circle cx="${cx}" cy="${cy}" r="11" class="ntz-hub-dot" data-cat="${cat}" />
        <text x="${cx}" y="${(cy + 28).toFixed(1)}" class="ntz-hub-label" text-anchor="middle">${short(hub)} ${hub.year || ''}</text>
      </g>
    </svg>`;

  cardEl.onclick = () => openConnectionMatrix(hub.id, archiveData, callbacks);
}

// ── MODALS ──
// Module scope on purpose: `callbacks` (top of file) and the keyboard
// handler both need it. It used to be declared inside setupEventListeners(),
// so the save-to-folder callback threw a ReferenceError whenever auth.js
// invoked it.
function openModal(id) {
  const modal = $(id);
  if (!modal) return;
  // One dialog at a time: opening Glossary from inside About used to leave
  // both on screen with focus trapped in the top one.
  document.querySelectorAll('[role="dialog"][aria-modal="true"]:not(.hidden)').forEach(d => {
    if (d !== modal && d.id !== 'detail-image-view') d.classList.add('hidden');
  });
  modal.classList.remove('hidden');
  // Move focus to first focusable element (prefer close button)
  const focusEl = modal.querySelector('[data-modal-close], [autofocus]') || modal.querySelector(FOCUSABLE_SELECTORS);
  if (focusEl) requestAnimationFrame(() => focusEl.focus());
  trapFocus(modal);
}

// Entry the save-to-folder dialog is acting on. Usually the open entry, but
// the index table can save a focused row without opening it.
let _saveTargetEntryId = null;
function openSaveFolderModal(entryId) {
  _saveTargetEntryId = entryId || AppState.selectedEntryId;
  if (!_saveTargetEntryId) return;
  if (!currentUser) {
    const entry = archiveData.find(e => e.id === _saveTargetEntryId);
    requireAuth(window.location.pathname + window.location.hash, entry ? `Sign in to save ${entry.title || entry.id} to a folder.` : null);
    return;
  }
  openModal('save-folder-modal');
  renderSaveFolderModal();
}

// ── CITATIONS (Phase 3 — multi-format export) ──
function openCiteModal(entryId) {
  const entry = archiveData.find(e => e.id === (entryId || AppState.selectedEntryId));
  if (!entry) return;
  const modal = $('cite-modal');
  if (!modal) return;

  const url   = `${window.location.origin}/entry/${entry.id}`;
  const brand = entry.tags?.brand || entry.id;
  const year  = entry.year || '';
  const season = entry.season ? entry.season + ' ' : '';
  const collectionTitle = entry.title
    ? entry.title
    : `${brand} ${season}${year}`.trim();
  const subtitle = entry.subtitle ? `: ${entry.subtitle}` : '';
  const fullTitle = collectionTitle + subtitle;
  // The citation date is when the entry was published on the site, never the
  // collection's year: "THE LEXICON (1999)" told a marker the page was
  // written in 1999. `published` comes from the entry file (first commit).
  const now = new Date();
  const pubDate = entry.published ? new Date(`${entry.published}T12:00:00Z`) : now;
  const pubYear = pubDate.getUTCFullYear();
  const ukDate = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });     // 17 November 2026
  const usDate = (d) => d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });     // November 17, 2026
  const mlaDate = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).replace(/ (\w{3}) /, (m, mon) => ` ${mon}${mon === 'May' ? '' : '.'} `); // 17 Nov. 2026
  const accessIso = now.toISOString().slice(0, 10);
  const siteName = 'THE LEXICON';
  const author = { last: 'Sanchez Dela Cruz', first: 'Angelo', initial: 'A.' };

  // Chicago Manual of Style 17th ed. (notes and bibliography, web page)
  const chicago =
    `${author.last}, ${author.first}. "${fullTitle}." ${siteName}, ${usDate(pubDate)}. ${url}.`;

  // MLA 9th edition
  const mla =
    `${author.last}, ${author.first}. "${fullTitle}." ${siteName}, ${mlaDate(pubDate)}, ${url.replace(/^https?:\/\//, '')}. Accessed ${mlaDate(now)}.`;

  // APA 7th edition
  const apa =
    `${author.last}, ${author.initial} (${pubYear}, ${pubDate.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}). ${fullTitle}. ${siteName}. ${url}`;

  // Harvard (UK: day month year)
  const harvard =
    `${author.last}, ${author.initial} (${pubYear}) ${fullTitle}. ${siteName}. Available at: ${url} (Accessed: ${ukDate(now)}).`;

  // BibTeX @misc with stable citekey
  const citekey = `lexicon-${entry.id}`;
  const bibtex =
    `@misc{${citekey},\n` +
    `  author       = {${author.last}, ${author.first}},\n` +
    `  title        = {{${fullTitle.replace(/[{}]/g,'')}}},\n` +
    `  howpublished = {{${siteName}}},\n` +
    `  year         = {${pubYear}},\n` +
    `  urldate      = {${accessIso}},\n` +
    `  note         = {Entry ID: ${entry.id}. Accessed ${ukDate(now)}.},\n` +
    `  url          = {${url}}\n` +
    `}`;

  if ($('cite-chicago')) $('cite-chicago').textContent = chicago;
  if ($('cite-mla'))     $('cite-mla').textContent     = mla;
  if ($('cite-apa'))     $('cite-apa').textContent     = apa;
  if ($('cite-harvard')) $('cite-harvard').textContent = harvard;
  if ($('cite-bibtex'))  $('cite-bibtex').textContent  = bibtex;
  if ($('cite-url'))     $('cite-url').textContent     = url;

  modal.classList.remove('hidden');
  modal.querySelector('[data-modal-close]')?.focus();
  trapFocus(modal);
}

// ── KEYBOARD SHORTCUTS HELP ──
function showKeyboardHelp() {
  const modal = $('kbd-help-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  modal.querySelector('[data-modal-close]')?.focus();
  trapFocus(modal);
}

// ── FOCUS RESTORE ──
// Last element focused outside any modal — updated by focusin listener
// in setupEventListeners(). restoreFocus() returns focus there after a
// modal/lightbox closes so keyboard users don't lose their place.
let _lastNonModalFocus = null;
function restoreFocus() {
  if (_lastNonModalFocus && document.body.contains(_lastNonModalFocus)) {
    try { _lastNonModalFocus.focus(); } catch (e) { /* element no longer focusable */ }
  }
}

// ── FOCUS TRAP ──
// Constrain keyboard focus inside a modal element while it's open.
// Call trapFocus(el) when opening; listener is removed automatically when
// the element gains 'hidden' class (via MutationObserver).
function trapFocus(modal) {
  function getFocusable() { return [...modal.querySelectorAll(FOCUSABLE_SELECTORS)].filter(el => !el.closest('[hidden]') && el.offsetParent !== null); }
  function handler(e) {
    if (e.key !== 'Tab') return;
    const focusable = getFocusable();
    if (!focusable.length) { e.preventDefault(); return; }
    const first = focusable[0];
    const last  = focusable[focusable.length - 1];
    if (e.shiftKey) {
      if (document.activeElement === first) { e.preventDefault(); last.focus(); }
    } else {
      if (document.activeElement === last)  { e.preventDefault(); first.focus(); }
    }
  }
  modal.addEventListener('keydown', handler);
  // Auto-remove when modal is hidden
  const obs = new MutationObserver(() => {
    if (modal.classList.contains('hidden')) {
      modal.removeEventListener('keydown', handler);
      obs.disconnect();
    }
  });
  obs.observe(modal, { attributes: true, attributeFilter: ['class'] });
}

// ── LIGHTBOX ──
let _lightboxZoomed = false;
let _pinchState = null; // { startDist, startScale, startCenter, currentScale, currentX, currentY }
let _pinchHandlersBound = false;

function openLightbox() {
  const entry = archiveData.find(e => e.id === AppState.selectedEntryId);
  if (!entry || !entry.images?.length) return;
  const box = $('image-lightbox');
  if (!box) return;
  box.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  _lightboxZoomed = false;
  renderLightbox();
  // Focus the close button so keyboard users have a home base.
  const closeBtn = $('btn-close-lightbox');
  if (closeBtn) requestAnimationFrame(() => closeBtn.focus());
  trapFocus(box);
  // Pinch handlers are bound once and persist across opens.
  if (!_pinchHandlersBound) bindLightboxPinch();
}
function closeLightbox() {
  const box = $('image-lightbox');
  if (!box) return;
  box.classList.add('hidden');
  document.body.style.overflow = '';
  const img = $('lightbox-image');
  if (img) {
    img.style.transform = '';
    img.style.cursor = '';
    img.style.transformOrigin = '';
  }
  _lightboxZoomed = false;
  _pinchState = null;
  restoreFocus();
}

/** Two-finger pinch-zoom + pan inside the lightbox.
 *  Single-tap stage still closes (handled elsewhere); double-tap on the
 *  image resets to 1x. Range: 1x to 5x. */
function bindLightboxPinch() {
  const stage = $('lightbox-stage');
  const img   = $('lightbox-image');
  if (!stage || !img) return;
  _pinchHandlersBound = true;

  const getDistance = (touches) => {
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.hypot(dx, dy);
  };
  const getCenter = (touches) => ({
    x: (touches[0].clientX + touches[1].clientX) / 2,
    y: (touches[0].clientY + touches[1].clientY) / 2,
  });

  stage.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
      e.preventDefault();
      _pinchState = {
        startDist: getDistance(e.touches),
        startScale: _pinchState?.currentScale || 1,
        currentScale: _pinchState?.currentScale || 1,
        startCenter: getCenter(e.touches),
        currentX: _pinchState?.currentX || 0,
        currentY: _pinchState?.currentY || 0,
      };
    }
  }, { passive: false });

  stage.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2 && _pinchState) {
      e.preventDefault();
      const newDist = getDistance(e.touches);
      const scale = Math.min(5, Math.max(1, _pinchState.startScale * (newDist / _pinchState.startDist)));
      _pinchState.currentScale = scale;
      img.style.transformOrigin = '50% 50%';
      img.style.transform = `translate(${_pinchState.currentX}px, ${_pinchState.currentY}px) scale(${scale})`;
      img.style.transition = 'none';
      _lightboxZoomed = scale > 1.05;
    } else if (e.touches.length === 1 && _pinchState && _pinchState.currentScale > 1.05) {
      // Single-finger pan while zoomed
      e.preventDefault();
    }
  }, { passive: false });

  stage.addEventListener('touchend', (e) => {
    if (e.touches.length === 0 && _pinchState && _pinchState.currentScale <= 1.05) {
      // Snapped back to 1x — fully reset
      img.style.transform = '';
      img.style.transition = 'transform 0.2s ease';
      _pinchState = null;
      _lightboxZoomed = false;
    }
  }, { passive: true });

  // Double-tap to reset zoom (mobile equivalent of click-to-zoom-out)
  let lastTap = 0;
  img.addEventListener('touchend', (e) => {
    const now = Date.now();
    if (now - lastTap < 300 && _lightboxZoomed) {
      e.preventDefault();
      img.style.transform = '';
      img.style.transition = 'transform 0.2s ease';
      _pinchState = null;
      _lightboxZoomed = false;
    }
    lastTap = now;
  }, { passive: false });
}
function renderLightbox() {
  const entry = archiveData.find(e => e.id === AppState.selectedEntryId);
  if (!entry) return;
  const idx = AppState.currentImageIndex;
  const imgs = entry.images || [];
  const current = imgs[idx];
  if (!current) return;
  const img = $('lightbox-image');
  const webp = $('lightbox-image-webp');
  const counter = $('lightbox-counter');
  if (img) {
    if (webp) webp.srcset = resolveImgSrc({ src: webpSrc(current) });
    img.src = resolveImgSrc(current);
    const title = getTranslation(entry.title || entry.id, AppState.language);
    img.alt = `${title} — image ${idx + 1} of ${imgs.length}`;
    img.style.transform = '';
  }
  if (counter) counter.textContent = (idx + 1) + ' / ' + imgs.length;
  _lightboxZoomed = false;
  $('lightbox-stage').style.cursor = 'zoom-in';
}
function navigateLightbox(direction) {
  const entry = archiveData.find(e => e.id === AppState.selectedEntryId);
  if (!entry) return;
  const imgs = entry.images || [];
  if (imgs.length <= 1) return;
  let next = AppState.currentImageIndex + direction;
  if (next < 0) next = imgs.length - 1;
  if (next >= imgs.length) next = 0;
  AppState.currentImageIndex = next;
  renderLightbox();
}
function toggleLightboxZoom(e) {
  const img = $('lightbox-image');
  const stage = $('lightbox-stage');
  if (!img || !stage) return;
  if (_lightboxZoomed) {
    img.style.transform = '';
    stage.style.cursor = 'zoom-in';
    _lightboxZoomed = false;
  } else {
    // Zoom 2.5× toward click point
    const rect = img.getBoundingClientRect();
    const offsetX = e.clientX - rect.left;
    const offsetY = e.clientY - rect.top;
    const originX = (offsetX / rect.width) * 100;
    const originY = (offsetY / rect.height) * 100;
    img.style.transformOrigin = `${originX}% ${originY}%`;
    img.style.transform = 'scale(2.5)';
    stage.style.cursor = 'zoom-out';
    _lightboxZoomed = true;
  }
}

/**
 * Free-text search also looks inside the notes and hotspot text, which are
 * not in database.js. Fetch them once (data/search.json); when they land,
 * re-run any search already on screen so it gains those matches.
 */
function ensureSearchText() {
  if (searchTextLoaded()) return;
  loadSearchText().then(() => {
    invalidateSearchCache();
    if (AppState.searchQuery) refreshContent();
  });
}

function openMobileNotes() {
  const sheet = $('mobile-notes-sheet');
  if (!sheet) return;
  sheet.classList.remove('hidden');
  showMobileNote('provenance');
  requestAnimationFrame(() => $('btn-close-mobile-notes')?.focus());
  trapFocus(sheet);
}

function showMobileNote(type) {
  const entry = archiveData.find(e => e.id === AppState.selectedEntryId);
  if (!entry) return;
  if (!isFullEntry(entry)) {
    const body = $('mobile-notes-body');
    if (body) { body.textContent = 'Loading…'; body.setAttribute('aria-busy', 'true'); }
    loadFullEntry(entry).then(() => {
      body?.removeAttribute('aria-busy');
      const open = !$('mobile-notes-sheet')?.classList.contains('hidden');
      if (isFullEntry(entry) && open && AppState.selectedEntryId === entry.id) showMobileNote(type);
    });
    return;
  }
  if (!entry.notes) return;
  const lang = AppState.language;
  const labels = {
    provenance: getTranslation('note_provenance', lang),
    critique:   getTranslation('note_critique', lang),
    strategy:   getTranslation('note_strategy', lang),
    theory:     getTranslation('note_theory', lang)
  };
  // The same section colours as the desktop notes (index.css --note-*).
  const colors = {
    provenance: { bg: 'var(--note-prov)',   fg: '#000' },
    critique:   { bg: 'var(--note-crit)',   fg: '#000' },
    strategy:   { bg: 'var(--note-strat)',  fg: '#000' },
    theory:     { bg: 'var(--note-theory)', fg: '#000' }
  };
  // Show a tab only for the sections this show has; four fit one row.
  const tabs = [...document.querySelectorAll('.mobile-note-tab')];
  tabs.forEach(t => { t.hidden = !entry.notes[t.dataset.mobileNote]; });
  const tabRow = $('mobile-notes-tabs');
  if (tabRow) tabRow.style.gridTemplateColumns = `repeat(${tabs.filter(t => !t.hidden).length || 1}, minmax(0, 1fr))`;
  if (!entry.notes[type]) type = ['provenance', 'critique', 'strategy', 'theory'].find(k => entry.notes[k]) || type;
  let raw = entry.notes[type] || '';
  let text = getTranslation(raw, lang).replace(/\[cite:\s*\d+\]/g, '').replace(/—/g, ' —').replace(/--/g, ' —').trim();
  const titleEl = $('mobile-notes-title');
  const bodyEl  = $('mobile-notes-body');
  if (titleEl) {
    titleEl.textContent = labels[type] || type.toUpperCase();
    const hdr = titleEl.parentElement;
    if (hdr && colors[type]) {
      hdr.style.background = colors[type].bg;
      hdr.style.color      = colors[type].fg;
    }
  }
  if (bodyEl) bodyEl.textContent = text || '—';
  document.querySelectorAll('.mobile-note-tab').forEach(t => {
    const isActive = t.dataset.mobileNote === type;
    t.setAttribute('aria-selected', String(isActive));
    if (isActive && colors[type]) {
      t.style.background = colors[type].bg;
      t.style.color      = colors[type].fg;
    } else {
      t.style.background = '';
      t.style.color      = '';
    }
  });
}

let _lastHamburgerToggle = 0;
function toggleHamburger(force = false) {
  const panel    = $('index-panel');
  const backdrop = $('drawer-backdrop');
  const btn      = $('btn-hamburger');
  if (!panel || !backdrop || !btn) return;
  // A second tap within 450ms is the same press arriving twice (or an
  // impatient re-tap while the drawer animates). It used to close the
  // drawer the moment it opened, which read as "the menu doesn't work".
  const now = performance.now();
  if (!force && now - _lastHamburgerToggle < 450) return;
  _lastHamburgerToggle = now;
  const isOpen = panel.classList.contains('translate-x-0');
  if (isOpen) {
    panel.classList.remove('translate-x-0');
    panel.classList.add('-translate-x-full');
    backdrop.classList.add('hidden');
    btn.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
    // Give the page back to assistive tech and return focus to the button.
    ['image-panel', 'site-footer'].forEach(id => $(id)?.removeAttribute('inert'));
    if (panel.contains(document.activeElement)) btn.focus();
  } else {
    panel.classList.add('translate-x-0');
    panel.classList.remove('-translate-x-full');
    backdrop.classList.remove('hidden');
    btn.setAttribute('aria-expanded', 'true');
    // Prevent body scroll behind the mobile drawer; desktop is unaffected
    // because the drawer transform is a no-op at lg breakpoint.
    if (!viewportAtLeast(1024)) {
      document.body.style.overflow = 'hidden';
      // While the drawer covers the page, the page behind it is out of
      // reach for keyboard and screen-reader users, and focus moves in.
      ['image-panel', 'site-footer'].forEach(id => $(id)?.setAttribute('inert', ''));
      requestAnimationFrame(() => {
        const first = [...panel.querySelectorAll('a[href], button, input, select, [tabindex="0"]')].find(el => el.offsetParent);
        if (first) first.focus({ preventScroll: true });
      });
    }
    // Drawer was just opened on mobile: fill in the show list it skipped
    // while hidden (see render-grid.js renderEntryList guard). Only that
    // list: this used to fire a full refresh (grid, featured strip, index
    // table), which froze the page for ~1s on a laptop and longer on a
    // phone before the drawer appeared. Wait two frames so the slide-in
    // starts first and the tap gets an immediate response.
    if (!viewportAtLeast(1024)) {
      requestAnimationFrame(() => requestAnimationFrame(() => renderEntryList(archiveData, callbacks)));
    }
  }
}

function toggleTheme() {
  // Switch every colour in the same frame. Component transitions (buttons,
  // cards, borders) would otherwise animate at different speeds, leaving
  // some text in the old theme's colour for a moment.
  const root = document.documentElement;
  root.classList.add('theme-switching');
  const isDark = root.classList.toggle('dark');
  void root.offsetWidth; // apply the new colours with transitions off
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('theme-switching')));
  try { localStorage.setItem('lexicon-theme', isDark ? 'dark' : 'light'); } catch(e) {}
  // Reflect theme in <meta name="theme-color"> so mobile chrome matches.
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', isDark ? '#000000' : '#FAF9F6');
  showToast(isDark ? 'Dark mode' : 'Light mode');
  refreshUI();
}

// LANG_DISPLAY kept for getTranslation toast fallback (legacy JSON path)
const LANG_DISPLAY = {
  'en':    'English', 'en-gb': 'English (GB)', 'en-us': 'English (US)',
  'fr':    'Français', 'it': 'Italiano', 'es': 'Español', 'de': 'Deutsch',
  'pt':    'Português', 'ru': 'Русский', 'zh': '中文', 'ja': '日本語', 'ko': '한국어'
};

// The strings this language's file actually translates (not English copies).
// Some entries are lists of paragraphs, such as the legal text.
function ownStrings(code) {
  const english = new Set(Object.entries(translations.en).flat(2));
  return Object.values(translations[code] || {}).flat()
    .filter(s => typeof s === 'string' && !english.has(s));
}

/**
 * Central language-change handler.
 * 1. Restores DOM to English originals.
 * 2. Re-renders JS-controlled strings (getTranslation falls back to English
 *    for any language without a full JSON file, which is intentional).
 * 3. Fires DOM-level translation via Google's unofficial API.
 */
async function applyLanguage(code) {
  await loadLanguage(code); // its strings, before anything re-renders
  // Restore DOM so the translator always works from English source
  domRestore();
  refreshUI();
  // If detail view is open, re-render it so JS-rendered labels (from t())
  // update to the new language — domRestore/domTranslate only covers text
  // nodes the translator touched, not labels rendered directly by the JS.
  if (AppState.selectedEntryId) {
    openDetail(AppState.selectedEntryId, AppState.currentImageIndex, archiveData, callbacks);
  }
  const langEntry  = ALL_LANGS.find(l => l.code === code);
  const langName   = langEntry?.label || code.toUpperCase();
  const googleCode = GOOGLE_LANG[code] || code;
  const toggleBtn  = $('btn-lang-toggle');
  const labelEl    = $('btn-lang-toggle-label');
  if (toggleBtn) toggleBtn.setAttribute('aria-label', `Language: ${langName}. Select language`);
  if (labelEl) labelEl.textContent = code.toUpperCase() + ' ▾';
  document.documentElement.lang = googleCode || code;

  if (code === 'en') {
    showToast('English');
    return;
  }

  // Show a loading indicator so users know translation is in progress
  if (labelEl) labelEl.textContent = '⋯ ▾';
  showToast('Translating…');
  try {
    await domTranslate(googleCode, ownStrings(code));
    if (labelEl) labelEl.textContent = code.toUpperCase() + ' ▾';
    showToast(langName + ' ✓');
  } catch (_) {
    if (labelEl) labelEl.textContent = code.toUpperCase() + ' ▾';
    showToast(langName + ' — partial translation (UI strings only)');
  }
}

function renderLangDropdown() {
  const dd = $('lang-dropdown');
  if (!dd) return;
  // Say what switching changes: the menus, not (yet) every note. A page that
  // turned half French with no warning felt broken.
  dd.innerHTML = `<li role="none" class="px-3 py-2 t-mono-xs font-mono leading-relaxed opacity-80 border-b border-current/20 normal-case tracking-normal">Interface language. Menus change; show notes stay in English unless translated. Your browser's translate option covers the rest.</li>` + ALL_LANGS.map(({ code, label }) => {
    const isActive = code === AppState.language;
    const activeClass = isActive ? 'bg-black text-white dark:bg-acid dark:text-onacid' : 'hover:bg-black/10 dark:hover:bg-white/10';
    return `<button type="button" role="option" aria-selected="${isActive}" data-lang-code="${code}" lang="${code}" class="w-full text-left px-3 py-2 min-h-[44px] t-mono-xs font-mono tracking-widest ${activeClass} transition-colors flex items-center justify-between gap-3 focus-ring">
      <span>${label}</span> <span class="opacity-50 text-[0.5rem] uppercase" aria-hidden="true">${code.toUpperCase()}</span>
    </button>`;
  }).join('');
  dd.querySelectorAll('[data-lang-code]').forEach(btn => {
    btn.addEventListener('click', () => {
      const code = btn.getAttribute('data-lang-code');
      if (!code || code === AppState.language) {
        dd.classList.add('hidden');
        return;
      }
      AppState.language = code;
      try { localStorage.setItem('lexicon-lang', code); } catch(e) {}
      dd.classList.add('hidden');
      $('btn-lang-toggle')?.setAttribute('aria-expanded', 'false');
      applyLanguage(code);
    });
  });
}

function toggleLangDropdown() {
  const dd = $('lang-dropdown');
  const btn = $('btn-lang-toggle');
  if (!dd) return;
  const isHidden = dd.classList.contains('hidden');
  dd.classList.toggle('hidden');
  if (btn) btn.setAttribute('aria-expanded', isHidden ? 'true' : 'false');
  // When opening, move focus to the currently selected option (or first).
  if (isHidden) {
    const selected = dd.querySelector('[aria-selected="true"]') || dd.querySelector('[role="option"]');
    if (selected) requestAnimationFrame(() => selected.focus());
  }
}

// Keyboard navigation for lang dropdown (listbox semantics).
document.addEventListener('keydown', (e) => {
  const dd = document.getElementById('lang-dropdown');
  if (!dd || dd.classList.contains('hidden')) return;
  if (!dd.contains(document.activeElement)) return;
  const options = Array.from(dd.querySelectorAll('[role="option"]'));
  if (!options.length) return;
  const idx = options.indexOf(document.activeElement);
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    options[(idx + 1) % options.length].focus();
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    options[(idx - 1 + options.length) % options.length].focus();
  } else if (e.key === 'Home') {
    e.preventDefault();
    options[0].focus();
  } else if (e.key === 'End') {
    e.preventDefault();
    options[options.length - 1].focus();
  } else if (e.key === 'Escape') {
    e.preventDefault();
    dd.classList.add('hidden');
    document.getElementById('btn-lang-toggle')?.setAttribute('aria-expanded', 'false');
    document.getElementById('btn-lang-toggle')?.focus();
  }
});

function toggleLanguage() {
  const codes = ALL_LANGS.map(l => l.code);
  let idx = codes.indexOf(AppState.language);
  idx = (idx + 1) % codes.length;
  AppState.language = codes[idx];
  try { localStorage.setItem('lexicon-lang', AppState.language); } catch(e) {}
  applyLanguage(AppState.language);
}

function renderFoldersView() {
  const container = $('folders-grid');
  if (!container) return;
  container.innerHTML = '';
  if (AppState.archivalFolders.length === 0) {
    container.innerHTML = `<p class="t-mono-xs font-mono uppercase opacity-40">${getTranslation('folder_no_detected', AppState.language)}</p>`;
    return;
  }
  AppState.archivalFolders.forEach(fol => {
    const card = document.createElement('div');
    card.className = 'bg-bone dark:bg-darkBase border border-black dark:border-white p-6 cursor-crosshair hover:bg-black hover:text-white dark:hover:bg-acid dark:hover:text-onacid transition-all focus-ring';
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    card.setAttribute('aria-label', `Open folder ${fol.name}, ${fol.lookIds ? fol.lookIds.length : 0} entries`);
    card.innerHTML = `
      <div class="flex items-baseline justify-between mb-4">
        <h3 class="text-xs font-bold font-mono uppercase tracking-[0.1em]">${escapeHtml(fol.name)}</h3>
        <button type="button" class="btn-export-fol t-mono-xs font-mono uppercase opacity-40 hover:opacity-100 underline focus-ring min-h-[44px] px-1" aria-label="Export folder ${escapeHtml(fol.name)} as JSON">EXPORT_JSON</button>
      </div>
      <p class="t-mono-xs font-mono opacity-60 mb-4">${fol.notes ? escapeHtml(fol.notes) : getTranslation('no_obs_logged', AppState.language)}</p>
      <div class="flex gap-6 t-mono-xs font-mono uppercase opacity-50">
        <span>${fol.lookIds ? fol.lookIds.length : 0} ${getTranslation('artifacts_count', AppState.language)}</span>
        <span>${new Date(fol.createdAt).toLocaleDateString()}</span>
      </div>
    `;
    const open = () => {
      AppState.activeFolderId = fol.id;
      switchView('grid', callbacks);
      showToast(getTranslation('toast_browsing', AppState.language) + ' ' + fol.name);
    };
    card.addEventListener('click', (e) => {
      if (e.target.classList.contains('btn-export-fol')) { e.stopPropagation(); exportFolder(fol.id); return; }
      open();
    });
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        if (e.target.classList.contains('btn-export-fol')) return;
        e.preventDefault();
        open();
      }
    });
    container.appendChild(card);
  });
}

function renderSaveFolderModal() {
  const container = $('folder-list-container');
  if (!container) return;
  container.innerHTML = '';
  if (AppState.archivalFolders.length === 0) {
    container.innerHTML = `<p class="t-mono-xs font-mono uppercase opacity-40">${getTranslation('folder_no_existing', AppState.language)}</p>`;
    return;
  }
  AppState.archivalFolders.forEach(fol => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'w-full text-left border border-black/10 dark:border-white/10 p-3 t-mono-xs font-mono uppercase tracking-widest hover:bg-black hover:text-white dark:hover:bg-acid dark:hover:text-onacid transition-colors flex justify-between items-center focus-ring';
    const count = fol.lookIds ? fol.lookIds.length : 0;
    btn.setAttribute('aria-label', `Save to folder ${fol.name}, ${count} entries`);
    btn.innerHTML = `<span>${escapeHtml(fol.name)}</span><span class="opacity-40" aria-hidden="true">${count}</span>`;
    btn.addEventListener('click', () => {
      saveToFolder(fol.id, _saveTargetEntryId || AppState.selectedEntryId, callbacks);
      const modal = $('save-folder-modal');
      if (modal) modal.classList.add('hidden');
      restoreFocus();
    });
    container.appendChild(btn);
  });
}

function exportFolder(folId) {
  const fol = AppState.archivalFolders.find(f => f.id === folId);
  if (!fol) return;
  const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(fol, null, 2));
  const a = document.createElement('a');
  a.setAttribute('href', dataStr);
  // Folder names are free text; keep the filename valid on every system.
  const safeName = String(fol.name || 'folder').toLowerCase().replace(/[^a-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'folder';
  a.setAttribute('download', `lexicon_folder_${safeName}.json`);
  a.click();
}

function exportAllFolders() {
  const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(AppState.archivalFolders, null, 2));
  const a = document.createElement('a');
  a.setAttribute('href', dataStr);
  a.setAttribute('download', 'lexicon_all_folders.json');
  a.click();
}

// Floating image preview that appears when hovering an entry-item on desktop.
// A single <div> is reused for all entries to avoid per-item DOM cost.
function initEntryHoverPreview() {
  if (!viewportAtLeast(1024)) return; // desktop only

  const preview = document.createElement('div');
  preview.id = 'entry-hover-preview';
  preview.setAttribute('aria-hidden', 'true');
  document.body.appendChild(preview);

  const img = document.createElement('img');
  img.decoding = 'async';
  img.loading = 'lazy';
  preview.appendChild(img);

  let currentSrc = '';

  const panel = $('index-panel');
  if (!panel) return;

  const hide = () => {
    preview.classList.remove('visible');
    currentSrc = '';
  };

  // One handler, driven by pointer movement. The preview used to be made
  // visible on (captured) mouseenter but only positioned on mousemove, so
  // it first appeared at 0,0 — on top of the logo — and the captured
  // mouseleave of every child element hid and re-showed it as the pointer
  // crossed the row's own text and thumbnail.
  panel.addEventListener('mousemove', (e) => {
    const item = e.target.closest('.entry-item');
    const src = item?.dataset.thumb;
    if (!src) { hide(); return; }
    const rect = panel.getBoundingClientRect();
    preview.style.top = Math.max(8, Math.min(e.clientY - 40, window.innerHeight - 160)) + 'px';
    preview.style.left = (rect.right + 8) + 'px';
    if (src !== currentSrc) { currentSrc = src; img.src = src; }
    preview.classList.add('visible');
  });

  panel.addEventListener('mouseleave', hide);
}

function initMobileGestures() {
  if (viewportAtLeast(1024)) return;

  // Swiping between images is handled by render-detail.js on the image
  // wrapper itself. A second handler used to live here on the whole detail
  // view; a swipe over the image bubbled through both, so every swipe moved
  // two images instead of one.

  // ── Swipe left on index panel to close the drawer ────────────────────
  const drawer = $('index-panel');
  if (drawer) {
    let sx = 0, sy = 0, dragging = false;
    drawer.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      dragging = true;
    }, { passive: true });
    drawer.addEventListener('touchend', (e) => {
      if (!dragging || e.changedTouches.length !== 1) return;
      dragging = false;
      const dx = e.changedTouches[0].clientX - sx;
      const dy = e.changedTouches[0].clientY - sy;
      // Swipe left > 70px and predominantly horizontal → close drawer
      if (dx < -70 && Math.abs(dy) < Math.abs(dx) * 0.6) {
        const isOpen = drawer.classList.contains('translate-x-0');
        if (isOpen) toggleHamburger();
      }
    }, { passive: true });
  }
}

// ── Keyboard and screen-reader navigation ────────────────────────────────
function setupAccessibleNavigation() {
  // Skip links move focus, not just the scroll position. A target that is
  // hidden right now (the footer, the grid while a show is open) falls back
  // to the main content.
  document.querySelectorAll('.skip-link').forEach(link => link.addEventListener('click', (e) => {
    const target = document.querySelector(link.getAttribute('href'));
    e.preventDefault();
    const visible = target && target.offsetParent !== null;
    const dest = visible ? target : document.getElementById('image-panel');
    focusRegion(dest);
    dest?.scrollIntoView({ block: 'start', behavior: scrollMotion() });
  }));
  // Escape closes the phone menu and returns focus to its button.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const panel = $('index-panel');
    if (!viewportAtLeast(1024) && panel?.classList.contains('translate-x-0')) {
      e.preventDefault();
      toggleHamburger(true);
      $('btn-hamburger')?.focus();
    }
  });
}
