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
 * @property {{ gwExcluded: readonly string[], armRegions: readonly string[], govRegions: readonly string[], idPreviewRegions: readonly string[], hostRegions: readonly string[], memoryExcluded: readonly string[], ragUnsupported: readonly string[] }} regionLists
 * @property {(region: string) => string | null} secondaryRegion
 * @property {{ covered: boolean, firestoreConfig: string | null, spannerConfigs: string | null, residencyNote: string | null, sources: SourceId[] }} stateConfigs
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
      ? [
          'ha-vertex-sla-covered',
          'ha-rt-multiregion-endpoints',
          'c-rt-no-dr-docs',
          'c-blueprint-rpo-rto',
          'id-principalset',
          'uap-bind-gateway',
          'ha-spanner-sla',
          'ha-firestore-sla',
          'ha-run-multiregion-purpose',
          'ha-run-multiregion-scaling',
          'ha-run-failover-health',
          'ha-run-service-health-min',
          'ha-alb-serverless-neg',
          'ha-alb-serverless-outlier',
          'c-facade-downstream-health',
        ]
      : ['ha-vertex-sla-covered', 'ha-rt-multiregion-endpoints', 'c-rt-no-dr-docs', 'c-blueprint-rpo-rto'];

  /** @type {Record<Inputs['host'], { sla: string, shortSla: string, drGap: string, sources: SourceId[] }>} */
  const hostSla = {
    runtime: {
      sla: 'No published Service Level Agreement (SLA) for Agent Runtime or Agent Gateway.',
      shortSla: 'No published SLA',
      drGap: 'No documented active-active failover, Recovery Point Objective (RPO), Recovery Time Objective (RTO), or backup/restore APIs for Agent Runtime, Sessions, Memory Bank, or Agent Gateway.',
      sources: runtimeResilienceSources,
    },
    cloudrun: {
      sla: '99.95% Cloud Run Service Level Agreement (SLA); >=99.99% Global External Application Load Balancer (ALB).',
      shortSla: 'Cloud Run 99.95% SLA',
      drGap: multi
        ? 'Multi-region Cloud Run fails over across regions via health checks; AlloyDB, Retrieval-Augmented Generation (RAG) Engine, regional secrets, and Online Monitors still deploy per region.'
        : 'Single-region Cloud Run provides zonal redundancy; deploy across multiple regions for cross-region failover.',
      sources: ['ha-run-sla', 'ha-lb-sla', 'ha-run-multiregion-purpose', 'ha-run-failover-health', 'c-blueprint-rpo-rto'],
    },
    gke: {
      sla: '99.95% GKE Regional/Autopilot control plane Service Level Agreement (SLA); >=99.99% Multi-cluster Gateway.',
      shortSla: 'GKE 99.95% SLA',
      drGap: multi
        ? 'GKE regional clusters replicate control planes across zones behind Multi-cluster Gateway; stateful stores and regional keys still need per-region setup.'
        : 'Regional GKE clusters tolerate a single-zone outage; add Multi-cluster Gateway for cross-region failover.',
      sources: ['ha-gke-sla', 'ha-gke-regional-ha', 'ha-gke-mc-gateway', 'ha-lb-sla', 'c-blueprint-rpo-rto'],
    },
    other: {
      sla: `Customer-managed compute uptime. ${APIGEE_SLA_FULL}`,
      shortSla: 'Apigee >=99.9% SLA',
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
    shortSla: info.shortSla,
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
        ? inputs.host === 'runtime' && hasOwnKeys
          ? 'Customer-engineered dual single-region deployment targeting <= 5 min Recovery Point Objective (RPO) and Recovery Time Objective (RTO). Each region uses its own regional encryption key.'
          : 'Customer-engineered dual-region deployment targeting Recovery Point Objective (RPO) <= 5 min and Recovery Time Objective (RTO) <= 5 min.'
        : 'Native multi-region deployment targeting Recovery Point Objective (RPO) <= 5 min and Recovery Time Objective (RTO) <= 5 min.',
    stage: 'ga',
    available: true,
    sla: info.sla,
    pros: [
      'Targets <= 5 min Recovery Point Objective (RPO) and Recovery Time Objective (RTO) for Tier 1 workloads.',
      'Supports native global failover on Cloud Run and GKE Multi-cluster Gateway.',
    ],
    cons: [
      'Agent Runtime, Sessions, Memory Bank, and Agent Gateway have no documented cross-region Disaster Recovery (DR) failover.',
      ...(inputs.host === 'runtime'
        ? [
            'Cloud Run serverless Network Endpoint Groups (NEGs) lack HTTP health checks and need minimum instances plus outlier detection.',
            'With Customer-Managed Encryption Keys (CMEK), deploy paired single-region runtimes with regional keys instead of native multi-regional us or eu endpoints.',
          ]
        : [
            'With Cloud Run or GKE failover, AlloyDB, Retrieval-Augmented Generation (RAG) Engine, regional keys, and Online Monitors still deploy per region.',
          ]),
    ],
    sources: [
      'ha-run-multiregion-purpose',
      'ha-run-failover-health',
      'ha-run-service-health-min',
      'ha-alb-serverless-outlier',
      'c-facade-downstream-health',
      'ha-gke-mc-gateway',
      'ha-rt-multiregion-endpoints',
      'cmek-no-multiregion-runtime',
      'c-blueprint-rpo-rto',
    ],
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
      inputs.host === 'runtime' && hasOwnKeys
        ? 'Use paired single-region Agent Runtime deployments with regional Customer-Managed Encryption Keys (CMEK) or External Key Manager (EKM) keys, never a native multi-regional endpoint.'
        : 'Use multi-region for Tier 1 mission-critical workloads; use single-region multi-zone HA for Tier 2 with Customer-Managed Encryption Keys (CMEK).',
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
      sla: '99.5% Gemini Inference SLA',
      pros: ['Honors regional data residency without cross-region model routing.', 'Zero upfront capacity commitment for spiky or business workloads.'],
      cons: ['Shared multi-tenant quota can experience 429 throttling under sudden traffic bursts.'],
      sources: ['ha-vertex-sla-covered', 'ha-gemini-inference-sla', 'loc-residency'],
      selectPatch: { modelMode: 'gemini-payg' },
    },
    'gemini-pt': {
      id: 'mod-provisioned-throughput',
      name: 'Gemini Provisioned Throughput (PT)',
      shortName: 'Provisioned Throughput',
      summary: 'Fixed-cost, fixed-term reserved Gemini throughput (PT) covering single regions or us/eu jurisdictional multi-regions.',
      stage: 'ga',
      available: true,
      sla: '99.5% Gemini Inference SLA',
      pros: ['Eliminates noisy-neighbor latency variance for Tier 1 production agents.', 'One Provisioned Throughput (PT) commitment can cover an entire us or eu multi-region.'],
      cons: multi
        ? ['Single-region Provisioned Throughput (PT) needs separate per-region commitments for standby failover, while a us or eu multi-region commitment spans both regions.']
        : ['Needs fixed weekly or monthly capacity reservation; eu excludes the United Kingdom and Switzerland.'],
      sources: ['mod-pt-overview', 'mod-pt-when', 'mod-pt-multiregion', 'mod-multiregion-residency', 'ha-gemini-inference-sla', 'c-model-pt-guidance'],
      selectPatch: { modelMode: 'gemini-pt' },
    },
    'gemini-global': {
      id: 'mod-global-endpoint',
      name: 'Gemini Global Endpoint (Dynamic Routing)',
      shortName: 'Gemini Global',
      summary: 'Dynamically routes Gemini inference across Google Cloud capacity worldwide for higher availability and fewer 429 errors.',
      stage: 'ga',
      available: !globalDisallowed,
      unavailableReason: globalDisallowed
        ? 'Global endpoints process prompts worldwide and provide no data residency guarantees. Switch to Gemini Regional Endpoint or Provisioned Throughput.'
        : undefined,
      sla: '99.5% Gemini Inference SLA',
      pros: ['Reduces capacity-exhaustion 429 errors during peak demand spikes.'],
      cons: ['No regional data residency guarantees; incompatible with strict regional residency policies.'],
      sources: ['mod-global-availability', 'mod-global-no-residency', 'ha-gemini-inference-sla'],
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
      'Avoid Gemini Global Endpoint whenever strict regional residency, EU-only boundaries excluding UK and Switzerland, or regulated compliance applies. Models designated for shorter availability carry a 95% Service Level Agreement (SLA) instead of 99.5% (and no Provisioned Throughput latency target).',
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
    cons: [
      'Limited to ADK (version 1.29.0 or later) on Agent Runtime; Preview in us-east7, us-west8, europe-west6, and europe-west8.',
      ...(!inputs.region.startsWith('us-') ? [`Regional Agent Identity endpoints exist in us-* single regions and us/eu multi-regions only, not ${inputs.region}.`] : []),
    ],
    sources: ['id-own-id', 'id-least-access', 'id-ga', 'id-regions', 'id-regional-endpoints', 'am-what', 'am-adk-version'],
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

  /** @type {import('./types.js').PillarAutoAdjusted | undefined} */
  const autoAdjusted =
    override === 'auto' && inputs.host === 'runtime' && inputs.creds !== 'none' && !isAdk && selectedOption.id === 'id-agent-identity-secret'
      ? {
          inputKey: 'framework',
          inputLabel: 'Agent Framework',
          kind: 'fallback',
          checkId: 'non-adk-auth-fallback',
          reason: 'Auth Manager applies to ADK agents only, so Agent Identity uses Secret Manager instead.',
        }
      : override === 'auto' && inputs.host === 'runtime' && !agentIdGaReady && selectedOption.id === 'id-custom-sa-secret'
        ? {
            inputKey: 'allowPreview',
            inputLabel: 'Allow Preview',
            kind: 'fallback',
            reason: `Agent Identity is Preview in ${inputs.region} while Preview features are off, so Dedicated Service Account is used.`,
          }
        : undefined;

  return {
    pillar: 'identity',
    title: PILLAR_NAMES.identity.title,
    verdict,
    deferTrigger: '',
    override,
    ...(autoAdjusted ? { autoAdjusted } : {}),
    selectedOption,
    options,
    guide,
    decidedBy: ['host', 'framework', 'creds', 'region', 'allowPreview', 'idpStack', 'secretsStack', 'authzModel'],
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
    ? ' Encryption keys sit outside Google Cloud via Cloud External Key Manager (EKM) (Fortanix, Futurex, or Thales only). Cloud EKM follows a separate Service Level Agreement (SLA).'
    : inputs.encryption === 'cmek'
      ? ' Cloud Key Management Service (KMS) Customer-Managed Encryption Keys (CMEK) (>=99.99% Service Level Agreement (SLA)) protect Secret Manager and supported stores.'
      : '';
  const ekm3loActive = hasOwnKeys && inputs.creds === 'user' && inputs.host === 'runtime' && isAdk && authGaReady && inputs.secretsStack === 'gcp-native';
  const ekm3loNote = ekm3loActive
    ? ' Auth Manager handles 3-legged OAuth user consent alongside encrypted Secret Manager secrets.'
    : '';
  const keyLayerSources = isEkm
    ? /** @type {SourceId[]} */ (['kms-overview', 'kms-sla', 'kms-ekm-purpose', 'kms-ekm-partners', 'kms-ekm-services', 'kms-ekm-sla-caveat', ...(ekm3loActive ? ['am-3lo-when'] : [])])
    : inputs.encryption === 'cmek'
      ? /** @type {SourceId[]} */ (['kms-overview', 'kms-sla', ...(ekm3loActive ? ['am-3lo-when'] : [])])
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
    cons: [
      'Works on Agent Runtime with ADK (1.29.0 or later); Preview in us-east7, us-west8, europe-west6, and europe-west8.',
      ...(!inputs.region.startsWith('us-') ? [`Regional Auth Manager endpoints exist in us-* single regions and us/eu multi-regions only, not ${inputs.region}.`] : []),
    ],
    sources: ['am-what', 'am-adk-version', 'id-regions', 'id-regional-endpoints', 'am-3lo-vault'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optRegionalSecret = {
    id: 'sec-secret-manager-regional',
    name: hasOwnKeys ? 'Secret Manager Regional + Cloud KMS / EKM' : 'Secret Manager (Regional Secrets)',
    shortName: 'Secret Manager (Regional)',
    summary: 'Pins secret storage and replication to one region with Customer-Managed Encryption Key (CMEK) or External Key Manager (EKM) support.',
    stage: 'ga',
    available: true,
    sla: isEkm ? '99.95% Secret Manager; separate Cloud EKM SLA' : hasOwnKeys ? '99.95% Secret Manager; >=99.99% KMS' : '99.95% Secret Manager SLA',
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
    inputs.ragMode !== 'byo-vector-external' &&
    !hasOwnKeys &&
    inputs.secretsStack === 'gcp-native';
  const autoVerdict = noSecretsNeeded ? 'defer' : 'recommended';
  const deferTrigger = 'Defer when the agent needs no external keys, external vector stores, user sign-ins, or customer-managed encryption keys';

  const { verdict, override, selectedOption } = applyOverride('secrets', inputs, autoVerdict, options);
  const guide = {
    provides: 'Protects API keys, OAuth tokens, and Cloud Key Management Service (KMS) encryption keys outside agent code.' + keyLayerNote + ekm3loNote,
    whenToUse:
      'Use Secret Manager Regional for residency or Customer-Managed Encryption Keys (CMEK), Auth Manager for ADK delegated user tokens, or HashiCorp Vault for existing enterprise vaults.',
    whenNotToUse:
      'Do not pair HashiCorp Vault with Cloud External Key Manager (EKM) (only Fortanix, Futurex, and Thales are supported partners).',
    sources: [...new Set([...selectedOption.sources, ...keyLayerSources])],
  };

  /** @type {import('./types.js').PillarAutoAdjusted | undefined} */
  const autoAdjusted =
    override === 'auto' && inputs.secretsStack === 'hashicorp-vault' && isEkm && selectedOption.id !== 'sec-hashicorp-vault'
      ? {
          inputKey: 'secretsStack',
          inputLabel: 'Secrets Store',
          kind: 'fallback',
          checkId: 'ekm-partner-constraint:hcv',
          reason: 'HashiCorp Vault is not a supported Cloud EKM partner, so Secret Manager Regional with Cloud KMS/EKM is selected instead.',
        }
      : undefined;

  return {
    pillar: 'secrets',
    title: PILLAR_NAMES.secrets.title,
    verdict,
    deferTrigger: verdict === 'defer' ? deferTrigger : '',
    override,
    ...(autoAdjusted ? { autoAdjusted } : {}),
    selectedOption,
    options,
    guide,
    decidedBy: ['secretsStack', 'encryption', 'creds', 'modelMode', 'ragMode', 'dataResidency', 'host', 'framework', 'allowPreview'],
    sources: guide.sources,
  };
}

/** @param {Inputs} inputs @param {LowLevelContext} ctx @returns {PillarRecommendation} */
function buildGateway(inputs, ctx) {
  const tier3Minimal =
    inputs.criticality === 'tier3' &&
    ctx.destinationCount === 0 &&
    inputs.toolAccess === 'direct' &&
    (inputs.sensitivity === 'public' || inputs.sensitivity === 'internal') &&
    !inputs.untrusted;
  const autoVerdict = tier3Minimal ? 'defer' : 'recommended';
  const deferTrigger = 'Defer until moving beyond Tier 3 prototype, calling external destinations, or handling personal or regulated data';

  const gwExcluded = ctx.regionLists.gwExcluded.includes(inputs.region);
  const runGkeRegionOpen = ctx.regionLists.hostRegions.includes(inputs.region);
  const idPreviewInRegion = ctx.regionLists.idPreviewRegions.includes(inputs.region);
  const agentIdGaReady = !idPreviewInRegion || inputs.allowPreview;

  /** @type {Omit<PillarOption, 'rank'>} */
  const optManaged = {
    id: 'gw-managed',
    name: 'Managed Agent Gateway',
    shortName: 'Agent Gateway',
    summary: 'Google-managed egress (and optional ADK ingress) gateway enforcing default-deny IAM Unified Access Policies.',
    stage: inputs.host === 'runtime' ? 'ga' : inputs.host === 'gke' ? 'preview' : 'limited',
    available:
      inputs.host === 'runtime'
        ? !gwExcluded && agentIdGaReady
        : inputs.host === 'cloudrun' || inputs.host === 'gke'
          ? runGkeRegionOpen && inputs.allowPreview
          : false,
    unavailableReason:
      inputs.host === 'runtime' && gwExcluded
        ? `Agent Gateway is not offered in ${inputs.region}.`
        : inputs.host === 'runtime' && !agentIdGaReady
          ? `Managed Agent Gateway depends on Agent Identity, which is Preview in ${inputs.region} while Preview features are off.`
          : inputs.host === 'other'
            ? 'Use Cross-Cloud Agent Gateway or Apigee outside Google Cloud.'
            : !runGkeRegionOpen
              ? `Agent Gateway on ${hostShort(inputs.host)} is offered only in europe-west1 and us-central1.`
              : !inputs.allowPreview
                ? `Agent Gateway on ${hostShort(inputs.host)} is in Preview or Limited Preview.`
                : undefined,
    sla: 'No published SLA for Agent Gateway',
    pros: ['Blocks all unapproved outbound endpoints by default and pairs directly with Agent Registry.', 'Supports Model Armor attachment on the gateway.'],
    cons:
      inputs.host === 'runtime'
        ? [
            'Tied to a single region; new deny rules do not close open streams, and changing bindings archives prior revisions.',
            'Customer-managed regional Application Load Balancer (ALB) Agent Gateway is Preview in europe-west1 and us-central1 only.',
          ]
        : ['Tied to a single region; new deny rules do not close open streams, and changing bindings archives prior revisions.'],
    sources:
      inputs.host === 'runtime'
        ? ['gw-door', 'gw-ga', 'gw-egress-default-deny', 'uap-status-egress-ga', 'gw-no-kill-streams', 'gwh-alb-preview', 'gwh-alb-regions']
        : inputs.host === 'cloudrun'
          ? ['gwh-run-egress-limited', 'gwh-run-own-infra', 'gwh-run-regions']
          : ['gwh-gke-preview', 'gwh-gke-swp-required', 'gwh-gke-regions'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optApigeeExt = {
    id: 'gw-apigee-extproc',
    name: 'Agent Gateway with Apigee Extension Processor',
    shortName: 'Gateway + Apigee',
    summary: 'Attaches Apigee out-of-band as an authorization extension on Managed Agent Gateway egress without forwarding requests through a second proxy.',
    stage: 'ga',
    available: inputs.host === 'runtime' && !gwExcluded && agentIdGaReady,
    unavailableReason:
      inputs.host !== 'runtime'
        ? 'Apigee extension processor integration targets Agent Gateway on Agent Runtime.'
        : gwExcluded
          ? `Agent Gateway is not offered in ${inputs.region}.`
          : !agentIdGaReady
            ? `Managed Agent Gateway depends on Agent Identity, which is Preview in ${inputs.region} while Preview features are off.`
            : undefined,
    sla: `No Agent Gateway SLA; ${APIGEE_SLA_FULL}`,
    pros: ['Enforces quotas, burst smoothing (SpikeArrest), credential checks, and model-scoped Large Language Model (LLM) caching or Model Armor without forwarding traffic.'],
    cons: ['Covers Agent-to-Anywhere egress on Agent Runtime in one region only; performs no REST-to-tool-server (MCP) translation and lets Agent Gateway call backends directly.'],
    sources: ['alt-gw-apigee-when', 'alt-gw-apigee-extproc', 'apigee-extproc-no-forward', 'apigee-extproc-policies-supported', 'alt-gw-apigee-token-quota', 'gw-egress-max-4-policies', 'ha-apigee-sla'],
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
    if (gwExcluded || !agentIdGaReady) {
      options = ranked([optApigeeStandalone, optDirectBoundary, optManaged]);
    } else if (inputs.toolAccess === 'apigee-checks') {
      options = ranked([optApigeeExt, optManaged, optApigeeStandalone]);
    } else if (inputs.toolAccess === 'apigee-proxy') {
      options = ranked([optManaged, optApigeeStandalone, optApigeeExt]);
    } else {
      options = ranked([optManaged, optApigeeExt, optApigeeStandalone]);
    }
  } else if (inputs.host === 'cloudrun' || inputs.host === 'gke') {
    options =
      inputs.toolAccess === 'apigee-checks'
        ? ranked([optAlbSwp, optApigeeStandalone, optApigeeExt])
        : ranked([optAlbSwp, optApigeeStandalone, optManaged]);
  } else {
    options =
      inputs.toolAccess === 'apigee-checks'
        ? ranked([optApigeeStandalone, optXcGateway, optApigeeExt])
        : ranked([optApigeeStandalone, optXcGateway, optDirectBoundary]);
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

  /** @type {import('./types.js').PillarAutoAdjusted | undefined} */
  const autoAdjusted =
    override === 'auto' && verdict === 'recommended' && inputs.toolAccess === 'apigee-checks' && selectedOption.id !== 'gw-apigee-extproc'
      ? {
          inputKey: 'toolAccess',
          inputLabel: 'Tool & API Access',
          kind: 'fallback',
          checkId: 'apigee-extproc-unavailable',
          reason: optApigeeExt.unavailableReason ?? 'Apigee Extension Processor requires Managed Agent Gateway on Agent Runtime.',
        }
      : undefined;

  return {
    pillar: 'gateway',
    title: PILLAR_NAMES.gateway.title,
    verdict,
    deferTrigger: verdict === 'defer' ? deferTrigger : '',
    override,
    ...(autoAdjusted ? { autoAdjusted } : {}),
    selectedOption,
    options,
    guide,
    decidedBy: ['host', 'region', 'criticality', 'mcpServers', 'otherAgents', 'apis', 'toolAccess', 'modelMode', 'privateDest', 'allowPreview', 'authzModel'],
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
  const apigeeActive = gwId === 'gw-apigee-standalone';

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
    pros:
      inputs.authzModel === 'hitl-policy'
        ? [
            'Evaluates natural-language business rules before the model executes high-risk write actions.',
            'Pairs with Human-in-the-Loop (HITL) tool confirmations in code before irreversible writes.',
          ]
        : ['Evaluates natural-language business rules before the model executes high-risk write actions.'],
    cons: ['Preview feature; needs private network peering, disables streaming, and needs gRPC exclusion so startup works.'],
    sources: ['gov-every-action', 'gov-preview', 'gov-no-streaming', 'gov-grpc-startup', 'gov-gateway-vpc'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optDirectArmor = {
    id: 'guard-direct-armor',
    name: 'Direct Model Armor REST or Floor Settings',
    shortName: 'Direct Model Armor',
    summary:
      'Calls regional Model Armor screening endpoints (`sanitizeUserPrompt` and `sanitizeModelResponse`) directly so your code controls fail-closed behavior and streaming. Also supports Floor Settings for zero-code Gemini screening.',
    stage: 'ga',
    available: inArmRegions,
    unavailableReason: !inArmRegions ? `Model Armor is not offered in ${inputs.region}.` : undefined,
    sla: 'No published SLA for Model Armor',
    pros: ['Explicit REST calls support buffered or real-time streaming and caller-controlled fail-closed behavior; Floor Settings enforce baseline Gemini screening.'],
    cons: [
      'Vertex AI direct Gemini integration and Floor Settings are non-streaming, block-only, and fail open on error.',
      'Floor Settings scan text only (no document or image screening) and default to INSPECT_ONLY enforcement.',
    ],
    sources: ['alt-arm-direct-sanitize-prompt', 'alt-arm-direct-sanitize-response', 'alt-arm-direct-streaming', 'arm-floor-what', 'arm-floor-inline', 'arm-floor-text-only', 'arm-floor-default-inspect', 'arm-direct-fail-open'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optApigeeArmor = {
    id: 'guard-apigee-armor',
    name: 'Apigee Model Armor and Token Quotas',
    shortName: 'Apigee Guardrails',
    summary: inArmRegions
      ? 'Applies Apigee Model Armor prompt and response screening (SanitizeUserPrompt and SanitizeModelResponse) and Large Language Model (LLM) token quotas at one layer without double scanning.'
      : `Applies Apigee Model Armor screening and Large Language Model (LLM) token quotas across proxies. Targets a Model Armor template in a supported region or us/eu multi-region (${inputs.region} lacks a regional endpoint).`,
    stage: 'ga',
    available: true,
    sla: APIGEE_SLA_FULL,
    pros: ['Centralizes prompt/response sanitization and token rate limits outside agent code without running duplicate gateway Model Armor checks.'],
    cons: ['Enforce Model Armor in one layer only (Apigee or Agent Gateway), and target a supported Model Armor region or us/eu multi-region.'],
    sources: ['alt-gw-apigee-sanitize-prompt', 'alt-gw-apigee-sanitize-response', 'alt-gw-apigee-token-quota', 'arm-one-layer', 'ha-apigee-sla', 'ha-ma-multiregions'],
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
  const nativeGeminiBehindGateway =
    verdict === 'recommended' &&
    (selectedOption.id === 'guard-gw-armor' || selectedOption.id === 'guard-gw-armor-sgp') &&
    inputs.modelMode !== 'external-llm' &&
    (inputs.sensitivity === 'personal' || inputs.sensitivity === 'regulated' || inputs.untrusted);
  const nativeGeminiNote = nativeGeminiBehindGateway
    ? ' Model Armor on Agent Gateway screens client and tool traffic, while native Gemini calls need direct fail-closed Model Armor REST screening in agent code.'
    : '';
  const nativeGeminiSources = nativeGeminiBehindGateway
    ? /** @type {SourceId[]} */ (['arm-direct-generatecontent', 'arm-direct-fail-open', 'alt-arm-direct-sanitize-prompt'])
    : [];
  const hitlNote =
    inputs.authzModel === 'hitl-policy'
      ? ' Pair Human-in-the-Loop (HITL) tool confirmations in code with Model Armor before irreversible writes.'
      : '';
  const hitlSources =
    inputs.authzModel === 'hitl-policy' ? /** @type {SourceId[]} */ (['c-hitl-write', 'c-authz-hitl-code']) : [];
  const sources =
    verdict === 'defer'
      ? [...new Set([...selectedOption.sources, 'c-defer-tier3', ...hitlSources])]
      : [...new Set([...selectedOption.sources, ...nativeGeminiSources, ...hitlSources])];
  const guide = {
    provides:
      'Screens prompts, tool calls, and responses for prompt injection, sensitive data leaks, and optional business-rule violations.' +
      nativeGeminiNote,
    whenToUse:
      'Recommended whenever handling personal/regulated data, reading untrusted web/email/upload content, or running in production.' +
      nativeGeminiNote +
      hitlNote,
    whenNotToUse:
      'Model Armor inspects single-turn text without Base64 decoding; redaction needs block mode plus Sensitive Data Protection (SDP). Direct Gemini integration fails open.',
    sources: [...new Set([...sources, 'arm-redact-needs-block-mode', 'arm-single-turn', 'arm-no-encoded'])],
  };

  /** @type {import('./types.js').PillarAutoAdjusted | undefined} */
  const autoAdjusted =
    override === 'auto' && verdict === 'recommended' && inputs.enableGovernance && selectedOption.id !== 'guard-gw-armor-sgp'
      ? {
          inputKey: 'enableGovernance',
          inputLabel: 'Semantic Governance',
          kind: 'fallback',
          reason: optGwSgp.unavailableReason ?? 'Semantic governance requires Managed Agent Gateway on Agent Runtime in a supported region.',
        }
      : undefined;

  return {
    pillar: 'guardrails',
    title: PILLAR_NAMES.guardrails.title,
    verdict,
    deferTrigger: verdict === 'defer' ? deferTrigger : '',
    override,
    ...(autoAdjusted ? { autoAdjusted } : {}),
    selectedOption,
    options,
    guide,
    decidedBy: ['sensitivity', 'untrusted', 'enableGovernance', 'actions', 'modelMode', 'region', 'allowPreview', 'authzModel'],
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

  const sc = ctx.stateConfigs;
  /** @type {Omit<PillarOption, 'rank'>} */
  const optSpanner = {
    id: 'mem-external-spanner',
    name: sc.covered
      ? 'External Multi-Region State (Cloud Spanner / Firestore)'
      : 'External Durable State (Regional Cloud Spanner / Firestore)',
    shortName: 'External State DR',
    summary: sc.covered
      ? 'Stores conversation state externally in Cloud Spanner (>=99.999% multi-region Service Level Agreement (SLA)) or Firestore (>=99.999% SLA) for active-active Disaster Recovery (DR).'
      : 'Stores conversation state externally in regional Cloud Spanner or Firestore (>=99.99% regional Service Level Agreement (SLA)) for cross-region Disaster Recovery (DR).',
    stage: 'ga',
    available: true,
    sla: sc.covered ? '>=99.999% Multi-Region SLA' : '>=99.99% Regional SLA',
    pros: [
      sc.covered
        ? 'Provides documented >=99.999% multi-region availability across regions when Agent Platform Sessions has no automated Disaster Recovery (DR).'
        : 'Provides documented >=99.99% regional availability when Agent Platform Sessions has no automated Disaster Recovery (DR).',
      sc.covered
        ? `ADK FirestoreSessionService uses Firestore ${sc.firestoreConfig} (99.999% Service Level Agreement (SLA)) for sessions, while Cloud Spanner ${sc.spannerConfigs} holds transactional state.${sc.residencyNote ? ` ${sc.residencyNote}` : ''}`
        : 'ADK FirestoreSessionService and Cloud Spanner manage persistent state externally in paired regional instances outside covered multi-region configs.',
    ],
    cons: [
      'Agent Platform Sessions supports us and eu multi-regions, yet lacks a published Service Level Agreement (SLA) and Customer-Managed Encryption Keys (CMEK).',
      'Needs managing your own state schema, retention Time-to-Live (TTL), and failover checkpoints in application code.',
    ],
    sources: [
      'ha-spanner-sla',
      'ha-firestore-sla',
      'ses-firestore-adk',
      ...sc.sources,
      'ha-rt-multiregion-endpoints',
      'ha-vertex-sla-covered',
      'c-rt-no-dr-docs',
    ],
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
  if (inputs.memoryMode === 'external-dr' || (multi && inputs.memoryMode !== 'stateless')) {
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
    provides: 'Persists multi-turn transcripts (Sessions), cross-session user knowledge (Memory Bank), or durable Cloud Spanner / Firestore state.',
    whenToUse: 'Use Sessions for single-region conversation threads, Memory Bank for cross-session personalization, or Cloud Spanner / Firestore for Tier 1 Disaster Recovery (DR).',
    whenNotToUse:
      'Do not assume Memory Bank stays purely regional outside US/EU (default generation uses global Gemini); standalone Customer-Managed Encryption Keys (CMEK) are unsupported on global.',
    sources,
  };
  /** @type {import('./types.js').PillarAutoAdjusted | undefined} */
  const autoAdjusted =
    override === 'auto' && (inputs.memoryMode === 'sessions' || inputs.memoryMode === 'memory-bank') && selectedOption.id === 'mem-external-spanner'
      ? {
          inputKey: 'memoryMode',
          inputLabel: 'Memory Mode',
          kind: 'promoted',
          checkId: 'memory-auto-promoted-spanner',
          reason: `Agent Platform Sessions lacks a published SLA or cross-region DR, so ${sc.covered ? 'multi-region' : 'regional'} Cloud Spanner / Firestore is recommended.`,
        }
      : undefined;

  return {
    pillar: 'memory',
    title: PILLAR_NAMES.memory.title,
    verdict,
    deferTrigger: verdict === 'defer' ? deferTrigger : '',
    override,
    ...(autoAdjusted ? { autoAdjusted } : {}),
    selectedOption,
    options,
    guide,
    decidedBy: ['memoryMode', 'host', 'region', 'multiRegion', 'encryption', 'dataResidency'],
    sources,
  };
}

/** @param {Inputs} inputs @param {LowLevelContext} ctx @param {PillarRecommendation} gwRec @returns {PillarRecommendation} */
function buildTools(inputs, ctx, gwRec) {
  const noToolConnectors = inputs.mcpServers === 0 && inputs.otherAgents === 0 && inputs.apis === 0;
  const noExternalTools = noToolConnectors && inputs.ragMode !== 'byo-vector-external';
  const hasRag = inputs.ragMode !== 'none';
  const autoVerdict = noExternalTools && !inputs.sandbox && !hasRag ? 'defer' : 'recommended';
  const deferTrigger = 'Defer until adding Search and Retrieval-Augmented Generation (RAG), tool servers (MCP), peer agents, or sandboxes';

  const gwId = gwRec.verdict === 'recommended' ? gwRec.selectedOption.id : 'defer';
  const gwManagedActive = gwId === 'gw-managed' || gwId === 'gw-apigee-extproc';
  const apigeeInPathTools = (inputs.toolAccess === 'apigee-proxy' || gwId === 'gw-apigee-standalone') && inputs.mcpServers + inputs.apis > 0;
  const apigeeActive = apigeeInPathTools || gwId === 'gw-apigee-extproc';

  /** @type {SourceId[]} */
  const sandboxSources = inputs.sandbox ? ['sb-ga', 'sb-code-any-host', 'sb-no-inherited-identity', 'sb-egress-via-psc', 'sb-internet-needs-nat'] : [];
  /** @type {SourceId[]} */
  const ragSources =
    inputs.ragMode === 'rag-engine'
      ? ['rag-overview', 'rag-regions-allowlist', 'rag-supported-regions-list', 'rag-security-controls', 'rag-cmek-limitations', 'rag-vector-db-choices', 'rag-manageddb-spanner', 'rag-sdk-connect', 'mem-vs-rag']
      : inputs.ragMode === 'vertex-ai-search'
        ? ['rag-search-rename', 'rag-search-grounding', 'rag-search-acl', 'rag-search-locations', 'rag-search-cmek', 'rag-search-vpcsc', 'rag-search-sla', 'mem-vs-rag']
        : inputs.ragMode === 'google-search'
          ? ['rag-search-google-grounding', 'rag-search-grounding', 'ha-gemini-inference-sla', 'mem-vs-rag']
          : inputs.ragMode === 'byo-vector'
            ? ['rag-byo-alloydb-pgvector', 'rag-byo-alloydb-scann', 'rag-byo-cloudsql-pgvector', 'rag-byo-spanner-vector', 'ha-spanner-sla', 'ha-alloydb-sla', 'mem-vs-rag']
            : inputs.ragMode === 'byo-vector-external'
              ? ['c-ext-vector-egress', 'gw-egress-default-deny', 'rag-vector-db-choices', 'mem-vs-rag']
              : [];
  const ragEngineUnsupported = ctx.regionLists.ragUnsupported.includes(inputs.region);
  const ragEngineGaRegion = ['us-central1', 'us-east4', 'europe-west3', 'europe-west4'].includes(inputs.region);
  const ragEngineAllowlistGa = ['us-central1', 'us-east4'].includes(inputs.region);
  const ragStage =
    inputs.ragMode === 'rag-engine'
      ? ragEngineUnsupported
        ? 'unstated'
        : ragEngineGaRegion
          ? 'ga'
          : 'preview'
      : inputs.ragMode === 'byo-vector-external'
        ? 'unstated'
        : 'ga';
  const ragAvailable = inputs.ragMode !== 'rag-engine' || (!ragEngineUnsupported && (ragEngineGaRegion || inputs.allowPreview));
  /** @type {SourceId[]} */
  const catalogSources =
    apigeeInPathTools
      ? inputs.allowPreview
        ? ['alt-cat-apigee-api-hub', 'alt-cat-apigee-hub-sync-registry', 'apigee-hub-registry-preview', 'reg-directory']
        : ['alt-cat-apigee-api-hub', 'apigee-hub-registry-preview', 'reg-directory']
      : apigeeActive && inputs.apis > 0
        ? ['alt-cat-apigee-api-hub', 'alt-cat-apigee-hub-sync-registry', 'reg-directory']
        : inputs.host === 'runtime'
          ? ['reg-directory', 'reg-auto-runtime', 'reg-endpoints-manual']
          : ['reg-directory', 'reg-auto-optin', 'reg-manual-when'];

  const catalogSurfaceNote =
    apigeeInPathTools
      ? inputs.allowPreview
        ? ' Apigee API Hub auto-syncs Model Context Protocol (MCP) Discovery Proxies (Preview) into Agent Registry.'
        : ' API hub sync is Preview; register the Apigee proxy in Agent Registry manually.'
      : apigeeActive && inputs.apis > 0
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
            : inputs.ragMode === 'byo-vector-external'
              ? 'External Vector DB (Pinecone / Weaviate / Atlas) and Catalog'
              : 'Agent Search (Vertex AI Search) and Catalog',
    shortName: inputs.ragMode === 'byo-vector-external' ? 'External Vector Store' : 'Search & Grounding',
    summary:
      inputs.ragMode === 'rag-engine'
        ? 'Managed Vertex AI Retrieval-Augmented Generation (RAG) Engine corpus indexing via RagManagedDb Spanner without adding an egress gateway.'
        : inputs.ragMode === 'google-search'
          ? 'Grounds responses directly on live public web pages via Google Search without extra egress gateway hops.'
          : inputs.ragMode === 'byo-vector'
            ? 'Queries customer AlloyDB ScaNN, Cloud SQL pgvector, or Cloud Spanner vector indexes for SQL plus Retrieval-Augmented Generation (RAG).'
            : inputs.ragMode === 'byo-vector-external'
              ? 'Calls customer-hosted Pinecone, Weaviate, Qdrant, or MongoDB Atlas vector stores outside Google Cloud via an egress gateway and stored credentials.'
              : 'Turnkey Agent Search (formerly Vertex AI Search) Retrieval-Augmented Generation (RAG) grounding across up to 10 enterprise data stores.',
    stage: ragStage,
    available: ragAvailable,
    unavailableReason: !ragAvailable
      ? ragEngineUnsupported
        ? `Vertex AI Retrieval-Augmented Generation (RAG) Engine is not supported in ${inputs.region}. Move to europe-west4 or switch to Agent Search.`
        : `Vertex AI Retrieval-Augmented Generation (RAG) Engine is Preview in ${inputs.region} while Preview features are off. Allow Preview features, move to europe-west4, or switch to Agent Search.`
      : undefined,
    sla:
      inputs.ragMode === 'rag-engine'
        ? 'RagManagedDb Spanner SKUs (no RAG SLA)'
        : inputs.ragMode === 'byo-vector'
          ? '99.999% Spanner / 99.99% AlloyDB SLA'
          : inputs.ragMode === 'byo-vector-external'
            ? 'External vendor SLA'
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
            : inputs.ragMode === 'byo-vector-external'
              ? ['Connects existing external vector stores (Pinecone, Weaviate, Qdrant, MongoDB Atlas) across any host via egress allowlists or Retrieval-Augmented Generation (RAG) Engine connectors.']
              : ['Offers a 99.9% Agent Search Service Level Agreement (SLA), us/eu residency, VPC Service Controls, and Customer-Managed Encryption Keys (CMEK).'],
    cons:
      inputs.ragMode === 'rag-engine'
        ? [
            'Excludes Data Residency and Access Transparency (AXT); Customer-Managed Encryption Keys (CMEK) lock at corpus creation on RagManagedDb only.',
            ...(ragEngineAllowlistGa ? ['New projects need allowlist approval in this GA region.'] : []),
          ]
        : inputs.ragMode === 'google-search'
          ? ['Covers public web data only, not private enterprise buckets or internal documents.']
          : inputs.ragMode === 'byo-vector'
            ? ['Customer manages embedding pipelines, schema migrations, and database Access Control List (ACL) queries.']
            : inputs.ragMode === 'byo-vector-external'
              ? ['Data and embeddings cross outside Google Cloud boundaries; govern egress allowlists, stored credentials, and residency separately.']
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

  /** @type {SourceId[]} */
  const apigeeOboSource = inputs.authzModel === 'user-obo' ? ['c-apigee-obo-passthrough'] : [];
  /** @type {Omit<PillarOption, 'rank'>} */
  const optApigeeMcp = {
    id: 'tools-apigee-mcp',
    name: 'Apigee MCP Discovery Proxy and API Hub',
    shortName: 'Apigee MCP Proxy',
    summary: 'Fronts tool servers and REST APIs behind an in-path Apigee Model Context Protocol (MCP) Discovery Proxy so backends reject direct agent calls.',
    stage: 'ga',
    available: true,
    sla: APIGEE_SLA_FULL,
    pros: [
      'Translates OpenAPI 3.0 REST APIs into governed tool server (MCP) endpoints and filters visible tools per API product (ParsePayload and tools/list).',
      'Mediates backend credentials with Apigee Google OpenID Connect (OIDC) or OAuth tokens and optionally syncs metadata via API Hub (Preview).',
    ],
    cons: [
      'Backends see Apigee proxy credentials by default; forwarding user identity for On-Behalf-Of (OBO) needs explicit token pass-through (blueprint convention).',
      'Setting cookie arguments replaces the Cookie header; HTTP server-sent event streams return 405, and API hub auto-sync is Preview.',
    ],
    sources: [
      'alt-gw-apigee-when',
      'apigee-mcp-discovery-proxy',
      'apigee-mcp-product-filter',
      'apigee-mcp-cookie-gotcha',
      'apigee-mcp-capacity-regions',
      'apigee-hub-registry-preview',
      'apigee-google-auth-target',
      'alt-gw-apigee-token-quota',
      'ha-apigee-sla',
      'c-apigee-backend-only',
      ...apigeeOboSource,
    ],
  };

  /** @type {PillarOption[]} */
  let options;
  if (inputs.toolAccess === 'apigee-proxy' && inputs.mcpServers + inputs.apis > 0) {
    options = ranked([optApigeeMcp, hasRag ? optRagGrounding : inputs.sandbox ? optSandboxEgress : optDirectSecret, optGovernedMcp]);
  } else if (hasRag && noToolConnectors && !inputs.sandbox) {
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

  const oboRagWithAclGap = inputs.ragMode === 'rag-engine' || inputs.ragMode === 'byo-vector' || inputs.ragMode === 'byo-vector-external';
  const oboToolsNote =
    inputs.authzModel === 'user-obo'
      ? inputs.ragMode === 'vertex-ai-search'
        ? ' User On-Behalf-Of (OBO) mode uses Agent Search Workforce Identity Federation data-source Access Control Lists (ACLs).'
        : oboRagWithAclGap
          ? ' User On-Behalf-Of (OBO) mode needs per-user Row-Level Security (RLS) or metadata filters to prevent cross-user leaks.'
          : !noExternalTools && apigeeInPathTools
            ? ' User On-Behalf-Of (OBO) through Apigee needs explicit caller token pass-through so backends do not see only proxy credentials.'
            : !noExternalTools
              ? ' User On-Behalf-Of (OBO) mode passes delegated user tokens to downstream tools rather than sharing one agent credential.'
              : ''
      : '';
  /** @type {SourceId[]} */
  const oboToolsSources =
    inputs.authzModel === 'user-obo'
      ? inputs.ragMode === 'vertex-ai-search'
        ? ['rag-search-acl', 'c-authz-obo-acl']
        : oboRagWithAclGap
          ? ['c-authz-obo-acl']
          : !noExternalTools && apigeeInPathTools
            ? ['c-apigee-obo-passthrough', 'apigee-google-auth-target']
            : !noExternalTools
              ? ['id-three-identities', 'c-authz-obo-acl']
              : []
      : [];

  const { verdict, override, selectedOption } = applyOverride('tools', inputs, autoVerdict, options, hasRag && noToolConnectors && !inputs.sandbox);
  const sources = verdict === 'defer'
    ? [...new Set([...selectedOption.sources, 'c-defer-no-tools', ...catalogSources, ...oboToolsSources])]
    : [...new Set([...selectedOption.sources, ...sandboxSources, ...ragSources, ...catalogSources, ...oboToolsSources])];

  const guide = {
    provides:
      'Standardizes Search and Retrieval-Augmented Generation (RAG) grounding, tool servers (MCP), peer agents, sandboxes, and Agent Registry.' +
      catalogSurfaceNote,
    whenToUse:
      'Recommended whenever grounding in enterprise documents, calling tool servers (MCP), peer agents, APIs, or executing code in sandboxes.' +
      oboToolsNote,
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
    decidedBy: ['ragMode', 'mcpServers', 'otherAgents', 'apis', 'toolAccess', 'sandbox', 'creds', 'googleData', 'host', 'region', 'allowPreview', 'authzModel'],
    sources,
  };
}

/** @param {Inputs} inputs @returns {PillarRecommendation} */
function buildEval(inputs) {
  const isAdkRuntime = inputs.host === 'runtime' && inputs.framework === 'adk';
  const autoVerdict =
    inputs.evalMode === 'manual' && inputs.siemStack === 'cloud-native' && inputs.evalStack === 'gcp-native' ? 'defer' : 'recommended';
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
  const optByoOssEval = {
    id: 'eval-byo-oss',
    name: 'Open-Source Evals (RAGAS / DeepEval / TruLens / Promptfoo)',
    shortName: 'Open-Source Evals',
    summary: 'Runs RAGAS, DeepEval, TruLens, or Promptfoo in CI/CD for Retrieval-Augmented Generation (RAG) faithfulness, context precision, and prompt regression gates.',
    stage: 'unstated',
    available: true,
    sla: 'Customer CI/CD runner SLA',
    pros: ['Portable open-source Retrieval-Augmented Generation (RAG) metrics (faithfulness, context recall) and red-teaming across any agent framework or host.'],
    cons: ['Uses customer CI/CD runners and judge-model billing; does not provide built-in Vertex AI online Cloud Trace alerting.'],
    sources: ['c-eval-oss', 'c-eval-oss-online-gap', 'c-sdlc-gates'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optHybridEval = {
    id: 'eval-hybrid-vertex-oss',
    name: 'Hybrid Evals (Vertex AI Agent Eval + RAGAS / DeepEval)',
    shortName: 'Hybrid (Vertex + RAGAS)',
    summary: 'Combines Vertex AI Agent Evaluation offline trajectories and online trace monitors with RAGAS or DeepEval Retrieval-Augmented Generation (RAG) CI/CD assertions.',
    stage: 'ga',
    available: true,
    sla: 'Cloud Trace / CI/CD SLA',
    pros: ['Covers multi-turn agent trajectories and live Cloud Monitoring alerts alongside deep Retrieval-Augmented Generation (RAG) faithfulness and context recall checks.'],
    cons: ['Operates two evaluation harnesses; ensure both Vertex AI online monitors and CI/CD open-source judges follow data residency rules.'],
    sources: ['eval-kinds', 'alt-eval-genai-client', 'eval-online-needs-trace', 'eval-alerts-source', 'c-eval-hybrid', 'c-eval-ci-gate'],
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

  const gcpPrimaryEval = isAdkRuntime ? optAdkEval : optOtlpEval;
  const gcpSecondaryEval = isAdkRuntime ? optOtlpEval : optAdkEval;
  /** @type {PillarOption[]} */
  let options;
  if (inputs.evalStack === 'byo-oss-eval') {
    options = ranked([optByoOssEval, optHybridEval, inputs.siemStack === 'byo-siem' ? optByoSiem : gcpPrimaryEval]);
  } else if (inputs.evalStack === 'hybrid-eval') {
    options = ranked([optHybridEval, gcpPrimaryEval, inputs.siemStack === 'byo-siem' ? optByoSiem : optByoOssEval]);
  } else if (inputs.siemStack === 'byo-siem') {
    options = ranked([optByoSiem, gcpPrimaryEval, optHybridEval]);
  } else if (inputs.ragMode !== 'none') {
    options = ranked([gcpPrimaryEval, optHybridEval, optByoOssEval]);
  } else {
    options = ranked([gcpPrimaryEval, gcpSecondaryEval, optByoSiem]);
  }

  const { verdict, override, selectedOption } = applyOverride('eval', inputs, autoVerdict, options);
  const onlineActive = verdict === 'recommended' && inputs.evalMode === 'online-offline' && selectedOption.id !== 'eval-byo-oss';
  const onlineSources = onlineActive
    ? /** @type {SourceId[]} */ ([
        'eval-online-what',
        'eval-online-loop',
        'eval-online-outputs',
        'eval-online-privilege',
        'eval-cmd-alert-metric',
        ...(inputs.host !== 'runtime' ? /** @type {SourceId[]} */ (['c-eval-online-non-runtime']) : []),
      ])
    : [];
  const onlineProvidesNote = onlineActive
    ? ' Online Monitors run asynchronously on a ~10-minute Cloud Trace sampling loop off the live request path, exporting scores to Cloud Monitoring.'
    : '';
  const onlineBoundaryNote = onlineActive
    ? ' Online Monitors (launch stage not stated) use project service agent (P4SA) scope, so restrict OnlineEvaluator creation to admins.' +
      (inputs.host !== 'runtime'
        ? ' Console monitor UI targets Agent Runtime while non-Runtime hosts send gen_ai.* traces via OpenTelemetry Protocol (OTLP).'
        : '')
    : '';
  const sources =
    selectedOption.id === 'eval-byo-oss'
      ? [...new Set([...selectedOption.sources, ...onlineSources])]
      : [...new Set([...selectedOption.sources, 'eval-telemetry-required', 'obs-env-not-true', 'obs-consent', ...onlineSources])];
  const guide = {
    provides:
      'Evaluates agent trajectories offline and online using Vertex AI or open-source RAGAS suites. Optionally exports logs to Security Information and Event Management (SIEM) platforms.' +
      onlineProvidesNote,
    whenToUse: 'Use offline CI/CD evaluations on every release, Retrieval-Augmented Generation (RAG) CI suites for grounded corpora, and online monitors in production.',
    whenNotToUse:
      'Evaluation needs prompt/response telemetry (EVENT_ONLY, never true) with user consent; scrub PII before long-term log or SIEM retention.' +
      onlineBoundaryNote,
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
    decidedBy: ['evalStack', 'evalMode', 'siemStack', 'ragMode', 'modelMode', 'framework', 'host', 'criticality', 'allowPreview'],
    sources,
  };
}

/**
 * Builds an accurate multi-region compensating pattern naming only services active in the plan.
 * @param {Inputs} inputs
 * @param {LowLevelContext} ctx
 * @param {PillarRecommendation} gwRec
 * @param {PillarRecommendation} guardRec
 * @param {PillarRecommendation} secretsRec
 * @param {PillarRecommendation} memRec
 * @param {PillarRecommendation} idRec
 * @param {PillarRecommendation} toolsRec
 * @returns {{ text: string, sources: SourceId[] }}
 */
function runtimeCompensatingPattern(inputs, ctx, gwRec, guardRec, secretsRec, memRec, idRec, toolsRec) {
  const gwId = gwRec.verdict === 'recommended' ? gwRec.selectedOption.id : 'defer';
  const gwManaged = gwId === 'gw-managed' || gwId === 'gw-apigee-extproc';
  const toolsId = toolsRec.verdict === 'recommended' ? toolsRec.selectedOption.id : 'defer';
  const apigeeSelected = gwId === 'gw-apigee-standalone';
  const apigeeInPlan = apigeeSelected || gwId === 'gw-apigee-extproc' || (toolsId === 'tools-apigee-mcp' && inputs.mcpServers + inputs.apis > 0);
  const guardActive = guardRec.verdict === 'recommended';
  const guardId = guardActive ? guardRec.selectedOption.id : 'defer';
  const secId = secretsRec.verdict === 'recommended' ? secretsRec.selectedOption.id : 'defer';
  const memId = memRec.verdict === 'recommended' ? memRec.selectedOption.id : 'defer';
  const idId = idRec.verdict === 'recommended' ? idRec.selectedOption.id : 'defer';
  const hasOwnKeys = inputs.encryption !== 'google-managed';
  const inUsOrEu = inputs.region.startsWith('us-') || (inputs.region.startsWith('europe-') && inputs.region !== 'europe-west2' && inputs.region !== 'europe-west6');
  const authMgrActive = secId === 'sec-auth-manager' || (idId === 'id-agent-identity' && inputs.creds === 'user' && inputs.host === 'runtime' && inputs.framework === 'adk' && inputs.secretsStack === 'gcp-native');
  const authMgrMulti = authMgrActive && inUsOrEu && !inputs.dataResidency && !(gwManaged && inputs.mcpServers > 0);
  const authPreviewRegion = ctx.regionLists.idPreviewRegions.includes(inputs.region);

  const regionalParts = ['Agent Runtime'];
  if (gwManaged) regionalParts.push('Agent Gateway');
  if (guardActive && (guardId === 'guard-gw-armor' || guardId === 'guard-gw-armor-sgp' || inputs.dataResidency || hasOwnKeys || !inUsOrEu)) {
    regionalParts.push('Model Armor');
  }
  if (authMgrActive && !authMgrMulti) regionalParts.push('Auth Manager');
  if (secId === 'sec-secret-manager-regional') regionalParts.push('Secret Manager');
  if (hasOwnKeys) regionalParts.push('Cloud Key Management Service (KMS) keys');
  if (apigeeInPlan) regionalParts.push('Apigee');

  const joinParts =
    regionalParts.length === 1
      ? regionalParts[0]
      : regionalParts.length === 2
        ? `${regionalParts[0]} and ${regionalParts[1]}`
        : `${regionalParts.slice(0, -1).join(', ')}, and ${regionalParts[regionalParts.length - 1]}`;

  const s1 = `Deploy ${joinParts} in both regions.`;
  const s2 = gwManaged
    ? 'Grant IAM to the project-wide agent principalSet and bind global IAM Unified Access Policies to both gateways.'
    : 'Grant IAM to the project-wide agent principalSet.';
  const sharedNotes = [];
  if (secId === 'sec-secret-manager-global') {
    sharedNotes.push(
      inputs.dataResidency
        ? 'Replace global Secret Manager with Regional Secret Manager in both regions for data residency.'
        : inputs.encryption === 'cmek'
          ? 'Keep Secret Manager global (auto-replicated) using a global Cloud KMS key.'
          : 'Keep Secret Manager global (auto-replicated).',
    );
  }
  if (authMgrMulti) {
    sharedNotes.push(
      authPreviewRegion
        ? 'Share Auth Manager in us or eu multi-region (Preview in this region).'
        : 'Share Auth Manager in us or eu multi-region (location list marks GA; MCP OAuth doc notes Preview).',
    );
  }
  const apigeeSlaNote =
    inputs.encryption === 'ekm'
      ? '(>=99.9% Enterprise/Plus/PAYG SLA; Cloud EKM does not qualify for >=99.99%, which requires dual, multi-region, or global Cloud KMS)'
      : inputs.encryption === 'cmek'
        ? '(>=99.9% SLA with regional KMS keys; >=99.99% requires Enterprise/Plus/PAYG with a dual, multi-region, or global Cloud KMS key)'
        : '(>=99.9% default SLA; >=99.99% requires Enterprise/Plus/PAYG with 2+ regions and dual, multi-region, or global Cloud KMS)';
  const front = apigeeInPlan
    ? `Front with Apigee across 2+ regions behind external load balancer health checks ${apigeeSlaNote}.`
    : 'Front with Apigee across 2+ regions or dual-region Cloud Run Serverless Network Endpoint Groups (NEGs) behind Global External Application Load Balancer (ALB). Configure minimum instances, service health, outlier detection, and downstream error propagation for failover.';
  const tail =
    memId === 'mem-external-spanner'
      ? ctx.stateConfigs.covered
        ? ` Pair with multi-region Firestore sessions (${ctx.stateConfigs.firestoreConfig}) and Cloud Spanner (${ctx.stateConfigs.spannerConfigs}) business state.${ctx.stateConfigs.residencyNote ? ` ${ctx.stateConfigs.residencyNote}` : ''}`
        : ' Pair with regional Firestore sessions and Cloud Spanner business state (>=99.99% regional SLA).'
      : '';

  /** @type {SourceId[]} */
  const sources = [
    'ha-vertex-sla-covered',
    'ha-rt-multiregion-endpoints',
    'c-rt-no-dr-docs',
    'c-blueprint-rpo-rto',
    'id-principalset',
    'ha-run-multiregion-purpose',
    'ha-run-multiregion-scaling',
    'ha-run-failover-health',
    'ha-run-service-health-min',
    'ha-alb-serverless-neg',
    'ha-alb-serverless-outlier',
    'c-facade-downstream-health',
  ];
  if (gwManaged) sources.push('uap-bind-gateway');
  if (apigeeInPlan) sources.push('ha-apigee-sla', 'apigee-xlb-auto-failover');
  if (hasOwnKeys) sources.push('kms-exact-same-location');
  if (hasOwnKeys && secId === 'sec-secret-manager-global' && inputs.encryption === 'cmek') sources.push('kms-secret-cmek-global');
  if (authMgrActive) sources.push('am-status-preview');
  if (authMgrMulti) sources.push('id-multiregion-ga');
  if (secId === 'sec-secret-manager-global') sources.push('kms-secret-replication');
  if (memId === 'mem-external-spanner') {
    sources.push('ha-spanner-sla', 'ha-firestore-sla', 'ses-firestore-adk', ...ctx.stateConfigs.sources);
  }
  return { text: [s1, s2, ...sharedNotes, front + tail].join(' '), sources };
}

/**
 * Computes all 10 prescriptive pillars + ResilienceProfile from inputs and Layer A context.
 * @param {Inputs} inputs
 * @param {LowLevelContext} ctx
 * @returns {{ pillarOrder: readonly PillarId[], pillars: Record<PillarId, PillarRecommendation>, resilience: ResilienceProfile }}
 */
export function recommendPillars(inputs, ctx) {
  const { profile: baseResilience, recommendation: baseResRec } = buildResilience(inputs, ctx);
  const deployRec = buildDeploy(inputs, baseResilience.multiRegionActive);
  const modelRec = buildModel(inputs, baseResilience.multiRegionActive);
  const idRec = buildIdentity(inputs, ctx);
  const secretsRec = buildSecrets(inputs, ctx);
  const gwRec = buildGateway(inputs, ctx);
  const guardRec = buildGuardrails(inputs, ctx, gwRec);
  const memRec = buildMemory(inputs, ctx, baseResilience.multiRegionActive);
  const toolsRec = buildTools(inputs, ctx, gwRec);
  const evalRec = buildEval(inputs);

  let resilience = baseResilience;
  let resRec = baseResRec;
  if (inputs.host === 'other') {
    const secOpt = secretsRec.verdict === 'recommended' ? secretsRec.selectedOption.id : 'defer';
    const hasRegionalEncrypted =
      inputs.encryption !== 'google-managed' &&
      (secOpt === 'sec-secret-manager-regional' ||
        inputs.ragMode === 'rag-engine' ||
        inputs.ragMode === 'byo-vector' ||
        (inputs.sandbox && inputs.vpcsc));
    const apigeeMeets9999 = baseResilience.multiRegionActive && inputs.encryption === 'cmek' && !hasRegionalEncrypted;
    resilience = { ...baseResilience, shortSla: apigeeMeets9999 ? 'Apigee >=99.99% SLA' : 'Apigee >=99.9% SLA' };
  }
  if (baseResilience.haMode === 'customer-engineered' && inputs.host === 'runtime') {
    const comp = runtimeCompensatingPattern(inputs, ctx, gwRec, guardRec, secretsRec, memRec, idRec, toolsRec);
    resilience = { ...resilience, compensatingPattern: comp.text, sources: comp.sources };
    resRec = {
      ...baseResRec,
      guide: { ...baseResRec.guide, sources: comp.sources },
      sources: comp.sources,
    };
  }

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
