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
 *
 * Uses the machine's Chrome via playwright-core (see tests/mobile.mjs).
 */
import { chromium } from 'playwright-core';
import { startServer } from './serve.mjs';

const PORT = Number(process.env.FLOWS_PORT) || 4180;
const BASE = `http://localhost:${PORT}`;
const PHONE = { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

const results = [];
const DESKTOP = { viewport: { width: 1440, height: 900 } };
async function flow(name, browser, fn, { desktop = false, reducedMotion = false } = {}) {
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
      // Three notes, or four once the show has a Theory section.
      expect((r.notes.length === 3 || r.notes.length === 4) && r.notes.every(n => n > 100), `expected three or four notes with text, got lengths [${r.notes}]`);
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
      // And typed into the search box on a fresh page (focus fetches the text).
      await page.goto(BASE + '/', { waitUntil: 'networkidle' });
      await page.waitForTimeout(800);
      await page.evaluate((w) => { const i = document.getElementById('search-input'); i.focus(); i.value = w; i.dispatchEvent(new Event('input', { bubbles: true })); }, pick.w);
      await page.waitForTimeout(1500);
      const typed = await page.evaluate(() => document.querySelectorAll('#image-grid .grid-cell').length);
      expect(typed === pick.n, `typing "${pick.w}" showed ${typed} shows, expected ${pick.n}`);
    });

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
        notes: !document.getElementById('mobile-notes-sheet').classList.contains('hidden'),
        menu: document.getElementById('index-panel').classList.contains('translate-x-0'),
        path: location.pathname,
      }));
      // 1. Back closes the notes sheet, and the show stays open.
      await page.evaluate(() => document.getElementById('btn-notes-mobile').click());
      await page.waitForTimeout(400);
      expect((await state()).notes, 'the notes sheet did not open');
      await page.goBack(); await page.waitForTimeout(600);
      let st = await state();
      expect(!st.notes, 'Back did not close the notes sheet');
      expect(st.show && st.path.startsWith('/entry/'), 'Back from the notes sheet left the show (' + st.path + ')');
      // 2. Closing with the ✕ leaves no extra history step: Back now leaves the show.
      await page.evaluate(() => document.getElementById('btn-notes-mobile').click());
      await page.waitForTimeout(400);
      await page.evaluate(() => document.getElementById('btn-close-mobile-notes').click());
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

    await flow('About opens as a pop-up in both themes, readable, and Back closes it', browser, async (page) => {
      for (let i = 0; i < 2; i++) {
        const theme = await page.evaluate(() => document.documentElement.classList.contains('dark') ? 'dark' : 'light');
        await page.evaluate(() => document.getElementById('btn-about').click());
        await page.waitForTimeout(700);
        const r = await page.evaluate(() => ({ path: location.pathname, open: !document.getElementById('about-modal').classList.contains('hidden'), text: document.getElementById('about-modal-body').textContent.length }));
        expect(r.path === '/about' && r.open, `${theme}: About did not open as a pop-up (${JSON.stringify(r)})`);
        expect(r.text > 500, `${theme}: About pop-up is empty`);
        const bad = await lowContrastText(page);
        expect(bad.length === 0, `About in ${theme}: ${bad.join(', ')}`);
        await page.goBack(); await page.waitForTimeout(400);
        const closed = await page.evaluate(() => document.getElementById('about-modal').classList.contains('hidden'));
        expect(closed, `${theme}: Back did not close About`);
        await toggleTheme(page); await page.waitForTimeout(300);
      }
    }, { desktop: true });

    await flow('home: the featured show rotates by itself, and Next, Previous, Pause and the title work', browser, async (page) => {
      const st = () => page.evaluate(() => ({
        look: document.getElementById('hero-look').textContent,
        href: document.getElementById('hero-featured-title').getAttribute('href'),
        front: (document.querySelector('.hero-bg-img.front')?.getAttribute('src') || '').split('?')[0].split('/').pop(),
      }));
      await page.mouse.move(2, 2); // not hovering the panel (hover pauses it)
      const a = await st();
      expect(/^LOOK 01 \/ 0[2-9]$/.test(a.look), `starts on ${a.look}`);
      expect(a.href === '/entry/' + a.front.replace(/-\d+\.webp$/, ''), `first title link ${a.href} doesn't match photo ${a.front}`);
      await page.waitForTimeout(6800);
      const b = await st();
      expect(b.look.startsWith('LOOK 02'), `after 6.8s still on ${b.look}`);
      expect(b.front && b.front !== a.front, 'photo did not change with the show');
      expect(b.href === '/entry/' + b.front.replace(/-\d+\.webp$/, ''), `title link ${b.href} doesn't match photo ${b.front}`);
      await page.click('#hero-next'); await page.waitForTimeout(500);
      expect((await st()).look.startsWith('LOOK 03'), 'Next did not move on');
      await page.click('#hero-prev'); await page.waitForTimeout(500);
      expect((await st()).look.startsWith('LOOK 02'), 'Previous did not move back');
      await page.click('#hero-pause'); await page.mouse.move(2, 2);
      expect(await page.getAttribute('#hero-pause', 'aria-pressed') === 'true', 'Pause not pressed');
      await page.waitForTimeout(6800);
      expect((await st()).look.startsWith('LOOK 02'), 'rotation kept going while paused');
      // keyboard: tabbing into the panel pauses it until Play is pressed
      await page.click('#hero-pause'); await page.mouse.move(2, 2); // play again
      expect(await page.getAttribute('#hero-pause', 'aria-pressed') === 'false', 'Play did not resume');
      await page.focus('#hero-next'); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab');
      expect(await page.getAttribute('#hero-pause', 'aria-pressed') === 'true', 'keyboard focus inside did not pause the rotation');
      const want = (await st()).href;
      await page.click('#hero-featured-title'); await page.waitForTimeout(900);
      const path = await page.evaluate(() => location.pathname);
      expect(path === want, `title opened ${path}, not ${want}`);
    }, { desktop: true });

    await flow('home: with reduced motion the featured show stays put until Play', browser, async (page) => {
      await page.mouse.move(2, 2);
      const look = () => page.$eval('#hero-look', (e) => e.textContent);
      expect(await page.getAttribute('#hero-pause', 'aria-pressed') === 'true', 'rotation not paused for reduced motion');
      await page.waitForTimeout(6800);
      expect((await look()).startsWith('LOOK 01'), 'moved by itself with reduced motion');
      await page.click('#hero-next'); await page.waitForTimeout(400);
      expect((await look()).startsWith('LOOK 02'), 'Next did not work with reduced motion');
    }, { desktop: true, reducedMotion: true });

    await flow('database.js stays light: no notes or hotspots, under 3KB a show', browser, async (page) => {
      const r = await page.evaluate(async () => {
        const txt = await (await fetch('/database.js')).text();
        const { archiveData } = await import('/database.js');
        return { kb: txt.length / 1024, shows: archiveData.length, notes: /"notes":/.test(txt), spots: /"(description|hotspots)":/.test(txt) };
      });
      expect(!r.notes && !r.spots, 'database.js contains notes or hotspots again');
      // The archive keeps growing, so the budget is per show (about 2.3KB
      // today): it still catches anything that bloats every entry.
      expect(r.kb / r.shows < 3, `database.js is ${r.kb.toFixed(0)}KB for ${r.shows} shows (${(r.kb / r.shows).toFixed(2)}KB each)`);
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
