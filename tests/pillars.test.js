// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_INPUTS, PILLAR_IDS, REGIONS } from '../js/fields.js';
import { SOURCES } from '../js/sources.js';
import { diffEvaluations, evaluate } from '../js/model.js';
import { sweep } from './sweep.js';

/** @param {Partial<import('../js/types.js').Inputs>} [patch] */
const run = (patch = {}) => evaluate({ ...DEFAULT_INPUTS, ...patch });

test('default plan returns all 10 pillars with ranked options and zero "optional" verdicts', () => {
  const e = run();
  assert.deepEqual(e.pillarOrder, PILLAR_IDS);
  assert.equal(e.pillarOrder.length, 10);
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
  assert.equal(e.pillars.model.selectedOption.id, 'mod-regional-payg');
  assert.equal(e.pillars.identity.selectedOption.id, 'id-agent-identity');
  assert.equal(e.pillars.identity.selectedOption.name, 'Per-Agent Identity (SPIFFE)');
  assert.equal(e.pillars.secrets.verdict, 'defer');
  assert.equal(e.pillars.secrets.selectedOption.id, 'sec-secret-manager-regional');
  assert.equal(e.pillars.gateway.selectedOption.id, 'gw-managed');
  assert.equal(e.pillars.guardrails.selectedOption.id, 'guard-gw-armor');
  assert.equal(e.pillars.memory.selectedOption.id, 'mem-sessions');
  assert.equal(e.pillars.tools.selectedOption.id, 'tools-governed-mcp');
  assert.equal(e.pillars.eval.selectedOption.id, 'eval-adk-online-offline');
  assert.equal(e.pillars.resilience.selectedOption.id, 'res-regional-ha');
});

test('LangGraph on Agent Runtime promotes Agent Identity + Secrets and OTLP + client.evals for eval', () => {
  const e = run({ framework: 'langgraph', creds: 'own' });
  assert.equal(e.pillars.identity.selectedOption.id, 'id-agent-identity-secret');
  assert.equal(e.pillars.secrets.selectedOption.id, 'sec-secret-manager-regional');
  assert.equal(e.plan.decisions.identity.included, true);
  assert.equal(e.plan.decisions.auth.included, false);
  assert.equal(e.pillars.eval.selectedOption.id, 'eval-otlp-genai');
  assert.ok(e.checks.some((c) => c.id === 'non-adk-auth-fallback'));
});

test('CrewAI on Cloud Run promotes ALB/Armor/SWP, Custom SA, Direct Armor, and OTLP + client.evals', () => {
  const e = run({ framework: 'crewai', host: 'cloudrun', creds: 'own' });
  assert.equal(e.pillars.deploy.selectedOption.id, 'deploy-cloudrun');
  assert.equal(e.pillars.identity.selectedOption.id, 'id-custom-sa-secret');
  assert.equal(e.pillars.secrets.selectedOption.id, 'sec-secret-manager-global');
  assert.equal(e.pillars.gateway.selectedOption.id, 'gw-alb-armor-swp');
  assert.equal(e.pillars.guardrails.selectedOption.id, 'guard-direct-armor');
  assert.equal(e.pillars.tools.selectedOption.id, 'tools-direct-secret');
  assert.equal(e.pillars.eval.selectedOption.id, 'eval-otlp-genai');
  assert.match(e.resilience.verifiedSla, /99\.95% Cloud Run Service Level Agreement \(SLA\)/);
});

test('Custom code on GKE with Tier 1 promotes GKE WIF, ALB/Armor/SWP, Direct Armor, and multi-region HA', () => {
  const e = run({ framework: 'custom', host: 'gke', criticality: 'tier1' });
  assert.equal(e.pillars.deploy.selectedOption.id, 'deploy-gke');
  assert.equal(e.pillars.identity.selectedOption.id, 'id-gke-wif');
  assert.equal(e.pillars.gateway.selectedOption.id, 'gw-alb-armor-swp');
  assert.equal(e.pillars.guardrails.selectedOption.id, 'guard-direct-armor');
  assert.equal(e.pillars.eval.selectedOption.id, 'eval-otlp-genai');
  assert.equal(e.resilience.multiRegionActive, true);
  assert.equal(e.resilience.haMode, 'native');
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
  for (const opt of e.pillars.gateway.options) {
    assert.doesNotMatch(opt.summary + opt.pros.join(' '), /Cloud NAT|NGFW/);
  }
});

test('v3 features: model selectPatch, sandbox with 0 tools, BYO IdP, BYO Vault, BYO SIEM, Memory Bank & Spanner', () => {
  const m = run({ modelMode: 'gemini-pt' });
  assert.equal(m.pillars.model.selectedOption.id, 'mod-provisioned-throughput');
  for (const opt of m.pillars.model.options) {
    assert.ok(opt.selectPatch && typeof opt.selectPatch.modelMode === 'string', `${opt.id} missing selectPatch`);
  }

  const sb = run({ sandbox: true, mcpServers: 0, otherAgents: 0, apis: 0 });
  assert.equal(sb.pillars.tools.verdict, 'recommended');
  assert.equal(sb.pillars.tools.selectedOption.id, 'tools-sandbox-egress');

  const hcv = run({ host: 'gke', secretsStack: 'hashicorp-vault', idpStack: 'byo-idp', siemStack: 'byo-siem' });
  assert.equal(hcv.pillars.secrets.selectedOption.id, 'sec-hashicorp-vault');
  assert.equal(hcv.pillars.eval.selectedOption.id, 'eval-byo-siem');
  assert.equal(hcv.pillars.identity.selectedOption.id, 'id-gke-wif');
  assert.ok(hcv.pillars.identity.guide.sources.includes('byo-idp-workforce'));

  const stateless = run({ memoryMode: 'stateless', evalMode: 'manual' });
  assert.equal(stateless.pillars.memory.verdict, 'defer');
  assert.equal(stateless.pillars.eval.verdict, 'defer');

  const tier1Rt = run({ criticality: 'tier1', host: 'runtime', memoryMode: 'external-dr' });
  assert.equal(tier1Rt.resilience.haMode, 'customer-engineered');
  assert.equal(tier1Rt.pillars.memory.selectedOption.id, 'mem-external-spanner');
  assert.ok(tier1Rt.resilience.compensatingPattern && tier1Rt.resilience.compensatingPattern.length > 20);
  assert.ok(tier1Rt.checks.some((c) => c.id === 'rt-tier1-sla-gap'));
});

test('CMEK/EKM + multi-region on Agent Runtime raises cmek-multiregion-conflict and fix sets multiRegion single', () => {
  const e = run({ criticality: 'tier1', host: 'runtime', encryption: 'cmek' });
  const c = e.checks.find((x) => x.id === 'cmek-multiregion-conflict');
  assert.ok(c);
  assert.equal(c.level, 'error');
  assert.deepEqual(c.fixes[0]?.patch, { multiRegion: 'single' });
  const fixed = run({ criticality: 'tier1', host: 'runtime', encryption: 'cmek', ...c.fixes[0]?.patch });
  assert.ok(!fixed.checks.some((x) => x.id === 'cmek-multiregion-conflict'));
});

test('allowPreview=false with creds keeps GA Agent Identity and Auth Manager in GA regions, and falls back in Preview regions', () => {
  const ga = run({ host: 'runtime', framework: 'adk', region: 'us-central1', creds: 'own', allowPreview: false });
  assert.equal(ga.pillars.identity.selectedOption.id, 'id-agent-identity');
  assert.equal(ga.pillars.secrets.selectedOption.id, 'sec-auth-manager');
  assert.equal(ga.plan.decisions.identity.included, true);
  assert.equal(ga.plan.decisions.auth.included, true);
  assert.equal(ga.plan.decisions.gatewayOut.included, true);

  const previewReg = run({ host: 'runtime', framework: 'adk', region: 'europe-west6', creds: 'own', allowPreview: false });
  assert.equal(previewReg.pillars.identity.selectedOption.id, 'id-custom-sa-secret');
  assert.equal(previewReg.pillars.secrets.selectedOption.id, 'sec-secret-manager-regional');
  assert.equal(previewReg.plan.decisions.identity.included, false);
  assert.equal(previewReg.plan.decisions.auth.included, false);
  assert.equal(previewReg.plan.decisions.gatewayOut.included, true);
});

test('Tier 3 prototype defers secrets, gateway, guardrails, tools, memory, and eval when stateless/manual/0 tools', () => {
  const e = run({ criticality: 'tier3', mcpServers: 0, otherAgents: 0, apis: 0, sensitivity: 'public', untrusted: false, memoryMode: 'stateless', evalMode: 'manual' });
  assert.equal(e.pillars.secrets.verdict, 'defer');
  assert.equal(e.pillars.gateway.verdict, 'defer');
  assert.equal(e.pillars.guardrails.verdict, 'defer');
  assert.equal(e.pillars.tools.verdict, 'defer');
  assert.equal(e.pillars.memory.verdict, 'defer');
  assert.equal(e.pillars.eval.verdict, 'defer');
});

test('v3.3 Search & RAG Grounding promotes tools-rag-grounding without Agent Gateway and keeps eval active for BYO SIEM', () => {
  const rag = run({ ragMode: 'vertex-ai-search', mcpServers: 0, otherAgents: 0, apis: 0, sandbox: false });
  assert.equal(rag.pillars.tools.verdict, 'recommended');
  assert.equal(rag.pillars.tools.selectedOption.id, 'tools-rag-grounding');

  const ragTier3 = run({ criticality: 'tier3', ragMode: 'vertex-ai-search', mcpServers: 0, otherAgents: 0, apis: 0, sandbox: false });
  assert.equal(ragTier3.pillars.tools.verdict, 'recommended');
  assert.equal(ragTier3.pillars.tools.selectedOption.id, 'tools-rag-grounding');
  assert.equal(ragTier3.plan.decisions.gatewayOut.included, false);

  const byoSiem = run({ evalMode: 'manual', siemStack: 'byo-siem', host: 'other', allowPreview: false });
  assert.equal(byoSiem.pillars.eval.verdict, 'recommended');
  assert.equal(byoSiem.pillars.eval.selectedOption.id, 'eval-byo-siem');
  assert.equal(byoSiem.pillars.eval.selectedOption.stage, 'ga');
});

test('diffEvaluations computes input, pillar, resilience, check, and step deltas cleanly across 10 pillars', () => {
  const base = run();
  const next = run({ host: 'cloudrun', framework: 'langgraph', criticality: 'tier1', modelMode: 'gemini-pt' });
  const diff = diffEvaluations(base, next);
  assert.ok(diff.changedInputs.some((x) => x.key === 'host'));
  assert.ok(diff.pillarChanges.some((x) => x.pillar === 'deploy' && x.toOptionId === 'deploy-cloudrun'));
  assert.ok(diff.pillarChanges.some((x) => x.pillar === 'model' && x.toOptionId === 'mod-provisioned-throughput'));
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

test('sweep over 2,000 random v3 states never throws and keeps all 10 pillars, hops, and sources valid', () => {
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
