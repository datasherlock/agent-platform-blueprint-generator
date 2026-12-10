// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { CONVENTIONS } from '../js/conventions.js';

/**
 * Extract ordered `[id, normalizedText]` pairs for `<li data-convention="...">` elements from an HTML string.
 * @param {string} html
 * @returns {Array<[string, string]>}
 */
function extractConventions(html) {
  const entries = [];
  const re = /<li\s+data-convention="([^"]+)"[^>]*>([\s\S]*?)<\/li>/g;
  for (const match of html.matchAll(re)) {
    const text = match[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    entries.push([match[1], text]);
  }
  return entries;
}

test('About parity: index.html and docs/about-fragment.html match js/conventions.js', () => {
  const indexHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const fragmentHtml = readFileSync(new URL('../docs/about-fragment.html', import.meta.url), 'utf8');

  const expectedIds = Object.keys(CONVENTIONS);
  const indexEntries = extractConventions(indexHtml);
  const fragmentEntries = extractConventions(fragmentHtml);

  assert.deepEqual(
    indexEntries.map(([id]) => id),
    expectedIds,
    'index.html data-convention ids must match CONVENTIONS order and membership',
  );
  assert.deepEqual(
    fragmentEntries.map(([id]) => id),
    expectedIds,
    'docs/about-fragment.html data-convention ids must match CONVENTIONS order and membership',
  );

  for (const [id, text] of indexEntries) {
    assert.equal(text, CONVENTIONS[id].note, `index.html wording drift on ${id}`);
  }
  for (const [id, text] of fragmentEntries) {
    assert.equal(text, CONVENTIONS[id].note, `docs/about-fragment.html wording drift on ${id}`);
  }

  assert.ok(indexHtml.includes('These thirty-two statements'), 'index.html states thirty-two conventions');
  assert.ok(fragmentHtml.includes('These thirty-two statements'), 'about-fragment.html states thirty-two conventions');
  assert.ok(!indexHtml.includes('data-checked-on'), 'footer must not re-add data-checked-on');
});

test('Boot watchdog contract in index.html', () => {
  const indexHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(indexHtml.includes('window.__acpBooted'), 'checks window.__acpBooted');
  assert.ok(indexHtml.includes("getElementById('failure')"), 'targets #failure');
  assert.ok(indexHtml.includes("getElementById('failure-reset')"), 'wires #failure-reset');
  assert.ok(indexHtml.includes('4000'), 'uses 4s DOMContentLoaded timeout');
});

test('Branding in index.html uses Gemini Agent Blueprints and Agent Reference Architecture Generator', () => {
  const indexHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(indexHtml.includes('<title>Gemini Agent Blueprints</title>'), 'title updated');
  assert.ok(indexHtml.includes('aria-label="Gemini Agent Blueprints"'), 'brand aria-label updated');
  assert.ok(indexHtml.includes('<span class="brand-name">Gemini Agent Blueprints</span>'), 'brand-name updated');
  assert.ok(indexHtml.includes('Agent Reference Architecture Generator'), 'subtitle and meta updated');
  assert.ok(!indexHtml.includes('<header class="dialog-head">'), 'about dialog avoids duplicate banner landmark');
});

test('Google Cloud icon attribution and MIT carve-out present in About dialog, NOTICE, LICENSE, and README', () => {
  const indexHtml = readFileSync('index.html', 'utf8');
  const fragmentHtml = readFileSync('docs/about-fragment.html', 'utf8');
  const notice = readFileSync('NOTICE', 'utf8');
  const license = readFileSync('LICENSE', 'utf8');
  const readme = readFileSync('README.md', 'utf8');

  const attribution =
    "Google Cloud architecture icons and product names are trademarks of Google LLC and are excluded from this repository's MIT licence.";
  assert.ok(indexHtml.includes(attribution), 'index.html About dialog carries attribution line');
  assert.ok(fragmentHtml.includes(attribution), 'docs/about-fragment.html carries matching attribution line');

  for (const [name, text] of [
    ['NOTICE', notice],
    ['LICENSE', license],
    ['README.md', readme],
  ]) {
    assert.ok(text.includes('Google LLC'), `${name} names Google LLC`);
    assert.ok(/excluded from the MIT/i.test(text), `${name} states MIT grant exclusion`);
  }
});
