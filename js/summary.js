// @ts-check
/**
 * Words made from a plan: the sentence, the headline, the status line, the six worked steps,
 * the tab title and the text behind "Copy summary". Pure.
 */
import {
  ACTION_NAMES,
  APP_NAME,
  CALLER_NAMES,
  FRAMEWORK_NAMES,
  LEVEL_WORDS,
  PART_IN_SENTENCE,
  PART_NAMES,
  SENSITIVITY_NAMES,
  STATUS_WORDS,
  capitalize,
  count as plural,
  hostLabel,
  hostShort,
  joinWords as joinList,
} from './names.js';
import { PART_IDS } from './fields.js';

/**
 * @typedef {import('./types.js').Inputs} Inputs
 * @typedef {import('./types.js').InputKey} InputKey
 * @typedef {import('./types.js').PartId} PartId
 * @typedef {import('./types.js').SourceId} SourceId
 * @typedef {import('./types.js').Evaluation} Evaluation
 * @typedef {import('./types.js').Decision} Decision
 * @typedef {import('./types.js').SentencePart} SentencePart
 * @typedef {import('./types.js').StatusSegment} StatusSegment
 * @typedef {import('./types.js').DerivationStep} DerivationStep
 * @typedef {import('./types.js').Level} Level
 */

/** What step 5 says about signing in to outside services. */
const CREDS_WORDS = /** @type {const} */ ({
  none: 'No outside sign-in',
  own: 'Its own keys',
  user: 'As the user',
});

/** The six worked steps, by name, in order. The About dialog lists the same six. */
export const DERIVATION_NAMES = /** @type {const} */ ([
  'Where it runs',
  'What it reaches',
  'What it sees',
  'What it can do',
  'How it signs in elsewhere',
  'What those depend on',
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
 * The first sentence of a reason.
 * @param {string} text
 */
function firstSentence(text) {
  return sentences(text)[0] ?? text;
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
  return inputs.untrusted ? `${does} and reads outside content` : does;
}

/**
 * The sentence in pieces: fixed words, and the six blanks the user fills in.
 * @param {Inputs} inputs
 * @returns {SentencePart[]}
 */
export function sentenceParts(inputs) {
  return [
    { text: 'An agent built with ' },
    { text: FRAMEWORK_NAMES[inputs.framework], blank: 'framework' },
    { text: ' runs on ' },
    { text: hostLabel(inputs.host), blank: 'host' },
    { text: ', is used by ' },
    { text: CALLER_NAMES[inputs.callers], blank: 'callers' },
    { text: ', reaches ' },
    { text: destinationsText(inputs), blank: 'destinations' },
    { text: ' and handles ' },
    { text: SENSITIVITY_NAMES[inputs.sensitivity], blank: 'sensitivity' },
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
 * The two numbers of the answer.
 * @param {Evaluation} evaluation
 * @returns {{ needed: number, of: 9, stepsLeft: number }}
 */
export function headline(evaluation) {
  return {
    needed: evaluation.plan.counts.needed,
    of: 9,
    stepsLeft: evaluation.steps.filter((step) => !step.done).length,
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
 * The line under the headline. A segment is left out when its count is zero.
 * With no problems and no warnings the line starts "No warnings".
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
  if (problems === 0 && warnings === 0) segments.push({ text: 'No warnings', tab: 'checks' });
  if (notes > 0) segments.push({ text: levelCount(notes, 'info'), tab: 'checks', level: 'info' });
  if (plan.counts.preview > 0) segments.push({ text: plural(plan.counts.preview, 'Preview feature') });
  if (plan.counts.fixed > 0) {
    segments.push({ text: `${plural(plan.counts.fixed, 'choice')} fixed at creation`, tab: 'setup' });
  }
  if (have > 0) segments.push({ text: `${have} already set up`, tab: 'setup' });
  return segments;
}

/**
 * The status words of one control service: "in the plan", "optional", "not needed", "not available here".
 * @param {Evaluation} evaluation
 * @param {PartId} part
 */
function statusOf(evaluation, part) {
  return STATUS_WORDS[evaluation.plan.decisions[part].status];
}

/**
 * The plain name of a control service, in lower case for the middle of a sentence.
 * @param {PartId} part
 */
function lowerName(part) {
  return PART_NAMES[part].plain.toLowerCase();
}

/**
 * The sources behind the decisions on some control services, without repeats.
 * @param {Evaluation} evaluation
 * @param {PartId[]} parts
 * @returns {SourceId[]}
 */
function sourcesOf(evaluation, parts) {
  return unique(parts.flatMap((part) => evaluation.plan.decisions[part].sources));
}

/**
 * Step 1: what the host, region and framework allow.
 * @param {Evaluation} evaluation
 * @returns {DerivationStep}
 */
function whereItRuns(evaluation) {
  const { plan, inputs } = evaluation;
  const usable = PART_IDS.filter((part) => plan.decisions[part].availability.blocked === null);
  const blocked = PART_IDS.filter((part) => plan.decisions[part].availability.blocked !== null);
  const early = usable.filter((part) => {
    const { stage } = plan.decisions[part].availability;
    return stage === 'preview' || stage === 'limited';
  });
  const host = hostShort(inputs.host);
  const preview = early.length > 0 ? `, ${early.length} only in Preview` : '';
  const detail =
    blocked.length > 0
      ? `Not available here: ${joinList(blocked.map(lowerName))}.`
      : early.length > 0
        ? `In Preview here: ${joinList(early.map(lowerName))}.`
        : 'The host, region and framework rule nothing out.';
  // Show the sources for what is ruled out or still in Preview; with neither, the sources for every stage.
  const cited = blocked.length + early.length > 0 ? [...blocked, ...early] : [...PART_IDS];
  return {
    title: `On ${host} in ${inputs.region}: ${usable.length} of 9 control services can be used${preview}`,
    detail,
    parts: [...PART_IDS],
    inputs: ['host', 'region', 'framework', 'allowPreview'],
    sources: unique(cited.flatMap((part) => plan.decisions[part].availability.sources)),
  };
}

/**
 * Step 2: the destinations decide the exit door, and the exit door decides two more.
 * @param {Evaluation} evaluation
 * @returns {DerivationStep}
 */
function whatItReaches(evaluation) {
  const { plan } = evaluation;
  const count = plan.destinationCount;
  const reached = count === 0 ? 'Nothing beyond its model' : plural(count, 'destination');
  /** @type {PartId[]} */
  const parts = ['gatewayOut', 'access', 'registry'];
  return {
    title: `${reached}: exit door ${statusOf(evaluation, 'gatewayOut')}`,
    detail: `Access rules ${statusOf(evaluation, 'access')}; approved list ${statusOf(evaluation, 'registry')}. Both follow the exit door.`,
    parts,
    inputs: ['mcpServers', 'otherAgents', 'apis', 'model', 'env'],
    sources: sourcesOf(evaluation, parts),
  };
}

/**
 * Step 3: the data and the content decide screening, and screening decides the front door.
 * @param {Evaluation} evaluation
 * @returns {DerivationStep}
 */
function whatItSees(evaluation) {
  const { plan, inputs } = evaluation;
  const seen = `${capitalize(SENSITIVITY_NAMES[inputs.sensitivity])} data${inputs.untrusted ? ', outside content' : ''}`;
  // Say what a door could read only where screening can be used at all.
  const usable = plan.decisions.armor.availability.blocked === null;
  const readable = !plan.screenable.any
    ? " No door can read this agent's traffic."
    : usable
      ? " A door can read some of this agent's traffic."
      : '';
  /** @type {PartId[]} */
  const parts = ['armor', 'gatewayIn'];
  return {
    title: `${seen}: screening ${statusOf(evaluation, 'armor')}`,
    detail: `Front door ${statusOf(evaluation, 'gatewayIn')}.${readable}`,
    parts,
    inputs: ['sensitivity', 'untrusted', 'callers'],
    sources: sourcesOf(evaluation, parts),
  };
}

/**
 * Step 4: what the agent can do decides action rules.
 * @param {Evaluation} evaluation
 * @returns {DerivationStep}
 */
function whatItCanDo(evaluation) {
  const { plan, inputs } = evaluation;
  const decision = plan.decisions.governance;
  // The automatic reason opens by restating the input, which the title already says: show what follows it.
  const plain = decision.override === 'auto' && decision.availability.blocked === null;
  const [first = '', second] = sentences(decision.why);
  return {
    title: `${capitalize(ACTION_NAMES[inputs.actions])}: action rules ${statusOf(evaluation, 'governance')}`,
    detail: plain && second ? second : first,
    parts: ['governance'],
    inputs: ['actions'],
    sources: sourcesOf(evaluation, ['governance']),
  };
}

/**
 * Step 5: how the agent signs in to outside services decides the vault.
 * @param {Evaluation} evaluation
 * @returns {DerivationStep}
 */
function howItSignsIn(evaluation) {
  const { plan, inputs } = evaluation;
  return {
    title: `${CREDS_WORDS[inputs.creds]}: vault ${statusOf(evaluation, 'auth')}`,
    detail: firstSentence(plan.decisions.auth.why),
    parts: ['auth'],
    inputs: ['creds'],
    sources: sourcesOf(evaluation, ['auth']),
  };
}

/**
 * Step 6: what the parts chosen so far depend on.
 * @param {Evaluation} evaluation
 * @returns {DerivationStep}
 */
function whatTheyDependOn(evaluation) {
  const { plan } = evaluation;
  const identity = plan.decisions.identity;
  const neededBy = identity.included && identity.neededBy.length > 0 ? `: needed by ${joinList(identity.neededBy.map((part) => PART_IN_SENTENCE[part]))}` : '';
  /** @type {PartId[]} */
  const parts = ['identity', 'telemetry'];
  return {
    title: `Own identity ${statusOf(evaluation, 'identity')}${neededBy}; activity records ${statusOf(evaluation, 'telemetry')}`,
    detail: firstSentence(identity.why),
    parts,
    inputs: ['env'],
    sources: sourcesOf(evaluation, parts),
  };
}

/**
 * How the plan was worked out: six steps with live values.
 * @param {Evaluation} evaluation
 * @returns {DerivationStep[]}
 */
export function derivation(evaluation) {
  return [
    whereItRuns(evaluation),
    whatItReaches(evaluation),
    whatItSees(evaluation),
    whatItCanDo(evaluation),
    howItSignsIn(evaluation),
    whatTheyDependOn(evaluation),
  ];
}

/**
 * The browser tab's title.
 * @param {Evaluation} evaluation
 * @returns {string}
 */
export function pageTitle(evaluation) {
  const { needed, stepsLeft } = headline(evaluation);
  return `${needed} of 9 control services, ${plural(stepsLeft, 'step')} \u00b7 ${APP_NAME}`;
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
 * The text behind "Copy summary": the sentence, the control services in the plan with any concerns, the link.
 * @param {Evaluation} evaluation
 * @param {string} url
 * @returns {string}  three lines
 */
export function planSummary(evaluation, url) {
  const { plan, inputs } = evaluation;
  const included = PART_IDS.filter((part) => plan.decisions[part].included).map(lowerName);
  const names = included.length > 0 ? `: ${joinList(included)}` : '';
  return [
    sentenceText(inputs),
    `${plan.counts.needed} of 9 control services in the plan${names}. ${concerns(evaluation)}`,
    url,
  ].join('\n');
}
