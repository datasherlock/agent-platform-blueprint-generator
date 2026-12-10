// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_INPUTS } from '../js/fields.js';
import { EXAMPLES } from '../js/examples.js';
import { evaluate } from '../js/model.js';
import { toDrawio, toDendrite } from '../js/diagram-interop.js';

/**
 * @typedef {import('../js/types.js').Inputs} Inputs
 * @typedef {import('../js/types.js').Model} Model
 */

let mobileMatches = false;
let mobileCanvasWidth = 360;
let desktopCanvasWidth = 1200;
let desktopCanvasHeight = 800;
/** @type {((e: { matches: boolean }) => void)[]} */
const mobileListeners = [];

/** @param {boolean} next @param {number} [width] */
function setMobileMode(next, width = 360) {
  mobileCanvasWidth = width;
  if (mobileMatches === next) return;
  mobileMatches = next;
  for (const fn of mobileListeners) fn({ matches: next });
}

class FakeClassList {
  /** @param {FakeNode} owner */
  constructor(owner) {
    this.owner = owner;
    /** @type {Set<string>} */
    this.set = new Set();
  }
  /** @param {string} val */
  _syncFromAttr(val) {
    this.set = new Set(String(val || '').trim().split(/\s+/).filter(Boolean));
  }
  _syncToAttr() {
    this.owner._attrs.set('class', [...this.set].join(' '));
  }
  /** @param {string[]} names */
  add(...names) {
    for (const n of names) if (n) this.set.add(n);
    this._syncToAttr();
  }
  /** @param {string[]} names */
  remove(...names) {
    for (const n of names) this.set.delete(n);
    this._syncToAttr();
  }
  /** @param {string} name @param {boolean} [force] */
  toggle(name, force) {
    const next = force === undefined ? !this.set.has(name) : Boolean(force);
    if (next) this.set.add(name);
    else this.set.delete(name);
    this._syncToAttr();
    return next;
  }
  /** @param {string} name */
  contains(name) {
    return this.set.has(name);
  }
}

class FakeNode {
  /** @param {string} tagName @param {string} [ns] */
  constructor(tagName, ns = '') {
    this.tagName = tagName;
    this.ns = ns;
    /** @type {Map<string, string>} */
    this._attrs = new Map();
    /** @type {(FakeNode | string)[]} */
    this.children = [];
    /** @type {Record<string, string>} */
    this.dataset = {};
    /** @type {Record<string, string>} */
    this.style = {};
    this.classList = new FakeClassList(this);
    this.tabIndex = 0;
    this.hidden = false;
    this.disabled = false;
    this.title = '';
    this.isConnected = false;
    /** @type {Map<string, ((e: any) => void)[]>} */
    this._listeners = new Map();
  }
  get className() {
    return this._attrs.get('class') ?? '';
  }
  set className(val) {
    this.classList._syncFromAttr(val);
    this._attrs.set('class', String(val));
  }
  /** @returns {string} */
  get textContent() {
    return this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join('');
  }
  set textContent(val) {
    this.children = val === '' || val === null || val === undefined ? [] : [String(val)];
  }
  /** @param {string} k @param {string | number} v */
  setAttribute(k, v) {
    const str = String(v);
    this._attrs.set(k, str);
    if (k === 'class') this.classList._syncFromAttr(str);
  }
  /** @param {string} k */
  getAttribute(k) {
    return this._attrs.get(k) ?? null;
  }
  /** @param {string} k */
  removeAttribute(k) {
    this._attrs.delete(k);
    if (k === 'class') this.classList._syncFromAttr('');
  }
  /** @param {(FakeNode | string | null | undefined)[]} items */
  append(...items) {
    for (const item of items) if (item !== null && item !== undefined) this.children.push(item);
  }
  /** @param {(FakeNode | string | null | undefined)[]} items */
  replaceChildren(...items) {
    this.children = [];
    this.append(...items);
  }
  /** @param {string} ev @param {(e: any) => void} fn */
  addEventListener(ev, fn) {
    const arr = this._listeners.get(ev) ?? [];
    arr.push(fn);
    this._listeners.set(ev, arr);
  }
  /** @param {string} ev @param {any} [payload] */
  dispatchEvent(ev, payload = {}) {
    for (const fn of this._listeners.get(ev) ?? []) fn({ target: this, preventDefault: () => {}, ...payload });
  }
  focus() {}
  /** @param {string} sel */
  closest(sel) {
    return sel.includes(this.tagName.toLowerCase()) ? this : null;
  }
  getBoundingClientRect() {
    const w = mobileMatches ? mobileCanvasWidth : desktopCanvasWidth;
    const hBox = mobileMatches ? 800 : desktopCanvasHeight;
    return { width: w, height: hBox, left: 0, top: 0, right: w, bottom: hBox };
  }
  /** @param {string} selector @returns {FakeNode[]} */
  querySelectorAll(selector) {
    /** @type {FakeNode[]} */
    const out = [];
    /** @param {FakeNode} node @param {string} sel */
    const matchOne = (node, sel) => {
      if (sel.startsWith('.')) return node.classList.contains(sel.slice(1));
      if (sel.startsWith('[') && sel.endsWith(']')) {
        const inner = sel.slice(1, -1);
        const eq = inner.indexOf('=');
        if (eq === -1) return node._attrs.has(inner);
        const k = inner.slice(0, eq);
        const v = inner.slice(eq + 1).replace(/^['"]|['"]$/g, '');
        return node.getAttribute(k) === v;
      }
      return node.tagName.toLowerCase() === sel.toLowerCase();
    };
    /** @param {FakeNode} node */
    const walk = (node) => {
      for (const child of node.children) {
        if (child instanceof FakeNode) {
          if (matchOne(child, selector)) out.push(child);
          walk(child);
        }
      }
    };
    walk(this);
    return out;
  }
  /** @param {string} selector */
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }
}

/** @type {any} */ (globalThis).Node = FakeNode;
/** @type {any} */ (globalThis).Element = FakeNode;
/** @type {Map<string, ((e: any) => void)[]>} */
const docListeners = new Map();
/** @type {any} */ (globalThis).document = {
  createElement: (/** @type {string} */ t) => new FakeNode(t),
  createElementNS: (/** @type {string} */ ns, /** @type {string} */ t) => new FakeNode(t, ns),
  addEventListener: (/** @type {string} */ ev, /** @type {(e: any) => void} */ fn) => {
    const arr = docListeners.get(ev) ?? [];
    arr.push(fn);
    docListeners.set(ev, arr);
  },
  dispatchEvent: (/** @type {string} */ ev, /** @type {any} */ payload) => {
    for (const fn of docListeners.get(ev) ?? []) fn({ preventDefault: () => {}, ...payload });
  },
};
/** @type {any} */ (globalThis).window = {
  matchMedia: () => ({
    get matches() {
      return mobileMatches;
    },
    addEventListener: (/** @type {string} */ _e, /** @type {(e: { matches: boolean }) => void} */ fn) => mobileListeners.push(fn),
  }),
  addEventListener: () => {},
  clearInterval: () => {},
  setInterval: () => 0,
  setTimeout: () => 0,
};

const { createStage } = await import('../js/stage.js');
const noopActions = /** @type {any} */ (new Proxy({}, { get: () => () => {} }));
const stage = createStage(noopActions);
const svg = /** @type {FakeNode} */ (/** @type {unknown} */ (stage.svgEl()));

/** @param {Partial<Inputs>} patch @param {boolean} [mob] */
function renderCase(patch, mob = false) {
  setMobileMode(mob);
  const evaluation = evaluate({ ...DEFAULT_INPUTS, ...patch });
  /** @type {Model} */
  const model = {
    now: evaluation,
    baseline: null,
    diff: null,
    history: { canUndo: false, canRedo: false, undoLabel: '', redoLabel: '' },
    isDefault: false,
    userTouched: new Set(),
    lastCoupled: [],
    ui: {
      selected: null,
      tab: 'blueprint',
      leftOpen: true,
      rightOpen: true,
      present: false,
      pane: 'picture',
      hop: null,
      skipDone: true,
      exportId: 'stage-test',
      zoom: 1,
      appliedFixes: [],
    },
  };
  stage.update(model);
  return evaluation;
}

/** @param {FakeNode} el @param {string} k */
const num = (el, k) => Number(el.getAttribute(k) || 0);

/** @param {string} d */
function parseSegs(d) {
  const tok = d.trim().split(/\s+/);
  const pts = [];
  for (let i = 0; i < tok.length; ) {
    if (tok[i] === 'M' || tok[i] === 'L') {
      pts.push({ x: Number(tok[i + 1]), y: Number(tok[i + 2]) });
      i += 3;
    } else {
      i++;
    }
  }
  const segs = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (a && b) segs.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
  }
  return segs;
}

/** @param {{ x: number, y: number, w: number, h: number }} a @param {{ x: number, y: number, w: number, h: number }} b */
const overlaps = (a, b, tol = 1) => !(a.x + a.w <= b.x + tol || a.x >= b.x + b.w - tol || a.y + a.h <= b.y + tol || a.y >= b.y + b.h - tol);

/** @param {{ x1: number, y1: number, x2: number, y2: number }} seg @param {{ x: number, y: number, w: number, h: number }} r */
function segCutsCard(seg, r, m = 8) {
  const rx1 = r.x + m;
  const rx2 = r.x + r.w - m;
  const ry1 = r.y + m;
  const ry2 = r.y + r.h - m;
  if (rx2 <= rx1 || ry2 <= ry1) return false;
  if (Math.abs(seg.x1 - seg.x2) < 1) return seg.x1 > rx1 && seg.x1 < rx2 && Math.max(seg.y1, seg.y2) > ry1 && Math.min(seg.y1, seg.y2) < ry2;
  if (Math.abs(seg.y1 - seg.y2) < 1) return seg.y1 > ry1 && seg.y1 < ry2 && Math.max(seg.x1, seg.x2) > rx1 && Math.min(seg.x1, seg.x2) < rx2;
  return false;
}

/** @param {number} cx @param {number} cy @param {number} r @param {number} x1 @param {number} y1 @param {number} x2 @param {number} y2 */
function circleHitsSeg(cx, cy, r, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(cx - x1, cy - y1) < r;
  const t = Math.max(0, Math.min(1, ((cx - x1) * dx + (cy - y1) * dy) / l2));
  return Math.hypot(cx - (x1 + t * dx), cy - (y1 + t * dy)) < r;
}

/** @param {number} cx @param {number} cy @param {number} r @param {number} rx @param {number} ry @param {number} rw @param {number} rh */
function circleHitsRect(cx, cy, r, rx, ry, rw, rh) {
  const nx = Math.max(rx, Math.min(cx, rx + rw));
  const ny = Math.max(ry, Math.min(cy, ry + rh));
  return Math.hypot(cx - nx, cy - ny) < r;
}

/** @param {Partial<Inputs>} patch @param {boolean} [mob] */
function collectMetrics(patch, mob = false) {
  const ev = renderCase(patch, mob);
  const [, , naturalWidth = 0] = (svg.getAttribute('viewBox') || '').split(/\s+/).map(Number);
  const renderedIds = new Set();
  const cardBoxes = [];
  for (const g of svg.querySelectorAll('.svg-node')) {
    const cid = g.getAttribute('data-component');
    if (cid) renderedIds.add(cid);
    const rectEl = g.querySelector('.svg-box') || g.querySelector('.svg-mirror-box');
    if (rectEl) {
      cardBoxes.push({
        id: cid || g.getAttribute('data-standby-id') || g.getAttribute('data-pillar') || 'node',
        x: num(rectEl, 'x'),
        y: num(rectEl, 'y'),
        w: num(rectEl, 'width'),
        h: num(rectEl, 'height'),
      });
    }
  }
  const deg = new Map([...renderedIds].map((id) => [id, 0]));
  const pills = [];
  const wireGroups = svg.querySelectorAll('.svg-wire-group');
  const wireKinds = new Set();
  let minShaft = Infinity;
  /** @type {string[]} */
  const shortShafts = [];
  for (const wg of wireGroups) {
    for (const id of (wg.getAttribute('data-wire-nodes') || '').split(',').filter(Boolean)) {
      if (deg.has(id)) deg.set(id, (deg.get(id) ?? 0) + 1);
    }
    const pBg = wg.querySelector('.svg-wire-pill-bg');
    const pTxt = wg.querySelector('.svg-wire-pill-text');
    if (pBg) pills.push({ text: pTxt?.textContent || '', x: num(pBg, 'x'), y: num(pBg, 'y'), w: num(pBg, 'width'), h: num(pBg, 'height') });
    const pathEl = wg.querySelector('path');
    if (pathEl) {
      wireKinds.add(pathEl.getAttribute('class') || '');
      const segs = parseSegs(pathEl.getAttribute('d') || '').filter((s) => Math.hypot(s.x2 - s.x1, s.y2 - s.y1) > 0.1);
      if (segs.length > 0) {
        const mEnd = pathEl.getAttribute('marker-end') || '';
        const mStart = pathEl.getAttribute('marker-start') || '';
        const headEnd = mEnd.includes('arrow-control') ? 7 : mEnd ? 10 : 0;
        const headStart = mStart.includes('arrow-control') ? 7 : mStart ? 10 : 0;
        const shafts = segs.length === 1
          ? [Math.hypot(segs[0].x2 - segs[0].x1, segs[0].y2 - segs[0].y1) - headEnd - headStart]
          : [
              ...(headEnd > 0 ? [Math.hypot(segs[segs.length - 1].x2 - segs[segs.length - 1].x1, segs[segs.length - 1].y2 - segs[segs.length - 1].y1) - headEnd] : []),
              ...(headStart > 0 ? [Math.hypot(segs[0].x2 - segs[0].x1, segs[0].y2 - segs[0].y1) - headStart] : []),
            ];
        for (const sLen of shafts) {
          if (sLen < minShaft) minShaft = sLen;
          if (sLen < 28) shortShafts.push(`${wg.getAttribute('data-wire-nodes')}: ${sLen.toFixed(1)}px`);
        }
      }
    }
  }
  const unwired = [...deg.entries()].filter(([, d]) => d === 0).map(([id]) => id);
  /** @type {string[]} */
  const clipped = [];
  for (const t of svg.querySelectorAll('text')) {
    const txt = t.textContent;
    if (txt.includes('...')) clipped.push(txt);
  }
  /** @type {string[]} */
  const crossings = [];
  /** @type {string[]} */
  const pillCardHits = [];
  /** @type {string[]} */
  const pillPillHits = [];
  /** @type {string[]} */
  const badgeHits = [];
  if (!mob) {
    for (const wg of wireGroups) {
      const wn = wg.getAttribute('data-wire-nodes') || '';
      const d = wg.querySelector('path')?.getAttribute('d') || '';
      for (const seg of parseSegs(d)) {
        for (const c of cardBoxes) if (segCutsCard(seg, c)) crossings.push(`${wn} cuts ${c.id}`);
      }
    }
    for (let i = 0; i < pills.length; i++) {
      const pi = pills[i];
      if (!pi) continue;
      for (const c of cardBoxes) if (overlaps(pi, c, 2)) pillCardHits.push(`${pi.text} overlaps ${c.id}`);
      for (let j = i + 1; j < pills.length; j++) {
        const pj = pills[j];
        if (pj && overlaps(pi, pj, 0)) pillPillHits.push(`${pi.text} overlaps ${pj.text}`);
      }
    }
    const containers = [...svg.querySelectorAll('.svg-zone'), ...svg.querySelectorAll('.svg-project-zone'), ...svg.querySelectorAll('.svg-standby-zone'), ...svg.querySelectorAll('.svg-plane-zone')].map((r) => ({
      cls: r.getAttribute('class') || '',
      x: num(r, 'x'),
      y: num(r, 'y'),
      w: num(r, 'width'),
      h: num(r, 'height'),
    }));
    for (const b of svg.querySelectorAll('.svg-step-badge')) {
      const cx = num(b, 'cx');
      const cy = num(b, 'cy');
      const r = num(b, 'r') || 9.5;
      for (const ct of containers) {
        if (
          circleHitsSeg(cx, cy, r, ct.x, ct.y, ct.x + ct.w, ct.y) ||
          circleHitsSeg(cx, cy, r, ct.x, ct.y + ct.h, ct.x + ct.w, ct.y + ct.h) ||
          circleHitsSeg(cx, cy, r, ct.x, ct.y, ct.x, ct.y + ct.h) ||
          circleHitsSeg(cx, cy, r, ct.x + ct.w, ct.y, ct.x + ct.w, ct.y + ct.h) ||
          circleHitsRect(cx, cy, r, ct.x, ct.y, ct.w, 24)
        ) {
          badgeHits.push(`badge(${cx},${cy}) hits ${ct.cls}`);
        }
      }
      for (const c of cardBoxes) {
        if (circleHitsRect(cx, cy, r, c.x, c.y, c.w, c.h)) badgeHits.push(`badge(${cx},${cy}) hits ${c.id}`);
      }
    }
  }
  return { ev, naturalWidth, renderedIds, unwired, clipped, crossings, pillCardHits, pillPillHits, wireKinds, minShaft, shortShafts, badgeHits };
}

test('F-02 & F-03: stageVisibility derives semantic-gov, apigee-edge, memory-bank, and spanner-dr from resolved pillars', () => {
  // Ghost semantic-gov suppressed when enableGovernance=true on Cloud Run
  const ghost = collectMetrics({ host: 'cloudrun', actions: 'write', enableGovernance: true });
  assert.equal(ghost.renderedIds.has('semantic-gov'), false);

  // guard-apigee-armor renders apigee-edge in non-Armor region
  const apigeeFallback = collectMetrics({ criticality: 'tier3', host: 'runtime', region: 'europe-west6', sensitivity: 'personal', untrusted: true });
  assert.equal(apigeeFallback.renderedIds.has('apigee-edge'), true);

  // Override ov_memory='opt2' switches multi-region memory to sessions + memory-bank cleanly
  const memOv = collectMetrics({ host: 'runtime', multiRegion: 'multi', region: 'us-central1', memoryMode: 'sessions', ov_memory: 'opt2' });
  assert.equal(memOv.renderedIds.has('memory-bank'), true);
  assert.equal(memOv.renderedIds.has('spanner-dr'), false);
});

test('F-07: gw-alb-armor-swp renders global-alb (or gke-mcg on GKE multi-region) and Secure Web Proxy gateway-out without gap wires', () => {
  for (const multiRegion of /** @type {const} */ (['single', 'multi'])) {
    for (const host of /** @type {const} */ (['cloudrun', 'gke'])) {
      const m = collectMetrics({ host, multiRegion, criticality: 'tier2', region: 'us-central1', mcpServers: 1 });
      const expectedIngress = host === 'gke' && multiRegion === 'multi' ? 'gke-mcg' : 'global-alb';
      assert.equal(m.renderedIds.has(expectedIngress), true, `${host}/${multiRegion} missing ${expectedIngress}`);
      assert.equal(m.renderedIds.has('gateway-out'), true, `${host}/${multiRegion} missing gateway-out`);
      assert.equal(m.wireKinds.has('svg-wire-gap'), false, `${host}/${multiRegion} rendered unexpected gap wire`);
      assert.deepEqual(m.unwired, [], `${host}/${multiRegion} had unwired nodes: ${m.unwired}`);
    }
  }
});

test('F-08, F-12, F-13, F-15, F-16, F-17, F-18: desktop topologies have 0 unwired nodes, 0 card crossings, 0 pill overlaps, 0 clipped text', () => {
  /** @type {Partial<Inputs>[]} */
  const cases = [
    {},
    { criticality: 'tier3', multiRegion: 'single', host: 'runtime', region: 'asia-east2', mcpServers: 1, creds: 'none' },
    { criticality: 'tier2', multiRegion: 'multi', host: 'runtime', region: 'us-central1', mcpServers: 0 },
    { criticality: 'tier1', multiRegion: 'multi', host: 'runtime', region: 'us-central1', memoryMode: 'stateless', encryption: 'cmek', mcpServers: 2 },
    { criticality: 'tier1', multiRegion: 'multi', host: 'cloudrun', region: 'us-central1', memoryMode: 'sessions', sandbox: true, mcpServers: 2 },
    { criticality: 'tier2', multiRegion: 'multi', host: 'runtime', region: 'us-central1', creds: 'user', sandbox: true, ragMode: 'vertex-ai-search', siemStack: 'byo-siem', idpStack: 'byo-idp', encryption: 'cmek' },
    { criticality: 'tier2', multiRegion: 'single', host: 'runtime', region: 'us-central1', creds: 'user', sandbox: true, ragMode: 'rag-engine', allowPreview: true, encryption: 'ekm', siemStack: 'byo-siem' },
    { criticality: 'tier2', multiRegion: 'multi', host: 'other', region: 'us-central1', memoryMode: 'memory-bank', ragMode: 'rag-engine', modelMode: 'external-llm', creds: 'own', siemStack: 'byo-siem' },
    { criticality: 'tier2', multiRegion: 'single', host: 'cloudrun', region: 'us-central1', evalMode: 'offline', ov_eval: 'defer', ov_secrets: 'opt3' },
  ];
  for (const patch of cases) {
    const m = collectMetrics(patch, false);
    assert.deepEqual(m.unwired, [], `unwired for ${JSON.stringify(patch)}: ${m.unwired}`);
    assert.deepEqual(m.crossings, [], `crossings for ${JSON.stringify(patch)}: ${m.crossings}`);
    assert.deepEqual(m.pillCardHits, [], `pill-card for ${JSON.stringify(patch)}: ${m.pillCardHits}`);
    assert.deepEqual(m.pillPillHits, [], `pill-pill for ${JSON.stringify(patch)}: ${m.pillPillHits}`);
    assert.deepEqual(m.clipped, [], `clipped for ${JSON.stringify(patch)}: ${m.clipped}`);
  }
});

test('F-09: mobile view renders and wires caller, multi-region edge boxes, and all destinations', () => {
  const m = collectMetrics({ criticality: 'tier1', multiRegion: 'multi', host: 'runtime', region: 'us-central1', mcpServers: 1, otherAgents: 1, apis: 1, googleData: true }, true);
  assert.equal(m.renderedIds.has('caller'), true);
  assert.equal(m.renderedIds.has('global-alb'), true);
  assert.equal(m.renderedIds.has('model-endpoint'), true);
  assert.equal(m.renderedIds.has('tools-mcp'), true);
  assert.equal(m.renderedIds.has('dest:a2a'), true);
  assert.equal(m.renderedIds.has('dest:api'), true);
  assert.equal(m.renderedIds.has('dest:data'), true);
  assert.deepEqual(m.unwired, [], `mobile unwired: ${m.unwired}`);
  assert.deepEqual(m.clipped, [], `mobile clipped: ${m.clipped}`);
});

test('v3.5 UI & Trust Boundaries: zero <title> tooltips, calm CSS, Zone 3 externalization, Zone 0b external host, direct Model Armor, evalStack badges, and dual Obs lanes', () => {
  const nodeBox = (/** @type {string} */ cid) => {
    const g = svg.querySelectorAll('.svg-node').find((n) => n.getAttribute('data-component') === cid);
    assert.ok(g, `expected node ${cid}`);
    const r = g.querySelector('.svg-box');
    assert.ok(r, `expected rect on ${cid}`);
    return { g, x: num(r, 'x'), y: num(r, 'y'), w: num(r, 'width'), h: num(r, 'height') };
  };

  // 1. Calm SVG, zero <title>, preserved aria-label, dual Obs lanes, Step (3) clear of REGION border
  const mSingle = collectMetrics({ criticality: 'tier2', multiRegion: 'single', host: 'cloudrun', region: 'us-central1', siemStack: 'byo-siem', evalMode: 'offline', sandbox: true }, false);
  assert.equal(svg.querySelectorAll('title').length, 0, 'native SVG <title> tooltips must be removed');
  for (const n of svg.querySelectorAll('.svg-node')) assert.ok(n.getAttribute('aria-label'), 'node must keep aria-label');
  const styleText = svg.querySelector('style')?.textContent ?? '';
  assert.equal(styleText.includes('.svg-wire-flow {'), true);
  assert.equal(styleText.includes('animation: gcp-flow'), true);
  assert.equal(styleText.includes('prefers-reduced-motion: reduce'), true);
  assert.equal(mSingle.clipped.length, 0);

  const gcpZone = svg.querySelector('.svg-gcp-zone');
  const regZone = svg.querySelector('.svg-project-zone');
  assert.ok(gcpZone && regZone);
  const gcpRight = num(gcpZone, 'x') + num(gcpZone, 'width');
  const regY = num(regZone, 'y');

  // Spans vs Log Sink separate horizontal lanes
  const wgs = svg.querySelectorAll('.svg-wire-group');
  const spansWire = wgs.find((w) => w.getAttribute('data-wire-nodes') === 'cloud-trace-log,eval-engine')?.querySelector('path')?.getAttribute('d') ?? '';
  const sinkWire = wgs.find((w) => w.getAttribute('data-wire-nodes') === 'cloud-trace-log,log-router-pubsub')?.querySelector('path')?.getAttribute('d') ?? '';
  const spansY = parseSegs(spansWire).find((s) => Math.abs(s.y1 - s.y2) < 1)?.y1;
  const sinkY = parseSegs(sinkWire).find((s) => Math.abs(s.y1 - s.y2) < 1)?.y1;
  assert.ok(spansY !== undefined && sinkY !== undefined && Math.abs(spansY - sinkY) >= 12, `expected distinct Spans (${spansY}) and Log Sink (${sinkY}) lanes`);

  // Step (3) strictly above REGION border
  const step3Badge = svg.querySelectorAll('.svg-wire-group').flatMap((w) => w.querySelectorAll('.svg-step-text')).find((t) => t.textContent === '3');
  if (step3Badge) {
    assert.ok(num(step3Badge, 'y') + 4 <= regY, `Step (3) overlaps REGION border (${regY})`);
  }

  // Sandbox dashed border + isolation sub-label
  const sandbox = nodeBox('sandbox-exec');
  assert.equal(sandbox.g.querySelector('.svg-box')?.getAttribute('stroke-dasharray'), '5 3');
  assert.equal(sandbox.g.textContent.includes('No Parent IAM'), true);

  // 2. Zone 3 externalization: google-search, byo-vector-external, hashicorp-vault, ekm-custody
  for (const multiRegion of /** @type {const} */ (['single', 'multi'])) {
    const extEv = collectMetrics({ multiRegion, criticality: 'tier2', host: 'cloudrun', region: 'us-central1', ragMode: 'google-search', mcpServers: 1, secretsStack: 'hashicorp-vault', ov_secrets: 'opt1', creds: 'own', encryption: 'ekm' }, false);
    assert.equal(extEv.ev.pillars.secrets.selectedOption.id, 'sec-hashicorp-vault');
    const curGcp = svg.querySelector('.svg-gcp-zone');
    const curGcpRight = num(curGcp, 'x') + num(curGcp, 'width');
    assert.ok(nodeBox('rag-grounding').x > curGcpRight, `${multiRegion}: google-search must sit in Zone 3 outside Google Cloud`);
    assert.ok(nodeBox('hashicorp-vault').x > curGcpRight, `${multiRegion}: hashicorp-vault must sit in Zone 3 outside Google Cloud`);
    assert.ok(nodeBox('kms-ekm').x < curGcpRight, `${multiRegion}: kms-ekm broker stays inside Google Cloud`);
    const ekmCustody = svg.querySelectorAll('.svg-node').find((n) => n.getAttribute('data-component') === 'ekm-custody');
    assert.ok(ekmCustody, `${multiRegion}: expected Zone 3 External EKM custody card`);
    assert.ok(num(ekmCustody.querySelector('.svg-box'), 'x') > curGcpRight, `${multiRegion}: External EKM custody must sit in Zone 3`);
    assert.equal(svg.querySelectorAll('.svg-wire-pill-text').some((t) => t.textContent === 'Public Web'), true, `${multiRegion}: expected Public Web branch pill`);

    const mExtVec = collectMetrics({ multiRegion, criticality: 'tier2', region: 'us-central1', ragMode: 'byo-vector-external', evalStack: 'hybrid-eval', sandbox: true, host: 'cloudrun' }, false);
    const ragNodes = svg.querySelectorAll('.svg-node').filter((n) => n.getAttribute('data-component') === 'rag-grounding');
    assert.equal(ragNodes.length, 1, `${multiRegion}: expected single rag-grounding node for byo-vector-external`);
    assert.ok(nodeBox('rag-grounding').x > num(svg.querySelector('.svg-gcp-zone'), 'x') + num(svg.querySelector('.svg-gcp-zone'), 'width'));
    assert.equal(nodeBox('eval-engine').g.textContent.includes('Hybrid'), true);
    assert.equal(svg.querySelectorAll('.svg-wire-pill-text').some((t) => t.textContent === 'RAG · Allowlist'), true, `${multiRegion}: expected RAG · Allowlist branch pill`);
    const expectedSecretSub = multiRegion === 'single' ? 'Vector DB Keys' : 'Global · 99.95% SLA';
    assert.equal(nodeBox('secret-manager').g.textContent.includes(expectedSecretSub), true, `${multiRegion}: expected ${expectedSecretSub} subtitle on Secret Manager`);
    assert.deepEqual(mExtVec.unwired, []);
    assert.deepEqual(mExtVec.crossings, []);
    assert.deepEqual(mExtVec.pillCardHits, []);
    assert.deepEqual(mExtVec.pillPillHits, []);
    assert.deepEqual(mExtVec.clipped, []);
  }

  // 3. evalStack='byo-oss-eval' badge & product
  collectMetrics({ evalMode: 'offline', evalStack: 'byo-oss-eval' }, false);
  const evalNode = nodeBox('eval-engine');
  assert.equal(evalNode.g.textContent.includes('RAGAS'), true);
  assert.equal(evalNode.g.textContent.includes('BYO 3P'), true);

  // 4. guard-direct-armor moves Model Armor from GLOBAL EDGE into REGION beside Compute
  const directEv = collectMetrics({ criticality: 'tier1', multiRegion: 'single', host: 'gke', region: 'us-central1', ov_guardrails: 'opt2' }, false);
  if (directEv.ev.pillars.guardrails.selectedOption.id === 'guard-direct-armor') {
    const cmp = nodeBox('compute');
    const ma = nodeBox('model-armor');
    assert.equal(ma.y, cmp.y, 'direct Model Armor must sit in REGION Row A beside Compute');
    const maWire = svg.querySelectorAll('.svg-wire-group').some((w) => {
      const wn = (w.getAttribute('data-wire-nodes') || '').split(',');
      return wn.includes('compute') && wn.includes('model-armor');
    });
    assert.equal(maWire, true, 'expected Compute <-> Model Armor wire');
  }

  // 5. host='other' places Compute in Zone 0b outside Google Cloud & omits Standby Compute in multi-region
  for (const multiRegion of /** @type {const} */ (['single', 'multi'])) {
    const mOther = collectMetrics({ host: 'other', multiRegion, criticality: 'tier2', region: 'us-central1', encryption: 'ekm' }, false);
    const otherGcp = svg.querySelector('.svg-gcp-zone');
    const cmp = nodeBox('compute');
    assert.ok(cmp.x + cmp.w < num(otherGcp, 'x'), `${multiRegion}: host='other' compute must render in Zone 0b left of Google Cloud`);
    if (multiRegion === 'multi') {
      assert.equal(svg.querySelector('[data-standby-id="compute"]'), null, 'host=other multi-region must omit Standby Compute inside GCP');
    }
    assert.deepEqual(mOther.crossings, []);
    assert.deepEqual(mOther.pillCardHits, []);
    assert.deepEqual(mOther.pillPillHits, []);
  }
});

test('v3.5.3 dynamic width optimization collapses unused columns in single and multi-region', () => {
  const byId = (/** @type {string} */ id) => {
    const found = EXAMPLES.find((e) => e.id === id);
    assert.ok(found, `missing preset ${id}`);
    return found.patch;
  };

  // Single-Region Fast Prototype (2 active columns) shrinks significantly below full 4-column width (1062)
  const fastSingle = collectMetrics(byId('fast-prototype'));
  const fastGcpW = num(/** @type {FakeNode} */ (svg.querySelector('.svg-gcp-zone')), 'width');
  assert.ok(fastGcpW <= 680, `expected compact Single Fast Prototype GCP width <= 680, got ${fastGcpW}`);
  assert.deepEqual(fastSingle.unwired, []);
  assert.deepEqual(fastSingle.crossings, []);
  assert.deepEqual(fastSingle.pillCardHits, []);
  assert.deepEqual(fastSingle.pillPillHits, []);
  assert.deepEqual(fastSingle.clipped, []);

  // Single-Region Enterprise RAG + Memory compacts cleanly without 4-col bloat
  const entSingle = collectMetrics(byId('enterprise-rag'));
  const entGcpW = num(/** @type {FakeNode} */ (svg.querySelector('.svg-gcp-zone')), 'width');
  assert.ok(entGcpW <= 920, `expected Single Enterprise RAG GCP width <= 920, got ${entGcpW}`);
  assert.deepEqual(entSingle.unwired, []);
  assert.deepEqual(entSingle.crossings, []);
  assert.deepEqual(entSingle.pillCardHits, []);
  assert.deepEqual(entSingle.pillPillHits, []);
  assert.deepEqual(entSingle.clipped, []);

  // Multi-Region Tier-1 Regulated (2-col Primary + 2-col Standby, Spanner in Band 2) stays compact vs fixed 1320
  const tier1Multi = collectMetrics(byId('tier1-regulated'));
  const t1GcpW = num(/** @type {FakeNode} */ (svg.querySelector('.svg-gcp-zone')), 'width');
  const t1PriW = num(/** @type {FakeNode} */ (svg.querySelector('.svg-project-zone')), 'width');
  assert.ok(t1GcpW <= 1320, `expected compact Multi-Region Tier-1 GCP width <= 1320, got ${t1GcpW}`);
  assert.ok(t1PriW <= 620, `expected 2-column Primary width <= 620, got ${t1PriW}`);
  assert.deepEqual(tier1Multi.unwired, []);
  assert.deepEqual(tier1Multi.crossings, []);
  assert.deepEqual(tier1Multi.pillCardHits, []);
  assert.deepEqual(tier1Multi.pillPillHits, []);
  assert.deepEqual(tier1Multi.clipped, []);
});

test('v3.7 P0-5, P1-6 & P2-4: Blocked SVG styling, compact tablet 2-col viewBox, and wider Zone 3 destination lines', () => {
  // P0-5: #mm=gemini-global&dr=1 marks model-endpoint with .is-unavailable and Blocked badge
  const blockedRes = collectMetrics({ modelMode: 'gemini-global', dataResidency: true }, false);
  const unavailableNodes = svg.querySelectorAll('.is-unavailable');
  assert.ok(unavailableNodes.length >= 1, 'expected at least 1 .is-unavailable node on mm=gemini-global&dr=1');
  const modelNode = svg.querySelector('[data-component="model-endpoint"]');
  assert.ok(modelNode && modelNode.classList.contains('is-unavailable'), 'model-endpoint must have .is-unavailable');
  assert.ok(modelNode.textContent.includes('Blocked'), 'blocked model-endpoint must render visible Blocked marker');
  assert.deepEqual(blockedRes.crossings, []);

  // P0-5: #ov_gateway=opt3&r=asia-east2 marks unavailable gateway components
  collectMetrics({ ov_gateway: 'opt3', region: 'asia-east2', mcpServers: 1 }, false);
  assert.ok(svg.querySelectorAll('.is-unavailable').length >= 1, 'expected .is-unavailable for unsupported gateway region');

  // P2-4 & P2-1 (#571 P1-5, #600 #2): Zone 3 destination labels align with Pillar 5 & plan.cardFacts['model-endpoint']
  collectMetrics({ dataResidency: false }, false);
  const modelText = svg.querySelector('[data-component="model-endpoint"]');
  const modelLabel = modelText?.querySelector('.svg-label');
  const modelLabelSpans = modelLabel ? modelLabel.querySelectorAll('tspan') : [];
  assert.ok(modelLabelSpans.length <= 2, `expected Gemini Regional in <= 2 lines, got ${modelLabelSpans.length} lines`);
  assert.ok(modelText?.textContent.includes('Gemini Regional') && !modelText?.textContent.includes('Resident'), `expected Gemini Regional without residency, got ${modelText?.textContent}`);

  collectMetrics({ dataResidency: true }, false);
  const resModelText = svg.querySelector('[data-component="model-endpoint"]');
  const resModelLabel = resModelText?.querySelector('.svg-label');
  const resModelSpans = resModelLabel ? resModelLabel.querySelectorAll('tspan') : [];
  assert.ok(resModelSpans.length <= 2, `expected Gemini Regional in <= 2 lines, got ${resModelSpans.length} lines`);
  assert.ok(resModelText?.textContent.includes('Gemini Regional') && resModelText?.textContent.includes('Resident') && !resModelText?.textContent.includes('Res.'), `expected un-abbreviated Resident label, got ${resModelText?.textContent}`);
  const dataText = svg.querySelector('[data-component="dest:data"]');
  const dataLabel = dataText?.querySelector('.svg-label');
  const dataLabelSpans = dataLabel ? dataLabel.querySelectorAll('tspan') : [];
  assert.ok(dataLabelSpans.length <= 2, `expected GCP Data (BQ / GCS) in <= 2 lines, got ${dataLabelSpans.length} lines`);

  // P1-6: Tablet width (736px) renders compact 2-column SVG (viewBox width 616, scaled height <= 1600px at 768x1024)
  setMobileMode(true, 736);
  const ev = evaluate({ ...DEFAULT_INPUTS });
  stage.update({
    now: ev,
    baseline: null,
    diff: null,
    history: { canUndo: false, canRedo: false, undoLabel: '', redoLabel: '' },
    isDefault: true,
    userTouched: new Set(),
    lastCoupled: [],
    ui: { selected: null, tab: 'blueprint', leftOpen: true, rightOpen: true, present: false, pane: 'picture', hop: null, skipDone: true, exportId: 'tablet', zoom: 1, appliedFixes: [] },
  });
  const vb = (svg.getAttribute('viewBox') || '').split(/\s+/).map(Number);
  assert.equal(vb[2], 616, `expected tablet 2-col viewBox width 616, got ${vb[2]}`);
  const scaledHeight = (vb[3] || 0) * (736 / (vb[2] || 616));
  assert.ok(scaledHeight <= 1600, `expected tablet rendered height <= 1600px, got ${Math.round(scaledHeight)}`);
  setMobileMode(false, 360);

  // #523 / #574 Legible compact Single-Region fits desktop landing width (800x700) with zero horizontal edge overflow and keeps readable scale >= 0.56; wider Tier 1 MR uses Readable + bottom edge overflow
  desktopCanvasWidth = 800;
  desktopCanvasHeight = 700;
  collectMetrics({ modelMode: 'gemini-global', dataResidency: true }, false);
  const stageRoot = /** @type {FakeNode} */ (/** @type {unknown} */ (stage.el));
  const edgeDock = stageRoot.querySelector('.stage-edge-dock');
  const srLeftChip = stageRoot.querySelectorAll('.edge-overflow-chip').find((c) => c.classList.contains('is-left'));
  const srRightChip = stageRoot.querySelectorAll('.edge-overflow-chip').find((c) => c.classList.contains('is-right'));
  assert.ok(srLeftChip && srLeftChip.hidden === true, 'compact single-region fits 800px width with zero left overflow');
  assert.ok(srRightChip && srRightChip.hidden === true, 'compact single-region fits 800px width with zero right overflow');

  desktopCanvasWidth = 680;
  desktopCanvasHeight = 560;
  collectMetrics({ criticality: 'tier1', multiRegion: 'multi', modelMode: 'gemini-global', dataResidency: true }, false);
  const zoomBtns = stageRoot.querySelectorAll('.zoom-btn');
  const readableBtn = zoomBtns.find((b) => b.textContent.startsWith('Readable'));
  assert.ok(readableBtn && readableBtn.getAttribute('aria-pressed') === 'true', 'Readable button active on landing');
  assert.ok(readableBtn.textContent.includes('%'), 'Readable button shows current zoom percentage');
  const rightEdgeChip = stageRoot.querySelectorAll('.edge-overflow-chip').find((c) => c.classList.contains('is-right'));
  const bottomEdgeChip = stageRoot.querySelectorAll('.edge-overflow-chip').find((c) => c.classList.contains('is-bottom'));
  assert.ok(rightEdgeChip && rightEdgeChip.hidden === true, 'full width fits inside canvas at Readable zoom (#568)');
  assert.ok(bottomEdgeChip && !bottomEdgeChip.hidden, 'expected bottom edge overflow chip at Readable zoom on Tier 1 MR');
  stage.zoomFit();
  const fitBtn = zoomBtns.find((b) => b.textContent.startsWith('Fit'));
  assert.ok(fitBtn && fitBtn.getAttribute('aria-pressed') === 'true', 'Fit button active after zoomFit');
  assert.equal(rightEdgeChip.hidden, true, 'edge overflow chip hides in Fit mode');
  assert.ok(edgeDock && edgeDock.hidden === true, 'stage-edge-dock hides when all edge chips are hidden');
  stage.zoomReset();
  const btn100 = zoomBtns.find((b) => b.textContent === '100%');
  assert.ok(btn100 && btn100.getAttribute('aria-pressed') === 'true', '100% button active after zoomReset');
  assert.equal(edgeDock?.hidden, false, 'stage-edge-dock reveals when 100% zoom overflows canvas');
  const cardChips = stageRoot.querySelectorAll('.edge-overflow-chip').filter((c) => !c.hidden && c.textContent.includes('more card'));
  assert.ok(cardChips.length >= 1, 'edge overflow chip shows off-screen cards at 100% zoom');
  const blockedChip = stageRoot.querySelectorAll('.edge-overflow-chip').find((c) => !c.hidden && c.textContent.includes('Blocked'));
  assert.ok(blockedChip && blockedChip.classList.contains('is-blocked'), 'an active edge chip flags off-screen Blocked card at 100% zoom');
  stage.zoomFit();

  // Piece 4 (#374): Explicit AuthN / AuthZ card subtitles (<= 29 chars) + Caller HITL Gate pill
  const checkAuthSubs = (/** @type {Partial<Inputs>} */ patch) => {
    const res = collectMetrics(patch, false);
    assert.deepEqual(res.crossings, [], `expected 0 wire crossings for authz patch ${JSON.stringify(patch)}`);
    const idText = svg.querySelector('[data-component="identity"]')?.textContent ?? '';
    const uapText = svg.querySelector('[data-component="access-uap"]')?.textContent ?? '';
    const gwOutText = svg.querySelector('[data-component="gateway-out"]')?.textContent ?? '';
    assert.ok(idText.includes('AuthN:'), `expected AuthN: on identity, got ${idText}`);
    assert.ok(uapText.includes('AuthZ:'), `expected AuthZ: on access-uap, got ${uapText}`);
    assert.ok(gwOutText.includes('AuthZ:'), `expected AuthZ: on gateway-out, got ${gwOutText}`);
    for (const node of svg.querySelectorAll('.svg-node')) {
      for (const subEl of node.querySelectorAll('.svg-sub')) {
        if (node.getAttribute('data-component') === 'caller') continue;
        const txt = subEl.textContent.trim();
        assert.ok(txt.length <= 29, `subtitle > 29 chars (${txt.length}): "${txt}"`);
      }
    }
  };
  checkAuthSubs({ authzModel: 'agent-rbac' });
  checkAuthSubs({ authzModel: 'user-obo', creds: 'user', ragMode: 'vertex-ai-search' });
  assert.ok((svg.querySelector('[data-component="rag-grounding"]')?.textContent ?? '').includes('User OBO ACLs'));
  checkAuthSubs({ authzModel: 'hitl-policy', creds: 'own' });
  assert.ok((svg.querySelector('[data-component="caller"]')?.textContent ?? '').includes('HITL Gate'));
  checkAuthSubs({ authzModel: 'hitl-policy', creds: 'user' });
  assert.ok((svg.querySelector('[data-component="caller"]')?.textContent ?? '').includes('3LO + HITL'));

  // v3.9 (#394): Inline meta bar + neutral 'not set' labels, Cloud Armor aligned with flowFor, Global Secret Manager, Online Trace Monitor, Mobile/Tablet HITL pill, & zero EKM crossings
  assert.ok(stageRoot.querySelector('.stage-meta-bar'), 'expected .stage-meta-bar inside .stage-frame');
  collectMetrics({ project: '', agent: '' }, false);
  const hdrMeta = svg.querySelector('.svg-gcp-header-meta')?.textContent ?? '';
  assert.ok(hdrMeta.includes('us-central1') && !hdrMeta.includes('Proj:') && !hdrMeta.includes('Agent:'), 'unset project/agent keeps header meta cleanly focused on region');
  const singleGw = collectMetrics({ host: 'runtime', multiRegion: 'single' }, false);
  assert.equal(singleGw.renderedIds.has('cloud-armor'), false, 'single-region gw-managed omits stray Cloud Armor');
  collectMetrics({ host: 'cloudrun', dataResidency: false, encryption: 'google-managed', creds: 'own' }, false);
  const smText = svg.querySelector('[data-component="secret-manager"]')?.textContent ?? '';
  assert.ok(smText.includes('Secret Manager') && smText.includes('(Global)'), `expected Secret Manager (Global), got ${smText}`);
  assert.equal((svg.querySelector('[data-component="catalog"]')?.textContent ?? '').includes('Auth Bind'), false);
  const byoVec = collectMetrics({ host: 'runtime', multiRegion: 'multi', criticality: 'tier1', ragMode: 'byo-vector' }, false);
  assert.deepEqual(byoVec.clipped, [], 'BYO Vector must not clip with ...');
  const onlineEval = collectMetrics({ evalMode: 'online-offline', siemStack: 'byo-siem' }, false);
  assert.ok((svg.querySelector('[data-component="eval-engine"]')?.textContent ?? '').includes('Online Monitor'));
  assert.ok(svg.querySelectorAll('.svg-wire-pill-text').some((t) => t.textContent === 'Sampled Traces (~10m)'));
  assert.ok(svg.querySelectorAll('.svg-wire-pill-text').some((t) => t.textContent === 'Scores → Mon.'));
  assert.deepEqual(onlineEval.crossings, []);
  assert.deepEqual(onlineEval.pillCardHits, []);
  assert.deepEqual(onlineEval.pillPillHits, []);
  const offlineEval = collectMetrics({ evalMode: 'offline' }, false);
  assert.ok((svg.querySelector('[data-component="eval-engine"]')?.textContent ?? '').includes('Offline CI/CD Eval'));
  assert.ok(svg.querySelectorAll('.svg-wire-pill-text').some((t) => t.textContent === 'Historical Traces'));
  for (const ekmCase of [
    { host: 'cloudrun', multiRegion: 'single', criticality: 'tier2', encryption: 'ekm', ragMode: 'none', mcpServers: 0 },
    { host: 'runtime', multiRegion: 'multi', criticality: 'tier3', encryption: 'ekm', ragMode: 'none', mcpServers: 0 },
    { host: 'runtime', multiRegion: 'multi', criticality: 'tier3', encryption: 'ekm', ragMode: 'vertex-ai-search', mcpServers: 0 },
  ]) {
    const ekmRes = collectMetrics(ekmCase, false);
    assert.deepEqual(ekmRes.crossings, [], `expected 0 EKM crossings for ${JSON.stringify(ekmCase)}`);
    assert.deepEqual(ekmRes.pillCardHits, [], `expected 0 EKM pill-card hits for ${JSON.stringify(ekmCase)}`);
    assert.deepEqual(ekmRes.pillPillHits, [], `expected 0 EKM pill-pill hits for ${JSON.stringify(ekmCase)}`);
  }
  setMobileMode(true, 360);
  renderCase({ authzModel: 'hitl-policy', actions: 'write' }, true);
  assert.ok((svg.querySelector('[data-component="caller"]')?.textContent ?? '').includes('HITL Gate'), 'mobile 360 renders HITL Gate pill');
  setMobileMode(true, 736);
  renderCase({ authzModel: 'hitl-policy', actions: 'write' }, true);
  assert.ok((svg.querySelector('[data-component="caller"]')?.textContent ?? '').includes('HITL Gate'), 'tablet 736 renders HITL Gate pill');
  setMobileMode(false, 360);

  // v3.9 addendum (#409) & diagram interop (#406): 1a Cloud Run Facade, 3a SPIFFE Standby Identity, 5c State Store DR, & stage.exportGraph()
  const tier1Mr = collectMetrics({ criticality: 'tier1', multiRegion: 'multi', host: 'runtime', framework: 'adk' }, false);
  assert.deepEqual(tier1Mr.clipped, [], 'tier1 multi-region must have zero clipped card labels');
  const facadeText = svg.querySelector('[data-component="cloudrun-facade"]')?.textContent ?? '';
  assert.ok(facadeText.includes('Cloud Run Facade') && facadeText.includes('99.95% · Failover'), `1a Cloud Run Facade wording: ${facadeText}`);
  const standbyIdText = svg.querySelector('[data-standby-id="identity"]')?.textContent ?? '';
  assert.ok(standbyIdText.includes('SPIFFE') && standbyIdText.includes('Agent Identity'), `3a Standby Identity must use SPIFFE: ${standbyIdText}`);
  assert.equal(standbyIdText.includes('principalSet') || standbyIdText.includes('WIF'), false, `3a Standby Identity must not say principalSet/WIF: ${standbyIdText}`);
  const spannerText = svg.querySelector('[data-component="spanner-dr"]')?.textContent ?? '';
  assert.ok(spannerText.includes('Firestore · Spanner (ACID)') && spannerText.includes('>=99.999% SLA'), `5c Spanner/Firestore DR wording: ${spannerText}`);
  const desktopGraph = stage.exportGraph();
  assert.equal(desktopGraph.multiRegion, true);
  assert.ok(desktopGraph.nodes.some((n) => n.id === 'compute') && desktopGraph.edges.length > 0, 'exportGraph returns desktop nodes and edges');
  assert.ok(toDrawio(stage).includes('<mxGraphModel'), 'toDrawio(stage) serializes via stage.exportGraph()');
  assert.ok(toDendrite(stage).includes('Zone @GoogleCloudRoot'), 'toDendrite(stage) serializes via stage.exportGraph()');
  setMobileMode(true, 360);
  renderCase({ criticality: 'tier1', multiRegion: 'multi', host: 'runtime' }, true);
  const mobileExportGraph = stage.exportGraph();
  assert.ok(mobileExportGraph.nodes.some((n) => n.id === 'cloudrun-facade') && mobileExportGraph.edges.length > 0, 'exportGraph works from mobile view');
  assert.ok((svg.querySelector('.svg-zone-title')?.textContent ?? '') !== '', 'mobile SVG restored cleanly after exportGraph()');
  setMobileMode(false, 360);

  for (const sweepFixCase of [
    { host: 'cloudrun', multiRegion: 'multi', criticality: 'tier3', modelMode: 'gemini-payg', ragMode: 'none', encryption: 'google-managed', creds: 'own', memoryMode: 'memory-bank', mcpServers: 0, evalMode: 'offline', sandbox: true },
    { host: 'cloudrun', multiRegion: 'multi', criticality: 'tier3', modelMode: 'gemini-payg', ragMode: 'vertex-ai-search', encryption: 'google-managed', creds: 'none', memoryMode: 'memory-bank', mcpServers: 0, evalMode: 'offline', sandbox: true },
    { host: 'other', multiRegion: 'multi', criticality: 'tier3', modelMode: 'gemini-payg', ragMode: 'none', encryption: 'google-managed', creds: 'none', memoryMode: 'stateless', mcpServers: 0, evalMode: 'offline', sandbox: false },
    { host: 'other', multiRegion: 'multi', criticality: 'tier1', modelMode: 'gemini-payg', ragMode: 'vertex-ai-search', encryption: 'google-managed', creds: 'own', memoryMode: 'memory-bank', mcpServers: 0, evalMode: 'offline', sandbox: true },
    { host: 'runtime', multiRegion: 'multi', criticality: 'tier3', creds: 'user', idpStack: 'byo-idp' },
  ]) {
    const res = collectMetrics(sweepFixCase, false);
    assert.deepEqual(res.crossings, [], `expected 0 crossings for ${JSON.stringify(sweepFixCase)}`);
    assert.deepEqual(res.pillCardHits, [], `expected 0 pill-card hits for ${JSON.stringify(sweepFixCase)}`);
    assert.deepEqual(res.pillPillHits, [], `expected 0 pill-pill hits for ${JSON.stringify(sweepFixCase)}`);
    assert.deepEqual(res.clipped, [], `expected 0 clipped texts for ${JSON.stringify(sweepFixCase)}`);
  }

  // v3.9 close-out (#430): RAG Engine unsupported region blocks only rag-grounding (not Catalog, MCP servers, or GCP Data) + Apigee edge sub <= 29 chars
  collectMetrics({ region: 'asia-southeast2', ragMode: 'rag-engine', mcpServers: 2, googleData: true }, false);
  const ragBlockedNode = svg.querySelector('[data-component="rag-grounding"]');
  assert.ok(ragBlockedNode && ragBlockedNode.classList.contains('is-unavailable') && ragBlockedNode.textContent.includes('Blocked'), 'rag-grounding must be Blocked in asia-southeast2');
  for (const gaCid of ['catalog', 'tools-mcp', 'dest:data']) {
    const el = svg.querySelector(`[data-component="${gaCid}"]`);
    assert.ok(el && !el.classList.contains('is-unavailable') && !el.textContent.includes('Blocked'), `${gaCid} must NOT inherit Blocked from rag-engine`);
  }
  // In v3.10 (#454/#461), gw-apigee-standalone (ov_gateway: 'opt3') keeps apigee-edge in GLOBAL EDGE (.svg-sub <= 29 chars),
  // while gw-apigee-extproc (ov_gateway: 'opt2') places apigee-edge in-region next to gateway-out (.svg-micro-muted <= 29 chars).
  collectMetrics({ host: 'runtime', criticality: 'tier1', multiRegion: 'multi', ov_gateway: 'opt3' }, false);
  const apigeeSubs = svg.querySelector('[data-component="apigee-edge"]')?.querySelectorAll('.svg-sub') ?? [];
  assert.ok(apigeeSubs.length > 0 && apigeeSubs.every((s) => s.textContent.trim().length <= 29), 'apigee-edge edge subtitle <= 29 chars');
  collectMetrics({ host: 'runtime', criticality: 'tier1', multiRegion: 'multi', ov_gateway: 'opt2' }, false);
  const apigeeCardSubs = svg.querySelector('[data-component="apigee-edge"]')?.querySelectorAll('.svg-sub') ?? [];
  assert.ok(apigeeCardSubs.length > 0 && apigeeCardSubs.every((s) => s.textContent.trim().length <= 29), 'apigee-edge ext_proc subtitle <= 29 chars');

  // v3.10 (toolAccess): role-based apigee-edge placement (in-path vs ext_proc vs ingress precedence), no duplicates, zero crossings/overlaps
  for (const mrMode of /** @type {const} */ (['single', 'multi'])) {
    const proxyRes = collectMetrics({ host: 'runtime', multiRegion: mrMode, toolAccess: 'apigee-proxy', mcpServers: 2, apis: 1 }, false);
    assert.deepEqual(proxyRes.crossings, [], `${mrMode} apigee-proxy 0 crossings`);
    assert.deepEqual(proxyRes.pillCardHits, [], `${mrMode} apigee-proxy 0 pill-card hits`);
    assert.deepEqual(proxyRes.pillPillHits, [], `${mrMode} apigee-proxy 0 pill-pill hits`);
    assert.deepEqual(proxyRes.clipped, [], `${mrMode} apigee-proxy 0 clipped text`);
    const apNodes = svg.querySelectorAll('[data-component="apigee-edge"]');
    assert.equal(apNodes.length, 1, `${mrMode} apigee-proxy renders single apigee-edge card`);
    assert.ok(apNodes[0]?.textContent.includes(mrMode === 'single' ? 'No Direct Access · Per-Tool' : '2+ reg · >=99.9% SLA'), `${mrMode} apigee-proxy renders in-path label`);
    const proxyWires = svg.querySelectorAll('.svg-wire-group');
    assert.ok(proxyWires.some((w) => w.getAttribute('data-wire-nodes')?.includes('apigee-edge') && w.getAttribute('data-wire-nodes')?.includes('tools-mcp')));
    assert.equal(proxyWires.some((w) => w.getAttribute('data-wire-nodes')?.includes('gateway-out') && w.getAttribute('data-wire-nodes')?.includes('tools-mcp')), false, `${mrMode} apigee-proxy removes direct gateway-out -> tools-mcp flow`);
    assert.ok(svg.querySelectorAll('.svg-wire-pill-text').some((t) => t.textContent === 'Only Apigee URL'));
    assert.ok(svg.querySelectorAll('.svg-wire-pill-text').some((t) => t.textContent === 'Mediated Auth'));

    const checksRes = collectMetrics({ host: 'runtime', multiRegion: mrMode, toolAccess: 'apigee-checks', mcpServers: 2, apis: 1 }, false);
    assert.deepEqual(checksRes.crossings, [], `${mrMode} apigee-checks 0 crossings`);
    assert.deepEqual(checksRes.pillCardHits, [], `${mrMode} apigee-checks 0 pill-card hits`);
    assert.deepEqual(checksRes.pillPillHits, [], `${mrMode} apigee-checks 0 pill-pill hits`);
    assert.deepEqual(checksRes.clipped, [], `${mrMode} apigee-checks 0 clipped text`);
    const extNodes = svg.querySelectorAll('[data-component="apigee-edge"]');
    assert.equal(extNodes.length, 1, `${mrMode} apigee-checks renders single apigee-edge card`);
    assert.ok(extNodes[0]?.textContent.includes(mrMode === 'single' ? 'Inspect only (no forwarding)' : 'Out-of-band inspect'), `${mrMode} apigee-checks renders plain inspect label`);
    assert.ok(/Agent Gateway\s*Egress/.test(svg.querySelector('[data-component="gateway-out"]')?.textContent ?? ''), `${mrMode} apigee-checks keeps Agent Gateway Egress label`);
    const extWires = svg.querySelectorAll('.svg-wire-group');
    assert.ok(extWires.some((w) => w.getAttribute('data-wire-kind') === 'control' && w.getAttribute('data-wire-nodes') === 'gateway-out,apigee-edge'));
    assert.ok(extWires.some((w) => w.getAttribute('data-wire-kind') === 'flow' && w.getAttribute('data-wire-nodes')?.includes('gateway-out') && w.getAttribute('data-wire-nodes')?.includes('tools-mcp')));
    assert.ok(svg.querySelectorAll('.svg-wire-pill-text').some((t) => t.textContent === 'Policy Verdict'));
  }

  // P1-1: apigeeEdgeAtIngress + apigeeInPath dual-role (me-west1 & other) keeps 1 card, labels both roles, and routes egress through apigee-edge
  for (const host of /** @type {const} */ (['runtime', 'cloudrun', 'gke', 'other'])) {
    for (const mrMode of /** @type {const} */ (['single', 'multi'])) {
      const meRes = collectMetrics({ host, region: 'me-west1', multiRegion: mrMode, toolAccess: 'apigee-proxy', mcpServers: 2, apis: 1 }, false);
      assert.equal(svg.querySelectorAll('[data-component="apigee-edge"]').length, 1, `me-west1 ${host} ${mrMode} renders single apigee-edge card`);
      assert.deepEqual(meRes.crossings, [], `me-west1 ${host} ${mrMode} 0 crossings`);
      assert.deepEqual(meRes.pillCardHits, [], `me-west1 ${host} ${mrMode} 0 pill-card hits`);
      assert.deepEqual(meRes.pillPillHits, [], `me-west1 ${host} ${mrMode} 0 pill-pill hits`);
      assert.deepEqual(meRes.clipped, [], `me-west1 ${host} ${mrMode} 0 clipped text`);
      const meWires = svg.querySelectorAll('.svg-wire-group');
      assert.ok(meWires.some((w) => w.getAttribute('data-wire-nodes') === 'apigee-edge,tools-mcp'), `me-west1 ${host} ${mrMode} routes tools-mcp via apigee-edge`);
      assert.ok(meWires.some((w) => w.getAttribute('data-wire-nodes') === 'apigee-edge,dest:api'), `me-west1 ${host} ${mrMode} routes dest:api via apigee-edge`);
      assert.equal(meWires.some((w) => w.getAttribute('data-wire-nodes')?.includes('gateway-out') && w.getAttribute('data-wire-nodes')?.includes('tools-mcp')), false, `me-west1 ${host} ${mrMode} never bypasses apigee-edge for tools`);
    }
  }
  // P1-5: Zero external destinations with apigee-proxy omits apigee-edge card and dead-end wires
  const zeroDestRes = collectMetrics({ host: 'runtime', criticality: 'tier3', toolAccess: 'apigee-proxy', mcpServers: 0, otherAgents: 0, apis: 0 }, false);
  assert.equal(svg.querySelectorAll('[data-component="apigee-edge"]').length, 0, 'zero-dest apigee-proxy renders no apigee-edge card');
  assert.deepEqual(zeroDestRes.crossings, []);

  // Mobile view places apigee-edge after gateway-out in both apigee-proxy and apigee-checks, and mediates tools in me-west1
  setMobileMode(true, 360);
  renderCase({ host: 'runtime', toolAccess: 'apigee-proxy', mcpServers: 2 }, true);
  assert.equal(svg.querySelectorAll('[data-component="apigee-edge"]').length, 1);
  assert.ok(svg.querySelectorAll('.svg-wire-group').some((w) => w.getAttribute('data-wire-nodes')?.includes('apigee-edge') && w.getAttribute('data-wire-nodes')?.includes('tools-mcp')));
  renderCase({ host: 'runtime', region: 'me-west1', toolAccess: 'apigee-proxy', mcpServers: 2 }, true);
  assert.equal(svg.querySelectorAll('[data-component="apigee-edge"]').length, 1);
  assert.ok(svg.querySelectorAll('.svg-wire-group').some((w) => w.getAttribute('data-wire-nodes') === 'apigee-edge,tools-mcp'));
  setMobileMode(false, 360);

  desktopCanvasWidth = 1200;
  desktopCanvasHeight = 800;
});

test('v3.10 (#480, #536): stage uses default ICON_PACK icons, keeps 3P generic, supports null fallback with identical geometry', () => {
  setMobileMode(false, 1200);
  const publicPatch = { host: 'runtime', toolAccess: 'apigee-proxy', encryption: 'ekm', mcpServers: 2, apis: 1 };
  renderCase(publicPatch, true);
  const publicViewBox = svg.getAttribute('viewBox');
  const publicIcons = svg.querySelectorAll('g').filter((el) => el.getAttribute('data-icon-id'));
  assert.ok(publicIcons.length >= 10, 'public stage renders icon glyphs');
  assert.ok(
    publicIcons.some((el) => {
      const src = el.getAttribute('data-icon-source');
      return src === 'gcp-official' || src === 'gcp-category';
    }),
    'default public build renders official/category GCP icons from ICON_PACK (#536)',
  );
  assert.ok(svg.querySelectorAll('.svg-glyph-official-bg').length >= 10, 'public build renders white icon tiles');
  const ekmGlyph = svg
    .querySelector('[data-component="ekm-custody"]')
    ?.querySelectorAll('g')
    .find((el) => el.getAttribute('data-icon-id'));
  assert.equal(ekmGlyph?.getAttribute('data-icon-id'), 'ekm-custody', 'External EKM resolves to ekm-custody');
  assert.equal(ekmGlyph?.getAttribute('data-icon-source'), 'generic', '3P External EKM stays generic');

  const fallbackStage = createStage(
    /** @type {any} */ ({
      select: () => {},
      highlight: () => {},
      setUi: () => {},
      setZoom: () => {},
      zoomFit: () => 1,
      zoomReset: () => {},
      change: () => {},
    }),
    { iconPack: null },
  );
  const fallbackSvg = fallbackStage.svgEl();
  fallbackStage.update({
    now: evaluate({ ...DEFAULT_INPUTS, ...publicPatch }),
    baseline: null,
    diff: null,
    history: { canUndo: false, canRedo: false, undoLabel: '', redoLabel: '' },
    isDefault: false,
    userTouched: new Set(),
    lastCoupled: [],
    ui: {
      selected: null,
      tab: 'blueprint',
      leftOpen: true,
      rightOpen: true,
      present: false,
      pane: 'picture',
      hop: null,
      skipDone: true,
      exportId: 'fallback',
      zoom: 1,
      appliedFixes: [],
    },
  });
  assert.equal(fallbackSvg.getAttribute('viewBox'), publicViewBox, 'null iconPack fallback preserves exact viewBox geometry');
  const fallbackIcons = fallbackSvg.querySelectorAll('g').filter((el) => el.getAttribute('data-icon-id'));
  assert.ok(fallbackIcons.every((el) => el.getAttribute('data-icon-source') === 'generic'), 'iconPack: null renders clean generic fallbacks');

  /** @type {import('../js/icon-pack.js').IconPack} */
  const fakePack = {
    'agent-runtime': { viewBox: '0 0 24 24', svg: '<circle cx="12" cy="12" r="8" fill="#4285f4"/>', source: 'gcp-official' },
    'apigee-edge': { viewBox: '0 0 24 24', svg: '<path d="M4 12 H20" stroke="#34a853" stroke-width="2"/>', source: 'gcp-official' },
    'apigee-api-hub': { viewBox: '0 0 24 24', svg: '<rect x="5" y="5" width="14" height="14" fill="#fbbc04"/>', source: 'gcp-official' },
    // Attempt to override a 3P/customer node must remain ignored via ALWAYS_GENERIC_IDS
    caller: { viewBox: '0 0 24 24', svg: '<circle cx="12" cy="12" r="6" fill="#ea4335"/>', source: 'gcp-official' },
    'ekm-custody': { viewBox: '0 0 24 24', svg: '<circle cx="12" cy="12" r="6" fill="#ea4335"/>', source: 'gcp-official' },
    'tools-mcp': { viewBox: '0 0 24 24', svg: '<circle cx="12" cy="12" r="6" fill="#ea4335"/>', source: 'gcp-official' },
  };
  const overlayStage = createStage(
    /** @type {any} */ ({
      select: () => {},
      highlight: () => {},
      setUi: () => {},
      setZoom: () => {},
      zoomFit: () => 1,
      zoomReset: () => {},
      change: () => {},
    }),
    { iconPack: fakePack },
  );
  const overlaySvg = overlayStage.svgEl();
  overlayStage.update({
    now: evaluate({ ...DEFAULT_INPUTS, ...publicPatch }),
    baseline: null,
    diff: null,
    history: { canUndo: false, canRedo: false, undoLabel: '', redoLabel: '' },
    isDefault: false,
    userTouched: new Set(),
    lastCoupled: [],
    ui: {
      selected: null,
      tab: 'blueprint',
      leftOpen: true,
      rightOpen: true,
      present: false,
      pane: 'picture',
      hop: null,
      skipDone: true,
      exportId: 'script',
      zoom: 1,
      appliedFixes: [],
    },
  });
  assert.equal(overlaySvg.getAttribute('viewBox'), publicViewBox, 'official icon pack preserves exact desktop viewBox');
  const overlayIcons = overlaySvg.querySelectorAll('g').filter((el) => el.getAttribute('data-icon-id'));
  const computeIcon = overlayIcons.find((el) => el.getAttribute('data-icon-id') === 'agent-runtime');
  const apigeeIcon = overlayIcons.find((el) => el.getAttribute('data-icon-id') === 'apigee-edge');
  const hubIcon = overlayIcons.find((el) => el.getAttribute('data-icon-id') === 'apigee-api-hub');
  assert.equal(computeIcon?.getAttribute('data-icon-source'), 'gcp-official');
  assert.equal(apigeeIcon?.getAttribute('data-icon-source'), 'gcp-official');
  assert.equal(hubIcon?.getAttribute('data-icon-source'), 'gcp-official');
  assert.equal(computeIcon?.querySelectorAll('.svg-glyph-official-bg').length, 1);
  assert.equal(computeIcon?.querySelectorAll('svg').length, 1);
  for (const genericId of ['caller', 'ekm-custody', 'tools-mcp']) {
    const gIcon = overlayIcons.find((el) => el.getAttribute('data-icon-id') === genericId);
    assert.equal(gIcon?.getAttribute('data-icon-source'), 'generic', `${genericId} remains generic even if pack tries to override`);
  }
});

test('v3.10 Round 2 (#499): multi-region Standby cards & Spanning bands strictly follow plan.scopes across all 8 scope rules', () => {
  setMobileMode(false, 1440);
  desktopCanvasWidth = 1440;
  desktopCanvasHeight = 900;

  /** @param {Partial<import('../js/types.js').Inputs>} patch @param {string} label */
  const checkClean = (patch, label) => {
    const res = collectMetrics({ multiRegion: 'multi', ...patch }, false);
    assert.deepEqual(res.crossings, [], `${label}: 0 crossings`);
    assert.deepEqual(res.pillCardHits, [], `${label}: 0 pill-card hits`);
    assert.deepEqual(res.pillPillHits, [], `${label}: 0 pill-pill hits`);
    assert.deepEqual(res.clipped, [], `${label}: 0 clipped text`);
    for (const node of svg.querySelectorAll('.svg-node')) {
      for (const s of node.querySelectorAll('.svg-sub')) {
        const txt = s.textContent.trim();
        assert.ok(txt.length <= 29, `${label}: subtitle > 29 chars ("${txt}")`);
      }
    }
    const { plan } = res.ev;
    // Strict invariant: NO component with needsStandbyCopy === false may ever render a Standby copy
    for (const [cid, sc] of Object.entries(plan.scopes)) {
      if (!sc.needsStandbyCopy) {
        assert.equal(
          svg.querySelector(`[data-standby-id="${cid}"]`),
          null,
          `${label}: !needsStandbyCopy (${cid}) must not render Standby card`,
        );
      }
    }
    assert.ok(!svg.textContent.includes('ext_proc'), `${label}: must not expose raw ext_proc jargon`);
    return res;
  };

  // 1 & 5 & 8: Global Secret Manager + Agent Search move to Spanning Bands; cloudrun omits Standby Identity; dest:data warns No BQ DR
  checkClean(
    { host: 'cloudrun', criticality: 'tier1', region: 'us-central1', creds: 'own', ov_secrets: 'opt1', ragMode: 'vertex-ai-search', googleData: true, mcpServers: 0 },
    'cloudrun global secrets + agent search',
  );
  assert.ok(svg.querySelector('[data-component="secret-manager"]')?.textContent.includes('Global · 99.95% SLA'));
  assert.equal(svg.querySelector('[data-standby-id="secret-manager"]'), null);
  assert.equal(svg.querySelector('[data-standby-id="rag-grounding"]'), null);
  assert.equal(svg.querySelector('[data-standby-id="identity"]'), null);
  assert.ok(svg.querySelector('[data-component="identity"]')?.textContent.includes('Global IAM SA'));
  assert.ok(svg.querySelector('[data-component="dest:data"]')?.textContent.includes('No BQ DR'));

  checkClean({ host: 'cloudrun', criticality: 'tier1', region: 'us-central1', vpcsc: true, googleData: true, mcpServers: 0 }, 'cloudrun vpcsc perimeter data');
  assert.ok(svg.querySelector('[data-component="dest:data"]')?.textContent.includes('No DR · VPC-SC'));

  // Regional Secret Manager + RAG Engine + SPIFFE Runtime Identity render mirrored Standby copies
  checkClean(
    { host: 'runtime', criticality: 'tier1', region: 'us-central1', creds: 'own', ov_secrets: 'opt2', ragMode: 'rag-engine' },
    'runtime regional secrets + rag engine',
  );
  assert.ok(svg.querySelector('[data-standby-id="secret-manager"]')?.textContent.includes('Secret Manager'));
  assert.ok(svg.querySelector('[data-standby-id="rag-grounding"]')?.textContent.includes('Vertex AI RAG Engine'));
  assert.ok(svg.querySelector('[data-standby-id="identity"]')?.textContent.includes('SPIFFE'));

  // 2: Model Armor Direct REST in US/EU -> Spanning Band 3 (no Standby Model Armor); Gateway/residency -> Primary+Standby
  checkClean(
    { host: 'cloudrun', criticality: 'tier1', region: 'us-central1', ov_guardrails: 'opt2', encryption: 'google-managed', dataResidency: false },
    'direct model armor us multi-region',
  );
  assert.equal(svg.querySelector('[data-standby-id="model-armor"]'), null);
  assert.ok(svg.querySelector('[data-component="model-armor"]')?.textContent.includes('US / EU · No SLA'));

  checkClean(
    { host: 'runtime', criticality: 'tier1', region: 'us-central1', allowPreview: true, enableGovernance: true },
    'gateway model armor + semantic gov',
  );
  assert.ok(svg.querySelector('[data-standby-id="model-armor"]')?.textContent.includes('Model Armor'));
  assert.ok(svg.querySelector('[data-standby-id="semantic-gov"]')?.textContent.includes('Semantic Governance'));

  // 3: Standby Apigee renders for apigee-proxy, apigee-checks, and me-west1 ingress
  for (const [label, patch] of /** @type {const} */ ([
    ['apigee-proxy', { host: 'runtime', region: 'us-central1', toolAccess: 'apigee-proxy', mcpServers: 2 }],
    ['apigee-checks', { host: 'runtime', region: 'us-central1', toolAccess: 'apigee-checks', mcpServers: 2 }],
    ['me-west1 proxy', { host: 'runtime', region: 'me-west1', toolAccess: 'apigee-proxy', mcpServers: 2 }],
  ])) {
    checkClean(patch, label);
    assert.equal(svg.querySelectorAll('[data-component="apigee-edge"]').length, 1, `${label}: 1 primary apigee-edge`);
    assert.ok(svg.querySelector('[data-standby-id="apigee-edge"]')?.textContent.includes('Apigee'), `${label}: Standby Apigee rendered`);
  }

  // 4: KMS/EKM moves to Primary+Standby when encrypting regional resources, stays in Spanning Band 3 when global/MR only
  checkClean({ host: 'runtime', criticality: 'tier2', region: 'us-central1', encryption: 'ekm' }, 'regional ekm');
  assert.ok(svg.querySelector('[data-standby-id="kms-ekm"]')?.textContent.includes('External Key Manager'));

  checkClean(
    { host: 'other', criticality: 'tier2', region: 'us-central1', encryption: 'cmek', ragMode: 'none', sandbox: false, mcpServers: 0, creds: 'own', ov_secrets: 'opt2' },
    'global kms on external host',
  );
  assert.equal(svg.querySelector('[data-standby-id="kms-ekm"]'), null);

  // 6: Sandbox, Sessions/Memory, Online Monitor & Cloud Logging switch between Spanning and Primary+Standby
  checkClean(
    { host: 'cloudrun', criticality: 'tier1', region: 'us-central1', memoryMode: 'memory-bank', ov_memory: 'opt2', sandbox: true, vpcsc: false, evalMode: 'offline', dataResidency: false },
    'shared memory-bank + shared sandbox + offline eval',
  );
  assert.equal(svg.querySelector('[data-standby-id="sessions"]'), null);
  assert.equal(svg.querySelector('[data-standby-id="memory-bank"]'), null);
  assert.equal(svg.querySelector('[data-standby-id="sandbox-exec"]'), null);
  assert.equal(svg.querySelector('[data-standby-id="eval-engine"]'), null);
  assert.equal(svg.querySelector('[data-standby-id="cloud-trace-log"]'), null);

  checkClean(
    { host: 'runtime', criticality: 'tier2', region: 'us-central1', memoryMode: 'memory-bank', ov_memory: 'opt2', sandbox: true, vpcsc: true, evalMode: 'online-offline', dataResidency: true, encryption: 'cmek' },
    'regional memory + vpcsc sandbox + online eval + regional logging',
  );
  assert.ok(svg.querySelector('[data-standby-id="sessions"]')?.textContent.includes('Agent Sessions'));
  assert.ok(svg.querySelector('[data-standby-id="memory-bank"]')?.textContent.includes('Memory Bank'));
  assert.ok(svg.querySelector('[data-standby-id="sandbox-exec"]')?.textContent.includes('Code Sandbox'));
  assert.ok(svg.querySelector('[data-standby-id="eval-engine"]')?.textContent.includes('Online Evaluator'));
  assert.ok(svg.querySelector('[data-standby-id="cloud-trace-log"]')?.textContent.includes('Cloud Trace & Logs'));

  // 7: Auth Manager moves to Band 3 in US/EU when mcp=0 and no residency; stays regional + Standby when coupled to regional MCP
  checkClean({ host: 'runtime', region: 'us-central1', creds: 'user', mcpServers: 0, dataResidency: false }, 'shared us auth-manager');
  assert.equal(svg.querySelector('[data-standby-id="auth-manager"]'), null);
  assert.ok(svg.querySelector('[data-component="catalog"]')?.textContent.includes('Global Registry'));

  checkClean({ host: 'runtime', region: 'us-central1', creds: 'user', mcpServers: 2, dataResidency: false }, 'regional auth-manager + catalog');
  assert.ok(svg.querySelector('[data-standby-id="auth-manager"]')?.textContent.includes('Agent Auth Manager'));
  assert.ok(svg.querySelector('[data-component="catalog"]')?.textContent.includes('Regional & Global MCP'));

  // Also ensure 3-card Band 2 with Spanner DR never clips `Spanner / Firestore DR`
  checkClean(
    { host: 'cloudrun', criticality: 'tier1', region: 'us-central1', memoryMode: 'external-dr', ragMode: 'vertex-ai-search', sandbox: true },
    '3-card Band 2 Spanner DR no clip',
  );

  // Also ensure sessions -> memory-bank with apigee-edge in Row D (me-west1 tier3 cmek) clears all Row C/D cards
  checkClean(
    { host: 'cloudrun', criticality: 'tier3', region: 'me-west1', memoryMode: 'memory-bank', ov_memory: 'opt2', encryption: 'cmek', toolAccess: 'apigee-proxy', mcpServers: 2 },
    'me-west1 tier3 cmek sessions->memory-bank avoids apigee-edge',
  );

  desktopCanvasWidth = 1200;
  desktopCanvasHeight = 800;
});

test('v3.10 (#523, #525, #528): icon-led cards, calm wires, Apigee >=99.99% gate, Auth Manager stage SSoT, BYO Vault/Memory Bank clearance, container compaction', () => {
  setMobileMode(false, 1440);
  desktopCanvasWidth = 760;
  desktopCanvasHeight = 586;

  // 1. #523 Icon-led 40px tiles, calm control wires, data-export-body-height
  const def = collectMetrics({}, false);
  assert.deepEqual(def.unwired, []);
  assert.deepEqual(def.crossings, []);
  assert.deepEqual(def.pillCardHits, []);
  assert.deepEqual(def.pillPillHits, []);
  assert.deepEqual(def.clipped, []);
  const styleText = svg.querySelector('style')?.textContent ?? '';
  assert.match(styleText, /\.svg-wire-control\s*\{[^}]*opacity:\s*0\.6/);
  assert.match(styleText, /\.svg-wire-control\s*\{[^}]*animation:\s*none/);
  const bodyH = Number(svg.getAttribute('data-export-body-height') || '0');
  const vbDef = (svg.getAttribute('viewBox') || '').split(/\s+/).map(Number);
  assert.ok(bodyH > 400 && bodyH < (vbDef[3] || 0), `data-export-body-height (${bodyH}) strips footer from viewBox (${vbDef[3]})`);
  const cmpIcon = svg.querySelector('[data-component="compute"]')?.querySelectorAll('g').find((el) => el.getAttribute('data-icon-id'));
  assert.equal(cmpIcon?.getAttribute('transform')?.includes('scale(2)'), true, 'desktop component cards use 40px icon tiles (scale 2)');

  // 2. P1-1: Apigee >=99.99% SLA strictly gated on multi-region + dual/multi/global KMS + Enterprise/Plus/PAYG
  for (const [label, patch, expect9999] of /** @type {const} */ ([
    ['tier1 multi default google-managed', { criticality: 'tier1', multiRegion: 'multi', region: 'us-central1', ov_gateway: 'opt3', mcpServers: 0, apis: 0, encryption: 'google-managed', dataResidency: false }, false],
    ['tier1 multi ekm', { criticality: 'tier1', multiRegion: 'multi', region: 'us-central1', ov_gateway: 'opt3', mcpServers: 0, apis: 0, encryption: 'ekm', dataResidency: false }, false],
    ['tier1 multi regional cmek', { criticality: 'tier1', multiRegion: 'multi', region: 'us-central1', ov_gateway: 'opt3', mcpServers: 0, apis: 0, encryption: 'cmek', dataResidency: false }, false],
    ['tier1 multi multi-region cmek', { host: 'other', criticality: 'tier1', multiRegion: 'multi', region: 'us-central1', ov_gateway: 'auto', mcpServers: 0, apis: 0, ragMode: 'none', memoryMode: 'none', sandbox: false, ov_secrets: 'opt2', encryption: 'cmek', dataResidency: false }, true],
  ])) {
    collectMetrics(patch, false);
    const apEdge = svg.querySelector('[data-component="apigee-edge"]')?.textContent ?? '';
    const apStdby = svg.querySelector('[data-standby-id="apigee-edge"]')?.textContent ?? '';
    if (expect9999) {
      assert.ok(apEdge.includes('>=99.99%'), `${label}: expected >=99.99% on Apigee Edge (${apEdge})`);
      if (apStdby) assert.ok(apStdby.includes('Apigee'), `${label}: expected Standby Apigee product chip (${apStdby})`);
    } else {
      assert.ok(!apEdge.includes('>=99.99%'), `${label}: must not overclaim >=99.99% on Apigee Edge (${apEdge})`);
      assert.ok(!apStdby.includes('>=99.99%'), `${label}: must not overclaim >=99.99% on Standby Apigee (${apStdby})`);
    }
  }

  // 3. P1-4: Auth Manager card matches plan.componentStages['auth-manager']
  const amRes = collectMetrics({ creds: 'user', region: 'europe-west1', mcpServers: 2 }, false);
  const expectedAmStage = amRes.ev.plan.componentStages?.['auth-manager'];
  const amText = svg.querySelector('[data-component="auth-manager"]')?.textContent ?? '';
  if (expectedAmStage === 'preview') assert.ok(amText.includes('Preview'), `expected Preview badge on auth-manager: ${amText}`);

  // 4. P1-2 (#528/#529): HashiCorp Vault + Memory Bank zero crossings & zero pill overlaps + container empty-area check
  for (const patch of /** @type {Partial<Inputs>[]} */ ([
    { criticality: 'tier1', multiRegion: 'single', host: 'cloudrun', region: 'us-central1', secretsStack: 'hashicorp-vault', ov_secrets: 'opt1', memoryMode: 'memory-bank', mcpServers: 2, toolAccess: 'apigee-proxy' },
    { criticality: 'tier1', multiRegion: 'single', host: 'gke', region: 'us-central1', secretsStack: 'hashicorp-vault', ov_secrets: 'opt1', memoryMode: 'memory-bank', mcpServers: 2, toolAccess: 'apigee-proxy' },
    { criticality: 'tier1', multiRegion: 'multi', host: 'runtime', region: 'us-central1', secretsStack: 'hashicorp-vault', ov_secrets: 'opt1', memoryMode: 'memory-bank', ov_memory: 'opt2', mcpServers: 2, creds: 'own' },
    { criticality: 'tier1', multiRegion: 'multi', host: 'cloudrun', region: 'europe-west1', secretsStack: 'hashicorp-vault', ov_secrets: 'opt1', memoryMode: 'memory-bank', ov_memory: 'opt2', mcpServers: 2, creds: 'none' },
  ])) {
    const res = collectMetrics(patch, false);
    assert.deepEqual(res.unwired, [], `vault+mb unwired: ${JSON.stringify(patch)}`);
    assert.deepEqual(res.crossings, [], `vault+mb crossings: ${JSON.stringify(patch)}`);
    assert.deepEqual(res.pillCardHits, [], `vault+mb pill-card hits: ${JSON.stringify(patch)}`);
    assert.deepEqual(res.pillPillHits, [], `vault+mb pill-pill hits: ${JSON.stringify(patch)}`);
    assert.deepEqual(res.clipped, [], `vault+mb clipped: ${JSON.stringify(patch)}`);

    const nodes = svg.querySelectorAll('.svg-node').map((n) => {
      const r = n.querySelector('.svg-box, .svg-mirror-box');
      return r ? { x: num(r, 'x'), y: num(r, 'y'), w: num(r, 'width'), h: num(r, 'height') } : null;
    }).filter((x) => x !== null);
    for (const cRect of [...svg.querySelectorAll('.svg-project-zone'), ...svg.querySelectorAll('.svg-standby-zone'), ...svg.querySelectorAll('.svg-ext-zone')]) {
      const cx = num(cRect, 'x');
      const cy = num(cRect, 'y');
      const cw = num(cRect, 'width');
      const ch = num(cRect, 'height');
      if (cw <= 0 || ch <= 0) continue;
      const inside = nodes.filter((n) => n.x >= cx && n.y >= cy && n.x + n.w <= cx + cw && n.y + n.h <= cy + ch);
      if (inside.length > 1) {
        const used = inside.reduce((acc, n) => acc + n.w * n.h, 0);
        const emptyRatio = 1 - used / (cw * ch);
        assert.ok(emptyRatio <= 0.35, `container (${cx},${cy},${cw}x${ch}) emptyRatio=${emptyRatio.toFixed(3)} > 0.35 for ${JSON.stringify(patch)}`);
      }
    }
  }

  desktopCanvasWidth = 1200;
  desktopCanvasHeight = 800;
});

test('v3.11 (#554, #559): full topology matrix maintains naturalWidth<=1240, minShaft>=28, badgeOnBorder=0, and 0 crossings/clipping', () => {
  desktopCanvasWidth = 1200;
  desktopCanvasHeight = 760;
  let globalMinShaft = Infinity;
  for (const ex of EXAMPLES) {
    const res = collectMetrics(ex.inputs, false);
    if (res.minShaft < globalMinShaft) globalMinShaft = res.minShaft;
    assert.ok(res.naturalWidth <= 1240, `ex:${ex.id} naturalWidth=${res.naturalWidth} > 1240`);
    assert.deepEqual(res.shortShafts, [], `ex:${ex.id} shortShafts=${res.shortShafts.join('; ')}`);
    assert.deepEqual(res.badgeHits, [], `ex:${ex.id} badgeHits=${res.badgeHits.join('; ')}`);
    assert.deepEqual(res.crossings, [], `ex:${ex.id} crossings=${res.crossings.join('; ')}`);
    assert.deepEqual(res.clipped, [], `ex:${ex.id} clipped=${res.clipped.join('; ')}`);
  }
  for (const host of /** @type {const} */ (['runtime', 'cloudrun', 'gke', 'other'])) {
    for (const mr of /** @type {const} */ (['single', 'multi'])) {
      for (const crit of /** @type {const} */ (['tier1', 'tier2', 'tier3'])) {
        for (const enc of /** @type {const} */ (['google-managed', 'ekm'])) {
          for (const toolAccess of /** @type {const} */ (['open', 'apigee-proxy', 'apigee-checks'])) {
            for (const creds of /** @type {const} */ (['none', 'user'])) {
              const patch = /** @type {Partial<Inputs>} */ ({
                host,
                multiRegion: mr,
                criticality: crit,
                encryption: enc,
                toolAccess,
                creds,
                framework: 'langgraph',
                memoryMode: crit === 'tier1' ? 'memory-bank' : 'sessions',
                mcpServers: crit === 'tier3' ? 0 : 2,
                evalMode: crit === 'tier1' ? 'online-offline' : 'offline',
                sandbox: crit !== 'tier3',
              });
              const res = collectMetrics(patch, false);
              if (res.minShaft < globalMinShaft) globalMinShaft = res.minShaft;
              assert.ok(res.naturalWidth <= 1240, `${host}/${mr}/${crit}/${enc}/${toolAccess}/${creds} naturalWidth=${res.naturalWidth} > 1240`);
              assert.deepEqual(res.shortShafts, [], `${host}/${mr}/${crit}/${enc}/${toolAccess}/${creds} shortShafts=${res.shortShafts.join('; ')}`);
              assert.deepEqual(res.badgeHits, [], `${host}/${mr}/${crit}/${enc}/${toolAccess}/${creds} badgeHits=${res.badgeHits.join('; ')}`);
              assert.deepEqual(res.crossings, [], `${host}/${mr}/${crit}/${enc}/${toolAccess}/${creds} crossings=${res.crossings.join('; ')}`);
              assert.deepEqual(res.clipped, [], `${host}/${mr}/${crit}/${enc}/${toolAccess}/${creds} clipped=${res.clipped.join('; ')}`);
            }
          }
        }
      }
    }
  }
  assert.ok(globalMinShaft >= 28, `measured globalMinShaft=${globalMinShaft} < 28`);
});

test('#571 SSoT sweep: MR cardFacts subtitles stay semantic (<= 22 chars, never mid-word chopped), bands reflect activeComponents, and Zone 3 model labels follow residency/preview/blocked', () => {
  /** @type {Partial<Inputs>[]} */
  const profiles = [
    { host: 'cloudrun', multiRegion: 'multi', criticality: 'tier1', region: 'us-central1', dataResidency: false, encryption: 'ekm', ragMode: 'vertex-ai-search', creds: 'own' },
    { host: 'gke', multiRegion: 'multi', criticality: 'tier2', region: 'europe-west1', dataResidency: true, encryption: 'cmek', ragMode: 'rag-engine', creds: 'user' },
    { host: 'runtime', multiRegion: 'multi', criticality: 'tier1', region: 'asia-east2', modelMode: 'gemini-global', dataResidency: true, allowPreview: true, encryption: 'google-managed', ragMode: 'byo-vector-external', creds: 'own' },
    { host: 'cloudrun', multiRegion: 'multi', criticality: 'tier3', region: 'us-central1', dataResidency: false, modelMode: 'model-garden-3p', encryption: 'google-managed', ragMode: 'none' },
  ];

  for (const patch of profiles) {
    const res = collectMetrics(patch, false);
    const { plan } = evaluate({ ...DEFAULT_INPUTS, ...patch });

    // Every rendered multi-region card subtitle that reads from cardFacts uses shortSub cleanly without raw truncation
    for (const [cid, fact] of Object.entries(plan.cardFacts)) {
      const node = svg.querySelector(`.svg-node[data-component="${cid}"]`);
      if (!node || !fact?.shortSub) continue;
      const subText = node.querySelectorAll('.svg-sub').map((s) => s.textContent).join(' ');
      if (!subText) continue;
      assert.ok(subText.length <= 22, `${cid}: rendered MR sub "${subText}" exceeds 22 chars`);
      assert.equal(subText, fact.shortSub, `${cid}: rendered MR sub "${subText}" drifted from SSoT shortSub "${fact.shortSub}"`);
    }

    // Zone 3 model-endpoint renders SSoT residency / regional / blocked / preview labels
    const modelEl = svg.querySelector('[data-component="model-endpoint"]');
    if (modelEl) {
      const txt = modelEl.textContent;
      if (patch.modelMode === 'gemini-global' && patch.dataResidency) {
        assert.ok(txt.includes('Blocked'), `gemini-global + residency expected Blocked marker, got ${txt}`);
      } else if (patch.dataResidency) {
        assert.ok(txt.includes('Gemini Regional') && txt.includes('Resident'), `dataResidency=true expected Gemini Regional Resident, got ${txt}`);
      } else if (patch.modelMode === 'model-garden-3p') {
        assert.ok(txt.includes('Claude') || txt.includes('Model Garden'), `modelMode=model-garden-3p expected MaaS/Claude label, got ${txt}`);
      } else {
        assert.ok(txt.includes('Gemini Regional'), `default non-residency expected Gemini Regional, got ${txt}`);
      }
    }

    assert.deepEqual(res.clipped, [], `unexpected clipped text on profile ${JSON.stringify(patch)}: ${res.clipped}`);
  }
});

test('#574 Focus diagram button and F shortcut toggle both side panels cleanly and ignore text inputs', () => {
  /** @type {Partial<import('../js/types.js').UiState>[]} */
  const uiUpdates = [];
  const recActions = /** @type {any} */ (
    new Proxy(
      {
        setUi: (/** @type {Partial<import('../js/types.js').UiState>} */ patch) => uiUpdates.push(patch),
        zoomFit: () => {},
      },
      { get: (target, prop) => (prop in target ? target[prop] : () => {}) },
    )
  );
  const focusStage = createStage(recActions);
  const stageEl = /** @type {FakeNode} */ (/** @type {unknown} */ (focusStage.el));
  stageEl.isConnected = true;
  const focusBtn = stageEl.querySelector('.zoom-focus-btn');
  assert.ok(focusBtn, 'expected .zoom-focus-btn inside stage toolbar');
  assert.equal(focusBtn.textContent, 'Focus diagram');
  assert.equal(focusBtn.getAttribute('aria-pressed'), 'false');

  const ev = evaluate({ ...DEFAULT_INPUTS });
  const makeState = (/** @type {boolean} */ leftOpen, /** @type {boolean} */ rightOpen) => ({
    now: ev,
    baseline: null,
    diff: null,
    history: { canUndo: false, canRedo: false, undoLabel: '', redoLabel: '' },
    isDefault: true,
    ui: {
      view: 'architecture',
      hop: null,
      selected: null,
      hovered: null,
      rightTab: 'inspect',
      drawerOpen: false,
      theme: 'light',
      leftOpen,
      rightOpen,
    },
  });

  focusStage.update(/** @type {any} */ (makeState(true, true)));
  focusBtn.dispatchEvent('click');
  assert.deepEqual(uiUpdates.at(-1), { leftOpen: false, rightOpen: false });

  focusStage.update(/** @type {any} */ (makeState(false, false)));
  assert.equal(focusBtn.textContent, 'Exit focus');
  assert.equal(focusBtn.getAttribute('aria-pressed'), 'true');

  // Typing 'f' inside an input must not toggle focus mode
  const fakeInput = new FakeNode('input');
  /** @type {any} */ (document).dispatchEvent('keydown', { key: 'f', target: fakeInput });
  assert.equal(uiUpdates.length, 1, 'keydown F inside input should not toggle focus mode');

  // Pressing 'f' outside inputs restores side panels
  /** @type {any} */ (document).dispatchEvent('keydown', { key: 'f', target: new FakeNode('div') });
  assert.deepEqual(uiUpdates.at(-1), { leftOpen: true, rightOpen: true });
});

test('#652/#654 P1-1, F-1 & P2-1: zero strict-prefix kickers or cryptic abbreviations, unavailable scope parity, and dest:a2a Preview badge', () => {
  setMobileMode(false, 1440);
  desktopCanvasWidth = 1200;
  desktopCanvasHeight = 800;

  // P1-1: Never slice kickers or emit cryptic abbreviations across badge-narrowed & blocked states
  const FORBIDDEN_ABBRS = new Set(['GW', 'VecDB', 'Log Sink', 'Sem. Gov', 'Ext. EKM', 'Egress GW', 'Ingress GW', 'Apigee GW', 'Multi-Cluster GW']);
  const BADGE_PROFILES = /** @type {Partial<Inputs>[]} */ ([
    { host: 'other', criticality: 'tier1', multiRegion: 'multi', region: 'us-central1', idpStack: 'byo-idp', encryption: 'ekm', vpcsc: true, toolAccess: 'apigee-proxy', mcpServers: 2, otherAgents: 1, siemStack: 'cloud-native', ragMode: 'byo-vector', authzModel: 'hitl-policy', actions: 'write' },
    { host: 'gke', criticality: 'tier1', multiRegion: 'multi', region: 'asia-southeast2', dataResidency: true, ragMode: 'rag-engine', ov_guardrails: 'opt2', allowPreview: false, siemStack: 'cloud-native', sandbox: true, creds: 'user', mcpServers: 1 },
    { host: 'runtime', callers: 'ge', otherAgents: 1, multiRegion: 'multi', criticality: 'tier2', region: 'us-central1', allowPreview: true, ov_gateway: 'opt2', ov_secrets: 'opt2', evalMode: 'online-offline' },
    { host: 'cloudrun', criticality: 'tier2', multiRegion: 'single', region: 'me-west1', ragMode: 'rag-engine', siemStack: 'cloud-native', ov_guardrails: 'opt3', allowPreview: false, encryption: 'ekm', secretsStack: 'hashicorp-vault', ov_secrets: 'opt1' },
  ]);
  for (const patch of BADGE_PROFILES) {
    const res = collectMetrics(patch, false);
    assert.deepEqual(res.clipped, [], `unexpected ellipsis clipping on ${JSON.stringify(patch)}: ${res.clipped}`);
    for (const node of svg.querySelectorAll('.svg-node')) {
      if (node.getAttribute('data-standby-id')) continue;
      for (const titleEl of node.querySelectorAll('.svg-title')) {
        const txt = titleEl.textContent.trim();
        assert.ok(txt.length > 0, `empty .svg-title on ${node.getAttribute('data-component')}`);
        assert.equal(FORBIDDEN_ABBRS.has(txt), false, `cryptic abbreviation "${txt}" on ${node.getAttribute('data-component')}`);
      }
    }
  }

  // F-1: asia-southeast2 unavailable Model Armor renders Blocked + Unavailable here; guard-apigee-armor routes cross-region
  collectMetrics({ host: 'gke', criticality: 'tier1', region: 'asia-southeast2', dataResidency: true, multiRegion: 'single' }, false);
  const maUnavailable = svg.querySelector('[data-component="model-armor"]');
  assert.ok(maUnavailable, 'expected model-armor node on gke asia-southeast2');
  assert.equal(maUnavailable.classList.contains('is-unavailable'), true, 'unavailable model-armor must render .is-unavailable');
  assert.ok(maUnavailable.textContent.includes('Blocked'), `expected Blocked badge on unavailable model-armor: ${maUnavailable.textContent}`);
  assert.ok(maUnavailable.textContent.includes('Unavailable here'), `expected Unavailable here sub on model-armor: ${maUnavailable.textContent}`);
  assert.equal(maUnavailable.textContent.includes('Regional · No SLA'), false, 'unavailable model-armor must not claim Regional · No SLA');

  collectMetrics({ host: 'gke', criticality: 'tier1', region: 'asia-southeast2', dataResidency: false, ov_gateway: 'opt3', ov_guardrails: 'opt4', mcpServers: 1 }, false);
  const maCross = svg.querySelector('[data-component="model-armor"]');
  assert.ok(maCross, 'expected model-armor node for guard-apigee-armor in asia-southeast2');
  assert.equal(maCross.classList.contains('is-unavailable'), false, 'guard-apigee-armor cross-region screening must not be marked unavailable');
  assert.ok(maCross.textContent.includes('Cross-region'), `expected Cross-region subtitle on guard-apigee-armor: ${maCross.textContent}`);

  // P2-1: dest:a2a with callers:'ge' renders Preview badge and keeps full 'Agent to Agent' kicker
  collectMetrics({ host: 'runtime', callers: 'ge', otherAgents: 1, multiRegion: 'multi', criticality: 'tier2', region: 'us-central1' }, false);
  const a2aNode = svg.querySelector('[data-component="dest:a2a"]');
  assert.ok(a2aNode, 'expected dest:a2a when otherAgents > 0');
  assert.ok(a2aNode.textContent.includes('Preview'), `expected Preview badge on dest:a2a with callers:ge (${a2aNode.textContent})`);
  assert.ok(a2aNode.textContent.includes('Agent to Agent'), `expected un-chopped Agent to Agent kicker (${a2aNode.textContent})`);
});

test('#669: header title vs tag clearance, tablet unified card height, 14.2px .svg-sub, and mobile Focus hide', () => {
  // P1-1: 1-col bottom bands widen or stack scope tags onto line 2 so titles and scope tags never overlap
  for (const patch of [
    { criticality: 'tier1', multiRegion: 'multi', framework: 'langgraph', host: 'cloudrun', encryption: 'ekm' },
    { criticality: 'tier1', multiRegion: 'multi', host: 'other', idpStack: 'byo-idp', encryption: 'ekm', ragMode: 'byo-vector', siemStack: 'cloud-native' },
  ]) {
    collectMetrics(patch, false);
    const titles = svg.querySelectorAll('text').filter((t) => t.classList.contains('svg-plane-kicker') || t.classList.contains('svg-zone-title'));
    const tags = svg.querySelectorAll('.svg-scope-tag');
    for (const zt of titles) {
      const zy = num(zt, 'y');
      const zx = num(zt, 'x');
      const zw = zt.textContent.trim().length * 9.5;
      for (const st of tags) {
        if (Math.abs(zy - num(st, 'y')) >= 10) continue;
        const sw = st.textContent.trim().length * 8.0;
        const anchor = st.getAttribute('text-anchor') || 'start';
        const sx0 = anchor === 'end' ? num(st, 'x') - sw : num(st, 'x');
        const sx1 = sx0 + sw;
        assert.equal(zx + zw + 4 > sx0 && zx < sx1 + 4, false, `header title "${zt.textContent}" (${zx}..${(zx + zw).toFixed(0)}) overlaps "${st.textContent}" (${sx0.toFixed(0)}..${sx1.toFixed(0)})`);
      }
    }
  }

  // P2-1: .svg-sub is 14.2px (8.57 CSS px MR / 10.27 CSS px SR) and wraps cleanly <= 2 lines in MR
  const styleText = svg.querySelector('style')?.textContent || '';
  assert.ok(styleText.includes('.svg-sub { font: 400 14.2px'), `expected .svg-sub 14.2px, got: ${styleText.match(/\.svg-sub[^}]+/)?.[0]}`);
  for (const node of svg.querySelectorAll('.svg-node')) {
    if (node.getAttribute('data-standby-id')) continue;
    for (const sub of node.querySelectorAll('.svg-sub')) {
      const lines = sub.querySelectorAll('tspan').length || 1;
      assert.ok(lines <= 2, `MR .svg-sub wrapped beyond 2 lines on ${node.getAttribute('data-component')}: ${sub.textContent}`);
    }
  }

  // P1-2: Tablet 768px uses shared card measurement so wrapped spanner-dr / access-uap stay inside box
  setMobileMode(true, 768);
  const tabletEval = evaluate({
    ...DEFAULT_INPUTS,
    criticality: 'tier1',
    multiRegion: 'multi',
    framework: 'langgraph',
    host: 'cloudrun',
    encryption: 'ekm',
  });
  stage.update({
    now: tabletEval,
    baseline: null,
    diff: null,
    history: { canUndo: false, canRedo: false, undoLabel: '', redoLabel: '' },
    isDefault: false,
    userTouched: new Set(),
    lastCoupled: [],
    ui: { selected: null, tab: 'blueprint', leftOpen: true, rightOpen: true, present: false, pane: 'picture', hop: null, skipDone: true, exportId: 'tablet', zoom: 1, appliedFixes: [] },
  });
  const assertTabletCardFits = (cid) => {
    const node = svg.querySelector(`[data-component="${cid}"]`);
    assert.ok(node, `expected ${cid} in tablet view`);
    const box = node.querySelector('.svg-box');
    assert.ok(box, `expected box for ${cid}`);
    const bh = num(box, 'height');
    const by = num(box, 'y');
    assert.ok(bh >= 100, `expected dynamic box height >= 100 for wrapped ${cid} on 768px tablet, got ${bh}`);
    for (const t of node.querySelectorAll('text')) {
      const tspans = t.querySelectorAll('tspan');
      let ly = num(t, 'y');
      for (const ts of tspans) ly += num(ts, 'dy');
      assert.ok(ly + 3.5 <= by + bh - 1, `tablet text "${t.textContent}" overflows bottom of ${cid} (${ly + 3.5} > ${by + bh - 1})`);
    }
  };
  assertTabletCardFits('spanner-dr');
  const defTabletEval = evaluate({ ...DEFAULT_INPUTS });
  stage.update({
    now: defTabletEval,
    baseline: null,
    diff: null,
    history: { canUndo: false, canRedo: false, undoLabel: '', redoLabel: '' },
    isDefault: false,
    userTouched: new Set(),
    lastCoupled: [],
    ui: { selected: null, tab: 'blueprint', leftOpen: true, rightOpen: true, present: false, pane: 'picture', hop: null, skipDone: true, exportId: 'tablet-def', zoom: 1, appliedFixes: [] },
  });
  assertTabletCardFits('access-uap');

  // P2-2: Focus diagram button is hidden in mobile tabbed mode
  setMobileMode(true, 360);
  stage.update({
    now: tabletEval,
    baseline: null,
    diff: null,
    history: { canUndo: false, canRedo: false, undoLabel: '', redoLabel: '' },
    isDefault: false,
    userTouched: new Set(),
    lastCoupled: [],
    ui: { selected: null, tab: 'blueprint', leftOpen: true, rightOpen: true, present: false, pane: 'picture', hop: null, skipDone: true, exportId: 'mob', zoom: 1, appliedFixes: [] },
  });
  const focusBtn = stage.el.querySelector('.zoom-focus-btn');
  assert.ok(focusBtn, 'expected .zoom-focus-btn');
  assert.equal(focusBtn.hidden, true, 'Focus diagram button must be hidden in mobile view');
  setMobileMode(false, 1440);
});

test('16:9 Landscape layout toggles only in Focus/Present, defaults cleanly, and keeps exports intact', async () => {
  const { encodeInputs } = await import('../js/store.js');
  setMobileMode(false, 1440);
  const mrEval = evaluate({ ...DEFAULT_INPUTS, multiRegion: 'multi', criticality: 'tier2', dataResidency: true });
  const srEval = evaluate({ ...DEFAULT_INPUTS, multiRegion: 'single' });
  /** @param {Evaluation} ev @param {Partial<Model['ui']>} [uiPatch] */
  const updateWith = (ev, uiPatch = {}) => {
    stage.update({
      now: ev,
      baseline: null,
      diff: null,
      history: { canUndo: false, canRedo: false, undoLabel: '', redoLabel: '' },
      isDefault: false,
      userTouched: new Set(),
      lastCoupled: [],
      ui: { selected: null, tab: 'blueprint', leftOpen: true, rightOpen: true, present: false, pane: 'picture', hop: null, skipDone: true, exportId: 'land-test', zoom: 1, appliedFixes: [], ...uiPatch },
    });
  };
  /** @param {FakeNode | SVGSVGElement} svgEl */
  const vbOf = (svgEl) => {
    const parts = (svgEl.getAttribute('viewBox') || '').split(' ').map(Number);
    return { w: parts[2] || 0, h: parts[3] || 0, aspect: (parts[2] || 0) / Math.max(1, parts[3] || 1) };
  };
  const layoutGroup = stage.el.querySelector('.zoom-layout-group');
  const layoutBtns = stage.el.querySelectorAll('.zoom-layout-btn');
  const stdBtn = layoutBtns.find((b) => b.textContent === 'Standard');
  const landBtn = layoutBtns.find((b) => b.textContent === 'Landscape');
  const fitBtn = stage.el.querySelectorAll('.zoom-btn').find((b) => b.textContent === 'Fit');
  assert.ok(layoutGroup && stdBtn && landBtn && fitBtn, 'expected layout switch and Fit controls');

  // 1. Normal mode hides layout switch and renders Standard vertical diagram
  updateWith(mrEval, { leftOpen: true, rightOpen: true, present: false });
  assert.equal(layoutGroup.hidden, true, 'Layout toggle must stay hidden in normal 3-pane mode');
  const normVb = vbOf(svg);
  assert.ok(normVb.w <= 1240, `normal desktop width <= 1240, got ${normVb.w}`);

  // 2. Focus mode reveals toggle (defaulting Standard), allows Landscape + Fit, and reverts on exit
  updateWith(mrEval, { leftOpen: false, rightOpen: false, present: false });
  assert.equal(layoutGroup.hidden, false, 'Layout toggle must be visible in Focus mode');
  assert.equal(stdBtn.getAttribute('aria-pressed'), 'true', 'Focus mode defaults to Standard');
  assert.equal(landBtn.getAttribute('aria-pressed'), 'false');
  landBtn.dispatchEvent('click');
  assert.equal(landBtn.getAttribute('aria-pressed'), 'true');
  assert.equal(fitBtn.getAttribute('aria-pressed'), 'true', 'Landscape mode enables Fit zoom');
  const focusLandVb = vbOf(svg);
  assert.ok(focusLandVb.w <= 1920 && focusLandVb.h <= 1080, `Landscape fits <=1920x1080, got ${focusLandVb.w}x${focusLandVb.h}`);
  assert.ok(focusLandVb.aspect >= 1.6 && focusLandVb.aspect <= 1.9, `Landscape aspect out of [1.60,1.90]: ${focusLandVb.aspect.toFixed(3)}`);
  updateWith(mrEval, { leftOpen: true, rightOpen: false, present: false });
  assert.equal(layoutGroup.hidden, true, 'Exiting Focus hides layout toggle');
  assert.ok(vbOf(svg).w <= 1240, 'Exiting Focus restores Standard layout');

  // 3. Present mode defaults to Landscape + Fit, keeps Standard exportGraph(), and restores Standard on exit
  updateWith(mrEval, { leftOpen: false, rightOpen: false, present: true });
  assert.equal(layoutGroup.hidden, false, 'Layout toggle visible in Present mode');
  assert.equal(landBtn.getAttribute('aria-pressed'), 'true', 'Present mode defaults to Landscape');
  assert.equal(fitBtn.getAttribute('aria-pressed'), 'true', 'Present mode defaults to Fit zoom');
  const presentVb = vbOf(svg);
  assert.ok(presentVb.w <= 1920 && presentVb.h <= 1080 && presentVb.aspect >= 1.6 && presentVb.aspect <= 1.9);
  const mrTexts = svg.querySelectorAll('text').map((t) => t.textContent);
  assert.ok(mrTexts.some((t) => t.startsWith('PRIMARY · US-CENTRAL1')), 'MR Landscape labels PRIMARY · region');
  assert.ok(mrTexts.some((t) => t.startsWith('STANDBY · US-EAST1')) && mrTexts.includes('mirrors primary'), 'MR Landscape labels STANDBY · <reg> and mirrors primary');

  const graph = stage.exportGraph();
  assert.ok(graph.width <= 1240, `exportGraph() stays Standard for draw.io even in Landscape, got ${graph.width}`);
  assert.ok(vbOf(svg).aspect >= 1.6, 'Live stage remains Landscape after exportGraph()');

  updateWith(srEval, { leftOpen: true, rightOpen: true, present: false });
  assert.ok(vbOf(svg).w <= 1240, 'Exiting Present restores Standard layout');

  // 4. Offscreen landscapeSvgEl() renders 16:9 SR/MR diagrams without mutating Standard live stage
  const srOff = stage.landscapeSvgEl();
  const srOffVb = vbOf(srOff);
  assert.ok(srOffVb.w <= 1920 && srOffVb.h <= 1080 && srOffVb.aspect >= 1.6 && srOffVb.aspect <= 1.9);
  const srOffTexts = /** @type {FakeNode} */ (/** @type {unknown} */ (srOff)).querySelectorAll('text').map((t) => t.textContent);
  assert.ok(srOffTexts.some((t) => t.startsWith('REGION · US-CENTRAL1')), 'SR Landscape labels REGION · <REG>');
  assert.ok(vbOf(svg).w <= 1240, 'landscapeSvgEl() does not mutate live Standard SVG');

  // 5. Layout toggle is session-context-only (not persisted into URL share hash)
  assert.equal(encodeInputs(DEFAULT_INPUTS).includes('layout'), false, 'URL hash must not persist layout state');
});
