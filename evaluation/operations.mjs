import {once} from 'node:events';
import {createServer} from '../server.mjs';
import {geminiModel} from '../providers.mjs';
import {meetings} from './meetings.mjs';

const flash = 'gemini-3.8-flash';
const standard = [18000,12000];
const profiles = [
  {label:'Flash sequential',model:flash,concurrency:1,timeouts:standard},
  {label:'Flash concurrent',model:flash,concurrency:2,timeouts:standard},
  {label:'Flash longer deadline',model:flash,concurrency:2,timeouts:[30000,18000]},
  {label:'Flash-Lite concurrent',model:'gemini-3.5-flash-lite',concurrency:2,timeouts:standard}
];
const names = ['Cancelled request','Repeated excerpt','No new commitment','Study group','Photo competition','Instrument checkout'];
const fixtures = names.map((name) => {
  const meeting = meetings.find((row) => row.name === name);
  if (!meeting) throw new Error('Unknown fixture: ' + name);
  return meeting;
});
const percentile = (values,fraction) => values.toSorted((a,b) => a-b)[Math.ceil(values.length*fraction)-1];

async function compare(profile) {
  const provider = await geminiModel({model:profile.model,proposalTimeouts:profile.timeouts});
  const attempts = new Map();
  const agentModel = {...provider,generate(input) {
    return provider.generate({...input,observe:input.retry === false ? undefined : (event) => attempts.get(input.user).push(event)});
  }};
  const server = createServer({agentModel,env:{}}).listen(0,'127.0.0.1');
  await once(server,'listening');
  const endpoint = 'http://127.0.0.1:' + server.address().port + '/api/extract';
  const rows = [];
  async function run({name,sentences}) {
    const notes = sentences.join('\n'), started = performance.now();
    const events = [];
    attempts.set(notes,events);
    try {
      const response = await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({notes}),signal:AbortSignal.timeout(70000)});
      const result = await response.json();
      const valid = response.ok && Array.isArray(result.items) && result.items.every(({quote,start,end}) =>
        typeof quote === 'string' && notes.slice(start,end) === quote);
      const source = valid ? (result.mode === 'agent' ? 'model' : 'fallback') : 'application-error';
      return {name,status:response.status,source,firstPass:source === 'model' && events.length === 1,
        ms:Math.round(performance.now()-started),attempts:events};
    } catch (error) {
      return {name,source:'application-error',error:error.name,ms:Math.round(performance.now()-started),attempts:events};
    }
  }
  try {
    for (let i=0; i<fixtures.length; i+=profile.concurrency) rows.push(...await Promise.all(fixtures.slice(i,i+profile.concurrency).map(run)));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
  const firstPass = rows.filter((row) => row.firstPass).length;
  const model = rows.filter((row) => row.source === 'model').length;
  const fallback = rows.filter((row) => row.source === 'fallback').length;
  const times = rows.map((row) => row.ms);
  const {model:modelId,...settings} = profile;
  return {...settings,modelId,total:rows.length,firstPass,recovered:model-firstPass,model,failed:rows.length-model,
    fallback,application:model+fallback,medianMs:percentile(times,0.5),p95Ms:percentile(times,0.95),rows};
}

const results = [];
for (const profile of profiles) {
  results.push(await compare(profile));
  console.error('Finished:',profile.label);
}
console.log(JSON.stringify({scope:'Six fixed synthetic fixtures per profile; four selected prior failures and two controls.',
  completedAt:new Date().toISOString(),results},null,2));
