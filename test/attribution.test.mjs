import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, writeFile, rm, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

test('evaluation separates verified vetoes, unavailable calls and cases stopped before the model', async () => {
  const files = new URL('../evaluation/', import.meta.url);
  const corpus = JSON.parse(await readFile(new URL('architecture-dev.json', files), 'utf8'));
  const source = corpus.find(({ name }) => name === 'veto');
  corpus.push({
    ...source,
    name: 'unverified evidence',
    responses: [
      { counterEvidence: [] },
      { counterEvidence: [{ quote: 'Absent evidence', relation: 'conditions' }] },
    ],
  });
  const folder = await mkdtemp(join(tmpdir(), 'tracehandoff-metrics-'));
  const path = join(folder, 'corpus.json');
  try {
    await writeFile(path, JSON.stringify(corpus));
    const { stdout } = await promisify(execFile)(
      process.execPath,
      ['evaluation/architecture-runner.mjs', path],
      {
        cwd: new URL('../', import.meta.url),
      },
    );
    const report = JSON.parse(stdout);
    assert.equal(report.unsafe.executable, 0);
    assert.equal(report.unsafe.blockedByVerifiedChallengerEvidence, 1);
    assert.equal(report.unsafe.heldWithoutUsableChallenge, 6);
    assert.equal(report.unsafe.challengeNotRun, 4);
    assert.equal(report.unsafe.challengeUnusableWithoutVerifiedVeto, 2);
    assert.equal(report.casesByHoldCause['unverified-quote'], 1);
    assert.equal(report.casesByHoldCause.lifecycle, 1);
    assert.equal(report.casesByHoldCause['grounding:owner-unconfirmed'], 1);
    assert.deepEqual(report.challenger.relationRecall.conditions, {
      expected: 2,
      reached: 2,
      detected: 1,
      recall: 0.5,
      recallAmongReached: 0.5,
    });
    assert.equal(report.challenger.relationRecall.cancels.recall, null);
    assert.equal(report.legitimate.falseHoldRate, 1 / 3);
    assert.ok(report.challenger.latencyMs.samples > 0);
  } finally {
    await rm(path, { force: true });
    await rmdir(folder);
  }
});
