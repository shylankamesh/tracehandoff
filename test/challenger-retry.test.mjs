import test from 'node:test';
import assert from 'node:assert/strict';
import { challenge } from '../challenger.mjs';

const input = { notes: 'A synthetic test note.', claim: {} };
const clear = { name: 'clear', generate: async () => ({ counterEvidence: [] }) };
const http = (status) => Object.assign(new Error('Provider error'), { status });

test('a transient challenger failure retries once and a valid response clears', async () => {
  const delays = [];
  const calls = [];
  const flaky = {
    name: 'flaky',
    async generate(request) {
      calls.push(request);
      if (calls.length === 1) throw http(429);
      return { counterEvidence: [] };
    },
  };
  const result = await challenge(input, [clear, flaky], { wait: async (ms) => void delays.push(ms) });
  assert.equal(result.status, 'clear');
  assert.equal(calls.length, 2);
  assert.ok(calls.every(({ retry, timeoutMs }) => retry === false && timeoutMs === 25000));
  assert.equal(delays.length, 1);
  assert.ok(delays[0] >= 1000 && delays[0] < 2000);
  assert.deepEqual(result.calls[1].attempts.map(({ outcome }) => outcome), ['429', 'ok']);
});

test('a timeout and failed retry leave the challenge unavailable', async () => {
  const failures = [];
  let originalSignal;
  const flaky = {
    name: 'flaky',
    async generate({ signal }) {
      if (originalSignal) throw http(503);
      originalSignal = signal;
      return new Promise(() => {});
    },
  };
  const result = await challenge(input, [clear, flaky], {
    timeoutMs: 10,
    wait: async () => {},
    onFailure: (failure) => failures.push(failure.category),
  });
  assert.equal(result.status, 'unavailable');
  assert.equal(originalSignal.aborted, true);
  assert.deepEqual(result.calls[1].attempts.map(({ outcome }) => outcome), ['timeout', '5xx']);
  assert.equal(result.calls[1].failureCategory, '5xx');
  assert.deepEqual(failures, ['timeout', '5xx']);
});

test('invalid challenger JSON blocks approval without a retry', async () => {
  const invalid = { name: 'invalid', async generate() { throw new SyntaxError('Invalid JSON'); } };
  const result = await challenge(input, [clear, invalid], { wait: async () => assert.fail('unexpected retry') });
  assert.equal(result.status, 'unavailable');
  assert.equal(result.calls[1].failureCategory, 'invalid JSON');
  assert.deepEqual(result.calls[1].attempts.map(({ outcome }) => outcome), ['invalid JSON']);
});
