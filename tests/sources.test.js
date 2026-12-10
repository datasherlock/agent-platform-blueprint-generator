// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FACTS } from '../js/facts.js';
import { CONVENTIONS } from '../js/conventions.js';
import { CHECKED_ON, SOURCES, sourceFor } from '../js/sources.js';
import { FIELDS, PART_IDS, PILLAR_IDS } from '../js/fields.js';
import { COMPONENT_IDS, COMPONENT_INFO, PART_NAMES } from '../js/names.js';
import { evaluate } from '../js/model.js';
import { FACTS_MD, parseFacts, splitRow } from '../tools/build-facts.mjs';
import { sweep } from './sweep.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const rows = new Map(parseFacts(readFileSync(FACTS_MD, 'utf8')).map((fact) => [fact.id, fact]));

test('the fact tables of docs/FACTS.md parse: 1932 facts including V2 and V3/V3.10 Addenda', () => {
  assert.equal(rows.size, 1932);
  assert.deepEqual(splitRow('| `a` | x \\| y | z |'), ['`a`', 'x | y', 'z']);
  assert.ok(rows.has('ha-run-sla'));
  assert.ok(rows.has('alt-obs-otlp-url'));
  assert.ok(rows.has('kms-ekm-partners'));
  assert.ok(rows.has('rag-overview'));
});

test('every entry of js/facts.js matches its row in docs/FACTS.md word for word (A4)', () => {
  const ids = Object.keys(FACTS);
  assert.ok(ids.length > 0);
  for (const id of ids) {
    const row = rows.get(id);
    assert.ok(row, `${id} is in js/facts.js but not in docs/FACTS.md`);
    assert.deepEqual({ ...FACTS[id] }, row, id);
  }
});

test('every doc source has a quote, a claim, an https page and a launch stage; all were checked on CHECKED_ON', () => {
  assert.equal(CHECKED_ON, '2026-12-09');
  for (const [id, source] of Object.entries(SOURCES)) {
    assert.equal(source.id, id);
    if (source.kind === 'none') {
      assert.match(id, /^c-/);
      assert.ok(source.note.length > 20, id);
      continue;
    }
    assert.ok(source.quote.trim().length > 0, `${id} quote`);
    assert.ok(source.claim.trim().length > 0, `${id} claim`);
    assert.match(source.url, /^https:\/\/[^\s]+$/, id);
    assert.ok(source.page.length > 0, `${id} page`);
    assert.ok(['GA', 'Preview', 'not stated'].includes(source.stage), `${id} stage`);
    assert.equal(source.checked, CHECKED_ON, id);
  }
  assert.throws(() => sourceFor('no-such-fact'), /Unknown source id/);
});

test('every source id written in a module exists (A3)', () => {
  /** @type {Map<string, string>} */
  const found = new Map();
  for (const name of readdirSync(`${root}js`)) {
    if (!name.endsWith('.js') || name === 'facts.js') continue;
    const text = readFileSync(`${root}js/${name}`, 'utf8');
    for (const list of text.matchAll(/\b(?:sources|disagrees|facts)\s*:\s*\[([^\]]*)\]/g)) {
      for (const id of (list[1] ?? '').matchAll(/['"`]([a-z0-9]+(?:-[a-z0-9]+)+)['"`]/g)) found.set(id[1] ?? '', name);
    }
  }
  assert.ok(found.size > 150, `only ${found.size} ids found`);
  for (const [id, file] of found) assert.ok(SOURCES[id], `${file} cites ${id}, which is not in docs/FACTS.md or js/conventions.js`);
  for (const field of FIELDS) for (const id of field.sources) assert.ok(SOURCES[id], `field ${field.key}: ${id}`);
  for (const part of PART_IDS) for (const id of PART_NAMES[part].sources) assert.ok(SOURCES[id], `part ${part}: ${id}`);
  for (const comp of COMPONENT_IDS) for (const id of COMPONENT_INFO[comp].sources) assert.ok(SOURCES[id], `component ${comp}: ${id}`);
});

function shownIds() {
  /** @type {Set<string>} */
  const shown = new Set();
  /** @param {string[]} ids */
  const add = (ids) => ids.forEach((id) => shown.add(id));
  for (const inputs of sweep(1500)) {
    const { plan, pillars, resilience, steps, checks } = evaluate(inputs);
    for (const id of PILLAR_IDS) {
      const rec = pillars[id];
      add(rec.sources);
      add(rec.guide.sources);
      for (const opt of rec.options) add(opt.sources);
    }
    add(resilience.sources);
    for (const part of PART_IDS) {
      const d = plan.decisions[part];
      add(d.sources);
      add(d.availability.sources);
      add(d.availability.disagrees);
    }
    add(plan.network.sources);
    for (const hop of plan.flow) add(hop.sources);
    for (const row of plan.destinations) {
      add(row.sources);
      for (const cover of Object.values(row.covers)) add(cover.sources);
    }
    for (const check of checks) add(check.sources);
    for (const scope of Object.values(plan.scopes)) add(scope.sources);
    for (const step of steps) {
      add(step.sources);
      for (const command of step.commands) add(command.sources);
    }
  }
  return shown;
}

test('every source a sweep of plans shows exists', () => {
  for (const id of shownIds()) assert.ok(SOURCES[id], `unknown source on screen: ${id}`);
});

test('all 32 conventions exist, are valid, and core conventions are cited on screen', () => {
  const shown = shownIds();
  const ids = Object.keys(CONVENTIONS);
  assert.deepEqual(ids, [
    'c-trying', 'c-egress-when', 'c-screen-when', 'c-rules-when', 'c-ge-ingress', 'c-hipaa-silent',
    'c-blueprint-rpo-rto', 'c-rt-no-dr-docs', 'c-defer-tier3', 'c-defer-no-tools',
    'c-landing-zone', 'c-compliance-controls', 'c-finops-controls', 'c-sdlc-gates', 'c-hitl-write', 'c-day2-ops', 'c-portability',
    'c-byo-hcv', 'c-defer-stateless', 'c-model-pt-guidance', 'c-eval-ci-gate', 'c-cloudrun-mcp-sa-impersonation',
    'c-ext-vector-egress', 'c-eval-oss', 'c-eval-hybrid', 'c-eval-oss-online-gap',
    'c-authz-obo-acl', 'c-authz-hitl-code', 'c-eval-online-non-runtime', 'c-facade-downstream-health',
    'c-apigee-backend-only', 'c-apigee-obo-passthrough',
  ]);
  const exportOnly = new Set(['c-trying', 'c-landing-zone', 'c-compliance-controls', 'c-sdlc-gates', 'c-day2-ops', 'c-portability']);
  for (const id of ids) {
    assert.ok(shown.has(id) || exportOnly.has(id), `${id} is never shown`);
  }
  const specPath = `${root}docs/SPEC-v2.md`;
  if (!existsSync(specPath)) return;
  const spec = readFileSync(specPath, 'utf8');
  for (const id of ids.slice(6, 10)) {
    assert.ok(spec.includes(CONVENTIONS[id]?.note ?? ''), `${id} mismatch with SPEC-v2.md`);
  }
});

test('no js/*.js outside facts.js / engine.js STATE_STORE_CONFIGS hardcodes Firestore or Spanner config names (nam*/eur*)', () => {
  const hits = [];
  for (const name of readdirSync(`${root}js`)) {
    if (!name.endsWith('.js') || name === 'facts.js') continue;
    let text = readFileSync(`${root}js/${name}`, 'utf8');
    if (name === 'engine.js') {
      text = text.replace(/const STATE_STORE_CONFIGS = Object\.freeze\(\{[\s\S]*?\}\);/, '');
    }
    const matches = [...text.matchAll(/(?<![-\w])(?:nam|eur)\d+\b/gi)].map((m) => m[0]);
    if (matches.length > 0) hits.push(`${name}: ${[...new Set(matches)].join(', ')}`);
  }
  assert.deepEqual(hits, [], `Hardcoded Spanner/Firestore config names belong ONLY in engine.js STATE_STORE_CONFIGS: ${hits.join(' | ')}`);
});
