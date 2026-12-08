// @ts-check
/**
 * Words made from a v2 evaluation: the 7-blank sentence, posture headline, status line,
 * six worked derivation steps across 8 pillars, tab title and "Copy summary" text. Pure.
 */
import {
  ACTION_NAMES,
  APP_NAME,
  CRITICALITY_SHORT,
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
 * @typedef {import('./types.js').SentencePart} SentencePart
 * @typedef {import('./types.js').StatusSegment} StatusSegment
 * @typedef {import('./types.js').DerivationStep} DerivationStep
 * @typedef {import('./types.js').Level} Level
 */

/** Short blank labels so the 7-blank sentence stays scannable and avoids mid-pill line splits. */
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

/** The six worked steps, by name, in order. The About dialog lists the same six. */
export const DERIVATION_NAMES = /** @type {const} */ ([
  'Where it runs',
  'How critical it is',
  'How it proves who it is',
  'What it reaches',
  'What it sees and can do',
  'How it observes and evaluates',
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
 * Whether multi-region topology is active for these inputs (SPEC-v2 §5.1).
 * @param {Inputs} inputs
 */
function isMultiRegion(inputs) {
  return inputs.multiRegion === 'multi' || (inputs.multiRegion === 'auto' && inputs.criticality === 'tier1');
}

/**
 * Concise host label for the lead blank, surfacing active multi-region topology.
 * @param {Inputs} inputs
 */
function blankHostText(inputs) {
  const base = hostShort(inputs.host);
  if (!isMultiRegion(inputs)) return base;
  return inputs.host === 'gke' ? 'GKE · multi-cluster' : `${base} · multi-region`;
}

/**
 * Concise sensitivity + active compliance flags for the lead blank.
 * @param {Inputs} inputs
 */
function blankSensitivityText(inputs) {
  const base = SENSITIVITY_NAMES[inputs.sensitivity];
  /** @type {string[]} */
  const tags = [];
  if (inputs.vpcsc) tags.push('VPC-SC');
  if (inputs.cmek) tags.push('CMEK');
  if (inputs.hipaa) tags.push('HIPAA');
  return tags.length > 0 ? `${base} · ${tags.join(' · ')}` : base;
}

/**
 * What the agent reaches, as the sentence says it.
 * @param {Inputs} inputs
 */
export function destinationsText(inputs) {
  /** @type {string[]} */
  const items = [];
  if (inputs.mcpServers > 0) items.push(plural(inputs.mcpServers, 'tool server'));
  if (inputs.otherAgents > 0) items.push(plural(inputs.otherAgents, 'other agent'));
  if (inputs.apis > 0) items.push(plural(inputs.apis, 'outside API'));
  if (inputs.googleData) items.push('Google Cloud data');
  if (inputs.model === 'external') items.push('an outside AI model');
  const reached = items.length > 0 ? joinList(items) : 'only its AI model';
  return inputs.creds === 'user' ? `${reached}, signing in as the user` : reached;
}

/**
 * What the agent does, as the sentence says it.
 * @param {Inputs} inputs
 */
export function actionsText(inputs) {
  const does = ACTION_NAMES[inputs.actions];
  const content = inputs.untrusted ? ' and reads outside content' : '';
  const rules = inputs.enableGovernance ? ' with action rules' : '';
  return `${does}${content}${rules}`;
}

/**
 * The 7-blank sentence in pieces: fixed words, and the blanks the user fills in (SPEC-v2 §4.1).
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
 * @param {Inputs} inputs
 * @returns {string}
 */
export function sentenceText(inputs) {
  return sentenceParts(inputs)
    .map((part) => part.text)
    .join('');
}

/**
 * The headline posture numbers and blueprint recovery targets.
 * @param {Evaluation} evaluation
 * @returns {{ recommended: number, deferred: number, of: 8, stepsLeft: number, rpoTarget: string, rtoTarget: string, label: string }}
 */
export function headline(evaluation) {
  const order = evaluation.pillarOrder ?? PILLAR_IDS;
  const recommended = order.filter((id) => evaluation.pillars[id].verdict === 'recommended').length;
  const deferred = order.length - recommended;
  const { rpoTarget, rtoTarget } = evaluation.resilience;
  const stepsLeft = evaluation.steps.filter((step) => !step.done).length;
  return {
    recommended,
    deferred,
    of: 8,
    stepsLeft,
    rpoTarget,
    rtoTarget,
    label: `${recommended} recommended \u00b7 ${deferred} deferred \u00b7 Blueprint RPO ${rpoTarget} / RTO ${rtoTarget} (non-SLA)`,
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
 * A short SLA status phrase for the lead status line.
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
 * The line under the headline. Segments are omitted at zero and stay concise on one line.
 * @param {Evaluation} evaluation
 * @returns {StatusSegment[]}
 */
export function statusLine(evaluation) {
  const { plan } = evaluation;
  const problems = checksAt(evaluation, 'error').length;
  const warnings = checksAt(evaluation, 'warn').length;
  const notes = checksAt(evaluation, 'info').length;
  const have = PART_IDS.filter((part) => plan.decisions[part].have).length;

  /** @type {StatusSegment[]} */
  const segments = [];
  if (problems > 0) segments.push({ text: levelCount(problems, 'error'), tab: 'checks', level: 'error' });
  if (warnings > 0) segments.push({ text: levelCount(warnings, 'warn'), tab: 'checks', level: 'warn' });
  if (problems === 0 && warnings === 0) segments.push({ text: 'No problems', tab: 'checks' });
  if (notes > 0) segments.push({ text: levelCount(notes, 'info'), tab: 'checks', level: 'info' });
  segments.push({ text: slaSegmentText(evaluation), tab: 'plan' });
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
 * Step 1: host, region, framework and platform capability.
 * @param {Evaluation} evaluation
 * @returns {DerivationStep}
 */
function whereItRuns(evaluation) {
  const { inputs, pillars, plan } = evaluation;
  const deploy = pillars.deploy;
  const usable = PART_IDS.filter((part) => plan.decisions[part].availability.blocked === null).length;
  const host = hostShort(inputs.host);
  return {
    title: `On ${host} in ${inputs.region}: ${deploy.selectedOption.shortName}`,
    detail: `${usable} of 9 platform controls can be used here. ${firstSentence(deploy.selectedOption.summary)}`,
    pillars: ['deploy'],
    parts: [...PART_IDS],
    inputs: ['host', 'region', 'framework', 'allowPreview'],
    sources: unique(deploy.sources),
  };
}

/**
 * Step 2: criticality tier, multi-region topology, blueprint targets and SLAs.
 * @param {Evaluation} evaluation
 * @returns {DerivationStep}
 */
function howCriticalItIs(evaluation) {
  const { inputs, pillars, resilience } = evaluation;
  const res = pillars.resilience;
  const tier = CRITICALITY_SHORT[inputs.criticality];
  return {
    title: `${tier}: ${resilience.topologyLabel}`,
    detail: `Blueprint target: RPO ${resilience.rpoTarget}, RTO ${resilience.rtoTarget}, not a Google Cloud SLA.`,
    pillars: ['resilience'],
    parts: [],
    inputs: ['criticality', 'multiRegion', 'cmek', 'vpcsc'],
    sources: unique([...res.sources, ...resilience.sources]),
  };
}

/**
 * Step 3: identity and credential vault prescription.
 * @param {Evaluation} evaluation
 * @returns {DerivationStep}
 */
function howItProvesItself(evaluation) {
  const { pillars } = evaluation;
  const idRec = pillars.identity;
  return {
    title: `${PILLAR_NAMES.identity.short}: ${pillarOutcome(evaluation, 'identity')}`,
    detail: firstSentence(idRec.selectedOption.summary),
    pillars: ['identity'],
    parts: ['identity', 'auth'],
    inputs: ['host', 'framework', 'creds', 'allowPreview'],
    sources: unique(idRec.sources),
  };
}

/**
 * Step 4: gateway, tool integration and catalog prescriptions.
 * @param {Evaluation} evaluation
 * @returns {DerivationStep}
 */
function whatItReaches(evaluation) {
  const { plan, pillars } = evaluation;
  const count = plan.destinationCount;
  const reached = count === 0 ? 'Nothing beyond its model' : plural(count, 'destination');
  const gw = pillars.gateway;
  const tools = pillars.tools;
  const catalog = pillars.catalog;
  const gwText = gw.verdict === 'defer' ? 'gateway deferred' : gw.selectedOption.shortName;
  return {
    title: `${reached}: ${gwText}`,
    detail: `Tools: ${pillarOutcome(evaluation, 'tools')}. Catalog: ${pillarOutcome(evaluation, 'catalog')}.`,
    pillars: ['gateway', 'tools', 'catalog'],
    parts: ['gatewayOut', 'access', 'registry'],
    inputs: ['mcpServers', 'otherAgents', 'apis', 'model', 'privateDest'],
    sources: unique([...gw.sources, ...tools.sources, ...catalog.sources]),
  };
}

/**
 * Step 5: guardrails and semantic governance prescription.
 * @param {Evaluation} evaluation
 * @returns {DerivationStep}
 */
function whatItSeesAndDoes(evaluation) {
  const { inputs, pillars } = evaluation;
  const guard = pillars.guardrails;
  const seen = `${capitalize(SENSITIVITY_NAMES[inputs.sensitivity])} data${inputs.untrusted ? ', outside content' : ''}`;
  const outcome = guard.verdict === 'defer' ? 'guardrails deferred' : guard.selectedOption.shortName;
  const detail =
    guard.verdict === 'defer' && guard.deferTrigger
      ? withPeriod(guard.deferTrigger)
      : firstSentence(guard.selectedOption.summary);
  return {
    title: `${seen}: ${outcome}`,
    detail,
    pillars: ['guardrails'],
    parts: ['armor', 'gatewayIn', 'governance'],
    inputs: ['sensitivity', 'untrusted', 'actions', 'enableGovernance', 'callers'],
    sources: unique(guard.sources),
  };
}

/**
 * Step 6: observability and evaluation prescription.
 * @param {Evaluation} evaluation
 * @returns {DerivationStep}
 */
function howItObserves(evaluation) {
  const { pillars } = evaluation;
  const obs = pillars.observe;
  return {
    title: `${PILLAR_NAMES.observe.short}: ${pillarOutcome(evaluation, 'observe')}`,
    detail: firstSentence(obs.selectedOption.summary),
    pillars: ['observe'],
    parts: ['telemetry'],
    inputs: ['framework', 'host'],
    sources: unique(obs.sources),
  };
}

/**
 * How the reference architecture was worked out: six steps covering all 8 pillars.
 * @param {Evaluation} evaluation
 * @returns {DerivationStep[]}
 */
export function derivation(evaluation) {
  return [
    whereItRuns(evaluation),
    howCriticalItIs(evaluation),
    howItProvesItself(evaluation),
    whatItReaches(evaluation),
    whatItSeesAndDoes(evaluation),
    howItObserves(evaluation),
  ];
}

/**
 * The browser tab's title.
 * @param {Evaluation} evaluation
 * @returns {string}
 */
export function pageTitle(evaluation) {
  const { recommended, stepsLeft } = headline(evaluation);
  return `${recommended} of 8 pillars recommended, ${plural(stepsLeft, 'step')} \u00b7 ${APP_NAME}`;
}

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
 * The text behind "Copy summary": the sentence, prescribed architecture with RPO/RTO and concerns, the link.
 * @param {Evaluation} evaluation
 * @param {string} url
 * @returns {string}  three lines
 */
export function planSummary(evaluation, url) {
  const { inputs, pillars, resilience } = evaluation;
  const order = evaluation.pillarOrder ?? PILLAR_IDS;
  const active = order
    .filter((id) => pillars[id].verdict === 'recommended')
    .map((id) => `${PILLAR_NAMES[id].short}: ${pillars[id].selectedOption.shortName}`);
  const summary = active.length > 0 ? `: ${joinList(active)}` : '';
  return [
    sentenceText(inputs),
    `${active.length} of 8 pillars recommended${summary}. Blueprint RPO ${resilience.rpoTarget} / RTO ${resilience.rtoTarget} (non-SLA). ${concerns(evaluation)}`,
    url,
  ].join('\n');
}
