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

test('CMEK/EKM + multi-region on Agent Runtime raises cmek-multiregion-conflict warning and fix sets multiRegion single', () => {
  const e = run({ criticality: 'tier1', host: 'runtime', encryption: 'cmek' });
  assert.equal(e.pillars.resilience.selectedOption.id, 'res-multi-region');
  assert.equal(e.pillars.resilience.selectedOption.available, true);
  const c = e.checks.find((x) => x.id === 'cmek-multiregion-conflict');
  assert.ok(c);
  assert.equal(c.level, 'warn');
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
  assert.equal(previewReg.plan.decisions.gatewayOut.included, false);
  assert.equal(previewReg.pillars.gateway.selectedOption.id, 'gw-apigee-standalone');
  assert.equal(previewReg.checks.some((c) => c.id.startsWith('dependency-blocked')), false);
});

test('F-10: rag-engine Preview gate retains tools-rag-grounding as unavailable #1 when no other tools exist', () => {
  const out = run({
    ragMode: 'rag-engine',
    region: 'us-east1',
    allowPreview: false,
    mcpServers: 0,
    otherAgents: 0,
    apis: 0,
    sandbox: false,
  });
  assert.equal(out.pillars.tools.selectedOption.id, 'tools-rag-grounding');
  assert.equal(out.pillars.tools.selectedOption.available, false);
});

test('v3.5 byo-vector-external keeps secrets and tools active, and evalStack promotes RAGAS / Hybrid options', () => {
  const extRag = run({ ragMode: 'byo-vector-external', creds: 'none', mcpServers: 0, otherAgents: 0, apis: 0 });
  assert.equal(extRag.pillars.tools.verdict, 'recommended');
  assert.equal(extRag.pillars.tools.selectedOption.id, 'tools-rag-grounding');
  assert.equal(extRag.pillars.tools.selectedOption.shortName, 'External Vector Store');
  assert.equal(extRag.pillars.secrets.verdict, 'recommended');

  const ossEval = run({ evalStack: 'byo-oss-eval', evalMode: 'manual' });
  assert.equal(ossEval.pillars.eval.verdict, 'recommended');
  assert.equal(ossEval.pillars.eval.selectedOption.id, 'eval-byo-oss');

  const hybridEval = run({ evalStack: 'hybrid-eval', evalMode: 'online-offline' });
  assert.equal(hybridEval.pillars.eval.verdict, 'recommended');
  assert.equal(hybridEval.pillars.eval.selectedOption.id, 'eval-hybrid-vertex-oss');
});

test('v3.6.1 dual-region Runtime + EKM keeps res-multi-region available, blocked model names fixes, and gateway guardrails note native Gemini direct screening', () => {
  const dualRuntimeEkm = run({ host: 'runtime', criticality: 'tier1', encryption: 'ekm' });
  assert.equal(dualRuntimeEkm.pillars.resilience.selectedOption.id, 'res-multi-region');
  assert.equal(dualRuntimeEkm.pillars.resilience.selectedOption.available, true);
  assert.ok(/regional encryption key/.test(dualRuntimeEkm.pillars.resilience.selectedOption.summary));
  assert.ok(dualRuntimeEkm.checks.some((c) => c.id === 'cmek-multiregion-conflict' && c.level === 'warn' && c.fixes.length >= 2));

  const blockedModel = run({ modelMode: 'gemini-global', dataResidency: true });
  assert.equal(blockedModel.pillars.model.selectedOption.id, 'mod-global-endpoint');
  assert.equal(blockedModel.pillars.model.selectedOption.available, false);
  assert.ok(/Gemini Regional Endpoint or Provisioned Throughput/.test(blockedModel.pillars.model.selectedOption.unavailableReason ?? ''));

  const gwNativeGemini = run({ host: 'runtime', framework: 'adk', modelMode: 'gemini-payg', sensitivity: 'regulated', dataResidency: true });
  assert.equal(gwNativeGemini.pillars.guardrails.selectedOption.id, 'guard-gw-armor');
  assert.ok(/direct fail-closed Model Armor REST screening/.test(gwNativeGemini.pillars.guardrails.guide.provides));
  assert.ok(/direct fail-closed Model Armor REST screening/.test(gwNativeGemini.pillars.guardrails.guide.whenToUse));
});

test('v3.7 P2-2 compensatingPattern names only services active in the plan', () => {
  const hcvLanggraphStateless = run({
    host: 'runtime',
    criticality: 'tier1',
    framework: 'langgraph',
    secretsStack: 'hashicorp-vault',
    memoryMode: 'stateless',
    ov_guardrails: 'defer',
  });
  const pattern = hcvLanggraphStateless.resilience.compensatingPattern ?? '';
  assert.equal(/Auth Manager/.test(pattern), false);
  assert.equal(/Cloud Spanner/.test(pattern), false);
  assert.equal(/Model Armor/.test(pattern), false);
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

test('authzModel enriches identity, gateway, guardrails, and tools pillars without forcing coupled defaults', () => {
  const obo = run({ authzModel: 'user-obo', ragMode: 'vertex-ai-search', creds: 'none' });
  assert.equal(obo.inputs.creds, 'none');
  assert.ok(obo.pillars.identity.decidedBy.includes('authzModel'));
  assert.ok(obo.pillars.tools.decidedBy.includes('authzModel'));
  assert.ok(/Access Control Lists \(ACLs\)/.test(obo.pillars.tools.guide.whenToUse));
  assert.ok(obo.pillars.tools.sources.includes('rag-search-acl'));

  const hitl = run({ authzModel: 'hitl-policy', actions: 'write' });
  assert.ok(hitl.pillars.guardrails.decidedBy.includes('authzModel'));
  assert.ok(/Human-in-the-Loop \(HITL\)/.test(hitl.pillars.guardrails.guide.whenToUse));
  assert.ok(hitl.pillars.guardrails.sources.includes('c-authz-hitl-code'));
});

test('v3.9: RAG Engine unsupported regions, EKM separate SLA, and off-path online evaluation guidance', () => {
  const unsup = run({ ragMode: 'rag-engine', region: 'asia-southeast2', allowPreview: true, mcpServers: 0 });
  assert.equal(unsup.pillars.tools.selectedOption.id, 'tools-rag-grounding');
  assert.equal(unsup.pillars.tools.selectedOption.available, false);
  assert.equal(unsup.pillars.tools.selectedOption.stage, 'unstated');
  assert.match(unsup.pillars.tools.selectedOption.unavailableReason ?? '', /not supported in asia-southeast2/);

  const allowGa = run({ ragMode: 'rag-engine', region: 'us-central1', mcpServers: 0 });
  assert.equal(allowGa.pillars.tools.selectedOption.stage, 'ga');
  assert.ok(allowGa.pillars.tools.selectedOption.cons.some((c) => /allowlist approval/i.test(c)));

  const ekmSec = run({ encryption: 'ekm' });
  assert.match(ekmSec.pillars.secrets.selectedOption.sla, /separate Cloud EKM SLA/);

  const onlineRun = run({ host: 'cloudrun', evalMode: 'online-offline' });
  assert.match(onlineRun.pillars.eval.guide.provides, /off the live request path/);
  assert.ok(onlineRun.pillars.eval.sources.includes('eval-online-loop'));
  assert.ok(onlineRun.pillars.eval.sources.includes('c-eval-online-non-runtime'));
});

test('v3.9 peer-feedback addendum: 1b facade failover, 2d multi-region PT, 4 ALB gateway regions, 5a/5b Sessions vs Firestore/Spanner', () => {
  const tier1Rt = run({ criticality: 'tier1', host: 'runtime', modelMode: 'gemini-pt' });
  assert.match(tier1Rt.resilience.compensatingPattern ?? '', /outlier detection/);
  assert.ok(tier1Rt.resilience.sources.includes('ha-run-service-health-min'));
  assert.ok(tier1Rt.resilience.sources.includes('c-facade-downstream-health'));
  assert.ok(tier1Rt.pillars.model.selectedOption.cons.some((c) => /separate per-region commitments/i.test(c)));
  assert.ok(tier1Rt.pillars.gateway.sources.includes('gwh-alb-preview'));
  assert.ok(tier1Rt.pillars.gateway.sources.includes('gwh-alb-regions'));
  assert.ok(tier1Rt.pillars.memory.sources.includes('ses-firestore-adk'));
  assert.ok(tier1Rt.pillars.memory.sources.includes('ha-firestore-nam5'));
  assert.ok(tier1Rt.pillars.memory.sources.includes('ha-spanner-nam3'));
  assert.ok(tier1Rt.pillars.memory.selectedOption.cons.some((c) => /lacks a published Service Level Agreement/i.test(c)));

  const oboByo = run({ authzModel: 'user-obo', ragMode: 'byo-vector', region: 'europe-west4' });
  assert.equal(/Agent Search/i.test(oboByo.pillars.tools.guide.whenToUse), false);
  assert.equal(oboByo.pillars.tools.sources.includes('rag-search-acl'), false);
  assert.ok(oboByo.pillars.identity.sources.includes('id-regional-endpoints'));
});

test('v3.10: toolAccess ranking, ext_proc copy accuracy, and Tier 3 non-deferral', () => {
  for (const host of /** @type {const} */ (['runtime', 'cloudrun', 'gke', 'other'])) {
    const proxy = run({ host, toolAccess: 'apigee-proxy', apis: 1 });
    assert.equal(proxy.pillars.tools.selectedOption.id, 'tools-apigee-mcp', `expected tools-apigee-mcp #1 on ${host}`);
    if (host === 'runtime') {
      assert.equal(proxy.pillars.gateway.selectedOption.id, 'gw-managed');
      assert.equal(proxy.pillars.gateway.options[1]?.id, 'gw-apigee-standalone');
    }
  }

  const tier3Proxy = run({ criticality: 'tier3', toolAccess: 'apigee-proxy', mcpServers: 0, apis: 0 });
  assert.equal(tier3Proxy.pillars.gateway.verdict, 'recommended');
  assert.equal(tier3Proxy.pillars.tools.verdict, 'defer');
  assert.notEqual(tier3Proxy.pillars.tools.selectedOption.id, 'tools-apigee-mcp');

  const extChecks = run({ host: 'runtime', toolAccess: 'apigee-checks', mcpServers: 2 });
  assert.equal(extChecks.pillars.gateway.selectedOption.id, 'gw-apigee-extproc');
  assert.equal(extChecks.pillars.guardrails.selectedOption.id, 'guard-gw-armor');
  assert.equal(extChecks.plan.decisions.gatewayIn.included, true);
  assert.equal(extChecks.plan.decisions.armor.included, true);
  assert.equal(/REST-to-tool-server.*translation/i.test(extChecks.pillars.gateway.selectedOption.summary), false);
  assert.match(extChecks.pillars.gateway.selectedOption.cons.join(' '), /no REST-to-tool-server/);
  const meArmor = run({ region: 'me-west1', sensitivity: 'personal' });
  assert.equal(meArmor.pillars.guardrails.selectedOption.id, 'guard-apigee-armor');
  assert.ok(meArmor.pillars.guardrails.sources.includes('arm-one-layer'));

  const extCr = run({ host: 'cloudrun', toolAccess: 'apigee-checks' });
  const extOpt = extCr.pillars.gateway.options.find((opt) => opt.id === 'gw-apigee-extproc');
  assert.ok(extOpt && extOpt.available === false);
});

test('v3.10 Round 2: resilience drGap, optMulti cons, and compensatingPattern cover regional KMS, Apigee, Secret Manager, and Auth Manager', () => {
  const mrCr = run({
    criticality: 'tier1',
    host: 'cloudrun',
    encryption: 'cmek',
    ragMode: 'rag-engine',
    creds: 'own',
    ov_secrets: 'opt2',
    toolAccess: 'apigee-proxy',
    apis: 1,
    mcpServers: 2,
    evalMode: 'online-offline',
  });
  assert.ok(mrCr.resilience.drGapNote && /AlloyDB|RAG|regional secrets|Online Monitors/.test(mrCr.resilience.drGapNote));
  const multiOpt = mrCr.pillars.resilience.options.find((o) => o.id === 'res-multi-region');
  assert.ok(multiOpt && multiOpt.cons.some((c) => /regional keys/.test(c)));

  const mrRt = run({
    criticality: 'tier1',
    host: 'runtime',
    encryption: 'cmek',
    creds: 'user',
    ov_secrets: 'opt2',
    toolAccess: 'apigee-proxy',
    apis: 1,
  });
  assert.match(mrRt.resilience.compensatingPattern ?? '', /Key Management Service \(KMS\)|External Key Manager \(EKM\)/);
  assert.match(mrRt.resilience.compensatingPattern ?? '', /Apigee/);
  assert.match(mrRt.resilience.compensatingPattern ?? '', /Secret Manager/);
  assert.ok(mrRt.resilience.sources.includes('kms-exact-same-location'));
  assert.ok(mrRt.resilience.sources.includes('apigee-xlb-auto-failover'));
  assert.ok(mrRt.resilience.sources.includes('kms-secret-replication'));

  const mrRtAm = run({ criticality: 'tier1', host: 'runtime', creds: 'user', mcpServers: 0 });
  assert.match(mrRtAm.resilience.compensatingPattern ?? '', /Auth Manager/);
  assert.ok(mrRtAm.resilience.sources.includes('id-multiregion-ga'));
  assert.ok(mrRtAm.resilience.sources.includes('am-status-preview'));

  // Fix Round 2a/2b regressions:
  // P1-1: never advise "Keep Secret Manager global" when dataResidency is enabled.
  const mrResGlobalSec = run({ criticality: 'tier1', host: 'runtime', dataResidency: true, creds: 'own', ov_secrets: 'opt3' });
  assert.equal(/Keep Secret Manager global/i.test(mrResGlobalSec.resilience.compensatingPattern ?? ''), false);
  assert.match(mrResGlobalSec.resilience.compensatingPattern ?? '', /Replace global Secret Manager with Regional Secret Manager/);

  // P1-4: GE + user-obo + mcp=0 shares Auth Manager in us/eu multi-region instead of saying "Deploy ... Auth Manager in both regions".
  const mrGeOboNoMcp = run({ criticality: 'tier1', host: 'runtime', callers: 'ge', authzModel: 'user-obo', creds: 'user', mcpServers: 0 });
  assert.equal(/Deploy .*Auth Manager.* in both regions/.test(mrGeOboNoMcp.resilience.compensatingPattern ?? ''), false);
  assert.match(mrGeOboNoMcp.resilience.compensatingPattern ?? '', /Share Auth Manager in us or eu multi-region/);

  // P1-1: Apigee EKM compensating pattern states >=99.9% rather than claiming >=99.99%.
  const mrApigeeEkm = run({ criticality: 'tier1', host: 'runtime', toolAccess: 'apigee-proxy', apis: 1, encryption: 'ekm' });
  assert.match(mrApigeeEkm.resilience.compensatingPattern ?? '', />=99\.9% Enterprise\/Plus\/PAYG SLA; Cloud EKM does not qualify/);

  // #571 P1-1: shortSla gates Apigee >=99.99% strictly on multi-region + global/MR KMS (never single-region/EKM/google-managed).
  assert.equal(run({ host: 'other', criticality: 'tier2' }).resilience.shortSla, 'Apigee >=99.9% SLA');
  assert.equal(run({ host: 'other', criticality: 'tier1', encryption: 'ekm' }).resilience.shortSla, 'Apigee >=99.9% SLA');
  assert.equal(run({ host: 'other', criticality: 'tier1', encryption: 'google-managed' }).resilience.shortSla, 'Apigee >=99.9% SLA');
  assert.equal(run({ host: 'other', criticality: 'tier1', encryption: 'cmek', creds: 'own', ov_secrets: 'opt2', mcpServers: 0 }).resilience.shortSla, 'Apigee >=99.99% SLA');
});

test('v3.10 Fix Round 4b (#615): geography-isolated Spanner/Firestore copy, APAC regional state naming, and generalised autoAdjusted reasons', () => {
  const collectText = (/** @type {ReturnType<typeof run>} */ ev) => {
    const bits = [
      ev.resilience.compensatingPattern ?? '',
      ev.resilience.drGapNote,
      ev.plan.scopes['spanner-dr'].scopeReason,
      ev.plan.scopes['spanner-dr'].locationLabel,
      ev.plan.cardFacts['spanner-dr'].shortSub,
    ];
    for (const p of Object.values(ev.pillars)) {
      bits.push(p.selectedOption.name, p.selectedOption.summary, p.selectedOption.sla, ...p.selectedOption.pros, ...p.selectedOption.cons);
      bits.push(p.guide.provides, p.guide.whenToUse, p.guide.whenNotToUse, p.autoAdjusted?.reason ?? '');
    }
    for (const c of ev.checks) bits.push(c.title, c.text);
    return bits.join('\n');
  };

  for (const host of /** @type {const} */ (['runtime', 'cloudrun', 'gke', 'other'])) {
    const us = run({ host, criticality: 'tier1', multiRegion: 'multi', region: 'us-central1', memoryMode: 'sessions', dataResidency: true });
    assert.equal(/\beur[0-9]+\b/i.test(collectText(us)), false, `US ${host} leaked eur configs`);
    assert.match(us.pillars.memory.selectedOption.pros.join(' '), /nam5.*nam3/);

    const usEast4 = run({ host, criticality: 'tier1', multiRegion: 'multi', region: 'us-east4', memoryMode: 'sessions', dataResidency: true });
    assert.match(usEast4.pillars.memory.selectedOption.pros.join(' '), /nam7.*nam3/);

    const eu = run({ host, criticality: 'tier1', multiRegion: 'multi', region: 'europe-west4', memoryMode: 'sessions', dataResidency: true });
    assert.equal(/\bnam[0-9]+\b/i.test(collectText(eu)), false, `EU ${host} leaked nam configs`);
    assert.equal(/\beur[56]\b/i.test(collectText(eu)), false, `EU ${host} must never cite global eur5/eur6`);
    assert.match(eu.pillars.memory.selectedOption.pros.join(' '), /eur3.*eur3 \(or eur7\)/);
    assert.match(eu.pillars.memory.selectedOption.pros.join(' '), /Do not add the optional read-only replicas outside the EU\./);

    for (const nonCovered of ['europe-west3', 'europe-west2', 'us-west1', 'asia-southeast1']) {
      const nc = run({ host, criticality: 'tier1', multiRegion: 'multi', region: nonCovered, memoryMode: 'sessions', dataResidency: true });
      assert.equal(/\b(nam[0-9]+|eur[0-9]+)\b/i.test(collectText(nc)), false, `${nonCovered} ${host} leaked nam/eur configs`);
      assert.equal(/External Multi-Region State/i.test(nc.pillars.memory.selectedOption.name), false, `${nonCovered} ${host} option named Multi-Region`);
      const promo = nc.checks.find((c) => c.id === 'memory-auto-promoted-spanner');
      assert.ok(promo && !/multi-region/i.test(`${promo.title} ${promo.text}`), `${nonCovered} ${host} promotion note said multi-region`);
      assert.ok(nc.checks.some((c) => c.id === 'state-pair-outside-multiregion-config'), `${nonCovered} ${host} missing state-pair-outside-multiregion-config`);
      if (host === 'runtime') {
        assert.equal(/multi-region Firestore/i.test(nc.resilience.compensatingPattern ?? ''), false);
      }
    }
  }

  // R4R-2: autoAdjusted fires when engine overrides an explicit user input due to promotion or fallback.
  const memPromo = run({ host: 'cloudrun', criticality: 'tier1', memoryMode: 'sessions' });
  assert.equal(memPromo.pillars.memory.autoAdjusted?.inputKey, 'memoryMode');
  assert.equal(memPromo.pillars.memory.autoAdjusted?.kind, 'promoted');
  assert.equal(memPromo.pillars.memory.autoAdjusted?.checkId, 'memory-auto-promoted-spanner');
  const memManual = run({ host: 'cloudrun', criticality: 'tier1', memoryMode: 'sessions', ov_memory: 'opt3' });
  assert.equal(memManual.pillars.memory.autoAdjusted, undefined);

  const hcvFallback = run({ host: 'gke', encryption: 'ekm', secretsStack: 'hashicorp-vault' });
  assert.equal(hcvFallback.pillars.secrets.autoAdjusted?.inputKey, 'secretsStack');
  assert.equal(hcvFallback.pillars.secrets.autoAdjusted?.kind, 'fallback');

  const extProcFallback = run({ host: 'cloudrun', toolAccess: 'apigee-checks' });
  assert.equal(extProcFallback.pillars.gateway.autoAdjusted?.inputKey, 'toolAccess');
  assert.equal(extProcFallback.pillars.gateway.autoAdjusted?.kind, 'fallback');
});
