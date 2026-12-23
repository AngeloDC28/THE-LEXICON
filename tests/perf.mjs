/**
 * perf.mjs — how fast the home page loads on a mid-range phone.
 *
 *   npm run perf                      local out/ (run npm run preflight first)
 *   npm run perf -- https://thelexicon.xyz/
 *   npm run perf -- <url> --runs=5 --path=/entry/coperni-ss23
 *
 * Each run is a first visit (empty cache) on a 390×844 phone, CPU slowed 4×,
 * 150ms round trips and ~6Mbps down. Reports the median of the runs:
 *   FCP   first text or image on screen
 *   LCP   the largest image or text block on screen, and what it was
 *   TBT   total blocking time: main-thread work past 50ms per task, which is
 *         when taps and scrolling feel stuck
 *   CLS   how much the layout jumps
 *   and when the hero photo request started, total bytes, request count.
 * Uses the machine's Chrome via playwright-core (see tests/mobile.mjs).
 */
import { chromium } from 'playwright-core';
import { startServer } from './serve.mjs';

const args = process.argv.slice(2);
const url0 = args.find((a) => /^https?:/.test(a));
const runs = +(args.find((a) => a.startsWith('--runs='))?.split('=')[1] || 3);
const path = args.find((a) => a.startsWith('--path='))?.split('=')[1] || '/';

let srv = null;
let base = url0 ? url0.replace(/\/$/, '') : null;
if (!base) { srv = await startServer(4230); base = 'http://localhost:4230'; }
const target = base + path;

const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
const results = [];
for (let i = 0; i < runs; i++) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => {
    try { localStorage.setItem('lexicon-cookie-consent', 'rejected'); } catch {}
    window.__perf = { lcp: 0, lcpEl: '', cls: 0, long: [] };
    new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__perf.lcp = e.startTime; const el = e.element; window.__perf.lcpEl = el ? `${el.tagName}${el.id ? '#' + el.id : ''}${el.currentSrc ? ' ' + el.currentSrc.replace(location.origin, '').split('?')[0] : ''}` : ''; } }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__perf.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__perf.long.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true });
  });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 6e6 / 8, uploadThroughput: 750e3 / 8 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.goto(target, { waitUntil: 'load', timeout: 120000 });
  await page.waitForTimeout(4000);
  const r = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    const res = performance.getEntriesByType('resource');
    const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0;
    const hero = res.find((e) => /THE-LEXICON-ASSETS/.test(e.name) && document.getElementById('hero-bg-img')?.currentSrc?.includes(new URL(e.name).pathname));
    const bytes = res.reduce((s, e) => s + (e.transferSize || e.encodedBodySize || 0), nav.transferSize || 0);
    const tbt = window.__perf.long.filter(([s]) => s > fcp).reduce((s, [, d]) => s + Math.max(0, d - 50), 0);
    return {
      fcp, lcp: window.__perf.lcp, lcpEl: window.__perf.lcpEl, cls: window.__perf.cls, tbt,
      longest: Math.max(0, ...window.__perf.long.map(([, d]) => d)),
      heroStart: hero ? hero.startTime : null, heroEnd: hero ? hero.responseEnd : null,
      kb: Math.round(bytes / 1024), requests: res.length + 1,
    };
  });
  results.push(r);
  await ctx.close();
}
await browser.close();
srv?.close();

const med = (k) => { const v = results.map((r) => r[k]).filter((x) => x != null).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : null; };
const ms = (v) => (v == null ? '—' : `${(v / 1000).toFixed(2)}s`);
console.log(`\n${target}  (median of ${runs}, throttled phone)`);
console.log(`FCP ${ms(med('fcp'))}   LCP ${ms(med('lcp'))}   TBT ${Math.round(med('tbt'))}ms   longest task ${Math.round(med('longest'))}ms   CLS ${med('cls').toFixed(3)}`);
console.log(`hero photo requested at ${ms(med('heroStart'))}, arrived ${ms(med('heroEnd'))}   ${med('kb')}KB in ${med('requests')} requests`);
console.log(`LCP element: ${results[results.length - 1].lcpEl}`);
console.log(`PERF fcp=${Math.round(med('fcp'))} lcp=${Math.round(med('lcp'))} tbt=${Math.round(med('tbt'))} cls=${med('cls').toFixed(3)} kb=${med('kb')}`);
