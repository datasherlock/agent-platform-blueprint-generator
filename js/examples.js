// @ts-check
/**
 * Starter presets, 1-click What-If triggers (SPEC-v2 §4.3), and predictive smart coupling (#126).
 * Starter presets set the same eleven workload keys: criticality, callers, destinations, risk.
 * Framework, host, region, model, compliance switches, names and pillar choices stay as they are. Pure.
 */

/**
 * @typedef {import('./types.js').Inputs} Inputs
 * @typedef {import('./types.js').InputKey} InputKey
 *
 * @typedef {Object} Example
 * @property {string} id
 * @property {string} name   what the preset pill says
 * @property {string} about  what a click sets, in one or two sentences
 * @property {Partial<Inputs>} patch
 *
 * @typedef {Object} WhatIfPreset
 * @property {string} id
 * @property {string} label  short button/menu label
 * @property {string} about  what architectural shift this explores
 * @property {Partial<Inputs>} patch
 */

/** The eleven keys every starter preset sets (SPEC-v2 §4.3). */
export const EXAMPLE_KEYS = /** @type {const} */ ([
  'criticality',
  'callers',
  'mcpServers',
  'otherAgents',
  'apis',
  'googleData',
  'creds',
  'privateDest',
  'sensitivity',
  'actions',
  'untrusted',
]);

/** @type {readonly Example[]} */
export const EXAMPLES = [
  {
    id: 'prototype',
    name: 'Prototype in notebook',
    about: 'Tier 3 prototype: reads Google Cloud data, calls no tools and sees only public data.',
    patch: {
      criticality: 'tier3',
      callers: 'app',
      mcpServers: 0,
      otherAgents: 0,
      apis: 0,
      googleData: true,
      creds: 'none',
      privateDest: false,
      sensitivity: 'public',
      actions: 'read',
      untrusted: false,
    },
  },
  {
    id: 'customer',
    name: 'Customer-facing agent',
    about:
      'Tier 2 agent: 3 tool servers, 1 outside API and Google Cloud data. It signs in as the user, sees personal data, reads outside content and can change things.',
    patch: {
      criticality: 'tier2',
      callers: 'app',
      mcpServers: 3,
      otherAgents: 0,
      apis: 1,
      googleData: true,
      creds: 'user',
      privateDest: false,
      sensitivity: 'personal',
      actions: 'write',
      untrusted: true,
    },
  },
  {
    id: 'multi-agent',
    name: 'Tier 1 multi-agent system',
    about:
      'Tier 1 critical agent: called by other agents, it calls 2 agents and 1 tool server with its own keys. It sees regulated data and can change things.',
    patch: {
      criticality: 'tier1',
      callers: 'agents',
      mcpServers: 1,
      otherAgents: 2,
      apis: 0,
      googleData: false,
      creds: 'own',
      privateDest: false,
      sensitivity: 'regulated',
      actions: 'write',
      untrusted: false,
    },
  },
];

/** Six 1-click What-If triggers (SPEC-v2 §4.3). */
/** @type {readonly WhatIfPreset[]} */
export const WHAT_IF_PRESETS = [
  {
    id: 'langgraph',
    label: 'Switch to LangGraph',
    about: 'See how Secret Manager, Direct Model Armor, and OpenTelemetry replace ADK-only features.',
    patch: { framework: 'langgraph' },
  },
  {
    id: 'cloudrun',
    label: 'Move to Cloud Run',
    about: 'Compare Serverless Containers with global Load Balancer, Google Cloud Armor, and Secure Web Proxy.',
    patch: { host: 'cloudrun' },
  },
  {
    id: 'gke',
    label: 'Move to GKE',
    about: 'Compare Managed Kubernetes with Workload Identity Federation, Multi-cluster Gateway, and Secure Web Proxy.',
    patch: { host: 'gke' },
  },
  {
    id: 'other',
    label: 'Run outside Google Cloud',
    about: 'See how Apigee boundary, external Workload Identity Federation, and Direct Model Armor govern hybrid agents.',
    patch: { host: 'other' },
  },
  {
    id: 'tier1',
    label: 'Upgrade to Tier 1',
    about: 'Raise criticality to mission-critical to activate multi-region topology and strict resilience checks.',
    patch: { criticality: 'tier1' },
  },
  {
    id: 'ga-only',
    label: 'GA-only (no Preview)',
    about: 'Rule out Preview features and promote generally available alternatives.',
    patch: { allowPreview: false },
  },
];

/**
 * Predictive smart coupling for high-leverage lead-sentence choices (#126).
 * Suggests dependent defaults only for keys not explicitly touched by the user,
 * and never overwrites `host` or `framework`.
 * @param {Inputs} prev
 * @param {Inputs} next
 * @param {Iterable<InputKey>} touched
 * @returns {{ patch: Partial<Inputs>, reason: string }}
 */
export function coupledDefaults(prev, next, touched) {
  const locked = touched instanceof Set ? touched : new Set(touched);
  /** @type {Partial<Inputs>} */
  const patch = {};
  /** @type {string[]} */
  const reasons = [];

  if (prev.criticality !== next.criticality) {
    if (next.criticality === 'tier1') {
      if (!locked.has('allowPreview') && next.allowPreview !== false) {
        patch.allowPreview = false;
        reasons.push('Tier 1 defaults: GA-only features');
      }
    } else if (next.criticality === 'tier3') {
      /** @type {string[]} */
      const cleared = [];
      if (!locked.has('vpcsc') && next.vpcsc !== false && next.sensitivity !== 'regulated') {
        patch.vpcsc = false;
        cleared.push('VPC-SC');
      }
      if (!locked.has('cmek') && next.cmek !== false) {
        patch.cmek = false;
        cleared.push('CMEK');
      }
      if (!locked.has('hipaa') && next.hipaa !== false) {
        patch.hipaa = false;
        cleared.push('HIPAA');
      }
      if (!locked.has('enableGovernance') && next.enableGovernance !== false) {
        patch.enableGovernance = false;
        cleared.push('action rules');
      }
      if (cleared.length > 0) reasons.push(`Tier 3 prototype defaults: cleared ${cleared.join(', ')}`);
    }
  }

  if (prev.sensitivity !== next.sensitivity && next.sensitivity === 'regulated') {
    if (!locked.has('vpcsc') && next.vpcsc !== true) {
      patch.vpcsc = true;
      reasons.push('Regulated data default: enabled VPC-SC perimeter');
    }
  }

  return { patch, reason: reasons.join('; ') };
}

/**
 * The inputs after a preset is applied: the preset's values over what is there now.
 * @param {Example} example
 * @param {Inputs} current
 * @returns {Inputs}
 */
export function exampleInputs(example, current) {
  return { ...current, ...example.patch };
}

/**
 * The starter preset whose values the inputs hold right now, so its pill can show as pressed.
 * Any edit to one of those values ends the match.
 * @param {Inputs} inputs
 * @returns {string | null}  the preset's id
 */
export function matchingExample(inputs) {
  for (const example of EXAMPLES) {
    const keys = /** @type {InputKey[]} */ (Object.keys(example.patch));
    if (keys.every((key) => inputs[key] === example.patch[key])) return example.id;
  }
  return null;
}
