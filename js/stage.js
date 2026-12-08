// @ts-check
/**
 * The live Layered Google Cloud Reference Architecture SVG and "Follow a request" walk-through.
 * Pure SVG primitives only (zero <foreignObject>) so client-side SVG/PNG export never taints.
 * Dynamically adapts topology: single-region layout (960x500) vs multi-region HA/DR expanded
 * architecture (1080x620) with Global Failover Tier, side-by-side Primary + Standby regions,
 * Global Control & Externalized Multi-Region State band, and numbered request-flow badges.
 */
import { h, icon, reducedMotion, setIcon, setText } from './dom.js';
import { flash } from './flash.js';
import {
  CALLER_WORDS,
  COVER_NAMES,
  CRITICALITY_SHORT,
  DEST_NODES,
  FRAMEWORK_SHORT,
  MARK_WORDS,
  PILLAR_NAMES,
  STAGE_WORDS,
  VERDICT_WORDS,
  capitalize,
  hostShort,
  nodesOf,
} from './names.js';
import { CHECKED_ON } from './sources.js';

/**
 * @typedef {import('./types.js').Actions} Actions
 * @typedef {import('./types.js').Check} Check
 * @typedef {import('./types.js').Destination} Destination
 * @typedef {import('./types.js').Hop} Hop
 * @typedef {import('./types.js').Model} Model
 * @typedef {import('./types.js').PartId} PartId
 * @typedef {import('./types.js').PillarId} PillarId
 * @typedef {import('./types.js').PillarRecommendation} PillarRecommendation
 * @typedef {import('./types.js').Plan} Plan
 * @typedef {import('./types.js').SvgNodeId} SvgNodeId
 * @typedef {import('./types.js').View} View
 * @typedef {View & { highlight: (node: SvgNodeId | null) => void, flash: (parts: PartId[]) => void, svgEl: () => SVGSVGElement }} StageView
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const PLAY_MS = 2500;

/** CSS class setting `--tone` and `--tone-bg` for each SVG node. */
/** @type {Partial<Record<SvgNodeId, string>>} */
const TONES = {
  caller: 'tone-dest',
  deploy: 'tone-agent',
  resilience: 'tone-door',
  identity: 'tone-identity',
  gateway: 'tone-door',
  guardrails: 'tone-armor',
  tools: 'tone-access',
  catalog: 'tone-registry',
  observe: 'tone-telemetry',
};

/**
 * Self-contained SVG stylesheet using CSS tokens on screen; `diagram-export.js` resolves every
 * `var(--...)` into explicit literal values when exporting standalone SVG or PNG.
 */
const SVG_CSS = `
  .tone-identity { --tone: var(--tone-identity); --tone-bg: var(--tone-identity-bg); }
  .tone-door { --tone: var(--tone-door); --tone-bg: var(--tone-door-bg); }
  .tone-registry { --tone: var(--tone-registry); --tone-bg: var(--tone-registry-bg); }
  .tone-access { --tone: var(--tone-access); --tone-bg: var(--tone-access-bg); }
  .tone-armor { --tone: var(--tone-armor); --tone-bg: var(--tone-armor-bg); }
  .tone-governance { --tone: var(--tone-governance); --tone-bg: var(--tone-governance-bg); }
  .tone-auth { --tone: var(--tone-auth); --tone-bg: var(--tone-auth-bg); }
  .tone-telemetry { --tone: var(--tone-telemetry); --tone-bg: var(--tone-telemetry-bg); }
  .tone-agent { --tone: var(--tone-agent); --tone-bg: var(--tone-agent-bg); }
  .tone-dest { --tone: var(--tone-dest); --tone-bg: var(--tone-dest-bg); }

  .svg-bg { fill: var(--surface); }
  .svg-gcp-zone { fill: var(--gcp-zone-bg); stroke: var(--gcp-zone-border); stroke-width: 1.5; }
  .svg-gcp-header { fill: var(--gcp-blue); }
  .svg-gcp-header-text { font: 600 12px/1.2 var(--font); fill: var(--gcp-blue-ink); letter-spacing: 0.02em; }
  .svg-gcp-header-meta { font: 500 11.5px/1.2 var(--font); fill: var(--gcp-blue-ink); opacity: 0.92; }
  .svg-project-zone { fill: var(--gcp-project-bg); stroke: var(--gcp-zone-border); stroke-width: 1.25; stroke-dasharray: 5 4; }
  .svg-standby-zone { fill: var(--surface-2); stroke: var(--line-strong); stroke-width: 1.25; stroke-dasharray: 5 4; }
  .svg-ext-zone { fill: var(--gcp-ext-bg); stroke: var(--gcp-ext-border); stroke-width: 1.4; stroke-dasharray: 5 4; }
  .svg-zone-title { font: 600 10.5px/1.2 var(--font); fill: var(--text-2); letter-spacing: 0.04em; }

  @keyframes gcp-flow {
    to { stroke-dashoffset: -24; }
  }
  .svg-wire { fill: none; stroke: var(--gcp-grey); stroke-width: 1.6; }
  .svg-wire-flow { fill: none; stroke: var(--gcp-blue); stroke-width: 2; }
  .svg-wire-control { fill: none; stroke: var(--gcp-grey); stroke-width: 1.5; stroke-dasharray: 4 4; }
  .svg-wire-gap { fill: none; stroke: var(--gcp-red); stroke-width: 2; stroke-dasharray: 6 4; animation: gcp-flow 1.1s linear infinite; }
  .svg-wire-dashed { fill: none; stroke: var(--gcp-grey); stroke-width: 1.5; stroke-dasharray: 4 3; }
  .svg-wire-group.is-lit .svg-wire-flow,
  .svg-wire-group.is-lit .svg-wire-control,
  .svg-wire.is-lit { stroke: var(--accent); stroke-width: 2.6; stroke-dasharray: 8 4; animation: gcp-flow 0.65s linear infinite; }
  .svg-wire-group.is-lit.is-gap-wire .svg-wire-gap { stroke: var(--gcp-red); stroke-width: 2.7; animation-duration: 0.65s; }
  .svg-wire-pill-bg { fill: var(--surface); stroke: var(--line-strong); stroke-width: 1; }
  .svg-wire-pill-text { font: 600 9.5px/1 var(--font-mono); fill: var(--text-2); }
  .svg-wire-group.is-lit .svg-wire-pill-bg { stroke: var(--accent); }
  .svg-wire-group.is-lit .svg-wire-pill-text { fill: var(--accent); }
  .svg-wire-group.is-gap-wire .svg-wire-pill-bg { stroke: var(--gcp-red); }
  .svg-wire-group.is-gap-wire .svg-wire-pill-text { fill: var(--gcp-red); }
  .svg-step-badge { fill: var(--gcp-blue); stroke: var(--surface); stroke-width: 1.3; }
  .svg-step-badge-text { font: 700 9.5px/1 var(--font); fill: var(--gcp-blue-ink); }
  .svg-wire-group.is-gap-wire .svg-step-badge { fill: var(--gcp-red); }
  .svg-marker-primary { fill: var(--gcp-blue); }
  .svg-marker-control { fill: var(--gcp-grey); }
  .svg-marker-gap { fill: var(--gcp-red); }
  .svg-marker-lit { fill: var(--accent); }

  .svg-node { cursor: pointer; outline: none; }
  .svg-box { fill: var(--surface); stroke: var(--line-strong); stroke-width: 1.3; }
  .svg-mirror-box { fill: var(--surface); stroke: var(--line); stroke-width: 1.2; stroke-dasharray: 4 3; opacity: 0.92; }
  .svg-accent-bar { fill: var(--tone, var(--gcp-blue)); }
  .svg-status-dot { fill: var(--tone, var(--gcp-blue)); stroke: var(--surface); stroke-width: 1.2; }
  .svg-node.is-defer .svg-box { fill: var(--surface); stroke: var(--line-strong); stroke-dasharray: 5 4; }
  .svg-node.is-defer .svg-accent-bar { fill: var(--line-strong); opacity: 0.7; }
  .svg-node.is-unavailable .svg-box { fill: var(--surface); stroke: var(--error); stroke-dasharray: 4 3; }
  .svg-node.is-unavailable .svg-accent-bar { fill: var(--error); }
  .svg-node.is-plain .svg-box { fill: var(--surface); stroke: var(--line-strong); }
  .svg-node.is-dest .svg-box { fill: var(--surface); stroke: var(--line-strong); stroke-width: 1.25; }
  .svg-node.is-selected .svg-box { stroke: var(--accent); stroke-width: 2.8; }
  .svg-node.is-lit .svg-box { stroke: var(--accent); stroke-width: 2.6; }
  .svg-node.is-gap .svg-box { stroke: var(--gcp-red); stroke-width: 2.6; }
  .svg-node:focus-visible .svg-box { stroke: var(--focus); stroke-width: 3; }

  .svg-glyph-bg { fill: var(--tone-bg, var(--surface-2)); stroke: var(--tone, var(--line-strong)); stroke-width: 1; }
  .svg-glyph-stroke { fill: none; stroke: var(--tone, var(--text)); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
  .svg-glyph-fill { fill: var(--tone, var(--text)); }
  .svg-node.is-defer .svg-glyph-bg { fill: var(--surface-2); stroke: var(--line-strong); }
  .svg-node.is-defer .svg-glyph-stroke { stroke: var(--text-2); }
  .svg-node.is-defer .svg-glyph-fill { fill: var(--text-2); }
  .svg-node.is-unavailable .svg-glyph-bg { fill: var(--error-bg); stroke: var(--error); }
  .svg-node.is-unavailable .svg-glyph-stroke { stroke: var(--error); }
  .svg-node.is-unavailable .svg-glyph-fill { fill: var(--error); }

  .svg-title { font: 600 12.5px/1.2 var(--font); fill: var(--text); }
  .svg-label { font: 500 12px/1.25 var(--font); fill: var(--text); }
  .svg-sub { font: 400 11px/1.25 var(--font); fill: var(--text-2); }
  .svg-micro { font: 600 10px/1.2 var(--font); fill: var(--text); }
  .svg-micro-muted { font: 500 10px/1.2 var(--font); fill: var(--text-2); }
  .svg-badge-def { fill: var(--surface-3); stroke: var(--line-strong); stroke-width: 1; }
  .svg-badge-def-text { font: 600 9.5px/1 var(--font); fill: var(--text-2); }
  .svg-badge-info { fill: var(--info-bg); stroke: var(--info); stroke-width: 1; }
  .svg-badge-info-text { font: 600 9.5px/1 var(--font); fill: var(--info); }
  .svg-badge-warn { fill: var(--warn-bg); stroke: var(--warn); stroke-width: 1.1; }
  .svg-badge-warn-text { font: 600 9.5px/1 var(--font); fill: var(--warn); }
  .svg-badge-err { fill: var(--error-bg); stroke: var(--error); stroke-width: 1.1; }
  .svg-badge-err-text { font: 600 9.5px/1 var(--font); fill: var(--error); }
  .svg-cover-yes { fill: var(--text); }
  .svg-cover-partly { fill: var(--text); }
  .svg-cover-no { fill: none; stroke: var(--text); stroke-width: 1.8; }
  .svg-cover-na { fill: var(--text-2); }
  .svg-footer-bg { fill: var(--surface-2); stroke: var(--line); stroke-width: 1.2; }
  .svg-footer-text { font: 500 11.5px/1.2 var(--font); fill: var(--text); }
  .svg-footer-muted { font: 400 11px/1.2 var(--font); fill: var(--text-2); }
  .is-walking .svg-node:not(.is-lit) { opacity: 0.34; }
  .is-walking .svg-wire-group:not(.is-lit) { opacity: 0.22; }

  @media (prefers-reduced-motion: reduce) {
    .svg-wire-flow, .svg-wire-control, .svg-wire-gap,
    .svg-wire-group.is-lit .svg-wire-flow,
    .svg-wire-group.is-lit .svg-wire-control { animation: none; stroke-dasharray: none; }
  }
`;

/**
 * Creates an SVG element with attributes.
 * @param {string} tag
 * @param {Record<string, string | number | undefined>} [attrs]
 * @param {...(Node | string | null | false)} children
 * @returns {SVGElement}
 */
function svgEl(tag, attrs, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (value === undefined) continue;
      node.setAttribute(key, String(value));
    }
  }
  for (const child of children) {
    if (child) node.append(child);
  }
  return node;
}

/**
 * Wraps text across at most `maxLines` lines of roughly `maxChars` characters.
 * @param {string} text
 * @param {number} maxChars
 * @param {number} [maxLines]
 * @returns {string[]}
 */
function wrapLines(text, maxChars, maxLines = 2) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  /** @type {string[]} */
  const lines = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length <= maxChars) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = word;
      if (lines.length === maxLines) break;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  if (lines.length > maxLines) lines.length = maxLines;
  const consumed = lines.join(' ').split(/\s+/).length;
  if (consumed < words.length && lines.length > 0) {
    const last = lines[lines.length - 1] ?? '';
    lines[lines.length - 1] = last.length > maxChars - 3 ? `${last.slice(0, maxChars - 3)}...` : `${last}...`;
  }
  return lines;
}

/**
 * Appends wrapped `<tspan>` lines to an SVG `<text>` element.
 * @param {number} x
 * @param {number} y
 * @param {string[]} lines
 * @param {number} lineHeight
 * @param {string} cls
 * @returns {SVGElement}
 */
function textLines(x, y, lines, lineHeight, cls) {
  const text = svgEl('text', { x, y, class: cls });
  lines.forEach((line, index) => {
    text.append(svgEl('tspan', { x, dy: index === 0 ? 0 : lineHeight }, line));
  });
  return text;
}

/**
 * Truncates text cleanly without overflowing its box.
 * @param {string} text
 * @param {number} maxChars
 */
function clipText(text, maxChars) {
  return text.length <= maxChars ? text : `${text.slice(0, Math.max(4, maxChars - 3)).trimEnd()}...`;
}

/**
 * Left color-coded GCP accent bar shaped to match a 6px card corner radius cleanly.
 * @param {number} x
 * @param {number} y
 * @param {number} hBox
 * @param {number} [barW]
 * @returns {SVGElement}
 */
function leftAccentBar(x, y, hBox, barW = 4.5) {
  const r = 6;
  const d = `M ${x + barW} ${y} L ${x + r} ${y} Q ${x} ${y} ${x} ${y + r} L ${x} ${y + hBox - r} Q ${x} ${y + hBox} ${x + r} ${y + hBox} L ${x + barW} ${y + hBox} Z`;
  return svgEl('path', { d, class: 'svg-accent-bar' });
}

/**
 * Draws a Google Cloud Architecture product icon badge inside a rounded frame.
 * @param {SvgNodeId} id
 * @param {number} x
 * @param {number} y
 * @param {number} [size]
 * @returns {SVGElement}
 */
function drawGcpGlyph(id, x, y, size = 20) {
  const s = size / 20;
  const g = svgEl('g', { transform: `translate(${x}, ${y}) scale(${s})`, 'aria-hidden': 'true' });
  g.append(svgEl('rect', { x: 0, y: 0, width: 20, height: 20, rx: 4.5, class: 'svg-glyph-bg' }));

  if (id === 'gateway') {
    g.append(
      svgEl('path', { d: 'M 4.5 7 H 15 M 12.2 4.5 L 15 7 L 12.2 9.5', class: 'svg-glyph-stroke' }),
      svgEl('path', { d: 'M 15.5 13 H 5 M 7.8 10.5 L 5 13 L 7.8 15.5', class: 'svg-glyph-stroke' }),
    );
  } else if (id === 'deploy') {
    g.append(
      svgEl('path', { d: 'M 10 3.2 L 15.8 6.5 V 13.5 L 10 16.8 L 4.2 13.5 V 6.5 Z', class: 'svg-glyph-stroke' }),
      svgEl('circle', { cx: 10, cy: 10, r: 2.3, class: 'svg-glyph-fill' }),
    );
  } else if (id === 'resilience') {
    g.append(
      svgEl('circle', { cx: 6.5, cy: 10, r: 2.4, class: 'svg-glyph-stroke' }),
      svgEl('circle', { cx: 13.5, cy: 10, r: 2.4, class: 'svg-glyph-stroke' }),
      svgEl('path', { d: 'M 8.4 6.6 Q 10 4.5 11.6 6.6 M 11.6 13.4 Q 10 15.5 8.4 13.4', class: 'svg-glyph-stroke' }),
    );
  } else if (id === 'identity') {
    g.append(
      svgEl('circle', { cx: 7, cy: 10, r: 2.7, class: 'svg-glyph-stroke' }),
      svgEl('path', { d: 'M 9.8 10 H 16.2 V 12.6 M 13.6 10 V 12', class: 'svg-glyph-stroke' }),
    );
  } else if (id === 'guardrails') {
    g.append(
      svgEl('path', { d: 'M 10 3.3 L 15.5 5.4 V 10 C 15.5 13.4 13.1 15.7 10 16.9 C 6.9 15.7 4.5 13.4 4.5 10 V 5.4 Z', class: 'svg-glyph-stroke' }),
      svgEl('path', { d: 'M 7.5 10.2 L 9.3 12 L 12.8 8.3', class: 'svg-glyph-stroke' }),
    );
  } else if (id === 'tools') {
    g.append(
      svgEl('rect', { x: 6.5, y: 6.5, width: 7, height: 7, rx: 1.5, class: 'svg-glyph-stroke' }),
      svgEl('path', { d: 'M 10 3.5 V 6.5 M 10 13.5 V 16.5 M 3.5 10 H 6.5 M 13.5 10 H 16.5', class: 'svg-glyph-stroke' }),
    );
  } else if (id === 'catalog') {
    g.append(
      svgEl('rect', { x: 4.5, y: 4.5, width: 4.5, height: 4.5, rx: 1, class: 'svg-glyph-stroke' }),
      svgEl('rect', { x: 11, y: 4.5, width: 4.5, height: 4.5, rx: 1, class: 'svg-glyph-stroke' }),
      svgEl('rect', { x: 4.5, y: 11, width: 4.5, height: 4.5, rx: 1, class: 'svg-glyph-stroke' }),
      svgEl('rect', { x: 11, y: 11, width: 4.5, height: 4.5, rx: 1, class: 'svg-glyph-fill' }),
    );
  } else if (id === 'observe') {
    g.append(svgEl('path', { d: 'M 3.5 11 H 6.4 L 8.5 5.4 L 11.4 14.6 L 13.4 9.5 H 16.5', class: 'svg-glyph-stroke' }));
  } else if (id === 'caller') {
    g.append(
      svgEl('circle', { cx: 10, cy: 7.2, r: 2.5, class: 'svg-glyph-stroke' }),
      svgEl('path', { d: 'M 5.2 15.5 C 5.2 12.8 7.3 11.5 10 11.5 C 12.7 11.5 14.8 12.8 14.8 15.5', class: 'svg-glyph-stroke' }),
    );
  } else if (id === 'dest:model') {
    g.append(svgEl('path', { d: 'M 10 3.6 L 11.6 8.4 L 16.4 10 L 11.6 11.6 L 10 16.4 L 8.4 11.6 L 3.6 10 L 8.4 8.4 Z', class: 'svg-glyph-stroke' }));
  } else if (id === 'dest:mcp') {
    g.append(
      svgEl('rect', { x: 4.5, y: 5, width: 11, height: 3.5, rx: 1, class: 'svg-glyph-stroke' }),
      svgEl('rect', { x: 4.5, y: 11.5, width: 11, height: 3.5, rx: 1, class: 'svg-glyph-stroke' }),
    );
  } else if (id === 'dest:agent') {
    g.append(
      svgEl('circle', { cx: 6.2, cy: 10, r: 2.2, class: 'svg-glyph-stroke' }),
      svgEl('circle', { cx: 13.8, cy: 10, r: 2.2, class: 'svg-glyph-stroke' }),
      svgEl('path', { d: 'M 8.5 10 H 11.5', class: 'svg-glyph-stroke' }),
    );
  } else if (id === 'dest:api') {
    g.append(svgEl('path', { d: 'M 7 6 L 4 10 L 7 14 M 13 6 L 16 10 L 13 14 M 11 5 L 9 15', class: 'svg-glyph-stroke' }));
  } else {
    g.append(
      svgEl('path', { d: 'M 10 4.5 L 15.8 7.8 L 10 11.1 L 4.2 7.8 Z', class: 'svg-glyph-stroke' }),
      svgEl('path', { d: 'M 4.2 12 L 10 15.3 L 15.8 12', class: 'svg-glyph-stroke' }),
    );
  }
  return g;
}

/**
 * Draws a cover mark (`yes`, `partly`, `no`, `na`) centered at `(cx, cy)`.
 * @param {number} cx
 * @param {number} cy
 * @param {'yes'|'partly'|'no'|'na'} mark
 * @param {string} tooltip
 * @returns {SVGElement}
 */
function drawCoverMark(cx, cy, mark, tooltip) {
  const g = svgEl('g', undefined, svgEl('title', undefined, tooltip));
  if (mark === 'yes') {
    g.append(svgEl('circle', { cx, cy, r: 5.5, class: 'svg-cover-yes' }));
  } else if (mark === 'partly') {
    g.append(
      svgEl('circle', { cx, cy, r: 5.5, class: 'svg-cover-no' }),
      svgEl('path', { d: `M ${cx} ${cy - 5.5} A 5.5 5.5 0 0 0 ${cx} ${cy + 5.5} Z`, class: 'svg-cover-partly' }),
    );
  } else if (mark === 'no') {
    g.append(svgEl('circle', { cx, cy, r: 5.5, class: 'svg-cover-no' }));
  } else {
    g.append(svgEl('circle', { cx, cy, r: 2.2, class: 'svg-cover-na' }));
  }
  return g;
}

/**
 * Builds SVG `<defs>` with diagonal hatch pattern and crisp Google Cloud directional arrow markers.
 * @returns {SVGElement}
 */
function renderDefs() {
  const makeMarker = (/** @type {string} */ id, /** @type {string} */ cls) =>
    svgEl(
      'marker',
      { id, viewBox: '0 0 8 8', markerWidth: 7, markerHeight: 7, refX: 6.5, refY: 4, orient: 'auto', markerUnits: 'userSpaceOnUse' },
      svgEl('path', { d: 'M 0 1 L 7 4 L 0 7 Z', class: cls }),
    );
  return svgEl(
    'defs',
    undefined,
    svgEl(
      'pattern',
      { id: 'svg-hatch', width: 8, height: 8, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' },
      svgEl('line', { x1: 0, y1: 0, x2: 0, y2: 8, stroke: 'var(--hatch)', 'stroke-width': 2.5 }),
    ),
    makeMarker('arrow-primary', 'svg-marker-primary'),
    makeMarker('arrow-control', 'svg-marker-control'),
    makeMarker('arrow-gap', 'svg-marker-gap'),
    makeMarker('arrow-lit', 'svg-marker-lit'),
  );
}

/**
 * Draws an orthogonal Google Cloud Architecture connector path with semantic styling,
 * crisp `<marker>` arrowhead, optional numbered request-flow step badge, and optional protocol pill.
 * @param {string} d
 * @param {'flow'|'control'|'gap'} kind
 * @param {SvgNodeId[]} nodes
 * @param {{ pill?: { x: number, y: number, text: string }, step?: { x: number, y: number, n: string | number }, bidirectional?: boolean }} [opts]
 * @returns {SVGGElement}
 */
function connector(d, kind, nodes, opts = {}) {
  const marker = kind === 'flow' ? 'url(#arrow-primary)' : kind === 'gap' ? 'url(#arrow-gap)' : 'url(#arrow-control)';
  const wireCls = kind === 'flow' ? 'svg-wire-flow' : kind === 'gap' ? 'svg-wire-gap' : 'svg-wire-control';
  const g = /** @type {SVGGElement} */ (
    svgEl('g', {
      class: `svg-wire-group${kind === 'gap' ? ' is-gap-wire' : ''}`,
      'aria-hidden': 'true',
      'data-wire-nodes': nodes.join(','),
      'data-wire-kind': kind,
    })
  );
  g.append(
    svgEl('path', {
      d,
      class: wireCls,
      'marker-end': marker,
      ...(opts.bidirectional ? { 'marker-start': marker } : {}),
    }),
  );
  if (opts.pill) {
    const pw = Math.max(30, opts.pill.text.length * 6.0 + 10);
    const ph = 14;
    g.append(
      svgEl('rect', { x: Math.round(opts.pill.x - pw / 2), y: Math.round(opts.pill.y - ph / 2), width: pw, height: ph, rx: 4, class: 'svg-wire-pill-bg' }),
      svgEl('text', { x: opts.pill.x, y: opts.pill.y + 3.4, 'text-anchor': 'middle', class: 'svg-wire-pill-text' }, opts.pill.text),
    );
  }
  if (opts.step) {
    g.append(
      svgEl('circle', { cx: opts.step.x, cy: opts.step.y, r: 8, class: 'svg-step-badge' }),
      svgEl('text', { x: opts.step.x, y: opts.step.y, 'text-anchor': 'middle', 'dominant-baseline': 'central', class: 'svg-step-badge-text' }, String(opts.step.n)),
    );
  }
  return g;
}

/**
 * Concise 1-line posture / SLA tag (<= 28 chars, never truncated) per pillar card.
 * @param {PillarId} pillarId
 * @param {PillarRecommendation} rec
 * @param {Plan} plan
 * @returns {string}
 */
function compactCardTag(pillarId, rec, plan) {
  if (rec.verdict === 'defer') return 'Deferred until trigger';
  const opt = rec.selectedOption;
  if (!opt.available) return 'Unavailable in region';
  if (pillarId === 'gateway') {
    if (opt.id === 'gw-alb-armor-swp') return '>=99.99% ALB & 99.99% SWP';
    if (opt.id.startsWith('gw-apigee')) return 'Apigee >=99.99% (2+ reg.)';
    if (opt.id === 'gw-managed') return 'Regional · no published SLA';
    return 'Customer-managed boundary';
  }
  if (pillarId === 'identity') {
    if (opt.id === 'id-agent-identity') return 'GA SPIFFE + Auth Manager';
    if (opt.id === 'id-agent-identity-secret') return 'GA SPIFFE + 99.95% Secrets';
    if (opt.id === 'id-custom-sa-secret') return '99.95% Secret Manager SLA';
    if (opt.id === 'id-gke-wif') return 'GKE WIF + 99.95% Secrets';
    return 'External WIF + Secrets';
  }
  if (pillarId === 'guardrails') {
    if (opt.id === 'guard-gw-armor-sgp') return 'Inline Armor + Governance';
    if (opt.id === 'guard-gw-armor') return 'Inline gateway screening';
    if (opt.id === 'guard-apigee-armor') return 'Apigee policy screening';
    return 'Direct REST / client API';
  }
  if (pillarId === 'tools') {
    if (opt.id === 'tools-governed-mcp') return 'Policy-enforced tool egress';
    if (opt.id === 'tools-apigee-mcp') return 'Apigee proxy + token quota';
    return '99.95% Secrets · 99.99% SWP';
  }
  if (pillarId === 'catalog') {
    if (opt.id === 'cat-registry-auto') return 'Auto-indexed discovery';
    if (opt.id === 'cat-registry-manual') return 'Manual service register';
    return 'Apigee API catalog';
  }
  if (pillarId === 'observe') {
    if (opt.id === 'obs-adk-eval') return 'Cloud Trace & Eval · GA';
    if (opt.id === 'obs-otlp-eval') return 'OTLP + GenAI Eval · GA';
    return 'Self-hosted OpenTelemetry';
  }
  if (plan.inputs.host === 'cloudrun') return 'Cloud Run 99.95% · ALB 99.99%';
  if (plan.inputs.host === 'gke') return 'GKE 99.95% · GW >=99.99%';
  if (plan.inputs.host === 'other') return 'Apigee >=99.99% (2+ reg.)';
  return 'No published SLA';
}

/**
 * Discrete Global Edge & Failover services (1 GCP component per box, zero "or" labels).
 * @param {Plan} plan
 * @returns {{ boxes: Array<{ glyph: SvgNodeId, name: string, sub: string, pill?: string, warn?: boolean }>, compactTitle: string }}
 */
function edgeRouterBoxes(plan) {
  const r = plan.resilience;
  const rpoRto = `${r.rpoTarget} / ${r.rtoTarget}`;
  if (plan.inputs.host === 'cloudrun') {
    return {
      compactTitle: 'Cloud Armor -> Global External ALB',
      boxes: [
        { glyph: 'guardrails', name: 'Cloud Armor', sub: 'DDoS & edge WAF policy' },
        { glyph: 'resilience', name: 'Global External ALB', sub: `Native multi-region routing · >=99.99% SLA · ${rpoRto}`, pill: 'Native HA/DR' },
      ],
    };
  }
  if (plan.inputs.host === 'gke') {
    return {
      compactTitle: 'Cloud Armor -> GKE Multi-Cluster Gateway',
      boxes: [
        { glyph: 'guardrails', name: 'Cloud Armor', sub: 'DDoS & edge WAF policy' },
        { glyph: 'resilience', name: 'GKE Multi-Cluster Gateway', sub: `Native multi-cluster routing · >=99.99% SLA · ${rpoRto}`, pill: 'Native HA/DR' },
      ],
    };
  }
  const apigeeActive = plan.pillars.gateway.selectedOption.id.startsWith('gw-apigee');
  if (plan.inputs.host === 'other') {
    return {
      compactTitle: 'Cloud Armor -> Global ALB -> Apigee Multi-Region',
      boxes: [
        { glyph: 'guardrails', name: 'Cloud Armor', sub: 'DDoS & edge WAF' },
        { glyph: 'gateway', name: 'Global External ALB', sub: '>=99.99% Anycast ingress' },
        { glyph: 'resilience', name: 'Apigee Multi-Region', sub: `>=99.99% SLA w/ Multi-Region KMS · ${rpoRto}`, pill: 'Hybrid HA/DR' },
      ],
    };
  }
  if (apigeeActive) {
    return {
      compactTitle: 'Cloud Armor -> Global ALB -> Apigee (2+ Regions)',
      boxes: [
        { glyph: 'guardrails', name: 'Cloud Armor', sub: 'DDoS & edge WAF' },
        { glyph: 'gateway', name: 'Global External ALB', sub: '>=99.99% Anycast ingress' },
        { glyph: 'resilience', name: 'Apigee (2+ Regions)', sub: `>=99.99% failover router · ${rpoRto}`, pill: 'Engineered HA/DR', warn: true },
      ],
    };
  }
  return {
    compactTitle: 'Cloud Armor -> Global ALB -> Cloud Run Facade',
    boxes: [
      { glyph: 'guardrails', name: 'Cloud Armor', sub: 'DDoS & edge WAF' },
      { glyph: 'gateway', name: 'Global External ALB', sub: '>=99.99% Anycast ingress' },
      { glyph: 'resilience', name: 'Cloud Run Facade', sub: `Regional failover · ${rpoRto}`, pill: 'Engineered HA/DR', warn: true },
    ],
  };
}

/**
 * @param {Actions} actions
 * @returns {StageView}
 */
export function createStage(actions) {
  /** @type {Model | null} */
  let model = null;
  /** @type {SvgNodeId | null} */
  let hovered = null;
  /** @type {Map<SvgNodeId, SVGGElement>} */
  const nodeMap = new Map();
  /** @type {SVGGElement[]} */
  let wireGroups = [];
  const mobileQuery = window.matchMedia('(max-width: 860px)');
  let isMobile = mobileQuery.matches;

  const svg = /** @type {SVGSVGElement} */ (
    svgEl('svg', {
      class: 'arch-svg',
      viewBox: isMobile ? '0 0 336 960' : '0 0 960 500',
      preserveAspectRatio: 'xMidYMid meet',
      role: 'group',
      'aria-label': 'Layered Google Cloud Reference Architecture. Select any pillar or destination to explain it.',
    })
  );

  // ----- legend and walk-through controls -----
  const legend = h(
    'div',
    { class: 'legend', role: 'group', 'aria-label': 'Diagram legend' },
    h('span', { class: 'legend-item' }, h('span', { class: 'mark mark-needed', 'aria-hidden': 'true' }), h('span', { text: 'Active' })),
    h('span', { class: 'legend-item' }, h('span', { class: 'mark mark-optional', 'aria-hidden': 'true' }), h('span', { text: 'Deferred' })),
    h('span', { class: 'legend-item' }, h('span', { class: 'mark mark-unavailable', 'aria-hidden': 'true' }), h('span', { text: 'Unavailable here' })),
  );

  let timer = 0;
  let playing = false;
  const playIcon = icon('play');
  const play = h('button', { type: 'button', class: 'icon-button walk-play', 'aria-pressed': 'false' }, playIcon);
  const stopPlay = () => {
    window.clearInterval(timer);
    timer = 0;
    playing = false;
    setIcon(playIcon, 'play');
    play.setAttribute('aria-label', 'Play: move on every 2.5 seconds');
    play.title = 'Play: move on every 2.5 seconds';
    play.setAttribute('aria-pressed', 'false');
  };
  /** @param {number} delta */
  const move = (delta) => {
    if (!model || model.ui.hop === null) return;
    const last = model.now.plan.flow.length - 1;
    const next = Math.max(0, Math.min(last, model.ui.hop + delta));
    if (next === last) stopPlay();
    if (next !== model.ui.hop) actions.setUi({ hop: next });
  };
  const back = h('button', { type: 'button', class: 'icon-button', 'aria-label': 'Back one step', title: 'Back (←)', onclick: () => move(-1) }, icon('back'));
  const forward = h('button', { type: 'button', class: 'icon-button', 'aria-label': 'Next step', title: 'Next (→)', onclick: () => move(1) }, icon('next'));
  const count = h('span', { class: 'walk-count', 'aria-live': 'off' });
  const start = h(
    'button',
    {
      type: 'button',
      class: 'btn-tonal walk-start',
      title: 'Walk through one request across the reference architecture',
      onclick: () => {
        actions.setUi({ hop: 0, pane: 'picture' });
        forward.focus();
      },
    },
    icon('route'),
    h('span', { text: 'Follow a request' }),
  );
  play.addEventListener('click', () => {
    if (playing) {
      stopPlay();
      return;
    }
    playing = true;
    setIcon(playIcon, 'pause');
    play.setAttribute('aria-label', 'Pause');
    play.title = 'Pause';
    play.setAttribute('aria-pressed', 'true');
    timer = window.setInterval(() => move(1), PLAY_MS);
  });
  const done = h(
    'button',
    {
      type: 'button',
      class: 'btn-text walk-done',
      title: 'Stop following the request',
      onclick: () => {
        stopPlay();
        actions.setUi({ hop: null });
        start.focus();
      },
    },
    h('span', { text: 'Done' }),
  );
  const walking = h('div', { class: 'walk-steps', style: 'display: contents', hidden: true }, back, count, forward, play, done);
  const walk = h(
    'div',
    {
      class: 'walk',
      role: 'group',
      'aria-label': 'Follow a request',
      onkeydown: (/** @type {KeyboardEvent} */ event) => {
        if (!model || model.ui.hop === null) return;
        if (event.key === 'ArrowRight') {
          event.preventDefault();
          move(1);
        } else if (event.key === 'ArrowLeft') {
          event.preventDefault();
          move(-1);
        }
      },
    },
    start,
    walking,
  );
  stopPlay();

  // ----- caption -----
  const captionGap = h('span', { class: 'caption-gap', text: 'Gap. ' });
  const captionTitle = h('span', { class: 'caption-title' });
  const captionText = h('span', { class: 'caption-text' });
  const captionSource = h('button', {
    type: 'button',
    class: 'source',
    text: 'Source',
    onclick: () => {
      const hop = currentHop();
      if (hop) actions.showSources(captionSource, hop.sources);
    },
  });
  const caption = h(
    'p',
    { class: 'caption is-hint', 'aria-live': 'polite' },
    h('span', null, captionGap, captionTitle, ' ', captionText, ' ', captionSource),
  );

  /** @returns {Hop | null} */
  const currentHop = () => {
    if (!model || model.ui.hop === null) return null;
    const flow = model.now.plan.flow;
    return flow[Math.min(model.ui.hop, flow.length - 1)] ?? null;
  };

  /**
   * Builds an interactive `<g role="button">` wrapper for any SVG node.
   * @param {SvgNodeId} id
   * @param {string} label
   * @param {string} extraClass
   * @returns {SVGGElement}
   */
  const makeNodeGroup = (id, label, extraClass = '') => {
    const g = /** @type {SVGGElement} */ (
      svgEl('g', {
        class: `svg-node ${TONES[id] ?? 'tone-dest'} ${extraClass}`.trim(),
        role: 'button',
        tabindex: '0',
        'aria-label': label,
        'aria-pressed': String(model?.ui.selected === id),
        'data-node': id,
      })
    );
    g.addEventListener('click', (event) => {
      event.stopPropagation();
      actions.select(model?.ui.selected === id ? null : id);
    });
    g.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        actions.select(model?.ui.selected === id ? null : id);
      }
    });
    g.addEventListener('pointerenter', () => actions.highlight(id));
    g.addEventListener('pointerleave', () => actions.highlight(null));
    g.addEventListener('focus', () => actions.highlight(id));
    g.addEventListener('blur', () => actions.highlight(null));
    nodeMap.set(id, g);
    return g;
  };

  /**
   * Draws one Google Cloud Architecture product card at `(x, y, w, boxH)`.
   * Clean 3-row template: (1) Category + status dot/non-default pill, (2) Icon + Product Name,
   * (3) 1-line SLA/posture tag or warning link. Never renders a fake HA/DR box.
   * @param {PillarId} pillarId
   * @param {PillarRecommendation} rec
   * @param {Plan} plan
   * @param {Check[]} checks
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} boxH
   * @param {{ titleOverride?: string, subOverride?: string }} [opts]
   * @returns {SVGGElement}
   */
  const drawPillarBox = (pillarId, rec, plan, checks, x, y, w, boxH, opts = {}) => {
    const opt = rec.selectedOption;
    const isDefer = rec.verdict === 'defer';
    const isUnavail = !opt.available;
    const isPreview = opt.stage === 'preview' || opt.stage === 'limited';
    const serious = checks.filter((c) => c.pillar === pillarId && c.level !== 'info');
    const hasErr = serious.some((c) => c.level === 'error');
    const hasWarn = serious.length > 0 && !hasErr;
    const stateCls = isUnavail ? 'is-unavailable' : isDefer ? 'is-defer' : 'is-recommended';
    const names = PILLAR_NAMES[pillarId];
    const aria = `${names.title}: ${VERDICT_WORDS[rec.verdict]}, ${opt.name}. ${STAGE_WORDS[opt.stage]}. ${opt.summary}${
      serious.length ? ` ${serious.map((c) => c.title).join('. ')}.` : ''
    }`;
    const g = makeNodeGroup(pillarId, aria, stateCls);
    g.append(svgEl('title', undefined, aria));

    const box = svgEl('rect', { x, y, width: w, height: boxH, rx: 6, class: 'svg-box' });
    if (pillarId === 'deploy' && plan.inputs.host === 'other') {
      box.setAttribute('stroke-dasharray', '5 3');
    }
    g.append(box, leftAccentBar(x, y, boxH, 4.5));

    // Row 1: Category short title + minimal status dot (or badge strictly for non-default states).
    const isCustom = rec.override !== 'auto';
    const hasBadge = isUnavail || isDefer || isPreview || isCustom;
    const badgeW = isUnavail ? 66 : isDefer ? 52 : 50;
    const rawTitle = opts.titleOverride ?? names.short;
    const titleMax = Math.max(8, Math.floor((w - 22 - (hasBadge ? badgeW : 12)) / 7.2));
    g.append(svgEl('text', { x: x + 11, y: y + 18, class: 'svg-title' }, clipText(rawTitle, titleMax)));
    if (hasBadge) {
      const label = isUnavail ? 'Unavailable' : isDefer ? 'Deferred' : isCustom ? 'Custom' : opt.stage === 'limited' ? 'Limited' : 'Preview';
      const cls = isUnavail ? 'svg-badge-err' : isDefer ? 'svg-badge-def' : 'svg-badge-info';
      const tCls = isUnavail ? 'svg-badge-err-text' : isDefer ? 'svg-badge-def-text' : 'svg-badge-info-text';
      const bx = x + w - badgeW - 7;
      g.append(
        svgEl('rect', { x: bx, y: y + 5, width: badgeW, height: 16, rx: 8, class: cls }),
        svgEl('text', { x: bx + badgeW / 2, y: y + 16, 'text-anchor': 'middle', class: tCls }, label),
      );
    } else {
      g.append(svgEl('circle', { cx: x + w - 13, cy: y + 13, r: 4, class: 'svg-status-dot' }));
    }

    // Row 2: Product glyph + Product name.
    const glyphSize = boxH < 82 ? 18 : w >= 240 ? 22 : 20;
    const glyphY = boxH < 82 ? y + 25 : y + 29;
    g.append(drawGcpGlyph(pillarId, x + 11, glyphY, glyphSize));
    const textX = x + 11 + glyphSize + 8;
    const rightChars = Math.max(15, Math.floor((w - (glyphSize + 25)) / 6.6));
    const nameY = boxH < 82 ? y + 36 : y + 40;

    if (pillarId === 'deploy') {
      const fw = capitalize(FRAMEWORK_SHORT[plan.inputs.framework]);
      const hostLabelText = plan.inputs.host === 'other' ? 'Outside Google Cloud' : hostShort(plan.inputs.host);
      const fwLines = wrapLines(`${fw} on ${hostLabelText}`, rightChars, 2);
      g.append(textLines(textX, nameY, fwLines, 13.5, 'svg-label'));
      const subText = opts.subOverride ?? (plan.inputs.host === 'other' ? `Control plane: ${plan.inputs.region}` : `Region: ${plan.inputs.region}`);
      g.append(svgEl('text', { x: x + 11, y: y + boxH - 8, class: 'svg-micro-muted' }, clipText(subText, Math.floor((w - 20) / 5.8))));
      return g;
    }

    const productText = opts.subOverride ?? opt.shortName;
    const productLines = wrapLines(productText, rightChars, boxH < 72 ? 1 : 2);
    g.append(textLines(textX, nameY, productLines, 13.5, 'svg-label'));

    if (boxH >= 80) {
      if (hasErr || hasWarn) {
        const alertText = `${serious.length} ${hasErr ? 'error' : serious.length === 1 ? 'warning' : 'warnings'} · inspect`;
        g.append(
          svgEl('circle', { cx: x + 16, cy: y + boxH - 11, r: 4.8, class: hasErr ? 'svg-badge-err' : 'svg-badge-warn' }),
          svgEl('text', { x: x + 16, y: y + boxH - 8, 'text-anchor': 'middle', class: hasErr ? 'svg-badge-err-text' : 'svg-badge-warn-text' }, '!'),
          svgEl('text', { x: x + 24, y: y + boxH - 8, class: hasErr ? 'svg-badge-err-text' : 'svg-badge-warn-text' }, alertText),
        );
      } else {
        g.append(svgEl('text', { x: x + 11, y: y + boxH - 8, class: 'svg-micro-muted' }, compactCardTag(pillarId, rec, plan)));
      }
    }
    return g;
  };

  /**
   * Draws an informative mirrored standby service card inside the secondary region container.
   * Clicking selects `resilience` or the pillar's primary control explanation cleanly.
   * @param {SvgNodeId} glyphId
   * @param {string} title
   * @param {string} product
   * @param {string} meta
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} boxH
   * @returns {SVGGElement}
   */
  const drawStandbyCard = (glyphId, title, product, meta, x, y, w, boxH) => {
    const g = svgEl('g', { class: `svg-node ${TONES[glyphId] ?? 'tone-dest'}` });
    const lines = wrapLines(product, Math.max(13, Math.floor((w - 48) / 6.9)), 2);
    g.append(
      svgEl('rect', { x, y, width: w, height: boxH, rx: 6, class: 'svg-mirror-box' }),
      svgEl('text', { x: x + 10, y: y + 17, class: 'svg-title' }, title),
      drawGcpGlyph(glyphId, x + 10, y + 23, 18),
      textLines(x + 34, lines.length > 1 ? y + 32 : y + 36, lines, 12.5, 'svg-label'),
      svgEl('text', { x: x + 10, y: y + boxH - 7, class: 'svg-micro-muted' }, clipText(meta, Math.floor((w - 22) / 5.7))),
    );
    return /** @type {SVGGElement} */ (g);
  };

  /**
   * Draws a clickable resilience topology / discrete Global Edge service row (`data-node="resilience"`).
   * Single-region draws a compact Availability Topology card; multi-region splits 1 GCP service per box
   * connected left-to-right with arrows (`[Cloud Armor] -> [Global External ALB] -> ...`).
   * @param {Plan} plan
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} boxH
   * @param {{ compact?: boolean }} [opts]
   * @returns {SVGGElement}
   */
  const drawEdgeOrTopologyBand = (plan, x, y, w, boxH, opts = {}) => {
    const rec = plan.pillars.resilience;
    const r = plan.resilience;
    const spec = edgeRouterBoxes(plan);
    const aria = `Topology and Availability: ${spec.compactTitle}. Verified SLA: ${r.verifiedSla}`;
    const g = makeNodeGroup('resilience', aria, rec.verdict === 'defer' ? 'is-defer' : 'is-recommended');
    g.append(svgEl('title', undefined, aria));

    if (opts.compact) {
      g.append(svgEl('rect', { x, y, width: w, height: boxH, rx: 6, class: 'svg-box' }), leftAccentBar(x, y, boxH, 4.5));
      const compactTitle = plan.multiRegionActive ? clipText(spec.compactTitle, 34) : r.criticality === 'tier3' ? 'Single-region dev' : 'Single-region multi-zone';
      g.append(
        drawGcpGlyph('resilience', x + 11, y + 12, 20),
        svgEl('text', { x: x + 39, y: y + 21, class: 'svg-title' }, plan.multiRegionActive ? 'Global Edge & Failover' : 'Availability Topology'),
        svgEl('text', { x: x + 39, y: y + 36, class: 'svg-label' }, compactTitle),
        svgEl('text', { x: x + 11, y: y + boxH - 11, class: 'svg-micro-muted' }, `${r.rpoTarget} · ${r.rtoTarget} · ${compactCardTag('resilience', rec, plan)}`),
      );
      return g;
    }

    // Multi-region discrete GCP service boxes (1 component per box, connected left -> right)
    const boxes = spec.boxes;
    const gap = boxes.length === 2 ? 18 : 14;
    const boxWidths =
      boxes.length === 2
        ? [226, w - 226 - gap]
        : [162, 206, w - 162 - 206 - 2 * gap];
    let curX = x;
    boxes.forEach((b, idx) => {
      const bw = boxWidths[idx] ?? 220;
      const pw = b.pill ? Math.round(b.pill.length * 5.8 + 14) : 0;
      const titleMaxC = Math.max(12, Math.floor((bw - 49 - (pw ? pw + 10 : 0)) / 7.2));
      g.append(
        svgEl('rect', { x: curX, y, width: bw, height: boxH, rx: 6, class: 'svg-box' }),
        leftAccentBar(curX, y, boxH, 4.5),
        drawGcpGlyph(b.glyph, curX + 11, y + Math.round((boxH - 22) / 2), 22),
        svgEl('text', { x: curX + 41, y: y + 23, class: 'svg-title' }, clipText(b.name, titleMaxC)),
        svgEl('text', { x: curX + 41, y: y + 40, class: 'svg-sub' }, clipText(b.sub, Math.floor((bw - 50) / 5.9))),
      );
      if (b.pill) {
        const cls = b.warn ? 'svg-badge-warn' : 'svg-badge-info';
        const tCls = b.warn ? 'svg-badge-warn-text' : 'svg-badge-info-text';
        g.append(
          svgEl('rect', { x: curX + bw - pw - 8, y: y + 8, width: pw, height: 16, rx: 8, class: cls }),
          svgEl('text', { x: curX + bw - pw / 2 - 8, y: y + 19, 'text-anchor': 'middle', class: tCls }, b.pill),
        );
      }
      if (idx < boxes.length - 1) {
        const midY = y + Math.round(boxH / 2);
        g.append(
          svgEl('path', {
            d: `M ${curX + bw} ${midY} L ${curX + bw + gap - 2} ${midY}`,
            class: 'svg-wire-flow',
            'marker-end': 'url(#arrow-primary)',
          }),
        );
      }
      curX += bw + gap;
    });
    return g;
  };

  /**
   * Draws a destination Google Cloud / external service card with Allowed / Screened / Judged cover dots.
   * @param {Destination} dest
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} rowH
   * @returns {SVGGElement}
   */
  const drawDestNode = (dest, x, y, w, rowH) => {
    const id = DEST_NODES[dest.kind];
    const spoken = /** @type {const} */ (['allowed', 'screened', 'judged'])
      .filter((k) => dest.covers[k].mark !== 'na')
      .map((k) => `${COVER_NAMES[k].head}: ${MARK_WORDS[dest.covers[k].mark]}`);
    const aria = `${dest.label}. ${spoken.join(', ')}`;
    const g = makeNodeGroup(id, aria, 'is-dest');
    g.append(
      svgEl('title', undefined, aria),
      svgEl('rect', { x, y, width: w, height: rowH, rx: 6, class: 'svg-box' }),
      leftAccentBar(x, y, rowH, 4),
    );
    const gSize = rowH < 42 ? 16 : 18;
    g.append(drawGcpGlyph(id, x + 8, Math.round(y + (rowH - gSize) / 2), gSize));

    const labelX = x + 8 + gSize + 6;
    const maxC = Math.max(10, Math.floor((w - (8 + gSize + 6 + 68)) / 6.5));
    const labelLines = wrapLines(dest.label, maxC, rowH < 44 ? 1 : 2);
    const labelY = labelLines.length > 1 ? y + Math.round(rowH / 2 - 4) : Math.round(y + rowH / 2 + 4);
    g.append(textLines(labelX, labelY, labelLines, 14, 'svg-label'));

    const cols = [x + w - 58, x + w - 36, x + w - 14];
    const cy = Math.round(y + rowH / 2);
    g.append(
      drawCoverMark(cols[0] ?? x + w - 58, cy, dest.covers.allowed.mark, `Allowed: ${MARK_WORDS[dest.covers.allowed.mark]}. ${dest.covers.allowed.text}`),
      drawCoverMark(cols[1] ?? x + w - 36, cy, dest.covers.screened.mark, `Screened: ${MARK_WORDS[dest.covers.screened.mark]}. ${dest.covers.screened.text}`),
      drawCoverMark(cols[2] ?? x + w - 14, cy, dest.covers.judged.mark, `Judged: ${MARK_WORDS[dest.covers.judged.mark]}. ${dest.covers.judged.text}`),
    );
    return g;
  };

  /**
   * Renders the single-region desktop (960x500) Google Cloud Reference Architecture.
   * No fake "HA and DR" card; shows single-region zone + global Control & Observability band.
   * @param {Plan} plan
   * @param {Check[]} checks
   */
  const renderSingleDesktop = (plan, checks) => {
    svg.setAttribute('viewBox', '0 0 960 500');
    const style = svgEl('style', { 'data-svg-styles': '' }, SVG_CSS);
    svg.replaceChildren(style, renderDefs(), svgEl('rect', { x: 0, y: 0, width: 960, height: 500, class: 'svg-bg' }));

    const inGcp = plan.inputs.host !== 'other';
    const fwShort = capitalize(FRAMEWORK_SHORT[plan.inputs.framework]);
    const hostLabel = inGcp ? hostShort(plan.inputs.host) : 'Outside Google Cloud';

    svg.setAttribute('data-export-title', `Google Cloud Reference Architecture · ${fwShort} on ${hostLabel} (${plan.inputs.region})`);
    svg.setAttribute(
      'data-export-subtitle',
      `${CRITICALITY_SHORT[plan.inputs.criticality]} · Blueprint ${plan.resilience.rpoTarget} / ${plan.resilience.rtoTarget} (non-SLA) · ${compactCardTag('resilience', plan.pillars.resilience, plan)} · Checked ${CHECKED_ON}`,
    );

    // 1. Client zone
    svg.append(
      svgEl('rect', { x: 6, y: 10, width: 112, height: 438, rx: 8, class: 'svg-ext-zone' }),
      svgEl('text', { x: 13, y: 26, class: 'svg-zone-title' }, 'CLIENT'),
    );

    // 2. Google Cloud outer zone
    svg.append(
      svgEl('rect', { x: 138, y: 10, width: 594, height: 438, rx: 8, class: 'svg-gcp-zone' }),
      svgEl('path', { d: 'M 138 34 L 138 18 Q 138 10 146 10 L 724 10 Q 732 10 732 18 L 732 34 Z', class: 'svg-gcp-header' }),
      svgEl('circle', { cx: 150, cy: 22, r: 2.3, fill: '#ea4335' }),
      svgEl('circle', { cx: 156.5, cy: 22, r: 2.3, fill: '#fbbc04' }),
      svgEl('circle', { cx: 163, cy: 22, r: 2.3, fill: '#34a853' }),
      svgEl('circle', { cx: 169.5, cy: 22, r: 2.3, fill: '#ffffff' }),
      svgEl('text', { x: 178, y: 26, class: 'svg-gcp-header-text' }, inGcp ? 'Google Cloud' : 'Google Cloud Control Boundary'),
      svgEl('text', { x: 722, y: 26, 'text-anchor': 'end', class: 'svg-gcp-header-meta' }, clipText(`Project: ${plan.inputs.project} · ${plan.inputs.region}`, 46)),
    );

    // Regional zone enclosing request-path services (Gateway, Identity, Guardrails, Compute, Tools, Catalog)
    svg.append(
      svgEl('rect', { x: 144, y: 39, width: 582, height: 298, rx: 6, class: 'svg-project-zone' }),
      svgEl('text', { x: 152, y: 52, class: 'svg-zone-title' }, clipText(plan.inputs.vpcsc ? `VPC SERVICE CONTROLS · REGION ${plan.inputs.region.toUpperCase()}` : `REGION · ${plan.inputs.region.toUpperCase()}`, 60)),
    );

    if (!inGcp) {
      svg.append(
        svgEl('rect', { x: 146, y: 174, width: 194, height: 156, rx: 6, class: 'svg-ext-zone' }),
        svgEl('text', { x: 152, y: 186, class: 'svg-zone-title' }, 'EXTERNAL'),
      );
    }

    // 3. Destinations zone
    svg.append(
      svgEl('rect', { x: 740, y: 10, width: 214, height: 438, rx: 8, class: 'svg-ext-zone' }),
      svgEl('text', { x: 748, y: 26, class: 'svg-zone-title' }, 'DESTINATIONS'),
      svgEl('text', { x: 890, y: 26, 'text-anchor': 'middle', class: 'svg-micro-muted' }, 'A'),
      svgEl('text', { x: 912, y: 26, 'text-anchor': 'middle', class: 'svg-micro-muted' }, 'S'),
      svgEl('text', { x: 934, y: 26, 'text-anchor': 'middle', class: 'svg-micro-muted' }, 'J'),
      svgEl('line', { x1: 746, y1: 34, x2: 948, y2: 34, stroke: 'var(--line)', 'stroke-width': 1 }),
    );

    // Caller card
    const callerLabel = CALLER_WORDS[plan.inputs.callers].node;
    const callerG = makeNodeGroup('caller', `Caller: ${callerLabel}`, 'is-plain');
    callerG.append(
      svgEl('title', undefined, `Caller: ${callerLabel}`),
      svgEl('rect', { x: 11, y: 140, width: 102, height: 114, rx: 6, class: 'svg-box' }),
      leftAccentBar(11, 140, 114, 4),
      drawGcpGlyph('caller', 51, 150, 22),
      svgEl('text', { x: 62, y: 187, 'text-anchor': 'middle', class: 'svg-title' }, 'Caller'),
      textLines(62, 205, wrapLines(callerLabel, 15, 3), 14, 'svg-sub'),
    );
    for (const t of Array.from(callerG.querySelectorAll('.svg-sub'))) t.setAttribute('text-anchor', 'middle');
    svg.append(callerG);

    // Live-only traffic key
    svg.append(
      svgEl(
        'g',
        { 'data-live-only': 'true' },
        svgEl('text', { x: 13, y: 374, class: 'svg-zone-title' }, 'TRAFFIC KEY'),
        svgEl('path', { d: 'M 13 390 L 34 390', class: 'svg-wire-flow', 'marker-end': 'url(#arrow-primary)' }),
        svgEl('text', { x: 40, y: 394, class: 'svg-micro-muted' }, 'Request flow'),
        svgEl('path', { d: 'M 13 410 L 34 410', class: 'svg-wire-control', 'marker-end': 'url(#arrow-control)' }),
        svgEl('text', { x: 40, y: 414, class: 'svg-micro-muted' }, 'Control & logs'),
        svgEl('path', { d: 'M 13 430 L 34 430', class: 'svg-wire-gap', 'marker-end': 'url(#arrow-gap)' }),
        svgEl('text', { x: 40, y: 434, class: 'svg-micro-muted' }, 'Gap / deferred'),
      ),
    );

    // Regional request-path cards + Global / Control & Observability band (y=346..438)
    svg.append(
      drawPillarBox('gateway', plan.pillars.gateway, plan, checks, 150, 58, 186, 110),
      drawPillarBox('identity', plan.pillars.identity, plan, checks, 362, 58, 170, 110),
      drawPillarBox('guardrails', plan.pillars.guardrails, plan, checks, 556, 58, 166, 110),
      drawPillarBox('deploy', plan.pillars.deploy, plan, checks, 150, 192, 186, 134),
      drawPillarBox('tools', plan.pillars.tools, plan, checks, 362, 192, 170, 134),
      drawPillarBox('catalog', plan.pillars.catalog, plan, checks, 556, 192, 166, 134),
      drawEdgeOrTopologyBand(plan, 150, 348, 252, 86, { compact: true }),
      drawPillarBox('observe', plan.pillars.observe, plan, checks, 418, 348, 304, 86),
    );

    // Destinations column
    const dests = plan.destinations.filter((d) => d.kind !== 'platform' && d.kind !== 'blocked');
    const maxDests = Math.max(1, dests.length);
    const gap = 8;
    const availH = 396;
    const rowH = Math.min(72, Math.floor((availH - (maxDests - 1) * gap) / maxDests));
    const startY = 44;
    /** @type {{ nodeId: SvgNodeId, yMid: number }[]} */
    const destTargets = [];
    dests.forEach((dest, i) => {
      const yPos = startY + i * (rowH + gap);
      svg.append(drawDestNode(dest, 748, yPos, 200, rowH));
      destTargets.push({ nodeId: DEST_NODES[dest.kind], yMid: Math.round(yPos + rowH / 2) });
    });

    const gwDeferred = plan.pillars.gateway.verdict === 'defer' || !plan.pillars.gateway.selectedOption.available;
    const guardGap = plan.pillars.guardrails.verdict === 'defer' || !plan.pillars.guardrails.selectedOption.available;
    const toolsDeferred = plan.pillars.tools.verdict === 'defer';
    const idLabel = inGcp && plan.pillars.identity.selectedOption.id.includes('agent-identity') ? 'SPIFFE / IAM' : 'IAM / WIF';

    /** @type {SVGGElement[]} */
    const wires = [
      connector('M 113 197 L 128 197 L 128 113 L 148 113', gwDeferred ? 'gap' : 'flow', ['caller', 'gateway'], {
        pill: { x: 128, y: 155, text: gwDeferred ? 'Direct' : 'HTTPS' },
        step: { x: 128, y: 113, n: 1 },
      }),
      connector('M 336 113 L 360 113', 'flow', ['gateway', 'identity']),
      connector('M 532 113 L 554 113', guardGap ? 'gap' : 'flow', ['identity', 'guardrails'], {
        step: { x: 543, y: 98, n: 2 },
      }),
      connector('M 243 168 L 243 190', 'flow', ['gateway', 'deploy'], {
        pill: { x: 268, y: 180, text: inGcp ? 'Ingress' : 'Boundary' },
        step: { x: 222, y: 180, n: 3 },
      }),
      connector('M 336 259 L 360 259', toolsDeferred ? 'control' : 'flow', ['deploy', 'tools'], {
        step: { x: 348, y: 244, n: 4 },
      }),
      connector('M 532 259 L 554 259', 'control', ['tools', 'catalog']),
      connector('M 447 168 L 447 190', 'control', ['identity', 'tools'], {
        pill: { x: 447, y: 180, text: idLabel },
      }),
      connector('M 639 168 L 639 190', guardGap ? 'gap' : 'control', ['guardrails', 'catalog', 'tools'], {
        pill: { x: 639, y: 180, text: guardGap ? 'Unscreened' : 'Screen' },
      }),
      connector('M 243 326 L 243 346', 'control', ['deploy', 'resilience'], {
        pill: { x: 243, y: 337, text: 'HA / SLA' },
      }),
      connector('M 447 326 L 447 346', 'control', ['deploy', 'observe'], {
        pill: { x: 447, y: 337, text: 'OTLP' },
        step: { x: 477, y: 337, n: 6 },
      }),
    ];

    destTargets.forEach((target, idx) => {
      wires.push(
        connector(`M 722 259 L 734 259 L 734 ${target.yMid} L 746 ${target.yMid}`, 'flow', ['tools', 'catalog', target.nodeId], {
          ...(idx === destTargets.length - 1 ? { step: { x: 734, y: 259, n: 5 } } : {}),
        }),
      );
    });
    wireGroups = wires;
    svg.append(...wires);

    // Live-only footer
    const r = plan.resilience;
    const stack = `${fwShort} on ${hostLabel} (${plan.inputs.region})`;
    svg.append(
      svgEl(
        'g',
        { 'data-live-only': 'true' },
        svgEl('rect', { x: 6, y: 456, width: 948, height: 36, rx: 6, class: 'svg-footer-bg' }),
        svgEl('text', { x: 18, y: 478, class: 'svg-footer-text' }, `${stack} · ${CRITICALITY_SHORT[plan.inputs.criticality]} · ${r.rpoTarget} / ${r.rtoTarget}`),
        svgEl('text', { x: 942, y: 478, 'text-anchor': 'end', class: 'svg-footer-muted' }, `A = Allowed · S = Screened · J = Judged · Checked ${CHECKED_ON}`),
      ),
    );
  };

  /**
   * Renders the dynamically expanded multi-region desktop (1080x620) Google Cloud Reference Architecture.
   * Shows real Global Edge/Failover Tier, Primary Region + Standby Region side-by-side with full service
   * cards, IaC sync, Global IAM UAP + Registry, External Multi-Region State (for Runtime), and OTLP rail.
   * @param {Plan} plan
   * @param {Check[]} checks
   */
  const renderMultiRegionDesktop = (plan, checks) => {
    const W = 1080;
    const H = 620;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const style = svgEl('style', { 'data-svg-styles': '' }, SVG_CSS);
    svg.replaceChildren(style, renderDefs(), svgEl('rect', { x: 0, y: 0, width: W, height: H, class: 'svg-bg' }));

    const inGcp = plan.inputs.host !== 'other';
    const secReg = plan.secondaryRegion ?? 'us-east1';
    const regionDesc = `${plan.inputs.region} + ${secReg}`;
    const fwShort = capitalize(FRAMEWORK_SHORT[plan.inputs.framework]);
    const hostLabel = inGcp ? hostShort(plan.inputs.host) : 'Outside Google Cloud';
    const isCustEng = plan.resilience.haMode === 'customer-engineered';

    svg.setAttribute('data-export-title', `Google Cloud Multi-Region Reference Architecture · ${fwShort} on ${hostLabel} (${regionDesc})`);
    svg.setAttribute(
      'data-export-subtitle',
      `${CRITICALITY_SHORT[plan.inputs.criticality]} · ${isCustEng ? 'Engineered HA/DR' : inGcp ? 'Native HA/DR' : 'Hybrid HA/DR'} · Blueprint ${plan.resilience.rpoTarget} / ${plan.resilience.rtoTarget} (non-SLA) · Checked ${CHECKED_ON}`,
    );

    // 1. Client zone (x=8..118)
    svg.append(
      svgEl('rect', { x: 8, y: 10, width: 110, height: 556, rx: 8, class: 'svg-ext-zone' }),
      svgEl('text', { x: 16, y: 27, class: 'svg-zone-title' }, 'CLIENT'),
    );

    const callerLabel = CALLER_WORDS[plan.inputs.callers].node;
    const callerG = makeNodeGroup('caller', `Caller: ${callerLabel}`, 'is-plain');
    callerG.append(
      svgEl('title', undefined, `Caller: ${callerLabel}`),
      svgEl('rect', { x: 14, y: 170, width: 98, height: 120, rx: 6, class: 'svg-box' }),
      leftAccentBar(14, 170, 120, 4),
      drawGcpGlyph('caller', 52, 182, 22),
      svgEl('text', { x: 63, y: 220, 'text-anchor': 'middle', class: 'svg-title' }, 'Caller'),
      textLines(63, 238, wrapLines(callerLabel, 14, 3), 14, 'svg-sub'),
    );
    for (const t of Array.from(callerG.querySelectorAll('.svg-sub'))) t.setAttribute('text-anchor', 'middle');
    svg.append(callerG);

    svg.append(
      svgEl(
        'g',
        { 'data-live-only': 'true' },
        svgEl('text', { x: 16, y: 486, class: 'svg-zone-title' }, 'TRAFFIC KEY'),
        svgEl('path', { d: 'M 16 504 L 38 504', class: 'svg-wire-flow', 'marker-end': 'url(#arrow-primary)' }),
        svgEl('text', { x: 44, y: 508, class: 'svg-micro-muted' }, 'Primary flow'),
        svgEl('path', { d: 'M 16 525 L 38 525', class: 'svg-wire-control', 'marker-end': 'url(#arrow-control)' }),
        svgEl('text', { x: 44, y: 529, class: 'svg-micro-muted' }, 'Failover / sync'),
        svgEl('path', { d: 'M 16 546 L 38 546', class: 'svg-wire-gap', 'marker-end': 'url(#arrow-gap)' }),
        svgEl('text', { x: 44, y: 550, class: 'svg-micro-muted' }, 'Gap / deferred'),
      ),
    );

    // 2. Google Cloud outer zone (x=136..870, w=734, h=556)
    svg.append(
      svgEl('rect', { x: 136, y: 10, width: 734, height: 556, rx: 8, class: 'svg-gcp-zone' }),
      svgEl('path', { d: 'M 136 34 L 136 18 Q 136 10 144 10 L 862 10 Q 870 10 870 18 L 870 34 Z', class: 'svg-gcp-header' }),
      svgEl('circle', { cx: 148, cy: 22, r: 2.3, fill: '#ea4335' }),
      svgEl('circle', { cx: 154.5, cy: 22, r: 2.3, fill: '#fbbc04' }),
      svgEl('circle', { cx: 161, cy: 22, r: 2.3, fill: '#34a853' }),
      svgEl('circle', { cx: 167.5, cy: 22, r: 2.3, fill: '#ffffff' }),
      svgEl('text', { x: 176, y: 26, class: 'svg-gcp-header-text' }, inGcp ? 'Google Cloud · Multi-Region Topology' : 'Google Cloud Multi-Region Boundary'),
      svgEl('text', { x: 860, y: 26, 'text-anchor': 'end', class: 'svg-gcp-header-meta' }, clipText(`Project: ${plan.inputs.project} · ${regionDesc}${plan.inputs.vpcsc ? ' · VPC-SC' : ''}`, 56)),
    );

    // Global Edge / Failover Tier (y=44..102, clickable data-node="resilience")
    svg.append(drawEdgeOrTopologyBand(plan, 146, 44, 714, 58));

    // Side-by-side Primary + Standby Region containers (y=124..406, h=282) leaving an 18px gutter before Global Band (y=424)
    svg.append(
      svgEl('rect', { x: 146, y: 124, width: 348, height: 282, rx: 7, class: 'svg-project-zone' }),
      svgEl('text', { x: 156, y: 139, class: 'svg-zone-title' }, `PRIMARY REGION · ${plan.inputs.region.toUpperCase()}`),
      svgEl('rect', { x: 512, y: 124, width: 348, height: 282, rx: 7, class: 'svg-standby-zone' }),
      svgEl('text', { x: 522, y: 139, class: 'svg-zone-title' }, `STANDBY REGION · ${secReg.toUpperCase()}`),
    );

    if (!inGcp) {
      svg.append(
        svgEl('rect', { x: 150, y: 226, width: 172, height: 92, rx: 5, class: 'svg-ext-zone' }),
        svgEl('text', { x: 156, y: 237, class: 'svg-zone-title' }, 'EXTERNAL COMPUTE'),
      );
    }

    // Primary Region full interactive GCP cards (clean readable 164px / 328px cards — zero abbreviations!)
    svg.append(
      drawPillarBox('gateway', plan.pillars.gateway, plan, checks, 154, 148, 162, 74),
      drawPillarBox('guardrails', plan.pillars.guardrails, plan, checks, 324, 148, 162, 74),
      drawPillarBox('deploy', plan.pillars.deploy, plan, checks, 154, 240, 162, 74, { subOverride: `Region: ${plan.inputs.region}` }),
      drawPillarBox('identity', plan.pillars.identity, plan, checks, 324, 240, 162, 74),
      drawPillarBox('tools', plan.pillars.tools, plan, checks, 154, 326, 332, 74),
    );

    // Standby Region mirrored GCP cards (complete product names so customer sees full failover setup)
    svg.append(
      drawStandbyCard('gateway', 'Standby Gateway', plan.pillars.gateway.selectedOption.shortName, `Region: ${secReg}`, 520, 148, 162, 74),
      drawStandbyCard('guardrails', 'Standby Guardrails', plan.pillars.guardrails.selectedOption.shortName, `Policy synced to ${secReg}`, 690, 148, 162, 74),
      drawStandbyCard('deploy', 'Standby Compute', `${fwShort} on ${hostLabel}`, `Region: ${secReg}`, 520, 240, 162, 74),
      drawStandbyCard('identity', 'Standby Identity', inGcp && isCustEng ? 'project principalSet:// IAM' : plan.pillars.identity.selectedOption.shortName, 'Regional Auth / Secrets', 690, 240, 162, 74),
      drawStandbyCard('tools', 'Standby Egress & Tools', plan.pillars.tools.selectedOption.shortName, 'Mirrored allowlists & SWP', 520, 326, 332, 74),
    );

    // Bottom Global Control, Registry, Multi-Region State & Observability Band (y=428..556)
    svg.append(
      svgEl('rect', { x: 146, y: 424, width: 714, height: 134, rx: 7, class: 'svg-project-zone' }),
      svgEl('text', { x: 156, y: 439, class: 'svg-zone-title' }, 'GLOBAL / MULTI-REGION CONTROL, STATE & OBSERVABILITY'),
    );

    const regSub = isCustEng ? 'Global UAP + Registry (bound to both gateways)' : plan.pillars.catalog.selectedOption.shortName;
    svg.append(
      drawPillarBox('catalog', plan.pillars.catalog, plan, checks, 156, 448, 228, 100, { titleOverride: 'Global Registry & UAP', subOverride: regSub }),
    );

    // Center card inside global band: discrete durable GCP service box (zero "/" composite labels)
    const stateTitle = isCustEng ? 'Cloud Spanner' : 'Secret Manager';
    const stateProduct = isCustEng ? 'Multi-Region Instance' : 'Multi-Region Replication';
    const stateSub = isCustEng ? 'Engineered DR · durable state' : '99.95% Secrets SLA · Global KMS';
    const stateG = makeNodeGroup('resilience', `${stateTitle}: ${stateProduct}. ${stateSub}`, 'is-recommended');
    stateG.removeAttribute('data-node');
    stateG.append(
      svgEl('rect', { x: 394, y: 448, width: 224, height: 100, rx: 6, class: 'svg-box' }),
      leftAccentBar(394, 448, 100, 4.5),
      svgEl('text', { x: 405, y: 466, class: 'svg-title' }, stateTitle),
      drawGcpGlyph(isCustEng ? 'dest:google' : 'identity', 405, 475, 20),
      textLines(433, 486, wrapLines(stateProduct, 24, 2), 13.5, 'svg-label'),
      svgEl('text', { x: 405, y: 539, class: isCustEng ? 'svg-badge-warn-text' : 'svg-micro-muted' }, stateSub),
    );
    svg.append(stateG);

    svg.append(drawPillarBox('observe', plan.pillars.observe, plan, checks, 628, 448, 224, 100));

    // 3. Destinations zone (x=880..1072, w=192, h=556)
    svg.append(
      svgEl('rect', { x: 880, y: 10, width: 192, height: 556, rx: 8, class: 'svg-ext-zone' }),
      svgEl('text', { x: 888, y: 27, class: 'svg-zone-title' }, 'DESTINATIONS'),
      svgEl('text', { x: 1012, y: 27, 'text-anchor': 'middle', class: 'svg-micro-muted' }, 'A'),
      svgEl('text', { x: 1034, y: 27, 'text-anchor': 'middle', class: 'svg-micro-muted' }, 'S'),
      svgEl('text', { x: 1056, y: 27, 'text-anchor': 'middle', class: 'svg-micro-muted' }, 'J'),
      svgEl('line', { x1: 886, y1: 35, x2: 1066, y2: 35, stroke: 'var(--line)', 'stroke-width': 1 }),
    );

    const dests = plan.destinations.filter((d) => d.kind !== 'platform' && d.kind !== 'blocked');
    const maxDests = Math.max(1, dests.length);
    const gap = 10;
    const availH = 490;
    const rowH = Math.min(80, Math.floor((availH - (maxDests - 1) * gap) / maxDests));
    const startY = 48;
    /** @type {{ nodeId: SvgNodeId, yMid: number }[]} */
    const destTargets = [];
    dests.forEach((dest, i) => {
      const yPos = startY + i * (rowH + gap);
      svg.append(drawDestNode(dest, 888, yPos, 176, rowH));
      destTargets.push({ nodeId: DEST_NODES[dest.kind], yMid: Math.round(yPos + rowH / 2) });
    });

    // Animated & numbered Google Cloud Architecture connectors
    const gwDeferred = plan.pillars.gateway.verdict === 'defer' || !plan.pillars.gateway.selectedOption.available;
    const guardGap = plan.pillars.guardrails.verdict === 'defer' || !plan.pillars.guardrails.selectedOption.available;
    const routingOutX = edgeRouterBoxes(plan).boxes.length === 2 ? 560 : 720;
    const wires = [
      // 1: Caller -> Global Edge Cloud Armor
      connector('M 112 230 L 128 230 L 128 73 L 144 73', gwDeferred ? 'gap' : 'flow', ['caller', 'resilience', 'gateway'], {
        pill: { x: 128, y: 148, text: 'HTTPS' },
        step: { x: 128, y: 73, n: 1 },
      }),
      // 2a: Global Edge Router -> Primary Region Gateway
      connector(`M ${routingOutX} 102 L ${routingOutX} 113 L 235 113 L 235 146`, gwDeferred ? 'gap' : 'flow', ['resilience', 'gateway'], {
        step: { x: 235, y: 113, n: 2 },
      }),
      // Standby failover fan-out: Global Edge Router -> Standby Gateway
      connector(`M ${Math.max(routingOutX, 601)} 102 L ${Math.max(routingOutX, 601)} 113 L 601 113 L 601 146`, 'control', ['resilience', 'deploy'], {
        pill: { x: 648, y: 113, text: 'Failover' },
      }),
      // 3: Gateway -> Guardrails -> Compute
      connector('M 316 185 L 322 185', guardGap ? 'gap' : 'flow', ['gateway', 'guardrails']),
      connector('M 235 222 L 235 238', 'flow', ['gateway', 'deploy'], {
        step: { x: 215, y: 230, n: 3 },
      }),
      // 4: Compute <-> Identity & Tools
      connector('M 316 277 L 322 277', 'control', ['deploy', 'identity']),
      connector('M 235 314 L 235 324', 'flow', ['deploy', 'tools'], {
        step: { x: 215, y: 319, n: 4 },
      }),
      // CI/CD & IaC Policy Sync between Primary & Standby Regions
      connector('M 494 277 L 510 277', 'control', ['deploy', 'gateway'], {
        pill: { x: 502, y: 256, text: 'IaC Sync' },
        bidirectional: true,
      }),
      // Region -> Global UAP/Registry, External State, and OTLP Telemetry
      connector('M 270 400 L 270 446', 'control', ['tools', 'catalog']),
      connector('M 442 400 L 442 446', 'control', ['deploy', 'resilience'], {
        pill: { x: 442, y: 415, text: isCustEng ? 'State Sync' : 'Secrets' },
      }),
      connector('M 686 400 L 686 446', 'control', ['deploy', 'observe'], {
        pill: { x: 740, y: 446, text: 'OTLP' },
        step: { x: 686, y: 432, n: 6 },
      }),
    ];

    // 5: Primary Tools -> Destinations trunk; badge 5 sits cleanly on the last drawn wire at (838, 415) in the 406..424 corridor
    destTargets.forEach((target, idx) => {
      wires.push(
        connector(`M 486 363 L 502 363 L 502 415 L 874 415 L 874 ${target.yMid} L 886 ${target.yMid}`, 'flow', ['tools', 'catalog', target.nodeId], {
          ...(idx === destTargets.length - 1 ? { step: { x: 838, y: 415, n: 5 } } : {}),
        }),
      );
    });
    wireGroups = wires;
    svg.append(...wires);

    // Live-only footer (untruncated)
    const r = plan.resilience;
    svg.append(
      svgEl(
        'g',
        { 'data-live-only': 'true' },
        svgEl('rect', { x: 8, y: 574, width: 1064, height: 36, rx: 6, class: 'svg-footer-bg' }),
        svgEl('text', { x: 20, y: 596, class: 'svg-footer-text' }, `${fwShort} on ${hostLabel} (${regionDesc}) · ${CRITICALITY_SHORT[plan.inputs.criticality]} · ${r.rpoTarget} / ${r.rtoTarget}`),
        svgEl('text', { x: 1060, y: 596, 'text-anchor': 'end', class: 'svg-footer-muted' }, `A = Allowed · S = Screened · J = Judged · Checked ${CHECKED_ON}`),
      ),
    );
  };

  /**
   * Renders the portrait mobile (336x...) Google Cloud Reference Architecture.
   * Shows Global Failover / Edge Tier (no fake HA/DR box) -> Primary + Standby regions -> Control & Destinations.
   * @param {Plan} plan
   * @param {Check[]} checks
   */
  const renderMobile = (plan, checks) => {
    svg.setAttribute('viewBox', '0 0 336 960');
    const style = svgEl('style', { 'data-svg-styles': '' }, SVG_CSS);
    svg.replaceChildren(style, renderDefs(), svgEl('rect', { x: 0, y: 0, width: 336, height: 960, class: 'svg-bg' }));

    const inGcp = plan.inputs.host !== 'other';
    const regionDesc = plan.multiRegionActive && plan.secondaryRegion ? `${plan.inputs.region} + ${plan.secondaryRegion}` : plan.inputs.region;
    const fwShort = capitalize(FRAMEWORK_SHORT[plan.inputs.framework]);
    const hostLabel = inGcp ? hostShort(plan.inputs.host) : 'Outside Google Cloud';
    svg.setAttribute('data-export-title', `Google Cloud Reference Architecture · ${fwShort} on ${hostLabel} (${regionDesc})`);
    svg.setAttribute(
      'data-export-subtitle',
      `${CRITICALITY_SHORT[plan.inputs.criticality]} · Blueprint ${plan.resilience.rpoTarget} / ${plan.resilience.rtoTarget} (non-SLA) · Checked ${CHECKED_ON}`,
    );

    const callerLabel = CALLER_WORDS[plan.inputs.callers].node;
    const callerG = makeNodeGroup('caller', `Caller: ${callerLabel}`, 'is-plain');
    callerG.append(
      svgEl('rect', { x: 8, y: 8, width: 320, height: 48, rx: 6, class: 'svg-box' }),
      leftAccentBar(8, 8, 48, 4),
      drawGcpGlyph('caller', 16, 21, 22),
      svgEl('text', { x: 46, y: 27, class: 'svg-title' }, 'Caller'),
      svgEl('text', { x: 46, y: 44, class: 'svg-sub' }, clipText(callerLabel, 34)),
    );

    const rowGap = 12;
    const hStd = 80;
    const edgeY = 92;
    const edgeH = 62;
    const gwY = edgeY + edgeH + rowGap;
    const deployY = gwY + hStd + rowGap;
    const standbyH = plan.multiRegionActive && plan.secondaryRegion ? 66 : 0;
    const standbyY = deployY + hStd + rowGap;
    const idY = (standbyH ? standbyY + standbyH + rowGap : deployY + hStd + rowGap);
    const guardY = idY + hStd + rowGap;
    const toolsY = guardY + hStd + rowGap;
    const catY = toolsY + hStd + rowGap;
    const obsY = catY + hStd + rowGap;
    const gcpBottom = obsY + hStd + 10;

    svg.append(
      svgEl('rect', { x: 4, y: 66, width: 328, height: gcpBottom - 66, rx: 8, class: 'svg-gcp-zone' }),
      svgEl('path', { d: 'M 4 84 L 4 74 Q 4 66 12 66 L 324 66 Q 332 66 332 74 L 332 84 Z', class: 'svg-gcp-header' }),
      svgEl('text', { x: 12, y: 79, class: 'svg-gcp-header-text' }, clipText(`Google Cloud · ${regionDesc}`, 46)),
    );

    const gwDeferred = plan.pillars.gateway.verdict === 'defer' || !plan.pillars.gateway.selectedOption.available;
    const guardGap = plan.pillars.guardrails.verdict === 'defer' || !plan.pillars.guardrails.selectedOption.available;

    const wires = [
      connector(`M 296 56 L 296 ${edgeY - 2}`, gwDeferred ? 'gap' : 'flow', ['caller', 'resilience'], { step: { x: 296, y: 74, n: 1 } }),
      connector(`M 168 ${edgeY + edgeH} L 168 ${gwY - 2}`, 'flow', ['resilience', 'gateway'], { step: { x: 168, y: edgeY + edgeH + 6, n: 2 } }),
      connector(`M 168 ${gwY + hStd} L 168 ${deployY - 2}`, 'flow', ['gateway', 'deploy'], { step: { x: 168, y: gwY + hStd + 6, n: 3 } }),
      connector(`M 168 ${idY + hStd} L 168 ${guardY - 2}`, guardGap ? 'gap' : 'flow', ['identity', 'guardrails']),
      connector(`M 168 ${guardY + hStd} L 168 ${toolsY - 2}`, 'flow', ['guardrails', 'tools'], { step: { x: 168, y: guardY + hStd + 6, n: 4 } }),
      connector(`M 168 ${toolsY + hStd} L 168 ${catY - 2}`, 'control', ['tools', 'catalog']),
      connector(`M 168 ${catY + hStd} L 168 ${obsY - 2}`, 'control', ['catalog', 'observe']),
    ];

    svg.append(
      callerG,
      drawEdgeOrTopologyBand(plan, 10, edgeY, 316, edgeH, { compact: true }),
      drawPillarBox('gateway', plan.pillars.gateway, plan, checks, 10, gwY, 316, hStd),
      drawPillarBox('deploy', plan.pillars.deploy, plan, checks, 10, deployY, 316, hStd),
    );

    if (standbyH > 0 && plan.secondaryRegion) {
      const isCustEng = plan.resilience.haMode === 'customer-engineered';
      svg.append(
        drawStandbyCard(
          'deploy',
          `Standby Region · ${plan.secondaryRegion}`,
          isCustEng ? 'Mirrored RT + GW + Armor + Spanner/Replay' : `Active-passive / failover in ${plan.secondaryRegion}`,
          isCustEng ? 'Customer-engineered DR (IaC synced)' : 'Native GCP failover',
          10,
          standbyY,
          316,
          standbyH,
        ),
      );
      wires.push(
        connector(`M 168 ${deployY + hStd} L 168 ${standbyY - 2}`, 'control', ['deploy', 'resilience']),
        connector(`M 168 ${standbyY + standbyH} L 168 ${idY - 2}`, 'flow', ['deploy', 'identity']),
      );
    } else {
      wires.push(connector(`M 168 ${deployY + hStd} L 168 ${idY - 2}`, 'flow', ['deploy', 'identity']));
    }

    svg.append(
      drawPillarBox('identity', plan.pillars.identity, plan, checks, 10, idY, 316, hStd),
      drawPillarBox('guardrails', plan.pillars.guardrails, plan, checks, 10, guardY, 316, hStd),
      drawPillarBox('tools', plan.pillars.tools, plan, checks, 10, toolsY, 316, hStd),
      drawPillarBox('catalog', plan.pillars.catalog, plan, checks, 10, catY, 316, hStd),
      drawPillarBox('observe', plan.pillars.observe, plan, checks, 10, obsY, 316, hStd),
    );

    const destTitleY = gcpBottom + 20;
    svg.append(svgEl('text', { x: 10, y: destTitleY, class: 'svg-zone-title' }, 'DESTINATIONS'));
    const destY = destTitleY + 8;
    const dests = plan.destinations.filter((d) => d.kind !== 'platform' && d.kind !== 'blocked');
    const rowH = Math.min(38, Math.floor((148 - Math.max(0, dests.length - 1) * 4) / Math.max(1, dests.length)));
    dests.forEach((dest, i) => {
      svg.append(drawDestNode(dest, 10, destY + i * (rowH + 4), 316, rowH));
    });

    wires.push(connector(`M 168 ${obsY + hStd} L 168 ${destY - 2}`, 'flow', ['tools', 'catalog', ...(dests[0] ? [DEST_NODES[dests[0].kind]] : [])], { step: { x: 168, y: obsY + hStd + 14, n: 5 } }));
    wireGroups = wires;
    svg.append(...wires);

    const footerY = Math.max(destY + dests.length * (rowH + 4) + 10, gcpBottom + 168);
    const totalH = footerY + 38;
    svg.setAttribute('viewBox', `0 0 336 ${totalH}`);
    /** @type {Element | null} */ (svg.querySelector('.svg-bg'))?.setAttribute('height', String(totalH));
    svg.append(
      svgEl('rect', { x: 8, y: footerY, width: 320, height: 28, rx: 6, class: 'svg-footer-bg', 'data-live-only': 'true' }),
      svgEl('text', { x: 16, y: footerY + 18, class: 'svg-footer-muted', 'data-live-only': 'true' }, 'A = Allowed · S = Screened · J = Judged'),
    );
  };

  /** Updates selection, hover, and walk-through emphasis classes on SVG nodes and wires. */
  const paintEmphasis = () => {
    if (!model) return;
    const hop = currentHop();
    const lit = new Set(hop ? hop.nodes : hovered ? [hovered] : []);
    const gap = Boolean(hop && !hop.active);
    svg.classList.toggle('is-walking', hop !== null);
    for (const [id, node] of nodeMap) {
      const selected = model.ui.selected === id;
      const isLit = lit.has(id);
      node.classList.toggle('is-selected', selected);
      node.setAttribute('aria-pressed', String(selected));
      node.classList.toggle('is-lit', isLit);
      node.classList.toggle('is-gap', isLit && gap);
    }

    for (const wg of wireGroups) {
      const wireNodes = (wg.getAttribute('data-wire-nodes') ?? '').split(',').filter(Boolean);
      const kind = wg.getAttribute('data-wire-kind') ?? 'control';
      const activeWire = hop
        ? wireNodes.filter((id) => lit.has(/** @type {SvgNodeId} */ (id))).length >= 2
        : hovered !== null && wireNodes.includes(hovered);
      wg.classList.toggle('is-lit', activeWire);
      const pathEl = wg.querySelector('path');
      if (pathEl) {
        const defaultMarker = kind === 'flow' ? 'url(#arrow-primary)' : kind === 'gap' ? 'url(#arrow-gap)' : 'url(#arrow-control)';
        pathEl.setAttribute('marker-end', activeWire && kind !== 'gap' ? 'url(#arrow-lit)' : defaultMarker);
      }
    }
  };

  const renderSvg = () => {
    if (!model) return;
    nodeMap.clear();
    wireGroups = [];
    if (isMobile) renderMobile(model.now.plan, model.now.checks);
    else if (model.now.plan.multiRegionActive) renderMultiRegionDesktop(model.now.plan, model.now.checks);
    else renderSingleDesktop(model.now.plan, model.now.checks);
    paintEmphasis();
  };

  mobileQuery.addEventListener('change', (event) => {
    isMobile = event.matches;
    renderSvg();
  });

  const el = h(
    'div',
    {
      class: 'stage',
      onclick: (/** @type {MouseEvent} */ event) => {
        if (event.target instanceof Element && event.target.closest('button, a, [role="button"]')) return;
        if (model?.ui.selected) actions.select(null);
      },
    },
    h('header', { class: 'stage-head' }, legend, walk),
    h('div', { class: 'stage-canvas' }, svg),
    caption,
  );

  return {
    el,
    svgEl: () => svg,
    highlight(node) {
      hovered = node;
      paintEmphasis();
    },
    flash(parts) {
      for (const part of parts) {
        for (const id of nodesOf(part)) flash(nodeMap.get(id));
      }
    },
    update(next) {
      model = next;
      renderSvg();

      const hop = currentHop();
      const flow = next.now.plan.flow;
      start.hidden = hop !== null;
      walking.hidden = hop === null;
      play.hidden = reducedMotion();
      if (hop === null && playing) stopPlay();
      if (hop && next.ui.hop !== null) {
        const index = Math.min(next.ui.hop, flow.length - 1);
        setText(count, `${index + 1} of ${flow.length}`);
        back.disabled = index === 0;
        forward.disabled = index === flow.length - 1;
        caption.classList.remove('is-hint');
        caption.classList.toggle('is-gap', !hop.active);
        captionGap.hidden = hop.active;
        setText(captionTitle, `${hop.title}.`);
        setText(captionText, hop.text);
        captionSource.hidden = hop.sources.length === 0;
      } else {
        caption.classList.add('is-hint');
        caption.classList.remove('is-gap');
        captionGap.hidden = true;
        setText(captionTitle, '');
        setText(
          captionText,
          'Click any layer or destination to inspect #1/#2/#3 options and Why/When/When Not. Follow a request walks every hop.',
        );
        captionSource.hidden = true;
      }
    },
  };
}
