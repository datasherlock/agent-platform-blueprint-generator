// @ts-check
/**
 * Checks on a plan (SPEC section 9): problems (the plan cannot work as chosen), warnings (it works, with a
 * risk) and notes. Each carries its sources; where a fix exists, the first fix removes the check.
 */
import { REGIONS, overrideKey } from './fields.js';
import { PART_IN_SENTENCE, PART_NAMES, PRODUCT, SENSITIVITY_NAMES, STAGE_WORDS, capitalize, count, hostShort } from './names.js';
// The "Move to {region}" fixes are data in the engine (SPEC 9.1); the dependency rules live there too.
import { WANTS_NEEDED, availability, fallbackRegion, requirements } from './engine.js';

/**
 * @typedef {import('./types.js').Inputs} Inputs
 * @typedef {import('./types.js').PartId} PartId
 * @typedef {import('./types.js').Plan} Plan
 * @typedef {import('./types.js').Step} Step
 * @typedef {import('./types.js').Check} Check
 * @typedef {import('./types.js').Level} Level
 * @typedef {import('./types.js').SourceId} SourceId
 * @typedef {import('./types.js').Decision} Decision
 * @typedef {Check['fixes'][number]} Fix
 */

/** Every check id (the part before a colon), in the order of SPEC 9. A test exists for each. */
export const CHECK_IDS = Object.freeze([
  'missing-dependency', 'dependency-blocked', 'screening-reads-nothing', 'ge-needs-runtime',
  'wanted-blocked', 'limited-preview', 'open-egress', 'shared-account', 'no-own-identity', 'no-screening',
  'screening-cannot-help', 'model-not-screened', 'front-door-empty', 'no-vault', 'action-rule-limits',
  'door-needs-rebuild', 'ge-a2a-only',
  'watch-only-first', 'shared-doors', 'baseline-roles', 'no-identity-later', 'door-later', 'org-constraint',
  'destinations-to-list', 'preview-in-plan', 'no-action-rules', 'screening-limits', 'loses-threat-detection',
  'telemetry-setup', 'user-sign-in-needs-ui', 'vault-region', 'outside-model', 'ge-region', 'ge-screening',
  'perimeter', 'own-keys', 'hipaa-coverage', 'residency', 'private-interface-conflict',
]);

/** @type {Record<Level, number>} */
const LEVEL_ORDER = { error: 0, warn: 1, info: 2 };

/** @param {PartId} part */
const plain = (part) => PART_NAMES[part].plain;

/** @param {PartId} part */
const lower = (part) => PART_NAMES[part].plain.toLowerCase();

/**
 * @param {PartId} part
 * @param {'auto'|'on'|'off'} value
 * @returns {Partial<Inputs>}
 */
function override(part, value) {
  const key = overrideKey(part);
  return key ? /** @type {Partial<Inputs>} */ ({ [key]: value }) : {};
}

/**
 * The change that makes a blocked part usable again, or null when no input change of that kind exists
 * (a host or a framework the documentation does not describe).
 * @param {PartId} part
 * @param {Inputs} inputs
 * @param {PartId[]} [alsoKeep]  parts that should not become blocked by region through the move
 * @returns {Fix | null}
 */
function unblock(part, inputs, alsoKeep = []) {
  const target = part === 'access' ? 'gatewayOut' : part;
  const now = availability(target, inputs);
  if (!now.blocked) return null;
  if (now.blocked === 'gaOnly') return { label: 'Allow Preview features', patch: { allowPreview: true } };
  if (now.blocked !== 'region') return null;
  // Prefer a region in the same part of the world where the other parts involved also work.
  const prefix = inputs.region.split('-')[0];
  /** @param {string} region */
  const fits = (region) => [target, ...alsoKeep].every((p) => availability(p, { ...inputs, region }).blocked !== 'region');
  const region =
    REGIONS.find((r) => r.split('-')[0] === prefix && fits(r)) ?? (fits(fallbackRegion(target, inputs)) ? fallbackRegion(target, inputs) : REGIONS.find(fits));
  if (!region) return null;
  const there = availability(target, { ...inputs, region });
  if (there.blocked === 'gaOnly') {
    return { label: `Move to ${region} and allow Preview features`, patch: { region, allowPreview: true } };
  }
  return there.blocked ? null : { label: `Move to ${region}`, patch: { region } };
}

/**
 * @param {Plan} plan
 * @param {Step[]} steps
 * @returns {Check[]}  sorted error, warn, info
 */
export function buildChecks(plan, steps) {
  const { inputs, decisions, screenable, armorOn } = plan;
  const d = decisions;
  const n = plan.destinationCount;
  const host = hostShort(inputs.host);
  const onRuntime = inputs.host === 'runtime';
  const sensitive = inputs.sensitivity === 'personal' || inputs.sensitivity === 'regulated';
  const exposed = sensitive || inputs.untrusted;
  const armorWanted = exposed && screenable.any;
  const aDoor = d.gatewayIn.included || d.gatewayOut.included;
  const stepIds = new Set(steps.map((step) => step.id));

  /** @type {Check[]} */
  const checks = [];
  /**
   * @param {Level} level
   * @param {string} id
   * @param {string} title
   * @param {string} text
   * @param {SourceId[]} sources
   * @param {PartId | undefined} part
   * @param {(Fix | null)[]} [fixes]
   */
  const add = (level, id, title, text, sources, part, fixes = []) => {
    /** @type {Check} */
    const check = { id, level, title, text, sources, fixes: /** @type {Fix[]} */ (fixes.filter(Boolean)) };
    if (part) check.part = part;
    checks.push(check);
  };

  /**
   * The fix that puts a left-out part back: automatic when the tool would include it, otherwise forced on.
   * @param {PartId} part
   * @param {string} label
   * @returns {Fix}
   */
  const include = (part, label) => ({ label, patch: override(part, d[part].auto === 'needed' ? 'auto' : 'on') });

  // ---- Problems ------------------------------------------------------------------------------------------

  for (const a of /** @type {PartId[]} */ (Object.keys(d))) {
    if (!d[a].included) continue;
    for (const req of requirements(a, inputs, screenable)) {
      const b = req.needs;
      if (d[b].included) continue;
      if (d[b].availability.blocked) {
        add(
          'error',
          `dependency-blocked:${a}:${b}`,
          `${plain(a)} needs ${lower(b)}, which is not available here`,
          `${req.text} ${d[b].availability.text}`,
          [...req.sources, ...d[b].availability.sources],
          a,
          [unblock(b, inputs, [a]), { label: `Leave out ${lower(a)}`, patch: override(a, 'off') }],
        );
      } else {
        add('error', `missing-dependency:${a}:${b}`, `${plain(a)} cannot work without ${lower(b)}`, req.text, req.sources, a, [
          { label: `Include ${lower(b)}`, patch: override(b, 'auto') },
          { label: `Leave out ${lower(a)}`, patch: override(a, 'off') },
        ]);
      }
    }
  }

  if (d.armor.included && !screenable.any) {
    add(
      'error',
      'screening-reads-nothing',
      "Screening on a door would read none of this agent's traffic",
      `It covers tool-server calls, some agent-to-agent calls, outside models in one format, and messages to ${PRODUCT.adk} agents on ${PRODUCT.runtime}.`,
      ['arm-egress-mcp', 'arm-egress-llm-openai', 'arm-ingress-non-adk'],
      'armor',
      [{ label: 'Set screening back to automatic', patch: { ov_armor: 'auto' } }],
    );
  }

  if (inputs.callers === 'ge' && inputs.framework === 'adk' && !onRuntime) {
    add(
      'error',
      'ge-needs-runtime',
      `${PRODUCT.ge} takes ${PRODUCT.adk} agents only from ${PRODUCT.runtime}`,
      `From other hosts an agent can be added only as an agent-to-agent (${PRODUCT.a2a}) agent, in Preview, and those calls bypass the doors.`,
      ['ge-adk-must-stay-on-runtime', 'ge-a2a-any-host', 'ge-a2a-no-gateway'],
      undefined,
      [{ label: `Run on ${PRODUCT.runtime}`, patch: { host: 'runtime' } }],
    );
  }

  // ---- Warnings ------------------------------------------------------------------------------------------

  for (const a of /** @type {PartId[]} */ (Object.keys(d))) {
    const decision = d[a];
    // The vault has its own warning, with the cause spelled out (no-vault).
    if (a === 'auth' || a === 'access') continue;
    if (decision.availability.blocked && decision.override === 'auto' && WANTS_NEEDED.includes(decision.rule)) {
      add(
        'warn',
        `wanted-blocked:${a}`,
        `${plain(a)} ${a === 'telemetry' ? 'are' : 'is'} recommended but not available here`,
        decision.availability.text,
        decision.availability.sources,
        a,
        [unblock(a, inputs)],
      );
    }
  }

  for (const a of /** @type {PartId[]} */ (Object.keys(d))) {
    if (d[a].included && d[a].availability.stage === 'limited') {
      add(
        'warn',
        `limited-preview:${a}`,
        `${plain(a)} here ${a === 'telemetry' || a === 'access' ? 'need' : 'needs'} your project on Google's allowlist`,
        `${capitalize(PART_IN_SENTENCE[a])} ${a === 'telemetry' || a === 'access' ? 'are' : 'is'} in ${STAGE_WORDS.limited} on ${host}.`,
        d[a].availability.sources,
        a,
      );
    }
  }

  if (!d.gatewayOut.included && !d.gatewayOut.availability.blocked && n > 0 && exposed) {
    add(
      'warn',
      'open-egress',
      'Nothing limits where the agent calls',
      `${sensitive ? `It sees ${SENSITIVITY_NAMES[inputs.sensitivity]} data` : 'It reads outside content'} and no checkpoint stands between it and ${count(n, 'destination')}.`,
      ['gw-door', 'c-egress-when'],
      'gatewayOut',
      [include('gatewayOut', 'Include the exit door')],
    );
  }

  if (!d.identity.included && !d.identity.availability.blocked && inputs.env === 'production') {
    if (onRuntime) {
      add(
        'warn',
        'shared-account',
        'The agent runs as the shared default account',
        'The default account is shared with every other agent that also uses it. Anything granted to that account is open to all of them.',
        ['rt-id-default-shared-risk', 'iam-shared-service-agent'],
        'identity',
        [{ label: 'Include own identity', patch: { ov_identity: 'auto' } }],
      );
    } else {
      add(
        'warn',
        'no-own-identity',
        'Access cannot be granted to this agent alone',
        'Its own identity lets access be granted to this agent alone, and no other workload shares it.',
        ['id-own-id', 'id-least-access'],
        'identity',
        [{ label: 'Include own identity', patch: { ov_identity: 'auto' } }],
      );
    }
  }

  if (armorWanted && !d.armor.included && !d.armor.availability.blocked) {
    add(
      'warn',
      'no-screening',
      'Messages and tool results are not screened',
      'Nothing looks for leaked data or hidden instructions.',
      ['arm-screens', 'c-screen-when'],
      'armor',
      [{ label: 'Include content screening', patch: { ov_armor: 'auto' } }],
    );
  }

  if (exposed && !screenable.any) {
    add(
      'warn',
      'screening-cannot-help',
      "Screening on a door would not read this agent's traffic",
      `For calls to ${PRODUCT.gemini} models, ${PRODUCT.armor} has a separate direct integration; it lets calls through if screening fails.`,
      ['arm-direct-generatecontent', 'arm-direct-fail-open', 'arm-egress-llm-openai'],
      'armor',
    );
  }

  if (d.armor.included && inputs.model === 'google') {
    add(
      'warn',
      'model-not-screened',
      `Calls to ${PRODUCT.gemini} models are not screened at the exit door`,
      `They need the separate direct integration of ${PRODUCT.armor}, which lets calls through if screening fails.`,
      ['arm-egress-llm-openai', 'arm-direct-generatecontent', 'arm-direct-fail-open'],
      'armor',
    );
  }

  if (d.gatewayIn.included && !armorOn.in) {
    add(
      'warn',
      'front-door-empty',
      'The front door has nothing attached',
      'A front door with no policy lets every request through.',
      ['gw-ingress-open-by-default', 'az-ingress-one-policy'],
      'gatewayIn',
      [{ label: 'Set the front door back to automatic', patch: { ov_gatewayIn: 'auto' } }],
    );
  }

  if (inputs.creds !== 'none' && !d.auth.included) {
    const blocked = d.auth.availability.blocked;
    const text =
      blocked === 'host' || blocked === 'framework'
        ? `The documentation describes the vault only for ${PRODUCT.adk} agents on ${PRODUCT.runtime}.`
        : blocked === 'gaOnly'
          ? 'The vault is in Preview, and you asked for generally available features only.'
          : 'You left the vault out.';
    add('warn', 'no-vault', "Outside keys and sign-ins live in the agent's code", text, ['am-what', 'am-status-preview', 'am-adk-version'], 'auth', [
      blocked ? withOverride(unblock('auth', inputs), 'auth', 'auto') : { label: 'Include the credentials vault', patch: { ov_auth: 'auto' } },
    ]);
  }

  if (d.governance.included) {
    add(
      'warn',
      'action-rule-limits',
      'Action rules can stop the agent from starting',
      `They do not work with streamed model replies. ${PRODUCT.grpc} has to be excluded in the policy, or the agent fails to start. Start in watch-only mode.`,
      ['gov-no-streaming', 'gov-grpc-startup', 'gov-dry-run-first'],
      'governance',
    );
  }

  if (inputs.have.includes('gatewayOut') && plan.network.needed) {
    add(
      'warn',
      'door-needs-rebuild',
      'The existing exit door may have to be recreated',
      'The network link has to be there when the door is created. A door made without one is deleted and made again.',
      ['gwn-recreate-gateway', 'gwn-attachment-immutable'],
      'gatewayOut',
    );
  }

  if (inputs.callers === 'ge' && inputs.framework !== 'adk') {
    add(
      'warn',
      'ge-a2a-only',
      `${PRODUCT.ge} takes this agent only as an ${PRODUCT.a2a} agent`,
      'That agent-to-agent path is in Preview and its calls bypass the doors.',
      ['ge-adk-purpose', 'ge-a2a-any-host', 'ge-a2a-preview', 'ge-a2a-no-gateway'],
      undefined,
    );
  }

  // ---- Notes ---------------------------------------------------------------------------------------------

  if (plan.watchOnly) {
    add(
      'info',
      'watch-only-first',
      'The exit door starts in watch-only mode',
      `The agent's own calls to Google fail if they are not allowed first. Watch, read the logs, then enforce.${d.armor.included ? ' Screening blocks from the start unless you set it otherwise.' : ''}`,
      d.armor.included ? ['gw-498-on-bind', 'dry-recommended-first', 'dry-discover-endpoints', 'arm-default-block'] : ['gw-498-on-bind', 'dry-recommended-first', 'dry-discover-endpoints'],
      'gatewayOut',
    );
  }

  if (aDoor && onRuntime) {
    add(
      'info',
      'shared-doors',
      'All agents in this project and region share the same doors',
      `Every ${PRODUCT.runtime} agent in one project and region uses the same exit door and the same front door.`,
      ['gw-one-gateway-per-project-region'],
      d.gatewayOut.included ? 'gatewayOut' : 'gatewayIn',
    );
  }

  if (d.identity.included) {
    add(
      'info',
      'baseline-roles',
      'Grant the baseline roles to all agents in the project, once',
      'A recreated agent gets a new identity; grants made to the old one are left behind.',
      ['gw-agent-roles', 'id-redeploy-new-principal', 'id-principalset'],
      'identity',
    );
  } else {
    add(
      'info',
      'no-identity-later',
      'To add a door or action rules later, create the agent again',
      'Adding a door to an existing agent does not change its identity type.',
      ['gw-identity-not-retro', 'id-no-retrofit'],
      'identity',
      [d.identity.availability.blocked ? unblockAndInclude('identity') : { label: 'Include own identity', patch: { ov_identity: d.identity.auto === 'needed' ? 'auto' : 'on' } }],
    );
  }

  if (d.identity.included && !aDoor && onRuntime) {
    add(
      'info',
      'door-later',
      'A door can be added later, at a cost',
      `Only through the ${PRODUCT.rest}, and it archives every earlier revision of the agent.`,
      ['gw-binding-rest-only', 'gw-binding-archives-revisions'],
      'gatewayOut',
    );
  }

  if (d.access.included) {
    add(
      'info',
      'org-constraint',
      'An organisation policy may block access rules',
      'A constraint that stops rule bindings is on by default in new organisations. Switch it off first.',
      ['uap-org-constraint', 'uap-org-constraint-default'],
      'access',
    );
  }

  if (d.registry.included && n > 0) {
    add(
      'info',
      'destinations-to-list',
      `${capitalize(count(n, 'destination'))} to list`,
      'Outside services are always listed by hand. Default quota is 100 of each kind per project.',
      ['reg-endpoints-manual', 'reg-quota-100'],
      'registry',
    );
  }

  for (const a of /** @type {PartId[]} */ (Object.keys(d))) {
    if (d[a].included && d[a].availability.stage === 'preview') {
      const plural = a === 'governance' || a === 'access' || a === 'telemetry';
      add(
        'info',
        `preview-in-plan:${a}`,
        `${plain(a)} ${plural ? 'are' : 'is'} a Preview feature`,
        `${capitalize(PART_IN_SENTENCE[a])} ${plural ? 'are' : 'is'} in Preview ${d[a].availability.text.startsWith('Preview in') ? `in ${inputs.region}` : `on ${host}`}.${a === 'governance' ? ' Preview features come as-is and might have limited support.' : ''}`,
        a === 'governance' ? [...new Set([...d[a].availability.sources, 'gov-preview'])] : d[a].availability.sources,
        a,
        [{ label: 'Use generally available features only', patch: { allowPreview: false } }],
      );
    }
  }

  if (inputs.actions === 'write' && !d.governance.included) {
    const blocked = d.governance.availability.blocked;
    const text =
      blocked === 'gaOnly'
        ? 'Action rules are in Preview, and you asked for generally available features only.'
        : blocked === 'region'
          ? `Action rules are not offered in ${inputs.region}.`
          : blocked === 'host'
            ? `The documentation does not describe action rules on ${host}.`
            : 'Action rules are optional: Preview, with network set-up.';
    add('info', 'no-action-rules', "Nothing checks the agent's actions against your rules", text, ['gov-every-action', 'c-rules-when'], 'governance', [
      blocked ? unblockAndInclude('governance') : { label: 'Include action rules', patch: { ov_governance: 'on' } },
    ]);
  }

  if (d.armor.included) {
    add(
      'info',
      'screening-limits',
      'Screening has blind spots',
      'It skips file uploads, streamed tool calls and messages over its size limit.',
      ['arm-no-documents', 'arm-egress-mcp-streaming', 'arm-over-limit-skips'],
      'armor',
    );
  }

  if (aDoor && onRuntime) {
    add(
      'info',
      'loses-threat-detection',
      `Behind a door the agent loses one ${PRODUCT.scc} detector`,
      `The threat detection that ${PRODUCT.scc} runs for agents does not work for an agent behind a door.`,
      ['gw-no-threat-detection'],
      d.gatewayOut.included ? 'gatewayOut' : 'gatewayIn',
    );
  }

  if (d.telemetry.included && !(inputs.framework === 'adk' && onRuntime) && stepIds.has('telemetry')) {
    const oneSetting = (inputs.framework === 'langchain' || inputs.framework === 'langgraph') && onRuntime;
    add(
      'info',
      'telemetry-setup',
      'This agent must be set up to send its records',
      oneSetting ? "One setting in the agent's code turns records on." : `The agent's code sends its own records, using ${PRODUCT.otel}.`,
      oneSetting ? ['obs-needs-setup', inputs.framework === 'langchain' ? 'obs-langchain-flag' : 'obs-langgraph-flag'] : ['obs-needs-setup', 'obs-custom-otel'],
      'telemetry',
    );
  }

  if (inputs.creds === 'user' && d.auth.included) {
    add(
      'info',
      'user-sign-in-needs-ui',
      'Acting as the user needs a sign-in screen',
      'Your front-end shows the consent prompt and handles the return.',
      ['am-3lo-frontend', 'am-3lo-consent'],
      'auth',
    );
  }

  if (d.auth.included && inputs.mcpServers > 0) {
    add(
      'info',
      'vault-region',
      'Keep the vault entry and the listed tool server in one region',
      "`global` does not work for the vault. Google's own tool servers are listed only in `global`.",
      ['am-same-region', 'am-no-global', 'reg-google-mcp-global'],
      'auth',
    );
  }

  if (inputs.model === 'external') {
    add('info', 'outside-model', 'An outside AI model is one more destination', 'List it and allow it like any outside service.', ['gw-llm-access', 'apigee-when'], 'gatewayOut');
  }

  if (inputs.callers === 'ge') {
    add(
      'info',
      'ge-region',
      `The region must match the ${PRODUCT.ge} app`,
      'A `us` app takes agents from `us-` regions, an `eu` app from `europe-` regions.',
      ['ge-location-match'],
      undefined,
    );
    if (sensitive) {
      add(
        'info',
        'ge-screening',
        `Screening set in ${PRODUCT.ge} does not cover this agent`,
        `${PRODUCT.armor} settings made for ${PRODUCT.ge} do not protect a custom agent registered there.`,
        ['ge-model-armor-not-auto'],
        'armor',
      );
    }
  }

  if (inputs.vpcsc) {
    add(
      'info',
      'perimeter',
      'Put the project in the perimeter before creating the agent',
      `An agent created earlier keeps public internet access.${d.gatewayOut.included ? ' The exit door needs a network link that carries all traffic.' : ''}`,
      [
        'vpcsc-runtime-before-deploy',
        ...(d.gatewayOut.included ? /** @type {SourceId[]} */ (['gwn-vpcsc-all-traffic']) : []),
        ...(d.governance.included ? /** @type {SourceId[]} */ (['gov-vpcsc-preview']) : []),
      ],
      undefined,
    );
  }

  if (inputs.cmek) {
    add(
      'info',
      'own-keys',
      'The encryption key is chosen at creation and cannot be changed',
      `On ${PRODUCT.runtime}, the encryption key is chosen at creation and cannot be changed; single-region endpoints only. Other hosts' key settings are not in this guide.`,
      ['rt-cmek-at-create', 'rt-cmek-immutable', 'cmek-no-multiregion-runtime'],
      undefined,
    );
  }

  if (inputs.hipaa) {
    add(
      'info',
      'hipaa-coverage',
      `${PRODUCT.hipaa} is stated for ${PRODUCT.runtime}, not for the control services`,
      `The documentation makes no ${PRODUCT.hipaa} statement for the doors, identity, approved list, screening or action rules.`,
      ['rt-security-table', 'c-hipaa-silent'],
      undefined,
    );
  }

  if (inputs.sensitivity === 'regulated' && d.governance.included) {
    add('info', 'residency', 'Action rules are judged outside your region', 'Evaluation runs in the US or EU multi-region.', ['gov-ml-processing'], 'governance');
  }

  if (inputs.privateDest && d.gatewayOut.included && onRuntime) {
    add(
      'info',
      'private-interface-conflict',
      "Use the exit door's network link, not the agent's own",
      'An agent can send outbound traffic through only one of them.',
      ['net-psc-gateway-conflict'],
      'gatewayOut',
    );
  }

  return checks.map((check, i) => ({ check, i })).sort((a, b) => LEVEL_ORDER[a.check.level] - LEVEL_ORDER[b.check.level] || a.i - b.i).map(({ check }) => check);

  /**
   * Adds the part's own override to a fix, when the user had set it to something else.
   * @param {Fix | null} fix
   * @param {PartId} part
   * @param {'auto'|'on'} value
   * @returns {Fix | null}
   */
  function withOverride(fix, part, value) {
    if (!fix || d[part].override === value) return fix;
    return { label: fix.label, patch: { ...fix.patch, ...override(part, value) } };
  }

  /**
   * For a blocked part that no rule includes by itself: make it usable and force it in, in one step.
   * @param {PartId} part
   * @returns {Fix | null}
   */
  function unblockAndInclude(part) {
    const fix = unblock(part, inputs);
    if (!fix) return null;
    return { label: `${fix.label.replace(' and allow', ', allow')} and include ${lower(part)}`, patch: { ...fix.patch, ...override(part, 'on') } };
  }
}
