// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as names from '../js/names.js';
import { DEFAULT_INPUTS, FIELDS, GROUPS, HAVE_PARTS, OVERRIDE_PILLARS, PART_IDS, PILLAR_IDS, REGIONS, coerce, displayValue, fieldFor, pillarOverrideKey, sanitize } from '../js/fields.js';
import { SOURCES } from '../js/sources.js';

const types = readFileSync(fileURLToPath(new URL('../js/types.js', import.meta.url)), 'utf8');

/**
 * @param {string} name
 * @returns {string[]}
 */
function union(name) {
  const match = types.match(new RegExp(`@typedef \\{([^}]*)\\} ${name}\\b`));
  assert.ok(match, `typedef ${name} not found`);
  return [...(match[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1] ?? '');
}

/** @type {[string, string[], Record<string, unknown>][]} */
const TABLES = [
  ['PILLAR_NAMES', union('PillarId'), names.PILLAR_NAMES],
  ['COMPONENT_INFO', union('ComponentId'), names.COMPONENT_INFO],
  ['CRITICALITY_NAMES', union('Criticality'), names.CRITICALITY_NAMES],
  ['CRITICALITY_SHORT', union('Criticality'), names.CRITICALITY_SHORT],
  ['MULTI_REGION_NAMES', union('MultiRegionMode'), names.MULTI_REGION_NAMES],
  ['MODEL_MODE_NAMES', union('ModelMode'), names.MODEL_MODE_NAMES],
  ['MEMORY_MODE_NAMES', union('MemoryMode'), names.MEMORY_MODE_NAMES],
  ['RAG_MODE_NAMES', union('RagMode'), names.RAG_MODE_NAMES],
  ['EVAL_MODE_NAMES', union('EvalMode'), names.EVAL_MODE_NAMES],
  ['ENCRYPTION_NAMES', union('EncryptionMode'), names.ENCRYPTION_NAMES],
  ['SECRETS_STACK_NAMES', union('SecretsStack'), names.SECRETS_STACK_NAMES],
  ['IDP_STACK_NAMES', union('IdpStack'), names.IDP_STACK_NAMES],
  ['SIEM_STACK_NAMES', union('SiemStack'), names.SIEM_STACK_NAMES],
  ['EVAL_STACK_NAMES', union('EvalStack'), names.EVAL_STACK_NAMES],
  ['AUTHZ_MODEL_NAMES', union('AuthzModel'), names.AUTHZ_MODEL_NAMES],
  ['TOOL_ACCESS_NAMES', union('ToolAccess'), names.TOOL_ACCESS_NAMES],
  ['VERDICT_WORDS', union('PillarVerdict'), names.VERDICT_WORDS],
  ['PILLAR_OVERRIDE_NAMES', union('PillarOverride'), names.PILLAR_OVERRIDE_NAMES],
  ['PART_NAMES', union('PartId'), names.PART_NAMES],
  ['PART_IN_SENTENCE', union('PartId'), names.PART_IN_SENTENCE],
  ['HOST_NAMES', union('Host'), names.HOST_NAMES],
  ['FRAMEWORK_NAMES', union('Framework'), names.FRAMEWORK_NAMES],
  ['FRAMEWORK_SHORT', union('Framework'), names.FRAMEWORK_SHORT],
  ['CALLER_NAMES', union('Callers'), names.CALLER_NAMES],
  ['CALLER_WORDS', union('Callers'), names.CALLER_WORDS],
  ['SENSITIVITY_NAMES', union('Sensitivity'), names.SENSITIVITY_NAMES],
  ['STATUS_WORDS', union('Status'), names.STATUS_WORDS],
  ['BASIS_WORDS', union('Basis'), names.BASIS_WORDS],
  ['STAGE_WORDS', union('Stage'), names.STAGE_WORDS],
  ['MARK_WORDS', union('Mark'), names.MARK_WORDS],
  ['LEVEL_WORDS', union('Level'), names.LEVEL_WORDS],
  ['DEST_NODES', union('DestKind'), names.DEST_NODES],
];

for (const [name, ids, table] of TABLES) {
  test(`${name} has exactly one entry for every id of its union type`, () => {
    assert.ok(ids.length > 0);
    assert.deepEqual(Object.keys(table).sort(), [...ids].sort());
    for (const id of ids) assert.ok(table[id], `${name}.${id}`);
  });
}

test('v3 pillar names, frameworks, and hosts match SPEC-v3', () => {
  assert.equal(names.APP_NAME, 'Gemini Agent Blueprints');
  assert.deepEqual(PILLAR_IDS, ['deploy', 'model', 'identity', 'secrets', 'gateway', 'guardrails', 'memory', 'tools', 'eval', 'resilience']);
  assert.equal(names.FRAMEWORK_NAMES.crewai, 'CrewAI');
  assert.equal(names.FRAMEWORK_NAMES.custom, 'custom code');
  assert.equal(names.hostLabel('cloudrun', true), 'Cloud Run (multi-region)');
  assert.equal(names.hostLabel('gke', true), 'GKE (multi-cluster)');
  assert.equal(names.hostLabel('other'), 'outside Google Cloud');
  assert.equal(names.PLATFORM_NAME, 'Gemini Enterprise Agent Platform');
});

test('COMPONENT_IDS, COMPONENT_INFO, pillarOfComponent, and nodesOf agree', () => {
  assert.equal(names.COMPONENT_IDS.length, 33);
  for (const pillar of PILLAR_IDS) assert.equal(names.pillarOfComponent(pillar), pillar);
  assert.equal(names.pillarOfComponent('cloud-armor'), 'gateway');
  assert.equal(names.pillarOfComponent('model-armor'), 'guardrails');
  assert.equal(names.pillarOfComponent('semantic-gov'), 'guardrails');
  assert.equal(names.pillarOfComponent('auth-manager'), 'secrets');
  assert.equal(names.pillarOfComponent('secret-manager'), 'secrets');
  assert.equal(names.pillarOfComponent('hashicorp-vault'), 'secrets');
  assert.equal(names.pillarOfComponent('kms-ekm'), 'secrets');
  assert.equal(names.pillarOfComponent('sessions'), 'memory');
  assert.equal(names.pillarOfComponent('memory-bank'), 'memory');
  assert.equal(names.pillarOfComponent('rag-grounding'), 'tools');
  assert.equal(names.pillarOfComponent('catalog'), 'tools');
  assert.equal(names.pillarOfComponent('dest:a2a'), 'tools');
  assert.equal(names.pillarOfComponent('dest:api'), 'tools');
  assert.equal(names.pillarOfComponent('eval-engine'), 'eval');
  assert.equal(names.pillarOfComponent('cloud-trace-log'), 'eval');
  assert.equal(names.pillarOfComponent('log-router-pubsub'), 'eval');
  assert.equal(names.pillarOfComponent('external-siem'), 'eval');
  assert.equal(names.pillarOfComponent('caller', DEFAULT_INPUTS), 'deploy');
  assert.equal(names.pillarOfComponent('caller', { ...DEFAULT_INPUTS, idpStack: 'byo-idp' }), 'identity');
  for (const part of PART_IDS) {
    assert.ok(names.nodesOf(part).length > 0);
    for (const comp of names.nodesOf(part)) assert.ok(names.COMPONENT_IDS.includes(comp));
  }
});

test('forty-two v3 fields: thirty-four ordinary inputs, seven pillar overrides, have; codes are unique', () => {
  assert.equal(FIELDS.length, 42);
  assert.equal(FIELDS.filter((field) => field.key.startsWith('ov_')).length, 7);
  assert.deepEqual(FIELDS.map((field) => field.key), Object.keys(DEFAULT_INPUTS));
  assert.equal(new Set(FIELDS.map((field) => field.code)).size, 42);
  assert.equal(fieldFor('toolAccess').code, 'ta');
  assert.equal(fieldFor('criticality').code, 'ct');
  assert.equal(fieldFor('modelMode').code, 'mm');
  assert.equal(fieldFor('memoryMode').code, 'mem');
  assert.equal(fieldFor('ragMode').code, 'rag');
  assert.equal(fieldFor('evalMode').code, 'ev');
  assert.equal(fieldFor('encryption').code, 'enc');
  assert.equal(fieldFor('secretsStack').code, 'sec');
  assert.equal(fieldFor('idpStack').code, 'idp');
  assert.equal(fieldFor('siemStack').code, 'siem');
  assert.equal(fieldFor('evalStack').code, 'evs');
  assert.equal(fieldFor('authzModel').code, 'az');
  assert.equal(fieldFor('have').code, 'hv');
  for (const field of FIELDS) for (const id of field.sources) assert.ok(SOURCES[id], `${field.key}: ${id}`);
  assert.deepEqual(OVERRIDE_PILLARS, ['identity', 'secrets', 'gateway', 'guardrails', 'memory', 'tools', 'eval']);
  assert.equal(pillarOverrideKey('deploy'), null);
  assert.equal(pillarOverrideKey('model'), null);
  assert.equal(pillarOverrideKey('resilience'), null);
  assert.equal(pillarOverrideKey('secrets'), 'ov_secrets');
  assert.deepEqual(HAVE_PARTS, ['gatewayIn', 'gatewayOut', 'armor', 'governance']);
});

test('groups cover every non-meta field once in order; project and agent live in meta', () => {
  assert.deepEqual(GROUPS.map((group) => group.label), [
    '1. Workload & Criticality',
    '2. Stack & Model',
    '3. Memory, RAG, Tools & Evals',
    '4. Security, KMS & Compliance',
    '5. Customer BYO / 3P Stack',
    'Pillar overrides',
  ]);
  assert.deepEqual(GROUPS.flatMap((group) => group.keys), FIELDS.filter((field) => field.group !== 'meta').map((field) => field.key));
  assert.deepEqual(FIELDS.filter((field) => field.group === 'meta').map((field) => field.key), ['project', 'agent']);
  assert.equal(GROUPS[GROUPS.length - 1]?.collapsed, true);
});

test('defaults and sanitize/coerce work for v3 inputs', () => {
  assert.deepEqual(sanitize({}), { ...DEFAULT_INPUTS, have: [] });
  assert.equal(DEFAULT_INPUTS.criticality, 'tier2');
  assert.equal(DEFAULT_INPUTS.modelMode, 'gemini-payg');
  assert.equal(DEFAULT_INPUTS.memoryMode, 'sessions');
  assert.equal(DEFAULT_INPUTS.evalMode, 'offline');
  assert.equal(DEFAULT_INPUTS.encryption, 'google-managed');
  assert.equal(DEFAULT_INPUTS.project, '');
  assert.equal(DEFAULT_INPUTS.agent, '');
  assert.ok(REGIONS.includes(DEFAULT_INPUTS.region));
  for (const field of FIELDS) {
    if (field.type === 'choice') assert.ok(field.choices?.some((choice) => choice.value === DEFAULT_INPUTS[field.key]), field.key);
    assert.ok(displayValue(field, DEFAULT_INPUTS).length > 0, field.key);
  }
  assert.equal(coerce(fieldFor('project'), ''), '');
  assert.equal(coerce(fieldFor('agent'), ''), '');
  assert.equal(coerce(fieldFor('project'), 'BAD'), undefined);
  assert.equal(coerce(fieldFor('agent'), 'a'.repeat(50)), undefined);
  const out = sanitize({
    criticality: 'tier1',
    modelMode: 'gemini-pt',
    memoryMode: 'external-dr',
    encryption: 'ekm',
    secretsStack: 'hashicorp-vault',
    ov_eval: 'opt2',
    mcpServers: 99,
  });
  assert.equal(out.criticality, 'tier1');
  assert.equal(out.modelMode, 'gemini-pt');
  assert.equal(out.memoryMode, 'external-dr');
  assert.equal(out.encryption, 'ekm');
  assert.equal(out.secretsStack, 'hashicorp-vault');
  assert.equal(out.ov_eval, 'opt2');
  assert.equal(out.mcpServers, 50);
  assert.equal(coerce(fieldFor('criticality'), 'tier4'), undefined);
});
