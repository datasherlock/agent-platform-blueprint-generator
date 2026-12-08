// @ts-check
/**
 * Shared by the test files: a seeded random sweep over every input, the same on every run.
 * Not a test file itself (node --test picks up *.test.js only).
 */
import { DEFAULT_INPUTS, REGIONS } from '../js/fields.js';

/** @typedef {import('../js/types.js').Inputs} Inputs */

const HOSTS = /** @type {const} */ (['runtime', 'cloudrun', 'gke', 'other']);
const FRAMEWORKS = /** @type {const} */ (['adk', 'langgraph', 'langchain', 'llamaindex', 'ag2', 'custom']);

/** A small seeded generator, so the random sweep is the same on every run. @param {number} seed */
export function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** @param {() => number} rnd @returns {Inputs} */
export function randomInputs(rnd) {
  /** @template T @param {readonly T[]} list @returns {T} */
  const pick = (list) => /** @type {T} */ (list[Math.floor(rnd() * list.length)]);
  const ov = () => pick(/** @type {const} */ (['auto', 'auto', 'auto', 'on', 'off']));
  const small = () => pick([0, 0, 1, 2, 5]);
  return {
    ...DEFAULT_INPUTS,
    framework: pick(FRAMEWORKS),
    host: pick(HOSTS),
    region: pick(REGIONS),
    env: pick(/** @type {const} */ (['trying', 'production'])),
    callers: pick(/** @type {const} */ (['app', 'ge', 'agents', 'jobs'])),
    model: pick(/** @type {const} */ (['google', 'external'])),
    mcpServers: small(),
    otherAgents: small(),
    apis: small(),
    googleData: rnd() < 0.5,
    creds: pick(/** @type {const} */ (['none', 'own', 'user'])),
    privateDest: rnd() < 0.3,
    sensitivity: pick(/** @type {const} */ (['public', 'internal', 'personal', 'regulated'])),
    actions: pick(/** @type {const} */ (['read', 'write'])),
    untrusted: rnd() < 0.4,
    allowPreview: rnd() < 0.7,
    vpcsc: rnd() < 0.2,
    cmek: rnd() < 0.2,
    hipaa: rnd() < 0.2,
    ov_identity: ov(),
    ov_gatewayIn: ov(),
    ov_gatewayOut: ov(),
    ov_registry: ov(),
    ov_armor: ov(),
    ov_governance: ov(),
    ov_auth: ov(),
    ov_telemetry: ov(),
    have: /** @type {const} */ (['gatewayIn', 'gatewayOut', 'armor', 'governance']).filter(() => rnd() < 0.2),
  };
}

/**
 * @param {number} n
 * @param {number} [seed]
 * @returns {Inputs[]}
 */
export function sweep(n, seed = 20261208) {
  const rnd = seeded(seed);
  return Array.from({ length: n }, () => randomInputs(rnd));
}
