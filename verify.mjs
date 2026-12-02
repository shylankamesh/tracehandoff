import {labelled, uncertain, conditional, labelKind, metadata} from './local-extract.mjs';

// Deterministic verifier. Every model proposal passes through here before a
// person sees it. The verifier never calls a model.
export const reasons = {
  invalid: 'The proposal was malformed.',
  'quote-not-found': 'The quoted evidence does not appear in the notes.',
  'ambiguous-quote': 'The excerpt occurs more than once. Include a longer, unique excerpt.',
  withdrawn: 'The model withdrew this proposal when asked for exact evidence.',
  duplicate: 'Another proposal already uses this evidence.',
  'label-conflict': 'The notes label this line as a different type.',
  tentative: 'The surrounding notes describe a tentative or conditional commitment.'
};
const kinds = ['decision','action','question'];
const sentenceSegmenter = new Intl.Segmenter('en', {granularity:'sentence'});

function locate(notes, quote) {
  let start = notes.indexOf(quote);
  if (start >= 0) return {start,quote};
  const trimmed = quote.trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g,'').trim();
  start = trimmed.length >= 8 ? notes.indexOf(trimmed) : -1;
  return start >= 0 ? {start,quote:trimmed} : null;
}

export function verify(notes, proposals, taken = new Set()) {
  const accepted = [], rejected = [];
  const sentences = sentenceSegmenter.segment(notes);
  let cleared = 0;
  const reject = (item, reason, extra = {}) => rejected.push({
    kind:kinds.includes(item?.kind) ? item.kind : 'action',
    title:String(item?.title ?? '').slice(0,180), quote:String(item?.quote ?? '').slice(0,500),
    owner:typeof item?.owner === 'string' ? item.owner.slice(0,80) : '', due:typeof item?.due === 'string' ? item.due.slice(0,80) : '',
    reason, reasonText:reasons[reason], ...extra});
  for (const item of proposals) {
    if (!item || !kinds.includes(item.kind) || typeof item.title !== 'string' || !item.title.trim() ||
        typeof item.quote !== 'string' || item.quote.trim().length < 8 || item.quote.length > 500) {
      reject(item,'invalid'); continue;
    }
    const found = locate(notes,item.quote);
    if (!found) { reject(item,'quote-not-found'); continue; }
    const {start,quote} = found, end = start + quote.length;
    if (notes.indexOf(quote,start + 1) >= 0) { reject(item,'ambiguous-quote'); continue; }
    if (taken.has(quote)) { reject(item,'duplicate'); continue; }
    const first = sentences.containing(start + quote.length - quote.trimStart().length);
    const last = sentences.containing(start + quote.trimEnd().length - 1);
    const contextStart = first.index;
    const contextEnd = last.index + last.segment.length;
    const context = notes.slice(contextStart,contextEnd);
    const match = labelled.exec(context.trim()) || labelled.exec(quote);
    const explicit = match && labelKind(match[1]);
    if (explicit && explicit !== item.kind) { reject(item,'label-conflict'); continue; }
    const text = match ? match[2].split('|')[0] : context.trim();
    if (item.kind !== 'question' && (uncertain.test(text) || conditional.test(text))) {
      const evidence = context.trimEnd();
      reject(item,'tentative',{quote:evidence,start:contextStart,end:contextStart + evidence.length,
        ...(evidence.trim() !== quote.trim() ? {modelQuote:quote} : {})});
      continue;
    }
    const rule = item.kind === 'action' ? metadata(quote) : {owner:'',due:''};
    const fields = {};
    const keep = (field, value, ruleValue) => {
      if (item.kind !== 'action') return '';
      if (typeof value !== 'string' || !value.trim()) {
        fields[field] = {status:'uncertain',reason:'No value proposed.'};
        return '';
      }
      const clean = value.trim().slice(0,80);
      if (ruleValue && clean.toLowerCase() === ruleValue.toLowerCase()) {
        const index = quote.indexOf(ruleValue);
        fields[field] = {status:'supported',quote:ruleValue,start:start + index,end:start + index + ruleValue.length};
        return ruleValue;
      }
      fields[field] = ruleValue ? {status:'contradicted',quote:ruleValue} :
        {status:'uncertain',reason:'The excerpt does not explicitly establish this field.'};
      cleared++;
      return '';
    };
    taken.add(quote);
    accepted.push({kind:item.kind,title:item.title.trim().slice(0,180),quote,start,end,
      owner:keep('owner',item.owner,rule.owner),due:keep('deadline',item.due,rule.due),
      verification:{source:'exact',interpretation:'requires review',fields},origin:item.origin || 'Model proposal'});
  }
  return {accepted,rejected,cleared};
}
