// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_INPUTS, OVERRIDE_PILLARS, PART_IDS, PILLAR_IDS, REGIONS } from '../js/fields.js';
import { COMPONENT_IDS } from '../js/names.js';
import { SOURCES } from '../js/sources.js';
import { REGION_LISTS, availability, bandScopeTag, destinationCount, fallbackRegion, plan, requirements, screenableFor, secondaryRegionFor } from '../js/engine.js';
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

test('F-07: flowFor avoids duplicate global-alb on multi-region GKE and surfaces gateway-out on Cloud Run SWP', () => {
  const gkeMr = run({ host: 'gke', criticality: 'tier1' });
  const inDoor = gkeMr.flow.find((h) => h.id === 'in-door');
  assert.ok(inDoor && inDoor.nodes.includes('gke-mcg') && !inDoor.nodes.includes('global-alb'));

  const crSwp = run({ host: 'cloudrun' });
  const modelAsk = crSwp.flow.find((h) => h.id === 'model-ask');
  const outCheck = crSwp.flow.find((h) => h.id === 'out-check');
  assert.ok(modelAsk && modelAsk.nodes.includes('gateway-out'));
  assert.ok(outCheck && outCheck.nodes.includes('gateway-out'));

  // Resolved secrets pillar alignment in flowFor (ekm fallback & ov_secrets=defer)
  const ekmHcv = run({ host: 'gke', creds: 'own', secretsStack: 'hashicorp-vault', encryption: 'ekm' });
  const ekmSelf = ekmHcv.flow.find((h) => h.id === 'as-itself');
  const ekmCred = ekmHcv.flow.find((h) => h.id === 'credential');
  assert.ok(ekmSelf && !ekmSelf.nodes.includes('hashicorp-vault'));
  assert.ok(ekmCred && !ekmCred.nodes.includes('hashicorp-vault') && ekmCred.nodes.includes('secret-manager'));

  const deferredSec = run({ creds: 'own', ov_secrets: 'defer' });
  assert.equal(deferredSec.flow.some((h) => h.id === 'credential'), false);
});

test('v3.5 trust-boundary and Direct Model Armor flowFor alignment', () => {
  const extRag = run({ ragMode: 'byo-vector-external', mcpServers: 0, otherAgents: 0, apis: 0 });
  assert.equal(extRag.destinationCount, 1);
  assert.ok(extRag.destinations.some((row) => row.kind === 'ext-rag'));
  const extCred = extRag.flow.find((h) => h.id === 'credential');
  assert.ok(extCred && extCred.nodes.includes('rag-grounding'));
  const extAns = extRag.flow.find((h) => h.id === 'answer');
  assert.ok(extAns && extAns.nodes.includes('gateway-out') && extAns.nodes.includes('rag-grounding'));

  const directArmor = run({ host: 'gke', framework: 'langgraph', sensitivity: 'personal' });
  const inScreen = directArmor.flow.find((h) => h.id === 'in-screen');
  const outScreen = directArmor.flow.find((h) => h.id === 'out-screen');
  assert.ok(inScreen && inScreen.nodes.includes('compute') && inScreen.nodes.includes('model-armor'));
  assert.ok(outScreen && outScreen.nodes.includes('compute') && outScreen.nodes.includes('model-armor'));
});

test('authzModel updates flowFor checkpoints for agent-rbac, user-obo, and hitl-policy', () => {
  const rbac = run({ authzModel: 'agent-rbac' });
  assert.match(rbac.flow.find((h) => h.id === 'out-check')?.text ?? '', /Role-Based Access Control \(RBAC\)/);

  const obo = run({ authzModel: 'user-obo', creds: 'user', ragMode: 'byo-vector' });
  assert.match(obo.flow.find((h) => h.id === 'credential')?.text ?? '', /On-Behalf-Of \(OBO\)/);
  assert.match(obo.flow.find((h) => h.id === 'answer')?.text ?? '', /Row-Level Security \(RLS\)/);

  const hitl = run({ authzModel: 'hitl-policy', actions: 'write' });
  const govCheck = hitl.flow.find((h) => h.id === 'gov-check');
  assert.ok(govCheck && /Human-in-the-Loop \(HITL\)/.test(govCheck.text) && govCheck.sources.includes('c-authz-hitl-code'));
});

test('v3.9: Runtime + EKM + 3LO keeps Auth Manager active, and online-offline records off-path 10m sampling', () => {
  const plan06 = run({
    host: 'runtime',
    criticality: 'tier1',
    multiRegion: 'multi',
    callers: 'ge',
    ragMode: 'vertex-ai-search',
    creds: 'user',
    encryption: 'ekm',
    authzModel: 'user-obo',
  });
  assert.equal(plan06.decisions.auth.included, true);
  const credHop = plan06.flow.find((h) => h.id === 'credential');
  assert.ok(credHop && credHop.nodes.includes('auth-manager') && credHop.nodes.includes('secret-manager'));
  assert.match(plan06.resilience.compensatingPattern ?? '', /Auth Manager.*Secret Manager/);

  const online = run({ evalMode: 'online-offline' });
  const recHop = online.flow.find((h) => h.id === 'record');
  assert.ok(recHop && /asynchronously sample traces off the request path every 10 minutes/.test(recHop.text));
  assert.ok(recHop && recHop.sources.includes('eval-online-loop') && recHop.sources.includes('eval-online-outputs'));
});

test('v3.10: toolAccess sets role flags (apigeeInPath, apigeeExtProc, apigeeEdgeAtIngress) and flowFor hops cleanly', () => {
  assert.equal(DEFAULT_INPUTS.toolAccess, 'direct');

  const ext = run({ toolAccess: 'apigee-checks', mcpServers: 2 });
  assert.equal(ext.apigeeExtProc, true);
  assert.equal(ext.apigeeInPath, false);
  assert.equal(ext.apigeeEdgeAtIngress, false);
  assert.equal(ext.decisions.gatewayIn.included, true);
  assert.equal(ext.decisions.armor.included, true);
  const extInDoor = ext.flow.find((h) => h.id === 'in-door');
  const extInScreen = ext.flow.find((h) => h.id === 'in-screen');
  const extOutCheck = ext.flow.find((h) => h.id === 'out-check');
  assert.ok(extInDoor && !extInDoor.nodes.includes('apigee-edge'));
  assert.ok(extInScreen && extInScreen.nodes.includes('gateway-in') && !extInScreen.nodes.includes('apigee-edge'));
  assert.ok(extOutCheck && extOutCheck.nodes.includes('apigee-edge'));
  assert.equal(ext.flow.some((h) => h.id === 'apigee-hop'), false);

  const proxy = run({ toolAccess: 'apigee-proxy', mcpServers: 1, apis: 1, authzModel: 'user-obo', creds: 'user' });
  assert.equal(proxy.apigeeInPath, true);
  assert.equal(proxy.apigeeExtProc, false);
  assert.equal(proxy.apigeeEdgeAtIngress, false);
  const proxyInDoor = proxy.flow.find((h) => h.id === 'in-door');
  const apigeeHop = proxy.flow.find((h) => h.id === 'apigee-hop');
  const proxyAns = proxy.flow.find((h) => h.id === 'answer');
  assert.ok(proxyInDoor && !proxyInDoor.nodes.includes('apigee-edge'));
  assert.ok(apigeeHop && apigeeHop.nodes.includes('apigee-edge') && apigeeHop.nodes.includes('catalog'));
  assert.match(apigeeHop.text, /On-Behalf-Of \(OBO\)/);
  assert.ok(proxyAns && proxyAns.nodes.includes('apigee-edge') && proxyAns.nodes.includes('tools-mcp') && proxyAns.nodes.includes('dest:api'));
  const outIdx = proxy.flow.findIndex((h) => h.id === 'out-screen');
  const hopIdx = proxy.flow.findIndex((h) => h.id === 'apigee-hop');
  const ansIdx = proxy.flow.findIndex((h) => h.id === 'answer');
  assert.ok(outIdx >= 0 && hopIdx === outIdx + 1 && ansIdx === hopIdx + 1);

  const meFallback = run({ region: 'me-west1', sensitivity: 'personal', toolAccess: 'direct' });
  assert.equal(meFallback.apigeeEdgeAtIngress, true);
  assert.equal(meFallback.apigeeInPath, false);
  assert.ok(meFallback.flow.find((h) => h.id === 'in-door')?.nodes.includes('apigee-edge'));

  const meProxy = run({ region: 'me-west1', toolAccess: 'apigee-proxy', apis: 1 });
  assert.equal(meProxy.apigeeEdgeAtIngress, true);
  assert.equal(meProxy.apigeeInPath, true);
  assert.match(meProxy.flow.find((h) => h.id === 'in-door')?.text ?? '', /Apigee validates/);
  assert.ok(meProxy.flow.some((h) => h.id === 'apigee-hop'));

  const zeroDestProxy = run({ criticality: 'tier3', mcpServers: 0, apis: 0, toolAccess: 'apigee-proxy', googleData: true });
  assert.equal(zeroDestProxy.apigeeInPath, false);
  assert.equal(zeroDestProxy.flow.some((h) => h.id === 'apigee-hop'), false);
  assert.equal(zeroDestProxy.flow.find((h) => h.id === 'answer')?.nodes.includes('apigee-edge'), false);
});

test('v3.10 Round 2: plan.scopes and multiRegionJurisdiction encode per-component location scope accurately', () => {
  // All 33 ComponentIds exist on plan.scopes in every plan.
  const baseline = run({ criticality: 'tier1', host: 'cloudrun', encryption: 'cmek', mcpServers: 2, ragMode: 'rag-engine', evalMode: 'online-offline' });
  assert.equal(Object.keys(baseline.scopes).length, 33);
  assert.equal(baseline.multiRegionJurisdiction, 'us');

  // Bug 1: Secret Manager global has needsStandbyCopy: false; regional replication changes it to regional + needsStandbyCopy: true.
  const secGlobal = run({ criticality: 'tier1', creds: 'own', ov_secrets: 'opt3' });
  assert.equal(secGlobal.scopes['secret-manager'].kind, 'global');
  assert.equal(secGlobal.scopes['secret-manager'].needsStandbyCopy, false);
  const secRegional = run({ criticality: 'tier1', creds: 'own', ov_secrets: 'opt2' });
  assert.equal(secRegional.scopes['secret-manager'].kind, 'regional');
  assert.equal(secRegional.scopes['secret-manager'].needsStandbyCopy, true);

  // Bug 2: Direct REST Model Armor in us-central1 spans US multi-region; gateway-bound Armor stays regional.
  const directArmor = run({ criticality: 'tier1', host: 'cloudrun', sensitivity: 'personal' });
  assert.equal(directArmor.scopes['model-armor'].kind, 'multi-region');
  assert.equal(directArmor.scopes['model-armor'].resilienceBasis, 'multi-region-no-sla');
  const gwArmor = run({ criticality: 'tier1', host: 'runtime', sensitivity: 'personal' });
  assert.equal(gwArmor.scopes['model-armor'].kind, 'regional');
  assert.equal(gwArmor.scopes['model-armor'].needsStandbyCopy, true);

  // Bug 3: Sessions / Memory Bank span US multi-region on Tier 1 when selected (non-Spanner), except CMEK forces single-region on Runtime.
  const rtMr = run({ criticality: 'tier1', host: 'runtime', memoryMode: 'memory-bank', ov_memory: 'opt2' });
  assert.equal(rtMr.scopes['sessions'].kind, 'multi-region');
  assert.equal(rtMr.scopes['memory-bank'].kind, 'multi-region');
  const rtMrCmek = run({ criticality: 'tier1', host: 'runtime', memoryMode: 'memory-bank', ov_memory: 'opt2', encryption: 'cmek' });
  assert.equal(rtMrCmek.scopes['sessions'].kind, 'regional');
  assert.equal(rtMrCmek.scopes['sessions'].needsStandbyCopy, true);
  assert.equal(rtMrCmek.scopes['memory-bank'].kind, 'regional');
  assert.equal(rtMrCmek.scopes['memory-bank'].needsStandbyCopy, true);

  // Bug 4: Vertex AI Search preserves global (latency) or us/eu multi-region (residency); RAG Engine / BYO vector remain regional + needsStandbyCopy: true.
  const vsMr = run({ criticality: 'tier1', ragMode: 'vertex-ai-search' });
  assert.equal(vsMr.scopes['rag-grounding'].kind, 'global');
  assert.equal(vsMr.scopes['rag-grounding'].needsStandbyCopy, false);
  const vsRes = run({ criticality: 'tier1', ragMode: 'vertex-ai-search', dataResidency: true });
  assert.equal(vsRes.scopes['rag-grounding'].kind, 'multi-region');
  assert.equal(vsRes.scopes['rag-grounding'].needsStandbyCopy, false);
  assert.equal(baseline.scopes['rag-grounding'].kind, 'regional');
  assert.equal(baseline.scopes['rag-grounding'].needsStandbyCopy, true);

  // Bug 5: Auth Manager is multi-region (US/EU) for APIs and agent OAuth, or regional when MCP locks same-location OAuth.
  const amApi = run({ criticality: 'tier1', apis: 1, mcpServers: 0, authzModel: 'agent-rbac', creds: 'user' });
  assert.equal(amApi.scopes['auth-manager'].kind, 'multi-region');
  assert.equal(amApi.scopes['auth-manager'].needsStandbyCopy, false);
  const amMcp = run({ criticality: 'tier1', mcpServers: 2, authzModel: 'user-obo', creds: 'user' });
  assert.equal(amMcp.scopes['auth-manager'].kind, 'regional');
  assert.equal(amMcp.scopes['auth-manager'].needsStandbyCopy, true);

  // Bug 6: Apigee is regional + needsStandbyCopy: true when multi-region (needs 2+ regions behind XLB).
  const apigeeMr = run({ criticality: 'tier1', toolAccess: 'apigee-proxy', apis: 1 });
  assert.equal(apigeeMr.scopes['apigee-edge'].kind, 'regional');
  assert.equal(apigeeMr.scopes['apigee-edge'].needsStandbyCopy, true);

  // Bug 7: KMS/EKM stays regional + needsStandbyCopy: true when any regional encrypted store runs in multi-region.
  assert.equal(baseline.scopes['kms-ekm'].kind, 'regional');
  assert.equal(baseline.scopes['kms-ekm'].needsStandbyCopy, true);
  assert.ok(baseline.scopes['kms-ekm'].sources.includes('kms-exact-same-location'));

  // Bug 8: Evaluation online monitors run regionally; offline evaluation runs globally.
  assert.equal(baseline.scopes['eval-engine'].kind, 'regional');
  assert.equal(baseline.scopes['eval-engine'].needsStandbyCopy, true);
  assert.ok(baseline.scopes['eval-engine'].sources.includes('eval-online-regional-resource'));
  const evalOffline = run({ criticality: 'tier1', evalMode: 'offline' });
  assert.equal(evalOffline.scopes['eval-engine'].kind, 'global');
  assert.equal(evalOffline.scopes['eval-engine'].needsStandbyCopy, false);

  // Fix Round 2a/2b & #600 regressions:
  // #600: Default single-region Gemini Regional PAYG (and MR PAYG / Model Garden 3P / single-region PT) stay regional; only MR PT spans us/eu multi-region.
  const defaultPlan = run({});
  assert.equal(defaultPlan.scopes['model-endpoint'].kind, 'regional');
  assert.equal(defaultPlan.scopes['model-endpoint'].needsStandbyCopy, false);
  assert.equal(defaultPlan.cardFacts['model-endpoint'].shortSub, 'Regional · 99.5%');
  assert.equal(defaultPlan.cardFacts['model-endpoint'].slaLabel, '99.5% Gemini SLA');
  const paygMr = run({ criticality: 'tier1', modelMode: 'gemini-payg' });
  assert.equal(paygMr.scopes['model-endpoint'].kind, 'regional');
  assert.equal(paygMr.scopes['model-endpoint'].needsStandbyCopy, true);
  const ptSr = run({ multiRegion: 'single', modelMode: 'gemini-pt' });
  assert.equal(ptSr.scopes['model-endpoint'].kind, 'regional');
  assert.equal(ptSr.scopes['model-endpoint'].needsStandbyCopy, false);
  const ptMr = run({ criticality: 'tier1', modelMode: 'gemini-pt' });
  assert.equal(ptMr.scopes['model-endpoint'].kind, 'multi-region');
  assert.equal(ptMr.scopes['model-endpoint'].needsStandbyCopy, false);
  assert.equal(ptMr.cardFacts['model-endpoint'].shortSub, 'US/EU PT · 99.5%');
  const claudeDefault = run({ modelMode: 'model-garden-3p' });
  assert.equal(claudeDefault.scopes['model-endpoint'].kind, 'regional');
  assert.equal(claudeDefault.cardFacts['model-endpoint'].slaLabel, null);

  // P1-2: model-endpoint under residency, VPC-SC, or non-US/EU is regional + needsStandbyCopy: true in multi-region.
  for (const patch of [{ dataResidency: true }, { vpcsc: true }, { region: 'asia-southeast1' }]) {
    const meReg = run({ criticality: 'tier1', modelMode: 'gemini-pt', ...patch });
    assert.equal(meReg.scopes['model-endpoint'].kind, 'regional', `expected regional model-endpoint for ${JSON.stringify(patch)}`);
    assert.equal(meReg.scopes['model-endpoint'].needsStandbyCopy, true);
  }

  // P1-3 (activeComponents SSoT) + Secret Manager under Auth Manager + EKM/external-llm + defer:
  assert.equal(Object.keys(baseline.activeComponents).length, 33);
  assert.equal(Object.keys(baseline.componentStages).length, 33);
  const amWithEkmLlm = run({ host: 'runtime', encryption: 'ekm', creds: 'user', modelMode: 'external-llm', mcpServers: 2 });
  assert.equal(amWithEkmLlm.activeComponents['auth-manager'], true);
  assert.equal(amWithEkmLlm.activeComponents['secret-manager'], true);
  const deferredSec = run({ ov_secrets: 'defer' });
  assert.equal(deferredSec.activeComponents['secret-manager'], false);

  // P1-3 (Global Secret Manager + CMEK -> global Cloud KMS when no regional encrypted stores exist):
  const globalSecOnly = run({ criticality: 'tier1', host: 'other', encryption: 'cmek', creds: 'own', ov_secrets: 'opt2', toolAccess: 'apigee-proxy', apis: 1 });
  assert.equal(globalSecOnly.scopes['kms-ekm'].kind, 'global');
  assert.equal(globalSecOnly.scopes['kms-ekm'].needsStandbyCopy, false);
  assert.ok(globalSecOnly.scopes['kms-ekm'].sources.includes('kms-secret-cmek-global'));

  // P1-1 (Apigee >=99.99% SLA gated on dual/multi/global KMS; EKM reports >=99.9%):
  const apigeeEkm = run({ criticality: 'tier1', toolAccess: 'apigee-proxy', apis: 1, encryption: 'ekm' });
  assert.match(apigeeEkm.scopes['apigee-edge'].scopeReason, />=99\.9% Enterprise/);
  assert.match(apigeeEkm.scopes['apigee-edge'].scopeReason, /Cloud EKM does not qualify/);

  // P1-4 (componentStages['auth-manager'] matches decisions.auth.availability.stage):
  const amPrev = run({ region: 'us-east7', creds: 'user', mcpServers: 0 });
  assert.equal(amPrev.componentStages['auth-manager'], 'preview');
  assert.match(amPrev.scopes['auth-manager'].scopeReason, /Preview in us-east7/);
  assert.ok(amPrev.scopes['auth-manager'].sources.includes('am-status-preview'));

  // P2-3 (dest:data outside US/EU without residency is regional + needsStandbyCopy: true):
  const bqApac = run({ criticality: 'tier1', region: 'asia-southeast1', googleData: true });
  assert.equal(bqApac.scopes['dest:data'].kind, 'regional');
  assert.equal(bqApac.scopes['dest:data'].needsStandbyCopy, true);

  // P1-3 regression (#534/#535): creds='none' + encryption='cmek' uses KMS only, not Secret Manager; hashicorp-vault follows selected option.
  const cmekNoCreds = run({ criticality: 'tier1', encryption: 'cmek', creds: 'none' });
  assert.equal(cmekNoCreds.activeComponents['kms-ekm'], true);
  assert.equal(cmekNoCreds.activeComponents['secret-manager'], false);

  const hcvOverridden = run({ secretsStack: 'hashicorp-vault', ov_secrets: 'opt2', creds: 'own' });
  assert.equal(hcvOverridden.activeComponents['hashicorp-vault'], false);
  assert.equal(hcvOverridden.activeComponents['secret-manager'], true);

  const hcvDeferred = run({ secretsStack: 'hashicorp-vault', ov_secrets: 'defer' });
  assert.equal(hcvDeferred.activeComponents['hashicorp-vault'], false);
  assert.equal(hcvDeferred.activeComponents['secret-manager'], false);

  // #541 parity fixes: manual + evalStack OSS/Hybrid marks eval-engine active; ov_gateway: 'defer' + guard-apigee-armor keeps apigee-edge + model-armor active; gw-armor forced with ov_gateway: 'defer' suppresses model-armor.
  const ossManual = run({ evalMode: 'manual', evalStack: 'byo-oss-eval' });
  assert.equal(ossManual.activeComponents['eval-engine'], true);
  const apigeeGuardDefer = run({ region: 'asia-southeast2', ov_gateway: 'defer', sensitivity: 'regulated' });
  assert.equal(apigeeGuardDefer.activeComponents['model-armor'], true);
  assert.equal(apigeeGuardDefer.activeComponents['apigee-edge'], true);
  const directArmorNoGw = run({ ov_gateway: 'defer', ov_guardrails: 'opt1', sensitivity: 'regulated' });
  assert.equal(directArmorNoGw.activeComponents['model-armor'], true);
  const deferredGuard = run({ ov_gateway: 'defer', ov_guardrails: 'defer', sensitivity: 'regulated' });
  assert.equal(deferredGuard.activeComponents['model-armor'], false);

  // #571 Round 3 SSoT: geOnRuntime MR omits global-alb & cloudrun-facade; stageBadge matches active mechanism; cardFacts shortSub <= 22 chars; bandScopeTag never overclaims Global/Multi-region over regional cards.
  const geRtMr = run({ callers: 'ge', host: 'runtime', criticality: 'tier1' });
  assert.equal(geRtMr.activeComponents['global-alb'], false);
  assert.equal(geRtMr.activeComponents['cloudrun-facade'], false);
  assert.equal(geRtMr.cardFacts['dest:a2a'].stageBadge, 'Preview');

  const crSwp = run({ host: 'cloudrun', ov_gateway: 'opt1', sensitivity: 'personal' });
  assert.equal(crSwp.cardFacts['gateway-out'].stageBadge, null);
  assert.equal(crSwp.cardFacts['model-armor'].stageBadge, null);

  const gkeGwArmor = run({ host: 'gke', ov_gateway: 'opt3', sensitivity: 'personal', mcpServers: 2 });
  assert.equal(gkeGwArmor.cardFacts['gateway-out'].stageBadge, 'Preview');
  assert.equal(gkeGwArmor.cardFacts['model-armor'].stageBadge, 'Preview');

  const ragPrevWithMcp = run({ ragMode: 'rag-engine', region: 'us-east1', mcpServers: 2 });
  assert.equal(ragPrevWithMcp.componentStages['rag-grounding'], 'preview');

  const srMixedBand = run({ host: 'runtime', criticality: 'tier2', sensitivity: 'personal' });
  assert.notEqual(bandScopeTag(['gateway-in', 'model-armor', 'apigee-edge'], srMixedBand), 'Global');
  const pureGlobalBand = run({ host: 'cloudrun', criticality: 'tier1', creds: 'own', ov_secrets: 'opt1', mcpServers: 0 });
  assert.equal(bandScopeTag(['secret-manager'], pureGlobalBand), 'Global');

  // Round 4 P1-1 (#607, #608) + Final F-1 (#652): component availability gates surface available: false + unavailableReason + cardFacts Unavailable here / null SLA / null badge, while cross-region Apigee Model Armor without residency stays available.
  const armorSe2 = run({ host: 'other', region: 'asia-southeast2', dataResidency: true, toolAccess: 'apigee-checks', modelMode: 'external-llm' });
  assert.equal(armorSe2.scopes['model-armor'].available, false);
  assert.equal(armorSe2.scopes['model-armor'].needsStandbyCopy, false);
  assert.match(armorSe2.scopes['model-armor'].unavailableReason ?? '', /not offered in asia-southeast2/);
  assert.equal(armorSe2.scopes['model-armor'].locationLabel, 'Unavailable in asia-southeast2');
  assert.equal(armorSe2.scopes['apigee-edge'].available, true);
  assert.equal(armorSe2.cardFacts['model-armor'].available, false);
  assert.equal(armorSe2.cardFacts['model-armor'].shortSub, 'Unavailable here');
  assert.equal(armorSe2.cardFacts['model-armor'].slaLabel, null);
  assert.equal(armorSe2.cardFacts['model-armor'].stageBadge, null);

  const armorSe2ApigeeCross = run({ host: 'gke', region: 'asia-southeast2', dataResidency: false, sensitivity: 'personal' });
  assert.equal(armorSe2ApigeeCross.scopes['model-armor'].available, true);
  assert.equal(armorSe2ApigeeCross.scopes['model-armor'].locationLabel, 'Supported region / us or eu');
  assert.equal(armorSe2ApigeeCross.cardFacts['model-armor'].available, true);
  assert.equal(armorSe2ApigeeCross.cardFacts['model-armor'].shortSub, 'Cross-region · No SLA');

  const extProcBlocked = run({ host: 'cloudrun', ov_gateway: 'opt3', toolAccess: 'apigee-checks' });
  assert.equal(extProcBlocked.scopes['apigee-edge'].available, false);
  assert.equal(extProcBlocked.cardFacts['apigee-edge'].shortSub, 'Unavailable here');
  assert.equal(extProcBlocked.cardFacts['apigee-edge'].slaLabel, null);
  assert.equal(extProcBlocked.cardFacts['apigee-edge'].stageBadge, null);

  const ragSe2 = run({ region: 'asia-southeast2', ragMode: 'rag-engine', allowPreview: false });
  assert.equal(ragSe2.scopes['rag-grounding'].available, false);
  assert.equal(ragSe2.scopes['rag-grounding'].locationLabel, 'Unavailable in asia-southeast2');
  assert.equal(ragSe2.cardFacts['rag-grounding'].shortSub, 'Unavailable here');

  const memSe2 = run({ region: 'asia-southeast2', memoryMode: 'memory-bank' });
  assert.equal(memSe2.scopes['memory-bank'].available, false);
  assert.equal(memSe2.scopes['memory-bank'].locationLabel, 'Unavailable in asia-southeast2');

  const globalBlocked = run({ modelMode: 'gemini-global', dataResidency: true });
  assert.equal(globalBlocked.scopes['model-endpoint'].available, false);
  assert.equal(globalBlocked.cardFacts['model-endpoint'].shortSub, 'Unavailable here');
  assert.equal(globalBlocked.cardFacts['model-endpoint'].slaLabel, null);

  const hcvEkm = run({ host: 'gke', encryption: 'ekm', secretsStack: 'hashicorp-vault', ov_secrets: 'opt2' });
  assert.equal(hcvEkm.scopes['hashicorp-vault'].available, false);

  // Final F-2 / P1-2 / P2-2 (#652, #654): componentStages matches card product's owning option stage across all hosts & options; GKE WIF shortSub says GKE Workload Identity; Gemini SLA prints 99.5% (never >=99.5%).
  const otherDefaults = evaluate({ ...DEFAULT_INPUTS, host: 'other', criticality: 'tier1', toolAccess: 'apigee-proxy', apis: 1 });
  assert.equal(otherDefaults.pillars.identity.selectedOption.id, 'id-external-wif');
  assert.equal(otherDefaults.plan.componentStages.identity, 'ga');
  assert.equal(otherDefaults.plan.cardFacts.identity.stageBadge, null);
  assert.equal(otherDefaults.pillars.eval.selectedOption.id, 'eval-otlp-genai');
  assert.equal(otherDefaults.plan.componentStages['cloud-trace-log'], 'ga');
  assert.equal(otherDefaults.plan.cardFacts['cloud-trace-log'].stageBadge, null);

  const gkeWif = evaluate({ ...DEFAULT_INPUTS, host: 'gke', region: 'us-central1' });
  assert.equal(gkeWif.pillars.identity.selectedOption.id, 'id-gke-wif');
  assert.equal(gkeWif.plan.componentStages.identity, 'ga');
  assert.equal(gkeWif.plan.cardFacts.identity.shortSub, 'GKE Workload Identity');
  assert.equal(gkeWif.plan.cardFacts.identity.stageBadge, null);

  const rtGov = evaluate({ ...DEFAULT_INPUTS, host: 'runtime', criticality: 'tier1', actions: 'write', enableGovernance: true, allowPreview: true });
  assert.equal(rtGov.plan.componentStages['model-armor'], 'ga');
  assert.equal(rtGov.plan.componentStages['semantic-gov'], 'preview');

  for (const inputs of sweep(1500)) {
    const ev = evaluate(inputs);
    const p = ev.plan;
    assert.equal(Object.keys(p.activeComponents).length, COMPONENT_IDS.length);
    assert.equal(Object.keys(p.componentStages).length, COMPONENT_IDS.length);
    assert.equal(Object.keys(p.cardFacts).length, COMPONENT_IDS.length);
    for (const cid of COMPONENT_IDS) {
      const cf = p.cardFacts[cid];
      assert.ok(cf.shortSub.length <= 22, `${cid} shortSub too long (${cf.shortSub.length}): "${cf.shortSub}"`);
      assert.equal(cf.needsStandbyCopy, p.scopes[cid].needsStandbyCopy);
      assert.equal(typeof p.scopes[cid].available, 'boolean');
      assert.equal(cf.available, p.scopes[cid].available);
      if (!p.scopes[cid].available) {
        assert.equal(cf.shortSub, 'Unavailable here');
        assert.equal(cf.slaLabel, null);
        assert.equal(cf.stageBadge, null);
      } else {
        assert.notEqual(cf.shortSub, 'Unavailable here');
      }
    }
    if (ev.pillars.identity.verdict === 'recommended') {
      assert.equal(p.componentStages.identity, ev.pillars.identity.selectedOption.stage);
      if (ev.pillars.identity.selectedOption.id === 'id-gke-wif') {
        assert.equal(p.cardFacts.identity.shortSub, 'GKE Workload Identity');
      }
    }
    if (ev.pillars.eval.verdict === 'recommended' && ev.pillars.eval.selectedOption.id !== 'eval-byo-oss') {
      assert.equal(p.componentStages['cloud-trace-log'], ev.pillars.eval.selectedOption.stage);
    }
    assert.equal(/>=99\.5%/.test(p.cardFacts['model-endpoint'].shortSub), false);
    assert.equal(/>=99\.5%/.test(p.cardFacts['model-endpoint'].slaLabel ?? ''), false);
    if (p.scopes['model-endpoint'].kind === 'regional') {
      assert.equal(/US\/EU/.test(p.cardFacts['model-endpoint'].shortSub), false);
    }
    if (!inputs.dataResidency) {
      assert.equal(/Resident/.test(p.cardFacts['model-endpoint'].shortSub), false);
    }
    assert.equal(p.activeComponents['hashicorp-vault'] && p.activeComponents['secret-manager'], false);
    assert.equal(p.activeComponents['hashicorp-vault'] && p.activeComponents['auth-manager'], false);
    if (inputs.creds === 'none' && inputs.modelMode !== 'external-llm' && inputs.ragMode !== 'byo-vector-external' && inputs.encryption !== 'ekm') {
      assert.equal(p.activeComponents['secret-manager'], false);
    }
  }
});

test('REGIONS x dataResidency sweep: spanner-dr exposes only verified in-jurisdiction Firestore & Spanner multi-region configs', () => {
  const usCentralEast = new Set(['us-central1', 'us-east1']);
  const euWest14 = new Set(['europe-west1', 'europe-west4']);
  for (const r of REGIONS) {
    for (const dataResidency of [false, true]) {
      const ev = evaluate({ ...DEFAULT_INPUTS, host: 'runtime', criticality: 'tier1', multiRegion: 'multi', region: r, dataResidency, memoryMode: 'sessions' });
      const sc = ev.plan.scopes['spanner-dr'];
      assert.equal(/\beur[56]\b/i.test(`${sc.locationLabel} ${sc.scopeReason} ${sc.residencyNote ?? ''}`), false, `${r} residency=${dataResidency} must never name global eur5/eur6`);
      if (usCentralEast.has(r)) {
        assert.equal(sc.kind, 'multi-region');
        assert.equal(sc.firestoreConfig, 'nam5');
        assert.equal(sc.spannerConfigs, 'nam3 or nam6');
        assert.equal(sc.residencyNote, null);
      } else if (r === 'us-east4') {
        assert.equal(sc.kind, 'multi-region');
        assert.equal(sc.firestoreConfig, 'nam7');
        assert.equal(sc.spannerConfigs, 'nam3');
        assert.equal(sc.residencyNote, null);
      } else if (euWest14.has(r)) {
        assert.equal(sc.kind, 'multi-region');
        assert.equal(sc.firestoreConfig, 'eur3');
        assert.equal(sc.spannerConfigs, 'eur3 (or eur7)');
        if (dataResidency) {
          assert.equal(sc.residencyNote, 'Do not add the optional read-only replicas outside the EU.');
        } else {
          assert.equal(sc.residencyNote, null);
        }
      } else {
        assert.equal(sc.kind, 'regional', `${r} is not in a covered multi-region pair and must fall back to regional`);
        assert.equal(sc.firestoreConfig, null);
        assert.equal(sc.spannerConfigs, null);
        assert.equal(sc.residencyNote, null);
        assert.equal(/\b(nam|eur)\d+\b/i.test(`${sc.locationLabel} ${sc.scopeReason}`), false);
      }
    }
  }
});
