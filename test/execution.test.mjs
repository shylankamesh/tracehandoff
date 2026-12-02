import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {createServer} from '../server.mjs';
import {verify} from '../verify.mjs';
import {runAgent} from '../agent.mjs';
import {relatedActions,statusChanges,snapshotMeeting,readHistory,writeHistory} from '../public/history.js';

test('explicit evidence distinguishes the assignee from another name in the excerpt', () => {
  const notes = 'Priya will send the draft to Ravi by Friday.';
  const {accepted:[item]} = verify(notes,[{kind:'action',title:'Send draft',quote:notes,owner:'Ravi',due:'Friday'}]);
  assert.equal(item.owner,'Priya');
  assert.deepEqual(item.verification.fields.owner,{status:'contradicted',quote:'Priya',proposed:'Ravi'});
  assert.equal(item.verification.fields.deadline.quote,'Friday');
});

test('ambiguous repeated excerpts require more context', () => {
  const quote = 'Mina will book the lab.';
  const {rejected} = verify(quote + '\n' + quote,[{kind:'action',title:'Book lab',quote}]);
  assert.equal(rejected[0].reason,'ambiguous-quote');
});

test('category conflicts move to the trace and the explicit question is recovered', async () => {
  const notes = 'Who will check the figures?';
  const model = {name:'Scripted',async generate() {
    return {items:[{kind:'decision',title:'Check figures',quote:notes,owner:'',due:''}]};
  }};
  const report = await runAgent(notes,model);
  assert.equal(report.rejected[0].reason,'category-conflict');
  assert.equal(report.rejected[0].expectedKind,'question');
  assert.equal(report.items[0].kind,'question');
  assert.equal(report.items[0].verification.category,'supported');
});

test('the server limits model work to four concurrent extractions and recovers after release', async (t) => {
  const started = Promise.withResolvers();
  const release = Promise.withResolvers();
  let active = 0;
  const agentModel = {name:'Concurrency fixture',async generate() {
    if (++active === 4) started.resolve();
    await release.promise;
    active--;
    return {items:[]};
  }};
  const server = createServer({agentModel,env:{}}).listen(0,'127.0.0.1');
  t.after(() => { release.resolve(); server.close(); });
  await once(server,'listening');
  const post = () => fetch('http://127.0.0.1:' + server.address().port + '/api/extract',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({notes:'The meeting ended at noon.'})
  });
  const running = Array.from({length:4},post);
  await started.promise;
  assert.equal((await post()).status,429);
  release.resolve();
  assert.deepEqual((await Promise.all(running)).map((res) => res.status),[200,200,200,200]);
  assert.equal((await post()).status,200);
});

test('a real quote cannot authorize an invented title and only one compatible repetition survives', () => {
  const quote = 'Priya will prepare the budget report by Friday.';
  const notes = 'If the treasurer approves, ' + quote + '\n' + quote;
  const {accepted:[item],rejected} = verify(notes,[{kind:'action',title:'Approve the ₹10 lakh budget',quote,owner:'Priya',due:'Friday'}]);
  assert.equal(rejected.length,0);
  assert.equal(item.title,quote);
  assert.equal(item.start,notes.lastIndexOf(quote));
  assert.equal(item.verification.claim.replaced,true);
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
  const oldLogin = {kind:'action',title:'Ravi will build the login module.',owner:'Ravi'};
  const newLogin = {title:'Priya will take over authentication development.',owner:'Priya'};
  assert.equal(relatedActions(newLogin,[{items:[oldLogin]}])[0].past,oldLogin);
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

  const nextQuote = 'Ravi will review the budget report by Friday.';
  const pending = await (await post('approve',{notes:nextQuote,quote:nextQuote})).json();
  assert.equal((await post(pending.id + '/revoke',{},'incorrect')).status,401);
  assert.equal((await post(pending.id + '/revoke',{})).status,200);
  assert.equal((await post(pending.id,{})).status,409);
  assert.equal((await post('approve',{notes:nextQuote,quote:nextQuote})).status,409);
  assert.equal(calls.length,1);

  const newQuote = 'Mina will finish the report by Friday.';
  const expiring = await (await post('approve',{notes:newQuote,quote:newQuote})).json();
  const {DatabaseSync} = await import('node:sqlite');
  const db = new DatabaseSync(env.EXECUTION_DB);
  db.prepare("UPDATE approvals SET details = json_set(details, '$.expiresAt', ?) WHERE id = ?")
    .run('2000-01-01T00:00:00.000Z',expiring.id);
  db.close();
  assert.equal((await post(expiring.id,{})).status,410);
  const renewed = await (await post('approve',{notes:newQuote,quote:newQuote})).json();
  assert.notEqual(renewed.id,expiring.id);
  assert.equal((await post(expiring.id,{})).status,404);
  assert.equal(calls.length,1);
});
