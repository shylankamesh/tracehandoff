// @ts-check
import { createHash } from 'node:crypto';
import * as chrono from 'chrono-node';
import { sourceStatements, speakerLine } from './local-extract.mjs';

const normalize = (value) => value.normalize('NFKC').trim().toLocaleLowerCase('en');
const validDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
};

export function deadlineDate(text, meetingDate) {
  if (!validDate(meetingDate)) return null;
  if (validDate(text)) return text;
  const reference = new Date(meetingDate + 'T12:00:00Z');
  const [entry, ...rest] = chrono.parse(text, { instant: reference, timezone: 0 }, { forwardDate: true });
  if (
    !entry ||
    rest.length ||
    entry.end ||
    entry.index !== 0 ||
    entry.text.length !== text.length ||
    (!entry.start.isCertain('weekday') && !entry.start.isCertain('day'))
  )
    return null;
  const value = entry.start;
  const iso = [value.get('year'), value.get('month'), value.get('day')]
    .map((part, index) => String(part).padStart(index === 0 ? 4 : 2, '0'))
    .join('-');
  return validDate(iso) ? iso : null;
}

function spansIn(notes, text, start, end) {
  if (typeof text !== 'string' || !text.trim() || text.length > 240) return [];
  const spans = [];
  for (let offset = notes.indexOf(text, start); offset >= start && offset + text.length <= end;
    offset = notes.indexOf(text, offset + 1)) {
    spans.push({ quote: text, start: offset, end: offset + text.length });
  }
  return spans;
}

// For a given order, the earliest and latest valid assignments bound every
// other assignment. Their offsets differ exactly when that order is ambiguous.
function orderedFields(options, order, reverse = false) {
  const assignment = {};
  let boundary = reverse ? Infinity : -Infinity;
  for (const field of reverse ? order.toReversed() : order) {
    const span = reverse
      ? options[field].findLast(({ end }) => end <= boundary)
      : options[field].find(({ start }) => start >= boundary);
    if (!span) return null;
    assignment[field] = span;
    boundary = reverse ? span.start : span.end;
  }
  return assignment;
}

function selectFields(options) {
  for (const orders of [
    [['owner', 'task', 'due'], ['task', 'owner', 'due'], ['task', 'due', 'owner']],
    [['owner', 'due', 'task'], ['due', 'owner', 'task'], ['due', 'task', 'owner']],
  ]) {
    let chosen;
    for (const order of orders) {
      const first = orderedFields(options, order);
      if (!first) continue;
      const last = orderedFields(options, order, true);
      if (chosen || order.some(field => first[field].start !== last[field].start)) {
        return { reason: 'ambiguous-fields', fields: null };
      }
      chosen = first;
    }
    if (chosen) return { fields: chosen };
  }
  return { reason: 'overlapping-fields', fields: null };
}

// Models often quote a sentence without its speaker label ("Omar will book
// the lab" inside "Lena: Omar will book the lab"). When the excerpt sits at
// its stated offset inside exactly one source statement, use that whole
// statement so every later check sees the same evidence.
export function enclosingStatement(notes, quote, start) {
  if (typeof notes !== 'string' || typeof quote !== 'string' || !quote.trim() || !Number.isSafeInteger(start)) return null;
  if (start < 0 || notes.slice(start, start + quote.length) !== quote) return null;
  const rows = sourceStatements(notes);
  if (rows.some((row) => row.quote === quote && row.start === start)) return null;
  const containing = rows.filter((row) => row.start <= start && start + quote.length <= row.start + row.quote.length);
  return containing.length === 1 ? { quote: containing[0].quote, start: containing[0].start } : null;
}

export function groundedAction(notes, input = {}) {
  const { quote, start: chosen, taskSpan, ownerSpan, dueSpan, participants, meetingDate } = input;
  const rows = sourceStatements(notes);
  if (typeof quote !== 'string' || !quote.trim() || quote.length > 500)
    return { action: null, reasons: ['source-integrity'] };
  const matches = rows.filter((row) => row.quote === quote && (chosen === undefined || chosen === row.start));
  if (matches.length !== 1) return { action: null, reasons: ['source-integrity'] };
  const row = matches[0];
  const priorLine = notes.slice(0, row.start).trimEnd().split('\n').at(-1)?.trim();
  const priorSpeaker = priorLine && speakerLine.exec(priorLine + ' _')?.[1];
  const prefixStart =
    priorSpeaker && priorLine === priorSpeaker + ':'
      ? notes.lastIndexOf(priorLine, row.start - 1)
      : row.start;
  const options = {
    task: spansIn(notes, taskSpan, row.start, row.end),
    owner: spansIn(notes, ownerSpan, prefixStart, row.end),
    due: spansIn(notes, dueSpan, row.start, row.end),
  };
  const firstFields = { task: options.task[0] || null, owner: options.owner[0] || null, due: options.due[0] || null };
  const selected = Object.values(firstFields).every(Boolean) ? selectFields(options) : null;
  if (selected?.reason === 'ambiguous-fields') return { action: null, reasons: [selected.reason] };
  const fields = selected?.fields || firstFields;
  const parsedDeadline = fields.due && deadlineDate(fields.due.quote, meetingDate);
  const participantList =
    Array.isArray(participants) &&
    participants.length <= 100 &&
    participants.every((name) => typeof name === 'string' && name.trim() && name.length <= 80)
      ? participants
      : [];
  const ownerConfirmed =
    fields.owner && participantList.some((name) => normalize(name) === normalize(fields.owner.quote));
  const reasons = [];
  if (!Object.values(fields).every(Boolean)) reasons.push('missing-fields');
  if (!ownerConfirmed) reasons.push('owner-unconfirmed');
  if (!parsedDeadline) reasons.push('deadline-unparsed');
  const spans = Object.values(fields)
    .filter(Boolean)
    .sort((a, b) => a.start - b.start);
  if (selected?.reason === 'overlapping-fields' ||
    spans.some((field, index) => index > 0 && spans[index - 1].end > field.start)) {
    reasons.push('overlapping-fields');
  }
  return {
    reasons,
    action: {
      kind: 'action',
      quote,
      start: row.start,
      end: row.end,
      title: quote.slice(0, 180),
      owner: fields.owner?.quote || '',
      due: fields.due?.quote || '',
      fields,
      parsedDeadline,
      meetingDate,
    },
  };
}

const stop = new Set(
  'a an the of to in on for by at and or that this which with as about be is are was were been will can would could should have has had do does did not from it its i you we he she they them our your their'.split(
    ' ',
  ),
);
const words = (text) => (normalize(text).match(/[\p{L}\p{N}]+/gu) || []).filter((term) => !stop.has(term));
const stem = (word) => (word.length > 4 ? word.replace(/(?:ing|ed|s)$/, '') : word);

export function relatedMentions(notes, action) {
  const owner = new Set(words(action.owner));
  const task = new Set(words(action.fields.task?.quote || '').map(stem));
  return sourceStatements(notes).filter(
    (row) =>
      row.start !== action.start && words(row.quote).some((word) => owner.has(word) || task.has(stem(word))),
  );
}

export function laterContext(notes, action) {
  // The evidence end is exclusive, so an adjacent statement also belongs to the review.
  const statements = sourceStatements(notes)
    .filter(({ start }) => start >= action.end)
    .map(({ start, end, quote }) => ({ start, end, quote }));
  const hash = createHash('sha256')
    .update(JSON.stringify(statements.map(({ start, end, quote }) => [start, end, quote])))
    .digest('hex');
  return { statements, hash, count: statements.length };
}

export function laterContextMatches(acknowledgedHash, block) {
  return acknowledgedHash === block.hash || (block.count === 0 && acknowledgedHash === undefined);
}

export function mentionsMatch(acknowledged, mentions) {
  return (
    Array.isArray(acknowledged) &&
    acknowledged.length === mentions.length &&
    acknowledged.every(Number.isInteger) &&
    JSON.stringify(acknowledged.toSorted((a, b) => a - b)) ===
      JSON.stringify(mentions.map(({ start }) => start))
  );
}
