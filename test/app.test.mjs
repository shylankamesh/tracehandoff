import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {extract, grounded, validateOutput} from '../extract.mjs';
import {createServer} from '../server.mjs';

const notes = 'Decision: Meet in the lab.\nAction: Book the lab | Owner: Mina | Due: Friday\nAction: Check the projector';
const item = {kind:'action',title:'Book the lab',quote:'Action: Book the lab | Owner: Mina | Due: Friday',owner:'Mina',due:'Friday'};
test('schema and evidence gate reject malformed items and remove duplicate or fabricated quotes', () => {
  assert.ok(validateOutput({items:[item]}));
  assert.equal(validateOutput({items:[{...item, kind:'todo'}]}),false);
  const filtered = grounded(notes,[item,item,{...item,quote:'Fabricated excerpt'}, {...item,quote:'Action: Check the projector'}]);
  assert.equal(filtered.length,2);
  assert.equal(filtered[1].owner,'');
  assert.equal(filtered[1].due,'');
});
test('model adapter sends a schema and rejects invalid model responses', async () => {
  const config = {model:'test-double',host:'http://127.0.0.1',request:async (url,options) => {
    assert.equal(url.pathname,'/api/chat');
    const payload = JSON.parse(options.body);
    assert.equal(payload.format.type,'object');
    assert.equal(payload.messages[1].content,notes);
    return Response.json({message:{content:JSON.stringify({items:[item]})}});
  }};
  assert.deepEqual((await extract(notes,config)).items.map(({start,end,...fields}) => fields),[item]);
  await assert.rejects(extract(notes,{...config,request:async () => Response.json({message:{content:'{}'}})}),/Invalid model/);
});
test('HTTP workflow serves the frontend, rejects bad input and extracts a reproducible demo', async (t) => {
  const server = createServer({model:''}).listen(0,'127.0.0.1');
  t.after(() => server.close());
  await once(server,'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const page = await fetch(base);
  assert.equal(page.status,200);
  assert.match(await page.text(),/Review handoff/);
  assert.match(page.headers.get('content-security-policy'),/frame-ancestors/);
  assert.equal((await fetch(base+'/style.css')).status,200);
  assert.equal((await fetch(base+'/app.js')).status,200);
  const favicon = await fetch(base+'/favicon.ico');
  assert.equal(favicon.status,200);
  assert.match(favicon.headers.get('content-type'),/^image\//);
  assert.deepEqual([...new Uint8Array(await favicon.arrayBuffer()).slice(0,4)],[0,0,1,0]);
  const post = (body) => fetch(base+'/api/extract',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await post({notes:'  '})).status,400);
  assert.equal((await post({notes:'a'.repeat(12001)})).status,400);
  const response = await post({notes});
  assert.equal(response.status,200);
  const report = await response.json();
  assert.equal(report.items.length,3);
  assert.equal(report.items[1].quote,item.quote);
  assert.match(report.status,/Local classifier/);
});
