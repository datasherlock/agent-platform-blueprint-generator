// @ts-check
/**
 * This tool's own rules, gaps, and enterprise blueprint guidance (SPEC-v2 section 11 + #133).
 * None of these is in the documentation, and the app labels them "Not in the documentation".
 */

/** @typedef {import('./types.js').NoneSource} NoneSource */

/** @type {Readonly<Record<string, NoneSource>>} */
export const CONVENTIONS = {
  'c-trying': {
    kind: 'none',
    id: 'c-trying',
    note: 'The documentation does not say when Agent Identity can be skipped. This tool treats it as optional while you are only trying things out.',
  },
  'c-egress-when': {
    kind: 'none',
    id: 'c-egress-when',
    note: 'The documentation describes what an egress gateway does, not when you need one. This tool includes it when a production agent, or one that sees sensitive data, calls anything beyond its model.',
  },
  'c-screen-when': {
    kind: 'none',
    id: 'c-screen-when',
    note: 'The documentation says what Model Armor screens for, not when to use it. This tool includes it for personal, confidential or regulated data and for outside content, when a gateway can read some of the traffic.',
  },
  'c-rules-when': {
    kind: 'none',
    id: 'c-rules-when',
    note: 'The documentation does not say which agents need semantic governance. This tool suggests it when the agent can change things, and leaves the choice to you.',
  },
  'c-ge-ingress': {
    kind: 'none',
    id: 'c-ge-ingress',
    note: "No page read says whether a call from Gemini Enterprise to an agent on Agent Runtime passes that agent's ingress gateway.",
  },
  'c-hipaa-silent': {
    kind: 'none',
    id: 'c-hipaa-silent',
    note: 'No page read makes a HIPAA statement for Agent Gateway, Agent Identity, Agent Registry, Model Armor on a gateway or semantic governance.',
  },
  'c-blueprint-rpo-rto': {
    kind: 'none',
    id: 'c-blueprint-rpo-rto',
    note: 'Google Cloud does not publish RPO or RTO targets for Agent Runtime, Agent Gateway, Sessions, or Memory Bank. The RPO and RTO values shown are architecture blueprint targets for your criticality tier, not a Google Cloud SLA.',
  },
  'c-rt-no-dr-docs': {
    kind: 'none',
    id: 'c-rt-no-dr-docs',
    note: 'No page read documents active-active multi-region failover, automated cross-region restore, or export/backup APIs for Agent Runtime, Sessions, Memory Bank, or Agent Gateway.',
  },
  'c-defer-tier3': {
    kind: 'none',
    id: 'c-defer-tier3',
    note: 'The documentation does not define prototype deferral thresholds. For Tier 3 prototypes with public data and no external actions, this studio defers enterprise gateway and guardrail infrastructure until production or sensitive data.',
  },
  'c-defer-no-tools': {
    kind: 'none',
    id: 'c-defer-no-tools',
    note: 'The documentation does not define when tool integration can be deferred. When an agent calls zero external tool servers, agents, or outside APIs, this studio defers tool integration infrastructure until external tools are added.',
  },
  'c-landing-zone': {
    kind: 'none',
    id: 'c-landing-zone',
    note: 'Google Cloud documentation does not mandate one landing zone topology. This blueprint recommends isolating Dev, Staging, and Production agent runtimes in separate projects per trust tier. Place shared egress and security inspection in a central governance hub.',
  },
  'c-compliance-controls': {
    kind: 'none',
    id: 'c-compliance-controls',
    note: 'Compliance certifications such as SOC 2, ISO 27001, or EU AI Act readiness depend on customer compensating controls. Add immutable log export, PII redaction, and periodic access reviews.',
  },
  'c-finops-controls': {
    kind: 'none',
    id: 'c-finops-controls',
    note: 'Native token management policies are in Preview for GKE and Cloud Run via Secure Web Proxy (Agent Runtime is not listed). For generally available token quotas, combine Apigee LLM token quotas, application turn limits, model quotas, and Cloud Billing budgets.',
  },
  'c-sdlc-gates': {
    kind: 'none',
    id: 'c-sdlc-gates',
    note: 'Google Cloud does not prescribe one CI/CD promotion pipeline. This blueprint recommends automated evaluation regression gates before promoting agent revisions across environments.',
  },
  'c-hitl-write': {
    kind: 'none',
    id: 'c-hitl-write',
    note: 'Semantic governance policies are evaluated by a language model and can be wrong. For irreversible write actions such as payments, deletions, or external sends, enforce deterministic Human-in-the-Loop (HITL) approval in tool or application code.',
  },
  'c-day2-ops': {
    kind: 'none',
    id: 'c-day2-ops',
    note: 'This blueprint recommends alerting on 403/498 egress blocks, Model Armor block spikes, and Runtime quota saturation. Use policy deny rules instead of destructive Runtime deletion during incidents.',
  },
  'c-portability': {
    kind: 'none',
    id: 'c-portability',
    note: 'Open standards (MCP, A2A, OpenTelemetry Protocol, OCI containers, Workload Identity Federation) keep workloads portable across clouds. Agent Runtime, Auth Manager, and Semantic Governance remain Google Cloud specific.',
  },
  'c-byo-hcv': {
    kind: 'none',
    id: 'c-byo-hcv',
    note: 'Google Cloud documentation does not list a native HashiCorp Vault integration for Agent Runtime or Auth Manager. HashiCorp Vault is also not a Cloud External Key Manager (EKM) partner, so using it is a customer-engineered pattern.',
  },
  'c-defer-stateless': {
    kind: 'none',
    id: 'c-defer-stateless',
    note: 'The documentation does not define when managed Sessions or Memory Bank should be deferred. This studio marks Memory and State deferred when stateless operation is chosen.',
  },
  'c-model-pt-guidance': {
    kind: 'none',
    id: 'c-model-pt-guidance',
    note: 'The documentation describes when Provisioned Throughput fits best, not a mandatory threshold. This studio recommends it for Tier 1 mission-critical workloads with steady high traffic.',
  },
  'c-eval-ci-gate': {
    kind: 'none',
    id: 'c-eval-ci-gate',
    note: 'Google Cloud documents offline, online, and simulated evaluations, not a mandatory release gate rule. This studio recommends CI/CD offline evaluation before production promotion.',
  },
  'c-cloudrun-mcp-sa-impersonation': {
    kind: 'none',
    id: 'c-cloudrun-mcp-sa-impersonation',
    note: 'Google Cloud documents Identity-Aware Proxy (IAP) roles for Cloud Run Model Context Protocol (MCP) servers, not native Cloud Run IAM impersonation. When a Secure Production Identity Framework for Everyone (SPIFFE) agent calls a non-IAP server, use Service Account Impersonation and X-Serverless-Authorization.',
  },
  'c-ext-vector-egress': {
    kind: 'none',
    id: 'c-ext-vector-egress',
    note: 'External vector databases such as Pinecone, Weaviate, Qdrant, or MongoDB Atlas live outside Google Cloud. Route calls through an egress gateway with stored credentials.',
  },
  'c-eval-oss': {
    kind: 'none',
    id: 'c-eval-oss',
    note: 'Google Cloud documentation does not cover open-source evaluation suites such as RAGAS, DeepEval, TruLens, or Promptfoo. Teams run them in CI/CD pipelines and govern judge routing separately.',
  },
  'c-eval-hybrid': {
    kind: 'none',
    id: 'c-eval-hybrid',
    note: 'No single Google Cloud page prescribes pairing Vertex AI Agent Evaluation with RAGAS or DeepEval. This blueprint pairs Vertex AI online monitors with open-source Retrieval-Augmented Generation (RAG) assertions.',
  },
  'c-eval-oss-online-gap': {
    kind: 'none',
    id: 'c-eval-oss-online-gap',
    note: 'Open-source evaluation suites like RAGAS and DeepEval score test datasets offline rather than alerting on live Cloud Trace telemetry. Pair them with Vertex AI online monitors for production alerts.',
  },
  'c-authz-obo-acl': {
    kind: 'none',
    id: 'c-authz-obo-acl',
    note: 'Agent Search (Preview) supports per-user document Access Control Lists (ACLs), while RAG Engine and external vector stores do not enforce them automatically. Enforce user identity filters via Row-Level Security (RLS) or metadata filters.',
  },
  'c-authz-hitl-code': {
    kind: 'none',
    id: 'c-authz-hitl-code',
    note: 'Google Cloud docs do not prescribe one universal Human-in-the-Loop (HITL) callback schema across frameworks. Pause execution for explicit human confirmation in tool or application code (such as ADK ToolConfirmation or LangGraph interrupts) before irreversible writes.',
  },
  'c-eval-online-non-runtime': {
    kind: 'none',
    id: 'c-eval-online-non-runtime',
    note: 'Google Cloud online monitor UI targets Agent Runtime engines alongside OpenTelemetry gen_ai.* span rules. Exporting gen_ai.* traces via OpenTelemetry Protocol (OTLP) from Cloud Run, GKE, or external hosts is convention-based.',
  },
  'c-facade-downstream-health': {
    kind: 'none',
    id: 'c-facade-downstream-health',
    note: 'Cloud Run service health tracks Cloud Run container readiness probes, not downstream Agent Runtime health automatically. Propagate downstream failures via readiness probes or HTTP 5xx responses so Application Load Balancer (ALB) outlier detection triggers failover.',
  },
  'c-apigee-backend-only': {
    kind: 'none',
    id: 'c-apigee-backend-only',
    note: 'Google Cloud docs cover Apigee backend auth, VPC firewalls, Cloud Run IAM, and mutual TLS separately rather than one end-to-end lockdown rule. Restricting backends to accept only Apigee callers is a blueprint convention.',
  },
  'c-apigee-obo-passthrough': {
    kind: 'none',
    id: 'c-apigee-obo-passthrough',
    note: 'Apigee terminates the agent outbound connection and mints its proxy service account token on backend calls by default. Forwarding an end-user OAuth or OIDC assertion for downstream Row-Level Security (RLS) or Access Control Lists (ACLs) is a blueprint convention.',
  },
};
