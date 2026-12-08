// @ts-check
/**
 * Example agents to start from. Every example sets the same keys: who uses the agent, what it reaches
 * and how risky it is. So the result never depends on the order of clicks.
 * The framework, host, region, model, compliance switches, names and the user's own choices stay as they are. Pure.
 */

/**
 * @typedef {import('./types.js').Inputs} Inputs
 * @typedef {import('./types.js').InputKey} InputKey
 *
 * @typedef {Object} Example
 * @property {string} id
 * @property {string} name   what the pill says
 * @property {string} about  what a click sets, in one or two sentences
 * @property {Partial<Inputs>} patch
 */

/** The keys every example sets (SPEC 4.4). */
export const EXAMPLE_KEYS = /** @type {const} */ ([
  'env',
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
    name: 'Notebook prototype',
    about: 'Trying things out: it reads Google Cloud data, calls no tools and sees only public data.',
    patch: {
      env: 'trying',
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
    name: 'Customer-facing agent that takes actions',
    about:
      'In production: 3 tool servers, 1 outside API and Google Cloud data. It signs in as the user, sees personal data, reads outside content and can change things.',
    patch: {
      env: 'production',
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
    name: 'Agent that calls other agents',
    about:
      'In production: called by other agents, it calls 2 agents and 1 tool server with its own keys. It sees internal data and can change things.',
    patch: {
      env: 'production',
      callers: 'agents',
      mcpServers: 1,
      otherAgents: 2,
      apis: 0,
      googleData: false,
      creds: 'own',
      privateDest: false,
      sensitivity: 'internal',
      actions: 'write',
      untrusted: false,
    },
  },
];

/**
 * The inputs after an example is applied: the example's own values over what is there now.
 * @param {Example} example
 * @param {Inputs} current
 * @returns {Inputs}
 */
export function exampleInputs(example, current) {
  return { ...current, ...example.patch };
}

/**
 * The example whose values the inputs hold right now, so its pill can show as pressed.
 * Any edit to one of those values ends the match.
 * @param {Inputs} inputs
 * @returns {string | null}  the example's id
 */
export function matchingExample(inputs) {
  for (const example of EXAMPLES) {
    const keys = /** @type {InputKey[]} */ (Object.keys(example.patch));
    if (keys.every((key) => inputs[key] === example.patch[key])) return example.id;
  }
  return null;
}
