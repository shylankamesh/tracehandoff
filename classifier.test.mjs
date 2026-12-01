import test from 'node:test';
import assert from 'node:assert/strict';
import {extract} from '../extract.mjs';

test('the local model classifies new unlabelled text and abstains on background and unknown text', async () => {
  const lines = [
    'We decided to use the lab for testing.',
    'I will email the venue tomorrow.',
    'What happens if the lab is closed?',
    'The previous event had good turnout.',
    'xqzxvx qxzzxv'
  ];
  const report = await extract(lines.join('\n'),{});
  assert.deepEqual(report.items.map(({kind,quote}) => [kind,quote]), [
    ['decision',lines[0]], ['action',lines[1]], ['question',lines[2]]
  ]);
  assert.equal(report.items[1].owner,'');
  assert.equal(report.items[1].due,'tomorrow');
});
