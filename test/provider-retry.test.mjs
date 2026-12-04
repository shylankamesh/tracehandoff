import test from 'node:test';
import assert from 'node:assert/strict';
import {geminiModel} from '../providers.mjs';

test('Gemini retries one transient failure, delays the retry, and records both attempts', async () => {
  const events = [], waits = [], requests = [];
  const client = {models:{async generateContent(input) {
    requests.push(input);
    if (requests.length === 1) throw Object.assign(new Error('Gateway timeout'),{status:504});
    return {text:'{"items":[]}'};
  }}};
  const model = await geminiModel({client,wait:async (ms) => waits.push(ms)});
  const result = await model.generate({system:'Extract',user:'Synthetic',schema:{type:'object'},observe:(entry) => events.push(entry)});
  assert.deepEqual(result,{items:[]});
  assert.deepEqual(events.map(({attempt,outcome}) => [attempt,outcome]),[[1,'http-504'],[2,'ok']]);
  assert.ok(waits[0] >= 350 && waits[0] < 800);
  assert.deepEqual(requests.map(({config}) => config.httpOptions),[
    {timeout:18000,retryOptions:{attempts:1}},{timeout:12000,retryOptions:{attempts:1}}]);
});

test('Gemini does not retry invalid JSON, forbidden access or the bounded repair step', async () => {
  for (const [retry, expected, response] of [[true,'invalid-json',() => ({text:'{invalid'})],
    [true,'provider-error',() => { throw Object.assign(new Error('Forbidden'),{status:403}); }],
    [false,'timeout',() => { throw new DOMException('Timed out','AbortError'); }]]) {
    const events = [];
    const model = await geminiModel({client:{models:{generateContent:response}},wait:() => assert.fail('Unexpected retry')});
    await assert.rejects(model.generate({system:'Extract',user:'Synthetic',schema:{type:'object'},retry,observe:(entry) => events.push(entry)}));
    assert.deepEqual(events.map(({outcome}) => outcome),[expected]);
  }
});
