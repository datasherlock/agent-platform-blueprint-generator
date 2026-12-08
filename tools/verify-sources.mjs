#!/usr/bin/env node
// @ts-check
/**
 * Checks that every quote in js/facts.js still appears on the page it links to, and that every #anchor
 * exists. Run with: node tools/verify-sources.mjs   (npm run verify-sources)
 * Needs network access. Exit code 1 when any quote or anchor is missing.
 * Run it after `node tools/build-facts.mjs --prune`, so only the facts the app shows are fetched.
 */
import { pathToFileURL } from 'node:url';
import { SOURCES } from '../js/sources.js';

/** @param {string} text */
const collapse = (text) => text.replace(/\s+/g, ' ').trim();

/** @type {Record<string, string>} */
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** @param {string} html */
export function htmlToText(html) {
  return collapse(
    html
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, '')
      .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
      .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
      .replace(/&([a-z]+);/g, (m, name) => ENTITIES[name] ?? m),
  );
}

/** @param {string} url */
function fetchUrlFor(url) {
  const page = url.split('#')[0] ?? url;
  // Google's documentation site now and then answers with a machine translation. Ask for English.
  return page.includes('?') ? `${page}&hl=en` : `${page}?hl=en`;
}

/** @type {Map<string, Promise<string>>} */
const pages = new Map();

/**
 * @param {string} url
 * @param {boolean} [fresh]  fetch again even if the page was fetched before
 */
function load(url, fresh = false) {
  let page = fresh ? undefined : pages.get(url);
  if (!page) {
    page = fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (verify-sources)', 'accept-language': 'en' } }).then((res) => {
      if (!res.ok) throw new Error(`${res.status} for ${url}`);
      return res.text();
    });
    pages.set(url, page);
  }
  return page;
}

/**
 * @param {string} id
 * @param {import('../js/types.js').DocSource} source
 * @returns {Promise<string[]>} problems found
 */
async function verify(id, source) {
  /** @type {string[]} */
  const problems = [];
  try {
    const quote = collapse(source.quote);
    let raw = await load(fetchUrlFor(source.url));
    let text = htmlToText(raw);
    // A site can answer with a different page now and then. One more try before calling a quote missing.
    if (!text.includes(quote)) {
      raw = await load(fetchUrlFor(source.url), true);
      text = htmlToText(raw);
    }
    if (!text.includes(quote)) problems.push(`MISSING QUOTE  ${id}\n  ${source.url}\n  "${source.quote}"`);
    const anchor = source.url.split('#')[1];
    if (anchor && !raw.includes(`id="${anchor}"`)) problems.push(`MISSING ANCHOR ${id}: #${anchor} in ${source.url}`);
  } catch (error) {
    problems.push(`FETCH FAILED   ${id}: ${error instanceof Error ? error.message : error}`);
  }
  return problems;
}

async function main() {
  const docs = /** @type {[string, import('../js/types.js').DocSource][]} */ (Object.entries(SOURCES).filter(([, source]) => source.kind === 'doc'));
  // Group by page so each page is fetched once, and only a few pages at a time.
  /** @type {Map<string, [string, import('../js/types.js').DocSource][]>} */
  const byPage = new Map();
  for (const entry of docs) {
    const page = fetchUrlFor(entry[1].url);
    byPage.set(page, [...(byPage.get(page) ?? []), entry]);
  }
  const queue = [...byPage.values()];
  let failures = 0;
  const workers = Array.from({ length: 6 }, async () => {
    for (let group = queue.shift(); group; group = queue.shift()) {
      for (const [id, source] of group) {
        for (const problem of await verify(id, source)) {
          failures++;
          console.error(problem);
        }
      }
    }
  });
  await Promise.all(workers);
  console.log(`${docs.length} sources on ${byPage.size} pages checked, ${failures} problem(s).`);
  process.exit(failures ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
