// @ts-check
/**
 * The Right Architect Inspector. Five views of one reference architecture:
 * Blueprint (posture + 10 prescriptive pillars), Explain (24 unique ComponentIds + owning pillar #1/#2/#3 options),
 * Compare (Pin Baseline + What-If triggers + delta diff), Checks (with 1-click fixes), Setup (37 ordered steps).
 */
import { fieldView, inlineNameFields } from './controls.js';
import { h, icon, replace, setText } from './dom.js';
import { RAG_ENGINE_ALLOWLIST_REGIONS, RAG_ENGINE_UNSUPPORTED_REGIONS, REGION_LISTS } from './engine.js';
import { WHAT_IF_PRESETS } from './examples.js';
import { REGIONS, fieldFor, pillarOverrideKey } from './fields.js';

const GW_EXCLUDED_REGIONS = REGION_LISTS.find((entry) => entry.rule === 'A-REG-GW')?.regions ?? [];
const GW_ALB_PREVIEW_REGIONS = REGION_LISTS.find((entry) => entry.rule === 'A-REG-HOST:cloudrun')?.regions ?? [];
const RAG_ENGINE_GA_REGIONS = ['europe-west3', 'europe-west4', ...RAG_ENGINE_ALLOWLIST_REGIONS.filter((r) => r === 'us-central1' || r === 'us-east4')];
import { checkInputKeys, haveTick } from './form.js';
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
import { encodeInputs } from './store.js';

/**
 * @typedef {import('./types.js').Model} Model
 * @typedef {import('./types.js').Plan} Plan
 * @typedef {import('./types.js').ComponentScope} ComponentScope
 * @typedef {import('./types.js').Actions} Actions
 * @typedef {import('./types.js').AppliedFix} AppliedFix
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

/** The inputs most relevant when clicking each of the 33 diagram components. */
/** @type {Partial<Record<ComponentId, InputKey[]>>} */
export const NODE_INPUTS = {
  caller: ['callers', 'creds', 'authzModel'],
  'idp-byo': ['idpStack'],
  'cloud-armor': ['host', 'criticality', 'untrusted'],
  'global-alb': ['multiRegion', 'criticality', 'host'],
  'gke-mcg': ['multiRegion', 'criticality', 'host'],
  'cloudrun-facade': ['multiRegion', 'criticality', 'host'],
  'apigee-edge': ['apis', 'actions', 'host', 'toolAccess'],
  'gateway-in': ['host', 'framework', 'privateDest', 'authzModel'],
  'gateway-out': ['host', 'framework', 'privateDest', 'authzModel', 'toolAccess'],
  'access-uap': ['mcpServers', 'otherAgents', 'apis', 'host', 'authzModel', 'toolAccess'],
  'model-armor': ['untrusted', 'sensitivity', 'host', 'allowPreview'],
  'semantic-gov': ['enableGovernance', 'actions', 'allowPreview', 'privateDest', 'authzModel'],
  compute: ['host', 'framework', 'region', 'criticality'],
  identity: ['host', 'idpStack', 'authzModel'],
  'auth-manager': ['creds', 'secretsStack', 'framework', 'host', 'authzModel'],
  'secret-manager': ['secretsStack', 'creds', 'dataResidency', 'encryption'],
  'hashicorp-vault': ['secretsStack', 'encryption', 'privateDest'],
  'kms-ekm': ['encryption', 'secretsStack', 'dataResidency'],
  sessions: ['memoryMode', 'dataResidency', 'encryption'],
  'memory-bank': ['memoryMode', 'dataResidency', 'encryption'],
  'spanner-dr': ['memoryMode', 'multiRegion', 'criticality', 'encryption'],
  'tools-mcp': ['mcpServers', 'privateDest', 'creds', 'actions', 'authzModel', 'toolAccess'],
  'dest:a2a': ['otherAgents', 'privateDest', 'actions'],
  'dest:api': ['apis', 'creds', 'privateDest', 'actions', 'toolAccess'],
  'sandbox-exec': ['sandbox', 'privateDest', 'untrusted'],
  catalog: ['mcpServers', 'otherAgents', 'apis', 'host', 'toolAccess'],
  'rag-grounding': ['ragMode', 'googleData', 'dataResidency', 'encryption', 'idpStack', 'authzModel'],
  'model-endpoint': ['modelMode', 'dataResidency', 'region'],
  'dest:data': ['googleData', 'sensitivity', 'vpcsc', 'authzModel'],
  'eval-engine': ['evalMode', 'evalStack', 'framework', 'siemStack'],
  'cloud-trace-log': ['evalMode', 'evalStack', 'siemStack', 'framework'],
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
      const gaRegions = new Set(RAG_ENGINE_GA_REGIONS);
      const unsupportedRegions = new Set(RAG_ENGINE_UNSUPPORTED_REGIONS);
      if (gaRegions.has(plan.inputs.region)) return 'ga';
      if (unsupportedRegions.has(plan.inputs.region)) return 'unstated';
      return 'preview';
    }
    if (plan.inputs.ragMode === 'byo-vector-external') return 'unstated';
    return 'ga';
  }
  if (/\(Limited Preview/i.test(component.product)) return 'limited';
  if (/\(Preview\)/i.test(component.product) || component.sources.some((s) => s === 'gov-preview')) return 'preview';
  if (component.id === 'hashicorp-vault' || component.id === 'external-siem') return 'unstated';
  if (component.id === 'compute' || component.id === 'model-endpoint' || component.id === 'eval-engine') return fallbackStage;
  const doc = firstDoc(component.sources);
  if (!doc) return 'unstated';
  if (doc.stage === 'Preview') return 'preview';
  return 'ga';
}

/**
 * Resolves the primary component whose location scope summarizes a pillar when no single box is selected.
 * @param {PillarId} pillar
 * @param {Plan} plan
 * @returns {ComponentId | null}
 */
function pillarScopeComponent(pillar, plan) {
  const { inputs, pillars, decisions, apigeeInPath, apigeeExtProc } = plan;
  switch (pillar) {
    case 'deploy':
      return 'compute';
    case 'model':
      return 'model-endpoint';
    case 'identity':
      return 'identity';
    case 'secrets':
      return inputs.secretsStack === 'hashicorp-vault' ? 'hashicorp-vault' : 'secret-manager';
    case 'guardrails':
      if (pillars.guardrails.verdict !== 'recommended') return null;
      return pillars.guardrails.selectedOption.id === 'guard-semantic-only' ? 'semantic-gov' : 'model-armor';
    case 'memory':
      if (pillars.memory.verdict !== 'recommended') return null;
      if (pillars.memory.selectedOption.id === 'mem-external-spanner') return 'spanner-dr';
      return inputs.memoryMode === 'memory-bank' ? 'memory-bank' : 'sessions';
    case 'tools':
      if (inputs.ragMode !== 'none') return 'rag-grounding';
      if (inputs.mcpServers > 0) return 'tools-mcp';
      return 'catalog';
    case 'gateway':
      if (apigeeInPath || apigeeExtProc) return 'apigee-edge';
      return decisions.gatewayIn.included ? 'gateway-in' : 'gateway-out';
    case 'eval':
      return 'eval-engine';
    case 'resilience':
      return null;
  }
}

/**
 * Plain badge summarizing whether a component runs shared across regions or needs a per-region standby copy.
 * @param {ComponentScope} scope
 * @returns {string}
 */
function scopeBadgeText(scope) {
  switch (scope.kind) {
    case 'global':
      return 'Global · Shared';
    case 'multi-region':
      return 'Multi-region · Shared';
    case 'regional':
      return scope.needsStandbyCopy ? 'Regional · Primary + standby' : 'Regional · Single region';
    case 'external':
      return 'External · Customer-managed';
  }
}

/**
 * Plain statement of how availability or failover works for a component's derived scope.
 * @param {ComponentScope} scope
 * @returns {string}
 */
function scopeBasisText(scope) {
  switch (scope.resilienceBasis) {
    case 'native-sla':
      return 'Resilience: covered by a published Google Cloud Service Level Agreement (SLA).';
    case 'multi-region-no-sla':
      return 'Multi-region trade-off: Google Cloud documentation states no cross-region failover Service Level Agreement (SLA) for this shared endpoint.';
    case 'regional-convention':
      return scope.needsStandbyCopy
        ? 'Standby design: customer-built copy in the secondary region (blueprint convention, not automatic failover).'
        : 'Regional scope: deploys inside your chosen region.';
    case 'external':
      return 'External responsibility: uptime and cross-region failover depend on the external provider or customer operations.';
  }
}

/**
 * Multi-region vs single-region trade-off guidance when a Google Cloud service offers a multi-region or global option.
 * @param {ComponentId} cid
 * @param {Plan} plan
 * @returns {{ text: string, sources: SourceId[] } | null}
 */
function scopeTradeoff(cid, plan) {
  const { inputs, pillars } = plan;
  const scope = plan.scopes?.[cid];
  if (!scope) return null;
  switch (cid) {
    case 'compute':
      if (inputs.host !== 'runtime') return null;
      return {
        text: 'Multi-region option: Vertex AI Agent Runtime offers us and eu endpoints without standby pairs, but disables Customer-Managed Encryption Keys (CMEK) and publishes no Service Level Agreement (SLA) for failover.',
        sources: ['ha-rt-multiregion-endpoints', 'rt-cmek-single-region', 'c-rt-no-dr-docs'],
      };
    case 'model-armor':
      if (scope.kind === 'multi-region') {
        return {
          text: 'Multi-region trade-off: one us or eu template avoids duplicate regional templates, but disallows Agent Gateway attachment, own encryption keys, and single-region residency.',
          sources: ['ha-ma-multiregions', 'arm-same-region', 'arm-no-global-ops'],
        };
      }
      if (plan.multiRegionJurisdiction && pillars.guardrails.verdict === 'recommended') {
        return {
          text: 'Multi-region option: direct REST or standalone Apigee supports us and eu templates when residency and own keys are off, while gateway-attached Model Armor requires per-region templates.',
          sources: ['ha-ma-multiregions', 'arm-same-region'],
        };
      }
      return null;
    case 'secret-manager':
      if (scope.kind === 'global') {
        return {
          text: `Global trade-off: automatic global replication removes standby secret management (${plan.cardFacts?.['secret-manager']?.slaLabel ?? 'Secret SLA'}), but replicates payloads worldwide outside single-region residency.`,
          sources: ['kms-secret-replication', 'ha-secret-sla'],
        };
      }
      return {
        text: 'Multi-region option: global automatic replication avoids standby secrets, whereas regional secrets enforce single-region custody with matching regional keys.',
        sources: ['kms-secret-regional', 'kms-secret-replication'],
      };
    case 'auth-manager':
      if (scope.kind === 'multi-region') {
        return {
          text: 'Multi-region trade-off: us and eu auth providers work across regions (generally available) without standby copies, unless coupled to regional Agent Registry clients.',
          sources: ['id-multiregion-ga', 'am-same-region'],
        };
      }
      if (plan.multiRegionJurisdiction) {
        return {
          text: 'Multi-region option: us and eu auth providers avoid standby setup when standalone, while regional custom tool registration or residency requires per-region providers.',
          sources: ['id-multiregion-ga', 'am-same-region'],
        };
      }
      return null;
    case 'sessions':
    case 'memory-bank':
      return {
        text: 'Multi-region trade-off: us, eu, or standalone global endpoints remove standby instances, but publish no failover Service Level Agreement (SLA) and drop Customer-Managed Encryption Keys (CMEK) on Agent Runtime.',
        sources: ['ha-rt-multiregion-endpoints', 'mem-multiregion-pair', 'rt-cmek-single-region'],
      };
    case 'sandbox-exec':
      return {
        text: 'Multi-region trade-off: us and eu Code Execution avoids standby templates, but publishes no failover Service Level Agreement (SLA) and cannot attach VPC Service Controls network interfaces.',
        sources: ['ha-rt-multiregion-endpoints', 'sb-cmd-network-attachment', 'c-rt-no-dr-docs'],
      };
    case 'catalog':
      return {
        text: 'Scope boundary: global and multi-region Agent Registry queries do not aggregate single-region registrations, so regional gateways also query global Google tool servers.',
        sources: ['reg-no-cross-scope-aggregation', 'reg-google-mcp-global-only'],
      };
    case 'model-endpoint':
      if (inputs.modelMode === 'external-llm') return null;
      return {
        text: 'Multi-region trade-off: global and us or eu endpoints raise availability without regional quotas, but global lacks residency and eu excludes the UK and Switzerland.',
        sources: ['mod-global-availability', 'mod-global-no-residency', 'mod-multiregion-residency'],
      };
    case 'dest:data':
      return {
        text: 'Split multi-region behavior: Cloud Storage provides zero Recovery Time Objective (RTO) failover, whereas BigQuery multi-region provides no regional outage availability without dataset replication.',
        sources: ['gcs-multiregion-rto0', 'bq-multiregion-no-ha'],
      };
    case 'kms-ekm':
      if (inputs.encryption === 'google-managed') return null;
      return {
        text: 'Location lock: regional compute, databases, and regional secrets require matching keyrings in each region, while global or multi-region keys fit shared services.',
        sources: ['kms-exact-same-location', 'ha-apigee-sla'],
      };
    case 'rag-grounding':
      if (inputs.ragMode === 'vertex-ai-search') {
        return {
          text: `Multi-region scope: Agent Search runs only in global, us, or eu locations (${plan.cardFacts?.['rag-grounding']?.slaLabel ?? 'published Search SLA'}) and cannot stay inside one country outside US or EU.`,
          sources: ['rag-search-locations', 'rag-search-sla'],
        };
      }
      if (inputs.ragMode === 'byo-vector') {
        return {
          text: `Standby option: AlloyDB clusters are regional (${plan.cardFacts?.['rag-grounding']?.slaLabel ?? 'regional HA'}) and need a secondary cluster for disaster recovery, while Cloud Spanner offers ${plan.cardFacts?.['spanner-dr']?.slaLabel ?? 'published SLA'}.`,
          sources: ['alloydb-cross-region-secondary', 'ha-alloydb-sla', 'ha-spanner-sla'],
        };
      }
      return null;
    default:
      return null;
  }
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
  const directKeys = checkInputKeys(check);
  const fallbackKey = node && !isPillarId(node) ? NODE_INPUTS[node]?.[0] : undefined;
  const targetKeys = directKeys.length ? directKeys : fallbackKey ? [fallbackKey] : [];
  const firstTargetKey = targetKeys[0];
  const changeInputButton =
    !options.noFixes && firstTargetKey
      ? h('button', {
          type: 'button',
          class: 'chip check-change-input',
          text: 'Change input',
          title: `Open ${fieldFor(firstTargetKey).label} in Requirements`,
          onclick: () => actions.openInputs(fieldFor(firstTargetKey).group, targetKeys),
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
            actions.change(fix.patch, { label: fix.label, flash: true, appliedFrom: { checkId: check.id, checkTitle: check.title } });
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
      fixes.length || partButton || changeInputButton ? h('div', { class: 'check-actions' }, ...fixes, changeInputButton, partButton) : null,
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
      const opt = rec.selectedOption;
      const isBlocked = isRec && !opt.available;
      row.mark.className = `mark ${isRec ? 'mark-needed' : 'mark-not-needed'} ${PILLAR_TONE[pillar]}`;
      setText(row.verdict, isBlocked ? 'Blocked' : VERDICT_WORDS[rec.verdict]);
      row.verdict.className = `tag pillar-verdict ${isBlocked ? 'is-blocked' : isRec ? 'is-recommended' : 'is-deferred'}`;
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
      row.item.classList.toggle('is-blocked', isBlocked);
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
  const allowlistTag = h('span', { class: 'tag explain-stage is-limited', hidden: true });
  const componentMeta = h('p', { class: 'explain-product', hidden: true });
  const what = h('p', { class: 'explain-what' });
  const componentPillarBar = h('div', { class: 'explain-component-pillar', hidden: true });
  const slaLine = h('p', { class: 'explain-sla' });
  const scopeBox = h('div', { class: 'explain-scope', hidden: true });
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

  /** @type {InputKey[]} */
  let latestExplainKeys = [];
  const openInReqBtn = h('button', {
    type: 'button',
    class: 'link-button explain-open-req',
    text: 'Show in Requirements',
    title: 'Jump to this setting in the Requirements panel',
    onclick: () => {
      const firstKey = latestExplainKeys[0];
      if (firstKey) {
        actions.openInputs(fieldFor(firstKey).group, latestExplainKeys);
      }
    },
  });
  const changeHead = h('div', { class: 'explain-change-head' }, h('h3', { class: 'section-label', text: 'Change it here' }), openInReqBtn);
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
  const explainAutoSlot = h('div', { class: 'explain-auto-slot', hidden: true });
  const explainFixSlot = h('div', { class: 'explain-fix-slot', hidden: true });
  const card = h(
    'div',
    { class: 'explain-card' },
    h('div', { class: 'explain-head' }, headMark, title, h('span', { class: 'explain-tags' }, verdictTag, stageTag, allowlistTag)),
    componentMeta,
    what,
    componentPillarBar,
    catalogNote,
    slaLine,
    scopeBox,
    deferBanner,
    resilienceBox,
    covers,
    explainAutoSlot,
    explainFixSlot,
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

  /**
   * Shared applied-fix banner used in both Checks (`.applied-fixes`) and Explain (`.explain-fix-slot`).
   * @param {AppliedFix} fix
   * @param {{ compact?: boolean, showInspect?: boolean }} [opts]
   */
  function fixBanner(fix, opts = {}) {
    const conflicts = fix.conflictFields ?? [];
    const lead = opts.compact ? `Changed by fix: ${fix.summary}` : `Applied: ${fix.summary}`;
    const conflictText = conflicts.length
      ? `Clean revert blocked: ${conflicts.map((k) => fieldFor(k).label).join(', ')} changed after this fix.`
      : '';
    return h(
      'div',
      { class: `applied-fix-card${opts.compact ? ' is-compact' : ''}${conflicts.length ? ' is-conflict' : ''}`, dataset: { fixId: fix.id } },
      h('p', { class: 'applied-fix-summary', text: lead }),
      opts.compact ? null : h('p', { class: 'applied-fix-source', text: `From check: ${fix.checkTitle}` }),
      conflictText ? h('p', { class: 'applied-fix-conflict', text: conflictText }) : null,
      h(
        'div',
        { class: 'applied-fix-actions' },
        opts.showInspect && fix.pillar
          ? h('button', {
              type: 'button',
              class: 'chip',
              text: `Inspect ${PILLAR_NAMES[fix.pillar].short}`,
              onclick: () => actions.select(/** @type {PillarId} */ (fix.pillar)),
            })
          : null,
        h('button', {
          type: 'button',
          class: 'btn-tonal applied-fix-revert',
          text: 'Revert',
          onclick: () => actions.revertFix(fix.id),
        }),
        conflicts.length
          ? h('button', {
              type: 'button',
              class: 'btn-tonal applied-fix-force',
              text: 'Force revert',
              title: 'Restore pre-fix fields and overwrite later edits to those fields',
              onclick: () => actions.revertFix(fix.id, true),
            })
          : null,
        h('button', {
          type: 'button',
          class: 'link-button applied-fix-dismiss',
          text: 'Dismiss',
          onclick: () => actions.dismissFix(fix.id),
        }),
      ),
    );
  }

  /** Which step to bring into view when the Setup tab next shows. */
  let wantedStep = '';
  /** Option IDs manually expanded when unselected #2/#3 are compact by default. */
  /** @type {Set<string>} */
  const expandedOptions = new Set();

  /**
   * Builds one option card inside the Explain tab (#1 / #2 / #3).
   * @param {PillarRecommendation} rec
   * @param {PillarOption} opt
   * @param {Actions} actions
   * @param {boolean} [isFixChanged]
   * @param {boolean} [isAllowlisted]
   */
  function optionCard(rec, opt, actions, isFixChanged = false, isAllowlisted = false) {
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
      const isOverride = rec.override !== 'auto';
      actionEl = h('span', {
        class: `tag is-active-choice ${isOverride ? 'is-override' : 'is-auto'}`,
        text: isOverride ? 'Your override' : 'Recommended for your inputs',
      });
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

    const canCollapse = !isSelected && opt.rank > 1 && Boolean(pros || cons);
    const isExpanded = !canCollapse || expandedOptions.has(opt.id);
    const detailsEl = pros || cons ? h('div', { class: 'option-details', hidden: !isExpanded }, pros, cons) : null;
    const toggleBtn = canCollapse
      ? h('button', {
          type: 'button',
          class: 'link-button option-more-btn',
          text: isExpanded ? 'Hide trade-offs' : 'Show trade-offs',
          'aria-expanded': String(isExpanded),
          onclick: () => {
            if (expandedOptions.has(opt.id)) expandedOptions.delete(opt.id);
            else expandedOptions.add(opt.id);
            const open = expandedOptions.has(opt.id);
            if (detailsEl) detailsEl.hidden = !open;
            toggleBtn?.setAttribute('aria-expanded', String(open));
            if (toggleBtn) toggleBtn.textContent = open ? 'Hide trade-offs' : 'Show trade-offs';
          },
        })
      : null;

    const stageLabel = opt.stage === 'ga' || opt.stage === 'unstated' ? '' : STAGE_WORDS[opt.stage];
    const allowlistPill = isAllowlisted
      ? h('span', {
          class: 'tag is-limited',
          text: 'Allowlist (new projects)',
          title: 'New projects must be allowlisted to use Vertex AI RAG Engine in this region; existing projects are unaffected.',
        })
      : null;
    const updatedTag = isSelected && isFixChanged ? h('span', { class: 'tag is-fix-changed', text: 'Updated by fix' }) : null;
    return h(
      'li',
      { class: `option-card${isSelected ? ' is-selected' : ''}${opt.available ? '' : ' is-unavailable'}${isSelected && isFixChanged ? ' is-fix-changed' : ''}${canCollapse && !isExpanded ? ' is-compact' : ''}` },
      h(
        'div',
        { class: 'option-head' },
        h('span', { class: `option-rank is-rank-${opt.rank}`, text: RANK_LABEL[opt.rank] }),
        h('span', { class: 'option-name', text: opt.name }),
        stageLabel ? h('span', { class: `tag is-${opt.stage}`, text: stageLabel }) : null,
        allowlistPill,
        updatedTag,
      ),
      summary,
      !opt.available && opt.unavailableReason ? h('p', { class: 'option-blocked', text: opt.unavailableReason }) : null,
      h('p', { class: 'option-sla', text: `SLA: ${opt.sla}` }),
      detailsEl,
      h('div', { class: 'option-foot' }, actionEl, toggleBtn, opt.sources.length ? sourceButton(opt.sources, actions) : null),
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
    const isBlocked = isRec && !opt.available;

    headMark.className = `mark ${isRec ? 'mark-needed' : 'mark-not-needed'} ${PILLAR_TONE[pillar]}`;
    setText(title, component ? component.title : PILLAR_NAMES[pillar].title);
    setText(verdictTag, isBlocked ? 'Blocked' : VERDICT_WORDS[rec.verdict]);
    verdictTag.className = `tag explain-verdict ${isBlocked ? 'is-blocked' : isRec ? 'is-recommended' : 'is-deferred'}`;
    const shownStage = componentStage(component, plan, opt.stage);
    setText(stageTag, STAGE_WORDS[shownStage]);
    stageTag.className = `tag explain-stage is-${shownStage}`;
    stageTag.hidden = (!isRec && !component) || shownStage === 'unstated';

    const allowlistRegions = new Set(/** @type {readonly string[]} */ (RAG_ENGINE_ALLOWLIST_REGIONS));
    const isRegionAllowlisted = inputs.ragMode === 'rag-engine' && allowlistRegions.has(inputs.region);
    const isRagAllowlist =
      isRegionAllowlisted &&
      (component?.id === 'rag-grounding' || (component === null && pillar === 'tools'));
    allowlistTag.hidden = !isRagAllowlist;
    if (isRagAllowlist) {
      setText(allowlistTag, 'Allowlist (new projects)');
      allowlistTag.title = 'New projects must be allowlisted to use Vertex AI RAG Engine in this region; existing projects are unaffected.';
    }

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

    const isObo = inputs.authzModel === 'user-obo';
    const isHitl = inputs.authzModel === 'hitl-policy';
    const principalHint =
      inputs.host === 'runtime'
        ? 'the agent IAM principal (principal://, or principalSet:// for dual-region)'
        : inputs.host === 'cloudrun'
          ? 'the dedicated Cloud Run service account'
          : inputs.host === 'gke'
            ? 'the GKE Workload Identity Federation principal'
            : 'the external Workload Identity Federation principal';
    const authzSummary = isObo
      ? 'User delegation (User On-Behalf-Of): keep caller, agent, and acting-for-user identities distinct; enforcing per-user data filters downstream via Access Control Lists (ACLs) or Row-Level Security (RLS) is a blueprint convention.'
      : isHitl
        ? `Human approval and policy gates (HITL + Policy): pair least-privilege IAM Role-Based Access Control (RBAC) on ${principalHint} with a deterministic Human-in-the-Loop (HITL) confirmation gate in tool code (blueprint convention).`
        : `Agent role access (Agent RBAC): bind only least-privilege IAM roles on ${principalHint}.`;

    let noteText = '';
    /** @type {SourceId[]} */
    let extraSources = [];
    if (component?.id === 'caller') {
      noteText = `Inbound authentication identifies the caller via Customer App Identity Provider (IdP), Workforce Single Sign-On (SSO), peer workload identity (SPIFFE/WIF), or Cloud Scheduler OIDC. ${authzSummary}`;
      extraSources = ['cust-signs-in', 'id-three-identities', ...(isHitl ? /** @type {SourceId[]} */ (['c-authz-hitl-code']) : [])];
    } else if (component?.id === 'idp-byo') {
      noteText = `Inbound authentication federates Okta or Microsoft Entra ID users via Workforce Identity Federation (WIF) (1,000 req/min/org) and external workloads via Workload Identity Federation. ${authzSummary}`;
      extraSources = ['byo-idp-workforce', 'byo-idp-workforce-vs-workload', 'alt-id-wif-external', 'id-three-identities'];
    } else if (component?.id === 'gateway-in') {
      noteText =
        `Inbound checks: verify the caller token before ingress, then attach at most one content-inspection policy (CONTENT_AUTHZ) on Agent Gateway ingress (Model Armor OR Semantic Governance, never both). Platform-managed Agent Gateway is generally available (GA) in ${REGIONS.length - GW_EXCLUDED_REGIONS.length} of ${REGIONS.length} regions (excluding ${GW_EXCLUDED_REGIONS.join(', ')}), whereas customer-managed regional Application Load Balancer (ALB) Agent Gateway ingress with Model Armor is Preview in ${GW_ALB_PREVIEW_REGIONS.join(' and ')} only.` +
        (isHitl ? ' Blueprint convention: pair ingress checks with Human-in-the-Loop (HITL) approval in tool code for irreversible writes.' : '');
      extraSources = [
        'cust-signs-in',
        'gw-door',
        'gw-both-ways',
        'gw-ga',
        'loc-gateway-excluded',
        'gwh-alb-preview',
        'gwh-alb-regions',
        'az-ingress-one-policy',
        'az-ingress-ma-or-sgp',
        ...(isHitl ? /** @type {SourceId[]} */ (['c-authz-hitl-code']) : []),
      ];
    } else if (component?.id === 'apigee-edge') {
      const gwOptId = plan.pillars.gateway.selectedOption.id;
      const guardOptId = plan.pillars.guardrails.selectedOption.id;
      if (plan.apigeeExtProc) {
        noteText =
          'Out-of-band policy extension: attaches as an authorization extension (AuthzExtension) on Managed outbound-to-anywhere Agent Gateway (AGENT_TO_ANYWHERE) in the same region via a Private Service Connect attachment (networkAttachment) and private DNS ($EXTPROC_HOST). Runs API key validation, OAuth 2.0, rate quotas, traffic smoothing, and header updates (VerifyAPIKey, OAuthV2, Quota, SpikeArrest, AssignMessage) across outbound model, tool, and Model Context Protocol (MCP) traffic, plus model-scoped prompt and response screening, semantic caching, prompt token caps, and model token quotas (SanitizeUserPrompt, SanitizeModelResponse, SemanticCache, PromptTokenLimit, LLMTokenQuota), keeping within 4 egress authorization policies total where header rules run before content rules (REQUEST_AUTHZ before CONTENT_AUTHZ) and Model Armor runs at one layer only. Apigee has no target, never forwards traffic, performs no REST-to-MCP translation, and leaves Agent Gateway as the direct caller to backends.';
        extraSources = [
          'alt-gw-apigee-extproc',
          'apigee-extproc-no-forward',
          'apigee-extproc-policies-supported',
          'gw-egress-max-4-policies',
          'arm-one-layer',
          'alt-gw-apigee-token-quota',
          'ha-apigee-sla',
        ];
      } else if (plan.apigeeInPath) {
        const edgePrefix =
          gwOptId === 'gw-apigee-standalone'
            ? 'Boundary Proxy + '
            : plan.apigeeEdgeAtIngress && guardOptId === 'guard-apigee-armor'
              ? 'Ingress Guardrails + '
              : '';
        noteText =
          `${edgePrefix}In-path Apigee Proxy and MCP Discovery Proxy (proxy host ORG_NAME.mcp.apigee.internal, OpenAPI 3.0.0 to 3.0.3, full-featured Comprehensive environment with deployment service account): parses JSON-RPC 2.0 / Model Context Protocol (MCP) payloads up to 10 MB default / 30 MB max (ParsePayload) before running API key, OAuth 2.0, quota, and API product operation filters (VerifyAPIKey, OAuthV2, Quota, payloadOperationGroup) to filter available tools (tools/list) and enforce per-tool quotas; API hub to Agent Registry auto-sync is Preview (register the proxy manually in Agent Registry when Preview features are off; GET Server-Sent Events streams return 405, and capacity limits apply in europe-southwest1 and under VPC Service Controls API insights). Blueprint convention (not in GCP docs): configure backends via VPC firewall, Private Service Connect, mutual TLS, or Cloud Run IAM to reject direct calls and accept only Apigee, and allowlist only the Apigee proxy host at Agent Gateway egress. ` +
          (isObo
            ? 'Backend identity and user delegation: backend target configs mint Apigee proxy deployment service account tokens (TargetEndpoint <GoogleIDToken> / <GoogleAccessToken>) by default; forwarding caller OAuth or OIDC assertions downstream for per-user Access Control Lists (ACLs) or Row-Level Security (RLS) is a blueprint convention (note any cookie tool argument replaces the whole Cookie header).'
            : 'Backend identity: backends receive Apigee proxy deployment service account tokens (TargetEndpoint <GoogleIDToken> / <GoogleAccessToken>) or mediated credentials rather than the agent SPIFFE identity.');
        extraSources = [
          'apigee-mcp-discovery-proxy',
          'apigee-mcp-product-filter',
          'apigee-hub-registry-preview',
          'apigee-google-auth-target',
          'apigee-mcp-capacity-regions',
          'c-apigee-backend-only',
          'ha-apigee-sla',
          ...(gwOptId === 'gw-apigee-standalone' ? /** @type {SourceId[]} */ (['alt-gw-apigee-frontend-or-alb']) : []),
          ...(isObo ? /** @type {SourceId[]} */ (['c-apigee-obo-passthrough', 'apigee-mcp-cookie-gotcha']) : []),
        ];
      } else {
        noteText =
          guardOptId === 'guard-apigee-armor'
            ? 'Boundary and Model Armor Proxy: fronts public or partner API traffic and runs prompt and response screening (SanitizeUserPrompt / SanitizeModelResponse) in Apigee where regional Managed Model Armor is unavailable (enforce Model Armor at one layer only rather than scanning prompts twice).'
            : `Boundary Proxy: fronts public or partner API ingress and egress traffic with quotas, monetization, multi-agent API routing, and backend credential mediation (TargetEndpoint; ${plan.cardFacts?.['apigee-edge']?.slaLabel ?? 'Apigee SLA'}).`;
        extraSources = ['alt-gw-apigee-frontend-or-alb', 'alt-gw-apigee-when', 'arm-one-layer', 'ha-apigee-sla'];
      }
    } else if (component?.id === 'gateway-out') {
      noteText =
        opt.id === 'gw-alb-armor-swp'
          ? 'Outbound access control: Secure Web Proxy (SWP) enforces URL and host allowlists on VPC egress, while outbound authentication attaches Service Account OIDC or Secret Manager credentials.' +
            (plan.apigeeInPath
              ? ' With in-path Apigee fronting, allowlist the Apigee proxy hostname so SWP routes tool and API traffic exclusively to Apigee (blueprint convention).'
              : '')
          : plan.apigeeExtProc
            ? 'Outbound access control: Agent-to-Anywhere Gateway defaults to deny-all egress via IAM Unified Access Policies (UAP) and calls the out-of-band Apigee Extension Processor (ext_proc, no target) over Private Service Connect (PSC) for quotas, traffic smoothing, semantic caching, or model-scoped Model Armor before Agent Gateway forwards directly to destinations (max 4 egress policies, header rules before content rules: SpikeArrest, REQUEST_AUTHZ before CONTENT_AUTHZ).'
            : opt.id === 'gw-apigee-standalone'
              ? 'Outbound access control: Apigee egress proxies enforce destination allowlists, quotas, and API product rules while brokering backend service account tokens or mediated OAuth and API key credentials (TargetEndpoint <GoogleIDToken>).'
              : plan.apigeeInPath
                ? 'Outbound access control: Agent-to-Anywhere Gateway defaults to deny-all egress until IAM Unified Access Policies (UAP) allowlist the in-path Apigee proxy hostname (avoid allowlisting direct backend hosts, blueprint convention); Apigee then parses Model Context Protocol payloads, applies API product tool filters, and brokers backend credentials (ParsePayload, TargetEndpoint).'
                : 'Outbound access control: Agent-to-Anywhere Gateway defaults to deny-all egress until a global IAM Unified Access Policy (UAP) allows registered targets; outbound authentication stays separate in SPIFFE or Auth Manager.';
      extraSources = [
        'gw-outbound',
        'gw-egress-default-deny',
        'uap-what',
        'alt-gw-swp-egress',
        'alt-gw-apigee-frontend-or-alb',
        ...(plan.apigeeExtProc ? /** @type {SourceId[]} */ (['alt-gw-apigee-extproc', 'apigee-extproc-no-forward', 'gw-egress-max-4-policies', 'arm-one-layer']) : []),
        ...(plan.apigeeInPath ? /** @type {SourceId[]} */ (['apigee-mcp-discovery-proxy', 'c-apigee-backend-only']) : []),
      ];
    } else if (component?.id === 'access-uap') {
      const uapAuthzTail = isObo
        ? 'Blueprint convention: pair UAP egress rules with 3-legged OAuth (Auth Manager) and downstream per-user data Access Control Lists (ACLs) or Row-Level Security (RLS).'
        : isHitl
          ? 'Blueprint convention: pair UAP reachability rules with deterministic Human-in-the-Loop (HITL) confirmation in tool code before irreversible writes.'
          : 'Bind UAP allow rules to the least-privilege agent IAM principal (principal://) while keeping unlisted destinations blocked by default.';
      const uapApigeeTail = plan.apigeeInPath
        ? ' With in-path Apigee fronting, allowlist only the Apigee proxy host in UAP so the agent cannot bypass Apigee to call tool or API backends directly (blueprint convention).'
        : plan.apigeeExtProc
          ? ' Note outbound-to-anywhere egress supports at most 4 authorization policies total, where header-level UAP rules evaluate before content-level Apigee checks (AGENT_TO_ANYWHERE, REQUEST_AUTHZ before CONTENT_AUTHZ, ext_proc).'
          : '';
      noteText = `Tool and egress access control: Global IAM Unified Access Policies (UAP) govern which agent principals can call registered Model Context Protocol (MCP) servers, peer agents (A2A), and external APIs (global scope, starting watch-only; --location=global). ${uapAuthzTail}${uapApigeeTail}`;
      extraSources = [
        'uap-what',
        'uap-links-identity',
        'uap-cmd-create',
        'uap-bind-gateway',
        'id-three-identities',
        ...(isObo ? /** @type {SourceId[]} */ (['c-authz-obo-acl']) : []),
        ...(isHitl ? /** @type {SourceId[]} */ (['c-authz-hitl-code']) : []),
        ...(plan.apigeeInPath ? /** @type {SourceId[]} */ (['c-apigee-backend-only']) : []),
        ...(plan.apigeeExtProc ? /** @type {SourceId[]} */ (['gw-egress-max-4-policies']) : []),
      ];
    } else if (component?.id === 'catalog') {
      const usingApigeeMcp = plan.pillars.tools.selectedOption.id === 'tools-apigee-mcp';
      noteText = usingApigeeMcp
        ? 'Catalog registration: Apigee API hub auto-synchronizes deployed MCP Discovery Proxy metadata into Agent Registry in single-version MCP style (Style: MCP, Preview; register the proxy manually in Agent Registry when Preview features are off). Note API hub insights is unavailable for Model Context Protocol (MCP) APIs when VPC Service Controls (VPC-SC) are enabled.'
        : plan.apigeeExtProc
          ? 'Catalog registration: Agent Registry stores the direct Model Context Protocol (MCP) server, agent-to-agent (A2A), and API targets governed by IAM Unified Access Policies (UAP) and Auth Manager; the no-target Apigee Extension Processor attaches out-of-band via an authorization extension (AuthzExtension) without syncing an MCP Discovery Proxy.'
          : inputs.host === 'runtime'
            ? 'Deploying to Agent Runtime auto-registers the agent into Agent Registry; tool servers (MCP) and peer agents are registered with the CLI or console and bound to Auth Manager.'
            : 'Agents and tool servers running outside Agent Runtime register manually or via deployment flags in Agent Registry so access rules reference named endpoints.';
      extraSources = [
        'reg-auto-runtime',
        'reg-directory',
        'reg-binding-auth',
        ...(usingApigeeMcp ? /** @type {SourceId[]} */ (['apigee-hub-registry-preview', 'apigee-mcp-capacity-regions', 'alt-cat-apigee-hub-sync-registry']) : []),
        ...(plan.apigeeExtProc ? /** @type {SourceId[]} */ (['apigee-extproc-no-forward']) : []),
      ];
    } else if (component?.id === 'auth-manager') {
      noteText =
        inputs.creds === 'user'
          ? `Outbound authentication: Auth Manager exchanges SPIFFE + Agent Registry bindings into user-delegated 3-legged OAuth (requires caller consent UI) across Egress Gateway. ${authzSummary}`
          : inputs.creds === 'own'
            ? `Outbound authentication: Auth Manager exchanges SPIFFE + Agent Registry bindings into app-only 2-legged OAuth or API keys for non-SPIFFE 3P services. ${authzSummary}`
            : `Outbound authentication: Auth Manager brokers 2-legged or 3-legged OAuth tokens for non-SPIFFE 3P services once outbound credentials move off secretless. ${authzSummary}`;
      extraSources = [
        'id-three-identities',
        'id-spiffe-id',
        'id-regions',
        'am-3lo-vault',
        'reg-binding-auth',
        'am-2lo-when',
        'am-3lo-when',
        'am-3lo-consent',
        ...(isObo ? /** @type {SourceId[]} */ (['c-authz-obo-acl']) : []),
        ...(isHitl ? /** @type {SourceId[]} */ (['c-authz-hitl-code']) : []),
        ...plan.decisions.auth.availability.disagrees,
      ];
    } else if (pillar === 'identity' || component?.id === 'hashicorp-vault') {
      if (inputs.secretsStack === 'hashicorp-vault') {
        noteText =
          `Outbound authentication (Federated Vault): workloads authenticate to HashiCorp Vault (HCV) via JWT/OIDC matching the SPIFFE subject claim (plus Egress Gateway allowlist) for short-lived 3P leases. ${authzSummary}`;
        extraSources = ['c-byo-hcv', 'gw-egress-default-deny', 'id-spiffe-id', 'alt-id-wif-external', 'id-three-identities'];
      } else if (inputs.host === 'runtime' && inputs.framework === 'adk') {
        noteText =
          (inputs.creds === 'user'
            ? 'Workload authentication: Agent Identity issues a 24-hour SPIFFE X.509 certificate for direct Google Cloud calls, while Auth Manager exchanges SPIFFE bindings into 3-legged OAuth for 3P APIs.'
            : inputs.creds === 'own'
              ? 'Workload authentication: Agent Identity issues a 24-hour SPIFFE X.509 certificate for direct Google Cloud calls, while Auth Manager brokers app-only 2-legged OAuth or API keys.'
              : 'Workload authentication: Agent Identity issues a 24-hour SPIFFE X.509 certificate (secretless) for IAM/SPIFFE-aware targets; add Auth Manager for non-SPIFFE 3P APIs.') +
          ` ${authzSummary}`;
        extraSources = ['id-spiffe-id', 'id-24-hours', 'id-agent-authenticates', 'id-attaches-credential', 'id-regions', 'id-three-identities', 'id-principal-format', 'am-3lo-vault', 'reg-binding-auth', 'am-2lo-when', 'am-3lo-when', 'am-3lo-consent', ...plan.decisions.auth.availability.disagrees];
      } else {
        noteText =
          `Workload authentication: Federated IAM or Workload Identity Federation (WIF) authenticates to Google Cloud and OIDC-aware targets, while Secret Manager holds brokered API keys and OAuth secrets. ${authzSummary}`;
        extraSources = ['alt-id-run-service-identity', 'alt-id-gke-wif', 'alt-sec-secret-manager', 'id-three-identities'];
      }
    } else if (component?.id === 'semantic-gov') {
      noteText =
        'Action approval and policy (Preview): Semantic Governance uses an LLM to judge proposed tool calls against plain-language rules, requires VPC peering / private gateway setup, and disables streaming. Because LLM verdicts can be wrong (blueprint convention), pair it with ' +
        (isHitl
          ? 'your required deterministic Human-in-the-Loop (HITL) confirmation gate in tool code before irreversible writes.'
          : 'deterministic Human-in-the-Loop (HITL) confirmation in tool code for irreversible writes.');
      extraSources = ['gov-preview', 'gov-gateway-vpc', 'gov-no-streaming', 'gov-can-be-wrong', 'c-hitl-write', ...(isHitl ? /** @type {SourceId[]} */ (['c-authz-hitl-code']) : [])];
    } else if (component?.id === 'tools-mcp') {
      const mcpAuthz = isObo
        ? 'User delegation (User On-Behalf-Of, blueprint convention): propagate caller identity via 3-legged OAuth or Identity-Aware Proxy (IAP) user tokens rather than sharing static agent credentials.'
        : isHitl
          ? 'Human approval and policy gates (HITL + Policy, blueprint convention): pause irreversible Model Context Protocol (MCP) tool writes for deterministic confirmation in tool code.'
          : 'Agent role access (Agent RBAC): scope MCP reachability via IAM Unified Access Policies (UAP) and least-privilege target IAM roles.';
      const mcpPathNote = plan.apigeeInPath
        ? isObo
          ? ' Via Apigee proxy: MCP backends see Apigee proxy deployment service account tokens (<GoogleIDToken> / <GoogleAccessToken>) unless your proxy validates and forwards caller OAuth or OIDC assertions for per-user enforcement (blueprint convention; any cookie tool argument replaces the whole Cookie header); configure backend firewall, IAM, or mutual TLS to accept only Apigee (blueprint convention).'
          : ' Via Apigee proxy: MCP backends receive traffic from Apigee proxy deployment service account credentials (<GoogleIDToken> / <GoogleAccessToken>) or mediated keys rather than the agent SPIFFE identity; configure backend firewall, IAM, or mutual TLS to accept only Apigee (blueprint convention).'
        : plan.apigeeExtProc
          ? ' With Apigee Policy Checks (out-of-band ext_proc): Apigee evaluates policies without forwarding traffic, so MCP servers still receive direct connections from Agent Gateway carrying Agent SPIFFE or Auth Manager identity.'
          : '';
      noteText =
        `Outbound authentication: Google Cloud MCP servers honor SPIFFE / IAM or Identity-Aware Proxy (IAP) user grants (and service-account OIDC impersonation on Cloud Run); non-SPIFFE 3P MCP servers use Auth Manager or Secret Manager. ${mcpAuthz} Blueprint convention (not in GCP docs): require authentication on external MCP servers so callers cannot call them directly and bypass Agent Gateway.${mcpPathNote}`;
      extraSources = [
        'iam-iap-mcp-user',
        'iam-iap-run-invoker',
        'reg-cmd-cloud-run-mcp-flag',
        'c-cloudrun-mcp-sa-impersonation',
        'id-three-identities',
        'id-tool-validates',
        ...(isHitl ? /** @type {SourceId[]} */ (['c-authz-hitl-code']) : []),
        ...(plan.apigeeInPath
          ? /** @type {SourceId[]} */ ([
              'apigee-google-auth-target',
              'c-apigee-backend-only',
              ...(isObo ? ['c-apigee-obo-passthrough', 'apigee-mcp-cookie-gotcha'] : []),
            ])
          : []),
        ...(plan.apigeeExtProc ? /** @type {SourceId[]} */ (['apigee-extproc-no-forward', 'apigee-extproc-policies-supported']) : []),
      ];
    } else if (component?.id === 'dest:api') {
      if (plan.apigeeInPath) {
        noteText =
          'Via Apigee proxy: OpenAPI 3.0.0 to 3.0.3 definitions expose external REST APIs as Model Context Protocol (MCP) tools via Apigee MCP Discovery Proxy with payload validation, API key or OAuth checks, rate limits, and traffic smoothing (ParsePayload, VerifyAPIKey/OAuthV2, Quota, SpikeArrest). Backends receive Apigee proxy deployment service account tokens (<GoogleIDToken> / <GoogleAccessToken>) or mediated credentials rather than direct agent traffic; lock backend ingress, IAM, or mutual TLS to accept only Apigee (blueprint convention).' +
          (isObo
            ? ' User delegation (blueprint convention): forward caller OAuth or OIDC assertions through Apigee if downstream APIs enforce per-user access (and note any cookie tool argument replaces the whole Cookie header).'
            : '');
        extraSources = [
          'apigee-mcp-discovery-proxy',
          'apigee-mcp-product-filter',
          'apigee-google-auth-target',
          'c-apigee-backend-only',
          ...(isObo ? /** @type {SourceId[]} */ (['c-apigee-obo-passthrough', 'apigee-mcp-cookie-gotcha']) : []),
        ];
      } else if (plan.apigeeExtProc) {
        noteText =
          'Direct via Agent Gateway with out-of-band Apigee checks: Apigee evaluates API keys, OAuth 2.0, quotas, traffic smoothing, and header updates without forwarding traffic (ext_proc with VerifyAPIKey, OAuthV2, Quota, SpikeArrest, AssignMessage), so external APIs still receive direct Agent Gateway connections carrying Auth Manager, Secret Manager, or Service Account credentials. ' +
          authzSummary;
        extraSources = ['apigee-extproc-no-forward', 'apigee-extproc-policies-supported', 'gw-outbound', 'id-three-identities'];
      } else {
        noteText =
          'Direct via egress gateway: external APIs receive connections directly from your egress gateway or host proxy carrying Auth Manager (2-legged / 3-legged OAuth), Secret Manager, or Service Account credentials. ' +
          authzSummary;
        extraSources = ['gw-outbound', 'gw-egress-default-deny', 'id-three-identities'];
      }
    } else if (component?.id === 'dest:data') {
      noteText = isObo
        ? 'Data access (User delegation, blueprint convention): propagate user credentials or apply BigQuery Row-Level Security (RLS) and Agent Search document Access Control Lists (ACLs) instead of broad agent grants.'
        : isHitl
          ? `Data access (Human approval, blueprint convention): keep data IAM least-privilege on ${principalHint} and enforce Human-in-the-Loop (HITL) confirmation in code before writes.`
          : `Data access (Agent role access): grant least-privilege BigQuery or Cloud Storage roles on ${principalHint}.`;
      extraSources = [
        'id-least-access',
        'id-three-identities',
        ...(isObo ? /** @type {SourceId[]} */ (['rag-search-acl', 'c-authz-obo-acl']) : []),
        ...(isHitl ? /** @type {SourceId[]} */ (['c-authz-hitl-code']) : []),
      ];
    } else if (component?.id === 'rag-grounding') {
      if (inputs.ragMode === 'rag-engine') {
        const allowlistLead = isRagAllowlist
          ? `Allowlist (${inputs.region}): new projects must be allowlisted for Vertex AI Retrieval-Augmented Generation (RAG) Engine in ${RAG_ENGINE_ALLOWLIST_REGIONS.join(', ')}; existing projects are unaffected. `
          : '';
        noteText =
          allowlistLead +
          `Vertex AI RAG Engine provides managed ingestion, chunking, and retrieval (backed by a Google-managed Cloud Spanner vector store by default, RagManagedDb), supports VPC Service Controls and Customer-Managed Encryption Keys (CMEK), and does not support Data Residency or Access Transparency (AXT). Generally available regions include ${RAG_ENGINE_GA_REGIONS.join(', ')} (${RAG_ENGINE_UNSUPPORTED_REGIONS.length} planner regions are unsupported). Unlike Memory Bank, RAG indexes static corpora rather than per-user memories. ` +
          (isObo
            ? 'Data access warning (blueprint convention): RAG Engine runs with app credentials and does not automatically enforce per-user document Access Control Lists (ACLs); switch to Agent Search or customer metadata filters.'
            : 'Data access: apply corpus-level IAM on the agent identity, or use Agent Search (Preview ACLs) for per-user document Access Control Lists (ACLs).');
        extraSources = [
          'rag-overview',
          'rag-regions-allowlist',
          'rag-security-controls',
          'rag-cmek-limitations',
          'rag-vector-db-choices',
          'rag-manageddb-spanner',
          'rag-sdk-connect',
          'mem-vs-rag',
          ...(isObo ? /** @type {SourceId[]} */ (['rag-search-acl', 'c-authz-obo-acl']) : []),
        ];
      } else if (inputs.ragMode === 'google-search') {
        noteText =
          'Grounding with Google Search connects Gemini to live public web results outside your VPC in Zone 3. Screen untrusted snippets with Model Armor, and use Agent Search or RAG Engine for private enterprise documents.';
        extraSources = ['rag-search-google-grounding', 'arm-screens', 'mem-vs-rag'];
      } else if (inputs.ragMode === 'byo-vector') {
        noteText =
          'Bring-your-own vector store in GCP (AlloyDB for PostgreSQL ScaNN, Cloud SQL pgvector, or Cloud Spanner vector search) pairs existing SQL Row-Level Security (RLS) with vector retrieval inside your VPC. ' +
          (isObo
            ? 'Data access (User delegation, blueprint convention): pass caller identity claims to filter queries via PostgreSQL Row-Level Security (RLS) per user.'
            : 'Data access: bind database IAM and SQL Row-Level Security (RLS) roles to the agent principal.');
        extraSources = [
          'rag-byo-alloydb-pgvector',
          'rag-byo-alloydb-scann',
          'rag-byo-cloudsql-pgvector',
          'rag-byo-spanner-vector',
          'mem-vs-rag',
          ...(isObo ? /** @type {SourceId[]} */ (['c-authz-obo-acl']) : []),
        ];
      } else if (inputs.ragMode === 'byo-vector-external') {
        noteText =
          'External vector databases (Pinecone, Weaviate, Qdrant, or MongoDB Atlas) live outside Google Cloud in Zone 3. Route calls through an egress gateway with stored credentials, and check residency, VPC Service Controls, and HIPAA scope; Vertex AI RAG Engine also supports managed Pinecone or Weaviate connectors.' +
          (isObo
            ? ' Data access warning (blueprint convention): external vector stores use app API keys and do not enforce user Access Control Lists (ACLs) unless your app applies metadata filters.'
            : '');
        extraSources = [
          'c-ext-vector-egress',
          'rag-vector-db-choices',
          'gw-egress-default-deny',
          'mem-vs-rag',
          ...(isObo ? /** @type {SourceId[]} */ (['c-authz-obo-acl']) : []),
        ];
      } else {
        const searchSla = plan.cardFacts?.['rag-grounding']?.slaLabel ?? 'Search SLA';
        noteText =
          `Agent Search (formerly Vertex AI Search) provides a ${searchSla}, us/eu/global residency, Cloud KMS CMEK, VPC Service Controls, and Preview per-user document Access Control Lists (ACL) via Google Identity or Workforce Identity Federation. Distinct from Memory Bank.` +
          (isObo
            ? ' Data access (User delegation): Agent Search enforces Preview document ACLs via Google Identity or Workforce Identity Federation tokens; coordinating them with Auth Manager 3-legged OAuth is a blueprint convention.'
            : '');
        extraSources = [
          'rag-search-rename',
          'rag-search-grounding',
          'rag-search-acl',
          'rag-search-locations',
          'rag-search-cmek',
          'rag-search-vpcsc',
          'rag-search-sla',
          'mem-vs-rag',
          ...(isObo ? /** @type {SourceId[]} */ (['c-authz-obo-acl']) : []),
        ];
      }
    } else if (component?.id === 'eval-engine') {
      const onlineNote =
        inputs.evalMode === 'online-offline' && inputs.evalStack !== 'byo-oss-eval'
          ? ' Online Monitors run asynchronously off the live request path on a ~10-minute Cloud Trace sampling loop, export scores to Cloud Monitoring (aiplatform.googleapis.com/online_evaluator/scores), and require admin-restricted online evaluator IAM permissions on the project-level Vertex AI service agent (OnlineEvaluator, P4SA).'
          : '';
      const onlineSources =
        inputs.evalMode === 'online-offline' && inputs.evalStack !== 'byo-oss-eval'
          ? /** @type {SourceId[]} */ (['eval-online-what', 'eval-online-loop', 'eval-online-outputs', 'eval-online-privilege', 'eval-online-needs-trace'])
          : [];
      if (inputs.evalStack === 'byo-oss-eval') {
        noteText =
          'Open-source evaluation suites (RAGAS, DeepEval, TruLens, or Promptfoo) run in CI/CD without built-in Vertex AI online Cloud Trace alerting. Point the judge model to regional Vertex AI Gemini so prompts stay inside Google Cloud.';
        extraSources = ['c-eval-oss', 'c-eval-oss-online-gap', 'eval-kinds'];
      } else if (inputs.evalStack === 'hybrid-eval') {
        noteText =
          `Hybrid evaluation pairs Vertex AI Agent Evaluation offline trajectories and online Cloud Trace monitors with RAGAS or DeepEval Retrieval-Augmented Generation (RAG) assertions in CI/CD.${onlineNote}`;
        extraSources = ['c-eval-hybrid', 'eval-kinds', 'eval-online-needs-trace', ...onlineSources];
      } else if (onlineNote) {
        noteText = `${onlineNote.trim()}${inputs.ragMode !== 'none' && inputs.ragMode !== 'google-search' ? ' Switch Evaluation stack to Hybrid in Group 5 to pair with RAGAS or DeepEval Retrieval-Augmented Generation (RAG) assertions.' : ''}`;
        extraSources = ['eval-kinds', ...onlineSources, ...(inputs.ragMode !== 'none' && inputs.ragMode !== 'google-search' ? /** @type {SourceId[]} */ (['c-eval-hybrid']) : [])];
      } else if (inputs.ragMode !== 'none' && inputs.ragMode !== 'google-search') {
        noteText =
          'Vertex AI Agent Evaluation scores trajectories offline; switch Evaluation stack to Hybrid in Group 5 to pair with RAGAS or DeepEval Retrieval-Augmented Generation (RAG) assertions.';
        extraSources = ['eval-kinds', 'c-eval-hybrid'];
      }
    } else if (component?.id === 'model-armor') {
      noteText =
        opt.id === 'guard-direct-armor'
          ? 'Direct Model Armor REST runs beside Compute inside the regional plane rather than inline at Global Edge. Pair it with Cloud Armor Edge WAF and egress allowlists, review fail-open screening limits, and optionally pair with project-level Model Armor floor settings to apply text-only protections inline to Gemini models and Google Cloud MCP servers, defaulting to audit mode without blocking (INSPECT_ONLY).'
          : 'Model Armor on Agent Gateway egress screens OpenAI-format external LLM payloads, while project-level Model Armor floor settings set minimum template enforcement and can apply text-only protections inline directly to Gemini models and Google Cloud MCP servers, defaulting to audit mode without blocking (INSPECT_ONLY).';
      extraSources =
        opt.id === 'guard-direct-armor'
          ? ['arm-screens', 'arm-floor-inline', 'arm-floor-what', 'arm-floor-text-only', 'arm-floor-default-inspect']
          : ['arm-egress-llm-openai', 'arm-floor-inline', 'arm-floor-what', 'arm-floor-text-only', 'arm-floor-default-inspect'];
    } else if (isRagAllowlist && pillar === 'tools') {
      noteText = `Allowlist (${inputs.region}): new projects must be allowlisted for Vertex AI Retrieval-Augmented Generation (RAG) Engine in ${RAG_ENGINE_ALLOWLIST_REGIONS.join(', ')}; existing projects are unaffected.`;
      extraSources = ['rag-regions-allowlist'];
    } else if (component?.id === 'spanner-dr') {
      const spannerScope = plan.scopes?.['spanner-dr'];
      const spannerSla = plan.cardFacts?.['spanner-dr']?.slaLabel;
      const firestoreLoc = spannerScope?.firestoreConfig ? `Firestore ${spannerScope.firestoreConfig}` : 'regional Firestore';
      const spannerLoc = spannerScope?.spannerConfigs
        ? `Cloud Spanner (${spannerScope.spannerConfigs})`
        : `regional Cloud Spanner (${spannerScope?.locationLabel ?? inputs.region})`;
      const resNote = spannerScope?.residencyNote ? ` ${spannerScope.residencyNote}` : '';
      noteText =
        `Blueprint convention (not in GCP docs): separate agent session history (such as ADK FirestoreSessionService in ${firestoreLoc} or Agent Platform Sessions, which supports us/eu multi-regions but has no published Service Level Agreement (SLA) or Customer-Managed Encryption Keys (CMEK)) from transactional business state in ${spannerLoc}${spannerSla ? ` (${spannerSla})` : ''}.${resNote}`;
      extraSources = [
        ...(spannerScope?.sources ?? ['ha-spanner-sla', 'ha-firestore-sla']),
        'ses-firestore-adk',
        'ha-rt-multiregion-endpoints',
        'c-rt-no-dr-docs',
      ];
    } else if (component?.id === 'sandbox-exec') {
      noteText =
        'Sandbox containers run with no inherited parent agent identity and no inner audit log during execution; outbound traffic routes strictly via Private Service Connect Interface (PSC-I) and Cloud NAT or an egress proxy.';
      extraSources = ['sb-no-inherited-identity', 'sb-no-inside-audit'];
    } else if (component?.id === 'kms-ekm' && inputs.encryption === 'ekm') {
      noteText =
        'Cloud External Key Manager (EKM) keeps keys in your Zone 3 external key store (Fortanix, Futurex, or Thales) and never stores key material inside Google Cloud.';
      extraSources = ['kms-ekm-provenance'];
    } else if (component?.id === 'compute' && inputs.host === 'other') {
      noteText =
        'Outside Google Cloud compute runs in your own cloud or on-premises boundary and calls Google Cloud Control Plane services (Workload Identity Federation, Model Armor, Sessions, Cloud Trace) across the perimeter.';
      extraSources = ['alt-id-wif-external', 'mem-any-runtime'];
    }
    catalogNote.hidden = !noteText;
    if (noteText) {
      setTermText(catalogNote, noteText, actions);
    }

    setText(slaLine, `Verified Service Level Agreement (SLA): ${opt.sla}`);
    slaLine.hidden = false;

    const scopeTargetId = component?.id ?? pillarScopeComponent(pillar, plan);
    const compScope = scopeTargetId ? plan.scopes?.[scopeTargetId] : undefined;
    scopeBox.hidden = !compScope;
    if (scopeTargetId && compScope) {
      const tradeoff = scopeTradeoff(scopeTargetId, plan);
      const scopeLabel = component
        ? 'Location scope: '
        : `Location scope (${COMPONENT_INFO[scopeTargetId]?.product ?? scopeTargetId}): `;
      const reasonEl = h('p', { class: 'scope-reason' });
      reasonEl.append(h('strong', { text: 'Deciding constraint: ' }), ...linkTerms(compScope.scopeReason, actions));
      if (compScope.sources.length) reasonEl.append(sourceButton(compScope.sources, actions));
      let tradeoffEl = null;
      if (tradeoff) {
        tradeoffEl = h('p', { class: 'scope-tradeoff' }, ...linkTerms(tradeoff.text, actions));
        if (tradeoff.sources.length) tradeoffEl.append(sourceButton(tradeoff.sources, actions));
      }
      replace(
        scopeBox,
        h(
          'div',
          { class: 'scope-head' },
          h('strong', { text: scopeLabel }),
          h('span', { class: `tag is-scope-${compScope.kind}`, text: scopeBadgeText(compScope) }),
          compScope.kind !== 'external' ? h('span', { class: 'scope-loc', text: compScope.locationLabel }) : null,
        ),
        reasonEl,
        h('p', { class: 'scope-basis', text: scopeBasisText(compScope) }),
        tradeoffEl,
      );
      extraSources.push(...compScope.sources, ...(tradeoff?.sources ?? []));
    }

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

    const autoAdj = rec.autoAdjusted;
    const autoSig = autoAdj ? `${pillar}:${autoAdj.inputKey}:${autoAdj.kind}:${autoAdj.reason}:${opt.id}` : '';
    explainAutoSlot.hidden = !autoAdj;
    if (explainAutoSlot.dataset.sig !== autoSig) {
      explainAutoSlot.dataset.sig = autoSig;
      if (autoAdj) {
        const autoLead =
          autoAdj.kind === 'promoted'
            ? `Auto-promoted (${opt.shortName}): `
            : `Auto-fallback (${opt.shortName}): `;
        const reasonP = h('p', { class: 'explain-auto-reason' }, h('strong', { text: autoLead }), ...linkTerms(autoAdj.reason, actions));
        const jumpBtn = h('button', {
          type: 'button',
          class: 'link-button',
          text: `Show ${autoAdj.inputLabel} in Requirements`,
          onclick: () => actions.openInputs(fieldFor(autoAdj.inputKey).group, [autoAdj.inputKey]),
        });
        explainAutoSlot.replaceChildren(
          h('div', { class: 'explain-auto-card' }, reasonP, h('div', { class: 'explain-auto-foot' }, jumpBtn)),
        );
      } else {
        explainAutoSlot.replaceChildren();
      }
    }

    const matchingFixes = next.ui.appliedFixes.filter(
      (fix) => fix.pillar === pillar || fix.affectedFields.some((key) => rec.decidedBy.includes(key)),
    );
    const fixSig = matchingFixes.map((f) => `${f.id}:${f.summary}:${(f.conflictFields ?? []).join(',')}`).join('|');
    explainFixSlot.hidden = matchingFixes.length === 0;
    if (explainFixSlot.dataset.sig !== fixSig) {
      explainFixSlot.dataset.sig = fixSig;
      explainFixSlot.replaceChildren(...matchingFixes.map((fix) => fixBanner(fix, { compact: true })));
    }

    const ovKey = pillarOverrideKey(pillar);
    setText(optionsTitle, component ? `Pillar options (${PILLAR_NAMES[pillar].short})` : 'Ranked options');
    resetAutoBtn.hidden = !ovKey || rec.override === 'auto';
    optionsHead.hidden = optionsList.hidden = false;
    const isFixChanged = matchingFixes.length > 0;
    const optSig = `${pillar}:${rec.verdict}:${rec.override}:${opt.id}:${isFixChanged}:${isRegionAllowlisted}:${rec.options.map((o) => `${o.id}:${o.available}:${o.sla}`).join('|')}`;
    if (optionsList.dataset.sig !== optSig) {
      optionsList.dataset.sig = optSig;
      optionsList.replaceChildren(
        ...rec.options.map((item) => optionCard(rec, item, actions, isFixChanged, isRegionAllowlisted && item.id === 'tools-rag-grounding')),
      );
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

    const autoCheckId = rec.autoAdjusted?.checkId;
    const related = checks.filter((check) => {
      const isAutoInfo = Boolean(autoCheckId && (check.id === autoCheckId || autoCheckId.startsWith(`${check.id}:`)));
      if (isAutoInfo) return true;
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
    latestExplainKeys = inputKeys.filter((k) => k !== 'have' && !k.startsWith('ov_'));
    openInReqBtn.hidden = latestExplainKeys.length === 0;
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
        const isBlocked = isRec && !rec.selectedOption.available;
        row.mark.className = `mark ${isRec ? 'mark-needed' : 'mark-not-needed'} ${PILLAR_TONE[pillar]}`;
        setText(row.status, isBlocked ? `Blocked · ${rec.selectedOption.shortName}` : isRec ? rec.selectedOption.shortName : 'Deferred');
        row.status.className = `part-index-status${isBlocked ? ' is-blocked' : ''}`;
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
  const appliedFixesList = h('div', { class: 'applied-fixes-list' });
  const appliedFixesBox = h(
    'section',
    { class: 'applied-fixes', hidden: true },
    h('h2', { class: 'view-title', text: 'Applied fixes' }),
    appliedFixesList,
  );
  /** @type {Set<Level>} */
  const openCheckLevels = new Set(['error', 'warn']);
  /** @type {Set<Level>} */
  const userToggledCheckLevel = new Set();
  let checkFilterQuery = '';

  const checkFilterInput = /** @type {HTMLInputElement} */ (
    h('input', {
      type: 'search',
      class: 'list-filter-input',
      placeholder: 'Find a check',
      'aria-label': 'Find a check',
      autocomplete: 'off',
      spellcheck: 'false',
    })
  );
  const checkExpandAll = h('button', {
    type: 'button',
    class: 'link-button',
    text: 'Expand all',
    onclick: () => {
      for (const lvl of /** @type {Level[]} */ (['error', 'warn', 'info'])) {
        openCheckLevels.add(lvl);
        userToggledCheckLevel.add(lvl);
      }
      syncChecksVisibility();
    },
  });
  const checkCollapseAll = h('button', {
    type: 'button',
    class: 'link-button',
    text: 'Collapse all',
    onclick: () => {
      for (const lvl of /** @type {Level[]} */ (['error', 'warn', 'info'])) {
        openCheckLevels.delete(lvl);
        userToggledCheckLevel.add(lvl);
      }
      syncChecksVisibility();
    },
  });
  const checksToolbar = h(
    'div',
    { class: 'panel-list-toolbar', hidden: true },
    checkFilterInput,
    h('div', { class: 'panel-list-actions' }, checkExpandAll, h('span', { class: 'req-sep', 'aria-hidden': 'true', text: '·' }), checkCollapseAll),
  );

  /** @type {{ level: Level, section: HTMLElement, btn: HTMLButtonElement, list: HTMLElement, count: HTMLElement }[]} */
  const groups = /** @type {Level[]} */ (['error', 'warn', 'info']).map((level) => {
    const listId = `check-group-${level}`;
    const list = h('ul', { class: 'findings', id: listId });
    const countEl = h('span', { class: 'group-count' });
    const chev = h('span', { class: 'group-chevron', 'aria-hidden': 'true' }, icon('chevron'));
    const btn = /** @type {HTMLButtonElement} */ (
      h(
        'button',
        {
          type: 'button',
          class: 'check-group-head',
          'aria-expanded': String(openCheckLevels.has(level)),
          'aria-controls': listId,
          onclick: () => {
            userToggledCheckLevel.add(level);
            if (openCheckLevels.has(level)) openCheckLevels.delete(level);
            else openCheckLevels.add(level);
            syncChecksVisibility();
          },
        },
        h('span', { class: 'check-group-title', text: LEVEL_WORDS[level].group }),
        countEl,
        chev,
      )
    );
    const section = h('section', { class: `check-group is-${level} is-bounded-card` }, btn, list);
    return { level, section, btn, list, count: countEl };
  });

  function syncChecksVisibility() {
    const q = checkFilterQuery.trim().toLowerCase();
    let anyVisible = false;
    for (const group of groups) {
      let matchCount = 0;
      for (const item of Array.from(group.list.children)) {
        if (!(item instanceof HTMLElement)) continue;
        const ok = !q || (item.textContent ?? '').toLowerCase().includes(q);
        item.hidden = !ok;
        if (ok) matchCount++;
      }
      const total = group.list.children.length;
      group.section.hidden = total === 0 || (Boolean(q) && matchCount === 0);
      if (!group.section.hidden) anyVisible = true;
      group.count.textContent = q && matchCount !== total ? `${matchCount}/${total}` : String(total);
      const isOpen = q ? matchCount > 0 : openCheckLevels.has(group.level);
      group.list.hidden = !isOpen;
      group.btn.setAttribute('aria-expanded', String(isOpen));
      group.section.classList.toggle('is-open', isOpen);
    }
    noChecks.textContent = q ? 'No checks match that search.' : 'Nothing to flag for this plan.';
    noChecks.hidden = anyVisible;
  }

  checkFilterInput.addEventListener('input', () => {
    checkFilterQuery = checkFilterInput.value;
    syncChecksVisibility();
  });

  const noChecks = h('p', { class: 'empty', text: 'Nothing to flag for this plan.' });
  const checksView = h(
    'div',
    { class: 'inspector-view', id: 'view-checks', role: 'tabpanel', 'aria-labelledby': 'insp-tab-checks' },
    appliedFixesBox,
    checksToolbar,
    ...groups.map((group) => group.section),
    noChecks,
  );
  let checksKey = '';
  let appliedFixesKey = '';

  /** @param {Model} next */
  function renderChecks(next) {
    const { checks } = next.now;
    const fixes = next.ui.appliedFixes;
    const fixSig = fixes.map((f) => `${f.id}:${f.summary}:${(f.conflictFields ?? []).join(',')}`).join('|');
    appliedFixesBox.hidden = fixes.length === 0;
    if (fixSig !== appliedFixesKey) {
      appliedFixesKey = fixSig;
      appliedFixesList.replaceChildren(...fixes.map((fix) => fixBanner(fix, { showInspect: true })));
    }
    checksToolbar.hidden = checks.length === 0;
    const key = checks.map((check) => `${check.id}:${check.level}:${check.title}:${check.text}:${check.fixes.map((fix) => fix.label).join('/')}`).join('|');
    if (key !== checksKey) {
      checksKey = key;
      for (const group of groups) {
        const mine = checks.filter((check) => check.level === group.level);
        if (!userToggledCheckLevel.has(group.level)) {
          if (group.level === 'info' && mine.length > 3) openCheckLevels.delete('info');
          else openCheckLevels.add(group.level);
        }
        group.list.replaceChildren(...mine.map((check) => checkItem(check, actions)));
      }
    }
    syncChecksVisibility();
    applyLit();
  }

  // ----- Setup -----
  const stepList = h('ol', { class: 'steps' });
  const setupNote = h('p', { class: 'view-hint' });
  const setupNameFields = inlineNameFields(actions);
  let setupFilterQuery = '';
  let hideDoneSteps = false;
  const setupFilterInput = /** @type {HTMLInputElement} */ (
    h('input', {
      type: 'search',
      class: 'list-filter-input',
      placeholder: 'Find a step',
      'aria-label': 'Find a setup step',
      autocomplete: 'off',
      spellcheck: 'false',
    })
  );
  const hideDoneBtn = h('button', {
    type: 'button',
    class: 'btn-secondary setup-hide-done',
    'aria-pressed': 'false',
    text: 'Hide done',
    onclick: () => {
      hideDoneSteps = !hideDoneSteps;
      hideDoneBtn.setAttribute('aria-pressed', String(hideDoneSteps));
      syncSetupVisibility();
    },
  });
  const setupToolbar = h('div', { class: 'panel-list-toolbar' }, setupFilterInput, hideDoneBtn);
  const setupEmpty = h('p', { class: 'empty', text: 'No steps match that filter.', hidden: true });
  const getCommands = h('button', { type: 'button', class: 'btn setup-get', onclick: () => actions.openCommands() }, icon('code'), 'Get the commands');
  const setupView = h(
    'div',
    { class: 'inspector-view', id: 'view-setup', role: 'tabpanel', 'aria-labelledby': 'insp-tab-setup' },
    h('h2', { class: 'view-title', text: 'Steps to set it up' }),
    setupNote,
    setupNameFields.el,
    setupToolbar,
    stepList,
    setupEmpty,
    getCommands,
  );
  let stepsKey = '';
  /** @type {string | null} */
  let checkedPlanKey = null;
  /** @type {Set<string>} */
  const checkedSteps = new Set();
  /** @type {Step[]} */
  let currentSteps = [];
  /** @type {Set<string>} */
  const openCommands = new Set();

  function syncSetupVisibility() {
    const q = setupFilterQuery.trim().toLowerCase();
    let shown = 0;
    for (const item of Array.from(stepList.children)) {
      if (!(item instanceof HTMLElement)) continue;
      const done = item.classList.contains('is-done') || item.classList.contains('is-checked');
      const matchesQ = !q || (item.textContent ?? '').toLowerCase().includes(q);
      const visible = matchesQ && !(hideDoneSteps && done);
      item.hidden = !visible;
      if (visible) shown++;
    }
    const doneCount = currentSteps.filter((step) => step.done || checkedSteps.has(step.id)).length;
    hideDoneBtn.hidden = doneCount === 0 && !hideDoneSteps;
    hideDoneBtn.textContent = hideDoneSteps ? `Show done (${doneCount})` : `Hide done (${doneCount})`;
    setupEmpty.hidden = shown > 0 || currentSteps.length === 0;
  }

  setupFilterInput.addEventListener('input', () => {
    setupFilterQuery = setupFilterInput.value;
    syncSetupVisibility();
  });

  function syncSetupNote() {
    const left = currentSteps.filter((step) => !step.done && !checkedSteps.has(step.id)).length;
    const done = currentSteps.length - left;
    setText(
      setupNote,
      done
        ? `${count(left, 'step')} left. ${count(done, 'step')} done.`
        : `${count(left, 'step')}. Nothing here has touched your project.`,
    );
    syncSetupVisibility();
  }

  /**
   * @param {Step} step
   * @param {number} number
   * @param {import('./types.js').Inputs} inputs
   * @param {boolean} multiRegionActive
   */
  const stepItem = (step, number, inputs, multiRegionActive) => {
    const page = firstDoc([...step.commands.flatMap((command) => command.sources), ...step.sources]);
    const commandUrl = step.commands.find((command) => command.url)?.url ?? page?.url ?? '';
    const allNone = step.commands.every((command) => command.tool === 'none');
    const copyPayload = (allNone ? step.commands : step.commands.filter((command) => command.tool !== 'none'))
      .map((command) => command.code)
      .join('\n\n');
    const preview = h(
      'details',
      { class: 'why step-commands' },
      h('summary', null, allNone ? 'Architecture guidance' : `Commands (${step.commands.length})`, icon('chevron')),
      ...step.commands.map((command, cmdIndex) => {
        if (command.tool === 'none') {
          const note = h('p', { class: 'step-none' });
          note.append(...linkTerms(command.code, actions));
          return h('div', { class: 'step-none-card' }, h('span', { class: 'tag is-guidance', text: 'Guidance (no single CLI command)' }), note);
        }
        const toolLabel = command.file ? `${TOOL_WORDS[command.tool]}: ${command.file}` : TOOL_WORDS[command.tool];
        const cmdCopy = h(
          'button',
          {
            type: 'button',
            class: 'link-button step-cmd-copy',
            'aria-label': `Copy command ${cmdIndex + 1} for step ${number}`,
            title: 'Copy command',
            onclick: () => actions.copy(command.code, `Copied step ${number} command`),
          },
          icon('copy'),
          'Copy',
        );
        return h(
          'div',
          { class: 'step-command' },
          h('div', { class: 'step-command-head' }, h('span', { class: 'step-tool', text: toolLabel }), cmdCopy),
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
    const stepCopy = copyPayload
      ? h(
          'button',
          {
            type: 'button',
            class: 'link-button step-copy',
            'aria-label': `Copy commands for step ${number}`,
            title: 'Copy step commands',
            onclick: () => actions.copy(copyPayload, `Copied step ${number}`),
          },
          icon('copy'),
          'Copy',
        )
      : null;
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
    const isChecked = step.done || checkedSteps.has(step.id);
    const doneBox = h('input', {
      type: 'checkbox',
      class: 'step-check-input',
      checked: isChecked,
      disabled: step.done,
      'aria-label': `Mark step ${number} (${step.title}) done`,
    });
    const doneToggle = h(
      'label',
      {
        class: 'step-check',
        title: step.done ? 'Already set up in this project' : 'Mark step done for this session',
      },
      doneBox,
      h('span', { text: 'Done' }),
    );
    const item = h(
      'li',
      {
        class: `step${step.done ? ' is-done' : ''}${!step.done && isChecked ? ' is-checked' : ''}`,
        dataset: { step: step.id, pillars: stepPillars.join(' ') },
      },
      h('span', { class: 'step-number', 'aria-hidden': 'true', text: String(number) }),
      h(
        'div',
        { class: 'step-body' },
        h('div', { class: 'step-head' }, h('h3', { class: 'step-title', text: step.title }), doneToggle),
        h(
          'p',
          { class: 'step-tags' },
          step.done ? h('span', { class: 'tag is-done', text: 'already set up' }) : null,
          h('span', {
            class: 'tag',
            text:
              step.locationScope === 'per-region' || (step.scope === 'project' && /repeat in both/i.test(step.title))
                ? 'once per region'
                : SCOPE_WORDS[step.scope],
          }),
          multiRegionActive && step.locationScope
            ? h('span', {
                class: `tag ${step.locationScope === 'per-region' ? 'is-scope-regional' : 'is-scope-shared'}`,
                text: step.locationScope === 'per-region' ? 'both regions' : 'run once (shared)',
              })
            : null,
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
          stepCopy,
          sources.el,
          commandUrl ? h('a', { class: 'step-page', href: commandUrl, target: '_blank', rel: 'noopener' }, 'Documentation', icon('open')) : null,
        ),
      ),
    );
    doneBox.addEventListener('change', () => {
      if (step.done) return;
      if (doneBox.checked) checkedSteps.add(step.id);
      else checkedSteps.delete(step.id);
      item.classList.toggle('is-checked', doneBox.checked);
      syncSetupNote();
    });
    const node = stepPillars[0];
    if (node) {
      item.addEventListener('pointerenter', () => actions.highlight(node));
      item.addEventListener('pointerleave', () => actions.highlight(null));
    }
    return item;
  };

  /** @param {Model} next */
  function renderSetup(next) {
    setupNameFields.update(next);
    const { steps, inputs, plan } = next.now;
    const planKey = encodeInputs(inputs);
    if (checkedPlanKey !== planKey) {
      if (checkedPlanKey !== null) {
        checkedSteps.clear();
        stepsKey = '';
      }
      checkedPlanKey = planKey;
    }
    currentSteps = steps;
    const key = `${plan.multiRegionActive}|${steps
      .map((step) => `${step.id}:${step.title}:${step.done}:${step.fixedAtCreate}:${step.locationScope ?? ''}:${step.why}:${step.commands.map((command) => `${command.tool}${command.code.length}${command.code.slice(0, 80)}`).join('/')}`)
      .join('|')}`;
    if (key !== stepsKey) {
      stepsKey = key;
      stepList.replaceChildren(...steps.map((step, index) => stepItem(step, index + 1, inputs, plan.multiRegionActive)));
    }
    syncSetupNote();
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
