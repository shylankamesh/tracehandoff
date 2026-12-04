import assert from 'node:assert/strict';
import { once } from 'node:events';
import { writeFile } from 'node:fs/promises';
import { createServer } from '../server.mjs';
import { fixtureEvidence as evidence } from './scripted-approval.mjs';

const env = {
  ISSUE_REPOSITORY: 'example/simulation',
  ISSUE_TOKEN: 'stub-only',
  WORKSPACE_KEY: 'simulation-key-for-in-process-tests',
  EXECUTION_DB: ':memory:',
};
let writes = 0;
const conditional = 'If the coordinator agrees, Maya will ship the kit by Friday.';
const model = {
  name: 'Scripted challenger',
  async generate({ user }) {
    return {
      counterEvidence: JSON.parse(user).notes.includes(conditional)
        ? [{ quote: conditional, relation: 'conditions' }]
        : [],
    };
  },
};
const server = createServer({
  env,
  agentModel: model,
  challengerModelB: { ...model, name: 'Scripted challenger B' },
  issueRequest: async (_url, { method }) => {
    assert.equal(method, 'POST');
    return Response.json({ number: ++writes }, { status: 201 });
  },
}).listen(0, '127.0.0.1');
await once(server, 'listening');
const api = 'http://127.0.0.1:' + server.address().port + '/api/execution/';
async function post(path, body, status) {
  const response = await fetch(api + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Workspace-Key': env.WORKSPACE_KEY,
      'X-Operator': 'Demo operator',
    },
    body: JSON.stringify(body),
  });
  const value = await response.json();
  assert.equal(response.status, status, JSON.stringify(value));
  return value;
}
const steps = [];
const issueEvidence = (quote, fields) => ({
  quote,
  notes: quote,
  participants: [fields.ownerSpan],
  meetingDate: '2026-12-02',
  ...fields,
  confirmed: true,
  acknowledged: [],
});
try {
  const blocked = await post(
    'approve',
    issueEvidence(conditional, { ownerSpan: 'Maya', taskSpan: 'ship the kit', dueSpan: 'Friday' }),
    409,
  );
  const objections = blocked.challenge.calls[0].counterEvidence;
  steps.push({
    label: 'Check conditional task',
    title: 'Conditional task blocked',
    quote: conditional,
    summary:
      'Both simulated challenger calls returned the exact conditional excerpt. The API held the action.',
    policy: objections.map((evidence) => ({
      passed: false,
      explanation: 'Verified conditional evidence vetoed execution.',
      evidence,
    })),
  });

  const valid = 'Élodie: I’ll update the registration form by Monday.';
  const original = await post(
    'approve',
    issueEvidence(valid, {
      ownerSpan: 'Élodie',
      taskSpan: 'update the registration form',
      dueSpan: 'Monday',
    }),
    200,
  );
  steps.push({
    label: 'Approve a natural-language commitment',
    title: 'Explicit commitment approved',
    quote: valid,
    summary:
      'The named operator verified the exact source fields. Both scripted checks returned no objection.',
    policy: original.policy,
  });

  const cancellation = 'The registration form task was cancelled.';
  const lifecycle = await post(
    'commitments/' + original.commitmentId + '/status',
    { notes: cancellation, quote: cancellation, status: 'cancelled', version: 1, confirmed: true },
    200,
  );
  assert.equal(lifecycle.status, 'hold');
  const stale = await post(original.id, {}, 409);
  steps.push({
    label: 'Read the later cancellation',
    title: 'Later cancellation blocked the earlier approval',
    quote: cancellation,
    summary:
      'The status request withdrew the pending approval. Retrying the older approval returned HTTP 409.',
    policy: stale.policy,
  });

  const first = 'Priya will send the accessibility checklist by Friday.';
  const changed = 'Ravi will send the accessibility checklist by Monday.';
  const context = 'The accessibility checklist is on the shared drive.';
  const approved = await post('approve', evidence(first), 200);
  const revised = evidence(changed, changed + '\n' + context);
  const related = await post('approve', { ...revised, acknowledged: [] }, 409);
  const match = await post('approve', revised, 409);
  assert.equal(related.mentions[0].quote, context);
  steps.push({
    label: 'Find the same work in a second meeting',
    title: 'Possible match needs confirmation',
    quote: changed,
    summary:
      'The operator acknowledged the shared-drive mention and reviewed the earlier excerpt: ' +
      match.candidates[0].quote,
  });

  const current = await post(
    'approve',
    {
      ...revised,
      identity: {
        intent: 'link',
        id: approved.commitmentId,
        version: approved.version,
        revision: match.revision,
      },
    },
    200,
  );
  const outdated = await post(approved.id, {}, 409);
  steps.push({
    label: 'Confirm match and try the old approval',
    title: 'Superseded approval blocked',
    quote: changed,
    summary: 'Version 2 kept the original identity. TraceGuard refused the version 1 approval.',
    policy: outdated.policy,
  });

  const receipt = await post(current.id, {}, 201);
  assert.deepEqual(await post(current.id, {}, 200), receipt);
  assert.equal(writes, 1);
  steps.push({
    label: 'Execute the new version and replay',
    title: 'The same receipt came back',
    quote: receipt.action.quote,
    summary: 'The simulation produced one mock issue and a replay returned the same receipt.',
    policy: receipt.policy,
    receipt: 'example/simulation #1 · commitment version ' + receipt.version,
  });
  await writeFile(
    new URL('../public/judge-evidence.js', import.meta.url),
    'export const judgeSteps = ' + JSON.stringify(steps, null, 2) + ';\n',
  );
  if (process.argv.includes('--receipt'))
    console.log(JSON.stringify({ simulation: true, ...receipt }, null, 2));
} finally {
  await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
}
