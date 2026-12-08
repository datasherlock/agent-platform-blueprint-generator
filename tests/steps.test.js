// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { FACTS } from '../js/facts.js';
import { DEFAULT_INPUTS, PART_IDS, REGIONS } from '../js/fields.js';
import { plan as makePlan } from '../js/engine.js';
import { buildSteps, orderSteps, substitute, templateIdsFor, CATALOGUE, NOTES, PLACEHOLDERS, SHELL_NAMES, TEMPLATES, TERRAFORM } from '../js/steps.js';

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

/** Everything switched on: all nine parts, both doors, network, Gemini Enterprise. @type {Partial<Inputs>} */
const EVERYTHING = {
  callers: 'app',
  sensitivity: 'regulated',
  untrusted: true,
  actions: 'write',
  creds: 'own',
  model: 'external',
  otherAgents: 1,
  apis: 2,
  privateDest: true,
  cmek: true,
  ov_governance: 'on',
  ov_gatewayIn: 'on',
};

/** A sweep of inputs wide enough to reach every step and every host. @returns {Partial<Inputs>[]} */
function sweep() {
  /** @type {Partial<Inputs>[]} */
  const out = [{}, EVERYTHING, { ...EVERYTHING, callers: 'ge' }, { ...EVERYTHING, creds: 'user' }];
  for (const host of /** @type {const} */ (['runtime', 'cloudrun', 'gke', 'other'])) {
    for (const framework of /** @type {const} */ (['adk', 'langgraph', 'langchain', 'llamaindex', 'ag2', 'custom'])) {
      out.push({ host, framework });
      out.push({ ...EVERYTHING, host, framework });
      out.push({ host, framework, env: 'trying', mcpServers: 0, googleData: false });
      out.push({ ...EVERYTHING, host, framework, callers: 'ge', have: ['gatewayIn', 'gatewayOut', 'armor', 'governance'] });
    }
  }
  for (const part of ['identity', 'gatewayIn', 'gatewayOut', 'registry', 'armor', 'governance', 'auth', 'telemetry']) {
    out.push({ [`ov_${part}`]: 'on' });
    out.push({ ...EVERYTHING, [`ov_${part}`]: 'off' });
  }
  for (const region of REGIONS) out.push({ ...EVERYTHING, region });
  return out;
}

test('the default plan has the ten steps of SPEC 10.1, in order', () => {
  assert.deepEqual(ids(stepsFor()), [
    'apis',
    'roles',
    'gateway-out',
    'agent-roles',
    'deploy',
    'register',
    'access-policy',
    'grant-data',
    'verify',
    'enforce',
  ]);
});

test('with everything switched on, all catalogue steps appear in catalogue order', () => {
  const got = [...new Set([...ids(stepsFor({ ...EVERYTHING, callers: 'ge' })), ...ids(stepsFor({ ...EVERYTHING, framework: 'langgraph' }))])];
  assert.equal(got.length, CATALOGUE.length, 'the two plans together reach every catalogue step');
  for (const patch of sweep()) {
    const order = ids(stepsFor(patch));
    const catalogue = CATALOGUE.map((entry) => entry.id);
    assert.deepEqual(order, catalogue.filter((id) => order.includes(id)));
  }
  for (const id of ['network', 'armor-template', 'gateway-out', 'armor-attach', 'auth-provider', 'telemetry', 'auth-binding', 'governance-engine', 'governance-policy', 'publish-ge']) {
    assert.ok(got.includes(/** @type {StepId} */ (id)), `${id} present`);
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

test('`fixedAtCreate` marks deploy, network, gateway-out and armor-template', () => {
  const fixed = stepsFor(EVERYTHING).filter((step) => step.fixedAtCreate).map((step) => step.id);
  assert.deepEqual(fixed, ['network', 'armor-template', 'gateway-out', 'deploy']);
});

test('every step has a title, a reason, commands with sources and a page link', () => {
  for (const patch of sweep()) {
    for (const step of stepsFor(patch)) {
      assert.ok(step.title.length > 0 && step.why.length > 0, step.id);
      assert.ok(step.commands.length > 0, `${step.id} has commands`);
      assert.ok(step.sources.length > 0, `${step.id} has sources`);
      for (const id of step.sources) assert.ok(FACTS[id], `${step.id} cites a known fact: ${id}`);
      for (const command of step.commands) {
        assert.ok(command.sources.length > 0, `${step.id} command has sources`);
        for (const id of command.sources) assert.ok(FACTS[id], `${step.id} command cites a known fact: ${id}`);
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
  const unused = TEMPLATES.filter((template) => !used.has(template.id)).map((template) => template.id);
  assert.deepEqual(unused, []);
});

test('every note cites facts, and names no role, flag or service its facts do not hold', () => {
  for (const [id, entry] of Object.entries(NOTES)) {
    assert.ok(entry.sources.length > 0, id);
    const evidence = entry.sources
      .map((source) => {
        const fact = FACTS[source];
        assert.ok(fact, `${id} cites a known fact: ${source}`);
        return `${fact.quote} ${fact.note} ${fact.claim}`;
      })
      .join(' ');
    const names = entry.text.match(/roles\/[A-Za-z.]+|--[a-z][a-z-]+(?:=[A-Za-z_-]+)?|[a-z]+\.googleapis\.com(?:\/[A-Za-z]+)?|constraints\/[A-Za-z.]+|[a-z.]+\.io\/[a-z-]+: "?[A-Za-z-]+"?|enable_tracing=True/g) ?? [];
    for (const name of names) assert.ok(evidence.includes(name), `${id}: "${name}" is in a cited fact`);
    assert.ok(!/\bmust\b|\brequires?\b|Gemini platform/.test(entry.text), `${id} keeps to the copy rules`);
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
    // The file is valid JSON once the placeholders are plain text.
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
  const step = stepOf(stepsFor({ mcpServers: 3, otherAgents: 1, apis: 2, model: 'external' }), 'register');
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

test('deploy title follows identity and doors', () => {
  assert.equal(stepOf(stepsFor(), 'deploy').title, 'Create the agent with its own identity, behind its door');
  const both = stepOf(stepsFor(EVERYTHING), 'deploy');
  assert.equal(both.title, 'Create the agent with its own identity, behind its doors');
  assert.ok(both.commands[0]?.sources.includes('gw-cmd-deploy-egress'));
  assert.ok(both.commands[0]?.sources.includes('gw-cmd-deploy-ingress'));
  assert.equal(stepOf(stepsFor({ env: 'trying', mcpServers: 0 }), 'deploy').title, 'Create the agent');
});

test('other hosts: steps are complete, commands are links except the few the facts have (SPEC 10.4)', () => {
  for (const host of /** @type {const} */ (['cloudrun', 'gke', 'other'])) {
    const steps = stepsFor({ ...EVERYTHING, host });
    for (const step of steps) {
      for (const command of step.commands) {
        if (command.tool === 'none') continue;
        const allowed = (host === 'cloudrun' && step.id === 'deploy') || (host === 'gke' && step.id === 'apis');
        assert.ok(allowed, `${host}/${step.id} has a command only where the facts give one`);
      }
      assert.deepEqual(step.terraform, []);
    }
  }
  const run = stepOf(stepsFor({ host: 'cloudrun', allowPreview: true, ov_gatewayOut: 'on' }), 'deploy');
  if (run.commands[0]?.tool === 'gcloud') assert.ok(run.commands[0].code.includes('--identity-type=agent-identity'));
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
  assert.ok(!ids(stepsFor({ framework: 'langgraph', ov_telemetry: 'off' })).includes('telemetry'));
  assert.equal(PART_IDS.length, 9);
});
