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
  ['CRITICALITY_NAMES', union('Criticality'), names.CRITICALITY_NAMES],
  ['CRITICALITY_SHORT', union('Criticality'), names.CRITICALITY_SHORT],
  ['MULTI_REGION_NAMES', union('MultiRegionMode'), names.MULTI_REGION_NAMES],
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

test('v2 pillar names, frameworks, and hosts match SPEC-v2', () => {
  assert.equal(names.APP_NAME, 'Agent Control Plane Planner');
  assert.deepEqual(PILLAR_IDS, ['deploy', 'identity', 'gateway', 'guardrails', 'tools', 'catalog', 'observe', 'resilience']);
  assert.equal(names.FRAMEWORK_NAMES.crewai, 'CrewAI');
  assert.equal(names.FRAMEWORK_NAMES.custom, 'custom code');
  assert.equal(names.hostLabel('cloudrun', true), 'Cloud Run (multi-region)');
  assert.equal(names.hostLabel('gke', true), 'GKE (multi-cluster)');
  assert.equal(names.hostLabel('other'), 'outside Google Cloud');
  assert.equal(names.PLATFORM_NAME, 'Gemini Enterprise Agent Platform');
});

test('SVG_NODE_IDS and pillarOf/partOf/nodesOf agree', () => {
  assert.equal(names.SVG_NODE_IDS.length, 14);
  for (const pillar of PILLAR_IDS) assert.equal(names.pillarOf(pillar), pillar);
  assert.equal(names.pillarOf('caller'), null);
  assert.equal(names.pillarOf('dest:model'), null);
  for (const part of PART_IDS) {
    assert.ok(names.nodesOf(part).length > 0);
    for (const node of names.nodesOf(part)) assert.ok(names.SVG_NODE_IDS.includes(node));
  }
});

test('thirty v2 fields: twenty-three ordinary inputs, six pillar overrides, have; codes are unique', () => {
  assert.equal(FIELDS.length, 30);
  assert.equal(FIELDS.filter((field) => field.key.startsWith('ov_')).length, 6);
  assert.deepEqual(FIELDS.map((field) => field.key), Object.keys(DEFAULT_INPUTS));
  assert.equal(new Set(FIELDS.map((field) => field.code)).size, 30);
  assert.equal(fieldFor('criticality').code, 'ct');
  assert.equal(fieldFor('multiRegion').code, 'mr');
  assert.equal(fieldFor('enableGovernance').code, 'sg');
  assert.equal(fieldFor('have').code, 'hv');
  for (const field of FIELDS) for (const id of field.sources) assert.ok(SOURCES[id], `${field.key}: ${id}`);
  assert.deepEqual(OVERRIDE_PILLARS, ['identity', 'gateway', 'guardrails', 'tools', 'catalog', 'observe']);
  assert.equal(pillarOverrideKey('deploy'), null);
  assert.equal(pillarOverrideKey('resilience'), null);
  assert.equal(pillarOverrideKey('gateway'), 'ov_gateway');
  assert.deepEqual(HAVE_PARTS, ['gatewayIn', 'gatewayOut', 'armor', 'governance']);
});

test('groups cover every field once in order', () => {
  assert.deepEqual(GROUPS.map((group) => group.label), ['Agent', 'Callers', 'Reaches', 'Risk', 'Compliance', 'Names', 'Your choices']);
  assert.deepEqual(GROUPS.flatMap((group) => group.keys), FIELDS.map((field) => field.key));
  assert.equal(GROUPS[GROUPS.length - 1]?.collapsed, true);
});

test('defaults and sanitize/coerce work for v2 inputs', () => {
  assert.deepEqual(sanitize({}), { ...DEFAULT_INPUTS, have: [] });
  assert.equal(DEFAULT_INPUTS.criticality, 'tier2');
  assert.equal(DEFAULT_INPUTS.multiRegion, 'auto');
  assert.equal(DEFAULT_INPUTS.enableGovernance, false);
  assert.ok(REGIONS.includes(DEFAULT_INPUTS.region));
  for (const field of FIELDS) {
    if (field.type === 'choice') assert.ok(field.choices?.some((choice) => choice.value === DEFAULT_INPUTS[field.key]), field.key);
    assert.ok(displayValue(field, DEFAULT_INPUTS).length > 0, field.key);
  }
  const out = sanitize({ criticality: 'tier1', multiRegion: 'multi', framework: 'crewai', enableGovernance: true, ov_gateway: 'opt2', mcpServers: 99 });
  assert.equal(out.criticality, 'tier1');
  assert.equal(out.multiRegion, 'multi');
  assert.equal(out.framework, 'crewai');
  assert.equal(out.enableGovernance, true);
  assert.equal(out.ov_gateway, 'opt2');
  assert.equal(out.mcpServers, 50);
  assert.equal(coerce(fieldFor('criticality'), 'tier4'), undefined);
});
