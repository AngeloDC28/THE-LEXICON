/**
 * THE LEXICON — Service Worker v2
 *
 * Strategy:
 *   Navigation requests: network-first (always fresh HTML shell after deploy)
 *   Anything versioned with ?v=<sha> (scripts, styles, database.js, show
 *     text, language files) and the show photos: cache-first. A new deploy
 *     changes the ?v, and a photo never changes once published, so a cached
 *     copy is always right and there is nothing to revalidate. (Until v4
 *     these were stale-while-revalidate, which re-downloaded every module and
 *     photo in the background on every visit.)
 *   Unversioned shell files (manifest, favicon): stale-while-revalidate
 *   Old ?v copies are pruned when a newer build's copy is stored.
 *   External (Google APIs, Firebase, fonts): passthrough (no cache)
 */

const CACHE_VERSION = 5; // 5: photo URLs carry ?v=; drops photos stored before (some were stale copies)
const CACHE_NAME   = `lexicon-v${CACHE_VERSION}`;
const IMAGES_CACHE = `lexicon-images-v${CACHE_VERSION}`;

const SHELL = [
  '/',
  '/index.html',
  '/favicon.svg',
  '/site.webmanifest',
];

// ── Install: pre-cache the app shell ────────────────────────────────────────
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME)
      .then(c => c.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

// ── Activate: prune old caches + notify clients ─────────────────────────────
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(k => k !== CACHE_NAME && k !== IMAGES_CACHE)
          .map(k => caches.delete(k))
      )
    ).then(() => self.clients.claim())
     .then(() => {
       // Notify all open tabs that a new version is active
       self.clients.matchAll({ type: 'window' }).then(clients => {
         clients.forEach(client => client.postMessage({ type: 'SW_UPDATED', version: CACHE_VERSION }));
       });
     })
  );
});

// ── Fetch ────────────────────────────────────────────────────────────────────
self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);

  // Only handle same-origin
  if (url.origin !== self.location.origin) return;

  // Show photos and self-hosted fonts never change once published.
  if (url.pathname.startsWith('/public/THE-LEXICON-ASSETS/') || url.pathname.startsWith('/public/fonts/')) {
    e.respondWith(cacheFirst(request, IMAGES_CACHE));
    return;
  }

  // Versioned by ?v=<sha>: the cached copy is always the one for that build.
  if (url.searchParams.has('v') && request.mode !== 'navigate') {
    e.respondWith(cacheFirst(request, CACHE_NAME, true));
    return;
  }

  // database.js or show text without a version (old pages): network-first
  if (url.pathname === '/database.js' || url.pathname.startsWith('/data/')) {
    e.respondWith(networkFirst(request, CACHE_NAME));
    return;
  }

  // Navigation requests: network-first with SPA fallback
  // This ensures users always get the latest HTML shell after deploy,
  // and deep links (/entry/slug) work offline by falling back to cached /index.html
  if (request.mode === 'navigate') {
    e.respondWith(navigationHandler(request));
    return;
  }

  // Static shell files: stale-while-revalidate
  if (SHELL.some(p => url.pathname === p)) {
    e.respondWith(staleWhileRevalidate(request, CACHE_NAME));
    return;
  }

  // JS modules: stale-while-revalidate (not cache-first)
  if (url.pathname.startsWith('/js/')) {
    e.respondWith(staleWhileRevalidate(request, CACHE_NAME));
    return;
  }
});

// ── Strategies ───────────────────────────────────────────────────────────────

/**
 * Navigation handler: network-first with SPA fallback.
 * - Try network first (always get latest HTML after deploy)
 * - If network fails, fall back to cached version of the exact URL
 * - If that misses too, fall back to cached /index.html (SPA shell)
 */
async function navigationHandler(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch {
    // Offline: try exact URL first, then fall back to app shell
    const cached = await cache.match(request);
    if (cached) return cached;
    return cache.match('/index.html');
  }
}

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch {
    return cache.match(request);
  }
}

async function cacheFirst(request, cacheName, versioned = false) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response.ok) {
      await cache.put(request, response.clone());
      if (versioned) pruneOtherVersions(cache, request.url);
    }
    return response;
  } catch {
    return Response.error();
  }
}

// Drop copies of the same file from older builds (same path, other ?v).
async function pruneOtherVersions(cache, href) {
  const url = new URL(href);
  const v = url.searchParams.get('v');
  for (const req of await cache.keys()) {
    const u = new URL(req.url);
    if (u.pathname === url.pathname && u.searchParams.get('v') !== v) cache.delete(req);
  }
}

async function staleWhileRevalidate(request, cacheName) {
  const cache  = await caches.open(cacheName);
  const cached = await cache.match(request);
  const fetchPromise = fetch(request).then(r => {
    if (r.ok) cache.put(request, r.clone());
    return r;
  }).catch(() => {});
  return cached || fetchPromise;
}
