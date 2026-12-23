/**
 * image-gestures.js
 *
 * Touch gestures on the show page's photo (mobile spec 4.4, §5, §7):
 *
 *   swipe left / right   next / previous look, with the photo following the
 *                        finger. Stays inside the show: at the first or last
 *                        look the photo springs back instead of jumping to
 *                        another show.
 *   pinch                zoom 1×–4× around the fingers
 *   one finger, zoomed   pan, kept inside the photo's edges
 *   double-tap           zoom to 2.5× at that point, or back to 1×
 *   − / + buttons        the same zoom without gestures (#detail-zoom-controls)
 *
 * Only touch input is handled (pointerType "touch"); mouse and pen keep the
 * desktop behaviour, including click-to-open the lightbox. Hotspot
 * crosshairs are not scaled: each one is moved with the CSS `translate`
 * property so it stays on its spot of the zoomed photo at its normal size.
 *
 * render-detail.js calls initImageGestures() once and resetZoom() whenever a
 * new look is drawn.
 */
import { $ } from './core-utils.js?v=9412ae9';

const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;
const SWIPE_COMMIT = 60;      // px of horizontal travel that changes look
const TAP_SLOP = 10;          // px a tap may wander
const DOUBLE_TAP_MS = 300;

let wrap = null;
let img = null;
let opts = { canSwipe: () => false, onSwipe: () => {} };
let scale = 1, tx = 0, ty = 0;
const points = new Map();     // pointerId → { x, y }
// Fingers that went down on a hotspot crosshair. A tap there must still open
// the note, so they are left alone, unless another finger joins: then the
// two make a pinch.
const parked = new Map();
let gesture = null;
let lastTap = null;
let swallowClickUntil = 0;
let lastPointerType = '';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const phoneLayout = () => window.matchMedia('(max-width: 1023px)').matches;

function local(p) {
  const r = wrap.getBoundingClientRect();
  return { x: p.x - r.left, y: p.y - r.top, w: r.width, h: r.height };
}

function clampPan() {
  const r = wrap.getBoundingClientRect();
  tx = Math.min(0, Math.max(r.width - scale * r.width, tx));
  ty = Math.min(0, Math.max(r.height - scale * r.height, ty));
}

function apply(animate) {
  if (!img) return;
  const t = animate && !reducedMotion() ? 'transform 0.2s ease, translate 0.2s ease' : 'none';
  const moved = scale > 1.001 || tx !== 0 || ty !== 0;
  img.style.transition = t;
  img.style.transformOrigin = '0 0';
  img.style.transform = moved ? `translate(${tx}px, ${ty}px) scale(${scale})` : '';
  wrap.classList.toggle('is-zoomed', scale > 1.01);
  wrap.querySelectorAll('.hotspot-btn').forEach(b => {
    const x = b.offsetLeft + b.offsetWidth / 2;
    const y = b.offsetTop + b.offsetHeight / 2;
    b.style.transition = t;
    b.style.translate = moved ? `${tx + (scale - 1) * x}px ${ty + (scale - 1) * y}px` : '';
  });
  syncButtons();
}

/** Zoom to `next` keeping the photo point at wrapper-local (cx, cy) still. */
function zoomAt(next, cx, cy, animate) {
  next = Math.min(MAX_SCALE, Math.max(1, next));
  tx = cx - (cx - tx) * (next / scale);
  ty = cy - (cy - ty) * (next / scale);
  scale = next;
  if (scale <= 1.01) { scale = 1; tx = 0; ty = 0; }
  clampPan();
  apply(animate);
}

function syncButtons() {
  const out = $('btn-zoom-out'), inn = $('btn-zoom-in');
  const veiled = !!wrap?.classList.contains('is-veiled');
  if (out) out.disabled = veiled || scale <= 1.01;
  if (inn) inn.disabled = veiled || scale >= MAX_SCALE - 0.01;
}

/**
 * Zoom so the photo point at (fx, fy), as fractions of its width and height,
 * sits in the middle of the part of the photo that is on screen
 * (`visibleHeight` px from its top, e.g. down to an open sheet). Used by the
 * "Look closer" tour in hotspots.js.
 */
export function focusOn(fx, fy, target = 2.5, visibleHeight = null) {
  if (!wrap) return;
  const r = wrap.getBoundingClientRect();
  const vh = Math.max(80, Math.min(r.height, visibleHeight ?? r.height));
  scale = Math.min(MAX_SCALE, Math.max(1, target));
  tx = r.width / 2 - fx * r.width * scale;
  ty = vh / 2 - fy * r.height * scale;
  clampPan();
  apply(true);
}

export function resetZoom() {
  scale = 1; tx = 0; ty = 0;
  points.clear();
  parked.clear();
  gesture = null;
  wrap?.classList.remove('is-dragging');
  apply(false);
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

function startPinch() {
  const [a, b] = [...points.values()];
  gesture = { type: 'pinch', d0: dist(a, b), s0: scale, tx0: tx, ty0: ty, c0: local(mid(a, b)) };
  wrap.classList.remove('is-dragging');
}

function startOne(p, type) {
  gesture = { type, x0: p.x, y0: p.y, tx0: tx, ty0: ty, t0: Date.now(), moved: false };
}

function onDown(e) {
  lastPointerType = e.pointerType;
  if (e.pointerType !== 'touch') return;
  if (wrap.classList.contains('is-veiled')) return;
  if (e.target.closest('.content-note-veil, .floating-payload')) return;
  const onHotspot = !!e.target.closest('.hotspot-btn');
  if (onHotspot && points.size === 0 && parked.size === 0) {
    parked.set(e.pointerId, { x: e.clientX, y: e.clientY });
    return;
  }
  if (parked.size) {
    // A second finger: whichever one was parked on a crosshair joins in.
    for (const [id, pt] of parked) points.set(id, pt);
    parked.clear();
  }
  points.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try { wrap.setPointerCapture(e.pointerId); } catch { /* already released */ }
  if (points.size === 2) startPinch();
  else if (points.size === 1) startOne({ x: e.clientX, y: e.clientY }, scale > 1.01 ? 'pan' : 'maybe');
}

function onMove(e) {
  if (parked.has(e.pointerId)) { parked.set(e.pointerId, { x: e.clientX, y: e.clientY }); return; }
  if (!points.has(e.pointerId) || !gesture) return;
  points.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (gesture.type === 'pinch' && points.size >= 2) {
    const [a, b] = [...points.values()];
    const next = Math.min(MAX_SCALE, Math.max(1, gesture.s0 * (dist(a, b) / gesture.d0)));
    // Keep the photo point that was under the fingers' midpoint under it.
    const c = local(mid(a, b));
    const px = (gesture.c0.x - gesture.tx0) / gesture.s0;
    const py = (gesture.c0.y - gesture.ty0) / gesture.s0;
    scale = next;
    tx = c.x - px * scale;
    ty = c.y - py * scale;
    clampPan();
    apply(false);
    return;
  }

  const dx = e.clientX - gesture.x0;
  const dy = e.clientY - gesture.y0;
  if (Math.abs(dx) > TAP_SLOP || Math.abs(dy) > TAP_SLOP) gesture.moved = true;

  if (gesture.type === 'pan') {
    tx = gesture.tx0 + dx;
    ty = gesture.ty0 + dy;
    clampPan();
    apply(false);
  } else if (gesture.type === 'maybe') {
    if (Math.abs(dx) > TAP_SLOP && Math.abs(dx) > Math.abs(dy) * 1.2) {
      gesture.type = 'swipe';
      wrap.classList.add('is-dragging');
    } else if (Math.abs(dy) > TAP_SLOP) {
      gesture.type = 'scroll';          // the page scrolls (touch-action: pan-y)
    }
  }
  if (gesture.type === 'swipe') {
    const dir = dx < 0 ? 1 : -1;
    tx = opts.canSwipe(dir) ? dx : dx * 0.25;   // resist at the first / last look
    apply(false);
  }
}

function onUp(e) {
  if (parked.delete(e.pointerId)) return;   // a plain tap on a crosshair
  if (!points.has(e.pointerId)) return;
  const p = points.get(e.pointerId);
  points.delete(e.pointerId);
  if (!gesture) return;
  const cancelled = e.type === 'pointercancel';

  if (gesture.type === 'pinch') {
    swallowClickUntil = Date.now() + 400;
    if (points.size === 1) {
      // One finger stays down: carry on as a pan from where it is.
      const [rest] = [...points.values()];
      startOne(rest, scale > 1.01 ? 'pan' : 'maybe');
      gesture.moved = true;
    } else {
      gesture = null;
      if (scale < 1.05) resetZoom(); else apply(false);
    }
    return;
  }

  const g = gesture;
  gesture = null;
  wrap.classList.remove('is-dragging');

  if (g.type === 'swipe') {
    swallowClickUntil = Date.now() + 400;
    const dx = p.x - g.x0;
    const dir = dx < 0 ? 1 : -1;
    if (!cancelled && Math.abs(dx) >= SWIPE_COMMIT && opts.canSwipe(dir)) {
      tx = 0; apply(false);
      opts.onSwipe(dir);
    } else {
      tx = 0; apply(true);
    }
    return;
  }
  if (g.type === 'pan') {
    if (g.moved) swallowClickUntil = Date.now() + 400;
    if (g.moved || cancelled) return;
  }
  if (cancelled || g.moved || g.type === 'scroll') return;

  // A tap. Two in quick succession, close together, toggle zoom.
  const now = Date.now();
  if (lastTap && now - lastTap.t < DOUBLE_TAP_MS && dist(lastTap, p) < 30) {
    lastTap = null;
    swallowClickUntil = now + 400;
    const l = local(p);
    if (scale > 1.01) { scale = 1; tx = 0; ty = 0; apply(true); }
    else zoomAt(DOUBLE_TAP_SCALE, l.x, l.y, true);
  } else {
    lastTap = { t: now, x: p.x, y: p.y };
  }
}

/** Runs before the wrapper's own click handler (lightbox). */
function onClickCapture(e) {
  if (e.target.closest('.hotspot-btn, .content-note-veil, .floating-payload')) return;
  const swallow = Date.now() < swallowClickUntil
    // On phones a tap on the photo no longer opens the full-screen lightbox:
    // the photo zooms in place, and a first tap could be half a double-tap.
    || (lastPointerType === 'touch' && phoneLayout());
  if (swallow) { e.stopImmediatePropagation(); e.preventDefault(); }
}

export function initImageGestures(options) {
  opts = { ...opts, ...options };
  wrap = $('detail-image-wrapper');
  img = $('detail-image');
  if (!wrap || !img || wrap._gesturesBound) return;
  wrap._gesturesBound = true;
  wrap.addEventListener('pointerdown', onDown);
  wrap.addEventListener('pointermove', onMove);
  wrap.addEventListener('pointerup', onUp);
  wrap.addEventListener('pointercancel', onUp);
  wrap.addEventListener('click', onClickCapture, true);

  const zoomCentre = (f) => {
    const r = wrap.getBoundingClientRect();
    zoomAt(scale * f, r.width / 2, r.height / 2, true);
  };
  $('btn-zoom-in')?.addEventListener('click', () => zoomCentre(1.6));
  $('btn-zoom-out')?.addEventListener('click', () => zoomCentre(1 / 1.6));
  window.addEventListener('resize', () => { if (scale !== 1) resetZoom(); });
  syncButtons();
}
