// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_INPUTS, PILLAR_IDS, REGIONS } from '../js/fields.js';
import { SOURCES } from '../js/sources.js';
import { blankBadges } from '../js/pillars.js';
import { diffEvaluations, evaluate } from '../js/model.js';
import { sweep } from './sweep.js';

/** @param {Partial<import('../js/types.js').Inputs>} [patch] */
const run = (patch = {}) => evaluate({ ...DEFAULT_INPUTS, ...patch });

test('default plan returns all 8 pillars with ranked options and zero "optional" verdicts', () => {
  const e = run();
  assert.deepEqual(e.pillarOrder, PILLAR_IDS);
  assert.equal(e.pillarOrder.length, 8);
  for (const id of PILLAR_IDS) {
    const rec = e.pillars[id];
    assert.ok(rec.verdict === 'recommended' || rec.verdict === 'defer');
    assert.ok(rec.options.length >= 2 && rec.options.length <= 3);
    assert.equal(rec.options[0]?.rank, 1);
    assert.ok(rec.guide.provides && rec.guide.whenToUse && rec.guide.whenNotToUse);
    assert.ok(rec.sources.length > 0);
    for (const s of rec.sources) assert.ok(SOURCES[s], s);
  }
  assert.equal(e.pillars.deploy.selectedOption.id, 'deploy-runtime');
  assert.equal(e.pillars.identity.selectedOption.id, 'id-agent-identity');
  assert.equal(e.pillars.gateway.selectedOption.id, 'gw-managed');
  assert.equal(e.pillars.guardrails.selectedOption.id, 'guard-gw-armor');
  assert.equal(e.pillars.tools.selectedOption.id, 'tools-governed-mcp');
  assert.equal(e.pillars.catalog.selectedOption.id, 'cat-registry-auto');
  assert.equal(e.pillars.observe.selectedOption.id, 'obs-adk-eval');
  assert.equal(e.pillars.resilience.selectedOption.id, 'res-regional-ha');
});

test('LangGraph on Agent Runtime promotes Secret Manager for creds and OTLP + client.evals for observe', () => {
  const e = run({ framework: 'langgraph', creds: 'own' });
  assert.equal(e.pillars.identity.selectedOption.id, 'id-agent-identity-secret');
  assert.equal(e.plan.decisions.identity.included, true);
  assert.equal(e.plan.decisions.auth.included, false);
  assert.equal(e.pillars.observe.selectedOption.id, 'obs-otlp-eval');
  assert.ok(e.checks.some((c) => c.id === 'non-adk-auth-fallback'));
});

test('CrewAI on Cloud Run promotes ALB/Armor/SWP, Custom SA + Secrets, Manual Registry, and OTLP + client.evals', () => {
  const e = run({ framework: 'crewai', host: 'cloudrun', creds: 'own' });
  assert.equal(e.pillars.deploy.selectedOption.id, 'deploy-cloudrun');
  assert.equal(e.pillars.identity.selectedOption.id, 'id-custom-sa-secret');
  assert.equal(e.pillars.gateway.selectedOption.id, 'gw-alb-armor-swp');
  assert.equal(e.pillars.guardrails.selectedOption.id, 'guard-direct-armor');
  assert.equal(e.pillars.tools.selectedOption.id, 'tools-direct-secret');
  assert.equal(e.pillars.catalog.selectedOption.id, 'cat-registry-manual');
  assert.equal(e.pillars.observe.selectedOption.id, 'obs-otlp-eval');
  assert.match(e.resilience.verifiedSla, /99\.95% Cloud Run Service Level Agreement \(SLA\)/);
});

test('Custom code on GKE promotes GKE WIF, ALB/Armor/SWP, Direct Armor, and OTLP + client.evals', () => {
  const e = run({ framework: 'custom', host: 'gke', criticality: 'tier1' });
  assert.equal(e.pillars.deploy.selectedOption.id, 'deploy-gke');
  assert.equal(e.pillars.identity.selectedOption.id, 'id-gke-wif');
  assert.equal(e.pillars.gateway.selectedOption.id, 'gw-alb-armor-swp');
  assert.equal(e.pillars.guardrails.selectedOption.id, 'guard-direct-armor');
  assert.equal(e.pillars.observe.selectedOption.id, 'obs-otlp-eval');
  assert.equal(e.resilience.multiRegionActive, true);
  assert.ok(e.resilience.secondaryRegion && REGIONS.includes(e.resilience.secondaryRegion));
  assert.match(e.resilience.verifiedSla, /99\.95% GKE/);
});

test('Outside Google Cloud promotes External WIF, Apigee Boundary/Hybrid (no Cloud NAT/NGFW), and Apigee Guardrails', () => {
  const e = run({ host: 'other', framework: 'langgraph', apis: 2 });
  assert.equal(e.pillars.deploy.selectedOption.id, 'deploy-external');
  assert.equal(e.pillars.identity.selectedOption.id, 'id-external-wif');
  assert.equal(e.pillars.gateway.selectedOption.id, 'gw-apigee-standalone');
  assert.equal(e.pillars.guardrails.selectedOption.id, 'guard-apigee-armor');
  assert.equal(e.pillars.tools.selectedOption.id, 'tools-apigee-mcp');
  assert.equal(e.pillars.catalog.selectedOption.id, 'cat-apigee-hub');
  for (const opt of e.pillars.gateway.options) {
    assert.doesNotMatch(opt.summary + opt.pros.join(' '), /Cloud NAT|NGFW/);
  }
});

test('Tier 1 on Agent Runtime flags published SLA and DR documentation gap, and separates blueprint RPO/RTO from SLAs', () => {
  const e = run({ criticality: 'tier1', host: 'runtime' });
  assert.equal(e.resilience.multiRegionActive, true);
  assert.equal(e.resilience.rpoTarget, '<= 5 min');
  assert.equal(e.resilience.rtoTarget, '<= 5 min');
  assert.match(e.resilience.blueprintNote, /not a Google Cloud Service Level Agreement/i);
  assert.match(e.resilience.verifiedSla, /No published Service Level Agreement/i);
  assert.ok(e.resilience.sources.includes('c-blueprint-rpo-rto'));
  assert.ok(e.resilience.sources.includes('c-rt-no-dr-docs'));
  assert.ok(e.checks.some((c) => c.id === 'rt-tier1-sla-gap'));
});

test('CMEK + multi-region on Agent Runtime raises cmek-multiregion-conflict and fix sets multiRegion single', () => {
  const e = run({ criticality: 'tier1', host: 'runtime', cmek: true });
  const c = e.checks.find((x) => x.id === 'cmek-multiregion-conflict');
  assert.ok(c);
  assert.equal(c.level, 'error');
  assert.deepEqual(c.fixes[0]?.patch, { multiRegion: 'single' });
  const fixed = run({ criticality: 'tier1', host: 'runtime', cmek: true, ...c.fixes[0]?.patch });
  assert.ok(!fixed.checks.some((x) => x.id === 'cmek-multiregion-conflict'));
});

test('allowPreview=false with creds keeps GA Agent Identity and promotes Secret Manager', () => {
  const e = run({ host: 'runtime', framework: 'adk', creds: 'own', allowPreview: false });
  assert.equal(e.pillars.identity.selectedOption.id, 'id-agent-identity-secret');
  assert.equal(e.plan.decisions.identity.included, true);
  assert.equal(e.plan.decisions.auth.included, false);
  assert.equal(e.plan.decisions.gatewayOut.included, true);
});

test('Semantic governance is never auto-enabled by actions=write; requires explicit enableGovernance opt-in', () => {
  const writeOnly = run({ actions: 'write' });
  assert.equal(writeOnly.pillars.guardrails.selectedOption.id, 'guard-gw-armor');
  assert.equal(writeOnly.plan.decisions.governance.included, false);
  assert.ok(writeOnly.checks.some((c) => c.id === 'no-action-rules'));

  const optedIn = run({ actions: 'write', enableGovernance: true });
  assert.equal(optedIn.pillars.guardrails.selectedOption.id, 'guard-gw-armor-sgp');
  assert.equal(optedIn.plan.decisions.governance.included, true);
});

test('ADK on Runtime with model=google keeps Model Armor for ingress even with 0 MCP/agents', () => {
  const e = run({ host: 'runtime', framework: 'adk', model: 'google', mcpServers: 0, sensitivity: 'personal' });
  assert.equal(e.plan.screenable.in, true);
  assert.equal(e.pillars.guardrails.selectedOption.id, 'guard-gw-armor');
  assert.equal(e.plan.decisions.gatewayIn.included, true);
  assert.ok(e.checks.some((c) => c.id === 'model-not-screened'));
});

test('Tier 3 prototype defers gateway, guardrails, catalog, and tools when 0 destinations', () => {
  const e = run({ criticality: 'tier3', mcpServers: 0, otherAgents: 0, apis: 0, sensitivity: 'public', untrusted: false });
  assert.equal(e.pillars.gateway.verdict, 'defer');
  assert.equal(e.pillars.guardrails.verdict, 'defer');
  assert.equal(e.pillars.tools.verdict, 'defer');
  assert.equal(e.pillars.catalog.verdict, 'defer');
  assert.equal(e.pillars.observe.verdict, 'recommended');
  assert.match(e.pillars.tools.deferTrigger, /tool servers/i);
});

test('diffEvaluations computes input, pillar, resilience, check, and step deltas cleanly', () => {
  const base = run();
  const next = run({ host: 'cloudrun', framework: 'langgraph', criticality: 'tier1' });
  const diff = diffEvaluations(base, next);
  assert.ok(diff.changedInputs.some((x) => x.key === 'host'));
  assert.ok(diff.pillarChanges.some((x) => x.pillar === 'deploy' && x.toOptionId === 'deploy-cloudrun'));
  assert.ok(diff.pillarChanges.some((x) => x.pillar === 'gateway' && x.toOptionId === 'gw-alb-armor-swp'));
  assert.ok(diff.resilienceChanges.some((x) => x.field === 'Blueprint RPO'));
  assert.ok(diff.addedChecks.length > 0 || diff.resolvedChecks.length > 0);
});

test('across all 23 regions, auto never selects an unavailable option when an available one exists', () => {
  for (const region of REGIONS) {
    for (const host of /** @type {const} */ (['runtime', 'cloudrun', 'gke', 'other'])) {
      for (const criticality of /** @type {const} */ (['tier3', 'tier2', 'tier1'])) {
        for (const allowPreview of [true, false]) {
          const e = run({ region, host, criticality, allowPreview });
          for (const id of PILLAR_IDS) {
            const rec = e.pillars[id];
            const hasAvailable = rec.options.some((opt) => opt.available);
            if (hasAvailable) {
              assert.equal(rec.selectedOption.available, true, `${id} in ${region} (${host}, ${criticality}, pv=${allowPreview}) picked unavailable ${rec.selectedOption.id}`);
            }
          }
        }
      }
    }
  }
});

test('sweep over 2,000 random v2 states never throws and keeps all pillars, hops, and sources valid', () => {
  for (const inputs of sweep(2000)) {
    const e = evaluate(inputs);
    for (const id of PILLAR_IDS) {
      const rec = e.pillars[id];
      assert.ok(rec.selectedOption && rec.options.length >= 2);
      assert.ok(rec.sources.length > 0);
    }
    for (const hop of e.plan.flow) {
      assert.ok(hop.nodes.length > 0);
      for (const s of hop.sources) assert.ok(SOURCES[s], s);
    }
  }
});

test('Senior Principal Architect polish (#133): unstated Runtime stage, no ALB/SWP on Runtime, customer-engineered HA, Apigee guardrails precedence, blankBadges', () => {
  const def = run();
  assert.equal(def.pillars.deploy.selectedOption.stage, 'unstated');
  assert.ok(!def.pillars.gateway.options.some((o) => o.id === 'gw-alb-armor-swp'));
  assert.equal(def.resilience.haMode, 'single-region');

  const tier1Rt = run({ criticality: 'tier1', host: 'runtime' });
  assert.equal(tier1Rt.resilience.haMode, 'customer-engineered');
  assert.ok(tier1Rt.resilience.compensatingPattern && tier1Rt.resilience.compensatingPattern.length > 20);
  assert.ok(tier1Rt.checks.some((c) => c.id === 'multi-region-runtime-gw-mismatch'));

  const extProc = run({ ov_gateway: 'opt2', sensitivity: 'personal' });
  assert.equal(extProc.pillars.guardrails.selectedOption.id, 'guard-apigee-armor');
  assert.match(extProc.pillars.guardrails.guide.provides, /ADK ingress/);

  const multiA2a = run({ otherAgents: 2 });
  assert.equal(multiA2a.pillars.tools.selectedOption.stage, 'preview');

  const noArm = run({ region: 'asia-east2', sensitivity: 'personal' });
  const guardIds = noArm.pillars.guardrails.options.map((o) => o.id);
  assert.equal(new Set(guardIds).size, guardIds.length);
  assert.match(noArm.pillars.guardrails.selectedOption.summary, /us\/eu multi-region/);

  const t1Badges = blankBadges({ ...DEFAULT_INPUTS, criticality: 'tier1', actions: 'write', sensitivity: 'regulated', cmek: true });
  assert.equal(t1Badges.host?.cloudrun?.tone, 'accent');
  assert.equal(t1Badges.host?.runtime?.tone, 'warn');
  assert.equal(t1Badges.actions?.write?.tone, 'warn');
  assert.equal(t1Badges.sensitivity?.regulated?.tone, 'accent');
  assert.equal(t1Badges.cmek?.true?.tone, 'warn');
  assert.equal(t1Badges.region?.['asia-east2']?.tag, 'Gateway excluded');
  assert.equal(t1Badges.region?.['me-west1']?.tag, 'No Model Armor');
});
