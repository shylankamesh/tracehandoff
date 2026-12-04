import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {build} from 'esbuild';
import {runAgent, proposalSchema, repairSchema} from '../agent.mjs';
import {verify} from '../verify.mjs';
import {groundedAction} from '../src/grounded-action.mjs';
import {draftFollowups} from '../followup-agent.mjs';
import {templateFollowups, checkDraft} from '../followups.mjs';
import {geminiModel, geminiConfigured} from '../providers.mjs';
import {createServer} from '../server.mjs';

const notes = [
  'We decided to keep the workshop on campus.',
  'Mina will book the electronics lab by Friday.',
  'Arjun agreed to draft the attendee checklist.',
  'Maybe we could order a second kit if the budget allows.',
  'Who is bringing the spare batteries?',
  'Action: Print the posters | Owner: Lei | Due: Thursday'
].join('\n');
const proposals = [
  {kind:'decision',title:'Workshop stays on campus',quote:'We decided to keep the workshop on campus.',owner:'',due:''},
  {kind:'action',title:'Book the lab',quote:'Mina will book the electronics lab by Friday.',owner:'Mina',due:'next Monday'},
  {kind:'action',title:'Draft checklist',quote:'Arjun promised to write the attendee checklist.',owner:'Arjun',due:''},
  {kind:'action',title:'Order a second kit',quote:'Maybe we could order a second kit if the budget allows.',owner:'',due:''},
  {kind:'action',title:'Email the sponsors',quote:'Priya will email the sponsors tomorrow.',owner:'Priya',due:'tomorrow'},
  {kind:'decision',title:'Print posters',quote:'Action: Print the posters | Owner: Lei | Due: Thursday',owner:'',due:''}
];
function double(answers) {
  const calls = [];
  return {name:'test-double',label:'Test model',calls,async generate(request) {
    calls.push(request);
    const answer = answers[calls.length - 1];
    if (answer instanceof Error) throw answer;
    return answer;
  }};
}

test('extraction removes an exact trailing deadline from the task before grounding', async () => {
  for (const cue of ['', 'by ', 'before ', 'on ', 'until ', 'no later than ']) {
    const taskSpan = 'calibrate the pressure gauge';
    const dueSpan = 'December 11, 2026';
    const ownerSpan = 'Mina';
    const proposedTask = taskSpan + '  ' + cue + dueSpan + '.';
    const quote = ownerSpan + ' will ' + proposedTask;
    const model = double([{items:[{
      kind:'action', title:quote, quote, owner:ownerSpan, due:dueSpan, taskSpan:proposedTask, ownerSpan, dueSpan,
    }]}]);
    const {items:[item]} = await runAgent(quote, model);
    assert.match(model.calls[0].system, /taskSpan must not include the owner or the deadline\./);
    assert.equal(item.taskSpan, taskSpan);
    const {action, reasons} = groundedAction(quote, {...item, participants:[ownerSpan], meetingDate:'2026-12-04'});
    assert.deepEqual(reasons, []);
    for (const field of Object.values(action.fields)) {
      assert.equal(quote.slice(field.start, field.end), field.quote);
    }
  }
});

test('an interior deadline in the task still fails grounding', async () => {
  const taskSpan = 'publish the December 11, 2026 schedule';
  const dueSpan = 'December 11, 2026';
  const quote = 'Mina will ' + taskSpan + '.';
  const model = double([{items:[{
    kind:'action', title:quote, quote, owner:'Mina', due:dueSpan, taskSpan, ownerSpan:'Mina', dueSpan,
  }]}]);
  const {items:[item]} = await runAgent(quote, model);
  assert.equal(item.taskSpan, taskSpan);
  assert.ok(groundedAction(quote, {...item, participants:['Mina'], meetingDate:'2026-12-04'})
    .reasons.includes('overlapping-fields'));
});

test('verifier grounds quotes, rejects tentative and mislabelled items, and corrects contradicted metadata', () => {
  const {accepted,rejected,cleared} = verify(notes,[...proposals,proposals[0],{kind:'todo'}]);
  assert.deepEqual(accepted.map((item) => item.title),[proposals[0].quote,proposals[1].quote]);
  assert.equal(accepted[1].owner,'Mina');
  assert.equal(accepted[1].due,'Friday');
  assert.equal(cleared,1);
  assert.equal(notes.slice(accepted[1].start,accepted[1].end),accepted[1].quote);
  assert.deepEqual(rejected.map((entry) => entry.reason),
    ['quote-not-found','tentative','quote-not-found','label-conflict','duplicate','invalid']);
  assert.equal(notes.slice(rejected[1].start,rejected[1].end),rejected[1].quote);
});

test('agent rejects excerpts that omit conditions and keeps the next independent commitment', async () => {
  const text = 'If legal approves, Maya will ship on Friday. Ravi will send the checklist today.\n' +
    'Nina will book the lab tomorrow unless the venue changes.';
  const action = (owner, quote) => ({kind:'action',title:quote,quote,owner,due:''});
  const report = await runAgent(text,double([{items:[
    action('Maya','Maya will ship on Friday.'),
    action('Ravi','Ravi will send the checklist today.'),
    action('Nina','Nina will book the lab tomorrow')
  ]}]));
  assert.deepEqual(report.items.map(({owner}) => owner),['Ravi']);
  assert.deepEqual(report.rejected.map(({reason}) => reason),['tentative','tentative']);
  const [maya,nina] = report.rejected;
  assert.equal(maya.modelQuote,'Maya will ship on Friday.');
  assert.equal(maya.quote,'If legal approves, Maya will ship on Friday.');
  assert.equal(nina.quote,'Nina will book the lab tomorrow unless the venue changes.');
  for (const {start,end,quote} of report.rejected) assert.equal(text.slice(start,end),quote);
});

test('agent repairs rejected evidence once, records withdrawals and cross-checks with the rule engine', async () => {
  const model = double([{items:proposals},{repairs:[
    {index:0,quote:'Arjun agreed to draft the attendee checklist.'},{index:1,quote:''}]}]);
  const report = await runAgent(notes,model);
  assert.equal(model.calls.length,2);
  assert.equal(model.calls[0].user,notes);
  assert.equal(model.calls[0].schema,proposalSchema);
  assert.equal(model.calls[1].schema,repairSchema);
  assert.deepEqual(JSON.parse(model.calls[1].user).items.map((item) => item.title),['Draft checklist','Email the sponsors']);
  assert.deepEqual(report.items.map((item) => [item.kind,item.title,item.origin]),[
    ['decision',proposals[0].quote,'Model proposal'],
    ['action',proposals[1].quote,'Model proposal'],
    ['action','Arjun agreed to draft the attendee checklist.','Model proposal · evidence repaired'],
    ['question','Who is bringing the spare batteries?','Rule cross-check'],
    ['action','Print the posters','Rule cross-check']]);
  for (const item of report.items) assert.equal(notes.slice(item.start,item.end),item.quote);
  assert.deepEqual(report.rejected.map((entry) => [entry.title,entry.reason]),[
    ['Order a second kit','tentative'],['Email the sponsors','withdrawn'],['Print posters','label-conflict']]);
  assert.deepEqual(report.trace.map((entry) => entry.step),['Propose','Verify','Repair','Cross-check']);
  assert.match(report.status,/5 proposals for review, 3 rejected/);
});

test('agent survives a failed repair and rejects malformed model output', async () => {
  const report = await runAgent(notes,double([{items:proposals},new Error('timeout')]));
  assert.equal(report.rejected.filter((entry) => entry.reason === 'quote-not-found').length,2);
  assert.match(report.trace[2].detail,/repair request failed/);
  await assert.rejects(runAgent(notes,double([{items:[{kind:'todo'}]}])),/Invalid model output/);
  await assert.rejects(runAgent(notes,double([{nothing:true}])),/Invalid model output/);
});

test('follow-up drafts are checked and replaced when they invent a date or name the wrong person', async () => {
  const approved = [
    {kind:'action',title:'Book the lab',owner:'Mina',due:'Friday'},
    {kind:'action',title:'Draft checklist',owner:'Arjun',due:''},
    {kind:'action',title:'Print the posters',owner:'',due:''},
    {kind:'decision',title:'Workshop stays on campus',owner:'ignored',due:'ignored'}];
  const model = double([{messages:[
    {to:'Mina',text:'Hi Mina, thanks for taking the lab booking. It is due Friday. Shout if that changes.'},
    {to:'Arjun',text:'Hi Arjun, please finish the checklist draft by Wednesday so we can review it.'},
    {to:'Team',text:'Team, we are keeping the workshop on campus. Nobody owns the posters yet.'}]}]);
  const report = await draftFollowups(approved,'Robotics sync',model);
  assert.deepEqual(report.messages.map((message) => [message.to,message.source]),
    [['Mina','model'],['Arjun','template'],['Team','model']]);
  assert.match(report.messages[1].reason,/Wednesday/);
  assert.match(report.messages[1].text,/Draft checklist \(no deadline recorded\)/);
  assert.deepEqual(report.gaps,['“Book the lab” is due “Friday”. Which calendar date is that?','When is “Draft checklist” due?','Who owns “Print the posters”?','When is “Print the posters” due?']);
  assert.equal(JSON.parse(model.calls[0].user).recipients.length,3);
  const mina = {to:'Mina',items:[approved[0]]};
  assert.match(checkDraft('Hi Mina, Arjun needs the lab booked on Friday.',mina,['Mina','Arjun']),/Arjun/);
  assert.match(checkDraft('Hello, the lab booking is due Friday.',mina,['Mina','Arjun']),/did not address/);
  assert.equal(checkDraft('Hi Mina, the lab booking is due Friday.',mina,['Mina','Arjun']),null);
  const failed = await draftFollowups(approved,'',double([new Error('down')]));
  assert.ok(failed.messages.every((message) => message.source === 'template'));
  assert.equal(templateFollowups(approved).messages.length,3);
});

test('Gemini adapter requests JSON with a plain schema and reads Google Cloud configuration', async () => {
  let seen;
  const client = {models:{generateContent:async (request) => { seen = request; return {text:'{"items":[]}'}; }}};
  const model = await geminiModel({model:'gemini-test',client});
  assert.deepEqual(await model.generate({system:'s',user:'u',schema:proposalSchema}),{items:[]});
  assert.equal(seen.model,'gemini-test');
  assert.equal(seen.contents,'u');
  assert.equal(seen.config.systemInstruction,'s');
  assert.equal(seen.config.responseMimeType,'application/json');
  assert.doesNotMatch(JSON.stringify(seen.config.responseJsonSchema),/additionalProperties|maxLength|maxItems/);
  assert.deepEqual(seen.config.responseJsonSchema.properties.items.items.properties.kind.enum,['action','decision','question']);
  assert.equal(geminiConfigured({}),false);
  assert.equal(geminiConfigured({GOOGLE_GENAI_USE_ENTERPRISE:'true',GOOGLE_CLOUD_PROJECT:'demo'}),true);
});

test('server runs the agent, drafts follow-ups, falls back on failure and limits each client', async (t) => {
  let fail = false;
  const agentModel = {name:'test-double',label:'Test model',async generate({schema}) {
    if (fail) throw new Error('down');
    return schema === proposalSchema ? {items:proposals.slice(0,2)} :
      {messages:[{to:'Mina',text:'Hi Mina, the lab booking is yours and it is due Friday.'}]};
  }};
  const server = createServer({agentModel,env:{},perClient:6}).listen(0,'127.0.0.1');
  t.after(() => server.close());
  await once(server,'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const post = (path,body) => fetch(base + path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.deepEqual(await (await fetch(base + '/api/status')).json(),{model:true,available:true,provider:'Test model',name:'test-double'});
  const report = await (await post('/api/extract',{notes})).json();
  assert.equal(report.mode,'agent');
  assert.equal(report.items.length,5);
  assert.deepEqual(report.trace.map((entry) => entry.step),['Propose','Verify','Cross-check']);
  assert.equal((await post('/api/followups',{items:[]})).status,400);
  const drafts = await (await post('/api/followups',{meeting:'Sync',items:[{kind:'action',title:'Book the lab',owner:'Mina',due:'Friday'}]})).json();
  assert.deepEqual(drafts.messages.map((message) => message.source),['model']);
  fail = true;
  const fallback = await (await post('/api/extract',{notes})).json();
  assert.match(fallback.status,/Test model did not return usable output\. Local classifier used/);
  assert.equal(fallback.mode,'fallback');
  assert.equal(fallback.fallbackReason,'model-failed');
  assert.equal(fallback.items.length,5);
  assert.equal((await (await post('/api/followups',{items:[{kind:'action',title:'Book the lab',owner:'Mina',due:''}]})).json()).messages[0].source,'template');
  assert.equal((await post('/api/extract',{notes})).status,200);
  assert.equal((await post('/api/extract',{notes})).status,429);
});

test('frontend shows the agent trace, restores a tentative rejection and opens follow-up drafts', async (t) => {
  const load = (name) => readFile(new URL('../public/' + name, import.meta.url),'utf8');
  const dom = new JSDOM(await load('index.html'), {runScripts:'outside-only'});
  t.after(() => dom.window.close());
  const {window} = dom;
  const get = (id) => window.document.getElementById(id);
  const report = await runAgent(notes,double([{items:proposals},{repairs:[]}]));
  let sent;
  window.fetch = async (url, options) => {
    if (url === '/api/status') return Response.json({model:true,available:true,provider:'Gemini',name:'gemini-test'});
    if (url === '/api/followups') { sent = JSON.parse(options.body); return Response.json(templateFollowups(sent.items,sent.meeting)); }
    return Response.json(report);
  };
  window.HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
  const {outputFiles} = await build({entryPoints:['public/app.js'],bundle:true,write:false,format:'iife'});
  window.eval(outputFiles[0].text);
  await new Promise((resolve) => setTimeout(resolve,20));
  assert.match(get('mode').textContent,/Gemini agent \(gemini-test\)/);
  assert.ok(get('trace').hidden);
  get('notes').value = notes;
  get('notes').dispatchEvent(new window.Event('input'));
  await get('extract').onclick();
  assert.equal(get('trace').hidden,false);
  assert.match(get('trace-summary').textContent,/5 for review · 4 rejected/);
  assert.equal(window.document.querySelectorAll('#trace-steps li').length,4);
  assert.equal(window.document.querySelectorAll('.denied').length,4);
  const restore = window.document.querySelectorAll('.denied button');
  assert.equal(restore.length,1);
  restore[0].click();
  assert.equal(window.document.querySelectorAll('.card').length,6);
  assert.match(window.document.querySelectorAll('.card')[3].textContent,/Restored by reviewer/);
  assert.ok(get('followups').disabled);
  window.document.querySelectorAll('.card input')[1].click();
  await get('followups').onclick();
  assert.deepEqual(sent.items,[{kind:'action',title:proposals[1].quote,owner:'Mina',due:'Friday'}]);
  assert.match(get('followup-list').textContent,/To: Mina/);
  assert.match(get('followup-list').textContent,/Which calendar date is that\?/);
  get('notes').value = 'Changed';
  get('notes').dispatchEvent(new window.Event('input'));
  assert.ok(get('trace').hidden);
  assert.ok(get('followups').disabled);
});
