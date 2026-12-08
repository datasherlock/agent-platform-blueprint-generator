// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_INPUTS, sanitize } from '../js/fields.js';
import { EXAMPLES, EXAMPLE_KEYS, WHAT_IF_PRESETS, coupledDefaults, exampleInputs, matchingExample } from '../js/examples.js';

/**
 * @typedef {import('../js/types.js').Inputs} Inputs
 * @typedef {import('../js/types.js').InputKey} InputKey
 */

/** @returns {Inputs} */
function defaults() {
  return { ...DEFAULT_INPUTS };
}

/**
 * @param {string} id
 */
function example(id) {
  const found = EXAMPLES.find((item) => item.id === id);
  assert.ok(found, id);
  return found;
}

test('three starter presets, each with a short name and plain summary', () => {
  assert.equal(EXAMPLES.length, 3);
  assert.deepEqual(
    EXAMPLES.map((item) => item.name),
    ['Prototype in notebook', 'Customer-facing agent', 'Tier 1 multi-agent system'],
  );
  assert.equal(new Set(EXAMPLES.map((item) => item.id)).size, 3);
  for (const item of EXAMPLES) {
    assert.ok(item.name.split(/\s+/).length <= 6, item.id);
    assert.ok(item.about.length > 20, item.id);
    for (const sentence of item.about.split(/(?<=[.!?])\s+/)) {
      assert.ok(sentence.split(/\s+/).length <= 25, `${item.id}: "${sentence}" is longer than 25 words`);
    }
    assert.ok(!item.about.includes('\u2014'), `${item.id}: no em-dash`);
  }
});

test('every starter preset sets exactly the eleven keys of SPEC-v2 §4.3', () => {
  assert.equal(EXAMPLE_KEYS.length, 11);
  for (const item of EXAMPLES) {
    assert.deepEqual(Object.keys(item.patch).sort(), [...EXAMPLE_KEYS].sort(), item.id);
  }
});

test('starter presets leave the framework, host, region, model, compliance, names and pillar choices alone', () => {
  const kept = /** @type {InputKey[]} */ (Object.keys(DEFAULT_INPUTS)).filter(
    (key) => !EXAMPLE_KEYS.includes(/** @type {typeof EXAMPLE_KEYS[number]} */ (key)),
  );
  for (const key of [
    'multiRegion',
    'framework',
    'host',
    'region',
    'model',
    'enableGovernance',
    'allowPreview',
    'vpcsc',
    'cmek',
    'hipaa',
    'project',
    'agent',
    'have',
    'ov_guardrails',
  ]) {
    assert.ok(kept.includes(/** @type {InputKey} */ (key)), key);
  }
  const own = sanitize({
    ...DEFAULT_INPUTS,
    multiRegion: 'multi',
    framework: 'langgraph',
    host: 'gke',
    region: 'europe-west1',
    model: 'external',
    enableGovernance: true,
    allowPreview: false,
    cmek: true,
    project: 'acme-prod-1',
    ov_guardrails: 'opt2',
    have: ['gatewayOut'],
  });
  for (const item of EXAMPLES) {
    const after = exampleInputs(item, own);
    for (const key of kept) assert.deepEqual(after[key], own[key], `${item.id} changed ${key}`);
  }
});

test('starter preset values match SPEC-v2 §4.3', () => {
  assert.deepEqual(example('prototype').patch, {
    criticality: 'tier3',
    callers: 'app',
    mcpServers: 0,
    otherAgents: 0,
    apis: 0,
    googleData: true,
    creds: 'none',
    privateDest: false,
    sensitivity: 'public',
    actions: 'read',
    untrusted: false,
  });
  assert.deepEqual(example('customer').patch, {
    criticality: 'tier2',
    callers: 'app',
    mcpServers: 3,
    otherAgents: 0,
    apis: 1,
    googleData: true,
    creds: 'user',
    privateDest: false,
    sensitivity: 'personal',
    actions: 'write',
    untrusted: true,
  });
  assert.deepEqual(example('multi-agent').patch, {
    criticality: 'tier1',
    callers: 'agents',
    mcpServers: 1,
    otherAgents: 2,
    apis: 0,
    googleData: false,
    creds: 'own',
    privateDest: false,
    sensitivity: 'regulated',
    actions: 'write',
    untrusted: false,
  });
});

test('every starter preset changes the default plan and validates cleanly', () => {
  for (const item of EXAMPLES) {
    const after = exampleInputs(item, defaults());
    assert.deepEqual(sanitize({ ...after }), after, item.id);
    assert.notDeepEqual(after, defaults(), `${item.name} would do nothing on first load`);
  }
});

test('matchingExample finds each preset after it is applied, and nothing for the defaults', () => {
  assert.equal(matchingExample(defaults()), null);
  for (const item of EXAMPLES) {
    assert.equal(matchingExample(exampleInputs(item, defaults())), item.id);
    const elsewhere = sanitize({ ...DEFAULT_INPUTS, host: 'cloudrun', framework: 'custom', hipaa: true });
    assert.equal(matchingExample(exampleInputs(item, elsewhere)), item.id);
  }
});

test('any edit to one of a preset\u2019s values ends the match', () => {
  for (const item of EXAMPLES) {
    const applied = exampleInputs(item, defaults());
    assert.equal(matchingExample({ ...applied, mcpServers: applied.mcpServers + 1 }), null, item.id);
    assert.equal(matchingExample({ ...applied, untrusted: !applied.untrusted }), null, item.id);
  }
});

test('the result never depends on the order of preset clicks', () => {
  const own = sanitize({ ...DEFAULT_INPUTS, host: 'gke', apis: 9, untrusted: true, privateDest: true });
  for (const last of EXAMPLES) {
    const alone = exampleInputs(last, own);
    for (const first of EXAMPLES) {
      for (const second of EXAMPLES) {
        const chained = exampleInputs(last, exampleInputs(second, exampleInputs(first, own)));
        assert.deepEqual(chained, alone, `${first.id}, ${second.id}, ${last.id}`);
      }
    }
  }
});

test('six What-If presets are valid patches that change the default plan', () => {
  assert.equal(WHAT_IF_PRESETS.length, 6);
  assert.equal(new Set(WHAT_IF_PRESETS.map((item) => item.id)).size, 6);
  for (const item of WHAT_IF_PRESETS) {
    assert.ok(item.label.length > 0 && item.label.split(/\s+/).length <= 6, item.id);
    assert.ok(item.about.length > 15, item.id);
    assert.ok(!item.about.includes('\u2014'), item.id);
    for (const sentence of item.about.split(/(?<=[.!?])\s+/)) {
      assert.ok(sentence.split(/\s+/).length <= 25, `${item.id}: "${sentence}" > 25 words`);
    }
    const after = sanitize({ ...DEFAULT_INPUTS, ...item.patch });
    assert.notDeepEqual(after, defaults(), `${item.id} should change defaults`);
  }
});

test('coupledDefaults sets safe dependent defaults and respects user-touched keys', () => {
  const base = defaults();
  // Tier 1 couples allowPreview: false when untouched.
  const t1 = coupledDefaults(base, { ...base, criticality: 'tier1' }, new Set());
  assert.deepEqual(t1.patch, { allowPreview: false });
  assert.ok(t1.reason.length > 0);
  // Respects touched allowPreview and never overwrites host/framework.
  const t1Touched = coupledDefaults(base, { ...base, criticality: 'tier1' }, new Set(['allowPreview']));
  assert.deepEqual(t1Touched.patch, {});

  // Regulated sensitivity couples vpcsc: true when untouched.
  const reg = coupledDefaults(base, { ...base, sensitivity: 'regulated' }, new Set());
  assert.deepEqual(reg.patch, { vpcsc: true });
  const regTouched = coupledDefaults(base, { ...base, sensitivity: 'regulated' }, new Set(['vpcsc']));
  assert.deepEqual(regTouched.patch, {});

  // Tier 3 clears compliance/governance flags unless touched.
  const heavy = { ...base, vpcsc: true, cmek: true, hipaa: true, enableGovernance: true };
  const t3 = coupledDefaults(heavy, { ...heavy, criticality: 'tier3' }, new Set(['hipaa']));
  assert.deepEqual(t3.patch, { vpcsc: false, cmek: false, enableGovernance: false });
});
