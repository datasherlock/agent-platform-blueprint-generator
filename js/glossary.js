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
    more: 'The platform groups its services into four pillars: Build, Scale, Govern and Optimize. This studio prescribes options across ten architectural pillars.',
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
    term: 'SPIFFE (Secure Production Identity Framework for Everyone)',
    also: ['SPIFFE ID', 'SPIFFE'],
    plain: "The open identity standard behind the identity string each agent gets.",
    more: 'In an access grant you name the agent with a principal identifier. Raw SPIFFE identity strings are rejected there.',
    part: 'identity',
    sources: ['id-spiffe-id', 'id-own-id', 'id-principal-format', 'id-principal-not-spiffe'],
  },
  {
    id: 'iap',
    term: 'IAP (Identity-Aware Proxy)',
    also: ['Identity-Aware Proxy', 'IAP'],
    plain: 'A Google Cloud access proxy that authenticates callers before requests reach an internal service or Cloud Run tool server.',
    more: 'Identity-Aware Proxy uses the IAP-secured Web App User role alongside Cloud Run Invoker on backend tool servers.',
    part: 'access',
    sources: ['iam-iap-mcp-user', 'iam-iap-run-invoker'],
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
    more: 'Listed regions are generally available except us-east7, us-west8, europe-west6, and europe-west8 (Preview), though one overview page still marks it Preview.',
    part: 'auth',
    sources: ['am-what', 'am-vault', 'id-regions', 'am-status-preview'],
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
    term: 'Token budgets (Preview)',
    also: ['token budgets', 'token budget', 'Token management policies'],
    plain: 'Usage budgets for an AI model. Native Agent Gateway token management policies are in Preview on GKE and Cloud Run.',
    more: 'Agent Runtime is not listed for native token management policies. For generally available gateway quotas, combine Apigee token quotas with Cloud Billing budgets.',
    sources: ['tok-management-preview', 'tok-runtimes'],
  },
  {
    id: 'sla',
    term: 'Service Level Agreement (SLA)',
    also: ['Service Level Agreement', 'SLAs', 'SLA'],
    plain: 'A published uptime promise from Google Cloud, written as a monthly uptime percentage.',
    more: 'Cloud Run, GKE, Load Balancing, Cloud Armor, Secure Web Proxy, Apigee, Secret Manager, Cloud KMS, Cloud Spanner, and Firestore publish SLAs. Agent Runtime, Sessions, Memory Bank, Agent Gateway, and Model Armor are not listed as covered services.',
    sources: ['ha-vertex-sla-covered', 'ha-run-sla', 'ha-gke-sla', 'ha-lb-sla', 'ha-swp-sla', 'kms-sla', 'ha-spanner-sla', 'ha-firestore-sla'],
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
    more: 'Automated non-human workloads use Workload Identity Federation rather than Workforce Identity Federation.',
    part: 'identity',
    sources: ['alt-id-gke-wif', 'alt-id-wif-external', 'byo-idp-workforce-vs-workload'],
  },
  {
    id: 'workforce-if',
    term: 'Workforce Identity Federation',
    also: ['Workforce Identity Federation'],
    plain: 'Federates human user sign-ins from OpenID Connect or SAML 2.0 identity providers for single sign-on without syncing accounts.',
    more: 'Human sign-ins share a 1,000 requests per minute per-organization token-exchange quota. Automated workloads use Workload Identity Federation instead.',
    part: 'identity',
    sources: ['byo-idp-workforce', 'byo-idp-workforce-vs-workload'],
  },
  {
    id: 'idp',
    term: 'Identity Provider (IdP)',
    also: ['Identity Provider', 'Okta', 'Microsoft Entra ID', 'IdP'],
    plain: 'An enterprise directory such as Okta, Microsoft Entra ID, or Active Directory Federation Services that authenticates human users.',
    more: 'Workforce Identity Federation connects these providers to Google Cloud without copying user accounts.',
    part: 'identity',
    sources: ['byo-idp-workforce'],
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
    plain: 'The standard protocol that sends trace data directly to the Google Cloud Telemetry API or a collector.',
    more: 'Collector-based export keeps agent instrumentation vendor-neutral across Google Cloud and third-party monitoring backends.',
    part: 'telemetry',
    sources: ['alt-obs-otlp-endpoint', 'alt-obs-otlp-url', 'alt-obs-frameworks-otel', 'alt-obs-langgraph-otel', 'byo-obs-otel-collector'],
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
    also: ['Secret Manager', 'regional secrets'],
    plain: 'A managed vault for API keys, passwords, and certificates, offered with global replication or strict regional residency.',
    more: 'Regional secrets keep data within the chosen location without cross-region replication, and Secret Manager supports Customer-Managed Encryption Keys. Its SLA is 99.95%.',
    part: 'auth',
    sources: ['alt-sec-secret-manager', 'ha-secret-sla', 'kms-secret-regional', 'kms-secret-replication', 'kms-secret-cmek'],
  },
  {
    id: 'hashicorp-vault',
    term: 'HashiCorp Vault (HCV)',
    also: ['HashiCorp Vault', 'HCV'],
    plain: 'A third-party secrets vault run by the customer outside native Agent Runtime Auth Manager flows.',
    more: 'Google Cloud documentation does not list a native HashiCorp Vault integration for Agent Runtime or Auth Manager, nor as an External Key Manager partner.',
    part: 'auth',
    sources: ['c-byo-hcv', 'kms-ekm-partners'],
  },
  {
    id: 'cmek',
    term: 'Customer-Managed Encryption Keys (CMEK)',
    also: ['Customer-Managed Encryption Keys', 'CMEK', 'encryption key'],
    plain: 'Your own Cloud Key Management Service key used to encrypt agent data at creation time.',
    more: 'On Agent Runtime it works only on single-region endpoints and cannot be changed after deployment.',
    sources: ['rt-cmek-at-create', 'rt-cmek-single-region', 'rt-cmek-immutable', 'kms-overview'],
  },
  {
    id: 'ekm',
    term: 'Cloud EKM (External Key Manager)',
    also: ['Cloud External Key Manager', 'External Key Manager', 'Cloud EKM', 'EKM'],
    plain: 'Protects data in supported Google Cloud services using keys stored outside Google Cloud in Fortanix, Futurex, or Thales.',
    more: 'External keys are never cached inside Google Cloud, access can be revoked externally, and only explicitly listed services are compatible.',
    sources: ['kms-ekm-purpose', 'kms-ekm-provenance', 'kms-ekm-partners', 'kms-ekm-services'],
  },
  {
    id: 'hsm',
    term: 'Cloud HSM (Hardware Security Module)',
    also: ['Hardware Security Module', 'Cloud HSM', 'HSM'],
    plain: 'Dedicated hardware security modules in Cloud Key Management Service for cryptographic operations.',
    more: 'Service-account and CMEK operations carry a published 99.99% monthly uptime agreement.',
    sources: ['kms-overview', 'kms-sla'],
  },
  {
    id: 'kmip',
    term: 'KMIP (Key Management Interoperability Protocol)',
    also: ['Key Management Interoperability Protocol', 'KMIP'],
    plain: 'An industry protocol used by external key management appliances outside Google Cloud.',
    more: 'Cloud External Key Manager communicates directly with supported Fortanix, Futurex, or Thales partners without caching keys in Google Cloud.',
    sources: ['kms-ekm-purpose', 'kms-ekm-provenance', 'kms-ekm-partners'],
  },
  {
    id: 'csi',
    term: 'CSI (Container Storage Interface)',
    also: ['Container Storage Interface', 'CSI'],
    plain: 'A Kubernetes interface used to mount external secrets as volumes inside containers on Google Kubernetes Engine.',
    more: 'Because HashiCorp Vault is not natively wired into Agent Runtime, Kubernetes teams inject Vault secrets via Container Storage Interface drivers or sidecars.',
    part: 'auth',
    sources: ['c-byo-hcv'],
  },
  {
    id: 'provisioned-throughput',
    term: 'Provisioned Throughput (PT)',
    also: ['Provisioned Throughput', 'PT'],
    plain: 'A fixed-cost, fixed-term subscription that reserves dedicated model throughput for real-time production agents.',
    more: 'A single commitment can span an entire United States or European Union multi-region endpoint instead of separate single-region allocations.',
    sources: ['mod-pt-overview', 'mod-pt-when', 'mod-pt-multiregion'],
  },
  {
    id: 'maas',
    term: 'Model as a Service (MaaS)',
    also: ['Model as a Service', 'Model Garden', 'MaaS'],
    plain: 'Serverless API access to partner and open models such as Anthropic Claude through Model Garden.',
    more: 'Partner model enablement is managed per project via Cloud Marketplace entitlements, and Model Garden organization policies control allowed models.',
    sources: ['mod-garden-overview', 'mod-garden-org-policy', 'mod-claude-maas', 'mod-claude-entitlement'],
  },
  {
    id: 'global-vs-residency',
    term: 'Global vs Regional Model Endpoints',
    also: ['global endpoint', 'regional endpoint', 'jurisdictional endpoint'],
    plain: 'Global endpoints improve availability and cut rate-limit errors, while regional and multi-region endpoints keep processing inside set borders.',
    more: 'The European Union multi-region endpoint excludes the United Kingdom and Switzerland. Multi-region endpoints use Private Service Connect instead of Private Google Access.',
    sources: ['mod-global-availability', 'mod-global-no-residency', 'mod-multiregion-residency', 'mod-multiregion-psc'],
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
    plain: 'Central security log storage and alerting outside default project logging retention, such as Splunk, Datadog, or Google SecOps.',
    more: 'Cloud Logging Log Router sinks send logs through Pub/Sub and Dataflow to Splunk or Datadog, or directly to Google SecOps.',
    part: 'telemetry',
    sources: ['gw-logs', 'obs-names-both', 'byo-siem-log-router', 'byo-siem-splunk', 'byo-siem-datadog', 'byo-siem-secops'],
  },
  {
    id: 'secops',
    term: 'Google SecOps (Security Operations)',
    also: ['Google Security Operations', 'Google SecOps', 'SecOps'],
    plain: 'Google security operations platform that ingests Cloud Logging, asset metadata, and Security Command Center findings in real time.',
    part: 'telemetry',
    sources: ['byo-siem-secops'],
  },
  {
    id: 'hec',
    term: 'HEC (HTTP Event Collector)',
    also: ['HTTP Event Collector', 'HEC'],
    plain: 'The ingestion endpoint used by Splunk to receive Google Cloud logs streamed through Pub/Sub and Dataflow.',
    part: 'telemetry',
    sources: ['byo-siem-log-router', 'byo-siem-splunk'],
  },
  {
    id: 'apm',
    term: 'APM (Application Performance Monitoring)',
    also: ['Application Performance Monitoring', 'APM'],
    plain: 'Monitoring systems that analyze distributed traces, latency, and errors sent via OpenTelemetry.',
    more: 'A standalone OpenTelemetry collector lets you forward spans to Cloud Trace and external monitoring tools with vendor-neutral code.',
    part: 'telemetry',
    sources: ['byo-obs-otel-collector', 'alt-obs-otlp-endpoint'],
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
    more: 'Its region and encryption key are fixed when created, memory generation can use global Gemini endpoints, and deleting the parent instance removes memories.',
    sources: ['mem-remembers', 'mem-any-runtime', 'mem-region-encryption-fixed', 'mem-ml-processing-global', 'mem-delete-with-runtime'],
  },
  {
    id: 'cloud-spanner',
    term: 'Cloud Spanner and Firestore',
    also: ['Cloud Spanner', 'Spanner', 'Firestore'],
    plain: 'Managed Google Cloud databases providing 99.999% multi-region uptime agreements for durable agent state.',
    more: 'Agent Runtime, Sessions, and Memory Bank do not document cross-region restore APIs. Tier 1 systems often use Cloud Spanner or Firestore instead.',
    sources: ['ha-spanner-sla', 'ha-firestore-sla', 'c-rt-no-dr-docs'],
  },
  {
    id: 'ttl',
    term: 'TTL (Time to Live)',
    also: ['time to live', 'TTL'],
    plain: 'The retention window after which stored conversation sessions automatically expire.',
    more: 'Agent Platform Sessions expire after 365 days unless configured otherwise.',
    sources: ['ses-ttl-default'],
  },
  {
    id: 'rag',
    term: 'RAG (Retrieval-Augmented Generation)',
    also: ['Retrieval-Augmented Generation', 'RAG'],
    plain: 'Grounding an agent on retrieved documents and enterprise databases rather than static model weights alone.',
    more: 'Retrieval-Augmented Generation serves static knowledge bases, whereas Memory Bank learns and updates facts across conversations.',
    sources: ['mem-vs-rag', 'mem-remembers'],
  },
  {
    id: 'sandboxes',
    term: 'Sandboxes',
    also: ['Agent Sandbox', 'Code Execution', 'Sandboxes', 'sandbox'],
    plain: 'Isolated environments where an agent runs generated code, shell commands, or a browser separately from your main runtime.',
    more: 'Sandboxes do not inherit the agent identity or credentials, and outbound filtering needs Private Service Connect and Cloud NAT or firewall rules.',
    sources: ['sb-ga', 'sb-code-any-host', 'sb-no-inherited-identity', 'sb-egress-via-psc', 'sb-internet-needs-nat'],
  },
  {
    id: 'agent-search',
    term: 'Agent Search (Vertex AI Search)',
    also: ['Agent Search', 'Vertex AI Search'],
    plain: 'Turnkey enterprise search and grounded answers over websites and enterprise data stores, with a 99.9% monthly uptime agreement.',
    more: 'Supports global, United States, and European Union multi-regions, Customer-Managed Encryption Keys, VPC Service Controls, and up to ten private sources.',
    sources: ['rag-search-rename', 'rag-search-grounding', 'rag-search-locations', 'rag-search-sla', 'rag-search-cmek', 'rag-search-vpcsc'],
  },
  {
    id: 'rag-engine',
    term: 'RAG Engine',
    also: ['Vertex AI RAG Engine', 'RAG Engine'],
    plain: 'Managed framework for document ingestion, chunking, embedding, indexing, retrieval, and grounded generation on the platform.',
    more: 'Defaults to Google-managed Spanner storage with K-Nearest Neighbors (KNN) and Approximate Nearest Neighbor (ANN) search. Supports CMEK and VPC-SC, but lacks Data Residency and Access Transparency.',
    sources: ['rag-overview', 'rag-regions-allowlist', 'rag-security-controls', 'rag-cmek-limitations', 'rag-vector-db-choices', 'rag-manageddb-spanner'],
  },
  {
    id: 'byo-vector',
    term: 'GCP Vector Store (AlloyDB, Cloud SQL, Spanner)',
    also: ['BYO Vector Store', 'AlloyDB ScaNN', 'pgvector'],
    plain: 'Customer-managed Google Cloud SQL databases with vector extensions for combining relational row-level security with similarity search.',
    more: 'Options include AlloyDB for PostgreSQL with ScaNN or pgvector, Cloud SQL PostgreSQL with pgvector, and Cloud Spanner vector indexes.',
    sources: ['rag-byo-alloydb-pgvector', 'rag-byo-alloydb-scann', 'rag-byo-cloudsql-pgvector', 'rag-byo-spanner-vector'],
  },
  {
    id: 'byo-vector-external',
    term: 'External Vector DB (Pinecone, Weaviate, Qdrant, Atlas)',
    also: ['External Vector DB', 'Pinecone', 'Weaviate', 'Qdrant'],
    plain: 'Managed third-party vector databases hosted outside Google Cloud for similarity search and Retrieval-Augmented Generation (RAG).',
    more: 'Direct calls travel through an egress gateway with stored credentials. Vertex AI RAG Engine can also connect to Pinecone or Weaviate.',
    sources: ['c-ext-vector-egress', 'rag-vector-db-choices'],
  },
  {
    id: 'ragas-deepeval',
    term: 'Open-Source Evals (RAGAS / DeepEval)',
    also: ['RAGAS', 'DeepEval', 'TruLens', 'Promptfoo'],
    plain: 'Open-source evaluation suites that score Retrieval-Augmented Generation (RAG) faithfulness, relevance, and context precision in CI/CD.',
    more: 'These suites run offline rather than alerting on live Cloud Trace telemetry. Teams pair them with Vertex AI online monitors for production alerts.',
    sources: ['c-eval-oss', 'c-eval-hybrid', 'c-eval-oss-online-gap'],
  },
  {
    id: 'axt',
    term: 'AXT (Access Transparency)',
    also: ['Access Transparency', 'AXT'],
    plain: 'Audit logs showing actions Google personnel take when accessing customer content on supported Google Cloud services.',
    more: 'Vertex AI RAG Engine does not support Access Transparency or Data Residency controls.',
    sources: ['rag-security-controls'],
  },
  {
    id: 'acl',
    term: 'ACL (Access Control List)',
    also: ['data source access control', 'Access Control List', 'ACLs', 'ACL'],
    plain: 'Per-user document permissions enforced during retrieval so users only see search results they can already read.',
    more: 'Agent Search data source access control (Preview) checks user identity from your Workforce Identity Federation pool across supported connectors.',
    sources: ['rag-search-acl'],
  },
  {
    id: 'agent-garden',
    term: 'Agent Garden',
    also: ['Agent Garden'],
    plain: 'A library of prebuilt, customizable sample agents on Gemini Enterprise Agent Platform, offered in Preview.',
    more: 'Samples come with GitHub source code and deploy via Agents CLI, Application Design Center, or Gemini Enterprise registration.',
    sources: ['gd-purpose', 'gd-status', 'gd-three-options', 'gd-source'],
  },
  {
    id: 'agents-cli',
    term: 'Agents CLI',
    also: ['Agents CLI', 'agents-cli'],
    plain: 'The unified command-line tool that scaffolds, evaluates, deploys, publishes, and monitors agents across runtimes.',
    more: 'Reads deployment_target in pyproject.toml to deploy to Agent Runtime, Cloud Run, or GKE, and supports deploying with Agent Identity.',
    sources: ['rt-agents-cli', 'rt-agents-cli-target', 'rt-agents-cli-deploy', 'id-cmd-agents-cli'],
  },
  {
    id: 'geap-topology',
    term: 'GEAP Console Topology',
    also: ['Console Topology', 'Topology'],
    plain: 'The Governance view in the platform console visualizing deployed agents, gateways, policies, and runtime connections.',
    more: 'This workbench maps the underlying four platform pillars (Build, Scale, Govern, Optimize) into ten architectural decisions.',
    sources: ['plat-pillars', 'gw-door'],
  },
  {
    id: 'rbac',
    term: 'Role-Based Access Control (RBAC)',
    also: ['Role-Based Access Control', 'RBAC'],
    plain: 'An authorization pattern where IAM roles grant permissions to the agent identity itself rather than to individual end users.',
    more: 'Use Identity and Access Management (IAM) Unified Access Policies (UAP) and least-privilege database roles to limit what the agent identity reaches.',
    sources: ['id-three-identities', 'uap-what'],
  },
  {
    id: 'obo',
    term: 'On-Behalf-Of delegation (OBO)',
    also: ['On-Behalf-Of delegation', 'On-Behalf-Of', 'OBO'],
    plain: 'An authorization pattern where downstream tools and data stores check the signed-in user identity instead of broad agent roles.',
    more: 'Pair 3-legged OAuth tokens with Agent Search (Preview) Workforce Identity Access Control Lists (ACLs) or database Row-Level Security (RLS).',
    sources: ['id-three-identities', 'rag-search-acl', 'c-authz-obo-acl'],
  },
  {
    id: 'authn-authz',
    term: 'AuthN vs. AuthZ',
    also: ['AuthN', 'AuthZ'],
    plain: 'Authentication (AuthN) verifies who is calling, and Authorization (AuthZ) decides what actions and data that caller can access.',
    more: 'An agent architecture sets both across inbound callers, workload identity, outbound tool tokens, egress policies, and data or write gates.',
    sources: ['id-three-identities', 'uap-what', 'c-authz-hitl-code'],
  },
  {
    id: 'mcp-discovery-proxy',
    term: 'Apigee MCP Discovery Proxy',
    also: ['Apigee MCP Discovery Proxy', 'MCP Discovery Proxy', 'Apigee API proxy'],
    plain: 'An in-path Apigee proxy that wraps REST APIs or MCP servers behind one gateway URL with per-tool API product limits.',
    more: 'Apigee API hub can sync proxy metadata to Agent Registry in Preview, while the backend connection handles target credentials or OAuth.',
    sources: ['apigee-mcp-discovery-proxy', 'apigee-mcp-product-filter', 'apigee-hub-registry-preview', 'apigee-google-auth-target'],
  },
  {
    id: 'apigee-extproc',
    term: 'Apigee Extension Processor',
    also: ['Apigee Extension Processor', 'Extension Processor', 'ext_proc'],
    plain: 'An out-of-band Apigee check attached to Agent Gateway egress that evaluates requests and returns a verdict without forwarding traffic.',
    more: 'It applies token limits, rate burst smoothing, semantic caching, and credential checks on model or tool calls without forwarding traffic.',
    sources: ['alt-gw-apigee-extproc', 'apigee-extproc-no-forward', 'apigee-extproc-policies-supported'],
  },
  {
    id: 'parse-payload',
    term: 'Payload inspection and API products',
    also: ['ParsePayload', 'payloadOperationGroup'],
    plain: 'An Apigee policy that reads JSON-RPC tool requests so API products filter visible tools and enforce per-tool limits.',
    more: 'Payload parsing filters the tool list response automatically and pairs with API key or OAuth checks before reaching backends.',
    sources: ['apigee-mcp-product-filter', 'alt-gw-apigee-when'],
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
