// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir, homedir } from 'node:os';
import { inflateRawSync } from 'node:zlib';

import { DEFAULT_INPUTS } from '../js/fields.js';
import { EXAMPLES } from '../js/examples.js';
import { evaluate } from '../js/model.js';
import { extractDiagramGraph, toDrawio, toDendrite, drawioOpenUrl, dendriteOpenUrl } from '../js/diagram-interop.js';

/**
 * @typedef {import('../js/types.js').Inputs} Inputs
 * @typedef {import('../js/types.js').Model} Model
 */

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
  addEventListener() {}
  focus() {}
  closest() {
    return null;
  }
  getBoundingClientRect() {
    return { width: 1280, height: 860, left: 0, top: 0, right: 1280, bottom: 860 };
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
    for (const item of this.querySelectorAll(selector)) return item;
    return null;
  }
}

// Wrap FakeNode.querySelectorAll output in a non-Array NodeList-compatible object so tests
// catch accidental `.map`/`.find`/`.includes` calls on real DOM `NodeList` returns.
const origQueryAll = FakeNode.prototype.querySelectorAll;
FakeNode.prototype.querySelectorAll = function (selector) {
  const arr = origQueryAll.call(this, selector);
  /** @type {any} */
  const nodeList = {
    length: arr.length,
    item: (/** @type {number} */ i) => arr[i] ?? null,
    forEach: (/** @type {(v: any, i: number) => void} */ fn) => arr.forEach(fn),
    [Symbol.iterator]: () => arr[Symbol.iterator](),
  };
  for (let i = 0; i < arr.length; i++) nodeList[i] = arr[i];
  return nodeList;
};

/** @type {any} */ (globalThis).Node = FakeNode;
/** @type {any} */ (globalThis).Element = FakeNode;
/** @type {any} */ (globalThis).document = {
  createElement: (/** @type {string} */ t) => new FakeNode(t),
  createElementNS: (/** @type {string} */ ns, /** @type {string} */ t) => new FakeNode(t, ns),
};
/** @type {any} */ (globalThis).window = {
  matchMedia: () => ({
    matches: false,
    addEventListener: () => {},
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

/** @param {Partial<Inputs>} patch */
function renderPlanSvg(patch) {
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
      drawerTab: 'explain',
      hop: null,
      compareOpen: false,
      commandsOpen: false,
      importOpen: false,
      glossaryOpen: false,
    },
  };
  stage.update(model);
  return svg;
}

/**
 * Strict lightweight XML well-formedness & mxGraph parser for tests (zero dependencies).
 * @param {string} xml
 */
function parseAndValidateXml(xml) {
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n?/);
  assert.ok(!xml.includes('<image '), 'draw.io output must not embed an image of the diagram');
  const body = xml.replace(/^<\?xml[^?]*\?>\s*/, '');
  /** @type {string[]} */
  const stack = [];
  /** @type {{ id: string, parent?: string, source?: string, target?: string, vertex?: string, edge?: string, value?: string, style?: string }[]} */
  const mxCells = [];

  const tagRe = /<(\/?)([A-Za-z_][\w:-]*)((?:\s+[A-Za-z_][\w:-]*="[^"]*")*)\s*(\/?)>/g;
  const attrRe = /([A-Za-z_][\w:-]*)="([^"]*)"/g;
  let lastIdx = 0;
  let m;
  while ((m = tagRe.exec(body)) !== null) {
    const between = body.slice(lastIdx, m.index);
    assert.ok(!between.includes('<') && !between.includes('>'), `Stray bracket in XML text: ${between}`);
    const bareAmp = between.replace(/&(amp|lt|gt|quot|apos|#39|#\d+|#x[0-9a-fA-F]+);/g, '');
    assert.ok(!bareAmp.includes('&'), `Unescaped ampersand in XML text: ${between}`);
    lastIdx = tagRe.lastIndex;

    const [, isClose, name, attrStr, selfClose] = m;
    /** @type {Record<string, string>} */
    const attrs = {};
    let am;
    attrRe.lastIndex = 0;
    while ((am = attrRe.exec(attrStr)) !== null) {
      const [, ak, av] = am;
      const unescapedCheck = av.replace(/&(amp|lt|gt|quot|apos|#39|#\d+|#x[0-9a-fA-F]+);/g, '');
      assert.ok(!unescapedCheck.includes('<') && !unescapedCheck.includes('>') && !unescapedCheck.includes('&'), `Unescaped XML char in ${ak}="${av}"`);
      attrs[ak] = av;
    }

    if (isClose) {
      const top = stack.pop();
      assert.equal(top, name, `Mismatched XML closing tag </${name}> (expected </${top}>)`);
    } else {
      if (!selfClose) stack.push(name);
      if (name === 'mxCell') {
        mxCells.push(/** @type {any} */ (attrs));
      }
    }
  }
  assert.equal(stack.length, 0, `Unclosed XML tags: ${stack.join(', ')}`);
  const tail = body.slice(lastIdx).trim();
  assert.equal(tail, '', `Trailing non-XML content: ${tail}`);

  const ids = mxCells.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length, 'Every mxCell id must be unique');

  const idSet = new Set(ids);
  for (const c of mxCells) {
    if (c.id !== '0') {
      assert.ok(c.parent && idSet.has(c.parent), `mxCell ${c.id} has unresolved parent ${c.parent}`);
    }
    if (c.edge === '1') {
      assert.ok(c.source && idSet.has(c.source), `Edge ${c.id} has unresolved source ${c.source}`);
      assert.ok(c.target && idSet.has(c.target), `Edge ${c.id} has unresolved target ${c.target}`);
      assert.notEqual(c.source, c.target, `Edge ${c.id} must not be a self-loop`);
    }
  }

  return { mxCells };
}

const VALIDATOR_SCRIPT = join(homedir(), '.gemini/config/plugins/dendrite/skills/dendrite/scripts/render_dendrite.mjs');
const HAS_VALIDATOR = existsSync(VALIDATOR_SCRIPT);

/** @type {readonly { name: string, patch: Partial<Inputs> }[]} */
const CASES = [
  ...EXAMPLES.map((ex) => ({ name: `archetype:${ex.id}`, patch: ex.patch })),
  {
    name: 'multi-region-runtime-ekm-obo',
    patch: {
      criticality: 'tier1',
      multiRegion: 'multi',
      callers: 'ge',
      ragMode: 'vertex-ai-search',
      creds: 'user',
      encryption: 'ekm',
      authzModel: 'user-obo',
    },
  },
  {
    name: 'outside-gcp-single-region-apigee',
    patch: {
      criticality: 'tier2',
      host: 'other',
      framework: 'crewai',
      modelMode: 'external-llm',
      externalApis: 1,
      creds: 'user',
      authzModel: 'user-obo',
      idpStack: 'byo-idp',
    },
  },
  {
    name: 'tool-access-apigee-proxy-single',
    patch: {
      toolAccess: 'apigee-proxy',
      apis: 1,
      mcpServers: 1,
    },
  },
  {
    name: 'tool-access-apigee-proxy-multi',
    patch: {
      toolAccess: 'apigee-proxy',
      multiRegion: 'multi',
      criticality: 'tier1',
      apis: 1,
      mcpServers: 1,
      authzModel: 'user-obo',
      creds: 'user',
    },
  },
  {
    name: 'tool-access-apigee-checks-single',
    patch: {
      toolAccess: 'apigee-checks',
      apis: 1,
      mcpServers: 1,
    },
  },
  {
    name: 'tool-access-apigee-checks-multi',
    patch: {
      toolAccess: 'apigee-checks',
      multiRegion: 'multi',
      criticality: 'tier1',
      apis: 1,
      mcpServers: 1,
    },
  },
];

for (const tc of CASES) {
  test(`diagram-interop draw.io + Dendrite valid for ${tc.name}`, () => {
    const renderedSvg = renderPlanSvg(tc.patch);
    const renderedCards = Array.from(renderedSvg.querySelectorAll('.svg-node')).filter((g) =>
      Array.from(g.querySelectorAll('rect')).some((r) => r.classList.contains('svg-box') || r.classList.contains('svg-mirror-box')),
    );
    const renderedWires = Array.from(renderedSvg.querySelectorAll('.svg-wire-group'));

    const graph = extractDiagramGraph(renderedSvg);
    assert.equal(graph.nodes.length, renderedCards.length, `${tc.name}: node count must match rendered SVG cards`);
    assert.equal(graph.edges.length, renderedWires.length, `${tc.name}: edge count must match rendered SVG wires`);

    // 1. draw.io XML invariants
    const xml = toDrawio(renderedSvg);
    const { mxCells } = parseAndValidateXml(xml);
    const vertexCells = mxCells.filter((c) => c.vertex === '1');
    const edgeCells = mxCells.filter((c) => c.edge === '1');
    assert.equal(
      vertexCells.length,
      graph.containers.length + graph.nodes.length,
      `${tc.name}: every container and card appears exactly once`,
    );
    assert.equal(edgeCells.length, renderedWires.length, `${tc.name}: every rendered wire appears exactly once`);

    for (const c of graph.containers) {
      assert.ok(vertexCells.some((v) => v.id === c.id), `Missing container vertex ${c.id}`);
    }
    for (const n of graph.nodes) {
      const v = vertexCells.find((cell) => cell.id === n.id);
      assert.ok(v, `Missing card vertex ${n.id}`);
      if (n.parentId) assert.equal(v.parent, n.parentId, `Card ${n.id} parent mismatch`);
      if (n.state === 'unavailable') assert.match(v.style ?? '', /strokeColor=#d93025/);
      if (n.state === 'byo') assert.match(v.style ?? '', /strokeColor=#f29900/);
      if (n.state === 'defer') assert.match(v.style ?? '', /dashed=1/);
    }
    for (const e of graph.edges) {
      const ec = edgeCells.find((cell) => cell.id === e.id);
      assert.ok(ec, `Missing edge ${e.id}`);
      assert.equal(ec.source, e.source);
      assert.equal(ec.target, e.target);
      if (e.kind === 'flow') assert.match(ec.style ?? '', /dashed=0/);
      else assert.match(ec.style ?? '', /dashed=1/);
      assert.match(ec.style ?? '', /labelBackgroundColor=#ffffff/);
      assert.match(ec.style ?? '', /labelBorderColor=none/);
      const edgeBlockMatch = xml.match(new RegExp(`<mxCell id="${e.id}"[^>]*>([\\s\\S]*?)</mxCell>`));
      assert.ok(edgeBlockMatch, `Missing mxCell block for ${e.id}`);
      const geomAttrMatch = edgeBlockMatch[1].match(/<mxGeometry([^>]*)(?:\/>|>)/);
      assert.ok(geomAttrMatch, `Missing mxGeometry for ${e.id}`);
      const xAttr = geomAttrMatch[1].match(/\bx="([^"]+)"/);
      if (xAttr) {
        const xv = Number(xAttr[1]);
        assert.ok(Number.isFinite(xv) && xv >= -1 && xv <= 1, `${tc.name} ${e.id} x out of [-1,1]: ${xAttr[1]}`);
      }
      const offMatch = edgeBlockMatch[1].match(/<mxPoint\s+x="([^"]+)"\s+y="([^"]+)"\s+as="offset"\s*\/>/);
      if (offMatch) {
        assert.ok(Number.isFinite(Number(offMatch[1])) && Number.isFinite(Number(offMatch[2])), `${tc.name} ${e.id} offset must be finite`);
      }
    }

    // 2. Dendrite DSL invariants
    const dsl = toDendrite(renderedSvg);
    assert.match(dsl, /Zone @GoogleCloudRoot/);
    assert.doesNotMatch(dsl, /GcpCompute|GcpCloudRun|GcpStorage|GcpDatabase|GcpLock/);

    // Verify no undeclared node refs or self-edges in Dendrite edge lines
    const declNodes = new Set(Array.from(dsl.matchAll(/\[([A-Za-z0-9_]+):/g), (m) => m[1]));
    const dslEdges = Array.from(dsl.matchAll(/^\[([A-Za-z0-9_]+)\]\s+(?:-->|-\.->|<->)\s+\[([A-Za-z0-9_]+)\]/gm));
    assert.equal(dslEdges.length, graph.edges.length, `${tc.name}: Dendrite edge count must match graph`);
    for (const [, src, dst] of dslEdges) {
      assert.ok(declNodes.has(src), `Dendrite edge source not declared: ${src}`);
      assert.ok(declNodes.has(dst), `Dendrite edge target not declared: ${dst}`);
      assert.notEqual(src, dst, `Dendrite self-edge detected: ${src}`);
    }

    // 3. Official Dendrite skill validator (`--inspect`) when installed
    if (HAS_VALIDATOR) {
      const scratchDir = join(tmpdir(), 'agent-blueprint-interop-test');
      mkdirSync(scratchDir, { recursive: true });
      const dslFile = join(scratchDir, `${tc.name.replace(/[^a-z0-9_-]+/gi, '_')}.dendrite`);
      writeFileSync(dslFile, dsl, 'utf-8');
      const res = spawnSync(process.execPath, [VALIDATOR_SCRIPT, '--inspect', '--input', dslFile], {
        encoding: 'utf-8',
        env: { ...process.env, DENDRITE_NO_AUTO_BOOTSTRAP: '1', DENDRITE_NO_UPDATE_CHECK: '1' },
      });
      assert.equal(res.status, 0, `Dendrite validator failed for ${tc.name}: ${res.stderr}\n${res.stdout}`);
    }
  });
}

test('draw.io and Dendrite safely escape XML/DSL special characters in project and agent names', () => {
  const renderedSvg = renderPlanSvg({
    project: 'acme-<&">proj',
    agent: 'bot-<&">one',
  });
  // Inject literal special chars onto header meta and a node label so escaping is exercised
  // even when field sanitization strips `<&">` from user input.
  const metaEl = renderedSvg.querySelector('.svg-gcp-header-meta');
  if (metaEl) metaEl.textContent = 'Project: acme-<&">proj · us-central1';

  const graph = extractDiagramGraph(renderedSvg);
  const firstNode = graph.nodes[0];
  assert.ok(firstNode);
  firstNode.subtitle = 'Agent bot-<&">one';
  const firstEdge = graph.edges[0];
  assert.ok(firstEdge);
  firstEdge.label = 'Token <&">';

  const xml = toDrawio(graph);
  parseAndValidateXml(xml);
  assert.ok(xml.includes('&amp;lt;&amp;amp;&quot;&amp;gt;') || xml.includes('&amp;lt;&amp;amp;&amp;quot;&amp;gt;'));
  assert.ok(xml.includes('Token &lt;&amp;&quot;&gt;'));

  const dsl = toDendrite(graph);
  assert.match(dsl, /Zone @GoogleCloudRoot/);
  assert.ok(dsl.includes('acme-<&\\">proj'));
  assert.ok(dsl.includes('bot-<&\\">one'));
  assert.ok(dsl.includes('Token <&\\">'));
});

/**
 * Asserts every labeled draw.io edge in `renderedSvg` clears all cards, container borders, and sibling labels.
 * @param {FakeNode} renderedSvg
 * @param {string} caseLabel
 */
function assertDrawioLabelsClear(renderedSvg, caseLabel) {
  const graph = extractDiagramGraph(renderedSvg);
  const xml = toDrawio(renderedSvg);
  parseAndValidateXml(xml);

  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  const borderStrips = graph.containers.flatMap((c) => [
    { x: c.x - 1, y: c.y, width: 2, height: c.height },
    { x: c.x + c.width - 1, y: c.y, width: 2, height: c.height },
    { x: c.x, y: c.y - 1, width: c.width, height: 2 },
    { x: c.x, y: c.y + c.height - 1, width: c.width, height: 2 },
  ]);
  /** @param {{ x: number, y: number, width: number, height: number }} a @param {{ x: number, y: number, width: number, height: number }} b */
  const overlaps = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

  /** @type {{ id: string, label: string, x: number, y: number, width: number, height: number }[]} */
  const placed = [];
  for (const e of graph.edges) {
    const fullLabel = [e.step ? `[${e.step}]` : '', e.label].filter(Boolean).join(' ');
    if (!fullLabel) continue;
    const block = xml.match(new RegExp(`<mxCell id="${e.id}"[^>]*>([\\s\\S]*?)</mxCell>`));
    assert.ok(block, `${caseLabel}: Missing XML block for ${e.id}`);
    const geomAttr = block[1].match(/<mxGeometry([^>]*)(?:\/>|>)/)?.[1] ?? '';
    const xNum = Number(geomAttr.match(/\bx="([^"]+)"/)?.[1] ?? '0');
    const offM = block[1].match(/<mxPoint\s+x="([^"]+)"\s+y="([^"]+)"\s+as="offset"\s*\/>/);
    const ox = offM ? Number(offM[1]) : 0;
    const oy = offM ? Number(offM[2]) : 0;
    const src = nodeMap.get(e.source);
    const dst = nodeMap.get(e.target);
    assert.ok(src && dst);

    const interior = Array.from(block[1].matchAll(/<mxPoint\s+x="([^"]+)"\s+y="([^"]+)"\s*\/>/g)).map((m) => [
      Number(m[1]),
      Number(m[2]),
    ]);
    /** @param {{ x: number, y: number, width: number, height: number }} n @param {number[]} to */
    const perim = (n, to) => {
      const cx = n.x + n.width / 2;
      const cy = n.y + n.height / 2;
      const tx = to[0] ?? cx;
      const ty = to[1] ?? cy;
      if (tx >= n.x - 12 && tx <= n.x + n.width + 12) {
        return [Math.max(n.x, Math.min(n.x + n.width, tx)), ty < cy ? n.y : n.y + n.height];
      }
      if (ty >= n.y - 12 && ty <= n.y + n.height + 12) {
        return [tx < cx ? n.x : n.x + n.width, Math.max(n.y, Math.min(n.y + n.height, ty))];
      }
      return Math.abs(tx - cx) * n.height >= Math.abs(ty - cy) * n.width
        ? [tx >= cx ? n.x + n.width : n.x, cy]
        : [cx, ty >= cy ? n.y + n.height : n.y];
    };
    const poly =
      interior.length > 0
        ? [perim(src, interior[0] ?? [0, 0]), ...interior, perim(dst, interior[interior.length - 1] ?? [0, 0])]
        : [perim(src, [dst.x + dst.width / 2, dst.y + dst.height / 2]), perim(dst, [src.x + src.width / 2, src.y + src.height / 2])];
    let total = 0;
    const segs = [];
    for (let i = 0; i < poly.length - 1; i++) {
      const p0 = poly[i] ?? [0, 0];
      const p1 = poly[i + 1] ?? [0, 0];
      const len = Math.hypot((p1[0] ?? 0) - (p0[0] ?? 0), (p1[1] ?? 0) - (p0[1] ?? 0));
      segs.push({ p0, p1, len });
      total += len;
    }
    const targetDist = ((xNum + 1) / 2) * total;
    let acc = 0;
    let ax = poly[0]?.[0] ?? 0;
    let ay = poly[0]?.[1] ?? 0;
    for (const seg of segs) {
      if (acc + seg.len >= targetDist || seg === segs[segs.length - 1]) {
        const f = seg.len > 0 ? Math.max(0, Math.min(1, (targetDist - acc) / seg.len)) : 0;
        ax = (seg.p0[0] ?? 0) + ((seg.p1[0] ?? 0) - (seg.p0[0] ?? 0)) * f;
        ay = (seg.p0[1] ?? 0) + ((seg.p1[1] ?? 0) - (seg.p0[1] ?? 0)) * f;
        break;
      }
      acc += seg.len;
    }
    const lw = Math.max(22, Math.round(fullLabel.length * 4.8 + 4));
    const lh = 14;
    const box = { id: e.id, label: fullLabel, x: ax + ox - lw / 2, y: ay + oy - lh / 2, width: lw, height: lh };

    for (const n of graph.nodes) {
      assert.ok(!overlaps(box, n), `${caseLabel}: Edge ${e.id} ("${fullLabel}") overlaps card ${n.id}: ${JSON.stringify({ box, n, xNum, ox, oy, poly })}`);
    }
    for (const b of borderStrips) {
      if (overlaps(box, b)) {
        // Only allow crossing a vertical border when two facing borders pinch a gap narrower than the label itself.
        const isVertPinch =
          b.width === 2 &&
          borderStrips.some(
            (other) =>
              other !== b &&
              other.width === 2 &&
              other.y < b.y + b.height &&
              other.y + other.height > b.y &&
              Math.abs(other.x - b.x) > 4 &&
              Math.abs(other.x - b.x) < box.width + 6,
          );
        assert.ok(isVertPinch, `${caseLabel}: Edge ${e.id} ("${fullLabel}") crosses container border: ${JSON.stringify({ box, b, xNum, ox, oy, poly })}`);
      }
    }
    for (const prev of placed) {
      assert.ok(!overlaps(box, prev), `${caseLabel}: Edge ${e.id} ("${fullLabel}") overlaps sibling ${prev.id} ("${prev.label}")`);
    }
    placed.push(box);
  }
}

test('multi-region draw.io edges target standby cards cleanly and clear borders/cards/siblings', () => {
  const renderedSvg = renderPlanSvg({
    criticality: 'tier1',
    multiRegion: 'multi',
    callers: 'ge',
    ragMode: 'vertex-ai-search',
    creds: 'user',
    encryption: 'ekm',
    authzModel: 'user-obo',
  });
  const graph = extractDiagramGraph(renderedSvg);
  const byLabel = (/** @type {string} */ label) => graph.edges.find((e) => e.label === label);
  const iacSync = byLabel('IaC Sync');
  assert.ok(iacSync, 'IaC Sync edge missing');
  assert.equal(iacSync.source, 'identity');
  assert.equal(iacSync.target, 'compute-2');

  const mirroredUap = byLabel('Mirrored UAP');
  assert.ok(mirroredUap, 'Mirrored UAP edge missing');
  assert.equal(mirroredUap.source, 'access-uap');
  assert.equal(mirroredUap.target, 'gateway-out-2');

  const globalUap = byLabel('Global UAP');
  assert.ok(globalUap, 'Global UAP edge missing');
  assert.equal(globalUap.source, 'access-uap');
  assert.equal(globalUap.target, 'gateway-out');

  const authBind = byLabel('Auth Bind');
  assert.ok(authBind, 'Auth Bind edge missing');
  assert.equal(authBind.source, 'auth-manager');
  assert.equal(authBind.target, 'catalog');

  assertDrawioLabelsClear(renderedSvg, 'multi-region-runtime-ekm-obo');
});

test('drawioOpenUrl and dendriteOpenUrl round-trip compressed fragments and handle length/stream fallbacks', async () => {
  const renderedSvg = renderPlanSvg({
    criticality: 'tier1',
    multiRegion: 'multi',
    callers: 'ge',
    ragMode: 'vertex-ai-search',
  });
  const expectedXml = toDrawio(renderedSvg);
  const url = await drawioOpenUrl(renderedSvg);
  assert.ok(url && url.startsWith('https://app.diagrams.net/#R'), 'drawioOpenUrl must emit #R fragment on diagrams.net');
  const hashPrefix = 'https://app.diagrams.net/#R';
  assert.equal(new URL(url).search, '', 'drawioOpenUrl must keep data strictly in fragment, not query');
  const b64 = url.slice(hashPrefix.length);
  const inflatedDrawio = inflateRawSync(Buffer.from(b64, 'base64')).toString('utf-8');
  assert.equal(decodeURIComponent(inflatedDrawio), expectedXml, '#R fragment must decode cleanly back to exact draw.io XML');

  assert.equal(await drawioOpenUrl(renderedSvg, { maxLength: 100 }), null, 'drawioOpenUrl returns null over maxLength');

  const dUrl = await dendriteOpenUrl(renderedSvg, 'https://dendrite.example.invalid/#stale');
  assert.ok(dUrl && dUrl.startsWith('https://dendrite.example.invalid/#z='), 'dendriteOpenUrl must emit #z= base64url fragment');
  const zToken = dUrl.slice('https://dendrite.example.invalid/#z='.length);
  assert.doesNotMatch(zToken, /[+/=]/, '#z= token must be unpadded base64url');
  const inflatedDsl = inflateRawSync(Buffer.from(zToken, 'base64url')).toString('utf-8');
  assert.match(inflatedDsl, /Zone @GoogleCloudRoot/, 'Decoded #z= DSL must preserve diagram root');
  if (HAS_VALIDATOR) {
    const scratchDir = join(tmpdir(), 'agent-blueprint-interop-test');
    mkdirSync(scratchDir, { recursive: true });
    const dslFile = join(scratchDir, 'roundtrip_z.dendrite');
    writeFileSync(dslFile, inflatedDsl, 'utf-8');
    const res = spawnSync(process.execPath, [VALIDATOR_SCRIPT, '--inspect', '--input', dslFile], {
      encoding: 'utf-8',
      env: { ...process.env, DENDRITE_NO_AUTO_BOOTSTRAP: '1', DENDRITE_NO_UPDATE_CHECK: '1' },
    });
    assert.equal(res.status, 0, `Decoded #z= DSL failed Dendrite validator: ${res.stderr}\n${res.stdout}`);
  }

  assert.equal(await dendriteOpenUrl(renderedSvg, ''), null, 'dendriteOpenUrl returns null when appUrl is empty');
  assert.equal(
    await dendriteOpenUrl(renderedSvg, 'https://dendrite.example.invalid/', { maxLength: 100 }),
    null,
    'dendriteOpenUrl returns null over maxLength',
  );

  // Fallback when CompressionStream is unavailable
  const origCompressionStream = globalThis.CompressionStream;
  try {
    // @ts-ignore testing runtime browser capability fallback
    globalThis.CompressionStream = undefined;
    assert.equal(await drawioOpenUrl(renderedSvg), null, 'drawioOpenUrl returns null without CompressionStream');
    assert.equal(
      await dendriteOpenUrl(renderedSvg, 'https://dendrite.example.invalid/'),
      null,
      'dendriteOpenUrl returns null without CompressionStream',
    );
  } finally {
    globalThis.CompressionStream = origCompressionStream;
  }
});

test('v3.10 toolAccess roles (apigee-proxy, apigee-checks, and apigeeEdgeAtIngress) map containers and edges accurately', () => {
  // 1. In-path Apigee proxy sits inside primary region (not Global Edge) and chains gateway-out -> apigee-edge -> tools-mcp/dest:api
  const proxySvg = renderPlanSvg({ toolAccess: 'apigee-proxy', apis: 1, mcpServers: 1 });
  const proxyGraph = extractDiagramGraph(proxySvg);
  const proxyApigee = proxyGraph.nodes.find((n) => n.id === 'apigee-edge');
  assert.ok(proxyApigee, 'apigee-edge must render for toolAccess=apigee-proxy');
  assert.equal(proxyApigee.parentId, 'region-primary', 'in-path apigee-edge must live inside primary region, not Global Edge');
  assert.ok(
    proxyGraph.edges.some((e) => e.source === 'gateway-out' && e.target === 'apigee-edge' && e.kind === 'flow'),
    'in-path must wire gateway-out -> apigee-edge as flow',
  );
  assert.ok(
    proxyGraph.edges.some((e) => e.source === 'apigee-edge' && e.target === 'tools-mcp' && e.kind === 'flow'),
    'in-path must wire apigee-edge -> tools-mcp as flow',
  );
  assert.ok(
    proxyGraph.edges.some((e) => e.source === 'apigee-edge' && e.target === 'dest:api' && e.kind === 'flow'),
    'in-path must wire apigee-edge -> dest:api as flow',
  );
  assert.ok(
    !proxyGraph.edges.some((e) => e.source === 'gateway-out' && (e.target === 'tools-mcp' || e.target === 'dest:api')),
    'in-path must remove direct gateway-out -> tools-mcp/dest:api flow edges',
  );
  assert.ok(
    proxyGraph.edges.some((e) => e.source === 'apigee-edge' && e.target === 'catalog' && e.kind === 'control' && e.bidirectional),
    'in-path must wire bidirectional MCP sync control edge apigee-edge <-> catalog',
  );
  const proxyDsl = toDendrite(proxySvg);
  assert.match(proxyDsl, /\[gateway_out\] --> \[apigee_edge\]/);
  assert.match(proxyDsl, /\[apigee_edge\] --> \[tools_mcp\]/);

  // 2. Out-of-band Extension Processor sits in primary region as bidirectional control wire (Policy Verdict) and leaves direct flow intact
  const checksSvg = renderPlanSvg({ toolAccess: 'apigee-checks', apis: 1, mcpServers: 1 });
  const checksGraph = extractDiagramGraph(checksSvg);
  const checksApigee = checksGraph.nodes.find((n) => n.id === 'apigee-edge');
  assert.ok(checksApigee, 'apigee-edge must render for toolAccess=apigee-checks');
  assert.equal(checksApigee.parentId, 'region-primary', 'ext_proc apigee-edge must live inside primary region, not Global Edge');
  assert.ok(
    checksGraph.edges.some(
      (e) =>
        e.source === 'gateway-out' &&
        e.target === 'apigee-edge' &&
        e.kind === 'control' &&
        e.bidirectional &&
        e.label === 'Policy Verdict',
    ),
    'ext_proc must wire bidirectional control edge gateway-out <-> apigee-edge labeled Policy Verdict',
  );
  assert.ok(
    checksGraph.edges.some((e) => e.source === 'gateway-out' && e.target === 'tools-mcp' && e.kind === 'flow'),
    'ext_proc must keep direct gateway-out -> tools-mcp flow edge',
  );
  assert.ok(
    !checksGraph.edges.some((e) => e.source === 'apigee-edge' && (e.target === 'tools-mcp' || e.target === 'dest:api')),
    'ext_proc must never wire apigee-edge directly to tool backends',
  );
  const checksDsl = toDendrite(checksSvg);
  assert.match(checksDsl, /\[gateway_out\] <-> \[apigee_edge\].*Policy Verdict/);
  assert.match(checksDsl, /\[gateway_out\] --> \[tools_mcp\]/);

  // 3. Ingress fallback preservation (e.g., me-west1 guard-apigee-armor with toolAccess=direct) stays in Global Edge
  const ingressSvg = renderPlanSvg({ region: 'me-west1', toolAccess: 'direct', apis: 1 });
  const ingressGraph = extractDiagramGraph(ingressSvg);
  const ingressApigee = ingressGraph.nodes.find((n) => n.id === 'apigee-edge');
  assert.ok(ingressApigee, 'me-west1 direct guard-apigee-armor fallback must still render apigee-edge');
  const edgePlane = ingressGraph.containers.find((c) => c.kind === 'plane' && /EDGE/i.test(c.title));
  assert.ok(edgePlane, 'Global Edge plane must exist for me-west1 fallback');
  assert.equal(ingressApigee.parentId, edgePlane.id, 'apigeeEdgeAtIngress must stay parented inside Global Edge plane');

  assertDrawioLabelsClear(proxySvg, 'tool-access-apigee-proxy-single');
  assertDrawioLabelsClear(checksSvg, 'tool-access-apigee-checks-single');
  assertDrawioLabelsClear(
    renderPlanSvg({ toolAccess: 'apigee-proxy', multiRegion: 'multi', criticality: 'tier1', apis: 1, mcpServers: 1, authzModel: 'user-obo', creds: 'user' }),
    'tool-access-apigee-proxy-multi',
  );
  assertDrawioLabelsClear(
    renderPlanSvg({ toolAccess: 'apigee-checks', multiRegion: 'multi', criticality: 'tier1', apis: 1, mcpServers: 1 }),
    'tool-access-apigee-checks-multi',
  );
});

test('toDrawio embeds self-contained inline card icons for both pack-absent and pack-present builds', async () => {
  const renderedSvg = renderPlanSvg({ toolAccess: 'apigee-proxy', apis: 1, mcpServers: 1 });

  // 1. Default build includes official ICON_PACK + pack-absent null fallback emits self-contained inline icons
  const defaultXml = toDrawio(renderedSvg);
  const { mxCells: defCells } = parseAndValidateXml(defaultXml);
  const defApigee = defCells.find((c) => c.id === 'apigee-edge');
  assert.ok(defApigee, 'Default build draw.io output must include apigee-edge');
  assert.match(defApigee.style ?? '', /imageWidth=30;imageHeight=30;imageAlign=left;imageVerticalAlign=middle;/);
  const defCaller = defCells.find((c) => c.id === 'caller');
  assert.ok(defCaller, 'Default build draw.io output must include caller');
  assert.doesNotMatch(defCaller.style ?? '', /data-fake-pack/);

  const pubXml = toDrawio(renderedSvg, { iconPack: null });
  const { mxCells: pubCells } = parseAndValidateXml(pubXml);
  const pubCards = pubCells.filter((c) => c.vertex === '1' && !c.id.startsWith('zone-') && !c.id.startsWith('plane-') && !c.id.startsWith('region-'));
  assert.ok(pubCards.length > 0);
  for (const card of pubCards) {
    assert.match(card.style ?? '', /shape=label;image=data:image\/svg\+xml,[A-Za-z0-9+/=]+;/, `Missing inline SVG data URI on card ${card.id}`);
    assert.doesNotMatch(card.style ?? '', /data:image\/svg\+xml;base64/, 'Must omit ;base64 inside mxGraph style string');
    const b64 = card.style?.match(/image=data:image\/svg\+xml,([^;]+)/)?.[1] ?? '';
    const decodedSvg = Buffer.from(b64, 'base64').toString('utf-8');
    assert.match(decodedSvg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.doesNotMatch(decodedSvg, /svg-glyph-/, 'Embedded draw.io icon SVG must resolve CSS classes to explicit attributes');
  }

  // 2. Pack-present (tiny fake fixture, zero proprietary artwork): GCP cards use pack SVG while 3P/customer cards stay generic
  /** @type {import('../js/icon-pack.js').IconPack} */
  const fakePack = {
    'apigee-edge': { viewBox: '0 0 24 24', svg: '<circle cx="12" cy="12" r="9" fill="#4285f4" data-fake-pack="apigee"/>', source: 'gcp-official' },
    caller: { viewBox: '0 0 24 24', svg: '<rect width="24" height="24" data-fake-pack="blocked-3p"/>', source: 'gcp-official' },
  };
  const packXml = toDrawio(renderedSvg, { iconPack: fakePack });
  const { mxCells: packCells } = parseAndValidateXml(packXml);
  const apigeeCard = packCells.find((c) => c.id === 'apigee-edge');
  assert.ok(apigeeCard);
  const apigeeSvg = Buffer.from(apigeeCard.style?.match(/image=data:image\/svg\+xml,([^;]+)/)?.[1] ?? '', 'base64').toString('utf-8');
  assert.match(apigeeSvg, /data-fake-pack="apigee"/, 'GCP card should embed icon pack artwork when present');

  const callerCard = packCells.find((c) => c.id === 'caller');
  assert.ok(callerCard);
  const callerSvg = Buffer.from(callerCard.style?.match(/image=data:image\/svg\+xml,([^;]+)/)?.[1] ?? '', 'base64').toString('utf-8');
  assert.doesNotMatch(callerSvg, /data-fake-pack/, 'ALWAYS_GENERIC_IDS (caller) must remain generic even with icon pack');

  // 3. drawioOpenUrl stays within safe URL length even with embedded icons
  const openUrl = await drawioOpenUrl(renderedSvg, { iconPack: fakePack });
  assert.ok(openUrl && openUrl.startsWith('https://app.diagrams.net/#R'));
});

test('extractDiagramGraph, toDrawio, and toDendrite join wrapped tspan lines with spaces', () => {
  // Single-region Gemini Enterprise + default runtime wraps multiple card labels/subtitles across <tspan> lines
  const geSvg = renderPlanSvg({ callers: 'ge', toolAccess: 'apigee-proxy', apis: 1 });
  const geGraph = extractDiagramGraph(geSvg);
  const allTexts = geGraph.nodes.map((n) => [n.title, n.product, n.subtitle].join(' | ')).join('\n');

  assert.doesNotMatch(allTexts, /Single-regionmulti-zone|GatewayEgress|Identity\(SPIFFE\)|GeminiEnterprise/);
  assert.match(allTexts, /Single-region multi-zone HA/);
  assert.match(allTexts, /Agent Gateway Egress/);
  assert.match(allTexts, /Agent Identity \(SPIFFE\)/);
  assert.match(allTexts, /Gemini Enterprise/);

  const geXml = toDrawio(geSvg);
  parseAndValidateXml(geXml);
  assert.doesNotMatch(geXml, /Single-regionmulti-zone|GatewayEgress|Identity\(SPIFFE\)|GeminiEnterprise/);

  const geDsl = toDendrite(geSvg);
  assert.doesNotMatch(geDsl, /Single-regionmulti-zone|GatewayEgress|Identity\(SPIFFE\)|GeminiEnterprise/);
  assert.match(geDsl, /Agent Gateway Egress/);
  assert.match(geDsl, /Agent Identity \(SPIFFE\)/);
});

test('extractDiagramGraph, toDrawio, and toDendrite sync #523 card anatomy, destinations, scope tags, and P1-3 Dendrite layout', () => {
  // 1. Destinations preserve .svg-dest-label product names and scope tags in both draw.io and Dendrite
  const defaultSvg = renderPlanSvg({ apis: 1, mcpServers: 1, a2aAgents: 1, dataStores: 1, encryption: 'ekm' });
  const defaultGraph = extractDiagramGraph(defaultSvg);
  const modelDest = defaultGraph.nodes.find((n) => n.id === 'model-endpoint');
  assert.ok(modelDest, 'model-endpoint node must exist');
  assert.match(modelDest.product, /Gemini/, 'Destination product must be captured from .svg-dest-label');
  const priRegion = defaultGraph.containers.find((c) => c.kind === 'region');
  assert.ok(priRegion?.subtitle, 'Primary region container must capture .svg-scope-tag subtitle');

  const destZone = defaultGraph.containers.find((c) => c.id === 'zone-destinations');
  assert.equal(destZone?.subtitle, 'A · S · J', 'DESTINATIONS container must preserve full A · S · J header tags');

  const defaultXml = toDrawio(defaultSvg);
  parseAndValidateXml(defaultXml);
  assert.match(defaultXml, /&lt;b&gt;Agent Gateway Egress&lt;\/b&gt;/, 'draw.io cards bold the product name per #543 hierarchy');
  assert.match(defaultXml, new RegExp(`&lt;b&gt;${modelDest.product.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}&lt;\\/b&gt;`), 'draw.io destinations render current SSoT product name in bold');
  assert.match(defaultXml, /id="zone-destinations" value="&lt;b&gt;DESTINATIONS&lt;\/b&gt; &lt;span[^"]*?&gt;A · S · J&lt;\/span&gt;"/);

  // 2. Over 4 destination cards switches @DestinationsZone to 2-column matrix (zero Column Ceiling Violation)
  const defaultDsl = toDendrite(defaultSvg);
  assert.match(defaultDsl, /Zone @DestinationsZone \{[\s\S]*layout: matrix, cols: 2/);
  assert.doesNotMatch(defaultDsl, /Zone @DestinationsZone \{[^}]*layout: column/);

  // 3. Multi-region companion standby uses compact 1-col when <=4 standby chips, 2-col when >4, and resolves real icon keys
  const mrSmallDsl = toDendrite(
    renderPlanSvg({ criticality: 'tier1', multiRegion: 'multi', framework: 'langgraph', host: 'cloudrun', ragMode: 'vertex-ai-search' }),
  );
  assert.match(mrSmallDsl, /sizes: \["2fr", "1fr"\]/);
  assert.match(mrSmallDsl, /Zone @StandbyRegionZone \{[\s\S]*layout: matrix, cols: 1/);
  assert.match(mrSmallDsl, /\[compute_2: "[^"]+"\] \{ style: @StandbyCard, icon: "CloudRun" \}/);
  assert.match(mrSmallDsl, /\[gateway_out_2: "[^"]+"\] \{ style: @StandbyCard, icon: "NetworkSecurity" \}/);
  assert.doesNotMatch(mrSmallDsl, /\[compute_2: "[^"]+\|/);

  const mrLargeDsl = toDendrite(
    renderPlanSvg({
      criticality: 'tier1',
      multiRegion: 'multi',
      host: 'gke',
      encryption: 'ekm',
      evalMode: 'online-offline',
      ragMode: 'rag-engine',
      apis: 1,
    }),
  );
  assert.match(mrLargeDsl, /Zone @StandbyRegionZone \{[\s\S]*layout: matrix, cols: 2/);
  assert.doesNotMatch(mrLargeDsl, /Zone @StandbyRegionZone \{[^}]*layout: column/);

  // 4. Round-3 #574 E: standby chip aligns middle in draw.io; @DurableStateZone orders rag_grounding before spanner_dr; 3-card MR runtime uses 3 cols
  const mrRuntimeSvg = renderPlanSvg({ criticality: 'tier1', multiRegion: 'multi', ragMode: 'vertex-ai-search', callers: 'ge' });
  const mrRuntimeXml = toDrawio(mrRuntimeSvg);
  const standbyCells = Array.from(mrRuntimeXml.matchAll(/<mxCell[^>]*parent="region-standby"[^>]*>/g), (m) => m[0]);
  assert.ok(standbyCells.length > 0, 'Multi-region draw.io output must include region-standby cards');
  for (const cell of standbyCells) {
    assert.match(cell, /verticalAlign=middle;/, 'Compact standby chips in draw.io must vertically center text beside the icon');
  }
  const mrRuntimeDsl = toDendrite(mrRuntimeSvg);
  assert.match(mrRuntimeDsl, /Zone @PrimaryRegionZone \{[\s\S]*cols: 3/, '3-card multi-region primary with multi-band uses 3 cols to stay OPTIMAL_16_9');
  assert.match(mrRuntimeDsl, /Zone @DurableStateZone \{[\s\S]*\[rag_grounding:[\s\S]*\[spanner_dr:/, 'rag_grounding sits left of spanner_dr to avoid crossing standby edges');
});

test('dendriteIconFor maps Model Garden MaaS to VertexAI and external LLMs to generic Sparkles', () => {
  const mgDsl = toDendrite(renderPlanSvg({ modelMode: 'model-garden-3p' }));
  assert.match(mgDsl, /\[model_endpoint:[^\n]+icon: "VertexAI"/);

  const extDsl = toDendrite(renderPlanSvg({ modelMode: 'external-llm' }));
  assert.match(extDsl, /\[model_endpoint:[^\n]+icon: "Sparkles"/);
});
