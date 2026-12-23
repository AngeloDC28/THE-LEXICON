/**
 * hotspots.js
 * Owns all hotspot click interactions: desktop floating payload + mobile bottom sheet.
 *
 * Click events are handled here via a single delegated listener on #detail-image-view.
 * render-detail.js keeps only mouseenter/mouseleave for the desktop hover preview.
 */
import { $, escapeHtml } from './core-utils.js?v=9412ae9';
import { AppState } from './core-state.js?v=9412ae9';
import { getTranslation } from './translations.js?v=9412ae9';
import { focusOn, resetZoom } from './image-gestures.js?v=9412ae9';
import { loadFullEntry, isFullEntry } from './entry-data.js?v=9412ae9';

let _archiveData = [];
let _triggerBtn = null;

export function initHotspotInteractions(archiveData) {
  if (Array.isArray(archiveData)) _archiveData = archiveData;

  const detailView = $('detail-image-view');
  if (!detailView) return;

  detailView.addEventListener('click', (e) => {
    const btn = e.target.closest('.hotspot-btn');
    if (btn) {
      e.stopPropagation();
      _triggerBtn = btn;
      const idx = parseInt(btn.dataset.index, 10);
      toggleHotspot(idx);
    }
  });

  // Step through the current photo's notes from inside the sheet.
  const step = (dir) => {
    if (_tour) { tourStep(dir); return; }
    const entry = _archiveData.find(e => e.id === AppState.selectedEntryId);
    const n = entry?.images?.[AppState.currentImageIndex]?.hotspots?.length || 0;
    if (n < 2 || AppState.activeHotspot === null) return;
    _triggerBtn = document.querySelector(`.hotspot-btn[data-index="${(AppState.activeHotspot + dir + n) % n}"]`) || _triggerBtn;
    showHotspot((AppState.activeHotspot + dir + n) % n);
  };
  $('btn-hotspot-prev')?.addEventListener('click', () => step(-1));
  $('btn-hotspot-next')?.addEventListener('click', () => step(1));

  const closeSheetBtn = $('btn-close-hotspot-sheet');
  if (closeSheetBtn) {
    closeSheetBtn.addEventListener('click', () => cleanupHotspots());
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && AppState.activeHotspot !== null) {
      e.preventDefault();
      cleanupHotspots();
    }
  });
}

export function toggleHotspot(index) {
  if (AppState.activeHotspot === index) {
    cleanupHotspots();
  } else {
    showHotspot(index);
  }
}

function showHotspot(index) {
  AppState.activeHotspot = index;

  const entry = _archiveData.find(e => e.id === AppState.selectedEntryId);
  if (!entry) return;
  const imgs = entry.images || [{ src: entry.imageUrl }];
  const hotspots = imgs[AppState.currentImageIndex]?.hotspots || entry.hotspots || [];
  const spot = hotspots[index];
  if (!spot) return;

  // Tapped before the show's text arrived: show it once it does (the fetch
  // was started when the show opened, so this is a short wait).
  if (!isFullEntry(entry)) {
    loadFullEntry(entry).then(() => {
      if (isFullEntry(entry) && AppState.activeHotspot === index && AppState.selectedEntryId === entry.id) showHotspot(index);
    });
  }

  // Translation keys are the raw English text, so look up before cleaning.
  let text = getTranslation(spot.description || '', AppState.language);
  text = text.replace(/\[cite:\s*\d+\]/g, '').replace(/—/g, ' —').replace(/--/g, ' —').trim();

  if (window.innerWidth < 1024) {
    // Mobile: slide-up bottom sheet with scrollable, readable text
    const sheet = $('mobile-hotspot-sheet');
    const labelEl = $('mobile-hotspot-sheet-label');
    const bodyEl = $('mobile-hotspot-sheet-body');
    if (sheet && labelEl && bodyEl) {
      const lang = AppState.language;
      labelEl.textContent = String(getTranslation(spot.label || '', lang) || '').toUpperCase();
      bodyEl.textContent = text;
      bodyEl.scrollTop = 0;
      // "Note 2 of 3" with Prev / Next, when the photo has more than one note.
      const nav = $('mobile-hotspot-sheet-nav');
      const count = $('mobile-hotspot-sheet-count');
      if (nav) nav.hidden = hotspots.length < 2;
      if (count) count.textContent = `Note ${index + 1} of ${hotspots.length}`;
      const wasOpen = sheet.classList.contains('open');
      sheet.setAttribute('aria-hidden', 'false');
      sheet.classList.add('open');
      // On first open, move focus to the close button so keyboard users can
      // dismiss the sheet; when stepping, leave it on the Prev/Next button.
      const closeBtn = $('btn-close-hotspot-sheet');
      if (closeBtn && !wasOpen) requestAnimationFrame(() => closeBtn.focus());
    }
  } else {
    // Desktop: permanent floating payload
    const payload = $('analytical-payload');
    const content = $('payload-content');
    if (payload && content) {
      content.innerHTML = `
        <div class="t-mono-xs font-bold mb-2 border-b border-black/10 pb-1">${escapeHtml(String(spot.label || '').toUpperCase())}</div>
        <div class="t-mono-xs leading-relaxed">${escapeHtml(text)}</div>
      `;
      payload.classList.remove('hidden');
      payload.classList.add('permanent-payload', 'expand-active');
      payload.onclick = (e) => {
        e.stopPropagation();
        cleanupHotspots();
      };
      placePayload(document.querySelector(`.hotspot-btn[data-index="${index}"]`));
    }
  }

  document.querySelectorAll('.hotspot-btn').forEach((btn) => {
    if (parseInt(btn.dataset.index, 10) === index) btn.classList.add('active');
    else btn.classList.remove('active');
  });
}

export function cleanupHotspots() {
  if (_tour) endTour();
  const prevTrigger = _triggerBtn;
  _triggerBtn = null;
  AppState.activeHotspot = null;
  document.querySelectorAll('.hotspot-btn').forEach(btn => btn.classList.remove('active'));

  const sheet = $('mobile-hotspot-sheet');
  if (sheet) {
    sheet.classList.remove('open');
    sheet.setAttribute('aria-hidden', 'true');
    // Return focus to the hotspot button that opened the sheet
    if (prevTrigger) requestAnimationFrame(() => prevTrigger.focus());
  }

  const payload = $('analytical-payload');
  if (payload) {
    payload.classList.remove('permanent-payload', 'expand-active');
    payload.classList.add('hidden');
  }
  hidePayloadLeader();
}

/**
 * placePayload — put the annotation card in the empty space beside the
 * image, never on the image itself, and draw a leader line from the hotspot
 * to it (the way a museum label points at a detail).
 *
 * The card used to sit over the bottom-left corner of the photograph,
 * covering part of the look being annotated. Now it goes in whichever
 * gutter of the image stage is on the hotspot's side; if that gutter is too
 * narrow it tries the other one; and if the window leaves no gutter at all
 * it sits over the notes column instead — still off the image.
 */
const PAYLOAD_MIN_W = 220;
const PAYLOAD_MAX_W = 340;
const GUTTER_INSET = 56; // keeps clear of the prev/next image arrows

export function placePayload(btn) {
  const payload = $('analytical-payload');
  const sector = $('detail-image-sector');
  const wrapper = $('detail-image-wrapper');
  if (!payload || !sector || !wrapper || !btn) return;
  if (window.innerWidth < 1024) return; // mobile uses the bottom sheet

  // Live in the stage, not inside the image wrapper.
  if (payload.parentElement !== sector) sector.appendChild(payload);
  payload.classList.add('payload-docked');

  const s = sector.getBoundingClientRect();
  const img = wrapper.getBoundingClientRect();
  const hot = btn.getBoundingClientRect();
  const hx = hot.left + hot.width / 2;
  const hy = hot.top + hot.height / 2;

  const leftGutter = img.left - s.left - GUTTER_INSET - 16;
  const rightGutter = s.right - img.right - GUTTER_INSET - 16;
  const preferLeft = hx < img.left + img.width / 2;
  const order = preferLeft ? ['left', 'right'] : ['right', 'left'];
  let side = order.find(sd => (sd === 'left' ? leftGutter : rightGutter) >= PAYLOAD_MIN_W) || null;

  let width, left;
  if (side) {
    width = Math.min(PAYLOAD_MAX_W, side === 'left' ? leftGutter : rightGutter);
    left = side === 'left' ? img.left - 16 - width : img.right + 16;
  } else {
    // No usable gutter: sit over the notes column, just past the stage.
    const sidebar = $('detail-metadata-sidebar');
    const sb = sidebar ? sidebar.getBoundingClientRect() : null;
    side = 'sidebar';
    width = sb ? Math.min(PAYLOAD_MAX_W, sb.width - 32) : PAYLOAD_MIN_W;
    left = sb ? sb.left + 16 : s.right - width - 16;
  }

  payload.style.width = width + 'px';
  payload.style.maxWidth = width + 'px';
  // Measure at the final width, then centre on the hotspot and clamp.
  const h = payload.offsetHeight;
  const top = Math.max(s.top + 12, Math.min(hy - h / 2, s.bottom - h - 12));
  payload.style.left = (left - s.left) + 'px';
  payload.style.top = (top - s.top) + 'px';

  // Leader line from the hotspot to the card's near edge.
  let leader = $('payload-leader');
  if (!leader) {
    leader = document.createElement('div');
    leader.id = 'payload-leader';
    leader.setAttribute('aria-hidden', 'true');
    sector.appendChild(leader);
  }
  const cardOnLeft = left + width / 2 < hx;
  const ex = cardOnLeft ? left + width : left;
  const ey = Math.max(top + 16, Math.min(hy, top + h - 16));
  const dx = ex - hx, dy = ey - hy;
  leader.style.left = (hx - s.left) + 'px';
  leader.style.top = (hy - s.top) + 'px';
  leader.style.width = Math.hypot(dx, dy) + 'px';
  leader.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
  leader.classList.add('visible');
}

export function hidePayloadLeader() {
  $('payload-leader')?.classList.remove('visible');
}

// A resize moves the image and its gutters: re-dock the open card (once per
// frame) so it follows the hotspot instead of closing on the reader.
let _resizeRaf = 0;
window.addEventListener('resize', () => {
  cancelAnimationFrame(_resizeRaf);
  _resizeRaf = requestAnimationFrame(() => {
    const payload = $('analytical-payload');
    if (!payload || payload.classList.contains('hidden')) { hidePayloadLeader(); return; }
    const btn = AppState.activeHotspot !== null
      ? document.querySelector(`.hotspot-btn[data-index="${AppState.activeHotspot}"]`)
      : null;
    if (btn && window.innerWidth >= 1024) placePayload(btn);
    else hidePayloadLeader();
  });
});

// ── "Look closer" (mobile spec 4.5) ───────────────────────────────────────
// The toolbar's Look closer button walks through every note on every look of
// the show, in order: the photo zooms onto each note's spot and the note sheet
// shows its text, with Prev / Next stepping across looks. The crosshair being
// read stays bright, the others dim. ✕, swipe-down or Back on the sheet end it
// (they all go through cleanupHotspots), and so does changing look by hand.
let _tour = false;
let _pendingNote = null;   // note to show once the next look has drawn

const notesOf = (entry, look) => entry?.images?.[look]?.hotspots || [];
const currentEntry = () => _archiveData.find(e => e.id === AppState.selectedEntryId);

function setTourButton(on) {
  const btn = $('btn-toggle-hotspots-mobile');
  if (btn) btn.setAttribute('aria-pressed', String(on));
}

/** Disable Look closer on a show with no notes at all. Called on every open. */
export function syncLookCloser() {
  const btn = $('btn-toggle-hotspots-mobile');
  const entry = currentEntry();
  if (btn) btn.disabled = !(entry?.images || []).some(im => (im.hotspots || []).length);
}

function showTourNote(index) {
  const entry = currentEntry();
  const look = AppState.currentImageIndex;
  const notes = notesOf(entry, look);
  const spot = notes[index];
  if (!spot) return;
  _triggerBtn = document.querySelector(`.hotspot-btn[data-index="${index}"]`) || _triggerBtn;
  showHotspot(index);
  const wrapper = $('detail-image-wrapper');
  wrapper?.classList.add('is-touring');

  // Where we are in the whole show, and whether there is anywhere to go.
  const looks = entry.images || [];
  const before = looks.slice(0, look).some(im => (im.hotspots || []).length) || index > 0;
  const after = looks.slice(look + 1).some(im => (im.hotspots || []).length) || index < notes.length - 1;
  const nav = $('mobile-hotspot-sheet-nav');
  if (nav) nav.hidden = false;
  const count = $('mobile-hotspot-sheet-count');
  if (count) count.textContent = `Look ${look + 1} · ${index + 1} of ${notes.length}`;
  const prev = $('btn-hotspot-prev'), next = $('btn-hotspot-next');
  if (prev) prev.disabled = !before;
  if (next) { next.textContent = after ? 'Next ›' : 'Done'; next.setAttribute('aria-label', after ? 'Next note' : 'Finish Look closer'); }

  // Bring the photo up under the header, then zoom onto the note's spot in
  // the part of the photo that is above the sheet.
  if (!wrapper) return;
  // Phones scroll the page under the sticky top bar; tablets scroll the show
  // inside its own box.
  const phone = window.matchMedia('(max-width: 767px)').matches;
  const box = $('detail-desktop-stack');
  const top = 8 + (phone ? ($('primary-header')?.offsetHeight || 0) : (box?.getBoundingClientRect().top || 0));
  (phone ? window : box)?.scrollBy({ top: wrapper.getBoundingClientRect().top - top, behavior: 'instant' });
  requestAnimationFrame(() => {
    const sheet = $('mobile-hotspot-sheet');
    const sheetTop = sheet ? sheet.getBoundingClientRect().top : window.innerHeight;
    const visible = sheetTop - wrapper.getBoundingClientRect().top;
    focusOn((Number(spot.x) || 50) / 100, (Number(spot.y) || 50) / 100, 2.5, visible);
  });
}

function tourStep(dir) {
  const entry = currentEntry();
  if (!entry) return;
  const look = AppState.currentImageIndex;
  const next = (AppState.activeHotspot ?? -1) + dir;
  if (next >= 0 && next < notesOf(entry, look).length) { showTourNote(next); return; }
  let l = look + dir;
  while (l >= 0 && l < entry.images.length && !notesOf(entry, l).length) l += dir;
  if (l < 0) return;
  if (l >= entry.images.length) { cleanupHotspots(); return; }   // "Done"
  _pendingNote = dir > 0 ? 0 : notesOf(entry, l).length - 1;
  document.dispatchEvent(new CustomEvent('lexicon:navigate', { detail: { id: entry.id, idx: l } }));
}

export function startTour() {
  const entry = currentEntry();
  if (!entry) return;
  let l = AppState.currentImageIndex;
  while (l < entry.images.length && !notesOf(entry, l).length) l++;
  if (l >= entry.images.length) { l = 0; while (l < entry.images.length && !notesOf(entry, l).length) l++; }
  if (l >= entry.images.length) return;
  _tour = true;
  setTourButton(true);
  if (l === AppState.currentImageIndex) showTourNote(0);
  else {
    _pendingNote = 0;
    document.dispatchEvent(new CustomEvent('lexicon:navigate', { detail: { id: entry.id, idx: l } }));
  }
}

function endTour() {
  _tour = false;
  _pendingNote = null;
  setTourButton(false);
  $('detail-image-wrapper')?.classList.remove('is-touring');
  const next = $('btn-hotspot-next'), prev = $('btn-hotspot-prev');
  if (next) { next.textContent = 'Next ›'; next.setAttribute('aria-label', 'Next note'); }
  if (prev) prev.disabled = false;
  resetZoom();
}

// After a look is drawn: carry the tour on to its note, or end the tour if
// the reader changed look themselves. The crosshairs are added during the
// render, so wait for them.
// Deferred a tick: app.js hands this module the archive in its own listener
// for the same event, which runs after this one.
document.addEventListener('lexicon-detail-opened', () => queueMicrotask(onDetailOpened));
function onDetailOpened() {
  syncLookCloser();
  if (!_tour) return;
  if (_pendingNote === null) { endTour(); return; }
  const want = _pendingNote;
  _pendingNote = null;
  let tries = 0;
  const go = () => {
    if (!_tour) return;
    const drawnFor = $('detail-image-wrapper')?.dataset.hotspotsFor;
    if (drawnFor === `${AppState.selectedEntryId}/${AppState.currentImageIndex}` && document.querySelector(`.hotspot-btn[data-index="${want}"]`)) showTourNote(want);
    else if (++tries < 40) requestAnimationFrame(go);
  };
  requestAnimationFrame(go);
}

export function toggleMobileHotspots() {
  if (_tour) cleanupHotspots();
  else startTour();
}
