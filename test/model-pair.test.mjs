import test from 'node:test';
import assert from 'node:assert/strict';
import { distinctModelNames } from '../challenger.mjs';
import { challengerModelIds } from '../providers.mjs';

test('Gemini challengers default to separate tiers and reject identical resource aliases', () => {
  const [a, b] = challengerModelIds({});
  assert.equal(a, 'gemini-3.5-flash-lite');
  assert.equal(b, 'gemini-3.8-flash');
  assert.ok(distinctModelNames(a, b));
  assert.ok(!distinctModelNames(a, 'publishers/google/models/' + a));
  assert.deepEqual(challengerModelIds({ GEMINI_MODEL: 'first', CHALLENGER_MODEL_B: 'second' }), [
    'first', 'second',
  ]);
});
