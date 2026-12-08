// @ts-check
/**
 * The v2 decision engine (SPEC-v2 section 5).
 * Layer A computes low-level platform capability, region, and framework availability.
 * Layer B (`pillars.js`) derives the 8 prescriptive pillars and resilience profile.
 * `plan(inputs)` maps the selected pillar options back to low-level flags, decisions, destinations, and request hops.
 */
import { HAVE_PARTS, PART_IDS, REGIONS } from './fields.js';
import { recommendPillars } from './pillars.js';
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
 * @typedef {import('./types.js').SourceId} SourceId
 * @typedef {import('./types.js').Availability} Availability
 * @typedef {import('./types.js').Decision} Decision
 * @typedef {import('./types.js').Plan} Plan
 * @typedef {import('./types.js').Hop} Hop
 * @typedef {import('./types.js').SvgNodeId} SvgNodeId
 * @typedef {import('./types.js').Cover} Cover
 * @typedef {import('./types.js').Destination} Destination
 * @typedef {import('./types.js').DestKind} DestKind
 * @typedef {Plan['screenable']} Screenable
 *
 * @typedef {{ wanted: 'needed'|'optional'|'notNeeded', tier: Basis, rule: string, why: string, sources: SourceId[] }} Want
 * @typedef {{ rule: string, part: PartId, needs: PartId, text: string, sources: SourceId[] }} Requirement
 */

/** Every low-level rule id. */
export const RULE_IDS = Object.freeze([
  'A-REG-GW', 'A-REG-HOST', 'A-REG-ARM', 'A-REG-GOV', 'A-REG-ID', 'A-FW-AUTH', 'A-STAGE',
  'W-ID-1', 'W-ID-2', 'W-ID-3', 'W-OUT-1', 'W-OUT-2', 'W-ARM-1', 'W-ARM-2', 'W-ARM-3', 'W-IN-1', 'W-IN-2',
  'W-GOV-1', 'W-GOV-2', 'W-AUTH-1', 'W-AUTH-2', 'W-AUTH-3', 'W-TEL-1', 'W-TEL-2', 'W-TEL-3',
  'D-GW-ID', 'D-OUT-ACC', 'D-GOV', 'D-AUTH-ID', 'D-AUTH-REG', 'D-ARM',
  'F-ACC-1', 'F-ACC-2', 'F-REG-1', 'F-REG-2',
]);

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

/**
 * Paired secondary region in the same geographic area for multi-region topology display.
 * @param {string} region
 * @returns {string | null}
 */
export function secondaryRegionFor(region) {
  if (region.startsWith('us-')) return region === 'us-central1' ? 'us-east1' : 'us-central1';
  if (region.startsWith('northamerica-')) return region === 'northamerica-northeast1' ? 'northamerica-northeast2' : 'northamerica-northeast1';
  if (region.startsWith('southamerica-')) return 'us-east1';
  if (region.startsWith('europe-')) return region === 'europe-west1' ? 'europe-west4' : 'europe-west1';
  if (region.startsWith('asia-') || region.startsWith('australia-') || region.startsWith('me-')) {
    return region === 'asia-northeast1' ? 'asia-southeast1' : 'asia-northeast1';
  }
  return 'us-east1';
}

// ---------------------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------------------

const inSentence = (/** @type {PartId} */ part) => PART_IN_SENTENCE[part];
const startOfSentence = (/** @type {PartId} */ part) => capitalize(PART_IN_SENTENCE[part]);
const isSensitive = (/** @type {Inputs} */ inputs) => inputs.sensitivity === 'personal' || inputs.sensitivity === 'regulated';

/**
 * Tool servers + other agents + outside APIs + an outside model.
 * @param {Inputs} inputs
 */
export function destinationCount(inputs) {
  return inputs.mcpServers + inputs.otherAgents + inputs.apis + (inputs.model === 'external' ? 1 : 0);
}

/**
 * What screening on a gateway can read of this agent's traffic (ARM-2, ARM-3).
 * @param {Inputs} inputs
 * @returns {Screenable}
 */
export function screenableFor(inputs) {
  const s = {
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
// Layer A: what can be used here
// ---------------------------------------------------------------------------------------------------------

/**
 * @typedef {Object} HostCell
 * @property {Stage} [stage]
 * @property {SourceId[]} sources
 * @property {string} [tail]
 * @property {string} [silent]
 * @property {SourceId[]} [disagrees]
 */

/** @type {Record<Exclude<PartId, 'access'>, Record<Host, HostCell>>} */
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
    runtime: { stage: 'ga', sources: ['arm-gw-ga'], tail: 'attached to a gateway' },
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

const isPreview = (/** @type {Stage} */ stage) => stage === 'preview' || stage === 'limited';

/**
 * @param {Exclude<PartId, 'access'>} part
 * @param {Inputs} inputs
 */
function regionBlock(part, inputs) {
  const { host, region } = inputs;
  const name = startOfSentence(part);
  if (part === 'gatewayIn' || part === 'gatewayOut') {
    if (host === 'runtime') {
      const list = regionList('A-REG-GW');
      if (list.regions.includes(region)) {
        return { rule: 'A-REG-GW', fact: list.fact, extra: /** @type {SourceId[]} */ ([]), text: `${name} is not offered in ${region}.` };
      }
    } else if (host === 'cloudrun' || host === 'gke') {
      const list = regionList(`A-REG-HOST:${host}`);
      if (!list.regions.includes(region)) {
        return {
          rule: 'A-REG-HOST',
          fact: list.fact,
          extra: /** @type {SourceId[]} */ ([]),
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
        extra: /** @type {SourceId[]} */ (['arm-same-region']),
        text: `${name} is not offered in ${region}. The screening template and the door share one region.`,
      };
    }
  }
  if (part === 'governance') {
    const list = regionList('A-REG-GOV');
    if (!list.regions.includes(region)) {
      return { rule: 'A-REG-GOV', fact: list.fact, extra: /** @type {SourceId[]} */ ([]), text: `${name} are not offered in ${region}. They are offered in eight regions.` };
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
 * @param {PartId} part
 * @param {Inputs} inputs
 * @returns {Availability}
 */
export function availability(part, inputs) {
  if (part !== 'access') return availabilityOfPart(part, inputs);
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
      text: `Access rules are enforced at the egress gateway. ${door.text}`,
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
    text: `Access rules follow their egress gateway. ${door.text}`,
    sources: union(own, door.sources),
    disagrees,
  };
}

/**
 * The first region in REGIONS order with the same prefix where the part (or Model Armor) is not blocked by region.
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
// Low-level dependency rules & wants (for Decision metadata and checks)
// ---------------------------------------------------------------------------------------------------------

/**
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
      text: 'An agent placed behind a gateway has to have its own identity. The service rejects it otherwise.',
      sources: ['gw-needs-identity', 'gw-identity-enforced'],
    });
  }
  if (part === 'gatewayOut') {
    out.push({
      rule: 'D-OUT-ACC',
      part,
      needs: 'access',
      text: 'An egress gateway with no access rule attached blocks every call.',
      sources: ['gw-egress-default-deny', 'az-v2-needs-uap'],
    });
  }
  if (part === 'governance') {
    /** @type {SourceId[]} */
    const sources = ['gov-needs-both', 'gov-connect', 'gov-model-paths'];
    const text = 'Action rules cover only an agent created with both its own identity and a gateway.';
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
    const text = 'Screening works only where it is attached to a gateway.';
    if (screenable.mcp || screenable.a2a || screenable.model) out.push({ rule: 'D-ARM', part, needs: 'gatewayOut', text, sources });
    if (screenable.in) out.push({ rule: 'D-ARM', part, needs: 'gatewayIn', text, sources });
  }
  return out;
}

/** @param {Screenable} screenable */
function screenableWords(screenable) {
  const list = [];
  if (screenable.in) list.push('messages from callers');
  if (screenable.mcp) list.push('tool-server calls');
  if (screenable.a2a) list.push('calls to other agents');
  if (screenable.model) list.push('calls to the outside model');
  return joinWords(list);
}

/**
 * @param {Inputs} inputs
 * @param {Screenable} screenable
 * @param {Record<PartId, Availability>} avail
 * @returns {Record<Exclude<PartId, 'registry'|'access'>, Want>}
 */
function wants(inputs, screenable, avail) {
  const { criticality, host, framework } = inputs;
  const n = destinationCount(inputs);
  const sensitive = isSensitive(inputs);
  const trying = criticality === 'tier3';

  /** @type {Want} */
  const identity = trying
    ? {
        wanted: 'optional',
        tier: 'convention',
        rule: 'W-ID-3',
        why: 'Enough to try things out without it. An agent created without its own identity has to be created again to get a gateway or action rules.',
        sources: ['c-trying', 'gw-identity-not-retro'],
      }
    : host === 'runtime'
      ? {
          wanted: 'needed',
          tier: 'recommended',
          rule: 'W-ID-1',
          why: 'Without it the agent runs as the default account, shared with every other agent that also uses it. Anything granted to that account is open to all of them.',
          sources: ['id-least-access', 'rt-id-default-shared-risk'],
        }
      : {
          wanted: 'needed',
          tier: 'recommended',
          rule: 'W-ID-2',
          why: 'Its own identity lets access be granted to this agent alone, and no other workload shares it.',
          sources: ['id-own-id', 'id-not-shared'],
        };

  /** @type {Want} */
  const gatewayOut =
    n > 0 && (!trying || sensitive)
      ? {
          wanted: 'needed',
          tier: 'convention',
          rule: 'W-OUT-1',
          why: `The agent calls ${count(n, 'thing')} beyond its model. An egress gateway blocks every call you have not allowed.`,
          sources: ['c-egress-when', 'gw-door', 'gw-egress-default-deny'],
        }
      : {
          wanted: 'optional',
          tier: 'convention',
          rule: 'W-OUT-2',
          why: 'Nothing you described calls for an egress gateway yet. Add one when the agent calls tools in production.',
          sources: ['c-egress-when', 'gw-door'],
        };

  const armorNeeded = (sensitive || inputs.untrusted) && screenable.any;
  /** @type {Want} */
  let armor;
  if (armorNeeded) {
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
      why: `Screening on a gateway would not read any of this agent's traffic. It covers tool-server calls, some agent-to-agent calls, outside models in one format, and messages to ${PRODUCT.adk} agents on ${PRODUCT.runtime}.`,
      sources: ['arm-egress-mcp', 'arm-egress-llm-openai', 'arm-ingress-non-adk'],
    };
  } else {
    armor = {
      wanted: 'optional',
      tier: 'convention',
      rule: 'W-ARM-3',
      why: 'Nothing you described calls for screening. It can be attached to a gateway later.',
      sources: ['c-screen-when', 'arm-screens'],
    };
  }

  const screeningComes = armor.rule === 'W-ARM-1' && !avail.armor.blocked;
  /** @type {Want} */
  const gatewayIn =
    screeningComes && screenable.in
      ? {
          wanted: 'needed',
          tier: 'recommended',
          rule: 'W-IN-1',
          why: 'Messages from callers and replies to them are screened at a ingress gateway.',
          sources: ['gw-screen-stops', 'gw-screens-reply', 'arm-ingress-streamquery-only'],
        }
      : {
          wanted: 'optional',
          tier: 'recommended',
          rule: 'W-IN-2',
          why:
            'A ingress gateway with nothing attached lets everything through. It earns its place only when content screening is attached.' +
            (inputs.callers === 'ge' ? ` No page read says whether a call from ${PRODUCT.ge} passes an agent's ingress gateway.` : ''),
          sources: inputs.callers === 'ge' ? ['gw-ingress-open-by-default', 'az-ingress-one-policy', 'c-ge-ingress'] : ['gw-ingress-open-by-default', 'az-ingress-one-policy'],
        };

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
  const auth =
    inputs.creds === 'own'
      ? {
          wanted: 'needed',
          tier: 'recommended',
          rule: 'W-AUTH-1',
          why: "Outside services want a key or an app sign-in. The vault holds them, so they are not in the agent's code.",
          sources: ['am-what', 'am-api-key-when', 'am-2lo-when'],
        }
      : inputs.creds === 'user'
        ? {
            wanted: 'needed',
            tier: 'recommended',
            rule: 'W-AUTH-2',
            why: "The agent acts as the person who asked. The vault obtains that person's consent and sign-in; the agent's code never sees it.",
            sources: ['am-3lo-when', 'id-consented-token', 'id-no-raw-password'],
          }
        : {
            wanted: 'notNeeded',
            tier: 'recommended',
            rule: 'W-AUTH-3',
            why: 'No outside service needs a stored key. For Google Cloud the agent uses its own identity.',
            sources: ['am-what', 'id-oidc-external'],
          };

  /** @type {Want} */
  const telemetry =
    framework === 'adk' && host === 'runtime'
      ? {
          wanted: 'needed',
          tier: 'recommended',
          rule: 'W-TEL-1',
          why: `Already on for a new ${PRODUCT.adk} agent on ${PRODUCT.runtime}. The plan sets the switch explicitly.`,
          sources: ['obs-default-on-tracing', 'obs-env-telemetry'],
        }
      : (framework === 'langchain' || framework === 'langgraph') && host === 'runtime'
        ? {
            wanted: 'needed',
            tier: 'recommended',
            rule: 'W-TEL-2',
            why: 'One setting turns records on for this framework. Without them the dashboards and traces stay empty.',
            sources: ['obs-needs-setup', 'obs-langchain-flag', 'obs-langgraph-flag'],
          }
        : {
            wanted: 'needed',
            tier: 'recommended',
            rule: 'W-TEL-3',
            why: `This agent has to send its own records (${PRODUCT.otel}). Without them the dashboards and traces stay empty.`,
            sources: ['obs-needs-setup', 'obs-custom-otel'],
          };

  return { identity, gatewayOut, armor, gatewayIn, governance, auth, telemetry };
}

/** @type {Record<PartId, InputKey[]>} */
const DECIDED_BY = {
  identity: ['criticality', 'host'],
  gatewayIn: ['callers', 'sensitivity', 'untrusted'],
  gatewayOut: ['mcpServers', 'otherAgents', 'apis', 'model', 'criticality', 'sensitivity'],
  registry: ['mcpServers', 'otherAgents', 'apis'],
  access: ['mcpServers', 'otherAgents', 'apis'],
  armor: ['sensitivity', 'untrusted', 'mcpServers', 'otherAgents', 'model'],
  governance: ['actions', 'enableGovernance'],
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

// ---------------------------------------------------------------------------------------------------------
// Plan assembly (SPEC-v2 §5.2 & §5.3)
// ---------------------------------------------------------------------------------------------------------

/**
 * @param {Inputs} inputs
 * @returns {Plan}
 */
export function plan(inputs) {
  const screenable = screenableFor(inputs);
  const n = destinationCount(inputs);
  const avail = /** @type {Record<PartId, Availability>} */ ({});
  for (const part of PART_IDS) avail[part] = availability(part, inputs);

  const regionLists = {
    gwExcluded: regionList('A-REG-GW').regions,
    armRegions: regionList('A-REG-ARM').regions,
    govRegions: regionList('A-REG-GOV').regions,
    idPreviewRegions: regionList('A-REG-ID').regions,
    hostRegions: regionList('A-REG-HOST:cloudrun').regions,
  };

  const { pillars, resilience } = recommendPillars(inputs, {
    avail,
    screenable,
    destinationCount: n,
    regionLists,
    secondaryRegion: secondaryRegionFor,
  });

  // SPEC-v2 §5.2: derive low-level PartId inclusion from selected pillar options.
  const gwOpt = pillars.gateway.verdict === 'recommended' ? pillars.gateway.selectedOption.id : 'defer';
  const idOpt = pillars.identity.verdict === 'recommended' ? pillars.identity.selectedOption.id : 'defer';
  const guardOpt = pillars.guardrails.verdict === 'recommended' ? pillars.guardrails.selectedOption.id : 'defer';
  const catOpt = pillars.catalog.verdict === 'recommended' ? pillars.catalog.selectedOption.id : 'defer';
  const obsOpt = pillars.observe.verdict === 'recommended' ? pillars.observe.selectedOption.id : 'defer';

  const gatewayOut = (gwOpt === 'gw-managed' || gwOpt === 'gw-apigee-extproc') && !avail.gatewayOut.blocked;
  const apigeeExtProc = gwOpt === 'gw-apigee-extproc' && !avail.gatewayOut.blocked;
  const access = gatewayOut && !avail.access.blocked;
  const armor = (guardOpt === 'guard-gw-armor' || guardOpt === 'guard-gw-armor-sgp') && !avail.armor.blocked && gatewayOut;
  const governance = guardOpt === 'guard-gw-armor-sgp' && !avail.governance.blocked && gatewayOut;
  const gatewayIn = gatewayOut && !avail.gatewayIn.blocked && screenable.in && armor;
  const identity = (idOpt === 'id-agent-identity' || idOpt === 'id-agent-identity-secret') && !avail.identity.blocked;
  const auth = idOpt === 'id-agent-identity' && inputs.creds !== 'none' && !avail.auth.blocked;
  const registry = (catOpt === 'cat-registry-auto' || catOpt === 'cat-registry-manual' || catOpt === 'cat-apigee-hub') && !avail.registry.blocked;
  const telemetry = obsOpt !== 'defer' && !avail.telemetry.blocked;

  /** @type {Record<PartId, boolean>} */
  const included = { identity, gatewayIn, gatewayOut, registry, access, armor, governance, auth, telemetry };

  const want = wants(inputs, screenable, avail);
  /** @type {Record<PartId, Requirement[]>} */
  const requiredBy = /** @type {Record<PartId, Requirement[]>} */ ({});
  for (const part of PART_IDS) requiredBy[part] = [];
  for (const part of PART_IDS) {
    if (!included[part]) continue;
    for (const req of requirements(part, inputs, screenable)) requiredBy[req.needs].push(req);
  }

  /** @param {PartId} part @returns {Want} */
  const base = (part) => {
    if (part === 'access') {
      return included.gatewayOut
        ? {
            wanted: 'needed',
            tier: 'required',
            rule: 'F-ACC-1',
            why: 'An egress gateway blocks everything until an access rule allows it.',
            sources: ['gw-egress-default-deny', 'az-v2-needs-uap'],
          }
        : {
            wanted: 'notNeeded',
            tier: 'required',
            rule: 'F-ACC-2',
            why: 'Access rules are enforced at the egress gateway. Without one there is nothing to enforce them.',
            sources: ['uap-bind-gateway', 'gw-registry-not-for-ingress'],
          };
    }
    const reqs = requiredBy[part];
    /** @type {Want} */
    const own =
      part === 'registry'
        ? included.gatewayOut && n > 0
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
            }
        : want[part];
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

  const decisions = /** @type {Record<PartId, Decision>} */ ({});
  for (const part of PART_IDS) {
    const rule = base(part);
    const a = avail[part];
    /** @type {Status} */
    const status = included[part] ? 'needed' : a.blocked ? 'unavailable' : rule.wanted === 'needed' ? 'optional' : rule.wanted;
    const why = a.blocked ? (rule.wanted === 'needed' ? `${a.text} ${rule.why}` : a.text) : rule.why;
    const sources = a.blocked ? union(a.sources, rule.sources) : rule.sources;
    const needs = requirements(part, inputs, screenable).map((req) => req.needs);
    if (part === 'access') needs.push('gatewayOut');
    const neededBy = [...new Set(requiredBy[part].map((req) => req.part))];
    if (part === 'gatewayOut' && included.access) neededBy.push('access');
    decisions[part] = {
      part,
      auto: status,
      status,
      included: included[part],
      override: 'auto',
      basis: rule.tier,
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
    pillars,
    resilience,
    apigeeExtProc,
    multiRegionActive: resilience.multiRegionActive,
    secondaryRegion: resilience.secondaryRegion,
    screenable,
    armorOn,
    network,
    watchOnly,
    flow: [],
    destinations: destinationsFor(inputs, included, armorOn, guardOpt, gwOpt),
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
    return { needed: false, why: 'No egress gateway, so there is no network link to prepare.', sources: ['gwn-internet-no-vpc'] };
  }
  const why = [];
  /** @type {SourceId[]} */
  const sources = [];
  if (inputs.privateDest) {
    why.push('Some destinations are on a private network, which the egress gateway reaches through a network link.');
    sources.push('gwn-when-vpc');
  }
  if (inputs.vpcsc) {
    why.push("The service perimeter is enforced on the door's traffic only through a network link.");
    sources.push('gwn-vpcsc-needs-vpc');
  }
  if (included.governance) {
    why.push('The egress gateway reaches the action-rules engine over a private network.');
    sources.push('gov-gateway-vpc');
  }
  if (!why.length) return { needed: false, why: 'Public destinations need no network set-up.', sources: ['gwn-internet-no-vpc'] };
  return { needed: true, why: why.join(' '), sources };
}

/**
 * @param {Inputs} inputs
 * @param {Record<PartId, boolean>} included
 * @param {Plan['armorOn']} armorOn
 * @param {string} guardOpt
 * @param {string} gwOpt
 * @returns {Destination[]}
 */
function destinationsFor(inputs, included, armorOn, guardOpt, gwOpt) {
  const door = included.gatewayOut;
  const rules = included.governance;
  const directOrApigeeGuard = guardOpt === 'guard-direct-armor' || guardOpt === 'guard-apigee-armor';
  const altGateway = gwOpt === 'gw-alb-armor-swp' || gwOpt === 'gw-apigee-standalone';

  /** @param {SourceId[]} sources @returns {Cover} */
  const allowed = (sources) =>
    door
      ? { mark: 'yes', text: 'An access rule in the plan allows this at the egress gateway.', sources }
      : altGateway
        ? { mark: 'partly', text: 'Governed at the boundary proxy (Secure Web Proxy or Apigee) rather than Agent Gateway.', sources }
        : { mark: 'no', text: 'No egress gateway, so nothing checks whether this call is allowed.', sources };

  /** @returns {Cover} */
  const judged = () =>
    rules
      ? { mark: 'yes', text: 'Each tool call the model proposes is judged first.', sources: ['gov-acts-on-reply'] }
      : { mark: 'no', text: "Nothing judges the model's proposed actions against your rules.", sources: ['gov-every-action'] };

  /** @returns {Cover} */
  const plainApi = () =>
    directOrApigeeGuard
      ? {
          mark: 'partly',
          text: 'Screened via Direct Model Armor API or Apigee policies rather than Agent Gateway.',
          sources: ['alt-arm-direct-sanitize-prompt', 'alt-gw-apigee-sanitize-prompt'],
        }
      : {
          mark: 'no',
          text: 'Plain API calls are not on the list of what screening reads at a gateway.',
          sources: ['arm-egress-mcp', 'arm-egress-llm-openai'],
        };

  /** @param {string} text @param {SourceId[]} sources @returns {Cover} */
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
          ? directOrApigeeGuard
            ? {
                mark: 'yes',
                text: 'Screened directly via Model Armor REST API or Apigee SanitizeUserPrompt before Gemini calls.',
                sources: ['alt-arm-direct-sanitize-prompt', 'alt-gw-apigee-sanitize-prompt'],
              }
            : {
                mark: 'no',
                text: `Calls to ${PRODUCT.gemini} models are not screened at the door. Use Direct Model Armor API or Apigee for prompt screening.`,
                sources: ['arm-egress-llm-openai', 'arm-direct-generatecontent', 'arm-direct-fail-open'],
              }
          : armorOn.out
            ? { mark: 'partly', text: `Only ${PRODUCT.openai}-format calls that are not streamed.`, sources: ['arm-egress-llm-openai', 'arm-egress-llm-no-streaming'] }
            : directOrApigeeGuard
              ? { mark: 'yes', text: 'Screened via Direct Model Armor API or Apigee.', sources: ['alt-arm-direct-sanitize-prompt', 'alt-gw-apigee-sanitize-prompt'] }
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
          : directOrApigeeGuard
            ? { mark: 'partly', text: 'Screened via Direct Model Armor API or Apigee proxy.', sources: ['alt-arm-direct-sanitize-prompt', 'alt-gw-apigee-sanitize-prompt'] }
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
          : directOrApigeeGuard
            ? { mark: 'partly', text: 'Screened via Direct Model Armor API or Apigee proxy.', sources: ['alt-arm-direct-sanitize-prompt', 'alt-gw-apigee-sanitize-prompt'] }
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
        allowed: na('No rule allows these, so the egress gateway blocks them.', ['gw-egress-default-deny']),
        screened: na('Blocked before any screening.', ['gw-egress-default-deny']),
        judged: na('Blocked before any action rule.', ['gw-egress-default-deny']),
      },
      sources: ['gw-egress-default-deny'],
    });
  }
  return rows;
}

/**
 * Request path hops using SvgNodeId (SPEC-v2 §5.3).
 * @param {Plan} p
 * @returns {Hop[]}
 */
function flowFor(p) {
  const { inputs, decisions, armorOn, pillars } = p;
  const has = (/** @type {PartId} */ part) => decisions[part].included;
  const drawn = (/** @type {DestKind} */ kind) => p.destinations.some((row) => row.kind === kind);
  const gwActive = pillars.gateway.verdict === 'recommended';
  const gwOpt = gwActive ? pillars.gateway.selectedOption.id : 'defer';
  const guardActive = pillars.guardrails.verdict === 'recommended';
  const guardOpt = guardActive ? pillars.guardrails.selectedOption.id : 'defer';
  const idActive = pillars.identity.verdict === 'recommended';
  const obsActive = pillars.observe.verdict === 'recommended';

  const ingressActive = gwActive && (has('gatewayIn') || gwOpt === 'gw-alb-armor-swp' || gwOpt === 'gw-apigee-standalone');
  const screenInActive = guardActive && (armorOn.in || guardOpt === 'guard-direct-armor' || guardOpt === 'guard-apigee-armor');
  const screenOutActive = guardActive && (armorOn.out || guardOpt === 'guard-direct-armor' || guardOpt === 'guard-apigee-armor');

  /** @type {Hop[]} */
  const hops = [];

  hops.push({
    id: 'sign-in',
    nodes: ['caller'],
    pillar: null,
    part: null,
    active: true,
    title: 'Caller sends a request',
    text: inputs.callers === 'app' ? 'The person signs in to your app, and the app calls the agent.' : `${CALLER_WORDS[inputs.callers].subject} sends the agent a request.`,
    sources: inputs.callers === 'app' ? ['cust-signs-in'] : [],
  });

  hops.push({
    id: 'in-door',
    nodes: ['caller', 'gateway'],
    pillar: 'gateway',
    part: 'gatewayIn',
    active: ingressActive,
    title: 'Through ingress edge',
    text: has('gatewayIn')
      ? 'The ingress gateway intercepts the request and runs the one policy attached to it.'
      : gwOpt === 'gw-alb-armor-swp'
        ? 'Global External Application Load Balancer and Google Cloud Armor protect ingress traffic.'
        : gwOpt === 'gw-apigee-standalone'
          ? 'Apigee validates client credentials and enforces proxy policies at the boundary.'
          : 'No ingress gateway stands between the caller and the agent.',
    sources: has('gatewayIn')
      ? ['gw-ingress-methods', 'az-ingress-one-policy']
      : gwOpt === 'gw-alb-armor-swp'
        ? ['ha-alb-serverless-neg', 'alt-gw-cloud-armor']
        : ['alt-gw-apigee-frontend-or-alb'],
  });

  hops.push({
    id: 'in-screen',
    nodes: ['gateway', 'guardrails'],
    pillar: 'guardrails',
    part: 'armor',
    active: screenInActive,
    title: 'Screen the message',
    text: armorOn.in
      ? 'Screening reads the message. On a block the caller gets an error and the request ends.'
      : screenInActive
        ? 'Direct Model Armor or Apigee screens incoming prompts before they reach the model.'
        : 'Nothing screens the incoming message.',
    sources: armorOn.in ? ['gw-screen-stops', 'gw-allow-forwards'] : ['alt-arm-direct-sanitize-prompt'],
  });

  hops.push({
    id: 'run',
    nodes: ['deploy', 'resilience'],
    pillar: 'deploy',
    part: null,
    active: true,
    title: 'Agent starts work',
    text: `The agent runs on ${hostLabel(inputs.host, p.multiRegionActive)}.`,
    sources: inputs.host === 'runtime' ? ['rt-managed'] : pillars.deploy.selectedOption.sources,
  });

  hops.push({
    id: 'model-ask',
    nodes: ['deploy', 'gateway', 'dest:model'],
    pillar: null,
    part: null,
    active: true,
    title: 'Ask the model',
    text: `The agent sends the request and its tool list to its AI model${has('gatewayOut') ? ', through the egress gateway' : ''}.`,
    sources: has('gatewayOut') ? ['model-gets-context', 'gw-outbound'] : ['model-gets-context'],
  });

  hops.push({
    id: 'gov-check',
    nodes: ['dest:model', 'guardrails'],
    pillar: 'guardrails',
    part: 'governance',
    active: has('governance'),
    title: 'Check the action',
    text: has('governance')
      ? 'The model proposes an action. Action rules judge it before the agent sees it; a denied action is removed.'
      : 'Nothing checks proposed tool actions against semantic governance rules.',
    sources: ['gov-acts-on-reply', 'gov-sends-to-engine', 'gov-removes-action'],
  });

  hops.push({
    id: 'as-itself',
    nodes: ['deploy', 'identity'],
    pillar: 'identity',
    part: 'identity',
    active: idActive,
    title: 'Act as itself',
    text: has('identity')
      ? 'The agent calls out under its own Agent Identity, which no other workload shares.'
      : idActive
        ? `The agent acts under ${pillars.identity.selectedOption.name}.`
        : 'The agent calls out without a dedicated identity.',
    sources: has('identity') ? ['id-own-id', 'id-not-shared'] : pillars.identity.selectedOption.sources,
  });

  if (inputs.creds !== 'none') {
    hops.push({
      id: 'credential',
      nodes: ['identity', 'tools'],
      pillar: 'identity',
      part: 'auth',
      active: idActive,
      title: 'Attach the credential',
      text: has('auth')
        ? "The vault attaches the key or the person's sign-in. The agent's code never sees it."
        : 'The agent fetches external keys from Secret Manager using its IAM identity.',
      sources: has('auth') ? ['id-attaches-credential', 'id-no-raw-password'] : ['alt-sec-secret-manager'],
    });
  }

  const listed = has('access') && has('registry');
  hops.push({
    id: 'out-check',
    nodes: ['gateway', 'catalog'],
    pillar: 'gateway',
    part: 'access',
    active: gwActive,
    title: 'Is this allowed?',
    text: !gwActive
      ? 'Gateway checks are deferred for this prototype.'
      : listed
        ? 'The egress gateway checks access rules, then the approved list. No matching rule, no call.'
        : gwOpt === 'gw-alb-armor-swp'
          ? 'Secure Web Proxy enforces outbound domain and URL allowlists.'
          : 'The outbound gateway checks whether the destination is allowed.',
    sources: listed ? ['gw-outbound-checks', 'gw-queries-registry', 'gw-blocked-by-default'] : pillars.gateway.selectedOption.sources,
  });

  hops.push({
    id: 'out-screen',
    nodes: ['guardrails', 'tools'],
    pillar: 'guardrails',
    part: 'armor',
    active: screenOutActive,
    title: 'Screen the call',
    text: armorOn.out
      ? 'Screening reads tool-server calls and what comes back.'
      : screenOutActive
        ? 'Direct Model Armor or Apigee screens outbound tool and model payloads.'
        : 'Nothing screens outbound tool calls or their results.',
    sources: armorOn.out ? ['arm-screens', 'arm-egress-mcp'] : ['alt-arm-direct-sanitize-response'],
  });

  const answering = /** @type {const} */ (['mcp', 'agent', 'api', 'google']).filter((kind) => drawn(kind));
  if (answering.length) {
    hops.push({
      id: 'answer',
      nodes: /** @type {SvgNodeId[]} */ (answering.map((kind) => DEST_NODES[kind])),
      pillar: null,
      part: null,
      active: true,
      title: 'Destination answers',
      text: 'Each approved destination checks the credential and answers.',
      sources: ['id-tool-validates'],
    });
  }

  hops.push({
    id: 'reply-screen',
    nodes: ['guardrails', 'caller'],
    pillar: 'guardrails',
    part: 'armor',
    active: screenInActive,
    title: 'Screen the reply',
    text: screenInActive ? 'Screening inspects the reply before the caller sees it.' : 'Nothing screens the final reply.',
    sources: armorOn.in ? ['gw-screens-reply', 'gw-reply-verdict'] : ['alt-arm-direct-sanitize-response'],
  });

  hops.push({
    id: 'record',
    nodes: ['observe'],
    pillar: 'observe',
    part: 'telemetry',
    active: obsActive,
    title: 'Keep the record',
    text: obsActive
      ? 'Traces, logs, and evaluation metrics record what the agent and gateway did.'
      : 'No records: nobody can trace this request.',
    sources: pillars.observe.selectedOption.sources,
  });

  return hops;
}

// Fail at load if any cited source does not exist.
for (const table of Object.values(HOST_TABLE)) {
  for (const cell of Object.values(table)) for (const id of [...cell.sources, ...(cell.disagrees ?? [])]) sourceFor(id);
}
for (const list of REGION_LISTS) sourceFor(list.fact);
for (const part of PART_IDS) for (const id of PART_NAMES[part].sources) sourceFor(id);
