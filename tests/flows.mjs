#!/usr/bin/env node
/**
 * flows.mjs — `npm run test:flows`
 *
 * Phone interaction checks that a static page inspection can't catch.
 * Each flow runs at 375×812 in a fresh, first-visit browser context and
 * fails with a message saying what a reader would have seen go wrong.
 *
 *   1. The page scrolls (not an inner panel), so Safari's bar can collapse.
 *   2. Opening a show from deep in the grid shows it at the top, in the
 *      normal page flow, with exactly one visible <h1>.
 *   3. Back returns to the grid at the same scroll position.
 *   4. The menu opens on the first tap, in Grid and in Timeline.
 *   5. Grid / Timeline / Index never show two views at once.
 *   6. Theme switch: no text left in the old theme's colour.
 *   7. The split data: a show's notes, sources and hotspot text arrive when
 *      it opens; search still finds words that are only in the notes;
 *      database.js stays light.
 *   8. In both themes no text blends into its background (home, a show,
 *      the Provenance / Critique / Strategy panel, the Nexus tabs and the
 *      sign-in box).
 *   9. Phone filter sheet, Save without sign-in, full-screen search with
 *      suggestions, and the Nexus opening on its List view (spec 4.6–4.10).
 *  10. Show-page photo: swipe between looks inside the show without the page
 *      jumping, pinch, double-tap and the − button (spec 4.4, §7).
 *  11. Look closer: the tour zooms onto each note across looks (spec 4.5).
 *  13. Show page: analysis, facts, sources, related and Cite in the page;
 *      the row above the shows; the short menu (spec 4.3, 4.4, 4.10, 4.11).
 *  12. Tab bar: Home / Shows / Saved / Search on browse screens (spec 4.1).
 *
 * Uses the machine's Chrome via playwright-core (see tests/mobile.mjs).
 */
import { chromium } from 'playwright-core';
import { startServer } from './serve.mjs';

// --shard=1/3 runs every third flow (on its own port), so the suite can be
// split into parts that run side by side. Without it, every flow runs.
const [SHARD, SHARDS] = (process.argv.find(a => a.startsWith('--shard='))?.slice(8) || '1/1').split('/').map(Number);
let flowIndex = 0;
const PORT = 4179 + SHARD;
const BASE = `http://localhost:${PORT}`;
const PHONE = { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

const results = [];
const DESKTOP = { viewport: { width: 1440, height: 900 } };
async function flow(name, browser, fn, { desktop = false, reducedMotion = false } = {}) {
  if (flowIndex++ % SHARDS !== SHARD - 1) return;
  const ctx = await browser.newContext({ ...(desktop ? DESKTOP : PHONE), ...(reducedMotion ? { reducedMotion: 'reduce' } : {}) });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  try {
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await fn(page);
    if (errors.length) throw new Error('uncaught error: ' + errors[0]);
    results.push({ name, ok: true });
  } catch (e) {
    results.push({ name, ok: false, why: String(e.message || e).split('\n')[0] });
  } finally {
    await ctx.close();
  }
}
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };
const visibleViews = (page) => page.evaluate(() => ['grid-view', 'index-table-view', 'timeline-view', 'folders-view']
  .filter(id => { const e = document.getElementById(id); return e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0; }));
const tap = async (page, sel) => { await page.locator(sel).first().click(); await page.waitForTimeout(700); };
const toggleTheme = (page) => page.evaluate(() => document.querySelector('[aria-label="Toggle light/dark theme"]').click());

// Every visible piece of text whose colour is too close to the background
// behind it (luminance gap < 0.25, roughly under 3:1). Translucent text and
// backgrounds are composited first: white at 30% on paper is pale grey,
// not white. Text over a photo is skipped (its background can't be read
// reliably; gradients count as decoration), as is text covered by
// something else, and one- or two-character ornaments such as "/"
// separators and arrows.
const lowContrastText = (page) => page.evaluate(() => {
  const rgba = (c) => { const m = c.match(/[\d.]+/g); if (!m) return null; const [r, g, b, a = 1] = m.map(Number); return [r, g, b, a]; };
  const L = ([r, g, b]) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const bgOf = (el) => {
    const layers = [];
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      const img = cs.backgroundImage;
      if (img.includes('url(')) return null; // a photo: unknowable
      // An opaque gradient is the surface: use its first colour. One with
      // transparent stops is an overlay, so look through it.
      const stops = img.includes('gradient') ? img.match(/rgba?\([^)]*\)/g) || [] : [];
      if (stops.length && stops.every(x => (rgba(x)[3] ?? 1) >= 0.95)) { layers.push(rgba(stops[0])); break; }
      const c = rgba(cs.backgroundColor);
      if (c && c[3] > 0) { layers.push(c); if (c[3] >= 0.95) break; }
    }
    let col = (layers.length && layers[layers.length - 1][3] >= 0.95) ? layers.pop() : (rgba(getComputedStyle(document.body).backgroundColor) || [255, 255, 255, 1]);
    while (layers.length) { const t = layers.pop(); col = [0, 1, 2].map(i => t[i] * t[3] + col[i] * (1 - t[3])); }
    return col;
  };
  const bad = [];
  for (const el of document.querySelectorAll('body *')) {
    if (!el.offsetParent && getComputedStyle(el).position !== 'fixed') continue;
    const own = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join('');
    if (own.length < 3 && !/[a-z0-9]/i.test(own)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden') continue;
    let op = 1; for (let e = el; e; e = e.parentElement) op *= +getComputedStyle(e).opacity;
    if (op < 0.05) continue;
    const hit = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + Math.min(r.height / 2, 8))));
    if (hit && !el.contains(hit) && !hit.contains(el)) continue;
    const bg = bgOf(el);
    if (!bg) continue;
    const f = rgba(cs.color);
    if (!f) continue;
    const a = f[3] * op;
    const fg = [0, 1, 2].map(i => f[i] * a + bg[i] * (1 - a));
    if (Math.abs(L(fg) - L(bg)) < 0.25) bad.push(`"${el.textContent.trim().replace(/\s+/g, ' ').slice(0, 30)}" (${el.id || el.className || el.tagName})`);
  }
  return [...new Set(bad)].slice(0, 5);
});

async function main() {
  const server = await startServer(PORT);
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
  try {
    await flow('page scrolls, not an inner panel', browser, async (page) => {
      const s = await page.evaluate(() => {
        const se = document.scrollingElement, ip = document.getElementById('image-panel');
        window.scrollTo({ top: 600, behavior: 'instant' });
        return { doc: se.scrollTop, panelScrollable: ip.scrollHeight > ip.clientHeight + 2 && getComputedStyle(ip).overflowY !== 'visible' };
      });
      expect(s.doc > 0, 'the document did not scroll');
      expect(!s.panelScrollable, '#image-panel is still its own scroll box');
    });

    await flow('open a show from deep in the grid, then Back restores the grid position', browser, async (page) => {
      await tap(page, '#btn-dismiss-orientation');
      await page.evaluate(() => window.scrollTo({ top: 2400, behavior: 'instant' }));
      await page.waitForTimeout(300);
      // Tap a card that is already on screen, as a reader would. (A
      // Playwright click scrolls its target into view first, which would
      // change the position we are trying to measure.)
      const { before, id } = await page.evaluate(() => {
        const card = [...document.querySelectorAll('#image-grid .grid-cell')]
          .find(c => { const r = c.getBoundingClientRect(); return r.top > 80 && r.bottom < innerHeight; });
        const at = document.scrollingElement.scrollTop;
        card.click();
        return { before: at, id: card.dataset.entryId };
      });
      expect(before > 1000, `could not scroll the grid (scrollTop ${before})`);
      await page.waitForTimeout(1500);
      const d = await page.evaluate(() => {
        const dv = document.getElementById('detail-image-view');
        return {
          open: document.getElementById('app-root').classList.contains('detail-mode-active'),
          inFlow: getComputedStyle(dv).position !== 'absolute',
          titleTop: Math.round((document.querySelector('.dmi-title') || dv).getBoundingClientRect().top),
          h1s: [...document.querySelectorAll('h1')].filter(h => h.offsetParent && h.getBoundingClientRect().height > 1).map(h => h.textContent.trim().slice(0, 40)),
          grid: getComputedStyle(document.getElementById('grid-view')).display,
        };
      });
      expect(d.open, `tapping ${id} did not open the show`);
      expect(d.inFlow, 'the show page is still an overlay (position: absolute)');
      expect(d.titleTop >= 0 && d.titleTop < 400, `the show's title is not near the top of the screen (at ${d.titleTop}px)`);
      expect(d.h1s.length === 1, `expected one visible <h1>, found ${d.h1s.length}: ${d.h1s.join(' | ')}`);
      expect(d.grid === 'none', 'the grid is still laid out behind the show');
      await page.goBack();
      await page.waitForTimeout(1500);
      const after = await page.evaluate(() => ({
        open: document.getElementById('app-root').classList.contains('detail-mode-active'),
        top: document.scrollingElement.scrollTop,
      }));
      expect(!after.open, 'Back did not close the show');
      expect(Math.abs(after.top - before) < 60, `Back returned to scroll ${after.top}, not ${before}`);
    });

    await flow('desktop: open a show and Back restores the image panel position', browser, async (page) => {
      await tap(page, '#btn-dismiss-orientation');
      const { before, id } = await page.evaluate(() => {
        const panel = document.getElementById('image-panel');
        panel.scrollTo({ top: 1800, behavior: 'instant' });
        const card = [...document.querySelectorAll('#image-grid .grid-cell')]
          .find(c => { const r = c.getBoundingClientRect(); return r.top > 120 && r.bottom < innerHeight; });
        const at = panel.scrollTop;
        card.click();
        return { before: at, id: card.dataset.entryId };
      });
      expect(before > 1000, `could not scroll the desktop panel (scrollTop ${before})`);
      await page.waitForTimeout(1500);
      expect(await page.evaluate(() => document.getElementById('app-root').classList.contains('detail-mode-active')), `${id} did not open`);
      await page.goBack();
      await page.waitForTimeout(1500);
      const after = await page.evaluate(() => document.getElementById('image-panel').scrollTop);
      expect(Math.abs(after - before) < 60, `desktop Back returned to ${after}, not ${before}`);
    }, { desktop: true });

    await flow('a search link (as on the 404 page) filters the archive', browser, async (page) => {
      const all = await page.evaluate(() => document.querySelectorAll('#image-grid .grid-cell').length);
      await page.goto(BASE + '/#?q=robots', { waitUntil: 'networkidle' });
      await page.waitForTimeout(1000);
      const r = await page.evaluate(() => ({
        n: document.querySelectorAll('#image-grid .grid-cell').length,
        box: document.getElementById('search-input')?.value,
      }));
      expect(r.box === 'robots', `the search box shows "${r.box}", not "robots"`);
      expect(r.n > 0 && r.n < all, `searching "robots" showed ${r.n} of ${all} shows`);
    });

    await flow('menu opens on the first tap, in Grid and in Timeline', browser, async (page) => {
      const openOnce = async (where) => {
        await tap(page, '#btn-hamburger');
        const ok = await page.evaluate(() => {
          const p = document.getElementById('index-panel');
          const r = p.getBoundingClientRect();
          return getComputedStyle(p).display !== 'none' && r.left > -5 && r.width > 200;
        });
        expect(ok, `the menu did not open in ${where}`);
        await tap(page, '#btn-hamburger');
      };
      await openOnce('Grid');
      await tap(page, '#btn-dismiss-orientation');
      await tap(page, '#btn-toggle-timeline');
      await openOnce('Timeline');
    });

    await flow('Grid / Timeline / Index never stack', browser, async (page) => {
      await tap(page, '#btn-dismiss-orientation');
      const steps = [['#btn-mode-index', 'index-table-view'], ['#btn-toggle-timeline', 'timeline-view'], ['#btn-mode-index', 'index-table-view'],
        ['#btn-mode-visual', 'grid-view'], ['#btn-toggle-timeline', 'timeline-view'], ['#btn-toggle-grid', 'grid-view']];
      for (const [sel, want] of steps) {
        await tap(page, sel);
        const v = await visibleViews(page);
        expect(v.length === 1 && v[0] === want, `after ${sel}: showing [${v.join(', ')}], expected ${want}`);
      }
    });

    await flow('theme switch leaves no text in the old colour', browser, async (page) => {
      for (const target of ['light', 'dark']) {
        // On phones the theme button lives in the menu; trigger it directly.
        await page.evaluate(() => document.querySelector('[aria-label="Toggle light/dark theme"]').click());
        await page.waitForTimeout(120); // well inside the old 2.4s lag
        const stuck = await page.evaluate(() => {
          const dark = document.documentElement.classList.contains('dark');
          const lum = (c) => { const m = c.match(/\d+(\.\d+)?/g); if (!m) return null; const [r, g, b] = m.map(Number); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
          const bad = [];
          for (const el of document.querySelectorAll('#index-panel-title, .hero-headline, .hero-sub, .sec-title, .how-step h2')) {
            const r = el.getBoundingClientRect();
            if (!r.width) continue;
            const L = lum(getComputedStyle(el).color);
            if (L !== null && (dark ? L < 0.35 : L > 0.65)) bad.push(el.className || el.id);
          }
          return { dark, bad };
        });
        expect(stuck.bad.length === 0, `switching to ${target}: text still in the old colour: ${stuck.bad.join(', ')}`);
      }
    });

    await flow('both themes: no text blends into its background (home, show page)', browser, async (page) => {
      for (const path of ['/', '/entry/gaultier-ss94']) {
        if (path !== '/') { await page.goto(BASE + path, { waitUntil: 'networkidle' }); await page.waitForTimeout(1000); }
        for (let i = 0; i < 2; i++) {
          const theme = await page.evaluate(() => document.documentElement.classList.contains('dark') ? 'dark' : 'light');
          const bad = await lowContrastText(page);
          expect(bad.length === 0, `${path} in ${theme}: ${bad.join(', ')}`);
          await toggleTheme(page);
          await page.waitForTimeout(300);
        }
      }
    });

    await flow('show text loads on open: notes, sources and hotspot text', browser, async (page) => {
      await page.goto(BASE + '/entry/gaultier-ss94', { waitUntil: 'networkidle' });
      await page.waitForTimeout(800);
      const r = await page.evaluate(() => ({
        notes: [...document.querySelectorAll('#sticky-note-container .brutalist-node .node-body')].map(n => n.textContent.trim().length),
        sources: document.querySelectorAll('#sources-list li').length,
        busy: document.getElementById('sticky-note-container')?.getAttribute('aria-busy'),
      }));
      expect(r.notes.length === 3 && r.notes.every(n => n > 100), `expected three notes with text, got lengths [${r.notes}]`);
      expect(r.sources > 0, 'the sources list is empty');
      expect(r.busy === null, 'the notes are still marked as loading');
      // Tap a hotspot: its sheet must have the note text, not an empty body.
      await page.evaluate(() => { const b = [...document.querySelectorAll('.hotspot-btn')].find(x => x.offsetParent) || document.querySelector('.hotspot-btn'); b?.click(); });
      await page.waitForTimeout(500);
      const sheet = await page.evaluate(() => (document.getElementById('mobile-hotspot-sheet-body')?.textContent || '').trim().length);
      expect(sheet > 40, `the hotspot sheet shows ${sheet} characters of text`);
    });

    await flow('search finds a word that is only inside the notes', browser, async (page) => {
      // Pick, from the data itself, a word that appears in some show's notes
      // or hotspot text but nowhere in database.js, so the match can only
      // come from data/search.json.
      const pick = await page.evaluate(async () => {
        const { archiveData } = await import('/database.js');
        const light = JSON.stringify(archiveData).toLowerCase();
        const text = await (await fetch('/data/search.json')).json();
        for (const [id, t] of Object.entries(text)) {
          for (const w of t.toLowerCase().match(/[a-z]{9,}/g) || []) {
            if (light.includes(w)) continue;
            const ids = Object.keys(text).filter(k => text[k].toLowerCase().includes(w));
            if (ids.length >= 1 && ids.length <= 5) return { w, n: ids.length };
          }
        }
        return null;
      });
      expect(pick, 'could not find a notes-only word to search for');
      await page.goto(BASE + '/#?q=' + pick.w, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1500);
      const n = await page.evaluate(() => document.querySelectorAll('#image-grid .grid-cell').length);
      expect(n === pick.n, `searching "${pick.w}" (only in the notes) showed ${n} shows, expected ${pick.n}`);
    });

    await flow('desktop: typing in the search box finds words that are only in the notes', browser, async (page) => {
      const pick = await page.evaluate(async () => {
        const text = await (await fetch('/data/search.json')).json();
        const db = (await (await fetch('/database.js')).text()).toLowerCase();
        for (const id of Object.keys(text)) for (const w of text[id].toLowerCase().match(/[a-z]{8,}/g) || []) {
          if (!db.includes(w)) return { w, n: Object.values(text).filter(t => t.toLowerCase().includes(w)).length };
        }
        return null;
      });
      expect(pick, 'could not find a notes-only word to search for');
      // Focusing the box fetches the text.
      await page.evaluate((w) => { const i = document.getElementById('search-input'); i.focus(); i.value = w; i.dispatchEvent(new Event('input', { bubbles: true })); }, pick.w);
      await page.waitForTimeout(1500);
      const typed = await page.evaluate(() => document.querySelectorAll('#image-grid .grid-cell').length);
      expect(typed === pick.n, `typing "${pick.w}" showed ${typed} shows, expected ${pick.n}`);
    }, { desktop: true });

    await flow('languages: English downloads no language file; French loads its strings', browser, async (page) => {
      const i18n = [];
      page.on('request', r => { if (r.url().includes('/js/i18n/')) i18n.push(r.url()); });
      await page.goto(BASE + '/', { waitUntil: 'networkidle' });
      await page.waitForTimeout(500);
      expect(i18n.length === 0, 'an English visit downloaded ' + i18n.join(', '));
      await page.evaluate(() => localStorage.setItem('lexicon-lang', 'fr'));
      await page.goto(BASE + '/', { waitUntil: 'networkidle' });
      await page.waitForTimeout(800);
      // Fetched by the app itself (before this test touches anything)...
      expect(i18n.some(u => u.includes('/fr.json')), 'the app did not fetch the French file');
      // ...and loaded into the app's own translations module. (The page's
      // machine translation would turn "ABOUT" French on its own, so the
      // button text alone proves nothing.)
      const r = await page.evaluate(async () => {
        const url = performance.getEntriesByType('resource').map(e => e.name).find(n => n.includes('/js/modules/translations.js'));
        const m = await import(url);
        return { loaded: !!m.translations.fr, about: m.getTranslation('nav_about', 'fr') };
      });
      expect(r.loaded, 'French strings are not in the app');
      expect(r.about && r.about !== 'About', 'nav_about in French is "' + r.about + '"');
    });

    await flow('phone Back closes a sheet before leaving the show', browser, async (page) => {
      // Open the show from the archive, as a reader would, so Back has somewhere to go.
      await page.evaluate(() => document.dispatchEvent(new CustomEvent('lexicon:navigate', { detail: { id: 'gaultier-ss94' } })));
      await page.waitForTimeout(1200);
      const state = () => page.evaluate(() => ({
        show: document.getElementById('app-root').classList.contains('detail-mode-active'),
        cite: !document.getElementById('cite-modal').classList.contains('hidden'),
        menu: document.getElementById('index-panel').classList.contains('translate-x-0'),
        path: location.pathname,
      }));
      // 1. Back closes the Cite sheet, and the show stays open.
      await page.evaluate(() => document.getElementById('btn-cite-entry').click());
      await page.waitForTimeout(400);
      expect((await state()).cite, 'the Cite sheet did not open');
      await page.goBack(); await page.waitForTimeout(600);
      let st = await state();
      expect(!st.cite, 'Back did not close the Cite sheet');
      expect(st.show && st.path.startsWith('/entry/'), 'Back from the Cite sheet left the show (' + st.path + ')');
      // 2. Closing with the ✕ leaves no extra history step: Back now leaves the show.
      await page.evaluate(() => document.getElementById('btn-cite-entry').click());
      await page.waitForTimeout(400);
      await page.evaluate(() => document.getElementById('cite-modal').querySelector('[data-modal-close]').click());
      await page.waitForTimeout(600);
      await page.goBack(); await page.waitForTimeout(800);
      st = await state();
      expect(!st.show, 'after closing the sheet with its X, Back still did not leave the show');
      // 3. Back closes the menu drawer.
      await page.evaluate(() => document.getElementById('btn-hamburger').click());
      await page.waitForTimeout(700);
      expect((await state()).menu, 'the menu did not open');
      await page.goBack(); await page.waitForTimeout(600);
      expect(!(await state()).menu, 'Back did not close the menu');
    });

    await flow('phone: hotspot sheet steps through notes and swipes closed; text fields are 16px', browser, async (page) => {
      await page.goto(BASE + '/entry/gaultier-ss94', { waitUntil: 'networkidle' });
      await page.waitForTimeout(800);
      await page.evaluate(() => [...document.querySelectorAll('.hotspot-btn')][0]?.click());
      await page.waitForTimeout(500);
      const open = () => page.evaluate(() => document.getElementById('mobile-hotspot-sheet').classList.contains('open'));
      expect(await open(), 'the hotspot sheet did not open');
      // "Next note" steps to the photo's next note, with a counter.
      const before = await page.evaluate(() => ({ count: document.getElementById('mobile-hotspot-sheet-count').textContent, label: document.getElementById('mobile-hotspot-sheet-label').textContent }));
      expect(/^Note 1 of [2-9]/.test(before.count), 'the sheet does not say "Note 1 of N" (' + before.count + ')');
      await page.evaluate(() => document.getElementById('btn-hotspot-next').click());
      await page.waitForTimeout(300);
      const after = await page.evaluate(() => ({ count: document.getElementById('mobile-hotspot-sheet-count').textContent, label: document.getElementById('mobile-hotspot-sheet-label').textContent }));
      expect(after.count.startsWith('Note 2 of') && after.label !== before.label, 'Next note did not move to the second note (' + after.count + ')');
      await page.evaluate(async () => {
        const el = document.getElementById('mobile-hotspot-sheet');
        const r = el.getBoundingClientRect();
        const x = r.left + r.width / 2, y = r.top + 20;
        const touch = (yy) => new Touch({ identifier: 1, target: el, clientX: x, clientY: yy });
        el.dispatchEvent(new TouchEvent('touchstart', { touches: [touch(y)], bubbles: true }));
        for (let d = 20; d <= 200; d += 30) {
          el.dispatchEvent(new TouchEvent('touchmove', { touches: [touch(y + d)], bubbles: true }));
          await new Promise(res => setTimeout(res, 16));
        }
        el.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [touch(y + 200)], bubbles: true }));
      });
      await page.waitForTimeout(500);
      expect(!(await open()), 'swiping down did not close the hotspot sheet');
      const small = await page.evaluate(() => [...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=hidden]), select, textarea')]
        .filter(i => parseFloat(getComputedStyle(i).fontSize) < 16).map(i => i.id || i.name || i.type));
      expect(small.length === 0, 'text fields under 16px (iOS zooms on focus): ' + small.join(', '));
    });

    await flow('keyboard: skip link, show title gets focus, focus returns to the card', browser, async (page) => {
      const focused = () => page.evaluate(() => { const a = document.activeElement; return a ? (a.tagName.toLowerCase() + (a.id ? '#' + a.id : '') + '|' + (a.dataset?.entryId || '')) : ''; });
      await page.keyboard.press('Tab'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
      expect((await focused()).startsWith('main#image-panel'), 'Skip to Archive left focus on ' + await focused());
      const id = await page.evaluate(() => { const c = document.querySelector('#image-grid .grid-cell'); c.focus(); return c.dataset.entryId; });
      await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
      expect((await focused()).startsWith('h1'), 'opening a show by keyboard left focus on ' + await focused());
      await page.keyboard.press('Escape'); await page.waitForTimeout(1200);
      expect((await focused()).endsWith('|' + id), 'closing the show did not return focus to its card (' + await focused() + ')');
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior) === 'auto', 'smooth scrolling is on despite reduced motion');
    }, { desktop: true, reducedMotion: true });

    await flow('phone menu: focus moves in, page behind is inert, Escape closes it', browser, async (page) => {
      await page.evaluate(() => document.getElementById('btn-hamburger').focus());
      await page.keyboard.press('Enter'); await page.waitForTimeout(800);
      const st = await page.evaluate(() => ({ inMenu: !!document.activeElement.closest('#index-panel'), inert: document.getElementById('image-panel').inert }));
      expect(st.inMenu, 'focus did not move into the menu');
      expect(st.inert, 'the page behind the open menu is still reachable');
      await page.keyboard.press('Escape'); await page.waitForTimeout(600);
      const after = await page.evaluate(() => ({ open: document.getElementById('index-panel').classList.contains('translate-x-0'), focus: document.activeElement.id, inert: document.getElementById('image-panel').inert }));
      expect(!after.open, 'Escape did not close the menu');
      expect(after.focus === 'btn-hamburger', 'focus did not return to the menu button (' + after.focus + ')');
      expect(!after.inert, 'the page stayed inert after the menu closed');
    });

    await flow('database.js stays light: no notes, under 300KB', browser, async (page) => {
      const r = await page.evaluate(async () => {
        const txt = await (await fetch('/database.js')).text();
        return { kb: Math.round(txt.length / 1024), notes: /"notes":/.test(txt), descriptions: /"description":/.test(txt) };
      });
      expect(!r.notes && !r.descriptions, 'database.js contains notes or hotspot descriptions again');
      expect(r.kb < 300, `database.js is ${r.kb}KB`);
    });

    await flow('both themes: Nexus (graph, timeline, list) and sign-in box are readable', browser, async (page) => {
      await page.goto(BASE + '/entry/gaultier-ss94', { waitUntil: 'networkidle' });
      await page.waitForTimeout(1000);
      const click = (sel) => page.evaluate(s => { const e = [...document.querySelectorAll(s)].find(x => x.offsetParent || getComputedStyle(x).position === 'fixed'); if (e) e.click(); return !!e; }, sel);
      for (let i = 0; i < 2; i++) {
        const theme = await page.evaluate(() => document.documentElement.classList.contains('dark') ? 'dark' : 'light');
        expect(await click('#btn-nexus-mobile, #btn-related-open-nexus'), 'no button opens the Nexus');
        for (const tab of ['#nexus-tab-graph', '#nexus-tab-timeline', '#nexus-tab-list']) {
          await click(tab);
          await page.waitForTimeout(500);
          const seen = await page.evaluate(() => [...document.querySelectorAll('#matrix-content *')].some(e => { const r = e.getBoundingClientRect(); const h = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 8)); return r.width > 2 && r.top >= 0 && r.top < innerHeight && h && (e.contains(h) || h.contains(e)); }));
          expect(seen, `Nexus ${tab.slice(11)} tab in ${theme}: its contents are not visible (covered or not open)`);
          const bad = await lowContrastText(page);
          expect(bad.length === 0, `Nexus ${tab.slice(11)} tab in ${theme}: ${bad.join(', ')}`);
        }
        await click('#btn-close-matrix');
        await page.waitForTimeout(400);
        if (await click('#btn-save-folder-mobile, #btn-save-to-folder')) {
          await page.waitForTimeout(500);
          const bad = await lowContrastText(page);
          expect(bad.length === 0, `sign-in box in ${theme}: ${bad.join(', ')}`);
          await click('[data-modal-close="auth"]');
          await page.waitForTimeout(300);
          expect(await page.evaluate(() => document.getElementById('auth-modal').classList.contains('hidden')), 'the sign-in box did not close');
        }
        await toggleTheme(page);
        await page.waitForTimeout(300);
      }
    });

    await flow('phone filter sheet: big idea + decade, live count, Show N applies it, Back closes', browser, async (page) => {
      await tap(page, '#btn-dismiss-orientation');
      await tap(page, '#btn-mobile-filter');
      const ideas = await page.$$eval('#mbs-idea-chips .mbs-chip', els => els.map(e => e.textContent.trim()));
      expect(ideas.length === 6 && ideas.includes('Changing the body'), `big-idea chips: [${ideas.join(', ')}]`);
      await tap(page, '[data-mbs-idea="corporeal"]');
      await tap(page, '[data-mbs-decade="1990"]');
      const label = (await page.textContent('#btn-mbs-apply')).trim();
      const n = parseInt(label.match(/\d+/)?.[0] || '-1', 10);
      expect(n > 0 && n < 45, `apply button says "${label}"`);
      await tap(page, '#btn-mbs-apply');
      const cards = await page.$$eval('#image-grid .grid-cell', els => els.length);
      expect(cards === n, `button promised ${n} shows, grid shows ${cards}`);
      await tap(page, '#btn-mobile-filter');
      await page.goBack(); await page.waitForTimeout(500);
      const open = await page.evaluate(() => !document.getElementById('mobile-filter-sheet').classList.contains('hidden'));
      expect(!open, 'Back did not close the filter sheet');
    });

    await flow('phone Save: one tap saves on the device, no sign-in; tap again removes', browser, async (page) => {
      await page.goto(BASE + '/entry/chanel-aw14', { waitUntil: 'networkidle' });
      await page.waitForTimeout(900);
      await tap(page, '#btn-save-folder-mobile');
      const st = await page.evaluate(() => ({
        pressed: document.getElementById('btn-save-folder-mobile').getAttribute('aria-pressed'),
        auth: !document.getElementById('auth-modal').classList.contains('hidden'),
        stored: localStorage.getItem('lexicon-bookmarks') || '',
      }));
      expect(!st.auth, 'Save opened the sign-in box');
      expect(st.pressed === 'true' && st.stored.includes('chanel-aw14'), `not saved: pressed=${st.pressed} stored=${st.stored}`);
      await tap(page, '#btn-save-folder-mobile');
      const after = await page.evaluate(() => document.getElementById('btn-save-folder-mobile').getAttribute('aria-pressed'));
      expect(after === 'false', 'second tap did not remove it');
    });

    await flow('phone search: full screen, suggestions find shows, ✕ closes; Nexus opens on List', browser, async (page) => {
      await tap(page, '#btn-header-search');
      const full = await page.evaluate(() => {
        const r = document.querySelector('#cmd-palette .cmd-panel').getBoundingClientRect();
        // Full screen down to the cookie notice, which it must not run under.
        const banner = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cookie-banner-h')) || 0;
        return r.top <= 1 && r.height >= innerHeight - banner - 2 && r.width >= innerWidth - 2;
      });
      expect(full, 'search is not full screen');
      await tap(page, '[data-cmd-suggest="punk"]');
      const hits = await page.$$eval('#cmd-results .cmd-item[data-entry-id]', els => els.length);
      expect(hits > 0, 'the "punk" suggestion found nothing');
      await tap(page, '#btn-cmd-close');
      expect(await page.evaluate(() => document.getElementById('cmd-palette').classList.contains('hidden')), '✕ did not close search');
      await page.goto(BASE + '/entry/chanel-aw14', { waitUntil: 'networkidle' });
      await page.waitForTimeout(900);
      await tap(page, '#btn-nexus-mobile');
      const sel = await page.getAttribute('#nexus-tab-list', 'aria-selected');
      expect(sel === 'true', 'Nexus did not open on the List view');
    });

    await flow('phone photo: swipe changes look (not show, no scroll jump); pinch, double-tap and − zoom', browser, async (page) => {
      const cdp = await page.context().newCDPSession(page);
      const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: q[0], y: q[1], id: i })) });
      const drag = async (a, b, a2 = null, b2 = null) => {
        await touch('touchStart', a2 ? [a, a2] : [a]);
        for (let i = 1; i <= 8; i++) {
          const f = i / 8, at = (u, v) => [u[0] + (v[0] - u[0]) * f, u[1] + (v[1] - u[1]) * f];
          await touch('touchMove', a2 ? [at(a, b), at(a2, b2)] : [at(a, b)]);
        }
        await touch('touchEnd', []);
        await page.waitForTimeout(600);
      };
      // A point on the photo that is not a hotspot crosshair.
      const spot = () => page.evaluate(() => {
        const r = document.getElementById('detail-image-wrapper').getBoundingClientRect();
        for (let fy = 0.3; fy < 0.95; fy += 0.05) for (let fx = 0.15; fx < 0.85; fx += 0.05) {
          const x = r.x + r.width * fx, y = r.y + r.height * fy, el = document.elementFromPoint(x, y);
          if (el?.closest('#detail-image-wrapper') && !el.closest('.hotspot-btn')) return { x, y, cx: r.x + r.width / 2 };
        }
        return null;
      });
      const look = () => page.evaluate(() => ({ path: location.pathname, y: scrollY, zoomed: document.getElementById('detail-image-wrapper').classList.contains('is-zoomed') }));
      await page.goto(BASE + '/entry/chanel-aw14', { waitUntil: 'networkidle' });
      await page.waitForTimeout(900);
      await page.evaluate(() => { const r = document.getElementById('detail-image-wrapper').getBoundingClientRect(); window.scrollTo(0, scrollY + r.top - 120); });
      await page.waitForTimeout(300);
      let p = await spot(); const y0 = (await look()).y;
      await drag([p.cx + 60, p.y], [p.cx - 140, p.y]);
      let s = await look();
      expect(s.path === '/entry/chanel-aw14/1', `swipe left went to ${s.path}`);
      expect(Math.abs(s.y - y0) < 5, `changing look scrolled the page from ${y0} to ${s.y}`);
      p = await spot(); await drag([p.cx - 60, p.y], [p.cx + 140, p.y]);
      p = await spot(); await drag([p.cx - 60, p.y], [p.cx + 140, p.y]);
      s = await look();
      expect(s.path === '/entry/chanel-aw14', `swiping right past the first look went to ${s.path}`);
      p = await spot(); await drag([p.cx - 20, p.y], [p.cx - 90, p.y - 50], [p.cx + 20, p.y], [p.cx + 90, p.y + 50]);
      expect((await look()).zoomed, 'pinch did not zoom');
      for (let i = 0; i < 4; i++) { await page.evaluate(() => document.getElementById('btn-zoom-out').click()); await page.waitForTimeout(250); }
      expect(!(await look()).zoomed, 'the − button did not zoom back out');
      p = await spot();
      for (let i = 0; i < 2; i++) { await touch('touchStart', [[p.x, p.y]]); await touch('touchEnd', []); await page.waitForTimeout(80); }
      await page.waitForTimeout(500);
      expect((await look()).zoomed, 'double-tap did not zoom in');
      const lb = await page.evaluate(() => !document.getElementById('image-lightbox')?.classList.contains('hidden'));
      expect(!lb, 'a tap on the photo opened the full-screen lightbox on a phone');
    });

    await flow('phone Look closer: zooms onto each note, crosses looks, Done and ✕ end it', browser, async (page) => {
      const st = () => page.evaluate(() => {
        const w = document.getElementById('detail-image-wrapper');
        const a = document.querySelector('.hotspot-btn.active');
        const sheet = document.getElementById('mobile-hotspot-sheet');
        const ar = a?.getBoundingClientRect(), sr = sheet.getBoundingClientRect();
        return { path: location.pathname, open: sheet.classList.contains('open'), zoomed: w.classList.contains('is-zoomed'),
          touring: w.classList.contains('is-touring'), next: document.getElementById('btn-hotspot-next').textContent.trim(),
          visible: !!ar && ar.top >= 0 && ar.bottom <= sr.top };
      });
      await page.goto(BASE + '/entry/westwood-aw81', { waitUntil: 'networkidle' });
      await page.waitForTimeout(900);
      const n = await page.$$eval('.hotspot-btn', els => els.length);
      await tap(page, '#btn-toggle-hotspots-mobile');
      let s = await st();
      expect(s.open && s.zoomed && s.touring, `tour did not start zoomed with the note open: ${JSON.stringify(s)}`);
      expect(s.visible, 'the note being read is hidden behind the sheet');
      for (let i = 0; i < n; i++) await tap(page, '#btn-hotspot-next');
      s = await st();
      expect(s.path === '/entry/westwood-aw81/1' && s.open && s.zoomed, `Next past the last note of look 1: ${JSON.stringify(s)}`);
      for (let i = 0; i < 40 && (await st()).next !== 'Done'; i++) await tap(page, '#btn-hotspot-next');
      await tap(page, '#btn-hotspot-next');
      s = await st();
      expect(!s.open && !s.zoomed && !s.touring, `Done did not end the tour: ${JSON.stringify(s)}`);
      await tap(page, '#btn-toggle-hotspots-mobile');
      await tap(page, '#btn-close-hotspot-sheet');
      s = await st();
      expect(!s.open && !s.zoomed && !s.touring, `✕ did not end the tour: ${JSON.stringify(s)}`);
    });

    await flow('phone tab bar: Shows, Saved (empty, then one), Home brings the intro back; hidden on shows', browser, async (page) => {
      const st = () => page.evaluate(() => ({
        active: document.querySelector('#mobile-tabbar .active')?.dataset.tab,
        landing: !document.getElementById('orientation-panel').classList.contains('hidden'),
        cards: document.querySelectorAll('#image-grid .grid-cell').length,
        empty: !!document.querySelector('.saved-empty-title'),
        bar: getComputedStyle(document.getElementById('mobile-tabbar')).display !== 'none',
      }));
      let s = await st();
      expect(s.bar && s.active === 'home' && s.landing, `first visit: ${JSON.stringify(s)}`);
      await tap(page, '[data-tab="shows"]');
      s = await st();
      expect(s.active === 'shows' && !s.landing && s.cards === 45, `Shows: ${JSON.stringify(s)}`);
      await tap(page, '[data-tab="saved"]');
      s = await st();
      expect(s.active === 'saved' && s.empty, `empty Saved: ${JSON.stringify(s)}`);
      await page.goto(BASE + '/entry/chanel-aw14', { waitUntil: 'networkidle' });
      await page.waitForTimeout(900);
      expect(!(await st()).bar, 'the tab bar shows on a show page');
      await tap(page, '#btn-save-folder-mobile');
      await tap(page, '#btn-back-grid-mobile');
      await tap(page, '[data-tab="saved"]');
      s = await st();
      expect(s.active === 'saved' && s.cards === 1, `Saved after saving one show: ${JSON.stringify(s)}`);
      await tap(page, '[data-tab="home"]');
      s = await st();
      expect(s.active === 'home' && s.landing && s.cards === 45, `Home: ${JSON.stringify(s)}`);
    });

    await flow('phone show page: analysis, facts, sources, related and Cite are all in the page', browser, async (page) => {
      await page.goto(BASE + '/entry/mcqueen-ss99', { waitUntil: 'networkidle' });
      await page.waitForTimeout(900);
      const s = await page.evaluate(() => {
        const vis = (q) => { const e = document.querySelector(q); return !!e && e.getClientRects().length > 0; };
        return { missing: ['#note-provenance', '#note-strategy', '#note-critique', '#metadata-grid', '#sources-list li', '.related-entry-btn', '#btn-cite-entry'].filter(q => !vis(q)),
          order: [...document.querySelectorAll('.node-toggle')].map(b => b.querySelector('.node-q').textContent + ':' + b.getAttribute('aria-expanded')).join(' | '),
          h1: [...document.querySelectorAll('h1')].filter(h => h.getClientRects().length && !h.closest('[inert]')).length };
      });
      expect(!s.missing.length, 'not on the phone show page: ' + s.missing.join(', '));
      expect(s.order === 'what happened:true | how it was made:false | what it means:false', 'sections are ' + s.order);
      expect(s.h1 === 1, `${s.h1} visible h1s`);
      await tap(page, '#btn-notes-mobile');
      const top = await page.evaluate(() => Math.round(document.getElementById('analysis-title').getBoundingClientRect().top));
      expect(top >= 56 && top < 200, 'Notes did not bring the analysis under the top bar (' + top + ')');
      await tap(page, '#note-critique .node-toggle');
      await page.evaluate(() => document.getElementById('btn-viewer-next').click()); await page.waitForTimeout(700);
      const kept = await page.evaluate(() => ({ open: document.querySelector('#note-critique .node-toggle').getAttribute('aria-expanded'), tocs: document.querySelectorAll('.notes-toc').length }));
      expect(kept.open === 'true', 'the section the reader opened closed when they changed look');
      expect(kept.tocs === 1, `${kept.tocs} copies of the notes contents list`);
    });

    await flow('phone show page: the menu button opens a menu you can see, and it closes again', browser, async (page) => {
      await page.goto(BASE + '/entry/chanel-aw14', { waitUntil: 'networkidle' });
      await page.waitForTimeout(900);
      await tap(page, '#btn-hamburger');
      // Hit-test with inert off: inert content is skipped by elementFromPoint,
      // which hid the fact that the show was painted over the menu.
      const on = await page.evaluate(() => {
        const ip = document.getElementById('image-panel'); ip.removeAttribute('inert');
        const hit = [[40, 100], [40, 400], [40, innerHeight - 30]].map(([x, y]) => !!document.elementFromPoint(x, y)?.closest('#index-panel, #cookie-banner'));
        ip.setAttribute('inert', ''); return hit;
      });
      expect(on.every(Boolean), 'the menu is hidden on a show page: ' + on.join());
      await tap(page, '#btn-hamburger');
      const st = await page.evaluate(() => ({ inert: document.getElementById('image-panel').inert, lock: document.body.style.overflow }));
      expect(!st.inert && !st.lock, 'the page stayed locked after closing the menu');
    });

    await flow('phone Cite: Harvard first, one format at a time, choice remembered', browser, async (page) => {
      await page.goto(BASE + '/entry/mcqueen-ss99', { waitUntil: 'networkidle' });
      await page.waitForTimeout(900);
      const shown = () => page.evaluate(() => [...document.querySelectorAll('#cite-modal [data-cite-block]')].filter(b => b.getClientRects().length).map(b => b.dataset.citeBlock).join());
      await tap(page, '#btn-cite-entry');
      expect(await shown() === 'harvard', 'Cite shows ' + await shown());
      await page.selectOption('#cite-format', 'mla');
      expect(await shown() === 'mla', 'picking MLA shows ' + await shown());
      await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(900);
      await tap(page, '#btn-cite-entry');
      expect(await shown() === 'mla', 'after a reload Cite shows ' + await shown());
    });

    await flow('phone shows row: sticks under the top bar, sorts, counts and clears; menu is short', browser, async (page) => {
      await tap(page, '[data-tab="shows"]');
      const st = await page.evaluate(async () => {
        window.scrollTo({ top: 1500, behavior: 'instant' }); await new Promise(r => setTimeout(r, 200));
        const t = (id) => Math.round(document.getElementById(id).getBoundingClientRect().top);
        return { header: t('primary-header'), row: t('shows-bar'), wide: document.documentElement.scrollWidth, vw: innerWidth, count: document.getElementById('shows-count').textContent };
      });
      expect(st.header === 0 && st.row === 56, `after scrolling, top bar at ${st.header}, row at ${st.row}`);
      expect(st.wide <= 375 && st.vw === 375, `the page is ${st.wide}px wide on a 375px phone`);
      expect(st.count === '45 shows', 'count says ' + st.count);
      await page.selectOption('#shows-sort', 'year-asc'); await page.waitForTimeout(500);
      expect(/WESTWOOD/.test(await page.textContent('#image-grid .gc-brand')), 'Oldest does not start with Westwood');
      await tap(page, '#btn-mobile-filter');
      await page.locator('.mbs-more summary').click();
      await page.selectOption('[data-mbs-select="brand"]', { index: 1 });
      await tap(page, '#btn-mbs-apply');
      expect(await page.textContent('#shows-count') === '1 show', 'picking one designer: ' + await page.textContent('#shows-count'));
      await tap(page, '#btn-shows-clear');
      const c = await page.evaluate(() => ({ n: document.getElementById('shows-count').textContent, badge: document.getElementById('mobile-filter-count').classList.contains('hidden') }));
      expect(c.n === '45 shows' && c.badge, `after Clear: ${JSON.stringify(c)}`);
      await tap(page, '#btn-hamburger');
      const menu = await page.evaluate(() => {
        const on = [...document.querySelectorAll('#index-panel a, #index-panel button, #index-panel select')].filter(e => e.getClientRects().length);
        return { n: on.length, covered: on.filter(e => { const r = e.getBoundingClientRect(); const h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !h || !(e === h || e.contains(h)); }).map(e => e.id || e.textContent.trim()) };
      });
      expect(menu.n <= 12, `the phone menu has ${menu.n} controls`);
      expect(!menu.covered.length, 'covered in the menu: ' + menu.covered.join(', '));
    });

    await flow('desktop: Provenance / Critique / Strategy panel is readable in both themes', browser, async (page) => {
      await page.goto(BASE + '/entry/gaultier-ss94', { waitUntil: 'networkidle' });
      await page.waitForTimeout(1000);
      for (const sq of ['sq-provenance', 'sq-critique', 'sq-strategy']) {
        await page.evaluate((c) => document.querySelector('.' + c).click(), sq);
        await page.waitForTimeout(300);
        for (let i = 0; i < 2; i++) {
          const theme = await page.evaluate(() => document.documentElement.classList.contains('dark') ? 'dark' : 'light');
          const bad = await lowContrastText(page);
          expect(bad.length === 0, `${sq} panel in ${theme}: ${bad.join(', ')}`);
          await toggleTheme(page);
          await page.waitForTimeout(300);
        }
        await page.evaluate((c) => document.querySelector('.' + c).click(), sq); // close
      }
    }, { desktop: true });
  } finally {
    await browser.close();
    server.close();
  }

  let failed = 0;
  for (const r of results) {
    console.log(`${r.ok ? 'ok  ' : 'FAIL'}  ${r.name}${r.ok ? '' : `\n      ${r.why}`}`);
    if (!r.ok) failed++;
  }
  console.log(failed ? `TEST_FLOWS FAIL (${failed} of ${results.length})` : `TEST_FLOWS ok (${results.length} flows)`);
  if (failed) process.exitCode = 1;
}

main().catch(e => { console.error(e); process.exitCode = 1; });
