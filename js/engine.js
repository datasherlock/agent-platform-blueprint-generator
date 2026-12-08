// @ts-check
/**
 * The decision rules (SPEC section 5). `plan(inputs)` is pure and works in four passes:
 *   1. what can be used with this host, region and framework (availability),
 *   2. what the inputs call for (the W- rules),
 *   3. overrides, dependencies (D- rules) and follow-ons (F- rules),
 *   4. the result: one Decision per part, the request path, the destination rows and their covers.
 *
 * Every rule has an id, carried in `Decision.rule` and named by a test. Product names come from names.js.
 */
import { HAVE_PARTS, PART_IDS, REGIONS, overrideKey } from './fields.js';
import {
  CALLER_WORDS,
  DEST_NODES,
  PART_IN_SENTENCE,
  PART_NAMES,
  PRODUCT,
  SENSITIVITY_NAMES,
  STAGE_WORDS,
  capitalize,
  count,
  hostLabel,
  hostShort,
  joinWords,
} from './names.js';
import { sourceFor } from './sources.js';

/**
 * @typedef {import('./types.js').Inputs} Inputs
 * @typedef {import('./types.js').InputKey} InputKey
 * @typedef {import('./types.js').PartId} PartId
 * @typedef {import('./types.js').Host} Host
 * @typedef {import('./types.js').Stage} Stage
 * @typedef {import('./types.js').Status} Status
 * @typedef {import('./types.js').Basis} Basis
 * @typedef {import('./types.js').Override} Override
 * @typedef {import('./types.js').SourceId} SourceId
 * @typedef {import('./types.js').Availability} Availability
 * @typedef {import('./types.js').Decision} Decision
 * @typedef {import('./types.js').Plan} Plan
 * @typedef {import('./types.js').Hop} Hop
 * @typedef {import('./types.js').NodeId} NodeId
 * @typedef {import('./types.js').Cover} Cover
 * @typedef {import('./types.js').Destination} Destination
 * @typedef {import('./types.js').DestKind} DestKind
 * @typedef {Plan['screenable']} Screenable
 *
 * @typedef {{ wanted: 'needed'|'optional'|'notNeeded', tier: Basis, rule: string, why: string, sources: SourceId[] }} Want
 * @typedef {{ rule: string, part: PartId, needs: PartId, text: string, sources: SourceId[] }} Requirement
 */

/** Every rule id of SPEC section 5. A test exists for each. */
export const RULE_IDS = Object.freeze([
  'A-REG-GW', 'A-REG-HOST', 'A-REG-ARM', 'A-REG-GOV', 'A-REG-ID', 'A-FW-AUTH', 'A-STAGE',
  'W-ID-1', 'W-ID-2', 'W-ID-3', 'W-OUT-1', 'W-OUT-2', 'W-ARM-1', 'W-ARM-2', 'W-ARM-3', 'W-IN-1', 'W-IN-2',
  'W-GOV-1', 'W-GOV-2', 'W-AUTH-1', 'W-AUTH-2', 'W-AUTH-3', 'W-TEL-1', 'W-TEL-2', 'W-TEL-3',
  'D-GW-ID', 'D-OUT-ACC', 'D-GOV', 'D-AUTH-ID', 'D-AUTH-REG', 'D-ARM',
  'F-ACC-1', 'F-ACC-2', 'F-REG-1', 'F-REG-2',
]);

/** The Pass 2 rules that want a part in the plan. Used by the checks to tell "wanted but blocked". */
export const WANTS_NEEDED = Object.freeze([
  'W-ID-1', 'W-ID-2', 'W-OUT-1', 'W-ARM-1', 'W-IN-1', 'W-AUTH-1', 'W-AUTH-2', 'W-TEL-1', 'W-TEL-2', 'W-TEL-3',
]);

// ---------------------------------------------------------------------------------------------------------
// Region lists. Each list is checked by a test against the claim, quote or note of the fact named.
// ---------------------------------------------------------------------------------------------------------

/** @type {readonly { rule: string, fact: SourceId, regions: readonly string[] }[]} */
export const REGION_LISTS = Object.freeze([
  { rule: 'A-REG-GW', fact: 'loc-gateway-excluded', regions: ['asia-east2', 'asia-northeast3', 'asia-southeast2'] },
  { rule: 'A-REG-HOST:cloudrun', fact: 'gwh-run-regions', regions: ['europe-west1', 'us-central1'] },
  { rule: 'A-REG-HOST:gke', fact: 'gwh-gke-regions', regions: ['europe-west1', 'us-central1'] },
  {
    rule: 'A-REG-ARM',
    fact: 'arm-regions',
    regions: [
      'asia-northeast1', 'asia-northeast3', 'asia-south1', 'asia-southeast1', 'australia-southeast2',
      'northamerica-northeast2', 'us-central1', 'us-east1', 'us-east4', 'us-west1', 'southamerica-east1',
      'europe-southwest1', 'europe-west1', 'europe-west2', 'europe-west3', 'europe-west4', 'europe-west9',
    ],
  },
  {
    rule: 'A-REG-GOV',
    fact: 'gov-regions',
    regions: ['us-central1', 'us-east1', 'us-east4', 'us-west1', 'europe-southwest1', 'europe-west1', 'europe-west4', 'europe-west8'],
  },
  { rule: 'A-REG-ID', fact: 'id-regions', regions: ['europe-west6', 'europe-west8'] },
]);

/** @param {string} rule */
function regionList(rule) {
  const list = REGION_LISTS.find((entry) => entry.rule === rule);
  if (!list) throw new Error(`No region list for ${rule}`);
  return list;
}

// ---------------------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------------------

/** Parts whose name in a sentence is plural: "action rules are ...". */
const PLURAL = new Set(/** @type {PartId[]} */ (['access', 'governance', 'telemetry']));

/** @param {PartId} part */
const isAre = (part) => (PLURAL.has(part) ? 'are' : 'is');

/** @param {PartId} part */
const inSentence = (part) => PART_IN_SENTENCE[part];

/** @param {PartId} part */
const startOfSentence = (part) => capitalize(PART_IN_SENTENCE[part]);

/**
 * @param {Inputs} inputs
 * @param {PartId} part
 * @returns {Override}
 */
function overrideOf(inputs, part) {
  const key = overrideKey(part);
  return key ? /** @type {Override} */ (inputs[key]) : 'auto';
}

/** @param {Inputs} inputs */
const isSensitive = (inputs) => inputs.sensitivity === 'personal' || inputs.sensitivity === 'regulated';

/**
 * Tool servers + other agents + outside APIs + an outside model.
 * @param {Inputs} inputs
 */
export function destinationCount(inputs) {
  return inputs.mcpServers + inputs.otherAgents + inputs.apis + (inputs.model === 'external' ? 1 : 0);
}

/**
 * What screening on a door can read of this agent's traffic (ARM-2, ARM-3).
 * @param {Inputs} inputs
 * @returns {Screenable}
 */
export function screenableFor(inputs) {
  const s = {
    // Scheduled jobs are out: your own system writes the message. Gemini Enterprise is out: no page says
    // such calls pass a front door (c-ge-ingress).
    in: (inputs.callers === 'app' || inputs.callers === 'agents') && inputs.framework === 'adk' && inputs.host === 'runtime',
    mcp: inputs.mcpServers > 0,
    a2a: inputs.otherAgents > 0,
    model: inputs.model === 'external',
  };
  return { ...s, any: s.in || s.mcp || s.a2a || s.model };
}

/** @param {SourceId[][]} lists */
function union(...lists) {
  return [...new Set(lists.flat())];
}

// ---------------------------------------------------------------------------------------------------------
// Pass 1: what can be used here
// ---------------------------------------------------------------------------------------------------------

/**
 * @typedef {Object} HostCell
 * @property {Stage} [stage]            absent: the documentation does not describe the part on this host
 * @property {SourceId[]} sources
 * @property {string} [tail]            a clause added to the stage sentence
 * @property {string} [silent]          what the documentation does describe, where it is silent on this part
 * @property {SourceId[]} [disagrees]
 */

/** SPEC 5.1, the host table. @type {Record<Exclude<PartId, 'access'>, Record<Host, HostCell>>} */
const HOST_TABLE = {
  identity: {
    runtime: { stage: 'ga', sources: ['id-ga', 'id-status-ga'], disagrees: ['id-status-preview-label'] },
    cloudrun: { stage: 'unstated', sources: ['id-hosts-list', 'id-cloud-run-flag'] },
    gke: { stage: 'unstated', sources: ['id-hosts-list', 'id-gke-annotation'] },
    other: { stage: 'limited', sources: ['id-cross-cloud'] },
  },
  gatewayOut: {
    runtime: { stage: 'ga', sources: ['gw-ga', 'gwh-runtime-both'] },
    cloudrun: { stage: 'limited', sources: ['gwh-run-egress-limited', 'gwh-run-own-infra'], tail: 'you run the proxy' },
    gke: { stage: 'preview', sources: ['gwh-gke-preview', 'gwh-gke-swp-required'], tail: 'you run the proxy' },
    other: { stage: 'limited', sources: ['gwh-xc-limited', 'gwh-xc-you-run'], tail: 'you run the gateways' },
  },
  gatewayIn: {
    runtime: { stage: 'ga', sources: ['gw-ga', 'gw-ingress-methods'] },
    cloudrun: { stage: 'preview', sources: ['gwh-run-ingress-preview'] },
    gke: { stage: 'preview', sources: ['gwh-gke-regional-lb-only'] },
    other: { sources: ['gwh-xc-outbound'], silent: 'It describes only outbound traffic there.' },
  },
  registry: {
    runtime: { stage: 'ga', sources: ['reg-ga', 'reg-auto-runtime'], tail: 'the agent is listed automatically' },
    cloudrun: { stage: 'ga', sources: ['reg-ga', 'reg-auto-optin'], tail: 'the agent is listed only with a deploy flag' },
    gke: { stage: 'ga', sources: ['reg-ga', 'reg-auto-optin'], tail: 'the agent is listed only with a label' },
    other: { stage: 'ga', sources: ['reg-ga', 'reg-manual-when'], tail: 'the agent is listed by hand' },
  },
  armor: {
    runtime: { stage: 'ga', sources: ['arm-gw-ga'], tail: 'attached to a door' },
    cloudrun: { stage: 'limited', sources: ['arm-host-cloud-run'] },
    gke: { stage: 'preview', sources: ['arm-host-gke'] },
    other: { stage: 'limited', sources: ['arm-host-cross-cloud'] },
  },
  governance: {
    runtime: { stage: 'preview', sources: ['gov-preview'] },
    cloudrun: { sources: ['gov-needs-both'] },
    gke: { sources: ['gov-needs-both'] },
    other: { sources: ['gov-needs-both'] },
  },
  auth: {
    runtime: { stage: 'preview', sources: ['am-status-preview', 'am-api-preview'], disagrees: ['id-regions'] },
    cloudrun: { sources: ['am-status-preview'] },
    gke: { sources: ['am-status-preview'] },
    other: { sources: ['am-status-preview'] },
  },
  telemetry: {
    runtime: { stage: 'ga', sources: ['obs-ga'] },
    cloudrun: { stage: 'unstated', sources: ['obs-adk-builtin-otel'], silent: 'Set-up specific to this host is not in the documentation.' },
    gke: { stage: 'unstated', sources: ['obs-adk-builtin-otel'], silent: 'Set-up specific to this host is not in the documentation.' },
    other: { stage: 'limited', sources: ['obs-cross-cloud-limited-preview'], tail: 'it has a separate set-up' },
  },
};

/** @param {Stage} stage */
const isPreview = (stage) => stage === 'preview' || stage === 'limited';

/**
 * The region rule that blocks a part in this region, if any.
 * @param {Exclude<PartId, 'access'>} part
 * @param {Inputs} inputs
 * @returns {{ rule: string, fact: SourceId, extra: SourceId[], text: string } | null}
 */
function regionBlock(part, inputs) {
  const { host, region } = inputs;
  const name = startOfSentence(part);
  if (part === 'gatewayIn' || part === 'gatewayOut') {
    if (host === 'runtime') {
      const list = regionList('A-REG-GW');
      if (list.regions.includes(region)) {
        return { rule: 'A-REG-GW', fact: list.fact, extra: [], text: `${name} is not offered in ${region}.` };
      }
    } else if (host === 'cloudrun' || host === 'gke') {
      const list = regionList(`A-REG-HOST:${host}`);
      if (!list.regions.includes(region)) {
        return {
          rule: 'A-REG-HOST',
          fact: list.fact,
          extra: [],
          text: `${name} is not offered in ${region}. On ${hostShort(host)} it is offered in ${joinWords([...list.regions])} only.`,
        };
      }
    }
  }
  if (part === 'armor') {
    const list = regionList('A-REG-ARM');
    if (!list.regions.includes(region)) {
      return {
        rule: 'A-REG-ARM',
        fact: list.fact,
        extra: ['arm-same-region'],
        text: `${name} is not offered in ${region}. The screening template and the door share one region.`,
      };
    }
  }
  if (part === 'governance') {
    const list = regionList('A-REG-GOV');
    if (!list.regions.includes(region)) {
      return { rule: 'A-REG-GOV', fact: list.fact, extra: [], text: `${name} are not offered in ${region}. They are offered in eight regions.` };
    }
  }
  return null;
}

/**
 * @param {Exclude<PartId, 'access'>} part
 * @param {Inputs} inputs
 * @returns {Availability}
 */
function availabilityOfPart(part, inputs) {
  const { host, region, framework } = inputs;
  const cell = HOST_TABLE[part][host];
  const where = hostShort(host);
  const disagrees = cell.disagrees ?? [];

  if (!cell.stage) {
    return {
      stage: 'unstated',
      blocked: 'host',
      text: `The documentation does not describe ${inSentence(part)} on ${where}.${cell.silent ? ` ${cell.silent}` : ''}`,
      sources: cell.sources,
      disagrees,
    };
  }

  let stage = cell.stage;
  let sources = cell.sources;
  let text =
    stage === 'unstated'
      ? `The documentation gives no launch stage for ${inSentence(part)} on ${where}.${cell.silent ? ` ${cell.silent}` : ''}`
      : `${capitalize(STAGE_WORDS[stage])} on ${where}${cell.tail ? `; ${cell.tail}` : ''}.`;

  // A-REG-ID: the locations page marks two of the planner's regions Preview for identity and the vault.
  if (part === 'identity' || part === 'auth') {
    const list = regionList('A-REG-ID');
    if (list.regions.includes(region)) {
      sources = union(sources, [list.fact]);
      if (stage === 'ga' || stage === 'unstated') {
        stage = 'preview';
        text = `${capitalize(STAGE_WORDS.preview)} in ${region}.`;
      }
    }
  }

  // A-FW-AUTH
  if (part === 'auth') {
    sources = union(sources, ['am-adk-version']);
    if (framework !== 'adk') {
      return {
        stage,
        blocked: 'framework',
        text: `The documentation describes the vault only for ${PRODUCT.adk} agents (version 1.29.0 or later).`,
        sources,
        disagrees,
      };
    }
    text = `${capitalize(STAGE_WORDS[stage])} on ${where}, for ${PRODUCT.adk} agents.`;
  }

  const block = regionBlock(part, inputs);
  if (block) {
    return { stage, blocked: 'region', text: block.text, sources: union([block.fact], block.extra), disagrees };
  }

  // A-STAGE
  if (!inputs.allowPreview && isPreview(stage)) {
    return {
      stage,
      blocked: 'gaOnly',
      text: `${capitalize(STAGE_WORDS[stage])} here; you asked for generally available features only.`,
      sources,
      disagrees,
    };
  }

  return { stage, blocked: null, text, sources, disagrees };
}

/**
 * Pass 1 for one part: its launch stage with this host and region, or the reason it cannot be used.
 * @param {PartId} part
 * @param {Inputs} inputs
 * @returns {Availability}
 */
export function availability(part, inputs) {
  if (part !== 'access') return availabilityOfPart(part, inputs);

  // Access rules are enforced at the exit door, so they follow it.
  const door = availabilityOfPart('gatewayOut', inputs);
  const onRuntime = inputs.host === 'runtime';
  /** @type {SourceId[]} */
  const own = onRuntime ? ['uap-status-egress-ga', 'uap-ga'] : inputs.host === 'other' ? ['uap-status-egress-ga', 'uap-wif-principals'] : ['uap-status-egress-ga'];
  /** @type {SourceId[]} */
  const disagrees = ['uap-status-feature-preview'];
  if (door.blocked) {
    return {
      stage: door.stage,
      blocked: 'needs',
      text: `Access rules are enforced at the exit door. ${door.text}`,
      sources: union(own, door.sources),
      disagrees,
    };
  }
  if (onRuntime) {
    return {
      stage: 'ga',
      blocked: null,
      text: `${capitalize(STAGE_WORDS.ga)} on ${hostShort('runtime')}, for rules that only allow outbound calls.`,
      sources: own,
      disagrees,
    };
  }
  return {
    stage: door.stage,
    blocked: null,
    text: `Access rules follow their exit door. ${door.text}`,
    sources: union(own, door.sources),
    disagrees,
  };
}

/**
 * The first region in REGIONS order with the same prefix (us, europe, asia, ...) where the part is not
 * blocked by region; us-central1 if there is none.
 * @param {PartId} part
 * @param {Inputs} inputs
 * @returns {string}
 */
export function fallbackRegion(part, inputs) {
  const target = part === 'access' ? 'gatewayOut' : part;
  const prefix = inputs.region.split('-')[0];
  const match = REGIONS.find(
    (region) => region.split('-')[0] === prefix && availabilityOfPart(target, { ...inputs, region }).blocked !== 'region',
  );
  return match ?? 'us-central1';
}

// ---------------------------------------------------------------------------------------------------------
// Pass 2: what the inputs call for
// ---------------------------------------------------------------------------------------------------------

/**
 * What screening could read, as words for a reason.
 * @param {Screenable} screenable
 */
function screenableWords(screenable) {
  const list = [];
  if (screenable.in) list.push('messages from callers');
  if (screenable.mcp) list.push('tool-server calls');
  if (screenable.a2a) list.push('calls to other agents');
  if (screenable.model) list.push('calls to the outside model');
  return joinWords(list);
}

/**
 * True when rule W-ARM-1 applies: something sensitive or from outside, and a door could read some of it.
 * @param {Inputs} inputs
 * @param {Screenable} screenable
 */
function armorWanted(inputs, screenable) {
  return (isSensitive(inputs) || inputs.untrusted) && screenable.any;
}

/**
 * @param {Inputs} inputs
 * @param {Screenable} screenable
 * @param {Record<PartId, Availability>} avail
 * @returns {Record<Exclude<PartId, 'registry'|'access'>, Want>}
 */
function wants(inputs, screenable, avail) {
  const { env, host, framework } = inputs;
  const n = destinationCount(inputs);
  const sensitive = isSensitive(inputs);
  const runtime = PRODUCT.runtime;

  /** @type {Want} */
  let identity;
  if (env === 'trying') {
    identity = {
      wanted: 'optional',
      tier: 'convention',
      rule: 'W-ID-3',
      why: 'Enough to try things out without it. An agent created without its own identity has to be created again to get a door or action rules.',
      sources: ['c-trying', 'gw-identity-not-retro'],
    };
  } else if (host === 'runtime') {
    identity = {
      wanted: 'needed',
      tier: 'recommended',
      rule: 'W-ID-1',
      why: 'Without it the agent runs as the default account, shared with every other agent that also uses it. Anything granted to that account is open to all of them.',
      sources: ['id-least-access', 'rt-id-default-shared-risk'],
    };
  } else {
    identity = {
      wanted: 'needed',
      tier: 'recommended',
      rule: 'W-ID-2',
      why: 'Its own identity lets access be granted to this agent alone, and no other workload shares it.',
      sources: ['id-own-id', 'id-not-shared'],
    };
  }

  /** @type {Want} */
  const gatewayOut =
    n > 0 && (env === 'production' || sensitive)
      ? {
          wanted: 'needed',
          tier: 'convention',
          rule: 'W-OUT-1',
          why: `The agent calls ${count(n, 'thing')} beyond its model. An exit door blocks every call you have not allowed.`,
          sources: ['c-egress-when', 'gw-door', 'gw-egress-default-deny'],
        }
      : {
          wanted: 'optional',
          tier: 'convention',
          rule: 'W-OUT-2',
          why: 'Nothing you described calls for an exit door yet. Add one when the agent calls tools in production.',
          sources: ['c-egress-when', 'gw-door'],
        };

  /** @type {Want} */
  let armor;
  if (armorWanted(inputs, screenable)) {
    const sees = [];
    if (sensitive) sees.push(`sees ${SENSITIVITY_NAMES[inputs.sensitivity]} data`);
    if (inputs.untrusted) sees.push('reads outside content');
    armor = {
      wanted: 'needed',
      tier: 'convention',
      rule: 'W-ARM-1',
      why: `The agent ${joinWords(sees)}. Screening looks for leaked data and hidden instructions in ${screenableWords(screenable)}.`,
      sources: ['c-screen-when', 'arm-screens'],
    };
  } else if (sensitive || inputs.untrusted) {
    armor = {
      wanted: 'optional',
      tier: 'recommended',
      rule: 'W-ARM-2',
      why: `Screening on a door would not read any of this agent's traffic. It covers tool-server calls, some agent-to-agent calls, outside models in one format, and messages to ${PRODUCT.adk} agents on ${runtime}.`,
      sources: ['arm-egress-mcp', 'arm-egress-llm-openai', 'arm-ingress-non-adk'],
    };
  } else {
    armor = {
      wanted: 'optional',
      tier: 'convention',
      rule: 'W-ARM-3',
      why: 'Nothing you described calls for screening. It can be attached to a door later.',
      sources: ['c-screen-when', 'arm-screens'],
    };
  }

  // W-IN-1 holds only while screening will really be there to attach: a front door with nothing attached
  // lets everything through, so it is not put in the plan for screening that is ruled out or left out.
  const screeningComes = armor.rule === 'W-ARM-1' && !avail.armor.blocked && inputs.ov_armor !== 'off';
  /** @type {Want} */
  let gatewayIn;
  if (screeningComes && screenable.in) {
    gatewayIn = {
      wanted: 'needed',
      tier: 'recommended',
      rule: 'W-IN-1',
      why: 'Messages from callers and replies to them are screened at a front door.',
      sources: ['gw-screen-stops', 'gw-screens-reply', 'arm-ingress-streamquery-only'],
    };
  } else {
    const ge = inputs.callers === 'ge';
    gatewayIn = {
      wanted: 'optional',
      tier: 'recommended',
      rule: 'W-IN-2',
      why:
        'A front door with nothing attached lets everything through. It earns its place only when content screening is attached.' +
        (ge ? ` No page read says whether a call from ${PRODUCT.ge} passes an agent's front door.` : ''),
      sources: ge ? ['gw-ingress-open-by-default', 'az-ingress-one-policy', 'c-ge-ingress'] : ['gw-ingress-open-by-default', 'az-ingress-one-policy'],
    };
  }

  /** @type {Want} */
  const governance =
    inputs.actions === 'write'
      ? {
          wanted: 'optional',
          tier: 'convention',
          rule: 'W-GOV-1',
          why: 'The agent can change things. Action rules can check each proposed action against rules you write. They are in Preview and need network set-up, so the choice is yours.',
          sources: ['c-rules-when', 'gov-every-action', 'gov-preview'],
        }
      : {
          wanted: 'notNeeded',
          tier: 'convention',
          rule: 'W-GOV-2',
          why: 'The agent only reads. Action rules matter once it can send, pay or update.',
          sources: ['c-rules-when', 'gov-only-tool-calls'],
        };

  /** @type {Want} */
  let auth;
  if (inputs.creds === 'own') {
    auth = {
      wanted: 'needed',
      tier: 'recommended',
      rule: 'W-AUTH-1',
      why: "Outside services want a key or an app sign-in. The vault holds them, so they are not in the agent's code.",
      sources: ['am-what', 'am-api-key-when', 'am-2lo-when'],
    };
  } else if (inputs.creds === 'user') {
    auth = {
      wanted: 'needed',
      tier: 'recommended',
      rule: 'W-AUTH-2',
      why: "The agent acts as the person who asked. The vault obtains that person's consent and sign-in; the agent's code never sees it.",
      sources: ['am-3lo-when', 'id-consented-token', 'id-no-raw-password'],
    };
  } else {
    auth = {
      wanted: 'notNeeded',
      tier: 'recommended',
      rule: 'W-AUTH-3',
      why: 'No outside service needs a stored key. For Google Cloud the agent uses its own identity.',
      sources: ['am-what', 'id-oidc-external'],
    };
  }

  /** @type {Want} */
  let telemetry;
  if (framework === 'adk' && host === 'runtime') {
    telemetry = {
      wanted: 'needed',
      tier: 'recommended',
      rule: 'W-TEL-1',
      why: `Already on for a new ${PRODUCT.adk} agent on ${runtime}. The plan sets the switch explicitly.`,
      sources: ['obs-default-on-tracing', 'obs-env-telemetry'],
    };
  } else if ((framework === 'langchain' || framework === 'langgraph') && host === 'runtime') {
    telemetry = {
      wanted: 'needed',
      tier: 'recommended',
      rule: 'W-TEL-2',
      why: 'One setting turns records on for this framework. Without them the dashboards and traces stay empty.',
      sources: ['obs-needs-setup', 'obs-langchain-flag', 'obs-langgraph-flag'],
    };
  } else {
    telemetry = {
      wanted: 'needed',
      tier: 'recommended',
      rule: 'W-TEL-3',
      why: `This agent has to send its own records (${PRODUCT.otel}). Without them the dashboards and traces stay empty.`,
      sources: ['obs-needs-setup', 'obs-custom-otel'],
    };
  }

  return { identity, gatewayOut, armor, gatewayIn, governance, auth, telemetry };
}

// ---------------------------------------------------------------------------------------------------------
// Pass 3: overrides, dependencies, follow-ons
// ---------------------------------------------------------------------------------------------------------

/**
 * The D- rules of SPEC 5.3: what a part cannot work without, for these inputs.
 * @param {PartId} part
 * @param {Inputs} inputs
 * @param {Screenable} [screenable]
 * @returns {Requirement[]}
 */
export function requirements(part, inputs, screenable = screenableFor(inputs)) {
  /** @type {Requirement[]} */
  const out = [];
  if (part === 'gatewayIn' || part === 'gatewayOut') {
    out.push({
      rule: 'D-GW-ID',
      part,
      needs: 'identity',
      text: 'An agent placed behind a door has to have its own identity. The service rejects it otherwise.',
      sources: ['gw-needs-identity', 'gw-identity-enforced'],
    });
  }
  if (part === 'gatewayOut') {
    out.push({
      rule: 'D-OUT-ACC',
      part,
      needs: 'access',
      text: 'An exit door with no access rule attached blocks every call.',
      sources: ['gw-egress-default-deny', 'az-v2-needs-uap'],
    });
  }
  if (part === 'governance') {
    /** @type {SourceId[]} */
    const sources = ['gov-needs-both', 'gov-connect', 'gov-model-paths'];
    const text = 'Action rules cover only an agent created with both its own identity and a door.';
    out.push({ rule: 'D-GOV', part, needs: 'gatewayOut', text, sources });
    out.push({ rule: 'D-GOV', part, needs: 'identity', text, sources });
  }
  if (part === 'auth') {
    out.push({
      rule: 'D-AUTH-ID',
      part,
      needs: 'identity',
      text: 'The agent signs in to the vault with its own identity.',
      sources: ['id-agent-authenticates'],
    });
    if (inputs.mcpServers > 0) {
      out.push({
        rule: 'D-AUTH-REG',
        part,
        needs: 'registry',
        text: 'A vault entry is tied to a tool server through entries in the approved list.',
        sources: ['reg-binding-auth'],
      });
    }
  }
  if (part === 'armor') {
    /** @type {SourceId[]} */
    const sources = ['arm-screens', 'az-cmd-ma-policy'];
    const text = 'Screening works only where it is attached to a door.';
    // It never asks for a door that would read nothing.
    if (screenable.mcp || screenable.a2a || screenable.model) out.push({ rule: 'D-ARM', part, needs: 'gatewayOut', text, sources });
    if (screenable.in) out.push({ rule: 'D-ARM', part, needs: 'gatewayIn', text, sources });
  }
  return out;
}

/**
 * Steps 1 to 3 of Pass 3: which parts end up in the plan.
 * @param {Inputs} inputs
 * @param {Record<PartId, Availability>} avail
 * @param {Record<Exclude<PartId, 'registry'|'access'>, Want>} want
 * @param {Screenable} screenable
 * @returns {Record<PartId, boolean>}
 */
function resolve(inputs, avail, want, screenable) {
  const included = /** @type {Record<PartId, boolean>} */ ({});
  // Step 1: overrides.
  for (const part of PART_IDS) {
    const ov = overrideOf(inputs, part);
    if (avail[part].blocked) included[part] = false;
    else if (ov === 'on') included[part] = true;
    else if (ov === 'off') included[part] = false;
    else included[part] = part === 'registry' || part === 'access' ? false : want[part].wanted === 'needed';
  }
  // Steps 2 and 3: dependencies and follow-ons, until nothing changes.
  for (let changed = true; changed; ) {
    changed = false;
    for (const part of PART_IDS) {
      if (!included[part]) continue;
      for (const req of requirements(part, inputs, screenable)) {
        if (!included[req.needs] && overrideOf(inputs, req.needs) === 'auto' && !avail[req.needs].blocked) {
          included[req.needs] = true;
          changed = true;
        }
      }
    }
    // F-REG-1
    if (included.gatewayOut && destinationCount(inputs) > 0 && inputs.ov_registry === 'auto' && !included.registry && !avail.registry.blocked) {
      included.registry = true;
      changed = true;
    }
  }
  return included;
}

/**
 * @param {Inputs} inputs
 * @returns {{ avail: Record<PartId, Availability>, want: Record<Exclude<PartId, 'registry'|'access'>, Want>, screenable: Screenable, included: Record<PartId, boolean> }}
 */
function passes(inputs) {
  const screenable = screenableFor(inputs);
  const avail = /** @type {Record<PartId, Availability>} */ ({});
  for (const part of PART_IDS) avail[part] = availability(part, inputs);
  const want = wants(inputs, screenable, avail);
  return { avail, want, screenable, included: resolve(inputs, avail, want, screenable) };
}

/** @type {Record<PartId, InputKey[]>} */
const DECIDED_BY = {
  identity: ['env', 'host'],
  gatewayIn: ['callers', 'sensitivity', 'untrusted'],
  gatewayOut: ['mcpServers', 'otherAgents', 'apis', 'model', 'env', 'sensitivity'],
  registry: ['mcpServers', 'otherAgents', 'apis'],
  access: ['mcpServers', 'otherAgents', 'apis'],
  armor: ['sensitivity', 'untrusted', 'mcpServers', 'otherAgents', 'model'],
  governance: ['actions'],
  auth: ['creds', 'framework'],
  telemetry: ['framework', 'host'],
};

/** @type {Record<Exclude<import('./types.js').Blocked, null>, InputKey[]>} */
const BLOCKED_BY = {
  host: ['host'],
  region: ['region'],
  framework: ['framework'],
  gaOnly: ['allowPreview'],
  needs: ['region', 'allowPreview'],
};

/**
 * The status a part has when it is not in the plan.
 * @param {Availability} avail
 * @param {'needed'|'optional'|'notNeeded'} wanted
 * @returns {Status}
 */
function statusWhenOut(avail, wanted) {
  if (avail.blocked) return 'unavailable';
  // Wanted, yet out: the user left it out, or something it depends on is missing. It would still work here.
  return wanted === 'needed' ? 'optional' : wanted;
}

// ---------------------------------------------------------------------------------------------------------
// Pass 4: the result
// ---------------------------------------------------------------------------------------------------------

/**
 * @param {Inputs} inputs
 * @returns {Plan}
 */
export function plan(inputs) {
  const { avail, want, screenable, included } = passes(inputs);
  const n = destinationCount(inputs);

  /** For each part: the included parts that cannot work without it. @type {Record<PartId, Requirement[]>} */
  const requiredBy = /** @type {Record<PartId, Requirement[]>} */ ({});
  for (const part of PART_IDS) requiredBy[part] = [];
  for (const part of PART_IDS) {
    if (!included[part]) continue;
    for (const req of requirements(part, inputs, screenable)) requiredBy[req.needs].push(req);
  }

  /**
   * What the rules say about a part before the user's own choice: a dependency, a follow-on or a Pass 2 rule.
   * @param {PartId} part
   * @returns {Want}
   */
  const base = (part) => {
    if (part === 'access') {
      return included.gatewayOut
        ? {
            wanted: 'needed',
            tier: 'required',
            rule: 'F-ACC-1',
            why: 'An exit door blocks everything until an access rule allows it.',
            sources: ['gw-egress-default-deny', 'az-v2-needs-uap'],
          }
        : {
            wanted: 'notNeeded',
            tier: 'required',
            rule: 'F-ACC-2',
            why: 'Access rules are enforced at the exit door. Without one there is nothing to enforce them.',
            sources: ['uap-bind-gateway', 'gw-registry-not-for-ingress'],
          };
    }
    const reqs = requiredBy[part];
    /** @type {Want | null} */
    let own = null;
    if (part === 'registry') {
      own =
        included.gatewayOut && n > 0
          ? {
              wanted: 'needed',
              tier: 'recommended',
              rule: 'F-REG-1',
              why:
                n === 1
                  ? 'Listing the destination is the recommended way to let access rules name it. An unlisted one needs a rule that spells out its address.'
                  : `Listing the ${n} destinations is the recommended way to let access rules name them. An unlisted one needs a rule that spells out its address.`,
              sources: ['gw-registry-recommended', 'reg-unregistered-needs-policy'],
            }
          : {
              wanted: 'optional',
              tier: 'recommended',
              rule: 'F-REG-2',
              why: `Nothing has to be listed.${inputs.host === 'runtime' ? ` On ${PRODUCT.runtime} the agent itself is listed automatically.` : ''}`,
              sources: inputs.host === 'runtime' ? ['reg-directory', 'reg-auto-runtime'] : ['reg-directory'],
            };
    } else {
      own = want[part];
    }
    const first = reqs[0];
    if (!first) return own;
    const dependents = [...new Set(reqs.map((req) => req.part))].map(inSentence);
    return {
      wanted: 'needed',
      tier: 'required',
      rule: first.rule,
      why: `${capitalize(joinWords(dependents))} cannot work without it.${own.wanted === 'needed' ? ` ${own.why}` : ''}`,
      sources: union(...reqs.map((req) => req.sources), own.wanted === 'needed' ? own.sources : []),
    };
  };

  /**
   * What the tool decides for a part with that part's own override back on automatic.
   * @param {PartId} part
   * @returns {Status}
   */
  const autoStatus = (part) => {
    const key = overrideKey(part);
    if (!key || inputs[key] === 'auto') {
      return included[part] ? 'needed' : statusWhenOut(avail[part], base(part).wanted);
    }
    const other = passes(/** @type {Inputs} */ ({ ...inputs, [key]: 'auto' }));
    if (other.included[part]) return 'needed';
    if (other.avail[part].blocked) return 'unavailable';
    // On automatic and still out: no rule wanted it and nothing in the plan depends on it.
    return part === 'registry' ? 'optional' : part === 'access' ? 'notNeeded' : other.want[part].wanted === 'needed' ? 'optional' : other.want[part].wanted;
  };

  const decisions = /** @type {Record<PartId, Decision>} */ ({});
  for (const part of PART_IDS) {
    const rule = base(part);
    const ov = overrideOf(inputs, part);
    const a = avail[part];
    const auto = autoStatus(part);
    /** @type {Status} */
    const status = included[part] ? 'needed' : statusWhenOut(a, rule.wanted);
    let basis = rule.tier;
    let why = rule.why;
    let sources = rule.sources;
    if (a.blocked) {
      why = rule.wanted === 'needed' ? `${a.text} ${rule.why}` : a.text;
      sources = union(a.sources, rule.sources);
    } else if (ov === 'on') {
      basis = 'chosen';
      why = `You chose to include this. ${rule.why}`;
    } else if (ov === 'off') {
      basis = 'chosen';
      why = auto === 'needed' ? `You chose to leave this out. This tool would include it: ${rule.why}` : `You chose to leave this out. ${rule.why}`;
    }
    const needs = requirements(part, inputs, screenable).map((req) => req.needs);
    if (part === 'access') needs.push('gatewayOut');
    const neededBy = [...new Set(requiredBy[part].map((req) => req.part))];
    if (part === 'gatewayOut' && included.access) neededBy.push('access');
    decisions[part] = {
      part,
      auto,
      status,
      included: included[part],
      override: ov,
      basis,
      rule: rule.rule,
      why,
      sources,
      availability: a,
      decidedBy: [...DECIDED_BY[part], ...(a.blocked ? BLOCKED_BY[a.blocked] : [])].filter((key, i, all) => all.indexOf(key) === i),
      needs: [...new Set(needs)],
      neededBy,
      have: HAVE_PARTS.includes(/** @type {import('./types.js').HavePart} */ (part)) && inputs.have.includes(/** @type {import('./types.js').HavePart} */ (part)),
    };
  }

  // Step 4 of Pass 3: where things sit.
  const armorOn = {
    in: included.armor && included.gatewayIn && screenable.in,
    out: included.armor && included.gatewayOut && (screenable.mcp || screenable.a2a || screenable.model),
  };
  const network = networkFor(inputs, included);
  const watchOnly = included.gatewayOut && !inputs.have.includes('gatewayOut');

  const counts = { needed: 0, optional: 0, notNeeded: 0, unavailable: 0, preview: 0, fixed: 0 };
  for (const part of PART_IDS) {
    const decision = decisions[part];
    counts[decision.status]++;
    if (decision.included && isPreview(decision.availability.stage)) counts.preview++;
  }
  counts.fixed = (included.identity ? 1 : 0) + (inputs.cmek ? 1 : 0) + (network.needed ? 1 : 0);

  /** @type {Plan} */
  const result = {
    inputs,
    decisions,
    screenable,
    armorOn,
    network,
    watchOnly,
    flow: [],
    destinations: destinationsFor(inputs, included, armorOn),
    destinationCount: n,
    counts,
  };
  result.flow = flowFor(result);
  return result;
}

/**
 * @param {Inputs} inputs
 * @param {Record<PartId, boolean>} included
 * @returns {Plan['network']}
 */
function networkFor(inputs, included) {
  if (!included.gatewayOut) {
    return { needed: false, why: 'No exit door, so there is no network link to prepare.', sources: ['gwn-internet-no-vpc'] };
  }
  const why = [];
  /** @type {SourceId[]} */
  const sources = [];
  if (inputs.privateDest) {
    why.push('Some destinations are on a private network, which the exit door reaches through a network link.');
    sources.push('gwn-when-vpc');
  }
  if (inputs.vpcsc) {
    why.push("The service perimeter is enforced on the door's traffic only through a network link.");
    sources.push('gwn-vpcsc-needs-vpc');
  }
  if (included.governance) {
    why.push('The exit door reaches the action-rules engine over a private network.');
    sources.push('gov-gateway-vpc');
  }
  if (!why.length) return { needed: false, why: 'Public destinations need no network set-up.', sources: ['gwn-internet-no-vpc'] };
  return { needed: true, why: why.join(' '), sources };
}

// ---------------------------------------------------------------------------------------------------------
// Destinations and what covers each (SPEC 5.5, 5.6)
// ---------------------------------------------------------------------------------------------------------

/**
 * @param {Inputs} inputs
 * @param {Record<PartId, boolean>} included
 * @param {Plan['armorOn']} armorOn
 * @returns {Destination[]}
 */
function destinationsFor(inputs, included, armorOn) {
  const door = included.gatewayOut;
  const rules = included.governance;

  /** @param {SourceId[]} sources @returns {Cover} */
  const allowed = (sources) =>
    door
      ? { mark: 'yes', text: 'An access rule in the plan allows this at the exit door.', sources }
      : { mark: 'no', text: 'No exit door, so nothing checks whether this call is allowed.', sources };

  /** @returns {Cover} */
  const judged = () =>
    rules
      ? { mark: 'yes', text: 'Each tool call the model proposes is judged first.', sources: ['gov-acts-on-reply'] }
      : { mark: 'no', text: "Nothing judges the model's proposed actions against your rules.", sources: ['gov-every-action'] };

  /** @returns {Cover} */
  const plainApi = () => ({
    mark: 'no',
    text: 'Plain API calls are not on the list of what screening reads at a door.',
    sources: ['arm-egress-mcp', 'arm-egress-llm-openai'],
  });

  /**
   * @param {string} text
   * @param {SourceId[]} sources
   * @returns {Cover}
   */
  const na = (text, sources) => ({ mark: 'na', text, sources });

  /** @type {Destination[]} */
  const rows = [];

  rows.push({
    kind: 'model',
    count: 1,
    label: inputs.model === 'external' ? 'Outside AI model' : 'AI model',
    covers: {
      allowed: allowed(['gw-llm-access']),
      screened:
        inputs.model === 'google'
          ? {
              mark: 'no',
              text: `Calls to ${PRODUCT.gemini} models are not screened at the door. A separate direct integration covers them, and it lets calls through if screening fails.`,
              sources: ['arm-egress-llm-openai', 'arm-direct-generatecontent', 'arm-direct-fail-open'],
            }
          : armorOn.out
            ? {
                mark: 'partly',
                text: `Only ${PRODUCT.openai}-format calls that are not streamed.`,
                sources: ['arm-egress-llm-openai', 'arm-egress-llm-no-streaming'],
              }
            : { mark: 'no', text: 'Nothing screens calls to the outside model.', sources: ['arm-egress-llm-openai', 'arm-egress-llm-no-streaming'] },
      judged: na('Action rules judge what the model proposes, not the call to the model.', ['gov-acts-on-reply']),
    },
    sources: ['model-gets-context', 'gw-llm-access'],
  });

  if (inputs.mcpServers > 0) {
    rows.push({
      kind: 'mcp',
      count: inputs.mcpServers,
      label: count(inputs.mcpServers, 'tool server'),
      covers: {
        allowed: allowed(['gw-outbound-checks']),
        screened: armorOn.out
          ? { mark: 'partly', text: 'Tool calls and their results; not streamed ones.', sources: ['arm-egress-mcp', 'arm-egress-mcp-streaming'] }
          : { mark: 'no', text: 'Nothing screens tool calls or their results.', sources: ['arm-egress-mcp', 'arm-egress-mcp-streaming'] },
        judged: judged(),
      },
      sources: ['gw-outbound-checks', 'id-tool-validates'],
    });
  }
  if (inputs.otherAgents > 0) {
    rows.push({
      kind: 'agent',
      count: inputs.otherAgents,
      label: count(inputs.otherAgents, 'other agent'),
      covers: {
        allowed: allowed(['gw-outbound-checks']),
        screened: armorOn.out
          ? { mark: 'partly', text: `Some agent-to-agent messages; not over ${PRODUCT.grpc}.`, sources: ['arm-egress-a2a', 'arm-egress-a2a-grpc'] }
          : { mark: 'no', text: 'Nothing screens messages to other agents.', sources: ['arm-egress-a2a', 'arm-egress-a2a-grpc'] },
        judged: judged(),
      },
      sources: ['gw-outbound-checks', 'id-tool-validates'],
    });
  }
  if (inputs.apis > 0) {
    rows.push({
      kind: 'api',
      count: inputs.apis,
      label: count(inputs.apis, 'outside API'),
      covers: { allowed: allowed(['gw-outbound-checks']), screened: plainApi(), judged: judged() },
      sources: ['gw-outbound-checks', 'id-tool-validates'],
    });
  }
  if (inputs.googleData) {
    rows.push({
      kind: 'google',
      count: 1,
      label: 'Google Cloud data',
      covers: { allowed: allowed(['gw-outbound-checks']), screened: plainApi(), judged: judged() },
      sources: ['gw-outbound-checks'],
    });
  }
  if (door) {
    rows.push({
      kind: 'platform',
      count: 1,
      label: 'Google services the agent itself needs',
      covers: {
        allowed: { mark: 'yes', text: "The plan's rules allow the Google addresses the agent itself calls.", sources: ['gw-essential-endpoints'] },
        screened: na('Screening is not for these calls.', ['gw-essential-endpoints']),
        judged: na('Action rules are not for these calls.', ['gw-essential-endpoints']),
      },
      sources: ['gw-essential-endpoints'],
    });
    rows.push({
      kind: 'blocked',
      count: 1,
      label: 'Anything else: blocked',
      covers: {
        allowed: na('No rule allows these, so the exit door blocks them.', ['gw-egress-default-deny']),
        screened: na('Blocked before any screening.', ['gw-egress-default-deny']),
        judged: na('Blocked before any action rule.', ['gw-egress-default-deny']),
      },
      sources: ['gw-egress-default-deny'],
    });
  }
  return rows;
}

// ---------------------------------------------------------------------------------------------------------
// The request path (SPEC 5.5)
// ---------------------------------------------------------------------------------------------------------

/**
 * @param {Plan} p  a plan with everything but `flow` filled in
 * @returns {Hop[]}
 */
function flowFor(p) {
  const { inputs, decisions, armorOn, screenable } = p;
  /** @param {PartId} part */
  const has = (part) => decisions[part].included;
  /** @param {DestKind} kind */
  const drawn = (kind) => p.destinations.some((row) => row.kind === kind);
  const doors = (has('gatewayIn') ? 1 : 0) + (has('gatewayOut') ? 1 : 0);

  /** @type {Hop[]} */
  const hops = [];

  hops.push({
    id: 'sign-in',
    nodes: ['caller'],
    part: null,
    active: true,
    title: 'Caller sends a request',
    text: inputs.callers === 'app' ? 'The person signs in to your app, and the app calls the agent.' : `${CALLER_WORDS[inputs.callers].subject} sends the agent a request.`,
    sources: inputs.callers === 'app' ? ['cust-signs-in'] : [],
  });

  hops.push({
    id: 'in-door',
    nodes: ['caller', 'gatewayIn'],
    part: 'gatewayIn',
    active: has('gatewayIn'),
    title: 'Through the front door',
    text: has('gatewayIn')
      ? 'The front door intercepts the request and runs the one policy attached to it.'
      : 'No front door: nothing extra stands between the caller and the agent.',
    sources: ['gw-ingress-methods', 'az-ingress-one-policy'],
  });

  hops.push({
    id: 'in-screen',
    nodes: ['armorIn'],
    part: 'armor',
    active: armorOn.in,
    title: 'Screen the message',
    text: armorOn.in ? 'Screening reads the message. On a block the caller gets an error and the request ends.' : 'Nothing screens the incoming message.',
    sources: ['gw-screen-stops', 'gw-allow-forwards'],
  });

  hops.push({
    id: 'run',
    nodes: ['agent'],
    part: null,
    active: true,
    title: 'Agent starts work',
    text: `The agent runs on ${hostLabel(inputs.host)}.`,
    sources: inputs.host === 'runtime' ? ['rt-managed'] : [],
  });

  hops.push({
    id: 'model-ask',
    nodes: has('gatewayOut') ? ['agent', 'gatewayOut', 'dest:model'] : ['agent', 'dest:model'],
    part: null,
    active: true,
    title: 'Ask the model',
    text: `The agent sends the request and its tool list to its AI model${has('gatewayOut') ? ', through the exit door' : ''}.`,
    sources: has('gatewayOut') ? ['model-gets-context', 'gw-outbound'] : ['model-gets-context'],
  });

  hops.push({
    id: 'gov-check',
    nodes: ['dest:model', 'governance'],
    part: 'governance',
    active: has('governance'),
    title: 'Check the action',
    text: has('governance')
      ? 'The model proposes an action. Action rules judge it before the agent sees it; a denied action is removed.'
      : 'Nothing checks the proposed action against your rules.',
    sources: ['gov-acts-on-reply', 'gov-sends-to-engine', 'gov-removes-action'],
  });

  hops.push({
    id: 'as-itself',
    nodes: ['agent', 'identity'],
    part: 'identity',
    active: has('identity'),
    title: 'Act as itself',
    text: has('identity')
      ? 'The agent calls out under its own identity, which no other workload shares.'
      : inputs.host === 'runtime'
        ? 'The agent calls out as the default account, shared with other agents.'
        : 'The agent calls out without an identity of its own.',
    sources: has('identity') ? ['id-own-id', 'id-not-shared'] : inputs.host === 'runtime' ? ['rt-id-default-shared-risk'] : ['id-own-id'],
  });

  if (inputs.creds !== 'none') {
    hops.push({
      id: 'credential',
      nodes: ['auth'],
      part: 'auth',
      active: has('auth'),
      title: 'Attach the credential',
      text: has('auth')
        ? "The vault attaches the key or the person's sign-in. The agent's code never sees it."
        : "The agent's code handles the outside credential itself.",
      sources: ['id-attaches-credential', 'id-no-raw-password'],
    });
  }

  const listed = has('access') && has('registry');
  hops.push({
    id: 'out-check',
    nodes: ['gatewayOut', 'access', 'registry'],
    part: 'access',
    active: has('access'),
    title: 'Is this allowed?',
    text: !has('access')
      ? 'Nothing limits where the agent calls.'
      : listed
        ? 'The exit door checks the access rules, then the approved list. No matching rule, no call.'
        : 'The exit door checks the access rules. No matching rule, no call.',
    sources: listed ? ['gw-outbound-checks', 'gw-queries-registry', 'gw-blocked-by-default'] : ['gw-outbound-checks', 'gw-blocked-by-default'],
  });

  const reads = [];
  /** @type {SourceId[]} */
  const readSources = ['arm-screens'];
  if (screenable.mcp) {
    reads.push('tool-server calls and what comes back');
    readSources.push('arm-egress-mcp');
  }
  if (screenable.a2a) {
    reads.push('some messages to other agents');
    readSources.push('arm-egress-a2a');
  }
  if (screenable.model) {
    reads.push('some calls to the outside model');
    readSources.push('arm-egress-llm-openai');
  }
  hops.push({
    id: 'out-screen',
    nodes: ['armorOut'],
    part: 'armor',
    active: armorOn.out,
    title: 'Screen the call',
    text: armorOn.out ? `Screening reads ${joinWords(reads)}.` : 'Nothing screens tool calls or their results.',
    sources: armorOn.out ? readSources : ['arm-screens', 'arm-egress-mcp'],
  });

  const answering = /** @type {const} */ ([
    ['mcp', 'tool server'],
    ['agent', 'agent'],
    ['api', 'API'],
  ]).filter(([kind]) => drawn(kind));
  if (answering.length) {
    hops.push({
      id: 'answer',
      nodes: answering.map(([kind]) => DEST_NODES[kind]),
      part: null,
      active: true,
      title: 'Destination answers',
      text: `The ${joinWords(answering.map(([, word]) => word), 'or')} checks the credential and answers.`,
      sources: ['id-tool-validates'],
    });
  }

  hops.push({
    id: 'reply-screen',
    nodes: ['armorIn', 'caller'],
    part: 'armor',
    active: armorOn.in,
    title: 'Screen the reply',
    text: armorOn.in ? 'Screening reads the reply before the caller sees it.' : 'Nothing screens the reply.',
    sources: ['gw-screens-reply', 'gw-reply-verdict'],
  });

  const doorClause = doors === 0 ? '' : doors === 1 ? '; the door reports the traffic it sees' : '; the doors report the traffic they see';
  hops.push({
    id: 'record',
    nodes: ['telemetry'],
    part: 'telemetry',
    active: has('telemetry'),
    title: 'Keep the record',
    text: has('telemetry')
      ? `The agent sends its traces and logs${doorClause}. Logs name the agent and the person it acted for.`
      : 'No records: nobody can trace this request.',
    sources: has('telemetry') && doors > 0 ? ['obs-visibility', 'obs-names-both', 'gw-feeds-recorder'] : ['obs-visibility', 'obs-names-both'],
  });

  return hops;
}

// Fail at load, not on screen, if a rule names a source that does not exist.
for (const table of Object.values(HOST_TABLE)) {
  for (const cell of Object.values(table)) for (const id of [...cell.sources, ...(cell.disagrees ?? [])]) sourceFor(id);
}
for (const list of REGION_LISTS) sourceFor(list.fact);
for (const part of PART_IDS) for (const id of PART_NAMES[part].sources) sourceFor(id);

