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
 * @typedef {import('./types.js').ComponentId} ComponentId
 * @typedef {import('./types.js').LocationScopeKind} LocationScopeKind
 * @typedef {import('./types.js').ResilienceBasis} ResilienceBasis
 * @typedef {import('./types.js').ComponentScope} ComponentScope
 */
import {
  AUTHZ_MODEL_NAMES,
  COMPONENT_IDS,
  COMPONENT_INFO,
  ENCRYPTION_NAMES,
  EVAL_MODE_NAMES,
  EVAL_STACK_NAMES,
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

const BRAND_NAME = 'Gemini Agent Blueprints';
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
  const effProject = inputs.project || 'your-project-id';
  const effAgent = inputs.agent || 'your-agent-name';
  const body = [
    `PROJECT=${shellQuoted(effProject)}`,
    `REGION=${shellQuoted(inputs.region)}`,
    `AGENT=${shellQuoted(effAgent)}`,
    '',
    ...printed.map((step, index) => `${scriptStep(step, index, printed.length)}\n`),
  ].join('\n');

  const placeholders = placeholdersIn(body);
  const head = ['#!/usr/bin/env bash', `# ${BRAND_NAME}: setup script`, `# ${CHECKED_LINE}`, `# Plan: ${options.url}`, `# ${READ_LINE}`, '#'];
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
    `# ${BRAND_NAME}: deploy snippet`,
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

/** @typedef {import('./types.js').PillarRecommendation} PillarRecommendation */
/** @typedef {import('./types.js').Inputs} Inputs */

/** Maps raw `memoryMode` input to its default pillar option ID so auto-promotions can be surfaced cleanly. */
const RAW_MEMORY_OPTION_ID = /** @type {const} */ ({
  stateless: 'mem-stateless',
  sessions: 'mem-sessions',
  'memory-bank': 'mem-memory-bank',
  'external-dr': 'mem-external-spanner',
});

/**
 * Formats a deferred pillar trigger without doubling an existing "Defer..." prefix.
 * @param {string | undefined} trigger
 * @returns {string}
 */
function deferTriggerText(trigger) {
  const raw = (trigger ?? '').trim();
  if (!raw) return 'Defer until required';
  return /^defer\b/i.test(raw) ? raw : `Defer until ${raw}`;
}

/**
 * Status phrase for one pillar, distinguishing blocked (unavailable) selections from recommended ones.
 * @param {PillarRecommendation} rec
 * @returns {string}
 */
function pillarStatusText(rec) {
  if (rec.verdict === 'defer') return deferTriggerText(rec.deferTrigger);
  if (!rec.selectedOption.available) return `Blocked (Conflict): ${rec.selectedOption.name}`;
  return `Recommended: ${rec.selectedOption.name}`;
}

/**
 * Resolved Memory summary that matches Section 2 and calls out any engine auto-promotion.
 * @param {Inputs} inputs
 * @param {PillarRecommendation} memRec
 * @returns {string}
 */
function resolvedMemorySummary(inputs, memRec) {
  const opt = memRec.selectedOption;
  if (memRec.verdict === 'defer') return `Deferred (${MEMORY_MODE_NAMES[inputs.memoryMode]})`;
  if (!opt.available) return `Blocked (Conflict): ${opt.name} (${opt.unavailableReason || 'conflict'})`;
  if (opt.id !== RAW_MEMORY_OPTION_ID[inputs.memoryMode]) {
    return `${opt.name} (auto-promoted from requested ${MEMORY_MODE_NAMES[inputs.memoryMode]})`;
  }
  return opt.name;
}

/**
 * Resolved Model summary matching Section 2.
 * @param {PillarRecommendation} modelRec
 * @returns {string}
 */
function resolvedModelSummary(modelRec) {
  const opt = modelRec.selectedOption;
  if (!opt.available) {
    const alt = modelRec.options.find((o) => o.available && o.id !== opt.id);
    const altNote = alt ? `; alternative: ${alt.name}` : '';
    return `Blocked (Conflict): ${opt.name} (${opt.unavailableReason || 'conflict'}${altNote})`;
  }
  return opt.name;
}

/**
 * Resolved Eval summary matching Section 2.
 * @param {Inputs} inputs
 * @param {PillarRecommendation} evalRec
 * @returns {string}
 */
function resolvedEvalSummary(inputs, evalRec) {
  const opt = evalRec.selectedOption;
  if (evalRec.verdict === 'defer') return `Deferred (${EVAL_MODE_NAMES[inputs.evalMode]}; ${EVAL_STACK_NAMES[inputs.evalStack]})`;
  if (!opt.available) return `Blocked (Conflict): ${opt.name}`;
  return `${opt.name} (${EVAL_MODE_NAMES[inputs.evalMode]})`;
}

/**
 * Resolved Secrets summary matching Section 2.
 * @param {Inputs} inputs
 * @param {PillarRecommendation} secRec
 * @returns {string}
 */
function resolvedSecretsSummary(inputs, secRec) {
  const opt = secRec.selectedOption;
  if (secRec.verdict === 'defer') return `Deferred (${SECRETS_STACK_NAMES[inputs.secretsStack]})`;
  if (!opt.available) return `Blocked (Conflict): ${opt.name}`;
  if (inputs.secretsStack === 'hashicorp-vault' && opt.id !== 'sec-hashicorp-vault') {
    return `${opt.name} (overrides requested ${SECRETS_STACK_NAMES[inputs.secretsStack]})`;
  }
  return opt.name;
}

/** Regional project-scoped setup steps that must repeat per region when multi-region failover is active. */
const REGIONAL_PROJECT_STEPS = new Set([
  'network',
  'armor-template',
  'gateway-out',
  'gateway-in',
  'armor-attach',
  'auth-provider',
  'secret-manager',
  'kms-ekm-key',
  'apigee-gateway',
  'swp-egress',
  'gke-ha-ingress',
  'direct-armor',
  'governance-engine',
  'enforce',
]);

/**
 * Human-readable scope label avoiding misleading "once for the project" phrasing on regional multi-region steps.
 * @param {Step} step
 * @param {import('./types.js').ResilienceProfile} resilience
 * @returns {string}
 */
function stepScopeLabel(step, resilience) {
  const dualRegionText = `per region (${resilience.primaryRegion} and ${resilience.secondaryRegion ?? 'standby'})`;
  const isDualRegionRepeating = step.title.includes('repeat in both');
  if (step.locationScope === 'once') {
    return step.scope !== 'project' ? 'for this agent (run once)' : 'once for the project';
  }
  if (step.locationScope === 'per-region') {
    return step.scope !== 'project' ? `for this agent, ${dualRegionText}` : dualRegionText;
  }
  if (step.scope !== 'project') {
    return isDualRegionRepeating ? `for this agent, ${dualRegionText}` : 'for this agent';
  }
  if (isDualRegionRepeating || (resilience.multiRegionActive && REGIONAL_PROJECT_STEPS.has(String(step.id)))) {
    return dualRegionText;
  }
  return 'once for the project';
}

/**
 * Accurate Section 4 Terraform / CLI coverage for an active setup step.
 * Distinguishes standard `hashicorp/google` GA Terraform resources from GEAP surfaces that use CLI/REST.
 * @param {Step} step
 * @param {Evaluation} evaluation
 * @returns {{ resources: string, mode: string }}
 */
export function terraformCoverage(step, evaluation) {
  const { inputs, pillars, plan } = evaluation;
  const gwId = pillars.gateway?.selectedOption?.id ?? '';
  const memOptId = pillars.memory?.selectedOption?.id ?? '';
  const hasApigee = Boolean(plan.apigeeInPath || plan.apigeeExtProc || plan.apigeeEdgeAtIngress);
  if (step.terraform.length > 0) {
    return {
      resources: step.terraform.map((name) => `\`${name}\``).join(', '),
      mode: 'Terraform + CLI/REST',
    };
  }
  /** @type {string[]} */
  let stdResources = [];
  let mode = 'Terraform (hashicorp/google) + gcloud';
  switch (String(step.id)) {
    case 'apis':
      stdResources = ['google_project_service'];
      break;
    case 'roles':
    case 'agent-roles':
    case 'grant-data':
      stdResources = ['google_project_iam_member'];
      break;
    case 'armor-attach':
      if (plan.decisions.gatewayOut.included) {
        stdResources = ['google_project_iam_member'];
      }
      break;
    case 'vpcsc-perimeter':
      stdResources = ['google_access_context_manager_service_perimeter'];
      break;
    case 'kms-ekm-key':
      stdResources = inputs.encryption === 'ekm' ? ['google_kms_crypto_key', 'google_kms_ekm_connection'] : ['google_kms_crypto_key'];
      break;
    case 'secret-manager':
      stdResources = ['google_secret_manager_secret'];
      break;
    case 'memory-sessions':
      if (memOptId === 'mem-external-spanner') {
        return {
          resources: '`google_spanner_instance` or `google_firestore_database`',
          mode: 'Terraform (hashicorp/google) + gcloud',
        };
      }
      break;
    case 'alb-armor-ingress':
      stdResources = ['google_compute_security_policy', 'google_compute_global_forwarding_rule'];
      break;
    case 'swp-egress':
      stdResources = [
        'google_network_services_gateway',
        'google_network_security_gateway_security_policy',
        'google_network_security_gateway_security_policy_rule',
      ];
      break;
    case 'apigee-gateway':
      stdResources = plan.apigeeExtProc
        ? [
            'google_apigee_instance',
            'google_network_services_authz_extension',
            'google_network_security_authz_policy',
            'google_compute_forwarding_rule',
            'google_dns_managed_zone',
          ]
        : ['google_apigee_instance'];
      if (plan.apigeeInPath && !plan.apigeeExtProc) {
        mode = 'Terraform (hashicorp/google) + Apigee REST/CLI';
      }
      break;
    case 'cloudrun-deploy':
      stdResources = ['google_cloud_run_v2_service'];
      break;
    case 'gke-ha-ingress':
      stdResources = ['google_container_cluster'];
      mode = 'Terraform (hashicorp/google) + kubectl';
      break;
    case 'deploy':
      if (inputs.host === 'gke') {
        stdResources = ['google_container_cluster'];
        mode = 'Terraform (hashicorp/google) + kubectl';
      }
      break;
    case 'byo-siem-export':
      stdResources = ['google_logging_project_sink', 'google_pubsub_topic'];
      mode = 'Terraform (hashicorp/google) + Dataflow';
      break;
    case 'wif-external':
      stdResources = ['google_iam_workload_identity_pool', 'google_iam_workload_identity_pool_provider'];
      break;
    case 'byo-idp-federation':
      stdResources = ['google_iam_workforce_pool', 'google_iam_workforce_pool_provider'];
      break;
    case 'multiregion-failover': {
      const resources = [];
      if (inputs.host === 'cloudrun') {
        if (!hasApigee || gwId === 'gw-alb-armor-swp') {
          resources.push('google_compute_global_forwarding_rule');
        }
        resources.push('google_cloud_run_v2_service');
      } else if (inputs.host === 'gke') {
        resources.push('google_container_cluster');
        if (!hasApigee || gwId === 'gw-alb-armor-swp') {
          resources.push('google_compute_global_forwarding_rule');
        }
      } else if (gwId === 'gw-alb-armor-swp' || !hasApigee) {
        resources.push('google_compute_global_forwarding_rule');
      }
      if (hasApigee) {
        resources.push('google_apigee_instance');
      }
      if (memOptId === 'mem-external-spanner') {
        resources.push('google_spanner_instance');
      }
      stdResources = resources;
      mode = 'Terraform (hashicorp/google) + REST/CLI';
      break;
    }
    case 'network':
      if (inputs.privateDest || inputs.vpcsc || inputs.sandbox || plan.decisions.governance.included) {
        stdResources = ['google_compute_network', 'google_compute_subnetwork'];
        mode = 'Terraform (hashicorp/google) + REST/CLI';
      }
      break;
    case 'rag-grounding':
      if (inputs.ragMode === 'byo-vector') {
        stdResources = ['google_alloydb_cluster', 'google_spanner_instance'];
      }
      break;
    default:
      break;
  }
  if (stdResources.length > 0) {
    return {
      resources: stdResources.map((name) => `\`${name}\``).join(', '),
      mode,
    };
  }
  return {
    resources: 'gcloud / REST API (no GEAP-specific Terraform resource in reviewed docs)',
    mode: 'CLI / REST / SDK',
  };
}

/**
 * @param {Evaluation} evaluation
 * @param {{ skipDone: boolean, url: string }} options
 * @returns {string}
 */
function buildChecklist(evaluation, options) {
  const { inputs, pillars, resilience, steps } = evaluation;
  const order = evaluation.pillarOrder ?? PILLAR_IDS;
  const blockedCount = order.filter((id) => pillars[id].verdict === 'recommended' && !pillars[id].selectedOption.available).length;
  const recCount = order.filter((id) => pillars[id].verdict === 'recommended' && pillars[id].selectedOption.available).length;
  const defCount = order.length - recCount - blockedCount;
  const lines = [
    `# ${BRAND_NAME}: checklist`,
    '',
    sentenceText(inputs),
    '',
    `## Architectural Pillars: ${recCount} recommended${blockedCount > 0 ? `, ${blockedCount} blocked (conflict)` : ''}, ${defCount} deferred`,
    '',
    `- **Resilience & HA/DR**: ${pillars.resilience.selectedOption.available ? `${resilience.topologyLabel} (${pillars.resilience.selectedOption.name})` : `Blocked (Conflict): ${pillars.resilience.selectedOption.name}`}. Blueprint RPO ${resilience.rpoTarget}, RTO ${resilience.rtoTarget} (${resilience.blueprintNote}). Verified SLA: ${resilience.verifiedSla}.`,
    `- **Model, Memory & Eval**: ${resolvedModelSummary(pillars.model)}; ${resolvedMemorySummary(inputs, pillars.memory)}; ${resolvedEvalSummary(inputs, pillars.eval)}.`,
    `- **Search & RAG Grounding**: ${RAG_MODE_NAMES[inputs.ragMode]}.`,
    `- **Encryption & BYO Stack**: ${ENCRYPTION_NAMES[inputs.encryption]}; ${resolvedSecretsSummary(inputs, pillars.secrets)}; ${IDP_STACK_NAMES[inputs.idpStack]}; ${SIEM_STACK_NAMES[inputs.siemStack]}.`,
  ];
  for (const id of order) {
    const rec = pillars[id];
    const name = PILLAR_NAMES[id];
    const status = pillarStatusText(rec);
    lines.push(`- **${name.title}**: ${status}. ${rec.selectedOption.summary}`);
  }
  const shown = options.skipDone ? steps.filter((step) => !step.done) : steps;
  const left = options.skipDone ? steps.filter((step) => step.done) : [];
  lines.push('', `## Steps: ${shown.length}`, '');
  shown.forEach((step, index) => {
    const scope = stepScopeLabel(step, resilience);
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
 * Builds the dedicated 6-hop AuthN & AuthZ End-to-End Matrix for Section 2 of the Architecture Brief.
 * @param {Evaluation} evaluation
 * @param {(ids: SourceId[]) => string} cite
 * @returns {string[]}
 */
function buildAuthMatrix(evaluation, cite) {
  const { inputs, pillars, plan, resilience } = evaluation;
  const { decisions } = plan;
  const gwId = pillars.gateway?.selectedOption?.id ?? '';
  const idOptId = pillars.identity?.selectedOption?.id ?? '';
  const onRuntime = inputs.host === 'runtime';
  const usesAgentId = idOptId === 'id-agent-identity' || idOptId === 'id-agent-identity-secret';
  const usesAuthManager = decisions.auth.included;

  const inboundAuthNMech =
    inputs.idpStack === 'byo-idp'
      ? 'Workforce Identity Federation (Okta / Entra ID / AD FS, 1,000 req/min/org) + caller token'
      : inputs.callers === 'ge'
        ? 'Gemini Enterprise user sign-in'
        : inputs.callers === 'app'
          ? 'Customer app Identity Provider (IdP) / OIDC sign-in'
          : inputs.callers === 'agents'
            ? 'Calling agent SPIFFE / Workload Identity Federation token'
            : 'Cloud Scheduler / Cloud Run service account OIDC token';
  const inboundAuthNHow =
    inputs.idpStack === 'byo-idp'
      ? 'Create a Workforce pool and OIDC/SAML provider (`gcloud iam workforce-pools`), then verify caller JWT at ingress.'
      : inputs.callers === 'ge'
        ? 'Publish the agent to Gemini Enterprise (`agents-cli publish gemini`) so end-user sign-in terminates at Gemini Enterprise.'
        : inputs.callers === 'agents'
          ? 'Verify the upstream agent JWT or mTLS identity at the ingress gateway or compute endpoint.'
          : inputs.callers === 'jobs'
            ? 'Bind invoker IAM (`roles/aiplatform.user` or `roles/run.invoker`) to the Cloud Scheduler caller service account.'
            : 'Validate end-user OIDC/JWT tokens at your app frontend or ingress facade before forwarding requests.';
  /** @type {SourceId[]} */
  const inboundAuthNCites =
    inputs.idpStack === 'byo-idp'
      ? ['cust-signs-in', 'byo-idp-workforce', 'byo-idp-workforce-vs-workload']
      : inputs.callers === 'ge'
        ? ['cust-signs-in', 'ge-adk-purpose']
        : ['cust-signs-in'];

  const inboundAuthZMech =
    decisions.gatewayIn.included
      ? 'Agent Gateway ingress (content-screening policy: CONTENT_AUTHZ, max 1)'
      : plan.apigeeEdgeAtIngress
        ? 'Apigee ingress proxy auth + API product access rules'
        : gwId === 'gw-alb-armor-swp'
          ? 'Global External ALB + Cloud Armor WAF / IAP'
          : inputs.callers === 'ge' && onRuntime
            ? 'Gemini Enterprise app ACLs (direct Runtime invoke; ingress gateway bypassed)'
            : 'Compute-layer IAM invoker policy';
  const inboundAuthZHow =
    decisions.gatewayIn.included
      ? 'Attach at most one content-screening policy (`CONTENT_AUTHZ`) on Agent Gateway ingress (cannot stack Model Armor and Semantic Governance on ingress).'
      : plan.apigeeEdgeAtIngress
        ? 'Enforce OAuth/API key verification, Cloud Armor WAF, and quota policies in the Apigee API proxy.'
        : gwId === 'gw-alb-armor-swp'
          ? 'Attach Cloud Armor `google_compute_security_policy` and optionally IAP (`roles/iap.httpsResourceAccessor`) on ALB.'
          : inputs.callers === 'ge' && onRuntime
            ? 'Manage end-user entitlement in Gemini Enterprise and verify Runtime invoker permissions.'
            : 'Restrict `roles/aiplatform.user` or `roles/run.invoker` to trusted caller principals.';
  /** @type {SourceId[]} */
  const inboundAuthZCites =
    decisions.gatewayIn.included
      ? ['az-ingress-one-policy', 'az-ingress-ma-or-sgp']
      : plan.apigeeEdgeAtIngress || gwId === 'gw-alb-armor-swp'
        ? ['alt-gw-apigee-frontend-or-alb', 'alt-gw-cloud-armor']
        : ['c-ge-ingress', 'c-defer-tier3'];

  const workloadAuthNMech = usesAgentId
    ? onRuntime
      ? 'Agent Identity 24h X.509 SPIFFE (`principal://...`)'
      : inputs.host === 'cloudrun'
        ? 'Cloud Run Agent Identity (`--identity-type=agent-identity`)'
        : inputs.host === 'gke'
          ? 'GKE Agent Identity Pod annotation'
          : 'Cross-cloud Agent Identity via WIF (Limited Preview)'
    : idOptId === 'id-gke-wif'
      ? 'GKE Workload Identity Federation (Kubernetes SA -> IAM)'
      : idOptId === 'id-external-wif'
        ? 'External Workload Identity Federation (OIDC/SAML pool)'
        : idOptId === 'id-custom-sa-secret' || idOptId === 'id-custom-sa'
          ? 'Dedicated Cloud Run / GCP Service Account'
          : 'Default project service account (defer gap flagged)';
  const workloadAuthNHow = usesAgentId
    ? onRuntime
      ? 'Deploy with `identity_type = "AGENT_IDENTITY"` and bind IAM to `principal://...` (never raw `spiffe://...`).'
      : inputs.host === 'cloudrun'
        ? 'Deploy Cloud Run with `--functional-type=agent --identity-type=agent-identity`.'
        : inputs.host === 'gke'
          ? 'Annotate the Kubernetes ServiceAccount/Pod with `iam.gke.io/spiffe-identity-type: agent-identity`.'
          : 'Issue cross-cloud Agent Identity tokens via WIF (Limited Preview).'
    : idOptId === 'id-gke-wif'
      ? 'Annotate the Kubernetes ServiceAccount with `iam.gke.io/gcp-service-account` on the GKE cluster.'
      : idOptId === 'id-external-wif'
        ? 'Create a `google_iam_workload_identity_pool_provider` and exchange external OIDC tokens via STS.'
        : idOptId === 'id-custom-sa-secret' || idOptId === 'id-custom-sa'
          ? 'Pass `--service-account=<agent-sa>@<project>.iam.gserviceaccount.com` on deploy instead of using the default Compute SA.'
          : 'Avoid shared default project SAs beyond Tier 3 prototypes.';
  /** @type {SourceId[]} */
  const workloadAuthNCites = usesAgentId
    ? onRuntime
      ? ['id-spiffe-id', 'id-principal-format', 'id-principal-not-spiffe']
      : inputs.host === 'cloudrun'
        ? ['id-hosts-list', 'id-cloud-run-flag']
        : inputs.host === 'gke'
          ? ['id-hosts-list', 'id-gke-annotation']
          : ['id-cross-cloud']
    : idOptId === 'id-gke-wif'
      ? ['alt-id-gke-wif']
      : idOptId === 'id-external-wif'
        ? ['alt-id-wif-external']
        : ['alt-id-run-service-identity', 'alt-id-run-avoid-default-sa'];

  const apigeeInPath = Boolean(plan.apigeeInPath);
  const apigeeExtProc = Boolean(plan.apigeeExtProc);
  const baseOutboundAuthNMech =
    inputs.secretsStack === 'hashicorp-vault'
      ? 'Secretless SPIFFE/OIDC JWT or WIF auth to HashiCorp Vault'
      : inputs.creds === 'none'
        ? 'Secretless workload IAM / OIDC federation (zero stored keys)'
        : usesAuthManager
          ? `Brokered Auth Manager (${inputs.creds === 'user' ? '3LO user consent vault' : '2LO / API key vault'})`
          : 'Secret Manager secret access + app-managed OAuth/API keys';
  const outboundAuthNMech = apigeeInPath
    ? `${baseOutboundAuthNMech}; Apigee backend connection (OIDC ID token or credential mediation via TargetEndpoint)`
    : baseOutboundAuthNMech;
  const baseOutboundAuthNHow =
    inputs.secretsStack === 'hashicorp-vault'
      ? 'Configure Vault JWT/OIDC auth matching the workload identity `sub` claim (blueprint convention, not in GCP docs) and allowlist Vault on egress.'
      : inputs.creds === 'none'
        ? 'Authenticate directly with GCP IAM or OIDC federation using workload identity with no static API keys.'
        : usesAuthManager
          ? `Create Auth Manager AuthProvider and same-region Registry AuthBinding${inputs.creds === 'user' ? ', registering the 3LO callback URI and frontend consent flow' : ''}.`
          : `Store API keys or app secrets in Secret Manager and grant \`roles/secretmanager.secretAccessor\`${inputs.creds === 'user' ? ' (Secret Manager provides no automatic 3LO consent UI; your app handles user OAuth)' : ''}.`;
  const outboundAuthNHow = apigeeInPath
    ? `${baseOutboundAuthNHow} The agent signs in to Apigee with an API key or OAuth token (\`VerifyAPIKey\` / \`OAuthV2\`), while the Apigee backend connection (\`TargetEndpoint\`) mints a Google OAuth or OIDC service account token (\`<GoogleAccessToken>\` / \`<GoogleIDToken>\`); forwarding an end-user On-Behalf-Of assertion to backends is a blueprint convention (not in GCP docs).`
    : apigeeExtProc
      ? `${baseOutboundAuthNHow} The Apigee Extension Processor (out-of-band check, \`ext_proc\`) can verify credentials or adjust request headers (\`AssignMessage\`) without terminating the caller connection.`
      : baseOutboundAuthNHow;
  /** @type {SourceId[]} */
  const outboundAuthNCites = [
    ...(inputs.secretsStack === 'hashicorp-vault'
      ? /** @type {SourceId[]} */ (['id-oidc-external', 'c-byo-hcv'])
      : inputs.creds === 'none'
        ? /** @type {SourceId[]} */ (['id-oidc-external', 'id-three-identities'])
        : usesAuthManager
          ? /** @type {SourceId[]} */ (['am-2lo-when', ...(inputs.creds === 'user' ? /** @type {SourceId[]} */ (['am-3lo-when', 'am-3lo-frontend']) : []), 'reg-binding-auth'])
          : /** @type {SourceId[]} */ (['alt-sec-secret-manager'])),
    ...(apigeeInPath ? /** @type {SourceId[]} */ (['apigee-google-auth-target', ...(inputs.authzModel === 'user-obo' ? ['c-apigee-obo-passthrough'] : [])]) : []),
    ...(apigeeExtProc ? /** @type {SourceId[]} */ (['apigee-extproc-policies-supported']) : []),
  ];

  const egressAuthZMech = apigeeExtProc
    ? decisions.access.included
      ? 'Global IAM access policy (request check, REQUEST_AUTHZ) + Apigee Extension Processor (content check, CONTENT_AUTHZ, max 4 policies)'
      : 'Apigee Extension Processor (out-of-band check, no forwarding) + boundary egress'
    : apigeeInPath
      ? decisions.access.included
        ? 'Global IAM access policy (Apigee proxy host allowlist) -> Apigee tool payload inspection & API products'
        : 'Boundary allowlist -> Apigee tool payload inspection & API product quotas'
      : decisions.access.included
        ? 'Global IAM Unified Access Policy (UAP) bound to Agent Gateway (default-deny)'
        : gwId === 'gw-apigee-standalone'
          ? 'Apigee egress proxy + API product / quota rules'
          : gwId === 'gw-alb-armor-swp' || inputs.sandbox
            ? 'Secure Web Proxy URL/host allowlist policies'
            : 'Direct workload IAM + compute-level screening';
  const egressAuthZHow = apigeeExtProc
    ? 'Agent Gateway evaluates its access rule first (`REQUEST_AUTHZ`) and calls the Apigee Extension Processor (out-of-band content check for quotas, burst smoothing via `SpikeArrest`, and API keys, up to 4 policies) over a Private Service Connect attachment (`networkAttachment`) and private DNS before forwarding directly to backends.'
    : apigeeInPath
      ? decisions.access.included
        ? 'Allowlist the Apigee proxy hostname in the access policy (plus required Google API hosts; confirm in watch-only mode), then inspect tool payloads (`ParsePayload`), filter tool lists per API product (`payloadOperationGroup`), and enforce per-tool quotas.'
        : 'Route outbound tool and REST calls through the Apigee proxy so payload inspection (`ParsePayload`), key or OAuth checks (`VerifyAPIKey`/`OAuthV2`), product tool filtering (`payloadOperationGroup`), and quotas keep direct callers off backends.'
      : decisions.access.included
        ? 'Create global UAP, start egress in dry-run (`watch-only`), bind to regional gateway(s), and allowlist registered MCP/A2A targets plus every Google API host the agent calls; confirm in watch-only mode.'
        : gwId === 'gw-apigee-standalone'
          ? 'Route outbound MCP and REST calls through Apigee proxy rules with explicit target/host allowlists.'
          : gwId === 'gw-alb-armor-swp' || inputs.sandbox
            ? 'Attach Secure Web Proxy `GatewaySecurityPolicyRule` URL/host allowlists over PSC / Cloud NAT.'
            : 'Enforce least-privilege egress VPC firewall rules and direct Model Armor screening.';
  /** @type {SourceId[]} */
  const egressAuthZCites = apigeeExtProc
    ? [
        ...(decisions.access.included ? /** @type {SourceId[]} */ (['uap-what', 'gw-egress-default-deny']) : []),
        'gw-egress-max-4-policies',
        'alt-gw-apigee-extproc',
        'apigee-extproc-no-forward',
        'apigee-extproc-policies-supported',
      ]
    : apigeeInPath
      ? decisions.access.included
        ? ['uap-what', 'gw-egress-default-deny', 'uap-cmd-create', 'uap-bind-gateway', 'dry-recommended-first', 'apigee-mcp-discovery-proxy', 'apigee-mcp-product-filter']
        : ['alt-gw-apigee-when', 'apigee-mcp-discovery-proxy', 'apigee-mcp-product-filter']
      : decisions.access.included
        ? ['uap-what', 'gw-egress-default-deny', 'uap-cmd-create', 'uap-bind-gateway', 'dry-recommended-first']
        : gwId.startsWith('gw-apigee-')
          ? ['alt-gw-apigee-when', 'alt-gw-apigee-extproc']
          : ['sb-egress-via-psc', 'alt-arm-direct-sanitize-prompt'];

  const principalLabel = usesAgentId && onRuntime
    ? resilience.multiRegionActive
      ? '`principalSet://`'
      : '`principal://`'
    : inputs.host === 'cloudrun'
      ? '`serviceAccount:<agent-sa>@...`'
      : inputs.host === 'gke'
        ? 'GKE WIF `serviceAccount` / workload pool'
        : inputs.host === 'other'
          ? 'External WIF pool principal'
          : '`principal://`';

  let dataActionAuthZMech;
  let dataActionAuthZHow;
  /** @type {SourceId[]} */
  let dataActionAuthZCites;

  if (inputs.authzModel === 'user-obo') {
    if (inputs.ragMode === 'vertex-ai-search') {
      dataActionAuthZMech = 'User-delegated OBO (Google Identity / Workforce tokens + Agent Search ACLs [Preview])';
      dataActionAuthZHow =
        'Pass Google Identity (OAuth 2.0) or Workforce Identity Federation user tokens to Agent Search (Preview) data-source ACLs; bridging Auth Manager 3LO tokens end-to-end is a blueprint convention (not in GCP docs).';
      dataActionAuthZCites = ['id-three-identities', 'rag-search-acl', 'c-authz-obo-acl'];
    } else if (inputs.ragMode === 'rag-engine' || inputs.ragMode === 'byo-vector' || inputs.ragMode === 'byo-vector-external') {
      const vecName =
        inputs.ragMode === 'rag-engine'
          ? 'Vertex AI RAG Engine'
          : inputs.ragMode === 'byo-vector'
            ? 'BYO VPC Vector'
            : 'External Vector';
      dataActionAuthZMech = `User-delegated OBO (user token + ${vecName} Row-Level Security / metadata filters)`;
      dataActionAuthZHow =
        'Enforce per-user identity filters via SQL Row-Level Security (RLS) or vector metadata filters (blueprint convention, not in GCP docs); RAG Engine and external vector stores do not inherit Agent Search ACLs.';
      dataActionAuthZCites = ['id-three-identities', 'c-authz-obo-acl'];
    } else {
      dataActionAuthZMech = 'User-delegated OBO (consented user OAuth tokens for tool/API calls)';
      dataActionAuthZHow =
        'Propagate consented user OAuth tokens to downstream APIs/tools so calls run with caller privileges (blueprint convention, not in GCP docs).';
      dataActionAuthZCites = ['id-three-identities', 'c-authz-obo-acl'];
    }
  } else if (inputs.authzModel === 'hitl-policy') {
    dataActionAuthZMech = `Code HITL approval${decisions.governance.included ? ' + Semantic Governance (Preview)' : ''} + ${principalLabel} IAM`;
    dataActionAuthZHow = `Use ADK \`require_confirmation\` / \`ToolConfirmation\` (or equivalent interrupt gate) before external writes (mandatory write gate is a blueprint convention, not in GCP docs)${decisions.governance.included ? '; treat Semantic Governance LLM rules as defense-in-depth' : ''}.`;
    dataActionAuthZCites = ['id-three-identities', 'c-hitl-write', 'c-authz-hitl-code', ...(decisions.governance.included ? /** @type {SourceId[]} */ (['gov-can-be-wrong']) : [])];
  } else {
    const scopeCite = usesAgentId && onRuntime
      ? (resilience.multiRegionActive ? 'id-principalset' : 'id-principal-format')
      : inputs.host === 'cloudrun'
        ? 'alt-id-run-service-identity'
        : inputs.host === 'gke'
          ? 'alt-id-gke-wif'
          : 'alt-id-wif-external';
    dataActionAuthZMech = `Agent-level RBAC (${principalLabel} least-privilege IAM + SQL roles)`;
    dataActionAuthZHow = `Grant minimal \`roles/...\` on ${principalLabel} for BigQuery, Cloud Storage, and MCP tools${inputs.enableGovernance ? '; pair writes with Semantic Governance and deterministic HITL checks (blueprint convention, not in GCP docs)' : ''}.`;
    dataActionAuthZCites = ['id-three-identities', scopeCite, ...(decisions.governance.included ? /** @type {SourceId[]} */ (['gov-can-be-wrong', 'c-hitl-write']) : [])];
  }

  if (apigeeInPath) {
    if (inputs.authzModel === 'user-obo') {
      dataActionAuthZHow = `${dataActionAuthZHow} Through an in-path Apigee proxy, backends see Apigee's proxy service account unless Apigee validates and forwards the caller OAuth assertion (blueprint convention, not in GCP docs; supplying any cookie argument replaces the full Cookie header).`;
      dataActionAuthZCites = [...dataActionAuthZCites, 'c-apigee-obo-passthrough', 'apigee-mcp-cookie-gotcha'];
    } else {
      dataActionAuthZHow = `${dataActionAuthZHow} Tool and REST backends accept only Apigee and see Apigee's proxy service account (using a Google OIDC ID or OAuth access token, \`<GoogleIDToken>\` / \`<GoogleAccessToken>\`) rather than ${principalLabel} directly (backend isolation is a blueprint convention, not in GCP docs).`;
      dataActionAuthZCites = [...dataActionAuthZCites, 'apigee-google-auth-target', 'c-apigee-backend-only'];
    }
  } else if (apigeeExtProc) {
    dataActionAuthZHow = `${dataActionAuthZHow} Because the Apigee Extension Processor (out-of-band check) never forwards traffic, backends receive direct Agent Gateway connections under ${principalLabel} and caller tokens.`;
    dataActionAuthZCites = [...dataActionAuthZCites, 'apigee-extproc-no-forward'];
  }

  return [
    `#### AuthN & AuthZ End-to-End Matrix (${AUTHZ_MODEL_NAMES[inputs.authzModel]})`,
    '',
    '| Hop | Boundary | Exact Mechanism (Tailored to Plan) | How to Implement (Commands / Code Pattern) | Citations |',
    '|---|---|---|---|---|',
    `| **1. Inbound AuthN** | \`Caller -> Edge / Agent\` | ${cleanCell(inboundAuthNMech)} | ${cleanCell(inboundAuthNHow)} | ${cite(inboundAuthNCites)} |`,
    `| **2. Inbound AuthZ** | \`Caller -> Ingress\` | ${cleanCell(inboundAuthZMech)} | ${cleanCell(inboundAuthZHow)} | ${cite(inboundAuthZCites)} |`,
    `| **3. Workload AuthN** | \`Agent Identity\` | ${cleanCell(workloadAuthNMech)} | ${cleanCell(workloadAuthNHow)} | ${cite(workloadAuthNCites)} |`,
    `| **4. Outbound AuthN** | \`Agent -> Tools / Models\` | ${cleanCell(outboundAuthNMech)} | ${cleanCell(outboundAuthNHow)} | ${cite(outboundAuthNCites)} |`,
    `| **5. Tool / Egress AuthZ** | \`Agent -> Egress\` | ${cleanCell(egressAuthZMech)} | ${cleanCell(egressAuthZHow)} | ${cite(egressAuthZCites)} |`,
    `| **6. Data / RAG & Action AuthZ** | \`Tools, RAG & Writes\` | ${cleanCell(dataActionAuthZMech)} | ${cleanCell(dataActionAuthZHow)} | ${cite(dataActionAuthZCites)} |`,
    '',
  ];
}

/**
 * Tailored Enterprise Readiness & Operating Model section (SPEC-v2 / #127 / #128 / #133).
 * @param {Evaluation} evaluation
 * @param {(ids: SourceId[]) => string} cite
 * @returns {string[]}
 */
function buildOperatingModel(evaluation, cite) {
  const { inputs, pillars, plan, resilience, steps } = evaluation;
  const { decisions } = plan;
  const gwId = pillars.gateway?.selectedOption?.id ?? '';
  const guardId = pillars.guardrails?.selectedOption?.id ?? '';
  const memOpt = pillars.memory?.selectedOption;
  const memOptId = memOpt?.id ?? '';
  const memLabel = memOpt?.name ?? MEMORY_MODE_NAMES[inputs.memoryMode];
  const hasApigeeQuota =
    gwId === 'gw-apigee-extproc' || gwId === 'gw-apigee-standalone' || guardId === 'guard-apigee-armor';
  const onRuntime = inputs.host === 'runtime';
  const usesAuthManager = decisions.auth.included;
  const hasAnyDest = inputs.mcpServers > 0 || inputs.otherAgents > 0 || inputs.apis > 0 || inputs.googleData || inputs.ragMode !== 'none';

  const lines = [
    '',
    '## Enterprise Readiness & Operating Model',
    '',
    'Separates verified Google Cloud documentation links from non-documented Architecture Blueprint guidance.',
    '',
    '### 1. Landing Zone & Multi-Project Isolation',
    `- **Environment & Trust-Tier Spokes**: Isolate Dev, Staging, and Production runtimes into separate projects per trust tier, backed by a central governance hub project (blueprint convention, not in GCP docs; ${cite(['c-landing-zone'])}).`,
  ];
  if (decisions.gatewayIn.included || decisions.gatewayOut.included) {
    lines.push(
      `- **Gateway Project Scope**: On Agent Runtime, all agents in a project and region bind to the same egress and ingress gateways; cross-project gateway bindings work only for egress traffic (${cite(['gw-one-gateway-per-project-region', 'gw-cross-project-egress-only'])}).`,
    );
  }
  if (inputs.dataResidency || inputs.modelMode === 'gemini-global' || inputs.privateDest) {
    lines.push(
      `- **Data Residency & Network Perimeter**: ${inputs.modelMode === 'gemini-global' ? 'Gemini global endpoints improve availability but do not guarantee regional ML processing or data residency (' : 'Jurisdictional multi-region endpoints (`us`/`eu`) require Private Service Connect rather than Private Google Access (`eu` excludes the United Kingdom and Switzerland) ('}${cite(inputs.modelMode === 'gemini-global' ? ['mod-global-availability', 'mod-global-no-residency'] : ['mod-multiregion-residency', 'mod-multiregion-psc'])}).`,
    );
  }
  if (decisions.registry.included || decisions.access.included) {
    lines.push(
      `- **Registry & Organization Policy**: Cross-project Agent Registry management boundaries aggregate member projects (${cite(['reg-boundary-preview'])}); ensure \`constraints/iam.managed.disableAccessPolicyBindings\` is disabled before creating IAM Unified Access Policies (${cite(['uap-org-constraint'])}).`,
    );
  }
  if (onRuntime && (inputs.vpcsc || inputs.privateDest)) {
    lines.push(
      `- **Perimeter Capacity Ceiling**: ${inputs.vpcsc ? 'VPC Service Controls is active on Agent Runtime: `max_instances` is capped at 100 per resource (' : 'When VPC Service Controls or a Private Service Connect interface is enabled on Agent Runtime, `max_instances` is capped at 100 per resource ('}${cite(['rt-max-instances-vpcsc'])}).`,
    );
  }

  lines.push(
    '',
    '### 2. State, Data Governance, Encryption, Sandboxes & Compliance',
    ...buildAuthMatrix(evaluation, cite),
  );
  if (memOptId === 'mem-external-spanner') {
    const spannerScope = plan.scopes?.['spanner-dr'];
    const spannerDetail =
      spannerScope?.kind === 'multi-region' && spannerScope.spannerConfigs && spannerScope.firestoreConfig
        ? `Cloud Spanner (\`${spannerScope.spannerConfigs}\`, >=99.999% Multi-Region SLA) for transactional business state and ADK \`FirestoreSessionService\` (Firestore \`${spannerScope.firestoreConfig}\`, >=99.999% Multi-Region SLA) for session state`
        : 'regional Cloud Spanner and ADK `FirestoreSessionService` (>=99.99% regional SLA, excluding Stockholm >=99.95%; >=99.999% requires multi-region instances)';
    const spannerPrefix =
      spannerScope?.kind === 'multi-region'
        ? 'Customer-engineered multi-region state uses'
        : 'Customer-engineered regional state with standby replication uses';
    const spannerResidencyClause = spannerScope?.residencyNote ? `; ${spannerScope.residencyNote}` : '';
    const spannerSources = /** @type {SourceId[]} */ ([
      'ses-firestore-adk',
      ...(spannerScope?.sources ?? ['ha-spanner-sla', 'ha-firestore-sla']),
    ]);
    lines.push(
      `- **Selected State & Persistence (${memLabel})**: ${spannerPrefix} ${spannerDetail} (${cite([...new Set(spannerSources)])})${spannerResidencyClause}; separating session vs business stores is a blueprint UX convention (not in GCP docs), and Tier 1 intentionally avoids \`us\`/\`eu\` \`VertexAiSessionService\` because Agent Platform Sessions lack a published SLA, multi-region CMEK, and cross-region backup APIs (${cite(['ha-rt-multiregion-endpoints', 'ha-vertex-sla-covered', 'cmek-no-multiregion-runtime', 'c-rt-no-dr-docs'])}).`,
    );
  } else if (memOptId === 'mem-stateless') {
    lines.push(
      `- **Selected State & Persistence (${memLabel})**: Stateless operation defers managed Sessions and Memory Bank (blueprint convention, not in GCP docs; ${cite(['c-defer-stateless'])}).`,
    );
  } else {
    lines.push(
      `- **Selected State & Persistence (${memLabel})**: Managed Sessions and Memory Bank run inside an Agent Runtime instance without requiring agent code there, so ${hostShort(inputs.host)} workloads can attach to an empty Runtime instance (${cite(['ses-no-code-needed', 'mem-any-runtime', 'mem-any-session-service'])}). Default Session TTL is 365 days if unset (${cite(['ses-ttl-default'])}), deleting the parent Runtime deletes all Sessions and Memory Bank data (${cite(['ses-delete-cascade', 'mem-delete-with-runtime'])}), per-user isolation needs IAM Conditions though list operations remain unconditional (${cite(['rt-own-sessions-only', 'ses-iam-list-unconditional', 'mem-iam-no-multi-scope'])}), outbound calls through an enforcing egress gateway must allowlist Session endpoints (${cite(['ses-gateway-egress'])}), and Memory Bank has excluded regions, fixed encryption after creation, and global memory-generation endpoints (${cite(['loc-memory-excluded', 'mem-global-standalone-only', 'mem-region-encryption-fixed', 'mem-gen-endpoint-global'])}).`,
    );
  }

  const vaultSuffix =
    inputs.secretsStack === 'hashicorp-vault'
      ? ` HashiCorp Vault is a customer BYO pattern (blueprint convention, not in GCP docs and not an EKM partner; ${cite(['c-byo-hcv', 'gw-egress-default-deny'])}).`
      : '';
  if (inputs.encryption === 'ekm') {
    const ekmSearchNote =
      inputs.ragMode === 'vertex-ai-search'
        ? ` Note: Discovery Engine / Agent Search uses standard Cloud KMS CMEK rather than Cloud EKM (${cite(['rag-search-cmek', 'kms-ekm-services'])}).`
        : '';
    lines.push(
      `- **Encryption, KMS & Credentials Vault (${ENCRYPTION_NAMES[inputs.encryption]}; ${resolvedSecretsSummary(inputs, pillars.secrets)})**: Cloud KMS delivers >=99.99% SLA for service-account KMS/HSM CMEK (${cite(['kms-overview', 'kms-sla'])}), whereas Cloud External Key Manager (EKM) carries a separate Cloud EKM SLA, supports Fortanix, Futurex, and Thales only on listed CMEK services, and returns \`FAILED_PRECONDITION\` if the external key is unreachable (${cite(['kms-ekm-partners', 'kms-ekm-services', 'kms-ekm-sla-caveat'])}).${ekmSearchNote}${vaultSuffix}`,
    );
  } else if (inputs.encryption === 'cmek') {
    lines.push(
      `- **Encryption, KMS & Credentials Vault (${ENCRYPTION_NAMES[inputs.encryption]}; ${resolvedSecretsSummary(inputs, pillars.secrets)})**: Cloud KMS delivers >=99.99% SLA for service-account CMEK operations (${cite(['kms-overview', 'kms-sla'])}).${vaultSuffix}`,
    );
  } else {
    lines.push(
      `- **Encryption & Credentials Vault (${ENCRYPTION_NAMES[inputs.encryption]}; ${resolvedSecretsSummary(inputs, pillars.secrets)})**: Google-managed encryption keys apply by default.${vaultSuffix}`,
    );
  }

  if (inputs.sandbox) {
    lines.push(
      `- **Sandboxes & Code Execution**: Agent Engine Sandboxes (GA, including Shell and Computer Use) require a Runtime instance, do not inherit the parent agent identity, emit no internal container audit logs, and require a Private Service Connect interface plus Cloud NAT and Cloud NGFW or Secure Web Proxy for domain allowlisting (${cite(['sb-ga', 'sb-shell-computer-ga', 'sb-needs-instance', 'sb-code-any-host', 'sb-no-inherited-identity', 'sb-egress-via-psc', 'sb-internet-needs-nat', 'sb-no-inside-audit'])}).`,
    );
  }

  if (inputs.evalMode !== 'manual' || pillars.guardrails.verdict !== 'defer') {
    const tracePart =
      inputs.evalMode !== 'manual'
        ? `Evaluation relies on Cloud Trace with \`OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT=EVENT_ONLY\`, requiring end-user consent and data-handling policies (${cite(['obs-env-content', 'obs-consent', 'eval-telemetry-required'])}). `
        : '';
    const armorPart =
      pillars.guardrails.verdict !== 'defer'
        ? `Model Armor runs inline on Agent Gateway (${cite(['arm-gw-ga'])}), in Apigee (${cite(['alt-gw-apigee-sanitize-prompt'])}), or directly inside the compute request/response loop via prompt and response sanitization calls (\`sanitizeUserPrompt\` / \`sanitizeModelResponse\`) and Floor Settings (failing open unless application code blocks on API errors) (${cite(['alt-arm-direct-sanitize-prompt', 'arm-direct-fail-open', 'arm-floor-what', 'arm-floor-inline'])}), while PII redaction requires a Sensitive Data Protection de-identify template with \`INSPECT_AND_BLOCK\` (${cite(['arm-redact-needs-block-mode'])}).`
        : 'Inline Model Armor screening is deferred until production sensitivity or untrusted content warrants it.';
    lines.push(`- **Privacy, Guardrails & Redaction**: ${tracePart}${armorPart}`);
  }

  if (onRuntime || inputs.hipaa || inputs.sensitivity === 'regulated' || inputs.sensitivity === 'personal') {
    lines.push(
      `- **Compliance & Audit Boundaries**: ${onRuntime ? `Agent Runtime supports VPC-SC, Customer-Managed Encryption Keys, Data Residency, HIPAA, Access Transparency, and Access Approval in the enterprise security table (${cite(['rt-security-table'])}); other` : 'Other'} components and frameworks (SOC 2, ISO 27001, EU AI Act) depend on customer compensating controls including immutable WORM/SIEM log export (blueprint convention, not in GCP docs; ${cite(['c-hipaa-silent', 'c-compliance-controls'])}).`,
    );
  }

  lines.push('- **Identity & 3P Authentication Paths (Federated Secretless vs Brokered)**:');
  if (onRuntime) {
    lines.push(
      `  - *Federated (SPIFFE / OIDC, secretless)*: Agents on Agent Runtime receive a 24-hour X.509 SPIFFE ID (${cite(['id-spiffe-id', 'id-24-hours'])}), bind IAM policies with \`principal://\` rather than the raw \`spiffe://\` string (${cite(['id-principal-format', 'id-principal-not-spiffe'])}), and authenticate directly with zero stored secrets to GCP IAM or any OIDC/SPIFFE-federation-aware service (${cite(['id-oidc-external'])}).`,
    );
  }
  if (usesAuthManager) {
    const authStageKey = plan.componentStages?.['auth-manager'] ?? 'preview';
    const authStage = STAGE_WORDS[authStageKey];
    const authPreviewNote =
      authStageKey === 'preview'
        ? `Preview in \`${inputs.region}\` and on the MCP 3LO overview page`
        : 'the location list marks most regions and us/eu multi-regions generally available (Preview in `us-east7`, `us-west8`, `europe-west6`, `europe-west8`), while the MCP 3LO overview page still lists Auth Manager in Preview';
    lines.push(
      `  - *Brokered (Non-SPIFFE / Static Key / OAuth 2LO-3LO via Auth Manager: active on this path)*: Auth Manager (${authStage}; ${authPreviewNote}; ${cite(['id-regions', 'am-status-preview'])}). The agent proves identity with its SPIFFE ID (${cite(['id-agent-authenticates'])}), pairs with a same-region Agent Registry auth binding (${cite(['reg-binding-auth', 'am-same-region', 'am-no-global'])}), and reads credentials from Auth Manager's Google-managed vault (${cite(['id-attaches-credential', 'am-3lo-vault', 'am-methods', 'am-2lo-when', 'am-3lo-when', 'am-3lo-frontend', 'am-3lo-consent'])}).`,
    );
  } else {
    lines.push(
      `  - *Workload / BYO Vault Path (${resolvedSecretsSummary(inputs, pillars.secrets)})*: ${inputs.secretsStack === 'hashicorp-vault' ? `HashiCorp Vault integrates via workload identity / WIF with egress gateway allowlisting (blueprint convention, not in GCP docs; ${cite(['c-byo-hcv', 'gw-egress-default-deny'])})` : `Non-ADK or non-Runtime workloads authenticate with a dedicated service account, GKE WIF, or external WIF (${cite(['alt-id-run-service-identity', 'alt-id-gke-wif', 'alt-id-wif-external'])}) to Secret Manager (${cite(['alt-sec-secret-manager'])}); Auth Manager is documented only for ADK agents on Agent Runtime`}.`,
    );
  }

  const hasToolOrApiDest = inputs.mcpServers > 0 || inputs.otherAgents > 0 || inputs.apis > 0;
  if (hasAnyDest || inputs.host === 'cloudrun' || (plan.apigeeInPath && hasToolOrApiDest) || (plan.apigeeExtProc && hasToolOrApiDest)) {
    lines.push('- **Grounding & Data Access Pattern**:');
    if (plan.apigeeInPath && hasToolOrApiDest) {
      lines.push(
        `  - *Tool Fronting & Backend Isolation (In-Path Apigee)*: Deploy an Apigee MCP Discovery Proxy (\`ORG_NAME.mcp.apigee.internal\`, requiring a full Comprehensive Apigee environment) to inspect JSON-RPC tool payloads (\`ParsePayload\`) and filter visible tool lists by API product (\`payloadOperationGroup\`) so egress allowlists target only the Apigee host; API hub auto-sync to Agent Registry is Preview (manual Agent Registry registration fallback when Preview is off), Model Armor runs at one layer only, \`europe-southwest1\` carries MCP capacity limits, and VPC-SC disables API hub insights (${cite(['apigee-mcp-discovery-proxy', 'apigee-mcp-product-filter', 'apigee-hub-registry-preview', 'reg-directory', 'apigee-mcp-capacity-regions', 'arm-one-layer', 'apigee-google-auth-target'])}). Locking backends to accept only Apigee callers and passing end-user On-Behalf-Of assertions past backend connection (\`TargetEndpoint\`) termination are blueprint conventions (not in GCP docs; ${cite(['c-apigee-backend-only', 'c-apigee-obo-passthrough'])}).`,
      );
    } else if (plan.apigeeExtProc && hasToolOrApiDest) {
      lines.push(
        `  - *Tool Fronting & Policy Checks (Apigee Extension Processor)*: Outbound \`Agent-to-Anywhere\` Agent Gateway calls the Apigee Extension Processor (out-of-band check, \`ext_proc\`, up to 4 egress authorization policies total; request checks \`REQUEST_AUTHZ\` run before content checks \`CONTENT_AUTHZ\`, with single-layer Model Armor authenticated via the proxy deployment service account parameter \`?serviceAccount=...\`) over a Private Service Connect network attachment (\`networkAttachment\`) and private DNS; Apigee returns a verdict without forwarding traffic or translating REST APIs to MCP (${cite(['apigee-extproc-no-forward', 'apigee-extproc-policies-supported', 'gw-egress-max-4-policies', 'arm-one-layer'])}).`,
      );
    }
    if (hasAnyDest) {
      lines.push(
        `  - Distinguish agent-identity least-privilege IAM from user-delegated credentials and Row-Level Security so the agent does not become a confused deputy across callers (blueprint convention, not in GCP docs; ${cite(['c-compliance-controls'])}).`,
      );
    }
    if (inputs.ragMode === 'vertex-ai-search') {
      lines.push(
        `  - *Search & RAG Grounding (Agent Search)*: Agent Search (formerly Vertex AI Search; 99.9% SLA, \`discoveryengine.googleapis.com\` GA for VPC-SC, \`global\`/\`us\`/\`eu\`, CMEK) enforces Preview data-source ACLs via Google Identity or Workforce Identity Federation tokens passed to the Search/Widget API (${cite(['rag-search-rename', 'rag-search-grounding', 'rag-search-acl', 'rag-search-locations', 'rag-search-cmek', 'rag-search-vpcsc', 'rag-search-sla'])}); end-to-end Auth Manager 3LO token forwarding into grounding calls is a blueprint convention (not in GCP docs; ${cite(['c-authz-obo-acl'])}).`,
      );
    } else if (inputs.ragMode === 'rag-engine') {
      lines.push(
        `  - *Search & RAG Grounding (Vertex AI RAG Engine)*: Runs on \`RagManagedDb\` Spanner by default or connects Vector Search, Pinecone, Feature Store, and Weaviate (allowlist needed in \`us-central1\`, \`us-east1\`, \`us-east4\`, \`europe-west1\`; CMEK immutable at corpus creation; excludes Data Residency and Access Transparency) (${cite(['rag-overview', 'rag-regions-allowlist', 'rag-security-controls', 'rag-cmek-limitations', 'rag-vector-db-choices', 'rag-manageddb-spanner'])}); enforce per-user access via metadata filters or app-layer ACLs (blueprint convention, not in GCP docs; ${cite(['c-authz-obo-acl'])}).`,
      );
    } else if (inputs.ragMode === 'google-search') {
      lines.push(
        `  - *Search Grounding (Google Search)*: Grounding with Google Search targets public web knowledge only (${cite(['rag-search-google-grounding'])}).`,
      );
    } else if (inputs.ragMode === 'byo-vector') {
      lines.push(
        `  - *Search & RAG Grounding (BYO GCP VPC Vector DB)*: AlloyDB (ScaNN/pgvector), Cloud SQL pgvector, and Cloud Spanner ANN combine SQL Row-Level Security with vector search (${cite(['rag-byo-alloydb-pgvector', 'rag-byo-alloydb-scann', 'rag-byo-cloudsql-pgvector', 'rag-byo-spanner-vector'])}); apply explicit per-user SQL filters for OBO isolation (blueprint convention, not in GCP docs; ${cite(['c-authz-obo-acl'])}).`,
      );
    } else if (inputs.ragMode === 'byo-vector-external') {
      lines.push(
        `  - *Search & RAG Grounding (External Vector DB)*: Pinecone, Weaviate, Qdrant, and MongoDB Atlas live outside Google Cloud and require an egress gateway allowlist plus stored credentials and per-user metadata filtering (blueprint convention, not in GCP docs; ${cite(['c-ext-vector-egress', 'c-authz-obo-acl', 'gw-egress-default-deny'])}).`,
      );
    }
    if (inputs.mcpServers > 0) {
      lines.push(
        `  - Google Cloud remote MCP servers live only in \`global\` Agent Registry and support IAM plus inline Model Armor Floor Settings (${cite(['mcp-google-remote', 'reg-google-mcp-global', 'arm-floor-inline'])}); Google non-Cloud remote MCP servers do not use \`roles/mcp.toolUser\` (${cite(['mcp-google-vs-cloud-role-gotcha'])}).`,
      );
    }
    if (inputs.host === 'cloudrun' || inputs.mcpServers > 0) {
      lines.push(
        `  - *Cloud Run MCP Server Auth*: IAP-protected Cloud Run MCP servers use \`roles/iap.httpsResourceAccessor\` plus \`roles/run.invoker\` for the IAP service agent (${cite(['iam-iap-mcp-user', 'iam-iap-run-invoker', 'reg-cmd-cloud-run-mcp-flag'])}); for native Cloud Run IAM from a SPIFFE principal without IAP, use Service Account Impersonation with \`X-Serverless-Authorization\` (blueprint convention, not in GCP docs; ${cite(['c-cloudrun-mcp-sa-impersonation'])}).`,
      );
    }
  }

  lines.push(
    '',
    '### 3. FinOps & Token Governance',
    `- **Model Capacity & Marketplace Posture (${resolvedModelSummary(pillars.model)})**: ${inputs.modelMode === 'gemini-pt' ? `Provisioned Throughput reserves fixed-term capacity; single-region commitments require reserving capacity in each failover region, whereas a \`us\` or \`eu\` multi-region commitment spans regions without silos (${cite(['mod-pt-overview', 'mod-pt-when', 'mod-pt-multiregion'])}; tier recommendation is a blueprint convention, not in GCP docs: ${cite(['c-model-pt-guidance'])}).` : inputs.modelMode === 'model-garden-3p' ? `Model Garden serverless partner APIs such as Anthropic Claude require per-project Marketplace entitlements and optional Model Garden org-policy allowlisting (${cite(['mod-claude-maas', 'mod-claude-entitlement', 'mod-garden-org-policy'])}).` : `Pay-as-you-go endpoints need no regional capacity reservation across failover regions and can migrate steady high-volume workloads to Provisioned Throughput later (${cite(['mod-pt-overview', 'mod-pt-when'])}; tier recommendation is a blueprint convention, not in GCP docs: ${cite(['c-model-pt-guidance'])}).`}`,
    `- **Active Token Spend Posture**: ${hasApigeeQuota ? `Apigee enforces input and output token limits in the selected path (\`LLMTokenQuota\`; ${cite(['tok-management-preview', 'tok-runtimes', 'alt-gw-apigee-token-quota'])})` : `Native Agent Gateway token management policies are in Preview for GKE and Cloud Run via Secure Web Proxy (Agent Runtime is not listed), so Apigee provides the GA gateway token quota option (\`LLMTokenQuota\`; ${cite(['tok-management-preview', 'tok-runtimes', 'alt-gw-apigee-token-quota'])})`}.`,
    `- **Quotas & Layers**: Combine app-level turn/tool caps and Cloud Billing budgets with quota planning (blueprint convention, not in GCP docs; ${cite(['c-finops-controls'])}) for ${onRuntime ? 'Runtime (default 90 query/streamQuery RPM) and ' : ''}Model Armor (${gwId === 'gw-managed' ? '600/min gateway extension; ' : ''}1,200/min direct API) (${cite(['rt-quota-query', 'arm-quota-extproc', 'arm-quota-api'])}).`,
  );
  if (inputs.callers === 'jobs') {
    lines.push(
      `- **Batch / Autonomous Scheduling**: Use the GA deferred scheduling tier and keep \`run_config\` inside \`input.run_config\` on Agent Runtime so jobs do not silently execute on standard pricing (${cite(['sch-ga', 'sch-cmd-run-config', 'sch-runtime-placement-gotcha'])}).`,
    );
  }
  const onlineEvalNote =
    inputs.evalMode === 'online-offline' && inputs.evalStack !== 'byo-oss-eval'
      ? `Continuous Online Monitors run **asynchronously off the live request path** on a scheduled ~10-minute Cloud Trace/Logging sampling loop (Query -> Evaluate -> Report scores \`aiplatform.googleapis.com/online_evaluator/scores\` to Cloud Monitoring; launch stage not stated; restrict project-level \`OnlineEvaluator\` P4SA creation to administrators) (${cite(['eval-kinds', 'eval-online-what', 'eval-online-loop', 'eval-online-outputs', 'eval-online-privilege', 'eval-cmd-alert-metric', 'eval-online-needs-trace', 'eval-alerts-source'])}).${onRuntime ? '' : ` Non-Runtime OTLP \`gen_ai.*\` trace export to online monitors is convention-based (not in GCP docs; ${cite(['c-eval-online-non-runtime'])}).`} `
      : `Vertex AI Agent Evaluation covers offline CI/CD trajectories and asynchronous off-path online trace monitors (${cite(['eval-kinds', 'eval-offline-what', 'eval-online-what'])}). `;
  const ossEvalNote =
    inputs.evalStack === 'byo-oss-eval' || inputs.evalStack === 'hybrid-eval'
      ? `Open-source CI/CD suites (RAGAS, DeepEval, TruLens, Promptfoo) score test datasets offline without alerting on live Cloud Trace telemetry unless paired with Vertex AI online monitors (blueprint convention, not in GCP docs; ${cite(['c-eval-oss', 'c-eval-hybrid', 'c-eval-oss-online-gap'])}).`
      : '';

  lines.push(
    '',
    '### 4. SDLC, CI/CD & IaC Coverage',
    `- **Revisions & Promotion**: ${onRuntime ? `Revisions and traffic splitting on Agent Runtime are Preview (up to 950 revisions); changing a gateway binding requires REST with 100% traffic on the latest revision, and deleting/redeploying assigns a new principal (${cite(['rt-rev-preview', 'rt-rev-limits', 'gw-binding-rest-only', 'id-redeploy-new-principal'])}). ` : ''}Start egress policies in dry-run mode and gate promotion on CI/CD offline evaluation runs (blueprint convention, not in GCP docs; ${cite(['dry-recommended-first', 'c-sdlc-gates', 'c-eval-ci-gate'])}).`,
    `- **Evaluation Frameworks (${resolvedEvalSummary(inputs, pillars.eval)})**: ${onlineEvalNote}${ossEvalNote}`.trim(),
    `- **Agents CLI & Agent Garden**: Use \`agents-cli deploy --agent-identity\` targeting Agent Runtime, Cloud Run, or GKE from \`pyproject.toml\`, running \`agents-cli infra single-project --apply\` before the first deploy when Terraform manages analytics resources (${cite(['rt-agents-cli', 'rt-agents-cli-target', 'id-cmd-agents-cli', 'cli-terraform-order-gotcha', 'cli-cmd-infra', 'cli-cmd-publish'])}); Agent Garden (Preview) offers prebuilt sample agents (${cite(['gd-purpose', 'gd-status', 'gd-three-options'])}).`,
    '',
    '| Active Setup Step | Documented GEAP Terraform Resource(s) | Automation Mode in Reviewed Docs |',
    '|---|---|---|',
  );
  for (const step of steps) {
    const { resources, mode } = terraformCoverage(step, evaluation);
    lines.push(`| ${cleanCell(step.title)} | ${resources} | ${mode} |`);
  }
  lines.push(
    '',
    '### 5. Operational Resilience, HITL & Incident Response',
    `- **Containment & Quality Monitoring**: ${onRuntime || decisions.gatewayOut.included ? `New egress deny rules do not sever already-open streaming connections, changing a gateway binding archives earlier revisions, deleting Runtime wipes Sessions/Memory Bank, and SCC Threat Detection is unavailable behind a gateway (${cite(['gw-no-kill-streams', 'gw-binding-archives-revisions', 'gw-binding-needs-latest', 'rt-rev-archive-final', 'rt-delete-kill-switch', 'ses-delete-cascade', 'gw-no-threat-detection'])}). ` : ''}${inputs.evalMode === 'online-offline' ? `Alert on \`aiplatform.googleapis.com/online_evaluator/scores\` via Cloud Monitoring (${cite(['eval-online-what', 'eval-alerts-source'])}). ` : ''}Monitor 403/498 egress blocks, Model Armor spikes, and quota saturation (blueprint convention, not in GCP docs; ${cite(['c-day2-ops'])}).`,
    `- **Human-in-the-Loop (HITL) for Write Actions**: ${decisions.governance.included ? `Semantic Governance uses a probabilistic LLM judge that can make mistakes (${cite(['gov-can-be-wrong'])}). ` : ''}${inputs.actions === 'write' || inputs.authzModel === 'hitl-policy' ? 'Enforce' : 'For any irreversible write action, enforce'} explicit human confirmation in tool or application code (such as ADK \`require_confirmation\` / \`ToolConfirmation\`; mandatory write policy and LangGraph interrupt conventions are blueprint guidance, not in GCP docs: ${cite(['c-hitl-write', 'c-authz-hitl-code'])}).`,
    '',
    '### 6. Portability, BYO IdP & Multi-Cloud SIEM Governance',
    `- **Identity & SIEM Federation (${IDP_STACK_NAMES[inputs.idpStack]}; ${SIEM_STACK_NAMES[inputs.siemStack]})**: ${inputs.idpStack === 'byo-idp' || inputs.ragMode === 'vertex-ai-search' ? `Workforce Identity Federation federates Okta, Microsoft Entra ID, and AD FS human SSO (1,000 requests/min/org quota), while Workload Identity Federation authenticates automated workloads without static keys (${cite(['byo-idp-workforce', 'byo-idp-workforce-vs-workload', 'alt-id-wif-external'])}). ` : ''}${inputs.siemStack === 'byo-siem' ? `Export logs via Cloud Logging Log Router -> Pub/Sub -> Dataflow to Splunk HEC or Datadog while forwarding traces via a vendor-neutral OpenTelemetry Collector so Cloud Trace keeps feeding Vertex AI Agent Evaluation (${cite(['byo-siem-log-router', 'byo-siem-splunk', 'byo-siem-datadog', 'byo-obs-otel-collector', 'eval-online-needs-trace', 'eval-telemetry-required'])}).` : `Cloud Trace and Cloud Logging retain telemetry natively (${cite(['eval-telemetry-required'])}), with Log Router -> Pub/Sub -> Dataflow available for future external SIEM export (${cite(['byo-siem-log-router'])}).`}`,
    `- **Open Standards vs Managed Control Plane**: Open standards (MCP, A2A, OpenTelemetry \`https://telemetry.googleapis.com\`, OCI containers, external WIF) preserve portability (${cite(['alt-obs-otlp-endpoint', 'alt-id-wif-external', 'reg-manual-when', 'alt-gw-apigee-frontend-or-alb'])}); Agent Runtime, Auth Manager, and Semantic Governance remain Google Cloud specific (blueprint convention, not in GCP docs; ${cite(['c-portability'])}).`,
  );
  return lines;
}

/** @type {Readonly<Record<LocationScopeKind, string>>} */
const SCOPE_KIND_LABELS = {
  global: 'Global',
  'multi-region': 'Multi-region',
  regional: 'Regional',
  external: 'External',
};

/** @type {Readonly<Record<ResilienceBasis, string>>} */
const RESILIENCE_BASIS_LABELS = {
  'native-sla': 'Published SLA / platform failover',
  'multi-region-no-sla': 'Docs do not state cross-region failover or SLA',
  'regional-convention': 'Regional only (standby is a blueprint convention)',
  external: 'External (customer-managed HA/DR)',
};

/**
 * Whether a ComponentId is active in the evaluated plan (single source of truth on Plan.activeComponents).
 * @param {ComponentId} cid
 * @param {Evaluation} evaluation
 * @returns {boolean}
 */
function isComponentActive(cid, evaluation) {
  return Boolean(evaluation.plan.activeComponents?.[cid]);
}

/**
 * Active components paired with their derived LocationScope.
 * @param {Evaluation} evaluation
 * @returns {Array<{ cid: ComponentId, title: string, scope: ComponentScope }>}
 */
function activeLocationScopes(evaluation) {
  const scopes = evaluation.plan.scopes;
  if (!scopes) return [];
  /** @type {Array<{ cid: ComponentId, title: string, scope: ComponentScope }>} */
  const items = [];
  for (const cid of COMPONENT_IDS) {
    if (!isComponentActive(cid, evaluation)) continue;
    const scope = scopes[cid];
    if (!scope) continue;
    items.push({ cid, title: COMPONENT_INFO[cid].title, scope });
  }
  return items;
}

/**
 * "Where each service lives and what fails over" table driven by plan.scopes (v3.10 Round 2).
 * @param {Evaluation} evaluation
 * @param {(ids: SourceId[]) => string} cite
 * @returns {string[]}
 */
function buildLocationScopeSection(evaluation, cite) {
  const entries = activeLocationScopes(evaluation);
  if (entries.length === 0) return [];
  /** @type {Record<ResilienceBasis, string[]>} */
  const groups = {
    'native-sla': [],
    'multi-region-no-sla': [],
    'regional-convention': [],
    external: [],
  };
  /** @type {string[]} */
  const unavailable = [];
  for (const entry of entries) {
    if (entry.scope.available === false) unavailable.push(entry.title);
    else groups[entry.scope.resilienceBasis].push(entry.title);
  }

  const lines = ['', '## Where Each Service Lives and What Fails Over', ''];
  if (groups['native-sla'].length > 0) {
    lines.push(`- **Published Multi-Region or Edge SLA**: ${groups['native-sla'].join(', ')}.`);
  }
  if (groups['multi-region-no-sla'].length > 0) {
    lines.push(
      `- **Multi-Region Option Without Published Cross-Region Failover SLA ("Docs Do Not Say")**: ${groups['multi-region-no-sla'].join(', ')}.`,
    );
  }
  if (groups['regional-convention'].length > 0) {
    lines.push(
      `- **Regional Only: Customer-Built Standby (Blueprint Convention)**: ${groups['regional-convention'].join(', ')}.`,
    );
  }
  if (groups.external.length > 0) {
    lines.push(`- **External / Customer-Operated HA**: ${groups.external.join(', ')}.`);
  }
  if (unavailable.length > 0) {
    lines.push(`- **Unavailable / Blocked in Selected Configuration (Fallback or Change Required)**: ${unavailable.join(', ')}.`);
  }
  lines.push(
    '',
    '| Service | Where It Lives | Standby Copy Needed? | What Fails Over / Basis | Sources |',
    '|---|---|---|---|---|',
  );
  for (const { title, scope } of entries) {
    const isBlocked = scope.available === false;
    const scopeCell = isBlocked ? `Unavailable (${scope.locationLabel})` : `${SCOPE_KIND_LABELS[scope.kind]} (${scope.locationLabel})`;
    const standbyCell = isBlocked
      ? 'No (unavailable here)'
      : scope.needsStandbyCopy
        ? 'Yes (build standby copy)'
        : 'No (single shared or external)';
    const basisText = isBlocked
      ? `Unavailable: ${scope.unavailableReason || scope.scopeReason}`
      : `${RESILIENCE_BASIS_LABELS[scope.resilienceBasis]}${scope.scopeReason ? `; ${scope.scopeReason}` : ''}`;
    const srcCell = scope.sources.length > 0 ? cite(scope.sources) : 'None';
    lines.push(
      `| ${cleanCell(title)} | ${cleanCell(scopeCell)} | ${cleanCell(standbyCell)} | ${cleanCell(basisText)} | ${srcCell} |`,
    );
  }
  return lines;
}

/**
 * Resolved Tool & API Access posture for Executive Summary (reflecting fallbacks and actual plan behavior).
 * @param {Evaluation} evaluation
 * @returns {string}
 */
function resolvedToolAccessSummary(evaluation) {
  const { inputs, pillars, plan } = evaluation;
  const { decisions } = plan;
  const gwId = pillars.gateway?.selectedOption?.id ?? '';
  const hasToolOrApiDest = inputs.mcpServers + inputs.otherAgents + inputs.apis > 0;
  if (!hasToolOrApiDest) {
    return inputs.toolAccess === 'direct'
      ? 'Direct via egress gateway (no external tools or APIs configured)'
      : 'No external tools or APIs configured (Apigee tool fronting inactive)';
  }
  if (plan.apigeeExtProc) {
    return 'Direct via egress gateway + Apigee Extension Processor (out-of-band policy checks; no forwarding)';
  }
  if (plan.apigeeInPath) {
    if (inputs.toolAccess === 'apigee-checks') {
      return 'Via in-path Apigee proxy (fallback: Extension Processor unavailable on this host or region)';
    }
    return decisions.gatewayOut.included
      ? 'Via Agent Gateway -> in-path Apigee API / MCP proxy (no direct backend access)'
      : 'Via in-path Apigee API / MCP proxy (no direct backend access)';
  }
  if (gwId === 'gw-alb-armor-swp') {
    return inputs.toolAccess === 'apigee-checks'
      ? 'Direct via Secure Web Proxy (fallback: Apigee Extension Processor requires Agent Runtime)'
      : 'Direct via Secure Web Proxy egress';
  }
  if (inputs.toolAccess === 'apigee-checks') {
    return 'Direct via egress gateway (Apigee Extension Processor unavailable here)';
  }
  return decisions.gatewayOut.included
    ? 'Direct via Agent Gateway egress'
    : 'Direct (egress gateway deferred until production or sensitive data)';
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
  const blockedPillars = order.filter((id) => pillars[id].verdict === 'recommended' && !pillars[id].selectedOption.available);
  const blockedCount = blockedPillars.length;
  const recCount = order.filter((id) => pillars[id].verdict === 'recommended' && pillars[id].selectedOption.available).length;
  const defCount = order.length - recCount - blockedCount;
  const errorChecks = checks.filter((check) => check.level === 'error');
  const { cite, renderReferences } = createCitations();
  const hasStandbyServices = activeLocationScopes(evaluation).some(
    (entry) => entry.scope.available !== false && entry.scope.needsStandbyCopy,
  );
  const haModeBasis =
    resilience.haMode === 'native'
      ? hasStandbyServices
        ? 'Out-of-the-box compute failover (supporting regional services still need standby copies; see table below)'
        : 'Out-of-the-box GCP multi-region'
      : resilience.haMode === 'customer-engineered'
        ? 'Customer-engineered compensating pattern'
        : 'Single-region deployment';

  const lines = [
    `# ${BRAND_NAME}: Architecture Brief`,
    '',
    '## Executive Summary',
    '',
    sentenceText(inputs),
    '',
    `- **Profile**: ${FRAMEWORK_NAMES[inputs.framework]} on ${hostShort(inputs.host)} (${resilience.criticalityLabel})`,
    `- **Resilience & Topology**: ${pillars.resilience.selectedOption.available ? `${resilience.topologyLabel} (${pillars.resilience.selectedOption.name})` : `Blocked (Conflict): ${pillars.resilience.selectedOption.name} (${pillars.resilience.selectedOption.unavailableReason || 'conflict'})`}`,
    `- **Model, Memory & Eval**: ${resolvedModelSummary(pillars.model)} | ${resolvedMemorySummary(inputs, pillars.memory)} | ${resolvedEvalSummary(inputs, pillars.eval)}`,
    `- **Search & RAG Grounding**: ${RAG_MODE_NAMES[inputs.ragMode]}`,
    `- **Encryption & BYO Stack**: ${ENCRYPTION_NAMES[inputs.encryption]} | ${resolvedSecretsSummary(inputs, pillars.secrets)} | ${IDP_STACK_NAMES[inputs.idpStack]} | ${SIEM_STACK_NAMES[inputs.siemStack]}`,
    `- **Authorization Model**: ${AUTHZ_MODEL_NAMES[inputs.authzModel]}`,
    `- **Tool & API Access**: ${resolvedToolAccessSummary(evaluation)}`,
    `- **Regions**: Primary \`${resilience.primaryRegion}\`${resilience.secondaryRegion ? `, Secondary \`${resilience.secondaryRegion}\`` : ''}`,
    `- **Verdict Summary**: ${recCount} recommended pillars${blockedCount > 0 ? `, ${blockedCount} blocked (conflict)` : ''}, ${defCount} deferred pillars`,
  ];
  if (errorChecks.length > 0 || blockedPillars.length > 0) {
    const blockerParts = [
      ...blockedPillars.map((id) => {
        const opt = pillars[id].selectedOption;
        const alt = pillars[id].options.find((o) => o.available && o.id !== opt.id);
        return `${PILLAR_NAMES[id].short}: ${opt.name} (${opt.unavailableReason || 'conflict'}${alt ? `; alternative: ${alt.name}` : ''})`;
      }),
      ...errorChecks.map((check) => `${check.title.replace(/[.:]$/, '')}: ${check.text.replace(/\s*\n\s*/g, ' ')}`),
    ];
    lines.push(`- **Active Blockers**: ${blockerParts.join('; ')}`);
  }
  lines.push(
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
  );
  if (resilience.drGapNote) {
    lines.push(`| DR / Failover Gap | ${cleanCell(resilience.drGapNote)} | Verified documentation boundary |`);
  }

  lines.push(...buildLocationScopeSection(evaluation, cite));

  if (resilience.haMode === 'customer-engineered' && resilience.compensatingPattern) {
    const scopeEntries = activeLocationScopes(evaluation).filter((entry) => entry.scope.available !== false);
    const sharedServices = scopeEntries
      .filter((entry) => !entry.scope.needsStandbyCopy && entry.scope.kind !== 'external')
      .map((entry) => entry.title);
    const standbyServices = scopeEntries
      .filter((entry) => entry.scope.needsStandbyCopy)
      .map((entry) => entry.title);
    const scopeSummaryLine =
      scopeEntries.length > 0
        ? `- **Shared vs Standby Scope Split**: ${sharedServices.length > 0 ? `Shared across regions with no duplicate standby copy: ${sharedServices.join(', ')}. ` : ''}${standbyServices.length > 0 ? `Regional components requiring a customer-built standby copy (blueprint convention, not automatic platform DR): ${standbyServices.join(', ')}.` : 'All active Google Cloud components use shared global or multi-region scopes.'}`
        : '';

    lines.push('', '## Compensating HA/DR Pattern', '');
    const kmsKind = evaluation.plan.scopes?.['kms-ekm']?.kind;
    const apigeeSlaDetail =
      inputs.encryption === 'ekm'
        ? '2+ regions, >=99.9% Enterprise/Enterprise Plus/Pay-as-you-go SLA; Cloud EKM does not qualify for >=99.99%, which requires dual-region, multi-regional, or global Cloud KMS'
        : inputs.encryption === 'cmek' && kmsKind !== 'regional'
          ? '2+ regions, >=99.99% SLA on Enterprise, Enterprise Plus, or Pay-as-you-go with XLB and a dual-region, multi-regional, or global Cloud KMS key (>=99.9% otherwise; Standard >=99%)'
          : inputs.encryption === 'cmek'
            ? '2+ regions, >=99.9% SLA with regional KMS keys; >=99.99% on Enterprise, Enterprise Plus, or Pay-as-you-go requires a dual-region, multi-regional, or global Cloud KMS key (Standard >=99%)'
            : '2+ regions, >=99.9% default SLA; >=99.99% requires Enterprise, Enterprise Plus, or Pay-as-you-go with 2+ regions and a dual-region, multi-regional, or global Cloud KMS key (Standard >=99%)';
    if (inputs.host === 'runtime') {
      lines.push(
        `- **Out-of-the-Box Boundary**: Agent Runtime, Sessions, Memory Bank, and Agent Gateway have no documented cross-region active-active failover, RPO/RTO SLA, or cross-region backup/restore APIs (${cite(['ha-rt-multiregion-endpoints', 'c-rt-no-dr-docs'])}), and Agent Gateway is regional (${cite(['gw-one-gateway-per-project-region', 'gw-same-region'])}).`,
        `- **Customer-Engineered Pattern**: ${resilience.compensatingPattern}`,
        `- **Dual-Region Identity & Policy Failover**: Each regional Runtime instance receives its own SPIFFE \`principal://\` workload identity while IAM and global Unified Access Policies bind the project-wide agent \`principalSet://\` across both regional gateways (${cite(['id-spiffe-id', 'id-principalset', 'uap-cmd-create', 'uap-bind-gateway'])}). Front both regions with Apigee (${apigeeSlaDetail}) or two regional Cloud Run facade services behind two serverless NEGs and Global External ALB using Cloud Run service health (\`min_instances >= 1\`, \`>= 60%\` readiness) and Global ALB outlier detection (${cite(['ha-apigee-sla', 'ha-lb-sla', 'ha-run-multiregion-purpose', 'ha-alb-serverless-neg', 'ha-run-failover-health', 'ha-run-service-health-min', 'ha-alb-serverless-outlier'])}); propagating downstream Runtime failures via facade readiness probes or HTTP 5xx responses is a blueprint convention (not in GCP docs; ${cite(['c-facade-downstream-health'])}). Externalize session and business state so Runtime teardown does not lose continuity (${cite(['ses-delete-cascade', 'c-rt-no-dr-docs'])}).`,
      );
      if (scopeSummaryLine) lines.push(scopeSummaryLine);
    } else if (inputs.host === 'other') {
      lines.push(
        `- **Out-of-the-Box Boundary**: Compute running outside Google Cloud relies on customer-managed infrastructure uptime; Google Cloud Service Level Agreements (SLAs) cover only Google-managed edge, gateway, and data layers such as Apigee (${apigeeSlaDetail}), Global External ALB, Cloud Armor, Cloud Spanner, or Firestore (${cite(['ha-apigee-sla', 'ha-lb-sla', 'ha-armor-sla', 'ha-spanner-sla', 'ha-firestore-sla'])}).`,
        `- **Customer-Engineered Pattern**: ${resilience.compensatingPattern}`,
        `- **Dual-Cluster Identity, Edge & State Failover**: Federate both external clusters with Workload Identity Federation (${cite(['alt-id-wif-external'])}) and synchronize customer IdP mappings across regions. Route ingress and outbound tool traffic through multi-region Apigee or Global External ALB with Cloud Armor (${cite(['ha-apigee-sla', 'ha-lb-sla', 'ha-armor-sla', 'alt-gw-apigee-when'])}) while externalizing durable session and business state into multi-region Cloud Spanner / Firestore or customer-managed HA stores (${cite(['ha-spanner-sla', 'ha-firestore-sla', 'c-blueprint-rpo-rto'])}).`,
      );
      if (scopeSummaryLine) lines.push(scopeSummaryLine);
    } else if (inputs.host === 'cloudrun') {
      lines.push(
        `- **Out-of-the-Box Boundary**: Multi-region Cloud Run requires regional \`min_instances\` and Global External ALB serverless NEG outlier detection for cross-region failover (${cite(['ha-run-sla', 'ha-run-multiregion-purpose', 'ha-run-failover-health', 'ha-run-service-health-min', 'ha-alb-serverless-outlier'])}).`,
        `- **Customer-Engineered Pattern**: ${resilience.compensatingPattern}`,
        `- **Regional Identity & State Failover**: Grant least-privilege IAM on dedicated Cloud Run service accounts (${cite(['alt-id-run-service-identity'])}) and externalize state to multi-region Cloud Spanner / Firestore (${cite(['ha-spanner-sla', 'ha-firestore-sla', 'c-blueprint-rpo-rto'])}).`,
      );
      if (scopeSummaryLine) lines.push(scopeSummaryLine);
    } else {
      lines.push(
        `- **Out-of-the-Box Boundary**: Multi-region GKE failover across regional clusters relies on GKE Multi-cluster Gateway and regional control-plane redundancy (${cite(['ha-gke-sla', 'ha-gke-regional-ha', 'ha-gke-mc-gateway'])}).`,
        `- **Customer-Engineered Pattern**: ${resilience.compensatingPattern}`,
        `- **Cluster Identity & State Failover**: Configure Workload Identity Federation for GKE (${cite(['alt-id-gke-wif'])}) across clusters and externalize state to multi-region Cloud Spanner / Firestore (${cite(['ha-spanner-sla', 'ha-firestore-sla', 'c-blueprint-rpo-rto'])}).`,
      );
      if (scopeSummaryLine) lines.push(scopeSummaryLine);
    }
    if (inputs.callers === 'ge') {
      const geRuntimeExclusion =
        inputs.host === 'runtime'
          ? ` (note: Gemini Enterprise SLA explicitly excludes StreamAssist requests originating from externally integrated agents interfacing via Agent Runtime; ${cite(['ha-ge-sla-rt-exclusion'])})`
          : '';
      lines.push(
        `- **Gemini Enterprise Front-End SLA**: 99.5% Stream Assist and 99.9% Search SLA (${cite(['ha-ge-sla'])})${geRuntimeExclusion}.`,
      );
      if (inputs.host === 'runtime' && resilience.multiRegionActive) {
        lines.push(
          `- **Gemini Enterprise Registration Boundary**: Gemini Enterprise \`provisionedReasoningEngine\` registers one regional Agent Runtime resource without automatic cross-region failover, so multi-region HA requires fronting paired runtimes behind an HTTP/A2A endpoint or updating registration on failover (${cite(['ge-cmd-register-body', 'ha-rt-multiregion-endpoints', 'c-rt-no-dr-docs'])}).`,
        );
      }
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
    const verdict = pillarStatusText(rec);
    const srcs = cite(rec.sources);
    lines.push(
      `| ${cleanCell(rec.title)} | ${cleanCell(verdict)} | ${cleanCell(formatOption(opt1))} | ${cleanCell(formatOption(opt2))} | ${cleanCell(formatOption(opt3))} | ${srcs} |`,
    );
  }

  lines.push('', '### Why / When / When Not by Pillar', '');
  for (const id of order) {
    const rec = pillars[id];
    const opt = rec.selectedOption;
    const alt = !opt.available ? rec.options.find((o) => o.available && o.id !== opt.id) : undefined;
    const verdictLine =
      rec.verdict === 'defer'
        ? deferTriggerText(rec.deferTrigger)
        : !opt.available
          ? `Blocked (Conflict): ${opt.name}. ${opt.unavailableReason ? `${opt.unavailableReason}. ` : ''}${alt ? `Available alternative: ${alt.name}.` : ''}`.trim()
          : `Recommended (${opt.name})`;
    lines.push(`#### ${rec.title}: ${opt.name}`);
    lines.push(`- **Verdict**: ${verdictLine}`);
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
    const scope = stepScopeLabel(step, resilience);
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
