import {classifyLine} from './classifier.mjs';

export const labelled = /^(?:[-*]\s*)?(?:(?:final|confirmed)\s+)?(Action(?: item)?|Decision|(?:Open\s+)?Question):\s*(.+)$/i;
export const uncertain = /\b(?:maybe|perhaps|might|should probably|could consider|will consider|no decision|did not (?:agree|decide)|(?:has|have) not been decided|not yet|will not|won['’]t|was not approved|never agreed|rejected|cancelled|canceled|proposed|suggested|tentative|pending approval|waiting for approval|awaiting approval)\b|^let['’]s\b/i;
export const conditional = /\b(?:if|unless|provided that|subject to|depending on)\b/i;
const names = /^([A-Z][a-z]+(?:[-'’][A-Z]?[a-z]+)?(?: [A-Z][a-z]+){0,2}) (?:will|agreed to|volunteered to|is responsible for|owns)\b/;
const month = '(?:January|February|March|April|May|June|July|August|September|October|November|December)';
export const deadline = new RegExp('\\b(?:by\\s+|due\\s+(?:on\\s+)?|before\\s+|on\\s+)?(\\d{4}-\\d{2}-\\d{2}|' +
  month + '\\s+\\d{1,2}(?:,\\s*\\d{4})?|\\d{1,2}\\s+' + month + '(?:\\s+\\d{4})?|' +
  '(?:next\\s+|this\\s+)?(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)|today|tomorrow|next week|end of (?:day|week))(?=[.,!?;]|$)','i');
const segmenter = new Intl.Segmenter('en', {granularity:'sentence'});
export const labelKind = (label) => label.toLowerCase().replace(/^open\s+|\s+item$/g,'');

export function explicitKind(text) {
  if (/\?$/.test(text) && /^(?:who|what|where|when|why|how|is|are|can|do|does|will|would|could)\b/i.test(text)) return 'question';
  if (/^(?:we (?:decided|chose|settled on|agreed to use)|the (?:team|committee|group) (?:decided|approved|voted to)|the plan is to)\b/i.test(text)) return 'decision';
  if (names.test(text) || /^(?:I will|we need to|(?:please )?(?:complete|prepare|send|book|draft|test|update|review|finish))\b/i.test(text)) return 'action';
  return '';
}

export function metadata(quote) {
  const owner = /(?:^|\|)\s*owner:\s*([^|]+)/i.exec(quote)?.[1].trim() || names.exec(quote)?.[1] || '';
  const due = /(?:^|\|)\s*due:\s*([^|]+)/i.exec(quote)?.[1].trim() || deadline.exec(quote)?.[1] || '';
  return {owner: /^(?:none|unassigned|tbd|unknown)$/i.test(owner) ? '' : owner.slice(0,80),
    due: /^(?:none|unspecified|tbd|unknown)$/i.test(due) ? '' : due.slice(0,80)};
}

export function grounded(notes, items) {
  const seen = new Set();
  return items.flatMap((item) => {
    if (!item || !['decision','action','question'].includes(item.kind) ||
        typeof item.title !== 'string' || !item.title.trim() ||
        typeof item.quote !== 'string' || item.quote.trim().length < 8 || item.quote.length > 500 ||
        seen.has(item.quote)) return [];
    const start = item.start ?? notes.indexOf(item.quote);
    const end = start + item.quote.length;
    if (!Number.isInteger(start) || start < 0 || notes.slice(start,end) !== item.quote ||
        (item.end !== undefined && item.end !== end)) return [];
    const match = labelled.exec(item.quote);
    const explicit = match && labelKind(match[1]);
    if (explicit && explicit !== item.kind) return [];
    const supported = item.kind === 'action' ? metadata(item.quote) : {owner:'',due:''};
    seen.add(item.quote);
    return [{...item,start,end,owner:item.owner === supported.owner ? supported.owner : '',
      due:item.due === supported.due ? supported.due : ''}];
  });
}

function propose(quote, start) {
  const explicit = labelled.exec(quote);
  const text = explicit ? explicit[2].split('|')[0].trim() : quote;
  if (!text) return null;
  let kind = explicit ? labelKind(explicit[1]) : explicitKind(text);
  if (uncertain.test(text) || (kind !== 'question' && conditional.test(text))) return null;
  let origin = explicit ? 'Labelled notes' : 'Explicit wording';
  if (!kind) {
    const prediction = classifyLine(text);
    origin = 'Classifier suggestion';
    if (prediction === 'decision' && /\b(?:approved|adopted|agreed|chose|passed|decided)\b/i.test(text)) kind = prediction;
    if (prediction === 'action' && /\b(?:must|need to|will|agreed to|responsible for)\b/i.test(text)) kind = prediction;
  }
  if (!kind) return null;
  return {kind,title:text.slice(0,180),quote,start,origin,
    ...(kind === 'action' ? metadata(quote) : {owner:'',due:''})};
}

export function extractLocally(notes) {
  const candidates = [];
  const seen = new Set();
  let offset = 0, skipped = 0;
  for (const raw of notes.split('\n')) {
    const line = raw.trim();
    if (line) {
      const segments = labelled.test(line) ? [{segment:line,index:0}] : segmenter.segment(line);
      for (const {segment,index} of segments) {
        const quote = segment.trim();
        if (quote.length < 8 || quote.length > 500 || seen.has(quote)) continue;
        if (candidates.length >= 24) break;
        const item = propose(quote,offset + raw.indexOf(line) + index + segment.indexOf(quote));
        if (item) { candidates.push(item); seen.add(quote); }
        else if (uncertain.test(quote) || conditional.test(quote)) skipped++;
      }
    }
    offset += raw.length + 1;
    if (candidates.length >= 24) break;
  }
  return {items:grounded(notes,candidates),status:'Local classifier used. ' +
    (skipped ? skipped + ' tentative or conditional excerpts skipped. ' : '') + 'Review each proposal before export.'};
}
