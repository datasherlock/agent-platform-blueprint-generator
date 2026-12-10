// @ts-check
/**
 * Live Pan & Zoom Google Cloud Architecture Center SVG Stage (`js/stage.js`).
 * - Pure declarative SVG (zero `<foreignObject>`), generous zero-clip typography.
 * - Zero Ghost Boxes: any service not deployed or bypassed is omitted and wires route cleanly across open space.
 * - Explicit Federated (SPIFFE / OIDC secretless) vs Brokered (Auth Manager / Secret Manager / HashiCorp Vault) flows.
 * - Interactive `- | Fit | 100% | +` zoom bar, drag pan, Ctrl/Cmd+wheel zoom, and Present Mode exit chip.
 */
import { inlineNameFields } from './controls.js';
import { extractDiagramGraph } from './diagram-interop.js';
import { h, icon, setIcon, setText } from './dom.js';
import { bandScopeTag } from './engine.js';
import { ICON_PACK } from './icon-pack.js';
import { resolveIcon } from './icons.js';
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
 * @typedef {import('./diagram-interop.js').DiagramGraph} DiagramGraph
 * @typedef {import('./icon-pack.js').IconPack} IconPack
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
 *   landscapeSvgEl: () => SVGSVGElement,
 *   exportGraph: () => DiagramGraph,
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
  .svg-gcp-header-text { font: 600 15px/1.2 var(--font); fill: var(--gcp-blue-ink); letter-spacing: 0.015em; }
  .svg-gcp-header-meta { font: 500 14.5px/1.2 var(--font); fill: var(--gcp-blue-ink); opacity: 0.94; }
  .svg-project-zone { fill: var(--gcp-project-bg); stroke: var(--gcp-zone-border); stroke-width: 1.3; }
  .svg-plane-zone { fill: var(--gcp-project-bg); stroke: var(--gcp-zone-border); stroke-width: 1.3; }
  .svg-standby-zone { fill: var(--surface-2); stroke: var(--line-strong); stroke-width: 1.25; stroke-dasharray: 5 4; }
  .svg-ext-zone { fill: var(--gcp-ext-bg); stroke: var(--gcp-ext-border); stroke-width: 1.3; stroke-dasharray: 5 4; }
  .svg-key-zone { fill: var(--gcp-ext-bg); stroke: var(--line); stroke-width: 1.1; }
  .svg-band-hdr { fill: var(--gcp-band-hdr, var(--surface-2)); }
  .svg-band-divider { stroke: var(--line); stroke-width: 1; }
  .svg-plane-kicker { font: 700 14.5px/1.2 var(--font); fill: var(--text-2); letter-spacing: 0.03em; }
  .svg-zone-title { font: 700 14.5px/1.2 var(--font); fill: var(--text-2); letter-spacing: 0.03em; }
  .svg-scope-tag { font: 600 14.5px/1.2 var(--font); fill: var(--text-2); }

  @keyframes gcp-flow {
    to { stroke-dashoffset: -22; }
  }
  .svg-wire { fill: none; stroke: var(--gcp-grey); stroke-width: 1.3; }
  .svg-wire-flow { fill: none; stroke: var(--gcp-blue); stroke-width: 2.35; stroke-dasharray: 7 4; animation: gcp-flow 0.9s linear infinite; }
  .svg-wire-control { fill: none; stroke: var(--gcp-grey); stroke-width: 1.15; stroke-dasharray: 4 3; opacity: 0.65; animation: none; }
  .svg-wire-gap { fill: none; stroke: var(--gcp-red); stroke-width: 1.85; stroke-dasharray: 6 4; animation: none; }
  .svg-wire-dashed { fill: none; stroke: var(--gcp-grey); stroke-width: 1.15; stroke-dasharray: 4 3; opacity: 0.65; }
  .svg-wire-group.is-lit .svg-wire-flow,
  .svg-wire-group.is-lit .svg-wire-control,
  .svg-wire.is-lit { stroke: var(--accent); stroke-width: 2.6; stroke-dasharray: 7 4; opacity: 1; animation: gcp-flow 0.65s linear infinite; }
  .svg-wire-group.is-lit.is-gap-wire .svg-wire-gap { stroke: var(--gcp-red); stroke-width: 2.6; stroke-dasharray: 7 4; animation: gcp-flow 0.75s linear infinite; }
  @media (prefers-reduced-motion: reduce) {
    .svg-wire-flow,
    .svg-wire-control,
    .svg-wire-group.is-lit .svg-wire-flow,
    .svg-wire-group.is-lit .svg-wire-control,
    .svg-wire-group.is-lit.is-gap-wire .svg-wire-gap {
      animation: none;
    }
  }
  .svg-wire-pill-bg { fill: var(--surface); stroke: var(--line); stroke-width: 1; }
  .svg-wire-pill-text { font: 600 14.5px/1 var(--font-mono); fill: var(--text-2); }
  .svg-wire-group.is-lit .svg-wire-pill-bg { stroke: var(--accent); }
  .svg-wire-group.is-lit .svg-wire-pill-text { fill: var(--accent); }
  .svg-wire-group.is-gap-wire .svg-wire-pill-bg { stroke: var(--gcp-red); }
  .svg-wire-group.is-gap-wire .svg-wire-pill-text { fill: var(--gcp-red); }
  .svg-step-badge { fill: var(--gcp-blue); stroke: var(--surface); stroke-width: 1.5; }
  .svg-step-badge-text { font: 700 14.2px/1 var(--font); fill: var(--gcp-blue-ink); }
  .svg-wire-group.is-gap-wire .svg-step-badge { fill: var(--gcp-red); }
  .svg-marker-primary { fill: var(--gcp-blue); }
  .svg-marker-control { fill: var(--gcp-grey); }
  .svg-marker-gap { fill: var(--gcp-red); }
  .svg-marker-lit { fill: var(--accent); }

  .svg-node { cursor: pointer; outline: none; }
  .svg-box { fill: var(--surface); stroke: var(--line-strong); stroke-width: 1.25; }
  .svg-mirror-box { fill: var(--surface-2); stroke: var(--line-strong); stroke-width: 1.2; stroke-dasharray: 5 4; }
  .svg-mirror-row-frame { fill: none; stroke: var(--line-strong); stroke-width: 1; stroke-dasharray: 3 3; opacity: 0.72; }
  .svg-accent-bar { fill: var(--tone, var(--gcp-blue)); }
  .svg-status-dot { fill: var(--tone, var(--gcp-blue)); stroke: var(--surface); stroke-width: 1.2; }
  .svg-node.is-defer .svg-box { fill: var(--surface); stroke: var(--line-strong); stroke-dasharray: 5 4; }
  .svg-node.is-defer .svg-accent-bar { fill: var(--line-strong); opacity: 0.7; }
  .svg-node.is-plain .svg-box { fill: var(--surface); stroke: var(--line-strong); }
  .svg-node.is-dest .svg-box { fill: var(--surface); stroke: var(--line-strong); stroke-width: 1.25; }
  .svg-node.is-byo .svg-box { fill: var(--surface); stroke: var(--warn); stroke-dasharray: 4 3; }
  .svg-node.is-unavailable .svg-box { fill: var(--surface); stroke: var(--error); stroke-width: 1.8; stroke-dasharray: 4 3; }
  .svg-node.is-unavailable .svg-mirror-box { stroke: var(--error); stroke-width: 1.6; stroke-dasharray: 4 3; }
  .svg-node.is-unavailable .svg-accent-bar { fill: var(--error); }
  .svg-node.is-unavailable .svg-status-dot { fill: var(--error); }
  .svg-node.is-selected .svg-box { stroke: var(--accent); stroke-width: 3; }
  .svg-node.is-lit .svg-box { stroke: var(--accent); stroke-width: 2.8; }
  .svg-node.is-gap .svg-box { stroke: var(--gcp-red); stroke-width: 2.8; }
  .svg-node:focus-visible .svg-box { stroke: var(--focus); stroke-width: 3.2; }

  .svg-glyph-bg { fill: var(--tone-bg, var(--surface-2)); stroke: var(--tone, var(--line-strong)); stroke-width: 0.85; }
  .svg-glyph-stroke { fill: none; stroke: var(--tone, var(--text)); stroke-width: 1.3; stroke-linecap: round; stroke-linejoin: round; }
  .svg-glyph-fill { fill: var(--tone, var(--text)); }
  .svg-node.is-defer .svg-glyph-bg { fill: var(--surface-2); stroke: var(--line-strong); }
  .svg-node.is-defer .svg-glyph-stroke { stroke: var(--text-2); }
  .svg-node.is-defer .svg-glyph-fill { fill: var(--text-2); }
  .svg-node.is-unavailable .svg-glyph-bg { fill: var(--error-bg); stroke: var(--error); }
  .svg-node.is-unavailable .svg-glyph-stroke { stroke: var(--error); }
  .svg-node.is-unavailable .svg-glyph-fill { fill: var(--error); }
  .svg-glyph-official-bg { fill: var(--glyph-official-bg, #ffffff); stroke: var(--line); stroke-width: 0.8; }
  .svg-node.is-defer .svg-glyph-official-bg { fill: var(--glyph-official-bg, #ffffff); opacity: 0.72; }
  .svg-node.is-unavailable .svg-glyph-official-bg { fill: var(--glyph-official-bg, #ffffff); stroke: var(--error); stroke-width: 1.1; }

  .svg-title { font: 600 14.5px/1.2 var(--font); fill: var(--text-2); letter-spacing: 0.01em; }
  .svg-label { font: 600 16.6px/1.2 var(--font); fill: var(--text); }
  .svg-dest-label { font: 600 16.6px/1.2 var(--font); fill: var(--text); }
  .svg-standby-label { font: 600 15.8px/1.18 var(--font); letter-spacing: -0.012em; fill: var(--text); }
  .svg-sub { font: 400 14.2px/1.2 var(--font); fill: var(--text-2); }
  .svg-micro { font: 600 14.5px/1.2 var(--font); fill: var(--text); }
  .svg-micro-muted { font: 500 14.5px/1.2 var(--font); fill: var(--text-2); }
  .svg-badge-def { fill: var(--surface-3); stroke: var(--line-strong); stroke-width: 1; }
  .svg-badge-def-text { font: 600 14.5px/1 var(--font); fill: var(--text-2); }
  .svg-badge-info { fill: var(--info-bg); stroke: var(--info); stroke-width: 1; }
  .svg-badge-info-text { font: 600 14.5px/1 var(--font); fill: var(--info); }
  .svg-badge-warn { fill: var(--warn-bg); stroke: var(--warn); stroke-width: 1.1; }
  .svg-badge-warn-text { font: 600 14.5px/1 var(--font); fill: var(--warn); }
  .svg-badge-err { fill: var(--error-bg); stroke: var(--error); stroke-width: 1.1; }
  .svg-badge-err-text { font: 600 14.5px/1 var(--font); fill: var(--error); }
  .svg-cover-yes { fill: var(--text); }
  .svg-cover-partly { fill: var(--text); }
  .svg-cover-no { fill: none; stroke: var(--text); stroke-width: 1.8; }
  .svg-cover-na { fill: var(--text-2); }
  .svg-footer-bg { fill: var(--surface-2); stroke: var(--line); stroke-width: 1.2; }
  .svg-footer-text { font: 500 14.5px/1.2 var(--font); fill: var(--text); }
  .svg-footer-muted { font: 400 14.5px/1.2 var(--font); fill: var(--text-2); }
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
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxChars) {
      current = next;
    } else if (current) {
      lines.push(current);
      current = word;
    } else {
      current = word;
    }
  }
  if (current) lines.push(current);
  void maxLines;
  return lines;
}

/**
 * Character-weighted SVG title width estimate (matches Chrome proportional `.svg-title` + verifier sweep).
 * @param {string} text
 * @returns {number}
 */
function measureSvgTitleWidth(text) {
  let units = 0;
  for (const ch of text) {
    if (' .,·:|/!()-'.includes(ch) || 'iIljtf1'.includes(ch)) units += 0.58;
    else if ('WMmGOQ@%'.includes(ch) || (ch >= 'A' && ch <= 'Z')) units += 1.18;
    else units += 0.96;
  }
  return units * 8.4;
}

/**
 * Character-weighted SVG product label width estimate calibrated to Chrome `.svg-label` (`16.6px` 600).
 * @param {string} text
 * @returns {number}
 */
function measureSvgProdWidth(text) {
  let units = 0;
  for (const ch of text) {
    if (' .,·:|/!()-iIljtf1'.includes(ch)) units += 0.62;
    else if ('WMmGOQ@%&'.includes(ch)) units += 1.22;
    else if (ch >= 'A' && ch <= 'Z') units += 1.18;
    else if ('0123456789<=>+~'.includes(ch)) units += 1.04;
    else units += 0.96;
  }
  return units * 9.46;
}

/**
 * Character-weighted SVG standby chip label width estimate calibrated to Chrome `.svg-standby-label`.
 * @param {string} text
 * @returns {number}
 */
function measureSvgStandbyWidth(text) {
  let units = 0;
  for (const ch of text) {
    if (' .,·:|/!()-iIljtf1'.includes(ch)) units += 0.58;
    else if ('WMmGOQ@%&'.includes(ch)) units += 1.22;
    else if (ch >= 'A' && ch <= 'Z') units += 1.18;
    else if ('0123456789<=>+~'.includes(ch)) units += 1.04;
    else units += 0.96;
  }
  return units * 8.8;
}

/**
 * Character-weighted SVG subtitle width estimate calibrated to Chrome `Inter` 400 14.2px.
 * @param {string} text
 * @returns {number}
 */
function measureSvgSubWidth(text) {
  let units = 0;
  for (const ch of text) {
    if (' .,·:|/!()-iIljtf1'.includes(ch)) units += 0.58;
    else if ('WMmGOQ@%&'.includes(ch) || (ch >= 'A' && ch <= 'Z')) units += 1.18;
    else if ('0123456789<=>+~'.includes(ch)) units += 1.05;
    else units += 0.96;
  }
  return units * 8.8;
}

/**
 * Character-weighted SVG container header width estimate calibrated to Chrome `Inter` headers.
 * @param {string} text
 * @param {boolean} [upperBold]
 * @returns {number}
 */
function measureSvgHeaderWidth(text, upperBold = true) {
  const clean = text.trim();
  if (!clean) return 0;
  let units = 0;
  for (const ch of clean) {
    if (' .,·:|/!()-iIljtf1'.includes(ch)) units += 0.58;
    else if ('WMmGOQ@%&'.includes(ch) || (ch >= 'A' && ch <= 'Z')) units += 1.18;
    else units += 0.96;
  }
  return Math.ceil(units * (upperBold ? 9.65 : 10.05));
}

/**
 * Computes container/band header layout: expands cleanly onto 2 lines when title + gap + scopeTag exceed `w`.
 * @param {number} w
 * @param {string} title
 * @param {string} [scopeTag]
 * @param {boolean} [accentBar]
 */
function containerHeaderLayout(w, title, scopeTag = '', accentBar = false) {
  const leftPad = accentBar ? 20 : 10;
  const rightPad = 10;
  const gap = 14;
  const titleW = measureSvgHeaderWidth(title, true);
  const tagW = scopeTag ? measureSvgHeaderWidth(scopeTag, false) : 0;
  const minSingleW = leftPad + titleW + (scopeTag ? gap + tagW : 0) + rightPad;
  const stacked = Boolean(scopeTag) && minSingleW > w;
  return {
    hdrH: stacked ? 44 : 26,
    stacked,
    leftPad,
    rightPad,
    minSingleW,
  };
}

/**
 * Returns a header-safe vertical drop/exit X inside `[cardX + 12, cardX + cardW - 12]`
 * avoiding container title and scope-tag text bboxes; returns `null` when no clear gap exists.
 * @param {number} containerX
 * @param {number} containerW
 * @param {string} title
 * @param {string} [scopeTag]
 * @param {boolean} [accentBar]
 * @param {number} [cardX]
 * @param {number} [cardW]
 * @param {number} [prefX]
 * @param {number} [margin]
 * @returns {number | null}
 */
function resolveHeaderSafeTopX(
  containerX,
  containerW,
  title,
  scopeTag = '',
  accentBar = false,
  cardX = containerX,
  cardW = containerW,
  prefX = cardX + cardW / 2,
  margin = 2,
) {
  const { stacked, leftPad, rightPad } = containerHeaderLayout(containerW, title, scopeTag, accentBar);
  const titleW = measureSvgHeaderWidth(title, true);
  const tagW = scopeTag ? measureSvgHeaderWidth(scopeTag, false) : 0;
  /** @type {[number, number][]} */
  const blocked = [[containerX + leftPad - margin, containerX + leftPad + titleW + margin]];
  if (scopeTag) {
    blocked.push(
      stacked
        ? [containerX + leftPad - margin, containerX + leftPad + tagW + margin]
        : [containerX + containerW - rightPad - tagW - margin, containerX + containerW - rightPad + margin],
    );
  }
  /** @type {[number, number][]} */
  let free = [[Math.round(cardX + 12), Math.round(cardX + cardW - 12)]];
  for (const [bx0, bx1] of blocked) {
    /** @type {[number, number][]} */
    const next = [];
    for (const [fx0, fx1] of free) {
      if (bx1 <= fx0 || bx0 >= fx1) {
        next.push([fx0, fx1]);
      } else {
        if (bx0 > fx0) next.push([fx0, Math.floor(bx0)]);
        if (bx1 < fx1) next.push([Math.ceil(bx1), fx1]);
      }
    }
    free = next;
  }
  const valid = free.filter(([a, b]) => b - a >= 2);
  if (valid.length === 0) return null;
  let bestX = Math.round(prefX);
  let bestDist = Infinity;
  for (const [a, b] of valid) {
    const cx = Math.max(a, Math.min(b, Math.round(prefX)));
    const dist = Math.abs(cx - prefX);
    if (dist < bestDist) {
      bestDist = dist;
      bestX = cx;
    }
  }
  return bestX;
}

/**
 * Word-wraps `text` cleanly by proportional SVG pixel width into lines fitting `maxWidthPx`.
 * @param {string} text
 * @param {number} maxWidthPx
 * @param {(s: string) => number} measureFn
 * @param {number} [maxLines]
 * @returns {string[]}
 */
function wrapLinesByWidth(text, maxWidthPx, measureFn, maxLines = 2) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  /** @type {string[]} */
  const lines = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (measureFn(next) <= maxWidthPx) {
      current = next;
    } else if (current) {
      lines.push(current);
      current = word;
    } else {
      current = word;
    }
  }
  if (current) lines.push(current);
  void maxLines;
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
    text.append(svgEl('tspan', { x, dy: index === 0 ? 0 : lineHeight }, index < lines.length - 1 ? `${line} ` : line));
  });
  return text;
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
 * Appends static SVG markup fragments as namespaced SVG elements, working identically in browsers and Node test DOMs.
 * @param {Element} root
 * @param {string} markup
 */
function appendSvgMarkup(root, markup) {
  /** @type {Element[]} */
  const stack = [root];
  const tagRe = /<\/([a-zA-Z0-9_-]+)\s*>|<([a-zA-Z0-9_-]+)([^>]*?)(\/?)>/g;
  const attrRe = /([a-zA-Z_:-][a-zA-Z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  for (const match of markup.matchAll(tagRe)) {
    if (match[1]) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const tag = match[2];
    if (!tag) continue;
    /** @type {Record<string, string>} */
    const attrs = {};
    for (const am of (match[3] ?? '').matchAll(attrRe)) {
      if (am[1]) attrs[am[1]] = am[2] ?? am[3] ?? '';
    }
    const node = svgEl(tag, attrs);
    stack[stack.length - 1]?.append(node);
    if (!match[4]) stack.push(node);
  }
}

/**
 * Draws a Google Cloud Architecture product icon or neutral generic glyph inside a fixed rounded tile.
 * Preserves the exact `size` box so desktop/mobile layout geometry never shifts across public/internal packs.
 * @param {PillarId | ComponentId | 'resilience' | 'ekm-custody' | 'dest'} kind
 * @param {number} x
 * @param {number} y
 * @param {number} [size]
 * @param {string} [product]
 * @param {IconPack | null} [pack]
 */
function drawGcpGlyph(kind, x, y, size = 40, product = '', pack = ICON_PACK) {
  const entry = resolveIcon(kind, product, pack);
  const official = entry.source !== 'generic';
  const s = size / 20;
  const g = svgEl('g', {
    transform: `translate(${x}, ${y}) scale(${s})`,
    'aria-hidden': 'true',
    'data-icon-id': entry.id,
    'data-icon-source': entry.source,
  });
  g.append(svgEl('rect', { x: 0, y: 0, width: 20, height: 20, rx: 4, class: official ? 'svg-glyph-official-bg' : 'svg-glyph-bg' }));
  if (!official && entry.viewBox === '0 0 20 20') {
    appendSvgMarkup(g, entry.svg);
  } else {
    const inner = svgEl('svg', { x: 2.5, y: 2.5, width: 15, height: 15, viewBox: entry.viewBox });
    appendSvgMarkup(inner, entry.svg);
    g.append(inner);
  }
  return g;
}

/**
 * @param {number} cx
 * @param {number} cy
 * @param {Mark} mark
 * @param {string} _titleText
 */
function drawCoverMark(cx, cy, mark, _titleText) {
  const g = svgEl('g');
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
  const makePrimary = (/** @type {string} */ id, /** @type {string} */ cls) =>
    svgEl(
      'marker',
      { id, viewBox: '0 0 10 8', markerWidth: 10, markerHeight: 8, refX: 8.5, refY: 4, orient: 'auto-start-reverse', markerUnits: 'userSpaceOnUse' },
      svgEl('path', { d: 'M 0 0.8 L 9.2 4 L 0 7.2 Z', class: cls }),
    );
  const makeSecondary = (/** @type {string} */ id, /** @type {string} */ cls) =>
    svgEl(
      'marker',
      { id, viewBox: '0 0 7 6', markerWidth: 7, markerHeight: 6, refX: 6, refY: 3, orient: 'auto-start-reverse', markerUnits: 'userSpaceOnUse' },
      svgEl('path', { d: 'M 0 0.6 L 6.6 3 L 0 5.4 Z', class: cls }),
    );
  return svgEl(
    'defs',
    undefined,
    svgEl(
      'pattern',
      { id: 'svg-hatch', width: 8, height: 8, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' },
      svgEl('line', { x1: 0, y1: 0, x2: 0, y2: 8, stroke: 'var(--hatch)', 'stroke-width': 2.5 }),
    ),
    makePrimary('arrow-primary', 'svg-marker-primary'),
    makeSecondary('arrow-control', 'svg-marker-control'),
    makePrimary('arrow-gap', 'svg-marker-gap'),
    makePrimary('arrow-lit', 'svg-marker-lit'),
  );
}

/**
 * Orthogonal connector with semantic marker, step badge, and protocol pill.
 * @param {string} d
 * @param {'flow'|'control'|'gap'} kind
 * @param {(ComponentId | string)[]} nodes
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
      'data-wire-source': nodes[0] ?? '',
      'data-wire-target': nodes[nodes.length - 1] ?? '',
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
    const pw = Math.max(46, Math.round(opts.pill.text.length * 8.4 + 14));
    const ph = 20;
    g.append(
      svgEl('rect', { x: Math.round(opts.pill.x - pw / 2), y: Math.round(opts.pill.y - ph / 2), width: pw, height: ph, rx: 5, class: 'svg-wire-pill-bg' }),
      svgEl('text', { x: opts.pill.x, y: opts.pill.y + 4.5, 'text-anchor': 'middle', class: 'svg-wire-pill-text' }, opts.pill.text),
    );
  }
  if (opts.step) {
    g.append(
      svgEl('circle', { cx: opts.step.x, cy: opts.step.y, r: 10.5, class: 'svg-step-badge' }),
      svgEl('text', { x: opts.step.x, y: opts.step.y, 'text-anchor': 'middle', 'dominant-baseline': 'central', class: 'svg-step-badge-text' }, String(opts.step.n)),
    );
  }
  return g;
}

/**
 * Parses orthogonal `M`/`L` SVG path points & segments for deterministic pill clearance checks.
 * @param {string} d
 */
function parseOrthogonalSegments(d) {
  const tok = d.trim().split(/\s+/);
  /** @type {{ x: number, y: number }[]} */
  const pts = [];
  for (let i = 0; i < tok.length;) {
    if (tok[i] === 'M' || tok[i] === 'L') {
      pts.push({ x: Number(tok[i + 1]), y: Number(tok[i + 2]) });
      i += 3;
    } else {
      i += 1;
    }
  }
  /** @type {{ x1: number, y1: number, x2: number, y2: number }[]} */
  const segs = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (a && b && Math.hypot(b.x - a.x, b.y - a.y) > 0.1) segs.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
  }
  return { pts, segs };
}

/**
 * Slides any wire pill that covers a vertex, crosses an unrelated wire, or touches a card/border/divider
 * onto a clear interior straight segment of its own wire before appending to the SVG.
 * @param {SVGSVGElement} svgRoot
 * @param {SVGGElement[]} wires
 */
function resolveWirePillPlacements(svgRoot, wires) {
  /** @type {{ x: number, y: number, w: number, h: number }[]} */
  const cardRects = [];
  /** @type {{ x1: number, y1: number, x2: number, y2: number }[]} */
  const lineBlockers = [];
  const zoneClasses = ['svg-gcp-zone', 'svg-project-zone', 'svg-standby-zone', 'svg-plane-zone', 'svg-ext-zone', 'svg-client-zone'];
  /** @param {Element} root */
  const collectStaticBlockers = (root) => {
    for (const child of Array.from(root.children)) {
      const el = /** @type {Element} */ (child);
      const tag = (el.tagName || '').toLowerCase();
      if (tag === 'line') {
        lineBlockers.push({
          x1: Number(el.getAttribute('x1') || 0),
          y1: Number(el.getAttribute('y1') || 0),
          x2: Number(el.getAttribute('x2') || 0),
          y2: Number(el.getAttribute('y2') || 0),
        });
      } else if (tag === 'rect') {
        const cls = el.getAttribute('class') || '';
        if (zoneClasses.some((zc) => cls.includes(zc))) {
          const x = Number(el.getAttribute('x') || 0);
          const y = Number(el.getAttribute('y') || 0);
          const w = Number(el.getAttribute('width') || 0);
          const h = Number(el.getAttribute('height') || 0);
          if (cls.includes('svg-standby-zone') || cls.includes('svg-ext-zone') || cls.includes('svg-client-zone')) {
            cardRects.push({ x, y, w, h });
          } else {
            cardRects.push({ x, y, w, h: Math.min(h, 28) });
          }
          lineBlockers.push(
            { x1: x, y1: y, x2: x + w, y2: y },
            { x1: x, y1: y + h, x2: x + w, y2: y + h },
            { x1: x, y1: y, x2: x, y2: y + h },
            { x1: x + w, y1: y, x2: x + w, y2: y + h },
          );
        }
      } else if (tag === 'g') {
        const cls = el.getAttribute('class') || '';
        if (cls.includes('svg-node')) {
          for (const ch of Array.from(el.children)) {
            const ce = /** @type {Element} */ (ch);
            if ((ce.tagName || '').toLowerCase() === 'rect') {
              const rc = ce.getAttribute('class') || '';
              if (rc.includes('svg-box') || rc.includes('svg-mirror-box')) {
                cardRects.push({
                  x: Number(ce.getAttribute('x') || 0),
                  y: Number(ce.getAttribute('y') || 0),
                  w: Number(ce.getAttribute('width') || 0),
                  h: Number(ce.getAttribute('height') || 0),
                });
                break;
              }
            }
          }
        } else if (!cls.includes('svg-wire-group')) {
          collectStaticBlockers(el);
        }
      }
    }
  };
  collectStaticBlockers(svgRoot);

  /** @type {{ x: number, y: number, w: number, h: number }[]} */
  const badgeBoxes = [];
  const wireData = wires.map((wg) => {
    /** @type {Element | null} */
    let pathEl = null;
    /** @type {Element | null} */
    let pBg = null;
    /** @type {Element | null} */
    let pTxt = null;
    for (const ch of Array.from(wg.children)) {
      const ce = /** @type {Element} */ (ch);
      const tag = (ce.tagName || '').toLowerCase();
      const cls = ce.getAttribute('class') || '';
      if (tag === 'path' && !pathEl) pathEl = ce;
      else if (tag === 'rect' && cls.includes('svg-wire-pill-bg')) pBg = ce;
      else if (tag === 'text' && cls.includes('svg-wire-pill-text')) pTxt = ce;
      else if (tag === 'circle' && cls.includes('svg-step-badge')) {
        const cx = Number(ce.getAttribute('cx') || 0);
        const cy = Number(ce.getAttribute('cy') || 0);
        const r = Number(ce.getAttribute('r') || 10.5);
        badgeBoxes.push({ x: cx - r, y: cy - r, w: r * 2, h: r * 2 });
      }
    }
    const { pts, segs } = parseOrthogonalSegments(pathEl?.getAttribute('d') || '');
    const pw = pBg ? Number(pBg.getAttribute('width') || 0) : 0;
    const ph = pBg ? Number(pBg.getAttribute('height') || 0) : 0;
    const origX = pBg ? Number(pBg.getAttribute('x') || 0) : 0;
    const origY = pBg ? Number(pBg.getAttribute('y') || 0) : 0;
    return { pBg, pTxt, pts, segs, pw, ph, origCx: origX + pw / 2, origCy: origY + ph / 2 };
  });

  const rectHitsSeg = (/** @type {{ x: number, y: number, w: number, h: number }} */ r, /** @type {{ x1: number, y1: number, x2: number, y2: number }} */ s, tol = 2) => {
    if (Math.abs(s.y1 - s.y2) < 0.5) {
      const sy = s.y1;
      return sy >= r.y - tol && sy <= r.y + r.h + tol && Math.max(s.x1, s.x2) >= r.x - tol && Math.min(s.x1, s.x2) <= r.x + r.w + tol;
    }
    if (Math.abs(s.x1 - s.x2) < 0.5) {
      const sx = s.x1;
      return sx >= r.x - tol && sx <= r.x + r.w + tol && Math.max(s.y1, s.y2) >= r.y - tol && Math.min(s.y1, s.y2) <= r.y + r.h + tol;
    }
    return false;
  };
  const overlapsRect = (/** @type {{ x: number, y: number, w: number, h: number }} */ a, /** @type {{ x: number, y: number, w: number, h: number }} */ b, tol = 2) =>
    !(a.x + a.w <= b.x - tol || a.x >= b.x + b.w + tol || a.y + a.h <= b.y - tol || a.y >= b.y + b.h + tol);

  /**
   * @param {number} wi
   * @param {number} cx
   * @param {number} cy
   * @param {{ x: number, y: number, w: number, h: number }[]} placed
   */
  const countConflicts = (wi, cx, cy, placed) => {
    const wd = wireData[wi];
    if (!wd) return 999;
    const rect = { x: cx - wd.pw / 2, y: cy - wd.ph / 2, w: wd.pw, h: wd.ph };
    let score = 0;
    for (const pt of wd.pts) {
      if (pt.x >= rect.x - 2 && pt.x <= rect.x + rect.w + 2 && pt.y >= rect.y - 2 && pt.y <= rect.y + rect.h + 2) score += 100;
    }
    for (const c of cardRects) if (overlapsRect(rect, c, 2)) score += 100;
    for (const b of badgeBoxes) if (overlapsRect(rect, b, 2)) score += 100;
    for (const p of placed) if (overlapsRect(rect, p, 2)) score += 80;
    for (const ln of lineBlockers) if (rectHitsSeg(rect, ln, 2)) score += 90;
    for (let j = 0; j < wireData.length; j++) {
      if (j === wi) continue;
      for (const s of wireData[j]?.segs ?? []) {
        if (rectHitsSeg(rect, s, 2)) score += 60;
      }
    }
    return score;
  };

  /** @type {{ x: number, y: number, w: number, h: number }[]} */
  const placedPills = [];
  for (let i = 0; i < wireData.length; i++) {
    const wd = wireData[i];
    if (!wd || !wd.pBg || !wd.pTxt) continue;
    let bestCx = wd.origCx;
    let bestCy = wd.origCy;
    let bestScore = countConflicts(i, bestCx, bestCy, placedPills);
    if (bestScore > 0) {
      let bestDist = Infinity;
      const tryAxis = (/** @type {boolean} */ wantHoriz) => {
        for (const s of wd.segs) {
          const isHoriz = Math.abs(s.y1 - s.y2) < 0.5;
          if (isHoriz !== wantHoriz) continue;
          if (isHoriz) {
            const lo = Math.min(s.x1, s.x2) + wd.pw / 2 + 3;
            const hi = Math.max(s.x1, s.x2) - wd.pw / 2 - 3;
            if (lo > hi) continue;
            const cands = [Math.max(lo, Math.min(hi, wd.origCx)), (lo + hi) / 2];
            for (let x = lo; x <= hi; x += 6) cands.push(x);
            cands.push(hi);
            for (const cx of cands) {
              const sc = countConflicts(i, cx, s.y1, placedPills);
              const d = Math.hypot(cx - wd.origCx, s.y1 - wd.origCy);
              if (sc < bestScore || (sc === bestScore && d < bestDist)) {
                bestScore = sc;
                bestDist = d;
                bestCx = cx;
                bestCy = s.y1;
              }
            }
          } else if (Math.abs(s.x1 - s.x2) < 0.5) {
            const lo = Math.min(s.y1, s.y2) + wd.ph / 2 + 3;
            const hi = Math.max(s.y1, s.y2) - wd.ph / 2 - 3;
            if (lo > hi) continue;
            const cands = [Math.max(lo, Math.min(hi, wd.origCy)), (lo + hi) / 2];
            for (let y = lo; y <= hi; y += 6) cands.push(y);
            cands.push(hi);
            for (const cy of cands) {
              const sc = countConflicts(i, s.x1, cy, placedPills);
              const d = Math.hypot(s.x1 - wd.origCx, cy - wd.origCy);
              if (sc < bestScore || (sc === bestScore && d < bestDist)) {
                bestScore = sc;
                bestDist = d;
                bestCx = s.x1;
                bestCy = cy;
              }
            }
          }
        }
      };
      tryAxis(true);
      if (bestScore > 0) tryAxis(false);
      const rx = Math.round(bestCx - wd.pw / 2);
      const ry = Math.round(bestCy - wd.ph / 2);
      wd.pBg.setAttribute('x', String(rx));
      wd.pBg.setAttribute('y', String(ry));
      wd.pTxt.setAttribute('x', String(Math.round(bestCx)));
      wd.pTxt.setAttribute('y', String(Math.round(bestCy + 4.5)));
    }
    placedPills.push({ x: Number(wd.pBg.getAttribute('x') || 0), y: Number(wd.pBg.getAttribute('y') || 0), w: wd.pw, h: wd.ph });
  }
}

/**
 * Draws a clean rounded container header strip (top 26px bar + subtle divider) with capability title & optional scope tag.
 * Keeps `.svg-zone-title` / `.svg-plane-kicker` inside top 26px so `extractDiagramGraph` parses every container cleanly.
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {string} title
 * @param {string} titleCls
 * @param {string} [scopeTag]
 * @param {boolean} [accentBar]
 */
function drawContainerHeader(x, y, w, title, titleCls, scopeTag = '', accentBar = false) {
  const { hdrH, stacked, leftPad, rightPad } = containerHeaderLayout(w, title, scopeTag, accentBar);
  const g = svgEl('g');
  g.append(
    svgEl('path', {
      d: `M ${x} ${y + hdrH} L ${x} ${y + 8} Q ${x} ${y} ${x + 8} ${y} L ${x + w - 8} ${y} Q ${x + w} ${y} ${x + w} ${y + 8} L ${x + w} ${y + hdrH} Z`,
      class: 'svg-band-hdr',
    }),
    svgEl('line', { x1: x, y1: y + hdrH, x2: x + w, y2: y + hdrH, class: 'svg-band-divider' }),
  );
  if (accentBar) {
    g.append(svgEl('rect', { x: x + 10, y: y + 7, width: 3.5, height: 12, rx: 1.75, class: 'svg-accent-bar' }));
  }
  g.append(svgEl('text', { x: x + leftPad, y: y + 18, class: titleCls }, title));
  if (scopeTag) {
    g.append(
      stacked
        ? svgEl('text', { x: x + leftPad, y: y + 36, 'text-anchor': 'start', class: 'svg-scope-tag' }, scopeTag)
        : svgEl('text', { x: x + w - rightPad, y: y + 18, 'text-anchor': 'end', class: 'svg-scope-tag' }, scopeTag),
    );
  }
  return g;
}

/**
 * Draws an enterprise horizontal spanning plane with a clean title bar, capability kicker, and scope tag.
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} hBox
 * @param {string} kicker
 * @param {string} toneCls
 * @param {string} [scopeTag]
 */
function drawSpanningPlane(x, y, w, hBox, kicker, toneCls, scopeTag = '') {
  const g = svgEl('g', { class: toneCls });
  g.append(
    svgEl('rect', { x, y, width: w, height: hBox, rx: 8, class: 'svg-plane-zone' }),
    drawContainerHeader(x, y, w, kicker, 'svg-plane-kicker', scopeTag, true),
  );
  return g;
}

/**
 * Single source of truth for rendered v3.3 boxes (Zero Ghost Boxes rule: omitted if inactive/bypassed/deferred).
 * @param {Plan} plan
 */
function stageVisibility(plan) {
  const { inputs, decisions, pillars } = plan;
  const act = plan.activeComponents ?? {};
  const inGcp = inputs.host !== 'other';
  const geOnRuntime = inputs.callers === 'ge' && inputs.host === 'runtime';
  const gwDeferred = pillars.gateway.verdict === 'defer';
  const gwOpt = pillars.gateway.verdict === 'recommended' ? pillars.gateway.selectedOption.id : 'defer';
  const guardActive = pillars.guardrails.verdict === 'recommended';
  const guardOpt = pillars.guardrails.verdict === 'recommended' ? pillars.guardrails.selectedOption.id : 'defer';
  const hasCloudArmor = 'cloud-armor' in act ? Boolean(act['cloud-armor']) : !gwDeferred && !geOnRuntime && (plan.multiRegionActive || gwOpt === 'gw-alb-armor-swp');
  const hasGlobalAlb = 'global-alb' in act ? Boolean(act['global-alb']) : !gwDeferred && !geOnRuntime && gwOpt === 'gw-alb-armor-swp';
  const hasGkeMcg = 'gke-mcg' in act ? Boolean(act['gke-mcg']) : !gwDeferred && plan.multiRegionActive && inputs.host === 'gke';
  const hasToolTargets = inputs.mcpServers + inputs.otherAgents + inputs.apis > 0;
  const apigeeInPathEffective = plan.apigeeInPath && hasToolTargets;
  const hasApigeeEdge =
    'apigee-edge' in act
      ? Boolean(act['apigee-edge'])
      : (!gwDeferred && plan.apigeeEdgeAtIngress) || (!gwDeferred && (plan.apigeeExtProc || gwOpt === 'gw-apigee-extproc')) || apigeeInPathEffective;
  const apigeeAtIngress = hasApigeeEdge && plan.apigeeEdgeAtIngress;
  const apigeeExtProcCard = hasApigeeEdge && !apigeeAtIngress && (plan.apigeeExtProc || gwOpt === 'gw-apigee-extproc');
  const apigeeInPathCard = hasApigeeEdge && apigeeInPathEffective && !apigeeAtIngress && !apigeeExtProcCard;
  const apigeeIngressMediates = apigeeAtIngress && apigeeInPathEffective;
  const hasCloudRunFacade =
    'cloudrun-facade' in act
      ? Boolean(act['cloudrun-facade'])
      : !gwDeferred && !geOnRuntime && plan.multiRegionActive && inputs.host === 'runtime' && !apigeeAtIngress;
  const hasGatewayIn = 'gateway-in' in act ? Boolean(act['gateway-in']) : !gwDeferred && !geOnRuntime && decisions.gatewayIn.included;
  const hasModelArmor = 'model-armor' in act ? Boolean(act['model-armor']) : guardActive;
  const modelArmorAtEdge = hasModelArmor && guardOpt !== 'guard-direct-armor';
  const modelArmorDirect = hasModelArmor && guardOpt === 'guard-direct-armor';
  const hasSemanticGov = 'semantic-gov' in act ? Boolean(act['semantic-gov']) : decisions.governance.included && guardActive && guardOpt === 'guard-gw-armor-sgp';
  const hasGatewayOut = 'gateway-out' in act ? Boolean(act['gateway-out']) : !gwDeferred && (decisions.gatewayOut.included || (inGcp && gwOpt === 'gw-alb-armor-swp'));
  const hasAccessUap = 'access-uap' in act ? Boolean(act['access-uap']) : !gwDeferred && decisions.access.included;
  const hasHashiCorpVault = 'hashicorp-vault' in act ? Boolean(act['hashicorp-vault']) : pillars.secrets.verdict === 'recommended' && pillars.secrets.selectedOption.id === 'sec-hashicorp-vault';
  const hasAuthManager = 'auth-manager' in act ? Boolean(act['auth-manager']) : !hasHashiCorpVault && decisions.auth.included;
  const hasCatalog =
    'catalog' in act
      ? Boolean(act.catalog)
      : decisions.registry.included ||
        hasAuthManager ||
        (pillars.tools.verdict === 'recommended' &&
          pillars.tools.selectedOption.id !== 'tools-rag-grounding' &&
          pillars.tools.selectedOption.id !== 'tools-sandbox-egress');
  const hasRag = 'rag-grounding' in act ? Boolean(act['rag-grounding']) : inputs.ragMode !== 'none';
  const ragIsExternal = hasRag && (inputs.ragMode === 'google-search' || String(inputs.ragMode) === 'byo-vector-external');
  const hasInVpcRag = hasRag && !ragIsExternal;
  const hasKmsEkm = 'kms-ekm' in act ? Boolean(act['kms-ekm']) : inputs.encryption !== 'google-managed';
  const hasExternalCustodyEkm = hasKmsEkm && inputs.encryption === 'ekm';
  const hasSecretManager =
    'secret-manager' in act
      ? Boolean(act['secret-manager'])
      : pillars.secrets.verdict !== 'defer' &&
        !hasHashiCorpVault &&
        (!hasAuthManager ||
          pillars.secrets.selectedOption.id !== 'sec-auth-manager' ||
          inputs.modelMode === 'external-llm' ||
          inputs.encryption === 'ekm' ||
          String(inputs.ragMode) === 'byo-vector-external');
  const memActive = pillars.memory.verdict === 'recommended';
  const memOpt = pillars.memory.selectedOption.id;
  const hasSessions = 'sessions' in act ? Boolean(act.sessions) : memActive && (memOpt === 'mem-sessions' || memOpt === 'mem-memory-bank');
  const hasMemoryBank = 'memory-bank' in act ? Boolean(act['memory-bank']) : memActive && memOpt === 'mem-memory-bank';
  const hasSpannerDr = 'spanner-dr' in act ? Boolean(act['spanner-dr']) : memActive && memOpt === 'mem-external-spanner';
  const hasEvalEngine = 'eval-engine' in act ? Boolean(act['eval-engine']) : pillars.eval.verdict === 'recommended' && inputs.evalMode !== 'manual';
  const hasSiem = 'external-siem' in act ? Boolean(act['external-siem']) : inputs.siemStack === 'byo-siem';

  return {
    inGcp,
    geOnRuntime,
    gwDeferred,
    gwOpt,
    hasCloudArmor,
    hasGlobalAlb,
    hasGkeMcg,
    hasCloudRunFacade,
    apigeeAtIngress,
    apigeeExtProcCard,
    apigeeInPathCard,
    apigeeIngressMediates,
    hasApigeeEdge,
    hasGatewayIn,
    hasModelArmor,
    modelArmorAtEdge,
    modelArmorDirect,
    hasSemanticGov,
    hasGatewayOut,
    hasAccessUap,
    hasCatalog,
    hasRag,
    ragIsExternal,
    hasInVpcRag,
    hasKmsEkm,
    hasExternalCustodyEkm,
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
 * Live Apigee >=99.99% SLA requires 2+ regions AND dual/multi-regional/global Cloud KMS (or Google-managed keys);
 * Cloud EKM is excluded and regional Cloud KMS drops Apigee SLA to >=99.9%.
 * @param {Plan} plan
 * @returns {boolean}
 */
function hasApigee9999Sla(plan) {
  return Boolean(
    plan.multiRegionActive &&
      plan.inputs.encryption === 'cmek' &&
      !plan.scopes?.['kms-ekm']?.needsStandbyCopy,
  );
}

/**
 * Discrete 1-box-per-service global edge chain for multi-region topology matching `engine.js` `activeComponents` + `flowFor()`.
 * @param {Plan} plan
 * @returns {{ id: ComponentId, glyph: ComponentId, role: string, name: string, sub: string, pill?: string, warn?: boolean, stageBadge?: string | null }[]}
 */
function edgeBoxes(plan) {
  const v = stageVisibility(plan);
  const facts = plan.cardFacts;
  const apigee9999 = hasApigee9999Sla(plan);
  const apigeeSlaTag = facts?.['apigee-edge']?.slaLabel ?? (apigee9999 ? '>=99.99% SLA' : '>=99.9% SLA');

  const apigeeBox = {
    id: /** @type {ComponentId} */ ('apigee-edge'),
    glyph: /** @type {ComponentId} */ ('apigee-edge'),
    role: 'API Gateway',
    name: plan.inputs.host === 'other' ? 'Apigee Proxy (Multi-Region)' : 'Apigee (2+ Regions)',
    sub: v.apigeeIngressMediates ? 'Edge & Tool Auth' : apigeeSlaTag,
    pill: plan.inputs.host === 'other' ? 'Hybrid HA' : 'Eng. HA/DR',
    warn: plan.inputs.host !== 'other',
    stageBadge: facts?.['apigee-edge']?.stageBadge ?? null,
  };

  /** @type {{ id: ComponentId, glyph: ComponentId, role: string, name: string, sub: string, pill?: string, warn?: boolean, stageBadge?: string | null }[]} */
  const raw = [];
  if (v.hasCloudArmor) {
    raw.push({
      id: 'cloud-armor',
      glyph: 'cloud-armor',
      role: 'Edge WAF',
      name: 'Cloud Armor',
      sub: facts?.['cloud-armor']?.shortSub || 'DDoS & Edge WAF',
      stageBadge: facts?.['cloud-armor']?.stageBadge ?? null,
    });
  }
  if (v.hasGlobalAlb) {
    raw.push({
      id: 'global-alb',
      glyph: 'global-alb',
      role: 'Anycast L7',
      name: 'Global External ALB',
      sub: facts?.['global-alb']?.slaLabel ?? '>=99.99% SLA',
      ...(plan.inputs.host === 'cloudrun' ? { pill: 'Native HA' } : {}),
      stageBadge: facts?.['global-alb']?.stageBadge ?? null,
    });
  }
  if (v.hasGkeMcg) {
    raw.push({
      id: 'gke-mcg',
      glyph: 'gke-mcg',
      role: 'GKE Ingress',
      name: 'Multi-Cluster Gateway',
      sub: 'MCG + ALB >=99.99%',
      pill: 'Native HA',
      stageBadge: facts?.['gke-mcg']?.stageBadge ?? null,
    });
  }
  if (v.apigeeAtIngress) {
    raw.push(apigeeBox);
  }
  if (v.hasCloudRunFacade) {
    raw.push({
      id: 'cloudrun-facade',
      glyph: 'cloudrun-facade',
      role: 'Edge',
      name: 'Cloud Run Facade',
      sub: '2+ reg · NEGs',
      pill: 'Eng. HA/DR',
      warn: true,
      stageBadge: facts?.['cloudrun-facade']?.stageBadge ?? null,
    });
  }
  return raw.map((item) => {
    const scopeBlocked = plan.scopes?.[item.id]?.available === false || facts?.[item.id]?.available === false;
    if (!scopeBlocked) return item;
    return {
      ...item,
      sub: facts?.[item.id]?.shortSub || 'Unavailable here',
      pill: 'Blocked',
      warn: false,
      stageBadge: null,
    };
  });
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
  const statusPill = (/** @type {PillarId} */ p, /** @type {ComponentId | undefined} */ cid = undefined) => {
    const r = rec(p);
    if (cid && (plan.scopes?.[cid]?.available === false || plan.cardFacts?.[cid]?.available === false)) {
      return { badge: 'Blocked', badgeTone: /** @type {const} */ ('err') };
    }
    if (!r.selectedOption.available) return { badge: 'Unavailable', badgeTone: /** @type {const} */ ('err') };
    if (r.verdict === 'defer') return { badge: 'Deferred', badgeTone: /** @type {const} */ ('def') };
    const hasFact = Boolean(cid && plan.cardFacts && Object.prototype.hasOwnProperty.call(plan.cardFacts, cid));
    const factStage = cid ? plan.cardFacts?.[cid]?.stageBadge : null;
    if (factStage) return { badge: factStage, badgeTone: /** @type {const} */ ('info') };
    if (r.override !== 'auto') return { badge: 'Custom', badgeTone: /** @type {const} */ ('info') };
    if (hasFact) return {};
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
    case 'global-alb':
      return {
        title: 'Global ALB',
        product: 'Global External ALB',
        sub: '>=99.99% Anycast ingress',
        stateCls: stateOf('gateway'),
        ...statusPill('gateway', id),
      };
    case 'gke-mcg':
      return {
        title: 'GKE Ingress',
        product: 'Multi-Cluster Gateway',
        sub: 'Multi-cluster ingress',
        stateCls: stateOf('gateway'),
        ...statusPill('gateway', id),
      };
    case 'cloudrun-facade':
      return {
        title: 'Cloud Run Facade',
        product: '2+ Regions · Serverless NEGs',
        sub: 'Regional BFF behind ALB',
        stateCls: stateOf('gateway'),
        ...statusPill('gateway', id),
      };
    case 'apigee-edge': {
      if (!plan.apigeeEdgeAtIngress && (plan.apigeeExtProc || gwOpt.id === 'gw-apigee-extproc')) {
        const sp = statusPill('gateway', id);
        return {
          title: 'Apigee Check',
          product: 'Apigee Policy Checks',
          sub: 'Inspect only (no forwarding)',
          stateCls: stateOf('gateway'),
          ...(sp.badge ? sp : { badge: 'Inspect', badgeTone: /** @type {const} */ ('info') }),
        };
      }
      if (!plan.apigeeEdgeAtIngress && plan.apigeeInPath) {
        const sp = statusPill('tools', id);
        return {
          title: 'Apigee Proxy',
          product: 'Apigee MCP / API Proxy',
          sub: 'No Direct Access · Per-Tool',
          stateCls: stateOf('tools'),
          ...(sp.badge ? sp : { badge: 'In-Path', badgeTone: /** @type {const} */ ('info') }),
        };
      }
      const hybrid = !inGcp;
      const dualRole = plan.apigeeInPath && inputs.mcpServers + inputs.otherAgents + inputs.apis > 0;
      return {
        title: hybrid ? 'Apigee Proxy' : 'Apigee Gateway',
        product: hybrid ? 'Apigee Cross-Cloud' : dualRole ? 'Apigee AI & Tool Proxy' : 'Apigee AI & API Proxy',
        sub: dualRole ? 'Front-Door & Tool Proxy' : hybrid ? 'Front-Door & Outbound Gov.' : 'LLM quotas & SanitizePrompt',
        stateCls: stateOf('gateway'),
        ...statusPill('gateway', id),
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
            ? 'Inbound AuthZ · 1 Policy'
            : gwOpt.id === 'gw-alb-armor-swp'
              ? '>=99.99% ALB · 99.99% SWP'
              : 'Inbound AuthN/AuthZ check',
        stateCls: stateOf('gateway'),
        ...statusPill('gateway', id),
      };
    }
    case 'gateway-out': {
      const product =
        gwOpt.id === 'gw-managed' || gwOpt.id === 'gw-apigee-extproc' || gwOpt.id === 'gw-xc-agent-gateway'
          ? 'Agent Gateway Egress'
          : gwOpt.id === 'gw-alb-armor-swp'
            ? 'Secure Web Proxy'
            : gwOpt.id.startsWith('gw-apigee')
              ? 'Apigee Egress Proxy'
              : 'VPC Firewall Egress';
      const sub =
        gwOpt.id === 'gw-alb-armor-swp'
          ? plan.multiRegionActive
            ? 'Allowlist egress'
            : 'AuthZ: Allowlist Egress'
          : gwOpt.id === 'gw-apigee-extproc'
            ? plan.multiRegionActive
              ? 'Default-deny + Apigee'
              : 'AuthZ: Default-deny + Apigee'
            : gwOpt.id.startsWith('gw-apigee')
              ? plan.multiRegionActive
                ? 'Apigee egress policy'
                : 'AuthZ: Apigee egress policy'
              : gwOpt.id === 'gw-managed' || gwOpt.id === 'gw-xc-agent-gateway'
                ? plan.multiRegionActive
                  ? 'Default-deny egress'
                  : 'AuthZ: Default-deny egress'
                : plan.multiRegionActive
                  ? 'VPC firewall egress'
                  : 'AuthZ: VPC firewall egress';
      return {
        title: 'Egress Gateway',
        product,
        sub,
        stateCls: stateOf('gateway'),
        ...statusPill('gateway', id),
      };
    }
    case 'model-armor': {
      const maScope = plan.multiRegionActive ? plan.scopes?.['model-armor'] : undefined;
      const product =
        guardOpt.id === 'guard-direct-armor'
          ? 'Model Armor (direct)'
          : guardOpt.id === 'guard-apigee-armor'
            ? 'Apigee Model Armor'
            : 'Model Armor Inline';
      const sub =
        maScope && !maScope.needsStandbyCopy
          ? `${maScope.locationLabel} · No SLA`
          : guardOpt.id === 'guard-direct-armor'
            ? plan.multiRegionActive
              ? 'Fail-open risk'
              : 'REST API (fail-open risk)'
            : 'Prompt & DLP screening';
      return {
        title: 'Model Armor',
        product,
        sub,
        stateCls: stateOf('guardrails'),
        ...statusPill('guardrails', id),
      };
    }
    case 'semantic-gov': {
      const blocked = Boolean(decisions.governance.availability.blocked);
      return {
        title: 'Semantic Governance',
        product: 'Semantic Governance',
        sub: blocked ? 'Turn on Preview to enable' : 'AuthZ: Preview · No Stream',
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
        ...statusPill('deploy', id),
      };
    }
    case 'identity': {
      const idOpt = opt('identity');
      const spiffe = idOpt.id === 'id-agent-identity' || idOpt.id === 'id-agent-identity-secret';
      const idScope = plan.multiRegionActive ? plan.scopes?.identity : undefined;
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
          ? 'AuthN: Default SA (Risk)'
          : idScope && !idScope.needsStandbyCopy
            ? inputs.idpStack === 'byo-idp'
              ? 'AuthN: Global WIF Pool'
              : idOpt.id === 'id-gke-wif'
                ? 'AuthN: GKE WIF · Global'
                : 'AuthN: Global Service Acct'
            : spiffe
              ? 'AuthN: SPIFFE principal://'
              : inputs.idpStack === 'byo-idp'
                ? 'AuthN: Okta / Entra WIF'
                : idOpt.id === 'id-custom-sa-secret'
                  ? 'AuthN: Custom Service Acct'
                  : 'AuthN: Secretless IAM / WIF';
      return {
        title: 'Identity',
        product,
        sub,
        stateCls: stateOf('identity'),
        ...statusPill('identity', id),
      };
    }
    case 'idp-byo':
      return {
        title: 'IdP',
        product: 'Okta / Entra',
        sub: 'Workforce · WIF',
        stateCls: 'is-byo',
        badge: 'BYO 3P',
        badgeTone: 'warn',
      };
    case 'auth-manager': {
      const stage = plan.componentStages?.['auth-manager'] ?? decisions.auth.availability.stage;
      const blocked = Boolean(decisions.auth.availability.blocked);
      const amScope = plan.multiRegionActive ? plan.scopes?.['auth-manager'] : undefined;
      const mrTag = amScope && !amScope.needsStandbyCopy ? (amScope.locationLabel.startsWith('eu') ? 'eu MR' : 'us MR') : '';
      const sub = mrTag
        ? String(inputs.ragMode) === 'byo-vector-external'
          ? `AuthN: Vector Keys · ${mrTag}`
          : inputs.modelMode === 'external-llm'
            ? `AuthN: API Keys · ${mrTag}`
            : inputs.creds === 'user'
              ? `AuthN: 3LO · ${amScope?.locationLabel}`
              : `AuthN: 2LO · ${amScope?.locationLabel}`
        : String(inputs.ragMode) === 'byo-vector-external'
          ? inputs.creds === 'user'
            ? 'AuthN: 3LO · Vector Keys'
            : 'AuthN: 2LO · Vector Keys'
          : inputs.modelMode === 'external-llm'
            ? 'AuthN: Brokered API Keys'
            : inputs.creds === 'user'
              ? 'AuthN: 3LO User Vault'
              : 'AuthN: 2LO/Key Vault';
      return {
        title: 'Auth Manager',
        product: 'Agent Auth Manager',
        sub,
        stateCls: blocked ? 'is-unavailable' : 'is-recommended',
        ...(blocked ? { badge: 'Blocked', badgeTone: /** @type {const} */ ('err') } : stage === 'preview' ? { badge: 'Preview', badgeTone: /** @type {const} */ ('info') } : {}),
      };
    }
    case 'secret-manager': {
      const isGlobal = opt('secrets').id === 'sec-secret-manager-global';
      const sp = statusPill('secrets', id);
      const reason =
        String(inputs.ragMode) === 'byo-vector-external'
          ? '99.95% · Vector DB Keys'
          : plan.multiRegionActive && isGlobal
            ? 'Global · Auto-replicated'
            : inputs.modelMode === 'external-llm'
              ? '99.95% SLA · API Keys'
              : inputs.encryption === 'ekm'
                ? '99.95% SLA · EKM keys'
                : inputs.creds === 'none'
                  ? '99.95% SLA · App Secrets'
                  : '99.95% SLA · Static Keys';
      return {
        title: 'Secret Manager',
        product: isGlobal ? 'Secret Manager (Global)' : 'Secret Manager',
        sub: plan.multiRegionActive && !isGlobal ? `Regional · ${reason.replace('99.95% SLA · ', '')}` : reason,
        stateCls: 'is-recommended',
        ...sp,
      };
    }
    case 'hashicorp-vault':
      return {
        title: 'Vault (BYO)',
        product: 'HashiCorp Vault',
        sub: 'SPIFFE/OIDC JWT · Lease',
        stateCls: 'is-byo',
        badge: 'BYO 3P',
        badgeTone: 'warn',
      };
    case 'kms-ekm': {
      const isEkm = inputs.encryption === 'ekm';
      const kmsScope = plan.multiRegionActive ? plan.scopes?.['kms-ekm'] : undefined;
      const sub = kmsScope
        ? kmsScope.needsStandbyCopy
          ? isEkm
            ? 'Regional EKM'
            : 'Regional CMEK'
          : `${kmsScope.locationLabel} · ${isEkm ? 'EKM' : 'CMEK'}`
        : isEkm
          ? 'Fortanix · Futurex · Thales'
          : '>=99.99% HSM / CMEK';
      return {
        title: isEkm ? 'Cloud EKM' : 'Cloud KMS',
        product: isEkm ? 'External Key Manager' : 'Customer-Managed Keys',
        sub,
        stateCls: 'is-recommended',
        badge: isEkm ? 'EKM' : 'CMEK',
        badgeTone: isEkm ? 'warn' : 'info',
      };
    }
    case 'sessions': {
      const sesScope = plan.multiRegionActive ? plan.scopes?.sessions : undefined;
      return {
        title: 'Sessions',
        product: 'Agent Sessions',
        sub: sesScope ? (sesScope.needsStandbyCopy ? 'Primary + Standby' : `${sesScope.locationLabel} · 365d TTL`) : 'Short-term · 365d TTL',
        stateCls: stateOf('memory'),
        ...statusPill('memory', id),
      };
    }
    case 'memory-bank': {
      const mbScope = plan.multiRegionActive ? plan.scopes?.['memory-bank'] : undefined;
      return {
        title: 'Memory Bank',
        product: 'Vertex Memory Bank',
        sub: mbScope ? (mbScope.needsStandbyCopy ? 'Primary + Standby' : `${mbScope.locationLabel} · Long-term`) : 'Long-term · 365d memory',
        stateCls: stateOf('memory'),
        ...statusPill('memory', id),
      };
    }
    case 'spanner-dr':
      return {
        title: 'State Store DR',
        product: 'Firestore · Spanner (ACID)',
        sub: 'Session (FS) / Tx (Spanner)',
        stateCls: 'is-recommended',
        ...statusPill('memory', id),
      };
    case 'sandbox-exec': {
      const sbScope = plan.multiRegionActive ? plan.scopes?.['sandbox-exec'] : undefined;
      const sp = statusPill('tools', id);
      return {
        title: 'Agent Sandbox',
        product: 'Code Sandbox',
        sub: sbScope && !sbScope.needsStandbyCopy ? `${sbScope.locationLabel} · Isolated` : 'No Parent IAM · No Audit',
        stateCls: 'is-recommended',
        ...sp,
      };
    }
    case 'access-uap':
      return {
        title: 'Access Policy',
        product: 'IAM Unified Access',
        sub: 'AuthZ: Global Policy → Egress',
        stateCls: 'is-recommended',
        ...statusPill('gateway', id),
      };
    case 'rag-grounding': {
      const m = inputs.ragMode;
      const userObo = inputs.authzModel === 'user-obo';
      if (m === 'rag-engine') {
        const sp = statusPill('tools', id);
        return {
          title: 'RAG Engine',
          product: 'Vertex AI RAG Engine',
          sub: userObo ? 'RagManagedDb · App ACLs!' : 'RagManagedDb · No Residency',
          stateCls: stateOf('tools'),
          ...sp,
        };
      }
      if (m === 'google-search') {
        return {
          title: 'Search',
          product: 'Web Search Grounding',
          sub: 'Public Web · Outside VPC',
          stateCls: 'is-byo',
          badge: 'Public Web',
          badgeTone: 'warn',
        };
      }
      if (String(m) === 'byo-vector-external') {
        return {
          title: 'Vector',
          product: 'Pinecone / Weaviate / Atlas',
          sub: 'External 3P · API Key',
          stateCls: 'is-byo',
          badge: 'External 3P',
          badgeTone: 'warn',
        };
      }
      if (m === 'byo-vector') {
        return {
          title: 'Vector',
          product: 'AlloyDB ScaNN / Spanner',
          sub: userObo ? 'SQL + Vector + User RLS' : 'SQL + Vector + Row RLS',
          stateCls: 'is-recommended',
          badge: 'Customer DB',
          badgeTone: 'info',
        };
      }
      const ragScope = plan.multiRegionActive ? plan.scopes?.['rag-grounding'] : undefined;
      const sp = statusPill('tools', id);
      const badge = userObo ? { badge: 'Preview', badgeTone: /** @type {const} */ ('info') } : sp;
      return {
        title: 'Agent Search',
        product: 'Vertex AI Search (ACLs)',
        sub: userObo ? '99.9% SLA · User OBO ACLs' : ragScope ? `${ragScope.locationLabel} · 99.9%` : '99.9% SLA · us/eu/global',
        stateCls: stateOf('tools'),
        ...badge,
      };
    }
    case 'catalog': {
      const toolsOpt = opt('tools');
      const product = toolsOpt.id === 'tools-apigee-mcp' ? 'Apigee API Hub' : 'Agent Registry';
      const catScope = plan.multiRegionActive ? plan.scopes?.catalog : undefined;
      const sub = catScope
        ? catScope.needsStandbyCopy
          ? 'Global + Regional Bind'
          : 'Global Registry · MCPs'
        : decisions.auth.included
          ? 'Auto-indexed · Auth Bind'
          : inGcp && inputs.host === 'runtime'
            ? 'Auto-indexed · MCP Catalog'
            : inGcp
              ? 'Auto-registered · MCP'
              : 'Manual directory · MCP/A2A';
      return {
        title: 'Catalog',
        product,
        sub,
        stateCls: toolsOpt.id === 'tools-apigee-mcp' ? stateOf('tools') : 'is-recommended',
        ...statusPill(toolsOpt.id === 'tools-apigee-mcp' ? 'tools' : 'deploy', id),
      };
    }
    case 'cloud-trace-log': {
      const trScope = plan.multiRegionActive ? plan.scopes?.['cloud-trace-log'] : undefined;
      return {
        title: 'Cloud Trace',
        product: 'Cloud Trace & Logs',
        sub: trScope ? (trScope.needsStandbyCopy ? 'Global · Regional Logs' : 'Global Project · OTLP & Logs') : 'OTLP Spans · Audit Logs',
        stateCls: decisions.telemetry.included ? 'is-recommended' : stateOf('eval'),
        ...statusPill('eval', id),
      };
    }
    case 'eval-engine': {
      const ev = opt('eval');
      const evId = String(ev.id);
      if (evId === 'eval-byo-oss') {
        return {
          title: 'OSS Eval',
          product: 'RAGAS / DeepEval (BYO)',
          sub: 'Pre-release CI/CD · Off Path',
          stateCls: 'is-byo',
          badge: 'BYO 3P',
          badgeTone: 'warn',
        };
      }
      const isOnline = inputs.evalMode === 'online-offline';
      const isHybrid = evId === 'eval-hybrid-vertex-oss';
      const title = isOnline ? 'Online Monitor' : 'CI/CD Eval';
      const product = isOnline
        ? isHybrid
          ? 'Online Monitor + RAGAS'
          : 'Online Evaluator'
        : isHybrid
          ? 'Vertex AI + RAGAS CI'
          : inputs.evalMode === 'offline'
            ? 'Offline CI/CD Evals'
            : 'Evaluation Readiness';
      const sub = isOnline
        ? 'Sampled Traces (~10m)'
        : evId === 'eval-otlp-genai'
          ? 'GenAI client.evals · Off Path'
          : 'Pre-release CI/CD · Off Path';
      return {
        title,
        product,
        sub,
        stateCls: stateOf('eval'),
        ...(isHybrid ? { badge: 'Hybrid', badgeTone: /** @type {const} */ ('info') } : {}),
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
  const id = DEST_NODES[dest.kind] ?? 'rag-grounding';
  if (String(dest.kind) === 'ext-rag') return 'External Vector DB (3P)';
  if (id === 'model-endpoint') {
    const mode = plan.inputs.modelMode;
    const scopeKind = plan.scopes?.['model-endpoint']?.kind;
    if (mode === 'gemini-pt') {
      if (plan.inputs.dataResidency) return scopeKind === 'multi-region' ? 'Gemini PT · Resident' : 'Gemini PT (Regional)';
      return scopeKind === 'multi-region' ? 'Gemini PT Multi-Region' : 'Gemini Provisioned';
    }
    if (mode === 'gemini-global') return 'Gemini Global';
    if (mode === 'model-garden-3p') return 'Model Garden 3P MaaS';
    if (mode === 'external-llm') return 'External LLM (HTTPS)';
    return plan.pillars.model.selectedOption.shortName || 'Gemini Regional';
  }
  if (id === 'tools-mcp') return `${dest.label} (MCP)`;
  if (id === 'dest:a2a') return `${dest.label} (A2A)`;
  if (id === 'dest:api') return `${dest.label} (REST)`;
  return 'GCP Data (BQ / GCS)';
}

/**
 * Trust-boundary posture badge rendered on Zone 3 destination cards.
 * @param {Destination} dest
 * @param {Plan} plan
 * @returns {{ text: string, warn: boolean }}
 */
function destBoundaryBadge(dest, plan) {
  const kind = String(dest.kind);
  if (kind === 'ext-rag') return { text: 'External 3P', warn: true };
  if (kind === 'google') {
    if (plan.multiRegionActive && plan.scopes?.['dest:data']?.kind === 'multi-region') {
      return { text: plan.inputs.vpcsc ? 'No DR · VPC-SC' : 'No BQ DR', warn: true };
    }
    return { text: plan.inputs.vpcsc ? 'In Perimeter' : 'Google Cloud Project', warn: false };
  }
  if (kind === 'model') {
    const m = plan.inputs.modelMode;
    const factSub = plan.cardFacts?.['model-endpoint']?.shortSub;
    const scopeKind = plan.scopes?.['model-endpoint']?.kind;
    if (m === 'gemini-global') return { text: factSub || 'Global · 99.5% SLA', warn: true };
    if (m === 'model-garden-3p') return { text: factSub || (plan.inputs.dataResidency ? 'Partner · Resident' : 'Partner MaaS · Region'), warn: false };
    if (m === 'external-llm') return { text: factSub || 'External 3P Model API', warn: true };
    if (factSub) return { text: factSub, warn: false };
    if (plan.inputs.dataResidency) {
      return { text: scopeKind === 'multi-region' ? 'US / EU Residency' : 'Regional Residency', warn: false };
    }
    if (scopeKind === 'multi-region') return { text: 'US / EU Multi-Reg', warn: false };
    return { text: plan.inputs.vpcsc ? 'VPC Perimeter' : 'Regional · 99.5%', warn: false };
  }
  return plan.inputs.privateDest ? { text: 'VPC PSC', warn: false } : { text: 'External 3P', warn: true };
}

/**
 * @param {Actions} actions
 * @param {{ iconPack?: IconPack | null }} [options]
 * @returns {StageView}
 */
export function createStage(actions, options = {}) {
  const iconPack = options.iconPack === undefined ? ICON_PACK : options.iconPack;
  /**
   * @param {PillarId | ComponentId | 'resilience' | 'ekm-custody' | 'dest'} kind
   * @param {number} x
   * @param {number} y
   * @param {number} [size]
   * @param {string} [product]
   */
  const glyph = (kind, x, y, size = 20, product = '') => drawGcpGlyph(kind, x, y, size, product, iconPack);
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

  /** @type {Set<string>} */
  let blockedNodes = new Set();
  const isNodeUnavailable = (/** @type {ComponentId | PillarId | string} */ id, /** @type {Plan} */ _plan) => blockedNodes.has(id);

  // Pan & Zoom state
  const READABLE_MIN_SCALE = 0.62;
  let currentVw = 1008;
  let currentVh = 760;
  let zoomMode = /** @type {'readable' | 'fit' | 'custom'} */ (isMobile ? 'fit' : 'readable');
  let scale = 1;
  let panX = 0;
  let panY = 0;
  let lastTabletWidth = false;
  /** @type {Array<{ x: number, y: number, w: number, h: number, blocked: boolean }>} */
  let cardRects = [];
  const trackCardRect = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ hBox, /** @type {boolean} */ blocked = false) => {
    cardRects.push({ x, y, w, h: hBox, blocked });
  };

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
  const zoomReadableBtn = h('button', {
    type: 'button',
    class: 'zoom-btn zoom-readable-btn',
    'aria-pressed': 'true',
    title: 'Legible landing zoom (>= 62% scale) without shrinking text below readable floor',
    text: 'Readable',
    onclick: () => zoomReadable(),
  });
  const zoomFitBtn = h('button', {
    type: 'button',
    class: 'zoom-btn',
    'aria-pressed': 'false',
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
  const zoomReadout = h('span', { class: 'zoom-readout', hidden: true, 'aria-live': 'off' });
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
  /** @type {{ leftOpen: boolean, rightOpen: boolean } | null} */
  let preFocusPanels = null;
  let layoutChoice = /** @type {'auto' | 'standard' | 'landscape'} */ ('auto');
  let lastFocusState = false;
  let lastPresentState = false;
  /** @type {'standard' | 'landscape'} */
  let renderedLayout = 'standard';
  /** @param {Model | null} [m] @returns {{ showSwitch: boolean, layout: 'standard' | 'landscape' }} */
  const resolveLayoutState = (m = model) => {
    if (isMobile || !m) return { showSwitch: false, layout: 'standard' };
    const inPresent = Boolean(m.ui.present);
    const inFocus = !inPresent && !m.ui.leftOpen && !m.ui.rightOpen;
    if (!inPresent && !inFocus) return { showSwitch: false, layout: 'standard' };
    if (inPresent) return { showSwitch: true, layout: layoutChoice === 'standard' ? 'standard' : 'landscape' };
    return { showSwitch: true, layout: layoutChoice === 'landscape' ? 'landscape' : 'standard' };
  };
  const toggleFocusDiagram = () => {
    if (isMobile) return;
    const focused = Boolean(model && !model.ui.leftOpen && !model.ui.rightOpen);
    if (focused) {
      const prev = preFocusPanels ?? { leftOpen: true, rightOpen: true };
      preFocusPanels = null;
      actions.setUi({ leftOpen: prev.leftOpen, rightOpen: prev.rightOpen });
    } else {
      preFocusPanels = {
        leftOpen: model?.ui.leftOpen ?? true,
        rightOpen: model?.ui.rightOpen ?? true,
      };
      actions.setUi({ leftOpen: false, rightOpen: false });
    }
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        if (!model?.ui.present && resolveLayoutState(model).layout !== 'landscape') {
          zoomReadable();
        }
      });
    }
  };
  const focusBtn = h('button', {
    type: 'button',
    class: 'zoom-btn zoom-focus-btn',
    'aria-pressed': 'false',
    title: 'Hide left and right panels to inspect diagram at larger scale (F)',
    text: 'Focus diagram',
    onclick: () => toggleFocusDiagram(),
  });
  const layoutStdBtn = h('button', {
    type: 'button',
    class: 'zoom-btn zoom-layout-btn',
    'aria-pressed': 'true',
    title: 'Standard vertical architecture layout',
    text: 'Standard',
    onclick: () => {
      layoutChoice = 'standard';
      zoomMode = 'readable';
      panX = 0;
      panY = 0;
      renderSvg();
    },
  });
  const layoutLandBtn = h('button', {
    type: 'button',
    class: 'zoom-btn zoom-layout-btn',
    'aria-pressed': 'false',
    title: '16:9 landscape architecture layout (left-to-right flow)',
    text: 'Landscape',
    onclick: () => {
      layoutChoice = 'landscape';
      zoomMode = 'fit';
      panX = 0;
      panY = 0;
      renderSvg();
    },
  });
  const layoutSwitch = h(
    'span',
    { class: 'zoom-layout-group', role: 'group', 'aria-label': 'Diagram layout', hidden: true },
    h('span', { class: 'zoom-layout-label', text: 'Layout:' }),
    layoutStdBtn,
    layoutLandBtn,
  );
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('keydown', (event) => {
      if (!el.isConnected) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key.toLowerCase() !== 'f') return;
      const tgt = event.target;
      if (tgt instanceof Element && tgt.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return;
      event.preventDefault();
      toggleFocusDiagram();
    });
  }
  const zoomBar = h('div', { class: 'zoom-bar', role: 'group', 'aria-label': 'Diagram zoom' }, zoomOutBtn, zoomReadableBtn, zoomFitBtn, zoom100Btn, zoomReadout, zoomInBtn, layoutSwitch, focusBtn);

  const makeEdgeChip = (/** @type {'left' | 'right' | 'top' | 'bottom'} */ edge) =>
    h('button', {
      type: 'button',
      class: `edge-overflow-chip is-${edge}`,
      hidden: true,
      onclick: () => actions.zoomFit(),
    });
  const edgeChips = {
    left: makeEdgeChip('left'),
    right: makeEdgeChip('right'),
    top: makeEdgeChip('top'),
    bottom: makeEdgeChip('bottom'),
  };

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

  const metaFields = inlineNameFields(actions);
  const metaBar = h('div', { class: 'stage-meta-bar' }, metaFields.el);
  const canvas = h('div', { class: 'stage-canvas' }, svg, presentExit);
  const edgeDock = h(
    'div',
    { class: 'stage-edge-dock', hidden: true, role: 'group', 'aria-label': 'Off-screen diagram cards' },
    edgeChips.left,
    edgeChips.top,
    edgeChips.bottom,
    edgeChips.right,
  );
  const stageFrame = h('div', { class: 'stage-frame' }, metaBar, canvas, edgeDock);

  const edgeArrows = {
    left: '← ',
    top: '↑ ',
    bottom: '↓ ',
    right: '',
  };
  const edgeSuffixes = {
    left: '',
    top: '',
    bottom: '',
    right: ' →',
  };

  const updateEdgeAffordances = () => {
    if (isMobile || zoomMode === 'fit') {
      edgeDock.hidden = true;
      for (const chip of Object.values(edgeChips)) chip.hidden = true;
      return;
    }
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      edgeDock.hidden = true;
      for (const chip of Object.values(edgeChips)) chip.hidden = true;
      return;
    }
    const cx = rect.width / 2 + panX;
    const cy = rect.height / 2 + panY;
    const counts = {
      left: { n: 0, blocked: 0 },
      right: { n: 0, blocked: 0 },
      top: { n: 0, blocked: 0 },
      bottom: { n: 0, blocked: 0 },
    };
    for (const box of cardRects) {
      const l = cx + (box.x - currentVw / 2) * scale;
      const r = cx + (box.x + box.w - currentVw / 2) * scale;
      const t = cy + (box.y - currentVh / 2) * scale;
      const b = cy + (box.y + box.h - currentVh / 2) * scale;
      const outL = Math.max(0, -l);
      const outR = Math.max(0, r - rect.width);
      const outT = Math.max(0, -t);
      const outB = Math.max(0, b - rect.height);
      const maxOut = Math.max(outL, outR, outT, outB);
      if (maxOut <= 12) continue;
      /** @type {'left' | 'right' | 'top' | 'bottom'} */
      const edge = maxOut === outR ? 'right' : maxOut === outL ? 'left' : maxOut === outB ? 'bottom' : 'top';
      counts[edge].n++;
      if (box.blocked) counts[edge].blocked++;
    }
    let anyVisible = false;
    for (const edge of /** @type {const} */ (['left', 'top', 'bottom', 'right'])) {
      const chip = edgeChips[edge];
      const { n, blocked } = counts[edge];
      if (n <= 0) {
        chip.hidden = true;
        chip.classList.remove('is-blocked');
        continue;
      }
      const noun = n === 1 ? 'card' : 'cards';
      const blockedSuffix = blocked > 0 ? ` (${blocked} Blocked)` : '';
      chip.textContent = `${edgeArrows[edge]}${n} more ${noun}${blockedSuffix}${edgeSuffixes[edge]} · Fit`;
      chip.setAttribute('aria-label', `${n} more ${noun} outside ${edge} edge${blocked > 0 ? `, ${blocked} Blocked` : ''}. Click to Fit full diagram.`);
      chip.classList.toggle('is-blocked', blocked > 0);
      chip.hidden = false;
      anyVisible = true;
    }
    edgeDock.hidden = !anyVisible;
  };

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
      zoomReadableBtn.setAttribute('aria-pressed', 'false');
      zoomReadableBtn.textContent = 'Readable';
      zoomFitBtn.setAttribute('aria-pressed', 'true');
      zoomFitBtn.textContent = 'Fit';
      zoom100Btn.setAttribute('aria-pressed', 'false');
      zoomReadout.hidden = true;
      updateEdgeAffordances();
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
    const isReadableActive = zoomMode === 'readable';
    const isFitActive = zoomMode === 'fit';
    const is100Active = zoomMode === 'custom' && Math.abs(scale - 1) < 0.02;
    zoomReadableBtn.setAttribute('aria-pressed', String(isReadableActive));
    zoomReadableBtn.textContent = isReadableActive ? `Readable (${pct}%)` : 'Readable';
    zoomFitBtn.setAttribute('aria-pressed', String(isFitActive));
    zoomFitBtn.textContent = isFitActive ? `Fit (${pct}%)` : 'Fit';
    zoom100Btn.setAttribute('aria-pressed', String(is100Active));
    zoomReadout.hidden = isReadableActive || isFitActive || is100Active;
    zoomReadout.textContent = `${pct}%`;
    updateEdgeAffordances();
  };

  const computeFitScale = () => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return 0.56;
    const fit = Math.min((rect.width - 12) / currentVw, (rect.height - 12) / currentVh);
    return Math.max(0.28, Math.min(1.25, Number(fit.toFixed(3))));
  };

  const computeReadableTransform = () => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return { scale: READABLE_MIN_SCALE, panX: 0, panY: 0 };
    const fitW = Math.max(0.28, Math.floor(((rect.width - 12) / currentVw) * 1000) / 1000);
    const fitH = (rect.height - 12) / currentVh;
    // Default landing must fit the full diagram width (zoom = min(readableTarget, fitW)) with left-edge pan origin;
    // keep compact single-region wholly visible on landing when height fits cleanly >= 0.56 legible scale.
    const readableTarget = currentVw <= 1060 && fitH >= 0.56 ? Math.min(1.0, Number(fitH.toFixed(3))) : 1.0;
    const s = Math.max(0.28, Math.min(readableTarget, fitW));
    const scaledW = currentVw * s;
    const scaledH = currentVh * s;
    if (fitH >= s && scaledW <= rect.width - 12) {
      return { scale: s, panX: 0, panY: 0 };
    }
    const maxPanX = Math.max(0, Math.round((scaledW - rect.width) / 2) + 8);
    const maxPanY = Math.max(0, Math.round((scaledH - rect.height) / 2) + 8);
    const rawX = scaledW <= rect.width - 12 ? 0 : maxPanX;
    const rawY = scaledH > rect.height - 12 ? maxPanY : 0;
    return {
      scale: s,
      panX: Math.max(-maxPanX, Math.min(maxPanX, rawX)),
      panY: Math.max(-maxPanY, Math.min(maxPanY, rawY)),
    };
  };

  const zoomReadable = () => {
    zoomMode = 'readable';
    const t = computeReadableTransform();
    scale = t.scale;
    panX = t.panX;
    panY = t.panY;
    applyTransform();
    return scale;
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

  let activePointerId = -1;
  canvas.addEventListener('dragstart', (event) => event.preventDefault());
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    if (event.target instanceof Element && event.target.closest('.zoom-bar, .present-exit-chip, .edge-overflow-chip')) return;
    dragging = true;
    movedDrag = false;
    activePointerId = event.pointerId;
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
      try {
        if (activePointerId >= 0) canvas.setPointerCapture?.(activePointerId);
      } catch {
        // Ignore synthetic pointer events without an active native pointer id.
      }
    }
    if (movedDrag) {
      panX = basePanX + dx;
      panY = basePanY + dy;
      applyTransform();
    }
  });
  const endPanDrag = () => {
    if (!dragging) return;
    dragging = false;
    canvas.classList.remove('is-panning');
    try {
      if (activePointerId >= 0) canvas.releasePointerCapture?.(activePointerId);
    } catch {
      // Ignore if pointer capture was not active.
    }
    activePointerId = -1;
    if (movedDrag) {
      suppressNextClick = true;
      window.setTimeout(() => {
        suppressNextClick = false;
      }, 50);
    }
  };
  window.addEventListener('pointerup', endPanDrag);
  window.addEventListener('pointercancel', endPanDrag);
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
      if (isMobile) {
        const nowTablet = (canvas.getBoundingClientRect().width || 360) >= 540;
        if (nowTablet !== lastTabletWidth) {
          renderSvg();
          return;
        }
      }
      if (zoomMode === 'fit') {
        scale = computeFitScale();
        applyTransform();
      } else if (zoomMode === 'readable') {
        const t = computeReadableTransform();
        scale = t.scale;
        panX = t.panX;
        panY = t.panY;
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
   * Draws an icon-led Architecture Center component card: 40px left tile, vertically centered,
   * paired with right-aligned role kicker, semibold product name, and single muted status/scope line.
   * @param {ComponentId} id
   * @param {Plan} plan
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} boxH
   * @returns {SVGGElement}
   */
  /**
   * Resolves concise 1-line sub-label for MR cards directly from SSoT `plan.cardFacts[id].shortSub` (never chops words).
   * @param {ComponentId} id
   * @param {Plan} plan
   * @param {string} sub
   */
  const compactMrSub = (id, plan, sub) => {
    if (plan.scopes?.[id]?.available === false || plan.cardFacts?.[id]?.available === false) {
      return plan.cardFacts?.[id]?.shortSub || 'Unavailable here';
    }
    const s = plan.cardFacts?.[id]?.shortSub;
    return s || sub || '';
  };

  /**
   * Resolves shared card metrics (unavailable state, header/badge placement, wrapped lines, and card height)
   * so measurement and rendering never drift or slice kickers mid-word.
   * @param {ComponentId} id
   * @param {Plan} plan
   * @param {number} w
   */
  const resolveCardMetrics = (id, plan, w) => {
    const rawDisplay = componentDisplay(plan, id);
    const scopeBlocked = plan.scopes?.[id]?.available === false || plan.cardFacts?.[id]?.available === false;
    const unavailable = isNodeUnavailable(id, plan) || scopeBlocked;
    const d = unavailable
      ? {
          ...rawDisplay,
          ...(scopeBlocked ? { sub: plan.cardFacts?.[id]?.shortSub || 'Unavailable here' } : {}),
          stateCls: 'is-unavailable',
          badge: 'Blocked',
          badgeTone: /** @type {const} */ ('err'),
        }
      : rawDisplay;
    const textW = w - 57;
    const badgeW = d.badge ? Math.round(d.badge.length * 7.6 + 14) : 0;
    const titleDotAvail = Math.max(40, w - 71);
    const titleWithBadgeAvail = d.badge ? Math.max(0, w - badgeW - 65) : titleDotAvail;
    const badgeMovesDown = Boolean(d.badge) && measureSvgTitleWidth(d.title) > titleWithBadgeAvail;
    const titleAvail = badgeMovesDown || !d.badge ? titleDotAvail : titleWithBadgeAvail;
    const titleLines =
      measureSvgTitleWidth(d.title) <= titleAvail
        ? [d.title]
        : wrapLines(d.title, Math.max(8, Math.floor(titleAvail / 8.0)), 3);
    const extraTitleH = Math.max(0, titleLines.length - 1) * 16;
    const prodLines = wrapLinesByWidth(d.product, textW, measureSvgProdWidth, 2);
    const subStr = plan.multiRegionActive ? compactMrSub(id, plan, d.sub) : d.sub;
    const subLines = subStr ? wrapLinesByWidth(subStr, textW, measureSvgSubWidth, 2) : [];
    const baseH =
      (prodLines.length > 1
        ? subLines.length > 1
          ? 120
          : 102
        : subLines.length > 1
          ? 100
          : 82) +
      extraTitleH +
      Math.max(0, prodLines.length - 2) * 22 +
      Math.max(0, subLines.length - 2) * 19;
    const h = baseH + (badgeMovesDown ? 24 : 0);
    return { d, unavailable, badgeW, badgeMovesDown, titleLines, extraTitleH, prodLines, subLines, h };
  };

  /**
   * Computes exact line counts and minimum legible card height for a component card at width `w`
   * with >= 1.25x line pitch so wrapped lines never collide vertically.
   * @param {ComponentId} id
   * @param {Plan} plan
   * @param {number} w
   */
  const measureCardLayout = (id, plan, w) => {
    const m = resolveCardMetrics(id, plan, w);
    return { prodLines: m.prodLines, subLines: m.subLines, h: m.h };
  };

  /**
   * Computes minimum height across all component cards in a row (never shorter than `minH`).
   * @param {(ComponentId | 'resilience')[]} ids
   * @param {Plan} plan
   * @param {number} w
   * @param {number} [minH]
   */
  const rowHeightFor = (ids, plan, w, minH = 82) => {
    let best = minH;
    for (const cid of ids) {
      if (cid === 'resilience') {
        const r = plan.resilience;
        const topoShort = r.topologyLabel.replace(' High Availability (HA)', ' HA').replace(' or failover', '');
        const rpoShort = `${r.rpoTarget} / ${r.rtoTarget}`.replace(/<=\s*/g, '≤').replace(/\s*min/g, 'm').replace(/\s*hours?/g, 'h').replace(/\s*sec/g, 's');
        const slaShort = r.shortSla || r.verifiedSla || r.haLabel;
        const tw = w - 62;
        const tl = wrapLinesByWidth(topoShort, tw, measureSvgProdWidth, 2);
        const sl = wrapLinesByWidth(`${rpoShort} · ${slaShort}`, Math.max(90, tw - 2), measureSvgSubWidth, 2);
        const subYRel = tl.length > 1 ? 86 : 67;
        const needH = sl.length > 0 ? subYRel + (sl.length - 1) * 19 + 12 : tl.length > 1 ? 78 : 58;
        best = Math.max(best, 118, needH);
      } else {
        best = Math.max(best, measureCardLayout(cid, plan, w).h);
      }
    }
    return best;
  };

  /**
   * Renders a full component card inside GCP or external container.
   * @param {ComponentId} id
   * @param {Plan} plan
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} boxH
   */
  const drawComponentCard = (id, plan, x, y, w, boxH) => {
    const m = resolveCardMetrics(id, plan, w);
    const { d, unavailable, badgeW, badgeMovesDown, titleLines, extraTitleH, prodLines: lines, subLines } = m;
    const aria = `${d.title}: ${d.product}. ${d.sub}${unavailable ? ' (Blocked)' : ''}`;
    trackCardRect(x, y, w, boxH, unavailable);
    const g = makeNodeGroup(id, aria, d.stateCls);
    g.append(
      svgEl('rect', {
        x,
        y,
        width: w,
        height: boxH,
        rx: 6,
        class: 'svg-box',
        ...(id === 'sandbox-exec' ? { 'stroke-dasharray': '5 3' } : {}),
      }),
      leftAccentBar(x, y, boxH, 4),
    );
    if (d.stateCls === 'is-defer' || d.stateCls === 'is-unavailable') {
      g.append(svgEl('rect', { x: x + 4, y, width: w - 4, height: boxH, rx: 6, fill: 'url(#svg-hatch)', opacity: d.stateCls === 'is-unavailable' ? 0.16 : 0.25 }));
    }

    const glyphSize = 40;
    const glyphY = Math.round(y + (boxH - glyphSize) / 2);
    g.append(glyph(id, x + 8, glyphY, glyphSize, d.product));
    const textX = x + 51;
    g.append(textLines(textX, y + 19, titleLines, 15, 'svg-title'));

    if (d.badge) {
      const cls = d.badgeTone === 'err' ? 'svg-badge-err' : d.badgeTone === 'warn' ? 'svg-badge-warn' : d.badgeTone === 'def' ? 'svg-badge-def' : 'svg-badge-info';
      const tCls = d.badgeTone === 'err' ? 'svg-badge-err-text' : d.badgeTone === 'warn' ? 'svg-badge-warn-text' : d.badgeTone === 'def' ? 'svg-badge-def-text' : 'svg-badge-info-text';
      const bx = badgeMovesDown ? textX : x + w - badgeW - 8;
      const by = badgeMovesDown ? y + boxH - 25 : y + 4;
      if (badgeMovesDown) {
        g.append(svgEl('circle', { cx: x + w - 11, cy: y + 14, r: 3.5, class: 'svg-status-dot' }));
      }
      g.append(
        svgEl('rect', { x: bx, y: by, width: badgeW, height: 20, rx: 10, class: cls }),
        svgEl('text', { x: bx + badgeW / 2, y: by + 14, 'text-anchor': 'middle', class: tCls }, d.badge),
      );
    } else {
      g.append(svgEl('circle', { cx: x + w - 11, cy: y + 14, r: 3.5, class: 'svg-status-dot' }));
    }

    const prodY = (lines.length > 1 ? y + 43 : y + 45) + extraTitleH;
    g.append(textLines(textX, prodY, lines, 22, 'svg-label'));

    if (subLines.length > 0 && boxH >= 70) {
      const subY = (lines.length > 1 ? y + 86 : y + 67) + extraTitleH;
      g.append(textLines(textX, subY, subLines, 19, 'svg-sub'));
    }
    return g;
  };

  /**
   * Computes wrapped lines & minimum compact height for Standby mirror chips (`30px` SVG icon -> `~18.1 CSS px`,
   * `16px` label -> `~9.67 CSS px` in MR readable mode).
   * @param {string} label
   * @param {number} chipW
   */
  const measureStandbyChip = (label, chipW) => {
    const textW = chipW - 44;
    const maxLines = chipW >= 194 ? 2 : 3;
    const lines = wrapLinesByWidth(label, textW, measureSvgStandbyWidth, maxLines);
    return { lines, h: lines.length >= 3 ? 64 : lines.length > 1 ? 46 : 38 };
  };

  /**
   * Compact interactive mirror chip in the companion STANDBY column (`30px` icon + product name only;
   * quiet dashed styling, same click/keyboard/highlight behavior as primary; scope detail stays in Explain).
   * @param {ComponentId} glyphId
   * @param {string} product
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} boxH
   */
  const drawStandbyMirrorRow = (glyphId, product, x, y, w, boxH) => {
    const pillar = model ? pillarOfComponent(glyphId, model.now.inputs) : 'resilience';
    const unavailable = model ? isNodeUnavailable(glyphId, model.now.plan) : false;
    trackCardRect(x, y, w, boxH, unavailable);
    const g = svgEl('g', {
      class: `svg-node is-mirror ${PILLAR_TONE[pillar]}${unavailable ? ' is-unavailable' : ''}`,
      tabindex: '0',
      role: 'button',
      'aria-label': `Standby mirror: ${product}${unavailable ? ' (Blocked)' : ''}`,
      'data-standby-id': glyphId,
    });
    g.addEventListener('click', (event) => {
      event.stopPropagation();
      if (!suppressNextClick) actions.select(glyphId);
    });
    g.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      actions.select(glyphId);
    });
    g.addEventListener('pointerenter', () => actions.highlight(glyphId));
    g.addEventListener('pointerleave', () => actions.highlight(null));

    const iconSize = 30;
    const textX = x + 38;
    const { lines } = measureStandbyChip(product, w);
    const startY =
      lines.length >= 3 ? Math.round(y + boxH / 2 - 14) : lines.length > 1 ? Math.round(y + boxH / 2 - 5) : Math.round(y + boxH / 2 + 5);
    g.append(
      svgEl('rect', { x, y, width: w, height: boxH, rx: 6, class: 'svg-mirror-box' }),
      leftAccentBar(x, y, boxH, 3),
      glyph(glyphId, x + 5, Math.round(y + (boxH - iconSize) / 2), iconSize, product),
      textLines(textX, startY, lines, 19, 'svg-label svg-standby-label'),
    );
    return g;
  };

  /** @type {Record<string, string>} */
  const DEST_ROLES = {
    model: 'Model Endpoint',
    mcp: 'Tool Servers',
    agent: 'Agent to Agent',
    api: 'REST APIs',
    google: 'Data Stores',
    'ext-rag': 'Vector Database',
  };

  /**
   * Measures wrapped product lines (`<= 3`), pill Y offset, and dynamic height for a Zone 3 Destination card
   * so the trust-boundary pill ALWAYS clears the last text line by `>= 6px` (`#600` #1).
   * @param {Destination} dest
   * @param {Plan} plan
   * @param {number} w
   */
  const measureDestNode = (dest, plan, w) => {
    const id = DEST_NODES[dest.kind] ?? 'rag-grounding';
    const label = destinationDisplayLabel(dest, plan);
    const roleTitle = DEST_ROLES[String(dest.kind)] ?? 'Destination';
    const destTextW = w - (6 + 30 + 6 + 58);
    const maxC = Math.max(8, Math.floor(destTextW / 9.3));
    const lines = wrapLinesByWidth(label, destTextW, measureSvgProdWidth, 3);
    const blocked = isNodeUnavailable(id, plan) || plan.scopes?.[id]?.available === false || plan.cardFacts?.[id]?.available === false;
    const rawStage = plan.componentStages?.[id];
    const stageBadge = !blocked
      ? plan.cardFacts?.[id]?.stageBadge ?? (rawStage === 'preview' ? 'Preview' : rawStage === 'limited' ? 'Limited' : null)
      : null;
    const stageBadgeW = stageBadge ? Math.round(stageBadge.length * 7.6 + 14) : 0;
    const topWithBadgeAvail = stageBadge ? Math.max(0, destTextW - stageBadgeW - 6) : destTextW;
    const stageMovesDown = Boolean(stageBadge) && measureSvgTitleWidth(roleTitle) > topWithBadgeAvail;
    const roleAvail = stageMovesDown || !stageBadge ? destTextW : topWithBadgeAvail;
    const roleLines = measureSvgTitleWidth(roleTitle) <= roleAvail ? [roleTitle] : wrapLines(roleTitle, Math.max(8, Math.floor(roleAvail / 8.0)), 2);
    const extraRoleH = Math.max(0, roleLines.length - 1) * 15;
    const b = blocked ? { text: 'Blocked', warn: false, err: true } : { ...destBoundaryBadge(dest, plan), err: false };
    const bw = Math.round(b.text.length * 7.6 + 14);
    const bottomRowMaxW = w - (6 + 30 + 6) - 10;
    const stackStageBadge = stageMovesDown && bw + 6 + stageBadgeW > bottomRowMaxW;
    const base =
      lines.length >= 3
        ? { labelY: 38, pillTop: 88, h: 116 }
        : lines.length === 2
          ? { labelY: 38, pillTop: 68, h: 96 }
          : { labelY: 43, pillTop: 54, h: 82 };
    return {
      label,
      lines,
      maxC,
      roleTitle,
      roleLines,
      extraRoleH,
      blocked,
      b,
      bw,
      stageBadge,
      stageBadgeW,
      stageMovesDown,
      stackStageBadge,
      labelY: base.labelY + extraRoleH,
      pillTop: base.pillTop + extraRoleH,
      h: base.h + extraRoleH + (stackStageBadge ? 24 : 0),
    };
  };

  /**
   * Renders a discrete destination card inside Zone 3 (`model-endpoint`, `tools-mcp`, `dest:a2a`, `dest:api`, `dest:data`).
   * Uniform 3-line anatomy (Role kicker + Semibold product + Boundary badge) alongside A · S · J status dots.
   * @param {Destination} dest
   * @param {Plan} plan
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} rowH
   */
  const drawDestNode = (dest, plan, x, y, w, rowH) => {
    const id = DEST_NODES[dest.kind] ?? 'rag-grounding';
    const spoken = /** @type {const} */ (['allowed', 'screened', 'judged'])
      .filter((k) => dest.covers[k].mark !== 'na')
      .map((k) => `${COVER_NAMES[k].head}: ${MARK_WORDS[dest.covers[k].mark]}`);
    const m = measureDestNode(dest, plan, w);
    const { label, lines, roleTitle, roleLines, blocked, b, bw, stageBadge, stageBadgeW, stageMovesDown, stackStageBadge } = m;
    trackCardRect(x, y, w, rowH, blocked);
    const aria = `${roleTitle}: ${label} (${b.text}). ${spoken.join(', ')}`;
    const g = makeNodeGroup(id, aria, blocked ? 'is-dest is-unavailable' : b.warn ? 'is-dest is-byo' : 'is-dest');
    g.append(
      svgEl('rect', { x, y, width: w, height: rowH, rx: 6, class: 'svg-box' }),
      leftAccentBar(x, y, rowH, 4),
    );
    if (blocked) {
      g.append(svgEl('rect', { x: x + 4, y, width: w - 4, height: rowH, rx: 6, fill: 'url(#svg-hatch)', opacity: 0.16 }));
    }
    const gSize = 30;
    g.append(glyph(id, x + 6, Math.round(y + (rowH - gSize) / 2), gSize, label));

    const labelX = x + 6 + gSize + 6;
    const marksW = 58;
    const destTextW = w - (6 + gSize + 6 + marksW);
    const showBadge = rowH >= 64 || blocked;
    const bxTop = labelX + destTextW - stageBadgeW;
    const labelY = showBadge ? y + m.labelY : lines.length > 1 ? y + 36 : Math.round(y + rowH / 2 + 5);
    g.append(
      textLines(labelX, y + 18, roleLines, 15, 'svg-title'),
      ...(stageBadge && !stageMovesDown
        ? [
            svgEl('rect', { x: bxTop, y: y + 3, width: stageBadgeW, height: 19, rx: 9.5, class: 'svg-badge-info' }),
            svgEl('text', { x: bxTop + stageBadgeW / 2, y: y + 17, 'text-anchor': 'middle', class: 'svg-badge-info-text' }, stageBadge),
          ]
        : []),
      textLines(labelX, labelY, lines, 20, 'svg-dest-label'),
    );

    if (showBadge) {
      const bx = labelX;
      const by = stackStageBadge ? y + m.pillTop : Math.max(y + m.pillTop, y + rowH - 28);
      const pillCls = b.err ? 'svg-badge-err' : b.warn ? 'svg-badge-warn' : 'svg-badge-info';
      const txtCls = b.err ? 'svg-badge-err-text' : b.warn ? 'svg-badge-warn-text' : 'svg-badge-info-text';
      g.append(
        svgEl('rect', { x: bx, y: by, width: bw, height: 20, rx: 10, class: pillCls }),
        svgEl('text', { x: bx + bw / 2, y: by + 14, 'text-anchor': 'middle', class: txtCls }, b.text),
      );
      if (stageBadge && stageMovesDown) {
        const sbx = stackStageBadge ? bx : bx + bw + 6;
        const sby = stackStageBadge ? by + 23 : by;
        g.append(
          svgEl('rect', { x: sbx, y: sby, width: stageBadgeW, height: 19, rx: 9.5, class: 'svg-badge-info' }),
          svgEl('text', { x: sbx + stageBadgeW / 2, y: sby + 14, 'text-anchor': 'middle', class: 'svg-badge-info-text' }, stageBadge),
        );
      }
    }

    const cols = [x + w - 44, x + w - 28, x + w - 12];
    const cy = Math.round(y + rowH / 2);
    g.append(
      drawCoverMark(cols[0] ?? x + w - 44, cy, dest.covers.allowed.mark, `Allowed: ${MARK_WORDS[dest.covers.allowed.mark]}. ${dest.covers.allowed.text}`),
      drawCoverMark(cols[1] ?? x + w - 28, cy, dest.covers.screened.mark, `Screened: ${MARK_WORDS[dest.covers.screened.mark]}. ${dest.covers.screened.text}`),
      drawCoverMark(cols[2] ?? x + w - 12, cy, dest.covers.judged.mark, `Judged: ${MARK_WORDS[dest.covers.judged.mark]}. ${dest.covers.judged.text}`),
    );
    return g;
  };

  /**
   * Returns discrete active destinations (`model`, `mcp`, `agent`, `api`, `google`) without merging.
   * @param {Plan} plan
   */
  const listDestinations = (plan) => plan.destinations.filter((d) => d.kind !== 'platform' && d.kind !== 'blocked');

  /**
   * Computes exact line wrapping and height for Zone 3 External EKM custody cards across desktop & mobile.
   * @param {number} w
   */
  const measureEkmCustodyH = (w) => {
    const textW = w - 54;
    const prodLines = wrapLinesByWidth('Fortanix / Thales HSM', textW, measureSvgProdWidth, 2);
    const subLines = wrapLinesByWidth('Keys outside GCP', textW, measureSvgSubWidth, 2);
    return {
      prodLines,
      subLines,
      h: Math.max(88, (prodLines.length > 1 ? 84 : 67) + (subLines.length - 1) * 19 + 15),
    };
  };

  /**
   * Renders the Zone 3 External Key Custody card for Cloud EKM (keys never cached inside Google Cloud).
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} boxH
   */
  const drawEkmCustodyCard = (x, y, w, boxH) => {
    const blocked = blockedNodes.has('ekm-custody');
    trackCardRect(x, y, w, boxH, blocked);
    const aria = `External EKM Key Store: Fortanix, Futurex, or Thales. Keys never cached in Google Cloud.${blocked ? ' (Blocked)' : ''}`;
    const g = svgEl('g', {
      class: `svg-node tone-secrets ${blocked ? 'is-unavailable' : 'is-byo'}`,
      tabindex: '0',
      role: 'button',
      'aria-label': aria,
      'data-component': 'ekm-custody',
      'data-pillar': 'secrets',
    });
    g.addEventListener('click', (event) => {
      event.stopPropagation();
      if (!suppressNextClick) actions.select('secrets');
    });
    const pw = 60;
    const textX = x + 48;
    const { prodLines, subLines } = measureEkmCustodyH(w);
    const prodY = prodLines.length > 1 ? y + 42 : y + 45;
    const titleLabel = 'External EKM';
    g.append(
      svgEl('rect', { x, y, width: w, height: boxH, rx: 6, class: 'svg-box' }),
      leftAccentBar(x, y, boxH, 4),
      glyph('ekm-custody', x + 8, Math.round(y + (boxH - 38) / 2), 38, 'Fortanix / Thales HSM'),
      svgEl('text', { x: textX, y: y + 19, class: 'svg-title' }, titleLabel),
      svgEl('rect', { x: x + w - pw - 8, y: y + 4, width: pw, height: 20, rx: 10, class: 'svg-badge-warn' }),
      svgEl('text', { x: x + w - pw / 2 - 8, y: y + 18, 'text-anchor': 'middle', class: 'svg-badge-warn-text' }, '3P HSM'),
      textLines(textX, prodY, prodLines, 22, 'svg-label'),
      textLines(textX, prodLines.length > 1 ? y + 84 : y + 67, subLines, 19, 'svg-sub'),
    );
    return g;
  };

  /**
   * Computes clean Caller card height so 1-3 wrapped lines never overflow bottom or horizontal bounds.
   * @param {Plan} plan
   * @param {number} cardW
   * @param {boolean} hasCallerPill
   */
  const measureCallerH = (plan, cardW, hasCallerPill) => {
    const callerLabel = CALLER_WORDS[plan.inputs.callers].node;
    const textW = cardW - 45;
    const lines = wrapLinesByWidth(capitalize(callerLabel), Math.max(60, textW - 2), measureSvgSubWidth, 3);
    const baseTop = lines.length > 2 ? 38 : lines.length > 1 ? 42 : 48;
    return Math.max(90, baseTop + (lines.length - 1) * 19 + (hasCallerPill ? 36 : 16));
  };

  /**
   * Renders the icon-led Caller card cleanly in Client Zone with optional 3LO/HITL callout.
   * @param {Plan} plan
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} boxH
   */
  const drawCallerCard = (plan, x, y, w, boxH) => {
    trackCardRect(x, y, w, boxH, false);
    const callerLabel = CALLER_WORDS[plan.inputs.callers].node;
    const auth3lo = plan.inputs.creds === 'user' && stageVisibility(plan).hasAuthManager;
    const hitlGate = plan.inputs.authzModel === 'hitl-policy';
    const callerPill = auth3lo && hitlGate ? '3LO + HITL' : auth3lo ? '3LO Consent' : hitlGate ? 'HITL Gate' : '';
    const aria = `Caller: ${callerLabel}${callerPill ? ` (${callerPill})` : ''}`;
    const g = makeNodeGroup('caller', aria, 'is-plain');
    const gSize = 28;
    const textX = x + 39;
    const textW = w - 45;
    const lines = wrapLinesByWidth(capitalize(callerLabel), Math.max(60, textW - 2), measureSvgSubWidth, 3);
    const prodY = lines.length > 2 ? y + 38 : lines.length > 1 ? y + 42 : y + 48;
    g.append(
      svgEl('rect', { x, y, width: w, height: boxH, rx: 6, class: 'svg-box' }),
      leftAccentBar(x, y, boxH, 4),
      glyph('caller', x + 7, Math.round(y + (boxH - gSize) / 2), gSize),
      svgEl('text', { x: textX, y: y + 19, class: 'svg-title' }, 'Caller'),
      textLines(textX, prodY, lines, 19, 'svg-sub'),
    );
    if (callerPill) {
      const pillW = Math.min(w - 14, Math.round(callerPill.length * 7.6 + 14));
      const pillX = x + 8;
      g.append(
        svgEl('rect', { x: pillX, y: y + boxH - 24, width: pillW, height: 20, rx: 10, class: 'svg-badge-info' }),
        svgEl('text', { x: pillX + Math.round(pillW / 2), y: y + boxH - 10, 'text-anchor': 'middle', class: 'svg-badge-info-text' }, callerPill),
      );
    }
    return g;
  };

  /**
   * Renders the icon-led Resilience & SLA card (`data-pillar="resilience"`).
   * @param {Plan} plan
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} boxH
   */
  const drawResilienceCard = (plan, x, y, w, boxH) => {
    const r = plan.resilience;
    const resRec = plan.pillars.resilience;
    const blocked = blockedNodes.has('resilience');
    trackCardRect(x, y, w, boxH, blocked);
    const resCls = blocked ? 'is-unavailable' : resRec.verdict === 'defer' ? 'is-defer' : 'is-recommended';
    const resG = makeNodeGroup('resilience', `Resilience HA/DR: ${r.topologyLabel}. ${r.verifiedSla}${blocked ? ' (Blocked)' : ''}`, resCls);
    resG.removeAttribute('data-component');
    resG.setAttribute('data-pillar', 'resilience');
    const topoShort = r.topologyLabel
      .replace(' High Availability (HA)', ' HA')
      .replace(' or failover', '');
    const textX = x + 56;
    const textW = w - 62;
    const topoLines = wrapLinesByWidth(topoShort, textW, measureSvgProdWidth, 2);
    const rpoShort = `${r.rpoTarget} / ${r.rtoTarget}`.replace(/<=\s*/g, '≤').replace(/\s*min/g, 'm').replace(/\s*hours?/g, 'h').replace(/\s*sec/g, 's');
    const slaShort = r.shortSla || r.verifiedSla || r.haLabel;
    const subFull = `${rpoShort} · ${slaShort}`;
    const subLines = wrapLinesByWidth(subFull, Math.max(90, textW - 2), measureSvgSubWidth, 2);
    const prodY = topoLines.length > 1 ? y + 43 : y + 45;
    const subY = topoLines.length > 1 ? y + 86 : y + 67;
    resG.append(
      svgEl('rect', { x, y, width: w, height: boxH, rx: 6, class: 'svg-box' }),
      leftAccentBar(x, y, boxH, 4),
      svgEl('circle', { cx: x + w - 11, cy: y + 14, r: 3.5, class: 'svg-status-dot' }),
      glyph('resilience', x + 10, Math.round(y + (boxH - 40) / 2), 40),
      svgEl('text', { x: textX, y: y + 19, class: 'svg-title' }, w - 71 >= measureSvgTitleWidth('Resilience & SLA') + 4 ? 'Resilience & SLA' : 'Resilience'),
      textLines(textX, prodY, topoLines, 22, 'svg-label'),
      textLines(textX, subY, subLines, 19, 'svg-sub'),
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
   * Live-only architectural summary + inline Traffic Key footer bar (stripped on SVG/PNG export via `data-live-only`).
   * @param {number} footerY
   * @param {string} leftSummary
   * @param {boolean} [multi]
   */
  const drawFooterBar = (footerY, leftSummary, multi = false) => {
    const maxFooterChars = Math.max(40, Math.floor((currentVw - 310) / 5.3));
    const footerParts = leftSummary.split(' · ');
    while (footerParts.length > 1 && footerParts.join(' · ').length > maxFooterChars) footerParts.pop();
    const fittedSummary = footerParts.join(' · ');
    return svgEl(
      'g',
      { 'data-live-only': 'true' },
      svgEl('rect', { x: 8, y: footerY, width: currentVw - 16, height: 46, rx: 6, class: 'svg-footer-bg' }),
      svgEl('text', { x: 18, y: footerY + 17, class: 'svg-footer-text' }, fittedSummary),
      svgEl('text', { x: currentVw - 18, y: footerY + 17, 'text-anchor': 'end', class: 'svg-footer-muted' }, `A = Allowed · S = Screened · J = Judged · Checked ${CHECKED_ON}`),
      svgEl('text', { x: 18, y: footerY + 36, class: 'svg-scope-tag' }, 'TRAFFIC KEY'),
      svgEl('path', { d: `M 98 ${footerY + 32} L 122 ${footerY + 32}`, class: 'svg-wire-flow', 'marker-end': 'url(#arrow-primary)' }),
      svgEl('text', { x: 128, y: footerY + 36, class: 'svg-footer-muted' }, multi ? 'Primary flow' : 'Primary request'),
      svgEl('path', { d: `M 224 ${footerY + 32} L 248 ${footerY + 32}`, class: 'svg-wire-control', 'marker-end': 'url(#arrow-control)' }),
      svgEl('text', { x: 254, y: footerY + 36, class: 'svg-footer-muted' }, 'Control & logs'),
      svgEl('path', { d: `M 352 ${footerY + 32} L 376 ${footerY + 32}`, class: 'svg-wire-gap', 'marker-end': 'url(#arrow-gap)' }),
      svgEl('text', { x: 382, y: footerY + 36, class: 'svg-footer-muted' }, 'No gateway / gap'),
      svgEl('text', { x: currentVw - 18, y: footerY + 36, 'text-anchor': 'end', class: 'svg-footer-muted' }, 'Borders: Gold BYO/EKM · Red Blocked · Dashed Mirror'),
    );
  };

  /**
   * Places cards strictly on the unified `2`-column Primary grid inside Shared Bands (`#554` #2):
   * - Band spans full `planeW` width; cards NEVER stretch across 1050px (`col 0` stays `unitW` wide!).
   * - Row heights grow dynamically from `ids` line counts when `plan` is provided.
   * @param {number} count
   * @param {number} x0
   * @param {number} y0
   * @param {number} _maxInnerW
   * @param {number} cardH
   * @param {number} [gap]
   * @param {number} [unitW]
   * @param {(ComponentId | 'resilience')[]} [ids]
   * @param {Plan} [plan]
   * @param {number} [rowGap]
   */
  const layoutBandSlots = (count, x0, y0, _maxInnerW, cardH = 82, gap = 44, unitW = 214, ids = [], plan = undefined, rowGap = 70, hdrOffset = 34) => {
    if (count === 0) return { slots: /** @type {{ x: number, y: number, w: number, h: number }[]} */ ([]), bandH: 0, bandW: 0 };
    const cols = count <= 1 ? 1 : 2;
    const actualGap = gap;
    const rows = Math.ceil(count / cols);
    /** @type {{ x: number, y: number, w: number, h: number }[]} */
    const slots = [];
    let yCursor = y0 + hdrOffset;
    for (let r = 0; r < rows; r++) {
      const rowIds = ids.slice(r * cols, (r + 1) * cols);
      const rh = plan && rowIds.length > 0 ? rowHeightFor(rowIds, plan, unitW, cardH) : cardH;
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        if (i >= count) break;
        slots.push({
          x: x0 + c * (unitW + actualGap),
          y: yCursor,
          w: unitW,
          h: rh,
        });
      }
      yCursor += rh + (r < rows - 1 ? rowGap : 0);
    }
    const bandH = yCursor - y0 + 10;
    const bandW = 16 + cols * unitW + Math.max(0, cols - 1) * actualGap;
    return { slots, bandH, bandW };
  };

  /**
   * Computes a spanning band's width, header height, and card slots without header title/tag collisions.
   * Single-column bands widen up to `maxBandW` when needed so title + gap + scopeTag share one header row;
   * multi-column bands preserve tight `maxZoneOuterPadPx` and stack the scopeTag onto row 2 if narrow.
   * @param {string} title
   * @param {(ComponentId | 'resilience')[]} ids
   * @param {string} scopeTag
   * @param {number} x0
   * @param {number} y0
   * @param {number} maxBandW
   * @param {number} unitW
   * @param {number} gap
   * @param {number} rowGap
   * @param {Plan} plan
   */
  const resolveSpanningBand = (title, ids, scopeTag, x0, y0, maxBandW, unitW, gap, rowGap, plan) => {
    if (ids.length === 0) return { title, scopeTag, bandW: 0, bandH: 0, slots: /** @type {{ x: number, y: number, w: number, h: number }[]} */ ([]), hdrH: 0 };
    const cols = ids.length <= 1 ? 1 : 2;
    const naturalBandW = 16 + cols * unitW + Math.max(0, cols - 1) * gap;
    const probeW = cols === 1 ? maxBandW : naturalBandW;
    const singleMinW = containerHeaderLayout(probeW, title, scopeTag, true).minSingleW;
    const bandW = cols === 1 ? Math.min(maxBandW, Math.max(naturalBandW, singleMinW)) : naturalBandW;
    const hdr = containerHeaderLayout(bandW, title, scopeTag, true);
    const lay = layoutBandSlots(ids.length, x0, y0, maxBandW, 82, gap, unitW, ids, plan, rowGap, hdr.hdrH + 8);
    return { title, scopeTag, bandW, bandH: lay.bandH, slots: lay.slots, hdrH: hdr.hdrH };
  };

  /**
   * Computes Zone 3 (`DESTINATIONS & EXTERNAL`) geometry outside the Google Cloud boundary
   * shrink-wrapped tightly around active destinations and external services (never stretches Google Cloud).
   * @param {Plan} plan
   * @param {ReturnType<typeof stageVisibility>} v
   * @param {number} zX
   * @param {number} zW
   * @param {number} baseObsY
   * @param {number} obsCardH
   */
  const computeZone3Layout = (plan, v, zX, zW, baseObsY, obsCardH, yShift = 0) => {
    const dests = listDestinations(plan);
    const cardW = zW - 16;
    const hasExtRagDest = dests.some((d) => DEST_NODES[d.kind] === 'rag-grounding');
    const needExtraExtRag = v.ragIsExternal && !hasExtRagDest;
    /** @type {number[]} */
    const extHeights = [];
    if (needExtraExtRag) extHeights.push(measureCardLayout('rag-grounding', plan, cardW).h);
    if (v.hasHashiCorpVault) extHeights.push(measureCardLayout('hashicorp-vault', plan, cardW).h);
    if (v.hasExternalCustodyEkm) extHeights.push(measureEkmCustodyH(cardW).h);
    if (v.hasSiem) extHeights.push(measureCardLayout('external-siem', plan, cardW).h);
    const extGap = 10;
    const extBlockH = extHeights.length > 0 ? 12 + extHeights.reduce((a, b) => a + b, 0) + (extHeights.length - 1) * extGap : 0;

    const z3Top = 8 + yShift;
    const startY = 40 + yShift;
    const destGap = 10;
    let curDestY = startY;
    /** @type {{ dest: Destination, yPos: number, h: number }[]} */
    const destRows = dests.map((dest) => {
      const h = measureDestNode(dest, plan, cardW).h;
      const yPos = curDestY;
      curDestY += h + destGap;
      return { dest, yPos, h };
    });
    const lastDest = destRows[destRows.length - 1];
    const rowH = destRows.reduce((m, r) => Math.max(m, r.h), 82);
    const destEnd = lastDest ? lastDest.yPos + lastDest.h : startY;
    const zone3Bottom = destEnd + extBlockH + 10;
    const obsY = baseObsY;
    const gcpBottom = obsY + (obsCardH > 0 ? obsCardH + 14 : 14);
    const gcpH = gcpBottom - z3Top;

    return {
      dests,
      destRows,
      needExtraExtRag,
      z3Top,
      startY,
      destGap,
      rowH,
      destEnd,
      zone3Bottom,
      obsY,
      gcpBottom,
      gcpH,
      cardX: zX + 8,
      cardW,
    };
  };

  /**
   * Draws shrink-wrapped Zone 3 frame, destination cards, external infra cards, and external SIEM card
   * tightly inside `DESTINATIONS` (zero vertical dead space & clean Dendrite `zone-destinations` containment).
   * @param {Plan} plan
   * @param {ReturnType<typeof stageVisibility>} v
   * @param {ReturnType<typeof computeZone3Layout>} z3
   * @param {number} zX
   * @param {number} zW
   */
  const renderZone3 = (plan, v, z3, zX, zW, out = svg) => {
    const { destRows, needExtraExtRag, z3Top, destEnd, zone3Bottom, cardX, cardW } = z3;
    const z3H = zone3Bottom - z3Top;
    out.append(
      svgEl('rect', { x: zX, y: z3Top, width: zW, height: z3H, rx: 8, class: 'svg-ext-zone' }),
      drawContainerHeader(zX, z3Top, zW, 'DESTINATIONS', 'svg-zone-title'),
      svgEl('text', { x: cardX + cardW - 44, y: z3Top + 16, 'text-anchor': 'middle', class: 'svg-scope-tag' }, 'A'),
      svgEl('text', { x: cardX + cardW - 28, y: z3Top + 16, 'text-anchor': 'middle', class: 'svg-scope-tag' }, 'S'),
      svgEl('text', { x: cardX + cardW - 12, y: z3Top + 16, 'text-anchor': 'middle', class: 'svg-scope-tag' }, 'J'),
    );

    /** @type {{ nodeId: ComponentId, yMid: number }[]} */
    const destTargets = [];
    destRows.forEach(({ dest, yPos, h }) => {
      out.append(drawDestNode(dest, plan, cardX, yPos, cardW, h));
      destTargets.push({ nodeId: DEST_NODES[dest.kind] ?? 'rag-grounding', yMid: Math.round(yPos + h / 2) });
    });

    /** @type {number | null} */
    let extRagMidY = null;
    /** @type {number | null} */
    let vaultMidY = null;
    /** @type {number | null} */
    let ekmMidY = null;
    /** @type {number | null} */
    let siemMidY = null;
    let extY = destEnd + 12;
    if (needExtraExtRag || v.hasHashiCorpVault || v.hasExternalCustodyEkm || v.hasSiem) {
      out.append(
        svgEl('line', { x1: zX + 8, y1: destEnd + 6, x2: zX + zW - 8, y2: destEnd + 6, stroke: 'var(--line)', 'stroke-width': 1, 'stroke-dasharray': '4 3' }),
      );
      if (needExtraExtRag) {
        const eh = measureCardLayout('rag-grounding', plan, cardW).h;
        out.append(drawComponentCard('rag-grounding', plan, cardX, extY, cardW, eh));
        extRagMidY = extY + Math.round(eh / 2);
        extY += eh + 10;
      }
      if (v.hasHashiCorpVault) {
        const vh = measureCardLayout('hashicorp-vault', plan, cardW).h;
        out.append(drawComponentCard('hashicorp-vault', plan, cardX, extY, cardW, vh));
        vaultMidY = extY + Math.round(vh / 2);
        extY += vh + 10;
      }
      if (v.hasExternalCustodyEkm) {
        const ekmH = measureEkmCustodyH(cardW).h;
        out.append(drawEkmCustodyCard(cardX, extY, cardW, ekmH));
        ekmMidY = extY + Math.round(ekmH / 2);
        extY += ekmH + 10;
      }
      if (v.hasSiem) {
        const sh = measureCardLayout('external-siem', plan, cardW).h;
        out.append(drawComponentCard('external-siem', plan, cardX, extY, cardW, sh));
        siemMidY = extY + Math.round(sh / 2);
      }
    }

    return { destTargets, extRagMidY, vaultMidY, ekmMidY, siemMidY };
  };

  /**
   * Single-Region Enterprise Desktop View (`~992x768` default, dynamic width/height on 8px grid):
   * - Compact shrink-wrapped containers (`CLIENT`, `EXTERNAL HOST`, `DESTINATIONS`) with zero vertical dead space.
   * - Spanning Planes with capability header bars & scope tags (`Global` / `Per region`).
   * - 40px icon-led cards legible at default landing zoom (`>= 11 CSS px`).
   * @param {Plan} plan
   */
  /**
   * Splits an array into rows of at most 2 items for the unified 2-column grid.
   * @template T
   * @param {T[]} items
   * @returns {T[][]}
   */
  const chunk2 = (items) => {
    /** @type {T[][]} */
    const out = [];
    for (let i = 0; i < items.length; i += 2) out.push(items.slice(i, i + 2));
    return out;
  };

  /**
   * Concise standby mirror product label (scope/residency lives in Explain, `#554` #2).
   * @param {ComponentId} cid
   * @param {Plan} plan
   * @returns {string}
   */
  const standbyProductLabel = (cid, plan) => {
    if (cid === 'apigee-edge') {
      const v = stageVisibility(plan);
      if (v.apigeeExtProcCard) return 'Apigee Policy Checks';
      if (v.apigeeInPathCard) return 'Apigee MCP / API Proxy';
      return 'Apigee AI & API Proxy';
    }
    return componentDisplay(plan, cid).product;
  };

  /**
   * Places a 1-or-2 card row on the 2-column grid (`x0` = col 0, `x0 + colW + colGap` = col 1)
   * with dynamic row height computed from wrapped line counts.
   * @param {ComponentId[]} cids
   * @param {number} x0
   * @param {number} colW
   * @param {number} colGap
   * @param {number} rY
   * @param {Plan} plan
   * @param {Record<string, { x: number, y: number, w: number, h: number, row?: number, col?: number, band?: string }>} pos
   * @param {number} rowIdx
   * @param {string} band
   */
  const placeGridRow = (cids, x0, colW, colGap, rY, plan, pos, rowIdx, band, minH = 78) => {
    const rowH = rowHeightFor(cids, plan, colW, minH);
    cids.forEach((cid, col) => {
      const x = x0 + col * (colW + colGap);
      pos[cid] = { x, y: rY, w: colW, h: rowH, row: rowIdx, col, band };
      svg.append(drawComponentCard(cid, plan, x, rY, colW, rowH));
    });
    return rowH;
  };

  /**
   * Renders a Single-Region Desktop View on the unified 2-column grid (`<= 1000px` wide -> fits `>= 75%`
   * on desktop landing without horizontal scroll or shrunk-down white space).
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

    const directSingleEdgeGap = v.inGcp && !v.hasCloudArmor && !v.hasGlobalAlb && !v.apigeeAtIngress && !v.hasGatewayIn && !v.modelArmorAtEdge && !v.hasSemanticGov ? 32 : 0;
    const clientW = v.inGcp ? (byoIdp ? 176 : 136) : 176;
    const extW = 180;
    const gcpX = v.inGcp ? (byoIdp ? 256 : 216) + directSingleEdgeGap : 276;

    /** @type {ComponentId[]} */
    const edgeIds = [];
    if (v.hasCloudArmor) edgeIds.push('cloud-armor');
    if (v.hasGlobalAlb) edgeIds.push('global-alb');
    if (v.apigeeAtIngress) edgeIds.push('apigee-edge');
    if (v.hasGatewayIn) edgeIds.push('gateway-in');
    if (v.modelArmorAtEdge) edgeIds.push('model-armor');
    if (v.hasSemanticGov) edgeIds.push('semantic-gov');

    /** @type {ComponentId[]} */
    const regRowARight = [];
    if (v.modelArmorDirect) regRowARight.push('model-armor');
    if (v.hasSessions) regRowARight.push('sessions');
    if (v.hasMemoryBank) regRowARight.push('memory-bank');
    if (v.hasSpannerDr) regRowARight.push('spanner-dr');

    /** @type {ComponentId[]} */
    const regRowBRight = [];
    if (v.hasAuthManager) regRowBRight.push('auth-manager');
    if (v.hasSecretManager) regRowBRight.push('secret-manager');

    const apigeeInRowC = v.apigeeInPathCard || v.apigeeExtProcCard;
    /** @type {ComponentId[]} */
    const regRowCIds = [];
    if (v.hasGatewayOut) regRowCIds.push('gateway-out');
    if (plan.inputs.sandbox) regRowCIds.push('sandbox-exec');
    if (v.hasInVpcRag) regRowCIds.push('rag-grounding');
    if (apigeeInRowC) regRowCIds.push('apigee-edge');

    /** @type {ComponentId[]} */
    const govIds = [];
    if (v.hasAccessUap) govIds.push('access-uap');
    if (v.hasCatalog) govIds.push('catalog');
    if (v.hasKmsEkm) govIds.push('kms-ekm');

    /** @type {('resilience' | ComponentId)[]} */
    const obsIds = ['resilience', 'cloud-trace-log'];
    if (v.hasEvalEngine) obsIds.push('eval-engine');
    if (v.hasSiem) obsIds.push('log-router-pubsub');

    const colGap = 52;
    const sidePad = 8;
    const corridorPad = 42;
    const rightCorridorPad = 36;
    const colW = v.inGcp ? 204 : 200;
    const regIdsAll = /** @type {ComponentId[]} */ ([
      ...(v.inGcp ? ['compute'] : []),
      ...regRowARight,
      'identity',
      ...regRowBRight,
      ...regRowCIds,
    ]);
    const regCols = regIdsAll.length <= 1 ? 1 : 2;
    const maxPlaneW = sidePad * 2 + 2 * colW + colGap;
    const naturalRegPlaneW = sidePad * 2 + regCols * colW + (regCols > 1 ? colGap : 0);
    const regTitle = `REGION · ${plan.inputs.region.toUpperCase()}`;
    const regTag = bandScopeTag(regIdsAll, plan);
    const regPlaneW =
      regCols === 1
        ? Math.min(maxPlaneW, Math.max(naturalRegPlaneW, containerHeaderLayout(maxPlaneW, regTitle, regTag, false).minSingleW))
        : naturalRegPlaneW;
    const regHdr = containerHeaderLayout(regPlaneW, regTitle, regTag, false);
    const gcpW = maxPlaneW + corridorPad + rightCorridorPad;
    const zX = gcpX + gcpW + (v.ragIsExternal ? 52 : 42);
    const zW = 248;

    const planeX = gcpX + corridorPad;
    const innerLeft = planeX + sidePad;
    const colStep = colW + colGap;
    const colX = /** @type {const} */ ([innerLeft, innerLeft + colStep]);
    /** @type {Record<string, { x: number, y: number, w: number, h: number, row?: number, col?: number, band?: string }>} */
    const pos = {};

    let curY = 40;
    const edgeY = curY;
    const edgeBand = resolveSpanningBand('EDGE & GUARDRAILS', edgeIds, bandScopeTag(edgeIds, plan), innerLeft, edgeY, maxPlaneW, colW, colGap, 92, plan);
    const edgeH = edgeBand.bandH;
    const edgeW = edgeBand.bandW || maxPlaneW;
    if (edgeH > 0) curY += edgeH + (v.apigeeIngressMediates ? 82 : 62);

    // Unified 2-col regional rows with dynamic card heights & 94px inter-row gutters (`>= 28px` bidirectional shafts)
    const regRowGroups = chunk2(regIdsAll).filter((r) => r.length > 0);
    const rowGap = 94;
    const regY = curY;
    let rY = regY + regHdr.hdrH + 8;
    /** @type {{ cids: ComponentId[], y: number, h: number }[]} */
    const regRowSpecs = regRowGroups.map((cids) => {
      const h = rowHeightFor(cids, plan, colW, 82);
      const spec = { cids, y: rY, h };
      rY += h + rowGap;
      return spec;
    });
    const lastRegSpec = regRowSpecs[regRowSpecs.length - 1];
    const regBottom = (lastRegSpec ? lastRegSpec.y + lastRegSpec.h : rY) + 12;
    const regH = regBottom - regY;
    const hasApMed = v.apigeeInPathCard || v.apigeeIngressMediates;
    const srDestPreview = listDestinations(plan);
    const srWillHaveExtRag = v.ragIsExternal || srDestPreview.some((d) => DEST_NODES[d.kind] === 'rag-grounding');
    const srBelowItems =
      (v.hasHashiCorpVault ? (v.hasGatewayOut ? 2 : 1) : 0) +
      (hasApMed ? 1 : 0) +
      (v.apigeeInPathCard && govIds.includes('catalog') ? 1 : 0) +
      (!v.hasGatewayOut && !v.apigeeAtIngress && !v.apigeeInPathCard ? 1 : 0) +
      (srWillHaveExtRag ? 1 : 0);
    const regToGovGap = (govIds.includes('kms-ekm') && govIds.includes('catalog') ? 160 : govIds.length > 0 ? 136 : 168) + Math.max(1, srBelowItems) * 28;
    curY = regBottom + regToGovGap;

    const govY = curY;
    const govBand = resolveSpanningBand('SECURITY & GOVERNANCE', govIds, bandScopeTag(govIds, plan), innerLeft, govY, maxPlaneW, colW, colGap, 92, plan);
    const govH = govBand.bandH;
    const govW = govBand.bandW || maxPlaneW;
    if (govH > 0) curY += govH + (v.hasExternalCustodyEkm ? 86 : 68);

    const obsRowGap = 94;
    const obsTag = bandScopeTag(obsIds.filter((c) => c !== 'resilience'), plan);
    const obsBandBase = resolveSpanningBand('OBSERVABILITY & RESILIENCE', obsIds, obsTag, innerLeft, curY, maxPlaneW, colW, colGap, obsRowGap, plan);
    const obsCardH = obsBandBase.bandH;
    const z3 = computeZone3Layout(plan, v, zX, zW, curY, Math.max(82, obsCardH - 12));
    const obsY = z3.obsY;
    const obsBand = resolveSpanningBand('OBSERVABILITY & RESILIENCE', obsIds, obsTag, innerLeft, obsY, maxPlaneW, colW, colGap, obsRowGap, plan);
    const obsH = obsBand.bandH;
    const obsW = obsBand.bandW || maxPlaneW;
    const obsExtraBottom = 12;
    const gcpBottom = obsY + obsH + obsExtraBottom;
    const gcpH = gcpBottom - 8;

    // 1. CLIENT ZONE & EXTERNAL HOST (when host === 'other')
    const auth3loCaller = plan.inputs.creds === 'user' && v.hasAuthManager;
    const hasCallerPill = auth3loCaller || plan.inputs.authzModel === 'hitl-policy';
    const callerH = measureCallerH(plan, clientW - 12, hasCallerPill);
    const idpH = byoIdp ? measureCardLayout('idp-byo', plan, clientW - 12).h : 0;
    const callerY = edgeIds.length > 0 ? Math.max(40, edgeY + 12) : v.inGcp ? Math.max(40, Math.round((regRowSpecs[0]?.y ?? 64) - 2)) : 40;
    const clientTop = Math.max(8, callerY - 32);
    const clientH = byoIdp ? 26 + 6 + callerH + 40 + Math.max(88, idpH) + 6 : 26 + 6 + callerH + 6;
    const extBoxY = !v.inGcp ? Math.max(regY, clientTop + clientH + 54) : 0;
    const compH = !v.inGcp ? measureCardLayout('compute', plan, extW - 12).h : 0;
    const extHdr = !v.inGcp ? containerHeaderLayout(extW, 'EXTERNAL HOST', '3P', false) : { hdrH: 26 };
    const extBoxH = !v.inGcp ? extHdr.hdrH + 6 + compH + 8 : 0;
    const leftColBottom = !v.inGcp ? extBoxY + extBoxH + 40 : clientTop + clientH;
    const footerY = Math.max(gcpBottom, z3.zone3Bottom, leftColBottom) + 10;
    currentVw = zX + zW + 8;
    currentVh = Math.max(544, footerY + 52);
    svg.setAttribute('viewBox', `0 0 ${currentVw} ${currentVh}`);
    svg.setAttribute('data-export-body-height', String(Math.max(gcpBottom, z3.zone3Bottom) + 4));
    const style = svgEl('style', { 'data-svg-styles': '' }, SVG_CSS);
    svg.replaceChildren(style, renderDefs(), svgEl('rect', { x: 0, y: 0, width: currentVw, height: currentVh, class: 'svg-bg' }));

    svg.append(
      svgEl('rect', { x: 8, y: clientTop, width: clientW, height: clientH, rx: 8, class: 'svg-ext-zone' }),
      drawContainerHeader(8, clientTop, clientW, 'CLIENT', 'svg-zone-title'),
      drawCallerCard(plan, 14, callerY, clientW - 12, callerH),
    );
    if (byoIdp) {
      const idpH = measureCardLayout('idp-byo', plan, clientW - 12).h;
      svg.append(drawComponentCard('idp-byo', plan, 14, callerY + callerH + 40, clientW - 12, idpH));
    }

    // 1b. EXTERNAL HOST (`host === 'other'`, stacked cleanly below CLIENT with wide corridor gap)
    if (!v.inGcp) {
      svg.append(
        svgEl('rect', { x: 8, y: extBoxY, width: extW, height: extBoxH, rx: 8, class: 'svg-ext-zone' }),
        drawContainerHeader(8, extBoxY, extW, 'EXTERNAL HOST', 'svg-zone-title', '3P'),
      );
      pos.compute = { x: 14, y: extBoxY + extHdr.hdrH + 6, w: extW - 12, h: compH, col: -1, row: 0, band: 'ext' };
      svg.append(drawComponentCard('compute', plan, pos.compute.x, pos.compute.y, pos.compute.w, compH));
    }

    // 2. GOOGLE CLOUD BOUNDARY
    const gcpHdrTitle = v.inGcp ? 'Google Cloud · Agent Topology' : 'Google Cloud · Control Plane';
    const hdrParts = [
      plan.inputs.project ? `Proj: ${plan.inputs.project}` : '',
      plan.inputs.agent ? `Agent: ${plan.inputs.agent}` : '',
      plan.inputs.region,
      plan.inputs.vpcsc ? 'VPC-SC' : '',
    ].filter(Boolean);
    const metaAvailChars = Math.max(8, Math.floor((gcpW - 76 - measureSvgHeaderWidth(gcpHdrTitle, false)) / 8.5));
    let metaText = hdrParts.join(' · ');
    if (metaText.length > metaAvailChars) metaText = `${plan.inputs.region}${plan.inputs.vpcsc ? ' · VPC-SC' : ''}`;
    if (metaText.length > metaAvailChars) metaText = plan.inputs.region;
    svg.append(
      svgEl('rect', { x: gcpX, y: 8, width: gcpW, height: gcpH, rx: 8, class: 'svg-gcp-zone' }),
      svgEl('path', { d: `M ${gcpX} 34 L ${gcpX} 16 Q ${gcpX} 8 ${gcpX + 8} 8 L ${gcpX + gcpW - 8} 8 Q ${gcpX + gcpW} 8 ${gcpX + gcpW} 16 L ${gcpX + gcpW} 34 Z`, class: 'svg-gcp-header' }),
      svgEl('circle', { cx: gcpX + 13, cy: 21, r: 2.5, fill: '#ea4335' }),
      svgEl('circle', { cx: gcpX + 20, cy: 21, r: 2.5, fill: '#fbbc04' }),
      svgEl('circle', { cx: gcpX + 27, cy: 21, r: 2.5, fill: '#34a853' }),
      svgEl('circle', { cx: gcpX + 34, cy: 21, r: 2.5, fill: '#ffffff' }),
      svgEl('text', { x: gcpX + 44, y: 25, class: 'svg-gcp-header-text' }, gcpHdrTitle),
      svgEl('text', { x: gcpX + gcpW - 12, y: 25, 'text-anchor': 'end', class: 'svg-gcp-header-meta' }, metaText),
    );

    // Band 1: GLOBAL EDGE & GUARDRAILS (shrink-wrapped width & SSoT scope tag)
    if (edgeH > 0) {
      svg.append(drawSpanningPlane(planeX, edgeY, edgeW, edgeH, edgeBand.title, 'tone-gateway', edgeBand.scopeTag));
      edgeIds.forEach((cid, i) => {
        const s = edgeBand.slots[i];
        if (!s) return;
        pos[cid] = { ...s, row: Math.floor(i / 2), col: i % 2, band: 'edge' };
        svg.append(drawComponentCard(cid, plan, s.x, s.y, s.w, s.h));
      });
    }

    // Band 2: REGION · <REGION> (shrink-wrapped & SSoT `bandScopeTag`)
    svg.append(
      svgEl('rect', { x: planeX, y: regY, width: regPlaneW, height: regH, rx: 8, class: 'svg-project-zone' }),
      drawContainerHeader(planeX, regY, regPlaneW, regTitle, 'svg-zone-title', regTag),
    );
    regRowSpecs.forEach((spec, rIdx) => {
      placeGridRow(spec.cids, innerLeft, colW, colGap, spec.y, plan, pos, rIdx, 'reg');
    });

    // Band 3: SECURITY & GOVERNANCE (shrink-wrapped & SSoT `bandScopeTag`)
    if (govH > 0) {
      svg.append(drawSpanningPlane(planeX, govY, govW, govH, govBand.title, 'tone-identity', govBand.scopeTag));
      govIds.forEach((cid, idx) => {
        const s = govBand.slots[idx];
        if (!s) return;
        pos[cid] = { ...s, row: Math.floor(idx / 2), col: idx % 2, band: 'gov' };
        svg.append(drawComponentCard(cid, plan, s.x, s.y, s.w, s.h));
      });
    }

    // Band 4: OBSERVABILITY & RESILIENCE (shrink-wrapped & SSoT `bandScopeTag`)
    svg.append(drawSpanningPlane(planeX, obsY, obsW, obsH, obsBand.title, 'tone-eval', obsBand.scopeTag));
    obsIds.forEach((cid, idx) => {
      const s = obsBand.slots[idx];
      if (!s) return;
      if (cid === 'resilience') {
        svg.append(drawResilienceCard(plan, s.x, s.y, s.w, s.h));
      } else {
        pos[cid] = { ...s, row: Math.floor(idx / 2), col: idx % 2, band: 'obs' };
        svg.append(drawComponentCard(cid, plan, s.x, s.y, s.w, s.h));
      }
    });

    const rowAY = pos.compute?.y ?? regRowSpecs[0]?.y ?? regY + 28;
    const rowBY = pos.identity?.y ?? rowAY + 104;
    const rowCY = pos['gateway-out']?.y ?? pos['apigee-edge']?.y ?? pos['rag-grounding']?.y ?? 0;
    const cardH = pos['gateway-out']?.h ?? pos.identity?.h ?? 78;

    // 3. DESTINATIONS & EXTERNAL SERVICES ZONE
    const z3Out = renderZone3(plan, v, z3, zX, zW);
    const allOutboundTargets = [
      ...z3Out.destTargets,
      ...(z3Out.extRagMidY !== null ? [{ nodeId: /** @type {ComponentId} */ ('rag-grounding'), yMid: z3Out.extRagMidY }] : []),
    ];

    // Dynamic Orthogonal Wires (strictly aisle/corridor-routed: 0 crossings, 0 pill collisions!)
    const callerOutY = byoIdp ? callerY + callerH + 84 : callerY + Math.round(callerH / 2);
    const callerRightX = 14 + (clientW - 12);
    const callerWireStart = byoIdp ? ['caller', 'idp-byo'] : ['caller'];
    /** @type {SVGGElement[]} */
    const wires = [];

    if (byoIdp) {
      const cxClient = Math.round(14 + (clientW - 12) / 2);
      wires.push(connector(`M ${cxClient} ${callerY + callerH} L ${cxClient} ${callerY + callerH + 38}`, 'control', ['caller', 'idp-byo'], { pill: { x: cxClient, y: callerY + callerH + 20, text: 'SSO' } }));
    }

    let leftEdgePillY = -999;
    const firstEdge = edgeIds[0];
    const clientBridgeX = v.inGcp ? Math.round((callerRightX + gcpX) / 2) : Math.round((8 + extW + gcpX) / 2);
    const leftSpineX = gcpX + 10;
    const aisle12X = planeX + maxPlaneW + 6;
    const rightSpineSideX = planeX + maxPlaneW + 30;
    const regBandMeta = { x: planeX, w: regPlaneW, title: regTitle, tag: regTag };
    const govBandMeta = { x: planeX, w: govW, title: govBand.title, tag: govBand.scopeTag };
    const obsBandMeta = { x: planeX, w: obsW, title: obsBand.title, tag: obsBand.scopeTag };
    /** @param {{ x: number, w: number, title: string, tag: string }} band @param {{ x: number, y: number, w: number, h: number, row?: number }} box @param {number} prefX */
    const resolveSrTop = (band, box, prefX) =>
      (box.row ?? 0) > 0
        ? Math.max(box.x + 16, Math.min(box.x + box.w - 16, prefX))
        : resolveHeaderSafeTopX(band.x, band.w, band.title, band.tag, false, box.x, box.w, prefX);
    const rightGutterX = gcpX + gcpW + 5;
    const vaultDropX = gcpX + gcpW + 7;
    const allowX = gcpX + gcpW + 9;
    const siemGutterX = gcpX + gcpW + 12;
    const destBadgeX = Math.round((gcpX + gcpW + zX) / 2);
    const aisle01X = colX[0] + colW + Math.round(colGap / 2);

    if (firstEdge && pos[firstEdge]) {
      const wireKind = v.gwDeferred ? 'gap' : 'flow';
      const edgeMidY = Math.round(pos[firstEdge].y + pos[firstEdge].h / 2);
      const pillY = Math.abs(callerOutY - edgeMidY) >= 44 ? Math.round((callerOutY + edgeMidY) / 2) : callerOutY - 26;
      leftEdgePillY = pillY;
      wires.push(
        connector(`M ${callerRightX} ${callerOutY} L ${clientBridgeX} ${callerOutY} L ${clientBridgeX} ${edgeMidY} L ${pos[firstEdge].x - 2} ${edgeMidY}`, wireKind, [.../** @type {ComponentId[]} */ (callerWireStart), firstEdge], {
          pill: { x: clientBridgeX, y: pillY, text: v.geOnRuntime ? 'GE RPC' : byoIdp ? 'OIDC' : 'HTTPS' },
          step: { x: clientBridgeX, y: edgeMidY, n: 1 },
        }),
      );
      for (let i = 0; i < edgeIds.length - 1; i++) {
        const a = edgeIds[i];
        const b = edgeIds[i + 1];
        if (!a || !b || !pos[a] || !pos[b]) continue;
        const aBox = pos[a];
        const bBox = pos[b];
        const isGuard = b === 'model-armor' || b === 'semantic-gov';
        if (b === 'semantic-gov') {
          if (Math.abs(aBox.y - bBox.y) < 10) {
            const mY = Math.round(aBox.y + aBox.h / 2);
            wires.push(connector(`M ${aBox.x + aBox.w} ${mY} L ${bBox.x - 2} ${mY}`, 'flow', [a, b]));
          } else {
            const aCx = Math.round(aBox.x + aBox.w / 2);
            const bCx = Math.round(bBox.x + bBox.w / 2);
            const turnY = aBox.y + aBox.h + 46;
            wires.push(
              connector(`M ${aCx} ${aBox.y + aBox.h} L ${aCx} ${turnY} L ${bCx} ${turnY} L ${bCx} ${bBox.y - 2}`, 'flow', [a, b], {
                pill: { x: bCx, y: turnY, text: 'Judge' },
              }),
            );
          }
        } else if (Math.abs(aBox.y - bBox.y) < 10) {
          const midY = Math.round(aBox.y + aBox.h / 2);
          wires.push(
            connector(`M ${aBox.x + aBox.w} ${midY} L ${bBox.x - 2} ${midY}`, isGuard ? 'flow' : wireKind, [a, b]),
          );
        } else {
          const turnY = aBox.y + aBox.h + 46;
          const aCx = Math.round(aBox.x + aBox.w / 2);
          const bCx = Math.round(bBox.x + bBox.w / 2);
          wires.push(
            connector(`M ${aCx} ${aBox.y + aBox.h} L ${aCx} ${turnY} L ${bCx} ${turnY} L ${bCx} ${bBox.y - 2}`, isGuard ? 'flow' : wireKind, [a, b], {
              ...(b === 'model-armor' ? { step: { x: Math.round((aCx + bCx) / 2), y: turnY, n: 2 } } : {}),
            }),
          );
        }
      }
      const handoffNode = pos['gateway-in'] ? 'gateway-in' : (v.apigeeAtIngress && pos['apigee-edge']) ? 'apigee-edge' : pos['global-alb'] ? 'global-alb' : firstEdge;
      const handoffBox = pos[handoffNode];
      if (handoffBox && pos.compute) {
        const hCx = Math.round(handoffBox.x + handoffBox.w / 2);
        const cmpCx = Math.round(pos.compute.x + pos.compute.w / 2);
        const elbowY = edgeY + edgeH + 31;
        if (v.inGcp) {
          const safeCmpTop = resolveSrTop(regBandMeta, pos.compute, cmpCx);
          if (safeCmpTop !== null) {
            wires.push(
              connector(`M ${hCx} ${handoffBox.y + handoffBox.h} L ${hCx} ${elbowY} L ${safeCmpTop} ${elbowY} L ${safeCmpTop} ${pos.compute.y - 2}`, v.gwDeferred ? 'gap' : 'flow', [handoffNode, 'compute'], {
                step: { x: hCx === safeCmpTop ? safeCmpTop : Math.round((hCx + safeCmpTop) / 2), y: elbowY, n: 3 },
              }),
            );
          } else if ((pos.compute.col ?? 0) === 0) {
            const cmpSideY = pos.compute.y + 20;
            wires.push(
              connector(`M ${hCx} ${handoffBox.y + handoffBox.h} L ${hCx} ${elbowY} L ${leftSpineX} ${elbowY} L ${leftSpineX} ${cmpSideY} L ${pos.compute.x - 2} ${cmpSideY}`, v.gwDeferred ? 'gap' : 'flow', [handoffNode, 'compute'], {
                step: { x: Math.round((hCx + leftSpineX) / 2), y: elbowY, n: 3 },
              }),
            );
          } else {
            const cmpSideY = pos.compute.y + 20;
            wires.push(
              connector(`M ${hCx} ${handoffBox.y + handoffBox.h} L ${hCx} ${elbowY} L ${rightSpineSideX} ${elbowY} L ${rightSpineSideX} ${cmpSideY} L ${pos.compute.x + pos.compute.w + 2} ${cmpSideY}`, v.gwDeferred ? 'gap' : 'flow', [handoffNode, 'compute'], {
                step: { x: Math.round((hCx + rightSpineSideX) / 2), y: elbowY, n: 3 },
              }),
            );
          }
        } else {
          const safeExtTop = resolveHeaderSafeTopX(8, extW, 'EXTERNAL HOST', '3P', false, pos.compute.x, pos.compute.w, cmpCx);
          if (safeExtTop !== null) {
            const cmpTopTurnY = pos.compute.y - 47;
            wires.push(
              connector(`M ${hCx} ${handoffBox.y + handoffBox.h} L ${hCx} ${elbowY} L ${clientBridgeX} ${elbowY} L ${clientBridgeX} ${cmpTopTurnY} L ${safeExtTop} ${cmpTopTurnY} L ${safeExtTop} ${pos.compute.y - 2}`, v.gwDeferred ? 'gap' : 'flow', [handoffNode, 'compute'], {
                step: { x: Math.round((hCx + clientBridgeX) / 2), y: elbowY, n: 3 },
              }),
            );
          } else {
            const extBridgeX = clientBridgeX + 8;
            const cmpSideY = pos.compute.y + 20;
            wires.push(
              connector(`M ${hCx} ${handoffBox.y + handoffBox.h} L ${hCx} ${elbowY} L ${extBridgeX} ${elbowY} L ${extBridgeX} ${cmpSideY} L ${pos.compute.x + pos.compute.w + 2} ${cmpSideY}`, v.gwDeferred ? 'gap' : 'flow', [handoffNode, 'compute'], {
                step: { x: Math.round((hCx + extBridgeX) / 2), y: elbowY, n: 3 },
              }),
            );
          }
        }
      }
    } else if (pos.compute) {
      const cmpY = Math.round(pos.compute.y + pos.compute.h / 2);
      const turnTopY = !v.inGcp ? Math.min(extBoxY - 20, pos.compute.y - 47) : 0;
      const pillY = v.inGcp
        ? Math.abs(callerOutY - cmpY) >= 44 ? Math.round((callerOutY + cmpY) / 2) : callerOutY - 26
        : turnTopY;
      leftEdgePillY = pillY;
      if (v.inGcp) {
        const directText = v.geOnRuntime ? 'GE RPC' : 'Direct';
        if (Math.abs(callerOutY - cmpY) < 44 && directSingleEdgeGap > 0) {
          const stepX = callerRightX + 18;
          const directPillX = Math.round((stepX + gcpX) / 2);
          wires.push(
            connector(`M ${callerRightX} ${callerOutY} L ${stepX} ${callerOutY} L ${stepX} ${cmpY} L ${pos.compute.x - 2} ${cmpY}`, v.gwDeferred && !v.geOnRuntime ? 'gap' : 'flow', [.../** @type {ComponentId[]} */ (callerWireStart), 'compute'], {
              pill: { x: directPillX, y: cmpY, text: directText },
              step: { x: stepX, y: cmpY, n: 1 },
            }),
          );
        } else {
          wires.push(
            connector(`M ${callerRightX} ${callerOutY} L ${clientBridgeX} ${callerOutY} L ${clientBridgeX} ${cmpY} L ${pos.compute.x - 2} ${cmpY}`, v.gwDeferred && !v.geOnRuntime ? 'gap' : 'flow', [.../** @type {ComponentId[]} */ (callerWireStart), 'compute'], {
              pill: { x: clientBridgeX, y: pillY, text: directText },
              step: { x: clientBridgeX, y: cmpY, n: 1 },
            }),
          );
        }
      } else {
        const safeExtTop = resolveHeaderSafeTopX(8, extW, 'EXTERNAL HOST', '3P', false, pos.compute.x, pos.compute.w, Math.round(pos.compute.x + pos.compute.w * 0.5));
        if (safeExtTop !== null) {
          const directBridgeX = gcpX - 16;
          const directTopPillX = Math.round((callerRightX + directBridgeX) / 2);
          leftEdgePillY = callerOutY;
          wires.push(
            connector(`M ${callerRightX} ${callerOutY} L ${directBridgeX} ${callerOutY} L ${directBridgeX} ${turnTopY} L ${safeExtTop} ${turnTopY} L ${safeExtTop} ${pos.compute.y - 2}`, v.gwDeferred && !v.geOnRuntime ? 'gap' : 'flow', [.../** @type {ComponentId[]} */ (callerWireStart), 'compute'], {
              pill: { x: directTopPillX, y: callerOutY, text: v.geOnRuntime ? 'GE RPC' : 'Direct' },
              step: { x: directBridgeX, y: turnTopY, n: 1 },
            }),
          );
        } else {
          const extSideY = pos.compute.y + 20;
          const dirPillY = Math.abs(callerOutY - extSideY) >= 44 ? Math.round((callerOutY + extSideY) / 2) : extSideY <= callerOutY ? callerOutY + 26 : callerOutY - 26;
          leftEdgePillY = dirPillY;
          wires.push(
            connector(`M ${callerRightX} ${callerOutY} L ${clientBridgeX} ${callerOutY} L ${clientBridgeX} ${extSideY} L ${pos.compute.x + pos.compute.w + 2} ${extSideY}`, v.gwDeferred && !v.geOnRuntime ? 'gap' : 'flow', [.../** @type {ComponentId[]} */ (callerWireStart), 'compute'], {
              pill: { x: clientBridgeX, y: dirPillY, text: v.geOnRuntime ? 'GE RPC' : 'Direct' },
              step: { x: clientBridgeX, y: extSideY, n: 1 },
            }),
          );
        }
      }
    }

    // Guardrails: Direct Model Armor REST inside REGION adjacent to Compute
    if (v.modelArmorDirect && pos['model-armor'] && pos.compute) {
      const ma = pos['model-armor'];
      if (Math.abs(pos.compute.y - ma.y) <= 10) {
        const cRight = pos.compute.x + pos.compute.w;
        const midGapX = Math.round((cRight + ma.x) / 2);
        wires.push(
          connector(`M ${cRight} ${pos.compute.y + 44} L ${ma.x - 2} ${pos.compute.y + 44}`, 'flow', ['compute', 'model-armor'], {
            bidirectional: true,
            step: { x: midGapX, y: pos.compute.y + 44, n: 2 },
          }),
        );
      } else {
        const laneY = ma.y - 47;
        const cmpCx = Math.round(pos.compute.x + pos.compute.w * 0.5);
        const maCx = Math.round(ma.x + ma.w * 0.5);
        wires.push(
          connector(`M ${pos.compute.x + pos.compute.w} ${pos.compute.y + 44} L ${clientBridgeX} ${pos.compute.y + 44} L ${clientBridgeX} ${laneY} L ${maCx} ${laneY} L ${maCx} ${ma.y - 2}`, 'flow', ['compute', 'model-armor'], {
            bidirectional: true,
            pill: { x: maCx, y: laneY, text: 'REST / Floor' },
            step: { x: cmpCx, y: laneY, n: 2 },
          }),
        );
      }
    }

    // Optional 3LO Consent wire: Caller -> Auth Manager
    if (plan.inputs.creds === 'user' && v.hasAuthManager && pos['auth-manager']) {
      const am = pos['auth-manager'];
      const amX = Math.round(am.x + am.w / 2);
      const corrY = (am.row ?? 0) > 0 ? am.y - 47 : am.y + am.h + 47;
      const enterAmY = (am.row ?? 0) > 0 ? am.y - 2 : am.y + am.h + 2;
      const gutter3loX = clientBridgeX - 6;
      const c3loY = Math.abs(leftEdgePillY - Math.round((callerY + 64 + corrY) / 2)) >= 28 ? Math.round((callerY + 64 + corrY) / 2) : callerY + 96;
      wires.push(
        connector(`M ${callerRightX} ${callerY + 64} L ${gutter3loX} ${callerY + 64} L ${gutter3loX} ${corrY} L ${amX} ${corrY} L ${amX} ${enterAmY}`, 'control', ['caller', 'auth-manager'], {
          pill: { x: clientBridgeX, y: c3loY, text: '3LO' },
          bidirectional: true,
        }),
      );
    }

    const midYOf = (/** @type {{ y: number, h: number }} */ b) => b.y + Math.round(b.h / 2);
    const linkReg = (/** @type {ComponentId} */ fromId, /** @type {ComponentId} */ toId, /** @type {'flow'|'control'|'gap'} */ kind, /** @type {ComponentId[]} */ nodes, /** @type {{ pill?: { x?: number, y?: number, text: string }, bidirectional?: boolean, aExitFrac?: number, bEnterFrac?: number, goBelow?: boolean, spineX?: number }} */ opts = {}) => {
      const a = pos[fromId];
      const b = pos[toId];
      if (!a || !b) return;
      if ((a.col ?? 0) === -1) {
        const extDropX = clientBridgeX;
        const startPath = opts.bidirectional
          ? `M ${Math.round(a.x + a.w * 0.5)} ${a.y + a.h + 2} L ${Math.round(a.x + a.w * 0.5)} ${a.y + a.h + 47} L ${extDropX} ${a.y + a.h + 47}`
          : `M ${a.x + a.w} ${midYOf(a)} L ${extDropX} ${midYOf(a)}`;
        if ((b.col ?? 0) === 0 && !opts.pill) {
          const bm = midYOf(b);
          wires.push(
            connector(`${startPath} L ${extDropX} ${bm} L ${b.x - 2} ${bm}`, kind, nodes, {
              ...(opts.bidirectional ? { bidirectional: true } : {}),
            }),
          );
          return;
        }
        const laneY = (b.row ?? 0) > 0 ? b.y - 47 : b.y + b.h + 47;
        const endY = (b.row ?? 0) > 0 ? b.y - 2 : b.y + b.h + 2;
        const bx = Math.round(b.x + b.w * 0.5);
        wires.push(
          connector(`${startPath} L ${extDropX} ${laneY} L ${bx} ${laneY} L ${bx} ${endY}`, kind, nodes, {
            ...(opts.pill ? { pill: { x: opts.pill.x ?? bx, y: laneY, text: opts.pill.text } } : {}),
            ...(opts.bidirectional ? { bidirectional: true } : {}),
          }),
        );
        return;
      }
      if (Math.abs(a.y - b.y) <= 10) {
        if (opts.pill) {
          const goAbove = opts.goBelow ? false : (a.row ?? 0) > 0;
          const laneY = goAbove ? Math.min(a.y, b.y) - 47 : Math.max(a.y + a.h, b.y + b.h) + 47;
          const ax = a.x + Math.round(a.w * (opts.aExitFrac ?? 0.55));
          const bx = b.x + Math.round(b.w * (opts.bEnterFrac ?? 0.5));
          const startY = goAbove ? a.y - (opts.bidirectional ? 2 : 0) : a.y + a.h + (opts.bidirectional ? 2 : 0);
          const endY = goAbove ? b.y - 2 : b.y + b.h + 2;
          wires.push(
            connector(`M ${ax} ${startY} L ${ax} ${laneY} L ${bx} ${laneY} L ${bx} ${endY}`, kind, nodes, {
              pill: { x: opts.pill.x ?? Math.round((ax + bx) / 2), y: laneY, text: opts.pill.text },
              ...(opts.bidirectional ? { bidirectional: true } : {}),
            }),
          );
          return;
        }
        const ym = Math.round((midYOf(a) + midYOf(b)) / 2);
        const startX = a.x < b.x ? a.x + a.w + (opts.bidirectional ? 2 : 0) : a.x - (opts.bidirectional ? 2 : 0);
        const endX = a.x < b.x ? b.x - 2 : b.x + b.w + 2;
        wires.push(connector(`M ${startX} ${ym} L ${endX} ${ym}`, kind, nodes, opts.bidirectional ? { bidirectional: true } : {}));
        return;
      }
      if (b.y > a.y + a.h && b.y - (a.y + a.h) <= 102) {
        const ax = a.x + Math.round(a.w * 0.5);
        const bx = b.x + Math.round(b.w * 0.5);
        if (Math.abs(ax - bx) <= 6) {
          wires.push(
            connector(`M ${ax} ${a.y + a.h + (opts.bidirectional ? 2 : 0)} L ${bx} ${b.y - 2}`, kind, nodes, {
              ...(opts.pill ? { pill: { x: opts.pill.x ?? ax, y: Math.round((a.y + a.h + b.y) / 2), text: opts.pill.text } } : {}),
              ...(opts.bidirectional ? { bidirectional: true } : {}),
            }),
          );
          return;
        }
        const spX = aisle01X;
        const laneY = b.y - 47;
        const startPath = opts.bidirectional
          ? `M ${ax} ${a.y + a.h + 2} L ${ax} ${laneY}`
          : `M ${ax} ${a.y + a.h} L ${ax} ${laneY}`;
        wires.push(
          connector(`${startPath} L ${bx} ${laneY} L ${bx} ${b.y - 2}`, kind, nodes, {
            ...(opts.pill ? { pill: { x: opts.pill.x ?? bx, y: laneY, text: opts.pill.text } } : {}),
            ...(opts.bidirectional ? { bidirectional: true } : {}),
          }),
        );
        return;
      }
      const spX = opts.spineX ?? ((a.col ?? 0) === 0 ? leftSpineX : aisle12X);
      const sx = spX > a.x + a.w ? a.x + a.w : spX < a.x ? a.x : (a.col ?? 0) === 0 ? a.x : a.x + a.w;
      const sy = a.y + Math.round(a.h * 0.58);
      const laneY = b.y - 47;
      const bx = b.x + Math.round(b.w * 0.5);
      const startPath = opts.bidirectional
        ? `M ${Math.round(a.x + a.w * 0.5)} ${a.y + a.h + 2} L ${Math.round(a.x + a.w * 0.5)} ${a.y + a.h + 47} L ${spX} ${a.y + a.h + 47}`
        : `M ${sx} ${sy} L ${spX} ${sy}`;
      wires.push(
        connector(`${startPath} L ${spX} ${laneY} L ${bx} ${laneY} L ${bx} ${b.y - 2}`, kind, nodes, {
          ...(opts.pill ? { pill: { x: opts.pill.x ?? bx, y: laneY, text: opts.pill.text } } : {}),
          ...(opts.bidirectional ? { bidirectional: true } : {}),
        }),
      );
    };

    // Row A state wires (`compute` <-> `sessions` / `memory-bank` / `spanner-dr`)
    const sFirst = regRowARight.find((c) => c === 'sessions' || c === 'spanner-dr');
    if (sFirst && pos[sFirst] && pos.compute) {
      if (v.inGcp) {
        linkReg('compute', sFirst, 'control', ['compute', sFirst], { bidirectional: true });
      } else {
        const sBox = pos[sFirst];
        const compCx = Math.round(pos.compute.x + pos.compute.w * 0.5);
        const dropExtX = clientBridgeX - 6;
        const laneY = (sBox.row ?? 0) > 0 ? sBox.y - 47 : sBox.y + sBox.h + 47;
        const endY = (sBox.row ?? 0) > 0 ? sBox.y - 2 : sBox.y + sBox.h + 2;
        wires.push(
          connector(`M ${compCx} ${pos.compute.y + pos.compute.h + 2} L ${compCx} ${pos.compute.y + pos.compute.h + 47} L ${dropExtX} ${pos.compute.y + pos.compute.h + 47} L ${dropExtX} ${laneY} L ${sBox.x + 54} ${laneY} L ${sBox.x + 54} ${endY}`, 'control', ['compute', sFirst], {
            bidirectional: true,
          }),
        );
      }
      if (v.hasMemoryBank && pos['memory-bank']) {
        linkReg(sFirst, 'memory-bank', 'control', [sFirst, 'memory-bank'], { bidirectional: true });
      }
      if (v.hasSpannerDr && pos['spanner-dr'] && sFirst !== 'spanner-dr') {
        const leftNode = /** @type {ComponentId} */ (pos['memory-bank'] ? 'memory-bank' : sFirst);
        linkReg(leftNode, 'spanner-dr', 'control', [leftNode, 'spanner-dr']);
      }
    }

    // Compute -> Identity (drop redundant internal IAM label)
    if (pos.compute && pos.identity) {
      if (v.inGcp) {
        linkReg('compute', 'identity', 'control', ['compute', 'identity']);
      } else if ((pos.identity.col ?? 0) === 0) {
        const cy = midYOf(pos.compute);
        const iy = midYOf(pos.identity);
        const gapX = Math.round((pos.compute.x + pos.compute.w + pos.identity.x) / 2);
        const d = Math.abs(cy - iy) <= 2
          ? `M ${pos.compute.x + pos.compute.w} ${cy} L ${pos.identity.x - 2} ${iy}`
          : `M ${pos.compute.x + pos.compute.w} ${cy} L ${gapX} ${cy} L ${gapX} ${iy} L ${pos.identity.x - 2} ${iy}`;
        wires.push(connector(d, 'control', ['compute', 'identity']));
      } else {
        const idLaneY = (pos.identity.row ?? 0) > 0 ? pos.identity.y - 47 : pos.identity.y + pos.identity.h + 47;
        const idEndY = (pos.identity.row ?? 0) > 0 ? pos.identity.y - 2 : pos.identity.y + pos.identity.h + 2;
        wires.push(
          connector(`M ${pos.compute.x + pos.compute.w} ${midYOf(pos.compute)} L ${clientBridgeX} ${midYOf(pos.compute)} L ${clientBridgeX} ${idLaneY} L ${pos.identity.x + 56} ${idLaneY} L ${pos.identity.x + 56} ${idEndY}`, 'control', ['compute', 'identity']),
        );
      }
    }

    // Dynamic non-overlapping inter-band lane allocator for SR (`>= 28px` separation & zero border hits)
    let srBelowCursor = regBottom + 66;
    const allocSrBelow = (/** @type {boolean} */ active) => {
      if (!active) return regBottom + 66;
      const y = srBelowCursor;
      srBelowCursor += 28;
      return y;
    };
    const vaultUnderY = allocSrBelow(Boolean(v.hasHashiCorpVault && z3Out.vaultMidY !== null && pos.identity));
    const allowVaultUnderY = allocSrBelow(Boolean(v.hasHashiCorpVault && z3Out.vaultMidY !== null && pos.identity && pos['gateway-out']));
    const apMedDropYSr = allocSrBelow(Boolean(v.apigeeInPathCard && pos['apigee-edge']));
    const srIngRetY = allocSrBelow(Boolean(v.apigeeIngressMediates && pos['apigee-edge']));
    const srApSyncY = allocSrBelow(Boolean(v.apigeeInPathCard && pos['apigee-edge'] && pos.catalog));
    const noGwTrunkY = allocSrBelow(Boolean(!pos['gateway-out'] && pos.compute && !v.apigeeAtIngress && !v.apigeeInPathCard));
    const hasDirectRagSr = allOutboundTargets.some((t) => t.nodeId === 'rag-grounding') && !(v.apigeeInPathCard || v.apigeeIngressMediates);
    const trunkY = srBelowCursor;

    // Federated vs Brokered Auth Wires & External Vault
    if (v.hasAuthManager && pos['auth-manager'] && pos.identity) {
      linkReg('identity', 'auth-manager', 'control', ['identity', 'auth-manager']);
      if (v.hasSecretManager && pos['secret-manager']) {
        linkReg('auth-manager', 'secret-manager', 'control', ['auth-manager', 'secret-manager']);
      }
      if (pos['gateway-out']) {
        linkReg('auth-manager', 'gateway-out', 'control', ['auth-manager', 'gateway-out'], {
          pill: { text: plan.inputs.creds === 'user' ? 'Brokered 3LO' : 'Brokered 2LO' },
          bEnterFrac: 0.84,
          goBelow: true,
        });
      }
    } else if (v.hasHashiCorpVault && z3Out.vaultMidY !== null && pos.identity) {
      const idB = pos.identity;
      const idSpX = (idB.col ?? 0) === 0 ? leftSpineX : aisle01X;
      const idBottomRow = idB.y + idB.h + 50 >= regBottom;
      const vaultPath = (idB.col ?? 0) === 1 && idBottomRow
        ? `M ${idB.x + 44} ${idB.y + idB.h} L ${idB.x + 44} ${vaultUnderY} L ${vaultDropX} ${vaultUnderY} L ${vaultDropX} ${z3Out.vaultMidY} L ${z3.cardX - 2} ${z3Out.vaultMidY}`
        : `M ${(idB.col ?? 0) === 0 ? idB.x : idB.x} ${midYOf(idB)} L ${idSpX} ${midYOf(idB)} L ${idSpX} ${vaultUnderY} L ${vaultDropX} ${vaultUnderY} L ${vaultDropX} ${z3Out.vaultMidY} L ${z3.cardX - 2} ${z3Out.vaultMidY}`;
      wires.push(
        connector(vaultPath, 'control', ['identity', 'hashicorp-vault'], {
          pill: { x: colX[(idB.col ?? 0) === 1 ? 1 : 0] + Math.round(colW * 0.5), y: vaultUnderY, text: 'SPIFFE JWT' },
        }),
      );
      if (pos['gateway-out']) {
        const gw = pos['gateway-out'];
        const isBottomRow = gw.y + gw.h + 50 >= regBottom;
        const allowStartX = (gw.col ?? 0) === 1 ? gw.x + 60 : gw.x + Math.round(gw.w * 0.6);
        const allowPath = isBottomRow
          ? `M ${allowStartX} ${gw.y + gw.h} L ${allowStartX} ${allowVaultUnderY} L ${allowX} ${allowVaultUnderY} L ${allowX} ${z3Out.vaultMidY + 12} L ${z3.cardX - 2} ${z3Out.vaultMidY + 12}`
          : (gw.col ?? 0) === 1
            ? `M ${gw.x} ${midYOf(gw)} L ${aisle01X} ${midYOf(gw)} L ${aisle01X} ${allowVaultUnderY} L ${allowX} ${allowVaultUnderY} L ${allowX} ${z3Out.vaultMidY + 12} L ${z3.cardX - 2} ${z3Out.vaultMidY + 12}`
            : `M ${gw.x} ${midYOf(gw)} L ${leftSpineX} ${midYOf(gw)} L ${leftSpineX} ${allowVaultUnderY} L ${allowX} ${allowVaultUnderY} L ${allowX} ${z3Out.vaultMidY + 12} L ${z3.cardX - 2} ${z3Out.vaultMidY + 12}`;
        wires.push(
          connector(allowPath, 'control', ['gateway-out', 'hashicorp-vault'], {
            pill: { x: colX[1] + Math.round(colW * 0.45), y: allowVaultUnderY, text: 'Allowlist Vault' },
          }),
        );
      }
    } else if (v.hasSecretManager && pos['secret-manager'] && pos.identity) {
      linkReg('identity', 'secret-manager', 'control', ['identity', 'secret-manager']);
    }

    // Tools & in-VPC RAG Grounding routed cleanly on 2-col grid
    if (plan.inputs.sandbox && pos['sandbox-exec'] && pos.compute) {
      const sb = pos['sandbox-exec'];
      if (pos['gateway-out'] && (sb.col ?? 0) === 0 && (pos.compute.col ?? 0) === 0) {
        const sbBotY = sb.y + sb.h + 47;
        const sbTx = Math.max(leftSpineX + 180, sb.x + sb.w - 40);
        wires.push(
          connector(`M ${pos.compute.x} ${midYOf(pos.compute)} L ${leftSpineX} ${midYOf(pos.compute)} L ${leftSpineX} ${sbBotY} L ${sbTx} ${sbBotY} L ${sbTx} ${sb.y + sb.h + 2}`, 'control', ['compute', 'sandbox-exec'], {
            pill: { x: Math.round((leftSpineX + sbTx) / 2), y: sbBotY, text: 'PSC-I + Cloud NAT' },
          }),
        );
      } else {
        linkReg('compute', 'sandbox-exec', 'control', ['compute', 'sandbox-exec'], {
          pill: { text: 'PSC-I + Cloud NAT' },
        });
      }
    }
    if (v.hasInVpcRag && pos['rag-grounding'] && pos.compute) {
      const ragB = pos['rag-grounding'];
      const cmpToRagAisle = (pos.compute.col ?? 0) === 0 && (ragB.col ?? 0) === 1;
      linkReg('compute', 'rag-grounding', 'flow', ['compute', 'rag-grounding'], {
        pill: { text: 'Ground' },
        ...(cmpToRagAisle ? { spineX: aisle01X } : {}),
      });
    }

    // Step 4 & 5: Outbound Egress Gateway -> Destinations & Zone 3
    const APIGEE_MEDIATED_IDS = new Set(['tools-mcp', 'dest:api', 'dest:a2a']);
    const apMediatesSingle = (v.apigeeInPathCard || v.apigeeIngressMediates) && Boolean(pos['apigee-edge']);
    const apMedTargetList = apMediatesSingle ? allOutboundTargets.filter((t) => APIGEE_MEDIATED_IDS.has(t.nodeId)) : [];
    const directOutTargets = apMediatesSingle ? allOutboundTargets.filter((t) => !APIGEE_MEDIATED_IDS.has(t.nodeId)) : allOutboundTargets;
    const apigeeOutX = rightGutterX - 3;
    const singleIngressMediate = v.apigeeIngressMediates && Boolean(pos['apigee-edge']) && apMedTargetList.length > 0;
    const egressReturnX = singleIngressMediate ? planeX + regPlaneW + 3 : rightGutterX - 3;
    const apIngOutX = gcpX + gcpW - 7;
    const drawRagOrDirectPill = (/** @type {{ nodeId: ComponentId, yMid: number }} */ target) =>
      target.nodeId === 'rag-grounding'
        ? {
            pill: {
              x: colX[1] + Math.round(colW * 0.5),
              y: trunkY,
              text: String(plan.inputs.ragMode) === 'byo-vector-external' ? 'RAG · Allowlist' : 'Public Web',
            },
          }
        : {};

    if (pos['gateway-out'] && pos.compute) {
      const gw = pos['gateway-out'];
      const cmpMidY = midYOf(pos.compute);
      const gwMidY = midYOf(gw);
      if (v.inGcp) {
        const laneY = gw.y - 47;
        const dropSp = (pos.compute.col ?? 0) === 0 ? leftSpineX : aisle12X;
        const cmpStartX = (pos.compute.col ?? 0) === 0 ? pos.compute.x : pos.compute.x + pos.compute.w;
        wires.push(
          connector(`M ${cmpStartX} ${cmpMidY} L ${dropSp} ${cmpMidY} L ${dropSp} ${laneY} L ${gw.x + 56} ${laneY} L ${gw.x + 56} ${gw.y - 2}`, plan.pillars.tools.verdict === 'defer' ? 'control' : 'flow', ['compute', 'gateway-out'], {
            step: { x: dropSp, y: Math.round((cmpMidY + laneY) / 2), n: 4 },
          }),
        );
      } else {
        wires.push(
          connector(`M ${pos.compute.x + pos.compute.w} ${cmpMidY} L ${clientBridgeX} ${cmpMidY} L ${clientBridgeX} ${gwMidY} L ${gw.x - 2} ${gwMidY}`, plan.pillars.tools.verdict === 'defer' ? 'control' : 'flow', ['compute', 'gateway-out'], {
            step: { x: clientBridgeX, y: gwMidY, n: 4 },
          }),
        );
      }
      if (pos['sandbox-exec']) {
        const sb = pos['sandbox-exec'];
        if ((sb.col ?? 0) === 0 && (pos.compute.col ?? 0) === 0 && Math.abs(gw.y - sb.y) > 10 && sb.y > gw.y) {
          const gwDropX = gw.x + 56;
          const gwLaneY = gw.y + gw.h + 24;
          const sbBotLane = sb.y + sb.h + 47;
          const sbBotEntry = sb.x + sb.w - 16;
          wires.push(
            connector(`M ${gwDropX} ${gw.y + gw.h} L ${gwDropX} ${gwLaneY} L ${aisle01X} ${gwLaneY} L ${aisle01X} ${sbBotLane} L ${sbBotEntry} ${sbBotLane} L ${sbBotEntry} ${sb.y + sb.h + 2}`, 'control', ['gateway-out', 'sandbox-exec']),
          );
        } else {
          linkReg('gateway-out', 'sandbox-exec', 'control', ['gateway-out', 'sandbox-exec']);
        }
      }
      if (v.apigeeExtProcCard && pos['apigee-edge']) {
        const ap = pos['apigee-edge'];
        if ((ap.col ?? 0) === 0 && (ap.row ?? 0) > (gw.row ?? 0) && pos['sandbox-exec']) {
          const apRightX = rightGutterX - 10;
          const gwOutX = gw.x + gw.w - 14;
          const gwTurnY = gw.y + gw.h + 47;
          const apMidY = midYOf(ap);
          wires.push(
            connector(`M ${gwOutX} ${gw.y + gw.h + 2} L ${gwOutX} ${gwTurnY} L ${apRightX} ${gwTurnY} L ${apRightX} ${apMidY} L ${ap.x + ap.w + 2} ${apMidY}`, 'control', ['gateway-out', 'apigee-edge'], {
              pill: { x: colX[1] + Math.round(colW * 0.5), y: apMidY, text: 'Policy Verdict' },
              bidirectional: true,
            }),
          );
        } else if (Math.abs(gw.y - ap.y) <= 10) {
          const goAbove = (gw.row ?? 0) > 0;
          const apLaneY = goAbove ? Math.min(gw.y, ap.y) - 47 : Math.max(gw.y + gw.h, ap.y + ap.h) + 47;
          const startY = goAbove ? gw.y - 2 : gw.y + gw.h + 2;
          const endY = goAbove ? ap.y - 2 : ap.y + ap.h + 2;
          wires.push(
            connector(`M ${gw.x + Math.round(gw.w * 0.6)} ${startY} L ${gw.x + Math.round(gw.w * 0.6)} ${apLaneY} L ${ap.x + 84} ${apLaneY} L ${ap.x + 84} ${endY}`, 'control', ['gateway-out', 'apigee-edge'], {
              pill: { x: ap.x + Math.round(ap.w * 0.52), y: apLaneY, text: 'Policy Verdict' },
              bidirectional: true,
            }),
          );
        } else {
          linkReg('gateway-out', 'apigee-edge', 'control', ['gateway-out', 'apigee-edge'], {
            bidirectional: true,
            pill: { text: 'Policy Verdict' },
          });
        }
      }
      if (v.apigeeInPathCard && pos['apigee-edge']) {
        const ap = pos['apigee-edge'];
        if ((ap.col ?? 0) === 0 && (ap.row ?? 0) > (gw.row ?? 0) && pos['sandbox-exec']) {
          const apRightX = rightGutterX - 10;
          const gwOutX = gw.x + gw.w - 14;
          const gwTurnY = gw.y + gw.h + 47;
          const apMidY = midYOf(ap);
          wires.push(
            connector(`M ${gwOutX} ${gw.y + gw.h} L ${gwOutX} ${gwTurnY} L ${apRightX} ${gwTurnY} L ${apRightX} ${apMidY} L ${ap.x + ap.w + 2} ${apMidY}`, 'flow', ['gateway-out', 'apigee-edge'], {
              pill: { x: colX[1] + Math.round(colW * 0.5), y: apMidY, text: 'Only Apigee URL' },
            }),
          );
        } else if (Math.abs(gw.y - ap.y) <= 10) {
          const goAbove = (gw.row ?? 0) > 0;
          const apLaneY = goAbove ? Math.min(gw.y, ap.y) - 47 : Math.max(gw.y + gw.h, ap.y + ap.h) + 47;
          const startY = goAbove ? gw.y : gw.y + gw.h;
          const endY = goAbove ? ap.y - 2 : ap.y + ap.h + 2;
          wires.push(
            connector(`M ${gw.x + Math.round(gw.w * 0.6)} ${startY} L ${gw.x + Math.round(gw.w * 0.6)} ${apLaneY} L ${ap.x + 48} ${apLaneY} L ${ap.x + 48} ${endY}`, 'flow', ['gateway-out', 'apigee-edge'], {
              pill: { x: ap.x + Math.round(ap.w * 0.52), y: apLaneY, text: 'Only Apigee URL' },
            }),
          );
        } else {
          linkReg('gateway-out', 'apigee-edge', 'flow', ['gateway-out', 'apigee-edge'], {
            pill: { text: 'Only Apigee URL' },
          });
        }
      }
      if (singleIngressMediate && pos['apigee-edge']) {
        const ap = pos['apigee-edge'];
        const gwRetY = srIngRetY;
        const edgeRetY = edgeY + edgeH + 31;
        const apRetX = ap.x + Math.round(ap.w * 0.72);
        const gwBottomRow = gw.y + gw.h + 50 >= regBottom;
        const gwBotCol1Side = gwBottomRow && (gw.col ?? 0) === 1;
        const gwRetD = gwBotCol1Side
          ? `M ${gw.x + gw.w} ${gw.y + 30} L ${egressReturnX} ${gw.y + 30} L ${egressReturnX} ${edgeRetY} L ${apRetX} ${edgeRetY} L ${apRetX} ${ap.y + ap.h + 2}`
          : gwBottomRow
            ? `M ${gw.x + Math.round(gw.w * 0.6)} ${gw.y + gw.h} L ${gw.x + Math.round(gw.w * 0.6)} ${gwRetY} L ${egressReturnX} ${gwRetY} L ${egressReturnX} ${edgeRetY} L ${apRetX} ${edgeRetY} L ${apRetX} ${ap.y + ap.h + 2}`
            : (gw.col ?? 0) === 1
              ? `M ${gw.x + 56} ${gw.y + gw.h} L ${gw.x + 56} ${gw.y + gw.h + 24} L ${egressReturnX} ${gw.y + gw.h + 24} L ${egressReturnX} ${edgeRetY} L ${apRetX} ${edgeRetY} L ${apRetX} ${ap.y + ap.h + 2}`
              : `M ${gw.x} ${midYOf(gw)} L ${leftSpineX} ${midYOf(gw)} L ${leftSpineX} ${gwRetY} L ${egressReturnX} ${gwRetY} L ${egressReturnX} ${edgeRetY} L ${apRetX} ${edgeRetY} L ${apRetX} ${ap.y + ap.h + 2}`;
        const onlyApPillY = !gwBotCol1Side && (gwBottomRow || (gw.col ?? 0) === 0) ? gwRetY : edgeRetY;
        const onlyApPillX = !gwBotCol1Side && (gwBottomRow || (gw.col ?? 0) === 0) ? colX[1] + Math.round(colW * 0.5) : Math.round((egressReturnX + apRetX) / 2);
        wires.push(
          connector(gwRetD, 'flow', ['gateway-out', 'apigee-edge'], {
            pill: { x: onlyApPillX, y: onlyApPillY, text: 'Only Apigee URL' },
          }),
        );
      }
      directOutTargets.forEach((target, idx) => {
        const isLastRow = gw.y + gw.h + 50 >= regBottom;
        const dropSp = (gw.col ?? 0) === 0 ? leftSpineX : rightGutterX;
        const exitX = (gw.col ?? 0) === 0 ? gw.x : gw.x + gw.w;
        const gwBottomX = (gw.col ?? 0) === 1 && v.hasHashiCorpVault ? gw.x + 28 : gw.x + 108;
        const pathStr = isLastRow
          ? `M ${gwBottomX} ${gw.y + gw.h} L ${gwBottomX} ${trunkY} L ${rightGutterX} ${trunkY} L ${rightGutterX} ${target.yMid} L ${z3.cardX - 2} ${target.yMid}`
          : `M ${exitX} ${midYOf(gw)} L ${dropSp} ${midYOf(gw)} L ${dropSp} ${trunkY} L ${rightGutterX} ${trunkY} L ${rightGutterX} ${target.yMid} L ${z3.cardX - 2} ${target.yMid}`;
        wires.push(
          connector(pathStr, 'flow', ['gateway-out', ...(pos.catalog ? [/** @type {ComponentId} */ ('catalog')] : []), target.nodeId], {
            ...drawRagOrDirectPill(target),
            ...(apMedTargetList.length === 0 && idx === directOutTargets.length - 1 ? { step: { x: destBadgeX, y: trunkY, n: 5 } } : {}),
          }),
        );
      });
    } else if (pos.compute) {
      const sourceNode = v.apigeeAtIngress && pos['apigee-edge'] ? 'apigee-edge' : 'compute';
      const dropX = v.inGcp ? aisle01X : leftSpineX;
      const wireKind = v.apigeeAtIngress ? 'flow' : 'gap';
      const startX = pos.compute.x + pos.compute.w;
      const startY = midYOf(pos.compute);
      if (v.apigeeInPathCard && pos['apigee-edge']) {
        const ap = pos['apigee-edge'];
        const goAbove = (ap.row ?? 0) > 0;
        const apLaneY = goAbove ? ap.y - 47 : ap.y + ap.h + 47;
        const apEndY = goAbove ? ap.y - 2 : ap.y + ap.h + 2;
        wires.push(
          connector(`M ${startX} ${startY} L ${dropX} ${startY} L ${dropX} ${apLaneY} L ${ap.x + 48} ${apLaneY} L ${ap.x + 48} ${apEndY}`, 'flow', ['compute', 'apigee-edge'], {
            pill: { x: Math.round((dropX + ap.x + 48) / 2), y: apLaneY, text: 'Only Apigee URL' },
            step: { x: dropX, y: midYOf(ap), n: 4 },
          }),
        );
      } else if (singleIngressMediate && pos['apigee-edge']) {
        const ap = pos['apigee-edge'];
        const gwRetY = srIngRetY;
        const edgeRetY = edgeY + edgeH + 31;
        const apRetX = ap.x + Math.round(ap.w * 0.72);
        wires.push(
          connector(`M ${startX} ${startY} L ${dropX} ${startY} L ${dropX} ${gwRetY} L ${egressReturnX} ${gwRetY} L ${egressReturnX} ${edgeRetY} L ${apRetX} ${edgeRetY} L ${apRetX} ${ap.y + ap.h + 2}`, 'flow', ['compute', 'apigee-edge'], {
            pill: { x: colX[1] + Math.round(colW * 0.5), y: gwRetY, text: 'Only Apigee URL' },
            step: { x: dropX, y: rowCY > 0 ? rowCY + 44 : rowBY + 44, n: 4 },
          }),
        );
      }
      directOutTargets.forEach((target, idx) => {
        const useNoGwLane = !v.apigeeAtIngress && !v.apigeeInPathCard && target.nodeId === 'model-endpoint';
        const laneY = useNoGwLane ? noGwTrunkY : trunkY;
        const laneRightX = useNoGwLane ? rightGutterX - 3 : rightGutterX;
        const pillMeta = useNoGwLane
          ? { pill: { x: colX[1] + Math.round(colW * 0.5), y: noGwTrunkY, text: 'No Egress GW' } }
          : drawRagOrDirectPill(target);
        wires.push(
          connector(`M ${startX} ${startY} L ${dropX} ${startY} L ${dropX} ${laneY} L ${laneRightX} ${laneY} L ${laneRightX} ${target.yMid} L ${z3.cardX - 2} ${target.yMid}`, wireKind, [sourceNode, target.nodeId], {
            ...pillMeta,
            ...(apMedTargetList.length === 0 && idx === directOutTargets.length - 1 ? { step: { x: destBadgeX, y: trunkY, n: 5 } } : {}),
          }),
        );
      });
    }

    if (v.apigeeInPathCard && pos['apigee-edge']) {
      const ap = pos['apigee-edge'];
      const apDropX = (ap.col ?? 0) === 1 ? ap.x + 20 : ap.x + ap.w - 28;
      apMedTargetList.forEach((target, idx) => {
        wires.push(
          connector(`M ${apDropX} ${ap.y + ap.h} L ${apDropX} ${apMedDropYSr} L ${apigeeOutX} ${apMedDropYSr} L ${apigeeOutX} ${target.yMid} L ${z3.cardX - 2} ${target.yMid}`, 'flow', ['apigee-edge', target.nodeId], {
            ...(idx === 0
              ? {
                  pill: { x: ap.x + Math.round(ap.w * 0.48), y: apMedDropYSr, text: 'Mediated Auth' },
                  step: { x: destBadgeX, y: apMedDropYSr, n: 5 },
                }
              : {}),
          }),
        );
      });
    } else if (singleIngressMediate && pos['apigee-edge']) {
      const ap = pos['apigee-edge'];
      const apOutStartX = ap.x + ap.w - 14;
      const apOutLaneY = edgeY + edgeH + 56;
      apMedTargetList.forEach((target, idx) => {
        wires.push(
          connector(`M ${apOutStartX} ${ap.y + ap.h} L ${apOutStartX} ${apOutLaneY} L ${apIngOutX} ${apOutLaneY} L ${apIngOutX} ${target.yMid} L ${z3.cardX - 2} ${target.yMid}`, 'flow', ['apigee-edge', target.nodeId], {
            ...(idx === 0
              ? {
                  pill: { x: colX[1] + Math.round(colW * 0.5), y: apOutLaneY, text: 'Mediated Auth' },
                  step: { x: destBadgeX, y: apOutLaneY, n: 5 },
                }
              : {}),
          }),
        );
      });
    }

    // Security & Governance upward wires
    if (govH > 0) {
      const govWireY = govY - 26;
      if (pos['access-uap'] && pos['gateway-out']) {
        const uapBox = pos['access-uap'];
        const gwBox = pos['gateway-out'];
        const sameCol = (uapBox.col ?? 0) === (gwBox.col ?? 0);
        const safeUapX = resolveSrTop(govBandMeta, uapBox, uapBox.x + Math.round(uapBox.w * 0.80));
        if (gwBox.y + gwBox.h + 50 >= govY) {
          const gwTargetX = sameCol ? gwBox.x + gwBox.w - 26 : gwBox.x + 48;
          if (safeUapX !== null) {
            const uapCx = safeUapX;
            const gpX = sameCol
              ? Math.round((uapCx + gwTargetX) / 2)
              : Math.max(uapCx + 68, Math.min(uapBox.x + uapBox.w - 10, Math.round((uapCx + Math.min(gwTargetX, uapBox.x + uapBox.w)) / 2)));
            wires.push(
              connector(`M ${uapCx} ${uapBox.y} L ${uapCx} ${govWireY} L ${gwTargetX} ${govWireY} L ${gwTargetX} ${gwBox.y + gwBox.h + 2}`, 'control', ['access-uap', 'gateway-out'], {
                pill: { x: gpX, y: govWireY, text: 'Global Policy' },
              }),
            );
          } else {
            const uSideSp = (uapBox.col ?? 0) === 0 ? leftSpineX : rightSpineSideX;
            const uSideX = (uapBox.col ?? 0) === 0 ? uapBox.x : uapBox.x + uapBox.w;
            const gpX = Math.round((uSideSp + gwTargetX) / 2);
            wires.push(
              connector(`M ${uSideX} ${uapBox.y + 28} L ${uSideSp} ${uapBox.y + 28} L ${uSideSp} ${govWireY} L ${gwTargetX} ${govWireY} L ${gwTargetX} ${gwBox.y + gwBox.h + 2}`, 'control', ['access-uap', 'gateway-out'], {
                pill: { x: gpX, y: govWireY, text: 'Global Policy' },
              }),
            );
          }
        } else {
          const spX = (gwBox.col ?? 0) === 0 ? leftSpineX : aisle12X;
          if (safeUapX !== null) {
            const uapCx = safeUapX;
            const gpX = (gwBox.col ?? 0) === 0
              ? Math.round((uapCx + spX) / 2)
              : Math.min(spX - 72, Math.max(uapCx + 70, uapBox.x + Math.round(uapBox.w * 0.65)));
            wires.push(
              connector(`M ${uapCx} ${uapBox.y} L ${uapCx} ${govWireY} L ${spX} ${govWireY} L ${spX} ${gwBox.y + gwBox.h + 47} L ${gwBox.x + 54} ${gwBox.y + gwBox.h + 47} L ${gwBox.x + 54} ${gwBox.y + gwBox.h + 2}`, 'control', ['access-uap', 'gateway-out'], {
                pill: { x: gpX, y: govWireY, text: 'Global Policy' },
              }),
            );
          } else {
            const uSideSp = (uapBox.col ?? 0) === 0 ? leftSpineX : rightSpineSideX;
            const uSideX = (uapBox.col ?? 0) === 0 ? uapBox.x : uapBox.x + uapBox.w;
            if (uSideSp === spX) {
              const gwT = gwBox.x + gwBox.w - 30;
              wires.push(
                connector(`M ${uSideX} ${uapBox.y + 28} L ${spX} ${uapBox.y + 28} L ${spX} ${govWireY} L ${aisle01X} ${govWireY} L ${aisle01X} ${gwBox.y + gwBox.h + 47} L ${gwT} ${gwBox.y + gwBox.h + 47} L ${gwT} ${gwBox.y + gwBox.h + 2}`, 'control', ['access-uap', 'gateway-out'], {
                  pill: { x: colX[0] + Math.round(colW * 0.5), y: govWireY, text: 'Global Policy' },
                }),
              );
            } else {
              wires.push(
                connector(`M ${uSideX} ${uapBox.y + 28} L ${uSideSp} ${uapBox.y + 28} L ${uSideSp} ${govWireY} L ${spX} ${govWireY} L ${spX} ${gwBox.y + gwBox.h + 47} L ${gwBox.x + 54} ${gwBox.y + gwBox.h + 47} L ${gwBox.x + 54} ${gwBox.y + gwBox.h + 2}`, 'control', ['access-uap', 'gateway-out'], {
                  pill: { x: colX[0] + Math.round(colW * 0.5), y: govWireY, text: 'Global Policy' },
                }),
              );
            }
          }
        }
      }
      if (pos.catalog) {
        const catBox = pos.catalog;
        const apCatalogDual = v.apigeeInPathCard && Boolean(pos['apigee-edge']) && !pos['auth-manager'] && Boolean(pos['gateway-out']);
        const prefCatX = apCatalogDual ? Math.round(catBox.x + catBox.w * 0.35) : Math.round(catBox.x + catBox.w / 2);
        const safeCatX = resolveSrTop(govBandMeta, catBox, prefCatX);
        const catCx = safeCatX ?? prefCatX;
        const catUseSide = safeCatX === null;
        const catSideSp = (catBox.col ?? 0) === 0 ? leftSpineX : rightSpineSideX;
        const catSideEndX = (catBox.col ?? 0) === 0 ? catBox.x - 2 : catBox.x + catBox.w + 2;
        const catSideEndY = midYOf(catBox);
        const catTail = (/** @type {number} */ laneY, /** @type {number} */ topX = catCx) =>
          catUseSide
            ? `L ${catSideSp} ${laneY} L ${catSideSp} ${catSideEndY} L ${catSideEndX} ${catSideEndY}`
            : `L ${topX} ${laneY} L ${topX} ${catBox.y - 2}`;
        const catLaneY = catBox.row === 1 ? catBox.y - 47 : govY - 48;
        if (pos['auth-manager']) {
          const am = pos['auth-manager'];
          const spX = (am.col ?? 0) === 0 ? leftSpineX : aisle12X;
          const amDropX = (am.col ?? 0) === 1 ? am.x + am.w - 24 : am.x + 48;
          const amBotLane = am.y + am.h + 47 < catLaneY ? am.y + am.h + 47 : catLaneY;
          const abPillX = catUseSide ? colX[0] + Math.round(colW * 0.5) : catCx;
          wires.push(
            connector(`M ${amDropX} ${am.y + am.h + 2} L ${amDropX} ${amBotLane} L ${spX} ${amBotLane} L ${spX} ${catLaneY} ${catTail(catLaneY)}`, 'control', ['auth-manager', 'catalog'], {
              pill: { x: abPillX, y: catLaneY, text: 'Auth Bind' },
              bidirectional: true,
            }),
          );
        } else if (pos['gateway-out']) {
          const gw = pos['gateway-out'];
          const gwCatLaneY = catBox.row === 1 ? catBox.y - 47 : govY - 48;
          const sameGap = gw.y + gw.h + 50 >= govY && gwCatLaneY <= govWireY;
          const gwCol = gw.col ?? 0;
          const dropSp = gwCol === 0 ? leftSpineX : aisle12X;
          const safeVertX = sameGap && (gw.col ?? 0) === (catBox.col ?? 0)
            ? resolveSrTop(govBandMeta, catBox, catBox.x + Math.round(catBox.w * 0.72))
            : null;
          if (safeVertX !== null) {
            wires.push(
              connector(`M ${safeVertX} ${gw.y + gw.h + 2} L ${safeVertX} ${catBox.y - 2}`, 'control', ['gateway-out', 'catalog'], {
                pill: { x: safeVertX, y: Math.round((gw.y + gw.h + catBox.y) / 2), text: 'Tool Policy' },
                bidirectional: true,
              }),
            );
          } else {
            const catEndX = catUseSide
              ? catSideSp
              : dropSp > catBox.x + catBox.w
                ? (resolveSrTop(govBandMeta, catBox, catBox.x + 28) ?? catCx)
                : (catBox.col ?? 0) > gwCol || dropSp < catBox.x
                  ? (resolveSrTop(govBandMeta, catBox, catBox.x + catBox.w - 30) ?? catCx)
                  : catCx;
            const catD = sameGap
              ? `M ${gw.x + Math.min(156, gw.w - 30)} ${gw.y + gw.h + 2} L ${gw.x + Math.min(156, gw.w - 30)} ${gwCatLaneY} ${catTail(gwCatLaneY, catEndX)}`
              : `M ${gw.x + 56} ${gw.y + gw.h + 2} L ${gw.x + 56} ${gw.y + gw.h + 47} L ${dropSp} ${gw.y + gw.h + 47} L ${dropSp} ${gwCatLaneY} ${catTail(gwCatLaneY, catEndX)}`;
            const toolPillX = catUseSide
              ? (sameGap && catBox.col === 1 ? catEndX : colX[0] + Math.round(colW * 0.5))
              : sameGap
                ? Math.round((gw.x + Math.min(156, gw.w - 30) + catEndX) / 2)
                : (catBox.col ?? 0) > gwCol
                  ? Math.round((catBox.x + catEndX) / 2)
                  : Math.abs(catEndX - dropSp) >= 120
                    ? Math.round((dropSp + catEndX) / 2)
                    : catEndX;
            wires.push(
              connector(catD, 'control', ['gateway-out', 'catalog'], {
                pill: { x: toolPillX, y: gwCatLaneY, text: 'Tool Policy' },
                bidirectional: true,
              }),
            );
          }
        } else if (v.apigeeAtIngress && pos['apigee-edge']) {
          const ap = pos['apigee-edge'];
          const apCol = ap.col ?? 0;
          const apSpX = apCol === 0 ? leftSpineX : aisle12X;
          const tpX = catUseSide ? colX[0] + Math.round(colW * 0.5) : catCx;
          wires.push(
            connector(`M ${ap.x + 56} ${ap.y + ap.h + 2} L ${ap.x + 56} ${ap.y + ap.h + 47} L ${apSpX} ${ap.y + ap.h + 47} L ${apSpX} ${catLaneY} ${catTail(catLaneY)}`, 'control', ['apigee-edge', 'catalog'], {
              pill: { x: tpX, y: catLaneY, text: 'Tool Policy' },
              bidirectional: true,
            }),
          );
        } else if (pos.compute) {
          const trPillX = catUseSide ? colX[0] + Math.round(colW * 0.5) : catCx;
          wires.push(
            connector(`M ${pos.compute.x + pos.compute.w} ${midYOf(pos.compute)} L ${aisle12X} ${midYOf(pos.compute)} L ${aisle12X} ${catLaneY} ${catTail(catLaneY)}`, 'control', ['compute', 'catalog'], {
              pill: { x: trPillX, y: catLaneY, text: 'Tool Reg' },
            }),
          );
        }
        if (v.apigeeInPathCard && pos['apigee-edge']) {
          const ap = pos['apigee-edge'];
          const apSyncX = (ap.col ?? 0) === 1 ? ap.x + ap.w - 20 : ap.x + 20;
          const syncY = srApSyncY;
          const prefSyncX = apCatalogDual && (catBox.col ?? 0) === 1 && (ap.col ?? 0) === 1 ? catBox.x + 16 : catCx;
          const candSyncTop = resolveSrTop(govBandMeta, catBox, prefSyncX);
          if (candSyncTop !== null && (safeCatX === null || Math.abs(candSyncTop - safeCatX) >= 18 || !apCatalogDual)) {
            wires.push(
              connector(`M ${apSyncX} ${ap.y + ap.h + 2} L ${apSyncX} ${syncY} L ${candSyncTop} ${syncY} L ${candSyncTop} ${catBox.y - 2}`, 'control', ['apigee-edge', 'catalog'], {
                pill: { x: Math.round((apSyncX + candSyncTop) / 2), y: syncY, text: plan.inputs.allowPreview ? 'MCP Sync (Prev)' : 'Manual Reg' },
                bidirectional: true,
              }),
            );
          } else {
            const syncSideSp = (catBox.col ?? 0) === 0 ? leftSpineX : rightSpineSideX;
            const syncSideEndX = (catBox.col ?? 0) === 0 ? catBox.x - 2 : catBox.x + catBox.w + 2;
            const syncSideEndY = catUseSide ? catBox.y + Math.round(catBox.h * 0.76) : midYOf(catBox);
            wires.push(
              connector(`M ${apSyncX} ${ap.y + ap.h + 2} L ${apSyncX} ${syncY} L ${syncSideSp} ${syncY} L ${syncSideSp} ${syncSideEndY} L ${syncSideEndX} ${syncSideEndY}`, 'control', ['apigee-edge', 'catalog'], {
                pill: { x: colX[0] + Math.round(colW * 0.5), y: syncY, text: plan.inputs.allowPreview ? 'MCP Sync (Prev)' : 'Manual Reg' },
                bidirectional: true,
              }),
            );
          }
        }
      }
      if (pos['kms-ekm']) {
        const kmsBox = pos['kms-ekm'];
        const keyTag = plan.inputs.encryption === 'ekm' ? 'EKM' : 'CMEK';
        const prefKmsX = Math.round(kmsBox.x + kmsBox.w / 2);
        const safeKmsX = resolveSrTop(govBandMeta, kmsBox, prefKmsX);
        const kmsCx = safeKmsX ?? prefKmsX;
        const targetId = pos['secret-manager'] ? 'secret-manager' : pos['spanner-dr'] ? 'spanner-dr' : 'compute';
        const tBox = pos[targetId];
        if (tBox) {
          const kLaneY = kmsBox.row === 1 ? kmsBox.y - 47 : pos.catalog ? govY - 70 : govY - 48;
          const kStartSide = (kmsBox.col ?? 0) === 0 ? kmsBox.x : kmsBox.x + kmsBox.w;
          const kSideSp = (kmsBox.col ?? 0) === 0 ? leftSpineX : rightSpineSideX;
          if (targetId === 'compute' && !v.inGcp) {
            const startSeg = safeKmsX !== null
              ? `M ${kmsCx} ${kmsBox.y} L ${kmsCx} ${kLaneY}`
              : `M ${kStartSide} ${kmsBox.y + 28} L ${kSideSp} ${kmsBox.y + 28} L ${kSideSp} ${kLaneY}`;
            const kPillX = safeKmsX !== null ? kmsCx : Math.round((kSideSp + clientBridgeX) / 2);
            wires.push(
              connector(`${startSeg} L ${clientBridgeX} ${kLaneY} L ${clientBridgeX} ${tBox.y + tBox.h + 47} L ${tBox.x + 56} ${tBox.y + tBox.h + 47} L ${tBox.x + 56} ${tBox.y + tBox.h + 2}`, 'control', ['kms-ekm', targetId], {
                pill: { x: kPillX, y: kLaneY, text: keyTag },
              }),
            );
          } else {
            const sbBelowT = targetId === 'secret-manager' && Boolean(pos['sandbox-exec']) && (pos['sandbox-exec']?.row ?? -1) === (tBox.row ?? 0) + 1 && (tBox.col ?? 0) === 0;
            const spX = sbBelowT ? aisle01X : (tBox.col ?? 0) === 0 ? leftSpineX : aisle12X;
            const tBotY = tBox.y + tBox.h + (sbBelowT ? 70 : 47);
            const tEntryX = sbBelowT ? tBox.x + tBox.w - 18 : safeKmsX === null && spX === kSideSp ? tBox.x + tBox.w - 30 : tBox.x + 56;
            if (safeKmsX !== null) {
              wires.push(
                connector(`M ${kmsCx} ${kmsBox.y} L ${kmsCx} ${kLaneY} L ${spX} ${kLaneY} L ${spX} ${tBotY} L ${tEntryX} ${tBotY} L ${tEntryX} ${tBox.y + tBox.h + 2}`, 'control', ['kms-ekm', targetId], {
                  pill: { x: kmsCx, y: kLaneY, text: keyTag },
                }),
              );
            } else if (spX === kSideSp) {
              wires.push(
                connector(`M ${kStartSide} ${kmsBox.y + 28} L ${spX} ${kmsBox.y + 28} L ${spX} ${tBotY} L ${tEntryX} ${tBotY} L ${tEntryX} ${tBox.y + tBox.h + 2}`, 'control', ['kms-ekm', targetId], {
                  pill: { x: Math.round((spX + tEntryX) / 2), y: tBotY, text: keyTag },
                }),
              );
            } else {
              wires.push(
                connector(`M ${kStartSide} ${kmsBox.y + 28} L ${kSideSp} ${kmsBox.y + 28} L ${kSideSp} ${kLaneY} L ${spX} ${kLaneY} L ${spX} ${tBotY} L ${tEntryX} ${tBotY} L ${tEntryX} ${tBox.y + tBox.h + 2}`, 'control', ['kms-ekm', targetId], {
                  pill: { x: Math.round((kSideSp + spX) / 2), y: kLaneY, text: keyTag },
                }),
              );
            }
          }
        }
        if (v.hasExternalCustodyEkm && z3Out.ekmMidY !== null) {
          const kmsOutX = kmsBox.x + kmsBox.w - 24;
          const govExitY = govY + govH + 26;
          const ekmGutterX = gcpX + gcpW + 10;
          wires.push(
            connector(`M ${kmsOutX} ${kmsBox.y + kmsBox.h} L ${kmsOutX} ${govExitY} L ${ekmGutterX} ${govExitY} L ${ekmGutterX} ${z3Out.ekmMidY} L ${z3.cardX - 2} ${z3Out.ekmMidY}`, 'control', ['kms-ekm', 'ekm-custody'], {
              pill: { x: colX[1] + Math.round(colW * 0.5), y: govExitY, text: 'EKM TLS' },
            }),
          );
        }
      }
    }

    // Observability Bar wires (`>= 28px` shafts & pills strictly inside container bands, `obsBottom <= 12px` pad)
    const traceBox = pos['cloud-trace-log'];
    if (traceBox) {
      const trCx = Math.round(traceBox.x + traceBox.w / 2);
      const obsWireLower = obsY - 26;
      const obsWireUpper = obsY - 52;
      const otlpStartX = leftSpineX;
      const otlpStartY = pos.compute ? pos.compute.y + pos.compute.h - 18 : rowAY + 40;
      const safeOtlpX = resolveSrTop(obsBandMeta, traceBox, traceBox.x + 36);
      if (safeOtlpX !== null) {
        wires.push(
          connector(`M ${otlpStartX} ${otlpStartY} L ${otlpStartX} ${obsWireLower} L ${safeOtlpX} ${obsWireLower} L ${safeOtlpX} ${traceBox.y - 2}`, 'control', ['compute', 'cloud-trace-log'], {
            pill: { x: colX[0] + Math.round(colW * 0.45), y: obsWireLower, text: 'OTLP' },
            step: { x: leftSpineX, y: obsWireLower, n: 6 },
          }),
        );
      } else {
        wires.push(
          connector(`M ${otlpStartX} ${otlpStartY} L ${otlpStartX} ${obsWireLower} L ${rightSpineSideX} ${obsWireLower} L ${rightSpineSideX} ${traceBox.y + 22} L ${traceBox.x + traceBox.w + 2} ${traceBox.y + 22}`, 'control', ['compute', 'cloud-trace-log'], {
            pill: { x: colX[0] + Math.round(colW * 0.45), y: obsWireLower, text: 'OTLP' },
            step: { x: leftSpineX, y: obsWireLower, n: 6 },
          }),
        );
      }
      if (v.hasEvalEngine && pos['eval-engine']) {
        const evalBox = pos['eval-engine'];
        const evId = String(plan.pillars.eval.selectedOption.id);
        const isOnlineEval = plan.inputs.evalMode === 'online-offline' && evId !== 'eval-byo-oss';
        const isByoOss = evId === 'eval-byo-oss';
        const spanPillText = isOnlineEval ? 'Sampled Traces (~10m)' : isByoOss ? 'CI/CD Input' : 'Historical Traces';
        const laneMid = traceBox.y + traceBox.h + 32;
        const evEntryX = Math.round(evalBox.x + evalBox.w * 0.55);
        const trDropX = traceBox.x + 48;
        wires.push(
          connector(`M ${trDropX} ${traceBox.y + traceBox.h} L ${trDropX} ${laneMid} L ${evEntryX} ${laneMid} L ${evEntryX} ${evalBox.y - 2}`, 'control', ['cloud-trace-log', 'eval-engine'], {
            pill: { x: Math.round((trDropX + evEntryX) / 2), y: laneMid, text: spanPillText },
          }),
        );
        if (isOnlineEval) {
          const evScoreY = evalBox.y - 32;
          const prefScoreX = safeOtlpX !== null ? safeOtlpX + 26 : trCx + 18;
          const candScoreX = resolveSrTop(obsBandMeta, traceBox, prefScoreX);
          if (candScoreX !== null && (safeOtlpX === null || Math.abs(candScoreX - safeOtlpX) >= 18)) {
            wires.push(
              connector(`M ${Math.round(evalBox.x + evalBox.w * 0.35)} ${evalBox.y} L ${Math.round(evalBox.x + evalBox.w * 0.35)} ${evScoreY} L ${leftSpineX} ${evScoreY} L ${leftSpineX} ${obsWireUpper} L ${candScoreX} ${obsWireUpper} L ${candScoreX} ${traceBox.y - 2}`, 'control', ['eval-engine', 'cloud-trace-log'], {
                pill: { x: colX[0] + Math.round(colW * 0.45), y: evScoreY, text: 'Scores → Mon.' },
              }),
            );
          } else {
            const scRightSp = rightSpineSideX + 2;
            const scSideY = traceBox.y + 52;
            wires.push(
              connector(`M ${Math.round(evalBox.x + evalBox.w * 0.35)} ${evalBox.y} L ${Math.round(evalBox.x + evalBox.w * 0.35)} ${evScoreY} L ${leftSpineX} ${evScoreY} L ${leftSpineX} ${obsWireUpper} L ${scRightSp} ${obsWireUpper} L ${scRightSp} ${scSideY} L ${traceBox.x + traceBox.w + 2} ${scSideY}`, 'control', ['eval-engine', 'cloud-trace-log'], {
                pill: { x: colX[0] + Math.round(colW * 0.45), y: evScoreY, text: 'Scores → Mon.' },
              }),
            );
          }
        }
      }
      if (v.hasSiem && pos['log-router-pubsub'] && z3Out.siemMidY !== null) {
        const lrBox = pos['log-router-pubsub'];
        const lrCx = Math.round(lrBox.x + lrBox.w / 2);
        const hecStartX = (lrBox.col ?? 0) === 1 ? lrBox.x + Math.round(lrBox.w * 0.42) : lrBox.x + lrBox.w - 28;
        if (Math.abs(traceBox.y - lrBox.y) > 10) {
          const sinkDropX = traceBox.x + 36;
          const lrEntryX = lrBox.x + 36;
          const sinkLaneY = lrBox.y - 47;
          wires.push(
            connector(`M ${sinkDropX} ${traceBox.y + traceBox.h} L ${sinkDropX} ${sinkLaneY} L ${lrEntryX} ${sinkLaneY} L ${lrEntryX} ${lrBox.y - 2}`, 'control', ['cloud-trace-log', 'log-router-pubsub'], {
              pill: { x: Math.round((sinkDropX + lrEntryX) / 2), y: sinkLaneY, text: 'Log Sink' },
            }),
          );
        } else {
          const logSinkStartX = trCx + 10;
          const logSinkPillX = Math.round((logSinkStartX + lrCx) / 2);
          wires.push(
            connector(`M ${logSinkStartX} ${traceBox.y} L ${logSinkStartX} ${obsWireUpper} L ${lrCx} ${obsWireUpper} L ${lrCx} ${lrBox.y - 2}`, 'control', ['cloud-trace-log', 'log-router-pubsub'], {
              pill: { x: logSinkPillX, y: obsWireUpper, text: 'Log Sink' },
            }),
          );
        }
        const hecLaneY = Math.abs(traceBox.y - lrBox.y) > 10 ? lrBox.y - 24 : obsWireLower;
        const hecPillX = (lrBox.col ?? 0) === 1 ? Math.round((hecStartX + Math.min(siemGutterX, gcpX + gcpW - 14)) / 2) : hecStartX;
        wires.push(
          connector(`M ${hecStartX} ${lrBox.y} L ${hecStartX} ${hecLaneY} L ${siemGutterX} ${hecLaneY} L ${siemGutterX} ${z3Out.siemMidY} L ${z3.cardX - 2} ${z3Out.siemMidY}`, 'control', ['log-router-pubsub', 'external-siem'], {
            pill: { x: hecPillX, y: hecLaneY, text: 'HEC' },
          }),
        );
      }
    }

    wireGroups = wires;
    resolveWirePillPlacements(svg, wires);
    svg.append(...wires);

    const r = plan.resilience;
    const stack = `${fwShort} on ${hostLabel} (${plan.inputs.region})`;
    svg.append(
      drawFooterBar(footerY, `${stack} · ${plan.pillars.model.selectedOption.shortName} · ${CRITICALITY_SHORT[plan.inputs.criticality]} · ${r.rpoTarget}/${r.rtoTarget}`, false),
    );
  };

  /**
   * Multi-Region Enterprise Desktop View (`<= 1240px` wide across all topologies, `<= ~1150px` on Tier 1):
   * - Unified `2`-column Primary grid (`PRIMARY · <REGION>`) paired with a compact companion Standby column
   *   (`STANDBY · <SECREG>` with `24px` icon + product name only, aligned row-for-row with Primary).
   * - Full-`planeW` spanning shared bands (`GLOBAL EDGE`, `SHARED STATE`, `SECURITY & GOVERNANCE`, `OBSERVABILITY`)
   *   aligned to the same `2`-column grid (no shrink-wrapped stubs, no stretched single cards).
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
    const needsStandby = (/** @type {ComponentId} */ cid) => Boolean(plan.scopes?.[cid]?.needsStandbyCopy);
    const evOptId = String(plan.pillars.eval.selectedOption.id);
    const evIsRegional = v.hasEvalEngine && needsStandby('eval-engine') && evOptId !== 'eval-byo-oss';
    const traceIsRegional = needsStandby('cloud-trace-log');

    svg.setAttribute('data-export-title', `Google Cloud Multi-Region Reference Architecture · ${fwShort} on ${hostLabel} (${regionDesc})`);
    svg.setAttribute(
      'data-export-subtitle',
      `${CRITICALITY_SHORT[plan.inputs.criticality]} · ${isCustEng ? 'Engineered HA/DR' : v.inGcp ? 'Native HA/DR' : 'Hybrid HA/DR'} · Blueprint ${plan.resilience.rpoTarget}/${plan.resilience.rtoTarget} · Checked ${CHECKED_ON}`,
    );

    const clientW = v.inGcp ? (byoIdp ? 176 : 136) : 198;
    const extW = 200;
    const gcpX = v.inGcp ? (byoIdp ? 256 : 216) : 268;
    const corridorPad = 42;
    const rightCorridorPad = 10;
    const regPad = 6;
    const colW = v.inGcp ? (byoIdp ? 190 : 197) : 187;
    const colGap = 44;
    const priW = regPad * 2 + colW * 2 + colGap;
    const midGap = v.inGcp && !byoIdp ? 40 : 38;
    const standbyW = v.inGcp && !byoIdp ? 172 : 170;
    const planeW = priW + midGap + standbyW;
    const gcpW = planeW + corridorPad + rightCorridorPad;
    const destGap = 38;
    const zX = gcpX + gcpW + destGap;
    const zW = v.inGcp ? (byoIdp ? 242 : 262) : 236;

    const planeX = gcpX + corridorPad;
    const innerLeft = planeX + regPad;
    const innerSpanW = planeW - regPad * 2;
    const standbyX = planeX + priW + midGap;
    const sChipW = standbyW - regPad * 2;

    const boxes = edgeBoxes(plan);

    /** @type {ComponentId[]} */
    const mrRowA = [];
    if (v.apigeeAtIngress && !boxes.some((b) => b.id === 'apigee-edge')) mrRowA.push('apigee-edge');
    if (v.hasGatewayIn) mrRowA.push('gateway-in');
    if (v.hasModelArmor && needsStandby('model-armor')) mrRowA.push('model-armor');
    if (v.hasSemanticGov && needsStandby('semantic-gov')) mrRowA.push('semantic-gov');

    /** @type {ComponentId[]} */
    const sRowA = [];
    if (v.apigeeAtIngress && needsStandby('apigee-edge')) sRowA.push('apigee-edge');
    if (v.hasGatewayIn) sRowA.push('gateway-in');
    if (v.hasModelArmor && needsStandby('model-armor')) sRowA.push('model-armor');
    if (v.hasSemanticGov && needsStandby('semantic-gov')) sRowA.push('semantic-gov');

    const priHasSessions = v.hasSessions && needsStandby('sessions');
    const stdbyHasIdentity = needsStandby('identity');
    const stdbyHasSessions = v.hasSessions && needsStandby('sessions');

    /** @type {ComponentId[]} */
    const mrRowC = [];
    if (v.hasAuthManager && needsStandby('auth-manager')) mrRowC.push('auth-manager');
    if (v.hasSecretManager && needsStandby('secret-manager')) mrRowC.push('secret-manager');
    if (v.hasSpannerDr && needsStandby('spanner-dr')) mrRowC.push('spanner-dr');
    if (v.hasInVpcRag && needsStandby('rag-grounding')) mrRowC.push('rag-grounding');
    if (v.hasKmsEkm && needsStandby('kms-ekm')) mrRowC.push('kms-ekm');

    const apigeeInRowD = v.apigeeInPathCard || v.apigeeExtProcCard;
    /** @type {ComponentId[]} */
    const mrRowD = [];
    if (v.hasGatewayOut) mrRowD.push('gateway-out');
    if (plan.inputs.sandbox && needsStandby('sandbox-exec')) mrRowD.push('sandbox-exec');
    if (v.hasMemoryBank && needsStandby('memory-bank')) mrRowD.push('memory-bank');
    if (apigeeInRowD) mrRowD.push('apigee-edge');
    if (v.hasCatalog && needsStandby('catalog')) mrRowD.push('catalog');

    /** @type {ComponentId[]} */
    const mrRowE = [];
    if (traceIsRegional) mrRowE.push('cloud-trace-log');
    if (evIsRegional) mrRowE.push('eval-engine');

    // Band 2: Shared State, Memory & Grounding (`!needsStandbyCopy` or Tier 1 DR)
    /** @type {ComponentId[]} */
    const sharedStateIds = [];
    if (v.hasSpannerDr && !needsStandby('spanner-dr')) sharedStateIds.push('spanner-dr');
    if (v.hasSessions && !needsStandby('sessions')) sharedStateIds.push('sessions');
    if (v.hasMemoryBank && !needsStandby('memory-bank')) sharedStateIds.push('memory-bank');
    if (v.hasInVpcRag && !needsStandby('rag-grounding')) sharedStateIds.push('rag-grounding');
    if (plan.inputs.sandbox && !needsStandby('sandbox-exec')) sharedStateIds.push('sandbox-exec');

    // Band 3: Shared Security, Governance & Encryption
    /** @type {ComponentId[]} */
    const govIds = [];
    if (v.hasAccessUap) govIds.push('access-uap');
    if (v.hasCatalog && !needsStandby('catalog')) govIds.push('catalog');
    if (v.hasAuthManager && !needsStandby('auth-manager')) govIds.push('auth-manager');
    if (v.hasSecretManager && !needsStandby('secret-manager')) govIds.push('secret-manager');
    if (v.hasModelArmor && !needsStandby('model-armor')) govIds.push('model-armor');
    if (v.hasKmsEkm && !needsStandby('kms-ekm')) govIds.push('kms-ekm');

    // Band 4: Shared Observability, Audit & Evaluation
    /** @type {ComponentId[]} */
    const obsIds = [];
    if (!traceIsRegional) obsIds.push('cloud-trace-log');
    if (v.hasEvalEngine && !evIsRegional) obsIds.push('eval-engine');
    if (v.hasSiem) obsIds.push('log-router-pubsub');

    // Build unified 2-column Primary + companion Standby rows (consolidated so empty slots <= 1!)
    const standbyCopySet = new Set([
      ...sRowA,
      ...(v.inGcp ? ['compute'] : []),
      ...(stdbyHasIdentity ? ['identity'] : []),
      ...(stdbyHasSessions ? ['sessions'] : []),
      ...mrRowC,
      ...mrRowD,
      ...mrRowE,
    ]);
    const unmappedStandbyA = sRowA.filter((c) => !mrRowA.includes(c));
    /** @type {ComponentId[]} */
    let leadPri = [...mrRowA];
    if (v.inGcp) {
      if (mrRowA.length === 1 && mrRowA[0] === 'model-armor') {
        leadPri = ['compute', 'model-armor'];
      } else {
        leadPri.push('compute');
      }
    }
    const preKmsTail = /** @type {ComponentId[]} */ ([
      'identity',
      ...(priHasSessions ? ['sessions'] : []),
      ...mrRowC,
    ]);
    const preTotal = leadPri.length + preKmsTail.length;
    const reorderKmsWithGw = preTotal % 2 === 1 && preKmsTail.includes('kms-ekm') && mrRowD[0] === 'gateway-out';
    /** @type {ComponentId[]} */
    const orderedPriIds = reorderKmsWithGw
      ? [...leadPri, ...preKmsTail.filter((c) => c !== 'kms-ekm'), 'gateway-out', 'kms-ekm', ...mrRowD.slice(1), ...mrRowE]
      : [...leadPri, ...preKmsTail, ...mrRowD, ...mrRowE];
    /** @type {{ pri: ComponentId[], std: ComponentId[], group: 'a' | 'b' | 'post' }[]} */
    const regRowDefs = chunk2(orderedPriIds).map((pri, idx) => {
      let std = pri.filter((c) => standbyCopySet.has(c));
      if (idx === 0) {
        if (unmappedStandbyA.length > 0) std.unshift(...unmappedStandbyA);
        std = [...std.filter((c) => sRowA.includes(c)), ...std.filter((c) => !sRowA.includes(c))];
      }
      const group = pri.includes('compute') || pri.includes('identity') ? 'b' : idx === 0 && mrRowA.length > 0 ? 'a' : 'post';
      return { pri, std, group };
    });

    const standbyChipMinH = (/** @type {ComponentId} */ cid) => measureStandbyChip(standbyProductLabel(cid, plan), sChipW).h;

    const rowGap = 94;
    let curY = 40;

    // Band 1 layout: shrink-wrapped width, strictly 1- or 2-col matching Primary colW/colGap (>= 28px shafts!)
    const edgeY = curY;
    const edgeRowGap = 94;
    const edgeCols = boxes.length === 1 ? 1 : 2;
    const edgeUnitGap = colGap;
    const edgeUnitW = colW;
    const edgeTitle = 'GLOBAL EDGE & ROUTING';
    const edgeTag = boxes.length > 0 ? bandScopeTag(boxes.map((b) => b.id), plan) : '';
    const naturalEdgeW = regPad * 2 + edgeCols * edgeUnitW + (edgeCols - 1) * edgeUnitGap;
    const edgeW =
      boxes.length > 0
        ? edgeCols === 1
          ? Math.min(planeW, Math.max(naturalEdgeW, containerHeaderLayout(planeW, edgeTitle, edgeTag, true).minSingleW))
          : naturalEdgeW
        : planeW;
    const edgeHdr = boxes.length > 0 ? containerHeaderLayout(edgeW, edgeTitle, edgeTag, true) : { hdrH: 26 };
    /** @param {ReturnType<typeof edgeBoxes>[number]} b */
    const resolveEdgeBoxMetrics = (b) => {
      const blocked = isNodeUnavailable(b.id, plan) || plan.scopes?.[b.id]?.available === false || plan.cardFacts?.[b.id]?.available === false;
      const pillLabel = blocked ? 'Blocked' : b.stageBadge || b.pill || '';
      const pw = pillLabel ? Math.round(pillLabel.length * 7.6 + 14) : 0;
      const titleDotAvail = Math.max(40, edgeUnitW - 71);
      const titleWithBadgeAvail = pillLabel ? Math.max(0, edgeUnitW - pw - 65) : titleDotAvail;
      const badgeMovesDown = Boolean(pillLabel) && measureSvgTitleWidth(b.role) > titleWithBadgeAvail;
      const roleAvail = badgeMovesDown || !pillLabel ? titleDotAvail : titleWithBadgeAvail;
      const roleLines = measureSvgTitleWidth(b.role) <= roleAvail ? [b.role] : wrapLines(b.role, Math.max(8, Math.floor(roleAvail / 8.0)), 2);
      const extraRoleH = Math.max(0, roleLines.length - 1) * 16;
      const tw = edgeUnitW - 57;
      const nameLines = wrapLinesByWidth(b.name, tw, measureSvgProdWidth, 2);
      const subStr = compactMrSub(b.id, plan, b.sub);
      const subLines = subStr ? wrapLinesByWidth(subStr, edgeUnitW - 57, measureSvgSubWidth, 2) : [];
      const baseH =
        (nameLines.length > 1
          ? subLines.length > 1
            ? 120
            : 102
          : subLines.length > 1
            ? 100
            : 82) +
        extraRoleH +
        Math.max(0, subLines.length - 2) * 19;
      const h = baseH + (badgeMovesDown ? 24 : 0);
      return { blocked, pillLabel, pw, badgeMovesDown, roleLines, extraRoleH, nameLines, subLines, h };
    };
    const collapsedEdgeSub = v.geOnRuntime
      ? 'Gemini Enterprise invokes Agent Runtime directly across both regions'
      : 'Upgrade past Tier 3 to add Cloud Armor, Ingress Gateway, and Model Armor';
    const collapsedEdgeLines = wrapLinesByWidth(collapsedEdgeSub, planeW - 24, measureSvgSubWidth, 3);
    /** @type {{ boxes: ReturnType<typeof edgeBoxes>, y: number, h: number }[]} */
    const edgeRows = [];
    let edgeH = collapsedEdgeLines.length > 1 ? 72 + (collapsedEdgeLines.length - 2) * 19 : 60;
    if (boxes.length > 0) {
      let ey = edgeY + edgeHdr.hdrH + 8;
      const chunkedEdge = chunk2(boxes);
      chunkedEdge.forEach((rowBoxes, rIdx) => {
        const rh = rowBoxes.reduce((mx, b) => Math.max(mx, resolveEdgeBoxMetrics(b).h), 82);
        edgeRows.push({ boxes: rowBoxes, y: ey, h: rh });
        ey += rh + (rIdx < chunkedEdge.length - 1 ? edgeRowGap : 0);
      });
      edgeH = ey - edgeY + 10;
    }
    const edgeToRegGap = v.apigeeIngressMediates ? 90 : 66;
    curY += edgeH + edgeToRegGap;

    // Regional layout: Primary row height strictly equals priH (never bloated by stacked Standby chips);
    // Standby column stacks compactly in parallel and extends standbyH / regBottom when needed.
    const regTop = curY;
    const priTitle = `PRIMARY · ${plan.inputs.region.toUpperCase()}`;
    const priActiveIds = regRowDefs.flatMap((r) => r.pri);
    const priTag = bandScopeTag(priActiveIds, plan);
    const priHdr = containerHeaderLayout(priW, priTitle, priTag, false);
    const regStartOffset = priHdr.hdrH + 8;
    let rY = regTop + regStartOffset;
    let stdYCursor = regTop + regStartOffset;
    const stdRowGap = (/** @type {{ std: ComponentId[], group: 'a' | 'b' | 'post' }} */ def) => (def.std.length < 2 ? 0 : 6);
    /** @type {{ pri: ComponentId[], std: ComponentId[], group: 'a' | 'b' | 'post', y: number, h: number, stdY: number, stdHeights: number[], stdGap: number }[]} */
    const regRowSpecs = regRowDefs.map((def, idx) => {
      const h = rowHeightFor(def.pri, plan, colW, 82);
      const minHs = def.std.map((cid) => standbyChipMinH(cid));
      const sGap = stdRowGap(def);
      /** @type {number[]} */
      let stdHeights = [];
      let stdY = rY;
      if (def.std.length === 1) {
        const ch = Math.min(h, Math.max(minHs[0] ?? 40, 50));
        stdHeights = [ch];
        stdY = Math.max(stdYCursor, rY + Math.round((h - ch) / 2));
        stdYCursor = stdY + ch + 10;
      } else if (def.std.length >= 2) {
        stdHeights = minHs;
        stdY = Math.max(stdYCursor, rY);
        const stackH = minHs.reduce((a, b) => a + b, 0) + (def.std.length - 1) * sGap;
        stdYCursor = stdY + stackH + 10;
      }
      const spec = { ...def, y: rY, h, stdY, stdHeights, stdGap: sGap };
      const gapAfter = idx < regRowDefs.length - 1 ? rowGap : 0;
      rY += h + gapAfter;
      return spec;
    });
    const lastRegSpec = regRowSpecs[regRowSpecs.length - 1];
    const priBottom = (lastRegSpec ? lastRegSpec.y + lastRegSpec.h : rY) + 12;
    const regH = priBottom - regTop;
    const lastStandbySpecForBottom = [...regRowSpecs].reverse().find((r) => r.std.length > 0);
    const lastStdEnd = lastStandbySpecForBottom
      ? lastStandbySpecForBottom.stdY +
        lastStandbySpecForBottom.stdHeights.reduce((a, b) => a + b, 0) +
        Math.max(0, lastStandbySpecForBottom.std.length - 1) * lastStandbySpecForBottom.stdGap
      : regTop + 52;
    const standbyH = lastStandbySpecForBottom ? lastStdEnd + 12 - regTop : Math.min(regH, 64);
    const regBottom = Math.max(priBottom, regTop + standbyH);
    const idRowIdx = regRowSpecs.findIndex((r) => r.pri.includes('identity'));
    const hasStandbyCards = regRowSpecs.some((r) => r.std.length > 0);
    const needBelowRegIac = hasStandbyCards && idRowIdx >= 0 && idRowIdx === regRowSpecs.length - 1;
    const needBelowRegExtGround = !v.inGcp && regRowSpecs.length === 1 && Boolean(regRowSpecs[0]?.pri.includes('rag-grounding'));

    // Compute active labeled inter-band lanes between regBottom and Band 2 / 3 / 4
    const destPreview = listDestinations(plan);
    const hasExtRagDest = destPreview.some((d) => DEST_NODES[d.kind] === 'rag-grounding');
    const willHaveExtRag = v.ragIsExternal || hasExtRagDest;
    const hasApMediatedWire = v.apigeeInPathCard || v.apigeeIngressMediates;
    const apMedOutCount = destPreview.some((d) => {
      const cid = DEST_NODES[d.kind];
      return cid === 'tools-mcp' || cid === 'dest:api' || cid === 'dest:a2a';
    }) ? 1 : 0;
    const hasDirectRagOut = willHaveExtRag && !hasApMediatedWire;
    const postRowHasKms = mrRowC.includes('kms-ekm');
    const needBelowRegScores = Boolean(
      traceIsRegional && evIsRegional &&
      plan.inputs.evalMode === 'online-offline' && evOptId !== 'eval-byo-oss' &&
      regRowSpecs.length > 0 &&
      regRowSpecs[regRowSpecs.length - 1]?.pri.includes('cloud-trace-log') &&
      regRowSpecs[regRowSpecs.length - 1]?.pri.includes('eval-engine'),
    );
    const hasRegAmCatRowDiff2 = regRowSpecs.some((r, idx) => r.pri.includes('auth-manager') && regRowSpecs[idx + 2]?.pri.includes('catalog'));
    const band2RagIdx = sharedStateIds.indexOf('rag-grounding');
    const needBand2SpannerGround = band2RagIdx >= 0 && band2RagIdx < 2 && sharedStateIds.includes('spanner-dr');
    const auth3loCaller = plan.inputs.creds === 'user' && v.hasAuthManager;
    const hasCallerPill = auth3loCaller || plan.inputs.authzModel === 'hitl-policy';
    const callerH = measureCallerH(plan, clientW - 12, hasCallerPill);
    const idpH = byoIdp ? measureCardLayout('idp-byo', plan, clientW - 12).h : 0;
    const callerY = boxes.length > 0 ? Math.max(40, edgeY + 12) : v.inGcp ? Math.max(40, Math.round((regRowSpecs[0]?.y ?? 68) - 2)) : 40;
    const clientTop = Math.max(8, callerY - 32);
    const clientH = byoIdp ? 26 + 6 + callerH + 40 + Math.max(88, idpH) + 6 : 26 + 6 + callerH + 6;
    const extBoxY = !v.inGcp ? Math.max(regTop, clientTop + clientH + 54) : 0;
    const compH = !v.inGcp ? measureCardLayout('compute', plan, extW - 12).h : 0;
    const computeBottom = !v.inGcp ? extBoxY + 32 + compH : 0;
    const belowRegLabeledCount =
      (v.hasHashiCorpVault ? 1 : 0) +
      (postRowHasKms && v.hasExternalCustodyEkm ? 1 : 0) +
      (v.apigeeIngressMediates && apMedOutCount > 0 ? 1 : 0) +
      (v.apigeeInPathCard && apMedOutCount > 0 ? 1 : 0) +
      (!traceIsRegional && evIsRegional ? 1 : 0) +
      (needBelowRegIac ? 1 : 0) +
      (needBelowRegExtGround ? 1 : 0) +
      (v.apigeeInPathCard && lastRegSpec?.pri.includes('apigee-edge') && lastRegSpec?.pri.includes('catalog') ? 1 : 0) +
      (needBelowRegScores ? 1 : 0) +
      (postRowHasKms && mrRowC.includes('secret-manager') ? 1 : 0) +
      (!v.inGcp && !v.hasGatewayOut && lastRegSpec?.pri.includes('catalog') && lastRegSpec?.pri.includes('cloud-trace-log') ? 1 : 0) +
      (govIds.includes('auth-manager') && lastRegSpec?.pri.includes('gateway-out') ? 1 : 0) +
      (lastRegSpec?.pri.includes('auth-manager') && lastRegSpec?.pri.includes('gateway-out') ? 1 : 0) +
      (hasRegAmCatRowDiff2 || (lastRegSpec?.pri.includes('auth-manager') && lastRegSpec?.pri.includes('catalog')) ? 1 : 0) +
      (v.apigeeInPathCard && lastRegSpec?.pri.includes('gateway-out') && lastRegSpec?.pri.includes('apigee-edge') ? 1 : 0) +
      (v.apigeeExtProcCard && lastRegSpec?.pri.includes('gateway-out') && lastRegSpec?.pri.includes('apigee-edge') ? 1 : 0) +
      (lastRegSpec?.pri.includes('cloud-trace-log') && (lastRegSpec?.pri.includes('catalog') || lastRegSpec?.pri.includes('sandbox-exec')) ? 1 : 0) +
      (!v.inGcp && plan.inputs.sandbox && lastRegSpec?.pri.includes('sandbox-exec') && lastRegSpec?.pri.includes('cloud-trace-log') ? 1 : 0) +
      (needBand2SpannerGround ? 1 : 0) +
      1;
    const mrRegAnchorBottom = !v.inGcp ? Math.max(regBottom, computeBottom + (regRowSpecs.length === 1 ? 8 : 0)) : regBottom;
    const regToSharedGap = 144 + belowRegLabeledCount * 28;
    curY = mrRegAnchorBottom + regToSharedGap;

    const bandUnitW = colW;
    const bandGap2 = colGap;
    const sharedY = curY;
    const sharedIsSpannerOnly = sharedStateIds.length === 1 && sharedStateIds[0] === 'spanner-dr';
    const hasBand2Mem = sharedStateIds.includes('sessions') || sharedStateIds.includes('memory-bank');
    const hasBand2Rag = sharedStateIds.includes('rag-grounding');
    const band2Title =
      sharedIsSpannerOnly
        ? 'MULTI-REGION STATE'
        : sharedStateIds.length === 1 && hasBand2Rag
          ? 'SHARED GROUNDING'
          : sharedStateIds.length === 1
            ? 'SHARED STATE & MEMORY'
            : !hasBand2Mem && hasBand2Rag
              ? 'SHARED STATE & GROUNDING'
              : !hasBand2Rag
                ? 'SHARED STATE & MEMORY'
                : 'STATE, MEMORY & GROUNDING';
    const sharedBand = resolveSpanningBand(band2Title, sharedStateIds, bandScopeTag(sharedStateIds, plan), innerLeft, sharedY, planeW, bandUnitW, bandGap2, 94, plan);
    const sharedH = sharedBand.bandH;
    const sharedW = sharedBand.bandW || planeW;
    if (sharedH > 0) curY += sharedH + 72;

    const govY = curY;
    const govCols = govIds.length <= 1 ? 1 : 2;
    const govNatW = 16 + govCols * bandUnitW + Math.max(0, govCols - 1) * bandGap2;
    const govTag = bandScopeTag(govIds, plan);
    const hasSharedSec = govIds.some((c) => c === 'auth-manager' || c === 'secret-manager' || c === 'model-armor');
    const band3Title =
      govCols === 1
        ? 'SECURITY & GOV.'
        : hasSharedSec && govNatW >= 540
          ? 'SHARED SECURITY & GOVERNANCE'
          : containerHeaderLayout(govNatW, 'SECURITY & GOVERNANCE', govTag, true).minSingleW <= govNatW
            ? 'SECURITY & GOVERNANCE'
            : 'SECURITY & GOV.';
    const govBand = resolveSpanningBand(band3Title, govIds, govTag, innerLeft, govY, planeW, bandUnitW, bandGap2, 94, plan);
    const govH = govBand.bandH;
    const govW = govBand.bandW || planeW;
    if (govH > 0) {
      const govBottomExtra = govIds.includes('kms-ekm') && v.hasExternalCustodyEkm ? 28 : 0;
      curY += govH + 72 + govBottomExtra;
    }

    const obsRowGap = 94;
    const obsTag = bandScopeTag(obsIds, plan);
    const obsBandBase = resolveSpanningBand('OBSERVABILITY & EVALUATION', obsIds, obsTag, innerLeft, curY, planeW, bandUnitW, bandGap2, obsRowGap, plan);
    const z3 = computeZone3Layout(plan, v, zX, zW, curY, Math.max(82, obsBandBase.bandH - 14));
    const obsY = z3.obsY;
    const obsBand = resolveSpanningBand('OBSERVABILITY & EVALUATION', obsIds, obsTag, innerLeft, obsY, planeW, bandUnitW, bandGap2, obsRowGap, plan);
    const obsH = obsBand.bandH;
    const obsW = obsBand.bandW || planeW;

    // 1. CLIENT ZONE & EXTERNAL HOST (`host === 'other'`, stacked cleanly below CLIENT)
    const extHdr = !v.inGcp ? containerHeaderLayout(extW, 'EXTERNAL HOST', '3P', false) : { hdrH: 26 };
    const extBoxH = !v.inGcp ? extHdr.hdrH + 6 + compH + 8 : 0;
    const leftColBottom = !v.inGcp ? extBoxY + extBoxH + 54 : clientTop + clientH;

    const obsTraceRow0 = !traceIsRegional && obsIds[0] === 'cloud-trace-log' && Boolean(obsBand.slots[0]);
    const obsTraceTopSafe = obsTraceRow0 && obsBand.slots[0]
      ? resolveHeaderSafeTopX(planeX, obsW, 'OBSERVABILITY & EVALUATION', obsTag, false, obsBand.slots[0].x, obsBand.slots[0].w, obsBand.slots[0].x + 52) !== null
      : true;
    const obsIsSingleRow = obsIds.length <= 2;
    const obsBottomExtra = obsTraceRow0 && !obsTraceTopSafe && obsIsSingleRow ? 54 : 12;
    const gcpBottom = obsY + (obsH > 0 ? obsH + obsBottomExtra : 14);
    const gcpH = gcpBottom - 8;
    const footerY = Math.max(gcpBottom, z3.zone3Bottom, leftColBottom) + 10;
    currentVw = zX + zW + 8;
    currentVh = Math.max(660, footerY + 52);
    svg.setAttribute('viewBox', `0 0 ${currentVw} ${currentVh}`);
    svg.setAttribute('data-export-body-height', String(Math.max(gcpBottom, z3.zone3Bottom) + 4));
    const style = svgEl('style', { 'data-svg-styles': '' }, SVG_CSS);
    svg.replaceChildren(style, renderDefs(), svgEl('rect', { x: 0, y: 0, width: currentVw, height: currentVh, class: 'svg-bg' }));

    svg.append(
      svgEl('rect', { x: 8, y: clientTop, width: clientW, height: clientH, rx: 8, class: 'svg-ext-zone' }),
      drawContainerHeader(8, clientTop, clientW, 'CLIENT', 'svg-zone-title'),
      drawCallerCard(plan, 14, callerY, clientW - 12, callerH),
    );
    if (byoIdp) {
      const idpH = measureCardLayout('idp-byo', plan, clientW - 12).h;
      svg.append(drawComponentCard('idp-byo', plan, 14, callerY + callerH + 40, clientW - 12, idpH));
    }

    /** @type {Record<string, { x: number, y: number, w: number, h: number, row?: number, col?: number }>} */
    const pPos = {};
    /** @type {Record<string, { x: number, y: number, w: number, h: number }>} */
    const sPos = {};

    // 1b. EXTERNAL HOST (`host === 'other'`)
    const regRowBSpec = regRowSpecs.find((r) => r.group === 'b') ?? regRowSpecs[0];
    const rowBY = regRowBSpec?.y ?? regTop + regStartOffset;
    const rowBH = regRowBSpec?.h ?? 82;
    if (!v.inGcp) {
      svg.append(
        svgEl('rect', { x: 8, y: extBoxY, width: extW, height: extBoxH, rx: 8, class: 'svg-ext-zone' }),
        drawContainerHeader(8, extBoxY, extW, 'EXTERNAL HOST', 'svg-zone-title', '3P'),
      );
      pPos.compute = { x: 14, y: extBoxY + extHdr.hdrH + 6, w: extW - 12, h: compH, col: -1, row: 0 };
      svg.append(drawComponentCard('compute', plan, pPos.compute.x, pPos.compute.y, pPos.compute.w, compH));
    }

    // 2. GOOGLE CLOUD MULTI-REGION BOUNDARY
    const mrHdrTitle = v.inGcp ? 'Google Cloud · Multi-Region Topology' : 'Google Cloud · MR Control Plane';
    const mrHdrParts = [
      plan.inputs.project ? `Proj: ${plan.inputs.project}` : '',
      plan.inputs.agent ? `Agent: ${plan.inputs.agent}` : '',
      regionDesc,
      plan.inputs.vpcsc ? 'VPC-SC' : '',
    ].filter(Boolean);
    const mrMetaAvail = Math.max(10, Math.floor((gcpW - 76 - measureSvgHeaderWidth(mrHdrTitle, false)) / 8.5));
    let mrMetaText = mrHdrParts.join(' · ');
    if (mrMetaText.length > mrMetaAvail) mrMetaText = `${regionDesc}${plan.inputs.vpcsc ? ' · VPC-SC' : ''}`;
    if (mrMetaText.length > mrMetaAvail) mrMetaText = `${plan.inputs.region} + ${secReg}`;
    if (mrMetaText.length > mrMetaAvail) mrMetaText = `${plan.inputs.region} MR`;
    svg.append(
      svgEl('rect', { x: gcpX, y: 8, width: gcpW, height: gcpH, rx: 8, class: 'svg-gcp-zone' }),
      svgEl('path', { d: `M ${gcpX} 34 L ${gcpX} 16 Q ${gcpX} 8 ${gcpX + 8} 8 L ${gcpX + gcpW - 8} 8 Q ${gcpX + gcpW} 8 ${gcpX + gcpW} 16 L ${gcpX + gcpW} 34 Z`, class: 'svg-gcp-header' }),
      svgEl('circle', { cx: gcpX + 13, cy: 21, r: 2.5, fill: '#ea4335' }),
      svgEl('circle', { cx: gcpX + 20, cy: 21, r: 2.5, fill: '#fbbc04' }),
      svgEl('circle', { cx: gcpX + 27, cy: 21, r: 2.5, fill: '#34a853' }),
      svgEl('circle', { cx: gcpX + 34, cy: 21, r: 2.5, fill: '#ffffff' }),
      svgEl('text', { x: gcpX + 44, y: 25, class: 'svg-gcp-header-text' }, mrHdrTitle),
      svgEl('text', { x: gcpX + gcpW - 12, y: 25, 'text-anchor': 'end', class: 'svg-gcp-header-meta' }, mrMetaText),
    );

    // Band 1: GLOBAL EDGE & ROUTING (shrink-wrapped width & SSoT `bandScopeTag`)
    /** @type {Record<string, { x: number, y: number, w: number, h: number }>} */
    const edgeRects = {};
    /** @type {SVGGElement[]} */
    const edgeWires = [];
    if (boxes.length > 0) {
      svg.append(drawSpanningPlane(planeX, edgeY, edgeW, edgeH, edgeTitle, 'tone-gateway', edgeTag));
      edgeRows.forEach((er) => {
        er.boxes.forEach((b, c) => {
          const bx = innerLeft + c * (edgeUnitW + edgeUnitGap);
          const by = er.y;
          const bh = er.h;
          const em = resolveEdgeBoxMetrics(b);
          const { blocked, pillLabel, pw, badgeMovesDown, roleLines, extraRoleH, nameLines, subLines } = em;
          trackCardRect(bx, by, edgeUnitW, bh, blocked);
          edgeRects[b.id] = { x: bx, y: by, w: edgeUnitW, h: bh };
          const aria = `${b.name}: ${b.sub}${blocked ? ' (Blocked)' : ''}`;
          const g = makeNodeGroup(b.id, aria, blocked ? 'is-unavailable' : 'is-recommended');
          const iconSize = 40;
          const textX = bx + 51;
          const nameY = (nameLines.length > 1 ? by + 43 : by + 45) + extraRoleH;
          const subY = nameY + (nameLines.length - 1) * 22 + 21;
          g.append(
            svgEl('rect', { x: bx, y: by, width: edgeUnitW, height: bh, rx: 6, class: 'svg-box' }),
            leftAccentBar(bx, by, bh, 4),
            glyph(b.glyph, bx + 8, Math.round(by + (bh - iconSize) / 2), iconSize, b.name),
            textLines(textX, by + 19, roleLines, 15, 'svg-title'),
            textLines(textX, nameY, nameLines, 22, 'svg-label'),
            textLines(textX, subY, subLines, 19, 'svg-sub'),
          );
          if (pillLabel) {
            const cls = blocked ? 'svg-badge-err' : b.stageBadge ? 'svg-badge-info' : b.warn ? 'svg-badge-warn' : 'svg-badge-info';
            const tCls = blocked ? 'svg-badge-err-text' : b.stageBadge ? 'svg-badge-info-text' : b.warn ? 'svg-badge-warn-text' : 'svg-badge-info-text';
            const px = badgeMovesDown ? textX : bx + edgeUnitW - pw - 6;
            const py = badgeMovesDown ? by + bh - 25 : by + 4;
            if (badgeMovesDown) {
              g.append(svgEl('circle', { cx: bx + edgeUnitW - 11, cy: by + 14, r: 3.5, class: 'svg-status-dot' }));
            }
            g.append(
              svgEl('rect', { x: px, y: py, width: pw, height: 20, rx: 10, class: cls }),
              svgEl('text', { x: px + pw / 2, y: py + 14, 'text-anchor': 'middle', class: tCls }, pillLabel),
            );
          } else {
            g.append(svgEl('circle', { cx: bx + edgeUnitW - 11, cy: by + 14, r: 3.5, class: 'svg-status-dot' }));
          }
          svg.append(g);
        });
      });
      for (let i = 0; i < boxes.length - 1; i++) {
        const a = boxes[i];
        const b = boxes[i + 1];
        if (!a || !b || !edgeRects[a.id] || !edgeRects[b.id]) continue;
        const ab = edgeRects[a.id];
        const bb = edgeRects[b.id];
        if (!ab || !bb) continue;
        if (Math.abs(ab.y - bb.y) < 10) {
          const ym = Math.round(ab.y + ab.h / 2);
          edgeWires.push(connector(`M ${ab.x + ab.w} ${ym} L ${bb.x - 2} ${ym}`, 'flow', [a.id, b.id]));
        } else {
          const turnY = ab.y + ab.h + 47;
          const ax = Math.round(ab.x + ab.w * 0.5);
          const btx = Math.round(bb.x + bb.w * 0.5);
          edgeWires.push(connector(`M ${ax} ${ab.y + ab.h} L ${ax} ${turnY} L ${btx} ${turnY} L ${btx} ${bb.y - 2}`, 'flow', [a.id, b.id]));
        }
      }
    } else {
      const centerMid = planeX + Math.round(planeW / 2);
      const bannerSub = svgEl('text', { x: centerMid, y: edgeY + 46, 'text-anchor': 'middle', class: 'svg-sub' });
      collapsedEdgeLines.forEach((ln, idx) => {
        bannerSub.append(svgEl('tspan', { x: centerMid, dy: idx === 0 ? 0 : 17 }, idx < collapsedEdgeLines.length - 1 ? `${ln} ` : ln));
      });
      svg.append(
        svgEl('rect', { x: planeX, y: edgeY, width: planeW, height: edgeH, rx: 8, class: 'svg-standby-zone' }),
        svgEl('text', { x: centerMid, y: edgeY + 24, 'text-anchor': 'middle', class: 'svg-title' }, v.geOnRuntime ? 'Internal Invocation (No Public Edge / ALB)' : 'Direct Runtime Routing (Public Edge Deferred)'),
        bannerSub,
      );
    }

    // Side-by-side PRIMARY (`2`-col) + companion STANDBY aligned row-for-row
    const standbyShortReg = secReg
      .replace(/^europe-/, 'eu-')
      .replace(/^asia-southeast/, 'asia-se')
      .replace(/^asia-northeast/, 'asia-ne')
      .replace(/^me-central/, 'me-c')
      .replace(/^me-west/, 'me-w')
      .toUpperCase();
    const standbyFull = `STANDBY · ${secReg.toUpperCase()}`;
    const standbyMaxChars = Math.floor((standbyW - 22) / 8.5);
    const standbyTitle =
      standbyFull.length <= standbyMaxChars
        ? standbyFull
        : `STANDBY · ${standbyShortReg}`.length <= standbyMaxChars
          ? `STANDBY · ${standbyShortReg}`
          : `STDBY · ${standbyShortReg}`.length <= standbyMaxChars
            ? `STDBY · ${standbyShortReg}`
            : standbyShortReg;
    svg.append(
      svgEl('rect', { x: planeX, y: regTop, width: priW, height: regH, rx: 8, class: 'svg-project-zone' }),
      drawContainerHeader(planeX, regTop, priW, priTitle, 'svg-zone-title', priTag),
      svgEl('rect', { x: standbyX, y: regTop, width: standbyW, height: standbyH, rx: 8, class: 'svg-standby-zone' }),
      drawContainerHeader(standbyX, regTop, standbyW, standbyTitle, 'svg-zone-title'),
    );

    regRowSpecs.forEach((spec, rIdx) => {
      placeGridRow(spec.pri, innerLeft, colW, colGap, spec.y, plan, pPos, rIdx, 'reg', spec.h);
      if (spec.std.length >= 2) {
        const stackH = spec.stdHeights.reduce((a, b) => a + b, 0) + (spec.std.length - 1) * spec.stdGap;
        svg.append(
          svgEl('rect', { x: standbyX + 3, y: spec.stdY - 2, width: standbyW - 6, height: stackH + 4, rx: 6, class: 'svg-mirror-row-frame' }),
        );
      }
      let sy = spec.stdY;
      spec.std.forEach((scid, sIdx) => {
        const ch = spec.stdHeights[sIdx] ?? 40;
        const sx = standbyX + regPad;
        if (!sPos[scid]) sPos[scid] = { x: sx, y: sy, w: sChipW, h: ch };
        svg.append(drawStandbyMirrorRow(scid, standbyProductLabel(scid, plan), sx, sy, sChipW, ch));
        sy += ch + spec.stdGap;
      });
    });

    const sTotalCards = regRowSpecs.reduce((n, r) => n + r.std.length, 0);
    if (sTotalCards === 0) {
      svg.append(
        svgEl('text', { x: standbyX + Math.round(standbyW / 2), y: Math.round(regTop + standbyH / 2), 'text-anchor': 'middle', class: 'svg-scope-tag' }, 'All global'),
      );
    }

    // Band 2: SHARED STATE, MEMORY & GROUNDING (shrink-wrapped width & SSoT `bandScopeTag`)
    /** @type {Record<string, { x: number, y: number, w: number, h: number, row?: number, col?: number }>} */
    const spPos = {};
    if (sharedH > 0) {
      svg.append(drawSpanningPlane(planeX, sharedY, sharedW, sharedH, sharedBand.title, 'tone-memory', sharedBand.scopeTag));
      sharedStateIds.forEach((cid, i) => {
        const s = sharedBand.slots[i];
        if (!s) return;
        const colsInRow = sharedStateIds.length === 1 ? 1 : 2;
        spPos[cid] = { ...s, row: Math.floor(i / colsInRow), col: i % colsInRow };
        svg.append(drawComponentCard(cid, plan, s.x, s.y, s.w, s.h));
      });
    }

    // Band 3: SHARED SECURITY & GOVERNANCE (shrink-wrapped width & SSoT `bandScopeTag`)
    if (govH > 0) {
      svg.append(drawSpanningPlane(planeX, govY, govW, govH, govBand.title, 'tone-identity', govBand.scopeTag));
      govIds.forEach((cid, i) => {
        const s = govBand.slots[i];
        if (!s) return;
        const colsInRow = govIds.length === 1 ? 1 : 2;
        spPos[cid] = { ...s, row: Math.floor(i / colsInRow), col: i % colsInRow };
        svg.append(drawComponentCard(cid, plan, s.x, s.y, s.w, s.h));
      });
    }

    // Band 4: OBSERVABILITY & EVALUATION (shrink-wrapped width & SSoT `bandScopeTag`)
    if (obsH > 0) {
      svg.append(drawSpanningPlane(planeX, obsY, obsW, obsH, obsBand.title, 'tone-eval', obsBand.scopeTag));
      obsIds.forEach((cid, i) => {
        const s = obsBand.slots[i];
        if (!s) return;
        const colsInRow = obsIds.length === 1 ? 1 : 2;
        spPos[cid] = { ...s, row: Math.floor(i / colsInRow), col: i % colsInRow };
        svg.append(drawComponentCard(cid, plan, s.x, s.y, s.w, s.h));
      });
    }

    // 3. DESTINATIONS & EXTERNAL SERVICES ZONE
    const z3Out = renderZone3(plan, v, z3, zX, zW);
    const allOutboundTargets = [
      ...z3Out.destTargets,
      ...(z3Out.extRagMidY !== null ? [{ nodeId: /** @type {ComponentId} */ ('rag-grounding'), yMid: z3Out.extRagMidY }] : []),
    ];

    // Multi-Region Dynamic Orthogonal Wires (`>= 4px` pill clearance, 0 crossings, 0 pill collisions)
    const callerOutY = byoIdp ? callerY + callerH + 84 : callerY + Math.round(callerH / 2);
    const callerRightX = 14 + (clientW - 12);
    const callerWireStart = byoIdp ? ['caller', 'idp-byo'] : ['caller'];
    /** @type {SVGGElement[]} */
    const wires = [...edgeWires];
    const apEdgeBox = v.apigeeIngressMediates ? edgeRects['apigee-edge'] : undefined;
    const apIngressInRowA = v.apigeeIngressMediates ? pPos['apigee-edge'] : undefined;
    const mrIngressMediate = v.apigeeIngressMediates && Boolean(apEdgeBox || apIngressInRowA);
    const apMediates = v.apigeeInPathCard && Boolean(pPos['apigee-edge']);
    const APIGEE_MEDIATED_IDS = new Set(['tools-mcp', 'dest:api', 'dest:a2a']);
    const apMedTargets = apMediates || mrIngressMediate ? allOutboundTargets.filter((t) => APIGEE_MEDIATED_IDS.has(t.nodeId)) : [];
    const directOutTargets = apMediates || mrIngressMediate ? allOutboundTargets.filter((t) => !APIGEE_MEDIATED_IDS.has(t.nodeId)) : allOutboundTargets;

    if (byoIdp) {
      const cxClient = Math.round(14 + (clientW - 12) / 2);
      wires.push(connector(`M ${cxClient} ${callerY + callerH} L ${cxClient} ${callerY + callerH + 38}`, 'control', ['caller', 'idp-byo'], { pill: { x: cxClient, y: callerY + callerH + 20, text: 'SSO' } }));
    }

    let leftEdgePillY = -999;
    const clientBridgeX = v.inGcp ? Math.round((callerRightX + gcpX) / 2) : Math.round((8 + extW + gcpX) / 2);
    const otlpSpineX = v.inGcp ? gcpX + 6 : clientBridgeX + 12;
    const leftSpineX = v.inGcp ? gcpX + 8 : clientBridgeX - 10;
    const leftInnerSpineX = v.inGcp ? gcpX + 10 : clientBridgeX - 4;
    const bypassLeftA = planeX - 10;
    const bypassLeftB = planeX - 6;
    const colAisleX = innerLeft + colW + Math.round(colGap / 2);
    const midTrack0 = planeX + priW + 4;
    const midTrack1 = planeX + priW + 15;
    const midTrack2 = planeX + priW + Math.round(midGap * 0.5);
    const midTrack3 = planeX + priW + Math.min(34, midGap - 10);
    const midTrack4 = planeX + priW + Math.min(40, midGap - 4);
    const mrBandRightSp = planeX + priW + 34;
    const regBandMeta = { x: planeX, w: priW, title: priTitle, tag: priTag };
    const sbBandMeta = { x: standbyX, w: standbyW, title: standbyTitle, tag: '' };
    const extBandMeta = { x: 8, w: extW, title: 'EXTERNAL HOST', tag: '3P' };
    const sharedBandMeta = { x: planeX, w: sharedW, title: band2Title, tag: bandScopeTag(sharedStateIds, plan) };
    const govBandMeta = { x: planeX, w: govW, title: band3Title, tag: govTag };
    const obsBandMeta = { x: planeX, w: obsW, title: 'OBSERVABILITY & EVALUATION', tag: obsTag };
    /** @param {{ x: number, w: number, title: string, tag: string }} band @param {{ x: number, y: number, w: number, h: number, row?: number }} box @param {number} prefX */
    const resolveMrTop = (band, box, prefX) =>
      (box.row ?? 0) > 0
        ? Math.max(box.x + 16, Math.min(box.x + box.w - 16, prefX))
        : resolveHeaderSafeTopX(band.x, band.w, band.title, band.tag, false, box.x, box.w, prefX);
    /** @param {{ x: number, y: number, w: number, h: number, row?: number, col?: number }} box @param {number} laneY @param {number | null} safeTopX @param {number} [sideYFrac] */
    const mrSideTail = (box, laneY, safeTopX, sideYFrac = 0.35) => {
      if (safeTopX !== null) return `L ${safeTopX} ${laneY} L ${safeTopX} ${box.y - 2}`;
      const sy = Math.round(box.y + box.h * sideYFrac);
      if ((box.col ?? 0) === 0) return `L ${leftSpineX} ${laneY} L ${leftSpineX} ${sy} L ${box.x - 2} ${sy}`;
      return `L ${mrBandRightSp} ${laneY} L ${mrBandRightSp} ${sy} L ${box.x + box.w + 2} ${sy}`;
    };
    const txStandbyState = planeX + planeW + 3;
    const txMirroredUap = planeX + planeW + 7;
    const txInternalDrop = planeX + planeW + 10;
    const txDirectOut = gcpX + gcpW + 4;
    const txVault = gcpX + gcpW + 5;
    const txAllow = gcpX + gcpW + 6;
    const txEkm = gcpX + gcpW + 7;
    const txSiem = gcpX + gcpW + 8;
    const destBadgeX = Math.round((gcpX + gcpW + zX + 8) / 2);
    const col0Cx = innerLeft + Math.round(colW * 0.5);
    const col1Cx = innerLeft + colW + colGap + Math.round(colW * 0.5);

    /** @param {{ y: number, h: number }} box */
    const midYOf = (box) => Math.round(box.y + box.h / 2);
    const computeBox = pPos.compute ?? { x: innerLeft, y: rowBY, w: colW, h: rowBH, row: 0, col: 0 };

    // Helper: route orthogonally between two Primary cards with >= 28px straight shaft & 0 pill-card/border hits
    const routePri = (
      /** @type {{ x: number, y: number, w: number, h: number, row?: number, col?: number }} */ a,
      /** @type {{ x: number, y: number, w: number, h: number, row?: number, col?: number }} */ b,
      /** @type {'flow'|'control'|'gap'} */ kind,
      /** @type {(ComponentId | string)[]} */ nodes,
      /** @type {{ pillText?: string, pillShiftX?: number, step?: number, bidirectional?: boolean, spineX?: number, laneBelow?: boolean, vOff?: number, aExitFrac?: number, bEnterFrac?: number, sameColFrac?: number }} */ opts = {},
    ) => {
      const sameRow = Math.abs(a.y - b.y) < 10;
      const pillObj = (/** @type {number} */ px, /** @type {number} */ py) =>
        opts.pillText ? { pill: { x: px + (opts.pillShiftX ?? 0), y: py, text: opts.pillText } } : {};
      if (sameRow) {
        const hasIaCAisle = sTotalCards > 0 && Boolean(sPos.compute || sPos.identity || sPos.sessions) && pPos.identity?.row === 0 && pPos.identity?.col === 0;
        const pscInRow1Col1 = ['sandbox-exec', 'gateway-out'].some((id) => pPos[id]?.row === 1 && pPos[id]?.col === 1);
        const spannerRow0PillX = (/** @type {number} */ fallbackX) =>
          hasIaCAisle ? fallbackX : pscInRow1Col1 ? colAisleX - 20 : colAisleX + 24;
        if ((a.col ?? 0) === -1 && (b.col ?? 0) >= 1) {
          const isLastRow = (b.row ?? 0) === regRowSpecs.length - 1;
          const laneY = (b.row ?? 0) > 0 ? b.y - 47 : isLastRow ? belowRegExtGroundY : b.y + b.h + 47;
          const endY = (b.row ?? 0) > 0 ? b.y - 2 : b.y + b.h + 2;
          const useSpannerRow0Aisle = (b.row ?? 0) === 0 && (b.col ?? 0) === 1 && !hasIaCAisle;
          const bx = useSpannerRow0Aisle ? b.x + b.w - 48 : b.x + Math.round(b.w * 0.5);
          const px = useSpannerRow0Aisle ? spannerRow0PillX(bx) : bx;
          const startPath = opts.bidirectional
            ? `M ${Math.round(a.x + a.w * 0.5)} ${a.y + a.h + 2} L ${Math.round(a.x + a.w * 0.5)} ${a.y + a.h + 47} L ${clientBridgeX - 4} ${a.y + a.h + 47}`
            : `M ${a.x + a.w} ${midYOf(a)} L ${clientBridgeX - 4} ${midYOf(a)}`;
          wires.push(
            connector(`${startPath} L ${clientBridgeX - 4} ${laneY} L ${bx} ${laneY} L ${bx} ${endY}`, kind, nodes, {
              ...pillObj(px, laneY),
              ...(opts.bidirectional ? { bidirectional: true } : {}),
            }),
          );
          return;
        }
        if ((a.col ?? 0) === -1) {
          const ym = midYOf(b);
          if (opts.pillText) {
            const laneY = (b.row ?? 0) > 0 ? b.y - 47 : regRowSpecs.length > 1 ? b.y + b.h + 47 : regBottom + 28;
            const endY = (b.row ?? 0) > 0 ? b.y - 2 : b.y + b.h + 2;
            const bx = b.x + Math.round(b.w * 0.5);
            wires.push(
              connector(`M ${a.x + a.w + (opts.bidirectional ? 2 : 0)} ${midYOf(a)} L ${clientBridgeX - 4} ${midYOf(a)} L ${clientBridgeX - 4} ${laneY} L ${bx} ${laneY} L ${bx} ${endY}`, kind, nodes, {
                ...pillObj(bx, laneY),
                ...(opts.bidirectional ? { bidirectional: true } : {}),
              }),
            );
            return;
          }
          wires.push(
            connector(`M ${a.x + a.w + (opts.bidirectional ? 2 : 0)} ${ym} L ${b.x - 2} ${ym}`, kind, nodes, {
              ...(opts.bidirectional ? { bidirectional: true } : {}),
            }),
          );
          return;
        }
        if (opts.laneBelow || opts.pillText) {
          const isLastRow = lastRegSpec ? Math.abs(Math.max(a.y, b.y) - lastRegSpec.y) < 10 : false;
          const goAbove = (a.row ?? 0) > 0 && (!opts.laneBelow || isLastRow);
          const vOff = opts.vOff ?? 47;
          const laneY = goAbove ? Math.min(a.y, b.y) - vOff : Math.max(a.y + a.h, b.y + b.h) + vOff;
          const ax = a.x + Math.round(a.w * (opts.aExitFrac ?? 0.55));
          const bx = b.x + Math.round(b.w * (opts.bEnterFrac ?? 0.5));
          const endY = goAbove ? b.y - 2 : b.y + b.h + 2;
          const startY = goAbove ? a.y - (opts.bidirectional ? 2 : 0) : a.y + a.h + (opts.bidirectional ? 2 : 0);
          wires.push(
            connector(`M ${ax} ${startY} L ${ax} ${laneY} L ${bx} ${laneY} L ${bx} ${endY}`, kind, nodes, {
              ...pillObj(Math.round((ax + bx) / 2), laneY),
              ...(opts.bidirectional ? { bidirectional: true } : {}),
            }),
          );
        } else if (a.x < b.x) {
          const ym = midYOf(a);
          const startX = a.x + a.w + (opts.bidirectional ? 2 : 0);
          wires.push(connector(`M ${startX} ${ym} L ${b.x - 2} ${ym}`, kind, nodes, {
            ...(opts.step !== undefined ? { step: { x: Math.round((a.x + a.w + b.x) / 2), y: ym, n: opts.step } } : {}),
            ...(opts.bidirectional ? { bidirectional: true } : {}),
          }));
        } else {
          const ym = midYOf(a);
          const startX = a.x - (opts.bidirectional ? 2 : 0);
          wires.push(connector(`M ${startX} ${ym} L ${b.x + b.w + 2} ${ym}`, kind, nodes, {
            ...(opts.step !== undefined ? { step: { x: Math.round((b.x + b.w + a.x) / 2), y: ym, n: opts.step } } : {}),
            ...(opts.bidirectional ? { bidirectional: true } : {}),
          }));
        }
        return;
      }
      const aAbove = a.y < b.y;
      const topCard = aAbove ? a : b;
      const botCard = aAbove ? b : a;
      const rowDiff = Math.abs((b.row ?? 0) - (a.row ?? 0));
      if ((a.col ?? 0) === -1) {
        const extDropX = clientBridgeX - 4;
        const startStr = opts.bidirectional
          ? `M ${Math.round(a.x + a.w * 0.5)} ${a.y + a.h + 2} L ${Math.round(a.x + a.w * 0.5)} ${a.y + a.h + 47} L ${extDropX} ${a.y + a.h + 47}`
          : `M ${a.x + a.w} ${midYOf(a)} L ${extDropX} ${midYOf(a)}`;
        if ((b.col ?? 0) === 0 && !opts.pillText) {
          const bm = midYOf(b);
          wires.push(
            connector(`${startStr} L ${extDropX} ${bm} L ${b.x - 2} ${bm}`, kind, nodes, {
              ...(opts.bidirectional ? { bidirectional: true } : {}),
            }),
          );
          return;
        }
        const isStateSyncRow0 = (b.row ?? 0) === 0 && (b.col ?? 0) >= 1 && nodes[1] === 'spanner-dr';
        const laneY = (b.row ?? 0) > 0
          ? b.y - 47
          : regRowSpecs.length > 1
            ? (isStateSyncRow0 ? b.y + b.h + 72 : b.y + b.h + 47)
            : (isStateSyncRow0 ? Math.max(a.y + a.h + 44, regBottom + 44) : regBottom + 28);
        const endY = (b.row ?? 0) > 0 ? b.y - 2 : b.y + b.h + 2;
        const hasIaCAtAisle = sTotalCards > 0 && Boolean(sPos.compute || sPos.identity || sPos.sessions) && pPos.identity?.row === 0 && pPos.identity?.col === 0;
        const spannerInRow0Col1 = pPos['spanner-dr']?.row === 0 && pPos['spanner-dr']?.col === 1;
        const pscInRow1Col1NonSame = ['sandbox-exec', 'gateway-out'].some((id) => pPos[id]?.row === 1 && pPos[id]?.col === 1);
        const avoidRow1Col1 = (b.col ?? 0) === 1 && (b.row ?? 0) === 1 && !hasIaCAtAisle;
        const avoidRow0Col1 = (b.col ?? 0) === 1 && (b.row ?? 0) === 0;
        const useSpanner01Aisle = avoidRow0Col1 && spannerInRow0Col1 && !hasIaCAtAisle;
        const bx = avoidRow1Col1
          ? (spannerInRow0Col1 ? (pscInRow1Col1NonSame ? b.x + 98 : b.x + 114) : b.x + 44)
          : useSpanner01Aisle
            ? b.x + b.w - 48
            : avoidRow0Col1
              ? Math.min(b.x + b.w - 48, Math.round(b.x + b.w * 0.78))
              : Math.round(b.x + b.w * 0.5);
        const px = isStateSyncRow0 ? colAisleX : useSpanner01Aisle ? (pscInRow1Col1NonSame ? colAisleX - 20 : colAisleX + 24) : bx;
        const ssSideExit = isStateSyncRow0 && opts.bidirectional && regRowSpecs.length > 1 && a.y + a.h + 44 > laneY;
        const ssTurnX = a.x + a.w + 46;
        const pathD = ssSideExit
          ? `M ${a.x + a.w + 2} ${midYOf(a)} L ${ssTurnX} ${midYOf(a)} L ${ssTurnX} ${laneY} L ${bx} ${laneY} L ${bx} ${endY}`
          : isStateSyncRow0 && opts.bidirectional
            ? `M ${Math.round(a.x + a.w * 0.5)} ${a.y + a.h + 2} L ${Math.round(a.x + a.w * 0.5)} ${laneY} L ${bx} ${laneY} L ${bx} ${endY}`
            : `${startStr} L ${extDropX} ${laneY} L ${bx} ${laneY} L ${bx} ${endY}`;
        wires.push(
          connector(pathD, kind, nodes, {
            ...pillObj(px, laneY),
            ...(opts.bidirectional ? { bidirectional: true } : {}),
          }),
        );
        return;
      }
      if (rowDiff <= 1) {
        const sx = opts.sameColFrac !== undefined
          ? a.x + Math.round(a.w * opts.sameColFrac)
          : opts.aExitFrac !== undefined
            ? a.x + Math.round(a.w * opts.aExitFrac)
            : a.x + Math.round(a.w * 0.5);
        const tx = opts.sameColFrac !== undefined
          ? b.x + Math.round(b.w * opts.sameColFrac)
          : opts.bEnterFrac !== undefined
            ? b.x + Math.round(b.w * opts.bEnterFrac)
            : b.x + Math.round(b.w * 0.5);
        const startY = aAbove ? a.y + a.h + (opts.bidirectional ? 2 : 0) : a.y - (opts.bidirectional ? 2 : 0);
        const endY = aAbove ? b.y - 2 : b.y + b.h + 2;
        if (Math.abs(sx - tx) <= 8) {
          const midLane = Math.round((topCard.y + topCard.h + botCard.y) / 2);
          wires.push(
            connector(`M ${sx} ${startY} L ${tx} ${endY}`, kind, nodes, {
              ...pillObj(tx, midLane),
              ...(opts.step !== undefined ? { step: { x: tx, y: midLane, n: opts.step } } : {}),
              ...(opts.bidirectional ? { bidirectional: true } : {}),
            }),
          );
          return;
        }
        const spX = colAisleX;
        const laneY = aAbove ? b.y - 47 : b.y + b.h + 47;
        const isApCat = nodes[0] === 'apigee-edge' && nodes[1] === 'catalog';
        const isCompSb = nodes[0] === 'compute' && nodes[1] === 'sandbox-exec';
        const pillX = isApCat && (a.col ?? 0) !== (b.col ?? 0)
          ? colAisleX + 12
          : ((aAbove && (a.row ?? 0) === 0) || (!aAbove && nodes[0] === 'kms-ekm') || isCompSb) && (a.col ?? 0) !== (b.col ?? 0)
            ? colAisleX
            : tx;
        const startSeg1 = opts.bidirectional
          ? `M ${sx} ${aAbove ? a.y + a.h + 2 : a.y - 2} L ${sx} ${laneY}`
          : `M ${sx} ${aAbove ? a.y + a.h : a.y} L ${sx} ${laneY}`;
        wires.push(
          connector(`${startSeg1} L ${tx} ${laneY} L ${tx} ${endY}`, kind, nodes, {
            ...pillObj(pillX, laneY),
            ...(opts.step !== undefined ? { step: { x: Math.round((spX + tx) / 2), y: laneY, n: opts.step } } : {}),
            ...(opts.bidirectional ? { bidirectional: true } : {}),
          }),
        );
      } else {
        const spX = opts.spineX ?? (a.col === 0 && b.col === 0 ? bypassLeftA : a.col === 1 && b.col === 1 ? midTrack2 : colAisleX);
        const startFromRight = spX > a.x + a.w;
        const startX = startFromRight ? a.x + a.w : a.x;
        const laneY = aAbove ? b.y - 47 : b.y + b.h + 47;
        const endY = aAbove ? b.y - 2 : b.y + b.h + 2;
        const endTx = opts.bEnterFrac !== undefined
          ? b.x + Math.round(b.w * opts.bEnterFrac)
          : aAbove ? Math.round(b.x + b.w * 0.48) : Math.min(b.x + b.w - 30, Math.round(b.x + b.w * 0.78));
        const needsCrossExit = ((a.col ?? 0) === 1 && spX < a.x) || ((a.col ?? 0) === 0 && spX > a.x + a.w);
        const exitTurnY = aAbove ? a.y + a.h + 47 : a.y - 47;
        const startSeg = opts.bidirectional || needsCrossExit
          ? `M ${Math.round(a.x + a.w * 0.5)} ${aAbove ? a.y + a.h + (opts.bidirectional ? 2 : 0) : a.y - (opts.bidirectional ? 2 : 0)} L ${Math.round(a.x + a.w * 0.5)} ${exitTurnY} L ${spX} ${exitTurnY}`
          : `M ${startX} ${midYOf(a)} L ${spX} ${midYOf(a)}`;
        const d = `${startSeg} L ${spX} ${laneY} L ${endTx} ${laneY} L ${endTx} ${endY}`;
        wires.push(
          connector(d, kind, nodes, {
            ...pillObj(endTx, laneY),
            ...(opts.step !== undefined ? { step: { x: spX, y: Math.round((exitTurnY + laneY) / 2), n: opts.step } } : {}),
            ...(opts.bidirectional ? { bidirectional: true } : {}),
          }),
        );
      }
    };

    // 1. Client -> Edge / Compute & Global Edge -> Primary + Standby Failover
    const topStdTarget = unmappedStandbyA[0] ?? regRowSpecs[0]?.std?.[0];
    const firstSRowA = topStdTarget;
    const failoverBox = (firstSRowA ? sPos[firstSRowA] : undefined) ?? sPos.compute ?? sPos.identity;
    const failoverDestX = failoverBox ? failoverBox.x + Math.round(failoverBox.w * 0.78) : standbyX + 124;
    if (boxes.length > 0) {
      const firstBox = boxes[0];
      const firstEdge = firstBox ? edgeRects[firstBox.id] : undefined;
      const lastEdgeNode = boxes[boxes.length - 1]?.id ?? 'global-alb';
      const lastEdgeBox = edgeRects[lastEdgeNode];
      const eMidY = firstEdge ? midYOf(firstEdge) : edgeY + 68;
      const pY = Math.abs(callerOutY - eMidY) >= 44 ? Math.round((callerOutY + eMidY) / 2) : callerOutY - 26;
      leftEdgePillY = pY;
      wires.push(
        connector(`M ${callerRightX} ${callerOutY} L ${clientBridgeX} ${callerOutY} L ${clientBridgeX} ${eMidY} L ${(firstEdge?.x ?? innerLeft) - 2} ${eMidY}`, 'flow', [.../** @type {ComponentId[]} */ (callerWireStart), boxes[0]?.id ?? 'cloud-armor'], {
          pill: { x: clientBridgeX, y: pY, text: byoIdp ? 'OIDC' : 'HTTPS' },
          step: { x: clientBridgeX, y: eMidY, n: 1 },
        }),
      );
      const handoffChain = mrRowA.filter((c) => !(v.modelArmorDirect && c === 'model-armor'));
      const mrTarget = handoffChain[0];
      const handoffY = v.apigeeIngressMediates ? edgeY + edgeH + 38 : edgeY + edgeH + 30;
      const lastExitX = lastEdgeBox ? Math.round(lastEdgeBox.x + lastEdgeBox.w / 2) : innerLeft + 100;
      const lastExitY = lastEdgeBox ? lastEdgeBox.y + lastEdgeBox.h : edgeY + 110;
      if (mrTarget && pPos[mrTarget]) {
        const tBox = pPos[mrTarget];
        const tCx = Math.round(tBox.x + tBox.w / 2);
        const safeMrT = resolveMrTop(regBandMeta, tBox, tCx);
        if (safeMrT !== null) {
          wires.push(
            connector(`M ${lastExitX} ${lastExitY} L ${lastExitX} ${handoffY} L ${safeMrT} ${handoffY} L ${safeMrT} ${tBox.y - 2}`, 'flow', [lastEdgeNode, mrTarget], {
              step: { x: lastExitX === safeMrT ? safeMrT : Math.round((lastExitX + safeMrT) / 2), y: handoffY, n: 2 },
            }),
          );
        } else if ((tBox.col ?? 0) === 0) {
          const tSideY = tBox.y + 20;
          wires.push(
            connector(`M ${lastExitX} ${lastExitY} L ${lastExitX} ${handoffY} L ${leftSpineX} ${handoffY} L ${leftSpineX} ${tSideY} L ${tBox.x - 2} ${tSideY}`, 'flow', [lastEdgeNode, mrTarget], {
              step: { x: Math.round((lastExitX + leftSpineX) / 2), y: handoffY, n: 2 },
            }),
          );
        } else {
          const tSideY = tBox.y + 20;
          wires.push(
            connector(`M ${lastExitX} ${lastExitY} L ${lastExitX} ${handoffY} L ${mrBandRightSp} ${handoffY} L ${mrBandRightSp} ${tSideY} L ${tBox.x + tBox.w + 2} ${tSideY}`, 'flow', [lastEdgeNode, mrTarget], {
              step: { x: Math.round((lastExitX + mrBandRightSp) / 2), y: handoffY, n: 2 },
            }),
          );
        }
      } else if (v.inGcp) {
        const cmpTx = Math.round(computeBox.x + computeBox.w * 0.5);
        if ((computeBox.row ?? 0) === 0) {
          const safeCmp = resolveMrTop(regBandMeta, computeBox, cmpTx);
          if (safeCmp !== null) {
            wires.push(
              connector(`M ${lastExitX} ${lastExitY} L ${lastExitX} ${handoffY} L ${safeCmp} ${handoffY} L ${safeCmp} ${computeBox.y - 2}`, 'flow', [lastEdgeNode, 'compute'], {
                step: { x: Math.round((lastExitX + safeCmp) / 2), y: handoffY, n: 2 },
              }),
            );
          } else {
            const cmpSideY = computeBox.y + 20;
            wires.push(
              connector(`M ${lastExitX} ${lastExitY} L ${lastExitX} ${handoffY} L ${leftSpineX} ${handoffY} L ${leftSpineX} ${cmpSideY} L ${computeBox.x - 2} ${cmpSideY}`, 'flow', [lastEdgeNode, 'compute'], {
                step: { x: Math.round((lastExitX + leftSpineX) / 2), y: handoffY, n: 2 },
              }),
            );
          }
        } else {
          const cmpEntryY = computeBox.y - 47;
          wires.push(
            connector(`M ${lastExitX} ${lastExitY} L ${lastExitX} ${handoffY} L ${leftSpineX} ${handoffY} L ${leftSpineX} ${cmpEntryY} L ${cmpTx} ${cmpEntryY} L ${cmpTx} ${computeBox.y - 2}`, 'flow', [lastEdgeNode, 'compute'], {
              step: { x: Math.round((lastExitX + leftSpineX) / 2), y: handoffY, n: 2 },
            }),
          );
        }
      } else {
        const cmpTx = computeBox.x + Math.round(computeBox.w * 0.5);
        const safeExtTop = resolveMrTop(extBandMeta, computeBox, cmpTx);
        if (safeExtTop !== null) {
          const cmpEntryY = computeBox.y - 47;
          wires.push(
            connector(`M ${lastExitX} ${lastExitY} L ${lastExitX} ${handoffY} L ${clientBridgeX} ${handoffY} L ${clientBridgeX} ${cmpEntryY} L ${safeExtTop} ${cmpEntryY} L ${safeExtTop} ${computeBox.y - 2}`, 'flow', [lastEdgeNode, 'compute'], {
              step: { x: Math.round((lastExitX + clientBridgeX) / 2), y: handoffY, n: 2 },
            }),
          );
        } else {
          const extBrX = clientBridgeX + 6;
          const cmpSideY = computeBox.y + 20;
          wires.push(
            connector(`M ${lastExitX} ${lastExitY} L ${lastExitX} ${handoffY} L ${extBrX} ${handoffY} L ${extBrX} ${cmpSideY} L ${computeBox.x + computeBox.w + 2} ${cmpSideY}`, 'flow', [lastEdgeNode, 'compute'], {
              step: { x: Math.round((lastExitX + extBrX) / 2), y: handoffY, n: 2 },
            }),
          );
        }
      }
      if (sTotalCards > 0 && failoverBox) {
        const failTargetId = firstSRowA ?? (v.inGcp ? 'compute' : sPos.identity ? 'identity' : 'sessions');
        const failoverY = v.apigeeIngressMediates ? edgeY + edgeH + 18 : edgeY + edgeH + 20;
        const safeFailTop = resolveHeaderSafeTopX(standbyX, standbyW, standbyTitle, '', false, failoverBox.x, failoverBox.w, failoverDestX);
        if (safeFailTop !== null) {
          wires.push(
            connector(`M ${lastExitX} ${lastExitY} L ${lastExitX} ${failoverY} L ${safeFailTop} ${failoverY} L ${safeFailTop} ${failoverBox.y - 2}`, 'control', [lastEdgeNode, failTargetId], {
              pill: { x: standbyX + Math.round(standbyW * 0.36), y: failoverY, text: 'Failover' },
            }),
          );
        } else {
          const fSideY = failoverBox.y + 18;
          wires.push(
            connector(`M ${lastExitX} ${lastExitY} L ${lastExitX} ${failoverY} L ${midTrack0} ${failoverY} L ${midTrack0} ${fSideY} L ${failoverBox.x - 2} ${fSideY}`, 'control', [lastEdgeNode, failTargetId], {
              pill: { x: standbyX + Math.round(standbyW * 0.36), y: failoverY, text: 'Failover' },
            }),
          );
        }
      }
    } else {
      const cmpMidY = midYOf(computeBox);
      const turnTopY = !v.inGcp ? Math.min(extBoxY - 20, computeBox.y - 47) : 0;
      const pY = v.inGcp
        ? Math.abs(callerOutY - cmpMidY) >= 44 ? Math.round((callerOutY + cmpMidY) / 2) : callerOutY - 26
        : turnTopY;
      leftEdgePillY = pY;
      if (v.inGcp) {
        wires.push(
          connector(`M ${callerRightX} ${callerOutY} L ${clientBridgeX} ${callerOutY} L ${clientBridgeX} ${cmpMidY} L ${computeBox.x - 2} ${cmpMidY}`, v.gwDeferred && !v.geOnRuntime ? 'gap' : 'flow', [.../** @type {ComponentId[]} */ (callerWireStart), 'compute'], {
            pill: { x: clientBridgeX, y: pY, text: v.geOnRuntime ? 'GE RPC' : 'Direct' },
            step: { x: clientBridgeX, y: cmpMidY, n: 1 },
          }),
        );
      } else {
        const cmpEnterX = Math.round(computeBox.x + computeBox.w * 0.5);
        const safeExtDir = resolveMrTop(extBandMeta, computeBox, cmpEnterX);
        if (safeExtDir !== null) {
          wires.push(
            connector(`M ${callerRightX} ${callerOutY} L ${clientBridgeX} ${callerOutY} L ${clientBridgeX} ${turnTopY} L ${safeExtDir} ${turnTopY} L ${safeExtDir} ${computeBox.y - 2}`, v.gwDeferred && !v.geOnRuntime ? 'gap' : 'flow', [.../** @type {ComponentId[]} */ (callerWireStart), 'compute'], {
              pill: { x: Math.round((clientBridgeX + safeExtDir) / 2), y: turnTopY, text: v.geOnRuntime ? 'GE RPC' : 'Direct' },
              step: { x: clientBridgeX, y: callerOutY, n: 1 },
            }),
          );
        } else {
          const extSideY = computeBox.y + 20;
          const dirPillY = Math.abs(callerOutY - extSideY) >= 44 ? Math.round((callerOutY + extSideY) / 2) : extSideY <= callerOutY ? callerOutY + 26 : callerOutY - 26;
          leftEdgePillY = dirPillY;
          wires.push(
            connector(`M ${callerRightX} ${callerOutY} L ${clientBridgeX} ${callerOutY} L ${clientBridgeX} ${extSideY} L ${computeBox.x + computeBox.w + 2} ${extSideY}`, v.gwDeferred && !v.geOnRuntime ? 'gap' : 'flow', [.../** @type {ComponentId[]} */ (callerWireStart), 'compute'], {
              pill: { x: clientBridgeX, y: dirPillY, text: v.geOnRuntime ? 'GE RPC' : 'Direct' },
              step: { x: clientBridgeX, y: extSideY, n: 1 },
            }),
          );
        }
      }
    }

    // 2. Row A sequence & handoff to Compute + Standby vertical Row A connectors
    if (mrRowA.length > 0) {
      const inlineA = mrRowA.filter((c) => !(v.modelArmorDirect && c === 'model-armor'));
      for (let i = 0; i < inlineA.length - 1; i++) {
        const a = inlineA[i];
        const b = inlineA[i + 1];
        if (!a || !b || !pPos[a] || !pPos[b]) continue;
        routePri(pPos[a], pPos[b], 'flow', [a, b]);
      }
      const inlineSA = sRowA.filter((c) => !(v.modelArmorDirect && c === 'model-armor'));
      for (let i = 0; i < inlineSA.length - 1; i++) {
        const a = inlineSA[i];
        const b = inlineSA[i + 1];
        if (!a || !b || !sPos[a] || !sPos[b]) continue;
        const sa = sPos[a];
        const sb = sPos[b];
        if (sb.y > sa.y + sa.h) {
          if (sb.y - (sa.y + sa.h) >= 38) {
            const sx = sa.x + Math.round(sa.w / 2);
            wires.push(connector(`M ${sx} ${sa.y + sa.h} L ${sx} ${sb.y - 2}`, 'control', [a, b]));
          } else {
            const sbSpineX = planeX + priW + 4;
            wires.push(connector(`M ${sa.x} ${midYOf(sa)} L ${sbSpineX} ${midYOf(sa)} L ${sbSpineX} ${midYOf(sb)} L ${sb.x - 2} ${midYOf(sb)}`, 'control', [a, b]));
          }
        }
      }
      const mrIng = inlineA[inlineA.length - 1];
      if (mrIng && pPos[mrIng]) {
        const ingBox = pPos[mrIng];
        if (v.inGcp) {
          routePri(ingBox, computeBox, 'flow', [mrIng, 'compute'], { step: 3 });
        } else {
          const baseCorrY = ingBox.y + ingBox.h + 47;
          const cTx = computeBox.x + Math.round(computeBox.w * 0.65);
          const safeExtIng = resolveHeaderSafeTopX(8, extW, 'EXTERNAL HOST', '3P', false, computeBox.x, computeBox.w, cTx);
          const enterTop = baseCorrY <= computeBox.y - 40 && safeExtIng !== null;
          if (enterTop && safeExtIng !== null) {
            wires.push(
              connector(`M ${ingBox.x + 56} ${ingBox.y + ingBox.h} L ${ingBox.x + 56} ${baseCorrY} L ${safeExtIng} ${baseCorrY} L ${safeExtIng} ${computeBox.y - 2}`, 'flow', [mrIng, 'compute'], {
                step: { x: clientBridgeX - 6, y: baseCorrY, n: 3 },
              }),
            );
          } else {
            const computeBotLane = computeBox.y + computeBox.h + 47;
            wires.push(
              connector(`M ${ingBox.x + 56} ${ingBox.y + ingBox.h} L ${ingBox.x + 56} ${baseCorrY} L ${clientBridgeX - 6} ${baseCorrY} L ${clientBridgeX - 6} ${computeBotLane} L ${cTx} ${computeBotLane} L ${cTx} ${computeBox.y + computeBox.h + 2}`, 'flow', [mrIng, 'compute'], {
                step: { x: clientBridgeX - 6, y: baseCorrY, n: 3 },
              }),
            );
          }
        }
      }
      if (v.modelArmorDirect && pPos['model-armor']) {
        const maBox = pPos['model-armor'];
        if (v.inGcp) {
          const shareMaGapInGcp = sTotalCards > 0 && Boolean(pPos.identity) && (pPos.identity?.row ?? -1) === (maBox.row ?? 0) + 1;
          routePri(computeBox, maBox, 'flow', ['compute', 'model-armor'], {
            bidirectional: true,
            pillText: 'REST / Floor',
            vOff: 66,
            aExitFrac: 0.16,
            bEnterFrac: 0.34,
          });
        } else {
          const corrDirectY = maBox.y + maBox.h + 44;
          const corrDropX = clientBridgeX - 14;
          const maCx = Math.round(maBox.x + maBox.w * 0.5);
          wires.push(
            connector(`M ${computeBox.x + computeBox.w} ${computeBox.y + 18} L ${corrDropX} ${computeBox.y + 18} L ${corrDropX} ${corrDirectY} L ${maCx} ${corrDirectY} L ${maCx} ${maBox.y + maBox.h + 2}`, 'flow', ['compute', 'model-armor'], {
              bidirectional: true,
              pill: { x: maCx, y: corrDirectY, text: 'REST / Floor' },
            }),
          );
        }
      }
    }

    // Dynamic bottom-of-region & inter-band horizontal lanes (guaranteed >= 28px pitch & >= 14px border margin!)
    const nextBandTop = sharedH > 0 ? sharedY : govH > 0 ? govY : obsY;
    const belowBaseY = !v.inGcp ? Math.max(regBottom, computeBottom) + (regRowSpecs.length === 1 ? 74 : 66) : regBottom + 66;
    let belowCursor = belowBaseY;
    const allocBelowLane = (/** @type {boolean} */ active) => {
      if (!active) return belowBaseY;
      const y = belowCursor;
      belowCursor += 28;
      return y;
    };
    const belowRegIacY = allocBelowLane(needBelowRegIac);
    const belowRegExtGroundY = allocBelowLane(needBelowRegExtGround);
    const belowRegVaultY = allocBelowLane(v.hasHashiCorpVault && z3Out.vaultMidY !== null);
    const belowRegEkmY = allocBelowLane(Boolean(pPos['kms-ekm']) && v.hasExternalCustodyEkm && z3Out.ekmMidY !== null);
    const belowRegApUrlY = allocBelowLane(Boolean(mrIngressMediate && apMedTargets.length > 0));
    const belowRegApPathY = allocBelowLane(Boolean(apMediates && pPos['apigee-edge'] && apMedTargets.length > 0));
    const belowRegTraceY = allocBelowLane(!traceIsRegional && evIsRegional);
    const belowRegDirectRagY = allocBelowLane(hasDirectRagOut);
    const needBelowRegApSync = Boolean(v.apigeeInPathCard && regRowSpecs.length > 0 && regRowSpecs[regRowSpecs.length - 1]?.pri.includes('apigee-edge') && regRowSpecs[regRowSpecs.length - 1]?.pri.includes('catalog'));
    const belowRegApSyncY = allocBelowLane(needBelowRegApSync);
    const belowRegScoresY = allocBelowLane(needBelowRegScores);
    const belowRegKmsSmY = allocBelowLane(Boolean(pPos['kms-ekm'] && pPos['secret-manager']));
    const needBelowRegToolReg = Boolean(!v.inGcp && !pPos['gateway-out'] && pPos.catalog && (pPos.catalog.row ?? 0) === regRowSpecs.length - 1 && pPos['cloud-trace-log']?.row === pPos.catalog.row);
    const belowRegToolRegY = allocBelowLane(needBelowRegToolReg);
    const belowRegBrokerY = allocBelowLane(Boolean(govIds.includes('auth-manager') && regRowSpecs.length > 0 && regRowSpecs[regRowSpecs.length - 1]?.pri.includes('gateway-out')));
    const belowRegBrokerPriY = allocBelowLane(Boolean(pPos['auth-manager'] && pPos['gateway-out'] && (pPos['auth-manager'].row ?? 0) === regRowSpecs.length - 1 && (pPos['gateway-out'].row ?? 0) === regRowSpecs.length - 1));
    const belowRegAuthBindY = allocBelowLane(Boolean(pPos['auth-manager'] && pPos.catalog && (pPos.catalog.row ?? 0) === regRowSpecs.length - 1 && ((pPos['auth-manager'].row ?? 0) === regRowSpecs.length - 1 || Math.abs((pPos.catalog.row ?? 0) - (pPos['auth-manager'].row ?? 0)) >= 2)));
    const belowRegOnlyApY = allocBelowLane(Boolean(apMediates && pPos['gateway-out'] && pPos['apigee-edge'] && (pPos['gateway-out'].row ?? 0) === (pPos['apigee-edge'].row ?? 0) && (pPos['gateway-out'].row ?? 0) === regRowSpecs.length - 1));
    const belowRegVerdictY = allocBelowLane(Boolean(v.apigeeExtProcCard && pPos['gateway-out'] && pPos['apigee-edge'] && (pPos['gateway-out'].row ?? 0) === (pPos['apigee-edge'].row ?? 0) && (pPos['gateway-out'].row ?? 0) === regRowSpecs.length - 1));
    const belowRegOtlpY = allocBelowLane(Boolean(pPos['cloud-trace-log'] && (pPos['cloud-trace-log'].row ?? 0) === regRowSpecs.length - 1 && (pPos.catalog?.row === pPos['cloud-trace-log'].row || pPos['sandbox-exec']?.row === pPos['cloud-trace-log'].row)));
    const belowRegSbOtherY = allocBelowLane(Boolean(!v.inGcp && plan.inputs.sandbox && pPos['sandbox-exec'] && (pPos['sandbox-exec'].row ?? 0) === regRowSpecs.length - 1 && pPos['cloud-trace-log']?.row === pPos['sandbox-exec'].row));
    const belowRegAllowY = regBottom + 12;
    const trunkY = hasDirectRagOut ? belowRegDirectRagY : allocBelowLane(true);
    const belowRegBand2RagY = allocBelowLane(needBand2SpannerGround);
    const shWireUpper = sharedH > 0 ? Math.max(belowCursor, sharedY - 52) : belowCursor;
    const shWireLower = sharedH > 0 ? Math.max(shWireUpper + 24, sharedY - 26) : belowCursor + 24;
    const govWireTop = govH > 0 ? govY - 48 : nextBandTop - 48;
    const govWireBot = govH > 0 ? govY - 24 : nextBandTop - 24;
    const obsWireUpper = obsY - 48;
    const obsWireLower = obsY - 24;

    // 3. IaC Sync (`identity` right -> `sPos.compute` left across `midGap`) & `compute -> identity`
    const idBox = pPos.identity;
    if (sTotalCards > 0 && idBox) {
      const iacTargetId = sPos.compute ? 'compute' : sPos.identity ? 'identity' : 'sessions';
      const iacTargetBox = sPos[iacTargetId];
      if (iacTargetBox) {
        const iacY = midYOf(iacTargetBox);
        const iacMidX = planeX + priW + 4;
        const ekmSharesRow1 = pPos['kms-ekm']?.row === 1 && pPos['secret-manager']?.row === 1;
        const iacStartX = idBox.col === 1 ? idBox.x + Math.round(idBox.w * 0.52) : Math.round(idBox.x + idBox.w * 0.28);
        const iacPillX = !needBelowRegIac && (idBox.row ?? 0) === 0
          ? (idBox.col === 0 ? (ekmSharesRow1 ? col1Cx : colAisleX + 6) : idBox.x + Math.round(idBox.w * 0.75))
          : Math.round(idBox.x + idBox.w * 0.62);
        const idSpec = regRowSpecs[idBox.row ?? 0];
        const shareDirectMaGap = !needBelowRegIac && (idBox.row ?? 0) > 0 && v.modelArmorDirect && Boolean(pPos['model-armor']) && (pPos['model-armor']?.row ?? -1) === (idBox.row ?? 0) - 1;
        const iacPillY = needBelowRegIac
          ? belowRegIacY
          : shareDirectMaGap
            ? (idSpec ? idSpec.y + idSpec.h : idBox.y + idBox.h) + 47
            : (idBox.row ?? 0) > 0
              ? (idSpec?.y ?? idBox.y) - 47
              : (idSpec ? idSpec.y + idSpec.h : idBox.y + idBox.h) + 70;
        const iacExitSeg = needBelowRegIac || shareDirectMaGap || (idBox.row ?? 0) === 0
          ? `M ${iacStartX} ${idBox.y + idBox.h + 2} L ${iacStartX} ${iacPillY} L ${iacMidX} ${iacPillY}`
          : `M ${iacStartX} ${idBox.y - 2} L ${iacStartX} ${iacPillY} L ${iacMidX} ${iacPillY}`;
        wires.push(
          connector(`${iacExitSeg} L ${iacMidX} ${iacY} L ${iacTargetBox.x - 2} ${iacY}`, 'control', ['compute', 'identity'], {
            pill: { x: iacPillX, y: iacPillY, text: 'IaC Sync' },
            bidirectional: true,
          }),
        );
      }
    }
    if (idBox) {
      routePri(computeBox, idBox, 'control', ['compute', 'identity'], {
        spineX: leftSpineX,
        ...(sTotalCards > 0 && v.inGcp && (computeBox.col ?? 0) === (idBox.col ?? 0) ? { sameColFrac: 0.18 } : {}),
      });
    }

    // 4. HashiCorp Vault wiring (`identity` -> `hashicorp-vault`, `gateway-out` -> `hashicorp-vault`)
    if (v.hasHashiCorpVault && z3Out.vaultMidY !== null && idBox) {
      const idRight = idBox.col === 1;
      const idRowSpec = regRowSpecs[idBox.row ?? 0];
      const idDropRowY = idRowSpec ? idRowSpec.y + idRowSpec.h + 24 : idBox.y + idBox.h + 24;
      const idStart = idRight
        ? `M ${idBox.x + idBox.w} ${idBox.y + idBox.h - 14} L ${midTrack2} ${idBox.y + idBox.h - 14}`
        : idRowIdx === regRowSpecs.length - 1
          ? `M ${idBox.x + Math.round(idBox.w * 0.72)} ${idBox.y + idBox.h} L ${idBox.x + Math.round(idBox.w * 0.72)} ${belowRegVaultY} L ${midTrack2} ${belowRegVaultY}`
          : `M ${idBox.x + Math.round(idBox.w * 0.72)} ${idBox.y + idBox.h} L ${idBox.x + Math.round(idBox.w * 0.72)} ${idDropRowY} L ${midTrack2} ${idDropRowY}`;
      wires.push(
        connector(`${idStart} L ${midTrack2} ${belowRegVaultY} L ${txVault} ${belowRegVaultY} L ${txVault} ${z3Out.vaultMidY} L ${z3.cardX - 2} ${z3Out.vaultMidY}`, 'control', ['identity', 'hashicorp-vault'], {
          pill: { x: col0Cx, y: belowRegVaultY, text: 'SPIFFE JWT' },
        }),
      );
      if (pPos['gateway-out']) {
        const pgw = pPos['gateway-out'];
        const exitRight = pgw.col === 1;
        const dropStr = exitRight
          ? `M ${pgw.x + pgw.w} ${pgw.y + pgw.h - 14} L ${midTrack1} ${pgw.y + pgw.h - 14} L ${midTrack1} ${belowRegAllowY}`
          : `M ${pgw.x + Math.round(pgw.w * 0.65)} ${pgw.y + pgw.h} L ${pgw.x + Math.round(pgw.w * 0.65)} ${pgw.y + pgw.h + 20} L ${colAisleX} ${pgw.y + pgw.h + 20} L ${colAisleX} ${belowRegAllowY}`;
        wires.push(
          connector(`${dropStr} L ${txAllow} ${belowRegAllowY} L ${txAllow} ${z3Out.vaultMidY + 12} L ${z3.cardX - 2} ${z3Out.vaultMidY + 12}`, 'control', ['gateway-out', 'hashicorp-vault']),
        );
      }
    }

    // 5. Auth Manager -> Identity / Secret Manager / Gateway-Out / Caller 3LO
    const amCard = pPos['auth-manager'] || spPos['auth-manager'];
    if (v.hasAuthManager && amCard) {
      const amRegional = Boolean(pPos['auth-manager']);
      if (amRegional && pPos['auth-manager']) {
        const am = pPos['auth-manager'];
        if (idBox) {
          if ((idBox.col ?? 0) === 1 && (am.col ?? 0) === 0 && (am.row ?? 0) === (idBox.row ?? 0) + 1 && (pPos['rag-grounding']?.row === am.row || pPos['spanner-dr']?.row === am.row || plan.inputs.sandbox && pPos['sandbox-exec']?.row === am.row)) {
            const idOutY = idBox.y + idBox.h + 22;
            const idExitX = Math.round(idBox.x + idBox.w * 0.5);
            const amInX = Math.round(am.x + am.w * 0.5);
            wires.push(connector(`M ${idExitX} ${idBox.y + idBox.h} L ${idExitX} ${idOutY} L ${amInX} ${idOutY} L ${amInX} ${am.y - 2}`, 'control', ['identity', 'auth-manager']));
          } else {
            routePri(idBox, am, 'control', ['identity', 'auth-manager'], { spineX: am.col === 1 ? midTrack0 : bypassLeftA });
          }
        }
        if (v.hasSecretManager && pPos['secret-manager']) {
          routePri(am, pPos['secret-manager'], 'control', ['auth-manager', 'secret-manager']);
        }
        if (pPos['gateway-out']) {
          const gw = pPos['gateway-out'];
          const amGwLabel = plan.inputs.creds === 'user' ? 'Brokered 3LO' : 'Brokered 2LO';
          const sameRowAmGw = (am.row ?? 0) === (gw.row ?? 0);
          const isAmGwBot = sameRowAmGw && (am.row ?? 0) === regRowSpecs.length - 1;
          const diagXConflict = sameRowAmGw && !isAmGwBot && ((v.apigeeExtProcCard || apMediates) && pPos['apigee-edge']?.col === 0 && pPos['apigee-edge']?.row === (gw.row ?? 0) + 1 || pPos['sandbox-exec']?.row === (gw.row ?? 0) + 1 && pPos['sandbox-exec']?.col === 0 && pPos.catalog?.row === (gw.row ?? 0) + 1);
          const amDiagGw = !sameRowAmGw && am.col === 0 && gw.col === 1 && (gw.row ?? 0) === (am.row ?? 0) + 1;
          const aExit = diagXConflict ? 0.92 : amDiagGw ? 0.85 : (am.x < gw.x ? 0.85 : 0.15);
          const bEnter = diagXConflict ? 0.74 : amDiagGw ? 0.85 : (am.x < gw.x ? 0.62 : 0.38);
          if (isAmGwBot) {
            const ax = am.x + Math.round(am.w * aExit);
            const bx = gw.x + Math.round(gw.w * bEnter);
            wires.push(
              connector(`M ${ax} ${am.y + am.h} L ${ax} ${belowRegBrokerPriY} L ${bx} ${belowRegBrokerPriY} L ${bx} ${gw.y + gw.h + 2}`, 'control', ['auth-manager', 'gateway-out'], {
                pill: { x: Math.round((ax + bx) / 2), y: belowRegBrokerPriY, text: amGwLabel },
              }),
            );
          } else {
            routePri(am, gw, 'control', ['auth-manager', 'gateway-out'], {
              pillText: amGwLabel,
              spineX: am.col === 0 && gw.col === 0 ? bypassLeftA : midTrack1,
              ...(sameRowAmGw ? { laneBelow: true, aExitFrac: aExit, bEnterFrac: bEnter, ...(diagXConflict ? { vOff: 74 } : {}) } : amDiagGw ? { aExitFrac: aExit, bEnterFrac: bEnter, pillShiftX: -76 } : {}),
            });
          }
        }
        if (plan.inputs.creds === 'user') {
          const enterY = am.col === 0 ? am.y + 30 : am.y - 47;
          const enterX = am.col === 0 ? am.x - 2 : Math.round(am.x + am.w * 0.35);
          const mid3lo = Math.round((callerY + 72 + enterY) / 2);
          const p3loY = Math.abs(leftEdgePillY - mid3lo) >= 28 ? mid3lo : callerY + 104;
          const d3 = am.col === 0
            ? `M ${callerRightX} ${callerY + 72} L ${clientBridgeX - 6} ${callerY + 72} L ${clientBridgeX - 6} ${enterY} L ${enterX} ${enterY}`
            : `M ${callerRightX} ${callerY + 72} L ${clientBridgeX - 6} ${callerY + 72} L ${clientBridgeX - 6} ${enterY} L ${enterX} ${enterY} L ${enterX} ${am.y - 2}`;
          wires.push(connector(d3, 'control', ['caller', 'auth-manager'], { pill: { x: clientBridgeX, y: p3loY, text: '3LO' }, bidirectional: true }));
        }
      } else if (spPos['auth-manager'] && idBox) {
        const amBand = spPos['auth-manager'];
        const amInRow2 = amBand.y > govY + 80;
        const prefAmX = Math.round(amBand.x + amBand.w * 0.45);
        const safeAmEntryX = resolveMrTop(govBandMeta, amBand, prefAmX);
        const amEntryX = safeAmEntryX ?? prefAmX;
        const idStartX = idBox.x + Math.round(idBox.w * 0.42);
        const idMidLane = idBox.y + idBox.h + 24;
        const amLaneY = amInRow2 ? amBand.y - 47 : govWireBot;
        const idPath = `M ${idStartX} ${idBox.y + idBox.h} L ${idStartX} ${idMidLane} L ${leftSpineX} ${idMidLane} L ${leftSpineX} ${amLaneY} ${mrSideTail(amBand, amLaneY, safeAmEntryX, 0.30)}`;
        wires.push(connector(idPath, 'control', ['identity', 'auth-manager']));
        if (v.hasSecretManager && spPos['secret-manager'] && Math.abs(amBand.y - spPos['secret-manager'].y) < 10) {
          const smB = spPos['secret-manager'];
          const fromX = amBand.x < smB.x ? amBand.x + amBand.w : amBand.x;
          const toX = amBand.x < smB.x ? smB.x - 2 : smB.x + smB.w + 2;
          wires.push(connector(`M ${fromX} ${midYOf(amBand)} L ${toX} ${midYOf(smB)}`, 'control', ['auth-manager', 'secret-manager']));
        }
        if (pPos['gateway-out']) {
          const gw = pPos['gateway-out'];
          const gwEntryY = (gw.row ?? 0) < regRowSpecs.length - 1 ? gw.y + gw.h + ((v.apigeeExtProcCard || apMediates) && pPos['apigee-edge']?.row === gw.row ? 58 : 47) : belowRegBrokerY;
          const gwEntrySp = midTrack1;
          const safeAmOut = amInRow2 ? amBand.x + 40 : resolveMrTop(govBandMeta, amBand, amBand.x + 40);
          const brkPill = plan.inputs.creds === 'user' ? 'Brokered 3LO' : 'Brokered 2LO';
          if (amInRow2) {
            const startPath = `M ${amBand.x + 40} ${amBand.y} L ${amBand.x + 40} ${amBand.y - 47} L ${gwEntrySp} ${amBand.y - 47}`;
            wires.push(
              connector(`${startPath} L ${gwEntrySp} ${gwEntryY} L ${gw.x + gw.w - 36} ${gwEntryY} L ${gw.x + gw.w - 36} ${gw.y + gw.h + 2}`, 'control', ['auth-manager', 'gateway-out'], {
                pill: { x: Math.round(innerLeft + colW * 0.4), y: amBand.y - 47, text: brkPill },
              }),
            );
          } else if (safeAmOut !== null) {
            const startPath = `M ${safeAmOut} ${amBand.y} L ${safeAmOut} ${govWireTop} L ${gwEntrySp} ${govWireTop}`;
            wires.push(
              connector(`${startPath} L ${gwEntrySp} ${gwEntryY} L ${gw.x + gw.w - 36} ${gwEntryY} L ${gw.x + gw.w - 36} ${gw.y + gw.h + 2}`, 'control', ['auth-manager', 'gateway-out'], {
                pill: { x: amBand.x + Math.round(amBand.w * 0.5), y: govWireTop, text: brkPill },
              }),
            );
          } else {
            const outSideX = (amBand.col ?? 0) === 0 ? amBand.x + amBand.w : amBand.x;
            const amSpX = govBand.slots.length === 1 && (amBand.col ?? 0) === 0 ? leftSpineX : colAisleX;
            const outSideXAdj = amSpX === leftSpineX ? amBand.x : outSideX;
            wires.push(
              connector(`M ${outSideXAdj} ${amBand.y + 24} L ${amSpX} ${amBand.y + 24} L ${amSpX} ${govWireTop} L ${gwEntrySp} ${govWireTop} L ${gwEntrySp} ${gwEntryY} L ${gw.x + gw.w - 36} ${gwEntryY} L ${gw.x + gw.w - 36} ${gw.y + gw.h + 2}`, 'control', ['auth-manager', 'gateway-out'], {
                pill: { x: col1Cx, y: govWireTop, text: brkPill },
              }),
            );
          }
        }
        if (plan.inputs.creds === 'user') {
          const enter3loX = clientBridgeX + 4;
          const lane3lo = amInRow2 ? amBand.y - 47 : govWireBot;
          const p3loY = Math.abs(leftEdgePillY - Math.round((callerY + 72 + lane3lo) / 2)) >= 28 ? Math.round((callerY + 72 + lane3lo) / 2) : callerY + 104;
          const cand3loTop = resolveMrTop(govBandMeta, amBand, amBand.x + 24);
          const safeAm3lo = cand3loTop !== null && (safeAmEntryX === null || Math.abs(cand3loTop - safeAmEntryX) >= 18) ? cand3loTop : null;
          if (safeAm3lo !== null) {
            const p3loPath = `M ${callerRightX} ${callerY + 72} L ${enter3loX} ${callerY + 72} L ${enter3loX} ${lane3lo} L ${safeAm3lo} ${lane3lo} L ${safeAm3lo} ${amBand.y - 2}`;
            wires.push(
              connector(p3loPath, 'control', ['caller', 'auth-manager'], {
                pill: { x: clientBridgeX, y: p3loY, text: '3LO' },
                bidirectional: true,
              }),
            );
          } else if ((amBand.col ?? 0) === 0) {
            const amSideY = Math.round(amBand.y + amBand.h * 0.70);
            const p3loPath = `M ${callerRightX} ${callerY + 72} L ${enter3loX} ${callerY + 72} L ${enter3loX} ${amSideY} L ${amBand.x - 2} ${amSideY}`;
            wires.push(
              connector(p3loPath, 'control', ['caller', 'auth-manager'], {
                pill: { x: clientBridgeX, y: p3loY, text: '3LO' },
                bidirectional: true,
              }),
            );
          } else {
            const amSideY = Math.round(amBand.y + amBand.h * 0.70);
            const p3loPath = `M ${callerRightX} ${callerY + 72} L ${enter3loX} ${callerY + 72} L ${enter3loX} ${lane3lo} L ${mrBandRightSp + 6} ${lane3lo} L ${mrBandRightSp + 6} ${amSideY} L ${amBand.x + amBand.w + 2} ${amSideY}`;
            wires.push(
              connector(p3loPath, 'control', ['caller', 'auth-manager'], {
                pill: { x: clientBridgeX, y: p3loY, text: '3LO' },
                bidirectional: true,
              }),
            );
          }
        }
      }
    }

    // 6. Secret Manager wiring (Regional vs Band 3)
    if (v.hasSecretManager && idBox) {
      if (pPos['secret-manager'] && !pPos['auth-manager']) {
        const smP = pPos['secret-manager'];
        if ((idBox.col ?? 0) === 1 && (smP.col ?? 0) === 0 && (smP.row ?? 0) === (idBox.row ?? 0) + 1 && (Boolean(pPos['rag-grounding']) || pPos['spanner-dr']?.row === smP.row || plan.inputs.sandbox && pPos['sandbox-exec']?.row === smP.row)) {
          const idOutX = (idBox.row ?? 0) === 0 && pPos['rag-grounding'] ? idBox.x + 28 : Math.round(idBox.x + idBox.w * 0.5);
          const smInX = (idBox.row ?? 0) === 0 && pPos['rag-grounding'] ? smP.x + 28 : Math.round(smP.x + smP.w * 0.5);
          const smTopLaneY = idBox.y + idBox.h + 22;
          wires.push(
            connector(`M ${idOutX} ${idBox.y + idBox.h} L ${idOutX} ${smTopLaneY} L ${smInX} ${smTopLaneY} L ${smInX} ${smP.y - 2}`, 'control', ['identity', 'secret-manager']),
          );
        } else {
          routePri(idBox, smP, 'control', ['identity', 'secret-manager'], { spineX: smP.col === 1 ? midTrack0 : bypassLeftB });
        }
      } else if (spPos['secret-manager']) {
        const smBand = spPos['secret-manager'];
        const smInRow2 = smBand.y > govY + 80;
        const prefSmX = Math.round(smBand.x + smBand.w * 0.5);
        const safeSmTop = resolveMrTop(govBandMeta, smBand, prefSmX);
        const smUseTop = !smInRow2 && !spPos['access-uap'] && !spPos['auth-manager'] && (Boolean(spPos.catalog) || Boolean(spPos['model-armor']));
        const smLaneY = smInRow2 ? smBand.y - 47 : smUseTop ? govWireTop : govWireBot;
        if (pPos['auth-manager']) {
          const am = pPos['auth-manager'];
          const smPath = `M ${am.x + 42} ${am.y + am.h} L ${am.x + 42} ${am.y + am.h + 24} L ${leftSpineX} ${am.y + am.h + 24} L ${leftSpineX} ${smLaneY} ${mrSideTail(smBand, smLaneY, safeSmTop, 0.35)}`;
          wires.push(connector(smPath, 'control', ['auth-manager', 'secret-manager']));
        } else if (!v.hasAuthManager) {
          const idLane = idBox.y + idBox.h + 24;
          const smPath = `M ${idBox.x + 48} ${idBox.y + idBox.h} L ${idBox.x + 48} ${idLane} L ${leftSpineX} ${idLane} L ${leftSpineX} ${smLaneY} ${mrSideTail(smBand, smLaneY, safeSmTop, 0.35)}`;
          wires.push(connector(smPath, 'control', ['identity', 'secret-manager']));
        }
      }
    }

    // 7. Grounding (`rag-grounding` regional vs shared Band 2)
    if (v.hasInVpcRag) {
      if (pPos['rag-grounding']) {
        const ragP = pPos['rag-grounding'];
        if (!v.inGcp && (ragP.row ?? 0) === 0 && pPos['cloud-trace-log']?.row === 1) {
          const sbOnRow1 = plan.inputs.sandbox && pPos['sandbox-exec']?.row === 1;
          const ragLaneY = sbOnRow1 ? ragP.y + ragP.h + 76 : ragP.y + ragP.h + 70;
          const ragTx = Math.round(ragP.x + ragP.w * 0.5);
          wires.push(
            connector(`M ${computeBox.x + computeBox.w} ${midYOf(computeBox)} L ${clientBridgeX - 4} ${midYOf(computeBox)} L ${clientBridgeX - 4} ${ragLaneY} L ${ragTx} ${ragLaneY} L ${ragTx} ${ragP.y + ragP.h + 2}`, 'flow', ['compute', 'rag-grounding'], {
              pill: { x: sbOnRow1 ? ragTx - 76 : col0Cx, y: ragLaneY, text: 'Ground' },
            }),
          );
        } else {
          routePri(computeBox, ragP, 'flow', ['compute', 'rag-grounding'], {
            pillText: 'Ground',
            spineX: (computeBox.col ?? 0) <= 0 ? bypassLeftB : midTrack0,
          });
        }
      } else if (spPos['rag-grounding'] && sharedH > 0) {
        const ragBand = spPos['rag-grounding'];
        const ragCx = Math.round(ragBand.x + ragBand.w * 0.5);
        const startStr = v.inGcp
          ? `M ${computeBox.x + computeBox.w - 14} ${computeBox.y + computeBox.h} L ${computeBox.x + computeBox.w - 14} ${computeBox.y + computeBox.h + 24}`
          : `M ${computeBox.x + Math.round(computeBox.w * 0.72)} ${computeBox.y + computeBox.h} L ${computeBox.x + Math.round(computeBox.w * 0.72)} ${computeBox.y + computeBox.h + 24}`;
        const ragInRow2 = ragBand.y > sharedY + 80;
        const laneY = ragInRow2 ? ragBand.y - 47 : needBand2SpannerGround ? belowRegBand2RagY : shWireLower;
        const dropSp = !v.inGcp ? leftSpineX : ragInRow2 ? (ragBand.col === 0 ? leftSpineX : txInternalDrop) : midTrack0;
        const safeRagTop = resolveMrTop(sharedBandMeta, ragBand, ragCx);
        const ragPillX = safeRagTop === null
          ? (ragBand.col === 0 ? col0Cx : col1Cx)
          : ragBand.col === 1 ? colAisleX : Math.round((dropSp + safeRagTop) / 2);
        const ragPath = `${startStr} L ${dropSp} ${computeBox.y + computeBox.h + 24} L ${dropSp} ${laneY} ${mrSideTail(ragBand, laneY, safeRagTop, 0.35)}`;
        wires.push(connector(ragPath, 'flow', ['compute', 'rag-grounding'], { pill: { x: ragPillX, y: laneY, text: 'Ground' } }));
      }
    }

    // 8. Sessions & Memory Bank (Regional vs Shared Band 2)
    if (v.hasSessions) {
      if (pPos.sessions) {
        routePri(computeBox, pPos.sessions, 'control', ['compute', 'sessions'], {
          bidirectional: true,
          spineX: pPos.sessions.col === 1 ? colAisleX : bypassLeftA,
        });
      } else if (spPos.sessions && sharedH > 0) {
        const sesBand = spPos.sessions;
        const sesCx = Math.round(sesBand.x + sesBand.w * 0.42);
        const sesInRow2 = sesBand.y > sharedY + 80;
        const laneY = sesInRow2 ? sesBand.y - 47 : shWireUpper;
        const dropX = !v.inGcp ? clientBridgeX - 8 : sesInRow2 && sesBand.col === 0 ? leftSpineX : midTrack1;
        const safeSesTop = resolveMrTop(sharedBandMeta, sesBand, sesCx);
        const sesStart = v.inGcp
          ? `M ${Math.round(computeBox.x + computeBox.w * 0.45)} ${computeBox.y + computeBox.h + 2} L ${Math.round(computeBox.x + computeBox.w * 0.45)} ${computeBox.y + computeBox.h + 47} L ${dropX} ${computeBox.y + computeBox.h + 47}`
          : `M ${computeBox.x + computeBox.w + 2} ${Math.round(computeBox.y + computeBox.h * 0.72)} L ${dropX} ${Math.round(computeBox.y + computeBox.h * 0.72)}`;
        wires.push(
          connector(`${sesStart} L ${dropX} ${laneY} ${mrSideTail(sesBand, laneY, safeSesTop, 0.35)}`, 'control', ['compute', 'sessions'], {
            bidirectional: true,
          }),
        );
      }
    }
    if (v.hasMemoryBank) {
      if (pPos['memory-bank']) {
        const src = pPos.sessions ?? computeBox;
        routePri(src, pPos['memory-bank'], 'control', [pPos.sessions ? 'sessions' : 'compute', 'memory-bank'], {
          bidirectional: true,
          spineX: pPos['memory-bank'].col === 1 ? midTrack1 : bypassLeftA,
        });
      } else if (spPos['memory-bank'] && sharedH > 0) {
        const mbBand = spPos['memory-bank'];
        if (spPos.sessions && Math.abs(spPos.sessions.y - mbBand.y) < 10) {
          const sesB = spPos.sessions;
          const fromRight = sesB.x < mbBand.x;
          wires.push(
            connector(`M ${fromRight ? sesB.x + sesB.w + 2 : sesB.x - 2} ${midYOf(sesB)} L ${fromRight ? mbBand.x - 2 : mbBand.x + mbBand.w + 2} ${midYOf(mbBand)}`, 'control', ['sessions', 'memory-bank'], {
              bidirectional: true,
            }),
          );
        } else {
          const src = pPos.sessions ?? computeBox;
          const mbCx = Math.round(mbBand.x + mbBand.w * 0.55);
          const mbInRow2 = mbBand.y > sharedY + 80;
          const laneY = mbInRow2 ? mbBand.y - 47 : shWireLower;
          const dropSp = mbInRow2 && mbBand.col === 0 ? leftSpineX : midTrack1;
          const safeMbTop = resolveMrTop(sharedBandMeta, mbBand, mbCx);
          const mbPillX = safeMbTop !== null ? safeMbTop : (mbBand.col ?? 0) === 0 ? col0Cx : col1Cx;
          wires.push(
            connector(`M ${src.x + Math.round(src.w * 0.65)} ${src.y + src.h + 2} L ${src.x + Math.round(src.w * 0.65)} ${src.y + src.h + 47} L ${dropSp} ${src.y + src.h + 47} L ${dropSp} ${laneY} ${mrSideTail(mbBand, laneY, safeMbTop, 0.70)}`, 'control', [pPos.sessions ? 'sessions' : 'compute', 'memory-bank'], {
              pill: { x: mbPillX, y: laneY, text: 'Ingest / Recall' },
              bidirectional: true,
            }),
          );
        }
      }
    }

    // 9. Shared Sandbox in Band 2
    if (plan.inputs.sandbox && spPos['sandbox-exec'] && sharedH > 0) {
      const sbBand = spPos['sandbox-exec'];
      const sbCx = Math.round(sbBand.x + sbBand.w * 0.55);
      const srcBox = pPos['gateway-out'] ?? computeBox;
      const srcId = pPos['gateway-out'] ? 'gateway-out' : 'compute';
      const sbUseRow2 = sbBand.y > sharedY + 80;
      const laneY = sbUseRow2 ? sbBand.y - 47 : shWireLower;
      const sbSpineX = !v.inGcp && !pPos['gateway-out'] ? leftSpineX : sbBand.col === 0 ? leftSpineX : midTrack0;
      const startX = srcBox.x + Math.round(srcBox.w * 0.65);
      const safeSbTop = resolveMrTop(sharedBandMeta, sbBand, sbCx);
      const sbPillX = safeSbTop !== null ? safeSbTop : (sbBand.col ?? 0) === 0 ? col0Cx : col1Cx;
      wires.push(
        connector(`M ${startX} ${srcBox.y + srcBox.h} L ${startX} ${srcBox.y + srcBox.h + 24} L ${sbSpineX} ${srcBox.y + srcBox.h + 24} L ${sbSpineX} ${laneY} ${mrSideTail(sbBand, laneY, safeSbTop, 0.72)}`, 'control', [srcId, 'sandbox-exec'], {
          pill: { x: sbPillX, y: laneY, text: 'Sandbox' },
        }),
      );
    }

    // 10. Direct or Apigee-detached Model Armor when in Band 3
    if (v.hasModelArmor && spPos['model-armor'] && govH > 0) {
      const maBand = spPos['model-armor'];
      const maInRow2 = maBand.y > govY + 80;
      const maCx = Math.round(maBand.x + maBand.w * 0.5);
      const srcBox = v.modelArmorDirect ? computeBox : (pPos['apigee-edge'] || edgeRects['apigee-edge']);
      const srcId = v.modelArmorDirect ? 'compute' : 'apigee-edge';
      const pillTxt = v.modelArmorDirect ? 'REST / Floor' : 'Screen';
      if (srcBox) {
        const dropSp = maBand.col === 0 ? leftSpineX : txInternalDrop;
        const exitX = v.modelArmorDirect ? srcBox.x + srcBox.w - 22 : srcBox.x + srcBox.w - 16;
        const exitY = srcBox.y + srcBox.h;
        const maTurnY = v.modelArmorDirect ? exitY + 47 : exitY + 41;
        const laneY = maInRow2 ? maBand.y - 47 : govWireBot;
        const prefMaEnter = !maInRow2 && maBand.col === 0 ? Math.round(maBand.x + maBand.w - 30) : maCx;
        const safeMaTop = resolveMrTop(govBandMeta, maBand, prefMaEnter);
        const maPath = maInRow2 && maBand.col === 2
          ? `M ${exitX} ${exitY + 2} L ${exitX} ${maTurnY} L ${txInternalDrop} ${maTurnY} L ${txInternalDrop} ${midYOf(maBand)} L ${maBand.x + maBand.w + 2} ${midYOf(maBand)}`
          : `M ${exitX} ${exitY + 2} L ${exitX} ${maTurnY} L ${dropSp} ${maTurnY} L ${dropSp} ${laneY} ${mrSideTail(maBand, laneY, safeMaTop, 0.65)}`;
        const maEnterX = safeMaTop ?? prefMaEnter;
        wires.push(
          connector(maPath, 'flow', [srcId, 'model-armor'], {
            bidirectional: true,
            pill: {
              x: maInRow2 && maBand.col === 2 ? col1Cx : safeMaTop === null ? ((maBand.col ?? 0) === 0 ? col0Cx : col1Cx) : !maInRow2 && maBand.col === 0 ? Math.round((dropSp + maEnterX) / 2) : maEnterX,
              y: maInRow2 && maBand.col === 2 ? maBand.y - 47 : laneY,
              text: pillTxt,
            },
          }),
        );
      }
    }

    // 11. Egress / Outbound Wiring -> Destinations & Zone 3 External (Step 4 & Step 5)
    const drawRagOrDirectPill = (/** @type {{ nodeId: ComponentId, yMid: number }} */ target) =>
      target.nodeId === 'rag-grounding'
        ? {
            pill: {
              x: col1Cx,
              y: trunkY,
              text: String(plan.inputs.ragMode) === 'byo-vector-external' ? 'RAG · Allowlist' : 'Public Web',
            },
          }
        : {};

    if (pPos['gateway-out']) {
      const gw = pPos['gateway-out'];
      const amAboveGw = Boolean(pPos['auth-manager'] && (pPos['auth-manager'].col ?? 0) === (gw.col ?? 0) && (gw.row ?? 0) === (pPos['auth-manager'].row ?? 0) + 1);
      const amDiagGwComp = Boolean(pPos['auth-manager'] && pPos['auth-manager'].col === 0 && gw.col === 1 && (gw.row ?? 0) === (pPos['auth-manager'].row ?? 0) + 1);
      if (v.inGcp) {
        routePri(computeBox, gw, plan.pillars.tools.verdict === 'defer' ? 'control' : 'flow', ['compute', 'gateway-out'], {
          step: 4,
          spineX: (computeBox.col ?? 0) !== (gw.col ?? 0) ? colAisleX : gw.col === 0 ? leftSpineX : midTrack2,
          ...(amAboveGw ? { bEnterFrac: 0.14 } : amDiagGwComp ? { bEnterFrac: 0.09 } : {}),
        });
      } else {
        routePri(computeBox, gw, plan.pillars.tools.verdict === 'defer' ? 'control' : 'flow', ['compute', 'gateway-out'], {
          step: 4,
          ...(amAboveGw ? { bEnterFrac: 0.14 } : amDiagGwComp ? { bEnterFrac: 0.09 } : {}),
        });
      }
      if (plan.inputs.sandbox && pPos['sandbox-exec']) {
        const sb = pPos['sandbox-exec'];
        const diagXSb = sb.col === 0 && gw.col === 1 && (sb.row ?? 0) === (gw.row ?? 0) + 1 && pPos['auth-manager']?.row === gw.row && pPos.catalog?.row === sb.row;
        if (diagXSb) {
          const gwx = gw.x + 24;
          const sbx = sb.x + 24;
          const vY = gw.y + gw.h + 40;
          wires.push(connector(`M ${gwx} ${gw.y + gw.h} L ${gwx} ${vY} L ${sbx} ${vY} L ${sbx} ${sb.y - 2}`, 'control', ['gateway-out', 'sandbox-exec']));
        } else {
          routePri(gw, sb, 'control', ['gateway-out', 'sandbox-exec']);
        }
      }
      if (v.apigeeExtProcCard && pPos['apigee-edge']) {
        const apP = pPos['apigee-edge'];
        const sameRowVerdict = (gw.row ?? 0) === (apP.row ?? 0);
        const diagXVerdict = !sameRowVerdict && (gw.row ?? 0) === pPos['auth-manager']?.row && (apP.row ?? 0) === (gw.row ?? 0) + 1 && apP.col === 0 && gw.col === 1;
        if (sameRowVerdict && (gw.row ?? 0) === regRowSpecs.length - 1) {
          const ax = gw.x + Math.round(gw.w * 0.52);
          const bx = apP.x + Math.round(apP.w * 0.48);
          wires.push(
            connector(`M ${ax} ${gw.y + gw.h + 2} L ${ax} ${belowRegVerdictY} L ${bx} ${belowRegVerdictY} L ${bx} ${apP.y + apP.h + 2}`, 'control', ['gateway-out', 'apigee-edge'], {
              pill: { x: Math.round((ax + bx) / 2), y: belowRegVerdictY, text: 'Policy Verdict' },
              bidirectional: true,
            }),
          );
        } else if (diagXVerdict) {
          const gwx = gw.x + 24;
          const apx = apP.x + 24;
          const vY = gw.y + gw.h + 38;
          wires.push(
            connector(`M ${gwx} ${gw.y + gw.h + 2} L ${gwx} ${vY} L ${apx} ${vY} L ${apx} ${apP.y - 2}`, 'control', ['gateway-out', 'apigee-edge'], {
              pill: { x: Math.round((gwx + apx) / 2), y: vY, text: 'Policy Verdict' },
              bidirectional: true,
            }),
          );
        } else {
          const verdictAbove = sameRowVerdict && pPos['sandbox-exec']?.row === (gw.row ?? 0) + 1;
          const liftVerdict38 = sameRowVerdict && !verdictAbove && (Boolean(spPos['auth-manager']) || (pPos.catalog?.row === (gw.row ?? 0) + 1 && pPos['cloud-trace-log']?.row === (gw.row ?? 0) + 1 && pPos['eval-engine']?.row === (gw.row ?? 0) + 2));
          routePri(gw, apP, 'control', ['gateway-out', 'apigee-edge'], {
            pillText: 'Policy Verdict',
            pillShiftX: 0,
            bidirectional: true,
            laneBelow: !verdictAbove,
            ...(sameRowVerdict && !verdictAbove ? { aExitFrac: gw.x < apP.x ? 0.85 : 0.15, bEnterFrac: gw.x < apP.x ? 0.82 : 0.18, ...(liftVerdict38 ? { vOff: 38 } : {}) } : {}),
          });
        }
      }
      if (apMediates && pPos['apigee-edge']) {
        const apP = pPos['apigee-edge'];
        const sameRowAp = (gw.row ?? 0) === (apP.row ?? 0);
        const diagXOnlyAp = !sameRowAp && (gw.row ?? 0) === pPos['auth-manager']?.row && (apP.row ?? 0) === (gw.row ?? 0) + 1 && apP.col === 0 && gw.col === 1;
        if (sameRowAp && (gw.row ?? 0) === regRowSpecs.length - 1) {
          const ax = gw.x + Math.round(gw.w * (gw.x < apP.x ? 0.52 : 0.48));
          const bx = apP.x + Math.round(apP.w * (gw.x < apP.x ? 0.48 : 0.52));
          wires.push(
            connector(`M ${ax} ${gw.y + gw.h} L ${ax} ${belowRegOnlyApY} L ${bx} ${belowRegOnlyApY} L ${bx} ${apP.y + apP.h + 2}`, 'flow', ['gateway-out', 'apigee-edge'], {
              pill: { x: Math.round((ax + bx) / 2), y: belowRegOnlyApY, text: 'Only Apigee URL' },
            }),
          );
        } else if (diagXOnlyAp) {
          const gwx = gw.x + Math.round(gw.w * 0.56);
          const apx = apP.x + 18;
          const vY = gw.y + gw.h + 38;
          const amDrop = pPos['auth-manager'];
          const amDropX = amDrop ? amDrop.x + amDrop.w - 16 : gw.x - colGap - 16;
          wires.push(
            connector(`M ${gwx} ${gw.y + gw.h} L ${gwx} ${vY} L ${apx} ${vY} L ${apx} ${apP.y - 2}`, 'flow', ['gateway-out', 'apigee-edge'], {
              pill: { x: Math.round((amDropX + gwx) / 2), y: vY, text: 'Only Apigee URL' },
            }),
          );
        } else {
          const catBelowGw = sameRowAp && pPos.catalog && (pPos.catalog.row ?? 0) === (gw.row ?? 0) + 1;
          const amAboveSameCol = sameRowAp && catBelowGw && pPos['auth-manager']?.row === (gw.row ?? 0) - 1 && pPos['auth-manager']?.col === gw.col;
          const needLowSyncClear = sameRowAp && !catBelowGw && (Boolean(spPos.catalog) || Boolean(spPos['auth-manager']));
          const shiftAbove = (gw.row ?? 0) === 1 && pPos.identity?.row === 0 ? (pPos.identity?.col === 1 ? -110 : 120) : 48;
          routePri(gw, apP, 'flow', ['gateway-out', 'apigee-edge'], {
            pillText: 'Only Apigee URL',
            pillShiftX: sameRowAp ? (catBelowGw && !amAboveSameCol ? shiftAbove : 0) : 0,
            laneBelow: sameRowAp ? !catBelowGw : false,
            ...(sameRowAp && (!catBelowGw || amAboveSameCol) ? { aExitFrac: gw.x < apP.x ? 0.85 : 0.15, bEnterFrac: gw.x < apP.x ? 0.82 : 0.18 } : {}),
            ...(needLowSyncClear ? { vOff: 41 } : {}),
          });
        }
      }
      if (mrIngressMediate && apMedTargets.length > 0) {
        const isLastGwRow = gw.row === regRowSpecs.length - 1;
        const apLaneY = isLastGwRow ? belowRegApUrlY : gw.y + gw.h + 24;
        const retTarget = apEdgeBox
          ? { x: apEdgeBox.x + Math.round(apEdgeBox.w * 0.72), y: apEdgeBox.y + apEdgeBox.h + 2, laneY: edgeY + edgeH + 38 }
          : apIngressInRowA
            ? { x: apIngressInRowA.x + apIngressInRowA.w - 30, y: apIngressInRowA.y - 2, laneY: apIngressInRowA.y - 47 }
            : null;
        if (retTarget) {
          wires.push(
            connector(`M ${gw.x + Math.round(gw.w * 0.7)} ${gw.y + gw.h} L ${gw.x + Math.round(gw.w * 0.7)} ${apLaneY} L ${txInternalDrop} ${apLaneY} L ${txInternalDrop} ${retTarget.laneY} L ${retTarget.x} ${retTarget.laneY} L ${retTarget.x} ${retTarget.y}`, 'flow', ['gateway-out', 'apigee-edge'], {
              pill: { x: col1Cx, y: apLaneY, text: 'Only Apigee URL' },
            }),
          );
        }
      }
      directOutTargets.forEach((target, idx) => {
        const dropSp = gw.col === 1 ? midTrack1 : colAisleX;
        const startX = gw.x + Math.round(gw.w * 0.35);
        wires.push(
          connector(`M ${startX} ${gw.y + gw.h} L ${startX} ${gw.y + gw.h + 20} L ${dropSp} ${gw.y + gw.h + 20} L ${dropSp} ${trunkY} L ${txDirectOut} ${trunkY} L ${txDirectOut} ${target.yMid} L ${z3.cardX - 2} ${target.yMid}`, 'flow', ['gateway-out', ...(spPos.catalog || pPos.catalog ? [/** @type {ComponentId} */ ('catalog')] : []), target.nodeId], {
            ...drawRagOrDirectPill(target),
            ...(apMedTargets.length === 0 && idx === directOutTargets.length - 1 ? { step: { x: destBadgeX, y: trunkY, n: 5 } } : {}),
          }),
        );
      });
    } else {
      if (plan.inputs.sandbox && pPos['sandbox-exec']) {
        const sb = pPos['sandbox-exec'];
        if (!v.inGcp && (sb.row ?? 0) === 0 && regRowSpecs.length > 1) {
          const sbLaneY = pPos['cloud-trace-log']?.row === 1 ? sb.y + sb.h + 70 : sb.y + sb.h + 47;
          const sbTx = Math.round(sb.x + sb.w * 0.5);
          wires.push(
            connector(`M ${computeBox.x + computeBox.w} ${midYOf(computeBox)} L ${clientBridgeX - 4} ${midYOf(computeBox)} L ${clientBridgeX - 4} ${sbLaneY} L ${sbTx} ${sbLaneY} L ${sbTx} ${sb.y + sb.h + 2}`, 'control', ['compute', 'sandbox-exec'], {
              pill: { x: col0Cx, y: sbLaneY, text: 'PSC-I + Cloud NAT' },
            }),
          );
        } else if (!v.inGcp && (sb.row ?? 0) === 1 && pPos['cloud-trace-log']?.row === 1 && v.hasInVpcRag && pPos['rag-grounding']?.row === 0) {
          const sbLaneY = sb.y - 42;
          const sbTx = sb.x + sb.w - 30;
          wires.push(
            connector(`M ${computeBox.x + computeBox.w} ${midYOf(computeBox)} L ${clientBridgeX - 4} ${midYOf(computeBox)} L ${clientBridgeX - 4} ${sbLaneY} L ${sbTx} ${sbLaneY} L ${sbTx} ${sb.y - 2}`, 'control', ['compute', 'sandbox-exec'], {
              pill: { x: Math.round((clientBridgeX - 4 + sbTx) / 2), y: sbLaneY, text: 'PSC-I + Cloud NAT' },
            }),
          );
        } else if (!v.inGcp && (sb.row ?? 0) === regRowSpecs.length - 1 && pPos['cloud-trace-log']?.row === sb.row) {
          const sbTx = Math.round(sb.x + sb.w * 0.5);
          wires.push(
            connector(`M ${computeBox.x + computeBox.w} ${midYOf(computeBox)} L ${clientBridgeX - 4} ${midYOf(computeBox)} L ${clientBridgeX - 4} ${belowRegSbOtherY} L ${sbTx} ${belowRegSbOtherY} L ${sbTx} ${sb.y + sb.h + 2}`, 'control', ['compute', 'sandbox-exec'], {
              pill: { x: Math.round((clientBridgeX - 4 + sbTx) / 2), y: belowRegSbOtherY, text: 'PSC-I + Cloud NAT' },
            }),
          );
        } else {
          const isRow1DiagSb = (computeBox.col ?? 0) === 0 && (computeBox.row ?? 0) === 0 && (sb.row ?? 0) === 1 && (sb.col ?? 0) === 1;
          const diagSbBFrac = isRow1DiagSb ? (sTotalCards > 0 ? 0.42 : 0.65) : 0.16;
          routePri(computeBox, sb, 'control', ['compute', 'sandbox-exec'], {
            pillText: 'PSC-I + Cloud NAT',
            spineX: colAisleX,
            ...((computeBox.col ?? 0) === (sb.col ?? 0) && (sb.row ?? 0) === (computeBox.row ?? 0) + 1 ? { sameColFrac: 0.46 } : { bEnterFrac: diagSbBFrac }),
          });
        }
      }
      const computeLeftSpineStart = v.inGcp
        ? computeBox.col === 1
          ? `M ${computeBox.x + 28} ${computeBox.y + computeBox.h} L ${computeBox.x + 28} ${computeBox.y + computeBox.h + 20} L ${leftSpineX} ${computeBox.y + computeBox.h + 20}`
          : `M ${computeBox.x} ${midYOf(computeBox)} L ${leftSpineX} ${midYOf(computeBox)}`
        : `M ${computeBox.x + Math.round(computeBox.w * 0.5)} ${computeBox.y + computeBox.h} L ${computeBox.x + Math.round(computeBox.w * 0.5)} ${computeBox.y + computeBox.h + 20} L ${leftSpineX} ${computeBox.y + computeBox.h + 20}`;
      if (apMediates && pPos['apigee-edge']) {
        routePri(computeBox, pPos['apigee-edge'], 'flow', ['compute', 'apigee-edge'], {
          pillText: 'Only Apigee URL',
          step: 4,
          spineX: pPos['apigee-edge'].col === 0 ? leftSpineX : colAisleX,
        });
      } else if (mrIngressMediate && apMedTargets.length > 0) {
        const apLaneY = belowRegApUrlY;
        const startStr = computeLeftSpineStart;
        const retTarget = apEdgeBox
          ? { x: apEdgeBox.x + Math.round(apEdgeBox.w * 0.72), y: apEdgeBox.y + apEdgeBox.h + 2, laneY: edgeY + edgeH + 38 }
          : apIngressInRowA
            ? { x: apIngressInRowA.x + apIngressInRowA.w - 30, y: apIngressInRowA.y - 2, laneY: apIngressInRowA.y - 47 }
            : null;
        if (retTarget) {
          wires.push(
            connector(`${startStr} L ${leftSpineX} ${apLaneY} L ${txInternalDrop} ${apLaneY} L ${txInternalDrop} ${retTarget.laneY} L ${retTarget.x} ${retTarget.laneY} L ${retTarget.x} ${retTarget.y}`, 'flow', ['compute', 'apigee-edge'], {
              pill: { x: col1Cx, y: apLaneY, text: 'Only Apigee URL' },
              step: { x: leftSpineX, y: apLaneY, n: 4 },
            }),
          );
        }
      }
      const srcNode = v.apigeeAtIngress && boxes.length ? 'apigee-edge' : 'compute';
      const wKind = v.apigeeAtIngress ? 'flow' : 'gap';
      directOutTargets.forEach((target, idx) => {
        const startStr = computeLeftSpineStart;
        wires.push(
          connector(`${startStr} L ${leftSpineX} ${trunkY} L ${txDirectOut} ${trunkY} L ${txDirectOut} ${target.yMid} L ${z3.cardX - 2} ${target.yMid}`, wKind, [srcNode, target.nodeId], {
            ...drawRagOrDirectPill(target),
            ...(apMedTargets.length === 0 && idx === directOutTargets.length - 1 ? { step: { x: destBadgeX, y: trunkY, n: 5 } } : {}),
          }),
        );
      });
    }

    if (apigeeInRowD && sPos['apigee-edge']) {
      const sAp = sPos['apigee-edge'];
      const sSrcBox = sPos['gateway-out'] ?? sPos.compute;
      if (sSrcBox) {
        const sbX = sSrcBox.x + Math.round(sSrcBox.w / 2);
        const dy = sAp.y - (sSrcBox.y + sSrcBox.h);
        if (dy >= 38 && dy <= 102) {
          wires.push(
            connector(`M ${sbX} ${sSrcBox.y + sSrcBox.h + (v.apigeeExtProcCard ? 2 : 0)} L ${sbX} ${sAp.y - 2}`, 'control', [sPos['gateway-out'] ? 'gateway-out' : 'compute', 'apigee-edge'], {
              bidirectional: v.apigeeExtProcCard,
            }),
          );
        } else {
          const sbSpineX = planeX + priW + 4;
          const syExit = midYOf(sSrcBox);
          const syEntry = midYOf(sAp);
          wires.push(
            connector(`M ${sSrcBox.x - (v.apigeeExtProcCard ? 2 : 0)} ${syExit} L ${sbSpineX} ${syExit} L ${sbSpineX} ${syEntry} L ${sAp.x - 2} ${syEntry}`, 'control', [sPos['gateway-out'] ? 'gateway-out' : 'compute', 'apigee-edge'], {
              bidirectional: v.apigeeExtProcCard,
            }),
          );
        }
      }
    }

    if (apMediates && pPos['apigee-edge']) {
      const ap = pPos['apigee-edge'];
      const apDropX = ap.x + ap.w - 28;
      const trunkYAp = belowRegApPathY;
      const blockedBelowAp = ap.y + ap.h + 44 < trunkYAp;
      const apBypassX = ap.col === 1 ? midTrack2 : colAisleX;
      apMedTargets.forEach((target, idx) => {
        const d = blockedBelowAp
          ? `M ${apDropX} ${ap.y + ap.h} L ${apDropX} ${ap.y + ap.h + 24} L ${apBypassX} ${ap.y + ap.h + 24} L ${apBypassX} ${trunkYAp} L ${txInternalDrop} ${trunkYAp} L ${txInternalDrop} ${target.yMid} L ${z3.cardX - 2} ${target.yMid}`
          : `M ${apDropX} ${ap.y + ap.h} L ${apDropX} ${trunkYAp} L ${txInternalDrop} ${trunkYAp} L ${txInternalDrop} ${target.yMid} L ${z3.cardX - 2} ${target.yMid}`;
        wires.push(
          connector(d, 'flow', ['apigee-edge', target.nodeId], {
            ...(idx === 0
              ? {
                  pill: { x: col1Cx, y: trunkYAp, text: 'Mediated Auth' },
                  step: { x: destBadgeX, y: trunkYAp, n: 5 },
                }
              : {}),
          }),
        );
      });
    } else if (mrIngressMediate && apMedTargets.length > 0) {
      const topOut = apEdgeBox
        ? { sx: apEdgeBox.x + apEdgeBox.w - 16, sy: apEdgeBox.y + apEdgeBox.h, laneY: edgeY + edgeH + 62 }
        : apIngressInRowA
          ? { sx: apIngressInRowA.x + apIngressInRowA.w - 12, sy: apIngressInRowA.y, laneY: apIngressInRowA.y - 47 }
          : null;
      if (topOut) {
        apMedTargets.forEach((target, idx) => {
          wires.push(
            connector(`M ${topOut.sx} ${topOut.sy} L ${topOut.sx} ${topOut.laneY} L ${txInternalDrop} ${topOut.laneY} L ${txInternalDrop} ${target.yMid} L ${z3.cardX - 2} ${target.yMid}`, 'flow', ['apigee-edge', target.nodeId], {
              ...(idx === 0
                ? {
                    pill: { x: col1Cx, y: topOut.laneY, text: 'Mediated Auth' },
                    step: { x: destBadgeX, y: topOut.laneY, n: 5 },
                  }
                : {}),
            }),
          );
        });
      }
    }

    // 12. Durable State (`spanner-dr`: Shared Band 2 OR Regional Primary+Standby)
    if (pPos['spanner-dr']) {
      const spPri = pPos['spanner-dr'];
      const src = pPos.sessions ?? computeBox;
      routePri(src, spPri, 'control', [pPos.sessions ? 'sessions' : 'compute', 'spanner-dr'], {
        pillText: 'State Sync',
        bidirectional: true,
        spineX: spPri.col === 1 ? colAisleX : bypassLeftB,
      });
    } else if (sharedH > 0 && spPos['spanner-dr']) {
      const spDr = spPos['spanner-dr'];
      let spStateTopUsed = null;
      if (pPos.sessions) {
        const ses = pPos.sessions;
        const dropSp = ses.col === 1 ? midTrack0 : colAisleX;
        const safeSpTop = resolveMrTop(sharedBandMeta, spDr, spDr.x + 56);
        spStateTopUsed = safeSpTop;
        const pillX = safeSpTop !== null ? Math.round((dropSp + safeSpTop) / 2) : (spDr.col ?? 0) === 0 ? col0Cx : col1Cx;
        wires.push(
          connector(`M ${ses.x + Math.round(ses.w * 0.6)} ${ses.y + ses.h} L ${ses.x + Math.round(ses.w * 0.6)} ${ses.y + ses.h + 24} L ${dropSp} ${ses.y + ses.h + 24} L ${dropSp} ${shWireLower} ${mrSideTail(spDr, shWireLower, safeSpTop, 0.30)}`, 'control', ['sessions', 'spanner-dr'], {
            pill: { x: pillX, y: shWireLower, text: 'State Sync' },
          }),
        );
      } else {
        const goRightFromCompute = !v.inGcp || (computeBox.col ?? 0) >= 1;
        const spineX = !v.inGcp ? leftSpineX : (computeBox.col ?? 0) >= 1 ? midTrack0 : leftSpineX;
        const prefTargetX = !v.inGcp ? spDr.x + 56 : (computeBox.col ?? 0) >= 1 ? spDr.x + 48 : spDr.x + Math.round(spDr.w * 0.56);
        const safeSpTop = resolveMrTop(sharedBandMeta, spDr, prefTargetX);
        spStateTopUsed = safeSpTop;
        const startX = goRightFromCompute ? computeBox.x + computeBox.w : computeBox.x;
        const startY = midYOf(computeBox);
        const pillX = safeSpTop !== null ? Math.round((spineX + safeSpTop) / 2) : (spDr.col ?? 0) === 0 ? col0Cx : col1Cx;
        wires.push(
          connector(`M ${startX} ${startY} L ${spineX} ${startY} L ${spineX} ${shWireLower} ${mrSideTail(spDr, shWireLower, safeSpTop, 0.30)}`, 'control', ['compute', 'spanner-dr'], {
            pill: { x: pillX, y: shWireLower, text: 'State Sync' },
          }),
        );
      }
      const sbNode = sPos.compute ? 'compute' : 'identity';
      const sbSrc = sPos[sbNode];
      if (sbSrc) {
        const sbY = midYOf(sbSrc);
        const sbCandTop = resolveMrTop(sharedBandMeta, spDr, spDr.x + spDr.w - 22);
        const safeSbTop = sbCandTop !== null && (spStateTopUsed === null || Math.abs(sbCandTop - spStateTopUsed) >= 18) ? sbCandTop : null;
        const sbPillX = Math.min(midTrack0 - 74, col1Cx - 24);
        if (safeSbTop !== null) {
          wires.push(
            connector(`M ${sbSrc.x + sbSrc.w} ${sbY} L ${txStandbyState} ${sbY} L ${txStandbyState} ${shWireUpper} L ${safeSbTop} ${shWireUpper} L ${safeSbTop} ${spDr.y - 2}`, 'control', [sbNode, 'spanner-dr'], {
              pill: { x: sbPillX, y: shWireUpper, text: 'Standby State' },
            }),
          );
        } else if ((spDr.col ?? 0) === 0) {
          const spLeftY = spDr.y + Math.round(spDr.h * 0.72);
          wires.push(
            connector(`M ${sbSrc.x + sbSrc.w} ${sbY} L ${txStandbyState} ${sbY} L ${txStandbyState} ${shWireUpper} L ${leftInnerSpineX} ${shWireUpper} L ${leftInnerSpineX} ${spLeftY} L ${spDr.x - 2} ${spLeftY}`, 'control', [sbNode, 'spanner-dr'], {
              pill: { x: sbPillX, y: shWireUpper, text: 'Standby State' },
            }),
          );
        } else {
          const spRightY = spDr.y + Math.round(spDr.h * 0.32);
          wires.push(
            connector(`M ${sbSrc.x + sbSrc.w} ${sbY} L ${txStandbyState} ${sbY} L ${txStandbyState} ${shWireUpper} L ${mrBandRightSp + 6} ${shWireUpper} L ${mrBandRightSp + 6} ${spRightY} L ${spDr.x + spDr.w + 2} ${spRightY}`, 'control', [sbNode, 'spanner-dr'], {
              pill: { x: sbPillX, y: shWireUpper, text: 'Standby State' },
            }),
          );
        }
      }
    }

    // 13. Band 3 & Regional Catalog: Security, Governance & Encryption + KMS/EKM
    if (pPos.catalog) {
      const catPri = pPos.catalog;
      if (pPos['auth-manager']) {
        const am = pPos['auth-manager'];
        const sameRowCat = (am.row ?? 0) === (catPri.row ?? 0);
        const rowDiffCat = Math.abs((catPri.row ?? 0) - (am.row ?? 0));
        if (sameRowCat && (catPri.row ?? 0) === regRowSpecs.length - 1) {
          const ax = am.x + Math.round(am.w * 0.55);
          const bx = catPri.x + Math.round(catPri.w * 0.5);
          wires.push(
            connector(`M ${ax} ${am.y + am.h + 2} L ${ax} ${belowRegAuthBindY} L ${bx} ${belowRegAuthBindY} L ${bx} ${catPri.y + catPri.h + 2}`, 'control', ['auth-manager', 'catalog'], {
              pill: { x: Math.round((ax + bx) / 2), y: belowRegAuthBindY, text: 'Auth Bind' },
              bidirectional: true,
            }),
          );
        } else if ((catPri.row ?? 0) === regRowSpecs.length - 1 && rowDiffCat >= 2) {
          const ax = am.x + 28;
          const amDropY = am.y + am.h + 47;
          const bx = catPri.x + Math.round(catPri.w * 0.5);
          wires.push(
            connector(`M ${ax} ${am.y + am.h + 2} L ${ax} ${amDropY} L ${bypassLeftA} ${amDropY} L ${bypassLeftA} ${belowRegAuthBindY} L ${bx} ${belowRegAuthBindY} L ${bx} ${catPri.y + catPri.h + 2}`, 'control', ['auth-manager', 'catalog'], {
              pill: { x: bx, y: belowRegAuthBindY, text: 'Auth Bind' },
              bidirectional: true,
            }),
          );
        } else if (am.col === 0 && catPri.col === 1 && (catPri.row ?? 0) === (am.row ?? 0) + 1 && pPos['gateway-out']?.row === am.row && ((v.apigeeExtProcCard || apMediates) && pPos['apigee-edge']?.row === catPri.row || pPos['sandbox-exec']?.row === catPri.row && pPos['sandbox-exec']?.col === 0)) {
          const ax = am.x + 28;
          const bx = catPri.x + catPri.w - 18;
          const abY = am.y + am.h + 53;
          wires.push(
            connector(`M ${ax} ${am.y + am.h + 2} L ${ax} ${abY} L ${bx} ${abY} L ${bx} ${catPri.y - 2}`, 'control', ['auth-manager', 'catalog'], {
              pill: { x: Math.round(catPri.x + catPri.w * 0.5), y: abY, text: 'Auth Bind' },
              bidirectional: true,
            }),
          );
        } else {
          const amDiagRight = am.col === 0 && catPri.col === 1 && (catPri.row ?? 0) === (am.row ?? 0) + 1;
          const avoidOtlpCat = rowDiffCat >= 2 && pPos['cloud-trace-log']?.row === catPri.row && pPos['eval-engine']?.row === (catPri.row ?? 0) + 1;
          if (avoidOtlpCat) {
            const ax = am.x + 28;
            const amDropY = am.y + am.h + 47;
            const abLaneY = pPos['apigee-edge']?.row === (catPri.row ?? 0) - 1 ? pPos['apigee-edge'].y + pPos['apigee-edge'].h + 38 : catPri.y - 56;
            const bx = catPri.x + catPri.w - 38;
            const abPillStart = pPos['gateway-out']?.row === (catPri.row ?? 0) - 1 && spPos['access-uap'] ? pPos['gateway-out'].x + 48 : bypassLeftA;
            wires.push(
              connector(`M ${ax} ${am.y + am.h + 2} L ${ax} ${amDropY} L ${bypassLeftA} ${amDropY} L ${bypassLeftA} ${abLaneY} L ${bx} ${abLaneY} L ${bx} ${catPri.y - 2}`, 'control', ['auth-manager', 'catalog'], {
                pill: { x: Math.round((abPillStart + bx) / 2), y: abLaneY, text: 'Auth Bind' },
                bidirectional: true,
              }),
            );
          } else {
            routePri(am, catPri, 'control', ['auth-manager', 'catalog'], {
              pillText: 'Auth Bind',
              bidirectional: true,
              ...(sameRowCat ? { laneBelow: true } : {}),
              ...(amDiagRight ? { aExitFrac: 0.85 } : {}),
            });
          }
        }
      } else if (spPos['auth-manager']) {
        const amBand = spPos['auth-manager'];
        const amCx = Math.round(amBand.x + amBand.w * 0.5);
        const catDropY = regBottom + 20;
        const safeCatAm = resolveMrTop(govBandMeta, amBand, amCx);
        wires.push(
          connector(`M ${catPri.x + 48} ${catPri.y + catPri.h + 2} L ${catPri.x + 48} ${catDropY} L ${leftSpineX} ${catDropY} L ${leftSpineX} ${govWireTop} ${mrSideTail(amBand, govWireTop, safeCatAm, 0.72)}`, 'control', ['auth-manager', 'catalog'], {
            pill: { x: safeCatAm ?? ((amBand.col ?? 0) === 0 ? col0Cx : col1Cx), y: govWireTop, text: 'Auth Bind' },
            bidirectional: true,
          }),
        );
      } else if (!pPos['gateway-out']) {
        if (!v.inGcp && pPos['cloud-trace-log']?.row === catPri.row) {
          const isCatBot = (catPri.row ?? 0) === regRowSpecs.length - 1;
          const catEntryX = isCatBot ? catPri.x + Math.round(catPri.w * 0.5) : catPri.x + 88;
          const toolLaneY = isCatBot ? belowRegToolRegY : catPri.y + catPri.h + 47;
          const toolPillX = isCatBot ? Math.round((clientBridgeX - 4 + catEntryX) / 2) : catPri.x + 36;
          wires.push(
            connector(`M ${computeBox.x + computeBox.w} ${midYOf(computeBox)} L ${clientBridgeX - 4} ${midYOf(computeBox)} L ${clientBridgeX - 4} ${toolLaneY} L ${catEntryX} ${toolLaneY} L ${catEntryX} ${catPri.y + catPri.h + 2}`, 'control', ['compute', 'catalog'], {
              pill: { x: toolPillX, y: toolLaneY, text: 'Tool Reg' },
            }),
          );
        } else {
          routePri(computeBox, catPri, 'control', ['compute', 'catalog'], { pillText: 'Tool Reg' });
        }
      }
      if (apMediates && pPos['apigee-edge']) {
        const apP = pPos['apigee-edge'];
        const sameRowCat = (apP.row ?? 0) === (catPri.row ?? 0);
        if (sameRowCat && needBelowRegApSync) {
          const apOutX = apP.x + Math.round(apP.w * 0.55);
          const catInX = catPri.x + Math.round(catPri.w * 0.5);
          wires.push(
            connector(`M ${apOutX} ${apP.y + apP.h + 2} L ${apOutX} ${belowRegApSyncY} L ${catInX} ${belowRegApSyncY} L ${catInX} ${catPri.y + catPri.h + 2}`, 'control', ['apigee-edge', 'catalog'], {
              pill: { x: colAisleX, y: belowRegApSyncY, text: plan.inputs.allowPreview ? 'MCP Sync (Prev)' : 'Manual Reg' },
              bidirectional: true,
            }),
          );
        } else {
          const mcpAvoidUap = !sameRowCat && catPri.col === 0 && (apP.col ?? 0) === 1 && pPos['gateway-out']?.col === 0 && (pPos['gateway-out'].row ?? 0) === (apP.row ?? 0);
          const mcpDiag = !sameRowCat && catPri.col === 0 && (apP.col ?? 0) === 1;
          const mcpAvoidOtlp = mcpDiag && pPos['cloud-trace-log']?.row === catPri.row && pPos['eval-engine']?.row === (catPri.row ?? 0) + 1;
          if (mcpAvoidOtlp) {
            const ax = apP.x + Math.round(apP.w * 0.80);
            const bx = catPri.x + catPri.w - 14;
            const mcpLaneY = apP.y + apP.h + 38;
            wires.push(
              connector(`M ${ax} ${apP.y + apP.h + 2} L ${ax} ${mcpLaneY} L ${bx} ${mcpLaneY} L ${bx} ${catPri.y - 2}`, 'control', ['apigee-edge', 'catalog'], {
                pill: { x: Math.round((ax + bx) / 2), y: mcpLaneY, text: plan.inputs.allowPreview ? 'MCP Sync (Prev)' : 'Manual Reg' },
                bidirectional: true,
              }),
            );
          } else {
            routePri(apP, catPri, 'control', ['apigee-edge', 'catalog'], {
              pillText: plan.inputs.allowPreview ? 'MCP Sync (Prev)' : 'Manual Reg',
              bidirectional: true,
              ...(sameRowCat ? { laneBelow: true } : {}),
              ...(mcpDiag ? { aExitFrac: 0.80, pillShiftX: 80, ...(mcpAvoidUap ? { bEnterFrac: 0.85 } : {}) } : {}),
            });
          }
        }
      }
    }
    if (govH > 0) {
      if (spPos['access-uap'] && pPos['gateway-out']) {
        const uapBox = spPos['access-uap'];
        const uapCx = Math.round(uapBox.x + 76);
        const pgw = pPos['gateway-out'];
        const sgw = sPos['gateway-out'];
        const uapDrop = pgw.col === 0 ? bypassLeftA : midTrack3;
        const pgwBot = pgw.y + pgw.h + 47;
        const pgwEntryX = pgw.col === 1 && pPos['auth-manager']?.row === pgw.row ? pgw.x + pgw.w - 28 : pgw.x + 48;
        const safeUapTop = resolveMrTop(govBandMeta, uapBox, uapCx);
        if (safeUapTop !== null) {
          wires.push(
            connector(`M ${safeUapTop} ${uapBox.y} L ${safeUapTop} ${govWireTop} L ${uapDrop} ${govWireTop} L ${uapDrop} ${pgwBot} L ${pgwEntryX} ${pgwBot} L ${pgwEntryX} ${pgw.y + pgw.h + 2}`, 'control', ['access-uap', 'gateway-out'], {
              pill: { x: safeUapTop, y: govWireTop, text: 'Global UAP' },
            }),
          );
        } else if (pgw.col === 0 && (uapBox.col ?? 0) === 0) {
          wires.push(
            connector(`M ${uapBox.x + uapBox.w} ${uapBox.y + 24} L ${colAisleX} ${uapBox.y + 24} L ${colAisleX} ${govWireTop} L ${leftSpineX} ${govWireTop} L ${leftSpineX} ${pgwBot} L ${pgwEntryX} ${pgwBot} L ${pgwEntryX} ${pgw.y + pgw.h + 2}`, 'control', ['access-uap', 'gateway-out'], {
              pill: { x: col0Cx, y: govWireTop, text: 'Global UAP' },
            }),
          );
        } else {
          const uSp = (uapBox.col ?? 0) === 0 ? leftSpineX : mrBandRightSp;
          const uSx = (uapBox.col ?? 0) === 0 ? uapBox.x : uapBox.x + uapBox.w;
          const uColSp = uSp === bypassLeftA || uSp === leftSpineX ? (pgw.col === 0 ? colAisleX : uapDrop) : uapDrop;
          wires.push(
            connector(`M ${uSx} ${uapBox.y + 28} L ${uSp} ${uapBox.y + 28} L ${uSp} ${govWireTop} L ${uColSp} ${govWireTop} L ${uColSp} ${pgwBot} L ${pgwEntryX} ${pgwBot} L ${pgwEntryX} ${pgw.y + pgw.h + 2}`, 'control', ['access-uap', 'gateway-out'], {
              pill: { x: col0Cx, y: govWireTop, text: 'Global UAP' },
            }),
          );
        }
        if (sgw) {
          const crossBandY = sharedH > 0 ? shWireUpper : govWireTop;
          const mirCand = resolveMrTop(govBandMeta, uapBox, uapCx + 68);
          const safeMirTop = mirCand !== null && (safeUapTop === null || Math.abs(mirCand - safeUapTop) >= 18) ? mirCand : null;
          if (safeMirTop !== null) {
            wires.push(
              connector(`M ${safeMirTop} ${uapBox.y} L ${safeMirTop} ${govWireTop} L ${txMirroredUap} ${govWireTop} L ${txMirroredUap} ${crossBandY} L ${midTrack0} ${crossBandY} L ${midTrack0} ${midYOf(sgw)} L ${sgw.x - 2} ${midYOf(sgw)}`, 'control', ['access-uap', 'gateway-out'], {
                pill: { x: col1Cx, y: govWireTop, text: 'Mirrored UAP' },
              }),
            );
          } else {
            const mirSpX = govBand.slots.length === 1 ? mrBandRightSp : safeUapTop === null && pgw.col === 0 && (uapBox.col ?? 0) === 0 ? colAisleX + 6 : colAisleX;
            const mirStartY = safeUapTop === null && pgw.col === 0 && (uapBox.col ?? 0) === 0 && govBand.slots.length > 1 ? uapBox.y + 54 : uapBox.y + 28;
            wires.push(
              connector(`M ${uapBox.x + uapBox.w} ${mirStartY} L ${mirSpX} ${mirStartY} L ${mirSpX} ${govWireTop} L ${txMirroredUap} ${govWireTop} L ${txMirroredUap} ${crossBandY} L ${midTrack0} ${crossBandY} L ${midTrack0} ${midYOf(sgw)} L ${sgw.x - 2} ${midYOf(sgw)}`, 'control', ['access-uap', 'gateway-out'], {
                pill: { x: col1Cx, y: govWireTop, text: 'Mirrored UAP' },
              }),
            );
          }
        }
      }
      if (spPos.catalog) {
        const catBox = spPos.catalog;
        const catCx = Math.round(catBox.x + catBox.w / 2);
        const catInRow2 = catBox.y > govY + 80;
        const catLaneY = catInRow2 ? catBox.y - 47 : govWireBot;
        const safeCatTop = resolveMrTop(govBandMeta, catBox, catCx);
        if (pPos['auth-manager']) {
          const am = pPos['auth-manager'];
          const dropSp = catBox.col === 0 ? leftSpineX : txInternalDrop;
          const amDropY = am.y + am.h + 47;
          wires.push(
            connector(`M ${am.x + 32} ${am.y + am.h + 2} L ${am.x + 32} ${amDropY} L ${dropSp} ${amDropY} L ${dropSp} ${catLaneY} ${mrSideTail(catBox, catLaneY, safeCatTop, 0.32)}`, 'control', ['auth-manager', 'catalog'], {
              pill: { x: safeCatTop ?? ((catBox.col ?? 0) === 0 ? col0Cx : col1Cx), y: catLaneY, text: 'Auth Bind' },
              bidirectional: true,
            }),
          );
        } else if (spPos['auth-manager']) {
          const amBand = spPos['auth-manager'];
          if (Math.abs(catBox.y - amBand.y) < 10) {
            const laneY = govWireTop;
            const safeAmTop = resolveMrTop(govBandMeta, amBand, Math.round(amBand.x + amBand.w * 0.5));
            const startSeg = safeCatTop !== null
              ? `M ${safeCatTop} ${catBox.y + 2} L ${safeCatTop} ${laneY}`
              : `M ${catBox.col === 0 ? catBox.x : catBox.x + catBox.w} ${catBox.y + 28} L ${catBox.col === 0 ? leftSpineX : mrBandRightSp} ${catBox.y + 28} L ${catBox.col === 0 ? leftSpineX : mrBandRightSp} ${laneY}`;
            wires.push(
              connector(`${startSeg} ${mrSideTail(amBand, laneY, safeAmTop, 0.35)}`, 'control', ['auth-manager', 'catalog'], {
                pill: { x: Math.round(((safeCatTop ?? catCx) + (safeAmTop ?? amBand.x + amBand.w * 0.5)) / 2), y: laneY, text: 'Auth Bind' },
                bidirectional: true,
              }),
            );
          } else {
            const laneY = catBox.y + catBox.h + 47;
            const amCx = Math.round(amBand.x + amBand.w * 0.5);
            wires.push(
              connector(`M ${catCx} ${catBox.y + catBox.h + 2} L ${catCx} ${laneY} L ${amCx} ${laneY} L ${amCx} ${amBand.y - 2}`, 'control', ['auth-manager', 'catalog'], {
                pill: { x: Math.round((catCx + amCx) / 2), y: laneY, text: 'Auth Bind' },
                bidirectional: true,
              }),
            );
          }
        } else if (!pPos['gateway-out']) {
          const fallbackSrc = v.apigeeAtIngress && boxes.some((b) => b.id === 'apigee-edge') ? 'apigee-edge' : 'compute';
          const fallbackLabel = fallbackSrc === 'apigee-edge' ? 'Tool Policy' : 'Tool Reg';
          const srcX = computeBox.x + computeBox.w - 18;
          const dropSp = catBox.col === 0 ? leftSpineX : midTrack3;
          const prefTx = catBox.col === 0 ? catBox.x + catBox.w - 30 : catCx;
          const safeToolTop = resolveMrTop(govBandMeta, catBox, prefTx);
          const toolPillX = safeToolTop === null
            ? ((catBox.col ?? 0) === 0 ? col0Cx : col1Cx)
            : catBox.col === 0 ? Math.round((dropSp + safeToolTop) / 2) : safeToolTop;
          wires.push(
            connector(`M ${srcX} ${computeBox.y + computeBox.h + (fallbackSrc === 'apigee-edge' ? 2 : 0)} L ${srcX} ${computeBox.y + computeBox.h + 47} L ${dropSp} ${computeBox.y + computeBox.h + 47} L ${dropSp} ${catLaneY} ${mrSideTail(catBox, catLaneY, safeToolTop, 0.32)}`, 'control', [fallbackSrc, 'catalog'], {
              pill: { x: toolPillX, y: catLaneY, text: fallbackLabel },
              bidirectional: fallbackSrc === 'apigee-edge',
            }),
          );
        }
        if (apMediates && pPos['apigee-edge']) {
          const ap = pPos['apigee-edge'];
          const apSyncX = ap.x + ap.w - 18;
          const apRowSpec = regRowSpecs[ap.row ?? 0];
          const apRowBot = apRowSpec ? apRowSpec.y + apRowSpec.h : ap.y + ap.h;
          const apSyncLaneY = apRowBot + 62;
          const prefCatSyncX = catBox.col === 0 ? catBox.x + catBox.w - 28 : Math.min(catBox.x + catBox.w - 36, Math.round(catBox.x + catBox.w * 0.65));
          const candSyncTop = resolveMrTop(govBandMeta, catBox, prefCatSyncX);
          const safeSyncTop = candSyncTop !== null && (safeCatTop === null || Math.abs(candSyncTop - safeCatTop) >= 18 || Boolean(spPos['auth-manager'])) ? candSyncTop : null;
          const hasBotCatPill = !spPos['auth-manager'] && (Boolean(pPos['auth-manager']) || !pPos['gateway-out']);
          const syncOnBot = !hasBotCatPill || catBox.col === 1;
          const syncPillY = syncOnBot ? catLaneY : govWireTop;
          const dropSp = hasBotCatPill && catBox.col === 1 ? leftSpineX : catBox.col === 0 ? leftSpineX : txInternalDrop;
          const syncPillX = hasBotCatPill && catBox.col === 1 ? col0Cx : Math.min(catCx, planeX + priW - 76);
          wires.push(
            connector(`M ${apSyncX} ${ap.y + ap.h + 2} L ${apSyncX} ${apSyncLaneY} L ${dropSp} ${apSyncLaneY} L ${dropSp} ${syncPillY} ${mrSideTail(catBox, syncPillY, safeSyncTop, 0.72)}`, 'control', ['apigee-edge', 'catalog'], {
              pill: { x: syncPillX, y: syncPillY, text: plan.inputs.allowPreview ? 'MCP Sync (Prev)' : 'Manual Reg' },
              bidirectional: true,
            }),
          );
        }
      }
      if (spPos['kms-ekm']) {
        const kmsBox = spPos['kms-ekm'];
        const kmsInRow2 = kmsBox.y > govY + 80;
        const kmsX = Math.round(kmsBox.x + kmsBox.w * 0.7);
        const safeKmsOut = resolveMrTop(govBandMeta, kmsBox, kmsX);
        const target = spPos['spanner-dr'] ? 'spanner-dr' : pPos['spanner-dr'] ? 'spanner-dr' : spPos['secret-manager'] ? 'secret-manager' : pPos['secret-manager'] ? 'secret-manager' : 'compute';
        const tBox = spPos[target] || pPos[target];
        if (tBox) {
          const keyLabel = plan.inputs.encryption === 'ekm' ? 'EKM' : 'CMEK';
          const kmsSideOutX = (kmsBox.col ?? 0) === 0 ? kmsBox.x : kmsBox.x + kmsBox.w;
          const kmsSideOutSp = (kmsBox.col ?? 0) === 0 ? leftSpineX : mrBandRightSp;
          if (spPos[target] && target !== 'spanner-dr' && Math.abs(tBox.y - kmsBox.y) < 10) {
            const fromRight = tBox.x < kmsBox.x;
            wires.push(connector(`M ${fromRight ? tBox.x + tBox.w : tBox.x} ${midYOf(tBox)} L ${fromRight ? kmsBox.x - 2 : kmsBox.x + kmsBox.w + 2} ${midYOf(kmsBox)}`, 'control', ['kms-ekm', target]));
          } else if (spPos[target] && target !== 'spanner-dr') {
            const laneY = tBox.y + tBox.h + 47;
            wires.push(connector(`M ${kmsX} ${kmsBox.y} L ${kmsX} ${laneY} L ${Math.round(tBox.x + tBox.w * 0.5)} ${laneY} L ${Math.round(tBox.x + tBox.w * 0.5)} ${tBox.y + tBox.h + 2}`, 'control', ['kms-ekm', target]));
          } else if (target === 'spanner-dr' && spPos['spanner-dr']) {
            const kmsUp = kmsInRow2
              ? `M ${kmsBox.x} ${midYOf(kmsBox)} L ${leftSpineX} ${midYOf(kmsBox)} L ${leftSpineX} ${govWireBot}`
              : safeKmsOut !== null
                ? `M ${safeKmsOut} ${kmsBox.y} L ${safeKmsOut} ${govWireBot}`
                : `M ${kmsSideOutX} ${kmsBox.y + 28} L ${kmsSideOutSp} ${kmsBox.y + 28} L ${kmsSideOutSp} ${govWireBot}`;
            const kStartRef = kmsInRow2 ? leftSpineX : safeKmsOut ?? kmsSideOutSp;
            wires.push(
              connector(`${kmsUp} L ${tBox.x + 56} ${govWireBot} L ${tBox.x + 56} ${tBox.y + tBox.h + 2}`, 'control', ['kms-ekm', 'spanner-dr'], {
                pill: { x: kmsInRow2 || safeKmsOut === null ? Math.round(tBox.x + tBox.w * 0.5) : Math.round((tBox.x + 56 + kStartRef) / 2), y: govWireBot, text: keyLabel },
              }),
            );
          } else {
            const kmsUp = kmsInRow2
              ? `M ${kmsBox.x} ${midYOf(kmsBox)} L ${leftSpineX} ${midYOf(kmsBox)}`
              : safeKmsOut !== null
                ? `M ${safeKmsOut} ${kmsBox.y} L ${safeKmsOut} ${govWireTop} L ${leftSpineX} ${govWireTop}`
                : kmsSideOutSp === leftSpineX
                  ? `M ${kmsSideOutX} ${kmsBox.y + 28} L ${leftSpineX} ${kmsBox.y + 28}`
                  : `M ${kmsSideOutX} ${kmsBox.y + 28} L ${kmsSideOutSp} ${kmsBox.y + 28} L ${kmsSideOutSp} ${govWireTop} L ${leftSpineX} ${govWireTop}`;
            const tBotY = tBox.y + tBox.h + 47;
            const pillSpanX = kmsInRow2 || (safeKmsOut === null && kmsSideOutSp === leftSpineX) ? tBotY : govWireTop;
            const pillCenterX =
              kmsInRow2 || (safeKmsOut === null && kmsSideOutSp === leftSpineX)
                ? Math.round((leftSpineX + tBox.x + tBox.w - 30) / 2)
                : safeKmsOut !== null
                  ? safeKmsOut
                  : col0Cx;
            const tEntX = pillSpanX === tBotY && safeKmsOut === null ? tBox.x + tBox.w - 30 : tBox.x + 48;
            wires.push(
              connector(`${kmsUp} L ${leftSpineX} ${tBotY} L ${tEntX} ${tBotY} L ${tEntX} ${tBox.y + tBox.h + 2}`, 'control', ['kms-ekm', target], {
                pill: { x: pillCenterX, y: pillSpanX, text: keyLabel },
              }),
            );
          }
        }
        if (v.hasExternalCustodyEkm && z3Out.ekmMidY !== null) {
          const kmsOutX = kmsBox.x + kmsBox.w - 20;
          const govExitY = govY + govH + 24;
          wires.push(
            connector(`M ${kmsOutX} ${kmsBox.y + kmsBox.h} L ${kmsOutX} ${govExitY} L ${txEkm} ${govExitY} L ${txEkm} ${z3Out.ekmMidY} L ${z3.cardX - 2} ${z3Out.ekmMidY}`, 'control', ['kms-ekm', 'ekm-custody'], {
              pill: { x: col1Cx, y: govExitY, text: 'EKM TLS' },
            }),
          );
        }
      }
    }

    // 14. Regional KMS/EKM wiring (`needsStandby('kms-ekm')`)
    if (pPos['kms-ekm']) {
      const kmsP = pPos['kms-ekm'];
      const keyLabel = plan.inputs.encryption === 'ekm' ? 'EKM' : 'CMEK';
      const target = pPos['secret-manager'] ? 'secret-manager' : pPos['spanner-dr'] ? 'spanner-dr' : spPos['spanner-dr'] ? 'spanner-dr' : spPos['secret-manager'] ? 'secret-manager' : 'compute';
      const tBox = pPos[target] || spPos[target];
      if (tBox) {
        if (pPos[target] && target !== 'compute') {
          const samePriRow = (kmsP.row ?? 0) === (tBox.row ?? 0);
          if (target === 'secret-manager' && samePriRow && (kmsP.row ?? 0) === regRowSpecs.length - 1) {
            const kSx = kmsP.x + Math.round(kmsP.w * 0.55);
            const tSx = tBox.x + Math.round(tBox.w * 0.5);
            wires.push(
              connector(`M ${kSx} ${kmsP.y + kmsP.h} L ${kSx} ${belowRegKmsSmY} L ${tSx} ${belowRegKmsSmY} L ${tSx} ${tBox.y + tBox.h + 2}`, 'control', ['kms-ekm', target], {
                pill: { x: Math.round((kSx + tSx) / 2), y: belowRegKmsSmY, text: keyLabel },
              }),
            );
          } else {
            routePri(kmsP, tBox, 'control', ['kms-ekm', target], {
              pillText: keyLabel,
              spineX: kmsP.col === 1 ? midTrack1 : bypassLeftB,
              laneBelow: target === 'secret-manager' && samePriRow,
            });
          }
        } else if (target === 'spanner-dr' && spPos['spanner-dr']) {
          const dropSp = kmsP.col === 1 ? midTrack2 : colAisleX;
          const kTargetX = tBox.x + tBox.w - 30;
          const safeKSpTop = resolveMrTop(sharedBandMeta, tBox, kTargetX);
          if (safeKSpTop !== null) {
            wires.push(
              connector(`M ${kmsP.x + 56} ${kmsP.y + kmsP.h} L ${kmsP.x + 56} ${kmsP.y + kmsP.h + 24} L ${dropSp} ${kmsP.y + kmsP.h + 24} L ${dropSp} ${shWireUpper} L ${safeKSpTop} ${shWireUpper} L ${safeKSpTop} ${tBox.y - 2}`, 'control', ['kms-ekm', 'spanner-dr'], {
                pill: { x: safeKSpTop, y: shWireUpper, text: keyLabel },
              }),
            );
          } else {
            const spKSideY = tBox.y + Math.round(tBox.h * 0.72);
            const kSideSp = (tBox.col ?? 0) === 0 ? leftSpineX : txStandbyState - 6;
            const kSideEndX = (tBox.col ?? 0) === 0 ? tBox.x - 2 : tBox.x + tBox.w + 2;
            wires.push(
              connector(`M ${kmsP.x + 56} ${kmsP.y + kmsP.h} L ${kmsP.x + 56} ${kmsP.y + kmsP.h + 24} L ${dropSp} ${kmsP.y + kmsP.h + 24} L ${dropSp} ${shWireUpper} L ${kSideSp} ${shWireUpper} L ${kSideSp} ${spKSideY} L ${kSideEndX} ${spKSideY}`, 'control', ['kms-ekm', 'spanner-dr'], {
                pill: { x: col1Cx, y: shWireUpper, text: keyLabel },
              }),
            );
          }
        } else if (spPos['secret-manager']) {
          const smInRow2 = tBox.y > govY + 80;
          const smCx = Math.round(tBox.x + tBox.w * 0.5);
          const safeKSmTop = resolveMrTop(govBandMeta, tBox, smCx);
          const dropSp = (tBox.col ?? 0) >= 1 ? txInternalDrop : leftSpineX;
          const smPath = smInRow2 && (tBox.col ?? 0) >= 1
            ? `M ${kmsP.x + 56} ${kmsP.y + kmsP.h} L ${kmsP.x + 56} ${kmsP.y + kmsP.h + 24} L ${dropSp} ${kmsP.y + kmsP.h + 24} L ${dropSp} ${midYOf(tBox)} L ${tBox.x + tBox.w + 2} ${midYOf(tBox)}`
            : `M ${kmsP.x + 56} ${kmsP.y + kmsP.h} L ${kmsP.x + 56} ${kmsP.y + kmsP.h + 24} L ${dropSp} ${kmsP.y + kmsP.h + 24} L ${dropSp} ${govWireTop} ${mrSideTail(tBox, govWireTop, safeKSmTop, 0.70)}`;
          wires.push(
            connector(smPath, 'control', ['kms-ekm', 'secret-manager'], {
              pill: { x: safeKSmTop ?? col1Cx, y: govWireTop, text: keyLabel },
            }),
          );
        } else {
          routePri(kmsP, computeBox, 'control', ['kms-ekm', 'compute'], {
            pillText: keyLabel,
            spineX: kmsP.col === 0 ? bypassLeftB : midTrack1,
          });
        }
      }
      if (v.hasExternalCustodyEkm && z3Out.ekmMidY !== null) {
        const kmsOutX = kmsP.x + kmsP.w - 24;
        const dropSp = kmsP.col === 1 ? midTrack3 : colAisleX;
        const ekmExitY = kmsP.y + kmsP.h + 20;
        wires.push(
          connector(`M ${kmsOutX} ${kmsP.y + kmsP.h} L ${kmsOutX} ${ekmExitY} L ${dropSp} ${ekmExitY} L ${dropSp} ${belowRegEkmY} L ${txEkm} ${belowRegEkmY} L ${txEkm} ${z3Out.ekmMidY} L ${z3.cardX - 2} ${z3Out.ekmMidY}`, 'control', ['kms-ekm', 'ekm-custody'], {
            pill: { x: col1Cx, y: belowRegEkmY, text: 'EKM TLS' },
          }),
        );
      }
    }

    // 15. Observability, Online Monitor & SIEM
    const traceBox = pPos['cloud-trace-log'] || spPos['cloud-trace-log'];
    const evalBox = pPos['eval-engine'] || spPos['eval-engine'];
    if (traceBox) {
      const trRegional = Boolean(pPos['cloud-trace-log']);
      const evRegional = Boolean(pPos['eval-engine']);
      const trCx = Math.round(traceBox.x + traceBox.w / 2);
      const otlpStartY = computeBox.y + computeBox.h - 18;
      const useBelowOtlp = trRegional && (traceBox.row ?? 0) === regRowSpecs.length - 1 && (pPos.catalog?.row === traceBox.row || pPos['sandbox-exec']?.row === traceBox.row);
      const shiftOtlpForMcpSync = !useBelowOtlp && trRegional && pPos.catalog?.row === traceBox.row && pPos['eval-engine']?.row === (traceBox.row ?? 0) + 1 && (apMediates || v.apigeeExtProcCard) && pPos['apigee-edge']?.col === 1;
      const otlpSbRagOther = !useBelowOtlp && !v.inGcp && trRegional && (traceBox.row ?? 0) === 1 && v.hasInVpcRag && pPos['rag-grounding']?.row === 0 && plan.inputs.sandbox && pPos['sandbox-exec']?.row === 1;
      const otlpLaneY = useBelowOtlp ? belowRegOtlpY : shiftOtlpForMcpSync ? traceBox.y - 38 : otlpSbRagOther ? traceBox.y - 66 : trRegional ? traceBox.y - 47 : obsWireLower;
      const idAboveTrace = trRegional && pPos.identity && pPos.identity.col === 1 && traceBox.row === (pPos.identity.row ?? 0) + 1;
      const otlpEndX = useBelowOtlp
        ? traceBox.x + Math.round(traceBox.w * 0.5)
        : trRegional
          ? (traceBox.col === 1 && idAboveTrace ? traceBox.x + 28 : traceBox.x + traceBox.w - 28)
          : traceBox.x + 52;
      const safeOtlpTop = trRegional ? (useBelowOtlp ? otlpEndX : resolveMrTop(regBandMeta, traceBox, otlpEndX)) : resolveMrTop(obsBandMeta, traceBox, otlpEndX);
      const otlpStepX = !v.inGcp && trRegional ? leftSpineX + 36 : leftSpineX;
      const otlpSideSp = (traceBox.col ?? 0) === 0 ? colAisleX : mrBandRightSp;
      const otlpSafePillX = useBelowOtlp
        ? Math.max(otlpSpineX + 44, traceBox.x + 44)
        : trRegional
          ? Math.min((safeOtlpTop ?? otlpSideSp) - 44, Math.max(otlpStepX + 44, Math.round(traceBox.x + traceBox.w * 0.45)))
          : Math.round((otlpSpineX + (safeOtlpTop ?? otlpEndX)) / 2);
      const otlpEndY = useBelowOtlp ? traceBox.y + traceBox.h + 2 : traceBox.y - 2;
      if (useBelowOtlp || safeOtlpTop !== null) {
        const useEndX = safeOtlpTop ?? otlpEndX;
        wires.push(
          connector(`M ${otlpSpineX} ${otlpStartY} L ${otlpSpineX} ${otlpLaneY} L ${useEndX} ${otlpLaneY} L ${useEndX} ${otlpEndY}`, 'control', ['compute', 'cloud-trace-log'], {
            pill: { x: otlpSafePillX, y: otlpLaneY, text: 'OTLP' },
            step: { x: otlpStepX, y: otlpLaneY, n: 6 },
          }),
        );
      } else if (trRegional) {
        wires.push(
          connector(`M ${otlpSpineX} ${otlpStartY} L ${otlpSpineX} ${otlpLaneY} L ${otlpSideSp} ${otlpLaneY} L ${otlpSideSp} ${traceBox.y + 24} L ${traceBox.x + traceBox.w + 2} ${traceBox.y + 24}`, 'control', ['compute', 'cloud-trace-log'], {
            pill: { x: otlpSafePillX, y: otlpLaneY, text: 'OTLP' },
            step: { x: otlpStepX, y: otlpLaneY, n: 6 },
          }),
        );
      } else {
        const otlpBotY = traceBox.y + traceBox.h + 38;
        const otlpBotX = traceBox.x + 64;
        wires.push(
          connector(`M ${otlpSpineX} ${otlpStartY} L ${otlpSpineX} ${otlpBotY} L ${otlpBotX} ${otlpBotY} L ${otlpBotX} ${traceBox.y + traceBox.h + 2}`, 'control', ['compute', 'cloud-trace-log'], {
            pill: { x: Math.max(gcpX + 36, Math.round((otlpSpineX + otlpBotX) / 2)), y: otlpBotY, text: 'OTLP' },
            step: { x: otlpStepX, y: otlpLaneY, n: 6 },
          }),
        );
      }

      if (v.hasEvalEngine && evalBox) {
        const isOnlineEval = plan.inputs.evalMode === 'online-offline' && evOptId !== 'eval-byo-oss';
        const isByoOss = evOptId === 'eval-byo-oss';
        const spanText = isOnlineEval ? 'Sampled Traces (~10m)' : isByoOss ? 'CI/CD Input' : 'Historical Traces';
        const avoidToolRegEval = !v.inGcp && pPos.catalog?.row === traceBox.row;
        if (trRegional && evRegional) {
          if (isOnlineEval && (traceBox.row ?? 0) !== (evalBox.row ?? 0)) {
            const topRow = (traceBox.row ?? 0) < (evalBox.row ?? 0);
            if (topRow) {
              const tOutX = traceBox.x + 28;
              const eInX = avoidToolRegEval ? evalBox.x + evalBox.w - 58 : evalBox.x + 48;
              const downLaneY = traceBox.y + traceBox.h + 22;
              const scoreLaneY = pPos['apigee-edge']?.row === traceBox.row && spPos['model-armor'] ? evalBox.y - 36 : evalBox.y - 50;
              const eOutX = evalBox.x + evalBox.w - 30;
              const tInX = traceBox.x + traceBox.w - 30;
              wires.push(
                connector(`M ${tOutX} ${traceBox.y + traceBox.h} L ${tOutX} ${downLaneY} L ${eInX} ${downLaneY} L ${eInX} ${evalBox.y - 2}`, 'control', ['cloud-trace-log', 'eval-engine']),
                connector(`M ${eOutX} ${evalBox.y} L ${eOutX} ${scoreLaneY} L ${tInX} ${scoreLaneY} L ${tInX} ${traceBox.y + traceBox.h + 2}`, 'control', ['eval-engine', 'cloud-trace-log'], {
                  pill: { x: colAisleX, y: scoreLaneY, text: 'Scores → Mon.' },
                }),
              );
            } else {
              routePri(traceBox, evalBox, 'control', ['cloud-trace-log', 'eval-engine']);
              routePri(evalBox, traceBox, 'control', ['eval-engine', 'cloud-trace-log'], { pillText: 'Scores → Mon.', laneBelow: true });
            }
          } else {
            routePri(traceBox, evalBox, 'control', ['cloud-trace-log', 'eval-engine'], avoidToolRegEval ? { bEnterFrac: 0.72 } : {});
            if (isOnlineEval) {
              if (needBelowRegScores) {
                const evX = evalBox.x + Math.round(evalBox.w * 0.55);
                const trScoreX = traceBox.x + Math.round(traceBox.w * 0.5);
                wires.push(
                  connector(`M ${evX} ${evalBox.y + evalBox.h} L ${evX} ${belowRegScoresY} L ${trScoreX} ${belowRegScoresY} L ${trScoreX} ${traceBox.y + traceBox.h + 2}`, 'control', ['eval-engine', 'cloud-trace-log'], {
                    pill: { x: colAisleX, y: belowRegScoresY, text: 'Scores → Mon.' },
                  }),
                );
              } else {
                routePri(evalBox, traceBox, 'control', ['eval-engine', 'cloud-trace-log'], {
                  pillText: 'Scores → Mon.',
                  laneBelow: true,
                });
              }
            }
          }
        } else if (!trRegional && evRegional) {
          const evCx = Math.round(evalBox.x + evalBox.w * 0.55);
          const safeTrOut = resolveMrTop(obsBandMeta, traceBox, trCx - 16);
          const trStartSeg = safeTrOut !== null
            ? `M ${safeTrOut} ${traceBox.y + 2} L ${safeTrOut} ${obsWireUpper}`
            : `M ${traceBox.x - (isOnlineEval ? 2 : 0)} ${traceBox.y + 24} L ${leftInnerSpineX} ${traceBox.y + 24} L ${leftInnerSpineX} ${obsWireUpper}`;
          wires.push(
            connector(`${trStartSeg} L ${leftSpineX} ${obsWireUpper} L ${leftSpineX} ${belowRegTraceY} L ${evCx} ${belowRegTraceY} L ${evCx} ${evalBox.y + evalBox.h + 2}`, 'control', ['cloud-trace-log', 'eval-engine'], {
              pill: { x: evCx, y: belowRegTraceY, text: 'Traces (~10m)' },
              bidirectional: isOnlineEval,
            }),
          );
        } else if (trRegional && !evRegional) {
          const evCx = evalBox.x + evalBox.w - 28;
          const trSpineX = Math.max(leftSpineX, gcpX + 10);
          const safeEvTop = resolveMrTop(obsBandMeta, evalBox, evCx);
          wires.push(
            connector(`M ${traceBox.x + 96} ${traceBox.y + traceBox.h} L ${traceBox.x + 96} ${traceBox.y + traceBox.h + 24} L ${trSpineX} ${traceBox.y + traceBox.h + 24} L ${trSpineX} ${obsWireLower} ${mrSideTail(evalBox, obsWireLower, safeEvTop, 0.35)}`, 'control', ['cloud-trace-log', 'eval-engine'], {
              pill: { x: Math.max(gcpX + 86, Math.round((trSpineX + (safeEvTop ?? col1Cx)) / 2)), y: obsWireLower, text: spanText },
            }),
          );
        } else {
          const spansEndPref = evalBox.x + evalBox.w - 28;
          const safeEvalSpan = resolveMrTop(obsBandMeta, evalBox, spansEndPref);
          const safeTraceSpan = resolveMrTop(obsBandMeta, traceBox, Math.max(otlpEndX + 24, traceBox.x + Math.round(traceBox.w * 0.5)));
          const useEvalTopSpan = safeEvalSpan !== null && (safeTraceSpan !== null || safeEvalSpan - colAisleX >= 184);
          const spanStartSeg = safeTraceSpan !== null
            ? `M ${safeTraceSpan} ${traceBox.y} L ${safeTraceSpan} ${obsWireLower}`
            : `M ${traceBox.x + traceBox.w} ${traceBox.y + 24} L ${colAisleX} ${traceBox.y + 24} L ${colAisleX} ${obsWireLower}`;
          const spanTail = useEvalTopSpan && safeEvalSpan !== null
            ? `L ${safeEvalSpan} ${obsWireLower} L ${safeEvalSpan} ${evalBox.y - 2}`
            : `L ${mrBandRightSp} ${obsWireLower} L ${mrBandRightSp} ${evalBox.y + 24} L ${evalBox.x + evalBox.w + 2} ${evalBox.y + 24}`;
          const midSpanX = safeTraceSpan !== null && useEvalTopSpan && safeEvalSpan !== null
            ? Math.round((safeTraceSpan + safeEvalSpan) / 2)
            : Math.round((colAisleX + (useEvalTopSpan && safeEvalSpan !== null ? safeEvalSpan : mrBandRightSp)) / 2);
          wires.push(
            connector(`${spanStartSeg} ${spanTail}`, 'control', ['cloud-trace-log', 'eval-engine'], {
              pill: { x: midSpanX, y: obsWireLower, text: spanText },
            }),
          );
          if (isOnlineEval) {
            const scorePrefX = evalBox.x + Math.round(evalBox.w * 0.65);
            const scoreCand = resolveMrTop(obsBandMeta, evalBox, scorePrefX);
            const safeScoreOut = scoreCand !== null && (!useEvalTopSpan || safeEvalSpan === null || Math.abs(scoreCand - safeEvalSpan) >= 18) ? scoreCand : null;
            const safeTrScoreIn = resolveMrTop(obsBandMeta, traceBox, trCx);
            const scoreStartSeg = safeScoreOut !== null
              ? `M ${safeScoreOut} ${evalBox.y} L ${safeScoreOut} ${obsWireUpper}`
              : `M ${evalBox.x + evalBox.w} ${evalBox.y + 54} L ${mrBandRightSp + 6} ${evalBox.y + 54} L ${mrBandRightSp + 6} ${obsWireUpper}`;
            const scoreTailSeg = safeTrScoreIn !== null
              ? `L ${safeTrScoreIn} ${obsWireUpper} L ${safeTrScoreIn} ${traceBox.y - 2}`
              : `L ${leftInnerSpineX} ${obsWireUpper} L ${leftInnerSpineX} ${traceBox.y + 24} L ${traceBox.x - 2} ${traceBox.y + 24}`;
            wires.push(
              connector(`${scoreStartSeg} ${scoreTailSeg}`, 'control', ['eval-engine', 'cloud-trace-log'], {
                pill: { x: safeScoreOut !== null ? safeScoreOut - 18 : col1Cx, y: obsWireUpper, text: 'Scores → Mon.' },
              }),
            );
          }
        }
      }

      if (v.hasSiem && spPos['log-router-pubsub'] && z3Out.siemMidY !== null) {
        const lr = spPos['log-router-pubsub'];
        const lrCx = Math.round(lr.x + lr.w / 2);
        const lrInRow2 = !trRegional && lr.y > obsY + 44;
        if (trRegional) {
          const safeLrTop = resolveMrTop(obsBandMeta, lr, lrCx);
          wires.push(
            connector(`M ${traceBox.x + 60} ${traceBox.y + traceBox.h} L ${traceBox.x + 60} ${traceBox.y + traceBox.h + 24} L ${leftSpineX} ${traceBox.y + traceBox.h + 24} L ${leftSpineX} ${obsWireUpper} ${mrSideTail(lr, obsWireUpper, safeLrTop, 0.30)}`, 'control', ['cloud-trace-log', 'log-router-pubsub'], {
              pill: { x: safeLrTop ?? ((lr.col ?? 0) === 0 ? col0Cx : col1Cx), y: obsWireUpper, text: 'Log Sink' },
            }),
          );
        } else if (lrInRow2) {
          const midBand4Y = Math.round((traceBox.y + traceBox.h + lr.y) / 2);
          wires.push(
            connector(`M ${trCx} ${traceBox.y + traceBox.h} L ${lrCx} ${lr.y - 2}`, 'control', ['cloud-trace-log', 'log-router-pubsub'], {
              pill: { x: lrCx, y: midBand4Y, text: 'Log Sink' },
            }),
          );
        } else {
          const logSinkStartX = trCx + 10;
          const safeSinkOut = resolveMrTop(obsBandMeta, traceBox, logSinkStartX);
          const safeLrTop = resolveMrTop(obsBandMeta, lr, lrCx);
          const sinkStartSeg = safeSinkOut !== null
            ? `M ${safeSinkOut} ${traceBox.y} L ${safeSinkOut} ${obsWireUpper}`
            : `M ${traceBox.x + traceBox.w} ${traceBox.y + 24} L ${colAisleX} ${traceBox.y + 24} L ${colAisleX} ${obsWireUpper}`;
          const sinkTailSeg = safeLrTop !== null
            ? `L ${safeLrTop} ${obsWireUpper} L ${safeLrTop} ${lr.y - 2}`
            : `L ${mrBandRightSp} ${obsWireUpper} L ${mrBandRightSp} ${lr.y + 20} L ${lr.x + lr.w + 2} ${lr.y + 20}`;
          const logSinkPillX = spPos['eval-engine'] ? Math.round((spPos['eval-engine'].x + spPos['eval-engine'].w + lr.x) / 2) : safeLrTop !== null ? Math.round((logSinkStartX + safeLrTop) / 2) : col1Cx;
          wires.push(
            connector(`${sinkStartSeg} ${sinkTailSeg}`, 'control', ['cloud-trace-log', 'log-router-pubsub'], {
              pill: { x: logSinkPillX, y: obsWireUpper, text: 'Log Sink' },
            }),
          );
        }
        const hecStartY = midYOf(lr);
        const hecPillX = lr.x + lr.w + 48;
        wires.push(
          connector(`M ${lr.x + lr.w} ${hecStartY} L ${txSiem} ${hecStartY} L ${txSiem} ${z3Out.siemMidY} L ${z3.cardX - 2} ${z3Out.siemMidY}`, 'control', ['log-router-pubsub', 'external-siem'], {
            pill: { x: hecPillX, y: hecStartY, text: 'HEC' },
          }),
        );
      }
    }

    wireGroups = wires;
    resolveWirePillPlacements(svg, wires);
    svg.append(...wires);

    const r = plan.resilience;
    svg.append(
      drawFooterBar(footerY, `${fwShort} on ${hostLabel} (${regionDesc}) · ${plan.pillars.model.selectedOption.shortName} · ${CRITICALITY_SHORT[plan.inputs.criticality]} · ${r.rpoTarget}/${r.rtoTarget}`, true),
    );
  };

  /**
   * 16:9 Landscape Architecture View (`<= 1920x1080`, `1.6 <= W/H <= 1.9`, `>= 14.2px` text at 100% scale):
   * - Caller left, Destinations right; inside Google Cloud the request path runs left-to-right
   *   (`EDGE & GUARDRAILS -> PRIMARY (Compute + Identity/Auth/Secrets + Egress)`).
   * - Multi-region Standby mirrors render as a horizontal strip beneath Primary.
   * - Shared capabilities (`Security | State | Observability`) arrange side-by-side along the bottom row.
   * @param {Plan} plan
   * @param {SVGSVGElement} [out]
   */
  const renderLandscapeDesktop = (plan, out = svg) => {
    const v = stageVisibility(plan);
    const fwShort = capitalize(FRAMEWORK_SHORT[plan.inputs.framework]);
    const hostLabel = v.inGcp ? hostShort(plan.inputs.host) : 'Outside Google Cloud';
    const byoIdp = plan.inputs.idpStack === 'byo-idp';
    const secReg = plan.secondaryRegion || (plan.inputs.region.startsWith('europe-') ? 'europe-west1' : 'us-east1');
    const regionDesc = plan.multiRegionActive ? `${plan.inputs.region} + ${secReg}` : plan.inputs.region;
    const boxes = plan.multiRegionActive ? edgeBoxes(plan) : [];

    out.setAttribute(
      'data-export-title',
      plan.multiRegionActive
        ? `Google Cloud Multi-Region Reference Architecture · ${fwShort} on ${hostLabel} (${regionDesc})`
        : `Google Cloud Reference Architecture · ${fwShort} on ${hostLabel} (${plan.inputs.region})`,
    );
    out.setAttribute(
      'data-export-subtitle',
      `${CRITICALITY_SHORT[plan.inputs.criticality]} · ${plan.pillars.model.selectedOption.shortName} · ${plan.pillars.memory.selectedOption.shortName} · Blueprint ${plan.resilience.rpoTarget}/${plan.resilience.rtoTarget}`,
    );

    const vGap = 40;
    const egGap = 60;
    const standbyCopySet = new Set(
      plan.multiRegionActive
        ? /** @type {ComponentId[]} */ ([
            ...(v.apigeeAtIngress && plan.scopes?.['apigee-edge']?.needsStandbyCopy ? ['apigee-edge'] : []),
            ...(v.hasGatewayIn ? ['gateway-in'] : []),
            ...(v.hasModelArmor && plan.scopes?.['model-armor']?.needsStandbyCopy ? ['model-armor'] : []),
            ...(v.hasSemanticGov && plan.scopes?.['semantic-gov']?.needsStandbyCopy ? ['semantic-gov'] : []),
            ...(v.inGcp ? ['compute'] : []),
            ...(plan.scopes?.identity?.needsStandbyCopy ? ['identity'] : []),
            ...(v.hasSessions && plan.scopes?.sessions?.needsStandbyCopy ? ['sessions'] : []),
            ...(v.hasAuthManager && plan.scopes?.['auth-manager']?.needsStandbyCopy ? ['auth-manager'] : []),
            ...(v.hasSecretManager && plan.scopes?.['secret-manager']?.needsStandbyCopy ? ['secret-manager'] : []),
            ...(v.hasSpannerDr && plan.scopes?.['spanner-dr']?.needsStandbyCopy ? ['spanner-dr'] : []),
            ...(v.hasInVpcRag && plan.scopes?.['rag-grounding']?.needsStandbyCopy ? ['rag-grounding'] : []),
            ...(v.hasKmsEkm && plan.scopes?.['kms-ekm']?.needsStandbyCopy ? ['kms-ekm'] : []),
            ...(v.hasGatewayOut ? ['gateway-out'] : []),
            ...(plan.inputs.sandbox && plan.scopes?.['sandbox-exec']?.needsStandbyCopy ? ['sandbox-exec'] : []),
            ...(v.hasMemoryBank && plan.scopes?.['memory-bank']?.needsStandbyCopy ? ['memory-bank'] : []),
            ...((v.apigeeInPathCard || v.apigeeExtProcCard) ? ['apigee-edge'] : []),
            ...(v.hasCatalog && plan.scopes?.catalog?.needsStandbyCopy ? ['catalog'] : []),
            ...(plan.scopes?.['cloud-trace-log']?.needsStandbyCopy ? ['cloud-trace-log'] : []),
            ...(v.hasEvalEngine && plan.scopes?.['eval-engine']?.needsStandbyCopy && String(plan.pillars.eval.selectedOption.id) !== 'eval-byo-oss' ? ['eval-engine'] : []),
          ])
        : [],
    );

    // 1. Edge & Guardrails columns
    /** @type {ComponentId[]} */
    const edgeIds = [];
    if (boxes.length > 0) {
      boxes.forEach((b) => edgeIds.push(b.id));
      if (v.hasGatewayIn && !edgeIds.includes('gateway-in')) edgeIds.push('gateway-in');
    } else {
      if (v.hasCloudArmor) edgeIds.push('cloud-armor');
      if (v.hasGlobalAlb) edgeIds.push('global-alb');
      if (v.apigeeAtIngress) edgeIds.push('apigee-edge');
      if (v.hasGatewayIn) edgeIds.push('gateway-in');
    }
    /** @type {ComponentId[]} */
    const guardIds = [];
    if (v.modelArmorAtEdge) guardIds.push('model-armor');
    if (v.hasSemanticGov) guardIds.push('semantic-gov');

    // 2. Primary Compute + Core Dependencies + Egress columns (dense `<= 1` empty slot + fit width budget)
    /** @type {ComponentId[]} */
    const priCoreRest = [];
    if (v.inGcp) {
      priCoreRest.push('identity');
    } else {
      if (v.modelArmorDirect) priCoreRest.push('model-armor');
      priCoreRest.push('identity');
    }
    if (v.hasAuthManager) priCoreRest.push('auth-manager');
    if (v.hasSecretManager) priCoreRest.push('secret-manager');

    /** @type {ComponentId[]} */
    const egressIds = [];
    if (v.hasGatewayOut) egressIds.push('gateway-out');
    if (v.apigeeInPathCard || v.apigeeExtProcCard) egressIds.push('apigee-edge');
    if (plan.inputs.sandbox) egressIds.push('sandbox-exec');

    const nPriTotal = (v.inGcp ? 1 : 0) + (v.inGcp && v.modelArmorDirect ? 1 : 0) + priCoreRest.length + egressIds.length;
    const totalEdgeCards = edgeIds.length + guardIds.length;
    const compactTopRow = (totalEdgeCards >= 3 && nPriTotal >= 5) || nPriTotal >= 7;
    const hasApMedTargets =
      (v.apigeeInPathCard || v.apigeeIngressMediates) &&
      (plan.inputs.mcpServers > 0 || plan.inputs.apis > 0 || plan.inputs.otherAgents > 0);
    const use2ColEdge3 = totalEdgeCards === 3 && (compactTopRow || !v.inGcp || plan.multiRegionActive);
    const use3ColEdge = totalEdgeCards >= 5 && nPriTotal < 5 && !v.hasAuthManager && (compactTopRow || !v.inGcp || plan.multiRegionActive);
    const use2ColEdge5 = totalEdgeCards >= 5 && !use3ColEdge;
    const colW = compactTopRow ? 190 : 198;
    let edgeColW = compactTopRow || use2ColEdge3 || use3ColEdge ? (use2ColEdge5 ? 192 : 168) : nPriTotal >= 5 ? 176 : colW;
    let edgeToPriGap = compactTopRow ? 88 : 100;
    const edgeSubGap = use2ColEdge5
      ? 58
      : use3ColEdge || totalEdgeCards === 4 || use2ColEdge3
        ? compactTopRow || use2ColEdge3 || use3ColEdge
          ? 40
          : 84
        : totalEdgeCards >= 4
          ? 80
          : 48;
    const denseSingleBottom =
      !plan.multiRegionActive && v.hasSessions && v.hasMemoryBank && v.hasInVpcRag && v.hasEvalEngine;
    const leftMargin = !v.inGcp ? 72 : 10;
    const clientW = compactTopRow || use3ColEdge ? (byoIdp ? 156 : 146) : denseSingleBottom ? 170 : 190;
    const extW = 190;
    let leftGap =
      (compactTopRow || use3ColEdge ? 84 : 102) +
      (!v.inGcp ? Math.max(0, extW - clientW) + (compactTopRow || use3ColEdge ? 68 : 50) : 0);
    let corridorPad = compactTopRow || use3ColEdge ? (plan.multiRegionActive ? 38 : 32) : 46;
    let rightCorridorPad = 40;
    const baseRightGap = hasApMedTargets ? 114 : v.hasSiem ? 90 : compactTopRow || use3ColEdge ? 74 : 88;
    let rightGap = v.hasExternalCustodyEkm ? Math.max(baseRightGap, 110) : baseRightGap;
    let zW = compactTopRow || use3ColEdge || denseSingleBottom ? 242 : 246;
    const rightOuterPad = compactTopRow || denseSingleBottom ? 8 : 12;
    let maxPlaneW = 1920 - (leftMargin + clientW + leftGap + corridorPad + rightCorridorPad + rightGap + zW + rightOuterPad);

    // Measure Edge + Guardrails box (row-aligned 1-col or 2-col snake so empty <= 1 and 0 diagonal wires)
    const edgeBoxMap = new Map(boxes.map((b) => [b.id, b]));
    /** @param {ComponentId} cid @param {number} [ew] */
    const measureEdgeOrCard = (cid, ew = edgeColW) => {
      const eb = edgeBoxMap.get(cid);
      if (eb) {
        const blocked = isNodeUnavailable(eb.id, plan) || plan.scopes?.[eb.id]?.available === false || plan.cardFacts?.[eb.id]?.available === false;
        const pillLabel = blocked ? 'Blocked' : eb.stageBadge || eb.pill || '';
        const pw = pillLabel ? Math.round(pillLabel.length * 7.6 + 14) : 0;
        const titleDotAvail = Math.max(40, ew - 71);
        const titleWithBadgeAvail = pillLabel ? Math.max(0, ew - pw - 65) : titleDotAvail;
        const badgeMovesDown = Boolean(pillLabel) && measureSvgTitleWidth(eb.role) > titleWithBadgeAvail;
        const roleAvail = badgeMovesDown || !pillLabel ? titleDotAvail : titleWithBadgeAvail;
        const roleLines = measureSvgTitleWidth(eb.role) <= roleAvail ? [eb.role] : wrapLines(eb.role, Math.max(8, Math.floor(roleAvail / 8.0)), 2);
        const extraRoleH = Math.max(0, roleLines.length - 1) * 16;
        const nameLines = wrapLinesByWidth(eb.name, ew - 58, measureSvgProdWidth, 2);
        const subStr = compactMrSub(eb.id, plan, eb.sub);
        const subLines = subStr ? wrapLinesByWidth(subStr, ew - 57, measureSvgSubWidth, 2) : [];
        const baseH =
          (nameLines.length > 1
            ? subLines.length > 1
              ? 120
              : 102
            : subLines.length > 1
              ? 100
              : 82) +
          extraRoleH +
          Math.max(0, subLines.length - 2) * 19;
        return { isEdge: true, eb, blocked, pillLabel, pw, badgeMovesDown, roleLines, extraRoleH, nameLines, subLines, h: baseH + (badgeMovesDown ? 24 : 0) };
      }
      return { isEdge: false, h: measureCardLayout(cid, plan, ew).h };
    };

    const hasEdgeSection = edgeIds.length > 0 || guardIds.length > 0;
    /** @type {(ComponentId | null)[][]} */
    const edgeGridRows = [];
    /** @type {[ComponentId, ComponentId][]} */
    const edgeWirePairs = [];
    if (totalEdgeCards > 0) {
      const [e0, e1, e2, e3] = edgeIds;
      const [g0, g1] = guardIds;
      if (use2ColEdge3) {
        const [c0, c1, c2] = [...edgeIds, ...guardIds];
        if (c0 && c1 && c2) {
          edgeGridRows.push([c0, null], [c1, c2]);
          edgeWirePairs.push([c0, c1], [c1, c2]);
        }
      } else if (totalEdgeCards <= 3) {
        const seq = [...edgeIds, ...guardIds];
        seq.forEach((cid, idx) => {
          edgeGridRows.push([cid]);
          const prev = seq[idx - 1];
          if (idx > 0 && prev) edgeWirePairs.push([prev, cid]);
        });
      } else if (totalEdgeCards === 4) {
        if (edgeIds.length === 3 && e0 && e1 && e2 && g0) {
          edgeGridRows.push([e0, g0], [e1, e2]);
          edgeWirePairs.push([e0, e1], [e1, e2], [e2, g0]);
        } else if (edgeIds.length === 2 && e0 && e1 && g0 && g1) {
          edgeGridRows.push([e0, g1], [e1, g0]);
          edgeWirePairs.push([e0, e1], [e1, g0], [g0, g1]);
        } else {
          const seq = [...edgeIds, ...guardIds];
          for (let i = 0; i < seq.length; i += 2) edgeGridRows.push([seq[i] ?? null, seq[i + 1] ?? null]);
          for (let i = 0; i < seq.length - 1; i++) {
            const a = seq[i], b = seq[i + 1];
            if (a && b) edgeWirePairs.push([a, b]);
          }
        }
      } else if (use3ColEdge && totalEdgeCards === 5) {
        if (edgeIds.length === 4 && e0 && e1 && e2 && e3 && g0) {
          edgeGridRows.push([e0, e3, g0], [e1, e2, null]);
          edgeWirePairs.push([e0, e1], [e1, e2], [e2, e3], [e3, g0]);
        } else if (edgeIds.length === 3 && e0 && e1 && e2 && g0 && g1) {
          edgeGridRows.push([e0, g0, g1], [e1, e2, null]);
          edgeWirePairs.push([e0, e1], [e1, e2], [e2, g0], [g0, g1]);
        }
      } else if (use3ColEdge && e0 && e1 && e2 && e3 && g0 && g1) {
        edgeGridRows.push([e0, e3, g0], [e1, e2, g1]);
        edgeWirePairs.push([e0, e1], [e1, e2], [e2, e3], [e3, g0], [g0, g1]);
      } else if (totalEdgeCards === 5) {
        if (edgeIds.length === 4 && e0 && e1 && e2 && e3 && g0) {
          edgeGridRows.push([e0, g0], [e1, e3], [e2, null]);
          edgeWirePairs.push([e0, e1], [e1, e2], [e2, e3], [e3, g0]);
        } else if (edgeIds.length === 3 && e0 && e1 && e2 && g0 && g1) {
          edgeGridRows.push([e0, g1], [e1, g0], [e2, null]);
          edgeWirePairs.push([e0, e1], [e1, e2], [e2, g0], [g0, g1]);
        }
      } else if (e0 && e1 && e2 && e3 && g0 && g1) {
        edgeGridRows.push([e0, g1], [e1, g0], [e2, e3]);
        edgeWirePairs.push([e0, e1], [e1, e2], [e2, e3], [e3, g0], [g0, g1]);
      }
    }
    const edgeColCount = Math.max(1, ...edgeGridRows.map((r) => r.length));
    const edgeTitle = edgeIds.length > 0 && guardIds.length > 0 ? 'EDGE & GUARDRAILS' : edgeIds.length > 0 ? 'EDGE & ROUTING' : 'GUARDRAILS';
    const edgeTag = hasEdgeSection ? bandScopeTag([...edgeIds, ...guardIds], plan) : '';
    /** @param {number} ew */
    const buildEdgeMetrics = (ew) => {
      const boxW = hasEdgeSection ? 16 + edgeColCount * ew + Math.max(0, edgeColCount - 1) * edgeSubGap : 0;
      const hdr = hasEdgeSection ? containerHeaderLayout(boxW, edgeTitle, edgeTag, true) : { hdrH: 26 };
      const rowSpecs = edgeGridRows.map((rowCids) => {
        const cells = rowCids.map((cid) => (cid ? { cid, m: measureEdgeOrCard(cid, ew) } : null));
        const h = cells.reduce((mx, c) => (c ? Math.max(mx, c.m.h) : mx), 82);
        return { cells, h };
      });
      const vGapEdge = rowSpecs.length >= 3 ? 40 : vGap;
      const boxH = hasEdgeSection
        ? hdr.hdrH + 10 + rowSpecs.reduce((s, r) => s + r.h, 0) + Math.max(0, rowSpecs.length - 1) * vGapEdge + 6
        : 0;
      return { edgeBoxW: boxW, edgeHdr: hdr, edgeRowSpecs: rowSpecs, edgeVGap: vGapEdge, edgeBoxH: boxH };
    };
    let { edgeBoxW, edgeHdr, edgeRowSpecs, edgeVGap, edgeBoxH } = buildEdgeMetrics(edgeColW);

    // Build Primary grid rows (`<= 1` empty slot & fit within `maxPlaneW`)
    /** @param {number} prefCols @param {number} [unitW] */
    const buildPriGrid = (prefCols, unitW = colW, tight4 = false) => {
      /** @type {(ComponentId | null)[][]} */
      let rows = [];
      const nTotal = (v.inGcp ? 1 : 0) + (v.inGcp && v.modelArmorDirect ? 1 : 0) + priCoreRest.length + egressIds.length;
      if (v.inGcp && v.modelArmorDirect) {
        if (egressIds.length === 0) {
          rows = [['compute', 'model-armor'], ...chunk2(priCoreRest)];
        } else if (nTotal === 4) {
          rows = [['compute', 'model-armor'], ['identity', egressIds[0] ?? null]];
        } else if (prefCols >= 4 && nTotal >= 7) {
          const [id0, id1, id2] = priCoreRest;
          const [eg0, eg1, eg2] = egressIds;
          rows = [
            ['compute', 'model-armor', eg0 ?? null, eg1 ?? null],
            [id0 ?? null, id1 ?? null, id2 ?? eg2 ?? null, id2 && eg2 ? eg2 : null],
          ];
        } else if (prefCols >= 3 && nTotal <= 6) {
          const eg0 = egressIds[0] ?? null;
          const eg1 = egressIds[1] ?? null;
          if (eg1) {
            rows = [
              ['compute', 'model-armor', eg0],
              [priCoreRest[0] ?? null, priCoreRest[1] ?? null, eg1],
            ];
          } else {
            rows = [
              ['compute', 'model-armor', eg0],
              [priCoreRest[0] ?? null, priCoreRest[1] ?? null, priCoreRest[2] ?? null],
            ];
          }
        } else {
          // Compact 2-col (`<= 1` empty slot and narrower width when Edge is 2 cols or N=7)
          const rList = [...priCoreRest, ...egressIds];
          const pairs = chunk2(rList);
          rows = [['compute', 'model-armor'], ...pairs];
        }
      } else if (v.inGcp) {
        if (egressIds.length === 0) {
          if (priCoreRest.length <= 1) {
            rows = [['compute'], ...priCoreRest.map((id) => [id])];
          } else if (priCoreRest.length === 2) {
            rows = [['compute', null], [priCoreRest[0] ?? null, priCoreRest[1] ?? null]];
          } else {
            rows = [['compute', priCoreRest[0] ?? null], [priCoreRest[2] ?? null, priCoreRest[1] ?? null]];
          }
        } else if (prefCols >= 4 && nTotal >= 7) {
          const [id0, id1, id2] = priCoreRest;
          const [eg0, eg1, eg2] = egressIds;
          rows = [
            ['compute', id0 ?? null, eg0 ?? null, eg1 ?? null],
            [id1 ?? null, id2 ?? eg2 ?? null, id2 && eg2 ? eg2 : null, null],
          ];
        } else if (prefCols >= 3 && nTotal >= 5 && nTotal <= 6) {
          const [id0, id1, id2] = priCoreRest;
          const [eg0, eg1, eg2] = egressIds;
          if (eg2 && id0 && !id2) {
            rows = [
              ['compute', id0, eg0 ?? null],
              [id1 ?? null, eg1 ?? null, eg2],
            ];
          } else if (eg1 && id0 && !id2) {
            rows = [
              ['compute', id0, eg0 ?? null],
              [id1 ?? null, eg1, null],
            ];
          } else if (eg1) {
            rows = [
              ['compute', id0 ?? null, eg0 ?? null],
              [id1 ?? null, id2 ?? null, eg1],
            ];
          } else {
            rows = [
              ['compute', id0 ?? null, eg0 ?? null],
              [id1 ?? null, id2 ?? null, null],
            ];
          }
        } else {
          const restTail = [...priCoreRest.slice(1), ...egressIds.slice(1)];
          const tailPairs = chunk2(restTail);
          rows = [
            ['compute', egressIds[0] ?? null],
            ...(priCoreRest[0] ? [[priCoreRest[0], tailPairs[0]?.[0] ?? null], ...tailPairs.map((p, i) => (i === 0 ? [p[1] ?? null] : p)).filter((r) => r.some(Boolean))] : tailPairs),
          ];
          // Repack cleanly if rows became uneven (keep <= 1 empty across entire grid)
          const used = rows.flat().filter((x) => Boolean(x));
          if (rows.length * 2 - used.length > 1) {
            const tailAll = [...priCoreRest, ...egressIds.slice(1)];
            rows = [['compute', egressIds[0] ?? null], ...chunk2(tailAll)];
          }
        }
      } else {
        const allOut = [...priCoreRest, ...egressIds];
        rows = allOut.length <= 2 ? allOut.map((id) => [id]) : chunk2(allOut);
      }
      const cols = Math.max(1, ...rows.map((r) => r.length));
      // Compact horizontal gaps between columns strictly to fit pills & >= 40px aisles cleanly
      const hasIdInline = rows.some((r) => r[0] === 'compute' && r[1] === 'identity');
      const hasMaInline = rows.some((r) => r[0] === 'compute' && r[1] === 'model-armor');
      const hasAuthRow =
        rows.some((r) => r[0] && r[1] === 'auth-manager') ||
        rows.some((r) => r[0] === 'auth-manager' && r[1] === 'secret-manager') ||
        rows.some((r) => r[0] === 'secret-manager' && r[1] === 'auth-manager');
      const hasSecRow = rows.some((r) => r[0] && r[1] === 'secret-manager') || rows.some((r) => r[1] && r[0] === 'secret-manager');
      const fedLbl = v.inGcp ? federatedLabelFor('compute', plan) : '';
      const fedGap = Math.max(106, Math.round(fedLbl.length * 8.4 + 22));
      const hasThreeRowEgCross =
        rows.length >= 3 && cols === 2 && egressIds.includes('gateway-out') && egressIds.includes('apigee-edge') && egressIds.includes('sandbox-exec');
      const gap01 =
        cols > 1
          ? hasMaInline
            ? tight4 ? 124 : 132
            : hasIdInline
              ? fedGap
              : hasAuthRow
                ? hasThreeRowEgCross
                  ? 140
                  : 112
                : hasSecRow
                  ? hasThreeRowEgCross
                    ? 120
                    : compactTopRow
                      ? 84
                      : 92
                  : 80
          : 0;
      const gap12 = cols > 2 ? (rows.some((r) => r[1] && r[2] === 'auth-manager') ? 112 : rows.some((r) => r[1] && r[2] === 'secret-manager') ? (compactTopRow ? (tight4 ? 76 : 84) : 92) : cols >= 4 ? 48 : 80) : 0;
      const gap23 = cols > 3 ? (rows.some((r) => r[2] && r[3] === 'sandbox-exec') || rows.some((r) => r[3] && r[2] === 'sandbox-exec') ? (tight4 ? 50 : 54) : 50) : 0;
      const colWidths = tight4 && cols === 4 ? [Math.max(189, unitW), 174, 172, 172] : undefined;
      return { rows, cols, unitW, colWidths, gap01, gap12, gap23 };
    };

    /** @param {(ComponentId | 'resilience')[]} ids @param {number} cardW */
    const hasOver2LineCard = (ids, cardW) =>
      ids.some(
        (id) =>
          id !== 'resilience' &&
          wrapLinesByWidth(componentDisplay(plan, id).product, cardW - 57, measureSvgProdWidth, 4).length > 2,
      );
    /** @param {(ComponentId | null)[][]} rows @param {number[] | undefined} colWidths @param {number} fallbackW */
    const hasOver2LineGrid = (rows, colWidths, fallbackW) =>
      rows.some((r) =>
        r.some(
          (id, cIdx) =>
            Boolean(id) &&
            wrapLinesByWidth(componentDisplay(plan, /** @type {ComponentId} */ (id)).product, (colWidths?.[cIdx] ?? fallbackW) - 57, measureSvgProdWidth, 4).length > 2,
        ),
      );
    const nPriCalc = (v.inGcp ? 1 : 0) + (v.inGcp && v.modelArmorDirect ? 1 : 0) + priCoreRest.length + egressIds.length;
    const calcPriW = (/** @type {typeof priLayout} */ g) => {
      const colSum = g.colWidths
        ? g.colWidths.slice(0, g.cols).reduce((a, b) => a + b, 0)
        : g.cols * g.unitW;
      return 16 + colSum + (g.cols > 1 ? g.gap01 : 0) + (g.cols > 2 ? g.gap12 : 0) + (g.cols > 3 ? g.gap23 : 0);
    };
    let priLayout = nPriCalc >= 7 ? buildPriGrid(4, 184) : buildPriGrid(3, colW);
    const fitsPri = (/** @type {typeof priLayout} */ g) =>
      (hasEdgeSection ? edgeBoxW + edgeToPriGap : 0) + calcPriW(g) <= maxPlaneW &&
      !hasOver2LineGrid(g.rows, g.colWidths, g.unitW);
    if (!fitsPri(priLayout) && priLayout.cols >= 4) {
      const p4Mid = buildPriGrid(4, 178);
      const p4Min = buildPriGrid(4, 172);
      priLayout = fitsPri(p4Mid) ? p4Mid : fitsPri(p4Min) ? p4Min : priLayout;
      if (!fitsPri(priLayout)) {
        const p4Tight = buildPriGrid(4, 189, true);
        if (!hasOver2LineGrid(p4Tight.rows, p4Tight.colWidths, p4Tight.unitW)) {
          const tCorridorPad = Math.min(corridorPad, 32);
          const tRightCorridorPad = Math.min(rightCorridorPad, 30);
          const tEdgeToPriGap = Math.min(edgeToPriGap, 84);
          const tMaxPlaneW = 1920 - (leftMargin + clientW + leftGap + tCorridorPad + tRightCorridorPad + rightGap + zW + rightOuterPad);
          if ((hasEdgeSection ? edgeBoxW + tEdgeToPriGap : 0) + calcPriW(p4Tight) <= tMaxPlaneW) {
            corridorPad = tCorridorPad;
            rightCorridorPad = tRightCorridorPad;
            edgeToPriGap = tEdgeToPriGap;
            maxPlaneW = tMaxPlaneW;
            priLayout = p4Tight;
          }
        }
      }
      if (!fitsPri(priLayout)) {
        let fitted3 = null;
        for (const w3 of [196, 192, 190, 189, 184, 176]) {
          const cand = buildPriGrid(3, w3);
          if (fitsPri(cand)) {
            fitted3 = cand;
            break;
          }
        }
        priLayout = fitted3 || buildPriGrid(2, colW);
      }
    } else if (!fitsPri(priLayout) && priLayout.cols >= 3) {
      let fitted3 = null;
      for (const w3 of [196, 192, 190, 189, 188, 184, 176]) {
        const cand = buildPriGrid(3, w3);
        if (fitsPri(cand)) {
          fitted3 = cand;
          break;
        }
      }
      priLayout = fitted3 || buildPriGrid(2, colW);
    }
    if (priLayout.cols === 3) {
      const baseH3 = priLayout.rows.reduce((s, r) => s + rowHeightFor(/** @type {ComponentId[]} */ (r.filter((x) => Boolean(x))), plan, priLayout.unitW, 82), 0);
      for (const gw of [210, 206, 204, 202]) {
        if (gw <= priLayout.unitW) continue;
        const pGrow = buildPriGrid(3, gw);
        const growH = pGrow.rows.reduce((s, r) => s + rowHeightFor(/** @type {ComponentId[]} */ (r.filter((x) => Boolean(x))), plan, gw, 82), 0);
        if (fitsPri(pGrow) && growH < baseH3) {
          priLayout = pGrow;
          break;
        }
      }
    }
    if (priLayout.cols === 2 && priLayout.rows.length >= 3) {
      const baseH = priLayout.rows.reduce((s, r) => s + rowHeightFor(/** @type {ComponentId[]} */ (r.filter((x) => Boolean(x))), plan, priLayout.unitW, 82), 0);
      for (const gw of [240, 230, 220, 214]) {
        const pGrow = buildPriGrid(2, gw);
        const growH = pGrow.rows.reduce((s, r) => s + rowHeightFor(/** @type {ComponentId[]} */ (r.filter((x) => Boolean(x))), plan, gw, 82), 0);
        if (fitsPri(pGrow) && growH < baseH) {
          priLayout = pGrow;
          break;
        }
      }
    }
    const priGridRows = priLayout.rows;
    const priCols = priLayout.cols;
    const priUnitW = priLayout.unitW;
    const priWAt = (/** @type {number} */ cIdx) => priLayout.colWidths?.[cIdx] ?? priUnitW;
    const subGap = priLayout.gap01 || 80;
    const priGap12 = priLayout.gap12 || 80;
    const priGap23 = priLayout.gap23 || 80;
    const priColOffsets = [
      8,
      8 + priWAt(0) + subGap,
      8 + priWAt(0) + priWAt(1) + subGap + priGap12,
      8 + priWAt(0) + priWAt(1) + priWAt(2) + subGap + priGap12 + priGap23,
    ];

    const priTitle = `${plan.multiRegionActive ? 'PRIMARY' : 'REGION'} · ${plan.inputs.region.toUpperCase()}`;
    const priAllIds = priGridRows.flat().filter((c) => Boolean(c));
    const priTag = bandScopeTag(/** @type {ComponentId[]} */ (priAllIds), plan);
    const priW = calcPriW(priLayout);
    if (hasEdgeSection && use2ColEdge5) {
      for (const ew of [214, 210, 206]) {
        const cand = buildEdgeMetrics(ew);
        if (cand.edgeBoxW + edgeToPriGap + priW <= maxPlaneW && cand.edgeBoxH < edgeBoxH) {
          edgeColW = ew;
          ({ edgeBoxW, edgeHdr, edgeRowSpecs, edgeVGap, edgeBoxH } = cand);
          break;
        }
      }
    }
    const priHdr = containerHeaderLayout(priW, priTitle, priTag, false);
    const needsTopEgWire =
      v.inGcp &&
      priGridRows[0]?.[0] === 'compute' &&
      egressIds.some((e) => priGridRows[0]?.includes(e) && Boolean(priGridRows[0]?.[1]) && priGridRows[0]?.[1] !== e);
    const compTopExprNeeded =
      (v.inGcp && priCols > 1) ||
      needsTopEgWire ||
      (!v.hasGatewayOut && !v.apigeeAtIngress && !v.apigeeInPathCard && v.inGcp && Boolean(priGridRows[0]?.[1]));
    /** @param {number} rIdx */
    const priRowGapAfter = (rIdx) => {
      const r = priGridRows[rIdx];
      const nxt = priGridRows[rIdx + 1];
      if (r && nxt && r[0] === 'identity' && r[1] === 'auth-manager' && nxt[0] === 'secret-manager' && v.hasCatalog) return 72;
      if (r && nxt) {
        const hasVertWire = r.some((a, c) => {
          const b = nxt[c];
          if (!a || !b) return false;
          return (
            (a === 'compute' && (b === 'identity' || b === 'model-armor' || b === egressIds[0])) ||
            (a === 'model-armor' && (b === 'identity' || b === egressIds[0])) ||
            (a === 'identity' && b === 'auth-manager') ||
            (a === 'auth-manager' && b === 'secret-manager') ||
            (egressIds.includes(a) && egressIds.includes(b))
          );
        });
        if (hasVertWire) return Math.max(37, priGridRows.length >= 3 ? 37 : vGap);
      }
      return priGridRows.length >= 3 ? 30 : vGap;
    };
    const priRowSpecs = priGridRows.map((cids) => ({
      cids,
      h: cids.reduce(
        (mx, cid, cIdx) => (cid ? Math.max(mx, measureCardLayout(cid, plan, priWAt(cIdx)).h) : mx),
        82,
      ),
    }));
    const priCoreStackH = priRowSpecs.reduce((s, r, idx) => s + r.h + (idx < priRowSpecs.length - 1 ? priRowGapAfter(idx) : 0), 0);

    const topRowNaturalW = (hasEdgeSection ? edgeBoxW + edgeToPriGap : 0) + priW;

    // 5. Standby horizontal strip (MR only)
    const standbyList = [...standbyCopySet];
    const standbyShortReg = secReg
      .replace(/^europe-/, 'eu-')
      .replace(/^asia-southeast/, 'asia-se')
      .replace(/^asia-northeast/, 'asia-ne')
      .replace(/^me-central/, 'me-c')
      .replace(/^me-west/, 'me-w')
      .toUpperCase();
    const standbyTitle = `STANDBY · ${secReg.toUpperCase()}`;

    // 6. Bottom Shared Columns (`Security | State | Observability` side-by-side)
    /** @type {ComponentId[]} */
    const secIds = [];
    if (v.hasAccessUap) secIds.push('access-uap');
    if (v.hasCatalog) secIds.push('catalog');
    if (v.hasKmsEkm) secIds.push('kms-ekm');

    /** @type {ComponentId[]} */
    const stateIds = [];
    if (v.hasSpannerDr) stateIds.push('spanner-dr');
    if (v.hasSessions) stateIds.push('sessions');
    if (v.hasMemoryBank) stateIds.push('memory-bank');
    if (v.hasInVpcRag) stateIds.push('rag-grounding');

    /** @type {('resilience' | ComponentId)[]} */
    const obsIds = ['cloud-trace-log'];
    if (v.hasEvalEngine) obsIds.push('eval-engine');
    if (v.hasSiem) obsIds.push('log-router-pubsub');
    if (!plan.multiRegionActive) obsIds.push('resilience');

    const bUnitW = 190;
    const bRowGap = 38;

    const band2Title =
      stateIds.length === 1 && stateIds[0] === 'spanner-dr'
        ? 'MULTI-REGION STATE'
        : stateIds.length === 1 && stateIds.includes('rag-grounding')
          ? 'SHARED GROUNDING'
          : !stateIds.includes('sessions') && !stateIds.includes('memory-bank') && stateIds.includes('rag-grounding')
            ? 'STATE & GROUNDING'
            : !stateIds.includes('rag-grounding')
              ? 'STATE & MEMORY'
              : 'STATE, MEMORY & GROUNDING';

    const rawBottomDefs = [
      ...(secIds.length > 0 ? [{ key: /** @type {const} */ ('sec'), title: 'SECURITY & GOV.', tone: 'tone-identity', ids: /** @type {(ComponentId | 'resilience')[]} */ (secIds), tag: bandScopeTag(secIds, plan) }] : []),
      ...(stateIds.length > 0 ? [{ key: /** @type {const} */ ('state'), title: band2Title, tone: 'tone-memory', ids: /** @type {(ComponentId | 'resilience')[]} */ (stateIds), tag: bandScopeTag(stateIds, plan) }] : []),
      ...(obsIds.length > 0 ? [{ key: /** @type {const} */ ('obs'), title: plan.multiRegionActive ? 'OBSERVABILITY & EVALUATION' : 'OBSERVABILITY & RESILIENCE', tone: 'tone-eval', ids: obsIds, tag: bandScopeTag(obsIds.filter((c) => c !== 'resilience'), plan) }] : []),
    ];

    /** @param {typeof rawBottomDefs[number]} def @param {1 | 2} cols @param {number} [unitW] @param {boolean} [allowWrap1Hdr] */
    const buildBottomCol = (def, cols, unitW = bUnitW, allowWrap1Hdr = false) => {
      const colGap = cols === 1 ? 0 : def.key === 'obs' ? (obsIds.includes('log-router-pubsub') ? 89 : 72) : def.key === 'sec' ? 10 : 16;
      const natW = 16 + cols * unitW + (cols > 1 ? colGap : 0);
      const probeW = cols === 1 ? 244 : natW;
      const singleMin = containerHeaderLayout(probeW, def.title, def.tag, true).minSingleW;
      const narrowMin1W = def.key === 'state' && plan.inputs.ragMode !== 'vertex-ai-search' ? 224 : 228;
      const w =
        cols === 1
          ? allowWrap1Hdr
            ? Math.max(natW, narrowMin1W)
            : Math.max(natW, def.ids.includes('rag-grounding') ? 242 : Math.min(244, singleMin))
          : natW;
      const cardW = cols === 1 ? w - 16 : unitW;
      const hdr = containerHeaderLayout(w, def.title, def.tag, true);
      /** @type {('resilience' | ComponentId)[][]} */
      let chunks;
      if (cols === 1) {
        chunks = def.ids.map((id) => [id]);
      } else if (def.key === 'obs' && def.ids.includes('log-router-pubsub') && def.ids.length >= 3) {
        const restObs = def.ids.filter((id) => id !== 'cloud-trace-log' && id !== 'log-router-pubsub');
        chunks = [['cloud-trace-log', 'log-router-pubsub'], ...chunk2(restObs)];
      } else {
        chunks = chunk2(def.ids);
      }
      let curRowY = hdr.hdrH + 10;
      const effRowGap = def.key === 'sec' ? 16 : def.key === 'state' && !stateIds.includes('sessions') ? 37 : bRowGap;
      const rowSlots = chunks.map((rIds, rIdx) => {
        const rh = rowHeightFor(rIds, plan, cardW, 82);
        const spec = { ids: rIds, relY: curRowY, h: rh };
        curRowY += rh + (rIdx < chunks.length - 1 ? effRowGap : 0);
        return spec;
      });
      const h = curRowY + 6;
      return { ...def, cols, unitW, cardW, colGap, w, h, hdr, rowSlots };
    };

    let bottomCols = rawBottomDefs.map((d) => buildBottomCol(d, d.ids.length >= 2 ? 2 : 1));
    /** @param {typeof bottomCols} cols @param {number} idx */
    const minBandGapAt = (cols, idx) => {
      const base =
        cols[idx]?.key === 'sec' && cols[idx + 1]?.key === 'state' && secIds.includes('kms-ekm')
          ? cols[idx].cols === 1 && stateIds.includes('spanner-dr')
            ? 60
            : cols[idx].cols === 2 && secIds.length >= 3 && stateIds.includes('spanner-dr')
              ? 38
              : 50
          : 28;
      const nxt = cols[idx + 1];
      if (nxt && resolveHeaderSafeTopX(0, nxt.w, nxt.title, nxt.tag, true, 8, nxt.cardW) === null) {
        return Math.max(base, 36);
      }
      if (cols[idx]?.key === 'sec' && cols[idx].cols === 1 && cols[idx].ids.includes('access-uap') && cols[idx].ids.includes('catalog')) {
        return Math.max(base, 36);
      }
      return base;
    };
    /** @param {typeof bottomCols} cols @param {number} availW */
    const fitBottomGaps = (cols, availW) => {
      const mins = cols.slice(0, -1).map((_, idx) => minBandGapAt(cols, idx));
      const gaps = mins.map((m) => Math.max(m, 50));
      const rawW = cols.reduce((s, c) => s + c.w, 0);
      let over = rawW + gaps.reduce((s, g) => s + g, 0) - availW;
      if (over > 0) {
        for (let idx = 0; idx < gaps.length && over > 0; idx++) {
          const drop = Math.min(over, Math.max(0, (gaps[idx] ?? 0) - (mins[idx] ?? 0)));
          gaps[idx] = (gaps[idx] ?? 0) - drop;
          over -= drop;
        }
      }
      return { gaps, totalW: rawW + gaps.reduce((s, g) => s + g, 0) };
    };
    /** @param {typeof rawBottomDefs[number]} d */
    const colOrderRank = (d) => (d.key === 'obs' ? 0 : d.key === 'sec' ? 1 : 2);
    if (fitBottomGaps(bottomCols, maxPlaneW).totalW > maxPlaneW) {
      // Collapse `<= 2`-card columns one by one (`obs` then `sec` before `state`), checking min gaps after each step.
      const candIdxs = bottomCols
        .map((c, i) => ({ c, i, def: rawBottomDefs[i] }))
        .filter((x) => x.def && x.c.ids.length <= 2 && x.c.cols === 2)
        .sort((a, b) => {
          const dh = (a.def ? buildBottomCol(a.def, 1).h : 999) - (b.def ? buildBottomCol(b.def, 1).h : 999);
          return dh !== 0 ? dh : (a.def ? colOrderRank(a.def) : 9) - (b.def ? colOrderRank(b.def) : 9);
        });
      for (const { i, def } of candIdxs) {
        if (fitBottomGaps(bottomCols, maxPlaneW).totalW <= maxPlaneW) break;
        if (def) bottomCols[i] = buildBottomCol(def, 1);
      }
    }
    if (fitBottomGaps(bottomCols, maxPlaneW).totalW > maxPlaneW) {
      // Allow 2-line headers (`224px`, `cardW=208`) on 1-col groups first so multi-row 2-col groups (`Obs`, `State`, `Sec`) don't needlessly collapse.
      bottomCols = bottomCols.map((c, i) => {
        if (c.cols !== 1 || !rawBottomDefs[i]) return c;
        const wrapped = buildBottomCol(rawBottomDefs[i], 1, bUnitW, true);
        return wrapped.h <= c.h + 20 ? wrapped : c;
      });
    }
    if (fitBottomGaps(bottomCols, maxPlaneW).totalW > maxPlaneW) {
      // Narrow 2-col columns (`sec` first, then `state`/`obs`) before collapsing any remaining groups to tall 1-col stacks.
      for (const sw of [184, 180]) {
        for (let i = 0; i < bottomCols.length; i++) {
          const def = rawBottomDefs[i];
          const cur = bottomCols[i];
          if (!def || !cur || cur.cols !== 2 || cur.key !== 'sec') continue;
          const cand = buildBottomCol(def, 2, sw);
          if (cand.h <= cur.h + 2) bottomCols[i] = cand;
        }
        if (fitBottomGaps(bottomCols, maxPlaneW).totalW <= maxPlaneW) break;
      }
    }
    if (fitBottomGaps(bottomCols, maxPlaneW).totalW > maxPlaneW) {
      for (const sw of [184, 180, 176]) {
        for (let i = 0; i < bottomCols.length; i++) {
          const def = rawBottomDefs[i];
          const cur = bottomCols[i];
          if (!def || !cur || cur.cols !== 2 || cur.key === 'sec') continue;
          const oneColH = buildBottomCol(def, 1).h;
          const cand = buildBottomCol(def, 2, sw);
          if (cand.h < oneColH - 12 && !hasOver2LineCard(def.ids, cand.cardW)) bottomCols[i] = cand;
        }
        if (fitBottomGaps(bottomCols, maxPlaneW).totalW <= maxPlaneW) break;
      }
    }
    if (fitBottomGaps(bottomCols, maxPlaneW).totalW > maxPlaneW) {
      // Collapse remaining 2-col columns sorted by smallest resulting 1-col height (breaking ties by `colOrderRank`).
      const candIdxs = bottomCols
        .map((c, i) => ({ c, i, def: rawBottomDefs[i] }))
        .filter((x) => x.def && x.c.cols === 2)
        .sort((a, b) => {
          const dh = (a.def ? buildBottomCol(a.def, 1).h : 999) - (b.def ? buildBottomCol(b.def, 1).h : 999);
          return dh !== 0 ? dh : (a.def ? colOrderRank(a.def) : 9) - (b.def ? colOrderRank(b.def) : 9);
        });
      for (const { i, def } of candIdxs) {
        if (fitBottomGaps(bottomCols, maxPlaneW).totalW <= maxPlaneW) break;
        if (def) bottomCols[i] = buildBottomCol(def, 1);
      }
    }
    // Greedily widen individual bottom boxes (tallest first) whenever extra width reduces row wrapping & height.
    const availBottomW = Math.max(maxPlaneW, topRowNaturalW);
    const growOrder = bottomCols
      .map((c, i) => ({ i, h: c.h }))
      .sort((a, b) => b.h - a.h);
    for (const { i } of growOrder) {
      const def = rawBottomDefs[i];
      if (!def) continue;
      let bestCols = null;
      let bestMaxH = Math.max(...bottomCols.map((c) => c.h));
      let bestColH = bottomCols[i]?.h ?? 9999;
      let curOver2 = Boolean(bottomCols[i] && hasOver2LineCard(def.ids, bottomCols[i].cardW));
      const gWidths = (bottomCols[i]?.cols ?? 1) === 1 ? [240, 260, 280, 300] : [184, 190, 198, 200, 204, 207, 208, 214, 222, 224, 226];
      for (const gw of gWidths) {
        const cur = bottomCols[i];
        if (!cur) continue;
        const cand = buildBottomCol(def, cur.cols, gw);
        const candOver2 = hasOver2LineCard(def.ids, cand.cardW);
        if (!curOver2 && candOver2) continue;
        if (cand.h >= cur.h && !(curOver2 && !candOver2)) continue;
        const baseTry = bottomCols.map((c, j) => (j === i ? cand : c));
        /** @type {(typeof bottomCols)[]} */
        const variants = [];
        if (fitBottomGaps(baseTry, availBottomW).totalW <= availBottomW) {
          variants.push(baseTry);
        } else {
          for (const triple of /** @type {[number, number, number][]} */ ([[999, 999, 999], [184, 999, 999], [999, 200, 999], [999, 198, 999], [184, 198, 999], [999, 999, 178], [184, 999, 178]])) {
            const [secW = 999, obsW = 999, stateW = 999] = triple;
            const wrappedTry = baseTry.map((c, j) => {
              if (j === i || !rawBottomDefs[j]) return c;
              if (c.cols === 1) {
                const narrow1 = buildBottomCol(rawBottomDefs[j], 1, bUnitW, true);
                return narrow1.h < bestMaxH ? narrow1 : c;
              }
              if (c.cols === 2 && c.key === 'sec' && c.unitW > secW) {
                return buildBottomCol(rawBottomDefs[j], 2, secW);
              }
              if (c.cols === 2 && c.key === 'obs' && c.unitW > obsW) {
                const narrowObs = buildBottomCol(rawBottomDefs[j], 2, obsW);
                return narrowObs.h < bestMaxH && !hasOver2LineCard(rawBottomDefs[j].ids, narrowObs.cardW) ? narrowObs : c;
              }
              if (c.cols === 2 && c.key === 'state' && c.unitW > stateW) {
                const narrowState = buildBottomCol(rawBottomDefs[j], 2, stateW);
                return narrowState.h < bestMaxH && !hasOver2LineCard(rawBottomDefs[j].ids, narrowState.cardW) ? narrowState : c;
              }
              return c;
            });
            if (fitBottomGaps(wrappedTry, availBottomW).totalW <= availBottomW) {
              variants.push(wrappedTry);
              break;
            }
          }
          if (variants.length === 0) {
            for (let cj = 0; cj < baseTry.length; cj++) {
              const curOther = baseTry[cj];
              const defOther = rawBottomDefs[cj];
              if (cj === i || !curOther || !defOther || curOther.cols !== 2 || curOther.ids.length > 2) continue;
              const collapsedTry = baseTry.map((c, j) => (j === cj ? buildBottomCol(defOther, 1) : c));
              if (fitBottomGaps(collapsedTry, availBottomW).totalW <= availBottomW) {
                variants.push(collapsedTry);
              }
            }
          }
        }
        for (const vCols of variants) {
          const vMax = Math.max(...vCols.map((c) => c.h));
          const vCurOver2 = Boolean(vCols[i] && hasOver2LineCard(def.ids, vCols[i].cardW));
          if ((curOver2 && !vCurOver2) || vMax < bestMaxH || (vMax === bestMaxH && cand.h < bestColH)) {
            bestCols = vCols;
            bestMaxH = vMax;
            bestColH = cand.h;
            curOver2 = vCurOver2;
          }
        }
      }
      if (bestCols) bottomCols = bestCols;
    }
    const bottomFit = fitBottomGaps(bottomCols, Math.max(maxPlaneW, topRowNaturalW));
    const bottomGaps = bottomFit.gaps;
    const bottomRowW = bottomFit.totalW;
    const bottomRowH = bottomCols.reduce((mx, c) => Math.max(mx, c.h), 0);

    // 7. Compute outer frame & aspect `[1.60, 1.90]` within `<= 1920x1080`
    // Order Standby chips strictly in Primary left-to-right column order (Edge -> Primary col/row -> Bottom)
    const priColRank = new Map();
    priGridRows.forEach((row, rIdx) => {
      row.forEach((cid, cIdx) => {
        if (cid && !priColRank.has(cid)) priColRank.set(cid, 20 + cIdx * 10 + rIdx);
      });
    });
    const sbOrderRank = (/** @type {ComponentId} */ cid) => {
      if (edgeIds.includes(cid)) return edgeIds.indexOf(cid);
      if (guardIds.includes(cid) && !priColRank.has(cid)) return 10 + guardIds.indexOf(cid);
      const pr = priColRank.get(cid);
      if (pr !== undefined) return pr;
      if (cid === 'kms-ekm' || cid === 'catalog') return 80;
      if (cid === 'spanner-dr' || cid === 'sessions' || cid === 'memory-bank' || cid === 'rag-grounding') return 90;
      return 100;
    };
    const orderedStandbyList = [...standbyList].sort((a, b) => sbOrderRank(a) - sbOrderRank(b));
    const sbMaxCols198 = Math.max(1, Math.floor((maxPlaneW - 16 + 12) / (198 + 12)));
    const sbCols2Try = orderedStandbyList.length > 0 ? Math.ceil(orderedStandbyList.length / 2) : 1;
    const canCompact2Rows =
      orderedStandbyList.length > 2 * sbMaxCols198 &&
      Math.floor((maxPlaneW - 16 - Math.max(0, sbCols2Try - 1) * 8) / sbCols2Try) >= 154;
    const sbGapX = canCompact2Rows ? 8 : 12;
    const sbChipMinW = canCompact2Rows ? 154 : 198;
    const sbRowsCount = orderedStandbyList.length <= sbMaxCols198 ? 1 : orderedStandbyList.length <= 2 * sbMaxCols198 || canCompact2Rows ? 2 : 3;
    const sbCols = orderedStandbyList.length > 0 ? Math.max(1, Math.ceil(orderedStandbyList.length / sbRowsCount)) : 1;
    const sbMinPlaneW = orderedStandbyList.length > 0 ? 16 + sbCols * sbChipMinW + Math.max(0, sbCols - 1) * sbGapX : 0;
    const planeW = Math.max(topRowNaturalW, bottomRowW, sbMinPlaneW, 860);
    let gcpW = corridorPad + planeW + rightCorridorPad;
    const sbChipW = Math.min(198, Math.floor((planeW - 16 - Math.max(0, sbCols - 1) * sbGapX) / sbCols));
    /** @type {ComponentId[][]} */
    const sbGridRows = [];
    for (let i = 0; i < orderedStandbyList.length; i += sbCols) {
      sbGridRows.push(orderedStandbyList.slice(i, i + sbCols));
    }
    const sbRowSpecs = sbGridRows.map((rowIds) => ({
      ids: rowIds,
      h: rowIds.reduce((mx, cid) => Math.max(mx, measureStandbyChip(standbyProductLabel(cid, plan), sbChipW).h), 38),
    }));
    const standbyH = plan.multiRegionActive
      ? sbRowSpecs.length > 0
        ? 26 + sbRowSpecs.reduce((s, r) => s + r.h, 0) + Math.max(0, sbRowSpecs.length - 1) * 4 + 5
        : 46
      : 0;

    // Dedicated bottom lanes so top-to-bottom pills never sit on another wire or box header.
    // In MR, left wires detour via `leftSpineX` (`<= sec.w`) and right wires via `rightSpineX` (`>= state.x`), so left & right lanes are horizontally disjoint.
    const stateColDef = bottomCols.find((c) => c.key === 'state');
    const stateRow0TopIds = (stateColDef?.rowSlots[0]?.ids ?? []).filter(
      (scid) => !(scid === 'spanner-dr' && secIds.includes('kms-ekm')),
    );
    const hasTopStateWire = stateRow0TopIds.length >= 1;
    const hasStateRow0Multi = stateRow0TopIds.length >= 2;
    const findPriPos = (/** @type {ComponentId} */ cid) => {
      for (let r = 0; r < priGridRows.length; r++) {
        const c = priGridRows[r]?.indexOf(cid) ?? -1;
        if (c >= 0) return { r, c };
      }
      return null;
    };
    const egressUsesRightBridge = (/** @type {ComponentId} */ srcId) => {
      if (!plan.multiRegionActive || !egressIds.includes(srcId)) return false;
      const rc = findPriPos(srcId);
      if (!rc) return false;
      const hasBelow = priGridRows.slice(rc.r + 1).some((row) => Boolean(row[rc.c]));
      if (!hasBelow) return false;
      const rowBlocks =
        rc.c === priCols - 1 &&
        priGridRows.slice(rc.r + 1).some((row) =>
          row.some((aid, ac) =>
            aid &&
            row.some((bid, bc) =>
              bid &&
              bc > ac &&
              (priCols >= 3 ? ac <= 1 && bc >= 2 : ac === 0 && bc >= 1) &&
              ((aid === 'identity' && (bid === 'auth-manager' || bid === 'secret-manager')) ||
                (aid === 'auth-manager' && bid === 'secret-manager')),
            ),
          ),
        );
      const dropTooClose = rc.c >= 2 && priGap12 < 56;
      return rowBlocks || dropTooClose;
    };
    const uapTgtId = /** @type {ComponentId} */ (egressIds.includes('gateway-out') ? 'gateway-out' : v.apigeeInPathCard || v.apigeeExtProcCard ? 'apigee-edge' : v.inGcp ? 'compute' : 'identity');
    const uapUsesRightBridge = Boolean(
      plan.multiRegionActive &&
        secIds.includes('access-uap') &&
        ((secIds.includes('catalog') && !v.hasAuthManager) ||
          Boolean(egressIds.length > 0 && v.hasAuthManager) ||
          egressUsesRightBridge(uapTgtId)),
    );
    const catUsesSbBridgeOnly = plan.multiRegionActive && secIds.includes('access-uap') && secIds.includes('catalog');
    const catSrcGridId = /** @type {ComponentId} */ (v.hasAuthManager ? 'auth-manager' : egressIds.includes('gateway-out') ? 'gateway-out' : egressIds.includes('apigee-edge') ? 'apigee-edge' : v.inGcp ? 'compute' : 'identity');
    const catSrcRC = findPriPos(catSrcGridId);
    const catUsesRightBridge = Boolean(
      plan.multiRegionActive &&
        secIds.includes('catalog') &&
        egressUsesRightBridge(catSrcGridId),
    );
    const idRC = findPriPos('identity');
    const cardRightOfIdTop = Boolean(idRC && priGridRows[idRC.r]?.some((cid, c) => Boolean(cid) && c > idRC.c));
    const singleVaultLaneNeeded = Boolean(!plan.multiRegionActive && v.hasHashiCorpVault && cardRightOfIdTop && idRC);
    const apRC = !v.apigeeAtIngress && (v.apigeeInPathCard || v.apigeeExtProcCard) ? findPriPos('apigee-edge') : null;
    const apBypassSingleNeeded = Boolean(
      !plan.multiRegionActive &&
        hasApMedTargets &&
        apRC &&
        priGridRows[apRC.r]?.some((cid, c) => Boolean(cid) && c > apRC.c),
    );
    /** @type {('cat' | 'uap' | 'kms')[]} */
    const leftBottomLanes = [
      ...(secIds.includes('catalog') && !catUsesSbBridgeOnly && !catUsesRightBridge ? [/** @type {const} */ ('cat')] : []),
      ...(secIds.includes('kms-ekm') && !stateIds.includes('spanner-dr') ? [/** @type {const} */ ('kms')] : []),
      ...(secIds.includes('access-uap') && !uapUsesRightBridge ? [/** @type {const} */ ('uap')] : []),
    ];
    /** @type {('uap' | 'cat' | 'state' | 'state2' | 'obs')[]} */
    const rightBottomLanes = [
      ...(uapUsesRightBridge ? [/** @type {const} */ ('uap')] : []),
      ...(catUsesRightBridge ? [/** @type {const} */ ('cat')] : []),
      ...(!v.inGcp && hasStateRow0Multi ? [/** @type {const} */ ('state2')] : []),
      ...(hasTopStateWire ? [/** @type {const} */ ('state')] : []),
      ...(v.inGcp && hasStateRow0Multi ? [/** @type {const} */ ('state2')] : []),
      ...(obsIds.includes('cloud-trace-log') ? [/** @type {const} */ ('obs')] : []),
    ];
    /** @type {('ap' | 'vault' | 'cat' | 'uap' | 'kms' | 'state' | 'state2' | 'obs')[]} */
    const activeBottomLanes = [
      ...(apBypassSingleNeeded ? [/** @type {const} */ ('ap')] : []),
      ...(singleVaultLaneNeeded ? [/** @type {const} */ ('vault')] : []),
      ...(secIds.includes('catalog') ? [/** @type {const} */ ('cat')] : []),
      ...(secIds.includes('kms-ekm') && !stateIds.includes('spanner-dr') ? [/** @type {const} */ ('kms')] : []),
      ...(secIds.includes('access-uap') ? [/** @type {const} */ ('uap')] : []),
      ...(hasTopStateWire ? [/** @type {const} */ ('state')] : []),
      ...(hasStateRow0Multi ? [/** @type {const} */ ('state2')] : []),
      ...(obsIds.includes('cloud-trace-log') ? [/** @type {const} */ ('obs')] : []),
    ];
    const bottomLaneSlotCount = plan.multiRegionActive
      ? v.inGcp
        ? Math.max(leftBottomLanes.length, rightBottomLanes.length)
        : leftBottomLanes.length + rightBottomLanes.length
      : activeBottomLanes.length;
    const noPillBottomLanes = !plan.multiRegionActive ? (apBypassSingleNeeded ? 1 : 0) + (singleVaultLaneNeeded ? 1 : 0) : 0;
    const pillBottomLanes = !plan.multiRegionActive ? Math.max(0, activeBottomLanes.length - noPillBottomLanes) : 0;
    let bottomAisleH =
      bottomLaneSlotCount > 0
        ? plan.multiRegionActive
          ? 13 + Math.max(bottomLaneSlotCount * 15, v.inGcp && rightBottomLanes.length === 2 ? 38 : 0)
          : noPillBottomLanes > 0
            ? 6 + noPillBottomLanes * 6 + 10 + Math.max(0, pillBottomLanes - 1) * 20 + 22
            : 10 + bottomLaneSlotCount * 20 + 12
        : 38;

    const priExpressPad = compTopExprNeeded ? (needsTopEgWire ? 62 : hasStateRow0Multi ? 52 : 46) : 12;
    const priBoxH = priHdr.hdrH + priExpressPad + priCoreStackH + 6;
    const topRowH = Math.max(edgeBoxH, priBoxH);

    const uapTgtRC = findPriPos(uapTgtId);
    const uapDirectLeft = Boolean(!hasEdgeSection && uapTgtRC?.c === 0);
    const catDirectLeft = Boolean(!hasEdgeSection && catSrcRC?.c === 0 && !v.hasAuthManager);
    const kmsTgtId = /** @type {ComponentId} */ (stateIds.includes('spanner-dr') ? 'spanner-dr' : v.hasSecretManager ? 'secret-manager' : v.inGcp ? 'compute' : 'identity');
    const kmsDirectOrState = stateIds.includes('spanner-dr') || (!hasEdgeSection && (findPriPos(kmsTgtId)?.c ?? 1) === 0);
    const needsSbBridge =
      !v.inGcp ||
      (secIds.includes('access-uap') && !uapUsesRightBridge && !uapDirectLeft) ||
      (secIds.includes('catalog') && !catUsesRightBridge && !catDirectLeft) ||
      (secIds.includes('kms-ekm') && !kmsDirectOrState);
    const kmsPillOnBridge = needsSbBridge && secIds.includes('kms-ekm') && !stateIds.includes('spanner-dr');

    // Start Zone 1/2 boxes below blue GCP title bar (`y=10..36`); shrink-wrap `gcpBottom` tightly around children.
    const apMedCorridorNeeded = Boolean(
      plan.multiRegionActive &&
        v.inGcp &&
        (((v.apigeeInPathCard || v.apigeeIngressMediates) &&
          listDestinations(plan).some((d) => d.kind === 'mcp' || d.kind === 'api' || d.kind === 'agent')) ||
          (hasEdgeSection && (v.apigeeAtIngress || v.apigeeInPathCard) && !egressIds.includes('gateway-out') && listDestinations(plan).length > 0)),
    );
    const sbTitlePre = standbyShortReg ? `STDBY · ${standbyShortReg}` : standbyTitle;
    const sbFailLeftNeeded = Boolean(
      plan.multiRegionActive &&
        v.inGcp &&
        orderedStandbyList[0] === 'compute' &&
        (resolveHeaderSafeTopX(0, 999, sbTitlePre, '', false, 8, sbChipW) === null || hasEdgeSection),
    );
    const baseTopY = 39;
    const baseTopRowBottom = baseTopY + topRowH;
    let baseStandbyY =
      baseTopRowBottom +
      (apMedCorridorNeeded
        ? needsSbBridge
          ? sbFailLeftNeeded
            ? 73
            : kmsPillOnBridge ? 68 : 59
          : 44
        : needsSbBridge
          ? sbFailLeftNeeded
            ? 65
            : kmsPillOnBridge ? 62 : 55
          : v.hasHashiCorpVault
            ? 44
            : 38);
    let baseStandbyBottom = plan.multiRegionActive ? baseStandbyY + standbyH : baseTopRowBottom;
    let baseBottomY = (plan.multiRegionActive ? baseStandbyBottom : baseTopRowBottom) + bottomAisleH;
    let baseBottomMaxBottom = bottomRowH > 0 ? baseBottomY + bottomRowH : baseStandbyBottom;

    // Client & External Host (`leftMargin` already computed above for `maxPlaneW`)
    const auth3loCaller = plan.inputs.creds === 'user' && v.hasAuthManager;
    const hasCallerPill = auth3loCaller || plan.inputs.authzModel === 'hitl-policy';
    const callerH = measureCallerH(plan, clientW - 12, hasCallerPill);
    const idpH = byoIdp ? measureCardLayout('idp-byo', plan, clientW - 12).h : 0;
    const baseCallerY = baseTopY + 26 + 8;
    const baseClientTop = Math.max(10, baseCallerY - 32);
    const clientH = byoIdp ? 26 + 6 + callerH + 40 + Math.max(88, idpH) + 6 : 26 + 6 + callerH + 6;
    const extHdr = !v.inGcp ? containerHeaderLayout(extW, 'EXTERNAL HOST', '3P', false) : { hdrH: 26 };
    const compH = !v.inGcp ? measureCardLayout('compute', plan, extW - 12).h : 0;
    const baseExtBoxY = !v.inGcp ? baseClientTop + clientH + 38 : 0;
    const extBoxH = !v.inGcp ? extHdr.hdrH + 6 + compH + 8 : 0;
    const baseLeftColBottom = !v.inGcp ? baseExtBoxY + extBoxH : baseClientTop + clientH;

    let z3Tmp = computeZone3Layout(plan, v, 0, zW, baseBottomY, Math.max(82, bottomRowH), 0);
    let baseNaturalGcpBottom = Math.max(baseBottomMaxBottom + (v.hasExternalCustodyEkm ? 9 : 7), baseTopRowBottom + 8);
    let baseContentBottom = Math.max(baseNaturalGcpBottom, z3Tmp.zone3Bottom, baseLeftColBottom);

    let rawW = leftMargin + clientW + leftGap + gcpW + rightGap + zW + rightOuterPad;
    let baseRawH = baseContentBottom + 50;
    if (plan.multiRegionActive && baseRawH > 1080) {
      const minSbGap = needsSbBridge ? 64 : 41;
      const trimStandby = Math.min(baseRawH - 1080, Math.max(0, baseStandbyY - baseTopRowBottom - minSbGap));
      const remAfterSb = baseRawH - 1080 - trimStandby;
      const trimAisle = v.inGcp && bottomLaneSlotCount <= 2 ? Math.min(remAfterSb, Math.max(0, bottomAisleH - 43)) : 0;
      const totalTrim = trimStandby + trimAisle;
      if (totalTrim > 0) {
        baseStandbyY -= trimStandby;
        baseStandbyBottom -= trimStandby;
        bottomAisleH -= trimAisle;
        baseBottomY -= totalTrim;
        baseBottomMaxBottom -= totalTrim;
        z3Tmp = computeZone3Layout(plan, v, 0, zW, baseBottomY, Math.max(82, bottomRowH), 0);
        baseNaturalGcpBottom = Math.max(baseBottomMaxBottom + (v.hasExternalCustodyEkm ? 9 : 7), baseTopRowBottom + 8);
        baseContentBottom = Math.max(baseNaturalGcpBottom, z3Tmp.zone3Bottom, baseLeftColBottom);
        baseRawH = baseContentBottom + 50;
      }
    }
    if (rawW / baseRawH < 1.64 && rawW < 1920) {
      const needW = Math.min(1920 - rawW, Math.ceil(baseRawH * 1.68) - rawW);
      const addLeft = Math.floor(needW / 2);
      const addRight = needW - addLeft;
      leftGap += addLeft;
      rightGap += addRight;
      rawW = leftMargin + clientW + leftGap + gcpW + rightGap + zW + rightOuterPad;
    }
    const targetH = rawW / baseRawH > 1.88 ? Math.min(1080, Math.ceil(rawW / 1.87)) : baseRawH;
    const finalVh = Math.max(baseRawH, Math.min(1080, targetH));
    const finalVw = rawW;
    const footerY = finalVh - 46;
    // Vertically centre the content block inside the fixed 16:9 canvas between top edge and footer.
    const yShift = Math.max(0, Math.floor((footerY - baseContentBottom - 10) / 2));
    const topY = baseTopY + yShift;
    const topRowBottom = baseTopRowBottom + yShift;
    const standbyY = baseStandbyY + yShift;
    const standbyBottom = baseStandbyBottom + yShift;
    const bottomY = baseBottomY + yShift;
    const bottomMaxBottom = baseBottomMaxBottom + yShift;
    const callerY = baseCallerY + yShift;
    const clientTop = baseClientTop + yShift;
    const extBoxY = baseExtBoxY + yShift;
    const gcpTop = 10 + yShift;
    const gcpBottom = baseNaturalGcpBottom + yShift;
    const gcpH = gcpBottom - gcpTop;

    const gcpX = leftMargin + clientW + leftGap;
    const planeX = gcpX + corridorPad;
    const zX = gcpX + gcpW + rightGap;
    const z3 = computeZone3Layout(plan, v, zX, zW, bottomY, Math.max(82, bottomRowH), yShift);

    currentVw = finalVw;
    currentVh = finalVh;
    out.setAttribute('viewBox', `0 0 ${finalVw} ${finalVh}`);
    out.setAttribute('data-export-body-height', String(footerY - 6));
    const style = svgEl('style', { 'data-svg-styles': '' }, SVG_CSS);
    out.replaceChildren(style, renderDefs(), svgEl('rect', { x: 0, y: 0, width: finalVw, height: finalVh, class: 'svg-bg' }));

    /** @type {Record<string, { x: number, y: number, w: number, h: number, row?: number, col?: number }>} */
    const pos = {};

    // Client + External Host
    out.append(
      svgEl('rect', { x: leftMargin, y: clientTop, width: clientW, height: clientH, rx: 8, class: 'svg-ext-zone' }),
      drawContainerHeader(leftMargin, clientTop, clientW, 'CLIENT', 'svg-zone-title'),
      drawCallerCard(plan, leftMargin + 6, callerY, clientW - 12, callerH),
    );
    if (byoIdp) {
      out.append(drawComponentCard('idp-byo', plan, leftMargin + 6, callerY + callerH + 40, clientW - 12, Math.max(88, idpH)));
    }
    if (!v.inGcp) {
      out.append(
        svgEl('rect', { x: leftMargin, y: extBoxY, width: extW, height: extBoxH, rx: 8, class: 'svg-ext-zone' }),
        drawContainerHeader(leftMargin, extBoxY, extW, 'EXTERNAL HOST', 'svg-zone-title', '3P'),
      );
      pos.compute = { x: leftMargin + 6, y: extBoxY + extHdr.hdrH + 6, w: extW - 12, h: compH, col: -1, row: 0 };
      out.append(drawComponentCard('compute', plan, pos.compute.x, pos.compute.y, pos.compute.w, compH));
    }

    // Google Cloud Landscape Frame
    const hdrTitle = plan.multiRegionActive
      ? v.inGcp
        ? 'Google Cloud · Multi-Region Landscape Topology'
        : 'Google Cloud · Multi-Region Control Plane'
      : v.inGcp
        ? 'Google Cloud · Agent Landscape Topology'
        : 'Google Cloud · Control Plane';
    const hdrParts = [
      plan.inputs.project ? `Proj: ${plan.inputs.project}` : '',
      plan.inputs.agent ? `Agent: ${plan.inputs.agent}` : '',
      regionDesc,
      plan.inputs.vpcsc ? 'VPC-SC' : '',
    ].filter(Boolean);
    const metaAvail = Math.max(10, Math.floor((gcpW - 76 - measureSvgHeaderWidth(hdrTitle, false)) / 8.5));
    let metaText = hdrParts.join(' · ');
    if (metaText.length > metaAvail) metaText = `${regionDesc}${plan.inputs.vpcsc ? ' · VPC-SC' : ''}`;
    if (metaText.length > metaAvail) metaText = regionDesc;
    out.append(
      svgEl('rect', { x: gcpX, y: gcpTop, width: gcpW, height: gcpH, rx: 8, class: 'svg-gcp-zone' }),
      svgEl('path', { d: `M ${gcpX} ${gcpTop + 26} L ${gcpX} ${gcpTop + 8} Q ${gcpX} ${gcpTop} ${gcpX + 8} ${gcpTop} L ${gcpX + gcpW - 8} ${gcpTop} Q ${gcpX + gcpW} ${gcpTop} ${gcpX + gcpW} ${gcpTop + 8} L ${gcpX + gcpW} ${gcpTop + 26} Z`, class: 'svg-gcp-header' }),
      svgEl('circle', { cx: gcpX + 13, cy: gcpTop + 13, r: 2.5, fill: '#ea4335' }),
      svgEl('circle', { cx: gcpX + 20, cy: gcpTop + 13, r: 2.5, fill: '#fbbc04' }),
      svgEl('circle', { cx: gcpX + 27, cy: gcpTop + 13, r: 2.5, fill: '#34a853' }),
      svgEl('circle', { cx: gcpX + 34, cy: gcpTop + 13, r: 2.5, fill: '#ffffff' }),
      svgEl('text', { x: gcpX + 44, y: gcpTop + 17, class: 'svg-gcp-header-text' }, hdrTitle),
      svgEl('text', { x: gcpX + gcpW - 12, y: gcpTop + 17, 'text-anchor': 'end', class: 'svg-gcp-header-meta' }, metaText),
    );

    // Draw Edge & Guardrails Box (Left of Primary, row-aligned)
    const edgeX = planeX;
    if (hasEdgeSection) {
      out.append(drawSpanningPlane(edgeX, topY, edgeBoxW, edgeBoxH, edgeTitle, 'tone-gateway', edgeTag));
      let curEdgeY = topY + edgeHdr.hdrH + 10;
      edgeRowSpecs.forEach((rSpec, rIdx) => {
        rSpec.cells.forEach((cell, cIdx) => {
          if (!cell) return;
          const { cid, m } = cell;
          const cardX = edgeX + 8 + cIdx * (edgeColW + edgeSubGap);
          pos[cid] = { x: cardX, y: curEdgeY, w: edgeColW, h: rSpec.h, row: rIdx, col: cIdx };
          if (m.isEdge && 'eb' in m && m.eb) {
            const b = m.eb;
            const { blocked, pillLabel, pw, badgeMovesDown, roleLines, extraRoleH, nameLines, subLines } = m;
            trackCardRect(cardX, curEdgeY, edgeColW, rSpec.h, blocked);
            const g = makeNodeGroup(b.id, `${b.name}: ${b.sub}${blocked ? ' (Blocked)' : ''}`, blocked ? 'is-unavailable' : 'is-recommended');
            const textX = cardX + 51;
            const nameY = (nameLines.length > 1 ? curEdgeY + 43 : curEdgeY + 45) + extraRoleH;
            const subY = nameY + (nameLines.length - 1) * 22 + 21;
            g.append(
              svgEl('rect', { x: cardX, y: curEdgeY, width: edgeColW, height: rSpec.h, rx: 6, class: 'svg-box' }),
              leftAccentBar(cardX, curEdgeY, rSpec.h, 4),
              glyph(b.glyph, cardX + 8, Math.round(curEdgeY + (rSpec.h - 40) / 2), 40, b.name),
              textLines(textX, curEdgeY + 19, roleLines, 15, 'svg-title'),
              textLines(textX, nameY, nameLines, 22, 'svg-label'),
              textLines(textX, subY, subLines, 19, 'svg-sub'),
            );
            if (pillLabel) {
              const cls = blocked ? 'svg-badge-err' : b.stageBadge ? 'svg-badge-info' : b.warn ? 'svg-badge-warn' : 'svg-badge-info';
              const tCls = blocked ? 'svg-badge-err-text' : b.stageBadge ? 'svg-badge-info-text' : b.warn ? 'svg-badge-warn-text' : 'svg-badge-info-text';
              const px = badgeMovesDown ? textX : cardX + edgeColW - pw - 6;
              const py = badgeMovesDown ? curEdgeY + rSpec.h - 25 : curEdgeY + 4;
              if (badgeMovesDown) g.append(svgEl('circle', { cx: cardX + edgeColW - 11, cy: curEdgeY + 14, r: 3.5, class: 'svg-status-dot' }));
              g.append(
                svgEl('rect', { x: px, y: py, width: pw, height: 20, rx: 10, class: cls }),
                svgEl('text', { x: px + pw / 2, y: py + 14, 'text-anchor': 'middle', class: tCls }, pillLabel),
              );
            } else {
              g.append(svgEl('circle', { cx: cardX + edgeColW - 11, cy: curEdgeY + 14, r: 3.5, class: 'svg-status-dot' }));
            }
            out.append(g);
          } else {
            out.append(drawComponentCard(cid, plan, cardX, curEdgeY, edgeColW, rSpec.h));
          }
        });
        curEdgeY += rSpec.h + edgeVGap;
      });
    }

    // Draw Primary Compute + Identity/Auth/Secrets + Egress Box
    const priX = hasEdgeSection ? edgeX + edgeBoxW + edgeToPriGap : planeX;
    out.append(
      svgEl('rect', { x: priX, y: topY, width: priW, height: priBoxH, rx: 8, class: 'svg-project-zone' }),
      drawContainerHeader(priX, topY, priW, priTitle, 'svg-zone-title', priTag),
    );
    let curPriY = topY + priHdr.hdrH + priExpressPad;
    priRowSpecs.forEach((spec, rIdx) => {
      spec.cids.forEach((cid, cIdx) => {
        if (!cid) return;
        const cx = priX + (priColOffsets[cIdx] ?? 8);
        const cw = priWAt(cIdx);
        pos[cid] = { x: cx, y: curPriY, w: cw, h: spec.h, row: rIdx, col: cIdx };
        out.append(drawComponentCard(cid, plan, cx, curPriY, cw, spec.h));
      });
      curPriY += spec.h + priRowGapAfter(rIdx);
    });
    const egressX = priX + (priColOffsets[Math.max(0, priCols - 1)] ?? 8);

    // Draw Horizontal Standby Strip (MR only)
    /** @type {Record<string, { x: number, y: number, w: number, h: number }>} */
    const sPos = {};
    let sbHdrTitle = standbyTitle;
    let sbHdrTag = '';
    let standbyZoneW = planeW;
    if (plan.multiRegionActive) {
      const sbShortFull = standbyShortReg ? `STANDBY · ${standbyShortReg}` : standbyTitle;
      const sbCompactTitle = standbyShortReg ? `STDBY · ${standbyShortReg}` : standbyTitle;
      const sbPackedW = sbRowSpecs.length > 0 ? 16 + sbCols * sbChipW + Math.max(0, sbCols - 1) * sbGapX : planeW;
      const chip0W = sbRowSpecs.length > 0 ? sbChipW : planeW - 16;
      const chip0X = planeX + 8;
      sbHdrTag = 'mirrors primary';
      if (resolveHeaderSafeTopX(planeX, planeW, standbyTitle, sbHdrTag, false, chip0X, chip0W) !== null) {
        sbHdrTitle = standbyTitle;
      } else if (resolveHeaderSafeTopX(planeX, planeW, sbShortFull, sbHdrTag, false, chip0X, chip0W) !== null) {
        sbHdrTitle = sbShortFull;
      } else if (resolveHeaderSafeTopX(planeX, planeW, sbCompactTitle, sbHdrTag, false, chip0X, chip0W) !== null) {
        sbHdrTitle = sbCompactTitle;
      } else {
        sbHdrTitle = sbShortFull;
      }
      const sbSingleHdr = containerHeaderLayout(planeW, sbHdrTitle, sbHdrTag, false);
      if (sbSingleHdr.stacked) {
        sbHdrTitle = sbCompactTitle;
        sbHdrTag = containerHeaderLayout(planeW, sbHdrTitle, 'mirrors', false).stacked ? '' : 'mirrors';
      }
      const sbMinHdrW = containerHeaderLayout(planeW, sbHdrTitle, sbHdrTag, false).minSingleW;
      standbyZoneW = sbRowSpecs.length > 0 ? Math.min(planeW, Math.max(sbPackedW, Math.min(planeW, sbMinHdrW))) : planeW;
      out.append(
        svgEl('rect', { x: planeX, y: standbyY, width: standbyZoneW, height: standbyH, rx: 8, class: 'svg-standby-zone' }),
        drawContainerHeader(planeX, standbyY, standbyZoneW, sbHdrTitle, 'svg-zone-title', sbHdrTag),
      );
      if (sbRowSpecs.length === 0) {
        out.append(
          svgEl('text', { x: planeX + Math.round(standbyZoneW / 2), y: Math.round(standbyY + 26 + (standbyH - 26) / 2 + 4), 'text-anchor': 'middle', class: 'svg-scope-tag' }, 'All global'),
        );
      } else {
        const sbStep = sbChipW + sbGapX;
        let curSbY = standbyY + 26;
        sbRowSpecs.forEach((spec) => {
          spec.ids.forEach((scid, cIdx) => {
            const sx = planeX + 8 + cIdx * sbStep;
            sPos[scid] = { x: sx, y: curSbY, w: sbChipW, h: spec.h };
            out.append(drawStandbyMirrorRow(scid, standbyProductLabel(scid, plan), sx, curSbY, sbChipW, spec.h));
          });
          curSbY += spec.h + 4;
        });
      }
    }

    // Draw Bottom Shared Row Columns (Security | State | Observability side by side)
    /** @type {Record<string, { x: number, y: number, w: number, h: number }>} */
    const botBoxRect = {};
    /** @type {Record<string, { bandIdx: number, key: string, x: number, y: number, w: number, h: number, title: string, tag: string, cols: number, col: number, row: number }>} */
    const botCardBand = {};
    let curBotX = planeX;
    bottomCols.forEach((colDef, colIdx) => {
      botBoxRect[colDef.key] = { x: curBotX, y: bottomY, w: colDef.w, h: colDef.h };
      out.append(drawSpanningPlane(curBotX, bottomY, colDef.w, colDef.h, colDef.title, colDef.tone, colDef.tag));
      colDef.rowSlots.forEach((rSpec, rIdx) => {
        const yAbs = bottomY + rSpec.relY;
        rSpec.ids.forEach((cid, cIdx) => {
          const xAbs = curBotX + 8 + cIdx * (colDef.unitW + colDef.colGap);
          botCardBand[cid] = {
            bandIdx: colIdx,
            key: colDef.key,
            x: curBotX,
            y: bottomY,
            w: colDef.w,
            h: colDef.h,
            title: colDef.title,
            tag: colDef.tag,
            cols: colDef.cols,
            col: cIdx,
            row: rIdx,
          };
          if (cid === 'resilience') {
            pos.resilience = { x: xAbs, y: yAbs, w: colDef.cardW, h: rSpec.h, row: rIdx, col: cIdx };
            out.append(drawResilienceCard(plan, xAbs, yAbs, colDef.cardW, rSpec.h));
          } else {
            const cardH = rSpec.ids.includes('resilience') ? measureCardLayout(cid, plan, colDef.cardW).h : rSpec.h;
            pos[cid] = { x: xAbs, y: yAbs, w: colDef.cardW, h: cardH, row: rIdx, col: cIdx };
            out.append(drawComponentCard(cid, plan, xAbs, yAbs, colDef.cardW, cardH));
          }
        });
      });
      curBotX += colDef.w + (bottomGaps[colIdx] ?? 50);
    });

    // Draw Zone 3 (`DESTINATIONS` + External services)
    const z3Out = renderZone3(plan, v, z3, zX, zW, out);
    const allOutboundTargets = [
      ...z3Out.destTargets,
      ...(z3Out.extRagMidY !== null ? [{ nodeId: /** @type {ComponentId} */ ('rag-grounding'), yMid: z3Out.extRagMidY }] : []),
    ];

    // 8. Orthogonal Wires (open aisles, 0 crossings, >= 28px shafts, 0 pill collisions)
    /** @type {SVGGElement[]} */
    const wires = [];
    const midYOf = (/** @type {{ y: number, h: number }} */ b) => Math.round(b.y + b.h / 2);
    const leftBridgeX = leftMargin + (!v.inGcp ? Math.max(clientW, extW) + 34 : clientW + (compactTopRow || use3ColEdge ? 24 : 34));
    const leftSpineX = planeX - (compactTopRow || use3ColEdge ? 31 : 36);
    const rightSpineX = planeX + planeW + 38;
    const edgeAisleX = edgeX + 8 + edgeColW + Math.round(edgeSubGap * 0.5);
    const priToGcpAisleX = edgeX + edgeBoxW + (compactTopRow ? 30 : 36);
    const priSubAisleX = priX + 8 + priUnitW + Math.round(subGap * 0.5);
    const egAisleX = priCols >= 3 ? priX + 8 + 2 * priUnitW + subGap + Math.round(priGap12 * 0.5) : priSubAisleX;
    const priExprY = topY + priHdr.hdrH + 21;
    const standbyLaneY = topRowBottom + (apMedCorridorNeeded ? 25 : needsSbBridge ? 15 : 19);
    /** @param {'ap' | 'vault' | 'cat' | 'uap' | 'kms' | 'state' | 'state2' | 'obs'} k */
    const laneYOf = (k) => {
      if (plan.multiRegionActive) {
        if (!v.inGcp) {
          const allMrLanes = [...leftBottomLanes, ...rightBottomLanes];
          const idx = allMrLanes.indexOf(/** @type {never} */ (k));
          const posIdx = idx >= 0 ? idx : 0;
          return bottomY - 15 - (Math.max(1, bottomLaneSlotCount) - 1 - posIdx) * 15;
        }
        const isRight = k === 'state' || k === 'state2' || k === 'obs' || (k === 'uap' && uapUsesRightBridge) || (k === 'cat' && catUsesRightBridge);
        const sideArr = isRight ? rightBottomLanes : leftBottomLanes;
        const idx = sideArr.indexOf(/** @type {never} */ (k));
        const posIdx = idx >= 0 ? idx : 0;
        if (isRight) {
          const rightPitch = Math.max(15, Math.min(24, Math.floor((bottomAisleH - 13) / Math.max(1, sideArr.length))));
          return bottomY - 15 - (Math.max(1, sideArr.length) - 1 - posIdx) * rightPitch;
        }
        return bottomY - 15 - (Math.max(1, bottomLaneSlotCount) - 1 - posIdx) * 15;
      }
      const idx = activeBottomLanes.indexOf(k);
      const posIdx = idx >= 0 ? idx : 0;
      if (noPillBottomLanes > 0) {
        if (posIdx < noPillBottomLanes) return topRowBottom + 6 + posIdx * 6;
        return bottomY - 22 - (Math.max(1, activeBottomLanes.length) - 1 - posIdx) * 20;
      }
      return bottomY - 22 - (Math.max(1, activeBottomLanes.length) - 1 - posIdx) * 20;
    };
    const botLaneUpperY = laneYOf('cat');
    const botLaneLowerY = laneYOf('obs');
    const botOuterLaneY = Math.min(bottomMaxBottom + 8, gcpBottom - 8);
    const destTrunkX = gcpX + gcpW + 14;
    const vaultTrunkX = gcpX + gcpW + 20;
    const ekmTrunkX = gcpX + gcpW + 26;
    const siemTrunkX = gcpX + gcpW + 32;
    const apTrunkX = gcpX + gcpW + (hasApMedTargets ? 18 : compactTopRow ? 64 : 38);
    const dataKind = v.gwDeferred && !v.geOnRuntime ? 'gap' : 'flow';

    if (byoIdp) {
      const cxClient = leftMargin + 6 + Math.round((clientW - 12) / 2);
      wires.push(connector(`M ${cxClient} ${callerY + callerH} L ${cxClient} ${callerY + callerH + 38}`, 'control', ['caller', 'idp-byo'], { pill: { x: cxClient, y: callerY + callerH + 19, text: 'SSO' } }));
    }

    const firstEdgeOrGuard = edgeIds[0] ?? guardIds[0];
    const priEntryId = /** @type {ComponentId} */ (v.inGcp ? 'compute' : pos['model-armor'] && v.modelArmorDirect ? 'model-armor' : pos.identity ? 'identity' : egressIds[0] ?? 'identity');
    const gcpEntryId = /** @type {ComponentId} */ (firstEdgeOrGuard ?? priEntryId);
    const gcpEntryBox = pos[gcpEntryId];
    const callerOutY = byoIdp ? callerY + callerH + 84 : callerY + Math.round(callerH / 2);
    const callerLeftX = leftMargin + 6;
    const callerRightX = leftMargin + 6 + (clientW - 12);
    const callerNodes = byoIdp ? ['caller', 'idp-byo'] : ['caller'];

    if (!v.inGcp && pos.compute) {
      const comp = pos.compute;
      const compInY = midYOf(comp);
      const extLeftGutterX = 32;
      wires.push(
        connector(`M ${callerLeftX} ${callerOutY} L ${extLeftGutterX} ${callerOutY} L ${extLeftGutterX} ${compInY} L ${comp.x - 2} ${compInY}`, dataKind, [...callerNodes, 'compute'], {
          pill: { x: extLeftGutterX, y: Math.round((callerOutY + compInY) / 2), text: 'HTTPS' },
          step: { x: extLeftGutterX, y: callerOutY, n: 1 },
        }),
      );
      if (gcpEntryBox) {
        wires.push(
          connector(`M ${comp.x + comp.w} ${compInY} L ${leftBridgeX} ${compInY} L ${leftBridgeX} ${midYOf(gcpEntryBox)} L ${gcpEntryBox.x - 2} ${midYOf(gcpEntryBox)}`, dataKind, ['compute', gcpEntryId], {
            pill: { x: Math.round((leftBridgeX + gcpX) / 2), y: midYOf(gcpEntryBox), text: v.gwDeferred ? 'Direct' : 'OIDC' },
            step: { x: comp.x + comp.w + 20, y: compInY, n: 2 },
          }),
        );
      }
    } else if (gcpEntryBox) {
      const gy = midYOf(gcpEntryBox);
      wires.push(
        connector(`M ${callerRightX} ${callerOutY} L ${leftBridgeX} ${callerOutY} L ${leftBridgeX} ${gy} L ${gcpEntryBox.x - 2} ${gy}`, dataKind, [...callerNodes, gcpEntryId], {
          step: { x: callerRightX + 18, y: callerOutY, n: 1 },
          pill: { x: Math.round((leftBridgeX + gcpX) / 2), y: gy, text: 'HTTPS' },
        }),
      );
    }

    // Internal Edge & Guardrails snake chains (0 diagonal wires) + Edge -> Primary
    for (const [idA, idB] of edgeWirePairs) {
      const a = pos[idA];
      const b = pos[idB];
      if (!a || !b) continue;
      const isGuardStep = guardIds.length > 0 && idB === guardIds[0];
      if (Math.abs(a.x - b.x) < 4) {
        if (b.y > a.y) {
          const sy = a.y + a.h, ey = b.y - 2, cx = Math.round(a.x + a.w / 2);
          wires.push(connector(`M ${cx} ${sy} L ${cx} ${ey}`, 'flow', [idA, idB], isGuardStep ? { step: { x: cx, y: Math.round((sy + ey) / 2), n: 2 } } : {}));
        } else {
          const sy = a.y, ey = b.y + b.h + 2, cx = Math.round(a.x + a.w / 2);
          wires.push(connector(`M ${cx} ${sy} L ${cx} ${ey}`, 'flow', [idA, idB], isGuardStep ? { step: { x: cx, y: Math.round((sy + ey) / 2), n: 2 } } : {}));
        }
      } else if (Math.abs(a.y - b.y) < 4) {
        const my = midYOf(a);
        wires.push(connector(`M ${a.x + a.w} ${my} L ${b.x - 2} ${my}`, 'flow', [idA, idB], isGuardStep ? { step: { x: edgeAisleX, y: my, n: 2 } } : {}));
      } else {
        const turnX =
          a.x < b.x
            ? Math.max(a.x + a.w + 14, Math.min(edgeAisleX, b.x - 41))
            : Math.min(a.x - 14, Math.max(edgeAisleX, b.x + b.w + 41));
        const enterX = a.x < b.x ? b.x - 2 : b.x + b.w + 2;
        wires.push(
          connector(`M ${a.x < b.x ? a.x + a.w : a.x} ${midYOf(a)} L ${turnX} ${midYOf(a)} L ${turnX} ${midYOf(b)} L ${enterX} ${midYOf(b)}`, 'flow', [idA, idB], isGuardStep ? { step: { x: turnX, y: midYOf(b), n: 2 } } : {}),
        );
      }
    }
    if (hasEdgeSection && pos[priEntryId]) {
      const lastPair = edgeWirePairs[edgeWirePairs.length - 1];
      const srcEdgeId = guardIds[guardIds.length - 1] ?? lastPair?.[1] ?? edgeIds[edgeIds.length - 1];
      const srcBox = srcEdgeId ? pos[srcEdgeId] : undefined;
      const dstBox = pos[priEntryId];
      if (srcBox && dstBox && srcEdgeId) {
        wires.push(
          connector(`M ${srcBox.x + srcBox.w} ${midYOf(srcBox)} L ${priToGcpAisleX} ${midYOf(srcBox)} L ${priToGcpAisleX} ${midYOf(dstBox)} L ${dstBox.x - 2} ${midYOf(dstBox)}`, dataKind, [srcEdgeId, priEntryId], {
            step: { x: edgeX + edgeBoxW + 18, y: midYOf(srcBox), n: guardIds.length > 0 ? 3 : 2 },
            pill: { x: Math.round((priToGcpAisleX + priX) / 2), y: midYOf(dstBox), text: 'REST' },
          }),
        );
      }
    }

    // Primary Core Internal Wiring (Compute <-> Model Armor direct, Identity, Auth Manager, Secret Manager)
    const compBox = pos.compute;
    if (v.inGcp && compBox && v.modelArmorDirect && pos['model-armor']) {
      const ma = pos['model-armor'];
      wires.push(
        connector(`M ${compBox.x + compBox.w} ${midYOf(compBox)} L ${ma.x - 2} ${midYOf(ma)}`, 'control', ['compute', 'model-armor'], {
          pill: { x: priSubAisleX, y: midYOf(compBox), text: 'REST / Floor' },
          bidirectional: true,
        }),
      );
    }
    if (pos.identity && compBox) {
      const idBox = pos.identity;
      if (idBox.x === compBox.x) {
        wires.push(
          connector(`M ${Math.round(compBox.x + compBox.w / 2)} ${compBox.y + compBox.h} L ${Math.round(idBox.x + idBox.w / 2)} ${idBox.y - 2}`, 'control', ['compute', 'identity'], {
            pill: { x: Math.round(compBox.x + compBox.w / 2), y: compBox.y + compBox.h + Math.round(vGap / 2), text: federatedLabelFor('compute', plan) },
          }),
        );
      } else if (v.inGcp && idBox.y === compBox.y) {
        wires.push(
          connector(`M ${compBox.x + compBox.w} ${midYOf(compBox)} L ${idBox.x - 2} ${midYOf(idBox)}`, 'control', ['compute', 'identity'], {
            pill: { x: Math.round((compBox.x + compBox.w + idBox.x) / 2), y: midYOf(compBox), text: federatedLabelFor('compute', plan) },
          }),
        );
      } else if (v.inGcp) {
        const dropY = compBox.y + compBox.h + Math.round(vGap / 2);
        wires.push(
          connector(`M ${compBox.x + 48} ${compBox.y + compBox.h} L ${compBox.x + 48} ${dropY} L ${idBox.x - 42} ${dropY} L ${idBox.x - 42} ${midYOf(idBox)} L ${idBox.x - 2} ${midYOf(idBox)}`, 'control', ['compute', 'identity'], {
            pill: { x: Math.round((compBox.x + 48 + idBox.x - 42) / 2), y: dropY, text: federatedLabelFor('compute', plan) },
          }),
        );
      }
    }
    /** @param {ComponentId} srcId @param {{ x: number, y: number, w: number, h: number }} src @param {ComponentId} dstId @param {{ x: number, y: number, w: number, h: number }} dst @param {string} pillText */
    const wirePriDep = (srcId, src, dstId, dst, pillText) => {
      if (dst.y === src.y && dst.x > src.x) {
        const gapW = dst.x - (src.x + src.w);
        const px =
          gapW >= 116 && (pillText === 'Secrets' || pillText === 'Token Exch')
            ? src.x + src.w + (pillText === 'Secrets' ? 42 : 54)
            : Math.round((src.x + src.w + dst.x) / 2);
        wires.push(connector(`M ${src.x + src.w} ${midYOf(src)} L ${dst.x - 2} ${midYOf(dst)}`, 'control', [srcId, dstId], { pill: { x: px, y: midYOf(dst), text: pillText } }));
      } else if (dst.y === src.y && dst.x < src.x) {
        wires.push(connector(`M ${src.x} ${midYOf(src)} L ${dst.x + dst.w + 2} ${midYOf(dst)}`, 'control', [srcId, dstId], { pill: { x: Math.round((dst.x + dst.w + src.x) / 2), y: midYOf(dst), text: pillText } }));
      } else if (Math.abs(dst.x - src.x) < 4 && dst.y > src.y) {
        wires.push(
          connector(`M ${Math.round(src.x + src.w / 2)} ${src.y + src.h} L ${Math.round(dst.x + dst.w / 2)} ${dst.y - 2}`, 'control', [srcId, dstId], {
            pill: { x: Math.round(src.x + src.w / 2), y: src.y + src.h + Math.round(vGap / 2), text: pillText },
          }),
        );
      } else if (dst.y > src.y && dst.x < src.x) {
        const gapH = dst.y - (src.y + src.h);
        const laneY = gapH >= 64 ? dst.y - 18 : dst.y - Math.round(vGap / 2);
        const startOff = gapH >= 64 ? 64 : 42;
        const turnX = dst.x + dst.w + 42;
        wires.push(
          connector(`M ${src.x + startOff} ${src.y + src.h} L ${src.x + startOff} ${laneY} L ${turnX} ${laneY} L ${turnX} ${midYOf(dst)} L ${dst.x + dst.w + 2} ${midYOf(dst)}`, 'control', [srcId, dstId], {
            pill: { x: Math.round((src.x + startOff + turnX) / 2), y: laneY, text: pillText },
          }),
        );
      } else {
        const laneY = dst.y - Math.round(vGap / 2);
        const turnX = dst.x - 42;
        wires.push(
          connector(`M ${src.x + src.w - 42} ${src.y + src.h} L ${src.x + src.w - 42} ${laneY} L ${turnX} ${laneY} L ${turnX} ${midYOf(dst)} L ${dst.x - 2} ${midYOf(dst)}`, 'control', [srcId, dstId], {
            pill: { x: Math.round((src.x + src.w - 42 + turnX) / 2), y: laneY, text: pillText },
          }),
        );
      }
    };
    if (pos['auth-manager'] && (compBox || pos.identity)) {
      const src = pos.identity ?? compBox;
      const srcId = pos.identity ? 'identity' : 'compute';
      if (src) wirePriDep(srcId, src, 'auth-manager', pos['auth-manager'], 'Token Exch');
    }
    if (pos['secret-manager']) {
      const src = pos['auth-manager'] ?? pos.identity ?? compBox;
      const srcId = pos['auth-manager'] ? 'auth-manager' : pos.identity ? 'identity' : 'compute';
      if (src) wirePriDep(srcId, src, 'secret-manager', pos['secret-manager'], 'Secrets');
    }

    // Egress column wiring + Compute -> Egress
    const firstEg = egressIds[0];
    if (firstEg) {
      const eg0 = pos[firstEg];
      const priOutSrc = v.inGcp ? compBox : pos['model-armor'] ?? pos.identity ?? compBox;
      const priOutId = v.inGcp ? 'compute' : pos['model-armor'] ? 'model-armor' : 'identity';
      if (eg0 && priOutSrc) {
        const cardBetweenSameY = Object.entries(pos).some(
          ([id, b]) => id !== priOutId && id !== firstEg && b.y === priOutSrc.y && b.x > priOutSrc.x && b.x < eg0.x,
        );
        if (eg0.y === priOutSrc.y && !cardBetweenSameY) {
          const midX = Math.round((priOutSrc.x + priOutSrc.w + eg0.x) / 2);
          wires.push(
            connector(`M ${priOutSrc.x + priOutSrc.w} ${midYOf(priOutSrc)} L ${eg0.x - 2} ${midYOf(eg0)}`, dataKind, [priOutId, firstEg], {
              step: { x: midX, y: midYOf(eg0), n: 5 },
            }),
          );
        } else if (eg0.y === priOutSrc.y && cardBetweenSameY) {
          wires.push(
            connector(`M ${priOutSrc.x + Math.round(priOutSrc.w * 0.6)} ${priOutSrc.y} L ${priOutSrc.x + Math.round(priOutSrc.w * 0.6)} ${priExprY} L ${Math.round(eg0.x + eg0.w * 0.5)} ${priExprY} L ${Math.round(eg0.x + eg0.w * 0.5)} ${eg0.y - 2}`, dataKind, [priOutId, firstEg], {
              step: { x: egAisleX, y: priExprY, n: 5 },
            }),
          );
        } else if (eg0.col === 0 && priOutSrc.x >= priX - 4) {
          const cardBetweenVert = Object.entries(pos).some(
            ([id, b]) => id !== priOutId && id !== firstEg && Math.abs(b.x - eg0.x) < 4 && b.y > priOutSrc.y && b.y < eg0.y,
          );
          const vDropGap = eg0.y - (priOutSrc.y + priOutSrc.h);
          if (Math.abs(eg0.x - priOutSrc.x) < 4 && vDropGap >= 40 && !cardBetweenVert) {
            const cx = Math.round(priOutSrc.x + priOutSrc.w / 2);
            wires.push(
              connector(`M ${cx} ${priOutSrc.y + priOutSrc.h} L ${cx} ${eg0.y - 2}`, dataKind, [priOutId, firstEg], {
                step: { x: cx, y: priOutSrc.y + priOutSrc.h + Math.round(vDropGap / 2), n: 5 },
              }),
            );
          } else {
            const entryAisleX = hasEdgeSection ? priToGcpAisleX - 8 : leftSpineX;
            const exitY = hasEdgeSection ? midYOf(priOutSrc) + 24 : midYOf(priOutSrc);
            wires.push(
              connector(`M ${priOutSrc.x} ${exitY} L ${entryAisleX} ${exitY} L ${entryAisleX} ${midYOf(eg0)} L ${eg0.x - 2} ${midYOf(eg0)}`, dataKind, [priOutId, firstEg], {
                step: { x: entryAisleX, y: midYOf(eg0), n: 5 },
              }),
            );
          }
        } else if (eg0.col === 0 && priOutSrc.x < priX) {
          const turnX = Math.min(eg0.x - 40, priToGcpAisleX + 18);
          const wireDirY = pos.identity && pos.identity.y < priOutSrc.y ? 22 : -22;
          const exitY = midYOf(priOutSrc) + wireDirY;
          wires.push(
            connector(`M ${priOutSrc.x + priOutSrc.w} ${exitY} L ${turnX} ${exitY} L ${turnX} ${midYOf(eg0)} L ${eg0.x - 2} ${midYOf(eg0)}`, dataKind, [priOutId, firstEg], {
              step: { x: turnX, y: midYOf(eg0), n: 5 },
            }),
          );
        } else {
          const exitY = v.inGcp && v.modelArmorDirect && pos['model-armor'] && pos['model-armor'].y === priOutSrc.y ? midYOf(priOutSrc) + 26 : midYOf(priOutSrc);
          wires.push(
            connector(`M ${priOutSrc.x + priOutSrc.w} ${exitY} L ${priSubAisleX} ${exitY} L ${priSubAisleX} ${midYOf(eg0)} L ${eg0.x - 2} ${midYOf(eg0)}`, dataKind, [priOutId, firstEg], {
              step: { x: priSubAisleX, y: midYOf(eg0), n: 5 },
            }),
          );
        }
      }
      for (let i = 0; i < egressIds.length - 1; i++) {
        const idA = egressIds[i];
        const idB = egressIds[i + 1];
        if (!idA || !idB) continue;
        const a = pos[idA];
        const b = pos[idB];
        if (!a || !b) continue;
        const cardBetweenVert =
          Math.abs(a.x - b.x) < 4 &&
          Object.entries(pos).some(([id, p]) => id !== idA && id !== idB && p.x === a.x && p.y > a.y && p.y < b.y);
        if (Math.abs(a.x - b.x) < 4 && !cardBetweenVert) {
          wires.push(connector(`M ${Math.round(a.x + a.w / 2)} ${a.y + a.h} L ${Math.round(b.x + b.w / 2)} ${b.y - 2}`, 'control', [idA, idB]));
        } else if (cardBetweenVert) {
          if (a.x + a.w >= priX + priW - 24) {
            const bypassX = rightSpineX - 8;
            wires.push(connector(`M ${a.x + a.w} ${midYOf(a) + 20} L ${bypassX} ${midYOf(a) + 20} L ${bypassX} ${midYOf(b)} L ${b.x + b.w + 2} ${midYOf(b)}`, 'control', [idA, idB]));
          } else {
            const bypassX = egAisleX - 10;
            wires.push(connector(`M ${a.x} ${midYOf(a) + 20} L ${bypassX} ${midYOf(a) + 20} L ${bypassX} ${midYOf(b)} L ${b.x - 2} ${midYOf(b)}`, 'control', [idA, idB]));
          }
        } else if (Math.abs(a.y - b.y) < 4) {
          wires.push(connector(`M ${a.x + a.w} ${midYOf(a)} L ${b.x - 2} ${midYOf(b)}`, 'control', [idA, idB]));
        } else if (b.x > a.x) {
          wires.push(
            connector(`M ${a.x + a.w} ${midYOf(a)} L ${egAisleX} ${midYOf(a)} L ${egAisleX} ${midYOf(b)} L ${b.x - 2} ${midYOf(b)}`, 'control', [idA, idB]),
          );
        } else {
          const ax = Math.round(a.x + a.w / 2);
          const hasBelowA = Object.entries(pos).some(([id, p]) => id !== idA && id !== idB && p.y > a.y && p.y <= b.y && Math.abs(p.x - a.x) < 4);
          if (!hasBelowA) {
            wires.push(connector(`M ${ax} ${a.y + a.h} L ${ax} ${midYOf(b)} L ${b.x + b.w + 2} ${midYOf(b)}`, 'control', [idA, idB]));
          } else if (b.x + b.w < a.x - 40) {
            const exitY = midYOf(a) + 22;
            const adjCols = Math.abs((a.col ?? 1) - (b.col ?? 0)) <= 1;
            const hasCardRightOfB = Object.entries(pos).some(
              ([, p]) => p !== a && p !== b && Math.abs(p.y - b.y) < 12 && p.x > b.x,
            );
            const row1MidPillBlocked =
              !hasCardRightOfB &&
              a.x + a.w >= priX + priW - 24 &&
              adjCols &&
              (Boolean(pos['secret-manager']) || Boolean(pos['auth-manager']));
            if (row1MidPillBlocked) {
              const outerEgX = Math.min(rightSpineX - 18, a.x + a.w + 26);
              const rightExitY = midYOf(a) + 26;
              wires.push(connector(`M ${a.x + a.w} ${rightExitY} L ${outerEgX} ${rightExitY} L ${outerEgX} ${midYOf(b)} L ${b.x + b.w + 2} ${midYOf(b)}`, 'control', [idA, idB]));
            } else if (adjCols) {
              const row1HasPair = Object.entries(pos).some(
                ([id, p]) => p.y > a.y && p.y < b.y && (id === 'secret-manager' || id === 'auth-manager') && Math.abs(p.x - a.x) < 4,
              );
              const gutterX =
                row1HasPair && a.x - (b.x + b.w) >= 116 ? a.x - 30 : Math.round((b.x + b.w + a.x) / 2);
              wires.push(connector(`M ${a.x} ${exitY} L ${gutterX} ${exitY} L ${gutterX} ${midYOf(b)} L ${b.x + b.w + 2} ${midYOf(b)}`, 'control', [idA, idB]));
            } else {
              const dropGutterX = a.x - 32;
              const laneY = b.y - Math.round(vGap / 2);
              const enterX = b.x + b.w + 34;
              wires.push(connector(`M ${a.x} ${exitY} L ${dropGutterX} ${exitY} L ${dropGutterX} ${laneY} L ${enterX} ${laneY} L ${enterX} ${midYOf(b)} L ${b.x + b.w + 2} ${midYOf(b)}`, 'control', [idA, idB]));
            }
          } else {
            const laneY = b.y - Math.round(vGap / 2);
            const turnX = Math.max(b.x + b.w + 42, Math.round((b.x + b.w + a.x) / 2));
            wires.push(connector(`M ${ax} ${a.y + a.h} L ${ax} ${laneY} L ${turnX} ${laneY} L ${turnX} ${midYOf(b)} L ${b.x + b.w + 2} ${midYOf(b)}`, 'control', [idA, idB]));
          }
        }
      }
    }

    // Outbound Destinations (`DESTINATIONS`)
    const apMedTargets = (v.apigeeInPathCard || v.apigeeIngressMediates) && pos['apigee-edge']
      ? allOutboundTargets.filter((t) => t.nodeId === 'tools-mcp' || t.nodeId === 'dest:api' || t.nodeId === 'dest:a2a')
      : [];
    const directOutTargets = (v.apigeeInPathCard || v.apigeeIngressMediates) && pos['apigee-edge']
      ? allOutboundTargets.filter((t) => t.nodeId !== 'tools-mcp' && t.nodeId !== 'dest:api' && t.nodeId !== 'dest:a2a')
      : allOutboundTargets;
    const egressMainId = /** @type {ComponentId} */ (egressIds.includes('gateway-out') ? 'gateway-out' : (v.apigeeAtIngress || v.apigeeInPathCard) && pos['apigee-edge'] ? 'apigee-edge' : v.inGcp ? 'compute' : 'identity');
    const egressMainBox = pos[egressMainId] ?? compBox;
    const destWireKind = v.gwDeferred && !v.apigeeAtIngress && !v.apigeeInPathCard && !v.hasGatewayOut ? 'gap' : 'flow';

    if (egressMainBox) {
      const exY = midYOf(egressMainBox);
      const hasCardRightOfEgressMain = Object.entries(pos).some(
        ([id, b]) => id !== egressMainId && b.x > egressMainBox.x + egressMainBox.w - 2 && exY >= b.y - 4 && exY <= b.y + b.h + 4,
      );
      const mustBypassPrimary =
        egressMainBox.x < priX ||
        hasCardRightOfEgressMain;
      const egressCorridorY = topRowBottom + (apMedCorridorNeeded ? 7 : 11);
      directOutTargets.forEach((t, idx) => {
        let path;
        if (hasCardRightOfEgressMain && egressMainBox.row === 0 && egressMainBox.x >= priX) {
          const sxTop = egressMainBox.x + Math.round(egressMainBox.w * 0.42);
          const bypassY = topY + priHdr.hdrH + 14;
          path = `M ${sxTop} ${egressMainBox.y} L ${sxTop} ${bypassY} L ${destTrunkX} ${bypassY} L ${destTrunkX} ${t.yMid} L ${z3.cardX - 2} ${t.yMid}`;
        } else if (mustBypassPrimary) {
          const startX = egressMainBox.x + egressMainBox.w;
          const dropX =
            egressMainBox.x < priX && guardIds.length > 0 && egressMainBox.col === 0
              ? edgeAisleX
              : egressMainBox.x >= priX && egressMainBox.col === 0
                ? priSubAisleX + 12
                : startX + 16;
          path = `M ${startX} ${exY} L ${dropX} ${exY} L ${dropX} ${egressCorridorY} L ${destTrunkX} ${egressCorridorY} L ${destTrunkX} ${t.yMid} L ${z3.cardX - 2} ${t.yMid}`;
        } else {
          const startX = egressMainBox.x + egressMainBox.w;
          path = `M ${startX} ${exY} L ${destTrunkX} ${exY} L ${destTrunkX} ${t.yMid} L ${z3.cardX - 2} ${t.yMid}`;
        }
        wires.push(
          connector(path, destWireKind, [egressMainId, t.nodeId], idx === 0 && !egressIds.length ? { step: { x: destTrunkX, y: t.yMid, n: 5 } } : {}),
        );
      });
    }
    if (apMedTargets.length > 0 && pos['apigee-edge']) {
      const ap = pos['apigee-edge'];
      const apStartY = midYOf(ap);
      const apCorridorY = apMedCorridorNeeded ? topRowBottom + 11 : standbyLaneY;
      const cardRightOfAp = Object.entries(pos).some(
        ([id, b]) => id !== 'apigee-edge' && b.x > ap.x + ap.w - 2 && apStartY >= b.y - 4 && apStartY <= b.y + b.h + 4,
      );
      apMedTargets.forEach((t, idx) => {
        const exitX = ap.x + ap.w;
        const dropX = guardIds.length > 0 && ap.col === 0 ? edgeAisleX + 10 : exitX + 24;
        let d;
        if (ap.x < priX) {
          d = `M ${exitX} ${apStartY} L ${dropX} ${apStartY} L ${dropX} ${apCorridorY} L ${apTrunkX} ${apCorridorY} L ${apTrunkX} ${t.yMid} L ${z3.cardX - 2} ${t.yMid}`;
        } else if (cardRightOfAp) {
          const apBotX = ap.x + Math.round(ap.w * 0.6);
          const hasBelowAp = Object.entries(pos).some(([id, b]) => id !== 'apigee-edge' && b.y > ap.y && b.y < topRowBottom && Math.abs(b.x - ap.x) < 12);
          if (!hasBelowAp) {
            d = `M ${apBotX} ${ap.y + ap.h} L ${apBotX} ${apCorridorY} L ${apTrunkX} ${apCorridorY} L ${apTrunkX} ${t.yMid} L ${z3.cardX - 2} ${t.yMid}`;
          } else {
            const apDropX = ap.x < priX ? priToGcpAisleX : priSubAisleX;
            d = `M ${ap.x} ${apStartY + 18} L ${apDropX} ${apStartY + 18} L ${apDropX} ${apCorridorY} L ${apTrunkX} ${apCorridorY} L ${apTrunkX} ${t.yMid} L ${z3.cardX - 2} ${t.yMid}`;
          }
        } else {
          d = `M ${exitX} ${apStartY} L ${apTrunkX} ${apStartY} L ${apTrunkX} ${t.yMid} L ${z3.cardX - 2} ${t.yMid}`;
        }
        const mcpPill = { x: apTrunkX + Math.round((z3.cardX - 2 - apTrunkX) / 2), y: t.yMid, text: 'MCP / API' };
        wires.push(connector(d, 'flow', ['apigee-edge', t.nodeId], idx === 0 ? { pill: mcpPill } : {}));
      });
    }

    // Primary -> Standby dashed sync/failover wires (`MR` only)
    if (plan.multiRegionActive && sPos.compute && compBox && v.inGcp) {
      const sbC = sPos.compute;
      const prefSx = sbC.x + Math.round(sbC.w / 2);
      const cx = compBox.x + Math.round(compBox.w / 2);
      const hasBelowComp = Object.entries(pos).some(([id, b]) => id !== 'compute' && b.y > compBox.y && cx >= b.x - 4 && cx <= b.x + b.w + 4);
      const sbSafeAt = (/** @type {number} */ p) => resolveHeaderSafeTopX(planeX, standbyZoneW, sbHdrTitle, sbHdrTag, false, sbC.x, sbC.w, p);
      const sbLeftClear = sbC.x <= planeX + 24;
      const failLeftX = sbC.x - 38;
      const sbBridgeTopY = topRowBottom + (apMedCorridorNeeded ? 46 : 36);
      const failLaneSideY = needsSbBridge ? Math.round((sbBridgeTopY + standbyY) / 2) : standbyLaneY;
      if (!hasBelowComp) {
        const safeSx = sbSafeAt(prefSx);
        if (safeSx !== null || !sbLeftClear) {
          const sx = safeSx ?? prefSx;
          const failPill =
            Math.abs(cx - sx) >= 100
              ? { x: Math.round((cx + sx) / 2), y: standbyLaneY, text: 'Failover' }
              : { x: sx, y: standbyLaneY, text: 'Failover' };
          wires.push(
            connector(`M ${cx} ${compBox.y + compBox.h} L ${cx} ${standbyLaneY} L ${sx} ${standbyLaneY} L ${sx} ${sbC.y - 2}`, 'control', ['compute'], {
              pill: failPill,
            }),
          );
        } else {
          wires.push(
            connector(`M ${cx} ${compBox.y + compBox.h} L ${cx} ${failLaneSideY} L ${failLeftX} ${failLaneSideY} L ${failLeftX} ${midYOf(sbC)} L ${sbC.x - 2} ${midYOf(sbC)}`, 'control', ['compute'], {
              pill: { x: Math.round((cx + failLeftX) / 2), y: failLaneSideY, text: 'Failover' },
            }),
          );
        }
      } else {
        let failX = hasEdgeSection ? Math.max(edgeX + edgeBoxW + 18, priToGcpAisleX - 16) : leftSpineX;
        const exitX = compBox.x;
        const exitY = midYOf(compBox) + 22;
        let targetSx = prefSx;
        if (hasEdgeSection && Math.abs(failX - targetSx) < 96) {
          const rightCand = Math.min(sbC.x + sbC.w - 22, failX + 108);
          const leftCand = Math.max(sbC.x + 22, failX - 108);
          if (rightCand - failX >= 96) targetSx = rightCand;
          else if (failX - leftCand >= 96) targetSx = leftCand;
        }
        const safeTargetSx = sbSafeAt(targetSx);
        if (safeTargetSx !== null && (!sbLeftClear || !(hasEdgeSection && Math.abs(failX - safeTargetSx) < 96))) {
          targetSx = safeTargetSx;
          if (!sbLeftClear && hasEdgeSection && Math.abs(failX - targetSx) < 96) {
            const leftPref = sbSafeAt(sbC.x + 16);
            if (leftPref !== null) targetSx = leftPref;
            if (Math.abs(failX - targetSx) < 96 && compBox.x - 10 >= targetSx + 96) {
              failX = Math.min(compBox.x - 10, targetSx + 104);
            }
          }
          const failPill =
            Math.abs(failX - targetSx) >= 96
              ? { x: Math.round((failX + targetSx) / 2), y: standbyLaneY, text: 'Failover' }
              : { x: targetSx, y: standbyLaneY, text: 'Failover' };
          wires.push(
            connector(`M ${exitX} ${exitY} L ${failX} ${exitY} L ${failX} ${standbyLaneY} L ${targetSx} ${standbyLaneY} L ${targetSx} ${sbC.y - 2}`, 'control', ['compute'], {
              pill: failPill,
            }),
          );
        } else {
          wires.push(
            connector(`M ${exitX} ${exitY} L ${failX} ${exitY} L ${failX} ${failLaneSideY} L ${failLeftX} ${failLaneSideY} L ${failLeftX} ${midYOf(sbC)} L ${sbC.x - 2} ${midYOf(sbC)}`, 'control', ['compute'], {
              pill: { x: Math.round((failX + failLeftX) / 2), y: failLaneSideY, text: 'Failover' },
            }),
          );
        }
      }
    }

    // Helper for bottom band wires along open aisles (`dropX` + dedicated bottom lanes)
    /** @param {{ x: number, y: number, w: number, h: number }} sb @param {number} dxCheck */
    const rowWireBlocksDrop = (sb, dxCheck) =>
      Object.entries(pos).some(
        ([aid, a]) =>
          a.x >= priX &&
          a.y > sb.y &&
          Object.entries(pos).some(
            ([bid, b]) =>
              bid !== aid &&
              b.y === a.y &&
              b.x > a.x &&
              a.x + a.w < dxCheck &&
              b.x > dxCheck &&
              ((aid === 'identity' && (bid === 'auth-manager' || bid === 'secret-manager')) ||
                (aid === 'auth-manager' && bid === 'secret-manager')),
          ),
      );
    const resolveBottomDrop = (/** @type {{ x: number, y: number, w: number, h: number, col?: number }} */ sb, /** @type {'left' | 'right'} */ side) => {
      if (sb.col === -1) return { sx: sb.x + sb.w, sy: midYOf(sb), dropX: leftSpineX };
      if (sb.x < priX) {
        if (side === 'left') {
          if (edgeColCount > 1 && sb.col === edgeColCount - 1) return { sx: sb.x + sb.w, sy: midYOf(sb), dropX: priToGcpAisleX };
          return { sx: sb.x, sy: midYOf(sb), dropX: sb.col === 0 ? leftSpineX : edgeAisleX };
        }
        const isLastEdgeCol = guardIds.length === 0 || sb.col === edgeColCount - 1;
        return { sx: sb.x + sb.w, sy: midYOf(sb), dropX: isLastEdgeCol ? priToGcpAisleX : edgeAisleX };
      }
      if (egressIds.some((id) => pos[id] === sb)) {
        if (side === 'left') {
          const candDropX = sb.col === 0 ? (hasEdgeSection ? priToGcpAisleX : leftSpineX) : egAisleX;
          if ((sb.col === priCols - 1 && rowWireBlocksDrop(sb, egAisleX)) || Math.abs(sb.x - candDropX) < 28) {
            const hasBelowSb = Object.entries(pos).some(([id, b]) => id !== 'compute' && b.y > sb.y && b.y < topRowBottom && Math.abs(b.x - sb.x) < 12);
            if (!hasBelowSb) {
              return { sx: sb.x + Math.round(sb.w * 0.5), sy: sb.y + sb.h, dropX: sb.x + Math.round(sb.w * 0.5) };
            }
            if ((sb.col ?? 0) < priCols - 1) {
              const topBypassY = topY + priHdr.hdrH + (needsTopEgWire ? 26 : 16);
              return { sx: sb.x + sb.w - 32, sy: sb.y, dropX: rightSpineX - 8, topBypassY };
            }
            return { sx: sb.x + sb.w, sy: midYOf(sb) + 14, dropX: rightSpineX - 8 };
          }
          return { sx: sb.x, sy: midYOf(sb), dropX: candDropX };
        }
        return { sx: sb.x + sb.w, sy: midYOf(sb), dropX: rightSpineX };
      }
      if (egressIds.length > 0 && sb.col === 1 && egressIds.some((id) => pos[id] === sb) && priCols >= 3) {
        return { sx: sb.x + sb.w, sy: midYOf(sb) + 22, dropX: egAisleX };
      }
      // Primary core card (`col 0`, `col 1`, or `col 2`)
      if (side === 'left') {
        if (sb === pos['secret-manager'] && pos.identity && Math.abs(pos.identity.y - sb.y) < 12) {
          const dropX = Math.max(pos.identity.x + pos.identity.w + 32, sb.x - 36);
          return { sx: sb.x, sy: sb.y + sb.h - 18, dropX };
        }
        const dropX = sb.col === 0 ? (hasEdgeSection ? priToGcpAisleX : leftSpineX) : priSubAisleX;
        return { sx: sb.x, sy: midYOf(sb), dropX };
      }
      const isRightCore = sb.col === priCols - 1;
      const coreRightDropX = priCols > 1 && v.inGcp && v.modelArmorDirect && compBox ? compBox.x + compBox.w + 112 : priSubAisleX;
      const dropX = isRightCore ? (egressIds.length > 0 ? egAisleX : rightSpineX) : coreRightDropX;
      const sy = sb === compBox ? midYOf(sb) + 28 : midYOf(sb);
      return { sx: sb.x + sb.w, sy, dropX };
    };

    /**
     * Resolves header-safe vertical top entry OR gutter side entry (`left` / `right`, `>= 36px` shaft) for a bottom-band card.
     * @param {ComponentId | 'resilience'} dstId
     * @param {{ x: number, y: number, w: number, h: number }} db
     * @param {number} horizStartX
     * @param {number} minHorizSpan
     * @param {'left' | 'right'} prefSide
     */
    const resolveBottomEntry = (dstId, db, horizStartX, minHorizSpan, prefSide) => {
      const band = botCardBand[dstId];
      const defTop = Math.round(db.x + db.w * 0.5);
      if (!band) {
        let dx = defTop;
        if (minHorizSpan > 0 && Math.abs(horizStartX - dx) < minHorizSpan) {
          dx = horizStartX <= db.x + db.w * 0.5 ? db.x + db.w - 18 : db.x + 18;
        }
        return { mode: /** @type {const} */ ('top'), targetX: dx, endX: dx, endY: db.y - 2 };
      }
      const safeAt = (/** @type {number} */ px) =>
        resolveHeaderSafeTopX(band.x, band.w, band.title, band.tag, true, db.x, db.w, px);
      const safeDef = safeAt(defTop);
      if (safeDef !== null) {
        let dx = safeDef;
        if (minHorizSpan > 0 && Math.abs(horizStartX - dx) < minHorizSpan) {
          const shiftPref = horizStartX <= db.x + db.w * 0.5 ? db.x + db.w - 18 : db.x + 18;
          const safeShift = safeAt(shiftPref);
          if (safeShift !== null && Math.abs(horizStartX - safeShift) >= minHorizSpan) dx = safeShift;
        }
        if (minHorizSpan === 0 || Math.abs(horizStartX - dx) >= minHorizSpan) {
          return { mode: /** @type {const} */ ('top'), targetX: dx, endX: dx, endY: db.y - 2 };
        }
      }
      const canLeft = band.col === 0 && (band.bandIdx === 0 || (bottomGaps[band.bandIdx - 1] ?? 0) >= 36);
      const canRight = band.col === band.cols - 1 && (band.bandIdx === bottomCols.length - 1 || (bottomGaps[band.bandIdx] ?? 0) >= 36);
      const leftGutterX = band.bandIdx === 0 ? leftSpineX : band.x - 30;
      const rightGutterX = band.bandIdx === bottomCols.length - 1 ? Math.max(rightSpineX, band.x + band.w + 30) : band.x + band.w + 30;
      const avoidCatLeft = dstId === 'access-uap' && band.key === 'sec' && band.cols === 1 && pos.catalog && pos.catalog.x === db.x;
      /** @type {('left' | 'right')[]} */
      const order =
        avoidCatLeft && canRight
          ? ['right', 'left']
          : prefSide === 'left' && band.bandIdx === 0 && canLeft && horizStartX !== leftGutterX
            ? ['left', 'right']
            : canLeft && canRight
              ? Math.abs(horizStartX - leftGutterX) >= Math.abs(horizStartX - rightGutterX)
                ? ['left', 'right']
                : ['right', 'left']
              : prefSide === 'left'
                ? ['left', 'right']
                : ['right', 'left'];
      for (const sideChoice of order) {
        if (sideChoice === 'left' && canLeft) {
          return { mode: /** @type {const} */ ('left'), targetX: leftGutterX, endX: db.x - 2, endY: midYOf(db) };
        }
        if (sideChoice === 'right' && canRight) {
          return { mode: /** @type {const} */ ('right'), targetX: rightGutterX, endX: db.x + db.w + 2, endY: midYOf(db) };
        }
      }
      if (safeDef !== null) {
        return { mode: /** @type {const} */ ('top'), targetX: safeDef, endX: safeDef, endY: db.y - 2 };
      }
      return { mode: /** @type {const} */ ('top'), targetX: defTop, endX: defTop, endY: db.y - 2 };
    };

    const routeToBottom = (/** @type {ComponentId} */ srcId, /** @type {ComponentId | 'resilience'} */ dstId, /** @type {'left' | 'right'} */ side, /** @type {number} */ laneY, /** @type {string} */ pillText, /** @type {boolean} */ bidirectional = false, /** @type {number} */ trackXOffset = 0) => {
      const sb = pos[srcId];
      const db = pos[dstId];
      if (!sb || !db) return;
      const spineX = side === 'left' ? leftSpineX : rightSpineX;
      const pillEstW = pillText ? Math.max(46, Math.round(pillText.length * 8.4 + 14)) : 0;
      const minHorizSpan = pillText ? Math.max(66, pillEstW + 18) : 0;
      const tailSeg = (/** @type {ReturnType<typeof resolveBottomEntry>} */ ent) =>
        ent.mode === 'top'
          ? `L ${ent.targetX} ${laneY} L ${ent.targetX} ${ent.endY}`
          : `L ${ent.targetX} ${laneY} L ${ent.targetX} ${ent.endY} L ${ent.endX} ${ent.endY}`;

      // Primary `compute` -> right bottom (`State` / `OTLP`): route cleanly over Row 0 (`rightSpineX`) instead of slicing `priSubAisleX` pills (`Token Exch`/`Secrets`).
      if (srcId === 'compute' && side === 'right' && v.inGcp && priCols > 1) {
        const isObs = dstId === 'cloud-trace-log';
        const topExitX = isObs ? sb.x + 28 : trackXOffset < 0 ? sb.x + 76 : sb.x + 54;
        const topBypassY = topY + priHdr.hdrH + (isObs ? 6 : trackXOffset < 0 ? 12 : 9);
        const outerX = (isObs ? rightSpineX + 6 : rightSpineX - 2) + trackXOffset;
        const ent = resolveBottomEntry(dstId, db, outerX, minHorizSpan, 'left');
        const span = Math.abs(outerX - ent.targetX);
        const pillX = span >= minHorizSpan ? Math.round((outerX + ent.targetX) / 2) : outerX;
        const pillY = span >= minHorizSpan ? laneY : topRowBottom + 24;
        const d = `M ${topExitX} ${sb.y} L ${topExitX} ${topBypassY} L ${outerX} ${topBypassY} L ${outerX} ${laneY} ${tailSeg(ent)}`;
        wires.push(connector(d, 'control', [srcId, dstId], { ...(pillText ? { pill: { x: pillX, y: pillY, text: pillText } } : {}), bidirectional }));
        return;
      }

      // `auth-manager` -> left bottom (`catalog`): exit down into the Row-1/Row-2 gap cleanly (`>= 36px` shaft, clearing `Secrets` below & `Token Exch` left).
      if (srcId === 'auth-manager' && side === 'left' && pos.identity && pos.identity.y === sb.y) {
        const exitAisle = hasEdgeSection ? priToGcpAisleX : leftSpineX;
        const detourViaSpine = plan.multiRegionActive && exitAisle !== leftSpineX;
        const horizStartX = detourViaSpine ? leftSpineX : exitAisle;
        const ent = resolveBottomEntry(dstId, db, horizStartX, minHorizSpan, 'left');
        const span = Math.abs(horizStartX - ent.targetX);
        const pillX = span >= minHorizSpan ? Math.round((horizStartX + ent.targetX) / 2) : horizStartX;
        const subY = sb.y + sb.h + 36;
        const sbBridgeY = topRowBottom + (apMedCorridorNeeded ? 46 : 36);
        const d = detourViaSpine
          ? `M ${sb.x + 24} ${sb.y + sb.h} L ${sb.x + 24} ${subY} L ${exitAisle} ${subY} L ${exitAisle} ${sbBridgeY} L ${leftSpineX} ${sbBridgeY} L ${leftSpineX} ${laneY} ${tailSeg(ent)}`
          : `M ${sb.x + 24} ${sb.y + sb.h} L ${sb.x + 24} ${subY} L ${exitAisle} ${subY} L ${exitAisle} ${laneY} ${tailSeg(ent)}`;
        wires.push(connector(d, 'control', [srcId, dstId], { ...(pillText ? { pill: { x: pillX, y: laneY, text: pillText } } : {}), bidirectional }));
        return;
      }

      const { sx, sy, dropX, topBypassY } = resolveBottomDrop(sb, side);
      // In multi-region, detour around the full-width Standby strip via leftSpineX / rightSpineX cleanly below Failover (already clear when dropX === rightSpineX - 8).
      const detourViaSpine = plan.multiRegionActive && dropX !== leftSpineX && dropX !== rightSpineX && dropX !== rightSpineX - 8 && dropX !== sb.x + Math.round(sb.w * 0.5);
      const horizStartX = detourViaSpine ? spineX : dropX;
      const ent = resolveBottomEntry(dstId, db, horizStartX, minHorizSpan, side);
      const dx = ent.targetX;
      // When External Host (`col = -1`) wires directly into a far-left band's left side (`targetX === leftSpineX`), avoid overlapping adjacent state wires at `leftSpineX`.
      const extBotBaseY = sb.y + sb.h - 18;
      const extAltLaneY = hasStateRow0Multi ? laneYOf('state2') : laneYOf('state');
      const extBotSafeY =
        sb.col === -1 && Math.abs(extBotBaseY - extAltLaneY) < 15
          ? extBotBaseY <= extAltLaneY
            ? Math.min(extBotBaseY, extAltLaneY - 16)
            : Math.max(sb.y + sb.h - 10, extAltLaneY + 16)
          : extBotBaseY;
      if (sb.col === -1 && ent.mode === 'left' && ent.targetX === leftSpineX && side === 'right') {
        const extBotY = extBotSafeY;
        const pMidX = Math.round((Math.max(leftBridgeX, sx + 36) + gcpX) / 2);
        wires.push(
          connector(`M ${sx} ${extBotY} L ${leftSpineX} ${extBotY} L ${leftSpineX} ${ent.endY} L ${ent.endX} ${ent.endY}`, 'control', [srcId, dstId], {
            ...(pillText ? { pill: { x: pMidX, y: extBotY, text: pillText } } : {}),
            bidirectional,
          }),
        );
        return;
      }
      if (sb.col === -1 && side === 'right' && trackXOffset !== 0) {
        const extTopY = sb.y + 18;
        const extSpineX = Math.max(leftBridgeX - 6, sx + 36);
        const rawExtMid = Math.round((extSpineX + dx) / 2);
        const pMidX = !v.inGcp ? Math.max(gcpX + Math.ceil(pillEstW / 2) + 8, rawExtMid) : rawExtMid;
        const tSeg = ent.mode === 'top' ? `L ${dx} ${laneY} L ${dx} ${ent.endY}` : `L ${dx} ${laneY} L ${dx} ${ent.endY} L ${ent.endX} ${ent.endY}`;
        wires.push(
          connector(`M ${sx} ${extTopY} L ${extSpineX} ${extTopY} L ${extSpineX} ${laneY} ${tSeg}`, 'control', [srcId, dstId], {
            ...(pillText ? { pill: { x: pMidX, y: laneY, text: pillText } } : {}),
            bidirectional,
          }),
        );
        return;
      }
      const span = Math.abs(horizStartX - dx);
      const rawPillX =
        span >= minHorizSpan
          ? side === 'left' && (dropX === rightSpineX - 8 || dropX === sb.x + Math.round(sb.w * 0.5)) && pos['cloud-trace-log']
            ? Math.round((pos['cloud-trace-log'].x + pos['cloud-trace-log'].w * 0.5 + horizStartX) / 2)
            : side === 'left' && horizStartX > db.x + db.w + 110
              ? Math.min(horizStartX - 64, db.x + db.w + 64)
              : Math.round((horizStartX + dx) / 2)
          : horizStartX;
      // Keep bottom-left wire pills (`Tool Reg`) from straddling the top-left corner of the `Security & Gov.` box (`db.x - 8`),
      // and keep `!v.inGcp` External Host pills (`State Sync`) clear of the `svg-gcp-zone` left border (`gcpX`).
      let pillX =
        span >= minHorizSpan && side === 'left' && horizStartX < db.x - 4 && dx - db.x >= pillEstW + 16
          ? Math.max(db.x + Math.round(pillEstW / 2) + 4, Math.min(dx - Math.round(pillEstW / 2) - 8, rawPillX))
          : rawPillX;
      let pillY = span >= minHorizSpan ? laneY : Math.max(sy + 26, topRowBottom - 16);
      if (sb.col === -1 && pillText && pillX - Math.ceil(pillEstW / 2) <= gcpX + 4) {
        if (span >= minHorizSpan && dx >= gcpX + pillEstW + 16) {
          pillX = Math.max(gcpX + Math.ceil(pillEstW / 2) + 8, pillX);
        } else {
          const extBotY = extBotSafeY;
          const pMidX = Math.round((Math.max(leftBridgeX, sx + 36) + gcpX) / 2);
          wires.push(
            connector(`M ${sx} ${extBotY} L ${dropX} ${extBotY} L ${dropX} ${laneY} ${tailSeg(ent)}`, 'control', [srcId, dstId], {
              pill: { x: pMidX, y: extBotY, text: pillText },
              bidirectional,
            }),
          );
          return;
        }
      }
      let d;
      if (topBypassY !== undefined) {
        d = `M ${sx} ${sy} L ${sx} ${topBypassY} L ${dropX} ${topBypassY} L ${dropX} ${laneY} ${tailSeg(ent)}`;
      } else if (detourViaSpine) {
        const sbBridgeY = topRowBottom + (apMedCorridorNeeded ? 46 : 36);
        d = `M ${sx} ${sy} L ${dropX} ${sy} L ${dropX} ${sbBridgeY} L ${spineX} ${sbBridgeY} L ${spineX} ${laneY} ${tailSeg(ent)}`;
      } else {
        d = `M ${sx} ${sy} L ${dropX} ${sy} L ${dropX} ${laneY} ${tailSeg(ent)}`;
      }
      wires.push(connector(d, 'control', [srcId, dstId], { ...(pillText ? { pill: { x: pillX, y: pillY, text: pillText } } : {}), bidirectional }));
    };

    // Security Bottom Column wires
    if (pos['access-uap']) {
      const tgt = pos['gateway-out'] ? 'gateway-out' : pos['apigee-edge'] ? 'apigee-edge' : compBox ? 'compute' : 'identity';
      if (uapUsesRightBridge && tgt === 'gateway-out' && pos['gateway-out']) {
        const gb = pos['gateway-out'];
        const uapB = pos['access-uap'];
        const uapLaneY = laneYOf('uap');
        const rx = rightSpineX - 8;
        const uapEnt = resolveBottomEntry('access-uap', uapB, rx, 110, 'left');
        const dx = uapEnt.targetX;
        const exitY = midYOf(gb) + 14;
        const px = Math.max(uapB.x + uapB.w + 74, Math.round((dx + rx) * 0.5));
        const uapTopY = topY + priHdr.hdrH + (needsTopEgWire ? 26 : 16);
        const uapTail = uapEnt.mode === 'top' ? `L ${dx} ${uapLaneY} L ${dx} ${uapEnt.endY}` : `L ${dx} ${uapLaneY} L ${dx} ${uapEnt.endY} L ${uapEnt.endX} ${uapEnt.endY}`;
        const d = gb.col === priCols - 1
          ? `M ${gb.x + gb.w} ${exitY} L ${rx} ${exitY} L ${rx} ${uapLaneY} ${uapTail}`
          : `M ${gb.x + gb.w - 32} ${gb.y} L ${gb.x + gb.w - 32} ${uapTopY} L ${rx} ${uapTopY} L ${rx} ${uapLaneY} ${uapTail}`;
        wires.push(connector(d, 'control', [tgt, 'access-uap'], { pill: { x: px, y: uapLaneY, text: 'Global Policy' } }));
      } else {
        const uapB = pos['access-uap'];
        const useRightForSingleColSec = Boolean(
          !plan.multiRegionActive &&
            pos.catalog &&
            pos.catalog.x === uapB.x &&
            botCardBand['access-uap']?.cols === 1 &&
            (bottomGaps[botCardBand['access-uap'].bandIdx] ?? 0) >= 36,
        );
        routeToBottom(tgt, 'access-uap', useRightForSingleColSec ? 'right' : 'left', laneYOf('uap'), 'Global Policy');
      }
    }
    if (pos.catalog) {
      const tgt = pos['auth-manager'] ? 'auth-manager' : pos['gateway-out'] ? 'gateway-out' : pos['apigee-edge'] ? 'apigee-edge' : compBox ? 'compute' : 'identity';
      const cat = pos.catalog;
      const catLaneY = laneYOf('cat');
      if (pos['access-uap'] && cat.x === pos['access-uap'].x && pos[tgt]) {
        const sb = pos[tgt];
        const useAmExit = tgt === 'auth-manager' && pos.identity && pos.identity.y === sb.y;
        const { sx: rawSx, sy: rawSy, dropX: rawDropX, topBypassY: rawTopBypassY } = resolveBottomDrop(sb, 'left');
        const sx = useAmExit ? sb.x + 24 : rawSx;
        const sy = useAmExit ? sb.y + sb.h : rawSy;
        const dropX = useAmExit ? (hasEdgeSection ? priToGcpAisleX : leftSpineX) : rawDropX;
        const topBypassY = useAmExit ? undefined : rawTopBypassY;
        const detourViaSpine = plan.multiRegionActive && dropX !== leftSpineX && dropX !== rightSpineX && dropX !== rightSpineX - 8;
        const horizStartX = detourViaSpine ? leftSpineX : dropX;
        const sbBridgeY = topRowBottom + (apMedCorridorNeeded ? 46 : 36);
        const pillX = detourViaSpine
          ? Math.max(leftSpineX + 64, Math.min(dropX - 60, cat.x + cat.w + 48))
          : Math.max(cat.x + 60, Math.min(horizStartX - 50, cat.x + cat.w + 36));
        let d;
        if (useAmExit) {
          const subY = sb.y + sb.h + 36;
          d = detourViaSpine
            ? `M ${sx} ${sy} L ${sx} ${subY} L ${dropX} ${subY} L ${dropX} ${sbBridgeY} L ${leftSpineX} ${sbBridgeY} L ${leftSpineX} ${midYOf(cat)} L ${cat.x - 2} ${midYOf(cat)}`
            : `M ${sx} ${sy} L ${sx} ${subY} L ${dropX} ${subY} L ${dropX} ${catLaneY} L ${leftSpineX} ${catLaneY} L ${leftSpineX} ${midYOf(cat)} L ${cat.x - 2} ${midYOf(cat)}`;
        } else if (topBypassY !== undefined) {
          d = `M ${sx} ${sy} L ${sx} ${topBypassY} L ${dropX} ${topBypassY} L ${dropX} ${catLaneY} L ${leftSpineX} ${catLaneY} L ${leftSpineX} ${midYOf(cat)} L ${cat.x - 2} ${midYOf(cat)}`;
        } else {
          d = detourViaSpine
            ? `M ${sx} ${sy} L ${dropX} ${sy} L ${dropX} ${sbBridgeY} L ${leftSpineX} ${sbBridgeY} L ${leftSpineX} ${midYOf(cat)} L ${cat.x - 2} ${midYOf(cat)}`
            : `M ${sx} ${sy} L ${dropX} ${sy} L ${dropX} ${catLaneY} L ${leftSpineX} ${catLaneY} L ${leftSpineX} ${midYOf(cat)} L ${cat.x - 2} ${midYOf(cat)}`;
        }
        const py = detourViaSpine ? sbBridgeY : catLaneY;
        wires.push(connector(d, 'control', [tgt, 'catalog'], { pill: { x: pillX, y: py, text: pos['auth-manager'] ? 'Auth Bind' : 'Tool Reg' }, bidirectional: true }));
      } else {
        routeToBottom(tgt, 'catalog', 'left', catLaneY, pos['auth-manager'] ? 'Auth Bind' : 'Tool Reg', true);
      }
    }
    if (pos['kms-ekm']) {
      const keyLbl = plan.inputs.encryption === 'ekm' ? 'EKM' : 'CMEK';
      const tgt = pos['spanner-dr'] ? 'spanner-dr' : pos['secret-manager'] ? 'secret-manager' : compBox ? 'compute' : 'identity';
      const kb = pos['kms-ekm'];
      if (tgt === 'spanner-dr' && pos['spanner-dr']) {
        const spb = pos['spanner-dr'];
        const secR = botBoxRect.sec ? botBoxRect.sec.x + botBoxRect.sec.w : kb.x + kb.w;
        const stateL = botBoxRect.state ? botBoxRect.state.x : spb.x;
        const gapX = Math.round((secR + stateL) / 2);
        const ky = midYOf(kb);
        const sy = midYOf(spb);
        const turnX = Math.max(secR + 8, Math.min(stateL - 30, gapX));
        if (Math.abs(ky - sy) < 44) {
          if (ky >= spb.y + 8 && ky <= spb.y + spb.h - 8) {
            wires.push(
              connector(`M ${kb.x + kb.w} ${ky} L ${spb.x - 2} ${ky}`, 'control', ['kms-ekm', 'spanner-dr'], {
                pill: { x: gapX, y: ky, text: keyLbl },
              }),
            );
          } else {
            const enterY =
              ky < spb.y + 8
                ? Math.min(spb.y + spb.h - 14, Math.max(sy, ky + 28))
                : Math.max(spb.y + 14, Math.min(sy, ky - 28));
            const px = secIds.length >= 3 && kb.col === 0 ? Math.min(secR - 18, kb.x + kb.w + 48) : gapX;
            const py = secIds.length >= 3 && kb.col === 0 ? ky : Math.round((ky + enterY) / 2);
            wires.push(
              connector(`M ${kb.x + kb.w} ${ky} L ${turnX} ${ky} L ${turnX} ${enterY} L ${spb.x - 2} ${enterY}`, 'control', ['kms-ekm', 'spanner-dr'], {
                pill: { x: px, y: py, text: keyLbl },
              }),
            );
          }
        } else {
          const px = secIds.length >= 3 && kb.col === 0 ? Math.min(secR - 18, kb.x + kb.w + 48) : gapX;
          const py = secIds.length >= 3 && kb.col === 0 ? ky : Math.round((ky + sy) / 2);
          wires.push(
            connector(`M ${kb.x + kb.w} ${ky} L ${turnX} ${ky} L ${turnX} ${sy} L ${spb.x - 2} ${sy}`, 'control', ['kms-ekm', 'spanner-dr'], {
              pill: { x: px, y: py, text: keyLbl },
            }),
          );
        }
      } else if (pos[tgt]) {
        const sb = pos[tgt];
        const kmsLaneY = laneYOf('kms');
        const hasBelowSb = Object.entries(pos).some(([id, b]) => id !== tgt && b.y > sb.y && b.y < topRowBottom && Math.abs(b.x - sb.x) < 12);
        const exit =
          tgt === 'secret-manager' && !hasBelowSb
            ? { sx: sb.x + Math.round(sb.w * 0.5), sy: sb.y + sb.h, dropX: sb.x + Math.round(sb.w * 0.5) }
            : resolveBottomDrop(sb, 'left');
        const { sx, sy, dropX } = exit;
        const kbHasAbove = Boolean(kb.row && kb.row > 0);
        const kmsSpineX = leftSpineX - (secIds.includes('catalog') ? 8 : 0);
        const sbBridgeY = topRowBottom + (apMedCorridorNeeded ? 57 : 48);
        if (!kbHasAbove) {
          const detourViaSpine = plan.multiRegionActive && dropX !== leftSpineX && dropX !== rightSpineX;
          const horizStartX = detourViaSpine ? kmsSpineX : dropX;
          const kEnt = resolveBottomEntry('kms-ekm', kb, horizStartX, 66, 'left');
          const dx = kEnt.targetX;
          const span = Math.abs(horizStartX - dx);
          const pillX = span >= 66 ? Math.min(dx + Math.max(80, Math.round(span / 2)), Math.round((horizStartX + dx) / 2)) : horizStartX;
          const kTail = kEnt.mode === 'top' ? `L ${dx} ${kmsLaneY} L ${dx} ${kEnt.endY}` : `L ${dx} ${kmsLaneY} L ${dx} ${kEnt.endY} L ${kEnt.endX} ${kEnt.endY}`;
          const d = detourViaSpine
            ? `M ${sx} ${sy} ${sx === dropX ? '' : `L ${dropX} ${sy} `}L ${dropX} ${sbBridgeY} L ${kmsSpineX} ${sbBridgeY} L ${kmsSpineX} ${kmsLaneY} ${kTail}`
            : `M ${sx} ${sy} ${sx === dropX ? '' : `L ${dropX} ${sy} `}L ${dropX} ${kmsLaneY} ${kTail}`;
          wires.push(connector(d, 'control', [tgt, 'kms-ekm'], { pill: { x: pillX, y: kmsLaneY, text: keyLbl } }));
        } else if (!plan.multiRegionActive && kb.col === 0) {
          const horizSpan = Math.abs(dropX - kmsSpineX);
          const d = `M ${sx} ${sy} ${sx === dropX ? '' : `L ${dropX} ${sy} `}L ${dropX} ${kmsLaneY} L ${kmsSpineX} ${kmsLaneY} L ${kmsSpineX} ${midYOf(kb)} L ${kb.x - 2} ${midYOf(kb)}`;
          const pill =
            horizSpan >= 72
              ? { x: Math.round((dropX + kmsSpineX) / 2), y: kmsLaneY, text: keyLbl }
              : { x: kmsSpineX, y: Math.round((bottomY + midYOf(kb)) / 2), text: keyLbl };
          wires.push(connector(d, 'control', [tgt, 'kms-ekm'], { pill }));
        } else if (!plan.multiRegionActive) {
          const secRightGapX =
            botBoxRect.sec && botBoxRect.state
              ? Math.min(botBoxRect.state.x - 10, botBoxRect.sec.x + botBoxRect.sec.w + 32)
              : botBoxRect.sec
                ? botBoxRect.sec.x + botBoxRect.sec.w + 34
                : kb.x + kb.w + 36;
          const d = `M ${sx} ${sy} ${sx === dropX ? '' : `L ${dropX} ${sy} `}L ${dropX} ${kmsLaneY} L ${secRightGapX} ${kmsLaneY} L ${secRightGapX} ${midYOf(kb)} L ${kb.x + kb.w + 2} ${midYOf(kb)}`;
          const horizSpan = Math.abs(dropX - secRightGapX);
          const pill =
            horizSpan >= 72
              ? { x: Math.round((dropX + secRightGapX) / 2), y: kmsLaneY, text: keyLbl }
              : { x: secRightGapX, y: Math.round((bottomY + midYOf(kb)) / 2), text: keyLbl };
          wires.push(connector(d, 'control', [tgt, 'kms-ekm'], { pill }));
        } else {
          const detourViaSpine = dropX !== leftSpineX && dropX !== rightSpineX;
          const d = detourViaSpine
            ? `M ${sx} ${sy} L ${dropX} ${sy} L ${dropX} ${sbBridgeY} L ${kmsSpineX} ${sbBridgeY} L ${kmsSpineX} ${midYOf(kb)} L ${kb.x - 2} ${midYOf(kb)}`
            : `M ${sx} ${sy} L ${dropX} ${sy} L ${dropX} ${kmsLaneY} L ${kmsSpineX} ${kmsLaneY} L ${kmsSpineX} ${midYOf(kb)} L ${kb.x - 2} ${midYOf(kb)}`;
          const pillY = detourViaSpine ? sbBridgeY : kmsLaneY;
          const pillX = detourViaSpine ? Math.max(kmsSpineX + 64, dropX - 54) : Math.max(kmsSpineX + 64, Math.round((dropX + kmsSpineX) / 2));
          wires.push(connector(d, 'control', [tgt, 'kms-ekm'], { pill: { x: pillX, y: pillY, text: keyLbl } }));
        }
      }
      if (v.hasExternalCustodyEkm && z3Out.ekmMidY !== null) {
        wires.push(
          connector(`M ${Math.round(kb.x + kb.w * 0.6)} ${kb.y + kb.h} L ${Math.round(kb.x + kb.w * 0.6)} ${botOuterLaneY} L ${ekmTrunkX} ${botOuterLaneY} L ${ekmTrunkX} ${z3Out.ekmMidY} L ${z3.cardX - 2} ${z3Out.ekmMidY}`, 'control', ['kms-ekm', 'ekm-custody'], {
            pill: { x: ekmTrunkX + Math.round((z3.cardX - 2 - ekmTrunkX) / 2), y: z3Out.ekmMidY, text: 'EKM TLS' },
          }),
        );
      }
    }

    // State Bottom Column wires
    const stateTargets = /** @type {ComponentId[]} */ (['spanner-dr', 'sessions', 'memory-bank', 'rag-grounding']).filter((cid) => Boolean(pos[cid]));
    const stateLaneY = laneYOf('state');
    stateTargets.forEach((scid, idx) => {
      if (scid === 'spanner-dr' && pos['kms-ekm']) return; // Already wired above
      const src = compBox ? 'compute' : pos.identity ? 'identity' : gcpEntryId;
      const pill = scid === 'spanner-dr' ? 'State Sync' : scid === 'sessions' ? 'Sessions' : scid === 'memory-bank' ? 'Memory' : 'Grounding';
      const cur = pos[scid];
      if (!cur) return;
      const aboveSameCol =
        idx > 0
          ? stateTargets
              .slice(0, idx)
              .map((id) => ({ id, b: pos[id] }))
              .filter((p) => p.b && Math.abs(p.b.x - cur.x) < 4 && p.b.y < cur.y)
              .pop()
          : undefined;
      if (idx === 0) {
        routeToBottom(src, scid, 'right', stateLaneY, pill, true);
      } else if (aboveSameCol && aboveSameCol.b) {
        const prev = aboveSameCol.b;
        wires.push(connector(`M ${Math.round(prev.x + prev.w / 2)} ${prev.y + prev.h} L ${Math.round(cur.x + cur.w / 2)} ${cur.y - 2}`, 'control', [aboveSameCol.id, scid]));
      } else {
        routeToBottom(src, scid, 'right', hasStateRow0Multi ? laneYOf('state2') : stateLaneY, pill, true, hasStateRow0Multi ? -8 : 0);
      }
    });

    // Observability Bottom Column wires
    if (pos['cloud-trace-log']) {
      const tr = pos['cloud-trace-log'];
      const otlpSrc = compBox ? 'compute' : pos.identity ? 'identity' : gcpEntryId;
      routeToBottom(otlpSrc, 'cloud-trace-log', 'right', laneYOf('obs'), 'OTLP');
      if (pos['eval-engine']) {
        const ev = pos['eval-engine'];
        if (ev.y === tr.y) {
          wires.push(
            connector(`M ${tr.x + tr.w} ${midYOf(tr)} L ${ev.x - 2} ${midYOf(ev)}`, 'control', ['cloud-trace-log', 'eval-engine'], {
              pill: { x: Math.round((tr.x + tr.w + ev.x) / 2), y: midYOf(tr), text: 'Traces' },
            }),
          );
        } else {
          wires.push(
            connector(`M ${Math.round(tr.x + tr.w / 2)} ${tr.y + tr.h} L ${Math.round(ev.x + ev.w / 2)} ${ev.y - 2}`, 'control', ['cloud-trace-log', 'eval-engine'], {
              pill: { x: Math.round(tr.x + tr.w / 2), y: tr.y + tr.h + Math.round(bRowGap / 2), text: 'Traces' },
            }),
          );
        }
      }
      if (pos['log-router-pubsub']) {
        const lr = pos['log-router-pubsub'];
        const evBetween = pos['eval-engine'] && pos['eval-engine'].x === tr.x && pos['eval-engine'].y > tr.y && pos['eval-engine'].y < lr.y;
        if (lr.y === tr.y) {
          wires.push(
            connector(`M ${tr.x + tr.w} ${midYOf(tr)} L ${lr.x - 2} ${midYOf(lr)}`, 'control', ['cloud-trace-log', 'log-router-pubsub'], {
              pill: { x: Math.round((tr.x + tr.w + lr.x) / 2), y: midYOf(tr), text: 'Log Sink' },
            }),
          );
        } else if (evBetween && pos['eval-engine']) {
          const ev = pos['eval-engine'];
          wires.push(
            connector(`M ${Math.round(ev.x + ev.w / 2)} ${ev.y + ev.h} L ${Math.round(lr.x + lr.w / 2)} ${lr.y - 2}`, 'control', ['eval-engine', 'log-router-pubsub'], {
              pill: { x: Math.round(lr.x + lr.w / 2), y: ev.y + ev.h + Math.round(bRowGap / 2), text: 'Log Sink' },
            }),
          );
        } else if (lr.x === tr.x) {
          wires.push(
            connector(`M ${Math.round(tr.x + tr.w / 2)} ${tr.y + tr.h} L ${Math.round(lr.x + lr.w / 2)} ${lr.y - 2}`, 'control', ['cloud-trace-log', 'log-router-pubsub'], {
              pill: { x: Math.round(lr.x + lr.w / 2), y: tr.y + tr.h + Math.round(bRowGap / 2), text: 'Log Sink' },
            }),
          );
        } else {
          wires.push(
            connector(`M ${Math.round(tr.x + tr.w * 0.7)} ${tr.y} L ${Math.round(tr.x + tr.w * 0.7)} ${botLaneUpperY} L ${Math.round(lr.x + lr.w * 0.5)} ${botLaneUpperY} L ${Math.round(lr.x + lr.w * 0.5)} ${lr.y - 2}`, 'control', ['cloud-trace-log', 'log-router-pubsub'], {
              pill: { x: Math.round(lr.x + lr.w * 0.5), y: botLaneUpperY, text: 'Log Sink' },
            }),
          );
        }
        if (z3Out.siemMidY !== null) {
          const hecX = siemTrunkX + Math.round((z3.cardX - 2 - siemTrunkX) / 2);
          wires.push(
            connector(`M ${lr.x + lr.w} ${midYOf(lr)} L ${siemTrunkX} ${midYOf(lr)} L ${siemTrunkX} ${z3Out.siemMidY} L ${z3.cardX - 2} ${z3Out.siemMidY}`, 'control', ['log-router-pubsub', 'external-siem'], {
              pill: { x: hecX, y: z3Out.siemMidY, text: 'HEC' },
            }),
          );
        }
      }
      if (pos.resilience) {
        const rb = pos.resilience;
        if (rb.y === tr.y) {
          wires.push(connector(`M ${tr.x + tr.w} ${midYOf(tr)} L ${rb.x - 2} ${midYOf(rb)}`, 'control', ['cloud-trace-log', 'resilience']));
        } else if (rb.x === tr.x) {
          const abovePair = (/** @type {ComponentId[]} */ (['eval-engine', 'log-router-pubsub']))
            .map((id) => ({ id, b: pos[id] }))
            .filter((p) => p.b && p.b.x === rb.x && p.b.y < rb.y)
            .pop();
          const aId = abovePair?.id ?? 'cloud-trace-log';
          const aBox = abovePair?.b ?? tr;
          wires.push(connector(`M ${Math.round(aBox.x + aBox.w / 2)} ${aBox.y + aBox.h} L ${Math.round(rb.x + rb.w / 2)} ${rb.y - 2}`, 'control', [aId, 'resilience']));
        } else {
          const sameRowPair = (/** @type {ComponentId[]} */ (['eval-engine', 'log-router-pubsub']))
            .map((id) => ({ id, b: pos[id] }))
            .find((p) => p.b && p.b.y === rb.y && p.b.x < rb.x);
          if (sameRowPair && sameRowPair.b) {
            const ry = midYOf(sameRowPair.b);
            wires.push(connector(`M ${sameRowPair.b.x + sameRowPair.b.w} ${ry} L ${rb.x - 2} ${ry}`, 'control', [sameRowPair.id, 'resilience']));
          } else {
            const abovePair = (/** @type {ComponentId[]} */ (['eval-engine', 'log-router-pubsub']))
              .map((id) => ({ id, b: pos[id] }))
              .find((p) => p.b && p.b.x === rb.x && p.b.y < rb.y);
            const aId = abovePair?.id ?? 'cloud-trace-log';
            const aBox = abovePair?.b ?? tr;
            wires.push(connector(`M ${Math.round(aBox.x + aBox.w / 2)} ${aBox.y + aBox.h} L ${Math.round(rb.x + rb.w / 2)} ${rb.y - 2}`, 'control', [aId, 'resilience']));
          }
        }
      }
    }

    if (v.hasHashiCorpVault && z3Out.vaultMidY !== null && pos.identity) {
      const idb = pos.identity;
      const cardRightOfId = Object.entries(pos).some(
        ([id, b]) => id !== 'identity' && b.x > idb.x + idb.w - 4 && midYOf(idb) >= b.y - 4 && midYOf(idb) <= b.y + b.h + 4,
      );
      if (!cardRightOfId) {
        wires.push(
          connector(`M ${idb.x + idb.w} ${midYOf(idb)} L ${rightSpineX} ${midYOf(idb)} L ${rightSpineX} ${standbyLaneY - 8} L ${vaultTrunkX} ${standbyLaneY - 8} L ${vaultTrunkX} ${z3Out.vaultMidY} L ${z3.cardX - 2} ${z3Out.vaultMidY}`, 'control', ['identity', 'hashicorp-vault'], {
            pill: { x: vaultTrunkX + Math.round((z3.cardX - 2 - vaultTrunkX) / 2), y: z3Out.vaultMidY, text: 'Vault' },
          }),
        );
      } else {
        const hasBelowId = Object.entries(pos).some(([id, b]) => id !== 'identity' && b.y > idb.y && Math.abs(b.x - idb.x) < 12);
        const vaultBypassY = !plan.multiRegionActive && singleVaultLaneNeeded ? laneYOf('vault') : topRowBottom + 24;
        const vaultExit = !hasBelowId
          ? `M ${idb.x + Math.round(idb.w * 0.5)} ${idb.y + idb.h} L ${idb.x + Math.round(idb.w * 0.5)} ${vaultBypassY}`
          : `M ${idb.x} ${midYOf(idb)} L ${hasEdgeSection ? priToGcpAisleX : leftSpineX} ${midYOf(idb)} L ${hasEdgeSection ? priToGcpAisleX : leftSpineX} ${vaultBypassY}`;
        wires.push(
          connector(`${vaultExit} L ${vaultTrunkX} ${vaultBypassY} L ${vaultTrunkX} ${z3Out.vaultMidY} L ${z3.cardX - 2} ${z3Out.vaultMidY}`, 'control', ['identity', 'hashicorp-vault'], {
            pill: { x: vaultTrunkX + Math.round((z3.cardX - 2 - vaultTrunkX) / 2), y: z3Out.vaultMidY, text: 'Vault' },
          }),
        );
      }
    }

    wireGroups = wires;
    resolveWirePillPlacements(out, wires);
    out.append(...wires);

    const r = plan.resilience;
    out.append(
      drawFooterBar(footerY, `${fwShort} on ${hostLabel} (${regionDesc}) · ${plan.pillars.model.selectedOption.shortName} · ${CRITICALITY_SHORT[plan.inputs.criticality]} · ${r.rpoTarget}/${r.rtoTarget}`, plan.multiRegionActive),
    );
  };

  /**
   * Mobile Portrait Stack (`<= 860px`): vertical sequence respecting Zone 0b (`host: 'other'`),
   * Google Cloud boundary, and Zone 3 external destinations/services.
   * @param {Plan} plan
   */
  const renderMobile = (plan) => {
    const v = stageVisibility(plan);
    const byoIdp = plan.inputs.idpStack === 'byo-idp';
    const boxes = plan.multiRegionActive ? edgeBoxes(plan) : [];

    /** @type {ComponentId[]} */
    const gcpStackIds = [];
    const pushGcp = (/** @type {ComponentId} */ id) => {
      if (!gcpStackIds.includes(id)) gcpStackIds.push(id);
    };
    if (boxes.length > 0) {
      boxes.forEach((b) => pushGcp(b.id));
    } else if (v.hasCloudArmor) {
      pushGcp('cloud-armor');
      if (v.hasGlobalAlb) pushGcp('global-alb');
    }
    if (v.apigeeAtIngress) pushGcp('apigee-edge');
    if (v.hasGatewayIn) pushGcp('gateway-in');
    if (v.modelArmorAtEdge) pushGcp('model-armor');
    if (v.hasSemanticGov) pushGcp('semantic-gov');
    if (v.inGcp) pushGcp('compute');
    if (v.modelArmorDirect) pushGcp('model-armor');
    pushGcp('identity');
    if (v.hasAuthManager) pushGcp('auth-manager');
    if (v.hasSecretManager) pushGcp('secret-manager');
    if (v.hasKmsEkm) pushGcp('kms-ekm');
    if (v.hasSessions) pushGcp('sessions');
    if (v.hasMemoryBank) pushGcp('memory-bank');
    if (v.hasSpannerDr) pushGcp('spanner-dr');
    if (v.hasInVpcRag) pushGcp('rag-grounding');
    if (v.hasGatewayOut) pushGcp('gateway-out');
    if (v.apigeeInPathCard || v.apigeeExtProcCard) pushGcp('apigee-edge');
    if (plan.inputs.sandbox) pushGcp('sandbox-exec');
    if (v.hasAccessUap) pushGcp('access-uap');
    if (v.hasCatalog) pushGcp('catalog');
    pushGcp('cloud-trace-log');
    if (v.hasEvalEngine) pushGcp('eval-engine');
    if (v.hasSiem) pushGcp('log-router-pubsub');

    const dests = listDestinations(plan);
    const hasExtRagDest = dests.some((d) => DEST_NODES[d.kind] === 'rag-grounding');
    const needExtraExtRag = v.ragIsExternal && !hasExtRagDest;
    /** @type {('ekm-custody' | ComponentId)[]} */
    const extServiceIds = [];
    if (needExtraExtRag) extServiceIds.push('rag-grounding');
    if (v.hasHashiCorpVault) extServiceIds.push('hashicorp-vault');
    if (v.hasExternalCustodyEkm) extServiceIds.push('ekm-custody');
    if (v.hasSiem) extServiceIds.push('external-siem');

    const DATA_PLANE_IDS = new Set(/** @type {ComponentId[]} */ ([
      'cloud-armor',
      'global-alb',
      'gke-mcg',
      'cloudrun-facade',
      ...(v.apigeeExtProcCard ? [] : [/** @type {ComponentId} */ ('apigee-edge')]),
      'gateway-in',
      'model-armor',
      'semantic-gov',
      'compute',
      'rag-grounding',
      'gateway-out',
    ]));

    const canvasW = canvas.getBoundingClientRect().width || (isMobile ? 360 : 1200);
    const isTablet = canvasW >= 540;
    lastTabletWidth = isTablet;
    const cols = isTablet ? 2 : 1;
    const W = isTablet ? 616 : 352;
    const zoneW = W - 16;
    const cardW = isTablet ? 264 : 276;
    const colX = isTablet ? [18, 326] : [14];
    const rowGap = isTablet ? 48 : 42;

    const auth3lo = plan.inputs.creds === 'user' && v.hasAuthManager;
    const hitlGate = plan.inputs.authzModel === 'hitl-policy';
    const callerPill = auth3lo && hitlGate ? '3LO + HITL Gate' : auth3lo ? '3LO User Consent' : hitlGate ? 'HITL Gate' : '';
    const callerLabel = CALLER_WORDS[plan.inputs.callers].node;
    const callerW = isTablet ? (byoIdp ? 264 : zoneW) : 292;
    const callerSubLines = wrapLinesByWidth(capitalize(callerLabel), Math.max(120, callerW - 76), measureSvgSubWidth, 2);
    const callerBaseH = callerPill ? (callerSubLines.length > 1 ? 84 : 76) : (callerSubLines.length > 1 ? 74 : 64);
    const idpBoxH = byoIdp ? measureCardLayout('idp-byo', plan, isTablet ? 264 : cardW).h : 0;
    const callerH = isTablet && byoIdp ? Math.max(callerBaseH, idpBoxH) : callerBaseH;
    const callerAreaH = isTablet ? callerH + 4 : 8 + callerH + (byoIdp ? idpBoxH + 46 : 6);
    const extHostTop = callerAreaH + 44;
    const extCompW = isTablet ? 580 : cardW;
    const extCompH = !v.inGcp ? measureCardLayout('compute', plan, extCompW).h : 0;
    const extHdr = !v.inGcp ? containerHeaderLayout(zoneW, 'EXTERNAL HOST', '', false) : { hdrH: 26 };
    const extHostH = !v.inGcp ? extHdr.hdrH + extCompH + 10 : 0;
    const gcpTop = extHostH > 0 ? extHostTop + extHostH + 44 : callerAreaH + 44;

    const gcpStartY = gcpTop + 28;
    const gcpChunks = isTablet ? chunk2(gcpStackIds) : gcpStackIds.map((id) => [id]);
    let gcpCursorY = gcpStartY;
    /** @type {{ cids: ComponentId[], y: number, h: number }[]} */
    const gcpRowSpecs = gcpChunks.map((cids, rIdx) => {
      const rh = rowHeightFor(cids, plan, cardW, 82);
      const spec = { cids, y: gcpCursorY, h: rh };
      gcpCursorY += rh + (rIdx < gcpChunks.length - 1 ? rowGap : 0);
      return spec;
    });
    const lastGcpRow = gcpRowSpecs[gcpRowSpecs.length - 1];
    const gcpH = (lastGcpRow ? lastGcpRow.y + lastGcpRow.h + 14 : gcpStartY + 14) - gcpTop;
    const destTop = gcpTop + gcpH + 46;
    const destStartY = destTop + 42;
    const destChunks = isTablet ? chunk2(dests) : dests.map((d) => [d]);
    let destCursorY = destStartY;
    /** @type {{ dests: Destination[], y: number, h: number }[]} */
    const destRowSpecs = destChunks.map((dRow, rIdx) => {
      const rh = Math.max(82, ...dRow.map((d) => measureDestNode(d, plan, cardW).h));
      const spec = { dests: dRow, y: destCursorY, h: rh };
      destCursorY += rh + (rIdx < destChunks.length - 1 ? rowGap : 48);
      return spec;
    });
    const lastDestRow = destRowSpecs[destRowSpecs.length - 1];
    const destBlockEnd = lastDestRow ? lastDestRow.y + lastDestRow.h : destStartY;
    const extLineY = destBlockEnd + 4;
    const extBaseY = extLineY + 42;
    const extChunks = isTablet ? chunk2(extServiceIds) : extServiceIds.map((id) => [id]);
    let extCursorY = extServiceIds.length > 0 ? extBaseY : destBlockEnd;
    /** @type {{ ids: ('ekm-custody' | ComponentId)[], y: number, h: number }[]} */
    const extRowSpecs = extChunks.map((eRow, rIdx) => {
      const rh = Math.max(82, ...eRow.map((id) => (id === 'ekm-custody' ? measureEkmCustodyH(cardW).h : measureCardLayout(id, plan, cardW).h)));
      const spec = { ids: eRow, y: extCursorY, h: rh };
      extCursorY += rh + (rIdx < extChunks.length - 1 ? rowGap : 0);
      return spec;
    });
    const lastExtRow = extRowSpecs[extRowSpecs.length - 1];
    const destZoneEnd = lastExtRow ? lastExtRow.y + lastExtRow.h + 14 : destBlockEnd + 14;
    const destZoneH = destZoneEnd - destTop;
    const totalH = destTop + destZoneH + (isTablet ? 46 : 52);

    currentVw = W;
    currentVh = totalH;
    svg.setAttribute('viewBox', `0 0 ${W} ${totalH}`);
    const style = svgEl('style', { 'data-svg-styles': '' }, SVG_CSS);
    svg.replaceChildren(style, renderDefs(), svgEl('rect', { x: 0, y: 0, width: W, height: totalH, class: 'svg-bg' }));

    const fwShort = capitalize(FRAMEWORK_SHORT[plan.inputs.framework]);
    const hostLabel = v.inGcp ? hostShort(plan.inputs.host) : 'Outside Google Cloud';
    const regionDesc = plan.multiRegionActive && plan.secondaryRegion ? `${plan.inputs.region} + ${plan.secondaryRegion}` : plan.inputs.region;
    svg.setAttribute('data-export-title', `Google Cloud Reference Architecture · ${fwShort} on ${hostLabel} (${regionDesc})`);
    svg.setAttribute('data-export-subtitle', `Project: ${plan.inputs.project || 'not set'} · Agent: ${plan.inputs.agent || 'not set'} · ${CRITICALITY_SHORT[plan.inputs.criticality]} · Checked ${CHECKED_ON}`);

    const callerG = makeNodeGroup('caller', `Caller: ${callerLabel}${callerPill ? ` (${callerPill})` : ''}`, 'is-plain');
    callerG.append(
      svgEl('rect', { x: 8, y: 8, width: callerW, height: callerH, rx: 6, class: 'svg-box' }),
      leftAccentBar(8, 8, callerH, 4.5),
      drawGcpGlyph('caller', 18, 8 + Math.round((callerH - 36) / 2), 36),
      svgEl('text', { x: 64, y: 25, class: 'svg-title' }, 'CALLER'),
      textLines(64, callerSubLines.length > 1 ? 42 : 47, callerSubLines, 16, 'svg-sub'),
    );
    if (callerPill) {
      const pillW = Math.round(callerPill.length * 7.8 + 14);
      const pillY = callerSubLines.length > 1 ? 64 : 56;
      callerG.append(
        svgEl('rect', { x: 64, y: pillY, width: pillW, height: 18, rx: 9, class: 'svg-badge-info' }),
        svgEl('text', { x: 64 + Math.round(pillW / 2), y: pillY + 13, 'text-anchor': 'middle', class: 'svg-badge-info-text' }, callerPill),
      );
    }
    svg.append(callerG);

    /** @type {SVGGElement[]} */
    const wires = [];
    let topOutId = /** @type {ComponentId} */ ('caller');
    let topOutX = isTablet ? (byoIdp ? 458 : 150) : 152;
    let topOutBottomY = 8 + callerH;
    if (byoIdp) {
      if (isTablet) {
        svg.append(drawComponentCard('idp-byo', plan, 326, 8, 264, callerH));
        wires.push(connector(`M 272 ${8 + Math.round(callerH / 2)} L 324 ${8 + Math.round(callerH / 2)}`, 'control', ['caller', 'idp-byo']));
        topOutId = 'idp-byo';
        topOutX = 458;
        topOutBottomY = 8 + callerH;
      } else {
        const idpTop = 8 + callerH + 42;
        svg.append(drawComponentCard('idp-byo', plan, 14, idpTop, cardW, idpBoxH));
        wires.push(connector(`M 152 ${8 + callerH} L 152 ${idpTop - 2}`, 'control', ['caller', 'idp-byo']));
        topOutId = 'idp-byo';
        topOutBottomY = idpTop + idpBoxH;
      }
    }

    if (!v.inGcp) {
      svg.append(
        svgEl('rect', { x: 8, y: extHostTop, width: zoneW, height: extHostH, rx: 8, class: 'svg-ext-zone' }),
        svgEl('text', { x: 16, y: extHostTop + 17, class: 'svg-zone-title' }, 'EXTERNAL HOST'),
        drawComponentCard('compute', plan, isTablet ? 18 : 14, extHostTop + 24, extCompW, extCompH),
      );
      wires.push(
        connector(`M ${topOutX} ${topOutBottomY} L ${topOutX} ${extHostTop + 22}`, v.gwDeferred && !v.geOnRuntime ? 'gap' : 'flow', [topOutId, 'compute'], {
          step: { x: topOutX, y: Math.round((topOutBottomY + extHostTop) / 2), n: 1 },
        }),
      );
      topOutId = 'compute';
      topOutBottomY = extHostTop + 24 + extCompH;
    }

    const mobGcpTitleFull = v.inGcp ? `Google Cloud · ${regionDesc}` : `Google Cloud · Control Plane (${regionDesc})`;
    const mobGcpTitle =
      isTablet || measureSvgHeaderWidth(mobGcpTitleFull, false) <= zoneW - 24
        ? mobGcpTitleFull
        : v.inGcp
          ? `Google Cloud · ${plan.inputs.region}${plan.multiRegionActive ? ' MR' : ''}`
          : `Control Plane · ${regionDesc}`;
    svg.append(
      svgEl('rect', { x: 8, y: gcpTop, width: zoneW, height: gcpH, rx: 8, class: 'svg-gcp-zone' }),
      svgEl('path', { d: `M 8 ${gcpTop + 22} L 8 ${gcpTop + 8} Q 8 ${gcpTop} 16 ${gcpTop} L ${W - 16} ${gcpTop} Q ${W - 8} ${gcpTop} ${W - 8} ${gcpTop + 8} L ${W - 8} ${gcpTop + 22} Z`, class: 'svg-gcp-header' }),
      svgEl('text', { x: 18, y: gcpTop + 15, class: 'svg-gcp-header-text' }, mobGcpTitle),
    );

    const firstId = gcpStackIds[0] ?? 'identity';
    const firstCx = (colX[0] ?? 18) + Math.round(cardW / 2);
    const interGcpY = Math.round((topOutBottomY + gcpTop) / 2);
    wires.push(
      connector(
        topOutX === firstCx
          ? `M ${firstCx} ${topOutBottomY} L ${firstCx} ${gcpStartY - 2}`
          : `M ${topOutX} ${topOutBottomY} L ${topOutX} ${interGcpY} L ${firstCx} ${interGcpY} L ${firstCx} ${gcpStartY - 2}`,
        v.gwDeferred && !v.geOnRuntime ? 'gap' : 'flow',
        [topOutId, firstId],
        {
          step: { x: Math.round((topOutX + firstCx) / 2), y: interGcpY, n: v.inGcp ? 1 : 2 },
        },
      ),
    );

    const egressSrc = gcpStackIds.includes('gateway-out')
      ? 'gateway-out'
      : (v.apigeeAtIngress || v.apigeeInPathCard) && gcpStackIds.includes('apigee-edge')
        ? 'apigee-edge'
        : v.inGcp
          ? 'compute'
          : 'identity';
    let egressRightX = (colX[0] ?? 18) + cardW;
    let egressMidY = gcpStartY + 41;
    let egressInCol0 = true;
    let apRightX = egressRightX;
    let apMidY = egressMidY;
    let apInCol0 = true;
    let siemRightX = (colX[0] ?? 18) + cardW;
    let siemMidY = gcpStartY + 41;
    let siemInCol0 = true;

    let flatIdx = 0;
    gcpRowSpecs.forEach((spec, rIdx) => {
      spec.cids.forEach((cid, col) => {
        const cx = colX[col] ?? colX[0] ?? 14;
        const cy = spec.y;
        const rh = spec.h;
        svg.append(drawComponentCard(cid, plan, cx, cy, cardW, rh));
        if (cid === egressSrc) {
          egressRightX = cx + cardW;
          egressMidY = cy + Math.round(rh / 2);
          egressInCol0 = isTablet && col === 0;
        }
        if (cid === 'apigee-edge') {
          apRightX = cx + cardW;
          apMidY = cy + Math.round(rh / 2);
          apInCol0 = isTablet && col === 0;
        }
        if (cid === 'log-router-pubsub') {
          siemRightX = cx + cardW;
          siemMidY = cy + Math.round(rh / 2);
          siemInCol0 = isTablet && col === 0;
        }
        if (flatIdx > 0) {
          const prev = gcpStackIds[flatIdx - 1] ?? cid;
          const wKind = DATA_PLANE_IDS.has(prev) && DATA_PLANE_IDS.has(cid) ? (v.gwDeferred && !v.geOnRuntime ? 'gap' : 'flow') : 'control';
          if (!isTablet) {
            const prevSpec = gcpRowSpecs[rIdx - 1];
            const prevBottomY = prevSpec ? prevSpec.y + prevSpec.h : cy - rowGap;
            wires.push(connector(`M 152 ${prevBottomY} L 152 ${cy - 2}`, wKind, [prev, cid]));
          } else if (col === 1) {
            wires.push(connector(`M ${(colX[0] ?? 18) + cardW} ${cy + Math.round(rh / 2)} L ${(colX[1] ?? 326) - 2} ${cy + Math.round(rh / 2)}`, wKind, [prev, cid]));
          } else {
            const prevSpec = gcpRowSpecs[rIdx - 1];
            const prevBottomY = prevSpec ? prevSpec.y + prevSpec.h : cy - rowGap;
            const prevCx = (colX[1] ?? 326) + Math.round(cardW / 2);
            const nextCx = (colX[0] ?? 18) + Math.round(cardW / 2);
            const turnY = Math.round((prevBottomY + cy) / 2);
            wires.push(connector(`M ${prevCx} ${prevBottomY} L ${prevCx} ${turnY} L ${nextCx} ${turnY} L ${nextCx} ${cy - 2}`, wKind, [prev, cid]));
          }
        }
        flatIdx++;
      });
    });

    svg.append(
      svgEl('rect', { x: 8, y: destTop, width: zoneW, height: destZoneH, rx: 8, class: 'svg-ext-zone' }),
      svgEl('text', { x: 16, y: destTop + 18, class: 'svg-zone-title' }, isTablet ? 'DESTINATIONS & EXTERNAL (A · S · J)' : 'DESTINATIONS (A · S · J)'),
    );
    const destWireKind = v.gwDeferred && !v.apigeeAtIngress && !v.apigeeInPathCard && !v.hasGatewayOut ? 'gap' : 'flow';
    const centerTrunkX = 304;
    const rightTrunkX = isTablet ? 604 : 336;
    const destExitX = isTablet ? (egressInCol0 ? centerTrunkX : rightTrunkX) : rightTrunkX;
    const APIGEE_MEDIATED_IDS = new Set(['tools-mcp', 'dest:api', 'dest:a2a']);

    destRowSpecs.forEach((spec) => {
      spec.dests.forEach((dest, col) => {
        const targetId = DEST_NODES[dest.kind] ?? 'rag-grounding';
        const useApSrc = (v.apigeeInPathCard || v.apigeeIngressMediates) && gcpStackIds.includes('apigee-edge') && APIGEE_MEDIATED_IDS.has(targetId);
        const srcId = useApSrc ? /** @type {ComponentId} */ ('apigee-edge') : egressSrc;
        const srcRx = useApSrc ? apRightX : egressRightX;
        const srcMy = useApSrc ? apMidY : egressMidY;
        const dx = colX[col] ?? colX[0] ?? 14;
        const dy = spec.y;
        const rh = spec.h;
        const dMidY = dy + Math.round(rh / 2);
        svg.append(drawDestNode(dest, plan, dx, dy, cardW, rh));
        if (!isTablet) {
          wires.push(connector(`M ${srcRx} ${srcMy} L ${rightTrunkX} ${srcMy} L ${rightTrunkX} ${dMidY} L ${dx + cardW + 2} ${dMidY}`, destWireKind, [srcId, targetId]));
        } else {
          const entryLane = dy - 36;
          const entryX = dx + Math.round(cardW * 0.5);
          wires.push(
            connector(`M ${srcRx} ${srcMy} L ${rightTrunkX} ${srcMy} L ${rightTrunkX} ${entryLane} L ${entryX} ${entryLane} L ${entryX} ${dy - 2}`, destWireKind, [srcId, targetId]),
          );
        }
      });
    });

    if (extServiceIds.length > 0) {
      svg.append(svgEl('line', { x1: 16, y1: extLineY, x2: W - 16, y2: extLineY, stroke: 'var(--line)', 'stroke-width': 1, 'stroke-dasharray': '4 3' }));
      extRowSpecs.forEach((spec) => {
        spec.ids.forEach((extId, col) => {
          const ex = colX[col] ?? colX[0] ?? 14;
          const ey = spec.y;
          const rh = spec.h;
          const eMidY = ey + Math.round(rh / 2);
          const routeExt = (/** @type {number} */ srcRightX, /** @type {number} */ srcMidY, /** @type {boolean} */ _srcInCol0, /** @type {number} */ spineRight, /** @type {'flow' | 'control' | 'gap'} */ wireKind, /** @type {ComponentId[]} */ nodes) => {
            if (!isTablet) {
              wires.push(connector(`M ${srcRightX} ${srcMidY} L ${spineRight} ${srcMidY} L ${spineRight} ${eMidY} L ${ex + cardW + 2} ${eMidY}`, wireKind, nodes));
            } else {
              const entryLane = ey - 36;
              const entryX = ex + Math.round(cardW * 0.5);
              wires.push(connector(`M ${srcRightX} ${srcMidY} L ${spineRight} ${srcMidY} L ${spineRight} ${entryLane} L ${entryX} ${entryLane} L ${entryX} ${ey - 2}`, wireKind, nodes));
            }
          };
          if (extId === 'ekm-custody') {
            svg.append(drawEkmCustodyCard(ex, ey, cardW, rh));
            routeExt(egressRightX, egressMidY, egressInCol0, isTablet ? 604 : 332, 'control', ['kms-ekm']);
          } else if (extId === 'external-siem') {
            svg.append(drawComponentCard(extId, plan, ex, ey, cardW, rh));
            routeExt(siemRightX, siemMidY, siemInCol0, isTablet ? 604 : 332, 'control', ['log-router-pubsub', 'external-siem']);
          } else if (extId === 'hashicorp-vault') {
            svg.append(drawComponentCard(extId, plan, ex, ey, cardW, rh));
            routeExt(egressRightX, egressMidY, egressInCol0, isTablet ? 600 : 329, 'control', ['identity', 'hashicorp-vault']);
          } else {
            svg.append(drawComponentCard(extId, plan, ex, ey, cardW, rh));
            routeExt(egressRightX, egressMidY, egressInCol0, destExitX, destWireKind, [egressSrc, extId]);
          }
        });
      });
    }

    wireGroups = wires;
    svg.append(...wires);

    const footerY = totalH - 36;
    svg.append(
      svgEl('rect', { x: 8, y: footerY, width: zoneW, height: 28, rx: 6, class: 'svg-footer-bg', 'data-live-only': 'true' }),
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
    cardRects = [];
    blockedNodes = new Set();
    /** @param {PillarId} pid @param {string} optId */
    const blockPillarOption = (pid, optId) => {
      switch (pid) {
        case 'deploy':
          blockedNodes.add('compute');
          return;
        case 'model':
          blockedNodes.add('model-endpoint');
          return;
        case 'identity':
          blockedNodes.add(optId === 'id-byo-idp' ? 'idp-byo' : 'identity');
          return;
        case 'secrets':
          if (optId === 'sec-hashicorp-vault') blockedNodes.add('hashicorp-vault');
          else if (optId === 'sec-auth-manager' || optId === 'sec-3lo' || optId === 'sec-vault') blockedNodes.add('auth-manager');
          else if (optId.includes('ekm')) {
            blockedNodes.add('kms-ekm');
            blockedNodes.add('ekm-custody');
          } else blockedNodes.add('secret-manager');
          return;
        case 'gateway':
          if (optId === 'gw-apigee-standalone' || optId === 'gw-apigee-extproc') blockedNodes.add('apigee-edge');
          else if (optId === 'gw-alb-armor-swp') {
            blockedNodes.add('cloud-armor');
            blockedNodes.add('global-alb');
            blockedNodes.add('gateway-out');
          } else {
            blockedNodes.add('gateway-in');
            blockedNodes.add('gateway-out');
          }
          return;
        case 'guardrails':
          blockedNodes.add('model-armor');
          if (optId === 'guard-gw-armor-sgp') blockedNodes.add('semantic-gov');
          if (optId === 'guard-apigee-armor') blockedNodes.add('apigee-edge');
          return;
        case 'memory':
          if (optId === 'mem-external-spanner') blockedNodes.add('spanner-dr');
          else if (optId === 'mem-memory-bank') {
            blockedNodes.add('sessions');
            blockedNodes.add('memory-bank');
          } else blockedNodes.add('sessions');
          return;
        case 'tools':
          if (optId === 'tools-rag-grounding') blockedNodes.add('rag-grounding');
          else if (optId === 'tools-sandbox-egress') blockedNodes.add('sandbox-exec');
          else if (optId === 'tools-apigee-mcp') {
            blockedNodes.add('apigee-edge');
            blockedNodes.add('catalog');
          } else {
            blockedNodes.add('catalog');
            blockedNodes.add('tools-mcp');
          }
          return;
        case 'eval':
          blockedNodes.add('eval-engine');
          return;
        case 'resilience':
          blockedNodes.add('resilience');
          blockedNodes.add('global-alb');
          blockedNodes.add('gke-mcg');
          blockedNodes.add('cloudrun-facade');
          return;
      }
    };
    /** @type {Record<string, string[]>} */
    const PART_COMPONENTS = {
      gatewayIn: ['gateway-in'],
      gatewayOut: ['gateway-out'],
      registry: ['catalog'],
      access: ['access-uap'],
      armor: ['model-armor'],
      governance: ['semantic-gov'],
      auth: ['auth-manager'],
      telemetry: ['cloud-trace-log'],
      agent: ['compute'],
      compute: ['compute'],
      identity: ['identity'],
      secrets: ['secret-manager'],
      memory: ['sessions', 'memory-bank'],
      sandbox: ['sandbox-exec'],
    };
    for (const check of model.now.checks) {
      if (check.level !== 'error') continue;
      if (check.id === 'model-global-residency-conflict') {
        blockedNodes.add('model-endpoint');
      } else if (check.id === 'ekm-partner-constraint:hcv') {
        blockedNodes.add('hashicorp-vault');
        blockedNodes.add('kms-ekm');
        blockedNodes.add('ekm-custody');
      } else if (check.id === 'ge-needs-runtime') {
        blockedNodes.add('compute');
      } else if (check.id.startsWith('rag-engine-')) {
        blockedNodes.add('rag-grounding');
      } else if (check.part && PART_COMPONENTS[check.part]) {
        for (const cid of PART_COMPONENTS[check.part] ?? []) blockedNodes.add(cid);
      } else if (check.pillar) {
        blockPillarOption(check.pillar, model.now.plan.pillars[check.pillar].selectedOption.id);
      }
    }
    for (const pid of PILLAR_IDS) {
      const rec = model.now.plan.pillars[pid];
      if (rec.verdict === 'recommended' && !rec.selectedOption.available) {
        blockPillarOption(pid, rec.selectedOption.id);
      }
    }
    for (const [cid, sc] of Object.entries(model.now.plan.scopes ?? {})) {
      if (sc && sc.available === false && model.now.plan.activeComponents?.[/** @type {ComponentId} */ (cid)]) {
        blockedNodes.add(cid);
      }
    }
    for (const [cid, fact] of Object.entries(model.now.plan.cardFacts ?? {})) {
      if (fact && fact.available === false && model.now.plan.activeComponents?.[/** @type {ComponentId} */ (cid)]) {
        blockedNodes.add(cid);
      }
    }
    const { showSwitch, layout } = resolveLayoutState();
    layoutSwitch.hidden = !showSwitch;
    layoutStdBtn.setAttribute('aria-pressed', String(layout === 'standard'));
    layoutLandBtn.setAttribute('aria-pressed', String(layout === 'landscape'));
    if (isMobile) {
      renderedLayout = 'standard';
      renderMobile(model.now.plan);
    } else if (layout === 'landscape') {
      renderedLayout = 'landscape';
      renderLandscapeDesktop(model.now.plan);
    } else {
      renderedLayout = 'standard';
      if (model.now.plan.multiRegionActive) renderMultiRegionDesktop(model.now.plan);
      else renderSingleDesktop(model.now.plan);
    }
    focusBtn.hidden = isMobile;
    paintEmphasis();
    if (zoomMode === 'fit') {
      scale = computeFitScale();
    } else if (zoomMode === 'readable' && !isMobile) {
      const t = computeReadableTransform();
      scale = t.scale;
      panX = t.panX;
      panY = t.panY;
    }
    applyTransform();
  };

  mobileQuery.addEventListener('change', (event) => {
    isMobile = event.matches;
    focusBtn.hidden = isMobile;
    zoomMode = isMobile ? 'fit' : 'readable';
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
        if (event.target instanceof Element && event.target.closest('button, a, [role="button"], input, .zoom-bar, .edge-overflow-chip, .stage-meta-bar')) return;
        if (model?.ui.selected) actions.select(null);
      },
    },
    h('header', { class: 'stage-head' }, legend, zoomBar, walk),
    stageFrame,
    caption,
  );

  return {
    el,
    svgEl: () => svg,
    landscapeSvgEl() {
      if (!model) return svg;
      if (!isMobile && renderedLayout === 'landscape') return svg;
      const offSvg = /** @type {SVGSVGElement} */ (svgEl('svg', {
        class: 'arch-svg',
        viewBox: '0 0 1600 860',
        preserveAspectRatio: 'xMidYMid meet',
        role: 'img',
        'aria-label': svg.getAttribute('aria-label') || 'Agent Control Plane Blueprint',
      }));
      const savedNodeMap = new Map(nodeMap);
      const savedWires = wireGroups;
      const savedRects = cardRects;
      const savedVw = currentVw;
      const savedVh = currentVh;
      nodeMap.clear();
      wireGroups = [];
      cardRects = [];
      try {
        renderLandscapeDesktop(model.now.plan, offSvg);
      } finally {
        nodeMap.clear();
        for (const [k, v] of savedNodeMap) nodeMap.set(k, v);
        wireGroups = savedWires;
        cardRects = savedRects;
        currentVw = savedVw;
        currentVh = savedVh;
      }
      return offSvg;
    },
    exportGraph() {
      if (!model) {
        return {
          title: 'Google Cloud Agent Blueprint',
          subtitle: '',
          width: 1600,
          height: 860,
          multiRegion: false,
          inGcp: true,
          containers: [],
          nodes: [],
          edges: [],
        };
      }
      if (!isMobile && renderedLayout === 'standard') return extractDiagramGraph(svg);
      nodeMap.clear();
      wireGroups = [];
      cardRects = [];
      if (model.now.plan.multiRegionActive) renderMultiRegionDesktop(model.now.plan);
      else renderSingleDesktop(model.now.plan);
      const graph = extractDiagramGraph(svg);
      renderSvg();
      return graph;
    },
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
      const focused = !next.ui.leftOpen && !next.ui.rightOpen;
      focusBtn.setAttribute('aria-pressed', String(focused));
      focusBtn.textContent = focused ? 'Exit focus' : 'Focus diagram';
      const inPresent = !isMobile && Boolean(next.ui.present);
      const inFocus = !isMobile && !inPresent && focused;
      if (inPresent !== lastPresentState || inFocus !== lastFocusState) {
        layoutChoice = 'auto';
        lastPresentState = inPresent;
        lastFocusState = inFocus;
      }
      const { showSwitch, layout } = resolveLayoutState(next);
      layoutSwitch.hidden = !showSwitch;
      layoutStdBtn.setAttribute('aria-pressed', String(layout === 'standard'));
      layoutLandBtn.setAttribute('aria-pressed', String(layout === 'landscape'));
      const layoutChanged = !isMobile && layout !== renderedLayout;
      if (layoutChanged) {
        zoomMode = layout === 'landscape' ? 'fit' : 'readable';
        panX = 0;
        panY = 0;
      }
      metaFields.update(next);
      if (!prevPlan || prevPlan !== next.now.plan || layoutChanged) {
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
