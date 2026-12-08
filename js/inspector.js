// @ts-check
/**
 * The Right Architect Inspector. Five views of one reference architecture:
 * Blueprint (posture + 10 prescriptive pillars), Explain (24 unique ComponentIds + owning pillar #1/#2/#3 options),
 * Compare (Pin Baseline + What-If triggers + delta diff), Checks (with 1-click fixes), Setup (37 ordered steps).
 */
import { fieldView } from './controls.js';
import { h, icon, replace, setText } from './dom.js';
import { WHAT_IF_PRESETS } from './examples.js';
import { fieldFor, pillarOverrideKey } from './fields.js';
import { haveTick } from './form.js';
import { linkTerms, setTermText } from './glossary-view.js';
import {
  COMPONENT_INFO,
  COVER_NAMES,
  DEST_NODES,
  LEVEL_WORDS,
  MARK_WORDS,
  PART_NAMES,
  PILLAR_IDS,
  PILLAR_NAMES,
  STAGE_WORDS,
  VERDICT_WORDS,
  capitalize,
  count,
  nodesOf,
  pillarOfComponent,
} from './names.js';
import { firstDoc, sourcesToggle, uniqueIds } from './sources-view.js';

/**
 * @typedef {import('./types.js').Model} Model
 * @typedef {import('./types.js').Actions} Actions
 * @typedef {import('./types.js').InspectorTab} InspectorTab
 * @typedef {import('./types.js').Check} Check
 * @typedef {import('./types.js').Level} Level
 * @typedef {import('./types.js').PillarId} PillarId
 * @typedef {import('./types.js').PillarOption} PillarOption
 * @typedef {import('./types.js').PillarRecommendation} PillarRecommendation
 * @typedef {import('./types.js').PartId} PartId
 * @typedef {import('./types.js').HavePart} HavePart
 * @typedef {import('./types.js').ComponentId} ComponentId
 * @typedef {import('./types.js').ComponentInfo} ComponentInfo
 * @typedef {import('./types.js').InputKey} InputKey
 * @typedef {import('./types.js').SourceId} SourceId
 * @typedef {import('./types.js').Step} Step
 * @typedef {import('./types.js').Destination} Destination
 * @typedef {import('./types.js').View} View
 */

/** @type {{ id: InspectorTab, label: string }[]} */
const TABS = [
  { id: 'blueprint', label: 'Blueprint' },
  { id: 'explain', label: 'Explain' },
  { id: 'compare', label: 'Compare' },
  { id: 'checks', label: 'Checks' },
  { id: 'setup', label: 'Setup' },
];

/** @type {Record<Level, 'error' | 'warning' | 'info'>} */
const LEVEL_ICON = { error: 'error', warn: 'warning', info: 'info' };

/** @type {Record<Step['scope'], string>} */
const SCOPE_WORDS = { project: 'once per project', agent: 'for this agent' };

/** @type {Record<import('./types.js').Command['tool'], string>} */
const TOOL_WORDS = { gcloud: 'Command line', file: 'File', python: 'Python', rest: 'REST call', none: 'No command' };

/** @type {Record<1|2|3, string>} */
const RANK_LABEL = { 1: '#1 Best Fit', 2: '#2 Runner-up', 3: '#3 Fallback' };

/** The SVG pillar tone class per pillar, matching styles.css tokens. */
/** @type {Record<PillarId, string>} */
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

/** Project-level `have` parts that belong to a pillar's setup steps. */
/** @type {Partial<Record<PillarId, HavePart[]>>} */
const PILLAR_HAVE = {
  gateway: ['gatewayOut', 'gatewayIn'],
  guardrails: ['armor', 'governance'],
};

/** The inputs most relevant when clicking each of the 32 diagram components. */
/** @type {Partial<Record<ComponentId, InputKey[]>>} */
const NODE_INPUTS = {
  caller: ['callers', 'creds'],
  'idp-byo': ['idpStack'],
  'cloud-armor': ['host', 'criticality', 'untrusted'],
  'global-alb': ['multiRegion', 'criticality', 'host'],
  'gke-mcg': ['multiRegion', 'criticality', 'host'],
  'cloudrun-facade': ['multiRegion', 'criticality', 'host'],
  'apigee-edge': ['apis', 'actions', 'host'],
  'gateway-in': ['host', 'framework', 'privateDest'],
  'gateway-out': ['host', 'framework', 'privateDest'],
  'access-uap': ['mcpServers', 'otherAgents', 'apis', 'host'],
  'model-armor': ['untrusted', 'sensitivity', 'host', 'allowPreview'],
  'semantic-gov': ['enableGovernance', 'actions', 'allowPreview', 'privateDest'],
  compute: ['host', 'framework', 'region', 'criticality'],
  identity: ['host', 'idpStack'],
  'auth-manager': ['creds', 'secretsStack', 'framework', 'host'],
  'secret-manager': ['secretsStack', 'creds', 'dataResidency', 'encryption'],
  'hashicorp-vault': ['secretsStack', 'encryption', 'privateDest'],
  'kms-ekm': ['encryption', 'dataResidency'],
  sessions: ['memoryMode', 'dataResidency', 'encryption'],
  'memory-bank': ['memoryMode', 'dataResidency', 'encryption'],
  'spanner-dr': ['memoryMode', 'multiRegion', 'criticality', 'encryption'],
  'tools-mcp': ['mcpServers', 'privateDest', 'creds', 'actions'],
  'dest:a2a': ['otherAgents', 'privateDest', 'actions'],
  'dest:api': ['apis', 'creds', 'privateDest', 'actions'],
  'sandbox-exec': ['sandbox', 'privateDest'],
  catalog: ['mcpServers', 'otherAgents', 'apis', 'host'],
  'rag-grounding': ['ragMode', 'googleData', 'dataResidency', 'encryption', 'idpStack'],
  'model-endpoint': ['modelMode', 'dataResidency', 'region'],
  'dest:data': ['googleData', 'sensitivity', 'vpcsc'],
  'eval-engine': ['evalMode', 'framework'],
  'cloud-trace-log': ['evalMode', 'siemStack', 'framework'],
  'log-router-pubsub': ['siemStack', 'evalMode', 'criticality'],
  'external-siem': ['siemStack', 'evalMode', 'criticality'],
};

/**
 * @param {ComponentId | PillarId | string | null | undefined} id
 * @returns {id is PillarId}
 */
function isPillarId(id) {
  return Boolean(id && PILLAR_IDS.includes(/** @type {PillarId} */ (id)));
}

/**
 * Derives a clicked component's own launch stage from authoritative plan decisions/sources rather than inheriting a sibling option's stage.
 * @param {ComponentInfo | null} component
 * @param {import('./types.js').Plan} plan
 * @param {import('./types.js').Stage} fallbackStage
 * @returns {import('./types.js').Stage}
 */
function componentStage(component, plan, fallbackStage) {
  if (!component) return fallbackStage;
  if (component.id === 'auth-manager') return plan.decisions.auth.availability.stage;
  if (component.id === 'identity') return plan.decisions.identity.availability.stage;
  if (component.id === 'semantic-gov') return plan.decisions.governance.availability.stage;
  if (component.id === 'model-armor') return plan.decisions.armor.availability.stage === 'unstated' ? 'ga' : plan.decisions.armor.availability.stage;
  if (component.id === 'access-uap') return plan.decisions.access.availability.stage;
  if (component.id === 'gateway-in') return plan.decisions.gatewayIn.availability.stage;
  if (component.id === 'gateway-out') return plan.decisions.gatewayOut.availability.stage;
  if (component.id === 'catalog') return plan.decisions.registry.availability.stage;
  if (component.id === 'cloud-trace-log') return plan.decisions.telemetry.availability.stage;
  if (component.id === 'rag-grounding') {
    if (plan.inputs.ragMode === 'rag-engine') {
      const gaRegions = new Set(['us-central1', 'us-east4', 'europe-west3', 'europe-west4']);
      return gaRegions.has(plan.inputs.region) ? 'ga' : 'preview';
    }
    return 'ga';
  }
  if (/\(Limited Preview/i.test(component.product)) return 'limited';
  if (/\(Preview\)/i.test(component.product) || component.sources.some((s) => s === 'gov-preview')) return 'preview';
  if (component.id === 'hashicorp-vault' || component.id === 'external-siem') return 'unstated';
  if (component.id === 'compute' || component.id === 'model-endpoint') return fallbackStage;
  const doc = firstDoc(component.sources);
  if (!doc) return 'unstated';
  if (doc.stage === 'Preview') return 'preview';
  return 'ga';
}

/**
 * Resolves which diagram target a check or step belongs to for highlighting and click-to-Explain.
 * @param {PillarId | undefined} pillar
 * @param {PartId | undefined} part
 * @returns {ComponentId | PillarId | undefined}
 */
function targetNode(pillar, part) {
  if (pillar) return pillar;
  return part ? nodesOf(part)[0] : undefined;
}

/**
 * A small "Source" button that opens the quotes in a floating panel.
 * @param {SourceId[]} ids
 * @param {Actions} actions
 * @returns {HTMLElement}
 */
export function sourceButton(ids, actions) {
  const button = h('button', {
    type: 'button',
    class: 'source-button',
    'aria-expanded': 'false',
    'aria-label': 'Show the source',
    title: 'Where this comes from',
    text: 'Source',
    onclick: (/** @type {Event} */ event) => {
      event.stopPropagation();
      actions.showSources(button, ids);
    },
  });
  return button;
}

/**
 * One check as a list item: level, title, text, target pillar, fixes and source.
 * @param {Check} check
 * @param {Actions} actions
 * @param {{ compact?: boolean, noFixes?: boolean }} [options]
 * @returns {HTMLElement}
 */
export function checkItem(check, actions, options = {}) {
  const text = h('p', { class: 'check-text' });
  text.append(...linkTerms(check.text, actions));
  const node = targetNode(check.pillar, check.part);
  const label = check.pillar ? PILLAR_NAMES[check.pillar].short : check.part ? PART_NAMES[check.part].plain : '';
  const partButton =
    node && label && !options.noFixes
      ? h('button', {
          type: 'button',
          class: 'chip check-part',
          text: label,
          title: `Explain ${label.toLowerCase()}`,
          onclick: () => actions.select(node),
        })
      : null;
  const fixes = options.noFixes
    ? []
    : check.fixes.map((fix) =>
        h('button', {
          type: 'button',
          class: 'btn-tonal check-fix',
          text: fix.label,
          onclick: (/** @type {Event} */ event) => {
            event.stopPropagation();
            actions.change(fix.patch, { label: fix.label });
          },
        }),
      );
  const sources = sourcesToggle('Source');
  sources.set(check.sources);
  const item = h(
    'li',
    { class: `finding is-${check.level}${options.compact ? ' is-compact' : ''}`, dataset: { check: check.id, pillar: node ?? '' } },
    h('span', { class: 'check-icon', 'aria-hidden': 'true' }, icon(LEVEL_ICON[check.level])),
    h(
      'div',
      { class: 'check-body' },
      h('span', { class: 'check-level', text: capitalize(LEVEL_WORDS[check.level].one) }),
      h('h3', { class: 'check-title', text: check.title }),
      text,
      fixes.length || partButton ? h('div', { class: 'check-actions' }, ...fixes, partButton) : null,
      sources.el,
    ),
  );
  if (node && !options.noFixes) {
    item.addEventListener('pointerenter', () => actions.highlight(node));
    item.addEventListener('pointerleave', () => actions.highlight(null));
  }
  return item;
}

/**
 * A short list of inputs, shown beside an explanation so a value can be changed where it is explained.
 * The controls are rebuilt only when the list of inputs changes, so focus survives every update.
 * @param {Actions} actions
 */
function inlineInputs(actions) {
  const el = h('div', { class: 'inline-inputs' });
  /** @type {View[]} */
  let views = [];
  let shown = '';
  return {
    el,
    /**
     * @param {InputKey[]} keys
     * @param {Model} model
     * @returns {boolean} true when at least one input is shown
     */
    update(keys, model) {
      const wanted = keys.filter((key) => key !== 'have' && !key.startsWith('ov_'));
      const signature = wanted.join(',');
      if (signature !== shown) {
        shown = signature;
        views = wanted.map((key) => fieldView(fieldFor(key), actions));
        el.replaceChildren(...views.map((view) => view.el));
      }
      for (const view of views) view.update(model);
      el.hidden = views.length === 0;
      return views.length > 0;
    },
  };
}

/**
 * A row of buttons separated by dots, rebuilt only when its contents change.
 * @param {HTMLElement} el
 * @param {string} lead
 * @param {{ key: string, label: string, title?: string, onPick: () => void }[]} items
 */
function setLinks(el, lead, items) {
  const signature = `${lead}|${items.map((item) => `${item.key}:${item.label}`).join('|')}`;
  if (el.dataset.links === signature) return;
  el.dataset.links = signature;
  /** @type {(Node | string)[]} */
  const nodes = [h('span', { class: 'links-lead', text: lead })];
  items.forEach((item, index) => {
    if (index > 0) nodes.push(h('span', { class: 'links-sep', 'aria-hidden': 'true', text: ' · ' }));
    nodes.push(h('button', { type: 'button', class: 'link-button', text: item.label, title: item.title ?? '', onclick: item.onPick }));
  });
  el.replaceChildren(...nodes);
}

/**
 * @param {Actions} actions
 * @returns {View & { highlight: (node: ComponentId | PillarId | null) => void }}
 */
export function createInspector(actions) {
  /** @type {Model | null} */
  let model = null;
  /** @type {ComponentId | PillarId | null} */
  let litNode = null;

  // ----- tabs -----
  const badge = h('span', { class: 'tab-badge', hidden: true });
  const compareDot = h('span', { class: 'tab-dot', title: 'Baseline pinned', hidden: true });
  const tabButtons = TABS.map((tab) =>
    h(
      'button',
      {
        type: 'button',
        class: 'insp-tab',
        role: 'tab',
        id: `insp-tab-${tab.id}`,
        'aria-controls': `view-${tab.id}`,
        dataset: { tab: tab.id },
        onclick: () => actions.setUi({ tab: tab.id }),
      },
      tab.label,
      tab.id === 'compare' ? compareDot : null,
      tab.id === 'checks' ? badge : null,
    ),
  );
  const tabList = h('div', { class: 'insp-tabs', role: 'tablist', 'aria-label': 'Details' }, ...tabButtons);
  const collapseBtn = h(
    'button',
    {
      type: 'button',
      class: 'icon-button inspector-close',
      'aria-label': 'Collapse inspector panel',
      title: 'Collapse inspector panel',
      onclick: () => actions.toggleRight(),
    },
    icon('panelRight'),
  );
  tabList.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    const index = TABS.findIndex((tab) => tab.id === model?.ui.tab);
    const next = TABS[(index + (event.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
    if (!next) return;
    event.preventDefault();
    actions.setUi({ tab: next.id });
    tabButtons[TABS.indexOf(next)]?.focus();
  });

  // ----- Plan: posture + 8 prescriptive pillars -----
  const postureCrit = h('span', { class: 'posture-crit' });
  const postureTopo = h('span', { class: 'tag posture-topo' });
  const postureHa = h('span', { class: 'tag posture-ha', hidden: true });
  const postureRpo = h('span', { class: 'posture-target' });
  const postureRto = h('span', { class: 'posture-target' });
  const postureNote = h('p', { class: 'posture-note' });
  const postureSla = h('p', { class: 'posture-sla' });
  const postureGap = h('p', { class: 'posture-gap', hidden: true });
  const posturePattern = h('p', { class: 'posture-pattern', hidden: true });
  const postureSourcesSlot = h('span', { class: 'posture-sources' });
  const postureCard = h(
    'section',
    { class: 'posture-card', 'aria-label': 'Criticality and resilience posture' },
    h('div', { class: 'posture-head' }, postureCrit, h('div', { class: 'posture-badges' }, postureTopo, postureHa)),
    h('div', { class: 'posture-targets' }, postureRpo, postureRto),
    postureNote,
    postureSla,
    postureGap,
    posturePattern,
    h(
      'div',
      { class: 'posture-foot' },
      h('button', {
        type: 'button',
        class: 'link-button',
        text: 'Inspect HA and DR',
        onclick: () => actions.select('resilience'),
      }),
      postureSourcesSlot,
    ),
  );

  const pillarList = h('ol', { class: 'pillar-list' });
  /** @type {Map<PillarId, { item: HTMLElement, btn: HTMLElement, mark: HTMLElement, verdict: HTMLElement, stage: HTMLElement, choice: HTMLElement, runner: HTMLElement }>} */
  const pillarRows = new Map();
  for (const pillar of PILLAR_IDS) {
    const mark = h('span', { class: 'mark', 'aria-hidden': 'true' });
    const verdict = h('span', { class: 'tag pillar-verdict' });
    const stage = h('span', { class: 'tag pillar-stage', hidden: true });
    const choice = h('span', { class: 'pillar-choice' });
    const runner = h('span', { class: 'pillar-runner' });
    const btn = h(
      'button',
      {
        type: 'button',
        class: `pillar-row ${PILLAR_TONE[pillar]}`,
        dataset: { pillar },
        onclick: () => actions.select(pillar),
      },
      mark,
      h(
        'span',
        { class: 'pillar-main' },
        h('span', { class: 'pillar-top' }, h('span', { class: 'pillar-name', text: PILLAR_NAMES[pillar].title }), h('span', { class: 'pillar-badges' }, verdict, stage)),
        choice,
        runner,
      ),
      icon('chevron'),
    );
    btn.addEventListener('pointerenter', () => actions.highlight(pillar));
    btn.addEventListener('pointerleave', () => actions.highlight(null));
    btn.addEventListener('focus', () => actions.highlight(pillar));
    btn.addEventListener('blur', () => actions.highlight(null));
    const item = h('li', { class: 'pillar-item', dataset: { pillar } }, btn);
    pillarRows.set(pillar, { item, btn, mark, verdict, stage, choice, runner });
    pillarList.append(item);
  }
  const blueprintView = h(
    'div',
    { class: 'inspector-view', id: 'view-blueprint', role: 'tabpanel', 'aria-labelledby': 'insp-tab-blueprint' },
    postureCard,
    h('h2', { class: 'view-title plan-pillars-title', text: 'Ten architectural pillars' }),
    pillarList,
  );

  /** @param {Model} next */
  function renderBlueprint(next) {
    const { resilience, pillarOrder, pillars, inputs } = next.now;
    const litPillar = litNode ? pillarOfComponent(litNode, inputs) : null;
    setText(postureCrit, resilience.criticalityLabel);
    setText(postureTopo, resilience.topologyLabel);
    postureHa.hidden = resilience.haMode === 'single-region';
    if (!postureHa.hidden) {
      setText(postureHa, resilience.haLabel);
      postureHa.className = `tag posture-ha is-${resilience.haMode}`;
    }
    setText(postureRpo, `Blueprint RPO: ${resilience.rpoTarget}`);
    setText(postureRto, `RTO: ${resilience.rtoTarget}`);
    setText(postureNote, resilience.blueprintNote);
    setText(postureSla, `Verified SLA: ${resilience.verifiedSla}`);
    postureGap.hidden = !resilience.drGapNote;
    if (resilience.drGapNote) setText(postureGap, resilience.drGapNote);
    const showPattern = resilience.haMode === 'customer-engineered' && Boolean(resilience.compensatingPattern);
    posturePattern.hidden = !showPattern;
    if (showPattern && resilience.compensatingPattern) {
      setTermText(posturePattern, `Compensating HA/DR: ${resilience.compensatingPattern}`, actions);
    }
    const srcSig = resilience.sources.join(',');
    if (postureSourcesSlot.dataset.sources !== srcSig) {
      postureSourcesSlot.dataset.sources = srcSig;
      postureSourcesSlot.replaceChildren(sourceButton(resilience.sources, actions));
    }

    for (const pillar of pillarOrder) {
      const row = pillarRows.get(pillar);
      const rec = pillars[pillar];
      if (!row || !rec) continue;
      const isRec = rec.verdict === 'recommended';
      row.mark.className = `mark ${isRec ? 'mark-needed' : 'mark-not-needed'} ${PILLAR_TONE[pillar]}`;
      setText(row.verdict, VERDICT_WORDS[rec.verdict]);
      row.verdict.className = `tag pillar-verdict ${isRec ? 'is-recommended' : 'is-deferred'}`;
      const opt = rec.selectedOption;
      const showStage = isRec && (opt.stage === 'preview' || opt.stage === 'limited');
      row.stage.hidden = !showStage;
      if (showStage) {
        setText(row.stage, STAGE_WORDS[opt.stage]);
        row.stage.className = `tag pillar-stage is-${opt.stage}`;
      }
      setText(row.choice, isRec ? opt.name : /^defer\b/i.test(rec.deferTrigger) ? rec.deferTrigger : `Defer until ${rec.deferTrigger}`);
      const runnerUp = rec.options.find((item) => item.id !== opt.id && item.available) ?? rec.options[1];
      row.runner.hidden = !runnerUp;
      if (runnerUp) {
        setText(row.runner, `#${runnerUp.rank} alternative: ${runnerUp.shortName}`);
      }
      row.item.classList.toggle('is-deferred', !isRec);
      row.item.classList.toggle('is-lit', litPillar === pillar);
    }
  }

  // ----- Explain: one pillar or component -----
  const back = h(
    'button',
    { type: 'button', class: 'link-button explain-back', onclick: () => actions.select(null) },
    icon('chevron'),
    'All ten pillars',
  );

  const indexList = h('ul', { class: 'part-index' });
  /** @type {Map<PillarId, { row: HTMLElement, mark: HTMLElement, status: HTMLElement }>} */
  const indexRows = new Map();
  for (const pillar of PILLAR_IDS) {
    const mark = h('span', { class: 'mark', 'aria-hidden': 'true' });
    const status = h('span', { class: 'part-index-status' });
    const row = h(
      'button',
      {
        type: 'button',
        class: `part-index-row ${PILLAR_TONE[pillar]}`,
        onclick: () => actions.select(pillar),
      },
      mark,
      h('span', { class: 'part-index-name' }, PILLAR_NAMES[pillar].title, h('span', { class: 'part-index-product', text: PILLAR_NAMES[pillar].line })),
      status,
    );
    row.addEventListener('pointerenter', () => actions.highlight(pillar));
    row.addEventListener('pointerleave', () => actions.highlight(null));
    indexRows.set(pillar, { row, mark, status });
    indexList.append(h('li', null, row));
  }
  const emptyExplain = h(
    'div',
    { class: 'explain-empty' },
    h('h2', { class: 'view-title', text: 'Ten architectural pillars' }),
    h('p', { class: 'view-hint', text: 'Select any pillar or box in the diagram to inspect options, Service Level Agreements (SLA), and trade-offs.' }),
    indexList,
  );

  const headMark = h('span', { class: 'mark', 'aria-hidden': 'true' });
  const title = h('h2', { class: 'explain-title' });
  const verdictTag = h('span', { class: 'tag explain-verdict' });
  const stageTag = h('span', { class: 'tag explain-stage' });
  const componentMeta = h('p', { class: 'explain-product', hidden: true });
  const what = h('p', { class: 'explain-what' });
  const componentPillarBar = h('div', { class: 'explain-component-pillar', hidden: true });
  const slaLine = h('p', { class: 'explain-sla' });
  const deferBanner = h('p', { class: 'explain-defer', hidden: true });
  const resilienceBox = h('div', { class: 'explain-resilience', hidden: true });

  const optionsHead = h('div', { class: 'explain-options-head' });
  const optionsTitle = h('h3', { class: 'section-label', text: 'Ranked options' });
  const resetAutoBtn = h('button', {
    type: 'button',
    class: 'link-button',
    text: 'Reset to Automatic (#1)',
    hidden: true,
    onclick: () => {
      const node = model?.ui.selected;
      const pillar = node ? pillarOfComponent(node, model?.now.inputs) : null;
      const key = pillar ? pillarOverrideKey(pillar) : null;
      if (pillar && key) actions.change(/** @type {any} */ ({ [key]: 'auto' }), { label: `${PILLAR_NAMES[pillar].short}: automatic` });
    },
  });
  optionsHead.append(optionsTitle, resetAutoBtn);
  const optionsList = h('ul', { class: 'option-list' });
  const deferActionSlot = h('div', { class: 'explain-defer-action', hidden: true });

  const guideBox = h('div', { class: 'explain-guide' });
  const providesText = h('p', { class: 'guide-text' });
  const whenText = h('p', { class: 'guide-text' });
  const whenNotText = h('p', { class: 'guide-text' });
  guideBox.append(
    h('h3', { class: 'section-label', text: 'What it provides' }),
    providesText,
    h('h3', { class: 'section-label', text: 'When to use it' }),
    whenText,
    h('h3', { class: 'section-label', text: 'When not to use it' }),
    whenNotText,
  );

  const changeHead = h('h3', { class: 'section-label', text: 'Change it here' });
  const controls = inlineInputs(actions);
  const haveSlot = h('div', { class: 'explain-have-slot', hidden: true });
  /** @type {Map<HavePart, View>} */
  const haveTicks = new Map();

  const covers = h('ul', { class: 'dest-covers' });
  const partChecks = h('ul', { class: 'findings is-inline' });
  const explainSources = sourcesToggle('Sources');
  const onPath = h('p', { class: 'explain-links' });
  const toSetUp = h('p', { class: 'explain-links' });

  const catalogNote = h('p', { class: 'explain-defer explain-catalog-note', hidden: true });
  const card = h(
    'div',
    { class: 'explain-card' },
    h('div', { class: 'explain-head' }, headMark, title, h('span', { class: 'explain-tags' }, verdictTag, stageTag)),
    componentMeta,
    what,
    componentPillarBar,
    catalogNote,
    slaLine,
    deferBanner,
    resilienceBox,
    covers,
    optionsHead,
    optionsList,
    deferActionSlot,
    partChecks,
    guideBox,
    changeHead,
    controls.el,
    haveSlot,
    explainSources.el,
    h('div', { class: 'explain-foot' }, onPath, toSetUp),
  );
  const explainView = h(
    'div',
    { class: 'inspector-view', id: 'view-explain', role: 'tabpanel', 'aria-labelledby': 'insp-tab-explain' },
    back,
    emptyExplain,
    card,
  );

  /** Which step to bring into view when the Setup tab next shows. */
  let wantedStep = '';

  /**
   * Builds one option card inside the Explain tab (#1 / #2 / #3).
   * @param {PillarRecommendation} rec
   * @param {PillarOption} opt
   * @param {Actions} actions
   */
  function optionCard(rec, opt, actions) {
    const pillar = rec.pillar;
    const isSelected = rec.verdict === 'recommended' && opt.id === rec.selectedOption.id;
    const ovKey = pillarOverrideKey(pillar);

    const summary = h('p', { class: 'option-summary' });
    setTermText(summary, opt.summary, actions);

    const pros = opt.pros.length
      ? h(
          'ul',
          { class: 'option-points is-pros' },
          ...opt.pros.map((text) => {
            const li = h('li', null, '+ ');
            li.append(...linkTerms(text, actions));
            return li;
          }),
        )
      : null;
    const cons = opt.cons.length
      ? h(
          'ul',
          { class: 'option-points is-cons' },
          ...opt.cons.map((text) => {
            const li = h('li', null, '- ');
            li.append(...linkTerms(text, actions));
            return li;
          }),
        )
      : null;

    /** @type {HTMLElement | null} */
    let actionEl = null;
    if (isSelected) {
      actionEl = h('span', { class: 'tag is-active-choice', text: 'Current choice' });
    } else if (ovKey) {
      const targetVal = `opt${opt.rank}`;
      actionEl = h('button', {
        type: 'button',
        class: 'btn-tonal option-pick',
        text: `Choose #${opt.rank}`,
        disabled: !opt.available,
        title: opt.unavailableReason ?? `Use ${opt.shortName}`,
        onclick: () => actions.change(/** @type {any} */ ({ [ovKey]: targetVal }), { label: `${PILLAR_NAMES[pillar].short}: ${opt.shortName}` }),
      });
    } else if (opt.selectPatch) {
      const patch = opt.selectPatch;
      actionEl = h('button', {
        type: 'button',
        class: 'btn-tonal option-pick',
        text: 'Switch to this option',
        disabled: !opt.available,
        title: opt.unavailableReason ?? `Switch inputs to ${opt.shortName}`,
        onclick: () => actions.change(patch, { label: `Switch to ${opt.shortName}` }),
      });
    }

    const stageLabel = opt.stage === 'ga' || opt.stage === 'unstated' ? '' : STAGE_WORDS[opt.stage];
    return h(
      'li',
      { class: `option-card${isSelected ? ' is-selected' : ''}${opt.available ? '' : ' is-unavailable'}` },
      h(
        'div',
        { class: 'option-head' },
        h('span', { class: `option-rank is-rank-${opt.rank}`, text: RANK_LABEL[opt.rank] }),
        h('span', { class: 'option-name', text: opt.name }),
        stageLabel ? h('span', { class: `tag is-${opt.stage}`, text: stageLabel }) : null,
      ),
      summary,
      !opt.available && opt.unavailableReason ? h('p', { class: 'option-blocked', text: opt.unavailableReason }) : null,
      h('p', { class: 'option-sla', text: `SLA: ${opt.sla}` }),
      pros,
      cons,
      h('div', { class: 'option-foot' }, actionEl, opt.sources.length ? sourceButton(opt.sources, actions) : null),
    );
  }

  /**
   * Renders Explain for either a clicked PillarId or a specific ComponentId (showing component details + owning pillar).
   * @param {PillarId} pillar
   * @param {ComponentInfo | null} component
   * @param {Model} next
   */
  function renderExplainTarget(pillar, component, next) {
    const rec = next.now.pillars[pillar];
    const { plan, steps, checks, resilience, inputs } = next.now;
    const isRec = rec.verdict === 'recommended';
    const opt = rec.selectedOption;

    headMark.className = `mark ${isRec ? 'mark-needed' : 'mark-not-needed'} ${PILLAR_TONE[pillar]}`;
    setText(title, component ? component.title : PILLAR_NAMES[pillar].title);
    setText(verdictTag, VERDICT_WORDS[rec.verdict]);
    verdictTag.className = `tag explain-verdict ${isRec ? 'is-recommended' : 'is-deferred'}`;
    const shownStage = componentStage(component, plan, opt.stage);
    setText(stageTag, STAGE_WORDS[shownStage]);
    stageTag.className = `tag explain-stage is-${shownStage}`;
    stageTag.hidden = (!isRec && !component) || shownStage === 'unstated';

    const identityComp = pillar === 'identity' && !component ? COMPONENT_INFO.identity : null;
    const shownMeta = component ?? identityComp;
    componentMeta.hidden = !shownMeta;
    componentPillarBar.hidden = !component;
    if (component) {
      setText(componentMeta, `${component.product} · ${component.role}`);
      setTermText(what, component.summary, actions);
      const pillarSig = `${component.id}:${pillar}:${component.sources.join(',')}`;
      if (componentPillarBar.dataset.sig !== pillarSig) {
        componentPillarBar.dataset.sig = pillarSig;
        replace(
          componentPillarBar,
          h('span', { class: 'links-lead', text: 'Owning pillar: ' }),
          h('button', {
            type: 'button',
            class: 'link-button',
            text: PILLAR_NAMES[pillar].title,
            title: `Inspect all options for ${PILLAR_NAMES[pillar].title}`,
            onclick: () => actions.select(pillar),
          }),
          component.sources.length ? sourceButton(component.sources, actions) : null,
        );
      }
    } else {
      if (identityComp) setText(componentMeta, `${identityComp.product} · ${identityComp.role}`);
      if (componentPillarBar.dataset.sig) {
        componentPillarBar.dataset.sig = '';
        componentPillarBar.replaceChildren();
      }
      setTermText(what, PILLAR_NAMES[pillar].line, actions);
    }

    let noteText = '';
    /** @type {SourceId[]} */
    let extraSources = [];
    if (component?.id === 'catalog') {
      noteText =
        plan.apigeeExtProc || opt.id === 'tools-apigee-mcp'
          ? 'Catalog registration syncs Apigee API Hub tools and endpoints with Agent Registry so IAM Unified Access Policies and Auth Manager bindings reference named targets.'
          : inputs.host === 'runtime'
            ? 'Deploying to Agent Runtime auto-registers the agent into Agent Registry; tool servers (MCP) and peer agents are registered with the CLI or console and bound to Auth Manager.'
            : 'Agents and tool servers running outside Agent Runtime register manually in Agent Registry so access rules reference named endpoints.';
      extraSources = ['reg-auto-runtime', 'reg-directory', 'reg-binding-auth', 'alt-cat-apigee-hub-sync-registry'];
    } else if (pillar === 'identity' || component?.id === 'auth-manager' || component?.id === 'hashicorp-vault') {
      if (inputs.secretsStack === 'hashicorp-vault') {
        noteText =
          'Federated (SPIFFE / OIDC, secretless) auth lets workloads authenticate directly with HashiCorp Vault (HCV) via JWT/OIDC auth matching the SPIFFE subject claim (plus Egress Gateway allowlist) to obtain short-lived leases for non-SPIFFE 3P services.';
        extraSources = ['c-byo-hcv', 'gw-egress-default-deny', 'id-spiffe-id', 'alt-id-wif-external'];
      } else if (inputs.host === 'runtime' && inputs.framework === 'adk') {
        noteText =
          inputs.creds === 'user'
            ? 'Federated (SPIFFE / OIDC, secretless) authenticates directly to SPIFFE/IAM-aware Google Cloud targets, while Brokered (Auth Manager + Google-managed vault) exchanges SPIFFE + Agent Registry bindings into user-delegated 3-legged OAuth (requiring caller consent UI) across Egress Gateway for non-SPIFFE 3P services.'
            : inputs.creds === 'own'
              ? 'Federated (SPIFFE / OIDC, secretless) authenticates directly to SPIFFE/IAM-aware Google Cloud targets, while Brokered (Auth Manager + Google-managed vault) exchanges SPIFFE + Agent Registry bindings into app-only 2-legged OAuth or API keys for non-SPIFFE 3P services.'
              : 'Federated (SPIFFE / OIDC, secretless) authenticates directly with Secure Production Identity Framework for Everyone (SPIFFE) X.509 identity (24-hour renewal) to IAM/SPIFFE-aware targets; switch to Brokered Auth Manager when calling non-SPIFFE 3P APIs.';
        extraSources = ['id-spiffe-id', 'id-24-hours', 'id-agent-authenticates', 'id-attaches-credential', 'id-regions', 'am-3lo-vault', 'reg-binding-auth', 'am-2lo-when', 'am-3lo-when', 'am-3lo-consent', ...plan.decisions.auth.availability.disagrees];
      } else {
        noteText =
          'Federated (IAM / Workload Identity Federation (WIF), secretless) handles Google Cloud and OIDC-aware targets, while Secret Manager stores brokered API keys and OAuth secrets for non-SPIFFE 3P services.';
        extraSources = ['alt-id-run-service-identity', 'alt-id-gke-wif', 'alt-sec-secret-manager'];
      }
    } else if (component?.id === 'semantic-gov') {
      noteText =
        'Semantic Governance is in Preview, requires VPC peering / private gateway setup, and disables response streaming on governed paths.';
      extraSources = ['gov-preview', 'gov-gateway-vpc', 'gov-no-streaming'];
    } else if (component?.id === 'tools-mcp') {
      noteText =
        'Google Cloud MCP servers honor SPIFFE / IAM or Identity-Aware Proxy (IAP) user grants (and service-account OIDC impersonation on Cloud Run); non-SPIFFE 3P MCP servers receive credentials via Auth Manager or Secret Manager.';
      extraSources = ['iam-iap-mcp-user', 'iam-iap-run-invoker', 'reg-cmd-cloud-run-mcp-flag', 'c-cloudrun-mcp-sa-impersonation'];
    } else if (component?.id === 'rag-grounding') {
      if (inputs.ragMode === 'rag-engine') {
        noteText =
          'Vertex AI RAG Engine provides managed ingestion, chunking, and retrieval (RagManagedDb backed by Cloud Spanner by default), supports VPC Service Controls and Customer-Managed Encryption Keys (CMEK), and does not support Data Residency or Access Transparency (AXT). Unlike Memory Bank, RAG indexes static corpora rather than per-user memories.';
        extraSources = ['rag-overview', 'rag-regions-allowlist', 'rag-security-controls', 'rag-cmek-limitations', 'rag-vector-db-choices', 'rag-manageddb-spanner', 'rag-sdk-connect', 'mem-vs-rag'];
      } else if (inputs.ragMode === 'google-search') {
        noteText =
          'Grounding with Google Search connects Gemini to live public web results only; use Agent Search or RAG Engine for private enterprise documents.';
        extraSources = ['rag-search-google-grounding', 'mem-vs-rag'];
      } else if (inputs.ragMode === 'byo-vector') {
        noteText =
          'Bring-your-own vector store (AlloyDB for PostgreSQL ScaNN, Cloud SQL pgvector, or Cloud Spanner vector search) pairs existing SQL row-level security with vector retrieval inside your VPC.';
        extraSources = ['rag-byo-alloydb-pgvector', 'rag-byo-alloydb-scann', 'rag-byo-cloudsql-pgvector', 'rag-byo-spanner-vector', 'mem-vs-rag'];
      } else {
        noteText =
          'Agent Search (formerly Vertex AI Search) provides a 99.9% Service Level Agreement (SLA), us/eu/global residency, Cloud KMS CMEK, VPC Service Controls, and Preview per-user document Access Control Lists (ACL) via Customer Identity Provider / Workforce Identity Federation. Distinct from Memory Bank.';
        extraSources = ['rag-search-rename', 'rag-search-grounding', 'rag-search-acl', 'rag-search-locations', 'rag-search-cmek', 'rag-search-vpcsc', 'rag-search-sla', 'mem-vs-rag'];
      }
    }
    catalogNote.hidden = !noteText;
    if (noteText) {
      setTermText(catalogNote, noteText, actions);
    }

    setText(slaLine, `Verified Service Level Agreement (SLA): ${opt.sla}`);
    slaLine.hidden = false;

    deferBanner.hidden = isRec;
    if (!isRec) {
      const deferLine = /^defer\b/i.test(rec.deferTrigger) ? rec.deferTrigger : `Defer until ${rec.deferTrigger}`;
      setTermText(deferBanner, `${deferLine}. Ranked options remain ready below when you cross this threshold.`, actions);
    }

    resilienceBox.hidden = pillar !== 'resilience';
    if (pillar === 'resilience') {
      replace(
        resilienceBox,
        h('p', { class: 'res-row' }, h('strong', { text: 'Topology: ' }), resilience.topologyLabel, ` (${resilience.haLabel})`),
        h(
          'p',
          { class: 'res-row' },
          h('strong', { text: 'Blueprint targets: ' }),
          `Recovery Point Objective (RPO) ${resilience.rpoTarget}, Recovery Time Objective (RTO) ${resilience.rtoTarget}`,
        ),
        h('p', { class: 'res-note', text: resilience.blueprintNote }),
        resilience.drGapNote ? h('p', { class: 'res-gap', text: resilience.drGapNote }) : null,
        resilience.compensatingPattern
          ? h('p', { class: 'res-pattern' }, h('strong', { text: 'Compensating pattern: ' }), ...linkTerms(resilience.compensatingPattern, actions))
          : null,
      );
    }

    const matchedDests = component ? plan.destinations.filter((item) => DEST_NODES[item.kind] === component.id) : [];
    covers.hidden = matchedDests.length === 0;
    if (matchedDests.length) {
      const rows = matchedDests.flatMap((dest) =>
        /** @type {const} */ (['allowed', 'screened', 'judged']).map((key) => ({
          destLabel: matchedDests.length > 1 ? capitalize(dest.label) : '',
          key,
          cover: dest.covers[key],
        })),
      );
      const signature = rows.map(({ destLabel, key, cover }) => `${destLabel}:${key}:${cover.mark}:${cover.text}`).join('|');
      if (covers.dataset.key !== signature) {
        covers.dataset.key = signature;
        covers.replaceChildren(
          ...rows.map(({ destLabel, key, cover }) => {
            const text = h('span', { class: 'cover-text' });
            text.append(...linkTerms(cover.text, actions));
            const target = key === 'allowed' ? 'gateway' : 'guardrails';
            return h(
              'li',
              { class: 'dest-cover' },
              h('span', { class: `cover-mark is-${cover.mark}`, 'aria-hidden': 'true' }),
              h(
                'div',
                { class: 'cover-body' },
                h(
                  'span',
                  { class: 'cover-head' },
                  h('button', {
                    type: 'button',
                    class: 'link-button',
                    text: destLabel ? `${destLabel}: ${COVER_NAMES[key].head}` : capitalize(COVER_NAMES[key].head),
                    title: `Explain ${PILLAR_NAMES[target].short.toLowerCase()}`,
                    onclick: () => actions.select(target),
                  }),
                  h('span', { class: 'cover-word', text: MARK_WORDS[cover.mark] }),
                ),
                text,
                cover.sources.length ? sourceButton(cover.sources, actions) : null,
              ),
            );
          }),
        );
      }
    }

    const ovKey = pillarOverrideKey(pillar);
    setText(optionsTitle, component ? `Pillar options (${PILLAR_NAMES[pillar].short})` : 'Ranked options');
    resetAutoBtn.hidden = !ovKey || rec.override === 'auto';
    optionsHead.hidden = optionsList.hidden = false;
    const optSig = `${pillar}:${rec.verdict}:${rec.override}:${opt.id}:${rec.options.map((o) => `${o.id}:${o.available}:${o.sla}`).join('|')}`;
    if (optionsList.dataset.sig !== optSig) {
      optionsList.dataset.sig = optSig;
      optionsList.replaceChildren(...rec.options.map((item) => optionCard(rec, item, actions)));
    }

    deferActionSlot.hidden = !ovKey;
    if (ovKey) {
      if (rec.override === 'defer') {
        deferActionSlot.replaceChildren(
          h('button', {
            type: 'button',
            class: 'btn-tonal',
            text: 'Undo defer and use Automatic (#1)',
            onclick: () => actions.change(/** @type {any} */ ({ [ovKey]: 'auto' }), { label: `${PILLAR_NAMES[pillar].short}: automatic` }),
          }),
        );
      } else {
        deferActionSlot.replaceChildren(
          h('button', {
            type: 'button',
            class: 'btn-text',
            text: 'Defer this pillar for now',
            onclick: () => actions.change(/** @type {any} */ ({ [ovKey]: 'defer' }), { label: `${PILLAR_NAMES[pillar].short}: defer` }),
          }),
        );
      }
    }

    guideBox.hidden = false;
    setTermText(providesText, rec.guide.provides, actions);
    setTermText(whenText, rec.guide.whenToUse, actions);
    setTermText(whenNotText, rec.guide.whenNotToUse, actions);

    const related = checks.filter((check) => {
      const target = targetNode(check.pillar, check.part);
      if (!target || check.level === 'info') return false;
      return pillarOfComponent(target, inputs) === pillar;
    });
    const relatedKey = related.map((check) => `${check.id}:${check.title}:${check.text}:${check.fixes.map((fix) => fix.label).join('/')}`).join('|');
    if (partChecks.dataset.key !== relatedKey) {
      partChecks.dataset.key = relatedKey;
      partChecks.replaceChildren(...related.map((check) => checkItem(check, actions, { compact: true })));
    }
    partChecks.hidden = related.length === 0;

    const inputKeys = component
      ? Array.from(new Set([...(NODE_INPUTS[component.id] ?? []), ...rec.decidedBy]))
      : rec.decidedBy;
    const hasControls = controls.update(inputKeys, next);
    const haveList = PILLAR_HAVE[pillar] ?? [];
    haveSlot.hidden = haveList.length === 0;
    if (haveList.length) {
      const sig = haveList.join(',');
      if (haveSlot.dataset.sig !== sig) {
        haveSlot.dataset.sig = sig;
        const items = haveList.map((part) => {
          let view = haveTicks.get(part);
          if (!view) {
            view = haveTick(part, actions, `${PART_NAMES[part].plain} already set up`);
            haveTicks.set(part, view);
          }
          return view.el;
        });
        haveSlot.replaceChildren(...items);
      }
      for (const part of haveList) haveTicks.get(part)?.update(next);
    }
    changeHead.hidden = !hasControls && haveSlot.hidden;

    explainSources.set(uniqueIds([...(component?.sources ?? []), ...extraSources, ...rec.sources, ...opt.sources, ...rec.guide.sources]));

    const exactHops = component
      ? plan.flow.map((hop, index) => ({ hop, index })).filter(({ hop }) => hop.nodes.includes(component.id))
      : [];
    const hops =
      exactHops.length > 0
        ? exactHops
        : plan.flow
            .map((hop, index) => ({ hop, index }))
            .filter(({ hop }) => hop.pillar === pillar || hop.nodes.some((n) => pillarOfComponent(n, inputs) === pillar));
    onPath.hidden = hops.length === 0;
    setLinks(
      onPath,
      'On the request path: ',
      hops.map(({ hop, index }) => ({
        key: hop.id,
        label: hop.title,
        title: 'Follow a request from this stop',
        onPick: () => actions.setUi({ hop: index }),
      })),
    );

    const mine = steps.filter((step) => {
      if (step.pillars?.includes(pillar)) return true;
      return step.parts.some((part) => {
        const comp = nodesOf(part)[0];
        return comp ? pillarOfComponent(comp, inputs) === pillar : false;
      });
    });
    toSetUp.hidden = mine.length === 0;
    setLinks(
      toSetUp,
      'To set it up: ',
      mine.map((step) => ({
        key: step.id,
        label: step.title,
        title: 'Show this step in the Setup tab',
        onPick: () => {
          wantedStep = step.id;
          actions.setUi({ tab: 'setup' });
        },
      })),
    );
  }

  /** @type {ComponentId | PillarId | null} */
  let shownNode = null;

  /** @param {Model} next */
  function renderExplain(next) {
    const node = next.ui.selected;
    emptyExplain.hidden = node !== null;
    card.hidden = back.hidden = node === null;
    if (node === null) {
      const litPillar = litNode ? pillarOfComponent(litNode, next.now.inputs) : null;
      for (const [pillar, row] of indexRows) {
        const rec = next.now.pillars[pillar];
        const isRec = rec.verdict === 'recommended';
        row.mark.className = `mark ${isRec ? 'mark-needed' : 'mark-not-needed'} ${PILLAR_TONE[pillar]}`;
        setText(row.status, isRec ? rec.selectedOption.shortName : 'Deferred');
        row.row.classList.toggle('is-lit', litPillar === pillar);
      }
    } else {
      const component = isPillarId(node) ? null : COMPONENT_INFO[node];
      const pillar = pillarOfComponent(node, next.now.inputs);
      card.dataset.node = node;
      renderExplainTarget(pillar, component, next);
    }
    if (shownNode !== node) {
      shownNode = node;
      body.scrollTop = 0;
    }
  }

  // ----- Compare: Pin Baseline & What-If delta -----
  const pinBtn = h(
    'button',
    {
      type: 'button',
      class: 'btn compare-pin',
      onclick: () => actions.pinBaseline(),
    },
    'Pin current as Baseline',
  );
  const restoreBtn = h(
    'button',
    {
      type: 'button',
      class: 'btn compare-restore',
      onclick: () => actions.restoreBaseline(),
    },
    'Restore Baseline',
  );
  const keepBtn = h(
    'button',
    {
      type: 'button',
      class: 'btn-tonal compare-keep',
      onclick: () => actions.unpinBaseline(),
    },
    'Keep What-If',
  );
  const unpinnedBox = h(
    'div',
    { class: 'compare-unpinned' },
    h('h2', { class: 'view-title', text: 'What-If comparison' }),
    h('p', {
      class: 'view-hint',
      text: 'Pin your current architecture as a baseline, or pick a What-If trigger below to see how options, Service Level Agreements (SLA), Recovery Point Objective (RPO), and Recovery Time Objective (RTO) targets shift.',
    }),
    pinBtn,
  );
  const pinnedBar = h(
    'div',
    { class: 'compare-pinned-bar', hidden: true },
    h('h2', { class: 'view-title', text: 'Baseline comparison' }),
    h('p', { class: 'compare-pinned-note', text: 'Compare shifts below or restore anytime.' }),
    h('div', { class: 'compare-pinned-actions' }, restoreBtn, keepBtn),
  );
  const whatIfList = h('ul', { class: 'whatif-list' });
  const whatIfButtons = WHAT_IF_PRESETS.map((preset) => {
    const activeTag = h('span', { class: 'tag whatif-active-tag', text: 'Active', hidden: true });
    const btn = h(
      'button',
      {
        type: 'button',
        class: 'whatif-card',
        onclick: () => actions.runWhatIf(preset.patch, preset.label),
      },
      h('span', { class: 'whatif-head' }, h('span', { class: 'whatif-label', text: preset.label }), activeTag),
      h('span', { class: 'whatif-about', text: preset.about }),
    );
    whatIfList.append(h('li', null, btn));
    return { preset, btn, activeTag };
  });
  const deltaBox = h('div', { class: 'compare-delta', hidden: true });
  const compareView = h(
    'div',
    { class: 'inspector-view', id: 'view-compare', role: 'tabpanel', 'aria-labelledby': 'insp-tab-compare' },
    unpinnedBox,
    pinnedBar,
    deltaBox,
    h('h3', { class: 'section-label compare-whatif-head', text: 'One-click What-If triggers' }),
    whatIfList,
  );

  let compareSig = '';

  /** @param {Model} next */
  function renderCompare(next) {
    for (const item of whatIfButtons) {
      const entries = /** @type {[InputKey, unknown][]} */ (Object.entries(item.preset.patch));
      const active = entries.every(([key, value]) => next.now.inputs[key] === value);
      item.btn.disabled = active;
      item.btn.classList.toggle('is-active', active);
      item.activeTag.hidden = !active;
    }

    const pinned = Boolean(next.baseline && next.diff);
    unpinnedBox.hidden = pinned;
    pinnedBar.hidden = !pinned;
    deltaBox.hidden = !pinned;
    if (!pinned || !next.diff) {
      compareSig = '';
      return;
    }
    const diff = next.diff;
    const sig = JSON.stringify({
      ci: diff.changedInputs,
      rc: diff.resilienceChanges,
      pc: diff.pillarChanges,
      ac: diff.addedChecks.map((c) => c.id),
      xc: diff.resolvedChecks.map((c) => c.id),
      sd: diff.stepsDelta,
      fixes: next.now.checks.map((c) => c.id),
    });
    if (sig === compareSig) return;
    compareSig = sig;

    const noDiff =
      diff.changedInputs.length === 0 &&
      diff.resilienceChanges.length === 0 &&
      diff.pillarChanges.length === 0 &&
      diff.addedChecks.length === 0 &&
      diff.resolvedChecks.length === 0 &&
      diff.stepsDelta.added.length === 0 &&
      diff.stepsDelta.removed.length === 0;

    keepBtn.hidden = noDiff;
    restoreBtn.textContent = noDiff ? 'Unpin Baseline' : 'Restore Baseline';

    if (noDiff) {
      deltaBox.replaceChildren(
        h('p', { class: 'empty compare-same', text: 'Current plan matches your pinned baseline. Change any input or pick a What-If trigger below.' }),
      );
      return;
    }

    /** @type {HTMLElement[]} */
    const blocks = [];
    if (diff.changedInputs.length) {
      blocks.push(
        h('h3', { class: 'section-label', text: 'Inputs changed' }),
        h(
          'ul',
          { class: 'delta-list' },
          ...diff.changedInputs.map((item) =>
            h('li', { class: 'delta-row' }, h('strong', { text: `${item.label}: ` }), `${item.from} → ${item.to}`),
          ),
        ),
      );
    }
    if (diff.resilienceChanges.length) {
      blocks.push(
        h('h3', { class: 'section-label', text: 'Resilience shifts' }),
        h(
          'ul',
          { class: 'delta-list' },
          ...diff.resilienceChanges.map((item) =>
            h('li', { class: 'delta-row' }, h('strong', { text: `${item.field}: ` }), `${item.from} → ${item.to}`),
          ),
        ),
      );
    }
    if (diff.pillarChanges.length) {
      blocks.push(
        h('h3', { class: 'section-label', text: 'Pillar shifts' }),
        h(
          'ul',
          { class: 'delta-pillars' },
          ...diff.pillarChanges.map((item) => {
            const fromText = item.fromVerdict === 'defer' ? 'Defer' : item.fromOptionName;
            const toText = item.toVerdict === 'defer' ? 'Defer' : item.toOptionName;
            return h(
              'li',
              { class: 'delta-pillar' },
              h(
                'button',
                {
                  type: 'button',
                  class: 'link-button delta-pillar-btn',
                  text: item.title,
                  onclick: () => actions.select(item.pillar),
                },
              ),
              h('p', { class: 'delta-shift', text: `${fromText} → ${toText}` }),
              item.reason ? h('p', { class: 'delta-reason', text: item.reason }) : null,
            );
          }),
        ),
      );
    }
    if (diff.resolvedChecks.length) {
      blocks.push(
        h('h3', { class: 'section-label', text: `Checks resolved (${diff.resolvedChecks.length})` }),
        h(
          'ul',
          { class: 'delta-list is-resolved' },
          ...diff.resolvedChecks.map((check) => h('li', { class: 'delta-row is-resolved', text: `Resolved: ${check.title}` })),
        ),
      );
    }
    if (diff.addedChecks.length) {
      blocks.push(
        h('h3', { class: 'section-label', text: `New checks (${diff.addedChecks.length})` }),
        h('ul', { class: 'findings is-inline' }, ...diff.addedChecks.map((check) => checkItem(check, actions, { compact: true }))),
      );
    }
    if (diff.stepsDelta.added.length || diff.stepsDelta.removed.length || diff.stepsDelta.fromCount !== diff.stepsDelta.toCount) {
      const titles = new Map([
        ...(next.baseline?.steps ?? []).map((s) => /** @type {const} */ ([s.id, s.title])),
        ...next.now.steps.map((s) => /** @type {const} */ ([s.id, s.title])),
      ]);
      const stepLabel = (/** @type {import('./types.js').StepId} */ id) => titles.get(id) ?? id;
      blocks.push(
        h('h3', { class: 'section-label', text: 'Setup steps' }),
        h('p', { class: 'delta-steps', text: `${diff.stepsDelta.fromCount} → ${diff.stepsDelta.toCount} steps` }),
      );
      if (diff.stepsDelta.added.length || diff.stepsDelta.removed.length) {
        blocks.push(
          h(
            'ul',
            { class: 'delta-list' },
            ...diff.stepsDelta.added.map((id) => h('li', { class: 'delta-row is-resolved', text: `+ ${stepLabel(id)}` })),
            ...diff.stepsDelta.removed.map((id) => h('li', { class: 'delta-row is-removed', text: `- ${stepLabel(id)}` })),
          ),
        );
      }
    }
    replace(deltaBox, ...blocks);
  }

  // ----- Checks -----
  /** @type {{ level: Level, section: HTMLElement, list: HTMLElement, count: HTMLElement }[]} */
  const groups = /** @type {Level[]} */ (['error', 'warn', 'info']).map((level) => {
    const list = h('ul', { class: 'findings' });
    const countEl = h('span', { class: 'group-count' });
    const section = h('section', { class: `check-group is-${level}` }, h('h2', { class: 'view-title' }, LEVEL_WORDS[level].group, countEl), list);
    return { level, section, list, count: countEl };
  });
  const noChecks = h('p', { class: 'empty', text: 'Nothing to flag for this plan.' });
  const checksView = h(
    'div',
    { class: 'inspector-view', id: 'view-checks', role: 'tabpanel', 'aria-labelledby': 'insp-tab-checks' },
    ...groups.map((group) => group.section),
    noChecks,
  );
  let checksKey = '';

  /** @param {Model} next */
  function renderChecks(next) {
    const { checks } = next.now;
    const key = checks.map((check) => `${check.id}:${check.level}:${check.title}:${check.text}:${check.fixes.map((fix) => fix.label).join('/')}`).join('|');
    if (key !== checksKey) {
      checksKey = key;
      for (const group of groups) {
        const mine = checks.filter((check) => check.level === group.level);
        group.section.hidden = mine.length === 0;
        group.count.textContent = String(mine.length);
        group.list.replaceChildren(...mine.map((check) => checkItem(check, actions)));
      }
      noChecks.hidden = checks.length > 0;
    }
    applyLit();
  }

  // ----- Setup -----
  const stepList = h('ol', { class: 'steps' });
  const setupNote = h('p', { class: 'view-hint' });
  const getCommands = h('button', { type: 'button', class: 'btn setup-get', onclick: () => actions.openCommands() }, icon('code'), 'Get the commands');
  const setupView = h(
    'div',
    { class: 'inspector-view', id: 'view-setup', role: 'tabpanel', 'aria-labelledby': 'insp-tab-setup' },
    h('h2', { class: 'view-title', text: 'Steps to set it up' }),
    setupNote,
    stepList,
    getCommands,
  );
  let stepsKey = '';
  /** @type {Set<string>} */
  const openCommands = new Set();

  /**
   * @param {Step} step
   * @param {number} number
   * @param {import('./types.js').Inputs} inputs
   */
  const stepItem = (step, number, inputs) => {
    const page = firstDoc([...step.commands.flatMap((command) => command.sources), ...step.sources]);
    const commandUrl = step.commands.find((command) => command.url)?.url ?? page?.url ?? '';
    const allNone = step.commands.every((command) => command.tool === 'none');
    const preview = h(
      'details',
      { class: 'why step-commands' },
      h('summary', null, allNone ? 'Architecture guidance' : `Commands (${step.commands.length})`, icon('chevron')),
      ...step.commands.map((command) => {
        if (command.tool === 'none') {
          const note = h('p', { class: 'step-none' });
          note.append(...linkTerms(command.code, actions));
          return h('div', { class: 'step-none-card' }, h('span', { class: 'tag is-guidance', text: 'Guidance (no single CLI command)' }), note);
        }
        return h(
          'div',
          { class: 'step-command' },
          h('span', { class: 'step-tool', text: command.file ? `${TOOL_WORDS[command.tool]}: ${command.file}` : TOOL_WORDS[command.tool] }),
          h('pre', { class: 'code', tabindex: '0' }, h('code', { text: command.code })),
        );
      }),
      step.terraform.length
        ? h('p', { class: 'step-terraform' }, 'Terraform: ', ...step.terraform.flatMap((name, index) => [index ? ', ' : '', h('code', { text: name })]))
        : null,
    );
    preview.open = openCommands.has(step.id);
    preview.addEventListener('toggle', () => {
      if (preview.open) openCommands.add(step.id);
      else openCommands.delete(step.id);
    });
    const sources = sourcesToggle('Source');
    sources.set(uniqueIds([...step.sources, ...step.commands.flatMap((command) => command.sources)]));
    const why = h('p', { class: 'step-why' });
    why.append(...linkTerms(step.why, actions));
    const stepPillars = /** @type {PillarId[]} */ (
      Array.from(
        new Set([
          ...(step.pillars ?? []),
          ...step.parts
            .map((part) => nodesOf(part)[0])
            .filter(/** @returns {n is ComponentId} */ (n) => Boolean(n))
            .map((comp) => pillarOfComponent(comp, inputs)),
        ]),
      )
    );
    const item = h(
      'li',
      { class: `step${step.done ? ' is-done' : ''}`, dataset: { step: step.id, pillars: stepPillars.join(' ') } },
      h('span', { class: 'step-number', 'aria-hidden': 'true', text: String(number) }),
      h(
        'div',
        { class: 'step-body' },
        h('h3', { class: 'step-title', text: step.title }),
        h(
          'p',
          { class: 'step-tags' },
          step.done ? h('span', { class: 'tag is-done', text: 'already set up' }) : null,
          h('span', { class: 'tag', text: SCOPE_WORDS[step.scope] }),
          step.fixedAtCreate
            ? h(
                'span',
                { class: 'tag is-fixed', title: 'This cannot be changed later without creating it again.' },
                h('span', { class: 'lock', 'aria-hidden': 'true' }),
                'fixed at creation',
              )
            : null,
        ),
        step.why ? why : null,
        h(
          'div',
          { class: 'step-more' },
          preview,
          sources.el,
          commandUrl ? h('a', { class: 'step-page', href: commandUrl, target: '_blank', rel: 'noopener' }, 'Documentation', icon('open')) : null,
        ),
      ),
    );
    const node = stepPillars[0];
    if (node) {
      item.addEventListener('pointerenter', () => actions.highlight(node));
      item.addEventListener('pointerleave', () => actions.highlight(null));
    }
    return item;
  };

  /** @param {Model} next */
  function renderSetup(next) {
    const { steps, inputs } = next.now;
    const key = steps
      .map((step) => `${step.id}:${step.title}:${step.done}:${step.fixedAtCreate}:${step.why}:${step.commands.map((command) => `${command.tool}${command.code.length}${command.code.slice(0, 80)}`).join('/')}`)
      .join('|');
    if (key !== stepsKey) {
      stepsKey = key;
      stepList.replaceChildren(...steps.map((step, index) => stepItem(step, index + 1, inputs)));
    }
    const left = steps.filter((step) => !step.done).length;
    const done = steps.length - left;
    setText(setupNote, done ? `${count(left, 'step')} to do. ${count(done, 'step')} already set up.` : `${count(left, 'step')}. Nothing here has touched your project.`);
    applyLit();
    if (wantedStep && next.ui.tab === 'setup') {
      const item = stepList.querySelector(`[data-step="${wantedStep}"]`);
      wantedStep = '';
      if (item instanceof HTMLElement) {
        requestAnimationFrame(() => {
          item.scrollIntoView({ block: 'nearest' });
          item.classList.add('is-wanted');
          window.setTimeout(() => item.classList.remove('is-wanted'), 1600);
        });
      }
    }
  }

  /** Lights the rows that belong to the component or pillar under the pointer in the diagram. */
  function applyLit() {
    const litPillar = litNode ? pillarOfComponent(litNode, model?.now.inputs) : null;
    for (const item of Array.from(stepList.children)) {
      if (item instanceof HTMLElement) {
        item.classList.toggle('is-lit', litPillar !== null && (item.dataset.pillars ?? '').split(' ').includes(litPillar));
      }
    }
    for (const group of groups) {
      for (const item of Array.from(group.list.children)) {
        if (item instanceof HTMLElement) {
          const itemTarget = /** @type {ComponentId | PillarId | ''} */ (item.dataset.pillar ?? '');
          const itemPillar = itemTarget ? pillarOfComponent(itemTarget, model?.now.inputs) : null;
          item.classList.toggle(
            'is-lit',
            litNode !== null && (itemTarget === litNode || (isPillarId(litNode) && itemPillar === litNode) || itemTarget === litPillar),
          );
        }
      }
    }
    for (const [pillar, row] of pillarRows) row.item.classList.toggle('is-lit', litPillar === pillar);
    for (const [pillar, row] of indexRows) row.row.classList.toggle('is-lit', litPillar === pillar);
  }

  const body = h('div', { class: 'inspector-body' }, blueprintView, explainView, compareView, checksView, setupView);
  const el = h('div', { class: 'inspector' }, h('div', { class: 'inspector-head' }, tabList, collapseBtn), body);
  /** @type {Record<InspectorTab, HTMLElement>} */
  const views = { blueprint: blueprintView, explain: explainView, compare: compareView, checks: checksView, setup: setupView };
  /** @type {InspectorTab | null} */
  let shownTab = null;

  return {
    el,
    update(next) {
      model = next;
      const { ui, now, baseline } = next;
      const serious = now.checks.filter((check) => check.level !== 'info');
      const worst = serious.some((check) => check.level === 'error') ? 'error' : 'warn';
      badge.hidden = serious.length === 0;
      setText(badge, String(serious.length));
      badge.className = `tab-badge is-${worst}`;
      badge.setAttribute('aria-label', serious.length ? `, ${count(serious.length, 'problem or warning', 'problems and warnings')}` : '');
      compareDot.hidden = baseline === null;
      tabButtons.forEach((button, index) => {
        const selected = TABS[index]?.id === ui.tab;
        button.setAttribute('aria-selected', String(selected));
        button.setAttribute('tabindex', selected ? '0' : '-1');
      });
      for (const tab of TABS) views[tab.id].hidden = tab.id !== ui.tab;
      if (shownTab !== ui.tab) {
        shownTab = ui.tab;
        body.scrollTop = 0;
      }
      renderBlueprint(next);
      renderExplain(next);
      renderCompare(next);
      renderChecks(next);
      renderSetup(next);
    },
    highlight(node) {
      litNode = node;
      applyLit();
    },
  };
}
