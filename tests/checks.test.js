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
  'cmek-multiregion-conflict': { on: { criticality: 'tier1', cmek: true }, level: 'error', off: { criticality: 'tier1', cmek: true, multiRegion: 'single' } },
  'missing-dependency': { on: { ov_identity: 'defer' }, id: 'missing-dependency:gatewayOut:identity', level: 'error', off: {} },
  'dependency-blocked': { on: { region: 'europe-west8', allowPreview: false, ov_gateway: 'opt1' }, id: 'dependency-blocked:gatewayOut:identity', level: 'error', off: { region: 'europe-west8', ov_gateway: 'opt1' } },
  'ge-needs-runtime': { on: { callers: 'ge', host: 'gke' }, level: 'error', off: { callers: 'ge' } },
  'rt-tier1-sla-gap': { on: { criticality: 'tier1' }, level: 'warn', off: { criticality: 'tier1', host: 'cloudrun' } },
  'gateway-region-excluded': { on: { region: 'asia-east2' }, level: 'warn', off: { region: 'asia-east1' } },
  'armor-region-unavailable': { on: { region: 'me-west1', sensitivity: 'personal' }, level: 'warn', off: { region: 'us-central1', sensitivity: 'personal' } },
  'cloudrun-default-sa-risk': { on: { host: 'cloudrun' }, level: 'warn', off: {} },
  'apigee-extproc-egress-only': { on: { ov_gateway: 'opt2' }, level: 'warn', off: {} },
  'direct-armor-fail-open': { on: { host: 'cloudrun', sensitivity: 'personal' }, level: 'warn', off: { host: 'cloudrun', sensitivity: 'personal', model: 'external' } },
  'limited-preview': { on: { host: 'cloudrun', ov_gateway: 'opt3', region: 'us-central1' }, id: 'limited-preview:gatewayOut', level: 'warn', off: { host: 'cloudrun' } },
  'model-not-screened': { on: { untrusted: true }, level: 'warn', off: { untrusted: true, model: 'external' } },
  'action-rule-limits': { on: { actions: 'write', enableGovernance: true }, level: 'warn', off: { actions: 'write' } },
  'door-needs-rebuild': { on: { have: ['gatewayOut'], privateDest: true }, level: 'warn', off: { have: ['gatewayOut'] } },
  'ge-a2a-only': { on: { callers: 'ge', framework: 'langgraph' }, level: 'warn', off: { callers: 'ge' } },
  'non-adk-auth-fallback': { on: { framework: 'langgraph', creds: 'own' }, level: 'info', off: { framework: 'adk', creds: 'own' } },
  'non-adk-guardrails-fallback': { on: { framework: 'crewai', untrusted: true }, level: 'info', off: { framework: 'adk', untrusted: true } },
  'gateway-preview-host': { on: { host: 'gke', ov_gateway: 'opt3', region: 'us-central1' }, level: 'info', off: { host: 'gke' } },
  'no-action-rules': { on: { actions: 'write' }, level: 'info', off: { actions: 'write', enableGovernance: true } },
  'watch-only-first': { on: {}, level: 'info', off: { have: ['gatewayOut'] } },
  'shared-doors': { on: {}, level: 'info', off: { host: 'gke' } },
  'baseline-roles': { on: {}, level: 'info', off: { ov_identity: 'defer' } },
  'org-constraint': { on: {}, level: 'info', off: { host: 'cloudrun' } },
  'destinations-to-list': { on: {}, level: 'info', off: { ov_catalog: 'defer' } },
  'preview-in-plan': { on: { actions: 'write', enableGovernance: true }, id: 'preview-in-plan:governance', level: 'info', off: { actions: 'write' } },
  'screening-limits': { on: { sensitivity: 'personal' }, level: 'info', off: { ov_guardrails: 'defer' } },
  'loses-threat-detection': { on: {}, level: 'info', off: { host: 'cloudrun' } },
  'user-sign-in-needs-ui': { on: { creds: 'user' }, level: 'info', off: { creds: 'own' } },
  'vault-region': { on: { creds: 'own' }, level: 'info', off: { creds: 'own', mcpServers: 0 } },
  'outside-model': { on: { model: 'external' }, level: 'info', off: {} },
  'ge-region': { on: { callers: 'ge' }, level: 'info', off: {} },
  'ge-screening': { on: { callers: 'ge', sensitivity: 'personal' }, level: 'info', off: { callers: 'ge' } },
  perimeter: { on: { vpcsc: true }, level: 'info', off: {} },
  'own-keys': { on: { cmek: true }, level: 'info', off: {} },
  'hipaa-coverage': { on: { hipaa: true }, level: 'info', off: {} },
  residency: { on: { sensitivity: 'regulated', actions: 'write', enableGovernance: true }, level: 'info', off: { sensitivity: 'personal', actions: 'write', enableGovernance: true } },
  'private-interface-conflict': { on: { privateDest: true }, level: 'info', off: { privateDest: true, host: 'gke' } },
  'rollback-binding-trap': { on: {}, level: 'warn', off: { host: 'cloudrun' } },
  'session-data-governance': { on: { sensitivity: 'personal' }, level: 'warn', off: { sensitivity: 'internal' } },
  'no-token-budget': { on: {}, level: 'info', off: { ov_gateway: 'opt2' } },
  'production-quota-cliffs': { on: {}, level: 'info', off: { criticality: 'tier3', host: 'cloudrun' } },
  'byoc-root-ca': { on: { framework: 'custom' }, level: 'info', off: { framework: 'adk' } },
  'multi-region-runtime-gw-mismatch': { on: { criticality: 'tier1' }, level: 'warn', off: { criticality: 'tier1', host: 'cloudrun' } },
  'llamaindex-preview': { on: { framework: 'llamaindex' }, level: 'info', off: { framework: 'adk' } },
  'deferred-scheduling-placement': { on: {}, level: 'info', off: { framework: 'langgraph' } },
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
  assert.ok(fixes > 500);
});
