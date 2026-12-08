// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_INPUTS, OVERRIDE_PARTS, PART_IDS, REGIONS } from '../js/fields.js';
import { NODE_IDS, partOf } from '../js/names.js';
import { SOURCES } from '../js/sources.js';
import { REGION_LISTS, RULE_IDS, availability, destinationCount, fallbackRegion, plan, requirements, screenableFor } from '../js/engine.js';
import { evaluate } from '../js/model.js';
import { randomInputs, seeded } from './sweep.js';

/**
 * @typedef {import('../js/types.js').Inputs} Inputs
 * @typedef {import('../js/types.js').PartId} PartId
 * @typedef {import('../js/types.js').Plan} Plan
 */

/** @param {Partial<Inputs>} [patch] */
const run = (patch = {}) => plan({ ...DEFAULT_INPUTS, ...patch });
/** @param {Partial<Inputs>} patch @param {PartId} part */
const decide = (patch, part) => run(patch).decisions[part];
/** @param {Plan} p */
const includedParts = (p) => PART_IDS.filter((part) => p.decisions[part].included);

const HOSTS = /** @type {const} */ (['runtime', 'cloudrun', 'gke', 'other']);
const FRAMEWORKS = /** @type {const} */ (['adk', 'langgraph', 'langchain', 'llamaindex', 'ag2', 'custom']);

/** Rule ids named by a test below; the last test checks that none of SPEC 5 is missing. */
const tested = new Set();
/**
 * @param {string} id
 * @param {string} what
 * @param {() => void} body
 */
function rule(id, what, body) {
  tested.add(id);
  test(`${id}: ${what}`, body);
}

// ---- The default plan (SPEC 16, row 1) --------------------------------------------------------------------

test('default inputs: five parts in the plan, two optional, two not needed', () => {
  const p = run();
  assert.deepEqual(includedParts(p), ['identity', 'gatewayOut', 'registry', 'access', 'telemetry']);
  assert.equal(p.decisions.gatewayIn.status, 'optional');
  assert.equal(p.decisions.armor.status, 'optional');
  assert.equal(p.decisions.governance.status, 'notNeeded');
  assert.equal(p.decisions.auth.status, 'notNeeded');
  assert.deepEqual(p.counts, { needed: 5, optional: 2, notNeeded: 2, unavailable: 0, preview: 0, fixed: 1 });
  assert.equal(p.destinationCount, 2);
  assert.equal(p.watchOnly, true);
  assert.equal(p.network.needed, false);
  assert.deepEqual(p.armorOn, { in: false, out: false });
});

// ---- Pass 1 -----------------------------------------------------------------------------------------------

test('the host table: stage of every part on every host (SPEC 5.1)', () => {
  /** @type {Record<PartId, [string, string, string, string]>} */
  const want = {
    identity: ['ga', 'unstated', 'unstated', 'limited'],
    gatewayIn: ['ga', 'preview', 'preview', 'host'],
    gatewayOut: ['ga', 'limited', 'preview', 'limited'],
    registry: ['ga', 'ga', 'ga', 'ga'],
    access: ['ga', 'limited', 'preview', 'limited'],
    armor: ['ga', 'limited', 'preview', 'limited'],
    governance: ['preview', 'host', 'host', 'host'],
    auth: ['preview', 'host', 'host', 'host'],
    telemetry: ['ga', 'unstated', 'unstated', 'limited'],
  };
  for (const part of PART_IDS) {
    HOSTS.forEach((host, i) => {
      const a = availability(part, { ...DEFAULT_INPUTS, host });
      const got = a.blocked === 'host' ? 'host' : a.stage;
      assert.equal(got, want[part][i], `${part} on ${host}`);
      assert.equal(a.blocked === 'host' ? 'host' : null, a.blocked, `${part} on ${host}: nothing else blocks with the defaults`);
      assert.ok(a.text.length > 0);
    });
  }
});

test('silence in the documentation is worded "does not describe", never "not supported"', () => {
  for (const part of PART_IDS) {
    for (const host of HOSTS) {
      const a = availability(part, { ...DEFAULT_INPUTS, host });
      assert.doesNotMatch(a.text, /not supported/i);
      if (a.blocked === 'host') assert.match(a.text, /does not describe/);
    }
  }
});

test('where two pages disagree, the other side is cited (SPEC 5.1)', () => {
  assert.deepEqual(availability('identity', DEFAULT_INPUTS).disagrees, ['id-status-preview-label']);
  assert.deepEqual(availability('auth', DEFAULT_INPUTS).disagrees, ['id-regions']);
  assert.deepEqual(availability('access', DEFAULT_INPUTS).disagrees, ['uap-status-feature-preview']);
  assert.deepEqual(availability('telemetry', DEFAULT_INPUTS).disagrees, []);
});

rule('A-REG-GW', 'on Agent Runtime the doors are blocked in three regions', () => {
  for (const region of ['asia-east2', 'asia-northeast3', 'asia-southeast2']) {
    for (const part of /** @type {const} */ (['gatewayIn', 'gatewayOut'])) {
      const a = availability(part, { ...DEFAULT_INPUTS, region });
      assert.equal(a.blocked, 'region', `${part} in ${region}`);
      assert.ok(a.sources.includes('loc-gateway-excluded'));
    }
  }
  assert.equal(availability('gatewayOut', { ...DEFAULT_INPUTS, region: 'asia-east1' }).blocked, null);
  // Access rules follow the exit door.
  assert.equal(availability('access', { ...DEFAULT_INPUTS, region: 'asia-east2' }).blocked, 'needs');
});

rule('A-REG-HOST', 'on Cloud Run and GKE the doors exist in two regions only', () => {
  for (const host of /** @type {const} */ (['cloudrun', 'gke'])) {
    for (const region of REGIONS) {
      const a = availability('gatewayOut', { ...DEFAULT_INPUTS, host, region });
      const open = region === 'europe-west1' || region === 'us-central1';
      assert.equal(a.blocked === 'region', !open, `${host} ${region}`);
    }
  }
  // No region rule is documented for Kubernetes outside Google Cloud.
  assert.equal(availability('gatewayOut', { ...DEFAULT_INPUTS, host: 'other', region: 'me-west1' }).blocked, null);
});

rule('A-REG-ARM', 'screening only in a Model Armor region', () => {
  const list = REGION_LISTS.find((entry) => entry.rule === 'A-REG-ARM');
  assert.ok(list);
  for (const region of REGIONS) {
    const a = availability('armor', { ...DEFAULT_INPUTS, region });
    assert.equal(a.blocked === 'region', !list.regions.includes(region), region);
    if (a.blocked) assert.deepEqual(a.sources, ['arm-regions', 'arm-same-region']);
  }
});

rule('A-REG-GOV', 'action rules in eight regions', () => {
  const open = REGIONS.filter((region) => availability('governance', { ...DEFAULT_INPUTS, region }).blocked === null);
  assert.deepEqual(open.sort(), ['europe-southwest1', 'europe-west1', 'europe-west4', 'europe-west8', 'us-central1', 'us-east1', 'us-east4', 'us-west1']);
  assert.equal(availability('governance', { ...DEFAULT_INPUTS, region: 'asia-east1' }).blocked, 'region');
});

rule('A-REG-ID', 'identity and the vault are Preview in europe-west6 and europe-west8', () => {
  for (const region of ['europe-west6', 'europe-west8']) {
    const id = availability('identity', { ...DEFAULT_INPUTS, region });
    assert.equal(id.stage, 'preview');
    assert.equal(id.blocked, null);
    assert.ok(id.sources.includes('id-regions'));
    assert.equal(availability('identity', { ...DEFAULT_INPUTS, region, allowPreview: false }).blocked, 'gaOnly');
    assert.equal(availability('auth', { ...DEFAULT_INPUTS, region }).stage, 'preview');
  }
  assert.equal(availability('identity', { ...DEFAULT_INPUTS, region: 'europe-west4' }).stage, 'ga');
  assert.equal(availability('identity', { ...DEFAULT_INPUTS, host: 'cloudrun', region: 'europe-west6' }).stage, 'preview');
  assert.equal(availability('identity', { ...DEFAULT_INPUTS, host: 'other', region: 'europe-west6' }).stage, 'limited');
});

rule('A-FW-AUTH', 'the vault is documented for ADK agents only', () => {
  for (const framework of FRAMEWORKS) {
    const a = availability('auth', { ...DEFAULT_INPUTS, framework });
    assert.equal(a.blocked, framework === 'adk' ? null : 'framework', framework);
    assert.ok(a.sources.includes('am-adk-version'));
  }
  const d = decide({ framework: 'langgraph', creds: 'own' }, 'auth');
  assert.equal(d.status, 'unavailable');
  assert.equal(d.included, false);
  assert.match(d.why, /only for ADK agents \(version 1\.29\.0 or later\)/);
});

rule('A-STAGE', 'with Preview ruled out, Preview and Limited Preview parts are blocked; an unstated stage is not', () => {
  const ga = { allowPreview: false };
  assert.equal(availability('governance', { ...DEFAULT_INPUTS, ...ga }).blocked, 'gaOnly');
  assert.equal(availability('auth', { ...DEFAULT_INPUTS, ...ga }).blocked, 'gaOnly');
  assert.equal(availability('gatewayOut', { ...DEFAULT_INPUTS, ...ga }).blocked, null);
  assert.equal(availability('gatewayOut', { ...DEFAULT_INPUTS, ...ga, host: 'cloudrun' }).blocked, 'gaOnly');
  assert.match(availability('gatewayOut', { ...DEFAULT_INPUTS, ...ga, host: 'cloudrun' }).text, /^Limited Preview \(allowlist\) here; you asked for generally available features only\.$/);
  const unstated = availability('identity', { ...DEFAULT_INPUTS, ...ga, host: 'cloudrun' });
  assert.equal(unstated.blocked, null);
  assert.equal(unstated.stage, 'unstated');
  assert.match(unstated.text, /gives no launch stage/);
  // A blocked part is never included, whatever the override.
  const forced = decide({ ...ga, actions: 'write', ov_governance: 'on' }, 'governance');
  assert.equal(forced.included, false);
  assert.equal(forced.status, 'unavailable');
});

// ---- Pass 2 -----------------------------------------------------------------------------------------------

rule('W-ID-1', 'production on Agent Runtime: own identity recommended, because the default account is shared', () => {
  // With no door in the plan the Pass 2 rule shows through.
  const d = decide({ mcpServers: 0 }, 'identity');
  assert.equal(d.rule, 'W-ID-1');
  assert.equal(d.status, 'needed');
  assert.equal(d.basis, 'recommended');
  assert.deepEqual(d.sources, ['id-least-access', 'rt-id-default-shared-risk']);
  assert.match(d.why, /default account/);
});

rule('W-ID-2', 'production on other hosts: own identity recommended, with no claim about a shared account', () => {
  const d = decide({ mcpServers: 0, host: 'gke' }, 'identity');
  assert.equal(d.rule, 'W-ID-2');
  assert.equal(d.status, 'needed');
  assert.deepEqual(d.sources, ['id-own-id', 'id-not-shared']);
  assert.doesNotMatch(d.why, /default account/);
});

rule('W-ID-3', 'trying things out: own identity optional, by this tool\'s convention', () => {
  const d = decide({ env: 'trying', mcpServers: 0 }, 'identity');
  assert.equal(d.rule, 'W-ID-3');
  assert.equal(d.status, 'optional');
  assert.equal(d.basis, 'convention');
  assert.ok(d.sources.includes('c-trying'));
});

rule('W-OUT-1', 'destinations and (production or sensitive data): exit door in the plan, by convention', () => {
  const d = decide({}, 'gatewayOut');
  assert.equal(d.rule, 'W-OUT-1');
  assert.equal(d.status, 'needed');
  assert.equal(d.basis, 'convention');
  assert.deepEqual(d.sources, ['c-egress-when', 'gw-door', 'gw-egress-default-deny']);
  assert.match(d.why, /calls 2 things beyond its model/);
  assert.match(decide({ mcpServers: 1 }, 'gatewayOut').why, /calls 1 thing beyond/);
  // Sensitive data is enough, even while trying things out (jobs with APIs: nothing else pulls the door in).
  assert.equal(decide({ env: 'trying', sensitivity: 'personal', callers: 'jobs', mcpServers: 0, apis: 2 }, 'gatewayOut').rule, 'W-OUT-1');
  // An outside model counts as a destination.
  assert.equal(decide({ mcpServers: 0, model: 'external' }, 'gatewayOut').rule, 'W-OUT-1');
});

rule('W-OUT-2', 'nothing beyond the model, or only trying it out: exit door optional', () => {
  assert.equal(decide({ mcpServers: 0 }, 'gatewayOut').rule, 'W-OUT-2');
  assert.equal(decide({ mcpServers: 0 }, 'gatewayOut').status, 'optional');
  assert.equal(decide({ env: 'trying' }, 'gatewayOut').rule, 'W-OUT-2');
  // Google Cloud data alone is not counted as a destination.
  assert.equal(decide({ mcpServers: 0, googleData: true, sensitivity: 'regulated' }, 'gatewayOut').rule, 'W-OUT-2');
});

rule('W-ARM-1', 'sensitive data or outside content, and a door can read some traffic: screening in the plan', () => {
  const d = decide({ sensitivity: 'personal' }, 'armor');
  assert.equal(d.rule, 'W-ARM-1');
  assert.equal(d.status, 'needed');
  assert.equal(d.basis, 'convention');
  assert.match(d.why, /sees personal or confidential data/);
  assert.match(d.why, /messages from callers and tool-server calls/);
  const both = decide({ sensitivity: 'regulated', untrusted: true, mcpServers: 0, otherAgents: 1 }, 'armor');
  assert.match(both.why, /sees regulated data and reads outside content/);
  assert.equal(decide({ untrusted: true }, 'armor').rule, 'W-ARM-1');
});

rule('W-ARM-2', 'sensitive, but no door could read anything: screening stays optional and says why', () => {
  const patch = /** @type {Partial<Inputs>} */ ({ sensitivity: 'regulated', mcpServers: 0, callers: 'jobs' });
  assert.equal(screenableFor({ ...DEFAULT_INPUTS, ...patch }).any, false);
  const d = decide(patch, 'armor');
  assert.equal(d.rule, 'W-ARM-2');
  assert.equal(d.status, 'optional');
  assert.equal(d.basis, 'recommended');
  assert.deepEqual(d.sources, ['arm-egress-mcp', 'arm-egress-llm-openai', 'arm-ingress-non-adk']);
  // No door is pulled in for screening that reads nothing.
  assert.equal(decide(patch, 'gatewayIn').included, false);
});

rule('W-ARM-3', 'nothing sensitive: screening optional', () => {
  const d = decide({}, 'armor');
  assert.equal(d.rule, 'W-ARM-3');
  assert.equal(d.status, 'optional');
  assert.equal(d.basis, 'convention');
});

rule('W-IN-1', 'screening wanted and callers\' messages readable: front door in the plan', () => {
  const p = run({ sensitivity: 'personal' });
  assert.equal(p.screenable.in, true);
  assert.equal(p.decisions.gatewayIn.included, true);
  assert.deepEqual(p.armorOn, { in: true, out: true });
  // Screening also depends on the front door here, so the dependency is the stated reason.
  assert.equal(p.decisions.gatewayIn.rule, 'D-ARM');
  assert.match(p.decisions.gatewayIn.why, /Messages from callers and replies to them are screened at a front door\./);
  for (const id of ['gw-screen-stops', 'gw-screens-reply', 'arm-ingress-streamquery-only']) assert.ok(p.decisions.gatewayIn.sources.includes(id));
  // Not for jobs, Gemini Enterprise, other frameworks or other hosts.
  for (const patch of /** @type {Partial<Inputs>[]} */ ([{ callers: 'jobs' }, { callers: 'ge' }, { framework: 'langgraph' }, { host: 'gke' }])) {
    assert.equal(run({ sensitivity: 'personal', ...patch }).screenable.in, false);
    assert.equal(decide({ sensitivity: 'personal', ...patch }, 'gatewayIn').included, false, JSON.stringify(patch));
  }
  // Not when screening itself is left out or ruled out: an empty front door lets everything through.
  assert.equal(decide({ sensitivity: 'personal', ov_armor: 'off' }, 'gatewayIn').rule, 'W-IN-2');
  assert.equal(decide({ sensitivity: 'personal', region: 'me-west1' }, 'gatewayIn').included, false);
});

rule('W-IN-2', 'otherwise the front door is optional; Gemini Enterprise adds the gap in the documentation', () => {
  const d = decide({}, 'gatewayIn');
  assert.equal(d.rule, 'W-IN-2');
  assert.equal(d.status, 'optional');
  assert.deepEqual(d.sources, ['gw-ingress-open-by-default', 'az-ingress-one-policy']);
  const ge = decide({ callers: 'ge' }, 'gatewayIn');
  assert.ok(ge.sources.includes('c-ge-ingress'));
  assert.match(ge.why, /No page read says/);
});

rule('W-GOV-1', 'the agent can change things: action rules are offered, never auto-included', () => {
  const d = decide({ actions: 'write' }, 'governance');
  assert.equal(d.rule, 'W-GOV-1');
  assert.equal(d.status, 'optional');
  assert.equal(d.included, false);
  assert.equal(d.basis, 'convention');
  assert.deepEqual(d.sources, ['c-rules-when', 'gov-every-action', 'gov-preview']);
});

rule('W-GOV-2', 'the agent only reads: action rules not needed', () => {
  const d = decide({}, 'governance');
  assert.equal(d.rule, 'W-GOV-2');
  assert.equal(d.status, 'notNeeded');
});

rule('W-AUTH-1', 'its own keys: vault in the plan', () => {
  const d = decide({ creds: 'own', mcpServers: 0 }, 'auth');
  assert.equal(d.rule, 'W-AUTH-1');
  assert.equal(d.status, 'needed');
  assert.equal(d.basis, 'recommended');
});

rule('W-AUTH-2', 'signing in as the user: vault in the plan', () => {
  const d = decide({ creds: 'user' }, 'auth');
  assert.equal(d.rule, 'W-AUTH-2');
  assert.equal(d.status, 'needed');
  assert.deepEqual(d.sources, ['am-3lo-when', 'id-consented-token', 'id-no-raw-password']);
});

rule('W-AUTH-3', 'no outside sign-in: vault not needed', () => {
  const d = decide({}, 'auth');
  assert.equal(d.rule, 'W-AUTH-3');
  assert.equal(d.status, 'notNeeded');
});

rule('W-TEL-1', 'ADK on Agent Runtime: records already on', () => {
  const d = decide({}, 'telemetry');
  assert.equal(d.rule, 'W-TEL-1');
  assert.equal(d.status, 'needed');
  assert.deepEqual(d.sources, ['obs-default-on-tracing', 'obs-env-telemetry']);
});

rule('W-TEL-2', 'LangChain or LangGraph on Agent Runtime: one setting', () => {
  for (const framework of /** @type {const} */ (['langchain', 'langgraph'])) {
    const d = decide({ framework }, 'telemetry');
    assert.equal(d.rule, 'W-TEL-2');
    assert.equal(d.status, 'needed');
  }
});

rule('W-TEL-3', 'every other case: the agent sends its own records', () => {
  assert.equal(decide({ framework: 'custom' }, 'telemetry').rule, 'W-TEL-3');
  assert.equal(decide({ host: 'cloudrun' }, 'telemetry').rule, 'W-TEL-3');
  assert.equal(decide({ framework: 'langchain', host: 'gke' }, 'telemetry').rule, 'W-TEL-3');
  assert.equal(decide({ framework: 'llamaindex' }, 'telemetry').status, 'needed');
});

// ---- Pass 3 -----------------------------------------------------------------------------------------------

rule('D-GW-ID', 'a door pulls in own identity as required', () => {
  const p = run({ env: 'trying', sensitivity: 'personal', callers: 'jobs' });
  assert.equal(p.decisions.gatewayOut.included, true);
  const id = p.decisions.identity;
  assert.equal(id.included, true);
  assert.equal(id.basis, 'required');
  assert.equal(id.rule, 'D-GW-ID');
  assert.equal(id.why, 'The exit door cannot work without it.');
  assert.deepEqual(id.sources, ['gw-needs-identity', 'gw-identity-enforced']);
  assert.ok(id.neededBy.includes('gatewayOut'));
  assert.deepEqual(requirements('gatewayIn', DEFAULT_INPUTS).map((r) => r.needs), ['identity']);
});

rule('D-OUT-ACC', 'the exit door cannot work without access rules', () => {
  assert.deepEqual(requirements('gatewayOut', DEFAULT_INPUTS).map((r) => `${r.rule}:${r.needs}`), ['D-GW-ID:identity', 'D-OUT-ACC:access']);
  const p = run({ ov_gatewayOut: 'on', mcpServers: 0 });
  assert.equal(p.decisions.access.included, true);
  assert.equal(p.decisions.access.override, 'auto');
});

rule('D-GOV', 'action rules pull in the exit door and own identity', () => {
  const p = run({ env: 'trying', mcpServers: 0, actions: 'write', ov_governance: 'on' });
  assert.deepEqual(includedParts(p), ['identity', 'gatewayOut', 'access', 'governance', 'telemetry']);
  assert.equal(p.decisions.gatewayOut.rule, 'D-GOV');
  assert.equal(p.decisions.gatewayOut.basis, 'required');
  assert.match(p.decisions.gatewayOut.why, /^Action rules cannot work without it\./);
  assert.deepEqual(p.decisions.governance.needs, ['gatewayOut', 'identity']);
  assert.equal(p.decisions.governance.basis, 'chosen');
  assert.match(p.decisions.governance.why, /^You chose to include this\./);
  assert.equal(p.network.needed, true);
  assert.deepEqual(p.network.sources, ['gov-gateway-vpc']);
});

rule('D-AUTH-ID', 'the vault pulls in own identity', () => {
  const p = run({ env: 'trying', mcpServers: 0, creds: 'own' });
  assert.equal(p.decisions.auth.included, true);
  assert.equal(p.decisions.identity.included, true);
  assert.equal(p.decisions.identity.rule, 'D-AUTH-ID');
  assert.deepEqual(p.decisions.identity.sources, ['id-agent-authenticates']);
});

rule('D-AUTH-REG', 'the vault with tool servers pulls in the approved list', () => {
  const p = run({ env: 'trying', creds: 'own', mcpServers: 2 });
  assert.equal(p.decisions.gatewayOut.included, false);
  assert.equal(p.decisions.registry.included, true);
  assert.equal(p.decisions.registry.rule, 'D-AUTH-REG');
  assert.equal(p.decisions.registry.basis, 'required');
  assert.deepEqual(p.decisions.registry.sources, ['reg-binding-auth']);
  // Without tool servers the vault does not need the list.
  assert.equal(run({ env: 'trying', creds: 'own', mcpServers: 0, apis: 1 }).decisions.registry.included, false);
});

rule('D-ARM', 'screening pulls in only the doors that can read something', () => {
  const need = (/** @type {Partial<Inputs>} */ patch) => requirements('armor', { ...DEFAULT_INPUTS, ...patch }).map((r) => r.needs);
  assert.deepEqual(need({}), ['gatewayOut', 'gatewayIn']);
  assert.deepEqual(need({ mcpServers: 0 }), ['gatewayIn']);
  assert.deepEqual(need({ callers: 'jobs' }), ['gatewayOut']);
  assert.deepEqual(need({ callers: 'jobs', mcpServers: 0, model: 'external' }), ['gatewayOut']);
  assert.deepEqual(need({ callers: 'jobs', mcpServers: 0 }), []);
  // Forced on while nothing is screenable: no door is added.
  const p = run({ env: 'trying', callers: 'jobs', mcpServers: 0, ov_armor: 'on' });
  assert.equal(p.decisions.armor.included, true);
  assert.equal(p.decisions.gatewayIn.included, false);
  assert.equal(p.decisions.gatewayOut.included, false);
  assert.deepEqual(p.armorOn, { in: false, out: false });
});

rule('F-ACC-1', 'access rules follow the exit door in', () => {
  const d = decide({}, 'access');
  assert.equal(d.rule, 'F-ACC-1');
  assert.equal(d.status, 'needed');
  assert.equal(d.basis, 'required');
  assert.deepEqual(d.sources, ['gw-egress-default-deny', 'az-v2-needs-uap']);
});

rule('F-ACC-2', 'access rules follow the exit door out', () => {
  const d = decide({ ov_gatewayOut: 'off' }, 'access');
  assert.equal(d.rule, 'F-ACC-2');
  assert.equal(d.status, 'notNeeded');
  assert.equal(d.included, false);
  assert.deepEqual(d.sources, ['uap-bind-gateway', 'gw-registry-not-for-ingress']);
});

rule('F-REG-1', 'with an exit door and destinations, the approved list is recommended', () => {
  const d = decide({}, 'registry');
  assert.equal(d.rule, 'F-REG-1');
  assert.equal(d.status, 'needed');
  assert.equal(d.basis, 'recommended');
  assert.match(d.why, /Listing the 2 destinations/);
  assert.match(decide({ mcpServers: 1 }, 'registry').why, /^Listing the destination is/);
  const off = decide({ ov_registry: 'off' }, 'registry');
  assert.equal(off.included, false);
  assert.equal(off.status, 'optional');
  assert.equal(off.auto, 'needed');
  assert.match(off.why, /^You chose to leave this out\. This tool would include it: Listing/);
});

rule('F-REG-2', 'otherwise nothing has to be listed', () => {
  const d = decide({ mcpServers: 0 }, 'registry');
  assert.equal(d.rule, 'F-REG-2');
  assert.equal(d.status, 'optional');
  assert.match(d.why, /listed automatically/);
  assert.deepEqual(d.sources, ['reg-directory', 'reg-auto-runtime']);
  const gke = decide({ mcpServers: 0, host: 'gke' }, 'registry');
  assert.equal(gke.why, 'Nothing has to be listed.');
  assert.deepEqual(gke.sources, ['reg-directory']);
});

test('every rule id of SPEC section 5 has a test named with it', () => {
  assert.deepEqual([...RULE_IDS].filter((id) => !tested.has(id)), []);
});

// ---- Overrides (SPEC 5.3 step 1, 5.4) ---------------------------------------------------------------------

test('forced on: in the plan, basis "chosen", reason starts with the choice', () => {
  const d = decide({ ov_armor: 'on' }, 'armor');
  assert.equal(d.status, 'needed');
  assert.equal(d.basis, 'chosen');
  assert.equal(d.auto, 'optional');
  assert.match(d.why, /^You chose to include this\. Nothing you described calls for screening\./);
});

test('forced off: out of the plan, and `auto` keeps what the tool would do', () => {
  const d = decide({ ov_identity: 'off' }, 'identity');
  assert.equal(d.included, false);
  assert.equal(d.status, 'optional');
  assert.equal(d.basis, 'chosen');
  assert.equal(d.auto, 'needed');
  assert.match(d.why, /^You chose to leave this out\. This tool would include it: The exit door cannot work without it\./);
  const gov = decide({ ov_governance: 'off' }, 'governance');
  assert.equal(gov.status, 'notNeeded');
  assert.equal(gov.auto, 'notNeeded');
});

test('access rules have no override', () => {
  for (const ov of /** @type {const} */ (['auto', 'on', 'off'])) {
    assert.equal(decide({ ov_gatewayOut: ov }, 'access').override, 'auto');
  }
});

test('where things sit: network link, watch-only, fixed choices (SPEC 5.3 step 4, 5.4)', () => {
  assert.deepEqual(run({ privateDest: true }).network.sources, ['gwn-when-vpc']);
  assert.deepEqual(run({ vpcsc: true }).network.sources, ['gwn-vpcsc-needs-vpc']);
  assert.deepEqual(run({ privateDest: true, vpcsc: true, actions: 'write', ov_governance: 'on' }).network.sources, ['gwn-when-vpc', 'gwn-vpcsc-needs-vpc', 'gov-gateway-vpc']);
  assert.equal(run({ privateDest: true, ov_gatewayOut: 'off' }).network.needed, false);
  assert.deepEqual(run().network.sources, ['gwn-internet-no-vpc']);
  assert.equal(run({ have: ['gatewayOut'] }).watchOnly, false);
  assert.equal(run({ ov_gatewayOut: 'off' }).watchOnly, false);
  assert.equal(run({ have: ['gatewayOut'] }).decisions.gatewayOut.have, true);
  assert.equal(run({ have: ['gatewayOut'] }).decisions.gatewayIn.have, false);
  assert.equal(run({ cmek: true, privateDest: true }).counts.fixed, 3);
  assert.equal(run({ env: 'trying', mcpServers: 0 }).counts.fixed, 0);
  assert.equal(run({ actions: 'write', ov_governance: 'on' }).counts.preview, 1);
  assert.equal(run({ host: 'gke' }).counts.preview, 2, 'exit door and access rules are Preview on GKE');
});

// ---- Region data against the facts ------------------------------------------------------------------------

test('every region string in engine.js occurs in the claim, quote or note of its fact, and is a known region', () => {
  for (const list of REGION_LISTS) {
    const fact = SOURCES[list.fact];
    assert.ok(fact && fact.kind === 'doc', list.fact);
    const text = `${fact.claim} ${fact.quote} ${fact.note}`;
    for (const region of list.regions) assert.ok(text.includes(region), `${list.rule}: ${region} is not in ${list.fact}`);
  }
  const all = SOURCES['loc-features'];
  assert.ok(all && all.kind === 'doc');
  assert.equal(REGIONS.length, 23);
  for (const region of REGIONS) assert.ok(all.note.includes(region), region);
  assert.equal(new Set(REGIONS).size, 23);
  // In the order of the fact.
  const positions = REGIONS.map((region) => all.note.indexOf(`${region},`) >= 0 ? all.note.indexOf(`${region},`) : all.note.indexOf(`${region}.`));
  assert.deepEqual([...positions].sort((a, b) => a - b), positions);
});

test('fallbackRegion clears the region block, staying in the same part of the world when it can', () => {
  assert.equal(fallbackRegion('gatewayOut', { ...DEFAULT_INPUTS, region: 'asia-east2' }), 'asia-east1');
  assert.equal(fallbackRegion('governance', { ...DEFAULT_INPUTS, region: 'europe-west2' }), 'europe-west1');
  assert.equal(fallbackRegion('armor', { ...DEFAULT_INPUTS, region: 'me-west1' }), 'us-central1');
  assert.equal(fallbackRegion('gatewayOut', { ...DEFAULT_INPUTS, host: 'gke', region: 'asia-south1' }), 'us-central1');
  for (const host of HOSTS) {
    for (const region of REGIONS) {
      for (const part of PART_IDS) {
        const inputs = { ...DEFAULT_INPUTS, host, region };
        const blocked = availability(part, inputs).blocked;
        if (blocked !== 'region' && !(part === 'access' && blocked === 'needs')) continue;
        const to = fallbackRegion(part, inputs);
        assert.ok(REGIONS.includes(to));
        assert.notEqual(availability(part === 'access' ? 'gatewayOut' : part, { ...inputs, region: to }).blocked, 'region', `${part} ${host} ${region} -> ${to}`);
      }
    }
  }
});

// ---- Sweep (A2) -------------------------------------------------------------------------------------------

/** @param {Plan} p @param {string} label */
function assertSound(p, label) {
  let needed = 0;
  for (const part of PART_IDS) {
    const d = p.decisions[part];
    assert.ok(d.why.length > 10, `${label}: ${part} has a reason`);
    assert.ok(d.sources.length > 0, `${label}: ${part} has sources`);
    for (const id of [...d.sources, ...d.availability.sources, ...d.availability.disagrees]) assert.ok(SOURCES[id], `${label}: unknown source ${id}`);
    assert.ok(RULE_IDS.includes(d.rule), `${label}: ${part} rule ${d.rule}`);
    if (d.availability.blocked) {
      assert.equal(d.included, false, `${label}: blocked ${part} is never included`);
      assert.equal(d.status, 'unavailable');
    } else {
      assert.notEqual(d.status, 'unavailable');
    }
    assert.equal(d.included, d.status === 'needed', `${label}: ${part} included matches status`);
    if (d.override === 'auto') assert.equal(d.auto, d.status, `${label}: ${part} auto equals status when not overridden`);
    if (d.included) needed++;
    for (const other of d.neededBy) assert.ok(p.decisions[other].included && p.decisions[other].needs.includes(part), `${label}: ${part} neededBy ${other}`);
  }
  assert.equal(p.counts.needed, needed);
  assert.equal(p.counts.needed + p.counts.optional + p.counts.notNeeded + p.counts.unavailable, 9);
  assert.equal(p.decisions.access.included, p.decisions.gatewayOut.included, `${label}: access rules follow the exit door`);
  assert.equal(p.destinationCount, destinationCount(p.inputs));
}

test('sweep: hosts x regions x each override x allowPreview x frameworks never throws and stays sound', () => {
  let plans = 0;
  for (const host of HOSTS) {
    for (const region of REGIONS) {
      for (const allowPreview of [true, false]) {
        for (const framework of FRAMEWORKS) {
          for (const part of OVERRIDE_PARTS) {
            for (const ov of /** @type {const} */ (['auto', 'on', 'off'])) {
              const inputs = /** @type {Inputs} */ ({ ...DEFAULT_INPUTS, host, region, allowPreview, framework, [`ov_${part}`]: ov });
              assertSound(plan(inputs), `${host} ${region} ${framework} pv=${allowPreview} ${part}=${ov}`);
              plans++;
            }
          }
        }
      }
    }
  }
  assert.equal(plans, 4 * 23 * 2 * 6 * 8 * 3);
});

test('random sweep over every input: sound plans, drawn hops, covered destinations', () => {
  const rnd = seeded(20261208);
  for (let i = 0; i < 4000; i++) {
    const inputs = randomInputs(rnd);
    const p = plan(inputs);
    const label = JSON.stringify(inputs);
    assertSound(p, label);

    // A9: every hop names nodes that are drawn, and `active` matches inclusion.
    const destNodes = new Set(p.destinations.map((row) => `dest:${row.kind}`));
    const ids = new Set();
    for (const hop of p.flow) {
      assert.ok(!ids.has(hop.id), `${label}: hop ${hop.id} twice`);
      ids.add(hop.id);
      assert.ok(hop.nodes.length > 0, `${label}: hop ${hop.id} has nodes`);
      for (const node of hop.nodes) {
        assert.ok(NODE_IDS.includes(node), node);
        if (node.startsWith('dest:')) assert.ok(destNodes.has(node), `${label}: hop ${hop.id} names ${node}, which is not drawn`);
      }
      assert.ok(hop.title.split(' ').length <= 4, hop.title);
      assert.ok(hop.text.length > 0);
      for (const id of hop.sources) assert.ok(SOURCES[id], id);
      if (hop.sources.length === 0) assert.ok((hop.id === 'sign-in' && inputs.callers !== 'app') || (hop.id === 'run' && inputs.host !== 'runtime'), `${label}: hop ${hop.id} has no source`);
      if (hop.part === null) assert.equal(hop.active, true);
      else if (hop.id === 'in-screen' || hop.id === 'reply-screen') assert.equal(hop.active, p.armorOn.in);
      else if (hop.id === 'out-screen') assert.equal(hop.active, p.armorOn.out);
      else assert.equal(hop.active, p.decisions[hop.part].included, `${label}: hop ${hop.id}`);
      if (hop.part) assert.ok(hop.nodes.some((node) => partOf(node) === hop.part), `${label}: hop ${hop.id} emphasises its part`);
    }
    assert.equal(ids.has('credential'), inputs.creds !== 'none');
    assert.equal(p.flow[0]?.id, 'sign-in');
    assert.equal(p.flow[p.flow.length - 1]?.id, 'record');

    // Destinations: the model first; three covers each, with text and sources.
    assert.equal(p.destinations[0]?.kind, 'model');
    const kinds = p.destinations.map((row) => row.kind);
    assert.deepEqual(kinds, ['model', 'mcp', 'agent', 'api', 'google', 'platform', 'blocked'].filter((kind) => kinds.includes(/** @type {any} */ (kind))));
    assert.equal(kinds.includes('platform'), p.decisions.gatewayOut.included);
    assert.equal(kinds.includes('blocked'), p.decisions.gatewayOut.included);
    for (const row of p.destinations) {
      assert.ok(row.label && row.count >= 1 && row.sources.length > 0);
      for (const cover of [row.covers.allowed, row.covers.screened, row.covers.judged]) {
        assert.ok(['yes', 'partly', 'no', 'na'].includes(cover.mark));
        assert.ok(cover.text.length > 0 && cover.sources.length > 0, `${label}: ${row.kind} cover`);
        for (const id of cover.sources) assert.ok(SOURCES[id], id);
      }
      if (row.kind !== 'platform' && row.kind !== 'blocked') {
        assert.equal(row.covers.allowed.mark, p.decisions.gatewayOut.included ? 'yes' : 'no');
      }
    }
    assert.equal(p.armorOn.in, p.decisions.armor.included && p.decisions.gatewayIn.included && p.screenable.in);
  }
});

test('covers show what screening and action rules do not reach (SPEC 5.6)', () => {
  const p = run({ sensitivity: 'personal', apis: 1, otherAgents: 1, actions: 'write', ov_governance: 'on' });
  const row = (/** @type {string} */ kind) => {
    const found = p.destinations.find((d) => d.kind === kind);
    assert.ok(found, kind);
    return found.covers;
  };
  assert.equal(row('model').screened.mark, 'no');
  assert.deepEqual(row('model').screened.sources, ['arm-egress-llm-openai', 'arm-direct-generatecontent', 'arm-direct-fail-open']);
  assert.equal(row('model').judged.mark, 'na');
  assert.equal(row('mcp').screened.mark, 'partly');
  assert.equal(row('agent').screened.mark, 'partly');
  assert.equal(row('api').screened.mark, 'no');
  assert.equal(row('google').screened.mark, 'no');
  assert.equal(row('mcp').judged.mark, 'yes');
  assert.equal(row('platform').allowed.mark, 'yes');
  assert.equal(row('blocked').allowed.mark, 'na');
  const outside = run({ sensitivity: 'personal', model: 'external' }).destinations[0];
  assert.equal(outside?.covers.screened.mark, 'partly');
  assert.equal(outside?.label, 'Outside AI model');
  assert.equal(run().destinations.find((d) => d.kind === 'mcp')?.covers.judged.mark, 'no');
});

// ---- Ruled-out combinations (A6) --------------------------------------------------------------------------

test('each combination the documentation rules out gives a problem (SPEC 5.4)', () => {
  /** @type {[string, Partial<Inputs>, string][]} */
  const cases = [
    ['a door without own identity', { ov_identity: 'off' }, 'missing-dependency:gatewayOut:identity'],
    ['a front door without own identity', { ov_gatewayIn: 'on', ov_identity: 'off', ov_gatewayOut: 'off' }, 'missing-dependency:gatewayIn:identity'],
    ['action rules without an exit door', { actions: 'write', ov_governance: 'on', ov_gatewayOut: 'off' }, 'missing-dependency:governance:gatewayOut'],
    ['action rules without own identity', { actions: 'write', ov_governance: 'on', ov_identity: 'off' }, 'missing-dependency:governance:identity'],
    ['screening with no door that reads anything', { callers: 'jobs', mcpServers: 0, ov_armor: 'on' }, 'screening-reads-nothing'],
    ['screening without its door', { sensitivity: 'personal', ov_gatewayOut: 'off' }, 'missing-dependency:armor:gatewayOut'],
    ['the vault without own identity', { creds: 'own', ov_identity: 'off' }, 'missing-dependency:auth:identity'],
    ['the vault with tool servers and no approved list', { creds: 'own', ov_registry: 'off' }, 'missing-dependency:auth:registry'],
    ['Gemini Enterprise with an ADK agent off Agent Runtime', { callers: 'ge', host: 'cloudrun' }, 'ge-needs-runtime'],
    ['a door whose identity is ruled out as Preview', { region: 'europe-west6', allowPreview: false }, 'dependency-blocked:gatewayOut:identity'],
  ];
  for (const [name, patch, id] of cases) {
    const { checks } = evaluate({ ...DEFAULT_INPUTS, ...patch });
    const found = checks.find((check) => check.id === id);
    assert.ok(found, `${name}: expected ${id}, got ${checks.map((c) => c.id).join(', ')}`);
    assert.equal(found.level, 'error', name);
  }
  // Access rules without an exit door cannot be built: there is no override to do it with.
  assert.equal(OVERRIDE_PARTS.includes(/** @type {any} */ ('access')), false);
});
