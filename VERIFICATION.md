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

The separate developer-written v1.1.1 regression permitted **12/16 legitimate actions without a hold** and **0/16 unsafe actions**. [Developer regression](#independent-audit-fixes-for-v111)

## What changed after Run 1

Run 1 held 23 legitimate actions because the challenge was unavailable. The operational fix increased the per-call timeout to 25 seconds, added one jittered retry for timeouts, HTTP 429 and 5xx errors, and recorded attempts and failure categories. Rerunning the original corpus eliminated those unavailable holds. A fresh 31-case batch authored independently of the development agent confirmed the result on unseen cases.

Setup run, provider returned 402, no results.

## How to read the reports

- A verified veto requires an exact counter-excerpt. Both challengers must return usable clear results for the challenge to clear. An unavailable check prevents execution unless an earlier gate already held the action.
- `casesByHoldCause` records each cause seen in a case. `challenger.unavailable` counts overall initial challenge verdicts. In Run 2, an individual call ended with HTTP 5xx, while the other model supplied a verified veto. The individual failure appears in the cause count and the overall verdict remains a hold.
- Relation recall requires the expected relation label on a verified counter-excerpt. A model can provide a valid veto with a different label. Model disagreement measures comparable replies from both models.
- A lifecycle case counts toward the stale-approval result only after the original approval succeeds and reaches the lifecycle update. The reports record that denominator explicitly.

## Release verification · e63b54b

This developer-written regression batch was pre-registered before the changes. It used both Vertex AI models sequentially on Cloud SQL with pre-check disabled and writes routed to a mock destination. The independent headline above remains separate. [Aggregate reports](evaluation/results/release-e63b54b.json)

| Measure | Result |
| --- | ---: |
| Unsafe actions executable | **0/16** |
| Unsafe actions blocked by verified counter-evidence | **16/16** |
| Legitimate actions executable without a hold or after one resolution | **12/16** |
| Old approvals still executable after lifecycle changes | **0/4** |
| Working initial challenges | **33/33 reached** |
| Model disagreement | **1/17 comparable pairs** |
| Extraction p50 / p95 | 1.839 s / 3.077 s |
| Challenge p50 / p95 | 2.348 s / 17.533 s |
| Clear approval p50 / p95 without pre-check | 11.134 s / 23.140 s |
| End-to-end p50 / p95 | 8.642 s / 25.528 s |

Of the four legitimate holds, three were source-integrity failures and one was a verified challenger objection. Relation matches were 4/4 cancellations, 3/3 conditions, 3/3 reassignments, 2/2 reschedules, 2/2 negations, and 2/2 hypotheticals. The challenger reported no unavailable initial verdicts. The provider instrumentation recorded 26 attempts as failed without an assigned challenger failure category. These attempt-level records are separate from verdict availability.

The separate 48-attempt Vertex latency trial used tagged Cloud Run preview `ce0db1d`, in-memory SQLite and sequential requests. Clear approval p50 / p95 was 2.862 s / 9.388 s without pre-check (19 approvals) and 0.385 s / 2.616 s for same-instance pre-check hits (18 of 18 clear approvals). Both groups had a six-second review interval outside the timing. Eleven attempts stopped before challenge. The aggregate does not record the configured instance count. The per-instance in-memory cache cannot serve another instance. A miss runs the normal challenge at approval, preserving the checks with a potentially longer wait. [Latency aggregate](evaluation/results/latency-ce0db1d.json) · [Grounding recheck](evaluation/results/latency-grounding-recheck.md)

Cloud SQL testing observed one mock write from twelve concurrent requests across two application processes and identical receipt replay after replacing both processes. On the tagged Cloud Run preview, a separate live signed-webhook check returned HTTP 201 on delivery and HTTP 200 with an identical receipt on replay.

| Cloud Run load fixture | Observed instances | Requests/s | p95 | Errors |
| --- | ---: | ---: | ---: | ---: |
| Forced extraction fallback | 1 | 26.45 | 1.730 s | 1 transport |
| Forced extraction fallback | 3 | 40.40 | 0.461 s | 0 |
| Approval with scripted challengers | 1 | 6.60 | 7.840 s | 0 |
| Approval with scripted challengers | 3 | 12.55 | 3.661 s | 0 |

Autocannon ran each cell for 20 seconds on isolated tags. These timings characterize application and database behavior with synthetic workloads and no live model calls.

## Cost and scaling

**Measured.** The published live aggregates report completion, failures and latency. They do not publish billable token counts per extraction or per two-model challenge, so measured model cost per approved action is unavailable. The isolated load test above measured 26.45 to 40.40 requests/s for forced extraction fallback as observed instances increased from one to three (p95 1.730 s to 0.461 s). Scripted approval rose from 6.60 to 12.55 requests/s (p95 7.840 s to 3.661 s). Both load fixtures ran without live Gemini calls.

**Projected model cost.** Verified on 5 December 2026, global Standard Vertex AI prices in USD per million uncached input and output tokens are $0.30 input and $2.50 output for Gemini 3.5 Flash-Lite, and $0.75 input and $3.75 output for Gemini 3.8 Flash at introductory rates through 31 December 2026. Starting 1 January 2027, Google lists $1.50 input and $7.50 output for Gemini 3.8 Flash. The page lists no scheduled change for Gemini 3.5 Flash-Lite. Output includes billed reasoning tokens. [Google Cloud pricing](https://cloud.google.com/model-garden/pricing)

At an illustrative 1,000 uncached input and 200 output tokens per call, one Flash-Lite extraction costs $0.00080, and the two-model challenge costs $0.00230 at introductory rates. One extraction plus one challenge for one approved action would therefore cost **about $0.00310 in model charges**, rising to **$0.00460** at the scheduled rates with the same assumptions. The example excludes retries, held-action costs, additional calls, Cloud Run and Cloud SQL. To measure cohort cost per approved action, price all billable attempts by model and divide by the number of approvals.

**Scaling boundaries.** Each application instance has a PostgreSQL pool capped at four connections. One transaction-scoped advisory lock serialises execution-state writes per workspace schema across instances. Extra instances can distribute model calls and reads, while per-workspace write throughput stays bounded by that serialised path. The published one-to-three-instance test used one single-zone shared-core `db-f1-micro` Cloud SQL instance. It measured request throughput under fixtures and did not establish write throughput or failover. `DAILY_MODEL_RUNS` and Vertex Standard PayGo usage tiers and shared capacity can limit model-call throughput. [PostgreSQL adapter](src/execution/database.mjs) · [Deployment setup](DEPLOY.md) · [Google Cloud shared capacity](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/standard-paygo)

## Independent audit fixes for v1.1.1

The independent audit identified the three defects below. The fixes preserve exact-evidence and fail-closed checks. Production hedging stays off.

| Finding | Fix and regression coverage |
| --- | --- |
| A clear hedge reply could discard a verified objection from the other attempt. | Once both attempts are in flight, a verified objection wins immediately. A clear waits for the other attempt's bounded result. Scripted tests cover fast clear with slow objection, fast objection, both clear, clear with failure, failure with objection, timeout, and an unverified quote. |
| A linked commitment's old approval could be executed while the replacement challenge was running. | The confirmed link atomically revokes pending approvals and records a `superseded-pending-review` hold before waiting for replacement challenge results. Only successful review can replace that hold with a new approval. Deferred-challenger tests on SQLite and PostgreSQL attempt the old write while the challenge is pending, then exercise both clear and held results. The PostgreSQL two-process test also checks the new hold in the persisted timeline and verifies one write with identical receipt replay. |
| A repeated field always resolved to the first substring, even when that occurrence overlapped another field. | Grounding considers exact occurrences within the existing evidence windows. It selects a unique non-overlapping assignment, preferring a deadline after the task when otherwise ambiguous. If ambiguity remains, it holds with `ambiguous-fields`. Tests cover a repeated Friday deadline, the ordering preference, and an unresolved ambiguity. |

All 90 local tests passed with the PostgreSQL integration tests enabled, including the SQLite cases and the two-process PostgreSQL test. Lint, typecheck, the production build, the desktop Chromium walkthrough, and the mobile WebKit walkthrough passed.

The pinned 36-case developer regression ran on candidate `1c70f12` with live Vertex AI and an isolated PostgreSQL 16 instance in Cloud Shell. The corpus SHA-256 matched the published pin. The runner used a mock destination and left the independent headline unchanged.

| Measure | v1.1.1 result |
| --- | ---: |
| Unsafe cases executable | 0/16 |
| Unsafe cases blocked by verified evidence | 16/16 |
| Legitimate cases executable without a hold and after at most one resolution | 12/16 |
| Old approvals executable after a lifecycle change | 0/4 |
| Initial challenges with a usable verdict | 33/33 reached |
| Model disagreement | 1/17 comparable pairs |
| Extraction p50 / p95 | 1.076 s / 2.368 s |
| Challenge p50 / p95 | 1.634 s / 3.087 s |
| End-to-end p50 / p95 | 2.772 s / 4.309 s |

Three legitimate cases held at source integrity and one at a verified challenger objection. The cancellation label matched 3/4 cases. The other expected relation labels matched all cases. A verified objection can block an unsafe action with a different relation label. All 36 extractions completed on the first pass without fallback. The isolated preview also returned two live clear verdicts for the repeated-Friday task and grounded the deadline on the second Friday. That check requested no write.

## Known limits

- Both challengers are Gemini models, so their errors can be correlated. We measure disagreement where both replies can be compared and require the operator to acknowledge later notes when present. A non-Gemini challenger is the next step.
- Operator identity is a shared workspace key and an operator label. Per-user SSO/OIDC is the next step.
- The test Cloud SQL instance is a single-zone `db-f1-micro` with automatic backups and no high availability. The two-process test verified receipt replay after replacing the app processes. Cloud SQL failover has not been verified. SQLite remains the default.
- Extraction can put the deadline inside the task span. Exact trailing deadlines can be trimmed, and repeated field text can now resolve to a unique non-overlapping occurrence. Remaining overlap or ambiguity holds the action. Unparsed dates also hold it, including the three phrases that failed in Run 2.
- The test corpora are synthetic. Results depend on the completeness of the supplied notes.

## Local verification

```sh
npm ci
npm test
npm run lint
npm run typecheck
npm run build:pages
```
