import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from '../server.mjs';
import { fixtureEvidence } from '../evaluation/scripted-approval.mjs';
import { createChallengePrecheck } from '../src/challenge-precheck.mjs';

const claim = {
  start: 0, end: 22, fields: { owner: 'Ari', task: 'check the rack', due: 'Friday' }, parsedDeadline: '2026-12-04',
};
const input = { notes: 'Ari will check the rack.', claim };
const models = ['first', 'second'];

test('background verdicts require an exact key and are consumed once', async () => {
  const cache = createChallengePrecheck({ run: async () => ({ status: 'clear' }) });
  cache.start(input, models);
  assert.equal(await cache.take({ ...input, notes: input.notes + ' Wait for signoff.' }, models), null);
  for (const change of [
    { start: 1 }, { end: 21 }, { fields: { ...claim.fields, owner: 'Uma' } },
    { fields: { ...claim.fields, task: 'check the lights' } },
    { fields: { ...claim.fields, due: 'Tuesday' } }, { parsedDeadline: '2026-12-11' },
  ]) {
    assert.equal(await cache.take({ ...input, claim: { ...claim, ...change } }, models), null);
  }
  assert.equal(await cache.take(input, ['replacement', 'second']), null);
  assert.equal(await cache.take(input, ['first', 'replacement']), null);
  const matches = await Promise.all([cache.take(input, models), cache.take(input, models)]);
  assert.deepEqual(matches, [{ status: 'clear' }, null]);
});

test('expired or failed background work cannot produce a usable verdict', async () => {
  let now = 0;
  const expired = createChallengePrecheck({ run: async () => ({ status: 'clear' }), clock: () => now, ttl: 2 });
  expired.start(input, models);
  now = 2;
  assert.equal(await expired.take(input, models), null);
  const failed = createChallengePrecheck({ run: async () => { throw new Error('Provider unavailable'); } });
  failed.start(input, models);
  assert.equal(await failed.take(input, models), null);
});

test('extraction starts the background checks but named approval gates reuse', async (t) => {
  const notes = 'Mira will calibrate the spring gauge by Friday.';
  const input = fixtureEvidence(notes);
  const started = Promise.withResolvers();
  let calls = 0;
  const model = {
    name: 'First fixture',
    async generate({ schema }) {
      if (schema.properties.items) return { items: [{
        kind: 'action', title: notes, quote: notes, owner: 'Mira', due: 'Friday',
        taskSpan: input.taskSpan, ownerSpan: input.ownerSpan, dueSpan: input.dueSpan,
      }] };
      if (++calls === 2) started.resolve();
      return { counterEvidence: [] };
    },
  };
  const secret = 'precheck-unit-test-workspace-key';
  const server = createServer({
    agentModel: model, challengerModelB: { ...model, name: 'Second fixture' },
    env: { CHALLENGE_PRECHECK: 'true', ISSUE_REPOSITORY: 'example/fixture',
      ISSUE_TOKEN: 'synthetic-only', WORKSPACE_KEY: secret, EXECUTION_DB: ':memory:' },
  }).listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  const post = (path, payload, operator) => fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
    method: 'POST', headers: {
      'Content-Type': 'application/json', 'X-Workspace-Key': secret, ...(operator ? { 'X-Operator': operator } : {}),
    }, body: JSON.stringify(payload), signal: AbortSignal.timeout(5000),
  });
  assert.equal((await post('extract', { notes, meetingDate: input.meetingDate })).status, 200);
  await Promise.race([started.promise, new Promise((_, reject) => {
    const timer = setTimeout(() => reject(new Error('Background checks did not start')), 2000);
    timer.unref();
  })]);
  assert.equal((await post('execution/approve', input)).status, 400);
  const approved = await post('execution/approve', input, 'Fixture operator');
  const result = await approved.json();
  assert.equal(approved.status, 200, JSON.stringify(result));
  assert.equal(result.challenge.background, true);
  assert.equal(result.challenge.calls.length, 2);
  assert.equal(calls, 2);
});
