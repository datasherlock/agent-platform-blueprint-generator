// @ts-check
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { DEFAULT_INPUTS, OVERRIDE_PILLARS, PILLAR_IDS, REGIONS } from '../js/fields.js';
import { evaluate } from '../js/model.js';
import { buildExports, placeholdersIn, HEREDOC_END } from '../js/export.js';
import { sentenceText } from '../js/summary.js';
import { CHECKED_ON } from '../js/sources.js';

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
  assert.ok(head.includes('# Agent Control Plane Planner: setup script'));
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
  assert.equal((pillarsSection.match(/^- \*\*.+\*\*: (Recommended: |Defer until )/gm) ?? []).length, 10);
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
    { host: 'other', creds: 'own', actions: 'write', callers: 'jobs', secretsStack: 'hashicorp-vault', idpStack: 'byo-idp', siemStack: 'byo-siem', ragMode: 'vertex-ai-search' },
  ];
  for (const patch of patches) {
    const { brief, evaluation } = exportsFor(patch);
    const text = brief.code;
    assert.ok(text.includes('# Agent Control Plane Planner: Architecture Brief'));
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
    assert.ok(text.includes('Federated (SPIFFE / OIDC, secretless)'));
    assert.ok(text.includes('Brokered (Non-SPIFFE / Static Key / OAuth 2LO-3LO via Auth Manager)'));
    assert.ok(text.includes('Cloud Run MCP Server Auth (IAP vs Native IAM)'));
    assert.ok(text.includes('Grounding & Data Access Pattern'));
    assert.ok(text.includes('Agents CLI & Agent Garden'));
    assert.ok(text.includes('agents-cli deploy --agent-identity'));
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

test('placeholdersIn finds each <PLACEHOLDER> once, in order', () => {
  assert.deepEqual(placeholdersIn('a <B_1> c <A> <B_1> <<EOF <not> <X>'), ['B_1', 'A', 'X']);
});
