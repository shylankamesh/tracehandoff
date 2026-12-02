import { readFile, writeFile } from 'node:fs/promises';
import { runAgent, extractPrompt, proposalSchema } from '../agent.mjs';
import { geminiModel } from '../providers.mjs';
import { meetings } from './meetings.mjs';
import { historicalTraceGuard as traceGuard, sourceHash } from '../traceguard.mjs';

const option = (name) =>
  process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined;
const from = option('--from');
const live = process.argv.includes('--live') && !from;
const provider = live ? await geminiModel({ model: process.env.GEMINI_MODEL }) : null;
const original = from ? JSON.parse(await readFile(from, 'utf8')) : null;
const adjudications = option('--review')
  ? JSON.parse(await readFile(option('--review'), 'utf8'))
  : original?.adjudications || {};
const totals = () => ({ correct: 0, unsupported: 0, missed: 0, titleMismatches: 0 });
const cases = [],
  omitted = [],
  reviewQueue = new Map();
const key = ({ kind, quote, owner, due }) => JSON.stringify([kind, quote, owner || '', due || '']);
const titleKey = (value) =>
  value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

function measure(name, items, expected, scoring) {
  const remaining = new Map(expected.map((item) => [key(item), item]));
  let correct = 0;
  let titleMismatches = 0;
  for (const item of items) {
    const match = key(item);
    const reference = remaining.get(match);
    if (!reference) continue;
    const exact = [reference.title, reference.quote].map(titleKey).includes(titleKey(item.title));
    const annotated = (reference.aliases || []).map(titleKey).includes(titleKey(item.title));
    const id = sourceHash(JSON.stringify([name, match, titleKey(item.title)])).slice(0, 20);
    if (!exact && !annotated)
      reviewQueue.set(id, {
        id,
        meeting: name,
        quote: item.quote,
        title: item.title,
        kind: item.kind,
        owner: item.owner,
        due: item.due,
        reference: reference.title,
      });
    if (
      scoring === 'structured' ||
      exact ||
      (scoring === 'semantic' && (annotated || adjudications[id]?.decision === 'equivalent'))
    ) {
      correct++;
      remaining.delete(match);
    } else titleMismatches++;
  }
  return { correct, unsupported: items.length - correct, missed: remaining.size, titleMismatches };
}

async function evaluate({ name, sentences, expected, proposed }) {
  const notes = sentences.join('\n');
  const beginning = performance.now();
  const attempts = [],
    repairs = [];
  let initial;
  try {
    initial = provider
      ? await provider.generate({
          system: extractPrompt,
          user: notes,
          schema: proposalSchema,
          observe: (entry) => attempts.push(entry),
        })
      : { items: proposed.map(({ aliases, ...item }) => item) };
    if (!Array.isArray(initial?.items)) throw new Error('Invalid proposal response');
  } catch (error) {
    if (!live) throw error;
    return {
      name,
      failure:
        attempts.at(-1)?.outcome === 'ok' ? 'invalid-proposal' : attempts.at(-1)?.outcome || error.name,
      attempts,
      elapsedMs: Math.round(performance.now() - beginning),
    };
  }
  const baselineMs = performance.now() - beginning;
  let calls = 0;
  // Both paths start with the same initial model response.
  const agent = {
    name: provider?.name || 'Scripted proposals',
    async generate(input) {
      if (calls++ === 0) return initial;
      return provider
        ? provider.generate({ ...input, observe: (entry) => repairs.push(entry) })
        : { repairs: [] };
    },
  };
  const start = performance.now();
  let report;
  try {
    report = await runAgent(notes, agent);
  } catch (error) {
    if (!live) throw error;
    return {
      name,
      failure: 'invalid-proposal',
      attempts,
      repairs,
      elapsedMs: Math.round(performance.now() - beginning),
    };
  }
  const duration = Math.round(performance.now() - start);
  const fields = ({ kind, title, quote, owner, due }) => ({ kind, title, quote, owner, due });
  return {
    name,
    outputs: { baseline: initial.items.map(fields), verified: report.items.map(fields) },
    attempts,
    repairs,
    baselineMs: Math.round(baselineMs),
    verifiedMs: Math.round(baselineMs + duration),
    reasons: report.rejected.map((entry) => entry.reason),
  };
}

const concurrency = live ? 2 : 1;
const started = performance.now();
const rows = original ? [...original.cases, ...original.omitted] : [];
for (let i = 0; !from && i < meetings.length; i += concurrency) {
  rows.push(...(await Promise.all(meetings.slice(i, i + concurrency).map(evaluate))));
}
const baseline = totals(),
  verified = totals(),
  semantic = { baseline: totals(), verified: totals() };
const structured = { baseline: totals(), verified: totals() };
const references = new Map(meetings.map(({ name, expected }) => [name, expected]));
for (const row of rows) {
  if (row.failure) {
    omitted.push(row);
    continue;
  }
  const expected = references.get(row.name);
  const entry = { ...row };
  entry.structured = {};
  for (const [path, aggregate] of [
    ['baseline', baseline],
    ['verified', verified],
  ]) {
    entry[path] = measure(row.name, row.outputs[path], expected, 'strict');
    const adjudicated = measure(row.name, row.outputs[path], expected, 'semantic');
    const fields = measure(row.name, row.outputs[path], expected, 'structured');
    entry.structured[path] = fields;
    for (const field of Object.keys(aggregate)) {
      aggregate[field] += entry[path][field];
      semantic[path][field] += adjudicated[field];
      structured[path][field] += fields[field];
    }
  }
  cases.push(entry);
}

function metric({ correct, unsupported, missed, titleMismatches }) {
  return {
    correct,
    unsupported,
    missed,
    titleMismatches,
    precision: correct / (correct + unsupported || 1),
    recall: correct / (correct + missed || 1),
    f1: (2 * correct) / (2 * correct + unsupported + missed || 1),
  };
}
function percentile(values, fraction) {
  const sorted = values.toSorted((a, b) => a - b);
  return sorted.length ? sorted[Math.ceil(sorted.length * fraction) - 1] : null;
}
const quote = 'Priya will prepare the budget report by Friday.';
const repository = 'example/sandbox';
const parameters = {
  notes: quote,
  quote,
  integrity: sourceHash(quote),
  repository,
  destination: repository,
  authorized: true,
  status: 'approved',
  version: 1,
  approvedVersion: 1,
  approvalState: 'approved',
  fresh: true,
};
const denialCases = [
  { authorized: false },
  { fresh: false },
  { status: 'superseded', version: 2 },
  { claimed: true },
  { destination: 'other/repo' },
  { approvalState: 'revoked' },
  { integrity: 'changed' },
];
const denied = denialCases.filter((overrides) => !traceGuard({ ...parameters, ...overrides }).allowed).length;
const elapsed = [...cases.map(({ verifiedMs }) => verifiedMs), ...omitted.map(({ elapsedMs }) => elapsedMs)];
const result = {
  mode: original?.mode || provider?.name || 'scripted regression',
  meetings: cases.length,
  baseline: metric(baseline),
  verified: metric(verified),
  semantic: { baseline: metric(semantic.baseline), verified: metric(semantic.verified) },
  structured: { baseline: metric(structured.baseline), verified: metric(structured.verified) },
  operations: {
    scheduled: rows.length,
    firstPass: cases.filter(({ attempts }) => attempts.length <= 1).length,
    eventual: cases.length,
    failed: omitted.length,
    retried: rows.filter(({ attempts }) => attempts.length > 1).length,
    degradedRepairs: rows.filter(({ repairs }) => repairs?.some(({ outcome }) => outcome !== 'ok')).length,
    medianMs: percentile(elapsed, 0.5),
    p95Ms: percentile(elapsed, 0.95),
    successfulMedianMs: percentile(
      cases.map(({ verifiedMs }) => verifiedMs),
      0.5,
    ),
    wallMs: original?.operations.wallMs ?? Math.round(performance.now() - started),
  },
  execution: { denied, total: denialCases.length },
  omitted,
  cases,
  reviewQueue: [...reviewQueue.values()].sort((a, b) => a.id.localeCompare(b.id)),
  adjudications,
};
console.log(JSON.stringify(result, null, 2));
if (process.argv.includes('--publish')) {
  if (live || from || omitted.length)
    throw new Error('Only the scripted benchmark is published to the offline UI.');
  const { reviewQueue, adjudications, operations, semantic, ...publicResult } = result;
  delete publicResult.execution;
  publicResult.baseline = result.structured.baseline;
  publicResult.verified = result.structured.verified;
  publicResult.cases = cases.map(({ name, structured, reasons }) => ({ name, ...structured, reasons }));
  await writeFile(
    new URL('../public/benchmark-results.js', import.meta.url),
    'export const benchmark = ' + JSON.stringify(publicResult, null, 2) + ';\n',
  );
}
