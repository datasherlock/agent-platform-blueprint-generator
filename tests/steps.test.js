// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { FACTS } from '../js/facts.js';
import { SOURCES } from '../js/sources.js';
import { DEFAULT_INPUTS, OVERRIDE_PILLARS, PART_IDS, REGIONS } from '../js/fields.js';
import { plan as makePlan } from '../js/engine.js';
import {
  buildSteps,
  orderSteps,
  substitute,
  templateIdsFor,
  CATALOGUE,
  NOTES,
  PLACEHOLDERS,
  SHELL_NAMES,
  STEP_IDS,
  TEMPLATES,
  TERRAFORM,
  V2_STEP_IDS,
  V3_STEP_IDS,
} from '../js/steps.js';

/**
 * @typedef {import('../js/types.js').Inputs} Inputs
 * @typedef {import('../js/types.js').Step} Step
 * @typedef {import('../js/types.js').StepId} StepId
 */

/** @param {Partial<Inputs>} [patch] */
const stepsFor = (patch = {}) => buildSteps(makePlan({ ...DEFAULT_INPUTS, ...patch }));

/** @param {Step[]} steps */
const ids = (steps) => steps.map((step) => step.id);

/** @param {Step[]} steps @param {StepId} id */
function stepOf(steps, id) {
  const step = steps.find((item) => item.id === id);
  assert.ok(step, `step ${id} is present`);
  return step;
}

/** @param {string} text */
const collapse = (text) => text.replace(/\s+/g, ' ').trim();

/** Everything switched on for Agent Runtime: all nine parts, both gateways, network, governance, Gemini Enterprise, encryption, memory, sandbox, eval. @type {Partial<Inputs>} */
const EVERYTHING = {
  criticality: 'tier2',
  callers: 'app',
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

/** A sweep of inputs wide enough to reach all 41 steps, all hosts, all frameworks, and all v3/v3.6 options. @returns {Partial<Inputs>[]} */
function sweep() {
  /** @type {Partial<Inputs>[]} */
  const out = [
    {},
    EVERYTHING,
    { ...EVERYTHING, vpcsc: true, multiRegion: 'multi', criticality: 'tier1' },
    { vpcsc: true },
    { ...EVERYTHING, callers: 'ge' },
    { ...EVERYTHING, creds: 'user' },
    { creds: 'user' },
    { modelMode: 'gemini-pt' },
    { modelMode: 'model-garden-3p' },
    { modelMode: 'gemini-global' },
    { memoryMode: 'stateless' },
    { memoryMode: 'memory-bank', sandbox: true, privateDest: false },
    { memoryMode: 'external-dr', encryption: 'ekm' },
    { host: 'runtime', criticality: 'tier1', memoryMode: 'sessions' },
    { secretsStack: 'hashicorp-vault', idpStack: 'byo-idp', siemStack: 'byo-siem' },
    { evalMode: 'manual' },
    { evalStack: 'byo-oss-eval', evalMode: 'offline' },
    { evalStack: 'hybrid-eval', evalMode: 'online-offline' },
    { ov_eval: 'opt2' },
    { ov_eval: 'opt3', siemStack: 'byo-siem' },
    { ragMode: 'vertex-ai-search' },
    { ragMode: 'rag-engine', allowPreview: true },
    { ragMode: 'google-search' },
    { ragMode: 'byo-vector' },
    { ragMode: 'byo-vector-external' },
    { sandbox: true, privateDest: true, ov_gateway: 'defer' },
    { authzModel: 'user-obo', creds: 'user', ragMode: 'vertex-ai-search' },
    { authzModel: 'user-obo', creds: 'user', ragMode: 'byo-vector' },
    { authzModel: 'hitl-policy', actions: 'write', enableGovernance: true, allowPreview: true },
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
  out.push({ host: 'cloudrun', ov_identity: 'opt2' });
  out.push({ host: 'gke', ov_identity: 'opt2' });
  out.push({ host: 'cloudrun', ov_gateway: 'opt3', allowPreview: true });
  out.push({ host: 'cloudrun', ov_gateway: 'opt3', ov_identity: 'opt2', allowPreview: true });
  out.push({ host: 'gke', ov_gateway: 'opt3', allowPreview: true });
  out.push({ host: 'gke', ov_gateway: 'opt3', ov_identity: 'opt2', allowPreview: true });
  for (const region of REGIONS) out.push({ ...EVERYTHING, region });
  return out;
}

test('the default v3 plan has the Runtime steps, memory-sessions, ingress gateway screening, and genai-eval in catalogue order', () => {
  assert.deepEqual(ids(stepsFor()), [
    'apis',
    'roles',
    'armor-template',
    'gateway-out',
    'gateway-in',
    'armor-attach',
    'memory-sessions',
    'agent-roles',
    'deploy',
    'register',
    'access-policy',
    'grant-data',
    'genai-eval',
    'verify',
    'enforce',
  ]);
});

test('all 41 catalogue steps are reachable across the sweep and always appear in catalogue order', () => {
  const reached = new Set();
  const catalogue = CATALOGUE.map((entry) => entry.id);
  for (const patch of sweep()) {
    const order = ids(stepsFor(patch));
    for (const id of order) reached.add(id);
    assert.deepEqual(order, catalogue.filter((id) => order.includes(id)));
  }
  assert.equal(STEP_IDS.length, 41);
  assert.equal(V2_STEP_IDS.length, 10);
  assert.equal(V3_STEP_IDS.length, 11);
  for (const id of STEP_IDS) {
    assert.ok(reached.has(id), `step ${id} is reachable`);
  }
});

test('order respects every `after`, and `after` names only steps in the plan', () => {
  for (const patch of sweep()) {
    const steps = stepsFor(patch);
    const order = ids(steps);
    for (const step of steps) {
      for (const before of step.after) {
        assert.ok(order.includes(before), `${step.id} waits for ${before}, which is in the plan`);
        assert.ok(order.indexOf(before) < order.indexOf(step.id), `${before} comes before ${step.id}`);
      }
    }
    assert.equal(new Set(order).size, order.length, 'no step twice');
  }
});

test('orderSteps is a stable topological sort: ties go in catalogue order', () => {
  assert.deepEqual(
    orderSteps([
      { id: 'verify', after: ['deploy'] },
      { id: 'apis', after: [] },
      { id: 'roles', after: [] },
      { id: 'deploy', after: ['apis'] },
    ]),
    ['apis', 'roles', 'deploy', 'verify'],
  );
  assert.throws(() => orderSteps([{ id: 'apis', after: ['roles'] }, { id: 'roles', after: ['apis'] }]));
});

test('no step for a part that is not in the plan', () => {
  for (const patch of sweep()) {
    const plan = makePlan({ ...DEFAULT_INPUTS, ...patch });
    for (const step of buildSteps(plan)) {
      for (const part of step.parts) {
        assert.ok(plan.decisions[part].included, `${step.id} serves ${part}, which is in the plan (${JSON.stringify(patch)})`);
      }
    }
  }
});

test('verify waits for every other step except enforce; enforce is last when present', () => {
  for (const patch of sweep()) {
    const plan = makePlan({ ...DEFAULT_INPUTS, ...patch });
    const steps = buildSteps(plan);
    const order = ids(steps);
    const verify = stepOf(steps, 'verify');
    assert.deepEqual(verify.after, order.filter((id) => id !== 'verify' && id !== 'enforce'));
    const enforces = plan.watchOnly && plan.decisions.identity.included;
    assert.equal(order.includes('enforce'), enforces);
    if (enforces) assert.equal(order.at(-1), 'enforce');
    else assert.equal(order.at(-1), 'verify');
  }
});

test('`done` follows SPEC 10.1', () => {
  const none = stepsFor(EVERYTHING);
  assert.ok(none.every((step) => !step.done), 'nothing is done when nothing is ticked');
  const all = stepsFor({ ...EVERYTHING, have: ['gatewayIn', 'gatewayOut', 'armor', 'governance'] });
  const done = all.filter((step) => step.done).map((step) => step.id);
  assert.deepEqual(done, ['network', 'armor-template', 'gateway-out', 'gateway-in', 'armor-attach', 'governance-engine']);
  const onlyOut = stepsFor({ ...EVERYTHING, have: ['gatewayOut'] });
  assert.deepEqual(onlyOut.filter((step) => step.done).map((step) => step.id), ['network', 'gateway-out']);
  assert.ok(!ids(onlyOut).includes('enforce'), 'an exit door that already exists is not switched to watch-only');
});

test('`fixedAtCreate` marks deploy, network, gateway-out, armor-template, kms-ekm-key, and memory-sessions', () => {
  const fixed = stepsFor(EVERYTHING).filter((step) => step.fixedAtCreate).map((step) => step.id);
  assert.deepEqual(fixed, ['network', 'armor-template', 'gateway-out', 'kms-ekm-key', 'memory-sessions', 'deploy']);
});

test('every step has a title, a reason, pillars, commands with sources and a page link', () => {
  for (const patch of sweep()) {
    for (const step of stepsFor(patch)) {
      assert.ok(step.title.length > 0 && step.why.length > 0, step.id);
      assert.ok(Array.isArray(step.pillars) && step.pillars.length > 0, `${step.id} lists pillars`);
      assert.ok(step.commands.length > 0, `${step.id} has commands`);
      assert.ok(step.sources.length > 0, `${step.id} has sources`);
      for (const id of step.sources) assert.ok(SOURCES[id], `${step.id} cites a known source: ${id}`);
      for (const command of step.commands) {
        assert.ok(command.sources.length > 0, `${step.id} command has sources`);
        for (const id of command.sources) assert.ok(SOURCES[id], `${step.id} command cites a known source: ${id}`);
        assert.match(command.url, /^https:\/\//);
        assert.ok(command.code.trim().length > 0);
        assert.ok(!/undefined|\[object/.test(command.code), `${step.id}: no undefined in code`);
        assert.equal(command.tool === 'file', Boolean(command.file), `${step.id}: a file name for file commands only`);
      }
    }
  }
});

test('every template contains the quote of every fact it lists (A16, A17)', () => {
  assert.ok(TEMPLATES.length > 60, `there are templates (${TEMPLATES.length})`);
  const seen = new Set();
  for (const template of TEMPLATES) {
    assert.ok(!seen.has(template.id), `template id is unique: ${template.id}`);
    seen.add(template.id);
    const code = collapse(template.code);
    for (const id of template.sources) {
      const fact = FACTS[id];
      assert.ok(fact, `${template.id} lists a known fact: ${id}`);
      const quote = collapse(fact.quote);
      assert.ok(code.includes(quote), `${template.id} contains the quote of ${id}:\n  quote: ${quote}\n  code:  ${code}`);
    }
    if (template.sources.length === 0) {
      assert.match(template.code, /^[\s\])},#A-Za-z_="/:.-]*$/, `${template.id} lists no fact, so it holds only closing brackets or an assignment`);
    }
    const first = template.sources[0];
    if (first) assert.equal(template.url, FACTS[first]?.url, `${template.id} links to the page of its first fact`);
    assert.equal(template.tool === 'file', Boolean(template.file), `${template.id}: a file name for file templates only`);
    assert.notEqual(template.tool, 'none');
  }
});

test('every template is used by some plan, and every step with templates is a catalogue step', () => {
  const catalogue = new Set(CATALOGUE.map((entry) => entry.id));
  for (const template of TEMPLATES) assert.ok(catalogue.has(template.step), template.id);
  const used = new Set();
  for (const patch of sweep()) {
    for (const id of templateIdsFor(makePlan({ ...DEFAULT_INPUTS, ...patch }))) used.add(id);
  }
  const ingressOnly = makePlan(DEFAULT_INPUTS);
  ingressOnly.decisions = {
    ...ingressOnly.decisions,
    gatewayOut: { ...ingressOnly.decisions.gatewayOut, included: false },
  };
  for (const id of templateIdsFor(ingressOnly)) used.add(id);
  const unused = TEMPLATES.filter((template) => !used.has(template.id)).map((template) => template.id);
  assert.deepEqual(unused, []);
});

test('every note cites facts, and names no role, flag or service its facts do not hold', () => {
  for (const [id, entry] of Object.entries(NOTES)) {
    assert.ok(entry.sources.length > 0, id);
    const evidence = entry.sources
      .map((source) => {
        const entrySource = SOURCES[source];
        assert.ok(entrySource, `${id} cites a known source: ${source}`);
        return entrySource.kind === 'doc'
          ? `${entrySource.quote} ${entrySource.note} ${entrySource.claim}`
          : entrySource.note;
      })
      .join(' ');
    const names = entry.text.match(/roles\/[A-Za-z.]+|--[a-z][a-z-]+(?:=[A-Za-z_-]+)?|[a-z]+\.googleapis\.com(?:\/[A-Za-z]+)?|constraints\/[A-Za-z.]+|[a-z.]+\.io\/[a-z-]+: "?[A-Za-z-]+"?|enable_tracing=True/g) ?? [];
    for (const name of names) assert.ok(evidence.includes(name), `${id}: "${name}" is in a cited fact`);
    assert.ok(!/\bmust\b|\brequires?\b|Gemini platform|—/.test(entry.text), `${id} keeps to the copy rules`);
  }
});

test('Terraform resource names are in the quotes of their facts', () => {
  for (const [step, items] of Object.entries(TERRAFORM)) {
    for (const item of items ?? []) {
      assert.ok(FACTS[item.fact]?.quote.includes(`"${item.name}"`), `${step}: ${item.name} in ${item.fact}`);
    }
  }
  assert.deepEqual(stepOf(stepsFor(), 'access-policy').terraform, ['google_iam_project_access_policy', 'google_iam_projects_policy_binding']);
  assert.deepEqual(stepOf(stepsFor(), 'apis').terraform, []);
});

test('the access-policy rules file always contains the platform-host rule', () => {
  for (const patch of sweep()) {
    const plan = makePlan({ ...DEFAULT_INPUTS, ...patch });
    if (plan.inputs.host !== 'runtime' || !plan.decisions.access.included || !plan.decisions.identity.included) continue;
    const step = stepOf(buildSteps(plan), 'access-policy');
    const file = step.commands.find((command) => command.tool === 'file');
    assert.ok(file, 'the step writes a rules file');
    assert.equal(file.file, 'agent-access-policy.json');
    for (const host of ['agentregistry.googleapis.com', 'logging.googleapis.com', 'iamcredentials.googleapis.com', "'${REGION}-aiplatform.googleapis.com'", "'aiplatform.${REGION}.rep.googleapis.com'"]) {
      assert.ok(file.code.includes(host), `rules file allows ${host}`);
    }
    for (const fact of ['gw-cmd-allowlist-1', 'gw-cmd-allowlist-2', 'gw-cmd-allowlist-3']) assert.ok(file.sources.includes(fact));
    assert.ok(step.sources.includes('gw-llm-access'));
    const rules = JSON.parse(file.code);
    assert.ok(Array.isArray(rules) && rules.length >= 1);
    for (const rule of rules) {
      assert.equal(rule.effect, 'ALLOW');
      assert.deepEqual(rule.operation.permissions, ['iap.googleapis.com/resources.egressViaIAP']);
    }
    const listed = plan.decisions.registry.included && plan.destinationCount > 0;
    assert.equal(rules.length, listed ? 2 : 1);
  }
});

test('the exit door starts watch-only and the enforce step removes the watch-only line', () => {
  const steps = stepsFor();
  const out = stepOf(steps, 'gateway-out');
  const check = out.commands.find((command) => command.file === 'iap-request-authz-extension.yaml');
  assert.ok(check?.code.includes('iamEnforcementMode: "DRY_RUN"'));
  const enforce = stepOf(steps, 'enforce');
  const enforced = enforce.commands.find((command) => command.file === 'iap-request-authz-extension.yaml');
  assert.ok(enforced && !enforced.code.includes('DRY_RUN'));
  assert.ok(enforce.commands.some((command) => command.tool === 'gcloud' && command.code.includes('authz-extensions import ${AGENT}-access-check')));
});

test('substitution: known placeholders become variables, the rest <PLACEHOLDER>', () => {
  const names = { project: 'p1', region: 'r1', agent: 'a1' };
  assert.equal(substitute('--project=PROJECT_ID --location=LOCATION', 'gcloud', SHELL_NAMES), '--project=${PROJECT} --location=${REGION}');
  assert.equal(substitute('x REGION-aiplatform y', 'python', names), 'x r1-aiplatform y');
  assert.equal(substitute('gcloud x RESOURCE_TYPE \\\n --role="ROLE_NAME"', 'gcloud', SHELL_NAMES), 'gcloud x "<RESOURCE_TYPE>" \\\n --role="<ROLE_NAME>"');
  assert.equal(substitute("-d '{\"a\": \"APP_ID\"}' ENGINE_ID", 'rest', SHELL_NAMES), "-d '{\"a\": \"<APP_ID>\"}' \"<RESOURCE_ID>\"");
  assert.equal(substitute('# note about ROLE_NAME\ncmd ROLE_NAME', 'gcloud', SHELL_NAMES), '# note about <ROLE_NAME>\ncmd "<ROLE_NAME>"');
  assert.equal(substitute('name: ROLE_NAME', 'file', SHELL_NAMES), 'name: <ROLE_NAME>');
  assert.equal(substitute('"https://${LOCATION}-x/${PROJECT_ID}/${REASONING_ENGINE_ID}"', 'rest', SHELL_NAMES), '"https://${REGION}-x/${PROJECT}/<RESOURCE_ID>"');
  assert.equal(substitute('service-${PROJECT_NUM}@x AGENT_IDENTITY AGENT_TO_ANYWHERE', 'gcloud', SHELL_NAMES), 'service-${PROJECT_NUM}@x AGENT_IDENTITY AGENT_TO_ANYWHERE');
  assert.equal(substitute('SERVER_NAME', 'gcloud', SHELL_NAMES, { SERVER_NAME: { unknown: 'TOOL_SERVER_1_NAME' } }), '"<TOOL_SERVER_1_NAME>"');
});

test('no documentation placeholder is left in any command', () => {
  const left = new RegExp(`(?<![A-Za-z0-9_<{])(${Object.keys(PLACEHOLDERS).join('|')}|SERVER_NAME|SERVER_URL|ENDPOINT_NAME|ENDPOINT_URL|AGENT_NAME)(?![A-Za-z0-9_>}])`);
  for (const patch of sweep()) {
    for (const step of stepsFor(patch)) {
      for (const command of step.commands) {
        const body = command.code
          .split('\n')
          .filter((line) => !line.trim().startsWith('#'))
          .join('\n');
        assert.ok(!left.test(body), `${step.id}: ${body.match(left)?.[0]} left in\n${body}`);
      }
    }
  }
});

test('names: project, region and agent reach the commands', () => {
  const steps = stepsFor({ project: 'acme-prod', agent: 'helper', region: 'europe-west1' });
  const out = stepOf(steps, 'gateway-out');
  assert.ok(out.commands.some((command) => command.code.includes('name: ${AGENT}-egress')));
  assert.ok(out.commands.some((command) => command.code.includes('//agentregistry.googleapis.com/projects/${PROJECT}/locations/${REGION}')));
  const deploy = stepOf(steps, 'deploy').commands[0];
  assert.equal(deploy?.tool, 'python');
  assert.ok(deploy?.code.includes('client = agentplatform.Client(project="acme-prod", location="europe-west1")'));
  assert.ok(deploy?.code.includes('projects/acme-prod/locations/europe-west1/agentGateways/helper-egress'));
  assert.ok(deploy?.code.includes('"identity_type": types.IdentityType.AGENT_IDENTITY,'));
  assert.ok(deploy?.code.includes('"GOOGLE_CLOUD_AGENT_ENGINE_ENABLE_TELEMETRY": "true",'));
});

test('register: one block per kind of destination, numbered 1, with the repeat line', () => {
  const step = stepOf(stepsFor({ mcpServers: 3, otherAgents: 1, apis: 2, modelMode: 'external-llm' }), 'register');
  assert.equal(step.title, 'Register 7 destinations');
  assert.equal(step.commands.length, 4);
  const [mcp, a2a, api, model] = step.commands;
  assert.ok(mcp?.code.includes('"<TOOL_SERVER_1_NAME>"') && mcp.code.includes('url="<TOOL_SERVER_1_URL>"'));
  assert.ok(mcp?.code.endsWith('# Repeat for each of your 3 tool servers.'));
  assert.ok(a2a?.code.includes('"<OTHER_AGENT_1_NAME>"') && a2a.code.includes('--agent-spec-type=a2a-agent-card'));
  assert.ok(api?.code.endsWith('# Repeat for each of your 2 outside APIs.'));
  assert.ok(model?.code.includes('"<OUTSIDE_MODEL_NAME>"'));
  assert.equal(stepOf(stepsFor({ mcpServers: 1 }), 'register').title, 'Register 1 destination');
});

test('deploy title follows identity and gateways', () => {
  assert.equal(stepOf(stepsFor({ callers: 'jobs' }), 'deploy').title, 'Create the agent with its own identity, behind its gateway');
  const both = stepOf(stepsFor(EVERYTHING), 'deploy');
  assert.equal(both.title, 'Create the agent with its own identity, behind its gateways');
  assert.ok(both.commands[0]?.sources.includes('gw-cmd-deploy-egress'));
  assert.ok(both.commands[0]?.sources.includes('gw-cmd-deploy-ingress'));
  assert.equal(stepOf(stepsFor({ criticality: 'tier3', mcpServers: 0, ov_identity: 'defer' }), 'deploy').title, 'Create the agent');
});

test('v2 alternative steps fire for Cloud Run, GKE, Outside GCP, non-ADK, and Secret Manager', () => {
  const crMulti = stepsFor({ host: 'cloudrun', criticality: 'tier1', creds: 'own' });
  assert.ok(ids(crMulti).includes('cloudrun-deploy'));
  assert.ok(ids(crMulti).includes('alb-armor-ingress'));
  assert.ok(ids(crMulti).includes('swp-egress'));
  assert.ok(ids(crMulti).includes('secret-manager'));
  assert.ok(ids(crMulti).includes('direct-armor'));
  assert.ok(ids(crMulti).includes('otlp-telemetry'));
  assert.ok(ids(crMulti).includes('genai-eval'));
  assert.ok(stepOf(crMulti, 'cloudrun-deploy').commands.some((c) => c.tool === 'gcloud' && c.code.includes('--regions=${REGION},')));
  const directArmor = stepOf(crMulti, 'direct-armor');
  assert.ok(directArmor.commands.some((c) => c.tool === 'rest' && c.code.includes(':sanitizeUserPrompt') && c.code.includes('"<REQUEST_BODY>"') && !c.code.includes('<<REQUEST_BODY>>')));
  assert.ok(stepOf(crMulti, 'register').commands.some((c) => c.tool === 'gcloud' && c.code.includes('agent-registry services create')));
  assert.ok(stepOf(crMulti, 'otlp-telemetry').commands.some((c) => c.file === 'otel.properties' && c.code.includes('https://telemetry.googleapis.com')));

  const gke = stepsFor({ host: 'gke', criticality: 'tier1' });
  assert.ok(ids(gke).includes('gke-ha-ingress'));
  assert.ok(stepOf(gke, 'gke-ha-ingress').sources.includes('ha-gke-mc-gateway'));
  assert.ok(stepOf(gke, 'register').commands.some((c) => c.tool === 'gcloud' && c.code.includes('agent-registry services create')));

  const ext = stepsFor({ host: 'other', creds: 'own' });
  assert.ok(ids(ext).includes('wif-external'));
  assert.ok(ids(ext).includes('apigee-gateway'));
  assert.ok(stepOf(ext, 'register').commands.some((c) => c.tool === 'gcloud' && c.code.includes('agent-registry services create')));

  const nonAdkRuntime = stepsFor({ host: 'runtime', framework: 'langgraph', creds: 'own' });
  assert.ok(ids(nonAdkRuntime).includes('secret-manager'));
  assert.ok(stepOf(nonAdkRuntime, 'secret-manager').commands.some((c) => c.tool === 'python' && c.code.includes('CLOUD_SQL_CREDENTIALS_SECRET')));
});

test('publish-ge: the registration call for ADK on Agent Runtime, a link for anything else', () => {
  const adk = stepOf(stepsFor({ callers: 'ge' }), 'publish-ge');
  assert.deepEqual(adk.commands.map((command) => command.tool), ['rest', 'none']);
  assert.ok(adk.commands[0]?.code.includes('"adkAgentDefinition"'));
  const other = stepOf(stepsFor({ callers: 'ge', framework: 'langgraph' }), 'publish-ge');
  assert.deepEqual(other.commands.map((command) => command.tool), ['none']);
  assert.ok(other.commands[0]?.code.startsWith('Register it as an A2A agent (Preview).'));
});

test('telemetry step appears only when the agent has to be set up to send records', () => {
  assert.ok(!ids(stepsFor()).includes('telemetry'));
  assert.equal(stepOf(stepsFor({ framework: 'langchain' }), 'telemetry').commands[0]?.tool, 'python');
  assert.ok(stepOf(stepsFor({ framework: 'langgraph' }), 'telemetry').commands[0]?.code.includes('enable_tracing=True'));
  assert.ok(ids(stepsFor({ framework: 'custom' })).includes('telemetry'));
  assert.ok(!ids(stepsFor({ framework: 'langgraph', ov_eval: 'defer' })).includes('telemetry'));
  assert.equal(PART_IDS.length, 9);
});

test('polish pass: direct Armor API, global MCP note, non-Runtime grant-data IAM, OTLP Python label, eval/secret prerequisites, gateway titles', () => {
  const direct = stepsFor({ region: 'europe-west4', sensitivity: 'regulated', ov_guardrails: 'opt2' });
  assert.ok(ids(direct).includes('direct-armor'));
  assert.ok(stepOf(direct, 'apis').commands.some((c) => c.code.includes('modelarmor.googleapis.com')));

  const defaultSteps = stepsFor();
  assert.equal(stepOf(defaultSteps, 'gateway-out').title, 'Create the egress gateway, watch-only');
  assert.equal(stepOf(defaultSteps, 'gateway-in').title, 'Create the ingress gateway');
  assert.equal(stepOf(defaultSteps, 'armor-attach').title, 'Attach Model Armor screening to the gateways');
  assert.equal(stepOf(defaultSteps, 'enforce').title, 'Switch the egress gateway from watch-only to enforcing');
  assert.ok(stepOf(defaultSteps, 'access-policy').commands.some((c) => c.tool === 'none' && c.sources.includes('reg-google-mcp-global') && c.code.includes("'global'")));
  assert.ok(stepOf(defaultSteps, 'genai-eval').commands.some((c) => c.tool === 'none' && c.sources.includes('eval-adk-env') && c.sources.includes('eval-sim-needs-version')));

  const rtSecret = stepsFor({ host: 'runtime', framework: 'langgraph', creds: 'own' });
  assert.ok(stepOf(rtSecret, 'secret-manager').commands.some((c) => c.sources.includes('rt-secret-same-project')));

  for (const host of ['cloudrun', 'gke', 'other']) {
    const s = stepsFor({ host, googleData: true, criticality: 'tier3' });
    const gd = stepOf(s, 'grant-data');
    assert.ok(gd, `grant-data present on ${host}`);
    assert.deepEqual(gd.parts, []);
    assert.equal(gd.commands[0]?.tool, 'none');
  }

  const otlp = stepOf(stepsFor({ host: 'cloudrun', framework: 'langgraph' }), 'otlp-telemetry');
  assert.ok(otlp.commands.some((c) => c.file === 'otel.properties' && c.code.includes('OTEL_EXPORTER_OTLP_ENDPOINT')));
  assert.ok(otlp.commands.some((c) => c.tool === 'none' && c.code.includes('Java/JVM')));
});

test('v3 enterprise workbench steps: KMS/EKM, HashiCorp Vault BYO, Okta/Entra IdP, Provisioned Throughput, Memory Bank, Sandbox, RAG, SIEM, and OSS Eval', () => {
  const fullV3 = stepsFor({
    encryption: 'cmek',
    secretsStack: 'hashicorp-vault',
    idpStack: 'byo-idp',
    modelMode: 'gemini-pt',
    memoryMode: 'memory-bank',
    ragMode: 'rag-engine',
    allowPreview: true,
    sandbox: true,
    privateDest: true,
    vpcsc: true,
    siemStack: 'byo-siem',
    evalStack: 'hybrid-eval',
  });
  for (const id of V3_STEP_IDS.filter((id) => id !== 'multiregion-failover')) assert.ok(ids(fullV3).includes(id), `v3 step ${id} fires`);
  assert.ok(ids(stepsFor({ ...EVERYTHING, multiRegion: 'multi' })).includes('multiregion-failover'), 'v3 step multiregion-failover fires');
  assert.ok(stepOf(fullV3, 'kms-ekm-key').commands[0]?.code.includes('Customer-Managed Encryption Key (CMEK'));
  const ekmOnly = stepsFor({ encryption: 'ekm', secretsStack: 'gcp-native' });
  assert.ok(stepOf(ekmOnly, 'kms-ekm-key').commands[0]?.code.includes('Fortanix, Futurex, or Thales'));
  assert.equal(stepOf(fullV3, 'hashicorp-vault').commands[0]?.tool, 'none');
  assert.ok(stepOf(fullV3, 'hashicorp-vault').commands[0]?.code.includes('not in Google Cloud docs'));
  assert.equal(stepOf(fullV3, 'byo-idp-federation').commands[0]?.tool, 'none');
  assert.equal(stepOf(fullV3, 'provisioned-throughput').commands[0]?.tool, 'none');
  assert.ok(stepOf(fullV3, 'memory-sessions').commands.some((c) => c.code.includes('VertexAiMemoryBankService')));
  assert.ok(stepOf(fullV3, 'sandbox-env').commands.some((c) => c.tool === 'gcloud' && c.code.includes('sandbox-egress-nat')));
  assert.ok(stepOf(fullV3, 'byo-siem-export').commands.some((c) => c.tool === 'none' && c.code.includes('Splunk HEC')));

  const extDr = stepsFor({ memoryMode: 'external-dr', host: 'runtime', criticality: 'tier1' });
  assert.equal(stepOf(extDr, 'memory-sessions').commands[0]?.tool, 'none');
  assert.ok(stepOf(extDr, 'memory-sessions').commands[0]?.sources.includes('ha-spanner-sla'));

  // Auth Manager covers ADK creds cleanly without emitting a redundant Secret Manager step, unless external-llm needs its own API key.
  const authOnly = stepsFor({ host: 'runtime', framework: 'adk', creds: 'own', allowPreview: false });
  assert.ok(ids(authOnly).includes('auth-provider'));
  assert.ok(!ids(authOnly).includes('secret-manager'));
  const authPlusExtModel = stepsFor({ host: 'runtime', framework: 'adk', creds: 'own', modelMode: 'external-llm', allowPreview: false });
  assert.ok(ids(authPlusExtModel).includes('auth-provider'));
  assert.ok(ids(authPlusExtModel).includes('secret-manager'));
});

test('v3.3 accuracy fixes & RAG grounding: GKE ingress, Cloud Run/GKE identity flags, promoted memory pillar, gated network, suppressed host telemetry, rag-grounding', () => {
  // #217 #2: GKE alb-armor-ingress avoids Cloud Run serverless NEGs.
  const gkeIngress = stepOf(stepsFor({ host: 'gke', criticality: 'tier2' }), 'alb-armor-ingress');
  assert.ok(gkeIngress.commands.some((c) => c.code.includes('GKE Ingress or GKE Gateway')));
  assert.ok(!gkeIngress.sources.includes('ha-alb-serverless-neg'));
  const crIngress = stepOf(stepsFor({ host: 'cloudrun', criticality: 'tier2' }), 'alb-armor-ingress');
  assert.ok(crIngress.sources.includes('ha-alb-serverless-neg'));

  // #217 #3: Cloud Run Custom SA & GKE WIF omit Agent Identity flags/annotations while keeping Registry flags/labels.
  const crCustomSa = stepOf(stepsFor({ host: 'cloudrun', mcpServers: 1 }), 'cloudrun-deploy');
  assert.ok(crCustomSa.commands.some((c) => c.code.includes('--functional-type=agent')));
  assert.ok(!crCustomSa.commands.some((c) => c.code.includes('--identity-type=agent-identity')));
  const crAgentId = stepOf(stepsFor({ host: 'cloudrun', mcpServers: 1, ov_identity: 'opt2' }), 'cloudrun-deploy');
  assert.ok(crAgentId.commands.some((c) => c.code.includes('--identity-type=agent-identity')));
  assert.ok(crAgentId.commands.some((c) => c.code.includes('--functional-type=agent')));

  const gkeWif = stepOf(stepsFor({ host: 'gke', mcpServers: 1 }), 'deploy');
  assert.ok(gkeWif.commands.some((c) => c.code.includes('registry.gke.io/functional-type: "AGENT"')));
  assert.ok(!gkeWif.commands.some((c) => c.code.includes('iam.gke.io/spiffe-identity-type: agent-identity')));
  const gkeAgentId = stepOf(stepsFor({ host: 'gke', mcpServers: 1, ov_identity: 'opt2' }), 'deploy');
  assert.ok(gkeAgentId.commands.some((c) => c.code.includes('iam.gke.io/spiffe-identity-type: agent-identity')));
  assert.ok(gkeAgentId.commands.some((c) => c.code.includes('registry.gke.io/functional-type: "AGENT"')));

  // #217 #4: Multi-region Runtime promoting mem-external-spanner drives memory-sessions title & commands.
  const promotedMem = stepOf(stepsFor({ host: 'runtime', criticality: 'tier1', memoryMode: 'sessions' }), 'memory-sessions');
  assert.equal(promotedMem.title, 'Provision multi-region Cloud Spanner or Firestore state store');
  assert.equal(promotedMem.commands[0]?.tool, 'none');
  assert.ok(promotedMem.commands[0]?.sources.includes('ha-spanner-sla'));

  // #217 #5: Sandbox with deferred egress gateway suppresses gateway network step.
  const sandboxNoGw = stepsFor({ sandbox: true, privateDest: true, ov_gateway: 'defer' });
  assert.ok(ids(sandboxNoGw).includes('sandbox-env'));
  assert.ok(!ids(sandboxNoGw).includes('network'));

  // #217 #12: Non-Runtime hosts with otlp-telemetry active suppress redundant telemetry step.
  for (const host of /** @type {const} */ (['cloudrun', 'gke', 'other'])) {
    const s = stepsFor({ host, framework: 'langgraph', evalMode: 'offline' });
    assert.ok(ids(s).includes('otlp-telemetry'), `${host} includes otlp-telemetry`);
    assert.ok(!ids(s).includes('telemetry'), `${host} suppresses redundant telemetry`);
  }

  // rag-grounding across all 4 active modes.
  const ragEngine = stepOf(stepsFor({ ragMode: 'rag-engine', allowPreview: true }), 'rag-grounding');
  assert.ok(ragEngine.commands.some((c) => c.tool === 'python' && c.code.includes('genai_types.VertexRagStore')));
  assert.ok(ragEngine.commands.some((c) => c.tool === 'none' && c.code.includes('RagManagedDb')));

  const ragSearch = stepOf(stepsFor({ ragMode: 'vertex-ai-search' }), 'rag-grounding');
  assert.equal(ragSearch.commands[0]?.tool, 'none');
  assert.ok(ragSearch.commands[0]?.code.includes('roles/discoveryengine.viewer'));

  const ragWeb = stepOf(stepsFor({ ragMode: 'google-search' }), 'rag-grounding');
  assert.equal(ragWeb.commands[0]?.tool, 'none');
  assert.ok(ragWeb.commands[0]?.code.includes('public web knowledge'));

  const ragByo = stepOf(stepsFor({ ragMode: 'byo-vector' }), 'rag-grounding');
  assert.equal(ragByo.commands[0]?.tool, 'none');
  assert.ok(ragByo.commands[0]?.code.includes('AlloyDB ScaNN'));
});

test('Batch 2 coherence fixes (F-01, F-05, F-12, F-19)', () => {
  // F-01: Cloud Run with Custom SA (!has identity) never emits --identity-type=agent-identity, and access-policy/enforce require identity.
  const crNoId = stepsFor({ host: 'cloudrun', ov_gateway: 'opt3', allowPreview: true, creds: 'own' });
  const crDeployNoId = stepOf(crNoId, 'cloudrun-deploy');
  assert.ok(!crDeployNoId.commands.some((c) => c.code.includes('--identity-type=agent-identity')));
  assert.ok(!ids(crNoId).includes('access-policy'));
  assert.ok(!ids(crNoId).includes('enforce'));

  const crWithId = stepsFor({ host: 'cloudrun', ov_gateway: 'opt3', ov_identity: 'opt2', allowPreview: true, creds: 'own' });
  assert.ok(stepOf(crWithId, 'cloudrun-deploy').commands.some((c) => c.code.includes('--identity-type=agent-identity')));

  // F-05: secret-manager fires when modelMode === 'external-llm' even if creds === 'none'.
  for (const host of /** @type {const} */ (['cloudrun', 'gke', 'other', 'runtime'])) {
    const extLlmNoCreds = stepsFor({ host, modelMode: 'external-llm', creds: 'none' });
    assert.ok(ids(extLlmNoCreds).includes('secret-manager'), `${host} includes secret-manager for external-llm with creds=none`);
  }

  // F-12: ov_* = 'defer' suppresses pillar-owned steps cleanly.
  const deferId = stepsFor({ host: 'other', ov_identity: 'defer', idpStack: 'byo-idp', googleData: true });
  assert.ok(!ids(deferId).includes('wif-external'));
  assert.ok(!ids(deferId).includes('byo-idp-federation'));
  assert.ok(!ids(deferId).includes('grant-data'));

  const deferSecrets = stepsFor({ host: 'cloudrun', secretsStack: 'hashicorp-vault', ov_secrets: 'defer', encryption: 'cmek', memoryMode: 'stateless' });
  assert.ok(!ids(deferSecrets).includes('hashicorp-vault'));
  assert.ok(!ids(deferSecrets).includes('secret-manager'));
  assert.ok(ids(deferSecrets).includes('kms-ekm-key'));

  const deferTools = stepsFor({ host: 'runtime', sandbox: true, ov_tools: 'defer', mcpServers: 0 });
  assert.ok(!ids(deferTools).includes('sandbox-env'));
  assert.ok(!ids(deferTools).includes('rag-grounding'));

  // F-19: Cloud Run/GKE enable agentregistry API when registering without gateway, and Runtime vertex-ai-search surfaces discoveryengine allowlist hint.
  for (const host of /** @type {const} */ (['cloudrun', 'gke'])) {
    const crApis = stepOf(stepsFor({ host, mcpServers: 1 }), 'apis');
    assert.ok(crApis.commands.some((c) => c.code.includes('agentregistry.googleapis.com')), `${host} enables agentregistry API`);
  }
  const rtSearch = stepsFor({ host: 'runtime', ragMode: 'vertex-ai-search' });
  assert.ok(stepOf(rtSearch, 'access-policy').commands.some((c) => c.code.includes('Discovery Engine API')));
  assert.ok(stepOf(rtSearch, 'rag-grounding').commands.some((c) => c.code.includes('Discovery Engine API')));
  const rtSearchVpcsc = stepsFor({ host: 'runtime', ragMode: 'vertex-ai-search', vpcsc: true });
  assert.ok(stepOf(rtSearchVpcsc, 'access-policy').commands.some((c) => c.code.includes('discoveryengine.googleapis.com')));
  assert.ok(stepOf(rtSearchVpcsc, 'rag-grounding').commands.some((c) => c.code.includes('discoveryengine.googleapis.com')));
});

test('v3.5 steps: byo-vector-external and evalStack (byo-oss-eval / hybrid-eval)', () => {
  // byo-vector-external: activates secret-manager even when creds=none, registers endpoint when registry is active, and surfaces external vector guidance.
  const extVec = stepsFor({ host: 'cloudrun', ragMode: 'byo-vector-external', creds: 'none', mcpServers: 0 });
  assert.ok(ids(extVec).includes('secret-manager'));
  const extVecRag = stepOf(extVec, 'rag-grounding');
  assert.equal(extVecRag.title, 'Connect external vector database (Pinecone / Weaviate / Qdrant / Atlas)');
  assert.ok(extVecRag.commands[0]?.code.includes('Pinecone'));
  const extVecReg = stepOf(stepsFor({ host: 'runtime', ragMode: 'byo-vector-external', mcpServers: 1 }), 'register');
  assert.ok(extVecReg.commands.some((c) => c.code.includes('EXT_VECTOR_DB_NAME')));

  // evalStack = byo-oss-eval emits oss-eval-ci without genai-eval.
  const ossEval = stepsFor({ evalStack: 'byo-oss-eval', evalMode: 'offline' });
  assert.ok(ids(ossEval).includes('oss-eval-ci'));
  assert.ok(!ids(ossEval).includes('genai-eval'));
  const ossStep = stepOf(ossEval, 'oss-eval-ci');
  assert.ok(ossStep.commands.some((c) => c.tool === 'python' && c.code.includes('ragas_evaluate')));
  assert.ok(ossStep.commands.some((c) => c.tool === 'none' && c.code.includes('RAGAS, DeepEval')));

  // evalStack = hybrid-eval emits both genai-eval and oss-eval-ci, and ov_eval=defer suppresses both.
  const hybrid = stepsFor({ host: 'cloudrun', evalStack: 'hybrid-eval', evalMode: 'online-offline' });
  assert.ok(ids(hybrid).includes('genai-eval'));
  assert.ok(ids(hybrid).includes('oss-eval-ci'));
  assert.ok(ids(hybrid).includes('otlp-telemetry'));

  const deferredEval = stepsFor({ evalStack: 'hybrid-eval', evalMode: 'offline', ov_eval: 'defer' });
  assert.ok(!ids(deferredEval).includes('oss-eval-ci'));
  assert.ok(!ids(deferredEval).includes('genai-eval'));
});

test('v3.6 holistic fixes (#4, #5, #6): vpcsc-perimeter before deploy, dual-region failover & titles, direct Model Armor fail-closed reminder', () => {
  // #5: vpcsc: true emits vpcsc-perimeter with fixedAtCreate: true strictly BEFORE deploy/cloudrun-deploy/gateways.
  for (const host of /** @type {const} */ (['runtime', 'cloudrun', 'gke', 'other'])) {
    const steps = stepsFor({ host, vpcsc: true, sensitivity: 'regulated', privateDest: true, mcpServers: 1 });
    const order = ids(steps);
    const vpcscStep = stepOf(steps, 'vpcsc-perimeter');
    assert.equal(vpcscStep.fixedAtCreate, true);
    assert.ok(vpcscStep.sources.includes('vpcsc-runtime-before-deploy'));
    const deployId = host === 'cloudrun' ? 'cloudrun-deploy' : 'deploy';
    assert.ok(order.indexOf('vpcsc-perimeter') < order.indexOf(deployId), `${host}: vpcsc-perimeter before ${deployId}`);
    if (order.includes('gateway-out')) assert.ok(order.indexOf('vpcsc-perimeter') < order.indexOf('gateway-out'));
    if (order.includes('gateway-in')) assert.ok(order.indexOf('vpcsc-perimeter') < order.indexOf('gateway-in'));
  }

  // #6: multiRegionActive: true emits multiregion-failover with primary & secondary regions and clarifies regional steps repeat in both regions.
  const rtMr = stepsFor({ host: 'runtime', region: 'us-central1', criticality: 'tier1', multiRegion: 'multi', sensitivity: 'regulated', creds: 'own' });
  const rtOrder = ids(rtMr);
  const failoverRt = stepOf(rtMr, 'multiregion-failover');
  assert.ok(rtOrder.indexOf('deploy') < rtOrder.indexOf('multiregion-failover'));
  assert.ok(rtOrder.indexOf('multiregion-failover') < rtOrder.indexOf('verify'));
  assert.ok(failoverRt.commands.some((c) => c.code.includes('us-central1') && c.code.includes('us-east1')));
  for (const regId of /** @type {const} */ (['armor-template', 'gateway-out', 'gateway-in', 'auth-provider', 'deploy'])) {
    const s = stepOf(rtMr, regId);
    assert.ok(s.title.includes('repeat in both primary us-central1 and standby us-east1'), `${regId} title clarifies dual-region`);
    assert.ok(!s.title.toLowerCase().includes('once for the project'), `${regId} avoids single-region phrasing`);
    assert.ok(s.commands.some((c) => c.code.includes('us-central1') && c.code.includes('us-east1')), `${regId} notes mention both regions`);
  }
  for (const host of /** @type {const} */ (['cloudrun', 'gke', 'other'])) {
    const mrSteps = stepsFor({ host, region: 'europe-west1', criticality: 'tier1', multiRegion: 'multi' });
    const f = stepOf(mrSteps, 'multiregion-failover');
    assert.ok(f.commands[0]?.code.includes('europe-west1') && f.commands[0]?.code.includes('europe-west4'));
  }

  // #4: Native Gemini behind Agent Gateway Model Armor emits fail-closed direct Model Armor REST reminder on armor-template and deploy.
  const nativeReg = stepsFor({ host: 'runtime', modelMode: 'gemini-payg', sensitivity: 'regulated', untrusted: false });
  for (const sid of /** @type {const} */ (['armor-template', 'deploy'])) {
    const s = stepOf(nativeReg, sid);
    assert.ok(
      s.commands.some((c) => c.code.includes('sanitizeUserPrompt') && c.code.includes('sanitizeModelResponse') && c.code.includes('fail-closed')),
      `${sid} includes direct Model Armor fail-closed reminder`,
    );
  }
  const extModel = stepsFor({ host: 'runtime', modelMode: 'external-llm', sensitivity: 'regulated' });
  assert.ok(!stepOf(extModel, 'armor-template').commands.some((c) => c.code.includes('sanitizeUserPrompt')));
});

test('v3.6.1 fixes (Findings #3 & #4): enforce & regional steps plural dual-region wording and dynamic memory-sessions reasons', () => {
  // Finding #3: enforce & all regional steps under multiRegionActive use plural/dual-region wording + repeat notes.
  const baseMr = {
    host: /** @type {const} */ ('runtime'),
    region: 'us-central1',
    criticality: /** @type {const} */ ('tier1'),
    multiRegion: /** @type {const} */ ('multi'),
    creds: /** @type {const} */ ('own'),
    googleData: true,
    sandbox: true,
    privateDest: true,
    sensitivity: /** @type {const} */ ('regulated'),
    actions: /** @type {const} */ ('write'),
    enableGovernance: true,
    allowPreview: true,
    mcpServers: 1,
  };
  const mrAuth = stepsFor({ ...baseMr, encryption: 'google-managed' });
  for (const regId of /** @type {const} */ ([
    'network',
    'armor-template',
    'gateway-out',
    'gateway-in',
    'armor-attach',
    'auth-provider',
    'deploy',
    'auth-binding',
    'governance-engine',
    'governance-policy',
    'enforce',
  ])) {
    const s = stepOf(mrAuth, regId);
    assert.equal(s.locationScope, 'per-region', `${regId} locationScope is per-region`);
    assert.ok(s.title.includes('repeat in both primary us-central1 and standby us-east1'), `${regId} dual-region title`);
    assert.ok(s.commands.some((c) => c.code.includes('us-central1') && c.code.includes('us-east1')), `${regId} dual-region command note`);
  }
  assert.equal(stepOf(mrAuth, 'sandbox-env').locationScope, 'once', 'non-VPC-SC/non-CMEK US sandbox runs once in us multi-region');
  const mrVpcscSandbox = stepOf(stepsFor({ ...baseMr, vpcsc: true, encryption: 'google-managed' }), 'sandbox-env');
  assert.equal(mrVpcscSandbox.locationScope, 'per-region', 'VPC-SC sandbox runs per-region');
  assert.ok(mrVpcscSandbox.title.includes('repeat in both primary us-central1 and standby us-east1'));
  const mrEkm = stepsFor({ ...baseMr, encryption: 'ekm' });
  for (const regId of /** @type {const} */ (['kms-ekm-key', 'secret-manager'])) {
    const s = stepOf(mrEkm, regId);
    assert.ok(s.title.includes('repeat in both primary us-central1 and standby us-east1'), `${regId} EKM dual-region title`);
    assert.ok(s.commands.some((c) => c.code.includes('us-central1') && c.code.includes('us-east1')), `${regId} EKM dual-region command note`);
  }
  const enforceMr = stepOf(mrAuth, 'enforce');
  assert.ok(enforceMr.title.includes('gateways'), 'enforce uses plural gateways in multi-region mode');
  assert.ok(enforceMr.why.includes('primary and standby egress gateways'));

  // Finding #4: dynamic memory-sessions reason reflects resolved memory option cleanly.
  const spannerMem = stepOf(stepsFor({ host: 'runtime', criticality: 'tier1', memoryMode: 'memory-bank' }), 'memory-sessions');
  assert.ok(spannerMem.why.includes('Cloud Spanner or Firestore durable state'));
  assert.ok(!spannerMem.why.includes('Sessions') && !spannerMem.why.includes('Memory Bank'));

  const bankMem = stepOf(stepsFor({ host: 'runtime', criticality: 'tier2', memoryMode: 'memory-bank' }), 'memory-sessions');
  assert.equal(bankMem.why, 'Creates managed Agent Platform Sessions and long-term Memory Bank in the agent region.');

  const sesMem = stepOf(stepsFor({ host: 'runtime', criticality: 'tier2', memoryMode: 'sessions' }), 'memory-sessions');
  assert.equal(sesMem.why, 'Creates managed Agent Platform Sessions for short-term conversation state.');
});

test('v3.6.2 catches: project-scoped register, no Model Armor URLs on unrelated steps, and kms-ekm-key grammar', () => {
  const mrEkm = stepsFor({
    host: 'runtime',
    region: 'us-central1',
    criticality: 'tier1',
    multiRegion: 'multi',
    encryption: 'ekm',
    googleData: true,
    mcpServers: 1,
  });
  const mrCmek = stepsFor({
    host: 'runtime',
    region: 'us-central1',
    criticality: 'tier1',
    multiRegion: 'multi',
    encryption: 'cmek',
    googleData: true,
    mcpServers: 1,
  });
  for (const steps of [mrEkm, mrCmek]) {
    const reg = stepOf(steps, 'register');
    assert.ok(!reg.title.includes('repeat in both'), 'register stays project-level without repeat-in-both');
    assert.ok(reg.why.includes('global location'));
    assert.ok(reg.commands.some((c) => c.code.includes('global Agent Registry location')));
    assert.ok(stepOf(steps, 'kms-ekm-key').why.includes('keys are configured'));
    for (const sid of /** @type {const} */ (['kms-ekm-key', 'register', 'access-policy', 'grant-data', 'enforce'])) {
      const s = stepOf(steps, sid);
      for (const c of s.commands) {
        assert.ok(!c.url.includes('configure-model-armor'), `${sid} command URL must not reference configure-model-armor`);
      }
      for (const src of s.sources) {
        const entry = SOURCES[src];
        if (entry?.kind === 'doc') {
          assert.ok(!entry.url.includes('configure-model-armor'), `${sid} source ${src} must not reference configure-model-armor`);
        }
      }
    }
  }
});

test('v3.6.3 critic audit fixes (#325 #1-#6): global access-policy, principalSet grant-data, scoped multiregion-failover & rag-grounding URLs, copy polish', () => {
  const mrRt = stepsFor({
    host: 'runtime',
    region: 'us-central1',
    criticality: 'tier1',
    multiRegion: 'multi',
    googleData: true,
    ragMode: 'vertex-ai-search',
    vpcsc: false,
  });

  // #1 access-policy: global policy once + bind both gateways (never repeat in both).
  const ap = stepOf(mrRt, 'access-policy');
  assert.equal(ap.title, 'Create global access policy and bind both gateways');
  assert.ok(!ap.title.includes('repeat in both'));
  assert.ok(ap.commands.some((c) => c.code.includes('us-central1') && c.code.includes('us-east1')));

  // #2 grant-data: aligns with project-wide principalSet:// on multi-region Runtime.
  const gd = stepOf(mrRt, 'grant-data');
  assert.equal(gd.title, 'Grant data access via project-wide agent principalSet');
  assert.ok(!gd.title.includes('repeat in both'));
  assert.ok(gd.why.includes('principalSet'));
  assert.ok(gd.commands.some((c) => c.code.includes('principalSet://')));

  // #3 multiregion-failover: zero leaked Apigee/GKE/ALB URLs on plans where they do not apply.
  const crMr = stepOf(stepsFor({ host: 'cloudrun', criticality: 'tier1', multiRegion: 'multi', memoryMode: 'stateless' }), 'multiregion-failover');
  assert.ok(!crMr.sources.includes('ha-apigee-sla'));
  assert.ok(!crMr.sources.includes('ha-gke-mc-gateway'));
  assert.ok(!crMr.sources.includes('ha-spanner-sla'));
  const gkeMr = stepOf(stepsFor({ host: 'gke', criticality: 'tier1', multiRegion: 'multi', memoryMode: 'stateless' }), 'multiregion-failover');
  assert.ok(gkeMr.sources.includes('ha-gke-mc-gateway'));
  assert.ok(!gkeMr.sources.includes('ha-alb-serverless-neg'));
  assert.ok(!gkeMr.sources.includes('ha-apigee-sla'));
  const apigeeMr = stepOf(stepsFor({ host: 'other', ov_gateway: 'opt1', criticality: 'tier1', multiRegion: 'multi', memoryMode: 'stateless' }), 'multiregion-failover');
  assert.ok(apigeeMr.sources.includes('ha-apigee-sla'));
  assert.ok(!apigeeMr.sources.includes('ha-gke-mc-gateway'));
  const directOtherMr = stepOf(stepsFor({ host: 'other', ov_gateway: 'opt3', ov_guardrails: 'opt1', ov_tools: 'opt1', criticality: 'tier1', multiRegion: 'multi', memoryMode: 'stateless' }), 'multiregion-failover');
  assert.ok(!directOtherMr.sources.includes('ha-apigee-sla'));

  // #4 rag-grounding: removes mem-vs-rag and scopes sources to ragMode.
  for (const ragMode of /** @type {const} */ (['vertex-ai-search', 'rag-engine', 'google-search', 'byo-vector', 'byo-vector-external'])) {
    const ragStep = stepOf(stepsFor({ ragMode, allowPreview: true, vpcsc: false }), 'rag-grounding');
    assert.ok(!ragStep.sources.includes('mem-vs-rag'), `${ragMode} excludes mem-vs-rag`);
    assert.ok(!ragStep.sources.includes('rag-search-vpcsc'), `${ragMode} excludes rag-search-vpcsc when vpcsc=false`);
  }

  // #5 access-policy when vpcsc=false never leaks rag-search-vpcsc.
  assert.ok(!ap.sources.includes('rag-search-vpcsc'));

  // #6 & P2-2 deploy.* registry phrasing & secret-manager.why never mentions Auth Manager unless auth is in the plan.
  const crReg = stepOf(stepsFor({ host: 'cloudrun', mcpServers: 1 }), 'cloudrun-deploy');
  assert.ok(crReg.commands.some((c) => c.code.includes('to register it in Agent Registry')));
  const crSec = stepOf(stepsFor({ host: 'cloudrun', creds: 'own' }), 'secret-manager');
  assert.ok(!crSec.why.includes('Auth Manager'));
  const rtSecNoAuth = stepOf(stepsFor({ host: 'runtime', framework: 'langgraph', creds: 'own' }), 'secret-manager');
  assert.ok(!rtSecNoAuth.why.includes('Auth Manager'));
  const rtSecEkm = stepOf(stepsFor({ host: 'runtime', creds: 'own', encryption: 'ekm' }), 'secret-manager');
  assert.ok(!rtSecEkm.why.includes('Auth Manager'));
  const rtSecWithAuth = stepOf(stepsFor({ host: 'runtime', creds: 'own', modelMode: 'external-llm', allowPreview: true }), 'secret-manager');
  assert.ok(rtSecWithAuth.why.includes('Auth Manager'));
});

test('v3.8 AuthN & AuthZ notes (authzModel: user-obo / hitl-policy / agent-rbac)', () => {
  // user-obo on Runtime + Agent Search and BYO Vector
  const oboSearch = stepsFor({ host: 'runtime', authzModel: 'user-obo', creds: 'user', googleData: true, ragMode: 'vertex-ai-search' });
  const gdObo = stepOf(oboSearch, 'grant-data');
  assert.ok(gdObo.why.includes('On-Behalf-Of (OBO)'));
  assert.ok(gdObo.commands.some((c) => c.code.includes('avoid broad agent-identity data grants')));
  assert.ok(gdObo.sources.includes('c-authz-obo-acl') && gdObo.sources.includes('id-three-identities'));

  const ragOboSearch = stepOf(oboSearch, 'rag-grounding');
  assert.ok(ragOboSearch.why.includes('Access Control Lists (ACLs)'));
  assert.ok(ragOboSearch.commands.some((c) => c.code.includes('workforce identity Access Control Lists (ACLs)')));

  for (const ragMode of /** @type {const} */ (['rag-engine', 'byo-vector', 'byo-vector-external'])) {
    const ragGap = stepOf(stepsFor({ host: 'cloudrun', authzModel: 'user-obo', creds: 'user', ragMode, allowPreview: true }), 'rag-grounding');
    assert.ok(ragGap.commands.some((c) => c.code.includes('Row-Level Security (RLS)')), `${ragMode} mentions RLS`);
    assert.ok(ragGap.sources.includes('c-authz-obo-acl'));
  }

  // hitl-policy emits ToolConfirmation / HITL confirmation guidance across all hosts and governance-policy
  for (const host of /** @type {const} */ (['runtime', 'cloudrun', 'gke', 'other'])) {
    const hitlSteps = stepsFor({ host, authzModel: 'hitl-policy', actions: 'write', sensitivity: 'regulated', enableGovernance: true, allowPreview: true });
    const deployId = host === 'cloudrun' ? 'cloudrun-deploy' : 'deploy';
    const dStep = stepOf(hitlSteps, deployId);
    assert.ok(dStep.commands.some((c) => c.code.includes('ToolConfirmation') && c.code.includes('LangGraph interrupt()')), `${host} ${deployId} HITL note`);
    assert.ok(dStep.sources.includes('c-authz-hitl-code') && dStep.sources.includes('c-hitl-write'));
    if (host === 'runtime') {
      const gp = stepOf(hitlSteps, 'governance-policy');
      assert.ok(gp.why.includes('Human-in-the-Loop (HITL)'));
      assert.ok(gp.commands.some((c) => c.code.includes('ToolConfirmation')));
    }
  }

  // agent-rbac default omits OBO and HITL notes
  const rbac = stepsFor({ host: 'runtime', authzModel: 'agent-rbac', actions: 'write', sensitivity: 'regulated', enableGovernance: true, allowPreview: true });
  assert.ok(!stepOf(rbac, 'deploy').commands.some((c) => c.code.includes('ToolConfirmation')));
  assert.ok(!stepOf(rbac, 'grant-data').commands.some((c) => c.code.includes('avoid broad agent-identity data grants')));
});

test('v3.9 accuracy & neutral placeholders: Cloud Run + EKM secret-manager, off-Runtime OBO note, and empty project/agent fallback', () => {
  // #390 P0 #2: Cloud Run + EKM + creds=none still emits secret-manager.
  const crEkm = stepsFor({
    criticality: 'tier1',
    framework: 'langgraph',
    host: 'cloudrun',
    encryption: 'ekm',
    creds: 'none',
    allowPreview: false,
  });
  assert.ok(ids(crEkm).includes('secret-manager'));

  // #390 Part 2 #4: Off-Runtime user-obo does not claim Auth Manager 3LO runs on that host.
  const crObo = stepOf(stepsFor({ host: 'cloudrun', authzModel: 'user-obo', creds: 'user', googleData: true }), 'grant-data');
  assert.ok(crObo.commands.some((c) => c.code.includes('does not run on Cloud Run')));

  // Neutral placeholders when project or agent is empty string.
  const emptyNames = stepsFor({ project: '', agent: '' });
  const deployCmd = stepOf(emptyNames, 'deploy').commands[0];
  assert.ok(deployCmd?.code.includes('project="your-project-id"'));
  assert.ok(deployCmd?.code.includes('your-agent-name-egress'));

  // Continuous Online Trace Eval + CI/CD emits the async ~10m monitor, alert metric, and P4SA restriction note.
  const onlineSteps = stepsFor({ evalMode: 'online-offline', evalStack: 'adk-eval' });
  const onlineEval = stepOf(onlineSteps, 'genai-eval');
  assert.ok(onlineEval.commands.some((c) => c.code.includes('aiplatform.googleapis.com/online_evaluator/scores') && c.code.includes('P4SA')));
  const offlineEval = stepOf(stepsFor({ evalMode: 'offline', evalStack: 'adk-eval' }), 'genai-eval');
  assert.ok(!offlineEval.commands.some((c) => c.code.includes('OnlineEvaluator')));
  assert.ok(!ids(stepsFor({ evalMode: 'online-offline', evalStack: 'byo-oss-eval' })).includes('genai-eval'));
});

test('v3.9 peer-feedback addendum (#409): failover health, egress Google API wording, floor settings, store guidance, and dual-region PT', () => {
  const tier1Multi = stepsFor({
    criticality: 'tier1',
    host: 'runtime',
    framework: 'adk',
    region: 'us-central1',
    multiRegion: 'multi',
    googleData: true,
    modelMode: 'gemini-payg',
    sensitivity: 'regulated',
    creds: 'own',
  });
  const failover = stepOf(tier1Multi, 'multiregion-failover');
  assert.ok(failover.commands.some((c) => c.code.includes('minimum instances') && c.code.includes('outlier detection') && c.code.includes('HTTP 5xx')));
  assert.ok(!failover.commands.some((c) => /hybrid NEG|PSC NEG/i.test(c.code)));

  const access = stepOf(tier1Multi, 'access-policy');
  assert.ok(access.commands.some((c) => /allowlist every Google API host the agent calls/i.test(c.code) && c.code.includes('watch-only mode')));

  const armor = stepOf(tier1Multi, 'armor-attach');
  assert.ok(armor.commands.some((c) => c.code.includes('scan text only') && c.code.includes('INSPECT_ONLY')));

  const mem = stepOf(tier1Multi, 'memory-sessions');
  assert.ok(mem.commands.some((c) => c.code.includes('FirestoreSessionService') && c.code.includes('nam5') && c.code.includes('nam3')));

  const dualPt = stepOf(stepsFor({ criticality: 'tier1', multiRegion: 'multi', modelMode: 'gemini-pt' }), 'provisioned-throughput');
  assert.ok(dualPt.commands.some((c) => c.code.includes('primary us-central1 and standby us-east1') && c.code.includes('us or eu multi-region PT')));
});

test('v3.9 close-out (#430): RAG Engine blocked suppression, auth-provider regional endpoint caveat, and Cloud Armor / ALB step parity', () => {
  // 1. No Create Vertex AI RAG Engine corpus step when RAG Engine is unsupported or Preview-blocked in the region.
  assert.ok(!ids(stepsFor({ region: 'asia-southeast2', ragMode: 'rag-engine' })).includes('rag-grounding'));
  assert.ok(!ids(stepsFor({ region: 'us-east1', ragMode: 'rag-engine', allowPreview: false })).includes('rag-grounding'));
  assert.ok(ids(stepsFor({ region: 'us-central1', ragMode: 'rag-engine', allowPreview: true })).includes('rag-grounding'));

  // 2. auth-provider --location regional endpoint support caveat outside us-*/us/eu.
  const euAuth = stepOf(stepsFor({ region: 'europe-west4', creds: 'user', authzModel: 'user-obo' }), 'auth-provider');
  assert.ok(euAuth.commands.some((c) => c.code.includes('Regional endpoint support is No in') || c.code.includes('Regional endpoint support is No')));
  assert.ok(euAuth.sources.includes('id-regional-endpoints'));
  const usAuth = stepOf(stepsFor({ region: 'us-central1', creds: 'user', authzModel: 'user-obo', multiRegion: 'single' }), 'auth-provider');
  assert.ok(!usAuth.commands.some((c) => c.code.includes('Regional endpoint support is No')));

  // 3. alb-armor-ingress fires whenever Cloud Armor / Global ALB render (Plans 04, 09, 10, 11) and omits GE on Runtime.
  const plan04 = stepsFor({ criticality: 'tier1', framework: 'crewai', host: 'other', modelMode: 'external-llm', memoryMode: 'external-dr', apis: 2, creds: 'own', actionClass: 'write', sensitivity: 'personal', allowPreview: false, idpStack: 'byo-idp', siemStack: 'byo-siem' });
  const plan09 = stepsFor({ criticality: 'tier1', framework: 'crewai', host: 'other', ragMode: 'byo-vector-external', apis: 1, creds: 'user', authzModel: 'user-obo', idpStack: 'byo-idp', ov_gateway: 'opt1' });
  const plan10 = stepsFor({ criticality: 'tier1', ragMode: 'google-search', mcpServers: 1, creds: 'user', authzModel: 'user-obo' });
  const plan10Single = stepsFor({ criticality: 'tier2', ragMode: 'google-search', mcpServers: 1, creds: 'user', authzModel: 'user-obo' });
  const plan11 = stepsFor({ criticality: 'tier1', apis: 1, creds: 'own', actionClass: 'write', sensitivity: 'personal', authzModel: 'hitl-policy', semGov: true });
  for (const planSteps of [plan04, plan09, plan10, plan11]) {
    assert.ok(ids(planSteps).includes('alb-armor-ingress'));
  }
  assert.ok(!ids(plan10Single).includes('alb-armor-ingress'));
  assert.ok(!stepOf(plan04, 'alb-armor-ingress').commands.some((c) => /serverless Network Endpoint Group/i.test(c.code)));
  assert.ok(!ids(stepsFor({ callers: 'ge', host: 'runtime', criticality: 'tier1', multiRegion: 'multi' })).includes('alb-armor-ingress'));
});

test('v3.10 toolAccess: in-path Apigee MCP Discovery Proxy, OBO passthrough, API hub sync, UAP proxy allowlist, and accurate ext_proc copy', () => {
  // 1. toolAccess='apigee-proxy' emits MCP Discovery Proxy, ParsePayload filtering, GoogleIDToken, c-apigee-backend-only, API hub sync, and proxy-only UAP note.
  const proxySteps = stepsFor({ toolAccess: 'apigee-proxy', mcpServers: 2, apis: 1, allowPreview: false, region: 'europe-southwest1' });
  const proxyGw = stepOf(proxySteps, 'apigee-gateway');
  assert.ok(proxyGw.commands.some((c) => c.code.includes('ORG_NAME.mcp.apigee.internal') && c.code.includes('ParsePayload') && c.code.includes('europe-southwest1')));
  assert.ok(proxyGw.commands.some((c) => c.code.includes('GoogleIDToken') && c.code.includes('Blueprint convention') && c.code.includes('accept only Apigee callers')));
  assert.ok(stepOf(proxySteps, 'register').commands.some((c) => c.code.includes('API hub') && c.code.includes('Preview')));
  assert.ok(stepOf(proxySteps, 'access-policy').commands.some((c) => c.code.includes('Apigee proxy hostname')));

  // 2. toolAccess='apigee-proxy' + authzModel='user-obo' emits c-apigee-obo-passthrough convention + Cookie gotcha.
  const proxyObo = stepOf(stepsFor({ toolAccess: 'apigee-proxy', mcpServers: 1, creds: 'user', authzModel: 'user-obo' }), 'apigee-gateway');
  assert.ok(proxyObo.commands.some((c) => c.code.includes('OAuth or OIDC assertion') && c.code.includes('replaces the Cookie header')));

  // 3. toolAccess='apigee-checks' removes false REST-to-MCP translation claim and keeps backend hosts in access-policy.
  const checksSteps = stepsFor({ toolAccess: 'apigee-checks', host: 'runtime', region: 'us-central1', mcpServers: 2 });
  const extGw = stepOf(checksSteps, 'apigee-gateway');
  assert.ok(!extGw.why.includes('for REST-to-'));
  assert.ok(extGw.commands.some((c) => c.code.includes('without REST-to-MCP translation') && c.code.includes('at most four egress authorization policies')));
  assert.ok(stepOf(checksSteps, 'access-policy').commands.some((c) => c.code.includes('keep backend hosts allowlisted')));

  // 4. Unavailable ext_proc (e.g. off-Runtime) omits apigee-gateway ext_proc instructions.
  assert.ok(!ids(stepsFor({ toolAccess: 'apigee-checks', host: 'cloudrun', mcpServers: 2 })).includes('apigee-gateway'));

  // 5. Fix round 1 P1-2: swp-egress must not appear on multi-region Agent Runtime or Outside GCP.
  assert.ok(!ids(stepsFor({ criticality: 'tier1', multiRegion: 'multi', toolAccess: 'apigee-proxy', apis: 1 })).includes('swp-egress'));
  assert.ok(!ids(stepsFor({ criticality: 'tier1', multiRegion: 'multi', host: 'other' })).includes('swp-egress'));
  assert.ok(ids(stepsFor({ host: 'cloudrun', criticality: 'tier2' })).includes('swp-egress'));

  // 6. Fix round 1 P1-5: zero tool/API destinations + toolAccess='apigee-proxy' omits apigee-gateway.
  assert.ok(!ids(stepsFor({ criticality: 'tier3', mcpServers: 0, apis: 0, toolAccess: 'apigee-proxy' })).includes('apigee-gateway'));
});

test('v3.10 Round 2 (#499): locationScope (once vs per-region) from plan.scopes across all 8 scope behaviors', () => {
  // Bug #1: Global Secret Manager is 'once' (no repeat note); Regional Secret Manager is 'per-region'.
  const mrGlobalSec = stepOf(stepsFor({ criticality: 'tier1', host: 'cloudrun', encryption: 'google-managed', creds: 'own' }), 'secret-manager');
  assert.equal(mrGlobalSec.locationScope, 'once');
  assert.ok(!mrGlobalSec.title.includes('repeat in both'));
  assert.ok(mrGlobalSec.commands.some((c) => c.code.includes('once with no standby copy needed')));
  const mrRegionalSec = stepOf(stepsFor({ criticality: 'tier1', host: 'cloudrun', encryption: 'ekm', creds: 'own' }), 'secret-manager');
  assert.equal(mrRegionalSec.locationScope, 'per-region');
  assert.ok(mrRegionalSec.title.includes('repeat in both primary us-central1 and standby us-east1'));

  // Bug #2: Direct REST Model Armor in US/EU without CMEK/residency is 'once' (us/eu multi-region).
  const mrDirectArmor = stepOf(stepsFor({ criticality: 'tier1', host: 'cloudrun', encryption: 'google-managed', dataResidency: false }), 'direct-armor');
  assert.equal(mrDirectArmor.locationScope, 'once');
  assert.ok(mrDirectArmor.commands.some((c) => c.code.includes('shared us or eu multi-region Model Armor template')));
  const regDirectArmor = stepOf(stepsFor({ criticality: 'tier1', host: 'cloudrun', encryption: 'ekm', dataResidency: true }), 'direct-armor');
  assert.equal(regDirectArmor.locationScope, 'per-region');

  // Bug #3 & #4: US/EU Memory Bank without CMEK/residency is 'once'; Agent Search is 'once'; RAG Engine & AlloyDB are 'per-region'.
  const mrBank = stepOf(stepsFor({ host: 'cloudrun', criticality: 'tier2', multiRegion: 'multi', memoryMode: 'memory-bank', encryption: 'google-managed', dataResidency: false }), 'memory-sessions');
  assert.equal(mrBank.locationScope, 'once');
  const searchMr = stepOf(stepsFor({ criticality: 'tier1', ragMode: 'vertex-ai-search' }), 'rag-grounding');
  assert.equal(searchMr.locationScope, 'once');
  assert.ok(searchMr.commands.some((c) => c.code.includes('single-region standby indexes do not exist')));
  const ragEngMr = stepOf(stepsFor({ criticality: 'tier1', ragMode: 'rag-engine', allowPreview: true }), 'rag-grounding');
  assert.equal(ragEngMr.locationScope, 'per-region');
  const alloyMr = stepOf(stepsFor({ criticality: 'tier1', ragMode: 'byo-vector' }), 'rag-grounding');
  assert.equal(alloyMr.locationScope, 'per-region');
  assert.ok(alloyMr.commands.some((c) => c.code.includes('secondary cluster in standby us-east1')));

  // Bug #5: Auth Manager without regional registry lock in US/EU is 'once'; with custom MCP is 'per-region'.
  const authOnce = stepOf(stepsFor({ criticality: 'tier1', host: 'runtime', creds: 'user', mcpServers: 0, authzModel: 'agent-rbac' }), 'auth-provider');
  assert.equal(authOnce.locationScope, 'once');
  assert.ok(authOnce.commands.some((c) => c.code.includes('once in the us or eu multi-region')));
  const authPerReg = stepOf(stepsFor({ criticality: 'tier1', host: 'runtime', creds: 'user', mcpServers: 2, authzModel: 'user-obo' }), 'auth-provider');
  assert.equal(authPerReg.locationScope, 'per-region');

  // Bug #6 & #7 & #8: Apigee multi-region, Cloud Run + EKM kms-ekm-key, and Online Monitors are 'per-region'; multiregion-failover lists shared vs regional steps.
  const apigeeMr = stepOf(stepsFor({ criticality: 'tier1', toolAccess: 'apigee-proxy', apis: 1 }), 'apigee-gateway');
  assert.equal(apigeeMr.locationScope, 'per-region');
  assert.ok(apigeeMr.commands.some((c) => c.code.includes('2 or more regions')));
  const crKmsMr = stepOf(stepsFor({ criticality: 'tier1', host: 'cloudrun', encryption: 'ekm' }), 'kms-ekm-key');
  assert.equal(crKmsMr.locationScope, 'per-region');
  assert.ok(crKmsMr.title.includes('repeat in both primary us-central1 and standby us-east1'));
  const onlineEvalMr = stepOf(stepsFor({ criticality: 'tier1', evalMode: 'online-offline' }), 'genai-eval');
  assert.equal(onlineEvalMr.locationScope, 'per-region');
  assert.ok(onlineEvalMr.commands.some((c) => c.code.includes('onlineEvaluators/YOUR_MONITOR_ID')));
  const failover = stepOf(stepsFor({ criticality: 'tier1', encryption: 'ekm', toolAccess: 'apigee-proxy', apis: 1 }), 'multiregion-failover');
  assert.ok(failover.commands.some((c) => c.code.includes('Scope checklist across us-central1 and us-east1:')));
});

test('v3.10 Fix Round 2a/2b (#521, #525): regional PT under residency/VPC-SC, global KMS for global Secret Manager CMEK, Apigee SLA qualifier, and Auth Manager Preview citation', () => {
  // P1-2: model-endpoint regional under dataResidency, vpcsc, or non-US/EU drives provisioned-throughput per-region; US/EU without residency/VPC-SC stays once.
  for (const patch of [
    { criticality: 'tier1', modelMode: 'gemini-pt', dataResidency: true },
    { criticality: 'tier1', modelMode: 'gemini-pt', vpcsc: true },
    { criticality: 'tier1', modelMode: 'gemini-pt', region: 'asia-southeast1' },
  ]) {
    const pt = stepOf(stepsFor(patch), 'provisioned-throughput');
    assert.equal(pt.locationScope, 'per-region');
    assert.ok(pt.title.includes('repeat in both'));
    assert.ok(pt.commands.some((c) => c.code.includes('Regional Provisioned Throughput (PT): single-region commitments reserve capacity')));
  }
  const sharedPt = stepOf(stepsFor({ criticality: 'tier1', modelMode: 'gemini-pt', dataResidency: false, vpcsc: false }), 'provisioned-throughput');
  assert.equal(sharedPt.locationScope, 'once');
  assert.ok(!sharedPt.title.includes('repeat in both'));
  assert.ok(sharedPt.commands.some((c) => c.code.includes('once across primary us-central1 and standby us-east1')));

  // P1-3: Global Secret Manager + CMEK explicitly requires a global Cloud KMS key (both alone on other host and split alongside regional stores on Cloud Run).
  const splitKmsSteps = stepsFor({ criticality: 'tier1', host: 'cloudrun', encryption: 'cmek', creds: 'own', ov_secrets: 'opt2' });
  const splitKms = stepOf(splitKmsSteps, 'kms-ekm-key');
  assert.equal(splitKms.locationScope, 'per-region');
  assert.ok(splitKms.sources.includes('kms-secret-cmek-global'));
  assert.ok(splitKms.commands.some((c) => c.code.includes('separate Customer-Managed Encryption Key (CMEK) in the global Cloud KMS location')));
  const splitSec = stepOf(splitKmsSteps, 'secret-manager');
  assert.equal(splitSec.locationScope, 'once');
  assert.ok(splitSec.commands.some((c) => c.code.includes('located in global')));

  const globalOnlyKms = stepOf(stepsFor({ criticality: 'tier1', host: 'other', encryption: 'cmek', creds: 'own', ov_secrets: 'opt2' }), 'kms-ekm-key');
  assert.equal(globalOnlyKms.locationScope, 'once');
  assert.ok(globalOnlyKms.commands.some((c) => c.code.includes('in the global Cloud KMS multi-region rather than a regional keyring')));

  // P1-1 & P1-4: Apigee multi-region step states KMS condition for >=99.99% vs >=99.9% EKM/regional; Auth Manager multi-region cites Preview stage.
  const apigeeEkm = stepOf(stepsFor({ criticality: 'tier1', encryption: 'ekm', toolAccess: 'apigee-proxy', apis: 1 }), 'apigee-gateway');
  assert.ok(apigeeEkm.commands.some((c) => c.code.includes('Regional keys, Cloud External Key Manager (EKM), and default encryption stay at >=99.9% SLA')));
  const mrAuth = stepOf(stepsFor({ criticality: 'tier1', host: 'runtime', creds: 'user', mcpServers: 0, authzModel: 'agent-rbac' }), 'auth-provider');
  assert.ok(mrAuth.sources.includes('am-status-preview'));
  assert.ok(mrAuth.commands.some((c) => c.code.includes('Agent Identity auth manager is Preview')));
});

test('v3.10 P1-3 (#535): step presence matches plan.activeComponents across swept host, override, and BYO-stack profiles', () => {
  for (const host of /** @type {const} */ (['runtime', 'cloudrun', 'gke', 'other'])) {
    for (const [callers, region, toolAccess, evalMode] of /** @type {const} */ ([
      ['app', 'us-central1', 'direct', 'offline'],
      ['ge', 'asia-southeast2', 'apigee-proxy', 'manual'],
    ])) {
      for (const creds of /** @type {const} */ (['none', 'own', 'user'])) {
        for (const encryption of /** @type {const} */ (['google-managed', 'cmek', 'ekm'])) {
          for (const ov_secrets of /** @type {const} */ (['auto', 'opt1', 'opt2', 'opt3', 'defer'])) {
            for (const [ov_gateway, ov_guardrails, ov_eval] of /** @type {const} */ ([
              ['auto', 'auto', 'auto'],
              ['defer', 'defer', 'defer'],
              ['opt1', 'opt1', 'opt2'],
            ])) {
              for (const ragMode of /** @type {const} */ (['none', 'rag-engine'])) {
                const plan = makePlan({
                  ...DEFAULT_INPUTS,
                  host,
                  callers,
                  region,
                  toolAccess,
                  evalMode,
                  creds,
                  encryption,
                  secretsStack: ov_secrets === 'opt3' ? 'hashicorp-vault' : 'gcp-native',
                  ov_secrets,
                  ov_gateway,
                  ov_guardrails,
                  ov_eval,
                  ragMode,
                  sandbox: true,
                  mcpServers: 2,
                  apis: 1,
                  idpStack: 'byo-idp',
                  siemStack: 'byo-siem',
                });
                const ac = plan.activeComponents;
                assert.ok(ac, 'plan.activeComponents is present');
                const stepIds = new Set(ids(buildSteps(plan)));
                const ragBlocked =
                  ragMode === 'rag-engine' &&
                  plan.pillars.tools.options.some((o) => o.id === 'tools-rag-grounding' && !o.available);

                assert.equal(stepIds.has('byo-idp-federation'), ac['idp-byo']);
                assert.equal(stepIds.has('apigee-gateway'), ac['apigee-edge']);
                assert.equal(stepIds.has('gateway-in'), ac['gateway-in']);
                assert.equal(stepIds.has('gateway-out') || stepIds.has('swp-egress'), ac['gateway-out']);
                assert.equal(
                  stepIds.has('armor-template') ||
                    stepIds.has('direct-armor') ||
                    (plan.pillars.guardrails.verdict === 'recommended' &&
                      plan.pillars.guardrails.selectedOption.id === 'guard-apigee-armor' &&
                      stepIds.has('apigee-gateway')),
                  ac['model-armor'],
                );
                assert.equal(stepIds.has('governance-engine'), ac['semantic-gov']);
                assert.equal(stepIds.has('auth-provider'), ac['auth-manager']);
                assert.equal(stepIds.has('auth-binding'), ac['auth-manager']);
                assert.equal(stepIds.has('secret-manager'), ac['secret-manager']);
                assert.equal(stepIds.has('hashicorp-vault'), ac['hashicorp-vault']);
                assert.equal(stepIds.has('kms-ekm-key'), ac['kms-ekm']);
                assert.equal(stepIds.has('memory-sessions'), ac.sessions || ac['memory-bank'] || ac['spanner-dr']);
                assert.equal(stepIds.has('rag-grounding'), ac['rag-grounding'] && !ragBlocked);
                assert.equal(stepIds.has('sandbox-env'), ac['sandbox-exec']);
                assert.equal(stepIds.has('genai-eval') || stepIds.has('oss-eval-ci'), ac['eval-engine']);
                assert.equal(stepIds.has('byo-siem-export'), ac['external-siem']);
              }
            }
          }
        }
      }
    }
  }

  // Targeted #541 edge cases: manual + BYO OSS/hybrid eval, and ov_gateway=defer + guard-apigee-armor.
  for (const evalStack of /** @type {const} */ (['byo-oss-eval', 'hybrid-eval'])) {
    const manualPlan = makePlan({ ...DEFAULT_INPUTS, evalMode: 'manual', evalStack });
    const manualSteps = new Set(ids(buildSteps(manualPlan)));
    assert.equal(manualSteps.has('genai-eval') || manualSteps.has('oss-eval-ci'), manualPlan.activeComponents['eval-engine']);
  }
  const gwDeferApigee = makePlan({ ...DEFAULT_INPUTS, region: 'asia-southeast2', ov_gateway: 'defer', sensitivity: 'regulated' });
  const gwDeferSteps = new Set(ids(buildSteps(gwDeferApigee)));
  assert.equal(gwDeferSteps.has('apigee-gateway'), gwDeferApigee.activeComponents['apigee-edge']);
  assert.equal(
    gwDeferSteps.has('armor-template') ||
      gwDeferSteps.has('direct-armor') ||
      (gwDeferApigee.pillars.guardrails.verdict === 'recommended' &&
        gwDeferApigee.pillars.guardrails.selectedOption.id === 'guard-apigee-armor' &&
        gwDeferSteps.has('apigee-gateway')),
    gwDeferApigee.activeComponents['model-armor'],
  );
});

test('v3.10 Model Armor egress tenant SA (#583, #586): describe-sa + TENANT_PROJECT_NUMBER roles move to armor-attach after gateway-out', () => {
  const mrSteps = stepsFor({ criticality: 'tier1', untrusted: true, callers: 'app' });
  const rolesStep = stepOf(mrSteps, 'roles');
  assert.ok(rolesStep.commands.some((c) => c.code.includes('@gcp-sa-aiplatform-re.iam.gserviceaccount.com')));
  assert.ok(!rolesStep.commands.some((c) => c.code.includes('@gcp-sa-dep.iam.gserviceaccount.com')));

  const attachStep = stepOf(mrSteps, 'armor-attach');
  assert.ok(attachStep.commands.some((c) => c.code.includes('agent-gateways describe') && c.code.includes('serviceExtensionsServiceAccount')));
  assert.ok(attachStep.commands.some((c) => c.code.includes('"<TENANT_PROJECT_NUMBER>"@gcp-sa-dep.iam.gserviceaccount.com')));
  assert.ok(!attachStep.commands.some((c) => c.code.includes('"<PROJECT_NUMBER>"@gcp-sa-dep')));
  assert.ok(attachStep.commands.some((c) => c.code.includes('domain-restricted sharing') && c.code.includes('FAILED_PRECONDITION')));
  for (const id of ['az-cmd-ma-describe-sa', 'arm-role-egress-tenant', 'az-ma-domain-sharing', 'arm-cmd-role-egress-callout']) {
    assert.ok(attachStep.sources.includes(id), `armor-attach cites ${id}`);
  }
});

test('v3.10 Fix Round 4 (#607): EU/APAC Spanner/Firestore scope, dual-region access-policy, Apigee SLA from cardFacts, eval judge location, Floor Settings command, and P2 copy', () => {
  // P0-1 (#626/#628): EU covered pairs use eur3 (Firestore) & eur3/eur7 (Spanner) + residency note (never eur5/eur6/nam*); uncovered pairs fall back to regional >=99.99%; US uses nam5/nam7 & nam3/nam6.
  const euSteps = stepsFor({ criticality: 'tier1', host: 'runtime', region: 'europe-west4', dataResidency: true, encryption: 'ekm', callers: 'ge', creds: 'user', authzModel: 'user-obo', memoryMode: 'memory-bank', ragMode: 'vertex-ai-search', mcpServers: 1 });
  const euMem = stepOf(euSteps, 'memory-sessions');
  assert.ok(euMem.commands.some((c) => c.code.includes('Firestore Multi-Region eur3') && c.code.includes('Cloud Spanner (eur3 (or eur7), >=99.999% SLA)') && c.code.includes('Do not add the optional read-only replicas outside the EU.')));
  assert.ok(!euMem.commands.some((c) => /\b(nam\d+|eur[56])\b/.test(c.code)));
  for (const id of ['ha-firestore-eur3', 'ha-spanner-eur3', 'ha-spanner-eur7']) {
    assert.ok(euMem.sources.includes(id), `EU memory-sessions cites ${id}`);
  }
  const euFail = stepOf(euSteps, 'multiregion-failover');
  assert.ok(euFail.commands.some((c) => c.code.includes('eur3 (or eur7)') && c.code.includes('eur3') && c.code.includes('Do not add the optional read-only replicas outside the EU.')));
  assert.ok(!euFail.commands.some((c) => /\b(nam\d+|eur[56])\b/.test(c.code)));

  const euOpenSteps = stepsFor({ criticality: 'tier1', host: 'runtime', region: 'europe-west4', dataResidency: false, encryption: 'ekm' });
  const euOpenMem = stepOf(euOpenSteps, 'memory-sessions');
  assert.ok(euOpenMem.commands.some((c) => c.code.includes('eur3 (or eur7)') && !c.code.includes('Do not add the optional read-only replicas outside the EU.')));
  assert.ok(!euOpenMem.commands.some((c) => /\beur[56]\b/.test(c.code)));

  const usEast4Steps = stepsFor({ criticality: 'tier1', host: 'runtime', region: 'us-east4', dataResidency: true, encryption: 'ekm' });
  const usEast4Mem = stepOf(usEast4Steps, 'memory-sessions');
  assert.ok(usEast4Mem.commands.some((c) => c.code.includes('Firestore Multi-Region nam7') && c.code.includes('Cloud Spanner (nam3, >=99.999% SLA)')));
  assert.ok(usEast4Mem.sources.includes('ha-firestore-nam7') && usEast4Mem.sources.includes('ha-spanner-nam3'));

  for (const uncoveredReg of ['europe-west2', 'europe-west6', 'europe-west3', 'us-west1']) {
    const uncoveredSteps = stepsFor({ criticality: 'tier1', host: 'runtime', region: uncoveredReg, dataResidency: true, encryption: 'ekm' });
    const uncoveredMem = stepOf(uncoveredSteps, 'memory-sessions');
    assert.equal(uncoveredMem.locationScope, 'per-region', `${uncoveredReg} falls back to per-region`);
    assert.ok(uncoveredMem.commands.some((c) => c.code.includes('regional Cloud Spanner (>=99.99%') && !/multi-region/i.test(c.code)));
    assert.ok(!uncoveredMem.commands.some((c) => /\b(nam|eur)\d+\b|99\.999%/.test(c.code)), `${uncoveredReg} omits multi-region config names and 99.999%`);
    const uncoveredFail = stepOf(uncoveredSteps, 'multiregion-failover');
    assert.ok(!uncoveredFail.commands.some((c) => /\b(nam|eur)\d+\b|99\.999%/.test(c.code)), `${uncoveredReg} failover omits multi-region config names`);
  }

  const apacSteps = stepsFor({ criticality: 'tier1', host: 'runtime', region: 'asia-southeast1', dataResidency: true, encryption: 'ekm' });
  const apacMem = stepOf(apacSteps, 'memory-sessions');
  assert.equal(apacMem.locationScope, 'per-region');
  assert.ok(!/multi-region/i.test(apacMem.title) && !/multi-region/i.test(apacMem.why));
  assert.ok(apacMem.commands.some((c) => c.code.includes('regional Cloud Spanner (>=99.99%') && !/multi-region/i.test(c.code)));
  assert.ok(!apacMem.commands.some((c) => /\b(nam|eur)\d+\b|99\.999%/.test(c.code)));
  const apacFail = stepOf(apacSteps, 'multiregion-failover');
  assert.ok(!apacFail.commands.some((c) => /\b(nam|eur)\d+\b|99\.999%/.test(c.code)));

  // P0-2: Dual-region access-policy authorizes both primary & standby runtime principals, both registry locations, and binds both gateways.
  const accessStep = stepOf(euSteps, 'access-policy');
  const accessFile = accessStep.commands.find((c) => c.tool === 'file' && c.file === 'agent-access-policy.json');
  assert.ok(accessFile);
  const parsedRules = JSON.parse(accessFile.code);
  assert.equal(parsedRules.length, 2);
  assert.ok(parsedRules[0].principals.some((p) => p.includes('/locations/${REGION}/')));
  assert.ok(parsedRules[0].principals.some((p) => p.includes('/locations/europe-west1/')));
  assert.ok(parsedRules[1].conditions['iap.googleapis.com'].expression.includes("'europe-west1'"));
  const bindCmds = accessStep.commands.filter((c) => c.code.includes('gcloud iam policy-bindings create'));
  assert.equal(bindCmds.length, 2);
  assert.ok(bindCmds.some((c) => c.code.includes('/locations/${REGION}/agentGateways/')));
  assert.ok(bindCmds.some((c) => c.code.includes('/locations/europe-west1/agentGateways/')));

  // P1-2: Apigee SLA in multiregion-failover matches plan.cardFacts['apigee-edge'].slaLabel (EKM -> >=99.9%, never 99.99%).
  const ekmApigeeFail = stepOf(stepsFor({ criticality: 'tier1', host: 'other', encryption: 'ekm', toolAccess: 'apigee-proxy', apis: 1 }), 'multiregion-failover');
  assert.ok(ekmApigeeFail.commands.some((c) => c.code.includes('(>=99.9% Apigee SLA)')));
  assert.ok(!ekmApigeeFail.commands.some((c) => c.code.includes('99.99% SLA)')));

  // P1-3: eval.ragas maps unsupported Gemini serving regions (e.g. asia-southeast2) safely per residency/model rule.
  const jakartaRes = stepOf(stepsFor({ host: 'other', region: 'asia-southeast2', dataResidency: true, evalStack: 'hybrid-eval', evalMode: 'offline' }), 'oss-eval-ci');
  assert.ok(jakartaRes.commands.some((c) => c.code.includes('location="asia-southeast1"') && !c.code.includes('location="asia-southeast2"')));
  const jakartaOpen = stepOf(stepsFor({ host: 'other', region: 'asia-southeast2', dataResidency: false, evalStack: 'hybrid-eval', evalMode: 'offline' }), 'oss-eval-ci');
  assert.ok(jakartaOpen.commands.some((c) => c.code.includes('location="global"')));
  const globalJudge = stepOf(stepsFor({ region: 'us-central1', modelMode: 'gemini-global', evalStack: 'byo-oss-eval', evalMode: 'offline' }), 'oss-eval-ci');
  assert.ok(globalJudge.commands.some((c) => c.code.includes('location="global"')));

  // P2-1, P2-2, P2-4: no phantom Apigee in scopes note; publish-ge notes single-region provisionedReasoningEngine vs ALB+BFF; armor-attach includes floor settings command.
  assert.ok(!euFail.commands.some((c) => c.code.includes('regional Apigee instances')));
  const pubGe = stepOf(euSteps, 'publish-ge');
  assert.ok(pubGe.commands.some((c) => c.code.includes('provisionedReasoningEngine registers a single ReasoningEngine')));
  const attachFloor = stepOf(euSteps, 'armor-attach');
  assert.ok(attachFloor.commands.some((c) => c.code.includes('gcloud model-armor floorsettings update') && c.code.includes('--vertex-ai-enforcement-type=INSPECT_AND_BLOCK')));

  // Exhaustive check across all 23 REGIONS x residency: verified in-jurisdiction configs match plan.scopes['spanner-dr'] and never print eur5/eur6.
  for (const reg of REGIONS) {
    for (const dataResidency of [true, false]) {
      const p = makePlan({ ...DEFAULT_INPUTS, criticality: 'tier1', host: 'runtime', region: reg, dataResidency, encryption: 'ekm' });
      const sd = p.scopes['spanner-dr'];
      const st = buildSteps(p);
      for (const step of st) {
        for (const c of step.commands) {
          assert.ok(!/\beur[56]\b/.test(c.code), `${reg} (residency=${dataResidency}) step ${step.id} never prescribes eur5/eur6`);
          if (sd.kind === 'regional') {
            assert.ok(!/\b(nam|eur)\d+\b/.test(c.code), `${reg} (residency=${dataResidency}) regional fallback omits nam*/eur*`);
          } else {
            if (!reg.startsWith('us-')) assert.ok(!/\bnam\d+\b/.test(c.code), `${reg} step ${step.id} omits US nam*`);
            if (!reg.startsWith('europe-')) assert.ok(!/\beur\d+\b/.test(c.code), `${reg} step ${step.id} omits EU eur*`);
          }
        }
      }
      if (sd.kind === 'multi-region' && sd.firestoreConfig && sd.spannerConfigs) {
        const memCode = stepOf(st, 'memory-sessions').commands.map((c) => c.code).join('\n');
        assert.ok(memCode.includes(sd.firestoreConfig) && memCode.includes(sd.spannerConfigs), `${reg} matches spanner-dr configs`);
        if (sd.residencyNote) assert.ok(memCode.includes(sd.residencyNote), `${reg} includes residencyNote`);
      }
    }
  }
});
