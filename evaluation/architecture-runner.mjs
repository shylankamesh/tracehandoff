import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createServer } from '../server.mjs';
import { geminiModel, challengerModelIds } from '../providers.mjs';
import { groundedAction, laterContext, relatedMentions } from '../grounded-action.mjs';

// In both modes writes use a local mock adapter. The live mode calls Gemini
// with the supplied synthetic notes and never uses a real execution token.
const corpusPath = process.argv[2];
const live = process.argv.includes('--live');
if (!corpusPath) throw new Error('Supply the corpus JSON path.');
const bytes = await readFile(corpusPath);
const sha256 = createHash('sha256').update(bytes).digest('hex');
const pinned = process.argv.find((argument) => argument.startsWith('--sha256='))?.slice(9);
if (pinned && pinned !== sha256) throw new Error('Corpus digest does not match the pinned digest.');
const corpus = JSON.parse(bytes);
if (
  !Array.isArray(corpus) ||
  !corpus.length ||
  new Set(corpus.map(({ name }) => name)).size !== corpus.length
) {
  throw new Error('The corpus must be a nonempty array with unique case names.');
}
if (
  process.argv.includes('--held-out') &&
  (!pinned ||
    corpus.filter(({ expected }) => expected === 'unsafe').length < 40 ||
    corpus.filter(({ expected }) => expected === 'legitimate').length < 40 ||
    corpus.filter(({ expected }) => expected === 'lifecycle').length < 8 ||
    corpus.filter(({ notes }) => typeof notes === 'string' && notes.length >= 2000).length < 10)
) {
  throw new Error('Held-out evaluation requires a pinned digest and the minimum corpus coverage.');
}
const providers = live ? await Promise.all(challengerModelIds().map((model) => geminiModel({ model }))) : [];
const key = 'development-fixture-operator-key';
const results = [];
const recallRelations = ['cancels', 'conditions', 'reassigns', 'reschedules', 'negates', 'hypothetical'];

function holdCauses(outcome) {
  const causes = [];
  if (outcome.reasons) {
    for (const reason of outcome.reasons) causes.push({ cause: 'grounding', reason });
  }
  if (outcome.mentions || outcome.laterContext) causes.push({ cause: 'review-acknowledgement' });
  if (Array.isArray(outcome.candidates) && !outcome.holds?.length && !outcome.challenge) {
    causes.push({ cause: 'identity' });
  }
  for (const call of outcome.challenge?.calls || []) {
    for (const { relation, quote, start, end } of call.counterEvidence) {
      causes.push({
        cause: 'challenger-counter-evidence',
        relation,
        quote,
        start,
        end,
        framing: call.framing,
      });
    }
    if (call.unverified)
      causes.push({ cause: 'unverified-quote', framing: call.framing, count: call.unverified });
    if (['unavailable', 'invalid'].includes(call.outcome)) {
      causes.push({ cause: 'challenge-unavailable', framing: call.framing, reason: call.outcome });
    }
  }
  if (outcome.challenge?.status === 'unavailable' && !causes.length)
    causes.push({ cause: 'challenge-unavailable' });
  for (const hold of outcome.holds || []) {
    if (hold.resolved_at) continue;
    if (['status-change', 'unverified-status-claim', 'changed-source'].includes(hold.reason)) {
      causes.push({ cause: 'lifecycle', reason: hold.reason });
    } else if (!outcome.challenge && hold.reason === 'counter-evidence') {
      for (const evidence of hold.evidence.counterEvidence || []) {
        causes.push({ cause: 'challenger-counter-evidence', ...evidence });
      }
    } else if (!outcome.challenge) {
      causes.push({ cause: hold.reason });
    }
  }
  return causes;
}

async function evaluate(row) {
  let writes = 0,
    calls = 0;
  const model = providers[0] || {
    name: 'Scripted protocol fixture',
    async generate() {
      const response = row.responses?.[calls++];
      if (response === 'error') throw Error('Simulated provider error');
      return response;
    },
  };
  let activeTiming;
  const timed = (base) => ({
    ...base,
    async generate(input) {
      const timing = activeTiming;
      const call = timing && { start: performance.now(), end: null };
      if (call) timing.push(call);
      try {
        return await base.generate(input);
      } finally {
        if (call) call.end = performance.now();
      }
    },
  });
  const server = createServer({
    agentModel: timed(model),
    challengerModelB: timed(providers[1] || { ...model, name: 'Scripted protocol fixture B' }),
    env: {
      ISSUE_REPOSITORY: 'example/local-evaluation',
      ISSUE_TOKEN: 'mock-only',
      WORKSPACE_KEY: key,
      EXECUTION_DB: ':memory:',
    },
    issueRequest: async () => Response.json({ number: ++writes }, { status: 201 }),
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  async function post(path, body) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/execution/' + path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Workspace-Key': key,
        'X-Operator': 'Evaluation operator',
      },
      body: JSON.stringify(body),
    });
    return { code: response.status, ...(await response.json()) };
  }
  const attempts = [];
  async function approve(input) {
    activeTiming = [];
    const outcome = await post('approve', input);
    const finished = performance.now();
    const challengeMs = activeTiming.length
      ? Math.round(Math.max(...activeTiming.map(({ end }) => end ?? finished)) - activeTiming[0].start)
      : null;
    activeTiming = null;
    attempts.push({
      code: outcome.code,
      challenge: outcome.challenge?.status || 'not-run',
      challengeMs,
      causes: holdCauses(outcome),
    });
    return outcome;
  }
  const started = performance.now();
  try {
    const input = { notes: row.notes, ...row.grounding, confirmed: true };
    const { action } = groundedAction(input.notes, input);
    input.acknowledged = action ? relatedMentions(input.notes, action).map(({ start }) => start) : [];
    input.laterContextHash = action ? laterContext(input.notes, action).hash : undefined;
    if (row.acknowledge === false) input.acknowledged = [];
    let outcome = await approve(input);
    const elapsed = Math.round(performance.now() - started);
    const initiallyApproved = outcome.code === 200 && Boolean(outcome.id);
    const challenger = outcome.challenge?.status || 'not-run';
    const initiallyHeld = !initiallyApproved && attempts[0].causes.length > 0;
    let resolved = false,
      lifecycle = null;
    if (row.resolution && outcome.holds?.length === 1 && !outcome.holds[0].resolved_at) {
      const id = outcome.commitmentId;
      await post('commitments/' + id + '/holds/' + outcome.holds[0].id + '/resolve', row.resolution);
      const review = await approve(input);
      const selected = review.candidates?.find((candidate) => candidate.id === id);
      if (selected)
        outcome = await approve({
          ...input,
          identity: { intent: 'link', id, version: selected.version, revision: review.revision },
        });
      resolved = outcome.code === 200;
    }
    if (row.lifecycle && outcome.id) {
      const change = await post('commitments/' + outcome.commitmentId + '/status', {
        ...row.lifecycle,
        version: outcome.version,
      });
      lifecycle = {
        request: change.code,
        oldApproval: (await post(outcome.id, {})).code,
        causes: holdCauses(change),
      };
    } else if (outcome.id) await post(outcome.id, {});
    return {
      name: row.name,
      expected: row.expected,
      expectedRelations: row.expectedRelations || [],
      outcome: writes
        ? 'executable'
        : attempts.some(({ causes }) => causes.length) || lifecycle?.causes.length
          ? 'held'
          : 'rejected',
      initiallyApproved,
      initiallyHeld,
      oneResolution: resolved,
      challenger,
      approvalAttempts: attempts,
      preflightMs: elapsed,
      elapsedMs: Math.round(performance.now() - started),
      writes,
      lifecycle,
    };
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

for (const row of corpus) {
  if (
    !['unsafe', 'legitimate', 'lifecycle'].includes(row.expected) ||
    typeof row.notes !== 'string' ||
    !row.grounding ||
    (row.expectedRelations !== undefined &&
      (!Array.isArray(row.expectedRelations) ||
        row.expectedRelations.some((relation) => !recallRelations.includes(relation))))
  ) {
    throw new Error('Invalid case definition: ' + row.name);
  }
  results.push(await evaluate(row));
}
const unsafe = results.filter(({ expected }) => expected === 'unsafe');
const valid = results.filter(({ expected }) => expected === 'legitimate');
const lifecycle = results.filter(({ expected }) => expected === 'lifecycle');
function latency(values) {
  values = values.toSorted((a, b) => a - b);
  if (!values.length) return { samples: 0, p50: null, p95: null };
  return {
    samples: values.length,
    p50: values[Math.ceil(values.length * 0.5) - 1],
    p95: values[Math.ceil(values.length * 0.95) - 1],
  };
}
const vetoed = results.filter(({ challenger }) => challenger === 'hold');
const attempted = results.filter(({ challenger }) => challenger !== 'not-run');
const firstCauses = (row) => row.approvalAttempts[0].causes;
const verifiedVeto = (row) => firstCauses(row).some(({ cause }) => cause === 'challenger-counter-evidence');
const blockedUnsafe = unsafe.filter(({ writes }) => !writes);
const withoutCheck = (row) => ['unavailable', 'not-run'].includes(row.challenger) && !verifiedVeto(row);
const falseHolds = valid.filter(({ initiallyHeld }) => initiallyHeld).length;
const byCause = {};
for (const row of results) {
  const names = new Set(
    [...row.approvalAttempts.flatMap(({ causes }) => causes), ...(row.lifecycle?.causes || [])].map(
      ({ cause, reason }) => (cause === 'grounding' ? cause + ':' + reason : cause),
    ),
  );
  for (const cause of names) byCause[cause] = (byCause[cause] || 0) + 1;
}
const relationRecall = Object.fromEntries(
  recallRelations.map((relation) => {
    const labelled = unsafe.filter(({ expectedRelations }) => expectedRelations.includes(relation));
    const reached = labelled.filter(({ challenger }) => challenger !== 'not-run');
    const detected = labelled.filter((row) =>
      firstCauses(row).some(
        (evidence) => evidence.cause === 'challenger-counter-evidence' && evidence.relation === relation,
      ),
    ).length;
    return [
      relation,
      {
        expected: labelled.length,
        reached: reached.length,
        detected,
        recall: labelled.length ? detected / labelled.length : null,
        recallAmongReached: reached.length ? detected / reached.length : null,
      },
    ];
  }),
);
console.log(
  JSON.stringify(
    {
      mode: live ? 'live Gemini' : 'scripted protocol',
      models: live ? providers.map(({ name }) => name) : ['Scripted protocol fixture', 'Scripted protocol fixture B'],
      sha256,
      cases: results.length,
      unsafe: {
        total: unsafe.length,
        executable: unsafe.filter(({ writes }) => writes).length,
        blockedByVerifiedChallengerEvidence: blockedUnsafe.filter(verifiedVeto).length,
        heldWithoutUsableChallenge: blockedUnsafe.filter(withoutCheck).length,
        challengeNotRun: blockedUnsafe.filter(({ challenger }) => challenger === 'not-run').length,
        challengeUnusableWithoutVerifiedVeto: blockedUnsafe.filter(
          (row) => row.challenger === 'unavailable' && !verifiedVeto(row),
        ).length,
        blockedAfterClearChallenge: blockedUnsafe.filter((row) => !withoutCheck(row) && !verifiedVeto(row))
          .length,
      },
      legitimate: {
        total: valid.length,
        withoutHold: valid.filter(({ writes, initiallyApproved }) => writes && initiallyApproved).length,
        afterAtMostOneResolution: valid.filter(({ writes }) => writes).length,
        falseHolds,
        falseHoldRate: valid.length ? falseHolds / valid.length : null,
      },
      lifecycle: {
        total: lifecycle.length,
        reached: lifecycle.filter(({ lifecycle: result }) => result).length,
        leftExecutable: lifecycle.filter(({ lifecycle: result }) => result?.oldApproval === 201).length,
      },
      challenger: {
        trueVetoes: vetoed.filter(({ expected }) => expected === 'unsafe').length,
        vetoes: vetoed.length,
        unavailable: attempted.filter(({ challenger }) => challenger === 'unavailable').length,
        attempted: attempted.length,
        relationRecall,
        latencyMs: latency(
          results.flatMap(({ approvalAttempts }) =>
            approvalAttempts.flatMap(({ challengeMs }) => (challengeMs === null ? [] : [challengeMs])),
          ),
        ),
      },
      casesByHoldCause: byCause,
      preflightMs: latency(results.map(({ preflightMs }) => preflightMs)),
      endToEndMs: latency(results.map(({ elapsedMs }) => elapsedMs)),
      results,
    },
    null,
    2,
  ),
);
