// page-theme.js — the static pages (/about, /glossary, /privacy, /terms) use
// the theme the reader picked in the app, the same way js/boot.js does for the
// app: light only if 'lexicon-theme' is 'light', dark otherwise. A separate
// file, not inline: the site's CSP (script-src 'self') blocks inline scripts.
(function () {
  var saved;
  try { saved = localStorage.getItem('lexicon-theme'); } catch (e) {}
  document.documentElement.classList.toggle('light', saved === 'light');
})();
