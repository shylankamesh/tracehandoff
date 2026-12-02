import {classifyLine} from './classifier.mjs';

export const labelled = /^(?:[-*]\s*)?(?:(?:final|confirmed)\s+)?(Action(?: item)?|Decision|(?:Open\s+)?Question):\s*(.+)$/i;
export const uncertain = /\b(?:maybe|perhaps|might|should probably|could consider|will consider|no decision|did not (?:agree|decide)|(?:has|have) not been decided|not yet|will not|won['’]t|was not approved|never agreed|rejected|cancelled|canceled|proposed|suggested|tentative|pending approval|waiting for approval|awaiting approval)\b|^let['’]s\b/i;
export const conditional = /\b(?:if|unless|provided that|subject to|depending on)\b/i;
const person = "[\\p{Lu}\\p{Lt}][\\p{L}\\p{M}'’.-]*(?:[ \\t]+[\\p{Lu}\\p{Lt}][\\p{L}\\p{M}'’.-]*){0,3}";
const names = new RegExp('^(?!(?:I|We|You|They|He|She|It|The|This|That)\\b)(' + person + ') (?:will|agreed to|volunteered to|is responsible for|owns|to)\\b','u');
const confirmedAssignment = new RegExp('^(?:[Ww]e|[Tt]he (?:team|group|committee)) (?:assigned|confirmed) (' + person + ') (?:to|will)\\b','u');
const firstPerson = /^I(?:['’]ll| will| can take responsibility for)\b/i;
export const speakerLine = new RegExp('^(' + person + '):[ \\t]*(.+)$','u');
const month = '(?:January|February|March|April|May|June|July|August|September|October|November|December)';
export const deadline = new RegExp('\\b(?:by\\s+|due\\s+(?:on\\s+)?|before\\s+|on\\s+)?(\\d{4}-\\d{2}-\\d{2}|' +
  month + '\\s+\\d{1,2}(?:,\\s*\\d{4})?|\\d{1,2}\\s+' + month + '(?:\\s+\\d{4})?|' +
  '(?:next\\s+|this\\s+)?(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)|today|tomorrow|next week|end of (?:day|week))(?=[.,!?;]|$)','i');
const segmenter = new Intl.Segmenter('en', {granularity:'sentence'});
export const labelKind = (label) => label.toLowerCase().replace(/^open\s+|\s+item$/g,'');

export function explicitKind(text) {
  const speech = speakerLine.exec(text);
  if (speech && firstPerson.test(speech[2])) return 'action';
  if (speech) text = speech[2];
  if (/\?$/.test(text) && /^(?:who|what|where|when|why|how|is|are|can|do|does|will|would|could|should|has|did)\b/i.test(text) ||
      /^(?:(?:the )?open question (?:is|remains)|we (?:asked|need to find out|still need to know)|(?:it )?remains unclear)\s+(?:who|what|where|when|why|how|whether)\b/i.test(text)) return 'question';
  if (/^(?:we (?:decided|chose|settled on|agreed (?:to use|not to|against))|the (?:team|committee|group) (?:decided|approved|voted (?:to|against))|the plan is to)\b/i.test(text)) return 'decision';
  if (names.test(text) || confirmedAssignment.test(text) || /^(?:I will|we need to|(?:please )?(?:complete|prepare|send|book|draft|test|update|review|finish))\b/i.test(text)) return 'action';
  return '';
}

export function metadata(quote) {
  const speech = speakerLine.exec(quote);
  const owner = /(?:^|\|)\s*owner:\s*([^|]+)/i.exec(quote)?.[1].trim() || names.exec(quote)?.[1] ||
    confirmedAssignment.exec(quote)?.[1] || (speech && firstPerson.test(speech[2]) ? speech[1] :
      speech && (names.exec(speech[2])?.[1] || confirmedAssignment.exec(speech[2])?.[1])) || '';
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
  if (isTentative(text,kind)) return null;
  let origin = explicit ? 'Labelled notes' : 'Explicit wording';
  if (!kind) {
    const prediction = classifyLine(text);
    origin = 'Classifier suggestion';
    if (prediction === 'action' && /\b(?:must|need to|will|agreed to|responsible for)\b/i.test(text)) kind = prediction;
  }
  if (!kind) return null;
  return {kind,title:text.slice(0,180),quote,start,origin,
    ...(kind === 'action' ? metadata(quote) : {owner:'',due:''})};
}

export function isTentative(text,kind) {
  if (kind === 'question') return false;
  const wording = speakerLine.exec(text)?.[2] || text;
  if (/\b(?:hypothetically|for example|as an example|in the sample|reported that|said that|quoted|did not reach (?:a |any )?(?:decision|agreement)|nothing was decided|no agreement)\b/i.test(wording) ||
      conditional.test(wording) || /\bonly (?:after|once|when)\b/i.test(wording)) return true;
  const commitment = kind === 'decision' && /\b(?:decided|agreed|voted|chose)\s+(?:not to|against)\b/i.test(wording);
  return uncertain.test(wording) || (!commitment && /\b(?:no longer|never will|will never)\b/i.test(wording));
}

export function sourceStatements(notes) {
  let offset = 0;
  const rows = [];
  for (const raw of notes.split('\n')) {
    const line = raw.trim();
    let speaker = '';
    const initials = /^(?:\p{Lu}\.\s+)+/u.exec(line)?.[0];
    const analysisLine = initials ? initials.replaceAll('.','·') + line.slice(initials.length) : line;
    if (line) for (const {segment,index} of labelled.test(line) ? [{segment:line,index:0}] : segmenter.segment(analysisLine)) {
      const actual = line.slice(index,index + segment.length);
      const quote = actual.trim();
      if (!quote) continue;
      const start = offset + raw.indexOf(line) + index + actual.indexOf(quote);
      speaker = speakerLine.exec(quote)?.[1] || speaker;
      rows.push({quote,start,end:start + quote.length,speaker});
    }
    offset += raw.length + 1;
  }
  return rows;
}

// Execution reads the whole bounded source. Extraction's display cap does not apply.
export function explicitActions(rows) {
  return rows.map(({quote,start}) => propose(quote,start)).filter((item) => item?.kind === 'action' && item.origin !== 'Classifier suggestion');
}

export function extractLocally(notes) {
  const candidates = [];
  const seen = new Set();
  let skipped = 0;
  for (const {quote,start} of sourceStatements(notes)) {
    if (quote.length < 8 || quote.length > 500 || seen.has(quote)) continue;
    const item = propose(quote,start);
    if (item) { candidates.push(item); seen.add(quote); }
    else if (isTentative(quote,'')) skipped++;
    if (candidates.length >= 24) break;
  }
  return {items:grounded(notes,candidates),status:'Local classifier used. ' +
    (skipped ? skipped + ' tentative or conditional excerpts skipped. ' : '') + 'Review each proposal before export.'};
}
