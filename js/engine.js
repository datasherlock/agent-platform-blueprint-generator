// @ts-check
/**
 * The v3 decision engine (SPEC-v3 sections 4, 5, 7).
 * Layer A computes low-level platform capability, region, and framework availability.
 * Layer B (`pillars.js`) derives the 10 prescriptive pillars and resilience profile.
 * `plan(inputs)` maps the selected pillar options back to low-level flags, decisions, destinations, and request hops.
 */
import { HAVE_PARTS, PART_IDS, REGIONS } from './fields.js';
import { recommendPillars } from './pillars.js';
import {
  CALLER_WORDS,
  DEST_NODES,
  PART_IN_SENTENCE,
  PART_NAMES,
  PILLAR_IDS,
  PRODUCT,
  SENSITIVITY_NAMES,
  STAGE_WORDS,
  capitalize,
  count,
  hostLabel,
  hostShort,
  joinWords,
} from './names.js';
import { sourceFor } from './sources.js';

/**
 * @typedef {import('./types.js').Inputs} Inputs
 * @typedef {import('./types.js').InputKey} InputKey
 * @typedef {import('./types.js').PartId} PartId
 * @typedef {import('./types.js').Host} Host
 * @typedef {import('./types.js').Stage} Stage
 * @typedef {import('./types.js').Status} Status
 * @typedef {import('./types.js').Basis} Basis
 * @typedef {import('./types.js').SourceId} SourceId
 * @typedef {import('./types.js').Availability} Availability
 * @typedef {import('./types.js').Decision} Decision
 * @typedef {import('./types.js').Plan} Plan
 * @typedef {import('./types.js').Hop} Hop
 * @typedef {import('./types.js').ComponentId} ComponentId
 * @typedef {import('./types.js').ComponentScope} ComponentScope
 * @typedef {import('./types.js').ResilienceBasis} ResilienceBasis
 * @typedef {import('./types.js').LocationScopeKind} LocationScopeKind
 * @typedef {import('./types.js').ResilienceProfile} ResilienceProfile
 * @typedef {import('./types.js').PillarRecommendation} PillarRecommendation
 * @typedef {import('./types.js').Cover} Cover
 * @typedef {import('./types.js').Destination} Destination
 * @typedef {import('./types.js').DestKind} DestKind
 * @typedef {Plan['screenable']} Screenable
 *
 * @typedef {{ wanted: 'needed'|'optional'|'notNeeded', tier: Basis, rule: string, why: string, sources: SourceId[] }} Want
 * @typedef {{ rule: string, part: PartId, needs: PartId, text: string, sources: SourceId[] }} Requirement
 */

/** Every low-level rule id. */
export const RULE_IDS = Object.freeze([
  'A-REG-GW', 'A-REG-HOST', 'A-REG-ARM', 'A-REG-GOV', 'A-REG-ID', 'A-REG-MEM', 'A-FW-AUTH', 'A-STAGE',
  'W-ID-1', 'W-ID-2', 'W-ID-3', 'W-OUT-1', 'W-OUT-2', 'W-ARM-1', 'W-ARM-2', 'W-ARM-3', 'W-IN-1', 'W-IN-2',
  'W-GOV-1', 'W-GOV-2', 'W-AUTH-1', 'W-AUTH-2', 'W-AUTH-3', 'W-TEL-1', 'W-TEL-2', 'W-TEL-3',
  'D-GW-ID', 'D-OUT-ACC', 'D-GOV', 'D-AUTH-ID', 'D-AUTH-REG', 'D-ARM',
  'F-ACC-1', 'F-ACC-2', 'F-REG-1', 'F-REG-2',
]);

export const WANTS_NEEDED = Object.freeze([
  'W-ID-1', 'W-ID-2', 'W-OUT-1', 'W-ARM-1', 'W-IN-1', 'W-AUTH-1', 'W-AUTH-2', 'W-TEL-1', 'W-TEL-2', 'W-TEL-3',
]);

/** @type {readonly { rule: string, fact: SourceId, regions: readonly string[] }[]} */
export const REGION_LISTS = Object.freeze([
  { rule: 'A-REG-GW', fact: 'loc-gateway-excluded', regions: ['asia-east2', 'asia-northeast3', 'asia-southeast2'] },
  { rule: 'A-REG-HOST:cloudrun', fact: 'gwh-run-regions', regions: ['europe-west1', 'us-central1'] },
  { rule: 'A-REG-HOST:gke', fact: 'gwh-gke-regions', regions: ['europe-west1', 'us-central1'] },
  {
    rule: 'A-REG-ARM',
    fact: 'arm-regions',
    regions: [
      'asia-northeast1', 'asia-northeast3', 'asia-south1', 'asia-southeast1', 'australia-southeast2',
      'northamerica-northeast2', 'us-central1', 'us-east1', 'us-east4', 'us-west1', 'southamerica-east1',
      'europe-southwest1', 'europe-west1', 'europe-west2', 'europe-west3', 'europe-west4', 'europe-west9',
    ],
  },
  {
    rule: 'A-REG-GOV',
    fact: 'gov-regions',
    regions: ['us-central1', 'us-east1', 'us-east4', 'us-west1', 'europe-southwest1', 'europe-west1', 'europe-west4', 'europe-west8'],
  },
  { rule: 'A-REG-ID', fact: 'id-regions', regions: ['us-east7', 'us-west8', 'europe-west6', 'europe-west8'] },
  { rule: 'A-REG-MEM', fact: 'loc-memory-excluded', regions: ['asia-southeast2', 'australia-southeast2', 'northamerica-northeast2'] },
  {
    rule: 'A-REG-RAG',
    fact: 'rag-supported-regions-list',
    regions: ['asia-east2', 'asia-southeast2', 'australia-southeast2', 'me-west1', 'northamerica-northeast1', 'northamerica-northeast2', 'southamerica-east1'],
  },
]);

export const RAG_ENGINE_UNSUPPORTED_REGIONS = regionList('A-REG-RAG').regions;
export const RAG_ENGINE_ALLOWLIST_REGIONS = /** @type {const} */ (['us-central1', 'us-east1', 'us-east4', 'europe-west1']);

/** @param {string} rule */
function regionList(rule) {
  const list = REGION_LISTS.find((entry) => entry.rule === rule);
  if (!list) throw new Error(`No region list for ${rule}`);
  return list;
}

/**
 * Paired secondary region in the same geographic area for multi-region topology display.
 * @param {string} region
 * @returns {string | null}
 */
export function secondaryRegionFor(region) {
  if (region.startsWith('us-')) return region === 'us-central1' ? 'us-east1' : 'us-central1';
  if (region.startsWith('northamerica-')) return region === 'northamerica-northeast1' ? 'northamerica-northeast2' : 'northamerica-northeast1';
  if (region.startsWith('southamerica-')) return 'us-east1';
  if (region.startsWith('europe-')) return region === 'europe-west1' ? 'europe-west4' : 'europe-west1';
  if (region.startsWith('asia-') || region.startsWith('australia-') || region.startsWith('me-')) {
    return region === 'asia-northeast1' ? 'asia-southeast1' : 'asia-northeast1';
  }
  return 'us-east1';
}

/**
 * Single Source of Truth for Firestore and Cloud Spanner multi-region instance configurations (`#626`, `#628`).
 * No other `js/` module spells `nam*` or `eur*` config names directly.
 */
const STATE_STORE_CONFIGS = Object.freeze({
  usCentralEast: {
    firestoreConfig: 'nam5',
    spannerConfigs: 'nam3 or nam6',
    label: 'us (nam3 / nam5)',
    sources: /** @type {SourceId[]} */ (['ha-spanner-sla', 'ha-firestore-sla', 'ha-firestore-nam5', 'ha-spanner-nam3']),
  },
  usEast4Central: {
    firestoreConfig: 'nam7',
    spannerConfigs: 'nam3',
    label: 'us (nam3 / nam7)',
    sources: /** @type {SourceId[]} */ (['ha-spanner-sla', 'ha-firestore-sla', 'ha-firestore-nam7', 'ha-spanner-nam3']),
  },
  euWest14: {
    firestoreConfig: 'eur3',
    spannerConfigs: 'eur3 (or eur7)',
    label: 'eu (eur3)',
    sources: /** @type {SourceId[]} */ (['ha-spanner-sla', 'ha-firestore-sla', 'ha-firestore-eur3', 'ha-spanner-eur3', 'ha-spanner-eur7']),
  },
});

/**
 * Resolves verified in-jurisdiction multi-region Firestore/Spanner config names when both primary and standby
 * regions fit a verified config's member regions; otherwise returns `covered: false` for regional + standby fallback.
 * @param {string} region
 * @param {boolean} dataResidency
 * @returns {{ covered: boolean, firestoreConfig: string | null, spannerConfigs: string | null, label: string | null, residencyNote: string | null, sources: SourceId[] }}
 */
function stateStoreConfigsFor(region, dataResidency) {
  if (region === 'us-central1' || region === 'us-east1') {
    return { ...STATE_STORE_CONFIGS.usCentralEast, covered: true, residencyNote: null };
  }
  if (region === 'us-east4') {
    return { ...STATE_STORE_CONFIGS.usEast4Central, covered: true, residencyNote: null };
  }
  if (region === 'europe-west1' || region === 'europe-west4') {
    return {
      ...STATE_STORE_CONFIGS.euWest14,
      covered: true,
      residencyNote: dataResidency ? 'Do not add the optional read-only replicas outside the EU.' : null,
    };
  }
  return {
    covered: false,
    firestoreConfig: null,
    spannerConfigs: null,
    label: null,
    residencyNote: null,
    sources: /** @type {SourceId[]} */ (['ha-spanner-sla', 'ha-firestore-sla', 'ha-spanner-eur5', 'ha-spanner-eur6']),
  };
}

/**
 * Single Source of Truth for which of the 33 ComponentIds are active in a plan,
 * shared across diagram visibility, setup steps, and Brief location tables.
 * @param {Inputs} inputs
 * @param {Record<PartId, Decision>} decisions
 * @param {Record<import('./types.js').PillarId, PillarRecommendation>} pillars
 * @param {boolean} multi
 * @param {boolean} apigeeExtProc
 * @param {boolean} apigeeInPath
 * @param {boolean} apigeeEdgeAtIngress
 * @returns {Readonly<Record<ComponentId, boolean>>}
 */
function computeActiveComponents(inputs, decisions, pillars, multi, apigeeExtProc, apigeeInPath, apigeeEdgeAtIngress) {
  const gwDeferred = pillars.gateway.verdict === 'defer';
  const gwOpt = pillars.gateway.verdict === 'recommended' ? pillars.gateway.selectedOption.id : 'defer';
  const guardActive = pillars.guardrails.verdict === 'recommended';
  const guardOpt = guardActive ? pillars.guardrails.selectedOption.id : 'defer';
  const secActive = pillars.secrets.verdict === 'recommended';
  const secOpt = secActive ? pillars.secrets.selectedOption.id : 'defer';
  const memActive = pillars.memory.verdict === 'recommended';
  const memOpt = memActive ? pillars.memory.selectedOption.id : 'defer';
  const toolsActive = pillars.tools.verdict === 'recommended';
  const toolsOpt = toolsActive ? pillars.tools.selectedOption.id : 'defer';
  const evalActive = pillars.eval.verdict === 'recommended';
  const evalOpt = evalActive ? pillars.eval.selectedOption.id : 'defer';
  const geOnRuntime = inputs.callers === 'ge' && inputs.host === 'runtime';
  const hasToolTargets = inputs.mcpServers + inputs.otherAgents + inputs.apis > 0;
  const hasHashiCorpVault = secActive && secOpt === 'sec-hashicorp-vault';
  const hasAuthManager = !hasHashiCorpVault && decisions.auth.included;
  const hasSecretPayloads =
    inputs.creds !== 'none' ||
    inputs.modelMode === 'external-llm' ||
    inputs.ragMode === 'byo-vector-external' ||
    inputs.encryption === 'ekm';
  const needsNonAuthSecret =
    inputs.modelMode === 'external-llm' ||
    inputs.ragMode === 'byo-vector-external' ||
    inputs.encryption === 'ekm';

  return {
    caller: true,
    'idp-byo': pillars.identity.verdict === 'recommended' && inputs.idpStack === 'byo-idp',
    'global-alb':
      !gwDeferred &&
      !geOnRuntime &&
      ((inputs.host === 'cloudrun' && (multi || gwOpt === 'gw-alb-armor-swp')) ||
        (inputs.host === 'runtime' && multi && !apigeeEdgeAtIngress) ||
        (inputs.host === 'gke' && !multi && gwOpt === 'gw-alb-armor-swp') ||
        (inputs.host === 'other' && !gwOpt.startsWith('gw-apigee-'))),
    'gke-mcg': !gwDeferred && inputs.host === 'gke' && multi,
    'cloud-armor': !gwDeferred && !geOnRuntime && (multi || gwOpt === 'gw-alb-armor-swp'),
    'apigee-edge': Boolean(apigeeEdgeAtIngress || (apigeeInPath && hasToolTargets) || apigeeExtProc),
    'cloudrun-facade': !gwDeferred && !geOnRuntime && inputs.host === 'runtime' && multi && !apigeeEdgeAtIngress,
    'gateway-in': !gwDeferred && !geOnRuntime && decisions.gatewayIn.included,
    'model-armor':
      guardActive &&
      (guardOpt === 'guard-apigee-armor' ||
        guardOpt === 'guard-direct-armor' ||
        ((guardOpt === 'guard-gw-armor' || guardOpt === 'guard-gw-armor-sgp') && decisions.armor.included)),
    'semantic-gov': guardActive && guardOpt === 'guard-gw-armor-sgp' && decisions.governance.included,
    compute: true,
    identity: true,
    'auth-manager': hasAuthManager,
    'secret-manager':
      secActive &&
      !hasHashiCorpVault &&
      ((!hasAuthManager &&
        hasSecretPayloads &&
        (secOpt === 'sec-secret-manager-regional' || secOpt === 'sec-secret-manager-global')) ||
        (hasAuthManager && needsNonAuthSecret)),
    'hashicorp-vault': hasHashiCorpVault,
    'kms-ekm': inputs.encryption !== 'google-managed',
    sessions: memActive && (memOpt === 'mem-sessions' || memOpt === 'mem-memory-bank'),
    'memory-bank': memActive && memOpt === 'mem-memory-bank',
    'spanner-dr': memActive && memOpt === 'mem-external-spanner',
    'rag-grounding': toolsActive && inputs.ragMode !== 'none',
    'tools-mcp': inputs.mcpServers > 0,
    'dest:a2a': inputs.otherAgents > 0,
    'dest:api': inputs.apis > 0,
    'dest:data': inputs.googleData,
    'sandbox-exec': toolsActive && inputs.sandbox,
    'gateway-out': !gwDeferred && (decisions.gatewayOut.included || (inputs.host !== 'other' && gwOpt === 'gw-alb-armor-swp')),
    'access-uap': !gwDeferred && decisions.access.included,
    catalog:
      decisions.registry.included ||
      hasAuthManager ||
      (toolsActive && toolsOpt !== 'tools-rag-grounding' && toolsOpt !== 'tools-sandbox-egress'),
    'model-endpoint': true,
    'eval-engine': evalActive && (inputs.evalMode !== 'manual' || evalOpt === 'eval-byo-oss' || evalOpt === 'eval-hybrid-vertex-oss'),
    'cloud-trace-log': decisions.telemetry.included || (evalActive && (inputs.evalMode !== 'manual' || evalOpt === 'eval-hybrid-vertex-oss')) || inputs.siemStack === 'cloud-native',
    'log-router-pubsub': evalActive && (inputs.siemStack === 'byo-siem' || evalOpt === 'eval-byo-siem'),
    'external-siem': evalActive && (inputs.siemStack === 'byo-siem' || evalOpt === 'eval-byo-siem'),
  };
}

/**
 * Single Source of Truth for the authoritative launch stage of each ComponentId.
 * @param {Inputs} inputs
 * @param {Record<PartId, Decision>} decisions
 * @param {Record<import('./types.js').PillarId, PillarRecommendation>} pillars
 * @returns {Readonly<Record<ComponentId, Stage>>}
 */
function computeComponentStages(inputs, decisions, pillars) {
  const gwOpt = pillars.gateway.verdict === 'recommended' ? pillars.gateway.selectedOption.id : 'defer';
  const guardOpt = pillars.guardrails.verdict === 'recommended' ? pillars.guardrails.selectedOption.id : 'defer';
  const evalOpt = pillars.eval.verdict === 'recommended' ? pillars.eval.selectedOption.id : 'defer';
  const computeStage =
    inputs.host === 'runtime'
      ? 'ga'
      : inputs.host === 'cloudrun' || inputs.host === 'gke'
        ? 'ga'
        : 'unstated';
  const ragStage =
    inputs.ragMode === 'rag-engine'
      ? (pillars.tools.options.find((o) => o.id === 'tools-rag-grounding')?.stage ?? pillars.tools.selectedOption.stage)
      : inputs.ragMode === 'vertex-ai-search' || inputs.ragMode === 'google-search' || inputs.ragMode === 'byo-vector'
        ? 'ga'
        : 'unstated';
  const gatewayOutStage =
    gwOpt === 'gw-alb-armor-swp' || gwOpt === 'gw-apigee-standalone' || gwOpt === 'gw-direct-boundary'
      ? 'ga'
      : gwOpt === 'gw-xc-agent-gateway'
        ? 'limited'
        : decisions.gatewayOut.availability.stage;
  const modelArmorStage =
    guardOpt === 'guard-gw-armor' || guardOpt === 'guard-gw-armor-sgp'
      ? decisions.armor.availability.stage
      : guardOpt === 'guard-direct-armor' || guardOpt === 'guard-apigee-armor'
        ? 'ga'
        : decisions.armor.availability.stage;
  return {
    caller: inputs.callers === 'ge' ? 'ga' : 'unstated',
    'idp-byo': 'unstated',
    'global-alb': 'ga',
    'gke-mcg': 'ga',
    'cloud-armor': 'ga',
    'apigee-edge': 'ga',
    'cloudrun-facade': 'ga',
    'gateway-in': decisions.gatewayIn.availability.stage,
    'model-armor': modelArmorStage,
    'semantic-gov': decisions.governance.availability.stage,
    compute: computeStage,
    identity: pillars.identity.verdict === 'recommended' ? pillars.identity.selectedOption.stage : 'ga',
    'auth-manager': decisions.auth.availability.stage,
    'secret-manager': 'ga',
    'hashicorp-vault': 'unstated',
    'kms-ekm': 'ga',
    sessions: 'ga',
    'memory-bank': 'ga',
    'spanner-dr': 'ga',
    'rag-grounding': ragStage,
    'tools-mcp': 'ga',
    'dest:a2a': inputs.callers === 'ge' ? 'preview' : 'ga',
    'dest:api': 'unstated',
    'dest:data': 'ga',
    'sandbox-exec': 'ga',
    'gateway-out': gatewayOutStage,
    'access-uap': decisions.access.availability.stage,
    catalog: decisions.registry.availability.stage,
    'model-endpoint': inputs.modelMode === 'external-llm' ? 'unstated' : 'ga',
    'eval-engine': inputs.evalMode === 'online-offline' || evalOpt === 'eval-byo-oss' ? 'unstated' : 'ga',
    'cloud-trace-log': pillars.eval.verdict === 'recommended' ? (evalOpt === 'eval-byo-oss' ? 'ga' : pillars.eval.selectedOption.stage) : 'ga',
    'log-router-pubsub': 'ga',
    'external-siem': 'unstated',
  };
}

/**
 * Computes per-component card display facts (`scopeLabel`, `stageBadge`, `slaLabel`, `needsStandbyCopy`, `shortSub <= 22 chars`)
 * from `plan.scopes` and `plan.componentStages` as a single source of truth across Diagram, Brief, and Explain.
 * @param {Inputs} inputs
 * @param {Record<import('./types.js').PillarId, PillarRecommendation>} pillars
 * @param {ResilienceProfile} resilience
 * @param {Record<ComponentId, ComponentScope>} scopes
 * @param {Readonly<Record<ComponentId, Stage>>} componentStages
 * @param {boolean} apigeeExtProc
 * @param {'us' | 'eu' | null} multiRegionJurisdiction
 * @returns {Readonly<Record<ComponentId, import('./types.js').ComponentCardFacts>>}
 */
function computeCardFacts(inputs, pillars, resilience, scopes, componentStages, apigeeExtProc, multiRegionJurisdiction) {
  const multi = resilience.multiRegionActive;
  const gwOpt = pillars.gateway.verdict === 'recommended' ? pillars.gateway.selectedOption.id : 'defer';
  const idOpt = pillars.identity.verdict === 'recommended' ? pillars.identity.selectedOption.id : 'defer';
  const secOpt = pillars.secrets.verdict === 'recommended' ? pillars.secrets.selectedOption.id : 'defer';
  const guardOpt = pillars.guardrails.verdict === 'recommended' ? pillars.guardrails.selectedOption.id : 'defer';
  const mrShort = multiRegionJurisdiction === 'eu' ? 'EU multi-region' : 'US multi-region';
  const apigeeMeets9999 =
    multi &&
    !apigeeExtProc &&
    inputs.encryption === 'cmek' &&
    scopes['apigee-edge'].scopeReason.includes('>=99.99% SLA');

  /** @param {Stage} stage @returns {'Preview'|'Limited'|null} */
  const badgeFor = (stage) => (stage === 'preview' ? 'Preview' : stage === 'limited' ? 'Limited' : null);
  /** @param {ComponentId} cid @returns {string} */
  const scopeLabelFor = (cid) => {
    const k = scopes[cid].kind;
    if (k === 'global') return 'Global';
    if (k === 'multi-region') return mrShort;
    if (k === 'external') return 'External';
    return 'Regional';
  };
  /** @param {ComponentId} cid @param {string | null} slaLabel @param {string} shortSub @returns {import('./types.js').ComponentCardFacts} */
  const fact = (cid, slaLabel, shortSub) => {
    const available = scopes[cid].available;
    return {
      scopeLabel: available ? scopeLabelFor(cid) : 'Unavailable',
      stageBadge: available ? badgeFor(componentStages[cid]) : null,
      slaLabel: available ? slaLabel : null,
      needsStandbyCopy: scopes[cid].needsStandbyCopy,
      shortSub: available ? shortSub : 'Unavailable here',
      available,
      ...(scopes[cid].unavailableReason ? { unavailableReason: scopes[cid].unavailableReason } : {}),
    };
  };

  return {
    caller: fact(
      'caller',
      null,
      inputs.callers === 'ge'
        ? scopes.caller.kind === 'multi-region'
          ? 'US / EU App'
          : 'Global GE App'
        : inputs.callers === 'jobs'
          ? 'Scheduled job'
          : inputs.callers === 'agents'
            ? 'Peer callers'
            : 'App callers',
    ),
    'idp-byo': fact('idp-byo', null, 'BYO Okta / Entra IdP'),
    'global-alb': fact('global-alb', '>=99.99% ALB SLA', '>=99.99% Anycast ALB'),
    'gke-mcg': fact('gke-mcg', '>=99.99% ALB SLA', '>=99.99% Multi-Cluster'),
    'cloud-armor': fact('cloud-armor', '>=99.99% Armor SLA', '>=99.99% DDoS & WAF'),
    'apigee-edge': fact(
      'apigee-edge',
      apigeeExtProc ? 'No RPO/RTO SLA' : apigeeMeets9999 ? '>=99.99% Apigee SLA' : '>=99.9% Apigee SLA',
      apigeeExtProc ? 'Out-of-band inspect' : apigeeMeets9999 ? '2+ reg · >=99.99% SLA' : multi ? '2+ reg · >=99.9% SLA' : 'Single reg · >=99.9%',
    ),
    'cloudrun-facade': fact('cloudrun-facade', '99.95% Cloud Run SLA', '99.95% · Failover'),
    'gateway-in': fact('gateway-in', 'No published SLA', 'Inbound AuthN & WAF'),
    'model-armor': fact(
      'model-armor',
      'No published SLA',
      scopes['model-armor'].kind === 'multi-region'
        ? 'US / EU · No SLA'
        : guardOpt === 'guard-apigee-armor' && !scopes['model-armor'].locationLabel.startsWith(inputs.region)
          ? 'Cross-region · No SLA'
          : 'Regional · No SLA',
    ),
    'semantic-gov': fact('semantic-gov', 'No published SLA', 'Action rules · Preview'),
    compute: fact(
      'compute',
      inputs.host === 'runtime'
        ? 'No published SLA'
        : inputs.host === 'cloudrun'
          ? '99.95% Cloud Run SLA'
          : inputs.host === 'gke'
            ? '99.95% GKE SLA'
            : 'Customer-managed SLA',
      inputs.host === 'runtime'
        ? 'Managed · No SLA'
        : inputs.host === 'cloudrun'
          ? 'Cloud Run · 99.95%'
          : inputs.host === 'gke'
            ? 'GKE · 99.95% SLA'
            : 'Self-managed compute',
    ),
    identity: fact(
      'identity',
      null,
      idOpt === 'id-gke-wif'
        ? 'GKE Workload Identity'
        : idOpt === 'id-external-wif'
          ? 'Global WIF identity'
          : idOpt === 'id-agent-identity' || idOpt === 'id-agent-identity-secret'
            ? inputs.host === 'runtime'
              ? 'Per-agent SPIFFE ID'
              : 'Agent Identity'
            : 'Global IAM SA',
    ),
    'auth-manager': fact(
      'auth-manager',
      'No published SLA',
      scopes['auth-manager'].kind === 'multi-region' ? 'US / EU · No SLA' : 'Regional · No SLA',
    ),
    'secret-manager': fact(
      'secret-manager',
      '99.95% Secret SLA',
      secOpt === 'sec-secret-manager-global'
        ? 'Global · 99.95% SLA'
        : inputs.encryption === 'ekm'
          ? 'Regional · EKM keys'
          : inputs.encryption === 'cmek'
            ? 'Regional · CMEK keys'
            : 'Regional · 99.95% SLA',
    ),
    'hashicorp-vault': fact('hashicorp-vault', null, 'External BYO Vault'),
    'kms-ekm': fact(
      'kms-ekm',
      inputs.encryption === 'ekm' ? 'Separate EKM SLA' : '>=99.99% KMS SLA',
      inputs.encryption === 'ekm'
        ? 'External EKM keys'
        : scopes['kms-ekm'].kind === 'global'
          ? 'Global KMS (>=99.99%)'
          : multi
            ? '2 keyrings (>=99.99%)'
            : 'Regional KMS >=99.99%',
    ),
    sessions: fact(
      'sessions',
      'No published SLA',
      scopes.sessions.kind === 'multi-region'
        ? 'US / EU · No SLA'
        : scopes.sessions.kind === 'global'
          ? 'Global · No SLA'
          : 'Regional · No SLA',
    ),
    'memory-bank': fact(
      'memory-bank',
      'No published SLA',
      scopes['memory-bank'].kind === 'multi-region'
        ? 'US / EU · No SLA'
        : scopes['memory-bank'].kind === 'global'
          ? 'Global · No SLA'
          : 'Regional · No SLA',
    ),
    'spanner-dr': fact(
      'spanner-dr',
      scopes['spanner-dr'].kind === 'multi-region' ? '>=99.999% Multi-region' : '>=99.99% Regional',
      scopes['spanner-dr'].kind === 'multi-region'
        ? multiRegionJurisdiction === 'us'
          ? 'US · >=99.999% SLA'
          : 'EU · >=99.999% SLA'
        : 'Regional · >=99.99%',
    ),
    'rag-grounding': fact(
      'rag-grounding',
      inputs.ragMode === 'vertex-ai-search'
        ? '99.9% Search SLA'
        : inputs.ragMode === 'byo-vector'
          ? '99.99% AlloyDB HA'
          : inputs.ragMode === 'rag-engine'
            ? 'No published SLA'
            : null,
      inputs.ragMode === 'vertex-ai-search'
        ? scopes['rag-grounding'].kind === 'multi-region'
          ? 'US/EU · 99.9% SLA'
          : 'Global · 99.9% SLA'
        : inputs.ragMode === 'byo-vector'
          ? 'AlloyDB · 99.99% HA'
          : inputs.ragMode === 'rag-engine'
            ? 'Regional · No SLA'
            : inputs.ragMode === 'google-search'
              ? 'Global web search'
              : 'External Vector API',
    ),
    'tools-mcp': fact(
      'tools-mcp',
      null,
      scopes['tools-mcp'].kind === 'regional' ? 'Regional MCP tools' : 'Remote MCP tools',
    ),
    'dest:a2a': fact('dest:a2a', null, inputs.callers === 'ge' ? 'Peer A2A · Preview' : 'Peer A2A endpoints'),
    'dest:api': fact('dest:api', null, 'External REST APIs'),
    'dest:data': fact(
      'dest:data',
      scopes['dest:data'].kind === 'multi-region' ? 'GCS RTO=0 · BQ 0 HA' : 'Explicit BQ DR',
      scopes['dest:data'].kind === 'multi-region' ? 'GCS RTO=0 · BQ 0 HA' : 'Regional BQ · GCS DR',
    ),
    'sandbox-exec': fact(
      'sandbox-exec',
      'No published SLA',
      scopes['sandbox-exec'].kind === 'multi-region' ? 'US / EU · No SLA' : 'Regional · PSC egress',
    ),
    'gateway-out': fact(
      'gateway-out',
      gwOpt === 'gw-alb-armor-swp' ? '99.99% SWP SLA' : 'No published SLA',
      gwOpt === 'gw-alb-armor-swp' ? 'SWP VPC · 99.99% SLA' : 'Regional · No SLA',
    ),
    'access-uap': fact('access-uap', null, 'Global UAP · Preview'),
    catalog: fact(
      'catalog',
      null,
      scopes.catalog.kind === 'regional' ? 'Regional & Global MCP' : 'Global Registry',
    ),
    'model-endpoint': fact(
      'model-endpoint',
      inputs.modelMode === 'external-llm' || inputs.modelMode === 'model-garden-3p' ? null : '99.5% Gemini SLA',
      inputs.modelMode === 'gemini-pt'
        ? scopes['model-endpoint'].kind === 'multi-region'
          ? 'US/EU PT · 99.5%'
          : 'Regional PT · 99.5%'
        : inputs.modelMode === 'gemini-global'
          ? 'Global · 99.5% SLA'
          : inputs.modelMode === 'gemini-payg'
            ? inputs.dataResidency
              ? 'Resident · 99.5%'
              : 'Regional · 99.5%'
            : inputs.modelMode === 'model-garden-3p'
              ? inputs.dataResidency
                ? 'Partner · Resident'
                : 'Partner MaaS · Region'
              : 'External 3P Model API',
    ),
    'eval-engine': fact(
      'eval-engine',
      'No published SLA',
      inputs.evalMode === 'online-offline' ? 'Online · Async ~10m' : 'Offline CI/CD eval',
    ),
    'cloud-trace-log': fact(
      'cloud-trace-log',
      null,
      scopes['cloud-trace-log'].kind === 'regional' ? 'Regional log buckets' : 'Project Trace & Logs',
    ),
    'log-router-pubsub': fact('log-router-pubsub', null, 'Log Router -> Pub/Sub'),
    'external-siem': fact('external-siem', null, 'External 3P SIEM'),
  };
}

/**
 * Derives an accurate band-level scope tag solely from the active cards rendered inside that band.
 * Never labels a band 'Global' or 'Multi-region' when any regional card sits inside it.
 * @param {readonly ComponentId[]} cids
 * @param {Plan} plan
 * @returns {string}
 */
export function bandScopeTag(cids, plan) {
  const active = cids.filter((cid) => plan.activeComponents?.[cid]);
  if (!active.length) return 'Global';
  const kinds = new Set(active.map((cid) => plan.scopes[cid].kind));
  if (kinds.size === 1) {
    const only = [...kinds][0];
    if (only === 'global') return 'Global';
    if (only === 'multi-region') return plan.multiRegionJurisdiction === 'eu' ? 'EU multi-region' : 'US multi-region';
    if (only === 'regional') return 'Per region';
    return 'External';
  }
  if (kinds.size === 2 && kinds.has('global') && kinds.has('multi-region')) return 'Global & Multi-region';
  if (kinds.size === 2 && kinds.has('global') && kinds.has('regional')) return 'Global & Regional';
  return 'Mixed scope';
}

/**
 * Jurisdiction multi-region eligible for residency-scoped services (`'us'`, `'eu'`, or `null` outside US/EU or in UK/CH).
 * @param {string} region
 * @returns {'us' | 'eu' | null}
 */
export function jurisdictionFor(region) {
  if (region.startsWith('us-')) return 'us';
  if (region.startsWith('europe-') && region !== 'europe-west2' && region !== 'europe-west6') return 'eu';
  return null;
}

/**
 * Derives per-component location scope and standby replication requirements from verified Google Cloud constraints.
 * @param {Inputs} inputs
 * @param {Record<PartId, Decision>} decisions
 * @param {Record<import('./types.js').PillarId, PillarRecommendation>} pillars
 * @param {ResilienceProfile} resilience
 * @param {boolean} apigeeInPath
 * @param {boolean} apigeeExtProc
 * @param {'us' | 'eu' | null} multiRegionJurisdiction
 * @returns {Record<ComponentId, ComponentScope>}
 */
function computeScopes(inputs, decisions, pillars, resilience, apigeeInPath, apigeeExtProc, multiRegionJurisdiction) {
  const multi = resilience.multiRegionActive;
  const secondary = resilience.secondaryRegion;
  const regionLabel = multi && secondary ? `${inputs.region} + ${secondary}` : inputs.region;
  const mrCluster = multiRegionJurisdiction === 'us' ? 'us multi-region' : multiRegionJurisdiction === 'eu' ? 'eu multi-region' : null;
  const hasOwnKeys = inputs.encryption !== 'google-managed';

  const gwOpt = pillars.gateway.verdict === 'recommended' ? pillars.gateway.selectedOption.id : 'defer';
  const secOpt = pillars.secrets.verdict === 'recommended' ? pillars.secrets.selectedOption.id : 'defer';
  const guardOpt = pillars.guardrails.verdict === 'recommended' ? pillars.guardrails.selectedOption.id : 'defer';
  const memOpt = pillars.memory.verdict === 'recommended' ? pillars.memory.selectedOption.id : 'defer';
  const toolsOpt = pillars.tools.verdict === 'recommended' ? pillars.tools.selectedOption.id : 'defer';

  /** @param {string} locationLabel @param {ResilienceBasis} resilienceBasis @param {string} scopeReason @param {SourceId[]} sources @returns {ComponentScope} */
  const globalScope = (locationLabel, resilienceBasis, scopeReason, sources) => ({
    kind: 'global',
    locationLabel,
    needsStandbyCopy: false,
    resilienceBasis,
    scopeReason,
    sources,
    available: true,
  });
  /** @param {string} locationLabel @param {ResilienceBasis} resilienceBasis @param {string} scopeReason @param {SourceId[]} sources @returns {ComponentScope} */
  const mrScope = (locationLabel, resilienceBasis, scopeReason, sources) => ({
    kind: 'multi-region',
    locationLabel,
    needsStandbyCopy: false,
    resilienceBasis,
    scopeReason,
    sources,
    available: true,
  });
  /** @param {string} scopeReason @param {SourceId[]} sources @param {ResilienceBasis} [resilienceBasis] @returns {ComponentScope} */
  const regScope = (scopeReason, sources, resilienceBasis = 'regional-convention') => ({
    kind: 'regional',
    locationLabel: regionLabel,
    needsStandbyCopy: multi,
    resilienceBasis,
    scopeReason,
    sources,
    available: true,
  });
  /** @param {string} scopeReason @param {SourceId[]} sources @returns {ComponentScope} */
  const extScope = (scopeReason, sources) => ({
    kind: 'external',
    locationLabel: 'External',
    needsStandbyCopy: false,
    resilienceBasis: 'external',
    scopeReason,
    sources,
    available: true,
  });

  const modelArmorMultiRegion =
    (guardOpt === 'guard-direct-armor' || (guardOpt === 'guard-apigee-armor' && !decisions.gatewayOut.included)) &&
    !inputs.dataResidency &&
    !hasOwnKeys &&
    Boolean(mrCluster);

  const authMgrRegLock = inputs.dataResidency || !mrCluster || (decisions.registry.included && inputs.mcpServers > 0);

  const hasRegionalEncrypted =
    hasOwnKeys &&
    (inputs.host === 'runtime' ||
      inputs.host === 'cloudrun' ||
      inputs.host === 'gke' ||
      secOpt === 'sec-secret-manager-regional' ||
      inputs.ragMode === 'rag-engine' ||
      inputs.ragMode === 'byo-vector' ||
      apigeeExtProc ||
      (inputs.sandbox && inputs.vpcsc));

  const computeIsRegional =
    inputs.host === 'cloudrun' ||
    inputs.host === 'gke' ||
    (inputs.host === 'runtime' && (hasOwnKeys || inputs.dataResidency || inputs.criticality === 'tier1' || !mrCluster || multi));

  const armAvailable = regionList('A-REG-ARM').regions.includes(inputs.region);
  const memExcluded = regionList('A-REG-MEM').regions.includes(inputs.region);
  const ragUnsupported = regionList('A-REG-RAG').regions.includes(inputs.region);
  const ragGaRegion = ['us-central1', 'us-east4', 'europe-west3', 'europe-west4'].includes(inputs.region);
  const ragAvailable = inputs.ragMode !== 'rag-engine' || (!ragUnsupported && (ragGaRegion || inputs.allowPreview));

  /** @type {Record<ComponentId, ComponentScope>} */
  const scopes = {
    caller:
      inputs.callers === 'ge'
        ? mrCluster
          ? mrScope(
              `Global / ${mrCluster}`,
              'native-sla',
              'Gemini Enterprise apps support global, us, and eu locations matching us- or europe- Runtime regions (SLA excludes Runtime calls).',
              ['ge-location-match', 'ha-ge-sla-rt-exclusion'],
            )
          : globalScope(
              'Global',
              'native-sla',
              'Gemini Enterprise global apps target any supported Agent Runtime region (SLA excludes Agent Runtime calls).',
              ['ge-location-match', 'ha-ge-sla-rt-exclusion'],
            )
        : globalScope('Global', 'native-sla', 'Callers enter globally at the edge load balancer or API front door.', []),

    'idp-byo': extScope(
      'Workload and Workforce Identity Federation pools live globally in Google Cloud IAM, while external Okta or Entra ID uptime is customer-managed.',
      ['byo-idp-workforce', 'byo-idp-workforce-vs-workload'],
    ),

    'cloud-armor': globalScope(
      'Global Edge',
      'native-sla',
      'Globally scoped Google Cloud Armor policies run at network edge PoPs with >=99.99% Service Level Agreement (SLA).',
      ['alt-gw-cloud-armor', 'ha-armor-sla'],
    ),

    'global-alb': globalScope(
      'Global Anycast',
      'native-sla',
      'Global External Application Load Balancer distributes Anycast traffic across regional backends with >=99.99% SLA.',
      ['ha-alb-serverless-neg', 'ha-lb-sla'],
    ),

    'gke-mcg': globalScope(
      'Global Fleet',
      'native-sla',
      'GKE Multi-cluster Gateway routes global load-balanced traffic across regional Fleet clusters with >=99.99% load-balancer SLA.',
      ['ha-gke-mc-gateway', 'ha-lb-sla'],
    ),

    'apigee-edge': apigeeExtProc
      ? regScope(
          'Apigee extension processor attaches to a same-region outbound Agent Gateway and deploys per gateway region (no published cross-region RPO/RTO).',
          ['alt-gw-apigee-extproc', 'gw-same-region', 'apigee-extproc-no-forward'],
        )
      : regScope(
          multi
            ? inputs.encryption === 'ekm'
              ? 'Multi-region Apigee deploys across 2+ regions behind external load balancing (>=99.9% Enterprise/Plus/PAYG SLA; Cloud EKM does not qualify for >=99.99%, which requires dual/multi/global Cloud KMS).'
              : inputs.encryption === 'cmek' && !hasRegionalEncrypted
                ? 'Multi-region Apigee across 2+ regions with a dual, multi-region, or global Cloud KMS key achieves >=99.99% SLA on Enterprise, Enterprise Plus, or PAYG (Standard >=99%).'
                : inputs.encryption === 'cmek'
                  ? 'Multi-region Apigee deploys across 2+ regions behind external load balancing (>=99.9% SLA with regional KMS keys; >=99.99% on Enterprise/Plus/PAYG requires a dual, multi-region, or global Cloud KMS key).'
                  : 'Multi-region Apigee deploys across 2+ regions behind external load balancing (>=99.9% default SLA; >=99.99% requires Enterprise/Plus/PAYG with 2+ regions and dual/multi/global Cloud KMS).'
            : 'Apigee deploys in one region (>=99.9% Enterprise/Plus/PAYG SLA; Standard >=99%).',
          ['apigee-xlb-auto-failover', 'ha-apigee-sla'],
          multi ? 'native-sla' : 'regional-convention',
        ),

    'cloudrun-facade': regScope(
      'Cloud Run routing facades deploy per region behind Global Application Load Balancer outlier detection (99.95% regional SLA).',
      ['ha-run-sla', 'ha-run-failover-health', 'ha-alb-serverless-outlier', 'c-facade-downstream-health'],
    ),

    'gateway-in': regScope(
      'Ingress Agent Gateway is regional only and must share a region with the agent (no published SLA or cross-region DR).',
      ['gw-same-region', 'ha-vertex-sla-covered', 'c-rt-no-dr-docs'],
    ),

    'gateway-out':
      gwOpt === 'gw-alb-armor-swp'
        ? regScope(
            'Secure Web Proxy runs as a regional VPC Envoy pool with 99.99% regional SLA; deploy in both regions for failover.',
            ['alt-gw-swp-egress', 'ha-swp-sla'],
          )
        : regScope(
            'Outbound Agent Gateway is regional only and binds to regional agents (no published SLA or cross-region failover).',
            ['gw-same-region', 'ha-vertex-sla-covered', 'c-rt-no-dr-docs'],
          ),

    'access-uap': globalScope(
      'Global IAM',
      'multi-region-no-sla',
      'IAM Unified Access Policies live in the global control plane and bind to regional gateways (Preview).',
      ['uap-links-identity', 'uap-status-feature-preview'],
    ),

    'model-armor': modelArmorMultiRegion
      ? mrScope(
          /** @type {string} */ (mrCluster),
          'multi-region-no-sla',
          'Standalone Model Armor templates support us and eu multi-regions when detached from gateways, CMEK/EKM, and single-region residency (docs state no SLA).',
          ['ha-ma-multiregions', 'arm-no-global-ops', 'ha-vertex-sla-covered'],
        )
      : !armAvailable && guardOpt === 'guard-apigee-armor' && !inputs.dataResidency
        ? {
            kind: 'regional',
            locationLabel: 'Supported region / us or eu',
            needsStandbyCopy: false,
            resilienceBasis: 'regional-convention',
            scopeReason: `Model Armor is not offered in ${inputs.region}; Apigee routes screening to a supported region or us/eu multi-region (docs state no SLA).`,
            sources: ['arm-regions', 'ha-ma-multiregions', 'ha-vertex-sla-covered'],
            available: true,
          }
        : regScope(
            guardOpt === 'guard-gw-armor' || guardOpt === 'guard-gw-armor-sgp'
              ? 'Gateway-attached Model Armor requires a template in the exact same region as the gateway (docs state no published SLA).'
              : 'Regional Model Armor templates enforce single-region residency or CMEK isolation (global endpoint is unsupported; docs state no SLA).',
            ['arm-same-region', 'arm-no-global-ops', 'arm-location-immutable'],
          ),

    'semantic-gov': regScope(
      'Semantic governance attaches per regional gateway while ML policy evaluation runs within the parent us/eu multi-region (Preview).',
      ['gov-regions', 'gov-ml-processing', 'gov-preview'],
    ),

    compute:
      inputs.host === 'other'
        ? extScope('Compute outside Google Cloud relies on customer-managed multi-region failover and SLAs.', ['c-blueprint-rpo-rto'])
        : inputs.host === 'cloudrun'
          ? regScope(
              'Cloud Run deploys per region with 99.95% regional SLA and uses Global External Application Load Balancer failover.',
              ['ha-run-sla', 'ha-run-multiregion-purpose', 'ha-run-multiregion-scaling'],
              multi ? 'native-sla' : 'regional-convention',
            )
          : inputs.host === 'gke'
            ? regScope(
                'GKE regional clusters provide 99.95% control-plane SLA and span regions via Multi-cluster Gateway.',
                ['ha-gke-sla', 'ha-gke-mc-gateway'],
                multi ? 'native-sla' : 'regional-convention',
              )
            : regScope(
                hasOwnKeys
                  ? 'Customer-Managed Encryption Keys (CMEK) lock Agent Runtime to single-region endpoints with paired standby instances (no published SLA or DR).'
                  : 'Agent Runtime has no published SLA or automatic cross-region failover; dual-region HA pairs regional runtimes (us/eu endpoints also lack published SLA).',
                hasOwnKeys ? ['rt-cmek-single-region', 'ha-vertex-sla-covered', 'c-rt-no-dr-docs'] : ['ha-rt-multiregion-endpoints', 'ha-vertex-sla-covered', 'c-rt-no-dr-docs'],
              ),

    identity:
      inputs.host === 'other'
        ? globalScope('Global IAM (WIF)', 'native-sla', 'External Workload Identity Federation pools live globally in Google Cloud IAM.', ['alt-id-wif-external'])
        : inputs.host === 'runtime'
          ? computeIsRegional
            ? regScope(
                'Project-wide principalSet IAM bindings are global, while each regional Agent Runtime instance gets a per-region SPIFFE identity.',
                ['id-cmd-principalset-project', 'id-principalset', 'id-multiregion-ga'],
              )
            : mrScope(
                mrCluster ?? 'Global IAM',
                'native-sla',
                'Agent Identity and project-wide principalSet bindings span us/eu multi-regions (GA).',
                ['id-multiregion-ga', 'id-cmd-principalset-project'],
              )
          : globalScope(
              'Global IAM (Service Account)',
              'native-sla',
              'Dedicated per-agent Google Cloud IAM service accounts are global project resources shared across regions.',
              ['alt-id-run-service-identity', 'id-own-id'],
            ),

    'auth-manager': authMgrRegLock
      ? regScope(
          `${decisions.auth.availability.stage === 'preview' ? `Preview in ${inputs.region}. ` : ''}Auth Manager auth providers must match the regional location of coupled Agent Registry clients and custom MCP servers (or residency outside US/EU; no SLA).`,
          ['am-same-region', 'am-no-global', 'am-status-preview'],
        )
      : mrScope(
          /** @type {string} */ (mrCluster),
          'multi-region-no-sla',
          decisions.auth.availability.stage === 'preview'
            ? `Agent Identity Auth Manager is Preview in ${inputs.region} and supports us/eu multi-regions (no published SLA).`
            : 'Agent Identity Auth Manager spans us and eu multi-regions (location list marks GA; MCP 3LO doc notes Preview; no published SLA).',
          ['id-multiregion-ga', 'am-no-global', 'am-status-preview'],
        ),

    'secret-manager':
      secOpt === 'sec-secret-manager-global'
        ? globalScope(
            'Global (Auto-replicated)',
            'native-sla',
            'Global Secret Manager replicates secret versions automatically worldwide with 99.95% SLA and no standby setup required.',
            ['kms-secret-replication', 'ha-secret-sla'],
          )
        : regScope(
            'Regional Secret Manager keeps payloads strictly inside each deployment region with 99.95% SLA and requires matching regional secrets.',
            ['kms-secret-regional', 'ha-secret-sla'],
          ),

    'hashicorp-vault': extScope('Customer-operated HashiCorp Vault clusters and cross-region replication are managed outside Google Cloud.', ['c-byo-hcv']),

    'kms-ekm': !hasOwnKeys
      ? globalScope('Google-managed', 'native-sla', 'Google-managed default encryption manages key lifecycles automatically.', ['kms-overview'])
      : inputs.encryption === 'cmek' && secOpt === 'sec-secret-manager-global'
        ? hasRegionalEncrypted
          ? regScope(
              'Regional encrypted resources require matching regional Cloud KMS keyrings in both regions, while Global Secret Manager automatic replication requires a global Cloud KMS key (>=99.99% KMS SLA).',
              ['kms-secret-cmek-global', 'kms-exact-same-location', 'kms-sla'],
            )
          : globalScope(
              'Global KMS',
              'native-sla',
              'Global Secret Manager automatic replication requires a Customer-Managed Encryption Key (CMEK) in the global Cloud KMS location (>=99.99% KMS SLA).',
              ['kms-secret-cmek-global', 'kms-exact-same-location', 'kms-sla'],
            )
        : hasRegionalEncrypted
          ? regScope(
              inputs.encryption === 'ekm'
                ? 'Cloud EKM keys must match each deployment region of encrypted regional resources (separate Cloud EKM SLA; unsupported in global).'
                : 'Cloud KMS keys must match the exact location of encrypted regional resources (>=99.99% KMS SLA); create keyrings in both regions.',
              ['kms-exact-same-location', 'kms-sla', ...(inputs.encryption === 'ekm' ? /** @type {SourceId[]} */ (['kms-ekm-sla-caveat']) : [])],
            )
          : mrScope(
              mrCluster ?? 'Global KMS',
              'native-sla',
              'Multi-region Cloud KMS keys encrypt us/eu multi-region resources such as multi-region Apigee or standalone Memory Bank (>=99.99% KMS SLA).',
              ['kms-exact-same-location', 'kms-sla'],
            ),

    sessions:
      memOpt === 'mem-external-spanner'
        ? regScope('Replaced by external Cloud Spanner and Firestore multi-region persistence for Tier 1 Disaster Recovery (DR).', ['c-rt-no-dr-docs'])
        : inputs.host === 'runtime' && (hasOwnKeys || inputs.dataResidency || !mrCluster)
          ? regScope(
              'Embedded Agent Runtime Sessions are pinned regionally by CMEK or residency and have no published SLA or automatic cross-region failover.',
              ['rt-cmek-single-region', 'c-rt-no-dr-docs'],
            )
          : mrCluster && !hasOwnKeys && !inputs.dataResidency
            ? mrScope(
                mrCluster,
                'multi-region-no-sla',
                'Agent Platform Sessions support us/eu multi-region endpoints without CMEK, though docs state no SLA or cross-region failover.',
                ['ha-rt-multiregion-endpoints', 'c-rt-no-dr-docs'],
              )
            : !inputs.dataResidency && !hasOwnKeys && inputs.host !== 'runtime'
              ? globalScope(
                  'Global',
                  'multi-region-no-sla',
                  'Standalone Sessions support global endpoints when CMEK and residency are disabled (docs state no published SLA).',
                  ['ha-rt-multiregion-endpoints', 'c-rt-no-dr-docs'],
                )
              : regScope('Sessions use regional endpoints outside US/EU or under residency/CMEK (no published SLA).', ['ses-cmek-deployed-single-region', 'c-rt-no-dr-docs']),

    'memory-bank':
      inputs.host === 'runtime' && (hasOwnKeys || inputs.dataResidency)
        ? regScope(
            'Embedded Memory Bank follows regional Agent Runtime endpoints under CMEK or residency (no published SLA or cross-region DR).',
            ['rt-cmek-single-region', 'c-rt-no-dr-docs'],
          )
        : mrCluster && !inputs.dataResidency && (!hasOwnKeys || inputs.host !== 'runtime')
          ? mrScope(
              mrCluster,
              'multi-region-no-sla',
              'Memory Bank supports shared us/eu multi-region pairing without single-region residency or Runtime CMEK (docs state no published SLA).',
              ['mem-multiregion-pair', 'c-rt-no-dr-docs'],
            )
          : !inputs.dataResidency && !hasOwnKeys && inputs.host !== 'runtime'
            ? globalScope(
                'Global',
                'multi-region-no-sla',
                'Standalone Memory Bank supports global endpoints without CMEK or residency (no published SLA).',
                ['ha-rt-multiregion-endpoints', 'c-rt-no-dr-docs'],
              )
            : regScope(
                'Memory Bank runs regionally outside US/EU while memory generation calls global Gemini unless in US/EU (no published SLA).',
                ['mem-ml-processing-global', 'mem-gen-endpoint-global', 'c-rt-no-dr-docs'],
              ),

    'spanner-dr': (() => {
      const cfg = stateStoreConfigsFor(inputs.region, inputs.dataResidency);
      if (cfg.covered && cfg.firestoreConfig && cfg.spannerConfigs && cfg.label && multiRegionJurisdiction) {
        const resSuffix = cfg.residencyNote ? ` ${cfg.residencyNote}` : '';
        return {
          ...mrScope(
            cfg.label,
            'native-sla',
            `Cloud Spanner (${cfg.spannerConfigs}) and Firestore (${cfg.firestoreConfig}) ${multiRegionJurisdiction.toUpperCase()} multi-region configurations provide >=99.999% SLA.${resSuffix}`,
            cfg.sources,
          ),
          firestoreConfig: cfg.firestoreConfig,
          spannerConfigs: cfg.spannerConfigs,
          residencyNote: cfg.residencyNote,
        };
      }
      return {
        ...regScope(
          'This region pair uses regional Cloud Spanner and Firestore with standby replication (>=99.99% regional SLA, excluding Stockholm >=99.95%; >=99.999% requires an in-jurisdiction multi-region config).',
          cfg.sources,
        ),
        firestoreConfig: null,
        spannerConfigs: null,
        residencyNote: null,
      };
    })(),

    'rag-grounding':
      inputs.ragMode === 'vertex-ai-search'
        ? inputs.dataResidency && mrCluster
          ? mrScope(
              mrCluster,
              'native-sla',
              'Agent Search us/eu multi-region data stores keep data at rest and ML processing inside jurisdiction (99.9% API SLA; no single-region option).',
              ['rag-search-locations', 'rag-search-sla'],
            )
          : globalScope(
              'Global (or us/eu)',
              'native-sla',
              'Agent Search operates in global (recommended for latency) or us/eu multi-regions with 99.9% API SLA and has no single-region standby.',
              ['rag-search-locations', 'rag-search-sla'],
            )
        : inputs.ragMode === 'google-search'
          ? globalScope('Global Web Search', 'native-sla', 'Grounding with Google Search is a stateless global web grounding API.', ['rag-search-google-grounding'])
          : inputs.ragMode === 'byo-vector-external'
            ? extScope('External vector stores manage cross-region replication outside Google Cloud.', ['c-ext-vector-egress'])
            : inputs.ragMode === 'rag-engine'
              ? regScope(
                  'Vertex AI RAG Engine corpora run per single region with no published SLA or automatic cross-region corpus replication.',
                  ['rag-supported-regions-list', 'ha-vertex-sla-covered'],
                )
              : regScope(
                  'AlloyDB clusters are regional (99.99% HA) and require secondary clusters in another region for DR (auto-failover is Preview).',
                  ['ha-alloydb-sla', 'alloydb-cross-region-secondary'],
                ),

    'tools-mcp':
      apigeeInPath
        ? regScope(
            'Custom tool servers behind Apigee deploy in regional or multi-region backends, while Google remote MCP servers register only in global.',
            ['reg-google-mcp-global-only', 'apigee-mcp-discovery-proxy'],
          )
        : regScope(
            'Custom MCP tool servers deploy per host region behind gateways, while Google-managed remote MCP servers register only in global.',
            ['reg-google-mcp-global-only', 'mcp-purpose'],
          ),

    'dest:a2a': regScope(
      'Peer Agent-to-Agent (A2A) endpoints deploy in their own host regions and require matching regional/multi-region URLs (Preview on GE).',
      ['a2a-purpose', 'rt-fw-a2a-preview'],
    ),

    'dest:api': extScope(
      'External REST and SaaS endpoints sit outside Google Cloud and require egress allowlists in each active region.',
      ['gw-outbound', 'gw-egress-default-deny'],
    ),

    'sandbox-exec':
      inputs.vpcsc || inputs.dataResidency || hasOwnKeys || !mrCluster
        ? regScope(
            'Agent Sandbox with VPC-SC Private Service Connect interfaces, CMEK, or residency binds to regional network attachments per region.',
            ['sb-cmd-network-attachment', 'sb-egress-via-psc'],
          )
        : mrScope(
            mrCluster,
            'multi-region-no-sla',
            'Code Execution sandboxes without VPC-SC network attachments support us/eu multi-region endpoints (no published SLA or cross-region migration).',
            ['ha-rt-multiregion-endpoints', 'c-rt-no-dr-docs'],
          ),

    catalog:
      inputs.dataResidency || (decisions.auth.included && inputs.mcpServers > 0) || !mrCluster
        ? regScope(
            'Regional Agent Registry clients and gateways do not aggregate across multi-regions; Google remote MCP servers still register in global.',
            ['reg-no-cross-scope-aggregation', 'reg-google-mcp-global-only', 'am-same-region'],
          )
        : globalScope(
            'Global / Multi-region',
            'multi-region-no-sla',
            'Google remote MCP servers register only in global, while regional gateways query matching registry bindings without cross-scope aggregation.',
            ['reg-google-mcp-global-only', 'reg-no-cross-scope-aggregation', 'reg-iap-same-location'],
          ),

    'model-endpoint':
      inputs.modelMode === 'external-llm'
        ? extScope('External model APIs run outside Google Cloud and depend on vendor availability.', ['gw-llm-access'])
        : inputs.modelMode === 'gemini-global'
          ? globalScope(
              'Global Endpoint',
              'native-sla',
              'Gemini Global Endpoint routes across Google Cloud regions worldwide with 99.5% SLA (95% for models designated for shorter availability) and no data residency guarantee.',
              ['mod-global-availability', 'mod-global-no-residency', 'ha-gemini-inference-sla'],
            )
          : inputs.modelMode === 'gemini-pt' && multi && !inputs.dataResidency && !inputs.vpcsc && mrCluster
            ? mrScope(
                mrCluster,
                'native-sla',
                'A single us or eu Provisioned Throughput commitment eliminates regional siloes across failover regions (99.5% Gemini SLA; 95% for shorter-availability models; disallows PGA).',
                ['mod-pt-multiregion', 'mod-multiregion-psc', 'ha-gemini-inference-sla'],
              )
            : regScope(
                inputs.modelMode === 'gemini-pt'
                  ? 'Regional Provisioned Throughput reserves dedicated capacity per region under single-region, data residency, VPC-SC, or non-US/EU boundaries (99.5% Gemini SLA; 95% for shorter-availability models).'
                  : inputs.modelMode === 'model-garden-3p'
                    ? 'Model Garden partner Model as a Service (MaaS) endpoints run in your chosen Google Cloud region (Managed Partner Endpoint).'
                    : 'Gemini Pay-as-you-go routes inference to your chosen regional Vertex AI endpoint (99.5% Gemini SLA; 95% for shorter-availability models; locational ML processing within jurisdiction).',
                inputs.modelMode === 'model-garden-3p'
                  ? ['mod-claude-maas', 'loc-residency']
                  : ['ha-gemini-inference-sla', 'loc-residency'],
              ),

    'dest:data':
      mrCluster && !inputs.dataResidency
        ? mrScope(
            `${mrCluster} (GCS RTO=0 / BQ no HA)`,
            'multi-region-no-sla',
            'Cloud Storage multi-region buckets provide RTO=0 automated failover, whereas BigQuery US/EU multi-region gives zero regional-outage HA.',
            ['gcs-multiregion-rto0', 'bq-multiregion-no-ha'],
          )
        : regScope(
            'Regional BigQuery datasets and single-region Cloud Storage buckets require explicit cross-region replication for DR (Cloud Storage dual/multi-region provides RTO=0).',
            ['bq-multiregion-no-ha', 'gcs-multiregion-rto0'],
          ),

    'eval-engine':
      inputs.evalMode === 'online-offline'
        ? regScope(
            'Vertex AI Online Monitors are regional resources configured per project and region (no published evaluation SLA).',
            ['eval-online-regional-resource', 'ha-vertex-sla-covered'],
          )
        : globalScope(
            'CI/CD / Offline',
            'multi-region-no-sla',
            'Offline Vertex AI and open-source CI/CD evaluations run per release outside live request paths.',
            ['eval-offline-what', 'c-eval-oss'],
          ),

    'cloud-trace-log':
      inputs.dataResidency || hasOwnKeys
        ? regScope(
            'Regional Cloud Logging buckets provide zonal redundancy within each region and need buckets in both regions for residency or CMEK.',
            ['log-global-no-resiliency', 'obs-ga'],
          )
        : globalScope(
            'Global Project (_Default)',
            'native-sla',
            'Cloud Trace is project-wide; global Cloud Logging buckets offer no added cross-region outage resiliency.',
            ['log-global-no-resiliency', 'obs-ga'],
          ),

    'log-router-pubsub': globalScope(
      inputs.dataResidency ? 'Global / Message Storage Policy' : 'Global Pub/Sub',
      'native-sla',
      'Log Router and Pub/Sub endpoints run globally unless messageStoragePolicy restricts regions (Dataflow SIEM pipelines run regionally).',
      ['pubsub-residency-locational', 'byo-siem-log-router'],
    ),

    'external-siem': extScope(
      'External Datadog, Splunk, and SecOps endpoints manage their own SaaS or customer high availability.',
      ['byo-siem-splunk', 'byo-siem-datadog', 'byo-siem-secops'],
    ),
  };

  /**
   * @param {ComponentId} cid
   * @param {boolean} ok
   * @param {string} reason
   * @param {string} [overrideLocationLabel]
   */
  const block = (cid, ok, reason, overrideLocationLabel) => {
    if (ok) return;
    scopes[cid] = {
      ...scopes[cid],
      available: false,
      needsStandbyCopy: false,
      ...(overrideLocationLabel ? { locationLabel: overrideLocationLabel } : {}),
      unavailableReason: reason,
    };
  };

  const regionGateLabel = (/** @type {Availability} */ av) =>
    av.blocked === 'region' ? `Unavailable in ${inputs.region}` : undefined;

  if (inputs.callers === 'ge' && inputs.framework === 'adk' && inputs.host !== 'runtime') {
    block('caller', false, 'Gemini Enterprise takes ADK agents only from Agent Runtime (other hosts require A2A Preview).', 'Unsupported host');
  }
  block(
    'gateway-in',
    !decisions.gatewayIn.availability.blocked,
    decisions.gatewayIn.availability.text,
    regionGateLabel(decisions.gatewayIn.availability),
  );
  if (gwOpt === 'gw-alb-armor-swp') {
    block('gateway-out', pillars.gateway.selectedOption.available, pillars.gateway.selectedOption.unavailableReason ?? 'ALB + SWP requires Cloud Run or GKE.');
  } else {
    block(
      'gateway-out',
      !decisions.gatewayOut.availability.blocked,
      decisions.gatewayOut.availability.text,
      regionGateLabel(decisions.gatewayOut.availability),
    );
  }
  block('access-uap', !decisions.access.availability.blocked, decisions.access.availability.text);
  if (apigeeExtProc && (inputs.host !== 'runtime' || Boolean(decisions.gatewayOut.availability.blocked))) {
    block(
      'apigee-edge',
      false,
      'Apigee Extension Processor requires Managed Agent Gateway on Agent Runtime in an available region.',
      regionGateLabel(decisions.gatewayOut.availability),
    );
  }
  const armorPartBlocked = (guardOpt === 'guard-gw-armor' || guardOpt === 'guard-gw-armor-sgp') && Boolean(decisions.armor.availability.blocked);
  const armorUnavailableHere = (!armAvailable && (inputs.dataResidency || guardOpt !== 'guard-apigee-armor')) || armorPartBlocked;
  if (armorUnavailableHere) {
    block(
      'model-armor',
      false,
      !armAvailable
        ? `Model Armor is not offered in ${inputs.region}.${guardOpt === 'guard-apigee-armor' ? ' Single-region data residency blocks routing screening to another region.' : ''}`
        : decisions.armor.availability.text,
      !armAvailable ? `Unavailable in ${inputs.region}` : regionGateLabel(decisions.armor.availability),
    );
  }
  block(
    'semantic-gov',
    !decisions.governance.availability.blocked && (guardOpt !== 'guard-gw-armor-sgp' || pillars.guardrails.selectedOption.available),
    decisions.governance.availability.blocked
      ? decisions.governance.availability.text
      : pillars.guardrails.selectedOption.unavailableReason ?? 'Semantic governance is unavailable.',
    regionGateLabel(decisions.governance.availability),
  );
  const idOptId = pillars.identity.selectedOption.id;
  if (idOptId === 'id-agent-identity' || idOptId === 'id-agent-identity-secret') {
    block(
      'identity',
      !decisions.identity.availability.blocked && pillars.identity.selectedOption.available,
      decisions.identity.availability.blocked
        ? decisions.identity.availability.text
        : pillars.identity.selectedOption.unavailableReason ?? 'Agent Identity is unavailable.',
      regionGateLabel(decisions.identity.availability),
    );
  }
  block(
    'auth-manager',
    !decisions.auth.availability.blocked && (secOpt !== 'sec-auth-manager' || pillars.secrets.selectedOption.available),
    decisions.auth.availability.blocked
      ? decisions.auth.availability.text
      : pillars.secrets.selectedOption.unavailableReason ?? 'Auth Manager is unavailable.',
    regionGateLabel(decisions.auth.availability),
  );
  if (inputs.encryption === 'ekm') {
    block(
      'hashicorp-vault',
      false,
      'HashiCorp Vault is not listed as a supported Cloud External Key Manager (EKM) partner (Fortanix, Futurex, Thales only).',
    );
  }
  if (memExcluded) {
    block('memory-bank', false, `Memory Bank is not available in ${inputs.region}.`, `Unavailable in ${inputs.region}`);
  }
  if (!ragAvailable) {
    const ragOpt = pillars.tools.options.find((o) => o.id === 'tools-rag-grounding');
    block(
      'rag-grounding',
      false,
      ragOpt?.unavailableReason ?? `Vertex AI RAG Engine is unavailable in ${inputs.region}.`,
      ragUnsupported ? `Unavailable in ${inputs.region}` : `Preview in ${inputs.region}`,
    );
  }
  block(
    'model-endpoint',
    pillars.model.selectedOption.available,
    pillars.model.selectedOption.unavailableReason ?? 'Global model endpoint is disallowed under residency, VPC-SC, or regulated sensitivity.',
  );
  block(
    'eval-engine',
    pillars.eval.selectedOption.available,
    pillars.eval.selectedOption.unavailableReason ?? 'Selected evaluation option is unavailable for this host or framework.',
  );
  block('catalog', !decisions.registry.availability.blocked, decisions.registry.availability.text);
  block('cloud-trace-log', !decisions.telemetry.availability.blocked, decisions.telemetry.availability.text);

  return scopes;
}

const inSentence = (/** @type {PartId} */ part) => PART_IN_SENTENCE[part];
const startOfSentence = (/** @type {PartId} */ part) => capitalize(PART_IN_SENTENCE[part]);
const isSensitive = (/** @type {Inputs} */ inputs) => inputs.sensitivity === 'personal' || inputs.sensitivity === 'regulated';

/**
 * Tool servers + other agents + outside APIs + an outside model.
 * @param {Inputs} inputs
 */
export function destinationCount(inputs) {
  return (
    inputs.mcpServers +
    inputs.otherAgents +
    inputs.apis +
    (inputs.modelMode === 'external-llm' ? 1 : 0) +
    (inputs.ragMode === 'byo-vector-external' ? 1 : 0)
  );
}

/**
 * What screening on a gateway can read of this agent's traffic (ARM-2, ARM-3).
 * @param {Inputs} inputs
 * @returns {Screenable}
 */
export function screenableFor(inputs) {
  const s = {
    in: (inputs.callers === 'app' || inputs.callers === 'agents') && inputs.framework === 'adk' && inputs.host === 'runtime',
    mcp: inputs.mcpServers > 0,
    a2a: inputs.otherAgents > 0,
    model: inputs.modelMode === 'external-llm',
  };
  return { ...s, any: s.in || s.mcp || s.a2a || s.model };
}

/** @param {SourceId[][]} lists */
function union(...lists) {
  return [...new Set(lists.flat())];
}

/**
 * @typedef {Object} HostCell
 * @property {Stage} [stage]
 * @property {SourceId[]} sources
 * @property {string} [tail]
 * @property {string} [silent]
 * @property {SourceId[]} [disagrees]
 */

/** @type {Record<Exclude<PartId, 'access'>, Record<Host, HostCell>>} */
const HOST_TABLE = {
  identity: {
    runtime: { stage: 'ga', sources: ['id-ga', 'id-status-ga'], disagrees: ['id-status-preview-label'] },
    cloudrun: { stage: 'unstated', sources: ['id-hosts-list', 'id-cloud-run-flag'] },
    gke: { stage: 'unstated', sources: ['id-hosts-list', 'id-gke-annotation'] },
    other: { stage: 'limited', sources: ['id-cross-cloud'] },
  },
  gatewayOut: {
    runtime: { stage: 'ga', sources: ['gw-ga', 'gwh-runtime-both'] },
    cloudrun: { stage: 'limited', sources: ['gwh-run-egress-limited', 'gwh-run-own-infra'], tail: 'you run the proxy' },
    gke: { stage: 'preview', sources: ['gwh-gke-preview', 'gwh-gke-swp-required'], tail: 'you run the proxy' },
    other: { stage: 'limited', sources: ['gwh-xc-limited', 'gwh-xc-you-run'], tail: 'you run the gateways' },
  },
  gatewayIn: {
    runtime: { stage: 'ga', sources: ['gw-ga', 'gw-ingress-methods'] },
    cloudrun: { stage: 'preview', sources: ['gwh-run-ingress-preview'] },
    gke: { stage: 'preview', sources: ['gwh-gke-regional-lb-only'] },
    other: { sources: ['gwh-xc-outbound'], silent: 'It describes only outbound traffic there.' },
  },
  registry: {
    runtime: { stage: 'ga', sources: ['reg-ga', 'reg-auto-runtime'], tail: 'the agent is listed automatically' },
    cloudrun: { stage: 'ga', sources: ['reg-ga', 'reg-auto-optin'], tail: 'the agent is listed only with a deploy flag' },
    gke: { stage: 'ga', sources: ['reg-ga', 'reg-auto-optin'], tail: 'the agent is listed only with a label' },
    other: { stage: 'ga', sources: ['reg-ga', 'reg-manual-when'], tail: 'the agent is listed by hand' },
  },
  armor: {
    runtime: { stage: 'ga', sources: ['arm-gw-ga'], tail: 'attached to a gateway' },
    cloudrun: { stage: 'limited', sources: ['arm-host-cloud-run'] },
    gke: { stage: 'preview', sources: ['arm-host-gke'] },
    other: { stage: 'limited', sources: ['arm-host-cross-cloud'] },
  },
  governance: {
    runtime: { stage: 'preview', sources: ['gov-preview'] },
    cloudrun: { sources: ['gov-needs-both'] },
    gke: { sources: ['gov-needs-both'] },
    other: { sources: ['gov-needs-both'] },
  },
  auth: {
    runtime: { stage: 'ga', sources: ['id-regions', 'am-what'], disagrees: ['am-status-preview', 'am-api-preview'] },
    cloudrun: { sources: ['am-status-preview'] },
    gke: { sources: ['am-status-preview'] },
    other: { sources: ['am-status-preview'] },
  },
  telemetry: {
    runtime: { stage: 'ga', sources: ['obs-ga'] },
    cloudrun: { stage: 'unstated', sources: ['obs-adk-builtin-otel'], silent: 'Set-up specific to this host is not in the documentation.' },
    gke: { stage: 'unstated', sources: ['obs-adk-builtin-otel'], silent: 'Set-up specific to this host is not in the documentation.' },
    other: { stage: 'limited', sources: ['obs-cross-cloud-limited-preview'], tail: 'it has a separate set-up' },
  },
};

const isPreview = (/** @type {Stage} */ stage) => stage === 'preview' || stage === 'limited';

/**
 * @param {Exclude<PartId, 'access'>} part
 * @param {Inputs} inputs
 */
function regionBlock(part, inputs) {
  const { host, region } = inputs;
  const name = startOfSentence(part);
  if (part === 'gatewayIn' || part === 'gatewayOut') {
    if (host === 'runtime') {
      const list = regionList('A-REG-GW');
      if (list.regions.includes(region)) {
        return { rule: 'A-REG-GW', fact: list.fact, extra: /** @type {SourceId[]} */ ([]), text: `${name} is not offered in ${region}.` };
      }
    } else if (host === 'cloudrun' || host === 'gke') {
      const list = regionList(`A-REG-HOST:${host}`);
      if (!list.regions.includes(region)) {
        return {
          rule: 'A-REG-HOST',
          fact: list.fact,
          extra: /** @type {SourceId[]} */ ([]),
          text: `${name} is not offered in ${region}. On ${hostShort(host)} it is offered in ${joinWords([...list.regions])} only.`,
        };
      }
    }
  }
  if (part === 'armor') {
    const list = regionList('A-REG-ARM');
    if (!list.regions.includes(region)) {
      return {
        rule: 'A-REG-ARM',
        fact: list.fact,
        extra: /** @type {SourceId[]} */ (['arm-same-region']),
        text: `${name} is not offered in ${region}. The screening template and the gateway share one region.`,
      };
    }
  }
  if (part === 'governance') {
    const list = regionList('A-REG-GOV');
    if (!list.regions.includes(region)) {
      return { rule: 'A-REG-GOV', fact: list.fact, extra: /** @type {SourceId[]} */ ([]), text: `${name} are not offered in ${region}. They are offered in eight regions.` };
    }
  }
  return null;
}

/**
 * @param {Exclude<PartId, 'access'>} part
 * @param {Inputs} inputs
 * @returns {Availability}
 */
function availabilityOfPart(part, inputs) {
  const { host, region, framework } = inputs;
  const cell = HOST_TABLE[part][host];
  const where = hostShort(host);
  const disagrees = cell.disagrees ?? [];

  if (!cell.stage) {
    return {
      stage: 'unstated',
      blocked: 'host',
      text: `The documentation does not describe ${inSentence(part)} on ${where}.${cell.silent ? ` ${cell.silent}` : ''}`,
      sources: cell.sources,
      disagrees,
    };
  }

  let stage = cell.stage;
  let sources = cell.sources;
  let text =
    stage === 'unstated'
      ? `The documentation gives no launch stage for ${inSentence(part)} on ${where}.${cell.silent ? ` ${cell.silent}` : ''}`
      : `${capitalize(STAGE_WORDS[stage])} on ${where}${cell.tail ? `; ${cell.tail}` : ''}.`;

  if (part === 'identity' || part === 'auth') {
    const list = regionList('A-REG-ID');
    if (list.regions.includes(region)) {
      sources = union(sources, [list.fact]);
      if (stage === 'ga' || stage === 'unstated') {
        stage = 'preview';
        text = `${capitalize(STAGE_WORDS.preview)} in ${region}.`;
      }
    }
  }

  if (part === 'auth') {
    sources = union(sources, ['am-adk-version']);
    if (framework !== 'adk') {
      return {
        stage,
        blocked: 'framework',
        text: `The documentation describes the vault only for ${PRODUCT.adk} agents (version 1.29.0 or later).`,
        sources,
        disagrees,
      };
    }
    text = `${capitalize(STAGE_WORDS[stage])} on ${where}, for ${PRODUCT.adk} agents.`;
  }

  const reg = regionBlock(part, inputs);
  if (reg) {
    return {
      stage,
      blocked: 'region',
      text: reg.text,
      sources: union(sources, [reg.fact], reg.extra),
      disagrees,
    };
  }

  if (isPreview(stage) && !inputs.allowPreview) {
    return {
      stage,
      blocked: 'gaOnly',
      text: `${capitalize(PART_IN_SENTENCE[part])} ${part === 'governance' || part === 'telemetry' ? 'are' : 'is'} in ${STAGE_WORDS[stage]} here, and Preview features are switched off.`,
      sources,
      disagrees,
    };
  }

  return { stage, blocked: null, text, sources, disagrees };
}

/**
 * Layer A availability for a low-level PartId.
 * @param {PartId} part
 * @param {Inputs} inputs
 * @returns {Availability}
 */
export function availability(part, inputs) {
  if (part !== 'access') return availabilityOfPart(part, inputs);
  const out = availabilityOfPart('gatewayOut', inputs);
  const stage = inputs.host === 'runtime' ? 'ga' : out.stage;
  const sources = inputs.host === 'runtime' ? /** @type {SourceId[]} */ (['uap-status-egress-ga']) : out.sources;
  const disagrees = inputs.host === 'runtime' ? /** @type {SourceId[]} */ (['uap-status-feature-preview']) : [];
  if (out.blocked) {
    return { stage, blocked: 'needs', text: `${startOfSentence('access')} are enforced at the egress gateway. ${out.text}`, sources: union(sources, out.sources), disagrees };
  }
  if (isPreview(stage) && !inputs.allowPreview) {
    return { stage, blocked: 'gaOnly', text: `${startOfSentence('access')} are in ${STAGE_WORDS[stage]} here, and Preview features are switched off.`, sources, disagrees };
  }
  return { stage, blocked: null, text: `${capitalize(STAGE_WORDS[stage])} on ${hostShort(inputs.host)}.`, sources, disagrees };
}

/**
 * Picks a fallback region that removes a region block for `part`.
 * @param {PartId} part
 * @param {Inputs} inputs
 */
export function fallbackRegion(part, inputs) {
  const probe = part === 'access' ? 'gatewayOut' : part;
  const prefix = inputs.region.split('-')[0] ?? '';
  const sameArea = prefix ? REGIONS.filter((r) => r.startsWith(`${prefix}-`)) : [];
  for (const region of [...sameArea, 'us-central1', ...REGIONS]) {
    if (availability(probe, { ...inputs, region }).blocked !== 'region') return region;
  }
  return 'us-central1';
}

/**
 * D-rules: hard dependencies between low-level PartIds.
 * @param {PartId} part
 * @param {Inputs} inputs
 * @param {Screenable} [screenable]
 * @returns {Requirement[]}
 */
export function requirements(part, inputs, screenable = screenableFor(inputs)) {
  /** @type {Requirement[]} */
  const out = [];
  if (part === 'gatewayOut' || part === 'gatewayIn') {
    out.push({
      rule: 'D-GW-ID',
      part,
      needs: 'identity',
      text: `${startOfSentence(part)} requires the agent to have its own identity.`,
      sources: ['gw-needs-identity', 'gw-identity-not-retro'],
    });
  }
  if (part === 'gatewayOut') {
    out.push({
      rule: 'D-OUT-ACC',
      part,
      needs: 'access',
      text: 'Without access rules, an egress gateway blocks every destination.',
      sources: ['gw-egress-default-deny', 'uap-links-identity'],
    });
  }
  if (part === 'governance') {
    out.push({ rule: 'D-GOV', part, needs: 'gatewayOut', text: 'Action rules attach to an egress gateway.', sources: ['gov-needs-both'] });
    out.push({ rule: 'D-GOV', part, needs: 'identity', text: 'Action rules require the agent to have its own identity.', sources: ['gov-needs-both'] });
  }
  if (part === 'auth') {
    out.push({
      rule: 'D-AUTH-ID',
      part,
      needs: 'identity',
      text: 'The credentials vault requires the agent to have its own identity.',
      sources: ['id-agent-authenticates'],
    });
    if (inputs.mcpServers > 0) {
      out.push({
        rule: 'D-AUTH-REG',
        part,
        needs: 'registry',
        text: 'A vault entry is tied to a tool server through entries in the approved list.',
        sources: ['reg-binding-auth'],
      });
    }
  }
  if (part === 'armor') {
    /** @type {SourceId[]} */
    const sources = ['arm-screens', 'az-cmd-ma-policy'];
    const text = 'Screening works only where it is attached to a gateway.';
    if (screenable.mcp || screenable.a2a || screenable.model) out.push({ rule: 'D-ARM', part, needs: 'gatewayOut', text, sources });
    if (screenable.in) out.push({ rule: 'D-ARM', part, needs: 'gatewayIn', text, sources });
  }
  return out;
}

/** @param {Screenable} screenable */
function screenableWords(screenable) {
  const list = [];
  if (screenable.in) list.push('messages from callers');
  if (screenable.mcp) list.push('tool-server calls');
  if (screenable.a2a) list.push('calls to other agents');
  if (screenable.model) list.push('calls to the outside model');
  return joinWords(list);
}

/**
 * @param {Inputs} inputs
 * @param {Screenable} screenable
 * @param {Record<PartId, Availability>} avail
 * @returns {Record<Exclude<PartId, 'registry'|'access'>, Want>}
 */
function wants(inputs, screenable, avail) {
  const { criticality, host, framework } = inputs;
  const n = destinationCount(inputs);
  const sensitive = isSensitive(inputs);
  const trying = criticality === 'tier3';

  /** @type {Want} */
  const identity = trying
    ? {
        wanted: 'optional',
        tier: 'convention',
        rule: 'W-ID-3',
        why: 'Enough to try things out without it. An agent created without its own identity has to be created again to get a gateway or action rules.',
        sources: ['c-trying', 'gw-identity-not-retro'],
      }
    : host === 'runtime'
      ? {
          wanted: 'needed',
          tier: 'recommended',
          rule: 'W-ID-1',
          why: 'Without it the agent runs as the default account, shared with every other agent that also uses it. Anything granted to that account is open to all of them.',
          sources: ['id-least-access', 'rt-id-default-shared-risk'],
        }
      : {
          wanted: 'needed',
          tier: 'recommended',
          rule: 'W-ID-2',
          why: 'Its own identity lets access be granted to this agent alone, and no other workload shares it.',
          sources: ['id-own-id', 'id-not-shared'],
        };

  /** @type {Want} */
  const gatewayOut =
    (n > 0 && (!trying || sensitive)) || inputs.toolAccess !== 'direct'
      ? {
          wanted: 'needed',
          tier: 'convention',
          rule: 'W-OUT-1',
          why:
            inputs.toolAccess !== 'direct' && n === 0
              ? 'Apigee tool fronting or policy checks were selected; configure tool or API destinations behind the gateway.'
              : `The agent calls ${count(n, 'thing')} beyond its model. An egress gateway blocks every call you have not allowed.`,
          sources: ['c-egress-when', 'gw-door', 'gw-egress-default-deny'],
        }
      : {
          wanted: 'optional',
          tier: 'convention',
          rule: 'W-OUT-2',
          why: 'Nothing you described calls for an egress gateway yet. Add one when the agent calls tools in production.',
          sources: ['c-egress-when', 'gw-door'],
        };

  const armorNeeded = (sensitive || inputs.untrusted) && screenable.any;
  /** @type {Want} */
  let armor;
  if (armorNeeded) {
    const sees = [];
    if (sensitive) sees.push(`sees ${SENSITIVITY_NAMES[inputs.sensitivity]} data`);
    if (inputs.untrusted) sees.push('reads outside content');
    armor = {
      wanted: 'needed',
      tier: 'convention',
      rule: 'W-ARM-1',
      why: `The agent ${joinWords(sees)}. Screening looks for leaked data and hidden instructions in ${screenableWords(screenable)}.`,
      sources: ['c-screen-when', 'arm-screens'],
    };
  } else if (sensitive || inputs.untrusted) {
    armor = {
      wanted: 'notNeeded',
      tier: 'convention',
      rule: 'W-ARM-2',
      why: 'Nothing on this agent passes through a place that gateway screening reads.',
      sources: ['c-screen-when', 'arm-egress-llm-openai'],
    };
  } else {
    armor = {
      wanted: 'optional',
      tier: 'convention',
      rule: 'W-ARM-3',
      why: 'Add screening if the agent starts reading outside text or sensitive data.',
      sources: ['c-screen-when'],
    };
  }

  /** @type {Want} */
  const gatewayIn =
    inputs.callers === 'ge'
      ? {
          wanted: 'notNeeded',
          tier: 'convention',
          rule: 'W-IN-2',
          why: `Employees reach the agent through ${PRODUCT.ge}; gateway policies cover tool and agent calls.`,
          sources: ['c-ge-ingress', 'ge-model-armor-not-auto'],
        }
      : screenable.in && armorNeeded
        ? {
            wanted: 'needed',
            tier: 'required',
            rule: 'W-IN-1',
            why: 'The ingress gateway is required here because screening inspects incoming caller messages there.',
            sources: ['gw-door', 'arm-screens'],
          }
        : {
            wanted: 'optional',
            tier: 'convention',
            rule: 'W-IN-2',
            why: 'No incoming traffic here is screened by a gateway, so an ingress gateway is optional.',
            sources: ['c-ge-ingress', 'arm-ingress-non-adk'],
          };

  /** @type {Want} */
  const governance =
    inputs.actions === 'write' && inputs.enableGovernance && !avail.governance.blocked
      ? {
          wanted: 'needed',
          tier: 'chosen',
          rule: 'W-GOV-1',
          why: 'You opted into Semantic governance (Preview) so proposed tool actions are checked against plain-language rules.',
          sources: ['c-rules-when', 'gov-every-action'],
        }
      : {
          wanted: 'notNeeded',
          tier: 'convention',
          rule: 'W-GOV-2',
          why: 'The agent only reads or uses deterministic application checks; Semantic governance stays off unless opted in.',
          sources: ['c-rules-when', 'gov-only-tool-calls'],
        };

  /** @type {Want} */
  const auth =
    inputs.creds === 'own'
      ? {
          wanted: 'needed',
          tier: 'recommended',
          rule: 'W-AUTH-1',
          why: "Outside services want a key or an app sign-in. The vault holds them, so they are not in the agent's code.",
          sources: ['am-what', 'am-api-key-when', 'am-2lo-when'],
        }
      : inputs.creds === 'user'
        ? {
            wanted: 'needed',
            tier: 'recommended',
            rule: 'W-AUTH-2',
            why: "The agent acts as the person who asked. The vault obtains that person's consent and sign-in; the agent's code never sees it.",
            sources: ['am-3lo-when', 'id-consented-token', 'id-no-raw-password'],
          }
        : {
            wanted: 'notNeeded',
            tier: 'recommended',
            rule: 'W-AUTH-3',
            why: 'No outside service needs a stored key. For Google Cloud the agent uses its own identity.',
            sources: ['am-what', 'id-oidc-external'],
          };

  /** @type {Want} */
  const telemetry =
    framework === 'adk' && host === 'runtime'
      ? {
          wanted: 'needed',
          tier: 'recommended',
          rule: 'W-TEL-1',
          why: `Already on for a new ${PRODUCT.adk} agent on ${PRODUCT.runtime}. The plan sets telemetry capture explicitly.`,
          sources: ['obs-default-on-tracing', 'obs-env-telemetry'],
        }
      : (framework === 'langchain' || framework === 'langgraph') && host === 'runtime'
        ? {
            wanted: 'needed',
            tier: 'recommended',
            rule: 'W-TEL-2',
            why: 'One setting turns records on for this framework. Without them the dashboards and traces stay empty.',
            sources: ['obs-needs-setup', 'obs-langchain-flag', 'obs-langgraph-flag'],
          }
        : {
            wanted: 'needed',
            tier: 'recommended',
            rule: 'W-TEL-3',
            why: `This agent has to send its own records (${PRODUCT.otel}). Without them the dashboards and traces stay empty.`,
            sources: ['obs-needs-setup', 'obs-custom-otel'],
          };

  return { identity, gatewayOut, armor, gatewayIn, governance, auth, telemetry };
}

/** @type {Record<PartId, InputKey[]>} */
const DECIDED_BY = {
  identity: ['criticality', 'host', 'idpStack'],
  gatewayIn: ['callers', 'sensitivity', 'untrusted'],
  gatewayOut: ['mcpServers', 'otherAgents', 'apis', 'toolAccess', 'modelMode', 'ragMode', 'criticality', 'sensitivity'],
  registry: ['mcpServers', 'otherAgents', 'apis', 'toolAccess', 'ragMode'],
  access: ['mcpServers', 'otherAgents', 'apis', 'toolAccess', 'ragMode', 'authzModel'],
  armor: ['sensitivity', 'untrusted', 'mcpServers', 'otherAgents', 'modelMode'],
  governance: ['actions', 'enableGovernance', 'authzModel'],
  auth: ['creds', 'framework', 'secretsStack', 'ragMode', 'authzModel'],
  telemetry: ['framework', 'host', 'evalMode', 'evalStack', 'siemStack'],
};

/** @type {Record<Exclude<import('./types.js').Blocked, null>, InputKey[]>} */
const BLOCKED_BY = {
  host: ['host'],
  region: ['region'],
  framework: ['framework'],
  gaOnly: ['allowPreview'],
  needs: ['region', 'allowPreview'],
};

/**
 * Evaluates all 10 pillars and maps them to low-level PartId decisions, destinations, and request hops.
 * @param {Inputs} inputs
 * @returns {Plan}
 */
export function plan(inputs) {
  const screenable = screenableFor(inputs);
  const n = destinationCount(inputs);
  const avail = /** @type {Record<PartId, Availability>} */ ({});
  for (const part of PART_IDS) avail[part] = availability(part, inputs);

  const regionLists = {
    gwExcluded: regionList('A-REG-GW').regions,
    armRegions: regionList('A-REG-ARM').regions,
    govRegions: regionList('A-REG-GOV').regions,
    idPreviewRegions: regionList('A-REG-ID').regions,
    hostRegions: regionList('A-REG-HOST:cloudrun').regions,
    memoryExcluded: regionList('A-REG-MEM').regions,
    ragUnsupported: RAG_ENGINE_UNSUPPORTED_REGIONS,
  };

  const { pillars, resilience } = recommendPillars(inputs, {
    avail,
    screenable,
    destinationCount: n,
    regionLists,
    secondaryRegion: secondaryRegionFor,
    stateConfigs: stateStoreConfigsFor(inputs.region, inputs.dataResidency),
  });

  const gwOpt = pillars.gateway.verdict === 'recommended' ? pillars.gateway.selectedOption.id : 'defer';
  const idOpt = pillars.identity.verdict === 'recommended' ? pillars.identity.selectedOption.id : 'defer';
  const secOpt = pillars.secrets.verdict === 'recommended' ? pillars.secrets.selectedOption.id : 'defer';
  const guardOpt = pillars.guardrails.verdict === 'recommended' ? pillars.guardrails.selectedOption.id : 'defer';
  const toolsOpt = pillars.tools.verdict === 'recommended' ? pillars.tools.selectedOption.id : 'defer';
  const evalOpt = pillars.eval.verdict === 'recommended' ? pillars.eval.selectedOption.id : 'defer';

  const gwActive = pillars.gateway.verdict === 'recommended';
  const guardActive = pillars.guardrails.verdict === 'recommended';
  const toolsActive = pillars.tools.verdict === 'recommended';
  const gatewayOut = (gwOpt === 'gw-managed' || gwOpt === 'gw-apigee-extproc') && !avail.gatewayOut.blocked;
  const apigeeExtProc = gwActive && gwOpt === 'gw-apigee-extproc' && !avail.gatewayOut.blocked;
  const hasToolOrApiDests = inputs.mcpServers + inputs.apis > 0;
  const apigeeInPath = hasToolOrApiDests && ((toolsActive && toolsOpt === 'tools-apigee-mcp') || (gwActive && gwOpt === 'gw-apigee-standalone'));
  const apigeeEdgeAtIngress =
    (gwActive && gwOpt === 'gw-apigee-standalone') ||
    (guardActive && guardOpt === 'guard-apigee-armor' && !apigeeExtProc);
  const access = gatewayOut && !avail.access.blocked;
  const armor = (guardOpt === 'guard-gw-armor' || guardOpt === 'guard-gw-armor-sgp') && !avail.armor.blocked && gatewayOut;
  const governance = guardOpt === 'guard-gw-armor-sgp' && !avail.governance.blocked && gatewayOut;
  const gatewayIn = gatewayOut && !avail.gatewayIn.blocked && screenable.in && armor;
  const identity = (idOpt === 'id-agent-identity' || idOpt === 'id-agent-identity-secret') && !avail.identity.blocked;
  const auth = (secOpt === 'sec-auth-manager' || (idOpt === 'id-agent-identity' && inputs.creds === 'user')) && identity && inputs.secretsStack === 'gcp-native' && inputs.creds !== 'none' && !avail.auth.blocked;
  const registry = (toolsOpt === 'tools-governed-mcp' || toolsOpt === 'tools-direct-secret' || toolsOpt === 'tools-apigee-mcp') && !avail.registry.blocked;
  const telemetry = evalOpt !== 'defer' && !avail.telemetry.blocked;

  /** @type {Record<PartId, boolean>} */
  const included = { identity, gatewayIn, gatewayOut, registry, access, armor, governance, auth, telemetry };

  const want = wants(inputs, screenable, avail);
  /** @type {Record<PartId, Requirement[]>} */
  const requiredBy = /** @type {Record<PartId, Requirement[]>} */ ({});
  for (const part of PART_IDS) requiredBy[part] = [];
  for (const part of PART_IDS) {
    if (!included[part]) continue;
    for (const req of requirements(part, inputs, screenable)) requiredBy[req.needs].push(req);
  }

  /** @param {PartId} part @returns {Want} */
  const base = (part) => {
    if (part === 'access') {
      return included.gatewayOut
        ? {
            wanted: 'needed',
            tier: 'required',
            rule: 'F-ACC-1',
            why: 'An egress gateway blocks everything until an access rule allows it.',
            sources: ['gw-egress-default-deny', 'az-v2-needs-uap'],
          }
        : {
            wanted: 'notNeeded',
            tier: 'required',
            rule: 'F-ACC-2',
            why: 'Access rules are enforced at the egress gateway. Without one there is nothing to enforce them.',
            sources: ['uap-bind-gateway', 'gw-registry-not-for-ingress'],
          };
    }
    const reqs = requiredBy[part];
    /** @type {Want} */
    const own =
      part === 'registry'
        ? included.gatewayOut && n > 0
          ? {
              wanted: 'needed',
              tier: 'recommended',
              rule: 'F-REG-1',
              why:
                n === 1
                  ? 'Listing the destination is the recommended way to let access rules name it. An unlisted one needs a rule that spells out its address.'
                  : `Listing the ${n} destinations is the recommended way to let access rules name them. An unlisted one needs a rule that spells out its address.`,
              sources: ['gw-registry-recommended', 'reg-unregistered-needs-policy'],
            }
          : {
              wanted: 'optional',
              tier: 'recommended',
              rule: 'F-REG-2',
              why: `Nothing has to be listed.${inputs.host === 'runtime' ? ` On ${PRODUCT.runtime} the agent itself is listed automatically.` : ''}`,
              sources: inputs.host === 'runtime' ? ['reg-directory', 'reg-auto-runtime'] : ['reg-directory'],
            }
        : want[part];
    const first = reqs[0];
    if (!first) return own;
    const dependents = [...new Set(reqs.map((req) => req.part))].map(inSentence);
    return {
      wanted: 'needed',
      tier: 'required',
      rule: first.rule,
      why: `${capitalize(joinWords(dependents))} cannot work without it.${own.wanted === 'needed' ? ` ${own.why}` : ''}`,
      sources: union(...reqs.map((req) => req.sources), own.wanted === 'needed' ? own.sources : []),
    };
  };

  const decisions = /** @type {Record<PartId, Decision>} */ ({});
  for (const part of PART_IDS) {
    const rule = base(part);
    const a = avail[part];
    /** @type {Status} */
    const status = included[part] ? 'needed' : a.blocked ? 'unavailable' : rule.wanted === 'needed' ? 'optional' : rule.wanted;
    const why = a.blocked ? (rule.wanted === 'needed' ? `${a.text} ${rule.why}` : a.text) : rule.why;
    const sources = a.blocked ? union(a.sources, rule.sources) : rule.sources;
    const needs = requirements(part, inputs, screenable).map((req) => req.needs);
    if (part === 'access') needs.push('gatewayOut');
    const neededBy = [...new Set(requiredBy[part].map((req) => req.part))];
    if (part === 'gatewayOut' && included.access) neededBy.push('access');
    decisions[part] = {
      part,
      auto: status,
      status,
      included: included[part],
      override: 'auto',
      basis: rule.tier,
      rule: rule.rule,
      why,
      sources,
      availability: a,
      decidedBy: [...DECIDED_BY[part], ...(a.blocked ? BLOCKED_BY[a.blocked] : [])].filter((key, i, all) => all.indexOf(key) === i),
      needs: [...new Set(needs)],
      neededBy,
      have: HAVE_PARTS.includes(/** @type {import('./types.js').HavePart} */ (part)) && inputs.have.includes(/** @type {import('./types.js').HavePart} */ (part)),
    };
  }

  const armorOn = {
    in: included.armor && included.gatewayIn && screenable.in,
    out: included.armor && included.gatewayOut && (screenable.mcp || screenable.a2a || screenable.model),
  };
  const network = networkFor(inputs, included);
  const watchOnly = included.gatewayOut && !inputs.have.includes('gatewayOut');

  let recommended = 0;
  let defer = 0;
  for (const pid of PILLAR_IDS) {
    if (pillars[pid].verdict === 'recommended') recommended++;
    else defer++;
  }
  const counts = { recommended, defer, needed: 0, optional: 0, notNeeded: 0, unavailable: 0, preview: 0, fixed: 0 };
  for (const part of PART_IDS) {
    const decision = decisions[part];
    counts[decision.status]++;
    if (decision.included && isPreview(decision.availability.stage)) counts.preview++;
  }
  counts.fixed = (included.identity ? 1 : 0) + (inputs.encryption !== 'google-managed' ? 1 : 0) + (network.needed ? 1 : 0);

  const multiRegionJurisdiction = jurisdictionFor(inputs.region);
  const scopes = computeScopes(inputs, decisions, pillars, resilience, apigeeInPath, apigeeExtProc, multiRegionJurisdiction);
  const activeComponents = computeActiveComponents(inputs, decisions, pillars, resilience.multiRegionActive, apigeeExtProc, apigeeInPath, apigeeEdgeAtIngress);
  const componentStages = computeComponentStages(inputs, decisions, pillars);
  const cardFacts = computeCardFacts(inputs, pillars, resilience, scopes, componentStages, apigeeExtProc, multiRegionJurisdiction);

  /** @type {Plan} */
  const result = {
    inputs,
    decisions,
    pillars,
    resilience,
    apigeeExtProc,
    apigeeInPath,
    apigeeEdgeAtIngress,
    multiRegionActive: resilience.multiRegionActive,
    multiRegionJurisdiction,
    scopes,
    activeComponents,
    componentStages,
    cardFacts,
    secondaryRegion: resilience.secondaryRegion,
    screenable,
    armorOn,
    network,
    watchOnly,
    flow: [],
    destinations: destinationsFor(inputs, included, armorOn, guardOpt, gwOpt, apigeeInPath),
    destinationCount: n,
    counts,
  };
  result.flow = flowFor(result);
  return result;
}

/**
 * @param {Inputs} inputs
 * @param {Record<PartId, boolean>} included
 * @returns {Plan['network']}
 */
function networkFor(inputs, included) {
  if (!included.gatewayOut) {
    return {
      needed: false,
      why: inputs.sandbox
        ? 'Sandbox egress uses its own Private Service Connect interface and Cloud Network Address Translation (NAT) without an egress gateway link.'
        : 'No egress gateway, so there is no gateway network link to prepare.',
      sources: inputs.sandbox ? ['sb-egress-via-psc', 'sb-internet-needs-nat'] : ['gwn-internet-no-vpc'],
    };
  }
  const why = [];
  /** @type {SourceId[]} */
  const sources = [];
  if (inputs.privateDest) {
    why.push('Some destinations sit on a private VPC reached via Private Service Connect.');
    sources.push('gwn-when-vpc');
  }
  if (inputs.vpcsc) {
    why.push('The service perimeter is enforced on egress gateway traffic through a network attachment.');
    sources.push('gwn-vpcsc-needs-vpc');
  }
  if (included.governance) {
    why.push('The egress gateway reaches the semantic governance engine over a private network.');
    sources.push('gov-gateway-vpc');
  }
  if (!why.length) return { needed: false, why: 'Public destinations need no network set-up.', sources: ['gwn-internet-no-vpc'] };
  return { needed: true, why: why.join(' '), sources: union(sources) };
}

/**
 * @param {Inputs} inputs
 * @param {Record<PartId, boolean>} included
 * @param {Plan['armorOn']} armorOn
 * @param {string} guardOpt
 * @param {string} gwOpt
 * @param {boolean} apigeeInPath
 * @returns {Destination[]}
 */
function destinationsFor(inputs, included, armorOn, guardOpt, gwOpt, apigeeInPath) {
  const door = included.gatewayOut;
  const rules = included.governance;
  const directOrApigeeGuard = guardOpt === 'guard-direct-armor' || guardOpt === 'guard-apigee-armor';
  const altGateway = gwOpt === 'gw-alb-armor-swp' || gwOpt === 'gw-apigee-standalone';
  const isExternalModel = inputs.modelMode === 'external-llm';

  /** @param {SourceId[]} sources @returns {Cover} */
  const allowed = (sources) =>
    door
      ? { mark: 'yes', text: 'An access rule in the plan allows this at the egress gateway.', sources }
      : altGateway
        ? { mark: 'partly', text: 'Governed at the boundary proxy (Secure Web Proxy or Apigee) rather than Agent Gateway.', sources }
        : { mark: 'no', text: 'No egress gateway, so nothing checks whether this call is allowed.', sources };

  /** @param {SourceId[]} sources @returns {Cover} */
  const allowedToolOrApi = (sources) =>
    apigeeInPath
      ? door
        ? {
            mark: 'yes',
            text: 'Agent Gateway allows only the Apigee proxy host, and Apigee enforces per-tool API product policies.',
            sources: ['gw-outbound-checks', 'apigee-mcp-product-filter', 'c-apigee-backend-only'],
          }
        : {
            mark: 'partly',
            text: 'Routed through an in-path Apigee proxy enforcing API product quotas while backends reject direct callers.',
            sources: ['apigee-mcp-product-filter', 'c-apigee-backend-only'],
          }
      : allowed(sources);

  /** @returns {Cover} */
  const judged = () =>
    rules
      ? { mark: 'yes', text: 'Each tool call the model proposes is judged first.', sources: ['gov-acts-on-reply'] }
      : { mark: 'no', text: "Nothing judges the model's proposed actions against your rules.", sources: ['gov-every-action'] };

  /** @returns {Cover} */
  const plainApi = () =>
    directOrApigeeGuard
      ? {
          mark: 'partly',
          text: 'Screened via Direct Model Armor API or Apigee policies rather than Agent Gateway.',
          sources: ['alt-arm-direct-sanitize-prompt', 'alt-gw-apigee-sanitize-prompt'],
        }
      : {
          mark: 'no',
          text: 'Plain API calls are not on the list of what screening reads at a gateway.',
          sources: ['arm-egress-mcp', 'arm-egress-llm-openai'],
        };

  /** @param {string} text @param {SourceId[]} sources @returns {Cover} */
  const na = (text, sources) => ({ mark: 'na', text, sources });

  /** @type {Destination[]} */
  const rows = [];

  rows.push({
    kind: 'model',
    count: 1,
    label: isExternalModel ? 'Outside AI model' : inputs.modelMode === 'model-garden-3p' ? 'Model Garden MaaS' : 'Gemini model',
    covers: {
      allowed: allowed(['gw-llm-access']),
      screened: !isExternalModel
        ? directOrApigeeGuard
          ? {
              mark: 'yes',
              text: 'Screened directly via Model Armor REST API or Apigee prompt screening (SanitizeUserPrompt) before model calls.',
              sources: ['alt-arm-direct-sanitize-prompt', 'alt-gw-apigee-sanitize-prompt'],
            }
          : {
              mark: 'no',
              text: `Calls to ${PRODUCT.gemini} or Vertex AI models are not screened at the egress gateway. Use Direct Model Armor API or Apigee.`,
              sources: ['arm-egress-llm-openai', 'arm-direct-generatecontent', 'arm-direct-fail-open'],
            }
        : armorOn.out
          ? { mark: 'partly', text: `Only ${PRODUCT.openai}-format calls that are not streamed.`, sources: ['arm-egress-llm-openai', 'arm-egress-llm-no-streaming'] }
          : directOrApigeeGuard
            ? { mark: 'yes', text: 'Screened via Direct Model Armor API or Apigee.', sources: ['alt-arm-direct-sanitize-prompt', 'alt-gw-apigee-sanitize-prompt'] }
            : { mark: 'no', text: 'Nothing screens calls to the outside model.', sources: ['arm-egress-llm-openai', 'arm-egress-llm-no-streaming'] },
      judged: na('Action rules judge what the model proposes, not the call to the model.', ['gov-acts-on-reply']),
    },
    sources: ['model-gets-context', 'gw-llm-access'],
  });

  if (inputs.mcpServers > 0) {
    rows.push({
      kind: 'mcp',
      count: inputs.mcpServers,
      label: count(inputs.mcpServers, 'tool server'),
      covers: {
        allowed: allowedToolOrApi(['gw-outbound-checks']),
        screened: armorOn.out
          ? { mark: 'partly', text: 'Tool calls and their results; not streamed ones.', sources: ['arm-egress-mcp', 'arm-egress-mcp-streaming'] }
          : directOrApigeeGuard
            ? { mark: 'partly', text: 'Screened via Direct Model Armor API or Apigee proxy.', sources: ['alt-arm-direct-sanitize-prompt', 'alt-gw-apigee-sanitize-prompt'] }
            : { mark: 'no', text: 'Nothing screens tool calls or their results.', sources: ['arm-egress-mcp', 'arm-egress-mcp-streaming'] },
        judged: judged(),
      },
      sources: ['gw-outbound-checks', 'id-tool-validates'],
    });
  }
  if (inputs.otherAgents > 0) {
    rows.push({
      kind: 'agent',
      count: inputs.otherAgents,
      label: count(inputs.otherAgents, 'other agent'),
      covers: {
        allowed: allowed(['gw-outbound-checks']),
        screened: armorOn.out
          ? { mark: 'partly', text: `Some agent-to-agent messages; not over ${PRODUCT.grpc}.`, sources: ['arm-egress-a2a', 'arm-egress-a2a-grpc'] }
          : directOrApigeeGuard
            ? { mark: 'partly', text: 'Screened via Direct Model Armor API or Apigee proxy.', sources: ['alt-arm-direct-sanitize-prompt', 'alt-gw-apigee-sanitize-prompt'] }
            : { mark: 'no', text: 'Nothing screens messages to other agents.', sources: ['arm-egress-a2a', 'arm-egress-a2a-grpc'] },
        judged: judged(),
      },
      sources: ['gw-outbound-checks', 'id-tool-validates'],
    });
  }
  if (inputs.apis > 0) {
    rows.push({
      kind: 'api',
      count: inputs.apis,
      label: count(inputs.apis, 'outside API'),
      covers: { allowed: allowedToolOrApi(['gw-outbound-checks']), screened: plainApi(), judged: judged() },
      sources: ['gw-outbound-checks', 'id-tool-validates'],
    });
  }
  if (inputs.googleData) {
    rows.push({
      kind: 'google',
      count: 1,
      label: 'Google Cloud data',
      covers: { allowed: allowed(['gw-outbound-checks']), screened: plainApi(), judged: judged() },
      sources: ['gw-outbound-checks'],
    });
  }
  if (inputs.ragMode === 'byo-vector-external') {
    rows.push({
      kind: 'ext-rag',
      count: 1,
      label: 'External Vector DB',
      covers: { allowed: allowed(['gw-outbound-checks', 'c-ext-vector-egress']), screened: plainApi(), judged: judged() },
      sources: ['gw-outbound-checks', 'c-ext-vector-egress'],
    });
  }
  if (door) {
    rows.push({
      kind: 'platform',
      count: 1,
      label: 'Google services the agent itself needs',
      covers: {
        allowed: { mark: 'yes', text: "The plan's rules allow the Google addresses the agent itself calls.", sources: ['gw-essential-endpoints'] },
        screened: na('Screening is not for these calls.', ['gw-essential-endpoints']),
        judged: na('Action rules are not for these calls.', ['gw-essential-endpoints']),
      },
      sources: ['gw-essential-endpoints'],
    });
    rows.push({
      kind: 'blocked',
      count: 1,
      label: 'Anything else: blocked',
      covers: {
        allowed: na('No rule allows these, so the egress gateway blocks them.', ['gw-egress-default-deny']),
        screened: na('Blocked before any screening.', ['gw-egress-default-deny']),
        judged: na('Blocked before any action rule.', ['gw-egress-default-deny']),
      },
      sources: ['gw-egress-default-deny'],
    });
  }
  return rows;
}

/**
 * Request path hops using unique ComponentId nodes (SPEC-v3 section 7).
 * @param {Plan} p
 * @returns {Hop[]}
 */
function flowFor(p) {
  const { inputs, decisions, armorOn, pillars, resilience } = p;
  const has = (/** @type {PartId} */ part) => decisions[part].included;
  const drawn = (/** @type {DestKind} */ kind) => p.destinations.some((row) => row.kind === kind);
  const gwActive = pillars.gateway.verdict === 'recommended';
  const gwOpt = gwActive ? pillars.gateway.selectedOption.id : 'defer';
  const guardActive = pillars.guardrails.verdict === 'recommended';
  const guardOpt = guardActive ? pillars.guardrails.selectedOption.id : 'defer';
  const idActive = pillars.identity.verdict === 'recommended';
  const secActive = pillars.secrets.verdict === 'recommended';
  const secOpt = secActive ? pillars.secrets.selectedOption.id : 'defer';
  const hasHcv = secOpt === 'sec-hashicorp-vault';
  const evalActive = pillars.eval.verdict === 'recommended';

  const ingressActive = (gwActive && (has('gatewayIn') || gwOpt === 'gw-alb-armor-swp')) || p.apigeeEdgeAtIngress;
  const screenInActive = guardActive && (armorOn.in || guardOpt === 'guard-direct-armor' || guardOpt === 'guard-apigee-armor');
  const screenOutActive = guardActive && (armorOn.out || guardOpt === 'guard-direct-armor' || guardOpt === 'guard-apigee-armor');

  const geOnRuntime = inputs.callers === 'ge' && inputs.host === 'runtime';
  /** @type {ComponentId[]} */
  const edgeNodes = [];
  if (!geOnRuntime && (resilience.multiRegionActive || gwOpt === 'gw-alb-armor-swp')) edgeNodes.push('cloud-armor');
  if (
    !geOnRuntime &&
    ((gwOpt === 'gw-alb-armor-swp' && !(inputs.host === 'gke' && resilience.multiRegionActive)) ||
      (resilience.multiRegionActive && (inputs.host === 'cloudrun' || inputs.host === 'runtime' || inputs.host === 'other')))
  ) {
    edgeNodes.push('global-alb');
  }
  if (!geOnRuntime && resilience.multiRegionActive && inputs.host === 'gke') edgeNodes.push('gke-mcg');
  if (p.apigeeEdgeAtIngress) edgeNodes.push('apigee-edge');
  if (!geOnRuntime && resilience.haMode === 'customer-engineered' && inputs.host === 'runtime' && gwOpt !== 'gw-apigee-extproc' && gwOpt !== 'gw-apigee-standalone') {
    edgeNodes.push('cloudrun-facade');
  }
  if (has('gatewayIn')) edgeNodes.push('gateway-in');
  if (!edgeNodes.length) edgeNodes.push('caller', 'compute');

  /** @type {ComponentId[]} */
  const stateNodes = [];
  if (pillars.memory.verdict === 'recommended') {
    const memId = pillars.memory.selectedOption.id;
    if (memId === 'mem-external-spanner') stateNodes.push('spanner-dr');
    else if (memId === 'mem-memory-bank') stateNodes.push('sessions', 'memory-bank');
    else stateNodes.push('sessions');
  }

  /** @type {Hop[]} */
  const hops = [];

  hops.push({
    id: 'sign-in',
    nodes: inputs.idpStack === 'byo-idp' ? ['caller', 'idp-byo'] : ['caller'],
    pillar: inputs.idpStack === 'byo-idp' ? 'identity' : null,
    part: null,
    active: true,
    title: 'Caller sends a request',
    text:
      inputs.idpStack === 'byo-idp'
        ? 'The caller signs in via Okta or Microsoft Entra ID using Workforce Identity Federation (1,000 req/min/org quota).'
        : inputs.callers === 'app'
          ? 'The person signs in to your app, and the app calls the agent.'
          : `${CALLER_WORDS[inputs.callers].subject} sends the agent a request.`,
    sources: inputs.idpStack === 'byo-idp' ? ['byo-idp-workforce', 'byo-idp-workforce-vs-workload'] : inputs.callers === 'app' ? ['cust-signs-in'] : [],
  });

  hops.push({
    id: 'in-door',
    nodes: [...new Set(edgeNodes)],
    pillar: 'gateway',
    part: 'gatewayIn',
    active: ingressActive,
    title: 'Through ingress edge',
    text: has('gatewayIn')
      ? 'The ingress gateway intercepts the request and runs the one policy attached to it.'
      : gwOpt === 'gw-alb-armor-swp'
        ? 'Global External Application Load Balancer and Google Cloud Armor protect ingress traffic.'
        : p.apigeeEdgeAtIngress
          ? 'Apigee validates client credentials and enforces proxy policies at the boundary.'
          : 'No ingress gateway stands between the caller and the agent.',
    sources: has('gatewayIn')
      ? ['gw-ingress-methods', 'az-ingress-one-policy']
      : gwOpt === 'gw-alb-armor-swp'
        ? ['ha-alb-serverless-neg', 'alt-gw-cloud-armor']
        : ['alt-gw-apigee-frontend-or-alb'],
  });

  /** @type {ComponentId[]} */
  const inScreenNodes = [];
  if (has('gatewayIn')) inScreenNodes.push('gateway-in');
  else if (guardOpt === 'guard-apigee-armor' && !p.apigeeExtProc) inScreenNodes.push('apigee-edge');
  else if (guardOpt === 'guard-direct-armor') inScreenNodes.push('compute');
  if (screenInActive) inScreenNodes.push('model-armor');
  if (!inScreenNodes.length) inScreenNodes.push('caller', 'compute');

  hops.push({
    id: 'in-screen',
    nodes: [...new Set(inScreenNodes)],
    pillar: 'guardrails',
    part: 'armor',
    active: screenInActive,
    title: 'Screen the message',
    text: armorOn.in
      ? 'Screening reads the message. On a block the caller gets an error and the request ends.'
      : screenInActive
        ? 'Direct Model Armor or Apigee screens incoming prompts before they reach the model.'
        : 'Nothing screens the incoming message.',
    sources: armorOn.in ? ['gw-screen-stops', 'gw-allow-forwards'] : ['alt-arm-direct-sanitize-prompt'],
  });

  hops.push({
    id: 'run',
    nodes: ['compute', ...stateNodes],
    pillar: 'deploy',
    part: null,
    active: true,
    title: 'Agent starts work',
    text: `The agent runs on ${hostLabel(inputs.host, p.multiRegionActive)}${stateNodes.length ? ' and loads session state' : ''}.`,
    sources: inputs.host === 'runtime' ? ['rt-managed'] : pillars.deploy.selectedOption.sources,
  });

  hops.push({
    id: 'model-ask',
    nodes: [
      'compute',
      ...(has('gatewayOut') || gwOpt === 'gw-alb-armor-swp'
        ? /** @type {ComponentId[]} */ (['gateway-out'])
        : gwOpt === 'gw-apigee-standalone'
          ? /** @type {ComponentId[]} */ (['apigee-edge'])
          : []),
      'model-endpoint',
    ],
    pillar: 'model',
    part: null,
    active: true,
    title: 'Ask the model',
    text: `The agent sends the prompt and tool schema to ${inputs.modelMode === 'external-llm' ? 'an external Large Language Model (LLM) API' : pillars.model.selectedOption.shortName}${has('gatewayOut') || gwOpt === 'gw-alb-armor-swp' ? ' through the egress gateway' : ''}.`,
    sources: has('gatewayOut') ? ['model-gets-context', 'gw-llm-access', ...pillars.model.selectedOption.sources] : ['model-gets-context', ...pillars.model.selectedOption.sources],
  });

  hops.push({
    id: 'gov-check',
    nodes: has('governance') ? ['model-endpoint', 'semantic-gov'] : ['model-endpoint', 'compute'],
    pillar: 'guardrails',
    part: 'governance',
    active: has('governance'),
    title: 'Check the action',
    text:
      inputs.authzModel === 'hitl-policy'
        ? has('governance')
          ? 'Action rules judge proposed tool calls, and Human-in-the-Loop (HITL) code gates pause before irreversible writes.'
          : 'Human-in-the-Loop (HITL) callbacks in code pause for explicit user approval before writes.'
        : has('governance')
          ? 'The model proposes an action. Action rules judge it before the agent sees it; a denied action is removed.'
          : 'Nothing checks proposed tool actions against semantic governance rules.',
    sources:
      inputs.authzModel === 'hitl-policy'
        ? ['gov-acts-on-reply', 'gov-sends-to-engine', 'gov-removes-action', 'c-hitl-write', 'c-authz-hitl-code']
        : ['gov-acts-on-reply', 'gov-sends-to-engine', 'gov-removes-action'],
  });

  /** @type {ComponentId[]} */
  const selfNodes = ['compute', 'identity'];
  if (has('gatewayOut')) selfNodes.push('gateway-out');
  if (inputs.encryption !== 'google-managed') selfNodes.push('kms-ekm');
  selfNodes.push('model-endpoint');
  if (inputs.googleData) selfNodes.push('dest:data');
  if (hasHcv) selfNodes.push('hashicorp-vault');
  hops.push({
    id: 'as-itself',
    nodes: [...new Set(selfNodes)],
    pillar: 'identity',
    part: 'identity',
    active: idActive,
    title: 'Federated auth',
    text: has('identity')
      ? 'Secretless federated auth: Secure Production Identity Framework for Everyone (SPIFFE) or OIDC tokens authenticate IAM, Vault, or OIDC endpoints directly.'
      : idActive
        ? `Federated workload auth acts under ${pillars.identity.selectedOption.name.replace('(SPIFFE)', '(Secure Production Identity Framework for Everyone, SPIFFE)')}.`
        : 'The agent calls out without a dedicated identity.',
    sources: has('identity') ? ['id-own-id', 'id-spiffe-id', 'id-oidc-external', 'id-principal-format'] : pillars.identity.selectedOption.sources,
  });

  if (secActive) {
    /** @type {ComponentId} */
    const vaultNode = has('auth') ? 'auth-manager' : hasHcv ? 'hashicorp-vault' : 'secret-manager';
    /** @type {ComponentId[]} */
    const credNodes = ['identity', vaultNode];
    if (vaultNode === 'auth-manager') {
      credNodes.push('catalog');
      if (secOpt === 'sec-secret-manager-regional') credNodes.push('secret-manager');
      if (inputs.creds === 'user') credNodes.push('caller');
    }
    if (has('gatewayOut')) credNodes.push('gateway-out');
    if (inputs.encryption !== 'google-managed' && vaultNode === 'secret-manager') credNodes.push('kms-ekm');
    if (inputs.mcpServers > 0) credNodes.push('tools-mcp');
    if (inputs.apis > 0) credNodes.push('dest:api');
    if (inputs.ragMode === 'byo-vector-external') credNodes.push('rag-grounding');
    hops.push({
      id: 'credential',
      nodes: [...new Set(credNodes)],
      pillar: 'secrets',
      part: 'auth',
      active: idActive,
      title: 'Brokered credential',
      text: has('auth')
        ? inputs.authzModel === 'user-obo'
          ? 'Brokered On-Behalf-Of (OBO) auth: Auth Manager checks Secure Production Identity Framework for Everyone (SPIFFE) and attaches consented user tokens.'
          : 'Brokered auth: Auth Manager checks Secure Production Identity Framework for Everyone (SPIFFE), reads the Agent Registry binding, and attaches tokens.'
        : hasHcv
          ? 'Brokered or federated secrets: the agent retrieves dynamic leases from customer-operated HashiCorp Vault.'
          : 'Brokered secrets: Secret Manager supplies stored keys and external credentials using the agent IAM identity.',
      sources: has('auth')
        ? inputs.authzModel === 'user-obo'
          ? ['id-three-identities', 'id-agent-authenticates', 'id-attaches-credential', 'reg-binding-auth', 'id-no-raw-password']
          : ['id-agent-authenticates', 'id-attaches-credential', 'reg-binding-auth', 'id-no-raw-password']
        : pillars.secrets.selectedOption.sources,
    });
  }

  const listed = has('access') && has('registry');
  /** @type {ComponentId[]} */
  const outNodes = [has('gatewayOut') || gwOpt === 'gw-alb-armor-swp' ? 'gateway-out' : p.apigeeInPath ? 'apigee-edge' : 'compute'];
  if (has('access')) outNodes.push('access-uap');
  if (has('registry')) outNodes.push('catalog');
  if (p.apigeeExtProc) outNodes.push('apigee-edge');
  hops.push({
    id: 'out-check',
    nodes: [...new Set(outNodes)],
    pillar: 'gateway',
    part: 'access',
    active: gwActive,
    title: 'Is this allowed?',
    text: !gwActive
      ? 'Gateway checks are deferred for this prototype.'
      : p.apigeeExtProc
        ? 'Egress gateway checks IAM Unified Access Policies against Agent Registry and calls Apigee Extension Processor out-of-band without forwarding traffic.'
        : p.apigeeInPath && listed
          ? 'Egress gateway checks IAM Unified Access Policies so only the Apigee proxy host is allowed, using Agent Registry.'
          : listed
            ? 'The egress gateway enforces Role-Based Access Control (RBAC) via IAM Unified Access Policies against Agent Registry.'
            : gwOpt === 'gw-alb-armor-swp'
              ? 'Secure Web Proxy enforces outbound domain and URL allowlists.'
              : 'The outbound gateway checks whether the destination is allowed.',
    sources: p.apigeeExtProc
      ? ['gw-outbound-checks', 'gw-queries-registry', 'apigee-extproc-no-forward', 'apigee-extproc-policies-supported', 'gw-egress-max-4-policies']
      : p.apigeeInPath && listed
        ? ['gw-outbound-checks', 'gw-queries-registry', 'gw-blocked-by-default', 'c-apigee-backend-only']
        : listed
          ? ['gw-outbound-checks', 'gw-queries-registry', 'gw-blocked-by-default']
          : pillars.gateway.selectedOption.sources,
  });

  /** @type {ComponentId[]} */
  const outScreenNodes =
    guardOpt === 'guard-direct-armor'
      ? ['compute', 'model-armor']
      : guardOpt === 'guard-apigee-armor'
        ? ['apigee-edge', 'model-armor']
        : ['model-armor'];
  if (inputs.sandbox) outScreenNodes.push('sandbox-exec');
  if (inputs.mcpServers > 0) outScreenNodes.push('tools-mcp');
  if (inputs.otherAgents > 0) outScreenNodes.push('dest:a2a');
  if (inputs.apis > 0) outScreenNodes.push('dest:api');
  if (inputs.ragMode === 'byo-vector-external' || inputs.ragMode === 'google-search') outScreenNodes.push('rag-grounding');
  if (inputs.mcpServers + inputs.otherAgents + inputs.apis === 0 && inputs.ragMode !== 'byo-vector-external' && inputs.ragMode !== 'google-search') {
    outScreenNodes.push('model-endpoint');
  }
  hops.push({
    id: 'out-screen',
    nodes: [...new Set(outScreenNodes)],
    pillar: 'guardrails',
    part: 'armor',
    active: screenOutActive,
    title: 'Screen the call',
    text: armorOn.out
      ? 'Screening reads tool-server calls and what comes back.'
      : screenOutActive
        ? guardOpt === 'guard-apigee-armor'
          ? 'Apigee enforces single-layer Model Armor prompt and response sanitization without double gateway scanning.'
          : 'Direct Model Armor screens outbound tool and model payloads.'
        : 'Nothing screens outbound tool calls or their results.',
    sources: armorOn.out
      ? ['arm-screens', 'arm-egress-mcp']
      : guardOpt === 'guard-apigee-armor'
        ? ['alt-gw-apigee-sanitize-prompt', 'alt-gw-apigee-sanitize-response', 'arm-one-layer']
        : ['alt-arm-direct-sanitize-response'],
  });

  if (p.apigeeInPath && inputs.mcpServers + inputs.apis > 0) {
    /** @type {SourceId[]} */
    const apigeeHopObo = inputs.authzModel === 'user-obo' ? ['c-apigee-obo-passthrough'] : [];
    hops.push({
      id: 'apigee-hop',
      nodes: [
        ...new Set([
          ...(has('gatewayOut') || gwOpt === 'gw-alb-armor-swp' ? /** @type {ComponentId[]} */ (['gateway-out']) : /** @type {ComponentId[]} */ (['compute'])),
          /** @type {ComponentId} */ ('apigee-edge'),
          /** @type {ComponentId} */ ('catalog'),
        ]),
      ],
      pillar: 'tools',
      part: null,
      active: true,
      title: 'Through Apigee gateway',
      text:
        inputs.authzModel === 'user-obo'
          ? 'Apigee inspects tool payloads (ParsePayload), filters visible tools by API product, and passes On-Behalf-Of (OBO) assertions or mediated credentials to backends.'
          : 'Apigee inspects tool payloads (ParsePayload), filters visible tools by API product, and calls backends with its proxy service account rather than direct access.',
      sources: [
        'apigee-mcp-discovery-proxy',
        'apigee-mcp-product-filter',
        'apigee-google-auth-target',
        'c-apigee-backend-only',
        ...apigeeHopObo,
      ],
    });
  }

  const hasRag = inputs.ragMode !== 'none';
  const answering = /** @type {const} */ (['mcp', 'agent', 'api', 'google']).filter((kind) => drawn(kind));
  if (answering.length || inputs.sandbox || hasRag) {
    const ragCrossesBoundary = inputs.ragMode === 'byo-vector-external' || inputs.ragMode === 'google-search';
    const apigeeAnswering = p.apigeeInPath && (inputs.mcpServers > 0 || inputs.apis > 0);
    /** @type {ComponentId[]} */
    const destNodes = [
      ...new Set([
        ...(ragCrossesBoundary && has('gatewayOut') ? /** @type {ComponentId[]} */ (['gateway-out']) : []),
        ...(apigeeAnswering ? /** @type {ComponentId[]} */ (['apigee-edge']) : []),
        ...answering.map((kind) => DEST_NODES[kind]),
        ...(hasRag ? /** @type {ComponentId[]} */ (['rag-grounding']) : []),
        ...(inputs.sandbox ? /** @type {ComponentId[]} */ (['sandbox-exec']) : []),
      ]),
    ];
    const ragPhrase =
      inputs.ragMode === 'vertex-ai-search'
        ? inputs.authzModel === 'user-obo'
          ? 'Agent Search enforces per-user Access Control Lists (ACLs) over enterprise stores.'
          : 'Agent Search grounds responses over enterprise stores.'
        : inputs.ragMode === 'rag-engine'
          ? inputs.authzModel === 'user-obo'
            ? 'Vertex AI Retrieval-Augmented Generation (RAG) Engine retrieves corpus passages using app-level credentials.'
            : 'Vertex AI Retrieval-Augmented Generation (RAG) Engine retrieves grounded corpus passages.'
          : inputs.ragMode === 'google-search'
            ? 'Grounding with Google Search retrieves public web context.'
            : inputs.ragMode === 'byo-vector'
              ? inputs.authzModel === 'user-obo'
                ? 'AlloyDB or Cloud Spanner filters vectors using per-user Row-Level Security (RLS).'
                : 'AlloyDB or Cloud Spanner vector indexes return grounded context.'
              : inputs.ragMode === 'byo-vector-external'
                ? inputs.authzModel === 'user-obo'
                  ? 'External vector database queries use caller-enforced identity filters across network boundaries.'
                  : 'External vector database (Pinecone, Weaviate, Qdrant, or Atlas) returns grounded context.'
                : '';
    const answerText = [
      answering.length
        ? apigeeAnswering
          ? 'Apigee forwards to approved tool and API backends with mediated credentials while backends reject direct calls.'
          : 'Each approved destination checks the credential and answers.'
        : '',
      ragPhrase,
      inputs.sandbox ? 'Agent Sandbox executes isolated code or browser actions.' : '',
    ]
      .filter(Boolean)
      .join(' ');
    hops.push({
      id: 'answer',
      nodes: destNodes,
      pillar: 'tools',
      part: null,
      active: true,
      title: hasRag && !answering.length && !inputs.sandbox ? 'Ground and answer' : 'Destination answers',
      text: answerText,
      sources: [
        ...(answering.length ? /** @type {SourceId[]} */ (['id-tool-validates']) : []),
        ...(apigeeAnswering ? /** @type {SourceId[]} */ (['c-apigee-backend-only']) : []),
        ...(hasRag ? pillars.tools.selectedOption.sources.slice(0, 3) : []),
        ...(hasRag && inputs.authzModel === 'user-obo' && inputs.ragMode !== 'google-search' ? /** @type {SourceId[]} */ (['c-authz-obo-acl']) : []),
        ...(inputs.sandbox ? /** @type {SourceId[]} */ (['sb-ga', 'sb-no-inherited-identity']) : []),
      ],
    });
  }

  hops.push({
    id: 'reply-screen',
    nodes: ['model-armor', 'caller'],
    pillar: 'guardrails',
    part: 'armor',
    active: screenInActive,
    title: 'Screen the reply',
    text: screenInActive ? 'Screening inspects the reply before the caller sees it.' : 'Nothing screens the final reply.',
    sources: armorOn.in ? ['gw-screens-reply', 'gw-reply-verdict'] : ['alt-arm-direct-sanitize-response'],
  });

  /** @type {ComponentId[]} */
  const recordNodes = ['cloud-trace-log'];
  const evalOptId = evalActive ? pillars.eval.selectedOption.id : 'defer';
  if (evalActive && (inputs.evalMode !== 'manual' || evalOptId === 'eval-byo-oss' || evalOptId === 'eval-hybrid-vertex-oss')) {
    recordNodes.push('eval-engine');
  }
  if (inputs.siemStack === 'byo-siem') recordNodes.push('log-router-pubsub', 'external-siem');
  hops.push({
    id: 'record',
    nodes: recordNodes,
    pillar: 'eval',
    part: 'telemetry',
    active: evalActive || decisions.telemetry.included,
    title: 'Keep the record',
    text:
      inputs.siemStack === 'byo-siem'
        ? evalActive && inputs.evalMode === 'online-offline'
          ? 'Logs stream to external Security Information and Event Management (SIEM) while Online Monitors sample Cloud Trace asynchronously every 10 minutes.'
          : 'Traces feed Cloud Trace and evaluations while Log Router streams logs to external Security Information and Event Management (SIEM).'
        : evalOptId === 'eval-byo-oss'
          ? 'Open-source RAGAS or DeepEval regressions score datasets in CI/CD while Cloud Trace logs execution.'
          : evalOptId === 'eval-hybrid-vertex-oss'
            ? inputs.evalMode === 'online-offline'
              ? 'Open-source RAGAS checks run in CI/CD while Online Monitors sample Cloud Trace asynchronously every 10 minutes.'
              : 'Vertex AI online monitors and open-source RAGAS or DeepEval CI/CD checks score agent quality.'
            : evalActive && inputs.evalMode === 'online-offline'
              ? 'Cloud Trace captures spans while Online Monitors asynchronously sample traces off the request path every 10 minutes.'
              : evalActive
                ? 'Traces, logs, and evaluation scores record what the agent and gateway did.'
                : 'Logs and traces record execution; formal CI/CD evaluation checks are deferred.',
    sources:
      evalActive && inputs.evalMode === 'online-offline' && evalOptId !== 'eval-byo-oss'
        ? [...new Set([...pillars.eval.selectedOption.sources, 'eval-online-loop', 'eval-online-outputs'])]
        : pillars.eval.selectedOption.sources,
  });

  return hops;
}

// Fail at load if any cited source does not exist.
for (const table of Object.values(HOST_TABLE)) {
  for (const cell of Object.values(table)) for (const id of [...cell.sources, ...(cell.disagrees ?? [])]) sourceFor(id);
}
for (const list of REGION_LISTS) sourceFor(list.fact);
for (const part of PART_IDS) for (const id of PART_NAMES[part].sources) sourceFor(id);
