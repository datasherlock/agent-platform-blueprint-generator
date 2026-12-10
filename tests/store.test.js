// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_INPUTS, FIELDS, OVERRIDE_PILLARS, REGIONS, pillarOverrideKey, sanitize } from '../js/fields.js';
import { History, MERGE_WINDOW_MS, changedKeys, decodeInputs, decodeTab, encodeInputs, sameInputs } from '../js/store.js';

/**
 * @typedef {import('../js/types.js').Inputs} Inputs
 * @typedef {import('../js/types.js').Field} Field
 */

/**
 * @param {Partial<Inputs>} patch
 * @returns {Inputs}
 */
function inputs(patch) {
  return sanitize({ ...DEFAULT_INPUTS, ...patch });
}

/**
 * Every value worth trying for one input: each choice, both ends of a range, both switches.
 * @param {Field} field
 * @returns {unknown[]}
 */
function valuesOf(field) {
  if (field.type === 'choice') return (field.choices ?? []).map((choice) => choice.value);
  if (field.type === 'boolean') return [true, false];
  if (field.type === 'integer') return [field.min ?? 0, 1, 7, field.max ?? 50];
  if (field.type === 'parts') return [[], ['gatewayOut'], ['gatewayIn', 'armor'], ['gatewayIn', 'gatewayOut', 'armor', 'governance']];
  return [String(DEFAULT_INPUTS[field.key]), 'acme-prod-1', 'a-b-c-d-e'];
}

/** A small repeatable random number source, so a failing sweep can be run again. */
function randomSource(seed = 20261208) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

/** @returns {Inputs[]} */
function sweep() {
  /** @type {Inputs[]} */
  const all = [];
  for (const field of FIELDS) {
    for (const value of valuesOf(field)) all.push(inputs({ [field.key]: value }));
  }
  const random = randomSource();
  for (let round = 0; round < 500; round++) {
    /** @type {Record<string, unknown>} */
    const patch = {};
    for (const field of FIELDS) {
      if (random() < 0.5) continue;
      const values = valuesOf(field);
      patch[field.key] = values[Math.floor(random() * values.length)];
    }
    all.push(inputs(patch));
  }
  return all;
}

test('the default plan has an empty link', () => {
  assert.equal(encodeInputs(DEFAULT_INPUTS), '');
  assert.deepEqual(decodeInputs(''), sanitize({}));
  assert.deepEqual(decodeInputs('#'), sanitize({}));
  assert.deepEqual(decodeInputs(''), { ...DEFAULT_INPUTS });
});

test('round trip: every v3 key opens the plan it was copied from', () => {
  const all = sweep();
  assert.ok(all.length > 500);
  for (const state of all) {
    const link = encodeInputs(state);
    assert.deepEqual(decodeInputs(link), state, link);
    assert.deepEqual(decodeInputs(`#${link}`), state, link);
    assert.equal(encodeInputs(decodeInputs(link)), link);
  }
});

test('round trip over all 42 fields and v3 combinations: hosts, regions, pillar overrides, Preview, frameworks', () => {
  let count = 0;
  for (const host of /** @type {const} */ (['runtime', 'cloudrun', 'gke', 'other'])) {
    for (const region of REGIONS) {
      for (const pillar of OVERRIDE_PILLARS) {
        const key = pillarOverrideKey(pillar);
        assert.ok(key);
        for (const override of /** @type {const} */ (['auto', 'opt1', 'opt2', 'opt3', 'defer'])) {
          for (const allowPreview of [true, false]) {
            for (const framework of /** @type {const} */ (['adk', 'langgraph', 'langchain', 'crewai', 'llamaindex', 'ag2', 'custom'])) {
              const state = inputs({ host, region, allowPreview, framework, [key]: override });
              const link = encodeInputs(state);
              assert.deepEqual(decodeInputs(link), state, link);
              count++;
            }
          }
        }
      }
    }
  }
  assert.equal(count, 4 * 23 * 7 * 5 * 2 * 7);
});

test('round trip explicitly covers all v3-specific fields (modelMode, memoryMode, evalMode, authzModel, encryption, dataResidency, sandbox, BYO stacks)', () => {
  assert.equal(encodeInputs(inputs({ authzModel: 'agent-rbac' })), '', 'default authzModel stays omitted from hash');
  const state = inputs({
    criticality: 'tier1',
    multiRegion: 'multi',
    callers: 'ge',
    framework: 'langgraph',
    host: 'gke',
    region: 'europe-west4',
    modelMode: 'gemini-pt',
    memoryMode: 'external-dr',
    ragMode: 'byo-vector-external',
    evalMode: 'online-offline',
    evalStack: 'hybrid-eval',
    mcpServers: 4,
    otherAgents: 2,
    apis: 1,
    toolAccess: 'apigee-proxy',
    googleData: false,
    sandbox: true,
    privateDest: true,
    creds: 'own',
    actions: 'write',
    authzModel: 'user-obo',
    sensitivity: 'regulated',
    untrusted: true,
    vpcsc: true,
    encryption: 'ekm',
    hipaa: true,
    dataResidency: true,
    enableGovernance: true,
    allowPreview: false,
    secretsStack: 'hashicorp-vault',
    idpStack: 'byo-idp',
    siemStack: 'byo-siem',
    project: 'acme-agent-prod',
    agent: 'claims-bot',
    ov_identity: 'opt2',
    ov_secrets: 'opt1',
    ov_gateway: 'opt3',
    ov_guardrails: 'opt2',
    ov_memory: 'opt1',
    ov_tools: 'opt2',
    ov_eval: 'opt3',
    have: ['gatewayIn', 'armor'],
  });
  const encoded = encodeInputs(state);
  assert.deepEqual(decodeInputs(encoded), state);
  assert.deepEqual(decodeInputs(`#${encoded}`), state);
});

test('a link holds only what differs from the defaults, in the order of the inputs', () => {
  const state = inputs({
    criticality: 'tier1',
    multiRegion: 'multi',
    host: 'gke',
    modelMode: 'gemini-pt',
    mcpServers: 3,
    sandbox: true,
    sensitivity: 'personal',
    encryption: 'ekm',
    enableGovernance: true,
    secretsStack: 'hashicorp-vault',
    ov_guardrails: 'opt2',
    have: ['gatewayOut'],
  });
  assert.equal(
    encodeInputs(state),
    'ct=tier1&mr=multi&h=gke&mm=gemini-pt&mcp=3&sb=1&s=personal&enc=ekm&sg=1&sec=hashicorp-vault&p.guardrails=opt2&hv=gatewayOut',
  );
  assert.deepEqual(
    decodeInputs('#ct=tier1&mr=multi&h=gke&mm=gemini-pt&mcp=3&sb=1&s=personal&enc=ekm&sg=1&sec=hashicorp-vault&p.guardrails=opt2&hv=gatewayOut'),
    state,
  );

  const codes = FIELDS.map((field) => field.code);
  for (const other of sweep().slice(0, 200)) {
    const used = encodeInputs(other)
      .split('&')
      .filter(Boolean)
      .map((pair) => pair.split('=')[0] ?? '');
    const positions = used.map((code) => codes.indexOf(code));
    assert.ok(positions.every((position) => position >= 0), `unknown name in ${used.join(',')}`);
    assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
    for (const field of FIELDS) {
      const isDefault = JSON.stringify(other[field.key]) === JSON.stringify(DEFAULT_INPUTS[field.key]);
      assert.equal(used.includes(field.code), !isDefault, field.key);
    }
  }
});

test('v1 and v2 backward hash compatibility (SPEC-v3 §3)', () => {
  assert.equal(decodeInputs('e=trying').criticality, 'tier3');
  assert.equal(decodeInputs('e=production').criticality, 'tier2');
  assert.equal(decodeInputs('e=trying&ct=tier1').criticality, 'tier1', 'explicit ct overrides legacy e');
  assert.deepEqual(decodeInputs('e=trying&o.armor=off&o.gatewayOut=on&mcp=4'), inputs({ criticality: 'tier3', mcpServers: 4 }));
  assert.equal(decodeInputs('e=nonsense').criticality, DEFAULT_INPUTS.criticality);

  assert.equal(decodeInputs('m=google').modelMode, 'gemini-payg');
  assert.equal(decodeInputs('m=external').modelMode, 'external-llm');
  assert.equal(decodeInputs('m=external&mm=gemini-pt').modelMode, 'gemini-pt', 'explicit mm overrides legacy m');

  assert.equal(decodeInputs('ck=1').encryption, 'cmek');
  assert.equal(decodeInputs('ck=0').encryption, 'google-managed');
  assert.equal(decodeInputs('ck=1&enc=ekm').encryption, 'ekm', 'explicit enc overrides legacy ck');

  assert.equal(decodeInputs('p.observe=opt2').ov_eval, 'opt2');
  assert.equal(decodeInputs('p.catalog=defer').ov_tools, 'defer');
  assert.equal(decodeInputs('p.observe=opt2&p.eval=opt3').ov_eval, 'opt3', 'explicit p.eval overrides legacy p.observe');
  assert.equal(decodeInputs('p.catalog=defer&p.tools=opt1').ov_tools, 'opt1', 'explicit p.tools overrides legacy p.catalog');

  assert.equal(decodeTab('t=plan'), 'blueprint');
  assert.equal(decodeTab('#t=compare&mcp=3'), 'compare');
  assert.equal(decodeTab('t=invalid'), null);
});

test('switches and the set of parts already set up travel as short text', () => {
  assert.equal(encodeInputs(inputs({ googleData: false, untrusted: true, enableGovernance: true })), 'gd=0&ut=1&sg=1');
  assert.equal(encodeInputs(inputs({ have: ['gatewayIn', 'gatewayOut'] })), 'hv=gatewayIn.gatewayOut');
  assert.deepEqual(decodeInputs('hv=gatewayOut.gatewayIn').have, ['gatewayIn', 'gatewayOut']);
  assert.deepEqual(decodeInputs('hv=gatewayOut.gatewayOut.identity.nonsense').have, ['gatewayOut']);
});

test('bad link values fall back to the defaults without an error', () => {
  const defaults = { ...DEFAULT_INPUTS };
  for (const garbage of [
    'h=moon',
    'ct=tier9',
    'mr=dual',
    'mm=unknown',
    'mem=redis',
    'ev=none',
    'enc=byok',
    'sec=aws',
    'idp=ldap',
    'siem=elk',
    'mcp=abc',
    'mcp=-4',
    's=',
    'zzz=1&also=2',
    'p.guardrails=maybe',
    'p.deploy=opt2',
    'hv=identity',
    'p=NOT A PROJECT',
    '%%%&&==&=&%E0%A4%A',
    'h=gke=cloudrun&&&',
    '#######',
    'fw[]=adk',
  ]) {
    assert.doesNotThrow(() => decodeInputs(garbage), garbage);
  }
  assert.deepEqual(decodeInputs('h=moon&ct=tier9&mm=unknown&s=&zzz=1&p.guardrails=maybe&hv=identity&p=NOT A PROJECT'), defaults);
  assert.deepEqual(decodeInputs('h=moon&s=regulated&mcp=abc&ag=4'), inputs({ sensitivity: 'regulated', otherAgents: 4 }));
  // Numbers outside range or non-integers fall back to the default.
  assert.equal(decodeInputs('mcp=9999').mcpServers, defaults.mcpServers);
  assert.equal(decodeInputs('mcp=-4').mcpServers, defaults.mcpServers);
  assert.equal(decodeInputs('mcp=2.5').mcpServers, defaults.mcpServers);
  // @ts-expect-error a caller may hand over something that is not text
  assert.deepEqual(decodeInputs(undefined), defaults);
});

test('sameInputs and changedKeys compare values, sets of parts included', () => {
  const a = inputs({ have: ['gatewayOut'] });
  const b = inputs({ have: ['gatewayOut'] });
  assert.ok(sameInputs(a, b));
  assert.deepEqual(changedKeys(a, b), []);
  assert.deepEqual(changedKeys(a, inputs({ have: ['gatewayOut'], host: 'gke', apis: 2 })), ['host', 'apis']);
  assert.deepEqual(changedKeys(inputs({}), a), ['have']);
});

test('history: undo and redo walk back and forward through whole states', () => {
  const start = inputs({});
  const one = inputs({ host: 'gke' });
  const two = inputs({ host: 'gke', mcpServers: 5 });
  const history = new History(start);
  assert.deepEqual(history.state, { canUndo: false, canRedo: false, undoLabel: '', redoLabel: '' });
  assert.equal(history.undo(), null);
  assert.equal(history.redo(), null);

  history.push(one, 'Runs on');
  history.push(two, 'Tool servers');
  assert.equal(history.current, two);
  assert.deepEqual(history.state, { canUndo: true, canRedo: false, undoLabel: 'Tool servers', redoLabel: '' });

  assert.equal(history.undo(), one);
  assert.equal(history.current, one);
  assert.deepEqual(history.state, { canUndo: true, canRedo: true, undoLabel: 'Runs on', redoLabel: 'Tool servers' });

  assert.equal(history.undo(), start);
  assert.deepEqual(history.state, { canUndo: false, canRedo: true, undoLabel: '', redoLabel: 'Runs on' });
  assert.equal(history.undo(), null);

  assert.equal(history.redo(), one);
  assert.equal(history.redo(), two);
  assert.equal(history.redo(), null);
  assert.equal(history.current, two);
});

test('history: a new change after undo drops the redo steps', () => {
  const history = new History(inputs({}));
  history.push(inputs({ host: 'gke' }), 'Runs on');
  history.undo();
  assert.equal(history.state.canRedo, true);
  history.push(inputs({ host: 'cloudrun' }), 'Runs on');
  assert.equal(history.state.canRedo, false);
  assert.equal(history.current.host, 'cloudrun');
});

test('history: a push that changes nothing is not a step', () => {
  const history = new History(inputs({}));
  history.push(inputs({}), 'Nothing');
  assert.equal(history.state.canUndo, false);
  history.push(inputs({ apis: 1 }), 'Outside APIs');
  history.push(inputs({ apis: 1 }), 'Outside APIs');
  history.undo();
  assert.equal(history.state.canUndo, false);
});

test('history: typing in one field within the merge window is one step', () => {
  assert.equal(MERGE_WINDOW_MS, 900);
  const start = inputs({});
  const history = new History(start);
  history.push(inputs({ mcpServers: 1 }), 'Tool servers', 'mcpServers', 1000);
  history.push(inputs({ mcpServers: 12 }), 'Tool servers', 'mcpServers', 1000 + MERGE_WINDOW_MS);
  assert.equal(history.current.mcpServers, 12);
  assert.equal(history.undo(), start, 'two quick edits undo together');
  assert.equal(history.state.canUndo, false);
});

test('history: a pause, another field or no merge key starts a new step', () => {
  const history = new History(inputs({}));
  history.push(inputs({ mcpServers: 1 }), 'Tool servers', 'mcpServers', 1000);
  history.push(inputs({ mcpServers: 12 }), 'Tool servers', 'mcpServers', 1001 + MERGE_WINDOW_MS);
  assert.equal(history.undo()?.mcpServers, 1, 'an edit after the window is its own step');
  history.redo();

  history.push(inputs({ mcpServers: 12, apis: 3 }), 'Outside APIs', 'apis', 2000);
  assert.equal(history.undo()?.apis, 0, 'a different field is its own step');
  history.redo();

  history.push(inputs({ sensitivity: 'personal' }), 'Example', '', 5000);
  history.push(inputs({ sensitivity: 'regulated' }), 'Fix', '', 5001);
  assert.equal(history.undo()?.sensitivity, 'personal');
});

test('history: a burst of typing that ends where it began leaves no step', () => {
  const history = new History(inputs({ agent: 'my-agent' }));
  history.push(inputs({ agent: 'my-agen' }), 'Agent name', 'agent', 100);
  history.push(inputs({ agent: 'my-agent' }), 'Agent name', 'agent', 200);
  assert.deepEqual(history.state, { canUndo: false, canRedo: false, undoLabel: '', redoLabel: '' });
});

test('history: an edit right after undo never merges into the restored state', () => {
  const start = inputs({});
  const history = new History(start);
  history.push(inputs({ mcpServers: 1 }), 'Tool servers', 'mcpServers', 1000);
  history.push(inputs({ mcpServers: 1, apis: 2 }), 'Outside APIs', 'apis', 1100);
  history.undo();
  history.push(inputs({ mcpServers: 4 }), 'Tool servers', 'mcpServers', 1200);
  assert.equal(history.undo()?.mcpServers, 1);
  assert.equal(history.undo(), start);
});

test('history: keeps a limited number of steps', () => {
  const history = new History(inputs({}), 3);
  for (let n = 1; n <= 10; n++) history.push(inputs({ mcpServers: n }), 'Tool servers');
  let steps = 0;
  while (history.undo()) steps++;
  assert.equal(steps, 3);
  assert.equal(history.current.mcpServers, 7);
});
