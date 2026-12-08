// @ts-check
/** Composes the pure modules: one call turns inputs into everything the views draw. */
import { plan } from './engine.js';
import { buildSteps } from './steps.js';
import { buildChecks } from './checks.js';

/**
 * @typedef {import('./types.js').Inputs} Inputs
 * @typedef {import('./types.js').Evaluation} Evaluation
 */

/**
 * @param {Inputs} inputs
 * @returns {Evaluation}
 */
export function evaluate(inputs) {
  const result = plan(inputs);
  const steps = buildSteps(result);
  return { inputs, plan: result, steps, checks: buildChecks(result, steps) };
}
