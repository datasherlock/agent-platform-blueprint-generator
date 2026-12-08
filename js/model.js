// @ts-check
/**
 * Composes the pure modules: `evaluate(inputs)` builds the complete v3 Evaluation,
 * and `diffEvaluations(baseline, current)` computes the live What-If delta for the Compare tab across 10 pillars.
 */
import { FIELDS, displayValue } from './fields.js';
import { PILLAR_IDS } from './names.js';
import { plan } from './engine.js';
import { buildSteps } from './steps.js';
import { buildChecks } from './checks.js';

/**
 * @typedef {import('./types.js').Inputs} Inputs
 * @typedef {import('./types.js').Evaluation} Evaluation
 * @typedef {import('./types.js').EvaluationDiff} EvaluationDiff
 */

/**
 * @param {Inputs} inputs
 * @returns {Evaluation}
 */
export function evaluate(inputs) {
  const result = plan(inputs);
  const steps = buildSteps(result);
  return {
    inputs,
    plan: result,
    pillarOrder: PILLAR_IDS,
    pillars: result.pillars,
    resilience: result.resilience,
    steps,
    checks: buildChecks(result, steps),
  };
}

/**
 * Computes the delta between a pinned baseline evaluation and the current What-If evaluation.
 * @param {Evaluation} baseline
 * @param {Evaluation} current
 * @returns {EvaluationDiff}
 */
export function diffEvaluations(baseline, current) {
  const changedInputs = [];
  for (const field of FIELDS) {
    const a = displayValue(field, baseline.inputs);
    const b = displayValue(field, current.inputs);
    if (a !== b) changedInputs.push({ key: field.key, label: field.label, from: a, to: b });
  }

  const pillarChanges = [];
  for (const id of PILLAR_IDS) {
    const a = baseline.pillars[id];
    const b = current.pillars[id];
    if (a.verdict !== b.verdict || a.selectedOption.id !== b.selectedOption.id) {
      pillarChanges.push({
        pillar: id,
        title: b.title,
        fromVerdict: a.verdict,
        toVerdict: b.verdict,
        fromOptionId: a.selectedOption.id,
        toOptionId: b.selectedOption.id,
        fromOptionName: a.selectedOption.shortName,
        toOptionName: b.selectedOption.shortName,
        reason: b.verdict === 'defer' ? b.deferTrigger : b.selectedOption.summary,
      });
    }
  }

  const resilienceChanges = [];
  /** @type {[string, string, string][]} */
  const resFields = [
    ['Criticality', baseline.resilience.criticalityLabel, current.resilience.criticalityLabel],
    ['Topology', baseline.resilience.topologyLabel, current.resilience.topologyLabel],
    ['HA / DR Mode', baseline.resilience.haLabel, current.resilience.haLabel],
    ['Blueprint RPO', baseline.resilience.rpoTarget, current.resilience.rpoTarget],
    ['Blueprint RTO', baseline.resilience.rtoTarget, current.resilience.rtoTarget],
    ['Verified SLA', baseline.resilience.verifiedSla, current.resilience.verifiedSla],
  ];
  for (const [field, from, to] of resFields) {
    if (from !== to) resilienceChanges.push({ field, from, to });
  }

  const baseCheckIds = new Set(baseline.checks.map((c) => c.id));
  const currCheckIds = new Set(current.checks.map((c) => c.id));
  const addedChecks = current.checks.filter((c) => !baseCheckIds.has(c.id));
  const resolvedChecks = baseline.checks.filter((c) => !currCheckIds.has(c.id));

  const baseStepIds = new Set(baseline.steps.map((s) => s.id));
  const currStepIds = new Set(current.steps.map((s) => s.id));
  const added = current.steps.filter((s) => !baseStepIds.has(s.id)).map((s) => s.id);
  const removed = baseline.steps.filter((s) => !currStepIds.has(s.id)).map((s) => s.id);

  return {
    changedInputs,
    pillarChanges,
    resilienceChanges,
    addedChecks,
    resolvedChecks,
    stepsDelta: { added, removed, fromCount: baseline.steps.length, toCount: current.steps.length },
  };
}
