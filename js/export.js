// @ts-check
/**
 * "Get the commands" (SPEC section 11): one bash script, the deploy snippet, a checklist.
 * Pure. Commands arrive from steps.js with their placeholders already substituted; this module
 * only lays them out. It adds no product statement of its own.
 *
 * @typedef {import('./types.js').Evaluation} Evaluation
 * @typedef {import('./types.js').Export} Export
 * @typedef {import('./types.js').Step} Step
 * @typedef {import('./types.js').Command} Command
 * @typedef {import('./types.js').Check} Check
 */
import { APP_NAME, FRAMEWORK_NAMES, PART_NAMES, STATUS_WORDS, hostShort } from './names.js';
import { PART_IDS } from './fields.js';
import { CHECKED_ON, sourceFor } from './sources.js';
import { sentenceText } from './summary.js';

const CHECKED_LINE = `Checked against Google Cloud documentation on ${CHECKED_ON}.`;
const READ_LINE = 'Read every line before you run it. Replace every <PLACEHOLDER>.';
const RULE = `# ${'-'.repeat(70)}`;

/** The word that closes every here-document in the script. */
export const HEREDOC_END = 'EOF';

/**
 * The <PLACEHOLDER> names in a text, in order of first appearance.
 * @param {string} text
 * @returns {string[]}
 */
export function placeholdersIn(text) {
  /** @type {string[]} */
  const found = [];
  for (const match of text.matchAll(/<([A-Z][A-Z0-9_]*)>/g)) {
    const name = match[1];
    if (name && !found.includes(name)) found.push(name);
  }
  return found;
}

/** @param {string} text @param {string} [prefix] */
function commented(text, prefix = '# ') {
  return text
    .split('\n')
    .map((line) => (line.length > 0 ? `${prefix}${line}` : prefix.trimEnd()))
    .join('\n');
}

/** @param {string} value */
const shellQuoted = (value) => `"${value.replace(/[^A-Za-z0-9._-]/g, '')}"`;

/** @param {Check} check */
function warningLine(check) {
  const title = check.title.replace(/[.:]$/, '');
  return `# WARNING: ${title}. ${check.text}`.replace(/\s*\n\s*/g, ' ');
}

/** @param {Evaluation} evaluation */
function warnings(evaluation) {
  return evaluation.checks.filter((check) => check.level === 'error' || check.level === 'warn');
}

/**
 * One command as script text.
 * @param {Command} command
 * @param {Step} step
 * @returns {string}
 */
function scriptCommand(command, step) {
  switch (command.tool) {
    case 'gcloud':
    case 'rest':
      return command.code;
    case 'file':
      return `cat > ${command.file} <<${HEREDOC_END}\n${command.code}\n${HEREDOC_END}`;
    case 'python':
      return step.id === 'deploy'
        ? '# This part is Python. Copy it from the "Deploy snippet" tab and run it there.'
        : `# This part is Python, in the agent's own code:\n${commented(command.code, '#   ')}`;
    case 'none':
      return `${commented(command.code)}\n# See: ${command.url}`;
  }
}

/**
 * @param {Step} step
 * @param {number} index   zero-based position among the steps printed
 * @param {number} total
 * @returns {string}
 */
function scriptStep(step, index, total) {
  const lines = [RULE, `# Step ${index + 1} of ${total}: ${step.title}${step.done ? ' (already set up)' : ''}`, `# Why: ${step.why}`];
  if (step.fixedAtCreate) lines.push('# Fixed once created: check this step before you run it.');
  let lastUrl = '';
  for (const command of step.commands) {
    lines.push('');
    if (command.tool !== 'none' && command.url !== lastUrl) {
      lines.push(`# Source: ${command.url}`);
      lastUrl = command.url;
    }
    lines.push(scriptCommand(command, step));
  }
  return lines.join('\n');
}

/**
 * @param {Evaluation} evaluation
 * @param {{ skipDone: boolean, url: string }} options
 * @returns {string}
 */
function buildScript(evaluation, options) {
  const { inputs, steps } = evaluation;
  const printed = options.skipDone ? steps.filter((step) => !step.done) : steps;
  const left = options.skipDone ? steps.filter((step) => step.done) : [];
  const body = [
    `PROJECT=${shellQuoted(inputs.project)}`,
    `REGION=${shellQuoted(inputs.region)}`,
    `AGENT=${shellQuoted(inputs.agent)}`,
    '',
    ...printed.map((step, index) => `${scriptStep(step, index, printed.length)}\n`),
  ].join('\n');

  const placeholders = placeholdersIn(body);
  const head = ['#!/usr/bin/env bash', `# ${APP_NAME}: setup script`, `# ${CHECKED_LINE}`, `# Plan: ${options.url}`, `# ${READ_LINE}`, '#'];
  if (inputs.host !== 'runtime') {
    head.push(`# This tool gives full commands for Agent Runtime only. For ${hostShort(inputs.host)}, most steps below are links.`, '#');
  }
  if (placeholders.length > 0) {
    head.push('# Placeholders to replace:', ...placeholders.map((name) => `#   <${name}>`));
  } else {
    head.push('# Placeholders to replace: none.');
  }
  if (left.length > 0) {
    head.push('#', '# Left out, already set up:', ...left.map((step) => `#   ${step.title}`));
  }
  const notes = warnings(evaluation).map(warningLine);
  if (notes.length > 0) head.push('#', ...notes);
  return `${head.join('\n')}\n\n${body}`;
}

/**
 * The documentation pages a command is built from, in order, without repeats.
 * @param {Command} command
 * @returns {string[]}
 */
function pagesOf(command) {
  const pages = [command.url];
  for (const id of command.sources) {
    const source = sourceFor(id);
    if (source.kind === 'doc' && !pages.includes(source.url)) pages.push(source.url);
  }
  return pages;
}

/**
 * @param {Evaluation} evaluation
 * @param {{ skipDone: boolean, url: string }} options
 * @returns {{ code: string, language: 'python'|'bash' }}
 */
function buildDeploy(evaluation, options) {
  const { inputs, steps } = evaluation;
  const deploy = steps.find((step) => step.id === 'deploy');
  const telemetry = steps.find((step) => step.id === 'telemetry');
  const runtime = inputs.host === 'runtime';
  const lines = [
    `# ${APP_NAME}: deploy snippet`,
    `# ${FRAMEWORK_NAMES[inputs.framework]} on ${hostShort(inputs.host)}`,
    `# ${CHECKED_LINE}`,
    `# Plan: ${options.url}`,
    '# Read every line before you run it. Replace every <PLACEHOLDER>.',
  ];
  if (!deploy) return { code: lines.join('\n'), language: runtime ? 'python' : 'bash' };
  lines.push(`# ${deploy.title}. ${deploy.why}`);
  const pieces = [...(telemetry?.commands ?? []).filter((command) => command.tool === 'python'), ...deploy.commands];
  for (const command of pieces) {
    lines.push('');
    for (const url of pagesOf(command)) lines.push(`# Source: ${url}`);
    lines.push(command.tool === 'none' ? commented(command.code) : command.code);
  }
  return { code: `${lines.join('\n')}\n`, language: runtime ? 'python' : 'bash' };
}

/**
 * @param {Evaluation} evaluation
 * @param {{ skipDone: boolean, url: string }} options
 * @returns {string}
 */
function buildChecklist(evaluation, options) {
  const { inputs, plan, steps } = evaluation;
  const lines = [`# ${APP_NAME}: checklist`, '', sentenceText(inputs), '', `## Control services: ${plan.counts.needed} of 9 in the plan`, ''];
  for (const part of PART_IDS) {
    const decision = plan.decisions[part];
    const name = PART_NAMES[part];
    lines.push(`- **${name.plain}** (${name.product}): ${STATUS_WORDS[decision.status]}. ${decision.why}`);
  }
  const shown = options.skipDone ? steps.filter((step) => !step.done) : steps;
  const left = options.skipDone ? steps.filter((step) => step.done) : [];
  lines.push('', `## Steps: ${shown.length}`, '');
  shown.forEach((step, index) => {
    const scope = step.scope === 'project' ? 'once for the project' : 'for this agent';
    lines.push(`${index + 1}. [${step.done ? 'x' : ' '}] **${step.title}** (${scope}${step.done ? ', already set up' : ''})`);
    lines.push(`   ${step.why}`);
    if (step.fixedAtCreate) lines.push('   Fixed once created.');
    const urls = [...new Set(step.commands.map((command) => command.url))];
    for (const url of urls) lines.push(`   Source: <${url}>`);
    if (step.terraform.length > 0) lines.push(`   Terraform: ${step.terraform.map((name) => `\`${name}\``).join(', ')}`);
  });
  if (left.length > 0) {
    lines.push('', 'Left out, already set up:', '', ...left.map((step) => `- [x] ${step.title}`));
  }
  lines.push('', '## Warnings', '');
  const notes = warnings(evaluation);
  if (notes.length === 0) lines.push('No warnings.');
  for (const check of notes) lines.push(`- **${check.title.replace(/[.:]$/, '')}**: ${check.text.replace(/\s*\n\s*/g, ' ')}`);
  lines.push('', `Plan: <${options.url}>`, '', CHECKED_LINE, '');
  return lines.join('\n');
}

/**
 * The three exports of the commands dialog.
 * @param {Evaluation} evaluation
 * @param {{ skipDone: boolean, url: string }} options
 * @returns {Export[]}
 */
export function buildExports(evaluation, options) {
  const deploy = buildDeploy(evaluation, options);
  return [
    { id: 'script', label: 'Script', language: 'bash', code: buildScript(evaluation, options) },
    { id: 'deploy', label: 'Deploy snippet', language: deploy.language, code: deploy.code },
    { id: 'checklist', label: 'Checklist', language: 'markdown', code: buildChecklist(evaluation, options) },
  ];
}
