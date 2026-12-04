import test from 'node:test';
import assert from 'node:assert/strict';
import { cueTime, parseTranscript } from '../public/transcript.mjs';
import { groundedAction } from '../grounded-action.mjs';
import { extractLocally } from '../local-extract.mjs';

const utterance = 'I will publish the QA checklist by Friday.';
const question = 'Who will check the figures?';
const expected = 'Priya: ' + utterance + '\nRavi: ' + question;

test('VTT import finds speakers, skips comments and maps the grounded action to its exact cue', () => {
  const imported = parseTranscript('meeting.vtt', [
    'WEBVTT', '', 'NOTE Ignore this metadata', '00:00:00.000 --> 00:00:01.000', 'Not spoken.', '',
    'qa-cue', '00:00:01.250 --> 00:00:04.500 align:start', '<v Priya>' + utterance + '</v>', '',
    '00:00:04.800 --> 00:00:06.000', '<v Ravi>' + question + '</v>',
  ].join('\n'));
  assert.equal(imported.text, expected);
  assert.deepEqual(imported.participants, ['Priya', 'Ravi']);
  const item = extractLocally(imported.text).items.find(({ kind }) => kind === 'action');
  assert.equal(item.owner, 'Priya');
  assert.deepEqual(cueTime(imported, item.start, item.end), { startTime: '00:00:01.250', endTime: '00:00:04.500' });
  const grounding = groundedAction(imported.text, {
    ...item, ownerSpan: 'Priya', taskSpan: 'publish the QA checklist', dueSpan: 'Friday',
    participants: imported.participants, meetingDate: '2026-12-02',
  });
  assert.deepEqual(grounding.reasons, []);
  assert.equal(grounding.action.owner, 'Priya');
});

test('SRT import omits cue numbers and keeps timestamps for both plain speaker labels', () => {
  const imported = parseTranscript('meeting.SRT', [
    '1', '00:00:01,000 --> 00:00:03,000', 'Priya: ' + utterance, '',
    '2', '00:00:03,000 --> 00:00:04,250', 'Ravi: ' + question,
  ].join('\r\n'));
  assert.equal(imported.text, expected);
  assert.deepEqual(imported.participants, ['Priya', 'Ravi']);
  const start = imported.text.indexOf(question);
  assert.deepEqual(cueTime(imported, start, start + question.length), {
    startTime: '00:00:03.000', endTime: '00:00:04.250',
  });
});

for (const [name, lines] of Object.entries({
  Zoom: ['Priya 00:01', utterance, 'Ravi 00:04', question],
  Meet: ['[00:01] Priya: ' + utterance, '[00:04] Ravi: ' + question],
  Teams: ['Priya', '00:01', utterance, 'Ravi', '00:04', question],
})) {
  test(name + ' plain transcript preserves speaker names and timestamps', () => {
    const imported = parseTranscript('meeting.txt', lines.join('\n'));
    assert.equal(imported.text, expected);
    assert.deepEqual(imported.participants, ['Priya', 'Ravi']);
    assert.deepEqual(cueTime(imported, 0, utterance.length), { startTime: '00:01', endTime: null });
  });
}

test('the character limit applies after normalization', () => {
  assert.equal(parseTranscript('meeting.txt', 'x'.repeat(12000)).text.length, 12000);
  assert.throws(() => parseTranscript('meeting.txt', 'x'.repeat(12001)), /12,000 characters/);
  assert.throws(() => parseTranscript('meeting.pdf', 'x'), /Choose a/);
  assert.throws(() => parseTranscript('empty.srt', '1'), /no readable/);
});
