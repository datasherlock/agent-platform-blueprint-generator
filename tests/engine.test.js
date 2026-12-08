// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_INPUTS, OVERRIDE_PILLARS, PART_IDS, PILLAR_IDS, REGIONS } from '../js/fields.js';
import { COMPONENT_IDS } from '../js/names.js';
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

test('default inputs: seven low-level parts active under v3 default Tier 2 pillars', () => {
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
  assert.equal(p.counts.recommended + p.counts.defer, 10);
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
    auth: ['ga', 'host', 'host', 'host'],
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
  assert.deepEqual(availability('auth', DEFAULT_INPUTS).disagrees, ['am-status-preview', 'am-api-preview']);
  assert.deepEqual(availability('access', DEFAULT_INPUTS).disagrees, ['uap-status-feature-preview']);
});

test('region rules: A-REG-GW, A-REG-HOST, A-REG-ARM, A-REG-GOV, A-REG-ID, A-REG-MEM', () => {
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
  assert.equal(availability('auth', { ...DEFAULT_INPUTS, region: 'europe-west6' }).stage, 'preview');
  assert.equal(availability('auth', { ...DEFAULT_INPUTS, region: 'europe-west6', allowPreview: false }).blocked, 'gaOnly');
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

test('SPEC-v3 mapping: 10 selected pillar options drive low-level PartId inclusion', () => {
  const ext = run({ ov_gateway: 'opt2' });
  assert.equal(ext.apigeeExtProc, true);
  assert.equal(ext.decisions.gatewayOut.included, true);
  const sgp = run({ enableGovernance: true, actions: 'write' });
  assert.equal(sgp.decisions.governance.included, true);
  assert.equal(sgp.network.needed, true);
  const cr = run({ host: 'cloudrun' });
  assert.equal(cr.decisions.gatewayOut.included, false);
  assert.equal(cr.decisions.access.included, false);
  const pd = run({ privateDest: true });
  assert.equal(pd.decisions.gatewayOut.included, true);
  assert.equal(pd.network.needed, true);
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
              assert.equal(Object.keys(p.pillars).length, 10);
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
  assert.equal(plans, 4 * 23 * 2 * 7 * 7 * 4);
});

test('random sweep: v3 ComponentId hops and destination covers are valid', () => {
  for (const inputs of sweep(2500)) {
    const p = plan(inputs);
    const ids = new Set();
    for (const hop of p.flow) {
      assert.ok(!ids.has(hop.id));
      ids.add(hop.id);
      assert.ok(hop.nodes.length > 0);
      for (const node of hop.nodes) assert.ok(COMPONENT_IDS.includes(node), `unknown ComponentId ${node}`);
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

test('screenableFor tracks ADK Runtime ingress and MCP/A2A/external-llm egress', () => {
  assert.equal(screenableFor(DEFAULT_INPUTS).in, true);
  assert.equal(screenableFor({ ...DEFAULT_INPUTS, framework: 'langgraph' }).in, false);
  assert.equal(screenableFor({ ...DEFAULT_INPUTS, host: 'cloudrun' }).in, false);
  assert.equal(screenableFor({ ...DEFAULT_INPUTS, callers: 'jobs', mcpServers: 0 }).any, false);
  assert.equal(screenableFor({ ...DEFAULT_INPUTS, callers: 'jobs', mcpServers: 0, modelMode: 'external-llm' }).model, true);
  assert.equal(evaluate(DEFAULT_INPUTS).checks.length > 0, true);
  assert.equal(secondaryRegionFor('asia-southeast1'), 'asia-northeast1');
});

test('v3.1 decomposed hops emit discrete ComponentIds for SPIFFE vs Auth Manager, Memory Bank, A2A/API, and BYO SIEM', () => {
  const authPath = run({ creds: 'user', mcpServers: 1, otherAgents: 1, apis: 1, memoryMode: 'memory-bank', siemStack: 'byo-siem' });
  const cred = authPath.flow.find((h) => h.id === 'credential');
  assert.ok(cred && cred.nodes.includes('auth-manager') && cred.nodes.includes('catalog') && cred.nodes.includes('caller'));
  const runHop = authPath.flow.find((h) => h.id === 'run');
  assert.ok(runHop && runHop.nodes.includes('sessions') && runHop.nodes.includes('memory-bank'));
  const ansHop = authPath.flow.find((h) => h.id === 'answer');
  assert.ok(ansHop && ansHop.nodes.includes('tools-mcp') && ansHop.nodes.includes('dest:a2a') && ansHop.nodes.includes('dest:api'));
  const recHop = authPath.flow.find((h) => h.id === 'record');
  assert.ok(recHop && recHop.nodes.includes('cloud-trace-log') && recHop.nodes.includes('log-router-pubsub') && recHop.nodes.includes('external-siem'));

  const hcvPath = run({ host: 'gke', creds: 'own', secretsStack: 'hashicorp-vault' });
  const hcvCred = hcvPath.flow.find((h) => h.id === 'credential');
  assert.ok(hcvCred && hcvCred.nodes.includes('hashicorp-vault'));
});

test('v3.3 networkFor gates on gatewayOut and flowFor emits rag-grounding when ragMode is active', () => {
  const sbOnly = run({ criticality: 'tier3', sandbox: true, mcpServers: 0, otherAgents: 0, apis: 0 });
  assert.equal(sbOnly.decisions.gatewayOut.included, false);
  assert.equal(sbOnly.network.needed, false);

  const sbNoVpc = run({ sandbox: true, mcpServers: 0, otherAgents: 0, apis: 0 });
  assert.equal(sbNoVpc.network.needed, false);

  const ragPlan = run({ ragMode: 'vertex-ai-search', mcpServers: 0, otherAgents: 0, apis: 0 });
  const ans = ragPlan.flow.find((h) => h.id === 'answer');
  assert.ok(ans && ans.nodes.includes('rag-grounding'));
});
