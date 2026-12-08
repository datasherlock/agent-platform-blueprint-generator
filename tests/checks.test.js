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
  'cmek-multiregion-conflict': { on: { criticality: 'tier1', encryption: 'cmek' }, level: 'error', off: { criticality: 'tier1', encryption: 'cmek', multiRegion: 'single' } },
  'model-global-residency-conflict': { on: { modelMode: 'gemini-global', dataResidency: true }, level: 'error', off: { modelMode: 'gemini-payg', dataResidency: true } },
  'ekm-partner-constraint': { on: { encryption: 'ekm', secretsStack: 'hashicorp-vault' }, id: 'ekm-partner-constraint:hcv', level: 'error', off: { encryption: 'cmek', secretsStack: 'hashicorp-vault' } },
  'missing-dependency': { on: { ov_identity: 'defer' }, id: 'missing-dependency:gatewayOut:identity', level: 'error', off: {} },
  'dependency-blocked': { on: { region: 'europe-west8', allowPreview: false, ov_gateway: 'opt1' }, id: 'dependency-blocked:gatewayOut:identity', level: 'error', off: { region: 'europe-west8', ov_gateway: 'opt1' } },
  'ge-needs-runtime': { on: { callers: 'ge', host: 'gke' }, level: 'error', off: { callers: 'ge' } },
  'rt-tier1-sla-gap': { on: { criticality: 'tier1' }, level: 'warn', off: { criticality: 'tier1', host: 'cloudrun' } },
  'eu-uk-ch-residency-exclusion': { on: { region: 'europe-west2', dataResidency: true }, level: 'warn', off: { region: 'europe-west4', dataResidency: true } },
  'memory-region-excluded': { on: { memoryMode: 'memory-bank', region: 'asia-southeast2' }, level: 'warn', off: { memoryMode: 'memory-bank', region: 'asia-southeast1' } },
  'memory-cmek-global-conflict': { on: { host: 'cloudrun', memoryMode: 'sessions', encryption: 'cmek' }, level: 'warn', off: { host: 'cloudrun', memoryMode: 'stateless', encryption: 'cmek' } },
  'memory-residency-ml-processing': { on: { memoryMode: 'memory-bank', dataResidency: true, region: 'asia-east1' }, level: 'warn', off: { memoryMode: 'memory-bank', dataResidency: true, region: 'us-central1' } },
  'eval-telemetry-prerequisite': { on: { evalMode: 'offline' }, level: 'warn', off: { evalMode: 'manual' } },
  'sandbox-egress-no-allowlist': { on: { sandbox: true }, level: 'warn', off: { sandbox: false } },
  'gateway-region-excluded': { on: { region: 'asia-east2' }, level: 'warn', off: { region: 'asia-east1' } },
  'armor-region-unavailable': { on: { region: 'me-west1', sensitivity: 'personal' }, level: 'warn', off: { region: 'us-central1', sensitivity: 'personal' } },
  'cloudrun-default-sa-risk': { on: { host: 'cloudrun' }, level: 'warn', off: {} },
  'apigee-extproc-egress-only': { on: { ov_gateway: 'opt2' }, level: 'warn', off: {} },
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
  'cloudrun-mcp-auth-note': { on: { mcpServers: 2 }, level: 'info', off: { mcpServers: 0 } },
  'rag-engine-no-residency-error': { on: { ragMode: 'rag-engine', dataResidency: true }, level: 'error', off: { ragMode: 'vertex-ai-search', dataResidency: true } },
  'rag-engine-region-allowlist': { on: { ragMode: 'rag-engine', region: 'us-central1' }, level: 'warn', off: { ragMode: 'rag-engine', region: 'europe-west4' } },
  'rag-acl-confused-deputy': { on: { ragMode: 'vertex-ai-search', sensitivity: 'personal' }, level: 'warn', off: { ragMode: 'vertex-ai-search', sensitivity: 'internal' } },
  'google-search-no-private-data': { on: { ragMode: 'google-search', googleData: true }, level: 'warn', off: { ragMode: 'vertex-ai-search', googleData: true } },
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
