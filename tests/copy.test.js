// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkCard, checkCopy } from '../tools/check-copy.mjs';

test('copy rules of SPEC section 2 hold over every string table and a sweep of plans (A23)', async () => {
  const { problems, strings } = await checkCopy();
  assert.ok(strings > 300, `only ${strings} strings were checked`);
  assert.deepEqual(problems, []);
});

test('jargon guard rejects unparenthesized Apigee policy/XML tokens (including backticks) and allows plain English first', () => {
  const bad = checkCard({ where: 'test', texts: ['Apigee runs ParsePayload before TargetEndpoint calls.'] });
  assert.ok(bad.some((p) => /unparenthesized policy\/XML jargon/.test(p)));
  const badTicks = checkCard({ where: 'test', texts: ['Apigee `LLMTokenQuota` enforces token limits.'] });
  assert.ok(badTicks.some((p) => /unparenthesized policy\/XML jargon/.test(p)));
  const good = checkCard({ where: 'test', texts: ['Apigee inspects tool payloads (`ParsePayload`) before backend connection calls (TargetEndpoint).'] });
  assert.deepEqual(good, []);
});
