import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {createServer} from '../server.mjs';
import {verify} from '../verify.mjs';
import {relatedActions,statusChanges,snapshotMeeting,readHistory,writeHistory} from '../public/history.js';

test('explicit evidence distinguishes the assignee from another name in the excerpt', () => {
  const notes = 'Priya will send the draft to Ravi by Friday.';
  const {accepted:[item]} = verify(notes,[{kind:'action',title:'Send draft',quote:notes,owner:'Ravi',due:'Friday'}]);
  assert.equal(item.owner,'');
  assert.deepEqual(item.verification.fields.owner,{status:'contradicted',quote:'Priya'});
  assert.equal(item.verification.fields.deadline.quote,'Friday');
});

test('ambiguous repeated excerpts require more context', () => {
  const quote = 'Mina will book the lab.';
  const {rejected} = verify(quote + '\n' + quote,[{kind:'action',title:'Book lab',quote}]);
  assert.equal(rejected[0].reason,'ambiguous-quote');
});

test('saved handoffs round-trip and surface a possible reassignment without overwriting evidence', async () => {
  const notes = 'Ravi will send the accessibility checklist by Friday.';
  const first = {kind:'action',title:'Send accessibility checklist',quote:notes,owner:'Ravi',due:'Friday',start:0,end:notes.length};
  const entry = await snapshotMeeting(notes,[first],'Design review','2026-12-02');
  const store = new Map();
  const storage = {getItem:(key) => store.get(key),setItem:(key,value) => store.set(key,value)};
  writeHistory(storage,[entry]);
  const saved = readHistory(storage);
  const current = {...first,title:'Send the accessibility checklist',owner:'Priya',due:'Monday'};
  assert.equal(relatedActions(current,saved)[0].past.owner,'Ravi');
  const [change] = statusChanges('Accessibility checklist is temporarily suspended.',saved);
  assert.equal(change.status,'suspended');
  assert.equal(change.past.quote,notes);
  assert.equal(statusChanges('If necessary, accessibility checklist is suspended.',saved).length,0);
  assert.equal(saved[0].sourceHash,createHash('sha256').update(notes).digest('hex'));
});

test('GitHub execution requires operator approval, rejects ambiguous evidence and reuses a durable receipt', async (t) => {
  const dir = await mkdtemp(join(tmpdir(),'tracehandoff-execution-'));
  t.after(async () => {
    // SQLite keeps a file handle for the lifetime of this test process on Windows.
    try { await rm(dir,{recursive:true}); } catch (error) { if (error.code !== 'EBUSY') throw error; }
  });
  const env = {ISSUE_REPOSITORY:'example/team',ISSUE_TOKEN:'fixture-token',
    WORKSPACE_KEY:'test-fixture-key-32-characters',EXECUTION_DB:join(dir,'audit.sqlite')};
  const calls = [];
  const server = createServer({env,issueRequest:async (url,options) => {
    calls.push({url,body:JSON.parse(options.body)});
    return new Response(JSON.stringify({number:42}),{status:201});
  }}).listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(() => server.close());
  const endpoint = 'http://127.0.0.1:' + server.address().port + '/api/execution/';
  const post = (path,body,key = env.WORKSPACE_KEY) => fetch(endpoint + path,{
    method:'POST',headers:{'Content-Type':'application/json','X-Workspace-Key':key},body:JSON.stringify(body)
  });
  const quote = 'Priya will send the accessibility checklist by Friday.';
  assert.equal((await post('approve',{notes:quote,quote},'incorrect')).status,401);
  assert.equal((await post('missing',{})).status,404);
  assert.equal((await post('approve',{notes:'If approved, ' + quote,quote})).status,422);
  assert.equal(calls.length,0);
  const approved = await (await post('approve',{notes:quote,quote,title:'Fabricated title'})).json();
  const duplicate = await (await post('approve',{notes:quote,quote})).json();
  assert.equal(approved.id,duplicate.id);
  const result = await (await post(approved.id,{})).json();
  const replay = await (await post(approved.id,{})).json();
  assert.deepEqual(replay,result);
  assert.equal(result.issueUrl,'https://github.com/example/team/issues/42');
  assert.equal(calls[0].body.title,quote);
  assert.equal(calls.length,1);
});
