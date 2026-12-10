// @ts-check
/**
 * Shared by the test files: a seeded random sweep over every v3 input, the same on every run.
 * Not a test file itself (node --test picks up *.test.js only).
 */
import { DEFAULT_INPUTS, REGIONS } from '../js/fields.js';

/** @typedef {import('../js/types.js').Inputs} Inputs */

const HOSTS = /** @type {const} */ (['runtime', 'cloudrun', 'gke', 'other']);
const FRAMEWORKS = /** @type {const} */ (['adk', 'langgraph', 'langchain', 'crewai', 'llamaindex', 'ag2', 'custom']);
const CRITICALITIES = /** @type {const} */ (['tier3', 'tier2', 'tier1']);
const MULTI_REGIONS = /** @type {const} */ (['auto', 'single', 'multi']);
const MODEL_MODES = /** @type {const} */ (['gemini-payg', 'gemini-pt', 'gemini-global', 'model-garden-3p', 'external-llm']);
const MEMORY_MODES = /** @type {const} */ (['stateless', 'sessions', 'memory-bank', 'external-dr']);
const RAG_MODES = /** @type {const} */ (['none', 'vertex-ai-search', 'rag-engine', 'google-search', 'byo-vector', 'byo-vector-external']);
const EVAL_MODES = /** @type {const} */ (['manual', 'offline', 'online-offline']);
const ENCRYPTIONS = /** @type {const} */ (['google-managed', 'cmek', 'ekm']);
const SECRETS_STACKS = /** @type {const} */ (['gcp-native', 'hashicorp-vault']);
const IDP_STACKS = /** @type {const} */ (['gcp-iam', 'byo-idp']);
const SIEM_STACKS = /** @type {const} */ (['cloud-native', 'byo-siem']);
const EVAL_STACKS = /** @type {const} */ (['gcp-native', 'byo-oss-eval', 'hybrid-eval']);
const AUTHZ_MODELS = /** @type {const} */ (['agent-rbac', 'user-obo', 'hitl-policy']);
const TOOL_ACCESSES = /** @type {const} */ (['direct', 'apigee-proxy', 'apigee-checks']);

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
  const ov = () => pick(/** @type {const} */ (['auto', 'auto', 'auto', 'opt1', 'opt2', 'opt3', 'defer']));
  const small = () => pick([0, 0, 1, 2, 5]);
  return {
    ...DEFAULT_INPUTS,
    criticality: pick(CRITICALITIES),
    multiRegion: pick(MULTI_REGIONS),
    callers: pick(/** @type {const} */ (['app', 'ge', 'agents', 'jobs'])),
    framework: pick(FRAMEWORKS),
    host: pick(HOSTS),
    region: pick(REGIONS),
    modelMode: pick(MODEL_MODES),
    memoryMode: pick(MEMORY_MODES),
    ragMode: pick(RAG_MODES),
    evalMode: pick(EVAL_MODES),
    mcpServers: small(),
    otherAgents: small(),
    apis: small(),
    toolAccess: pick(TOOL_ACCESSES),
    googleData: rnd() < 0.5,
    sandbox: rnd() < 0.35,
    privateDest: rnd() < 0.3,
    creds: pick(/** @type {const} */ (['none', 'own', 'user'])),
    actions: pick(/** @type {const} */ (['read', 'write'])),
    sensitivity: pick(/** @type {const} */ (['public', 'internal', 'personal', 'regulated'])),
    untrusted: rnd() < 0.4,
    vpcsc: rnd() < 0.2,
    encryption: pick(ENCRYPTIONS),
    hipaa: rnd() < 0.2,
    dataResidency: rnd() < 0.25,
    authzModel: pick(AUTHZ_MODELS),
    enableGovernance: rnd() < 0.25,
    allowPreview: rnd() < 0.7,
    secretsStack: pick(SECRETS_STACKS),
    idpStack: pick(IDP_STACKS),
    siemStack: pick(SIEM_STACKS),
    evalStack: pick(EVAL_STACKS),
    ov_identity: ov(),
    ov_secrets: ov(),
    ov_gateway: ov(),
    ov_guardrails: ov(),
    ov_memory: ov(),
    ov_tools: ov(),
    ov_eval: ov(),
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
