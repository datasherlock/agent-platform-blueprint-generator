// @ts-check
/**
 * This tool's own rules and gaps (SPEC 5.7). None of these is in the documentation, and the app says so
 * wherever one is shown: a source of kind 'none' is drawn under the heading "Not in the documentation".
 */

/** @typedef {import('./types.js').NoneSource} NoneSource */

/** @type {Readonly<Record<string, NoneSource>>} */
export const CONVENTIONS = {
  'c-trying': {
    kind: 'none',
    id: 'c-trying',
    note: 'The documentation does not say when Agent Identity can be skipped. This tool treats it as optional while you are only trying things out.',
  },
  'c-egress-when': {
    kind: 'none',
    id: 'c-egress-when',
    note: 'The documentation describes what an egress gateway does, not when you need one. This tool includes it when a production agent, or one that sees sensitive data, calls anything beyond its model.',
  },
  'c-screen-when': {
    kind: 'none',
    id: 'c-screen-when',
    note: 'The documentation says what Model Armor screens for, not when to use it. This tool includes it for personal, confidential or regulated data and for outside content, when a door can read some of the traffic.',
  },
  'c-rules-when': {
    kind: 'none',
    id: 'c-rules-when',
    note: 'The documentation does not say which agents need semantic governance. This tool suggests it when the agent can change things, and leaves the choice to you.',
  },
  'c-ge-ingress': {
    kind: 'none',
    id: 'c-ge-ingress',
    note: "No page read says whether a call from Gemini Enterprise to an agent on Agent Runtime passes that agent's ingress gateway.",
  },
  'c-hipaa-silent': {
    kind: 'none',
    id: 'c-hipaa-silent',
    note: 'No page read makes a HIPAA statement for Agent Gateway, Agent Identity, Agent Registry, Model Armor on a gateway or semantic governance.',
  },
};
