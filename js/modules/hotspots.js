/**
 * hotspots.js
 * Owns all hotspot click interactions: desktop floating payload + mobile bottom sheet.
 *
 * Click events are handled here via a single delegated listener on #detail-image-view.
 * render-detail.js keeps only mouseenter/mouseleave for the desktop hover preview.
 */
import { $, escapeHtml, viewportAtLeast } from './core-utils.js?v=b6f98659';
import { AppState } from './core-state.js?v=b6f98659';
import { getTranslation } from './translations.js?v=b6f98659';
import { loadFullEntry, isFullEntry } from './entry-data.js?v=b6f98659';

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

  if (!viewportAtLeast(1024)) {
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
const PAYLOAD_NARROW_MIN_W = 140; // compact card, used when no gutter fits the full one
const PAYLOAD_MAX_W = 340;
const GUTTER_INSET = 56; // keeps clear of the prev/next image arrows

export function placePayload(btn) {
  const payload = $('analytical-payload');
  const sector = $('detail-image-sector');
  const wrapper = $('detail-image-wrapper');
  if (!payload || !sector || !wrapper || !btn) return;
  if (!viewportAtLeast(1024)) return; // mobile uses the bottom sheet

  // Live in the stack that holds both the stage and the notes column. The
  // stage clips its overflow, so a card placed over the notes column (the
  // no-gutter case below) used to be cut off entirely, leaving only the
  // leader line visible.
  const host = $('detail-desktop-stack') || sector;
  if (payload.parentElement !== host) host.appendChild(payload);
  payload.classList.add('payload-docked');

  const s = sector.getBoundingClientRect();
  const img = wrapper.getBoundingClientRect();
  const hot = btn.getBoundingClientRect();
  const hx = hot.left + hot.width / 2;
  const hy = hot.top + hot.height / 2;

  // Room between the photo and the prev/next arrows (measured, so the card
  // never sits on an arrow); fall back to a fixed inset if they're missing.
  const prev = $('btn-viewer-prev')?.getBoundingClientRect();
  const next = $('btn-viewer-next')?.getBoundingClientRect();
  const leftEdge = prev && prev.width ? prev.right + 4 : s.left + GUTTER_INSET;
  const rightEdge = next && next.width ? next.left - 4 : s.right - GUTTER_INSET;
  const leftGutter = img.left - 10 - leftEdge;
  const rightGutter = rightEdge - (img.right + 10);
  const preferLeft = hx < img.left + img.width / 2;
  const order = preferLeft ? ['left', 'right'] : ['right', 'left'];
  const room = (sd) => (sd === 'left' ? leftGutter : rightGutter);
  let side = order.find(sd => room(sd) >= PAYLOAD_MIN_W) || null;
  // No gutter fits the full card (typically a notes panel is open): use a
  // compact card in the roomier gutter rather than covering the panel.
  let narrow = false;
  if (!side) {
    const best = order.reduce((a, b) => (room(b) > room(a) ? b : a));
    if (room(best) >= PAYLOAD_NARROW_MIN_W) { side = best; narrow = true; }
  }
  payload.classList.toggle('payload-narrow', narrow);

  let width, left;
  if (side) {
    width = Math.min(PAYLOAD_MAX_W, room(side));
    left = side === 'left' ? img.left - 10 - width : img.right + 10;
  } else {
    // No usable gutter: sit just past the stage, over whatever column is
    // next (the open Provenance/Critique/Strategy panel, or the notes
    // column), so the card stays close to its hotspot. It used to skip to
    // the notes column even with a panel open, leaving a long leader line
    // across the panel's text.
    side = 'beside-stage';
    width = Math.max(PAYLOAD_MIN_W, Math.min(PAYLOAD_MAX_W, window.innerWidth - s.right - 32));
    left = Math.min(s.right + 16, window.innerWidth - width - 16);
  }

  payload.style.width = width + 'px';
  payload.style.maxWidth = width + 'px';
  // Measure at the final width, then centre on the hotspot and clamp.
  const h = payload.offsetHeight;
  // Stay below the Provenance / Critique / Strategy buttons if the card
  // would sit under them.
  let minTop = s.top + 12;
  const sq = $('sticky-squares')?.getBoundingClientRect();
  if (sq && sq.width && left < sq.right && left + width > sq.left) minTop = Math.max(minTop, sq.bottom + 10);
  const top = Math.max(minTop, Math.min(hy - h / 2, s.bottom - h - 12));
  const o = host.getBoundingClientRect();
  payload.style.left = (left - o.left) + 'px';
  payload.style.top = (top - o.top) + 'px';

  // Leader line from the hotspot to the card's near edge.
  let leader = $('payload-leader');
  if (!leader) {
    leader = document.createElement('div');
    leader.id = 'payload-leader';
    leader.setAttribute('aria-hidden', 'true');
  }
  if (leader.parentElement !== host) host.appendChild(leader);
  const cardOnLeft = left + width / 2 < hx;
  const ex = cardOnLeft ? left + width : left;
  const ey = Math.max(top + 16, Math.min(hy, top + h - 16));
  const dx = ex - hx, dy = ey - hy;
  leader.style.left = (hx - o.left) + 'px';
  leader.style.top = (hy - o.top) + 'px';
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
    if (btn && viewportAtLeast(1024)) placePayload(btn);
    else hidePayloadLeader();
  });
});

export function toggleMobileHotspots() {
  const btn = $('btn-toggle-hotspots-mobile');
  const detail = $('detail-image-view');
  if (!detail) return;
  const isVisible = detail.classList.contains('show-hotspots');
  detail.classList.toggle('show-hotspots', !isVisible);
  if (isVisible) cleanupHotspots();
  // The button is an icon span + a .btn-label-mobile span. Writing
  // textContent on the button itself wiped both and left a long
  // "HOTSPOTS ON" string that doesn't fit the 65px column — so state is
  // carried by aria-pressed (styled in CSS) and the label is left alone.
  if (btn) btn.setAttribute('aria-pressed', String(!isVisible));
}
