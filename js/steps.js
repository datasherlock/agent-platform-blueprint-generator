// @ts-check
/**
 * Setup steps (SPEC section 10): the catalogue, the order, and the commands of each step.
 * Pure. Every product statement here cites a fact id from docs/FACTS.md.
 *
 * How the commands stay checkable (SPEC 10.3):
 *  - TEMPLATES holds text copied from the documentation's snippets (FACTS section 11), with the
 *    documentation's own placeholders. tests/steps.test.js proves that each template contains the
 *    quote of every fact it lists.
 *  - A command is one template, or a few template fragments joined line by line.
 *  - substitute() then replaces the placeholders the app knows and writes the rest as <PLACEHOLDER>.
 *  - NOTES holds the sentences printed where the documentation gives no command.
 *
 * @typedef {import('./types.js').Plan} Plan
 * @typedef {import('./types.js').Step} Step
 * @typedef {import('./types.js').StepId} StepId
 * @typedef {import('./types.js').PartId} PartId
 * @typedef {import('./types.js').PillarId} PillarId
 * @typedef {import('./types.js').Host} Host
 * @typedef {import('./types.js').Command} Command
 * @typedef {import('./types.js').SourceId} SourceId
 * @typedef {{ id: string, step: StepId, tool: Command['tool'], file?: string, code: string, sources: SourceId[], url: string }} Template
 * @typedef {{ project: string, region: string, agent: string }} Names
 */
import { FACTS } from './facts.js';
import { hostShort } from './names.js';

/** @param {Plan} plan @param {PartId} part */
const has = (plan, part) => Boolean(plan.decisions?.[part]?.included);

/** @param {Plan} plan @param {import('./types.js').HavePart} part */
const have = (plan, part) => plan.inputs.have.includes(part);

/** @param {Plan} plan @param {PillarId} pillar */
const pillarOpt = (plan, pillar) => plan.pillars?.[pillar]?.selectedOption?.id ?? '';

/** @param {Plan} plan @param {PillarId} pillar */
const pillarActive = (plan, pillar) => plan.pillars?.[pillar]?.verdict === 'recommended';

/** All 10 v2 alternative StepIds. @type {readonly StepId[]} */
export const V2_STEP_IDS = Object.freeze([
  'cloudrun-deploy',
  'alb-armor-ingress',
  'swp-egress',
  'gke-ha-ingress',
  'apigee-gateway',
  'secret-manager',
  'direct-armor',
  'otlp-telemetry',
  'genai-eval',
  'wif-external',
]);

/** @param {SourceId} id */
function urlOf(id) {
  const fact = FACTS[id];
  if (!fact) throw new Error(`Unknown fact id: ${id}`);
  return fact.url;
}

/**
 * True when the agent has to be set up to send its records (rules W-TEL-2 and W-TEL-3):
 * activity records are in the plan and the agent is not an ADK agent on Agent Runtime.
 * @param {Plan} plan
 */
export function telemetryNeedsSetup(plan) {
  const { framework, host } = plan.inputs;
  return has(plan, 'telemetry') && !(framework === 'adk' && host === 'runtime');
}

/* ------------------------------------------------------------------ catalogue */

/**
 * @typedef {Object} CatalogueEntry
 * @property {StepId} id
 * @property {PartId[]} parts
 * @property {PillarId[]} pillars
 * @property {(plan: Plan) => string} title
 * @property {(plan: Plan) => boolean} when
 * @property {'project'|'agent'} scope
 * @property {StepId[]} after
 * @property {string} why
 * @property {SourceId[]} sources        the facts the "why" and the step's comments rest on
 * @property {boolean} fixedAtCreate
 */

/** @param {Plan} plan */
function deployTitle(plan) {
  const doors = (has(plan, 'gatewayIn') ? 1 : 0) + (has(plan, 'gatewayOut') ? 1 : 0);
  const identity = has(plan, 'identity') ? ' with its own identity' : '';
  const behind = doors === 0 ? '' : doors === 1 ? ', behind its gateway' : ', behind its gateways';
  return `Create the agent${identity}${behind}`;
}

/** @param {Plan} plan */
function registerTitle(plan) {
  const n = plan.destinationCount;
  return n === 1 ? 'List the 1 destination' : `List the ${n} destinations`;
}

const DOORS_FIRST = 'The agent is bound to its gateways in the create call, so the gateways come first.';

/** The step catalogue of SPEC 10.1 and SPEC-v2 §7, in catalogue order. @type {readonly CatalogueEntry[]} */
export const CATALOGUE = Object.freeze([
  {
    id: 'apis',
    parts: [],
    pillars: ['deploy'],
    title: () => 'Switch on the services',
    when: () => true,
    scope: 'project',
    after: [],
    why: 'Nothing else works until these are on.',
    sources: ['rt-apis'],
    fixedAtCreate: false,
  },
  {
    id: 'roles',
    parts: [],
    pillars: ['deploy', 'identity'],
    title: () => "Roles for you and for Google's service accounts",
    when: () => true,
    scope: 'project',
    after: ['apis'],
    why: 'The later steps fail without these permissions.',
    sources: ['rt-role-user'],
    fixedAtCreate: false,
  },
  {
    id: 'network',
    parts: ['gatewayOut'],
    pillars: ['gateway'],
    title: () => 'Prepare the private network link',
    when: (plan) => plan.network.needed,
    scope: 'project',
    after: ['apis', 'roles'],
    why: 'The link has to exist when the egress gateway is created.',
    sources: ['gwn-recreate-gateway', 'gwn-attachment-immutable'],
    fixedAtCreate: true,
  },
  {
    id: 'armor-template',
    parts: ['armor'],
    pillars: ['guardrails'],
    title: () => 'Create the screening template',
    when: (plan) => has(plan, 'armor'),
    scope: 'project',
    after: ['apis'],
    why: "The template has to exist, in the gateway's region, before it is attached.",
    sources: [
      'arm-same-region',
      'arm-location-immutable',
      'arm-default-block',
      'arm-start-inspect-only',
      'arm-inspect-needs-logging',
      'arm-audit-tip',
      'arm-enforcement-field',
    ],
    fixedAtCreate: true,
  },
  {
    id: 'gateway-out',
    parts: ['gatewayOut'],
    pillars: ['gateway'],
    title: () => 'Create the egress gateway, watch-only',
    when: (plan) => has(plan, 'gatewayOut'),
    scope: 'project',
    after: ['apis', 'roles', 'network'],
    why: DOORS_FIRST,
    sources: ['gw-cmd-deploy-egress', 'gw-access-path-immutable', 'dry-recommended-first', 'gw-cmd-registry-path'],
    fixedAtCreate: true,
  },
  {
    id: 'gateway-in',
    parts: ['gatewayIn'],
    pillars: ['gateway'],
    title: () => 'Create the ingress gateway',
    when: (plan) => has(plan, 'gatewayIn'),
    scope: 'project',
    after: ['apis', 'roles'],
    why: DOORS_FIRST,
    sources: ['gw-cmd-deploy-ingress'],
    fixedAtCreate: false,
  },
  {
    id: 'armor-attach',
    parts: ['armor'],
    pillars: ['guardrails'],
    title: () => 'Attach Model Armor screening to the gateways',
    when: (plan) => has(plan, 'armor'),
    scope: 'project',
    after: ['armor-template', 'gateway-out', 'gateway-in'],
    why: 'Model Armor screening is attached to a gateway that exists.',
    sources: ['az-cmd-ma-policy'],
    fixedAtCreate: false,
  },
  {
    id: 'auth-provider',
    parts: ['auth'],
    pillars: ['identity', 'tools'],
    title: () => 'Put outside keys and sign-ins in the vault',
    when: (plan) => has(plan, 'auth'),
    scope: 'project',
    after: ['apis', 'roles'],
    why: 'Created before the agent, so its tools can refer to the entry by name.',
    sources: ['am-cmd-auth-scheme'],
    fixedAtCreate: false,
  },
  {
    id: 'secret-manager',
    parts: [],
    pillars: ['identity', 'tools'],
    title: () => 'Store outside keys in Secret Manager',
    when: (plan) =>
      plan.inputs.creds !== 'none' &&
      !has(plan, 'auth') &&
      (pillarActive(plan, 'identity') || pillarActive(plan, 'tools')),
    scope: 'project',
    after: ['apis', 'roles'],
    why: 'Holds API keys and credentials in Secret Manager when Auth Manager is not used.',
    sources: ['alt-sec-secret-manager', 'ha-secret-sla'],
    fixedAtCreate: false,
  },
  {
    id: 'wif-external',
    parts: [],
    pillars: ['identity'],
    title: () => 'Set up external Workload Identity Federation',
    when: (plan) => pillarOpt(plan, 'identity') === 'id-external-wif',
    scope: 'project',
    after: ['apis'],
    why: 'Lets workloads outside Google Cloud exchange federated tokens without service account keys.',
    sources: ['alt-id-wif-external'],
    fixedAtCreate: false,
  },
  {
    id: 'gke-ha-ingress',
    parts: [],
    pillars: ['deploy', 'identity', 'resilience'],
    title: (plan) =>
      plan.multiRegionActive
        ? 'Set up GKE regional clusters, Multi-cluster Gateway, and WIF'
        : 'Set up GKE regional cluster and Workload Identity Federation',
    when: (plan) => plan.inputs.host === 'gke',
    scope: 'project',
    after: ['apis', 'roles'],
    why: 'Replicates the control plane across zones and binds Kubernetes service accounts via Workload Identity Federation without static keys.',
    sources: ['ha-gke-regional-ha', 'alt-id-gke-wif'],
    fixedAtCreate: false,
  },
  {
    id: 'alb-armor-ingress',
    parts: [],
    pillars: ['gateway', 'resilience'],
    title: () => 'Set up External Load Balancer and Cloud Armor ingress',
    when: (plan) => pillarActive(plan, 'gateway') && pillarOpt(plan, 'gateway') === 'gw-alb-armor-swp',
    scope: 'project',
    after: ['apis', 'roles'],
    why: 'Provides a global entry point, DDoS protection, and cross-region failover.',
    sources: ['ha-alb-serverless-neg', 'alt-gw-cloud-armor', 'ha-lb-sla', 'ha-armor-sla'],
    fixedAtCreate: false,
  },
  {
    id: 'swp-egress',
    parts: [],
    pillars: ['gateway'],
    title: () => 'Set up Secure Web Proxy egress',
    when: (plan) => pillarActive(plan, 'gateway') && pillarOpt(plan, 'gateway') === 'gw-alb-armor-swp',
    scope: 'project',
    after: ['apis', 'roles'],
    why: 'Acts as an outbound security checkpoint for VPC workloads calling external hosts.',
    sources: ['alt-gw-swp-egress', 'ha-swp-sla'],
    fixedAtCreate: false,
  },
  {
    id: 'agent-roles',
    parts: ['identity'],
    pillars: ['identity'],
    title: () => 'Give all agents in the project their baseline roles',
    when: (plan) => has(plan, 'identity'),
    scope: 'project',
    after: ['apis'],
    why: "Granted to the project's whole set of agents, so the roles are there when the agent starts and survive a redeploy.",
    sources: ['gw-agent-roles', 'id-principalset'],
    fixedAtCreate: false,
  },
  {
    id: 'telemetry',
    parts: ['telemetry'],
    pillars: ['observe'],
    title: () => 'Set the agent up to send records',
    when: telemetryNeedsSetup,
    scope: 'agent',
    after: [],
    why: "Done in the agent's code or settings, before it is created.",
    sources: ['obs-needs-setup'],
    fixedAtCreate: false,
  },
  {
    id: 'otlp-telemetry',
    parts: [],
    pillars: ['observe'],
    title: () => 'Send OpenTelemetry traces to the Telemetry API',
    when: (plan) =>
      pillarActive(plan, 'observe') &&
      (pillarOpt(plan, 'observe') === 'obs-otlp-eval' || pillarOpt(plan, 'observe') === 'obs-self-otel'),
    scope: 'agent',
    after: ['apis', 'telemetry'],
    why: 'Captures agent spans, prompts, and correlated logs for non-ADK frameworks or non-Runtime hosts.',
    sources: ['alt-obs-otlp-endpoint', 'alt-obs-otlp-url'],
    fixedAtCreate: false,
  },
  {
    id: 'deploy',
    parts: [],
    pillars: ['deploy', 'resilience'],
    title: deployTitle,
    when: (plan) => plan.inputs.host !== 'cloudrun',
    scope: 'agent',
    after: ['gateway-out', 'gateway-in', 'agent-roles', 'telemetry', 'otlp-telemetry', 'auth-provider', 'secret-manager', 'gke-ha-ingress', 'wif-external'],
    why: 'Identity and doors are set in this call.',
    sources: ['gw-cmd-deploy-identity'],
    fixedAtCreate: true,
  },
  {
    id: 'cloudrun-deploy',
    parts: [],
    pillars: ['deploy', 'identity', 'resilience'],
    title: (plan) => (plan.multiRegionActive ? 'Deploy multi-region Cloud Run service' : 'Deploy Cloud Run service'),
    when: (plan) => plan.inputs.host === 'cloudrun',
    scope: 'agent',
    after: ['apis', 'roles', 'secret-manager', 'alb-armor-ingress', 'swp-egress'],
    why: 'Deploys the agent container with a dedicated service identity and multi-region failover when needed.',
    sources: ['alt-id-run-service-identity', 'ha-run-sla'],
    fixedAtCreate: false,
  },
  {
    id: 'register',
    parts: ['registry'],
    pillars: ['catalog', 'tools'],
    title: registerTitle,
    when: (plan) => has(plan, 'registry') && plan.destinationCount > 0,
    scope: 'project',
    after: ['apis'],
    why: 'Access rules and vault bindings name list entries.',
    sources: ['reg-binding-auth', 'gw-registry-recommended'],
    fixedAtCreate: false,
  },
  {
    id: 'auth-binding',
    parts: ['auth'],
    pillars: ['identity', 'tools'],
    title: () => 'Let the agent use the vault entries',
    when: (plan) => has(plan, 'auth'),
    scope: 'agent',
    after: ['deploy', 'cloudrun-deploy', 'auth-provider', 'register'],
    why: "The grant names the agent's identity; the binding names the agent's and the destination's list entries.",
    sources: ['am-cmd-grant-user', 'am-cmd-binding'],
    fixedAtCreate: false,
  },
  {
    id: 'access-policy',
    parts: ['access'],
    pillars: ['gateway'],
    title: () => 'Write the access rules and attach them',
    when: (plan) => has(plan, 'access'),
    scope: 'agent',
    after: ['deploy', 'cloudrun-deploy', 'register', 'gateway-out'],
    why: "A rule for one agent needs that agent's identity, which exists once it is created.",
    sources: ['id-effective-identity', 'gw-llm-access'],
    fixedAtCreate: false,
  },
  {
    id: 'grant-data',
    parts: ['identity'],
    pillars: ['identity'],
    title: () => 'Give the agent access to Google Cloud data',
    when: (plan) => plan.inputs.googleData && (has(plan, 'identity') || plan.inputs.host !== 'runtime'),
    scope: 'agent',
    after: ['deploy', 'cloudrun-deploy', 'wif-external'],
    why: "Grants name the agent's identity.",
    sources: ['id-principal-format'],
    fixedAtCreate: false,
  },
  {
    id: 'apigee-gateway',
    parts: [],
    pillars: ['gateway', 'guardrails', 'tools'],
    title: (plan) => (plan.apigeeExtProc ? 'Attach Apigee extension processor to the egress gateway' : 'Configure Apigee AI Gateway'),
    when: (plan) =>
      (pillarActive(plan, 'gateway') &&
        (pillarOpt(plan, 'gateway') === 'gw-apigee-standalone' || pillarOpt(plan, 'gateway') === 'gw-apigee-extproc')) ||
      (pillarActive(plan, 'guardrails') && pillarOpt(plan, 'guardrails') === 'guard-apigee-armor') ||
      (pillarActive(plan, 'tools') && pillarOpt(plan, 'tools') === 'tools-apigee-mcp'),
    scope: 'project',
    after: ['apis', 'roles', 'gateway-out'],
    why: 'Enforces API product quotas, token limits, and REST-to-MCP tool server translation.',
    sources: ['alt-gw-apigee-when', 'alt-gw-apigee-token-quota'],
    fixedAtCreate: false,
  },
  {
    id: 'direct-armor',
    parts: [],
    pillars: ['guardrails'],
    title: () => 'Create Model Armor template and call direct sanitize API',
    when: (plan) => pillarActive(plan, 'guardrails') && pillarOpt(plan, 'guardrails') === 'guard-direct-armor',
    scope: 'project',
    after: ['apis', 'armor-template'],
    why: 'Screens prompts and model responses directly via regional REST endpoints.',
    sources: ['alt-arm-direct-sanitize-prompt', 'alt-arm-direct-sanitize-response', 'arm-cmd-template-create'],
    fixedAtCreate: false,
  },
  {
    id: 'governance-engine',
    parts: ['governance'],
    pillars: ['guardrails'],
    title: () => 'Switch on the action-rules engine',
    when: (plan) => has(plan, 'governance'),
    scope: 'project',
    after: ['gateway-out', 'network'],
    why: 'The engine is linked to the egress gateway.',
    sources: ['gov-gateway-first'],
    fixedAtCreate: false,
  },
  {
    id: 'governance-policy',
    parts: ['governance'],
    pillars: ['guardrails'],
    title: () => 'Write the action rules',
    when: (plan) => has(plan, 'governance'),
    scope: 'agent',
    after: ['governance-engine', 'deploy'],
    why: "A rule set names the agent's entry in the approved list.",
    sources: ['gov-cmd-agents-list'],
    fixedAtCreate: false,
  },
  {
    id: 'publish-ge',
    parts: [],
    pillars: ['deploy'],
    title: () => 'Add the agent to Gemini Enterprise',
    when: (plan) => plan.inputs.callers === 'ge',
    scope: 'agent',
    after: ['deploy', 'cloudrun-deploy'],
    why: 'The app registers an agent that already exists.',
    sources: ['ge-cmd-register-body'],
    fixedAtCreate: false,
  },
  {
    id: 'genai-eval',
    parts: [],
    pillars: ['observe'],
    title: () => 'Evaluate agent traces with Vertex AI Gen AI evaluation',
    when: (plan) => pillarActive(plan, 'observe'),
    scope: 'agent',
    after: ['deploy', 'cloudrun-deploy', 'otlp-telemetry'],
    why: 'Runs simulated conversations and scores multi-turn task success and tool use.',
    sources: ['eval-cmd-run-inference', 'eval-cmd-evaluate', 'alt-eval-genai-client', 'eval-telemetry-required', 'eval-adk-env'],
    fixedAtCreate: false,
  },
  {
    id: 'verify',
    parts: [],
    pillars: ['observe'],
    title: () => 'Check that it works',
    when: () => true,
    scope: 'agent',
    after: [], // every other step except `enforce`; filled in by buildSteps
    why: 'It reads back what the earlier steps created.',
    sources: [],
    fixedAtCreate: false,
  },
  {
    id: 'enforce',
    parts: ['gatewayOut'],
    pillars: ['gateway'],
    title: () => 'Switch the egress gateway from watch-only to enforcing',
    when: (plan) => plan.watchOnly,
    scope: 'project',
    after: ['verify'],
    why: 'Only after the logs show that every call the agent needs is allowed.',
    sources: ['dry-discover-endpoints', 'dry-iap-enforce-by-removing'],
    fixedAtCreate: false,
  },
]);

/** All 30 StepIds in catalogue order. @type {readonly StepId[]} */
export const STEP_IDS = Object.freeze(CATALOGUE.map((entry) => entry.id));

/**
 * Terraform resource names the documentation gives, by step, each with the fact whose quote holds it.
 * @type {Readonly<Partial<Record<StepId, readonly { name: string, fact: SourceId }[]>>>}
 */
export const TERRAFORM = Object.freeze({
  'gateway-out': [
    { name: 'google_network_services_agent_gateway', fact: 'gw-tf-gateway-egress' },
    { name: 'google_network_services_authz_extension', fact: 'az-tf-extension' },
    { name: 'google_network_security_authz_policy', fact: 'az-tf-policy' },
  ],
  'gateway-in': [{ name: 'google_network_services_agent_gateway', fact: 'gw-tf-gateway-ingress' }],
  deploy: [{ name: 'google_vertex_ai_reasoning_engine', fact: 'rt-cmd-tf-resource' }],
  register: [{ name: 'google_agent_registry_service', fact: 'reg-cmd-tf-service' }],
  'access-policy': [
    { name: 'google_iam_project_access_policy', fact: 'uap-cmd-tf-policy' },
    { name: 'google_iam_projects_policy_binding', fact: 'uap-cmd-tf-binding' },
  ],
});

/* ------------------------------------------------------------------ templates */

/** @type {Template[]} */
const templates = [];

/**
 * Registers one template. The page link is the page of the first fact listed.
 * @param {string} id
 * @param {StepId} step
 * @param {Command['tool']} tool
 * @param {SourceId[]} sources
 * @param {string} code
 * @param {string} [file]
 * @param {SourceId} [page]   for a fragment that is only closing brackets: the fact whose page it comes from
 */
function t(id, step, tool, sources, code, file, page) {
  const first = sources[0] ?? page;
  if (!first) throw new Error(`Template ${id} lists no fact`);
  /** @type {Template} */
  const template = { id, step, tool, code: code.replace(/^\n/, '').replace(/\n$/, ''), sources, url: urlOf(first) };
  if (file) template.file = file;
  templates.push(template);
}

const raw = String.raw;
const D = '$'; // lets a template hold a literal ${...} shell variable

// --- apis
t('apis.gateway', 'apis', 'gcloud', ['gw-cmd-enable-apis'], raw`
gcloud services enable \
    compute.googleapis.com \
    networksecurity.googleapis.com \
    networkservices.googleapis.com \
    iam.googleapis.com \
    iap.googleapis.com \
    agentregistry.googleapis.com \
    --project=PROJECT_ID
`);
t('apis.registry', 'apis', 'gcloud', ['reg-cmd-enable-api'], raw`
gcloud services enable agentregistry.googleapis.com \
    --project=PROJECT_ID
`);
t('apis.access', 'apis', 'gcloud', ['uap-cmd-enable-apis'], raw`
gcloud services enable \
    agentregistry.googleapis.com \
    aiplatform.googleapis.com \
    iam.googleapis.com \
    networkservices.googleapis.com
`);
t('apis.armor', 'apis', 'gcloud', ['arm-cmd-enable-api'], raw`
gcloud services enable modelarmor.googleapis.com
`);
t('apis.governance', 'apis', 'gcloud', ['gov-cmd-apis'], raw`
gcloud services enable \
    aiplatform.googleapis.com \
    agentregistry.googleapis.com \
    networkservices.googleapis.com \
    networksecurity.googleapis.com \
    compute.googleapis.com \
    dns.googleapis.com \
    --project=PROJECT_ID
`);
t('apis.telemetry', 'apis', 'gcloud', ['obs-cmd-enable-apis'], raw`
gcloud services enable aiplatform.googleapis.com serviceusage.googleapis.com telemetry.googleapis.com logging.googleapis.com monitoring.googleapis.com cloudtrace.googleapis.com
`);
t('apis.gke', 'apis', 'gcloud', ['gwh-cmd-gke-apis'], raw`
gcloud services enable \
    agentregistry.googleapis.com \
    certificatemanager.googleapis.com \
    gkehub.googleapis.com \
    iap.googleapis.com \
    modelarmor.googleapis.com \
    networksecurity.googleapis.com \
    networkservices.googleapis.com \
    privateca.googleapis.com \
    serviceextensions.googleapis.com
`);

// --- roles
t('roles.armor-in', 'roles', 'gcloud', ['arm-cmd-role-ingress-callout', 'arm-cmd-role-ingress-user'], raw`
# Screening at the front door: roles for the Agent Runtime service agent.
gcloud projects add-iam-policy-binding AGENT_RUNTIME_PROJECT_ID \
    --member=serviceAccount:service-AGENT_RUNTIME_PROJECT_NUMBER@gcp-sa-aiplatform-re.iam.gserviceaccount.com \
    --role=roles/modelarmor.calloutUser
gcloud projects add-iam-policy-binding MODEL_ARMOR_PROJECT_ID \
    --member=serviceAccount:service-AGENT_RUNTIME_PROJECT_NUMBER@gcp-sa-aiplatform-re.iam.gserviceaccount.com \
    --role=roles/modelarmor.user
`);
t('roles.armor-out', 'roles', 'gcloud', ['arm-cmd-role-egress-callout', 'arm-cmd-role-egress-consumer', 'arm-cmd-role-egress-user'], raw`
# Screening at the exit door: roles for the Service Extensions service agent.
gcloud projects add-iam-policy-binding GATEWAY_PROJECT_ID \
    --member=serviceAccount:service-GATEWAY_PROJECT_NUMBER@gcp-sa-dep.iam.gserviceaccount.com \
    --role=roles/modelarmor.calloutUser
gcloud projects add-iam-policy-binding GATEWAY_PROJECT_ID \
    --member=serviceAccount:service-GATEWAY_PROJECT_NUMBER@gcp-sa-dep.iam.gserviceaccount.com \
    --role=roles/serviceusage.serviceUsageConsumer
gcloud projects add-iam-policy-binding MODEL_ARMOR_PROJECT_ID \
    --member=serviceAccount:service-GATEWAY_PROJECT_NUMBER@gcp-sa-dep.iam.gserviceaccount.com \
    --role=roles/modelarmor.user
`);
t('roles.governance', 'roles', 'gcloud', ['gov-cmd-project-num', 'gov-cmd-service-identity', 'gov-cmd-role-network-admin', 'gov-cmd-role-dns-admin'], raw`
# Action rules: network and DNS roles for the platform's service account.
export PROJECT_NUM=$(gcloud projects describe PROJECT_ID --format="value(projectNumber)")

gcloud beta services identity create \
    --service=aiplatform.googleapis.com \
    --project=PROJECT_ID

gcloud projects add-iam-policy-binding PROJECT_ID \
    --member="serviceAccount:service-${D}{PROJECT_NUM}@gcp-sa-aiplatform.iam.gserviceaccount.com" \
    --role="roles/compute.networkAdmin"

gcloud projects add-iam-policy-binding PROJECT_ID \
    --member="serviceAccount:service-${D}{PROJECT_NUM}@gcp-sa-aiplatform.iam.gserviceaccount.com" \
    --role="roles/dns.admin"
`);

// --- network
t('network.attachment', 'network', 'gcloud', ['gov-cmd-net-attachment'], raw`
# This command is printed on the action-rules set-up page, not on the gateway pages.
gcloud compute network-attachments create NETWORK_ATTACHMENT_NAME \
    --region=LOCATION \
    --subnets=SUBNET_NAME \
    --connection-preference=ACCEPT_AUTOMATIC \
    --project=PROJECT_ID
`);
t('network.template-yaml', 'network', 'file', ['gwn-cmd-template-yaml', 'gwn-cmd-template-name'], raw`
name: projects/AGENT_GATEWAY_PROJECT_NUMBER/locations/LOCATION/agentConnectivityTemplates/CONNECTIVITY_TEMPLATE_NAME
accessPath: AGENT_TO_ANYWHERE
deploymentModel: CENTRALIZED
egressNetworkConfig:
  networkAttachment: projects/NETWORK_ATTACHMENT_PROJECT_NUMBER/regions/NETWORK_ATTACHMENT_REGION/networkAttachments/NETWORK_ATTACHMENT_NAME
# The same snippet has these optional settings:
#   dnsPeeringConfig:
#     domains:
#       - DOMAIN_NAME
#     targetNetwork: projects/TARGET_VPC_PROJECT_ID/global/networks/TARGET_VPC_NETWORK_NAME
#   vpcEgress: VPC_EGRESS_MODE
#   tlsConfig:
#     trustConfig: projects/AGENT_GATEWAY_PROJECT_NUMBER/locations/LOCATION/trustConfigs/TRUST_CONFIG_NAME
#     additionalRoots: ADDITIONAL_ROOTS_OPTION
`, 'agw-connectivity-template.yaml');
t('network.template-import', 'network', 'gcloud', ['gwn-cmd-template-import'], raw`
gcloud network-services agent-connectivity-templates import CONNECTIVITY_TEMPLATE_NAME \
    --source="agw-connectivity-template.yaml" \
    --location=LOCATION
`);

// --- armor-template
t('armor.endpoint', 'armor-template', 'gcloud', ['arm-cmd-endpoint-override'], raw`
gcloud config set api_endpoint_overrides/modelarmor "https://modelarmor.LOCATION.rep.googleapis.com/"
`);
t('armor.template', 'armor-template', 'gcloud', ['arm-cmd-template-create', 'arm-cmd-flag-rai', 'arm-cmd-flag-sdp-basic', 'arm-cmd-flag-pi', 'arm-cmd-flag-url', 'arm-cmd-flag-logging'], raw`
# This template inspects and blocks from the start.
# Google recommends starting in inspect-only, which is useful only with logging on.
# The documentation gives two places to set the mode. Check both pages before you change it.
gcloud model-armor templates create TEMPLATE_ID --project=PROJECT_ID --location=LOCATION \
    --rai-settings-filters='[{ "filterType": "HATE_SPEECH", "confidenceLevel": "MEDIUM_AND_ABOVE" },{ "filterType": "HARASSMENT", "confidenceLevel": "MEDIUM_AND_ABOVE" },{ "filterType": "SEXUALLY_EXPLICIT", "confidenceLevel": "MEDIUM_AND_ABOVE" }]' \
    --basic-config-filter-enforcement=enabled  \
    --pi-and-jailbreak-filter-settings-enforcement=enabled \
    --pi-and-jailbreak-filter-settings-confidence-level=HIGH \
    --malicious-uri-filter-settings-enforcement=enabled \
    --template-metadata-log-operations \
    --template-metadata-log-sanitize-operations
`);

// --- gateway-out
t('gateway-out.yaml', 'gateway-out', 'file', ['gw-cmd-egress-yaml'], raw`
name: AGENT_GATEWAY_NAME
protocols:
  - MCP
googleManaged:
  governedAccessPath: AGENT_TO_ANYWHERE
registries:
  - AGENT_REGISTRY_PATH
`, 'my-agent-gateway-egress.yaml');
t('gateway-out.import', 'gateway-out', 'gcloud', ['gw-cmd-egress-import'], raw`
gcloud network-services agent-gateways import AGENT_GATEWAY_NAME \
 --source="my-agent-gateway-egress.yaml" \
 --location=LOCATION
`);
t('gateway-out.yaml-vpc', 'gateway-out', 'file', ['gwn-cmd-gateway-field'], raw`
name: AGENT_GATEWAY_NAME
protocols:
  - MCP
googleManaged:
  governedAccessPath: AGENT_TO_ANYWHERE
agentConnectivityTemplate: projects/AGENT_GATEWAY_PROJECT_NUMBER/locations/LOCATION/agentConnectivityTemplates/CONNECTIVITY_TEMPLATE_NAME
registries:
  - AGENT_REGISTRY_PATH
`, 'my-agent-gateway-vpc-egress.yaml');
t('gateway-out.import-vpc', 'gateway-out', 'gcloud', ['gwn-cmd-gateway-import'], raw`
gcloud network-services agent-gateways import AGENT_GATEWAY_NAME \
    --source="my-agent-gateway-vpc-egress.yaml" \
    --location=LOCATION
`);
t('gateway-out.check-watch', 'gateway-out', 'file', ['az-cmd-iap-ext', 'dry-cmd-iap'], raw`
# Watch-only: the door watches and logs; it blocks nothing yet.
name: AUTHORIZATION_EXTENSION_NAME
service: iap.googleapis.com
failOpen: false
timeout: 1s
metadata:
  iapPolicyVersion: "V2"
  iamEnforcementMode: "DRY_RUN"
`, 'iap-request-authz-extension.yaml');
t('gateway-out.check-import', 'gateway-out', 'gcloud', ['az-cmd-iap-ext-import', 'az-cmd-iap-ext-import-nobeta'], raw`
# Another page prints this import without "beta":
#   gcloud service-extensions authz-extensions import my-iap-request-authz-ext \ --source=iap-request-authz-extension.yaml \ --location=LOCATION
gcloud beta service-extensions authz-extensions import AUTHORIZATION_EXTENSION_NAME \
  --source=iap-request-authz-extension.yaml \
  --location=LOCATION
`);
t('gateway-out.policy', 'gateway-out', 'file', ['az-cmd-iap-policy', 'az-cmd-policy-target'], raw`
name: AUTHORIZATION_POLICY_NAME
target:
  resources:
    - "projects/PROJECT_ID/locations/LOCATION/agentGateways/AGENT_GATEWAY_NAME"
policyProfile: REQUEST_AUTHZ
action: CUSTOM
customProvider:
  authzExtension:
    resources:
      - "projects/PROJECT_ID/locations/LOCATION/authzExtensions/AUTHORIZATION_EXTENSION_NAME"
`, 'iap-request-authz-policy.yaml');
t('gateway-out.policy-import', 'gateway-out', 'gcloud', ['az-cmd-iap-policy-import'], raw`
gcloud network-security authz-policies import AUTHORIZATION_POLICY_NAME \
  --source=iap-request-authz-policy.yaml \
  --location=LOCATION
`);

// --- gateway-in
t('gateway-in.yaml', 'gateway-in', 'file', ['gw-cmd-ingress-yaml'], raw`
name: AGENT_GATEWAY_NAME
protocols:
  - MCP
googleManaged:
  governedAccessPath: CLIENT_TO_AGENT
`, 'my-agent-gateway-ingress.yaml');
t('gateway-in.import', 'gateway-in', 'gcloud', ['gw-cmd-ingress-import'], raw`
gcloud network-services agent-gateways import AGENT_GATEWAY_NAME \
 --source="my-agent-gateway-ingress.yaml" \
 --location=LOCATION
`);

// --- armor-attach
t('armor-attach.ext', 'armor-attach', 'file', ['az-cmd-ma-ext', 'az-cmd-ma-ext-templates'], raw`
name: my-ma-content-authz-ext
service: modelarmor.LOCATION.rep.googleapis.com
metadata:
  model_armor_settings: '[
    {
    "response_template_id": "projects/MODEL_ARMOR_PROJECT_ID/locations/LOCATION/templates/TEMPLATE_ID",
    "request_template_id": "projects/MODEL_ARMOR_PROJECT_ID/locations/LOCATION/templates/TEMPLATE_ID"
    }
  ]'
failOpen: false
timeout: 1s
`, 'ma-content-authz-extension.yaml');
t('armor-attach.ext-import', 'armor-attach', 'gcloud', ['az-cmd-ma-ext-import'], raw`
gcloud service-extensions authz-extensions import my-ma-content-authz-ext \
   --source=ma-content-authz-extension.yaml \
   --location=LOCATION
`);
t('armor-attach.policy-out', 'armor-attach', 'file', ['az-cmd-ma-policy', 'az-cmd-ma-policy-rule', 'az-cmd-policy-target'], raw`
# Screening for the exit door.
name: my-ma-content-authz-policy
target:
  resources:
    - "projects/PROJECT_ID/locations/LOCATION/agentGateways/AGENT_GATEWAY_NAME"
policyProfile: CONTENT_AUTHZ
action: CUSTOM
customProvider:
  authzExtension:
    resources:
      - "projects/PROJECT_ID/locations/LOCATION/authzExtensions/my-ma-content-authz-ext"
httpRules:
  - to:
      operations: [ { "paths": [ { "prefix": "/" } ] } ]
    when: >
      request.headers['content-type'] == 'application/json' ||
      request.headers['content-type'].startsWith('text/')
`, 'ma-content-authz-policy.yaml');
t('armor-attach.policy-in', 'armor-attach', 'file', ['az-cmd-ma-policy', 'az-cmd-policy-target'], raw`
# Screening for the front door.
name: my-ma-content-authz-policy
target:
  resources:
    - "projects/PROJECT_ID/locations/LOCATION/agentGateways/AGENT_GATEWAY_NAME"
policyProfile: CONTENT_AUTHZ
action: CUSTOM
customProvider:
  authzExtension:
    resources:
      - "projects/PROJECT_ID/locations/LOCATION/authzExtensions/my-ma-content-authz-ext"
`, 'ma-content-authz-policy.yaml');
t('armor-attach.policy-import', 'armor-attach', 'gcloud', ['az-cmd-ma-policy-import'], raw`
gcloud network-security authz-policies import my-ma-content-authz-policy \
  --source=ma-content-authz-policy.yaml \
  --location=LOCATION
`);

// --- auth-provider
t('auth.api-key', 'auth-provider', 'gcloud', ['am-cmd-create-api-key'], raw`
# For an outside service that takes a key or password.
gcloud agent-identity auth-providers create AUTH_PROVIDER_NAME \
    --project="PROJECT_ID" \
    --location="LOCATION" \
    --api-key="API_KEY"
`);
t('auth.2lo', 'auth-provider', 'gcloud', ['am-cmd-create-2lo'], raw`
# For an outside service that supports OAuth between machines (2-legged OAuth).
gcloud agent-identity auth-providers create AUTH_PROVIDER_NAME \
    --location="LOCATION" \
    --two-legged-oauth-client-id="CLIENT_ID" \
    --two-legged-oauth-client-secret="CLIENT_SECRET" \
    --two-legged-oauth-token-url="TOKEN_URL"
`);
t('auth.3lo', 'auth-provider', 'gcloud', ['am-cmd-create-3lo', 'am-cmd-callback-uri'], raw`
# For acting as the person who asked (3-legged OAuth).
# Callback address to register with the outside service's OAuth client:
#   https://agentidentitycredentials.googleapis.com/v1/projects/PROJECT_ID/locations/LOCATION/authProviders/AUTH_PROVIDER_NAME/oauthcallback
gcloud agent-identity auth-providers create AUTH_PROVIDER_NAME \
    --project="PROJECT_ID" \
    --location="LOCATION" \
    --three-legged-oauth-client-id="CLIENT_ID" \
    --three-legged-oauth-client-secret="CLIENT_SECRET" \
    --three-legged-oauth-authorization-url="AUTHORIZATION_URL" \
    --three-legged-oauth-token-url="TOKEN_URL" \
    --three-legged-oauth-default-continue-uri="DEFAULT_CONTINUE_URI"
`);

// --- agent-roles
t('agent-roles.grant', 'agent-roles', 'gcloud', ['id-cmd-principalset-project', 'id-cmd-grant-baseline'], raw`
# Grant all agents in a project the following role
# The page's own example uses --role=roles/serviceusage.serviceUsageConsumer
gcloud RESOURCE_TYPE add-iam-policy-binding RESOURCE_ID \
--member="principalSet://agents.global.org-ORGANIZATION_ID.system.id.goog/attribute.platformContainer/aiplatform/projects/PROJECT_NUMBER" \
--role="ROLE_NAME"
`);

// --- telemetry
t('telemetry.langchain', 'telemetry', 'python', ['obs-cmd-enable-tracing-flag'], raw`
from vertexai.agent_engines import LangchainAgent
agent = LangchainAgent(
    model=model, # Required.
    tools=[get_exchange_rate], # Optional.
    enable_tracing=True, # [New] Optional.
)
`);

// --- deploy (Python fragments, joined in this order)
t('deploy.client', 'deploy', 'python', ['rt-cmd-client-agentplatform', 'rt-cmd-client-vertexai'], raw`
import agentplatform
from agentplatform import types
# Mandatory for cross-project deployment and for use of the framework-specific templates.
client = agentplatform.Client(project=GCP_PROJECT, location=GCP_REGION)
# The set-up page still prints the older name for the same client:
#   client = vertexai.Client( # For service interactions via client.agent_engines project="PROJECT_ID", location="LOCATION", )
`);
t('deploy.req-langchain', 'deploy', 'python', ['fw-cmd-req-langchain'], raw`
# Packages the deploy page lists for LangChain: "google-cloud-aiplatform[agent_engines,langchain]",
`);
t('deploy.req-langgraph', 'deploy', 'python', ['fw-cmd-req-langgraph'], raw`
# Packages the deploy page lists for LangGraph: "google-cloud-aiplatform[agent_engines,langgraph]",
`);
t('deploy.req-ag2', 'deploy', 'python', ['fw-cmd-req-ag2'], raw`
# Packages the deploy page lists for AG2: "google-cloud-aiplatform[agent_engines,ag2]",
`);
t('deploy.req-llamaindex', 'deploy', 'python', ['fw-cmd-req-llamaindex'], raw`
# Packages the deploy page lists for LlamaIndex: "google-cloud-aiplatform[agent_engines,llama_index]",
`);
t('deploy.cmek-key', 'deploy', 'python', [], raw`
# The fully qualified key name
kms_key_name = "projects/PROJECT_ID/locations/LOCATION/keyRings/KEY_RING/cryptoKeys/KEY_NAME"
`, undefined, 'rt-cmd-opt-cmek');
t('deploy.call', 'deploy', 'python', ['gw-cmd-deploy-call'], raw`
remote_agent = client.runtimes.create(
  agent=local_agent,
  config={
`);
t('deploy.door-out', 'deploy', 'python', ['gw-cmd-deploy-egress'], raw`
      # The page prints the gateway name without quotes. They are added here.
      "agent_gateway_config": {
        "agent_to_anywhere_config": {"agent_gateway": projects/AGENT_GATEWAY_PROJECT_ID/locations/REGION/agentGateways/AGENT_GATEWAY_TO_ANYWHERE_NAME}
      },
`);
t('deploy.door-in', 'deploy', 'python', ['gw-cmd-deploy-ingress'], raw`
      # The page prints the gateway name without quotes. They are added here.
      "agent_gateway_config": {
        "client_to_agent_config": {"agent_gateway": projects/PROJECT_ID/locations/REGION/agentGateways/AGENT_GATEWAY_CLIENT_TO_AGENT_NAME}
      },
`);
// Both doors: the page shows each key in its own example. The two lines are copied from those examples.
t('deploy.door-both', 'deploy', 'python', ['gw-cmd-deploy-ingress'], raw`
      # The page prints the gateway names without quotes. They are added here.
      # The page shows each door in its own example; this block holds both keys.
      "agent_gateway_config": {
        "agent_to_anywhere_config": {"agent_gateway": projects/AGENT_GATEWAY_PROJECT_ID/locations/REGION/agentGateways/AGENT_GATEWAY_TO_ANYWHERE_NAME},
        "client_to_agent_config": {"agent_gateway": projects/PROJECT_ID/locations/REGION/agentGateways/AGENT_GATEWAY_CLIENT_TO_AGENT_NAME}
      },
`);
t('deploy.identity', 'deploy', 'python', ['gw-cmd-deploy-identity'], raw`
      "identity_type": types.IdentityType.AGENT_IDENTITY,
`);
t('deploy.cmek', 'deploy', 'python', ['rt-cmd-opt-cmek'], raw`
      "encryption_spec": {"kms_key_name": kms_key_name},
`);
t('deploy.env-door', 'deploy', 'python', ['gw-cmd-deploy-env'], raw`
      # https://docs.cloud.google.com/gemini-enterprise-agent-platform/scale/runtime/agent-identity#opt-out-caa
      "env_vars": {
        "GOOGLE_API_PREVENT_AGENT_TOKEN_SHARING_FOR_GCP_SERVICES": False,
      }
`);
t('deploy.env-records', 'deploy', 'python', ['obs-cmd-env-telemetry', 'obs-cmd-env-semconv', 'obs-cmd-env-content', 'obs-consent'], raw`
      "env_vars": {
        # Activity records: traces, logs and measurements, without prompt or reply text.
        "GOOGLE_CLOUD_AGENT_ENGINE_ENABLE_TELEMETRY": "true",
        # To record prompt and reply text as well, uncomment the next two lines.
        # Ensure you have any necessary end user consents, notices, and data handling policies in place for your collection of this information.
        # "OTEL_SEMCONV_STABILITY_OPT_IN": "gen_ai_latest_experimental",
        # "OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT": "EVENT_ONLY",
      }
`);
t('deploy.env-door-records', 'deploy', 'python', ['gw-cmd-deploy-env', 'obs-cmd-env-telemetry', 'obs-cmd-env-semconv', 'obs-cmd-env-content', 'obs-consent'], raw`
      # https://docs.cloud.google.com/gemini-enterprise-agent-platform/scale/runtime/agent-identity#opt-out-caa
      "env_vars": {
        "GOOGLE_API_PREVENT_AGENT_TOKEN_SHARING_FOR_GCP_SERVICES": False,
        # Activity records: traces, logs and measurements, without prompt or reply text.
        "GOOGLE_CLOUD_AGENT_ENGINE_ENABLE_TELEMETRY": "true",
        # To record prompt and reply text as well, uncomment the next two lines.
        # Ensure you have any necessary end user consents, notices, and data handling policies in place for your collection of this information.
        # "OTEL_SEMCONV_STABILITY_OPT_IN": "gen_ai_latest_experimental",
        # "OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT": "EVENT_ONLY",
      }
`);
t('deploy.tail', 'deploy', 'python', [], raw`
  },
)
`, undefined, 'gw-cmd-deploy-call');
t('deploy.cloudrun', 'cloudrun-deploy', 'gcloud', ['gwh-cmd-run-deploy', 'gwh-cmd-run-env', 'id-cmd-cloud-run-flags', 'reg-cmd-cloud-run-agent-flag'], raw`
gcloud beta run deploy SERVICE_NAME \
 --image=IMAGE_URL \
 --network=VPC_NETWORK_NAME \
 --subnet=VPC_SUBNET_NAME \
 --vpc-egress=all \
 --functional-type=agent \
 --identity-type=agent-identity \
 --ambient-networking \
 --set-env-vars="GOOGLE_API_USE_CLIENT_CERTIFICATE=false,GOOGLE_API_USE_MTLS_ENDPOINT=never" \
 --region=REGION \
 --project=PROJECT_ID
`);
t('cloudrun.multiregion', 'cloudrun-deploy', 'gcloud', ['ha-run-multiregion-cmd'], raw`
gcloud run deploy SERVICE_NAME \
    --image=IMAGE_URL \
    --regions=REGIONS
`);

// --- v2 alternative steps
t('secret.env', 'secret-manager', 'python', ['rt-cmd-opt-secret-env'], raw`
# Expose a Secret Manager secret as an environment variable in the Agent Runtime deploy config.
"secret_env": {
    "CLOUD_SQL_CREDENTIALS_SECRET": {"secret": SECRET_ID, "version": SECRET_VERSION_ID},
}
`);
t('direct-armor.prompt', 'direct-armor', 'rest', ['alt-arm-direct-sanitize-prompt'], raw`
# Screen a user prompt at the regional Model Armor endpoint.
curl -X POST \
  -H "Authorization: Bearer $(gcloud auth print-access-token)" \
  -H "Content-Type: application/json" \
  -d REQUEST_BODY \
  "https://modelarmor.LOCATION.rep.googleapis.com/v1/projects/PROJECT_ID/locations/LOCATION/templates/TEMPLATE_ID:sanitizeUserPrompt"
`);
t('direct-armor.response', 'direct-armor', 'rest', ['alt-arm-direct-sanitize-response'], raw`
# Screen a model response at the regional Model Armor endpoint.
curl -X POST \
  -H "Authorization: Bearer $(gcloud auth print-access-token)" \
  -H "Content-Type: application/json" \
  -d REQUEST_BODY \
  "https://modelarmor.LOCATION.rep.googleapis.com/v1/projects/PROJECT_ID/locations/LOCATION/templates/TEMPLATE_ID:sanitizeModelResponse"
`);
t('otlp.endpoint', 'otlp-telemetry', 'file', ['alt-obs-otlp-url'], raw`
# Documented OTLP Telemetry API endpoint URL: https://telemetry.googleapis.com
# Java/JVM system property example from docs (Python OpenTelemetry SDKs set OTEL_EXPORTER_OTLP_ENDPOINT="https://telemetry.googleapis.com"):
-Dotel.exporter.otlp.endpoint=https://telemetry.googleapis.com
`, 'otel.properties');
t('eval.run', 'genai-eval', 'python', ['eval-cmd-run-inference'], raw`
traces = client.evals.run_inference(
    agent=my_agent,
    src=eval_dataset,
    config={"user_simulator_config": {"max_turn": 5}}
)
`);
t('eval.score', 'genai-eval', 'python', ['eval-cmd-evaluate'], raw`
eval_result = client.evals.evaluate(
    traces=traces,
    metrics=[ "MULTI_TURN_TASK_SUCCESS", "MULTI_TURN_TOOL_USE_QUALITY" ]
)
`);

// --- register
t('register.mcp', 'register', 'gcloud', ['reg-cmd-register-mcp'], raw`
gcloud agent-registry services create SERVER_NAME \
    --project=PROJECT_ID \
    --location=REGION \
    --display-name="DISPLAY_NAME" \
    --mcp-server-spec-type=tool-spec \
    --mcp-server-spec-content=toolspec.json \
    --interfaces=url=SERVER_URL,protocolBinding=PROTOCOL
`);
t('register.a2a', 'register', 'gcloud', ['reg-cmd-register-a2a'], raw`
gcloud agent-registry services create AGENT_NAME \
    --project=PROJECT_ID \
    --location=REGION \
    --display-name="DISPLAY_NAME" \
    --agent-spec-type=a2a-agent-card \
    --agent-spec-content=agent-card.json
`);
t('register.endpoint', 'register', 'gcloud', ['reg-cmd-register-endpoint'], raw`
gcloud agent-registry services create ENDPOINT_NAME \
    --project=PROJECT_ID \
    --location=REGION \
    --display-name="DISPLAY_NAME" \
    --endpoint-spec-type=no-spec \
    --interfaces=url=ENDPOINT_URL,protocolBinding=PROTOCOL
`);

// --- auth-binding
t('auth-binding.grant', 'auth-binding', 'gcloud', ['am-cmd-grant-user'], raw`
gcloud agent-identity auth-providers add-iam-policy-binding AUTH_PROVIDER_NAME \
    --project="PROJECT_ID" \
    --location="LOCATION" \
    --role="roles/agentidentity.user" \
    --member="principal://agents.global.org-ORGANIZATION_ID.system.id.goog/resources/aiplatform/projects/PROJECT_NUMBER/locations/LOCATION/reasoningEngines/ENGINE_ID"
`);
t('auth-binding.binding', 'auth-binding', 'gcloud', ['am-cmd-binding'], raw`
gcloud agent-registry bindings create BINDING_NAME \
    --project=PROJECT_ID \
    --location=REGION \
    --display-name="DISPLAY_NAME" \
    --source-identifier="SOURCE_ID" \
    --target-identifier="TARGET_ID" \
    --auth-provider-binding="projects/PROJECT_ID/locations/REGION/authProviders/AUTH_PROVIDER_ID"
`);

// --- access-policy (JSON fragments of one rules file, then create and attach)
t('access.rules-open', 'access-policy', 'file', ['uap-cmd-rule-json', 'id-cmd-principal-runtime', 'gw-cmd-allowlist-1', 'gw-cmd-allowlist-2', 'gw-cmd-allowlist-3'], raw`
[
  {
    "description": "Allow the agent to reach Google's own hosts and its model",
    "effect": "ALLOW",
    "principals": [
      "principal://agents.global.org-ORGANIZATION_ID.system.id.goog/resources/aiplatform/projects/PROJECT_NUMBER/locations/LOCATION/reasoningEngines/AGENT_ENGINE_ID"
    ],
    "operation": {
      "permissions": ["iap.googleapis.com/resources.egressViaIAP"]
    },
    "conditions": {
      "iap.googleapis.com": {
        "expression": "(destination.is_registered == false) && (destination.unregistered.host in ['agentregistry.googleapis.com', 'logging.googleapis.com', 'logging.mtls.googleapis.com', 'telemetry.googleapis.com', 'telemetry.mtls.googleapis.com', 'cloudtrace.googleapis.com', 'cloudtrace.mtls.googleapis.com', 'monitoring.googleapis.com', 'monitoring.mtls.googleapis.com', 'secretmanager.googleapis.com', 'secretmanager.mtls.googleapis.com', 'cloudresourcemanager.googleapis.com', 'cloudresourcemanager.mtls.googleapis.com', 'iamcredentials.googleapis.com', 'iamcredentials.mtls.googleapis.com', 'aiplatform.googleapis.com', 'aiplatform.mtls.googleapis.com', 'REGION-aiplatform.googleapis.com', 'REGION-aiplatform.mtls.googleapis.com', 'aiplatform.REGION.rep.googleapis.com'])"
      }
    }
  }
`, 'agent-access-policy.json');
t('access.rules-listed', 'access-policy', 'file', ['uap-cmd-rule-json', 'id-cmd-principal-runtime', 'uap-cmd-expr-registry'], raw`
  ,
  {
    "description": "Allow the agent to reach the destinations on the approved list",
    "effect": "ALLOW",
    "principals": [
      "principal://agents.global.org-ORGANIZATION_ID.system.id.goog/resources/aiplatform/projects/PROJECT_NUMBER/locations/LOCATION/reasoningEngines/AGENT_ENGINE_ID"
    ],
    "operation": {
      "permissions": ["iap.googleapis.com/resources.egressViaIAP"]
    },
    "conditions": {
      "iap.googleapis.com": {
        "expression": "destination.is_registered == true && destination.agent_registry.location == 'us-central1'"
      }
    }
  }
`, 'agent-access-policy.json');
t('access.rules-close', 'access-policy', 'file', [], raw`
]
`, 'agent-access-policy.json', 'uap-cmd-rule-json');
t('access.create', 'access-policy', 'gcloud', ['uap-cmd-create', 'gw-cmd-sessions-url', 'gw-cmd-memories-url'], raw`
# If the agent uses Sessions or Memory Bank, add these addresses to the rules file first:
#   https://REGION-aiplatform.googleapis.com/API_VERSION/projects/PROJECT_ID/locations/REGION/reasoningEngines/RESOURCE_ID/sessions
#   https://REGION-aiplatform.googleapis.com/API_VERSION/projects/PROJECT_ID/locations/REGION/reasoningEngines/RESOURCE_ID/memories
gcloud iam access-policies create POLICY_NAME \
    --details-rules=POLICY_FILE \
    --project=PROJECT_ID \
    --location=global
`);
t('access.bind', 'access-policy', 'gcloud', ['uap-cmd-bind', 'uap-cmd-target-gateway'], raw`
# The rules are attached to the exit door: //networkservices.googleapis.com/projects/PROJECT_ID/locations/LOCATION/agentGateways/GATEWAY_NAME
gcloud iam policy-bindings create BINDING_NAME \
    --policy="projects/PROJECT_ID/locations/global/accessPolicies/POLICY_NAME" \
    --target-resource="TARGET_RESOURCE" \
    --project=PROJECT_ID \
    --location=global
`);

// --- grant-data
t('grant-data.identity', 'grant-data', 'gcloud', ['id-cmd-effective-identity'], raw`
# Read the agent's identity.
gcloud ai reasoning-engines describe RESOURCE_ID \
    --project=PROJECT_ID \
    --location=LOCATION \
    --format="value(spec.effectiveIdentity)"
`);
t('grant-data.grant', 'grant-data', 'gcloud', ['id-cmd-grant-role'], raw`
# Run once for each data resource and role the agent needs.
gcloud RESOURCE_TYPE add-iam-policy-binding RESOURCE_ID \
    --member="principal://agents.global.org-ORGANIZATION_ID.system.id.goog/resources/aiplatform/projects/PROJECT_NUMBER/locations/LOCATION/reasoningEngines/AGENT_ENGINE_ID" \
    --role="ROLE_NAME" \
# (the page prints a trailing backslash after the role; nothing follows it)
`);

// --- governance-engine
t('governance.engine', 'governance-engine', 'gcloud', ['gov-cmd-engine-google'], raw`
gcloud beta ai semantic-governance-policy-engine update \
--location=LOCATION \
--project=PROJECT_ID \
--gateway-config="name='GATEWAY_NAME',network=NETWORK_NAME,subnetwork=SUBNETWORK_NAME,dns-zone-name=DNS_NAME"
`);
t('governance.describe', 'governance-engine', 'gcloud', ['gov-cmd-engine-describe'], raw`
# Read the engine's DNS hostname (dnsRecord) from the output. The next file uses it.
gcloud beta ai semantic-governance-policy-engine describe \
    --location=LOCATION \
    --project=PROJECT_ID
`);
t('governance.ext', 'governance-engine', 'file', ['gov-cmd-ext-yaml'], raw`
name: AUTHZ_EXTENSION_NAME
service: SGP_DNS_HOSTNAME
authority: SGP_DNS_HOSTNAME
failOpen: false
loadBalancingScheme: LOAD_BALANCING_SCHEME_UNSPECIFIED
`, 'authz-ext.yaml');
t('governance.ext-import', 'governance-engine', 'gcloud', ['gov-cmd-ext-import'], raw`
gcloud service-extensions authz-extensions import AUTHZ_EXTENSION_NAME \
    --source=authz-ext.yaml \
    --location=LOCATION \
    --project=PROJECT_ID
`);
t('governance.policy', 'governance-engine', 'file', ['gov-cmd-policy-head', 'gov-cmd-policy-when', 'gov-cmd-policy-tail'], raw`
name: AUTHZ_POLICY_NAME
target:
  loadBalancingScheme: LOAD_BALANCING_SCHEME_UNSPECIFIED
  resources:
  - projects/PROJECT_ID/locations/LOCATION/agentGateways/AGENT_GATEWAY_NAME
httpRules:
- to:
    operations:
    - paths:
      - prefix: /
  when: "!request.headers['content-type'].startsWith('application/grpc') && (request.path.contains(':generateContent') || request.path.contains(':rawPredict') || request.path.contains('/v1/messages') || request.path.contains('/chat/completions'))"
action: CUSTOM
policyProfile: CONTENT_AUTHZ
customProvider:
  authzExtension:
    resources:
    - projects/PROJECT_ID/locations/LOCATION/authzExtensions/AUTHZ_EXTENSION_NAME
`, 'authz-policy.yaml');
t('governance.policy-import', 'governance-engine', 'gcloud', ['gov-cmd-policy-import'], raw`
gcloud network-security authz-policies import AUTHZ_POLICY_NAME \
    --source=authz-policy.yaml \
    --location=LOCATION \
    --project=PROJECT_ID
`);

// --- governance-policy
t('governance.agents-list', 'governance-policy', 'gcloud', ['gov-cmd-agents-list'], raw`
# Find the agent's entry in the approved list.
gcloud alpha agent-registry agents list \
    --project=PROJECT_ID \
    --location=LOCATION
`);
t('governance.endpoint', 'governance-policy', 'gcloud', ['gov-cmd-endpoint-override'], raw`
gcloud config set api_endpoint_overrides/aiplatform \
    https://LOCATION-aiplatform.googleapis.com/
`);
t('governance.rule', 'governance-policy', 'gcloud', ['gov-cmd-policy-create', 'gov-cmd-flag-agent', 'gov-cmd-flag-constraint'], raw`
# One rule set for the whole agent. NLC_TEXT is your rule in plain language.
gcloud beta ai semantic-governance-policies create POLICY_ID \
    --location=LOCATION \
    --display-name="DISPLAY_NAME" \
    --description="DESCRIPTION" \
    --agent=projects/PROJECT_ID/locations/LOCATION/agents/AGENT_ID \
    --natural-language-constraint="NLC_TEXT" \
    --project=PROJECT_ID
`);

// --- publish-ge
t('publish.register', 'publish-ge', 'rest', ['ge-cmd-register-url', 'ge-cmd-register-body'], raw`
curl -X POST \
  -H "Authorization: Bearer $(gcloud auth print-access-token)" \
  -H "Content-Type: application/json" \
  -H "X-Goog-User-Project: PROJECT_ID" \
  "https://ENDPOINT_LOCATION-discoveryengine.googleapis.com/v1alpha/projects/PROJECT_ID/locations/global/collections/default_collection/engines/APP_ID/assistants/default_assistant/agents" \
  -d '{
    "displayName": "DISPLAY_NAME",
    "description": "DESCRIPTION",
    "adkAgentDefinition": {
      "provisionedReasoningEngine": {
        "reasoningEngine": "projects/PROJECT_ID/locations/RESOURCE_LOCATION/reasoningEngines/RESOURCE_ID"
      }
    }
  }'
`);

// --- verify
t('verify.binding', 'verify', 'rest', ['gw-cmd-verify-binding'], raw`
# Shows the doors the agent is bound to. "null" means the binding failed.
curl -s -X GET \
  -H "Authorization: Bearer $(gcloud auth print-access-token)" \
  "https://REGION-aiplatform.googleapis.com/v1/projects/AGENT_RUNTIME_PROJECT_ID/locations/REGION/reasoningEngines/RESOURCE_ID" \
  | jq '.spec.deploymentSpec.agentGatewayConfig'
`);
t('verify.query', 'verify', 'rest', ['rt-cmd-query-rest'], raw`
# A test question, as printed on the page. Change the message to suit your agent.
curl -X POST \
 -H "Authorization: Bearer $(gcloud auth print-access-token)" \
 -H "Content-Type: application/json; charset=utf-8" \
 -d '{
 "class_method": "async_stream_query",
 "input": {
 "user_id": "terraform_test_user",
 "message": "What is the temperature in Seattle?"
 }
 }' \
 "https://${D}{LOCATION}-aiplatform.googleapis.com/v1/projects/${D}{PROJECT_ID}/locations/${D}{LOCATION}/reasoningEngines/${D}{REASONING_ENGINE_ID}:streamQuery?alt=sse"
`);
t('verify.denied', 'verify', 'gcloud', ['uap-cmd-verify-denied'], raw`
# Calls the access rules turned down.
gcloud logging read \
    'protoPayload.serviceName="iap.googleapis.com" AND protoPayload.authorizationInfo.permission="iap.resources.egressViaIAP" AND protoPayload.status.code!=0' \
    --project=PROJECT_ID \
    --limit=20
`);

// --- enforce
t('enforce.check', 'enforce', 'file', ['az-cmd-iap-ext'], raw`
# The same file as before, without the watch-only line.
name: AUTHORIZATION_EXTENSION_NAME
service: iap.googleapis.com
failOpen: false
timeout: 1s
metadata:
  iapPolicyVersion: "V2"
`, 'iap-request-authz-extension.yaml');
t('enforce.import', 'enforce', 'gcloud', ['dry-cmd-enforce-import'], raw`
gcloud service-extensions authz-extensions import EXTENSION_NAME \
    --source=iap-request-authz-extension.yaml \
    --location=LOCATION
`);

/**
 * Raw command templates, before substitution (SPEC 10.3).
 * @type {readonly Template[]}
 */
export const TEMPLATES = Object.freeze(templates.map((template) => Object.freeze(template)));

/** @type {Map<string, Template>} */
const TEMPLATE_BY_ID = new Map(TEMPLATES.map((template) => [template.id, template]));

/* ------------------------------------------------------------------ notes (no command) */

const NO_COMMAND = 'The documentation gives no command for this step.';

/**
 * Sentences printed where the documentation gives no command. `{host}` is replaced by the host's name.
 * @type {Readonly<Record<string, { text: string, sources: SourceId[] }>>}
 */
export const NOTES = Object.freeze({
  'apis.runtime': {
    text: `${NO_COMMAND} Switch these on in the console: the platform API, Cloud Storage, Cloud Logging, Cloud Monitoring, Telemetry, Cloud Trace and Resource Manager.`,
    sources: ['rt-apis'],
  },
  'apis.auth': {
    text: `${NO_COMMAND} The vault's service to switch on is agentidentity.googleapis.com.`,
    sources: ['id-api-agentidentity'],
  },
  'apis.ge': {
    text: `${NO_COMMAND} Switch on the Discovery Engine API.`,
    sources: ['ge-api'],
  },
  'roles.deployer': {
    text: `${NO_COMMAND} Ask your administrator for the Agent Platform User role (roles/aiplatform.user) on the project.`,
    sources: ['rt-role-user'],
  },
  'roles.access': {
    text: `${NO_COMMAND} Writing and attaching access rules takes the Access Policy Admin role (roles/iam.accessPolicyAdmin).`,
    sources: ['uap-role-author'],
  },
  'roles.auth': {
    text: `${NO_COMMAND} Managing vault entries takes the Agent Identity Editor role (roles/agentidentity.editor).`,
    sources: ['am-role-editor'],
  },
  'roles.registry': {
    text: `${NO_COMMAND} Listing destinations takes the Agent Registry API Editor role (roles/agentregistry.editor).`,
    sources: ['reg-role-editor'],
  },
  'network.attachment': {
    text: 'The gateway pages give no command for the network attachment. It accepts connections automatically (--connection-preference=ACCEPT_AUTOMATIC). Its subnet is at least a /28 and has Private Google Access on.',
    sources: ['gwn-attach-accept-auto', 'gwn-subnet-28', 'gwn-private-google-access'],
  },
  'access.constraint': {
    text: `${NO_COMMAND} If your organisation enforces constraints/iam.managed.disableAccessPolicyBindings, have it switched off before you attach the rules.`,
    sources: ['uap-cmd-constraint'],
  },
  'access.unlisted': {
    text: 'Your destinations are not on the approved list. Add a rule to the rules file that spells out each address. The page shows the form.',
    sources: ['reg-unregistered-needs-policy', 'uap-cmd-expr-unregistered'],
  },
  'telemetry.langgraph': {
    text: 'Set enable_tracing=True when you develop the LangGraph agent.',
    sources: ['obs-langgraph-flag'],
  },
  'telemetry.custom': {
    text: 'This agent sends its own records in the OpenTelemetry format. The page links to the guide for custom agents.',
    sources: ['obs-custom-otel', 'obs-needs-setup'],
  },
  'deploy.custom': {
    text: 'For your own code, the deploy page gives the same call with source files or a container image in place of the agent object.',
    sources: ['rt-cmd-create-source', 'rt-cmd-create-container'],
  },
  'deploy.cloudrun-flags': {
    text: 'Add these flags to the deploy command: --identity-type=agent-identity for its own identity, --functional-type=agent to list it.',
    sources: ['id-cmd-cloud-run-flags', 'reg-cmd-cloud-run-agent-flag'],
  },
  'deploy.gke-lines': {
    text: 'Add this annotation to the pod template for its own identity: iam.gke.io/spiffe-identity-type: agent-identity. Add this label to list it: registry.gke.io/functional-type: "AGENT".',
    sources: ['id-cmd-gke-annotation', 'reg-cmd-gke-agent-label'],
  },
  'publish.share': {
    text: 'To let people use the agent in the Gemini Enterprise web app, share it with them. The page links to the steps.',
    sources: ['ge-share'],
  },
  'publish.a2a': {
    text: 'Register it as an A2A agent (Preview). See the page for the steps.',
    sources: ['ge-a2a-any-host'],
  },
  'verify.logs': {
    text: 'In Logs Explorer, read the egress gateway\'s log with this query:\nresource.type="networkservices.googleapis.com/Gateway"\nresource.labels.location="REGION"\nresource.labels.gateway_name="AGENT_GATEWAY_NAME"',
    sources: ['gw-cmd-log-query'],
  },
  'verify.identity': {
    text: 'Send the agent a test request and read its logs.',
    sources: ['obs-cmd-log-query'],
  },
  'host.cloudrun': {
    text: 'This tool gives full commands for Agent Runtime only. For {host}, follow the set-up page.',
    sources: ['gwh-cmd-run-deploy'],
  },
  'host.gke': {
    text: 'This tool gives full commands for Agent Runtime only. For {host}, follow the set-up page.',
    sources: ['gwh-cmd-gke-apis'],
  },
  'host.other': {
    text: 'This tool gives full commands for Agent Runtime only. For {host}, follow the set-up page.',
    sources: ['gwh-cmd-xc-apis-1'],
  },
  'cloudrun.sa': {
    text: 'Use a dedicated Cloud Run service identity instead of the default Compute Engine service account, which may hold the Editor role.',
    sources: ['alt-id-run-service-identity', 'alt-id-run-avoid-default-sa'],
  },
  'v2.alb-armor-ingress': {
    text: 'The documentation gives no single command for this step. Configure a global external Application Load Balancer with serverless Network Endpoint Group (NEG) backends (at least 99.99% SLA) and Google Cloud Armor (at least 99.99% globally-scoped SLA) for ingress.',
    sources: ['ha-alb-serverless-neg', 'alt-gw-cloud-armor', 'ha-lb-sla', 'ha-armor-sla'],
  },
  'v2.alb-failover': {
    text: 'Configure Cloud Run service health with Serverless NEGs for automated cross-region failover and failback.',
    sources: ['ha-run-failover-health'],
  },
  'v2.swp-egress': {
    text: 'The documentation gives no single command for this step. Route outbound Virtual Private Cloud (VPC) traffic through Secure Web Proxy (99.99% SLA), optionally paired with Cloud NAT and Cloud Next Generation Firewall (NGFW).',
    sources: ['alt-gw-swp-egress', 'ha-swp-sla', 'alt-gw-cloud-nat', 'alt-gw-cloud-ngfw'],
  },
  'v2.gke-ha-ingress': {
    text: 'Use a regional GKE cluster (99.95% control plane SLA) to replicate the control plane across zones, with Workload Identity Federation for GKE.',
    sources: ['ha-gke-regional-ha', 'alt-id-gke-wif', 'ha-gke-sla'],
  },
  'v2.gke-mc-gateway': {
    text: 'Deploy a GKE Multi-cluster Gateway using global load balancing (at least 99.99% SLA) for a single entry point across clusters.',
    sources: ['ha-gke-mc-gateway', 'ha-lb-sla'],
  },
  'v2.apigee-gateway-extproc': {
    text: 'Connect the Apigee extension processor to your outbound Agent Gateway in the same region (not supported on client-to-agent gateways) for REST-to-MCP translation, token quotas, and SanitizeUserPrompt policies.',
    sources: ['alt-gw-apigee-extproc', 'alt-gw-apigee-when', 'alt-gw-apigee-sanitize-prompt', 'alt-gw-apigee-token-quota'],
  },
  'v2.apigee-gateway-standalone': {
    text: 'Deploy Apigee at the public or partner API boundary (at least 99.99% SLA in 2+ regions with a dual-region, multi-regional, or global Cloud KMS key; at least 99.9% otherwise) with SanitizeUserPrompt, SanitizeModelResponse, and LLMTokenQuota policies.',
    sources: ['alt-gw-apigee-frontend-or-alb', 'alt-gw-apigee-when', 'alt-gw-apigee-sanitize-prompt', 'alt-gw-apigee-sanitize-response', 'alt-gw-apigee-token-quota', 'ha-apigee-sla'],
  },
  'v2.secret-manager': {
    text: 'Store external API keys and credentials in Secret Manager (99.95% SLA) as global or regional secrets and grant your runtime service identity access.',
    sources: ['alt-sec-secret-manager', 'ha-secret-sla'],
  },
  'v2.secret-manager-same-project': {
    text: 'On Agent Runtime, secret_env can only reference secrets and versions managed in the same Google Cloud project as the deployed agent.',
    sources: ['rt-secret-same-project'],
  },
  'v2.direct-armor-note': {
    text: 'Call the regional Model Armor sanitizeUserPrompt and sanitizeModelResponse endpoints directly from your application (real-time streaming supports unlimited tokens; buffered streaming supports up to 10,000 tokens).',
    sources: ['alt-arm-direct-streaming', 'alt-arm-direct-sanitize-prompt'],
  },
  'v2.otlp-telemetry': {
    text: 'Instrument your agent with OpenTelemetry (OTLP) over gRPC or http/protobuf to the Telemetry API URL https://telemetry.googleapis.com so reasoning steps, prompts, and responses are captured in Cloud Trace and Cloud Logging. Set OTEL_EXPORTER_OTLP_ENDPOINT in Python (the -Dotel.exporter.otlp.endpoint example shown in otel.properties is Java/JVM properties syntax).',
    sources: ['alt-obs-otlp-endpoint', 'alt-obs-otlp-url', 'alt-obs-frameworks-otel', 'alt-obs-langgraph-otel'],
  },
  'v2.genai-eval-prereq': {
    text: 'Prerequisites: enable Cloud Trace and export OpenTelemetry prompt and response telemetry (for Agent Development Kit agents set OTEL_SEMCONV_STABILITY_OPT_IN="gen_ai_latest_experimental" and OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT="EVENT_ONLY"), and create at least one agent version in Agent Registry before running simulation.',
    sources: ['eval-offline-needs-runtime-trace', 'eval-online-needs-trace', 'eval-telemetry-required', 'eval-adk-env', 'eval-sim-needs-version'],
  },
  'v2.genai-eval': {
    text: 'Use the Vertex AI Gen AI evaluation service (client.evals) to evaluate generative AI models and arbitrary inference outputs with adaptive rubrics.',
    sources: ['alt-eval-genai-client', 'eval-api'],
  },
  'v2.wif-external': {
    text: 'Configure external Workload Identity Federation for AWS, Azure, Active Directory, GitHub/GitLab, OIDC/SAML 2.0 identity providers, or X.509 client certificates so workloads access Google Cloud without service account keys.',
    sources: ['alt-id-wif-external'],
  },
  'access.global-mcp': {
    text: "Google Cloud remote tool servers (Model Context Protocol, MCP) are registered only in the global location rather than a single region, so include destination.agent_registry.location == 'global' alongside '${REGION}' when allowing them.",
    sources: ['reg-google-mcp-global', 'uap-cmd-expr-registry'],
  },
  'grant-data.cloudrun': {
    text: 'Grant least-privilege IAM data roles (such as BigQuery or Vertex AI Search reader roles) to a dedicated custom Cloud Run service account rather than the Compute Engine default service account (which can hold Editor).',
    sources: ['alt-id-run-service-identity', 'alt-id-run-avoid-default-sa', 'id-least-access'],
  },
  'grant-data.gke': {
    text: 'Grant least-privilege IAM data roles to a dedicated Google Cloud service account (or Agent Identity via Workload Identity Federation for GKE) bound to the Pod Kubernetes Service Account.',
    sources: ['alt-id-gke-wif', 'id-gke-annotation', 'id-least-access'],
  },
  'grant-data.other': {
    text: 'Grant least-privilege IAM data roles to the federated Workload Identity Federation principal (or cross-cloud Agent Identity principal) so the external workload receives no static service account key.',
    sources: ['alt-id-wif-external', 'id-cross-cloud', 'id-least-access'],
  },
});

/* ------------------------------------------------------------------ substitution */

/**
 * What a placeholder becomes: `known` builds a value from the names; `unknown` is written as <NAME>.
 * @typedef {{ known: (names: Names) => string } | { unknown: string }} Sub
 */

/** @param {(names: Names) => string} known @returns {Sub} */
const k = (known) => ({ known });
/** @param {string} unknown @returns {Sub} */
const u = (unknown) => ({ unknown });

/** @param {Names} n */
const project = (n) => n.project;
/** @param {Names} n */
const region = (n) => n.region;
/** @param {Names} n */
const egressName = (n) => `${n.agent}-egress`;
/** @param {Names} n */
const ingressName = (n) => `${n.agent}-ingress`;

/**
 * The documentation's placeholders, and what each becomes (SPEC 10.3, rule 3).
 * Several names for one thing are written as one <PLACEHOLDER>.
 * @type {Readonly<Record<string, Sub>>}
 */
export const PLACEHOLDERS = Object.freeze({
  // The project: this tool plans for one project that holds the agent, the doors and the templates.
  PROJECT_ID: k(project),
  AGENT_GATEWAY_PROJECT_ID: k(project),
  AGENT_RUNTIME_PROJECT_ID: k(project),
  GATEWAY_PROJECT_ID: k(project),
  MODEL_ARMOR_PROJECT_ID: k(project),
  GCP_PROJECT: k((n) => `"${n.project}"`),
  // The region.
  LOCATION: k(region),
  REGION: k(region),
  RESOURCE_LOCATION: k(region),
  NETWORK_ATTACHMENT_REGION: k(region),
  GCP_REGION: k((n) => `"${n.region}"`),
  // Names derived from the agent's name.
  AGENT_GATEWAY_NAME: k(egressName),
  AGENT_GATEWAY_TO_ANYWHERE_NAME: k(egressName),
  GATEWAY_NAME: k(egressName),
  AGENT_GATEWAY_CLIENT_TO_AGENT_NAME: k(ingressName),
  AGENT_REGISTRY_PATH: k((n) => `//agentregistry.googleapis.com/projects/${n.project}/locations/${n.region}`),
  AUTHORIZATION_EXTENSION_NAME: k((n) => `${n.agent}-access-check`),
  EXTENSION_NAME: k((n) => `${n.agent}-access-check`),
  AUTHORIZATION_POLICY_NAME: k((n) => `${n.agent}-access-check-policy`),
  POLICY_NAME: k((n) => `${n.agent}-access-rules`),
  POLICY_FILE: k(() => 'agent-access-policy.json'),
  BINDING_NAME: k((n) => `${n.agent}-access-rules-binding`),
  TARGET_RESOURCE: k((n) => `//networkservices.googleapis.com/projects/${n.project}/locations/${n.region}/agentGateways/${n.agent}-egress`),
  TEMPLATE_ID: k((n) => `${n.agent}-screening`),
  CONNECTIVITY_TEMPLATE_NAME: k((n) => `${n.agent}-connectivity`),
  AUTHZ_EXTENSION_NAME: k((n) => `${n.agent}-action-rules-check`),
  AUTHZ_POLICY_NAME: k((n) => `${n.agent}-action-rules-policy`),
  POLICY_ID: k((n) => `${n.agent}-action-rules`),
  // Values only the reader has. Several names for one thing share a placeholder.
  PROJECT_NUMBER: u('PROJECT_NUMBER'),
  AGENT_RUNTIME_PROJECT_NUMBER: u('PROJECT_NUMBER'),
  GATEWAY_PROJECT_NUMBER: u('PROJECT_NUMBER'),
  AGENT_GATEWAY_PROJECT_NUMBER: u('PROJECT_NUMBER'),
  NETWORK_ATTACHMENT_PROJECT_NUMBER: u('PROJECT_NUMBER'),
  ORGANIZATION_ID: u('ORGANIZATION_ID'),
  RESOURCE_ID: u('RESOURCE_ID'),
  ENGINE_ID: u('RESOURCE_ID'),
  AGENT_ENGINE_ID: u('RESOURCE_ID'),
  REASONING_ENGINE_ID: u('RESOURCE_ID'),
  RESOURCE_TYPE: u('RESOURCE_TYPE'),
  ROLE_NAME: u('ROLE_NAME'),
  NETWORK_ATTACHMENT_NAME: u('NETWORK_ATTACHMENT_NAME'),
  SUBNET_NAME: u('SUBNET_NAME'),
  AUTH_PROVIDER_NAME: u('AUTH_PROVIDER_NAME'),
  AUTH_PROVIDER_ID: u('AUTH_PROVIDER_NAME'),
  API_KEY: u('API_KEY'),
  CLIENT_ID: u('CLIENT_ID'),
  CLIENT_SECRET: u('CLIENT_SECRET'),
  TOKEN_URL: u('TOKEN_URL'),
  AUTHORIZATION_URL: u('AUTHORIZATION_URL'),
  DEFAULT_CONTINUE_URI: u('DEFAULT_CONTINUE_URI'),
  SOURCE_ID: u('SOURCE_ID'),
  TARGET_ID: u('TARGET_ID'),
  DISPLAY_NAME: u('DISPLAY_NAME'),
  DESCRIPTION: u('DESCRIPTION'),
  NETWORK_NAME: u('NETWORK_NAME'),
  SUBNETWORK_NAME: u('SUBNETWORK_NAME'),
  DNS_NAME: u('DNS_NAME'),
  SGP_DNS_HOSTNAME: u('SGP_DNS_HOSTNAME'),
  AGENT_ID: u('AGENT_ID'),
  NLC_TEXT: u('NLC_TEXT'),
  ENDPOINT_LOCATION: u('ENDPOINT_LOCATION'),
  APP_ID: u('APP_ID'),
  API_VERSION: u('API_VERSION'),
  KEY_RING: u('KEY_RING'),
  KEY_NAME: u('KEY_NAME'),
  SERVICE_NAME: u('SERVICE_NAME'),
  IMAGE_URL: u('IMAGE_URL'),
  VPC_NETWORK_NAME: u('VPC_NETWORK_NAME'),
  VPC_SUBNET_NAME: u('VPC_SUBNET_NAME'),
  PROTOCOL: u('PROTOCOL'),
  DOMAIN_NAME: u('DOMAIN_NAME'),
  TARGET_VPC_PROJECT_ID: u('TARGET_VPC_PROJECT_ID'),
  TARGET_VPC_NETWORK_NAME: u('TARGET_VPC_NETWORK_NAME'),
  VPC_EGRESS_MODE: u('VPC_EGRESS_MODE'),
  TRUST_CONFIG_NAME: u('TRUST_CONFIG_NAME'),
  ADDITIONAL_ROOTS_OPTION: u('ADDITIONAL_ROOTS_OPTION'),
  SECRET_ID: u('SECRET_ID'),
  SECRET_VERSION_ID: u('SECRET_VERSION_ID'),
  REQUEST_BODY: u('REQUEST_BODY'),
});

/** Names as shell variables, for commands and for files written by here-documents. */
export const SHELL_NAMES = Object.freeze({ project: '${PROJECT}', region: '${REGION}', agent: '${AGENT}' });

/**
 * Whether position `index` of a shell command sits outside quotes ('bare'), inside quotes, or in a comment.
 * @param {string} code
 * @param {number} index
 * @returns {'bare'|'quoted'|'comment'}
 */
function shellState(code, index) {
  /** @type {'bare'|'single'|'double'|'comment'} */
  let state = 'bare';
  for (let i = 0; i < index; i++) {
    const ch = code[i];
    if (state === 'comment') {
      if (ch === '\n') state = 'bare';
    } else if (state === 'single') {
      if (ch === "'") state = 'bare';
    } else if (state === 'double') {
      if (ch === '\\') i++;
      else if (ch === '"') state = 'bare';
    } else if (ch === "'") {
      state = 'single';
    } else if (ch === '"') {
      state = 'double';
    } else if (ch === '\\') {
      i++;
    } else if (ch === '#' && (i === 0 || /\s/.test(code[i - 1] ?? ''))) {
      state = 'comment';
    }
  }
  return state === 'bare' ? 'bare' : state === 'comment' ? 'comment' : 'quoted';
}

/** @param {string} text */
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Replaces the documentation's placeholders in one template or note (SPEC 10.3, rule 3).
 * In a shell command, a <PLACEHOLDER> outside quotes is put in double quotes, so that the script
 * still parses before the reader has replaced it.
 * @param {string} code
 * @param {Command['tool']} tool
 * @param {Names} names
 * @param {Readonly<Record<string, Sub>>} [local]   overrides for this command
 * @returns {string}
 */
export function substitute(code, tool, names, local = {}) {
  /** @type {Record<string, Sub>} */
  const table = { ...PLACEHOLDERS, ...local };
  const keys = Object.keys(table).sort((a, b) => b.length - a.length);
  const pattern = new RegExp(`(\\$\\{)?(?<![A-Za-z0-9_])(${keys.map(escapeRegExp).join('|')})(?![A-Za-z0-9_])(\\})?`, 'g');
  const shell = tool === 'gcloud' || tool === 'rest';
  return code.replace(pattern, (match, open, name, close, offset) => {
    const sub = table[name];
    if (!sub) return match;
    const wrapped = Boolean(open && close);
    const before = wrapped ? '' : (open ?? '');
    const after = wrapped ? '' : (close ?? '');
    if ('known' in sub) return `${before}${sub.known(names)}${after}`;
    const bare = shell && shellState(code, offset) === 'bare';
    return `${before}${bare ? `"<${sub.unknown}>"` : `<${sub.unknown}>`}${after}`;
  });
}

/* ------------------------------------------------------------------ commands of each step */

/**
 * One command of a step, before substitution: template fragments joined line by line, or a note.
 * @typedef {Object} Spec
 * @property {string[]} [use]            template ids; all of one tool
 * @property {string} [note]             a NOTES id, for tool 'none'
 * @property {Readonly<Record<string, Sub>>} [local]
 * @property {string} [trailer]          a comment line this tool adds after the template (no product statement)
 * @property {{ text: string, sources: SourceId[] }} [lead]   comment lines before the template, with their facts
 * @property {SourceId[]} [sources]      extra fact ids for the built command when combined fragments split a quote
 */

/** @param {...string} use @returns {Spec} */
const cmd = (...use) => ({ use });
/** @param {string} id @returns {Spec} */
const note = (id) => ({ note: id });

const INGRESS = Object.freeze({ AGENT_GATEWAY_NAME: k(ingressName) });

/** @param {number} n @param {string} one @param {string} many */
const repeat = (n, one, many) => (n > 1 ? `# Repeat for each of your ${n} ${many}.` : `# You have 1 ${one}.`);

/**
 * @param {string} prefix   e.g. TOOL_SERVER_1
 * @param {Record<string, string>} map   documentation placeholder to suffix
 * @returns {Record<string, Sub>}
 */
function numbered(prefix, map) {
  /** @type {Record<string, Sub>} */
  const out = {};
  for (const [name, suffix] of Object.entries(map)) out[name] = u(`${prefix}_${suffix}`);
  return out;
}

/** @param {Plan} plan @returns {Spec[]} */
function apisSpecs(plan) {
  const door = has(plan, 'gatewayOut') || has(plan, 'gatewayIn');
  /** @type {Spec[]} */
  const specs = [note('apis.runtime')];
  if (door) specs.push(cmd('apis.gateway'));
  if (has(plan, 'registry') && !door) specs.push(cmd('apis.registry'));
  if (has(plan, 'access')) specs.push(cmd('apis.access'));
  if (has(plan, 'armor') || (pillarActive(plan, 'guardrails') && pillarOpt(plan, 'guardrails') === 'guard-direct-armor')) {
    specs.push(cmd('apis.armor'));
  }
  if (has(plan, 'governance')) specs.push(cmd('apis.governance'));
  if (has(plan, 'telemetry')) specs.push(cmd('apis.telemetry'));
  if (has(plan, 'auth')) specs.push(note('apis.auth'));
  if (plan.inputs.callers === 'ge') specs.push(note('apis.ge'));
  return specs;
}

/** @param {Plan} plan @returns {Spec[]} */
function rolesSpecs(plan) {
  /** @type {Spec[]} */
  const specs = [note('roles.deployer')];
  if (has(plan, 'access')) specs.push(note('roles.access'));
  if (has(plan, 'registry')) specs.push(note('roles.registry'));
  if (has(plan, 'auth')) specs.push(note('roles.auth'));
  if (has(plan, 'armor') && plan.armorOn.in) specs.push(cmd('roles.armor-in'));
  if (has(plan, 'armor') && plan.armorOn.out) specs.push(cmd('roles.armor-out'));
  if (has(plan, 'governance')) specs.push(cmd('roles.governance'));
  return specs;
}

/** @param {Plan} plan @returns {Spec[]} */
function gatewayOutSpecs(plan) {
  const gateway = plan.network.needed
    ? [cmd('gateway-out.yaml-vpc'), cmd('gateway-out.import-vpc')]
    : [cmd('gateway-out.yaml'), cmd('gateway-out.import')];
  return [...gateway, cmd('gateway-out.check-watch'), cmd('gateway-out.check-import'), cmd('gateway-out.policy'), cmd('gateway-out.policy-import')];
}

/** @param {Plan} plan @returns {Spec[]} */
function armorAttachSpecs(plan) {
  /** @type {Spec[]} */
  const specs = [cmd('armor-attach.ext'), cmd('armor-attach.ext-import')];
  if (plan.armorOn.out) specs.push(cmd('armor-attach.policy-out'), cmd('armor-attach.policy-import'));
  if (plan.armorOn.in) {
    // The page uses one policy name for both doors. A second name lets both exist.
    const local = { ...INGRESS, 'my-ma-content-authz-policy': k(() => 'my-ma-content-authz-policy-ingress') };
    specs.push({ use: ['armor-attach.policy-in'], local }, { use: ['armor-attach.policy-import'], local });
  }
  return specs;
}

/** @param {Plan} plan @returns {Spec[]} */
function authProviderSpecs(plan) {
  return plan.inputs.creds === 'user' ? [cmd('auth.3lo')] : [cmd('auth.api-key'), cmd('auth.2lo')];
}

/** @param {Plan} plan @returns {Spec[]} */
function agentRolesSpecs(plan) {
  const door = has(plan, 'gatewayOut') || has(plan, 'gatewayIn');
  /** @type {string[]} */
  const lines = ['# Run this once for each role.'];
  /** @type {SourceId[]} */
  const sources = [];
  if (door) {
    lines.push(
      '# Roles an agent behind a door needs to start:',
      '#   roles/aiplatform.agentDefaultAccess roles/aiplatform.user roles/agentregistry.viewer',
      '#   roles/logging.logWriter roles/monitoring.metricWriter roles/browser',
    );
    sources.push('gw-agent-roles');
  }
  if (has(plan, 'telemetry')) {
    lines.push(
      '# Roles for writing activity records:',
      '#   roles/telemetry.tracesWriter roles/logging.logWriter roles/monitoring.metricWriter roles/aiplatform.user',
    );
    sources.push('obs-roles-write');
  }
  return [{ use: ['agent-roles.grant'], lead: { text: lines.join('\n'), sources } }];
}

/** @param {Plan} plan @returns {Spec[]} */
function telemetrySpecs(plan) {
  const { framework } = plan.inputs;
  if (framework === 'langchain') return [cmd('telemetry.langchain')];
  if (framework === 'langgraph') return [note('telemetry.langgraph')];
  return [note('telemetry.custom')];
}

/**
 * The page prints the gateway resource names in the Python call without quotes. Python needs them
 * quoted, so the whole name is substituted as one quoted string.
 * @type {Readonly<Record<string, Sub>>}
 */
const DOOR_NAMES = Object.freeze({
  'projects/AGENT_GATEWAY_PROJECT_ID/locations/REGION/agentGateways/AGENT_GATEWAY_TO_ANYWHERE_NAME': k(
    (n) => `"projects/${n.project}/locations/${n.region}/agentGateways/${egressName(n)}"`,
  ),
  'projects/PROJECT_ID/locations/REGION/agentGateways/AGENT_GATEWAY_CLIENT_TO_AGENT_NAME': k(
    (n) => `"projects/${n.project}/locations/${n.region}/agentGateways/${ingressName(n)}"`,
  ),
});

/** @param {Plan} plan @returns {Spec[]} */
function deploySpecs(plan) {
  const { framework, cmek } = plan.inputs;
  const out = has(plan, 'gatewayOut');
  const into = has(plan, 'gatewayIn');
  const records = has(plan, 'telemetry') && framework === 'adk';
  /** @type {string[]} */
  const use = ['deploy.client'];
  if (framework === 'langchain' || framework === 'langgraph' || framework === 'ag2' || framework === 'llamaindex') {
    use.push(`deploy.req-${framework}`);
  }
  if (cmek) use.push('deploy.cmek-key');
  use.push('deploy.call');
  if (out && into) use.push('deploy.door-both');
  else if (out) use.push('deploy.door-out');
  else if (into) use.push('deploy.door-in');
  if (has(plan, 'identity')) use.push('deploy.identity');
  if (cmek) use.push('deploy.cmek');
  const door = out || into;
  if (door && records) use.push('deploy.env-door-records');
  else if (door) use.push('deploy.env-door');
  else if (records) use.push('deploy.env-records');
  use.push('deploy.tail');
  /** @type {Spec[]} */
  const specs = [{ use, local: DOOR_NAMES, sources: out && into ? ['gw-cmd-deploy-egress'] : [] }];
  if (framework === 'custom') specs.push(note('deploy.custom'));
  return specs;
}

/** @param {Plan} plan @returns {Spec[]} */
function registerSpecs(plan) {
  const { mcpServers, otherAgents, apis, model } = plan.inputs;
  const outsideModel = model === 'external';
  /** @type {Spec[]} */
  const specs = [];
  if (mcpServers > 0) {
    specs.push({
      use: ['register.mcp'],
      local: numbered('TOOL_SERVER_1', { SERVER_NAME: 'NAME', DISPLAY_NAME: 'DISPLAY_NAME', SERVER_URL: 'URL', PROTOCOL: 'PROTOCOL' }),
      trailer: repeat(mcpServers, 'tool server', 'tool servers'),
    });
  }
  if (otherAgents > 0) {
    specs.push({
      use: ['register.a2a'],
      local: numbered('OTHER_AGENT_1', { AGENT_NAME: 'NAME', DISPLAY_NAME: 'DISPLAY_NAME' }),
      trailer: repeat(otherAgents, 'other agent', 'other agents'),
    });
  }
  if (apis > 0) {
    specs.push({
      use: ['register.endpoint'],
      local: numbered('API_1', { ENDPOINT_NAME: 'NAME', DISPLAY_NAME: 'DISPLAY_NAME', ENDPOINT_URL: 'URL', PROTOCOL: 'PROTOCOL' }),
      trailer: repeat(apis, 'outside API', 'outside APIs'),
    });
  }
  if (outsideModel) {
    specs.push({
      use: ['register.endpoint'],
      local: numbered('OUTSIDE_MODEL', { ENDPOINT_NAME: 'NAME', DISPLAY_NAME: 'DISPLAY_NAME', ENDPOINT_URL: 'URL', PROTOCOL: 'PROTOCOL' }),
      trailer: '# This entry is for the outside AI model.',
    });
  }
  return specs;
}

/** @param {Plan} plan @returns {Spec[]} */
function authBindingSpecs(plan) {
  /** @type {Spec[]} */
  const specs = [cmd('auth-binding.grant')];
  if (has(plan, 'registry')) {
    specs.push({
      use: ['auth-binding.binding'],
      local: { BINDING_NAME: u('VAULT_BINDING_NAME'), DISPLAY_NAME: u('VAULT_BINDING_DISPLAY_NAME') },
    });
  }
  return specs;
}

/** @param {Plan} plan @returns {Spec[]} */
function accessPolicySpecs(plan) {
  const listed = has(plan, 'registry') && plan.destinationCount > 0;
  /** @type {Spec[]} */
  const specs = [note('access.constraint')];
  const rules = ['access.rules-open'];
  if (listed) rules.push('access.rules-listed');
  rules.push('access.rules-close');
  // The page's example names the region us-central1; the plan's region goes there.
  specs.push({ use: rules, local: { 'us-central1': k(region) } });
  if (listed) specs.push(note('access.global-mcp'));
  if (!listed && plan.destinationCount > 0) specs.push(note('access.unlisted'));
  specs.push(cmd('access.create'), cmd('access.bind'));
  return specs;
}

/** @param {Plan} plan @returns {Spec[]} */
function publishSpecs(plan) {
  const { framework, host } = plan.inputs;
  if (framework === 'adk' && host === 'runtime') return [cmd('publish.register'), note('publish.share')];
  return [note('publish.a2a')];
}

/** @param {Plan} plan @returns {Spec[]} */
function verifySpecs(plan) {
  /** @type {Spec[]} */
  const specs = [];
  if (has(plan, 'gatewayOut') || has(plan, 'gatewayIn')) specs.push(cmd('verify.binding'));
  specs.push(cmd('verify.query'));
  if (has(plan, 'gatewayOut')) specs.push(note('verify.logs'));
  if (has(plan, 'access')) specs.push(cmd('verify.denied'));
  return specs;
}

/**
 * Specs for the 10 v2 alternative steps (work across all hosts).
 * @param {StepId} id
 * @param {Plan} plan
 * @returns {Spec[]}
 */
function v2Specs(id, plan) {
  switch (id) {
    case 'cloudrun-deploy': {
      /** @type {Spec[]} */
      const specs = [note('cloudrun.sa')];
      if (plan.multiRegionActive) {
        specs.push({
          use: ['cloudrun.multiregion'],
          local: { REGIONS: k((n) => `${n.region},${plan.secondaryRegion ?? 'us-east1'}`) },
        });
      }
      if (has(plan, 'gatewayOut')) specs.push(cmd('deploy.cloudrun'));
      else if (has(plan, 'identity') || has(plan, 'registry') || pillarOpt(plan, 'catalog') === 'cat-registry-manual') {
        specs.push(note('deploy.cloudrun-flags'));
      }
      if (!plan.multiRegionActive && !has(plan, 'gatewayOut')) specs.push(note('host.cloudrun'));
      return specs;
    }
    case 'alb-armor-ingress':
      return plan.inputs.host === 'cloudrun' && plan.multiRegionActive
        ? [note('v2.alb-armor-ingress'), note('v2.alb-failover')]
        : [note('v2.alb-armor-ingress')];
    case 'swp-egress':
      return [note('v2.swp-egress')];
    case 'gke-ha-ingress':
      return plan.multiRegionActive ? [note('v2.gke-ha-ingress'), note('v2.gke-mc-gateway')] : [note('v2.gke-ha-ingress')];
    case 'apigee-gateway':
      return [note(plan.apigeeExtProc ? 'v2.apigee-gateway-extproc' : 'v2.apigee-gateway-standalone')];
    case 'secret-manager':
      return plan.inputs.host === 'runtime' ? [note('v2.secret-manager'), note('v2.secret-manager-same-project'), cmd('secret.env')] : [note('v2.secret-manager')];
    case 'direct-armor': {
      /** @type {Spec[]} */
      const specs = [];
      if (!has(plan, 'armor')) specs.push(cmd('armor.endpoint'), cmd('armor.template'));
      specs.push(cmd('direct-armor.prompt'), cmd('direct-armor.response'), note('v2.direct-armor-note'));
      return specs;
    }
    case 'otlp-telemetry':
      return [cmd('otlp.endpoint'), note('v2.otlp-telemetry')];
    case 'genai-eval':
      return [note('v2.genai-eval-prereq'), cmd('eval.run'), cmd('eval.score'), note('v2.genai-eval')];
    case 'wif-external':
      return [note('v2.wif-external')];
    default:
      throw new Error(`Unexpected v2 step id: ${id}`);
  }
}

/**
 * The commands of a step for an agent on Agent Runtime.
 * @param {StepId} id
 * @param {Plan} plan
 * @returns {Spec[]}
 */
function runtimeSpecs(id, plan) {
  if (V2_STEP_IDS.includes(id)) return v2Specs(id, plan);
  switch (id) {
    case 'apis':
      return apisSpecs(plan);
    case 'roles':
      return rolesSpecs(plan);
    case 'network':
      return [note('network.attachment'), cmd('network.attachment'), cmd('network.template-yaml'), cmd('network.template-import')];
    case 'armor-template':
      return [cmd('armor.endpoint'), cmd('armor.template')];
    case 'gateway-out':
      return gatewayOutSpecs(plan);
    case 'gateway-in':
      return [
        { use: ['gateway-in.yaml'], local: INGRESS },
        { use: ['gateway-in.import'], local: INGRESS },
      ];
    case 'armor-attach':
      return armorAttachSpecs(plan);
    case 'auth-provider':
      return authProviderSpecs(plan);
    case 'agent-roles':
      return agentRolesSpecs(plan);
    case 'telemetry':
      return telemetrySpecs(plan);
    case 'deploy':
      return deploySpecs(plan);
    case 'register':
      return registerSpecs(plan);
    case 'auth-binding':
      return authBindingSpecs(plan);
    case 'access-policy':
      return accessPolicySpecs(plan);
    case 'grant-data':
      return [cmd('grant-data.identity'), { use: ['grant-data.grant'], local: { RESOURCE_ID: u('DATA_RESOURCE_ID') } }];
    case 'governance-engine':
      return [
        cmd('governance.engine'),
        cmd('governance.describe'),
        cmd('governance.ext'),
        cmd('governance.ext-import'),
        cmd('governance.policy'),
        cmd('governance.policy-import'),
      ];
    case 'governance-policy':
      return [cmd('governance.agents-list'), cmd('governance.endpoint'), cmd('governance.rule')];
    case 'publish-ge':
      return publishSpecs(plan);
    case 'verify':
      return verifySpecs(plan);
    case 'enforce':
      return [cmd('enforce.check'), cmd('enforce.import')];
    default:
      return v2Specs(id, plan);
  }
}

/**
 * The commands of a step on a host other than Agent Runtime (SPEC 10.4): the few commands the
 * fact file has, and otherwise the link to that host's set-up page.
 * @param {StepId} id
 * @param {Plan} plan
 * @returns {Spec[]}
 */
function otherHostSpecs(id, plan) {
  if (V2_STEP_IDS.includes(id)) return v2Specs(id, plan);
  const { host } = plan.inputs;
  const door = has(plan, 'gatewayOut') || has(plan, 'gatewayIn');
  const wantsLines = has(plan, 'identity') || has(plan, 'registry') || pillarOpt(plan, 'catalog') === 'cat-registry-manual';
  const directArmor = pillarActive(plan, 'guardrails') && pillarOpt(plan, 'guardrails') === 'guard-direct-armor';
  if (id === 'apis') {
    const specs = [host === 'gke' && door ? cmd('apis.gke') : note(`host.${host}`)];
    if (directArmor) specs.push(cmd('apis.armor'));
    return specs;
  }
  if (host === 'gke' && id === 'deploy' && wantsLines) return [note('deploy.gke-lines'), note(`host.${host}`)];
  if (id === 'grant-data') return [note(`grant-data.${host === 'cloudrun' || host === 'gke' ? host : 'other'}`)];
  if (id === 'register') return registerSpecs(plan);
  if (id === 'publish-ge') return publishSpecs(plan);
  return [note(`host.${host}`)];
}

/**
 * Turns one spec into a command, with placeholders substituted.
 * @param {Spec} spec
 * @param {Plan} plan
 * @returns {Command}
 */
function buildCommand(spec, plan) {
  const { project: projectId, region: regionId, agent, host } = plan.inputs;
  /** @type {Names} */
  const literal = { project: projectId, region: regionId, agent };
  if (spec.note) {
    const entry = NOTES[spec.note];
    if (!entry) throw new Error(`Unknown note: ${spec.note}`);
    const first = entry.sources[0];
    if (!first) throw new Error(`Note ${spec.note} lists no fact`);
    const text = substitute(entry.text.replace('{host}', hostShort(host)), 'none', literal, spec.local);
    return { tool: 'none', code: text, sources: [...entry.sources], url: urlOf(first) };
  }
  const parts = (spec.use ?? []).map((id) => {
    const template = TEMPLATE_BY_ID.get(id);
    if (!template) throw new Error(`Unknown template: ${id}`);
    return template;
  });
  const first = parts[0];
  if (!first) throw new Error('A command needs a template or a note');
  /** @type {SourceId[]} */
  const sources = [];
  for (const id of [...parts.flatMap((part) => part.sources), ...(spec.lead?.sources ?? []), ...(spec.sources ?? [])]) {
    if (!sources.includes(id)) sources.push(id);
  }
  const names = first.tool === 'python' ? literal : SHELL_NAMES;
  const lines = [];
  if (spec.lead) lines.push(spec.lead.text);
  lines.push(...parts.map((part) => part.code));
  if (spec.trailer) lines.push(spec.trailer);
  /** @type {Command} */
  const command = { tool: first.tool, code: substitute(lines.join('\n'), first.tool, names, spec.local), sources, url: first.url };
  if (first.file) command.file = first.file;
  return command;
}

/**
 * The ids of the templates a plan's commands are built from. For tests and for the verifier.
 * @param {Plan} plan
 * @returns {string[]}
 */
export function templateIdsFor(plan) {
  const runtime = plan.inputs.host === 'runtime';
  return CATALOGUE.filter((entry) => entry.when(plan)).flatMap((entry) =>
    (runtime ? runtimeSpecs(entry.id, plan) : otherHostSpecs(entry.id, plan)).flatMap((spec) => spec.use ?? []),
  );
}

/* ------------------------------------------------------------------ steps */

/**
 * Whether a step is already set up (SPEC 10.1, "done").
 * @param {StepId} id
 * @param {Plan} plan
 */
function isDone(id, plan) {
  switch (id) {
    case 'gateway-out':
    case 'network':
      return have(plan, 'gatewayOut');
    case 'gateway-in':
      return have(plan, 'gatewayIn');
    case 'armor-template':
    case 'armor-attach':
      return have(plan, 'armor');
    case 'governance-engine':
      return have(plan, 'governance');
    default:
      return false;
  }
}

/**
 * Stable topological sort on `after`: among the steps whose predecessors are all placed,
 * the one earliest in the catalogue goes next.
 * @param {{ id: StepId, after: StepId[] }[]} items   in catalogue order
 * @returns {StepId[]}
 */
export function orderSteps(items) {
  /** @type {StepId[]} */
  const placed = [];
  const left = items.slice();
  while (left.length > 0) {
    const index = left.findIndex((item) => item.after.every((id) => placed.includes(id)));
    if (index < 0) throw new Error(`Setup steps depend on each other in a circle: ${left.map((s) => s.id).join(', ')}`);
    const [next] = left.splice(index, 1);
    if (next) placed.push(next.id);
  }
  return placed;
}

/**
 * The ordered setup steps of a plan.
 * @param {Plan} plan
 * @returns {Step[]}
 */
export function buildSteps(plan) {
  const present = CATALOGUE.filter((entry) => entry.when(plan));
  const ids = new Set(present.map((entry) => entry.id));
  const drafts = present.map((entry) => {
    const after =
      entry.id === 'verify'
        ? present.map((other) => other.id).filter((id) => id !== 'verify' && id !== 'enforce')
        : entry.after.filter((id) => ids.has(id));
    return { entry, id: entry.id, after };
  });
  const order = orderSteps(drafts);
  const runtime = plan.inputs.host === 'runtime';
  return drafts
    .slice()
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
    .map(({ entry, after }) => {
      const specs = runtime ? runtimeSpecs(entry.id, plan) : otherHostSpecs(entry.id, plan);
      const commands = specs.map((spec) => buildCommand(spec, plan));
      const terraform = runtime ? (TERRAFORM[entry.id] ?? []) : [];
      /** @type {SourceId[]} */
      const sources = [];
      for (const id of [...entry.sources, ...commands.flatMap((command) => command.sources), ...terraform.map((item) => item.fact)]) {
        if (!sources.includes(id)) sources.push(id);
      }
      return {
        id: entry.id,
        parts: entry.parts.filter((part) => has(plan, part)),
        pillars: [...entry.pillars],
        title: entry.title(plan),
        why: entry.why,
        scope: entry.scope,
        after,
        done: isDone(entry.id, plan),
        fixedAtCreate: entry.fixedAtCreate,
        commands,
        terraform: [...new Set(terraform.map((item) => item.name))],
        sources,
      };
    });
}
