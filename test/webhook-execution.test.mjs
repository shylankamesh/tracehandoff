import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createServer } from '../server.mjs';
import { fixtureEvidence, clearChallenger } from '../evaluation/scripted-approval.mjs';

const secret = 'synthetic-signed-delivery-key-not-secret';
const operatorKey = 'synthetic-delivery-operator-key';
const endpoint = 'https://handoff.example.test/commitments';

function receiver(failures) {
  const deliveries = new Map();
  let posts = 0;
  const request = async (url, { method, headers, body = '' }) => {
    assert.equal(url, endpoint);
    const id = headers['Idempotency-Key'];
    const time = headers['X-TraceHandoff-Timestamp'];
    assert.ok(Math.abs(Date.now() / 1000 - Number(time)) < 30);
    const signature = createHmac('sha256', secret)
      .update([time, method, '/commitments', id, body].join('\n')).digest('hex');
    assert.equal(headers['X-TraceHandoff-Signature'], 'sha256=' + signature);
    let saved = deliveries.get(id);
    if (method === 'POST') {
      posts++;
      const item = JSON.parse(body);
      assert.equal(item.id, id);
      assert.equal(typeof item.quote, 'string');
      if (!saved) {
        saved = { id, url: endpoint + '/' + id };
        deliveries.set(id, saved);
      }
      if (failures-- > 0) throw new Error('Synthetic lost response');
    }
    return saved ? Response.json(saved, {
      status: method === 'POST' && posts === 1 ? 201 : 200,
      headers: { 'Idempotency-Key': id },
    }) : new Response(null, { status: 404 });
  };
  return { request, deliveries, posts: () => posts };
}

async function start(t, request, config = {}) {
  const server = createServer({
    agentModel: clearChallenger,
    challengerModelB: { ...clearChallenger, name: 'Second fixture' },
    issueRequest: request,
    env: {
      EXECUTION_DESTINATION: 'webhook', EXECUTION_WEBHOOK_URL: endpoint,
      EXECUTION_WEBHOOK_SECRET: secret, EXECUTION_DB: ':memory:', WORKSPACE_KEY: operatorKey, ...config,
    },
  }).listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  return async (path, payload) => {
    const res = await fetch('http://127.0.0.1:' + server.address().port + '/api/execution/' + path, {
      headers: { 'Content-Type': 'application/json', 'X-Workspace-Key': operatorKey, 'X-Operator': 'Fixture operator' },
      ...(payload === undefined ? {} : { method: 'POST', body: JSON.stringify(payload) }),
    });
    return { code: res.status, result: await res.json() };
  };
}

const task = fixtureEvidence('Mira will calibrate the spring gauge by Friday.');

test('signed webhook retries with one idempotency key and replay skips delivery', async t => {
  const mock = receiver(1);
  const api = await start(t, mock.request);
  assert.deepEqual((await api('status')).result.destination, { kind: 'webhook', label: 'https://handoff.example.test' });
  const approved = await api('approve', task);
  assert.equal(approved.code, 200);
  const id = approved.result.id;
  const execution = await api(id, {});
  assert.equal(execution.code, 201);
  assert.equal(execution.result.issueUrl, endpoint + '/' + id);
  assert.deepEqual(await api(id, {}), { code: 200, result: execution.result });
  assert.equal(mock.deliveries.size, 1);
  assert.equal(mock.posts(), 2);
});

test('lost webhook response preserves the claim and reconciles via a read-only lookup', async t => {
  const mock = receiver(2);
  const api = await start(t, mock.request);
  const id = (await api('approve', task)).result.id;
  assert.equal((await api(id, {})).code, 502);
  assert.equal((await api(id, {})).code, 409);
  const receipt = await api(id + '/reconcile', {});
  assert.equal(receipt.code, 200);
  assert.equal(receipt.result.reconciled, true);
  assert.deepEqual(await api(id, {}), receipt);
  assert.equal(mock.posts(), 2);
  assert.equal(mock.deliveries.size, 1);
});

test('an approval is held when the configured webhook URL changes', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'tracehandoff-webhook-'));
  const path = join(dir, 'workspace.sqlite');
  const mock = receiver(0);
  const original = await start(t, mock.request, { EXECUTION_DB: path });
  const changed = await start(t, mock.request, { EXECUTION_DB: path, EXECUTION_WEBHOOK_URL: endpoint + '/other' });
  const id = (await original('approve', task)).result.id;
  assert.equal((await changed(id, {})).code, 409);
  assert.equal(mock.posts(), 0);
  t.after(() => rm(dir, { recursive: true, force: true }).catch(() => {}));
});
