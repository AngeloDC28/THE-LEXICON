/**
 * telemetry.js
 * The one-line status text in the header.
 *
 * This used to be a typewriter cycling through a dozen in-joke lines
 * ("INTERCEPTING ANTI-CONSUMERIST SIGNALS", …) and stamping an ACTION_LOG
 * line on every entry open. It wore thin after the first visit, and because
 * it rewrote the header text every 25–45ms it also kept the page translator's
 * MutationObserver busy for the whole session. It now shows one fixed,
 * factual line built from the archive itself.
 */

import { $ } from './core-utils.js?v=b6f98659';

// Last year the archive's scope covers, shown in the header.
export const ARCHIVE_SCOPE_END = 2027;

export function initHeaderTypewriter(archiveData) {
  const textEl = $('telemetry-text');
  if (!textEl || !archiveData || !archiveData.length) return;
  // One brand per show, so "45 ENTRIES · 45 BRANDS" read like a placeholder.
  const years = archiveData.map(e => e.year).filter(Boolean);
  // The span is the archive's scope: from its earliest show up to the
  // current fashion year (2027 collections were first shown in autumn 2026),
  // or later if a newer show is ever added.
  const end = Math.max(ARCHIVE_SCOPE_END, ...years);
  textEl.textContent = `${archiveData.length} SHOWS · ${Math.min(...years)}–${end}`;
}

