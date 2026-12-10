// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_INPUTS, sanitize } from '../js/fields.js';
import { SOURCES } from '../js/sources.js';
import { CHECK_IDS } from '../js/checks.js';
import { evaluate } from '../js/model.js';
import { sweep } from './sweep.js';

/**
 * @typedef {import('../js/types.js').Inputs} Inputs
 * @typedef {import('../js/types.js').Check} Check
 */

/** @param {Partial<Inputs>} [patch] */
const checksFor = (patch = {}) => evaluate({ ...DEFAULT_INPUTS, ...patch }).checks;
/** @param {Check[]} checks */
const ids = (checks) => checks.map((check) => check.id);
/** @param {string} id */
const family = (id) => id.split(':')[0] ?? id;

/**
 * @type {Record<string, { on: Partial<Inputs>, id?: string, level: 'error'|'warn'|'info', off: Partial<Inputs> }>}
 */
const CONDITIONS = {
  'cmek-multiregion-conflict': { on: { criticality: 'tier1', encryption: 'cmek' }, level: 'warn', off: { criticality: 'tier1', encryption: 'cmek', multiRegion: 'single' } },
  'residency-blocks-global-services': { on: { dataResidency: true, creds: 'own', ov_secrets: 'opt3' }, level: 'error', off: { dataResidency: false, creds: 'own', ov_secrets: 'opt3' } },
  'cmek-regional-keyring-required': { on: { criticality: 'tier1', host: 'cloudrun', encryption: 'cmek' }, level: 'warn', off: { criticality: 'tier1', host: 'cloudrun', encryption: 'google-managed' } },
  'bigquery-multiregion-not-dr': { on: { criticality: 'tier1', googleData: true }, level: 'warn', off: { criticality: 'tier1', googleData: false } },
  'registry-location-boundary': { on: { criticality: 'tier1', mcpServers: 2 }, level: 'warn', off: { criticality: 'tier2', mcpServers: 2 } },
  'armor-multiregion-tradeoff': { on: { criticality: 'tier1', host: 'cloudrun', sensitivity: 'personal' }, level: 'info', off: { criticality: 'tier1', host: 'cloudrun', sensitivity: 'personal', dataResidency: true } },
  'ge-app-region-compatibility': { on: { callers: 'ge', host: 'runtime', criticality: 'tier1', region: 'europe-west2', dataResidency: true }, level: 'error', off: { callers: 'ge', host: 'runtime', criticality: 'tier1', region: 'europe-west4', dataResidency: true } },
  'model-global-residency-conflict': { on: { modelMode: 'gemini-global', dataResidency: true }, level: 'error', off: { modelMode: 'gemini-payg', dataResidency: true } },
  'ekm-partner-constraint': { on: { encryption: 'ekm', secretsStack: 'hashicorp-vault' }, id: 'ekm-partner-constraint:hcv', level: 'error', off: { encryption: 'cmek', secretsStack: 'hashicorp-vault' } },
  'missing-dependency': { on: { ov_identity: 'defer' }, id: 'missing-dependency:gatewayOut:identity', level: 'error', off: {} },
  'dependency-blocked': { on: { region: 'europe-west8', allowPreview: false, ov_gateway: 'opt3' }, id: 'dependency-blocked:gatewayOut:identity', level: 'error', off: { region: 'europe-west8', ov_gateway: 'opt3' } },
  'ge-needs-runtime': { on: { callers: 'ge', host: 'gke' }, level: 'error', off: { callers: 'ge' } },
  'rt-tier1-sla-gap': { on: { criticality: 'tier1' }, level: 'warn', off: { criticality: 'tier1', host: 'cloudrun' } },
  'eu-uk-ch-residency-exclusion': { on: { region: 'europe-west2', dataResidency: true }, level: 'warn', off: { region: 'europe-west4', dataResidency: true } },
  'memory-region-excluded': { on: { memoryMode: 'memory-bank', region: 'asia-southeast2' }, level: 'warn', off: { memoryMode: 'memory-bank', region: 'asia-southeast1' } },
  'memory-cmek-global-conflict': { on: { host: 'cloudrun', criticality: 'tier1', region: 'asia-east1', memoryMode: 'sessions', ov_memory: 'opt3', encryption: 'cmek' }, level: 'warn', off: { host: 'cloudrun', criticality: 'tier1', region: 'us-central1', memoryMode: 'sessions', ov_memory: 'opt3', encryption: 'cmek' } },
  'memory-residency-ml-processing': { on: { memoryMode: 'memory-bank', dataResidency: true, region: 'asia-east1' }, level: 'warn', off: { memoryMode: 'memory-bank', dataResidency: true, region: 'us-central1' } },
  'memory-auto-promoted-spanner': { on: { host: 'runtime', criticality: 'tier1', memoryMode: 'memory-bank' }, level: 'info', off: { host: 'runtime', criticality: 'tier2', memoryMode: 'memory-bank' } },
  'memory-multiregion-no-dr': { on: { host: 'cloudrun', criticality: 'tier1', memoryMode: 'sessions', ov_memory: 'opt3' }, level: 'warn', off: { host: 'cloudrun', criticality: 'tier1', memoryMode: 'sessions', ov_memory: 'auto' } },
  'state-pair-outside-multiregion-config': { on: { host: 'cloudrun', criticality: 'tier1', memoryMode: 'sessions', dataResidency: true, region: 'europe-west3' }, level: 'warn', off: { host: 'cloudrun', criticality: 'tier1', memoryMode: 'sessions', dataResidency: true, region: 'europe-west4' } },
  'eval-telemetry-prerequisite': { on: { evalMode: 'offline' }, level: 'warn', off: { evalMode: 'manual' } },
  'sandbox-egress-no-allowlist': { on: { sandbox: true }, level: 'warn', off: { sandbox: false } },
  'gateway-region-excluded': { on: { region: 'asia-east2' }, level: 'warn', off: { region: 'asia-east1' } },
  'armor-region-unavailable': { on: { region: 'me-west1', sensitivity: 'personal' }, level: 'warn', off: { region: 'us-central1', sensitivity: 'personal' } },
  'cloudrun-default-sa-risk': { on: { host: 'cloudrun' }, level: 'warn', off: {} },
  'apigee-extproc-unavailable': { on: { toolAccess: 'apigee-checks', host: 'cloudrun' }, level: 'error', off: { toolAccess: 'apigee-proxy', host: 'cloudrun' } },
  'apigee-checks-allows-direct-backend': { on: { toolAccess: 'apigee-checks', mcpServers: 2 }, level: 'warn', off: { toolAccess: 'apigee-proxy', mcpServers: 2 } },
  'apigee-extproc-gw-conflict': { on: { toolAccess: 'apigee-proxy', ov_gateway: 'opt3' }, level: 'warn', off: { toolAccess: 'apigee-proxy', ov_gateway: 'auto' } },
  'apigee-extproc-egress-only': { on: { ov_gateway: 'opt2' }, level: 'warn', off: {} },
  'apigee-backend-only-isolation': { on: { toolAccess: 'apigee-proxy', apis: 1 }, level: 'info', off: { toolAccess: 'direct', apis: 1 } },
  'apigee-backend-identity-and-obo': { on: { toolAccess: 'apigee-proxy', authzModel: 'user-obo', creds: 'user', apis: 1 }, level: 'warn', off: { toolAccess: 'direct', authzModel: 'user-obo', creds: 'user', apis: 1 } },
  'apigee-limits-and-preview-notes': { on: { toolAccess: 'apigee-proxy', allowPreview: false }, level: 'warn', off: { toolAccess: 'apigee-proxy', allowPreview: true } },
  'apigee-no-destinations': { on: { toolAccess: 'apigee-proxy', mcpServers: 0, apis: 0 }, level: 'warn', off: { toolAccess: 'apigee-proxy', mcpServers: 0, apis: 1 } },
  'direct-armor-fail-open': { on: { host: 'cloudrun', sensitivity: 'personal' }, level: 'warn', off: { host: 'cloudrun', sensitivity: 'personal', modelMode: 'external-llm' } },
  'limited-preview': { on: { host: 'cloudrun', ov_gateway: 'opt3', region: 'us-central1' }, id: 'limited-preview:gatewayOut', level: 'warn', off: { host: 'cloudrun' } },
  'model-not-screened': { on: { untrusted: true }, level: 'warn', off: { untrusted: true, modelMode: 'external-llm' } },
  'action-rule-limits': { on: { actions: 'write', enableGovernance: true }, level: 'warn', off: { actions: 'write' } },
  'door-needs-rebuild': { on: { have: ['gatewayOut'], privateDest: true }, level: 'warn', off: { have: ['gatewayOut'] } },
  'ge-a2a-only': { on: { callers: 'ge', framework: 'langgraph' }, level: 'warn', off: { callers: 'ge' } },
  'rollback-binding-trap': { on: {}, level: 'warn', off: { host: 'cloudrun' } },
  'session-data-governance': { on: { sensitivity: 'personal' }, level: 'warn', off: { host: 'cloudrun', memoryMode: 'stateless', sensitivity: 'internal' } },
  'multi-region-runtime-gw-mismatch': { on: { criticality: 'tier1' }, level: 'warn', off: { criticality: 'tier1', host: 'cloudrun' } },
  'non-adk-auth-fallback': { on: { framework: 'langgraph', creds: 'own' }, level: 'info', off: { framework: 'adk', creds: 'own' } },
  'non-adk-guardrails-fallback': { on: { framework: 'crewai', untrusted: true }, level: 'info', off: { framework: 'adk', untrusted: true } },
  'gateway-preview-host': { on: { host: 'gke', ov_gateway: 'opt3', region: 'us-central1' }, level: 'info', off: { host: 'gke' } },
  'no-action-rules': { on: { actions: 'write' }, level: 'info', off: { actions: 'write', enableGovernance: true } },
  'watch-only-first': { on: {}, level: 'info', off: { have: ['gatewayOut'] } },
  'shared-doors': { on: {}, level: 'info', off: { host: 'gke' } },
  'baseline-roles': { on: {}, level: 'info', off: { ov_identity: 'defer' } },
  'org-constraint': { on: {}, level: 'info', off: { host: 'cloudrun' } },
  'destinations-to-list': { on: {}, level: 'info', off: { ov_tools: 'defer' } },
  'preview-in-plan': { on: { actions: 'write', enableGovernance: true }, id: 'preview-in-plan:governance', level: 'info', off: { actions: 'write' } },
  'screening-limits': { on: { sensitivity: 'personal' }, level: 'info', off: { ov_guardrails: 'defer' } },
  'loses-threat-detection': { on: {}, level: 'info', off: { host: 'cloudrun' } },
  'user-sign-in-needs-ui': { on: { creds: 'user' }, level: 'info', off: { creds: 'own' } },
  'vault-region': { on: { creds: 'own' }, level: 'info', off: { creds: 'own', mcpServers: 0 } },
  'outside-model': { on: { modelMode: 'external-llm' }, level: 'info', off: {} },
  'ge-region': { on: { callers: 'ge' }, level: 'info', off: {} },
  'ge-screening': { on: { callers: 'ge', sensitivity: 'personal' }, level: 'info', off: { callers: 'ge' } },
  perimeter: { on: { vpcsc: true }, level: 'info', off: {} },
  'own-keys': { on: { encryption: 'cmek' }, level: 'info', off: {} },
  'hipaa-coverage': { on: { hipaa: true }, level: 'info', off: {} },
  residency: { on: { sensitivity: 'regulated', actions: 'write', enableGovernance: true }, level: 'info', off: { sensitivity: 'personal', actions: 'write', enableGovernance: true } },
  'private-interface-conflict': { on: { privateDest: true }, level: 'info', off: { privateDest: true, host: 'gke' } },
  'no-token-budget': { on: {}, level: 'info', off: { ov_gateway: 'opt2' } },
  'production-quota-cliffs': { on: {}, level: 'info', off: { criticality: 'tier3', host: 'cloudrun' } },
  'byoc-root-ca': { on: { framework: 'custom' }, level: 'info', off: { framework: 'adk' } },
  'llamaindex-preview': { on: { framework: 'llamaindex' }, level: 'info', off: { framework: 'adk' } },
  'deferred-scheduling-placement': { on: {}, level: 'info', off: { framework: 'langgraph' } },
  'model-multiregion-psc': { on: { privateDest: true, modelMode: 'gemini-pt' }, level: 'info', off: { privateDest: false, modelMode: 'gemini-pt' } },
  'claude-entitlement-note': { on: { modelMode: 'model-garden-3p' }, level: 'info', off: {} },
  'hcv-not-documented-geap': { on: { secretsStack: 'hashicorp-vault' }, level: 'info', off: {} },
  'workforce-quota-vs-wif': { on: { idpStack: 'byo-idp' }, level: 'info', off: {} },
  'obo-needs-user-creds': { on: { authzModel: 'user-obo', creds: 'own' }, level: 'warn', off: { authzModel: 'user-obo', creds: 'user' } },
  'obo-on-scheduled-job': { on: { authzModel: 'user-obo', callers: 'jobs' }, level: 'warn', off: { authzModel: 'agent-rbac', callers: 'jobs' } },
  'cloudrun-mcp-auth-note': { on: { mcpServers: 2 }, level: 'info', off: { mcpServers: 0 } },
  'rag-engine-no-residency-error': { on: { ragMode: 'rag-engine', dataResidency: true }, level: 'error', off: { ragMode: 'vertex-ai-search', dataResidency: true } },
  'rag-engine-unsupported-region': { on: { ragMode: 'rag-engine', region: 'asia-southeast2' }, level: 'error', off: { ragMode: 'rag-engine', region: 'europe-west4' } },
  'rag-engine-region-allowlist': { on: { ragMode: 'rag-engine', region: 'us-central1' }, level: 'warn', off: { ragMode: 'rag-engine', region: 'europe-west4' } },
  'obo-vector-acl-gap': { on: { authzModel: 'user-obo', ragMode: 'rag-engine' }, level: 'warn', off: { authzModel: 'user-obo', ragMode: 'vertex-ai-search' } },
  'rag-acl-confused-deputy': { on: { ragMode: 'vertex-ai-search', sensitivity: 'personal' }, level: 'warn', off: { ragMode: 'vertex-ai-search', sensitivity: 'internal' } },
  'google-search-no-private-data': { on: { ragMode: 'google-search', googleData: true }, level: 'warn', off: { ragMode: 'vertex-ai-search', googleData: true } },
  'google-search-untrusted-web': { on: { criticality: 'tier3', ragMode: 'google-search', untrusted: false }, level: 'warn', off: { criticality: 'tier3', ragMode: 'google-search', untrusted: true } },
  'ext-vector-residency': { on: { ragMode: 'byo-vector-external', dataResidency: true }, level: 'warn', off: { ragMode: 'byo-vector', dataResidency: true } },
  'ext-vector-vpcsc': { on: { ragMode: 'byo-vector-external', vpcsc: true }, level: 'warn', off: { ragMode: 'byo-vector', vpcsc: true } },
  'ext-vector-hipaa': { on: { ragMode: 'byo-vector-external', hipaa: true }, level: 'warn', off: { ragMode: 'byo-vector', hipaa: true } },
  'ext-vector-secrets': { on: { ragMode: 'byo-vector-external', ov_secrets: 'defer' }, level: 'warn', off: { ragMode: 'byo-vector-external', ov_secrets: 'auto' } },
  'external-llm-cross-boundary': { on: { modelMode: 'external-llm', dataResidency: true }, level: 'warn', off: { modelMode: 'gemini-payg', dataResidency: true } },
  'oss-eval-online-gap': { on: { evalStack: 'byo-oss-eval', evalMode: 'online-offline' }, level: 'warn', off: { evalStack: 'hybrid-eval', evalMode: 'online-offline' } },
  'oss-eval-judge-boundary': { on: { evalStack: 'byo-oss-eval', modelMode: 'external-llm', dataResidency: true }, level: 'warn', off: { evalStack: 'byo-oss-eval', modelMode: 'gemini-payg', dataResidency: true } },
  'rag-eval-pairing-tip': { on: { ragMode: 'vertex-ai-search', evalMode: 'offline', evalStack: 'gcp-native' }, level: 'info', off: { ragMode: 'vertex-ai-search', evalMode: 'offline', evalStack: 'hybrid-eval' } },
  'online-eval-p4sa-rbac': { on: { evalMode: 'online-offline' }, level: 'info', off: { evalMode: 'offline' } },
  'hitl-on-read-only': { on: { authzModel: 'hitl-policy', actions: 'read' }, level: 'info', off: { authzModel: 'hitl-policy', actions: 'write' } },
  'rag-engine-preview-blocked': { on: { ragMode: 'rag-engine', region: 'us-east1', allowPreview: false, mcpServers: 0 }, level: 'error', off: { ragMode: 'rag-engine', region: 'us-east1', allowPreview: true, mcpServers: 0 } },
  'governance-opt-in-blocked': { on: { host: 'cloudrun', actions: 'write', enableGovernance: true }, level: 'warn', off: { host: 'cloudrun', actions: 'write', enableGovernance: false } },
  'private-vpc-egress': { on: { host: 'cloudrun', privateDest: true }, level: 'info', off: { host: 'cloudrun', privateDest: false } },
  'unavailable-override': { on: { region: 'asia-east2', ov_gateway: 'opt3' }, id: 'unavailable-override:gateway:gw-managed', level: 'error', off: { region: 'asia-east2', ov_gateway: 'auto' } },
};

for (const name of CHECK_IDS) {
  test(`${name}: fires on its condition and not beside it`, () => {
    const condition = CONDITIONS[name];
    assert.ok(condition, `no condition written for ${name}`);
    const id = condition.id ?? name;
    const found = checksFor(condition.on).find((check) => check.id === id);
    assert.ok(found, `${id} not raised; got ${ids(checksFor(condition.on)).join(', ')}`);
    assert.equal(found.level, condition.level);
    assert.ok(!ids(checksFor(condition.off)).some((other) => family(other) === name && other === id), `${id} raised without its condition`);
  });
}

test('v3 targeted assertions: EKM warn note, ADK vs non-ADK telemetry, eu UK/CH, Memory Bank ML residency', () => {
  const ekmWarn = checksFor({ encryption: 'ekm' }).find((c) => c.id === 'ekm-partner-constraint');
  assert.ok(ekmWarn && ekmWarn.level === 'warn');
  assert.ok(ekmWarn.sources.includes('kms-ekm-services'));

  const evalAdk = checksFor({ framework: 'adk', evalMode: 'offline' }).find((c) => c.id === 'eval-telemetry-prerequisite');
  const evalLang = checksFor({ framework: 'langgraph', evalMode: 'online-offline', siemStack: 'byo-siem' }).find((c) => c.id === 'eval-telemetry-prerequisite');
  assert.ok(evalAdk && /OTEL_SEMCONV_STABILITY_OPT_IN/.test(evalAdk.text));
  assert.ok(evalLang && /telemetry\.googleapis\.com/.test(evalLang.text));

  const chCheck = checksFor({ region: 'europe-west6', criticality: 'tier1' }).find((c) => c.id === 'eu-uk-ch-residency-exclusion');
  assert.ok(chCheck && chCheck.fixes[0]?.patch.region === 'europe-west4');

  const geMismatch = checksFor({ callers: 'ge', region: 'asia-northeast1' }).find((c) => c.id === 'ge-region:mismatch');
  assert.ok(geMismatch && geMismatch.level === 'warn' && geMismatch.fixes[0]?.patch.region === 'us-central1');
  assert.ok(!checksFor({ memoryMode: 'memory-bank', dataResidency: true, region: 'europe-west4' }).some((c) => c.id === 'memory-residency-ml-processing'));
});

test('every check id in CHECK_IDS has a condition and sweep raises no unknown check', () => {
  assert.deepEqual(Object.keys(CONDITIONS).sort(), [...CHECK_IDS].sort());
  const seen = new Set();
  for (const inputs of sweep(2000)) for (const check of evaluate(inputs).checks) seen.add(family(check.id));
  for (const id of seen) assert.ok(CHECK_IDS.includes(id), `unknown check ${id}`);
});

test('checks are sorted problems, warnings, notes with unique ids and valid sources', () => {
  const order = { error: 0, warn: 1, info: 2 };
  for (const inputs of sweep(2000)) {
    const { checks } = evaluate(inputs);
    const levels = checks.map((check) => order[check.level]);
    assert.deepEqual([...levels].sort((a, b) => a - b), levels);
    assert.equal(new Set(ids(checks)).size, checks.length, `duplicate ids: ${ids(checks).join(', ')}`);
    for (const check of checks) {
      assert.ok(check.title && check.text, check.id);
      assert.ok(check.sources.length > 0, `${check.id} has no source`);
      for (const id of check.sources) assert.ok(SOURCES[id], `${check.id}: unknown source ${id}`);
      for (const fix of check.fixes) assert.ok(fix.label && Object.keys(fix.patch).length > 0, `${check.id}: empty fix`);
    }
  }
});

test('the first fix of every check removes that check (A15)', () => {
  let fixes = 0;
  for (const inputs of [...sweep(3000), ...Object.values(CONDITIONS).map((c) => ({ ...DEFAULT_INPUTS, ...c.on }))]) {
    for (const check of evaluate(inputs).checks) {
      const fix = check.fixes[0];
      if (!fix) continue;
      const after = evaluate(sanitize({ ...inputs, ...fix.patch }));
      assert.ok(!ids(after.checks).includes(check.id), `"${fix.label}" ${JSON.stringify(fix.patch)} did not remove ${check.id} for ${JSON.stringify(inputs)}`);
      fixes++;
    }
  }
  assert.ok(fixes > 100);
});

test('Batch 1 regressions: F-01, F-02, F-03, F-04, F-06, F-10, F-11, F-12, F-13, F-14, F-20', () => {
  // F-01: Preview region with allowPreview=false produces zero dependency-blocked errors
  const f01 = checksFor({ host: 'runtime', framework: 'adk', region: 'europe-west6', creds: 'own', allowPreview: false });
  assert.equal(f01.some((c) => c.id.startsWith('dependency-blocked')), false);

  // F-02: armor-region-unavailable fires even on internal/trusted when guardrails are recommended
  const f02 = checksFor({ region: 'europe-west6', sensitivity: 'internal', untrusted: false });
  assert.ok(f02.some((c) => c.id === 'armor-region-unavailable'));

  // F-03: governance-opt-in-blocked on Cloud Run with write + enableGovernance
  const f03 = checksFor({ host: 'cloudrun', actions: 'write', enableGovernance: true });
  const govBlocked = f03.find((c) => c.id === 'governance-opt-in-blocked');
  assert.ok(govBlocked && govBlocked.fixes.length >= 2);

  // F-04: unavailable-override fires across non-gateway pillars too
  const f04Eval = checksFor({ host: 'cloudrun', ov_eval: 'opt2' });
  assert.ok(f04Eval.some((c) => c.id.startsWith('unavailable-override:eval:')));
  const f04Mem = checksFor({ region: 'australia-southeast2', memoryMode: 'memory-bank', ov_memory: 'opt1' });
  assert.ok(f04Mem.some((c) => c.id.startsWith('unavailable-override:memory:')));

  // F-06: single-region Cloud Run + sessions + CMEK raises zero warnings/errors for CMEK conflict
  const f06 = checksFor({ host: 'cloudrun', multiRegion: 'single', region: 'us-central1', memoryMode: 'sessions', encryption: 'cmek' });
  assert.equal(f06.some((c) => c.id === 'memory-cmek-global-conflict'), false);

  // F-10: rag-engine Preview gate emits error with 3 actionable fixes
  const f10 = checksFor({ ragMode: 'rag-engine', region: 'us-east1', allowPreview: false, mcpServers: 0 });
  const ragBlocked = f10.find((c) => c.id === 'rag-engine-preview-blocked');
  assert.ok(ragBlocked && ragBlocked.level === 'error' && ragBlocked.fixes.length === 3);

  // F-11: manual eval + byo-siem emits zero limited-preview:telemetry warnings
  const f11 = checksFor({ host: 'other', siemStack: 'byo-siem', evalMode: 'manual' });
  assert.equal(f11.some((c) => c.id === 'limited-preview:telemetry'), false);

  // F-12: deferring eval / tools suppresses downstream eval-telemetry-prerequisite and rag-* checks
  const f12Eval = checksFor({ evalMode: 'offline', ov_eval: 'defer' });
  assert.equal(f12Eval.some((c) => c.id === 'eval-telemetry-prerequisite'), false);
  const f12Tools = checksFor({ ragMode: 'rag-engine', dataResidency: true, ov_tools: 'defer' });
  assert.equal(f12Tools.some((c) => c.id.startsWith('rag-')), false);

  // F-13: hcv-not-documented-geap follows effective secrets option (ov_secrets)
  const f13 = checksFor({ host: 'cloudrun', secretsStack: 'gcp-native', ov_secrets: 'opt3' });
  assert.ok(f13.some((c) => c.id === 'hcv-not-documented-geap'));

  // F-14: private-vpc-egress fires across non-Runtime hosts
  for (const host of ['cloudrun', 'gke', 'other']) {
    const f14 = checksFor({ host, privateDest: true });
    assert.ok(f14.some((c) => c.id === 'private-vpc-egress'), `missing private-vpc-egress for ${host}`);
  }

  // F-20: sandbox-egress-no-allowlist cites sb-no-inside-audit
  const f20 = checksFor({ sandbox: true }).find((c) => c.id === 'sandbox-egress-no-allowlist');
  assert.ok(f20 && f20.sources.includes('sb-no-inside-audit'));

  // v3.5: OSS eval offline CI does not false-trigger eval-telemetry-prerequisite
  const ossOffline = checksFor({ evalStack: 'byo-oss-eval', evalMode: 'offline' });
  assert.equal(ossOffline.some((c) => c.id === 'eval-telemetry-prerequisite'), false);

  // v3.6: Auto-promoted Spanner on multi-region Runtime suppresses stale Memory Bank/Sessions warnings and adds promotion note
  const promotedMem = checksFor({ host: 'runtime', criticality: 'tier1', memoryMode: 'memory-bank', region: 'asia-east1', dataResidency: true, sensitivity: 'regulated' });
  assert.equal(promotedMem.some((c) => c.id === 'memory-residency-ml-processing'), false);
  assert.equal(promotedMem.some((c) => c.id === 'session-data-governance'), false);
  assert.ok(promotedMem.some((c) => c.id === 'memory-auto-promoted-spanner'));

  // v3.6.2: destinations-to-list uses Agent Registry wording consistently
  const regCheck = checksFor({ mcpServers: 2 }).find((c) => c.id === 'destinations-to-list');
  assert.ok(regCheck && /to register$/.test(regCheck.title) && /registered in Agent Registry/.test(regCheck.text));

  // AuthZ model checks & mutual exclusion with rag-acl-confused-deputy
  const oboRagGap = checksFor({ authzModel: 'user-obo', creds: 'user', ragMode: 'byo-vector', sensitivity: 'regulated' });
  assert.ok(oboRagGap.some((c) => c.id === 'obo-vector-acl-gap'));
  assert.equal(oboRagGap.some((c) => c.id === 'rag-acl-confused-deputy'), false);

  const oboFixRag = checksFor({ authzModel: 'user-obo', creds: 'user', ragMode: 'vertex-ai-search', sensitivity: 'regulated' });
  assert.equal(oboFixRag.some((c) => c.id === 'obo-vector-acl-gap'), false);
  assert.ok(oboFixRag.some((c) => c.id === 'rag-acl-confused-deputy'));

  // v3.9: hitl-policy suppresses no-action-rules; unsupported RAG Engine regions never say Preview; ge-screening notes Runtime SLA exclusion
  const hitlWrite = checksFor({ authzModel: 'hitl-policy', actions: 'write', enableGovernance: false });
  assert.equal(hitlWrite.some((c) => c.id === 'no-action-rules'), false);

  const ragUnsup = checksFor({ ragMode: 'rag-engine', region: 'asia-southeast2', allowPreview: false });
  assert.ok(ragUnsup.some((c) => c.id === 'rag-engine-unsupported-region'));
  assert.equal(ragUnsup.some((c) => c.id === 'rag-engine-preview-blocked'), false);
  assert.equal(ragUnsup.some((c) => c.id === 'rag-engine-region-allowlist'), false);

  const ragPrevWithMcp = checksFor({ ragMode: 'rag-engine', region: 'us-east1', allowPreview: false, mcpServers: 2 });
  assert.ok(ragPrevWithMcp.some((c) => c.id === 'rag-engine-preview-blocked'));

  const geScreen = checksFor({ callers: 'ge', sensitivity: 'personal' }).find((c) => c.id === 'ge-screening');
  assert.ok(geScreen && /excludes Agent Runtime/.test(geScreen.text) && geScreen.sources.includes('ha-ge-sla-rt-exclusion'));

  // Round 4 P1-4 (#607): multi-region Tier 1 across Cloud Run, GKE, and Outside GCP auto-promotes Spanner/Firestore; manual override to Sessions/single-region Memory Bank raises memory-multiregion-no-dr with 1-click fix.
  for (const host of /** @type {const} */ (['cloudrun', 'gke', 'other'])) {
    const promoted = evaluate({ ...DEFAULT_INPUTS, host, criticality: 'tier1', multiRegion: 'multi', dataResidency: true, encryption: 'ekm', memoryMode: 'sessions' });
    assert.equal(promoted.pillars.memory.selectedOption.id, 'mem-external-spanner', `expected auto-promoted Spanner/Firestore on Tier 1 ${host}`);
    assert.ok(promoted.checks.some((c) => c.id === 'memory-auto-promoted-spanner'), `expected promotion note on Tier 1 ${host}`);
    assert.equal(promoted.checks.some((c) => c.id === 'memory-multiregion-no-dr'), false);

    const overridden = evaluate({ ...DEFAULT_INPUTS, host, criticality: 'tier1', multiRegion: 'multi', dataResidency: true, encryption: 'ekm', memoryMode: 'sessions', ov_memory: 'opt3' });
    const warn = overridden.checks.find((c) => c.id === 'memory-multiregion-no-dr');
    assert.ok(warn && warn.level === 'warn', `expected memory-multiregion-no-dr warning on overridden ${host}`);
    assert.deepEqual(warn.fixes[0]?.patch, { memoryMode: 'external-dr', ov_memory: 'auto' });
  }

  // #628: state-pair-outside-multiregion-config warns when dataResidency + external-dr uses a non-covered region pair, with hub-region fix.
  const euPairOut = evaluate({ ...DEFAULT_INPUTS, host: 'cloudrun', criticality: 'tier1', multiRegion: 'multi', region: 'europe-west3', dataResidency: true, memoryMode: 'sessions' });
  const euPairWarn = euPairOut.checks.find((c) => c.id === 'state-pair-outside-multiregion-config');
  assert.ok(euPairWarn && euPairWarn.level === 'warn');
  assert.deepEqual(euPairWarn.fixes[0]?.patch, { region: 'europe-west4' });

  const usPairOut = evaluate({ ...DEFAULT_INPUTS, host: 'cloudrun', criticality: 'tier1', multiRegion: 'multi', region: 'us-west1', dataResidency: true, memoryMode: 'sessions' });
  const usPairWarn = usPairOut.checks.find((c) => c.id === 'state-pair-outside-multiregion-config');
  assert.ok(usPairWarn && usPairWarn.level === 'warn');
  assert.deepEqual(usPairWarn.fixes[0]?.patch, { region: 'us-central1' });
});

test('v3.10: toolAccess checks for ext_proc availability, backend isolation, OBO pass-through, and Apigee limits', () => {
  const extPrevBlocked = checksFor({ toolAccess: 'apigee-checks', region: 'europe-west8', allowPreview: false });
  assert.ok(extPrevBlocked.some((c) => c.id === 'apigee-extproc-unavailable' && c.level === 'error'));

  const proxyRbac = checksFor({ toolAccess: 'apigee-proxy', apis: 1, authzModel: 'agent-rbac' });
  const idInfo = proxyRbac.find((c) => c.id === 'apigee-backend-identity-and-obo');
  const isoInfo = proxyRbac.find((c) => c.id === 'apigee-backend-only-isolation');
  assert.ok(idInfo && idInfo.level === 'info' && /proxy service account/i.test(idInfo.text));
  assert.ok(isoInfo && isoInfo.sources.includes('c-apigee-backend-only'));

  const sw1 = checksFor({ toolAccess: 'apigee-proxy', region: 'europe-southwest1', apis: 1 });
  const sw1Warn = sw1.find((c) => c.id === 'apigee-limits-and-preview-notes');
  assert.ok(sw1Warn && sw1Warn.level === 'warn' && /europe-southwest1/.test(sw1Warn.text));

  const extLimits = checksFor({ toolAccess: 'apigee-checks', mcpServers: 2 }).find((c) => c.id === 'apigee-limits-and-preview-notes');
  assert.ok(extLimits && extLimits.level === 'info' && /four authorization policies/.test(extLimits.text));

  // Round 1 regressions: unavailable ext_proc does not fire direct-backend warn; 405 GET SSE wording; Preview sync off-Runtime; extension processor wording
  const unavailCr = checksFor({ host: 'cloudrun', toolAccess: 'apigee-checks', apis: 1 });
  assert.equal(unavailCr.some((c) => c.id === 'apigee-checks-allows-direct-backend'), false);
  const unavailAs = checksFor({ region: 'asia-southeast2', toolAccess: 'apigee-checks', apis: 1 });
  assert.equal(unavailAs.some((c) => c.id === 'apigee-checks-allows-direct-backend'), false);

  const vpcscProxy = checksFor({ region: 'europe-southwest1', allowPreview: false, vpcsc: true, toolAccess: 'apigee-proxy', apis: 1 });
  const vpcscLim = vpcscProxy.find((c) => c.id === 'apigee-limits-and-preview-notes');
  assert.ok(vpcscLim && /405/.test(vpcscLim.text) && /Server-Sent Events \(SSE\)/.test(vpcscLim.text) && !/do not stay open/.test(vpcscLim.text));

  const crPreviewOff = checksFor({ host: 'cloudrun', toolAccess: 'apigee-proxy', apis: 1, allowPreview: false });
  assert.ok(crPreviewOff.some((c) => c.id === 'apigee-limits-and-preview-notes' && c.level === 'warn' && /Agent Registry/.test(c.text)));

  const extOnly = checksFor({ ov_gateway: 'opt2' }).find((c) => c.id === 'apigee-extproc-egress-only');
  assert.ok(extOnly && /extension processor/.test(extOnly.text) && !/external processor/.test(extOnly.text));
});

test('v3.10 Round 2: location scope and multi-region checks fire accurately with clean fixes', () => {
  const resGlobalErr = checksFor({ dataResidency: true, creds: 'own', ov_secrets: 'opt3', evalMode: 'online-offline' });
  const rbg = resGlobalErr.find((c) => c.id === 'residency-blocks-global-services');
  assert.ok(rbg && rbg.level === 'error' && /Secret Manager/.test(rbg.text));
  assert.ok(rbg.fixes.length > 0 && rbg.fixes[0]?.patch.ov_secrets === 'auto');

  const resMixedErr = checksFor({ criticality: 'tier1', dataResidency: true, creds: 'own', ov_secrets: 'opt3', actions: 'write', enableGovernance: true, evalMode: 'online-offline' });
  const rbgSec = resMixedErr.find((c) => c.id === 'residency-blocks-global-services:secrets');
  assert.ok(rbgSec && rbgSec.level === 'error' && rbgSec.fixes[0]?.patch.ov_secrets === 'auto');
  assert.ok(resMixedErr.some((c) => c.id === 'residency-blocks-global-services' && c.level === 'warn'));

  const resGovWarn = checksFor({ dataResidency: true, actions: 'write', enableGovernance: true });
  const rbw = resGovWarn.find((c) => c.id === 'residency-blocks-global-services');
  assert.ok(rbw && rbw.level === 'warn' && rbw.sources.includes('gov-ml-processing'));
  assert.equal(rbw.sources.includes('log-global-no-resiliency'), false);

  const kmReq = checksFor({ criticality: 'tier1', host: 'cloudrun', encryption: 'cmek' });
  const kmCheck = kmReq.find((c) => c.id === 'cmek-regional-keyring-required');
  assert.ok(kmCheck && kmCheck.level === 'warn' && kmCheck.sources.includes('kms-exact-same-location'));

  const kmGlobalSecReq = checksFor({ criticality: 'tier1', host: 'cloudrun', encryption: 'cmek', ov_secrets: 'opt2' });
  const kmGlobalSecCheck = kmGlobalSecReq.find((c) => c.id === 'cmek-regional-keyring-required');
  assert.ok(kmGlobalSecCheck && kmGlobalSecCheck.level === 'warn' && kmGlobalSecCheck.sources.includes('kms-secret-cmek-global') && /global Cloud KMS key/.test(kmGlobalSecCheck.text));

  const bqDr = checksFor({ criticality: 'tier1', googleData: true });
  assert.ok(bqDr.some((c) => c.id === 'bigquery-multiregion-not-dr' && c.level === 'warn' && c.sources.includes('bq-multiregion-no-ha')));
  const bqRegional = checksFor({ criticality: 'tier1', googleData: true, region: 'asia-southeast1' });
  assert.equal(bqRegional.some((c) => c.id === 'bigquery-multiregion-not-dr'), false);

  const regBound = checksFor({ criticality: 'tier1', mcpServers: 2 });
  assert.ok(regBound.some((c) => c.id === 'registry-location-boundary' && c.level === 'warn' && c.sources.includes('reg-google-mcp-global-only')));

  const armTradeoff = checksFor({ criticality: 'tier1', host: 'cloudrun', sensitivity: 'personal' });
  assert.ok(armTradeoff.some((c) => c.id === 'armor-multiregion-tradeoff' && c.level === 'info' && c.sources.includes('arm-no-global-ops')));

  const geUkErr = checksFor({ callers: 'ge', host: 'runtime', criticality: 'tier1', region: 'europe-west2', dataResidency: true });
  assert.ok(geUkErr.some((c) => c.id === 'ge-app-region-compatibility' && c.level === 'error'));

  const geApacWarn = checksFor({ callers: 'ge', host: 'runtime', criticality: 'tier1', region: 'asia-southeast1' });
  assert.ok(geApacWarn.some((c) => c.id === 'ge-app-region-compatibility' && c.level === 'warn'));
});
