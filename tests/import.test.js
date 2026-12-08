// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FACTS } from '../js/facts.js';
import { IMPORT_SAMPLES, MARKERS, parseConfig } from '../js/import.js';

/** @typedef {import('../js/types.js').PartId} PartId */

/** @type {readonly PartId[]} */
const PART_IDS = ['identity', 'gatewayIn', 'gatewayOut', 'registry', 'access', 'armor', 'governance', 'auth', 'telemetry'];

const FINDING_IDS = [
  'p-door-no-identity',
  'p-rules-no-both',
  'p-vault-global',
  'p-egress-no-rules',
  'p-rules-not-bound',
  'p-armor-region',
  'p-watch-only',
  'p-legacy-egressor',
];

/** @param {string} text */
const parts = (text) => parseConfig(text).found.map((entry) => entry.part);
/** @param {string} text */
const ids = (text) => parseConfig(text).findings.map((finding) => finding.id);
/** @param {string} id */
const sample = (id) => {
  const found = IMPORT_SAMPLES.find((entry) => entry.id === id);
  assert.ok(found, `sample ${id} exists`);
  return found;
};

const GATEWAY_FILE_OUT = 'googleManaged:\n  governedAccessPath: AGENT_TO_ANYWHERE';
const GATEWAY_FILE_IN = 'googleManaged:\n  governedAccessPath: CLIENT_TO_AGENT';
const DOOR_IMPORT = 'gcloud network-services agent-gateways import my-door \\\n --source="my-agent-gateway-egress.yaml" \\\n --location=us-central1';
const POLICY_CREATE = 'gcloud iam access-policies create my-rules \\\n --details-rules=policy.json \\\n --location=global';
const POLICY_BIND = 'gcloud iam policy-bindings create my-binding \\\n --policy-kind=ACCESS \\\n --location=global';
const YAML_UNREAD = [
  'name: support-agent-egress',
  'protocols:',
  '  - MCP',
  'googleManaged:',
  'registries:',
  '  - //agentregistry.googleapis.com/projects/my-project/locations/us-central1',
];
const PYTHON_UNREAD = [
  'remote_agent = client.runtimes.create(',
  '  agent=local_agent,',
  '  config={',
  '      "agent_gateway_config": {',
  '      "env_vars": {',
];

test('every marker is a literal substring of the quote of its fact', () => {
  assert.equal(MARKERS.length, 16);
  assert.equal(new Set(MARKERS.map((entry) => entry.marker)).size, MARKERS.length, 'one entry per marker');
  for (const { marker, fact } of MARKERS) {
    const source = FACTS[fact];
    assert.ok(source, `fact ${fact} exists`);
    assert.ok(source.quote.includes(marker), `"${marker}" occurs in the quote of ${fact}`);
  }
});

test('markers are exactly the SPEC section 12 table', () => {
  assert.deepEqual(
    MARKERS.map((entry) => [entry.marker, entry.fact]),
    [
      ['AGENT_IDENTITY', 'gw-cmd-deploy-identity'],
      ['agent_to_anywhere_config', 'gw-cmd-deploy-egress'],
      ['AGENT_TO_ANYWHERE', 'gw-cmd-egress-yaml'],
      ['client_to_agent_config', 'gw-cmd-deploy-ingress'],
      ['CLIENT_TO_AGENT', 'gw-cmd-ingress-yaml'],
      ['agent-gateways import', 'gw-cmd-egress-import'],
      ['agent-registry services create', 'reg-cmd-register-mcp'],
      ['iam access-policies create', 'uap-cmd-create'],
      ['iam policy-bindings create', 'uap-cmd-bind'],
      ['model-armor templates create', 'arm-cmd-template-create'],
      ['semantic-governance-policies create', 'gov-cmd-policy-create'],
      ['agent-identity auth-providers create', 'am-cmd-create-api-key'],
      ['GOOGLE_CLOUD_AGENT_ENGINE_ENABLE_TELEMETRY', 'obs-env-telemetry'],
      ['iamEnforcementMode: "DRY_RUN"', 'dry-cmd-iap'],
      ['roles/iap.egressor', 'az-cmd-legacy-egressor'],
      ['--location=', 'gw-cmd-egress-import'],
    ],
  );
});

test('there are three samples with distinct ids and labels', () => {
  assert.deepEqual(
    IMPORT_SAMPLES.map((entry) => entry.id),
    ['complete', 'door-no-identity', 'rules-not-attached'],
  );
  assert.equal(new Set(IMPORT_SAMPLES.map((entry) => entry.label)).size, 3);
  for (const entry of IMPORT_SAMPLES) assert.ok(entry.text.trim().length > 0);
});

test('sample: a complete Agent Runtime set-up has no findings', () => {
  const result = parseConfig(sample('complete').text);
  assert.deepEqual(
    result.found.map((entry) => entry.part),
    ['registry', 'gatewayOut', 'gatewayOut', 'access', 'access', 'armor', 'auth', 'gatewayOut', 'identity', 'telemetry', 'governance'],
  );
  assert.deepEqual(result.findings, []);
  assert.deepEqual(result.unread, [...YAML_UNREAD, ...PYTHON_UNREAD]);
  assert.deepEqual(result.found[0], {
    part: 'registry',
    line: 'gcloud agent-registry services create orders-mcp',
  });
  assert.deepEqual(result.found[8], {
    part: 'identity',
    line: '"identity_type": types.IdentityType.AGENT_IDENTITY,',
  });
});

test('sample: an agent bound to a door with no identity', () => {
  const result = parseConfig(sample('door-no-identity').text);
  assert.deepEqual(result.found.map((entry) => entry.part), ['gatewayOut', 'telemetry']);
  assert.deepEqual(result.findings.map((finding) => finding.id), ['p-door-no-identity']);
  assert.deepEqual(result.unread, PYTHON_UNREAD);
});

test('sample: an exit door with rules written but not attached', () => {
  const result = parseConfig(sample('rules-not-attached').text);
  assert.deepEqual(result.found.map((entry) => entry.part), ['gatewayOut', 'gatewayOut', 'access']);
  assert.deepEqual(result.findings.map((finding) => finding.id), ['p-rules-not-bound']);
  assert.deepEqual(result.unread, YAML_UNREAD);
});

test('no line is dropped silently: each sample line is a comment, blank, found or unread', () => {
  for (const entry of IMPORT_SAMPLES) {
    const result = parseConfig(entry.text);
    const read = result.found.map((item) => item.line);
    for (const line of entry.text.split('\n')) {
      const trimmed = line.trim();
      if (trimmed === '' || trimmed.startsWith('#')) continue;
      const bare = trimmed.replace(/\s*\\$/, '');
      const continuation = bare.startsWith('--');
      const scaffolding = !/\w/.test(trimmed);
      assert.ok(
        result.unread.includes(line) || read.includes(bare) || continuation || scaffolding,
        `${entry.id}: line accounted for: ${line}`,
      );
    }
  }
});

test('a noise line lands in unread, verbatim', () => {
  const noise = '  echo "deploying the agent"  ';
  const result = parseConfig(`${noise}\n${POLICY_CREATE}\n${POLICY_BIND}\n`);
  assert.deepEqual(result.unread, [noise]);
  assert.deepEqual(result.found.map((entry) => entry.part), ['access', 'access']);
});

test('lines of only brackets, braces, commas or quotes are not listed; any word character is', () => {
  const result = parseConfig(['},', ')', ']', "'", '  { [ ( " ` , ) ] }  ', '}, x', 'config={', '---', ';'].join('\n'));
  assert.deepEqual(result.unread, ['}, x', 'config={', '---', ';']);
  assert.deepEqual(result.found, []);
});

test('comments and blank lines are neither read nor listed', () => {
  const result = parseConfig('# "identity_type": types.IdentityType.AGENT_IDENTITY,\n\n   \n// roles/iap.egressor\n');
  assert.deepEqual(result, { found: [], findings: [], unread: [] });
});

test('a command with no marker is unread on every line, even with --location=', () => {
  const command = ['gcloud logging buckets create my-bucket \\', '  --location=us-central1 \\', '  --project=my-project'];
  const result = parseConfig(command.join('\n'));
  assert.deepEqual(result.found, []);
  assert.deepEqual(result.unread, command);
});

test('the lines of a recognised command are read as one command', () => {
  const result = parseConfig(DOOR_IMPORT);
  assert.deepEqual(result.found, [
    { part: 'gatewayOut', line: 'gcloud network-services agent-gateways import my-door' },
  ]);
  assert.deepEqual(result.unread, []);
});

test('each marker maps to its part', () => {
  /** @type {[string, PartId][]} */
  const cases = [
    ['"identity_type": types.IdentityType.AGENT_IDENTITY,', 'identity'],
    ['"agent_to_anywhere_config": {"agent_gateway": "x"}', 'gatewayOut'],
    ['governedAccessPath: AGENT_TO_ANYWHERE', 'gatewayOut'],
    ['"client_to_agent_config": {"agent_gateway": "x"}', 'gatewayIn'],
    ['governedAccessPath: CLIENT_TO_AGENT', 'gatewayIn'],
    ['gcloud agent-registry services create orders-mcp', 'registry'],
    ['gcloud iam access-policies create my-rules', 'access'],
    ['gcloud iam policy-bindings create my-binding', 'access'],
    ['gcloud model-armor templates create my-screen', 'armor'],
    ['gcloud beta ai semantic-governance-policies create my-actions', 'governance'],
    ['gcloud agent-identity auth-providers create my-key', 'auth'],
    ['"GOOGLE_CLOUD_AGENT_ENGINE_ENABLE_TELEMETRY": "true",', 'telemetry'],
    ['iamEnforcementMode: "DRY_RUN"', 'gatewayOut'],
    ['--role=roles/iap.egressor', 'access'],
  ];
  for (const [line, part] of cases) {
    assert.deepEqual(parseConfig(line).found, [{ part, line }], line);
    assert.ok(PART_IDS.includes(part));
  }
});

test('a door import takes its direction from the gateway files, in order', () => {
  assert.deepEqual(parts(`${GATEWAY_FILE_IN}\n${DOOR_IMPORT}`), ['gatewayIn', 'gatewayIn']);
  assert.deepEqual(parts(`${GATEWAY_FILE_OUT}\n${DOOR_IMPORT}`), ['gatewayOut', 'gatewayOut']);
  assert.deepEqual(
    parts(`${GATEWAY_FILE_OUT}\n${DOOR_IMPORT}\n${GATEWAY_FILE_IN}\n${DOOR_IMPORT}`),
    ['gatewayOut', 'gatewayOut', 'gatewayIn', 'gatewayIn'],
  );
  assert.deepEqual(ids(`${GATEWAY_FILE_IN}\n${DOOR_IMPORT}`), [], 'a front door needs no access rules');
});

test('the documented front-door placeholder counts once', () => {
  const line = '"client_to_agent_config": {"agent_gateway": projects/PROJECT_ID/locations/REGION/agentGateways/AGENT_GATEWAY_CLIENT_TO_AGENT_NAME}';
  assert.deepEqual(parts(line), ['gatewayIn']);
});

test('one destination per registry command', () => {
  const one = 'gcloud agent-registry services create NAME \\\n  --location=us-central1';
  assert.deepEqual(parts(`${one}\n\n${one}\n\n${one}`), ['registry', 'registry', 'registry']);
});

test('p-door-no-identity: a door binding without AGENT_IDENTITY', () => {
  assert.deepEqual(ids('"agent_to_anywhere_config": {"agent_gateway": "x"}'), ['p-door-no-identity']);
  assert.deepEqual(ids('"client_to_agent_config": {"agent_gateway": "x"}'), ['p-door-no-identity']);
  assert.deepEqual(
    ids('"client_to_agent_config": {"agent_gateway": "x"}\n"identity_type": types.IdentityType.AGENT_IDENTITY,'),
    [],
  );
});

test('p-rules-no-both: action rules without identity or without an exit door', () => {
  const rules = 'gcloud beta ai semantic-governance-policies create my-actions \\\n  --location=us-central1';
  const identity = '"identity_type": types.IdentityType.AGENT_IDENTITY,';
  const door = '"agent_to_anywhere_config": {"agent_gateway": "x"}';
  assert.deepEqual(ids(rules), ['p-rules-no-both']);
  assert.deepEqual(ids(`${rules}\n${identity}`), ['p-rules-no-both']);
  assert.deepEqual(ids(`${rules}\n${door}`), ['p-door-no-identity', 'p-rules-no-both']);
  assert.deepEqual(ids(`${rules}\n${identity}\n${door}`), []);
});

test('p-vault-global: a vault entry with --location=global, quoted or not', () => {
  const vault = 'gcloud agent-identity auth-providers create my-key \\\n  --project="my-project" \\\n';
  assert.deepEqual(ids(`${vault}  --location="global" \\\n  --api-key="API_KEY"`), ['p-vault-global']);
  assert.deepEqual(ids(`${vault}  --location=global`), ['p-vault-global']);
  assert.deepEqual(ids(`${vault}  --location="us-central1"`), []);
  assert.deepEqual(ids(`${vault}  --location="us-central1"\n\n${POLICY_CREATE}\n${POLICY_BIND}`), [], 'global on another command');
});

test('p-egress-no-rules: an exit door created with no access policy', () => {
  assert.deepEqual(ids(`${GATEWAY_FILE_OUT}\n${DOOR_IMPORT}`), ['p-egress-no-rules']);
  assert.deepEqual(ids(DOOR_IMPORT), ['p-egress-no-rules']);
  assert.deepEqual(ids(`${GATEWAY_FILE_OUT}\n${DOOR_IMPORT}\n${POLICY_CREATE}\n${POLICY_BIND}`), []);
});

test('p-rules-not-bound: an access policy with no binding', () => {
  assert.deepEqual(ids(POLICY_CREATE), ['p-rules-not-bound']);
  assert.deepEqual(ids(`${POLICY_CREATE}\n${POLICY_BIND}`), []);
});

test('p-armor-region: screening template and door in different regions', () => {
  const rules = `${POLICY_CREATE}\n${POLICY_BIND}`;
  /** @param {string} region */
  const template = (region) => `gcloud model-armor templates create my-screen --project=my-project --location=${region} \\\n  --malicious-uri-filter-settings-enforcement=enabled`;
  assert.deepEqual(ids(`${DOOR_IMPORT}\n${rules}\n${template('europe-west4')}`), ['p-armor-region']);
  assert.deepEqual(ids(`${DOOR_IMPORT}\n${rules}\n${template('us-central1')}`), []);
  assert.deepEqual(ids(template('europe-west4')), [], 'no door in the text');
});

test('p-watch-only and p-legacy-egressor are informational', () => {
  const watch = parseConfig('metadata:\n  iapPolicyVersion: "V2"\n  iamEnforcementMode: "DRY_RUN"');
  assert.deepEqual(watch.findings.map((finding) => [finding.id, finding.level]), [['p-watch-only', 'info']]);
  assert.deepEqual(watch.unread, ['metadata:', '  iapPolicyVersion: "V2"']);
  const legacy = parseConfig('gcloud iap web add-iam-policy-binding \\\n  --resource-type=agent-registry \\\n  --role=roles/iap.egressor');
  assert.deepEqual(legacy.findings.map((finding) => [finding.id, finding.level]), [['p-legacy-egressor', 'info']]);
  assert.deepEqual(legacy.found, [{ part: 'access', line: '--role=roles/iap.egressor' }]);
});

test('all eight findings: ids, levels, texts, sources and shape as in SPEC section 12', () => {
  const everything = [
    '"agent_to_anywhere_config": {"agent_gateway": "x"}',
    'gcloud beta ai semantic-governance-policies create my-actions --location=us-central1',
    'gcloud agent-identity auth-providers create my-key --location=global',
    GATEWAY_FILE_OUT,
    DOOR_IMPORT,
    'gcloud model-armor templates create my-screen --location=europe-west4',
    'iamEnforcementMode: "DRY_RUN"',
    '--role=roles/iap.egressor',
  ].join('\n');
  const withoutPolicy = parseConfig(everything).findings;
  const withPolicy = parseConfig(`${everything}\n${POLICY_CREATE}`).findings;
  assert.deepEqual(
    withoutPolicy.map((finding) => finding.id),
    FINDING_IDS.filter((id) => id !== 'p-rules-not-bound'),
  );
  assert.deepEqual(
    withPolicy.map((finding) => finding.id),
    FINDING_IDS.filter((id) => id !== 'p-egress-no-rules'),
  );
  const byId = new Map([...withoutPolicy, ...withPolicy].map((finding) => [finding.id, finding]));
  assert.deepEqual(
    FINDING_IDS.map((id) => {
      const finding = byId.get(id);
      assert.ok(finding, id);
      return [finding.id, finding.level, finding.text, finding.sources];
    }),
    [
      ['p-door-no-identity', 'error', 'The agent is placed behind a door without its own identity. The API rejects this.', ['gw-identity-enforced']],
      ['p-rules-no-both', 'error', 'Action rules need an agent created with both its own identity and a door.', ['gov-needs-both']],
      ['p-vault-global', 'error', 'Vault entries are regional. `global` does not work.', ['am-no-global']],
      ['p-egress-no-rules', 'warn', 'An exit door with no access rules blocks every call.', ['gw-egress-default-deny']],
      ['p-rules-not-bound', 'warn', 'The access rules are written but not attached. They do nothing until attached.', ['uap-must-bind']],
      ['p-armor-region', 'warn', 'The screening template and the door are in different regions. They have to share one.', ['arm-same-region']],
      ['p-watch-only', 'info', 'The exit door is in watch-only mode: it logs and blocks nothing.', ['dry-iap-not-enforced']],
      ['p-legacy-egressor', 'info', 'This grant is the older way to open egress.', ['uap-egressor-legacy']],
    ],
  );
  for (const finding of byId.values()) {
    assert.deepEqual(finding.fixes, []);
    assert.ok(finding.title.length > 0 && finding.title.split(' ').length <= 6, finding.title);
    assert.ok(finding.part && PART_IDS.includes(finding.part));
    for (const source of finding.sources) assert.ok(FACTS[source], `fact ${source} exists`);
  }
});

test('parseConfig is pure and never throws', () => {
  assert.deepEqual(parseConfig(''), { found: [], findings: [], unread: [] });
  const garbage = [
    '\\',
    '\\\n\\\n\\',
    '--location=',
    '--location="',
    '\u0000\uFFFF\t\r\n\r\r\n}}}{{{ ((( ]]]',
    'x'.repeat(100000),
    '--location=global \\'.repeat(2000),
    'agent-gateways import \\\n'.repeat(500),
  ];
  for (const text of garbage) {
    assert.doesNotThrow(() => parseConfig(text));
    const result = parseConfig(text);
    assert.ok(Array.isArray(result.found) && Array.isArray(result.findings) && Array.isArray(result.unread));
  }
  for (const value of [undefined, null, 42, {}, []]) {
    assert.doesNotThrow(() => parseConfig(/** @type {any} */ (value)));
  }
  const text = sample('complete').text;
  assert.deepEqual(parseConfig(text), parseConfig(text));
  assert.deepEqual(parseConfig(text.replace(/\n/g, '\r\n')), parseConfig(text), 'line endings do not matter');
});

test('v3 audit: recognizes Secret Manager, Cloud KMS/EKM, Sessions/Memory Bank, Sandbox, Provisioned Throughput, and OTLP', () => {
  const config = [
    '"secret_env": {"API": {"secret": "s1", "version": "1"}}',
    '"encryption_spec": {"kms_key_name": "projects/p/locations/us-central1/keyRings/ekm/cryptoKeys/k"}',
    'session_service = VertexAiSessionService(project="p", location="us-central1", agent_engine_id="1")',
    'spec={"code_execution_environment": {}},',
    '-Dotel.exporter.otlp.endpoint=https://telemetry.googleapis.com',
    'eval_result = client.evals.evaluate(traces=traces)',
    GATEWAY_FILE_OUT,
  ].join('\n');
  const result = parseConfig(config);
  const foundParts = new Set(result.found.map((entry) => entry.part));
  assert.ok(foundParts.has('auth'));
  assert.ok(foundParts.has('identity'));
  assert.ok(foundParts.has('telemetry'));
  assert.ok(foundParts.has('governance'));
  assert.ok(foundParts.has('gatewayOut'));
  const findingIds = result.findings.map((f) => f.id);
  for (const id of ['p-v3-cmek-fixed', 'p-v3-ekm-boundary', 'p-v3-memory-egress', 'p-v3-sandbox-egress', 'p-v3-otlp-capture']) {
    assert.ok(findingIds.includes(id), `finding ${id} fired`);
  }
  const withAttachment = parseConfig('spec={"code_execution_environment": {}},\n"network_attachment": "na"');
  assert.ok(!withAttachment.findings.some((f) => f.id === 'p-v3-sandbox-egress'));
});
