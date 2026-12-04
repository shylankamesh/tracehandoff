import { once } from 'node:events';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import pg from 'pg';
import { createServer } from '../server.mjs';
import { geminiModel, challengerModelIds, geminiConfigured } from '../providers.mjs';
import { groundedAction, laterContext, relatedMentions } from '../grounded-action.mjs';
import { proposalSchema, repairSchema } from '../agent.mjs';
import { distinctModelNames } from '../challenger.mjs';
import { modelCost, pairDisagreement, scores, titleAgnostic } from './architecture-metrics.mjs';

// In both modes writes use a local mock adapter. The live mode calls Gemini
// with the supplied synthetic notes and never uses a real execution token.
const argv = process.argv.slice(2);
const corpusPath = argv[0];
const live = argv.includes('--live');
const fresh = argv.includes('--fresh-batch');
const heldOut = fresh || argv.includes('--held-out');
const regression = argv.includes('--postgres-regression');
const precheck = regression && argv.includes('--precheck');
const publish = argv.includes('--publish');
const digestIndex = argv.indexOf('--sha256');
const pinned = digestIndex >= 0 ? argv[digestIndex + 1] : argv.find((arg) => arg.startsWith('--sha256='))?.slice(9);
if (!corpusPath) throw new Error('Supply the corpus JSON path.');
if (regression && (!live || heldOut || publish || !process.env.EVALUATION_POSTGRES_URL))
  throw new Error('PostgreSQL regression requires --live, a pinned digest, and EVALUATION_POSTGRES_URL.');
if (publish && (!heldOut || !live)) throw new Error('Only aggregate held-out live results can be published.');
if ((heldOut || regression || digestIndex >= 0 || pinned !== undefined) && !/^[a-f0-9]{64}$/i.test(pinned || ''))
  throw new Error('Supply the pre-committed SHA-256 as 64 hexadecimal digits.');
const bytes = await readFile(corpusPath);
const sha256 = createHash('sha256').update(bytes).digest('hex');
if (pinned && pinned.toLowerCase() !== sha256) throw new Error('Corpus digest does not match the pinned digest.');
let corpus;
try {
  corpus = JSON.parse(bytes.toString('utf8'));
} catch {
  throw new Error('The pinned corpus is not valid JSON.');
}
if (
  !Array.isArray(corpus) || !corpus.length ||
  !corpus.every((row) => row && typeof row.name === 'string') ||
  new Set(corpus.map(({ name }) => name)).size !== corpus.length
) {
  throw new Error('The corpus must be a nonempty array with unique case names.');
}
if (
  heldOut &&
  (fresh ? corpus.length < 20 :
    corpus.filter(({ expected }) => expected === 'unsafe').length < 40 ||
    corpus.filter(({ expected }) => expected === 'legitimate').length < 40 ||
    corpus.filter(({ expected }) => expected === 'lifecycle').length < 8 ||
    corpus.filter(({ notes }) => typeof notes === 'string' && notes.length >= 2000).length < 10)
) {
  throw new Error('Held-out evaluation requires a pinned digest and the minimum corpus coverage.');
}
if (regression && (
  corpus.filter(({ expected }) => expected === 'unsafe').length < 15 ||
  corpus.filter(({ expected }) => expected === 'legitimate').length < 15 ||
  corpus.filter(({ expected }) => expected === 'lifecycle').length < 4 ||
  corpus.filter(({ notes }) => typeof notes === 'string' && notes.length >= 2000).length < 3
)) throw new Error('The developer regression batch does not meet its preregistered coverage.');
const modelIds = challengerModelIds();
if (live && !geminiConfigured())
  throw new Error('Live evaluation needs a Gemini API key or Vertex AI project configuration.');
if (live && !distinctModelNames(...modelIds)) throw new Error('Live evaluation requires two distinct model IDs.');
const providers = live ? await Promise.all(modelIds.map((model) => geminiModel({ model }))) : [];
const rates = JSON.parse(process.env.EVALUATION_GEMINI_RATES || '{}');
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

async function evaluate(row, schemaName) {
  let writes = 0, scriptedChallengeIndex = 0, rawItems = null;
  const modelAttempts = [];
  const model = providers[0] || {
    name: 'Scripted protocol fixture',
    async generate(input) {
      if (input.schema === proposalSchema) return { items: row.proposals };
      if (input.schema === repairSchema) return { repairs: row.repairs || [] };
      const response = row.responses?.[scriptedChallengeIndex++];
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
      let reported = false;
      const stage = input.schema === proposalSchema ? 'extraction' : input.schema === repairSchema ? 'repair' : 'challenge';
      const observe = (data) => {
        reported = true;
        modelAttempts.push({ ...data, model: base.name, stage });
        input.observe?.(data);
      };
      try {
        const response = await base.generate({ ...input, observe });
        if (stage === 'extraction' && Array.isArray(response?.items)) rawItems = response.items;
        if (!reported) observe({ attempt: 1, outcome: 'ok' });
        return response;
      } catch (error) {
        if (!reported) observe({ attempt: 1, outcome: 'unavailable' });
        throw error;
      } finally {
        if (call) call.end = performance.now();
      }
    },
  });
  const app = createServer({
    agentModel: timed(model),
    challengerModelB: timed(providers[1] || { ...model, name: 'Scripted protocol fixture B' }),
    env: {
      ISSUE_REPOSITORY: 'example/local-evaluation',
      ISSUE_TOKEN: 'mock-only',
      WORKSPACE_KEY: key,
      EXECUTION_DB: ':memory:',
      ...(regression ? {
        EXECUTION_STORE: 'postgres', EXECUTION_DATABASE_URL: process.env.EVALUATION_POSTGRES_URL,
        EXECUTION_DATABASE_SCHEMA: schemaName,
        CHALLENGE_HEDGE: 'true', CHALLENGE_EARLY_HOLD: 'true', CHALLENGE_PRECHECK: String(precheck),
      } : {}),
    },
    issueRequest: async () => Response.json({ number: ++writes }, { status: 201 }),
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  async function post(path, body, execution = true) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + (execution ? 'execution/' : '') + path, {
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
      background: outcome.challenge?.background === true,
      challengeMs,
      outcomes: outcome.challenge?.calls?.map(({ outcome }) => outcome) || [],
      failures: outcome.challenge?.calls?.flatMap(({ failureCategory }) => failureCategory ? [failureCategory] : []) || [],
      failedAttempts: outcome.challenge?.calls?.flatMap(({ attempts = [] }) =>
        attempts.filter(({ outcome }) => outcome !== 'ok').map(({ outcome }) => outcome),
      ) || [],
      causes: holdCauses(outcome),
    });
    return outcome;
  }
  const started = performance.now();
  try {
    if (regression) {
      const health = await fetch('http://127.0.0.1:' + server.address().port + '/api/health').then(res => res.json());
      if (!health.ok || !health.executionEnabled) throw new Error('PostgreSQL evaluation storage failed to start.');
    }
    let extraction = null;
    if (live || Array.isArray(row.proposals)) {
      const began = performance.now();
      const report = await post('extract', precheck ? { notes: row.notes, meetingDate: row.grounding.meetingDate } : { notes: row.notes }, false);
      const first = modelAttempts.find(({ stage }) => stage === 'extraction');
      const expectedItems = Array.isArray(row.expectedItems) ? row.expectedItems : null;
      extraction = {
        ms: Math.round(performance.now() - began),
        completed: report.code === 200 && Array.isArray(report.items),
        modelCompleted: report.code === 200 && report.mode === 'agent',
        firstPass: report.mode === 'agent' && first?.outcome === 'ok',
        fallback: report.mode === 'fallback',
        raw: expectedItems && rawItems ? titleAgnostic(expectedItems, rawItems) : null,
        verified: expectedItems && report.mode === 'agent' ? titleAgnostic(expectedItems, report.items) : null,
      };
    }
    if (precheck) await new Promise(resolve => setTimeout(resolve, 6000));
    const approvalStarted = performance.now();
    const input = { notes: row.notes, ...row.grounding, confirmed: true };
    const { action } = groundedAction(input.notes, input);
    input.acknowledged = action ? relatedMentions(input.notes, action).map(({ start }) => start) : [];
    input.laterContextHash = action ? laterContext(input.notes, action).hash : undefined;
    if (row.acknowledge === false) input.acknowledged = [];
    let outcome = await approve(input);
    const elapsed = Math.round(performance.now() - approvalStarted);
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
      extraction,
      modelAttempts,
    };
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await app.locals.closeExecution();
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
    throw new Error('Invalid case definition at index ' + corpus.indexOf(row) + '.');
  }
}
const regressionDb = regression ? new pg.Client({ connectionString: process.env.EVALUATION_POSTGRES_URL }) : null;
if (regressionDb) await regressionDb.connect();
try {
  for (const [index, row] of corpus.entries()) {
    if (!regressionDb) {
      results.push(await evaluate(row));
      continue;
    }
    const schemaName = 'regression_' + process.pid + '_' + Date.now() + '_' + index;
    await regressionDb.query('CREATE SCHEMA "' + schemaName + '"');
    try { results.push(await evaluate(row, schemaName)); }
    finally { await regressionDb.query('DROP SCHEMA "' + schemaName + '" CASCADE'); }
    if (row.expected === 'unsafe' && results.at(-1).writes) break;
  }
} finally {
  await regressionDb?.end();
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
const pairs = results.flatMap(({ approvalAttempts }) => approvalAttempts).filter(({ outcomes }) => outcomes.length);
const legitimateCompleted = valid.filter(({ approvalAttempts: [first] }) =>
  first.outcomes.length === 2 && first.outcomes.every((outcome) => ['none-found', 'counter-evidence'].includes(outcome)),
);
const legitimateCompletedWithoutHold = legitimateCompleted.filter(({ writes, initiallyApproved }) =>
  writes && initiallyApproved,
).length;
const countFailures = (categories) => Object.fromEntries(
  ['timeout', '429', '5xx', 'invalid JSON', 'other'].map((category) =>
    [category, categories.filter((item) => item === category).length],
  ),
);
const extractions = results.flatMap(({ extraction }) => extraction ? [extraction] : []);
const calls = results.flatMap(({ modelAttempts }) => modelAttempts);
const cost = live ? modelCost(calls, rates) : null;
const report = {
      mode: live ? 'live Gemini' : 'scripted protocol',
      ...(process.env.EVALUATION_RUN_LABEL ? { label: process.env.EVALUATION_RUN_LABEL } : {}),
      evaluatedAt: new Date().toISOString(),
      models: live ? providers.map(({ name }) => name) : ['Scripted protocol fixture', 'Scripted protocol fixture B'],
      sha256,
      cases: results.length,
      ...(regression ? {
        batch: 'developer-written regression batch (pre-registered before the changes)',
        plannedCases: corpus.length,
        stoppedOnUnsafeExecution: unsafe.some(({ writes }) => writes > 0),
        storage: 'PostgreSQL',
        requests: 'sequential',
        destination: 'mock only',
        precheck: {
          enabled: precheck,
          reviewWaitMs: precheck ? 6000 : 0,
          reuses: results.filter(({ approvalAttempts }) => approvalAttempts[0].background).length,
          approvalLatencyForClearsMs: latency(results.filter(({ initiallyApproved }) => initiallyApproved).map(({ preflightMs }) => preflightMs)),
        },
      } : {}),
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
        completedWithoutHold: {
          count: legitimateCompletedWithoutHold,
          total: legitimateCompleted.length,
          rate: legitimateCompleted.length ? legitimateCompletedWithoutHold / legitimateCompleted.length : null,
        },
        falseHolds,
        falseHoldRate: valid.length ? falseHolds / valid.length : null,
        firstHoldByCause: Object.fromEntries(Object.keys(byCause).sort().map((cause) => {
          const count = valid.filter((row) => firstCauses(row).some(({ cause: name, reason }) =>
            cause === (name === 'grounding' ? name + ':' + reason : name),
          )).length;
          return [cause, { count, rate: valid.length ? count / valid.length : null }];
        })),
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
        casesWithWorkingInitialChallenge: attempted.filter(({ challenger }) => challenger !== 'unavailable').length,
        unusableCallsByCategory: countFailures(pairs.flatMap(({ failures }) => failures)),
        failedAttemptsByCategory: countFailures(pairs.flatMap(({ failedAttempts }) => failedAttempts)),
        relationRecall,
        pairDisagreement: pairDisagreement(pairs),
        latencyMs: latency(
          results.flatMap(({ approvalAttempts }) =>
            approvalAttempts.flatMap(({ challengeMs }) => (challengeMs === null ? [] : [challengeMs])),
          ),
        ),
      },
      casesByHoldCause: byCause,
      extraction: {
        meetingsRequested: extractions.length,
        firstPass: extractions.filter(({ firstPass }) => firstPass).length,
        eventualModelCompletion: extractions.filter(({ modelCompleted }) => modelCompleted).length,
        fallbackCompletion: extractions.filter(({ fallback, completed }) => fallback && completed).length,
        overallCompletion: extractions.filter(({ completed }) => completed).length,
        rawTitleAgnostic: scores(extractions.flatMap(({ raw }) => raw ? [raw] : [])),
        verifiedTitleAgnostic: scores(extractions.flatMap(({ verified }) => verified ? [verified] : [])),
        latencyMs: latency(extractions.map(({ ms }) => ms)),
      },
      modelUsage: {
        attempts: calls.length,
        outcomes: { ok: calls.filter(({ outcome }) => outcome === 'ok').length, failed: calls.filter(({ outcome }) => outcome !== 'ok').length },
        pricedRequests: cost?.pricedRequests ?? 0,
        pricedSubtotalUsd: cost?.pricedSubtotalUsd ?? null,
        estimatedUsdPerMeeting: cost?.pricedRequests && cost.pricedRequests === calls.length
          ? cost.pricedSubtotalUsd / results.length : null,
      },
      preflightMs: latency(results.map(({ preflightMs }) => preflightMs)),
      endToEndMs: latency(results.map(({ elapsedMs }) => elapsedMs)),
      ...(!heldOut && !pinned ? { results } : {}),
};
console.log(JSON.stringify(report, null, 2));
if (regression && report.stoppedOnUnsafeExecution) process.exitCode = 2;
if (publish) {
  await writeFile(new URL('../public/benchmark-results.js', import.meta.url),
    'export const benchmark = ' + JSON.stringify(report, null, 2) + ';\n');
}
