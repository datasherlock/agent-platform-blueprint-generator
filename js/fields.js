// @ts-check
/**
 * The v3 Left Requirements Workbench inputs: names, defaults, limits, and sanitization (SPEC-v3 section 3).
 */
import {
  ACTION_NAMES,
  AUTHZ_MODEL_NAMES,
  CALLER_NAMES,
  CREDS_NAMES,
  CRITICALITY_NAMES,
  ENCRYPTION_NAMES,
  EVAL_MODE_NAMES,
  EVAL_STACK_NAMES,
  FRAMEWORK_NAMES,
  IDP_STACK_NAMES,
  MEMORY_MODE_NAMES,
  MODEL_MODE_NAMES,
  MULTI_REGION_NAMES,
  PART_NAMES,
  PILLAR_IDS,
  PILLAR_NAMES,
  PILLAR_OVERRIDE_NAMES,
  RAG_MODE_NAMES,
  SECRETS_STACK_NAMES,
  SENSITIVITY_NAMES,
  SIEM_STACK_NAMES,
  TOOL_ACCESS_NAMES,
  capitalize,
  hostLabel,
} from './names.js';

/**
 * @typedef {import('./types.js').Inputs} Inputs
 * @typedef {import('./types.js').InputKey} InputKey
 * @typedef {import('./types.js').Field} Field
 * @typedef {import('./types.js').PartId} PartId
 * @typedef {import('./types.js').PillarId} PillarId
 * @typedef {import('./types.js').HavePart} HavePart
 * @typedef {import('./types.js').Host} Host
 */

/** The nine low-level control services, in fixed order. */
export const PART_IDS = /** @type {readonly PartId[]} */ (
  Object.freeze(['identity', 'gatewayIn', 'gatewayOut', 'registry', 'access', 'armor', 'governance', 'auth', 'telemetry'])
);

/** The project-level parts a platform team sets up once, in PART_IDS order. */
export const HAVE_PARTS = /** @type {readonly HavePart[]} */ (Object.freeze(['gatewayIn', 'gatewayOut', 'armor', 'governance']));

/** The seven architectural pillars with an explicit ov_<pillar> override (deploy, model, resilience patch host/modelMode/multiRegion directly). */
export const OVERRIDE_PILLARS = /** @type {readonly Exclude<PillarId, 'deploy'|'model'|'resilience'>[]} */ (
  Object.freeze(['identity', 'secrets', 'gateway', 'guardrails', 'memory', 'tools', 'eval'])
);

/**
 * The input that holds a pillar's override, or null for deploy, model, and resilience.
 * @param {PillarId} pillar
 * @returns {InputKey | null}
 */
export function pillarOverrideKey(pillar) {
  return pillar === 'deploy' || pillar === 'model' || pillar === 'resilience' ? null : /** @type {InputKey} */ (`ov_${pillar}`);
}

/**
 * Legacy helper returning null in v3 because overrides live on pillars.
 * @param {PartId} _part
 * @returns {InputKey | null}
 */
export function overrideKey(_part) {
  return null;
}

/** The 23 regions of fact `loc-features`, in the order of that fact. */
export const REGIONS = Object.freeze([
  'us-east1',
  'us-east4',
  'us-west1',
  'us-central1',
  'europe-west1',
  'europe-west2',
  'europe-west3',
  'europe-west4',
  'europe-west6',
  'europe-west8',
  'europe-southwest1',
  'asia-east1',
  'asia-east2',
  'asia-northeast1',
  'asia-northeast3',
  'asia-south1',
  'asia-southeast1',
  'asia-southeast2',
  'australia-southeast2',
  'me-west1',
  'northamerica-northeast1',
  'northamerica-northeast2',
  'southamerica-east1',
]);

/** @type {Readonly<Inputs>} */
export const DEFAULT_INPUTS = Object.freeze({
  criticality: 'tier2',
  multiRegion: 'auto',
  callers: 'app',
  framework: 'adk',
  host: 'runtime',
  region: 'us-central1',
  modelMode: 'gemini-payg',
  memoryMode: 'sessions',
  ragMode: 'none',
  evalMode: 'offline',
  mcpServers: 2,
  otherAgents: 0,
  apis: 0,
  toolAccess: 'direct',
  googleData: true,
  sandbox: false,
  privateDest: false,
  creds: 'none',
  actions: 'read',
  sensitivity: 'internal',
  untrusted: false,
  vpcsc: false,
  encryption: 'google-managed',
  hipaa: false,
  dataResidency: false,
  authzModel: 'agent-rbac',
  enableGovernance: false,
  allowPreview: true,
  secretsStack: 'gcp-native',
  idpStack: 'gcp-iam',
  siemStack: 'cloud-native',
  evalStack: 'gcp-native',
  project: '',
  agent: '',
  ov_identity: 'auto',
  ov_secrets: 'auto',
  ov_gateway: 'auto',
  ov_guardrails: 'auto',
  ov_memory: 'auto',
  ov_tools: 'auto',
  ov_eval: 'auto',
  have: /** @type {HavePart[]} */ (/** @type {unknown} */ (Object.freeze([]))),
});

/**
 * @template {string} T
 * @param {Readonly<Record<T, string>>} names
 * @returns {{ value: string, label: string }[]}
 */
function choicesFrom(names) {
  return Object.entries(names).map(([value, label]) => ({ value, label: capitalize(String(label)) }));
}

const HOSTS = /** @type {const} */ (['runtime', 'cloudrun', 'gke', 'other']);

/** @type {Field[]} */
const ORDINARY = [
  // Group 1: Workload & Criticality
  {
    key: 'criticality',
    code: 'ct',
    type: 'choice',
    label: 'Criticality tier',
    help: 'Sets target uptime, high availability (HA), disaster recovery (DR), and deferral.',
    group: 'workload',
    choices: choicesFrom(CRITICALITY_NAMES),
    sources: ['c-blueprint-rpo-rto', 'c-defer-tier3'],
  },
  {
    key: 'multiRegion',
    code: 'mr',
    type: 'choice',
    label: 'Regional topology',
    help: 'Single region, or active-active multi-region (automatic turns on for Tier 1).',
    group: 'workload',
    choices: choicesFrom(MULTI_REGION_NAMES),
    sources: ['ha-run-multiregion-purpose', 'ha-gke-mc-gateway', 'ha-rt-multiregion-endpoints'],
  },
  {
    key: 'callers',
    code: 'c',
    type: 'choice',
    label: 'Used by',
    help: 'Who or what sends requests to the agent.',
    group: 'workload',
    choices: choicesFrom(CALLER_NAMES),
    sources: [],
  },
  // Group 2: Stack & Model Availability
  {
    key: 'framework',
    code: 'fw',
    type: 'choice',
    label: 'Framework',
    help: 'Agent SDK or orchestration framework.',
    group: 'stack',
    choices: choicesFrom(FRAMEWORK_NAMES),
    sources: ['rt-fw-adk-full', 'rt-fw-sdk-templates', 'rt-fw-custom'],
  },
  {
    key: 'host',
    code: 'h',
    type: 'choice',
    label: 'Runtime host',
    help: 'Compute platform where the agent executes.',
    group: 'stack',
    choices: HOSTS.map((host) => ({ value: host, label: capitalize(hostLabel(host)) })),
    sources: [],
  },
  {
    key: 'region',
    code: 'r',
    type: 'choice',
    label: 'Primary region',
    help: 'Controls service availability and regional data residency across 23 Agent Platform regions (Agent Identity is Preview in us-east7, us-west8, europe-west6, and europe-west8).',
    group: 'stack',
    choices: REGIONS.map((region) => ({ value: region, label: region })),
    sources: ['loc-residency', 'loc-features'],
  },
  {
    key: 'modelMode',
    code: 'mm',
    type: 'choice',
    label: 'Model availability',
    help: 'Gemini endpoint topology, Provisioned Throughput (PT), Model Garden Model as a Service (MaaS), or external API.',
    group: 'stack',
    choices: choicesFrom(MODEL_MODE_NAMES),
    sources: ['mod-global-availability', 'mod-pt-overview', 'mod-claude-maas', 'gw-llm-access'],
  },
  // Group 3: Memory, Tools & Evals
  {
    key: 'memoryMode',
    code: 'mem',
    type: 'choice',
    label: 'Memory & state',
    help: 'Stateless, Sessions, Memory Bank, or external multi-region Spanner/Firestore.',
    group: 'tools',
    choices: choicesFrom(MEMORY_MODE_NAMES),
    sources: ['ses-history', 'mem-remembers', 'ha-spanner-sla'],
  },
  {
    key: 'ragMode',
    code: 'rag',
    type: 'choice',
    label: 'Search & RAG',
    help: 'Retrieval-Augmented Generation (RAG) via Agent Search, RAG Engine, Google Search, GCP VPC vectors, or external third-party vector stores.',
    group: 'tools',
    choices: choicesFrom(RAG_MODE_NAMES),
    sources: ['rag-overview', 'rag-search-rename', 'rag-search-acl', 'rag-vector-db-choices', 'rag-byo-alloydb-scann', 'c-ext-vector-egress'],
  },
  {
    key: 'evalMode',
    code: 'ev',
    type: 'choice',
    label: 'Offline & online trace evals',
    help: 'Choose manual checks, CI/CD offline regressions, or continuous async Cloud Trace online monitoring.',
    group: 'tools',
    choices: choicesFrom(EVAL_MODE_NAMES),
    sources: ['eval-kinds', 'eval-offline-what', 'eval-online-what', 'eval-online-loop', 'eval-alerts-source'],
  },
  {
    key: 'mcpServers',
    code: 'mcp',
    type: 'integer',
    label: 'MCP tool servers',
    help: 'Model Context Protocol (MCP) tool servers the agent calls.',
    group: 'tools',
    min: 0,
    max: 50,
    sources: [],
  },
  {
    key: 'otherAgents',
    code: 'ag',
    type: 'integer',
    label: 'A2A peer agents',
    help: 'Other agent-to-agent (A2A) peers the agent calls.',
    group: 'tools',
    min: 0,
    max: 50,
    sources: [],
  },
  {
    key: 'apis',
    code: 'api',
    type: 'integer',
    label: 'Outside REST APIs',
    help: 'External REST APIs and services the agent calls directly.',
    group: 'tools',
    min: 0,
    max: 50,
    sources: [],
  },
  {
    key: 'toolAccess',
    code: 'ta',
    type: 'choice',
    label: 'Tool & API access path',
    help: 'Direct through the egress gateway, in-path through an Apigee proxy (no direct backend access), or egress gateway with Apigee policy checks (without forwarding).',
    group: 'tools',
    wide: true,
    choices: choicesFrom(TOOL_ACCESS_NAMES),
    sources: ['alt-gw-apigee-when', 'apigee-mcp-discovery-proxy', 'apigee-extproc-no-forward', 'apigee-extproc-policies-supported'],
  },
  {
    key: 'googleData',
    code: 'gd',
    type: 'boolean',
    label: 'Google Cloud data',
    help: 'Reads or writes BigQuery, Cloud Storage, or Search grounding stores.',
    group: 'tools',
    sources: [],
  },
  {
    key: 'sandbox',
    code: 'sb',
    type: 'boolean',
    label: 'Code / browser sandbox',
    help: 'Uses Agent Sandbox for untrusted code execution or computer use.',
    group: 'tools',
    sources: ['sb-ga', 'sb-code-any-host', 'sb-egress-via-psc'],
  },
  {
    key: 'privateDest',
    code: 'pd',
    type: 'boolean',
    label: 'Private VPC destinations',
    help: 'Reaches private VPC endpoints over Private Service Connect.',
    group: 'tools',
    sources: ['gwn-when-vpc', 'mod-multiregion-psc'],
  },
  {
    key: 'creds',
    code: 'cr',
    type: 'choice',
    label: 'External credentials',
    help: 'How the agent authenticates to outside services.',
    group: 'tools',
    choices: choicesFrom(CREDS_NAMES),
    sources: ['am-api-key-when', 'am-2lo-when', 'am-3lo-when'],
  },
  {
    key: 'actions',
    code: 'act',
    type: 'choice',
    label: 'Tool actions',
    help: 'Read-only lookups, or write actions (send, pay, update).',
    group: 'tools',
    wide: true,
    choices: choicesFrom(ACTION_NAMES),
    sources: [],
  },
  // Group 4: Security, KMS & Compliance
  {
    key: 'sensitivity',
    code: 's',
    type: 'choice',
    label: 'Data sensitivity',
    help: 'Highest data classification the agent handles.',
    group: 'security',
    choices: choicesFrom(SENSITIVITY_NAMES),
    sources: [],
  },
  {
    key: 'untrusted',
    code: 'ut',
    type: 'boolean',
    label: 'Untrusted external text',
    help: 'Reads third-party web pages, emails, or user file uploads.',
    group: 'security',
    sources: [],
  },
  {
    key: 'vpcsc',
    code: 'vs',
    type: 'boolean',
    label: 'VPC Service Controls',
    help: 'Project sits inside a VPC Service Controls security perimeter.',
    group: 'security',
    sources: [],
  },
  {
    key: 'encryption',
    code: 'enc',
    type: 'choice',
    label: 'Encryption & KMS',
    help: 'Google-managed keys, Cloud Key Management Service (KMS), or External Key Manager (EKM).',
    group: 'security',
    choices: choicesFrom(ENCRYPTION_NAMES),
    sources: ['kms-overview', 'kms-ekm-purpose', 'kms-ekm-partners'],
  },
  {
    key: 'hipaa',
    code: 'hp',
    type: 'boolean',
    label: 'HIPAA regulated',
    help: 'Workload falls under HIPAA compliance boundaries.',
    group: 'security',
    sources: [],
  },
  {
    key: 'dataResidency',
    code: 'dr',
    type: 'boolean',
    label: 'Strict regional residency',
    help: 'Keep data and machine-learning processing inside the chosen jurisdiction.',
    group: 'security',
    sources: ['loc-residency', 'mod-global-no-residency', 'mod-multiregion-residency'],
  },
  {
    key: 'authzModel',
    code: 'az',
    type: 'choice',
    label: 'Authorization model',
    help: 'How tools, data, and actions authorize calls: agent Role-Based Access Control (RBAC), user On-Behalf-Of (OBO) delegation, or Human-in-the-Loop (HITL) approval.',
    group: 'security',
    wide: true,
    choices: choicesFrom(AUTHZ_MODEL_NAMES),
    sources: ['id-three-identities', 'uap-what', 'rag-search-acl', 'c-hitl-write'],
  },
  {
    key: 'enableGovernance',
    code: 'sg',
    type: 'boolean',
    label: 'Action rules (Preview)',
    help: 'Opt in to Semantic governance policies (Preview, needs private network setup).',
    group: 'security',
    sources: ['gov-preview', 'gov-gateway-vpc'],
  },
  {
    key: 'allowPreview',
    code: 'pv',
    type: 'boolean',
    label: 'Allow Preview features',
    help: 'Allow features Google marks Preview or Limited Preview.',
    group: 'security',
    sources: [],
  },
  // Group 5: Customer BYO / 3P Stack & Names
  {
    key: 'secretsStack',
    code: 'sec',
    type: 'choice',
    label: 'Secrets vault stack',
    help: 'GCP-native Auth Manager / Secret Manager, or customer HashiCorp Vault (HCV).',
    group: 'byo',
    choices: choicesFrom(SECRETS_STACK_NAMES),
    sources: ['am-what', 'kms-secret-regional', 'c-byo-hcv'],
  },
  {
    key: 'idpStack',
    code: 'idp',
    type: 'choice',
    label: 'Identity provider (IdP)',
    help: 'Google IAM only, or Okta / Microsoft Entra ID federation via Workforce and Workload Identity Federation (WIF).',
    group: 'byo',
    choices: choicesFrom(IDP_STACK_NAMES),
    sources: ['byo-idp-workforce', 'byo-idp-workforce-vs-workload'],
  },
  {
    key: 'siemStack',
    code: 'siem',
    type: 'choice',
    label: 'SIEM & APM target',
    help: 'Cloud Trace and Logging, or Datadog / Splunk Security Information and Event Management (SIEM) and Application Performance Monitoring (APM) export.',
    group: 'byo',
    choices: choicesFrom(SIEM_STACK_NAMES),
    sources: ['byo-siem-log-router', 'byo-siem-splunk', 'byo-siem-datadog'],
  },
  {
    key: 'evalStack',
    code: 'evs',
    type: 'choice',
    label: 'Evaluation stack',
    help: 'Vertex AI Agent Evaluation, open-source Retrieval-Augmented Generation (RAG) suites (RAGAS, DeepEval, TruLens, Promptfoo), or Hybrid.',
    group: 'byo',
    choices: choicesFrom(EVAL_STACK_NAMES),
    sources: ['eval-kinds', 'alt-eval-genai-client', 'c-eval-oss', 'c-eval-hybrid'],
  },
  {
    key: 'project',
    code: 'p',
    type: 'text',
    label: 'Project ID',
    help: '6 to 30 lowercase letters, digits, or hyphens (start with a-z, end with a-z or 0-9).',
    group: 'meta',
    optional: true,
    pattern: '[a-z][a-z0-9-]{4,28}[a-z0-9]',
    sources: [],
  },
  {
    key: 'agent',
    code: 'n',
    type: 'text',
    label: 'Agent name',
    help: '2 to 43 lowercase letters, digits, or hyphens (start with a-z, end with a-z or 0-9).',
    group: 'meta',
    optional: true,
    pattern: '[a-z][a-z0-9-]{0,41}[a-z0-9]',
    sources: [],
  },
];

/** @type {Field[]} */
const OVERRIDES = OVERRIDE_PILLARS.map((pillar) => ({
  key: /** @type {InputKey} */ (`ov_${pillar}`),
  code: `p.${pillar}`,
  type: 'choice',
  label: PILLAR_NAMES[pillar].short,
  help: 'Pick #1, #2, #3, or Defer for this pillar.',
  group: 'choices',
  choices: choicesFrom(PILLAR_OVERRIDE_NAMES),
  sources: [],
}));

/** @type {Field} */
const HAVE = {
  key: 'have',
  code: 'hv',
  type: 'parts',
  label: 'Already set up',
  help: 'Already set up in this project and region.',
  group: 'choices',
  choices: HAVE_PARTS.map((part) => ({ value: part, label: PART_NAMES[part].plain })),
  sources: ['gw-one-gateway-per-project-region'],
};

/** Forty-two fields: thirty-four ordinary workbench inputs, seven pillar overrides, `have`. Order is the URL hash order. */
export const FIELDS = /** @type {readonly Field[]} */ (Object.freeze([...ORDINARY, ...OVERRIDES, HAVE]));

/** @param {string} group */
const keysOf = (group) => FIELDS.filter((field) => field.group === group).map((field) => field.key);

/** `Field.group` holds a group's `id`. The 5 Left Workbench groups plus `choices`. */
export const GROUPS = /** @type {readonly { id: string, label: string, keys: InputKey[], collapsed?: boolean }[]} */ (
  Object.freeze([
    { id: 'workload', label: '1. Workload & Criticality', keys: keysOf('workload') },
    { id: 'stack', label: '2. Stack & Model', keys: keysOf('stack') },
    { id: 'tools', label: '3. Memory, RAG, Tools & Evals', keys: keysOf('tools') },
    { id: 'security', label: '4. Security, KMS & Compliance', keys: keysOf('security') },
    { id: 'byo', label: '5. Customer BYO / 3P Stack', keys: keysOf('byo') },
    { id: 'choices', label: 'Pillar overrides', keys: keysOf('choices'), collapsed: true },
  ])
);

/** @type {Map<string, Field>} */
const BY_KEY = new Map(FIELDS.map((field) => [field.key, field]));

/**
 * @param {InputKey} key
 * @returns {Field}
 */
export function fieldFor(key) {
  const field = BY_KEY.get(key);
  if (!field) throw new Error(`Unknown input: ${key}`);
  return field;
}

/**
 * Makes one raw value safe for a field. Numbers are rounded and held within the field's limits.
 * @param {Field} field
 * @param {unknown} raw
 * @returns {unknown}    undefined when the value cannot be used
 */
export function coerce(field, raw) {
  switch (field.type) {
    case 'boolean':
      if (typeof raw === 'boolean') return raw;
      if (raw === '1' || raw === 'true') return true;
      if (raw === '0' || raw === 'false') return false;
      return undefined;
    case 'choice': {
      const match = field.choices?.find((choice) => choice.value === raw);
      return match ? match.value : undefined;
    }
    case 'integer': {
      if (typeof raw === 'string' && !/^\s*-?\d+(\.\d+)?\s*$/.test(raw)) return undefined;
      const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN;
      if (!Number.isFinite(n)) return undefined;
      return Math.min(field.max ?? Infinity, Math.max(field.min ?? 0, Math.round(n)));
    }
    case 'text':
      if (typeof raw !== 'string') return undefined;
      if (field.optional && raw === '') return '';
      return new RegExp(`^(?:${field.pattern ?? '.*'})$`).test(raw) ? raw : undefined;
    case 'parts': {
      const list = typeof raw === 'string' ? raw.split('.') : Array.isArray(raw) ? raw : undefined;
      if (!list) return undefined;
      const allowed = (field.choices ?? []).map((choice) => choice.value);
      return allowed.filter((value) => list.includes(value));
    }
    default:
      return undefined;
  }
}

/**
 * Turns anything into a full, valid set of inputs. Unknown keys are ignored; bad values fall back to defaults.
 * @param {Record<string, unknown>} raw
 * @returns {Inputs}
 */
export function sanitize(raw) {
  /** @type {Record<string, unknown>} */
  const out = { ...DEFAULT_INPUTS, have: [] };
  if (raw && typeof raw === 'object') {
    for (const field of FIELDS) {
      if (!Object.prototype.hasOwnProperty.call(raw, field.key)) continue;
      const value = coerce(field, raw[field.key]);
      if (value !== undefined) out[field.key] = value;
    }
  }
  return /** @type {Inputs} */ (/** @type {unknown} */ (out));
}

/**
 * The value of a field as words, for diffs, Compare, and accessibility labels.
 * @param {Field} field
 * @param {Inputs} inputs
 * @returns {string}
 */
export function displayValue(field, inputs) {
  const value = inputs[field.key];
  switch (field.type) {
    case 'boolean':
      return value ? 'Yes' : 'No';
    case 'choice':
      return field.choices?.find((choice) => choice.value === value)?.label ?? String(value);
    case 'parts': {
      const list = Array.isArray(value) ? value : [];
      const labels = (field.choices ?? []).filter((choice) => list.includes(/** @type {HavePart} */ (choice.value))).map((choice) => choice.label);
      return labels.length ? labels.join(', ') : 'Nothing yet';
    }
    default:
      if (field.type === 'text' && field.optional && value === '') return 'not set';
      return String(value);
  }
}

export { PILLAR_IDS };
