import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from '../server.mjs';
import { fixtureEvidence } from '../evaluation/scripted-approval.mjs';

const liveEnv = { LIVE_JUDGE: 'true', LIVE_JUDGE_ORIGIN: 'https://tracehandoff-live.example.test' };
const workspaceKey = 'a-long-workspace-fixture-key-123';
const cancellation = 'Omar: The robotics lab booking is cancelled, we are moving rooms.';

// Each scripted challenger objects only when the notes contain a cancellation.
const challenger = (name, calls) => ({
  name,
  async generate({ user }) {
    calls.push(name);
    const { notes } = JSON.parse(user);
    return notes.includes(cancellation) ? { counterEvidence: [{ quote: cancellation, relation: 'cancels' }] } : { counterEvidence: [] };
  },
});

async function fixture(t, env = liveEnv) {
  const calls = [];
  const outage = { on: false };
  const second = challenger('Watcher fixture B', calls);
  const server = createServer({
    env,
    issueRequest: async () => { throw new Error('No network in this test.'); },
    agentModel: challenger('Watcher fixture A', calls),
    challengerModelB: {
      name: second.name,
      async generate(input) {
        if (outage.on) throw Object.assign(new Error('down'), { status: 400 });
        return second.generate(input);
      },
    },
  }).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const call = async (path, body, headers = {}) => {
    const response = await fetch(base + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Operator': 'Judge Ada', 'X-Live-Session': '22222222-2222-4222-8222-222222222222', ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, body: await response.json() };
  };
  return { call, calls, outage };
}

async function approveOmar(call, headers) {
  const approval = await call('/api/execution/approve', fixtureEvidence('Omar will book the robotics lab by Monday.'), headers);
  assert.equal(approval.status, 200, JSON.stringify(approval.body));
  return approval.body;
}

test('a later meeting that cancels an approved commitment pauses it and blocks delivery', async (t) => {
  const { call } = await fixture(t);
  const { id, commitmentId } = await approveOmar(call);
  const watched = await call('/api/execution/watch', {
    notes: 'Lena: Quick sync.\n' + cancellation, commitmentIds: [commitmentId],
  });
  assert.equal(watched.status, 200, JSON.stringify(watched.body));
  const [result] = watched.body.results;
  assert.equal(result.outcome, 'paused');
  assert.equal(result.status, 'hold');
  assert.equal(result.challenge.status, 'hold');
  assert.equal(result.challenge.calls[0].counterEvidence[0].quote, cancellation);

  const delivery = await call('/api/execution/' + id, {});
  assert.equal(delivery.status, 409);
  const timeline = await call('/api/execution/commitments/' + commitmentId);
  assert.equal(timeline.body.status, 'hold');
  assert.equal(timeline.body.holds.at(-1).reason, 'later-meeting');
  assert.equal(timeline.body.holds.at(-1).evidence.watchedBy, 'Judge Ada');

  // Running the watcher again never resumes or re-pauses the commitment.
  const again = await call('/api/execution/watch', { notes: 'Omar: All good, booking stands.', commitmentIds: [commitmentId] });
  assert.equal(again.body.results[0].outcome, 'already-paused');
  assert.equal((await call('/api/execution/commitments/' + commitmentId)).body.status, 'hold');
});

test('a meeting that does not mention the commitment spends no model calls and changes nothing', async (t) => {
  const { call, calls } = await fixture(t);
  const { id, commitmentId } = await approveOmar(call);
  const before = calls.length;
  const watched = await call('/api/execution/watch', {
    notes: 'Priya: The poster draft is ready for review.', commitmentIds: [commitmentId],
  });
  assert.equal(watched.body.results[0].outcome, 'not-mentioned');
  assert.equal(calls.length, before);
  assert.equal((await call('/api/execution/' + id, {})).status, 201);
});

test('a mention with no objection keeps the commitment approved without re-approving it', async (t) => {
  const { call } = await fixture(t);
  const { id, commitmentId } = await approveOmar(call);
  const version = (await call('/api/execution/commitments/' + commitmentId)).body.version;
  const watched = await call('/api/execution/watch', {
    notes: 'Omar: Robotics lab is still booked for Monday.', commitmentIds: [commitmentId],
  });
  assert.equal(watched.body.results[0].outcome, 'still-valid');
  assert.equal((await call('/api/execution/commitments/' + commitmentId)).body.version, version);
  const receipt = await call('/api/execution/' + id, {});
  assert.equal(receipt.status, 201);

  const after = await call('/api/execution/watch', { notes: 'Lena: Quick sync.\n' + cancellation, commitmentIds: [commitmentId] });
  assert.equal(after.body.results[0].outcome, 'already-delivered');
});

test('an unavailable challenger pauses a mentioned commitment instead of letting it through', async (t) => {
  const { call, outage } = await fixture(t);
  const { id, commitmentId } = await approveOmar(call);
  outage.on = true;
  const watched = await call('/api/execution/watch', {
    notes: 'Omar: Robotics lab is still booked for Monday.', commitmentIds: [commitmentId],
  });
  assert.equal(watched.body.results[0].outcome, 'paused-unchecked');
  assert.equal(watched.body.results[0].challenge.status, 'unavailable');
  assert.equal((await call('/api/execution/' + id, {})).status, 409);
  const timeline = await call('/api/execution/commitments/' + commitmentId);
  assert.equal(timeline.body.holds.at(-1).reason, 'later-meeting-unchecked');
});

test('public modes must name the commitments, and requests are validated', async (t) => {
  const { call } = await fixture(t);
  assert.equal((await call('/api/execution/watch', { notes: 'Omar: hi' })).status, 400);
  assert.equal((await call('/api/execution/watch', { notes: '', commitmentIds: ['abcdefgh'] })).status, 400);
  assert.equal((await call('/api/execution/watch', { notes: 'x', commitmentIds: Array(6).fill(0).map((_, i) => 'commitment-' + i) })).status, 400);
  const missing = await call('/api/execution/watch', { notes: 'Omar: hi', commitmentIds: ['00000000-0000-4000-8000-000000000000'] });
  assert.equal(missing.body.results[0].outcome, 'not-found');
});

test('a keyed workspace can recheck every open commitment, and still needs its key', async (t) => {
  const env = { WORKSPACE_KEY: workspaceKey, EXECUTION_DESTINATION: 'webhook',
    EXECUTION_WEBHOOK_URL: 'https://handoff.example.test/commitments',
    EXECUTION_WEBHOOK_SECRET: 'synthetic-signed-delivery-key-not-secret', EXECUTION_DB: ':memory:' };
  const { call } = await fixture(t, env);
  const headers = { 'X-Workspace-Key': workspaceKey };
  const { commitmentId } = await approveOmar(call, headers);
  assert.equal((await call('/api/execution/watch', { notes: cancellation })).status, 401);
  const watched = await call('/api/execution/watch', { notes: 'Lena: Quick sync.\n' + cancellation }, headers);
  assert.equal(watched.status, 200);
  assert.deepEqual(watched.body.results.map((r) => [r.commitmentId, r.outcome]), [[commitmentId, 'paused']]);
});
