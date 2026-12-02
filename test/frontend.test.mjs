import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {build} from 'esbuild';
import {JSDOM} from 'jsdom';
import {extract} from '../extract.mjs';

test('frontend loads notes, reviews proposals, exports only selected items and invalidates old results', async (t) => {
  const load = (name) => readFile(new URL('../public/' + name, import.meta.url),'utf8');
  const dom = new JSDOM(await load('index.html'), {runScripts:'outside-only'});
  t.after(() => dom.window.close());
  const {window} = dom;
  const get = (id) => window.document.getElementById(id);
  window.fetch = async (url, options) => {
    if (url === '/api/status') return Response.json({model:false});
    return Response.json(await extract(JSON.parse(options.body).notes,{}));
  };
  let blob;
  window.Blob = Blob;
  window.URL.createObjectURL = (value) => { blob = value; return 'blob:test'; };
  window.URL.revokeObjectURL = () => {};
  window.HTMLAnchorElement.prototype.click = () => {};
  const {outputFiles} = await build({entryPoints:['public/app.js'],bundle:true,write:false,format:'iife'});
  window.eval(outputFiles[0].text);
  assert.ok(get('extract').disabled);
  get('sample').click();
  await get('extract').onclick();
  assert.equal(window.document.querySelectorAll('.card').length,4);
  assert.ok(get('download').disabled);
  window.document.querySelectorAll('.card input')[1].click();
  assert.equal(get('download').disabled,false);
  get('download').click();
  assert.match(await blob.text(),/Book the electronics lab/);
  assert.doesNotMatch(await blob.text(),/Keep the workshop/);
  get('notes').value = 'New notes';
  get('notes').dispatchEvent(new window.Event('input'));
  assert.ok(get('download').disabled);
  assert.match(get('results').textContent,/Notes changed/);
});
