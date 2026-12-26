/**
 * connection-matrix.js
 * Nexus connections panel with force-directed graph and list views.
 */

import { $, resolveImgSrc, BROKEN_ASSET, shortBrand, escapeHtml } from './core-utils.js?v=10cc16b5';
import { AppState } from './core-state.js?v=10cc16b5';
import { getTranslation } from './translations.js?v=10cc16b5';
import { safeCover } from './categories.js?v=10cc16b5';

// The graph is drawn in white on a dark ground in both themes, so it uses
// the accent's dark-theme value (oxide lifted to 6.3:1 on black).
const accent = () => '#C4807A';

// Track active simulation cleanup across re-opens
let _cancelSim = null;
let _currentView = 'list'; // 'list' | 'timeline' | 'graph'
let _lastEntry = null;
let _lastConnections = null;
let _lastCallbacks = null;
let _lastArchiveData = null;

// How much each kind of shared tag counts towards two shows being close.
const WEIGHTS = { designer: 1.6, brand: 1, theories: 1.3, politics: 1, anatomy: 1, materials: 0.9, format: 0.5, moment: 0.7, era: 0.4, geography: 0.3 };
const REASONS = {
  brand: v => `Same house: ${v}`,
  designer: v => `Same designer: ${v}`,
  theories: v => `Both draw on ${v}`,
  politics: v => `Both are about ${v}`,
  anatomy: v => `Similar shape: ${v}`,
  materials: v => `Both use ${v}`,
  format: v => `Staged the same way: ${v}`,
  moment: v => `Same kind of moment: ${v}`,
  era: v => `Same period: ${v}`,
  geography: v => `Both shown in ${v}`,
};
const valuesOf = (e, key) => String(e.tags?.[key] || '').split('|').map(v => v.trim()).filter(Boolean);

export function rankRelated(entry, archiveData, limit = 8) {
  const uses = new Map();
  archiveData.forEach(e => Object.keys(WEIGHTS).forEach(key => {
    new Set(valuesOf(e, key)).forEach(v => uses.set(key + v, (uses.get(key + v) || 0) + 1));
  }));
  return archiveData.filter(e => e.id !== entry.id).map(rel => {
    const shared = [];
    Object.keys(WEIGHTS).forEach(key => {
      const theirs = new Set(valuesOf(rel, key));
      valuesOf(entry, key).filter(v => theirs.has(v)).forEach(value => {
        shared.push({ key, value, score: WEIGHTS[key] * Math.log(archiveData.length / uses.get(key + value)) });
      });
    });
    // A designer's own label would otherwise give the same reason twice.
    const house = new Set(shared.filter(x => x.key === 'brand').map(x => x.value));
    for (let i = shared.length - 1; i >= 0; i--) if (shared[i].key === 'designer' && house.has(shared[i].value)) shared.splice(i, 1);
    shared.sort((a, b) => b.score - a.score);
    return { rel, shared, score: shared.reduce((n, x) => n + x.score, 0) };
  }).filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score || String(a.rel.id).localeCompare(String(b.rel.id)))
    .slice(0, limit);
}

export function openConnectionMatrix(entryId, archiveData, callbacks) {
  const entry = archiveData.find(e => e.id === entryId);
  if (!entry) return;
  const connections = rankRelated(entry, archiveData);

  _lastEntry = entry;
  _lastConnections = connections;
  _lastCallbacks = callbacks;
  _lastArchiveData = archiveData;

  const matrix = $('connection-matrix');
  if (matrix) {
    matrix.classList.remove('hidden');
    matrix.classList.add('open');
  }
  document.body.style.overflow = 'hidden';

  // Bind tab switching (once)
  const tabGraph    = $('nexus-tab-graph');
  const tabTimeline = $('nexus-tab-timeline');
  const tabList     = $('nexus-tab-list');
  if (tabGraph && !tabGraph._nexusBound) {
    tabGraph._nexusBound = true;
    tabGraph.addEventListener('click',    () => setNexusView('graph'));
    tabTimeline.addEventListener('click', () => setNexusView('timeline'));
    tabList.addEventListener('click',     () => setNexusView('list'));
  }

  setNexusView(_currentView, true);
}

const TABS = ['list', 'timeline', 'graph'];
function setNexusView(view, force = false) {
  if (view === _currentView && !force) return;
  _currentView = view;

  // Update tab aria states
  TABS.forEach(t => {
    const el = $(`nexus-tab-${t}`);
    if (!el) return;
    const active = t === view;
    el.setAttribute('aria-selected', active ? 'true' : 'false');
  });

  if (_cancelSim) { _cancelSim(); _cancelSim = null; }

  const content = $('matrix-content');
  if (!content || !_lastEntry) return;

  if (view === 'graph') {
    renderGraph(_lastEntry, _lastConnections, _lastCallbacks, content);
  } else if (view === 'timeline') {
    renderTimeline(_lastEntry, _lastConnections, _lastCallbacks, content);
  } else {
    renderList(_lastEntry, _lastConnections, _lastCallbacks, content);
  }
}

// ── GRAPH VIEW ───────────────────────────────────────────────────────────────

function renderGraph(entry, connections, callbacks, container) {
  container.innerHTML = '';
  container.style.overflow = 'hidden';

  const W = container.clientWidth  || 700;
  const H = container.clientHeight || 500;

  // Build node + link structures
  const nodes = [];
  const nodeMap = new Map();
  const links  = [];

  const anchor = {
    id: entry.id,
    brand: (entry.tags?.brand || entry.id).toUpperCase(),
    year: entry.year || '',
    isCurrent: true,
    x: W / 2, y: H / 2,
    vx: 0, vy: 0,
    degree: 0,
  };
  nodes.push(anchor);
  nodeMap.set(entry.id, anchor);

  connections.forEach(({ rel }) => {
    const angle = (nodes.length / connections.length) * 2 * Math.PI;
    const node = {
      id: rel.id,
      brand: (rel.tags?.brand || rel.id).toUpperCase(),
      year: rel.year || '',
      isCurrent: false,
      x: W / 2 + Math.cos(angle) * 160,
      y: H / 2 + Math.sin(angle) * 160,
      vx: 0, vy: 0, degree: 1,
    };
    nodes.push(node);
    nodeMap.set(rel.id, node);
    links.push({ source: anchor, target: node });
  });

  // SVG
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-labelledby', 'nexus-graph-title');
  svg.style.cssText = 'width:100%;height:100%;display:block;';
  const svgTitle = document.createElementNS(NS, 'title');
  svgTitle.id = 'nexus-graph-title';
  svgTitle.textContent = `Connection graph for ${anchor.brand} ${anchor.year}`;
  svg.appendChild(svgTitle);

  // Link elements — rendered first so nodes appear on top
  const linkEls = links.map(() => {
    const line = document.createElementNS(NS, 'line');
    line.setAttribute('stroke', 'currentColor');
    line.setAttribute('stroke-width', '1');
    line.setAttribute('stroke-opacity', '0.35');
    svg.appendChild(line);
    return line;
  });

  // Node groups
  const nodeEls = nodes.map(node => {
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('tabindex', '0');
    g.setAttribute('role', 'button');
    g.setAttribute('aria-label', `${node.brand} ${node.year}`);

    const radius = node.isCurrent ? 16 : 8;
    const circle = document.createElementNS(NS, 'circle');
    circle.setAttribute('r', radius);
    circle.setAttribute('fill', node.isCurrent ? accent() : 'currentColor');
    circle.setAttribute('stroke', node.isCurrent ? accent() : 'currentColor');
    circle.setAttribute('stroke-width', node.isCurrent ? '3' : '1');
    g.appendChild(circle);

    const label = document.createElementNS(NS, 'text');
    label.setAttribute('text-anchor', 'middle');
    label.setAttribute('dy', `${radius + 10}px`);
    label.setAttribute('fill', node.isCurrent ? accent() : 'currentColor');
    label.setAttribute('font-size', '11');
    label.setAttribute('font-family', 'ui-monospace,monospace');
    label.setAttribute('pointer-events', 'none');
    label.textContent = shortBrand(node.brand);
    g.appendChild(label);

    if (!node.isCurrent) {
      g.style.cursor = 'pointer';
      const openEntry = () => {
        if (callbacks?.openDetail) {
          closeConnectionMatrix();
          callbacks.openDetail(node.id);
        }
      };
      g.addEventListener('click', openEntry);
      g.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openEntry(); }
      });
      // Hover highlight
      g.addEventListener('mouseenter', () => {
        circle.setAttribute('fill', accent());
        label.setAttribute('fill', accent());
      });
      g.addEventListener('mouseleave', () => {
        circle.setAttribute('fill', 'currentColor');
        label.setAttribute('fill', 'currentColor');
      });
    }

    svg.appendChild(g);
    return { g, node, radius };
  });

  container.appendChild(svg);

  // ── Vanilla force simulation ──────────────────────────────────────────────
  const REPULSION    = 3000;
  const LINK_DIST    = Math.min(170, Math.min(W, H) / 2 - 50);
  const LINK_STR     = 0.04;
  const CENTER_STR   = 0.015;
  const DAMPING      = 0.72;
  const MARGIN       = 30;
  let   frame        = null;
  let   tick         = 0;
  const MAX_TICKS    = 250;

  function simulate() {
    tick++;

    // Repulsion between every pair
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy || 1;
        const d  = Math.sqrt(d2);
        const f  = REPULSION / d2;
        const fx = dx / d * f;
        const fy = dy / d * f;
        if (!a.isCurrent) { a.vx -= fx; a.vy -= fy; }
        if (!b.isCurrent) { b.vx += fx; b.vy += fy; }
      }
    }

    // Link attraction
    links.forEach(({ source: a, target: b }) => {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d  = Math.sqrt(dx * dx + dy * dy) || 1;
      const delta = (d - LINK_DIST) * LINK_STR;
      const fx = dx / d * delta;
      const fy = dy / d * delta;
      if (!a.isCurrent) { a.vx += fx; a.vy += fy; }
      if (!b.isCurrent) { b.vx -= fx; b.vy -= fy; }
    });

    // Centre + damping + bounds
    const coolingFactor = Math.max(0.3, 1 - tick / MAX_TICKS);
    nodes.forEach(n => {
      if (n.isCurrent) return;
      n.vx += (W / 2 - n.x) * CENTER_STR * coolingFactor;
      n.vy += (H / 2 - n.y) * CENTER_STR * coolingFactor;
      n.vx *= DAMPING;
      n.vy *= DAMPING;
      n.x = Math.max(MARGIN, Math.min(W - MARGIN, n.x + n.vx));
      n.y = Math.max(MARGIN, Math.min(H - MARGIN, n.y + n.vy));
    });

    // Update DOM
    linkEls.forEach((line, i) => {
      const { source, target } = links[i];
      line.setAttribute('x1', source.x);
      line.setAttribute('y1', source.y);
      line.setAttribute('x2', target.x);
      line.setAttribute('y2', target.y);
    });
    nodeEls.forEach(({ g, node }) => {
      g.setAttribute('transform', `translate(${node.x},${node.y})`);
    });

    if (tick < MAX_TICKS) {
      frame = requestAnimationFrame(simulate);
    }
  }

  frame = requestAnimationFrame(simulate);
  _cancelSim = () => { if (frame) cancelAnimationFrame(frame); };

  // Empty state — show peer suggestions by same era or analytical category
  if (connections.length === 0) {
    container.innerHTML = '';
    container.style.overflow = '';
    renderNexusEmptyState(entry, container);
  }
}

function renderNexusEmptyState(entry, container) {
  const lang = AppState.language;
  const archiveData = _lastArchiveData || [];
  const callbacks = _lastCallbacks;

  // Find peers: same era OR same tag category (politics)
  const peers = archiveData.filter(e => {
    if (e.id === entry.id) return false;
    return e.tags?.era === entry.tags?.era ||
      (e.tags?.politics && entry.tags?.politics &&
       e.tags.politics.split('|')[0].trim() !== entry.tags.politics.split('|')[0].trim() &&
       e.tags.politics.toLowerCase().slice(0, 15) === entry.tags.politics.toLowerCase().slice(0, 15));
  }).slice(0, 6);

  const peerCards = peers.length ? `
    <div class="nexus-peers">
      <p class="t-mono-xs font-mono uppercase tracking-[0.18em] opacity-40 mb-3">From the same era</p>
      <div class="nexus-peers-grid">
        ${peers.map(p => {
          const img = safeCover(p)?.src ? resolveImgSrc({ src: safeCover(p).src }) : '';
          const brand = (p.tags?.brand || p.id).toUpperCase();
          const year = p.year || '';
          return `<button type="button" class="nexus-peer-card focus-ring" data-entry-id="${p.id}" aria-label="Open ${brand} ${year}">
            ${img ? `<img src="${img}" alt="" loading="lazy" decoding="async">` : ''}
            <span class="nexus-peer-label">${brand}<br>${year}</span>
          </button>`;
        }).join('')}
      </div>
    </div>` : '';

  container.innerHTML = `
    <div class="matrix-section nexus-empty">
      <p class="t-mono-xs uppercase tracking-[0.2em] opacity-40 mb-1">Nexus</p>
      <p class="t-mono-sm font-mono text-white/50 mb-4">This entry's connections are still being mapped.</p>
      ${peerCards}
    </div>`;

  container.querySelectorAll('.nexus-peer-card img').forEach(img => {
    img.addEventListener('error', () => {
      img.style.display = 'none';
    }, { once: true });
  });

  if (callbacks) {
    container.querySelectorAll('[data-entry-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        callbacks.openDetail(btn.dataset.entryId, 0);
      });
    });
  }
}

// ── TIMELINE VIEW ────────────────────────────────────────────────────────────

function renderTimeline(entry, connections, callbacks, container) {
  container.innerHTML = '';
  container.style.overflow = 'auto';

  if (!connections.length) {
    container.innerHTML = `<div class="matrix-section"><p class="t-mono-xs uppercase tracking-[0.15em] opacity-40 text-center py-8">${getTranslation('nexus_no_connections', AppState.language)}</p></div>`;
    return;
  }

  // Bucket by year
  const byYear = new Map();
  // Include current entry
  const currentYear = parseInt(entry.year) || 0;
  byYear.set(currentYear, [{ rel: entry, shared: [], isCurrent: true }]);

  connections.forEach(({ rel, shared }) => {
    const yr = parseInt(rel.year) || 0;
    if (!byYear.has(yr)) byYear.set(yr, []);
    byYear.get(yr).push({ rel, shared, isCurrent: false });
  });

  const years = [...byYear.keys()].sort((a, b) => a - b);
  const minYear = years[0];
  const maxYear = years[years.length - 1];

  // Render as a scrollable vertical timeline
  let html = `<div class="nexus-tl-wrap">`;
  html += `<p class="nexus-tl-caption">Connected entries — ${minYear}–${maxYear}</p>`;
  html += `<div class="nexus-tl-track">`;
  // Vertical line
  html += `<div class="nexus-tl-line"></div>`;

  years.forEach(yr => {
    const items = byYear.get(yr);
    items.forEach(({ rel, shared, isCurrent }) => {
      const isCur = isCurrent || rel.id === entry.id;
      const brand = rel.tags?.brand || rel.id;
      const season = rel.season || '';
      const dotClass = isCur ? 'nexus-tl-dot--current' : `nexus-tl-dot--${shared[0]?.key || 'era'}`;
      const reason = !isCur && shared[0] ? `<span class="nexus-tl-key">${escapeHtml(REASONS[shared[0].key](getTranslation(shared[0].value, AppState.language)))}</span>` : '';

      html += `<div class="nexus-tl-item${isCur ? '' : ' nexus-tl-item--clickable'}" ${isCur ? '' : `data-tl-id="${rel.id}"`} role="${isCur ? 'presentation' : 'button'}" tabindex="${isCur ? '-1' : '0'}" aria-label="${isCur ? '' : `Open ${brand} ${yr}`}">`;
      // Dot on timeline
      html += `<div class="nexus-tl-dot ${dotClass}"></div>`;
      // Year
      html += `<div class="nexus-tl-year${isCur ? ' nexus-tl-year--current' : ''}">${yr}${season ? ' · ' + season.toUpperCase() : ''}</div>`;
      // Brand
      html += `<div class="nexus-tl-brand${isCur ? ' nexus-tl-brand--current' : ''}">${brand}</div>`;
      if (reason) html += `<div class="nexus-tl-keys">${reason}</div>`;
      html += `</div>`;
    });
  });

  html += `</div></div>`;
  container.innerHTML = html;

  // Bind clicks
  container.querySelectorAll('[data-tl-id]').forEach(el => {
    const open = () => {
      if (callbacks?.openDetail) {
        closeConnectionMatrix();
        callbacks.openDetail(el.dataset.tlId);
      }
    };
    el.addEventListener('click', open);
    el.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
    });
    el.addEventListener('mouseenter', () => el.style.opacity = '0.75');
    el.addEventListener('mouseleave', () => el.style.opacity = '1');
  });
}

// ── LIST VIEW ─────────────────────────────────────────────────────────────────

function renderList(entry, connections, callbacks, container) {
  if (_cancelSim) { _cancelSim(); _cancelSim = null; }
  container.innerHTML = '';
  container.style.overflow = 'auto';

  const lang = AppState.language;
  const t = k => getTranslation(k, lang);

  let html = `<div class="matrix-section">
    <p class="matrix-section-title">Shows closest to ${escapeHtml(entry.tags.brand)}, ${escapeHtml(entry.season)} ${escapeHtml(entry.year)}</p>`;

  if (!connections.length) {
    html += `<p class="t-mono-xs uppercase tracking-[0.15em] opacity-60 text-center py-8">${t('nexus_no_connections')}</p>`;
  } else {
    html += '<ul class="nexus-related">';
    connections.forEach(({ rel, shared }) => {
      const reasons = shared.slice(0, 3).map(x => `<span class="nexus-related-why">${escapeHtml(REASONS[x.key](t(x.value)))}</span>`).join('');
      html += `<li><button type="button" class="matrix-entry nexus-related-card focus-ring" data-matrix-entry-id="${rel.id}">
        <img src="${resolveImgSrc(safeCover(rel))}" alt="" class="nexus-related-thumb" />
        <span class="nexus-related-text">
          <span class="nexus-related-name">${escapeHtml(rel.tags.brand)}</span>
          <span class="nexus-related-year">${escapeHtml(rel.season)} ${escapeHtml(rel.year)}</span>
          ${reasons}
        </span>
      </button></li>`;
    });
    html += '</ul>';
  }
  html += '</div>';

  container.innerHTML = html;

  container.querySelectorAll('.matrix-entry img').forEach(img => {
    img.addEventListener('error', () => {
      img.src = BROKEN_ASSET;
      img.style.filter = 'none';
    }, { once: true });
  });

  container.addEventListener('click', e => {
    const el = e.target.closest('.matrix-entry');
    if (el && callbacks?.openDetail) {
      closeConnectionMatrix();
      callbacks.openDetail(el.dataset.matrixEntryId);
    }
  }, { once: true });
}

// ── CLOSE ─────────────────────────────────────────────────────────────────────

export function closeConnectionMatrix() {
  if (_cancelSim) { _cancelSim(); _cancelSim = null; }
  const matrix = $('connection-matrix');
  if (matrix) {
    matrix.classList.remove('open');
    matrix.classList.add('hidden');
  }
  document.body.style.overflow = '';
}
