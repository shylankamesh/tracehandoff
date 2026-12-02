import assert from 'node:assert/strict';
import {once} from 'node:events';
import {writeFile} from 'node:fs/promises';
import {createServer} from '../server.mjs';

const env = {ISSUE_REPOSITORY:'example/simulation',ISSUE_TOKEN:'stub-only',
  WORKSPACE_KEY:'simulation-key-for-in-process-tests',EXECUTION_DB:':memory:'};
let writes = 0;
const server = createServer({env,issueRequest:async (_url,{method}) => {
  assert.equal(method,'POST');
  return Response.json({number:++writes},{status:201});
}}).listen(0,'127.0.0.1');
await once(server,'listening');
const api = 'http://127.0.0.1:' + server.address().port + '/api/execution/';
async function post(path,body,status) {
  const response = await fetch(api + path,{method:'POST',headers:{'Content-Type':'application/json',
    'X-Workspace-Key':env.WORKSPACE_KEY},body:JSON.stringify(body)});
  const value = await response.json();
  assert.equal(response.status,status,JSON.stringify(value));
  return value;
}
const evidence = (quote) => ({notes:quote,quote});
const steps = [];
try {
  const conditional = 'If the coordinator agrees, Maya will ship the kit by Friday.';
  const blocked = await post('approve',evidence(conditional),422);
  steps.push({label:'Check conditional task',title:'Conditional task blocked',quote:conditional,
    summary:'The API returned HTTP 422. TraceGuard found no unconditional commitment.',policy:blocked.policy});

  const valid = 'Élodie: I’ll update the registration form by Monday.';
  const original = await post('approve',evidence(valid),200);
  steps.push({label:'Approve a natural-language commitment',title:'Explicit commitment approved',quote:valid,
    summary:'The speaker establishes the owner, the source gives the deadline, and the operator approved version 1.',policy:original.policy});

  const cancellation = 'The registration form task was cancelled.';
  const revisedNotes = valid + '\n' + cancellation;
  const stopped = await post('approve',{notes:revisedNotes,quote:valid},422);
  assert.equal(stopped.policy.find(({id}) => id === 'unresolved-conflicts').evidence.quote,cancellation);
  await post('commitments/' + original.commitmentId + '/status',
    {notes:revisedNotes,quote:cancellation,status:'cancelled',version:1,confirmed:true},200);
  await post(original.id,{},409);
  assert.equal(writes,0);
  steps.push({label:'Read the later cancellation',title:'Later cancellation blocked the earlier approval',quote:cancellation,
    summary:'The complete notes blocked approval. The operator then recorded the relevant cancellation on the existing commitment. Retrying that approval returned HTTP 409.',policy:stopped.policy});

  const first = 'Priya will send the accessibility checklist by Friday.';
  const changed = 'Ravi will send the accessibility checklist by Monday.';
  const approved = await post('approve',evidence(first),200);
  const conflict = await post('approve',evidence(changed),409);
  assert.equal(conflict.candidates[0].id,approved.commitmentId);
  steps.push({label:'Find the same work in a second meeting',title:'Possible match needs confirmation',quote:changed,
    summary:'The API returned HTTP 409 and showed the earlier excerpt: ' + conflict.candidates[0].quote});

  const current = await post('approve',{...evidence(changed),identity:{intent:'link',id:approved.commitmentId,
    version:approved.version}},200);
  assert.equal(current.commitmentId,approved.commitmentId);
  assert.equal(current.version,2);
  const stale = await post(approved.id,{},409);
  assert.equal(writes,0);
  steps.push({label:'Confirm match and try the old approval',title:'Superseded approval blocked',quote:changed,
    summary:'Both excerpts refer to one commitment. Version 2 superseded version 1. The API returned HTTP 409 when the old approval tried to execute.',policy:stale.policy});

  const receipt = await post(current.id,{},201);
  const replay = await post(current.id,{},200);
  assert.deepEqual(replay,receipt);
  assert.equal(writes,1);
  steps.push({label:'Execute the new version and replay',title:'The same receipt came back',quote:receipt.action.quote,
    summary:'Version 2 produced one mock issue. Retrying returned the original receipt with no second write.',
    policy:receipt.policy,receipt:'example/simulation #1 · commitment version ' + receipt.version});
  await writeFile(new URL('../public/judge-evidence.js',import.meta.url),
    'export const judgeSteps = ' + JSON.stringify(steps,null,2) + ';\n');
} finally {
  await new Promise((resolve,reject) => server.close((error) => error ? reject(error) : resolve()));
}
