# Adding a show

The standard every show on THE LEXICON meets, and the steps to get there.
Most of it is checked by `npm run audit`, which runs in every build: a new
show cannot go live until it passes. The parts a script can't judge
(is this the right look? does the source really say that?) are marked
**Check by eye** and are just as required.

The rule behind all of it: **every photo is from the show it says, and
every fact is from a source that was actually read.**

---

## 1. Before you start

- **Pick the show for a reason.** It should have changed something:
  how clothes are made, shown, worn or understood. Check it isn't already in
  the archive, and that enough has been written about it to support three
  notes (if the only coverage is a gallery and one blog post, pick another).
- **Downloading photos needs the maintainer's go-ahead**, given in the
  request (e.g. "you can download their photos from Vogue Runway"). That
  covers the shows named. List what was saved afterwards.
- **Rights.** Runway photos remain the photographers' and agencies'
  copyright. Credit them exactly as the source prints it (step 7). Crediting
  is not a licence; the maintainer decides what the site uses.

## 2. Scaffold

```
npm run new-entry <brand>-<ss|aw><yy>      e.g. npm run new-entry rocha-aw23
```

This creates `content/entries/<id>.json` (dated today), the photo folder,
`content/research/<id>.json`, and adds the show to `content/order.json`.
Couture: season `Couture-SS` / `Couture-AW`, title ending `… AW 2011 Couture`.

## 3. Read the gallery

Use the show's own runway gallery, so every photo can be traced to a look
number. Vogue Runway first:
`https://www.vogue.com/fashion-shows/<spring-2023-ready-to-wear>/<brand>/slideshow/collection`

**Confirm it is the right show:** designer, season and year on the page, and
the look count against a review (a review that mentions "the opening look"
or "the finale" should match look 1 and the last look).

On the gallery page, run this in the browser (Claude's browser tools can run
it) to read the looks in running order and the photo credit:

```js
const g = window.__PRELOADED_STATE__?.transformed?.runwayGalleries?.galleries
  ?.find((x) => /collection/i.test(x.title || ''));
const strip = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/^Photo:\s*/i, '').trim();
JSON.stringify({
  url: location.href,
  credit: [...new Set(g.items.map((i) => strip(i.desktopCredit || i.mobileCredit)))],
  ids: g.items.map((i) => ((i.image?.sources?.sm?.url || '').split('/photos/')[1] || '').split('/')[0]),
});
```

Put `url`, `credit` (one string, exactly as printed) and `ids` into the
`gallery` block of `content/research/<id>.json`.

**Not on Vogue Runway?** Use the best archive that has the show (a museum,
the designer's own archive, a photo agency). Give each photo a `ref` link
in the research file's `photos` instead of a `look` number, and set
`photo_limits` if the archive can't meet the usual size or count (section 9).

**Shows from before 1990** may use openly licensed museum photos of the
garments (the owner's yes, 26 December 2026):

- Read the licence on each photo's own page, and only use open ones (public
  domain, CC0, CC BY, CC BY-SA).
- Credit the photographer, museum and licence as the page gives them.
- Say in the caption or notes that it is a garment in a museum. Never call it
  a runway look.
- Only use a garment that a source you read ties to that collection.
- Fewer than 13 photos is fine, with a `photo_limits` reason.

## 4. Choose and fetch the looks

**13 to 20 looks** (a show can change this: section 9). Choose:

- the **opening look** and the **finale**;
- every look the sources single out (the ones the notes will talk about);
- the rest so the set shows the collection's range: silhouettes, materials,
  colours, not ten versions of one idea.

**Check by eye, for every photo:**

- full-length runway shot, head to feet, in the archive's portrait frame
  (the audit checks the shape: 1.4–1.6 times as tall as wide);
- the model and garment in focus; no motion blur, no heavy grain or
  compression blocks;
- no watermark, caption, logo, border, or screenshot edges;
- not a backstage, detail, or front-row shot, unless the story needs it
  (then say why in the research file's `conflicts` or a note);
- each look once.

Then:

```
npm run gallery -- fetch <id> 1,4,7,9,12,…     the chosen look numbers
npm run optimize-images                         sizes, WebP copies, colours, fingerprints
```

`fetch` saves each look at full size as `<id>-01.jpg`, `<id>-02.jpg`… (within
1000×1500), points the show's images at them, and records each photo's look
number and fingerprint. The fingerprints let the audit prove later that the
photos are still the ones matched to the gallery, that no photo appears twice,
and that none is shared with another show.

Photos you already have (or an older show): `npm run gallery -- match <id> --write`
finds each photo among the gallery's looks and records it, or names the
photos that aren't in this gallery (wrong show, wrong season, or another
photographer's picture).

## 5. Research

Read before you write. Keep a list of every fact you will use, with where
it came from: this becomes the `claims` list in step 8.

**Sources, best first:**

1. **Museum and archive records:** the Met, V&A, MoMu, The Museum at FIT,
   Kyoto Costume Institute, LACMA, NGV, the Powerhouse, Palais Galliera.
   Object records give dates, materials and makers.
2. **Reviews from the time of the show:** Vogue Runway's review, the New York
   Times, WWD, the Guardian, the Independent, the Telegraph, Interview, i-D,
   Dazed. These say what the show was like on the day.
3. **The designer's own words:** interviews, show notes, the house's archive.
   **Look for the press release** for every show, recent ones above all:
   the brand's own site or newsroom, the British Fashion Council or other
   fashion-week pages, the show notes handed out at the show. Record it with
   `type: "press-release"` and the brand (or council) as `publication`. Use
   it for what the house says: the collection's title, the designer's stated
   ideas, and the team (styling, casting, music, set, collaborators). Write
   those as the house's account ("the show notes describe…"), and check
   dates, venues and numbers against an independent source. Never take a
   judgement from a press release. If a release is only on a password-only
   press site, behind a sign-in, or shared by request, put it in `unread`.
4. **Later long reads and books:** AnOther, SHOWstudio, exhibition
   catalogues, monographs.

**Rules:**

- **Read it or drop it.** List only sources read in full. A paywall, a
  sign-in, a bot check or a dead link means *unread*: put it in the research
  file's `unread` list with the reason, never in the show's sources. Don't
  route around a block.
- **Two sources for anything checkable:** dates, venues, numbers (looks,
  guests, kilos, prices), names, and who did what. One museum record is
  enough for an object's own facts (materials, maker, date).
- **At least one source from the time of the show, or a museum record.**
  At least three sources, from at least two publications (the audit checks).
- **Watch for other seasons.** The most common error in this archive has
  been famous details borrowed from the designer's *other* shows. Check
  every striking detail against a source that is about *this* show.
- **Quotes** only if read in the original source, attributed, and short.
- **When sources disagree**, say so in the text and record it under
  `conflicts` (e.g. "maker remembers ash; the Met says elm").
- **Never a source:** Wikipedia (use it to *find* sources), Pinterest,
  Tumblr, resale listings, fan sites, AI-written summaries.
- **People** are named only from captions, credits or sources, never
  recognised by face.

## 6. Write the entry

Match the rest of the archive (the audit checks the numbers):

| Field | Standard |
|---|---|
| `title` | `Brand SS 2023` (season and year must match the show) |
| `subtitle` | the collection's own name if it has one, else empty |
| `summary_plain` | 30–45 plain words: what happened and why it mattered |
| `notes.provenance` | 90–350 words: date, venue, who, what was shown and how it was made and staged, how it was received at the time |
| `notes.strategy` | 120–300 words: the business case, like a consultant's brief: the house's position going in, the PR built into the show, what it was selling (accessories, categories, collaborations), the sourced outcome, and a closing verdict on whether it worked and what it cost. Business figures are sourced like any fact or the text says it is reasoning from what is visible. Full rules: docs/strategy-critique-plan.md |
| `notes.critique` | 120–300 words: the site's own opinion. Open with a verdict, test the show's reputation, name weak spots and strengths directly, judge its legacy. Every opinion gives its reason. Full rules: docs/strategy-critique-plan.md |
| `notes.theory` | 180–380 words, written for readers new to theory: who the thinker is, the idea in plain words with terms defined, an everyday example, why it matters for clothes, then this show, tied to specific looks, with the work cited (title and year). Researched like a fact. Shows may share a thinker when the idea fits both, as long as each says something of its own. Full rules: docs/theory-plan.md |
| `tags` | all nine. `brand`, `era`, `politics`, `gender`, `geography` and `format` must use the exact wording in `taxonomyData` (`js/modules/core-state.js`): the filters match whole values, so "New York (CFDA/NYFW)" never shows under "New York (CFDA)". Separate several values with ` \| `. A new brand is added to the `brand` list first; a value the list lacks is added there, not invented in the entry. The theme comes from `politics`, tested in a fixed order (`js/modules/categories.js`): any Body Politics value puts a show in "Changing the body" whatever else is listed, then class or institutional critique, then queer or subculture, then globalisation or race, then technology or ecology. Check which theme the show lands in |
| `vibes` | 3 to 5 chips, only from `content/chips.json`. A chip links shows, so never invent a one-off; details go in the text |
| `sources` | every source read and used, with `publication`, `date`, `url`, `type` (`archive` for museum records) |

**House style:** plain English. Say what happened and what it meant. No
empty theory formula ("engages with…", "it asserts…"): theory belongs in
the Theory section, argued and sourced (docs/theory-plan.md), no padding, no film or
cinema framing: the site is strictly fashion. Materials and techniques only
when a source names them; otherwise describe what is visible ("a stiff,
glossy fabric"), not a guess ("PVC").

**Own voice, no press names:** the summary, notes and hotspots are THE
LEXICON's own analysis. They never name the publications, critics,
journalists, retailers or social accounts the facts came from: no "WWD
reported", "one critic called", "AnOther named", "reviews said". Keep the
fact or idea and say it directly; the source stays in `sources` and the
research file. Keep the critics' thoughts too, rewritten as the site's own
judgement in its own words (an argued view, not a borrowed line or a
claim of fact). Every judgement says why: give the reasoning behind each
criticism or piece of praise ("…, because …"), grounded in what the show
actually did. Never invent a fact to replace an attribution. What may be named: the designer and the people who made or
took part in the show (models only when a source names them); museums and
archives that hold the work; and culture theorists and academics (Barthes,
Bourdieu, Butler, Haraway, Hebdige, hooks, Baudrillard, Benjamin and so on)
where the connection genuinely explains the show. `npm run audit` flags any
press name in show text.

## 7. Hotspots and credit

**Hotspots:** 1 to 3 per photo. Each has `x`/`y` (percent from the photo's
left and top), a `label` of up to 7 words, and a `description` of 8 to 70
words that says what is visible at that spot, with sourced context where it
helps. Place each one on the thing it names.

```
npm run show:sheet -- <id>        draws every hotspot on its photo: tests/.sheets/<id>/
```

**Check by eye, every photo:** the dot sits on what the label names; the
description matches what is visible *in that photo* (colour, cut, material
as seen); nothing describes a different look. Whole sets of hotspots on the
wrong photos have happened here before, and only this check catches it.

**Credit:** `photo_credit` exactly as the gallery prints it (e.g.
`Filippo Fior / Gorunway.com`), and `image_source` with the gallery's name
and URL.

## 8. Record the claims

In `content/research/<id>.json`, list every fact the text states:

```json
{ "claim": "Shown on 30 September 2022 at the Musée des Arts et Métiers",
  "in": "provenance",
  "sources": ["https://www.dezeen.com/…", "https://fashionunited.uk/…"] }
```

At least 10 claims. Each cites URLs from the show's `sources`, and every
listed source must be used by at least one claim. If a fact has no source,
it comes out of the text. Set `checked` to the date you finished.

## 9. Exceptions

When a show genuinely can't meet a photo rule, set `photo_limits` in its
research file, with the reason. The audit then holds it to those limits:

```json
"photo_limits": { "min": 9, "why": "The show had nine looks; all nine are here." }
"photo_limits": { "min_long_side": 850, "min_short_side": 560,
                  "why": "1966 show: the museum's scans are the largest copies that exist." }
```

Keys: `min`, `max`, `min_long_side`, `min_short_side`, `min_ratio`, `max_ratio`.

## 10. Check and ship

```
npm run audit -- <id>        every finding for this show (notes marked · are for a person to look at)
npm run preflight            full build, including the audit
npm run test:flows
npm run test:mobile
npm run verify-deploy        builds the commit in a fresh checkout, as Vercel will
```

Commit, then push `main` only after `verify-deploy` passes on that commit.

**Audit notes (·)** never fail the build: a photo that looks soft next to the
rest of the archive, or one with a solid black edge band. Dim shows and dark
1990s scans trip these too. Look, and use a better copy or crop if there is one.

## Bringing an older show up to standard

The 45 shows written before the audit are listed in
`content/audit-legacy.json`; their findings are warnings
(`npm run audit -- --legacy` lists them all). To bring one up to standard:
read its gallery into a research file (step 3), run
`npm run gallery -- match <id> --write`, record its claims (step 8), fix every
finding from `npm run audit -- <id>`, then remove it from
`content/audit-legacy.json`. From then on it is held to every rule.

## Commands

| Command | What it does |
|---|---|
| `npm run new-entry <id>` | entry, research file, photo folder, order |
| `npm run gallery -- fetch <id> <looks>` | download chosen looks from the gallery and record them |
| `npm run gallery -- match <id> [--write]` | find each photo among the gallery's looks |
| `npm run optimize-images` | sizes, WebP copies, colours, fingerprints, quality scores |
| `npm run show:sheet -- <id>` | photo sheets with hotspots drawn on, plus the show's text |
| `npm run audit [-- <id> \| --legacy]` | photo, research and template checks |
| `npm run verify-deploy` | build a commit as Vercel will, before pushing |

**Tags come from fixed lists.** Every value in a show's `tags` must be one in
`taxonomyData` in js/modules/core-state.js, and the audit fails otherwise.
Pick the closest group ("Leather & Skins", not "laser-cut leather") and put
the exact material or technique in the notes and hotspots. Add a new value to
the list only when no group fits, and say why in the commit.

## Tagging rules

- **House and Designer:** the label, and who designed this show (from a source).
- **Decade:** the collection year (Spring/Summer 2020 is 2020s).
- **City:** where it was shown, or where the label presented it online.
- **Theme** (`politics`): what the show argues about, one or two.
- **Materials:** only ones you can see in the photos or a source names. The
  main ones, at most three.
- **Silhouette** (`anatomy`): the shape most looks share, at most three.
- **Theories:** only ideas the show's own text actually discusses, at most three.
- **Staging** (`format`): how it was presented.
- **Gender:** who wore it on the runway or in the lookbook.
- **Moment** (optional): Debut (designer's or label's first show), New Creative
  Director (first show at an existing house), Farewell, Anniversary, or
  Controversy (public complaint or backlash at the time, not our own opinion).

**Evidence.** For each material, theory, silhouette and moment tag, quote the
sentence or phrase of the show's own text that supports it in
content/tags-reviewed.json:
`{ "<id>": { "materials: Denim": "a jacket cut from raw denim" } }`.
The audit checks that the quote is really in the show. If nothing supports a
tag, remove the tag; do not write text to fit it.
