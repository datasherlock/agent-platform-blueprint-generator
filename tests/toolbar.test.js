// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';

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
    /** @type {Map<string, Function[]>} */
    this._listeners = new Map();
    this.hidden = false;
    this.disabled = false;
  }
  get title() {
    return this._attrs.get('title') ?? '';
  }
  set title(val) {
    this._attrs.set('title', String(val));
  }
  get className() {
    return this._attrs.get('class') ?? '';
  }
  set className(val) {
    this.classList._syncFromAttr(val);
    this._attrs.set('class', String(val));
  }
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
  /** @param {string} event @param {Function} fn */
  addEventListener(event, fn) {
    const list = this._listeners.get(event) ?? [];
    list.push(fn);
    this._listeners.set(event, list);
  }
  click() {
    for (const fn of this._listeners.get('click') ?? []) fn({ currentTarget: this, target: this });
  }
  /** @param {...(FakeNode | string)} items */
  append(...items) {
    for (const item of items) if (item != null) this.children.push(item);
  }
  /** @param {...(FakeNode | string)} items */
  replaceChildren(...items) {
    this.children = [];
    this.append(...items);
  }
  /** @param {string} sel */
  querySelectorAll(sel) {
    const parts = sel.split(',').map((s) => s.trim()).filter(Boolean);
    /** @param {FakeNode} node @param {string} token */
    const matches = (node, token) => {
      if (token.startsWith('.')) return node.classList.contains(token.slice(1));
      if (token.startsWith('[')) return false;
      return node.tagName.toLowerCase() === token.toLowerCase();
    };
    /** @type {FakeNode[]} */
    const out = [];
    /** @param {FakeNode} node */
    const walk = (node) => {
      for (const child of node.children) {
        if (child instanceof FakeNode) {
          if (parts.some((p) => matches(child, p))) out.push(child);
          walk(child);
        }
      }
    };
    walk(this);
    return out;
  }
  /** @param {string} sel */
  querySelector(sel) {
    return this.querySelectorAll(sel)[0] ?? null;
  }
  showPopover() {}
  hidePopover() {}
  remove() {}
  contains() {
    return false;
  }
  focus() {}
  getBoundingClientRect() {
    return { left: 100, right: 200, top: 20, bottom: 52, width: 100, height: 32 };
  }
}

globalThis.Node = /** @type {any} */ (FakeNode);
globalThis.Element = /** @type {any} */ (FakeNode);
globalThis.HTMLElement = /** @type {any} */ (FakeNode);
const body = new FakeNode('body');
globalThis.document = /** @type {any} */ ({
  body,
  createElement: (/** @type {string} */ t) => new FakeNode(t),
  createElementNS: (/** @type {string} */ ns, /** @type {string} */ t) => new FakeNode(t, ns),
  addEventListener: () => {},
  removeEventListener: () => {},
});
globalThis.window = /** @type {any} */ ({
  innerWidth: 1440,
  innerHeight: 900,
  addEventListener: () => {},
  removeEventListener: () => {},
  clearTimeout: () => {},
  setTimeout: () => 0,
});
Object.defineProperty(globalThis, 'navigator', { value: { platform: 'Linux' }, configurable: true });

const { BUILD } = await import('../js/build-config.js');
const { createToolbar } = await import('../js/toolbar.js');

/** @param {{ dendrite: { appUrl: string } | null }} [buildOverlay] */
function renderMenu(buildOverlay) {
  /** @type {string[]} */
  const calls = [];
  const actions = /** @type {any} */ (
    new Proxy(
      {},
      {
        get(_t, prop) {
          return () => calls.push(String(prop));
        },
      },
    )
  );
  body.children = [];
  const view = createToolbar(actions, buildOverlay === undefined ? {} : { build: buildOverlay });
  const dlBtn = view.el.querySelector('.bar-download-btn');
  assert.ok(dlBtn, 'toolbar renders download button');
  dlBtn.click();
  const menu = body.querySelector('.download-menu');
  assert.ok(menu, 'download button opens download menu popover');
  const items = menu.querySelectorAll('.menu-item');
  return { dlBtn, items, calls };
}

test('Public BUILD config omits Dendrite download and open entries while keeping Open in draw.io', () => {
  assert.equal(BUILD.dendrite, null);
  const { dlBtn, items, calls } = renderMenu();
  const labels = items.map((btn) => btn.querySelector('.menu-item-text')?.children[0]?.textContent ?? '');
  assert.deepEqual(labels, ['Download SVG', 'Download PNG (2x)', 'Architecture Brief (.md)', 'draw.io (.drawio)', 'Open in draw.io']);
  assert.equal(dlBtn.title.toLowerCase().includes('dendrite'), false, 'public download tooltip omits Dendrite');
  assert.equal(items.some((btn) => btn.textContent.toLowerCase().includes('dendrite')), false);

  const openDrawioBtn = items.find((btn) => btn.textContent.includes('Open in draw.io'));
  assert.ok(openDrawioBtn);
  openDrawioBtn.click();
  assert.deepEqual(calls, ['openDrawio']);
});

test('Internal BUILD overlay reveals Dendrite download and Open in Dendrite entries', () => {
  const { dlBtn, items, calls } = renderMenu({ dendrite: { appUrl: 'https://dendrite.example/' } });
  const labels = items.map((btn) => btn.querySelector('.menu-item-text')?.children[0]?.textContent ?? '');
  assert.deepEqual(labels, [
    'Download SVG',
    'Download PNG (2x)',
    'Architecture Brief (.md)',
    'draw.io (.drawio)',
    'Open in draw.io',
    'Dendrite (.dendrite)',
    'Open in Dendrite',
  ]);
  assert.ok(dlBtn.title.includes('Dendrite'), 'internal download tooltip mentions Dendrite');

  const dlDendriteBtn = items.find((btn) => btn.textContent.includes('Dendrite (.dendrite)'));
  const openDendriteBtn = items.find((btn) => btn.textContent.includes('Open in Dendrite'));
  assert.ok(dlDendriteBtn && openDendriteBtn);
  dlDendriteBtn.click();
  openDendriteBtn.click();
  assert.deepEqual(calls, ['downloadDendrite', 'openDendrite']);
});
