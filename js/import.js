// @ts-check
/**
 * Check a config (SPEC section 12): reads pasted gcloud commands, gateway and policy YAML,
 * and the Python or Terraform that creates the agent, and reports which control services
 * the text sets up, what to look at, and which lines were not read.
 * Pure: no DOM, no I/O. It reports only; nothing is executed and the plan is not changed.
 */

/**
 * @typedef {import('./types.js').PartId} PartId
 * @typedef {import('./types.js').SourceId} SourceId
 * @typedef {import('./types.js').Check} Check
 * @typedef {import('./types.js').Level} Level
 * @typedef {import('./types.js').ImportResult} ImportResult
 *
 * @typedef {Object} Marker
 * @property {string} marker   literal text; occurs in the quote of `fact`
 * @property {SourceId} fact
 *
 * @typedef {Object} ImportSample
 * @property {string} id
 * @property {string} label
 * @property {string} text
 *
 * @typedef {'identity'|'bindOut'|'bindIn'|'yamlOut'|'yamlIn'|'doorImport'|'registry'|'policy'|'binding'
 *   |'armor'|'governance'|'vault'|'telemetry'|'watchOnly'|'egressor'
 *   |'secretManager'|'cmek'|'memorySession'|'sandbox'|'otlp'|'provisioned'} Signal
 *
 * @typedef {Object} Rule
 * @property {string} marker
 * @property {SourceId} fact
 * @property {Signal} signal
 * @property {PartId | null} part   null: the part depends on the rest of the text (door import)
 *
 * @typedef {Object} Command            one logical command: backslash-continued lines joined
 * @property {string[]} lines           physical lines, verbatim
 * @property {string[]} flat            each physical line with whitespace collapsed
 * @property {string} joined            the whole command on one line, whitespace collapsed
 * @property {string | null} location   value of --location= in this command
 *
 * @typedef {Object} Hit
 * @property {Rule} rule
 * @property {Command} command
 * @property {number} lineIndex         index into command.lines of the line that shows the marker
 */

const LOCATION_MARKER = '--location=';
const BIND_OUT = 'agent_to_anywhere_config';
const BIND_IN = 'client_to_agent_config';

/** @type {readonly Rule[]} */
const RULES = Object.freeze([
  { marker: 'AGENT_IDENTITY', fact: 'gw-cmd-deploy-identity', signal: 'identity', part: 'identity' },
  { marker: BIND_OUT, fact: 'gw-cmd-deploy-egress', signal: 'bindOut', part: 'gatewayOut' },
  { marker: 'AGENT_TO_ANYWHERE', fact: 'gw-cmd-egress-yaml', signal: 'yamlOut', part: 'gatewayOut' },
  { marker: BIND_IN, fact: 'gw-cmd-deploy-ingress', signal: 'bindIn', part: 'gatewayIn' },
  { marker: 'CLIENT_TO_AGENT', fact: 'gw-cmd-ingress-yaml', signal: 'yamlIn', part: 'gatewayIn' },
  { marker: 'agent-gateways import', fact: 'gw-cmd-egress-import', signal: 'doorImport', part: null },
  { marker: 'agent-registry services create', fact: 'reg-cmd-register-mcp', signal: 'registry', part: 'registry' },
  { marker: 'iam access-policies create', fact: 'uap-cmd-create', signal: 'policy', part: 'access' },
  { marker: 'iam policy-bindings create', fact: 'uap-cmd-bind', signal: 'binding', part: 'access' },
  { marker: 'model-armor templates create', fact: 'arm-cmd-template-create', signal: 'armor', part: 'armor' },
  { marker: 'semantic-governance-policies create', fact: 'gov-cmd-policy-create', signal: 'governance', part: 'governance' },
  { marker: 'agent-identity auth-providers create', fact: 'am-cmd-create-api-key', signal: 'vault', part: 'auth' },
  { marker: 'GOOGLE_CLOUD_AGENT_ENGINE_ENABLE_TELEMETRY', fact: 'obs-env-telemetry', signal: 'telemetry', part: 'telemetry' },
  { marker: 'iamEnforcementMode: "DRY_RUN"', fact: 'dry-cmd-iap', signal: 'watchOnly', part: 'gatewayOut' },
  { marker: 'roles/iap.egressor', fact: 'az-cmd-legacy-egressor', signal: 'egressor', part: 'access' },
]);

/**
 * The markers of SPEC section 12, one entry per literal string. `--location=` names a region
 * for the command it is in; it does not show a part on its own.
 * @type {readonly Marker[]}
 */
export const MARKERS = Object.freeze([
  ...RULES.map(({ marker, fact }) => Object.freeze({ marker, fact })),
  Object.freeze({ marker: LOCATION_MARKER, fact: 'gw-cmd-egress-import' }),
]);

/**
 * Additional v3 config markers for Secret Manager, Cloud KMS/EKM, Sessions/Memory Bank,
 * Provisioned Throughput, Agent Sandbox, and OTLP Cloud Trace (recognized during paste audits
 * without altering the exported SPEC section 12 MARKERS table).
 * @type {readonly Rule[]}
 */
const V3_RULES = Object.freeze([
  { marker: 'secret_env', fact: 'rt-cmd-opt-secret-env', signal: 'secretManager', part: 'auth' },
  { marker: 'secrets create', fact: 'alt-sec-secret-manager', signal: 'secretManager', part: 'auth' },
  { marker: 'secretmanager.googleapis.com', fact: 'alt-sec-secret-manager', signal: 'secretManager', part: 'auth' },
  { marker: 'encryption_spec', fact: 'rt-cmd-opt-cmek', signal: 'cmek', part: 'identity' },
  { marker: 'kms_key_name', fact: 'rt-cmd-opt-cmek', signal: 'cmek', part: 'identity' },
  { marker: 'cloudkms.googleapis.com', fact: 'kms-overview', signal: 'cmek', part: 'identity' },
  { marker: 'VertexAiSessionService', fact: 'ses-cmd-session-service', signal: 'memorySession', part: 'telemetry' },
  { marker: 'VertexAiMemoryBankService', fact: 'mem-cmd-memory-service', signal: 'memorySession', part: 'telemetry' },
  { marker: 'client.memory_banks.create', fact: 'mem-cmd-create', signal: 'memorySession', part: 'telemetry' },
  { marker: 'code_execution_environment', fact: 'sb-cmd-code-create', signal: 'sandbox', part: 'governance' },
  { marker: 'shell_environment', fact: 'sb-cmd-shell-create', signal: 'sandbox', part: 'governance' },
  { marker: 'sandbox_environment_template', fact: 'sb-cmd-create-from-template', signal: 'sandbox', part: 'governance' },
  { marker: 'telemetry.googleapis.com', fact: 'alt-obs-otlp-url', signal: 'otlp', part: 'telemetry' },
  { marker: 'OTEL_EXPORTER_OTLP_ENDPOINT', fact: 'alt-obs-otlp-endpoint', signal: 'otlp', part: 'telemetry' },
  { marker: 'OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT', fact: 'obs-env-content', signal: 'otlp', part: 'telemetry' },
  { marker: 'provisioned-throughput', fact: 'mod-pt-overview', signal: 'provisioned', part: 'registry' },
]);

const ALL_RULES = Object.freeze([...RULES, ...V3_RULES]);

/** @type {readonly ImportSample[]} */
export const IMPORT_SAMPLES = Object.freeze([
  {
    id: 'complete',
    label: 'Complete set-up on Agent Runtime',
    text: `# Approved list: register the MCP server
gcloud agent-registry services create orders-mcp \\
    --project=my-project \\
    --location=us-central1 \\
    --display-name="Orders MCP server" \\
    --mcp-server-spec-type=tool-spec \\
    --mcp-server-spec-content=toolspec.json \\
    --interfaces=url=https://orders.example.com/mcp,protocolBinding=jsonrpc

# Exit door: my-agent-gateway-egress.yaml
name: support-agent-egress
protocols:
  - MCP
googleManaged:
  governedAccessPath: AGENT_TO_ANYWHERE
registries:
  - //agentregistry.googleapis.com/projects/my-project/locations/us-central1

gcloud network-services agent-gateways import support-agent-egress \\
    --source="my-agent-gateway-egress.yaml" \\
    --location=us-central1

# Access rules: write them, then attach them to the door
gcloud iam access-policies create support-agent-egress-rules \\
    --details-rules=policy.json \\
    --project=my-project \\
    --location=global

gcloud iam policy-bindings create support-agent-egress-binding \\
    --policy="projects/my-project/locations/global/accessPolicies/support-agent-egress-rules" \\
    --target-resource="//networkservices.googleapis.com/projects/my-project/locations/us-central1/agentGateways/support-agent-egress" \\
    --policy-kind=ACCESS \\
    --project=my-project \\
    --location=global

# Screening template, in the same region as the door
gcloud model-armor templates create support-agent-screen --project=my-project --location=us-central1 \\
    --pi-and-jailbreak-filter-settings-enforcement=enabled \\
    --pi-and-jailbreak-filter-settings-confidence-level=HIGH \\
    --malicious-uri-filter-settings-enforcement=enabled

# Vault entry for the API key
gcloud agent-identity auth-providers create orders-api-key \\
    --project="my-project" \\
    --location="us-central1" \\
    --api-key="API_KEY"

# The agent, with its own identity, behind the exit door, with activity records on
remote_agent = client.runtimes.create(
  agent=local_agent,
  config={
      "agent_gateway_config": {
        "agent_to_anywhere_config": {"agent_gateway": "projects/my-project/locations/us-central1/agentGateways/support-agent-egress"}
      },
      "identity_type": types.IdentityType.AGENT_IDENTITY,
      "env_vars": {
        "GOOGLE_CLOUD_AGENT_ENGINE_ENABLE_TELEMETRY": "true",
      }
  },
)

# Action rules for the agent
gcloud beta ai semantic-governance-policies create support-agent-actions \\
    --location=us-central1 \\
    --display-name="Semantic governance policy for support-agent" \\
    --agent=projects/my-project/locations/us-central1/agents/AGENT_ID \\
    --natural-language-constraint="Always use UPS as the shipping provider for shipments within the USA." \\
    --project=my-project
`,
  },
  {
    id: 'door-no-identity',
    label: 'Door without an identity',
    text: `# The agent is bound to the exit door, but identity_type is not set
remote_agent = client.runtimes.create(
  agent=local_agent,
  config={
      "agent_gateway_config": {
        "agent_to_anywhere_config": {"agent_gateway": "projects/my-project/locations/us-central1/agentGateways/support-agent-egress"}
      },
      "env_vars": {
        "GOOGLE_CLOUD_AGENT_ENGINE_ENABLE_TELEMETRY": "true",
      }
  },
)
`,
  },
  {
    id: 'rules-not-attached',
    label: 'Rules written, not attached',
    text: `# Exit door: my-agent-gateway-egress.yaml
name: support-agent-egress
protocols:
  - MCP
googleManaged:
  governedAccessPath: AGENT_TO_ANYWHERE
registries:
  - //agentregistry.googleapis.com/projects/my-project/locations/us-central1

gcloud network-services agent-gateways import support-agent-egress \\
    --source="my-agent-gateway-egress.yaml" \\
    --location=us-central1

# Access rules are written here; no policy binding follows
gcloud iam access-policies create support-agent-egress-rules \\
    --details-rules=policy.json \\
    --project=my-project \\
    --location=global
`,
  },
].map((sample) => Object.freeze(sample)));

/**
 * The eight findings of SPEC section 12, in the order they are reported (error, warn, info).
 * @type {readonly { id: string, level: Level, title: string, text: string, part: PartId, sources: SourceId[] }[]}
 */
const FINDINGS = Object.freeze([
  {
    id: 'p-door-no-identity',
    level: 'error',
    title: 'Door without an identity',
    text: 'The agent is placed behind a door without its own identity. The API rejects this.',
    part: 'identity',
    sources: ['gw-identity-enforced'],
  },
  {
    id: 'p-rules-no-both',
    level: 'error',
    title: 'Action rules need identity and door',
    text: 'Action rules need an agent created with both its own identity and a door.',
    part: 'governance',
    sources: ['gov-needs-both'],
  },
  {
    id: 'p-vault-global',
    level: 'error',
    title: 'Vault entry in global',
    text: 'Vault entries are regional. `global` does not work.',
    part: 'auth',
    sources: ['am-no-global'],
  },
  {
    id: 'p-egress-no-rules',
    level: 'warn',
    title: 'Exit door has no rules',
    text: 'An exit door with no access rules blocks every call.',
    part: 'access',
    sources: ['gw-egress-default-deny'],
  },
  {
    id: 'p-rules-not-bound',
    level: 'warn',
    title: 'Access rules not attached',
    text: 'The access rules are written but not attached. They do nothing until attached.',
    part: 'access',
    sources: ['uap-must-bind'],
  },
  {
    id: 'p-armor-region',
    level: 'warn',
    title: 'Screening and door regions differ',
    text: 'The screening template and the door are in different regions. They have to share one.',
    part: 'armor',
    sources: ['arm-same-region'],
  },
  {
    id: 'p-watch-only',
    level: 'info',
    title: 'Exit door is watch-only',
    text: 'The exit door is in watch-only mode: it logs and blocks nothing.',
    part: 'gatewayOut',
    sources: ['dry-iap-not-enforced'],
  },
  {
    id: 'p-legacy-egressor',
    level: 'info',
    title: 'Older egress grant',
    text: 'This grant is the older way to open egress.',
    part: 'access',
    sources: ['uap-egressor-legacy'],
  },
  {
    id: 'p-v3-cmek-fixed',
    level: 'info',
    title: 'Encryption fixed at create',
    text: 'Cloud KMS and encryption settings are fixed at creation for Agent Runtime and Memory Bank.',
    part: 'identity',
    sources: ['rt-cmek-at-create', 'mem-region-encryption-fixed'],
  },
  {
    id: 'p-v3-ekm-boundary',
    level: 'warn',
    title: 'Cloud EKM partner scope',
    text: 'Cloud EKM supports Fortanix, Futurex, and Thales only, and only on listed Google Cloud services.',
    part: 'identity',
    sources: ['kms-ekm-partners', 'kms-ekm-services'],
  },
  {
    id: 'p-v3-memory-egress',
    level: 'warn',
    title: 'Gateway intercepts Sessions calls',
    text: 'Outbound calls to Sessions traverse an enforcing egress gateway and need allowlisting.',
    part: 'telemetry',
    sources: ['ses-gateway-egress', 'ses-ttl-default'],
  },
  {
    id: 'p-v3-sandbox-egress',
    level: 'warn',
    title: 'Sandbox needs PSC egress',
    text: 'Sandboxes do not inherit agent identity and need PSC-I plus Cloud NAT and firewall rules for internet egress.',
    part: 'governance',
    sources: ['sb-no-inherited-identity', 'sb-egress-via-psc', 'sb-internet-needs-nat'],
  },
  {
    id: 'p-v3-otlp-capture',
    level: 'info',
    title: 'Eval needs content telemetry',
    text: 'Agent evaluation needs Cloud Trace and OpenTelemetry prompt/response capture enabled.',
    part: 'telemetry',
    sources: ['eval-telemetry-required', 'eval-adk-env'],
  },
]);

/** @param {string} line */
const collapse = (line) => line.replace(/\s+/g, ' ').trim();

/** @param {string} line */
const isBlank = (line) => line.trim() === '';

/** @param {string} line */
const isComment = (line) => /^\s*(#|\/\/)/.test(line);

/** Only brackets, braces, commas, quotes or whitespace: scaffolding, not content. @param {string} line */
const isPunctuation = (line) => /^[\s()[\]{},'"`]*$/.test(line);

/** @param {string} line */
const continues = (line) => /\\\s*$/.test(line);

/**
 * Value of `--location=` in one command, without quotes.
 * @param {string} joined
 * @returns {string | null}
 */
function locationOf(joined) {
  const match = /--location=\s*["']?([^\s"'\\]+)/.exec(joined);
  return match?.[1] ?? null;
}

/**
 * Splits the text into logical commands. Blank lines and comment lines belong to no command
 * and end a backslash continuation.
 * @param {string} text
 * @returns {Command[]}
 */
function readCommands(text) {
  /** @type {Command[]} */
  const commands = [];
  /** @type {string[]} */
  let open = [];
  const close = () => {
    if (open.length === 0) return;
    const flat = open.map((line) => collapse(line.replace(/\\\s*$/, '')));
    const joined = collapse(flat.join(' '));
    commands.push({ lines: open, flat, joined, location: locationOf(joined) });
    open = [];
  };
  for (const line of text.split(/\r\n|\r|\n/)) {
    if (isBlank(line) || isComment(line)) {
      close();
      continue;
    }
    open.push(line);
    if (!continues(line)) close();
  }
  close();
  return commands;
}

/**
 * Every marker that occurs in the command, once per marker and command.
 * @param {Command} command
 * @returns {Hit[]}
 */
function hitsIn(command) {
  /** @type {Hit[]} */
  const hits = [];
  for (const rule of ALL_RULES) {
    if (!command.joined.includes(rule.marker)) continue;
    const at = command.flat.findIndex((line) => line.includes(rule.marker));
    hits.push({ rule, command, lineIndex: at === -1 ? 0 : at });
  }
  return hits;
}

/**
 * True when a direction word stands on a line of its own meaning (the gateway file), not inside
 * the deploy setting of the same name, where it is only part of a placeholder.
 * @param {Hit} hit
 */
function isGatewayFileLine(hit) {
  const line = hit.command.flat[hit.lineIndex] ?? '';
  return !line.includes(BIND_OUT) && !line.includes(BIND_IN);
}

/**
 * Reads a pasted config. Never throws.
 * @param {string} text
 * @returns {ImportResult}
 */
export function parseConfig(text) {
  const sourceText = typeof text === 'string' ? text : '';
  const commands = readCommands(sourceText);
  const hitsByCommand = commands.map(hitsIn);
  const hits = hitsByCommand.flat();

  /** @param {Signal} signal */
  const all = (signal) => hits.filter((hit) => hit.rule.signal === signal);
  /** @param {Signal} signal */
  const has = (signal) => hits.some((hit) => hit.rule.signal === signal);

  // A door import takes its direction from the gateway files in the text, paired in order.
  // With no gateway file in the text it is read as an exit door, the direction of its fact.
  /** @type {PartId[]} */
  const directions = hits
    .filter((hit) => (hit.rule.signal === 'yamlOut' || hit.rule.signal === 'yamlIn') && isGatewayFileLine(hit))
    .map((hit) => (hit.rule.signal === 'yamlOut' ? 'gatewayOut' : 'gatewayIn'));
  /** @type {Map<Hit, PartId>} */
  const importPart = new Map();
  all('doorImport').forEach((hit, index) => {
    importPart.set(hit, directions[index] ?? directions[directions.length - 1] ?? 'gatewayOut');
  });

  /** @type {ImportResult['found']} */
  const found = [];
  /** @type {string[]} */
  const unread = [];
  commands.forEach((command, index) => {
    const own = hitsByCommand[index] ?? [];
    if (own.length === 0) {
      unread.push(...command.lines.filter((line) => !isPunctuation(line)));
      return;
    }
    /** @type {Set<string>} */
    const seen = new Set();
    for (const hit of [...own].sort((a, b) => a.lineIndex - b.lineIndex)) {
      const part = hit.rule.part ?? importPart.get(hit) ?? 'gatewayOut';
      const key = `${part}:${hit.lineIndex}`;
      if (seen.has(key)) continue;
      seen.add(key);
      found.push({ part, line: command.flat[hit.lineIndex] ?? command.joined });
    }
  });

  const doorLocations = all('doorImport').flatMap((hit) => (hit.command.location ? [hit.command.location] : []));
  const armorLocations = all('armor').flatMap((hit) => (hit.command.location ? [hit.command.location] : []));
  const exitDoorCreated =
    directions.includes('gatewayOut') || [...importPart.values()].includes('gatewayOut');

  /** @type {Record<string, boolean>} */
  const fires = {
    'p-door-no-identity': (has('bindOut') || has('bindIn')) && !has('identity'),
    'p-rules-no-both': has('governance') && !(has('identity') && (has('bindOut') || has('yamlOut'))),
    'p-vault-global': all('vault').some((hit) => hit.command.location === 'global'),
    'p-egress-no-rules': exitDoorCreated && !has('policy'),
    'p-rules-not-bound': has('policy') && !has('binding'),
    'p-armor-region':
      doorLocations.length > 0 && armorLocations.some((location) => !doorLocations.includes(location)),
    'p-watch-only': has('watchOnly'),
    'p-legacy-egressor': has('egressor'),
    'p-v3-cmek-fixed': has('cmek'),
    'p-v3-ekm-boundary': has('cmek') && /\bekm\b/i.test(sourceText),
    'p-v3-memory-egress': has('memorySession') && exitDoorCreated,
    'p-v3-sandbox-egress': has('sandbox') && !sourceText.includes('network_attachment'),
    'p-v3-otlp-capture':
      (has('otlp') || has('telemetry')) &&
      sourceText.includes('client.evals') &&
      !sourceText.includes('OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT'),
  };

  /** @type {Check[]} */
  const findings = FINDINGS.filter((finding) => fires[finding.id] === true).map((finding) => ({
    id: finding.id,
    level: finding.level,
    title: finding.title,
    text: finding.text,
    sources: [...finding.sources],
    part: finding.part,
    fixes: [],
  }));

  return { found, findings, unread };
}
