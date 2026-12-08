// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_INPUTS, FIELDS, PART_IDS, sanitize } from '../js/fields.js';
import { evaluate } from '../js/model.js';
import { APP_NAME, PART_NAMES, STATUS_WORDS } from '../js/names.js';
import { SOURCES } from '../js/sources.js';
import { EXAMPLES, exampleInputs } from '../js/examples.js';
import { TERMS, splitTerms, termFor } from '../js/glossary.js';
import {
  DERIVATION_NAMES,
  derivation,
  headline,
  pageTitle,
  planSummary,
  sentenceParts,
  sentenceText,
  statusLine,
} from '../js/summary.js';

/**
 * @typedef {import('../js/types.js').Inputs} Inputs
 * @typedef {import('../js/types.js').Evaluation} Evaluation
 * @typedef {import('../js/types.js').PartId} PartId
 * @typedef {import('../js/types.js').Check} Check
 * @typedef {import('../js/types.js').Level} Level
 */

/**
 * @param {Partial<Inputs>} [patch]
 * @returns {Inputs}
 */
function inputs(patch = {}) {
  return sanitize({ ...DEFAULT_INPUTS, ...patch });
}

/**
 * @param {Partial<Inputs>} [patch]
 * @returns {Evaluation}
 */
function evaluated(patch = {}) {
  return evaluate(inputs(patch));
}

/**
 * @param {string} id
 * @returns {Inputs}
 */
function exampleState(id) {
  const example = EXAMPLES.find((item) => item.id === id);
  assert.ok(example, id);
  return exampleInputs(example, inputs());
}

/**
 * The same evaluation with a chosen set of checks, to test the wording for counts the engine rarely gives.
 * @param {Evaluation} evaluation
 * @param {Level[]} levels
 * @returns {Evaluation}
 */
function withChecks(evaluation, levels) {
  /** @type {Check[]} */
  const checks = levels.map((level, index) => ({
    id: `test-${index}`,
    level,
    title: `Check ${index + 1}`,
    text: 'Made for this test.',
    sources: ['gw-door'],
    fixes: [],
  }));
  return { ...evaluation, checks };
}

/** Plans to try every wording on: one input at a time, then the examples on every host. */
function sweep() {
  /** @type {Inputs[]} */
  const all = [inputs()];
  for (const field of FIELDS) {
    if (field.type === 'choice') for (const choice of field.choices ?? []) all.push(inputs({ [field.key]: choice.value }));
    if (field.type === 'boolean') all.push(inputs({ [field.key]: !DEFAULT_INPUTS[field.key] }));
    if (field.type === 'integer') for (const n of [0, 1, 2, 50]) all.push(inputs({ [field.key]: n }));
  }
  for (const example of EXAMPLES) {
    for (const host of /** @type {const} */ (['runtime', 'cloudrun', 'gke', 'other'])) {
      for (const framework of /** @type {const} */ (['adk', 'langgraph', 'custom'])) {
        all.push(exampleInputs(example, inputs({ host, framework })));
        all.push(exampleInputs(example, inputs({ host, framework, allowPreview: false, have: ['gatewayOut'] })));
      }
    }
  }
  all.push(inputs({ mcpServers: 0, otherAgents: 0, apis: 0, googleData: false }));
  all.push(inputs({ ov_identity: 'off', ov_gatewayOut: 'on', ov_armor: 'on', ov_governance: 'on', ov_auth: 'on' }));
  all.push(inputs({ ov_identity: 'off', ov_gatewayOut: 'off', ov_telemetry: 'off', ov_registry: 'off' }));
  return all;
}

/** @param {string} text */
function sentencesOf(text) {
  return text.split(/(?<=[.!?])\s+/).filter(Boolean);
}

/** @param {string} text */
function wordCount(text) {
  return text.split(/\s+/).filter(Boolean).length;
}

// ---------- the sentence ----------

test('sentence: the defaults read as in SPEC 3.1', () => {
  assert.equal(
    sentenceText(DEFAULT_INPUTS),
    "An agent built with Google's agent kit (ADK) runs on Google's managed service (Agent Runtime), is used by people through our app, reaches 2 tool servers and Google Cloud data and handles internal data. It only reads.",
  );
});

test('sentence: each example', () => {
  assert.equal(
    sentenceText(exampleState('prototype')),
    "An agent built with Google's agent kit (ADK) runs on Google's managed service (Agent Runtime), is used by people through our app, reaches Google Cloud data and handles public data. It only reads.",
  );
  assert.equal(
    sentenceText(exampleState('customer')),
    "An agent built with Google's agent kit (ADK) runs on Google's managed service (Agent Runtime), is used by people through our app, reaches 3 tool servers, 1 outside API and Google Cloud data, signing in as the user and handles personal or confidential data. It can change things and reads outside content.",
  );
  assert.equal(
    sentenceText(exampleState('multi-agent')),
    "An agent built with Google's agent kit (ADK) runs on Google's managed service (Agent Runtime), is used by other agents, reaches 1 tool server and 2 other agents and handles internal data. It can change things.",
  );
});

test('sentence: six blanks in order, and the pieces join to the whole', () => {
  for (const state of sweep()) {
    const parts = sentenceParts(state);
    assert.deepEqual(
      parts.filter((part) => part.blank).map((part) => part.blank),
      ['framework', 'host', 'callers', 'destinations', 'sensitivity', 'actions'],
    );
    assert.equal(parts.map((part) => part.text).join(''), sentenceText(state));
    assert.ok(parts.every((part) => part.text.length > 0));
    assert.ok(!sentenceText(state).includes('undefined'));
  }
});

test('sentence: framework, host and callers use the fixed words of SPEC 2', () => {
  /** @param {Partial<Inputs>} patch */
  const text = (patch) => sentenceText(inputs(patch));
  assert.match(text({ framework: 'custom' }), /^An agent built with our own code runs on /);
  assert.match(text({ framework: 'langgraph' }), /built with LangGraph runs on/);
  assert.match(text({ host: 'cloudrun' }), /runs on serverless containers \(Cloud Run\), is used by/);
  assert.match(text({ host: 'gke' }), /runs on our Kubernetes cluster on Google Cloud \(GKE\), is used by/);
  assert.match(text({ host: 'other' }), /runs on Kubernetes outside Google Cloud, is used by/);
  assert.match(text({ callers: 'ge' }), /is used by employees in Google's workplace assistant \(Gemini Enterprise\), reaches/);
  assert.match(text({ callers: 'jobs' }), /is used by scheduled jobs, reaches/);
});

test('sentence: destinations are counted in the singular and the plural, joined with commas and "and"', () => {
  /** @param {Partial<Inputs>} patch */
  const reaches = (patch) => {
    const blank = sentenceParts(inputs({ mcpServers: 0, otherAgents: 0, apis: 0, googleData: false, ...patch })).find(
      (part) => part.blank === 'destinations',
    );
    return blank?.text;
  };
  assert.equal(reaches({}), 'only its AI model');
  assert.equal(reaches({ mcpServers: 1 }), '1 tool server');
  assert.equal(reaches({ mcpServers: 2 }), '2 tool servers');
  assert.equal(reaches({ otherAgents: 1 }), '1 other agent');
  assert.equal(reaches({ otherAgents: 4 }), '4 other agents');
  assert.equal(reaches({ apis: 1 }), '1 outside API');
  assert.equal(reaches({ apis: 3 }), '3 outside APIs');
  assert.equal(reaches({ googleData: true }), 'Google Cloud data');
  assert.equal(reaches({ model: 'external' }), 'an outside AI model');
  assert.equal(reaches({ mcpServers: 2, googleData: true }), '2 tool servers and Google Cloud data');
  assert.equal(
    reaches({ mcpServers: 2, otherAgents: 1, apis: 3, googleData: true, model: 'external' }),
    '2 tool servers, 1 other agent, 3 outside APIs, Google Cloud data and an outside AI model',
  );
  assert.equal(reaches({ creds: 'user' }), 'only its AI model, signing in as the user');
  assert.equal(reaches({ apis: 1, creds: 'user' }), '1 outside API, signing in as the user');
  assert.equal(reaches({ apis: 1, creds: 'own' }), '1 outside API');
});

test('sentence: sensitivity and actions', () => {
  /** @param {Partial<Inputs>} patch */
  const text = (patch) => sentenceText(inputs(patch));
  assert.match(text({ sensitivity: 'public' }), /handles public data\. It only reads\.$/);
  assert.match(text({ sensitivity: 'personal' }), /handles personal or confidential data\./);
  assert.match(text({ sensitivity: 'regulated' }), /handles regulated data\./);
  assert.match(text({ actions: 'write' }), /It can change things\.$/);
  assert.match(text({ untrusted: true }), /It only reads and reads outside content\.$/);
  assert.match(text({ actions: 'write', untrusted: true }), /It can change things and reads outside content\.$/);
});

// ---------- headline, status line, tab title ----------

test('headline: counts the control services in the plan and the steps still to do', () => {
  const evaluation = evaluated();
  const answer = headline(evaluation);
  assert.equal(answer.of, 9);
  assert.equal(answer.needed, PART_IDS.filter((part) => evaluation.plan.decisions[part].included).length);
  assert.equal(answer.stepsLeft, evaluation.steps.filter((step) => !step.done).length);
  assert.deepEqual(answer, { needed: 5, of: 9, stepsLeft: 10 }, 'the default plan of SPEC 3.1');
});

test('headline: never zero steps, and it follows the plan', () => {
  for (const state of sweep()) {
    const evaluation = evaluate(state);
    const answer = headline(evaluation);
    assert.ok(answer.stepsLeft >= 1);
    assert.ok(answer.needed >= 0 && answer.needed <= 9);
    assert.equal(answer.needed, evaluation.plan.counts.needed);
  }
  const done = headline(evaluated({ have: ['gatewayOut'] }));
  assert.ok(done.stepsLeft < headline(evaluated()).stepsLeft, 'a door already set up leaves fewer steps');
});

test('status line: the default plan', () => {
  assert.deepEqual(
    statusLine(evaluated()).map((segment) => segment.text),
    ['No warnings', '6 notes', '1 choice fixed at creation'],
  );
});

test('status line: segments in order, each left out at zero, singular and plural', () => {
  const base = evaluated();
  /** @param {Level[]} levels */
  const texts = (levels) => statusLine(withChecks(base, levels)).map((segment) => segment.text);

  assert.deepEqual(texts(['error', 'warn', 'info']).slice(0, 3), ['1 problem', '1 warning', '1 note']);
  assert.deepEqual(texts(['error', 'error', 'warn', 'warn', 'warn', 'info', 'info']).slice(0, 3), ['2 problems', '3 warnings', '2 notes']);
  assert.deepEqual(texts(['warn']).slice(0, 1), ['1 warning']);
  assert.ok(!texts(['warn']).some((text) => /problem|note|No warnings/.test(text)));
  assert.deepEqual(texts(['error']).slice(0, 1), ['1 problem']);
  assert.ok(!texts(['error']).includes('No warnings'));
  assert.equal(texts([])[0], 'No warnings');
  assert.equal(texts(['info', 'info'])[0], 'No warnings');
  assert.equal(texts(['info', 'info'])[1], '2 notes');

  const linked = statusLine(withChecks(base, ['error', 'warn', 'info']));
  assert.deepEqual(
    linked.slice(0, 3).map((segment) => [segment.tab, segment.level]),
    [
      ['checks', 'error'],
      ['checks', 'warn'],
      ['checks', 'info'],
    ],
  );
});

test('status line: Preview features, choices fixed at creation, parts already set up', () => {
  /**
   * @param {Evaluation} evaluation
   * @param {Partial<Evaluation['plan']['counts']>} counts
   * @returns {Evaluation}
   */
  const withCounts = (evaluation, counts) => ({
    ...evaluation,
    checks: [],
    plan: { ...evaluation.plan, counts: { ...evaluation.plan.counts, ...counts } },
  });
  const base = evaluated();
  /** @param {Partial<Evaluation['plan']['counts']>} counts */
  const texts = (counts) => statusLine(withCounts(base, counts)).map((segment) => segment.text);
  assert.deepEqual(texts({ preview: 0, fixed: 0 }), ['No warnings']);
  assert.deepEqual(texts({ preview: 1, fixed: 0 }), ['No warnings', '1 Preview feature']);
  assert.deepEqual(texts({ preview: 2, fixed: 1 }), ['No warnings', '2 Preview features', '1 choice fixed at creation']);
  assert.deepEqual(texts({ preview: 0, fixed: 3 }), ['No warnings', '3 choices fixed at creation']);

  const have = statusLine(evaluated({ have: ['gatewayOut'] })).map((segment) => segment.text);
  assert.equal(have[have.length - 1], '1 already set up');
  const real = statusLine(evaluated({ ov_governance: 'on' })).map((segment) => segment.text);
  assert.ok(real.some((text) => /^\d+ Preview features?$/.test(text)), real.join(' | '));
});

test('status line: the counts are the plan\u2019s own, across many plans', () => {
  for (const state of sweep()) {
    const evaluation = evaluate(state);
    const line = statusLine(evaluation);
    const text = line.map((segment) => segment.text).join(' \u00b7 ');
    assert.ok(line.length >= 1);
    assert.ok(!/undefined|NaN|\b0 /.test(text), text);
    const problems = evaluation.checks.filter((check) => check.level === 'error').length;
    const warnings = evaluation.checks.filter((check) => check.level === 'warn').length;
    assert.equal(text.startsWith('No warnings'), problems + warnings === 0, text);
    if (problems > 0) assert.ok(text.startsWith(`${problems} problem`), text);
    assert.equal(/fixed at creation/.test(text), evaluation.plan.counts.fixed > 0, text);
    assert.equal(/already set up/.test(text), PART_IDS.some((part) => evaluation.plan.decisions[part].have), text);
  }
});

test('tab title', () => {
  assert.equal(pageTitle(evaluated()), `5 of 9 control services, 10 steps \u00b7 ${APP_NAME}`);
  for (const state of sweep()) {
    const evaluation = evaluate(state);
    const { needed, stepsLeft } = headline(evaluation);
    assert.equal(
      pageTitle(evaluation),
      `${needed} of 9 control services, ${stepsLeft} ${stepsLeft === 1 ? 'step' : 'steps'} \u00b7 Agent Control Plane Planner`,
    );
  }
});

// ---------- how the plan was worked out ----------

test('derivation: six steps, in the order of SPEC 8.1', () => {
  assert.equal(DERIVATION_NAMES.length, 6);
  const steps = derivation(evaluated());
  assert.equal(steps.length, 6);
  assert.deepEqual(
    steps.map((step) => step.title),
    [
      'On Agent Runtime in us-central1: 9 of 9 control services can be used, 2 only in Preview',
      '2 destinations: exit door in the plan',
      'Internal data: screening optional',
      'Only reads: action rules not needed',
      'No outside sign-in: vault not needed',
      'Own identity in the plan: needed by the exit door; activity records in the plan',
    ],
  );
});

test('derivation: the detail lines of the default plan', () => {
  assert.deepEqual(
    derivation(evaluated()).map((step) => step.detail),
    [
      'In Preview here: action rules and credentials vault.',
      'Access rules in the plan; approved list in the plan. Both follow the exit door.',
      "Front door optional. A door can read some of this agent's traffic.",
      'Action rules matter once it can send, pay or update.',
      'No outside service needs a stored key.',
      'The exit door cannot work without it.',
    ],
  );
  const forced = derivation(evaluated({ ov_governance: 'on' }));
  assert.equal(forced[3]?.detail, 'You chose to include this.');
});

test('derivation: the parts of the six steps cover all nine control services', () => {
  for (const state of [inputs(), exampleState('customer'), inputs({ host: 'other', framework: 'custom' })]) {
    const steps = derivation(evaluate(state));
    assert.deepEqual([...steps[0]?.parts ?? []].sort(), [...PART_IDS].sort(), 'step 1 is about all nine');
    const later = new Set(steps.slice(1).flatMap((step) => step.parts));
    assert.deepEqual([...later].sort(), [...PART_IDS].sort(), 'steps 2 to 6 decide all nine between them');
    assert.deepEqual(steps[1]?.parts, ['gatewayOut', 'access', 'registry']);
    assert.deepEqual(steps[2]?.parts, ['armor', 'gatewayIn']);
    assert.deepEqual(steps[3]?.parts, ['governance']);
    assert.deepEqual(steps[4]?.parts, ['auth']);
    assert.deepEqual(steps[5]?.parts, ['identity', 'telemetry']);
  }
});

test('derivation: every step has a detail line, live inputs and sources that exist', () => {
  const keys = new Set(FIELDS.map((field) => field.key));
  for (const state of sweep()) {
    const steps = derivation(evaluate(state));
    assert.equal(steps.length, 6);
    for (const step of steps) {
      assert.ok(step.title.length > 0 && step.detail.length > 0);
      assert.ok(!/undefined|NaN/.test(step.title + step.detail), step.title + step.detail);
      assert.ok(/[.]$/.test(step.detail), `detail ends with a full stop: ${step.detail}`);
      assert.ok(step.inputs.length > 0);
      for (const key of step.inputs) assert.ok(keys.has(key), key);
      assert.ok(step.sources.length > 0, step.title);
      assert.equal(new Set(step.sources).size, step.sources.length, 'no source listed twice');
      for (const id of step.sources) assert.ok(id in SOURCES, `unknown source ${id}`);
      for (const sentence of sentencesOf(step.detail)) {
        assert.ok(wordCount(sentence) <= 25, `longer than 25 words: ${sentence}`);
      }
    }
  }
});

test('derivation: titles state the result with the plan\u2019s own status words', () => {
  for (const state of sweep()) {
    const evaluation = evaluate(state);
    const { decisions } = evaluation.plan;
    const [where, reaches, sees, can, signs, depends] = derivation(evaluation);
    assert.ok(where && reaches && sees && can && signs && depends);

    const usable = PART_IDS.filter((part) => decisions[part].availability.blocked === null).length;
    assert.ok(where.title.includes(`in ${state.region}: ${usable} of 9 control services can be used`), where.title);
    assert.ok(reaches.title.endsWith(`: exit door ${STATUS_WORDS[decisions.gatewayOut.status]}`), reaches.title);
    assert.ok(reaches.detail.includes(`Access rules ${STATUS_WORDS[decisions.access.status]}`), reaches.detail);
    assert.ok(reaches.detail.includes(`approved list ${STATUS_WORDS[decisions.registry.status]}`), reaches.detail);
    assert.ok(sees.title.endsWith(`: screening ${STATUS_WORDS[decisions.armor.status]}`), sees.title);
    assert.ok(sees.detail.startsWith(`Front door ${STATUS_WORDS[decisions.gatewayIn.status]}.`), sees.detail);
    assert.equal(sees.detail, sees.detail.trim());
    if (decisions.armor.availability.blocked !== null && evaluation.plan.screenable.any) {
      assert.ok(!/can read/.test(sees.detail), `no claim about reading where screening cannot be used: ${sees.detail}`);
    }
    assert.ok(can.title.endsWith(`: action rules ${STATUS_WORDS[decisions.governance.status]}`), can.title);
    assert.ok(signs.title.endsWith(`: vault ${STATUS_WORDS[decisions.auth.status]}`), signs.title);
    assert.ok(depends.title.startsWith(`Own identity ${STATUS_WORDS[decisions.identity.status]}`), depends.title);
    assert.ok(depends.title.endsWith(`; activity records ${STATUS_WORDS[decisions.telemetry.status]}`), depends.title);
  }
});

test('derivation: wording for the edges', () => {
  const none = derivation(evaluated({ mcpServers: 0, otherAgents: 0, apis: 0 }));
  assert.match(none[1]?.title ?? '', /^Nothing beyond its model: exit door /);
  const one = derivation(evaluated({ mcpServers: 1, otherAgents: 0, apis: 0 }));
  assert.match(one[1]?.title ?? '', /^1 destination: exit door /);
  const outside = derivation(evaluated({ sensitivity: 'personal', untrusted: true }));
  assert.match(outside[2]?.title ?? '', /^Personal or confidential data, outside content: screening /);
  const write = derivation(evaluated({ actions: 'write' }));
  assert.match(write[3]?.title ?? '', /^Can change things: action rules /);
  assert.match(derivation(evaluated({ creds: 'own' }))[4]?.title ?? '', /^Its own keys: vault /);
  assert.match(derivation(evaluated({ creds: 'user' }))[4]?.title ?? '', /^As the user: vault /);
  const trying = derivation(evaluated({ env: 'trying', mcpServers: 0 }));
  assert.match(trying[5]?.title ?? '', /^Own identity optional; activity records /);
  const elsewhere = derivation(evaluated({ host: 'gke', allowPreview: false }));
  assert.match(elsewhere[0]?.title ?? '', /^On GKE in us-central1: \d of 9 control services can be used$/);
  assert.match(elsewhere[0]?.detail ?? '', /^Not available here: /);
});

// ---------- copy summary ----------

test('copy summary: three lines', () => {
  const url = 'https://example.org/planner/#mcp=3';
  const lines = planSummary(evaluated(), url).split('\n');
  assert.equal(lines.length, 3);
  assert.equal(lines[0], sentenceText(DEFAULT_INPUTS));
  assert.equal(
    lines[1],
    '5 of 9 control services in the plan: own identity, exit door, approved list, access rules and activity records. No warnings.',
  );
  assert.equal(lines[2], url);
});

test('copy summary: problems and warnings are named', () => {
  const evaluation = withChecks(evaluated(), ['error', 'warn', 'warn', 'info']);
  const lines = planSummary(evaluation, 'u').split('\n');
  assert.ok(lines[1]?.endsWith('1 problem: Check 1. 2 warnings: Check 2; Check 3.'), lines[1]);
  for (const state of sweep()) {
    const real = evaluate(state);
    const text = planSummary(real, 'https://example.org/#x');
    assert.equal(text.split('\n').length, 3);
    assert.ok(!/undefined|NaN/.test(text), text);
    const included = PART_IDS.filter((part) => real.plan.decisions[part].included);
    for (const part of included) assert.ok(text.includes(PART_NAMES[part].plain.toLowerCase()), part);
  }
});

// ---------- glossary ----------

test('glossary: the 28 terms of SPEC 17, each with a plain definition and sources that exist', () => {
  assert.equal(TERMS.length, 28);
  assert.equal(new Set(TERMS.map((term) => term.id)).size, 28);
  for (const term of TERMS) {
    assert.equal(termFor(term.id), term);
    assert.ok(term.term.length > 0 && term.plain.length > 0, term.id);
    assert.ok(sentencesOf(term.plain).length <= 2, `${term.id}: at most two sentences`);
    for (const sentence of [...sentencesOf(term.plain), ...sentencesOf(term.more ?? '')]) {
      assert.ok(wordCount(sentence) <= 25, `${term.id}: longer than 25 words: ${sentence}`);
    }
    const text = `${term.term} ${term.plain} ${term.more ?? ''}`;
    assert.ok(!text.includes('\u2014'), `${term.id}: no em-dash`);
    assert.ok(!/Gemini platform/.test(text), term.id);
    assert.ok(!/\b(must|requires?)\b/i.test(text), `${term.id}: "must" and "requires" are kept for required rules`);
    assert.ok(term.sources.length > 0, `${term.id}: cites a fact`);
    for (const id of term.sources) {
      assert.ok(id in SOURCES, `${term.id}: unknown source ${id}`);
      assert.equal(SOURCES[id]?.kind, 'doc', `${term.id}: ${id} is a documentation fact`);
    }
    if (term.part) assert.ok(PART_IDS.includes(term.part), term.id);
  }
  assert.equal(termFor('no-such-term'), undefined);
});

test('glossary: every control service has a term under its plain and its product name', () => {
  /** @type {Record<PartId, string>} */
  const expected = {
    identity: 'agent-identity',
    gatewayIn: 'front-door',
    gatewayOut: 'exit-door',
    registry: 'agent-registry',
    access: 'access-rule',
    armor: 'model-armor',
    governance: 'semantic-governance',
    auth: 'auth-manager',
    telemetry: 'activity-records',
  };
  for (const part of PART_IDS) {
    const term = termFor(expected[part]);
    assert.ok(term, part);
    assert.equal(term.part, part);
    const plain = splitTerms(`See ${PART_NAMES[part].plain.toLowerCase()} for more.`);
    assert.ok(
      plain.some((piece) => typeof piece !== 'string' && piece.id === expected[part]),
      `${PART_NAMES[part].plain} links to ${expected[part]}`,
    );
  }
  for (const part of /** @type {PartId[]} */ (['identity', 'registry', 'armor', 'auth'])) {
    const product = splitTerms(`This is ${PART_NAMES[part].product}.`);
    assert.ok(product.some((piece) => typeof piece !== 'string' && piece.id === expected[part]), PART_NAMES[part].product);
  }
});

test('glossary: a term without a fact of its own says it is this tool\u2019s word', () => {
  assert.match(termFor('control-plane')?.plain ?? '', /^This tool's word for /);
});

test('splitTerms: finds terms, keeps the text whole, links each term once', () => {
  const text = 'The exit door checks the access rules, then the approved list. The exit door blocks the rest.';
  const pieces = splitTerms(text);
  assert.equal(pieces.map((piece) => (typeof piece === 'string' ? piece : piece.text)).join(''), text);
  assert.deepEqual(
    pieces.filter((piece) => typeof piece !== 'string'),
    [
      { text: 'exit door', id: 'exit-door' },
      { text: 'access rules', id: 'access-rule' },
      { text: 'approved list', id: 'agent-registry' },
    ],
  );
});

test('splitTerms: longest spelling wins, case matters for names, parts of words are left alone', () => {
  /** @param {string} text */
  const ids = (text) => splitTerms(text).flatMap((piece) => (typeof piece === 'string' ? [] : [piece.id]));
  assert.deepEqual(ids('The Agent Identity auth manager holds keys.'), ['auth-manager']);
  assert.deepEqual(ids('Agent Identity is chosen at creation.'), ['agent-identity']);
  assert.deepEqual(ids('It is in Preview here.'), ['preview']);
  assert.deepEqual(ids('A preview of the result.'), []);
  assert.deepEqual(ids('Limited Preview (allowlist)'), ['preview']);
  assert.deepEqual(ids('Screening reads the message.'), ['model-armor']);
  assert.deepEqual(ids('tool server (MCP server)'), ['tool-server']);
  assert.deepEqual(ids('Gemini Enterprise Agent Platform'), []);
  assert.deepEqual(ids('employees in Gemini Enterprise'), ['gemini-enterprise']);
  assert.deepEqual(ids('outdoors and indoor'), []);
  assert.deepEqual(ids('The door watches and logs in watch-only mode.'), ['agent-gateway', 'watch-only']);
  assert.deepEqual(ids('an ADK agent'), ['adk']);
  assert.deepEqual(ids(''), []);
  assert.deepEqual(splitTerms(''), ['']);
  assert.deepEqual(splitTerms('Nothing to link.'), ['Nothing to link.']);
});

test('splitTerms: every reason, check and step of many plans survives splitting unchanged', () => {
  for (const state of sweep()) {
    const evaluation = evaluate(state);
    const texts = [
      ...PART_IDS.map((part) => evaluation.plan.decisions[part].why),
      ...evaluation.checks.map((check) => check.text),
      ...evaluation.steps.map((step) => step.why),
      ...evaluation.plan.flow.map((hop) => hop.text),
    ];
    for (const text of texts) {
      const pieces = splitTerms(text);
      assert.equal(pieces.map((piece) => (typeof piece === 'string' ? piece : piece.text)).join(''), text);
      for (const piece of pieces) if (typeof piece !== 'string') assert.ok(termFor(piece.id), piece.id);
    }
  }
});
