// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_INPUTS, FIELDS, PART_IDS, PILLAR_IDS, sanitize } from '../js/fields.js';
import { evaluate } from '../js/model.js';
import { PART_NAMES, PILLAR_NAMES } from '../js/names.js';
import { SOURCES } from '../js/sources.js';
import { EXAMPLES, exampleInputs } from '../js/examples.js';
import { TERMS, splitTerms, termFor } from '../js/glossary.js';
import {
  DERIVATION_NAMES,
  derivation,
  derivationSteps,
  headline,
  pageTitle,
  planSummary,
  sentenceParts,
  sentenceText,
  statusLine,
  tabTitle,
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

/** Plans to try every wording on. */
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
      for (const framework of /** @type {const} */ (['adk', 'langgraph', 'crewai', 'custom'])) {
        all.push(exampleInputs(example, inputs({ host, framework })));
        all.push(exampleInputs(example, inputs({ host, framework, allowPreview: false, have: ['gatewayOut'] })));
      }
    }
  }
  all.push(inputs({ mcpServers: 0, otherAgents: 0, apis: 0, googleData: false }));
  all.push(inputs({ criticality: 'tier1', host: 'cloudrun', multiRegion: 'auto', vpcsc: true, encryption: 'ekm', dataResidency: true }));
  all.push(inputs({ criticality: 'tier2', host: 'gke', multiRegion: 'multi', enableGovernance: true, sandbox: true }));
  all.push(inputs({ secretsStack: 'hashicorp-vault', idpStack: 'byo-idp', siemStack: 'byo-siem', evalStack: 'hybrid-eval', ragMode: 'byo-vector-external' }));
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

// ---------- plain-English summary sentence ----------

test('sentence: the defaults and archetypes read cleanly', () => {
  assert.equal(
    sentenceText(DEFAULT_INPUTS),
    'A Tier 2 (business) ADK agent on Agent Runtime, used by people through our app, reaches 2 tool servers and Google Cloud data and handles internal data. It only reads.',
  );
  for (const example of EXAMPLES) {
    const text = sentenceText(exampleState(example.id));
    assert.ok(text.length > 40 && !text.includes('undefined'), example.id);
    assert.ok(!text.includes('\u2014'), example.id);
  }
  assert.ok(sentenceText(inputs({ authzModel: 'user-obo' })).includes('using user On-Behalf-Of permissions.'));
  assert.ok(sentenceText(inputs({ authzModel: 'hitl-policy', actions: 'write' })).includes('with Human-in-the-Loop (HITL) approval.'));
});

test('sentence: seven pieces in order, and destinations handle singular, plural, sandbox, and user sign-in', () => {
  for (const state of sweep()) {
    const parts = sentenceParts(state);
    assert.deepEqual(
      parts.filter((part) => part.blank).map((part) => part.blank),
      ['criticality', 'framework', 'host', 'callers', 'destinations', 'sensitivity', 'actions'],
    );
    assert.equal(parts.map((part) => part.text).join(''), sentenceText(state));
    assert.ok(!sentenceText(state).includes('undefined'));
  }

  /** @param {Partial<Inputs>} patch */
  const reaches = (patch) =>
    sentenceParts(inputs({ mcpServers: 0, otherAgents: 0, apis: 0, googleData: false, ...patch })).find(
      (part) => part.blank === 'destinations',
    )?.text;
  assert.equal(reaches({}), 'only its Gemini model');
  assert.equal(reaches({ mcpServers: 1 }), '1 tool server');
  assert.equal(reaches({ mcpServers: 2, googleData: true }), '2 tool servers and Google Cloud data');
  assert.equal(reaches({ sandbox: true }), 'an isolated sandbox');
  assert.equal(reaches({ ragMode: 'vertex-ai-search' }), 'Agent Search grounding');
  assert.equal(reaches({ ragMode: 'byo-vector-external' }), 'an external vector database');
  assert.equal(reaches({ modelMode: 'external-llm' }), 'an outside AI model');
  assert.equal(reaches({ creds: 'user' }), 'only its Gemini model, signing in as the user');
  assert.equal(reaches({ mcpServers: 1, toolAccess: 'apigee-proxy' }), '1 tool server via Apigee proxy');
  assert.equal(reaches({ mcpServers: 1, toolAccess: 'apigee-checks' }), '1 tool server checked by Apigee');
});

// ---------- headline, status line (Posture Strip), tab title ----------

test('headline: counts recommended and deferred pillars out of 10, plus host, model, memory, and RPO/RTO', () => {
  for (const state of sweep()) {
    const evaluation = evaluate(state);
    const answer = headline(evaluation);
    assert.equal(answer.of, 10);
    assert.equal(answer.recommended + answer.deferred, 10);
    assert.equal(answer.stepsLeft, evaluation.steps.filter((step) => !step.done).length);
    assert.ok(answer.stepsLeft >= 1);
    assert.ok(answer.rpoTarget.length > 0 && answer.rtoTarget.length > 0);
    assert.ok(answer.host.length > 0 && answer.model.length > 0 && answer.memory.length > 0);
    assert.ok(answer.label.includes('of 10 pillars'));
    assert.ok(answer.label.includes('RPO '));
    assert.ok(!answer.label.includes('\u2014'));
  }
  const done = headline(evaluated({ have: ['gatewayOut'] }));
  assert.ok(done.stepsLeft < headline(evaluated()).stepsLeft, 'a part already set up leaves fewer steps');

  // Resolved memory and blocked count in headline & planSummary (v3.6 / v3.6.1).
  const promotedEval = evaluated({
    host: 'runtime',
    criticality: 'tier1',
    encryption: 'ekm',
    memoryMode: 'memory-bank',
    vpcsc: true,
    dataResidency: true,
  });
  assert.equal(headline(promotedEval).memory, 'Multi-region Spanner/Firestore');

  const blockedEval = evaluated({
    modelMode: 'gemini-global',
    dataResidency: true,
  });
  const blockedHeadline = headline(blockedEval);
  assert.ok(blockedHeadline.blocked >= 1);
  assert.ok(blockedHeadline.label.includes('blocked'));
  const summaryText = planSummary(blockedEval, 'https://example.org/#x');
  assert.ok(summaryText.includes('Blocked ('));
});

test('status line (Posture Strip): includes RPO/RTO, Verified SLA, Checks, and Steps with valid v3 tabs', () => {
  const base = evaluated();
  /** @param {Level[]} levels */
  const texts = (levels) => statusLine(withChecks(base, levels)).map((segment) => segment.text);

  assert.ok(texts([])[0]?.startsWith('RPO '), 'RPO/RTO segment first');
  assert.ok(texts([]).some((text) => /SLA/.test(text)), 'SLA segment included');
  assert.ok(texts(['error', 'warn', 'info']).includes('1 problem'));
  assert.ok(texts(['error', 'warn', 'info']).includes('1 warning'));
  assert.ok(texts(['error', 'warn', 'info']).includes('1 note'));
  assert.ok(texts([]).includes('No problems'));
  assert.ok(texts([]).some((text) => /\d+ setup steps?/.test(text)));

  const validTabs = new Set(['blueprint', 'explain', 'compare', 'checks', 'setup']);
  for (const state of sweep()) {
    const evaluation = evaluate(state);
    const line = statusLine(evaluation);
    const joined = line.map((segment) => segment.text).join(' \u00b7 ');
    assert.ok(line.length >= 4);
    for (const seg of line) {
      if (seg.tab) assert.ok(validTabs.has(seg.tab), `unexpected tab ${seg.tab}`);
    }
    assert.ok(!/undefined|NaN|\b0 /.test(joined), joined);
    assert.ok(!joined.includes('\u2014'));
  }
});

test('tab title', () => {
  assert.equal(pageTitle, tabTitle);
  for (const state of sweep()) {
    const evaluation = evaluate(state);
    const { recommended, stepsLeft } = headline(evaluation);
    assert.equal(
      tabTitle(evaluation),
      `${recommended} of 10 pillars recommended, ${stepsLeft} ${stepsLeft === 1 ? 'step' : 'steps'} \u00b7 Gemini Agent Blueprints`,
    );
  }
});

// ---------- derivation (7 steps across 10 pillars) ----------

test('derivationSteps: seven steps covering all 10 pillars and 9 parts, valid sources and copy length', () => {
  assert.equal(derivation, derivationSteps);
  assert.equal(DERIVATION_NAMES.length, 7);
  const keys = new Set(FIELDS.map((field) => field.key));
  for (const state of sweep()) {
    const evaluation = evaluate(state);
    const steps = derivationSteps(evaluation);
    assert.equal(steps.length, 7);
    const coveredPillars = new Set(steps.flatMap((step) => step.pillars));
    assert.deepEqual([...coveredPillars].sort(), [...PILLAR_IDS].sort(), 'all 10 pillars covered');
    const coveredParts = new Set(steps.flatMap((step) => step.parts));
    assert.deepEqual([...coveredParts].sort(), [...PART_IDS].sort(), 'all 9 parts covered');

    for (const step of steps) {
      assert.ok(step.title.length > 0 && step.detail.length > 0);
      assert.ok(!/undefined|NaN/.test(step.title + step.detail), step.title + step.detail);
      assert.ok(!step.title.includes('\u2014') && !step.detail.includes('\u2014'));
      assert.ok(/[.]$/.test(step.detail), `detail ends with a period: ${step.detail}`);
      assert.ok(step.inputs.length > 0);
      for (const key of step.inputs) assert.ok(keys.has(key), key);
      assert.ok(step.sources.length > 0, step.title);
      for (const id of step.sources) assert.ok(id in SOURCES, `unknown source ${id}`);
      for (const sentence of sentencesOf(step.detail)) {
        assert.ok(wordCount(sentence) <= 25, `longer than 25 words: ${sentence}`);
      }
    }
  }
});

// ---------- copy summary ----------

test('copy summary: three lines with 10 pillars, blueprint RPO/RTO, and URL', () => {
  const url = 'https://example.org/planner/#mcp=3';
  const lines = planSummary(evaluated(), url).split('\n');
  assert.equal(lines.length, 3);
  assert.equal(lines[0], sentenceText(DEFAULT_INPUTS));
  assert.ok(lines[1]?.includes('of 10 pillars recommended'));
  assert.ok(lines[1]?.includes('Blueprint RPO'));
  assert.equal(lines[2], url);

  for (const state of sweep()) {
    const real = evaluate(state);
    const text = planSummary(real, 'https://example.org/#x');
    assert.equal(text.split('\n').length, 3);
    assert.ok(!/undefined|NaN/.test(text), text);
    assert.ok(!text.includes('\u2014'), text);
    for (const id of PILLAR_IDS) {
      if (real.pillars[id].verdict === 'recommended') {
        assert.ok(text.includes(PILLAR_NAMES[id].short), id);
      }
    }
  }
});

// ---------- glossary ----------

test('glossary: 77 terms (v1 + v2 + v3), plain definitions, valid sources, copy rules', () => {
  assert.equal(TERMS.length, 77);
  assert.equal(new Set(TERMS.map((term) => term.id)).size, 77);
  for (const id of [
    'spiffe',
    'iap',
    'sla',
    'rpo-rto',
    'wif',
    'workforce-if',
    'idp',
    'swp',
    'alb',
    'otlp',
    'apigee',
    'secret-manager',
    'hashicorp-vault',
    'cmek',
    'ekm',
    'hsm',
    'kmip',
    'csi',
    'provisioned-throughput',
    'maas',
    'global-vs-residency',
    'hitl',
    'siem',
    'secops',
    'hec',
    'apm',
    'sdp',
    'iac',
    'sessions',
    'memory-bank',
    'cloud-spanner',
    'ttl',
    'rag',
    'sandboxes',
    'agent-search',
    'rag-engine',
    'byo-vector',
    'byo-vector-external',
    'ragas-deepeval',
    'axt',
    'acl',
    'agent-garden',
    'agents-cli',
    'geap-topology',
    'rbac',
    'obo',
    'authn-authz',
    'mcp-discovery-proxy',
    'apigee-extproc',
    'parse-payload',
  ]) {
    assert.ok(termFor(id), `missing term ${id}`);
  }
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
});

test('splitTerms: finds v1, v2, and v3 terms, keeps text whole, links each term once', () => {
  const text = 'The egress gateway uses HashiCorp Vault, Cloud EKM, Provisioned Throughput, Workforce Identity Federation, and SIEM.';
  const pieces = splitTerms(text);
  assert.equal(pieces.map((piece) => (typeof piece === 'string' ? piece : piece.text)).join(''), text);
  assert.deepEqual(
    pieces.filter((piece) => typeof piece !== 'string'),
    [
      { text: 'egress gateway', id: 'exit-door' },
      { text: 'HashiCorp Vault', id: 'hashicorp-vault' },
      { text: 'Cloud EKM', id: 'ekm' },
      { text: 'Provisioned Throughput', id: 'provisioned-throughput' },
      { text: 'Workforce Identity Federation', id: 'workforce-if' },
      { text: 'SIEM', id: 'siem' },
    ],
  );
  assert.deepEqual(splitTerms(''), ['']);
});
