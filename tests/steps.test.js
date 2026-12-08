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

/** A sweep of inputs wide enough to reach all 38 steps, all hosts, all frameworks, and all v3/v3.3 options. @returns {Partial<Inputs>[]} */
function sweep() {
  /** @type {Partial<Inputs>[]} */
  const out = [
    {},
    EVERYTHING,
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
    { ov_eval: 'opt2' },
    { ov_eval: 'opt3', siemStack: 'byo-siem' },
    { ragMode: 'vertex-ai-search' },
    { ragMode: 'rag-engine', allowPreview: true },
    { ragMode: 'google-search' },
    { ragMode: 'byo-vector' },
    { sandbox: true, privateDest: true, ov_gateway: 'defer' },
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
  out.push({ host: 'gke', ov_gateway: 'opt3', allowPreview: true });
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

test('all 38 catalogue steps are reachable across the sweep and always appear in catalogue order', () => {
  const reached = new Set();
  const catalogue = CATALOGUE.map((entry) => entry.id);
  for (const patch of sweep()) {
    const order = ids(stepsFor(patch));
    for (const id of order) reached.add(id);
    assert.deepEqual(order, catalogue.filter((id) => order.includes(id)));
  }
  assert.equal(STEP_IDS.length, 38);
  assert.equal(V2_STEP_IDS.length, 10);
  assert.equal(V3_STEP_IDS.length, 8);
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
    assert.equal(order.includes('enforce'), plan.watchOnly);
    if (plan.watchOnly) assert.equal(order.at(-1), 'enforce');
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
    if (plan.inputs.host !== 'runtime' || !plan.decisions.access.included) continue;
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
  assert.equal(step.title, 'List the 7 destinations');
  assert.equal(step.commands.length, 4);
  const [mcp, a2a, api, model] = step.commands;
  assert.ok(mcp?.code.includes('"<TOOL_SERVER_1_NAME>"') && mcp.code.includes('url="<TOOL_SERVER_1_URL>"'));
  assert.ok(mcp?.code.endsWith('# Repeat for each of your 3 tool servers.'));
  assert.ok(a2a?.code.includes('"<OTHER_AGENT_1_NAME>"') && a2a.code.includes('--agent-spec-type=a2a-agent-card'));
  assert.ok(api?.code.endsWith('# Repeat for each of your 2 outside APIs.'));
  assert.ok(model?.code.includes('"<OUTSIDE_MODEL_NAME>"'));
  assert.equal(stepOf(stepsFor({ mcpServers: 1 }), 'register').title, 'List the 1 destination');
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

test('v3 enterprise workbench steps: KMS/EKM, HashiCorp Vault BYO, Okta/Entra IdP, Provisioned Throughput, Memory Bank, Sandbox, RAG, and SIEM', () => {
  const fullV3 = stepsFor({
    encryption: 'ekm',
    secretsStack: 'hashicorp-vault',
    idpStack: 'byo-idp',
    modelMode: 'gemini-pt',
    memoryMode: 'memory-bank',
    ragMode: 'rag-engine',
    allowPreview: true,
    sandbox: true,
    privateDest: true,
    siemStack: 'byo-siem',
  });
  for (const id of V3_STEP_IDS) assert.ok(ids(fullV3).includes(id), `v3 step ${id} fires`);
  assert.ok(stepOf(fullV3, 'kms-ekm-key').commands[0]?.code.includes('Fortanix, Futurex, or Thales'));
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
