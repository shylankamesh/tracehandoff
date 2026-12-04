import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createInterface } from 'node:readline';
import { setTimeout as pause } from 'node:timers/promises';
import pg from 'pg';
import { fixtureEvidence } from '../evaluation/scripted-approval.mjs';

const databaseUrl = process.env.TEST_EXECUTION_DATABASE_URL;
const serverScript = `
import {createServer} from './server.mjs';
const agentModel = {name:'Storage A', async generate() { return {counterEvidence:[]}; }};
const issueRequest = (_url, {method, body}) => fetch(process.env.FIXTURE_DESTINATION, {method,body});
const server = createServer({agentModel, challengerModelB:{...agentModel,name:'Storage B'},issueRequest})
  .listen(0,'127.0.0.1', () => console.log(server.address().port));
`;
const operatorKey = 'synthetic-postgres-concurrency-key';

test('two application processes claim one PostgreSQL write and replay one durable receipt', {
  skip: databaseUrl ? false : 'TEST_EXECUTION_DATABASE_URL is required',
  timeout: 30000,
}, async (t) => {
  const schema = 'execution_test_' + randomUUID().replaceAll('-', '');
  const admin = new pg.Client({ connectionString: databaseUrl, connectionTimeoutMillis: 4000 });
  await admin.connect();
  try {
    await admin.query('CREATE SCHEMA "' + schema + '"');
    let posts = 0;
    const destination = createServer(async (req, res) => {
      for await (const _chunk of req) {}
      assert.equal(req.method, 'POST');
      posts++;
      await pause(650);
      res.writeHead(201, { 'Content-Type': 'application/json' }).end(JSON.stringify({ number: 31 }));
    }).listen(0, '127.0.0.1');
    t.after(() => new Promise(resolve => destination.close(resolve)));
    await once(destination, 'listening');

    async function startWorker() {
      const child = spawn(process.execPath, ['--input-type=module', '-e', serverScript], {
        cwd: new URL('../', import.meta.url),
        env: {
          PATH: process.env.PATH,
          ISSUE_REPOSITORY: 'example/storage-test',
          ISSUE_TOKEN: 'fixture-only',
          WORKSPACE_KEY: operatorKey,
          EXECUTION_STORE: 'postgres',
          EXECUTION_DATABASE_URL: databaseUrl,
          EXECUTION_DATABASE_SCHEMA: schema,
          DAILY_MODEL_RUNS: '4',
          RATE_LIMIT: '24',
          FIXTURE_DESTINATION: 'http://127.0.0.1:' + destination.address().port,
        },
        stdio: ['ignore', 'pipe', 'inherit'],
      });
      const exited = once(child, 'exit');
      async function stop() {
        child.kill();
        await exited;
      }
      t.after(stop);
      const output = createInterface({ input: child.stdout });
      const port = await Promise.race([
        once(output, 'line').then(([line]) => Number(line)),
        exited.then(() => { throw new Error('Execution worker exited before listening.'); }),
      ]);
      const base = 'http://127.0.0.1:' + port + '/api/';
      const health = await fetch(base + 'health').then(response => response.json());
      assert.equal(health.executionEnabled, true);
      return {
        stop,
        async request(path, body) {
          const response = await fetch(base + 'execution/' + path, {
            headers: { 'X-Workspace-Key': operatorKey, 'X-Operator': 'Fixture operator', 'Content-Type': 'application/json' },
            ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
          });
          return { status: response.status, body: await response.json() };
        },
      };
    }

    const [a, b] = await Promise.all([startWorker(), startWorker()]);
    const first = await a.request('approve', fixtureEvidence('Priya will calibrate the telescope by Friday.'));
    assert.equal(first.status, 200, JSON.stringify(first.body));
    const changed = fixtureEvidence('Ravi will calibrate the telescope by Monday.');
    const candidates = await b.request('approve', changed);
    assert.equal(candidates.status, 409);
    const latest = await b.request('approve', { ...changed, identity: {
      intent: 'link', id: first.body.commitmentId, version: first.body.version, revision: candidates.body.revision,
    } });
    assert.equal(latest.status, 200, JSON.stringify(latest.body));
    assert.equal(latest.body.version, 3);
    assert.equal((await a.request(first.body.id, {})).status, 409);

    const results = await Promise.all(Array.from({ length: 12 }, (_, index) =>
      (index % 2 ? a : b).request(latest.body.id, {})));
    assert.equal(posts, 1);
    assert.equal(results.filter(result => result.status === 201).length, 1);
    const receipt = results.find(result => result.status === 201).body;
    for (const result of results) {
      assert.ok([200, 201].includes(result.status), JSON.stringify(result.body));
      assert.deepEqual(result.body, receipt);
    }
    await Promise.all([a.stop(), b.stop()]);
    const fresh = await startWorker();
    assert.deepEqual(await fresh.request(latest.body.id, {}), { status: 200, body: receipt });
    const timeline = await fresh.request('commitments/' + first.body.commitmentId);
    assert.deepEqual(timeline.body.events.map(({ version, status }) => [version, status]),
      [[1, 'approved'], [2, 'hold'], [3, 'approved'], [4, 'executed']]);
    const bounded = await fresh.request('approve', fixtureEvidence('Mina will restore the damaged mural by Friday.'));
    assert.equal(bounded.status, 409);
    assert.equal(bounded.body.challenge.status, 'unavailable');
    const another = await startWorker();
    const capacity = await Promise.all(Array.from({ length: 8 }, (_, index) =>
      (index % 2 ? fresh : another).request('approve', {})));
    assert.equal(capacity.filter(result => result.status === 400).length, 6);
    assert.equal(capacity.filter(result => result.status === 429).length, 2);
    assert.equal(posts, 1);
    await Promise.all([fresh.stop(), another.stop()]);
  } finally {
    await admin.query('DROP SCHEMA "' + schema + '" CASCADE');
    await admin.end();
  }
});
