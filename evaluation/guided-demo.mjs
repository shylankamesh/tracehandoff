import {writeFile} from 'node:fs/promises';
import {runAgent} from '../agent.mjs';
import {traceGuard,sourceHash} from '../traceguard.mjs';

const action = 'Priya will prepare the budget report by Friday.';
const question = 'Who will check the figures?';
const notes = ['If legal approves, Maya will ship on Friday.',action,question].join('\n');
const items = [
  {kind:'action',title:'Ship on Friday',quote:'Maya will ship on Friday.',owner:'Maya',due:'Friday'},
  {kind:'action',title:'Approve the budget',quote:action,owner:'Priya',due:'Friday'},
  {kind:'decision',title:'Check the figures',quote:question,owner:'',due:''}
];
const model = {name:'Scripted demo model',generate:async () => ({items})};
const report = await runAgent(notes,model);
const integration = {notes,integrity:sourceHash(notes),repository:'example/sandbox',destination:'example/sandbox',
  authorized:false,status:'proposed',version:1,approvedVersion:0,approvalState:'pending',fresh:false};
const outcome = traceGuard({...integration,quote:action});
report.trace.push({step:'TraceGuard',detail:outcome.allowed ? 'Execution allowed.' :
  'Execution blocked. The example still needs a version-bound operator approval. No GitHub request was made.'});
report.status = 'Guided demo · Scripted proposals checked by the real verifier. Approve Priya’s task and preview the handoff.';
await writeFile(new URL('../public/guided-demo.js',import.meta.url),
  'export const guidedDemo = ' + JSON.stringify({notes,report},null,2) + ';\n');
