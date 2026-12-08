// @ts-check
/**
 * "Get the commands" & Architecture Brief (SPEC-v2 §6.2 & §7):
 * one bash script, the deploy snippet, a checklist, and the downloadable Architecture Brief (.md).
 * Pure. Commands arrive from steps.js with their placeholders already substituted; this module
 * only lays them out. It adds no product statement of its own.
 *
 * @typedef {import('./types.js').Evaluation} Evaluation
 * @typedef {import('./types.js').Export} Export
 * @typedef {import('./types.js').Step} Step
 * @typedef {import('./types.js').Command} Command
 * @typedef {import('./types.js').Check} Check
 * @typedef {import('./types.js').PillarId} PillarId
 * @typedef {import('./types.js').PillarOption} PillarOption
 */
import {
  APP_NAME,
  ENCRYPTION_NAMES,
  EVAL_MODE_NAMES,
  FRAMEWORK_NAMES,
  IDP_STACK_NAMES,
  MEMORY_MODE_NAMES,
  MODEL_MODE_NAMES,
  PILLAR_IDS,
  PILLAR_NAMES,
  RAG_MODE_NAMES,
  SECRETS_STACK_NAMES,
  SIEM_STACK_NAMES,
  STAGE_WORDS,
  hostShort,
} from './names.js';
import { CHECKED_ON, sourceFor } from './sources.js';
import { sentenceText } from './summary.js';

const CHECKED_LINE = `Checked against Google Cloud documentation on ${CHECKED_ON}.`;
const READ_LINE = 'Read every line before you run it. Replace every <PLACEHOLDER>.';
const RULE = `# ${'-'.repeat(70)}`;

/** The word that closes every here-document in the script. */
export const HEREDOC_END = 'EOF';

/**
 * The <PLACEHOLDER> names in a text, in order of first appearance.
 * @param {string} text
 * @returns {string[]}
 */
export function placeholdersIn(text) {
  /** @type {string[]} */
  const found = [];
  for (const match of text.matchAll(/<([A-Z][A-Z0-9_]*)>/g)) {
    const name = match[1];
    if (name && !found.includes(name)) found.push(name);
  }
  return found;
}

/** @param {string} text @param {string} [prefix] */
function commented(text, prefix = '# ') {
  return text
    .split('\n')
    .map((line) => (line.length > 0 ? `${prefix}${line}` : prefix.trimEnd()))
    .join('\n');
}

/** @param {string} value */
const shellQuoted = (value) => `"${value.replace(/[^A-Za-z0-9._-]/g, '')}"`;

/** @param {string} text */
const cleanCell = (text) => text.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ').trim();

/** @param {Check} check */
function warningLine(check) {
  const title = check.title.replace(/[.:]$/, '');
  return `# WARNING: ${title}. ${check.text}`.replace(/\s*\n\s*/g, ' ');
}

/** @param {Evaluation} evaluation */
function warnings(evaluation) {
  return evaluation.checks.filter((check) => check.level === 'error' || check.level === 'warn');
}

/**
 * One command as script text.
 * @param {Command} command
 * @param {Step} step
 * @returns {string}
 */
function scriptCommand(command, step) {
  switch (command.tool) {
    case 'gcloud':
    case 'rest':
      return command.code;
    case 'file':
      return `cat > ${command.file} <<${HEREDOC_END}\n${command.code}\n${HEREDOC_END}`;
    case 'python':
      return step.id === 'deploy'
        ? '# This part is Python. Copy it from the "Deploy snippet" tab and run it there.'
        : `# This part is Python, in the agent's own code:\n${commented(command.code, '#   ')}`;
    case 'none':
      return `${commented(command.code)}\n# See: ${command.url}`;
  }
}

/**
 * @param {Step} step
 * @param {number} index   zero-based position among the steps printed
 * @param {number} total
 * @returns {string}
 */
function scriptStep(step, index, total) {
  const lines = [RULE, `# Step ${index + 1} of ${total}: ${step.title}${step.done ? ' (already set up)' : ''}`, `# Why: ${step.why}`];
  if (step.fixedAtCreate) lines.push('# Fixed once created: check this step before you run it.');
  let lastUrl = '';
  for (const command of step.commands) {
    lines.push('');
    if (command.tool !== 'none' && command.url !== lastUrl) {
      lines.push(`# Source: ${command.url}`);
      lastUrl = command.url;
    }
    lines.push(scriptCommand(command, step));
  }
  return lines.join('\n');
}

/**
 * @param {Evaluation} evaluation
 * @param {{ skipDone: boolean, url: string }} options
 * @returns {string}
 */
function buildScript(evaluation, options) {
  const { inputs, steps } = evaluation;
  const printed = options.skipDone ? steps.filter((step) => !step.done) : steps;
  const left = options.skipDone ? steps.filter((step) => step.done) : [];
  const body = [
    `PROJECT=${shellQuoted(inputs.project)}`,
    `REGION=${shellQuoted(inputs.region)}`,
    `AGENT=${shellQuoted(inputs.agent)}`,
    '',
    ...printed.map((step, index) => `${scriptStep(step, index, printed.length)}\n`),
  ].join('\n');

  const placeholders = placeholdersIn(body);
  const head = ['#!/usr/bin/env bash', `# ${APP_NAME}: setup script`, `# ${CHECKED_LINE}`, `# Plan: ${options.url}`, `# ${READ_LINE}`, '#'];
  if (inputs.host !== 'runtime') {
    head.push(`# This tool gives full commands for Agent Runtime only. For ${hostShort(inputs.host)}, most steps below are links or guidance.`, '#');
  }
  if (placeholders.length > 0) {
    head.push('# Placeholders to replace:', ...placeholders.map((name) => `#   <${name}>`));
  } else {
    head.push('# Placeholders to replace: none.');
  }
  if (left.length > 0) {
    head.push('#', '# Left out, already set up:', ...left.map((step) => `#   ${step.title}`));
  }
  const notes = warnings(evaluation).map(warningLine);
  if (notes.length > 0) head.push('#', ...notes);
  return `${head.join('\n')}\n\n${body}`;
}

/**
 * The documentation pages a command is built from, in order, without repeats.
 * @param {Command} command
 * @returns {string[]}
 */
function pagesOf(command) {
  const pages = [command.url];
  for (const id of command.sources) {
    const source = sourceFor(id);
    if (source.kind === 'doc' && !pages.includes(source.url)) pages.push(source.url);
  }
  return pages;
}

/**
 * @param {Evaluation} evaluation
 * @param {{ skipDone: boolean, url: string }} options
 * @returns {{ code: string, language: 'python'|'bash' }}
 */
function buildDeploy(evaluation, options) {
  const { inputs, steps } = evaluation;
  const deploy = steps.find((step) => step.id === 'deploy' || step.id === 'cloudrun-deploy');
  const telemetry = steps.find((step) => step.id === 'telemetry');
  const runtime = inputs.host === 'runtime';
  const lines = [
    `# ${APP_NAME}: deploy snippet`,
    `# ${FRAMEWORK_NAMES[inputs.framework]} on ${hostShort(inputs.host)}`,
    `# ${CHECKED_LINE}`,
    `# Plan: ${options.url}`,
    '# Read every line before you run it. Replace every <PLACEHOLDER>.',
  ];
  if (!deploy) return { code: lines.join('\n'), language: runtime ? 'python' : 'bash' };
  lines.push(`# ${deploy.title}. ${deploy.why}`);
  const pieces = [...(telemetry?.commands ?? []).filter((command) => command.tool === 'python'), ...deploy.commands];
  for (const command of pieces) {
    lines.push('');
    for (const url of pagesOf(command)) lines.push(`# Source: ${url}`);
    lines.push(command.tool === 'none' ? commented(command.code) : command.code);
  }
  return { code: `${lines.join('\n')}\n`, language: runtime ? 'python' : 'bash' };
}

/**
 * @param {PillarOption | undefined} option
 * @returns {string}
 */
function formatOption(option) {
  if (!option) return 'None';
  const stage = STAGE_WORDS[option.stage];
  const suffix = option.available ? stage : `unavailable: ${option.unavailableReason || stage}`;
  return `${option.name} (${suffix})`;
}

/**
 * @param {Evaluation} evaluation
 * @param {{ skipDone: boolean, url: string }} options
 * @returns {string}
 */
function buildChecklist(evaluation, options) {
  const { inputs, pillars, resilience, steps } = evaluation;
  const order = evaluation.pillarOrder ?? PILLAR_IDS;
  const recCount = order.filter((id) => pillars[id].verdict === 'recommended').length;
  const defCount = order.length - recCount;
  const lines = [
    `# ${APP_NAME}: checklist`,
    '',
    sentenceText(inputs),
    '',
    `## Architectural Pillars: ${recCount} recommended, ${defCount} deferred`,
    '',
    `- **Resilience & HA/DR**: ${resilience.topologyLabel}. Blueprint RPO ${resilience.rpoTarget}, RTO ${resilience.rtoTarget} (${resilience.blueprintNote}). Verified SLA: ${resilience.verifiedSla}.`,
    `- **Model, Memory & Eval**: ${MODEL_MODE_NAMES[inputs.modelMode]}; ${MEMORY_MODE_NAMES[inputs.memoryMode]}; ${EVAL_MODE_NAMES[inputs.evalMode]}.`,
    `- **Encryption & BYO Stack**: ${ENCRYPTION_NAMES[inputs.encryption]}; ${SECRETS_STACK_NAMES[inputs.secretsStack]}; ${IDP_STACK_NAMES[inputs.idpStack]}; ${SIEM_STACK_NAMES[inputs.siemStack]}.`,
  ];
  for (const id of order) {
    const rec = pillars[id];
    const name = PILLAR_NAMES[id];
    const status = rec.verdict === 'recommended' ? `Recommended: ${rec.selectedOption.name}` : `Defer until ${rec.deferTrigger}`;
    lines.push(`- **${name.title}**: ${status}. ${rec.selectedOption.summary}`);
  }
  const shown = options.skipDone ? steps.filter((step) => !step.done) : steps;
  const left = options.skipDone ? steps.filter((step) => step.done) : [];
  lines.push('', `## Steps: ${shown.length}`, '');
  shown.forEach((step, index) => {
    const scope = step.scope === 'project' ? 'once for the project' : 'for this agent';
    lines.push(`${index + 1}. [${step.done ? 'x' : ' '}] **${step.title}** (${scope}${step.done ? ', already set up' : ''})`);
    lines.push(`   ${step.why}`);
    if (step.fixedAtCreate) lines.push('   Fixed once created.');
    const urls = [...new Set(step.commands.map((command) => command.url))];
    for (const url of urls) lines.push(`   Source: <${url}>`);
    if (step.terraform.length > 0) lines.push(`   Terraform: ${step.terraform.map((name) => `\`${name}\``).join(', ')}`);
  });
  if (left.length > 0) {
    lines.push('', 'Left out, already set up:', '', ...left.map((step) => `- [x] ${step.title}`));
  }
  lines.push('', '## Warnings', '');
  const notes = warnings(evaluation);
  if (notes.length === 0) lines.push('No warnings.');
  for (const check of notes) lines.push(`- **${check.title.replace(/[.:]$/, '')}**: ${check.text.replace(/\s*\n\s*/g, ' ')}`);
  lines.push('', `Plan: <${options.url}>`, '', CHECKED_LINE, '');
  return lines.join('\n');
}

/**
 * @typedef {import('./types.js').SourceId} SourceId
 */

/**
 * Tracks all doc/convention citations used in an Architecture Brief and formats clickable links.
 */
function createCitations() {
  /** @type {Map<string, { num: number, title: string, basis: string, url: string | null }>} */
  const byKey = new Map();

  /** @param {SourceId[]} ids @returns {string} */
  function cite(ids) {
    /** @type {string[]} */
    const links = [];
    const seenInline = new Set();
    for (const id of ids) {
      const src = sourceFor(id);
      if (src.kind === 'doc') {
        const key = src.url;
        if (!byKey.has(key)) {
          byKey.set(key, {
            num: byKey.size + 1,
            title: src.page,
            basis: 'Verified Google Cloud documentation',
            url: src.url,
          });
        }
        const entry = byKey.get(key);
        const inlineKey = `${src.page}|${src.url}`;
        if (entry && !seenInline.has(inlineKey)) {
          seenInline.add(inlineKey);
          links.push(`[${cleanCell(src.page)}](${src.url})`);
        }
      } else {
        const key = `conv:${src.id}`;
        if (!byKey.has(key)) {
          byKey.set(key, {
            num: byKey.size + 1,
            title: 'Architecture blueprint (not in GCP docs)',
            basis: src.note,
            url: null,
          });
        }
        const inlineKey = 'conv';
        if (!seenInline.has(inlineKey)) {
          seenInline.add(inlineKey);
          links.push('[Architecture blueprint (not in GCP docs)](#references)');
        }
      }
    }
    return links.length > 0 ? links.join(', ') : 'None';
  }

  /** @returns {string[]} */
  function renderReferences() {
    const lines = [
      '## References',
      '',
      '| # | Document / Rule | Basis | Link |',
      '|---|---|---|---|',
    ];
    for (const ref of byKey.values()) {
      const link = ref.url ? `<${ref.url}>` : 'Not in GCP docs';
      lines.push(`| ${ref.num} | ${cleanCell(ref.title)} | ${cleanCell(ref.basis)} | ${link} |`);
    }
    return lines;
  }

  return { cite, renderReferences };
}

/**
 * Tailored Enterprise Readiness & Operating Model section (SPEC-v2 / #127 / #128 / #133).
 * @param {Evaluation} evaluation
 * @param {(ids: SourceId[]) => string} cite
 * @returns {string[]}
 */
function buildOperatingModel(evaluation, cite) {
  const { inputs, pillars, resilience, steps } = evaluation;
  const gwId = pillars.gateway?.selectedOption?.id ?? '';
  const guardId = pillars.guardrails?.selectedOption?.id ?? '';
  const memOpt = pillars.memory?.selectedOption;
  const memOptId = memOpt?.id ?? '';
  const memLabel = memOpt?.name ?? MEMORY_MODE_NAMES[inputs.memoryMode];
  const hasApigeeQuota =
    gwId === 'gw-apigee-extproc' || gwId === 'gw-apigee-standalone' || guardId === 'guard-apigee-armor';
  const onRuntime = inputs.host === 'runtime';
  const lines = [
    '',
    '## Enterprise Readiness & Operating Model',
    '',
    'Separates verified Google Cloud documentation links from non-documented Architecture Blueprint guidance.',
    '',
    '### 1. Landing Zone & Multi-Project Isolation',
    `- **Environment & Trust-Tier Spokes**: Isolate Dev, Staging, and Production runtimes into separate projects per trust tier, backed by a central governance hub project (${cite(['c-landing-zone'])}).`,
    `- **Gateway Project Scope**: On Agent Runtime, all agents in a project and region bind to the same egress and ingress gateways; cross-project gateway bindings work only for egress traffic (${cite(['gw-one-gateway-per-project-region', 'gw-cross-project-egress-only'])}).`,
    `- **Data Residency & Network Perimeter**: ${inputs.modelMode === 'gemini-global' ? 'Gemini global endpoints improve availability but do not guarantee regional ML processing or data residency (' : 'Jurisdictional multi-region endpoints (`us`/`eu`) require Private Service Connect rather than Private Google Access (`eu` excludes the United Kingdom and Switzerland) ('}${cite(inputs.modelMode === 'gemini-global' ? ['mod-global-availability', 'mod-global-no-residency'] : ['mod-multiregion-residency', 'mod-multiregion-psc'])}).`,
    `- **Registry & Organization Policy**: Cross-project Agent Registry management boundaries aggregate member projects (${cite(['reg-boundary-preview'])}); ensure \`constraints/iam.managed.disableAccessPolicyBindings\` is disabled before creating IAM Unified Access Policies (${cite(['uap-org-constraint'])}).`,
    `- **Perimeter Capacity Ceiling**: ${inputs.vpcsc && onRuntime ? 'VPC Service Controls is active on Agent Runtime: `max_instances` is capped at 100 per resource (' : 'When VPC Service Controls or a Private Service Connect interface is enabled on Agent Runtime, `max_instances` is capped at 100 per resource ('}${cite(['rt-max-instances-vpcsc'])}).`,
    '',
    '### 2. State, Data Governance, Encryption, Sandboxes & Compliance',
    `- **Selected State & Persistence (${memLabel})**: ${memOptId === 'mem-external-spanner' ? 'Customer-engineered multi-region state uses Cloud Spanner (>=99.999% Multi/Dual-Region SLA) or Firestore (>=99.999% Multi-Region SLA) because Agent Runtime Sessions and Memory Bank have no documented cross-region failover or backup APIs (' + cite(['c-rt-no-dr-docs', 'ha-spanner-sla', 'ha-firestore-sla']) + ').' : memOptId === 'mem-stateless' ? 'Stateless operation defers managed Sessions and Memory Bank (' + cite(['c-defer-stateless']) + ').' : 'Managed Sessions and Memory Bank run inside an Agent Runtime instance without requiring agent code there, so ' + hostShort(inputs.host) + ' workloads can attach to an empty Runtime instance (' + cite(['ses-no-code-needed', 'mem-any-runtime', 'mem-any-session-service']) + ').'} Default Session TTL is 365 days if unset (${cite(['ses-ttl-default'])}), deleting the parent Runtime deletes all Sessions and Memory Bank data (${cite(['ses-delete-cascade', 'mem-delete-with-runtime'])}), per-user isolation needs IAM Conditions though list operations remain unconditional (${cite(['rt-own-sessions-only', 'ses-iam-list-unconditional', 'mem-iam-no-multi-scope'])}), outbound calls through an enforcing egress gateway must allowlist Session endpoints (${cite(['ses-gateway-egress'])}), and Memory Bank has excluded regions, fixed encryption after creation, and global memory-generation endpoints (${cite(['loc-memory-excluded', 'mem-global-standalone-only', 'mem-region-encryption-fixed', 'mem-gen-endpoint-global'])}).`,
    `- **Encryption, KMS & Credentials Vault (${ENCRYPTION_NAMES[inputs.encryption]}; ${SECRETS_STACK_NAMES[inputs.secretsStack]})**: Cloud KMS delivers >=99.99% SLA for service-account CMEK operations (${cite(['kms-overview', 'kms-sla'])}), while Cloud External Key Manager (EKM) supports Fortanix, Futurex, and Thales only and works only on listed CMEK services (${cite(['kms-ekm-partners', 'kms-ekm-services'])}).${inputs.secretsStack === 'hashicorp-vault' ? ' HashiCorp Vault is a customer BYO pattern (not in Google Cloud docs and not an EKM partner) using workload IAM/WIF auth and egress allowlisting (' + cite(['c-byo-hcv', 'gw-egress-default-deny']) + ').' : ''}`,
    `- **Sandboxes & Code Execution**: Agent Engine Sandboxes (GA, including Shell and Computer Use) require a Runtime instance, do not inherit the parent agent identity, emit no internal container audit logs, and require a Private Service Connect interface plus Cloud NAT and Cloud NGFW or Secure Web Proxy for domain allowlisting (${cite(['sb-ga', 'sb-shell-computer-ga', 'sb-needs-instance', 'sb-code-any-host', 'sb-no-inherited-identity', 'sb-egress-via-psc', 'sb-internet-needs-nat', 'sb-no-inside-audit'])}).`,
    `- **Privacy vs Evaluation & Redaction**: Evaluation relies on Cloud Trace with \`OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT=EVENT_ONLY\`, requiring end-user consent and data-handling policies (${cite(['obs-env-content', 'obs-consent', 'eval-telemetry-required'])}). Model Armor Floor Settings set project/folder/org baselines (${cite(['arm-floor-what', 'arm-floor-inline'])}), while PII redaction requires a Sensitive Data Protection de-identify template with \`INSPECT_AND_BLOCK\` (${cite(['arm-redact-needs-block-mode'])}).`,
    `- **Compliance & Audit Boundaries**: Agent Runtime supports VPC-SC, Customer-Managed Encryption Keys, Data Residency, HIPAA, Access Transparency, and Access Approval in the enterprise security table (${cite(['rt-security-table'])}); other components and frameworks (SOC 2, ISO 27001, EU AI Act) depend on customer compensating controls including immutable WORM/SIEM log export (${cite(['c-hipaa-silent', 'c-compliance-controls'])}).`,
    '- **Identity & 3P Authentication Paths (Federated Secretless vs Brokered)**:',
    `  - *Federated (SPIFFE / OIDC, secretless)*: Agents on Agent Runtime receive a 24-hour X.509 SPIFFE ID (${cite(['id-spiffe-id', 'id-24-hours'])}), bind IAM policies with \`principal://\` rather than the raw \`spiffe://\` string (${cite(['id-principal-format', 'id-principal-not-spiffe'])}), and authenticate directly with zero stored secrets to GCP IAM or any OIDC/SPIFFE-federation-aware service including HashiCorp Vault JWT/OIDC auth matching the SPIFFE \`sub\` claim, AWS STS, or Microsoft Entra ID (${cite(['id-oidc-external', 'c-byo-hcv'])}).`,
    `  - *Brokered (Non-SPIFFE / Static Key / OAuth 2LO-3LO via Auth Manager)*: For ADK agents on Agent Runtime using API keys or OAuth 2LO/3LO (${inputs.creds !== 'none' && inputs.secretsStack === 'gcp-native' ? 'active on this path' : 'when configured'}), Auth Manager is GA in GA regions per Agent Identity locations (Preview in \`us-west8\`, \`europe-west6\`, \`europe-west8\`, ${cite(['id-regions'])}). The agent proves identity with its SPIFFE ID (${cite(['id-agent-authenticates'])}), pairs with a same-region Agent Registry auth binding (${cite(['reg-binding-auth', 'am-same-region', 'am-no-global'])}), and reads credentials from Auth Manager's Google-managed vault without a redundant Secret Manager copy unless external-LLM or EKM keys require it (${cite(['id-attaches-credential', 'am-3lo-vault', 'am-methods', 'am-2lo-when', 'am-3lo-when', 'am-3lo-frontend', 'am-3lo-consent'])}).`,
    `  - *Workload / BYO Fallback (Non-ADK / Cloud Run / GKE / BYO Vault)*: Non-ADK or non-Runtime workloads authenticate with a custom Cloud Run service account, GKE Workload Identity Federation, or external WIF (${cite(['alt-id-run-service-identity', 'alt-id-gke-wif', 'alt-id-wif-external'])}) to Secret Manager (${cite(['alt-sec-secret-manager'])}) or customer-engineered HashiCorp Vault with egress gateway allowlisting (${cite(['c-byo-hcv', 'gw-egress-default-deny'])}).`,
    '- **Grounding & Data Access Pattern**:',
    `  - Distinguish two-legged agent identity least-privilege IAM (BigQuery, Agent Search, AlloyDB) from user-delegated credentials and row-level security so the agent does not become a confused deputy across callers (${cite(['c-compliance-controls'])}).`,
    `  - *Search & RAG Grounding (${RAG_MODE_NAMES[inputs.ragMode]})*: Agent Search (formerly Vertex AI Search; 99.9% SLA, \`discoveryengine.googleapis.com\` GA for VPC Service Controls, \`global\`/\`us\`/\`eu\` locations, CMEK) enforces Preview Workforce Identity ACLs across Drive, BigQuery, Cloud Storage, and third-party sources (${cite(['rag-search-rename', 'rag-search-grounding', 'rag-search-acl', 'rag-search-locations', 'rag-search-cmek', 'rag-search-vpcsc', 'rag-search-sla'])}); Vertex AI RAG Engine runs on \`RagManagedDb\` Spanner by default (KNN/ANN; allowlist needed in \`us-central1\`, \`us-east1\`, \`us-east4\`, \`europe-west1\`; CMEK immutable at corpus creation; excludes Data Residency and Access Transparency) (${cite(['rag-overview', 'rag-regions-allowlist', 'rag-security-controls', 'rag-cmek-limitations', 'rag-vector-db-choices', 'rag-manageddb-spanner'])}); Grounding with Google Search targets public web knowledge only (${cite(['rag-search-google-grounding'])}); and BYO Vector stores (AlloyDB ScaNN/pgvector, Cloud SQL pgvector, Cloud Spanner ANN) combine SQL joins with embeddings (${cite(['rag-byo-alloydb-pgvector', 'rag-byo-alloydb-scann', 'rag-byo-cloudsql-pgvector', 'rag-byo-spanner-vector'])}). Memory Bank evolves context per user over time, whereas RAG indexes static document corpora (${cite(['mem-vs-rag'])}).`,
    `  - Google Cloud remote MCP servers live only in the \`global\` Agent Registry location and support IAM plus inline Model Armor Floor Settings (${cite(['mcp-google-remote', 'reg-google-mcp-global', 'arm-floor-inline'])}).`,
    `  - Google non-Cloud remote MCP servers do not use \`roles/mcp.toolUser\` and cannot be controlled with IAM policies (${cite(['mcp-google-vs-cloud-role-gotcha'])}).`,
    `  - *Cloud Run MCP Server Auth (IAP vs Native IAM)*: IAP-protected Cloud Run MCP servers use \`roles/iap.httpsResourceAccessor\` plus \`roles/run.invoker\` for the IAP service agent (${cite(['iam-iap-mcp-user', 'iam-iap-run-invoker', 'reg-cmd-cloud-run-mcp-flag'])}); for native Cloud Run IAM without IAP where a SPIFFE principal needs an OIDC audience token, use Service Account Impersonation (\`roles/iam.serviceAccountTokenCreator\`) with \`X-Serverless-Authorization\` (${cite(['c-cloudrun-mcp-sa-impersonation'])}).`,
    '',
    '### 3. FinOps & Token Governance',
    `- **Model Capacity & Marketplace Posture (${MODEL_MODE_NAMES[inputs.modelMode]})**: ${inputs.modelMode === 'gemini-pt' ? 'Provisioned Throughput reserves fixed-term model capacity across a single region or `us`/`eu` multi-region commitment (' + cite(['mod-pt-overview', 'mod-pt-when', 'mod-pt-multiregion', 'c-model-pt-guidance']) + ').' : inputs.modelMode === 'model-garden-3p' ? 'Model Garden serverless partner APIs such as Anthropic Claude require per-project Marketplace entitlements and optional Model Garden org-policy allowlisting (' + cite(['mod-claude-maas', 'mod-claude-entitlement', 'mod-garden-org-policy']) + ').' : 'Pay-as-you-go endpoints can migrate critical high-volume paths to Provisioned Throughput commitments (' + cite(['mod-pt-overview', 'mod-pt-when', 'c-model-pt-guidance']) + ').'}`,
    `- **Active Token Spend Posture**: ${hasApigeeQuota ? 'Apigee `LLMTokenQuota` is in the selected path to enforce input/output token limits (' : 'Native Agent Gateway token management policies are listed as coming soon (for GKE and Cloud Run only), so this path has no native gateway token budget today ('}${cite(['tok-coming-soon', 'tok-runtimes', 'alt-gw-apigee-token-quota'])}).`,
    `- **Quotas & Layers**: Combine Apigee \`LLMTokenQuota\`, app-level turn/tool caps, Cloud Billing budgets, and quota planning for Runtime (default 90 query/streamQuery requests per minute) and Model Armor (600/min gateway extension callouts; 1,200/min direct API) (${cite(['rt-quota-query', 'arm-quota-extproc', 'arm-quota-api', 'c-finops-controls'])}).`,
  ];
  if (inputs.callers === 'jobs') {
    lines.push(
      `- **Batch / Autonomous Scheduling**: Use the GA deferred scheduling tier and keep \`run_config\` inside \`input.run_config\` on Agent Runtime so jobs do not silently execute on standard pricing (${cite(['sch-ga', 'sch-cmd-run-config', 'sch-runtime-placement-gotcha'])}).`,
    );
  }
  lines.push(
    '',
    '### 4. SDLC, CI/CD & IaC Coverage',
    `- **Revisions & Promotion**: Revisions and traffic splitting on Agent Runtime are Preview (up to 950 revisions per agent); changing a gateway binding requires REST with 100% traffic on the latest revision (${cite(['rt-rev-preview', 'rt-rev-limits', 'gw-binding-rest-only'])}). Deleting and redeploying assigns a new identity principal (${cite(['id-redeploy-new-principal'])}). Start egress access policies in dry-run mode and gate promotion on CI/CD offline evaluation runs (${cite(['dry-recommended-first', 'c-sdlc-gates', 'c-eval-ci-gate'])}).`,
    `- **Agents CLI & Agent Garden**: Use the unified Agents CLI (\`agents-cli deploy --agent-identity\` targeting Agent Runtime, Cloud Run, or GKE from \`pyproject.toml\`) across scaffold, evaluate, deploy, observe, and publish (\`agents-cli publish gemini\`), running \`agents-cli infra single-project --apply\` before the first deploy when Terraform manages analytics resources (${cite(['rt-agents-cli', 'rt-agents-cli-target', 'id-cmd-agents-cli', 'cli-terraform-order-gotcha', 'cli-cmd-infra', 'cli-cmd-publish'])}); Agent Garden (Preview) offers prebuilt sample agents deployable via Agents CLI or Application Design Center (${cite(['gd-purpose', 'gd-status', 'gd-three-options'])}).`,
    '',
    '| Active Setup Step | Documented GEAP Terraform Resource(s) | Automation Mode in Reviewed Docs |',
    '|---|---|---|',
  );
  for (const step of steps) {
    const tf = step.terraform.length > 0 ? step.terraform.map((name) => `\`${name}\``).join(', ') : 'None in reviewed GEAP docs';
    const mode = step.terraform.length > 0 ? 'Terraform + CLI/REST' : 'CLI / REST / SDK';
    lines.push(`| ${cleanCell(step.title)} | ${tf} | ${mode} |`);
  }
  lines.push(
    '',
    '### 5. Operational Resilience, HITL & Incident Response',
    `- **Containment Without Data Loss**: New egress deny rules do not sever already-open streaming connections (${cite(['gw-no-kill-streams'])}), and changing a gateway binding permanently archives earlier revisions (${cite(['gw-binding-archives-revisions', 'gw-binding-needs-latest', 'rt-rev-archive-final'])}). Deleting the Runtime is an immediate kill-switch that also wipes Sessions and Memory Bank (${cite(['rt-delete-kill-switch', 'ses-delete-cascade'])}), while Security Command Center Agent Engine Threat Detection is unavailable behind a gateway (${cite(['gw-no-threat-detection'])}). Pair continuous online evaluation monitors with Cloud Monitoring quality alerts (${cite(['eval-online-what', 'eval-alerts-source'])}), and alert on 403/498 egress blocks, Model Armor spikes, and quota saturation (${cite(['c-day2-ops'])}).`,
    `- **Human-in-the-Loop (HITL) for Write Actions**: Semantic Governance uses a probabilistic LLM judge that can make mistakes (${cite(['gov-can-be-wrong'])}). ${inputs.actions === 'write' ? 'Because this agent performs external write actions, enforce' : 'For any irreversible write action, enforce'} deterministic HITL confirmation in tool or application code (${cite(['c-hitl-write'])}).`,
    '',
    '### 6. Portability, BYO IdP & Multi-Cloud SIEM Governance',
    `- **Identity & SIEM Federation (${IDP_STACK_NAMES[inputs.idpStack]}; ${SIEM_STACK_NAMES[inputs.siemStack]})**: Workforce Identity Federation federates Okta, Microsoft Entra ID, and AD FS human SSO (1,000 requests/min/org quota), while Workload Identity Federation authenticates automated workloads without static keys (${cite(['byo-idp-workforce', 'byo-idp-workforce-vs-workload', 'alt-id-wif-external'])}). Export logs via Cloud Logging Log Router -> Pub/Sub -> Dataflow to Splunk HEC or Datadog (or Google SecOps) while forwarding traces from a vendor-neutral OpenTelemetry Collector so Cloud Trace continues feeding Vertex AI Agent Evaluation (${cite(['byo-siem-log-router', 'byo-siem-splunk', 'byo-siem-datadog', 'byo-obs-otel-collector', 'eval-online-needs-trace', 'eval-telemetry-required'])}).`,
    `- **Open Standards vs Managed Control Plane**: Keep protocols portable with MCP, A2A, OpenTelemetry (\`https://telemetry.googleapis.com\`), OCI containers, and external Workload Identity Federation (${cite(['alt-obs-otlp-endpoint', 'alt-id-wif-external'])}), alongside manual Agent Registry registration for external runtimes (${cite(['reg-manual-when'])}) and Apigee/ALB edge routing (${cite(['alt-gw-apigee-frontend-or-alb'])}). Agent Runtime, Auth Manager, and Semantic Governance remain Google Cloud specific (${cite(['c-portability'])}).`,
  );
  return lines;
}

/**
 * Downloadable Architecture Brief (.md) (SPEC-v2 §6.2 & BUILD-PLAN-v2 §3).
 * @param {Evaluation} evaluation
 * @param {{ skipDone: boolean, url: string }} options
 * @returns {string}
 */
function buildBrief(evaluation, options) {
  const { inputs, pillars, resilience, steps, checks } = evaluation;
  const order = evaluation.pillarOrder ?? PILLAR_IDS;
  const recCount = order.filter((id) => pillars[id].verdict === 'recommended').length;
  const defCount = order.length - recCount;
  const { cite, renderReferences } = createCitations();
  const haModeBasis =
    resilience.haMode === 'native'
      ? 'Out-of-the-box GCP multi-region'
      : resilience.haMode === 'customer-engineered'
        ? 'Customer-engineered compensating pattern'
        : 'Single-region deployment';

  const lines = [
    `# ${APP_NAME}: Architecture Brief`,
    '',
    '## Executive Summary',
    '',
    sentenceText(inputs),
    '',
    `- **Profile**: ${FRAMEWORK_NAMES[inputs.framework]} on ${hostShort(inputs.host)} (${resilience.criticalityLabel})`,
    `- **Model, Memory & Eval**: ${MODEL_MODE_NAMES[inputs.modelMode]} | ${MEMORY_MODE_NAMES[inputs.memoryMode]} | ${EVAL_MODE_NAMES[inputs.evalMode]}`,
    `- **Search & RAG Grounding**: ${RAG_MODE_NAMES[inputs.ragMode]}`,
    `- **Encryption & BYO Stack**: ${ENCRYPTION_NAMES[inputs.encryption]} | ${SECRETS_STACK_NAMES[inputs.secretsStack]} | ${IDP_STACK_NAMES[inputs.idpStack]} | ${SIEM_STACK_NAMES[inputs.siemStack]}`,
    `- **Regions**: Primary \`${resilience.primaryRegion}\`${resilience.secondaryRegion ? `, Secondary \`${resilience.secondaryRegion}\`` : ''}`,
    `- **Verdict Summary**: ${recCount} recommended pillars, ${defCount} deferred pillars`,
    `- **Share URL**: <${options.url}>`,
    `- **Documentation Baseline**: ${CHECKED_LINE}`,
    '',
    '## Blueprint RPO/RTO vs Verified Google Cloud SLAs',
    '',
    '| Dimension | Value | Status / Basis |',
    '|---|---|---|',
    `| Criticality Tier | ${cleanCell(resilience.criticalityLabel)} | Input selection |`,
    `| Topology | ${cleanCell(resilience.topologyLabel)} | ${resilience.multiRegionActive ? 'Multi-region active' : 'Single-region'} |`,
    `| HA / DR Mode | ${cleanCell(resilience.haLabel)} | ${haModeBasis} |`,
    `| Blueprint RPO Target | ${cleanCell(resilience.rpoTarget)} | ${cleanCell(resilience.blueprintNote)} |`,
    `| Blueprint RTO Target | ${cleanCell(resilience.rtoTarget)} | ${cleanCell(resilience.blueprintNote)} |`,
    `| Verified GCP SLA | ${cleanCell(resilience.verifiedSla)} | Verified Google Cloud SLA documentation |`,
  ];
  if (resilience.drGapNote) {
    lines.push(`| DR / Failover Gap | ${cleanCell(resilience.drGapNote)} | Verified documentation boundary |`);
  }

  if (resilience.haMode === 'customer-engineered' && resilience.compensatingPattern) {
    lines.push(
      '',
      '## Compensating HA/DR Pattern',
      '',
      `- **Out-of-the-Box Boundary**: Agent Runtime, Sessions, Memory Bank, and Agent Gateway have no documented cross-region active-active failover, RPO/RTO SLA, or cross-region backup/restore APIs (${cite(['ha-rt-multiregion-endpoints', 'c-rt-no-dr-docs'])}), and Agent Gateway is regional (${cite(['gw-one-gateway-per-project-region', 'gw-same-region'])}).`,
      `- **Customer-Engineered Pattern**: ${resilience.compensatingPattern}`,
      `- **Dual-Region Identity & Policy Failover**: Grant IAM to the project-wide agent \`principalSet://\`, bind global IAM Unified Access Policies to both regional gateways (${cite(['id-principalset', 'uap-cmd-create', 'uap-bind-gateway'])}), front both regions with Apigee (2+ regions) or a multi-region Cloud Run facade behind Global External ALB (${cite(['ha-apigee-sla', 'ha-lb-sla', 'ha-run-multiregion-purpose'])}), and externalize session state so Runtime teardown does not lose continuity (${cite(['ses-delete-cascade', 'c-rt-no-dr-docs'])}).`,
    );
    if (inputs.callers === 'ge') {
      lines.push(
        `- **Gemini Enterprise Front-End SLA**: 99.5% Stream Assist and 99.9% Search SLA (${cite(['ha-ge-sla'])}).`,
      );
    }
  }

  lines.push(
    '',
    `## Architectural Pillars (${order.length} Pillars and Ranked Alternatives)`,
    '',
    '| Pillar | Verdict | #1 Best Fit | #2 Runner-Up | #3 Fallback | Sources |',
    '|---|---|---|---|---|---|',
  );
  for (const id of order) {
    const rec = pillars[id];
    const opt1 = rec.options.find((o) => o.rank === 1) ?? rec.options[0];
    const opt2 = rec.options.find((o) => o.rank === 2) ?? rec.options[1];
    const opt3 = rec.options.find((o) => o.rank === 3) ?? rec.options[2];
    const verdict = rec.verdict === 'recommended' ? `Recommended: ${rec.selectedOption.name}` : `Defer until ${rec.deferTrigger}`;
    const srcs = cite(rec.sources);
    lines.push(
      `| ${cleanCell(rec.title)} | ${cleanCell(verdict)} | ${cleanCell(formatOption(opt1))} | ${cleanCell(formatOption(opt2))} | ${cleanCell(formatOption(opt3))} | ${srcs} |`,
    );
  }

  lines.push('', '### Why / When / When Not by Pillar', '');
  for (const id of order) {
    const rec = pillars[id];
    const opt = rec.selectedOption;
    lines.push(`#### ${rec.title}: ${opt.name}`);
    lines.push(`- **Verdict**: ${rec.verdict === 'recommended' ? `Recommended (${opt.name})` : `Defer until ${rec.deferTrigger}`}`);
    lines.push(`- **SLA**: ${opt.sla}`);
    lines.push(`- **What it provides**: ${rec.guide.provides}`);
    lines.push(`- **When to use it**: ${rec.guide.whenToUse}`);
    lines.push(`- **When NOT to use it**: ${rec.guide.whenNotToUse}`);
    lines.push(`- **Sources**: ${cite([...rec.sources, ...rec.guide.sources])}`);
    lines.push('');
  }

  lines.push(...buildOperatingModel(evaluation, cite));

  lines.push('', '## Active Checks', '');
  if (checks.length === 0) {
    lines.push('No active problems, warnings, or notes.');
  } else {
    for (const check of checks) {
      const tag = check.level.toUpperCase();
      const srcs = cite(check.sources);
      lines.push(`- **[${tag}] ${check.title.replace(/[.:]$/, '')}**: ${check.text.replace(/\s*\n\s*/g, ' ')} (${srcs})`);
    }
  }

  const shown = options.skipDone ? steps.filter((step) => !step.done) : steps;
  const left = options.skipDone ? steps.filter((step) => step.done) : [];
  lines.push('', `## Setup Steps (${shown.length})`, '');
  shown.forEach((step, index) => {
    const scope = step.scope === 'project' ? 'once for the project' : 'for this agent';
    lines.push(`${index + 1}. [${step.done ? 'x' : ' '}] **${step.title}** (${scope}${step.done ? ', already set up' : ''})`);
    lines.push(`   ${step.why}`);
    const urls = [...new Set(step.commands.map((command) => command.url))];
    for (const url of urls) lines.push(`   Source: <${url}>`);
    if (step.terraform.length > 0) lines.push(`   Terraform: ${step.terraform.map((name) => `\`${name}\``).join(', ')}`);
  });
  if (left.length > 0) {
    lines.push('', 'Left out, already set up:', '', ...left.map((step) => `- [x] ${step.title}`));
  }

  lines.push('', ...renderReferences(), '', `Plan: <${options.url}>`, '', CHECKED_LINE, '');
  return lines.join('\n');
}

/**
 * The four exports of the commands dialog and Download menu.
 * @param {Evaluation} evaluation
 * @param {{ skipDone: boolean, url: string }} options
 * @returns {Export[]}
 */
export function buildExports(evaluation, options) {
  const deploy = buildDeploy(evaluation, options);
  return [
    { id: 'script', label: 'Script', language: 'bash', code: buildScript(evaluation, options) },
    { id: 'deploy', label: 'Deploy snippet', language: deploy.language, code: deploy.code },
    { id: 'checklist', label: 'Checklist', language: 'markdown', code: buildChecklist(evaluation, options) },
    { id: 'brief', label: 'Architecture Brief', language: 'markdown', code: buildBrief(evaluation, options) },
  ];
}
