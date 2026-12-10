// @ts-check
/**
 * Client-side interoperability exports for Gemini Agent Blueprints:
 * - `extractDiagramGraph(source)`: builds a normalized structural graph (containers, cards, wires)
 *   from a `DiagramGraph`, a `StageView`, or a rendered desktop `<svg>` element.
 * - `toDrawio(source)`: serializes the current desktop diagram as uncompressed draw.io (`mxfile` /
 *   `mxGraphModel`) XML with individually movable/editable cards, parented container frames,
 *   embedded SVG card icons, and attached orthogonal edges.
 * - `toDendrite(source)`: serializes the current diagram as valid v3.3 Dendrite DSL mapped to a
 *   zero-orphan Bento Matrix + `dockTo` layout with official Google Cloud icon keys.
 */

import { ICON_PACK } from './icon-pack.js';
import { resolveIcon, iconSvgString } from './icons.js';

export const DEFAULT_DRAWIO_FILENAME = 'gemini-agent-blueprints-architecture.drawio';
export const DEFAULT_DENDRITE_FILENAME = 'gemini-agent-blueprints-architecture.dendrite';

/**
 * @typedef {import('./icon-pack.js').IconPack} IconPack
 * @typedef {'zone'|'plane'|'region'|'standby-region'|'gcp-boundary'|'banner'} ContainerKind
 * @typedef {'recommended'|'defer'|'unavailable'|'byo'|'plain'|'standby'} NodeVisualState
 * @typedef {'flow'|'control'|'gap'} WireKind
 * @typedef {'top'|'right'|'bottom'|'left'} AnchorSide
 *
 * @typedef {Object} DiagramContainer
 * @property {string} id
 * @property {ContainerKind} kind
 * @property {string} title
 * @property {string} [subtitle]
 * @property {string} [parentId]
 * @property {string} [tone]
 * @property {number} x
 * @property {number} y
 * @property {number} width
 * @property {number} height
 *
 * @typedef {Object} DiagramNode
 * @property {string} id
 * @property {string} [componentId]
 * @property {string} [pillarId]
 * @property {string} title
 * @property {string} product
 * @property {string} subtitle
 * @property {string} badge
 * @property {string} [badgeTone]
 * @property {NodeVisualState} state
 * @property {boolean} [sandbox]
 * @property {string} [tone]
 * @property {string} [parentId]
 * @property {number} x
 * @property {number} y
 * @property {number} width
 * @property {number} height
 *
 * @typedef {Object} DiagramEdge
 * @property {string} id
 * @property {string} source
 * @property {string} target
 * @property {WireKind} kind
 * @property {string} [label]
 * @property {string} [step]
 * @property {boolean} [bidirectional]
 * @property {number[][]} [points]
 * @property {number[]} [labelPoint]
 *
 * @typedef {Object} DiagramGraph
 * @property {string} title
 * @property {string} subtitle
 * @property {number} width
 * @property {number} height
 * @property {boolean} multiRegion
 * @property {boolean} inGcp
 * @property {DiagramContainer[]} containers
 * @property {DiagramNode[]} nodes
 * @property {DiagramEdge[]} edges
 */

/**
 * @typedef {Object} MinimalDomNode
 * @property {string} [tagName]
 * @property {string} [textContent]
 * @property {(MinimalDomNode | string)[]} [children]
 * @property {string} [className]
 * @property {{ contains?: (name: string) => boolean }} [classList]
 * @property {(name: string) => string | null} getAttribute
 * @property {(selector: string) => Iterable<MinimalDomNode>} querySelectorAll
 */

/**
 * Normalizes `NodeList` (real DOM) or `Array` (test fake) into an array.
 * @param {MinimalDomNode} root
 * @param {string} selector
 * @returns {MinimalDomNode[]}
 */
function queryAll(root, selector) {
  return Array.from(root.querySelectorAll(selector));
}

/** @param {string} value */
function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** @param {string} value */
function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** @param {string} value */
function slugify(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** @param {string} value */
function toDendriteId(value, prefix = 'n') {
  const clean = String(value ?? '')
    .replace(/[^a-zA-Z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!clean) return `${prefix}_item`;
  return /^[0-9]/.test(clean) ? `${prefix}_${clean}` : clean;
}

/**
 * Dendrite linter (`brand-naming`) flags literal "GCP" / "Google Cloud Platform" in rendered labels.
 * @param {string} value
 */
function dendriteSafeText(value) {
  return String(value ?? '')
    .replace(/\bGoogle Cloud Platform\b/g, 'Google Cloud')
    .replace(/\bGCP\b/g, 'Google Cloud')
    .replace(/\s+/g, ' ')
    .trim();
}

/** @param {string} value */
function escapeDendriteStr(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r?\n/g, '\\n');
}

/**
 * @param {MinimalDomNode} node
 * @param {string} cls
 */
function hasClass(node, cls) {
  if (node.classList && typeof node.classList.contains === 'function') {
    return node.classList.contains(cls);
  }
  const attr = (typeof node.getAttribute === 'function' ? node.getAttribute('class') : node.className) ?? '';
  return String(attr).split(/\s+/).includes(cls);
}

/**
 * @param {MinimalDomNode} node
 * @returns {string}
 */
function toneOf(node) {
  const attr = (typeof node.getAttribute === 'function' ? node.getAttribute('class') : node.className) ?? '';
  const match = String(attr).match(/\btone-[a-z0-9-]+\b/);
  return match ? match[0] : '';
}

/**
 * @param {MinimalDomNode} node
 * @param {string} attr
 * @param {number} [fallback]
 */
function numAttr(node, attr, fallback = 0) {
  const raw = node.getAttribute(attr);
  if (raw === null || raw === '') return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * @param {MinimalDomNode} el
 * @returns {{ x: number, y: number, width: number, height: number }}
 */
function rectBounds(el) {
  return {
    x: numAttr(el, 'x'),
    y: numAttr(el, 'y'),
    width: numAttr(el, 'width'),
    height: numAttr(el, 'height'),
  };
}

/**
 * @param {{ x: number, y: number, width: number, height: number }} box
 * @param {number} px
 * @param {number} py
 */
function containsPoint(box, px, py) {
  return px >= box.x && px <= box.x + box.width && py >= box.y && py <= box.y + box.height;
}

/**
 * Minimum Euclidean distance from a point to an axis-aligned rectangle boundary.
 * @param {{ x: number, y: number, width: number, height: number }} box
 * @param {number} px
 * @param {number} py
 */
function distToRect(box, px, py) {
  const dx = px < box.x ? box.x - px : px > box.x + box.width ? px - (box.x + box.width) : 0;
  const dy = py < box.y ? box.y - py : py > box.y + box.height ? py - (box.y + box.height) : 0;
  return Math.hypot(dx, dy);
}

/**
 * Parses orthogonal SVG path `M x y L x y ...` into numeric `[x, y]` waypoints.
 * @param {string} d
 * @returns {number[][]}
 */
function parsePathPoints(d) {
  const tokens = String(d ?? '').match(/[MLHVZmlhvz]|-?\d+(?:\.\d+)?/g) ?? [];
  /** @type {number[][]} */
  const pts = [];
  let i = 0;
  let cmd = 'M';
  let cx = 0;
  let cy = 0;
  while (i < tokens.length) {
    const tok = tokens[i] ?? '';
    if (/^[MLHVZmlhvz]$/.test(tok)) {
      cmd = tok;
      i += 1;
      continue;
    }
    if (cmd === 'M' || cmd === 'L') {
      const x = Number(tokens[i]);
      const y = Number(tokens[i + 1]);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        cx = x;
        cy = y;
        pts.push([x, y]);
      }
      i += 2;
    } else if (cmd === 'H') {
      const x = Number(tokens[i]);
      if (Number.isFinite(x)) {
        cx = x;
        pts.push([cx, cy]);
      }
      i += 1;
    } else if (cmd === 'V') {
      const y = Number(tokens[i]);
      if (Number.isFinite(y)) {
        cy = y;
        pts.push([cx, cy]);
      }
      i += 1;
    } else {
      i += 1;
    }
  }
  return pts;
}

/**
 * Extracts text from an SVG/DOM node, joining wrapped `<tspan>` lines with spaces.
 * @param {MinimalDomNode | null | undefined} el
 */
function elementText(el) {
  if (!el) return '';
  const tspans = queryAll(el, 'tspan');
  if (tspans.length > 0) {
    return tspans
      .map((t) => String(t.textContent ?? '').trim())
      .filter(Boolean)
      .join(' ');
  }
  return String(el.textContent ?? '').trim();
}

/**
 * Joins text elements by class inside a DOM subtree (works in both browser DOM and FakeNode).
 * @param {MinimalDomNode} root
 * @param {string} cls
 * @param {string} [sep]
 */
function collectClassText(root, cls, sep = ' ') {
  return queryAll(root, `.${cls}`)
    .map((el) => elementText(el))
    .filter(Boolean)
    .join(sep);
}

/**
 * Normalizes a `DiagramGraph`, `StageView`, or rendered desktop `<svg>` into a `DiagramGraph`.
 * @param {DiagramGraph | { exportGraph?: () => DiagramGraph, getDiagramGraph?: () => DiagramGraph, svgEl?: () => SVGSVGElement } | SVGSVGElement | MinimalDomNode} source
 * @returns {DiagramGraph}
 */
export function extractDiagramGraph(source) {
  if (!source || typeof source !== 'object') {
    throw new Error('extractDiagramGraph requires a DiagramGraph, StageView, or SVGSVGElement');
  }
  if ('containers' in source && 'nodes' in source && 'edges' in source) {
    return /** @type {DiagramGraph} */ (source);
  }
  if ('exportGraph' in source && typeof source.exportGraph === 'function') {
    return source.exportGraph();
  }
  if ('getDiagramGraph' in source && typeof source.getDiagramGraph === 'function') {
    return source.getDiagramGraph();
  }
  const svg =
    'svgEl' in source && typeof source.svgEl === 'function'
      ? /** @type {MinimalDomNode} */ (/** @type {unknown} */ (source.svgEl()))
      : /** @type {MinimalDomNode} */ (source);

  if (typeof svg.querySelectorAll !== 'function') {
    throw new Error('Invalid diagram source passed to extractDiagramGraph');
  }

  const viewBox = String(svg.getAttribute('viewBox') ?? '0 0 1600 860')
    .trim()
    .split(/\s+/)
    .map(Number);
  const vbW = viewBox[2] ?? 0;
  const vbH = viewBox[3] ?? 0;
  const width = Number.isFinite(vbW) && vbW > 0 ? vbW : 1600;
  const height = Number.isFinite(vbH) && vbH > 0 ? vbH : 860;

  const gcpHeaderText = collectClassText(svg, 'svg-gcp-header-text');
  const gcpHeaderMeta = collectClassText(svg, 'svg-gcp-header-meta');
  const title = svg.getAttribute('data-export-title') || gcpHeaderText || 'Google Cloud Agent Blueprint';
  const subtitle = svg.getAttribute('data-export-subtitle') || gcpHeaderMeta || '';

  const zoneTitles = queryAll(svg, '.svg-zone-title');
  const scopeTags = queryAll(svg, '.svg-scope-tag');
  const allTitles = queryAll(svg, '.svg-title');
  const allSubs = queryAll(svg, '.svg-sub');
  const allMicro = queryAll(svg, '.svg-micro-muted');

  /** @param {{ x: number, y: number, width: number, height: number }} b @param {number} maxDy */
  const findScopeTag = (b, maxDy) =>
    scopeTags
      .filter((t) => containsPoint(b, numAttr(t, 'x'), numAttr(t, 'y')) && numAttr(t, 'y') <= b.y + maxDy)
      .map((t) => elementText(t))
      .filter(Boolean)
      .join(' · ');

  /** @type {Set<string>} */
  const usedIds = new Set();
  /** @param {string} base */
  const uniqueId = (base) => {
    let candidate = base || 'item';
    if (!usedIds.has(candidate)) {
      usedIds.add(candidate);
      return candidate;
    }
    let idx = 2;
    while (usedIds.has(`${candidate}-${idx}`)) idx += 1;
    const out = `${candidate}-${idx}`;
    usedIds.add(out);
    return out;
  };

  /** @type {DiagramContainer[]} */
  const containers = [];

  // 1. Google Cloud root boundary
  let gcpBoundaryId = '';
  for (const rect of queryAll(svg, '.svg-gcp-zone')) {
    const b = rectBounds(rect);
    const id = uniqueId('zone-google-cloud');
    gcpBoundaryId = id;
    containers.push({
      id,
      kind: 'gcp-boundary',
      title: gcpHeaderText || 'Google Cloud',
      subtitle: gcpHeaderMeta || undefined,
      tone: 'gcp',
      ...b,
    });
  }

  // 2. External zones (CLIENT, EXTERNAL HOST, DESTINATIONS & EXTERNAL)
  let inGcp = true;
  for (const rect of queryAll(svg, '.svg-ext-zone')) {
    const b = rectBounds(rect);
    const labelEl = zoneTitles.find((t) => containsPoint(b, numAttr(t, 'x'), numAttr(t, 'y')) && numAttr(t, 'y') <= b.y + 34);
    const label = labelEl ? elementText(labelEl) : 'ZONE';
    let idSlug = slugify(label);
    if (label === 'CLIENT') idSlug = 'zone-client';
    else if (label === 'EXTERNAL HOST') {
      idSlug = 'zone-external-host';
      inGcp = false;
    } else if (label.startsWith('DESTINATIONS')) idSlug = 'zone-destinations';
    else idSlug = `zone-${idSlug || 'ext'}`;
    const subEl =
      label === 'EXTERNAL HOST'
        ? allMicro.find((t) => containsPoint(b, numAttr(t, 'x'), numAttr(t, 'y')) && numAttr(t, 'y') <= b.y + 42)
        : undefined;
    const scopeSub = findScopeTag(b, 42);
    containers.push({
      id: uniqueId(idSlug),
      kind: 'zone',
      title: label,
      subtitle: (subEl ? elementText(subEl) : '') || scopeSub || undefined,
      tone: 'ext',
      ...b,
    });
  }

  // 3. Spanning planes inside Google Cloud
  const planeKickers = queryAll(svg, '.svg-plane-kicker');
  const allGroups = queryAll(svg, 'g');
  for (const rect of queryAll(svg, '.svg-plane-zone')) {
    const b = rectBounds(rect);
    const kickerEl = planeKickers.find((t) => containsPoint(b, numAttr(t, 'x'), numAttr(t, 'y')) && numAttr(t, 'y') <= b.y + 30);
    const kicker = kickerEl ? elementText(kickerEl) : 'PLANE';
    const scopeSub = findScopeTag(b, 30);
    // Resolve wrapping <g class="tone-..."> tone if present
    let tone = toneOf(rect);
    if (!tone) {
      for (const g of allGroups) {
        if (queryAll(g, '.svg-plane-zone').includes(rect)) {
          tone = toneOf(g);
          break;
        }
      }
    }
    const parentId =
      gcpBoundaryId && containers.some((c) => c.id === gcpBoundaryId && containsPoint(c, b.x + b.width / 2, b.y + b.height / 2))
        ? gcpBoundaryId
        : undefined;
    containers.push({
      id: uniqueId(`plane-${slugify(kicker)}`),
      kind: 'plane',
      title: kicker,
      subtitle: scopeSub || undefined,
      parentId,
      tone: tone || 'tone-gateway',
      ...b,
    });
  }

  // 4. Primary / Single Region frames
  for (const rect of queryAll(svg, '.svg-project-zone')) {
    const b = rectBounds(rect);
    const titleEl = zoneTitles.find((t) => containsPoint(b, numAttr(t, 'x'), numAttr(t, 'y')) && numAttr(t, 'y') <= b.y + 30);
    const label = titleEl ? elementText(titleEl) : 'REGION';
    const scopeSub = findScopeTag(b, 30);
    const parentId =
      gcpBoundaryId && containers.some((c) => c.id === gcpBoundaryId && containsPoint(c, b.x + b.width / 2, b.y + b.height / 2))
        ? gcpBoundaryId
        : undefined;
    containers.push({
      id: uniqueId('region-primary'),
      kind: 'region',
      title: label,
      subtitle: scopeSub || undefined,
      parentId,
      tone: 'region',
      ...b,
    });
  }

  // 5. Standby Region frames or multi-region Edge Banner frames
  let multiRegion = false;
  for (const rect of queryAll(svg, '.svg-standby-zone')) {
    const b = rectBounds(rect);
    const standbyTitle = zoneTitles.find((t) => containsPoint(b, numAttr(t, 'x'), numAttr(t, 'y')) && numAttr(t, 'y') <= b.y + 30);
    const parentId =
      gcpBoundaryId && containers.some((c) => c.id === gcpBoundaryId && containsPoint(c, b.x + b.width / 2, b.y + b.height / 2))
        ? gcpBoundaryId
        : undefined;
    if (standbyTitle) {
      multiRegion = true;
      const scopeSub = findScopeTag(b, 42);
      containers.push({
        id: uniqueId('region-standby'),
        kind: 'standby-region',
        title: elementText(standbyTitle),
        subtitle: scopeSub || undefined,
        parentId,
        tone: 'standby',
        ...b,
      });
    } else {
      const bannerTitle = allTitles.find((t) => containsPoint(b, numAttr(t, 'x'), numAttr(t, 'y')));
      const bannerSub = allSubs.find((t) => containsPoint(b, numAttr(t, 'x'), numAttr(t, 'y')));
      containers.push({
        id: uniqueId('plane-edge-banner'),
        kind: 'banner',
        title: bannerTitle ? elementText(bannerTitle) : 'Routing Mode',
        subtitle: bannerSub ? elementText(bannerSub) : undefined,
        parentId,
        tone: 'banner',
        ...b,
      });
    }
  }

  /**
   * Finds the deepest enclosing container (excluding banners) for a point `(cx, cy)`.
   * @param {number} cx
   * @param {number} cy
   */
  const findParentContainer = (cx, cy) => {
    /** @type {DiagramContainer | null} */
    let best = null;
    let bestArea = Infinity;
    for (const c of containers) {
      if (c.kind === 'banner') continue;
      if (!containsPoint(c, cx, cy)) continue;
      const area = c.width * c.height;
      if (area < bestArea) {
        bestArea = area;
        best = c;
      }
    }
    return best?.id;
  };

  // 6. Leaf Cards (`g.svg-node`)
  /** @type {DiagramNode[]} */
  const nodes = [];
  for (const g of queryAll(svg, '.svg-node')) {
    const rects = queryAll(g, 'rect');
    const boxRect = rects.find((r) => hasClass(r, 'svg-box') || hasClass(r, 'svg-mirror-box'));
    if (!boxRect) continue;
    const b = rectBounds(boxRect);
    const isMirror = hasClass(boxRect, 'svg-mirror-box');
    const componentId = g.getAttribute('data-component') || undefined;
    const pillarId = g.getAttribute('data-pillar') || undefined;
    const explicitStandby = g.getAttribute('data-standby-id') || undefined;

    const cardTitle = collectClassText(g, 'svg-title');
    const product = collectClassText(g, 'svg-label') || collectClassText(g, 'svg-dest-label');
    const subMain = collectClassText(g, 'svg-sub', ' · ');
    const subMicro = collectClassText(g, 'svg-micro-muted', ' ');
    const subtitleParts = [subMain, subMicro].filter(Boolean);
    const cardSub = subtitleParts.join(' · ');

    const errBadge = collectClassText(g, 'svg-badge-err-text');
    const warnBadge = collectClassText(g, 'svg-badge-warn-text');
    const infoBadge = collectClassText(g, 'svg-badge-info-text');
    const defBadge = collectClassText(g, 'svg-badge-def-text');
    const badge = errBadge || warnBadge || infoBadge || defBadge || '';
    const badgeTone = errBadge ? 'err' : warnBadge ? 'warn' : infoBadge ? 'info' : defBadge ? 'def' : undefined;

    /** @type {NodeVisualState} */
    let state = 'recommended';
    if (hasClass(g, 'is-unavailable')) state = 'unavailable';
    else if (hasClass(g, 'is-defer')) state = 'defer';
    else if (hasClass(g, 'is-byo')) state = 'byo';
    else if (isMirror) state = 'standby';
    else if (hasClass(g, 'is-plain')) state = 'plain';

    let baseId = componentId ?? '';
    if (!baseId) {
      if (explicitStandby) baseId = explicitStandby;
      else if (pillarId === 'secrets') baseId = 'ekm-custody';
      else if (pillarId === 'resilience') baseId = 'resilience';
      else if (isMirror) baseId = `standby-${slugify(cardTitle || product || 'node')}`;
      else baseId = pillarId || slugify(cardTitle || product || 'node');
    }

    const id = uniqueId(baseId);
    const parentId = findParentContainer(b.x + b.width / 2, b.y + b.height / 2);
    nodes.push({
      id,
      componentId,
      pillarId,
      title: cardTitle || product || id,
      product: cardTitle && product ? product : '',
      subtitle: cardSub,
      badge,
      badgeTone,
      state,
      sandbox: Boolean(boxRect.getAttribute('stroke-dasharray')),
      tone: toneOf(g) || undefined,
      parentId,
      ...b,
    });
  }

  /** @type {Map<string, DiagramNode>} */
  const nodeById = new Map(nodes.map((n) => [n.id, n]));

  /**
   * Picks the node closest to `(px, py)` among candidates (with optional tie-breaker).
   * @param {DiagramNode[]} candidates
   * @param {number} px
   * @param {number} py
   * @param {string[]} [orderHint]
   */
  const nearestNode = (candidates, px, py, orderHint = []) => {
    let best = candidates[0];
    let bestScore = Infinity;
    for (const c of candidates) {
      const d = distToRect(c, px, py);
      const hintIdx = orderHint.indexOf(c.componentId ?? c.id);
      const tie = hintIdx >= 0 ? hintIdx * 0.001 : 0.1;
      const score = d + tie;
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return best;
  };

  /**
   * Resolves all nodes matching a wire-node key (non-standby preferred unless standby requested).
   * @param {string} key
   * @param {boolean} allowStandby
   */
  const matchNodesByKey = (key, allowStandby) => {
    const exact = nodeById.get(key);
    const byComp = nodes.filter((n) => {
      const idMatch =
        n.componentId === key ||
        n.id === key ||
        n.pillarId === key ||
        (n.id.startsWith(`${key}-`) && /^\d+$/.test(n.id.slice(key.length + 1)));
      return idMatch && (allowStandby || n.state !== 'standby');
    });
    if (byComp.length > 0) return byComp;
    return exact ? [exact] : [];
  };

  // 7. Edges (`g.svg-wire-group`)
  /** @type {DiagramEdge[]} */
  const edges = [];
  let wireIdx = 0;
  for (const wg of queryAll(svg, '.svg-wire-group')) {
    wireIdx += 1;
    const pathEl = queryAll(wg, 'path')[0];
    if (!pathEl) continue;
    const d = pathEl.getAttribute('d') ?? '';
    const points = parsePathPoints(d);
    const startPt = points[0] ?? [0, 0];
    const endPt = points[points.length - 1] ?? startPt;
    const sx = startPt[0] ?? 0;
    const sy = startPt[1] ?? 0;
    const tx = endPt[0] ?? sx;
    const ty = endPt[1] ?? sy;

    const rawKind = wg.getAttribute('data-wire-kind') ?? 'control';
    /** @type {WireKind} */
    const kind = rawKind === 'flow' || rawKind === 'gap' ? rawKind : 'control';
    const bidirectional = Boolean(pathEl.getAttribute('marker-start'));
    const pill = collectClassText(wg, 'svg-wire-pill-text');
    const step = collectClassText(wg, 'svg-step-badge-text');
    const pillBg = queryAll(wg, '.svg-wire-pill-bg')[0];
    const badgeEl = queryAll(wg, '.svg-step-badge')[0];
    const labelPoint = pillBg
      ? [numAttr(pillBg, 'x') + numAttr(pillBg, 'width') / 2, numAttr(pillBg, 'y') + numAttr(pillBg, 'height') / 2]
      : badgeEl
        ? [numAttr(badgeEl, 'cx'), numAttr(badgeEl, 'cy')]
        : undefined;

    const explicitSrc = wg.getAttribute('data-wire-source') ?? '';
    const explicitDst = wg.getAttribute('data-wire-target') ?? '';
    const wireNodes = String(wg.getAttribute('data-wire-nodes') ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    let sourceId = '';
    let targetId = '';

    if (wireNodes.length === 1 && wireNodes[0] === 'kms-ekm' && nodeById.has('ekm-custody')) {
      sourceId = 'kms-ekm';
      targetId = 'ekm-custody';
    } else if (pill === 'Failover') {
      const srcCands = matchNodesByKey(wireNodes[0] ?? '', false);
      const srcNode = srcCands.length ? nearestNode(srcCands, sx, sy, wireNodes) : nearestNode(nodes, sx, sy);
      const standbyCands = nodes.filter((n) => n.state === 'standby');
      const dstNode = standbyCands.length ? nearestNode(standbyCands, tx, ty) : nearestNode(nodes.filter((n) => n.id !== srcNode?.id), tx, ty);
      sourceId = srcNode?.id ?? '';
      targetId = dstNode?.id ?? '';
    } else if (pill === 'IaC Sync') {
      const wireMatchPrimary = nodes.filter(
        (n) => n.state !== 'standby' && n.parentId === 'region-primary' && wireNodes.some((k) => n.componentId === k || n.id === k),
      );
      const primaryRegionCands = nodes.filter((n) => n.parentId === 'region-primary' && n.state !== 'standby');
      const nonStandby = nodes.filter((n) => n.state !== 'standby');
      const primaryPool = wireMatchPrimary.length ? wireMatchPrimary : primaryRegionCands.length ? primaryRegionCands : nonStandby;
      const primaryCand = primaryPool.length ? nearestNode(primaryPool, sx, sy) : nearestNode(nodes, sx, sy);
      const standbyCands = nodes.filter((n) => n.state === 'standby');
      const dstNode = standbyCands.length
        ? nearestNode(standbyCands, tx, ty)
        : nearestNode(nodes.filter((n) => n.id !== primaryCand?.id), tx, ty);
      sourceId = primaryCand?.id ?? '';
      targetId = dstNode?.id ?? '';
    } else {
      if (explicitSrc) {
        const srcMatches = matchNodesByKey(explicitSrc, true);
        sourceId = srcMatches.length ? (nearestNode(srcMatches, sx, sy, wireNodes)?.id ?? '') : '';
      }
      if (explicitDst) {
        const dstMatches = matchNodesByKey(explicitDst, true).filter((n) => n.id !== sourceId);
        targetId = dstMatches.length ? (nearestNode(dstMatches, tx, ty, wireNodes.slice().reverse())?.id ?? '') : '';
      }
      if (!sourceId || !targetId) {
        /** @type {DiagramNode[]} */
        const candidatePool = [];
        for (const key of wireNodes) {
          for (const m of matchNodesByKey(key, false)) {
            if (!candidatePool.includes(m)) candidatePool.push(m);
          }
        }
        const pool = candidatePool.length >= 2 ? candidatePool : nodes;
        if (!sourceId) {
          sourceId = nearestNode(pool, sx, sy, wireNodes)?.id ?? '';
        }
        if (!targetId) {
          const remaining = pool.filter((n) => n.id !== sourceId);
          const endPool = remaining.length > 0 ? remaining : nodes.filter((n) => n.id !== sourceId);
          targetId = nearestNode(endPool, tx, ty, wireNodes.slice().reverse())?.id ?? '';
        }
      }
    }

    if (!sourceId || !targetId || sourceId === targetId) continue;
    edges.push({
      id: `edge-${wireIdx}`,
      source: sourceId,
      target: targetId,
      kind,
      label: pill || undefined,
      step: step || undefined,
      bidirectional: bidirectional || undefined,
      points,
      ...(labelPoint ? { labelPoint } : {}),
    });
  }

  return {
    title,
    subtitle,
    width,
    height,
    multiRegion,
    inGcp,
    containers,
    nodes,
    edges,
  };
}

/**
 * Draw.io style string for container vertices.
 * @param {DiagramContainer} c
 */
function drawioContainerStyle(c) {
  const base = 'rounded=1;whiteSpace=wrap;html=1;container=1;collapsible=0;recursiveResize=0;verticalAlign=top;align=left;spacingLeft=10;spacingTop=6;fontStyle=1;';
  if (c.kind === 'gcp-boundary') {
    return `${base}fillColor=#f8fafd;strokeColor=#4285f4;strokeWidth=1.5;fontColor=#1a73e8;fontSize=12;`;
  }
  if (c.kind === 'region') {
    return `${base}fillColor=#ffffff;strokeColor=#dadce0;strokeWidth=1;fontColor=#5f6368;fontSize=10;`;
  }
  if (c.kind === 'standby-region') {
    return `${base}fillColor=#f1f3f4;strokeColor=#9aa0a6;strokeWidth=1;dashed=1;dashPattern=6 4;fontColor=#5f6368;fontSize=10;`;
  }
  if (c.kind === 'banner') {
    return 'rounded=1;whiteSpace=wrap;html=1;verticalAlign=middle;align=center;fillColor=#f8f9fa;strokeColor=#dadce0;dashed=1;dashPattern=5 3;fontColor=#3c4043;fontSize=11;';
  }
  if (c.kind === 'plane') {
    const toneMap = /** @type {Record<string, [string, string, string]>} */ ({
      'tone-gateway': ['#e8f0fe', '#8ab4f8', '#174ea6'],
      'tone-identity': ['#e6f4ea', '#81c995', '#137333'],
      'tone-memory': ['#f3e8fd', '#c084fc', '#681da8'],
      'tone-eval': ['#e0f2f1', '#80cbc4', '#00695c'],
    });
    const [fill, stroke, font] = toneMap[c.tone ?? 'tone-gateway'] ?? ['#f1f3f4', '#bdc1c6', '#3c4043'];
    return `${base}fillColor=${fill};strokeColor=${stroke};strokeWidth=1;fontColor=${font};fontSize=10;`;
  }
  return `${base}fillColor=#f8f9fa;strokeColor=#bdc1c6;strokeWidth=1;dashed=1;dashPattern=5 3;fontColor=#5f6368;fontSize=10;`;
}

/**
 * Encodes UTF-8 text to Base64 without relying on Node `Buffer` (works in browser and Node).
 * @param {string} text
 * @returns {string}
 */
function utf8ToBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

/**
 * Draw.io style string for component card vertices (embeds active card icon as an inline SVG data URI).
 * Uses `data:image/svg+xml,<base64>` without `;base64` because `mxGraph` splits style attributes on `;`.
 * @param {DiagramNode} n
 * @param {IconPack | null | undefined} [iconPack]
 */
function drawioNodeStyle(n, iconPack = ICON_PACK) {
  let fill = '#ffffff';
  let stroke = '#1a73e8';
  let strokeW = '1.5';
  let dashed = n.sandbox ? 'dashed=1;dashPattern=5 3;' : '';
  if (n.tone === 'tone-identity' || n.tone === 'tone-auth' || n.tone === 'tone-secrets') stroke = '#1e8e3e';
  else if (n.tone === 'tone-armor' || n.tone === 'tone-guardrails' || n.tone === 'tone-governance') stroke = '#e37400';
  else if (n.tone === 'tone-memory' || n.tone === 'tone-model') stroke = '#9334e6';
  else if (n.tone === 'tone-eval' || n.tone === 'tone-telemetry' || n.tone === 'tone-tools') stroke = '#00897b';

  if (n.state === 'unavailable') {
    fill = '#fce8e6';
    stroke = '#d93025';
    strokeW = '2';
  } else if (n.state === 'defer') {
    fill = '#f1f3f4';
    stroke = '#80868b';
    dashed = 'dashed=1;dashPattern=4 3;';
  } else if (n.state === 'byo') {
    fill = '#fef7e0';
    stroke = '#f29900';
  } else if (n.state === 'standby') {
    fill = '#f8f9fa';
    stroke = '#9aa0a6';
    dashed = 'dashed=1;dashPattern=5 3;';
  }
  const iconKey = n.componentId || n.id.replace(/^standby-/, '').replace(/-\d+$/, '');
  const productHint = [n.title, n.product].filter(Boolean).join(' ');
  const resolved = resolveIcon(iconKey, productHint, iconPack);
  const isCompact = n.state === 'standby' || n.height < 56;
  const imgSize = isCompact ? 20 : 30;
  const spacingLeft = isCompact ? 28 : 44;
  const spacing = isCompact ? 4 : 8;
  const vAlign = isCompact ? 'middle' : 'top';
  const fontSize = isCompact ? 10 : 11;
  const svgStr = iconSvgString(resolved, { size: imgSize, color: stroke });
  const imageUri = typeof btoa === 'function' ? `image=data:image/svg+xml,${utf8ToBase64(svgStr)};imageWidth=${imgSize};imageHeight=${imgSize};imageAlign=left;imageVerticalAlign=middle;` : '';
  return `shape=label;${imageUri}rounded=1;whiteSpace=wrap;html=1;arcSize=8;align=left;verticalAlign=${vAlign};spacing=${spacing};spacingLeft=${spacingLeft};fillColor=${fill};strokeColor=${stroke};strokeWidth=${strokeW};${dashed}fontColor=#202124;fontSize=${fontSize};`;
}

/**
 * Draw.io style string for connector edges.
 * @param {DiagramEdge} e
 */
function drawioEdgeStyle(e) {
  const base = 'edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;labelBackgroundColor=#ffffff;labelBorderColor=none;spacing=2;fontSize=10;fontStyle=1;';
  const bi = e.bidirectional ? 'startArrow=classic;startFill=1;' : '';
  if (e.kind === 'flow') {
    return `${base}strokeColor=#1a73e8;strokeWidth=2;dashed=0;endArrow=classic;endFill=1;${bi}fontColor=#174ea6;`;
  }
  if (e.kind === 'gap') {
    return `${base}strokeColor=#d93025;strokeWidth=1.75;dashed=1;dashPattern=5 3;endArrow=classic;endFill=1;${bi}fontColor=#c5221f;`;
  }
  return `${base}strokeColor=#5f6368;strokeWidth=1.2;strokeOpacity=75;dashed=1;dashPattern=4 3;endArrow=classic;endFill=1;${bi}fontColor=#3c4043;`;
}

/**
 * Axis-aligned rectangle overlap check (with optional padding around `a`).
 * @param {{ x: number, y: number, width: number, height: number }} a
 * @param {{ x: number, y: number, width: number, height: number }} b
 * @param {number} [pad]
 */
function rectsOverlap(a, b, pad = 0) {
  return (
    a.x - pad < b.x + b.width &&
    a.x + a.width + pad > b.x &&
    a.y - pad < b.y + b.height &&
    a.y + a.height + pad > b.y
  );
}

/**
 * Checks whether an axis-aligned (or general) segment `[ax,ay]->[bx,by]` intersects `box` (padded by `pad`).
 * @param {number} ax
 * @param {number} ay
 * @param {number} bx
 * @param {number} by
 * @param {{ x: number, y: number, width: number, height: number }} box
 * @param {number} [pad]
 */
function segmentIntersectsBox(ax, ay, bx, by, box, pad = 0) {
  const left = box.x - pad;
  const right = box.x + box.width + pad;
  const top = box.y - pad;
  const bottom = box.y + box.height + pad;
  if (Math.max(ax, bx) < left || Math.min(ax, bx) > right || Math.max(ay, by) < top || Math.min(ay, by) > bottom) {
    return false;
  }
  if (Math.abs(ax - bx) < 0.5 || Math.abs(ay - by) < 0.5) return true;
  // General Liang-Barsky clip for rare non-orthogonal segments
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dy = by - ay;
  /** @type {readonly [number, number][]} */
  const checks = [
    [-dx, ax - left],
    [dx, right - ax],
    [-dy, ay - top],
    [dy, bottom - ay],
  ];
  for (const [p, q] of checks) {
    if (p === 0) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

/**
 * Approximates mxGraph's orthogonal perimeter exit point from `node` toward `toward`.
 * @param {{ x: number, y: number, width: number, height: number }} node
 * @param {number[]} toward
 * @returns {number[]}
 */
function orthogonalPerimeterPoint(node, toward) {
  const cx = node.x + node.width / 2;
  const cy = node.y + node.height / 2;
  const tx = toward[0] ?? cx;
  const ty = toward[1] ?? cy;
  const inX = tx >= node.x && tx <= node.x + node.width;
  const inY = ty >= node.y && ty <= node.y + node.height;
  if (inX) return [tx, ty < cy ? node.y : node.y + node.height];
  if (inY) return [tx < cx ? node.x : node.x + node.width, ty];
  const dx = tx - cx;
  const dy = ty - cy;
  if (Math.abs(dx) * node.height >= Math.abs(dy) * node.width) {
    return [dx >= 0 ? node.x + node.width : node.x, cy];
  }
  return [cx, dy >= 0 ? node.y + node.height : node.y];
}

/**
 * Reconstructs the polyline mxGraph will render for an edge between `src` and `dst`.
 * @param {DiagramEdge} edge
 * @param {DiagramNode | undefined} src
 * @param {DiagramNode | undefined} dst
 * @returns {number[][]}
 */
function buildEffectiveEdgePoints(edge, src, dst) {
  const interior = edge.points && edge.points.length > 2 ? edge.points.slice(1, -1) : [];
  if (edge.points && edge.points.length >= 2 && src && dst) {
    const p0 = edge.points[0] ?? [0, 0];
    const pn = edge.points[edge.points.length - 1] ?? p0;
    if (distToRect(src, p0[0] ?? 0, p0[1] ?? 0) <= 12 && distToRect(dst, pn[0] ?? 0, pn[1] ?? 0) <= 12) {
      return edge.points;
    }
  }
  if (!src || !dst) return edge.points ?? [];
  if (interior.length > 0) {
    const startPt = orthogonalPerimeterPoint(src, interior[0] ?? [dst.x + dst.width / 2, dst.y + dst.height / 2]);
    const endPt = orthogonalPerimeterPoint(dst, interior[interior.length - 1] ?? [src.x + src.width / 2, src.y + src.height / 2]);
    return [startPt, ...interior, endPt];
  }
  const scx = src.x + src.width / 2;
  const scy = src.y + src.height / 2;
  const dcx = dst.x + dst.width / 2;
  const dcy = dst.y + dst.height / 2;
  const overlapY0 = Math.max(src.y, dst.y);
  const overlapY1 = Math.min(src.y + src.height, dst.y + dst.height);
  if (overlapY1 > overlapY0 + 4) {
    const y = (overlapY0 + overlapY1) / 2;
    const x0 = scx <= dcx ? src.x + src.width : src.x;
    const x1 = scx <= dcx ? dst.x : dst.x + dst.width;
    return [[x0, y], [x1, y]];
  }
  const overlapX0 = Math.max(src.x, dst.x);
  const overlapX1 = Math.min(src.x + src.width, dst.x + dst.width);
  if (overlapX1 > overlapX0 + 4) {
    const x = (overlapX0 + overlapX1) / 2;
    const y0 = scy <= dcy ? src.y + src.height : src.y;
    const y1 = scy <= dcy ? dst.y : dst.y + dst.height;
    return [[x, y0], [x, y1]];
  }
  const mx = (scx + dcx) / 2;
  return [
    [scx <= dcx ? src.x + src.width : src.x, scy],
    [mx, scy],
    [mx, dcy],
    [scx <= dcx ? dst.x : dst.x + dst.width, dcy],
  ];
}

/**
 * Chooses draw.io relative position (`x` in `[-1, 1]`) and pixel offset (`ox, oy`) so an
 * edge label avoids container borders, card boxes, crossing/own wires, and sibling labels.
 *
 * @param {DiagramEdge} edge
 * @param {string} labelText
 * @param {number[][]} routePts
 * @param {{ edgeId: string, pts: number[][] }[]} allRoutes
 * @param {DiagramContainer[]} containers
 * @param {DiagramNode[]} nodes
 * @param {{ x: number, y: number, width: number, height: number }[]} placedLabels
 * @param {{ width: number, height: number }} bounds
 * @returns {{ relX: number, ox: number, oy: number }}
 */
function placeDrawioEdgeLabel(edge, labelText, routePts, allRoutes, containers, nodes, placedLabels, bounds) {
  if (routePts.length < 2) return { relX: 0, ox: 0, oy: 0 };

  /** @type {{ i: number, ax: number, ay: number, bx: number, by: number, len: number, startDist: number }[]} */
  const segs = [];
  let totalLen = 0;
  for (let i = 0; i < routePts.length - 1; i++) {
    const a = routePts[i] ?? [0, 0];
    const b = routePts[i + 1] ?? a;
    const ax = a[0] ?? 0;
    const ay = a[1] ?? 0;
    const bx = b[0] ?? ax;
    const by = b[1] ?? ay;
    const len = Math.hypot(bx - ax, by - ay);
    if (len >= 1) {
      segs.push({ i, ax, ay, bx, by, len, startDist: totalLen });
      totalLen += len;
    }
  }
  if (totalLen < 1 || segs.length === 0) return { relX: 0, ox: 0, oy: 0 };

  const lw = Math.max(22, Math.round(labelText.length * 4.8 + 4));
  const lh = 14;

  // Build container border strips & header zones once per edge check
  /** @type {{ x: number, y: number, width: number, height: number }[]} */
  const borderBoxes = [];
  for (const c of containers) {
    borderBoxes.push(
      { x: c.x - 1, y: c.y, width: 2, height: c.height },
      { x: c.x + c.width - 1, y: c.y, width: 2, height: c.height },
      { x: c.x, y: c.y - 1, width: c.width, height: 2 },
      { x: c.x, y: c.y + c.height - 1, width: c.width, height: 2 },
      { x: c.x, y: c.y, width: Math.min(c.width, Math.max(120, (c.title?.length ?? 8) * 7.5 + 24)), height: 22 },
    );
  }

  /** @type {{ segIdx: number, relX: number, ax: number, ay: number, ox: number, oy: number, isOffWire: boolean }[]} */
  const candidates = [];
  const lp = edge.labelPoint && edge.labelPoint.length >= 2 ? [edge.labelPoint[0] ?? 0, edge.labelPoint[1] ?? 0] : null;

  for (const seg of segs) {
    if (seg.len < 12 && segs.length > 1) continue;
    const isHoriz = Math.abs(seg.bx - seg.ax) >= Math.abs(seg.by - seg.ay);
    const ts = [0.5, 0.35, 0.65, 0.2, 0.8, 0.05, 0.95];
    if (lp) {
      const dx = seg.bx - seg.ax;
      const dy = seg.by - seg.ay;
      const projT = (((lp[0] ?? 0) - seg.ax) * dx + ((lp[1] ?? 0) - seg.ay) * dy) / (seg.len * seg.len);
      if (projT >= 0.08 && projT <= 0.92) ts.unshift(projT);
    }
    const vertShiftX = Math.round(lw / 2 + 8);
    const offsets = isHoriz
      ? [
          [0, -12],
          [0, 12],
          [-18, -12],
          [18, -12],
          [-18, 12],
          [18, 12],
          [-28, -12],
          [28, -12],
          [0, 0],
        ]
      : [
          [vertShiftX, 0],
          [-vertShiftX, 0],
          [vertShiftX, -14],
          [-vertShiftX, -14],
          [vertShiftX, 14],
          [-vertShiftX, 14],
          [18, -20],
          [-18, -20],
          [18, 20],
          [-18, 20],
          [0, 0],
        ];
    for (const t of ts) {
      const ax = seg.ax + (seg.bx - seg.ax) * t;
      const ay = seg.ay + (seg.by - seg.ay) * t;
      const u = (seg.startDist + seg.len * t) / totalLen;
      const relX = Math.max(-0.92, Math.min(0.92, Number((2 * u - 1).toFixed(3))));
      for (const [ox, oy] of offsets) {
        candidates.push({
          segIdx: seg.i,
          relX,
          ax,
          ay,
          ox: ox ?? 0,
          oy: oy ?? 0,
          isOffWire: (ox ?? 0) !== 0 || (oy ?? 0) !== 0,
        });
      }
    }
  }

  let best = { relX: 0, ox: 0, oy: 0, score: Infinity, box: /** @type {{ x: number, y: number, width: number, height: number } | null} */ (null) };

  for (const cand of candidates) {
    const cx = cand.ax + cand.ox;
    const cy = cand.ay + cand.oy;
    const box = { x: cx - lw / 2, y: cy - lh / 2, width: lw, height: lh };
    let score = 0;

    if (box.x < 4 || box.y < 4 || box.x + box.width > bounds.width - 4 || box.y + box.height > bounds.height - 4) {
      score += 1800;
    }
    for (const n of nodes) {
      if (rectsOverlap(box, n, 3)) score += 2000;
    }
    for (const prev of placedLabels) {
      if (rectsOverlap(box, prev, 4)) score += 1500;
    }
    for (const b of borderBoxes) {
      if (rectsOverlap(box, b, 2)) score += 1000;
      else if (rectsOverlap(box, b, 5)) score += 250;
    }
    for (const route of allRoutes) {
      const rPts = route.pts;
      for (let k = 0; k < rPts.length - 1; k++) {
        const p1 = rPts[k] ?? [0, 0];
        const p2 = rPts[k + 1] ?? p1;
        if (!segmentIntersectsBox(p1[0] ?? 0, p1[1] ?? 0, p2[0] ?? 0, p2[1] ?? 0, box, 2)) continue;
        if (route.edgeId === edge.id && k === cand.segIdx) {
          score += cand.isOffWire ? 350 : 120;
        } else {
          score += 600;
        }
      }
    }
    if (Math.abs(cand.relX) > 0.84) score += 35;
    if (!cand.isOffWire) score += 60;
    if (lp) score += Math.hypot(cx - (lp[0] ?? 0), cy - (lp[1] ?? 0)) * 0.04;

    if (score < best.score) {
      best = { relX: cand.relX, ox: Math.round(cand.ox), oy: Math.round(cand.oy), score, box };
    }
  }

  if (best.box) placedLabels.push(best.box);
  return { relX: best.relX, ox: best.ox, oy: best.oy };
}

/**
 * Exports the current desktop diagram as uncompressed draw.io (`mxfile` / `mxGraphModel`) XML.
 * Containers (zones, spanning planes, region frames) parent their enclosed cards with relative
 * coordinates so every container, card, and wire stays individually movable and editable.
 *
 * @param {DiagramGraph | { exportGraph?: () => DiagramGraph, getDiagramGraph?: () => DiagramGraph, svgEl?: () => SVGSVGElement } | SVGSVGElement | MinimalDomNode} source
 * @param {{ iconPack?: IconPack | null }} [options]
 * @returns {string}
 */
export function toDrawio(source, options = {}) {
  const graph = extractDiagramGraph(source);
  const iconPack = options.iconPack === undefined ? ICON_PACK : options.iconPack;
  /** @type {Map<string, DiagramContainer>} */
  const containerById = new Map(graph.containers.map((c) => [c.id, c]));

  /**
   * Returns absolute `(x, y)` of a container (already absolute in `DiagramGraph`), safely clamped to 0.
   * @param {string | undefined} id
   */
  const containerOrigin = (id) => {
    const c = id ? containerById.get(id) : undefined;
    return c ? { x: c.x, y: c.y } : { x: 0, y: 0 };
  };

  /** @type {string[]} */
  const cells = ['      <mxCell id="0" />', '      <mxCell id="1" parent="0" />'];

  // Sort containers so parents always appear before children
  const orderedContainers = [
    ...graph.containers.filter((c) => !c.parentId),
    ...graph.containers.filter((c) => Boolean(c.parentId)),
  ];

  for (const c of orderedContainers) {
    const parent = c.parentId && containerById.has(c.parentId) ? c.parentId : '1';
    const origin = parent !== '1' ? containerOrigin(parent) : { x: 0, y: 0 };
    const rx = Math.round(c.x - origin.x);
    const ry = Math.round(c.y - origin.y);
    const headerHtml =
      c.kind === 'banner'
        ? `<b>${escapeHtml(c.title)}</b>${c.subtitle ? `<br><span style="font-size:10px;color:#5f6368">${escapeHtml(c.subtitle)}</span>` : ''}`
        : `<b>${escapeHtml(c.title)}</b>${c.subtitle ? ` <span style="font-weight:normal;color:#5f6368">${escapeHtml(c.subtitle)}</span>` : ''}`;
    cells.push(
      `      <mxCell id="${escapeXml(c.id)}" value="${escapeXml(headerHtml)}" style="${escapeXml(drawioContainerStyle(c))}" vertex="1" parent="${escapeXml(parent)}">`,
      `        <mxGeometry x="${rx}" y="${ry}" width="${Math.round(c.width)}" height="${Math.round(c.height)}" as="geometry" />`,
      '      </mxCell>',
    );
  }

  for (const n of graph.nodes) {
    const parent = n.parentId && containerById.has(n.parentId) ? n.parentId : '1';
    const origin = parent !== '1' ? containerOrigin(parent) : { x: 0, y: 0 };
    const rx = Math.round(n.x - origin.x);
    const ry = Math.round(n.y - origin.y);
    const lines = n.product
      ? [`<span style="font-size:10px;color:#5f6368">${escapeHtml(n.title)}</span>`, `<b>${escapeHtml(n.product)}</b>`]
      : [`<b>${escapeHtml(n.title)}</b>`];
    if (n.subtitle && n.state !== 'standby') lines.push(`<span style="font-size:10px;color:#5f6368">${escapeHtml(n.subtitle)}</span>`);
    if (n.badge) lines.push(`<span style="font-size:10px"><b>[${escapeHtml(n.badge)}]</b></span>`);
    const htmlValue = lines.join('<br>');

    cells.push(
      `      <mxCell id="${escapeXml(n.id)}" value="${escapeXml(htmlValue)}" style="${escapeXml(drawioNodeStyle(n, iconPack))}" vertex="1" parent="${escapeXml(parent)}">`,
      `        <mxGeometry x="${rx}" y="${ry}" width="${Math.round(n.width)}" height="${Math.round(n.height)}" as="geometry" />`,
      '      </mxCell>',
    );
  }

  /** @type {Map<string, DiagramNode>} */
  const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));
  const allRoutes = graph.edges.map((e) => ({
    edgeId: e.id,
    pts: buildEffectiveEdgePoints(e, nodeById.get(e.source), nodeById.get(e.target)),
  }));
  const routeById = new Map(allRoutes.map((r) => [r.edgeId, r.pts]));
  /** @type {{ x: number, y: number, width: number, height: number }[]} */
  const placedLabels = [];

  for (const e of graph.edges) {
    const labelText = [e.step ? `[${e.step}]` : '', e.label ?? ''].filter(Boolean).join(' ');
    const interiorPts = e.points && e.points.length > 2 ? e.points.slice(1, -1) : [];
    const routePts = routeById.get(e.id) ?? [];
    const placement = labelText
      ? placeDrawioEdgeLabel(
          e,
          labelText,
          routePts,
          allRoutes,
          graph.containers,
          graph.nodes,
          placedLabels,
          { width: graph.width, height: graph.height },
        )
      : { relX: 0, ox: 0, oy: 0 };
    const hasOffset = placement.ox !== 0 || placement.oy !== 0;
    const xAttr = labelText && placement.relX !== 0 ? ` x="${placement.relX}"` : '';
    const geoChildren = [];
    if (hasOffset) {
      geoChildren.push(`          <mxPoint x="${placement.ox}" y="${placement.oy}" as="offset" />`);
    }
    if (interiorPts.length > 0) {
      geoChildren.push(
        '          <Array as="points">',
        ...interiorPts.map((pt) => `            <mxPoint x="${Math.round(pt[0] ?? 0)}" y="${Math.round(pt[1] ?? 0)}" />`),
        '          </Array>',
      );
    }
    const geoInner =
      geoChildren.length > 0
        ? [
            `        <mxGeometry${xAttr} relative="1" as="geometry">`,
            ...geoChildren,
            '        </mxGeometry>',
          ]
        : [`        <mxGeometry${xAttr} relative="1" as="geometry" />`];

    cells.push(
      `      <mxCell id="${escapeXml(e.id)}" value="${escapeXml(labelText)}" style="${escapeXml(drawioEdgeStyle(e))}" edge="1" parent="1" source="${escapeXml(e.source)}" target="${escapeXml(e.target)}">`,
      ...geoInner,
      '      </mxCell>',
    );
  }

  const pageName = graph.multiRegion ? 'Multi-Region Blueprint' : 'Blueprint Architecture';
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<mxfile host="Gemini Agent Blueprints" modified="2026-12-09T00:00:00.000Z" agent="Gemini Agent Blueprints" version="24.7.17" type="device">`,
    `  <diagram id="gemini-agent-blueprint" name="${escapeXml(pageName)}">`,
    `    <mxGraphModel dx="1422" dy="794" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="${Math.round(graph.width)}" pageHeight="${Math.round(graph.height)}" math="0" shadow="0">`,
    '      <root>',
    ...cells,
    '      </root>',
    '    </mxGraphModel>',
    '  </diagram>',
    '</mxfile>',
    '',
  ].join('\n');
}

/**
 * Maps a component node to an official Dendrite v3.3 icon key (zero deprecated `Gcp*` keys).
 * @param {DiagramNode} n
 * @returns {string}
 */
function dendriteIconFor(n) {
  const key = n.componentId || n.id.replace(/^standby-/, '').replace(/-\d+$/, '');
  const prod = `${n.title} ${n.product}`.toLowerCase();
  if (key === 'caller') return 'User';
  if (key === 'idp-byo') return 'IdentityPlatform';
  if (key === 'cloud-armor') return 'CloudArmor';
  if (key === 'global-alb') return 'CloudLoadBalancing';
  if (key === 'gke-mcg') return 'GKE';
  if (key === 'cloudrun-facade') return 'CloudRun';
  if (key === 'apigee-edge') return 'Apigee';
  if (key === 'gateway-in' || key === 'gateway-out') return prod.includes('apigee') ? 'Apigee' : 'NetworkSecurity';
  if (key === 'model-armor') return 'ModelArmor';
  if (key === 'semantic-gov') return 'SecurityCommandCenter';
  if (key === 'compute') {
    if (prod.includes('cloud run')) return 'CloudRun';
    if (prod.includes('gke')) return 'GKE';
    if (prod.includes('external')) return 'Server';
    return 'AgentEngine';
  }
  if (key === 'identity') return prod.includes('wif') ? 'WorkloadIdentityFederation' : 'IAM';
  if (key === 'auth-manager') return 'Key';
  if (key === 'secret-manager') return 'SecretManager';
  if (key === 'hashicorp-vault') return 'Lock';
  if (key === 'kms-ekm' || key === 'ekm-custody') return prod.includes('ekm') || prod.includes('external key') ? 'CloudEKM' : 'KMS';
  if (key === 'sessions' || key === 'memory-bank') return 'AgentEngine';
  if (key === 'spanner-dr') return 'Spanner';
  if (key === 'sandbox-exec') return 'ComputeEngine';
  if (key === 'rag-grounding') {
    if (prod.includes('google search') || prod.includes('web search')) return 'Search';
    if (prod.includes('alloydb')) return 'AlloyDB';
    if (prod.includes('spanner')) return 'Spanner';
    if (prod.includes('external vector')) return 'Database';
    return 'AgentBuilder';
  }
  if (key === 'access-uap') return 'IAM';
  if (key === 'catalog') return prod.includes('apigee') ? 'Apigee' : 'AgentRegistry';
  if (key === 'cloud-trace-log') return 'CloudTrace';
  if (key === 'eval-engine') return 'VertexAI';
  if (key === 'log-router-pubsub') return 'PubSub';
  if (key === 'external-siem') return 'Eye';
  if (key === 'resilience') return 'ShieldCheck';
  if (key === 'model-endpoint') {
    if (prod.includes('claude')) return 'Claude';
    if (prod.includes('external') || prod.includes('outside')) return 'Sparkles';
    if (prod.includes('model garden') || prod.includes('maas')) return 'VertexAI';
    return 'Gemini';
  }
  if (key === 'tools-mcp') return 'MCPTools';
  if (key === 'dest:a2a') return 'Agents';
  if (key === 'dest:api') return 'Globe';
  if (key === 'dest:data') return 'BigQuery';
  return 'Layers';
}

/**
 * Orders cards inside a primary/standby region zone for clean Bento routing:
 * ingress/guardrails top, compute + identity/state adjacent in the middle, egress/Apigee at the bottom-right exit.
 * @param {DiagramNode[]} nodes
 * @returns {DiagramNode[]}
 */
function orderDendriteRegionNodes(nodes) {
  /** @type {Record<string, number>} */
  const RANK = {
    'gateway-in': 10,
    'model-armor': 15,
    'semantic-gov': 18,
    identity: 30,
    compute: 40,
    sessions: 44,
    'memory-bank': 46,
    'gateway-out': 52,
    'apigee-edge': 54,
    'auth-manager': 58,
    'secret-manager': 62,
    'kms-ekm': 66,
    'rag-grounding': 72,
    'sandbox-exec': 76,
    'cloud-trace-log': 82,
    'eval-engine': 86,
  };
  return nodes.slice().sort((a, b) => {
    const ka = (a.componentId || a.id).replace(/-2$/, '');
    const kb = (b.componentId || b.id).replace(/-2$/, '');
    return (RANK[ka] ?? 70) - (RANK[kb] ?? 70);
  });
}

/**
 * Estimates Dendrite Bento node bounding boxes and selects orthogonal `sourceAnchor`/`targetAnchor`
 * pairs that avoid crossing intermediate card boxes in the rendered Bento grid.
 * @param {{
 *   edgePlane: DiagramContainer | undefined,
 *   edgeBanner: DiagramContainer | undefined,
 *   edgeNodes: DiagramNode[],
 *   primaryRegion: DiagramContainer | undefined,
 *   priNodes: DiagramNode[],
 *   priCols: number,
 *   standbyRegion: DiagramContainer | undefined,
 *   stbNodes: DiagramNode[],
 *   stbCols: number,
 *   statePlane: DiagramContainer | undefined,
 *   stateNodes: DiagramNode[],
 *   secPlane: DiagramContainer | undefined,
 *   secNodes: DiagramNode[],
 *   obsPlane: DiagramContainer | undefined,
 *   obsNodes: DiagramNode[],
 *   extHostZone: DiagramContainer | undefined,
 *   extHostNodes: DiagramNode[],
 *   clientZone: DiagramContainer | undefined,
 *   clientNodes: DiagramNode[],
 *   destZone: DiagramContainer | undefined,
 *   destNodes: DiagramNode[],
 *   destCols: number,
 *   clientDockAlign: 'start' | 'center',
 *   destDockAlign: 'start' | 'center' | 'end',
 * }} layout
 * @returns {(srcId: string, dstId: string) => { sourceAnchor: AnchorSide, targetAnchor: AnchorSide }}
 */
function buildDendriteAnchorSolver(layout) {
  const CARD_W = 212;
  const ACTOR_W = 196;
  const CARD_H = 64;
  const STB_CARD_W = 188;
  const STB_CARD_H = 44;
  const ROW_PAD = 14;
  const MAT_PAD = 18;
  const ZONE_TITLE_H = 26;
  const SUB_H = 14;
  const ZONE_GAP = 18;
  const ROOT_TOP = 40;
  const ROOT_LEFT = 40;
  const ROOT_PAD = 22;
  const ROOT_HEADER = 58;

  /** @param {DiagramContainer | undefined} c @param {number} pad */
  const hdrH = (c, pad) => pad + ZONE_TITLE_H + (c?.kind === 'zone' && c?.id === 'zone-external-host' && c?.subtitle ? SUB_H : 0);

  /** @type {Map<string, { x: number, y: number, w: number, h: number }>} */
  const boxes = new Map();

  /** @param {DiagramNode[]} nodes @param {number} startX @param {number} startY @param {number} gap */
  const placeRow = (nodes, startX, startY, gap) => {
    let x = startX;
    for (const n of nodes) {
      const w = n.componentId === 'caller' ? ACTOR_W : CARD_W;
      boxes.set(n.id, { x, y: startY, w, h: CARD_H });
      x += w + gap;
    }
  };
  /** @param {DiagramNode[]} nodes @param {number} cols @param {number} startX @param {number} startY @param {number} gap @param {number} [cw] @param {number} [ch] */
  const placeMatrix = (nodes, cols, startX, startY, gap, cw = CARD_W, ch = CARD_H) => {
    nodes.forEach((n, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx === 3 && nodes.length === 4 && cols === 3 && nodes[2]?.componentId === 'compute' ? 2 : idx % cols;
      boxes.set(n.id, {
        x: startX + c * (cw + gap),
        y: startY + r * (ch + gap),
        w: cw,
        h: ch,
      });
    });
    const rows = Math.ceil(nodes.length / cols);
    return {
      w: cols * cw + Math.max(0, cols - 1) * gap,
      h: rows * ch + Math.max(0, rows - 1) * gap,
    };
  };

  const isMR = Boolean(layout.primaryRegion && layout.priNodes.length > 0 && layout.standbyRegion && layout.stbNodes.length > 0);
  const priBoxW = layout.priCols * CARD_W + Math.max(0, layout.priCols - 1) * 12 + MAT_PAD * 2;
  const stbBoxW = isMR ? layout.stbCols * STB_CARD_W + Math.max(0, layout.stbCols - 1) * 10 + MAT_PAD * 2 : 0;
  const bandW = (/** @type {DiagramNode[]} */ ns) => ns.length * CARD_W + Math.max(0, ns.length - 1) * 14 + ROW_PAD * 2;
  const rootInnerW = Math.max(
    isMR ? priBoxW + ZONE_GAP + stbBoxW : priBoxW,
    bandW(layout.edgeNodes),
    bandW(layout.stateNodes),
    bandW(layout.secNodes),
    bandW(layout.obsNodes),
  );

  let curY = ROOT_TOP + ROOT_PAD + ROOT_HEADER;
  const rootLeft = ROOT_LEFT + ROOT_PAD;
  const centerX = (/** @type {DiagramNode[]} */ ns) => {
    const bw = ns.length * CARD_W + Math.max(0, ns.length - 1) * 14;
    return rootLeft + Math.max(ROW_PAD, Math.round((rootInnerW - bw) / 2));
  };

  if (layout.edgePlane && layout.edgeNodes.length > 0) {
    const hTop = hdrH(layout.edgePlane, ROW_PAD);
    placeRow(layout.edgeNodes, centerX(layout.edgeNodes), curY + hTop, 14);
    curY += hTop + CARD_H + ROW_PAD + ZONE_GAP;
  } else if (layout.edgeBanner) {
    curY += ROW_PAD + ZONE_TITLE_H + CARD_H + ROW_PAD + ZONE_GAP;
  }

  if (isMR) {
    const priTop = hdrH(layout.primaryRegion, MAT_PAD);
    const stbTop = hdrH(layout.standbyRegion, MAT_PAD);
    const priRows = Math.ceil(layout.priNodes.length / layout.priCols);
    const stbRows = Math.ceil(layout.stbNodes.length / layout.stbCols);
    const priDimH = priRows * CARD_H + Math.max(0, priRows - 1) * 12;
    const stbDimH = stbRows * STB_CARD_H + Math.max(0, stbRows - 1) * 10;
    const regFullH = Math.max(priTop + priDimH + MAT_PAD, stbTop + stbDimH + MAT_PAD);
    const priShare = Math.round(((rootInnerW - ZONE_GAP) * priBoxW) / Math.max(1, priBoxW + stbBoxW));
    placeMatrix(layout.priNodes, layout.priCols, rootLeft + MAT_PAD, curY + priTop, 12, CARD_W, CARD_H);
    placeMatrix(layout.stbNodes, layout.stbCols, rootLeft + priShare + ZONE_GAP + MAT_PAD, curY + stbTop, 10, STB_CARD_W, STB_CARD_H);
    curY += regFullH + ZONE_GAP;
  } else if (layout.primaryRegion && layout.priNodes.length > 0) {
    const priTop = hdrH(layout.primaryRegion, MAT_PAD);
    const dim = placeMatrix(layout.priNodes, layout.priCols, rootLeft + MAT_PAD, curY + priTop, 12, CARD_W, CARD_H);
    curY += priTop + dim.h + MAT_PAD + ZONE_GAP;
  }

  /** @type {Array<[DiagramContainer | undefined, DiagramNode[]]>} */
  const bottomPlanes = [
    [layout.statePlane, layout.stateNodes],
    [layout.secPlane, layout.secNodes],
    [layout.obsPlane, layout.obsNodes],
  ];
  for (const [plane, nodes] of bottomPlanes) {
    if (plane && nodes.length > 0) {
      const pTop = hdrH(plane, ROW_PAD);
      placeRow(nodes, centerX(nodes), curY + pTop, 14);
      curY += pTop + CARD_H + ROW_PAD + ZONE_GAP;
    }
  }

  const rootH = curY - ZONE_GAP + ROOT_PAD - ROOT_TOP;
  const rootRight = ROOT_LEFT + ROOT_PAD + rootInnerW + ROOT_PAD;

  let leftEdge = ROOT_LEFT;
  if (layout.extHostZone && layout.extHostNodes.length > 0) {
    const ehTop = hdrH(layout.extHostZone, ROW_PAD);
    const ehH = ehTop + layout.extHostNodes.length * CARD_H + Math.max(0, layout.extHostNodes.length - 1) * 14 + ROW_PAD;
    const ehY = ROOT_TOP + Math.round((rootH - ehH) / 2);
    const ehX = ROOT_LEFT - 28 - (CARD_W + ROW_PAD * 2);
    layout.extHostNodes.forEach((n, i) => {
      boxes.set(n.id, { x: ehX + ROW_PAD, y: ehY + ehTop + i * (CARD_H + 14), w: CARD_W, h: CARD_H });
    });
    leftEdge = ehX;
  }
  if (layout.clientZone && layout.clientNodes.length > 0) {
    const clTop = hdrH(layout.clientZone, ROW_PAD);
    const dockX = leftEdge - 28 - (ACTOR_W + ROW_PAD * 2);
    const clH = clTop + layout.clientNodes.length * CARD_H + Math.max(0, layout.clientNodes.length - 1) * 16 + ROW_PAD;
    const clY = ROOT_TOP + (layout.clientDockAlign === 'start' ? 0 : Math.round((rootH - clH) / 2));
    layout.clientNodes.forEach((n, i) => {
      boxes.set(n.id, { x: dockX + ROW_PAD, y: clY + clTop + i * (CARD_H + 16), w: ACTOR_W, h: CARD_H });
    });
  }
  if (layout.destZone && layout.destNodes.length > 0) {
    const destTop = hdrH(layout.destZone, MAT_PAD);
    const destRows = Math.ceil(layout.destNodes.length / layout.destCols);
    const destH = destTop + destRows * CARD_H + Math.max(0, destRows - 1) * 12 + MAT_PAD;
    const destX = rootRight + 28;
    const destY = ROOT_TOP + (layout.destDockAlign === 'start' ? 0 : layout.destDockAlign === 'end' ? Math.max(0, rootH - destH) : Math.round((rootH - destH) / 2));
    placeMatrix(layout.destNodes, layout.destCols, destX + MAT_PAD, destY + destTop, 12, CARD_W, CARD_H);
  }

  /** @param {{ x: number, y: number, w: number, h: number }} b @param {AnchorSide} side @returns {[number, number]} */
  const anchorPt = (b, side) => {
    if (side === 'left') return [b.x, b.y + b.h / 2];
    if (side === 'right') return [b.x + b.w, b.y + b.h / 2];
    if (side === 'top') return [b.x + b.w / 2, b.y];
    return [b.x + b.w / 2, b.y + b.h];
  };
  /** @param {number} x1 @param {number} y1 @param {number} x2 @param {number} y2 @param {{ x: number, y: number, w: number, h: number }} b @param {number} [pad] */
  const segHitsBox = (x1, y1, x2, y2, b, pad = 2) =>
    Math.max(x1, x2) > b.x + pad && Math.min(x1, x2) < b.x + b.w - pad && Math.max(y1, y2) > b.y + pad && Math.min(y1, y2) < b.y + b.h - pad;
  /** @param {number} x @param {number} y @param {AnchorSide} side @param {number} d @returns {[number, number]} */
  const stubPt = (x, y, side, d) => {
    if (side === 'left') return [x - d, y];
    if (side === 'right') return [x + d, y];
    if (side === 'top') return [x, y - d];
    return [x, y + d];
  };
  /** @param {number} x1 @param {number} y1 @param {AnchorSide} sSide @param {number} x2 @param {number} y2 @param {AnchorSide} tSide @returns {[number, number][]} */
  const pathPoints = (x1, y1, sSide, x2, y2, tSide) => {
    const isHS = sSide === 'left' || sSide === 'right';
    const isHT = tSide === 'left' || tSide === 'right';
    const M = 22;
    const [sx, sy] = stubPt(x1, y1, sSide, M);
    const [tx, ty] = stubPt(x2, y2, tSide, M);
    if (sSide === tSide) {
      if (sSide === 'top') {
        const ym = Math.min(sy, ty);
        return [[x1, y1], [x1, ym], [x2, ym], [x2, y2]];
      }
      if (sSide === 'bottom') {
        const ym = Math.max(sy, ty);
        return [[x1, y1], [x1, ym], [x2, ym], [x2, y2]];
      }
      if (sSide === 'left') {
        const xm = Math.min(sx, tx);
        return [[x1, y1], [xm, y1], [xm, y2], [x2, y2]];
      }
      const xm = Math.max(sx, tx);
      return [[x1, y1], [xm, y1], [xm, y2], [x2, y2]];
    }
    if (isHS && isHT) {
      const forward = (sSide === 'right' && x2 >= x1) || (sSide === 'left' && x2 <= x1);
      if (forward) {
        const mx = (x1 + x2) / 2;
        return [[x1, y1], [mx, y1], [mx, y2], [x2, y2]];
      }
      const mx = (sx + tx) / 2;
      return [[x1, y1], [sx, sy], [mx, sy], [mx, ty], [tx, ty], [x2, y2]];
    }
    if (!isHS && !isHT) {
      const forward = (sSide === 'bottom' && y2 >= y1) || (sSide === 'top' && y2 <= y1);
      if (forward) {
        const my = (y1 + y2) / 2;
        return [[x1, y1], [x1, my], [x2, my], [x2, y2]];
      }
      const my = (sy + ty) / 2;
      return [[x1, y1], [sx, sy], [sx, my], [tx, my], [tx, ty], [x2, y2]];
    }
    if (isHS && !isHT) return [[x1, y1], [sx, sy], [tx, sy], [tx, ty], [x2, y2]];
    return [[x1, y1], [sx, sy], [sx, ty], [tx, ty], [x2, y2]];
  };

  const allBoxes = [...boxes.entries()];
  /** @type {readonly AnchorSide[]} */
  const SIDES = ['right', 'left', 'bottom', 'top'];

  return (srcId, dstId) => {
    const sb = boxes.get(srcId);
    const db = boxes.get(dstId);
    if (!sb || !db) return { sourceAnchor: 'right', targetAnchor: 'left' };
    const scx = sb.x + sb.w / 2;
    const scy = sb.y + sb.h / 2;
    const dcx = db.x + db.w / 2;
    const dcy = db.y + db.h / 2;
    const dx = dcx - scx;
    const dy = dcy - scy;
    /** @type {{ sourceAnchor: AnchorSide, targetAnchor: AnchorSide, score: number } | null} */
    let best = null;
    for (const sSide of SIDES) {
      const [x1, y1] = anchorPt(sb, sSide);
      for (const tSide of SIDES) {
        const [x2, y2] = anchorPt(db, tSide);
        const pts = pathPoints(x1, y1, sSide, x2, y2, tSide);
        let hits = 0;
        for (const [id, b] of allBoxes) {
          let boxHit = false;
          for (let i = 0; i < pts.length - 1; i++) {
            const p0 = pts[i];
            const p1 = pts[i + 1];
            const pad = id === srcId || id === dstId ? 6 : 2;
            if ((id === srcId && i === 0) || (id === dstId && i === pts.length - 2)) continue;
            if (p0 && p1 && segHitsBox(p0[0], p0[1], p1[0], p1[1], b, pad)) {
              boxHit = true;
              break;
            }
          }
          if (boxHit) hits++;
        }
        let dirPen = 0;
        if (sSide === 'right' && x2 < x1 - 10) dirPen += 4;
        if (sSide === 'left' && x2 > x1 + 10) dirPen += 4;
        if (sSide === 'bottom' && y2 < y1 - 10) dirPen += 4;
        if (sSide === 'top' && y2 > y1 + 10) dirPen += 4;
        if (tSide === 'left' && x1 > x2 + 10) dirPen += 4;
        if (tSide === 'right' && x1 < x2 - 10) dirPen += 4;
        if (tSide === 'top' && y1 > y2 + 10) dirPen += 4;
        if (tSide === 'bottom' && y1 < y2 - 10) dirPen += 4;
        let alignBonus = 0;
        const isSameRow = Math.abs(dy) <= 55;
        const isSameCol = Math.abs(dx) <= 130;
        const isLBend = (sSide === 'left' || sSide === 'right') !== (tSide === 'left' || tSide === 'right');
        if (isSameRow) {
          if (dx >= 0 && sSide === 'right' && tSide === 'left') alignBonus -= 2.5;
          if (dx < 0 && sSide === 'left' && tSide === 'right') alignBonus -= 2.5;
        } else if (isSameCol) {
          if (dy >= 0 && sSide === 'bottom' && tSide === 'top') alignBonus -= 2.5;
          if (dy < 0 && sSide === 'top' && tSide === 'bottom') alignBonus -= 2.5;
        } else if (Math.abs(dx) > 6 * Math.abs(dy)) {
          if (dx >= 0 && sSide === 'right' && tSide === 'left') alignBonus -= 2.0;
          if (dx < 0 && sSide === 'left' && tSide === 'right') alignBonus -= 2.0;
        } else if (isLBend) {
          alignBonus -= 1.5;
        }
        if (sSide === tSide) dirPen += 1;
        const score = hits * 100 + dirPen * 5 + alignBonus;
        if (!best || score < best.score) best = { sourceAnchor: sSide, targetAnchor: tSide, score };
      }
    }
    return best ? { sourceAnchor: best.sourceAnchor, targetAnchor: best.targetAnchor } : { sourceAnchor: 'right', targetAnchor: 'left' };
  };
}

/**
 * Formats one card declaration in Dendrite v3.3 syntax (`[id: "Title" | "Sub"] { ... }`).
 * Applies uniform #543 hierarchy (bold product name on line 1, role kicker + badge on line 2),
 * and compact 1-line chips for companion standby rows.
 * @param {DiagramNode} n
 * @param {string} dendriteId
 * @param {string} indent
 */
function formatDendriteCard(n, dendriteId, indent) {
  const headline = dendriteSafeText(n.product || n.title);
  const roleSub = n.product
    ? [n.title, n.badge ? `[${n.badge}]` : ''].filter(Boolean).join(' · ')
    : n.badge
      ? `[${n.badge}]`
      : n.state === 'standby'
        ? ''
        : n.subtitle;
  const subText = dendriteSafeText(roleSub);
  const icon = dendriteIconFor(n);
  const styleRef =
    n.state === 'unavailable'
      ? '@BlockedCard'
      : n.state === 'defer'
        ? '@DeferredCard'
        : n.state === 'byo'
          ? '@ByoCard'
          : n.state === 'standby'
            ? '@StandbyCard'
            : n.componentId === 'caller'
              ? '@ActorCard'
              : '@ProductCard';
  const extraProps = [];
  if (n.sandbox) extraProps.push('dashed: true');
  if (n.subtitle && n.state !== 'standby') extraProps.push(`description: "${escapeDendriteStr(dendriteSafeText(n.subtitle))}"`);
  const suffix = extraProps.length ? `, ${extraProps.join(', ')}` : '';
  const labelPart = subText ? `"${escapeDendriteStr(headline)}" | "${escapeDendriteStr(subText)}"` : `"${escapeDendriteStr(headline)}"`;
  return `${indent}[${dendriteId}: ${labelPart}] { style: ${styleRef}, icon: "${icon}"${suffix} }`;
}

/**
 * Exports the current desktop diagram as a validated Dendrite v3.3 DSL document.
 *
 * Closest valid Bento construct for Gemini Agent Blueprints:
 * - Google Cloud spanning planes (Edge, Region(s), Durable State, Security/Governance, Observability)
 *   are represented as a zero-orphan 2-column Bento Matrix inside `@GoogleCloudRoot` (`areas` spans both
 *   columns for horizontal bands and splits `primary standby` when multi-region is active).
 * - External zones (`CLIENT`, optional `EXTERNAL HOST`, `DESTINATIONS & EXTERNAL`) dock cleanly outside
 *   `@GoogleCloudRoot` via `dockTo` (`dockSide: "left"` / `"right"`), obeying Dendrite's external boundary rule.
 * - Fixed SVG waypoints and the live `TRAFFIC KEY` chrome are omitted in favor of Dendrite's orthogonal
 *   `sourceAnchor`/`targetAnchor` router with solid/dashed/gap colors and pill labels preserved.
 *
 * @param {DiagramGraph | { exportGraph?: () => DiagramGraph, getDiagramGraph?: () => DiagramGraph, svgEl?: () => SVGSVGElement } | SVGSVGElement | MinimalDomNode} source
 * @returns {string}
 */
export function toDendrite(source) {
  const graph = extractDiagramGraph(source);

  /** @type {Map<string, string>} */
  const nodeIdMap = new Map();
  /** @type {Set<string>} */
  const usedDendriteIds = new Set();
  for (const n of graph.nodes) {
    let cand = toDendriteId(n.id, 'n');
    while (usedDendriteIds.has(cand)) cand = `${cand}_2`;
    usedDendriteIds.add(cand);
    nodeIdMap.set(n.id, cand);
  }

  /** @param {string | undefined} parentId */
  const nodesIn = (parentId) => graph.nodes.filter((n) => n.parentId === parentId);
  /** @param {DiagramContainer} c */
  const containerZoneMatch = (c) => nodesIn(c.id);

  const clientZone = graph.containers.find((c) => c.id === 'zone-client');
  const extHostZone = graph.containers.find((c) => c.id === 'zone-external-host');
  const destZone = graph.containers.find((c) => c.id === 'zone-destinations');

  // Ordered vertical bands inside @GoogleCloudRoot
  const edgeBanner = graph.containers.find((c) => c.kind === 'banner');
  const edgePlane = graph.containers.find((c) => c.kind === 'plane' && /EDGE/i.test(c.title));
  const primaryRegion = graph.containers.find((c) => c.kind === 'region');
  const standbyRegion = graph.containers.find((c) => c.kind === 'standby-region');
  const statePlane = graph.containers.find((c) => c.kind === 'plane' && /STATE|MEMORY|GROUNDING/i.test(c.title));
  const secPlane = graph.containers.find((c) => c.kind === 'plane' && /SECURITY|GOVERNANCE/i.test(c.title));
  const obsPlane = graph.containers.find((c) => c.kind === 'plane' && /OBSERVABILITY/i.test(c.title));

  /** @type {string[]} */
  const areaRows = [];
  /** @type {string[]} */
  const innerZones = [];

  /** @param {DiagramContainer} c */
  const inlineTitle = (c) => (c.subtitle ? `${c.title} (${c.subtitle})` : c.title);

  const edgeNodes = edgePlane ? containerZoneMatch(edgePlane) : [];
  if (edgePlane && edgeNodes.length > 0) {
    areaRows.push('"edge edge"');
    innerZones.push(
      '  Zone @GlobalEdgeZone {',
      '    area: "edge"',
      `    title: "${escapeDendriteStr(dendriteSafeText(inlineTitle(edgePlane)))}"`,
      '    style: @PerimeterZone, layout: row, gap: 14, align: center, justify: center',
      ...edgeNodes.map((n) => formatDendriteCard(n, /** @type {string} */ (nodeIdMap.get(n.id)), '    ')),
      '  }',
    );
  } else if (edgeBanner) {
    areaRows.push('"edge edge"');
    const bannerId = toDendriteId('edge_routing_mode', 'z');
    innerZones.push(
      '  Zone @GlobalEdgeBannerZone {',
      '    area: "edge"',
      '    title: "Routing Boundary"',
      '    style: @PerimeterZone, layout: row, align: center, justify: center',
      `    [${bannerId}: "${escapeDendriteStr(dendriteSafeText(edgeBanner.title))}" | "${escapeDendriteStr(dendriteSafeText(edgeBanner.subtitle ?? 'Direct path'))}"] { style: @DeferredCard, icon: "Shield" }`,
      '  }',
    );
  }

  const stateNodes = statePlane
    ? containerZoneMatch(statePlane).slice().sort((a, b) => {
        /** @type {Record<string, number>} */
        const RANK = { 'rag-grounding': 0, sessions: 1, 'memory-bank': 2, 'sandbox-exec': 3, 'spanner-dr': 4 };
        const ra = RANK[a.componentId ?? a.id] ?? 2;
        const rb = RANK[b.componentId ?? b.id] ?? 2;
        return ra - rb;
      })
    : [];
  const secNodes = secPlane ? containerZoneMatch(secPlane) : [];
  const obsNodes = obsPlane
    ? containerZoneMatch(obsPlane).slice().sort((a, b) => {
        const rank = (/** @type {DiagramNode} */ n) => (n.componentId === 'cloud-trace-log' ? 0 : n.componentId === 'eval-engine' ? 1 : 2);
        return rank(a) - rank(b);
      })
    : [];
  const bottomBandCount =
    (statePlane && stateNodes.length > 0 ? 1 : 0) +
    (secPlane && secNodes.length > 0 ? 1 : 0) +
    (obsPlane && obsNodes.length > 0 ? 1 : 0);

  const priNodes = primaryRegion ? orderDendriteRegionNodes(containerZoneMatch(primaryRegion)) : [];
  const stbNodes = standbyRegion ? orderDendriteRegionNodes(containerZoneMatch(standbyRegion)) : [];
  const isMR = Boolean(primaryRegion && priNodes.length > 0 && standbyRegion && stbNodes.length > 0);
  // Keep multi-region matrix in 16:9 sweet spot: 3 cols when multi-band with 3, 4 (all-3 bands), or >4 cards; companion standby 1 col <= 3 (or 4 when sparse), 2 cols otherwise
  const mrCols =
    (priNodes.length > 4 || priNodes.length === 3 || (priNodes.length === 4 && bottomBandCount >= 3)) && bottomBandCount >= 2 ? 3 : 2;
  const priCols = isMR ? mrCols : 3;
  const stbCols = isMR ? (stbNodes.length > 4 || (stbNodes.length >= 4 && bottomBandCount >= 3) ? 2 : 1) : 1;
  if (isMR) {
    areaRows.push('"primary standby"');
    const stbLayout = stbCols > 1 ? `layout: matrix, cols: ${stbCols}, gap: 10, align: stretch` : 'layout: matrix, cols: 1, gap: 10, align: stretch';
    innerZones.push(
      '  Zone @PrimaryRegionZone {',
      '    area: "primary"',
      `    title: "${escapeDendriteStr(dendriteSafeText(primaryRegion ? inlineTitle(primaryRegion) : ''))}"`,
      `    style: @ExecutionZone, layout: matrix, cols: ${priCols}, gap: 12, align: stretch`,
      ...priNodes.map((n) => formatDendriteCard(n, /** @type {string} */ (nodeIdMap.get(n.id)), '    ')),
      '  }',
      '  Zone @StandbyRegionZone {',
      '    area: "standby"',
      `    title: "${escapeDendriteStr(dendriteSafeText(standbyRegion ? inlineTitle(standbyRegion) : ''))}"`,
      `    style: @StandbyZone, ${stbLayout}`,
      ...stbNodes.map((n) => formatDendriteCard(n, /** @type {string} */ (nodeIdMap.get(n.id)), '    ')),
      '  }',
    );
  } else if (primaryRegion && priNodes.length > 0) {
    areaRows.push('"region region"');
    innerZones.push(
      '  Zone @PrimaryRegionZone {',
      '    area: "region"',
      `    title: "${escapeDendriteStr(dendriteSafeText(inlineTitle(primaryRegion)))}"`,
      `    style: @ExecutionZone, layout: matrix, cols: ${priCols}, gap: 12, align: stretch`,
      ...priNodes.map((n) => formatDendriteCard(n, /** @type {string} */ (nodeIdMap.get(n.id)), '    ')),
      '  }',
    );
  }

  if (statePlane && stateNodes.length > 0) {
    areaRows.push('"state state"');
    innerZones.push(
      '  Zone @DurableStateZone {',
      '    area: "state"',
      `    title: "${escapeDendriteStr(dendriteSafeText(inlineTitle(statePlane)))}"`,
      '    style: @PurpleZone, layout: row, gap: 14, align: center, justify: center',
      ...stateNodes.map((n) => formatDendriteCard(n, /** @type {string} */ (nodeIdMap.get(n.id)), '    ')),
      '  }',
    );
  }

  if (secPlane && secNodes.length > 0) {
    areaRows.push('"security security"');
    innerZones.push(
      '  Zone @SecurityGovZone {',
      '    area: "security"',
      `    title: "${escapeDendriteStr(dendriteSafeText(inlineTitle(secPlane)))}"`,
      '    style: @GovernanceZone, layout: row, gap: 14, align: center, justify: center',
      ...secNodes.map((n) => formatDendriteCard(n, /** @type {string} */ (nodeIdMap.get(n.id)), '    ')),
      '  }',
    );
  }

  if (obsPlane && obsNodes.length > 0) {
    areaRows.push('"observability observability"');
    innerZones.push(
      '  Zone @ObservabilityZone {',
      '    area: "observability"',
      `    title: "${escapeDendriteStr(dendriteSafeText(inlineTitle(obsPlane)))}"`,
      '    style: @ResourceZone, layout: row, gap: 14, align: center, justify: center',
      ...obsNodes.map((n) => formatDendriteCard(n, /** @type {string} */ (nodeIdMap.get(n.id)), '    ')),
      '  }',
    );
  }

  // Docked left zones (`ExternalHostZone` and/or `ClientZone`)
  /** @type {string[]} */
  const dockedZones = [];
  const clientNodes = clientZone ? containerZoneMatch(clientZone) : [];
  const extHostNodes = extHostZone ? containerZoneMatch(extHostZone) : [];
  /** @type {'start' | 'center'} */
  const clientDockAlign = edgePlane && edgeNodes.length > 0 ? 'start' : 'center';
  /** @type {'center'} */
  const destDockAlign = 'center';

  if (extHostZone && extHostNodes.length > 0) {
    dockedZones.push(
      'Zone @ExternalHostZone {',
      `  title: "${escapeDendriteStr(dendriteSafeText(extHostZone.title))}"`,
      ...(extHostZone.subtitle ? [`  subtitle: "${escapeDendriteStr(dendriteSafeText(extHostZone.subtitle))}"`] : []),
      '  style: @ExternalZone, layout: column, gap: 14, align: center',
      '  dockTo: "GoogleCloudRoot", dockSide: "left", dockAlign: "center", dockGap: 28',
      ...extHostNodes.map((n) => formatDendriteCard(n, /** @type {string} */ (nodeIdMap.get(n.id)), '  ')),
      '}',
    );
  }

  if (clientZone && clientNodes.length > 0) {
    const dockTarget = extHostZone && extHostNodes.length > 0 ? 'ExternalHostZone' : 'GoogleCloudRoot';
    dockedZones.push(
      'Zone @ClientZone {',
      `  title: "${escapeDendriteStr(dendriteSafeText(clientZone.title))}"`,
      '  style: @ExternalZone, layout: column, gap: 16, align: center',
      `  dockTo: "${dockTarget}", dockSide: "left", dockAlign: "${clientDockAlign}", dockGap: 28`,
      ...clientNodes.map((n) => formatDendriteCard(n, /** @type {string} */ (nodeIdMap.get(n.id)), '  ')),
      '}',
    );
  }

  const destNodes = destZone ? containerZoneMatch(destZone) : [];
  const destCols = destNodes.length > 4 ? 2 : 1;
  if (destZone && destNodes.length > 0) {
    const destLayout = destCols > 1 ? 'layout: matrix, cols: 2, gap: 12, align: stretch' : 'layout: column, gap: 12, align: stretch';
    dockedZones.push(
      'Zone @DestinationsZone {',
      `  title: "${escapeDendriteStr(dendriteSafeText(destZone.title))}"`,
      `  style: @ExternalZone, ${destLayout}`,
      `  dockTo: "GoogleCloudRoot", dockSide: "right", dockAlign: "${destDockAlign}", dockGap: 28`,
      ...destNodes.map((n) => formatDendriteCard(n, /** @type {string} */ (nodeIdMap.get(n.id)), '  ')),
      '}',
    );
  }

  const solveAnchors = buildDendriteAnchorSolver({
    edgePlane,
    edgeBanner,
    edgeNodes,
    primaryRegion,
    priNodes,
    priCols,
    standbyRegion,
    stbNodes,
    stbCols,
    statePlane,
    stateNodes,
    secPlane,
    secNodes,
    obsPlane,
    obsNodes,
    extHostZone,
    extHostNodes,
    clientZone,
    clientNodes,
    destZone,
    destNodes,
    destCols,
    clientDockAlign,
    destDockAlign,
  });

  /** @type {Map<string, DiagramNode>} */
  const origNodeById = new Map(graph.nodes.map((n) => [n.id, n]));
  /** @type {string[]} */
  const edgeLines = [];
  for (const e of graph.edges) {
    const srcDendrite = nodeIdMap.get(e.source);
    const dstDendrite = nodeIdMap.get(e.target);
    const srcNode = origNodeById.get(e.source);
    const dstNode = origNodeById.get(e.target);
    if (!srcDendrite || !dstDendrite || !srcNode || !dstNode || srcDendrite === dstDendrite) continue;

    const { sourceAnchor, targetAnchor } = solveAnchors(srcNode.id, dstNode.id);
    const op = e.bidirectional ? '<->' : e.kind === 'flow' ? '-->' : '-.->';
    const color = e.kind === 'flow' ? '$GcpBlue' : e.kind === 'gap' ? '$GapRed' : '$BusStroke';
    const props = [
      `color: ${color}`,
      `strokeWidth: ${e.kind === 'flow' ? 2 : 1.5}`,
      ...(e.kind !== 'flow' ? ['dashed: true'] : []),
      `sourceAnchor: "${sourceAnchor}"`,
      `targetAnchor: "${targetAnchor}"`,
      'curve: "step"',
    ];
    if (e.label) props.push(`label: "${escapeDendriteStr(dendriteSafeText(e.label))}"`);
    if (e.step) props.push(`sequenceBadge: "${escapeDendriteStr(e.step)}"`, `badgeFill: ${color}`, 'badgeFontColor: "#ffffff"');
    edgeLines.push(`[${srcDendrite}] ${op} [${dstDendrite}] { ${props.join(', ')} }`);
  }

  const rootTitle = 'Google Cloud';
  const boundarySub = graph.containers.find((c) => c.kind === 'gcp-boundary')?.subtitle ?? '';
  const rootSub = dendriteSafeText([boundarySub, graph.subtitle || graph.title].filter(Boolean).join(' · '));

  return [
    'theme: "gcp-pro"',
    'renderOrder: nodes-first',
    'direction: right',
    'spacing: 32',
    '',
    'const GcpBlue = "#1a73e8"',
    'const BusStroke = "#5f6368"',
    'const GapRed = "#d93025"',
    'const DarkSlate = "#202124"',
    'const SubText = "#5f6368"',
    'const CardBorder = "#dadce0"',
    'const SurfaceWhite = "#ffffff"',
    '',
    'Style @ArchitectureRoot {',
    '  fill: "#f8fafd", strokeColor: "#c2d7f5", strokeWidth: 1.5, borderRadius: 16,',
    '  padding: 22, gap: 18, fontColor: "#3c4043", fontSize: 20, labelWeight: bold,',
    '  icon: "GoogleCloud", iconSize: 26',
    '}',
    'Style @PerimeterZone { fill: "#e8f0fe", strokeColor: "#8ab4f8", strokeWidth: 1.5, borderRadius: 12, padding: 14, gap: 14, fontColor: $DarkSlate, fontSize: 14, labelWeight: bold }',
    'Style @ExecutionZone { fill: "#ffffff", strokeColor: "#bdc1c6", strokeWidth: 1.5, borderRadius: 12, padding: 14, gap: 12, fontColor: $DarkSlate, fontSize: 14, labelWeight: bold }',
    'Style @StandbyZone { fill: "#f1f3f4", strokeColor: "#9aa0a6", strokeWidth: 1.5, dashed: true, borderRadius: 12, padding: 14, gap: 12, fontColor: $DarkSlate, fontSize: 14, labelWeight: bold }',
    'Style @GovernanceZone { fill: "#e6f4ea", strokeColor: "#81c995", strokeWidth: 1.5, borderRadius: 12, padding: 14, gap: 14, fontColor: $DarkSlate, fontSize: 14, labelWeight: bold }',
    'Style @PurpleZone { fill: "#f3e8fd", strokeColor: "#c084fc", strokeWidth: 1.5, borderRadius: 12, padding: 14, gap: 14, fontColor: $DarkSlate, fontSize: 14, labelWeight: bold }',
    'Style @ResourceZone { fill: "#e0f7fa", strokeColor: "#4dd0e1", strokeWidth: 1.5, borderRadius: 12, padding: 14, gap: 14, fontColor: $DarkSlate, fontSize: 14, labelWeight: bold }',
    'Style @ExternalZone { fill: "#f8f9fa", strokeColor: "#bdc1c6", strokeWidth: 1.5, dashed: true, borderRadius: 12, padding: 14, gap: 14, fontColor: $DarkSlate, fontSize: 14, labelWeight: bold }',
    '',
    'Style @ActorCard { width: 196, height: 64, fill: $SurfaceWhite, strokeColor: $CardBorder, strokeWidth: 1, borderRadius: 8, fontColor: $DarkSlate, subFontColor: $SubText, fontSize: 13, subFontSize: 10.5, labelWeight: bold, textAlign: "left", textVAlign: "middle", iconPosition: "left", iconSize: 24, padding: 10, shadow: true }',
    'Style @ProductCard { width: 212, height: 64, fill: $SurfaceWhite, strokeColor: $CardBorder, strokeWidth: 1, borderRadius: 8, fontColor: $DarkSlate, subFontColor: $SubText, fontSize: 13, subFontSize: 10.5, labelWeight: bold, textAlign: "left", textVAlign: "middle", iconPosition: "left", iconSize: 24, padding: 10, shadow: true }',
    'Style @ByoCard { base: @ProductCard, fill: "#fef7e0", strokeColor: "#f29900", strokeWidth: 1.5 }',
    'Style @DeferredCard { base: @ProductCard, fill: "#f1f3f4", strokeColor: "#80868b", dashed: true }',
    'Style @BlockedCard { base: @ProductCard, fill: "#fce8e6", strokeColor: "#d93025", strokeWidth: 2 }',
    'Style @StandbyCard { base: @ProductCard, width: 188, height: 42, fill: "#f8f9fa", strokeColor: "#9aa0a6", dashed: true, fontSize: 12, subFontSize: 10, iconSize: 20 }',
    '',
    'Zone @GoogleCloudRoot {',
    `  title: "${escapeDendriteStr(rootTitle)}"`,
    ...(rootSub ? [`  subtitle: "${escapeDendriteStr(rootSub)}"`] : []),
    '  style: @ArchitectureRoot',
    '  layout: matrix',
    '  areas: [',
    ...areaRows.map((r, i) => `    ${r}${i < areaRows.length - 1 ? ',' : ''}`),
    '  ]',
    `  sizes: [${isMR ? (stbCols === 1 ? '"2fr", "1fr"' : '"1.6fr", "1fr"') : '"1fr", "1fr"'}]`,
    '  gap: 18',
    '',
    ...innerZones,
    '}',
    '',
    ...dockedZones,
    '',
    ...edgeLines,
    '',
  ].join('\n');
}

/**
 * Triggers a browser download for a serialized string artifact.
 * @param {string} content
 * @param {string} filename
 * @param {string} mime
 */
function saveTextDownload(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.append(a);
  a.click();
  window.setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 1000);
}

/**
 * Downloads the current desktop diagram as an uncompressed `.drawio` XML file.
 * @param {DiagramGraph | { exportGraph?: () => DiagramGraph, getDiagramGraph?: () => DiagramGraph, svgEl?: () => SVGSVGElement } | SVGSVGElement | MinimalDomNode} source
 * @param {string} [filename]
 */
export function downloadDrawio(source, filename = DEFAULT_DRAWIO_FILENAME) {
  saveTextDownload(toDrawio(source), filename, 'application/xml;charset=utf-8');
}

/**
 * Downloads the current desktop diagram as a `.dendrite` DSL file.
 * @param {DiagramGraph | { exportGraph?: () => DiagramGraph, getDiagramGraph?: () => DiagramGraph, svgEl?: () => SVGSVGElement } | SVGSVGElement | MinimalDomNode} source
 * @param {string} [filename]
 */
export function downloadDendrite(source, filename = DEFAULT_DENDRITE_FILENAME) {
  saveTextDownload(toDendrite(source), filename, 'text/plain;charset=utf-8');
}

const MAX_SHARE_URL_LENGTH = 32000;

/**
 * Compresses UTF-8 text with raw DEFLATE (`CompressionStream('deflate-raw')`) and returns
 * Base64 (or unpadded Base64URL when `urlSafe` is true), or `null` when unsupported.
 * @param {string} text
 * @param {boolean} urlSafe
 * @returns {Promise<string | null>}
 */
async function deflateRawBase64(text, urlSafe) {
  if (typeof CompressionStream !== 'function' || typeof btoa !== 'function' || typeof TextEncoder !== 'function') {
    return null;
  }
  try {
    const cs = new CompressionStream('deflate-raw');
    // Start draining cs.readable BEFORE awaiting writer.write/close so TransformStream backpressure cannot stall in Chromium.
    const reading = new Response(cs.readable).arrayBuffer();
    const writer = cs.writable.getWriter();
    const writing = writer.write(new TextEncoder().encode(text)).then(() => writer.close());
    const [, arrayBuf] = await Promise.all([writing, reading]);
    const buf = new Uint8Array(arrayBuf);
    let binary = '';
    const CHUNK = 0x8000;
    for (let i = 0; i < buf.length; i += CHUNK) {
      binary += String.fromCharCode(...buf.subarray(i, i + CHUNK));
    }
    const b64 = btoa(binary);
    return urlSafe ? b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : b64;
  } catch {
    return null;
  }
}

/**
 * Builds a client-side `https://app.diagrams.net/#R<base64>` URL encoding the exported draw.io XML.
 * Diagram data stays strictly in the URL fragment (never sent to any server).
 * Returns `null` when `CompressionStream` is unavailable or the URL exceeds `maxLength`.
 *
 * @param {DiagramGraph | { exportGraph?: () => DiagramGraph, getDiagramGraph?: () => DiagramGraph, svgEl?: () => SVGSVGElement } | SVGSVGElement | MinimalDomNode} source
 * @param {{ maxLength?: number, baseUrl?: string, iconPack?: IconPack | null }} [options]
 * @returns {Promise<string | null>}
 */
export async function drawioOpenUrl(source, options = {}) {
  const xml = toDrawio(source, { iconPack: options.iconPack });
  const b64 = await deflateRawBase64(encodeURIComponent(xml), false);
  if (!b64) return null;
  const base = (options.baseUrl ?? 'https://app.diagrams.net/').split('#')[0] ?? '';
  const url = `${base}#R${b64}`;
  return url.length <= (options.maxLength ?? MAX_SHARE_URL_LENGTH) ? url : null;
}

/**
 * Builds a client-side `<appUrl>#z=<base64url>` URL encoding the exported Dendrite DSL.
 * Returns `null` when `appUrl` is empty, `CompressionStream` is unavailable, or the URL exceeds `maxLength`.
 *
 * @param {DiagramGraph | { exportGraph?: () => DiagramGraph, getDiagramGraph?: () => DiagramGraph, svgEl?: () => SVGSVGElement } | SVGSVGElement | MinimalDomNode} source
 * @param {string} appUrl
 * @param {{ maxLength?: number }} [options]
 * @returns {Promise<string | null>}
 */
export async function dendriteOpenUrl(source, appUrl, options = {}) {
  if (!appUrl || typeof appUrl !== 'string') return null;
  const dsl = toDendrite(source);
  const shareDsl = dsl
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');
  const b64url = await deflateRawBase64(shareDsl, true);
  if (!b64url) return null;
  const base = appUrl.split('#')[0];
  const url = `${base}#z=${b64url}`;
  return url.length <= (options.maxLength ?? MAX_SHARE_URL_LENGTH) ? url : null;
}
