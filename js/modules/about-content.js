/**
 * about-content.js — the About text, in one place.
 *
 * Used by the About pop-up in the app (app.js, loaded when it opens) and by
 * the static /about page (generate-static-pages.mjs, for direct visits and
 * search engines), so the two can't drift apart. Plain ES module with no
 * browser APIs: it runs in Node too.
 */
import { CATEGORY_PLAIN, CATEGORY_LABELS } from './categories.js?v=3de72646';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** One-line description, for meta tags. No show count here or in the text:
 *  the archive keeps growing, so the About page never states a number. */
export function aboutDescription(_count, span) {
  return `THE LEXICON explains famous fashion shows (${span}): what they meant, where the ideas came from, and what they inspired.`;
}

/**
 * The About text as HTML. `headingTag` is the tag for the big headline:
 * 'h1' on the static page, a paragraph-level element inside the pop-up
 * (which already has its own dialog title).
 */
export function aboutHtml(_count, span, { headingTag = 'h1' } = {}) {
  const ideas = Object.keys(CATEGORY_PLAIN).map((k) =>
    `<li><strong>${esc(CATEGORY_PLAIN[k].title)}</strong> ${CATEGORY_LABELS[k].toLowerCase() === CATEGORY_PLAIN[k].title.toLowerCase() ? '' : `<span class="theory">${esc(CATEGORY_LABELS[k])}</span>`}<br>${esc(CATEGORY_PLAIN[k].blurb)}</li>`).join('\n      ');
  const H = headingTag;
  // the pop-up already has "About" as its title, so the label is page-only
  const label = H === 'h1' ? '<p class="eyebrow">About</p>\n    ' : '';
  return `${label}<${H} class="about-headline">Fashion shows, explained.</${H}>
    <p class="lede">THE LEXICON explains famous fashion shows from ${esc(span)}: what happened, why people still talk about them, where the ideas came from and what they went on to inspire.</p>

    <h2>Who makes it</h2>
    <p>THE LEXICON is researched and written by Angelo Sanchez Dela Cruz, a researcher and cultural analyst based in London. It is independent: no brand pays to appear, there are no ads, and nothing you do on the site is tracked.</p>

    <h2>Who it's for</h2>
    <p>Anyone curious about why clothes look the way they do, from a student starting an essay to a designer checking where an idea came from. Every show starts with a short, plain summary; the longer notes underneath go into the detail for people who want it. Stylists, historians and critics can use it for references that hold up.</p>

    <h2>How shows are chosen</h2>
    <p>A show earns a place if it changed what fashion did or argued about afterwards, or marks a turning point for its designer, and if its photos can be credited and its claims sourced. New-season shows are also included as current coverage, before anyone can know what they will change.</p>

    <h2>How each show is written up</h2>
    <ul>
      <li><strong>A plain summary</strong> of what happened and why it matters.</li>
      <li><strong>Notes pinned to the photos</strong>, usually three per look, on what you are looking at.</li>
      <li><strong>Four longer notes:</strong> provenance (what happened and how it was made), critique (our verdict, with the reasons), strategy (what the show was for as a business, and whether it worked) and theory (the ideas that explain it, in plain words).</li>
      <li><strong>Sources</strong> for every show, so you can check the facts and cite them.</li>
      <li><strong>Tags</strong> on nine axes (designer, era, politics, theory, gender, materials, place, body and format) that link related shows in the Nexus.</li>
    </ul>

    <h2>The six big ideas</h2>
    <p>Every show is filed under one big idea. The plain name comes first; where a theory name sits underneath, it is the one used in fashion writing.</p>
    <ul class="ideas">
      ${ideas}
    </ul>

    <h2>Get in touch</h2>
    <p>Spotted a mistake, want to suggest a show, or need a press kit? Email <a href="mailto:info@thelexicon.xyz">info@thelexicon.xyz</a>. For institutional licensing: <a href="mailto:licensing@thelexicon.xyz">licensing@thelexicon.xyz</a>.</p>`;
}
