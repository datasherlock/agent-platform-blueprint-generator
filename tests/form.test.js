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
    /** @type {FakeNode | null} */
    this.parentNode = null;
    /** @type {Record<string, string>} */
    this.dataset = {};
    /** @type {Record<string, string>} */
    this.style = {};
    this.classList = new FakeClassList(this);
    /** @type {Map<string, Function[]>} */
    this._listeners = new Map();
    this.hidden = false;
    this.disabled = false;
    this.checked = false;
    this.value = '';
    this.tabIndex = 0;
    this.scrolled = 0;
    this.focused = 0;
  }
  get id() {
    return this._attrs.get('id') ?? '';
  }
  set id(val) {
    this._attrs.set('id', String(val));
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
  /** @param {string} k */
  removeAttribute(k) {
    this._attrs.delete(k);
  }
  /** @param {string} event @param {Function} fn */
  addEventListener(event, fn) {
    const list = this._listeners.get(event) ?? [];
    list.push(fn);
    this._listeners.set(event, list);
  }
  /** @param {string} event @param {Record<string, unknown>} [detail] */
  dispatch(event, detail = {}) {
    for (const fn of this._listeners.get(event) ?? []) {
      fn({ currentTarget: this, target: this, preventDefault() {}, stopPropagation() {}, ...detail });
    }
  }
  click() {
    this.dispatch('click');
  }
  scrollIntoView() {
    this.scrolled++;
  }
  focus() {
    this.focused++;
  }
  /** @param {...(FakeNode | string)} items */
  append(...items) {
    for (const item of items) {
      if (item == null) continue;
      if (item instanceof FakeNode) item.parentNode = this;
      this.children.push(item);
    }
  }
  /** @param {...(FakeNode | string)} items */
  prepend(...items) {
    const valid = items.filter((item) => item != null);
    for (const item of valid) if (item instanceof FakeNode) item.parentNode = this;
    this.children.unshift(...valid);
  }
  /** @param {...(FakeNode | string)} items */
  replaceChildren(...items) {
    this.children = [];
    this.append(...items);
  }
  /** @param {string} _pos @param {FakeNode} node */
  insertAdjacentElement(_pos, node) {
    if (!this.parentNode) return node;
    const siblings = this.parentNode.children;
    const idx = siblings.indexOf(this);
    node.parentNode = this.parentNode;
    if (idx >= 0) siblings.splice(idx + 1, 0, node);
    else siblings.push(node);
    return node;
  }
  /** @param {string} selector @returns {FakeNode[]} */
  querySelectorAll(selector) {
    /** @type {FakeNode[]} */
    const out = [];
    const parts = selector.split(',').map((s) => s.trim()).filter(Boolean);
    /** @param {FakeNode} node @param {string} sel */
    const matchesSimple = (node, sel) => {
      if (sel.startsWith('.')) return node.classList.contains(sel.slice(1).replace(/:.*$/, ''));
      const tag = sel.replace(/:.*$/, '');
      if (tag === 'input' || tag === 'select' || tag === 'button') return node.tagName === tag;
      const mField = /^\[data-field="([^"]+)"\]$/.exec(sel);
      if (mField) return node.dataset.field === mField[1];
      const mGroup = /^\[data-group="([^"]+)"\]$/.exec(sel);
      if (mGroup) return node.dataset.group === mGroup[1];
      const mVal = /^\[data-value="([^"]+)"\]$/.exec(sel);
      if (mVal) return node.dataset.value === mVal[1];
      return false;
    };
    /** @param {FakeNode} node */
    const visit = (node) => {
      for (const child of node.children) {
        if (!(child instanceof FakeNode)) continue;
        if (parts.some((sel) => matchesSimple(child, sel))) out.push(child);
        visit(child);
      }
    };
    visit(this);
    return out;
  }
  /** @param {string} selector @returns {FakeNode | null} */
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }
}

/**
 * Installs minimal DOM globals so `createForm` runs in Node tests.
 * @param {number} [width]
 */
function setupFakeDom(width = 1440) {
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevElem = globalThis.HTMLElement;
  const prevNode = globalThis.Node;
  const prevElement = globalThis.Element;
  const prevRaf = globalThis.requestAnimationFrame;
  /** @type {any} */ (globalThis).Node = FakeNode;
  /** @type {any} */ (globalThis).Element = FakeNode;
  /** @type {any} */ (globalThis).HTMLElement = FakeNode;
  /** @type {any} */ (globalThis).document = {
    activeElement: null,
    createElement: (/** @type {string} */ tag) => new FakeNode(tag),
    createElementNS: (/** @type {string} */ ns, /** @type {string} */ tag) => new FakeNode(tag, ns),
  };
  /** @type {any} */ (globalThis).window = {
    innerWidth: width,
    matchMedia: () => ({ matches: false }),
    setTimeout: () => 0,
    clearTimeout: () => {},
  };
  /** @type {any} */ (globalThis).requestAnimationFrame = (/** @type {() => void} */ fn) => {
    fn();
    return 0;
  };
  return () => {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.HTMLElement = prevElem;
    globalThis.Node = prevNode;
    globalThis.Element = prevElement;
    globalThis.requestAnimationFrame = prevRaf;
  };
}

const { DEFAULT_INPUTS, sanitize } = await import('../js/fields.js');
const { evaluate } = await import('../js/model.js');
const {
  changedIn,
  createForm,
  flaggedFieldKeys,
  groupSummary,
  isFieldPromoted,
  irrelevantReason,
} = await import('../js/form.js');
const { createInspector } = await import('../js/inspector.js');

/**
 * @param {Partial<import('../js/types.js').Inputs>} [patch]
 * @param {import('../js/types.js').AppliedFix[]} [appliedFixes]
 * @returns {import('../js/types.js').Model}
 */
function makeModel(patch = {}, appliedFixes = []) {
  const inputs = sanitize(patch);
  const now = evaluate(inputs);
  return {
    now,
    baseline: null,
    diff: null,
    history: { undoLabel: '', redoLabel: '', canUndo: false, canRedo: false },
    isDefault: JSON.stringify(inputs) === JSON.stringify(DEFAULT_INPUTS),
    userTouched: new Set(),
    lastCoupled: [],
    ui: {
      selected: null,
      tab: 'blueprint',
      leftOpen: true,
      rightOpen: true,
      present: false,
      pane: 'inputs',
      hop: null,
      skipDone: true,
      exportId: 'script',
      zoom: 1,
      appliedFixes,
    },
  };
}

function stubActions() {
  /** @type {any[]} */
  const changes = [];
  /** @type {import('../js/types.js').Actions} */
  const actions = {
    change: (patch, opts) => changes.push({ patch, opts }),
    revertFix: () => {},
    dismissFix: () => {},
    undo: () => {},
    redo: () => {},
    reset: () => {},
    setUi: () => {},
    select: () => {},
    highlight: () => {},
    togglePresent: () => {},
    toggleLeft: () => {},
    toggleRight: () => {},
    setZoom: () => {},
    zoomFit: () => {},
    zoomReset: () => {},
    openInputs: () => {},
    openCommands: () => {},
    openImport: () => {},
    openTerm: () => {},
    showSources: () => {},
    copy: () => {},
    copyLink: () => {},
    copySummary: () => {},
    pinBaseline: () => {},
    unpinBaseline: () => {},
    restoreBaseline: () => {},
    runWhatIf: () => {},
    downloadSvg: () => {},
    downloadPng: () => {},
    downloadBrief: () => {},
    downloadDrawio: () => {},
    openDrawio: () => {},
    downloadDendrite: () => {},
    openDendrite: () => {},
  };
  return { actions, changes };
}

test('groupSummary produces accurate plain one-line summaries across all six groups', () => {
  assert.equal(groupSummary('workload', DEFAULT_INPUTS), 'Tier 2 · Automatic · App users');
  assert.equal(groupSummary('stack', DEFAULT_INPUTS), 'ADK · Agent Runtime · us-central1');
  assert.equal(groupSummary('tools', DEFAULT_INPUTS), 'Sessions · No search grounding · 2 tool servers (MCP)');
  assert.equal(groupSummary('security', DEFAULT_INPUTS), 'Internal · Agent role access · Google keys');
  assert.equal(groupSummary('byo', DEFAULT_INPUTS), 'All Google Cloud native');
  assert.equal(groupSummary('choices', DEFAULT_INPUTS), 'All Automatic (#1) · 0 set up');

  const custom = sanitize({
    criticality: 'tier1',
    multiRegion: 'multi',
    callers: 'ge',
    host: 'cloudrun',
    framework: 'langgraph',
    region: 'europe-west4',
    ragMode: 'rag-engine',
    apis: 1,
    otherAgents: 1,
    toolAccess: 'apigee-proxy',
    vpcsc: true,
    encryption: 'ekm',
    authzModel: 'user-obo',
    secretsStack: 'hashicorp-vault',
    idpStack: 'byo-idp',
    evalStack: 'byo-oss-eval',
    ov_gateway: 'opt2',
    have: ['gatewayIn'],
  });
  assert.equal(groupSummary('workload', custom), 'Tier 1 · Multi-region · Gemini Enterprise');
  assert.equal(groupSummary('stack', custom), 'LangGraph · Cloud Run · europe-west4');
  assert.equal(
    groupSummary('tools', custom),
    'Sessions · RAG Engine · 2 tool servers (MCP), 1 API, 1 peer agent (A2A) · Apigee proxy',
  );
  assert.equal(
    groupSummary('security', custom),
    'Internal · User delegation (OBO) · External key (EKM) · VPC perimeter (VPC-SC)',
  );
  assert.equal(groupSummary('byo', custom), 'HashiCorp Vault · Okta / Entra ID · Open-source eval');
  assert.equal(groupSummary('choices', custom), '1 override · 1 already set up');

  const hitl = sanitize({ authzModel: 'hitl-policy', toolAccess: 'apigee-checks' });
  assert.match(groupSummary('security', hitl), /Human approval \+ policy/);
  assert.match(groupSummary('tools', hitl), /Apigee checks/);
});

test('never-hide-changed and never-hide-warned rules keep non-default and flagged secondary fields visible', () => {
  const defaultModel = makeModel();
  const defaultFlagged = flaggedFieldKeys(defaultModel);
  // Secondary field `enableGovernance` is hidden behind "More options" by default.
  assert.equal(isFieldPromoted('enableGovernance', 'security', DEFAULT_INPUTS, defaultFlagged), false);
  // Changing `enableGovernance` promotes it automatically.
  const changed = sanitize({ enableGovernance: true });
  assert.equal(isFieldPromoted('enableGovernance', 'security', changed, defaultFlagged), true);

  // Active warning check `rag-engine-unsupported-region` flags `region` and `ragMode`.
  const warnModel = makeModel({ region: 'asia-southeast2', ragMode: 'rag-engine', allowPreview: false });
  const flagged = flaggedFieldKeys(warnModel);
  assert.ok(flagged.has('region') && flagged.has('ragMode'));
  // Preview-off warning on `ragMode: 'rag-engine'` in `us-east1` with `allowPreview: false` flags `allowPreview` (secondary in security!).
  const previewBlocked = makeModel({ region: 'us-east1', ragMode: 'rag-engine', allowPreview: false });
  const previewFlagged = flaggedFieldKeys(previewBlocked);
  assert.ok(previewFlagged.has('allowPreview'));
  assert.equal(isFieldPromoted('allowPreview', 'security', DEFAULT_INPUTS, previewFlagged), true);
});

test('irrelevant fields report disabled reason at default and stay enabled when non-default', () => {
  const emptyTools = sanitize({ mcpServers: 0, apis: 0, otherAgents: 0, evalMode: 'manual' });
  assert.ok(irrelevantReason('toolAccess', emptyTools));
  assert.ok(irrelevantReason('creds', emptyTools));
  assert.ok(irrelevantReason('evalStack', emptyTools));
  // Non-default `toolAccess: 'apigee-proxy'` with 0 destinations stays enabled so user can recover / test warning.
  const nonDefaultToolAccess = sanitize({ mcpServers: 0, apis: 0, otherAgents: 0, toolAccess: 'apigee-proxy' });
  assert.equal(irrelevantReason('toolAccess', nonDefaultToolAccess), null);
});

test('Requirements form renders bounded cards, changed badge, open/closed persistence, mobile single-open, and jump-to-field', () => {
  const cleanup = setupFakeDom(1440);
  try {
    const { actions } = stubActions();
    const form = createForm(actions);
    const defaultModel = makeModel();
    form.update(defaultModel);

    const cards = form.el.querySelectorAll('.req-card');
    assert.equal(cards.length, 6);

    // Only group 1 (`workload`) starts open; others collapsed.
    assert.equal(cards[0].classList.contains('is-open'), true);
    assert.equal(cards[1].classList.contains('is-open'), false);
    assert.equal(cards[0].querySelector('.group-head')?.getAttribute('aria-expanded'), 'true');
    assert.equal(cards[1].querySelector('.group-head')?.getAttribute('aria-expanded'), 'false');

    // Opening group 2 on desktop keeps group 1 open.
    cards[1].querySelector('.group-head')?.click();
    assert.equal(cards[0].classList.contains('is-open'), true);
    assert.equal(cards[1].classList.contains('is-open'), true);

    // Open/closed state survives re-render and "N changed" badge updates cleanly.
    const modifiedModel = makeModel({ region: 'europe-west4', encryption: 'cmek' });
    assert.equal(changedIn(['region', 'host', 'framework', 'modelMode'], modifiedModel.now.inputs), 1);
    form.update(modifiedModel);
    assert.equal(cards[1].classList.contains('is-open'), true);
    assert.equal(cards[1].querySelector('.group-changed')?.textContent, '1 changed');
    assert.equal(cards[3].querySelector('.group-changed')?.textContent, '1 changed');

    // Secondary field `allowPreview` is hidden under "More options" by default, then revealed by jump-to-field (`reveal`).
    const allowPreviewField = form.el.querySelector('[data-field="allowPreview"]');
    assert.ok(allowPreviewField);
    assert.equal(allowPreviewField.hidden, true);
    assert.equal(cards[3].classList.contains('is-open'), false);

    form.reveal('security', ['allowPreview']);
    assert.equal(cards[3].classList.contains('is-open'), true);
    assert.equal(allowPreviewField.hidden, false);
    assert.equal(allowPreviewField.classList.contains('is-jump-highlight'), true);
    assert.ok(allowPreviewField.scrolled >= 1);

    // Filter input isolates matching cards/fields and restores user open state on clear.
    const filterInput = form.el.querySelector('.req-filter-input');
    assert.ok(filterInput);
    filterInput.value = 'sandbox';
    filterInput.dispatch('input');
    assert.equal(cards[0].hidden, true);
    assert.equal(cards[2].hidden, false);
    assert.equal(form.el.querySelector('[data-field="sandbox"]')?.hidden, false);
    filterInput.value = '';
    filterInput.dispatch('input');
    assert.equal(cards[0].hidden, false);

    // Mobile (`360px`) opening one card closes the others.
    /** @type {any} */ (globalThis.window).innerWidth = 360;
    cards[4].querySelector('.group-head')?.click();
    assert.equal(cards[4].classList.contains('is-open'), true);
    assert.equal(cards[0].classList.contains('is-open'), false);
    assert.equal(cards[3].classList.contains('is-open'), false);
  } finally {
    cleanup();
  }
});

test('P2-3: hidden fix pill leaks no "Changed by fix" text into disabled or untouched fields', () => {
  const cleanup = setupFakeDom(1440);
  try {
    const root = /** @type {any} */ (document.createElement('div'));
    const { actions } = stubActions();
    const form = createForm(root, actions);

    const disabledNoFix = makeModel({ mcpServers: 0, apis: 0, otherAgents: 0 });
    form.update(disabledNoFix);
    const toolAccessRow = form.el.querySelector('[data-field="toolAccess"]');
    const pill = toolAccessRow?.querySelector('.field-fix-pill');
    assert.ok(toolAccessRow && pill);
    assert.equal(pill.hidden, true);
    assert.equal(pill.textContent, '');
    assert.equal(toolAccessRow.textContent.includes('Changed by fix'), false);

    const fixedModel = makeModel(
      { mcpServers: 2, toolAccess: 'apigee-proxy' },
      [
        {
          id: 'fix-apigee',
          summary: 'Front external tools with Apigee proxy',
          pillar: 'tools',
          affectedFields: ['toolAccess'],
          before: { ...DEFAULT_INPUTS },
          after: sanitize({ mcpServers: 2, toolAccess: 'apigee-proxy' }),
        },
      ],
    );
    form.update(fixedModel);
    assert.equal(pill.hidden, false);
    assert.equal(pill.textContent, 'Changed by fix');

    // Clearing applied fixes removes the pill text cleanly.
    form.update(makeModel({ mcpServers: 2, toolAccess: 'apigee-proxy' }, []));
    assert.equal(pill.hidden, true);
    assert.equal(pill.textContent, '');
  } finally {
    cleanup();
  }
});

test('P2 & jargon: Explain surfaces Allowlist badge in tools pillar and rag-grounding, with plain-English Apigee notes', () => {
  const cleanup = setupFakeDom(1440);
  try {
    const root = /** @type {any} */ (document.createElement('div'));
    const { actions } = stubActions();
    const inspector = createInspector(root, actions);

    // Selecting tools pillar in allowlist region (us-central1 + rag-engine) shows Allowlist (new projects).
    const allowTools = makeModel({ region: 'us-central1', ragMode: 'rag-engine' });
    allowTools.ui.selected = 'tools';
    allowTools.ui.tab = 'explain';
    inspector.update(allowTools);
    const allowTags = inspector.el.querySelectorAll('.explain-stage');
    const allowlistTexts = allowTags.filter((el) => !el.hidden).map((el) => el.textContent);
    assert.ok(allowlistTexts.includes('Allowlist (new projects)'), `Expected header allowlist tag, got ${allowlistTexts}`);
    const optionTags = inspector.el.querySelectorAll('.tag').filter((el) => el.textContent === 'Allowlist (new projects)');
    assert.ok(optionTags.length >= 2, 'Expected allowlist tag in Explain header and on RAG Engine option card');

    // Selecting rag-grounding component in europe-west4 (GA without new-project allowlist) hides allowlist tag.
    const gaRag = makeModel({ region: 'europe-west4', ragMode: 'rag-engine' });
    gaRag.ui.selected = 'rag-grounding';
    gaRag.ui.tab = 'explain';
    inspector.update(gaRag);
    const hiddenCheck = inspector.el.querySelectorAll('.explain-stage').filter((el) => !el.hidden && el.textContent === 'Allowlist (new projects)');
    assert.equal(hiddenCheck.length, 0);

    // Selecting apigee-edge in both apigee-proxy and apigee-checks modes uses plain English first before parenthetical policy names.
    for (const toolAccess of /** @type {const} */ (['apigee-proxy', 'apigee-checks'])) {
      const m = makeModel({ mcpServers: 2, toolAccess });
      m.ui.selected = 'apigee-edge';
      m.ui.tab = 'explain';
      inspector.update(m);
      const notes = inspector.el.querySelectorAll('.explain-catalog-note').map((el) => el.textContent).join(' ');
      assert.ok(notes.length > 40);
      assert.equal(/^(Out-of-Band Extension Processor \(ext_proc\)|Inbound AuthN|AuthZ \(|Data AuthZ)/.test(notes), false);
    }
  } finally {
    cleanup();
  }
});

test('Round 2 (#499): Explain displays location scope, deciding constraint, and multi-region trade-off across all 8 scope areas, plus Setup location tags', () => {
  const cleanup = setupFakeDom(1440);
  try {
    const root = /** @type {any} */ (document.createElement('div'));
    const { actions } = stubActions();
    const inspector = createInspector(root, actions);

    /** @param {Partial<import('../js/types.js').Inputs>} patch @param {import('../js/types.js').ComponentId | import('../js/types.js').PillarId} selected */
    const readScopeBox = (patch, selected) => {
      const m = makeModel(patch);
      m.ui.selected = selected;
      m.ui.tab = 'explain';
      inspector.update(m);
      const box = inspector.el.querySelector('.explain-scope');
      assert.ok(box && !box.hidden, `Expected visible .explain-scope for ${selected}`);
      return {
        text: box.textContent,
        badge: box.querySelector('.tag')?.textContent ?? '',
        tradeoff: box.querySelector('.scope-tradeoff')?.textContent ?? '',
        sourcesCount: inspector.el.querySelector('.explain-card .sources')?.textContent ?? '',
      };
    };

    // Bug 1: Secret Manager Global (Shared) vs Regional (Standby)
    const secGlobal = readScopeBox({ criticality: 'tier1', ov_secrets: 'opt2' }, 'secret-manager');
    assert.equal(secGlobal.badge, 'Global · Shared');
    assert.match(secGlobal.text, /99\.95% SLA/);
    assert.match(secGlobal.tradeoff, /automatic global replication/i);

    const secRegional = readScopeBox({ criticality: 'tier1', ov_secrets: 'opt1' }, 'secret-manager');
    assert.equal(secRegional.badge, 'Regional · Primary + standby');
    assert.match(secRegional.text, /us-central1 \+ us-east1/);
    assert.match(secRegional.tradeoff, /regional secrets enforce single-region custody/i);

    // Bug 2: Model Armor Direct REST (us multi-region) vs Gateway-attached (Regional standby)
    const armorMr = readScopeBox({ criticality: 'tier1', host: 'cloudrun', ov_guardrails: 'opt2' }, 'model-armor');
    assert.equal(armorMr.badge, 'Multi-region · Shared');
    assert.match(armorMr.text, /us multi-region/);
    assert.match(armorMr.tradeoff, /one us or eu template avoids duplicate regional templates/i);

    const armorGw = readScopeBox({ criticality: 'tier1' }, 'model-armor');
    assert.equal(armorGw.badge, 'Regional · Primary + standby');
    assert.match(armorGw.text, /exact same region as the gateway/i);

    // Bug 3: Sessions / Memory Bank US multi-region vs CMEK regional Runtime
    const memMr = readScopeBox({ host: 'cloudrun', multiRegion: 'multi', memoryMode: 'memory-bank' }, 'memory-bank');
    assert.equal(memMr.badge, 'Multi-region · Shared');
    assert.match(memMr.tradeoff, /no failover Service Level Agreement/i);

    const sesCmek = readScopeBox({ host: 'runtime', multiRegion: 'multi', encryption: 'cmek', ov_memory: 'opt3' }, 'sessions');
    assert.equal(sesCmek.badge, 'Regional · Primary + standby');
    assert.match(sesCmek.text, /CMEK or residency/);

    // Bug 4: Agent Search Global/MR vs RAG Engine Regional vs Data BQ/GCS split
    const searchMr = readScopeBox({ criticality: 'tier1', ragMode: 'vertex-ai-search' }, 'rag-grounding');
    assert.equal(searchMr.badge, 'Global · Shared');
    assert.match(searchMr.tradeoff, /99\.9% Search SLA/);

    const ragReg = readScopeBox({ criticality: 'tier1', ragMode: 'rag-engine' }, 'rag-grounding');
    assert.equal(ragReg.badge, 'Regional · Primary + standby');

    const dataSplit = readScopeBox({ criticality: 'tier1', googleData: true }, 'dest:data');
    assert.equal(dataSplit.badge, 'Multi-region · Shared');
    assert.match(dataSplit.tradeoff, /Cloud Storage.*BigQuery multi-region provides no regional outage/i);

    // Bug 5 & 6 & 7 & 8: Auth Manager, Catalog, Apigee, KMS/EKM, Sandbox, Online Eval, Identity
    const authMr = readScopeBox({ multiRegion: 'multi', mcpServers: 0, creds: 'own' }, 'auth-manager');
    assert.equal(authMr.badge, 'Multi-region · Shared');
    assert.match(authMr.tradeoff, /us and eu auth providers/i);

    const apigeeMr = readScopeBox({ criticality: 'tier1', mcpServers: 2, toolAccess: 'apigee-proxy' }, 'apigee-edge');
    assert.equal(apigeeMr.badge, 'Regional · Primary + standby');
    assert.match(apigeeMr.text, /2\+ regions/);

    const kmsReg = readScopeBox({ criticality: 'tier1', host: 'cloudrun', encryption: 'ekm' }, 'kms-ekm');
    assert.equal(kmsReg.badge, 'Regional · Primary + standby');
    assert.match(kmsReg.tradeoff, /matching keyrings in each region/i);

    const sbMr = readScopeBox({ criticality: 'tier1', sandbox: true, vpcsc: false }, 'sandbox-exec');
    assert.equal(sbMr.badge, 'Multi-region · Shared');
    const sbVpcsc = readScopeBox({ criticality: 'tier1', sandbox: true, vpcsc: true }, 'sandbox-exec');
    assert.equal(sbVpcsc.badge, 'Regional · Primary + standby');

    const evalOnline = readScopeBox({ criticality: 'tier1', evalMode: 'online-offline' }, 'eval-engine');
    assert.equal(evalOnline.badge, 'Regional · Primary + standby');
    assert.match(evalOnline.text, /Online Monitors are regional resources/);

    const runtimeTradeoff = readScopeBox({ criticality: 'tier1', host: 'runtime' }, 'deploy');
    assert.match(runtimeTradeoff.tradeoff, /us and eu endpoints/i);

    // Resilience pillar hides scopeBox (uses resilienceBox instead).
    const resModel = makeModel({ criticality: 'tier1' });
    resModel.ui.selected = 'resilience';
    resModel.ui.tab = 'explain';
    inspector.update(resModel);
    assert.equal(inspector.el.querySelector('.explain-scope')?.hidden, true);
    assert.equal(inspector.el.querySelector('.explain-resilience')?.hidden, false);

    // Setup tab displays shared ("run once (shared)") vs regional ("both regions") badges from step.locationScope.
    const setupModel = makeModel({ criticality: 'tier1', creds: 'own', ov_secrets: 'opt3' });
    setupModel.ui.tab = 'setup';
    inspector.update(setupModel);
    const stepCards = inspector.el.querySelectorAll('.step');
    const smStep = stepCards.find((s) => s.dataset.step === 'secret-manager');
    const gwInStep = stepCards.find((s) => s.dataset.step === 'gateway-in');
    assert.ok(smStep && smStep.textContent.includes('run once (shared)'));
    assert.ok(gwInStep && gwInStep.textContent.includes('both regions'));

    const regSecretSetup = makeModel({ criticality: 'tier1', creds: 'own', ov_secrets: 'opt2' });
    regSecretSetup.ui.tab = 'setup';
    inspector.update(regSecretSetup);
    const regSmStep = inspector.el.querySelectorAll('.step').find((s) => s.dataset.step === 'secret-manager');
    assert.ok(regSmStep && regSmStep.textContent.includes('both regions'));
  } finally {
    cleanup();
  }
});

test('R4R-1: Explain spanner-dr sources instance configs and SLAs from plan.scopes without US/EU leaks', () => {
  const cleanup = setupFakeDom(1440);
  try {
    const root = /** @type {any} */ (document.createElement('div'));
    const { actions } = stubActions();
    const inspector = createInspector(root, actions);

    const inspectSpanner = (/** @type {Partial<import('../js/types.js').Inputs>} */ patch) => {
      const m = makeModel({ criticality: 'tier1', ...patch });
      m.ui.selected = 'spanner-dr';
      m.ui.tab = 'explain';
      inspector.update(m);
      return {
        note: inspector.el.querySelector('.explain-catalog-note')?.textContent ?? '',
        scope: inspector.el.querySelector('.explain-scope')?.textContent ?? '',
      };
    };

    const us = inspectSpanner({ region: 'us-central1' });
    assert.match(us.note, /Firestore nam5/);
    assert.match(us.note, /Cloud Spanner \(nam3 or nam6\)/);
    assert.equal(/\beur[3567]\b/.test(`${us.note} ${us.scope}`), false);

    const usEast4 = inspectSpanner({ region: 'us-east4' });
    assert.match(usEast4.note, /Firestore nam7/);
    assert.match(usEast4.note, /Cloud Spanner \(nam3\)/);
    assert.equal(/\beur[3567]\b/.test(`${usEast4.note} ${usEast4.scope}`), false);

    const eu = inspectSpanner({ region: 'europe-west4', dataResidency: true });
    assert.match(eu.note, /Firestore eur3/);
    assert.match(eu.note, /Cloud Spanner \(eur3 \(or eur7\)\)/);
    assert.match(eu.note, /Do not add the optional read-only replicas outside the EU\./);
    assert.equal(/\b(?:nam[3567]|eur[56])\b/.test(`${eu.note} ${eu.scope}`), false);

    for (const region of ['europe-west2', 'asia-southeast1']) {
      const reg = inspectSpanner({ region });
      assert.match(reg.note, /regional Firestore/i);
      assert.match(reg.note, /regional Cloud Spanner/i);
      assert.match(reg.note, />=99\.99% Regional/);
      assert.equal(/\b(?:nam[3567]|eur[3567])\b/.test(`${reg.note} ${reg.scope}`), false);
    }
  } finally {
    cleanup();
  }
});

test('R4R-2: Requirements & Explain surface auto-promoted state and all PillarRecommendation.autoAdjusted rules cleanly', () => {
  const cleanup = setupFakeDom(1440);
  try {
    const inspRoot = /** @type {any} */ (document.createElement('div'));
    const { actions, changes } = stubActions();
    const form = createForm(actions);
    const inspector = createInspector(inspRoot, actions);

    // 1. Tier 1 auto-promotes memoryMode='sessions' to Cloud Spanner / Firestore across all hosts.
    const t1CloudRun = makeModel({ criticality: 'tier1', host: 'cloudrun', memoryMode: 'sessions' });
    assert.match(groupSummary('tools', t1CloudRun.now.inputs, t1CloudRun.now), /^Spanner \/ Firestore \(auto\)/);
    form.update(t1CloudRun);

    const memRow = form.el.querySelector('[data-field="memoryMode"]');
    assert.ok(memRow);
    assert.equal(memRow.classList.contains('is-auto-adjusted'), true);
    const extBtn = memRow.querySelectorAll('.seg-option').find((b) => b.dataset.value === 'external-dr');
    assert.equal(extBtn?.querySelector('.choice-badge')?.textContent, 'Recommended for your inputs');
    const autoNote = memRow.querySelector('.field-auto-note');
    assert.ok(autoNote && !autoNote.hidden);
    assert.match(autoNote.textContent, /Recommended \(External State DR\)/);

    const keepBtn = autoNote.querySelector('.field-auto-override');
    assert.ok(keepBtn);
    keepBtn.click();
    assert.deepEqual(changes.at(-1)?.patch, { ov_memory: 'opt3' });

    // 2. When explicitly overridden back to Sessions (`ov_memory: 'opt3'`), Requirements marks Recommended + Your override.
    const overridden = makeModel({ criticality: 'tier1', host: 'cloudrun', memoryMode: 'sessions', ov_memory: 'opt3' });
    form.update(overridden);
    const sesBtn = memRow.querySelectorAll('.seg-option').find((b) => b.dataset.value === 'sessions');
    assert.equal(extBtn?.querySelector('.choice-badge')?.textContent, 'Recommended for your inputs');
    assert.equal(sesBtn?.querySelector('.choice-badge')?.textContent, 'Your override');
    assert.match(autoNote.textContent, /Your override:/);

    // 3. Explain keeps memory-auto-promoted-spanner inline (both .explain-auto-card and info check in .findings).
    t1CloudRun.ui.selected = 'memory';
    t1CloudRun.ui.tab = 'explain';
    inspector.update(t1CloudRun);
    const autoCard = inspector.el.querySelector('.explain-auto-card');
    assert.ok(autoCard && !inspector.el.querySelector('.explain-auto-slot')?.hidden);
    assert.match(autoCard.textContent, /Auto-promoted \(External State DR\)/);
    const explainChecks = inspector.el.querySelector('.findings')?.textContent ?? '';
    assert.match(explainChecks, /Managed state auto-promoted/i);

    // 4. Generalised autoAdjusted rules (non-ADK auth fallback + HCV EKM fallback) surface in Requirements & Explain.
    const nonAdk = makeModel({ host: 'runtime', framework: 'langgraph', creds: 'own' });
    form.update(nonAdk);
    const fwRow = form.el.querySelector('[data-field="framework"]');
    assert.equal(fwRow?.classList.contains('is-auto-adjusted'), true);
    nonAdk.ui.selected = 'identity';
    nonAdk.ui.tab = 'explain';
    inspector.update(nonAdk);
    assert.match(inspector.el.querySelector('.explain-auto-card')?.textContent ?? '', /Auto-fallback/);
    assert.match(inspector.el.querySelector('.findings')?.textContent ?? '', /Auth Manager.*ADK/i);

    const hcvEkm = makeModel({ secretsStack: 'hashicorp-vault', encryption: 'ekm' });
    form.update(hcvEkm);
    const secRow = form.el.querySelector('[data-field="secretsStack"]');
    assert.equal(secRow?.classList.contains('is-auto-adjusted'), true);
    const gcpSecBtn = secRow?.querySelectorAll('.seg-option').find((b) => b.dataset.value === 'gcp-native');
    const hcvSecBtn = secRow?.querySelectorAll('.seg-option').find((b) => b.dataset.value === 'hashicorp-vault');
    assert.equal(gcpSecBtn?.querySelector('.choice-badge')?.textContent, 'Recommended for your inputs');
    assert.equal(hcvSecBtn?.querySelector('.choice-badge')?.textContent, 'Not an EKM partner');
  } finally {
    cleanup();
  }
});
