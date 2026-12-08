// @ts-check
/**
 * Prescriptive 10-pillar recommendation engine (SPEC-v3 section 4).
 * Layer B: maps inputs + Layer A capability matrix into ranked #1/#2/#3 options,
 * Recommended vs Defer verdicts, Why/When/When-Not guides, and ResilienceProfile.
 */
import { pillarOverrideKey } from './fields.js';
import { CRITICALITY_NAMES, PILLAR_IDS, PILLAR_NAMES, PRODUCT, hostShort } from './names.js';
import { sourceFor } from './sources.js';

/**
 * @typedef {import('./types.js').Inputs} Inputs
 * @typedef {import('./types.js').InputKey} InputKey
 * @typedef {import('./types.js').PartId} PartId
 * @typedef {import('./types.js').PillarId} PillarId
 * @typedef {import('./types.js').PillarOverride} PillarOverride
 * @typedef {import('./types.js').PillarOption} PillarOption
 * @typedef {import('./types.js').PillarGuide} PillarGuide
 * @typedef {import('./types.js').PillarRecommendation} PillarRecommendation
 * @typedef {import('./types.js').ResilienceProfile} ResilienceProfile
 * @typedef {import('./types.js').Availability} Availability
 * @typedef {import('./types.js').Plan} Plan
 * @typedef {import('./types.js').SourceId} SourceId
 *
 * @typedef {Object} LowLevelContext
 * @property {Record<PartId, Availability>} avail
 * @property {Plan['screenable']} screenable
 * @property {number} destinationCount
 * @property {{ gwExcluded: readonly string[], armRegions: readonly string[], govRegions: readonly string[], idPreviewRegions: readonly string[], hostRegions: readonly string[], memoryExcluded: readonly string[] }} regionLists
 * @property {(region: string) => string | null} secondaryRegion
 */

const APIGEE_SLA_FULL =
  'Apigee Enterprise, Plus, or Pay-as-you-go >=99.99% in 2+ regions with dual-region, multi-regional, or global Cloud Key Management Service (KMS) encryption key. Otherwise >=99.9%.';

/** @param {Inputs} inputs */
export function effectiveMultiRegion(inputs) {
  return inputs.multiRegion === 'multi' || (inputs.multiRegion === 'auto' && inputs.criticality === 'tier1');
}

/**
 * Applies `ov_<pillar>` override ('auto'|'opt1'|'opt2'|'opt3'|'defer') to ranked options and base verdict.
 * On 'auto', picks the first available option unless `allowUnavailableFirst` is explicitly requested.
 * @param {PillarId} pillar
 * @param {Inputs} inputs
 * @param {'recommended'|'defer'} autoVerdict
 * @param {PillarOption[]} options
 * @param {boolean} [preferSelectedFirst]
 * @returns {{ verdict: 'recommended'|'defer', override: PillarOverride, selectedOption: PillarOption }}
 */
function applyOverride(pillar, inputs, autoVerdict, options, preferSelectedFirst = false) {
  const key = pillarOverrideKey(pillar);
  const override = key ? /** @type {PillarOverride} */ (inputs[key]) : 'auto';
  const first = /** @type {PillarOption} */ (options[0]);
  const firstAvailable = preferSelectedFirst ? first : (options.find((opt) => opt.available) ?? first);
  if (override === 'defer' && key) {
    return { verdict: 'defer', override, selectedOption: firstAvailable };
  }
  if (override === 'opt1' || override === 'opt2' || override === 'opt3') {
    const idx = override === 'opt1' ? 0 : override === 'opt2' ? 1 : 2;
    const picked = options[idx] ?? first;
    return { verdict: 'recommended', override, selectedOption: picked };
  }
  return { verdict: autoVerdict, override, selectedOption: firstAvailable };
}

/** @param {Omit<PillarOption, 'rank'>[]} list @returns {PillarOption[]} */
function ranked(list) {
  return list.slice(0, 3).map((opt, i) => ({ ...opt, rank: /** @type {1|2|3} */ (i + 1) }));
}

/** @param {Inputs} inputs @param {LowLevelContext} ctx */
function buildResilience(inputs, ctx) {
  const multi = effectiveMultiRegion(inputs);
  const secondary = multi ? ctx.secondaryRegion(inputs.region) : null;
  const critLabel = CRITICALITY_NAMES[inputs.criticality];
  const hasOwnKeys = inputs.encryption !== 'google-managed';

  const rpoTarget = multi ? '<= 5 min' : inputs.criticality === 'tier2' ? '1 hour' : '24 hours';
  const rtoTarget = multi ? '<= 5 min' : inputs.criticality === 'tier2' ? '15 min' : '4 hours';
  const topologyLabel = multi
    ? 'Multi-region active-active or failover'
    : inputs.criticality === 'tier2'
      ? 'Single-region multi-zone High Availability (HA)'
      : 'Single-region prototype';

  /** @type {'native'|'customer-engineered'|'single-region'} */
  const haMode = multi ? (inputs.host === 'runtime' || inputs.host === 'other' ? 'customer-engineered' : 'native') : 'single-region';
  const haLabel =
    haMode === 'native'
      ? 'Native multi-region High Availability (HA) and Disaster Recovery (DR)'
      : haMode === 'customer-engineered'
        ? 'Customer-engineered High Availability (HA) and Disaster Recovery (DR) (not out-of-the-box (OOTB))'
        : 'Single-region High Availability (HA)';

  const compensatingPattern =
    haMode !== 'customer-engineered'
      ? undefined
      : inputs.host === 'runtime'
        ? 'Deploy Agent Runtime, Agent Gateway, Model Armor, and Auth Manager in both regions. Grant IAM to the project-wide agent principalSet and bind global IAM Unified Access Policies to both gateways. Front with Apigee across 2+ regions or a multi-region Cloud Run Backend for Frontend (BFF) behind Global External Application Load Balancer (ALB), plus multi-region Cloud Spanner.'
        : 'Deploy dual-cluster agents behind Apigee across 2+ regions or Global External Application Load Balancer (ALB), with externalized multi-region state and synchronized IAM Federation.';

  /** @type {SourceId[]} */
  const runtimeResilienceSources =
    haMode === 'customer-engineered'
      ? ['ha-vertex-sla-covered', 'ha-rt-multiregion-endpoints', 'c-rt-no-dr-docs', 'c-blueprint-rpo-rto', 'id-principalset', 'uap-bind-gateway', 'ha-spanner-sla']
      : ['ha-vertex-sla-covered', 'ha-rt-multiregion-endpoints', 'c-rt-no-dr-docs', 'c-blueprint-rpo-rto'];

  /** @type {Record<Inputs['host'], { sla: string, drGap: string, sources: SourceId[] }>} */
  const hostSla = {
    runtime: {
      sla: 'No published Service Level Agreement (SLA) for Agent Runtime or Agent Gateway.',
      drGap: 'No documented active-active failover, Recovery Point Objective (RPO), Recovery Time Objective (RTO), or backup/restore APIs for Agent Runtime, Sessions, Memory Bank, or Agent Gateway.',
      sources: runtimeResilienceSources,
    },
    cloudrun: {
      sla: '99.95% Cloud Run Service Level Agreement (SLA); >=99.99% Global External Application Load Balancer (ALB).',
      drGap: multi
        ? 'Multi-region Cloud Run fails over across regions using service health checks; minimum instance counts apply per region.'
        : 'Single-region Cloud Run provides zonal redundancy; deploy across multiple regions for cross-region failover.',
      sources: ['ha-run-sla', 'ha-lb-sla', 'ha-run-multiregion-purpose', 'ha-run-failover-health', 'c-blueprint-rpo-rto'],
    },
    gke: {
      sla: '99.95% GKE Regional/Autopilot control plane Service Level Agreement (SLA); >=99.99% Multi-cluster Gateway.',
      drGap: multi
        ? 'GKE regional clusters replicate control planes across zones; Multi-cluster Gateway balances traffic across clusters.'
        : 'Regional GKE clusters tolerate a single-zone outage; add Multi-cluster Gateway for cross-region failover.',
      sources: ['ha-gke-sla', 'ha-gke-regional-ha', 'ha-gke-mc-gateway', 'ha-lb-sla', 'c-blueprint-rpo-rto'],
    },
    other: {
      sla: `Customer-managed compute uptime. ${APIGEE_SLA_FULL}`,
      drGap: 'Disaster recovery (DR) failover and backup schedules depend on your external cluster and Apigee deployment.',
      sources: ['ha-apigee-sla', 'c-blueprint-rpo-rto'],
    },
  };

  const info = hostSla[inputs.host];
  /** @type {ResilienceProfile} */
  const profile = {
    criticality: inputs.criticality,
    criticalityLabel: critLabel,
    multiRegionRequested: inputs.multiRegion,
    multiRegionActive: multi,
    haMode,
    haLabel,
    ...(compensatingPattern ? { compensatingPattern } : {}),
    primaryRegion: inputs.region,
    secondaryRegion: secondary,
    topologyLabel,
    rpoTarget,
    rtoTarget,
    blueprintNote: 'Architecture blueprint target, not a Google Cloud Service Level Agreement (SLA).',
    verifiedSla: info.sla,
    drGapNote: info.drGap,
    sources: info.sources,
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optMulti = {
    id: 'res-multi-region',
    name: 'Multi-Region Active-Active or Failover DR',
    shortName: 'Multi-region DR',
    summary:
      haMode === 'customer-engineered'
        ? 'Customer-engineered dual-region deployment targeting Recovery Point Objective (RPO) <= 5 min and Recovery Time Objective (RTO) <= 5 min.'
        : 'Native multi-region deployment targeting Recovery Point Objective (RPO) <= 5 min and Recovery Time Objective (RTO) <= 5 min.',
    stage: 'ga',
    available: !(inputs.host === 'runtime' && hasOwnKeys),
    unavailableReason: inputs.host === 'runtime' && hasOwnKeys ? 'Customer-Managed Encryption Keys (CMEK) cannot be used on multi-regional Agent Runtime.' : undefined,
    sla: info.sla,
    pros: [
      'Targets <= 5 min Recovery Point Objective (RPO) and Recovery Time Objective (RTO) for Tier 1 workloads.',
      'Supports native global failover on Cloud Run and GKE Multi-cluster Gateway.',
    ],
    cons: [
      'Agent Runtime, Sessions, Memory Bank, and Agent Gateway have no documented cross-region Disaster Recovery (DR) failover.',
      'Customer-Managed Encryption Keys (CMEK) are disallowed on multi-regional Agent Runtime.',
    ],
    sources: ['ha-run-multiregion-purpose', 'ha-gke-mc-gateway', 'ha-rt-multiregion-endpoints', 'cmek-no-multiregion-runtime', 'c-blueprint-rpo-rto'],
    selectPatch: { multiRegion: 'multi' },
  };
  /** @type {Omit<PillarOption, 'rank'>} */
  const optRegional = {
    id: 'res-regional-ha',
    name: 'Single-Region Multi-Zone High Availability (HA)',
    shortName: 'Regional HA',
    summary:
      'Blueprint target Recovery Point Objective (RPO) 1 hour and Recovery Time Objective (RTO) 15 min in one region with High Availability (HA).',
    stage: 'ga',
    available: true,
    sla: info.sla,
    pros: [
      'Avoids cross-region residency complexity and supports single-region Customer-Managed Encryption Keys (CMEK).',
      'Works natively with regional Agent Gateway and Model Armor templates.',
    ],
    cons: ['No automatic cross-region failover during a whole-region outage.'],
    sources: ['ha-gke-regional-ha', 'rt-cmek-at-create', 'vpcsc-runtime-before-deploy', 'c-blueprint-rpo-rto'],
    selectPatch: { multiRegion: 'single' },
  };
  /** @type {Omit<PillarOption, 'rank'>} */
  const optDev = {
    id: 'res-single-dev',
    name: 'Single-Region Best-Effort (Prototype)',
    shortName: 'Prototype dev',
    summary:
      'Blueprint target Recovery Point Objective (RPO) 24 hours and Recovery Time Objective (RTO) 4 hours to keep prototype iteration fast.',
    stage: 'ga',
    available: true,
    sla: info.sla,
    pros: ['Minimal infrastructure setup while iterating on prompts and tools.'],
    cons: ['Not suited for business-operational or mission-critical production traffic.'],
    sources: ['c-blueprint-rpo-rto', 'c-trying'],
    selectPatch: { multiRegion: 'single', criticality: 'tier3' },
  };

  const ordered = multi
    ? ranked([optMulti, optRegional, optDev])
    : inputs.criticality === 'tier2'
      ? ranked([optRegional, optMulti, optDev])
      : ranked([optDev, optRegional, optMulti]);

  /** @type {PillarGuide} */
  const guide = {
    provides: `Sets High Availability (HA), Disaster Recovery (DR) topology, and blueprint Recovery Point Objective (${rpoTarget}) / Recovery Time Objective (${rtoTarget}) targets for ${critLabel}.`,
    whenToUse:
      'Use multi-region for Tier 1 mission-critical workloads; use single-region multi-zone HA for Tier 2 with Customer-Managed Encryption Keys (CMEK).',
    whenNotToUse:
      'Do not assume published Service Level Agreements (SLAs) on Agent Runtime. Neither Agent Runtime nor Agent Gateway lists an SLA or automated DR.',
    sources: info.sources,
  };

  const firstRes = /** @type {PillarOption} */ (ordered[0]);
  /** @type {PillarRecommendation} */
  const recommendation = {
    pillar: 'resilience',
    title: PILLAR_NAMES.resilience.title,
    verdict: 'recommended',
    deferTrigger: '',
    override: 'auto',
    selectedOption: firstRes,
    options: ordered,
    guide,
    decidedBy: ['criticality', 'multiRegion', 'host', 'region', 'encryption'],
    sources: info.sources,
  };

  return { profile, recommendation };
}

/** @param {Inputs} inputs @param {boolean} multi @returns {PillarRecommendation} */
function buildDeploy(inputs, multi) {
  /** @type {Record<Inputs['host'], Omit<PillarOption, 'rank'>>} */
  const catalog = {
    runtime: {
      id: 'deploy-runtime',
      name: 'Managed Agent Runtime (Agent Runtime)',
      shortName: 'Agent Runtime',
      summary: 'Fully managed agent execution with native Agent Identity, Agent Gateway, and ADK telemetry.',
      stage: 'unstated',
      available: true,
      sla: 'No published SLA for Agent Runtime',
      pros: ['Zero cluster or container operations; integrates directly with Agent Identity and Agent Gateway.', 'Supports us and eu multi-regional endpoints for runtime requests.'],
      cons: ['No published Service Level Agreement (SLA), active-active failover, or backup/restore APIs; revisions and traffic splitting are Preview.'],
      sources: ['rt-managed', 'rt-fw-adk-full', 'ha-rt-multiregion-endpoints', 'ha-vertex-sla-covered'],
      selectPatch: { host: 'runtime' },
    },
    cloudrun: {
      id: 'deploy-cloudrun',
      name: multi ? 'Serverless Containers (Cloud Run multi-region)' : 'Serverless Containers (Cloud Run)',
      shortName: multi ? 'Cloud Run (multi-region)' : 'Cloud Run',
      summary: 'Managed serverless containers with 99.95% Service Level Agreement (SLA) and native multi-region load balancer failover.',
      stage: 'ga',
      available: true,
      sla: '99.95% Cloud Run SLA',
      pros: ['99.95% published Service Level Agreement (SLA) and single-command multi-region deploy.', 'Runs any language or framework container behind Global External Application Load Balancer (ALB).'],
      cons: ['Managed Agent Gateway on Cloud Run is Limited Preview in 2 regions only.'],
      sources: ['ha-run-sla', 'ha-run-multiregion-purpose', 'ha-run-multiregion-cmd', 'ha-alb-serverless-neg'],
      selectPatch: { host: 'cloudrun' },
    },
    gke: {
      id: 'deploy-gke',
      name: multi ? 'Managed Kubernetes (GKE Multi-cluster)' : 'Managed Kubernetes (GKE)',
      shortName: multi ? 'GKE (multi-cluster)' : 'GKE',
      summary: 'Regional Kubernetes clusters with 99.95% control plane Service Level Agreement (SLA), multi-zone pods, and Multi-cluster Gateway.',
      stage: 'ga',
      available: true,
      sla: '99.95% GKE control plane SLA',
      pros: ['99.95% control plane Service Level Agreement (SLA), pod network isolation, and Workload Identity Federation (WIF).', 'Multi-cluster Gateway provides global failover across clusters.'],
      cons: ['Higher Kubernetes operational overhead; Agent Gateway on GKE is Preview in 2 regions only.'],
      sources: ['ha-gke-sla', 'ha-gke-regional-ha', 'ha-gke-mc-gateway'],
      selectPatch: { host: 'gke' },
    },
    other: {
      id: 'deploy-external',
      name: 'External or Self-Managed Compute',
      shortName: 'Outside Google Cloud',
      summary: 'Agents hosted on AWS, Azure, or on-premises clusters connecting through GCP boundary controls.',
      stage: 'unstated',
      available: true,
      sla: 'Customer-managed compute uptime',
      pros: ['Keeps compute on your existing cloud or on-premises cluster while federating identity to Google Cloud.'],
      cons: ['Cross-cloud Agent Gateway is Limited Preview; no inbound gateway capability is documented.'],
      sources: ['gwh-xc-limited', 'id-outside-gcp', 'alt-id-wif-external'],
      selectPatch: { host: 'other' },
    },
  };

  /** @type {Record<Inputs['host'], Inputs['host'][]>} */
  const orderByHost = {
    runtime: ['runtime', 'cloudrun', 'gke'],
    cloudrun: ['cloudrun', 'gke', 'runtime'],
    gke: ['gke', 'cloudrun', 'runtime'],
    other: ['other', 'cloudrun', 'gke'],
  };
  const options = ranked(orderByHost[inputs.host].map((h) => catalog[h]));
  const picked = /** @type {PillarOption} */ (options[0]);
  const jobSuffix =
    inputs.callers === 'jobs'
      ? ' For batch jobs, autonomous deferred scheduling (GA) saves 50% on model prices when run_config sits inside input.run_config.'
      : '';
  const jobSources = inputs.callers === 'jobs' ? /** @type {SourceId[]} */ (['sch-ga', 'sch-runtime-placement-gotcha']) : [];

  /** @type {PillarGuide} */
  const guide = {
    provides: picked.summary + jobSuffix,
    whenToUse:
      inputs.host === 'runtime'
        ? 'Best when you want turnkey Agent Development Kit (ADK) hosting and built-in Agent Gateway without managing containers.'
        : inputs.host === 'cloudrun'
          ? 'Best when you need a 99.95% published Service Level Agreement (SLA), multi-region failover, or custom containers.'
          : inputs.host === 'gke'
            ? 'Best for custom Kubernetes workloads needing multi-cluster routing and Workload Identity Federation (WIF).'
            : 'Best when compute stays on AWS, Azure, or on-premises while calling Google Cloud APIs or Apigee.',
    whenNotToUse:
      inputs.host === 'runtime'
        ? 'Avoid Agent Runtime alone if your compliance policy demands a published Service Level Agreement (SLA) or out-of-the-box (OOTB) cross-region Disaster Recovery (DR).'
        : 'Native Gemini Enterprise ADK agent registration needs Agent Runtime; other hosts register via agent-to-agent (A2A) Preview.',
    sources: [...new Set([...picked.sources, ...jobSources])],
  };

  return {
    pillar: 'deploy',
    title: PILLAR_NAMES.deploy.title,
    verdict: 'recommended',
    deferTrigger: '',
    override: 'auto',
    selectedOption: picked,
    options,
    guide,
    decidedBy: ['host', 'region', 'multiRegion', 'criticality'],
    sources: guide.sources,
  };
}

/** @param {Inputs} inputs @param {boolean} multi @returns {PillarRecommendation} */
function buildModel(inputs, multi) {
  const globalDisallowed = inputs.dataResidency || inputs.vpcsc || inputs.sensitivity === 'regulated';
  const multiRegionPscNote =
    inputs.privateDest && (inputs.modelMode === 'gemini-pt' || (inputs.host === 'runtime' && multi))
      ? ' Private VPC access needs Private Service Connect because Private Google Access is unsupported on us/eu endpoints.'
      : '';
  const multiRegionPscSources =
    inputs.privateDest && (inputs.modelMode === 'gemini-pt' || (inputs.host === 'runtime' && multi))
      ? /** @type {SourceId[]} */ (['mod-multiregion-psc', 'mod-multiregion-residency'])
      : [];

  /** @type {Record<Inputs['modelMode'], Omit<PillarOption, 'rank'>>} */
  const catalog = {
    'gemini-payg': {
      id: 'mod-regional-payg',
      name: 'Gemini Regional Endpoint (Pay-as-you-go)',
      shortName: 'Gemini Regional',
      summary: 'Routes Gemini model inference to your chosen Google Cloud region with pay-per-token billing and regional residency.',
      stage: 'ga',
      available: true,
      sla: 'Vertex AI SLA',
      pros: ['Honors regional data residency without cross-region model routing.', 'Zero upfront capacity commitment for spiky or business workloads.'],
      cons: ['Shared multi-tenant quota can experience 429 throttling under sudden traffic bursts.'],
      sources: ['ha-vertex-sla-covered', 'loc-residency'],
      selectPatch: { modelMode: 'gemini-payg' },
    },
    'gemini-pt': {
      id: 'mod-provisioned-throughput',
      name: 'Gemini Provisioned Throughput (PT)',
      shortName: 'Provisioned Throughput',
      summary: 'Fixed-cost, fixed-term reserved Gemini throughput (PT) covering single regions or us/eu jurisdictional multi-regions.',
      stage: 'ga',
      available: true,
      sla: 'Vertex AI SLA',
      pros: ['Eliminates noisy-neighbor latency variance for Tier 1 production agents.', 'One Provisioned Throughput (PT) commitment can cover an entire us or eu multi-region.'],
      cons: ['Needs fixed weekly or monthly capacity reservation; eu excludes the United Kingdom and Switzerland.'],
      sources: ['mod-pt-overview', 'mod-pt-when', 'mod-pt-multiregion', 'mod-multiregion-residency', 'c-model-pt-guidance'],
      selectPatch: { modelMode: 'gemini-pt' },
    },
    'gemini-global': {
      id: 'mod-global-endpoint',
      name: 'Gemini Global Endpoint (Dynamic Routing)',
      shortName: 'Gemini Global',
      summary: 'Dynamically routes Gemini inference across Google Cloud capacity worldwide for higher availability and fewer 429 errors.',
      stage: 'ga',
      available: !globalDisallowed,
      unavailableReason: globalDisallowed ? 'Global endpoints process prompts worldwide and provide no data residency guarantees.' : undefined,
      sla: 'Vertex AI SLA',
      pros: ['Reduces capacity-exhaustion 429 errors during peak demand spikes.'],
      cons: ['No regional data residency guarantees; incompatible with strict regional residency policies.'],
      sources: ['mod-global-availability', 'mod-global-no-residency'],
      selectPatch: { modelMode: 'gemini-global' },
    },
    'model-garden-3p': {
      id: 'mod-garden-3p',
      name: 'Model Garden Third-Party Model as a Service (MaaS)',
      shortName: 'Model Garden 3P',
      summary: 'Calls serverless partner models like Anthropic Claude through the Vertex AI endpoint with Marketplace project entitlements.',
      stage: 'ga',
      available: true,
      sla: 'Managed Partner Endpoint',
      pros: ['Supports Model Garden organization policies to allowlist approved third-party models.', 'Serverless Model as a Service (MaaS) avoids managing GPU clusters.'],
      cons: ['Partner model enablement is project-specific through Cloud Marketplace entitlements.'],
      sources: ['mod-garden-overview', 'mod-garden-org-policy', 'mod-claude-maas', 'mod-claude-entitlement'],
      selectPatch: { modelMode: 'model-garden-3p' },
    },
    'external-llm': {
      id: 'mod-external-llm',
      name: 'External Large Language Model (LLM) API',
      shortName: 'External LLM API',
      summary: 'Calls a non-Google Large Language Model (LLM) provider over HTTPS through your egress gateway and API keys.',
      stage: 'ga',
      available: true,
      sla: 'External provider SLA',
      pros: ['Allows multi-provider routing and token quotas through Agent Gateway or Apigee.'],
      cons: ['Traffic leaves Google Cloud; OpenAI-format streaming calls bypass gateway Model Armor inspection.'],
      sources: ['gw-llm-access', 'arm-egress-llm-openai', 'alt-gw-apigee-when'],
      selectPatch: { modelMode: 'external-llm' },
    },
  };

  /** @type {Omit<PillarOption, 'rank'>[]} */
  const fallbacks =
    inputs.criticality === 'tier1'
      ? [catalog['gemini-pt'], catalog['gemini-payg'], catalog['model-garden-3p']]
      : inputs.dataResidency || inputs.vpcsc || inputs.sensitivity === 'regulated'
        ? [catalog['gemini-payg'], catalog['gemini-pt'], catalog['model-garden-3p']]
        : [catalog['gemini-payg'], catalog['gemini-global'], catalog['gemini-pt']];

  const list = [catalog[inputs.modelMode], ...fallbacks.filter((opt) => opt.id !== catalog[inputs.modelMode].id)];
  const options = ranked(list);
  const picked = /** @type {PillarOption} */ (options[0]);

  /** @type {PillarGuide} */
  const guide = {
    provides: picked.summary + multiRegionPscNote,
    whenToUse:
      'Use Regional Pay-as-you-go for strict residency, Provisioned Throughput (PT) for predictable Tier 1 capacity, or Model Garden Model as a Service (MaaS) for partner models.',
    whenNotToUse:
      'Avoid Gemini Global Endpoint whenever strict regional residency, EU-only boundaries excluding UK and Switzerland, or regulated compliance applies.',
    sources: [...new Set([...picked.sources, ...multiRegionPscSources])],
  };

  return {
    pillar: 'model',
    title: PILLAR_NAMES.model.title,
    verdict: 'recommended',
    deferTrigger: '',
    override: 'auto',
    selectedOption: picked,
    options,
    guide,
    decidedBy: ['modelMode', 'criticality', 'dataResidency', 'vpcsc', 'privateDest', 'region'],
    sources: guide.sources,
  };
}

/** @param {Inputs} inputs @param {LowLevelContext} ctx @returns {PillarRecommendation} */
function buildIdentity(inputs, ctx) {
  const isAdk = inputs.framework === 'adk';
  const idPreviewInRegion = ctx.regionLists.idPreviewRegions.includes(inputs.region);
  const agentIdGaReady = !idPreviewInRegion || inputs.allowPreview;
  const byoIdp = inputs.idpStack === 'byo-idp';

  /** @type {Omit<PillarOption, 'rank'>} */
  const optAgentIdAuthMgr = {
    id: 'id-agent-identity',
    name: inputs.creds === 'none' ? 'Per-Agent Identity (SPIFFE)' : 'Per-Agent Identity and Auth Manager',
    shortName: inputs.creds === 'none' ? 'Agent Identity (SPIFFE)' : 'Agent Identity + Auth Mgr',
    summary:
      inputs.creds === 'none'
        ? 'Per-workload Agent Identity assigning a Secure Production Identity Framework for Everyone (SPIFFE) X.509 identity without external secrets.'
        : 'Per-workload Agent Identity paired with Agent Identity auth manager for outside keys and 3-legged user sign-in.',
    stage: idPreviewInRegion ? 'preview' : 'ga',
    available: inputs.host === 'runtime' && agentIdGaReady && inputs.secretsStack === 'gcp-native' && (inputs.creds === 'none' || isAdk),
    unavailableReason:
      inputs.host !== 'runtime'
        ? `Auth Manager is documented on ${PRODUCT.runtime} only.`
        : inputs.secretsStack !== 'gcp-native'
          ? 'HashiCorp Vault is selected for credentials; pair Agent Identity with Vault instead of Auth Manager.'
          : !agentIdGaReady
            ? `Agent Identity is in Preview in ${inputs.region}, and Preview features are off.`
            : 'Auth Manager is documented for ADK agents (version 1.29.0 or later) only.',
    sla: 'No published SLA for Agent Identity',
    pros: ['Isolates IAM permissions per agent rather than sharing one default service account.', 'Brokers outside API keys and user consent tokens so agent code never sees raw secrets.'],
    cons: ['Limited to ADK (version 1.29.0 or later) on Agent Runtime; Preview in us-west8, europe-west6, and europe-west8.'],
    sources: ['id-own-id', 'id-least-access', 'id-ga', 'id-regions', 'am-what', 'am-adk-version'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optAgentIdSecret = {
    id: 'id-agent-identity-secret',
    name: inputs.secretsStack === 'hashicorp-vault' ? 'Per-Agent Identity (GA) and BYO Vault' : 'Per-Agent Identity (GA) and Secret Manager (GA)',
    shortName: inputs.secretsStack === 'hashicorp-vault' ? 'Agent Identity + Vault' : 'Agent Identity + Secrets',
    summary:
      inputs.secretsStack === 'hashicorp-vault'
        ? 'Uses generally available Agent Identity for Google Cloud and Agent Gateway policies alongside customer-operated HashiCorp Vault.'
        : 'Uses generally available Agent Identity for GCP access and Agent Gateway, plus Secret Manager (99.95% Service Level Agreement (SLA)) for outside keys.',
    stage: idPreviewInRegion ? 'preview' : 'ga',
    available: inputs.host === 'runtime' && agentIdGaReady,
    unavailableReason:
      inputs.host !== 'runtime'
        ? 'Agent Identity + Secret Manager preset is tailored for Agent Runtime.'
        : !agentIdGaReady
          ? `Agent Identity is Preview in ${inputs.region}, and Preview features are off.`
          : undefined,
    sla: inputs.secretsStack === 'hashicorp-vault' ? 'No published SLA for Agent Identity' : '99.95% Secret Manager SLA',
    pros: ['Satisfies Agent Gateway requirement for Agent Identity using GA features only.', 'Works for LangGraph, LangChain, CrewAI, and custom agents that cannot use Auth Manager.'],
    cons: ['Does not handle 3-legged OAuth user consent automatically; your app handles user tokens.'],
    sources: ['id-own-id', 'id-ga', 'gw-needs-identity', 'alt-sec-secret-manager', 'rt-cmd-opt-secret-env', 'ha-secret-sla'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optCustomSa = {
    id: 'id-custom-sa-secret',
    name: 'Dedicated Service Account',
    shortName: 'Custom Service Account',
    summary: 'Dedicated per-agent IAM service account (never the default Compute SA) paired with Secret Manager or external vault.',
    stage: 'ga',
    available: true,
    sla: '99.95% Secret Manager SLA',
    pros: [
      'Generally available across Cloud Run and Agent Runtime with a 99.95% Secret Manager Service Level Agreement (SLA).',
      'Prevents lateral privilege sharing across workloads using a shared default service agent.',
    ],
    cons: ['Agent Gateway on Agent Runtime does not accept custom service accounts when Agent Identity is omitted.'],
    sources: ['alt-id-run-service-identity', 'alt-id-run-avoid-default-sa', 'rt-id-custom-sa', 'alt-sec-secret-manager', 'ha-secret-sla'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optGkeWif = {
    id: 'id-gke-wif',
    name: 'GKE Workload Identity Federation (WIF)',
    shortName: 'GKE WIF',
    summary: 'Binds Kubernetes ServiceAccounts directly to IAM principals via Workload Identity Federation (WIF) without static keys.',
    stage: 'ga',
    available: inputs.host === 'gke',
    unavailableReason: inputs.host !== 'gke' ? 'GKE Workload Identity Federation (WIF) applies to GKE clusters.' : undefined,
    sla: '99.95% Secret Manager SLA',
    pros: ['Short-lived federated credentials per Kubernetes pod with no static service account keys.'],
    cons: ['Managed Agent Identity pod annotation on GKE has no published launch stage.'],
    sources: ['alt-id-gke-wif', 'alt-sec-secret-manager', 'id-gke-annotation'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optExternalWif = {
    id: 'id-external-wif',
    name: 'External Workload Identity Federation (WIF)',
    shortName: 'External WIF',
    summary: 'Exchanges AWS, Azure, or OIDC tokens via Workload Identity Federation (WIF) for short-lived Google Cloud credentials.',
    stage: 'ga',
    available: inputs.host === 'other',
    unavailableReason: inputs.host !== 'other' ? 'External Workload Identity Federation (WIF) targets compute outside Google Cloud.' : undefined,
    sla: '99.95% Secret Manager SLA',
    pros: ['Zero static service account key files on AWS, Azure, or on-premises hosts.'],
    cons: ['Cross-cloud Agent Identity through Agent Gateway is Limited Preview.'],
    sources: ['alt-id-wif-external', 'id-outside-gcp', 'alt-sec-secret-manager'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optHostAgentId = {
    id: 'id-agent-identity',
    name: 'Agent Identity (Host Integration)',
    shortName: 'Agent Identity',
    summary:
      inputs.host === 'cloudrun'
        ? 'Cloud Run deploy flag (--identity-type=agent-identity); launch stage not stated on the overview page.'
        : inputs.host === 'gke'
          ? 'GKE Pod template annotation for Agent Identity; launch stage not stated on the overview page.'
          : 'Cross-cloud Agent Identity tokens via Workload Identity Federation (WIF) (Limited Preview).',
    stage: inputs.host === 'other' ? 'limited' : 'unstated',
    available: inputs.host === 'other' ? inputs.allowPreview : true,
    unavailableReason: inputs.host === 'other' && !inputs.allowPreview ? 'Cross-cloud Agent Identity is Limited Preview.' : undefined,
    sla: 'No published SLA',
    pros: ['Gives non-Runtime workloads a native Agent Identity principal for IAM policies.'],
    cons: ['No launch stage stated on Cloud Run/GKE; Limited Preview outside Google Cloud.'],
    sources: inputs.host === 'cloudrun' ? ['id-hosts-list', 'id-cloud-run-flag'] : inputs.host === 'gke' ? ['id-hosts-list', 'id-gke-annotation'] : ['id-cross-cloud'],
  };

  /** @type {PillarOption[]} */
  let options;
  if (inputs.host === 'runtime') {
    if (!agentIdGaReady) {
      options = ranked([optCustomSa, optAgentIdSecret, optAgentIdAuthMgr]);
    } else if (isAdk && inputs.secretsStack === 'gcp-native') {
      options = ranked([optAgentIdAuthMgr, optAgentIdSecret, optCustomSa]);
    } else {
      options = ranked([optAgentIdSecret, optCustomSa, optAgentIdAuthMgr]);
    }
  } else if (inputs.host === 'cloudrun') {
    options = ranked([optCustomSa, optHostAgentId]);
  } else if (inputs.host === 'gke') {
    options = ranked([optGkeWif, optHostAgentId, optCustomSa]);
  } else {
    options = ranked([optExternalWif, optHostAgentId]);
  }

  const { verdict, override, selectedOption } = applyOverride('identity', inputs, 'recommended', options);
  const byoNote = byoIdp
    ? ' Okta or Microsoft Entra ID federates user Single Sign-On (SSO) via Workforce Identity Federation (1,000 req/min/org quota) while Workload Identity Federation (WIF) handles workloads.'
    : '';
  const byoSources = byoIdp ? /** @type {SourceId[]} */ (['byo-idp-workforce', 'byo-idp-workforce-vs-workload', 'alt-id-wif-external']) : [];

  const guide = {
    provides: 'Assigns a distinct per-agent identity for least-privilege access across Google Cloud resources and Agent Gateway.' + byoNote,
    whenToUse: 'Always recommended in production so one compromised agent cannot read secrets or data granted to other agents.',
    whenNotToUse:
      'Do not route automated service tokens through Workforce Identity Federation (1,000 req/min/org quota); keep Workload Identity Federation (WIF) and Agent Identity for workloads.',
    sources: [...new Set([...selectedOption.sources, ...byoSources])],
  };

  return {
    pillar: 'identity',
    title: PILLAR_NAMES.identity.title,
    verdict,
    deferTrigger: '',
    override,
    selectedOption,
    options,
    guide,
    decidedBy: ['host', 'framework', 'creds', 'region', 'allowPreview', 'idpStack', 'secretsStack'],
    sources: guide.sources,
  };
}

/** @param {Inputs} inputs @param {LowLevelContext} ctx @returns {PillarRecommendation} */
function buildSecrets(inputs, ctx) {
  const isAdk = inputs.framework === 'adk';
  const hasOwnKeys = inputs.encryption !== 'google-managed';
  const isEkm = inputs.encryption === 'ekm';
  const idPreviewInRegion = ctx.regionLists.idPreviewRegions.includes(inputs.region);
  const authGaReady = !idPreviewInRegion || inputs.allowPreview;

  const keyLayerNote = isEkm
    ? ' Encryption keys sit outside Google Cloud via Cloud External Key Manager (EKM) (Fortanix, Futurex, or Thales only).'
    : inputs.encryption === 'cmek'
      ? ' Cloud Key Management Service (KMS) Customer-Managed Encryption Keys (CMEK) (>=99.99% Service Level Agreement (SLA)) protect Secret Manager and supported stores.'
      : '';
  const keyLayerSources = isEkm
    ? /** @type {SourceId[]} */ (['kms-overview', 'kms-sla', 'kms-ekm-purpose', 'kms-ekm-partners', 'kms-ekm-services'])
    : inputs.encryption === 'cmek'
      ? /** @type {SourceId[]} */ (['kms-overview', 'kms-sla'])
      : [];

  /** @type {Omit<PillarOption, 'rank'>} */
  const optAuthMgr = {
    id: 'sec-auth-manager',
    name: 'Agent Identity Auth Manager',
    shortName: 'Auth Manager',
    summary: 'Managed credential broker inside Agent Identity storing API keys and 3-legged OAuth tokens for ADK agents.',
    stage: idPreviewInRegion ? 'preview' : 'ga',
    available: inputs.host === 'runtime' && isAdk && authGaReady && inputs.secretsStack === 'gcp-native',
    unavailableReason:
      inputs.secretsStack !== 'gcp-native'
        ? 'HashiCorp Vault is selected as the external secrets stack.'
        : inputs.host !== 'runtime'
          ? 'Auth Manager is documented on Agent Runtime only.'
          : !isAdk
            ? 'Auth Manager applies to ADK (version 1.29.0 or later) only.'
            : `Auth Manager is Preview in ${inputs.region}, and Preview features are off.`,
    sla: 'Google-managed vault (no published SLA)',
    pros: ['Handles 3-legged user OAuth consent redirects and token exchange out-of-the-box (OOTB) for ADK without duplicate Secret Manager entries.'],
    cons: ['Works on Agent Runtime with ADK (1.29.0 or later); Preview in us-west8, europe-west6, and europe-west8.'],
    sources: ['am-what', 'am-adk-version', 'id-regions', 'am-3lo-vault'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optRegionalSecret = {
    id: 'sec-secret-manager-regional',
    name: hasOwnKeys ? 'Secret Manager Regional + Cloud KMS / EKM' : 'Secret Manager (Regional Secrets)',
    shortName: 'Secret Manager (Regional)',
    summary: 'Pins secret storage and replication to one region with Customer-Managed Encryption Key (CMEK) or External Key Manager (EKM) support.',
    stage: 'ga',
    available: true,
    sla: hasOwnKeys ? '99.95% Secret Manager; >=99.99% KMS' : '99.95% Secret Manager SLA',
    pros: ['Strict regional data residency plus 99.95% Secret Manager Service Level Agreement (SLA).', 'Supports Cloud Key Management Service (KMS) Customer-Managed Encryption Keys (CMEK) and Cloud External Key Manager (EKM).'],
    cons: ['Application code or secret env mounts fetch keys using IAM; no automatic 3-legged OAuth UI flow.'],
    sources: ['kms-secret-regional', 'kms-secret-cmek', 'ha-secret-sla', 'alt-sec-secret-manager', ...keyLayerSources],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optGlobalSecret = {
    id: 'sec-secret-manager-global',
    name: 'Secret Manager (Automatic Global Replication)',
    shortName: 'Secret Manager (Global)',
    summary: 'Automatically replicates secrets globally across Google Cloud for multi-region availability with 99.95% Service Level Agreement (SLA).',
    stage: 'ga',
    available: !inputs.dataResidency && !isEkm,
    unavailableReason: inputs.dataResidency
      ? 'Strict regional residency pins secrets to a single region.'
      : isEkm
        ? 'Use regional Secret Manager secrets when binding regional Cloud External Key Manager (EKM) keys.'
        : undefined,
    sla: '99.95% Secret Manager SLA',
    pros: ['Simplest cross-region secret availability for Cloud Run and GKE failover deployments.'],
    cons: ['Does not keep secret ciphertext pinned to one jurisdiction.'],
    sources: ['kms-secret-replication', 'alt-sec-secret-manager', 'ha-secret-sla'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optHashiCorpVault = {
    id: 'sec-hashicorp-vault',
    name: 'HashiCorp Vault (HCV) (Customer BYO)',
    shortName: 'HashiCorp Vault',
    summary: 'Customer-operated HashiCorp Vault (HCV) authenticating agents via GCP IAM or Container Storage Interface (CSI) sidecar injection.',
    stage: 'unstated',
    available: !isEkm,
    unavailableReason: isEkm ? 'HashiCorp Vault is not a supported Cloud External Key Manager (EKM) partner (Fortanix, Futurex, Thales only).' : undefined,
    sla: 'Customer-managed Vault uptime',
    pros: ['Preserves existing enterprise HashiCorp Vault (HCV) secret leasing across GKE, Cloud Run, and multi-cloud clusters.'],
    cons: ['Not natively integrated into Agent Runtime or Auth Manager; allowlist Vault egress in Agent Gateway.'],
    sources: ['c-byo-hcv', 'gw-egress-default-deny', 'kms-ekm-partners'],
  };

  /** @type {PillarOption[]} */
  let options;
  if (inputs.secretsStack === 'hashicorp-vault') {
    options = ranked([optHashiCorpVault, optRegionalSecret, optGlobalSecret]);
  } else if (
    inputs.host === 'runtime' &&
    isAdk &&
    authGaReady &&
    inputs.creds !== 'none' &&
    !hasOwnKeys
  ) {
    options = ranked([optAuthMgr, optRegionalSecret, optGlobalSecret]);
  } else if (!inputs.dataResidency && !hasOwnKeys && inputs.host !== 'runtime') {
    options = ranked([optGlobalSecret, optRegionalSecret, optHashiCorpVault]);
  } else {
    options = ranked([optRegionalSecret, optGlobalSecret, optAuthMgr]);
  }

  const noSecretsNeeded =
    inputs.creds === 'none' &&
    inputs.modelMode !== 'external-llm' &&
    !hasOwnKeys &&
    inputs.secretsStack === 'gcp-native';
  const autoVerdict = noSecretsNeeded ? 'defer' : 'recommended';
  const deferTrigger = 'Defer when the agent needs no external keys, user sign-ins, or customer-managed encryption keys';

  const { verdict, override, selectedOption } = applyOverride('secrets', inputs, autoVerdict, options);
  const guide = {
    provides: 'Protects API keys, OAuth tokens, and Cloud Key Management Service (KMS) encryption keys outside agent code.' + keyLayerNote,
    whenToUse:
      'Use Secret Manager Regional for residency or Customer-Managed Encryption Keys (CMEK), Auth Manager for ADK delegated user tokens, or HashiCorp Vault for existing enterprise vaults.',
    whenNotToUse:
      'Do not pair HashiCorp Vault with Cloud External Key Manager (EKM) (only Fortanix, Futurex, and Thales are supported partners).',
    sources: [...new Set([...selectedOption.sources, ...keyLayerSources])],
  };

  return {
    pillar: 'secrets',
    title: PILLAR_NAMES.secrets.title,
    verdict,
    deferTrigger: verdict === 'defer' ? deferTrigger : '',
    override,
    selectedOption,
    options,
    guide,
    decidedBy: ['secretsStack', 'encryption', 'creds', 'modelMode', 'dataResidency', 'host', 'framework', 'allowPreview'],
    sources: guide.sources,
  };
}

/** @param {Inputs} inputs @param {LowLevelContext} ctx @returns {PillarRecommendation} */
function buildGateway(inputs, ctx) {
  const tier3Minimal =
    inputs.criticality === 'tier3' &&
    ctx.destinationCount === 0 &&
    (inputs.sensitivity === 'public' || inputs.sensitivity === 'internal') &&
    !inputs.untrusted;
  const autoVerdict = tier3Minimal ? 'defer' : 'recommended';
  const deferTrigger = 'Defer until moving beyond Tier 3 prototype, calling external destinations, or handling personal or regulated data';

  const gwExcluded = ctx.regionLists.gwExcluded.includes(inputs.region);
  const runGkeRegionOpen = ctx.regionLists.hostRegions.includes(inputs.region);

  /** @type {Omit<PillarOption, 'rank'>} */
  const optManaged = {
    id: 'gw-managed',
    name: 'Managed Agent Gateway',
    shortName: 'Agent Gateway',
    summary: 'Google-managed egress (and optional ADK ingress) gateway enforcing default-deny IAM Unified Access Policies.',
    stage: inputs.host === 'runtime' ? 'ga' : inputs.host === 'gke' ? 'preview' : 'limited',
    available:
      inputs.host === 'runtime'
        ? !gwExcluded
        : inputs.host === 'cloudrun' || inputs.host === 'gke'
          ? runGkeRegionOpen && inputs.allowPreview
          : false,
    unavailableReason:
      inputs.host === 'runtime' && gwExcluded
        ? `Agent Gateway is not offered in ${inputs.region}.`
        : inputs.host === 'other'
          ? 'Use Cross-Cloud Agent Gateway or Apigee outside Google Cloud.'
          : !runGkeRegionOpen
            ? `Agent Gateway on ${hostShort(inputs.host)} is offered only in europe-west1 and us-central1.`
            : !inputs.allowPreview
              ? `Agent Gateway on ${hostShort(inputs.host)} is in Preview or Limited Preview.`
              : undefined,
    sla: 'No published SLA for Agent Gateway',
    pros: ['Blocks all unapproved outbound endpoints by default and pairs directly with Agent Registry.', 'Supports Model Armor attachment on the gateway.'],
    cons: ['Tied to a single region; new deny rules do not close open streams, and changing bindings archives prior revisions.'],
    sources:
      inputs.host === 'runtime'
        ? ['gw-door', 'gw-ga', 'gw-egress-default-deny', 'uap-status-egress-ga', 'gw-no-kill-streams']
        : inputs.host === 'cloudrun'
          ? ['gwh-run-egress-limited', 'gwh-run-own-infra', 'gwh-run-regions']
          : ['gwh-gke-preview', 'gwh-gke-swp-required', 'gwh-gke-regions'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optApigeeExt = {
    id: 'gw-apigee-extproc',
    name: 'Agent Gateway with Apigee Extension Processor',
    shortName: 'Gateway + Apigee',
    summary: 'Combines Managed Agent Gateway with Apigee for REST-to-tool-server (MCP) translation, token quotas, and multi-provider routing.',
    stage: 'ga',
    available: inputs.host === 'runtime' && !gwExcluded,
    unavailableReason:
      inputs.host !== 'runtime'
        ? 'Apigee external processor integration targets Agent Gateway on Agent Runtime.'
        : gwExcluded
          ? `Agent Gateway is not offered in ${inputs.region}.`
          : undefined,
    sla: `No Agent Gateway SLA; ${APIGEE_SLA_FULL}`,
    pros: ['Adds Large Language Model (LLM) token quotas, API management, and REST-to-MCP wrapping to Agent Gateway.'],
    cons: ['Runs on egress (AGENT_TO_ANYWHERE) in the same region only; does not cover ingress.'],
    sources: ['alt-gw-apigee-when', 'alt-gw-apigee-extproc', 'alt-gw-apigee-token-quota', 'ha-apigee-sla'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optAlbSwp = {
    id: 'gw-alb-armor-swp',
    name: 'ALB and Cloud Armor Ingress with Secure Web Proxy (SWP) Egress',
    shortName: 'ALB/Armor + SWP',
    summary:
      'Ingress via Global External Application Load Balancer (ALB) and Cloud Armor. Egress via Secure Web Proxy (SWP) and optional Network Address Translation (NAT) or Next Generation Firewall (NGFW).',
    stage: 'ga',
    available: inputs.host === 'cloudrun' || inputs.host === 'gke',
    unavailableReason:
      inputs.host === 'runtime'
        ? 'Agent Runtime is Google-managed and cannot sit behind a Serverless NEG ALB or Secure Web Proxy without Private Service Connect.'
        : inputs.host === 'other'
          ? 'Global External Application Load Balancer (ALB) and Cloud NAT apply to Google Cloud VPC workloads.'
          : undefined,
    sla: '>=99.99% ALB & Cloud Armor; 99.99% SWP',
    pros: ['All components are generally available with >=99.99% published Service Level Agreements (SLAs).', 'Separates DDoS/WAF ingress protection from explicit outbound allowlisting in Secure Web Proxy (SWP).'],
    cons: ['Needs managing VPC load balancer, Cloud Armor policy, and Secure Web Proxy (SWP) rules yourself.'],
    sources: ['ha-alb-serverless-neg', 'alt-gw-cloud-armor', 'alt-gw-swp-egress', 'ha-lb-sla', 'ha-armor-sla', 'ha-swp-sla', 'alt-gw-cloud-nat', 'alt-gw-cloud-ngfw'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optApigeeStandalone = {
    id: 'gw-apigee-standalone',
    name: 'Apigee AI and API Gateway (Boundary or Hybrid)',
    shortName: 'Apigee Gateway',
    summary: 'Full API gateway at the Google Cloud boundary (or Apigee Hybrid) with prompt screening, response screening, and token quotas.',
    stage: 'ga',
    available: true,
    sla: APIGEE_SLA_FULL,
    pros: [
      'Works across any host and region. Provides >=99.99% Service Level Agreement (SLA) in 2+ regions with dual, multi-region, or global Cloud Key Management Service (KMS) key (>=99.9% otherwise).',
      'Includes built-in Large Language Model (LLM) token quotas and prompt sanitization policies.',
    ],
    cons: ['Needs Apigee provisioning and routing agent model and tool traffic through Apigee proxies.'],
    sources: ['alt-gw-apigee-frontend-or-alb', 'alt-gw-apigee-token-quota', 'alt-gw-apigee-sanitize-prompt', 'ha-apigee-sla'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optXcGateway = {
    id: 'gw-xc-agent-gateway',
    name: 'Cross-Cloud Agent Gateway (Limited Preview)',
    shortName: 'Cross-Cloud Gateway',
    summary: 'Self-deployed Agent Gateway container for outbound egress governance on AWS, Azure, or on-premises clusters.',
    stage: 'limited',
    available: inputs.host === 'other' && inputs.allowPreview,
    unavailableReason: inputs.host !== 'other' ? 'Targets agents hosted outside Google Cloud.' : 'Limited Preview (allowlist and Preview enabled).',
    sla: 'No published SLA',
    pros: ['Applies Agent Registry outbound allowlists to agents running outside Google Cloud.'],
    cons: ['Limited Preview (access request needed) and covers outbound traffic only.'],
    sources: ['gwh-xc-limited', 'gwh-xc-you-run', 'gwh-xc-outbound'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optDirectBoundary = {
    id: 'gw-direct-boundary',
    name: 'Direct IAM and Direct Model Armor API (No Proxy Gateway)',
    shortName: 'Direct Boundary',
    summary: 'Calls Google Cloud services directly via Workload Identity Federation (WIF) and IAM, with Direct Model Armor API calls in code.',
    stage: 'ga',
    available: true,
    sla: '99.95% Secret Manager SLA; direct APIs',
    pros: ['Zero proxy infrastructure to operate when an agent calls only a few known endpoints.'],
    cons: ['No centralized outbound allowlist or default-deny network checkpoint.'],
    sources: ['alt-id-wif-external', 'alt-arm-direct-sanitize-prompt'],
  };

  /** @type {PillarOption[]} */
  let options;
  if (inputs.host === 'runtime') {
    options = gwExcluded
      ? ranked([optApigeeStandalone, optDirectBoundary, optManaged])
      : ranked([optManaged, optApigeeExt, optApigeeStandalone]);
  } else if (inputs.host === 'cloudrun' || inputs.host === 'gke') {
    options = ranked([optAlbSwp, optApigeeStandalone, optManaged]);
  } else {
    options = ranked([optApigeeStandalone, optXcGateway, optDirectBoundary]);
  }

  const { verdict, override, selectedOption } = applyOverride('gateway', inputs, autoVerdict, options);
  const sources = verdict === 'defer' ? [...new Set([...selectedOption.sources, 'c-defer-tier3'])] : selectedOption.sources;
  const guide = {
    provides: 'Enforces which callers reach the agent (ingress) and which endpoints, models, and tools the agent can reach (egress).',
    whenToUse: 'Recommended for any production agent, any agent calling external tools/APIs, or any workload handling personal or regulated data.',
    whenNotToUse:
      'Skip Managed Agent Gateway in excluded regions or when published Service Level Agreements (SLAs) >=99.95% are needed. Use Application Load Balancer (ALB) + Secure Web Proxy (SWP) or Apigee instead.',
    sources,
  };

  return {
    pillar: 'gateway',
    title: PILLAR_NAMES.gateway.title,
    verdict,
    deferTrigger: verdict === 'defer' ? deferTrigger : '',
    override,
    selectedOption,
    options,
    guide,
    decidedBy: ['host', 'region', 'criticality', 'mcpServers', 'otherAgents', 'apis', 'modelMode', 'privateDest', 'allowPreview'],
    sources,
  };
}

/** @param {Inputs} inputs @param {LowLevelContext} ctx @param {PillarRecommendation} gwRec @returns {PillarRecommendation} */
function buildGuardrails(inputs, ctx, gwRec) {
  const inArmRegions = ctx.regionLists.armRegions.includes(inputs.region);
  const inGovRegions = ctx.regionLists.govRegions.includes(inputs.region);

  const tier3Safe =
    inputs.criticality === 'tier3' &&
    (inputs.sensitivity === 'public' || inputs.sensitivity === 'internal') &&
    !inputs.untrusted &&
    !inputs.enableGovernance;
  const autoVerdict = tier3Safe ? 'defer' : 'recommended';
  const deferTrigger = 'Defer until handling personal/regulated data, reading untrusted content, or leaving Tier 3 prototype';

  const gwId = gwRec.verdict === 'recommended' ? gwRec.selectedOption.id : 'defer';
  const gwManagedActive = gwId === 'gw-managed' || gwId === 'gw-apigee-extproc';
  const apigeeActive = gwId === 'gw-apigee-standalone' || gwId === 'gw-apigee-extproc';

  /** @type {Omit<PillarOption, 'rank'>} */
  const optGwArmor = {
    id: 'guard-gw-armor',
    name: 'Model Armor Attached to Agent Gateway',
    shortName: 'Gateway Model Armor',
    summary: 'Screens ADK ingress prompts, external tool-server (MCP) payloads, agent-to-agent (A2A) calls, and non-Google OpenAI model calls inline.',
    stage: inputs.host === 'runtime' ? 'ga' : inputs.host === 'gke' ? 'preview' : 'limited',
    available: gwManagedActive && inArmRegions && ctx.screenable.any && (inputs.host === 'runtime' || inputs.allowPreview),
    unavailableReason: !inArmRegions
      ? `Model Armor is not offered in ${inputs.region}.`
      : !gwManagedActive
        ? 'Needs Managed Agent Gateway to intercept traffic.'
        : 'Gateway Model Armor does not read non-ADK ingress, plain APIs, or Gemini generateContent calls.',
    sla: 'No published SLA for Model Armor',
    pros: ['Zero code changes for tool server (MCP) calls, OpenAI-format external models, and ADK Agent Runtime ingress.'],
    cons: ['Skips Gemini generateContent calls, file uploads, and streamed tool server (MCP) or OpenAI responses.'],
    sources: ['arm-screens', 'arm-gw-ga', 'arm-same-region', 'arm-egress-mcp', 'arm-egress-llm-openai'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optGwSgp = {
    id: 'guard-gw-armor-sgp',
    name: 'Model Armor and Semantic Governance (Preview)',
    shortName: 'Armor + Action Rules',
    summary: 'Adds plain-language semantic governance policies judged before proposed tool calls, paired with Model Armor.',
    stage: 'preview',
    available: inputs.host === 'runtime' && gwManagedActive && inArmRegions && inGovRegions && inputs.allowPreview,
    unavailableReason:
      inputs.host !== 'runtime'
        ? 'Semantic governance is documented on Agent Runtime only.'
        : !inGovRegions
          ? `Semantic governance is offered in 8 regions only, not ${inputs.region}.`
          : !inArmRegions
            ? `Model Armor is not offered in ${inputs.region}.`
            : !inputs.allowPreview
              ? 'Semantic governance is a Preview feature.'
              : 'Needs Managed Agent Gateway.',
    sla: 'No published SLA (Preview)',
    pros: ['Evaluates natural-language business rules before the model executes high-risk write actions.'],
    cons: ['Preview feature; needs private network peering, disables streaming, and needs gRPC exclusion so startup works.'],
    sources: ['gov-every-action', 'gov-preview', 'gov-no-streaming', 'gov-grpc-startup', 'gov-gateway-vpc'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optDirectArmor = {
    id: 'guard-direct-armor',
    name: 'Direct Model Armor REST or Floor Settings',
    shortName: 'Direct Model Armor',
    summary:
      'Calls regional Model Armor sanitizeUserPrompt and sanitizeModelResponse endpoints directly (caller controls fail-closed and streaming), or enables Floor Settings for zero-code Gemini screening.',
    stage: 'ga',
    available: inArmRegions,
    unavailableReason: !inArmRegions ? `Model Armor is not offered in ${inputs.region}.` : undefined,
    sla: 'No published SLA for Model Armor',
    pros: ['Explicit REST calls support buffered or real-time streaming and caller-controlled fail-closed behavior; Floor Settings enforce baseline Gemini screening.'],
    cons: ['Vertex AI direct Gemini integration and Floor Settings are non-streaming, block-only, and fail open on error.'],
    sources: ['alt-arm-direct-sanitize-prompt', 'alt-arm-direct-sanitize-response', 'alt-arm-direct-streaming', 'arm-floor-what', 'arm-floor-inline', 'arm-direct-fail-open'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optApigeeArmor = {
    id: 'guard-apigee-armor',
    name: 'Apigee SanitizeUserPrompt and LLMTokenQuota',
    shortName: 'Apigee Guardrails',
    summary: inArmRegions
      ? 'Applies Apigee Model Armor policies (SanitizeUserPrompt/Response) and Large Language Model (LLM) token quotas at the API proxy.'
      : `Applies Apigee Model Armor policies and Large Language Model (LLM) token quotas across proxies. Targets a Model Armor template in a supported region or us/eu multi-region (${inputs.region} lacks a regional endpoint).`,
    stage: 'ga',
    available: true,
    sla: APIGEE_SLA_FULL,
    pros: ['Centralizes prompt/response sanitization and token rate limits outside agent code for any framework or host.'],
    cons: ['Needs routing model and tool traffic through Apigee, and points to a Model Armor region or us/eu multi-region.'],
    sources: ['alt-gw-apigee-sanitize-prompt', 'alt-gw-apigee-sanitize-response', 'alt-gw-apigee-token-quota', 'ha-apigee-sla', 'ha-ma-multiregions'],
  };

  /** @type {PillarOption[]} */
  let options;
  if (!inArmRegions) {
    options = gwManagedActive && ctx.screenable.any ? ranked([optApigeeArmor, optGwArmor, optDirectArmor]) : ranked([optApigeeArmor, optDirectArmor]);
  } else if (apigeeActive) {
    options = gwManagedActive && ctx.screenable.in ? ranked([optApigeeArmor, optGwArmor, optDirectArmor]) : ranked([optApigeeArmor, optDirectArmor]);
  } else if (gwManagedActive && ctx.screenable.any) {
    if (inputs.enableGovernance && inputs.allowPreview && inGovRegions && inputs.host === 'runtime') {
      options = ranked([optGwSgp, optGwArmor, optDirectArmor]);
    } else {
      options = ranked([optGwArmor, optDirectArmor, optGwSgp]);
    }
  } else {
    options = ranked([optDirectArmor, optApigeeArmor]);
  }

  const { verdict, override, selectedOption } = applyOverride('guardrails', inputs, autoVerdict, options);
  const sources = verdict === 'defer' ? [...new Set([...selectedOption.sources, 'c-defer-tier3'])] : selectedOption.sources;
  const guide = {
    provides:
      gwId === 'gw-apigee-extproc' && ctx.screenable.in
        ? 'Screens outbound calls via Apigee Model Armor policies and ADK ingress prompts via Gateway Model Armor.'
        : 'Screens prompts, tool calls, and responses for prompt injection, sensitive data leaks, and optional business-rule violations.',
    whenToUse: 'Recommended whenever handling personal/regulated data, reading untrusted web/email/upload content, or running in production.',
    whenNotToUse:
      'Model Armor inspects single-turn text without Base64 decoding; redaction needs block mode plus Sensitive Data Protection (SDP). Direct Gemini integration fails open.',
    sources: [...new Set([...sources, 'arm-redact-needs-block-mode', 'arm-single-turn', 'arm-no-encoded'])],
  };

  return {
    pillar: 'guardrails',
    title: PILLAR_NAMES.guardrails.title,
    verdict,
    deferTrigger: verdict === 'defer' ? deferTrigger : '',
    override,
    selectedOption,
    options,
    guide,
    decidedBy: ['sensitivity', 'untrusted', 'enableGovernance', 'actions', 'modelMode', 'region', 'allowPreview'],
    sources: guide.sources,
  };
}

/** @param {Inputs} inputs @param {LowLevelContext} ctx @param {boolean} multi @returns {PillarRecommendation} */
function buildMemory(inputs, ctx, multi) {
  const autoVerdict = inputs.memoryMode === 'stateless' ? 'defer' : 'recommended';
  const deferTrigger = 'Defer until you need persisted multi-turn sessions or cross-session memory';
  const memoryExcluded = ctx.regionLists.memoryExcluded.includes(inputs.region);

  /** @type {Omit<PillarOption, 'rank'>} */
  const optSessions = {
    id: 'mem-sessions',
    name: 'Agent Platform Sessions (Managed History)',
    shortName: 'Sessions',
    summary: 'Stores per-user multi-turn conversation events in Google Cloud with 365-day default Time-to-Live (TTL) and cascade delete.',
    stage: 'ga',
    available: true,
    sla: 'No published SLA for Sessions',
    pros: ['Built into Agent Runtime and usable standalone with zero database setup.', 'Supports Customer-Managed Encryption Keys (CMEK) in single regions (never global).'],
    cons: ['365-day default Time-to-Live (TTL) unless shortened on creation; listing sessions ignores IAM conditions.'],
    sources: ['ses-history', 'ses-no-code-needed', 'ses-ttl-default', 'ses-delete-cascade', 'rt-own-sessions-only', 'ses-iam-list-unconditional'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optMemoryBank = {
    id: 'mem-memory-bank',
    name: 'Sessions + Agent Platform Memory Bank',
    shortName: 'Memory Bank',
    summary: 'Extracts persistent facts across sessions in single regions or us/eu multi-regions (unlike Retrieval-Augmented Generation (RAG) document corpora).',
    stage: 'ga',
    available: !memoryExcluded,
    unavailableReason: memoryExcluded ? `Memory Bank is not available in ${inputs.region}.` : undefined,
    sla: 'No published SLA for Memory Bank',
    pros: ['Works across any agent framework via explicit API or ADK configuration.', 'Supports us and eu multi-region storage pairing.'],
    cons: ['Outside us/eu, memory generation falls back to global Gemini endpoints; region and encryption are fixed at creation.'],
    sources: ['mem-remembers', 'mem-any-runtime', 'mem-multiregion-pair', 'mem-ml-processing-global', 'mem-gen-endpoint-global', 'loc-memory-excluded', 'mem-region-encryption-fixed'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optSpanner = {
    id: 'mem-external-spanner',
    name: 'External Multi-Region State (Cloud Spanner / Firestore)',
    shortName: 'External State DR',
    summary: 'Stores conversation state externally in Cloud Spanner (>=99.999% multi-region Service Level Agreement (SLA)) or Firestore (>=99.999% SLA) for active-active Disaster Recovery (DR).',
    stage: 'ga',
    available: true,
    sla: '>=99.999% Multi-Region SLA',
    pros: ['Provides documented >=99.999% multi-region availability across regions when Agent Runtime has no automated Disaster Recovery (DR).'],
    cons: ['Needs managing your own state schema, retention Time-to-Live (TTL), and failover checkpoints in application code.'],
    sources: ['ha-spanner-sla', 'ha-firestore-sla', 'c-rt-no-dr-docs'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optStateless = {
    id: 'mem-stateless',
    name: 'Stateless Execution (Caller-Managed Context)',
    shortName: 'Stateless',
    summary: 'Keeps agent execution stateless and relies on caller-supplied context per request without server-side session storage.',
    stage: 'ga',
    available: true,
    sla: 'Caller-managed state',
    pros: ['Eliminates long-lived transcript retention and cross-region state replication complexity.'],
    cons: ['No persistent conversation history or extracted long-term user memories across turns.'],
    sources: ['c-defer-stateless'],
  };

  /** @type {PillarOption[]} */
  let options;
  if (inputs.memoryMode === 'external-dr' || (multi && inputs.host === 'runtime' && inputs.memoryMode !== 'stateless')) {
    options = ranked([optSpanner, optMemoryBank, optSessions]);
  } else if (inputs.memoryMode === 'memory-bank') {
    options = ranked([optMemoryBank, optSpanner, optSessions]);
  } else if (inputs.memoryMode === 'stateless') {
    options = ranked([optStateless, optSessions, optSpanner]);
  } else {
    options = ranked([optSessions, optMemoryBank, optSpanner]);
  }

  const { verdict, override, selectedOption } = applyOverride('memory', inputs, autoVerdict, options);
  const sources = verdict === 'defer' ? [...new Set([...selectedOption.sources, 'c-defer-stateless'])] : selectedOption.sources;
  const guide = {
    provides: 'Persists multi-turn transcripts (Sessions), cross-session user knowledge (Memory Bank), or multi-region Cloud Spanner state.',
    whenToUse: 'Use Sessions for single-region conversation threads, Memory Bank for cross-session personalization, or Cloud Spanner for Tier 1 Disaster Recovery (DR).',
    whenNotToUse:
      'Do not assume Memory Bank stays purely regional outside US/EU (default generation uses global Gemini); standalone Customer-Managed Encryption Keys (CMEK) are unsupported on global.',
    sources,
  };

  return {
    pillar: 'memory',
    title: PILLAR_NAMES.memory.title,
    verdict,
    deferTrigger: verdict === 'defer' ? deferTrigger : '',
    override,
    selectedOption,
    options,
    guide,
    decidedBy: ['memoryMode', 'host', 'region', 'multiRegion', 'encryption', 'dataResidency'],
    sources,
  };
}

/** @param {Inputs} inputs @param {PillarRecommendation} gwRec @returns {PillarRecommendation} */
function buildTools(inputs, gwRec) {
  const noExternalTools = inputs.mcpServers === 0 && inputs.otherAgents === 0 && inputs.apis === 0;
  const hasRag = inputs.ragMode !== 'none';
  const autoVerdict = noExternalTools && !inputs.sandbox && !hasRag ? 'defer' : 'recommended';
  const deferTrigger = 'Defer until adding Search and Retrieval-Augmented Generation (RAG), tool servers (MCP), peer agents, or sandboxes';

  const gwId = gwRec.verdict === 'recommended' ? gwRec.selectedOption.id : 'defer';
  const gwManagedActive = gwId === 'gw-managed' || gwId === 'gw-apigee-extproc';
  const apigeeActive = gwId === 'gw-apigee-standalone' || gwId === 'gw-apigee-extproc';

  /** @type {SourceId[]} */
  const sandboxSources = inputs.sandbox ? ['sb-ga', 'sb-code-any-host', 'sb-no-inherited-identity', 'sb-egress-via-psc', 'sb-internet-needs-nat'] : [];
  /** @type {SourceId[]} */
  const ragSources =
    inputs.ragMode === 'rag-engine'
      ? ['rag-overview', 'rag-regions-allowlist', 'rag-security-controls', 'rag-cmek-limitations', 'rag-vector-db-choices', 'rag-manageddb-spanner', 'rag-sdk-connect', 'mem-vs-rag']
      : inputs.ragMode === 'vertex-ai-search'
        ? ['rag-search-rename', 'rag-search-grounding', 'rag-search-acl', 'rag-search-locations', 'rag-search-cmek', 'rag-search-vpcsc', 'rag-search-sla', 'mem-vs-rag']
        : inputs.ragMode === 'google-search'
          ? ['rag-search-google-grounding', 'rag-search-grounding', 'mem-vs-rag']
          : inputs.ragMode === 'byo-vector'
            ? ['rag-byo-alloydb-pgvector', 'rag-byo-alloydb-scann', 'rag-byo-cloudsql-pgvector', 'rag-byo-spanner-vector', 'mem-vs-rag']
            : [];
  const ragEngineGaRegion = ['us-central1', 'us-east4', 'europe-west3', 'europe-west4'].includes(inputs.region);
  const ragStage = inputs.ragMode === 'rag-engine' && !ragEngineGaRegion ? 'preview' : 'ga';
  const ragAvailable = inputs.ragMode !== 'rag-engine' || ragEngineGaRegion || inputs.allowPreview;
  /** @type {SourceId[]} */
  const catalogSources =
    apigeeActive && inputs.apis > 0
      ? ['alt-cat-apigee-api-hub', 'alt-cat-apigee-hub-sync-registry', 'reg-directory']
      : inputs.host === 'runtime'
        ? ['reg-directory', 'reg-auto-runtime', 'reg-endpoints-manual']
        : ['reg-directory', 'reg-auto-optin', 'reg-manual-when'];

  const catalogSurfaceNote =
    apigeeActive && inputs.apis > 0
      ? ' Apigee API Hub syncs REST APIs into Agent Registry alongside tool servers.'
      : inputs.host === 'runtime'
        ? ' Agents auto-register in Agent Registry on Runtime; external tool servers (MCP) and APIs register by hand.'
        : ' Register non-Runtime agents via flags/labels and external tool servers (MCP) via gcloud agent-registry.';

  /** @type {Omit<PillarOption, 'rank'>} */
  const optRagGrounding = {
    id: 'tools-rag-grounding',
    name:
      inputs.ragMode === 'rag-engine'
        ? 'Vertex AI RAG Engine (RagManagedDb) and Catalog'
        : inputs.ragMode === 'google-search'
          ? 'Grounding with Google Search and Catalog'
          : inputs.ragMode === 'byo-vector'
            ? 'BYO Vector DB (AlloyDB / Spanner) and Catalog'
            : 'Agent Search (Vertex AI Search) and Catalog',
    shortName: 'Search & Grounding',
    summary:
      inputs.ragMode === 'rag-engine'
        ? 'Managed Vertex AI Retrieval-Augmented Generation (RAG) Engine corpus indexing via RagManagedDb Spanner without adding an egress gateway.'
        : inputs.ragMode === 'google-search'
          ? 'Grounds responses directly on live public web pages via Google Search without extra egress gateway hops.'
          : inputs.ragMode === 'byo-vector'
            ? 'Queries customer AlloyDB ScaNN, Cloud SQL pgvector, or Cloud Spanner vector indexes for SQL plus Retrieval-Augmented Generation (RAG).'
            : 'Turnkey Agent Search (formerly Vertex AI Search) Retrieval-Augmented Generation (RAG) grounding across up to 10 enterprise data stores.',
    stage: ragStage,
    available: ragAvailable,
    unavailableReason: !ragAvailable ? `Vertex AI RAG Engine is in Preview in ${inputs.region}, and Preview features are off.` : undefined,
    sla:
      inputs.ragMode === 'rag-engine'
        ? 'RagManagedDb Spanner SKUs (no RAG SLA)'
        : inputs.ragMode === 'byo-vector'
          ? '99.999% Spanner / 99.99% AlloyDB SLA'
          : inputs.ragMode === 'google-search'
            ? '99.5% Gemini Inference SLA'
            : '99.9% Agent Search API SLA',
    pros:
      inputs.ragMode === 'rag-engine'
        ? ['Provides default RagManagedDb Spanner storage with k-nearest neighbor (KNN) and approximate nearest neighbor (ANN) search without provisioning infrastructure.']
        : inputs.ragMode === 'google-search'
          ? ['Connects Gemini to current public web information without maintaining custom search crawlers.']
          : inputs.ragMode === 'byo-vector'
            ? ['Keeps database row-level security, SQL joins, and vector embeddings together inside AlloyDB, Cloud SQL, or Cloud Spanner.']
            : ['Offers a 99.9% Agent Search Service Level Agreement (SLA), us/eu residency, VPC Service Controls, and Customer-Managed Encryption Keys (CMEK).'],
    cons:
      inputs.ragMode === 'rag-engine'
        ? ['Excludes Data Residency and Access Transparency (AXT); Customer-Managed Encryption Keys (CMEK) lock at corpus creation on RagManagedDb only.']
        : inputs.ragMode === 'google-search'
          ? ['Covers public web data only, not private enterprise buckets or internal documents.']
          : inputs.ragMode === 'byo-vector'
            ? ['Customer manages embedding pipelines, schema migrations, and database Access Control List (ACL) queries.']
            : ['Data source per-user Access Control List (ACL) filtering via Workforce Identity Federation is Preview; document indexes differ from Memory Bank.'],
    sources: ragSources.length
      ? ragSources
      : ['rag-search-rename', 'rag-search-grounding', 'rag-search-acl', 'rag-search-sla', 'rag-overview', 'mem-vs-rag'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optGovernedMcp = {
    id: 'tools-governed-mcp',
    name: 'Governed MCP, A2A and Agent Registry via Egress Gateway',
    shortName: 'Governed MCP / A2A',
    summary: 'Routes tool server (MCP) and agent-to-agent (A2A) calls through Agent Gateway, Agent Registry, and auth bindings.',
    stage: inputs.otherAgents > 0 ? 'preview' : 'ga',
    available: gwManagedActive && !noExternalTools,
    unavailableReason: noExternalTools
      ? 'Agent Gateway governs external tool servers, A2A peers, and APIs (sandboxes use PSC and Cloud Network Address Translation (NAT) directly).'
      : 'Needs Managed Agent Gateway to govern tool traffic inline.',
    sla: 'No published SLA for Agent Gateway',
    pros: ['Enforces IAM Unified Access Policies per registered destination and screens tool server (MCP) payloads at the gateway.'],
    cons: ['A2A templates on Agent Runtime are Preview; streamed MCP calls and gRPC A2A pass unscreened.'],
    sources: ['mcp-purpose', 'reg-gateway-checks', 'reg-binding-auth', 'gw-outbound-checks', ...(inputs.otherAgents > 0 ? /** @type {SourceId[]} */ (['rt-fw-a2a-preview']) : [])],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optSandboxEgress = {
    id: 'tools-sandbox-egress',
    name: 'Agent Sandbox with PSC-I and Cloud NAT / Firewall',
    shortName: 'Sandbox + NAT',
    summary: 'Runs code execution or computer use in isolated Agent Sandboxes with Private Service Connect interfaces and Cloud Network Address Translation (NAT) or Firewall.',
    stage: 'ga',
    available: true,
    sla: '99.95% Cloud NAT / VPC',
    pros: ['Isolates untrusted code and browser execution on any host with zero inherited agent IAM credentials.'],
    cons: ['Has no built-in domain allowlist; restricting sandbox egress needs a VPC Private Service Connect interface plus firewall or Secure Web Proxy (SWP).'],
    sources: ['sb-ga', 'sb-code-any-host', 'sb-no-inherited-identity', 'sb-egress-via-psc', 'sb-internet-needs-nat'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optDirectSecret = {
    id: 'tools-direct-secret',
    name: 'Direct MCP / A2A with Registry and SWP',
    shortName: 'Direct Tools + Registry',
    summary:
      'Connects to tool servers (MCP) and agent-to-agent (A2A) peers using manual Agent Registry entries, Secret Manager, and Secure Web Proxy (SWP).',
    stage: 'ga',
    available: true,
    sla: '99.95% Secret Manager SLA; 99.99% SWP',
    pros: ['Works uniformly on Cloud Run, GKE, LangGraph, CrewAI, and custom frameworks using GA services.'],
    cons: ['Tool-level semantic screening needs calling Direct Model Armor API in code.'],
    sources: ['alt-sec-secret-manager', 'alt-gw-swp-egress', 'a2a-purpose', 'rt-cmd-opt-secret-env', 'ha-secret-sla', 'ha-swp-sla'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optApigeeMcp = {
    id: 'tools-apigee-mcp',
    name: 'Apigee REST-to-MCP Translation and API Hub',
    shortName: 'Apigee MCP Tools',
    summary: 'Exposes existing enterprise REST APIs as tool server (MCP) tools in Apigee and syncs them into Agent Registry via API Hub.',
    stage: 'ga',
    available: true,
    sla: APIGEE_SLA_FULL,
    pros: ['Turns legacy REST APIs into governed tool server (MCP) tools without rewriting backend services.'],
    cons: ['Adds an Apigee proxy tier in front of your enterprise APIs.'],
    sources: ['alt-gw-apigee-when', 'alt-cat-apigee-hub-sync-registry', 'alt-gw-apigee-token-quota', 'ha-apigee-sla'],
  };

  /** @type {PillarOption[]} */
  let options;
  if (hasRag && noExternalTools && !inputs.sandbox) {
    options = ranked([optRagGrounding, optDirectSecret, optApigeeMcp]);
  } else if (inputs.sandbox && noExternalTools) {
    options = ranked([optSandboxEgress, hasRag ? optRagGrounding : optDirectSecret, optApigeeMcp]);
  } else if (gwManagedActive && (inputs.mcpServers > 0 || inputs.otherAgents > 0)) {
    options = ranked([optGovernedMcp, hasRag ? optRagGrounding : inputs.sandbox ? optSandboxEgress : optDirectSecret, optApigeeMcp]);
  } else if (apigeeActive && inputs.apis > 0) {
    options = ranked([optApigeeMcp, hasRag ? optRagGrounding : inputs.sandbox ? optSandboxEgress : optDirectSecret, optGovernedMcp]);
  } else {
    options = ranked([optDirectSecret, hasRag ? optRagGrounding : optApigeeMcp, inputs.sandbox ? optSandboxEgress : optGovernedMcp]);
  }

  const { verdict, override, selectedOption } = applyOverride('tools', inputs, autoVerdict, options);
  const sources = verdict === 'defer'
    ? [...new Set([...selectedOption.sources, 'c-defer-no-tools', ...catalogSources])]
    : [...new Set([...selectedOption.sources, ...sandboxSources, ...ragSources, ...catalogSources])];

  const guide = {
    provides:
      'Standardizes Search and Retrieval-Augmented Generation (RAG) grounding, tool servers (MCP), peer agents, sandboxes, and Agent Registry.' +
      catalogSurfaceNote,
    whenToUse:
      'Recommended whenever grounding in enterprise documents, calling tool servers (MCP), peer agents, APIs, or executing code in sandboxes.',
    whenNotToUse: 'Defer tool and Search infrastructure only when using zero external destinations, sandboxes, or RAG grounding.',
    sources,
  };

  return {
    pillar: 'tools',
    title: PILLAR_NAMES.tools.title,
    verdict,
    deferTrigger: verdict === 'defer' ? deferTrigger : '',
    override,
    selectedOption,
    options,
    guide,
    decidedBy: ['ragMode', 'mcpServers', 'otherAgents', 'apis', 'sandbox', 'creds', 'googleData', 'host', 'region', 'allowPreview'],
    sources,
  };
}

/** @param {Inputs} inputs @returns {PillarRecommendation} */
function buildEval(inputs) {
  const isAdkRuntime = inputs.host === 'runtime' && inputs.framework === 'adk';
  const autoVerdict = inputs.evalMode === 'manual' && inputs.siemStack === 'cloud-native' ? 'defer' : 'recommended';
  const deferTrigger = 'Defer only while prototyping; turn on offline CI/CD evaluations before production release';

  /** @type {Omit<PillarOption, 'rank'>} */
  const optAdkEval = {
    id: 'eval-adk-online-offline',
    name: 'ADK Telemetry and Vertex AI Agent Evaluation',
    shortName: 'ADK OTel + Eval',
    summary: 'Pairs built-in ADK OpenTelemetry (OTel) tracing with offline CI/CD regressions and online production trace monitors.',
    stage: 'ga',
    available: isAdkRuntime,
    unavailableReason: !isAdkRuntime ? 'Built-in Agent Runtime ADK observability applies to ADK agents on Agent Runtime.' : undefined,
    sla: 'Cloud Trace / Cloud Logging',
    pros: ['Tracing starts automatically on new ADK Agent Runtime deploys.', 'Covers offline regression gating, online trace monitoring, and trajectory simulation.'],
    cons: ['Needs telemetry env vars set (EVENT_ONLY, never true) with user consent before evaluation has message content.'],
    sources: ['obs-default-on-tracing', 'obs-ga', 'eval-kinds', 'eval-offline-what', 'eval-online-what', 'eval-telemetry-required', 'eval-adk-env', 'eval-alerts-source', 'c-eval-ci-gate'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optOtlpEval = {
    id: 'eval-otlp-genai',
    name: 'OTLP Telemetry API and Vertex AI client.evals',
    shortName: 'OTLP + client.evals',
    summary: 'Exports OpenTelemetry Protocol (OTLP) spans to telemetry.googleapis.com and evaluates traces via Vertex AI GenAI client.evals.',
    stage: 'ga',
    available: true,
    sla: 'Cloud Trace / Telemetry API',
    pros: ['Works uniformly across LangGraph, CrewAI, Cloud Run, GKE, and external compute.', 'Runs adaptive offline evaluation rubrics and simulated user testing.'],
    cons: ['Needs adding OpenTelemetry (OTel) SDK exporters and setting message-content capture to EVENT_ONLY with user consent.'],
    sources: ['alt-obs-otlp-endpoint', 'alt-obs-otlp-url', 'alt-obs-frameworks-otel', 'alt-eval-genai-client', 'eval-sim-what', 'eval-telemetry-required', 'c-eval-ci-gate'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optByoSiem = {
    id: 'eval-byo-siem',
    name: 'Cloud Trace, Log Router and SIEM Export (Splunk / Datadog)',
    shortName: 'Trace + SIEM Export',
    summary: 'Routes logs via Log Router, Pub/Sub, and Dataflow to Splunk HTTP Event Collector (HEC) or Datadog Security Information and Event Management (SIEM). OpenTelemetry (OTel) Collector supports external Application Performance Monitoring (APM).',
    stage: 'ga',
    available: true,
    sla: 'Cloud Logging / Dataflow SLA',
    pros: ['Forwards security logs to Splunk, Datadog, or Google Security Operations (SecOps) while keeping OpenTelemetry (OTel) vendor-neutral.'],
    cons: ['Vertex AI Agent Evaluation uses Google Cloud Trace spans; Cross-Cloud Agent Platform observability setup is Limited Preview.'],
    sources: ['byo-siem-log-router', 'byo-siem-splunk', 'byo-siem-datadog', 'byo-siem-secops', 'byo-obs-otel-collector', 'eval-online-needs-trace', 'obs-cross-cloud-limited-preview'],
  };

  const options =
    inputs.siemStack === 'byo-siem'
      ? ranked([optByoSiem, isAdkRuntime ? optAdkEval : optOtlpEval, isAdkRuntime ? optOtlpEval : optAdkEval])
      : isAdkRuntime
        ? ranked([optAdkEval, optOtlpEval, optByoSiem])
        : ranked([optOtlpEval, optByoSiem, optAdkEval]);

  const { verdict, override, selectedOption } = applyOverride('eval', inputs, autoVerdict, options);
  const sources = [...new Set([...selectedOption.sources, 'eval-telemetry-required', 'obs-env-not-true', 'obs-consent'])];
  const guide = {
    provides: 'Evaluates trajectory quality offline and online, exports OpenTelemetry (OTel) traces, and optionally streams audit logs to external Security Information and Event Management (SIEM) platforms.',
    whenToUse: 'Use offline CI/CD evaluations on every release and online trace monitors plus SIEM streaming in regulated production.',
    whenNotToUse:
      'Evaluation needs prompt/response telemetry (EVENT_ONLY, never true) with user consent; scrub PII before long-term log or SIEM retention.',
    sources,
  };

  return {
    pillar: 'eval',
    title: PILLAR_NAMES.eval.title,
    verdict,
    deferTrigger: verdict === 'defer' ? deferTrigger : '',
    override,
    selectedOption,
    options,
    guide,
    decidedBy: ['evalMode', 'siemStack', 'framework', 'host', 'criticality', 'allowPreview'],
    sources,
  };
}

/**
 * Computes all 10 prescriptive pillars + ResilienceProfile from inputs and Layer A context.
 * @param {Inputs} inputs
 * @param {LowLevelContext} ctx
 * @returns {{ pillarOrder: readonly PillarId[], pillars: Record<PillarId, PillarRecommendation>, resilience: ResilienceProfile }}
 */
export function recommendPillars(inputs, ctx) {
  const { profile: resilience, recommendation: resRec } = buildResilience(inputs, ctx);
  const deployRec = buildDeploy(inputs, resilience.multiRegionActive);
  const modelRec = buildModel(inputs, resilience.multiRegionActive);
  const idRec = buildIdentity(inputs, ctx);
  const secretsRec = buildSecrets(inputs, ctx);
  const gwRec = buildGateway(inputs, ctx);
  const guardRec = buildGuardrails(inputs, ctx, gwRec);
  const memRec = buildMemory(inputs, ctx, resilience.multiRegionActive);
  const toolsRec = buildTools(inputs, gwRec);
  const evalRec = buildEval(inputs);

  /** @type {Record<PillarId, PillarRecommendation>} */
  const pillars = {
    deploy: deployRec,
    model: modelRec,
    identity: idRec,
    secrets: secretsRec,
    gateway: gwRec,
    guardrails: guardRec,
    memory: memRec,
    tools: toolsRec,
    eval: evalRec,
    resilience: resRec,
  };

  for (const id of PILLAR_IDS) {
    const rec = pillars[id];
    for (const s of [...rec.sources, ...rec.guide.sources]) sourceFor(s);
    for (const opt of rec.options) for (const s of opt.sources) sourceFor(s);
  }
  for (const s of resilience.sources) sourceFor(s);

  return { pillarOrder: PILLAR_IDS, pillars, resilience };
}
