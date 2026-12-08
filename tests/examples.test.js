// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_INPUTS, sanitize } from '../js/fields.js';
import { EXAMPLES, EXAMPLE_KEYS, exampleInputs, matchingExample } from '../js/examples.js';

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

test('three examples, each with a name and a line that says what it sets', () => {
  assert.equal(EXAMPLES.length, 3);
  assert.deepEqual(
    EXAMPLES.map((item) => item.name),
    ['Notebook prototype', 'Customer-facing agent that takes actions', 'Agent that calls other agents'],
  );
  assert.equal(new Set(EXAMPLES.map((item) => item.id)).size, 3);
  for (const item of EXAMPLES) {
    assert.ok(item.about.length > 20, item.id);
    for (const sentence of item.about.split(/(?<=[.!?])\s+/)) {
      assert.ok(sentence.split(/\s+/).length <= 25, `${item.id}: "${sentence}" is longer than 25 words`);
    }
    assert.ok(!item.about.includes('\u2014'), `${item.id}: no em-dash`);
  }
});

test('every example sets exactly the eleven keys of SPEC 4.4', () => {
  assert.equal(EXAMPLE_KEYS.length, 11);
  for (const item of EXAMPLES) {
    assert.deepEqual(Object.keys(item.patch).sort(), [...EXAMPLE_KEYS].sort(), item.id);
  }
});

test('examples leave the framework, host, region, model, compliance, names and your choices alone', () => {
  const kept = /** @type {InputKey[]} */ (Object.keys(DEFAULT_INPUTS)).filter(
    (key) => !EXAMPLE_KEYS.includes(/** @type {typeof EXAMPLE_KEYS[number]} */ (key)),
  );
  for (const key of ['framework', 'host', 'region', 'model', 'allowPreview', 'vpcsc', 'cmek', 'hipaa', 'project', 'agent', 'have', 'ov_armor']) {
    assert.ok(kept.includes(/** @type {InputKey} */ (key)), key);
  }
  const own = sanitize({
    ...DEFAULT_INPUTS,
    framework: 'langgraph',
    host: 'gke',
    region: 'europe-west1',
    model: 'external',
    allowPreview: false,
    cmek: true,
    project: 'acme-prod-1',
    ov_armor: 'on',
    have: ['gatewayOut'],
  });
  for (const item of EXAMPLES) {
    const after = exampleInputs(item, own);
    for (const key of kept) assert.deepEqual(after[key], own[key], `${item.id} changed ${key}`);
  }
});

test('the values are the ones in the SPEC 4.4 table', () => {
  assert.deepEqual(example('prototype').patch, {
    env: 'trying',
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
    env: 'production',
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
    env: 'production',
    callers: 'agents',
    mcpServers: 1,
    otherAgents: 2,
    apis: 0,
    googleData: false,
    creds: 'own',
    privateDest: false,
    sensitivity: 'internal',
    actions: 'write',
    untrusted: false,
  });
});

test('every example value is a valid input', () => {
  for (const item of EXAMPLES) {
    const after = exampleInputs(item, defaults());
    assert.deepEqual(sanitize({ ...after }), after, item.id);
  }
});

test('every example changes the default plan', () => {
  for (const item of EXAMPLES) {
    const after = exampleInputs(item, defaults());
    assert.notDeepEqual(after, defaults(), `${item.name} would do nothing on first load`);
  }
});

test('matchingExample finds each example after it is applied, and nothing for the defaults', () => {
  assert.equal(matchingExample(defaults()), null);
  for (const item of EXAMPLES) {
    assert.equal(matchingExample(exampleInputs(item, defaults())), item.id);
    // The match holds whatever the user's own situation is.
    const elsewhere = sanitize({ ...DEFAULT_INPUTS, host: 'cloudrun', framework: 'custom', hipaa: true });
    assert.equal(matchingExample(exampleInputs(item, elsewhere)), item.id);
  }
});

test('any edit to one of an example\u2019s values ends the match', () => {
  for (const item of EXAMPLES) {
    const applied = exampleInputs(item, defaults());
    assert.equal(matchingExample({ ...applied, mcpServers: applied.mcpServers + 1 }), null, item.id);
    assert.equal(matchingExample({ ...applied, untrusted: !applied.untrusted }), null, item.id);
  }
});

test('the result never depends on the order of clicks', () => {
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

test('no two examples are the same', () => {
  const seen = new Set(EXAMPLES.map((item) => JSON.stringify(item.patch)));
  assert.equal(seen.size, EXAMPLES.length);
});
