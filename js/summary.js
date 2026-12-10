// @ts-check
/**
 * Words made from a v3 evaluation: 10-pillar posture headline, Posture Strip segments,
 * seven worked derivation steps across all 10 pillars, tab title, and Copy summary text. Pure.
 */
import {
  ACTION_NAMES,
  CRITICALITY_SHORT,
  ENCRYPTION_NAMES,
  FRAMEWORK_SHORT,
  LEVEL_WORDS,
  PILLAR_IDS,
  PILLAR_NAMES,
  SENSITIVITY_NAMES,
  VERDICT_WORDS,
  capitalize,
  count as plural,
  hostShort,
  joinWords as joinList,
} from './names.js';
import { PART_IDS } from './fields.js';

/**
 * @typedef {import('./types.js').Inputs} Inputs
 * @typedef {import('./types.js').InputKey} InputKey
 * @typedef {import('./types.js').PartId} PartId
 * @typedef {import('./types.js').PillarId} PillarId
 * @typedef {import('./types.js').SourceId} SourceId
 * @typedef {import('./types.js').Evaluation} Evaluation
 * @typedef {{ text: string, blank?: string }} SentencePart
 * @typedef {import('./types.js').StatusSegment} StatusSegment
 * @typedef {import('./types.js').DerivationStep} DerivationStep
 * @typedef {import('./types.js').Level} Level
 * @typedef {import('./types.js').ModelMode} ModelMode
 * @typedef {import('./types.js').MemoryMode} MemoryMode
 * @typedef {import('./types.js').RagMode} RagMode
 */

const BLANK_CRITICALITY = /** @type {const} */ ({
  tier3: 'Tier 3 (prototype)',
  tier2: 'Tier 2 (business)',
  tier1: 'Tier 1 (mission-critical)',
});

const BLANK_FRAMEWORK = /** @type {const} */ ({
  ...FRAMEWORK_SHORT,
  custom: 'custom code',
});

const BLANK_CALLERS = /** @type {const} */ ({
  app: 'people through our app',
  ge: 'employees in Gemini Enterprise',
  agents: 'other agents',
  jobs: 'scheduled jobs',
});

/** Compact model names for headline & summary strings. @type {Readonly<Record<ModelMode, string>>} */
const MODEL_SHORT = {
  'gemini-payg': 'Gemini Regional',
  'gemini-pt': 'Gemini PT',
  'gemini-global': 'Gemini Global',
  'model-garden-3p': 'Model Garden MaaS',
  'external-llm': 'External LLM',
};

/** Compact state names for headline & summary strings. @type {Readonly<Record<MemoryMode, string>>} */
const MEMORY_SHORT = {
  stateless: 'Stateless',
  sessions: 'Sessions',
  'memory-bank': 'Memory Bank',
  'external-dr': 'Multi-region Spanner/Firestore',
};

/** Compact Search & RAG names for headline & summary strings. @type {Readonly<Record<RagMode, string>>} */
const RAG_SHORT = {
  none: 'No RAG',
  'vertex-ai-search': 'Agent Search',
  'rag-engine': 'RAG Engine',
  'google-search': 'Google Search',
  'byo-vector': 'GCP Vector DB',
  'byo-vector-external': 'External Vector DB',
};

/** Plain destinations phrasing for Search & RAG modes. @type {Readonly<Record<RagMode, string>>} */
const RAG_DEST_TEXT = {
  none: '',
  'vertex-ai-search': 'Agent Search grounding',
  'rag-engine': 'RAG Engine corpora',
  'google-search': 'Google Search grounding',
  'byo-vector': 'a Google Cloud vector database',
  'byo-vector-external': 'an external vector database',
};

/** Maps resolved memory option IDs back to compact headline labels. @type {Readonly<Record<string, string>>} */
const RESOLVED_MEMORY_SHORT = {
  'mem-stateless': 'Stateless',
  'mem-sessions': 'Sessions',
  'mem-memory-bank': 'Memory Bank',
  'mem-external-spanner': 'Multi-region Spanner/Firestore',
};

/** Maps resolved model option IDs back to compact headline labels. @type {Readonly<Record<string, string>>} */
const RESOLVED_MODEL_SHORT = {
  'mod-regional-payg': 'Gemini Regional',
  'mod-provisioned-throughput': 'Gemini PT',
  'mod-global-endpoint': 'Gemini Global',
  'mod-garden-3p': 'Model Garden MaaS',
  'mod-external-llm': 'External LLM',
};

/** The seven worked derivation steps covering all 10 pillars (SPEC-v3 section 7.1). */
export const DERIVATION_NAMES = /** @type {const} */ ([
  'Compute & Resilience',
  'Model Availability',
  'Identity & IdP',
  'Secrets & KMS',
  'Gateway & Guardrails',
  'Memory & State',
  'Tools, Search & RAG, Evals',
]);

/**
 * A reason split into its sentences.
 * @param {string} text
 * @returns {string[]}
 */
function sentences(text) {
  return text.split(/(?<=[.!?])\s+/).filter(Boolean);
}

/**
 * Ensures a sentence ends with punctuation.
 * @param {string} text
 */
function withPeriod(text) {
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

/**
 * The first sentence of a reason.
 * @param {string} text
 */
function firstSentence(text) {
  return withPeriod(sentences(text)[0] ?? text);
}

/**
 * @template T
 * @param {T[]} items
 * @returns {T[]}
 */
function unique(items) {
  return [...new Set(items)];
}

/**
 * Whether multi-region topology is active for these inputs.
 * @param {Inputs} inputs
 */
function isMultiRegion(inputs) {
  return inputs.multiRegion === 'multi' || (inputs.multiRegion === 'auto' && inputs.criticality === 'tier1');
}

/**
 * Concise host label including multi-region mode.
 * @param {Inputs} inputs
 */
function blankHostText(inputs) {
  const base = hostShort(inputs.host);
  if (!isMultiRegion(inputs)) return base;
  return inputs.host === 'gke' ? 'GKE · multi-cluster' : `${base} · multi-region`;
}

/**
 * Concise sensitivity + active compliance/encryption flags.
 * @param {Inputs} inputs
 */
function blankSensitivityText(inputs) {
  const base = SENSITIVITY_NAMES[inputs.sensitivity];
  /** @type {string[]} */
  const tags = [];
  if (inputs.vpcsc) tags.push('VPC-SC');
  if (inputs.encryption === 'cmek') tags.push('CMEK');
  if (inputs.encryption === 'ekm') tags.push('EKM');
  if (inputs.hipaa) tags.push('HIPAA');
  if (inputs.dataResidency) tags.push('Residency');
  return tags.length > 0 ? `${base} · ${tags.join(' · ')}` : base;
}

/**
 * What the agent reaches, in plain words.
 * @param {Inputs} inputs
 */
export function destinationsText(inputs) {
  /** @type {string[]} */
  const items = [];
  if (inputs.mcpServers > 0) items.push(plural(inputs.mcpServers, 'tool server'));
  if (inputs.otherAgents > 0) items.push(plural(inputs.otherAgents, 'other agent'));
  if (inputs.apis > 0) items.push(plural(inputs.apis, 'outside API'));
  if (inputs.googleData) items.push('Google Cloud data');
  if (inputs.ragMode !== 'none') items.push(RAG_DEST_TEXT[inputs.ragMode]);
  if (inputs.sandbox) items.push('an isolated sandbox');
  if (inputs.modelMode === 'external-llm') items.push('an outside AI model');
  else if (inputs.modelMode === 'model-garden-3p') items.push('a Model Garden partner model');
  const reached = items.length > 0 ? joinList(items) : 'only its Gemini model';
  const accessNote =
    inputs.toolAccess === 'apigee-proxy'
      ? ' via Apigee proxy'
      : inputs.toolAccess === 'apigee-checks'
        ? ' checked by Apigee'
        : '';
  return `${reached}${accessNote}${inputs.creds === 'user' ? ', signing in as the user' : ''}`;
}

/**
 * What the agent does, in plain words.
 * @param {Inputs} inputs
 */
export function actionsText(inputs) {
  const does = ACTION_NAMES[inputs.actions];
  const content = inputs.untrusted ? ' and reads outside content' : '';
  const rules = inputs.enableGovernance ? ' with action rules' : '';
  const authz =
    inputs.authzModel === 'user-obo'
      ? ' using user On-Behalf-Of permissions'
      : inputs.authzModel === 'hitl-policy'
        ? ' with Human-in-the-Loop (HITL) approval'
        : '';
  return `${does}${content}${rules}${authz}`;
}

/**
 * Plain-English description pieces for summaries and accessibility labels.
 * @param {Inputs} inputs
 * @returns {SentencePart[]}
 */
export function sentenceParts(inputs) {
  return [
    { text: 'A ' },
    { text: BLANK_CRITICALITY[inputs.criticality], blank: 'criticality' },
    { text: ' ' },
    { text: BLANK_FRAMEWORK[inputs.framework], blank: 'framework' },
    { text: ' agent on ' },
    { text: blankHostText(inputs), blank: 'host' },
    { text: ', used by ' },
    { text: BLANK_CALLERS[inputs.callers], blank: 'callers' },
    { text: ', reaches ' },
    { text: destinationsText(inputs), blank: 'destinations' },
    { text: ' and handles ' },
    { text: blankSensitivityText(inputs), blank: 'sensitivity' },
    { text: ' data. It ' },
    { text: actionsText(inputs), blank: 'actions' },
    { text: '.' },
  ];
}

/**
 * One-sentence plain-English summary of the current agent inputs.
 * @param {Inputs} inputs
 * @returns {string}
 */
export function sentenceText(inputs) {
  return sentenceParts(inputs)
    .map((part) => part.text)
    .join('');
}

/**
 * Headline posture across all 10 pillars, host, model mode, memory state, Search & RAG, and blueprint RPO/RTO.
 * Reflects resolved pillar selections and surfaces blocked (conflict) counts separately from available recommendations.
 * @param {Evaluation} evaluation
 * @returns {{ recommended: number, deferred: number, blocked: number, of: 10, stepsLeft: number, rpoTarget: string, rtoTarget: string, host: string, model: string, memory: string, rag: string, label: string }}
 */
export function headline(evaluation) {
  const order = evaluation.pillarOrder ?? PILLAR_IDS;
  const recommended = order.filter((id) => evaluation.pillars[id].verdict === 'recommended').length;
  const blocked = order.filter(
    (id) => evaluation.pillars[id].verdict === 'recommended' && !evaluation.pillars[id].selectedOption.available,
  ).length;
  const deferred = order.length - recommended;
  const { inputs, pillars, resilience, steps } = evaluation;
  const { rpoTarget, rtoTarget } = resilience;
  const stepsLeft = steps.filter((step) => !step.done).length;
  const host = hostShort(inputs.host);
  const model = RESOLVED_MODEL_SHORT[pillars.model.selectedOption.id] ?? MODEL_SHORT[inputs.modelMode];
  const memory =
    pillars.memory.verdict === 'defer'
      ? 'Stateless'
      : RESOLVED_MEMORY_SHORT[pillars.memory.selectedOption.id] ?? MEMORY_SHORT[inputs.memoryMode];
  const rag = RAG_SHORT[inputs.ragMode];
  const ragSegment = inputs.ragMode !== 'none' ? ` · ${rag}` : '';
  const pillarCountLabel =
    blocked > 0 ? `${recommended - blocked} of 10 pillars (${blocked} blocked)` : `${recommended} of 10 pillars`;
  return {
    recommended,
    deferred,
    blocked,
    of: 10,
    stepsLeft,
    rpoTarget,
    rtoTarget,
    host,
    model,
    memory,
    rag,
    label: `${pillarCountLabel} · ${host} · ${model} · ${memory}${ragSegment} · RPO ${rpoTarget} / RTO ${rtoTarget} (non-SLA)`,
  };
}

/**
 * @param {Evaluation} evaluation
 * @param {Level} level
 */
function checksAt(evaluation, level) {
  return evaluation.checks.filter((check) => check.level === level);
}

/**
 * "1 problem", "2 warnings", "6 notes".
 * @param {number} n
 * @param {Level} level
 */
function levelCount(n, level) {
  return plural(n, LEVEL_WORDS[level].one, LEVEL_WORDS[level].many);
}

/**
 * Concise SLA label for the Center Posture Strip.
 * @param {Evaluation} evaluation
 */
function slaSegmentText(evaluation) {
  const { verifiedSla } = evaluation.resilience;
  const { host } = evaluation.inputs;
  if (/no published\b.*\bsla\b/i.test(verifiedSla)) return 'No published SLA (Runtime/Gateway)';
  if (host === 'cloudrun') return '99.95% Cloud Run SLA';
  if (host === 'gke') return '99.95% GKE SLA';
  if (host === 'other') return 'Customer-managed SLA';
  return firstSentence(verifiedSla).replace(/\.$/, '');
}

/**
 * Compact segments for the 44px Center Posture Strip: RPO/RTO, Verified SLA, Checks, and Setup steps.
 * @param {Evaluation} evaluation
 * @returns {StatusSegment[]}
 */
export function statusLine(evaluation) {
  const { plan, resilience, steps } = evaluation;
  const problems = checksAt(evaluation, 'error').length;
  const warnings = checksAt(evaluation, 'warn').length;
  const notes = checksAt(evaluation, 'info').length;
  const stepsLeft = steps.filter((step) => !step.done).length;
  const have = PART_IDS.filter((part) => plan.decisions[part].have).length;

  /** @type {StatusSegment[]} */
  const segments = [
    { text: `RPO ${resilience.rpoTarget} / RTO ${resilience.rtoTarget} (blueprint)`, tab: 'blueprint' },
    { text: slaSegmentText(evaluation), tab: 'blueprint' },
  ];
  if (problems > 0) segments.push({ text: levelCount(problems, 'error'), tab: 'checks', level: 'error' });
  if (warnings > 0) segments.push({ text: levelCount(warnings, 'warn'), tab: 'checks', level: 'warn' });
  if (problems === 0 && warnings === 0) segments.push({ text: 'No problems', tab: 'checks' });
  if (notes > 0) segments.push({ text: levelCount(notes, 'info'), tab: 'checks', level: 'info' });
  segments.push({ text: plural(stepsLeft, 'setup step'), tab: 'setup' });
  if (plan.counts.fixed > 0) {
    segments.push({ text: `${plural(plan.counts.fixed, 'choice')} fixed at creation`, tab: 'setup' });
  }
  if (have > 0) segments.push({ text: `${have} already set up`, tab: 'setup' });
  return segments;
}

/**
 * Short outcome text for one pillar: option shortName when recommended, or "Defer".
 * @param {Evaluation} evaluation
 * @param {PillarId} id
 */
function pillarOutcome(evaluation, id) {
  const rec = evaluation.pillars[id];
  return rec.verdict === 'defer' ? VERDICT_WORDS.defer : rec.selectedOption.shortName;
}

/**
 * Step 1: host, region, framework, criticality, and regional resilience.
 * @param {Evaluation} evaluation
 * @returns {DerivationStep}
 */
function computeAndResilience(evaluation) {
  const { inputs, pillars, resilience } = evaluation;
  const host = hostShort(inputs.host);
  return {
    title: `${host} in ${inputs.region}: ${CRITICALITY_SHORT[inputs.criticality]}`,
    detail: `${resilience.topologyLabel}. Blueprint target: RPO ${resilience.rpoTarget}, RTO ${resilience.rtoTarget}, not a Google Cloud SLA.`,
    pillars: ['deploy', 'resilience'],
    parts: [...PART_IDS],
    inputs: ['host', 'region', 'framework', 'criticality', 'multiRegion', 'allowPreview'],
    sources: unique([...pillars.deploy.sources, ...pillars.resilience.sources, ...resilience.sources]),
  };
}

/**
 * Step 2: model availability, throughput, and residency routing.
 * @param {Evaluation} evaluation
 * @returns {DerivationStep}
 */
function modelAvailability(evaluation) {
  const { pillars } = evaluation;
  const mod = pillars.model;
  return {
    title: `${PILLAR_NAMES.model.short}: ${pillarOutcome(evaluation, 'model')}`,
    detail: firstSentence(mod.selectedOption.summary),
    pillars: ['model'],
    parts: [],
    inputs: ['modelMode', 'region', 'dataResidency', 'privateDest'],
    sources: unique(mod.sources),
  };
}

/**
 * Step 3: workload identity and optional enterprise IdP federation.
 * @param {Evaluation} evaluation
 * @returns {DerivationStep}
 */
function identityAndIdp(evaluation) {
  const { inputs, pillars } = evaluation;
  const idRec = pillars.identity;
  const byoNote = inputs.idpStack === 'byo-idp' ? ' Okta or Microsoft Entra ID federates callers into Google Cloud.' : '';
  return {
    title: `${PILLAR_NAMES.identity.short}: ${pillarOutcome(evaluation, 'identity')}`,
    detail: `${firstSentence(idRec.selectedOption.summary)}${byoNote}`,
    pillars: ['identity'],
    parts: ['identity'],
    inputs: ['host', 'framework', 'idpStack', 'callers', 'authzModel'],
    sources: unique(idRec.sources),
  };
}

/**
 * Step 4: secrets vault and Cloud KMS / Cloud EKM encryption key layer.
 * @param {Evaluation} evaluation
 * @returns {DerivationStep}
 */
function secretsAndKms(evaluation) {
  const { inputs, pillars } = evaluation;
  const sec = pillars.secrets;
  return {
    title: `${PILLAR_NAMES.secrets.short}: ${pillarOutcome(evaluation, 'secrets')}`,
    detail: `${firstSentence(sec.selectedOption.summary)} Encryption layer: ${ENCRYPTION_NAMES[inputs.encryption]}.`,
    pillars: ['secrets'],
    parts: ['auth'],
    inputs: ['secretsStack', 'encryption', 'creds', 'dataResidency'],
    sources: unique(sec.sources),
  };
}

/**
 * Step 5: gateway network boundaries and Model Armor / action guardrails.
 * @param {Evaluation} evaluation
 * @returns {DerivationStep}
 */
function gatewayAndGuardrails(evaluation) {
  const { inputs, pillars } = evaluation;
  const gw = pillars.gateway;
  const guard = pillars.guardrails;
  const gwSummary =
    gw.verdict === 'defer' && gw.deferTrigger ? withPeriod(gw.deferTrigger) : firstSentence(gw.selectedOption.summary);
  const guardSummary =
    guard.verdict === 'defer' && guard.deferTrigger ? withPeriod(guard.deferTrigger) : firstSentence(guard.selectedOption.summary);
  return {
    title: `${PILLAR_NAMES.gateway.short}: ${pillarOutcome(evaluation, 'gateway')} · ${PILLAR_NAMES.guardrails.short}: ${pillarOutcome(evaluation, 'guardrails')}`,
    detail: `${gwSummary} ${guardSummary}`,
    pillars: ['gateway', 'guardrails'],
    parts: ['gatewayIn', 'gatewayOut', 'access', 'armor', 'governance'],
    inputs: ['sensitivity', 'untrusted', 'actions', 'authzModel', 'enableGovernance', 'vpcsc', 'privateDest', 'toolAccess'],
    sources: unique([...gw.sources, ...guard.sources]),
  };
}

/**
 * Step 6: conversation sessions, Memory Bank, or external multi-region state.
 * @param {Evaluation} evaluation
 * @returns {DerivationStep}
 */
function memoryAndState(evaluation) {
  const { pillars } = evaluation;
  const mem = pillars.memory;
  const detail =
    mem.verdict === 'defer' && mem.deferTrigger ? withPeriod(mem.deferTrigger) : firstSentence(mem.selectedOption.summary);
  return {
    title: `${PILLAR_NAMES.memory.short}: ${pillarOutcome(evaluation, 'memory')}`,
    detail,
    pillars: ['memory'],
    parts: [],
    inputs: ['memoryMode', 'host', 'multiRegion', 'encryption', 'dataResidency'],
    sources: unique(mem.sources),
  };
}

/**
 * Step 7: tool servers, Agent Sandbox, catalog registration, evaluations, and SIEM export.
 * @param {Evaluation} evaluation
 * @returns {DerivationStep}
 */
function toolsSandboxAndEvals(evaluation) {
  const { pillars } = evaluation;
  const tools = pillars.tools;
  const ev = pillars.eval;
  const toolsSummary =
    tools.verdict === 'defer' && tools.deferTrigger ? withPeriod(tools.deferTrigger) : firstSentence(tools.selectedOption.summary);
  return {
    title: `${PILLAR_NAMES.tools.short}: ${pillarOutcome(evaluation, 'tools')} · ${PILLAR_NAMES.eval.short}: ${pillarOutcome(evaluation, 'eval')}`,
    detail: `${toolsSummary} ${firstSentence(ev.selectedOption.summary)}`,
    pillars: ['tools', 'eval'],
    parts: ['registry', 'telemetry'],
    inputs: ['ragMode', 'mcpServers', 'otherAgents', 'apis', 'toolAccess', 'googleData', 'sandbox', 'evalMode', 'evalStack', 'siemStack', 'framework'],
    sources: unique([...tools.sources, ...ev.sources]),
  };
}

/**
 * Seven worked derivation steps covering all 10 pillars (SPEC-v3 section 7.1).
 * @param {Evaluation} evaluation
 * @returns {DerivationStep[]}
 */
export function derivationSteps(evaluation) {
  return [
    computeAndResilience(evaluation),
    modelAvailability(evaluation),
    identityAndIdp(evaluation),
    secretsAndKms(evaluation),
    gatewayAndGuardrails(evaluation),
    memoryAndState(evaluation),
    toolsSandboxAndEvals(evaluation),
  ];
}

/** Alias kept so callers referencing `derivation` work identically. */
export const derivation = derivationSteps;

/**
 * The browser tab's title.
 * @param {Evaluation} evaluation
 * @returns {string}
 */
export function tabTitle(evaluation) {
  const { recommended, stepsLeft } = headline(evaluation);
  return `${recommended} of 10 pillars recommended, ${plural(stepsLeft, 'step')} \u00b7 Gemini Agent Blueprints`;
}

/** Alias kept so callers referencing `pageTitle` work identically. */
export const pageTitle = tabTitle;

/**
 * Problems and warnings in one line, with their titles; "No warnings." when there are none.
 * @param {Evaluation} evaluation
 */
function concerns(evaluation) {
  const problems = checksAt(evaluation, 'error');
  const warnings = checksAt(evaluation, 'warn');
  if (problems.length === 0 && warnings.length === 0) return 'No warnings.';
  /** @type {string[]} */
  const lines = [];
  if (problems.length > 0) {
    lines.push(`${levelCount(problems.length, 'error')}: ${problems.map((check) => check.title).join('; ')}.`);
  }
  if (warnings.length > 0) {
    lines.push(`${levelCount(warnings.length, 'warn')}: ${warnings.map((check) => check.title).join('; ')}.`);
  }
  return lines.join(' ');
}

/**
 * The text behind "Copy summary": agent summary, 10-pillar posture with RPO/RTO and concerns, and link.
 * @param {Evaluation} evaluation
 * @param {string} url
 * @returns {string}  three lines
 */
export function planSummary(evaluation, url) {
  const { inputs, pillars, resilience } = evaluation;
  const order = evaluation.pillarOrder ?? PILLAR_IDS;
  const active = order.filter((id) => pillars[id].verdict === 'recommended' && pillars[id].selectedOption.available);
  const blocked = order.filter((id) => pillars[id].verdict === 'recommended' && !pillars[id].selectedOption.available);
  const items = order
    .filter((id) => pillars[id].verdict === 'recommended')
    .map((id) => {
      const opt = pillars[id].selectedOption;
      return opt.available ? `${PILLAR_NAMES[id].short}: ${opt.shortName}` : `${PILLAR_NAMES[id].short}: Blocked (${opt.shortName})`;
    });
  const summary = items.length > 0 ? `: ${joinList(items)}` : '';
  const countText =
    blocked.length > 0
      ? `${active.length} of 10 pillars recommended (${blocked.length} blocked)`
      : `${active.length} of 10 pillars recommended`;
  return [
    sentenceText(inputs),
    `${countText}${summary}. Blueprint RPO ${resilience.rpoTarget} / RTO ${resilience.rtoTarget} (non-SLA). ${concerns(evaluation)}`,
    url,
  ].join('\n');
}
