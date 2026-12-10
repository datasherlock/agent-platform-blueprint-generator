// @ts-check
/**
 * v3 Customer Archetype Quick-Starts, 1-click What-If triggers, predictive smart coupling,
 * and inline control badges (SPEC-v3 sections 2.2 and 3.1). Pure.
 */
import { DEFAULT_INPUTS } from './fields.js';

/**
 * @typedef {import('./types.js').Inputs} Inputs
 * @typedef {import('./types.js').InputKey} InputKey
 *
 * @typedef {Object} Example
 * @property {string} id
 * @property {string} name   what the archetype button says
 * @property {string} about  what a click sets, in one or two sentences
 * @property {Partial<Inputs>} patch
 *
 * @typedef {Object} WhatIfPreset
 * @property {string} id
 * @property {string} label  short button/menu label
 * @property {string} about  what architectural shift this explores
 * @property {Partial<Inputs>} patch
 *
 * @typedef {Object} ChoiceBadge
 * @property {string} tag
 * @property {'accent'|'warn'|'muted'} tone
 * @property {string} [note]
 */

/** Five Customer Archetype Quick-Starts (SPEC-v3 section 2.2). */
/** @type {readonly Example[]} */
export const EXAMPLES = [
  {
    id: 'tier1-regulated',
    name: 'Tier-1 Regulated',
    about:
      'Mission-critical LangGraph agent on Cloud Run with Provisioned Throughput, external state, External Key Manager encryption, and strict regional residency.',
    patch: {
      criticality: 'tier1',
      multiRegion: 'auto',
      callers: 'app',
      framework: 'langgraph',
      host: 'cloudrun',
      modelMode: 'gemini-pt',
      memoryMode: 'external-dr',
      ragMode: 'none',
      evalMode: 'online-offline',
      mcpServers: 3,
      otherAgents: 0,
      apis: 0,
      googleData: true,
      sandbox: false,
      privateDest: false,
      creds: 'none',
      actions: 'write',
      sensitivity: 'regulated',
      untrusted: true,
      vpcsc: true,
      encryption: 'ekm',
      hipaa: false,
      dataResidency: true,
      enableGovernance: false,
      allowPreview: false,
      secretsStack: 'gcp-native',
      idpStack: 'gcp-iam',
      siemStack: 'cloud-native',
    },
  },
  {
    id: 'enterprise-rag',
    name: 'Enterprise RAG + Memory',
    about:
      'Tier 2 ADK agent for Gemini Enterprise users with Agent Search RAG grounding, Memory Bank, two tool servers, and online evaluations.',
    patch: {
      criticality: 'tier2',
      multiRegion: 'auto',
      callers: 'ge',
      framework: 'adk',
      host: 'runtime',
      modelMode: 'gemini-payg',
      memoryMode: 'memory-bank',
      ragMode: 'vertex-ai-search',
      evalMode: 'online-offline',
      mcpServers: 2,
      otherAgents: 0,
      apis: 0,
      googleData: true,
      sandbox: false,
      privateDest: false,
      creds: 'none',
      actions: 'read',
      sensitivity: 'internal',
      untrusted: false,
      vpcsc: false,
      encryption: 'google-managed',
      hipaa: false,
      dataResidency: false,
      enableGovernance: false,
      allowPreview: true,
      secretsStack: 'gcp-native',
      idpStack: 'gcp-iam',
      siemStack: 'cloud-native',
    },
  },
  {
    id: 'langgraph-gke-vault',
    name: 'LangGraph + GKE + Vault',
    about:
      'Tier 2 LangGraph agent on GKE calling Model Garden partner models, federated identity, HashiCorp Vault secrets, and third-party logging export.',
    patch: {
      criticality: 'tier2',
      multiRegion: 'auto',
      callers: 'app',
      framework: 'langgraph',
      host: 'gke',
      modelMode: 'model-garden-3p',
      memoryMode: 'sessions',
      ragMode: 'none',
      evalMode: 'offline',
      mcpServers: 2,
      otherAgents: 0,
      apis: 0,
      googleData: true,
      sandbox: false,
      privateDest: false,
      creds: 'own',
      actions: 'write',
      sensitivity: 'internal',
      untrusted: false,
      vpcsc: false,
      encryption: 'google-managed',
      hipaa: false,
      dataResidency: false,
      enableGovernance: false,
      allowPreview: true,
      secretsStack: 'hashicorp-vault',
      idpStack: 'byo-idp',
      siemStack: 'byo-siem',
    },
  },
  {
    id: 'hybrid-apigee',
    name: 'Hybrid / External + Apigee',
    about:
      'Tier 1 CrewAI agent outside Google Cloud governed at the Apigee edge with external models, multi-region state, external identity, and third-party logging.',
    patch: {
      criticality: 'tier1',
      multiRegion: 'auto',
      callers: 'app',
      framework: 'crewai',
      host: 'other',
      modelMode: 'external-llm',
      memoryMode: 'external-dr',
      ragMode: 'none',
      evalMode: 'offline',
      mcpServers: 2,
      otherAgents: 0,
      apis: 2,
      googleData: true,
      sandbox: false,
      privateDest: false,
      creds: 'own',
      actions: 'write',
      sensitivity: 'personal',
      untrusted: false,
      vpcsc: false,
      encryption: 'google-managed',
      hipaa: false,
      dataResidency: false,
      enableGovernance: false,
      allowPreview: false,
      secretsStack: 'gcp-native',
      idpStack: 'byo-idp',
      siemStack: 'byo-siem',
    },
  },
  {
    id: 'fast-prototype',
    name: 'Fast Prototype',
    about:
      'Tier 3 stateless ADK prototype on Agent Runtime using pay-as-you-go Gemini, manual checks, zero tools, and public data only.',
    patch: {
      criticality: 'tier3',
      multiRegion: 'auto',
      callers: 'app',
      framework: 'adk',
      host: 'runtime',
      modelMode: 'gemini-payg',
      memoryMode: 'stateless',
      ragMode: 'none',
      evalMode: 'manual',
      mcpServers: 0,
      otherAgents: 0,
      apis: 0,
      googleData: true,
      sandbox: false,
      privateDest: false,
      creds: 'none',
      actions: 'read',
      sensitivity: 'public',
      untrusted: false,
      vpcsc: false,
      encryption: 'google-managed',
      hipaa: false,
      dataResidency: false,
      enableGovernance: false,
      allowPreview: true,
      secretsStack: 'gcp-native',
      idpStack: 'gcp-iam',
      siemStack: 'cloud-native',
    },
  },
];

/** 1-click What-If triggers for the Compare tab and top bar. */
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
    about: 'Compare Serverless Containers with Global Load Balancer, Google Cloud Armor, and Secure Web Proxy.',
    patch: { host: 'cloudrun' },
  },
  {
    id: 'gke',
    label: 'Move to GKE',
    about: 'Compare Managed Kubernetes with Workload Identity Federation, Multi-Cluster Gateway, and Secure Web Proxy.',
    patch: { host: 'gke' },
  },
  {
    id: 'other',
    label: 'Run outside Google Cloud',
    about: 'See how Apigee edge, external Workload Identity Federation, and Direct Model Armor govern hybrid agents.',
    patch: { host: 'other' },
  },
  {
    id: 'provisioned-throughput',
    label: 'Reserve Provisioned Throughput',
    about: 'Compare fixed-term reserved Gemini throughput against pay-as-you-go regional endpoints.',
    patch: { modelMode: 'gemini-pt' },
  },
  {
    id: 'byo-stack',
    label: 'Bring Vault, Okta & Splunk',
    about: 'Compare customer-managed Vault secrets, federated identity, and third-party logging exports against Google defaults.',
    patch: { secretsStack: 'hashicorp-vault', idpStack: 'byo-idp', siemStack: 'byo-siem' },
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
  {
    id: 'hybrid-rag-eval',
    label: 'External Vector DB + Hybrid Evals',
    about: 'Explore external Pinecone or Weaviate vectors with Vertex AI and RAGAS or DeepEval evaluations.',
    patch: { ragMode: 'byo-vector-external', evalStack: 'hybrid-eval', evalMode: 'online-offline' },
  },
  {
    id: 'apigee-tool-proxy',
    label: 'Front Tools with Apigee Proxy',
    about: 'Route tool and API calls through an in-path Apigee proxy so backends accept only the API gateway.',
    patch: { toolAccess: 'apigee-proxy' },
  },
];

/**
 * Whether multi-region topology is active for an input state.
 * @param {Inputs} inputs
 * @returns {boolean}
 */
function isMultiRegionActive(inputs) {
  return inputs.multiRegion === 'multi' || (inputs.multiRegion === 'auto' && inputs.criticality === 'tier1');
}

/**
 * Predictive smart coupling for high-leverage workbench changes (SPEC-v3 section 3.1).
 * Suggests dependent defaults only for keys not manually touched by the user,
 * never overwrites `host` or `framework`, and never creates an automatic CMEK multi-region conflict.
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
  const multiRegionActive = isMultiRegionActive(next);

  if (prev.criticality !== next.criticality) {
    if (next.criticality === 'tier1') {
      /** @type {string[]} */
      const enabled = [];
      if (!locked.has('allowPreview') && next.allowPreview !== false) {
        patch.allowPreview = false;
        enabled.push('GA-only features');
      }
      if (!locked.has('evalMode') && next.evalMode !== 'online-offline') {
        patch.evalMode = 'online-offline';
        enabled.push('online and offline evaluations');
      }
      if (multiRegionActive && !locked.has('memoryMode') && next.memoryMode !== 'stateless' && next.memoryMode !== 'external-dr') {
        patch.memoryMode = 'external-dr';
        enabled.push('external durable state');
      }
      if (enabled.length > 0) reasons.push(`Tier 1 defaults: ${enabled.join(', ')}`);
    } else if (next.criticality === 'tier3') {
      /** @type {string[]} */
      const cleared = [];
      if (!locked.has('vpcsc') && next.vpcsc !== false && next.sensitivity !== 'regulated') {
        patch.vpcsc = false;
        cleared.push('VPC-SC');
      }
      if (!locked.has('hipaa') && next.hipaa !== false) {
        patch.hipaa = false;
        cleared.push('HIPAA');
      }
      if (!locked.has('dataResidency') && next.dataResidency !== false) {
        patch.dataResidency = false;
        cleared.push('strict residency');
      }
      if (!locked.has('encryption') && next.encryption !== 'google-managed') {
        patch.encryption = 'google-managed';
        cleared.push('Google-managed encryption');
      }
      if (!locked.has('evalMode') && next.evalMode !== 'manual') {
        patch.evalMode = 'manual';
        cleared.push('manual evaluations');
      }
      if (!locked.has('enableGovernance') && next.enableGovernance !== false) {
        patch.enableGovernance = false;
        cleared.push('action rules');
      }
      if (cleared.length > 0) reasons.push(`Tier 3 prototype defaults: set ${cleared.join(', ')}`);
    }
  }

  if (prev.sensitivity !== next.sensitivity && next.sensitivity === 'regulated') {
    /** @type {string[]} */
    const regulatedChanges = [];
    if (!locked.has('vpcsc') && next.vpcsc !== true) {
      patch.vpcsc = true;
      regulatedChanges.push('VPC-SC perimeter');
    }
    if (!locked.has('dataResidency') && next.dataResidency !== true) {
      patch.dataResidency = true;
      regulatedChanges.push('strict regional residency');
    }
    // Never auto-set CMEK on multi-regional Agent Runtime, where CMEK is unsupported.
    if (!(next.host === 'runtime' && multiRegionActive) && !locked.has('encryption') && next.encryption === 'google-managed') {
      patch.encryption = 'cmek';
      regulatedChanges.push('Cloud KMS CMEK');
    }
    if (regulatedChanges.length > 0) reasons.push(`Regulated data defaults: enabled ${regulatedChanges.join(', ')}`);
  }

  if (
    !isMultiRegionActive(prev) &&
    multiRegionActive &&
    patch.memoryMode === undefined &&
    !locked.has('memoryMode') &&
    next.memoryMode !== 'stateless' &&
    next.memoryMode !== 'external-dr'
  ) {
    patch.memoryMode = 'external-dr';
    reasons.push('Multi-region defaults: enabled external durable state');
  }

  const effectiveResidency = patch.dataResidency ?? next.dataResidency;
  if (!prev.dataResidency && effectiveResidency === true && next.modelMode === 'gemini-global' && !locked.has('modelMode')) {
    patch.modelMode = 'gemini-payg';
    reasons.push('Switched Gemini Global to Regional Pay-as-you-go because global lacks data residency');
  }

  return { patch, reason: reasons.join('; ') };
}

/**
 * Live inline Recommended / Conflict / guidance badges for Left Workbench controls (SPEC-v3 section 3.1).
 * Choice-specific badges are keyed by choice value; field-level hints use `'*'`.
 * @param {Inputs} inputs
 * @returns {Partial<Record<InputKey, Record<string, ChoiceBadge>>>}
 */
export function blankBadges(inputs) {
  /** @type {Partial<Record<InputKey, Record<string, ChoiceBadge>>>} */
  const badges = {};
  /**
   * @param {InputKey} key
   * @param {string} choiceOrWildcard
   * @param {ChoiceBadge} badge
   */
  const set = (key, choiceOrWildcard, badge) => {
    if (!badges[key]) badges[key] = {};
    badges[key][choiceOrWildcard] = badge;
  };

  if (inputs.criticality === 'tier1') {
    set('host', 'cloudrun', { tag: 'Recommended · 99.95% SLA', tone: 'accent' });
    set('host', 'gke', { tag: 'Recommended · 99.95% SLA', tone: 'accent' });
    set('host', 'runtime', { tag: 'No published SLA', tone: 'muted' });
  }

  if (inputs.callers === 'ge') {
    set(
      'host',
      'runtime',
      inputs.criticality === 'tier1'
        ? { tag: 'Recommended', tone: 'accent', note: 'Agent Runtime has no published SLA.' }
        : { tag: 'Recommended', tone: 'accent' },
    );
    set('framework', 'adk', { tag: 'Recommended', tone: 'accent' });
  }

  if (inputs.dataResidency) {
    set('modelMode', 'gemini-global', { tag: 'Conflict: no residency', tone: 'warn' });
    set('ragMode', 'rag-engine', { tag: 'Conflict: no residency', tone: 'warn' });
  }

  if (inputs.dataResidency || inputs.vpcsc || inputs.hipaa) {
    set('ragMode', 'byo-vector-external', {
      tag: 'External boundary',
      tone: 'warn',
      note: 'Queries and embeddings leave Google Cloud VPC boundaries.',
    });
  }

  if (inputs.ragMode !== 'none' && inputs.ragMode !== 'google-search') {
    set('evalStack', 'hybrid-eval', { tag: 'Recommended for RAG', tone: 'accent' });
  }

  if (inputs.host === 'runtime' && isMultiRegionActive(inputs) && inputs.sensitivity === 'regulated') {
    set('encryption', '*', {
      tag: 'CMEK requires single-region or Cloud Run/GKE',
      tone: 'warn',
      note: 'Agent Runtime and deployed Sessions do not support CMEK on multi-regional endpoints.',
    });
  }

  if (inputs.encryption === 'ekm' && inputs.secretsStack === 'hashicorp-vault') {
    set('secretsStack', 'hashicorp-vault', {
      tag: 'Not an EKM partner',
      tone: 'warn',
      note: 'Supported Cloud EKM partners are Fortanix, Futurex, and Thales only.',
    });
  }

  if (inputs.actions === 'write') {
    set('actions', '*', {
      tag: 'Pair with HITL approval',
      tone: 'muted',
      note: 'Enforce deterministic Human-in-the-Loop (HITL) approval in tool or application code.',
    });
  }

  return badges;
}

/**
 * The inputs after an archetype preset is applied: resets workload/stack/security/byo fields
 * to DEFAULT_INPUTS + the archetype's patch, while keeping region, project, agent, and have.
 * @param {Example} example
 * @param {Inputs} current
 * @returns {Inputs}
 */
export function exampleInputs(example, current) {
  return {
    ...DEFAULT_INPUTS,
    region: current.region,
    project: current.project,
    agent: current.agent,
    have: current.have,
    ...example.patch,
  };
}

/**
 * The archetype preset whose values the inputs hold right now, so its button can show as pressed.
 * Any edit to one of those values ends the match.
 * @param {Inputs} inputs
 * @returns {string | null}  the archetype's id
 */
export function matchingExample(inputs) {
  for (const example of EXAMPLES) {
    const keys = /** @type {InputKey[]} */ (Object.keys(example.patch));
    if (keys.every((key) => inputs[key] === example.patch[key])) return example.id;
  }
  return null;
}
