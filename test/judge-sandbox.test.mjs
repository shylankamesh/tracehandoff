import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
import { createServer } from '../server.mjs';
import { judgeQuota, judgeRepository, sqliteJudgeQuotaSchema } from '../judge-sandbox.mjs';
import { clearChallenger, fixtureEvidence } from '../evaluation/scripted-approval.mjs';

const judgeKey = 'a-long-fixture-judge-key-only';
const origin = 'https://judge-sandbox---tracehandoff-fixture-el.a.run.app';
const config = {
  ISSUE_REPOSITORY: judgeRepository,
  ISSUE_TOKEN: 'mock-token',
  WORKSPACE_KEY: 'a-different-workspace-fixture-key',
  EXECUTION_DB: ':memory:',
  JUDGE_SANDBOX: 'true',
  JUDGE_EVALUATION_SHA256: 'd'.repeat(64),
  JUDGE_KEY: judgeKey,
  JUDGE_RECEIPT_ORIGIN: origin,
  K_SERVICE: 'tracehandoff',
  K_REVISION: 'tracehandoff-judge-001',
  JUDGE_REVISION: 'tracehandoff-judge-001',
};

async function fixture(t, env, issueRequest) {
  const server = createServer({
    env,
    issueRequest,
    agentModel: clearChallenger,
    challengerModelB: { ...clearChallenger, name: 'Second fixture' },
  }).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api/execution/';
  return {
    get: (path) => fetch(base + path),
    post: (path, body, headers = {}) => fetch(base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Judge-Key': judgeKey, 'X-Operator': 'Judge', ...headers },
      body: JSON.stringify(body),
    }),
  };
}

test('the proposed public repository fails closed without a pinned judge revision and evaluation digest', async (t) => {
  for (const overrides of [{ JUDGE_SANDBOX: '' }, { JUDGE_EVALUATION_SHA256: '' }, { JUDGE_REVISION: 'other' }]) {
    const client = await fixture(t, { ...config, ...overrides });
    assert.deepEqual(await (await client.get('status')).json(), { repository: null });
    assert.equal((await client.post('approve', {})).status, 503);
  }
});

test('judge writes require public consent and replay one mock issue with a sanitized public receipt', async (t) => {
  const posts = [];
  const client = await fixture(t, config, async (url, options) => {
    assert.equal(url, 'https://api.github.com/repos/' + judgeRepository + '/issues');
    posts.push(JSON.parse(options.body));
    return Response.json({ number: 12 }, { status: 201 });
  });
  const quote = 'Priya will prepare the budget report by Friday.';
  const body = fixtureEvidence(quote);
  assert.equal((await client.post('approve', body, { 'X-Judge-Key': '' })).status, 401);
  assert.equal((await client.post('approve', body, { 'X-Operator': 'Other' })).status, 400);
  assert.equal((await client.post('approve', body)).status, 400);
  const approval = await client.post('approve', { ...body, publishEvidence: true });
  assert.equal(approval.status, 200);
  const { id } = await approval.json();
  assert.equal((await client.get('receipt/' + id)).status, 404);
  const creation = await client.post(id, {});
  assert.equal(creation.status, 201);
  const receipt = await creation.json();
  const replay = await client.post(id, {});
  assert.equal(replay.status, 200);
  assert.deepEqual(await replay.json(), receipt);
  const repeatedApproval = await client.post('approve', { ...body, publishEvidence: true });
  assert.equal((await repeatedApproval.json()).id, id);
  assert.equal(posts.length, 1);
  assert.match(posts[0].title, /^\[TraceHandoff judge sandbox\] /);
  assert.ok(posts[0].body.includes(origin + '/api/execution/receipt/' + id));
  const published = await (await client.get('receipt/' + id)).json();
  assert.equal(published.issueUrl, receipt.issueUrl);
  assert.equal(published.evaluationSha256, config.JUDGE_EVALUATION_SHA256);
  assert.ok(!JSON.stringify(published).includes(quote));
  assert.ok(published.policy.every((check) => check.passed));
});

test('judge claims are capped per client per rolling hour and globally per UTC day', async () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(sqliteJudgeQuotaSchema);
    const reserve = judgeQuota(db);
    const noon = Date.UTC(2026, 11, 2, 12);
    for (let i = 0; i < 3; i++) assert.equal(await reserve('a' + i, 'client-a', noon), true);
    assert.equal(await reserve('a3', 'client-a', noon + 5), false);
    for (let i = 3; i < 20; i++) assert.equal(await reserve('b' + i, 'new-client-' + i, noon), true);
    assert.equal(await reserve('overflow', 'brand-new-client', noon), false);
    assert.equal(await reserve('tomorrow', 'client-a', noon + 86400000), true);
  } finally {
    db.close();
  }
});
