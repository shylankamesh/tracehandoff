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

test('early hold returns a verified veto without waiting for the other model', async () => {
  const pending = Promise.withResolvers();
  let otherSignal;
  const slow = { name: 'slow', generate: ({ signal }) => {
    otherSignal = signal;
    return pending.promise;
  } };
  const objector = { name: 'objector', generate: async () => ({
    counterEvidence: [{ quote: input.notes, relation: 'cancels' }],
  }) };
  const result = await challenge(input, [slow, objector], { earlyHold: true });
  assert.equal(result.status, 'hold');
  assert.equal(result.calls[0].outcome, 'skipped-after-veto');
  assert.equal(result.calls[1].counterEvidence[0].quote, input.notes);
  assert.equal(otherSignal.aborted, true);
  pending.resolve({ counterEvidence: [] });
});

test('early hold still requires both clear results and holds when the other model fails', async () => {
  const pending = Promise.withResolvers();
  let completed = false;
  const result = challenge(input, [clear, { name: 'other', generate: () => pending.promise }], {
    earlyHold: true, reserveRetry: () => false,
  }).then(outcome => { completed = true; return outcome; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(completed, false);
  pending.reject(http(503));
  assert.equal((await result).status, 'unavailable');
});

test('a clear hedge can win after the original attempt times out', async () => {
  let primary;
  let launches = 0;
  const model = { name: 'hedged', generate: ({ signal }) => {
    if (++launches === 1) {
      primary = signal;
      return new Promise(() => {});
    }
    return Promise.resolve({ counterEvidence: [] });
  } };
  const outcome = await challenge(input, [model, clear], { hedgeAfterMs: 2, timeoutMs: 30 });
  assert.equal(outcome.status, 'clear');
  assert.equal(launches, 2);
  assert.deepEqual(outcome.calls[0].hedges, [{ winner: 'hedge' }]);
  assert.equal(primary.aborted, true);
});

const clearReply = { counterEvidence: [] };
const vetoReply = { counterEvidence: [{ quote: input.notes, relation: 'cancels' }] };

for (const [label, first, second, expected] of [
  ['fast clear and slow objection', clearReply, vetoReply, 'hold'],
  ['fast objection', vetoReply, null, 'hold'],
  ['both clear', clearReply, clearReply, 'clear'],
  ['clear and failure', clearReply, http(503), 'clear'],
  ['failure and objection', http(503), vetoReply, 'hold'],
]) {
  test('hedging preserves verified vetoes: ' + label, { timeout: 2000 }, async () => {
    const launched = Promise.withResolvers();
    const replies = [Promise.withResolvers(), Promise.withResolvers()];
    const signals = [];
    const model = { name: 'duplicated', generate: ({ signal }) => {
      signals.push(signal);
      if (signals.length === 2) launched.resolve();
      return replies[signals.length - 1].promise;
    } };
    const settle = (index, value) => value instanceof Error ? replies[index].reject(value) : replies[index].resolve(value);
    let finished = false;
    const result = challenge(input, [model, clear], { hedgeAfterMs: 1, earlyHold: true })
      .then(value => { finished = true; return value; });
    await launched.promise;
    settle(0, first);
    if (second) {
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(finished, false);
      settle(1, second);
    }
    const outcome = await result;
    assert.equal(outcome.status, expected);
    if (!second) assert.ok(signals[1].aborted);
  });
}

test('unverified hedge cannot beat an exact primary objection', async () => {
  const original = Promise.withResolvers();
  let launches = 0;
  const model = { name: 'hedged', generate: () => {
    if (++launches === 1) return original.promise;
    setImmediate(() => original.resolve({ counterEvidence: [{ quote: input.notes, relation: 'cancels' }] }));
    return Promise.resolve({ counterEvidence: [{ quote: 'Absent text.', relation: 'cancels' }] });
  } };
  const outcome = await challenge(input, [model, clear], { hedgeAfterMs: 2 });
  assert.equal(outcome.status, 'hold');
  assert.deepEqual(outcome.calls[0].hedges, [{ winner: 'primary' }]);
  assert.equal(outcome.calls[0].counterEvidence[0].quote, input.notes);
});
