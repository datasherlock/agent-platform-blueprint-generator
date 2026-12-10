// @ts-check
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { DEFAULT_INPUTS, OVERRIDE_PILLARS, PILLAR_IDS, REGIONS } from '../js/fields.js';
import { evaluate } from '../js/model.js';
import { STEP_IDS, TERRAFORM } from '../js/steps.js';
import { buildExports, placeholdersIn, terraformCoverage, HEREDOC_END } from '../js/export.js';
import { sentenceText } from '../js/summary.js';
import { CHECKED_ON } from '../js/sources.js';
import { COMPONENT_INFO } from '../js/names.js';

/**
 * @typedef {import('../js/types.js').Inputs} Inputs
 * @typedef {import('../js/types.js').Export} Export
 */

const URL = 'https://example.test/planner/#h=runtime';

/**
 * @param {Partial<Inputs>} [patch]
 * @param {boolean} [skipDone]
 */
function exportsFor(patch = {}, skipDone = true) {
  const evaluation = evaluate({ ...DEFAULT_INPUTS, ...patch });
  const exports = buildExports(evaluation, { skipDone, url: URL });
  /** @param {Export['id']} id */
  const get = (id) => {
    const found = exports.find((item) => item.id === id);
    assert.ok(found, `export ${id}`);
    return found;
  };
  return { evaluation, exports, script: get('script'), deploy: get('deploy'), checklist: get('checklist'), brief: get('brief') };
}

/** @type {Partial<Inputs>} */
const EVERYTHING = {
  criticality: 'tier2',
  sensitivity: 'regulated',
  untrusted: true,
  actions: 'write',
  enableGovernance: true,
  creds: 'own',
  modelMode: 'external-llm',
  memoryMode: 'memory-bank',
  evalMode: 'online-offline',
  sandbox: true,
  otherAgents: 1,
  apis: 2,
  privateDest: true,
  encryption: 'cmek',
};

/** The "Customer-facing agent" preset, with action rules enabled. @type {Partial<Inputs>} */
const CUSTOMER = {
  criticality: 'tier2',
  callers: 'app',
  mcpServers: 3,
  otherAgents: 0,
  apis: 1,
  googleData: true,
  creds: 'user',
  privateDest: false,
  sensitivity: 'personal',
  actions: 'write',
  untrusted: true,
  enableGovernance: true,
};

/** @returns {Partial<Inputs>[]} */
function sweep() {
  /** @type {Partial<Inputs>[]} */
  const out = [
    {},
    EVERYTHING,
    CUSTOMER,
    { ...EVERYTHING, callers: 'ge' },
    { ...EVERYTHING, creds: 'user' },
    { creds: 'user' },
    { modelMode: 'gemini-pt' },
    { modelMode: 'model-garden-3p' },
    { memoryMode: 'external-dr', encryption: 'ekm' },
    { host: 'runtime', criticality: 'tier1', memoryMode: 'sessions' },
    { ragMode: 'vertex-ai-search' },
    { ragMode: 'rag-engine', allowPreview: true },
    { ragMode: 'google-search' },
    { ragMode: 'byo-vector' },
    { ragMode: 'byo-vector-external' },
    { evalStack: 'byo-oss-eval' },
    { evalStack: 'hybrid-eval', ragMode: 'byo-vector-external', evalMode: 'online-offline' },
    { secretsStack: 'hashicorp-vault', idpStack: 'byo-idp', siemStack: 'byo-siem' },
    { sandbox: true, privateDest: true, memoryMode: 'memory-bank' },
  ];
  for (const host of /** @type {const} */ (['runtime', 'cloudrun', 'gke', 'other'])) {
    for (const framework of /** @type {const} */ (['adk', 'langgraph', 'langchain', 'crewai', 'llamaindex', 'ag2', 'custom'])) {
      out.push({ host, framework });
      out.push({ ...EVERYTHING, host, framework });
      out.push({ host, framework, criticality: 'tier3', mcpServers: 0, googleData: false, memoryMode: 'stateless', evalMode: 'manual' });
      out.push({ ...EVERYTHING, host, framework, criticality: 'tier1', callers: 'ge', have: ['gatewayIn', 'gatewayOut', 'armor', 'governance'] });
    }
  }
  for (const pillar of OVERRIDE_PILLARS) {
    for (const choice of /** @type {const} */ (['opt1', 'opt2', 'opt3', 'defer'])) {
      out.push({ [`ov_${pillar}`]: choice });
      out.push({ ...EVERYTHING, [`ov_${pillar}`]: choice });
    }
  }
  out.push({ host: 'cloudrun', ov_gateway: 'opt3', allowPreview: true });
  out.push({ host: 'gke', ov_gateway: 'opt3', allowPreview: true });
  for (const region of REGIONS) out.push({ ...EVERYTHING, region });
  return out;
}

const hasBash = spawnSync('bash', ['--version']).status === 0;
const hasPython = spawnSync('python3', ['--version']).status === 0;

const scratch = mkdtempSync(join(tmpdir(), 'acpp-export-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

/**
 * Syntax check only: `bash -n` reads the file and runs nothing.
 * @param {string} script
 */
function bashSyntax(script) {
  const file = join(scratch, 'setup.sh');
  writeFileSync(file, script);
  const result = spawnSync('bash', ['-n', file], { encoding: 'utf8' });
  return { ok: result.status === 0, message: result.stderr };
}

/** @param {string} script */
function stepTitles(script) {
  return [...script.matchAll(/^# Step (\d+) of (\d+): (.*)$/gm)].map((match) => ({ n: Number(match[1]), of: Number(match[2]), title: match[3] ?? '' }));
}

test('four exports: Script, Deploy snippet, Checklist, Architecture Brief', () => {
  const { exports } = exportsFor();
  assert.deepEqual(exports.map((item) => [item.id, item.label, item.language]), [
    ['script', 'Script', 'bash'],
    ['deploy', 'Deploy snippet', 'python'],
    ['checklist', 'Checklist', 'markdown'],
    ['brief', 'Architecture Brief', 'markdown'],
  ]);
});

test('the default script has the default steps in order, and its header', () => {
  const { script, evaluation } = exportsFor();
  const titles = stepTitles(script.code);
  assert.equal(titles.length, evaluation.steps.length);
  assert.deepEqual(titles.map((item) => item.title), evaluation.steps.map((step) => step.title));
  assert.deepEqual(titles.map((item) => item.n), evaluation.steps.map((_, i) => i + 1));
  assert.ok(titles.every((item) => item.of === evaluation.steps.length));
  const head = script.code.split('\n\n')[0] ?? '';
  assert.ok(head.includes('# Gemini Agent Blueprints: setup script'));
  assert.ok(head.includes(`# Checked against Google Cloud documentation on ${CHECKED_ON}.`));
  assert.ok(head.includes(`# Plan: ${URL}`));
  assert.ok(head.includes('# Read every line before you run it. Replace every <PLACEHOLDER>.'));
  assert.ok(head.includes('# Placeholders to replace:'));
  assert.ok(head.includes('#   <ORGANIZATION_ID>'));
  for (const step of evaluation.steps) assert.ok(script.code.includes(`# Why: ${step.why}`), step.id);
  assert.match(script.code, /^# Source: https:\/\//m);
});

test('the script has every step that is not done, in order; done steps are left out and named', () => {
  for (const patch of sweep()) {
    const { script, evaluation } = exportsFor(patch, true);
    const expected = evaluation.steps.filter((step) => !step.done).map((step) => step.title);
    assert.deepEqual(stepTitles(script.code).map((item) => item.title), expected, JSON.stringify(patch));
    for (const step of evaluation.steps.filter((item) => item.done)) {
      assert.ok(script.code.includes(`#   ${step.title}`), `left-out step is named: ${step.id}`);
    }
    const all = exportsFor(patch, false);
    assert.deepEqual(
      stepTitles(all.script.code).map((item) => item.title),
      all.evaluation.steps.map((step) => (step.done ? `${step.title} (already set up)` : step.title)),
    );
  }
});

test('problems and warnings are `# WARNING:` lines', () => {
  let seen = 0;
  for (const patch of sweep()) {
    const { script, evaluation } = exportsFor(patch);
    const wanted = evaluation.checks.filter((check) => check.level !== 'info');
    const lines = script.code.split('\n').filter((line) => line.startsWith('# WARNING: '));
    assert.equal(lines.length, wanted.length, JSON.stringify(patch));
    for (const check of wanted) {
      assert.ok(lines.some((line) => line.includes(check.title.replace(/[.:]$/, ''))), `warning for ${check.id}`);
      seen += 1;
    }
  }
  assert.ok(seen > 0, 'the sweep reaches plans with warnings');
});

test('the placeholder list at the top equals the placeholders in the body', () => {
  for (const patch of sweep()) {
    const { script } = exportsFor(patch);
    const cut = script.code.indexOf('\n\nPROJECT=');
    assert.ok(cut > 0);
    const head = script.code.slice(0, cut);
    const body = script.code.slice(cut);
    const listed = [...head.matchAll(/^#   <([A-Z0-9_]+)>$/gm)].map((match) => match[1]);
    assert.deepEqual(listed, placeholdersIn(body), JSON.stringify(patch));
    if (listed.length === 0) assert.ok(head.includes('# Placeholders to replace: none.'));
  }
});

test('project, region and agent are substituted', () => {
  const { script, deploy, checklist, brief } = exportsFor({ project: 'acme-prod-1', region: 'europe-west1', agent: 'helper' });
  assert.ok(script.code.includes('PROJECT="acme-prod-1"\nREGION="europe-west1"\nAGENT="helper"\n'));
  assert.ok(script.code.includes('--project=${PROJECT}'));
  assert.ok(script.code.includes('name: ${AGENT}-egress'));
  assert.ok(!/PROJECT_ID|AGENT_GATEWAY_NAME|--location=LOCATION/.test(script.code));
  assert.ok(deploy.code.includes('agentplatform.Client(project="acme-prod-1", location="europe-west1")'));
  assert.ok(deploy.code.includes('"projects/acme-prod-1/locations/europe-west1/agentGateways/helper-egress"'));
  assert.ok(checklist.code.includes(URL));
  assert.ok(brief.code.includes(URL));
});

test('no `undefined`, `NaN`, or em-dash in any output across the sweep', () => {
  for (const patch of sweep()) {
    for (const skipDone of [true, false]) {
      for (const item of exportsFor(patch, skipDone).exports) {
        assert.ok(item.code.length > 0);
        assert.ok(!/undefined|\[object |NaN|—/.test(item.code), `${item.id} ${JSON.stringify(patch)}`);
      }
    }
  }
});

test('every here-document is closed', () => {
  for (const patch of sweep()) {
    const { script } = exportsFor(patch, false);
    const lines = script.code.split('\n');
    let open = 0;
    let inside = false;
    for (const line of lines) {
      if (!inside && /<<\s*EOF$/.test(line)) {
        assert.match(line, /^cat > [A-Za-z0-9._-]+ <<EOF$/);
        inside = true;
        open += 1;
      } else if (inside && line === HEREDOC_END) {
        inside = false;
      }
    }
    assert.ok(!inside, 'the last here-document is closed');
    assert.equal(lines.filter((line) => line === HEREDOC_END).length, open);
  }
});

test('bash -n accepts the script for every plan in the sweep', { skip: hasBash ? false : 'bash is not on the path' }, () => {
  for (const patch of sweep()) {
    for (const skipDone of [true, false]) {
      const { script } = exportsFor(patch, skipDone);
      const result = bashSyntax(script.code);
      assert.ok(result.ok, `${JSON.stringify(patch)}\n${result.message}`);
    }
  }
  assert.ok(!bashSyntax('if then fi <').ok, 'the checker rejects a broken script');
});

test('the access-policy step of the script contains the platform-host rule', () => {
  for (const patch of [{}, CUSTOMER, EVERYTHING]) {
    const { script } = exportsFor(patch);
    const start = script.code.indexOf('cat > agent-access-policy.json <<EOF');
    assert.ok(start > 0);
    const file = script.code.slice(start, script.code.indexOf('\nEOF\n', start));
    assert.ok(file.includes("(destination.is_registered == false) && (destination.unregistered.host in ['agentregistry.googleapis.com',"));
    assert.ok(file.includes("'aiplatform.${REGION}.rep.googleapis.com'])"));
    assert.ok(file.includes('"iap.googleapis.com/resources.egressViaIAP"'));
  }
});

test('watch-only first, enforce last', () => {
  for (const patch of [{}, CUSTOMER]) {
    const { script } = exportsFor(patch);
    const watch = script.code.indexOf('iamEnforcementMode: "DRY_RUN"');
    const verify = script.code.indexOf(': Check that it works');
    const enforce = script.code.indexOf(': Switch the egress gateway from watch-only to enforcing');
    assert.ok(watch > 0 && watch < verify && verify < enforce);
    assert.ok(!script.code.slice(enforce).includes('DRY_RUN'));
    assert.equal(stepTitles(script.code).at(-1)?.title, 'Switch the egress gateway from watch-only to enforcing');
  }
});

test('Python steps in the script are comments; the deploy snippet holds the call', () => {
  const { script, deploy } = exportsFor();
  assert.ok(script.code.includes('# This part is Python. Copy it from the "Deploy snippet" tab and run it there.'));
  assert.ok(!script.code.split('\n').some((line) => !line.startsWith('#') && line.includes('client.runtimes.create(')));
  assert.ok(deploy.code.includes('remote_agent = client.runtimes.create('));
  assert.ok(deploy.code.includes('"identity_type": types.IdentityType.AGENT_IDENTITY,'));
  assert.ok(deploy.code.includes('"agent_to_anywhere_config"'));
  assert.ok(deploy.code.includes('"GOOGLE_CLOUD_AGENT_ENGINE_ENABLE_TELEMETRY": "true",'));
  assert.ok(deploy.code.includes('client_to_agent_config'));
  const jobsOnly = exportsFor({ callers: 'jobs' }).deploy.code;
  assert.ok(jobsOnly.includes('"agent_to_anywhere_config"') && !jobsOnly.includes('client_to_agent_config'));
  const trying = exportsFor({ criticality: 'tier3', mcpServers: 0, ov_identity: 'defer', ov_eval: 'defer' }).deploy.code;
  assert.ok(!trying.includes('identity_type') && !trying.includes('agent_gateway_config') && !trying.includes('env_vars'));
  const langchain = exportsFor({ framework: 'langchain' });
  assert.ok(langchain.deploy.code.includes('enable_tracing=True'));
  assert.ok(langchain.script.code.includes("# This part is Python, in the agent's own code:"));
});

test('the deploy snippet is valid Python on Agent Runtime', { skip: hasPython ? false : 'python3 is not on the path' }, () => {
  for (const patch of sweep()) {
    const { deploy, evaluation } = exportsFor(patch);
    if (evaluation.inputs.host !== 'runtime') {
      assert.equal(deploy.language, 'bash');
      continue;
    }
    assert.equal(deploy.language, 'python');
    const result = spawnSync('python3', ['-c', 'import ast, sys; ast.parse(sys.stdin.read())'], { input: deploy.code, encoding: 'utf8' });
    assert.equal(result.status, 0, `${JSON.stringify(patch)}\n${result.stderr}\n${deploy.code}`);
  }
});

test('other hosts: the deploy snippet is the documented flag, command, or link', () => {
  const run = exportsFor({ host: 'cloudrun', criticality: 'tier1' });
  assert.ok(run.deploy.code.includes('gcloud run deploy'));
  assert.ok(run.script.code.includes('This tool gives full commands for Agent Runtime only.'));
  const gke = exportsFor({ host: 'gke' });
  assert.ok(/iam\.gke\.io\/spiffe-identity-type: agent-identity/.test(gke.deploy.code) || /follow the set-up page/.test(gke.deploy.code));
  for (const host of /** @type {const} */ (['cloudrun', 'gke', 'other'])) {
    const { deploy } = exportsFor({ ...EVERYTHING, host });
    assert.ok(!deploy.code.includes('client.runtimes.create('), host);
  }
});

test('the checklist: sentence, 10 pillars, zero "optional", steps as task boxes, Terraform names, warnings, link', () => {
  const { checklist, evaluation } = exportsFor();
  const text = checklist.code;
  assert.ok(text.includes(sentenceText(evaluation.inputs)));
  assert.ok(text.includes('## Architectural Pillars:'));
  const pillarsSection = text.split('## Steps')[0] ?? '';
  assert.ok(!/: optional\b/i.test(pillarsSection), 'no "optional" verdict in pillar summary');
  assert.equal((pillarsSection.match(/^- \*\*.+\*\*: (Recommended: |Defer )/gm) ?? []).length, 10);
  const boxes = text.match(/^\d+\. \[ \] \*\*.+\*\*/gm) ?? [];
  assert.equal(boxes.length, evaluation.steps.length);
  assert.ok(text.includes('1. [ ] **Switch on the services** (once for the project)'));
  assert.ok(text.includes('   Source: <https://docs.cloud.google.com/'));
  assert.ok(text.includes('   Terraform: `google_network_services_agent_gateway`, `google_network_services_authz_extension`, `google_network_security_authz_policy`'));
  assert.ok(text.includes('   Terraform: `google_vertex_ai_reasoning_engine`'));
  assert.ok(text.includes('## Warnings'));
  assert.ok(text.includes(`Plan: <${URL}>`));
  const warned = exportsFor({ ...EVERYTHING, ov_identity: 'defer' });
  const wanted = warned.evaluation.checks.filter((check) => check.level !== 'info');
  assert.ok(wanted.length > 0);
  for (const check of wanted) assert.ok(warned.checklist.code.includes(`**${check.title.replace(/[.:]$/, '')}**`));
  const done = exportsFor({ ...EVERYTHING, have: ['gatewayOut'] });
  assert.ok(done.checklist.code.includes('- [x] Create the egress gateway, watch-only'));
  const kept = exportsFor({ ...EVERYTHING, have: ['gatewayOut'] }, false);
  assert.match(kept.checklist.code, /\d+\. \[x\] \*\*Create the egress gateway, watch-only\*\* \(once for the project, already set up\)/);
});

test('the Architecture Brief: executive summary, 10 pillars, clickable citations, compensating HA/DR, Enterprise Operating Model, References', () => {
  const patches = [
    {},
    { host: 'runtime', criticality: 'tier1', ragMode: 'rag-engine', allowPreview: true },
    { host: 'cloudrun', criticality: 'tier1', framework: 'langgraph', encryption: 'ekm', memoryMode: 'external-dr', ragMode: 'byo-vector' },
    { host: 'gke', criticality: 'tier2', framework: 'langgraph', ragMode: 'byo-vector-external', evalStack: 'hybrid-eval', evalMode: 'online-offline' },
    { host: 'other', creds: 'own', actions: 'write', callers: 'jobs', secretsStack: 'hashicorp-vault', idpStack: 'byo-idp', siemStack: 'byo-siem', ragMode: 'vertex-ai-search', evalStack: 'byo-oss-eval' },
  ];
  for (const patch of patches) {
    const { brief, evaluation } = exportsFor(patch);
    const text = brief.code;
    assert.ok(text.includes('# Gemini Agent Blueprints: Architecture Brief'));
    assert.ok(text.includes('## Executive Summary'));
    assert.ok(text.includes('Model, Memory & Eval'));
    assert.ok(text.includes('Search & RAG Grounding'));
    assert.ok(text.includes('Encryption & BYO Stack'));
    assert.ok(text.includes('## Blueprint RPO/RTO vs Verified Google Cloud SLAs'));
    assert.ok(text.includes(evaluation.resilience.haLabel));
    assert.ok(text.includes(evaluation.resilience.rpoTarget));
    assert.ok(text.includes(evaluation.resilience.rtoTarget));
    assert.ok(text.includes(evaluation.resilience.blueprintNote));
    assert.ok(text.includes(evaluation.resilience.verifiedSla));
    assert.equal(text.includes('## Compensating HA/DR Pattern'), evaluation.resilience.haMode === 'customer-engineered');
    assert.ok(text.includes('## Architectural Pillars (10 Pillars and Ranked Alternatives)'));
    assert.ok(text.includes('### Why / When / When Not by Pillar'));
    for (const pillar of PILLAR_IDS) {
      const rec = evaluation.pillars[pillar];
      assert.ok(text.includes(rec.title), pillar);
      assert.ok(text.includes(rec.selectedOption.name), pillar);
      assert.ok(text.includes(rec.guide.provides), pillar);
      assert.ok(text.includes(rec.guide.whenToUse), pillar);
      assert.ok(text.includes(rec.guide.whenNotToUse), pillar);
    }
    assert.ok(text.includes('## Enterprise Readiness & Operating Model'));
    for (const heading of [
      '### 1. Landing Zone & Multi-Project Isolation',
      '### 2. State, Data Governance, Encryption, Sandboxes & Compliance',
      '### 3. FinOps & Token Governance',
      '### 4. SDLC, CI/CD & IaC Coverage',
      '### 5. Operational Resilience, HITL & Incident Response',
      '### 6. Portability, BYO IdP & Multi-Cloud SIEM Governance',
    ]) {
      assert.ok(text.includes(heading), heading);
    }
    assert.ok(text.includes('Identity & 3P Authentication Paths (Federated Secretless vs Brokered)'));
    if (evaluation.inputs.host === 'runtime') {
      assert.ok(text.includes('Federated (SPIFFE / OIDC, secretless)'));
    }
    if (evaluation.plan.decisions.auth.included) {
      assert.ok(text.includes('Brokered (Non-SPIFFE / Static Key / OAuth 2LO-3LO via Auth Manager'));
    }
    if (evaluation.inputs.host === 'cloudrun' || evaluation.inputs.mcpServers > 0) {
      assert.ok(text.includes('Cloud Run MCP Server Auth'));
    }
    if (evaluation.inputs.googleData || evaluation.inputs.ragMode !== 'none' || evaluation.inputs.mcpServers > 0 || evaluation.inputs.apis > 0) {
      assert.ok(text.includes('Grounding & Data Access Pattern'));
    }
    assert.ok(text.includes('Agents CLI & Agent Garden'));
    assert.ok(text.includes('agents-cli deploy --agent-identity'));
    if (evaluation.inputs.ragMode === 'vertex-ai-search') assert.ok(text.includes('Agent Search'));
    if (evaluation.inputs.ragMode === 'byo-vector-external') assert.ok(text.includes('External Vector DB'));
    assert.ok(text.includes('Evaluation Frameworks'));
    if (evaluation.pillars.guardrails.verdict !== 'defer') {
      assert.ok(text.includes('Direct Model Armor') || text.includes('sanitizeUserPrompt'));
    }
    assert.ok(text.includes('## Active Checks'));
    assert.ok(text.includes('## Setup Steps'));
    assert.ok(text.includes('## References'));
    assert.match(text, /\[[^\]]+\]\(https:\/\/[^)]+\)/, 'brief renders clickable markdown doc citations');
    assert.ok(
      !/`(?:rt|gw|arm|uap|id|gov|reg|am|obs|eval|ha|alt|ses|mem|sb|tok|sch|gwh|mcp|dry|mod|kms|byo|rag|c)-[a-z0-9-]+`/.test(text),
      'brief does not expose raw internal fact or convention IDs',
    );
    assert.ok(text.includes(`Plan: <${URL}>`));
    assert.ok(!/—/.test(text), 'no em-dash in brief');
  }

  // #217 #4: Brief Selected State & Persistence follows pillars.memory.selectedOption when multi-region Runtime promotes External DR.
  const promotedBrief = exportsFor({ host: 'runtime', criticality: 'tier1', memoryMode: 'sessions' }).brief.code;
  assert.ok(promotedBrief.includes('Selected State & Persistence (External Multi-Region State (Cloud Spanner / Firestore))'));
  assert.ok(promotedBrief.includes('Customer-engineered multi-region state uses Cloud Spanner'));
});

test('v3.6.1 Brief & Steps parity: paired single-region EKM not blocked, consistent Section 2 Secrets/Memory, per-region enforce scope, and Blocked (Conflict) on real conflicts', () => {
  // Case A: Customer-engineered paired single-region Runtime + Tier 1 + EKM is available (never falsely blocked).
  const { brief, evaluation } = exportsFor({
    host: 'runtime',
    criticality: 'tier1',
    encryption: 'ekm',
    memoryMode: 'memory-bank',
    vpcsc: true,
    dataResidency: true,
  });
  const text = brief.code;
  assert.equal(evaluation.pillars.resilience.selectedOption.available, true);
  assert.ok(text.includes('| Resilience, HA and DR | Recommended:'));

  // Finding #2: Executive Summary & Section 2 Secrets/Vault and Memory/State use resolved pillar choices (zero GCP Native contradiction).
  assert.ok(text.includes('Secret Manager Regional + Cloud KMS / EKM'));
  assert.ok(!text.includes('Encryption, KMS & Credentials Vault (Cloud EKM (External Key Manager); GCP Native'));
  assert.ok(text.includes('External Multi-Region State (Cloud Spanner / Firestore) (auto-promoted from requested Sessions + Memory Bank)'));
  assert.ok(text.includes('| Memory and State | Recommended: External Multi-Region State (Cloud Spanner / Firestore) |'));

  // Finding #3 + #499: multi-region regional steps (including enforce, and register under dataResidency) repeat per region,
  // while non-residency global/shared Agent Registry (register) stays "once for the project".
  const enforceLine = text.split('\n').find((line) => line.includes('**Enforce egress gateways')) ?? '';
  assert.ok(enforceLine.includes('per region ('), `expected per-region scope on enforce, got: ${enforceLine}`);
  assert.ok(!enforceLine.includes('once for the project'));
  const registerLine = text.split('\n').find((line) => line.includes('**Register 2 destinations')) ?? '';
  assert.ok(registerLine.includes('per region ('), `expected per-region scope on register under dataResidency, got: ${registerLine}`);
  const sharedRegister = exportsFor({
    host: 'runtime',
    criticality: 'tier1',
    dataResidency: false,
    creds: 'none',
    mcpServers: 0,
    otherAgents: 1,
  }).brief.code;
  const sharedRegisterLine = sharedRegister.split('\n').find((line) => line.includes('**Register 1 destination')) ?? '';
  assert.ok(sharedRegisterLine.includes('once for the project'), `expected project scope on shared register, got: ${sharedRegisterLine}`);

  // Finding #4: memory-sessions step why reflects External Multi-Region State, not stale Sessions/Memory Bank text.
  const memStep = evaluation.steps.find((step) => step.id === 'memory-sessions');
  assert.ok(memStep && !memStep.why.includes('Sessions and long-term Memory Bank'), memStep?.why);

  // Contradiction #7: Section 4 SDLC table lists real hashicorp/google Terraform resources and zero "None in reviewed GEAP docs".
  const sec4 = (text.split('### 4. SDLC, CI/CD & IaC Coverage')[1] ?? '').split('### 5.')[0] ?? '';
  assert.ok(!sec4.includes('None in reviewed GEAP docs'), 'zero blank "None in reviewed GEAP docs" in Section 4');
  assert.ok(sec4.includes('`google_project_service`'));
  assert.ok(sec4.includes('`google_project_iam_member`'));
  assert.ok(sec4.includes('`google_kms_ekm_connection`'));
  assert.ok(sec4.includes('`google_spanner_instance`'));
  assert.ok(sec4.includes('gcloud / REST API (no GEAP-specific Terraform resource in reviewed docs)'));

  // Contradictions #5 & #6: vpcsc-perimeter runs strictly before deploy, and multiregion-failover is present.
  const vpcIdx = evaluation.steps.findIndex((step) => step.id === 'vpcsc-perimeter');
  const depIdx = evaluation.steps.findIndex((step) => step.id === 'deploy');
  assert.ok(vpcIdx >= 0 && depIdx >= 0 && vpcIdx < depIdx, 'vpcsc-perimeter runs strictly before deploy');
  assert.ok(evaluation.steps.some((step) => step.id === 'multiregion-failover'), 'multiregion-failover step emitted');

  // Case B: Actual blocked pillar (gemini-global + dataResidency) renders Blocked (Conflict) & Active Blockers, never Recommended.
  const blocked = exportsFor({
    modelMode: 'gemini-global',
    dataResidency: true,
  });
  assert.equal(blocked.evaluation.pillars.model.selectedOption.available, false);
  assert.ok(blocked.brief.code.includes('**Active Blockers**'));
  assert.ok(blocked.brief.code.includes('| Model Availability and Routing | Blocked (Conflict):'));
  assert.ok(!blocked.brief.code.includes('| Model Availability and Routing | Recommended:'));
  assert.ok(blocked.checklist.code.includes('**Model Availability and Routing**: Blocked (Conflict):'));
  assert.ok(blocked.brief.code.includes('blocked (conflict)'));
});

test('v3.6.3 Brief & Scope polish: dual-region agent scope labels and accurate Section 4 Terraform coverage', () => {
  // #325 #7 + #499: Dual-region repeating agent-scoped steps report "for this agent, per region (...)", never bare "(for this agent)".
  // Round 2: sandbox-env repeats per region when vpcsc/dataResidency/CMEK pins it regionally; without those it is shared multi-region.
  const multi = exportsFor({
    host: 'runtime',
    criticality: 'tier1',
    sandbox: true,
    vpcsc: true,
    creds: 'own',
    enableGovernance: true,
    actions: 'write',
  });
  for (const text of [multi.brief.code, multi.checklist.code]) {
    const deployLine = text.split('\n').find((line) => line.includes('**Create the agent') && line.includes('repeat in both')) ?? '';
    assert.ok(deployLine.includes('for this agent, per region (us-central1 and us-east1)'), deployLine);
    const sandboxLine = text.split('\n').find((line) => line.includes('**Configure Agent Sandbox') && line.includes('repeat in both')) ?? '';
    assert.ok(sandboxLine.includes('for this agent, per region (us-central1 and us-east1)'), sandboxLine);
  }
  const sharedSandbox = exportsFor({
    host: 'runtime',
    criticality: 'tier1',
    sandbox: true,
    vpcsc: false,
    dataResidency: false,
  });
  assert.ok(sharedSandbox.brief.code.includes('**Configure shared multi-region Agent Sandbox**'), sharedSandbox.brief.code);

  // #325 #8a: multiregion-failover omits Spanner when stateless and includes Apigee when Apigee gateway is selected.
  const statelessApigee = exportsFor({
    host: 'other',
    criticality: 'tier1',
    memoryMode: 'stateless',
    ov_gateway: 'opt1',
  });
  assert.equal(statelessApigee.evaluation.pillars.gateway.selectedOption.id, 'gw-apigee-standalone');
  const sec4Apigee = (statelessApigee.brief.code.split('### 4. SDLC, CI/CD & IaC Coverage')[1] ?? '').split('### 5.')[0] ?? '';
  const mrApigeeRow = sec4Apigee.split('\n').find((line) => line.includes('failover')) ?? '';
  assert.ok(mrApigeeRow.includes('`google_apigee_instance`'), mrApigeeRow);
  assert.ok(!mrApigeeRow.includes('`google_spanner_instance`'), mrApigeeRow);
  assert.ok(!mrApigeeRow.includes('`google_compute_global_forwarding_rule`'), mrApigeeRow);

  // #325 #8b: network step lists VPC Terraform resources when governance alone triggers VPC (privateDest/vpcsc/sandbox false).
  const govOnly = exportsFor({
    host: 'runtime',
    enableGovernance: true,
    actions: 'write',
    privateDest: false,
    vpcsc: false,
    sandbox: false,
  });
  assert.equal(govOnly.evaluation.plan.decisions.governance.included, true);
  const sec4Gov = (govOnly.brief.code.split('### 4. SDLC, CI/CD & IaC Coverage')[1] ?? '').split('### 5.')[0] ?? '';
  const networkRow = sec4Gov.split('\n').find((line) => line.includes('network link')) ?? '';
  assert.ok(networkRow.includes('`google_compute_network`'), networkRow);
});

test('v3.9 accuracy & feedback: empty project/agent placeholders, no double Defer prefix, host-accurate AuthN/AuthZ, EKM/GE SLA caveats, online monitor off-path, trimmed prototype brief', () => {
  // 1. Empty project/agent defaults fall back to neutral placeholders in Setup Script.
  const emptyNames = exportsFor({ project: '', agent: '' });
  assert.ok(emptyNames.script.code.includes('PROJECT="your-project-id"'));
  assert.ok(emptyNames.script.code.includes('AGENT="your-agent-name"'));

  // 2. Zero "Defer until Defer" double prefix in Brief & Checklist, and trimmed prototype Operating Model.
  const fast = exportsFor({ criticality: 'tier3', memoryMode: 'stateless', evalMode: 'manual', mcpServers: 0, sensitivity: 'public' });
  assert.ok(!fast.brief.code.includes('Defer until Defer'), 'no double Defer prefix in Brief');
  assert.ok(!fast.checklist.code.includes('Defer until Defer'), 'no double Defer prefix in Checklist');
  const fastOpModel = (fast.brief.code.split('## Enterprise Readiness & Operating Model')[1] ?? '').split('## Active Checks')[0] ?? '';
  assert.ok(fastOpModel.length < 18000, `Fast Prototype Operating Model should omit irrelevant boilerplate, got ${fastOpModel.length}`);
  assert.ok(!fastOpModel.includes('Agent Engine Sandboxes'));
  assert.ok(!fastOpModel.includes('Cloud External Key Manager (EKM)'));
  assert.ok(!fastOpModel.includes('Splunk HEC'));

  // 3. Cloud Run Tier-1 uses Dedicated Service Account (never "Default project service account"), emits serviceAccount: (not principal://), and never claims Auth Manager active.
  const cloudRunTier1 = exportsFor({
    host: 'cloudrun',
    criticality: 'tier1',
    framework: 'langgraph',
    creds: 'own',
    encryption: 'ekm',
    ragMode: 'rag-engine',
    authzModel: 'user-obo',
  });
  const crText = cloudRunTier1.brief.code;
  assert.ok(!crText.includes('Default project service account'), 'Cloud Run dedicated SA matched');
  assert.ok(crText.includes('Dedicated Cloud Run / GCP Service Account'));
  assert.ok(!crText.includes('Auth Manager (active on this path)') && !crText.includes('Auth Manager — active on this path'));
  assert.ok(!crText.includes('enable Agent Search data-source ACLs'), 'no Agent Search ACL instructions on RAG Engine');
  const sec2Cr = (crText.split('### 2. State, Data Governance')[1] ?? '').split('### 3.')[0] ?? '';
  assert.ok(!sec2Cr.includes('`principal://`'), 'Hop 6 must not emit SPIFFE principal:// on Cloud Run');
  assert.ok(!sec2Cr.includes('auth-with-3lo-v2'), 'Hop 4 off Runtime must not cite Auth Manager 3LO vault');
  assert.ok(sec2Cr.includes('FAILED_PRECONDITION'), 'EKM SLA caveat and failure mode included');

  // 4. Multi-region Runtime + Gemini Enterprise includes StreamAssist Runtime exclusion and online trace monitor off-path notes.
  const geMr = exportsFor({ host: 'runtime', criticality: 'tier1', callers: 'ge', memoryMode: 'sessions', evalMode: 'online-offline' });
  assert.ok(geMr.brief.code.includes('excludes StreamAssist requests originating from externally integrated agents interfacing via Agent Runtime'));
  assert.ok(geMr.brief.code.includes('asynchronously off the live request path'));
  assert.ok(geMr.brief.code.includes('aiplatform.googleapis.com/online_evaluator/scores'));
  assert.ok(geMr.brief.code.includes('allowlist registered MCP/A2A targets plus every Google API host the agent calls; confirm in watch-only mode'));
  assert.ok(geMr.brief.code.includes('Cloud Run service health'));
  assert.ok(geMr.brief.code.includes('Global ALB outlier detection'));
  assert.ok(geMr.brief.code.includes('FirestoreSessionService'));
  assert.ok(geMr.brief.code.includes('nam5'));
  assert.ok(geMr.brief.code.includes('nam3'));
  assert.ok(geMr.brief.code.includes('Pay-as-you-go endpoints need no regional capacity reservation'));

  // 5. Outside GCP Tier-1 Compensating HA/DR must be host-specific (never emit Runtime SPIFFE principal://, principalSet:// UAP, or Cloud Run Facade).
  const otherTier1 = exportsFor({
    host: 'other',
    criticality: 'tier1',
    framework: 'crewai',
    modelMode: 'external-llm',
    memoryMode: 'external-dr',
    apiTargets: 2,
    creds: 'own',
    actions: 'write',
    idpStack: 'byo-idp',
    siemStack: 'byo-siem',
  });
  const otherHaSection = (otherTier1.brief.code.split('## Compensating HA/DR Pattern')[1] ?? '').split('## Architectural Pillars')[0] ?? '';
  assert.ok(otherHaSection.includes('Workload Identity Federation'), otherHaSection);
  assert.ok(!otherHaSection.includes('Agent Runtime'), otherHaSection);
  assert.ok(!otherHaSection.includes('principal://'), otherHaSection);
  assert.ok(!otherHaSection.includes('principalSet://'), otherHaSection);
  assert.ok(!otherHaSection.includes('Unified Access Policies'), otherHaSection);
  assert.ok(!otherHaSection.includes('Cloud Run facade'), otherHaSection);
});

test('v3.10 toolAccess Brief matrix, Operating Model, and ext_proc Terraform coverage', () => {
  // 1. apigee-proxy + user-obo tailors Hop 4 (plain English first), Hop 5 (Apigee proxy allowlist + ParsePayload), Hop 6 (OBO passthrough + Cookie), and Operating Model.
  const proxyObo = exportsFor({
    host: 'runtime',
    toolAccess: 'apigee-proxy',
    mcpServers: 2,
    apis: 1,
    creds: 'user',
    authzModel: 'user-obo',
  });
  const proxyText = proxyObo.brief.code;
  assert.ok(proxyText.includes('Via Agent Gateway -> in-path Apigee API / MCP proxy'), proxyText);
  assert.ok(proxyText.includes('mints a Google OAuth or OIDC service account token (`<GoogleAccessToken>` / `<GoogleIDToken>`)'), proxyText);
  assert.ok(proxyText.includes('inspect tool payloads (`ParsePayload`)'), proxyText);
  assert.ok(proxyText.includes('supplying any cookie argument replaces the full Cookie header'), proxyText);
  assert.ok(proxyText.includes('Tool Fronting & Backend Isolation (In-Path Apigee)'), proxyText);

  // 2. apigee-checks + Runtime keeps ingress on Agent Gateway (never Apigee ingress), includes out-of-band ext_proc wording, max 4 policies, and Terraform resources in Section 4.
  const checksMode = exportsFor({
    host: 'runtime',
    toolAccess: 'apigee-checks',
    mcpServers: 2,
    apis: 1,
  });
  const checksText = checksMode.brief.code;
  assert.ok(checksText.includes('Direct via egress gateway + Apigee Extension Processor (out-of-band policy checks; no forwarding)'), checksText);
  assert.ok(checksText.includes('ext_proc'), checksText);
  assert.ok(checksText.includes('max 4 policies'), checksText);
  assert.ok(checksText.includes('Because the Apigee Extension Processor (out-of-band check) never forwards traffic'), checksText);
  assert.ok(!checksText.includes('Apigee ingress proxy auth'), 'apigee-checks must not claim Apigee handles ingress in Hop 2');
  assert.ok(checksText.includes('`google_network_services_authz_extension`'), checksText);
  assert.ok(checksText.includes('`google_network_security_authz_policy`'), checksText);
  assert.ok(checksText.includes('`google_compute_forwarding_rule`'), checksText);
  assert.ok(checksText.includes('`google_dns_managed_zone`'), checksText);

  // 3. Unavailable apigee-checks (Cloud Run / asia-southeast2) omits Extension Processor Operating Model and prints resolved fallback summary.
  const crChecks = exportsFor({ host: 'cloudrun', toolAccess: 'apigee-checks', apis: 1 }).brief.code;
  assert.ok(!crChecks.includes('Tool Fronting & Policy Checks (Apigee Extension Processor)'), 'Cloud Run must omit Extension Processor Operating Model block');
  assert.ok(crChecks.includes('fallback: Apigee Extension Processor requires Agent Runtime'), crChecks);

  const as2Checks = exportsFor({ host: 'runtime', region: 'asia-southeast2', toolAccess: 'apigee-checks', apis: 1 }).brief.code;
  assert.ok(!as2Checks.includes('Tool Fronting & Policy Checks (Apigee Extension Processor)'), 'Excluded region must omit Extension Processor Operating Model block');
  assert.ok(as2Checks.includes('Via in-path Apigee proxy (fallback: Extension Processor unavailable on this host or region)'), as2Checks);

  // 4. me-west1 + apigee-proxy Hop 2 follows plan.apigeeEdgeAtIngress (never Compute-layer IAM), and standalone ov_gateway=opt3 resolves in-path summary.
  const mwProxy = exportsFor({ host: 'runtime', region: 'me-west1', toolAccess: 'apigee-proxy', apis: 1 }).brief.code;
  assert.ok(mwProxy.includes('Apigee ingress proxy auth + API product access rules'), mwProxy);

  const standaloneProxy = exportsFor({ ov_gateway: 'opt3', apis: 1 }).brief.code;
  assert.ok(standaloneProxy.includes('Via in-path Apigee API / MCP proxy (no direct backend access)'), standaloneProxy);

  // 5. Tier-1 multi-region Runtime + apigee-proxy lists google_apigee_instance on multiregion-failover and Terraform + Apigee REST/CLI on apigee-gateway.
  const mrProxy = exportsFor({ host: 'runtime', criticality: 'tier1', multiRegion: 'multi', toolAccess: 'apigee-proxy', apis: 1 }).brief.code;
  const mrSec4 = (mrProxy.split('### 4. SDLC, CI/CD & IaC Coverage')[1] ?? '').split('### 5.')[0] ?? '';
  assert.ok(mrSec4.includes('`google_apigee_instance`'), mrSec4);
  assert.ok(mrSec4.includes('Terraform (hashicorp/google) + Apigee REST/CLI'), mrSec4);

  // 6. Zero destinations + apigee-proxy reports inactive tool fronting and omits Tool Fronting Operating Model block.
  const zeroDest = exportsFor({ criticality: 'tier3', mcpServers: 0, apis: 0, toolAccess: 'apigee-proxy' }).brief.code;
  assert.ok(zeroDest.includes('No external tools or APIs configured (Apigee tool fronting inactive)'), zeroDest);
  assert.ok(!zeroDest.includes('Tool Fronting & Backend Isolation (In-Path Apigee)'), zeroDest);
});

test('v3.10 Round 2 location scopes: Where Each Service Lives table, shared vs standby split, and honest multi-region wording', () => {
  const mrPatch = /** @type {Partial<Inputs>} */ ({
    host: 'runtime',
    criticality: 'tier1',
    multiRegion: 'multi',
    ragMode: 'vertex-ai-search',
    evalMode: 'online-offline',
    googleData: true,
    toolAccess: 'apigee-proxy',
    apis: 1,
    dataResidency: false,
  });
  const ev = evaluate({ ...DEFAULT_INPUTS, ...mrPatch });
  const mrBrief = exportsFor(mrPatch).brief.code;
  assert.ok(!mrBrief.includes('\u2014'), 'no em-dash in Round 2 multi-region brief');

  // Table and groupings derived from plan.scopes
  assert.ok(mrBrief.includes('## Where Each Service Lives and What Fails Over'));
  assert.ok(mrBrief.includes('| Service | Where It Lives | Standby Copy Needed? | What Fails Over / Basis | Sources |'));
  assert.ok(mrBrief.includes('Multi-Region Option Without Published Cross-Region Failover SLA ("Docs Do Not Say")'));
  assert.ok(mrBrief.includes('Regional Only: Customer-Built Standby (Blueprint Convention)'));
  assert.ok(mrBrief.includes('Shared vs Standby Scope Split'));
  assert.ok(mrBrief.includes('Shared across regions with no duplicate standby copy:'));
  assert.ok(mrBrief.includes('Regional components requiring a customer-built standby copy (blueprint convention, not automatic platform DR):'));

  // Multi-region data without residency: shared scope with honest BQ/GCS caveat, no standby copy
  assert.equal(ev.plan.scopes?.['dest:data']?.needsStandbyCopy, false);
  const dataTitle = COMPONENT_INFO['dest:data'].title;
  const dataRow = mrBrief.split('\n').find((line) => line.startsWith(`| ${dataTitle} |`)) ?? '';
  assert.ok(dataRow.includes('| No (single shared or external) |'), dataRow);
  assert.ok(dataRow.includes('BigQuery US/EU multi-region gives zero regional-outage HA'), dataRow);

  // Global Cloud Trace/Logging (no residency/CMEK) is shared; Online Monitor is regional and needs standby copy
  assert.equal(ev.plan.scopes?.['cloud-trace-log']?.needsStandbyCopy, false);
  const logTitle = COMPONENT_INFO['cloud-trace-log'].title;
  const logRow = mrBrief.split('\n').find((line) => line.startsWith(`| ${logTitle} |`)) ?? '';
  assert.ok(logRow.includes('| No (single shared or external) |'), logRow);

  assert.equal(ev.plan.scopes?.['eval-engine']?.needsStandbyCopy, true);
  const evalTitle = COMPONENT_INFO['eval-engine'].title;
  const evalRow = mrBrief.split('\n').find((line) => line.startsWith(`| ${evalTitle} |`)) ?? '';
  assert.ok(evalRow.includes('| Yes (build standby copy) |'), evalRow);
  assert.ok(evalRow.includes('Vertex AI Online Monitors are regional resources'), evalRow);

  // Turning on dataResidency forces Cloud Logging and Google Data into regional standby copies
  const drPatch = { ...mrPatch, dataResidency: true };
  const drEv = evaluate({ ...DEFAULT_INPUTS, ...drPatch });
  const drBrief = exportsFor(drPatch).brief.code;
  assert.equal(drEv.plan.scopes?.['dest:data']?.needsStandbyCopy, true);
  assert.equal(drEv.plan.scopes?.['cloud-trace-log']?.needsStandbyCopy, true);
  const drDataRow = drBrief.split('\n').find((line) => line.startsWith(`| ${dataTitle} |`)) ?? '';
  const drLogRow = drBrief.split('\n').find((line) => line.startsWith(`| ${logTitle} |`)) ?? '';
  assert.ok(drDataRow.includes('| Yes (build standby copy) |'), drDataRow);
  assert.ok(drLogRow.includes('| Yes (build standby copy) |'), drLogRow);

  // Single-region plan never asks for standby copies
  const singleBrief = exportsFor({ ...mrPatch, multiRegion: 'single' }).brief.code;
  assert.ok(!singleBrief.includes('Yes (build standby copy)'), 'single-region plan should not request standby copies');
});

test('v3.10 Review Round 2a/2b (#521, #525): P1-1 Apigee/Spanner SLA conditions, P1-3 activeComponents parity, P1-4 Auth Manager stage, P2-3 non-US/EU dest:data', () => {
  // P1-3 Repro A: Auth Manager + EKM + external-llm includes Secret Manager in Brief scope table & split, matching plan.activeComponents and steps.
  const smAuth = exportsFor({
    host: 'runtime',
    encryption: 'ekm',
    creds: 'user',
    modelMode: 'external-llm',
    mcpServers: 2,
  });
  const smTitle = COMPONENT_INFO['secret-manager'].title;
  assert.equal(smAuth.evaluation.plan.activeComponents['secret-manager'], true);
  assert.ok(smAuth.evaluation.steps.some((s) => s.id === 'secret-manager'));
  assert.ok(smAuth.brief.code.split('\n').some((l) => l.startsWith(`| ${smTitle} |`)), 'Brief includes Secret Manager under Auth Manager + EKM/external-llm');

  // P1-3 Repro B: ov_secrets='defer' excludes Secret Manager from Brief scope table & split (no ghost row).
  const smDefer = exportsFor({
    host: 'cloudrun',
    creds: 'own',
    ov_secrets: 'defer',
  });
  assert.equal(smDefer.evaluation.plan.activeComponents['secret-manager'], false);
  assert.ok(!smDefer.evaluation.steps.some((s) => s.id === 'secret-manager'));
  assert.ok(!smDefer.brief.code.split('\n').some((l) => l.startsWith(`| ${smTitle} |`)), 'Brief omits deferred Secret Manager');

  // P1-1: Apigee >=99.99% requires 2+ regions + dual/multi/global Cloud KMS + Enterprise/Plus/PAYG; EKM and regional CMEK state >=99.9%.
  const ekmApigee = exportsFor({ host: 'runtime', criticality: 'tier1', multiRegion: 'multi', encryption: 'ekm', toolAccess: 'apigee-proxy', apis: 1 }).brief.code;
  assert.ok(ekmApigee.includes('Cloud EKM does not qualify for >=99.99%'), ekmApigee);
  assert.ok(ekmApigee.includes('>=99.9% Enterprise/Enterprise Plus/Pay-as-you-go SLA'), ekmApigee);

  const asiaSpanner = exportsFor({ host: 'runtime', criticality: 'tier1', region: 'asia-southeast1', dataResidency: true, memoryMode: 'memory-bank' }).brief.code;
  assert.ok(asiaSpanner.includes('>=99.99% regional SLA'), asiaSpanner);
  assert.ok(asiaSpanner.includes('Customer-engineered regional state with standby replication uses'), asiaSpanner);
  assert.ok(!asiaSpanner.includes('Customer-engineered multi-region state uses'), asiaSpanner);
  assert.ok(!/\b(?:nam|eur)\d+\b/.test(asiaSpanner), asiaSpanner);

  // #626/#628: EU (europe-west4) uses verified Firestore eur3 + Spanner eur3 (or eur7) with residency replica warning; UK (europe-west2) falls back to regional.
  const euCovered = exportsFor({ host: 'runtime', criticality: 'tier1', region: 'europe-west4', dataResidency: true, memoryMode: 'memory-bank' });
  const euScope = euCovered.evaluation.plan.scopes['spanner-dr'];
  assert.equal(euScope.firestoreConfig, 'eur3');
  assert.equal(euScope.spannerConfigs, 'eur3 (or eur7)');
  assert.ok(euCovered.brief.code.includes('Firestore `eur3`'), euCovered.brief.code);
  assert.ok(euCovered.brief.code.includes('Cloud Spanner (`eur3 (or eur7)`'), euCovered.brief.code);
  assert.ok(euCovered.brief.code.includes('Do not add the optional read-only replicas outside the EU.'), euCovered.brief.code);
  assert.ok(!/\beur[56]\b|\bnam\d+\b/.test(euCovered.brief.code), euCovered.brief.code);

  const ukFallback = exportsFor({ host: 'runtime', criticality: 'tier1', region: 'europe-west2', dataResidency: true, memoryMode: 'memory-bank' });
  assert.equal(ukFallback.evaluation.plan.scopes['spanner-dr'].kind, 'regional');
  assert.ok(ukFallback.brief.code.includes('Customer-engineered regional state with standby replication uses'), ukFallback.brief.code);
  assert.ok(!/\beur[3567]\b|\bnam\d+\b/.test(ukFallback.brief.code), ukFallback.brief.code);

  // P1-4: Auth Manager uses plan.componentStages and cites am-status-preview alongside id-regions.
  const geObo = exportsFor({ host: 'runtime', criticality: 'tier1', callers: 'ge', creds: 'user', authzModel: 'user-obo', mcpServers: 0 });
  assert.ok(geObo.brief.code.includes('while the MCP 3LO overview page still lists Auth Manager in Preview'), geObo.brief.code);
  assert.ok(geObo.brief.code.includes('https://docs.cloud.google.com/gemini-enterprise-agent-platform/govern/policies/mcp-server-oauth'), geObo.brief.code);

  // P2-3: dest:data outside US/EU without dataResidency marks Standby Copy Needed = Yes alongside BigQuery DR warning.
  const asiaData = exportsFor({ criticality: 'tier1', region: 'asia-southeast1', dataResidency: false, googleData: true }).brief.code;
  const dataTitle = COMPONENT_INFO['dest:data'].title;
  const asiaDataRow = asiaData.split('\n').find((l) => l.startsWith(`| ${dataTitle} |`)) ?? '';
  assert.ok(asiaDataRow.includes('| Yes (build standby copy) |'), asiaDataRow);
  assert.ok(asiaDataRow.includes('Regional BigQuery datasets and single-region Cloud Storage buckets require explicit cross-region replication for DR'), asiaDataRow);
});

test('v3.10 Fix Round 4 (#607): P1-1 unavailable services in scope table, P2-3 native HA/DR standby caveat, and P2-2 GE registration boundary', () => {
  // P1-1: Model Armor unavailable in asia-southeast2 must never render as active Regional (asia-southeast2).
  const asiaBlocked = exportsFor({
    host: 'other',
    region: 'asia-southeast2',
    dataResidency: true,
    toolAccess: 'apigee-checks',
    modelMode: 'external-llm',
    authzModel: 'user-obo',
    idpStack: 'byo-idp',
    mcpServers: 2,
    apis: 1,
  }).brief.code;
  const armorTitle = COMPONENT_INFO['model-armor'].title;
  const armorRow = asiaBlocked.split('\n').find((l) => l.startsWith(`| ${armorTitle} |`)) ?? '';
  assert.ok(armorRow.includes('| Unavailable ('), armorRow);
  assert.ok(armorRow.includes('| No (unavailable here) |'), armorRow);
  assert.ok(!armorRow.includes('| Regional (asia-southeast2) |'), armorRow);
  assert.ok(asiaBlocked.includes('**Unavailable / Blocked in Selected Configuration (Fallback or Change Required)**'), asiaBlocked);

  // P2-3: Tier 1 multi-region Cloud Run/GKE qualify HA / DR Mode when supporting services require regional standby copies.
  const crTier1 = exportsFor({
    host: 'cloudrun',
    criticality: 'tier1',
    multiRegion: 'multi',
    dataResidency: true,
    encryption: 'ekm',
    apis: 1,
  }).brief.code;
  assert.ok(crTier1.includes('Out-of-the-box compute failover (supporting regional services still need standby copies; see table below)'), crTier1);

  // P2-2: Multi-region GE + Runtime notes single-region provisionedReasoningEngine registration boundary.
  const geRuntimeMr = exportsFor({
    host: 'runtime',
    criticality: 'tier1',
    multiRegion: 'multi',
    callers: 'ge',
    creds: 'user',
    authzModel: 'user-obo',
  }).brief.code;
  assert.ok(geRuntimeMr.includes('**Gemini Enterprise Registration Boundary**'), geRuntimeMr);
  assert.ok(geRuntimeMr.includes('`provisionedReasoningEngine`'), geRuntimeMr);
});

test('AuthN & AuthZ End-to-End Matrix in Brief Section 2 tailors all 6 hops across authzModel modes', () => {
  for (const mode of /** @type {const} */ (['agent-rbac', 'user-obo', 'hitl-policy'])) {
    const { brief } = exportsFor({
      authzModel: mode,
      creds: mode === 'user-obo' ? 'user' : 'none',
      ragMode: mode === 'user-obo' ? 'vertex-ai-search' : 'none',
      actions: mode === 'hitl-policy' ? 'write' : 'read',
      enableGovernance: mode === 'hitl-policy',
    });
    const text = brief.code;
    assert.ok(text.includes('#### AuthN & AuthZ End-to-End Matrix ('), mode);
    for (const hop of [
      '| **1. Inbound AuthN** |',
      '| **2. Inbound AuthZ** |',
      '| **3. Workload AuthN** |',
      '| **4. Outbound AuthN** |',
      '| **5. Tool / Egress AuthZ** |',
      '| **6. Data / RAG & Action AuthZ** |',
    ]) {
      assert.ok(text.includes(hop), `${mode}: missing ${hop}`);
    }
    if (mode === 'agent-rbac') assert.ok(text.includes('Agent-level RBAC'), mode);
    if (mode === 'user-obo') assert.ok(text.includes('Agent Search (Preview) data-source ACLs'), mode);
    if (mode === 'hitl-policy') assert.ok(text.includes('ToolConfirmation'), mode);
    assert.ok(!/undefined|NaN|—/.test(text), mode);
  }
});

test('P1-4 Terraform coverage: all step IDs map cleanly and emit only verified hashicorp/google or GEAP resources', () => {
  const VERIFIED_HASHICORP_GOOGLE = new Set([
    'google_project_service',
    'google_project_iam_member',
    'google_access_context_manager_service_perimeter',
    'google_kms_crypto_key',
    'google_kms_ekm_connection',
    'google_secret_manager_secret',
    'google_spanner_instance',
    'google_firestore_database',
    'google_compute_security_policy',
    'google_compute_global_forwarding_rule',
    'google_network_services_gateway',
    'google_network_security_gateway_security_policy',
    'google_network_security_gateway_security_policy_rule',
    'google_apigee_instance',
    'google_cloud_run_v2_service',
    'google_container_cluster',
    'google_logging_project_sink',
    'google_pubsub_topic',
    'google_iam_workload_identity_pool',
    'google_iam_workload_identity_pool_provider',
    'google_iam_workforce_pool',
    'google_iam_workforce_pool_provider',
    'google_compute_network',
    'google_compute_subnetwork',
    'google_alloydb_cluster',
    'google_network_services_authz_extension',
    'google_network_security_authz_policy',
    'google_compute_forwarding_rule',
    'google_dns_managed_zone',
  ]);
  const verifiedGeap = new Set(Object.values(TERRAFORM).flat().map((entry) => entry.name));

  // 1. Verify every STEP_ID (all 41) executes cleanly under terraformCoverage and emits only verified identifiers.
  const baseEval = evaluate({ ...DEFAULT_INPUTS, ...EVERYTHING, criticality: 'tier1', encryption: 'ekm', ragMode: 'byo-vector' });
  for (const stepId of STEP_IDS) {
    const cov = terraformCoverage({
      id: stepId,
      parts: [],
      pillars: [],
      title: stepId,
      scope: 'project',
      after: [],
      done: false,
      fixedAtCreate: false,
      why: '',
      commands: [],
      sources: [],
      terraform: [],
    }, baseEval);
    assert.ok(cov.resources && cov.mode, `missing coverage for ${stepId}`);
    for (const id of cov.resources.match(/\bgoogle_[a-z0-9_]+\b/g) ?? []) {
      assert.ok(VERIFIED_HASHICORP_GOOGLE.has(id) || verifiedGeap.has(id), `unverified resource ${id} on ${stepId}`);
    }
  }

  // 2. Verify swp-egress lists gateway + policy + rule.
  const swpEval = evaluate({ ...DEFAULT_INPUTS, host: 'gke', criticality: 'tier2', sandbox: false, mcpServers: 1 });
  const swpStep = swpEval.steps.find((s) => s.id === 'swp-egress');
  assert.ok(swpStep, 'swp-egress step active on gke');
  const swpCov = terraformCoverage(swpStep, swpEval);
  assert.ok(swpCov.resources.includes('`google_network_services_gateway`'), swpCov.resources);
  assert.ok(swpCov.resources.includes('`google_network_security_gateway_security_policy`'), swpCov.resources);
  assert.ok(swpCov.resources.includes('`google_network_security_gateway_security_policy_rule`'), swpCov.resources);

  // 3. Verify memory-sessions marks Spanner vs Firestore as an either/or alternative.
  const memEval = evaluate({ ...DEFAULT_INPUTS, host: 'runtime', criticality: 'tier1', memoryMode: 'sessions' });
  const memStep = memEval.steps.find((s) => s.id === 'memory-sessions');
  assert.ok(memStep, 'memory-sessions step active');
  const memCov = terraformCoverage(memStep, memEval);
  assert.equal(memCov.resources, '`google_spanner_instance` or `google_firestore_database`');

  // 3b. Verify armor-attach lists google_project_iam_member when egress gateway role grants run (#583/#587).
  const attachStep = memEval.steps.find((s) => s.id === 'armor-attach');
  assert.ok(attachStep, 'armor-attach step active');
  const attachCov = terraformCoverage(attachStep, memEval);
  assert.equal(attachCov.resources, '`google_project_iam_member`');

  // 4. Verify every emitted Section 4 resource across the full sweep belongs to verified allowlists.
  for (const patch of sweep()) {
    const ev = evaluate({ ...DEFAULT_INPUTS, ...patch });
    for (const step of ev.steps) {
      const cov = terraformCoverage(step, ev);
      for (const id of cov.resources.match(/\bgoogle_[a-z0-9_]+\b/g) ?? []) {
        assert.ok(VERIFIED_HASHICORP_GOOGLE.has(id) || verifiedGeap.has(id), `unverified sweep resource ${id} on ${step.id}`);
      }
    }
  }
});

test('placeholdersIn finds each <PLACEHOLDER> once, in order', () => {
  assert.deepEqual(placeholdersIn('a <B_1> c <A> <B_1> <<EOF <not> <X>'), ['B_1', 'A', 'X']);
});
