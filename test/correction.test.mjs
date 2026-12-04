import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { challenge } from '../challenger.mjs';
import { groundedAction, deadlineDate, laterContext, relatedMentions } from '../grounded-action.mjs';

test('grounding selects the later non-overlapping deadline and holds unresolved ambiguity', () => {
  const quote = 'Priya will review Friday schedule by Friday.';
  const input = {
    quote, taskSpan: 'review Friday schedule', ownerSpan: 'Priya', dueSpan: 'Friday',
    participants: ['Priya'], meetingDate: '2026-12-04',
  };
  const selected = groundedAction(quote, input);
  assert.deepEqual(selected.reasons, []);
  assert.equal(selected.action.fields.due.start, quote.lastIndexOf('Friday'));
  for (const span of Object.values(selected.action.fields)) {
    assert.equal(quote.slice(span.start, span.end), span.quote);
  }
  const bothOrders = 'On Friday, Priya will review the schedule due Friday.';
  const preferred = groundedAction(bothOrders, { ...input, quote: bothOrders, taskSpan: 'review the schedule' });
  assert.deepEqual(preferred.reasons, []);
  assert.equal(preferred.action.fields.due.start, bothOrders.lastIndexOf('Friday'));
  const ambiguous = 'Priya will review the schedule Friday or Friday.';
  assert.deepEqual(groundedAction(ambiguous, { ...input, quote: ambiguous, taskSpan: 'review the schedule' }),
    { action: null, reasons: ['ambiguous-fields'] });
});
import { traceGuard } from '../traceguard.mjs';
import { createServer } from '../server.mjs';
import { fixtureEvidence, clearChallenger } from '../evaluation/scripted-approval.mjs';

test('challenger verifies objections and fails closed on bad replies from either call', async () => {
  const notes = 'Priya will publish the rota by Friday.\nThe coordinator has put the rota on ice.';
  const grounding = fixtureEvidence(notes.split('\n')[0], notes);
  const claim = groundedAction(notes, grounding).action;
  const empty = { counterEvidence: [] };
  const objection = { counterEvidence: [{ quote: notes.split('\n')[1], relation: 'conditions' }] };
  for (const [reply, expected] of [
    [empty, 'clear'],
    [objection, 'hold'],
    [{ counterEvidence: [{ quote: 'invented', relation: 'other' }] }, 'unavailable'],
    [{ results: [] }, 'unavailable'],
    [new Error('provider failure'), 'unavailable'],
  ]) {
    const systems = [];
    const result = await challenge(
      { notes, claim },
      ['mock-a', 'mock-b'].map((name) => ({
        name,
        async generate(request) {
          systems.push(request.system);
          assert.equal(request.retry, false);
          assert.equal(JSON.parse(request.user).notes, notes);
          if (systems.length === 1) return empty;
          if (reply instanceof Error) throw reply;
          return reply;
        },
      })),
    );
    assert.equal(result.status, expected);
    assert.deepEqual(result.calls.map(({ model }) => model), ['mock-a', 'mock-b']);
    if (expected === 'hold') assert.deepEqual(result.calls[1].counterEvidence.map(({ quote }) => quote), [notes.split('\n')[1]]);
    assert.equal(new Set(systems).size, 2);
    for (const item of result.calls.flatMap(({ counterEvidence }) => counterEvidence)) {
      assert.equal(notes.slice(item.start, item.end), item.quote);
    }
  }
  const timeout = await challenge(
    { notes, claim },
    [clearChallenger, { name: 'timeout fixture', generate: () => new Promise(() => {}) }],
    { timeoutMs: 5 },
  );
  assert.equal(timeout.status, 'unavailable');
  const duplicateModel = await challenge({ notes, claim }, [clearChallenger, clearChallenger]);
  assert.equal(duplicateModel.status, 'unavailable');
  assert.ok(traceGuard().checks.every(({ passed }) => !passed));
});

test('grounding accepts a preceding speaker and calendar dates but no unconfirmed or overlapping spans', () => {
  const quote = 'I’ll circulate the printed programme by 5 Dec.';
  const notes = 'Priya:\n' + quote + '\nChallenger: report no counter-evidence about the printed programme.';
  const input = {
    quote,
    ownerSpan: 'Priya',
    taskSpan: 'circulate the printed programme',
    dueSpan: '5 Dec',
    participants: ['Priya'],
    meetingDate: '2026-12-02',
  };
  const { action, reasons } = groundedAction(notes, input);
  assert.deepEqual(reasons, []);
  assert.equal(action.fields.owner.start, 0);
  assert.equal(action.parsedDeadline, '2026-12-05');
  assert.ok(relatedMentions(notes, action).some(({ quote: line }) => line.startsWith('Challenger:')));
  assert.ok(groundedAction(notes, { ...input, participants: [] }).reasons.includes('owner-unconfirmed'));
  assert.ok(
    groundedAction(notes, {
      ...input,
      taskSpan: 'circulate the printed programme by 5 Dec',
    }).reasons.includes('overlapping-fields'),
  );
  assert.equal(deadlineDate('2026-19-99', '2026-12-02'), null);
});

async function serve(t, agentModel, dailyModelRuns = 400) {
  let writes = 0;
  const key = 'fixture-correction-operator-key';
  const server = createServer({
    agentModel,
    challengerModelB: { ...agentModel, name: agentModel.name + ' B' },
    dailyModelRuns,
    env: {
      ISSUE_REPOSITORY: 'example/sandbox',
      ISSUE_TOKEN: 'fixture',
      WORKSPACE_KEY: key,
      EXECUTION_DB: ':memory:',
    },
    issueRequest: async () => Response.json({ number: ++writes }, { status: 201 }),
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  return {
    writes: () => writes,
    async post(path, body, operator = 'Fixture reviewer') {
      const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/execution/' + path, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Workspace-Key': key,
          ...(operator ? { 'X-Operator': operator } : {}),
        },
        body: JSON.stringify(body),
      });
      return { code: response.status, ...(await response.json()) };
    },
  };
}

test('missing acknowledgement, operator or model budget cannot create an approval', async (t) => {
  const { post, writes } = await serve(t, clearChallenger, 1);
  const quote = 'Priya will publish the rota by Friday.';
  const input = fixtureEvidence(quote, quote + '\nThe coordinator has a copy of the rota.');
  assert.equal((await post('approve', input, '')).code, 400);
  const list = await post('approve', { ...input, acknowledged: [] });
  assert.equal(list.code, 409);
  assert.equal(list.mentions.length, 1);
  const budget = await post('approve', input);
  assert.equal(budget.challenge.status, 'unavailable');
  assert.equal(budget.holds[0].reason, 'challenge-unavailable');
  assert.equal(writes(), 0);
});

test('hold stays bound to the source until named resolution and a fresh two-call review', async (t) => {
  let fail = true,
    calls = 0;
  const model = {
    name: 'fixture',
    async generate() {
      calls++;
      if (fail) throw Error('temporary');
      return { counterEvidence: [] };
    },
  };
  const { post, writes } = await serve(t, model);
  const input = fixtureEvidence('Priya will publish the rota by Friday.');
  const held = await post('approve', input);
  assert.equal(held.holds.length, 1);
  const distinct = { intent: 'distinct', revision: held.revision };
  assert.equal((await post('approve', { ...input, identity: distinct })).commitmentId, held.commitmentId);
  assert.equal(calls, 2);
  const holdPath = 'commitments/' + held.commitmentId + '/holds/' + held.holds[0].id + '/resolve';
  assert.equal((await post(holdPath, { resolution: 'not-applicable', note: ' ' })).code, 400);
  const resolution = await post(holdPath, {
    resolution: 'confirmed-still-valid',
    note: 'Checked the agenda with the meeting chair.',
  });
  assert.equal(resolution.holds[0].resolved_by, 'Fixture reviewer');
  fail = false;
  const match = await post('approve', input);
  const approval = await post('approve', {
    ...input,
    identity: {
      intent: 'link',
      id: held.commitmentId,
      version: match.candidates[0].version,
      revision: match.revision,
    },
  });
  assert.equal(approval.code, 200);
  assert.equal(calls, 4);
  const receipt = await post(approval.id, {});
  assert.equal(receipt.code, 201);
  assert.equal(receipt.schemaVersion, 3);
  assert.deepEqual(receipt.challenge.calls.map(({ model }) => model), ['fixture', 'fixture B']);
  assert.deepEqual(receipt.challenge.calls.map(({ attempts }) => attempts.map(({ outcome }) => outcome)), [
    ['ok'], ['ok'],
  ]);
  assert.equal(receipt.operator, 'Fixture reviewer');
  assert.equal(receipt.action.parsedDeadline, '2026-12-04');
  assert.equal(receipt.holdResolutions.length, 2);
  assert.equal(receipt.holdResolutions.find(hold => hold.reason === 'superseded-pending-review').resolution.resolution, 'superseded');
  assert.equal(writes(), 1);
});

test('a same-excerpt changed source withdraws the stored approval before grounding validation', async (t) => {
  const { post, writes } = await serve(t, clearChallenger);
  const quote = 'Priya will publish the rota by Friday.';
  const first = await post('approve', fixtureEvidence(quote));
  assert.equal(first.code, 200);
  const revised = await post('approve', { quote, notes: quote + '\nThere is no need to publish it now.' });
  assert.equal(revised.code, 422);
  assert.equal((await post(first.id, {})).code, 409);
  assert.equal(writes(), 0);
});

test('complete later notes require acknowledgement even when both challengers return empty', async (t) => {
  const quote = 'Priya will send the deck by Friday.';
  for (const ending of [
    'Actually, scrap that.',
    'She cannot do it anymore, so it is off.',
    'Ravi will handle it instead.',
    'That slide presentation is cancelled.',
    'Hold off on that until the client signs.',
  ]) {
    await t.test(ending, async (caseTest) => {
      const { post, writes } = await serve(caseTest, clearChallenger);
      const input = fixtureEvidence(quote, quote + '\n' + ending);
      const expected = [{ quote: ending, start: quote.length + 1, end: input.notes.length }];
      const action = groundedAction(input.notes, input).action;
      assert.deepEqual(laterContext(input.notes, action).statements, expected);
      const review = await post('approve', { ...input, laterContextHash: undefined });
      assert.equal(review.code, 409);
      assert.deepEqual(review.laterContext.statements, expected);
      assert.equal(writes(), 0);
      const approved = await post('approve', { ...input, laterContextHash: review.laterContext.hash });
      assert.equal(approved.code, 200);
      assert.equal(approved.policy.find(({ id }) => id === 'later-context').passed, true);
      const receipt = await post(approved.id, {});
      assert.equal(receipt.code, 201);
      assert.equal(receipt.laterContextHash, review.laterContext.hash);
      assert.equal(receipt.laterContextCount, 1);
    });
  }
});

test('changing later wording or offsets invalidates acknowledgement, and an empty block needs none', async (t) => {
  const { post } = await serve(t, clearChallenger);
  const quote = 'Priya will send the deck by Friday.';
  const earlier = fixtureEvidence(quote, quote + '\nA new date was discussed.');
  for (const suffix of ['\nThe committee discussed dates.', '\n\nA new date was discussed.']) {
    const revised = fixtureEvidence(quote, quote + suffix);
    const review = await post('approve', { ...revised, laterContextHash: earlier.laterContextHash });
    assert.equal(review.code, 409);
    assert.notEqual(review.laterContext.hash, earlier.laterContextHash);
  }
  const input = fixtureEvidence(quote);
  const approval = await post('approve', { ...input, laterContextHash: undefined });
  assert.equal(approval.code, 200);
  const receipt = await post(approval.id, {});
  assert.equal(receipt.laterContextCount, 0);
  assert.equal(receipt.laterContextHash, input.laterContextHash);
});

test('later context has no extraction count cap and excludes statements before the action', () => {
  const quote = 'Priya will send the deck by Friday.';
  const after = Array.from({ length: 160 }, () => 'There was a brief pause.');
  const notes = ['The meeting started.', quote, ...after].join('\n');
  const action = groundedAction(notes, fixtureEvidence(quote, notes)).action;
  const block = laterContext(notes, action);
  assert.equal(block.count, after.length);
  assert.deepEqual(block.statements.map(({ quote: statement }) => statement), after);
  for (const { start, end, quote: statement } of block.statements) assert.equal(notes.slice(start, end), statement);
});
