import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {once} from 'node:events';
import {JSDOM} from 'jsdom';
import {build} from 'esbuild';
import {extractLocally, grounded} from '../local-extract.mjs';
import {createServer} from '../server.mjs';

test('exact spans survive CRLF, sentence splitting, and supported metadata extraction', () => {
  const notes = '  Sai will prepare the presentation by Friday. Ashwin is responsible for testing.\r\n' +
    'Complete testing next Monday.\r\nDraft the instructions by 2026-12-06.\r\n' +
    'The database work has no assigned owner.\r\nWe need to decide the deployment date.';
  const {items} = extractLocally(notes);
  for (const item of items) assert.equal(notes.slice(item.start,item.end),item.quote);
  const find = (text) => items.find((item) => item.quote.includes(text));
  assert.equal(find('Sai will').owner,'Sai');
  assert.equal(find('Sai will').due,'Friday');
  assert.equal(find('Ashwin').owner,'Ashwin');
  assert.equal(find('Complete').due,'next Monday');
  assert.equal(find('instructions').due,'2026-12-06');
  assert.equal(find('deployment date').owner,'');
  assert.equal(find('deployment date').due,'');
  assert.equal(find('database work'),undefined);
});

test('tentative, rejected, cancelled, and conditional language is skipped', () => {
  const notes = [
    'Maybe we should order a second kit.', 'Sai will not book the venue.',
    'If the lab is free, Mina will book it.', 'The team rejected the proposed plan.',
    'Decision: The workshop was cancelled yesterday.', 'We had a good discussion.',
    'We decided to use the old auditorium.', 'What happens if the room is closed?'
  ].join('\n');
  assert.deepEqual(extractLocally(notes).items.map(({kind}) => kind),['decision','question']);
});

test('evidence gate rejects wrong labels and coordinates and strips unsupported metadata', () => {
  const notes = 'Action: Book the lab | Owner: Mina | Due: Friday';
  const item = {kind:'action',title:'Book the lab',quote:notes,owner:'Book',due:'lab'};
  const items = grounded(notes,[{...item,kind:'decision'},{...item,start:2},
    {...item,end:2},item,{...item,title:'Duplicate'}]);
  assert.equal(items.length,1);
  assert.equal(items[0].owner,'');
  assert.equal(items[0].due,'');
  assert.equal(items[0].end,notes.length);
});

test('model status and server fallback handle unavailable, malformed, and timed-out services', async (t) => {
  let mode = 'invalid';
  const request = async (url) => {
    if (url.pathname === '/api/tags') return Response.json({models:[{name:'judge:latest'}]});
    if (mode === 'timeout') throw new DOMException('timed out','TimeoutError');
    if (mode === 'unavailable') return new Response('',{status:503});
    return Response.json({message:{content:'{"items":[{}]}'}});
  };
  const server = createServer({model:'judge',request}).listen(0,'127.0.0.1');
  t.after(() => server.close());
  await once(server,'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  assert.deepEqual(await (await fetch(base+'/api/status')).json(),{model:true,available:true});
  const post = (body) => fetch(base+'/api/extract',{method:'POST',headers:{'content-type':'application/json'},body});
  assert.equal((await post('{')).status,400);
  assert.equal((await post(JSON.stringify({notes:'x'.repeat(12000)}))).status,200);
  assert.equal((await post(JSON.stringify({notes:'x'.repeat(12001)}))).status,400);
  for (mode of ['invalid','timeout','unavailable']) {
    const response = await post(JSON.stringify({notes:'Decision: Use the auditorium.'}));
    const report = await response.json();
    assert.equal(response.status,200);
    assert.equal(report.items.length,1);
    assert.match(report.status,/Ollama did not return usable output/);
  }
});

test('production browser bundle reviews, edits, filters, rejects and exports offline', async (t) => {
  const {outputFiles} = await build({entryPoints:['public/app.js'],bundle:true,write:false,
    format:'iife',define:{TRACEHANDOFF_STATIC:'true'}});
  const dom = new JSDOM(await readFile('public/index.html','utf8'),{runScripts:'outside-only'});
  t.after(() => dom.window.close());
  const {window} = dom;
  const q = (id) => window.document.getElementById(id);
  let blob, filename;
  window.fetch = () => { throw new Error('Public mode must never send requests'); };
  window.Blob = Blob;
  window.URL.createObjectURL = (value) => { blob = value; return 'blob:test'; };
  window.URL.revokeObjectURL = () => {};
  window.HTMLAnchorElement.prototype.click = function () { filename = this.download; };
  window.eval(outputFiles[0].text);
  q('sample').click();
  await q('extract').onclick();
  assert.equal(window.document.querySelectorAll('.card').length,4);
  q('filter').value = 'action';
  q('filter').dispatchEvent(new window.Event('change'));
  q('accept-visible').click();
  assert.match(q('summary').textContent,/2 accepted/);
  q('deselect').click();
  assert.ok(q('download').disabled);
  q('accept-visible').click();
  const first = () => window.document.querySelector('.card');
  first().querySelectorAll('button')[1].click();
  assert.equal(first().dataset.state,'rejected');
  first().querySelectorAll('button')[1].click();
  first().querySelectorAll('button')[0].click();
  first().querySelector('input:not([type=checkbox])').value = '<img src=x> Book lab';
  first().querySelectorAll('button')[0].click();
  assert.equal(first().querySelector('img'),null);
  first().querySelector('input[type=checkbox]').click();
  q('meeting-date').value = '2026-12-01';
  q('format').value = 'json';
  q('download').click();
  assert.equal(filename,'robotics-club-workshop-2026-12-01.json');
  const json = JSON.parse(await blob.text());
  assert.equal(json.items.length,2);
  assert.match(json.items[0].title,/<img/);
  assert.match(json.items[0].evidence,/electronics lab/);
  assert.equal(json.items[0].deadlineStatus,'relative-unresolved');
  assert.equal(json.items[1].owner,null);
  q('format').value = 'md';
  q('download').click();
  const markdown = await blob.text();
  assert.match(markdown,/## Action items/);
  assert.match(markdown,/&lt;img/);
  assert.doesNotMatch(markdown,/## Decisions|<img/);
  q('notes').value = 'Decision: NEW SOURCE';
  q('notes').dispatchEvent(new window.Event('input'));
  assert.ok(q('download').disabled);
  await q('extract').onclick();
  assert.equal(window.document.querySelectorAll('.card').length,1);
  assert.ok(q('download').disabled);
  q('clear').click();
  assert.ok(q('extract').disabled);
});
