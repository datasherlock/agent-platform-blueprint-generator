// @ts-check
/**
 * Prescriptive 8-pillar recommendation engine (SPEC-v2 sections 2 and 5.1 + Senior Principal Architect polish).
 * Layer B: maps inputs + Layer A capability matrix into ranked #1/#2/#3 options,
 * Recommended vs Defer verdicts, Why/When/When-Not guides, Blueprint RPO/RTO vs Verified SLAs,
 * Customer-engineered vs native HA/DR patterns, and inline popover recommendations (`blankBadges`).
 */
import { REGIONS, pillarOverrideKey } from './fields.js';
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
 * @property {{ gwExcluded: readonly string[], armRegions: readonly string[], govRegions: readonly string[], idPreviewRegions: readonly string[], hostRegions: readonly string[] }} regionLists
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
 * On 'auto', picks the first available option so unreachable features are never silently auto-recommended.
 * @param {PillarId} pillar
 * @param {Inputs} inputs
 * @param {'recommended'|'defer'} autoVerdict
 * @param {PillarOption[]} options
 * @returns {{ verdict: 'recommended'|'defer', override: PillarOverride, selectedOption: PillarOption }}
 */
function applyOverride(pillar, inputs, autoVerdict, options) {
  const key = pillarOverrideKey(pillar);
  const override = key ? /** @type {PillarOverride} */ (inputs[key]) : 'auto';
  const first = /** @type {PillarOption} */ (options[0]);
  const firstAvailable = options.find((opt) => opt.available) ?? first;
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
        ? 'Customer-engineered High Availability (HA) and Disaster Recovery (DR) (not out of the box)'
        : 'Single-region High Availability (HA)';

  const compensatingPattern =
    haMode !== 'customer-engineered'
      ? undefined
      : inputs.host === 'runtime'
        ? 'Deploy Agent Runtime, Agent Gateway, Model Armor, and Auth Manager in both regions. Grant IAM to the project-wide agent principalSet and bind global IAM Unified Access Policies to both gateways. Front with Apigee across 2+ regions, a multi-region Cloud Run facade behind Global External Application Load Balancer (ALB), or caller endpoint failover, plus multi-region Cloud Spanner or Firestore state.'
        : 'Deploy dual-cluster agents behind Apigee across 2+ regions or Global External Application Load Balancer (ALB), with externalized multi-region state and synchronized IAM Federation.';

  /** @type {SourceId[]} */
  const runtimeResilienceSources =
    haMode === 'customer-engineered'
      ? ['ha-vertex-sla-covered', 'ha-rt-multiregion-endpoints', 'c-rt-no-dr-docs', 'c-blueprint-rpo-rto', 'id-principalset', 'uap-bind-gateway']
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
    available: !(inputs.host === 'runtime' && inputs.cmek),
    unavailableReason: inputs.host === 'runtime' && inputs.cmek ? 'Customer-Managed Encryption Keys (CMEK) cannot be used on multi-regional Agent Runtime.' : undefined,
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
    decidedBy: ['criticality', 'multiRegion', 'host', 'region', 'cmek'],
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
        ? 'Avoid Agent Runtime alone if your compliance policy demands a published Service Level Agreement (SLA) or out-of-the-box cross-region Disaster Recovery (DR).'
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

/** @param {Inputs} inputs @param {LowLevelContext} ctx @returns {PillarRecommendation} */
function buildIdentity(inputs, ctx) {
  const isAdk = inputs.framework === 'adk';
  const idPreviewInRegion = ctx.regionLists.idPreviewRegions.includes(inputs.region);
  const agentIdGaReady = !idPreviewInRegion || inputs.allowPreview;

  /** @type {Omit<PillarOption, 'rank'>} */
  const optAgentIdAuthMgr = {
    id: 'id-agent-identity',
    name: 'Per-Agent Identity and Auth Manager',
    shortName: 'Agent Identity + Auth Mgr',
    summary: 'Per-workload Agent Identity paired with Agent Identity auth manager for outside keys and 3-legged user sign-in.',
    stage: inputs.creds === 'none' ? (idPreviewInRegion ? 'preview' : 'ga') : 'preview',
    available: inputs.host === 'runtime' && agentIdGaReady && (inputs.creds === 'none' || (isAdk && inputs.allowPreview)),
    unavailableReason:
      inputs.host !== 'runtime'
        ? `Auth Manager is documented on ${PRODUCT.runtime} only.`
        : !agentIdGaReady
          ? `Agent Identity is in Preview in ${inputs.region}, and Preview features are off.`
          : inputs.creds !== 'none' && !isAdk
            ? 'Auth Manager is documented for ADK agents (version 1.29.0 or later) only.'
            : inputs.creds !== 'none' && !inputs.allowPreview
              ? 'Auth Manager is in Preview, and Preview features are off.'
              : undefined,
    sla: 'No published SLA for Agent Identity',
    pros: ['Isolates IAM permissions per agent rather than sharing one default service account.', 'Brokers outside API keys and user consent tokens so agent code never sees raw secrets.'],
    cons: ['Auth Manager is in Preview and limited to ADK agents on Agent Runtime.'],
    sources: ['id-own-id', 'id-least-access', 'id-ga', 'am-what', 'am-adk-version'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optAgentIdSecret = {
    id: 'id-agent-identity-secret',
    name: 'Per-Agent Identity (GA) and Secret Manager (GA)',
    shortName: 'Agent Identity + Secrets',
    summary:
      'Uses generally available Agent Identity for GCP access and Agent Gateway, plus Secret Manager (99.95% Service Level Agreement (SLA)) for outside keys.',
    stage: idPreviewInRegion ? 'preview' : 'ga',
    available: inputs.host === 'runtime' && agentIdGaReady,
    unavailableReason:
      inputs.host !== 'runtime'
        ? 'Agent Identity + Secret Manager preset is tailored for Agent Runtime.'
        : !agentIdGaReady
          ? `Agent Identity is Preview in ${inputs.region}, and Preview features are off.`
          : undefined,
    sla: '99.95% Secret Manager SLA',
    pros: ['Satisfies Agent Gateway requirement for Agent Identity using GA features only.', 'Works for LangGraph, LangChain, CrewAI, and custom agents that cannot use Auth Manager.'],
    cons: ['Does not handle 3-legged OAuth user consent automatically; your app handles user tokens.'],
    sources: ['id-own-id', 'id-ga', 'gw-needs-identity', 'alt-sec-secret-manager', 'rt-cmd-opt-secret-env', 'ha-secret-sla'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optCustomSa = {
    id: 'id-custom-sa-secret',
    name: 'Dedicated Service Account and Secret Manager',
    shortName: 'Custom SA + Secrets',
    summary: 'Dedicated per-agent IAM service account (never the default Compute SA) paired with Secret Manager.',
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
    name: 'GKE Workload Identity Federation (WIF) and Secret Manager',
    shortName: 'GKE WIF + Secrets',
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
    name: 'External Workload Identity Federation (WIF) and Secret Manager',
    shortName: 'External WIF + Secrets',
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
    } else if (isAdk && (inputs.creds === 'none' || inputs.allowPreview)) {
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
  const guide = {
    provides: 'Assigns a distinct per-agent identity for least-privilege access and keeps outside API keys out of agent code.',
    whenToUse: 'Always recommended in production so one compromised agent cannot read secrets or data granted to other agents.',
    whenNotToUse:
      'Auth Manager works only for ADK (>= 1.29.0) on Agent Runtime and is Preview. Pair Agent Identity or Workload Identity Federation (WIF) with Secret Manager otherwise.',
    sources: selectedOption.sources,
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
    decidedBy: ['host', 'framework', 'creds', 'region', 'allowPreview'],
    sources: selectedOption.sources,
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
    name: 'Cross-Cloud Agent Gateway (Kubernetes)',
    shortName: 'Cross-Cloud Gateway',
    summary: 'Envoy-based outbound gateways deployed inside external Kubernetes clusters (Limited Preview).',
    stage: 'limited',
    available: inputs.host === 'other' && inputs.allowPreview,
    unavailableReason:
      inputs.host !== 'other' ? 'Cross-Cloud Agent Gateway is for Kubernetes outside Google Cloud.' : 'Cross-Cloud Agent Gateway is Limited Preview.',
    sla: 'No published SLA',
    pros: ['Brings Agent Registry and IAM Unified Access Policies to external Kubernetes clusters.'],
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
    decidedBy: ['host', 'region', 'criticality', 'mcpServers', 'otherAgents', 'apis', 'model', 'privateDest', 'allowPreview'],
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
  const deferTrigger = 'Defer until handling personal or regulated data, reading outside content, or going to production';

  const gwId = gwRec.verdict === 'recommended' ? gwRec.selectedOption.id : 'defer';
  const gwManagedActive = gwId === 'gw-managed' || gwId === 'gw-apigee-extproc';
  const apigeeActive = gwId === 'gw-apigee-standalone' || gwId === 'gw-apigee-extproc';

  /** @type {Omit<PillarOption, 'rank'>} */
  const optGwArmor = {
    id: 'guard-gw-armor',
    name: 'Model Armor on Agent Gateway (GA)',
    shortName: 'Gateway Model Armor',
    summary: 'Screens prompts, tool server (MCP) calls, and responses inline at the gateway for prompt injection and leaked data.',
    stage: 'ga',
    available: gwManagedActive && ctx.screenable.any && inArmRegions,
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
    // Region has no Model Armor endpoint: deduplicate options cleanly and promote Apigee targeting us/eu or supported region.
    options = gwManagedActive && ctx.screenable.any ? ranked([optApigeeArmor, optGwArmor, optDirectArmor]) : ranked([optApigeeArmor, optDirectArmor]);
  } else if (apigeeActive) {
    // Check apigeeActive before gwManagedActive so gw-apigee-extproc promotes Apigee Guardrails (#1 egress) and notes Gateway Model Armor for ADK ingress.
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
    decidedBy: ['sensitivity', 'untrusted', 'enableGovernance', 'actions', 'model', 'region', 'allowPreview'],
    sources: guide.sources,
  };
}

/** @param {Inputs} inputs @param {PillarRecommendation} gwRec @returns {PillarRecommendation} */
function buildTools(inputs, gwRec) {
  const noExternalTools = inputs.mcpServers === 0 && inputs.otherAgents === 0 && inputs.apis === 0;
  const autoVerdict = noExternalTools ? 'defer' : 'recommended';
  const deferTrigger = 'Defer until the agent calls tool servers (MCP), agent-to-agent (A2A) peers, or outside APIs';

  const gwId = gwRec.verdict === 'recommended' ? gwRec.selectedOption.id : 'defer';
  const gwManagedActive = gwId === 'gw-managed' || gwId === 'gw-apigee-extproc';
  const apigeeActive = gwId === 'gw-apigee-standalone' || gwId === 'gw-apigee-extproc';

  /** @type {Omit<PillarOption, 'rank'>} */
  const optGovernedMcp = {
    id: 'tools-governed-mcp',
    name: 'Governed MCP and A2A via Egress Gateway',
    shortName: 'Governed MCP / A2A',
    summary: 'Routes tool server (MCP) and agent-to-agent (A2A) calls through Agent Gateway, Agent Registry, and auth bindings.',
    stage: inputs.otherAgents > 0 ? 'preview' : 'ga',
    available: gwManagedActive,
    unavailableReason: !gwManagedActive ? 'Needs Managed Agent Gateway to govern tool traffic inline.' : undefined,
    sla: 'No published SLA for Agent Gateway',
    pros: ['Enforces IAM Unified Access Policies per tool destination and screens tool server (MCP) and agent-to-agent (A2A) payloads at the gateway.'],
    cons: ['Agent2Agent templates on Agent Runtime are Preview; streamed tool server (MCP) calls and gRPC agent-to-agent (A2A) pass unscreened.'],
    sources: ['mcp-purpose', 'reg-gateway-checks', 'reg-binding-auth', 'gw-outbound-checks', ...(inputs.otherAgents > 0 ? /** @type {SourceId[]} */ (['rt-fw-a2a-preview']) : [])],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optDirectSecret = {
    id: 'tools-direct-secret',
    name: 'Direct MCP / A2A with Secret Manager and SWP',
    shortName: 'Direct Tools + Secrets',
    summary:
      'Connects to tool servers (MCP) and agent-to-agent (A2A) peers using Secret Manager (99.95% Service Level Agreement (SLA)) or Workload Identity Federation (WIF). Bounded by Secure Web Proxy (SWP).',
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
    name: 'Apigee REST-to-MCP Translation and Token Quota',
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
  if (gwManagedActive && (inputs.mcpServers > 0 || inputs.otherAgents > 0)) {
    options = ranked([optGovernedMcp, optDirectSecret, optApigeeMcp]);
  } else if (apigeeActive && inputs.apis > 0) {
    options = ranked([optApigeeMcp, optDirectSecret, optGovernedMcp]);
  } else {
    options = ranked([optDirectSecret, optApigeeMcp, optGovernedMcp]);
  }

  const { verdict, override, selectedOption } = applyOverride('tools', inputs, autoVerdict, options);
  const sources = verdict === 'defer' ? [...new Set([...selectedOption.sources, 'c-defer-no-tools'])] : selectedOption.sources;
  const guide = {
    provides: 'Standardizes how the agent calls tool servers (MCP), agent-to-agent (A2A) peers, and outside REST APIs securely.',
    whenToUse: 'Recommended whenever the agent calls one or more tool servers (MCP), agent-to-agent (A2A) peers, or outside APIs.',
    whenNotToUse: 'Defer tool infrastructure if the agent uses only its model and built-in data; avoid Auth Manager for non-ADK frameworks.',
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
    decidedBy: ['mcpServers', 'otherAgents', 'apis', 'creds', 'googleData'],
    sources,
  };
}

/** @param {Inputs} inputs @param {LowLevelContext} ctx @param {PillarRecommendation} gwRec @returns {PillarRecommendation} */
function buildCatalog(inputs, ctx, gwRec) {
  const autoVerdict = inputs.criticality === 'tier3' && ctx.destinationCount === 0 ? 'defer' : 'recommended';
  const deferTrigger = 'Defer until adding external destinations or moving past Tier 3 prototype';
  const gwId = gwRec.verdict === 'recommended' ? gwRec.selectedOption.id : 'defer';
  const apigeeActive = gwId === 'gw-apigee-standalone' || gwId === 'gw-apigee-extproc';

  /** @type {Omit<PillarOption, 'rank'>} */
  const optAuto = {
    id: 'cat-registry-auto',
    name: 'Agent Registry (Auto-Registered Agent)',
    shortName: 'Registry (Auto)',
    summary: 'Agents deployed on Agent Runtime are listed automatically; outside tool servers (MCP) and endpoints are registered by hand.',
    stage: 'ga',
    available: inputs.host === 'runtime',
    unavailableReason: inputs.host !== 'runtime' ? 'Automatic registration without flags/labels applies to Agent Runtime only.' : undefined,
    sla: 'No published SLA',
    pros: ['Zero registration command for the agent itself; provides unified discovery for Agent Gateway rules.'],
    cons: ['Default quota is 100 agents, 100 tool servers (MCP), and 100 endpoints per project.'],
    sources: ['reg-directory', 'reg-ga', 'reg-auto-runtime', 'reg-endpoints-manual'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optManual = {
    id: 'cat-registry-manual',
    name: 'Agent Registry (Opt-in Flag or Manual Registration)',
    shortName: 'Registry (Manual)',
    summary: 'Registers Cloud Run (--functional-type), GKE (pod label), or external agent-to-agent (A2A) and tool server (MCP) services via gcloud agent-registry.',
    stage: 'ga',
    available: true,
    sla: 'No published SLA',
    pros: ['Works across Cloud Run, GKE, and external hosts so every agent and tool sits in one Google Cloud catalog.'],
    cons: ['Needs explicit deploy flags, Kubernetes labels, or gcloud registration commands.'],
    sources: ['reg-auto-optin', 'reg-manual-when', 'reg-cmd-register-a2a', 'reg-cmd-register-mcp'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optApigeeHub = {
    id: 'cat-apigee-hub',
    name: 'Apigee API Hub Synced to Agent Registry',
    shortName: 'Apigee API Hub',
    summary: 'Consolidates organization REST APIs in Apigee API Hub and syncs tool-server (MCP) wrapped APIs into Agent Registry.',
    stage: 'ga',
    available: true,
    sla: APIGEE_SLA_FULL,
    pros: ['Eliminates duplicate API inventories when enterprise teams already govern REST APIs in Apigee.'],
    cons: ['Needs Apigee API Hub setup alongside Agent Registry.'],
    sources: ['alt-cat-apigee-api-hub', 'alt-cat-apigee-hub-sync-registry', 'ha-apigee-sla'],
  };

  /** @type {PillarOption[]} */
  let options;
  if (apigeeActive && inputs.apis > 0) {
    options = ranked([optApigeeHub, inputs.host === 'runtime' ? optAuto : optManual, inputs.host === 'runtime' ? optManual : optAuto]);
  } else if (inputs.host === 'runtime') {
    options = ranked([optAuto, optApigeeHub, optManual]);
  } else {
    options = ranked([optManual, optApigeeHub, optAuto]);
  }

  const { verdict, override, selectedOption } = applyOverride('catalog', inputs, autoVerdict, options);
  const sources = verdict === 'defer' ? [...new Set([...selectedOption.sources, 'c-defer-tier3'])] : selectedOption.sources;
  const guide = {
    provides: 'Maintains a central inventory of agents, tool servers (MCP), agent-to-agent (A2A) peers, and endpoints that access policies reference.',
    whenToUse: 'Recommended for any shared or production agent, or whenever Agent Gateway access policies need named destinations.',
    whenNotToUse: 'Defer only for Tier 3 prototypes with zero external destinations; note Google remote tool servers (MCP) register in global only.',
    sources,
  };

  return {
    pillar: 'catalog',
    title: PILLAR_NAMES.catalog.title,
    verdict,
    deferTrigger: verdict === 'defer' ? deferTrigger : '',
    override,
    selectedOption,
    options,
    guide,
    decidedBy: ['host', 'mcpServers', 'otherAgents', 'apis', 'criticality'],
    sources,
  };
}

/** @param {Inputs} inputs @returns {PillarRecommendation} */
function buildObserve(inputs) {
  const isAdkRuntime = inputs.host === 'runtime' && inputs.framework === 'adk';

  /** @type {Omit<PillarOption, 'rank'>} */
  const optAdkEval = {
    id: 'obs-adk-eval',
    name: 'ADK Built-in Telemetry and Agent Evaluation',
    shortName: 'ADK OTel + Eval',
    summary: 'Default OpenTelemetry tracing on Agent Runtime paired with Agent Observability and Agent Evaluation.',
    stage: 'ga',
    available: isAdkRuntime,
    unavailableReason: !isAdkRuntime ? 'Built-in Agent Runtime ADK observability applies to ADK agents on Agent Runtime.' : undefined,
    sla: 'Cloud Trace / Cloud Logging',
    pros: ['Tracing is enabled automatically on new ADK deployments on Agent Runtime; logs correlate user and agent identity.'],
    cons: ['Evaluation needs message-content capture set to EVENT_ONLY (never true), which needs user consent.'],
    sources: ['obs-default-on-tracing', 'obs-ga', 'obs-names-both', 'eval-cmd-evaluate'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optOtlpEval = {
    id: 'obs-otlp-eval',
    name: 'OTLP Telemetry API and GenAI Evaluation Service',
    shortName: 'OTLP + client.evals',
    summary: 'In-process OpenTelemetry Protocol (OTLP) export to telemetry.googleapis.com plus Vertex AI GenAI evaluation (client.evals).',
    stage: 'ga',
    available: true,
    sla: 'Cloud Trace / Telemetry API',
    pros: ['Works for LangGraph, LangChain, CrewAI, custom code, Cloud Run, GKE, and external hosts.', 'Evaluates arbitrary model or agent outputs with adaptive rubrics via client.evals.'],
    cons: ['Needs adding OpenTelemetry library configuration and OpenTelemetry Protocol (OTLP) endpoint settings in agent code.'],
    sources: ['alt-obs-otlp-endpoint', 'alt-obs-otlp-url', 'alt-obs-frameworks-otel', 'alt-obs-langgraph-otel', 'alt-eval-genai-client'],
  };

  /** @type {Omit<PillarOption, 'rank'>} */
  const optSelfOtel = {
    id: 'obs-self-otel',
    name: 'Self-Managed OpenTelemetry Collector to Cloud Trace',
    shortName: 'OTel Collector',
    summary: 'Routes agent spans through a sidecar or cluster OpenTelemetry Collector into Cloud Trace and Cloud Logging.',
    stage: inputs.host === 'other' ? 'limited' : 'ga',
    available: inputs.host !== 'other' || inputs.allowPreview,
    unavailableReason: inputs.host === 'other' && !inputs.allowPreview ? 'Cross-cloud tracing setup is Limited Preview.' : undefined,
    sla: 'Customer-managed collector',
    pros: ['Allows centralized span batching, PII scrubbing, and multi-sink routing in Kubernetes clusters.'],
    cons: ['Adds collector deployment and maintenance overhead compared with direct OpenTelemetry Protocol (OTLP) export.'],
    sources: ['obs-needs-setup', 'obs-custom-otel', 'obs-cross-cloud-limited-preview'],
  };

  const options = isAdkRuntime ? ranked([optAdkEval, optOtlpEval, optSelfOtel]) : ranked([optOtlpEval, optSelfOtel, optAdkEval]);
  const { verdict, override, selectedOption } = applyOverride('observe', inputs, 'recommended', options);
  const guide = {
    provides: 'Captures traces, tool-call spans, correlated logs, and offline/online quality evaluations across frameworks.',
    whenToUse: 'Always recommended from day one so prompt failures, tool latency, and regressions are visible.',
    whenNotToUse:
      'Evaluation needs prompt/response telemetry (EVENT_ONLY, never true) with user consent; scrub PII before long-term log retention.',
    sources: [...new Set([...selectedOption.sources, 'eval-telemetry-required', 'obs-env-not-true', 'obs-consent'])],
  };

  return {
    pillar: 'observe',
    title: PILLAR_NAMES.observe.title,
    verdict,
    deferTrigger: '',
    override,
    selectedOption,
    options,
    guide,
    decidedBy: ['framework', 'host', 'criticality'],
    sources: guide.sources,
  };
}

/**
 * Inline recommendation badges for blank popovers (#126 & #133).
 * @param {Inputs} inputs
 * @returns {Record<string, Record<string, { tag: string, tone: 'accent'|'warn'|'muted', note?: string }>>}
 */
export function blankBadges(inputs) {
  /** @type {Record<string, Record<string, { tag: string, tone: 'accent'|'warn'|'muted', note?: string }>>} */
  const badges = { host: {}, framework: {}, region: {}, actions: {}, sensitivity: {}, cmek: {} };

  if (inputs.criticality === 'tier1') {
    badges.host = {
      cloudrun: { tag: 'Recommended · 99.95% SLA', tone: 'accent', note: 'Native multi-region failover' },
      gke: { tag: 'Recommended · 99.95% SLA', tone: 'accent', note: 'Multi-cluster HA' },
      runtime: { tag: 'No published SLA', tone: 'warn', note: 'Needs customer-engineered DR' },
    };
  } else if (inputs.callers === 'ge') {
    badges.host = {
      runtime: { tag: 'Recommended', tone: 'accent', note: 'Required for Gemini Enterprise ADK' },
      cloudrun: { tag: 'A2A Preview only', tone: 'muted', note: 'Bypasses Agent Gateway' },
      gke: { tag: 'A2A Preview only', tone: 'muted', note: 'Bypasses Agent Gateway' },
      other: { tag: 'A2A Preview only', tone: 'muted', note: 'Bypasses Agent Gateway' },
    };
  } else if (inputs.framework === 'adk') {
    badges.host = {
      runtime: { tag: 'Recommended', tone: 'accent', note: 'Turnkey ADK and Agent Gateway' },
    };
  }

  if (inputs.callers === 'ge') {
    badges.framework = {
      adk: { tag: 'Recommended', tone: 'accent', note: 'Native Gemini Enterprise on Agent Runtime' },
    };
  } else if (inputs.host === 'runtime') {
    badges.framework = {
      adk: { tag: 'Best fit on Runtime', tone: 'accent', note: 'GA Agent Identity and ingress screening' },
      llamaindex: { tag: 'Preview template', tone: 'muted', note: 'LlamaIndex template is in Preview' },
    };
  }

  const gwExcluded = new Set(['asia-east2', 'asia-northeast3', 'asia-southeast2']);
  const armRegions = new Set([
    'asia-northeast1', 'asia-northeast3', 'asia-south1', 'asia-southeast1', 'australia-southeast2',
    'northamerica-northeast2', 'us-central1', 'us-east1', 'us-east4', 'us-west1', 'southamerica-east1',
    'europe-southwest1', 'europe-west1', 'europe-west2', 'europe-west3', 'europe-west4', 'europe-west9',
  ]);
  /** @type {Record<string, { tag: string, tone: 'accent'|'warn'|'muted', note?: string }>} */
  const regionBadges = {};
  for (const r of REGIONS) {
    if (inputs.host === 'runtime' && gwExcluded.has(r)) {
      regionBadges[r] = { tag: 'Gateway excluded', tone: 'warn', note: 'Agent Gateway is not offered here' };
    } else if (!armRegions.has(r)) {
      regionBadges[r] = { tag: 'No Model Armor', tone: 'warn', note: 'Requires us/eu or supported region' };
    }
  }
  badges.region = regionBadges;

  badges.actions = {
    write: { tag: 'Pair with HITL', tone: 'warn', note: 'Use Human-in-the-Loop (HITL) approval for irreversible writes' },
  };
  badges.sensitivity = {
    regulated: { tag: 'Auto-enables VPC-SC', tone: 'accent', note: 'Couples service perimeter protection' },
  };
  if (effectiveMultiRegion(inputs) && inputs.host === 'runtime') {
    badges.cmek = {
      true: { tag: 'Single-region only on Runtime', tone: 'warn', note: 'CMEK is disallowed on multi-regional Runtime' },
    };
  }

  return badges;
}

/**
 * Computes all 8 prescriptive pillars + ResilienceProfile from inputs and Layer A context.
 * @param {Inputs} inputs
 * @param {LowLevelContext} ctx
 * @returns {{ pillarOrder: readonly PillarId[], pillars: Record<PillarId, PillarRecommendation>, resilience: ResilienceProfile }}
 */
export function recommendPillars(inputs, ctx) {
  const { profile: resilience, recommendation: resRec } = buildResilience(inputs, ctx);
  const deployRec = buildDeploy(inputs, resilience.multiRegionActive);
  const idRec = buildIdentity(inputs, ctx);
  const gwRec = buildGateway(inputs, ctx);
  const guardRec = buildGuardrails(inputs, ctx, gwRec);
  const toolsRec = buildTools(inputs, gwRec);
  const catRec = buildCatalog(inputs, ctx, gwRec);
  const obsRec = buildObserve(inputs);

  /** @type {Record<PillarId, PillarRecommendation>} */
  const pillars = {
    deploy: deployRec,
    identity: idRec,
    gateway: gwRec,
    guardrails: guardRec,
    tools: toolsRec,
    catalog: catRec,
    observe: obsRec,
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
