// @ts-check
/**
 * The inputs: what each one is called, its default, its limits, and how a raw value is made safe (SPEC 4.2).
 */
import {
  ACTION_NAMES,
  CALLER_NAMES,
  CREDS_NAMES,
  ENV_NAMES,
  FRAMEWORK_NAMES,
  MODEL_NAMES,
  OVERRIDE_NAMES,
  PART_NAMES,
  SENSITIVITY_NAMES,
  capitalize,
  hostLabel,
} from './names.js';

/**
 * @typedef {import('./types.js').Inputs} Inputs
 * @typedef {import('./types.js').InputKey} InputKey
 * @typedef {import('./types.js').Field} Field
 * @typedef {import('./types.js').PartId} PartId
 * @typedef {import('./types.js').HavePart} HavePart
 * @typedef {import('./types.js').Host} Host
 */

/** The nine control services, in the order used everywhere. */
export const PART_IDS = /** @type {readonly PartId[]} */ (
  Object.freeze(['identity', 'gatewayIn', 'gatewayOut', 'registry', 'access', 'armor', 'governance', 'auth', 'telemetry'])
);

/** The project-level parts a platform team sets up once, in PART_IDS order. */
export const HAVE_PARTS = /** @type {readonly HavePart[]} */ (Object.freeze(['gatewayIn', 'gatewayOut', 'armor', 'governance']));

/** Parts the user can force in or out. Access rules follow the exit door, so they have no override. */
export const OVERRIDE_PARTS = /** @type {readonly Exclude<PartId, 'access'>[]} */ (
  Object.freeze(['identity', 'gatewayIn', 'gatewayOut', 'registry', 'armor', 'governance', 'auth', 'telemetry'])
);

/**
 * The input that holds a part's override, or null for access rules.
 * @param {PartId} part
 * @returns {InputKey | null}
 */
export function overrideKey(part) {
  return part === 'access' ? null : /** @type {InputKey} */ (`ov_${part}`);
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
  framework: 'adk',
  host: 'runtime',
  region: 'us-central1',
  env: 'production',
  callers: 'app',
  model: 'google',
  mcpServers: 2,
  otherAgents: 0,
  apis: 0,
  googleData: true,
  creds: 'none',
  privateDest: false,
  sensitivity: 'internal',
  actions: 'read',
  untrusted: false,
  allowPreview: true,
  vpcsc: false,
  cmek: false,
  hipaa: false,
  project: 'my-project',
  agent: 'my-agent',
  ov_identity: 'auto',
  ov_gatewayIn: 'auto',
  ov_gatewayOut: 'auto',
  ov_registry: 'auto',
  ov_armor: 'auto',
  ov_governance: 'auto',
  ov_auth: 'auto',
  ov_telemetry: 'auto',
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
  {
    key: 'framework',
    code: 'fw',
    type: 'choice',
    label: 'Built with',
    help: "What the agent's code is written in.",
    group: 'agent',
    choices: choicesFrom(FRAMEWORK_NAMES),
    sources: ['rt-fw-adk-full', 'rt-fw-sdk-templates', 'rt-fw-custom'],
  },
  {
    key: 'host',
    code: 'h',
    type: 'choice',
    label: 'Runs on',
    help: "Where the agent's code runs.",
    group: 'agent',
    choices: HOSTS.map((host) => ({ value: host, label: capitalize(hostLabel(host)) })),
    sources: [],
  },
  {
    key: 'region',
    code: 'r',
    type: 'choice',
    label: 'Region',
    help: 'Decides which control services are available and where data rests.',
    group: 'agent',
    choices: REGIONS.map((region) => ({ value: region, label: region })),
    sources: ['loc-residency', 'loc-features'],
  },
  {
    key: 'env',
    code: 'e',
    type: 'choice',
    label: 'Stage of work',
    help: 'Trying it out, or going to production.',
    group: 'agent',
    choices: choicesFrom(ENV_NAMES),
    sources: [],
  },
  {
    key: 'callers',
    code: 'c',
    type: 'choice',
    label: 'Used by',
    help: 'Who or what sends it requests.',
    group: 'callers',
    choices: choicesFrom(CALLER_NAMES),
    sources: [],
  },
  {
    key: 'model',
    code: 'm',
    type: 'choice',
    label: 'AI model',
    help: 'A model on the platform, or one hosted elsewhere.',
    group: 'reaches',
    choices: choicesFrom(MODEL_NAMES),
    sources: [],
  },
  {
    key: 'mcpServers',
    code: 'mcp',
    type: 'integer',
    label: 'Tool servers',
    help: 'Tool servers (MCP servers) it calls.',
    group: 'reaches',
    min: 0,
    max: 50,
    sources: [],
  },
  {
    key: 'otherAgents',
    code: 'ag',
    type: 'integer',
    label: 'Other agents',
    help: 'Other agents it calls.',
    group: 'reaches',
    min: 0,
    max: 50,
    sources: [],
  },
  {
    key: 'apis',
    code: 'api',
    type: 'integer',
    label: 'Outside services',
    help: 'Outside APIs and services it calls directly.',
    group: 'reaches',
    min: 0,
    max: 50,
    sources: [],
  },
  {
    key: 'googleData',
    code: 'gd',
    type: 'boolean',
    label: 'Google Cloud data',
    help: 'Reads or writes BigQuery, Cloud Storage and the like.',
    group: 'reaches',
    sources: [],
  },
  {
    key: 'creds',
    code: 'cr',
    type: 'choice',
    label: 'Signing in to outside services',
    help: 'How the agent signs in to services outside Google Cloud.',
    group: 'reaches',
    choices: choicesFrom(CREDS_NAMES),
    sources: ['am-api-key-when', 'am-2lo-when', 'am-3lo-when'],
  },
  {
    key: 'privateDest',
    code: 'pd',
    type: 'boolean',
    label: 'Private destinations',
    help: 'Some destinations are on a private network.',
    group: 'reaches',
    sources: ['gwn-when-vpc'],
  },
  {
    key: 'sensitivity',
    code: 's',
    type: 'choice',
    label: 'Data sensitivity',
    help: 'The most sensitive data the agent sees.',
    group: 'risk',
    choices: choicesFrom(SENSITIVITY_NAMES),
    sources: [],
  },
  {
    key: 'actions',
    code: 'act',
    type: 'choice',
    label: 'What it can do',
    help: 'Only looks things up, or can change things (send, pay, update).',
    group: 'risk',
    choices: choicesFrom(ACTION_NAMES),
    sources: [],
  },
  {
    key: 'untrusted',
    code: 'ut',
    type: 'boolean',
    label: 'Outside content',
    help: 'Reads content your organisation did not write: web pages, emails, uploads.',
    group: 'risk',
    sources: [],
  },
  {
    key: 'allowPreview',
    code: 'pv',
    type: 'boolean',
    label: 'Preview features',
    help: 'Allow features Google marks Preview.',
    group: 'risk',
    sources: [],
  },
  {
    key: 'vpcsc',
    code: 'vs',
    type: 'boolean',
    label: 'Service perimeter',
    help: 'The project is inside a VPC Service Controls perimeter.',
    group: 'compliance',
    sources: [],
  },
  {
    key: 'cmek',
    code: 'ck',
    type: 'boolean',
    label: 'Your own encryption keys',
    help: 'Data has to be encrypted with keys you hold.',
    group: 'compliance',
    sources: [],
  },
  {
    key: 'hipaa',
    code: 'hp',
    type: 'boolean',
    label: 'HIPAA',
    help: 'The workload falls under HIPAA.',
    group: 'compliance',
    sources: [],
  },
  {
    key: 'project',
    code: 'p',
    type: 'text',
    label: 'Project ID',
    help: 'Used in the commands.',
    group: 'names',
    pattern: '[a-z][a-z0-9-]{4,28}[a-z0-9]',
    sources: [],
  },
  {
    key: 'agent',
    code: 'n',
    type: 'text',
    label: 'Agent name',
    help: 'Used in the commands.',
    group: 'names',
    pattern: '[a-z][a-z0-9-]{0,61}[a-z0-9]',
    sources: [],
  },
];

/** @type {Field[]} */
const OVERRIDES = OVERRIDE_PARTS.map((part) => ({
  key: /** @type {InputKey} */ (`ov_${part}`),
  code: `o.${part}`,
  type: 'choice',
  label: PART_NAMES[part].plain,
  help: 'Decide this control service yourself.',
  group: 'choices',
  choices: choicesFrom(OVERRIDE_NAMES),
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

/** Thirty fields: twenty-one ordinary inputs, eight overrides, `have`. Order is the order of the URL hash. */
export const FIELDS = /** @type {readonly Field[]} */ (Object.freeze([...ORDINARY, ...OVERRIDES, HAVE]));

/** @param {string} group */
const keysOf = (group) => FIELDS.filter((field) => field.group === group).map((field) => field.key);

/** `Field.group` holds a group's `id`. */
export const GROUPS = /** @type {readonly { id: string, label: string, keys: InputKey[], collapsed?: boolean }[]} */ (
  Object.freeze([
    { id: 'agent', label: 'Agent', keys: keysOf('agent') },
    { id: 'callers', label: 'Callers', keys: keysOf('callers') },
    { id: 'reaches', label: 'Reaches', keys: keysOf('reaches') },
    { id: 'risk', label: 'Risk', keys: keysOf('risk') },
    { id: 'compliance', label: 'Compliance', keys: keysOf('compliance') },
    { id: 'names', label: 'Names', keys: keysOf('names') },
    { id: 'choices', label: 'Your choices', keys: keysOf('choices'), collapsed: true },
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
 * @param {unknown} raw  a string from the URL or a control, or an already typed value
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
      return new RegExp(`^(?:${field.pattern ?? '.*'})$`).test(raw) ? raw : undefined;
    case 'parts': {
      const list = typeof raw === 'string' ? raw.split('.') : Array.isArray(raw) ? raw : undefined;
      if (!list) return undefined;
      const allowed = (field.choices ?? []).map((choice) => choice.value);
      // Unknown names are dropped; the rest come out once each, in the fixed order.
      return allowed.filter((value) => list.includes(value));
    }
    default:
      return undefined;
  }
}

/**
 * Turns anything into a full, valid set of inputs. Unknown keys are ignored; bad values fall back to the default.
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
 * The value of a field as words, for a summary line or a control that is shut.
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
      return String(value);
  }
}
