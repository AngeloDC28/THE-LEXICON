# CLAUDE.md

Context for AI assistants (Claude Code, Cursor, etc.) working on THE LEXICON.
Read this first. It will save you 10 minutes of orientation and prevent whole
classes of dumb suggestions.

## What this project is

THE LEXICON is a static research archive of landmark runway collections,
annotated for forensic visual / cultural analysis. Each entry has:
- a stack of runway photos (13–20 per show; some older shows have fewer)
- per-image **hotspots** with `x/y` percentage coords + label + description
  (1–3 per image)
- three structured **notes** (provenance, critique, strategy) per entry
- a **tags** object across 9 taxonomy axes (brand, era, politics, theories,
  gender, materials, geography, anatomy, format)

Hosted on Vercel (out/ staged by .github/scripts/stage-output.mjs). Vanilla ES modules + a prebuilt Tailwind CSS file. No build
step required for runtime — the browser loads the JS directly. Built
artifacts are committed (see below) so deploys are zero-config.

## Source-of-truth rules (LOAD-BEARING — read carefully)

JSON files in `content/` are the source of truth. The JS files they
generate are committed alongside them but **NEVER hand-edit**:

| Source (edit this)                     | Built artifact (DO NOT edit)           |
|---|---|
| `content/entries/*.json`               | `database.js` (light: no notes, sources or hotspot text) + `data/entries/<id>.json` and `data/search.json` (not committed; rebuilt on deploy) |
| `content/translations/<lang>.json`     | `js/modules/translations.js` (English) + `js/i18n/<lang>.json` (fetched by `loadLanguage`) |
| (image headers via measure-images)     | `js/modules/image-dimensions.js`       |
| `content/order.json`                   | (controls grid display order)          |

If you change a JSON source, regenerate via `npm run build-data` /
`build-translations` / `measure-images` — or just `npm run preflight`
which runs them all in order.

## Commands you need to know

| Command                       | What it does                                                    |
|---|---|
| `npm run check`               | Parse + duplicate-import + schema + asset + translation checks  |
| `npm run preflight`           | sync-content-keys → build-data → build-translations → measure-images → check (run before every commit) |
| `npm run new-entry <slug>`    | Scaffold a new entry + research file + folder + order           |
| `npm run gallery -- fetch/match` | Download chosen looks from the show's gallery / prove each photo is from it |
| `npm run show:sheet -- <id>`  | Photo sheets with every hotspot drawn on (check them by eye)   |
| `npm run audit [-- <id>]`     | Photo, research and template checks (runs in `check`)        |
| `npm run verify-deploy`       | Build the current commit in a fresh checkout, as Vercel will   |
| `npm run perf`                | Throttled-phone speed measurement of the home page              |
| `npm run sync-content-keys`   | Walk entries → add new English strings as keys in en.json       |
| `npm run translate-content`   | Fill missing keys in <lang>.json via Anthropic or Gemini API    |
| `npm run optimize-images`     | Cap at 1000×1500, WebP + small copies, colours, fingerprints, quality scores |
| `npm run build-data`          | Regenerate database.js + data/ from content/entries/            |
| `npm run build-translations`  | Regenerate translations.js from content/translations/           |
| `npm run measure-images`      | Refresh image dimensions cache (header-parse, zero-dep)         |
| `npm run dev`                 | Vite dev server (hot reload — preferred over python http.server) |

## Conventions

- **Editorial English string === translation key.** Hotspot labels, hotspot
  descriptions, note paragraphs, entry titles — all of them are looked up
  via `getTranslation(rawEnglishString, lang)`. Falls back to English if
  no translation exists. Don't invent intermediate keys for editorial text.
- **UI strings use semantic keys** (`btn_save_folder`, `nav_about`, etc.) —
  short, namespaced by surface.
- **Schema is strict.** `entry.schema.json` has `additionalProperties: false`.
  Don't add fields without updating the schema.
- **Browser auto-translate is the primary path for editorial content** in
  non-English locales. `<html lang="en">` is set so browsers offer
  translation. The per-language JSON files cover UI strings and any
  editorial strings that have been pre-translated.
- **Zero npm dependencies for build scripts** by default. `sharp` and
  `firebase` are exceptions justified by their use case. Don't reach for
  npm packages when 50 lines of vanilla Node will do.
- **CI guards stale builds.** GitHub Actions runs `npm run check` and
  also diffs `database.js` and `translations.js` against their sources —
  a stale artifact fails the build. Always run `preflight` before committing.
- **Image naming**: `<entry-slug>-<NN>.jpg` (or .png), two-digit zero-padded.
  The optimizer writes `.webp` siblings; render code prefers WebP via
  `<picture>` with JPG fallback.

## Adding or rewriting a show

Follow **docs/adding-a-show.md** step by step. What cannot be skipped:

- Every photo comes from the show's own gallery and is matched to its look
  number (`npm run gallery`); 13–20 photos unless the research file's
  `photo_limits` says why not.
- Every fact comes from a source that was read in full, and is recorded with
  its source in `content/research/<id>.json`. Paywalled or blocked = unread:
  never listed as a source. Two sources for dates, venues, numbers and names.
- Check every hotspot on its photo with `npm run show:sheet`.
- Show text is written in the site's own voice: never name the press,
  critics or retailers behind a fact (no "WWD reported", "one critic
  called"); only the people involved, museums and archives, and culture
  theorists or academics where relevant. Every criticism or judgement
  explains its reasoning. See House style in the guide.
- Downloading photos needs the maintainer's go-ahead for those shows.
- `npm run audit` must pass; new shows are never added to
  `content/audit-legacy.json`.

## Never do these

- Hand-edit `database.js`, `js/modules/translations.js`, or
  `js/modules/image-dimensions.js` — they're auto-generated.
- Skip `npm run check` (or `preflight`) before committing.
- Add a heavy npm dependency without flagging the trade-off first.
- Commit `.image-optimize-manifest.json` (it's gitignored — local cache only).
- Commit secrets / API keys. The translate-content script reads keys from
  env vars only; never inline them in source or commit messages.
- Force-push to `main`.
- Push any commit before `npm run verify-deploy` has passed on it (a failed
  Vercel build emails the maintainer). Push `main` only: branch pushes make
  Vercel preview builds.
- Invent a fact, a quote or a photo credit, or list a source you didn't read.
- Identify a person in a photo by their face: names come from captions,
  credits or sources.
- Bypass git hooks (`--no-verify`) without explaining why.
- Use `npm run build` (it invokes vite build for the SPA path — only used
  if/when we move to a bundled deploy; not the primary path today).

## Mobile (below 768px)

Spec: "THE LEXICON — Mobile Experience Spec" (sections 4–8). Follow it exactly.

Rules
- Mobile-only changes go inside `@media (max-width: 767px)` or Tailwind's
  base classes with `md:`/`lg:` overrides. Never change the desktop layout
  (≥ 768px) unless the ticket says so.
- The document scrolls, not an inner panel. No `overflow: auto` wrappers
  around page content on mobile.
- Tap targets ≥ 44×44px. No hover-only behaviour. Inputs ≥ 16px font.
- Use `100dvh`, never `100vh`. Bottom bars use env(safe-area-inset-bottom).
- One sheet open at a time; every sheet and show pushes a history entry so
  the phone's Back button closes it.
- Images: phones never load an original. Use the generated widths via
  srcset/sizes.
- Keep the brutalist look: black, #CCFF00, mono labels, hard borders. Body
  text in EB Garamond. No rounded corners, no shadows, no gradients.
- Generated files (database.js, translations.js, image-dimensions.js, and any
  new index.json / entries/*.json) are written by build scripts only.
- Build scripts keep zero npm dependencies. Test tooling (Playwright) is a
  devDependency used only by `npm run test:mobile`, never by the build.

Definition of done for any mobile ticket
1. `npm run preflight` passes.
2. `npm run test:mobile` passes (screenshots at 320, 375, 430 + checks).
3. Before/after screenshots attached in the PR description.
4. Desktop screenshot at 1440px unchanged unless intended.

The spec lives in docs/mobile-spec.md (sections 4–8 of the maintainer's doc).

## Style notes (from past sessions with the maintainer)

- The maintainer prefers terse, opinionated answers. Pick a path; don't
  enumerate options unless asked.
- Match scope to what was requested. A bug fix doesn't need surrounding
  cleanup; one-shot operations don't need helpers.
- Commit at logical break points. Mobile tickets go on a `mobile/<ticket>` branch with one PR each (see below); other work may go to main. Don't batch giant
  end-of-session megacommits.
- The site uses brutalist / forensic-archive design language — acid
  yellow `#CCFF00` is the accent, monospace fonts, harsh borders. Don't
  soften the aesthetic without asking.
- Strictly fashion: no film or cinema framing anywhere in the interface or
  copy (no film strips, frames, reels, grain, "scenes").
- Use the existing scripts in `.github/scripts/` as a style template
  when adding new ones — frontmatter comment explaining purpose, zero
  deps when possible, idempotent, resumable.

## Redesign roadmap

THE LEXICON is undergoing a major redesign to position it as a **research terminal** rather than a fashion blog. Full strategy documented in `thelexicon-code-review-v2.md` and visual mockups in `*.png` files.

### Phase 1: Front door redesign (2–3 weeks, current)
- [x] Fluid type system: CSS `clamp()` variables for all `font-size` declarations
- [x] Inverted metadata hierarchy: Analytical tag → designer → year/season → hook on all cards
- [x] Microcopy audit: Update labels, headers, error messages per spec
- [x] GDPR cookie control: Add Reject button to consent banner
- [x] Keyboard shortcuts: `?` (help), `/` (search), `V` (visual mode), `I` (index mode)

### Phase 2: Research instrument (4–6 weeks)
- [x] Brutalist Index View: Text-only sortable table mode with keyboard navigation
- [x] Command palette: `⌘K` / `Ctrl+K` with type-ahead and boolean operators
- [x] Multi-select filters: URL-encoded, shareable filter combinations
- [~] WCAG 2.2 AA accessibility audit and fixes (foundations + contrast/ARIA-title pass done; full axe sweep still pending)
- [x] Mobile bottom-sheet filters
- [x] Saved searches — implemented **local-only** (localStorage) to honour the "store ONLY email + folders" rule; no cross-device sync by design

### Phase 3: Entry architecture (6–8 weeks)
- [x] Per-entry routes: static `/entry/{slug}` pages with JSON-LD (Article) + OG/Twitter meta (`generate-entry-pages.mjs`)
- [~] Three-column reading layout: meta rail | image | metadata+notes sidebar (in place; reading-mode polish ongoing)
- [x] Print stylesheet: Reader-friendly PDF output (+ "Print / Save as PDF" in the citation modal)
- [x] Citation export (Chicago, MLA, APA, Harvard, BibTeX, permalink)
- [x] Nexus graph visualization: SVG force layout with Timeline and List views (+ landing teaser)

### Phase 4: Editorial & business (ongoing)
- MDX/CMS editorial pipeline
- Subscription tiers + Stripe
- Print quarterly product
- Institutional licensing

**Reference:** See `thelexicon-code-review-v2.md` for complete specifications, HTML contracts, and accessibility requirements. Each mockup HTML file (01–08) can be opened in a browser to see the proposed design.

## Where to learn more

- **docs/adding-a-show.md** — the full "add a show" workflow and the
  photo, research and writing standard.
- **docs/performance.md** — caching, loading order, images, the featured
  rotation, and `verify-deploy`.
- **docs/mobile-spec.md** — the phone layout rules.
- **content/entry.schema.json** — canonical entry shape.
- **content/translations/en.json** — every translatable string in the app.
- **.github/scripts/** — all the build/check scripts, each with a header
  comment explaining its purpose.
- **thelexicon-code-review-v2.md** — full redesign specification with phase roadmap
- **01–08 mockups** — visual reference for each major view and feature

## Show data loading

`database.js` carries every show without its long text, so the grid can draw
from ~25KB (compressed) instead of ~190KB. A show's notes, sources and hotspot
descriptions come from `data/entries/<id>.json`, fetched when it opens
(`js/modules/entry-data.js` → `loadFullEntry`, which merges them into the same
entry object). Code that reads `entry.notes`, `entry.sources` or a hotspot's
`description` must run after `loadFullEntry(entry)` resolves, or use
`entry.note_keys` if it only needs to know which notes exist. Free-text search
over the notes uses `data/search.json`, fetched when the search box is focused.
`npm run test:flows` checks all three.
