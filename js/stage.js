// @ts-check
/**
 * Live Pan & Zoom Google Cloud Architecture Center SVG Stage (`js/stage.js`).
 * - Pure declarative SVG (zero `<foreignObject>`), generous zero-clip typography.
 * - Zero Ghost Boxes: any service not deployed or bypassed is omitted and wires route cleanly across open space.
 * - Explicit Federated (SPIFFE / OIDC secretless) vs Brokered (Auth Manager / Secret Manager / HashiCorp Vault) flows.
 * - Interactive `- | Fit | 100% | +` zoom bar, drag pan, Ctrl/Cmd+wheel zoom, and Present Mode exit chip.
 */
import { h, icon, setIcon, setText } from './dom.js';
import {
  CALLER_WORDS,
  COVER_NAMES,
  CRITICALITY_SHORT,
  DEST_NODES,
  FRAMEWORK_SHORT,
  MARK_WORDS,
  PILLAR_IDS,
  PILLAR_NAMES,
  capitalize,
  hostShort,
  pillarOfComponent,
} from './names.js';
import { CHECKED_ON } from './sources.js';

/**
 * @typedef {import('./types.js').Actions} Actions
 * @typedef {import('./types.js').ComponentId} ComponentId
 * @typedef {import('./types.js').Destination} Destination
 * @typedef {import('./types.js').Inputs} Inputs
 * @typedef {import('./types.js').Mark} Mark
 * @typedef {import('./types.js').Model} Model
 * @typedef {import('./types.js').PillarId} PillarId
 * @typedef {import('./types.js').Plan} Plan
 * @typedef {import('./types.js').View} View
 * @typedef {View & {
 *   highlight: (node: ComponentId | PillarId | null) => void,
 *   flash: (nodes: (ComponentId | string)[]) => void,
 *   svgEl: () => SVGSVGElement,
 *   setZoom: (zoom: number) => void,
 *   zoomFit: () => number,
 *   zoomReset: () => void,
 * }} StageView
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Category tone CSS classes mapped by PillarId. @type {Record<PillarId, string>} */
const PILLAR_TONE = {
  deploy: 'tone-deploy',
  model: 'tone-model',
  identity: 'tone-identity',
  secrets: 'tone-secrets',
  gateway: 'tone-gateway',
  guardrails: 'tone-guardrails',
  memory: 'tone-memory',
  tools: 'tone-tools',
  eval: 'tone-eval',
  resilience: 'tone-resilience',
};

/** Self-contained SVG styles using theme CSS variables resolved at export time. */
const SVG_CSS = `
  .tone-deploy { --tone: var(--tone-deploy); --tone-bg: var(--tone-deploy-bg); }
  .tone-model { --tone: var(--tone-model); --tone-bg: var(--tone-model-bg); }
  .tone-identity { --tone: var(--tone-identity); --tone-bg: var(--tone-identity-bg); }
  .tone-secrets { --tone: var(--tone-secrets); --tone-bg: var(--tone-secrets-bg); }
  .tone-gateway { --tone: var(--tone-gateway); --tone-bg: var(--tone-gateway-bg); }
  .tone-guardrails { --tone: var(--tone-guardrails); --tone-bg: var(--tone-guardrails-bg); }
  .tone-memory { --tone: var(--tone-memory); --tone-bg: var(--tone-memory-bg); }
  .tone-tools { --tone: var(--tone-tools); --tone-bg: var(--tone-tools-bg); }
  .tone-eval { --tone: var(--tone-eval); --tone-bg: var(--tone-eval-bg); }
  .tone-resilience { --tone: var(--tone-resilience); --tone-bg: var(--tone-resilience-bg); }
  .tone-dest { --tone: var(--tone-dest); --tone-bg: var(--tone-dest-bg); }

  .svg-bg { fill: var(--surface); }
  .svg-gcp-zone { fill: var(--gcp-zone-bg); stroke: var(--gcp-zone-border); stroke-width: 1.5; }
  .svg-gcp-header { fill: var(--gcp-blue); }
  .svg-gcp-header-text { font: 600 13px/1.2 var(--font); fill: var(--gcp-blue-ink); letter-spacing: 0.02em; }
  .svg-gcp-header-meta { font: 500 11.5px/1.2 var(--font); fill: var(--gcp-blue-ink); opacity: 0.92; }
  .svg-project-zone { fill: var(--gcp-project-bg); stroke: var(--gcp-zone-border); stroke-width: 1.25; stroke-dasharray: 5 4; }
  .svg-plane-zone { fill: var(--gcp-project-bg); stroke: var(--gcp-zone-border); stroke-width: 1.3; }
  .svg-plane-kicker { font: 600 10.5px/1.2 var(--font); fill: var(--text-2); letter-spacing: 0.06em; }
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
  .svg-step-badge { fill: var(--gcp-blue); stroke: var(--surface); stroke-width: 1.4; }
  .svg-step-badge-text { font: 700 10px/1 var(--font); fill: var(--gcp-blue-ink); }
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
  .svg-node.is-byo .svg-box { fill: var(--surface); stroke: var(--warn); stroke-dasharray: 4 3; }
  .svg-node.is-selected .svg-box { stroke: var(--accent); stroke-width: 3; }
  .svg-node.is-lit .svg-box { stroke: var(--accent); stroke-width: 2.8; }
  .svg-node.is-gap .svg-box { stroke: var(--gcp-red); stroke-width: 2.8; }
  .svg-node:focus-visible .svg-box { stroke: var(--focus); stroke-width: 3.2; }

  .svg-glyph-bg { fill: var(--tone-bg, var(--surface-2)); stroke: var(--tone, var(--line-strong)); stroke-width: 1; }
  .svg-glyph-stroke { fill: none; stroke: var(--tone, var(--text)); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
  .svg-glyph-fill { fill: var(--tone, var(--text)); }
  .svg-node.is-defer .svg-glyph-bg { fill: var(--surface-2); stroke: var(--line-strong); }
  .svg-node.is-defer .svg-glyph-stroke { stroke: var(--text-2); }
  .svg-node.is-defer .svg-glyph-fill { fill: var(--text-2); }
  .svg-node.is-unavailable .svg-glyph-bg { fill: var(--error-bg); stroke: var(--error); }
  .svg-node.is-unavailable .svg-glyph-stroke { stroke: var(--error); }
  .svg-node.is-unavailable .svg-glyph-fill { fill: var(--error); }

  .svg-title { font: 600 13px/1.2 var(--font); fill: var(--text); }
  .svg-label { font: 500 12.5px/1.25 var(--font); fill: var(--text); }
  .svg-sub { font: 400 11.5px/1.25 var(--font); fill: var(--text-2); }
  .svg-micro { font: 600 10.5px/1.2 var(--font); fill: var(--text); }
  .svg-micro-muted { font: 500 10.5px/1.2 var(--font); fill: var(--text-2); }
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
  .svg-footer-text { font: 500 12px/1.2 var(--font); fill: var(--text); }
  .svg-footer-muted { font: 400 11.5px/1.2 var(--font); fill: var(--text-2); }
  .is-walking .svg-node:not(.is-lit) { opacity: 0.34; }
  .is-walking .svg-wire-group:not(.is-lit) { opacity: 0.22; }

  @media (prefers-reduced-motion: reduce) {
    .svg-wire-flow, .svg-wire-control, .svg-wire-gap,
    .svg-wire-group.is-lit .svg-wire-flow,
    .svg-wire-group.is-lit .svg-wire-control { animation: none; stroke-dasharray: none; }
  }
`;

/**
 * @param {string} tag
 * @param {Record<string, string | number | undefined>} [attrs]
 * @param {...(Node | string | number)} children
 */
function svgEl(tag, attrs, ...children) {
  const el = document.createElementNS(SVG_NS, tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined) el.setAttribute(k, String(v));
    }
  }
  for (const child of children) el.append(child instanceof Node ? child : String(child));
  return el;
}

/**
 * Word-wraps `text` cleanly into up to `maxLines` lines fitting `maxChars`.
 * @param {string} text
 * @param {number} maxChars
 * @param {number} maxLines
 * @returns {string[]}
 */
function wrapLines(text, maxChars, maxLines) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  /** @type {string[]} */
  const lines = [];
  let current = '';
  for (let i = 0; i < words.length; i++) {
    const word = words[i] ?? '';
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxChars) {
      current = next;
    } else if (lines.length + 1 < maxLines) {
      if (current) lines.push(current);
      current = word;
    } else {
      const rem = [current, ...words.slice(i)].filter(Boolean).join(' ');
      current = rem.length <= maxChars ? rem : `${rem.slice(0, Math.max(4, maxChars - 3)).trimEnd()}...`;
      break;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * @param {number} x
 * @param {number} y
 * @param {string[]} lines
 * @param {number} lineHeight
 * @param {string} cls
 */
function textLines(x, y, lines, lineHeight, cls) {
  const text = svgEl('text', { x, y, class: cls });
  lines.forEach((line, index) => {
    text.append(svgEl('tspan', { x, dy: index === 0 ? 0 : lineHeight }, line));
  });
  return text;
}

/**
 * @param {string} text
 * @param {number} maxChars
 */
function clipText(text, maxChars) {
  return text.length <= maxChars ? text : `${text.slice(0, Math.max(4, maxChars - 3)).trimEnd()}...`;
}

/**
 * @param {number} x
 * @param {number} y
 * @param {number} hBox
 * @param {number} [barW]
 */
function leftAccentBar(x, y, hBox, barW = 4.5) {
  const r = 6;
  const d = `M ${x + barW} ${y} L ${x + r} ${y} Q ${x} ${y} ${x} ${y + r} L ${x} ${y + hBox - r} Q ${x} ${y + hBox} ${x + r} ${y + hBox} L ${x + barW} ${y + hBox} Z`;
  return svgEl('path', { d, class: 'svg-accent-bar' });
}

/**
 * Draws a Google Cloud Architecture product icon badge inside a rounded frame.
 * @param {PillarId | ComponentId | 'dest'} kind
 * @param {number} x
 * @param {number} y
 * @param {number} [size]
 */
function drawGcpGlyph(kind, x, y, size = 20) {
  const s = size / 20;
  const g = svgEl('g', { transform: `translate(${x}, ${y}) scale(${s})`, 'aria-hidden': 'true' });
  g.append(svgEl('rect', { x: 0, y: 0, width: 20, height: 20, rx: 4.5, class: 'svg-glyph-bg' }));

  if (kind === 'gateway' || kind === 'gateway-in' || kind === 'gateway-out' || kind === 'apigee-edge' || kind === 'global-alb' || kind === 'log-router-pubsub') {
    g.append(
      svgEl('path', { d: 'M 4.5 7 H 15 M 12.2 4.5 L 15 7 L 12.2 9.5', class: 'svg-glyph-stroke' }),
      svgEl('path', { d: 'M 15.5 13 H 5 M 7.8 10.5 L 5 13 L 7.8 15.5', class: 'svg-glyph-stroke' }),
    );
  } else if (kind === 'deploy' || kind === 'compute' || kind === 'cloudrun-facade') {
    g.append(
      svgEl('path', { d: 'M 10 3.2 L 15.8 6.5 V 13.5 L 10 16.8 L 4.2 13.5 V 6.5 Z', class: 'svg-glyph-stroke' }),
      svgEl('circle', { cx: 10, cy: 10, r: 2.3, class: 'svg-glyph-fill' }),
    );
  } else if (kind === 'resilience' || kind === 'gke-mcg' || kind === 'dest:a2a') {
    g.append(
      svgEl('circle', { cx: 6.5, cy: 10, r: 2.4, class: 'svg-glyph-stroke' }),
      svgEl('circle', { cx: 13.5, cy: 10, r: 2.4, class: 'svg-glyph-stroke' }),
      svgEl('path', { d: 'M 8.4 6.6 Q 10 4.5 11.6 6.6 M 11.6 13.4 Q 10 15.5 8.4 13.4', class: 'svg-glyph-stroke' }),
    );
  } else if (kind === 'identity' || kind === 'idp-byo' || kind === 'auth-manager' || kind === 'secret-manager' || kind === 'hashicorp-vault' || kind === 'secrets') {
    g.append(
      svgEl('circle', { cx: 7, cy: 10, r: 2.7, class: 'svg-glyph-stroke' }),
      svgEl('path', { d: 'M 9.8 10 H 16.2 V 12.6 M 13.6 10 V 12', class: 'svg-glyph-stroke' }),
    );
  } else if (kind === 'kms-ekm') {
    g.append(
      svgEl('rect', { x: 5.5, y: 9, width: 9, height: 7, rx: 1.5, class: 'svg-glyph-stroke' }),
      svgEl('path', { d: 'M 7.5 9 V 6.8 A 2.5 2.5 0 0 1 12.5 6.8 V 9', class: 'svg-glyph-stroke' }),
    );
  } else if (kind === 'guardrails' || kind === 'model-armor' || kind === 'semantic-gov' || kind === 'cloud-armor' || kind === 'access-uap') {
    g.append(
      svgEl('path', { d: 'M 10 3.3 L 15.5 5.4 V 10 C 15.5 13.4 13.1 15.7 10 16.9 C 6.9 15.7 4.5 13.4 4.5 10 V 5.4 Z', class: 'svg-glyph-stroke' }),
      svgEl('path', { d: 'M 7.5 10.2 L 9.3 12 L 12.8 8.3', class: 'svg-glyph-stroke' }),
    );
  } else if (kind === 'memory' || kind === 'sessions' || kind === 'memory-bank' || kind === 'spanner-dr') {
    g.append(
      svgEl('ellipse', { cx: 10, cy: 6.2, rx: 5.2, ry: 2.2, class: 'svg-glyph-stroke' }),
      svgEl('path', { d: 'M 4.8 6.2 V 13.8 C 4.8 15 7.1 16 10 16 C 12.9 16 15.2 15 15.2 13.8 V 6.2 M 4.8 10 C 4.8 11.2 7.1 12.2 10 12.2 C 12.9 12.2 15.2 11.2 15.2 10', class: 'svg-glyph-stroke' }),
    );
  } else if (kind === 'rag-grounding') {
    g.append(
      svgEl('circle', { cx: 8.6, cy: 8.6, r: 4.1, class: 'svg-glyph-stroke' }),
      svgEl('path', { d: 'M 11.7 11.7 L 15.8 15.8', class: 'svg-glyph-stroke' }),
      svgEl('circle', { cx: 14.5, cy: 5.2, r: 1.3, class: 'svg-glyph-fill' }),
    );
  } else if (kind === 'tools' || kind === 'tools-mcp' || kind === 'sandbox-exec') {
    g.append(
      svgEl('rect', { x: 6.5, y: 6.5, width: 7, height: 7, rx: 1.5, class: 'svg-glyph-stroke' }),
      svgEl('path', { d: 'M 10 3.5 V 6.5 M 10 13.5 V 16.5 M 3.5 10 H 6.5 M 13.5 10 H 16.5', class: 'svg-glyph-stroke' }),
    );
  } else if (kind === 'catalog') {
    g.append(
      svgEl('rect', { x: 4.5, y: 4.5, width: 4.5, height: 4.5, rx: 1, class: 'svg-glyph-stroke' }),
      svgEl('rect', { x: 11, y: 4.5, width: 4.5, height: 4.5, rx: 1, class: 'svg-glyph-stroke' }),
      svgEl('rect', { x: 4.5, y: 11, width: 4.5, height: 4.5, rx: 1, class: 'svg-glyph-stroke' }),
      svgEl('rect', { x: 11, y: 11, width: 4.5, height: 4.5, rx: 1, class: 'svg-glyph-fill' }),
    );
  } else if (kind === 'eval' || kind === 'eval-engine' || kind === 'cloud-trace-log' || kind === 'external-siem') {
    g.append(svgEl('path', { d: 'M 3.5 11 H 6.4 L 8.5 5.4 L 11.4 14.6 L 13.4 9.5 H 16.5', class: 'svg-glyph-stroke' }));
  } else if (kind === 'caller') {
    g.append(
      svgEl('circle', { cx: 10, cy: 7.2, r: 2.5, class: 'svg-glyph-stroke' }),
      svgEl('path', { d: 'M 5.2 15.5 C 5.2 12.8 7.3 11.5 10 11.5 C 12.7 11.5 14.8 12.8 14.8 15.5', class: 'svg-glyph-stroke' }),
    );
  } else if (kind === 'model' || kind === 'model-endpoint') {
    g.append(svgEl('path', { d: 'M 10 3.6 L 11.6 8.4 L 16.4 10 L 11.6 11.6 L 10 16.4 L 8.4 11.6 L 3.6 10 L 8.4 8.4 Z', class: 'svg-glyph-stroke' }));
  } else if (kind === 'dest:api') {
    g.append(
      svgEl('circle', { cx: 10, cy: 10, r: 5.5, class: 'svg-glyph-stroke' }),
      svgEl('path', { d: 'M 4.5 10 H 15.5 M 10 4.5 C 11.8 7 11.8 13 10 15.5 C 8.2 13 8.2 7 10 4.5', class: 'svg-glyph-stroke' }),
    );
  } else {
    g.append(
      svgEl('rect', { x: 4.5, y: 5, width: 11, height: 3.5, rx: 1, class: 'svg-glyph-stroke' }),
      svgEl('rect', { x: 4.5, y: 11.5, width: 11, height: 3.5, rx: 1, class: 'svg-glyph-stroke' }),
    );
  }
  return g;
}

/**
 * @param {number} cx
 * @param {number} cy
 * @param {Mark} mark
 * @param {string} titleText
 */
function drawCoverMark(cx, cy, mark, titleText) {
  const g = svgEl('g', undefined, svgEl('title', undefined, titleText));
  if (mark === 'yes') {
    g.append(svgEl('circle', { cx, cy, r: 5.4, class: 'svg-cover-yes' }));
  } else if (mark === 'partly') {
    g.append(
      svgEl('circle', { cx, cy, r: 5.4, class: 'svg-cover-no' }),
      svgEl('path', { d: `M ${cx} ${cy - 5.4} A 5.4 5.4 0 0 0 ${cx} ${cy + 5.4} Z`, class: 'svg-cover-partly' }),
    );
  } else if (mark === 'no') {
    g.append(svgEl('circle', { cx, cy, r: 5.2, class: 'svg-cover-no' }));
  } else {
    g.append(svgEl('circle', { cx, cy, r: 1.9, class: 'svg-cover-na' }));
  }
  return g;
}

/** Arrow markers and deferred hatch pattern. */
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
 * Orthogonal connector with semantic marker, step badge, and protocol pill.
 * @param {string} d
 * @param {'flow'|'control'|'gap'} kind
 * @param {ComponentId[]} nodes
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
    const pw = Math.max(36, Math.round(opts.pill.text.length * 6.4 + 12));
    const ph = 15;
    g.append(
      svgEl('rect', { x: Math.round(opts.pill.x - pw / 2), y: Math.round(opts.pill.y - ph / 2), width: pw, height: ph, rx: 4, class: 'svg-wire-pill-bg' }),
      svgEl('text', { x: opts.pill.x, y: opts.pill.y + 3.5, 'text-anchor': 'middle', class: 'svg-wire-pill-text' }, opts.pill.text),
    );
  }
  if (opts.step) {
    g.append(
      svgEl('circle', { cx: opts.step.x, cy: opts.step.y, r: 8.5, class: 'svg-step-badge' }),
      svgEl('text', { x: opts.step.x, y: opts.step.y, 'text-anchor': 'middle', 'dominant-baseline': 'central', class: 'svg-step-badge-text' }, String(opts.step.n)),
    );
  }
  return g;
}

/**
 * Draws an enterprise horizontal spanning plane with an understated Google Cloud Architecture Center
 * uppercase capability kicker and matching subtle left accent bar.
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} hBox
 * @param {string} kicker
 * @param {string} toneCls
 */
function drawSpanningPlane(x, y, w, hBox, kicker, toneCls) {
  const g = svgEl('g', { class: toneCls });
  g.append(
    svgEl('rect', { x, y, width: w, height: hBox, rx: 7, class: 'svg-plane-zone' }),
    svgEl('rect', { x: x + 10, y: y + 8, width: 3.5, height: 12, rx: 1.75, class: 'svg-accent-bar' }),
    svgEl('text', { x: x + 20, y: y + 18, class: 'svg-plane-kicker' }, kicker),
  );
  return g;
}

/**
 * Single source of truth for rendered v3.3 boxes (Zero Ghost Boxes rule: omitted if inactive/bypassed/deferred).
 * @param {Plan} plan
 */
function stageVisibility(plan) {
  const { inputs, decisions, pillars, resilience } = plan;
  const inGcp = inputs.host !== 'other';
  const geOnRuntime = inputs.callers === 'ge' && inputs.host === 'runtime';
  const gwDeferred = pillars.gateway.verdict === 'defer' || !pillars.gateway.selectedOption.available;
  const gwOpt = pillars.gateway.verdict === 'recommended' ? pillars.gateway.selectedOption.id : 'defer';
  const guardActive = pillars.guardrails.verdict === 'recommended' && pillars.guardrails.selectedOption.available;
  const hasCloudArmor = !gwDeferred && !geOnRuntime;
  const hasApigeeEdge = !gwDeferred && (gwOpt === 'gw-apigee-standalone' || gwOpt === 'gw-apigee-extproc');
  const hasGatewayIn = !gwDeferred && !geOnRuntime && decisions.gatewayIn.included;
  const hasModelArmor = guardActive;
  const hasSemanticGov = inputs.enableGovernance && (decisions.governance.included || Boolean(decisions.governance.availability.blocked));
  const hasGatewayOut = !gwDeferred && decisions.gatewayOut.included;
  const hasAccessUap = !gwDeferred && decisions.access.included;
  const hasCatalog =
    decisions.registry.included ||
    (pillars.tools.verdict === 'recommended' &&
      pillars.tools.selectedOption.id !== 'tools-rag-grounding' &&
      pillars.tools.selectedOption.id !== 'tools-sandbox-egress');
  const hasRag = inputs.ragMode !== 'none';
  const hasKmsEkm = inputs.encryption !== 'google-managed';
  const hasHashiCorpVault = inputs.secretsStack === 'hashicorp-vault';
  const hasAuthManager = !hasHashiCorpVault && decisions.auth.included;
  const hasSecretManager =
    pillars.secrets.verdict !== 'defer' &&
    !hasHashiCorpVault &&
    (!hasAuthManager ||
      pillars.secrets.selectedOption.id !== 'sec-auth-manager' ||
      inputs.modelMode === 'external-llm' ||
      inputs.encryption === 'ekm');
  const hasSessions = inputs.memoryMode === 'sessions' || inputs.memoryMode === 'memory-bank';
  const hasMemoryBank = inputs.memoryMode === 'memory-bank';
  const hasSpannerDr = inputs.memoryMode === 'external-dr' || (resilience.haMode === 'customer-engineered' && inGcp && inputs.memoryMode !== 'stateless');
  const hasEvalEngine = inputs.evalMode !== 'manual';
  const hasSiem = inputs.siemStack === 'byo-siem';

  return {
    inGcp,
    geOnRuntime,
    gwDeferred,
    gwOpt,
    hasCloudArmor,
    hasApigeeEdge,
    hasGatewayIn,
    hasModelArmor,
    hasSemanticGov,
    hasGatewayOut,
    hasAccessUap,
    hasCatalog,
    hasRag,
    hasKmsEkm,
    hasHashiCorpVault,
    hasAuthManager,
    hasSecretManager,
    hasSessions,
    hasMemoryBank,
    hasSpannerDr,
    hasEvalEngine,
    hasSiem,
  };
}

/**
 * Discrete 1-box-per-service global edge chain for multi-region topology matching `engine.js` `flowFor()`.
 * Returns empty `[]` when GE directly invokes Agent Runtime (`geOnRuntime` without Apigee).
 * @param {Plan} plan
 * @returns {{ id: ComponentId, glyph: ComponentId, name: string, sub: string, pill?: string, warn?: boolean }[]}
 */
function edgeBoxes(plan) {
  const v = stageVisibility(plan);
  if (v.gwDeferred) return [];
  const r = plan.resilience;
  const rpoRto = `${r.rpoTarget} / ${r.rtoTarget}`;
  const apigeeActive = v.hasApigeeEdge;

  if (v.geOnRuntime) {
    return apigeeActive
      ? [{ id: 'apigee-edge', glyph: 'apigee-edge', name: 'Apigee (2+ Regions)', sub: `>=99.99% SLA · ${rpoRto}`, pill: 'Engineered HA/DR', warn: true }]
      : [];
  }
  if (plan.inputs.host === 'cloudrun') {
    return [
      { id: 'cloud-armor', glyph: 'cloud-armor', name: 'Cloud Armor', sub: 'DDoS & edge WAF policy' },
      { id: 'global-alb', glyph: 'global-alb', name: 'Global External ALB', sub: `Multi-region · >=99.99% SLA · ${rpoRto}`, pill: 'Native HA/DR' },
    ];
  }
  if (plan.inputs.host === 'gke') {
    return [
      { id: 'cloud-armor', glyph: 'cloud-armor', name: 'Cloud Armor', sub: 'DDoS & edge WAF policy' },
      { id: 'gke-mcg', glyph: 'gke-mcg', name: 'GKE Multi-Cluster Gateway', sub: `Multi-cluster · >=99.99% SLA · ${rpoRto}`, pill: 'Native HA/DR' },
    ];
  }
  if (plan.inputs.host === 'other') {
    return [
      { id: 'cloud-armor', glyph: 'cloud-armor', name: 'Cloud Armor', sub: 'DDoS & edge WAF' },
      { id: 'global-alb', glyph: 'global-alb', name: 'Global External ALB', sub: '>=99.99% Anycast ingress' },
      { id: 'apigee-edge', glyph: 'apigee-edge', name: 'Apigee Multi-Region', sub: `>=99.99% SLA · ${rpoRto}`, pill: 'Hybrid HA/DR' },
    ];
  }
  if (apigeeActive) {
    return [
      { id: 'cloud-armor', glyph: 'cloud-armor', name: 'Cloud Armor', sub: 'DDoS & edge WAF' },
      { id: 'global-alb', glyph: 'global-alb', name: 'Global External ALB', sub: '>=99.99% Anycast ingress' },
      { id: 'apigee-edge', glyph: 'apigee-edge', name: 'Apigee (2+ Regions)', sub: `>=99.99% failover · ${rpoRto}`, pill: 'Engineered HA/DR', warn: true },
    ];
  }
  return [
    { id: 'cloud-armor', glyph: 'cloud-armor', name: 'Cloud Armor', sub: 'DDoS & edge WAF' },
    { id: 'global-alb', glyph: 'global-alb', name: 'Global External ALB', sub: '>=99.99% Anycast ingress' },
    { id: 'cloudrun-facade', glyph: 'cloudrun-facade', name: 'Cloud Run Facade', sub: `Regional failover · ${rpoRto}`, pill: 'Engineered HA/DR', warn: true },
  ];
}

/**
 * Crisp 1-service-per-box labels across all 32 discrete ComponentIds. Every `sub` <= 29 chars so fallback export fonts never clip.
 * @param {Plan} plan
 * @param {ComponentId} id
 * @returns {{ title: string, product: string, sub: string, badge?: string, badgeTone?: 'info'|'warn'|'err'|'def', stateCls: string }}
 */
function componentDisplay(plan, id) {
  const rec = (/** @type {PillarId} */ p) => plan.pillars[p];
  const opt = (/** @type {PillarId} */ p) => rec(p).selectedOption;
  const stateOf = (/** @type {PillarId} */ p) => {
    const r = rec(p);
    if (!r.selectedOption.available) return 'is-unavailable';
    if (r.verdict === 'defer') return 'is-defer';
    return 'is-recommended';
  };
  const statusPill = (/** @type {PillarId} */ p) => {
    const r = rec(p);
    if (!r.selectedOption.available) return { badge: 'Unavailable', badgeTone: /** @type {const} */ ('err') };
    if (r.verdict === 'defer') return { badge: 'Deferred', badgeTone: /** @type {const} */ ('def') };
    if (r.override !== 'auto') return { badge: 'Custom', badgeTone: /** @type {const} */ ('info') };
    if (r.selectedOption.stage === 'limited') return { badge: 'Limited', badgeTone: /** @type {const} */ ('info') };
    if (r.selectedOption.stage === 'preview') return { badge: 'Preview', badgeTone: /** @type {const} */ ('info') };
    return {};
  };

  const { inputs, decisions } = plan;
  const inGcp = inputs.host !== 'other';
  const gwOpt = opt('gateway');
  const guardOpt = opt('guardrails');

  switch (id) {
    case 'cloud-armor':
      return {
        title: 'Cloud Armor',
        product: 'Edge WAF & DDoS',
        sub: 'Edge DDoS & OWASP policy',
        stateCls: 'is-recommended',
      };
    case 'apigee-edge': {
      const hybrid = !inGcp;
      return {
        title: 'Apigee Gateway',
        product: hybrid ? 'Apigee Cross-Cloud' : 'Apigee AI & API Proxy',
        sub: hybrid ? 'Hybrid token & DLP boundary' : 'LLM quotas & SanitizePrompt',
        stateCls: stateOf('gateway'),
        ...statusPill('gateway'),
      };
    }
    case 'gateway-in': {
      const product =
        gwOpt.id === 'gw-managed' || gwOpt.id === 'gw-apigee-extproc' || gwOpt.id === 'gw-xc-agent-gateway'
          ? 'Agent Gateway'
          : gwOpt.id === 'gw-alb-armor-swp'
            ? 'Global External ALB'
            : 'Custom Ingress';
      return {
        title: 'Ingress Gateway',
        product,
        sub:
          gwOpt.id === 'gw-managed'
            ? 'Client-to-Agent policy'
            : gwOpt.id === 'gw-alb-armor-swp'
              ? '>=99.99% ALB · 99.99% SWP'
              : 'Inbound traffic check',
        stateCls: stateOf('gateway'),
        ...statusPill('gateway'),
      };
    }
    case 'gateway-out': {
      const product =
        gwOpt.id === 'gw-managed' || gwOpt.id === 'gw-xc-agent-gateway'
          ? 'Agent Gateway Egress'
          : gwOpt.id === 'gw-alb-armor-swp'
            ? 'Secure Web Proxy (SWP)'
            : gwOpt.id.startsWith('gw-apigee')
              ? 'Apigee Egress Proxy'
              : 'VPC / Firewall Egress';
      return {
        title: 'Egress Gateway',
        product,
        sub: 'Default-deny outbound',
        stateCls: stateOf('gateway'),
      };
    }
    case 'model-armor': {
      const product =
        guardOpt.id === 'guard-direct-armor'
          ? 'Direct Model Armor REST'
          : guardOpt.id === 'guard-apigee-armor'
            ? 'Apigee Model Armor'
            : 'Model Armor Inline';
      const sub = guardOpt.id === 'guard-direct-armor' ? 'REST API (fail-open risk)' : 'Prompt & DLP screening';
      return {
        title: 'Model Armor',
        product,
        sub,
        stateCls: stateOf('guardrails'),
      };
    }
    case 'semantic-gov': {
      const blocked = Boolean(decisions.governance.availability.blocked);
      return {
        title: 'Semantic Gov.',
        product: 'Semantic Governance',
        sub: blocked ? 'Turn on Preview to enable' : 'Preview · VPC + No Stream',
        stateCls: blocked ? 'is-unavailable' : 'is-recommended',
        badge: blocked ? 'Blocked' : 'Preview',
        badgeTone: blocked ? 'err' : 'info',
      };
    }
    case 'compute': {
      const fw = capitalize(FRAMEWORK_SHORT[inputs.framework]);
      const hostName = inGcp ? hostShort(inputs.host) : 'External Host';
      return {
        title: 'Compute',
        product: `${fw} on ${hostName}`,
        sub: inGcp ? `Region: ${inputs.region}` : `Control: ${inputs.region}`,
        stateCls: stateOf('deploy'),
        ...statusPill('deploy'),
      };
    }
    case 'identity': {
      const idOpt = opt('identity');
      const spiffe = idOpt.id === 'id-agent-identity' || idOpt.id === 'id-agent-identity-secret';
      const product =
        spiffe
          ? 'Agent Identity (SPIFFE)'
          : idOpt.id === 'id-custom-sa-secret'
            ? 'Custom Service Account'
            : idOpt.id === 'id-gke-wif'
              ? 'GKE Workload Identity'
              : idOpt.id === 'id-external-wif'
                ? 'External WIF Pool'
                : idOpt.shortName;
      const sub =
        rec('identity').verdict === 'defer'
          ? 'Default SA (rebuild later)'
          : spiffe
            ? 'principal:// · OIDC JWT'
            : inputs.idpStack === 'byo-idp'
              ? 'Fed. w/ Okta / Entra ID'
              : 'Secretless Federated IAM';
      return {
        title: 'Agent Identity',
        product,
        sub,
        stateCls: stateOf('identity'),
        ...statusPill('identity'),
      };
    }
    case 'idp-byo':
      return {
        title: 'BYO IdP',
        product: 'Okta / Entra ID',
        sub: 'Workforce (1k/m) · WIF',
        stateCls: 'is-byo',
        badge: 'BYO 3P',
        badgeTone: 'warn',
      };
    case 'auth-manager': {
      const stage = decisions.auth.availability.stage;
      const blocked = Boolean(decisions.auth.availability.blocked);
      const sub = inputs.creds === 'user' ? 'Brokered 3LO · Built-in Vault' : 'Brokered 2LO/Key · Built-in';
      return {
        title: 'Auth Manager',
        product: 'Agent Auth Manager',
        sub,
        stateCls: blocked ? 'is-unavailable' : 'is-recommended',
        ...(blocked ? { badge: 'Blocked', badgeTone: /** @type {const} */ ('err') } : stage === 'preview' ? { badge: 'Preview', badgeTone: /** @type {const} */ ('info') } : {}),
      };
    }
    case 'secret-manager': {
      const reason =
        inputs.modelMode === 'external-llm'
          ? '99.95% SLA · External LLM Key'
          : inputs.encryption === 'ekm'
            ? '99.95% SLA · EKM Secrets'
            : inputs.creds === 'none'
              ? '99.95% SLA · App Secrets'
              : '99.95% SLA · Static Keys';
      return {
        title: 'Secret Manager',
        product: 'Secret Manager (Regional)',
        sub: reason,
        stateCls: 'is-recommended',
      };
    }
    case 'hashicorp-vault':
      return {
        title: 'HashiCorp Vault',
        product: 'HashiCorp Vault (BYO)',
        sub: 'SPIFFE/OIDC JWT · Lease',
        stateCls: 'is-byo',
        badge: 'BYO 3P',
        badgeTone: 'warn',
      };
    case 'kms-ekm': {
      const isEkm = inputs.encryption === 'ekm';
      return {
        title: isEkm ? 'Cloud EKM' : 'Cloud KMS',
        product: isEkm ? 'External Key Manager' : 'Customer-Managed Keys',
        sub: isEkm ? 'Fortanix · Futurex · Thales' : '>=99.99% HSM / CMEK',
        stateCls: 'is-recommended',
        badge: isEkm ? 'EKM' : 'CMEK',
        badgeTone: isEkm ? 'warn' : 'info',
      };
    }
    case 'sessions':
      return {
        title: 'Sessions',
        product: 'Agent Platform Sessions',
        sub: 'Short-term · 365d TTL',
        stateCls: stateOf('memory'),
      };
    case 'memory-bank':
      return {
        title: 'Memory Bank',
        product: 'Vertex AI Memory Bank',
        sub: 'Long-term · us/eu pair',
        stateCls: stateOf('memory'),
        ...statusPill('memory'),
      };
    case 'spanner-dr':
      return {
        title: 'Spanner DR',
        product: 'Cloud Spanner / Firestore',
        sub: '>=99.999% SLA · Multi-Reg.',
        stateCls: 'is-recommended',
        badge: 'DR State',
        badgeTone: 'info',
      };
    case 'sandbox-exec':
      return {
        title: 'Agent Sandbox',
        product: 'Code & Browser Sandbox',
        sub: 'No Inherited ID · PSC-I + NAT',
        stateCls: 'is-recommended',
      };
    case 'access-uap':
      return {
        title: 'Access (UAP)',
        product: 'IAM Unified Access',
        sub: 'Global Policy → Egress',
        stateCls: 'is-recommended',
      };
    case 'rag-grounding': {
      const m = inputs.ragMode;
      if (m === 'rag-engine') {
        return {
          title: 'RAG Engine',
          product: 'Vertex AI RAG Engine',
          sub: 'RagManagedDb · No AXT/Res.',
          stateCls: stateOf('tools'),
          ...statusPill('tools'),
        };
      }
      if (m === 'google-search') {
        return {
          title: 'Google Search',
          product: 'Web Search Grounding',
          sub: 'Live public web · No PII',
          stateCls: stateOf('tools'),
        };
      }
      if (m === 'byo-vector') {
        return {
          title: 'BYO Vector DB',
          product: 'AlloyDB ScaNN / Spanner',
          sub: 'SQL + Vector + Row RLS',
          stateCls: 'is-recommended',
          badge: 'Customer DB',
          badgeTone: 'info',
        };
      }
      return {
        title: 'Agent Search',
        product: 'Vertex AI Search (ACLs)',
        sub: '99.9% SLA · us/eu/global',
        stateCls: stateOf('tools'),
      };
    }
    case 'catalog': {
      const toolsOpt = opt('tools');
      const product = toolsOpt.id === 'tools-apigee-mcp' ? 'Apigee API Hub' : 'Agent Registry';
      const sub = inGcp && inputs.host === 'runtime' ? 'Auto-indexed · Auth Bind' : 'Manual directory · Auth Bind';
      return {
        title: 'Catalog',
        product,
        sub,
        stateCls: stateOf('tools'),
      };
    }
    case 'cloud-trace-log':
      return {
        title: 'Cloud Trace',
        product: 'Cloud Trace & Logging',
        sub: 'OTLP Spans · Audit Logs',
        stateCls: decisions.telemetry.included ? 'is-recommended' : stateOf('eval'),
        ...(decisions.telemetry.availability.stage === 'preview' ? { badge: 'Preview', badgeTone: 'info' } : {}),
      };
    case 'eval-engine': {
      const ev = opt('eval');
      const product = inputs.evalMode === 'online-offline' ? 'Vertex AI Agent Eval' : 'Offline CI/CD Evals';
      const sub = ev.id === 'eval-otlp-genai' ? 'GenAI client.evals' : 'Trajectories & Safety';
      return {
        title: 'Evaluations',
        product,
        sub,
        stateCls: stateOf('eval'),
      };
    }
    case 'log-router-pubsub':
      return {
        title: 'Log Router',
        product: 'Log Router → Pub/Sub',
        sub: 'Dataflow Export Stream',
        stateCls: 'is-recommended',
        badge: 'Export',
        badgeTone: 'info',
      };
    case 'external-siem':
      return {
        title: 'External SIEM',
        product: 'Datadog / Splunk SIEM',
        sub: 'HTTP Event Collector',
        stateCls: 'is-byo',
        badge: 'BYO 3P',
        badgeTone: 'warn',
      };
    default:
      return {
        title: PILLAR_NAMES[pillarOfComponent(id, inputs)].short,
        product: opt(pillarOfComponent(id, inputs)).shortName,
        sub: '',
        stateCls: stateOf(pillarOfComponent(id, inputs)),
      };
  }
}

/**
 * Resolves destination posture detail for Destination rows without clipping.
 * @param {Destination} dest
 * @param {Plan} plan
 * @returns {string}
 */
function destinationDisplayLabel(dest, plan) {
  const id = DEST_NODES[dest.kind];
  if (id === 'model-endpoint') {
    const mode = plan.inputs.modelMode;
    if (mode === 'gemini-pt') return 'Gemini PT (us/eu · PSC)';
    if (mode === 'gemini-global') return 'Gemini Global Endpoint';
    if (mode === 'model-garden-3p') return 'Model Garden 3P MaaS';
    if (mode === 'external-llm') return 'External LLM API (HTTPS)';
    return 'Gemini Regional · Res.';
  }
  if (id === 'tools-mcp') return `${dest.label} (MCP)`;
  if (id === 'dest:a2a') return `${dest.label} (A2A)`;
  if (id === 'dest:api') return `${dest.label} (REST)`;
  return 'Google Cloud Data (BQ/GCS)';
}

/**
 * @param {Actions} actions
 * @returns {StageView}
 */
export function createStage(actions) {
  /** @type {Model | null} */
  let model = null;
  /** @type {ComponentId | PillarId | null} */
  let hovered = null;
  /** @type {Map<ComponentId | PillarId, SVGGElement>} */
  const nodeMap = new Map();
  /** @type {SVGGElement[]} */
  let wireGroups = [];
  const mobileQuery = window.matchMedia('(max-width: 860px)');
  let isMobile = mobileQuery.matches;

  // Pan & Zoom state
  let currentVw = 1600;
  let currentVh = 860;
  let zoomMode = /** @type {'fit' | 'custom'} */ ('fit');
  let scale = 1;
  let panX = 0;
  let panY = 0;

  const svg = /** @type {SVGSVGElement} */ (
    svgEl('svg', {
      class: 'arch-svg',
      viewBox: '0 0 1600 860',
      preserveAspectRatio: 'xMidYMid meet',
      role: 'group',
      'aria-label': 'Google Cloud Reference Architecture diagram. Click any component to inspect it.',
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
  const back = h('button', { type: 'button', class: 'icon-button', 'aria-label': 'Back one step', title: 'Back', onclick: () => move(-1) }, icon('back'));
  const forward = h('button', { type: 'button', class: 'icon-button', 'aria-label': 'Next step', title: 'Next', onclick: () => move(1) }, icon('next'));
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
    if (playing) stopPlay();
    else {
      playing = true;
      setIcon(playIcon, 'pause');
      play.setAttribute('aria-label', 'Pause');
      play.title = 'Pause';
      play.setAttribute('aria-pressed', 'true');
      timer = window.setInterval(() => {
        if (!model || model.ui.hop === null) return stopPlay();
        if (model.ui.hop >= model.now.plan.flow.length - 1) return stopPlay();
        move(1);
      }, 2500);
    }
  });
  const doneWalk = h(
    'button',
    {
      type: 'button',
      class: 'btn-text walk-done',
      text: 'Done',
      onclick: () => {
        stopPlay();
        actions.setUi({ hop: null });
        start.focus();
      },
    },
  );
  const controls = h('div', { class: 'walk-controls', hidden: true }, back, play, count, forward, doneWalk);
  const walk = h('div', { class: 'walk' }, start, controls);

  // ----- pan & zoom controls inside viewport -----
  const zoomFitBtn = h('button', {
    type: 'button',
    class: 'zoom-btn',
    'aria-pressed': 'true',
    title: 'Fit full diagram cleanly inside canvas',
    text: 'Fit',
    onclick: () => actions.zoomFit(),
  });
  const zoom100Btn = h('button', {
    type: 'button',
    class: 'zoom-btn',
    'aria-pressed': 'false',
    title: 'Zoom to 100% native typography (1:1)',
    text: '100%',
    onclick: () => actions.zoomReset(),
  });
  const zoomOutBtn = h(
    'button',
    {
      type: 'button',
      class: 'zoom-btn',
      'aria-label': 'Zoom out',
      title: 'Zoom out',
      onclick: () => actions.setZoom(scale - 0.15),
    },
    icon('zoomOut'),
  );
  const zoomInBtn = h(
    'button',
    {
      type: 'button',
      class: 'zoom-btn',
      'aria-label': 'Zoom in',
      title: 'Zoom in',
      onclick: () => actions.setZoom(scale + 0.15),
    },
    icon('zoomIn'),
  );
  const zoomBar = h('div', { class: 'zoom-bar', role: 'group', 'aria-label': 'Diagram zoom' }, zoomOutBtn, zoomFitBtn, zoom100Btn, zoomInBtn);

  const presentExit = h(
    'button',
    {
      type: 'button',
      class: 'present-exit-chip',
      title: 'Exit Present Mode (Esc)',
      onclick: () => actions.togglePresent(false),
    },
    icon('exitPresent'),
    h('span', { text: 'Exit Present (Esc)' }),
  );

  const canvas = h('div', { class: 'stage-canvas' }, svg, presentExit);

  const applyTransform = () => {
    if (isMobile && zoomMode === 'fit') {
      svg.style.position = 'static';
      svg.style.left = '';
      svg.style.top = '';
      svg.style.width = '100%';
      svg.style.height = 'auto';
      svg.style.maxWidth = '100%';
      svg.style.maxHeight = 'none';
      svg.style.transform = '';
      zoomFitBtn.setAttribute('aria-pressed', 'true');
      zoomFitBtn.textContent = 'Fit';
      zoom100Btn.setAttribute('aria-pressed', 'false');
      return;
    }
    svg.style.position = 'absolute';
    svg.style.left = '50%';
    svg.style.top = '50%';
    svg.style.width = `${currentVw}px`;
    svg.style.height = `${currentVh}px`;
    svg.style.maxWidth = 'none';
    svg.style.maxHeight = 'none';
    svg.style.transform = `translate(calc(-50% + ${Math.round(panX)}px), calc(-50% + ${Math.round(panY)}px)) scale(${scale})`;
    const pct = Math.round(scale * 100);
    zoomFitBtn.setAttribute('aria-pressed', String(zoomMode === 'fit'));
    zoomFitBtn.textContent = zoomMode === 'fit' ? `Fit (${pct}%)` : 'Fit';
    zoom100Btn.setAttribute('aria-pressed', String(zoomMode === 'custom' && Math.abs(scale - 1) < 0.02));
  };

  const computeFitScale = () => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return 0.56;
    const fit = Math.min((rect.width - 12) / currentVw, (rect.height - 12) / currentVh);
    return Math.max(0.28, Math.min(1.25, Number(fit.toFixed(3))));
  };

  const zoomFit = () => {
    zoomMode = 'fit';
    panX = 0;
    panY = 0;
    scale = computeFitScale();
    applyTransform();
    return scale;
  };

  const setZoom = (/** @type {number} */ next) => {
    zoomMode = 'custom';
    scale = Math.max(0.35, Math.min(2.0, Number(next.toFixed(2))));
    applyTransform();
  };

  const zoomReset = () => {
    zoomMode = 'custom';
    panX = 0;
    panY = 0;
    scale = 1;
    applyTransform();
  };

  // Drag to pan (only activates after >=5px movement so normal node clicks fire cleanly)
  let dragging = false;
  let movedDrag = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let basePanX = 0;
  let basePanY = 0;
  let suppressNextClick = false;

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    if (event.target instanceof Element && event.target.closest('.zoom-bar, .present-exit-chip')) return;
    dragging = true;
    movedDrag = false;
    dragStartX = event.clientX;
    dragStartY = event.clientY;
    basePanX = panX;
    basePanY = panY;
  });
  window.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    const dx = event.clientX - dragStartX;
    const dy = event.clientY - dragStartY;
    if (!movedDrag && Math.hypot(dx, dy) >= 5) {
      movedDrag = true;
      zoomMode = 'custom';
      canvas.classList.add('is-panning');
    }
    if (movedDrag) {
      panX = basePanX + dx;
      panY = basePanY + dy;
      applyTransform();
    }
  });
  window.addEventListener('pointerup', () => {
    if (!dragging) return;
    dragging = false;
    canvas.classList.remove('is-panning');
    if (movedDrag) {
      suppressNextClick = true;
      window.setTimeout(() => {
        suppressNextClick = false;
      }, 50);
    }
  });
  canvas.addEventListener(
    'wheel',
    (event) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      const delta = event.deltaY < 0 ? 0.1 : -0.1;
      actions.setZoom(scale + delta);
    },
    { passive: false },
  );

  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => {
      if (zoomMode === 'fit') {
        scale = computeFitScale();
        applyTransform();
      }
    });
    ro.observe(canvas);
  }

  // ----- caption bar -----
  const captionTitle = h('span', { class: 'caption-title' });
  const captionText = h('span', { class: 'caption-text' });
  const captionGap = h('span', { class: 'caption-gap', hidden: true, text: ' (not in the plan)' });
  const captionSource = h('button', {
    type: 'button',
    class: 'source',
    hidden: true,
    text: 'Source',
    onclick: () => {
      const hop = currentHop();
      if (hop && hop.sources.length > 0) actions.showSources(captionSource, hop.sources);
    },
  });
  const caption = h('div', { class: 'caption is-hint', 'aria-live': 'polite' }, h('p', null, captionTitle, captionText, captionGap, ' ', captionSource));

  const currentHop = () => (model && model.ui.hop !== null ? model.now.plan.flow[model.ui.hop] ?? null : null);

  /**
   * Creates an interactive SVG group for a unique `ComponentId` or fallback `PillarId`.
   * @param {ComponentId | PillarId} id
   * @param {string} ariaLabel
   * @param {string} extraCls
   * @returns {SVGGElement}
   */
  const makeNodeGroup = (id, ariaLabel, extraCls = '') => {
    const pillar = model ? pillarOfComponent(id, model.now.inputs) : 'deploy';
    const g = /** @type {SVGGElement} */ (
      svgEl('g', {
        class: `svg-node ${PILLAR_TONE[pillar]} ${extraCls}`.trim(),
        tabindex: '0',
        role: 'button',
        'aria-label': ariaLabel,
        'aria-pressed': 'false',
        'data-component': id,
      })
    );
    g.addEventListener('click', (event) => {
      event.stopPropagation();
      if (suppressNextClick) return;
      actions.select(id);
    });
    g.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      actions.select(id);
    });
    g.addEventListener('pointerenter', () => actions.highlight(id));
    g.addEventListener('pointerleave', () => actions.highlight(null));
    nodeMap.set(id, g);
    return g;
  };

  /**
   * Draws a zero-clip Google Cloud Architecture Center component card calibrated for DejaVu Sans export metrics.
   * @param {ComponentId} id
   * @param {Plan} plan
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} boxH
   * @returns {SVGGElement}
   */
  const drawComponentCard = (id, plan, x, y, w, boxH) => {
    const d = componentDisplay(plan, id);
    const aria = `${d.title}: ${d.product}. ${d.sub}`;
    const g = makeNodeGroup(id, aria, d.stateCls);
    g.append(
      svgEl('title', undefined, aria),
      svgEl('rect', { x, y, width: w, height: boxH, rx: 6, class: 'svg-box' }),
      leftAccentBar(x, y, boxH, 4.5),
    );
    if (d.stateCls === 'is-defer') {
      g.append(svgEl('rect', { x: x + 4.5, y, width: w - 4.5, height: boxH, rx: 6, fill: 'url(#svg-hatch)', opacity: 0.25 }));
    }

    if (w >= 460 && boxH < 64) {
      const badgeW = d.badge ? Math.round(d.badge.length * 6.4 + 14) : 0;
      const midY = Math.round(y + boxH / 2);
      g.append(drawGcpGlyph(id, x + 12, midY - 10, 20));
      g.append(svgEl('text', { x: x + 40, y: y + 20, class: 'svg-title' }, d.title));
      g.append(svgEl('text', { x: x + 40, y: y + 38, class: 'svg-label' }, d.product));
      if (d.sub) {
        const subX = Math.round(x + w * 0.34);
        const subMax = Math.max(24, Math.floor((w - (subX - x) - badgeW - 32) / 6.2));
        g.append(svgEl('text', { x: subX, y: midY + 4, class: 'svg-sub' }, clipText(d.sub, subMax)));
      }
      if (d.badge) {
        const cls = d.badgeTone === 'err' ? 'svg-badge-err' : d.badgeTone === 'warn' ? 'svg-badge-warn' : d.badgeTone === 'def' ? 'svg-badge-def' : 'svg-badge-info';
        const tCls = d.badgeTone === 'err' ? 'svg-badge-err-text' : d.badgeTone === 'warn' ? 'svg-badge-warn-text' : d.badgeTone === 'def' ? 'svg-badge-def-text' : 'svg-badge-info-text';
        const bx = x + w - badgeW - 10;
        g.append(
          svgEl('rect', { x: bx, y: midY - 8, width: badgeW, height: 16, rx: 8, class: cls }),
          svgEl('text', { x: bx + badgeW / 2, y: midY + 3, 'text-anchor': 'middle', class: tCls }, d.badge),
        );
      } else {
        g.append(svgEl('circle', { cx: x + w - 14, cy: midY, r: 4, class: 'svg-status-dot' }));
      }
      return g;
    }

    const badgeW = d.badge ? Math.round(d.badge.length * 6.4 + 14) : 0;
    const titleMax = Math.max(9, Math.floor((w - 22 - (badgeW ? badgeW + 8 : 14)) / 8.0));
    g.append(svgEl('text', { x: x + 11, y: y + 19, class: 'svg-title' }, clipText(d.title, titleMax)));

    if (d.badge) {
      const cls = d.badgeTone === 'err' ? 'svg-badge-err' : d.badgeTone === 'warn' ? 'svg-badge-warn' : d.badgeTone === 'def' ? 'svg-badge-def' : 'svg-badge-info';
      const tCls = d.badgeTone === 'err' ? 'svg-badge-err-text' : d.badgeTone === 'warn' ? 'svg-badge-warn-text' : d.badgeTone === 'def' ? 'svg-badge-def-text' : 'svg-badge-info-text';
      const bx = x + w - badgeW - 7;
      g.append(
        svgEl('rect', { x: bx, y: y + 6, width: badgeW, height: 16, rx: 8, class: cls }),
        svgEl('text', { x: bx + badgeW / 2, y: y + 17, 'text-anchor': 'middle', class: tCls }, d.badge),
      );
    } else {
      g.append(svgEl('circle', { cx: x + w - 13, cy: y + 14, r: 4, class: 'svg-status-dot' }));
    }

    const glyphSize = boxH < 72 ? 18 : 20;
    const glyphY = boxH < 72 ? y + 26 : y + 30;
    g.append(drawGcpGlyph(id, x + 11, glyphY, glyphSize));

    const textX = x + 11 + glyphSize + 8;
    const prodMax = Math.max(12, Math.floor((w - (glyphSize + 30)) / 7.9));
    const lines = wrapLines(d.product, prodMax, boxH < 72 ? 1 : 2);
    const prodY = boxH < 72 ? y + 39 : lines.length > 1 ? y + 40 : y + 45;
    g.append(textLines(textX, prodY, lines, 14.5, 'svg-label'));

    if (d.sub && boxH >= 66) {
      const subMax = Math.max(16, Math.floor((w - 22) / 6.3));
      if (boxH >= 122 && d.sub.length > subMax) {
        const subLines = wrapLines(d.sub, subMax, 2);
        g.append(textLines(x + 11, y + boxH - 22, subLines, 13, 'svg-micro-muted'));
      } else {
        g.append(svgEl('text', { x: x + 11, y: y + boxH - 9, class: 'svg-micro-muted' }, clipText(d.sub, subMax)));
      }
    }
    return g;
  };

  /**
   * Mirrored standby region card (zero ComponentId collisions with Primary Region).
   * @param {ComponentId} glyphId
   * @param {string} title
   * @param {string} product
   * @param {string} meta
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} boxH
   */
  const drawStandbyCard = (glyphId, title, product, meta, x, y, w, boxH) => {
    const pillar = model ? pillarOfComponent(glyphId, model.now.inputs) : 'resilience';
    const g = svgEl('g', { class: `svg-node ${PILLAR_TONE[pillar]}` });
    const lines = wrapLines(product, Math.max(12, Math.floor((w - 46) / 7.9)), 2);
    g.append(
      svgEl('rect', { x, y, width: w, height: boxH, rx: 6, class: 'svg-mirror-box' }),
      svgEl('text', { x: x + 11, y: y + 19, class: 'svg-title' }, clipText(title, Math.floor((w - 22) / 7.9))),
      drawGcpGlyph(glyphId, x + 11, y + 29, 18),
      textLines(x + 37, lines.length > 1 ? y + 39 : y + 43, lines, 14, 'svg-label'),
      svgEl('text', { x: x + 11, y: y + boxH - 9, class: 'svg-micro-muted' }, clipText(meta, Math.floor((w - 22) / 6.3))),
    );
    return g;
  };

  /**
   * Renders a discrete destination card inside Zone 3 (`model-endpoint`, `tools-mcp`, `dest:a2a`, `dest:api`, `dest:data`).
   * @param {Destination} dest
   * @param {Plan} plan
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} rowH
   */
  const drawDestNode = (dest, plan, x, y, w, rowH) => {
    const id = DEST_NODES[dest.kind];
    const spoken = /** @type {const} */ (['allowed', 'screened', 'judged'])
      .filter((k) => dest.covers[k].mark !== 'na')
      .map((k) => `${COVER_NAMES[k].head}: ${MARK_WORDS[dest.covers[k].mark]}`);
    const label = destinationDisplayLabel(dest, plan);
    const aria = `${label}. ${spoken.join(', ')}`;
    const g = makeNodeGroup(id, aria, 'is-dest');
    g.append(
      svgEl('title', undefined, aria),
      svgEl('rect', { x, y, width: w, height: rowH, rx: 6, class: 'svg-box' }),
      leftAccentBar(x, y, rowH, 4.5),
    );
    const gSize = rowH < 54 ? 18 : 20;
    g.append(drawGcpGlyph(id, x + 11, Math.round(y + (rowH - gSize) / 2), gSize));

    const labelX = x + 11 + gSize + 8;
    const maxC = Math.max(12, Math.floor((w - (11 + gSize + 8 + 72)) / 7.4));
    const lines = wrapLines(label, maxC, rowH < 52 ? 1 : 2);
    const labelY = lines.length > 1 ? y + Math.round(rowH / 2 - 4) : Math.round(y + rowH / 2 + 4);
    g.append(textLines(labelX, labelY, lines, 14.5, 'svg-label'));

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
   * Returns discrete active destinations (`model`, `mcp`, `agent`, `api`, `google`) without merging.
   * @param {Plan} plan
   */
  const listDestinations = (plan) => plan.destinations.filter((d) => d.kind !== 'platform' && d.kind !== 'blocked');

  /**
   * Renders the Caller card cleanly in Client Zone with optional 3LO consent callout.
   * @param {Plan} plan
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} boxH
   */
  const drawCallerCard = (plan, x, y, w, boxH) => {
    const callerLabel = CALLER_WORDS[plan.inputs.callers].node;
    const auth3lo = plan.inputs.creds === 'user' && stageVisibility(plan).hasAuthManager;
    const aria = `Caller: ${callerLabel}${auth3lo ? ' (3LO OAuth Consent UI)' : ''}`;
    const g = makeNodeGroup('caller', aria, 'is-plain');
    const cx = Math.round(x + w / 2);
    g.append(
      svgEl('title', undefined, aria),
      svgEl('rect', { x, y, width: w, height: boxH, rx: 6, class: 'svg-box' }),
      leftAccentBar(x, y, boxH, 4.5),
      drawGcpGlyph('caller', cx - 11, y + 14, 22),
      svgEl('text', { x: cx, y: y + 52, 'text-anchor': 'middle', class: 'svg-title' }, 'Caller'),
      textLines(cx, y + 72, wrapLines(callerLabel, Math.floor((w - 20) / 6.8), 2), 14.5, 'svg-sub'),
    );
    for (const t of Array.from(g.querySelectorAll('.svg-sub'))) t.setAttribute('text-anchor', 'middle');
    if (auth3lo) {
      g.append(
        svgEl('rect', { x: cx - 54, y: y + boxH - 24, width: 108, height: 16, rx: 8, class: 'svg-badge-info' }),
        svgEl('text', { x: cx, y: y + boxH - 13, 'text-anchor': 'middle', class: 'svg-badge-info-text' }, '3LO Consent UI'),
      );
    }
    return g;
  };

  /**
   * Renders the Resilience & SLA card (`data-pillar="resilience"`).
   * @param {Plan} plan
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} boxH
   */
  const drawResilienceCard = (plan, x, y, w, boxH) => {
    const r = plan.resilience;
    const resRec = plan.pillars.resilience;
    const resG = makeNodeGroup('resilience', `Resilience HA/DR: ${r.topologyLabel}. ${r.verifiedSla}`, resRec.verdict === 'defer' ? 'is-defer' : 'is-recommended');
    resG.removeAttribute('data-component');
    resG.setAttribute('data-pillar', 'resilience');
    const topoShort = r.topologyLabel
      .replace(' High Availability (HA)', ' HA')
      .replace(' or failover', '');
    const topoLines = wrapLines(topoShort, Math.max(15, Math.floor((w - 50) / 7.7)), 2);
    const slaText = (r.verifiedSla || r.haLabel)
      .replace(/Service Level\s*Agreement \(SLA\)/g, 'SLA')
      .replace(' for Agent Runtime or Agent Gateway', ' (Runtime/Gateway)')
      .replace('Regional/Autopilot control plane SLA', 'SLA')
      .replace('Multi-Cluster Gateway', 'Multi-Cluster GW');
    const slaMax = Math.max(18, Math.floor((w - 22) / 6.1));
    const slaLines = wrapLines(slaText, slaMax, 2);
    const bpY = Math.max(y + 66, y + boxH - (slaLines.length > 1 ? 37 : 26));
    resG.append(
      svgEl('rect', { x, y, width: w, height: boxH, rx: 6, class: 'svg-box' }),
      leftAccentBar(x, y, boxH, 4.5),
      svgEl('circle', { cx: x + w - 13, cy: y + 14, r: 4, class: 'svg-status-dot' }),
      svgEl('text', { x: x + 11, y: y + 19, class: 'svg-title' }, 'Resilience & SLA'),
      drawGcpGlyph('resilience', x + 11, y + 30, 20),
      textLines(x + 39, y + 39, topoLines, 14, 'svg-label'),
      svgEl('text', { x: x + 11, y: bpY, class: 'svg-sub' }, `Blueprint: ${r.rpoTarget} / ${r.rtoTarget}`),
      textLines(x + 11, bpY + 14, slaLines, 12, 'svg-micro-muted'),
    );
    return resG;
  };

  /**
   * Returns crisp federated auth wire text based on the chosen workload identity option.
   * @param {ComponentId} leftNode
   * @param {Plan} plan
   */
  const federatedLabelFor = (leftNode, plan) => {
    const idOpt = plan.pillars.identity.selectedOption;
    if (idOpt.id === 'id-agent-identity' || idOpt.id === 'id-agent-identity-secret') return 'SPIFFE · OIDC';
    if (leftNode === 'hashicorp-vault') return 'OIDC JWT';
    return 'IAM ID';
  };

  /**
   * Single-Region Enterprise Desktop View (`1600x*`, dynamic height):
   * - Uses understated Google Cloud Architecture Center horizontal spanning planes:
   *   `GLOBAL EDGE, INGRESS & GUARDRAILS`, `REGION`, `SECURITY, GOVERNANCE & ENCRYPTION`,
   *   and `OBSERVABILITY, AUDIT & EVALUATION`.
   * - Zero Ghost Boxes: omits bypassed/un-deployed rows and bands cleanly.
   * @param {Plan} plan
   */
  const renderSingleDesktop = (plan) => {
    const v = stageVisibility(plan);
    const fwShort = capitalize(FRAMEWORK_SHORT[plan.inputs.framework]);
    const hostLabel = v.inGcp ? hostShort(plan.inputs.host) : 'Outside Google Cloud';
    const byoIdp = plan.inputs.idpStack === 'byo-idp';

    svg.setAttribute('data-export-title', `Google Cloud Reference Architecture · ${fwShort} on ${hostLabel} (${plan.inputs.region})`);
    svg.setAttribute(
      'data-export-subtitle',
      `${CRITICALITY_SHORT[plan.inputs.criticality]} · ${plan.pillars.model.selectedOption.shortName} · ${plan.pillars.memory.selectedOption.shortName} · Blueprint ${plan.resilience.rpoTarget}/${plan.resilience.rtoTarget}`,
    );

    const colX = /** @type {const} */ ([308, 551, 794, 1037]);
    const colW = 226;
    /** @type {Record<string, { x: number, y: number, w: number, h: number }>} */
    const pos = {};

    // Pre-compute active cards & plane geometry dynamically so omitted planes leave zero dead gaps
    /** @type {ComponentId[]} */
    const edgeIds = [];
    if (v.hasCloudArmor) edgeIds.push('cloud-armor');
    if (v.hasApigeeEdge) edgeIds.push('apigee-edge');
    if (v.hasGatewayIn) edgeIds.push('gateway-in');
    if (v.hasModelArmor) edgeIds.push('model-armor');
    if (v.hasSemanticGov) edgeIds.push('semantic-gov');

    /** @type {ComponentId[]} */
    const regRowARight = [];
    if (v.hasSessions) regRowARight.push('sessions');
    if (v.hasMemoryBank) regRowARight.push('memory-bank');
    if (v.hasSpannerDr) regRowARight.push('spanner-dr');

    /** @type {ComponentId[]} */
    const regRowBRight = [];
    if (v.hasAuthManager) regRowBRight.push('auth-manager');
    if (v.hasHashiCorpVault) regRowBRight.push('hashicorp-vault');
    else if (v.hasSecretManager) regRowBRight.push('secret-manager');

    /** @type {ComponentId[]} */
    const regRowCIds = [];
    if (v.hasGatewayOut) regRowCIds.push('gateway-out');
    if (plan.inputs.sandbox) regRowCIds.push('sandbox-exec');
    if (v.hasRag) regRowCIds.push('rag-grounding');

    /** @type {ComponentId[]} */
    const govIds = [];
    if (v.hasAccessUap) govIds.push('access-uap');
    if (v.hasCatalog) govIds.push('catalog');
    if (v.hasKmsEkm) govIds.push('kms-ekm');

    /** @type {('resilience' | ComponentId)[]} */
    const obsIds = ['resilience', 'cloud-trace-log'];
    if (v.hasEvalEngine) obsIds.push('eval-engine');
    if (v.hasSiem) obsIds.push('log-router-pubsub');

    let curY = 48;
    const edgeY = curY;
    const edgeH = edgeIds.length > 0 ? 114 : 0;
    if (edgeH > 0) curY += edgeH + 14;

    const regY = curY;
    const rowAY = regY + 28;
    const rowBY = rowAY + 114;
    const rowCY = regRowCIds.length > 0 ? rowBY + 114 : 0;
    const regBottom = (rowCY || rowBY) + 96;
    const regH = regBottom - regY;
    curY = regBottom + 14;

    const govY = curY;
    const govH = govIds.length > 0 ? 108 : 0;
    if (govH > 0) curY += govH + 14;

    const obsY = curY;
    const obsH = 148;
    curY += obsH;

    const gcpBottom = curY + 12;
    const gcpH = gcpBottom - 12;
    const footerY = gcpBottom + 10;
    currentVw = 1600;
    currentVh = Math.max(540, footerY + 46);
    svg.setAttribute('viewBox', `0 0 ${currentVw} ${currentVh}`);
    const style = svgEl('style', { 'data-svg-styles': '' }, SVG_CSS);
    svg.replaceChildren(style, renderDefs(), svgEl('rect', { x: 0, y: 0, width: currentVw, height: currentVh, class: 'svg-bg' }));

    // 1. CLIENT ZONE (x=16..244, w=228)
    svg.append(
      svgEl('rect', { x: 16, y: 12, width: 228, height: gcpH, rx: 8, class: 'svg-ext-zone' }),
      svgEl('text', { x: 26, y: 30, class: 'svg-zone-title' }, 'CLIENT'),
    );
    const callerY = byoIdp ? Math.min(120, Math.round(gcpH * 0.2)) : Math.max(100, Math.round(regY + 34));
    svg.append(drawCallerCard(plan, 28, callerY, 204, 128));
    if (byoIdp) {
      svg.append(drawComponentCard('idp-byo', plan, 28, callerY + 158, 204, 94));
    }

    const keyY = gcpBottom - 84;
    svg.append(
      svgEl(
        'g',
        { 'data-live-only': 'true' },
        svgEl('text', { x: 26, y: keyY, class: 'svg-zone-title' }, 'TRAFFIC KEY'),
        svgEl('path', { d: `M 26 ${keyY + 20} L 50 ${keyY + 20}`, class: 'svg-wire-flow', 'marker-end': 'url(#arrow-primary)' }),
        svgEl('text', { x: 58, y: keyY + 24, class: 'svg-micro-muted' }, 'Primary request flow'),
        svgEl('path', { d: `M 26 ${keyY + 42} L 50 ${keyY + 42}`, class: 'svg-wire-control', 'marker-end': 'url(#arrow-control)' }),
        svgEl('text', { x: 58, y: keyY + 46, class: 'svg-micro-muted' }, 'Federated, brokered & logs'),
        svgEl('path', { d: `M 26 ${keyY + 64} L 50 ${keyY + 64}`, class: 'svg-wire-gap', 'marker-end': 'url(#arrow-gap)' }),
        svgEl('text', { x: 58, y: keyY + 68, class: 'svg-micro-muted' }, 'Unscreened / no gateway'),
      ),
    );

    // 2. GOOGLE CLOUD BOUNDARY (x=276..1292, w=1016)
    svg.append(
      svgEl('rect', { x: 276, y: 12, width: 1016, height: gcpH, rx: 8, class: 'svg-gcp-zone' }),
      svgEl('path', { d: 'M 276 38 L 276 20 Q 276 12 284 12 L 1284 12 Q 1292 12 1292 20 L 1292 38 Z', class: 'svg-gcp-header' }),
      svgEl('circle', { cx: 289, cy: 25, r: 2.5, fill: '#ea4335' }),
      svgEl('circle', { cx: 296, cy: 25, r: 2.5, fill: '#fbbc04' }),
      svgEl('circle', { cx: 303, cy: 25, r: 2.5, fill: '#34a853' }),
      svgEl('circle', { cx: 310, cy: 25, r: 2.5, fill: '#ffffff' }),
      svgEl('text', { x: 320, y: 29, class: 'svg-gcp-header-text' }, v.inGcp ? 'Google Cloud · Control Plane & Agent Topology' : 'Google Cloud Governance Boundary'),
      svgEl('text', { x: 1278, y: 29, 'text-anchor': 'end', class: 'svg-gcp-header-meta' }, clipText(`Project: ${plan.inputs.project} · ${plan.inputs.region}${plan.inputs.vpcsc ? ' · VPC-SC' : ''}`, 64)),
    );

    // Band 1: GLOBAL EDGE, INGRESS & GUARDRAILS (spanning plane, omitted if empty)
    if (edgeH > 0) {
      svg.append(drawSpanningPlane(288, edgeY, 992, edgeH, 'GLOBAL EDGE, INGRESS & GUARDRAILS', 'tone-gateway'));
      const r1Gap = edgeIds.length >= 5 ? 12 : 17;
      const r1W = edgeIds.length >= 5 ? Math.floor((954 - (edgeIds.length - 1) * r1Gap) / edgeIds.length) : colW;
      edgeIds.forEach((cid, i) => {
        const cx = 308 + i * (r1W + r1Gap);
        pos[cid] = { x: cx, y: edgeY + 26, w: r1W, h: 78 };
        svg.append(drawComponentCard(cid, plan, cx, edgeY + 26, r1W, 78));
      });
    }

    // Band 2: REGION · <REGION> (Compute, Identity, Secrets, State, Knowledge & Egress)
    svg.append(
      svgEl('rect', { x: 288, y: regY, width: 992, height: regH, rx: 7, class: 'svg-project-zone' }),
      svgEl('text', { x: 300, y: regY + 17, class: 'svg-zone-title' }, `REGION · ${plan.inputs.region.toUpperCase()}`),
    );

    pos.compute = { x: colX[0], y: rowAY, w: colW, h: 82 };
    svg.append(drawComponentCard('compute', plan, colX[0], rowAY, colW, 82));
    regRowARight.slice(0, 3).forEach((cid, idx) => {
      const cx = colX[idx + 1] ?? colX[1];
      pos[cid] = { x: cx, y: rowAY, w: colW, h: 82 };
      svg.append(drawComponentCard(cid, plan, cx, rowAY, colW, 82));
    });

    pos.identity = { x: colX[0], y: rowBY, w: colW, h: 82 };
    svg.append(drawComponentCard('identity', plan, colX[0], rowBY, colW, 82));
    regRowBRight.forEach((cid, idx) => {
      const cx = colX[idx + 1] ?? colX[1];
      pos[cid] = { x: cx, y: rowBY, w: colW, h: 82 };
      svg.append(drawComponentCard(cid, plan, cx, rowBY, colW, 82));
    });

    if (regRowCIds.length > 0 && rowCY > 0) {
      regRowCIds.forEach((cid, idx) => {
        const cx = colX[idx] ?? colX[0];
        pos[cid] = { x: cx, y: rowCY, w: colW, h: 82 };
        svg.append(drawComponentCard(cid, plan, cx, rowCY, colW, 82));
      });
    }

    // Band 3: SECURITY, GOVERNANCE & ENCRYPTION (wide spanning horizontal plane)
    if (govH > 0) {
      svg.append(drawSpanningPlane(288, govY, 992, govH, 'SECURITY, GOVERNANCE & ENCRYPTION', 'tone-identity'));
      const gGap = 18;
      const gW = Math.min(468, Math.floor((954 - (govIds.length - 1) * gGap) / govIds.length));
      govIds.forEach((cid, idx) => {
        const cx = 308 + idx * (gW + gGap);
        pos[cid] = { x: cx, y: govY + 26, w: gW, h: 72 };
        svg.append(drawComponentCard(cid, plan, cx, govY + 26, gW, 72));
      });
    }

    // Band 4: OBSERVABILITY, AUDIT & EVALUATION (full-width horizontal foundation bar)
    svg.append(drawSpanningPlane(288, obsY, 992, obsH, 'OBSERVABILITY, AUDIT & EVALUATION', 'tone-eval'));
    const r5Gap = obsIds.length === 4 ? 17 : 21;
    const r5W = obsIds.length === 4 ? colW : Math.min(466, Math.floor((954 - (obsIds.length - 1) * r5Gap) / obsIds.length));
    obsIds.forEach((cid, idx) => {
      const cx = 308 + idx * (r5W + r5Gap);
      if (cid === 'resilience') {
        svg.append(drawResilienceCard(plan, cx, obsY + 26, r5W, 110));
      } else {
        pos[cid] = { x: cx, y: obsY + 26, w: r5W, h: 110 };
        svg.append(drawComponentCard(cid, plan, cx, obsY + 26, r5W, 110));
      }
    });

    // 3. DESTINATIONS & EXTERNAL SIEM ZONE (x=1324..1584, w=260)
    svg.append(
      svgEl('rect', { x: 1324, y: 12, width: 260, height: gcpH, rx: 8, class: 'svg-ext-zone' }),
      svgEl('text', { x: 1334, y: 30, class: 'svg-zone-title' }, 'DESTINATIONS'),
      svgEl('text', { x: 1514, y: 30, 'text-anchor': 'middle', class: 'svg-micro-muted' }, 'A'),
      svgEl('text', { x: 1536, y: 30, 'text-anchor': 'middle', class: 'svg-micro-muted' }, 'S'),
      svgEl('text', { x: 1558, y: 30, 'text-anchor': 'middle', class: 'svg-micro-muted' }, 'J'),
      svgEl('line', { x1: 1332, y1: 39, x2: 1574, y2: 39, stroke: 'var(--line)', 'stroke-width': 1 }),
    );

    const dests = listDestinations(plan);
    const maxDestH = v.hasSiem ? Math.max(220, obsY - 68) : gcpH - 54;
    const gap = 12;
    const rowH = Math.min(92, Math.floor((maxDestH - (dests.length - 1) * gap) / Math.max(1, dests.length)));
    const startY = 56;
    /** @type {{ nodeId: ComponentId, yMid: number }[]} */
    const destTargets = [];
    dests.forEach((dest, i) => {
      const yPos = startY + i * (rowH + gap);
      svg.append(drawDestNode(dest, plan, 1336, yPos, 236, rowH));
      destTargets.push({ nodeId: DEST_NODES[dest.kind], yMid: Math.round(yPos + rowH / 2) });
    });

    if (v.hasSiem) {
      svg.append(
        svgEl('line', { x1: 1332, y1: obsY + 8, x2: 1574, y2: obsY + 8, stroke: 'var(--line)', 'stroke-width': 1, 'stroke-dasharray': '4 3' }),
        drawComponentCard('external-siem', plan, 1336, obsY + 26, 236, 110),
      );
    }

    // Dynamic Orthogonal Wires (zero step-badge/pill overlaps!)
    const callerOutY = byoIdp ? callerY + 205 : callerY + 64;
    const callerWireStart = byoIdp ? ['caller', 'idp-byo'] : ['caller'];
    /** @type {SVGGElement[]} */
    const wires = [];

    if (byoIdp) {
      wires.push(connector(`M 130 ${callerY + 128} L 130 ${callerY + 156}`, 'control', ['caller', 'idp-byo'], { pill: { x: 130, y: callerY + 142, text: 'SSO' } }));
    }

    const firstEdge = edgeIds[0];
    if (firstEdge && pos[firstEdge]) {
      const wireKind = v.gwDeferred ? 'gap' : 'flow';
      const edgeMidY = Math.round(pos[firstEdge].y + pos[firstEdge].h / 2);
      const pillY = Math.abs(callerOutY - edgeMidY) >= 44 ? Math.round((callerOutY + edgeMidY) / 2) : callerOutY - 18;
      wires.push(
        connector(`M 232 ${callerOutY} L 258 ${callerOutY} L 258 ${edgeMidY} L ${pos[firstEdge].x - 2} ${edgeMidY}`, wireKind, [.../** @type {ComponentId[]} */ (callerWireStart), firstEdge], {
          pill: { x: 258, y: pillY, text: v.geOnRuntime ? 'GE RPC' : byoIdp ? 'OIDC' : 'HTTPS' },
          step: { x: pos[firstEdge].x - 16, y: edgeMidY, n: 1 },
        }),
      );
      for (let i = 0; i < edgeIds.length - 1; i++) {
        const a = edgeIds[i];
        const b = edgeIds[i + 1];
        if (!a || !b || !pos[a] || !pos[b]) continue;
        const isGuard = b === 'model-armor' || b === 'semantic-gov';
        wires.push(
          connector(`M ${pos[a].x + pos[a].w} ${edgeMidY} L ${pos[b].x - 2} ${edgeMidY}`, isGuard ? 'flow' : wireKind, [a, b], {
            ...(b === 'model-armor' ? { step: { x: pos[b].x - 9, y: edgeMidY - 22, n: 2 } } : {}),
            ...(b === 'semantic-gov' ? { pill: { x: Math.round((pos[a].x + pos[a].w + pos[b].x) / 2), y: edgeMidY - 22, text: 'Judge' } } : {}),
          }),
        );
      }
      const handoffNode = pos['gateway-in'] ? 'gateway-in' : pos['apigee-edge'] ? 'apigee-edge' : firstEdge;
      const handoffBox = pos[handoffNode];
      if (handoffBox && pos.compute) {
        const hCx = Math.round(handoffBox.x + handoffBox.w / 2);
        const cmpCx = Math.round(pos.compute.x + pos.compute.w / 2);
        const elbowY = Math.round((handoffBox.y + handoffBox.h + rowAY) / 2) - 4;
        const straight = Math.abs(hCx - cmpCx) < 30;
        wires.push(
          connector(`M ${hCx} ${handoffBox.y + handoffBox.h} L ${hCx} ${elbowY} L ${cmpCx} ${elbowY} L ${cmpCx} ${rowAY - 2}`, v.gwDeferred ? 'gap' : 'flow', [handoffNode, 'compute'], {
            pill: { x: straight ? hCx : Math.round((hCx + cmpCx) / 2), y: straight ? handoffBox.y + handoffBox.h + 12 : elbowY, text: v.geOnRuntime ? 'GE Direct' : v.inGcp ? 'Ingress' : 'Boundary' },
            step: { x: cmpCx, y: straight ? rowAY - 11 : elbowY, n: 3 },
          }),
        );
      }
    } else if (pos.compute) {
      // Zero edge boxes (Tier-3 minimal / GE direct): connect directly with non-overlapping pill + step!
      const cmpY = Math.round(rowAY + 41);
      const pillY = Math.abs(callerOutY - cmpY) >= 44 ? Math.round((callerOutY + cmpY) / 2) : callerOutY - 18;
      wires.push(
        connector(`M 232 ${callerOutY} L 258 ${callerOutY} L 258 ${cmpY} L ${pos.compute.x - 2} ${cmpY}`, v.gwDeferred && !v.geOnRuntime ? 'gap' : 'flow', [.../** @type {ComponentId[]} */ (callerWireStart), 'compute'], {
          pill: { x: 258, y: pillY, text: v.geOnRuntime ? 'GE Direct' : 'Direct' },
          step: { x: pos.compute.x - 16, y: cmpY, n: 1 },
        }),
      );
    }

    // Optional 3LO Consent wire along y=(rowAY + 96) corridor: Caller -> Auth Manager
    if (plan.inputs.creds === 'user' && v.hasAuthManager && pos['auth-manager']) {
      const amX = Math.round(pos['auth-manager'].x + pos['auth-manager'].w / 2);
      const corrY = rowAY + 94;
      wires.push(
        connector(`M 232 ${callerY + 94} L 266 ${callerY + 94} L 266 ${corrY} L ${amX} ${corrY} L ${amX} ${rowBY - 2}`, 'control', ['caller', 'auth-manager'], {
          pill: { x: 266, y: Math.round((callerY + 94 + corrY) / 2), text: '3LO' },
          bidirectional: true,
        }),
      );
    }

    // Row A state wires
    const sFirst = regRowARight.find((c) => c === 'sessions' || c === 'spanner-dr');
    if (sFirst && pos[sFirst] && pos.compute) {
      wires.push(connector(`M ${pos.compute.x + pos.compute.w} ${rowAY + 41} L ${pos[sFirst].x - 2} ${rowAY + 41}`, 'control', ['compute', sFirst], { bidirectional: true }));
      if (v.hasMemoryBank && pos['memory-bank']) {
        wires.push(
          connector(`M ${pos[sFirst].x + pos[sFirst].w} ${rowAY + 41} L ${pos['memory-bank'].x - 2} ${rowAY + 41}`, 'control', [sFirst, 'memory-bank'], {
            bidirectional: true,
          }),
        );
      }
      if (v.hasSpannerDr && pos['spanner-dr'] && sFirst !== 'spanner-dr') {
        const leftNode = /** @type {ComponentId} */ (pos['memory-bank'] ? 'memory-bank' : sFirst);
        const leftBox = pos[leftNode];
        if (leftBox) {
          wires.push(connector(`M ${leftBox.x + leftBox.w} ${rowAY + 41} L ${pos['spanner-dr'].x - 2} ${rowAY + 41}`, 'control', [leftNode, 'spanner-dr']));
        }
      }
    }

    // Compute -> Identity (Federated SPIFFE / OIDC / IAM)
    wires.push(
      connector(`M ${colX[0] + 64} ${rowAY + 82} L ${colX[0] + 64} ${rowBY - 2}`, 'control', ['compute', 'identity'], {
        pill: { x: colX[0] + 64, y: rowAY + 98, text: federatedLabelFor('identity', plan) },
      }),
    );

    // Federated vs Brokered Auth Wires in Row B (elevated SPIFFE JWT arch never clips card border!)
    if (v.hasAuthManager && pos['auth-manager']) {
      const am = pos['auth-manager'];
      wires.push(
        connector(`M ${colX[0] + colW} ${rowBY + 41} L ${am.x - 2} ${rowBY + 41}`, 'control', ['identity', 'auth-manager']),
        connector(`M ${colX[0] + 178} ${rowBY} L ${colX[0] + 178} ${rowBY - 14} L ${am.x + 48} ${rowBY - 14} L ${am.x + 48} ${rowBY - 2}`, 'control', ['identity', 'auth-manager'], {
          pill: { x: Math.round((colX[0] + 178 + am.x + 48) / 2), y: rowBY - 14, text: 'SPIFFE' },
        }),
      );
      if (v.hasSecretManager && pos['secret-manager']) {
        wires.push(connector(`M ${am.x + am.w} ${rowBY + 41} L ${pos['secret-manager'].x - 2} ${rowBY + 41}`, 'control', ['auth-manager', 'secret-manager']));
      }
      if (pos['gateway-out']) {
        const gw = pos['gateway-out'];
        const midY = rowBY + 96;
        wires.push(
          connector(`M ${am.x + 48} ${rowBY + 82} L ${am.x + 48} ${midY} L ${gw.x + 178} ${midY} L ${gw.x + 178} ${rowCY - 2}`, 'control', ['auth-manager', 'gateway-out'], {
            pill: { x: Math.round((am.x + 48 + gw.x + 178) / 2), y: midY, text: plan.inputs.creds === 'user' ? 'Brokered 3LO' : 'Brokered 2LO' },
          }),
        );
      }
    } else if (v.hasHashiCorpVault && pos['hashicorp-vault']) {
      const hcv = pos['hashicorp-vault'];
      wires.push(
        connector(`M ${colX[0] + colW} ${rowBY + 41} L ${hcv.x - 2} ${rowBY + 41}`, 'control', ['identity', 'hashicorp-vault']),
        connector(`M ${colX[0] + 178} ${rowBY} L ${colX[0] + 178} ${rowBY - 14} L ${hcv.x + 56} ${rowBY - 14} L ${hcv.x + 56} ${rowBY - 2}`, 'control', ['identity', 'hashicorp-vault'], {
          pill: { x: Math.round((colX[0] + 178 + hcv.x + 56) / 2), y: rowBY - 14, text: 'SPIFFE JWT' },
        }),
      );
      if (pos['gateway-out']) {
        const gw = pos['gateway-out'];
        const midY = rowBY + 96;
        wires.push(
          connector(`M ${gw.x + 178} ${rowCY} L ${gw.x + 178} ${midY} L ${hcv.x + 112} ${midY} L ${hcv.x + 112} ${rowBY + 84}`, 'control', ['gateway-out', 'hashicorp-vault'], {
            pill: { x: Math.round((gw.x + 178 + hcv.x + 112) / 2), y: midY, text: 'Allowlist Vault' },
          }),
        );
      }
    } else if (v.hasSecretManager && pos['secret-manager']) {
      const sm = pos['secret-manager'];
      wires.push(
        connector(`M ${colX[0] + colW} ${rowBY + 41} L ${sm.x - 2} ${rowBY + 41}`, 'control', ['identity', 'secret-manager']),
        connector(`M ${colX[0] + 178} ${rowBY} L ${colX[0] + 178} ${rowBY - 14} L ${sm.x + 48} ${rowBY - 14} L ${sm.x + 48} ${rowBY - 2}`, 'control', ['identity', 'secret-manager'], {
          pill: { x: Math.round((colX[0] + 178 + sm.x + 48) / 2), y: rowBY - 14, text: 'IAM / WIF' },
        }),
      );
    }

    // Row C tools: Sandbox & Search/RAG Grounding wiring
    if (plan.inputs.sandbox && pos['sandbox-exec'] && pos.compute && rowCY > 0) {
      const sb = pos['sandbox-exec'];
      const corrY = rowBY + 96;
      wires.push(
        connector(`M ${colX[0] + 28} ${rowAY + 82} L ${colX[0] + 28} ${corrY} L ${sb.x + 90} ${corrY} L ${sb.x + 90} ${rowCY - 2}`, 'control', ['compute', 'sandbox-exec'], {
          pill: { x: sb.x + 90, y: corrY, text: 'PSC-I + Cloud NAT' },
        }),
      );
    }
    if (v.hasRag && pos['rag-grounding'] && pos.compute && rowCY > 0) {
      const rag = pos['rag-grounding'];
      const corrY = rowAY + 96;
      const ragDropX = Math.round(rag.x + rag.w / 2);
      wires.push(
        connector(`M ${colX[0] + 204} ${rowAY + 82} L ${colX[0] + 204} ${corrY} L ${ragDropX} ${corrY} L ${ragDropX} ${rowCY - 2}`, 'flow', ['compute', 'rag-grounding'], {
          pill: { x: ragDropX - 60, y: corrY, text: 'Ground' },
        }),
      );
    }

    // Step 4 & 5: Outbound Egress Gateway (or direct Compute) -> Destinations
    const trunkY = regBottom - 10;
    if (pos['gateway-out'] && rowCY > 0) {
      const gw = pos['gateway-out'];
      wires.push(
        connector(`M ${colX[0]} ${rowAY + 41} L 298 ${rowAY + 41} L 298 ${rowCY + 41} L ${gw.x - 2} ${rowCY + 41}`, plan.pillars.tools.verdict === 'defer' ? 'control' : 'flow', ['compute', 'gateway-out'], {
          step: { x: 298, y: rowBY + 41, n: 4 },
        }),
      );
      if (pos['sandbox-exec']) {
        wires.push(connector(`M ${gw.x + gw.w} ${rowCY + 41} L ${pos['sandbox-exec'].x - 2} ${rowCY + 41}`, 'control', ['gateway-out', 'sandbox-exec']));
      }
      destTargets.forEach((target, idx) => {
        wires.push(
          connector(`M ${gw.x + 112} ${rowCY + 82} L ${gw.x + 112} ${trunkY} L 1308 ${trunkY} L 1308 ${target.yMid} L 1334 ${target.yMid}`, 'flow', ['gateway-out', ...(pos.catalog ? [/** @type {ComponentId} */ ('catalog')] : []), target.nodeId], {
            ...(idx === destTargets.length - 1 ? { step: { x: 1308, y: trunkY, n: 5 } } : {}),
          }),
        );
      });
    } else if (pos.compute) {
      const sourceNode = v.hasApigeeEdge && pos['apigee-edge'] ? 'apigee-edge' : 'compute';
      const dropX = colX[0] + colW + 8;
      const wireKind = v.hasApigeeEdge ? 'flow' : 'gap';
      if (!v.hasApigeeEdge) {
        wires.push(
          connector(`M ${colX[0] + 54} ${rowBY + 82} L ${colX[0] + 54} ${trunkY} L ${dropX} ${trunkY}`, 'control', ['identity', 'model-endpoint'], {
            pill: { x: colX[0] + 138, y: trunkY, text: 'No Egress GW' },
          }),
        );
      }
      destTargets.forEach((target, idx) => {
        wires.push(
          connector(`M ${dropX} ${rowAY + 41} L ${dropX} ${trunkY} L 1308 ${trunkY} L 1308 ${target.yMid} L 1334 ${target.yMid}`, wireKind, [sourceNode, target.nodeId], {
            ...(idx === destTargets.length - 1 ? { step: { x: 1308, y: trunkY, n: 5 } } : {}),
          }),
        );
      });
    }

    // Security, Governance & Encryption Spanning Plane upward wires
    if (govH > 0) {
      const govWireY = govY - 7;
      if (pos['access-uap'] && pos['gateway-out']) {
        const uapCx = Math.round(pos['access-uap'].x + 80);
        wires.push(
          connector(`M ${uapCx} ${govY + 26} L ${uapCx} ${govWireY} L ${pos['gateway-out'].x + 56} ${govWireY} L ${pos['gateway-out'].x + 56} ${rowCY + 84}`, 'control', ['access-uap', 'gateway-out'], {
            pill: { x: uapCx, y: govWireY, text: 'UAP' },
          }),
        );
      }
      if (pos.catalog && pos['auth-manager']) {
        const catCx = Math.round(pos.catalog.x + pos.catalog.w / 2);
        wires.push(
          connector(`M ${pos['auth-manager'].x + 180} ${rowBY + 82} L ${pos['auth-manager'].x + 180} ${govWireY} L ${catCx} ${govWireY} L ${catCx} ${govY + 24}`, 'control', ['auth-manager', 'catalog'], {
            pill: { x: catCx, y: govWireY, text: 'Auth Bind' },
            bidirectional: true,
          }),
        );
      }
      if (pos['kms-ekm']) {
        const keyTag = plan.inputs.encryption === 'ekm' ? 'EKM' : 'CMEK';
        const kmsCx = Math.round(pos['kms-ekm'].x + pos['kms-ekm'].w / 2);
        const targetId = pos['secret-manager'] ? 'secret-manager' : pos['spanner-dr'] ? 'spanner-dr' : 'compute';
        if (pos[targetId]) {
          wires.push(
            connector(`M ${kmsCx} ${govY + 26} L ${kmsCx} ${govWireY} L ${pos[targetId].x + 150} ${govWireY} L ${pos[targetId].x + 150} ${pos[targetId].y + pos[targetId].h + 2}`, 'control', ['kms-ekm', targetId], {
              pill: { x: kmsCx, y: govWireY, text: keyTag },
            }),
          );
        }
      }
    }

    // Observability Foundation Bar wires
    const traceBox = pos['cloud-trace-log'];
    if (traceBox) {
      const traceTopX = Math.round(traceBox.x + traceBox.w / 2);
      const obsWireY = obsY - 7;
      wires.push(
        connector(`M 298 ${rowAY + 41} L 298 ${obsWireY} L ${traceTopX} ${obsWireY} L ${traceTopX} ${obsY + 24}`, 'control', ['compute', 'cloud-trace-log'], {
          pill: { x: 356, y: obsWireY, text: 'OTLP' },
          step: { x: traceTopX, y: obsWireY, n: 6 },
        }),
      );
      if (v.hasEvalEngine && pos['eval-engine']) {
        const evalBox = pos['eval-engine'];
        wires.push(
          connector(`M ${traceBox.x + traceBox.w} ${obsY + 81} L ${evalBox.x - 2} ${obsY + 81}`, 'control', ['cloud-trace-log', 'eval-engine'], {
            pill: { x: Math.round((traceBox.x + traceBox.w + evalBox.x) / 2), y: obsY + 60, text: 'Spans' },
          }),
        );
      }
      if (v.hasSiem && pos['log-router-pubsub']) {
        const lrBox = pos['log-router-pubsub'];
        const lrCx = Math.round(lrBox.x + lrBox.w / 2);
        wires.push(
          connector(`M ${traceTopX + 42} ${obsY + 26} L ${traceTopX + 42} ${obsWireY} L ${lrCx} ${obsWireY} L ${lrCx} ${obsY + 24}`, 'control', ['cloud-trace-log', 'log-router-pubsub'], {
            pill: { x: Math.round((traceTopX + 42 + lrCx) / 2), y: obsWireY, text: 'Log Sink' },
          }),
          connector(`M ${lrBox.x + lrBox.w} ${obsY + 81} L 1334 ${obsY + 81}`, 'control', ['log-router-pubsub', 'external-siem'], {
            pill: { x: 1300, y: obsY + 62, text: 'HEC' },
          }),
        );
      }
    }

    wireGroups = wires;
    svg.append(...wires);

    const r = plan.resilience;
    const stack = `${fwShort} on ${hostLabel} (${plan.inputs.region})`;
    svg.append(
      svgEl(
        'g',
        { 'data-live-only': 'true' },
        svgEl('rect', { x: 16, y: footerY, width: 1568, height: 34, rx: 6, class: 'svg-footer-bg' }),
        svgEl('text', { x: 28, y: footerY + 21, class: 'svg-footer-text' }, `${stack} · ${plan.pillars.model.selectedOption.shortName} · ${CRITICALITY_SHORT[plan.inputs.criticality]} · ${r.rpoTarget}/${r.rtoTarget}`),
        svgEl('text', { x: 1572, y: footerY + 21, 'text-anchor': 'end', class: 'svg-footer-muted' }, `A = Allowed · S = Screened · J = Judged · Checked ${CHECKED_ON}`),
      ),
    );
  };

  /**
   * Multi-Region Enterprise Desktop View (`1880x*`, dynamic height):
   * - Wide Spanning Horizontal Planes across Primary & Standby:
   *   1) `GLOBAL EDGE & ROUTING` (top across Primary + Standby)
   *   2) `PRIMARY REGION` + `STANDBY REGION` (regional runtime, identity, secrets, Search & RAG, memory)
   *   3) `MULTI-REGION DURABLE STATE` (`spanner-dr` wide horizontal bar directly underneath BOTH regions)
   *   4) `SECURITY, GOVERNANCE & ENCRYPTION` (`access-uap`, `catalog`, `kms-ekm`)
   *   5) `OBSERVABILITY, AUDIT & EVALUATION` (`cloud-trace-log`, `eval-engine`, `log-router-pubsub` -> `External SIEM`)
   * @param {Plan} plan
   */
  const renderMultiRegionDesktop = (plan) => {
    const v = stageVisibility(plan);
    const secReg = plan.secondaryRegion ?? 'us-east1';
    const regionDesc = `${plan.inputs.region} + ${secReg}`;
    const fwShort = capitalize(FRAMEWORK_SHORT[plan.inputs.framework]);
    const hostLabel = v.inGcp ? hostShort(plan.inputs.host) : 'Outside Google Cloud';
    const isCustEng = plan.resilience.haMode === 'customer-engineered';
    const byoIdp = plan.inputs.idpStack === 'byo-idp';

    svg.setAttribute('data-export-title', `Google Cloud Multi-Region Reference Architecture · ${fwShort} on ${hostLabel} (${regionDesc})`);
    svg.setAttribute(
      'data-export-subtitle',
      `${CRITICALITY_SHORT[plan.inputs.criticality]} · ${isCustEng ? 'Engineered HA/DR' : v.inGcp ? 'Native HA/DR' : 'Hybrid HA/DR'} · Blueprint ${plan.resilience.rpoTarget}/${plan.resilience.rtoTarget} · Checked ${CHECKED_ON}`,
    );

    const boxes = edgeBoxes(plan);
    /** @type {ComponentId[]} */
    const mrRowA = [];
    if (v.hasGatewayIn) mrRowA.push('gateway-in');
    if (v.hasModelArmor) mrRowA.push('model-armor');
    if (v.hasSemanticGov) mrRowA.push('semantic-gov');

    /** @type {ComponentId[]} */
    const mrRowC = [];
    if (v.hasAuthManager) mrRowC.push('auth-manager');
    if (v.hasHashiCorpVault) mrRowC.push('hashicorp-vault');
    else if (v.hasSecretManager) mrRowC.push('secret-manager');
    if (v.hasRag) mrRowC.push('rag-grounding');

    const hasRowD = v.hasGatewayOut || plan.inputs.sandbox || v.hasMemoryBank;

    /** @type {ComponentId[]} */
    const govIds = [];
    if (v.hasAccessUap) govIds.push('access-uap');
    if (v.hasCatalog) govIds.push('catalog');
    if (v.hasKmsEkm) govIds.push('kms-ekm');

    /** @type {ComponentId[]} */
    const obsIds = ['cloud-trace-log'];
    if (v.hasEvalEngine) obsIds.push('eval-engine');
    if (v.hasSiem) obsIds.push('log-router-pubsub');

    let curY = 48;
    const edgeY = curY;
    const edgeH = boxes.length > 0 ? 102 : 70;
    curY += edgeH + 14;

    const regTop = curY;
    let rY = regTop + 26;
    const rowAY = mrRowA.length > 0 ? rY : 0;
    if (rowAY > 0) rY += 102;
    const rowBY = rY;
    rY += 102;
    const rowCY = mrRowC.length > 0 ? rY : 0;
    if (rowCY > 0) rY += 102;
    const rowDY = hasRowD ? rY : 0;
    if (rowDY > 0) rY += 94;
    const regBottom = rY + 8;
    const regH = regBottom - regTop;
    curY = regBottom + 14;

    const drY = curY;
    const drH = v.hasSpannerDr ? 86 : 0;
    if (drH > 0) curY += drH + 14;

    const govY = curY;
    const govH = govIds.length > 0 ? 104 : 0;
    if (govH > 0) curY += govH + 14;

    const obsY = curY;
    const obsH = 128;
    curY += obsH;

    const gcpBottom = curY + 12;
    const gcpH = gcpBottom - 12;
    const footerY = gcpBottom + 10;
    currentVw = 1880;
    currentVh = Math.max(780, footerY + 46);
    svg.setAttribute('viewBox', `0 0 ${currentVw} ${currentVh}`);
    const style = svgEl('style', { 'data-svg-styles': '' }, SVG_CSS);
    svg.replaceChildren(style, renderDefs(), svgEl('rect', { x: 0, y: 0, width: currentVw, height: currentVh, class: 'svg-bg' }));

    // 1. CLIENT ZONE (x=16..244, w=228)
    svg.append(
      svgEl('rect', { x: 16, y: 12, width: 228, height: gcpH, rx: 8, class: 'svg-ext-zone' }),
      svgEl('text', { x: 26, y: 30, class: 'svg-zone-title' }, 'CLIENT'),
    );
    const callerY = byoIdp ? Math.min(180, Math.round(gcpH * 0.22)) : Math.max(120, Math.round(regTop + 60));
    svg.append(drawCallerCard(plan, 28, callerY, 204, 128));
    if (byoIdp) {
      svg.append(drawComponentCard('idp-byo', plan, 28, callerY + 158, 204, 94));
    }

    const keyY = gcpBottom - 84;
    svg.append(
      svgEl(
        'g',
        { 'data-live-only': 'true' },
        svgEl('text', { x: 26, y: keyY, class: 'svg-zone-title' }, 'TRAFFIC KEY'),
        svgEl('path', { d: `M 26 ${keyY + 20} L 50 ${keyY + 20}`, class: 'svg-wire-flow', 'marker-end': 'url(#arrow-primary)' }),
        svgEl('text', { x: 58, y: keyY + 24, class: 'svg-micro-muted' }, 'Primary flow'),
        svgEl('path', { d: `M 26 ${keyY + 42} L 50 ${keyY + 42}`, class: 'svg-wire-control', 'marker-end': 'url(#arrow-control)' }),
        svgEl('text', { x: 58, y: keyY + 46, class: 'svg-micro-muted' }, 'Failover, federated & logs'),
        svgEl('path', { d: `M 26 ${keyY + 64} L 50 ${keyY + 64}`, class: 'svg-wire-gap', 'marker-end': 'url(#arrow-gap)' }),
        svgEl('text', { x: 58, y: keyY + 68, class: 'svg-micro-muted' }, 'Unscreened / no gateway'),
      ),
    );

    // 2. GOOGLE CLOUD MULTI-REGION BOUNDARY (x=276..1556, w=1280)
    svg.append(
      svgEl('rect', { x: 276, y: 12, width: 1280, height: gcpH, rx: 8, class: 'svg-gcp-zone' }),
      svgEl('path', { d: 'M 276 38 L 276 20 Q 276 12 284 12 L 1548 12 Q 1556 12 1556 20 L 1556 38 Z', class: 'svg-gcp-header' }),
      svgEl('circle', { cx: 289, cy: 25, r: 2.5, fill: '#ea4335' }),
      svgEl('circle', { cx: 296, cy: 25, r: 2.5, fill: '#fbbc04' }),
      svgEl('circle', { cx: 303, cy: 25, r: 2.5, fill: '#34a853' }),
      svgEl('circle', { cx: 310, cy: 25, r: 2.5, fill: '#ffffff' }),
      svgEl('text', { x: 320, y: 29, class: 'svg-gcp-header-text' }, v.inGcp ? 'Google Cloud · Multi-Region Topology' : 'Google Cloud Multi-Region Boundary'),
      svgEl('text', { x: 1542, y: 29, 'text-anchor': 'end', class: 'svg-gcp-header-meta' }, clipText(`Project: ${plan.inputs.project} · ${regionDesc}${plan.inputs.vpcsc ? ' · VPC-SC' : ''}`, 72)),
    );

    // Spanning Band 1: GLOBAL EDGE & ROUTING (full width across Primary + Standby)
    /** @type {number[]} */
    const edgeBottomCenterX = [];
    if (boxes.length > 0) {
      svg.append(drawSpanningPlane(288, edgeY, 1256, edgeH, 'GLOBAL EDGE & ROUTING', 'tone-gateway'));
      const totalEdgeW = 1224;
      const eGap = 20;
      const widths =
        boxes.length === 1
          ? [540]
          : boxes.length === 2
            ? [340, totalEdgeW - 340 - eGap]
            : [272, 430, totalEdgeW - 272 - 430 - 2 * eGap];
      let curX = 304;
      const boxY = edgeY + 26;
      boxes.forEach((b, idx) => {
        const bw = widths[idx] ?? 320;
        const aria = `${b.name}: ${b.sub}`;
        const g = makeNodeGroup(b.id, aria, 'is-recommended');
        const pw = b.pill ? Math.round(b.pill.length * 6.4 + 16) : 0;
        const titleMax = Math.max(14, Math.floor((bw - 48 - (pw ? pw + 12 : 0)) / 8.0));
        g.append(
          svgEl('title', undefined, aria),
          svgEl('rect', { x: curX, y: boxY, width: bw, height: 66, rx: 6, class: 'svg-box' }),
          leftAccentBar(curX, boxY, 66, 4.5),
          drawGcpGlyph(b.glyph, curX + 12, boxY + 22, 22),
          svgEl('text', { x: curX + 42, y: boxY + 24, class: 'svg-title' }, clipText(b.name, titleMax)),
          svgEl('text', { x: curX + 42, y: boxY + 46, class: 'svg-sub' }, clipText(b.sub, Math.floor((bw - 52) / 6.3))),
        );
        if (b.pill) {
          const cls = b.warn ? 'svg-badge-warn' : 'svg-badge-info';
          const tCls = b.warn ? 'svg-badge-warn-text' : 'svg-badge-info-text';
          g.append(
            svgEl('rect', { x: curX + bw - pw - 8, y: boxY + 6, width: pw, height: 16, rx: 8, class: cls }),
            svgEl('text', { x: curX + bw - pw / 2 - 8, y: boxY + 17, 'text-anchor': 'middle', class: tCls }, b.pill),
          );
        }
        svg.append(g);
        edgeBottomCenterX.push(Math.round(curX + bw / 2));
        if (idx < boxes.length - 1) {
          svg.append(
            svgEl('path', {
              d: `M ${curX + bw} ${boxY + 33} L ${curX + bw + eGap - 2} ${boxY + 33}`,
              class: 'svg-wire-flow',
              'marker-end': 'url(#arrow-primary)',
            }),
          );
        }
        curX += bw + eGap;
      });
    } else {
      svg.append(
        svgEl('rect', { x: 288, y: edgeY, width: 1256, height: edgeH, rx: 7, class: 'svg-standby-zone' }),
        svgEl('text', { x: 916, y: edgeY + 30, 'text-anchor': 'middle', class: 'svg-title' }, v.geOnRuntime ? 'Internal Invocation (No Public Edge / ALB / Cloud Armor)' : 'Direct Runtime Routing (Public Edge & Gateways Deferred)'),
        svgEl('text', { x: 916, y: edgeY + 52, 'text-anchor': 'middle', class: 'svg-sub' }, v.geOnRuntime ? 'Gemini Enterprise invokes Agent Runtime directly in Primary & Standby regions' : 'Upgrade out of Tier 3 prototype to insert Cloud Armor, Ingress Gateway, and Model Armor'),
      );
    }

    // Side-by-side Primary (x=288..982) + Standby (x=1016..1544) Regions
    svg.append(
      svgEl('rect', { x: 288, y: regTop, width: 694, height: regH, rx: 7, class: 'svg-project-zone' }),
      svgEl('text', { x: 300, y: regTop + 17, class: 'svg-zone-title' }, `PRIMARY REGION · ${plan.inputs.region.toUpperCase()}`),
      svgEl('rect', { x: 1016, y: regTop, width: 528, height: regH, rx: 7, class: 'svg-standby-zone' }),
      svgEl('text', { x: 1028, y: regTop + 17, class: 'svg-zone-title' }, `STANDBY REGION · ${secReg.toUpperCase()}`),
    );

    const pX = /** @type {const} */ ([308, 530, 752]);
    const pW = 208;
    const cardH = 80;
    /** @type {Record<string, { x: number, y: number, w: number, h: number }>} */
    const pPos = {};

    if (rowAY > 0) {
      mrRowA.forEach((cid, idx) => {
        const cx = pX[idx] ?? pX[0];
        pPos[cid] = { x: cx, y: rowAY, w: pW, h: cardH };
        svg.append(drawComponentCard(cid, plan, cx, rowAY, pW, cardH));
      });
    }

    pPos.compute = { x: pX[0], y: rowBY, w: pW, h: cardH };
    pPos.identity = { x: pX[1], y: rowBY, w: pW, h: cardH };
    svg.append(
      drawComponentCard('compute', plan, pX[0], rowBY, pW, cardH),
      drawComponentCard('identity', plan, pX[1], rowBY, pW, cardH),
    );
    if (v.hasSessions) {
      pPos.sessions = { x: pX[2], y: rowBY, w: pW, h: cardH };
      svg.append(drawComponentCard('sessions', plan, pX[2], rowBY, pW, cardH));
    }

    if (rowCY > 0) {
      mrRowC.forEach((cid, idx) => {
        const cx = pX[idx] ?? pX[0];
        pPos[cid] = { x: cx, y: rowCY, w: pW, h: cardH };
        svg.append(drawComponentCard(cid, plan, cx, rowCY, pW, cardH));
      });
    }

    if (rowDY > 0) {
      if (v.hasGatewayOut) {
        pPos['gateway-out'] = { x: pX[0], y: rowDY, w: pW, h: cardH };
        svg.append(drawComponentCard('gateway-out', plan, pX[0], rowDY, pW, cardH));
      }
      if (plan.inputs.sandbox) {
        pPos['sandbox-exec'] = { x: pX[1], y: rowDY, w: pW, h: cardH };
        svg.append(drawComponentCard('sandbox-exec', plan, pX[1], rowDY, pW, cardH));
      }
      if (v.hasMemoryBank) {
        pPos['memory-bank'] = { x: pX[2], y: rowDY, w: pW, h: cardH };
        svg.append(drawComponentCard('memory-bank', plan, pX[2], rowDY, pW, cardH));
      }
    }

    // Standby Region mirrored GCP cards
    const sX = /** @type {const} */ ([1028, 1286]);
    const sW = 246;
    if (rowAY > 0) {
      if (v.hasGatewayIn) svg.append(drawStandbyCard('gateway-in', 'Standby Gateway', componentDisplay(plan, 'gateway-in').product, `Region: ${secReg}`, sX[0], rowAY, sW, cardH));
      if (v.hasModelArmor) svg.append(drawStandbyCard('model-armor', 'Standby Model Armor', componentDisplay(plan, 'model-armor').product, `Synced to ${secReg}`, sX[v.hasGatewayIn ? 1 : 0] ?? sX[0], rowAY, sW, cardH));
    }
    svg.append(
      drawStandbyCard('compute', 'Standby Compute', `${fwShort} on ${hostLabel}`, `Region: ${secReg}`, sX[0], rowBY, sW, cardH),
      drawStandbyCard('identity', 'Standby Identity', v.inGcp && isCustEng ? 'principalSet:// IAM' : componentDisplay(plan, 'identity').product, 'Regional Auth / WIF', sX[1], rowBY, sW, cardH),
    );
    if (rowCY > 0) {
      let sC = 0;
      if (v.hasAuthManager) {
        svg.append(drawStandbyCard('auth-manager', 'Standby Auth Mgr', 'Agent Auth Manager', `Synced to ${secReg}`, sX[sC] ?? sX[0], rowCY, sW, cardH));
        sC++;
      }
      if (v.hasHashiCorpVault || v.hasSecretManager) {
        const vGlyph = v.hasHashiCorpVault ? 'hashicorp-vault' : 'secret-manager';
        const vProd = v.hasHashiCorpVault ? 'HashiCorp Vault' : 'Secret Manager';
        const vSub = v.hasHashiCorpVault ? 'Dynamic Lease' : 'Regional Vault';
        svg.append(drawStandbyCard(vGlyph, 'Standby Secrets', vProd, vSub, sX[sC] ?? sX[0], rowCY, sW, cardH));
        sC++;
      }
      if (v.hasRag && sC < 2) {
        const ragD = componentDisplay(plan, 'rag-grounding');
        svg.append(drawStandbyCard('rag-grounding', `Standby ${ragD.title}`, ragD.product, `Failover index · ${secReg}`, sX[sC] ?? sX[1], rowCY, sW, cardH));
      }
    }
    if (rowDY > 0 && v.hasGatewayOut) {
      svg.append(drawStandbyCard('gateway-out', 'Standby Egress Gateway', componentDisplay(plan, 'gateway-out').product, 'Bound to Global UAP', sX[0], rowDY, 504, cardH));
    }

    // Spanning Band 2: MULTI-REGION DURABLE STATE (wide spanner-dr bar spanning BOTH Primary & Standby!)
    /** @type {Record<string, { x: number, y: number, w: number, h: number }>} */
    const spPos = {};
    if (drH > 0) {
      svg.append(drawSpanningPlane(288, drY, 1256, drH, 'MULTI-REGION DURABLE STATE', 'tone-memory'));
      spPos['spanner-dr'] = { x: 304, y: drY + 26, w: 1224, h: 50 };
      svg.append(drawComponentCard('spanner-dr', plan, 304, drY + 26, 1224, 50));
    }

    // Spanning Band 3: SECURITY, GOVERNANCE & ENCRYPTION (wide spanning cards)
    if (govH > 0) {
      svg.append(drawSpanningPlane(288, govY, 1256, govH, 'SECURITY, GOVERNANCE & ENCRYPTION', 'tone-identity'));
      const gGap = 18;
      const gW = Math.min(602, Math.floor((1224 - (govIds.length - 1) * gGap) / govIds.length));
      govIds.forEach((cid, i) => {
        const cx = 304 + i * (gW + gGap);
        spPos[cid] = { x: cx, y: govY + 26, w: gW, h: 68 };
        svg.append(drawComponentCard(cid, plan, cx, govY + 26, gW, 68));
      });
    }

    // Spanning Band 4: OBSERVABILITY, AUDIT & EVALUATION (full-width horizontal foundation bar)
    svg.append(drawSpanningPlane(288, obsY, 1256, obsH, 'OBSERVABILITY, AUDIT & EVALUATION', 'tone-eval'));
    const oGap = 18;
    const oW = Math.min(602, Math.floor((1224 - (obsIds.length - 1) * oGap) / obsIds.length));
    obsIds.forEach((cid, i) => {
      const cx = 304 + i * (oW + oGap);
      spPos[cid] = { x: cx, y: obsY + 26, w: oW, h: 90 };
      svg.append(drawComponentCard(cid, plan, cx, obsY + 26, oW, 90));
    });

    // 3. DESTINATIONS & EXTERNAL SIEM ZONE (x=1584..1864, w=280)
    svg.append(
      svgEl('rect', { x: 1584, y: 12, width: 280, height: gcpH, rx: 8, class: 'svg-ext-zone' }),
      svgEl('text', { x: 1596, y: 30, class: 'svg-zone-title' }, 'DESTINATIONS'),
      svgEl('text', { x: 1794, y: 30, 'text-anchor': 'middle', class: 'svg-micro-muted' }, 'A'),
      svgEl('text', { x: 1816, y: 30, 'text-anchor': 'middle', class: 'svg-micro-muted' }, 'S'),
      svgEl('text', { x: 1838, y: 30, 'text-anchor': 'middle', class: 'svg-micro-muted' }, 'J'),
      svgEl('line', { x1: 1592, y1: 39, x2: 1854, y2: 39, stroke: 'var(--line)', 'stroke-width': 1 }),
    );

    const dests = listDestinations(plan);
    const maxDestH = v.hasSiem ? Math.max(240, obsY - 68) : gcpH - 54;
    const gap = 12;
    const rowH = Math.min(92, Math.floor((maxDestH - (dests.length - 1) * gap) / Math.max(1, dests.length)));
    const startY = 56;
    /** @type {{ nodeId: ComponentId, yMid: number }[]} */
    const destTargets = [];
    dests.forEach((dest, i) => {
      const yPos = startY + i * (rowH + gap);
      svg.append(drawDestNode(dest, plan, 1598, yPos, 252, rowH));
      destTargets.push({ nodeId: DEST_NODES[dest.kind], yMid: Math.round(yPos + rowH / 2) });
    });

    if (v.hasSiem) {
      svg.append(
        svgEl('line', { x1: 1592, y1: obsY + 8, x2: 1854, y2: obsY + 8, stroke: 'var(--line)', 'stroke-width': 1, 'stroke-dasharray': '4 3' }),
        drawComponentCard('external-siem', plan, 1598, obsY + 26, 252, 90),
      );
    }

    // Multi-Region Dynamic Wires across Spanning Planes
    const callerOutY = byoIdp ? callerY + 205 : callerY + 64;
    const callerWireStart = byoIdp ? ['caller', 'idp-byo'] : ['caller'];
    /** @type {SVGGElement[]} */
    const wires = [];

    if (byoIdp) {
      wires.push(connector(`M 130 ${callerY + 128} L 130 ${callerY + 156}`, 'control', ['caller', 'idp-byo'], { pill: { x: 130, y: callerY + 142, text: 'SSO' } }));
    }

    if (boxes.length > 0) {
      const lastEdgeX = edgeBottomCenterX[edgeBottomCenterX.length - 1] ?? 1200;
      const lastEdgeNode = boxes[boxes.length - 1]?.id ?? 'global-alb';
      const eMidY = edgeY + 59;
      wires.push(
        connector(`M 232 ${callerOutY} L 258 ${callerOutY} L 258 ${eMidY} L 302 ${eMidY}`, 'flow', [.../** @type {ComponentId[]} */ (callerWireStart), boxes[0]?.id ?? 'cloud-armor'], {
          pill: { x: 258, y: Math.round((callerOutY + eMidY) / 2), text: byoIdp ? 'OIDC' : 'HTTPS' },
          step: { x: 288, y: eMidY, n: 1 },
        }),
      );
      const mrTarget = mrRowA[0];
      const handoffY = edgeY + edgeH + 4;
      if (mrTarget && pPos[mrTarget] && rowAY > 0) {
        const tCx = Math.round(pPos[mrTarget].x + pPos[mrTarget].w / 2);
        wires.push(
          connector(`M ${lastEdgeX} ${edgeY + 92} L ${lastEdgeX} ${handoffY} L ${tCx} ${handoffY} L ${tCx} ${rowAY - 2}`, 'flow', [lastEdgeNode, mrTarget], {
            step: { x: tCx, y: handoffY, n: 2 },
          }),
        );
      } else {
        wires.push(
          connector(`M ${lastEdgeX} ${edgeY + 92} L ${lastEdgeX} ${handoffY} L 298 ${handoffY} L 298 ${rowBY + 40} L 306 ${rowBY + 40}`, 'flow', [lastEdgeNode, 'compute'], {
            step: { x: 298, y: rowBY - 12, n: 2 },
          }),
        );
      }
      wires.push(
        connector(`M ${lastEdgeX} ${edgeY + 92} L ${lastEdgeX} ${handoffY} L 1151 ${handoffY} L 1151 ${rowAY > 0 ? rowAY - 2 : rowBY - 2}`, 'control', [lastEdgeNode, 'compute'], {
          pill: { x: 1151, y: handoffY, text: 'Failover' },
        }),
      );
    } else {
      const cmpMidY = rowBY + 40;
      wires.push(
        connector(`M 232 ${callerOutY} L 258 ${callerOutY} L 258 ${cmpMidY} L 306 ${cmpMidY}`, v.gwDeferred && !v.geOnRuntime ? 'gap' : 'flow', [.../** @type {ComponentId[]} */ (callerWireStart), 'compute'], {
          pill: { x: 258, y: Math.round((callerOutY + cmpMidY) / 2), text: v.geOnRuntime ? 'GE Direct' : 'Direct' },
          step: { x: 292, y: cmpMidY, n: 1 },
        }),
      );
    }

    // Row A sequence & handoff to Compute
    if (rowAY > 0) {
      for (let i = 0; i < mrRowA.length - 1; i++) {
        const a = mrRowA[i];
        const b = mrRowA[i + 1];
        if (!a || !b || !pPos[a] || !pPos[b]) continue;
        wires.push(connector(`M ${pPos[a].x + pW} ${rowAY + 40} L ${pPos[b].x - 2} ${rowAY + 40}`, 'flow', [a, b]));
      }
      const mrIng = pPos['gateway-in'] ? 'gateway-in' : pPos['model-armor'] ? 'model-armor' : undefined;
      if (mrIng && pPos[mrIng]) {
        const ingBox = pPos[mrIng];
        const corrY = rowAY + 91;
        wires.push(
          connector(`M ${ingBox.x + 104} ${rowAY + cardH} L ${ingBox.x + 104} ${corrY} L ${pX[0] + 104} ${corrY} L ${pX[0] + 104} ${rowBY - 2}`, 'flow', [mrIng, 'compute'], {
            step: { x: pX[0] + 74, y: corrY, n: 3 },
          }),
        );
      }
    }

    // IaC Sync between Primary & Standby + Compute -> Identity (Federated SPIFFE/OIDC/IAM)
    wires.push(
      connector(`M 982 ${rowBY + 40} L 1014 ${rowBY + 40}`, 'control', ['compute', 'identity'], {
        pill: { x: 998, y: rowBY + 18, text: 'IaC Sync' },
        bidirectional: true,
      }),
      connector(`M ${pX[0] + pW} ${rowBY + 40} L ${pX[1] - 2} ${rowBY + 40}`, 'control', ['compute', 'identity']),
      connector(`M ${pX[0] + 150} ${rowBY} L ${pX[0] + 150} ${rowBY - 12} L ${pX[1] + 64} ${rowBY - 12} L ${pX[1] + 64} ${rowBY - 2}`, 'control', ['compute', 'identity'], {
        pill: { x: Math.round((pX[0] + 150 + pX[1] + 64) / 2), y: rowBY - 12, text: federatedLabelFor('identity', plan) },
      }),
    );

    // Row C Auth Manager / Secret Manager / HashiCorp Vault / Search & RAG wiring
    if (rowCY > 0) {
      const midBC = rowBY + cardH + 11;
      if (v.hasAuthManager && pPos['auth-manager']) {
        const am = pPos['auth-manager'];
        wires.push(
          connector(`M ${pX[1] + 50} ${rowBY + cardH} L ${pX[1] + 50} ${midBC} L ${am.x + 104} ${midBC} L ${am.x + 104} ${rowCY - 2}`, 'control', ['identity', 'auth-manager'], {
            pill: { x: am.x + 178, y: midBC, text: 'SPIFFE' },
          }),
        );
        if (v.hasSecretManager && pPos['secret-manager']) {
          wires.push(connector(`M ${am.x + pW} ${rowCY + 40} L ${pPos['secret-manager'].x - 2} ${rowCY + 40}`, 'control', ['auth-manager', 'secret-manager']));
        }
        if (pPos['gateway-out'] && rowDY > 0) {
          wires.push(
            connector(`M ${am.x + 104} ${rowCY + cardH} L ${am.x + 104} ${rowDY - 2}`, 'control', ['auth-manager', 'gateway-out'], {
              pill: { x: am.x + 104, y: rowCY + cardH + 11, text: plan.inputs.creds === 'user' ? 'Brokered 3LO' : 'Brokered 2LO' },
            }),
          );
        }
        if (plan.inputs.creds === 'user') {
          wires.push(
            connector(`M 232 ${callerY + 62} L 266 ${callerY + 62} L 266 ${rowCY + 30} L ${am.x - 2} ${rowCY + 30}`, 'control', ['caller', 'auth-manager'], {
              pill: { x: 266, y: Math.round((callerY + 62 + rowCY + 30) / 2), text: '3LO' },
              bidirectional: true,
            }),
          );
        }
      } else if (v.hasHashiCorpVault && pPos['hashicorp-vault']) {
        const hcv = pPos['hashicorp-vault'];
        wires.push(
          connector(`M ${pX[1] + 50} ${rowBY + cardH} L ${pX[1] + 50} ${midBC} L ${hcv.x + 104} ${midBC} L ${hcv.x + 104} ${rowCY - 2}`, 'control', ['identity', 'hashicorp-vault'], {
            pill: { x: Math.round((pX[1] + 50 + hcv.x + 104) / 2), y: midBC, text: 'SPIFFE JWT' },
          }),
        );
        if (pPos['gateway-out'] && rowDY > 0) {
          const midCD = rowCY + cardH + 11;
          wires.push(
            connector(`M ${pPos['gateway-out'].x + 168} ${rowDY} L ${pPos['gateway-out'].x + 168} ${midCD} L ${hcv.x + 104} ${midCD} L ${hcv.x + 104} ${rowCY + cardH + 2}`, 'control', ['gateway-out', 'hashicorp-vault'], {
              pill: { x: Math.round((pPos['gateway-out'].x + 168 + hcv.x + 104) / 2), y: midCD, text: 'Allowlist Vault' },
            }),
          );
        }
      } else if (v.hasSecretManager && pPos['secret-manager']) {
        const sm = pPos['secret-manager'];
        wires.push(
          connector(`M ${pX[1] + 50} ${rowBY + cardH} L ${pX[1] + 50} ${midBC} L ${sm.x + 104} ${midBC} L ${sm.x + 104} ${rowCY - 2}`, 'control', ['identity', 'secret-manager'], {
            pill: { x: Math.round((pX[1] + 50 + sm.x + 104) / 2), y: midBC, text: 'IAM / WIF' },
          }),
        );
      }
      if (v.hasRag && pPos['rag-grounding']) {
        const rag = pPos['rag-grounding'];
        wires.push(
          connector(`M ${pX[0] + 188} ${rowBY + cardH} L ${pX[0] + 188} ${midBC - 3} L ${rag.x + 40} ${midBC - 3} L ${rag.x + 40} ${rowCY - 2}`, 'flow', ['compute', 'rag-grounding'], {
            pill: { x: rag.x + 40, y: midBC - 3, text: 'Ground' },
          }),
        );
      }
    }

    // Multi-region Sessions & Memory Bank wiring (Compute <-> Sessions <-> Memory Bank)
    if (v.hasSessions && pPos.sessions) {
      const ses = pPos.sessions;
      const sesLaneY = rowBY - 12;
      wires.push(
        connector(`M ${pX[0] + 184} ${rowBY} L ${pX[0] + 184} ${sesLaneY} L ${ses.x + 104} ${sesLaneY} L ${ses.x + 104} ${rowBY - 2}`, 'control', ['compute', 'sessions'], {
          pill: { x: ses.x + 104, y: sesLaneY, text: 'Sessions' },
          bidirectional: true,
        }),
      );
    }
    if (v.hasMemoryBank && pPos['memory-bank'] && rowDY > 0) {
      const mb = pPos['memory-bank'];
      if (v.hasSessions && pPos.sessions) {
        const mbCorridorX = pX[2] + pW + 10;
        wires.push(
          connector(
            `M ${pX[2] + pW} ${rowBY + 52} L ${mbCorridorX} ${rowBY + 52} L ${mbCorridorX} ${rowDY + 40} L ${mb.x + pW + 2} ${rowDY + 40}`,
            'control',
            ['sessions', 'memory-bank'],
            {
              pill: { x: mbCorridorX - 38, y: rowDY - 10, text: 'Ingest / Recall' },
              bidirectional: true,
            },
          ),
        );
      } else {
        wires.push(
          connector(`M ${pX[0] + 172} ${rowBY + cardH} L ${pX[0] + 172} ${rowDY - 10} L ${mb.x + 104} ${rowDY - 10} L ${mb.x + 104} ${rowDY - 2}`, 'control', ['compute', 'memory-bank'], {
            pill: { x: mb.x + 104, y: rowDY - 10, text: 'Memory' },
            bidirectional: true,
          }),
        );
      }
    }

    // Egress / Outbound Wiring -> Destinations (Step 4 & Step 5)
    const trunkY = regBottom - 8;
    if (pPos['gateway-out'] && rowDY > 0) {
      wires.push(
        connector(`M ${pX[0]} ${rowBY + 40} L 298 ${rowBY + 40} L 298 ${rowDY + 40} L ${pX[0] - 2} ${rowDY + 40}`, plan.pillars.tools.verdict === 'defer' ? 'control' : 'flow', ['compute', 'gateway-out'], {
          step: { x: 298, y: rowCY > 0 ? rowCY + 40 : Math.round((rowBY + rowDY) / 2) + 40, n: 4 },
        }),
      );
      if (plan.inputs.sandbox && pPos['sandbox-exec']) {
        wires.push(connector(`M ${pX[0] + pW} ${rowDY + 40} L ${pX[1] - 2} ${rowDY + 40}`, 'control', ['gateway-out', 'sandbox-exec']));
      }
      destTargets.forEach((target, idx) => {
        wires.push(
          connector(`M ${pX[0] + 54} ${rowDY + cardH} L ${pX[0] + 54} ${trunkY} L 1568 ${trunkY} L 1568 ${target.yMid} L 1596 ${target.yMid}`, 'flow', ['gateway-out', ...(spPos.catalog ? [/** @type {ComponentId} */ ('catalog')] : []), target.nodeId], {
            ...(idx === destTargets.length - 1 ? { step: { x: 1568, y: trunkY, n: 5 } } : {}),
          }),
        );
      });
    } else {
      const srcNode = v.hasApigeeEdge && boxes.length ? 'apigee-edge' : 'compute';
      const wKind = v.hasApigeeEdge ? 'flow' : 'gap';
      destTargets.forEach((target, idx) => {
        wires.push(
          connector(`M 298 ${rowBY + 40} L 298 ${trunkY} L 1568 ${trunkY} L 1568 ${target.yMid} L 1596 ${target.yMid}`, wKind, [srcNode, target.nodeId], {
            ...(idx === destTargets.length - 1 ? { step: { x: 1568, y: trunkY, n: 5 } } : {}),
          }),
        );
      });
    }

    // Multi-Region Durable State Plane drops (Primary + Standby cleanly into wide Spanner DR bar)
    if (drH > 0 && spPos['spanner-dr']) {
      const drWireY = drY - 7;
      const pSrc = pPos.sessions ? 'sessions' : 'compute';
      const pXDrop = pPos.sessions ? pX[2] + 104 : pX[0] + 170;
      const pYStart = rowBY + cardH;
      wires.push(
        connector(`M ${pXDrop} ${pYStart} L ${pXDrop} ${drY + 24}`, 'control', [/** @type {ComponentId} */ (pSrc), 'spanner-dr'], {
          pill: { x: pXDrop, y: drWireY, text: 'State Sync' },
        }),
        connector(`M 1151 ${rowBY + cardH} L 1151 ${drY + 24}`, 'control', ['compute', 'spanner-dr'], {
          pill: { x: 1151, y: drWireY, text: 'Standby State' },
        }),
      );
    }

    // Security, Governance & Encryption Spanning Plane upward wires
    if (govH > 0) {
      const govWireY = govY - 7;
      if (spPos['access-uap'] && pPos['gateway-out'] && rowDY > 0) {
        const uapCx = Math.round(spPos['access-uap'].x + 90);
        wires.push(
          connector(`M ${uapCx} ${govY + 26} L ${uapCx} ${govWireY} L ${pX[0] + 152} ${govWireY} L ${pX[0] + 152} ${rowDY + cardH + 2}`, 'control', ['access-uap', 'gateway-out'], {
            pill: { x: pX[0] + 152, y: govWireY, text: 'Global UAP' },
          }),
          connector(`M ${uapCx + 80} ${govY + 26} L ${uapCx + 80} ${govWireY} L 1280 ${govWireY} L 1280 ${rowDY + cardH + 2}`, 'control', ['access-uap', 'gateway-out'], {
            pill: { x: 1280, y: govWireY, text: 'Mirrored UAP' },
          }),
        );
      }
      if (spPos.catalog && pPos['auth-manager'] && rowCY > 0) {
        const catCx = Math.round(spPos.catalog.x + spPos.catalog.w / 2);
        wires.push(
          connector(`M ${pPos['auth-manager'].x + 178} ${rowCY + cardH} L ${pPos['auth-manager'].x + 178} ${govWireY} L ${catCx} ${govWireY} L ${catCx} ${govY + 24}`, 'control', ['auth-manager', 'catalog'], {
            pill: { x: catCx, y: govWireY, text: 'Auth Bind' },
            bidirectional: true,
          }),
        );
      }
      if (spPos['kms-ekm']) {
        const kmsX = Math.max(1380, Math.round(spPos['kms-ekm'].x + spPos['kms-ekm'].w - 72));
        const target = spPos['spanner-dr'] ? 'spanner-dr' : pPos['secret-manager'] ? 'secret-manager' : 'compute';
        if (spPos[target]) {
          wires.push(
            connector(`M ${kmsX} ${govY + 26} L ${kmsX} ${drY + 76}`, 'control', ['kms-ekm', target], {
              pill: { x: kmsX, y: govWireY, text: plan.inputs.encryption === 'ekm' ? 'EKM' : 'CMEK' },
            }),
          );
        }
      }
    }

    // Observability Foundation Bar wires
    if (spPos['cloud-trace-log']) {
      const tr = spPos['cloud-trace-log'];
      const trCx = Math.round(tr.x + tr.w / 2);
      const obsWireY = obsY - 7;
      wires.push(
        connector(`M 298 ${rowBY + 40} L 298 ${obsWireY} L ${trCx} ${obsWireY} L ${trCx} ${obsY + 24}`, 'control', ['compute', 'cloud-trace-log'], {
          pill: { x: 368, y: obsWireY, text: 'OTLP' },
          step: { x: trCx, y: obsWireY, n: 6 },
        }),
      );
      if (v.hasEvalEngine && spPos['eval-engine']) {
        const ev = spPos['eval-engine'];
        wires.push(
          connector(`M ${tr.x + tr.w} ${obsY + 71} L ${ev.x - 2} ${obsY + 71}`, 'control', ['cloud-trace-log', 'eval-engine'], {
            pill: { x: Math.round((tr.x + tr.w + ev.x) / 2), y: obsY + 52, text: 'Spans' },
          }),
        );
      }
      if (v.hasSiem && spPos['log-router-pubsub']) {
        const lr = spPos['log-router-pubsub'];
        const lrCx = Math.round(lr.x + lr.w / 2);
        wires.push(
          connector(`M ${trCx + 42} ${obsY + 26} L ${trCx + 42} ${obsWireY} L ${lrCx} ${obsWireY} L ${lrCx} ${obsY + 24}`, 'control', ['cloud-trace-log', 'log-router-pubsub'], {
            pill: { x: Math.round((trCx + 42 + lrCx) / 2), y: obsWireY, text: 'Log Sink' },
          }),
          connector(`M ${lr.x + lr.w} ${obsY + 71} L 1596 ${obsY + 71}`, 'control', ['log-router-pubsub', 'external-siem'], {
            pill: { x: 1568, y: obsY + 52, text: 'HEC' },
          }),
        );
      }
    }

    wireGroups = wires;
    svg.append(...wires);

    const r = plan.resilience;
    svg.append(
      svgEl(
        'g',
        { 'data-live-only': 'true' },
        svgEl('rect', { x: 16, y: footerY, width: 1848, height: 34, rx: 6, class: 'svg-footer-bg' }),
        svgEl('text', { x: 28, y: footerY + 21, class: 'svg-footer-text' }, `${fwShort} on ${hostLabel} (${regionDesc}) · ${plan.pillars.model.selectedOption.shortName} · ${CRITICALITY_SHORT[plan.inputs.criticality]} · ${r.rpoTarget}/${r.rtoTarget}`),
        svgEl('text', { x: 1852, y: footerY + 21, 'text-anchor': 'end', class: 'svg-footer-muted' }, `A = Allowed · S = Screened · J = Judged · Checked ${CHECKED_ON}`),
      ),
    );
  };

  /**
   * Mobile Portrait Stack (`<= 860px`): vertical sequence of ONLY active deployed ComponentId cards.
   * @param {Plan} plan
   */
  const renderMobile = (plan) => {
    const W = 336;
    const v = stageVisibility(plan);
    const byoIdp = plan.inputs.idpStack === 'byo-idp';

    /** @type {ComponentId[]} */
    const stackIds = [
      ...(byoIdp ? [/** @type {ComponentId} */ ('idp-byo')] : []),
      ...(v.hasCloudArmor ? [/** @type {ComponentId} */ ('cloud-armor')] : []),
      ...(v.hasApigeeEdge ? [/** @type {ComponentId} */ ('apigee-edge')] : []),
      ...(v.hasGatewayIn ? [/** @type {ComponentId} */ ('gateway-in')] : []),
      ...(v.hasModelArmor ? [/** @type {ComponentId} */ ('model-armor')] : []),
      ...(v.hasSemanticGov ? [/** @type {ComponentId} */ ('semantic-gov')] : []),
      'compute',
      'identity',
      ...(v.hasAuthManager ? [/** @type {ComponentId} */ ('auth-manager')] : []),
      ...(v.hasHashiCorpVault ? [/** @type {ComponentId} */ ('hashicorp-vault')] : v.hasSecretManager ? [/** @type {ComponentId} */ ('secret-manager')] : []),
      ...(v.hasKmsEkm ? [/** @type {ComponentId} */ ('kms-ekm')] : []),
      ...(v.hasSessions ? [/** @type {ComponentId} */ ('sessions')] : []),
      ...(v.hasMemoryBank ? [/** @type {ComponentId} */ ('memory-bank')] : []),
      ...(v.hasSpannerDr ? [/** @type {ComponentId} */ ('spanner-dr')] : []),
      ...(v.hasRag ? [/** @type {ComponentId} */ ('rag-grounding')] : []),
      ...(v.hasGatewayOut ? [/** @type {ComponentId} */ ('gateway-out')] : []),
      ...(plan.inputs.sandbox ? [/** @type {ComponentId} */ ('sandbox-exec')] : []),
      ...(v.hasAccessUap ? [/** @type {ComponentId} */ ('access-uap')] : []),
      ...(v.hasCatalog ? [/** @type {ComponentId} */ ('catalog')] : []),
      'cloud-trace-log',
      ...(v.hasEvalEngine ? [/** @type {ComponentId} */ ('eval-engine')] : []),
      ...(v.hasSiem ? [/** @type {ComponentId} */ ('log-router-pubsub'), /** @type {ComponentId} */ ('external-siem')] : []),
    ];

    const dests = listDestinations(plan);
    const totalH = 110 + stackIds.length * 78 + dests.length * 56 + 68;
    currentVw = W;
    currentVh = totalH;
    svg.setAttribute('viewBox', `0 0 ${W} ${totalH}`);
    const style = svgEl('style', { 'data-svg-styles': '' }, SVG_CSS);
    svg.replaceChildren(style, renderDefs(), svgEl('rect', { x: 0, y: 0, width: W, height: totalH, class: 'svg-bg' }));

    const fwShort = capitalize(FRAMEWORK_SHORT[plan.inputs.framework]);
    const hostLabel = v.inGcp ? hostShort(plan.inputs.host) : 'Outside Google Cloud';
    const regionDesc = plan.multiRegionActive && plan.secondaryRegion ? `${plan.inputs.region} + ${plan.secondaryRegion}` : plan.inputs.region;
    svg.setAttribute('data-export-title', `Google Cloud Reference Architecture · ${fwShort} on ${hostLabel} (${regionDesc})`);
    svg.setAttribute('data-export-subtitle', `${CRITICALITY_SHORT[plan.inputs.criticality]} · Checked ${CHECKED_ON}`);

    const callerLabel = CALLER_WORDS[plan.inputs.callers].node;
    const callerG = makeNodeGroup('caller', `Caller: ${callerLabel}`, 'is-plain');
    callerG.append(
      svgEl('rect', { x: 8, y: 8, width: 320, height: 50, rx: 6, class: 'svg-box' }),
      leftAccentBar(8, 8, 50, 4.5),
      drawGcpGlyph('caller', 18, 22, 22),
      svgEl('text', { x: 48, y: 28, class: 'svg-title' }, 'Caller'),
      svgEl('text', { x: 48, y: 46, class: 'svg-sub' }, clipText(callerLabel, 38)),
    );
    svg.append(callerG);

    const gcpTop = 76;
    const gcpH = stackIds.length * 78 + 34;
    svg.append(
      svgEl('rect', { x: 8, y: gcpTop, width: 320, height: gcpH, rx: 8, class: 'svg-gcp-zone' }),
      svgEl('path', { d: `M 8 ${gcpTop + 22} L 8 ${gcpTop + 8} Q 8 ${gcpTop} 16 ${gcpTop} L 320 ${gcpTop} Q 328 ${gcpTop} 328 ${gcpTop + 8} L 328 ${gcpTop + 22} Z`, class: 'svg-gcp-header' }),
      svgEl('text', { x: 18, y: gcpTop + 15, class: 'svg-gcp-header-text' }, `Google Cloud · ${regionDesc}`),
    );

    let y = gcpTop + 30;
    /** @type {SVGGElement[]} */
    const wires = [];
    stackIds.forEach((cid, i) => {
      svg.append(drawComponentCard(cid, plan, 16, y, 304, 68));
      if (i > 0) {
        wires.push(connector(`M 168 ${y - 10} L 168 ${y}`, 'flow', [stackIds[i - 1] ?? cid, cid]));
      }
      y += 78;
    });

    const destTop = gcpTop + gcpH + 14;
    svg.append(
      svgEl('rect', { x: 8, y: destTop, width: 320, height: dests.length * 56 + 32, rx: 8, class: 'svg-ext-zone' }),
      svgEl('text', { x: 16, y: destTop + 18, class: 'svg-zone-title' }, 'DESTINATIONS (A · S · J)'),
    );
    let dy = destTop + 26;
    dests.forEach((dest) => {
      svg.append(drawDestNode(dest, plan, 16, dy, 304, 48));
      dy += 56;
    });

    wireGroups = wires;
    svg.append(...wires);

    const footerY = totalH - 36;
    svg.append(
      svgEl('rect', { x: 8, y: footerY, width: 320, height: 28, rx: 6, class: 'svg-footer-bg', 'data-live-only': 'true' }),
      svgEl('text', { x: 16, y: footerY + 18, class: 'svg-footer-muted', 'data-live-only': 'true' }, 'A = Allowed · S = Screened · J = Judged'),
    );
  };

  /** Resolves a ComponentId or PillarId to matching rendered ComponentIds / PillarIds. */
  const resolveHighlighted = (/** @type {ComponentId | PillarId | null} */ id) => {
    /** @type {Set<ComponentId | PillarId>} */
    const set = new Set();
    if (!id || !model) return set;
    if (nodeMap.has(id)) {
      set.add(id);
      return set;
    }
    if (PILLAR_IDS.includes(/** @type {PillarId} */ (id))) {
      for (const cid of nodeMap.keys()) {
        if (pillarOfComponent(cid, model.now.inputs) === id) set.add(cid);
      }
    }
    return set;
  };

  /** Updates selection, hover, and walk-through emphasis classes on unique SVG nodes & wires. */
  const paintEmphasis = () => {
    if (!model) return;
    const hop = currentHop();
    const selSet = resolveHighlighted(model.ui.selected);
    const lit = new Set(hop ? hop.nodes : [...resolveHighlighted(hovered)]);
    const gap = Boolean(hop && !hop.active);
    svg.classList.toggle('is-walking', hop !== null);
    for (const [id, node] of nodeMap) {
      const selected = selSet.has(id);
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
        ? wireNodes.filter((id) => lit.has(/** @type {ComponentId} */ (id))).length >= 2
        : hovered !== null && wireNodes.some((id) => lit.has(/** @type {ComponentId} */ (id)));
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
    if (isMobile) renderMobile(model.now.plan);
    else if (model.now.plan.multiRegionActive) renderMultiRegionDesktop(model.now.plan);
    else renderSingleDesktop(model.now.plan);
    paintEmphasis();
    if (zoomMode === 'fit') {
      scale = computeFitScale();
    }
    applyTransform();
  };

  mobileQuery.addEventListener('change', (event) => {
    isMobile = event.matches;
    zoomMode = 'fit';
    panX = 0;
    panY = 0;
    renderSvg();
  });

  const el = h(
    'div',
    {
      class: 'stage',
      onclick: (/** @type {MouseEvent} */ event) => {
        if (suppressNextClick) return;
        if (event.target instanceof Element && event.target.closest('button, a, [role="button"], .zoom-bar')) return;
        if (model?.ui.selected) actions.select(null);
      },
    },
    h('header', { class: 'stage-head' }, legend, zoomBar, walk),
    canvas,
    caption,
  );

  return {
    el,
    svgEl: () => svg,
    setZoom,
    zoomFit,
    zoomReset,
    highlight(node) {
      hovered = node;
      paintEmphasis();
    },
    flash(nodes) {
      for (const id of nodes) {
        const nodeEl = nodeMap.get(/** @type {ComponentId} */ (id));
        if (!nodeEl) continue;
        nodeEl.classList.remove('flash');
        void nodeEl.getBoundingClientRect();
        nodeEl.classList.add('flash');
      }
    },
    update(next) {
      const prevPlan = model?.now.plan;
      model = next;
      if (!prevPlan || prevPlan !== next.now.plan) {
        renderSvg();
      } else {
        paintEmphasis();
      }

      const flow = next.now.plan.flow;
      const walking = next.ui.hop !== null && flow[next.ui.hop];
      start.hidden = Boolean(walking);
      controls.hidden = !walking;

      if (walking) {
        const hopIndex = /** @type {number} */ (next.ui.hop);
        const hop = flow[hopIndex];
        if (hop) {
          back.disabled = hopIndex <= 0;
          forward.disabled = hopIndex >= flow.length - 1;
          setText(count, `${hopIndex + 1} / ${flow.length}`);
          setText(captionTitle, `${hop.title}: `);
          setText(captionText, hop.text);
          caption.className = `caption${hop.active ? '' : ' is-gap'}`;
          captionGap.hidden = hop.active;
          captionSource.hidden = hop.sources.length === 0;
        }
      } else {
        setText(captionTitle, '');
        setText(captionText, 'Click any box to highlight that control and inspect #1/#2/#3 options. Drag to pan, Ctrl+scroll or +/- to zoom.');
        caption.className = 'caption is-hint';
        captionGap.hidden = true;
        captionSource.hidden = true;
      }
    },
  };
}
