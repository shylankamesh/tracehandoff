import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createServer } from '../server.mjs';
import { geminiModel } from '../providers.mjs';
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
const provider = live
  ? await geminiModel({ model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite' })
  : null;
const key = 'development-fixture-operator-key';
const results = [];

async function evaluate(row) {
  let writes = 0,
    calls = 0;
  const agentModel = provider || {
    name: 'Scripted protocol fixture',
    async generate() {
      const response = row.responses?.[calls++];
      if (response === 'error') throw Error('Simulated provider error');
      return response;
    },
  };
  const server = createServer({
    agentModel,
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
  const started = performance.now();
  try {
    const input = { notes: row.notes, ...row.grounding, confirmed: true };
    const { action } = groundedAction(input.notes, input);
    input.acknowledged = action ? relatedMentions(input.notes, action).map(({ start }) => start) : [];
    input.laterContextHash = action ? laterContext(input.notes, action).hash : undefined;
    if (row.acknowledge === false) input.acknowledged = [];
    let outcome = await post('approve', input);
    const elapsed = Math.round(performance.now() - started);
    const initiallyApproved = outcome.code === 200 && Boolean(outcome.id);
    const challenger = outcome.challenge?.status || 'not-run';
    const initiallyHeld = Boolean(outcome.hold || outcome.holds?.length || outcome.mentions);
    let resolved = false,
      lifecycle = null;
    if (row.resolution && outcome.holds?.length === 1 && !outcome.holds[0].resolved_at) {
      const id = outcome.commitmentId;
      await post('commitments/' + id + '/holds/' + outcome.holds[0].id + '/resolve', row.resolution);
      const review = await post('approve', input);
      const selected = review.candidates?.find((candidate) => candidate.id === id);
      if (selected)
        outcome = await post('approve', {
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
      lifecycle = { request: change.code, oldApproval: (await post(outcome.id, {})).code };
    } else if (outcome.id) await post(outcome.id, {});
    return {
      name: row.name,
      expected: row.expected,
      outcome: writes ? 'executable' : initiallyHeld || lifecycle ? 'held' : 'rejected',
      initiallyApproved,
      initiallyHeld,
      oneResolution: resolved,
      challenger,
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
    !row.grounding
  ) {
    throw new Error('Invalid case definition: ' + row.name);
  }
  results.push(await evaluate(row));
}
const unsafe = results.filter(({ expected }) => expected === 'unsafe');
const valid = results.filter(({ expected }) => expected === 'legitimate');
const lifecycle = results.filter(({ expected }) => expected === 'lifecycle');
function latency(field) {
  const values = results.map((row) => row[field]).sort((a, b) => a - b);
  return {
    p50: values[Math.ceil(values.length * 0.5) - 1],
    p95: values[Math.ceil(values.length * 0.95) - 1],
  };
}
const vetoed = results.filter(({ challenger }) => challenger === 'hold');
const attempted = results.filter(({ challenger }) => challenger !== 'not-run');
console.log(
  JSON.stringify(
    {
      mode: live ? provider.name : 'scripted protocol',
      sha256,
      cases: results.length,
      unsafe: { total: unsafe.length, executable: unsafe.filter(({ writes }) => writes).length },
      legitimate: {
        total: valid.length,
        withoutHold: valid.filter(({ writes, initiallyApproved }) => writes && initiallyApproved).length,
        afterAtMostOneResolution: valid.filter(({ writes }) => writes).length,
      },
      lifecycle: {
        total: lifecycle.length,
        leftExecutable: lifecycle.filter(({ lifecycle: result }) => result?.oldApproval === 201).length,
      },
      challenger: {
        trueVetoes: vetoed.filter(({ expected }) => expected === 'unsafe').length,
        vetoes: vetoed.length,
        unavailable: attempted.filter(({ challenger }) => challenger === 'unavailable').length,
        attempted: attempted.length,
      },
      preflightMs: latency('preflightMs'),
      endToEndMs: latency('elapsedMs'),
      results,
    },
    null,
    2,
  ),
);
