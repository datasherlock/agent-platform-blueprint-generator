// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_INPUTS, sanitize } from '../js/fields.js';
import { EXAMPLES, WHAT_IF_PRESETS, blankBadges, coupledDefaults, exampleInputs, matchingExample } from '../js/examples.js';

/**
 * @typedef {import('../js/types.js').Inputs} Inputs
 */

/** @returns {Inputs} */
function defaults() {
  return { ...DEFAULT_INPUTS };
}

/** @param {string} id */
function example(id) {
  const found = EXAMPLES.find((item) => item.id === id);
  assert.ok(found, id);
  return found;
}

test('five Customer Archetype Quick-Starts, each with a short name and plain summary', () => {
  assert.equal(EXAMPLES.length, 5);
  assert.deepEqual(
    EXAMPLES.map((item) => item.name),
    ['Tier-1 Regulated', 'Enterprise RAG + Memory', 'LangGraph + GKE + Vault', 'Hybrid / External + Apigee', 'Fast Prototype'],
  );
  assert.equal(new Set(EXAMPLES.map((item) => item.id)).size, 5);
  for (const item of EXAMPLES) {
    assert.ok(item.name.split(/\s+/).length <= 6, item.id);
    assert.ok(item.about.length > 20, item.id);
    for (const sentence of item.about.split(/(?<=[.!?])\s+/)) {
      assert.ok(sentence.split(/\s+/).length <= 25, `${item.id}: "${sentence}" is longer than 25 words`);
    }
    assert.ok(!item.about.includes('\u2014'), `${item.id}: no em-dash`);
    assert.ok(!/\b(must|requires?)\b/i.test(item.about), item.id);
  }
});

test('archetype values match SPEC-v3 §2.2 and preserve region, project, agent, and have', () => {
  const custom = sanitize({
    ...DEFAULT_INPUTS,
    region: 'europe-west1',
    project: 'acme-prod-1',
    agent: 'claims-bot',
    have: ['gatewayOut'],
  });

  const t1 = exampleInputs(example('tier1-regulated'), custom);
  assert.equal(t1.criticality, 'tier1');
  assert.equal(t1.host, 'cloudrun');
  assert.equal(t1.framework, 'langgraph');
  assert.equal(t1.modelMode, 'gemini-pt');
  assert.equal(t1.memoryMode, 'external-dr');
  assert.equal(t1.evalMode, 'online-offline');
  assert.equal(t1.sensitivity, 'regulated');
  assert.equal(t1.vpcsc, true);
  assert.equal(t1.encryption, 'ekm');
  assert.equal(t1.dataResidency, true);
  assert.equal(t1.actions, 'write');
  assert.equal(t1.untrusted, true);
  assert.equal(t1.mcpServers, 3);
  assert.equal(t1.allowPreview, false);
  assert.equal(t1.region, 'europe-west1');
  assert.equal(t1.project, 'acme-prod-1');
  assert.equal(t1.agent, 'claims-bot');
  assert.deepEqual(t1.have, ['gatewayOut']);

  const rag = exampleInputs(example('enterprise-rag'), custom);
  assert.equal(rag.criticality, 'tier2');
  assert.equal(rag.host, 'runtime');
  assert.equal(rag.framework, 'adk');
  assert.equal(rag.modelMode, 'gemini-payg');
  assert.equal(rag.memoryMode, 'memory-bank');
  assert.equal(rag.ragMode, 'vertex-ai-search');
  assert.equal(rag.evalMode, 'online-offline');
  assert.equal(rag.callers, 'ge');

  const gke = exampleInputs(example('langgraph-gke-vault'), custom);
  assert.equal(gke.host, 'gke');
  assert.equal(gke.modelMode, 'model-garden-3p');
  assert.equal(gke.secretsStack, 'hashicorp-vault');
  assert.equal(gke.idpStack, 'byo-idp');
  assert.equal(gke.siemStack, 'byo-siem');
  assert.equal(gke.creds, 'own');

  const hybrid = exampleInputs(example('hybrid-apigee'), custom);
  assert.equal(hybrid.criticality, 'tier1');
  assert.equal(hybrid.host, 'other');
  assert.equal(hybrid.framework, 'crewai');
  assert.equal(hybrid.modelMode, 'external-llm');
  assert.equal(hybrid.apis, 2);
  assert.equal(hybrid.creds, 'own');
  assert.equal(hybrid.allowPreview, false);
  assert.equal(hybrid.sensitivity, 'personal');

  const proto = exampleInputs(example('fast-prototype'), custom);
  assert.equal(proto.criticality, 'tier3');
  assert.equal(proto.memoryMode, 'stateless');
  assert.equal(proto.evalMode, 'manual');
  assert.equal(proto.mcpServers, 0);
  assert.equal(proto.sensitivity, 'public');
});

test('every archetype changes the default plan and validates cleanly', () => {
  for (const item of EXAMPLES) {
    const after = exampleInputs(item, defaults());
    assert.deepEqual(sanitize({ ...after }), after, item.id);
    assert.notDeepEqual(after, defaults(), `${item.name} should differ from defaults`);
  }
});

test('matchingExample finds each archetype after it is applied, and nothing for defaults or edits', () => {
  assert.equal(matchingExample(defaults()), null);
  for (const item of EXAMPLES) {
    const applied = exampleInputs(item, defaults());
    assert.equal(matchingExample(applied), item.id);
    assert.equal(matchingExample({ ...applied, mcpServers: applied.mcpServers + 1 }), null, item.id);
  }
});

test('archetype order independence: clicking one archetype after another clears previous archetype switches', () => {
  const own = sanitize({ ...DEFAULT_INPUTS, region: 'europe-west4', project: 'acme-prod-1', have: ['armor'] });
  for (const last of EXAMPLES) {
    const alone = exampleInputs(last, own);
    for (const first of EXAMPLES) {
      const chained = exampleInputs(last, exampleInputs(first, own));
      assert.deepEqual(chained, alone, `${first.id} -> ${last.id}`);
    }
  }
});

test('What-If presets are valid patches that change the default plan', () => {
  assert.ok(WHAT_IF_PRESETS.length >= 6);
  assert.equal(new Set(WHAT_IF_PRESETS.map((item) => item.id)).size, WHAT_IF_PRESETS.length);
  for (const item of WHAT_IF_PRESETS) {
    assert.ok(item.label.length > 0 && item.label.split(/\s+/).length <= 6, item.id);
    assert.ok(item.about.length > 15, item.id);
    assert.ok(!item.about.includes('\u2014'), item.id);
    for (const sentence of item.about.split(/(?<=[.!?])\s+/)) {
      assert.ok(sentence.split(/\s+/).length <= 25, `${item.id}: "${sentence}" > 25 words`);
    }
    const after = sanitize({ ...DEFAULT_INPUTS, ...item.patch });
    assert.notDeepEqual(after, defaults(), `${item.id} should change defaults`);
  }
});

test('coupledDefaults: Tier 1 and multi-region set external-dr across all hosts; Tier 3 clears compliance', () => {
  const base = defaults();
  // Tier 1 on Runtime sets allowPreview, evalMode, and memoryMode: external-dr.
  const t1Runtime = coupledDefaults(base, { ...base, criticality: 'tier1' }, new Set());
  assert.deepEqual(t1Runtime.patch, { allowPreview: false, evalMode: 'online-offline', memoryMode: 'external-dr' });
  assert.ok(t1Runtime.reason.length > 0);

  // R4R-2: Tier 1 on Cloud Run / GKE / outside GCP also couples memoryMode: external-dr (unless stateless or touched).
  for (const host of /** @type {const} */ (['cloudrun', 'gke', 'other'])) {
    const hBase = { ...base, host };
    const t1Host = coupledDefaults(hBase, { ...hBase, criticality: 'tier1' }, new Set());
    assert.deepEqual(t1Host.patch, { allowPreview: false, evalMode: 'online-offline', memoryMode: 'external-dr' });
  }

  // Direct multiRegion: 'multi' also couples memoryMode: external-dr across hosts (unless stateless or touched).
  const crBase = { ...base, host: /** @type {const} */ ('cloudrun') };
  const mrDirect = coupledDefaults(crBase, { ...crBase, multiRegion: 'multi' }, new Set());
  assert.deepEqual(mrDirect.patch, { memoryMode: 'external-dr' });
  const statelessMr = coupledDefaults({ ...crBase, memoryMode: 'stateless' }, { ...crBase, memoryMode: 'stateless', multiRegion: 'multi' }, new Set());
  assert.deepEqual(statelessMr.patch, {});

  // Respects userTouched keys.
  const t1Touched = coupledDefaults(
    base,
    { ...base, criticality: 'tier1' },
    new Set(['allowPreview', 'evalMode', 'memoryMode']),
  );
  assert.deepEqual(t1Touched.patch, {});

  // Tier 3 clears compliance/encryption/governance flags unless touched.
  const heavy = {
    ...base,
    vpcsc: true,
    hipaa: true,
    dataResidency: true,
    encryption: /** @type {const} */ ('cmek'),
    evalMode: /** @type {const} */ ('online-offline'),
    enableGovernance: true,
  };
  const t3 = coupledDefaults(heavy, { ...heavy, criticality: 'tier3' }, new Set(['hipaa']));
  assert.deepEqual(t3.patch, {
    vpcsc: false,
    dataResidency: false,
    encryption: 'google-managed',
    evalMode: 'manual',
    enableGovernance: false,
  });
});

test('coupledDefaults: regulated skips CMEK on multi-regional Agent Runtime, and dataResidency switches gemini-global to gemini-payg', () => {
  const crBase = { ...defaults(), host: /** @type {const} */ ('cloudrun') };
  const crReg = coupledDefaults(crBase, { ...crBase, sensitivity: 'regulated' }, new Set());
  assert.deepEqual(crReg.patch, { vpcsc: true, dataResidency: true, encryption: 'cmek' });

  // Multi-regional Agent Runtime (tier1 + host: runtime) must NEVER auto-set encryption: 'cmek'.
  const rtMulti = { ...defaults(), criticality: /** @type {const} */ ('tier1'), host: /** @type {const} */ ('runtime') };
  const rtReg = coupledDefaults(rtMulti, { ...rtMulti, sensitivity: 'regulated' }, new Set());
  assert.deepEqual(rtReg.patch, { vpcsc: true, dataResidency: true });
  assert.equal(rtReg.patch.encryption, undefined);

  // Direct dataResidency: true switches gemini-global -> gemini-payg when untouched.
  const globalBase = { ...defaults(), modelMode: /** @type {const} */ ('gemini-global') };
  const drCoupled = coupledDefaults(globalBase, { ...globalBase, dataResidency: true }, new Set());
  assert.deepEqual(drCoupled.patch, { modelMode: 'gemini-payg' });
  assert.ok(drCoupled.reason.includes('residency'));
});

test('blankBadges emits expected inline choice and field-level badges (SPEC-v3 §3.1)', () => {
  const tier1Badges = blankBadges({ ...defaults(), criticality: 'tier1' });
  assert.equal(tier1Badges.host?.cloudrun?.tone, 'accent');
  assert.equal(tier1Badges.host?.gke?.tone, 'accent');
  assert.equal(tier1Badges.host?.runtime?.tag, 'No published SLA');

  const geBadges = blankBadges({ ...defaults(), callers: 'ge' });
  assert.equal(geBadges.host?.runtime?.tag, 'Recommended');
  assert.equal(geBadges.framework?.adk?.tag, 'Recommended');

  const residencyBadges = blankBadges({ ...defaults(), dataResidency: true });
  assert.equal(residencyBadges.modelMode?.['gemini-global']?.tone, 'warn');
  assert.equal(residencyBadges.ragMode?.['rag-engine']?.tone, 'warn');

  const cmekTrap = blankBadges({
    ...defaults(),
    criticality: 'tier1',
    host: 'runtime',
    sensitivity: 'regulated',
  });
  assert.equal(cmekTrap.encryption?.['*']?.tone, 'warn');
  assert.ok(cmekTrap.encryption?.['*']?.tag.includes('CMEK'));

  const ekmHcv = blankBadges({ ...defaults(), encryption: 'ekm', secretsStack: 'hashicorp-vault' });
  assert.equal(ekmHcv.secretsStack?.['hashicorp-vault']?.tone, 'warn');

  const writeBadges = blankBadges({ ...defaults(), actions: 'write' });
  assert.ok(writeBadges.actions?.['*']?.tag.includes('HITL'));
});
