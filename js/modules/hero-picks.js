/**
 * hero-picks.js — which shows the home page features, in order.
 *
 * Shared by app.js (the rotating featured show) and the build
 * (optimize-output.mjs writes the first one into index.html, so its photo and
 * text appear before any script runs). Keep the rule in this one place so the
 * two always agree. No browser APIs: it runs in Node too.
 */
import { getTagCategory } from './categories.js?v=3de72646';

export const HERO_CATS = ['corporeal', 'critique', 'subculture', 'semiotic'];
const PER_IDEA = 2;

/** The two newest shows with notes in each of four big ideas (up to 8),
 *  in rotation order: one per idea, then the second per idea. */
export function pickHeroEntries(archiveData) {
  const sorted = [...archiveData].sort((a, b) => (b.year || 0) - (a.year || 0));
  const hasNotes = (e) => !e.images?.[0]?.src?.includes('/withheld/') && (e.note_keys || []).some((k) => k === 'critique' || k === 'provenance');
  const byCat = HERO_CATS.map((cat) =>
    sorted.filter((e) => getTagCategory(e.tags?.politics || '') === cat && hasNotes(e)).slice(0, PER_IDEA));
  const picks = [];
  for (let round = 0; round < PER_IDEA; round++) for (const list of byCat) if (list[round]) picks.push(list[round]);
  // Fallback: the most recent shows with any notes
  if (picks.length < 2) {
    sorted.filter(hasNotes).slice(0, 4).forEach((e) => { if (!picks.includes(e)) picks.push(e); });
  }
  return picks;
}
