// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_INPUTS, OVERRIDE_PILLARS, PART_IDS, PILLAR_IDS, REGIONS } from '../js/fields.js';
import { SVG_NODE_IDS } from '../js/names.js';
import { SOURCES } from '../js/sources.js';
import { REGION_LISTS, availability, destinationCount, fallbackRegion, plan, requirements, screenableFor, secondaryRegionFor } from '../js/engine.js';
import { evaluate } from '../js/model.js';
import { sweep } from './sweep.js';

/**
 * @typedef {import('../js/types.js').Inputs} Inputs
 * @typedef {import('../js/types.js').PartId} PartId
 * @typedef {import('../js/types.js').Plan} Plan
 */

/** @param {Partial<Inputs>} [patch] */
const run = (patch = {}) => plan({ ...DEFAULT_INPUTS, ...patch });
/** @param {Plan} p */
const includedParts = (p) => PART_IDS.filter((part) => p.decisions[part].included);

const HOSTS = /** @type {const} */ (['runtime', 'cloudrun', 'gke', 'other']);
const FRAMEWORKS = /** @type {const} */ (['adk', 'langgraph', 'langchain', 'crewai', 'llamaindex', 'ag2', 'custom']);

test('default inputs: seven low-level parts active under v2 default Tier 2 pillars', () => {
  const p = run();
  assert.deepEqual(includedParts(p), ['identity', 'gatewayIn', 'gatewayOut', 'registry', 'access', 'armor', 'telemetry']);
  assert.equal(p.decisions.gatewayIn.included, true);
  assert.equal(p.decisions.armor.included, true);
  assert.equal(p.decisions.governance.included, false);
  assert.equal(p.decisions.auth.included, false);
  assert.equal(p.destinationCount, 2);
  assert.equal(p.watchOnly, true);
  assert.equal(p.network.needed, false);
  assert.equal(p.multiRegionActive, false);
  assert.equal(p.secondaryRegion, null);
});

test('Layer A host availability matrix matches FACTS.md', () => {
  /** @type {Record<PartId, [string, string, string, string]>} */
  const want = {
    identity: ['ga', 'unstated', 'unstated', 'limited'],
    gatewayIn: ['ga', 'preview', 'preview', 'host'],
    gatewayOut: ['ga', 'limited', 'preview', 'limited'],
    registry: ['ga', 'ga', 'ga', 'ga'],
    access: ['ga', 'limited', 'preview', 'limited'],
    armor: ['ga', 'limited', 'preview', 'limited'],
    governance: ['preview', 'host', 'host', 'host'],
    auth: ['preview', 'host', 'host', 'host'],
    telemetry: ['ga', 'unstated', 'unstated', 'limited'],
  };
  for (const part of PART_IDS) {
    HOSTS.forEach((host, i) => {
      const a = availability(part, { ...DEFAULT_INPUTS, host });
      const got = a.blocked === 'host' ? 'host' : a.stage;
      assert.equal(got, want[part][i], `${part} on ${host}`);
      assert.doesNotMatch(a.text, /not supported/i);
    });
  }
});

test('where two pages disagree, the other side is cited', () => {
  assert.deepEqual(availability('identity', DEFAULT_INPUTS).disagrees, ['id-status-preview-label']);
  assert.deepEqual(availability('auth', DEFAULT_INPUTS).disagrees, ['id-regions']);
  assert.deepEqual(availability('access', DEFAULT_INPUTS).disagrees, ['uap-status-feature-preview']);
});

test('region rules: A-REG-GW, A-REG-HOST, A-REG-ARM, A-REG-GOV, A-REG-ID', () => {
  for (const region of ['asia-east2', 'asia-northeast3', 'asia-southeast2']) {
    assert.equal(availability('gatewayOut', { ...DEFAULT_INPUTS, region }).blocked, 'region');
    assert.equal(availability('access', { ...DEFAULT_INPUTS, region }).blocked, 'needs');
  }
  assert.equal(availability('gatewayOut', { ...DEFAULT_INPUTS, host: 'gke', region: 'us-central1' }).blocked, null);
  assert.equal(availability('gatewayOut', { ...DEFAULT_INPUTS, host: 'gke', region: 'asia-east1' }).blocked, 'region');
  assert.equal(availability('armor', { ...DEFAULT_INPUTS, region: 'me-west1' }).blocked, 'region');
  assert.equal(availability('governance', { ...DEFAULT_INPUTS, region: 'asia-east1' }).blocked, 'region');
  assert.equal(availability('identity', { ...DEFAULT_INPUTS, region: 'europe-west6' }).stage, 'preview');
  assert.equal(availability('identity', { ...DEFAULT_INPUTS, region: 'europe-west6', allowPreview: false }).blocked, 'gaOnly');
});

test('A-FW-AUTH: auth manager is documented for ADK agents only', () => {
  for (const framework of FRAMEWORKS) {
    const a = availability('auth', { ...DEFAULT_INPUTS, framework });
    assert.equal(a.blocked, framework === 'adk' ? null : 'framework');
  }
});

test('every region string in engine.js occurs in its fact', () => {
  for (const list of REGION_LISTS) {
    const fact = SOURCES[list.fact];
    assert.ok(fact && fact.kind === 'doc', list.fact);
    const text = `${fact.claim} ${fact.quote} ${fact.note}`;
    for (const region of list.regions) assert.ok(text.includes(region), `${list.rule}: ${region}`);
  }
  const all = SOURCES['loc-features'];
  assert.ok(all && all.kind === 'doc');
  assert.equal(REGIONS.length, 23);
  for (const region of REGIONS) assert.ok(all.note.includes(region), region);
});

test('fallbackRegion clears the region block', () => {
  assert.equal(fallbackRegion('gatewayOut', { ...DEFAULT_INPUTS, region: 'asia-east2' }), 'asia-east1');
  assert.equal(fallbackRegion('governance', { ...DEFAULT_INPUTS, region: 'europe-west2' }), 'europe-west1');
  assert.equal(fallbackRegion('armor', { ...DEFAULT_INPUTS, region: 'me-west1' }), 'us-central1');
  for (const host of HOSTS) {
    for (const region of REGIONS) {
      for (const part of PART_IDS) {
        const inputs = { ...DEFAULT_INPUTS, host, region };
        const blocked = availability(part, inputs).blocked;
        if (blocked !== 'region' && !(part === 'access' && blocked === 'needs')) continue;
        const to = fallbackRegion(part, inputs);
        assert.ok(REGIONS.includes(to));
        assert.notEqual(availability(part === 'access' ? 'gatewayOut' : part, { ...inputs, region: to }).blocked, 'region');
      }
    }
  }
});

test('SPEC-v2 §5.2 mapping: selected pillar options drive low-level PartId inclusion', () => {
  // gw-apigee-extproc sets apigeeExtProc and gatewayOut
  const ext = run({ ov_gateway: 'opt2' });
  assert.equal(ext.apigeeExtProc, true);
  assert.equal(ext.decisions.gatewayOut.included, true);
  // guard-gw-armor-sgp sets governance
  const sgp = run({ enableGovernance: true, actions: 'write' });
  assert.equal(sgp.decisions.governance.included, true);
  assert.equal(sgp.network.needed, true);
  // Cloud Run sets ALB+Armor+SWP -> GEAP gatewayOut false
  const cr = run({ host: 'cloudrun' });
  assert.equal(cr.decisions.gatewayOut.included, false);
  assert.equal(cr.decisions.access.included, false);
});

test('requirements helper covers D-rules', () => {
  assert.deepEqual(requirements('gatewayOut', DEFAULT_INPUTS).map((r) => r.needs), ['identity', 'access']);
  assert.deepEqual(requirements('governance', DEFAULT_INPUTS).map((r) => r.needs), ['gatewayOut', 'identity']);
  assert.deepEqual(requirements('auth', DEFAULT_INPUTS).map((r) => r.needs), ['identity', 'registry']);
});

test('sweep over hosts x regions x overrides x allowPreview x frameworks never throws and stays sound', () => {
  let plans = 0;
  for (const host of HOSTS) {
    for (const region of REGIONS) {
      for (const allowPreview of [true, false]) {
        for (const framework of FRAMEWORKS) {
          for (const pillar of OVERRIDE_PILLARS) {
            for (const ov of /** @type {const} */ (['auto', 'opt1', 'opt2', 'defer'])) {
              const inputs = /** @type {Inputs} */ ({ ...DEFAULT_INPUTS, host, region, allowPreview, framework, [`ov_${pillar}`]: ov });
              const p = plan(inputs);
              assert.equal(Object.keys(p.pillars).length, 8);
              assert.equal(p.destinationCount, destinationCount(inputs));
              for (const id of PILLAR_IDS) assert.ok(p.pillars[id].selectedOption);
              for (const part of PART_IDS) {
                const d = p.decisions[part];
                assert.ok(d.why && d.sources.length > 0);
                if (d.availability.blocked) assert.equal(d.included, false);
              }
              plans++;
            }
          }
        }
      }
    }
  }
  assert.equal(plans, 4 * 23 * 2 * 7 * 6 * 4);
});

test('random sweep: v2 SvgNodeId hops and destination covers are valid', () => {
  for (const inputs of sweep(2500)) {
    const p = plan(inputs);
    const ids = new Set();
    for (const hop of p.flow) {
      assert.ok(!ids.has(hop.id));
      ids.add(hop.id);
      assert.ok(hop.nodes.length > 0);
      for (const node of hop.nodes) assert.ok(SVG_NODE_IDS.includes(node), `unknown SvgNodeId ${node}`);
      assert.ok(hop.title.split(' ').length <= 4, hop.title);
      for (const s of hop.sources) assert.ok(SOURCES[s], s);
    }
    assert.equal(p.flow[0]?.id, 'sign-in');
    assert.equal(p.flow[p.flow.length - 1]?.id, 'record');
    for (const row of p.destinations) {
      for (const cover of [row.covers.allowed, row.covers.screened, row.covers.judged]) {
        assert.ok(['yes', 'partly', 'no', 'na'].includes(cover.mark));
        assert.ok(cover.text && cover.sources.length > 0);
      }
    }
  }
});

test('screenableFor tracks ADK Runtime ingress and MCP/A2A/external model egress', () => {
  assert.equal(screenableFor(DEFAULT_INPUTS).in, true);
  assert.equal(screenableFor({ ...DEFAULT_INPUTS, framework: 'langgraph' }).in, false);
  assert.equal(screenableFor({ ...DEFAULT_INPUTS, host: 'cloudrun' }).in, false);
  assert.equal(screenableFor({ ...DEFAULT_INPUTS, callers: 'jobs', mcpServers: 0 }).any, false);
  assert.equal(evaluate(DEFAULT_INPUTS).checks.length > 0, true);
  assert.equal(secondaryRegionFor('asia-southeast1'), 'asia-northeast1');
});
