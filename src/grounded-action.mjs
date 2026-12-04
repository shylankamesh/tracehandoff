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

function spanIn(notes, text, start, end) {
  if (typeof text !== 'string' || !text.trim() || text.length > 240) return null;
  const offset = notes.indexOf(text, start);
  return offset >= start && offset + text.length <= end
    ? { quote: text, start: offset, end: offset + text.length }
    : null;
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
  const fields = {
    task: spanIn(notes, taskSpan, row.start, row.end),
    owner: spanIn(notes, ownerSpan, prefixStart, row.end),
    due: spanIn(notes, dueSpan, row.start, row.end),
  };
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
  if (spans.some((field, index) => index > 0 && spans[index - 1].end > field.start)) {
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
