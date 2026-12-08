// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as names from '../js/names.js';
import { DEFAULT_INPUTS, FIELDS, GROUPS, HAVE_PARTS, OVERRIDE_PARTS, PART_IDS, REGIONS, coerce, displayValue, fieldFor, overrideKey, sanitize } from '../js/fields.js';
import { SOURCES } from '../js/sources.js';

const types = readFileSync(fileURLToPath(new URL('../js/types.js', import.meta.url)), 'utf8');

/**
 * The members of a string-literal union typedef in js/types.js.
 * @param {string} name
 * @returns {string[]}
 */
function union(name) {
  const match = types.match(new RegExp(`@typedef \\{([^}]*)\\} ${name}\\b`));
  assert.ok(match, `typedef ${name} not found`);
  return [...(match[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1] ?? '');
}

/** NodeId spans two lines in types.js. */
function nodeIds() {
  const match = types.match(/@typedef \{('caller'[\s\S]*?)\} NodeId/);
  assert.ok(match);
  return [...(match[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1] ?? '');
}

/** @type {[string, string[], Record<string, unknown>][]} */
const TABLES = [
  ['PART_NAMES', union('PartId'), names.PART_NAMES],
  ['PART_IN_SENTENCE', union('PartId'), names.PART_IN_SENTENCE],
  ['NODE_NAMES', nodeIds(), names.NODE_NAMES],
  ['HOST_NAMES', union('Host'), names.HOST_NAMES],
  ['FRAMEWORK_NAMES', union('Framework'), names.FRAMEWORK_NAMES],
  ['FRAMEWORK_SHORT', union('Framework'), names.FRAMEWORK_SHORT],
  ['CALLER_NAMES', union('Callers'), names.CALLER_NAMES],
  ['CALLER_WORDS', union('Callers'), names.CALLER_WORDS],
  ['SENSITIVITY_NAMES', union('Sensitivity'), names.SENSITIVITY_NAMES],
  ['OVERRIDE_NAMES', union('Override'), names.OVERRIDE_NAMES],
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

test('the words of SPEC section 2 are as written there', () => {
  assert.equal(names.APP_NAME, 'Agent Control Plane Planner');
  assert.deepEqual(
    PART_IDS.map((part) => `${names.PART_NAMES[part].plain} / ${names.PART_NAMES[part].product}`),
    [
      'Own identity / Agent Identity',
      'Front door / Agent Gateway (Client-to-Agent)',
      'Exit door / Agent Gateway (Agent-to-Anywhere)',
      'Approved list / Agent Registry',
      'Access rules / IAM Unified Access Policies',
      'Content screening / Model Armor',
      'Action rules / Semantic governance policies',
      'Credentials vault / Agent Identity auth manager',
      'Activity records / Agent observability',
    ],
  );
  assert.deepEqual(names.STATUS_WORDS, { needed: 'in the plan', optional: 'optional', notNeeded: 'not needed', unavailable: 'not available here' });
  assert.deepEqual(names.STAGE_WORDS, { ga: 'generally available', preview: 'Preview', limited: 'Limited Preview (allowlist)', unstated: 'no launch stage stated' });
  assert.equal(names.hostLabel('runtime'), "Google's managed service (Agent Runtime)");
  assert.equal(names.hostLabel('cloudrun'), 'serverless containers (Cloud Run)');
  assert.equal(names.hostLabel('gke'), 'our Kubernetes cluster on Google Cloud (GKE)');
  assert.equal(names.hostLabel('other'), 'Kubernetes outside Google Cloud');
  assert.equal(names.FRAMEWORK_NAMES.adk, "Google's agent kit (ADK)");
  assert.equal(names.CALLER_NAMES.ge, "employees in Google's workplace assistant (Gemini Enterprise)");
  assert.equal(names.PLATFORM_NAME, 'Gemini Enterprise Agent Platform');
});

test('every part name cites facts that exist', () => {
  for (const part of PART_IDS) {
    assert.ok(names.PART_NAMES[part].sources.length > 0);
    for (const id of names.PART_NAMES[part].sources) assert.ok(SOURCES[id], id);
  }
});

test('partOf and nodesOf agree', () => {
  assert.deepEqual([...names.NODE_IDS].sort(), nodeIds().sort());
  for (const node of names.NODE_IDS) {
    const part = names.partOf(node);
    if (part) assert.ok(names.nodesOf(part).includes(node), `${node} is one of the nodes of ${part}`);
    else assert.ok(node === 'caller' || node === 'agent' || node.startsWith('dest:'), node);
  }
  for (const part of PART_IDS) {
    const nodes = names.nodesOf(part);
    assert.ok(nodes.length > 0, part);
    for (const node of nodes) assert.equal(names.partOf(node), part);
  }
  assert.deepEqual(names.nodesOf('armor'), ['armorIn', 'armorOut']);
  assert.deepEqual(names.nodesOf('identity'), ['identity']);
  assert.equal(names.partOf('armorIn'), 'armor');
  assert.equal(names.partOf('dest:model'), null);
});

test('count and joinWords', () => {
  assert.equal(names.count(1, 'tool server'), '1 tool server');
  assert.equal(names.count(3, 'tool server'), '3 tool servers');
  assert.equal(names.joinWords([]), '');
  assert.equal(names.joinWords(['a']), 'a');
  assert.equal(names.joinWords(['a', 'b']), 'a and b');
  assert.equal(names.joinWords(['a', 'b', 'c'], 'or'), 'a, b or c');
});

// ---- fields.js (SPEC 4.2) ---------------------------------------------------------------------------------

test('thirty fields: twenty-one ordinary inputs, eight overrides, have; codes are unique', () => {
  assert.equal(FIELDS.length, 30);
  assert.equal(FIELDS.filter((field) => field.key.startsWith('ov_')).length, 8);
  assert.deepEqual(FIELDS.map((field) => field.key), Object.keys(DEFAULT_INPUTS));
  assert.equal(new Set(FIELDS.map((field) => field.code)).size, 30);
  assert.deepEqual(
    FIELDS.slice(0, 21).map((field) => field.code),
    ['fw', 'h', 'r', 'e', 'c', 'm', 'mcp', 'ag', 'api', 'gd', 'cr', 'pd', 's', 'act', 'ut', 'pv', 'vs', 'ck', 'hp', 'p', 'n'],
  );
  assert.deepEqual(FIELDS.slice(21, 29).map((field) => field.code), OVERRIDE_PARTS.map((part) => `o.${part}`));
  assert.equal(fieldFor('have').code, 'hv');
  for (const field of FIELDS) for (const id of field.sources) assert.ok(SOURCES[id], `${field.key}: ${id}`);
  assert.deepEqual(PART_IDS, ['identity', 'gatewayIn', 'gatewayOut', 'registry', 'access', 'armor', 'governance', 'auth', 'telemetry']);
  assert.deepEqual(HAVE_PARTS, ['gatewayIn', 'gatewayOut', 'armor', 'governance']);
  assert.equal(overrideKey('access'), null);
  assert.equal(overrideKey('armor'), 'ov_armor');
});

test('groups cover every field once, in the order of SPEC 4.3', () => {
  assert.deepEqual(GROUPS.map((group) => group.label), ['Agent', 'Callers', 'Reaches', 'Risk', 'Compliance', 'Names', 'Your choices']);
  assert.deepEqual(GROUPS.flatMap((group) => group.keys), FIELDS.map((field) => field.key));
  assert.equal(GROUPS[GROUPS.length - 1]?.collapsed, true);
  for (const field of FIELDS) assert.ok(GROUPS.some((group) => group.id === field.group), field.key);
});

test('the defaults are those of SPEC 4.2 and are valid', () => {
  assert.deepEqual(sanitize({}), { ...DEFAULT_INPUTS, have: [] });
  assert.deepEqual(sanitize({ ...DEFAULT_INPUTS }), { ...DEFAULT_INPUTS, have: [] });
  assert.equal(DEFAULT_INPUTS.framework, 'adk');
  assert.equal(DEFAULT_INPUTS.region, 'us-central1');
  assert.equal(DEFAULT_INPUTS.mcpServers, 2);
  assert.equal(DEFAULT_INPUTS.googleData, true);
  assert.equal(DEFAULT_INPUTS.allowPreview, true);
  assert.ok(REGIONS.includes(DEFAULT_INPUTS.region));
  for (const field of FIELDS) {
    if (field.type === 'choice') assert.ok(field.choices?.some((choice) => choice.value === DEFAULT_INPUTS[field.key]), field.key);
    assert.ok(displayValue(field, DEFAULT_INPUTS).length > 0, field.key);
  }
});

test('sanitize never throws and falls back to the default on anything invalid', () => {
  for (const raw of [null, undefined, 3, 'x', [], { host: 'mars', mcpServers: 'many', googleData: 'maybe', project: 'Bad Project', agent: '-x', have: 7, region: 'us-west9', ov_armor: 'yes', extra: 1 }]) {
    assert.deepEqual(sanitize(/** @type {any} */ (raw)), { ...DEFAULT_INPUTS, have: [] });
  }
  const out = sanitize({ mcpServers: 99, otherAgents: -3, apis: '7', have: ['governance', 'gatewayIn', 'gatewayIn', 'access'], project: 'acme-prod-1', agent: 'a1', pv: false });
  assert.equal(out.mcpServers, 50);
  assert.equal(out.otherAgents, 0);
  assert.equal(out.apis, 7);
  assert.deepEqual(out.have, ['gatewayIn', 'governance']);
  assert.equal(out.project, 'acme-prod-1');
  assert.equal(out.agent, 'a1');
  assert.ok(!('extra' in out) && !('pv' in out));
});

test('coerce turns URL text into values, and returns undefined for what it cannot use', () => {
  assert.equal(coerce(fieldFor('googleData'), '0'), false);
  assert.equal(coerce(fieldFor('googleData'), 'true'), true);
  assert.equal(coerce(fieldFor('googleData'), 'yes'), undefined);
  assert.equal(coerce(fieldFor('host'), 'gke'), 'gke');
  assert.equal(coerce(fieldFor('host'), 'GKE'), undefined);
  assert.equal(coerce(fieldFor('mcpServers'), '12'), 12);
  assert.equal(coerce(fieldFor('mcpServers'), '1e9'), undefined);
  assert.equal(coerce(fieldFor('mcpServers'), ''), undefined);
  assert.equal(coerce(fieldFor('project'), 'ab'), undefined);
  assert.deepEqual(coerce(fieldFor('have'), 'armor.gatewayOut'), ['gatewayOut', 'armor']);
  assert.deepEqual(coerce(fieldFor('have'), ''), []);
});
