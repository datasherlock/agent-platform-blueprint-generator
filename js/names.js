// @ts-check
/**
 * Every name and fixed word the engine, the checks, the steps, the summary and the views share (SPEC 2).
 * Plain name first, product name second. No rule lives here.
 */

/**
 * @typedef {import('./types.js').PartId} PartId
 * @typedef {import('./types.js').NodeId} NodeId
 * @typedef {import('./types.js').Host} Host
 * @typedef {import('./types.js').Framework} Framework
 * @typedef {import('./types.js').Callers} Callers
 * @typedef {import('./types.js').Sensitivity} Sensitivity
 * @typedef {import('./types.js').Status} Status
 * @typedef {import('./types.js').Basis} Basis
 * @typedef {import('./types.js').Stage} Stage
 * @typedef {import('./types.js').Mark} Mark
 * @typedef {import('./types.js').Level} Level
 * @typedef {import('./types.js').Override} Override
 * @typedef {import('./types.js').DestKind} DestKind
 * @typedef {import('./types.js').SourceId} SourceId
 */

export const APP_NAME = 'Agent Control Plane Planner';

/** The product, named in full once (bar subtitle and About), then by the short form. */
export const PLATFORM_NAME = 'Gemini Enterprise Agent Platform';
export const PLATFORM_SHORT = 'the platform';

/**
 * Product names and terms of art, so that no rule or check spells one out by hand.
 * @satisfies {Record<string, string>}
 */
export const PRODUCT = {
  runtime: 'Agent Runtime',
  cloudRun: 'Cloud Run',
  gke: 'GKE',
  adk: 'ADK',
  armor: 'Model Armor',
  gemini: 'Gemini',
  ge: 'Gemini Enterprise',
  otel: 'OpenTelemetry',
  scc: 'Security Command Center',
  openai: 'OpenAI',
  grpc: 'gRPC',
  a2a: 'A2A',
  rest: 'REST API',
  hipaa: 'HIPAA',
  sessions: 'Sessions',
  memoryBank: 'Memory Bank',
};

/** @type {Readonly<Record<PartId, { plain: string, product: string, line: string, sources: SourceId[] }>>} */
export const PART_NAMES = {
  identity: {
    plain: 'Own identity',
    product: 'Agent Identity',
    line: 'The agent gets an identity of its own, so access is granted to this agent and no other.',
    sources: ['id-own-id', 'id-least-access'],
  },
  gatewayIn: {
    plain: 'Front door',
    product: 'Agent Gateway (Client-to-Agent)',
    line: 'A checkpoint for requests coming in to the agent. Content screening can be attached to it.',
    sources: ['gw-door', 'gw-both-ways', 'az-ingress-one-policy'],
  },
  gatewayOut: {
    plain: 'Exit door',
    product: 'Agent Gateway (Agent-to-Anywhere)',
    line: 'A checkpoint for everything the agent calls, its AI model included.',
    sources: ['gw-door', 'gw-both-ways', 'gw-outbound'],
  },
  registry: {
    plain: 'Approved list',
    product: 'Agent Registry',
    line: 'The list of agents, tool servers and services that access rules refer to.',
    sources: ['reg-directory'],
  },
  access: {
    plain: 'Access rules',
    product: 'IAM Unified Access Policies',
    line: 'Rules that say which agent may reach which destination. Everything else is blocked.',
    sources: ['uap-links-identity', 'gw-blocked-by-default'],
  },
  armor: {
    plain: 'Content screening',
    product: 'Model Armor',
    line: 'A filter attached to a door that looks for attacks, leaked data and harmful content.',
    sources: ['arm-screens'],
  },
  governance: {
    plain: 'Action rules',
    product: 'Semantic governance policies',
    line: "Your business rules in plain language, checked before each action the agent's model proposes.",
    sources: ['gov-every-action', 'gov-plain-rules'],
  },
  auth: {
    plain: 'Credentials vault',
    product: 'Agent Identity auth manager',
    line: 'Holds the keys and sign-ins the agent uses on outside services, so its code never does.',
    sources: ['am-what', 'id-no-raw-password'],
  },
  telemetry: {
    plain: 'Activity records',
    product: 'Agent observability',
    line: 'Traces, logs and measurements of what the agent did.',
    sources: ['obs-visibility'],
  },
};

/**
 * How a part reads in the middle of a sentence: "the exit door", "action rules".
 * @type {Readonly<Record<PartId, string>>}
 */
export const PART_IN_SENTENCE = {
  identity: 'its own identity',
  gatewayIn: 'the front door',
  gatewayOut: 'the exit door',
  registry: 'the approved list',
  access: 'access rules',
  armor: 'content screening',
  governance: 'action rules',
  auth: 'the credentials vault',
  telemetry: 'activity records',
};

/** @type {Readonly<Record<NodeId, { plain: string, product?: string, line?: string }>>} */
export const NODE_NAMES = {
  caller: { plain: 'Caller', line: 'Who or what sends the agent a request.' },
  agent: { plain: 'Agent', line: 'Your code and its AI model, running in its host.' },
  identity: PART_NAMES.identity,
  auth: PART_NAMES.auth,
  gatewayIn: PART_NAMES.gatewayIn,
  armorIn: { ...PART_NAMES.armor, line: 'Screening attached to the front door: it reads messages from callers and the replies.' },
  gatewayOut: PART_NAMES.gatewayOut,
  access: PART_NAMES.access,
  registry: PART_NAMES.registry,
  armorOut: { ...PART_NAMES.armor, line: 'Screening attached to the exit door: it reads some of the calls the agent makes.' },
  governance: PART_NAMES.governance,
  telemetry: PART_NAMES.telemetry,
  'dest:model': { plain: 'AI model', line: 'The model the agent sends each request to.' },
  'dest:mcp': { plain: 'Tool servers', product: 'MCP servers', line: 'Tool servers (MCP servers) the agent calls.' },
  'dest:agent': { plain: 'Other agents', line: 'Other agents this agent calls.' },
  'dest:api': { plain: 'Outside APIs', line: 'Outside APIs and services the agent calls directly.' },
  'dest:google': { plain: 'Google Cloud data', line: 'BigQuery, Cloud Storage and the like.' },
  'dest:platform': { plain: 'Google services the agent itself needs', line: 'Addresses the agent calls to start and to run.' },
  'dest:blocked': { plain: 'Anything else: blocked', line: 'Every destination no access rule allows.' },
};

/**
 * `product` is empty where the plain name is all there is (Kubernetes outside Google Cloud).
 * Use `hostLabel` for the text of the sentence blank.
 * @type {Readonly<Record<Host, { plain: string, product: string }>>}
 */
export const HOST_NAMES = {
  runtime: { plain: "Google's managed service", product: 'Agent Runtime' },
  cloudrun: { plain: 'serverless containers', product: 'Cloud Run' },
  gke: { plain: 'our Kubernetes cluster on Google Cloud', product: 'GKE' },
  other: { plain: 'Kubernetes outside Google Cloud', product: '' },
};

/**
 * "Google's managed service (Agent Runtime)", "Kubernetes outside Google Cloud".
 * @param {Host} host
 */
export function hostLabel(host) {
  const { plain, product } = HOST_NAMES[host];
  return product ? `${plain} (${product})` : plain;
}

/**
 * The short name used inside a reason: "Agent Runtime", "Cloud Run", "GKE", "Kubernetes outside Google Cloud".
 * @param {Host} host
 */
export function hostShort(host) {
  const { plain, product } = HOST_NAMES[host];
  return product || plain;
}

/** @type {Readonly<Record<Framework, string>>} */
export const FRAMEWORK_NAMES = {
  adk: "Google's agent kit (ADK)",
  langgraph: 'LangGraph',
  langchain: 'LangChain',
  llamaindex: 'LlamaIndex',
  ag2: 'AG2',
  custom: 'our own code',
};

/** The short form for the agent box in the picture: "ADK", "LangGraph", "own code". */
/** @type {Readonly<Record<Framework, string>>} */
export const FRAMEWORK_SHORT = {
  adk: 'ADK',
  langgraph: 'LangGraph',
  langchain: 'LangChain',
  llamaindex: 'LlamaIndex',
  ag2: 'AG2',
  custom: 'own code',
};

/** @type {Readonly<Record<Callers, string>>} */
export const CALLER_NAMES = {
  app: 'people through our app',
  ge: "employees in Google's workplace assistant (Gemini Enterprise)",
  agents: 'other agents',
  jobs: 'scheduled jobs',
};

/** The caller as the subject of a sentence, and as the label of the caller node. */
/** @type {Readonly<Record<Callers, { subject: string, node: string }>>} */
export const CALLER_WORDS = {
  app: { subject: 'A person using your app', node: 'People, through your app' },
  ge: { subject: 'An employee in Gemini Enterprise', node: 'Employees, in Gemini Enterprise' },
  agents: { subject: 'Another agent', node: 'Other agents' },
  jobs: { subject: 'A scheduled job', node: 'Scheduled jobs' },
};

/** @type {Readonly<Record<Sensitivity, string>>} */
export const SENSITIVITY_NAMES = {
  public: 'public',
  internal: 'internal',
  personal: 'personal or confidential',
  regulated: 'regulated',
};

/** @type {Readonly<Record<'read'|'write', string>>} */
export const ACTION_NAMES = { read: 'only reads', write: 'can change things' };

/** @type {Readonly<Record<'google'|'external', string>>} */
export const MODEL_NAMES = { google: 'a model on the platform', external: 'an outside AI model' };

/** @type {Readonly<Record<'none'|'own'|'user', string>>} */
export const CREDS_NAMES = { none: 'none needed', own: 'with its own keys', user: 'as the person who asked' };

/** @type {Readonly<Record<'trying'|'production', string>>} */
export const ENV_NAMES = { trying: 'trying it out', production: 'going to production' };

/** @type {Readonly<Record<Override, string>>} */
export const OVERRIDE_NAMES = { auto: 'Automatic', on: 'Include', off: 'Leave out' };

/** @type {Readonly<Record<Status, string>>} */
export const STATUS_WORDS = {
  needed: 'in the plan',
  optional: 'optional',
  notNeeded: 'not needed',
  unavailable: 'not available here',
};

/** @type {Readonly<Record<Basis, string>>} */
export const BASIS_WORDS = {
  required: 'The documentation requires this',
  recommended: 'Recommended by this tool, from what the documentation says',
  convention: "Not in the documentation: this tool's own rule",
  chosen: 'Your choice',
};

/** @type {Readonly<Record<Stage, string>>} */
export const STAGE_WORDS = {
  ga: 'generally available',
  preview: 'Preview',
  limited: 'Limited Preview (allowlist)',
  unstated: 'no launch stage stated',
};

/** @type {Readonly<Record<Mark, string>>} */
export const MARK_WORDS = {
  yes: 'covered',
  partly: 'partly covered',
  no: 'not covered',
  na: 'does not apply',
};

/** The three cover columns of a destination row (SPEC 5.6). */
/** @type {Readonly<Record<'allowed'|'screened'|'judged', { head: string, part: PartId }>>} */
export const COVER_NAMES = {
  allowed: { head: 'allowed', part: 'access' },
  screened: { head: 'screened', part: 'armor' },
  judged: { head: 'judged', part: 'governance' },
};

/** @type {Readonly<Record<Level, { one: string, many: string, group: string }>>} */
export const LEVEL_WORDS = {
  error: { one: 'problem', many: 'problems', group: 'Problems' },
  warn: { one: 'warning', many: 'warnings', group: 'Warnings' },
  info: { one: 'note', many: 'notes', group: 'Good to know' },
};

/** The heading over a source of kind 'none'. */
export const NOT_IN_DOCS = 'Not in the documentation';

/** @type {Readonly<Record<DestKind, NodeId>>} */
export const DEST_NODES = {
  model: 'dest:model',
  mcp: 'dest:mcp',
  agent: 'dest:agent',
  api: 'dest:api',
  google: 'dest:google',
  platform: 'dest:platform',
  blocked: 'dest:blocked',
};

/** @type {Readonly<Record<NodeId, PartId | null>>} */
const NODE_PARTS = {
  caller: null,
  agent: null,
  identity: 'identity',
  auth: 'auth',
  gatewayIn: 'gatewayIn',
  armorIn: 'armor',
  gatewayOut: 'gatewayOut',
  access: 'access',
  registry: 'registry',
  armorOut: 'armor',
  governance: 'governance',
  telemetry: 'telemetry',
  'dest:model': null,
  'dest:mcp': null,
  'dest:agent': null,
  'dest:api': null,
  'dest:google': null,
  'dest:platform': null,
  'dest:blocked': null,
};

/** Every node that can be selected, in drawing order. */
export const NODE_IDS = /** @type {readonly NodeId[]} */ (Object.keys(NODE_PARTS));

/**
 * @param {NodeId} node
 * @returns {PartId | null}
 */
export function partOf(node) {
  return NODE_PARTS[node] ?? null;
}

/**
 * @param {PartId} part
 * @returns {NodeId[]}  armor gives ['armorIn', 'armorOut']
 */
export function nodesOf(part) {
  return NODE_IDS.filter((node) => NODE_PARTS[node] === part);
}

/**
 * "1 tool server", "3 tool servers".
 * @param {number} n
 * @param {string} one
 * @param {string} [many]
 */
export function count(n, one, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * "a", "a and b", "a, b and c".
 * @param {string[]} items
 * @param {string} [word]
 */
export function joinWords(items, word = 'and') {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} ${word} ${items[items.length - 1]}`;
}

/** @param {string} text */
export function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
