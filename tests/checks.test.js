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

test('the default plan gives exactly the six notes of SPEC 9.3: no problems, no warnings', () => {
  const checks = checksFor();
  assert.deepEqual(ids(checks), ['watch-only-first', 'shared-doors', 'baseline-roles', 'org-constraint', 'destinations-to-list', 'loses-threat-detection']);
  assert.ok(checks.every((check) => check.level === 'info'));
});

/**
 * One condition per check id: the inputs that raise it, its level, and inputs just beside them that do not.
 * @type {Record<string, { on: Partial<Inputs>, id?: string, level: 'error'|'warn'|'info', off: Partial<Inputs> }>}
 */
const CONDITIONS = {
  'missing-dependency': { on: { ov_identity: 'off' }, id: 'missing-dependency:gatewayOut:identity', level: 'error', off: {} },
  'dependency-blocked': { on: { region: 'europe-west8', allowPreview: false }, id: 'dependency-blocked:gatewayOut:identity', level: 'error', off: { region: 'europe-west8' } },
  'screening-reads-nothing': { on: { callers: 'jobs', mcpServers: 0, ov_armor: 'on' }, level: 'error', off: { callers: 'jobs', ov_armor: 'on' } },
  'ge-needs-runtime': { on: { callers: 'ge', host: 'gke' }, level: 'error', off: { callers: 'ge' } },
  'wanted-blocked': { on: { region: 'asia-east2' }, id: 'wanted-blocked:gatewayOut', level: 'warn', off: { region: 'asia-east1' } },
  'limited-preview': { on: { host: 'cloudrun' }, id: 'limited-preview:gatewayOut', level: 'warn', off: { host: 'gke' } },
  'open-egress': { on: { sensitivity: 'personal', ov_gatewayOut: 'off' }, level: 'warn', off: { ov_gatewayOut: 'off' } },
  'shared-account': { on: { ov_identity: 'off' }, level: 'warn', off: { ov_identity: 'off', env: 'trying' } },
  'no-own-identity': { on: { host: 'gke', ov_identity: 'off' }, level: 'warn', off: { ov_identity: 'off' } },
  'no-screening': { on: { sensitivity: 'regulated', ov_armor: 'off' }, level: 'warn', off: { sensitivity: 'regulated' } },
  'screening-cannot-help': { on: { sensitivity: 'regulated', callers: 'jobs', mcpServers: 0 }, level: 'warn', off: { sensitivity: 'regulated', callers: 'jobs' } },
  'model-not-screened': { on: { untrusted: true }, level: 'warn', off: { untrusted: true, model: 'external' } },
  'front-door-empty': { on: { ov_gatewayIn: 'on' }, level: 'warn', off: { ov_gatewayIn: 'on', sensitivity: 'personal' } },
  'no-vault': { on: { creds: 'own', ov_auth: 'off' }, level: 'warn', off: { creds: 'own' } },
  'action-rule-limits': { on: { actions: 'write', ov_governance: 'on' }, level: 'warn', off: { actions: 'write' } },
  'door-needs-rebuild': { on: { have: ['gatewayOut'], privateDest: true }, level: 'warn', off: { have: ['gatewayOut'] } },
  'ge-a2a-only': { on: { callers: 'ge', framework: 'langgraph' }, level: 'warn', off: { callers: 'ge' } },
  'watch-only-first': { on: {}, level: 'info', off: { have: ['gatewayOut'] } },
  'shared-doors': { on: {}, level: 'info', off: { host: 'gke' } },
  'baseline-roles': { on: {}, level: 'info', off: { env: 'trying', mcpServers: 0 } },
  'no-identity-later': { on: { env: 'trying', mcpServers: 0 }, level: 'info', off: {} },
  'door-later': { on: { mcpServers: 0 }, level: 'info', off: {} },
  'org-constraint': { on: {}, level: 'info', off: { mcpServers: 0 } },
  'destinations-to-list': { on: {}, level: 'info', off: { ov_registry: 'off' } },
  'preview-in-plan': { on: { actions: 'write', ov_governance: 'on' }, id: 'preview-in-plan:governance', level: 'info', off: { actions: 'write' } },
  'no-action-rules': { on: { actions: 'write' }, level: 'info', off: { actions: 'write', ov_governance: 'on' } },
  'screening-limits': { on: { sensitivity: 'personal' }, level: 'info', off: {} },
  'loses-threat-detection': { on: {}, level: 'info', off: { mcpServers: 0 } },
  'telemetry-setup': { on: { framework: 'langgraph' }, level: 'info', off: {} },
  'user-sign-in-needs-ui': { on: { creds: 'user' }, level: 'info', off: { creds: 'own' } },
  'vault-region': { on: { creds: 'own' }, level: 'info', off: { creds: 'own', mcpServers: 0 } },
  'outside-model': { on: { model: 'external' }, level: 'info', off: {} },
  'ge-region': { on: { callers: 'ge' }, level: 'info', off: {} },
  'ge-screening': { on: { callers: 'ge', sensitivity: 'personal' }, level: 'info', off: { callers: 'ge' } },
  perimeter: { on: { vpcsc: true }, level: 'info', off: {} },
  'own-keys': { on: { cmek: true }, level: 'info', off: {} },
  'hipaa-coverage': { on: { hipaa: true }, level: 'info', off: {} },
  residency: { on: { sensitivity: 'regulated', actions: 'write', ov_governance: 'on' }, level: 'info', off: { sensitivity: 'personal', actions: 'write', ov_governance: 'on' } },
  'private-interface-conflict': { on: { privateDest: true }, level: 'info', off: { privateDest: true, host: 'gke' } },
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

test('every check id in SPEC 9 has a condition here, and nothing else is raised by the sweep', () => {
  assert.deepEqual(Object.keys(CONDITIONS).sort(), [...CHECK_IDS].sort());
  const seen = new Set();
  for (const inputs of sweep(3000)) for (const check of evaluate(inputs).checks) seen.add(family(check.id));
  for (const id of seen) assert.ok(CHECK_IDS.includes(id), `unknown check ${id}`);
});

test('checks are sorted problems, warnings, notes; each has a title, text and known sources; ids are unique', () => {
  const order = { error: 0, warn: 1, info: 2 };
  for (const inputs of sweep(3000)) {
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
  const families = new Set();
  for (const inputs of [...sweep(6000), ...Object.values(CONDITIONS).map((c) => ({ ...DEFAULT_INPUTS, ...c.on }))]) {
    for (const check of evaluate(inputs).checks) {
      const fix = check.fixes[0];
      if (!fix) continue;
      const after = evaluate(sanitize({ ...inputs, ...fix.patch }));
      assert.ok(!ids(after.checks).includes(check.id), `"${fix.label}" ${JSON.stringify(fix.patch)} did not remove ${check.id} for ${JSON.stringify(inputs)}`);
      fixes++;
      families.add(family(check.id));
    }
  }
  assert.ok(fixes > 1000);
  // Every check that SPEC 9 gives a fix for was exercised.
  for (const id of ['missing-dependency', 'dependency-blocked', 'screening-reads-nothing', 'ge-needs-runtime', 'wanted-blocked', 'open-egress', 'shared-account', 'no-own-identity', 'no-screening', 'front-door-empty', 'no-vault', 'no-identity-later', 'preview-in-plan', 'no-action-rules']) {
    assert.ok(families.has(id), `no fix exercised for ${id}`);
  }
});

test('fix labels name the change', () => {
  const fixOf = (/** @type {Partial<Inputs>} */ patch, /** @type {string} */ id) => checksFor(patch).find((check) => check.id === id)?.fixes.map((fix) => fix.label);
  assert.deepEqual(fixOf({ ov_identity: 'off' }, 'missing-dependency:gatewayOut:identity'), ['Include own identity', 'Leave out exit door']);
  assert.deepEqual(fixOf({ region: 'europe-west8', allowPreview: false }, 'dependency-blocked:gatewayOut:identity'), ['Allow Preview features', 'Leave out exit door']);
  assert.deepEqual(fixOf({ region: 'asia-east2' }, 'wanted-blocked:gatewayOut'), ['Move to asia-east1']);
  assert.deepEqual(fixOf({ host: 'gke', region: 'europe-west2', allowPreview: false }, 'wanted-blocked:gatewayOut'), ['Move to europe-west1 and allow Preview features']);
  assert.deepEqual(fixOf({ callers: 'ge', host: 'gke' }, 'ge-needs-runtime'), ['Run on Agent Runtime']);
  assert.deepEqual(fixOf({ actions: 'write' }, 'no-action-rules'), ['Include action rules']);
  assert.deepEqual(fixOf({ actions: 'write', allowPreview: false }, 'no-action-rules'), ['Allow Preview features and include action rules']);
  assert.deepEqual(fixOf({ creds: 'own', framework: 'langgraph' }, 'no-vault'), []);
});

test('watch-only note mentions screening only when screening is in the plan', () => {
  const plainNote = checksFor().find((check) => check.id === 'watch-only-first');
  const withScreening = checksFor({ sensitivity: 'personal' }).find((check) => check.id === 'watch-only-first');
  assert.ok(plainNote && withScreening);
  assert.doesNotMatch(plainNote.text, /Screening blocks/);
  assert.match(withScreening.text, /Screening blocks from the start/);
  assert.ok(withScreening.sources.includes('arm-default-block'));
});
