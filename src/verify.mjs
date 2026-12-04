// @ts-check
import {
  labelled,
  isTentative,
  labelKind,
  metadata,
  explicitKind,
  sourceStatements,
} from './local-extract.mjs';

// Deterministic verifier. Every model proposal passes through here before a
// person sees it. The verifier never calls a model.
export const reasons = {
  invalid: 'The proposal was malformed.',
  'quote-not-found': 'The quoted evidence does not appear in the notes.',
  'ambiguous-quote': 'The excerpt occurs more than once. Include a longer, unique excerpt.',
  withdrawn: 'The model withdrew this proposal when asked for exact evidence.',
  duplicate: 'Another proposal already uses this evidence.',
  'label-conflict': 'The notes label this line as a different type.',
  'category-conflict': 'The wording supports a different category.',
  tentative: 'The surrounding notes describe a tentative or conditional commitment.',
  'unsupported-category': 'The source wording does not establish a decision or question.',
};
const kinds = ['decision', 'action', 'question'];
const sentenceSegmenter = new Intl.Segmenter('en', { granularity: 'sentence' });

function contexts(notes, sentences, rows, quote, kind) {
  if (!notes.includes(quote))
    quote = quote
      .trim()
      .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
      .trim();
  if (quote.length < 8) return [];
  const matches = [];
  for (let start = notes.indexOf(quote); start >= 0; start = notes.indexOf(quote, start + 1)) {
    const first = sentences.containing(start + quote.length - quote.trimStart().length);
    const last = sentences.containing(start + quote.trimEnd().length - 1);
    const end = start + quote.length;
    const row = rows.find((entry) => entry.start <= start && entry.end >= end);
    const context = row?.quote || notes.slice(first.index, last.index + last.segment.length).trimEnd();
    const label = labelled.exec(context.trim()) || labelled.exec(quote);
    const statement = (label ? label[2].split('|')[0] : context).trim();
    const category = label
      ? labelKind(label[1])
      : row || first.index === last.index
        ? explicitKind(statement)
        : '';
    const reason = isTentative(statement, kind)
      ? 'tentative'
      : category && category !== kind
        ? label
          ? 'label-conflict'
          : 'category-conflict'
        : !category && kind !== 'action'
          ? 'unsupported-category'
          : '';
    matches.push({
      start,
      quote,
      context,
      contextStart: row?.start ?? first.index,
      statement,
      category,
      reason,
    });
  }
  return matches;
}

export function verify(notes, proposals, taken = new Set()) {
  const accepted = [],
    rejected = [];
  const sentences = sentenceSegmenter.segment(notes);
  const rows = sourceStatements(notes);
  let cleared = 0;
  const reject = (item, reason, extra = {}) =>
    rejected.push({
      kind: kinds.includes(item?.kind) ? item.kind : 'action',
      title: String(item?.title ?? '').slice(0, 180),
      quote: String(item?.quote ?? '').slice(0, 500),
      owner: typeof item?.owner === 'string' ? item.owner.slice(0, 80) : '',
      due: typeof item?.due === 'string' ? item.due.slice(0, 80) : '',
      reason,
      reasonText: reasons[reason],
      ...extra,
    });
  for (const item of proposals) {
    if (
      !item ||
      !kinds.includes(item.kind) ||
      typeof item.title !== 'string' ||
      !item.title.trim() ||
      typeof item.quote !== 'string' ||
      item.quote.trim().length < 8 ||
      item.quote.length > 500
    ) {
      reject(item, 'invalid');
      continue;
    }
    const matches = contexts(notes, sentences, rows, item.quote, item.kind);
    if (!matches.length) {
      reject(item, 'quote-not-found');
      continue;
    }
    const eligible = matches.filter(({ reason }) => !reason);
    if (matches.length > 1 && eligible.length !== 1) {
      reject(item, 'ambiguous-quote');
      continue;
    }
    const { start, quote, context, contextStart, statement, category, reason } = eligible[0] || matches[0];
    const end = start + quote.length;
    if (taken.has(quote)) {
      reject(item, 'duplicate');
      continue;
    }
    if (reason) {
      reject(item, reason, {
        quote: context,
        start: contextStart,
        end: contextStart + context.length,
        ...(context.trim() !== quote.trim() ? { modelQuote: quote } : {}),
        ...(reason === 'category-conflict' ? { expectedKind: category } : {}),
      });
      continue;
    }
    const rule = item.kind === 'action' ? metadata(quote) : { owner: '', due: '' };
    const fields = {};
    const modelSpans = {};
    const keep = (field, value, ruleValue) => {
      if (item.kind !== 'action') return '';
      if (typeof value !== 'string' || !value.trim()) {
        fields[field] = { status: 'uncertain', reason: 'No value proposed.' };
        return '';
      }
      const clean = value.trim().slice(0, 80);
      if (ruleValue && clean.toLowerCase() === ruleValue.toLowerCase()) {
        const index = quote.indexOf(ruleValue);
        fields[field] = {
          status: 'supported',
          quote: ruleValue,
          start: start + index,
          end: start + index + ruleValue.length,
        };
        const snippet = item.fieldEvidence?.[field === 'deadline' ? 'due' : field];
        if (snippet === ruleValue) modelSpans[field] = fields[field];
        return ruleValue;
      }
      fields[field] = ruleValue
        ? { status: 'contradicted', quote: ruleValue, proposed: clean }
        : { status: 'uncertain', reason: 'The excerpt does not explicitly establish this field.' };
      cleared++;
      return ruleValue;
    };
    // Keep the visible and exportable claim extractive. A real quote cannot
    // authorize arbitrary wording supplied by the model.
    const title = statement.slice(0, 180);
    const originalTitle = item.title.trim();
    taken.add(quote);
    const owner = keep('owner', item.owner, rule.owner),
      due = keep('deadline', item.due, rule.due);
    const priorLine = notes.slice(0, start).trimEnd().split('\n').at(-1)?.trim();
    const boundedSpan = (value, allowSpeaker = false) =>
      typeof value === 'string' &&
      value.trim() &&
      value.length <= 240 &&
      (quote.includes(value) || (allowSpeaker && priorLine === value + ':'))
        ? value
        : '';
    const proposedDue = boundedSpan(item.dueSpan);
    const proposedTask = boundedSpan(item.taskSpan);
    const suggestedSpans =
      item.kind === 'action'
        ? {
            taskSpan: withoutDeadlineSuffix(proposedTask, proposedDue, quote),
            ownerSpan: boundedSpan(item.ownerSpan, true) || owner,
            dueSpan: proposedDue || due,
          }
        : {};
    accepted.push({
      kind: item.kind,
      title,
      quote,
      start,
      end,
      owner,
      due,
      ...suggestedSpans,
      verification: {
        source: 'exact',
        interpretation: 'requires review',
        fields,
        certainty: category ? 'explicit wording' : 'requires clarification',
        currentValidity: 'requires a full-source policy check',
        executionEligibility: 'requires server authorization',
        ...(Object.keys(modelSpans).length ? { confirmedModelSpans: modelSpans } : {}),
        category: category ? 'supported' : 'requires review',
        claim: { status: 'source wording', ...(title !== originalTitle ? { replaced: true } : {}) },
        ...(matches.length > 1 ? { occurrence: 'only compatible context' } : {}),
      },
      origin: item.origin || 'Model proposal',
    });
  }
  return { accepted, rejected, cleared };
}

/** Keep offsets recoverable from the original evidence. Interior dates remain for grounding to review. */
function withoutDeadlineSuffix(task, due, evidence) {
  if (!task || !due) return task;
  const suffixEnd = task.trimEnd().length;
  // Sentence punctuation may follow the date in the task proposal.
  const end = task.slice(0, suffixEnd).endsWith(due)
    ? suffixEnd
    : task.slice(0, suffixEnd).replace(/[.!?]+$/, '').trimEnd().length;
  if (!task.slice(0, end).endsWith(due)) return task;
  const prefix = task.slice(0, end - due.length);
  if (!/\s$/u.test(prefix)) return task;
  const trimmed = prefix.replace(/\s+(?:no\s+later\s+than|before|until|by|on)\s*$/iu, '').trim();
  return trimmed && evidence.includes(trimmed) ? trimmed : task;
}
