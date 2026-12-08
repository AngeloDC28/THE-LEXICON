/**
 * sheet-history.js
 *
 * Phone Back closes the open sheet first (mobile spec §5, "Back button"):
 * Android Back and iOS swipe-back should close a sheet before leaving the
 * show page. Without this, Back from an open notes sheet left the show.
 *
 * Rather than threading history calls through every open/close path, this
 * watches the sheets themselves. When one becomes visible on a phone or
 * tablet, a history entry is pushed for it (same URL). Back pops that entry
 * and we close the sheet with its own close control; closing it any other
 * way (✕, Escape, backdrop) takes the entry back off, so the next Back
 * leaves the page as expected.
 *
 * Imported by app.js before its own popstate listener is registered, so this
 * one runs first and can stop app routing from seeing sheet-only steps.
 */

const SHEETS = [
  { id: 'index-panel', open: (el) => el.classList.contains('translate-x-0'), close: () => document.getElementById('btn-hamburger')?.click() },
  { id: 'mobile-hotspot-sheet', open: (el) => el.classList.contains('open') },
  { id: 'mobile-notes-sheet' },
  { id: 'mobile-filter-sheet' },
  { id: 'connection-matrix' },
  { id: 'cmd-palette' },
  { id: 'auth-modal' },
  { id: 'cite-modal' },
  { id: 'image-lightbox' },
  { id: 'save-folder-modal' },
  { id: 'glossary-modal' },
  { id: 'kbd-help-modal' },
  { id: 'contact-modal' },
  { id: 'privacy-modal' },
  { id: 'terms-modal' },
  // about-modal is left out: it has its own /about URL and routing.
];

const phone = window.matchMedia('(max-width: 1023px)');
const stack = [];     // ids of sheets that own a history entry, newest last
let skipPops = 0;     // pops we caused ourselves (closing via ✕ etc.)

const isOpen = (sheet, el) => (sheet.open ? sheet.open(el) : !el.classList.contains('hidden'));

function closeSheet(sheet, el) {
  if (sheet.close) { sheet.close(); return; }
  const btn = el.querySelector('[data-modal-close], button[aria-label^="Close" i], .mobile-sheet-close');
  if (btn) { btn.click(); return; }
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
}

function onChange(sheet, el) {
  const open = isOpen(sheet, el);
  const i = stack.indexOf(sheet.id);
  if (open && i < 0 && phone.matches) {
    stack.push(sheet.id);
    history.pushState({ ...(history.state || {}), lexSheet: sheet.id }, '', location.href);
  } else if (!open && i >= 0) {
    // Closed from the page itself: remove its history entry if it is on top.
    stack.splice(i, 1);
    if (history.state?.lexSheet === sheet.id) { skipPops++; history.back(); }
  }
}

window.addEventListener('popstate', (e) => {
  if (skipPops > 0) { skipPops--; e.stopImmediatePropagation(); return; }
  if (!stack.length) return;
  // Back while a sheet is open: close it and keep the page where it is.
  const id = stack.pop();
  const sheet = SHEETS.find(s => s.id === id);
  const el = document.getElementById(id);
  e.stopImmediatePropagation();
  if (sheet && el && isOpen(sheet, el)) closeSheet(sheet, el);
});

// ── Swipe down to close (mobile spec §5, Sheets) ─────────────────────────
// The two bottom sheets follow the finger down and close past a threshold,
// or spring back. A drag only starts from the top of the sheet, or anywhere
// when its text is scrolled to the top, so reading by scrolling still works.
const SWIPE_SHEETS = [
  { id: 'mobile-notes-sheet', body: 'mobile-notes-body' },
  { id: 'mobile-hotspot-sheet', body: 'mobile-hotspot-sheet-body' },
];
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function enableSwipeToClose({ id, body }) {
  const el = document.getElementById(id);
  const sheet = SHEETS.find(s => s.id === id);
  if (!el || !sheet) return;
  let startY = null, dy = 0, baseY = 0;
  el.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    const scroller = document.getElementById(body);
    const fromTop = e.touches[0].clientY - el.getBoundingClientRect().top < 64;
    if (!fromTop && scroller && scroller.contains(e.target) && scroller.scrollTop > 0) return;
    startY = e.touches[0].clientY; dy = 0;
    // Where the sheet already sits (the hotspot sheet is lifted above the
    // bottom bar with a transform), so the drag starts from there.
    const t = getComputedStyle(el).transform;
    baseY = t && t !== 'none' ? new DOMMatrixReadOnly(t).m42 : 0;
    el.style.transition = 'none';
  }, { passive: true });
  el.addEventListener('touchmove', (e) => {
    if (startY === null) return;
    dy = Math.max(0, e.touches[0].clientY - startY);
    el.style.transform = dy ? `translateY(${baseY + dy}px)` : '';
  }, { passive: true });
  const end = () => {
    if (startY === null) return;
    startY = null;
    el.style.transition = reduceMotion.matches ? 'none' : 'transform 0.18s ease-out';
    if (dy > 90) {
      closeSheet(sheet, el);
      // Clear the drag offset once the sheet has gone.
      setTimeout(() => { el.style.transform = ''; el.style.transition = ''; }, 200);
    } else {
      el.style.transform = '';
      setTimeout(() => { el.style.transition = ''; }, 200);
    }
  };
  el.addEventListener('touchend', end);
  el.addEventListener('touchcancel', end);
}

function init() {
  for (const sheet of SHEETS) {
    const el = document.getElementById(sheet.id);
    if (!el) continue;
    new MutationObserver(() => onChange(sheet, el)).observe(el, { attributes: true, attributeFilter: ['class', 'aria-hidden'] });
  }
  SWIPE_SHEETS.forEach(enableSwipeToClose);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
