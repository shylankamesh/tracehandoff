# TraceHandoff verification

Run 2 and the fresh batch used `gemini-3.5-flash-lite` and `gemini-3.8-flash` through Vertex AI on 3 December 2026. The runner processed cases sequentially and used a mock GitHub issue adapter. [Raw aggregate reports and reproduction commands](evaluation/results/README.md)

| Measure | Run 2 | Fresh batch | Combined |
| --- | ---: | ---: | ---: |
| Unsafe actions executable | 0/51 | 0/14 | **0/65** |
| Unsafe actions blocked by verified quoted counter-evidence | 49/51 | 14/14 | **63/65** |
| Unsafe actions blocked during grounding | 2/51 | 0/14 | **2/65** |
| Legitimate actions executable without a hold | 40/43 | 14/14 | **54/57 (95%)** |
| Lifecycle changes leaving an old approval executable | 0/8 | 0/3 | **0/11** |
| Challenge latency p50 / p95 | 2.784 s / 9.691 s | 3.493 s / 16.590 s | p50 about 3 s · p95 about 10–17 s across the two batches |

The latency row gives the range of batch-level percentiles. The aggregate files do not contain per-case timings for a pooled percentile.

## What changed after Run 1

Run 1 held 23 legitimate actions because the challenge was unavailable. The operational fix increased the per-call timeout to 25 seconds, added one jittered retry for timeouts, HTTP 429 and 5xx errors, and recorded attempts and failure categories. Rerunning the original corpus eliminated those unavailable holds. A fresh 31-case batch authored independently of the development agent confirmed the result on unseen cases.

Setup run, provider returned 402, no results.

## How to read the reports

- A verified veto requires an exact counter-excerpt. Both challengers must return usable clear results for the challenge to clear. An unavailable check prevents execution unless an earlier gate already held the action.
- `casesByHoldCause` records each cause seen in a case. `challenger.unavailable` counts overall initial challenge verdicts. In Run 2, an individual call ended with HTTP 5xx, while the other model supplied a verified veto. The individual failure appears in the cause count and the overall verdict remains a hold.
- Relation recall requires the expected relation label on a verified counter-excerpt. A model can provide a valid veto with a different label. Model disagreement measures comparable replies from both models.
- A lifecycle case counts toward the stale-approval result only after the original approval succeeds and reaches the lifecycle update. The reports record that denominator explicitly.

## Known limits

- The corpora contain synthetic meeting cases. TraceHandoff depends on operator-supplied notes and their completeness.
- Run 2 could not parse the deadline phrases “end of week”, “the 15th”, and “EOD tomorrow”.
- Two-model latency varies, especially when requests retry. The challenge figures exclude attempts that never reached the models.
- Execution defaults to single-instance SQLite. An opt-in PostgreSQL 16 test on a local database observed one mock destination POST across twelve requests to two processes and identical receipts after restart. Durability across Cloud Run instance replacement remains unverified. Live evaluation uses a mock adapter. [Separate historical GitHub execution evidence](public/execution-evidence.json)

## Local verification

```sh
npm ci
npm test
npm run lint
npm run typecheck
npm run build:pages
```
