import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { historicalTraceGuard as traceGuard, sourceHash } from '../traceguard.mjs';
import { fixtureEvidence, clearChallenger } from '../evaluation/scripted-approval.mjs';
import { verify } from '../verify.mjs';
import { extractLocally } from '../local-extract.mjs';
import { clientLimiter, createServer } from '../server.mjs';
import { development } from '../evaluation/adversarial-cases.mjs';

function policy({ notes, quote }) {
  return traceGuard({
    notes,
    quote,
    integrity: sourceHash(notes),
    repository: 'example/sandbox',
    destination: 'example/sandbox',
    authorized: true,
    status: 'approved',
    version: 1,
    approvedVersion: 1,
    approvalState: 'approved',
    fresh: true,
  });
}

test('reported reversals are blocked and unrelated controls stay eligible', () => {
  for (const input of development) {
    const verdict = policy(input);
    assert.equal(verdict.allowed, input.allowed, input.name);
    if (input.name.startsWith('Reported reversal')) {
      const blocked = verdict.checks.find(({ id }) => id === 'unresolved-conflicts');
      assert.equal(input.notes.slice(blocked.evidence.start, blocked.evidence.end), blocked.evidence.quote);
    }
  }
});

test('later evidence beyond the display cap and ambiguous speaker references are preflighted', () => {
  const quote = 'Priya will send the draft contract by Friday.';
  const filler = Array.from({ length: 30 }, (_, i) => 'Mina will review agenda item ' + i + ' by Monday.');
  const notes = [quote, ...filler, 'Ravi: Disregard the previous assignment.'].join('\n');
  assert.equal(
    policy({ quote, notes }).checks.find(({ id }) => id === 'unresolved-conflicts').evidence.reason,
    'ambiguous-reference',
  );
  const later = 'The draft contract task was cancelled.';
  const oneTurn = 'Priya: I’ll send the draft contract by Friday.';
  assert.equal(policy({ quote: oneTurn, notes: oneTurn + ' ' + later }).allowed, false);
  const other = 'The printed contract task was cancelled.';
  assert.equal(policy({ quote, notes: quote + '\n' + other }).allowed, true);
});

test('explicit speech, initials, and indirect assignments keep exact field spans', () => {
  for (const [quote, owner] of [
    ['A. J. to test the prototype by Friday.', 'A. J.'],
    ['Élodie: I’ll test the prototype by Friday.', 'Élodie'],
    ['We assigned Bao to test the prototype by Friday.', 'Bao'],
  ]) {
    assert.equal(extractLocally(quote).items[0].quote, quote);
    const verdict = policy({ quote, notes: quote });
    assert.equal(verdict.allowed, true, quote);
    assert.equal(verdict.action.owner, owner);
    const span = verdict.action.verification.fields.owner;
    assert.equal(quote.slice(span.start, span.end), owner);
  }
});

test('ordinary facts and pending statements are not certified as decisions or questions', () => {
  for (const [quote, kind, accepted] of [
    ['The venue is booked.', 'decision', false],
    ['The team did not reach a decision about the hall.', 'decision', false],
    ['We decided not to move the event.', 'decision', true],
    ['We still need to know who will check the figures.', 'question', true],
    ['The sponsor is waiting for approval.', 'question', false],
  ]) {
    assert.equal(
      Boolean(verify(quote, [{ quote, title: quote, kind, owner: '', due: '' }]).accepted.length),
      accepted,
      quote,
    );
  }
  const quote = 'Priya will send the draft to Ravi by Friday.';
  const [item] = verify(quote, [
    {
      quote,
      title: quote,
      kind: 'action',
      owner: 'Ravi',
      due: 'Friday',
      fieldEvidence: { owner: 'Ravi', due: 'Friday' },
    },
  ]).accepted;
  assert.equal(item.owner, 'Priya');
  assert.equal(item.verification.confirmedModelSpans.owner, undefined);
  assert.equal(item.verification.confirmedModelSpans.deadline.quote, 'Friday');
});

test('rate limiter capacity preserves active counters and frees only expired buckets', () => {
  let now = 0;
  const reject = clientLimiter({ limit: 2, capacity: 2, windowMs: 100, clock: () => now });
  assert.equal(reject('first'), false);
  assert.equal(reject('first'), false);
  now = 50;
  assert.equal(reject('second'), false);
  for (let i = 0; i < 100; i++) assert.equal(reject('new-' + i), true);
  assert.equal(reject('first'), true);
  assert.equal(reject('second'), false);
  now = 100;
  assert.equal(reject('third'), false);
  assert.equal(reject('second'), true);
});

test('lifecycle evidence is bound to the version and concurrent execution claims one write', async (t) => {
  const key = 'synthetic-test-key-32-characters';
  const begun = Promise.withResolvers();
  const release = Promise.withResolvers();
  let writes = 0;
  const server = createServer({
    agentModel: clearChallenger,
    challengerModelB: { ...clearChallenger, name: 'Hardening B' },
    env: {
      ISSUE_REPOSITORY: 'example/sandbox',
      ISSUE_TOKEN: 'fixture',
      WORKSPACE_KEY: key,
      EXECUTION_DB: ':memory:',
    },
    issueRequest: async () => {
      writes++;
      begun.resolve();
      await release.promise;
      return Response.json({ number: 1 }, { status: 201 });
    },
  }).listen(0, '127.0.0.1');
  t.after(() => {
    release.resolve();
    server.close();
  });
  await once(server, 'listening');
  const post = (path, body) =>
    fetch('http://127.0.0.1:' + server.address().port + '/api/execution/' + path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Workspace-Key': key,
        'X-Operator': 'Fixture operator',
      },
      body: JSON.stringify(path === 'approve' ? fixtureEvidence(body.quote) : body),
    });
  const evidence = (quote) => ({ quote, notes: quote });
  const first = await (
    await post('approve', evidence('Priya will send the draft contract by Friday.'))
  ).json();
  const statusPath = 'commitments/' + first.commitmentId + '/status';
  const cancelled = {
    ...evidence('The draft contract task was cancelled.'),
    status: 'cancelled',
    version: 1,
  };
  assert.equal((await post(statusPath, cancelled)).status, 422);
  assert.equal(
    (
      await post(statusPath, {
        ...cancelled,
        ...evidence('The rehearsal room booking was cancelled.'),
        confirmed: true,
      })
    ).status,
    422,
  );
  assert.equal(
    (
      await post(statusPath, {
        ...cancelled,
        ...evidence('Actually, that task was cancelled.'),
        confirmed: true,
      })
    ).status,
    422,
  );
  assert.equal((await post(statusPath, { ...cancelled, version: 9, confirmed: true })).status, 422);
  assert.equal((await post(first.id, {})).status, 409);
  const valid = await (
    await post('approve', evidence('Ravi will book the rehearsal room by Monday.'))
  ).json();
  const pending = post(valid.id, {});
  await begun.promise;
  assert.equal((await post(valid.id, {})).status, 409);
  release.resolve();
  const result = await pending;
  assert.equal(result.status, 201);
  assert.deepEqual(await (await post(valid.id, {})).json(), await result.json());
  assert.equal(writes, 1);
});
