import {writeFile} from 'node:fs/promises';
import {runAgent} from '../agent.mjs';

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
report.status = 'Guided demo · Scripted proposals checked by the real verifier. Approve Priya’s task and preview the handoff.';
await writeFile(new URL('../public/guided-demo.js',import.meta.url),
  'export const guidedDemo = ' + JSON.stringify({notes,report},null,2) + ';\n');
