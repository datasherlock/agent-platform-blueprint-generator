// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkCopy } from '../tools/check-copy.mjs';

test('copy rules of SPEC section 2 hold over every string table and a sweep of plans (A23)', async () => {
  const { problems, strings } = await checkCopy();
  assert.ok(strings > 300, `only ${strings} strings were checked`);
  assert.deepEqual(problems, []);
});
