// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FACTS } from '../js/facts.js';
import { CONVENTIONS } from '../js/conventions.js';
import { CHECKED_ON, SOURCES, sourceFor } from '../js/sources.js';
import { FIELDS, PART_IDS } from '../js/fields.js';
import { PART_NAMES } from '../js/names.js';
import { evaluate } from '../js/model.js';
import { FACTS_MD, parseFacts, splitRow } from '../tools/build-facts.mjs';
import { sweep } from './sweep.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const rows = new Map(parseFacts(readFileSync(FACTS_MD, 'utf8')).map((fact) => [fact.id, fact]));

test('the fact tables of docs/FACTS.md parse: seven columns, escaped pipes, the note in brackets', () => {
  assert.equal(rows.size, 1798);
  assert.deepEqual(splitRow('| `a` | x \\| y | z |'), ['`a`', 'x | y', 'z']);
  const noted = rows.get('loc-gateway-excluded');
  assert.ok(noted);
  assert.equal(noted.stage, 'not stated');
  assert.equal(noted.note, 'The three regions are the rows marked † in the table.');
  assert.equal(noted.quote, '† Agent Gateway is not supported in this region.');
  assert.match(noted.url, /^https:\/\/docs\.cloud\.google\.com\//);
  const piped = [...rows.values()].filter((fact) => fact.quote.includes('|'));
  assert.ok(piped.length > 0, 'at least one quote carries a literal pipe');
  for (const fact of piped) assert.ok(!fact.quote.includes('\\|'), fact.id);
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
  assert.equal(CHECKED_ON, '2026-12-08');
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
  assert.equal(sourceFor('gw-door').kind, 'doc');
  assert.equal(sourceFor('c-trying').kind, 'none');
});

/** Ids written in a `sources: [...]` or `disagrees: [...]` list anywhere in js/. */
function listedIds() {
  /** @type {Map<string, string>} */
  const found = new Map();
  for (const name of readdirSync(`${root}js`)) {
    if (!name.endsWith('.js') || name === 'facts.js') continue;
    const text = readFileSync(`${root}js/${name}`, 'utf8');
    for (const list of text.matchAll(/\b(?:sources|disagrees|facts)\s*:\s*\[([^\]]*)\]/g)) {
      for (const id of (list[1] ?? '').matchAll(/['"`]([a-z0-9]+(?:-[a-z0-9]+)+)['"`]/g)) found.set(id[1] ?? '', name);
    }
  }
  return found;
}

test('every source id written in a module exists (A3)', () => {
  const found = listedIds();
  assert.ok(found.size > 150, `only ${found.size} ids found`);
  for (const [id, file] of found) assert.ok(SOURCES[id], `${file} cites ${id}, which is not in docs/FACTS.md or js/conventions.js`);
  for (const field of FIELDS) for (const id of field.sources) assert.ok(SOURCES[id], `field ${field.key}: ${id}`);
  for (const part of PART_IDS) for (const id of PART_NAMES[part].sources) assert.ok(SOURCES[id], `part ${part}: ${id}`);
});

/** Every source id that a sweep of plans puts on screen. */
function shownIds() {
  /** @type {Set<string>} */
  const shown = new Set();
  /** @param {string[]} ids */
  const add = (ids) => ids.forEach((id) => shown.add(id));
  for (const inputs of sweep(2500)) {
    const { plan, steps, checks } = evaluate(inputs);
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

test('every convention is used by a rule or a check, and is listed word for word in SPEC 5.7 (A8)', () => {
  const shown = shownIds();
  const ids = Object.keys(CONVENTIONS);
  assert.deepEqual(ids, ['c-trying', 'c-egress-when', 'c-screen-when', 'c-rules-when', 'c-ge-ingress', 'c-hipaa-silent']);
  for (const id of ids) assert.ok(shown.has(id), `${id} is never shown by a rule or a check`);
  for (const id of shown) if (id.startsWith('c-')) assert.ok(CONVENTIONS[id], `${id} is used but is not in js/conventions.js`);

  const specPath = `${root}docs/SPEC.md`;
  if (!existsSync(specPath)) return;
  const spec = readFileSync(specPath, 'utf8');
  const section = spec.slice(spec.indexOf('### 5.7'), spec.indexOf('## 6.'));
  /** @type {Record<string, string>} */
  const listed = {};
  for (const line of section.split('\n')) {
    const cells = line.startsWith('|') ? splitRow(line.trim()) : [];
    const id = cells[0]?.match(/^`(c-[a-z-]+)`$/)?.[1];
    if (id) listed[id] = (cells[1] ?? '').replace(/^"|"$/g, '');
  }
  assert.deepEqual(Object.keys(listed), ids);
  for (const id of ids) assert.equal(CONVENTIONS[id]?.note, listed[id], id);
});
