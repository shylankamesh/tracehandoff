import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import pg from 'pg';
import { createServer } from '../server.mjs';
import { fixtureEvidence } from '../evaluation/scripted-approval.mjs';

const databaseUrl = process.env.TEST_EXECUTION_DATABASE_URL;
const key = 'synthetic-supersession-operator-key';

for (const backend of ['sqlite', 'postgres']) {
  for (const outcome of ['clear', 'hold']) {
    test(backend + ' revokes the old approval before the replacement challenge: ' + outcome, {
      skip: backend === 'postgres' && !databaseUrl,
      timeout: 20000,
    }, async t => {
      const schema = 'supersession_' + randomUUID().replaceAll('-', '');
      const admin = backend === 'postgres' ? new pg.Client({ connectionString: databaseUrl }) : null;
      if (admin) {
        await admin.connect();
        await admin.query('CREATE SCHEMA "' + schema + '"');
      }
      const started = Promise.withResolvers();
      const pending = Promise.withResolvers();
      let writes = 0;
      const original = fixtureEvidence('Priya will prepare the budget report by Friday.');
      const unrelated = fixtureEvidence('Ravi will polish the telescope mirror by Friday.');
      const quote = 'Mina will prepare the budget report by Monday.';
      const cancellation = 'The budget report is cancelled.';
      const replacement = fixtureEvidence(quote, outcome === 'hold' ? quote + '\n' + cancellation : quote);
      const model = {
        name: 'Deferred first model',
        async generate({ user }) {
          if (JSON.parse(user).notes !== replacement.notes) return { counterEvidence: [] };
          started.resolve();
          return pending.promise;
        },
      };
      const app = createServer({
        agentModel: model,
        challengerModelB: { ...model, name: 'Deferred second model' },
        issueRequest: async () => Response.json({ number: ++writes }, { status: 201 }),
        env: {
          ISSUE_REPOSITORY: 'example/supersession', ISSUE_TOKEN: 'mock-only', WORKSPACE_KEY: key,
          ...(admin ? {
            EXECUTION_STORE: 'postgres', EXECUTION_DATABASE_URL: databaseUrl, EXECUTION_DATABASE_SCHEMA: schema,
          } : { EXECUTION_DB: ':memory:' }),
        },
      });
      const server = app.listen(0, '127.0.0.1');
      t.after(async () => {
        pending.resolve({ counterEvidence: [] });
        await new Promise(resolve => server.close(resolve));
        await app.locals.closeExecution();
        if (admin) {
          try { await admin.query('DROP SCHEMA "' + schema + '" CASCADE'); }
          finally { await admin.end(); }
        }
      });
      await once(server, 'listening');
      const request = async (path, body) => {
        const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/execution/' + path, {
          headers: { 'Content-Type': 'application/json', 'X-Workspace-Key': key, 'X-Operator': 'Fixture operator' },
          ...(body !== undefined ? { method: 'POST', body: JSON.stringify(body) } : {}),
        });
        return { status: response.status, body: await response.json() };
      };
      const old = await request('approve', original);
      const other = await request('approve', unrelated);
      assert.equal(old.status, 200);
      assert.equal(other.status, 200);
      const choices = await request('approve', replacement);
      assert.equal(choices.status, 409);
      const linked = request('approve', { ...replacement, identity: {
        intent: 'link', id: old.body.commitmentId, version: old.body.version, revision: choices.body.revision,
      } });
      await started.promise;
      const blocked = await request(old.body.id, {});
      assert.equal(blocked.status, 409);
      assert.match(blocked.body.error, /revoked/);
      assert.equal(writes, 0);
      const path = 'commitments/' + old.body.commitmentId;
      const during = await request(path);
      assert.equal(during.body.status, 'hold');
      assert.equal(during.body.events.at(-1).evidence.reason, 'superseded-pending-review');
      assert.equal((await request('commitments/' + other.body.commitmentId)).body.status, 'approved');
      pending.resolve({ counterEvidence: outcome === 'hold' ? [{ quote: cancellation, relation: 'cancels' }] : [] });
      const reviewed = await linked;
      assert.equal((await request(old.body.id, {})).status, 409);
      if (outcome === 'clear') {
        assert.equal(reviewed.status, 200, JSON.stringify(reviewed.body));
        assert.notEqual(reviewed.body.id, old.body.id);
        assert.equal((await request(reviewed.body.id, {})).status, 201);
        assert.equal(writes, 1);
      } else {
        assert.equal(reviewed.status, 409);
        assert.equal(reviewed.body.challenge.status, 'hold');
        assert.equal(reviewed.body.id, undefined);
        assert.equal((await request(path)).body.status, 'hold');
        assert.equal(writes, 0);
      }
    });
  }
}
