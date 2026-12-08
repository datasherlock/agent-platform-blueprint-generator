// @ts-check
/**
 * Every name and fixed word shared across the v2 engine, pillars, checks, steps, summary and views.
 * Plain English first, product name second. No decision rule lives here.
 */

/**
 * @typedef {import('./types.js').PillarId} PillarId
 * @typedef {import('./types.js').PillarVerdict} PillarVerdict
 * @typedef {import('./types.js').PillarOverride} PillarOverride
 * @typedef {import('./types.js').Criticality} Criticality
 * @typedef {import('./types.js').MultiRegionMode} MultiRegionMode
 * @typedef {import('./types.js').PartId} PartId
 * @typedef {import('./types.js').SvgNodeId} SvgNodeId
 * @typedef {import('./types.js').Host} Host
 * @typedef {import('./types.js').Framework} Framework
 * @typedef {import('./types.js').Callers} Callers
 * @typedef {import('./types.js').Sensitivity} Sensitivity
 * @typedef {import('./types.js').Status} Status
 * @typedef {import('./types.js').Basis} Basis
 * @typedef {import('./types.js').Stage} Stage
 * @typedef {import('./types.js').Mark} Mark
 * @typedef {import('./types.js').Level} Level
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
  apigee: 'Apigee',
  secretManager: 'Secret Manager',
  cloudArmor: 'Google Cloud Armor',
  swp: 'Secure Web Proxy',
  alb: 'Application Load Balancer',
  wif: 'Workload Identity Federation',
};

/** The eight architectural pillars in presentation order. */
export const PILLAR_IDS = /** @type {readonly PillarId[]} */ (
  Object.freeze(['deploy', 'identity', 'gateway', 'guardrails', 'tools', 'catalog', 'observe', 'resilience'])
);

/** @type {Readonly<Record<PillarId, { title: string, short: string, layer: string, line: string }>>} */
export const PILLAR_NAMES = {
  deploy: {
    title: 'Deploy and Runtime',
    short: 'Compute',
    layer: 'Compute & Runtime',
    line: 'Where the agent executes and scales.',
  },
  identity: {
    title: 'Identity and Credentials',
    short: 'Identity',
    layer: 'Identity & Secrets',
    line: 'How the agent proves who it is and reads outside credentials.',
  },
  gateway: {
    title: 'Gateway and Network',
    short: 'Gateway',
    layer: 'Edge & Egress Control',
    line: 'Checkpoints that govern incoming requests and outbound calls.',
  },
  guardrails: {
    title: 'Guardrails and Policy',
    short: 'Guardrails',
    layer: 'Safety & Governance',
    line: 'Filters for prompt attacks, leaked data, and business rules.',
  },
  tools: {
    title: 'Tools and Protocols',
    short: 'Tools',
    layer: 'Tools & Integration',
    line: 'How the agent connects to tool servers (MCP) and agent-to-agent (A2A) peers.',
  },
  catalog: {
    title: 'Catalog and Discovery',
    short: 'Catalog',
    layer: 'Discovery & Inventory',
    line: 'The approved directory of agents, tool servers, and endpoints.',
  },
  observe: {
    title: 'Observe and Evaluate',
    short: 'Observe',
    layer: 'Telemetry & Quality',
    line: 'Traces, logs, measurements, and quality checks.',
  },
  resilience: {
    title: 'Resilience, HA and DR',
    short: 'HA and DR',
    layer: 'Availability & Recovery',
    line: 'High availability (HA), disaster recovery (DR), and Service Level Agreement (SLA) posture.',
  },
};

/** @type {Readonly<Record<Criticality, string>>} */
export const CRITICALITY_NAMES = {
  tier3: 'Tier 3 (prototype)',
  tier2: 'Tier 2 (business-operational)',
  tier1: 'Tier 1 (mission-critical)',
};

/** @type {Readonly<Record<Criticality, string>>} */
export const CRITICALITY_SHORT = {
  tier3: 'Tier 3 (Prototype)',
  tier2: 'Tier 2 (Business)',
  tier1: 'Tier 1 (Mission-Critical)',
};

/** @type {Readonly<Record<MultiRegionMode, string>>} */
export const MULTI_REGION_NAMES = {
  auto: 'Automatic (by criticality)',
  single: 'Single region',
  multi: 'Multi-region',
};

/** @type {Readonly<Record<PillarVerdict, string>>} */
export const VERDICT_WORDS = {
  recommended: 'Recommended',
  defer: 'Defer',
};

/** @type {Readonly<Record<PillarOverride, string>>} */
export const PILLAR_OVERRIDE_NAMES = {
  auto: 'Automatic (#1)',
  opt1: 'Option #1',
  opt2: 'Option #2',
  opt3: 'Option #3',
  defer: 'Defer',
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
    plain: 'Ingress gateway',
    product: 'Agent Gateway (Client-to-Agent)',
    line: 'A checkpoint for requests coming in to the agent. Model Armor screening can be attached to it.',
    sources: ['gw-door', 'gw-both-ways', 'az-ingress-one-policy'],
  },
  gatewayOut: {
    plain: 'Egress gateway',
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
  gatewayIn: 'the ingress gateway',
  gatewayOut: 'the egress gateway',
  registry: 'the approved list',
  access: 'access rules',
  armor: 'Model Armor screening',
  governance: 'action rules',
  auth: 'the credentials vault',
  telemetry: 'activity records',
};

/** @type {Readonly<Record<SvgNodeId, { plain: string, product?: string, line?: string }>>} */
export const NODE_NAMES = {
  caller: { plain: 'Caller', line: 'Who or what sends the agent a request.' },
  deploy: { plain: PILLAR_NAMES.deploy.title, line: PILLAR_NAMES.deploy.line },
  identity: { plain: PILLAR_NAMES.identity.title, line: PILLAR_NAMES.identity.line },
  gateway: { plain: PILLAR_NAMES.gateway.title, line: PILLAR_NAMES.gateway.line },
  guardrails: { plain: PILLAR_NAMES.guardrails.title, line: PILLAR_NAMES.guardrails.line },
  tools: { plain: PILLAR_NAMES.tools.title, line: PILLAR_NAMES.tools.line },
  catalog: { plain: PILLAR_NAMES.catalog.title, line: PILLAR_NAMES.catalog.line },
  observe: { plain: PILLAR_NAMES.observe.title, line: PILLAR_NAMES.observe.line },
  resilience: { plain: PILLAR_NAMES.resilience.title, line: PILLAR_NAMES.resilience.line },
  'dest:model': { plain: 'AI model', line: 'The model the agent sends each request to.' },
  'dest:mcp': { plain: 'Tool servers', product: 'MCP servers', line: 'Tool servers (MCP servers) the agent calls.' },
  'dest:agent': { plain: 'Other agents', line: 'Other agents this agent calls.' },
  'dest:api': { plain: 'Outside APIs', line: 'Outside APIs and services the agent calls directly.' },
  'dest:google': { plain: 'Google Cloud data', line: 'BigQuery, Cloud Storage and the like.' },
};

/**
 * `product` is empty where the plain name is all there is.
 * Use `hostLabel` for the text of the sentence blank.
 * @type {Readonly<Record<Host, { plain: string, product: string }>>}
 */
export const HOST_NAMES = {
  runtime: { plain: "Google's managed service", product: 'Agent Runtime' },
  cloudrun: { plain: 'serverless containers', product: 'Cloud Run' },
  gke: { plain: 'our Kubernetes cluster on Google Cloud', product: 'GKE' },
  other: { plain: 'outside Google Cloud', product: '' },
};

/**
 * "Google's managed service (Agent Runtime)", "outside Google Cloud".
 * @param {Host} host
 * @param {boolean} [multiRegionActive]
 */
export function hostLabel(host, multiRegionActive = false) {
  const { plain, product } = HOST_NAMES[host];
  const base = product ? `${plain} (${product})` : plain;
  if (!multiRegionActive) return base;
  if (host === 'cloudrun') return 'Cloud Run (multi-region)';
  if (host === 'gke') return 'GKE (multi-cluster)';
  return base;
}

/**
 * The short name used inside a reason: "Agent Runtime", "Cloud Run", "GKE", "outside Google Cloud".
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
  crewai: 'CrewAI',
  llamaindex: 'LlamaIndex',
  ag2: 'AG2',
  custom: 'custom code',
};

/** The short form for the diagram: "ADK", "LangGraph", "custom". */
/** @type {Readonly<Record<Framework, string>>} */
export const FRAMEWORK_SHORT = {
  adk: 'ADK',
  langgraph: 'LangGraph',
  langchain: 'LangChain',
  crewai: 'CrewAI',
  llamaindex: 'LlamaIndex',
  ag2: 'AG2',
  custom: 'custom',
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

/** @type {Readonly<Record<'auto'|'on'|'off', string>>} */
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

/** The three cover columns of a destination row. */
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

/** @type {Readonly<Record<DestKind, SvgNodeId>>} */
export const DEST_NODES = /** @type {any} */ ({
  model: 'dest:model',
  mcp: 'dest:mcp',
  agent: 'dest:agent',
  api: 'dest:api',
  google: 'dest:google',
  platform: 'dest:google',
  blocked: 'dest:model',
});

/** Every SVG node that can be selected, in drawing order. */
export const SVG_NODE_IDS = /** @type {readonly SvgNodeId[]} */ (Object.freeze(Object.keys(NODE_NAMES)));
export const NODE_IDS = SVG_NODE_IDS;

/**
 * Maps an SvgNodeId to the PillarId it opens in Explain, or null for caller/destinations.
 * @param {SvgNodeId} node
 * @returns {PillarId | null}
 */
export function pillarOf(node) {
  return PILLAR_IDS.includes(/** @type {PillarId} */ (node)) ? /** @type {PillarId} */ (node) : null;
}

/**
 * Legacy helper mapping a primary SVG node to a representative PartId.
 * @param {SvgNodeId} node
 * @returns {PartId | null}
 */
export function partOf(node) {
  switch (node) {
    case 'identity':
      return 'identity';
    case 'gateway':
      return 'gatewayOut';
    case 'guardrails':
      return 'armor';
    case 'tools':
    case 'catalog':
      return 'registry';
    case 'observe':
      return 'telemetry';
    default:
      return null;
  }
}

/**
 * Maps a low-level PartId to its v2 SVG pillar node.
 * @param {PartId} part
 * @returns {SvgNodeId[]}
 */
export function nodesOf(part) {
  switch (part) {
    case 'identity':
    case 'auth':
      return ['identity'];
    case 'gatewayIn':
    case 'gatewayOut':
    case 'access':
      return ['gateway'];
    case 'armor':
    case 'governance':
      return ['guardrails'];
    case 'registry':
      return ['catalog'];
    case 'telemetry':
      return ['observe'];
  }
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
