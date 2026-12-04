import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fixtureEvidence } from '../evaluation/scripted-approval.mjs';

const fixtureServer = `
import {createServer} from './server.mjs';
import {appendFile,readFile} from 'node:fs/promises';
const issueRequest = async (_url,{method,body}) => {
  if (method === 'POST') {
    await appendFile(process.env.SYNTHETIC_ISSUES,body + '\\n');
    const saved = JSON.parse(body);
    if (saved.title.includes('lost response')) throw new Error('Synthetic gateway failure');
    return Response.json({number:1},{status:201});
  }
  const last = (await readFile(process.env.SYNTHETIC_ISSUES,'utf8')).trim().split('\\n').at(-1);
  return Response.json({number:2,...JSON.parse(last)});
};
const agentModel = {name:'Persistence fixture',async generate() { return {counterEvidence:[]}; }};
const server = createServer({issueRequest,agentModel,challengerModelB:{...agentModel,name:'Persistence B'}}).listen(0,'127.0.0.1');
server.on('listening',() => console.log(server.address().port));
`;

test(
  'commitment, approvals, in-flight claim and receipt survive process replacement',
  { timeout: 20000 },
  async () => {
    const dir = await mkdtemp(join(tmpdir(), 'tracehandoff-restart-'));
    const env = {
      PATH: process.env.PATH,
      ISSUE_REPOSITORY: 'example/sandbox',
      ISSUE_TOKEN: 'stub-only',
      WORKSPACE_KEY: 'synthetic-operator-key-32-characters',
      EXECUTION_DB: join(dir, 'state.sqlite'),
      SYNTHETIC_ISSUES: join(dir, 'issues.jsonl'),
    };
    let child;
    async function stop() {
      if (!child || child.exitCode !== null) return;
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }
    async function start() {
      child = spawn(process.execPath, ['--input-type=module', '-e', fixtureServer], {
        cwd: new URL('../', import.meta.url),
        env,
        stdio: ['ignore', 'pipe', 'inherit'],
      });
      const output = createInterface({ input: child.stdout });
      const port = await Promise.race([
        once(output, 'line').then(([line]) => Number(line)),
        once(child, 'exit').then(() => {
          throw new Error('Fixture server exited before starting');
        }),
      ]);
      return async (path, body, status = 200) => {
        const response = await fetch('http://127.0.0.1:' + port + '/api/execution/' + path, {
          headers: {
            'Content-Type': 'application/json',
            'X-Workspace-Key': env.WORKSPACE_KEY,
            'X-Operator': 'Fixture operator',
          },
          ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
        });
        const result = await response.json();
        assert.equal(response.status, status, JSON.stringify(result));
        return result;
      };
    }
    const evidence = fixtureEvidence;
    try {
      let request = await start();
      const first = evidence('Priya will send the accessibility checklist by Friday.');
      const second = evidence('Ravi will send the accessibility checklist by Monday.');
      const other = evidence('Ravi will prepare the lost response exercise by Monday.');
      const approved = await request('approve', first);
      assert.notEqual(approved.commitmentId, approved.sourceHash);
      const choices = await request('approve', second, 409);
      assert.equal(choices.candidates[0].quote, first.quote);
      const link = {
        intent: 'link',
        id: approved.commitmentId,
        version: approved.version,
        revision: choices.revision,
      };
      const latest = await request('approve', { ...second, identity: link });
      assert.equal(latest.commitmentId, approved.commitmentId);
      assert.equal(latest.version, 3);
      await request('approve', { ...first, identity: link }, 409);
      await request(approved.id, {}, 409);
      const receipt = await request(latest.id, {}, 201);
      const claimed = await request('approve', other);
      await request(claimed.id, {}, 502);
      await stop();
      request = await start();

      const history = await request('commitments/' + approved.commitmentId);
      assert.deepEqual(
        history.events.map(({ version, status }) => [version, status]),
        [
          [1, 'approved'],
          [2, 'hold'],
          [3, 'approved'],
          [4, 'executed'],
        ],
      );
      assert.deepEqual(await request(latest.id, {}), receipt);
      await request(approved.id, {}, 409);
      const repeated = evidence(second.quote, 'Follow-up meeting.\n' + second.quote);
      const match = await request('approve', repeated, 409);
      const replay = await request('approve', {
        ...repeated,
        identity: {
          intent: 'link',
          id: match.candidates[0].id,
          version: history.version,
          revision: match.revision,
        },
      });
      assert.deepEqual(replay.receipt, receipt);
      assert.deepEqual((await request('approve', latest && second)).receipt, receipt);
      await request(claimed.id, {}, 409);
      assert.equal((await request(claimed.id + '/reconcile', { number: 2 })).reconciled, true);
      const { readFile } = await import('node:fs/promises');
      assert.equal((await readFile(env.SYNTHETIC_ISSUES, 'utf8')).trim().split('\n').length, 2);
    } finally {
      await stop();
      await rm(dir, { recursive: true });
    }
  },
);
