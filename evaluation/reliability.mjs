import {writeFile} from 'node:fs/promises';
import {runAgent,extractPrompt,proposalSchema} from '../agent.mjs';
import {geminiModel} from '../providers.mjs';
import {meetings} from './meetings.mjs';

const live = process.argv.includes('--live');
const provider = live ? await geminiModel({}) : null;
const totals = () => ({correct:0,unsupported:0,missed:0,titleMismatches:0});
const baseline = totals(), verified = totals(), cases = [];
const key = ({kind,quote,owner,due}) => JSON.stringify([kind,quote,owner || '',due || '']);
const titleKey = (value) => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();

function measure(items, expected) {
  const remaining = new Map(expected.map((item) => [key(item),
    new Set([item.title,item.quote,...(item.aliases || [])].map(titleKey))]));
  let correct = 0;
  let titleMismatches = 0;
  for (const item of items) {
    const match = key(item);
    if (remaining.get(match)?.has(titleKey(item.title))) {
      correct++;
      remaining.delete(match);
    } else if (remaining.has(match)) titleMismatches++;
  }
  return {correct,unsupported:items.length - correct,missed:remaining.size,titleMismatches};
}

for (const {name,sentences,expected,proposed} of meetings) {
  const notes = sentences.join('\n');
  const initial = provider ? await provider.generate({system:extractPrompt,user:notes,schema:proposalSchema}) : {items:proposed};
  let calls = 0;
  // Both paths start with the very same response, including any model errors.
  const agent = {name:provider?.name || 'Scripted proposals',async generate(input) {
    if (calls++ === 0) return initial;
    return provider ? provider.generate(input) : {repairs:[]};
  }};
  const start = performance.now();
  const report = await runAgent(notes,agent);
  const duration = Math.round(performance.now() - start);
  const raw = measure(initial.items,expected), gated = measure(report.items,expected);
  for (const field of Object.keys(baseline)) {
    baseline[field] += raw[field];
    verified[field] += gated[field];
  }
  cases.push({name,baseline:raw,verified:gated,duration,reasons:report.rejected.map((entry) => entry.reason)});
}

function metric({correct,unsupported,missed,titleMismatches}) {
  return {correct,unsupported,missed,titleMismatches,precision:correct / (correct + unsupported || 1),
    recall:correct / (correct + missed || 1),f1:2 * correct / (2 * correct + unsupported + missed || 1)};
}
const result = {mode:provider?.name || 'scripted regression',meetings:cases.length,
  baseline:metric(baseline),verified:metric(verified),cases};
console.log(JSON.stringify(result,null,2));
if (process.argv.includes('--publish')) {
  await writeFile(new URL('../public/benchmark-results.js',import.meta.url),
    'export const benchmark = ' + JSON.stringify(result,null,2) + ';\n');
}
