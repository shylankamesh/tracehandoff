import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {extractLocally} from '../local-extract.mjs';

const fixtures = JSON.parse(await readFile(new URL('./fixtures.json',import.meta.url)));
const encode = (text) => 'data:text/javascript;base64,' + Buffer.from(text).toString('base64');
const base = 'd6467e7';
const readBase = (file) => execFileSync('git',['show',base + ':' + file],{encoding:'utf8'});
const previousClassifier = encode(readBase('classifier.mjs').replace(
  "'wink-naive-bayes-text-classifier'",JSON.stringify(import.meta.resolve('wink-naive-bayes-text-classifier'))));
const {extractLocally:previous} = await import(encode(readBase('local-extract.mjs').replace(
  "'./classifier.mjs'",JSON.stringify(previousClassifier))));
const types = ['action','decision','question'];
const ratio = (n,d) => d ? Number((n/d).toFixed(4)) : null;

function measure(extract, name) {
  const outcomes = fixtures.map((expected) => ({expected,predicted:extract(expected.notes).items[0]}));
  const confusion = (type) => {
    const tp = outcomes.filter(({expected,predicted}) => expected.kind === type && predicted?.kind === type).length;
    const fp = outcomes.filter(({expected,predicted}) => expected.kind !== type && predicted?.kind === type).length;
    const fn = outcomes.filter(({expected,predicted}) => expected.kind === type && predicted?.kind !== type).length;
    return {tp,fp,fn};
  };
  const scores = ({tp,fp,fn}) => ({tp,fp,fn,precision:ratio(tp,tp+fp),recall:ratio(tp,tp+fn),f1:ratio(2*tp,2*tp+fp+fn)});
  const perCategory = Object.fromEntries(types.map((type) => [type,scores(confusion(type))]));
  const micro = scores(Object.values(perCategory).reduce((a,b) => ({tp:a.tp+b.tp,fp:a.fp+b.fp,fn:a.fn+b.fn}),{tp:0,fp:0,fn:0}));
  const actions = outcomes.filter(({expected}) => expected.kind === 'action');
  const negatives = outcomes.filter(({expected}) => !expected.kind);
  const ownerExact = actions.filter(({expected,predicted}) => predicted?.kind === 'action' && predicted.owner === expected.owner).length;
  const deadlineExact = actions.filter(({expected,predicted}) => predicted?.kind === 'action' && predicted.due === expected.due).length;
  return {name,count:outcomes.length,micro,perCategory,
    falsePositiveRateOnNegatives:ratio(negatives.filter(({predicted}) => predicted).length,negatives.length),
    falseNegativeRate:ratio(micro.fn,micro.tp+micro.fn),
    abstentionRate:ratio(outcomes.filter(({predicted}) => !predicted).length,outcomes.length),
    metadata:{actionCases:actions.length,ownerExact,deadlineExact},
    errors:outcomes.filter(({expected,predicted}) => expected.kind !== (predicted?.kind ?? null))
      .map(({expected,predicted}) => [expected.notes,expected.kind,predicted?.kind ?? null])};
}
console.log(JSON.stringify([measure(previous,'deployed baseline'),measure(extractLocally,'V2 candidate')],null,2));
