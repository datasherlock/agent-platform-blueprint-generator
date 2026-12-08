// @ts-check
/**
 * The v3 decision engine (SPEC-v3 sections 4, 5, 7).
 * Layer A computes low-level platform capability, region, and framework availability.
 * Layer B (`pillars.js`) derives the 10 prescriptive pillars and resilience profile.
 * `plan(inputs)` maps the selected pillar options back to low-level flags, decisions, destinations, and request hops.
 */
import { HAVE_PARTS, PART_IDS, REGIONS } from './fields.js';
import { recommendPillars } from './pillars.js';
import {
  CALLER_WORDS,
  DEST_NODES,
  PART_IN_SENTENCE,
  PART_NAMES,
  PILLAR_IDS,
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
 * @typedef {import('./types.js').ComponentId} ComponentId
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
  'A-REG-GW', 'A-REG-HOST', 'A-REG-ARM', 'A-REG-GOV', 'A-REG-ID', 'A-REG-MEM', 'A-FW-AUTH', 'A-STAGE',
  'W-ID-1', 'W-ID-2', 'W-ID-3', 'W-OUT-1', 'W-OUT-2', 'W-ARM-1', 'W-ARM-2', 'W-ARM-3', 'W-IN-1', 'W-IN-2',
  'W-GOV-1', 'W-GOV-2', 'W-AUTH-1', 'W-AUTH-2', 'W-AUTH-3', 'W-TEL-1', 'W-TEL-2', 'W-TEL-3',
  'D-GW-ID', 'D-OUT-ACC', 'D-GOV', 'D-AUTH-ID', 'D-AUTH-REG', 'D-ARM',
  'F-ACC-1', 'F-ACC-2', 'F-REG-1', 'F-REG-2',
]);

export const WANTS_NEEDED = Object.freeze([
  'W-ID-1', 'W-ID-2', 'W-OUT-1', 'W-ARM-1', 'W-IN-1', 'W-AUTH-1', 'W-AUTH-2', 'W-TEL-1', 'W-TEL-2', 'W-TEL-3',
]);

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
  { rule: 'A-REG-ID', fact: 'id-regions', regions: ['us-west8', 'europe-west6', 'europe-west8'] },
  { rule: 'A-REG-MEM', fact: 'loc-memory-excluded', regions: ['asia-southeast2', 'australia-southeast2', 'northamerica-northeast2'] },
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

const inSentence = (/** @type {PartId} */ part) => PART_IN_SENTENCE[part];
const startOfSentence = (/** @type {PartId} */ part) => capitalize(PART_IN_SENTENCE[part]);
const isSensitive = (/** @type {Inputs} */ inputs) => inputs.sensitivity === 'personal' || inputs.sensitivity === 'regulated';

/**
 * Tool servers + other agents + outside APIs + an outside model.
 * @param {Inputs} inputs
 */
export function destinationCount(inputs) {
  return inputs.mcpServers + inputs.otherAgents + inputs.apis + (inputs.modelMode === 'external-llm' ? 1 : 0);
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
    model: inputs.modelMode === 'external-llm',
  };
  return { ...s, any: s.in || s.mcp || s.a2a || s.model };
}

/** @param {SourceId[][]} lists */
function union(...lists) {
  return [...new Set(lists.flat())];
}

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
    runtime: { stage: 'ga', sources: ['id-regions', 'am-what'], disagrees: ['am-status-preview', 'am-api-preview'] },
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
        text: `${name} is not offered in ${region}. The screening template and the gateway share one region.`,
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

  const reg = regionBlock(part, inputs);
  if (reg) {
    return {
      stage,
      blocked: 'region',
      text: reg.text,
      sources: union(sources, [reg.fact], reg.extra),
      disagrees,
    };
  }

  if (isPreview(stage) && !inputs.allowPreview) {
    return {
      stage,
      blocked: 'gaOnly',
      text: `${capitalize(PART_IN_SENTENCE[part])} ${part === 'governance' || part === 'telemetry' ? 'are' : 'is'} in ${STAGE_WORDS[stage]} here, and Preview features are switched off.`,
      sources,
      disagrees,
    };
  }

  return { stage, blocked: null, text, sources, disagrees };
}

/**
 * Layer A availability for a low-level PartId.
 * @param {PartId} part
 * @param {Inputs} inputs
 * @returns {Availability}
 */
export function availability(part, inputs) {
  if (part !== 'access') return availabilityOfPart(part, inputs);
  const out = availabilityOfPart('gatewayOut', inputs);
  const stage = inputs.host === 'runtime' ? 'ga' : out.stage;
  const sources = inputs.host === 'runtime' ? /** @type {SourceId[]} */ (['uap-status-egress-ga']) : out.sources;
  const disagrees = inputs.host === 'runtime' ? /** @type {SourceId[]} */ (['uap-status-feature-preview']) : [];
  if (out.blocked) {
    return { stage, blocked: 'needs', text: `${startOfSentence('access')} are enforced at the egress gateway. ${out.text}`, sources: union(sources, out.sources), disagrees };
  }
  if (isPreview(stage) && !inputs.allowPreview) {
    return { stage, blocked: 'gaOnly', text: `${startOfSentence('access')} are in ${STAGE_WORDS[stage]} here, and Preview features are switched off.`, sources, disagrees };
  }
  return { stage, blocked: null, text: `${capitalize(STAGE_WORDS[stage])} on ${hostShort(inputs.host)}.`, sources, disagrees };
}

/**
 * Picks a fallback region that removes a region block for `part`.
 * @param {PartId} part
 * @param {Inputs} inputs
 */
export function fallbackRegion(part, inputs) {
  const probe = part === 'access' ? 'gatewayOut' : part;
  const prefix = inputs.region.split('-')[0] ?? '';
  const sameArea = prefix ? REGIONS.filter((r) => r.startsWith(`${prefix}-`)) : [];
  for (const region of [...sameArea, 'us-central1', ...REGIONS]) {
    if (availability(probe, { ...inputs, region }).blocked !== 'region') return region;
  }
  return 'us-central1';
}

/**
 * D-rules: hard dependencies between low-level PartIds.
 * @param {PartId} part
 * @param {Inputs} inputs
 * @param {Screenable} [screenable]
 * @returns {Requirement[]}
 */
export function requirements(part, inputs, screenable = screenableFor(inputs)) {
  /** @type {Requirement[]} */
  const out = [];
  if (part === 'gatewayOut' || part === 'gatewayIn') {
    out.push({
      rule: 'D-GW-ID',
      part,
      needs: 'identity',
      text: `${startOfSentence(part)} requires the agent to have its own identity.`,
      sources: ['gw-needs-identity', 'gw-identity-not-retro'],
    });
  }
  if (part === 'gatewayOut') {
    out.push({
      rule: 'D-OUT-ACC',
      part,
      needs: 'access',
      text: 'Without access rules, an egress gateway blocks every destination.',
      sources: ['gw-egress-default-deny', 'uap-links-identity'],
    });
  }
  if (part === 'governance') {
    out.push({ rule: 'D-GOV', part, needs: 'gatewayOut', text: 'Action rules attach to an egress gateway.', sources: ['gov-needs-both'] });
    out.push({ rule: 'D-GOV', part, needs: 'identity', text: 'Action rules require the agent to have its own identity.', sources: ['gov-needs-both'] });
  }
  if (part === 'auth') {
    out.push({
      rule: 'D-AUTH-ID',
      part,
      needs: 'identity',
      text: 'The credentials vault requires the agent to have its own identity.',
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
      wanted: 'notNeeded',
      tier: 'convention',
      rule: 'W-ARM-2',
      why: 'Nothing on this agent passes through a place that gateway screening reads.',
      sources: ['c-screen-when', 'arm-egress-llm-openai'],
    };
  } else {
    armor = {
      wanted: 'optional',
      tier: 'convention',
      rule: 'W-ARM-3',
      why: 'Add screening if the agent starts reading outside text or sensitive data.',
      sources: ['c-screen-when'],
    };
  }

  /** @type {Want} */
  const gatewayIn =
    inputs.callers === 'ge'
      ? {
          wanted: 'notNeeded',
          tier: 'convention',
          rule: 'W-IN-2',
          why: `Employees reach the agent through ${PRODUCT.ge}; gateway policies cover tool and agent calls.`,
          sources: ['c-ge-ingress', 'ge-model-armor-not-auto'],
        }
      : screenable.in && armorNeeded
        ? {
            wanted: 'needed',
            tier: 'required',
            rule: 'W-IN-1',
            why: 'The ingress gateway is required here because screening inspects incoming caller messages there.',
            sources: ['gw-door', 'arm-screens'],
          }
        : {
            wanted: 'optional',
            tier: 'convention',
            rule: 'W-IN-2',
            why: 'No incoming traffic here is screened by a gateway, so an ingress gateway is optional.',
            sources: ['c-ge-ingress', 'arm-ingress-non-adk'],
          };

  /** @type {Want} */
  const governance =
    inputs.actions === 'write' && inputs.enableGovernance && !avail.governance.blocked
      ? {
          wanted: 'needed',
          tier: 'chosen',
          rule: 'W-GOV-1',
          why: 'You opted into Semantic governance (Preview) so proposed tool actions are checked against plain-language rules.',
          sources: ['c-rules-when', 'gov-every-action'],
        }
      : {
          wanted: 'notNeeded',
          tier: 'convention',
          rule: 'W-GOV-2',
          why: 'The agent only reads or uses deterministic application checks; Semantic governance stays off unless opted in.',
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
          why: `Already on for a new ${PRODUCT.adk} agent on ${PRODUCT.runtime}. The plan sets telemetry capture explicitly.`,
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
  identity: ['criticality', 'host', 'idpStack'],
  gatewayIn: ['callers', 'sensitivity', 'untrusted'],
  gatewayOut: ['mcpServers', 'otherAgents', 'apis', 'modelMode', 'criticality', 'sensitivity'],
  registry: ['mcpServers', 'otherAgents', 'apis'],
  access: ['mcpServers', 'otherAgents', 'apis'],
  armor: ['sensitivity', 'untrusted', 'mcpServers', 'otherAgents', 'modelMode'],
  governance: ['actions', 'enableGovernance'],
  auth: ['creds', 'framework', 'secretsStack'],
  telemetry: ['framework', 'host', 'evalMode', 'siemStack'],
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
 * Evaluates all 10 pillars and maps them to low-level PartId decisions, destinations, and request hops.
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
    memoryExcluded: regionList('A-REG-MEM').regions,
  };

  const { pillars, resilience } = recommendPillars(inputs, {
    avail,
    screenable,
    destinationCount: n,
    regionLists,
    secondaryRegion: secondaryRegionFor,
  });

  const gwOpt = pillars.gateway.verdict === 'recommended' ? pillars.gateway.selectedOption.id : 'defer';
  const idOpt = pillars.identity.verdict === 'recommended' ? pillars.identity.selectedOption.id : 'defer';
  const secOpt = pillars.secrets.verdict === 'recommended' ? pillars.secrets.selectedOption.id : 'defer';
  const guardOpt = pillars.guardrails.verdict === 'recommended' ? pillars.guardrails.selectedOption.id : 'defer';
  const toolsOpt = pillars.tools.verdict === 'recommended' ? pillars.tools.selectedOption.id : 'defer';
  const evalOpt = pillars.eval.verdict === 'recommended' ? pillars.eval.selectedOption.id : 'defer';

  const gatewayOut = (gwOpt === 'gw-managed' || gwOpt === 'gw-apigee-extproc') && !avail.gatewayOut.blocked;
  const apigeeExtProc = gwOpt === 'gw-apigee-extproc' && !avail.gatewayOut.blocked;
  const access = gatewayOut && !avail.access.blocked;
  const armor = (guardOpt === 'guard-gw-armor' || guardOpt === 'guard-gw-armor-sgp') && !avail.armor.blocked && gatewayOut;
  const governance = guardOpt === 'guard-gw-armor-sgp' && !avail.governance.blocked && gatewayOut;
  const gatewayIn = gatewayOut && !avail.gatewayIn.blocked && screenable.in && armor;
  const identity = (idOpt === 'id-agent-identity' || idOpt === 'id-agent-identity-secret') && !avail.identity.blocked;
  const auth = secOpt === 'sec-auth-manager' && identity && inputs.secretsStack === 'gcp-native' && inputs.creds !== 'none' && !avail.auth.blocked;
  const registry = (toolsOpt === 'tools-governed-mcp' || toolsOpt === 'tools-direct-secret' || toolsOpt === 'tools-apigee-mcp') && !avail.registry.blocked;
  const telemetry = evalOpt !== 'defer' && !avail.telemetry.blocked;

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

  let recommended = 0;
  let defer = 0;
  for (const pid of PILLAR_IDS) {
    if (pillars[pid].verdict === 'recommended') recommended++;
    else defer++;
  }
  const counts = { recommended, defer, needed: 0, optional: 0, notNeeded: 0, unavailable: 0, preview: 0, fixed: 0 };
  for (const part of PART_IDS) {
    const decision = decisions[part];
    counts[decision.status]++;
    if (decision.included && isPreview(decision.availability.stage)) counts.preview++;
  }
  counts.fixed = (included.identity ? 1 : 0) + (inputs.encryption !== 'google-managed' ? 1 : 0) + (network.needed ? 1 : 0);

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
    return {
      needed: false,
      why: inputs.sandbox
        ? 'Sandbox egress uses its own Private Service Connect interface and Cloud Network Address Translation (NAT) without an egress gateway link.'
        : 'No egress gateway, so there is no gateway network link to prepare.',
      sources: inputs.sandbox ? ['sb-egress-via-psc', 'sb-internet-needs-nat'] : ['gwn-internet-no-vpc'],
    };
  }
  const why = [];
  /** @type {SourceId[]} */
  const sources = [];
  if (inputs.privateDest) {
    why.push('Some destinations sit on a private VPC reached via Private Service Connect.');
    sources.push('gwn-when-vpc');
  }
  if (inputs.vpcsc) {
    why.push('The service perimeter is enforced on egress gateway traffic through a network attachment.');
    sources.push('gwn-vpcsc-needs-vpc');
  }
  if (included.governance) {
    why.push('The egress gateway reaches the semantic governance engine over a private network.');
    sources.push('gov-gateway-vpc');
  }
  if (!why.length) return { needed: false, why: 'Public destinations need no network set-up.', sources: ['gwn-internet-no-vpc'] };
  return { needed: true, why: why.join(' '), sources: union(sources) };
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
  const isExternalModel = inputs.modelMode === 'external-llm';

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
    label: isExternalModel ? 'Outside AI model' : inputs.modelMode === 'model-garden-3p' ? 'Model Garden MaaS' : 'Gemini model',
    covers: {
      allowed: allowed(['gw-llm-access']),
      screened: !isExternalModel
        ? directOrApigeeGuard
          ? {
              mark: 'yes',
              text: 'Screened directly via Model Armor REST API or Apigee SanitizeUserPrompt before model calls.',
              sources: ['alt-arm-direct-sanitize-prompt', 'alt-gw-apigee-sanitize-prompt'],
            }
          : {
              mark: 'no',
              text: `Calls to ${PRODUCT.gemini} or Vertex AI models are not screened at the egress gateway. Use Direct Model Armor API or Apigee.`,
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
 * Request path hops using unique ComponentId nodes (SPEC-v3 section 7).
 * @param {Plan} p
 * @returns {Hop[]}
 */
function flowFor(p) {
  const { inputs, decisions, armorOn, pillars, resilience } = p;
  const has = (/** @type {PartId} */ part) => decisions[part].included;
  const drawn = (/** @type {DestKind} */ kind) => p.destinations.some((row) => row.kind === kind);
  const gwActive = pillars.gateway.verdict === 'recommended';
  const gwOpt = gwActive ? pillars.gateway.selectedOption.id : 'defer';
  const guardActive = pillars.guardrails.verdict === 'recommended';
  const guardOpt = guardActive ? pillars.guardrails.selectedOption.id : 'defer';
  const idActive = pillars.identity.verdict === 'recommended';
  const evalActive = pillars.eval.verdict === 'recommended';

  const ingressActive = gwActive && (has('gatewayIn') || gwOpt === 'gw-alb-armor-swp' || gwOpt === 'gw-apigee-standalone');
  const screenInActive = guardActive && (armorOn.in || guardOpt === 'guard-direct-armor' || guardOpt === 'guard-apigee-armor');
  const screenOutActive = guardActive && (armorOn.out || guardOpt === 'guard-direct-armor' || guardOpt === 'guard-apigee-armor');

  const geOnRuntime = inputs.callers === 'ge' && inputs.host === 'runtime';
  /** @type {ComponentId[]} */
  const edgeNodes = [];
  if (!geOnRuntime && (resilience.multiRegionActive || gwOpt === 'gw-alb-armor-swp')) edgeNodes.push('cloud-armor');
  if (!geOnRuntime && (gwOpt === 'gw-alb-armor-swp' || (resilience.multiRegionActive && (inputs.host === 'cloudrun' || inputs.host === 'runtime' || inputs.host === 'other')))) {
    edgeNodes.push('global-alb');
  }
  if (!geOnRuntime && resilience.multiRegionActive && inputs.host === 'gke') edgeNodes.push('gke-mcg');
  if (gwOpt === 'gw-apigee-standalone' || gwOpt === 'gw-apigee-extproc') edgeNodes.push('apigee-edge');
  if (!geOnRuntime && resilience.haMode === 'customer-engineered' && inputs.host === 'runtime' && gwOpt !== 'gw-apigee-extproc' && gwOpt !== 'gw-apigee-standalone') {
    edgeNodes.push('cloudrun-facade');
  }
  if (has('gatewayIn')) edgeNodes.push('gateway-in');
  if (!edgeNodes.length) edgeNodes.push('caller', 'compute');

  /** @type {ComponentId[]} */
  const stateNodes = [];
  if (pillars.memory.verdict === 'recommended') {
    const memId = pillars.memory.selectedOption.id;
    if (memId === 'mem-external-spanner') stateNodes.push('spanner-dr');
    else if (memId === 'mem-memory-bank') stateNodes.push('sessions', 'memory-bank');
    else stateNodes.push('sessions');
  }

  /** @type {Hop[]} */
  const hops = [];

  hops.push({
    id: 'sign-in',
    nodes: inputs.idpStack === 'byo-idp' ? ['caller', 'idp-byo'] : ['caller'],
    pillar: inputs.idpStack === 'byo-idp' ? 'identity' : null,
    part: null,
    active: true,
    title: 'Caller sends a request',
    text:
      inputs.idpStack === 'byo-idp'
        ? 'The caller signs in via Okta or Microsoft Entra ID using Workforce Identity Federation (1,000 req/min/org quota).'
        : inputs.callers === 'app'
          ? 'The person signs in to your app, and the app calls the agent.'
          : `${CALLER_WORDS[inputs.callers].subject} sends the agent a request.`,
    sources: inputs.idpStack === 'byo-idp' ? ['byo-idp-workforce', 'byo-idp-workforce-vs-workload'] : inputs.callers === 'app' ? ['cust-signs-in'] : [],
  });

  hops.push({
    id: 'in-door',
    nodes: [...new Set(edgeNodes)],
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

  /** @type {ComponentId[]} */
  const inScreenNodes = [];
  if (has('gatewayIn')) inScreenNodes.push('gateway-in');
  else if (guardOpt === 'guard-apigee-armor') inScreenNodes.push('apigee-edge');
  if (screenInActive) inScreenNodes.push('model-armor');
  if (!inScreenNodes.length) inScreenNodes.push('caller', 'compute');

  hops.push({
    id: 'in-screen',
    nodes: [...new Set(inScreenNodes)],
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
    nodes: ['compute', ...stateNodes],
    pillar: 'deploy',
    part: null,
    active: true,
    title: 'Agent starts work',
    text: `The agent runs on ${hostLabel(inputs.host, p.multiRegionActive)}${stateNodes.length ? ' and loads session state' : ''}.`,
    sources: inputs.host === 'runtime' ? ['rt-managed'] : pillars.deploy.selectedOption.sources,
  });

  hops.push({
    id: 'model-ask',
    nodes: ['compute', ...(has('gatewayOut') ? /** @type {ComponentId[]} */ (['gateway-out']) : gwOpt === 'gw-apigee-standalone' ? /** @type {ComponentId[]} */ (['apigee-edge']) : []), 'model-endpoint'],
    pillar: 'model',
    part: null,
    active: true,
    title: 'Ask the model',
    text: `The agent sends the prompt and tool schema to ${inputs.modelMode === 'external-llm' ? 'an external Large Language Model (LLM) API' : pillars.model.selectedOption.shortName}${has('gatewayOut') ? ' through the egress gateway' : ''}.`,
    sources: has('gatewayOut') ? ['model-gets-context', 'gw-llm-access', ...pillars.model.selectedOption.sources] : ['model-gets-context', ...pillars.model.selectedOption.sources],
  });

  hops.push({
    id: 'gov-check',
    nodes: has('governance') ? ['model-endpoint', 'semantic-gov'] : ['model-endpoint', 'compute'],
    pillar: 'guardrails',
    part: 'governance',
    active: has('governance'),
    title: 'Check the action',
    text: has('governance')
      ? 'The model proposes an action. Action rules judge it before the agent sees it; a denied action is removed.'
      : 'Nothing checks proposed tool actions against semantic governance rules.',
    sources: ['gov-acts-on-reply', 'gov-sends-to-engine', 'gov-removes-action'],
  });

  /** @type {ComponentId[]} */
  const selfNodes = ['compute', 'identity'];
  if (has('gatewayOut')) selfNodes.push('gateway-out');
  if (inputs.encryption !== 'google-managed') selfNodes.push('kms-ekm');
  selfNodes.push('model-endpoint');
  if (inputs.googleData) selfNodes.push('dest:data');
  if (inputs.secretsStack === 'hashicorp-vault') selfNodes.push('hashicorp-vault');
  hops.push({
    id: 'as-itself',
    nodes: [...new Set(selfNodes)],
    pillar: 'identity',
    part: 'identity',
    active: idActive,
    title: 'Federated auth',
    text: has('identity')
      ? 'Secretless federated auth: Secure Production Identity Framework for Everyone (SPIFFE) or OIDC tokens authenticate IAM, Vault, or OIDC endpoints directly.'
      : idActive
        ? `Federated workload auth acts under ${pillars.identity.selectedOption.name}.`
        : 'The agent calls out without a dedicated identity.',
    sources: has('identity') ? ['id-own-id', 'id-spiffe-id', 'id-oidc-external', 'id-principal-format'] : pillars.identity.selectedOption.sources,
  });

  if (inputs.creds !== 'none' || inputs.secretsStack === 'hashicorp-vault') {
    /** @type {ComponentId} */
    const vaultNode = has('auth') ? 'auth-manager' : inputs.secretsStack === 'hashicorp-vault' ? 'hashicorp-vault' : 'secret-manager';
    /** @type {ComponentId[]} */
    const credNodes = ['identity', vaultNode];
    if (vaultNode === 'auth-manager') {
      credNodes.push('catalog');
      if (inputs.creds === 'user') credNodes.push('caller');
    }
    if (has('gatewayOut')) credNodes.push('gateway-out');
    if (inputs.encryption !== 'google-managed' && vaultNode === 'secret-manager') credNodes.push('kms-ekm');
    if (inputs.mcpServers > 0) credNodes.push('tools-mcp');
    if (inputs.apis > 0) credNodes.push('dest:api');
    hops.push({
      id: 'credential',
      nodes: [...new Set(credNodes)],
      pillar: 'secrets',
      part: 'auth',
      active: idActive,
      title: 'Brokered credential',
      text: has('auth')
        ? 'Brokered auth: Auth Manager checks Secure Production Identity Framework for Everyone (SPIFFE), reads the Agent Registry binding, and attaches tokens.'
        : inputs.secretsStack === 'hashicorp-vault'
          ? 'Brokered or federated secrets: the agent retrieves dynamic leases from customer-operated HashiCorp Vault.'
          : 'Brokered secrets: Secret Manager supplies stored keys and external credentials using the agent IAM identity.',
      sources: has('auth') ? ['id-agent-authenticates', 'id-attaches-credential', 'reg-binding-auth', 'id-no-raw-password'] : pillars.secrets.selectedOption.sources,
    });
  }

  const listed = has('access') && has('registry');
  /** @type {ComponentId[]} */
  const outNodes = [has('gatewayOut') ? 'gateway-out' : gwOpt === 'gw-apigee-standalone' ? 'apigee-edge' : 'gateway-out'];
  if (has('access')) outNodes.push('access-uap');
  if (has('registry')) outNodes.push('catalog');
  hops.push({
    id: 'out-check',
    nodes: [...new Set(outNodes)],
    pillar: 'gateway',
    part: 'access',
    active: gwActive,
    title: 'Is this allowed?',
    text: !gwActive
      ? 'Gateway checks are deferred for this prototype.'
      : listed
        ? 'The egress gateway checks IAM Unified Access Policies against Agent Registry. No matching rule, no call.'
        : gwOpt === 'gw-alb-armor-swp'
          ? 'Secure Web Proxy enforces outbound domain and URL allowlists.'
          : 'The outbound gateway checks whether the destination is allowed.',
    sources: listed ? ['gw-outbound-checks', 'gw-queries-registry', 'gw-blocked-by-default'] : pillars.gateway.selectedOption.sources,
  });

  /** @type {ComponentId[]} */
  const outScreenNodes = ['model-armor'];
  if (inputs.sandbox) outScreenNodes.push('sandbox-exec');
  if (inputs.mcpServers > 0) outScreenNodes.push('tools-mcp');
  if (inputs.otherAgents > 0) outScreenNodes.push('dest:a2a');
  if (inputs.apis > 0) outScreenNodes.push('dest:api');
  if (inputs.mcpServers + inputs.otherAgents + inputs.apis === 0) outScreenNodes.push('model-endpoint');
  hops.push({
    id: 'out-screen',
    nodes: [...new Set(outScreenNodes)],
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

  const hasRag = inputs.ragMode !== 'none';
  const answering = /** @type {const} */ (['mcp', 'agent', 'api', 'google']).filter((kind) => drawn(kind));
  if (answering.length || inputs.sandbox || hasRag) {
    /** @type {ComponentId[]} */
    const destNodes = [
      ...new Set([
        ...answering.map((kind) => DEST_NODES[kind]),
        ...(hasRag ? /** @type {ComponentId[]} */ (['rag-grounding']) : []),
        ...(inputs.sandbox ? /** @type {ComponentId[]} */ (['sandbox-exec']) : []),
      ]),
    ];
    const ragPhrase =
      inputs.ragMode === 'vertex-ai-search'
        ? 'Agent Search grounds responses over enterprise stores.'
        : inputs.ragMode === 'rag-engine'
          ? 'Vertex AI Retrieval-Augmented Generation (RAG) Engine retrieves grounded corpus passages.'
          : inputs.ragMode === 'google-search'
            ? 'Grounding with Google Search retrieves public web context.'
            : inputs.ragMode === 'byo-vector'
              ? 'AlloyDB or Cloud Spanner vector indexes return grounded context.'
              : '';
    const answerText = [
      answering.length ? 'Each approved destination checks the credential and answers.' : '',
      ragPhrase,
      inputs.sandbox ? 'Agent Sandbox executes isolated code or browser actions.' : '',
    ]
      .filter(Boolean)
      .join(' ');
    hops.push({
      id: 'answer',
      nodes: destNodes,
      pillar: 'tools',
      part: null,
      active: true,
      title: hasRag && !answering.length && !inputs.sandbox ? 'Ground and answer' : 'Destination answers',
      text: answerText,
      sources: [
        ...(answering.length ? /** @type {SourceId[]} */ (['id-tool-validates']) : []),
        ...(hasRag ? pillars.tools.selectedOption.sources.slice(0, 3) : []),
        ...(inputs.sandbox ? /** @type {SourceId[]} */ (['sb-ga', 'sb-no-inherited-identity']) : []),
      ],
    });
  }

  hops.push({
    id: 'reply-screen',
    nodes: ['model-armor', 'caller'],
    pillar: 'guardrails',
    part: 'armor',
    active: screenInActive,
    title: 'Screen the reply',
    text: screenInActive ? 'Screening inspects the reply before the caller sees it.' : 'Nothing screens the final reply.',
    sources: armorOn.in ? ['gw-screens-reply', 'gw-reply-verdict'] : ['alt-arm-direct-sanitize-response'],
  });

  /** @type {ComponentId[]} */
  const recordNodes = ['cloud-trace-log'];
  if (inputs.evalMode !== 'manual') recordNodes.push('eval-engine');
  if (inputs.siemStack === 'byo-siem') recordNodes.push('log-router-pubsub', 'external-siem');
  hops.push({
    id: 'record',
    nodes: recordNodes,
    pillar: 'eval',
    part: 'telemetry',
    active: evalActive || decisions.telemetry.included,
    title: 'Keep the record',
    text:
      inputs.siemStack === 'byo-siem'
        ? 'Traces feed Cloud Trace and evaluations while Log Router streams logs to external Security Information and Event Management (SIEM).'
        : evalActive
          ? 'Traces, logs, and evaluation scores record what the agent and gateway did.'
          : 'Logs and traces record execution; formal CI/CD evaluation checks are deferred.',
    sources: pillars.eval.selectedOption.sources,
  });

  return hops;
}

// Fail at load if any cited source does not exist.
for (const table of Object.values(HOST_TABLE)) {
  for (const cell of Object.values(table)) for (const id of [...cell.sources, ...(cell.disagrees ?? [])]) sourceFor(id);
}
for (const list of REGION_LISTS) sourceFor(list.fact);
for (const part of PART_IDS) for (const id of PART_NAMES[part].sources) sourceFor(id);
