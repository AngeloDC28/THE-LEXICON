# Performance and deploys

How THE LEXICON stays fast, and how to keep Vercel builds from failing.

## Before every push: `npm run verify-deploy`

Vercel builds every pushed commit on every branch and emails a failure. Run

```
npm run verify-deploy
```

before pushing. It checks out the committed HEAD into a fresh temporary
folder, runs `vercel.json`'s own `installCommand` and `buildCommand` there,
and then checks that every file the built site links to exists with exactly
that capitalisation (Windows ignores capital letters in file names; Vercel's
Linux machines don't). Uncommitted changes are listed and left out, because
Vercel never sees them either. Only push a commit that passes.

## Caching

- Every CSS and JS file is referenced with `?v=<commit>`
  (`bust-cache.mjs` for imports, `optimize-output.mjs` for the HTML pages).
  `vercel.json` serves any request carrying `?v=` as immutable for a year,
  so returning visitors download nothing that hasn't changed, and each
  deploy gets fresh addresses. `optimize-output.mjs` fails the build if a
  page links a stylesheet or script without a version.
- `sw.js` serves versioned files and photos cache-first, and only
  network-first for unversioned data. Bump `CACHE_VERSION` when its rules
  change.

## Loading order

- `optimize-output.mjs` adds `<link rel="modulepreload">` for every module
  `app.js` imports, so the browser fetches them in parallel instead of
  discovering them one level at a time. It also minifies JS, CSS and JSON in
  `out/` with esbuild (`LEXICON_NO_MINIFY=1` turns that off for profiling).
- Fonts are self-hosted in `public/fonts/` (no Google Fonts request, no
  render-blocking third-party CSS). To regenerate them, download the CSS
  from `fonts.googleapis.com/css2` for EB Garamond (reading), IBM Plex Mono (metadata) and Inter (interface) with a
  modern browser user agent, save each `woff2` it lists into
  `public/fonts/`, and rewrite the URLs in `fonts.css` to `/public/fonts/…`
  with `font-display: swap`. The three fonts used above the fold are
  preloaded in `index.html`.
- The home page's featured show is written into `out/index.html` at build
  time (section 2b of `optimize-output.mjs`): photo, title, link and summary.
  The browser starts on the photo straight away instead of after every
  script and the show data have loaded. The choice comes from
  `js/modules/hero-picks.js`, which the app uses too, so the scripts find the
  same show already in place. If that step fails, the build only warns and
  the scripts fill the hero as before.
- Returning readers who closed the introduction get `html.intro-dismissed`
  from `boot.js` before the first paint, so it never flashes up and vanishes.

## Featured rotation

Eight shows at most (two per big idea), every 6 seconds. Two stacked photo
layers: the next photo is fetched after the page has loaded, decoded, then
dissolves in over the current one. The progress line is a Web Animation and
its end moves to the next show, so pausing the animation pauses the rotation.
It pauses on hover, when the panel is off screen or the tab hidden, and with
the pause button; moving keyboard focus into the panel pauses it until Play
is pressed. With reduced motion it starts paused. Tests:
`home: the featured show rotates…` and `…with reduced motion…` in
`tests/flows.mjs`.

## Images

`npm run optimize-images` runs, in order:

1. `resize-images.mjs`: caps photos at 1000×1500 and writes a 480px
   `.t480.webp` thumbnail for each.
2. `image-extras.mjs`: records each photo's average colour in
   `content/image-colors.json` and writes a 160px `.t160.webp` for each
   show's cover.
3. `measure-images.mjs`: writes `js/modules/image-dimensions.js` (width,
   height and colour per photo) for the browser.

The colour is painted behind a photo while it loads (`--ph`, set from
`data-ph` by `applyPlaceholders` in `core-utils.js`, because the CSP blocks
inline `style` attributes), so tiles fade from their own colour instead of
popping in from black. The 160px covers are for small images: the sidebar
list. `resize-images.mjs --check` (part of the
build) fails if a cover's small copy is missing.

## Smoothness

Things removed because they made scrolling or the pointer lag, and should
not come back:

- `backdrop-filter: blur()` on sticky bars (re-blurs everything behind them
  on every scroll frame);
- CSS `filter` on grid photos (each photo repainted on its own);
- moving the custom cursor with `left`/`top` plus a transition, and a
  never-ending flicker animation on it (now one `transform`);
- reading `window.innerWidth` inside handlers (forces a layout); use
  `viewportAtLeast(px)` from `core-utils.js`, which uses `matchMedia`.
