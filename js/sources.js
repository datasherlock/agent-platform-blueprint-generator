// @ts-check
/**
 * Every reason shown in the app points at one of these entries: a fact from docs/FACTS.md (kind 'doc',
 * quoted word for word, with its page) or one of this tool's own conventions (kind 'none').
 * tools/verify-sources.mjs fetches each page and fails if a quote or an anchor is no longer there.
 */
import { FACTS } from './facts.js';
import { CONVENTIONS } from './conventions.js';

/**
 * @typedef {import('./types.js').Source} Source
 * @typedef {import('./types.js').SourceId} SourceId
 */

/** The day the quotes were last read on their pages. */
export const CHECKED_ON = '2026-12-09';

/** @type {Readonly<Record<SourceId, Source>>} */
export const SOURCES = Object.freeze({ ...FACTS, ...CONVENTIONS });

/**
 * @param {SourceId} id
 * @returns {Source}
 */
export function sourceFor(id) {
  const source = SOURCES[id];
  if (!source) throw new Error(`Unknown source id: ${id}`);
  return source;
}
