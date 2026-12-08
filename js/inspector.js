// @ts-check
/**
 * The details pane. Four views of one plan:
 * Plan (how it was worked out), Explain (one stop of the picture), Checks (what to look at, with fixes)
 * and Setup (the ordered steps).
 */
import { fieldView } from './controls.js';
import { h, icon, setText } from './dom.js';
import { HAVE_PARTS, PART_IDS, fieldFor } from './fields.js';
import { haveTick, overrideSwitch } from './form.js';
import { STATUS_CLASS, linkTerms, setTermText } from './glossary-view.js';
import {
  BASIS_WORDS,
  COVER_NAMES,
  DEST_NODES,
  LEVEL_WORDS,
  MARK_WORDS,
  NODE_NAMES,
  PART_NAMES,
  STAGE_WORDS,
  STATUS_WORDS,
  capitalize,
  count,
  nodesOf,
  partOf,
} from './names.js';
import { firstDoc, sourcesToggle, uniqueIds } from './sources-view.js';
import { sourceFor } from './sources.js';
import { derivation } from './summary.js';

/**
 * @typedef {import('./types.js').Model} Model
 * @typedef {import('./types.js').Actions} Actions
 * @typedef {import('./types.js').InspectorTab} InspectorTab
 * @typedef {import('./types.js').Check} Check
 * @typedef {import('./types.js').Level} Level
 * @typedef {import('./types.js').PartId} PartId
 * @typedef {import('./types.js').NodeId} NodeId
 * @typedef {import('./types.js').InputKey} InputKey
 * @typedef {import('./types.js').SourceId} SourceId
 * @typedef {import('./types.js').Step} Step
 * @typedef {import('./types.js').Decision} Decision
 * @typedef {import('./types.js').Destination} Destination
 * @typedef {import('./types.js').Mark} Mark
 * @typedef {import('./types.js').View} View
 */

/** @type {{ id: InspectorTab, label: string }[]} */
const TABS = [
  { id: 'plan', label: 'Plan' },
  { id: 'explain', label: 'Explain' },
  { id: 'checks', label: 'Checks' },
  { id: 'setup', label: 'Setup' },
];

/** The picture's colour for each control service, so a name here and its box there read as one thing. */
/** @type {Record<PartId, string>} */
const TONE = {
  identity: 'tone-identity',
  gatewayIn: 'tone-door',
  gatewayOut: 'tone-door',
  registry: 'tone-registry',
  access: 'tone-access',
  armor: 'tone-armor',
  governance: 'tone-governance',
  auth: 'tone-auth',
  telemetry: 'tone-telemetry',
};

/** @type {Record<Level, 'error' | 'warning' | 'info'>} */
const LEVEL_ICON = { error: 'error', warn: 'warning', info: 'info' };

/** @type {Record<Step['scope'], string>} */
const SCOPE_WORDS = { project: 'once per project', agent: 'for this agent' };

/** @type {Record<import('./types.js').Command['tool'], string>} */
const TOOL_WORDS = { gcloud: 'Command line', file: 'File', python: 'Python', rest: 'REST call', none: 'No command' };

/**
 * What a control service does not cover (SPEC 8.2, block 4). Each line says no more than its facts.
 * A line with no text of its own shows the plain claim of its first fact.
 * @type {Partial<Record<PartId, { text?: string, sources: SourceId[] }[]>>}
 */
const LIMITS = {
  armor: [
    {
      text: 'At the front door it reads only streamQuery calls to ADK agents on Agent Runtime. Other methods, other frameworks and file uploads pass unscreened.',
      sources: ['arm-ingress-streamquery-only', 'arm-ingress-other-methods', 'arm-ingress-non-adk', 'arm-no-documents'],
    },
    {
      text: 'At the exit door it reads tool-server calls, some agent-to-agent payloads and model calls in OpenAI format. Streamed calls pass unscreened.',
      sources: ['arm-egress-mcp', 'arm-egress-mcp-streaming', 'arm-egress-a2a', 'arm-egress-a2a-grpc', 'arm-egress-llm-openai', 'arm-egress-llm-no-streaming'],
    },
    {
      text: 'Calls to Gemini models are covered by a separate direct integration, which lets a call through if screening fails.',
      sources: ['arm-direct-generatecontent', 'arm-direct-non-streaming', 'arm-direct-fail-open'],
    },
    {
      text: 'It redacts only when sensitive-data protection is the one filter that fires. If several fire, the whole payload is blocked.',
      sources: ['arm-redact-needs-block-mode', 'gw-redact-or-block', 'arm-sdp-basic'],
    },
    {
      text: "A payload over a filter's token limit is not blocked: that filter is skipped.",
      sources: ['arm-token-limits', 'arm-over-limit-skips'],
    },
    {
      text: 'It judges each message alone, as text. It does not decode Base64 or read audio and video.',
      sources: ['arm-single-turn', 'arm-no-encoded', 'arm-no-audio-video'],
    },
  ],
  governance: [
    {
      text: "The agent cannot stream its model calls, and gRPC has to be excluded in the rule's condition or the agent fails to start.",
      sources: ['gov-no-streaming', 'gov-stream-not-blocked', 'gov-grpc-startup'],
    },
    {
      text: 'Verdicts come from a language model and can be wrong. One denied call blocks the whole model response, and the denial can quote your rules.',
      sources: ['gov-can-be-wrong', 'gov-whole-response-blocked', 'gov-rationale-exposure'],
    },
  ],
  gatewayIn: [{ sources: ['gw-ingress-methods'] }, { sources: ['gw-registry-not-for-ingress'] }],
  gatewayOut: [
    { sources: ['gw-no-kill-streams'] },
    { sources: ['gw-no-threat-detection'] },
    {
      text: "If you deploy your own container image, it has to trust the exit door's certificate.",
      sources: ['gw-byoc-cert', 'gw-tls-inspection'],
    },
  ],
  telemetry: [
    {
      text: "The text of prompts and replies is not recorded unless you switch it on, which needs your users' consent.",
      sources: ['obs-env-content', 'obs-consent'],
    },
  ],
};

/** What the documentation says about the managed host, shown on the agent's card. */
/** @type {SourceId[]} */
const RUNTIME_FACTS = ['rt-managed', 'plat-engine-renamed', 'rt-api-name'];

/** The inputs that describe a stop of the picture that is not a control service. */
/** @type {Partial<Record<NodeId, InputKey[]>>} */
const NODE_INPUTS = {
  caller: ['callers'],
  agent: ['framework', 'host', 'region', 'env'],
  'dest:model': ['model'],
  'dest:mcp': ['mcpServers', 'privateDest'],
  'dest:agent': ['otherAgents'],
  'dest:api': ['apis', 'creds'],
  'dest:google': ['googleData'],
};

/**
 * The plain claim of a fact, or nothing when the id is one of this tool's own notes.
 * @param {SourceId} id
 */
function claimOf(id) {
  try {
    const source = sourceFor(id);
    return source.kind === 'doc' ? source.claim : source.note;
  } catch {
    return '';
  }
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
 * One check as a list item: level, title, text, the control service it concerns, its fixes and its source.
 * @param {Check} check
 * @param {Actions} actions
 * @param {{ compact?: boolean, noFixes?: boolean }} [options]
 * @returns {HTMLElement}
 */
export function checkItem(check, actions, options = {}) {
  const text = h('p', { class: 'check-text' });
  text.append(...linkTerms(check.text, actions));
  const part = check.part;
  const node = part ? nodesOf(part)[0] : undefined;
  const partButton =
    part && node && !options.noFixes
      ? h('button', {
          type: 'button',
          class: 'chip check-part',
          text: PART_NAMES[part].plain,
          title: `Explain ${PART_NAMES[part].plain.toLowerCase()}`,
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
    { class: `finding is-${check.level}${options.compact ? ' is-compact' : ''}`, dataset: { check: check.id, part: part ?? '' } },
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
 * A row of buttons separated by commas, rebuilt only when its contents change.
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
 * @returns {View & { highlight: (node: NodeId | null) => void }}
 */
export function createInspector(actions) {
  /** @type {Model | null} */
  let model = null;
  /** @type {PartId | null} */
  let litPart = null;

  // ----- tabs -----
  const badge = h('span', { class: 'tab-badge', hidden: true });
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
      tab.id === 'checks' ? badge : null,
    ),
  );
  const tabList = h('div', { class: 'insp-tabs', role: 'tablist', 'aria-label': 'Details' }, ...tabButtons);
  tabList.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    const index = TABS.findIndex((tab) => tab.id === model?.ui.tab);
    const next = TABS[(index + (event.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
    if (!next) return;
    event.preventDefault();
    actions.setUi({ tab: next.id });
    tabButtons[TABS.indexOf(next)]?.focus();
  });

  // ----- Plan: how this plan was worked out -----
  /** The step whose controls are open, or -1. */
  let openStep = -1;
  const stepControls = inlineInputs(actions);
  const stepSources = sourcesToggle('Where this comes from');
  const stepOpen = h('div', { class: 'chain-open' }, h('h3', { class: 'section-label', text: 'Change it here' }), stepControls.el, stepSources.el);
  /** @type {{ item: HTMLElement, button: HTMLElement, title: HTMLElement, detail: HTMLElement, chips: HTMLElement, slot: HTMLElement }[]} */
  const chainRows = [];
  const chain = h('ol', { class: 'chain' });
  for (let index = 0; index < 6; index += 1) {
    const title = h('span', { class: 'chain-result' });
    const detail = h('span', { class: 'chain-detail' });
    const button = h(
      'button',
      {
        type: 'button',
        class: 'chain-step',
        'aria-expanded': 'false',
        onclick: () => {
          openStep = openStep === index ? -1 : index;
          if (model) renderPlan(model);
        },
      },
      h('span', { class: 'chain-number', 'aria-hidden': 'true', text: String(index + 1) }),
      h('span', { class: 'chain-text' }, title, detail),
      icon('chevron'),
    );
    const chips = h('div', { class: 'chain-parts' });
    const slot = h('div', { class: 'chain-slot', hidden: true });
    const item = h('li', { class: 'chain-item' }, button, chips, slot);
    const light = () => {
      const first = /** @type {PartId | undefined} */ (item.dataset.first);
      const node = first ? nodesOf(first)[0] : undefined;
      if (node) actions.highlight(node);
    };
    button.addEventListener('pointerenter', light);
    button.addEventListener('pointerleave', () => actions.highlight(null));
    button.addEventListener('focus', light);
    button.addEventListener('blur', () => actions.highlight(null));
    chainRows.push({ item, button, title, detail, chips, slot });
    chain.append(item);
  }
  const planView = h(
    'div',
    { class: 'inspector-view', id: 'view-plan', role: 'tabpanel', 'aria-labelledby': 'insp-tab-plan' },
    h('h2', { class: 'view-title', text: 'How this plan was worked out' }),
    chain,
    h('p', { class: 'view-hint', text: 'Open a step to change what decides it. Select any stop in the picture to read why it is there.' }),
  );

  /**
   * A chip for one control service: its status mark and plain name. A click explains it.
   * @param {PartId} part
   */
  const partChip = (part) => {
    const node = nodesOf(part)[0];
    const chip = h(
      'button',
      {
        type: 'button',
        class: `chip part-chip ${TONE[part]}`,
        dataset: { part },
        onclick: () => {
          if (node) actions.select(node);
        },
      },
      h('span', { class: 'mark', 'aria-hidden': 'true' }),
      h('span', { class: 'part-chip-name', text: PART_NAMES[part].plain }),
    );
    if (node) {
      chip.addEventListener('pointerenter', () => actions.highlight(node));
      chip.addEventListener('pointerleave', () => actions.highlight(null));
      chip.addEventListener('focus', () => actions.highlight(node));
      chip.addEventListener('blur', () => actions.highlight(null));
    }
    return chip;
  };

  /**
   * @param {Element} chip
   * @param {Model} next
   */
  const syncChip = (chip, next) => {
    if (!(chip instanceof HTMLElement)) return;
    const part = /** @type {PartId} */ (chip.dataset.part);
    const decision = next.now.plan.decisions[part];
    const mark = chip.querySelector('.mark');
    if (mark) mark.className = `mark mark-${STATUS_CLASS[decision.status]}`;
    chip.title = `${PART_NAMES[part].plain} (${PART_NAMES[part].product}): ${STATUS_WORDS[decision.status]}`;
    chip.setAttribute('aria-label', `${PART_NAMES[part].plain}: ${STATUS_WORDS[decision.status]}`);
  };

  /** @param {Model} next */
  function renderPlan(next) {
    const steps = derivation(next.now);
    chainRows.forEach((row, index) => {
      const step = steps[index];
      row.item.hidden = !step;
      if (!step) return;
      const open = index === openStep;
      setText(row.title, step.title);
      setText(row.detail, step.detail);
      row.item.dataset.first = step.parts[0] ?? '';
      row.item.dataset.parts = step.parts.join(' ');
      row.item.classList.toggle('is-open', open);
      row.item.classList.toggle('is-lit', litPart !== null && step.parts.includes(litPart));
      row.button.setAttribute('aria-expanded', String(open));
      const signature = step.parts.join(',');
      if (row.chips.dataset.parts !== signature) {
        row.chips.dataset.parts = signature;
        // Step 1 is about all nine; the picture already shows them, so it carries no chips.
        row.chips.replaceChildren(...(step.parts.length > 4 ? [] : step.parts.map(partChip)));
      }
      row.chips.hidden = row.chips.childElementCount === 0;
      for (const chip of Array.from(row.chips.children)) syncChip(chip, next);
      row.slot.hidden = !open;
      if (open) {
        if (stepOpen.parentElement !== row.slot) row.slot.replaceChildren(stepOpen);
        const any = stepControls.update(step.inputs, next);
        const label = stepOpen.querySelector('.section-label');
        if (label instanceof HTMLElement) label.hidden = !any;
        stepSources.set(step.sources);
      }
    });
  }

  // ----- Explain: one stop of the picture -----
  const back = h(
    'button',
    { type: 'button', class: 'link-button explain-back', onclick: () => actions.select(null) },
    icon('chevron'),
    'How this plan was worked out',
  );
  // Nothing selected: the nine control services, each one click away.
  const indexList = h('ul', { class: 'part-index' });
  /** @type {Map<PartId, { row: HTMLElement, mark: HTMLElement, status: HTMLElement }>} */
  const indexRows = new Map();
  for (const part of PART_IDS) {
    const mark = h('span', { class: 'mark', 'aria-hidden': 'true' });
    const status = h('span', { class: 'part-index-status' });
    const node = nodesOf(part)[0];
    const row = h(
      'button',
      {
        type: 'button',
        class: `part-index-row ${TONE[part]}`,
        onclick: () => {
          if (node) actions.select(node);
        },
      },
      mark,
      h('span', { class: 'part-index-name' }, PART_NAMES[part].plain, h('span', { class: 'part-index-product', text: PART_NAMES[part].product })),
      status,
    );
    if (node) {
      row.addEventListener('pointerenter', () => actions.highlight(node));
      row.addEventListener('pointerleave', () => actions.highlight(null));
    }
    indexRows.set(part, { row, mark, status });
    indexList.append(h('li', null, row));
  }
  const emptyExplain = h(
    'div',
    { class: 'explain-empty' },
    h('h2', { class: 'view-title', text: 'The nine control services' }),
    h('p', { class: 'view-hint', text: 'Pick one here or in the picture to read why it is in or out, and to change it.' }),
    indexList,
  );

  const headMark = h('span', { class: 'mark', 'aria-hidden': 'true' });
  const title = h('h2', { class: 'explain-title' });
  const product = h('p', { class: 'explain-product' });
  const stageTag = h('span', { class: 'tag explain-stage' });
  const statusTag = h('span', { class: 'tag explain-status' });
  const haveTag = h('span', { class: 'tag explain-have', text: 'set up', hidden: true });
  const what = h('p', { class: 'explain-what' });
  const attached = h('p', { class: 'explain-attached', hidden: true });

  const whyHead = h('h3', { class: 'section-label' });
  const why = h('p', { class: 'explain-why' });
  const blocked = h('p', { class: 'explain-blocked', hidden: true });
  const tier = h('p', { class: 'explain-tier' });
  const whySources = sourcesToggle('Sources');
  const disagreeSources = sourcesToggle('The documentation disagrees with itself');
  disagreeSources.el.classList.add('is-disagree');

  const limitsCount = h('span', { class: 'why-count' });
  const limitsList = h('ul', { class: 'limits' });
  const limits = h('details', { class: 'why explain-limits' }, h('summary', null, 'What it does not cover', limitsCount, icon('chevron')), limitsList);

  const partChecks = h('ul', { class: 'findings is-inline' });

  const changeHead = h('h3', { class: 'section-label', text: 'Change it here' });
  const controls = inlineInputs(actions);
  // Many deciding inputs wait behind one line, so the card and the override stay in view.
  const inputsCount = h('span', { class: 'why-count' });
  const inputsBox = h('details', { class: 'why explain-inputs' }, h('summary', null, 'The inputs that decide it', inputsCount, icon('chevron')), controls.el);
  /** @type {Map<PartId, ReturnType<typeof overrideSwitch>>} */
  const switches = new Map();
  /** @type {Map<PartId, ReturnType<typeof haveTick>>} */
  const ticks = new Map();
  const switchSlot = h('div', { class: 'explain-override' });
  const tickSlot = h('div', { class: 'explain-have-tick' });
  const follows = h(
    'p',
    { class: 'explain-follows', hidden: true },
    'Access rules follow the exit door. ',
    h('button', { type: 'button', class: 'link-button', text: 'Change the exit door', onclick: () => actions.select('gatewayOut') }),
  );

  const worksWith = h('span', { class: 'explain-works' });
  const worksFor = h('span', { class: 'explain-works' });
  const works = h('p', { class: 'explain-links' }, worksWith, worksFor);
  const onPath = h('p', { class: 'explain-links' });
  const toSetUp = h('p', { class: 'explain-links' });

  // A stop that is not a control service: the caller, the agent, a destination.
  const covers = h('ul', { class: 'dest-covers' });
  const hostFacts = h('ul', { class: 'limits host-facts' });
  const nodeSources = sourcesToggle('Sources');

  const card = h(
    'div',
    { class: 'explain-card' },
    h('div', { class: 'explain-head' }, headMark, title, h('span', { class: 'explain-tags' }, haveTag, stageTag, statusTag)),
    product,
    what,
    attached,
    whyHead,
    why,
    blocked,
    tier,
    h('div', { class: 'explain-toggles' }, whySources.el, disagreeSources.el, limits),
    covers,
    hostFacts,
    partChecks,
    changeHead,
    inputsBox,
    switchSlot,
    tickSlot,
    follows,
    nodeSources.el,
    h('div', { class: 'explain-foot' }, works, onPath, toSetUp),
  );
  const explainView = h(
    'div',
    { class: 'inspector-view', id: 'view-explain', role: 'tabpanel', 'aria-labelledby': 'insp-tab-explain' },
    back,
    emptyExplain,
    card,
  );

  /**
   * @param {HTMLElement} list
   * @param {{ text: string, sources: SourceId[] }[]} lines
   */
  const setLines = (list, lines) => {
    const signature = lines.map((line) => `${line.text}:${line.sources.join(',')}`).join('|');
    if (list.dataset.lines === signature) return;
    list.dataset.lines = signature;
    list.replaceChildren(
      ...lines.map((line) => {
        const text = h('span', { class: 'limit-text' });
        text.append(...linkTerms(line.text, actions));
        return h('li', { class: 'limit' }, text, line.sources.length ? sourceButton(line.sources, actions) : null);
      }),
    );
  };

  /** Which step to bring into view when the Setup tab next shows. */
  let wantedStep = '';

  /**
   * @param {PartId} part
   * @param {NodeId} node
   * @param {Model} next
   */
  function renderPart(part, node, next) {
    const { plan, steps, checks } = next.now;
    const decision = plan.decisions[part];
    const names = PART_NAMES[part];
    const statusWords = STATUS_WORDS[decision.status];

    headMark.className = `mark mark-${STATUS_CLASS[decision.status]} ${TONE[part]}`;
    setText(title, names.plain);
    setText(product, names.product);
    setText(stageTag, STAGE_WORDS[decision.availability.stage]);
    stageTag.className = `tag explain-stage is-${decision.availability.stage}`;
    stageTag.title = decision.availability.text;
    stageTag.hidden = false;
    setText(statusTag, statusWords);
    statusTag.className = `tag explain-status is-${STATUS_CLASS[decision.status]}`;
    haveTag.hidden = !decision.have;
    setTermText(what, names.line, actions);

    // Content screening is one control service drawn twice: once in each door.
    attached.hidden = part !== 'armor' || !decision.included;
    if (part === 'armor' && decision.included) {
      const here = node === 'armorIn' ? plan.armorOn.in : plan.armorOn.out;
      const door = node === 'armorIn' ? 'the front door' : 'the exit door';
      const other = node === 'armorIn' ? plan.armorOn.out : plan.armorOn.in;
      const otherDoor = node === 'armorIn' ? 'the exit door' : 'the front door';
      setText(attached, `In this plan: ${here ? 'attached to' : 'not attached to'} ${door}; ${other ? 'attached to' : 'not attached to'} ${otherDoor}.`);
    }

    setText(whyHead, `Why ${statusWords}`);
    whyHead.hidden = why.hidden = tier.hidden = false;
    setTermText(why, decision.why, actions);
    const isBlocked = decision.availability.blocked !== null;
    blocked.hidden = !isBlocked || decision.why.includes(decision.availability.text);
    if (isBlocked) setTermText(blocked, decision.availability.text, actions);
    setText(tier, BASIS_WORDS[decision.basis]);
    tier.className = `explain-tier is-${decision.basis}`;
    whySources.set(uniqueIds([...decision.sources, ...decision.availability.sources]));
    disagreeSources.set(decision.availability.disagrees.length ? uniqueIds([...decision.availability.sources, ...decision.availability.disagrees]) : []);

    const lines = (LIMITS[part] ?? []).map((line) => ({ text: line.text ?? claimOf(line.sources[0] ?? ''), sources: line.sources })).filter((line) => line.text);
    limits.hidden = lines.length === 0;
    setText(limitsCount, lines.length ? ` (${lines.length})` : '');
    setLines(limitsList, lines);

    covers.hidden = hostFacts.hidden = nodeSources.el.hidden = true;

    const related = checks.filter((check) => check.part === part && check.level !== 'info');
    const relatedKey = related.map((check) => `${check.id}:${check.title}:${check.text}:${check.fixes.map((fix) => fix.label).join('/')}`).join('|');
    if (partChecks.dataset.key !== relatedKey) {
      partChecks.dataset.key = relatedKey;
      partChecks.replaceChildren(...related.map((check) => checkItem(check, actions, { compact: true })));
    }
    partChecks.hidden = related.length === 0;

    // Change it here: the inputs that decide it, then the user's own say.
    changeHead.hidden = false;
    showInputs(controls.update(decision.decidedBy, next), decision.decidedBy.length);
    follows.hidden = part !== 'access';
    if (part === 'access') {
      switchSlot.hidden = true;
    } else {
      let view = switches.get(part);
      if (!view) {
        view = overrideSwitch(part, actions);
        switches.set(part, view);
      }
      if (view.el.parentElement !== switchSlot) switchSlot.replaceChildren(view.el);
      view.update(next);
      switchSlot.hidden = false;
    }
    const canHave = /** @type {readonly PartId[]} */ (HAVE_PARTS).includes(part);
    tickSlot.hidden = !canHave;
    if (canHave) {
      const havePart = /** @type {import('./types.js').HavePart} */ (part);
      let view = ticks.get(part);
      if (!view) {
        view = haveTick(havePart, actions);
        ticks.set(part, view);
      }
      if (view.el.parentElement !== tickSlot) tickSlot.replaceChildren(view.el);
      view.update(next);
    }

    /** @param {PartId} other */
    const partLink = (other) => ({
      key: other,
      label: PART_NAMES[other].plain,
      title: `${PART_NAMES[other].plain}: ${STATUS_WORDS[plan.decisions[other].status]}`,
      onPick: () => {
        const target = nodesOf(other)[0];
        if (target) actions.select(target);
      },
    });
    worksWith.hidden = decision.needs.length === 0;
    setLinks(worksWith, 'Needs ', decision.needs.map(partLink));
    worksFor.hidden = decision.neededBy.length === 0;
    setLinks(worksFor, decision.needs.length ? '. Needed by ' : 'Needed by ', decision.neededBy.map(partLink));
    works.hidden = worksWith.hidden && worksFor.hidden;

    const hops = plan.flow.map((hop, index) => ({ hop, index })).filter(({ hop }) => hop.part === part);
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

    const mine = steps.filter((step) => step.parts.includes(part));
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

  /**
   * @param {NodeId} node
   * @param {Model} next
   */
  function renderNode(node, next) {
    const { plan } = next.now;
    const names = NODE_NAMES[node];
    /** @type {Destination | undefined} */
    const destination = plan.destinations.find((item) => DEST_NODES[item.kind] === node);
    const isDestination = node.startsWith('dest:');

    headMark.className = 'mark mark-plain';
    setText(title, destination ? capitalize(destination.label) : names.plain);
    setText(product, names.product ?? (isDestination ? 'A destination the agent reaches' : ''));
    product.hidden = product.textContent === '';
    stageTag.hidden = true;
    haveTag.hidden = true;
    statusTag.className = 'tag explain-status';
    setText(statusTag, isDestination && !destination ? 'not in this plan' : '');
    statusTag.hidden = statusTag.textContent === '';
    setTermText(what, names.line ?? '', actions);
    what.hidden = !names.line;
    attached.hidden = true;

    whyHead.hidden = why.hidden = blocked.hidden = tier.hidden = true;
    whySources.set([]);
    disagreeSources.set([]);
    limits.hidden = true;
    partChecks.hidden = true;
    switchSlot.hidden = tickSlot.hidden = follows.hidden = true;
    works.hidden = toSetUp.hidden = true;

    // For a destination: what the three checks do for it.
    covers.hidden = !destination;
    if (destination) {
      const rows = /** @type {const} */ (['allowed', 'screened', 'judged']).map((key) => ({ key, cover: destination.covers[key] }));
      const signature = rows.map(({ key, cover }) => `${key}:${cover.mark}:${cover.text}`).join('|');
      if (covers.dataset.key !== signature) {
        covers.dataset.key = signature;
        covers.replaceChildren(
          ...rows.map(({ key, cover }) => {
            const text = h('span', { class: 'cover-text' });
            text.append(...linkTerms(cover.text, actions));
            const owner = COVER_NAMES[key].part;
            const target = nodesOf(owner)[owner === 'armor' ? 1 : 0] ?? nodesOf(owner)[0];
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
                    text: capitalize(COVER_NAMES[key].head),
                    title: `Explain ${PART_NAMES[owner].plain.toLowerCase()}`,
                    onclick: () => {
                      if (target) actions.select(target);
                    },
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

    // For the agent on the managed host: what the documentation says that host is.
    const showHost = node === 'agent' && plan.inputs.host === 'runtime';
    hostFacts.hidden = !showHost;
    if (showHost) setLines(hostFacts, RUNTIME_FACTS.map((id) => ({ text: claimOf(id), sources: [id] })).filter((line) => line.text));

    const keys = NODE_INPUTS[node] ?? [];
    const any = controls.update(keys, next);
    changeHead.hidden = !any;
    showInputs(any, keys.length);
    nodeSources.set(destination ? destination.sources : []);

    const hops = plan.flow.map((hop, index) => ({ hop, index })).filter(({ hop }) => hop.nodes.includes(node));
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
  }

  /** @type {NodeId | null} */
  let shownNode = null;
  let inputsFor = '';

  /**
   * One or two inputs show at once; more wait behind their line until asked for.
   * @param {boolean} any
   * @param {number} n
   */
  function showInputs(any, n) {
    inputsBox.hidden = !any;
    setText(inputsCount, ` (${n})`);
    const key = `${model?.ui.selected ?? ''}:${n <= 2}`;
    if (key !== inputsFor) {
      inputsFor = key;
      inputsBox.open = n <= 2;
    }
  }

  /** @param {Model} next */
  function renderExplain(next) {
    const node = next.ui.selected;
    emptyExplain.hidden = node !== null;
    card.hidden = back.hidden = node === null;
    if (node === null) {
      for (const [part, row] of indexRows) {
        const decision = next.now.plan.decisions[part];
        row.mark.className = `mark mark-${STATUS_CLASS[decision.status]}`;
        setText(row.status, decision.have ? `${STATUS_WORDS[decision.status]} · set up` : STATUS_WORDS[decision.status]);
        row.row.classList.toggle('is-lit', litPart === part);
      }
    } else {
      const part = partOf(node);
      card.dataset.node = node;
      if (part) renderPart(part, node, next);
      else renderNode(node, next);
    }
    if (shownNode !== node) {
      shownNode = node;
      limits.open = false;
      body.scrollTop = 0;
    }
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
    h('h2', { class: 'view-title', text: 'Steps to set it up, in order' }),
    setupNote,
    stepList,
    getCommands,
  );
  let stepsKey = '';
  /** Steps whose command preview is open. */
  /** @type {Set<string>} */
  const openCommands = new Set();

  /**
   * @param {Step} step
   * @param {number} number
   */
  const stepItem = (step, number) => {
    const page = firstDoc([...step.commands.flatMap((command) => command.sources), ...step.sources]);
    const commandUrl = step.commands.find((command) => command.url)?.url ?? page?.url ?? '';
    const preview = h(
      'details',
      { class: 'why step-commands' },
      h('summary', null, step.commands.every((command) => command.tool === 'none') ? 'What to do' : `Commands (${step.commands.length})`, icon('chevron')),
      ...step.commands.map((command) =>
        command.tool === 'none'
          ? h('p', { class: 'step-none', text: command.code })
          : h(
              'div',
              { class: 'step-command' },
              h('span', { class: 'step-tool', text: command.file ? `${TOOL_WORDS[command.tool]}: ${command.file}` : TOOL_WORDS[command.tool] }),
              h('pre', { class: 'code', tabindex: '0' }, h('code', { text: command.code })),
            ),
      ),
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
    const item = h(
      'li',
      { class: `step${step.done ? ' is-done' : ''}`, dataset: { step: step.id, parts: step.parts.join(' ') } },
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
          step.fixedAtCreate ? h('span', { class: 'tag is-fixed', title: 'This cannot be changed later without creating it again.' }, h('span', { class: 'lock', 'aria-hidden': 'true' }), 'fixed at creation') : null,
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
    const node = step.parts[0] ? nodesOf(step.parts[0])[0] : undefined;
    if (node) {
      item.addEventListener('pointerenter', () => actions.highlight(node));
      item.addEventListener('pointerleave', () => actions.highlight(null));
    }
    return item;
  };

  /** @param {Model} next */
  function renderSetup(next) {
    const { steps } = next.now;
    const key = steps
      .map((step) => `${step.id}:${step.title}:${step.done}:${step.fixedAtCreate}:${step.why}:${step.commands.map((command) => `${command.tool}${command.code.length}${command.code.slice(0, 80)}`).join('/')}`)
      .join('|');
    if (key !== stepsKey) {
      stepsKey = key;
      stepList.replaceChildren(...steps.map((step, index) => stepItem(step, index + 1)));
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

  /** Lights the rows that belong to the control service under the pointer in the picture. */
  function applyLit() {
    for (const item of Array.from(stepList.children)) {
      if (item instanceof HTMLElement) item.classList.toggle('is-lit', litPart !== null && (item.dataset.parts ?? '').split(' ').includes(litPart));
    }
    for (const group of groups) {
      for (const item of Array.from(group.list.children)) {
        if (item instanceof HTMLElement) item.classList.toggle('is-lit', litPart !== null && item.dataset.part === litPart);
      }
    }
    for (const row of chainRows) {
      row.item.classList.toggle('is-lit', litPart !== null && (row.item.dataset.parts ?? '').split(' ').includes(litPart));
    }
    for (const [part, row] of indexRows) row.row.classList.toggle('is-lit', litPart === part);
  }

  const body = h('div', { class: 'inspector-body' }, planView, explainView, checksView, setupView);
  const el = h('div', { class: 'inspector' }, h('div', { class: 'inspector-head' }, tabList), body);
  /** @type {Record<InspectorTab, HTMLElement>} */
  const views = { plan: planView, explain: explainView, checks: checksView, setup: setupView };
  /** @type {InspectorTab | null} */
  let shownTab = null;

  return {
    el,
    update(next) {
      model = next;
      const { ui, now } = next;
      const serious = now.checks.filter((check) => check.level !== 'info');
      const worst = serious.some((check) => check.level === 'error') ? 'error' : 'warn';
      badge.hidden = serious.length === 0;
      setText(badge, String(serious.length));
      badge.className = `tab-badge is-${worst}`;
      badge.setAttribute('aria-label', serious.length ? `, ${count(serious.length, 'problem or warning', 'problems and warnings')}` : '');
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
      // Every view is kept current, so a tab switch never shows a stale plan.
      renderPlan(next);
      renderExplain(next);
      renderChecks(next);
      renderSetup(next);
    },
    highlight(node) {
      litPart = node ? partOf(node) : null;
      applyLit();
    },
  };
}
