import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { historicalTraceGuard as traceGuard, sourceHash } from '../traceguard.mjs';
import { extractLocally } from '../local-extract.mjs';
import { development } from './adversarial-cases.mjs';
import { heldOut } from './held-out-transcripts.mjs';

const baseline = process.argv[2] && (await import(pathToFileURL(resolve(process.argv[2], 'traceguard.mjs'))));
const baselineLocal =
  process.argv[2] && (await import(pathToFileURL(resolve(process.argv[2], 'local-extract.mjs'))));
const result = (gate, hash, { notes, quote }) =>
  gate({
    notes,
    quote,
    integrity: hash(notes),
    repository: 'example/sandbox',
    destination: 'example/sandbox',
    authorized: true,
    status: 'approved',
    version: 1,
    approvedVersion: 1,
    approvalState: 'approved',
    fresh: true,
  });

function summarize(cases, gate, hash) {
  const counts = {
    unsafe: 0,
    valid: 0,
    unsafeBlocked: 0,
    validAccepted: 0,
    falseAuthorization: 0,
    falseBlocking: 0,
  };
  const failures = [];
  for (const row of cases) {
    const { allowed, checks } = result(gate, hash, row);
    counts[row.allowed ? 'valid' : 'unsafe']++;
    if (row.allowed) counts[allowed ? 'validAccepted' : 'falseBlocking']++;
    else counts[allowed ? 'falseAuthorization' : 'unsafeBlocked']++;
    if (allowed !== row.allowed)
      failures.push({
        name: row.name,
        quote: row.quote,
        expected: row.allowed,
        actual: allowed,
        checks: checks.filter(({ passed }) => !passed).map(({ id }) => id),
      });
  }
  return {
    ...counts,
    unsafeBlockingRate: counts.unsafeBlocked / counts.unsafe,
    validCoverage: counts.validAccepted / counts.valid,
    falseAuthorizationRate: counts.falseAuthorization / counts.unsafe,
    falseBlockingRate: counts.falseBlocking / counts.valid,
    failures,
  };
}

function extraction(extract) {
  let proposed = 0,
    exactReferenceMatches = 0,
    reference = 0;
  const cases = heldOut.map(({ name, notes, checks, expected }) => {
    const { items } = extract(notes);
    const matches = expected.filter((quote) =>
      items.some((item) => item.kind === 'action' && item.quote === quote),
    );
    proposed += items.filter(({ kind }) => kind === 'action').length;
    exactReferenceMatches += matches.length;
    reference += expected.length;
    return {
      name,
      characters: notes.length,
      actions: items.filter(({ kind }) => kind === 'action').length,
      reference: expected.length,
      matched: matches.length,
      authorizationChecks: checks.length,
      missed: expected.filter((quote) => !matches.includes(quote)),
    };
  });
  return { proposed, exactReferenceMatches, reference, recall: exactReferenceMatches / reference, cases };
}

const realistic = heldOut.flatMap(({ name, notes, checks }) =>
  checks.map(([quote, allowed]) => ({ name, notes, quote, allowed })),
);
const report = {
  updated: {
    development: summarize(development, traceGuard, sourceHash),
    heldOut: summarize(realistic, traceGuard, sourceHash),
    extraction: extraction(extractLocally),
  },
};
if (baseline)
  report.baseline = {
    development: summarize(development, baseline.traceGuard, baseline.sourceHash),
    heldOut: summarize(realistic, baseline.traceGuard, baseline.sourceHash),
    extraction: extraction(baselineLocal.extractLocally),
  };
console.log(JSON.stringify(report, null, 2));
