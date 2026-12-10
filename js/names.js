// @ts-check
/**
 * Every name and fixed word shared across the v3 engine, pillars, checks, steps, summary, and views.
 * Plain English first, product name second. No decision rule lives here.
 */

/**
 * @typedef {import('./types.js').PillarId} PillarId
 * @typedef {import('./types.js').PillarVerdict} PillarVerdict
 * @typedef {import('./types.js').PillarOverride} PillarOverride
 * @typedef {import('./types.js').ComponentId} ComponentId
 * @typedef {import('./types.js').ComponentInfo} ComponentInfo
 * @typedef {import('./types.js').Inputs} Inputs
 * @typedef {import('./types.js').Criticality} Criticality
 * @typedef {import('./types.js').MultiRegionMode} MultiRegionMode
 * @typedef {import('./types.js').ModelMode} ModelMode
 * @typedef {import('./types.js').MemoryMode} MemoryMode
 * @typedef {import('./types.js').RagMode} RagMode
 * @typedef {import('./types.js').EvalMode} EvalMode
 * @typedef {import('./types.js').EncryptionMode} EncryptionMode
 * @typedef {import('./types.js').SecretsStack} SecretsStack
 * @typedef {import('./types.js').IdpStack} IdpStack
 * @typedef {import('./types.js').SiemStack} SiemStack
 * @typedef {import('./types.js').EvalStack} EvalStack
 * @typedef {import('./types.js').AuthzModel} AuthzModel
 * @typedef {import('./types.js').ToolAccess} ToolAccess
 * @typedef {import('./types.js').PartId} PartId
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

export const APP_NAME = 'Gemini Agent Blueprints';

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
  kms: 'Cloud KMS',
  ekm: 'Cloud EKM',
  spanner: 'Cloud Spanner',
  firestore: 'Firestore',
  secops: 'Google SecOps',
  sandbox: 'Agent Sandbox',
  evalService: 'Vertex AI Agent Evaluation',
  hcv: 'HashiCorp Vault',
  agentSearch: 'Agent Search',
  ragEngine: 'RAG Engine',
};

/** The ten architectural pillars in presentation order (SPEC-v3 section 4). */
export const PILLAR_IDS = /** @type {readonly PillarId[]} */ (
  Object.freeze(['deploy', 'model', 'identity', 'secrets', 'gateway', 'guardrails', 'memory', 'tools', 'eval', 'resilience'])
);

/** @type {Readonly<Record<PillarId, { title: string, short: string, layer: string, line: string }>>} */
export const PILLAR_NAMES = {
  deploy: {
    title: 'Deploy and Runtime',
    short: 'Compute',
    layer: 'Compute & Runtime',
    line: 'Where the agent executes and scales.',
  },
  model: {
    title: 'Model Availability and Routing',
    short: 'Model',
    layer: 'Model Routing',
    line: 'Regional, global, reserved throughput, or third-party model endpoints.',
  },
  identity: {
    title: 'Identity and IdP Federation',
    short: 'Identity',
    layer: 'Identity & Federation',
    line: 'Agent workload identity and optional enterprise identity provider (IdP) federation.',
  },
  secrets: {
    title: 'Secrets, Vault and KMS',
    short: 'Secrets & Keys',
    layer: 'Credentials & Encryption',
    line: 'Credential vaults and Key Management Service (KMS) or External Key Manager (EKM) keys.',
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
  memory: {
    title: 'Memory and State',
    short: 'Memory',
    layer: 'Sessions & Persistence',
    line: 'Conversation sessions, Memory Bank, or external multi-region state.',
  },
  tools: {
    title: 'Tools, Search & RAG, Catalog',
    short: 'Tools & Grounding',
    layer: 'Tools, RAG & Registry',
    line: 'Retrieval-Augmented Generation (RAG), tool servers (MCP), agent-to-agent (A2A) peers, sandboxes, and Agent Registry.',
  },
  eval: {
    title: 'Evaluations, Observability and SIEM',
    short: 'Eval & Observe',
    layer: 'Quality & Telemetry',
    line: 'Offline/online evaluations, Cloud Trace, and Security Information and Event Management (SIEM) export.',
  },
  resilience: {
    title: 'Resilience, HA and DR',
    short: 'HA and DR',
    layer: 'Availability & Recovery',
    line: 'High availability (HA), disaster recovery (DR), and Service Level Agreement (SLA) posture.',
  },
};

/** All 33 discrete interactive canvas component IDs in presentation order (SPEC-v3 section 5.1). */
export const COMPONENT_IDS = /** @type {readonly ComponentId[]} */ (
  Object.freeze([
    'caller',
    'idp-byo',
    'cloud-armor',
    'global-alb',
    'gke-mcg',
    'apigee-edge',
    'cloudrun-facade',
    'gateway-in',
    'gateway-out',
    'access-uap',
    'model-armor',
    'semantic-gov',
    'compute',
    'identity',
    'auth-manager',
    'secret-manager',
    'hashicorp-vault',
    'kms-ekm',
    'sessions',
    'memory-bank',
    'spanner-dr',
    'rag-grounding',
    'tools-mcp',
    'dest:a2a',
    'dest:api',
    'sandbox-exec',
    'catalog',
    'model-endpoint',
    'dest:data',
    'eval-engine',
    'cloud-trace-log',
    'log-router-pubsub',
    'external-siem',
  ])
);

/** @type {Readonly<Record<ComponentId, ComponentInfo>>} */
export const COMPONENT_INFO = {
  caller: {
    id: 'caller',
    pillar: 'deploy',
    title: 'Callers & Entry',
    product: 'Clients / Gemini Enterprise',
    role: 'Initiates requests to the agent',
    summary: 'Human users, Gemini Enterprise employees, peer agents, or scheduled jobs sending requests into the architecture.',
    sources: ['cust-signs-in', 'ge-adk-purpose'],
  },
  'idp-byo': {
    id: 'idp-byo',
    pillar: 'identity',
    title: 'Enterprise Identity Provider (IdP)',
    product: 'Okta / Microsoft Entra ID (WIF)',
    role: 'Federates user Single Sign-On (SSO) and external workloads',
    summary: 'Connects Okta or Microsoft Entra ID through Workforce Identity Federation for user Single Sign-On (SSO) and Workload Identity Federation (WIF) for external workloads.',
    sources: ['byo-idp-workforce', 'byo-idp-workforce-vs-workload', 'alt-id-wif-external'],
  },
  'cloud-armor': {
    id: 'cloud-armor',
    pillar: 'gateway',
    title: 'Google Cloud Armor',
    product: 'Cloud Armor Edge WAF',
    role: 'Provides DDoS and Web Application Firewall (WAF) protection',
    summary: 'Inspects incoming traffic at the Google Cloud edge for distributed denial-of-service (DDoS) attacks, rate limits, and Web Application Firewall (WAF) rules.',
    sources: ['alt-gw-cloud-armor', 'ha-armor-sla'],
  },
  'global-alb': {
    id: 'global-alb',
    pillar: 'resilience',
    title: 'Global External Application Load Balancer (ALB)',
    product: 'Global External ALB',
    role: 'Distributes ingress across regions with >=99.99% uptime',
    summary: 'Routes caller traffic across regional backends using Anycast routing and health-checked multi-region failover.',
    sources: ['ha-alb-serverless-neg', 'ha-lb-sla'],
  },
  'gke-mcg': {
    id: 'gke-mcg',
    pillar: 'resilience',
    title: 'GKE Multi-Cluster Gateway',
    product: 'GKE Gateway Controller',
    role: 'Balances requests across regional Kubernetes clusters',
    summary: 'Provides global load balancing and cross-cluster failover across GKE regional clusters with >=99.99% control-plane Service Level Agreement (SLA) heritage.',
    sources: ['ha-gke-mc-gateway', 'ha-lb-sla'],
  },
  'apigee-edge': {
    id: 'apigee-edge',
    pillar: 'gateway',
    title: 'Apigee API & AI Gateway',
    product: 'Apigee (Proxy / Extension)',
    role: 'Enforces Large Language Model (LLM) token budgets, tool proxy access, and out-of-band policy checks',
    summary: 'Provides an in-path tool and API proxy, boundary API management, or out-of-band policy checks with Large Language Model (LLM) token quotas.',
    sources: ['alt-gw-apigee-frontend-or-alb', 'alt-gw-apigee-extproc', 'apigee-mcp-discovery-proxy', 'ha-apigee-sla', 'alt-gw-apigee-token-quota'],
  },
  'cloudrun-facade': {
    id: 'cloudrun-facade',
    pillar: 'resilience',
    title: 'Cloud Run Routing Facade',
    product: 'Cloud Run (Customer-Engineered DR)',
    role: 'Routes global failover across regional Agent Runtime deployments',
    summary: 'Provides a 99.95% Service Level Agreement (SLA) stateless Backend for Frontend (BFF) across two regional services behind Serverless Network Endpoint Group (NEG) backends.',
    sources: ['ha-run-sla', 'ha-run-multiregion-purpose', 'ha-alb-serverless-neg', 'c-rt-no-dr-docs', 'c-blueprint-rpo-rto'],
  },
  'gateway-in': {
    id: 'gateway-in',
    pillar: 'gateway',
    title: 'Ingress Agent Gateway',
    product: 'Agent Gateway (Client-to-Agent)',
    role: 'Screens incoming prompts on ADK Agent Runtime',
    summary: 'Intercepts incoming Client-to-Agent calls and runs one attached ingress policy with optional Model Armor screening.',
    sources: ['gw-door', 'gw-both-ways', 'az-ingress-one-policy'],
  },
  'gateway-out': {
    id: 'gateway-out',
    pillar: 'gateway',
    title: 'Egress Agent Gateway / Proxy',
    product: 'Agent Gateway or Secure Web Proxy (SWP)',
    role: 'Enforces default-deny allowlists on outbound calls',
    summary: 'Inspects outbound model, tool server (MCP), and agent-to-agent (A2A) calls and blocks unapproved destinations by default.',
    sources: ['gw-door', 'gw-outbound', 'gw-egress-default-deny', 'alt-gw-swp-egress'],
  },
  'access-uap': {
    id: 'access-uap',
    pillar: 'gateway',
    title: 'IAM Unified Access Policies',
    product: 'IAM Unified Access Policies (UAP)',
    role: 'Global policy bound to egress gateways',
    summary: 'Enforces identity-to-destination authorization bindings on Agent Gateway while blocking all unlisted outbound destinations.',
    sources: ['uap-links-identity', 'gw-blocked-by-default', 'uap-bind-gateway', 'uap-cmd-create'],
  },
  'model-armor': {
    id: 'model-armor',
    pillar: 'guardrails',
    title: 'Model Armor',
    product: 'Model Armor Screening',
    role: 'Screens prompts, tool calls, and replies',
    summary: 'Detects prompt injection, sensitive data leaks, and harmful content at the gateway, proxy, or REST endpoint.',
    sources: ['arm-screens', 'arm-gw-ga', 'arm-same-region', 'alt-arm-direct-sanitize-prompt'],
  },
  'semantic-gov': {
    id: 'semantic-gov',
    pillar: 'guardrails',
    title: 'Semantic Governance',
    product: 'Semantic Governance (Preview)',
    role: 'Judges proposed tool actions against rules',
    summary: 'Evaluates plain-language policies before tool execution (Preview; needs VPC peering and disables streaming).',
    sources: ['gov-every-action', 'gov-preview', 'gov-gateway-vpc', 'gov-no-streaming'],
  },
  compute: {
    id: 'compute',
    pillar: 'deploy',
    title: 'Agent Execution Runtime',
    product: 'Agent Runtime / Cloud Run / GKE / External',
    role: 'Runs the agent reasoning loop and tool calls',
    summary: 'Hosts the agent code on managed Agent Runtime, Cloud Run serverless containers, GKE regional clusters, or an external host.',
    sources: ['rt-managed', 'ha-run-sla', 'ha-gke-sla'],
  },
  identity: {
    id: 'identity',
    pillar: 'identity',
    title: 'Workload Identity',
    product: 'Agent Identity (SPIFFE) / SA / WIF',
    role: 'Gives the agent its own least-privilege Google Cloud identity',
    summary: 'Assigns a Secure Production Identity Framework for Everyone (SPIFFE) X.509 certificate (24-hour renewal), per-agent service account, or Workload Identity Federation (WIF) principal.',
    sources: ['id-own-id', 'id-spiffe-id', 'id-24-hours', 'id-principal-not-spiffe', 'alt-id-run-service-identity', 'alt-id-gke-wif', 'alt-id-wif-external'],
  },
  'auth-manager': {
    id: 'auth-manager',
    pillar: 'secrets',
    title: 'Agent Identity Auth Manager',
    product: 'Auth Manager (Regional · Google Vault)',
    role: 'Brokers API keys and OAuth tokens',
    summary: 'Authenticates the agent via Secure Production Identity Framework for Everyone (SPIFFE) and attaches API keys, 2-legged OAuth, or 3-legged OAuth tokens (GA in most regions).',
    sources: ['am-what', 'am-methods', 'id-agent-authenticates', 'id-attaches-credential', 'id-regions', 'am-3lo-vault'],
  },
  'secret-manager': {
    id: 'secret-manager',
    pillar: 'secrets',
    title: 'Secret Manager',
    product: 'Secret Manager (99.95% SLA)',
    role: 'Stores regional or global API secrets',
    summary: 'Stores API keys and credentials outside agent code with a 99.95% Service Level Agreement (SLA) and optional encryption keys.',
    sources: ['alt-sec-secret-manager', 'kms-secret-regional', 'kms-secret-replication', 'ha-secret-sla'],
  },
  'hashicorp-vault': {
    id: 'hashicorp-vault',
    pillar: 'secrets',
    title: 'HashiCorp Vault (BYO)',
    product: 'HashiCorp Vault (HCV)',
    role: 'Customer-managed enterprise secret vault',
    summary: 'Delivers dynamic secrets to workloads via customer-operated HashiCorp Vault (HCV), authenticating through IAM and an egress gateway allowlist.',
    sources: ['c-byo-hcv', 'gw-egress-default-deny', 'kms-ekm-partners'],
  },
  'kms-ekm': {
    id: 'kms-ekm',
    pillar: 'secrets',
    title: 'Cloud KMS / Cloud EKM Keys',
    product: 'Cloud KMS (CMEK) or Cloud EKM',
    role: 'Controls customer-managed encryption keys across supported services',
    summary: 'Enforces Customer-Managed Encryption Keys (CMEK) in Cloud Key Management Service (KMS) or external keys via Fortanix, Futurex, or Thales External Key Manager (EKM).',
    sources: ['kms-overview', 'kms-sla', 'kms-ekm-purpose', 'kms-ekm-partners', 'kms-ekm-services'],
  },
  sessions: {
    id: 'sessions',
    pillar: 'memory',
    title: 'Agent Platform Sessions',
    product: 'Sessions (Short-Term State)',
    role: 'Stores conversation turns (365-day default)',
    summary: 'Persists turn-by-turn conversation transcripts per user with 365-day default Time-to-Live (TTL) and cascade deletion with Agent Runtime.',
    sources: ['ses-history', 'ses-ttl-default', 'ses-delete-cascade', 'rt-own-sessions-only'],
  },
  'memory-bank': {
    id: 'memory-bank',
    pillar: 'memory',
    title: 'Memory Bank',
    product: 'Memory Bank (Long-Term Facts)',
    role: 'Extracts persistent facts across sessions',
    summary: 'Stores extracted user memories across sessions in single regions or us/eu multi-regions (unlike Retrieval-Augmented Generation (RAG) document corpora).',
    sources: ['mem-remembers', 'mem-multiregion-pair', 'mem-ml-processing-global', 'loc-memory-excluded'],
  },
  'spanner-dr': {
    id: 'spanner-dr',
    pillar: 'memory',
    title: 'External Durable State',
    product: 'Cloud Spanner / Firestore',
    role: 'Provides >=99.999% US/EU multi-region or >=99.99% regional state replication for Disaster Recovery (DR)',
    summary: 'Separates ADK FirestoreSessionService session persistence from transactional Cloud Spanner business state (>=99.999% US/EU multi-region or >=99.99% regional Service Level Agreement (SLA)).',
    sources: ['ha-spanner-sla', 'ha-firestore-sla', 'ses-firestore-adk', 'c-rt-no-dr-docs'],
  },
  'rag-grounding': {
    id: 'rag-grounding',
    pillar: 'tools',
    title: 'Search & RAG Grounding',
    product: 'Agent Search / RAG Engine / Vector DB',
    role: 'Enterprise search & RAG data',
    summary: 'Grounds responses via Agent Search, Vertex AI Retrieval-Augmented Generation (RAG) Engine, Google Search, Google Cloud vectors, or external vector stores.',
    sources: ['rag-overview', 'rag-search-rename', 'rag-search-grounding', 'rag-search-sla', 'rag-byo-alloydb-scann', 'c-ext-vector-egress'],
  },
  'tools-mcp': {
    id: 'tools-mcp',
    pillar: 'tools',
    title: 'MCP Tool Servers',
    product: 'Model Context Protocol (MCP) Servers',
    role: 'External tool servers called by agent',
    summary: 'Executes Model Context Protocol (MCP) tools using gateway access policies, Agent Registry bindings, or Identity-Aware Proxy (IAP) roles.',
    sources: ['mcp-purpose', 'reg-google-mcp-global', 'arm-egress-mcp', 'iam-iap-mcp-user'],
  },
  'dest:a2a': {
    id: 'dest:a2a',
    pillar: 'tools',
    title: 'A2A Peer Agents',
    product: 'Agent-to-Agent (A2A) Peers',
    role: 'Other agents invoked over A2A',
    summary: 'Calls peer agent-to-agent (A2A) services governed by egress gateway policies, Agent Registry, and Identity.',
    sources: ['a2a-purpose', 'rt-fw-a2a-preview', 'arm-egress-a2a'],
  },
  'dest:api': {
    id: 'dest:api',
    pillar: 'tools',
    title: 'External REST & SaaS APIs',
    product: 'External REST APIs',
    role: 'Outside HTTP and SaaS endpoints',
    summary: 'Calls non-Google REST endpoints authenticated via Auth Manager, Secret Manager, HashiCorp Vault, or Workload Identity Federation (WIF).',
    sources: ['gw-outbound', 'reg-endpoints-manual', 'am-what'],
  },
  'sandbox-exec': {
    id: 'sandbox-exec',
    pillar: 'tools',
    title: 'Agent Sandbox',
    product: 'Code Execution & Computer Use Sandbox',
    role: 'Isolates untrusted code execution and browser sessions',
    summary: 'Runs code and browser actions in isolated sandboxes with no inherited agent identity and explicit network attachment egress.',
    sources: ['sb-ga', 'sb-code-any-host', 'sb-no-inherited-identity', 'sb-egress-via-psc'],
  },
  catalog: {
    id: 'catalog',
    pillar: 'tools',
    title: 'Agent Registry & API Hub',
    product: 'Agent Registry / Apigee API Hub',
    role: 'Maintains the approved directory of agents, tools, and endpoints',
    summary: 'Lists agents, tool servers (MCP), and APIs so IAM Unified Access Policies and Auth Manager bindings can reference named destinations.',
    sources: ['reg-directory', 'reg-auto-runtime', 'alt-cat-apigee-hub-sync-registry', 'reg-binding-auth'],
  },
  'model-endpoint': {
    id: 'model-endpoint',
    pillar: 'model',
    title: 'AI Model Endpoint',
    product: 'Gemini / Model Garden MaaS / External LLM',
    role: 'Serves inference on regional, global, reserved, or external endpoints',
    summary: 'Provides regional pay-as-you-go Gemini, Provisioned Throughput (PT) reserved capacity, Global Endpoint availability, or Model Garden third-party Model as a Service (MaaS).',
    sources: ['mod-global-availability', 'mod-pt-overview', 'mod-claude-maas', 'gw-llm-access'],
  },
  'dest:data': {
    id: 'dest:data',
    pillar: 'tools',
    title: 'Google Cloud Data Sources',
    product: 'BigQuery / Cloud Storage / Grounding',
    role: 'Provides enterprise data under least-privilege IAM',
    summary: 'Reads or writes BigQuery, Cloud Storage, and Search datastores using the agent identity least-privilege IAM grants.',
    sources: ['id-least-access', 'gw-outbound'],
  },
  'eval-engine': {
    id: 'eval-engine',
    pillar: 'eval',
    title: 'Agent Evaluation Engine',
    product: 'Vertex AI Agent Eval / RAGAS / DeepEval',
    role: 'Runs offline and online evaluations',
    summary: 'Evaluates trajectory quality, Retrieval-Augmented Generation (RAG) faithfulness, and safety offline in CI/CD and continuously on live production traces.',
    sources: ['eval-purpose', 'eval-offline-what', 'eval-online-what', 'alt-eval-genai-client', 'eval-online-needs-trace', 'c-eval-oss', 'c-eval-hybrid'],
  },
  'cloud-trace-log': {
    id: 'cloud-trace-log',
    pillar: 'eval',
    title: 'Cloud Trace & Logging',
    product: 'Cloud Trace & Cloud Logging',
    role: 'Captures OpenTelemetry spans and audit logs',
    summary: 'Collects OpenTelemetry Protocol (OTLP) spans and logs in Google Cloud, providing required traces for online Vertex AI Agent Evaluation.',
    sources: ['obs-visibility', 'obs-ga', 'obs-env-content', 'alt-obs-otlp-endpoint'],
  },
  'log-router-pubsub': {
    id: 'log-router-pubsub',
    pillar: 'eval',
    title: 'Log Router & Pub/Sub',
    product: 'Log Router -> Pub/Sub -> Dataflow',
    role: 'Streams audit logs to external pipelines',
    summary: 'Routes aggregated Cloud Logging entries through Pub/Sub and Dataflow templates toward external Security Information and Event Management (SIEM) targets.',
    sources: ['byo-siem-log-router', 'byo-siem-splunk', 'byo-siem-datadog'],
  },
  'external-siem': {
    id: 'external-siem',
    pillar: 'eval',
    title: 'External SIEM (Datadog / Splunk)',
    product: 'Datadog / Splunk / Google SecOps',
    role: 'Customer enterprise security logging target',
    summary: 'Ingests streamed Cloud Logging events in Datadog, Splunk HTTP Event Collector (HEC), or Google Security Operations (SecOps) Security Information and Event Management (SIEM).',
    sources: ['byo-siem-splunk', 'byo-siem-datadog', 'byo-siem-secops', 'byo-obs-otel-collector'],
  },
};

/**
 * Resolves a clicked ComponentId or PillarId to its owning PillarId (SPEC-v3 section 7.1).
 * @param {ComponentId | PillarId} id
 * @param {Inputs} [inputs]
 * @returns {PillarId}
 */
export function pillarOfComponent(id, inputs) {
  if (PILLAR_IDS.includes(/** @type {PillarId} */ (id))) {
    return /** @type {PillarId} */ (id);
  }
  if (id === 'caller' && inputs?.idpStack === 'byo-idp') {
    return 'identity';
  }
  return COMPONENT_INFO[/** @type {ComponentId} */ (id)].pillar;
}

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

/** @type {Readonly<Record<ModelMode, string>>} */
export const MODEL_MODE_NAMES = {
  'gemini-payg': 'Gemini Regional Pay-as-you-go',
  'gemini-pt': 'Gemini Provisioned Throughput (PT)',
  'gemini-global': 'Gemini Global Endpoint',
  'model-garden-3p': 'Model Garden 3P MaaS (e.g. Claude)',
  'external-llm': 'External LLM API (Non-Google)',
};

/** @type {Readonly<Record<MemoryMode, string>>} */
export const MEMORY_MODE_NAMES = {
  stateless: 'Stateless / External App State',
  sessions: 'Agent Platform Sessions',
  'memory-bank': 'Sessions + Memory Bank',
  'external-dr': 'External Multi-Region State (Spanner/Firestore)',
};

/** @type {Readonly<Record<RagMode, string>>} */
export const RAG_MODE_NAMES = {
  none: 'None / Model Context Only',
  'vertex-ai-search': 'Agent Search (Vertex AI Search + ACLs)',
  'rag-engine': 'Vertex AI RAG Engine (RagManagedDb)',
  'google-search': 'Grounding with Google Search (Web)',
  'byo-vector': 'BYO Vector DB in GCP (AlloyDB / Cloud SQL / Spanner)',
  'byo-vector-external': 'External Vector DB (Pinecone / Weaviate / Qdrant / Atlas)',
};

/** @type {Readonly<Record<EvalMode, string>>} */
export const EVAL_MODE_NAMES = {
  manual: 'Manual spot-checks only',
  offline: 'Offline CI/CD Evaluations',
  'online-offline': 'Continuous Online Trace Eval + CI/CD',
};

/** @type {Readonly<Record<EncryptionMode, string>>} */
export const ENCRYPTION_NAMES = {
  'google-managed': 'Google-managed encryption',
  cmek: 'Cloud KMS (Customer-Managed Keys)',
  ekm: 'Cloud EKM (External Key Manager)',
};

/** @type {Readonly<Record<SecretsStack, string>>} */
export const SECRETS_STACK_NAMES = {
  'gcp-native': 'GCP Native (Auth Manager / Secret Manager)',
  'hashicorp-vault': 'HashiCorp Vault (Customer BYO)',
};

/** @type {Readonly<Record<IdpStack, string>>} */
export const IDP_STACK_NAMES = {
  'gcp-iam': 'Google Cloud IAM / Agent Identity',
  'byo-idp': 'Okta / Microsoft Entra ID (Workforce & WIF)',
};

/** @type {Readonly<Record<SiemStack, string>>} */
export const SIEM_STACK_NAMES = {
  'cloud-native': 'Cloud Trace & Cloud Logging',
  'byo-siem': 'Datadog / Splunk SIEM + OTel',
};

/** @type {Readonly<Record<EvalStack, string>>} */
export const EVAL_STACK_NAMES = {
  'gcp-native': 'Vertex AI Agent Evaluation (GCP Native)',
  'byo-oss-eval': 'Open-Source Evals (RAGAS / DeepEval / Promptfoo)',
  'hybrid-eval': 'Hybrid (Vertex AI Agent Eval + RAGAS / DeepEval)',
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
    line: 'A filter attached to a gateway that looks for attacks, leaked data and harmful content.',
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

/** @type {Readonly<Record<PartId, string>>} */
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

/** @type {Readonly<Record<Host, { plain: string, product: string }>>} */
export const HOST_NAMES = {
  runtime: { plain: "Google's managed service", product: 'Agent Runtime' },
  cloudrun: { plain: 'serverless containers', product: 'Cloud Run' },
  gke: { plain: 'our Kubernetes cluster on Google Cloud', product: 'GKE' },
  other: { plain: 'outside Google Cloud', product: '' },
};

/**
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

/** @param {Host} host */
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

/** @type {Readonly<Record<'none'|'own'|'user', string>>} */
export const CREDS_NAMES = { none: 'none needed', own: 'with its own keys', user: 'as the person who asked' };

/** @type {Readonly<Record<AuthzModel, string>>} */
export const AUTHZ_MODEL_NAMES = {
  'agent-rbac': 'Agent-level RBAC (Least-Privilege IAM / UAP)',
  'user-obo': 'User-delegated On-Behalf-Of (OBO & Document ACLs)',
  'hitl-policy': 'Policy-gated + Human-in-the-Loop (HITL) Approval',
};

/** @type {Readonly<Record<ToolAccess, string>>} */
export const TOOL_ACCESS_NAMES = {
  direct: 'Direct via egress gateway',
  'apigee-proxy': 'Via Apigee API gateway (no direct access)',
  'apigee-checks': 'Direct via egress gateway + Apigee policy checks',
};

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

/** @type {Readonly<Record<DestKind, ComponentId>>} */
export const DEST_NODES = {
  model: 'model-endpoint',
  mcp: 'tools-mcp',
  agent: 'dest:a2a',
  api: 'dest:api',
  google: 'dest:data',
  'ext-rag': 'rag-grounding',
  platform: 'dest:data',
  blocked: 'model-endpoint',
};

/**
 * Maps a low-level PartId to its primary v3.1 ComponentId(s).
 * @param {PartId} part
 * @returns {ComponentId[]}
 */
export function nodesOf(part) {
  switch (part) {
    case 'identity':
      return ['identity'];
    case 'auth':
      return ['auth-manager'];
    case 'gatewayIn':
      return ['gateway-in'];
    case 'gatewayOut':
      return ['gateway-out'];
    case 'access':
      return ['access-uap'];
    case 'armor':
      return ['model-armor'];
    case 'governance':
      return ['semantic-gov'];
    case 'registry':
      return ['catalog'];
    case 'telemetry':
      return ['cloud-trace-log'];
  }
}

/**
 * @param {number} n
 * @param {string} one
 * @param {string} [many]
 */
export function count(n, one, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

/**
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
