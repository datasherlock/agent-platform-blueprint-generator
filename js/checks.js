// @ts-check
/**
 * Checks on a v3 plan (SPEC-v3 section 6 + applicable v1/v2 platform checks).
 * Every check carries its sources; where a fix exists, the first fix removes that exact check (A15).
 */
import { PILLAR_IDS, pillarOverrideKey } from './fields.js';
import { PART_IN_SENTENCE, PART_NAMES, PRODUCT, STAGE_WORDS, capitalize, count, hostShort, nodesOf, pillarOfComponent } from './names.js';
import { REGION_LISTS, availability, fallbackRegion, requirements } from './engine.js';

/**
 * @typedef {import('./types.js').Inputs} Inputs
 * @typedef {import('./types.js').PartId} PartId
 * @typedef {import('./types.js').PillarId} PillarId
 * @typedef {import('./types.js').Plan} Plan
 * @typedef {import('./types.js').Step} Step
 * @typedef {import('./types.js').Check} Check
 * @typedef {import('./types.js').Level} Level
 * @typedef {import('./types.js').SourceId} SourceId
 * @typedef {Check['fixes'][number]} Fix
 */

/** Every check id family (the prefix before a colon). */
export const CHECK_IDS = Object.freeze([
  'cmek-multiregion-conflict',
  'model-global-residency-conflict',
  'ekm-partner-constraint',
  'residency-blocks-global-services',
  'cmek-regional-keyring-required',
  'bigquery-multiregion-not-dr',
  'registry-location-boundary',
  'armor-multiregion-tradeoff',
  'ge-app-region-compatibility',
  'missing-dependency',
  'dependency-blocked',
  'ge-needs-runtime',
  'rt-tier1-sla-gap',
  'eu-uk-ch-residency-exclusion',
  'memory-region-excluded',
  'memory-cmek-global-conflict',
  'memory-residency-ml-processing',
  'memory-auto-promoted-spanner',
  'memory-multiregion-no-dr',
  'state-pair-outside-multiregion-config',
  'eval-telemetry-prerequisite',
  'sandbox-egress-no-allowlist',
  'gateway-region-excluded',
  'armor-region-unavailable',
  'cloudrun-default-sa-risk',
  'apigee-extproc-unavailable',
  'apigee-checks-allows-direct-backend',
  'apigee-extproc-gw-conflict',
  'apigee-extproc-egress-only',
  'apigee-backend-only-isolation',
  'apigee-backend-identity-and-obo',
  'apigee-limits-and-preview-notes',
  'apigee-no-destinations',
  'direct-armor-fail-open',
  'limited-preview',
  'model-not-screened',
  'action-rule-limits',
  'door-needs-rebuild',
  'ge-a2a-only',
  'rollback-binding-trap',
  'session-data-governance',
  'multi-region-runtime-gw-mismatch',
  'non-adk-auth-fallback',
  'non-adk-guardrails-fallback',
  'gateway-preview-host',
  'no-action-rules',
  'watch-only-first',
  'shared-doors',
  'baseline-roles',
  'org-constraint',
  'destinations-to-list',
  'preview-in-plan',
  'screening-limits',
  'loses-threat-detection',
  'user-sign-in-needs-ui',
  'vault-region',
  'outside-model',
  'ge-region',
  'ge-screening',
  'perimeter',
  'own-keys',
  'hipaa-coverage',
  'residency',
  'private-interface-conflict',
  'no-token-budget',
  'production-quota-cliffs',
  'byoc-root-ca',
  'llamaindex-preview',
  'deferred-scheduling-placement',
  'model-multiregion-psc',
  'claude-entitlement-note',
  'hcv-not-documented-geap',
  'workforce-quota-vs-wif',
  'obo-needs-user-creds',
  'obo-on-scheduled-job',
  'cloudrun-mcp-auth-note',
  'rag-engine-no-residency-error',
  'rag-engine-unsupported-region',
  'rag-engine-preview-blocked',
  'rag-engine-region-allowlist',
  'obo-vector-acl-gap',
  'rag-acl-confused-deputy',
  'google-search-no-private-data',
  'google-search-untrusted-web',
  'ext-vector-residency',
  'ext-vector-vpcsc',
  'ext-vector-hipaa',
  'ext-vector-secrets',
  'external-llm-cross-boundary',
  'oss-eval-online-gap',
  'oss-eval-judge-boundary',
  'rag-eval-pairing-tip',
  'online-eval-p4sa-rbac',
  'hitl-on-read-only',
  'governance-opt-in-blocked',
  'private-vpc-egress',
  'unavailable-override',
]);

/** @type {Record<Level, number>} */
const LEVEL_ORDER = { error: 0, warn: 1, info: 2 };

const plain = (/** @type {PartId} */ part) => PART_NAMES[part].plain;
const lower = (/** @type {PartId} */ part) => PART_NAMES[part].plain.toLowerCase();

/** @param {PartId} part @returns {PillarId} */
function pillarForPart(part) {
  const comp = nodesOf(part)[0];
  return comp ? pillarOfComponent(comp) : 'gateway';
}

/** @param {PartId} part @returns {Partial<Inputs>} */
function resetPillarFor(part) {
  const key = pillarOverrideKey(pillarForPart(part));
  return key ? /** @type {Partial<Inputs>} */ ({ [key]: 'auto' }) : {};
}

/**
 * @param {Plan} plan
 * @param {Step[]} _steps
 * @returns {Check[]}
 */
export function buildChecks(plan, _steps) {
  const { inputs, decisions, pillars, screenable } = plan;
  const d = decisions;
  const n = plan.destinationCount;
  const host = hostShort(inputs.host);
  const onRuntime = inputs.host === 'runtime';
  const sensitive = inputs.sensitivity === 'personal' || inputs.sensitivity === 'regulated';
  const exposed = sensitive || inputs.untrusted;
  const aDoor = d.gatewayIn.included || d.gatewayOut.included;
  const hasOwnKeys = inputs.encryption !== 'google-managed';

  const gwExcluded = REGION_LISTS.find((r) => r.rule === 'A-REG-GW')?.regions ?? [];
  const idPreviewRegions = REGION_LISTS.find((r) => r.rule === 'A-REG-ID')?.regions ?? [];
  const armRegions = REGION_LISTS.find((r) => r.rule === 'A-REG-ARM')?.regions ?? [];
  const govRegions = REGION_LISTS.find((r) => r.rule === 'A-REG-GOV')?.regions ?? [];
  const memExcluded = REGION_LISTS.find((r) => r.rule === 'A-REG-MEM')?.regions ?? [];
  const ragUnsupported = REGION_LISTS.find((r) => r.rule === 'A-REG-RAG')?.regions ?? [];

  const gwVerdict = pillars.gateway.verdict;
  const gwOpt = gwVerdict === 'recommended' ? pillars.gateway.selectedOption.id : 'defer';
  const guardVerdict = pillars.guardrails.verdict;
  const guardOpt = guardVerdict === 'recommended' ? pillars.guardrails.selectedOption.id : 'defer';

  /** @type {Check[]} */
  const checks = [];

  /**
   * @param {Level} level
   * @param {string} id
   * @param {string} title
   * @param {string} text
   * @param {SourceId[]} sources
   * @param {PartId | undefined} part
   * @param {PillarId | undefined} pillar
   * @param {(Fix | null)[]} [fixes]
   */
  const add = (level, id, title, text, sources, part, pillar, fixes = []) => {
    /** @type {Check} */
    const check = { id, level, title, text, sources, fixes: /** @type {Fix[]} */ (fixes.filter(Boolean)) };
    if (part) check.part = part;
    if (pillar) check.pillar = pillar;
    checks.push(check);
  };

  // ---- v3 Errors ------------------------------------------------------------------------------------------

  if (hasOwnKeys && onRuntime && plan.multiRegionActive) {
      add(
        'warn',
        'cmek-multiregion-conflict',
        'Multi-regional Agent Runtime endpoints disallow CMEK and EKM',
        'Customer-Managed Encryption Keys (CMEK) and External Key Manager (EKM) keys are unsupported on native multi-regional Agent Runtime endpoints. Deploy paired single-region Runtime instances each bound to its own regional Cloud Key Management Service (KMS) or EKM key.',
        ['cmek-no-multiregion-runtime', 'ses-cmek-deployed-single-region', 'mem-region-encryption-fixed'],
        undefined,
        'resilience',
        [
          { label: 'Use single region for encryption keys', patch: { multiRegion: 'single' } },
          { label: 'Move to Cloud Run', patch: { host: 'cloudrun' } },
          { label: 'Use Google-managed encryption', patch: { encryption: 'google-managed' } },
        ],
      );
  }

  if (inputs.modelMode === 'gemini-global' && (inputs.dataResidency || inputs.vpcsc || inputs.sensitivity === 'regulated')) {
    add(
      'error',
      'model-global-residency-conflict',
      'Gemini Global Endpoint violates data residency and perimeter guarantees',
      'Requests sent to the global endpoint may run in any Google Cloud location worldwide with no data residency guarantees.',
      ['mod-global-availability', 'mod-global-no-residency'],
      undefined,
      'model',
      [{ label: 'Switch to Gemini Regional endpoint', patch: { modelMode: 'gemini-payg' } }],
    );
  }

  if (inputs.encryption === 'ekm' && inputs.secretsStack === 'hashicorp-vault') {
    add(
      'error',
      'ekm-partner-constraint:hcv',
      'HashiCorp Vault is not a supported Cloud EKM partner',
      'Supported Cloud External Key Manager (EKM) partners are Fortanix, Futurex, and Thales only. HashiCorp Vault cannot act as Cloud EKM.',
      ['kms-ekm-partners', 'c-byo-hcv'],
      undefined,
      'secrets',
      [{ label: 'Use GCP Native secrets', patch: { secretsStack: 'gcp-native' } }],
    );
  }

  if (inputs.dataResidency) {
    const secOptId = pillars.secrets.verdict === 'recommended' ? pillars.secrets.selectedOption.id : 'defer';
    const globalSecretHit = secOptId === 'sec-secret-manager-global';
    const ragSearchNoJurisdiction = pillars.tools.verdict === 'recommended' && inputs.ragMode === 'vertex-ai-search' && !plan.multiRegionJurisdiction;
    const globalLogHit = pillars.eval.verdict === 'recommended' && plan.scopes['cloud-trace-log'].kind === 'global';
    const govMlHit = d.governance.included;
    const otherResHit = ragSearchNoJurisdiction || govMlHit || globalLogHit;
    if (globalSecretHit) {
      add(
        'error',
        otherResHit ? 'residency-blocks-global-services:secrets' : 'residency-blocks-global-services',
        'Data residency conflicts with global Secret Manager replication',
        'Global Secret Manager replicates secret payloads without regional restriction.',
        ['kms-secret-replication'],
        undefined,
        'secrets',
        [{ label: 'Use Regional Secret Manager', patch: { ov_secrets: 'auto' } }],
      );
    }
    if (otherResHit) {
      /** @type {string[]} */
      const resNotes = [];
      /** @type {SourceId[]} */
      const resSources = [];
      if (ragSearchNoJurisdiction) {
        resNotes.push('Agent Search supports global, us, or eu locations only and cannot enforce residency outside US/EU.');
        resSources.push('rag-search-locations');
      }
      if (govMlHit) {
        resNotes.push('Semantic governance evaluates model policy calls within the parent us/eu multi-region.');
        resSources.push('gov-ml-processing');
      }
      if (globalLogHit) {
        resNotes.push('Default global Cloud Logging buckets violate strict residency unless replaced with regional log buckets.');
        resSources.push('log-global-no-resiliency');
      }
      add(
        'warn',
        'residency-blocks-global-services',
        'Data residency constrains multi-region services and global logging',
        resNotes.join(' '),
        [...new Set(resSources)],
        undefined,
        'eval',
      );
    }
  }

  const secOptId = pillars.secrets.verdict === 'recommended' ? pillars.secrets.selectedOption.id : 'defer';
  if (hasOwnKeys && plan.multiRegionActive && plan.scopes['kms-ekm'].needsStandbyCopy) {
    const globalSecCmek = inputs.encryption === 'cmek' && secOptId === 'sec-secret-manager-global';
    add(
      'warn',
      'cmek-regional-keyring-required',
      'Customer-managed encryption keys must match both deployment regions',
      globalSecCmek
        ? `Create regional Cloud Key Management Service (KMS) keyrings in ${inputs.region} and ${plan.secondaryRegion ?? 'your standby region'} for regional resources. Use a global Cloud KMS key for Global Secret Manager replication.`
        : `Create matching Cloud Key Management Service (KMS) or External Key Manager (EKM) keyrings in ${inputs.region} and ${plan.secondaryRegion ?? 'your standby region'} for regional encrypted resources.`,
      globalSecCmek ? ['kms-secret-cmek-global', 'kms-exact-same-location', 'rt-cmek-single-region', 'kms-sla'] : ['kms-exact-same-location', 'rt-cmek-single-region', 'kms-sla'],
      undefined,
      'secrets',
      [{ label: 'Use Google-managed encryption', patch: { encryption: 'google-managed' } }],
    );
  }

  if (plan.multiRegionActive && inputs.googleData && plan.scopes['dest:data'].kind === 'multi-region') {
    add(
      'warn',
      'bigquery-multiregion-not-dr',
      'BigQuery multi-region does not replicate across regions for failover',
      'Selecting BigQuery US or EU multi-region adds zero cross-region redundancy or outage availability. Replicate datasets explicitly, unlike Cloud Storage dual/multi-region (Recovery Time Objective (RTO) = 0).',
      ['bq-multiregion-no-ha', 'gcs-multiregion-rto0'],
      undefined,
      'resilience',
    );
  }

  if (plan.multiRegionActive && d.gatewayOut.included && (inputs.mcpServers > 0 || inputs.authzModel === 'user-obo')) {
    add(
      'warn',
      'registry-location-boundary',
      'Agent Registry scopes do not aggregate single-region tools across regions',
      'Agent Registry multi-region and global queries skip single-region servers, and Google remote tool servers (MCP) register in global only. Register custom servers and auth providers in both gateway regions.',
      ['reg-no-cross-scope-aggregation', 'reg-google-mcp-global-only', 'reg-iap-same-location', 'am-same-region'],
      'registry',
      'tools',
    );
  }

  if (plan.multiRegionActive && plan.scopes['model-armor'].kind === 'multi-region' && guardVerdict === 'recommended') {
    add(
      'info',
      'armor-multiregion-tradeoff',
      'Standalone Model Armor can share one US or EU multi-region template',
      'Detached from Agent Gateway and regional keys, Model Armor shares one us or eu multi-region template across regions (no published Service Level Agreement (SLA)).',
      ['ha-ma-multiregions', 'arm-no-global-ops', 'ha-vertex-sla-covered'],
      'armor',
      'guardrails',
    );
  }

  if (inputs.callers === 'ge' && onRuntime && plan.multiRegionActive) {
    const sec = plan.secondaryRegion ?? '';
    const geCrossed = (inputs.region.startsWith('us-') && !sec.startsWith('us-')) || (inputs.region.startsWith('europe-') && !sec.startsWith('europe-'));
    if (geCrossed || !plan.multiRegionJurisdiction) {
      const targetRegion = inputs.region.startsWith('europe-') ? 'europe-west4' : 'us-central1';
      add(
        geCrossed || (inputs.region.startsWith('europe-') && inputs.dataResidency) ? 'error' : 'warn',
        'ge-app-region-compatibility',
        'Gemini Enterprise regional apps require matching primary and standby Runtime regions',
        `Regional us and eu Gemini Enterprise apps match us- and europe- Agent Runtime regions only; ${inputs.region} needs a global Gemini Enterprise app.`,
        ['ge-location-match', 'mod-multiregion-residency'],
        undefined,
        'deploy',
        [{ label: `Move to ${targetRegion}`, patch: { region: targetRegion } }],
      );
    }
  }

  // ---- Low-level dependency errors (when user overrides a pillar into an incompatible pair) ---------------

  for (const a of /** @type {PartId[]} */ (Object.keys(d))) {
    if (!d[a].included) continue;
    for (const req of requirements(a, inputs, screenable)) {
      const b = req.needs;
      if (d[b].included) continue;
      if (d[b].availability.blocked) {
        const fixes = /** @type {Fix[]} */ ([]);
        if (d[b].availability.blocked === 'gaOnly') fixes.push({ label: 'Allow Preview features', patch: { allowPreview: true } });
        else if (d[b].availability.blocked === 'region') {
          const to = fallbackRegion(b, inputs);
          fixes.push({ label: `Move to ${to}`, patch: { region: to } });
        }
        const resetA = resetPillarFor(a);
        if (Object.keys(resetA).length) fixes.push({ label: `Use recommended ${PILLAR_SHORT_LABEL[pillarForPart(a)]}`, patch: resetA });
        add(
          'error',
          `dependency-blocked:${a}:${b}`,
          `${plain(a)} needs ${lower(b)}, which is not available here`,
          `${req.text} ${d[b].availability.text}`,
          [...req.sources, ...d[b].availability.sources],
          a,
          pillarForPart(a),
          fixes,
        );
      } else {
        const fixes = /** @type {Fix[]} */ ([]);
        const bKey = pillarOverrideKey(pillarForPart(b));
        const aKey = pillarOverrideKey(pillarForPart(a));
        const bAutoWorks = bKey && inputs[bKey] !== 'auto' && (onRuntime || b !== 'identity');
        if (bAutoWorks) {
          fixes.push({ label: `Include ${lower(b)}`, patch: { [bKey]: 'auto' } });
        }
        if (aKey && inputs[aKey] !== 'auto') {
          fixes.push({ label: `Use recommended ${PILLAR_SHORT_LABEL[pillarForPart(a)]}`, patch: { [aKey]: 'auto' } });
        } else if (!bAutoWorks && b === 'identity' && bKey) {
          fixes.push({ label: `Include ${lower(b)}`, patch: onRuntime ? { [bKey]: 'auto' } : { host: 'runtime', [bKey]: 'auto' } });
        }
        add('error', `missing-dependency:${a}:${b}`, `${plain(a)} cannot work without ${lower(b)}`, req.text, req.sources, a, pillarForPart(a), fixes);
      }
    }
  }

  if (inputs.callers === 'ge' && inputs.framework === 'adk' && !onRuntime) {
    add(
      'error',
      'ge-needs-runtime',
      `${PRODUCT.ge} takes ${PRODUCT.adk} agents only from ${PRODUCT.runtime}`,
      `From other hosts an agent can be added only as an agent-to-agent (${PRODUCT.a2a}) agent, in Preview, and those calls bypass the gateways.`,
      ['ge-adk-must-stay-on-runtime', 'ge-a2a-any-host', 'ge-a2a-no-gateway'],
      undefined,
      'deploy',
      [{ label: `Run on ${PRODUCT.runtime}`, patch: { host: 'runtime' } }],
    );
  }

  // ---- v3 Warnings ----------------------------------------------------------------------------------------

  if (inputs.criticality === 'tier1' && onRuntime) {
    add(
      'warn',
      'rt-tier1-sla-gap',
      'Agent Runtime has no published SLA or documented cross-region DR',
      'Neither Agent Runtime nor Agent Gateway lists a published Service Level Agreement (SLA) or automated cross-region Disaster Recovery (DR). Pair dual single-region deployments behind Apigee or Global Load Balancing.',
      ['ha-vertex-sla-covered', 'c-rt-no-dr-docs', 'gw-same-region'],
      undefined,
      'resilience',
      [{ label: 'Move to Cloud Run (99.95% uptime)', patch: { host: 'cloudrun' } }],
    );
  }

  if (
    ['europe-west2', 'europe-west6'].includes(inputs.region) &&
    (inputs.dataResidency || inputs.modelMode === 'gemini-pt' || (onRuntime && plan.multiRegionActive))
  ) {
    add(
      'warn',
      'eu-uk-ch-residency-exclusion',
      'The EU multi-region excludes the United Kingdom and Switzerland',
      'Jurisdictional eu multi-region processing keeps workloads inside EU member states, excluding europe-west2 (London) and europe-west6 (Zurich).',
      ['mod-multiregion-residency'],
      undefined,
      'model',
      [{ label: 'Move to europe-west4 (EU)', patch: { region: 'europe-west4' } }],
    );
  }

  if (inputs.encryption === 'ekm') {
    add(
      'warn',
      'ekm-partner-constraint',
      'Cloud EKM supports listed services and specific partners only',
      'Cloud External Key Manager (EKM) works with Fortanix, Futurex, or Thales across explicitly listed services; Agent Gateway and Cloud Armor stay Google-managed.',
      ['kms-ekm-partners', 'kms-ekm-services'],
      undefined,
      'secrets',
    );
  }

  if (inputs.memoryMode === 'memory-bank' && memExcluded.includes(inputs.region)) {
    const to = inputs.region === 'asia-southeast2' || inputs.region === 'australia-southeast2' ? 'asia-southeast1' : 'northamerica-northeast1';
    add(
      'warn',
      'memory-region-excluded',
      `Memory Bank is not available in ${inputs.region}`,
      'Memory Bank excludes asia-southeast2, australia-southeast2, and northamerica-northeast2; move to a supported single region or us/eu multi-region.',
      ['loc-memory-excluded', 'mem-multiregion-pair'],
      undefined,
      'memory',
      [{ label: `Move to ${to}`, patch: { region: to } }],
    );
  }

  const memOpt = pillars.memory.verdict === 'recommended' ? pillars.memory.selectedOption.id : 'defer';
  const inUsOrEu = inputs.region.startsWith('us-') || (inputs.region.startsWith('europe-') && !['europe-west2', 'europe-west6'].includes(inputs.region));
  if ((memOpt === 'mem-sessions' || memOpt === 'mem-memory-bank') && !onRuntime && hasOwnKeys && plan.multiRegionActive && !inUsOrEu) {
    add(
      'warn',
      'memory-cmek-global-conflict',
      'Standalone Sessions and Memory Bank disallow CMEK on global',
      'Customer-Managed Encryption Keys (CMEK) work in single regions or us/eu multi-regions, never on the global endpoint, and keys are fixed at creation.',
      ['cmek-no-global', 'ses-cmek-no-global', 'mem-cmek-no-global', 'mem-region-encryption-fixed'],
      undefined,
      'memory',
    );
  }

  if (memOpt === 'mem-memory-bank' && inputs.dataResidency && !inUsOrEu) {
    add(
      'warn',
      'memory-residency-ml-processing',
      'Memory Bank generation can fall back to global Gemini outside US/EU',
      'Memories are stored in your chosen location, but outside us and eu default memory generation runs on global Gemini endpoints.',
      ['mem-ml-processing-global', 'mem-gen-endpoint-global'],
      undefined,
      'memory',
      [
        { label: 'Use regional Sessions only', patch: { memoryMode: 'sessions', ov_memory: 'auto' } },
        { label: 'Use Cloud Spanner / Firestore', patch: { memoryMode: 'external-dr', ov_memory: 'auto' } },
      ],
    );
  }

  if (plan.multiRegionActive && (inputs.memoryMode === 'sessions' || inputs.memoryMode === 'memory-bank') && memOpt === 'mem-external-spanner') {
    const spannerMr = plan.scopes['spanner-dr'].kind === 'multi-region';
    const durableScopeWords = spannerMr ? 'multi-region' : 'regional Cloud Spanner / Firestore';
    add(
      'info',
      'memory-auto-promoted-spanner',
      spannerMr
        ? 'Managed state auto-promoted to external multi-region Spanner'
        : 'Managed state auto-promoted to external Cloud Spanner / Firestore',
      `Agent Platform Sessions has no published Service Level Agreement (SLA) or cross-region Disaster Recovery (DR). Cloud Spanner or Firestore provides ${durableScopeWords} failover.`,
      ['ha-spanner-sla', 'ha-firestore-sla', 'c-rt-no-dr-docs'],
      undefined,
      'memory',
    );
  }

  if (
    plan.multiRegionActive &&
    (memOpt === 'mem-sessions' || (memOpt === 'mem-memory-bank' && plan.scopes['memory-bank'].needsStandbyCopy))
  ) {
    add(
      'warn',
      'memory-multiregion-no-dr',
      'Multi-region plan uses managed state with no published DR failover',
      `${memOpt === 'mem-sessions' ? 'Agent Platform Sessions' : 'Single-region Memory Bank'} has no published Service Level Agreement (SLA) or documented cross-region Disaster Recovery (DR) replication APIs. Switch to Cloud Spanner or Firestore for multi-region failover.`,
      ['ha-rt-multiregion-endpoints', 'c-rt-no-dr-docs', 'ha-spanner-sla'],
      undefined,
      'memory',
      [{ label: 'Use Cloud Spanner / Firestore', patch: { memoryMode: 'external-dr', ov_memory: 'auto' } }],
    );
  }

  if (
    inputs.dataResidency &&
    plan.multiRegionActive &&
    memOpt === 'mem-external-spanner' &&
    plan.scopes['spanner-dr'].kind !== 'multi-region'
  ) {
    const hubPatch = inputs.region.startsWith('europe-')
      ? [{ label: 'Switch region to europe-west4', patch: { region: 'europe-west4' } }]
      : inputs.region.startsWith('us-')
        ? [{ label: 'Switch region to us-central1', patch: { region: 'us-central1' } }]
        : undefined;
    add(
      'warn',
      'state-pair-outside-multiregion-config',
      'State pair is outside in-jurisdiction multi-region Firestore and Spanner configs',
      `No verified in-jurisdiction multi-region Firestore or Cloud Spanner config covers ${inputs.region}. Plan uses paired regional instances (>=99.99% Service Level Agreement (SLA)) with application failover.`,
      ['ha-firestore-eur3', 'ha-spanner-eur3', 'ha-spanner-eur5', 'ha-spanner-eur6', 'ha-firestore-nam5', 'ha-spanner-nam3', 'ha-spanner-sla', 'ha-firestore-sla'],
      undefined,
      'memory',
      hubPatch,
    );
  }

  if (inputs.evalMode !== 'manual' && pillars.eval.verdict === 'recommended' && pillars.eval.selectedOption.id !== 'eval-byo-oss') {
    const adkText =
      inputs.framework === 'adk'
        ? 'ADK agents require OTEL_SEMCONV_STABILITY_OPT_IN and OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT set to EVENT_ONLY (never true) with user consent.'
        : 'Non-ADK evaluations require OpenTelemetry Protocol (OTLP) export to telemetry.googleapis.com with EVENT_ONLY prompt capture and user consent, even alongside external Security Information and Event Management (SIEM).';
    add(
      'warn',
      'eval-telemetry-prerequisite',
      'Evaluations require OpenTelemetry trace and prompt-capture settings',
      adkText,
      ['eval-telemetry-required', 'eval-adk-env', 'alt-obs-otlp-endpoint', 'obs-env-not-true', 'obs-consent'],
      'telemetry',
      'eval',
    );
  }

  if (inputs.sandbox) {
    add(
      'warn',
      'sandbox-egress-no-allowlist',
      'Agent Sandbox has no inherited identity or native domain allowlist',
      'Sandboxes run in a Google-managed project without your agent identity. Restricting outbound domains needs a Private Service Connect interface plus Cloud Network Address Translation (NAT) or firewall. Audit logs record sandbox startup calls, not internal container processes.',
      ['sb-no-inherited-identity', 'sb-internet-needs-nat', 'sb-egress-via-psc', 'sb-no-inside-audit'],
      undefined,
      'tools',
    );
  }

  if (onRuntime && gwExcluded.includes(inputs.region)) {
    const to = fallbackRegion('gatewayOut', inputs);
    add(
      'warn',
      'gateway-region-excluded',
      `Agent Gateway is not offered in ${inputs.region}`,
      `Agent Gateway is excluded in ${inputs.region}, so Apigee or a direct boundary is promoted instead.`,
      ['loc-gateway-excluded'],
      'gatewayOut',
      'gateway',
      [{ label: `Move to ${to}`, patch: { region: to } }],
    );
  }

  if (!armRegions.includes(inputs.region) && (guardVerdict === 'recommended' || exposed)) {
    const to = fallbackRegion('armor', inputs);
    const apigeeArmor = guardOpt === 'guard-apigee-armor';
    add(
      'warn',
      'armor-region-unavailable',
      `Model Armor is not offered in ${inputs.region}`,
      `Both gateway and direct Model Armor endpoints are unavailable in ${inputs.region}.${apigeeArmor ? (inputs.dataResidency ? ' Single-region data residency also blocks Apigee cross-region Model Armor routing.' : ' Apigee routes Model Armor screening to a supported region or us/eu multi-region.') : ''}`,
      ['arm-regions', 'arm-same-region', ...(apigeeArmor ? /** @type {SourceId[]} */ (['ha-ma-multiregions']) : [])],
      'armor',
      'guardrails',
      [{ label: `Move to ${to}`, patch: { region: to } }],
    );
  }

  if (inputs.host === 'cloudrun') {
    add(
      'warn',
      'cloudrun-default-sa-risk',
      'Avoid the default Compute Engine service account on Cloud Run',
      'Create a dedicated per-agent service identity so Cloud Run permissions are not shared across services.',
      ['alt-id-run-avoid-default-sa', 'alt-id-run-service-identity'],
      undefined,
      'identity',
    );
  }

  if (gwOpt === 'gw-apigee-extproc') {
    add(
      'warn',
      'apigee-extproc-egress-only',
      'Apigee extension processor covers egress in one region only',
      'Apigee extension processor integration works only on Agent-to-Anywhere (egress) in the same region, not Client-to-Agent ingress.',
      ['alt-gw-apigee-extproc'],
      'gatewayOut',
      'gateway',
    );
  }

  if (
    inputs.toolAccess === 'apigee-checks' &&
    (!onRuntime || gwExcluded.includes(inputs.region) || (idPreviewRegions.includes(inputs.region) && !inputs.allowPreview))
  ) {
    /** @type {Fix[]} */
    const extFixes = [{ label: 'Route through Apigee API gateway instead', patch: { toolAccess: 'apigee-proxy' } }];
    if (!onRuntime) extFixes.push({ label: 'Switch to Agent Runtime', patch: { host: 'runtime' } });
    if (onRuntime && !gwExcluded.includes(inputs.region) && idPreviewRegions.includes(inputs.region) && !inputs.allowPreview) {
      extFixes.push({ label: 'Allow Preview features', patch: { allowPreview: true } });
    }
    if (onRuntime && gwExcluded.includes(inputs.region)) {
      const to = fallbackRegion('gatewayOut', inputs);
      extFixes.push({ label: `Move to ${to}`, patch: { region: to } });
    }
    add(
      'error',
      'apigee-extproc-unavailable',
      'Apigee Extension Processor requires Managed Agent Gateway on Agent Runtime',
      'Apigee Extension Processor attaches only to Google-managed Agent Gateway egress in GA or Preview-enabled Agent Runtime regions. Route via an in-path Apigee proxy, Agent Runtime, or an available region.',
      ['alt-gw-apigee-extproc', 'apigee-extproc-no-forward', 'loc-gateway-excluded', 'id-regions'],
      'gatewayOut',
      'gateway',
      extFixes,
    );
  }

  if (plan.apigeeExtProc && inputs.toolAccess === 'apigee-checks' && inputs.mcpServers + inputs.apis > 0) {
    add(
      'warn',
      'apigee-checks-allows-direct-backend',
      'Apigee policy checks inspect out-of-band without blocking direct backend callers',
      'Apigee Extension Processor evaluates verdicts out-of-band without forwarding traffic or translating REST to tool servers (MCP). Agent Gateway calls backends directly unless you route via an Apigee proxy.',
      ['apigee-extproc-no-forward', 'apigee-extproc-policies-supported', 'alt-gw-apigee-extproc'],
      'gatewayOut',
      'gateway',
      [{ label: 'Switch to via Apigee API gateway', patch: { toolAccess: 'apigee-proxy' } }],
    );
  }

  if (inputs.toolAccess === 'apigee-proxy' && gwOpt === 'gw-apigee-extproc') {
    add(
      'warn',
      'apigee-extproc-gw-conflict',
      'Extension processor gateway does not front backends in-path',
      'Gateway + Apigee Extension Processor is out-of-band with no target and provides no Model Context Protocol (MCP) Discovery Proxy. Reset Gateway to Automatic for in-path Apigee fronting.',
      ['apigee-extproc-no-forward', 'apigee-mcp-discovery-proxy', 'alt-gw-apigee-extproc'],
      'gatewayOut',
      'gateway',
      [{ label: 'Use automatic gateway (#1)', patch: { ov_gateway: 'auto' } }],
    );
  }

  if (plan.apigeeInPath && inputs.mcpServers + inputs.apis > 0) {
    add(
      'info',
      'apigee-backend-only-isolation',
      'Enforce Apigee-only backend access and scope egress allowlists',
      'Blueprint convention (not in Google Cloud docs): restrict backend VPC firewalls, Cloud Run IAM, or client certificates to Apigee callers only. Scope egress allowlists solely to the Apigee proxy host.',
      ['c-apigee-backend-only', 'gw-egress-default-deny', 'apigee-google-auth-target'],
      undefined,
      'tools',
    );

    const isObo = inputs.authzModel === 'user-obo';
    add(
      isObo ? 'warn' : 'info',
      'apigee-backend-identity-and-obo',
      isObo
        ? 'Apigee terminates caller identity unless On-Behalf-Of tokens pass through'
        : 'Backends see Apigee proxy identity by default',
      isObo
        ? 'Apigee authenticates Google Cloud backends using its proxy service account by default. Propagate caller OpenID Connect (OIDC) assertions for per-user On-Behalf-Of (OBO) access (blueprint convention), and avoid cookie arguments replacing headers.'
        : 'Apigee backend connection settings (TargetEndpoint) send proxy service account OpenID Connect (OIDC) or OAuth tokens rather than the agent identity. Mediated backends enforce authorization against Apigee credentials.',
      isObo
        ? ['apigee-google-auth-target', 'apigee-mcp-cookie-gotcha', 'c-apigee-obo-passthrough']
        : ['apigee-google-auth-target', 'apigee-mcp-discovery-proxy'],
      undefined,
      'tools',
    );
  }

  const apigeePreviewSyncGap = plan.apigeeInPath && d.registry.included && !inputs.allowPreview;
  const apigeeSw1Capacity = plan.apigeeInPath && inputs.region === 'europe-southwest1' && inputs.mcpServers + inputs.apis > 0;
  const apigeeVpcscLimit = plan.apigeeInPath && inputs.vpcsc;
  if (apigeePreviewSyncGap || apigeeSw1Capacity || apigeeVpcscLimit || plan.apigeeExtProc) {
    /** @type {string[]} */
    const limitNotes = [];
    /** @type {SourceId[]} */
    const limitSources = [];
    if (apigeePreviewSyncGap) {
      limitNotes.push('Apigee API hub auto-sync to Agent Registry is Preview, so register the Apigee proxy in Agent Registry manually.');
      limitSources.push('apigee-hub-registry-preview', 'reg-directory');
    }
    if (apigeeSw1Capacity) {
      limitNotes.push('Apigee tool proxy infrastructure may face capacity limits in europe-southwest1.');
      limitSources.push('apigee-mcp-capacity-regions');
    }
    if (apigeeVpcscLimit) {
      limitNotes.push('Apigee API hub insights are unavailable under VPC Service Controls, and GET calls return a 405 error because Server-Sent Events (SSE) streams are unsupported.');
      limitSources.push('apigee-mcp-capacity-regions');
    }
    if (plan.apigeeExtProc) {
      limitNotes.push('Egress gateways allow at most four authorization policies, and Model Armor runs in one layer only.');
      limitSources.push('gw-egress-max-4-policies', 'arm-one-layer');
    }
    const limitLevel = apigeePreviewSyncGap || apigeeSw1Capacity ? 'warn' : 'info';
    const limitFixes =
      apigeePreviewSyncGap && inputs.toolAccess === 'apigee-proxy' && inputs.ov_gateway === 'auto' && inputs.ov_tools === 'auto' && !apigeeSw1Capacity && !apigeeVpcscLimit && !plan.apigeeExtProc
        ? [{ label: 'Allow Preview features', patch: { allowPreview: true } }]
        : [];
    add(
      limitLevel,
      'apigee-limits-and-preview-notes',
      'Apigee integration limits and Preview sync scope',
      limitNotes.join(' '),
      [...new Set(limitSources)],
      undefined,
      plan.apigeeExtProc ? 'gateway' : 'tools',
      limitFixes,
    );
  }

  if (inputs.toolAccess !== 'direct' && inputs.mcpServers + inputs.apis === 0) {
    add(
      'warn',
      'apigee-no-destinations',
      'Apigee tool access set with zero tool servers or APIs',
      'Apigee tool fronting or policy checks were selected while both tool servers (MCP) and outside REST APIs are zero.',
      ['alt-gw-apigee-when', 'apigee-mcp-discovery-proxy'],
      undefined,
      'tools',
      [
        { label: 'Add 1 outside REST API', patch: { apis: 1 } },
        { label: 'Reset to direct via egress gateway', patch: { toolAccess: 'direct' } },
      ],
    );
  }

  if (guardOpt === 'guard-direct-armor' && inputs.modelMode !== 'external-llm') {
    add(
      'warn',
      'direct-armor-fail-open',
      'Direct Gemini Model Armor fails open; REST calls let you fail closed',
      'Vertex AI direct Gemini integration and Floor Settings fail open and skip streaming. Call Model Armor REST endpoints explicitly from code to fail closed.',
      ['arm-direct-fail-open', 'arm-floor-what', 'arm-floor-inline', 'alt-arm-direct-sanitize-prompt'],
      'armor',
      'guardrails',
    );
  }

  for (const a of /** @type {PartId[]} */ (Object.keys(d))) {
    if (a === 'telemetry' && pillars.eval.verdict === 'recommended' && pillars.eval.selectedOption.id === 'eval-byo-siem' && inputs.evalMode === 'manual') {
      continue;
    }
    if (d[a].included && d[a].availability.stage === 'limited') {
      add(
        'warn',
        `limited-preview:${a}`,
        `${plain(a)} here ${a === 'telemetry' || a === 'access' ? 'need' : 'needs'} your project on Google's allowlist`,
        `${capitalize(PART_IN_SENTENCE[a])} ${a === 'telemetry' || a === 'access' ? 'are' : 'is'} in ${STAGE_WORDS.limited} on ${host}.`,
        d[a].availability.sources,
        a,
        pillarForPart(a),
      );
    }
  }

  if (d.armor.included && inputs.modelMode !== 'external-llm') {
    add(
      'warn',
      'model-not-screened',
      `Calls to ${PRODUCT.gemini} models are not screened at the egress gateway`,
      `They need the separate direct integration of ${PRODUCT.armor}, which lets calls through if screening fails.`,
      ['arm-egress-llm-openai', 'arm-direct-generatecontent', 'arm-direct-fail-open'],
      'armor',
      'guardrails',
    );
  }

  if (d.governance.included) {
    add(
      'warn',
      'action-rule-limits',
      'Action rules can stop the agent from starting',
      `Semantic governance breaks streamed replies unless ${PRODUCT.grpc} is excluded in policy. User-intent inspection starts on, and denial messages can quote rules back.`,
      ['gov-no-streaming', 'gov-grpc-startup', 'gov-dry-run-first', 'gov-intent-default', 'gov-rationale-exposure'],
      'governance',
      'guardrails',
    );
  }

  if (inputs.have.includes('gatewayOut') && plan.network.needed) {
    add(
      'warn',
      'door-needs-rebuild',
      'The existing egress gateway may have to be recreated',
      'The network link has to be there when the gateway is created. A gateway made without one is deleted and made again.',
      ['gwn-recreate-gateway', 'gwn-attachment-immutable'],
      'gatewayOut',
      'gateway',
    );
  }

  if (inputs.callers === 'ge' && inputs.framework !== 'adk') {
    add(
      'warn',
      'ge-a2a-only',
      `${PRODUCT.ge} takes this agent only as an ${PRODUCT.a2a} agent`,
      'That agent-to-agent path is in Preview and its calls bypass the gateways.',
      ['ge-adk-purpose', 'ge-a2a-any-host', 'ge-a2a-preview', 'ge-a2a-no-gateway'],
      undefined,
      'deploy',
    );
  }

  if (aDoor && onRuntime) {
    add(
      'warn',
      'rollback-binding-trap',
      'Gateway binding permanently archives older Agent Runtime revisions',
      'Changing the gateway binding archives earlier revisions permanently so they cannot serve again. New deny rules also do not cut open streams.',
      ['gw-binding-archives-revisions', 'rt-rev-archive-final', 'gw-no-kill-streams'],
      d.gatewayOut.included ? 'gatewayOut' : 'gatewayIn',
      'gateway',
    );
  }

  if ((memOpt === 'mem-sessions' || memOpt === 'mem-memory-bank') && (sensitive || inputs.hipaa)) {
    add(
      'warn',
      'session-data-governance',
      'Sessions keep transcripts for 365 days by default',
      'Sessions persist for 365 days unless set otherwise, and listing sessions ignores IAM conditions. Shorten expiry at creation and lock down viewer roles.',
      ['ses-ttl-default', 'rt-own-sessions-only', 'ses-iam-list-unconditional', 'ses-delete-cascade'],
      undefined,
      'memory',
    );
  }

  if (onRuntime && plan.multiRegionActive) {
    add(
      'warn',
      'multi-region-runtime-gw-mismatch',
      'Multi-regional Agent Runtime does not span a single Agent Gateway',
      'Agent Runtime offers multi-regional endpoints, while Agent Gateway stays single-region with no documented Disaster Recovery (DR). Deploy paired regional stacks behind an active router.',
      ['ha-rt-multiregion-endpoints', 'gw-same-region', 'c-rt-no-dr-docs'],
      'gatewayOut',
      'resilience',
    );
  }

  // ---- Notes ----------------------------------------------------------------------------------------------

  if (inputs.privateDest && (inputs.modelMode === 'gemini-pt' || (onRuntime && plan.multiRegionActive))) {
    add(
      'info',
      'model-multiregion-psc',
      'Multi-region endpoints require Private Service Connect (PSC)',
      'Private Google Access does not reach us or eu multi-region model or Runtime endpoints. Configure Private Service Connect for private VPC traffic.',
      ['mod-multiregion-psc', 'ha-rt-multiregion-endpoints'],
      undefined,
      'model',
    );
  }

  if (inputs.modelMode === 'model-garden-3p') {
    add(
      'info',
      'claude-entitlement-note',
      'Partner models require Marketplace entitlements and org allowlisting',
      'Model Garden third-party Model as a Service (MaaS) enablement is project-specific through Cloud Marketplace. Use Model Garden organization policies to restrict allowed models.',
      ['mod-claude-maas', 'mod-claude-entitlement', 'mod-garden-org-policy'],
      undefined,
      'model',
    );
  }

  if (pillars.secrets.verdict === 'recommended' && pillars.secrets.selectedOption.id === 'sec-hashicorp-vault') {
    add(
      'info',
      'hcv-not-documented-geap',
      'HashiCorp Vault requires customer-engineered integration and egress allowlisting',
      'Google Cloud docs list no native HashiCorp Vault (HCV) wiring for Agent Runtime or Auth Manager. Authenticate via IAM and allowlist the Vault endpoint.',
      ['c-byo-hcv', 'gw-egress-default-deny'],
      undefined,
      'secrets',
    );
  }

  if (inputs.idpStack === 'byo-idp') {
    add(
      'info',
      'workforce-quota-vs-wif',
      'Separate human SSO (1,000 req/min/org) from workload federation',
      'Workforce Identity Federation handles Okta or Entra ID human Single Sign-On (SSO) up to 1,000 req/min per org; automated agents use Workload Identity Federation (WIF).',
      ['byo-idp-workforce', 'byo-idp-workforce-vs-workload', 'alt-id-wif-external'],
      undefined,
      'identity',
    );
  }

  if (inputs.authzModel === 'user-obo' && inputs.creds !== 'user' && inputs.callers !== 'jobs') {
    add(
      'warn',
      'obo-needs-user-creds',
      'User On-Behalf-Of (OBO) needs user-scoped credentials',
      "User On-Behalf-Of (OBO) authorization needs user-scoped credentials such as 3-legged OAuth, or every caller shares the agent's own privileges.",
      ['id-three-identities', 'am-3lo-when', 'id-consented-token'],
      'auth',
      'identity',
      [{ label: 'Delegate user credentials (3-legged OAuth)', patch: { creds: 'user' } }],
    );
  }

  if (inputs.authzModel === 'user-obo' && inputs.callers === 'jobs') {
    add(
      'warn',
      'obo-on-scheduled-job',
      'Scheduled jobs cannot interactively approve user OBO access',
      'User On-Behalf-Of (OBO) assumes a live user session, while scheduled jobs run unattended without 3-legged OAuth consent prompts.',
      ['am-3lo-frontend', 'am-3lo-consent', 'id-three-identities'],
      'auth',
      'identity',
      [{ label: 'Switch to Agent Role-Based Access Control (RBAC)', patch: { authzModel: 'agent-rbac' } }],
    );
  }

  if (inputs.authzModel === 'hitl-policy' && inputs.actions === 'read') {
    add(
      'info',
      'hitl-on-read-only',
      'Human-in-the-Loop (HITL) adds latency to read-only agents',
      'Human-in-the-Loop (HITL) approval adds review latency when an agent only reads data and makes no external writes.',
      ['c-hitl-write', 'c-authz-hitl-code'],
      undefined,
      'guardrails',
      [
        { label: 'Use Agent Role-Based Access Control (RBAC)', patch: { authzModel: 'agent-rbac' } },
        { label: 'Mark tool actions as write', patch: { actions: 'write' } },
      ],
    );
  }

  if (inputs.framework !== 'adk' && inputs.creds !== 'none' && onRuntime && pillars.secrets.selectedOption.id !== 'sec-hashicorp-vault') {
    add(
      'info',
      'non-adk-auth-fallback',
      'Auth Manager requires ADK; Secret Manager is promoted instead',
      'Agent Identity auth manager applies only to ADK agents (version 1.29.0 or later), so Secret Manager holds outside keys.',
      ['am-adk-version', 'alt-sec-secret-manager'],
      undefined,
      'secrets',
    );
  }

  if (inputs.framework !== 'adk' && exposed && onRuntime) {
    add(
      'info',
      'non-adk-guardrails-fallback',
      'Non-ADK ingress prompts are not screened by Agent Gateway',
      'Gateway ingress Model Armor covers ADK streamQuery calls only; use Direct Model Armor REST API for prompt sanitization.',
      ['arm-ingress-non-adk', 'alt-arm-direct-sanitize-prompt'],
      undefined,
      'guardrails',
    );
  }

  if ((inputs.host === 'cloudrun' || inputs.host === 'gke' || inputs.host === 'other') && (gwOpt === 'gw-managed' || gwOpt === 'gw-xc-agent-gateway')) {
    add(
      'info',
      'gateway-preview-host',
      `Agent Gateway on ${host} is in Preview or Limited Preview`,
      'For generally available (GA) production guarantees, switch to the recommended boundary option.',
      ['gwh-run-egress-limited', 'gwh-gke-preview', 'gwh-xc-limited'],
      'gatewayOut',
      'gateway',
      inputs.ov_gateway !== 'auto' ? [{ label: 'Use recommended gateway (#1)', patch: { ov_gateway: 'auto' } }] : [],
    );
  }

  if (inputs.actions === 'write' && !inputs.enableGovernance && inputs.authzModel !== 'hitl-policy') {
    const canOptIn = onRuntime && govRegions.includes(inputs.region) && inputs.allowPreview && (gwOpt === 'gw-managed' || gwOpt === 'gw-apigee-extproc');
    add(
      'info',
      'no-action-rules',
      'Nothing checks tool calls; write actions need Human-in-the-Loop (HITL) approval',
      'Semantic governance is in Preview, judged by a language model that can err. Pair irreversible write actions with deterministic Human-in-the-Loop (HITL) approval.',
      ['gov-every-action', 'gov-can-be-wrong', 'c-rules-when', 'c-hitl-write'],
      'governance',
      'guardrails',
      canOptIn ? [{ label: 'Enable action rules (Preview)', patch: { enableGovernance: true } }] : [],
    );
  }

  if (inputs.enableGovernance && guardOpt !== 'guard-gw-armor-sgp') {
    const blockers = [];
    if (!onRuntime) blockers.push(PRODUCT.runtime);
    if (inputs.actions !== 'write') blockers.push('write actions');
    if (!govRegions.includes(inputs.region)) blockers.push('supported region');
    if (!inputs.allowPreview) blockers.push('Preview enabled');
    if (gwOpt !== 'gw-managed' && gwOpt !== 'gw-apigee-extproc') blockers.push('Managed Agent Gateway');
    if (guardVerdict !== 'recommended' || (inputs.ov_guardrails !== 'auto' && guardOpt !== 'guard-gw-armor-sgp')) {
      blockers.push('automatic guardrails');
    }
    add(
      'warn',
      'governance-opt-in-blocked',
      'Action rules (Preview) cannot run in this configuration',
      `Semantic governance is inactive without: ${blockers.join(', ')}.`,
      ['gov-preview', 'gov-regions', 'gov-needs-both'],
      'governance',
      'guardrails',
      [
        { label: 'Turn off Action rules (Preview)', patch: { enableGovernance: false } },
        ...(!onRuntime || inputs.actions !== 'write' || !inputs.allowPreview || !govRegions.includes(inputs.region)
          ? [
              {
                label: 'Enable on Agent Runtime (Preview)',
                patch: /** @type {Partial<Inputs>} */ ({
                  host: 'runtime',
                  actions: 'write',
                  allowPreview: true,
                  ...(govRegions.includes(inputs.region) ? {} : { region: 'us-central1' }),
                  ov_gateway: 'auto',
                  ov_guardrails: 'auto',
                }),
              },
            ]
          : []),
      ],
    );
  }

  if (plan.watchOnly) {
    add(
      'info',
      'watch-only-first',
      'The egress gateway starts in watch-only mode',
      `The agent's own calls to Google fail if they are not allowed first. Watch, read the logs, then enforce.${d.armor.included ? ' Screening blocks from the start unless you set it otherwise.' : ''}`,
      d.armor.included ? ['gw-498-on-bind', 'dry-recommended-first', 'dry-discover-endpoints', 'arm-default-block'] : ['gw-498-on-bind', 'dry-recommended-first', 'dry-discover-endpoints'],
      'gatewayOut',
      'gateway',
    );
  }

  if (aDoor && onRuntime) {
    add(
      'info',
      'shared-doors',
      'All agents in this project and region share the same gateways',
      `Every ${PRODUCT.runtime} agent in one project and region uses one egress and one ingress gateway. Cross-project linking is egress-only; separate projects per environment.`,
      ['gw-one-gateway-per-project-region', 'gw-cross-project-egress-only'],
      d.gatewayOut.included ? 'gatewayOut' : 'gatewayIn',
      'gateway',
    );
  }

  if (d.identity.included) {
    add(
      'info',
      'baseline-roles',
      'Grant the baseline roles to all agents in the project, once',
      'A recreated agent gets a new identity; grants made to the old one are left behind.',
      ['gw-agent-roles', 'id-redeploy-new-principal', 'id-principalset'],
      'identity',
      'identity',
    );
  }

  if (d.access.included) {
    add(
      'info',
      'org-constraint',
      'An organisation policy may block access rules',
      'Organisation policy iam.managed.disableAccessPolicyBindings stops rule bindings by default in new organisations. Switch it off first.',
      ['uap-org-constraint', 'uap-org-constraint-default'],
      'access',
      'gateway',
    );
  }

  if (d.registry.included && n > 0) {
    add(
      'info',
      'destinations-to-list',
      `${capitalize(count(n, 'destination'))} to register`,
      'Outside services are always registered in Agent Registry by hand. Default quota is 100 of each kind per project.',
      ['reg-endpoints-manual', 'reg-quota-100'],
      'registry',
      'tools',
    );
  }

  for (const a of /** @type {PartId[]} */ (Object.keys(d))) {
    if (d[a].included && d[a].availability.stage === 'preview') {
      const plural = a === 'governance' || a === 'access' || a === 'telemetry';
      add(
        'info',
        `preview-in-plan:${a}`,
        `${plain(a)} ${plural ? 'are' : 'is'} a Preview feature`,
        `${capitalize(PART_IN_SENTENCE[a])} ${plural ? 'are' : 'is'} in Preview ${d[a].availability.text.startsWith('Preview in') ? `in ${inputs.region}` : `on ${host}`}.${a === 'governance' ? ' Preview features come as-is and might have limited support.' : ''}`,
        a === 'governance' ? [...new Set([...d[a].availability.sources, 'gov-preview'])] : d[a].availability.sources,
        a,
        pillarForPart(a),
        [{ label: 'Use generally available features only', patch: { allowPreview: false } }],
      );
    }
  }

  if (d.armor.included) {
    add(
      'info',
      'screening-limits',
      'Screening has blind spots',
      'Screening inspects single-turn text only and skips uploads, Base64 payloads, streamed tool calls, and oversized messages. Redaction needs block mode with Sensitive Data Protection (SDP).',
      ['arm-no-documents', 'arm-egress-mcp-streaming', 'arm-over-limit-skips', 'arm-single-turn', 'arm-no-encoded', 'arm-redact-needs-block-mode'],
      'armor',
      'guardrails',
    );
  }

  if (aDoor && onRuntime) {
    add(
      'info',
      'loses-threat-detection',
      `Behind a gateway the agent loses one ${PRODUCT.scc} detector`,
      `The threat detection that ${PRODUCT.scc} runs for agents does not work for an agent behind a gateway.`,
      ['gw-no-threat-detection'],
      d.gatewayOut.included ? 'gatewayOut' : 'gatewayIn',
      'gateway',
    );
  }

  if (inputs.creds === 'user' && d.auth.included) {
    add(
      'info',
      'user-sign-in-needs-ui',
      'Acting as the user needs a sign-in screen',
      'Your front-end shows the consent prompt and handles the return.',
      ['am-3lo-frontend', 'am-3lo-consent'],
      'auth',
      'secrets',
    );
  }

  if (d.auth.included && inputs.mcpServers > 0) {
    add(
      'info',
      'vault-region',
      'Keep the vault entry and the listed tool server in one region',
      "`global` does not work for the vault. Google's own tool servers are listed only in `global`.",
      ['am-same-region', 'am-no-global', 'reg-google-mcp-global'],
      'auth',
      'secrets',
    );
  }

  if (inputs.modelMode === 'external-llm') {
    add('info', 'outside-model', 'An outside AI model is one more destination', 'List it and allow it like any outside service.', ['gw-llm-access', 'apigee-when'], 'gatewayOut', 'model');
    if (inputs.dataResidency || inputs.vpcsc || inputs.hipaa) {
      add(
        'warn',
        'external-llm-cross-boundary',
        'External AI model crosses residency, perimeter, or HIPAA boundaries',
        'Prompts and tool schemas leave Google Cloud when calling an external Large Language Model (LLM) API, bypassing regional residency and VPC Service Controls.',
        ['gw-llm-access', 'c-hipaa-silent', 'loc-residency'],
        'gatewayOut',
        'model',
        [
          { label: 'Use Gemini Regional Pay-as-you-go', patch: { modelMode: 'gemini-payg' } },
          { label: 'Use Model Garden Third-Party', patch: { modelMode: 'model-garden-3p' } },
        ],
      );
    }
  }

  if (inputs.callers === 'ge') {
    const geRegionMatches = inputs.region.startsWith('us-') || inputs.region.startsWith('europe-');
    if (geRegionMatches) {
      add(
        'info',
        'ge-region',
        `The region must match the ${PRODUCT.ge} app`,
        'A `us` app takes agents from `us-` regions, an `eu` app from `europe-` regions.',
        ['ge-location-match'],
        undefined,
        'deploy',
      );
    } else {
      add(
        'warn',
        'ge-region:mismatch',
        `Move out of ${inputs.region} to match ${PRODUCT.ge}`,
        `A \`us\` ${PRODUCT.ge} app connects to \`us-\` agents and an \`eu\` app to \`europe-\` agents.`,
        ['ge-location-match'],
        undefined,
        'deploy',
        [
          { label: 'Move to us-central1', patch: { region: 'us-central1' } },
          { label: 'Move to europe-west4', patch: { region: 'europe-west4' } },
        ],
      );
    }
    if (sensitive) {
      add(
        'info',
        'ge-screening',
        `Screening set in ${PRODUCT.ge} skips the agent and model`,
        `${PRODUCT.armor} in ${PRODUCT.ge} covers registered tools and agents only, not models, data stores, or connectors. Gemini Enterprise Search carries a 99.9% Service Level Agreement (SLA), while StreamAssist excludes Agent Runtime agents.`,
        ['ge-model-armor-not-auto', 'gwh-ge-not-routed', 'ha-ge-sla', 'ha-ge-sla-rt-exclusion'],
        'armor',
        'guardrails',
      );
    }
  }

  if (inputs.vpcsc) {
    add(
      'info',
      'perimeter',
      'Put the project in the perimeter before creating the agent',
      `An agent created earlier keeps public internet access.${d.gatewayOut.included ? ' The egress gateway needs a network link that carries all traffic.' : ''}${onRuntime ? ' Private endpoints cap Agent Runtime at 100 instances.' : ''}`,
      [
        'vpcsc-runtime-before-deploy',
        ...(d.gatewayOut.included ? /** @type {SourceId[]} */ (['gwn-vpcsc-all-traffic']) : []),
        ...(d.governance.included ? /** @type {SourceId[]} */ (['gov-vpcsc-preview']) : []),
        ...(onRuntime ? /** @type {SourceId[]} */ (['rt-max-instances-vpcsc']) : []),
        ...(inputs.ragMode === 'vertex-ai-search' ? /** @type {SourceId[]} */ (['rag-search-vpcsc']) : []),
        ...(inputs.ragMode === 'rag-engine' ? /** @type {SourceId[]} */ (['rag-security-controls']) : []),
      ],
      undefined,
      'resilience',
    );
  }

  if (hasOwnKeys) {
    add(
      'info',
      'own-keys',
      'The encryption key is chosen at creation and cannot be changed',
      `On ${PRODUCT.runtime} and Memory Bank, keys are fixed at creation for single regions. Cloud Key Management Service (KMS) provides >=99.99% Service Level Agreement (SLA).${inputs.ragMode === 'rag-engine' ? ' Retrieval-Augmented Generation (RAG) Engine keys lock at corpus creation on RagManagedDb only.' : ''}`,
      [
        'rt-cmek-at-create',
        'rt-cmek-immutable',
        'cmek-no-multiregion-runtime',
        'kms-sla',
        'mem-region-encryption-fixed',
        ...(inputs.ragMode === 'rag-engine' ? /** @type {SourceId[]} */ (['rag-cmek-limitations']) : []),
      ],
      undefined,
      'secrets',
    );
  }

  if (inputs.hipaa) {
    add(
      'info',
      'hipaa-coverage',
      `${PRODUCT.hipaa} is stated for ${PRODUCT.runtime}, not for the control services`,
      `The documentation makes no ${PRODUCT.hipaa} statement for the gateways, identity, approved list, screening or action rules.`,
      ['rt-security-table', 'c-hipaa-silent'],
      undefined,
      'resilience',
    );
  }

  if ((inputs.sensitivity === 'regulated' || inputs.dataResidency) && d.governance.included) {
    add('info', 'residency', 'Action rules are judged outside your region', 'Evaluation runs in the US or EU multi-region.', ['gov-ml-processing'], 'governance', 'guardrails');
  }

  if (inputs.privateDest && d.gatewayOut.included && onRuntime) {
    add(
      'info',
      'private-interface-conflict',
      "Use the egress gateway's network link, not the agent's own",
      'An agent can send outbound traffic through only one of them.',
      ['net-psc-gateway-conflict'],
      'gatewayOut',
      'gateway',
    );
  } else if (inputs.privateDest) {
    const hostHint =
      inputs.host === 'cloudrun'
        ? 'Cloud Run reaches private VPC targets using Direct VPC Egress and Secure Web Proxy (SWP) or Cloud Network Address Translation (NAT).'
        : inputs.host === 'gke'
          ? 'Private GKE clusters reach VPC targets using Private Service Connect, Cloud Network Address Translation (NAT), or Secure Web Proxy (SWP).'
          : inputs.host === 'other'
            ? 'External clusters reach private Google Cloud VPC endpoints over Cloud Interconnect or High Availability (HA) encrypted tunnels.'
            : 'Agent Runtime reaches private VPC targets over Private Service Connect interfaces when egress gateway is omitted.';
    add(
      'info',
      'private-vpc-egress',
      `Private VPC access on ${host} uses VPC egress configuration`,
      hostHint,
      ['gwn-when-vpc', 'alt-gw-cloud-nat', 'alt-gw-swp-egress'],
      undefined,
      'gateway',
    );
  }

  if (inputs.criticality !== 'tier3' && gwOpt !== 'gw-apigee-extproc' && gwOpt !== 'gw-apigee-standalone' && gwOpt !== 'defer') {
    const apigeeIdx = pillars.gateway.options.findIndex((o) => o.available && (o.id === 'gw-apigee-extproc' || o.id === 'gw-apigee-standalone'));
    const apigeeOpt = /** @type {'opt1' | 'opt2' | 'opt3'} */ (`opt${apigeeIdx >= 0 ? apigeeIdx + 1 : 1}`);
    const swpTokenPreview = gwOpt === 'gw-alb-armor-swp';
    add(
      'info',
      'no-token-budget',
      swpTokenPreview ? 'Native token budgets on Secure Web Proxy are Preview' : 'No token budget is active on this gateway path',
      swpTokenPreview
        ? 'Native token management policies on Secure Web Proxy (SWP) are Preview on Cloud Run and GKE. Add Apigee for generally available Large Language Model (LLM) token quotas.'
        : 'Native token management policies are Preview for GKE and Cloud Run only, not Agent Runtime. Add Apigee to enforce Large Language Model (LLM) token quotas.',
      ['tok-management-preview', 'tok-runtimes', 'alt-gw-apigee-token-quota', 'c-finops-controls'],
      'gatewayOut',
      'gateway',
      [{ label: 'Use Apigee for token budgets', patch: { ov_gateway: apigeeOpt } }],
    );
  }

  if (inputs.criticality !== 'tier3' && (onRuntime || d.armor.included)) {
    /** @type {SourceId[]} */
    const quotaSources = onRuntime && d.armor.included
      ? ['rt-quota-query', 'arm-quota-extproc']
      : onRuntime
        ? ['rt-quota-query']
        : ['arm-quota-extproc'];
    add(
      'info',
      'production-quota-cliffs',
      'Default Runtime and Gateway callout quotas cap early growth',
      'Default quotas allow 90 Runtime queries per minute (QPM) and 600 gateway callouts per minute. Request increases before production launch.',
      quotaSources,
      onRuntime ? undefined : 'armor',
      onRuntime ? 'deploy' : 'guardrails',
    );
  }

  if (d.gatewayOut.included && onRuntime && inputs.framework === 'custom') {
    add(
      'info',
      'byoc-root-ca',
      'Custom containers must bake in the egress gateway root certificate',
      'Bring Your Own Container (BYOC) agents behind an Agent Gateway egress path fail Transport Layer Security without the gateway root certificate in their image.',
      ['gw-byoc-cert'],
      'gatewayOut',
      'gateway',
    );
  }

  if (inputs.framework === 'llamaindex' && onRuntime) {
    add(
      'info',
      'llamaindex-preview',
      'LlamaIndex template on Agent Runtime is in Preview',
      'Agent Runtime marks the LlamaIndex framework template as Preview, while ADK runs generally available.',
      ['rt-fw-llamaindex-preview'],
      undefined,
      'deploy',
    );
  }

  if (onRuntime && inputs.framework === 'adk') {
    add(
      'info',
      'deferred-scheduling-placement',
      'Deferred batch scheduling saves 50% only inside input.run_config',
      'Deferred scheduling for ADK background work cuts model prices by 50%. Setting the tier outside input.run_config is silently ignored.',
      ['sch-ga', 'sch-runtime-placement-gotcha'],
      undefined,
      'deploy',
    );
  }

  if (inputs.mcpServers > 0) {
    add(
      'info',
      'cloudrun-mcp-auth-note',
      'Cloud Run MCP auth differs for IAP versus native IAM',
      'Identity-Aware Proxy (IAP) Model Context Protocol (MCP) servers need IAP User and Run Invoker roles. Non-IAP servers need Service Account Impersonation for Secure Production Identity Framework for Everyone (SPIFFE) tokens.',
      ['iam-iap-mcp-user', 'iam-iap-run-invoker', 'reg-cmd-cloud-run-mcp-flag', 'c-cloudrun-mcp-sa-impersonation'],
      undefined,
      'tools',
    );
  }

  if (pillars.tools.verdict === 'recommended') {
    if (inputs.ragMode === 'rag-engine' && inputs.dataResidency) {
      add(
        'error',
        'rag-engine-no-residency-error',
        'RAG Engine does not support Data Residency or Access Transparency',
        'Vertex AI Retrieval-Augmented Generation (RAG) Engine excludes Data Residency and Access Transparency (AXT). Choose Agent Search or a bring-your-own vector store for regional residency.',
        ['rag-security-controls', 'rag-search-locations'],
        undefined,
        'tools',
        [
          { label: 'Use Agent Search (us/eu residency)', patch: { ragMode: 'vertex-ai-search' } },
          { label: 'Use BYO Vector Store (AlloyDB / Spanner)', patch: { ragMode: 'byo-vector' } },
        ],
      );
    }

    if (inputs.ragMode === 'rag-engine' && ragUnsupported.includes(inputs.region)) {
      add(
        'error',
        'rag-engine-unsupported-region',
        `RAG Engine is not supported in ${inputs.region}`,
        `Vertex AI Retrieval-Augmented Generation (RAG) Engine is not offered in ${inputs.region}. Move to europe-west4 (GA) or switch to Agent Search.`,
        ['rag-supported-regions-list', 'rag-overview'],
        undefined,
        'tools',
        [
          { label: 'Move to europe-west4 (GA, no allowlist)', patch: { region: 'europe-west4' } },
          { label: 'Switch to Agent Search (GA)', patch: { ragMode: 'vertex-ai-search' } },
        ],
      );
    }

    const ragOpt = pillars.tools.options.find((opt) => opt.id === 'tools-rag-grounding');
    if (inputs.ragMode === 'rag-engine' && !ragUnsupported.includes(inputs.region) && ragOpt && !ragOpt.available) {
      add(
        'error',
        'rag-engine-preview-blocked',
        `RAG Engine is Preview in ${inputs.region} and Preview is off`,
        `Vertex AI Retrieval-Augmented Generation (RAG) Engine is Preview in ${inputs.region}. Allow Preview features, move to europe-west4, or switch to Agent Search.`,
        ['rag-regions-allowlist', 'rag-overview'],
        undefined,
        'tools',
        [
          { label: 'Allow Preview features', patch: { allowPreview: true } },
          { label: 'Switch to Agent Search (GA)', patch: { ragMode: 'vertex-ai-search' } },
          { label: 'Move to europe-west4 (GA)', patch: { region: 'europe-west4' } },
        ],
      );
    }

    if (inputs.ragMode === 'rag-engine' && !ragUnsupported.includes(inputs.region) && !['europe-west3', 'europe-west4'].includes(inputs.region)) {
      const allowlistRegions = ['us-central1', 'us-east1', 'us-east4', 'europe-west1'];
      const isAllowlist = allowlistRegions.includes(inputs.region);
      add(
        'warn',
        'rag-engine-region-allowlist',
        isAllowlist ? `RAG Engine requires allowlist approval in ${inputs.region}` : `RAG Engine is Preview in ${inputs.region}`,
        isAllowlist
          ? `New projects need allowlist access for Retrieval-Augmented Generation (RAG) Engine in ${inputs.region}. Switch to europe-west4 for GA without an allowlist.`
          : `Retrieval-Augmented Generation (RAG) Engine is generally available without an allowlist in europe-west3 and europe-west4.`,
        ['rag-regions-allowlist', 'rag-overview'],
        undefined,
        'tools',
        [
          { label: 'Move to europe-west4 (GA, no allowlist)', patch: { region: 'europe-west4' } },
          { label: 'Switch to Agent Search (GA)', patch: { ragMode: 'vertex-ai-search' } },
        ],
      );
    }

    const oboVectorGap =
      inputs.authzModel === 'user-obo' &&
      (inputs.ragMode === 'rag-engine' || inputs.ragMode === 'byo-vector' || inputs.ragMode === 'byo-vector-external');

    if (oboVectorGap) {
      add(
        'warn',
        'obo-vector-acl-gap',
        inputs.ragMode === 'byo-vector'
          ? 'BYO vector database needs per-user Row-Level Security (RLS)'
          : 'Selected RAG store lacks automatic per-user document ACLs',
        inputs.ragMode === 'byo-vector'
          ? 'By-your-own vector databases need explicit Row-Level Security (RLS) per user because queries run with app credentials.'
          : 'Vertex AI Retrieval-Augmented Generation (RAG) Engine and external vector stores do not inherit per-user document Access Control Lists (ACLs) automatically.',
        inputs.ragMode === 'byo-vector'
          ? ['c-authz-obo-acl', 'rag-byo-alloydb-pgvector', 'rag-byo-spanner-vector']
          : ['c-authz-obo-acl', 'rag-search-acl'],
        undefined,
        'tools',
        [{ label: 'Switch to Agent Search (per-user ACLs)', patch: { ragMode: 'vertex-ai-search' } }],
      );
    }

    if (
      !oboVectorGap &&
      inputs.ragMode !== 'none' &&
      inputs.ragMode !== 'google-search' &&
      (inputs.sensitivity === 'personal' || inputs.sensitivity === 'regulated' || inputs.creds === 'user' || inputs.idpStack === 'byo-idp')
    ) {
      add(
        'warn',
        'rag-acl-confused-deputy',
        'Enforce document access controls in Search and RAG to avoid data leaks',
        'Without per-user Access Control List (ACL) or row-level filtering, Retrieval-Augmented Generation (RAG) can leak restricted documents across callers. Agent Search data source access control is Preview.',
        ['rag-search-acl', 'rag-byo-alloydb-pgvector', 'rag-byo-spanner-vector'],
        undefined,
        'tools',
      );
    }

    if (inputs.ragMode === 'google-search' && (inputs.googleData || inputs.sensitivity === 'personal' || inputs.sensitivity === 'regulated')) {
      add(
        'warn',
        'google-search-no-private-data',
        'Grounding with Google Search covers public web pages only',
        'Grounding with Google Search never indexes private or internal Google Cloud buckets, BigQuery tables, or company records. Switch to Agent Search or Retrieval-Augmented Generation (RAG) Engine for private corpora.',
        ['rag-search-google-grounding', 'rag-search-grounding'],
        undefined,
        'tools',
        [
          { label: 'Switch to Agent Search', patch: { ragMode: 'vertex-ai-search' } },
          { label: 'Switch to Retrieval-Augmented Generation (RAG) Engine', patch: { ragMode: 'rag-engine' } },
        ],
      );
    }

    if (inputs.ragMode === 'google-search' && pillars.guardrails.verdict === 'defer') {
      add(
        'warn',
        'google-search-untrusted-web',
        'Web search grounding reads untrusted public pages without guardrails',
        'Google Search grounding fetches live public web snippets that can carry prompt injections while content screening is deferred.',
        ['rag-search-google-grounding', 'arm-screens', 'c-screen-when'],
        undefined,
        'guardrails',
        [{ label: 'Enable untrusted text screening', patch: { untrusted: true, ov_guardrails: 'auto' } }],
      );
    }

    if (inputs.ragMode === 'byo-vector-external') {
      if (inputs.dataResidency) {
        add(
          'warn',
          'ext-vector-residency',
          'External vector database leaves regional Google Cloud residency',
          'Queries and embeddings leave Google Cloud for your third-party vector host unless the vendor runs inside your required region.',
          ['c-ext-vector-egress', 'loc-residency'],
          undefined,
          'tools',
          [
            { label: 'Use GCP Vector Store (AlloyDB / Spanner)', patch: { ragMode: 'byo-vector' } },
            { label: 'Use Agent Search', patch: { ragMode: 'vertex-ai-search' } },
          ],
        );
      }
      if (inputs.vpcsc) {
        add(
          'warn',
          'ext-vector-vpcsc',
          'External vector database sits outside the VPC Service Controls perimeter',
          'VPC Service Controls boundaries do not govern external SaaS vector databases; inspect egress gateway rules and private connectivity.',
          ['c-ext-vector-egress', 'vpcsc-runtime-before-deploy', 'gw-egress-default-deny'],
          undefined,
          'tools',
          [
            { label: 'Use Agent Search inside perimeter', patch: { ragMode: 'vertex-ai-search' } },
            { label: 'Use GCP Vector Store (AlloyDB / Spanner)', patch: { ragMode: 'byo-vector' } },
          ],
        );
      }
      if (inputs.hipaa) {
        add(
          'warn',
          'ext-vector-hipaa',
          'Verify HIPAA Business Associate Agreement for external vector store',
          'Confirm an active Business Associate Agreement (BAA) covers your third-party vector store before storing Protected Health Information (PHI).',
          ['c-ext-vector-egress', 'c-hipaa-silent'],
          undefined,
          'tools',
          [{ label: 'Use GCP Vector Store (AlloyDB / Spanner)', patch: { ragMode: 'byo-vector' } }],
        );
      }
    }
  }

  if (inputs.ragMode === 'byo-vector-external' && pillars.secrets.verdict === 'defer') {
    add(
      'warn',
      'ext-vector-secrets',
      'External vector database needs API key or token management',
      'Secrets management was deferred, but external vector stores use API keys or OAuth tokens stored outside agent code.',
      ['c-ext-vector-egress', 'alt-sec-secret-manager'],
      undefined,
      'secrets',
      [{ label: 'Enable secrets management (auto)', patch: { ov_secrets: 'auto' } }],
    );
  }

  if (pillars.eval.verdict === 'recommended') {
    const evalOptId = pillars.eval.selectedOption.id;
    if (evalOptId === 'eval-byo-oss' && inputs.evalMode === 'online-offline') {
      add(
        'warn',
        'oss-eval-online-gap',
        'Open-source suites alone do not run Vertex AI live trace monitors',
        'Open-source suites like RAGAS score CI/CD datasets offline rather than alerting on live Cloud Trace telemetry. Pair with Vertex AI for online alerts.',
        ['c-eval-oss-online-gap', 'eval-online-needs-trace', 'eval-alerts-source'],
        undefined,
        'eval',
        [
          { label: 'Use Hybrid (Vertex AI + RAGAS)', patch: { evalStack: 'hybrid-eval', ov_eval: 'auto' } },
          { label: 'Use Vertex AI Agent Evaluation', patch: { evalStack: 'gcp-native', ov_eval: 'auto' } },
        ],
      );
    }
    if ((evalOptId === 'eval-byo-oss' || evalOptId === 'eval-hybrid-vertex-oss') && inputs.modelMode === 'external-llm' && (inputs.dataResidency || inputs.vpcsc || inputs.hipaa)) {
      add(
        'warn',
        'oss-eval-judge-boundary',
        'Open-source eval judge leaves GCP residency or perimeter boundaries',
        'If your RAGAS or DeepEval judge calls an external model API, evaluation datasets leave Google Cloud. Route the judge to regional Gemini instead.',
        ['c-eval-oss', 'gw-egress-default-deny', 'loc-residency'],
        undefined,
        'eval',
        [{ label: 'Route model and judge to regional Gemini', patch: { modelMode: 'gemini-payg' } }],
      );
    }
    if (
      pillars.tools.verdict === 'recommended' &&
      (inputs.ragMode === 'vertex-ai-search' || inputs.ragMode === 'rag-engine' || inputs.ragMode === 'byo-vector' || inputs.ragMode === 'byo-vector-external') &&
      inputs.evalMode !== 'manual' &&
      evalOptId !== 'eval-byo-oss' &&
      evalOptId !== 'eval-hybrid-vertex-oss'
    ) {
      add(
        'info',
        'rag-eval-pairing-tip',
        'Consider adding RAGAS or DeepEval checks for RAG quality',
        'Retrieval-Augmented Generation (RAG) benefits from faithfulness and context-recall metrics alongside trajectory checks. Choose Hybrid in Evaluation stack to pair them.',
        ['c-eval-hybrid', 'eval-kinds'],
        undefined,
        'eval',
        [{ label: 'Switch to Hybrid (Vertex AI + RAGAS)', patch: { evalStack: 'hybrid-eval', ov_eval: 'auto' } }],
      );
    }
    if (inputs.evalMode === 'online-offline' && evalOptId !== 'eval-byo-oss') {
      add(
        'info',
        'online-eval-p4sa-rbac',
        'Restrict OnlineEvaluator IAM permissions and note off-path trace sampling',
        onRuntime
          ? 'Online Monitors sample traces asynchronously about every 10 minutes using the project-level service agent (P4SA). Restrict OnlineEvaluator IAM creation to admins.'
          : 'Online Monitors sample OpenTelemetry gen_ai.* traces off-path via project-level service agent (P4SA). Console monitor selection targets Agent Runtime; restrict OnlineEvaluator IAM to admins.',
        [
          'eval-online-what',
          'eval-online-loop',
          'eval-online-privilege',
          'eval-alerts-source',
          ...(onRuntime ? [] : /** @type {SourceId[]} */ (['c-eval-online-non-runtime'])),
        ],
        'telemetry',
        'eval',
      );
    }
  }

  for (const pid of PILLAR_IDS) {
    const rec = pillars[pid];
    if (rec.verdict !== 'recommended' || rec.selectedOption.available) continue;
    if (checks.some((c) => c.level === 'error' && c.pillar === pid)) continue;
    const ovKey = pillarOverrideKey(pid);
    const reason = rec.selectedOption.unavailableReason ?? 'This choice cannot be used with the current host, region, or Preview settings.';
    const label = expandShortNameAcronyms(rec.selectedOption.shortName);
    add(
      'error',
      `unavailable-override:${pid}:${rec.selectedOption.id}`,
      `Selected ${PILLAR_SHORT_LABEL[pid]} choice is not available here`,
      `${label} is blocked by your current configuration. ${reason}`,
      rec.selectedOption.sources.length ? rec.selectedOption.sources : rec.sources,
      undefined,
      pid,
      ovKey ? [{ label: `Use automatic ${PILLAR_SHORT_LABEL[pid]} (#1)`, patch: { [ovKey]: 'auto' } }] : [],
    );
  }

  return checks.map((check, i) => ({ check, i })).sort((a, b) => LEVEL_ORDER[a.check.level] - LEVEL_ORDER[b.check.level] || a.i - b.i).map(({ check }) => check);
}

/** @param {string} text */
function expandShortNameAcronyms(text) {
  return text
    .replace(/\s*\(SPIFFE\)/g, '')
    .replace(/\bMCP\b/g, 'tool servers (MCP)')
    .replace(/\bA2A\b/g, 'agent-to-agent (A2A)')
    .replace(/\bALB\b/g, 'Application Load Balancer (ALB)')
    .replace(/\bSWP\b/g, 'Secure Web Proxy (SWP)')
    .replace(/\bOTLP\b/g, 'OpenTelemetry Protocol (OTLP)')
    .replace(/\bHCV\b/g, 'HashiCorp Vault (HCV)')
    .replace(/\bCMEK\b/g, 'Customer-Managed Key (CMEK)')
    .replace(/\bEKM\b/g, 'External Key Manager (EKM)');
}

/** @type {Record<PillarId, string>} */
const PILLAR_SHORT_LABEL = {
  deploy: 'compute',
  model: 'model',
  identity: 'identity',
  secrets: 'secrets',
  gateway: 'gateway',
  guardrails: 'guardrails',
  memory: 'memory',
  tools: 'tools',
  eval: 'eval',
  resilience: 'resilience',
};
