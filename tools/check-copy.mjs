#!/usr/bin/env node
// @ts-check
/**
 * The copy rules of SPEC-v3, checked over every exported word table, 10 pillars, 24 components,
 * resilience profiles, reasons, checks, hops, covers and steps across a sweep of inputs.
 *
 *   node tools/check-copy.mjs     prints each problem; exit code 1 when there is one
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CONVENTIONS } from '../js/conventions.js';
import { DEFAULT_INPUTS, FIELDS, GROUPS, OVERRIDE_PILLARS, PART_IDS, PILLAR_IDS, REGIONS } from '../js/fields.js';
import * as names from '../js/names.js';
import { evaluate } from '../js/model.js';

/** @typedef {import('../js/types.js').Inputs} Inputs */

export const MAX_SENTENCE_WORDS = 25;

/** Well-known industry acronyms that need no inline expansion in titles or cards. */
const KNOWN = new Set([
  'ADK', 'AG2', 'AI', 'API', 'APIs', 'GKE', 'HIPAA', 'REST', 'US', 'EU', 'ID', 'OK',
  'GCP', 'GA', 'SA', 'DDoS', 'WAF', 'AWS', 'OIDC', 'SAML', 'JSON', 'PII', 'DLP', 'URL', 'IAM', 'VPC', 'SQL',
  'RPM', 'CA', 'CLI', 'SDK', 'CI', 'CD', 'SOC', 'ISO', 'UAP', 'PSC', 'HTTPS', 'GET',
  'UK', 'UI', 'GPU', 'HTTP', 'BYO', 'RAGAS',
]);

/** Acronyms that must appear beside their plain-English expansion in full cards/descriptions. @type {Record<string, RegExp>} */
const EXPANSIONS = {
  MCP: /tool server|tool-server|Model Context Protocol/i,
  A2A: /agent-to-agent|Agent2Agent/i,
  SLA: /Service Level Agreement/i,
  SLAs: /Service Level Agreement/i,
  RPO: /Recovery Point Objective/i,
  RTO: /Recovery Time Objective/i,
  HA: /High Availability/i,
  DR: /Disaster Recovery/i,
  ALB: /Application Load Balancer/i,
  SWP: /Secure Web Proxy/i,
  WIF: /Workload Identity Federation/i,
  OTLP: /OpenTelemetry Protocol/i,
  OTEL: /OpenTelemetry/i,
  NEG: /Network Endpoint Group/i,
  NEGs: /Network Endpoint Group/i,
  NAT: /Network Address Translation/i,
  NGFW: /Next Generation Firewall/i,
  CMEK: /Customer-Managed (?:Encryption )?Key/i,
  KMS: /Key Management Service/i,
  EKM: /External Key Manager/i,
  HSM: /Hardware Security Module/i,
  HCV: /HashiCorp Vault/i,
  IDP: /Identity Provider/i,
  SSO: /Single Sign-On/i,
  HEC: /HTTP Event Collector/i,
  APM: /Application Performance Monitoring/i,
  MAAS: /Model as a Service/i,
  PT: /Provisioned Throughput/i,
  SECOPS: /Security Operations/i,
  CSI: /Container Storage Interface/i,
  KMIP: /Key Management Interoperability Protocol/i,
  RAG: /Retrieval-Augmented Generation/i,
  TTL: /Time-to-Live/i,
  LLM: /Large Language Model/i,
  HITL: /Human-in-the-Loop/i,
  RBAC: /Role-Based Access Control/i,
  OBO: /On-Behalf-Of/i,
  RLS: /Row-Level Security/i,
  P4SA: /service (?:agent|account)/i,
  SIEM: /Security Information and Event Management/i,
  SDP: /Sensitive Data Protection/i,
  IaC: /Infrastructure as Code/i,
  WORM: /Write-Once-Read-Many/i,
  OCI: /Open Container Initiative/i,
  BFF: /Backend for Frontend/i,
  QPM: /queries per minute|calls per minute/i,
  OOTB: /out of the box|out-of-the-box/i,
  BYOC: /Bring Your Own Container|custom-container/i,
  SPIFFE: /Secure Production Identity Framework for Everyone/i,
  IAP: /Identity-Aware Proxy/i,
  ACL: /Access Control List|access control|per-user/i,
  ACLs: /Access Control List|access control|per-user/i,
  AXT: /Access Transparency/i,
  KNN: /k-nearest neighbor|exact nearest neighbor/i,
  ANN: /approximate nearest neighbor/i,
  BAA: /Business Associate Agreement/i,
  PHI: /Protected Health Information/i,
  SSE: /Server-Sent Events/i,
};

const POLICY_JARGON =
  /\b(?:GoogleIDToken|GoogleAccessToken|TargetEndpoint|payloadOperationGroup|AuthzExtension|AuthzPolicy|ParsePayload|REQUEST_AUTHZ|CONTENT_AUTHZ|SpikeArrest|Comprehensive\s+environment|ext_proc|SanitizeUserPrompt|SanitizeModelResponse|LLMTokenQuota|PromptTokenLimit|SemanticCache(?:Lookup|Populate)?|VerifyAPIKey|OAuthV2|AssignMessage|ExtractVariables|AGENT_TO_ANYWHERE)\b|serviceAccount=|mcp\.apigee\.internal|tools\/list/i;

/** @param {string} text */
export function sentences(text) {
  return text
    .split(/(?<=[.?!])\s+(?=[A-Z"'`(])/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

/** @param {string} text */
export function wordCount(text) {
  return text.split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token)).length;
}

/**
 * @typedef {Object} Card
 * @property {string} where
 * @property {string} [title]
 * @property {number} [titleMax]
 * @property {string[]} texts
 * @property {boolean} [noMust]
 * @property {boolean} [anyLength]
 * @property {boolean} [definesTerms]
 * @property {boolean} [jargonOnly]
 */

/**
 * Strips parenthesized clauses linearly while keeping text (including backtick tokens) outside parentheses.
 * @param {string} str
 * @returns {string}
 */
export function stripParens(str) {
  let out = '';
  let depth = 0;
  for (const ch of str) {
    if (ch === '(') depth++;
    else if (ch === ')' && depth > 0) depth--;
    else if (depth === 0) out += ch;
  }
  return out;
}

/** @param {number} seed */
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** @param {number} n @returns {Inputs[]} */
function sweepInputs(n) {
  const rnd = seeded(8128);
  /** @template T @param {readonly T[]} list @returns {T} */
  const pick = (list) => /** @type {T} */ (list[Math.floor(rnd() * list.length)]);
  const ov = () => pick(/** @type {const} */ (['auto', 'auto', 'opt1', 'opt2', 'opt3', 'defer']));
  const small = () => pick([0, 1, 2, 7]);
  /** @type {Inputs[]} */
  const out = [{ ...DEFAULT_INPUTS }];
  for (let i = 0; i < n; i++) {
    out.push({
      ...DEFAULT_INPUTS,
      criticality: pick(/** @type {const} */ (['tier3', 'tier2', 'tier1'])),
      multiRegion: pick(/** @type {const} */ (['auto', 'single', 'multi'])),
      callers: pick(/** @type {const} */ (['app', 'ge', 'agents', 'jobs'])),
      framework: pick(/** @type {const} */ (['adk', 'langgraph', 'langchain', 'crewai', 'llamaindex', 'ag2', 'custom'])),
      host: pick(/** @type {const} */ (['runtime', 'runtime', 'cloudrun', 'gke', 'other'])),
      region: pick(REGIONS),
      modelMode: pick(/** @type {const} */ (['gemini-payg', 'gemini-pt', 'gemini-global', 'model-garden-3p', 'external-llm'])),
      memoryMode: pick(/** @type {const} */ (['stateless', 'sessions', 'memory-bank', 'external-dr'])),
      ragMode: pick(/** @type {const} */ (['none', 'vertex-ai-search', 'rag-engine', 'google-search', 'byo-vector', 'byo-vector-external'])),
      evalMode: pick(/** @type {const} */ (['manual', 'offline', 'online-offline'])),
      mcpServers: small(),
      otherAgents: small(),
      apis: small(),
      toolAccess: pick(/** @type {const} */ (['direct', 'apigee-proxy', 'apigee-checks'])),
      googleData: rnd() < 0.5,
      sandbox: rnd() < 0.35,
      privateDest: rnd() < 0.3,
      creds: pick(/** @type {const} */ (['none', 'own', 'user'])),
      actions: pick(/** @type {const} */ (['read', 'write'])),
      sensitivity: pick(/** @type {const} */ (['public', 'internal', 'personal', 'regulated'])),
      untrusted: rnd() < 0.4,
      vpcsc: rnd() < 0.3,
      encryption: pick(/** @type {const} */ (['google-managed', 'cmek', 'ekm'])),
      hipaa: rnd() < 0.3,
      dataResidency: rnd() < 0.3,
      authzModel: pick(/** @type {const} */ (['agent-rbac', 'user-obo', 'hitl-policy'])),
      enableGovernance: rnd() < 0.25,
      allowPreview: rnd() < 0.7,
      secretsStack: pick(/** @type {const} */ (['gcp-native', 'hashicorp-vault'])),
      idpStack: pick(/** @type {const} */ (['gcp-iam', 'byo-idp'])),
      siemStack: pick(/** @type {const} */ (['cloud-native', 'byo-siem'])),
      evalStack: pick(/** @type {const} */ (['gcp-native', 'byo-oss-eval', 'hybrid-eval'])),
      ov_identity: ov(),
      ov_secrets: ov(),
      ov_gateway: ov(),
      ov_guardrails: ov(),
      ov_memory: ov(),
      ov_tools: ov(),
      ov_eval: ov(),
      have: /** @type {const} */ (['gatewayIn', 'gatewayOut', 'armor', 'governance']).filter(() => rnd() < 0.2),
    });
  }
  return out;
}

/**
 * Loads a module of another piece if it is ready.
 * @param {string} file
 * @returns {Promise<Record<string, any> | null>}
 */
async function optional(file) {
  try {
    return await import(new URL(`../js/${file}`, import.meta.url).href);
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ERR_MODULE_NOT_FOUND') return null;
    throw error;
  }
}

/** @returns {Promise<Card[]>} */
export async function collectCards() {
  /** @type {Map<string, Card>} */
  const cards = new Map();
  /** @param {Card} card */
  const add = (card) => {
    const key = `${card.where}|${card.title ?? ''}|${card.texts.join('|')}`;
    if (!cards.has(key)) cards.set(key, card);
  };

  for (const part of PART_IDS) {
    const name = names.PART_NAMES[part];
    add({ where: `PART_NAMES.${part}`, title: name.plain, titleMax: 6, texts: [name.line], noMust: true });
    add({ where: `PART_NAMES.${part}.product`, title: name.product, titleMax: 6, texts: [], definesTerms: true });
  }
  for (const pillar of PILLAR_IDS) {
    const name = names.PILLAR_NAMES[pillar];
    add({ where: `PILLAR_NAMES.${pillar}`, title: name.title, titleMax: 6, texts: [name.line], noMust: true });
  }
  for (const id of names.COMPONENT_IDS) {
    const info = names.COMPONENT_INFO[id];
    add({ where: `COMPONENT_INFO.${id}`, title: info.title, titleMax: 8, texts: [info.role, info.summary], noMust: true });
  }
  for (const table of [
    'FRAMEWORK_NAMES', 'CALLER_NAMES', 'SENSITIVITY_NAMES', 'ACTION_NAMES', 'MODEL_MODE_NAMES', 'MEMORY_MODE_NAMES', 'RAG_MODE_NAMES',
    'EVAL_MODE_NAMES', 'EVAL_STACK_NAMES', 'ENCRYPTION_NAMES', 'SECRETS_STACK_NAMES', 'IDP_STACK_NAMES', 'SIEM_STACK_NAMES',
    'CREDS_NAMES', 'AUTHZ_MODEL_NAMES', 'TOOL_ACCESS_NAMES', 'CRITICALITY_NAMES', 'MULTI_REGION_NAMES', 'PILLAR_OVERRIDE_NAMES', 'STATUS_WORDS', 'BASIS_WORDS', 'STAGE_WORDS', 'MARK_WORDS',
  ]) {
    for (const [key, value] of Object.entries(/** @type {Record<string, string>} */ (/** @type {any} */ (names)[table]))) {
      add({ where: `${table}.${key}`, title: value, titleMax: 10, texts: [], definesTerms: true });
    }
  }
  for (const host of /** @type {const} */ (['runtime', 'cloudrun', 'gke', 'other'])) add({ where: `hostLabel(${host})`, title: names.hostLabel(host), titleMax: 8, texts: [], definesTerms: true });
  for (const field of FIELDS) {
    add({ where: `FIELDS.${field.key}`, title: field.label, titleMax: 6, texts: [field.help], noMust: true });
    for (const choice of field.choices ?? []) add({ where: `FIELDS.${field.key}.${choice.value}`, title: choice.label, titleMax: 10, texts: [], definesTerms: true });
  }
  for (const group of GROUPS) add({ where: `GROUPS.${group.id}`, title: group.label, titleMax: 8, texts: [], definesTerms: true });
  for (const [id, source] of Object.entries(CONVENTIONS)) add({ where: `CONVENTIONS.${id}`, texts: [source.note], definesTerms: true });

  for (const inputs of sweepInputs(1200)) {
    const { plan, pillars, resilience, steps, checks } = evaluate(inputs);
    for (const id of PILLAR_IDS) {
      const rec = pillars[id];
      add({
        where: `pillar ${id} ${rec.selectedOption.id}`,
        title: rec.title,
        titleMax: 6,
        texts: [rec.selectedOption.summary, rec.guide.provides, rec.guide.whenToUse, rec.guide.whenNotToUse, ...(rec.deferTrigger ? [rec.deferTrigger] : [])],
        noMust: true,
      });
      for (const opt of rec.options) {
        add({
          where: `option ${id}.${opt.id}`,
          title: opt.shortName,
          titleMax: 6,
          texts: [opt.summary, ...opt.pros, ...opt.cons, ...(opt.unavailableReason ? [opt.unavailableReason] : [])],
          noMust: true,
        });
      }
    }
    add({
      where: `resilience ${resilience.criticality}`,
      texts: [resilience.blueprintNote, resilience.verifiedSla, resilience.drGapNote],
      noMust: true,
    });
    for (const part of PART_IDS) {
      const d = plan.decisions[part];
      add({
        where: `decision ${part} ${d.rule}`,
        texts: [d.why, d.availability.text],
        noMust: d.basis === 'recommended' || d.basis === 'convention',
      });
      if (d.availability.stage === 'unstated' && /generally available/i.test(d.availability.text)) {
        add({ where: `decision ${part} UNSTATED-AS-GA`, texts: [d.availability.text] });
      }
    }
    for (const hop of plan.flow) add({ where: `hop ${hop.id}`, title: hop.title, titleMax: 6, texts: [hop.text], noMust: true });
    for (const row of plan.destinations) {
      add({ where: `row ${row.kind}`, title: row.label, titleMax: 8, texts: [], definesTerms: true });
      for (const [name, cover] of Object.entries(row.covers)) add({ where: `cover ${row.kind}.${name}`, texts: [cover.text], noMust: true });
    }
    for (const check of checks) {
      add({ where: `check ${check.id}`, title: check.title, titleMax: 14, texts: [check.text] });
      for (const fix of check.fixes) add({ where: `fix of ${check.id}`, title: fix.label, titleMax: 10, texts: [] });
    }
    for (const step of steps) add({ where: `step ${step.id}`, title: step.title, titleMax: 12, texts: [step.why] });
  }

  const glossary = await optional('glossary.js');
  for (const term of glossary?.TERMS ?? []) {
    add({ where: `TERMS.${term.id}`, title: term.term, titleMax: 8, texts: [term.plain], definesTerms: true });
    if (term.more) add({ where: `TERMS.${term.id}.more`, texts: [term.more], anyLength: true, definesTerms: true });
  }
  const examples = await optional('examples.js');
  for (const example of examples?.EXAMPLES ?? []) {
    add({ where: `EXAMPLES.${example.id}`, title: example.name, titleMax: 6, texts: [example.about], definesTerms: true });
  }
  const exportMod = await optional('export.js');
  if (exportMod?.buildExports) {
    const briefConfigs = [
      DEFAULT_INPUTS,
      { ...DEFAULT_INPUTS, toolAccess: /** @type {const} */ ('apigee-proxy'), apis: 1, mcpServers: 2, authzModel: /** @type {const} */ ('user-obo'), creds: /** @type {const} */ ('user') },
      { ...DEFAULT_INPUTS, toolAccess: /** @type {const} */ ('apigee-checks'), mcpServers: 2, apis: 1 },
      { ...DEFAULT_INPUTS, host: /** @type {const} */ ('cloudrun'), sensitivity: /** @type {const} */ ('personal') },
      { ...DEFAULT_INPUTS, region: 'me-west1', sensitivity: /** @type {const} */ ('personal'), toolAccess: /** @type {const} */ ('apigee-proxy'), apis: 1 },
      ...sweepInputs(30),
    ];
    for (const cfg of briefConfigs) {
      const ev = evaluate(cfg);
      const rawBrief = exportMod.buildExports(ev, { skipDone: false, url: 'https://example.invalid/#check' }).find((e) => e.id === 'brief')?.code ?? '';
      const prose = (rawBrief.split(/\n##+ References/)[0] ?? rawBrief)
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/\[[^\]]+\]\([^)]+\)/g, ' ');
      for (const line of prose.split('\n')) {
        const trimmed = line.trim();
        if (trimmed) add({ where: 'brief prose', texts: [trimmed], jargonOnly: true });
      }
    }
  }
  const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..');
  const inspectorSrc = readFileSync(join(rootDir, 'js', 'inspector.js'), 'utf8');
  for (const match of inspectorSrc.matchAll(/(['"`])((?:\\.|(?!\1)[\s\S])*?)\1/g)) {
    const lit = match[2] ?? '';
    if (/\s/.test(lit)) add({ where: 'inspector.js prose', texts: [lit], jargonOnly: true });
  }
  return [...cards.values()];
}

/**
 * @param {Card} card
 * @returns {string[]} problems
 */
export function checkCard(card) {
  /** @type {string[]} */
  const problems = [];
  const all = [card.title ?? '', ...card.texts].join(' ');
  if (!card.jargonOnly) {
    if (card.title !== undefined && card.titleMax && wordCount(card.title) > card.titleMax) {
      problems.push(`${card.where}: title has ${wordCount(card.title)} words (at most ${card.titleMax}): "${card.title}"`);
    }
    if (!card.anyLength) {
      for (const text of card.texts) {
        for (const sentence of sentences(text)) {
          const n = wordCount(sentence);
          if (n > MAX_SENTENCE_WORDS) problems.push(`${card.where}: sentence has ${n} words (at most ${MAX_SENTENCE_WORDS}): "${sentence}"`);
        }
      }
    }
    if (/gemini platform/i.test(all)) problems.push(`${card.where}: says "Gemini platform": "${all}"`);
    if (card.noMust && /\b(must|requires)\b/i.test(all)) problems.push(`${card.where}: "must" or "requires" without a required basis: "${all}"`);
    if (card.where.endsWith('UNSTATED-AS-GA')) problems.push(`${card.where}: no launch stage is stated, yet the text says generally available: "${all}"`);
    if (/\bundefined\b|\bNaN\b|\[object /.test(all)) problems.push(`${card.where}: a value leaked into the text: "${all}"`);
    if (/[\u2013\u2014]/.test(all)) problems.push(`${card.where}: em-dash or en-dash in "${all}"`);
    if (!card.definesTerms) {
      for (const match of all.matchAll(/\b[A-Z][A-Z0-9]{1,5}s?\b/g)) {
        const acronym = match[0];
        if (KNOWN.has(acronym)) continue;
        const expansion = EXPANSIONS[acronym] ?? EXPANSIONS[acronym.toUpperCase()];
        if (!expansion) problems.push(`${card.where}: acronym ${acronym} is not in the list of known names: "${all}"`);
        else if (!expansion.test(all)) problems.push(`${card.where}: acronym ${acronym} without its plain words in the same card: "${all}"`);
      }
    }
  }
  const plainTargets = [...(card.where.startsWith('TERMS.') ? [] : [card.title ?? '']), ...card.texts];
  for (const segment of plainTargets) {
    const outsideParens = stripParens(segment);
    const jargonMatch = outsideParens.match(POLICY_JARGON);
    if (jargonMatch) {
      problems.push(`${card.where}: unparenthesized policy/XML jargon "${jargonMatch[0]}" must appear in plain English first (token in parentheses): "${segment}"`);
    }
  }
  return problems;
}

/** @returns {Promise<{ problems: string[], strings: number }>} */
export async function checkCopy() {
  const cards = await collectCards();
  const problems = [...new Set(cards.flatMap(checkCard))];
  return { problems, strings: cards.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { problems, strings } = await checkCopy();
  for (const problem of problems) console.error(problem);
  console.log(`${strings} cards checked, ${problems.length} problem(s).`);
  process.exit(problems.length ? 1 : 0);
}
