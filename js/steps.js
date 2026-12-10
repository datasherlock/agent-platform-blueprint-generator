// @ts-check
/**
 * Setup steps (SPEC section 10): the catalogue, the order, and the commands of each step.
 * Pure. Every product statement here cites a fact id from docs/FACTS.md.
 *
 * How the commands stay checkable (SPEC 10.3):
 *  - TEMPLATES holds text copied from the documentation's snippets (FACTS section 11), with the
 *    documentation's own placeholders. tests/steps.test.js proves that each template contains the
 *    quote of every fact it lists.
 *  - A command is one template, or a few template fragments joined line by line.
 *  - substitute() then replaces the placeholders the app knows and writes the rest as <PLACEHOLDER>.
 *  - NOTES holds the sentences printed where the documentation gives no command.
 *
 * @typedef {import('./types.js').Plan} Plan
 * @typedef {import('./types.js').Step} Step
 * @typedef {import('./types.js').StepId} StepId
 * @typedef {import('./types.js').PartId} PartId
 * @typedef {import('./types.js').PillarId} PillarId
 * @typedef {import('./types.js').Host} Host
 * @typedef {import('./types.js').Command} Command
 * @typedef {import('./types.js').SourceId} SourceId
 * @typedef {{ id: string, step: StepId, tool: Command['tool'], file?: string, code: string, sources: SourceId[], url: string }} Template
 * @typedef {{ project: string, region: string, agent: string }} Names
 */
import { FACTS } from './facts.js';
import { hostShort } from './names.js';
import { SOURCES } from './sources.js';

/** @param {Plan} plan @param {PartId} part */
const has = (plan, part) => Boolean(plan.decisions?.[part]?.included);

/** @param {Plan} plan @param {import('./types.js').HavePart} part */
const have = (plan, part) => plan.inputs.have.includes(part);

/** @param {Plan} plan @param {PillarId} pillar */
const pillarOpt = (plan, pillar) => plan.pillars?.[pillar]?.selectedOption?.id ?? '';

/** @param {Plan} plan @param {PillarId} pillar */
const pillarActive = (plan, pillar) => plan.pillars?.[pillar]?.verdict === 'recommended';

/** @param {Plan} plan @param {import('./types.js').ComponentId} cid */
const active = (plan, cid) => Boolean(plan.activeComponents?.[cid]);

/** All 10 v2 alternative StepIds. @type {readonly StepId[]} */
export const V2_STEP_IDS = Object.freeze([
  'cloudrun-deploy',
  'alb-armor-ingress',
  'swp-egress',
  'gke-ha-ingress',
  'apigee-gateway',
  'secret-manager',
  'direct-armor',
  'otlp-telemetry',
  'genai-eval',
  'wif-external',
]);

/** @param {Plan} plan */
const secondaryRegion = (plan) => plan.resilience?.secondaryRegion ?? plan.secondaryRegion ?? 'us-east1';

/** @param {Plan} plan @param {string} base */
const withDualRegion = (plan, base) =>
  plan.multiRegionActive ? `${base} (repeat in both primary ${plan.inputs.region} and standby ${secondaryRegion(plan)})` : base;

/** @param {Plan} plan */
function nativeGeminiBehindArmor(plan) {
  const { modelMode, sensitivity, untrusted } = plan.inputs;
  const nativeGemini = modelMode === 'gemini-payg' || modelMode === 'gemini-pt' || modelMode === 'gemini-global';
  return has(plan, 'armor') && nativeGemini && (sensitivity === 'personal' || sensitivity === 'regulated' || untrusted);
}

/** All 11 v3/v3.6 enterprise workbench StepIds. @type {readonly StepId[]} */
export const V3_STEP_IDS = Object.freeze([
  'vpcsc-perimeter',
  'kms-ekm-key',
  'hashicorp-vault',
  'byo-idp-federation',
  'provisioned-throughput',
  'memory-sessions',
  'sandbox-env',
  'rag-grounding',
  'byo-siem-export',
  'oss-eval-ci',
  'multiregion-failover',
]);

/** @param {SourceId} id */
function urlOf(id) {
  const source = SOURCES[id];
  if (!source) throw new Error(`Unknown source id: ${id}`);
  return source.kind === 'doc' ? source.url : '';
}

/**
 * True when the agent has to be set up to send its records (rules W-TEL-2 and W-TEL-3),
 * suppressed on non-Runtime hosts where `otlp-telemetry` already carries the setup.
 * @param {Plan} plan
 */
export function telemetryNeedsSetup(plan) {
  const { framework, host } = plan.inputs;
  const evalOpt = pillarOpt(plan, 'eval');
  const otlpActive =
    pillarActive(plan, 'eval') &&
    (evalOpt === 'eval-otlp-genai' || evalOpt === 'eval-byo-siem' || evalOpt === 'eval-hybrid-vertex-oss');
  return has(plan, 'telemetry') && !(framework === 'adk' && host === 'runtime') && !(host !== 'runtime' && otlpActive);
}

/* ------------------------------------------------------------------ catalogue */

/**
 * @typedef {Object} CatalogueEntry
 * @property {StepId} id
 * @property {PartId[]} parts
 * @property {PillarId[]} pillars
 * @property {(plan: Plan) => string} title
 * @property {(plan: Plan) => boolean} when
 * @property {'project'|'agent'} scope
 * @property {StepId[]} after
 * @property {string | ((plan: Plan) => string)} why
 * @property {SourceId[] | ((plan: Plan) => SourceId[])} sources   the facts the "why" and the step's comments rest on
 * @property {boolean} fixedAtCreate
 */

/** @param {Plan} plan */
const hasApigeeAtEdge = (plan) =>
  plan.inputs.host === 'runtime' ? plan.apigeeEdgeAtIngress : plan.apigeeEdgeAtIngress || plan.apigeeInPath;

/**
 * Whether a setup step runs once (shared global / us / eu multi-region) or once per region
 * when dual-region mode is active, derived from `plan.scopes`.
 * @param {StepId} id
 * @param {Plan} plan
 * @returns {'once' | 'per-region'}
 */
function stepLocationMode(id, plan) {
  if (!plan.multiRegionActive) return 'once';
  const need = (/** @type {import('./types.js').ComponentId} */ cid) => Boolean(plan.scopes?.[cid]?.needsStandbyCopy);
  switch (id) {
    case 'network':
    case 'gateway-out':
    case 'swp-egress':
    case 'enforce':
      return need('gateway-out') ? 'per-region' : 'once';
    case 'gateway-in':
      return need('gateway-in') ? 'per-region' : 'once';
    case 'armor-template':
    case 'direct-armor':
      return need('model-armor') ? 'per-region' : 'once';
    case 'armor-attach':
      return need('gateway-out') || need('gateway-in') ? 'per-region' : 'once';
    case 'auth-provider':
      return need('auth-provider' === id ? 'auth-manager' : 'auth-manager') ? 'per-region' : 'once';
    case 'auth-binding':
      return need('auth-manager') || need('catalog') || need('gateway-out') ? 'per-region' : 'once';
    case 'kms-ekm-key':
      return need('kms-ekm') ? 'per-region' : 'once';
    case 'secret-manager':
      return need('secret-manager') ? 'per-region' : 'once';
    case 'sandbox-env':
      return need('sandbox-exec') ? 'per-region' : 'once';
    case 'memory-sessions': {
      const memOpt = pillarOpt(plan, 'memory');
      if (memOpt === 'mem-external-spanner') return need('spanner-dr') ? 'per-region' : 'once';
      if (memOpt === 'mem-memory-bank') return need('sessions') || need('memory-bank') ? 'per-region' : 'once';
      return need('sessions') ? 'per-region' : 'once';
    }
    case 'rag-grounding':
      return need('rag-grounding') ? 'per-region' : 'once';
    case 'apigee-gateway':
      return need('apigee-edge') ? 'per-region' : 'once';
    case 'genai-eval':
      return need('eval-engine') ? 'per-region' : 'once';
    case 'register':
      return need('catalog') ? 'per-region' : 'once';
    case 'deploy':
    case 'gke-ha-ingress':
      return need('compute') ? 'per-region' : 'once';
    case 'governance-engine':
    case 'governance-policy':
      return need('semantic-gov') ? 'per-region' : 'once';
    case 'provisioned-throughput':
      return plan.inputs.modelMode === 'gemini-pt' && need('model-endpoint') ? 'per-region' : 'once';
    case 'telemetry':
    case 'otlp-telemetry':
      return need('cloud-trace-log') ? 'per-region' : 'once';
    default:
      return 'once';
  }
}

/** @param {StepId} id @param {Plan} plan */
const isPerRegion = (id, plan) => stepLocationMode(id, plan) === 'per-region';

/** @param {Plan} plan @returns {SourceId[]} */
function multiregionFailoverSources(plan) {
  const { host } = plan.inputs;
  const apigee = hasApigeeAtEdge(plan);
  const spanner = pillarActive(plan, 'memory') && pillarOpt(plan, 'memory') === 'mem-external-spanner';
  /** @type {SourceId[]} */
  const out = [];
  if (host === 'runtime') {
    out.push(
      'c-rt-no-dr-docs',
      'uap-cmd-bind',
      'ha-alb-serverless-neg',
      'ha-run-failover-health',
      'ha-run-service-health-min',
      'ha-run-multiregion-scaling',
      'ha-alb-serverless-outlier',
      'c-facade-downstream-health',
      'ha-lb-sla',
    );
  } else if (host === 'cloudrun') {
    out.push(
      'ha-run-multiregion-purpose',
      'ha-run-failover-health',
      'ha-run-service-health-min',
      'ha-run-multiregion-scaling',
      'ha-alb-serverless-outlier',
      'ha-alb-serverless-neg',
      'ha-lb-sla',
    );
  } else if (host === 'gke') {
    out.push('ha-gke-mc-gateway', 'ha-lb-sla');
  } else {
    out.push(apigee ? 'ha-apigee-sla' : 'ha-lb-sla');
  }
  if (apigee && !out.includes('ha-apigee-sla')) out.push('ha-apigee-sla');
  if (spanner) out.push('ha-spanner-sla');
  return out;
}

/** @param {Plan} plan @returns {SourceId[]} */
function ragGroundingSources(plan) {
  switch (plan.inputs.ragMode) {
    case 'rag-engine':
      return ['rag-overview', 'rag-regions-allowlist', 'rag-security-controls', 'rag-cmek-limitations', 'rag-vector-db-choices', 'rag-manageddb-spanner'];
    case 'google-search':
      return ['rag-search-google-grounding', 'rag-search-grounding'];
    case 'byo-vector':
      return ['rag-byo-alloydb-pgvector', 'rag-byo-alloydb-scann', 'rag-byo-cloudsql-pgvector', 'rag-byo-spanner-vector'];
    case 'byo-vector-external':
      return ['rag-vector-db-choices', 'gw-egress-default-deny', 'alt-sec-secret-manager', 'c-ext-vector-egress'];
    default:
      return [
        'rag-search-rename',
        'rag-search-grounding',
        'rag-search-acl',
        'rag-search-locations',
        'rag-search-cmek',
        ...(plan.inputs.vpcsc ? /** @type {SourceId[]} */ (['rag-search-vpcsc']) : []),
        'rag-search-sla',
      ];
  }
}

/** @param {Plan} plan */
function deployTitle(plan) {
  if (isPerRegion('deploy', plan)) return withDualRegion(plan, 'Create the agent');
  const doors = (has(plan, 'gatewayIn') ? 1 : 0) + (has(plan, 'gatewayOut') ? 1 : 0);
  const identity = has(plan, 'identity') ? ' with its own identity' : '';
  const behind = doors === 0 ? '' : doors === 1 ? ', behind its gateway' : ', behind its gateways';
  return `Create the agent${identity}${behind}`;
}

/** @param {Plan} plan */
function registerTitle(plan) {
  const n = plan.destinationCount;
  return n === 1 ? 'Register 1 destination' : `Register ${n} destinations`;
}

const DOORS_FIRST = 'The agent is bound to its gateways in the create call, so the gateways come first.';

/** The step catalogue of SPEC 10.1 and SPEC-v2 §7, in catalogue order. @type {readonly CatalogueEntry[]} */
export const CATALOGUE = Object.freeze([
  {
    id: 'apis',
    parts: [],
    pillars: ['deploy'],
    title: () => 'Switch on the services',
    when: () => true,
    scope: 'project',
    after: [],
    why: 'Nothing else works until these are on.',
    sources: ['rt-apis'],
    fixedAtCreate: false,
  },
  {
    id: 'roles',
    parts: [],
    pillars: ['deploy', 'identity'],
    title: () => "Roles for you and for Google's service accounts",
    when: () => true,
    scope: 'project',
    after: ['apis'],
    why: 'The later steps fail without these permissions.',
    sources: ['rt-role-user'],
    fixedAtCreate: false,
  },
  {
    id: 'vpcsc-perimeter',
    parts: [],
    pillars: ['resilience', 'deploy'],
    title: () => 'Enroll project in VPC Service Controls perimeter',
    when: (plan) => plan.inputs.vpcsc,
    scope: 'project',
    after: ['apis', 'roles'],
    why: 'An agent deployed before the project joins the perimeter keeps public internet access.',
    sources: ['vpcsc-runtime-before-deploy', 'gwn-vpcsc-needs-vpc', 'gwn-vpcsc-all-traffic', 'rt-max-instances-vpcsc', 'rag-search-vpcsc'],
    fixedAtCreate: true,
  },
  {
    id: 'network',
    parts: ['gatewayOut'],
    pillars: ['gateway'],
    title: (plan) => (plan.multiRegionActive ? withDualRegion(plan, 'Prepare network link') : 'Prepare the private network link'),
    when: (plan) => plan.network.needed && has(plan, 'gatewayOut'),
    scope: 'project',
    after: ['apis', 'roles', 'vpcsc-perimeter'],
    why: (plan) =>
      plan.multiRegionActive
        ? 'The private network links have to exist before creating the egress gateways in each region.'
        : 'The link has to exist when the egress gateway is created.',
    sources: ['gwn-recreate-gateway', 'gwn-attachment-immutable'],
    fixedAtCreate: true,
  },
  {
    id: 'armor-template',
    parts: ['armor'],
    pillars: ['guardrails'],
    title: (plan) =>
      isPerRegion('armor-template', plan)
        ? withDualRegion(plan, 'Create screening template')
        : plan.multiRegionActive && plan.scopes?.['model-armor']?.kind === 'multi-region'
          ? 'Create shared multi-region screening template'
          : 'Create the screening template',
    when: (plan) => has(plan, 'armor'),
    scope: 'project',
    after: ['apis'],
    why: (plan) =>
      isPerRegion('armor-template', plan)
        ? 'Regional screening templates have to exist in both primary and standby gateway regions before attachment.'
        : plan.multiRegionActive && plan.scopes?.['model-armor']?.kind === 'multi-region'
          ? 'Creates one shared template once in the us or eu multi-region without per-region duplicates.'
          : "The template has to exist, in the gateway's region, before it is attached.",
    sources: (plan) => [
      'arm-same-region',
      'arm-location-immutable',
      'arm-default-block',
      'arm-start-inspect-only',
      'arm-inspect-needs-logging',
      'arm-audit-tip',
      'arm-enforcement-field',
      ...(plan.multiRegionActive && plan.scopes?.['model-armor']?.kind === 'multi-region'
        ? /** @type {SourceId[]} */ (['ha-ma-multiregions', 'arm-no-global-ops'])
        : []),
    ],
    fixedAtCreate: true,
  },
  {
    id: 'gateway-out',
    parts: ['gatewayOut'],
    pillars: ['gateway'],
    title: (plan) => (plan.multiRegionActive ? withDualRegion(plan, 'Create egress gateway') : 'Create the egress gateway, watch-only'),
    when: (plan) => has(plan, 'gatewayOut'),
    scope: 'project',
    after: ['apis', 'roles', 'network', 'vpcsc-perimeter'],
    why: DOORS_FIRST,
    sources: ['gw-cmd-deploy-egress', 'gw-access-path-immutable', 'dry-recommended-first', 'gw-cmd-registry-path'],
    fixedAtCreate: true,
  },
  {
    id: 'gateway-in',
    parts: ['gatewayIn'],
    pillars: ['gateway'],
    title: (plan) => (plan.multiRegionActive ? withDualRegion(plan, 'Create ingress gateway') : 'Create the ingress gateway'),
    when: (plan) => has(plan, 'gatewayIn'),
    scope: 'project',
    after: ['apis', 'roles', 'vpcsc-perimeter'],
    why: DOORS_FIRST,
    sources: ['gw-cmd-deploy-ingress'],
    fixedAtCreate: false,
  },
  {
    id: 'armor-attach',
    parts: ['armor'],
    pillars: ['guardrails'],
    title: (plan) => (plan.multiRegionActive ? withDualRegion(plan, 'Attach Model Armor') : 'Attach Model Armor screening to the gateways'),
    when: (plan) => has(plan, 'armor'),
    scope: 'project',
    after: ['armor-template', 'gateway-out', 'gateway-in'],
    why: (plan) =>
      plan.multiRegionActive
        ? 'Model Armor screening attaches to existing regional gateways in both primary and standby regions.'
        : 'Model Armor screening is attached to a gateway that exists.',
    sources: ['az-cmd-ma-policy'],
    fixedAtCreate: false,
  },
  {
    id: 'auth-provider',
    parts: ['auth'],
    pillars: ['secrets', 'tools'],
    title: (plan) =>
      isPerRegion('auth-provider', plan)
        ? withDualRegion(plan, 'Create vault entries')
        : plan.multiRegionActive
          ? 'Create shared multi-region vault entries'
          : 'Put outside keys and sign-ins in the vault',
    when: (plan) => active(plan, 'auth-manager'),
    scope: 'project',
    after: ['apis', 'roles'],
    why: (plan) =>
      isPerRegion('auth-provider', plan)
        ? 'Created in each region matching the regional Agent Registry client and custom Model Context Protocol (MCP) servers.'
        : plan.multiRegionActive
          ? 'Created once in the us or eu multi-region when not locked to a regional Agent Registry client.'
          : 'Created before the agent, so its tools can refer to the entry by name.',
    sources: (plan) =>
      plan.multiRegionActive && !isPerRegion('auth-provider', plan)
        ? ['am-cmd-auth-scheme', 'id-multiregion-ga', 'am-no-global', 'am-status-preview']
        : ['am-cmd-auth-scheme', 'am-status-preview'],
    fixedAtCreate: false,
  },
  {
    id: 'kms-ekm-key',
    parts: [],
    pillars: ['secrets'],
    title: (plan) =>
      isPerRegion('kms-ekm-key', plan)
        ? withDualRegion(plan, plan.inputs.encryption === 'ekm' ? 'Create EKM key' : 'Create CMEK key')
        : plan.inputs.encryption === 'ekm'
          ? 'Create Cloud External Key Manager (EKM) key'
          : 'Create Cloud KMS Customer-Managed Encryption Key (CMEK)',
    when: (plan) => active(plan, 'kms-ekm'),
    scope: 'project',
    after: ['apis'],
    why: (plan) => {
      const keyKind =
        plan.inputs.encryption === 'ekm'
          ? 'External Key Manager (EKM) keys'
          : 'Customer-Managed Encryption Key (CMEK) keys';
      const globalSecCmek =
        plan.inputs.encryption === 'cmek' &&
        pillarActive(plan, 'secrets') &&
        pillarOpt(plan, 'secrets') === 'sec-secret-manager-global';
      if (globalSecCmek && !isPerRegion('kms-ekm-key', plan) && plan.scopes?.['kms-ekm']?.kind === 'global') {
        return 'Automatic-replication Secret Manager needs a Customer-Managed Encryption Key (CMEK) in the global Cloud Key Management Service (KMS) location.';
      }
      if (globalSecCmek) {
        return 'Regional Cloud Key Management Service (KMS) Customer-Managed Encryption Key (CMEK) keys protect regional resources, while Global Secret Manager uses a global KMS key.';
      }
      const scopeHint = isPerRegion('kms-ekm-key', plan) ? 'in each deployment region ' : '';
      return `Cloud Key Management Service (KMS) ${keyKind} are configured ${scopeHint}before creating encrypted agent resources.`;
    },
    sources: (plan) => [
      'kms-overview',
      'kms-sla',
      'kms-exact-same-location',
      'kms-ekm-partners',
      'kms-ekm-services',
      'rt-cmek-at-create',
      'mem-region-encryption-fixed',
      ...(plan.inputs.encryption === 'cmek' &&
      pillarActive(plan, 'secrets') &&
      pillarOpt(plan, 'secrets') === 'sec-secret-manager-global'
        ? /** @type {SourceId[]} */ (['kms-secret-cmek-global', 'kms-secret-cmek'])
        : []),
    ],
    fixedAtCreate: true,
  },
  {
    id: 'secret-manager',
    parts: [],
    pillars: ['secrets', 'tools'],
    title: (plan) =>
      isPerRegion('secret-manager', plan)
        ? withDualRegion(plan, 'Store regional secrets')
        : 'Store outside keys in Secret Manager',
    when: (plan) => active(plan, 'secret-manager'),
    scope: 'project',
    after: ['apis', 'roles', 'kms-ekm-key'],
    why: (plan) =>
      isPerRegion('secret-manager', plan)
        ? 'Stores regional Secret Manager payloads strictly inside each deployment region (99.95% Service Level Agreement (SLA)).'
        : has(plan, 'auth')
          ? 'Holds external model, external vector store, or customer-key credentials in Secret Manager alongside Auth Manager.'
          : 'Holds API keys, external credentials, and encrypted secrets in Secret Manager.',
    sources: (plan) =>
      pillarOpt(plan, 'secrets') === 'sec-secret-manager-global'
        ? ['alt-sec-secret-manager', 'kms-secret-replication', 'ha-secret-sla']
        : ['alt-sec-secret-manager', 'kms-secret-regional', 'ha-secret-sla'],
    fixedAtCreate: false,
  },
  {
    id: 'hashicorp-vault',
    parts: [],
    pillars: ['secrets'],
    title: () => 'Configure HashiCorp Vault (HCV) external integration',
    when: (plan) => active(plan, 'hashicorp-vault'),
    scope: 'project',
    after: ['apis', 'network', 'gateway-out'],
    why: 'Integrates external HashiCorp Vault secret retrieval using workload IAM authentication and egress gateway allowlisting.',
    sources: ['c-byo-hcv', 'gw-egress-default-deny', 'kms-ekm-partners'],
    fixedAtCreate: false,
  },
  {
    id: 'wif-external',
    parts: [],
    pillars: ['identity'],
    title: () => 'Set up external Workload Identity Federation',
    when: (plan) => pillarActive(plan, 'identity') && pillarOpt(plan, 'identity') === 'id-external-wif',
    scope: 'project',
    after: ['apis'],
    why: 'Lets workloads outside Google Cloud exchange federated tokens without service account keys.',
    sources: ['alt-id-wif-external'],
    fixedAtCreate: false,
  },
  {
    id: 'byo-idp-federation',
    parts: [],
    pillars: ['identity'],
    title: () => 'Configure external identity provider (IdP) federation',
    when: (plan) => active(plan, 'idp-byo'),
    scope: 'project',
    after: ['apis'],
    why: 'Separates human Single Sign-On (SSO) via Workforce Identity Federation from automated workload authentication via Workload Identity Federation.',
    sources: ['byo-idp-workforce', 'byo-idp-workforce-vs-workload', 'alt-id-wif-external'],
    fixedAtCreate: false,
  },
  {
    id: 'provisioned-throughput',
    parts: [],
    pillars: ['model'],
    title: (plan) =>
      plan.inputs.modelMode === 'model-garden-3p'
        ? 'Enable Model Garden partner Model as a Service (MaaS)'
        : isPerRegion('provisioned-throughput', plan)
          ? withDualRegion(plan, 'Reserve Provisioned Throughput')
          : plan.multiRegionActive
            ? 'Reserve shared multi-region Gemini Provisioned Throughput (PT)'
            : 'Reserve Gemini Provisioned Throughput (PT) capacity',
    when: (plan) => plan.inputs.modelMode === 'gemini-pt' || plan.inputs.modelMode === 'model-garden-3p',
    scope: 'project',
    after: ['apis'],
    why: (plan) =>
      plan.inputs.modelMode === 'model-garden-3p'
        ? 'Enables project-level Google Cloud Marketplace entitlements and organization model policies for third-party partner models.'
        : isPerRegion('provisioned-throughput', plan)
          ? 'Single-region commitments reserve fixed-term capacity separately in both primary and standby regions when multi-region endpoints are unavailable.'
          : plan.multiRegionActive
            ? 'A single us or eu multi-region commitment spans primary and standby regions without regional silos.'
            : 'Reserves fixed-term Gemini Provisioned Throughput (PT) capacity for predictable production throughput.',
    sources: (plan) =>
      plan.inputs.modelMode === 'model-garden-3p'
        ? ['mod-claude-maas', 'mod-claude-entitlement', 'mod-garden-org-policy']
        : ['mod-pt-overview', 'mod-pt-when', 'mod-pt-multiregion'],
    fixedAtCreate: false,
  },
  {
    id: 'memory-sessions',
    parts: [],
    pillars: ['memory'],
    title: (plan) => {
      switch (pillarOpt(plan, 'memory')) {
        case 'mem-external-spanner':
          return isPerRegion('memory-sessions', plan)
            ? withDualRegion(plan, 'Provision regional state')
            : plan.scopes?.['spanner-dr']?.kind === 'regional'
              ? 'Provision regional Cloud Spanner or Firestore state store'
              : 'Provision multi-region Cloud Spanner or Firestore state store';
        case 'mem-memory-bank':
          return isPerRegion('memory-sessions', plan)
            ? withDualRegion(plan, 'Configure Sessions & Memory')
            : 'Configure Agent Engine Sessions and Memory Bank';
        default:
          return isPerRegion('memory-sessions', plan)
            ? withDualRegion(plan, 'Configure Sessions')
            : 'Configure Agent Engine Sessions';
      }
    },
    when: (plan) => active(plan, 'sessions') || active(plan, 'memory-bank') || active(plan, 'spanner-dr'),
    scope: 'agent',
    after: ['apis', 'kms-ekm-key'],
    why: (plan) => {
      switch (pillarOpt(plan, 'memory')) {
        case 'mem-external-spanner':
          return plan.scopes?.['spanner-dr']?.kind === 'regional'
            ? 'Provisions external regional Cloud Spanner or Firestore durable state across deployment regions for disaster recovery and encryption compliance.'
            : 'Provisions external multi-region Cloud Spanner or Firestore durable state for disaster recovery, Customer-Managed Encryption Keys (CMEK), and External Key Manager (EKM) compliance.';
        case 'mem-memory-bank':
          return isPerRegion('memory-sessions', plan)
            ? 'Creates regional Agent Platform Sessions and Memory Bank instances in each region because regional residency or Customer-Managed Encryption Keys (CMEK) lock endpoints.'
            : plan.multiRegionActive
              ? 'Creates shared multi-region Agent Platform Sessions and Memory Bank in the us or eu multi-region without regional encryption locks.'
              : 'Creates managed Agent Platform Sessions and long-term Memory Bank in the agent region.';
        default:
          return isPerRegion('memory-sessions', plan)
            ? 'Creates regional Agent Platform Sessions in each deployment region under Customer-Managed Encryption Keys (CMEK) or residency constraints.'
            : 'Creates managed Agent Platform Sessions for short-term conversation state.';
      }
    },
    sources: [
      'ses-cmd-create-instance',
      'ses-cmd-session-service',
      'mem-cmd-create',
      'mem-cmd-memory-service',
      'c-rt-no-dr-docs',
      'ha-spanner-sla',
      'ha-firestore-sla',
    ],
    fixedAtCreate: true,
  },
  {
    id: 'sandbox-env',
    parts: [],
    pillars: ['tools'],
    title: (plan) =>
      isPerRegion('sandbox-env', plan)
        ? withDualRegion(plan, 'Configure Agent Sandbox')
        : plan.multiRegionActive
          ? 'Configure shared multi-region Agent Sandbox'
          : plan.inputs.privateDest || plan.inputs.vpcsc
            ? 'Configure Agent Engine Sandbox with Private Service Connect egress'
            : 'Configure Agent Engine Sandbox execution environment',
    when: (plan) => active(plan, 'sandbox-exec'),
    scope: 'agent',
    after: ['apis', 'network'],
    why: (plan) =>
      isPerRegion('sandbox-env', plan)
        ? 'Isolates code execution or browser automation in both primary and standby regions with regional outbound egress controls.'
        : 'Isolates code execution or browser automation from the parent agent identity and controls outbound egress.',
    sources: [
      'sb-ga',
      'sb-shell-computer-ga',
      'sb-no-inherited-identity',
      'sb-internet-needs-nat',
      'sb-cmd-code-create',
      'sb-cmd-shell-create',
    ],
    fixedAtCreate: false,
  },
  {
    id: 'rag-grounding',
    parts: [],
    pillars: ['tools'],
    title: (plan) => {
      switch (plan.inputs.ragMode) {
        case 'rag-engine':
          return 'Create Vertex AI RAG Engine corpus and connect SDK';
        case 'google-search':
          return 'Enable Grounding with Google Search';
        case 'byo-vector':
          return 'Configure GCP vector database indexes (AlloyDB / Cloud SQL / Spanner)';
        case 'byo-vector-external':
          return 'Connect external vector database (Pinecone / Weaviate / Qdrant / Atlas)';
        default:
          return 'Connect Agent Search (Vertex AI Search) data stores';
      }
    },
    when: (plan) =>
      active(plan, 'rag-grounding') &&
      !(
        plan.inputs.ragMode === 'rag-engine' &&
        plan.pillars.tools.options.some((option) => option.id === 'tools-rag-grounding' && !option.available)
      ),
    scope: 'agent',
    after: ['apis', 'roles', 'kms-ekm-key'],
    why: (plan) => {
      const base = (() => {
        switch (plan.inputs.ragMode) {
          case 'rag-engine':
            return 'Creates a Vertex AI Retrieval-Augmented Generation (RAG) Engine corpus for managed document indexing and retrieval.';
          case 'google-search':
            return 'Enables live public web search grounding on Gemini requests.';
          case 'byo-vector':
            return 'Connects existing AlloyDB, Cloud SQL, or Cloud Spanner vector indexes for Retrieval-Augmented Generation (RAG).';
          case 'byo-vector-external':
            return 'Connects external vector databases outside Google Cloud with gateway allowlisting and credential management.';
          default:
            return 'Connects private enterprise data stores through Grounding with Agent Search.';
        }
      })();
      if (plan.inputs.authzModel !== 'user-obo' || plan.inputs.ragMode === 'google-search') return base;
      return `${base} Enforce per-user document Access Control Lists (ACLs) or database row-level security for On-Behalf-Of (OBO) callers.`;
    },
    sources: ragGroundingSources,
    fixedAtCreate: false,
  },
  {
    id: 'gke-ha-ingress',
    parts: [],
    pillars: ['deploy', 'identity', 'resilience'],
    title: (plan) =>
      plan.multiRegionActive
        ? 'Set up GKE regional clusters, Multi-cluster Gateway, and WIF'
        : 'Set up GKE regional cluster and Workload Identity Federation',
    when: (plan) => plan.inputs.host === 'gke',
    scope: 'project',
    after: ['apis', 'roles'],
    why: 'Replicates the control plane across zones and binds Kubernetes service accounts via Workload Identity Federation without static keys.',
    sources: ['ha-gke-regional-ha', 'alt-id-gke-wif'],
    fixedAtCreate: false,
  },
  {
    id: 'alb-armor-ingress',
    parts: [],
    pillars: ['gateway', 'resilience'],
    title: () => 'Set up External Load Balancer and Cloud Armor ingress',
    when: (plan) =>
      pillarActive(plan, 'gateway') &&
      !(plan.inputs.callers === 'ge' && plan.inputs.host === 'runtime') &&
      (pillarOpt(plan, 'gateway') === 'gw-alb-armor-swp' || plan.multiRegionActive),
    scope: 'project',
    after: ['apis', 'roles'],
    why: 'Provides a global entry point, DDoS protection, and cross-region failover.',
    sources: ['alt-gw-cloud-armor', 'ha-lb-sla', 'ha-armor-sla'],
    fixedAtCreate: false,
  },
  {
    id: 'swp-egress',
    parts: [],
    pillars: ['gateway'],
    title: () => 'Set up Secure Web Proxy egress',
    when: (plan) => active(plan, 'gateway-out') && pillarOpt(plan, 'gateway') === 'gw-alb-armor-swp',
    scope: 'project',
    after: ['apis', 'roles'],
    why: 'Acts as an outbound security checkpoint for VPC workloads calling external hosts.',
    sources: ['alt-gw-swp-egress', 'ha-swp-sla'],
    fixedAtCreate: false,
  },
  {
    id: 'agent-roles',
    parts: ['identity'],
    pillars: ['identity'],
    title: () => 'Give all agents in the project their baseline roles',
    when: (plan) => has(plan, 'identity'),
    scope: 'project',
    after: ['apis'],
    why: "Granted to the project's whole set of agents, so the roles are there when the agent starts and survive a redeploy.",
    sources: ['gw-agent-roles', 'id-principalset'],
    fixedAtCreate: false,
  },
  {
    id: 'telemetry',
    parts: ['telemetry'],
    pillars: ['eval'],
    title: () => 'Set the agent up to send records',
    when: telemetryNeedsSetup,
    scope: 'agent',
    after: [],
    why: "Done in the agent's code or settings, before it is created.",
    sources: ['obs-needs-setup'],
    fixedAtCreate: false,
  },
  {
    id: 'otlp-telemetry',
    parts: [],
    pillars: ['eval'],
    title: () => 'Send OpenTelemetry traces to the Telemetry API',
    when: (plan) =>
      pillarActive(plan, 'eval') &&
      (pillarOpt(plan, 'eval') === 'eval-otlp-genai' ||
        pillarOpt(plan, 'eval') === 'eval-byo-siem' ||
        (pillarOpt(plan, 'eval') === 'eval-hybrid-vertex-oss' && !(plan.inputs.framework === 'adk' && plan.inputs.host === 'runtime'))),
    scope: 'agent',
    after: ['apis', 'telemetry'],
    why: 'Captures agent spans, prompts, and correlated logs for non-ADK frameworks or non-Runtime hosts.',
    sources: ['alt-obs-otlp-endpoint', 'alt-obs-otlp-url'],
    fixedAtCreate: false,
  },
  {
    id: 'byo-siem-export',
    parts: [],
    pillars: ['eval'],
    title: () => 'Configure Security Information and Event Management (SIEM) log export',
    when: (plan) => active(plan, 'external-siem'),
    scope: 'project',
    after: ['apis', 'telemetry', 'otlp-telemetry'],
    why: 'Routes Cloud Logging sinks through Pub/Sub and Dataflow to Splunk or Datadog while keeping OpenTelemetry (OTel) instrumentation vendor-neutral.',
    sources: ['byo-siem-log-router', 'byo-siem-splunk', 'byo-siem-datadog', 'byo-obs-otel-collector', 'eval-cmd-alert-policy'],
    fixedAtCreate: false,
  },
  {
    id: 'deploy',
    parts: [],
    pillars: ['deploy', 'resilience'],
    title: deployTitle,
    when: (plan) => plan.inputs.host !== 'cloudrun',
    scope: 'agent',
    after: ['vpcsc-perimeter', 'gateway-out', 'gateway-in', 'agent-roles', 'telemetry', 'otlp-telemetry', 'auth-provider', 'secret-manager', 'kms-ekm-key', 'byo-idp-federation', 'gke-ha-ingress', 'wif-external'],
    why: (plan) =>
      plan.multiRegionActive
        ? 'Creates paired single-region deployments in primary and standby regions bound to their regional gateways and identities.'
        : 'Identity and gateways are set in this call.',
    sources: ['gw-cmd-deploy-identity'],
    fixedAtCreate: true,
  },
  {
    id: 'cloudrun-deploy',
    parts: [],
    pillars: ['deploy', 'identity', 'resilience'],
    title: (plan) => (plan.multiRegionActive ? 'Deploy multi-region Cloud Run service' : 'Deploy Cloud Run service'),
    when: (plan) => plan.inputs.host === 'cloudrun',
    scope: 'agent',
    after: ['apis', 'roles', 'vpcsc-perimeter', 'secret-manager', 'kms-ekm-key', 'alb-armor-ingress', 'swp-egress'],
    why: (plan) =>
      plan.multiRegionActive
        ? 'Deploys the agent container across primary and standby regions with a dedicated service identity for cross-region failover.'
        : 'Deploys the agent container in the target region with a dedicated service identity.',
    sources: ['alt-id-run-service-identity', 'ha-run-sla'],
    fixedAtCreate: false,
  },
  {
    id: 'register',
    parts: ['registry'],
    pillars: ['tools'],
    title: registerTitle,
    when: (plan) => has(plan, 'registry') && plan.destinationCount > 0,
    scope: 'project',
    after: ['apis'],
    why: 'Access rules and vault bindings name registry entries; Google Cloud remote Model Context Protocol (MCP) servers reside in the global location.',
    sources: ['reg-binding-auth', 'gw-registry-recommended', 'reg-google-mcp-global'],
    fixedAtCreate: false,
  },
  {
    id: 'auth-binding',
    parts: ['auth'],
    pillars: ['secrets', 'tools'],
    title: (plan) => (isPerRegion('auth-binding', plan) ? withDualRegion(plan, 'Bind vault entries') : 'Let the agent use the vault entries'),
    when: (plan) => active(plan, 'auth-manager'),
    scope: 'agent',
    after: ['deploy', 'cloudrun-deploy', 'auth-provider', 'register'],
    why: "The grant names the agent's identity; the binding names the agent's and the destination's list entries.",
    sources: ['am-cmd-grant-user', 'am-cmd-binding'],
    fixedAtCreate: false,
  },
  {
    id: 'access-policy',
    parts: ['access'],
    pillars: ['gateway'],
    title: (plan) => (plan.multiRegionActive ? 'Create global access policy and bind both gateways' : 'Write the access rules and attach them'),
    when: (plan) => has(plan, 'access') && has(plan, 'identity'),
    scope: 'agent',
    after: ['deploy', 'cloudrun-deploy', 'register', 'gateway-out'],
    why: (plan) =>
      plan.multiRegionActive
        ? 'Creates the global access policy once and binds it to both primary and standby egress gateways.'
        : "A rule for one agent needs that agent's identity, which exists once it is created.",
    sources: ['id-effective-identity', 'gw-llm-access'],
    fixedAtCreate: false,
  },
  {
    id: 'grant-data',
    parts: ['identity'],
    pillars: ['identity'],
    title: (plan) =>
      plan.multiRegionActive && plan.inputs.host === 'runtime'
        ? 'Grant data access via project-wide agent principalSet'
        : 'Give the agent access to Google Cloud data',
    when: (plan) => plan.inputs.googleData && pillarActive(plan, 'identity') && (has(plan, 'identity') || plan.inputs.host !== 'runtime'),
    scope: 'agent',
    after: ['deploy', 'cloudrun-deploy', 'wif-external'],
    why: (plan) => {
      if (plan.inputs.authzModel === 'user-obo') {
        return plan.multiRegionActive && plan.inputs.host === 'runtime'
          ? 'Grants baseline IAM roles to the project-wide agent principalSet while preserving user-delegated On-Behalf-Of (OBO) tokens for downstream data.'
          : 'Grants minimal baseline agent IAM roles; user-delegated On-Behalf-Of (OBO) tokens authorize downstream per-user data reads and writes.';
      }
      return plan.multiRegionActive && plan.inputs.host === 'runtime'
        ? 'Grants least-privilege data roles once to the project-wide agent principalSet covering both primary and standby regions.'
        : "Grants name the agent's identity.";
    },
    sources: (plan) => (plan.multiRegionActive && plan.inputs.host === 'runtime' ? ['id-principalset'] : ['id-principal-format']),
    fixedAtCreate: false,
  },
  {
    id: 'apigee-gateway',
    parts: [],
    pillars: ['gateway', 'guardrails', 'tools'],
    title: (plan) => {
      if (isPerRegion('apigee-gateway', plan)) {
        if (plan.apigeeExtProc) return withDualRegion(plan, 'Attach Apigee extension');
        if (plan.apigeeInPath && !plan.apigeeEdgeAtIngress) return withDualRegion(plan, 'Deploy Apigee proxies');
        return withDualRegion(plan, 'Configure Apigee Gateway');
      }
      if (plan.apigeeExtProc) return 'Attach Apigee extension processor to the egress gateway';
      if (plan.apigeeInPath && !plan.apigeeEdgeAtIngress) return 'Deploy in-path Apigee MCP and API tool proxies';
      return 'Configure Apigee AI Gateway';
    },
    when: (plan) => active(plan, 'apigee-edge'),
    scope: 'project',
    after: ['apis', 'roles', 'gateway-out'],
    why: (plan) => {
      if (plan.apigeeExtProc) {
        return 'Evaluates outbound model, tool, and Model Context Protocol (MCP) calls for rate limits, burst smoothing, and prompt safety without forwarding traffic.';
      }
      if (plan.apigeeInPath) {
        return 'Fronts tools and Model Context Protocol (MCP) APIs with Apigee proxies for payload filtering (ParsePayload), product quotas, and mediated backend auth.';
      }
      return 'Enforces API product quotas, token limits, and Model Armor policies at the Apigee gateway.';
    },
    sources: (plan) => {
      if (plan.apigeeExtProc) {
        return ['alt-gw-apigee-extproc', 'apigee-extproc-no-forward', 'apigee-extproc-policies-supported', 'gw-egress-max-4-policies', 'arm-one-layer'];
      }
      if (plan.apigeeInPath) {
        return ['alt-gw-apigee-when', 'apigee-mcp-discovery-proxy', 'apigee-mcp-product-filter', 'apigee-google-auth-target', 'c-apigee-backend-only', ...(plan.multiRegionActive ? /** @type {SourceId[]} */ (['apigee-xlb-auto-failover', 'ha-apigee-sla', 'kms-exact-same-location']) : [])];
      }
      return ['alt-gw-apigee-when', 'alt-gw-apigee-token-quota', 'arm-one-layer'];
    },
    fixedAtCreate: false,
  },
  {
    id: 'direct-armor',
    parts: [],
    pillars: ['guardrails'],
    title: (plan) =>
      isPerRegion('direct-armor', plan)
        ? withDualRegion(plan, 'Configure Direct Armor')
        : plan.multiRegionActive && plan.scopes?.['model-armor']?.kind === 'multi-region'
          ? 'Create shared multi-region Model Armor template'
          : 'Create Model Armor template and call direct sanitize API',
    when: (plan) => active(plan, 'model-armor') && pillarOpt(plan, 'guardrails') === 'guard-direct-armor',
    scope: 'project',
    after: ['apis', 'armor-template'],
    why: (plan) =>
      isPerRegion('direct-armor', plan)
        ? 'Screens prompts and model responses through regional Model Armor templates in both regions.'
        : plan.multiRegionActive && plan.scopes?.['model-armor']?.kind === 'multi-region'
          ? 'Screens prompts and model responses through one shared us or eu multi-region Model Armor template.'
          : 'Screens prompts and model responses directly via Model Armor REST endpoints.',
    sources: (plan) => [
      'alt-arm-direct-sanitize-prompt',
      'alt-arm-direct-sanitize-response',
      'arm-cmd-template-create',
      ...(plan.multiRegionActive && plan.scopes?.['model-armor']?.kind === 'multi-region'
        ? /** @type {SourceId[]} */ (['ha-ma-multiregions', 'arm-no-global-ops'])
        : []),
    ],
    fixedAtCreate: false,
  },
  {
    id: 'governance-engine',
    parts: ['governance'],
    pillars: ['guardrails'],
    title: (plan) => (plan.multiRegionActive ? withDualRegion(plan, 'Enable action-rules engine') : 'Switch on the action-rules engine'),
    when: (plan) => active(plan, 'semantic-gov'),
    scope: 'project',
    after: ['gateway-out', 'network'],
    why: 'The engine is linked to the egress gateway.',
    sources: ['gov-gateway-first'],
    fixedAtCreate: false,
  },
  {
    id: 'governance-policy',
    parts: ['governance'],
    pillars: ['guardrails'],
    title: (plan) => (plan.multiRegionActive ? withDualRegion(plan, 'Write action rules') : 'Write the action rules'),
    when: (plan) => active(plan, 'semantic-gov'),
    scope: 'agent',
    after: ['governance-engine', 'deploy'],
    why: (plan) => {
      if (plan.inputs.authzModel === 'hitl-policy') {
        return plan.multiRegionActive
          ? 'Creates semantic governance rules in both regions and pairs them with Human-in-the-Loop (HITL) code confirmation before writes.'
          : 'Attaches semantic governance rules to the agent alongside deterministic Human-in-the-Loop (HITL) code confirmation before writes.';
      }
      return plan.multiRegionActive
        ? 'Creates semantic governance rule sets referencing the regional agent entries in both regions.'
        : "A rule set names the agent's entry in the approved list.";
    },
    sources: ['gov-cmd-agents-list'],
    fixedAtCreate: false,
  },
  {
    id: 'publish-ge',
    parts: [],
    pillars: ['deploy'],
    title: () => 'Add the agent to Gemini Enterprise',
    when: (plan) => plan.inputs.callers === 'ge',
    scope: 'agent',
    after: ['deploy', 'cloudrun-deploy'],
    why: 'The app registers an agent that already exists.',
    sources: ['ge-cmd-register-body'],
    fixedAtCreate: false,
  },
  {
    id: 'genai-eval',
    parts: [],
    pillars: ['eval'],
    title: (plan) => {
      if (isPerRegion('genai-eval', plan)) return withDualRegion(plan, 'Configure Online Monitors');
      return plan.inputs.evalMode === 'online-offline'
        ? 'Run Gen AI offline evaluation and online trace monitors'
        : 'Evaluate agent traces with Vertex AI Gen AI evaluation';
    },
    when: (plan) => active(plan, 'eval-engine') && pillarOpt(plan, 'eval') !== 'eval-byo-oss',
    scope: 'agent',
    after: ['deploy', 'cloudrun-deploy', 'otlp-telemetry'],
    why: (plan) =>
      plan.inputs.evalMode === 'online-offline'
        ? 'Runs CI/CD regression simulations and asynchronously scores sampled Cloud Trace spans every 10 minutes.'
        : 'Runs simulated conversations and scores multi-turn task success and tool use.',
    sources: (plan) =>
      plan.inputs.evalMode === 'online-offline'
        ? [
            'eval-cmd-run-inference',
            'eval-cmd-evaluate',
            'alt-eval-genai-client',
            'eval-telemetry-required',
            'eval-adk-env',
            'eval-online-what',
            'eval-online-loop',
            'eval-online-outputs',
            'eval-online-privilege',
            'eval-cmd-alert-metric',
            ...(plan.multiRegionActive ? /** @type {SourceId[]} */ (['eval-online-regional-resource']) : []),
          ]
        : ['eval-cmd-run-inference', 'eval-cmd-evaluate', 'alt-eval-genai-client', 'eval-telemetry-required', 'eval-adk-env'],
    fixedAtCreate: false,
  },
  {
    id: 'oss-eval-ci',
    parts: [],
    pillars: ['eval'],
    title: (plan) =>
      pillarOpt(plan, 'eval') === 'eval-hybrid-vertex-oss'
        ? 'Configure Hybrid CI/CD evaluation (RAGAS / DeepEval + regional Vertex AI judge)'
        : 'Configure Open-Source CI/CD evaluation (RAGAS / DeepEval with regional Gemini judge)',
    when: (plan) =>
      active(plan, 'eval-engine') &&
      (pillarOpt(plan, 'eval') === 'eval-byo-oss' || pillarOpt(plan, 'eval') === 'eval-hybrid-vertex-oss'),
    scope: 'agent',
    after: ['deploy', 'cloudrun-deploy', 'genai-eval'],
    why: 'Runs RAGAS or DeepEval Retrieval-Augmented Generation (RAG) assertions in Continuous Integration / Continuous Delivery (CI/CD) using a regional Vertex AI Gemini judge.',
    sources: ['eval-offline-what', 'c-eval-oss', 'c-eval-hybrid', 'c-eval-ci-gate'],
    fixedAtCreate: false,
  },
  {
    id: 'multiregion-failover',
    parts: [],
    pillars: ['resilience', 'deploy', 'gateway'],
    title: (plan) => `Configure dual-region failover (${plan.inputs.region} and ${secondaryRegion(plan)})`,
    when: (plan) => plan.multiRegionActive,
    scope: 'project',
    after: [
      'deploy',
      'cloudrun-deploy',
      'gateway-in',
      'gateway-out',
      'armor-template',
      'armor-attach',
      'auth-provider',
      'access-policy',
      'alb-armor-ingress',
      'gke-ha-ingress',
      'apigee-gateway',
      'memory-sessions',
    ],
    why: 'Pairs primary and standby regional deployments behind global load balancing and durable state for cross-region failover.',
    sources: multiregionFailoverSources,
    fixedAtCreate: false,
  },
  {
    id: 'verify',
    parts: [],
    pillars: ['eval'],
    title: () => 'Check that it works',
    when: () => true,
    scope: 'agent',
    after: [], // every other step except `enforce`; filled in by buildSteps
    why: 'It reads back what the earlier steps created.',
    sources: [],
    fixedAtCreate: false,
  },
  {
    id: 'enforce',
    parts: ['gatewayOut'],
    pillars: ['gateway'],
    title: (plan) =>
      plan.multiRegionActive
        ? withDualRegion(plan, 'Enforce egress gateways')
        : 'Switch the egress gateway from watch-only to enforcing',
    when: (plan) => plan.watchOnly && has(plan, 'identity'),
    scope: 'project',
    after: ['verify'],
    why: (plan) =>
      plan.multiRegionActive
        ? 'Switches both primary and standby egress gateways from watch-only to enforcing after logs verify all allowed traffic.'
        : 'Only after the logs show that every call the agent needs is allowed.',
    sources: ['dry-discover-endpoints', 'dry-iap-enforce-by-removing'],
    fixedAtCreate: false,
  },
]);

/** All 41 StepIds in catalogue order. @type {readonly StepId[]} */
export const STEP_IDS = Object.freeze(CATALOGUE.map((entry) => entry.id));

/**
 * Terraform resource names the documentation gives, by step, each with the fact whose quote holds it.
 * @type {Readonly<Partial<Record<StepId, readonly { name: string, fact: SourceId }[]>>>}
 */
export const TERRAFORM = Object.freeze({
  'gateway-out': [
    { name: 'google_network_services_agent_gateway', fact: 'gw-tf-gateway-egress' },
    { name: 'google_network_services_authz_extension', fact: 'az-tf-extension' },
    { name: 'google_network_security_authz_policy', fact: 'az-tf-policy' },
  ],
  'gateway-in': [{ name: 'google_network_services_agent_gateway', fact: 'gw-tf-gateway-ingress' }],
  deploy: [{ name: 'google_vertex_ai_reasoning_engine', fact: 'rt-cmd-tf-resource' }],
  register: [{ name: 'google_agent_registry_service', fact: 'reg-cmd-tf-service' }],
  'access-policy': [
    { name: 'google_iam_project_access_policy', fact: 'uap-cmd-tf-policy' },
    { name: 'google_iam_projects_policy_binding', fact: 'uap-cmd-tf-binding' },
  ],
});

/* ------------------------------------------------------------------ templates */

/** @type {Template[]} */
const templates = [];

/**
 * Registers one template. The page link is the page of the first fact listed.
 * @param {string} id
 * @param {StepId} step
 * @param {Command['tool']} tool
 * @param {SourceId[]} sources
 * @param {string} code
 * @param {string} [file]
 * @param {SourceId} [page]   for a fragment that is only closing brackets: the fact whose page it comes from
 */
function t(id, step, tool, sources, code, file, page) {
  const first = sources[0] ?? page;
  if (!first) throw new Error(`Template ${id} lists no fact`);
  /** @type {Template} */
  const template = { id, step, tool, code: code.replace(/^\n/, '').replace(/\n$/, ''), sources, url: urlOf(first) };
  if (file) template.file = file;
  templates.push(template);
}

const raw = String.raw;
const D = '$'; // lets a template hold a literal ${...} shell variable

// --- apis
t('apis.gateway', 'apis', 'gcloud', ['gw-cmd-enable-apis'], raw`
gcloud services enable \
    compute.googleapis.com \
    networksecurity.googleapis.com \
    networkservices.googleapis.com \
    iam.googleapis.com \
    iap.googleapis.com \
    agentregistry.googleapis.com \
    --project=PROJECT_ID
`);
t('apis.registry', 'apis', 'gcloud', ['reg-cmd-enable-api'], raw`
gcloud services enable agentregistry.googleapis.com \
    --project=PROJECT_ID
`);
t('apis.access', 'apis', 'gcloud', ['uap-cmd-enable-apis'], raw`
gcloud services enable \
    agentregistry.googleapis.com \
    aiplatform.googleapis.com \
    iam.googleapis.com \
    networkservices.googleapis.com
`);
t('apis.armor', 'apis', 'gcloud', ['arm-cmd-enable-api'], raw`
gcloud services enable modelarmor.googleapis.com
`);
t('apis.governance', 'apis', 'gcloud', ['gov-cmd-apis'], raw`
gcloud services enable \
    aiplatform.googleapis.com \
    agentregistry.googleapis.com \
    networkservices.googleapis.com \
    networksecurity.googleapis.com \
    compute.googleapis.com \
    dns.googleapis.com \
    --project=PROJECT_ID
`);
t('apis.telemetry', 'apis', 'gcloud', ['obs-cmd-enable-apis'], raw`
gcloud services enable aiplatform.googleapis.com serviceusage.googleapis.com telemetry.googleapis.com logging.googleapis.com monitoring.googleapis.com cloudtrace.googleapis.com
`);
t('apis.gke', 'apis', 'gcloud', ['gwh-cmd-gke-apis'], raw`
gcloud services enable \
    agentregistry.googleapis.com \
    certificatemanager.googleapis.com \
    gkehub.googleapis.com \
    iap.googleapis.com \
    modelarmor.googleapis.com \
    networksecurity.googleapis.com \
    networkservices.googleapis.com \
    privateca.googleapis.com \
    serviceextensions.googleapis.com
`);

// --- roles
t('roles.armor-in', 'roles', 'gcloud', ['arm-cmd-role-ingress-callout', 'arm-cmd-role-ingress-user'], raw`
# Screening at the front door: roles for the Agent Runtime service agent.
gcloud projects add-iam-policy-binding AGENT_RUNTIME_PROJECT_ID \
    --member=serviceAccount:service-AGENT_RUNTIME_PROJECT_NUMBER@gcp-sa-aiplatform-re.iam.gserviceaccount.com \
    --role=roles/modelarmor.calloutUser
gcloud projects add-iam-policy-binding MODEL_ARMOR_PROJECT_ID \
    --member=serviceAccount:service-AGENT_RUNTIME_PROJECT_NUMBER@gcp-sa-aiplatform-re.iam.gserviceaccount.com \
    --role=roles/modelarmor.user
`);
t('roles.governance', 'roles', 'gcloud', ['gov-cmd-project-num', 'gov-cmd-service-identity', 'gov-cmd-role-network-admin', 'gov-cmd-role-dns-admin'], raw`
# Action rules: network and DNS roles for the platform's service account.
export PROJECT_NUM=$(gcloud projects describe PROJECT_ID --format="value(projectNumber)")

gcloud beta services identity create \
    --service=aiplatform.googleapis.com \
    --project=PROJECT_ID

gcloud projects add-iam-policy-binding PROJECT_ID \
    --member="serviceAccount:service-${D}{PROJECT_NUM}@gcp-sa-aiplatform.iam.gserviceaccount.com" \
    --role="roles/compute.networkAdmin"

gcloud projects add-iam-policy-binding PROJECT_ID \
    --member="serviceAccount:service-${D}{PROJECT_NUM}@gcp-sa-aiplatform.iam.gserviceaccount.com" \
    --role="roles/dns.admin"
`);

// --- network
t('network.attachment', 'network', 'gcloud', ['gov-cmd-net-attachment'], raw`
# This command is printed on the action-rules set-up page, not on the gateway pages.
gcloud compute network-attachments create NETWORK_ATTACHMENT_NAME \
    --region=LOCATION \
    --subnets=SUBNET_NAME \
    --connection-preference=ACCEPT_AUTOMATIC \
    --project=PROJECT_ID
`);
t('network.template-yaml', 'network', 'file', ['gwn-cmd-template-yaml', 'gwn-cmd-template-name'], raw`
name: projects/AGENT_GATEWAY_PROJECT_NUMBER/locations/LOCATION/agentConnectivityTemplates/CONNECTIVITY_TEMPLATE_NAME
accessPath: AGENT_TO_ANYWHERE
deploymentModel: CENTRALIZED
egressNetworkConfig:
  networkAttachment: projects/NETWORK_ATTACHMENT_PROJECT_NUMBER/regions/NETWORK_ATTACHMENT_REGION/networkAttachments/NETWORK_ATTACHMENT_NAME
# The same snippet has these optional settings:
#   dnsPeeringConfig:
#     domains:
#       - DOMAIN_NAME
#     targetNetwork: projects/TARGET_VPC_PROJECT_ID/global/networks/TARGET_VPC_NETWORK_NAME
#   vpcEgress: VPC_EGRESS_MODE
#   tlsConfig:
#     trustConfig: projects/AGENT_GATEWAY_PROJECT_NUMBER/locations/LOCATION/trustConfigs/TRUST_CONFIG_NAME
#     additionalRoots: ADDITIONAL_ROOTS_OPTION
`, 'agw-connectivity-template.yaml');
t('network.template-import', 'network', 'gcloud', ['gwn-cmd-template-import'], raw`
gcloud network-services agent-connectivity-templates import CONNECTIVITY_TEMPLATE_NAME \
    --source="agw-connectivity-template.yaml" \
    --location=LOCATION
`);

// --- armor-template
t('armor.endpoint', 'armor-template', 'gcloud', ['arm-cmd-endpoint-override'], raw`
gcloud config set api_endpoint_overrides/modelarmor "https://modelarmor.LOCATION.rep.googleapis.com/"
`);
t('armor.template', 'armor-template', 'gcloud', ['arm-cmd-template-create', 'arm-cmd-flag-rai', 'arm-cmd-flag-sdp-basic', 'arm-cmd-flag-pi', 'arm-cmd-flag-url', 'arm-cmd-flag-logging'], raw`
# This template inspects and blocks from the start.
# Google recommends starting in inspect-only, which is useful only with logging on.
# The documentation gives two places to set the mode. Check both pages before you change it.
gcloud model-armor templates create TEMPLATE_ID --project=PROJECT_ID --location=LOCATION \
    --rai-settings-filters='[{ "filterType": "HATE_SPEECH", "confidenceLevel": "MEDIUM_AND_ABOVE" },{ "filterType": "HARASSMENT", "confidenceLevel": "MEDIUM_AND_ABOVE" },{ "filterType": "SEXUALLY_EXPLICIT", "confidenceLevel": "MEDIUM_AND_ABOVE" }]' \
    --basic-config-filter-enforcement=enabled  \
    --pi-and-jailbreak-filter-settings-enforcement=enabled \
    --pi-and-jailbreak-filter-settings-confidence-level=HIGH \
    --malicious-uri-filter-settings-enforcement=enabled \
    --template-metadata-log-operations \
    --template-metadata-log-sanitize-operations
`);

// --- gateway-out
t('gateway-out.yaml', 'gateway-out', 'file', ['gw-cmd-egress-yaml'], raw`
name: AGENT_GATEWAY_NAME
protocols:
  - MCP
googleManaged:
  governedAccessPath: AGENT_TO_ANYWHERE
registries:
  - AGENT_REGISTRY_PATH
`, 'my-agent-gateway-egress.yaml');
t('gateway-out.import', 'gateway-out', 'gcloud', ['gw-cmd-egress-import'], raw`
gcloud network-services agent-gateways import AGENT_GATEWAY_NAME \
 --source="my-agent-gateway-egress.yaml" \
 --location=LOCATION
`);
t('gateway-out.yaml-vpc', 'gateway-out', 'file', ['gwn-cmd-gateway-field'], raw`
name: AGENT_GATEWAY_NAME
protocols:
  - MCP
googleManaged:
  governedAccessPath: AGENT_TO_ANYWHERE
agentConnectivityTemplate: projects/AGENT_GATEWAY_PROJECT_NUMBER/locations/LOCATION/agentConnectivityTemplates/CONNECTIVITY_TEMPLATE_NAME
registries:
  - AGENT_REGISTRY_PATH
`, 'my-agent-gateway-vpc-egress.yaml');
t('gateway-out.import-vpc', 'gateway-out', 'gcloud', ['gwn-cmd-gateway-import'], raw`
gcloud network-services agent-gateways import AGENT_GATEWAY_NAME \
    --source="my-agent-gateway-vpc-egress.yaml" \
    --location=LOCATION
`);
t('gateway-out.check-watch', 'gateway-out', 'file', ['az-cmd-iap-ext', 'dry-cmd-iap'], raw`
# Watch-only: the door watches and logs; it blocks nothing yet.
name: AUTHORIZATION_EXTENSION_NAME
service: iap.googleapis.com
failOpen: false
timeout: 1s
metadata:
  iapPolicyVersion: "V2"
  iamEnforcementMode: "DRY_RUN"
`, 'iap-request-authz-extension.yaml');
t('gateway-out.check-import', 'gateway-out', 'gcloud', ['az-cmd-iap-ext-import', 'az-cmd-iap-ext-import-nobeta'], raw`
# Another page prints this import without "beta":
#   gcloud service-extensions authz-extensions import my-iap-request-authz-ext \ --source=iap-request-authz-extension.yaml \ --location=LOCATION
gcloud beta service-extensions authz-extensions import AUTHORIZATION_EXTENSION_NAME \
  --source=iap-request-authz-extension.yaml \
  --location=LOCATION
`);
t('gateway-out.policy', 'gateway-out', 'file', ['az-cmd-iap-policy', 'az-cmd-policy-target'], raw`
name: AUTHORIZATION_POLICY_NAME
target:
  resources:
    - "projects/PROJECT_ID/locations/LOCATION/agentGateways/AGENT_GATEWAY_NAME"
policyProfile: REQUEST_AUTHZ
action: CUSTOM
customProvider:
  authzExtension:
    resources:
      - "projects/PROJECT_ID/locations/LOCATION/authzExtensions/AUTHORIZATION_EXTENSION_NAME"
`, 'iap-request-authz-policy.yaml');
t('gateway-out.policy-import', 'gateway-out', 'gcloud', ['az-cmd-iap-policy-import'], raw`
gcloud network-security authz-policies import AUTHORIZATION_POLICY_NAME \
  --source=iap-request-authz-policy.yaml \
  --location=LOCATION
`);

// --- gateway-in
t('gateway-in.yaml', 'gateway-in', 'file', ['gw-cmd-ingress-yaml'], raw`
name: AGENT_GATEWAY_NAME
protocols:
  - MCP
googleManaged:
  governedAccessPath: CLIENT_TO_AGENT
`, 'my-agent-gateway-ingress.yaml');
t('gateway-in.import', 'gateway-in', 'gcloud', ['gw-cmd-ingress-import'], raw`
gcloud network-services agent-gateways import AGENT_GATEWAY_NAME \
 --source="my-agent-gateway-ingress.yaml" \
 --location=LOCATION
`);

// --- armor-attach
t('armor-attach.describe-sa', 'armor-attach', 'gcloud', ['az-cmd-ma-describe-sa'], raw`
# Retrieve the Google-managed tenant Service Extensions service account for the egress gateway.
gcloud network-services agent-gateways describe AGENT_GATEWAY_NAME \
    --location=LOCATION \
    --project=PROJECT_ID \
    --format="value(agentGatewayCard.serviceExtensionsServiceAccount)"
`);
t('armor-attach.roles-out', 'armor-attach', 'gcloud', ['arm-cmd-role-egress-callout', 'arm-cmd-role-egress-consumer', 'arm-cmd-role-egress-user'], raw`
# Screening at the exit door: roles for the Service Extensions tenant service agent from describe above.
gcloud projects add-iam-policy-binding GATEWAY_PROJECT_ID \
    --member=serviceAccount:service-TENANT_PROJECT_NUMBER@gcp-sa-dep.iam.gserviceaccount.com \
    --role=roles/modelarmor.calloutUser
gcloud projects add-iam-policy-binding GATEWAY_PROJECT_ID \
    --member=serviceAccount:service-TENANT_PROJECT_NUMBER@gcp-sa-dep.iam.gserviceaccount.com \
    --role=roles/serviceusage.serviceUsageConsumer
gcloud projects add-iam-policy-binding MODEL_ARMOR_PROJECT_ID \
    --member=serviceAccount:service-TENANT_PROJECT_NUMBER@gcp-sa-dep.iam.gserviceaccount.com \
    --role=roles/modelarmor.user
`);
t('armor-attach.ext', 'armor-attach', 'file', ['az-cmd-ma-ext', 'az-cmd-ma-ext-templates'], raw`
name: my-ma-content-authz-ext
service: modelarmor.LOCATION.rep.googleapis.com
metadata:
  model_armor_settings: '[
    {
    "response_template_id": "projects/MODEL_ARMOR_PROJECT_ID/locations/LOCATION/templates/TEMPLATE_ID",
    "request_template_id": "projects/MODEL_ARMOR_PROJECT_ID/locations/LOCATION/templates/TEMPLATE_ID"
    }
  ]'
failOpen: false
timeout: 1s
`, 'ma-content-authz-extension.yaml');
t('armor-attach.ext-import', 'armor-attach', 'gcloud', ['az-cmd-ma-ext-import'], raw`
gcloud service-extensions authz-extensions import my-ma-content-authz-ext \
   --source=ma-content-authz-extension.yaml \
   --location=LOCATION
`);
t('armor-attach.policy-out', 'armor-attach', 'file', ['az-cmd-ma-policy', 'az-cmd-ma-policy-rule', 'az-cmd-policy-target'], raw`
# Screening for the exit door.
name: my-ma-content-authz-policy
target:
  resources:
    - "projects/PROJECT_ID/locations/LOCATION/agentGateways/AGENT_GATEWAY_NAME"
policyProfile: CONTENT_AUTHZ
action: CUSTOM
customProvider:
  authzExtension:
    resources:
      - "projects/PROJECT_ID/locations/LOCATION/authzExtensions/my-ma-content-authz-ext"
httpRules:
  - to:
      operations: [ { "paths": [ { "prefix": "/" } ] } ]
    when: >
      request.headers['content-type'] == 'application/json' ||
      request.headers['content-type'].startsWith('text/')
`, 'ma-content-authz-policy.yaml');
t('armor-attach.policy-in', 'armor-attach', 'file', ['az-cmd-ma-policy', 'az-cmd-policy-target'], raw`
# Screening for the front door.
name: my-ma-content-authz-policy
target:
  resources:
    - "projects/PROJECT_ID/locations/LOCATION/agentGateways/AGENT_GATEWAY_NAME"
policyProfile: CONTENT_AUTHZ
action: CUSTOM
customProvider:
  authzExtension:
    resources:
      - "projects/PROJECT_ID/locations/LOCATION/authzExtensions/my-ma-content-authz-ext"
`, 'ma-content-authz-policy.yaml');
t('armor-attach.policy-import', 'armor-attach', 'gcloud', ['az-cmd-ma-policy-import'], raw`
gcloud network-security authz-policies import my-ma-content-authz-policy \
  --source=ma-content-authz-policy.yaml \
  --location=LOCATION
`);
t('armor-attach.floor-settings', 'armor-attach', 'gcloud', ['arm-cmd-floor-enable', 'arm-cmd-floor-block'], raw`
# Native Gemini model calls bypass the egress gateway; enable project floor settings inline screening:
gcloud model-armor floorsettings update \
    --full-uri=projects/PROJECT_ID/locations/global/floorSetting \
    --add-integrated-services=VERTEX_AI \
    --vertex-ai-enforcement-type=INSPECT_AND_BLOCK
`);

// --- auth-provider
t('auth.api-key', 'auth-provider', 'gcloud', ['am-cmd-create-api-key'], raw`
# For an outside service that takes a key or password.
gcloud agent-identity auth-providers create AUTH_PROVIDER_NAME \
    --project="PROJECT_ID" \
    --location="LOCATION" \
    --api-key="API_KEY"
`);
t('auth.2lo', 'auth-provider', 'gcloud', ['am-cmd-create-2lo'], raw`
# For an outside service that supports OAuth between machines (2-legged OAuth).
gcloud agent-identity auth-providers create AUTH_PROVIDER_NAME \
    --location="LOCATION" \
    --two-legged-oauth-client-id="CLIENT_ID" \
    --two-legged-oauth-client-secret="CLIENT_SECRET" \
    --two-legged-oauth-token-url="TOKEN_URL"
`);
t('auth.3lo', 'auth-provider', 'gcloud', ['am-cmd-create-3lo', 'am-cmd-callback-uri'], raw`
# For acting as the person who asked (3-legged OAuth).
# Callback address to register with the outside service's OAuth client:
#   https://agentidentitycredentials.googleapis.com/v1/projects/PROJECT_ID/locations/LOCATION/authProviders/AUTH_PROVIDER_NAME/oauthcallback
gcloud agent-identity auth-providers create AUTH_PROVIDER_NAME \
    --project="PROJECT_ID" \
    --location="LOCATION" \
    --three-legged-oauth-client-id="CLIENT_ID" \
    --three-legged-oauth-client-secret="CLIENT_SECRET" \
    --three-legged-oauth-authorization-url="AUTHORIZATION_URL" \
    --three-legged-oauth-token-url="TOKEN_URL" \
    --three-legged-oauth-default-continue-uri="DEFAULT_CONTINUE_URI"
`);

// --- agent-roles
t('agent-roles.grant', 'agent-roles', 'gcloud', ['id-cmd-principalset-project', 'id-cmd-grant-baseline'], raw`
# Grant all agents in a project the following role
# The page's own example uses --role=roles/serviceusage.serviceUsageConsumer
gcloud RESOURCE_TYPE add-iam-policy-binding RESOURCE_ID \
--member="principalSet://agents.global.org-ORGANIZATION_ID.system.id.goog/attribute.platformContainer/aiplatform/projects/PROJECT_NUMBER" \
--role="ROLE_NAME"
`);

// --- telemetry
t('telemetry.langchain', 'telemetry', 'python', ['obs-cmd-enable-tracing-flag'], raw`
from vertexai.agent_engines import LangchainAgent
agent = LangchainAgent(
    model=model, # Required.
    tools=[get_exchange_rate], # Optional.
    enable_tracing=True, # [New] Optional.
)
`);

// --- deploy (Python fragments, joined in this order)
t('deploy.client', 'deploy', 'python', ['rt-cmd-client-agentplatform', 'rt-cmd-client-vertexai'], raw`
import agentplatform
from agentplatform import types
# Mandatory for cross-project deployment and for use of the framework-specific templates.
client = agentplatform.Client(project=GCP_PROJECT, location=GCP_REGION)
# The set-up page still prints the older name for the same client:
#   client = vertexai.Client( # For service interactions via client.agent_engines project="PROJECT_ID", location="LOCATION", )
`);
t('deploy.req-langchain', 'deploy', 'python', ['fw-cmd-req-langchain'], raw`
# Packages the deploy page lists for LangChain: "google-cloud-aiplatform[agent_engines,langchain]",
`);
t('deploy.req-langgraph', 'deploy', 'python', ['fw-cmd-req-langgraph'], raw`
# Packages the deploy page lists for LangGraph: "google-cloud-aiplatform[agent_engines,langgraph]",
`);
t('deploy.req-ag2', 'deploy', 'python', ['fw-cmd-req-ag2'], raw`
# Packages the deploy page lists for AG2: "google-cloud-aiplatform[agent_engines,ag2]",
`);
t('deploy.req-llamaindex', 'deploy', 'python', ['fw-cmd-req-llamaindex'], raw`
# Packages the deploy page lists for LlamaIndex: "google-cloud-aiplatform[agent_engines,llama_index]",
`);
t('deploy.cmek-key', 'deploy', 'python', [], raw`
# The fully qualified key name
kms_key_name = "projects/PROJECT_ID/locations/LOCATION/keyRings/KEY_RING/cryptoKeys/KEY_NAME"
`, undefined, 'rt-cmd-opt-cmek');
t('deploy.call', 'deploy', 'python', ['gw-cmd-deploy-call'], raw`
remote_agent = client.runtimes.create(
  agent=local_agent,
  config={
`);
t('deploy.door-out', 'deploy', 'python', ['gw-cmd-deploy-egress'], raw`
      # The page prints the gateway name without quotes. They are added here.
      "agent_gateway_config": {
        "agent_to_anywhere_config": {"agent_gateway": projects/AGENT_GATEWAY_PROJECT_ID/locations/REGION/agentGateways/AGENT_GATEWAY_TO_ANYWHERE_NAME}
      },
`);
t('deploy.door-in', 'deploy', 'python', ['gw-cmd-deploy-ingress'], raw`
      # The page prints the gateway name without quotes. They are added here.
      "agent_gateway_config": {
        "client_to_agent_config": {"agent_gateway": projects/PROJECT_ID/locations/REGION/agentGateways/AGENT_GATEWAY_CLIENT_TO_AGENT_NAME}
      },
`);
// Both doors: the page shows each key in its own example. The two lines are copied from those examples.
t('deploy.door-both', 'deploy', 'python', ['gw-cmd-deploy-ingress'], raw`
      # The page prints the gateway names without quotes. They are added here.
      # The page shows each door in its own example; this block holds both keys.
      "agent_gateway_config": {
        "agent_to_anywhere_config": {"agent_gateway": projects/AGENT_GATEWAY_PROJECT_ID/locations/REGION/agentGateways/AGENT_GATEWAY_TO_ANYWHERE_NAME},
        "client_to_agent_config": {"agent_gateway": projects/PROJECT_ID/locations/REGION/agentGateways/AGENT_GATEWAY_CLIENT_TO_AGENT_NAME}
      },
`);
t('deploy.identity', 'deploy', 'python', ['gw-cmd-deploy-identity'], raw`
      "identity_type": types.IdentityType.AGENT_IDENTITY,
`);
t('deploy.cmek', 'deploy', 'python', ['rt-cmd-opt-cmek'], raw`
      "encryption_spec": {"kms_key_name": kms_key_name},
`);
t('deploy.env-door', 'deploy', 'python', ['gw-cmd-deploy-env'], raw`
      # https://docs.cloud.google.com/gemini-enterprise-agent-platform/scale/runtime/agent-identity#opt-out-caa
      "env_vars": {
        "GOOGLE_API_PREVENT_AGENT_TOKEN_SHARING_FOR_GCP_SERVICES": False,
      }
`);
t('deploy.env-records', 'deploy', 'python', ['obs-cmd-env-telemetry', 'obs-cmd-env-semconv', 'obs-cmd-env-content', 'obs-consent'], raw`
      "env_vars": {
        # Activity records: traces, logs and measurements, without prompt or reply text.
        "GOOGLE_CLOUD_AGENT_ENGINE_ENABLE_TELEMETRY": "true",
        # To record prompt and reply text as well, uncomment the next two lines.
        # Ensure you have any necessary end user consents, notices, and data handling policies in place for your collection of this information.
        # "OTEL_SEMCONV_STABILITY_OPT_IN": "gen_ai_latest_experimental",
        # "OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT": "EVENT_ONLY",
      }
`);
t('deploy.env-door-records', 'deploy', 'python', ['gw-cmd-deploy-env', 'obs-cmd-env-telemetry', 'obs-cmd-env-semconv', 'obs-cmd-env-content', 'obs-consent'], raw`
      # https://docs.cloud.google.com/gemini-enterprise-agent-platform/scale/runtime/agent-identity#opt-out-caa
      "env_vars": {
        "GOOGLE_API_PREVENT_AGENT_TOKEN_SHARING_FOR_GCP_SERVICES": False,
        # Activity records: traces, logs and measurements, without prompt or reply text.
        "GOOGLE_CLOUD_AGENT_ENGINE_ENABLE_TELEMETRY": "true",
        # To record prompt and reply text as well, uncomment the next two lines.
        # Ensure you have any necessary end user consents, notices, and data handling policies in place for your collection of this information.
        # "OTEL_SEMCONV_STABILITY_OPT_IN": "gen_ai_latest_experimental",
        # "OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT": "EVENT_ONLY",
      }
`);
t('deploy.tail', 'deploy', 'python', [], raw`
  },
)
`, undefined, 'gw-cmd-deploy-call');
t('deploy.cloudrun', 'cloudrun-deploy', 'gcloud', ['gwh-cmd-run-deploy', 'gwh-cmd-run-env', 'id-cmd-cloud-run-flags', 'reg-cmd-cloud-run-agent-flag'], raw`
gcloud beta run deploy SERVICE_NAME \
 --image=IMAGE_URL \
 --network=VPC_NETWORK_NAME \
 --subnet=VPC_SUBNET_NAME \
 --vpc-egress=all \
 --functional-type=agent \
 --identity-type=agent-identity \
 --ambient-networking \
 --set-env-vars="GOOGLE_API_USE_CLIENT_CERTIFICATE=false,GOOGLE_API_USE_MTLS_ENDPOINT=never" \
 --region=REGION \
 --project=PROJECT_ID
`);
t('cloudrun.multiregion', 'cloudrun-deploy', 'gcloud', ['ha-run-multiregion-cmd'], raw`
gcloud run deploy SERVICE_NAME \
    --image=IMAGE_URL \
    --regions=REGIONS
`);

// --- v2 alternative steps
t('secret.env', 'secret-manager', 'python', ['rt-cmd-opt-secret-env'], raw`
# Expose a Secret Manager secret as an environment variable in the Agent Runtime deploy config.
"secret_env": {
    "CLOUD_SQL_CREDENTIALS_SECRET": {"secret": SECRET_ID, "version": SECRET_VERSION_ID},
}
`);
t('direct-armor.prompt', 'direct-armor', 'rest', ['alt-arm-direct-sanitize-prompt'], raw`
# Screen a user prompt at the regional Model Armor endpoint.
curl -X POST \
  -H "Authorization: Bearer $(gcloud auth print-access-token)" \
  -H "Content-Type: application/json" \
  -d REQUEST_BODY \
  "https://modelarmor.LOCATION.rep.googleapis.com/v1/projects/PROJECT_ID/locations/LOCATION/templates/TEMPLATE_ID:sanitizeUserPrompt"
`);
t('direct-armor.response', 'direct-armor', 'rest', ['alt-arm-direct-sanitize-response'], raw`
# Screen a model response at the regional Model Armor endpoint.
curl -X POST \
  -H "Authorization: Bearer $(gcloud auth print-access-token)" \
  -H "Content-Type: application/json" \
  -d REQUEST_BODY \
  "https://modelarmor.LOCATION.rep.googleapis.com/v1/projects/PROJECT_ID/locations/LOCATION/templates/TEMPLATE_ID:sanitizeModelResponse"
`);
t('otlp.endpoint', 'otlp-telemetry', 'file', ['alt-obs-otlp-url'], raw`
# Documented OTLP Telemetry API endpoint URL: https://telemetry.googleapis.com
# Java/JVM system property example from docs (Python OpenTelemetry SDKs set OTEL_EXPORTER_OTLP_ENDPOINT="https://telemetry.googleapis.com"):
-Dotel.exporter.otlp.endpoint=https://telemetry.googleapis.com
`, 'otel.properties');
t('eval.run', 'genai-eval', 'python', ['eval-cmd-run-inference'], raw`
traces = client.evals.run_inference(
    agent=my_agent,
    src=eval_dataset,
    config={"user_simulator_config": {"max_turn": 5}}
)
`);
t('eval.score', 'genai-eval', 'python', ['eval-cmd-evaluate'], raw`
eval_result = client.evals.evaluate(
    traces=traces,
    metrics=[ "MULTI_TURN_TASK_SUCCESS", "MULTI_TURN_TOOL_USE_QUALITY" ]
)
`);
t('eval.alert', 'byo-siem-export', 'gcloud', ['eval-cmd-alert-policy'], raw`
# Optional: create a Cloud Monitoring quality alert alongside SIEM log export.
gcloud monitoring policies create --policy-from-file="policy.yaml"
`);
t('eval.ragas', 'oss-eval-ci', 'python', ['eval-offline-what'], raw`
# Offline evaluation allows you to measure the performance, safety, and quality of your agents by analyzing historical data captured during development or production.
# Customer BYO CI/CD snippet (not in Google Cloud docs): JUDGE_REASON
from langchain_google_vertexai import ChatVertexAI, VertexAIEmbeddings
from ragas import evaluate as ragas_evaluate
from ragas.metrics import context_precision, context_recall, faithfulness

judge_llm = ChatVertexAI(model_name="gemini-2.5-flash", project=GCP_PROJECT, location=JUDGE_LOCATION)
judge_embeddings = VertexAIEmbeddings(model_name="text-embedding-005", project=GCP_PROJECT, location=JUDGE_LOCATION)
ragas_result = ragas_evaluate(dataset=eval_dataset, metrics=[faithfulness, context_precision, context_recall], llm=judge_llm, embeddings=judge_embeddings)
`);

// --- v3 enterprise workbench templates (memory-sessions, sandbox-env)
t('ses.create-instance', 'memory-sessions', 'python', ['ses-cmd-create-instance'], raw`
# Create an empty Agent Runtime instance to host Sessions (no agent code deployment needed).
remote_agent = client.runtimes.create(
    config={
        "display_name": "My Session Store",
    }
)
`);
t('ses.session-service', 'memory-sessions', 'python', ['ses-cmd-session-service'], raw`
# Connect your ADK Runner to Agent Platform Sessions.
session_service = VertexAiSessionService(
    project="PROJECT_ID",
    location="LOCATION",
    agent_engine_id="AGENT_ENGINE_ID"
)
`);
t('mem.create', 'memory-sessions', 'python', ['mem-cmd-create'], raw`
# Create a standalone Memory Bank instance with default settings.
memory_bank = client.memory_banks.create(
    config={
        "display_name": "My Memory Bank",
    }
)
`);
t('mem.memory-service', 'memory-sessions', 'python', ['mem-cmd-memory-service'], raw`
# Connect your agent to a Memory Bank instance.
memory_service = VertexAiMemoryBankService(
    project="PROJECT_ID",
    location="LOCATION",
    agent_engine_id="MEMORY_BANK_ID",
)
`);
t('sb.code-create', 'sandbox-env', 'python', ['sb-cmd-code-create'], raw`
# Code Execution sandbox config spec (attach to an Agent Runtime instance):
spec={"code_execution_environment": {}},
`);
t('sb.shell-create', 'sandbox-env', 'python', ['sb-cmd-shell-create'], raw`
# Shell sandbox config spec (GA; attach to an Agent Runtime instance):
spec={"shell_environment": {}},
`);
t('sb.subnet', 'sandbox-env', 'gcloud', ['sb-cmd-subnet'], raw`
gcloud compute networks subnets create sandbox-psc-subnet \
    --network=YOUR_VPC \
    --range=10.0.0.0/28 \
    --region=REGION
`);
t('sb.network-attachment', 'sandbox-env', 'gcloud', ['sb-cmd-network-attachment'], raw`
gcloud compute networks network-attachments create sandbox-egress-na \
    --region=REGION \
    --connection-preference=ACCEPT_AUTOMATIC \
    --subnets=sandbox-psc-subnet
`);
t('sb.router', 'sandbox-env', 'gcloud', ['sb-cmd-router'], raw`
gcloud compute routers create sandbox-egress-router \
    --network=YOUR_VPC --region=REGION
`);
t('sb.nat', 'sandbox-env', 'gcloud', ['sb-cmd-nat'], raw`
gcloud compute routers nats create sandbox-egress-nat \
    --router=sandbox-egress-router --region=REGION \
    --nat-external-ip-pool=sandbox-egress-ip \
    --nat-custom-subnet-ip-ranges=sandbox-psc-subnet
`);
t('sb.firewall-allow', 'sandbox-env', 'gcloud', ['sb-cmd-firewall-allow'], raw`
gcloud compute network-firewall-policies rules create 1000 \
    --firewall-policy=sandbox-egress-policy --global-firewall-policy \
    --direction=EGRESS --action=allow --layer4-configs=tcp:443 \
    --dest-fqdns=api.partner.example.com
`);
t('sb.firewall-deny', 'sandbox-env', 'gcloud', ['sb-cmd-firewall-deny'], raw`
gcloud compute network-firewall-policies rules create 65000 \
    --firewall-policy=sandbox-egress-policy --global-firewall-policy \
    --direction=EGRESS --action=deny --layer4-configs=all \
    --dest-ip-ranges=0.0.0.0/0
`);
t('sb.egress-config', 'sandbox-env', 'python', ['sb-cmd-egress-config'], raw`
# Template config field bridging sandbox egress into your VPC network attachment:
"network_attachment": "projects/PROJECT_ID/regions/REGION/networkAttachments/sandbox-egress-na",
`);

// --- rag-grounding
t('rag.sdk-connect', 'rag-grounding', 'python', ['rag-sdk-connect'], raw`
# Connect Gemini or your agent to a Vertex AI RAG Engine corpus (roles/aiplatform.user).
rag_retrieval_tool = genai_types.Tool(
    retrieval=genai_types.Retrieval(
        vertex_rag_store=genai_types.VertexRagStore(
            rag_resources=[
                genai_types.VertexRagStoreRagResource(
                    rag_corpus=rag_corpus.name,
                )
            ],
        )
    )
)
`);

// --- register
t('register.mcp', 'register', 'gcloud', ['reg-cmd-register-mcp'], raw`
gcloud agent-registry services create SERVER_NAME \
    --project=PROJECT_ID \
    --location=REGION \
    --display-name="DISPLAY_NAME" \
    --mcp-server-spec-type=tool-spec \
    --mcp-server-spec-content=toolspec.json \
    --interfaces=url=SERVER_URL,protocolBinding=PROTOCOL
`);
t('register.a2a', 'register', 'gcloud', ['reg-cmd-register-a2a'], raw`
gcloud agent-registry services create AGENT_NAME \
    --project=PROJECT_ID \
    --location=REGION \
    --display-name="DISPLAY_NAME" \
    --agent-spec-type=a2a-agent-card \
    --agent-spec-content=agent-card.json
`);
t('register.endpoint', 'register', 'gcloud', ['reg-cmd-register-endpoint'], raw`
gcloud agent-registry services create ENDPOINT_NAME \
    --project=PROJECT_ID \
    --location=REGION \
    --display-name="DISPLAY_NAME" \
    --endpoint-spec-type=no-spec \
    --interfaces=url=ENDPOINT_URL,protocolBinding=PROTOCOL
`);

// --- auth-binding
t('auth-binding.grant', 'auth-binding', 'gcloud', ['am-cmd-grant-user'], raw`
gcloud agent-identity auth-providers add-iam-policy-binding AUTH_PROVIDER_NAME \
    --project="PROJECT_ID" \
    --location="LOCATION" \
    --role="roles/agentidentity.user" \
    --member="principal://agents.global.org-ORGANIZATION_ID.system.id.goog/resources/aiplatform/projects/PROJECT_NUMBER/locations/LOCATION/reasoningEngines/ENGINE_ID"
`);
t('auth-binding.binding', 'auth-binding', 'gcloud', ['am-cmd-binding'], raw`
gcloud agent-registry bindings create BINDING_NAME \
    --project=PROJECT_ID \
    --location=REGION \
    --display-name="DISPLAY_NAME" \
    --source-identifier="SOURCE_ID" \
    --target-identifier="TARGET_ID" \
    --auth-provider-binding="projects/PROJECT_ID/locations/REGION/authProviders/AUTH_PROVIDER_ID"
`);

// --- access-policy (JSON fragments of one rules file, then create and attach)
t('access.rules-open', 'access-policy', 'file', ['uap-cmd-rule-json', 'id-cmd-principal-runtime', 'gw-cmd-allowlist-1', 'gw-cmd-allowlist-2', 'gw-cmd-allowlist-3'], raw`
[
  {
    "description": "Allow the agent to reach Google's own hosts and its model",
    "effect": "ALLOW",
    "principals": [
      "principal://agents.global.org-ORGANIZATION_ID.system.id.goog/resources/aiplatform/projects/PROJECT_NUMBER/locations/LOCATION/reasoningEngines/AGENT_ENGINE_ID"
    ],
    "operation": {
      "permissions": ["iap.googleapis.com/resources.egressViaIAP"]
    },
    "conditions": {
      "iap.googleapis.com": {
        "expression": "(destination.is_registered == false) && (destination.unregistered.host in ['agentregistry.googleapis.com', 'logging.googleapis.com', 'logging.mtls.googleapis.com', 'telemetry.googleapis.com', 'telemetry.mtls.googleapis.com', 'cloudtrace.googleapis.com', 'cloudtrace.mtls.googleapis.com', 'monitoring.googleapis.com', 'monitoring.mtls.googleapis.com', 'secretmanager.googleapis.com', 'secretmanager.mtls.googleapis.com', 'cloudresourcemanager.googleapis.com', 'cloudresourcemanager.mtls.googleapis.com', 'iamcredentials.googleapis.com', 'iamcredentials.mtls.googleapis.com', 'aiplatform.googleapis.com', 'aiplatform.mtls.googleapis.com', 'REGION-aiplatform.googleapis.com', 'REGION-aiplatform.mtls.googleapis.com', 'aiplatform.REGION.rep.googleapis.com'])"
      }
    }
  }
`, 'agent-access-policy.json');
t('access.rules-open-mr', 'access-policy', 'file', ['uap-cmd-rule-json', 'id-cmd-principal-runtime', 'gw-cmd-allowlist-1', 'gw-cmd-allowlist-2', 'gw-cmd-allowlist-3'], raw`
[
  {
    "description": "Allow both regional agent runtimes to reach Google's own hosts and model",
    "effect": "ALLOW",
    "principals": [
      "principal://agents.global.org-ORGANIZATION_ID.system.id.goog/resources/aiplatform/projects/PROJECT_NUMBER/locations/LOCATION/reasoningEngines/AGENT_ENGINE_ID",
      "principal://agents.global.org-ORGANIZATION_ID.system.id.goog/resources/aiplatform/projects/PROJECT_NUMBER/locations/SECONDARY_REGION/reasoningEngines/STANDBY_AGENT_ENGINE_ID"
    ],
    "operation": {
      "permissions": ["iap.googleapis.com/resources.egressViaIAP"]
    },
    "conditions": {
      "iap.googleapis.com": {
        "expression": "((destination.is_registered == false) && (destination.unregistered.host in ['agentregistry.googleapis.com', 'logging.googleapis.com', 'logging.mtls.googleapis.com', 'telemetry.googleapis.com', 'telemetry.mtls.googleapis.com', 'cloudtrace.googleapis.com', 'cloudtrace.mtls.googleapis.com', 'monitoring.googleapis.com', 'monitoring.mtls.googleapis.com', 'secretmanager.googleapis.com', 'secretmanager.mtls.googleapis.com', 'cloudresourcemanager.googleapis.com', 'cloudresourcemanager.mtls.googleapis.com', 'iamcredentials.googleapis.com', 'iamcredentials.mtls.googleapis.com', 'aiplatform.googleapis.com', 'aiplatform.mtls.googleapis.com', 'REGION-aiplatform.googleapis.com', 'REGION-aiplatform.mtls.googleapis.com', 'aiplatform.REGION.rep.googleapis.com'])) || ((destination.is_registered == false) && (destination.unregistered.host in ['SECONDARY_REGION-aiplatform.googleapis.com', 'SECONDARY_REGION-aiplatform.mtls.googleapis.com', 'aiplatform.SECONDARY_REGION.rep.googleapis.com']))"
      }
    }
  }
`, 'agent-access-policy.json');
t('access.rules-listed', 'access-policy', 'file', ['uap-cmd-rule-json', 'id-cmd-principal-runtime', 'uap-cmd-expr-registry'], raw`
  ,
  {
    "description": "Allow the agent to reach the destinations on the approved list",
    "effect": "ALLOW",
    "principals": [
      "principal://agents.global.org-ORGANIZATION_ID.system.id.goog/resources/aiplatform/projects/PROJECT_NUMBER/locations/LOCATION/reasoningEngines/AGENT_ENGINE_ID"
    ],
    "operation": {
      "permissions": ["iap.googleapis.com/resources.egressViaIAP"]
    },
    "conditions": {
      "iap.googleapis.com": {
        "expression": "destination.is_registered == true && destination.agent_registry.location == 'us-central1'"
      }
    }
  }
`, 'agent-access-policy.json');
t('access.rules-listed-mr', 'access-policy', 'file', ['uap-cmd-rule-json', 'id-cmd-principal-runtime', 'uap-cmd-expr-registry'], raw`
  ,
  {
    "description": "Allow both regional agent runtimes to reach primary and standby approved destinations",
    "effect": "ALLOW",
    "principals": [
      "principal://agents.global.org-ORGANIZATION_ID.system.id.goog/resources/aiplatform/projects/PROJECT_NUMBER/locations/LOCATION/reasoningEngines/AGENT_ENGINE_ID",
      "principal://agents.global.org-ORGANIZATION_ID.system.id.goog/resources/aiplatform/projects/PROJECT_NUMBER/locations/SECONDARY_REGION/reasoningEngines/STANDBY_AGENT_ENGINE_ID"
    ],
    "operation": {
      "permissions": ["iap.googleapis.com/resources.egressViaIAP"]
    },
    "conditions": {
      "iap.googleapis.com": {
        "expression": "(destination.is_registered == true && destination.agent_registry.location == 'us-central1') || (destination.is_registered == true && destination.agent_registry.location == 'SECONDARY_REGION')"
      }
    }
  }
`, 'agent-access-policy.json');
t('access.rules-close', 'access-policy', 'file', [], raw`
]
`, 'agent-access-policy.json', 'uap-cmd-rule-json');
t('access.create', 'access-policy', 'gcloud', ['uap-cmd-create', 'gw-cmd-sessions-url', 'gw-cmd-memories-url'], raw`
# If the agent uses Sessions or Memory Bank, add these addresses to the rules file first:
#   https://REGION-aiplatform.googleapis.com/API_VERSION/projects/PROJECT_ID/locations/REGION/reasoningEngines/RESOURCE_ID/sessions
#   https://REGION-aiplatform.googleapis.com/API_VERSION/projects/PROJECT_ID/locations/REGION/reasoningEngines/RESOURCE_ID/memories
gcloud iam access-policies create POLICY_NAME \
    --details-rules=POLICY_FILE \
    --project=PROJECT_ID \
    --location=global
`);
t('access.bind', 'access-policy', 'gcloud', ['uap-cmd-bind', 'uap-cmd-target-gateway'], raw`
# The rules are attached to the exit door: //networkservices.googleapis.com/projects/PROJECT_ID/locations/LOCATION/agentGateways/GATEWAY_NAME
gcloud iam policy-bindings create BINDING_NAME \
    --policy="projects/PROJECT_ID/locations/global/accessPolicies/POLICY_NAME" \
    --target-resource="TARGET_RESOURCE" \
    --project=PROJECT_ID \
    --location=global
`);

// --- grant-data
t('grant-data.identity', 'grant-data', 'gcloud', ['id-cmd-effective-identity'], raw`
# Read the agent's identity.
gcloud ai reasoning-engines describe RESOURCE_ID \
    --project=PROJECT_ID \
    --location=LOCATION \
    --format="value(spec.effectiveIdentity)"
`);
t('grant-data.grant', 'grant-data', 'gcloud', ['id-cmd-grant-role'], raw`
# Run once for each data resource and role the agent needs.
gcloud RESOURCE_TYPE add-iam-policy-binding RESOURCE_ID \
    --member="principal://agents.global.org-ORGANIZATION_ID.system.id.goog/resources/aiplatform/projects/PROJECT_NUMBER/locations/LOCATION/reasoningEngines/AGENT_ENGINE_ID" \
    --role="ROLE_NAME" \
# (the page prints a trailing backslash after the role; nothing follows it)
`);
t('grant-data.principalset', 'grant-data', 'gcloud', ['id-cmd-principalset-project'], raw`
# Dual-region Runtime: grant IAM data roles once using the project-wide agent principalSet:// covering both regions.
gcloud RESOURCE_TYPE add-iam-policy-binding RESOURCE_ID \
    --member="principalSet://agents.global.org-ORGANIZATION_ID.system.id.goog/attribute.platformContainer/aiplatform/projects/PROJECT_NUMBER" \
    --role="ROLE_NAME"
`);

// --- governance-engine
t('governance.engine', 'governance-engine', 'gcloud', ['gov-cmd-engine-google'], raw`
gcloud beta ai semantic-governance-policy-engine update \
--location=LOCATION \
--project=PROJECT_ID \
--gateway-config="name='GATEWAY_NAME',network=NETWORK_NAME,subnetwork=SUBNETWORK_NAME,dns-zone-name=DNS_NAME"
`);
t('governance.describe', 'governance-engine', 'gcloud', ['gov-cmd-engine-describe'], raw`
# Read the engine's DNS hostname (dnsRecord) from the output. The next file uses it.
gcloud beta ai semantic-governance-policy-engine describe \
    --location=LOCATION \
    --project=PROJECT_ID
`);
t('governance.ext', 'governance-engine', 'file', ['gov-cmd-ext-yaml'], raw`
name: AUTHZ_EXTENSION_NAME
service: SGP_DNS_HOSTNAME
authority: SGP_DNS_HOSTNAME
failOpen: false
loadBalancingScheme: LOAD_BALANCING_SCHEME_UNSPECIFIED
`, 'authz-ext.yaml');
t('governance.ext-import', 'governance-engine', 'gcloud', ['gov-cmd-ext-import'], raw`
gcloud service-extensions authz-extensions import AUTHZ_EXTENSION_NAME \
    --source=authz-ext.yaml \
    --location=LOCATION \
    --project=PROJECT_ID
`);
t('governance.policy', 'governance-engine', 'file', ['gov-cmd-policy-head', 'gov-cmd-policy-when', 'gov-cmd-policy-tail'], raw`
name: AUTHZ_POLICY_NAME
target:
  loadBalancingScheme: LOAD_BALANCING_SCHEME_UNSPECIFIED
  resources:
  - projects/PROJECT_ID/locations/LOCATION/agentGateways/AGENT_GATEWAY_NAME
httpRules:
- to:
    operations:
    - paths:
      - prefix: /
  when: "!request.headers['content-type'].startsWith('application/grpc') && (request.path.contains(':generateContent') || request.path.contains(':rawPredict') || request.path.contains('/v1/messages') || request.path.contains('/chat/completions'))"
action: CUSTOM
policyProfile: CONTENT_AUTHZ
customProvider:
  authzExtension:
    resources:
    - projects/PROJECT_ID/locations/LOCATION/authzExtensions/AUTHZ_EXTENSION_NAME
`, 'authz-policy.yaml');
t('governance.policy-import', 'governance-engine', 'gcloud', ['gov-cmd-policy-import'], raw`
gcloud network-security authz-policies import AUTHZ_POLICY_NAME \
    --source=authz-policy.yaml \
    --location=LOCATION \
    --project=PROJECT_ID
`);

// --- governance-policy
t('governance.agents-list', 'governance-policy', 'gcloud', ['gov-cmd-agents-list'], raw`
# Find the agent's entry in the approved list.
gcloud alpha agent-registry agents list \
    --project=PROJECT_ID \
    --location=LOCATION
`);
t('governance.endpoint', 'governance-policy', 'gcloud', ['gov-cmd-endpoint-override'], raw`
gcloud config set api_endpoint_overrides/aiplatform \
    https://LOCATION-aiplatform.googleapis.com/
`);
t('governance.rule', 'governance-policy', 'gcloud', ['gov-cmd-policy-create', 'gov-cmd-flag-agent', 'gov-cmd-flag-constraint'], raw`
# One rule set for the whole agent. NLC_TEXT is your rule in plain language.
gcloud beta ai semantic-governance-policies create POLICY_ID \
    --location=LOCATION \
    --display-name="DISPLAY_NAME" \
    --description="DESCRIPTION" \
    --agent=projects/PROJECT_ID/locations/LOCATION/agents/AGENT_ID \
    --natural-language-constraint="NLC_TEXT" \
    --project=PROJECT_ID
`);

// --- publish-ge
t('publish.register', 'publish-ge', 'rest', ['ge-cmd-register-url', 'ge-cmd-register-body'], raw`
curl -X POST \
  -H "Authorization: Bearer $(gcloud auth print-access-token)" \
  -H "Content-Type: application/json" \
  -H "X-Goog-User-Project: PROJECT_ID" \
  "https://ENDPOINT_LOCATION-discoveryengine.googleapis.com/v1alpha/projects/PROJECT_ID/locations/global/collections/default_collection/engines/APP_ID/assistants/default_assistant/agents" \
  -d '{
    "displayName": "DISPLAY_NAME",
    "description": "DESCRIPTION",
    "adkAgentDefinition": {
      "provisionedReasoningEngine": {
        "reasoningEngine": "projects/PROJECT_ID/locations/RESOURCE_LOCATION/reasoningEngines/RESOURCE_ID"
      }
    }
  }'
`);

// --- verify
t('verify.binding', 'verify', 'rest', ['gw-cmd-verify-binding'], raw`
# Shows the doors the agent is bound to. "null" means the binding failed.
curl -s -X GET \
  -H "Authorization: Bearer $(gcloud auth print-access-token)" \
  "https://REGION-aiplatform.googleapis.com/v1/projects/AGENT_RUNTIME_PROJECT_ID/locations/REGION/reasoningEngines/RESOURCE_ID" \
  | jq '.spec.deploymentSpec.agentGatewayConfig'
`);
t('verify.query', 'verify', 'rest', ['rt-cmd-query-rest'], raw`
# A test question, as printed on the page. Change the message to suit your agent.
curl -X POST \
 -H "Authorization: Bearer $(gcloud auth print-access-token)" \
 -H "Content-Type: application/json; charset=utf-8" \
 -d '{
 "class_method": "async_stream_query",
 "input": {
 "user_id": "terraform_test_user",
 "message": "What is the temperature in Seattle?"
 }
 }' \
 "https://${D}{LOCATION}-aiplatform.googleapis.com/v1/projects/${D}{PROJECT_ID}/locations/${D}{LOCATION}/reasoningEngines/${D}{REASONING_ENGINE_ID}:streamQuery?alt=sse"
`);
t('verify.denied', 'verify', 'gcloud', ['uap-cmd-verify-denied'], raw`
# Calls the access rules turned down.
gcloud logging read \
    'protoPayload.serviceName="iap.googleapis.com" AND protoPayload.authorizationInfo.permission="iap.resources.egressViaIAP" AND protoPayload.status.code!=0' \
    --project=PROJECT_ID \
    --limit=20
`);

// --- enforce
t('enforce.check', 'enforce', 'file', ['az-cmd-iap-ext'], raw`
# The same file as before, without the watch-only line.
name: AUTHORIZATION_EXTENSION_NAME
service: iap.googleapis.com
failOpen: false
timeout: 1s
metadata:
  iapPolicyVersion: "V2"
`, 'iap-request-authz-extension.yaml');
t('enforce.import', 'enforce', 'gcloud', ['dry-cmd-enforce-import'], raw`
gcloud service-extensions authz-extensions import EXTENSION_NAME \
    --source=iap-request-authz-extension.yaml \
    --location=LOCATION
`);

/**
 * Raw command templates, before substitution (SPEC 10.3).
 * @type {readonly Template[]}
 */
export const TEMPLATES = Object.freeze(templates.map((template) => Object.freeze(template)));

/** @type {Map<string, Template>} */
const TEMPLATE_BY_ID = new Map(TEMPLATES.map((template) => [template.id, template]));

/* ------------------------------------------------------------------ notes (no command) */

const NO_COMMAND = 'The documentation gives no command for this step.';

/**
 * Sentences printed where the documentation gives no command. `{host}` is replaced by the host's name.
 * @type {Readonly<Record<string, { text: string, sources: SourceId[] }>>}
 */
export const NOTES = Object.freeze({
  'apis.runtime': {
    text: `${NO_COMMAND} Switch these on in the console: the platform API, Cloud Storage, Cloud Logging, Cloud Monitoring, Telemetry, Cloud Trace and Resource Manager.`,
    sources: ['rt-apis'],
  },
  'apis.auth': {
    text: `${NO_COMMAND} The vault's service to switch on is agentidentity.googleapis.com.`,
    sources: ['id-api-agentidentity'],
  },
  'apis.ge': {
    text: `${NO_COMMAND} Switch on the Discovery Engine API.`,
    sources: ['ge-api'],
  },
  'roles.deployer': {
    text: `${NO_COMMAND} Ask your administrator for the Agent Platform User role (roles/aiplatform.user) on the project.`,
    sources: ['rt-role-user'],
  },
  'roles.access': {
    text: `${NO_COMMAND} Writing and attaching access rules takes the Access Policy Admin role (roles/iam.accessPolicyAdmin).`,
    sources: ['uap-role-author'],
  },
  'roles.auth': {
    text: `${NO_COMMAND} Managing vault entries takes the Agent Identity Editor role (roles/agentidentity.editor).`,
    sources: ['am-role-editor'],
  },
  'roles.registry': {
    text: `${NO_COMMAND} Listing destinations takes the Agent Registry API Editor role (roles/agentregistry.editor).`,
    sources: ['reg-role-editor'],
  },
  'network.attachment': {
    text: 'The gateway pages give no command for the network attachment. It accepts connections automatically (--connection-preference=ACCEPT_AUTOMATIC). Its subnet is at least a /28 and has Private Google Access on.',
    sources: ['gwn-attach-accept-auto', 'gwn-subnet-28', 'gwn-private-google-access'],
  },
  'access.constraint': {
    text: `${NO_COMMAND} If your organisation enforces constraints/iam.managed.disableAccessPolicyBindings, have it switched off before you attach the rules.`,
    sources: ['uap-cmd-constraint'],
  },
  'access.unlisted': {
    text: 'Your destinations are not on the approved list. Add a rule to the rules file that spells out each address. The page shows the form.',
    sources: ['reg-unregistered-needs-policy', 'uap-cmd-expr-unregistered'],
  },
  'telemetry.langgraph': {
    text: 'Set enable_tracing=True when you develop the LangGraph agent.',
    sources: ['obs-langgraph-flag'],
  },
  'telemetry.custom': {
    text: 'This agent sends its own records in the OpenTelemetry format. The page links to the guide for custom agents.',
    sources: ['obs-custom-otel', 'obs-needs-setup'],
  },
  'deploy.custom': {
    text: 'For your own code, the deploy page gives the same call with source files or a container image in place of the agent object.',
    sources: ['rt-cmd-create-source', 'rt-cmd-create-container'],
  },
  'deploy.cloudrun-identity': {
    text: 'Add this flag to the deploy command for its own identity: --identity-type=agent-identity.',
    sources: ['id-cmd-cloud-run-flags'],
  },
  'deploy.cloudrun-registry': {
    text: 'Add this flag to the deploy command to register it in Agent Registry: --functional-type=agent.',
    sources: ['reg-cmd-cloud-run-agent-flag'],
  },
  'deploy.gke-identity': {
    text: 'Add this annotation to the pod template for its own identity: iam.gke.io/spiffe-identity-type: agent-identity.',
    sources: ['id-cmd-gke-annotation'],
  },
  'deploy.gke-registry': {
    text: 'Add this label to the pod template to register it in Agent Registry: registry.gke.io/functional-type: "AGENT".',
    sources: ['reg-cmd-gke-agent-label'],
  },
  'publish.share': {
    text: 'To let people use the agent in the Gemini Enterprise web app, share it with them. The page links to the steps.',
    sources: ['ge-share'],
  },
  'publish.dual-region': {
    text: 'Gemini Enterprise provisionedReasoningEngine registers a single ReasoningEngine (${PRIMARY_REGION} or ${SECONDARY_REGION}). For multi-region failover, register an Agent-to-Agent (A2A) or custom HTTP endpoint (Preview) fronted by Global External Application Load Balancer and the Cloud Run facade.',
    sources: ['ge-cmd-register-body', 'ge-a2a-any-host', 'ha-alb-serverless-neg', 'ha-run-multiregion-purpose'],
  },
  'publish.a2a': {
    text: 'Register it as an A2A agent (Preview). See the page for the steps.',
    sources: ['ge-a2a-any-host'],
  },
  'verify.logs': {
    text: 'In Logs Explorer, read the egress gateway\'s log with this query:\nresource.type="networkservices.googleapis.com/Gateway"\nresource.labels.location="REGION"\nresource.labels.gateway_name="AGENT_GATEWAY_NAME"',
    sources: ['gw-cmd-log-query'],
  },
  'verify.identity': {
    text: 'Send the agent a test request and read its logs.',
    sources: ['obs-cmd-log-query'],
  },
  'host.cloudrun': {
    text: 'This tool gives full commands for Agent Runtime only. For {host}, follow the set-up page.',
    sources: ['gwh-cmd-run-deploy'],
  },
  'host.gke': {
    text: 'This tool gives full commands for Agent Runtime only. For {host}, follow the set-up page.',
    sources: ['gwh-cmd-gke-apis'],
  },
  'host.other': {
    text: 'This tool gives full commands for Agent Runtime only. For {host}, follow the set-up page.',
    sources: ['gwh-cmd-xc-apis-1'],
  },
  'cloudrun.sa': {
    text: 'Use a dedicated Cloud Run service identity instead of the default Compute Engine service account, which may hold the Editor role.',
    sources: ['alt-id-run-service-identity', 'alt-id-run-avoid-default-sa'],
  },
  'v2.alb-armor-ingress': {
    text: 'The documentation gives no single command for this step. Configure a global external Application Load Balancer with serverless Network Endpoint Group (NEG) backends (at least 99.99% SLA) and Google Cloud Armor (at least 99.99% globally-scoped SLA) for ingress.',
    sources: ['ha-alb-serverless-neg', 'alt-gw-cloud-armor', 'ha-lb-sla', 'ha-armor-sla'],
  },
  'v2.alb-armor-ingress-gke': {
    text: 'The documentation gives no single command for this step. Configure GKE Ingress or GKE Gateway backed by regional GKE clusters with a global external Application Load Balancer (at least 99.99% SLA) and Google Cloud Armor (at least 99.99% globally-scoped SLA) instead of Cloud Run serverless Network Endpoint Groups.',
    sources: ['ha-gke-regional-ha', 'alt-gw-cloud-armor', 'ha-lb-sla', 'ha-armor-sla'],
  },
  'v2.alb-armor-ingress-proxy': {
    text: 'The documentation gives no single command for this step. Configure a global external Application Load Balancer (at least 99.99% SLA) and Google Cloud Armor (at least 99.99% globally-scoped SLA) in front of your regional proxy endpoints.',
    sources: ['alt-gw-cloud-armor', 'ha-lb-sla', 'ha-armor-sla'],
  },
  'v2.alb-failover': {
    text: 'Configure Cloud Run service health with Serverless NEGs for automated cross-region failover and failback.',
    sources: ['ha-run-failover-health'],
  },
  'v2.swp-egress': {
    text: 'The documentation gives no single command for this step. Route outbound Virtual Private Cloud (VPC) traffic through Secure Web Proxy (99.99% SLA), optionally paired with Cloud NAT and Cloud Next Generation Firewall (NGFW).',
    sources: ['alt-gw-swp-egress', 'ha-swp-sla', 'alt-gw-cloud-nat', 'alt-gw-cloud-ngfw'],
  },
  'v2.gke-ha-ingress': {
    text: 'Use a regional GKE cluster (99.95% control plane SLA) to replicate the control plane across zones, with Workload Identity Federation for GKE.',
    sources: ['ha-gke-regional-ha', 'alt-id-gke-wif', 'ha-gke-sla'],
  },
  'v2.gke-mc-gateway': {
    text: 'Deploy a GKE Multi-cluster Gateway using global load balancing (at least 99.99% SLA) for a single entry point across clusters.',
    sources: ['ha-gke-mc-gateway', 'ha-lb-sla'],
  },
  'v2.apigee-gateway-extproc': {
    text: 'Attach Apigee as an out-of-band authorization extension (ext_proc) on your same-region outbound Agent Gateway; client-to-agent gateways support only one content-inspection policy (CONTENT_AUTHZ). Configure a dedicated extension-enabled Apigee environment without a target backend, plus a Private Service Connect (PSC) endpoint, network attachment, and private DNS zone. Create an authorization extension (AuthzExtension) with request and response bodies enabled, plus scoped content-inspection rules (AuthzPolicy using CONTENT_AUTHZ and deployment ?serviceAccount= for Google API calls). Supports rate quotas (Quota), burst smoothing (SpikeArrest), credential checks (VerifyAPIKey and OAuthV2), header transforms (AssignMessage and ExtractVariables), and model-scoped prompt screening (SanitizeUserPrompt) or caching. Agent Gateway still calls backends directly without REST-to-MCP translation (at most four egress authorization policies; enforce Model Armor at one layer only).',
    sources: ['alt-gw-apigee-extproc', 'apigee-extproc-no-forward', 'apigee-extproc-policies-supported', 'gw-egress-max-4-policies', 'arm-one-layer'],
  },
  'v2.apigee-gateway-standalone': {
    text: 'Deploy Apigee at the public or partner API boundary (at least 99.99% SLA in 2+ regions with a dual-region, multi-regional, or global Cloud KMS key; at least 99.9% otherwise) with prompt screening (SanitizeUserPrompt), response screening (SanitizeModelResponse), and token limits (LLMTokenQuota).',
    sources: ['alt-gw-apigee-frontend-or-alb', 'alt-gw-apigee-when', 'alt-gw-apigee-sanitize-prompt', 'alt-gw-apigee-sanitize-response', 'alt-gw-apigee-token-quota', 'ha-apigee-sla'],
  },
  'v2.apigee-mcp-proxy': {
    text: 'Deploy the MCP Discovery proxy (ORG_NAME.mcp.apigee.internal target in SaaS or app=apigee-mcp-server on Hybrid) in a full-featured Apigee environment (Comprehensive). Match the OpenAPI 3.0 endpoint URL (servers.url) to the environment group hostname and assign a deployment service account. Inspect incoming JSON-RPC messages (ParsePayload for JSON-RPC 2.0 and MCP) before credential and quota checks (VerifyAPIKey, OAuthV2, Quota). Group tools in API products (payloadOperationGroup) so Apigee automatically filters the tool list (tools/list). GET Server-Sent Events (SSE) streams return HTTP 405, and API hub insights is unavailable for MCP APIs under VPC-SC. Note potential MCP capacity limits in europe-central2, europe-southwest1, europe-west9, and me-central2.',
    sources: ['apigee-mcp-discovery-proxy', 'apigee-mcp-product-filter', 'apigee-mcp-capacity-regions'],
  },
  'v2.apigee-backend-auth': {
    text: 'On the Apigee backend connection (TargetEndpoint Authentication), mint an OIDC or OAuth token (GoogleIDToken or GoogleAccessToken) using the proxy deployment service account. Enforce Model Armor at one layer only (Agent Gateway or Apigee, not both). Blueprint convention (not in Google Cloud docs): lock VPC firewalls, Cloud Run IAM, or mutual TLS so backends accept only Apigee callers.',
    sources: ['apigee-google-auth-target', 'arm-one-layer', 'c-apigee-backend-only'],
  },
  'v2.apigee-obo-passthrough': {
    text: 'Blueprint convention (not in Google Cloud docs): Apigee terminates agent calls and sends its own proxy service account token by default. Validate and forward an end-user OAuth or OIDC assertion to downstream backends when per-user Access Control Lists (ACLs) or Row-Level Security (RLS) apply. Cookie gotcha: any cookie tool argument replaces the Cookie header as a whole with the bound cookies alone.',
    sources: ['c-apigee-obo-passthrough', 'apigee-google-auth-target', 'apigee-mcp-cookie-gotcha'],
  },
  'v2.secret-manager': {
    text: 'Store external API keys and credentials in Secret Manager (99.95% SLA) as global or regional secrets and grant your runtime service identity access.',
    sources: ['alt-sec-secret-manager', 'ha-secret-sla'],
  },
  'v2.secret-manager-same-project': {
    text: 'On Agent Runtime, secret_env can only reference secrets and versions managed in the same Google Cloud project as the deployed agent.',
    sources: ['rt-secret-same-project'],
  },
  'v2.direct-armor-note': {
    text: 'Call the regional Model Armor sanitizeUserPrompt and sanitizeModelResponse endpoints directly from your Compute application code (real-time streaming supports unlimited tokens; buffered streaming supports up to 10,000 tokens).',
    sources: ['alt-arm-direct-streaming', 'alt-arm-direct-sanitize-prompt'],
  },
  'v2.otlp-telemetry': {
    text: 'Instrument your agent with OpenTelemetry (OTLP) over gRPC or http/protobuf to the Telemetry API URL https://telemetry.googleapis.com so reasoning steps, prompts, and responses are captured in Cloud Trace and Cloud Logging. Set OTEL_EXPORTER_OTLP_ENDPOINT in Python (the -Dotel.exporter.otlp.endpoint example shown in otel.properties is Java/JVM properties syntax).',
    sources: ['alt-obs-otlp-endpoint', 'alt-obs-otlp-url', 'alt-obs-frameworks-otel', 'alt-obs-langgraph-otel'],
  },
  'v2.genai-eval-prereq': {
    text: 'Prerequisites: enable Cloud Trace and export OpenTelemetry prompt and response telemetry (for Agent Development Kit agents set OTEL_SEMCONV_STABILITY_OPT_IN="gen_ai_latest_experimental" and OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT="EVENT_ONLY"), and create at least one agent version in Agent Registry before running simulation.',
    sources: ['eval-offline-needs-runtime-trace', 'eval-online-needs-trace', 'eval-telemetry-required', 'eval-adk-env', 'eval-sim-needs-version'],
  },
  'v2.genai-eval': {
    text: 'Use the Vertex AI Gen AI evaluation service (client.evals) to evaluate generative AI models and arbitrary inference outputs with adaptive rubrics.',
    sources: ['alt-eval-genai-client', 'eval-api'],
  },
  'v2.genai-online-monitor': {
    text: 'Online Trace Monitor (async ~10-minute loop off the live request path): (1) Enable Cloud Trace with OpenTelemetry gen_ai.* spans (ADK: OTEL_SEMCONV_STABILITY_OPT_IN="gen_ai_latest_experimental", OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT="EVENT_ONLY"). (2) Set Online Monitor trace filters, sampling percentage, and max samples per run; results export to Cloud Logging and Cloud Monitoring. (3) Alert on aiplatform.googleapis.com/online_evaluator/scores with gcloud monitoring policies create --policy-from-file="policy.yaml". (4) Restrict OnlineEvaluator creation to project admins because the project service agent (P4SA) can attach to any agent in the project. Console UI targets Agent Runtime; non-Runtime hosts export OTLP traces by convention.',
    sources: [
      'eval-online-needs-trace',
      'eval-online-what',
      'eval-online-loop',
      'eval-online-outputs',
      'eval-cmd-alert-metric',
      'eval-cmd-alert-policy',
      'eval-online-privilege',
      'eval-telemetry-required',
      'eval-adk-env',
      'c-eval-online-non-runtime',
    ],
  },
  'v2.wif-external': {
    text: 'Configure external Workload Identity Federation for AWS, Azure, Active Directory, GitHub/GitLab, OIDC/SAML 2.0 identity providers, or X.509 client certificates so workloads access Google Cloud without service account keys.',
    sources: ['alt-id-wif-external'],
  },
  'access.global-mcp': {
    text: "Google Cloud remote tool servers (Model Context Protocol, MCP) are registered only in the global location rather than a single region, so include destination.agent_registry.location == 'global' alongside '${REGION}' when allowing them.",
    sources: ['reg-google-mcp-global', 'uap-cmd-expr-registry'],
  },
  'access.vertex-search': {
    text: 'When Agent Search is enabled behind a default-deny egress gateway, allowlist the Discovery Engine API (Agent Search) endpoint in your access policy.',
    sources: ['rag-search-grounding', 'gw-egress-default-deny'],
  },
  'access.vertex-search-vpcsc': {
    text: 'When Agent Search is enabled behind a default-deny egress gateway inside a perimeter, allowlist discoveryengine.googleapis.com in your access policy.',
    sources: ['rag-search-vpcsc', 'gw-egress-default-deny'],
  },
  'access.google-apis': {
    text: 'Egress gateway applies default-deny behavior beyond the listed platform endpoints. For Google Cloud data calls, allowlist every Google API host the agent calls in this access policy and confirm in watch-only mode before enforcing.',
    sources: ['gw-egress-default-deny', 'gw-essential-endpoints', 'gw-498-on-bind'],
  },
  'access.apigee-proxy-only': {
    text: 'Because tools and APIs are fronted by in-path Apigee, allowlist the Apigee proxy hostname in this access policy instead of direct backend hosts.',
    sources: ['gw-egress-default-deny', 'apigee-mcp-discovery-proxy', 'c-apigee-backend-only'],
  },
  'access.apigee-extproc-scope': {
    text: 'The out-of-band Apigee check (ext_proc) returns verdicts without forwarding traffic, so keep backend hosts allowlisted in this policy. Egress gateways support at most four authorization policies, evaluating access rules (REQUEST_AUTHZ) before content inspection (CONTENT_AUTHZ).',
    sources: ['apigee-extproc-no-forward', 'gw-egress-max-4-policies'],
  },
  'register.apigee-mcp-sync': {
    text: 'Apigee API hub auto-synchronization of MCP Discovery proxies (Style: MCP, single-version deployments) into Agent Registry is in Preview. If Preview is off, register the Apigee proxy URL manually in Agent Registry instead of backend hosts.',
    sources: ['apigee-hub-registry-preview', 'reg-directory', 'apigee-mcp-discovery-proxy'],
  },
  'access.dual-region': {
    text: 'Authorizes both primary ${PRIMARY_REGION} and standby ${SECONDARY_REGION} Agent Runtime principals and registry locations in one global IAM access policy (location global), then binds each regional egress gateway.',
    sources: ['uap-cmd-bind', 'ha-rt-multiregion-endpoints', 'id-cmd-principal-runtime'],
  },
  'grant-data.multiregion-principalset': {
    text: 'Grant IAM data roles once to the project-wide agent principalSet:// (covering both primary ${PRIMARY_REGION} and standby ${SECONDARY_REGION} Agent Runtime instances) instead of duplicating per-region agent principals.',
    sources: ['id-principalset', 'id-cmd-principalset-project'],
  },
  'grant-data.cloudrun': {
    text: 'Grant least-privilege IAM data roles (such as BigQuery or Vertex AI Search reader roles) to a dedicated custom Cloud Run service account rather than the Compute Engine default service account (which can hold Editor).',
    sources: ['alt-id-run-service-identity', 'alt-id-run-avoid-default-sa', 'id-least-access'],
  },
  'grant-data.gke': {
    text: 'Grant least-privilege IAM data roles to a dedicated Google Cloud service account (or Agent Identity via Workload Identity Federation for GKE) bound to the Pod Kubernetes Service Account.',
    sources: ['alt-id-gke-wif', 'id-gke-annotation', 'id-least-access'],
  },
  'grant-data.other': {
    text: 'Grant least-privilege IAM data roles to the federated Workload Identity Federation principal (or cross-cloud Agent Identity principal) so the external workload receives no static service account key.',
    sources: ['alt-id-wif-external', 'id-cross-cloud', 'id-least-access'],
  },
  'v3.kms-cmek': {
    text: 'Create a Cloud KMS Customer-Managed Encryption Key (CMEK; >=99.99% SLA for service-account operations) before creating Agent Runtime, Memory Bank, or Secret Manager resources, because encryption_spec and Memory Bank encryption settings cannot change after creation.',
    sources: ['kms-overview', 'kms-sla', 'rt-cmek-at-create', 'mem-region-encryption-fixed'],
  },
  'v3.kms-ekm': {
    text: 'Create a Cloud External Key Manager (EKM) key through a supported partner (Fortanix, Futurex, or Thales; HashiCorp Vault is not a Cloud EKM partner). Only listed CMEK services (including Agent Registry, Cloud Logging, Cloud Run, Firestore, GKE, Pub/Sub, Secret Manager, Spanner, and Vertex AI) support EKM.',
    sources: ['kms-ekm-partners', 'kms-ekm-services', 'kms-sla'],
  },
  'v3.hashicorp-vault': {
    text: 'Customer BYO blueprint (not in Google Cloud docs): Google Cloud documentation lists no native HashiCorp Vault integration for Agent Runtime or Auth Manager, and HashiCorp Vault is not a Cloud EKM partner. Authenticate workloads with SPIFFE/OIDC JWT auth matching the agent sub claim, Google Cloud IAM, or Workload Identity Federation, or inject secrets via sidecar, and allowlist the Vault endpoint in the egress gateway.',
    sources: ['gw-egress-default-deny', 'kms-ekm-partners', 'id-oidc-external', 'c-byo-hcv'],
  },
  'v3.byo-idp': {
    text: 'Configure Okta, Microsoft Entra ID, or OIDC/SAML 2.0 federation: use Workforce Identity Federation for human user sign-on (capacity-modeled at 1,000 requests/min/org via sts.googleapis.com/workforce_requests) and Workload Identity Federation for automated non-Google Cloud workloads while keeping Agent Identity on Agent Runtime.',
    sources: ['byo-idp-workforce', 'byo-idp-workforce-vs-workload', 'alt-id-wif-external'],
  },
  'v3.pt-gemini': {
    text: 'Reserve a fixed-term Gemini Provisioned Throughput (PT) subscription for predictable production capacity; deploy a single us or eu multi-region commitment when covering multiple regions inside one jurisdiction.',
    sources: ['mod-pt-overview', 'mod-pt-multiregion'],
  },
  'v3.pt-gemini-regional': {
    text: 'Regional Provisioned Throughput (PT): single-region commitments reserve capacity in both primary ${PRIMARY_REGION} and standby ${SECONDARY_REGION}. Multi-region us or eu commitments are unavailable under single-region residency, VPC Service Controls, or outside US/EU. Pay-as-you-go (PAYG) endpoints need no standby capacity reservation.',
    sources: ['mod-pt-overview', 'mod-pt-when', 'mod-pt-multiregion'],
  },
  'v3.pt-gemini-multiregion-once': {
    text: 'Multi-region Provisioned Throughput (PT): deploy one shared us or eu multi-region PT commitment once across primary ${PRIMARY_REGION} and standby ${SECONDARY_REGION} to eliminate regional silos. Private Google Access (PGA) is unsupported on multi-region model endpoints, so use Private Service Connect (PSC) for private connectivity. Pay-as-you-go (PAYG) endpoints need no standby capacity reservation.',
    sources: ['mod-pt-overview', 'mod-pt-multiregion', 'mod-multiregion-psc'],
  },
  'v3.pt-garden-3p': {
    text: 'Enable project-specific Google Cloud Marketplace entitlements for serverless Model Garden partner APIs (such as Anthropic Claude), and optionally set a Model Garden organization policy to allow vetted models and deny all others.',
    sources: ['mod-claude-maas', 'mod-claude-entitlement', 'mod-garden-org-policy'],
  },
  'v3.memory-external-dr-mr': {
    text: 'Agent Platform Sessions supports us, eu, and global endpoints, yet lacks a published SLA and documented cross-region backup APIs. Multi-regional Runtime also disables Customer-Managed Encryption Keys (CMEK), so Tier 1 uses an external multi-region store. For Agent Development Kit (ADK) conversation sessions, use FirestoreSessionService on Firestore Multi-Region ${FIRESTORE_CONFIG} (>=99.999% SLA). Use Cloud Spanner (${SPANNER_CONFIGS}, >=99.999% SLA) for transactional business state.${RESIDENCY_NOTE} Blueprint convention (not in Google Cloud docs): separate session history from transactional business state.',
    sources: [
      'ha-rt-multiregion-endpoints',
      'ha-vertex-sla-covered',
      'cmek-no-multiregion-runtime',
      'ses-firestore-adk',
      'ha-spanner-sla',
      'ha-firestore-sla',
      'c-rt-no-dr-docs',
    ],
  },
  'v3.memory-external-dr-regional': {
    text: 'Agent Platform Sessions lacks a published SLA and documented cross-region backup APIs, so Tier 1 uses an external durable store. Use regional Cloud Spanner (>=99.99% regional SLA, excluding Stockholm >=99.95%) and Agent Development Kit (ADK) FirestoreSessionService (>=99.99% regional SLA) with standby replication. Blueprint convention (not in Google Cloud docs): separate session history from transactional business state.',
    sources: [
      'ha-vertex-sla-covered',
      'ses-firestore-adk',
      'ha-spanner-sla',
      'ha-firestore-sla',
      'c-rt-no-dr-docs',
    ],
  },
  'v3.sandbox-note': {
    text: 'Computer Use and Shell sandboxes are GA; custom-container sandboxes are also supported. Sandboxes do not inherit parent agent identity credentials, emit no audit logs for inner container processes, and need Private Service Connect interface plus Cloud NAT and Cloud NGFW or Secure Web Proxy for domain allowlisting.',
    sources: ['sb-ga', 'sb-shell-computer-ga', 'sb-no-inherited-identity', 'sb-internet-needs-nat', 'sb-no-inside-audit'],
  },
  'v3.byo-siem': {
    text: 'Configure an aggregated Cloud Logging Log Router sink to Pub/Sub and stream logs via Dataflow to Splunk HEC or the Datadog Logs API. Send OpenTelemetry (OTLP) from a vendor-neutral OpenTelemetry Collector so traces reach Cloud Trace (for Vertex AI Agent Evaluation) alongside third-party APM backends.',
    sources: ['byo-siem-log-router', 'byo-siem-splunk', 'byo-siem-datadog', 'byo-obs-otel-collector', 'eval-online-needs-trace'],
  },
  'v3.rag-engine': {
    text: 'Vertex AI Retrieval-Augmented Generation (RAG) Engine defaults to RagManagedDb (Google-managed Spanner using standard Spanner billing, k-nearest neighbor (KNN) below 10,000 files and approximate nearest neighbor (ANN) above 10,000 files). New projects need allowlisting in us-central1, us-east1, us-east4, and europe-west1; Data Residency and Access Transparency (AXT) are not supported, and Cloud Key Management Service (KMS) Customer-Managed Encryption Keys (CMEK) lock at corpus creation on RagManagedDb only.',
    sources: ['rag-overview', 'rag-regions-allowlist', 'rag-security-controls', 'rag-cmek-limitations', 'rag-vector-db-choices', 'rag-manageddb-spanner'],
  },
  'v3.rag-vertex-search': {
    text: 'The documentation gives no single CLI command for end-to-end setup. Grant roles/discoveryengine.viewer for Grounding with Agent Search (formerly Vertex AI Search; up to 10 data sources, 99.9% Service Level Agreement (SLA)) in global, us, or eu locations with Customer-Managed Encryption Keys (CMEK), allowlist the Discovery Engine API when using a default-deny egress gateway, and enable Preview workforce identity Access Control Lists (ACLs) to filter user-visible documents.',
    sources: ['rag-search-rename', 'rag-search-grounding', 'rag-search-acl', 'rag-search-locations', 'rag-search-cmek', 'rag-search-sla'],
  },
  'v3.rag-vertex-search-vpcsc': {
    text: 'The documentation gives no single CLI command for end-to-end setup. Grant roles/discoveryengine.viewer for Grounding with Agent Search (formerly Vertex AI Search; up to 10 data sources, 99.9% Service Level Agreement (SLA)) in global, us, or eu locations with Customer-Managed Encryption Keys (CMEK) and VPC Service Controls, allowlist discoveryengine.googleapis.com when using a default-deny egress gateway, and enable Preview workforce identity Access Control Lists (ACLs) to filter user-visible documents.',
    sources: ['rag-search-rename', 'rag-search-grounding', 'rag-search-acl', 'rag-search-locations', 'rag-search-cmek', 'rag-search-vpcsc', 'rag-search-sla'],
  },
  'v3.rag-google-search': {
    text: 'The documentation gives no single CLI command for this step. Enable the Grounding with Google Search tool on Gemini requests for live public web knowledge; it covers public Internet pages only, so use Agent Search, Retrieval-Augmented Generation (RAG) Engine, or a database vector store for private enterprise data.',
    sources: ['rag-search-google-grounding', 'rag-search-grounding'],
  },
  'v3.rag-byo-vector': {
    text: 'The documentation gives no single CLI command for this step. Use AlloyDB ScaNN (lower index build time, smaller memory, and higher throughput than graph indexes) with pgvector, Cloud SQL pgvector (0.8.5 on PostgreSQL 13+), or Cloud Spanner Enterprise/Enterprise Plus exact k-nearest neighbor (KNN) and approximate nearest neighbor (ANN) vector indexes when Retrieval-Augmented Generation (RAG) joins operational SQL tables.',
    sources: ['rag-byo-alloydb-pgvector', 'rag-byo-alloydb-scann', 'rag-byo-cloudsql-pgvector', 'rag-byo-spanner-vector'],
  },
  'v3.byo-vector-external': {
    text: 'Customer BYO external vector store (not inside Google Cloud): Vertex AI Retrieval-Augmented Generation (RAG) Engine supports Pinecone (GA) or Weaviate (Preview) via RagVectorDbConfig, or connect directly from your agent. Allowlist the vector endpoint in Agent Gateway or Secure Web Proxy (SWP), store credentials in Secret Manager or Auth Manager, and review Data Residency, VPC Service Controls, and HIPAA boundaries before indexing.',
    sources: ['rag-vector-db-choices', 'gw-egress-default-deny', 'alt-sec-secret-manager', 'c-ext-vector-egress'],
  },
  'v3.oss-eval': {
    text: 'Customer BYO Continuous Integration / Continuous Delivery (CI/CD) snippet (not in Google Cloud docs): RAGAS, DeepEval, TruLens, and Promptfoo score Retrieval-Augmented Generation (RAG) faithfulness, context precision, and recall offline rather than alerting on live Cloud Trace telemetry. Route the Vertex AI Gemini judge to a supported regional, multi-region, or global endpoint matching your residency rules, and pair with Vertex AI Agent Evaluation when online production monitors are needed.',
    sources: ['eval-offline-what', 'c-eval-oss', 'c-eval-hybrid', 'c-eval-oss-online-gap', 'c-eval-ci-gate'],
  },
  'armor.direct-gemini-failclosed': {
    text: 'Agent Gateway Model Armor screens client and tool traffic, not native Gemini calls, and the built-in Gemini integration fails open. For sensitive, regulated, or untrusted traffic, call regional Model Armor REST sanitizeUserPrompt and sanitizeModelResponse endpoints directly from agent code wrapped in fail-closed error handling so prompts and responses never continue unscreened.',
    sources: [
      'arm-egress-llm-openai',
      'arm-direct-generatecontent',
      'arm-direct-fail-open',
      'alt-arm-direct-sanitize-prompt',
      'alt-arm-direct-sanitize-response',
    ],
  },
  'armor.floor-settings': {
    text: 'Gateway Model Armor screens OpenAI-format external model traffic rather than native Gemini calls. Project floor settings can apply Model Armor inline to Gemini models and Google Cloud Model Context Protocol (MCP) servers. Floor settings scan text only (no document or image screening) and default to INSPECT_ONLY mode unless switched to block.',
    sources: ['arm-floor-inline', 'arm-floor-text-only', 'arm-floor-default-inspect', 'arm-egress-llm-openai'],
  },
  'auth-provider.regional-endpoints': {
    text: 'In ${REGION}, Agent Identity Regional endpoint support is No (Yes only in us-central1, us-east1, us-east4, us-east7, us-west1, us-west8, and us or eu multi-regions). Auth providers are not supported in global. Pass --location matching your registered Model Context Protocol (MCP) server and Agent Registry client, or use us or eu multi-region for regional endpoint support.',
    sources: ['id-regional-endpoints', 'am-no-global', 'am-same-region', 'am-cmd-create-api-key', 'am-cmd-create-3lo'],
  },
  'v3.vpcsc-perimeter': {
    text: 'Confirm the project belongs to the VPC Service Controls perimeter before creating the agent or gateways, because an Agent Runtime agent deployed earlier keeps public internet access. On Agent Gateway, configure VPC connectivity in ALL_TRAFFIC egress mode for perimeter enforcement, and plan around the 100 max_instances cap when VPC-SC or PSC-I is active.',
    sources: ['vpcsc-runtime-before-deploy', 'gwn-vpcsc-needs-vpc', 'gwn-vpcsc-all-traffic', 'rt-max-instances-vpcsc', 'rag-search-vpcsc'],
  },
  'armor.egress-tenant-sa': {
    text: 'Grant egress screening roles to the Google-managed tenant project service account returned by agent-gateways describe, not your gateway project number. If domain-restricted sharing (constraints/iam.allowedPolicyMemberDomains) is active, granting roles to that tenant service account fails with FAILED_PRECONDITION.',
    sources: ['arm-role-egress-tenant', 'az-ma-domain-sharing'],
  },
  'v3.dual-region-repeat': {
    text: 'Dual-region mode active: repeat this regional step in both primary ${PRIMARY_REGION} and standby ${SECONDARY_REGION}.',
    sources: ['ha-rt-multiregion-endpoints', 'c-rt-no-dr-docs'],
  },
  'armor.multiregion-template': {
    text: 'Create one Model Armor template once in the us or eu multi-region (detached from gateways, regional residency, and CMEK or EKM; global endpoint is unsupported and docs state no published SLA).',
    sources: ['ha-ma-multiregions', 'arm-no-global-ops', 'ha-vertex-sla-covered'],
  },
  'v2.direct-armor-multiregion': {
    text: 'Use one shared us or eu multi-region Model Armor template across deployments when detached from single-region residency and CMEK or EKM (global endpoint is unsupported; docs state no published SLA).',
    sources: ['ha-ma-multiregions', 'arm-no-global-ops', 'ha-vertex-sla-covered'],
  },
  'auth-provider.multiregion': {
    text: 'Create this Auth Manager provider once in the us or eu multi-region (unsupported in global; docs state no published SLA). Agent Identity us and eu multi-regions are marked Generally Available (GA), while the Agent Identity auth manager is Preview.',
    sources: ['id-multiregion-ga', 'am-no-global', 'am-status-preview'],
  },
  'v3.kms-once': {
    text: 'Create the Cloud KMS key once in global (for global Secret Manager) or in the us or eu multi-region matching the exact location of your encrypted resources.',
    sources: ['kms-exact-same-location', 'kms-sla'],
  },
  'v3.kms-global-secret-cmek-only': {
    text: 'Automatic-replication Secret Manager needs a Customer-Managed Encryption Key (CMEK) in the global Cloud KMS multi-region rather than a regional keyring.',
    sources: ['kms-secret-cmek-global', 'kms-exact-same-location', 'kms-sla'],
  },
  'v3.kms-global-secret-cmek-split': {
    text: 'Global Secret Manager automatic replication needs a separate Customer-Managed Encryption Key (CMEK) in the global Cloud KMS location. Regional Cloud KMS keys encrypt regional resources matching each location.',
    sources: ['kms-secret-cmek-global', 'kms-exact-same-location'],
  },
  'v2.secret-manager-global-once': {
    text: 'Global Secret Manager replicates secret versions automatically worldwide with a 99.95% SLA, so configure once with no standby copy needed.',
    sources: ['kms-secret-replication', 'ha-secret-sla'],
  },
  'v2.secret-manager-global-cmek': {
    text: 'Automatic-replication Secret Manager needs a Cloud KMS Customer-Managed Encryption Key (CMEK) located in global (Cloud EKM does not support global).',
    sources: ['kms-secret-cmek-global', 'kms-secret-cmek'],
  },
  'v3.memory-multiregion-once': {
    text: 'Sessions and Memory Bank support shared us or eu multi-region endpoints when detached from Runtime CMEK and single-region residency (docs state no published SLA or automatic cross-region failover).',
    sources: ['mem-multiregion-pair', 'ha-rt-multiregion-endpoints', 'c-rt-no-dr-docs'],
  },
  'v3.sandbox-multiregion-once': {
    text: 'Code Execution sandboxes without VPC Service Controls network attachments, CMEK, or single-region residency support shared us or eu multi-region endpoints once (docs state no published SLA or cross-region state migration).',
    sources: ['ha-rt-multiregion-endpoints', 'c-rt-no-dr-docs'],
  },
  'v3.rag-vertex-search-once': {
    text: 'Agent Search deploys once in global, us, or eu with a 99.9% API SLA; single-region standby indexes do not exist.',
    sources: ['rag-search-locations', 'rag-search-sla'],
  },
  'v3.rag-byo-dual': {
    text: 'For AlloyDB across two regions, create a secondary cluster in standby ${SECONDARY_REGION} (manual promotion is GA; automatic cross-region failover is Preview).',
    sources: ['alloydb-cross-region-secondary', 'ha-alloydb-sla'],
  },
  'v2.apigee-multiregion': {
    text: 'Deploy Apigee environments across 2 or more regions behind an external load balancer (XLB) that health-checks each region. Enterprise, Plus, or Pay-as-you-go tiers reach >=99.99% SLA only with a dual-region, multi-regional, or global Cloud KMS key. Regional keys, Cloud External Key Manager (EKM), and default encryption stay at >=99.9% SLA (Standard is >=99%).',
    sources: ['apigee-xlb-auto-failover', 'ha-apigee-sla', 'kms-exact-same-location'],
  },
  'v2.genai-online-regional': {
    text: 'Online Monitors are regional resources (onlineEvaluators/YOUR_MONITOR_ID) with no published SLA, so create separate monitors in both ${PRIMARY_REGION} and ${SECONDARY_REGION}.',
    sources: ['eval-online-regional-resource', 'ha-vertex-sla-covered'],
  },
  'register.scope-guidance': {
    text: 'Google remote Model Context Protocol (MCP) servers auto-register only in global (--location=global once; apply Identity-Aware Proxy policies with --region=global), while multi-region queries do not aggregate single-region custom entries.',
    sources: ['reg-google-mcp-global-only', 'reg-iap-same-location', 'reg-no-cross-scope-aggregation'],
  },
  'telemetry.regional-logs': {
    text: 'Global and multi-region Cloud Logging buckets add no cross-region resiliency, so create zonal-redundant regional log buckets in both ${PRIMARY_REGION} and ${SECONDARY_REGION} for data residency or CMEK.',
    sources: ['log-global-no-resiliency'],
  },
  'v3.multiregion-failover-scopes': {
    text: 'Scope checklist across ${PRIMARY_REGION} and ${SECONDARY_REGION}: shared services (${SHARED_SCOPES}) deploy once globally or in multi-region; regional services (${REGIONAL_SCOPES}) repeat in both regions.',
    sources: ['kms-exact-same-location', 'ha-ma-multiregions', 'reg-no-cross-scope-aggregation'],
  },
  'v3.multiregion-failover-runtime': {
    text: 'Customer dual-region failover pattern (not native in Agent Runtime docs): repeat regional steps (armor-template, gateway-out, gateway-in, auth-provider, deploy) in both primary (${PRIMARY_REGION}) and standby (${SECONDARY_REGION}), bind your global IAM access policy across both regional egress gateways, and front both runtimes with a Global External Application Load Balancer (at least 99.99% SLA) and multi-region Cloud Run Backend for Frontend (BFF) facade.',
    sources: ['c-rt-no-dr-docs', 'uap-cmd-bind', 'ha-alb-serverless-neg', 'ha-lb-sla'],
  },
  'v3.multiregion-failover-runtime-apigee': {
    text: 'Customer dual-region failover pattern (not native in Agent Runtime docs): repeat regional steps (armor-template, gateway-out, gateway-in, auth-provider, deploy) in both primary (${PRIMARY_REGION}) and standby (${SECONDARY_REGION}), bind your global IAM access policy across both regional egress gateways, and front both runtimes with Apigee provisioned across 2+ regions (${APIGEE_SLA}) or Global External Application Load Balancer (at least 99.99% SLA) plus multi-region Cloud Run Backend for Frontend (BFF) facade.',
    sources: ['c-rt-no-dr-docs', 'uap-cmd-bind', 'ha-alb-serverless-neg', 'ha-lb-sla', 'ha-apigee-sla'],
  },
  'v3.multiregion-failover-runtime-health': {
    text: 'Serverless Network Endpoint Groups (NEGs) do not support classic HTTP health checks. Deploy two regional Cloud Run facade services (${PRIMARY_REGION} and ${SECONDARY_REGION}) with independent minimum instances configured per region. Enable Cloud Run service health and Application Load Balancer (ALB) outlier detection for automated cross-region failover. Blueprint convention (not in Google Cloud docs): Cloud Run service health tracks container readiness probes, not downstream Agent Runtime health automatically. Propagate downstream Agent Runtime failures via facade readiness probes or HTTP 5xx responses so outlier detection shifts traffic.',
    sources: [
      'ha-run-multiregion-purpose',
      'ha-run-failover-health',
      'ha-run-service-health-min',
      'ha-run-multiregion-scaling',
      'ha-alb-serverless-outlier',
      'c-facade-downstream-health',
    ],
  },
  'v3.multiregion-failover-cloudrun': {
    text: 'Confirm dual-region Cloud Run deployment across primary (${PRIMARY_REGION}) and standby (${SECONDARY_REGION}) behind a Global External Application Load Balancer (at least 99.99% SLA) and serverless Network Endpoint Groups (NEGs) for automated cross-region failover health.',
    sources: ['ha-run-multiregion-purpose', 'ha-run-failover-health', 'ha-alb-serverless-neg', 'ha-lb-sla'],
  },
  'v3.multiregion-failover-cloudrun-health': {
    text: 'Serverless Network Endpoint Groups (NEGs) do not support classic HTTP health checks. Configure independent minimum instances in both ${PRIMARY_REGION} and ${SECONDARY_REGION} so Cloud Run service health and Application Load Balancer (ALB) outlier detection can trigger failover.',
    sources: ['ha-run-failover-health', 'ha-run-service-health-min', 'ha-run-multiregion-scaling', 'ha-alb-serverless-outlier'],
  },
  'v3.multiregion-failover-cloudrun-apigee': {
    text: 'Confirm dual-region Cloud Run deployment across primary (${PRIMARY_REGION}) and standby (${SECONDARY_REGION}) behind Global External Application Load Balancer serverless Network Endpoint Groups (NEGs) and Apigee provisioned across 2+ regions (${APIGEE_SLA}).',
    sources: ['ha-run-multiregion-purpose', 'ha-run-failover-health', 'ha-alb-serverless-neg', 'ha-lb-sla', 'ha-apigee-sla'],
  },
  'v3.multiregion-failover-gke': {
    text: 'Confirm dual-region GKE deployment across primary (${PRIMARY_REGION}) and standby (${SECONDARY_REGION}) regional clusters routed through GKE Multi-cluster Gateway with global load balancing (at least 99.99% SLA).',
    sources: ['ha-gke-mc-gateway', 'ha-lb-sla'],
  },
  'v3.multiregion-failover-gke-apigee': {
    text: 'Confirm dual-region GKE deployment across primary (${PRIMARY_REGION}) and standby (${SECONDARY_REGION}) regional clusters routed through GKE Multi-cluster Gateway (at least 99.99% SLA) and Apigee provisioned across 2+ regions (${APIGEE_SLA}).',
    sources: ['ha-gke-mc-gateway', 'ha-lb-sla', 'ha-apigee-sla'],
  },
  'v3.multiregion-failover-other': {
    text: 'Confirm dual-region deployment across primary (${PRIMARY_REGION}) and standby (${SECONDARY_REGION}) behind global load balancing (at least 99.99% SLA) for active-active or warm-standby failover.',
    sources: ['ha-lb-sla'],
  },
  'v3.multiregion-failover-other-apigee': {
    text: 'Confirm dual-region deployment across primary (${PRIMARY_REGION}) and standby (${SECONDARY_REGION}) behind Apigee provisioned across 2+ regions (${APIGEE_SLA}) and global load balancing.',
    sources: ['ha-apigee-sla', 'ha-lb-sla'],
  },
  'v3.multiregion-failover-spanner-mr': {
    text: 'Persist durable cross-region agent state in Cloud Spanner Multi-Region (${SPANNER_CONFIGS}, >=99.999% SLA) or Firestore Multi-Region (${FIRESTORE_CONFIG}, >=99.999% SLA). Failover to standby ${SECONDARY_REGION} then preserves session continuity.${RESIDENCY_NOTE}',
    sources: ['ha-spanner-sla', 'ha-firestore-sla'],
  },
  'v3.multiregion-failover-spanner-regional': {
    text: 'Persist durable state in regional Cloud Spanner (>=99.99% regional SLA, excluding Stockholm >=99.95%) or regional Firestore (>=99.99% regional SLA) with standby replication.',
    sources: ['ha-spanner-sla', 'ha-firestore-sla'],
  },
  'grant-data.obo': {
    text: 'User On-Behalf-Of (OBO) model active: avoid broad agent-identity data grants that let callers share one privilege pool. Propagate 3-legged OAuth or user Workforce credentials through Auth Manager so downstream data sources authorize the signed-in caller.',
    sources: ['id-three-identities', 'am-3lo-when', 'id-consented-token', 'c-authz-obo-acl'],
  },
  'grant-data.obo-host': {
    text: 'User On-Behalf-Of (OBO) model active on {host}: Auth Manager 3-legged OAuth does not run on {host}, so avoid broad workload service-account data grants. Exchange or forward signed-in caller OAuth/OIDC tokens in application code or your identity broker.',
    sources: ['id-three-identities', 'c-authz-obo-acl'],
  },
  'v3.rag-obo-search': {
    text: 'Agent Search data-source Access Control Lists (Preview) authorize Google Identity or Workforce Identity Federation user tokens passed to Search. Blueprint convention (not automatic via Auth Manager): configure your agent or Search integration to forward the signed-in caller token.',
    sources: ['rag-search-acl', 'c-authz-obo-acl'],
  },
  'v3.rag-obo-vector-gap': {
    text: 'User On-Behalf-Of (OBO) boundary: Retrieval-Augmented Generation (RAG) Engine, AlloyDB, Cloud SQL, Cloud Spanner, and external vector stores do not enforce Agent Search document ACLs automatically. Propagate caller identity claims and apply database Row-Level Security (RLS) or metadata filters in application code.',
    sources: ['rag-search-acl', 'c-authz-obo-acl'],
  },
  'deploy.hitl-gate': {
    text: 'Blueprint convention (not in GCP docs): wrap irreversible tool calls (writes, deletions, payments, external sends) in explicit code confirmation such as ADK FunctionTool require_confirmation / ToolConfirmation or LangGraph interrupt() so execution pauses for human approval before running.',
    sources: ['id-three-identities', 'c-authz-hitl-code', 'c-hitl-write'],
  },
  'governance-policy.hitl': {
    text: 'Semantic Governance rules are evaluated by an LLM and complement rather than replace Human-in-the-Loop (HITL) approval (blueprint convention). Keep deterministic require_confirmation / ToolConfirmation or interrupt checks around irreversible write tools.',
    sources: ['gov-can-be-wrong', 'c-hitl-write', 'c-authz-hitl-code'],
  },
});

/* ------------------------------------------------------------------ substitution */

/**
 * What a placeholder becomes: `known` builds a value from the names; `unknown` is written as <NAME>.
 * @typedef {{ known: (names: Names) => string } | { unknown: string }} Sub
 */

/** @param {(names: Names) => string} known @returns {Sub} */
const k = (known) => ({ known });
/** @param {string} unknown @returns {Sub} */
const u = (unknown) => ({ unknown });

/** @param {Names} n */
const project = (n) => n.project;
/** @param {Names} n */
const region = (n) => n.region;
/** @param {Names} n */
const egressName = (n) => `${n.agent}-egress`;
/** @param {Names} n */
const ingressName = (n) => `${n.agent}-ingress`;

/**
 * The documentation's placeholders, and what each becomes (SPEC 10.3, rule 3).
 * Several names for one thing are written as one <PLACEHOLDER>.
 * @type {Readonly<Record<string, Sub>>}
 */
export const PLACEHOLDERS = Object.freeze({
  // The project: this tool plans for one project that holds the agent, the doors and the templates.
  PROJECT_ID: k(project),
  AGENT_GATEWAY_PROJECT_ID: k(project),
  AGENT_RUNTIME_PROJECT_ID: k(project),
  GATEWAY_PROJECT_ID: k(project),
  MODEL_ARMOR_PROJECT_ID: k(project),
  GCP_PROJECT: k((n) => `"${n.project}"`),
  // The region.
  LOCATION: k(region),
  REGION: k(region),
  RESOURCE_LOCATION: k(region),
  NETWORK_ATTACHMENT_REGION: k(region),
  GCP_REGION: k((n) => `"${n.region}"`),
  // Names derived from the agent's name.
  AGENT_GATEWAY_NAME: k(egressName),
  AGENT_GATEWAY_TO_ANYWHERE_NAME: k(egressName),
  GATEWAY_NAME: k(egressName),
  AGENT_GATEWAY_CLIENT_TO_AGENT_NAME: k(ingressName),
  AGENT_REGISTRY_PATH: k((n) => `//agentregistry.googleapis.com/projects/${n.project}/locations/${n.region}`),
  AUTHORIZATION_EXTENSION_NAME: k((n) => `${n.agent}-access-check`),
  EXTENSION_NAME: k((n) => `${n.agent}-access-check`),
  AUTHORIZATION_POLICY_NAME: k((n) => `${n.agent}-access-check-policy`),
  POLICY_NAME: k((n) => `${n.agent}-access-rules`),
  POLICY_FILE: k(() => 'agent-access-policy.json'),
  BINDING_NAME: k((n) => `${n.agent}-access-rules-binding`),
  TARGET_RESOURCE: k((n) => `//networkservices.googleapis.com/projects/${n.project}/locations/${n.region}/agentGateways/${n.agent}-egress`),
  TEMPLATE_ID: k((n) => `${n.agent}-screening`),
  CONNECTIVITY_TEMPLATE_NAME: k((n) => `${n.agent}-connectivity`),
  AUTHZ_EXTENSION_NAME: k((n) => `${n.agent}-action-rules-check`),
  AUTHZ_POLICY_NAME: k((n) => `${n.agent}-action-rules-policy`),
  POLICY_ID: k((n) => `${n.agent}-action-rules`),
  // Values only the reader has. Several names for one thing share a placeholder.
  PROJECT_NUMBER: u('PROJECT_NUMBER'),
  AGENT_RUNTIME_PROJECT_NUMBER: u('PROJECT_NUMBER'),
  TENANT_PROJECT_NUMBER: u('TENANT_PROJECT_NUMBER'),
  AGENT_GATEWAY_PROJECT_NUMBER: u('PROJECT_NUMBER'),
  NETWORK_ATTACHMENT_PROJECT_NUMBER: u('PROJECT_NUMBER'),
  ORGANIZATION_ID: u('ORGANIZATION_ID'),
  RESOURCE_ID: u('RESOURCE_ID'),
  ENGINE_ID: u('RESOURCE_ID'),
  AGENT_ENGINE_ID: u('RESOURCE_ID'),
  MEMORY_BANK_ID: u('MEMORY_BANK_ID'),
  REASONING_ENGINE_ID: u('RESOURCE_ID'),
  YOUR_VPC: u('YOUR_VPC'),
  RESOURCE_TYPE: u('RESOURCE_TYPE'),
  ROLE_NAME: u('ROLE_NAME'),
  NETWORK_ATTACHMENT_NAME: u('NETWORK_ATTACHMENT_NAME'),
  SUBNET_NAME: u('SUBNET_NAME'),
  AUTH_PROVIDER_NAME: u('AUTH_PROVIDER_NAME'),
  AUTH_PROVIDER_ID: u('AUTH_PROVIDER_NAME'),
  API_KEY: u('API_KEY'),
  CLIENT_ID: u('CLIENT_ID'),
  CLIENT_SECRET: u('CLIENT_SECRET'),
  TOKEN_URL: u('TOKEN_URL'),
  AUTHORIZATION_URL: u('AUTHORIZATION_URL'),
  DEFAULT_CONTINUE_URI: u('DEFAULT_CONTINUE_URI'),
  SOURCE_ID: u('SOURCE_ID'),
  TARGET_ID: u('TARGET_ID'),
  DISPLAY_NAME: u('DISPLAY_NAME'),
  DESCRIPTION: u('DESCRIPTION'),
  NETWORK_NAME: u('NETWORK_NAME'),
  SUBNETWORK_NAME: u('SUBNETWORK_NAME'),
  DNS_NAME: u('DNS_NAME'),
  SGP_DNS_HOSTNAME: u('SGP_DNS_HOSTNAME'),
  AGENT_ID: u('AGENT_ID'),
  NLC_TEXT: u('NLC_TEXT'),
  ENDPOINT_LOCATION: u('ENDPOINT_LOCATION'),
  APP_ID: u('APP_ID'),
  API_VERSION: u('API_VERSION'),
  KEY_RING: u('KEY_RING'),
  KEY_NAME: u('KEY_NAME'),
  SERVICE_NAME: u('SERVICE_NAME'),
  IMAGE_URL: u('IMAGE_URL'),
  VPC_NETWORK_NAME: u('VPC_NETWORK_NAME'),
  VPC_SUBNET_NAME: u('VPC_SUBNET_NAME'),
  PROTOCOL: u('PROTOCOL'),
  DOMAIN_NAME: u('DOMAIN_NAME'),
  TARGET_VPC_PROJECT_ID: u('TARGET_VPC_PROJECT_ID'),
  TARGET_VPC_NETWORK_NAME: u('TARGET_VPC_NETWORK_NAME'),
  VPC_EGRESS_MODE: u('VPC_EGRESS_MODE'),
  TRUST_CONFIG_NAME: u('TRUST_CONFIG_NAME'),
  ADDITIONAL_ROOTS_OPTION: u('ADDITIONAL_ROOTS_OPTION'),
  SECRET_ID: u('SECRET_ID'),
  SECRET_VERSION_ID: u('SECRET_VERSION_ID'),
  REQUEST_BODY: u('REQUEST_BODY'),
});

/** Names as shell variables, for commands and for files written by here-documents. */
export const SHELL_NAMES = Object.freeze({ project: '${PROJECT}', region: '${REGION}', agent: '${AGENT}' });

/**
 * Whether position `index` of a shell command sits outside quotes ('bare'), inside quotes, or in a comment.
 * @param {string} code
 * @param {number} index
 * @returns {'bare'|'quoted'|'comment'}
 */
function shellState(code, index) {
  /** @type {'bare'|'single'|'double'|'comment'} */
  let state = 'bare';
  for (let i = 0; i < index; i++) {
    const ch = code[i];
    if (state === 'comment') {
      if (ch === '\n') state = 'bare';
    } else if (state === 'single') {
      if (ch === "'") state = 'bare';
    } else if (state === 'double') {
      if (ch === '\\') i++;
      else if (ch === '"') state = 'bare';
    } else if (ch === "'") {
      state = 'single';
    } else if (ch === '"') {
      state = 'double';
    } else if (ch === '\\') {
      i++;
    } else if (ch === '#' && (i === 0 || /\s/.test(code[i - 1] ?? ''))) {
      state = 'comment';
    }
  }
  return state === 'bare' ? 'bare' : state === 'comment' ? 'comment' : 'quoted';
}

/** @param {string} text */
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Replaces the documentation's placeholders in one template or note (SPEC 10.3, rule 3).
 * In a shell command, a <PLACEHOLDER> outside quotes is put in double quotes, so that the script
 * still parses before the reader has replaced it.
 * @param {string} code
 * @param {Command['tool']} tool
 * @param {Names} names
 * @param {Readonly<Record<string, Sub>>} [local]   overrides for this command
 * @returns {string}
 */
export function substitute(code, tool, names, local = {}) {
  /** @type {Record<string, Sub>} */
  const table = { ...PLACEHOLDERS, ...local };
  const keys = Object.keys(table).sort((a, b) => b.length - a.length);
  const pattern = new RegExp(`(\\$\\{)?(?<![A-Za-z0-9_])(${keys.map(escapeRegExp).join('|')})(?![A-Za-z0-9_])(\\})?`, 'g');
  const shell = tool === 'gcloud' || tool === 'rest';
  return code.replace(pattern, (match, open, name, close, offset) => {
    const sub = table[name];
    if (!sub) return match;
    const wrapped = Boolean(open && close);
    const before = wrapped ? '' : (open ?? '');
    const after = wrapped ? '' : (close ?? '');
    if ('known' in sub) return `${before}${sub.known(names)}${after}`;
    const bare = shell && shellState(code, offset) === 'bare';
    return `${before}${bare ? `"<${sub.unknown}>"` : `<${sub.unknown}>`}${after}`;
  });
}

/* ------------------------------------------------------------------ commands of each step */

/**
 * One command of a step, before substitution: template fragments joined line by line, or a note.
 * @typedef {Object} Spec
 * @property {string[]} [use]            template ids; all of one tool
 * @property {string} [note]             a NOTES id, for tool 'none'
 * @property {Readonly<Record<string, Sub>>} [local]
 * @property {string} [trailer]          a comment line this tool adds after the template (no product statement)
 * @property {{ text: string, sources: SourceId[] }} [lead]   comment lines before the template, with their facts
 * @property {SourceId[]} [sources]      extra fact ids for the built command when combined fragments split a quote
 */

/** @param {...string} use @returns {Spec} */
const cmd = (...use) => ({ use });
/** @param {string} id @returns {Spec} */
const note = (id) => ({ note: id });

const INGRESS = Object.freeze({ AGENT_GATEWAY_NAME: k(ingressName) });

/** @param {number} n @param {string} one @param {string} many */
const repeat = (n, one, many) => (n > 1 ? `# Repeat for each of your ${n} ${many}.` : `# You have 1 ${one}.`);

/**
 * @param {string} prefix   e.g. TOOL_SERVER_1
 * @param {Record<string, string>} map   documentation placeholder to suffix
 * @returns {Record<string, Sub>}
 */
function numbered(prefix, map) {
  /** @type {Record<string, Sub>} */
  const out = {};
  for (const [name, suffix] of Object.entries(map)) out[name] = u(`${prefix}_${suffix}`);
  return out;
}

/** @param {Plan} plan @returns {Spec[]} */
function apisSpecs(plan) {
  const door = has(plan, 'gatewayOut') || has(plan, 'gatewayIn');
  /** @type {Spec[]} */
  const specs = [note('apis.runtime')];
  if (door) specs.push(cmd('apis.gateway'));
  if (has(plan, 'registry') && !door) specs.push(cmd('apis.registry'));
  if (has(plan, 'access')) specs.push(cmd('apis.access'));
  if (has(plan, 'armor') || (pillarActive(plan, 'guardrails') && pillarOpt(plan, 'guardrails') === 'guard-direct-armor')) {
    specs.push(cmd('apis.armor'));
  }
  if (has(plan, 'governance')) specs.push(cmd('apis.governance'));
  if (has(plan, 'telemetry')) specs.push(cmd('apis.telemetry'));
  if (has(plan, 'auth')) specs.push(note('apis.auth'));
  if (plan.inputs.callers === 'ge') specs.push(note('apis.ge'));
  return specs;
}

/** @param {Plan} plan @returns {Spec[]} */
function rolesSpecs(plan) {
  /** @type {Spec[]} */
  const specs = [note('roles.deployer')];
  if (has(plan, 'access')) specs.push(note('roles.access'));
  if (has(plan, 'registry')) specs.push(note('roles.registry'));
  if (has(plan, 'auth')) specs.push(note('roles.auth'));
  if (has(plan, 'armor') && plan.armorOn.in) specs.push(cmd('roles.armor-in'));
  if (has(plan, 'governance')) specs.push(cmd('roles.governance'));
  return specs;
}

/** @param {Plan} plan @returns {Spec[]} */
function gatewayOutSpecs(plan) {
  const gateway = plan.network.needed
    ? [cmd('gateway-out.yaml-vpc'), cmd('gateway-out.import-vpc')]
    : [cmd('gateway-out.yaml'), cmd('gateway-out.import')];
  return [...gateway, cmd('gateway-out.check-watch'), cmd('gateway-out.check-import'), cmd('gateway-out.policy'), cmd('gateway-out.policy-import')];
}

/** @param {Plan} plan @returns {Spec[]} */
function armorAttachSpecs(plan) {
  /** @type {Spec[]} */
  const specs = [];
  if (plan.armorOn.out) {
    specs.push(cmd('armor-attach.describe-sa'), cmd('armor-attach.roles-out'), note('armor.egress-tenant-sa'));
  }
  specs.push(cmd('armor-attach.ext'), cmd('armor-attach.ext-import'));
  if (plan.armorOn.out) specs.push(cmd('armor-attach.policy-out'), cmd('armor-attach.policy-import'));
  if (plan.armorOn.in) {
    // The page uses one policy name for both doors. A second name lets both exist.
    const local = { ...INGRESS, 'my-ma-content-authz-policy': k(() => 'my-ma-content-authz-policy-ingress') };
    specs.push({ use: ['armor-attach.policy-in'], local }, { use: ['armor-attach.policy-import'], local });
  }
  const { modelMode } = plan.inputs;
  if (modelMode === 'gemini-payg' || modelMode === 'gemini-pt' || modelMode === 'gemini-global') {
    specs.push(note('armor.floor-settings'), cmd('armor-attach.floor-settings'));
  }
  return specs;
}

/** Regions where Agent Identity and auth providers list Regional endpoint support = Yes. */
const AGENT_ID_REGIONAL_ENDPOINT_REGIONS = new Set([
  'us-central1',
  'us-east1',
  'us-east4',
  'us-east7',
  'us-west1',
  'us-west8',
]);

/** @param {Plan} plan @returns {Spec[]} */
function authProviderSpecs(plan) {
  /** @type {Spec[]} */
  const specs = plan.inputs.creds === 'user' ? [cmd('auth.3lo')] : [cmd('auth.api-key'), cmd('auth.2lo')];
  if (plan.multiRegionActive && !isPerRegion('auth-provider', plan)) {
    specs.push(note('auth-provider.multiregion'));
  }
  const usesMultiRegionAuth = plan.multiRegionActive && !isPerRegion('auth-provider', plan);
  const needsEndpointNote = usesMultiRegionAuth
    ? false
    : isPerRegion('auth-provider', plan)
      ? !AGENT_ID_REGIONAL_ENDPOINT_REGIONS.has(plan.inputs.region) ||
        !AGENT_ID_REGIONAL_ENDPOINT_REGIONS.has(secondaryRegion(plan))
      : !AGENT_ID_REGIONAL_ENDPOINT_REGIONS.has(plan.inputs.region);
  if (needsEndpointNote) specs.push(note('auth-provider.regional-endpoints'));
  return specs;
}

/** @param {Plan} plan @returns {Spec[]} */
function agentRolesSpecs(plan) {
  const door = has(plan, 'gatewayOut') || has(plan, 'gatewayIn');
  /** @type {string[]} */
  const lines = ['# Run this once for each role.'];
  /** @type {SourceId[]} */
  const sources = [];
  if (door) {
    lines.push(
      '# Roles an agent behind a door needs to start:',
      '#   roles/aiplatform.agentDefaultAccess roles/aiplatform.user roles/agentregistry.viewer',
      '#   roles/logging.logWriter roles/monitoring.metricWriter roles/browser',
    );
    sources.push('gw-agent-roles');
  }
  if (has(plan, 'telemetry')) {
    lines.push(
      '# Roles for writing activity records:',
      '#   roles/telemetry.tracesWriter roles/logging.logWriter roles/monitoring.metricWriter roles/aiplatform.user',
    );
    sources.push('obs-roles-write');
  }
  return [{ use: ['agent-roles.grant'], lead: { text: lines.join('\n'), sources } }];
}

/** @param {Plan} plan @returns {Spec[]} */
function telemetrySpecs(plan) {
  const { framework } = plan.inputs;
  /** @type {Spec[]} */
  const specs = framework === 'langchain' ? [cmd('telemetry.langchain')] : [note(framework === 'langgraph' ? 'telemetry.langgraph' : 'telemetry.custom')];
  if (isPerRegion('telemetry', plan)) specs.push({ note: 'telemetry.regional-logs', local: dualRegionLocal(plan) });
  return specs;
}

/**
 * The page prints the gateway resource names in the Python call without quotes. Python needs them
 * quoted, so the whole name is substituted as one quoted string.
 * @type {Readonly<Record<string, Sub>>}
 */
const DOOR_NAMES = Object.freeze({
  'projects/AGENT_GATEWAY_PROJECT_ID/locations/REGION/agentGateways/AGENT_GATEWAY_TO_ANYWHERE_NAME': k(
    (n) => `"projects/${n.project}/locations/${n.region}/agentGateways/${egressName(n)}"`,
  ),
  'projects/PROJECT_ID/locations/REGION/agentGateways/AGENT_GATEWAY_CLIENT_TO_AGENT_NAME': k(
    (n) => `"projects/${n.project}/locations/${n.region}/agentGateways/${ingressName(n)}"`,
  ),
});

/** @param {Plan} plan @returns {Readonly<Record<string, Sub>>} */
const dualRegionLocal = (plan) => ({
  PRIMARY_REGION: k((n) => n.region),
  SECONDARY_REGION: k(() => secondaryRegion(plan)),
});

/**
 * @param {Plan} plan
 * @param {Spec[]} specs
 * @returns {Spec[]}
 */
const withDualRegionSpecs = (plan, specs) =>
  plan.multiRegionActive ? [...specs, { note: 'v3.dual-region-repeat', local: dualRegionLocal(plan) }] : specs;

/** @param {Plan} plan @returns {Spec[]} */
function deploySpecs(plan) {
  const { framework, encryption } = plan.inputs;
  const cmek = encryption !== 'google-managed';
  const out = has(plan, 'gatewayOut');
  const into = has(plan, 'gatewayIn');
  const records = has(plan, 'telemetry') && framework === 'adk';
  /** @type {string[]} */
  const use = ['deploy.client'];
  if (framework === 'langchain' || framework === 'langgraph' || framework === 'ag2' || framework === 'llamaindex') {
    use.push(`deploy.req-${framework}`);
  }
  if (cmek) use.push('deploy.cmek-key');
  use.push('deploy.call');
  if (out && into) use.push('deploy.door-both');
  else if (out) use.push('deploy.door-out');
  else if (into) use.push('deploy.door-in');
  if (has(plan, 'identity')) use.push('deploy.identity');
  if (cmek) use.push('deploy.cmek');
  const door = out || into;
  if (door && records) use.push('deploy.env-door-records');
  else if (door) use.push('deploy.env-door');
  else if (records) use.push('deploy.env-records');
  use.push('deploy.tail');
  /** @type {Spec[]} */
  const specs = [{ use, local: DOOR_NAMES, sources: out && into ? ['gw-cmd-deploy-egress'] : [] }];
  if (framework === 'custom') specs.push(note('deploy.custom'));
  if (nativeGeminiBehindArmor(plan)) specs.push(note('armor.direct-gemini-failclosed'));
  if (plan.inputs.authzModel === 'hitl-policy') specs.push(note('deploy.hitl-gate'));
  return isPerRegion('deploy', plan) ? withDualRegionSpecs(plan, specs) : specs;
}

/** @param {Plan} plan @returns {Spec[]} */
function registerSpecs(plan) {
  const { mcpServers, otherAgents, apis, modelMode, ragMode } = plan.inputs;
  const outsideModel = modelMode === 'external-llm';
  const outsideVector = ragMode === 'byo-vector-external';
  /** @type {Spec[]} */
  const specs = [];
  if (mcpServers > 0) {
    specs.push({
      use: ['register.mcp'],
      local: numbered('TOOL_SERVER_1', { SERVER_NAME: 'NAME', DISPLAY_NAME: 'DISPLAY_NAME', SERVER_URL: 'URL', PROTOCOL: 'PROTOCOL' }),
      lead: {
        text: '# Note: Google Cloud remote MCP servers reside in the global Agent Registry location.',
        sources: ['reg-google-mcp-global'],
      },
      trailer: repeat(mcpServers, 'tool server', 'tool servers'),
    });
  }
  if (otherAgents > 0) {
    specs.push({
      use: ['register.a2a'],
      local: numbered('OTHER_AGENT_1', { AGENT_NAME: 'NAME', DISPLAY_NAME: 'DISPLAY_NAME' }),
      trailer: repeat(otherAgents, 'other agent', 'other agents'),
    });
  }
  if (apis > 0) {
    specs.push({
      use: ['register.endpoint'],
      local: numbered('API_1', { ENDPOINT_NAME: 'NAME', DISPLAY_NAME: 'DISPLAY_NAME', ENDPOINT_URL: 'URL', PROTOCOL: 'PROTOCOL' }),
      trailer: repeat(apis, 'outside API', 'outside APIs'),
    });
  }
  if (outsideModel) {
    specs.push({
      use: ['register.endpoint'],
      local: numbered('OUTSIDE_MODEL', { ENDPOINT_NAME: 'NAME', DISPLAY_NAME: 'DISPLAY_NAME', ENDPOINT_URL: 'URL', PROTOCOL: 'PROTOCOL' }),
      trailer: '# This entry is for the outside AI model.',
    });
  }
  if (outsideVector) {
    specs.push({
      use: ['register.endpoint'],
      local: numbered('EXT_VECTOR_DB', { ENDPOINT_NAME: 'NAME', DISPLAY_NAME: 'DISPLAY_NAME', ENDPOINT_URL: 'URL', PROTOCOL: 'PROTOCOL' }),
      trailer: '# This entry is for the external vector database.',
    });
  }
  if (plan.apigeeInPath && plan.destinationCount > 0) specs.push(note('register.apigee-mcp-sync'));
  if (plan.multiRegionActive && plan.destinationCount > 0) specs.push(note('register.scope-guidance'));
  if (isPerRegion('register', plan)) specs.push({ note: 'v3.dual-region-repeat', local: dualRegionLocal(plan) });
  return specs;
}

/** @param {Plan} plan @returns {Spec[]} */
function authBindingSpecs(plan) {
  /** @type {Spec[]} */
  const specs = [cmd('auth-binding.grant')];
  if (has(plan, 'registry')) {
    specs.push({
      use: ['auth-binding.binding'],
      local: { BINDING_NAME: u('VAULT_BINDING_NAME'), DISPLAY_NAME: u('VAULT_BINDING_DISPLAY_NAME') },
    });
  }
  return specs;
}

/** @param {Plan} plan @returns {Spec[]} */
function accessPolicySpecs(plan) {
  const listed = has(plan, 'registry') && plan.destinationCount > 0;
  /** @type {Spec[]} */
  const specs = [note('access.constraint')];
  if (plan.multiRegionActive) {
    const sec = secondaryRegion(plan);
    const rules = ['access.rules-open-mr'];
    if (listed) rules.push('access.rules-listed-mr');
    rules.push('access.rules-close');
    specs.push({
      use: rules,
      local: {
        'us-central1': k(region),
        SECONDARY_REGION: k(() => sec),
        STANDBY_AGENT_ENGINE_ID: u('STANDBY_AGENT_ENGINE_ID'),
      },
    });
  } else {
    const rules = ['access.rules-open'];
    if (listed) rules.push('access.rules-listed');
    rules.push('access.rules-close');
    // The page's example names the region us-central1; the plan's region goes there.
    specs.push({ use: rules, local: { 'us-central1': k(region) } });
  }
  if (listed) specs.push(note('access.global-mcp'));
  if (!listed && plan.destinationCount > 0) specs.push(note('access.unlisted'));
  if (plan.inputs.ragMode === 'vertex-ai-search') {
    specs.push(note(plan.inputs.vpcsc ? 'access.vertex-search-vpcsc' : 'access.vertex-search'));
  }
  if (plan.inputs.googleData) specs.push(note('access.google-apis'));
  if (plan.apigeeInPath && plan.inputs.mcpServers + plan.inputs.apis + plan.inputs.otherAgents > 0) {
    specs.push(note('access.apigee-proxy-only'));
  }
  if (plan.apigeeExtProc) specs.push(note('access.apigee-extproc-scope'));
  specs.push(cmd('access.create'), cmd('access.bind'));
  if (plan.multiRegionActive) {
    const sec = secondaryRegion(plan);
    specs.push({
      use: ['access.bind'],
      local: {
        LOCATION: k(() => sec),
        BINDING_NAME: k((n) => `${n.agent}-access-rules-binding-standby`),
        TARGET_RESOURCE: k((n) => `//networkservices.googleapis.com/projects/${n.project}/locations/${sec}/agentGateways/${n.agent}-egress`),
      },
    });
    specs.push({ note: 'access.dual-region', local: dualRegionLocal(plan) });
  }
  return specs;
}

/** @param {Plan} plan @returns {Spec[]} */
function publishSpecs(plan) {
  const { framework, host } = plan.inputs;
  if (framework === 'adk' && host === 'runtime') {
    const specs = [cmd('publish.register'), note('publish.share')];
    if (plan.multiRegionActive) specs.push({ note: 'publish.dual-region', local: dualRegionLocal(plan) });
    return specs;
  }
  return [note('publish.a2a')];
}

/** @param {Plan} plan @returns {Spec[]} */
function verifySpecs(plan) {
  /** @type {Spec[]} */
  const specs = [];
  if (has(plan, 'gatewayOut') || has(plan, 'gatewayIn')) specs.push(cmd('verify.binding'));
  specs.push(cmd('verify.query'));
  if (has(plan, 'gatewayOut')) specs.push(note('verify.logs'));
  if (has(plan, 'access')) specs.push(cmd('verify.denied'));
  return specs;
}

/**
 * Specs for the 10 v2 alternative steps (work across all hosts).
 * @param {StepId} id
 * @param {Plan} plan
 * @returns {Spec[]}
 */
function v2Specs(id, plan) {
  switch (id) {
    case 'cloudrun-deploy': {
      /** @type {Spec[]} */
      const specs = [note('cloudrun.sa')];
      if (plan.multiRegionActive) {
        specs.push({
          use: ['cloudrun.multiregion'],
          local: { REGIONS: k((n) => `${n.region},${secondaryRegion(plan)}`) },
        });
      }
      if (has(plan, 'gatewayOut') && has(plan, 'identity')) {
        specs.push(cmd('deploy.cloudrun'));
      } else {
        if (has(plan, 'identity')) specs.push(note('deploy.cloudrun-identity'));
        if (has(plan, 'registry')) specs.push(note('deploy.cloudrun-registry'));
        if (!plan.multiRegionActive) specs.push(note('host.cloudrun'));
      }
      if (nativeGeminiBehindArmor(plan)) specs.push(note('armor.direct-gemini-failclosed'));
      if (plan.inputs.authzModel === 'hitl-policy') specs.push(note('deploy.hitl-gate'));
      return specs;
    }
    case 'alb-armor-ingress': {
      if (plan.inputs.host === 'gke') return [note('v2.alb-armor-ingress-gke')];
      const gwOpt = pillarOpt(plan, 'gateway');
      if (plan.inputs.host === 'other' || gwOpt === 'gw-apigee-standalone') {
        return [note('v2.alb-armor-ingress-proxy')];
      }
      return plan.multiRegionActive
        ? [note('v2.alb-armor-ingress'), note('v2.alb-failover')]
        : [note('v2.alb-armor-ingress')];
    }
    case 'swp-egress':
      return [note('v2.swp-egress')];
    case 'gke-ha-ingress': {
      const specs = plan.multiRegionActive ? [note('v2.gke-ha-ingress'), note('v2.gke-mc-gateway')] : [note('v2.gke-ha-ingress')];
      return isPerRegion('gke-ha-ingress', plan) ? withDualRegionSpecs(plan, specs) : specs;
    }
    case 'apigee-gateway': {
      if (plan.apigeeExtProc) {
        const extSpecs = [note('v2.apigee-gateway-extproc')];
        return isPerRegion('apigee-gateway', plan) ? withDualRegionSpecs(plan, extSpecs) : extSpecs;
      }
      /** @type {Spec[]} */
      const specs = [];
      if (plan.apigeeEdgeAtIngress) specs.push(note('v2.apigee-gateway-standalone'));
      if (plan.apigeeInPath) {
        specs.push(note('v2.apigee-mcp-proxy'), note('v2.apigee-backend-auth'));
        if (plan.inputs.authzModel === 'user-obo') specs.push(note('v2.apigee-obo-passthrough'));
      }
      if (!specs.length) specs.push(note('v2.apigee-gateway-standalone'));
      if (isPerRegion('apigee-gateway', plan)) {
        specs.push(note('v2.apigee-multiregion'));
        return withDualRegionSpecs(plan, specs);
      }
      return specs;
    }
    case 'secret-manager': {
      const specs =
        plan.inputs.host === 'runtime'
          ? [note('v2.secret-manager'), note('v2.secret-manager-same-project'), cmd('secret.env')]
          : [note('v2.secret-manager')];
      if (plan.inputs.encryption === 'cmek' && pillarOpt(plan, 'secrets') === 'sec-secret-manager-global') {
        specs.push(note('v2.secret-manager-global-cmek'));
      }
      if (isPerRegion('secret-manager', plan)) return withDualRegionSpecs(plan, specs);
      if (plan.multiRegionActive && pillarOpt(plan, 'secrets') === 'sec-secret-manager-global') {
        specs.push(note('v2.secret-manager-global-once'));
      }
      return specs;
    }
    case 'direct-armor': {
      /** @type {Spec[]} */
      const specs = [];
      if (!has(plan, 'armor')) specs.push(cmd('armor.endpoint'), cmd('armor.template'));
      specs.push(cmd('direct-armor.prompt'), cmd('direct-armor.response'), note('v2.direct-armor-note'));
      if (plan.multiRegionActive && plan.scopes?.['model-armor']?.kind === 'multi-region') {
        specs.push(note('v2.direct-armor-multiregion'));
      }
      return isPerRegion('direct-armor', plan) ? withDualRegionSpecs(plan, specs) : specs;
    }
    case 'otlp-telemetry': {
      const specs = [cmd('otlp.endpoint'), note('v2.otlp-telemetry')];
      if (isPerRegion('otlp-telemetry', plan)) specs.push({ note: 'telemetry.regional-logs', local: dualRegionLocal(plan) });
      return specs;
    }
    case 'genai-eval': {
      if (plan.inputs.evalMode !== 'online-offline') {
        return [note('v2.genai-eval-prereq'), cmd('eval.run'), cmd('eval.score'), note('v2.genai-eval')];
      }
      const specs = [note('v2.genai-eval-prereq'), cmd('eval.run'), cmd('eval.score'), note('v2.genai-eval'), note('v2.genai-online-monitor')];
      if (isPerRegion('genai-eval', plan)) {
        specs.push({ note: 'v2.genai-online-regional', local: dualRegionLocal(plan) });
        return withDualRegionSpecs(plan, specs);
      }
      return specs;
    }
    case 'wif-external':
      return [note('v2.wif-external')];
    default:
      throw new Error(`Unexpected v2 step id: ${id}`);
  }
}

/** Nearest same-geography Vertex AI Gemini fallback for planner regions that lack on-demand Gemini serving. */
const GEMINI_JUDGE_FALLBACK = /** @type {const} */ ({
  'asia-southeast2': 'asia-southeast1',
  'australia-southeast2': 'australia-southeast1',
  'northamerica-northeast2': 'northamerica-northeast1',
});

/** @param {Plan} plan */
function spannerDrLocal(plan) {
  const spannerScope = plan.scopes?.['spanner-dr'];
  const residencyNote = spannerScope?.residencyNote ? ` ${spannerScope.residencyNote}` : '';
  return {
    ...dualRegionLocal(plan),
    FIRESTORE_CONFIG: k(() => spannerScope?.firestoreConfig ?? ''),
    SPANNER_CONFIGS: k(() => spannerScope?.spannerConfigs ?? ''),
    RESIDENCY_NOTE: k(() => residencyNote),
  };
}

/** @param {Plan} plan @returns {Spec[]} */
function memoryExternalSpecs(plan) {
  const spannerScope = plan.scopes?.['spanner-dr'];
  const mr =
    spannerScope?.kind === 'multi-region' && Boolean(spannerScope.firestoreConfig && spannerScope.spannerConfigs);
  const specs = [
    {
      note: mr ? 'v3.memory-external-dr-mr' : 'v3.memory-external-dr-regional',
      local: spannerDrLocal(plan),
      sources: spannerScope?.sources ?? [],
    },
  ];
  return isPerRegion('memory-sessions', plan) ? withDualRegionSpecs(plan, specs) : specs;
}

/** @param {Plan} plan */
function evalJudgeLocal(plan) {
  const r = plan.inputs.region;
  const fallback = /** @type {Record<string, string>} */ (GEMINI_JUDGE_FALLBACK)[r];
  let judgeLocation = r;
  let judgeReason = `point RAGAS or DeepEval at a regional Vertex AI Gemini judge so prompts stay in ${r}.`;
  if (plan.inputs.modelMode === 'gemini-global') {
    judgeLocation = 'global';
    judgeReason = 'route the judge to the global Vertex AI endpoint matching your Global model setting (no single-region residency guarantee).';
  } else if (fallback) {
    if (plan.inputs.dataResidency) {
      judgeLocation = fallback;
      judgeReason = `primary region ${r} does not host Gemini 2.5 Flash or text-embedding-005; routing judge to nearest supported region ${fallback} (crosses single-region boundary).`;
    } else {
      judgeLocation = 'global';
      judgeReason = `primary region ${r} does not host Gemini 2.5 Flash or text-embedding-005; using global endpoint (data residency is off).`;
    }
  } else if (plan.scopes?.['model-endpoint']?.kind === 'multi-region') {
    judgeLocation = plan.multiRegionJurisdiction === 'eu' ? 'eu' : 'us';
    judgeReason = `uses the ${judgeLocation} multi-region endpoint (data residency off; VPC-SC off).`;
  }
  return {
    JUDGE_LOCATION: k(() => `"${judgeLocation}"`),
    JUDGE_REASON: k(() => judgeReason),
  };
}

/**
 * Specs for the 11 v3/v3.6 enterprise workbench steps (work across all hosts).
 * @param {StepId} id
 * @param {Plan} plan
 * @returns {Spec[]}
 */
function v3Specs(id, plan) {
  switch (id) {
    case 'vpcsc-perimeter':
      return [note('v3.vpcsc-perimeter')];
    case 'kms-ekm-key': {
      const specs = [note(plan.inputs.encryption === 'ekm' ? 'v3.kms-ekm' : 'v3.kms-cmek')];
      const globalSecCmek =
        plan.inputs.encryption === 'cmek' &&
        pillarActive(plan, 'secrets') &&
        pillarOpt(plan, 'secrets') === 'sec-secret-manager-global';
      if (globalSecCmek) {
        specs.push(
          note(plan.scopes?.['kms-ekm']?.kind === 'global' ? 'v3.kms-global-secret-cmek-only' : 'v3.kms-global-secret-cmek-split'),
        );
      }
      if (isPerRegion('kms-ekm-key', plan)) return withDualRegionSpecs(plan, specs);
      if (plan.multiRegionActive && !(globalSecCmek && plan.scopes?.['kms-ekm']?.kind === 'global')) {
        specs.push(note('v3.kms-once'));
      }
      return specs;
    }
    case 'hashicorp-vault':
      return [note('v3.hashicorp-vault')];
    case 'byo-idp-federation':
      return [note('v3.byo-idp')];
    case 'provisioned-throughput':
      if (plan.inputs.modelMode === 'model-garden-3p') return [note('v3.pt-garden-3p')];
      if (isPerRegion('provisioned-throughput', plan)) {
        return withDualRegionSpecs(plan, [{ note: 'v3.pt-gemini-regional', local: dualRegionLocal(plan) }]);
      }
      return plan.multiRegionActive
        ? [{ note: 'v3.pt-gemini-multiregion-once', local: dualRegionLocal(plan) }]
        : [note('v3.pt-gemini')];
    case 'memory-sessions': {
      const memOpt = pillarOpt(plan, 'memory');
      if (memOpt === 'mem-external-spanner') return memoryExternalSpecs(plan);
      /** @type {Spec[]} */
      const specs =
        memOpt === 'mem-memory-bank'
          ? [cmd('ses.create-instance'), cmd('ses.session-service'), cmd('mem.create'), cmd('mem.memory-service')]
          : [cmd('ses.create-instance'), cmd('ses.session-service')];
      if (isPerRegion('memory-sessions', plan)) return withDualRegionSpecs(plan, specs);
      if (plan.multiRegionActive) specs.push(note('v3.memory-multiregion-once'));
      return specs;
    }
    case 'sandbox-env': {
      /** @type {Spec[]} */
      const specs = [cmd('sb.code-create'), cmd('sb.shell-create')];
      if (plan.inputs.privateDest || plan.inputs.vpcsc) {
        specs.push(
          cmd('sb.subnet'),
          cmd('sb.network-attachment'),
          cmd('sb.router'),
          cmd('sb.nat'),
          cmd('sb.firewall-allow'),
          cmd('sb.firewall-deny'),
          cmd('sb.egress-config'),
        );
      }
      specs.push(note('v3.sandbox-note'));
      if (isPerRegion('sandbox-env', plan)) return withDualRegionSpecs(plan, specs);
      if (plan.multiRegionActive) specs.push(note('v3.sandbox-multiregion-once'));
      return specs;
    }
    case 'rag-grounding': {
      const obo = plan.inputs.authzModel === 'user-obo';
      switch (plan.inputs.ragMode) {
        case 'rag-engine': {
          const specs = obo ? [cmd('rag.sdk-connect'), note('v3.rag-engine'), note('v3.rag-obo-vector-gap')] : [cmd('rag.sdk-connect'), note('v3.rag-engine')];
          return isPerRegion('rag-grounding', plan) ? withDualRegionSpecs(plan, specs) : specs;
        }
        case 'google-search':
          return [note('v3.rag-google-search')];
        case 'byo-vector': {
          /** @type {Spec[]} */
          const specs = obo ? [note('v3.rag-byo-vector'), note('v3.rag-obo-vector-gap')] : [note('v3.rag-byo-vector')];
          if (isPerRegion('rag-grounding', plan)) {
            specs.push({ note: 'v3.rag-byo-dual', local: dualRegionLocal(plan) });
            return withDualRegionSpecs(plan, specs);
          }
          return specs;
        }
        case 'byo-vector-external':
          return obo ? [note('v3.byo-vector-external'), note('v3.rag-obo-vector-gap')] : [note('v3.byo-vector-external')];
        default: {
          const base = note(plan.inputs.vpcsc ? 'v3.rag-vertex-search-vpcsc' : 'v3.rag-vertex-search');
          /** @type {Spec[]} */
          const specs = obo ? [base, note('v3.rag-obo-search')] : [base];
          if (plan.multiRegionActive) specs.push(note('v3.rag-vertex-search-once'));
          return specs;
        }
      }
    }
    case 'byo-siem-export':
      return [note('v3.byo-siem'), cmd('eval.alert')];
    case 'oss-eval-ci':
      return [{ use: ['eval.ragas'], local: evalJudgeLocal(plan) }, note('v3.oss-eval')];
    case 'multiregion-failover': {
      const apigeeSla = plan.cardFacts?.['apigee-edge']?.slaLabel || '>=99.9% Apigee SLA';
      const local = { ...dualRegionLocal(plan), APIGEE_SLA: k(() => apigeeSla) };
      const apigee = hasApigeeAtEdge(plan);
      const spanner = pillarActive(plan, 'memory') && pillarOpt(plan, 'memory') === 'mem-external-spanner';
      const spannerScope = plan.scopes?.['spanner-dr'];
      const spannerMr =
        spannerScope?.kind === 'multi-region' && Boolean(spannerScope.firestoreConfig && spannerScope.spannerConfigs);
      const spannerSpec = {
        note: spannerMr ? 'v3.multiregion-failover-spanner-mr' : 'v3.multiregion-failover-spanner-regional',
        local: { ...local, ...spannerDrLocal(plan) },
        sources: spannerScope?.sources ?? [],
      };
      const presentSteps = CATALOGUE.filter((e) => e.when(plan) && e.id !== 'multiregion-failover' && e.id !== 'verify');
      const sharedIds = presentSteps.filter((e) => !isPerRegion(e.id, plan)).map((e) => e.id).join(', ') || 'none';
      const regionalIds = presentSteps.filter((e) => isPerRegion(e.id, plan)).map((e) => e.id).join(', ') || 'none';
      const scopeNote = {
        note: 'v3.multiregion-failover-scopes',
        local: {
          ...local,
          SHARED_SCOPES: k(() => sharedIds),
          REGIONAL_SCOPES: k(() => regionalIds),
        },
      };
      /** @type {Spec[]} */
      const specs = [];
      if (plan.inputs.host === 'runtime') {
        specs.push(
          { note: apigee ? 'v3.multiregion-failover-runtime-apigee' : 'v3.multiregion-failover-runtime', local },
          { note: 'v3.multiregion-failover-runtime-health', local },
        );
        if (spanner) specs.push(spannerSpec);
        specs.push(scopeNote);
        specs.push({
          use: ['cloudrun.multiregion'],
          local: { SERVICE_NAME: u('BFF_FACADE_SERVICE'), REGIONS: k((n) => `${n.region},${secondaryRegion(plan)}`) },
          lead: {
            text: '# Optional: deploy a multi-region Cloud Run Backend for Frontend (BFF) facade behind Global External ALB:',
            sources: ['ha-run-multiregion-cmd'],
          },
        });
        return specs;
      }
      const hostTag = plan.inputs.host === 'cloudrun' ? 'cloudrun' : plan.inputs.host === 'gke' ? 'gke' : 'other';
      specs.push({ note: `v3.multiregion-failover-${hostTag}${apigee ? '-apigee' : ''}`, local });
      if (plan.inputs.host === 'cloudrun') specs.push({ note: 'v3.multiregion-failover-cloudrun-health', local });
      if (spanner) specs.push(spannerSpec);
      specs.push(scopeNote);
      return specs;
    }
    default:
      throw new Error(`Unexpected v3 step id: ${id}`);
  }
}

/**
 * The commands of a step for an agent on Agent Runtime.
 * @param {StepId} id
 * @param {Plan} plan
 * @returns {Spec[]}
 */
function runtimeSpecs(id, plan) {
  if (V3_STEP_IDS.includes(id)) return v3Specs(id, plan);
  if (V2_STEP_IDS.includes(id)) return v2Specs(id, plan);
  switch (id) {
    case 'apis':
      return apisSpecs(plan);
    case 'roles':
      return rolesSpecs(plan);
    case 'network':
      return withDualRegionSpecs(plan, [note('network.attachment'), cmd('network.attachment'), cmd('network.template-yaml'), cmd('network.template-import')]);
    case 'armor-template': {
      const specs = [cmd('armor.endpoint'), cmd('armor.template')];
      if (nativeGeminiBehindArmor(plan)) specs.push(note('armor.direct-gemini-failclosed'));
      if (isPerRegion('armor-template', plan)) return withDualRegionSpecs(plan, specs);
      if (plan.multiRegionActive && plan.scopes?.['model-armor']?.kind === 'multi-region') {
        specs.push(note('armor.multiregion-template'));
      }
      return specs;
    }
    case 'gateway-out':
      return isPerRegion('gateway-out', plan) ? withDualRegionSpecs(plan, gatewayOutSpecs(plan)) : gatewayOutSpecs(plan);
    case 'gateway-in': {
      const specs = [
        { use: ['gateway-in.yaml'], local: INGRESS },
        { use: ['gateway-in.import'], local: INGRESS },
      ];
      return isPerRegion('gateway-in', plan) ? withDualRegionSpecs(plan, specs) : specs;
    }
    case 'armor-attach':
      return isPerRegion('armor-attach', plan) ? withDualRegionSpecs(plan, armorAttachSpecs(plan)) : armorAttachSpecs(plan);
    case 'auth-provider':
      return isPerRegion('auth-provider', plan) ? withDualRegionSpecs(plan, authProviderSpecs(plan)) : authProviderSpecs(plan);
    case 'agent-roles':
      return agentRolesSpecs(plan);
    case 'telemetry':
      return telemetrySpecs(plan);
    case 'deploy':
      return deploySpecs(plan);
    case 'register':
      return registerSpecs(plan);
    case 'auth-binding':
      return isPerRegion('auth-binding', plan) ? withDualRegionSpecs(plan, authBindingSpecs(plan)) : authBindingSpecs(plan);
    case 'access-policy':
      return accessPolicySpecs(plan);
    case 'grant-data': {
      /** @type {Spec[]} */
      const specs = plan.multiRegionActive
        ? [
            { note: 'grant-data.multiregion-principalset', local: dualRegionLocal(plan) },
            { use: ['grant-data.principalset'], local: { RESOURCE_ID: u('DATA_RESOURCE_ID') } },
          ]
        : [cmd('grant-data.identity'), { use: ['grant-data.grant'], local: { RESOURCE_ID: u('DATA_RESOURCE_ID') } }];
      if (plan.inputs.authzModel === 'user-obo') {
        specs.push(note(plan.inputs.framework === 'adk' || has(plan, 'auth') ? 'grant-data.obo' : 'grant-data.obo-host'));
      }
      return specs;
    }
    case 'governance-engine':
      return withDualRegionSpecs(plan, [
        cmd('governance.engine'),
        cmd('governance.describe'),
        cmd('governance.ext'),
        cmd('governance.ext-import'),
        cmd('governance.policy'),
        cmd('governance.policy-import'),
      ]);
    case 'governance-policy': {
      /** @type {Spec[]} */
      const specs = [cmd('governance.agents-list'), cmd('governance.endpoint'), cmd('governance.rule')];
      if (plan.inputs.authzModel === 'hitl-policy') specs.push(note('governance-policy.hitl'));
      return withDualRegionSpecs(plan, specs);
    }
    case 'publish-ge':
      return publishSpecs(plan);
    case 'verify':
      return verifySpecs(plan);
    case 'enforce':
      return withDualRegionSpecs(plan, [cmd('enforce.check'), cmd('enforce.import')]);
    default:
      return v2Specs(id, plan);
  }
}

/**
 * The commands of a step on a host other than Agent Runtime (SPEC 10.4): the few commands the
 * fact file has, and otherwise the link to that host's set-up page.
 * @param {StepId} id
 * @param {Plan} plan
 * @returns {Spec[]}
 */
function otherHostSpecs(id, plan) {
  if (V3_STEP_IDS.includes(id)) return v3Specs(id, plan);
  if (V2_STEP_IDS.includes(id)) return v2Specs(id, plan);
  const { host } = plan.inputs;
  const door = has(plan, 'gatewayOut') || has(plan, 'gatewayIn');
  const directArmor = pillarActive(plan, 'guardrails') && pillarOpt(plan, 'guardrails') === 'guard-direct-armor';
  if (id === 'apis') {
    const specs = [host === 'gke' && door ? cmd('apis.gke') : note(`host.${host}`)];
    if (has(plan, 'registry') && !door) specs.push(cmd('apis.registry'));
    if (directArmor) specs.push(cmd('apis.armor'));
    return specs;
  }
  if (host === 'gke' && id === 'deploy') {
    /** @type {Spec[]} */
    const specs = [];
    if (has(plan, 'identity')) specs.push(note('deploy.gke-identity'));
    if (has(plan, 'registry')) specs.push(note('deploy.gke-registry'));
    specs.push(note(`host.${host}`));
    if (nativeGeminiBehindArmor(plan)) specs.push(note('armor.direct-gemini-failclosed'));
    if (plan.inputs.authzModel === 'hitl-policy') specs.push(note('deploy.hitl-gate'));
    return withDualRegionSpecs(plan, specs);
  }
  if (id === 'grant-data') {
    const specs = [note(`grant-data.${host === 'cloudrun' || host === 'gke' ? host : 'other'}`)];
    if (plan.inputs.authzModel === 'user-obo') specs.push(note('grant-data.obo-host'));
    return specs;
  }
  if (id === 'register') return registerSpecs(plan);
  if (id === 'publish-ge') return publishSpecs(plan);
  /** @type {Spec[]} */
  const specs = [note(`host.${host}`)];
  if ((id === 'armor-template' || id === 'deploy') && nativeGeminiBehindArmor(plan)) {
    specs.push(note('armor.direct-gemini-failclosed'));
  }
  if (id === 'armor-template' && plan.multiRegionActive && !isPerRegion('armor-template', plan) && plan.scopes?.['model-armor']?.kind === 'multi-region') {
    specs.push(note('armor.multiregion-template'));
  }
  if ((id === 'telemetry' || id === 'otlp-telemetry') && isPerRegion(id, plan)) {
    specs.push({ note: 'telemetry.regional-logs', local: dualRegionLocal(plan) });
  }
  if (id === 'deploy' && plan.inputs.authzModel === 'hitl-policy') specs.push(note('deploy.hitl-gate'));
  if (id === 'governance-policy' && plan.inputs.authzModel === 'hitl-policy') specs.push(note('governance-policy.hitl'));
  if (isPerRegion(id, plan)) {
    return withDualRegionSpecs(plan, specs);
  }
  return specs;
}

/**
 * Turns one spec into a command, with placeholders substituted.
 * @param {Spec} spec
 * @param {Plan} plan
 * @returns {Command}
 */
function buildCommand(spec, plan) {
  const { project: projectId, region: regionId, agent, host } = plan.inputs;
  /** @type {Names} */
  const literal = { project: projectId || 'your-project-id', region: regionId, agent: agent || 'your-agent-name' };
  if (spec.note) {
    const entry = NOTES[spec.note];
    if (!entry) throw new Error(`Unknown note: ${spec.note}`);
    const first = entry.sources.find((id) => SOURCES[id]?.kind === 'doc') ?? entry.sources[0];
    if (!first) throw new Error(`Note ${spec.note} lists no fact`);
    const text = substitute(entry.text.replaceAll('{host}', hostShort(host)), 'none', literal, spec.local);
    /** @type {SourceId[]} */
    const noteSources = [...entry.sources];
    for (const id of spec.sources ?? []) {
      if (!noteSources.includes(id)) noteSources.push(id);
    }
    return { tool: 'none', code: text, sources: noteSources, url: urlOf(first) };
  }
  const parts = (spec.use ?? []).map((id) => {
    const template = TEMPLATE_BY_ID.get(id);
    if (!template) throw new Error(`Unknown template: ${id}`);
    return template;
  });
  const first = parts[0];
  if (!first) throw new Error('A command needs a template or a note');
  /** @type {SourceId[]} */
  const sources = [];
  for (const id of [...parts.flatMap((part) => part.sources), ...(spec.lead?.sources ?? []), ...(spec.sources ?? [])]) {
    if (!sources.includes(id)) sources.push(id);
  }
  const names = first.tool === 'python' ? literal : SHELL_NAMES;
  const lines = [];
  if (spec.lead) lines.push(spec.lead.text);
  lines.push(...parts.map((part) => part.code));
  if (spec.trailer) lines.push(spec.trailer);
  /** @type {Command} */
  const command = { tool: first.tool, code: substitute(lines.join('\n'), first.tool, names, spec.local), sources, url: first.url };
  if (first.file) command.file = first.file;
  return command;
}

/**
 * The ids of the templates a plan's commands are built from. For tests and for the verifier.
 * @param {Plan} plan
 * @returns {string[]}
 */
export function templateIdsFor(plan) {
  const runtime = plan.inputs.host === 'runtime';
  return CATALOGUE.filter((entry) => entry.when(plan)).flatMap((entry) =>
    (runtime ? runtimeSpecs(entry.id, plan) : otherHostSpecs(entry.id, plan)).flatMap((spec) => spec.use ?? []),
  );
}

/* ------------------------------------------------------------------ steps */

/**
 * Whether a step is already set up (SPEC 10.1, "done").
 * @param {StepId} id
 * @param {Plan} plan
 */
function isDone(id, plan) {
  switch (id) {
    case 'gateway-out':
    case 'network':
      return have(plan, 'gatewayOut');
    case 'gateway-in':
      return have(plan, 'gatewayIn');
    case 'armor-template':
    case 'armor-attach':
      return have(plan, 'armor');
    case 'governance-engine':
      return have(plan, 'governance');
    default:
      return false;
  }
}

/**
 * Stable topological sort on `after`: among the steps whose predecessors are all placed,
 * the one earliest in the catalogue goes next.
 * @param {{ id: StepId, after: StepId[] }[]} items   in catalogue order
 * @returns {StepId[]}
 */
export function orderSteps(items) {
  /** @type {StepId[]} */
  const placed = [];
  const left = items.slice();
  while (left.length > 0) {
    const index = left.findIndex((item) => item.after.every((id) => placed.includes(id)));
    if (index < 0) throw new Error(`Setup steps depend on each other in a circle: ${left.map((s) => s.id).join(', ')}`);
    const [next] = left.splice(index, 1);
    if (next) placed.push(next.id);
  }
  return placed;
}

/**
 * The ordered setup steps of a plan.
 * @param {Plan} plan
 * @returns {Step[]}
 */
export function buildSteps(plan) {
  const present = CATALOGUE.filter((entry) => entry.when(plan));
  const ids = new Set(present.map((entry) => entry.id));
  const drafts = present.map((entry) => {
    const after =
      entry.id === 'verify'
        ? present.map((other) => other.id).filter((id) => id !== 'verify' && id !== 'enforce')
        : entry.after.filter((id) => ids.has(id));
    return { entry, id: entry.id, after };
  });
  const order = orderSteps(drafts);
  const runtime = plan.inputs.host === 'runtime';
  return drafts
    .slice()
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
    .map(({ entry, after }) => {
      const specs = runtime ? runtimeSpecs(entry.id, plan) : otherHostSpecs(entry.id, plan);
      const commands = specs.map((spec) => buildCommand(spec, plan));
      const terraform = runtime ? (TERRAFORM[entry.id] ?? []) : [];
      const entrySources = typeof entry.sources === 'function' ? entry.sources(plan) : entry.sources;
      /** @type {SourceId[]} */
      const sources = [];
      for (const id of [...entrySources, ...commands.flatMap((command) => command.sources), ...terraform.map((item) => item.fact)]) {
        if (!sources.includes(id)) sources.push(id);
      }
      return {
        id: entry.id,
        parts: entry.parts.filter((part) => has(plan, part)),
        pillars: [...entry.pillars],
        title: entry.title(plan),
        why: typeof entry.why === 'function' ? entry.why(plan) : entry.why,
        scope: entry.scope,
        locationScope: stepLocationMode(entry.id, plan),
        after,
        done: isDone(entry.id, plan),
        fixedAtCreate: entry.fixedAtCreate,
        commands,
        terraform: [...new Set(terraform.map((item) => item.name))],
        sources,
      };
    });
}
