// @ts-check
/**
 * Plain-words meanings for the terms the app uses, and the rule for finding them in a sentence. Pure.
 * Every statement about a Google Cloud service rests on the facts listed with the term.
 */

/**
 * @typedef {import('./types.js').SourceId} SourceId
 * @typedef {import('./types.js').PartId} PartId
 *
 * @typedef {Object} Term
 * @property {string} id
 * @property {string} term      as written in a heading
 * @property {string[]} also    spellings to link in running text; empty = never linked automatically
 * @property {string} plain     at most two sentences
 * @property {string} [more]    one short paragraph for the term card
 * @property {PartId} [part]    the control service it belongs to
 * @property {SourceId[]} sources
 */

/** @type {readonly Term[]} */
export const TERMS = [
  {
    id: 'agent',
    term: 'Agent',
    also: [],
    plain: 'A program that gives an AI model a request and a list of tools. It then acts on the tool calls the model proposes.',
    sources: ['model-gets-context', 'gov-every-action'],
  },
  {
    id: 'control-plane',
    term: 'Control plane',
    also: ['control plane', 'control services', 'control service'],
    plain: "This tool's word for the services around an agent that decide what it may reach and record what it did.",
    more: 'The platform groups its services into four pillars: Build, Scale, Govern and Optimize. This studio prescribes options across eight architectural pillars.',
    sources: ['plat-pillars'],
  },
  {
    id: 'agent-runtime',
    term: 'Agent Runtime',
    also: ['Agent Runtime'],
    plain: "Google's managed service for deploying, running and scaling an agent.",
    more: 'It used to be called Agent Engine, and the API still uses an older name for it.',
    sources: ['rt-managed', 'plat-engine-renamed', 'rt-api-name'],
  },
  {
    id: 'adk',
    term: 'ADK (Agent Development Kit)',
    also: ['Agent Development Kit', 'agent kit', 'ADK'],
    plain: "Google's open-source kit for building, debugging and deploying agents in code.",
    more: 'An ADK agent can run on your own machine, on Agent Runtime, on Cloud Run or on GKE.',
    sources: ['adk-purpose', 'adk-hosts'],
  },
  {
    id: 'tool-server',
    term: 'Tool server (MCP server)',
    also: ['tool servers', 'tool server', 'MCP servers', 'MCP server', 'Model Context Protocol'],
    plain: 'A service that offers tools an agent can call. MCP, the Model Context Protocol, is the open standard for connecting to them.',
    sources: ['mcp-purpose'],
  },
  {
    id: 'a2a',
    term: 'Agent-to-agent (A2A)',
    also: ['agent-to-agent', 'Agent2Agent', 'A2A'],
    plain: 'An open standard that lets one agent talk to and work with another.',
    sources: ['a2a-purpose'],
  },
  {
    id: 'agent-identity',
    term: 'Agent Identity',
    also: ['Agent Identity', 'own identity'],
    plain: 'An identity that belongs to one agent, so access can be granted to that agent alone.',
    more: 'By default no other workload shares it, it cannot be impersonated, and it has no long-lived key to copy. On Agent Runtime you turn it on when you deploy the agent.',
    part: 'identity',
    sources: ['id-own-id', 'id-least-access', 'id-not-shared', 'id-turn-on-runtime'],
  },
  {
    id: 'default-account',
    term: 'Default account (service agent)',
    also: ['default account', 'service agent'],
    plain: 'The account an agent on Agent Runtime uses when it has neither Agent Identity nor a service account of its own. Every agent in the project in that position shares it.',
    part: 'identity',
    sources: ['rt-id-default-shared-risk', 'id-default-service-account'],
  },
  {
    id: 'spiffe',
    term: 'SPIFFE',
    also: ['SPIFFE ID', 'SPIFFE'],
    plain: "The standard behind the identity string each agent gets. That string is the agent's SPIFFE ID.",
    more: 'In an access grant you name the agent with a principal identifier. The SPIFFE string itself is rejected there.',
    part: 'identity',
    sources: ['id-spiffe-id', 'id-own-id', 'id-principal-format', 'id-principal-not-spiffe'],
  },
  {
    id: 'agent-gateway',
    term: 'Agent Gateway',
    also: ['Agent Gateway'],
    plain: 'The managed checkpoint that agent traffic enters and leaves through. It governs incoming requests and outgoing tool or model calls.',
    sources: ['gw-door', 'gw-both-ways'],
  },
  {
    id: 'front-door',
    term: 'Ingress gateway (Client-to-Agent)',
    also: ['ingress gateway', 'ingress', 'Client-to-Agent'],
    plain: 'The checkpoint for requests coming in to the agent. With no policy attached it lets every request through.',
    more: 'On Agent Runtime it covers only the query and streamQuery calls. It takes one content policy: Model Armor or action rules, not both.',
    part: 'gatewayIn',
    sources: ['gw-both-ways', 'gw-ingress-open-by-default', 'gw-ingress-methods', 'az-ingress-one-policy', 'az-ingress-ma-or-sgp'],
  },
  {
    id: 'exit-door',
    term: 'Egress gateway (Agent-to-Anywhere)',
    also: ['egress gateway', 'egress', 'Agent-to-Anywhere'],
    plain: 'The checkpoint for the calls the agent makes to tools, tool servers, outside APIs and other agents. With no policy attached it blocks everything.',
    part: 'gatewayOut',
    sources: ['gw-both-ways', 'gw-outbound', 'gw-egress-default-deny'],
  },
  {
    id: 'agent-registry',
    term: 'Agent Registry',
    also: ['Agent Registry', 'approved list'],
    plain: 'The central list of approved agents, tools, tool servers and endpoints. The egress gateway looks a destination up in it before routing a call.',
    more: 'Agents deployed on Agent Runtime are listed automatically.',
    part: 'registry',
    sources: ['reg-directory', 'gw-queries-registry', 'reg-auto-runtime'],
  },
  {
    id: 'access-rule',
    term: 'Access rule (Unified Access Policy)',
    also: ['access rules', 'access rule', 'Unified Access Policies', 'Unified Access Policy'],
    plain: 'A rule that says which agent may reach which approved tool or endpoint. It has no effect until it is bound to a project or a gateway.',
    part: 'access',
    sources: ['uap-links-identity', 'uap-must-bind'],
  },
  {
    id: 'blocked-by-default',
    term: 'Blocked by default',
    also: ['blocked by default'],
    plain: 'At an egress gateway every connection is blocked unless an access rule allows it.',
    more: 'An ingress gateway works the other way round: with no policy attached, every request passes.',
    part: 'access',
    sources: ['gw-blocked-by-default', 'gw-egress-default-deny', 'gw-ingress-open-by-default'],
  },
  {
    id: 'model-armor',
    term: 'Model Armor',
    also: ['Model Armor', 'Model Armor screening', 'content screening', 'screening'],
    plain: 'A content filter attached to a gateway or called directly. It scans prompts and tool responses for prompt injection, leaked data and harmful content.',
    more: 'It judges each message on its own and does not follow the conversation.',
    part: 'armor',
    sources: ['arm-screens', 'gw-screens', 'arm-single-turn'],
  },
  {
    id: 'prompt-injection',
    term: 'Prompt injection',
    also: ['prompt injection', 'hidden instructions'],
    plain: 'Instructions hidden in text the agent reads. The agent may pass them to its AI model with the rest of the text.',
    more: 'Model Armor is aimed at this risk, among others.',
    part: 'armor',
    sources: ['model-reads-untrusted', 'arm-risks'],
  },
  {
    id: 'semantic-governance',
    term: 'Semantic governance',
    also: ['semantic governance policies', 'semantic governance', 'action rules'],
    plain: "A check on each tool call the agent's AI model proposes. A call passes only if it keeps to your rules and to what the user asked.",
    more: 'It acts on tool calls only, never on ordinary conversation. Its verdicts come from a language model and can be wrong. It is a Preview feature.',
    part: 'governance',
    sources: ['gov-every-action', 'gov-only-tool-calls', 'gov-can-be-wrong', 'gov-preview'],
  },
  {
    id: 'nlc',
    term: 'Natural-language rule (NLC)',
    also: ['natural-language rules', 'natural-language rule', 'natural language constraint', 'NLC'],
    plain: 'A business rule written in plain language that controls how an agent uses tools.',
    more: 'One policy holds up to 5,000 characters of rule text.',
    part: 'governance',
    sources: ['gov-plain-rules', 'gov-constraint-length'],
  },
  {
    id: 'auth-manager',
    term: 'Auth manager',
    also: ['Agent Identity auth manager', 'auth manager', 'credentials vault', 'vault'],
    plain: "A vault and broker for the keys and sign-ins an agent uses on outside tools. It helps keep secrets out of the agent's code.",
    more: 'It is in Preview.',
    part: 'auth',
    sources: ['am-what', 'am-vault', 'am-status-preview'],
  },
  {
    id: 'as-the-user',
    term: 'Signing in as the user (3-legged OAuth)',
    also: ['signing in as the user', '3-legged OAuth'],
    plain: "The agent reaches a service on behalf of one person, with that person's consent. The vault manages the consent and the tokens.",
    more: "The person's own sign-in details are never shown to the agent's model or code.",
    part: 'auth',
    sources: ['am-3lo-when', 'am-3lo-consent', 'id-no-raw-password'],
  },
  {
    id: 'activity-records',
    term: 'Activity records (telemetry, OpenTelemetry)',
    also: ['activity records', 'telemetry', 'OpenTelemetry'],
    plain: 'Traces, logs and measurements that show how a deployed agent behaves and performs.',
    more: 'Some agents have to be set up to send them in the OpenTelemetry format. The logs name both the agent and the person it acted for.',
    part: 'telemetry',
    sources: ['obs-visibility', 'obs-needs-setup', 'obs-names-both'],
  },
  {
    id: 'preview',
    term: 'Preview and Limited Preview',
    also: ['Limited Preview', 'Preview'],
    plain: 'Launch stages a feature can have before it is generally available. Limited Preview is open only to projects on an allowlist.',
    more: 'Preview features are offered as they are and might have limited support. Where a page gives no launch stage, this tool says so.',
    sources: ['gov-preview', 'gwh-run-egress-limited'],
  },
  {
    id: 'watch-only',
    term: 'Watch-only (dry-run)',
    also: ['watch-only', 'dry-run'],
    plain: 'A mode in which the gateway watches and logs. It blocks nothing yet.',
    more: 'Google recommends starting the access check this way. The logs show which connections would fail before you enforce.',
    part: 'access',
    sources: ['dry-iap-not-enforced', 'dry-recommended-first', 'dry-discover-endpoints'],
  },
  {
    id: 'network-link',
    term: 'Network link (connectivity template)',
    also: ['network link', 'connectivity template'],
    plain: 'The network settings that let an egress gateway reach a private network. Public destinations need none.',
    more: 'A gateway created without one cannot get it later: the gateway is deleted and created again.',
    part: 'gatewayOut',
    sources: ['gwn-template', 'gwn-internet-no-vpc', 'gwn-recreate-gateway'],
  },
  {
    id: 'vpc-sc',
    term: 'VPC Service Controls',
    also: ['VPC Service Controls', 'VPC-SC', 'perimeter'],
    plain: 'A service perimeter that a project can be placed inside. It is enforced on egress gateway traffic only when the gateway has a network link.',
    part: 'gatewayOut',
    sources: ['vpcsc-runtime-before-deploy', 'gwn-vpcsc-needs-vpc'],
  },
  {
    id: 'gemini-enterprise',
    term: 'Gemini Enterprise',
    also: ['Gemini Enterprise'],
    plain: "Google's app where an administrator adds agents for employees to use.",
    more: 'An ADK agent has to be hosted on Agent Runtime to work there.',
    sources: ['ge-admin-adds-agents', 'ge-adk-purpose', 'ge-adk-must-stay-on-runtime'],
  },
  {
    id: 'token-budgets',
    term: 'Token budgets (coming soon)',
    also: ['token budgets', 'token budget', 'Token management policies'],
    plain: 'Usage budgets for an AI model. Google lists them as coming soon, so this tool leaves them out.',
    more: 'The hosts listed for them are GKE and Cloud Run. Agent Runtime is not listed.',
    sources: ['tok-coming-soon', 'tok-runtimes'],
  },
  {
    id: 'sla',
    term: 'Service Level Agreement (SLA)',
    also: ['Service Level Agreement', 'SLAs', 'SLA'],
    plain: 'A published uptime promise from Google Cloud, written as a monthly uptime percentage.',
    more: 'Cloud Run, GKE, Load Balancing, Cloud Armor, Secure Web Proxy, Apigee, and Secret Manager publish SLAs. Agent Runtime, Sessions, Memory Bank, Agent Gateway, and Model Armor are not listed as covered services.',
    sources: ['ha-vertex-sla-covered', 'ha-run-sla', 'ha-gke-sla', 'ha-lb-sla', 'ha-swp-sla'],
  },
  {
    id: 'rpo-rto',
    term: 'RPO and RTO (Recovery Objectives)',
    also: ['RPO and RTO', 'RPO', 'RTO'],
    plain: "This tool's word for blueprint data-loss (RPO) and recovery-time (RTO) targets per criticality tier.",
    more: 'Google Cloud does not publish RPO or RTO targets for Agent Runtime, Agent Gateway, Sessions, or Memory Bank. These values are architecture blueprint targets, not a Google Cloud SLA.',
    sources: ['ha-vertex-sla-covered', 'c-blueprint-rpo-rto', 'c-rt-no-dr-docs'],
  },
  {
    id: 'wif',
    term: 'Workload Identity Federation (WIF)',
    also: ['Workload Identity Federation', 'WIF'],
    plain: 'Lets workloads on GKE, other clouds, or on-premises access Google Cloud resources without service account keys.',
    part: 'identity',
    sources: ['alt-id-gke-wif', 'alt-id-wif-external'],
  },
  {
    id: 'swp',
    term: 'Secure Web Proxy (SWP)',
    also: ['Secure Web Proxy', 'SWP'],
    plain: 'A checkpoint for outbound HTTP and HTTPS traffic from an internal network to outside websites.',
    more: 'Cloud Run and GKE can use it for outbound agent traffic. Its published SLA is 99.99%.',
    part: 'gatewayOut',
    sources: ['alt-gw-swp-egress', 'ha-swp-sla'],
  },
  {
    id: 'alb',
    term: 'Application Load Balancer (ALB)',
    also: ['Application Load Balancer', 'ALB'],
    plain: 'Google Cloud load balancing that gives serverless or cluster apps one entry IP address, SSL certificates, and security policies.',
    more: 'Paired with Google Cloud Armor and Cloud Run service health, it supports automated cross-region failover.',
    part: 'gatewayIn',
    sources: ['ha-alb-serverless-neg', 'ha-run-failover-health', 'alt-gw-cloud-armor', 'ha-lb-sla'],
  },
  {
    id: 'otlp',
    term: 'OTLP (OpenTelemetry Protocol)',
    also: ['OpenTelemetry Protocol', 'OTLP'],
    plain: 'The standard protocol that sends trace data directly to the Google Cloud Telemetry API.',
    more: 'Non-ADK frameworks such as LangGraph use it so prompts, tool calls, and responses appear in Cloud Trace and Cloud Logging.',
    part: 'telemetry',
    sources: ['alt-obs-otlp-endpoint', 'alt-obs-otlp-url', 'alt-obs-frameworks-otel', 'alt-obs-langgraph-otel'],
  },
  {
    id: 'apigee',
    term: 'Apigee',
    also: ['Apigee API hub', 'Apigee'],
    plain: 'Enterprise API management that turns REST APIs into MCP tools, enforces token quotas, and screens prompts with Model Armor.',
    more: 'It can run at the public boundary or attach as an extension on an outbound Agent Gateway in the same region.',
    part: 'gatewayOut',
    sources: ['alt-gw-apigee-when', 'alt-gw-apigee-extproc', 'alt-gw-apigee-sanitize-prompt', 'alt-gw-apigee-token-quota', 'alt-cat-apigee-api-hub'],
  },
  {
    id: 'secret-manager',
    term: 'Secret Manager',
    also: ['Secret Manager'],
    plain: 'A managed vault for API keys, passwords, and certificates, offered as both a global and a regional service.',
    more: 'Agents use it when the auth manager is unavailable or not yet in general availability. Its SLA is 99.95%.',
    part: 'auth',
    sources: ['alt-sec-secret-manager', 'ha-secret-sla'],
  },
  {
    id: 'cmek',
    term: 'Customer-Managed Encryption Keys (CMEK)',
    also: ['Customer-Managed Encryption Keys', 'CMEK', 'encryption key'],
    plain: 'Your own Cloud Key Management Service key used to encrypt agent data at creation time.',
    more: 'On Agent Runtime it works only on single-region endpoints and cannot be changed after deployment.',
    sources: ['rt-cmek-at-create', 'rt-cmek-single-region', 'rt-cmek-immutable'],
  },
  {
    id: 'hitl',
    term: 'Human-in-the-Loop (HITL)',
    also: ['Human-in-the-Loop', 'HITL'],
    plain: "This tool's word for deterministic human approval before an agent runs an irreversible action such as sending, paying, or deleting.",
    more: 'Semantic governance uses a language model whose verdicts can be wrong. High-impact writes need deterministic checks in your tool or application code.',
    part: 'governance',
    sources: ['gov-can-be-wrong', 'c-hitl-write'],
  },
  {
    id: 'siem',
    term: 'SIEM (Security Information and Event Management)',
    also: ['SIEM'],
    plain: "This tool's word for central security log storage and alerting outside a project's default Cloud Logging retention.",
    more: 'Agent Gateway and observability write logs to Cloud Logging, naming both the agent and the user.',
    part: 'telemetry',
    sources: ['gw-logs', 'obs-names-both', 'c-compliance-controls'],
  },
  {
    id: 'sdp',
    term: 'Sensitive Data Protection (SDP)',
    also: ['Sensitive Data Protection', 'SDP'],
    plain: 'Google Cloud inspection and de-identification templates used by Model Armor for advanced data redaction.',
    more: 'Redaction happens only when the sensitive-data filter is the sole filter that fires in block mode.',
    part: 'armor',
    sources: ['arm-sdp-advanced', 'arm-redact-only-sdp', 'arm-sdp-basic'],
  },
  {
    id: 'iac',
    term: 'Infrastructure as Code (IaC)',
    also: ['Infrastructure as Code', 'IaC', 'Terraform'],
    plain: 'Declarative configuration such as Terraform resources used to provision infrastructure repeatably across regions and environments.',
    more: 'Some platform steps publish Terraform resources, whereas Auth Manager, Model Armor, and Semantic Governance use gcloud or REST.',
    sources: ['rt-cmd-tf-resource', 'gw-tf-gateway-egress', 'c-sdlc-gates'],
  },
  {
    id: 'sessions',
    term: 'Sessions',
    also: ['Agent Platform Sessions', 'Sessions'],
    plain: 'Stores the history of conversations between a user and an agent as child resources of an Agent Runtime instance.',
    more: 'By default sessions expire after 365 days, and deleting the parent instance deletes its sessions. Agents on any host can use an empty instance.',
    sources: ['ses-history', 'ses-child-of-runtime', 'ses-no-code-needed', 'ses-ttl-default', 'ses-delete-cascade'],
  },
  {
    id: 'memory-bank',
    term: 'Memory Bank',
    also: ['Agent Platform Memory Bank', 'Memory Bank'],
    plain: 'Stores long-term memories about a user across sessions and can be called from any agent host.',
    more: 'Its region and encryption key are fixed when created, and deleting its parent Agent Runtime instance deletes built-in memories.',
    sources: ['mem-remembers', 'mem-any-runtime', 'mem-region-encryption-fixed', 'mem-delete-with-runtime'],
  },
  {
    id: 'sandboxes',
    term: 'Sandboxes',
    also: ['Code Execution', 'Sandboxes', 'sandbox'],
    plain: 'Isolated environments where an agent runs generated code, shell commands, or a browser separately from your main runtime.',
    more: 'Sandboxes do not inherit the agent identity or credentials, and outbound domain filtering needs your own VPC network and firewall.',
    sources: ['sb-purpose', 'sb-vs-runtime', 'sb-no-inherited-identity', 'sb-no-domain-allowlist'],
  },
];

/** Longer names that contain a term's spelling and are not that term. */
const NOT_TERMS = ['Gemini Enterprise Agent Platform'];

/** @type {Map<string, Term>} */
const BY_ID = new Map(TERMS.map((term) => [term.id, term]));

/** Spellings with a capital letter are linked only in that exact case: "Preview" is a stage, "preview" is a word. */
/** @type {Map<string, string>} */
const EXACT_CASE = new Map();
/** @type {Map<string, string>} */
const ANY_CASE = new Map();
for (const term of TERMS) {
  for (const spelling of term.also) {
    if (spelling === spelling.toLowerCase()) ANY_CASE.set(spelling, term.id);
    else EXACT_CASE.set(spelling, term.id);
  }
}

/** @param {string} text */
function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const SPELLINGS = [...EXACT_CASE.keys(), ...ANY_CASE.keys(), ...NOT_TERMS].sort((a, b) => b.length - a.length);
const PATTERN = new RegExp(`(?<![A-Za-z0-9])(?:${SPELLINGS.map(escapeRegExp).join('|')})(?![A-Za-z0-9])`, 'gi');

/**
 * @param {string} id
 * @returns {Term | undefined}
 */
export function termFor(id) {
  return BY_ID.get(id);
}

/**
 * The term a spelling stands for, if any.
 * @param {string} found
 * @returns {string | undefined}
 */
function idOf(found) {
  return EXACT_CASE.get(found) ?? ANY_CASE.get(found.toLowerCase());
}

/**
 * Splits a sentence into plain text and the terms in it, so a view can turn each term into a link.
 * Each term is linked once, at its first mention.
 * @param {string} text
 * @returns {(string | { text: string, id: string })[]}
 */
export function splitTerms(text) {
  /** @type {(string | { text: string, id: string })[]} */
  const pieces = [];
  /** @type {Set<string>} */
  const seen = new Set();
  let last = 0;
  for (const match of text.matchAll(PATTERN)) {
    const found = match[0];
    const id = idOf(found);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    if (match.index > last) pieces.push(text.slice(last, match.index));
    pieces.push({ text: found, id });
    last = match.index + found.length;
  }
  if (last < text.length || pieces.length === 0) pieces.push(text.slice(last));
  return pieces;
}
