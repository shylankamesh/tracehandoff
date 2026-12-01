import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {build} from 'esbuild';
import {extractLocally} from '../local-extract.mjs';

test('the evaluation fixture stays separate from training and checks exact labels and metadata', async () => {
  const fixtures = JSON.parse(await readFile(new URL('../evaluation/fixtures.json',import.meta.url)));
  const training = await readFile(new URL('../classifier.mjs',import.meta.url),'utf8');
  for (const fixture of fixtures) {
    assert.ok(!training.includes(fixture.notes),fixture.notes);
    const {items} = extractLocally(fixture.notes);
    assert.equal(items.length,fixture.kind ? 1 : 0,fixture.notes);
    if (!fixture.kind) continue;
    const [item] = items;
    assert.equal(item.kind,fixture.kind,fixture.notes);
    assert.equal(item.owner,fixture.owner,fixture.notes);
    assert.equal(item.due,fixture.due,fixture.notes);
    assert.equal(fixture.notes.slice(item.start,item.end),item.quote);
  }
});

test('review filters, evidence navigation and same-title conflicts work in the static bundle', async (t) => {
  const {outputFiles} = await build({entryPoints:['public/app.js'],bundle:true,write:false,
    format:'iife',define:{TRACEHANDOFF_STATIC:'true'}});
  const dom = new JSDOM(await readFile('public/index.html','utf8'),{runScripts:'outside-only'});
  t.after(() => dom.window.close());
  const {window} = dom;
  const q = (id) => window.document.getElementById(id);
  const cards = () => [...window.document.querySelectorAll('.card')];
  const dispatch = (id,event) => q(id).dispatchEvent(new window.Event(event));
  window.fetch = () => { throw new Error('The public build must not send notes'); };
  window.eval(outputFiles[0].text);
  const notes = q('notes');
  notes.value = ['Action: Print posters | Owner: Lei | Due: Thursday',
    'Action: Print posters | Owner: Mina | Due: Friday','Action: Draft the checklist',
    'Decision: Use the lab.'].join('\n');
  dispatch('notes','input');
  await q('extract').onclick();
  assert.equal(cards().length,4);
  assert.match(cards()[0].querySelector('details').textContent,/Mina.*Friday/);
  assert.match(cards()[1].querySelector('details').textContent,/Lei.*Thursday/);
  cards()[1].querySelectorAll('button')[2].click();
  assert.equal(notes.value.slice(notes.selectionStart,notes.selectionEnd),cards()[1].querySelector('blockquote').textContent);
  assert.equal(window.document.activeElement,notes);
  q('missing-filter').click();
  assert.equal(cards().length,1);
  q('accept-visible').click();
  assert.equal(q('export-count').textContent,'1 approved for export');
  q('missing-filter').click();
  q('state-filter').value = 'accepted';
  dispatch('state-filter','change');
  assert.equal(cards().length,1);
  q('search').value = 'absent';
  dispatch('search','input');
  assert.equal(cards().length,0);
  q('format').value = 'json';
  q('export-dialog').showModal = function () { this.open = true; };
  q('export-dialog').close = function () { this.open = false; };
  q('preview').click();
  assert.ok(q('export-dialog').open);
  const report = JSON.parse(q('export-text').textContent);
  assert.equal(report.schemaVersion,1);
  assert.equal(report.items.length,1);
  assert.match(report.items[0].id,/^action-\d+-\d+$/);
  assert.equal(report.items[0].owner,null);
  notes.value += '\nAction: Make a sign.';
  dispatch('notes','input');
  assert.ok(!q('export-dialog').open);
  assert.ok(q('download').disabled);
  assert.equal(q('export-text').textContent,'');
});
