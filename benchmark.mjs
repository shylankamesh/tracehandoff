import {extractLocally} from '../local-extract.mjs';

const background = 'The previous event had good turnout. The team shared updates. \n';
const repeat = (limit) => background.repeat(Math.ceil(limit/background.length)).slice(0,limit);
const fixtures = {
  short:'Decision: Use the lab.\nSai will prepare the presentation by Friday.\nWho has a key?',
  medium:repeat(2500),
  maximum:repeat(12000),
  fullReview:Array.from({length:24},(_,index) => 'Action: Prepare worksheet ' + index).join('\n')
};
for (const [name,notes] of Object.entries(fixtures)) {
  for (let i=0;i<20;i++) extractLocally(notes);
  const samples = Array.from({length:100},() => {
    const start = performance.now();
    extractLocally(notes);
    return performance.now() - start;
  }).sort((a,b) => a-b);
  console.log(JSON.stringify({name,characters:notes.length,items:extractLocally(notes).items.length,
    runs:samples.length,medianMs:+samples[49].toFixed(3),p95Ms:+samples[94].toFixed(3)}));
}
