// @ts-check
/**
 * State handling that does not touch the page: undo and redo, and the share link.
 * Pure, so it runs under node --test.
 */
import { DEFAULT_INPUTS, FIELDS, coerce, fieldFor, sanitize } from './fields.js';

/**
 * @typedef {import('./types.js').Inputs} Inputs
 * @typedef {import('./types.js').InputKey} InputKey
 * @typedef {import('./types.js').Field} Field
 * @typedef {import('./types.js').InspectorTab} InspectorTab
 * @typedef {import('./types.js').Model} Model
 *
 * @typedef {Object} Entry
 * @property {Inputs} inputs
 * @property {string} label    what changed to reach this state
 * @property {string} mergeKey
 * @property {number} at
 */

/** Changes to the same field inside this window count as one undo step. */
export const MERGE_WINDOW_MS = 900;

/** Maps legacy v1 `env` hash values (`e=...`) to v3 criticality tiers. */
const LEGACY_ENV = /** @type {const} */ ({
  trying: 'tier3',
  production: 'tier2',
});

/** Maps legacy v2 `model` hash values (`m=...`) to v3 `modelMode`. */
const LEGACY_MODEL = /** @type {const} */ ({
  google: 'gemini-payg',
  external: 'external-llm',
});

/** Valid v3 inspector tab ids for optional URL tab restoration (`#t=...`). */
const VALID_TABS = new Set(/** @type {const} */ (['blueprint', 'explain', 'compare', 'checks', 'setup']));

/**
 * One value as text, so two values of any input type can be compared and written to a link.
 * @param {unknown} value
 * @returns {string}
 */
function asText(value) {
  if (Array.isArray(value)) return value.join('.');
  if (typeof value === 'boolean') return value ? '1' : '0';
  return String(value);
}

/**
 * True when every input holds the same value in both states.
 * @param {Inputs} a
 * @param {Inputs} b
 */
export function sameInputs(a, b) {
  const keys = /** @type {InputKey[]} */ (Object.keys(DEFAULT_INPUTS));
  return keys.every((key) => asText(a[key]) === asText(b[key]));
}

/**
 * The inputs a change really moved, in the order the inputs are declared.
 * @param {Inputs} before
 * @param {Inputs} after
 * @returns {InputKey[]}
 */
export function changedKeys(before, after) {
  const keys = /** @type {InputKey[]} */ (Object.keys(DEFAULT_INPUTS));
  return keys.filter((key) => asText(before[key]) !== asText(after[key]));
}

/** Undo and redo over whole input states. */
export class History {
  /** @type {Entry[]} */
  #past = [];
  /** @type {Entry[]} */
  #future = [];
  /** @type {Entry} */
  #now;
  #limit;

  /**
   * @param {Inputs} initial
   * @param {number} [limit]  how many steps back are kept
   */
  constructor(initial, limit = 200) {
    this.#now = { inputs: initial, label: '', mergeKey: '', at: 0 };
    this.#limit = limit;
  }

  /** @returns {Inputs} */
  get current() {
    return this.#now.inputs;
  }

  /** @returns {Model['history']} */
  get state() {
    const canUndo = this.#past.length > 0;
    const next = this.#future[this.#future.length - 1];
    return {
      canUndo,
      canRedo: next !== undefined,
      // The change that undo would take back, and the one redo would bring back.
      undoLabel: canUndo ? this.#now.label : '',
      redoLabel: next ? next.label : '',
    };
  }

  /**
   * Records a new state. Nothing happens when no input changed.
   * @param {Inputs} inputs
   * @param {string} [label]     what changed, for the undo button
   * @param {string} [mergeKey]  the same key within MERGE_WINDOW_MS extends the previous step
   * @param {number} [at]        the time of the change; tests pass their own clock
   * @returns {void}
   */
  push(inputs, label = '', mergeKey = '', at = Date.now()) {
    if (sameInputs(inputs, this.#now.inputs)) return;
    const before = this.#past[this.#past.length - 1];
    const merging =
      mergeKey !== '' && before !== undefined && this.#now.mergeKey === mergeKey && at - this.#now.at <= MERGE_WINDOW_MS;
    if (merging && sameInputs(before.inputs, inputs)) {
      // The burst of edits ended where it began: drop the step.
      this.#past.pop();
      this.#now = { ...before, at: 0 };
    } else if (merging) {
      this.#now = { inputs, label, mergeKey, at };
    } else {
      this.#past.push(this.#now);
      if (this.#past.length > this.#limit) this.#past.shift();
      this.#now = { inputs, label, mergeKey, at };
    }
    this.#future = [];
  }

  /** @returns {Inputs | null} the state gone back to; null when there is nothing to undo */
  undo() {
    const previous = this.#past.pop();
    if (!previous) return null;
    this.#future.push(this.#now);
    // Reset the time so the next edit never merges into a restored state.
    this.#now = { ...previous, at: 0 };
    return this.#now.inputs;
  }

  /** @returns {Inputs | null} the state brought back; null when there is nothing to redo */
  redo() {
    const next = this.#future.pop();
    if (!next) return null;
    this.#past.push(this.#now);
    this.#now = { ...next, at: 0 };
    return this.#now.inputs;
  }
}

/**
 * Share-link text: only the values that differ from the defaults, under their short names,
 * in the order the inputs are declared.
 * @param {Inputs} inputs
 * @returns {string}  the hash without '#'
 */
export function encodeInputs(inputs) {
  /** @type {string[]} */
  const pairs = [];
  for (const field of FIELDS) {
    const text = asText(inputs[field.key]);
    if (text === asText(DEFAULT_INPUTS[field.key])) continue;
    pairs.push(`${field.code}=${encodeURIComponent(text)}`);
  }
  return pairs.join('&');
}

/**
 * Reads one value from a link. Undefined when the text is not a valid value for the input.
 * @param {Field} field
 * @param {string} text
 * @returns {unknown}
 */
function readValue(field, text) {
  // A set of parts travels as names joined with dots; sanitize keeps the ones it knows.
  if (field.type === 'parts') return text === '' ? [] : text.split('.');
  if (field.type === 'integer') {
    // In a share link, an out-of-range or non-integer number is invalid and falls back to the default.
    if (!/^\d+$/.test(text.trim())) return undefined;
    const n = Number(text);
    if (n < (field.min ?? 0) || n > (field.max ?? Infinity)) return undefined;
    return n;
  }
  return coerce(field, text);
}

/**
 * Reads a share link. Unknown names (including legacy v1 `#o.<part>`) are ignored and invalid values
 * fall back to the defaults, without an error.
 * Migrates v1/v2 parameters: `#e=trying|production` -> `criticality`, `#m=google|external` -> `modelMode`,
 * `#ck=1|0` -> `encryption`, `#p.observe=` -> `ov_eval`, and `#p.catalog=` -> `ov_tools`.
 * @param {string} text  what encodeInputs produced, with or without a leading '#'
 * @returns {Inputs}
 */
export function decodeInputs(text) {
  /** @type {Record<string, unknown>} */
  const raw = {};
  try {
    const params = new URLSearchParams(String(text).replace(/^#/, ''));

    // Apply legacy v1/v2 keys first so explicit v3 keys always take precedence when both are present.
    const legacyEnv = params.get('e');
    if (legacyEnv === 'trying' || legacyEnv === 'production') {
      raw.criticality = LEGACY_ENV[legacyEnv];
    }

    const legacyModel = params.get('m');
    if (legacyModel === 'google' || legacyModel === 'external') {
      raw.modelMode = LEGACY_MODEL[legacyModel];
    }

    const legacyCmek = params.get('ck');
    if (legacyCmek === '1' || legacyCmek === 'true') raw.encryption = 'cmek';
    else if (legacyCmek === '0' || legacyCmek === 'false') raw.encryption = 'google-managed';

    const legacyObserve = params.get('p.observe');
    if (legacyObserve !== null) {
      const val = readValue(fieldFor('ov_eval'), legacyObserve);
      if (val !== undefined) raw.ov_eval = val;
    }

    const legacyCatalog = params.get('p.catalog');
    if (legacyCatalog !== null) {
      const val = readValue(fieldFor('ov_tools'), legacyCatalog);
      if (val !== undefined) raw.ov_tools = val;
    }

    for (const field of FIELDS) {
      const stated = params.get(field.code);
      if (stated === null) continue;
      const value = readValue(field, stated);
      if (value !== undefined) raw[field.key] = value;
    }
  } catch {
    return sanitize({});
  }
  return sanitize(raw);
}

/**
 * Reads an optional inspector tab from a share link (`#t=plan` from v2 maps to `'blueprint'`).
 * @param {string} text
 * @returns {InspectorTab | null}
 */
export function decodeTab(text) {
  try {
    const params = new URLSearchParams(String(text).replace(/^#/, ''));
    const tab = params.get('t');
    if (!tab) return null;
    if (tab === 'plan') return 'blueprint';
    return VALID_TABS.has(/** @type {InspectorTab} */ (tab)) ? /** @type {InspectorTab} */ (tab) : null;
  } catch {
    return null;
  }
}
