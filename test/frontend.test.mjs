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
  const ActualDate = window.Date;
  window.Date = class extends ActualDate {
    constructor(...args) { super(...(args.length ? args : ['2026-12-03T12:00:00Z'])); }
  };
  get('guided-demo').click();
  assert.equal(get('meeting-date').value, '2026-12-03');
  assert.match(get('results').textContent, /Friday · 4 Dec 2026/);
  get('meeting-date').value = '2026-12-07';
  get('meeting-date').dispatchEvent(new window.Event('input'));
  assert.match(get('results').textContent, /Friday · 11 Dec 2026/);
  assert.equal(get('demo-guide').hidden,false);
  assert.equal(get('trace').open,false);
  assert.match(get('status').textContent,/Scripted proposals/);
  assert.match(get('trace-rejected').textContent,/Category supported by the wording: Open question/);
  assert.equal(window.document.querySelectorAll('.card').length,2);
  assert.ok(get('download').disabled);
  window.document.querySelector('.card input').click();
  get('download').click();
  assert.match(await blob.text(),/prepare the budget report/);
  assert.doesNotMatch(await blob.text(),/Ship on Friday/);
});

test('the story and both Reliability Lab headline views render the published Run 2 and fresh results', async (t) => {
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  const dom = new JSDOM(html, { runScripts: 'outside-only' });
  t.after(() => dom.window.close());
  const { window } = dom;
  window.matchMedia = () => ({ matches: false });
  const { outputFiles } = await build({
    stdin: {
      contents: "import './public/app.js'; import './public/story-loader.js';",
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    format: 'iife',
    define: { TRACEHANDOFF_STATIC: 'true' },
  });
  window.eval(outputFiles[0].text);
  await new Promise(resolve => setImmediate(resolve));

  const headlineIn = (selector) => Object.fromEntries(
    [...window.document.querySelectorAll(selector + ' [data-headline-metric]')]
      .map(node => [node.dataset.headlineMetric, node.textContent]),
  );
  const story = headlineIn('#story-results');
  assert.deepEqual(story, {
    'unsafe-executable': '0/65',
    'verified-counter-evidence': '63/65',
    'legitimate-without-hold': '95% (54/57)',
    'stale-approvals': '0/11',
  });
  assert.deepEqual(headlineIn('#benchmark-metrics'), story);
  assert.deepEqual(headlineIn('#reliability-comparison .lab-counters'), story);
});
