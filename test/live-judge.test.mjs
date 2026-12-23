import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from '../server.mjs';
import { clearChallenger, fixtureEvidence } from '../evaluation/scripted-approval.mjs';
import { liveJudgeConfig, receiverPath, sandboxReceiver } from '../src/execution/live-judge.mjs';

const origin = 'https://tracehandoff-live.example.test';
const liveEnv = { LIVE_JUDGE: 'true', LIVE_JUDGE_ORIGIN: origin };
const unexpectedFetch = async () => {
  throw new Error('Live judge mode must not reach the network.');
};

async function fixture(t, env = liveEnv, models = {}) {
  const server = createServer({
    env,
    issueRequest: unexpectedFetch,
    agentModel: models.a || clearChallenger,
    challengerModelB: models.b || { ...clearChallenger, name: 'Second fixture' },
  }).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const call = async (path, body, operator = 'Judge Ada', session = '11111111-1111-4111-8111-111111111111') => {
    const response = await fetch(base + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', ...(operator ? { 'X-Operator': operator } : {}), ...(session ? { 'X-Live-Session': session } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, body: await response.json().catch(() => null) };
  };
  return { base, call };
}

test('live judge mode fails closed without an https origin and never combines with the GitHub judge sandbox', () => {
  assert.equal(liveJudgeConfig({ LIVE_JUDGE: 'true' }), null);
  assert.equal(liveJudgeConfig({ LIVE_JUDGE: 'true', LIVE_JUDGE_ORIGIN: 'http://example.test' }), null);
  assert.equal(liveJudgeConfig({ LIVE_JUDGE: 'true', LIVE_JUDGE_ORIGIN: origin + '/path' }), null);
  assert.equal(liveJudgeConfig({ ...liveEnv, JUDGE_SANDBOX: 'true' }), null);
  assert.equal(liveJudgeConfig({ LIVE_JUDGE_ORIGIN: origin }), null);
  const config = liveJudgeConfig({ ...liveEnv, LIVE_JUDGE_WRITES_PER_HOUR: 'x' });
  assert.equal(config.endpoint, origin + receiverPath);
  assert.equal(config.perClientHour, 6);
  assert.equal(config.perDay, 60);
});

test('a misconfigured live mode disables execution instead of falling back to another destination', async (t) => {
  const { call } = await fixture(t, {
    LIVE_JUDGE: 'true', ISSUE_REPOSITORY: 'owner/repo', ISSUE_TOKEN: 'token',
    WORKSPACE_KEY: 'a-long-workspace-fixture-key-123', EXECUTION_DB: ':memory:',
  });
  assert.equal((await call('/api/health')).body.executionEnabled, false);
  assert.equal((await call('/api/execution/status')).body.repository, null);
});

test('a judge approves and delivers without a key, and replay returns the identical receipt', async (t) => {
  const { call } = await fixture(t);
  const status = (await call('/api/execution/status')).body;
  assert.equal(status.liveJudge, true);
  assert.deepEqual(status.destination, { kind: 'webhook', label: 'Built-in sandbox receiver' });
  assert.equal((await call('/api/health')).body.liveJudge, true);

  const evidence = fixtureEvidence('Priya will send the release notes by Friday.');
  assert.equal((await call('/api/execution/approve', evidence, '')).status, 400);
  const approval = await call('/api/execution/approve', evidence);
  assert.equal(approval.status, 200, JSON.stringify(approval.body));
  assert.equal(approval.body.challenge.status, 'clear');
  assert.equal(approval.body.policy.length, 11);

  const receipt = await call('/api/execution/' + approval.body.id, {});
  assert.equal(receipt.status, 201, JSON.stringify(receipt.body));
  assert.equal(receipt.body.operator, 'Judge Ada');
  assert.deepEqual(receipt.body.destination, { kind: 'webhook', label: 'Built-in sandbox receiver' });
  assert.ok(receipt.body.policy.every(({ passed }) => passed));
  assert.equal(receipt.body.issueUrl, origin + receiverPath + '/' + approval.body.id);
  assert.equal(receipt.body.notes, undefined);

  const replay = await call('/api/execution/' + approval.body.id, {});
  assert.equal(replay.status, 200);
  assert.deepEqual(replay.body, receipt.body);

  const record = await call(receiverPath + '/' + approval.body.id);
  assert.equal(record.status, 200);
  assert.equal(record.body.owner, 'Priya');
  assert.equal(record.body.quote, 'Priya will send the release notes by Friday.');
  assert.equal(record.body.signature, 'HMAC-SHA256 verified on receipt');
  assert.equal((await call(receiverPath + '/unknown-id')).status, 404);
});

test('counter-evidence from a challenger holds the action and nothing is delivered', async (t) => {
  const notes = 'Priya will send the release notes by Friday.\nActually, cancel the release notes.';
  const objector = {
    name: 'Objecting fixture',
    async generate() {
      return { counterEvidence: [{ quote: 'Actually, cancel the release notes.', relation: 'cancels' }] };
    },
  };
  const { call } = await fixture(t, liveEnv, { b: objector });
  const evidence = fixtureEvidence('Priya will send the release notes by Friday.', notes);
  const approval = await call('/api/execution/approve', evidence);
  assert.equal(approval.status, 409);
  assert.equal(approval.body.challenge.status, 'hold');
  assert.equal(approval.body.id, undefined);
});

test('live deliveries are capped per client per hour', async (t) => {
  const { call } = await fixture(t, { ...liveEnv, LIVE_JUDGE_WRITES_PER_HOUR: '1' });
  const first = await call('/api/execution/approve', fixtureEvidence('Priya will send the release notes by Friday.'));
  const second = await call('/api/execution/approve', fixtureEvidence('Omar will book the lab by Monday.'));
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal((await call('/api/execution/' + first.body.id, {})).status, 201);
  const limited = await call('/api/execution/' + second.body.id, {});
  assert.equal(limited.status, 429);
  assert.match(limited.body.error, /live demo write limit/);
});

test('the sandbox receiver refuses other URLs, bad signatures and stale timestamps', async () => {
  const receiver = sandboxReceiver({ secret: 's'.repeat(64), origin });
  await assert.rejects(receiver.deliver('https://api.github.com/repos/a/b/issues', { method: 'POST' }));
  const headers = {
    'Idempotency-Key': '00000000-0000-4000-8000-000000000000',
    'X-TraceHandoff-Timestamp': String(Math.floor(Date.now() / 1000)),
    'X-TraceHandoff-Signature': 'sha256=' + '0'.repeat(64),
  };
  const forged = await receiver.deliver(origin + receiverPath, { method: 'POST', headers, body: '{}' });
  assert.equal(forged.status, 401);
  const stale = await receiver.deliver(origin + receiverPath, {
    method: 'POST', headers: { ...headers, 'X-TraceHandoff-Timestamp': '1000' }, body: '{}',
  });
  assert.equal(stale.status, 401);
  assert.equal(receiver.deliveries.size, 0);
});

test('a model quote without its speaker label is widened to the whole source line', async (t) => {
  const { call } = await fixture(t);
  const notes = 'Lena: Omar will book the robotics lab by Monday.\nOmar: Sounds good.';
  const quote = 'Omar will book the robotics lab by Monday.';
  const base = {
    notes, quote, start: notes.indexOf(quote), taskSpan: 'book the robotics lab', ownerSpan: 'Omar',
    dueSpan: 'Monday', participants: ['Lena', 'Omar'], meetingDate: '2026-12-23', confirmed: true,
  };
  const review = await call('/api/execution/approve', base);
  assert.equal(review.status, 409, JSON.stringify(review.body));
  const approval = await call('/api/execution/approve', {
    ...base,
    acknowledged: review.body.mentions.map(({ start }) => start),
    laterContextHash: review.body.laterContext.hash,
  });
  assert.equal(approval.status, 200, JSON.stringify(approval.body));
  assert.equal(approval.body.action.quote, 'Lena: ' + quote);
  const receipt = await call('/api/execution/' + approval.body.id, {});
  assert.equal(receipt.status, 201);
  assert.ok(receipt.body.policy.every(({ passed }) => passed));
  // A quote at the wrong offset is not widened.
  assert.equal((await call('/api/execution/approve', { ...base, start: 3 })).status, 422);
});

test('live visitors work in separate workspaces and need a session ID', async (t) => {
  const { call } = await fixture(t);
  const a = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const b = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const held = fixtureEvidence('Priya will send the release notes by Friday.');
  assert.equal((await call('/api/execution/approve', held, 'Judge Ada', '')).status, 400);
  const first = await call('/api/execution/approve', held, 'Judge Ada', a);
  assert.equal(first.status, 200);
  // The same notes from another visitor are new work, not a match against visitor A.
  const second = await call('/api/execution/approve', held, 'Judge Bo', b);
  assert.equal(second.status, 200, JSON.stringify(second.body));
  assert.notEqual(second.body.commitmentId, first.body.commitmentId);
  // Visitor B cannot read or recheck visitor A's commitment.
  assert.equal((await call('/api/execution/commitments/' + first.body.commitmentId, undefined, 'Judge Bo', b)).status, 404);
  const watch = await call('/api/execution/watch', { notes: 'Priya: hi', commitmentIds: [first.body.commitmentId] }, 'Judge Bo', b);
  assert.equal(watch.body.results[0].outcome, 'not-found');
  // Visitor A repeating the same approval reuses its own approval.
  assert.equal((await call('/api/execution/approve', held, 'Judge Ada', a)).status, 200);
});
