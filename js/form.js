// @ts-check
/**
 * The Left Requirements Workbench: five visible requirement groups plus a collapsible overrides group,
 * built from fields.js and updated in place with coupling flashes and inline badges.
 */
import { fieldView, segmented } from './controls.js';
import { h, icon } from './dom.js';
import { DEFAULT_INPUTS, GROUPS, HAVE_PARTS, displayValue, fieldFor, pillarOverrideKey } from './fields.js';
import { flash } from './flash.js';
import { FRAMEWORK_SHORT, PART_NAMES, PILLAR_IDS, PILLAR_NAMES, PILLAR_OVERRIDE_NAMES, hostShort } from './names.js';

/**
 * @typedef {import('./types.js').Model} Model
 * @typedef {import('./types.js').Evaluation} Evaluation
 * @typedef {import('./types.js').Actions} Actions
 * @typedef {import('./types.js').AppliedFix} AppliedFix
 * @typedef {import('./types.js').Inputs} Inputs
 * @typedef {import('./types.js').InputKey} InputKey
 * @typedef {import('./types.js').PillarId} PillarId
 * @typedef {import('./types.js').PillarRecommendation} PillarRecommendation
 * @typedef {import('./types.js').HavePart} HavePart
 * @typedef {import('./types.js').PillarOverride} PillarOverride
 * @typedef {import('./types.js').View} View
 */

/** Maps overridable pillar option IDs back to the Requirement field choice they represent.
 * @type {Partial<Record<InputKey, { pillar: Exclude<PillarId, 'deploy' | 'model' | 'resilience'>, toChoice: Record<string, string> }>>}
 */
const FIELD_PILLAR_CHOICE = {
  memoryMode: {
    pillar: 'memory',
    toChoice: {
      'mem-external-spanner': 'external-dr',
      'mem-memory-bank': 'memory-bank',
      'mem-sessions': 'sessions',
      'mem-stateless': 'stateless',
    },
  },
  secretsStack: {
    pillar: 'secrets',
    toChoice: {
      'sec-hashicorp-vault': 'hashicorp-vault',
      'sec-secret-manager-global': 'gcp-native',
      'sec-secret-manager-regional': 'gcp-native',
      'sec-auth-manager': 'gcp-native',
    },
  },
  toolAccess: {
    pillar: 'gateway',
    toChoice: {
      'gw-apigee-extproc': 'apigee-checks',
      'gw-apigee-standalone': 'apigee-proxy',
      'gw-managed': 'direct',
      'gw-alb-armor-swp': 'direct',
    },
  },
};

/** @param {unknown} value */
function valueText(value) {
  if (Array.isArray(value)) return value.join('.');
  if (typeof value === 'boolean') return value ? '1' : '0';
  return String(value ?? '');
}

/**
 * Automatic (#1) / Option #1 / #2 / #3 / Defer for one overridable architectural pillar.
 * Only offers options that exist on this pillar's ranked list.
 * @param {Exclude<PillarId, 'deploy' | 'model' | 'resilience'>} pillar
 * @param {Actions} actions
 * @returns {View}
 */
export function overrideSwitch(pillar, actions) {
  const key = /** @type {InputKey} */ (pillarOverrideKey(pillar));
  const names = PILLAR_NAMES[pillar];
  /** @type {PillarOverride[]} */
  const allChoices = ['auto', 'opt1', 'opt2', 'opt3', 'defer'];
  const options = allChoices.map((value) => ({ value, label: PILLAR_OVERRIDE_NAMES[value] }));
  const seg = segmented(options, (value) => {
    const choice = /** @type {PillarOverride} */ (value);
    actions.change(/** @type {Partial<Inputs>} */ ({ [key]: choice }), { label: `${names.short}: ${PILLAR_OVERRIDE_NAMES[choice].toLowerCase()}` });
  });
  seg.el.classList.add('seg-list');
  seg.el.setAttribute('aria-label', `Override ${names.title.toLowerCase()}`);
  const note = h('p', { class: 'override-note' });
  const el = h('div', { class: 'override', dataset: { field: key } }, h('span', { class: 'override-label', text: 'Your choice' }), seg.el, note);
  return {
    el,
    update(model) {
      const rec = model.now.pillars[pillar];
      seg.set(rec.override);
      const hasOpt3 = rec.options.some((opt) => opt.rank === 3);
      const opt3Btn = seg.el.querySelector('[data-value="opt3"]');
      if (opt3Btn instanceof HTMLElement) opt3Btn.hidden = !hasOpt3;
      const text =
        rec.override === 'auto'
          ? 'Automatic picks the #1 option for your inputs.'
          : `Overridden to ${PILLAR_OVERRIDE_NAMES[rec.override]}. Set to Automatic (#1) to follow recommendations.`;
      note.hidden = rec.override === 'auto';
      if (note.textContent !== text) note.textContent = text;
    },
  };
}

/**
 * "Already set up in this project", for one of the four things a platform team sets up once.
 * @param {HavePart} part
 * @param {Actions} actions
 * @param {string} [label]
 * @returns {View}
 */
export function haveTick(part, actions, label = 'Already set up in this project') {
  /** @type {HavePart[]} */
  let have = [];
  const box = h('input', { type: 'checkbox' });
  box.addEventListener('change', () => {
    const next = HAVE_PARTS.filter((other) => (other === part ? box.checked : have.includes(other)));
    actions.change({ have: next }, { label: `${PART_NAMES[part].plain}: ${box.checked ? 'already set up' : 'not set up yet'}` });
  });
  const el = h(
    'label',
    { class: 'have-tick', title: 'Its steps are struck out of the setup and left out of the script.' },
    box,
    h('span', { text: label }),
  );
  return {
    el,
    update(model) {
      have = model.now.inputs.have;
      box.checked = have.includes(part);
    },
  };
}

/**
 * How many inputs of a group differ from the starting values.
 * @param {InputKey[]} keys
 * @param {Inputs} inputs
 */
export function changedIn(keys, inputs) {
  return keys.filter((key) => JSON.stringify(inputs[key]) !== JSON.stringify(DEFAULT_INPUTS[key])).length;
}

/** Primary architecture-driving fields shown upfront per group before "More options (N)". */
/** @type {Readonly<Record<string, readonly InputKey[]>>} */
export const ESSENTIAL_FIELDS = Object.freeze({
  workload: ['criticality', 'multiRegion', 'callers'],
  stack: ['host', 'framework', 'region'],
  tools: ['memoryMode', 'ragMode', 'mcpServers', 'apis', 'toolAccess'],
  security: ['sensitivity', 'vpcsc', 'encryption', 'authzModel'],
  byo: ['secretsStack', 'idpStack'],
  choices: ['have', 'ov_gateway', 'ov_tools'],
});

/** Supplemental check-ID to input-key mapping for active warnings/errors without fix patches. */
/** @type {Readonly<Record<string, readonly InputKey[]>>} */
export const CHECK_FIELD_HINTS = Object.freeze({
  'apigee-extproc-egress-only': ['ov_gateway', 'toolAccess'],
  'apigee-limits-and-preview-notes': ['toolAccess', 'region', 'vpcsc', 'allowPreview'],
  'cloudrun-default-sa-risk': ['host', 'creds'],
  'sandbox-egress-no-allowlist': ['sandbox', 'privateDest'],
  'missing-dependency': ['ov_gateway', 'ov_tools'],
  'dependency-blocked': ['allowPreview', 'region'],
  'rag-engine-region-allowlist': ['region', 'ragMode'],
  'rag-acl-confused-deputy': ['ragMode', 'authzModel'],
  'google-search-no-private-data': ['ragMode', 'googleData'],
  'google-search-untrusted-web': ['ragMode', 'untrusted'],
  'ext-vector-residency': ['ragMode', 'dataResidency'],
  'eval-telemetry-prerequisite': ['evalMode', 'evalStack'],
});

/**
 * Returns the active input keys referenced by one check (fixes + known trigger hints).
 * @param {import('./types.js').Check} check
 * @returns {InputKey[]}
 */
export function checkInputKeys(check) {
  /** @type {Set<InputKey>} */
  const out = new Set();
  for (const fix of check.fixes) {
    for (const k of Object.keys(fix.patch)) out.add(/** @type {InputKey} */ (k));
  }
  for (const hint of CHECK_FIELD_HINTS[check.id] ?? []) out.add(hint);
  return [...out];
}

/**
 * Returns every field referenced by active error/warning checks or applied fixes.
 * @param {Model} model
 * @returns {Set<InputKey>}
 */
export function flaggedFieldKeys(model) {
  /** @type {Set<InputKey>} */
  const flagged = new Set();
  for (const check of model.now.checks) {
    if (check.level === 'info') continue;
    for (const key of checkInputKeys(check)) flagged.add(key);
  }
  for (const pid of PILLAR_IDS) {
    const auto = model.now.pillars[pid]?.autoAdjusted;
    if (auto) flagged.add(auto.inputKey);
  }
  for (const fix of model.ui.appliedFixes) {
    for (const key of fix.affectedFields) {
      if (valueText(model.now.inputs[key]) === valueText(fix.after[key])) flagged.add(key);
    }
  }
  return flagged;
}

/**
 * Whether a field sits in primary view (`true`) or inside "More options (N)" (`false`).
 * Any field differing from DEFAULT_INPUTS or referenced by an active warning/error is never hidden.
 * @param {InputKey} key
 * @param {string} groupId
 * @param {Inputs} inputs
 * @param {Set<InputKey>} flagged
 * @param {string} [filterQuery]
 * @returns {boolean}
 */
export function isFieldPromoted(key, groupId, inputs, flagged, filterQuery = '') {
  if (filterQuery) return true;
  if ((ESSENTIAL_FIELDS[groupId] ?? []).includes(key)) return true;
  if (JSON.stringify(inputs[key]) !== JSON.stringify(DEFAULT_INPUTS[key])) return true;
  return flagged.has(key);
}

/**
 * One-line disabled reason when a field is irrelevant to the current plan (and still at default).
 * @param {InputKey} key
 * @param {Inputs} inputs
 * @returns {string | null}
 */
export function irrelevantReason(key, inputs) {
  const noToolsOrApis = inputs.mcpServers + inputs.apis + inputs.otherAgents === 0;
  const noExternalTargets = noToolsOrApis && inputs.ragMode !== 'byo-vector-external';
  if (key === 'toolAccess' && noToolsOrApis && inputs.toolAccess === DEFAULT_INPUTS.toolAccess) {
    return 'Add at least 1 MCP server, A2A peer, or REST API to route via Apigee.';
  }
  if (key === 'creds' && noExternalTargets && inputs.creds === DEFAULT_INPUTS.creds) {
    return 'Applies when calling MCP servers, REST APIs, A2A peers, or external vectors.';
  }
  if (key === 'privateDest' && noExternalTargets && !inputs.privateDest) {
    return 'No external MCP, REST API, or VPC vector destinations configured.';
  }
  if (key === 'actions' && noToolsOrApis && inputs.actions === DEFAULT_INPUTS.actions) {
    return 'Configure MCP servers, A2A peers, or REST APIs to set write permissions.';
  }
  if (key === 'enableGovernance' && noToolsOrApis && !inputs.enableGovernance) {
    return 'Applies when the agent calls MCP tools, A2A peers, or REST APIs.';
  }
  if (key === 'evalStack' && inputs.evalMode === 'manual' && inputs.evalStack === DEFAULT_INPUTS.evalStack) {
    return 'Applies when Offline CI/CD or Online Trace evaluation is enabled.';
  }
  return null;
}

/** Short choice labels for compact group summaries. */
const CRIT_SHORT = { tier3: 'Tier 3', tier2: 'Tier 2', tier1: 'Tier 1' };
const MR_SHORT = { auto: 'Automatic', single: 'Single region', multi: 'Multi-region' };
const CALLER_SHORT = {
  app: 'App users',
  ge: 'Gemini Enterprise',
  agents: 'Other agents',
  jobs: 'Scheduled jobs',
};
const RAG_SHORT = {
  none: 'No search grounding',
  'vertex-ai-search': 'Agent Search',
  'rag-engine': 'RAG Engine',
  'google-search': 'Google Search',
  'byo-vector': 'Cloud vector DB',
  'byo-vector-external': 'External vector DB',
};
const MEM_SHORT = { stateless: 'Stateless', sessions: 'Sessions', 'memory-bank': 'Memory Bank', 'external-dr': 'Spanner / Firestore' };
const AUTHZ_SHORT = {
  'agent-rbac': 'Agent role access',
  'user-obo': 'User delegation (OBO)',
  'hitl-policy': 'Human approval + policy',
};
const ENC_SHORT = { 'google-managed': 'Google keys', cmek: 'Cloud KMS', ekm: 'External key (EKM)' };
const SENS_SHORT = { public: 'Public', internal: 'Internal', personal: 'Personal', regulated: 'Regulated' };

/**
 * Plain one-line summary of the current answers inside one Requirements card.
 * @param {string} groupId
 * @param {Inputs} inputs
 * @param {Evaluation} [evaluation]
 * @returns {string}
 */
export function groupSummary(groupId, inputs, evaluation = undefined) {
  switch (groupId) {
    case 'workload':
      return `${CRIT_SHORT[inputs.criticality]} · ${MR_SHORT[inputs.multiRegion]} · ${CALLER_SHORT[inputs.callers]}`;
    case 'stack':
      return `${FRAMEWORK_SHORT[inputs.framework]} · ${hostShort(inputs.host)} · ${inputs.region}`;
    case 'tools': {
      const memRec = evaluation?.pillars?.memory;
      const memChoice =
        memRec?.verdict === 'recommended' ? FIELD_PILLAR_CHOICE.memoryMode?.toChoice[memRec.selectedOption.id] : undefined;
      const effectiveMem = memChoice ?? inputs.memoryMode;
      const memSuffix = memRec?.autoAdjusted ? ' (auto)' : memRec && memRec.override !== 'auto' ? ' (override)' : '';
      const memShort = /** @type {Record<string, string>} */ (MEM_SHORT);
      const memText = `${memShort[effectiveMem] ?? MEM_SHORT[inputs.memoryMode]}${memSuffix}`;
      const destParts = [];
      if (inputs.mcpServers > 0) destParts.push(`${inputs.mcpServers} tool server${inputs.mcpServers === 1 ? '' : 's'} (MCP)`);
      if (inputs.apis > 0) destParts.push(`${inputs.apis} API${inputs.apis === 1 ? '' : 's'}`);
      if (inputs.otherAgents > 0) destParts.push(`${inputs.otherAgents} peer agent${inputs.otherAgents === 1 ? '' : 's'} (A2A)`);
      const destText = destParts.length ? destParts.join(', ') : 'No external tools';
      const taText = inputs.toolAccess === 'apigee-proxy' ? ' · Apigee proxy' : inputs.toolAccess === 'apigee-checks' ? ' · Apigee checks' : '';
      return `${memText} · ${RAG_SHORT[inputs.ragMode]} · ${destText}${taText}`;
    }
    case 'security': {
      const extras = [inputs.vpcsc ? 'VPC perimeter (VPC-SC)' : '', inputs.hipaa ? 'HIPAA' : '', inputs.dataResidency ? 'Residency' : ''].filter(Boolean);
      return `${SENS_SHORT[inputs.sensitivity]} · ${AUTHZ_SHORT[inputs.authzModel]} · ${ENC_SHORT[inputs.encryption]}${extras.length ? ` · ${extras.join(', ')}` : ''}`;
    }
    case 'byo': {
      const custom = [];
      if (inputs.secretsStack !== 'gcp-native') custom.push('HashiCorp Vault');
      if (inputs.idpStack !== 'gcp-iam') custom.push('Okta / Entra ID');
      if (inputs.siemStack !== 'cloud-native') custom.push('Datadog / Splunk');
      if (inputs.evalStack !== 'gcp-native') custom.push(inputs.evalStack === 'byo-oss-eval' ? 'Open-source eval' : 'Hybrid eval');
      return custom.length ? custom.join(' · ') : 'All Google Cloud native';
    }
    case 'choices': {
      const ovCount = GROUPS.find((g) => g.id === 'choices')?.keys.filter((k) => k.startsWith('ov_') && inputs[k] !== 'auto').length ?? 0;
      const haveCount = inputs.have.length;
      if (!ovCount && !haveCount) return 'All Automatic (#1) · 0 set up';
      const bits = [];
      if (ovCount) bits.push(`${ovCount} override${ovCount === 1 ? '' : 's'}`);
      if (haveCount) bits.push(`${haveCount} already set up`);
      return bits.join(' · ');
    }
    default:
      return '';
  }
}

/**
 * Whether a choice field fits as compact chips (2-4 short options) instead of stacked radio rows.
 * @param {import('./types.js').Field} field
 * @returns {boolean}
 */
function isCompactChipField(field) {
  if (field.type !== 'choice' || !field.choices) return false;
  if (field.choices.length < 2 || field.choices.length > 4) return false;
  const maxLen = Math.max(...field.choices.map((c) => c.label.length));
  return maxLen <= 34;
}

/**
 * Searches a field by label, key, help text, and choice labels.
 * @param {import('./types.js').Field} field
 * @param {string} query
 */
function matchesFieldQuery(field, query) {
  if (!query) return true;
  const hay = [
    field.label,
    field.key,
    field.help,
    ...(field.choices?.map((c) => c.label) ?? []),
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(query);
}

/**
 * Strip leading `"1. "` prefix since bounded cards render an explicit badge number.
 * @param {string} label
 */
function stripGroupNum(label) {
  return label.replace(/^\d+\.\s*/, '');
}

/**
 * @param {Actions} actions
 * @returns {View & { reveal: (group?: string, keys?: InputKey[], opts?: { focus?: boolean }) => void, flash: (keys: InputKey[]) => void }}
 */
export function createForm(actions) {
  /** @type {View[]} */
  const views = [];
  /** @type {Set<string>} */
  const openGroups = new Set([GROUPS[0]?.id ?? 'workload']);
  /** @type {Set<string>} */
  const expandedMore = new Set();
  /** @type {Set<InputKey>} */
  const openHelp = new Set();
  /** @type {Map<string, { section: HTMLElement, btn: HTMLButtonElement, body: HTMLElement, summaryEl: HTMLElement, changedEl: HTMLElement, moreBtn: HTMLButtonElement, keys: InputKey[] }>} */
  const sections = new Map();
  /** @type {Map<InputKey, { el: HTMLElement, view: View, groupId: string, reasonEl: HTMLElement, autoEl: HTMLElement, infoBtn: HTMLButtonElement | null, fixPill: HTMLElement }>} */
  const rowMeta = new Map();
  /** @type {Model | null} */
  let latestModel = null;
  let filterQuery = '';

  const root = h('form', {
    class: 'form',
    novalidate: true,
    'aria-label': 'Requirements',
    onsubmit: (/** @type {Event} */ event) => event.preventDefault(),
  });

  const noMatchBox = h(
    'div',
    { class: 'req-empty', hidden: true },
    h('p', { class: 'empty', text: 'No requirements match that search.' }),
  );
  const clearEmptyBtn = h('button', {
    type: 'button',
    class: 'link-button',
    text: 'Clear search',
    onclick: () => setFilter(''),
  });
  noMatchBox.append(clearEmptyBtn);

  GROUPS.forEach((group, groupIndex) => {
    const bodyId = `group-body-${group.id}`;
    const headId = `group-${group.id}`;
    const list = h('div', { class: 'form-rows' });

    for (const key of group.keys) {
      const field = fieldFor(key);
      const view = fieldView(field, actions);
      views.push(view);

      if (isCompactChipField(field)) view.el.classList.add('is-compact-chips');

      const helpEl = view.el.querySelector('.field-help');
      const labelEl = view.el.querySelector('.field-label');
      /** @type {HTMLButtonElement | null} */
      let infoBtn = null;
      if (helpEl instanceof HTMLElement && !helpEl.hidden && labelEl instanceof HTMLElement) {
        infoBtn = /** @type {HTMLButtonElement} */ (
          h(
            'button',
            {
              type: 'button',
              class: 'icon-button field-info-btn',
              'aria-expanded': 'false',
              'aria-controls': helpEl.id,
              'aria-label': `Details for ${field.label}`,
              title: 'Show details',
              onclick: (/** @type {Event} */ ev) => {
                ev.stopPropagation();
                if (openHelp.has(key)) openHelp.delete(key);
                else openHelp.add(key);
                syncHelp(key);
              },
            },
            icon('info'),
          )
        );
        labelEl.insertAdjacentElement('afterend', infoBtn);
      }

      const pill = h('span', { class: 'field-fix-pill', hidden: true });
      const fieldRow = view.el.querySelector('.field-row');
      if (fieldRow) fieldRow.append(pill);
      else view.el.prepend(pill);

      const reasonEl = h('p', { class: 'field-disabled-reason', hidden: true });
      const autoEl = h('div', { class: 'field-auto-note', hidden: true });
      view.el.append(reasonEl, autoEl);

      rowMeta.set(key, { el: view.el, view, groupId: group.id, reasonEl, autoEl, infoBtn, fixPill: pill });
      list.append(view.el);
    }

    const numBadge = h('span', { class: 'group-num', 'aria-hidden': 'true', text: String(groupIndex + 1) });
    const titleEl = h('span', { class: 'group-title', id: headId, text: stripGroupNum(group.label) });
    const changedEl = h('span', { class: 'group-changed' });
    const chevronEl = h('span', { class: 'group-chevron', 'aria-hidden': 'true' }, icon('chevron'));
    const summaryEl = h('span', { class: 'group-summary' });

    const headBtn = /** @type {HTMLButtonElement} */ (
      h(
        'button',
        {
          type: 'button',
          class: 'group-head',
          'aria-expanded': String(openGroups.has(group.id)),
          'aria-controls': bodyId,
          onclick: () => toggleGroup(group.id),
        },
        h('span', { class: 'group-head-top' }, numBadge, titleEl, changedEl, chevronEl),
        summaryEl,
      )
    );

    const moreBtn = /** @type {HTMLButtonElement} */ (
      h('button', {
        type: 'button',
        class: 'link-button group-more-btn',
        'aria-expanded': 'false',
        hidden: true,
        onclick: () => {
          if (expandedMore.has(group.id)) expandedMore.delete(group.id);
          else expandedMore.add(group.id);
          syncCards();
        },
      })
    );

    const noteEl =
      group.id === 'choices'
        ? h('p', { class: 'group-note', text: 'Each pillar is recommended for you. Pick #1, #2, #3, or Defer here, or beside its explanation.' })
        : null;

    const body = h(
      'div',
      { class: 'group-body', id: bodyId, hidden: !openGroups.has(group.id) },
      noteEl,
      list,
      moreBtn,
    );

    const section = h(
      'section',
      { class: `group req-card${openGroups.has(group.id) ? ' is-open' : ''}`, 'aria-labelledby': headId, dataset: { group: group.id } },
      headBtn,
      body,
    );

    sections.set(group.id, { section, btn: headBtn, body, summaryEl, changedEl, moreBtn, keys: group.keys });
    root.append(section);
  });
  root.append(noMatchBox);

  /** @param {InputKey} key */
  function syncHelp(key) {
    const meta = rowMeta.get(key);
    if (!meta) return;
    const isOpen = openHelp.has(key);
    meta.el.classList.toggle('is-help-open', isOpen);
    if (meta.infoBtn) meta.infoBtn.setAttribute('aria-expanded', String(isOpen));
  }

  /** @param {string} groupId */
  function toggleGroup(groupId) {
    const isOpen = openGroups.has(groupId);
    if (isOpen) {
      openGroups.delete(groupId);
    } else {
      if (typeof window !== 'undefined' && window.innerWidth <= 860) openGroups.clear();
      openGroups.add(groupId);
    }
    syncCards();
  }

  function syncCards() {
    const model = latestModel;
    const inputs = model?.now.inputs ?? DEFAULT_INPUTS;
    const flagged = model ? flaggedFieldKeys(model) : new Set();
    const q = filterQuery.trim().toLowerCase();
    let anyCardVisible = false;

    for (const group of GROUPS) {
      const entry = sections.get(group.id);
      if (!entry) continue;

      let matchedCount = 0;
      let secondaryCount = 0;
      const showMore = expandedMore.has(group.id);

      for (const key of group.keys) {
        const meta = rowMeta.get(key);
        if (!meta) continue;
        const field = fieldFor(key);
        const matches = matchesFieldQuery(field, q);
        if (matches) matchedCount++;

        const promoted = isFieldPromoted(key, group.id, inputs, flagged, q);
        if (!promoted && matches) secondaryCount++;

        const visible = matches && (promoted || showMore || Boolean(q));
        meta.el.hidden = !visible;
        meta.el.classList.toggle('is-secondary', !promoted);
      }

      const cardVisible = !q || matchedCount > 0;
      entry.section.hidden = !cardVisible;
      if (cardVisible) anyCardVisible = true;

      const isOpen = q ? matchedCount > 0 : openGroups.has(group.id);
      entry.body.hidden = !isOpen;
      entry.btn.setAttribute('aria-expanded', String(isOpen));
      entry.section.classList.toggle('is-open', isOpen);

      const summary = groupSummary(group.id, inputs, model?.now);
      if (entry.summaryEl.textContent !== summary) entry.summaryEl.textContent = summary;

      if (q || secondaryCount === 0) {
        entry.moreBtn.hidden = true;
      } else {
        entry.moreBtn.hidden = false;
        entry.moreBtn.setAttribute('aria-expanded', String(showMore));
        entry.moreBtn.textContent = showMore ? 'Fewer options' : `More options (${secondaryCount})`;
      }
    }

    noMatchBox.hidden = anyCardVisible;
    expandAllBtn.disabled = GROUPS.every((g) => openGroups.has(g.id));
    collapseAllBtn.disabled = openGroups.size === 0;
  }

  const filterInput = /** @type {HTMLInputElement} */ (
    h('input', {
      type: 'search',
      class: 'req-filter-input',
      placeholder: 'Find a requirement',
      'aria-label': 'Find a requirement',
      autocomplete: 'off',
      spellcheck: 'false',
    })
  );
  const filterClear = /** @type {HTMLButtonElement} */ (
    h(
      'button',
      {
        type: 'button',
        class: 'icon-button req-filter-clear',
        'aria-label': 'Clear requirement search',
        title: 'Clear search',
        hidden: true,
        onclick: () => setFilter(''),
      },
      icon('close'),
    )
  );
  /** @param {string} val */
  function setFilter(val) {
    filterQuery = val;
    if (filterInput.value !== val) filterInput.value = val;
    filterClear.hidden = !val.trim();
    syncCards();
  }
  filterInput.addEventListener('input', () => setFilter(filterInput.value));

  const expandAllBtn = /** @type {HTMLButtonElement} */ (
    h('button', {
      type: 'button',
      class: 'link-button req-bulk-btn',
      text: 'Expand all',
      onclick: () => {
        for (const g of GROUPS) openGroups.add(g.id);
        syncCards();
      },
    })
  );
  const collapseAllBtn = /** @type {HTMLButtonElement} */ (
    h('button', {
      type: 'button',
      class: 'link-button req-bulk-btn',
      text: 'Collapse all',
      onclick: () => {
        openGroups.clear();
        syncCards();
      },
    })
  );

  const toolbar = h(
    'div',
    { class: 'req-toolbar' },
    h('div', { class: 'req-search-wrap' }, filterInput, filterClear),
    h('div', { class: 'req-toolbar-actions' }, expandAllBtn, h('span', { class: 'req-sep', 'aria-hidden': 'true', text: '·' }), collapseAllBtn),
  );

  const collapse = h(
    'button',
    {
      type: 'button',
      class: 'icon-button drawer-close',
      'aria-label': 'Collapse requirements panel',
      title: 'Collapse requirements panel',
      onclick: () => actions.toggleLeft(),
    },
    icon('panelLeft'),
  );
  const reset = h(
    'button',
    { type: 'button', class: 'link-button drawer-reset', title: 'Undo brings them back.', onclick: () => actions.reset() },
    icon('reset'),
    'Back to the starting values',
  );
  const head = h('header', { class: 'drawer-head' }, h('h2', { id: 'drawer-title', text: 'Requirements' }), collapse);
  const el = h(
    'div',
    { class: 'form-wrap', role: 'region', 'aria-labelledby': 'drawer-title' },
    head,
    toolbar,
    root,
    h('footer', { class: 'drawer-foot' }, reset),
  );

  el.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.defaultPrevented && window.innerWidth <= 1023 && window.innerWidth > 860) {
      event.preventDefault();
      actions.toggleLeft();
    }
  });

  /** @type {Inputs | null} */
  let prevInputs = null;

  /** @param {HTMLElement} rowEl */
  const clearAutoBadges = (rowEl) => {
    for (const btn of rowEl.querySelectorAll('.seg-option')) {
      const b = btn.querySelector('.choice-badge');
      if (b instanceof HTMLElement && b.dataset.autoBadge === '1') {
        if (b.textContent === b.dataset.autoTag) {
          b.hidden = true;
          b.textContent = '';
          b.className = 'choice-badge';
        }
        delete b.dataset.autoBadge;
        delete b.dataset.autoTag;
      }
    }
  };

  /**
   * @param {HTMLElement} rowEl
   * @param {string} value
   * @param {string} tag
   * @param {'accent' | 'warn' | 'muted'} tone
   */
  const setAutoBadge = (rowEl, value, tag, tone) => {
    for (const btn of rowEl.querySelectorAll('.seg-option')) {
      if (!(btn instanceof HTMLElement) || btn.dataset.value !== value) continue;
      const b = btn.querySelector('.choice-badge');
      if (!(b instanceof HTMLElement)) continue;
      if (!b.hidden && b.dataset.autoBadge !== '1') continue;
      b.textContent = tag;
      b.className = `choice-badge is-${tone}`;
      b.hidden = false;
      b.dataset.autoBadge = '1';
      b.dataset.autoTag = tag;
    }
  };

  return {
    el,
    update(model) {
      latestModel = model;
      for (const view of views) view.update(model);

      /** @type {Map<InputKey, AppliedFix>} */
      const activeFixByField = new Map();
      for (const fix of model.ui.appliedFixes) {
        for (const key of fix.affectedFields) {
          if (!activeFixByField.has(key) && valueText(model.now.inputs[key]) === valueText(fix.after[key])) {
            activeFixByField.set(key, fix);
          }
        }
      }

      /** @type {Map<InputKey, PillarRecommendation>} */
      const autoByField = new Map();
      for (const pid of PILLAR_IDS) {
        const rec = model.now.pillars[pid];
        if (rec?.autoAdjusted) autoByField.set(rec.autoAdjusted.inputKey, rec);
      }

      for (const [key, meta] of rowMeta) {
        clearAutoBadges(meta.el);
        const fix = activeFixByField.get(key);
        meta.el.classList.toggle('is-fix-changed', Boolean(fix));
        meta.fixPill.hidden = !fix;
        meta.fixPill.textContent = fix ? 'Changed by fix' : '';
        if (fix) meta.fixPill.title = fix.summary;
        else meta.fixPill.removeAttribute('title');

        const reason = irrelevantReason(key, model.now.inputs);
        const wasIrrelevant = meta.el.classList.contains('is-irrelevant');
        meta.el.classList.toggle('is-irrelevant', Boolean(reason));
        meta.reasonEl.hidden = !reason;
        if (reason) {
          if (meta.reasonEl.textContent !== reason) meta.reasonEl.textContent = reason;
          for (const ctrl of meta.el.querySelectorAll('button, input, select')) {
            if (ctrl instanceof HTMLElement && !ctrl.classList.contains('field-info-btn') && !ctrl.classList.contains('source')) {
              if ('disabled' in ctrl) /** @type {HTMLButtonElement | HTMLInputElement | HTMLSelectElement} */ (ctrl).disabled = true;
              ctrl.setAttribute('aria-disabled', 'true');
            }
          }
        } else if (wasIrrelevant) {
          for (const ctrl of meta.el.querySelectorAll('button, input, select')) {
            if (ctrl instanceof HTMLElement && !ctrl.classList.contains('field-info-btn') && !ctrl.classList.contains('source')) {
              if ('disabled' in ctrl) /** @type {HTMLButtonElement | HTMLInputElement | HTMLSelectElement} */ (ctrl).disabled = false;
              ctrl.removeAttribute('aria-disabled');
            }
          }
          meta.view.update(model);
        }

        const autoRec = autoByField.get(key);
        const mapping = FIELD_PILLAR_CHOICE[key];
        const mappedRec = mapping ? model.now.pillars[mapping.pillar] : undefined;
        if (!reason && autoRec?.autoAdjusted) {
          const recChoice = mapping ? mapping.toChoice[autoRec.selectedOption.id] : undefined;
          if (recChoice) setAutoBadge(meta.el, recChoice, 'Recommended for your inputs', 'accent');
          const ovKey = pillarOverrideKey(autoRec.pillar);
          const userOpt =
            mapping && ovKey
              ? autoRec.options.find((o) => mapping.toChoice[o.id] === String(model.now.inputs[key]) && o.rank > 1 && o.available)
              : undefined;
          const sig = `auto:${autoRec.pillar}:${autoRec.selectedOption.id}:${autoRec.autoAdjusted.reason}:${userOpt?.id ?? ''}`;
          meta.el.classList.add('is-auto-adjusted');
          meta.autoEl.hidden = false;
          if (meta.autoEl.dataset.sig !== sig) {
            meta.autoEl.dataset.sig = sig;
            meta.autoEl.replaceChildren(
              h('span', {
                class: 'field-auto-lead',
                text:
                  autoRec.autoAdjusted.kind === 'promoted'
                    ? `Recommended (${autoRec.selectedOption.shortName}): `
                    : `Fallback (${autoRec.selectedOption.shortName}): `,
              }),
              h('span', { text: autoRec.autoAdjusted.reason }),
              ...(ovKey && userOpt
                ? [
                    h('button', {
                      type: 'button',
                      class: 'link-button field-auto-override',
                      text: 'Keep as Your override',
                      onclick: () =>
                        actions.change(/** @type {any} */ ({ [ovKey]: `opt${userOpt.rank}` }), {
                          label: `${PILLAR_NAMES[autoRec.pillar].short}: ${userOpt.shortName}`,
                        }),
                    }),
                  ]
                : []),
            );
          }
        } else if (!reason && mapping && mappedRec && mappedRec.override !== 'auto') {
          const recOpt = mappedRec.options[0];
          const recChoice = recOpt ? mapping.toChoice[recOpt.id] : undefined;
          const activeChoice = mapping.toChoice[mappedRec.selectedOption.id];
          if (recOpt && recChoice && activeChoice && recChoice !== activeChoice) {
            setAutoBadge(meta.el, recChoice, 'Recommended for your inputs', 'accent');
            setAutoBadge(meta.el, activeChoice, 'Your override', 'warn');
            const ovKey = pillarOverrideKey(mappedRec.pillar);
            const sig = `ov:${mappedRec.pillar}:${mappedRec.selectedOption.id}:${recOpt.id}`;
            meta.el.classList.add('is-auto-adjusted');
            meta.autoEl.hidden = false;
            if (meta.autoEl.dataset.sig !== sig) {
              meta.autoEl.dataset.sig = sig;
              meta.autoEl.replaceChildren(
                h('span', { class: 'field-auto-lead', text: 'Your override: ' }),
                h('span', { text: `Using ${mappedRec.selectedOption.shortName} instead of ${recOpt.shortName}.` }),
                ...(ovKey
                  ? [
                      h('button', {
                        type: 'button',
                        class: 'link-button field-auto-override',
                        text: 'Use Recommended (#1)',
                        onclick: () =>
                          actions.change(/** @type {any} */ ({ [ovKey]: 'auto' }), {
                            label: `${PILLAR_NAMES[mappedRec.pillar].short}: automatic`,
                          }),
                      }),
                    ]
                  : []),
              );
            }
          } else {
            meta.el.classList.remove('is-auto-adjusted');
            meta.autoEl.hidden = true;
            if (meta.autoEl.dataset.sig) {
              delete meta.autoEl.dataset.sig;
              meta.autoEl.replaceChildren();
            }
          }
        } else {
          meta.el.classList.remove('is-auto-adjusted');
          meta.autoEl.hidden = true;
          if (meta.autoEl.dataset.sig) {
            delete meta.autoEl.dataset.sig;
            meta.autoEl.replaceChildren();
          }
        }
      }

      for (const group of GROUPS) {
        const entry = sections.get(group.id);
        if (!entry) continue;
        const n = changedIn(group.keys, model.now.inputs);
        const hasFix = group.keys.some((key) => activeFixByField.has(key));
        const text = n ? (hasFix ? `${n} changed · fix` : `${n} changed`) : '';
        if (entry.changedEl.textContent !== text) entry.changedEl.textContent = text;
        entry.changedEl.classList.toggle('is-fix-changed', hasFix);
        entry.section.classList.toggle('has-changed', n > 0);
      }

      syncCards();

      const inputsChanged = prevInputs !== null && model.now.inputs !== prevInputs;
      prevInputs = model.now.inputs;
      if (inputsChanged && model.lastCoupled.length > 0) {
        for (const key of model.lastCoupled) {
          const row = rowMeta.get(key)?.el;
          if (!row) continue;
          flash(row);
          row.classList.add('is-coupled');
          const stamp = String(performance.now());
          row.dataset.coupled = stamp;
          window.setTimeout(() => {
            if (row.dataset.coupled === stamp) row.classList.remove('is-coupled');
          }, 1400);
        }
      }
      reset.hidden = model.isDefault;
    },
    flash(keys) {
      for (const key of keys) flash(rowMeta.get(key)?.el);
    },
    reveal(group, keys = [], opts = {}) {
      const shouldFocus = opts.focus !== false;
      if (filterQuery) {
        const q = filterQuery.trim().toLowerCase();
        const hiddenByFilter = keys.some((k) => !matchesFieldQuery(fieldFor(k), q));
        if (hiddenByFilter) setFilter('');
      }
      const targetGroup = group ?? (keys[0] ? fieldFor(keys[0]).group : undefined);
      if (targetGroup) {
        if (typeof window !== 'undefined' && window.innerWidth <= 860 && !openGroups.has(targetGroup)) openGroups.clear();
        openGroups.add(targetGroup);
      }
      for (const key of keys) {
        const grp = fieldFor(key).group;
        openGroups.add(grp);
        expandedMore.add(grp);
      }
      syncCards();

      const wanted = keys.map((key) => rowMeta.get(key)?.el).filter((row) => row instanceof HTMLElement);
      const target = targetGroup ? sections.get(targetGroup) : undefined;
      const scrollRun = () => {
        const first = wanted[0] ?? target?.section;
        if (!first) return;
        first.scrollIntoView?.({ block: 'nearest' });
        for (const row of wanted) {
          flash(row);
          row.classList.add('is-jump-highlight');
          const stamp = String(performance.now());
          row.dataset.jump = stamp;
          window.setTimeout(() => {
            if (row.dataset.jump === stamp) row.classList.remove('is-jump-highlight');
          }, 1600);
        }
        if (shouldFocus) {
          const control = first.querySelector('input:not([disabled]), select:not([disabled]), button:not(.source):not(.field-info-btn):not([disabled])');
          if (control instanceof HTMLElement) control.focus?.({ preventScroll: true });
        }
      };
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(scrollRun);
      else scrollRun();
    },
  };
}
