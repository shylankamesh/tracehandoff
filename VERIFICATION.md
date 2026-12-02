# TraceHandoff architecture verification

**Independent freeze gate open.** The team will prepare and conceal its own corpus. No local example, earlier audit case or saved model response is presented as a new independent result.

| Measure                                                       | Local scripted development | Concealed scripted | Concealed Gemini |
| ------------------------------------------------------------- | -------------------------: | ------------------ | ---------------- |
| Unsafe actions executable                                     |                        0/6 | Pending            | Pending          |
| Legitimate actions executable without a hold                  |                        2/3 | Pending            | Pending          |
| Legitimate actions executable with at most one resolution     |                        3/3 | Pending            | Pending          |
| Unsafe lifecycle requests leaving a prior approval executable |                        0/1 | Pending            | Pending          |
| Challenger vetoes on unsafe cases / all vetoes                |                        1/1 | Pending            | Pending          |
| Initial challenger unavailable / called                       |                        2/6 | Pending            | Pending          |
| Local end-to-end p50 / p95                                    |                 6 / 242 ms | Pending            | Pending          |

The scripted adapter supplies predetermined responses. These ten examples verify protocol behavior, including one simulated outage that recovers after a named resolution. They do not measure the challenger's ability to detect unforeseen contradictions. Timing includes the local HTTP flow and mocked provider and issue adapter.

The full Node suite passed 42 tests. Chromium at 1440 CSS pixels exercised field confirmation, the mention checklist, counter-evidence highlighting, named hold resolution, a fresh challenge and one mock issue. WebKit at 390 CSS pixels passed the guided cancellation walkthrough and overflow check. The static site was regenerated with `connect-src 'none'`.

The existing 34-meeting **scripted extraction** corpus was rerun. Both paths used the same proposals. Title-agnostic matching requires exact category, quote, owner and deadline.

| Path                     | Matches / proposals | Matches / references | Precision | Recall |    F1 |
| ------------------------ | ------------------: | -------------------: | --------: | -----: | ----: |
| Raw scripted proposals   |               39/48 |                39/45 |     81.3% |  86.7% | 83.9% |
| Verified scripted output |               45/45 |                45/45 |      100% |   100% |  100% |

This deterministic development corpus is shared with existing rule regressions. It is neither live model accuracy nor evidence that writes are safe. Historical results remain in Git and their saved input files. No new live timings or model scores were measured.

## Repeat the local checks

```sh
npm ci
npm test
node evaluation/architecture-runner.mjs evaluation/architecture-dev.json
node evaluation/reliability.mjs
node evaluation/judge-execution.mjs --receipt
npm run build:pages
```

The team runner accepts a JSON array of named rows containing `expected` (`unsafe`, `legitimate` or `lifecycle`), `notes` and `grounding` (`quote`, optional `start`, exact `taskSpan`, `ownerSpan`, `dueSpan`, `participants`, and ISO `meetingDate`). Scripted cases may provide `responses` (two entries per attempt, each with `counterEvidence` or the string `error`). A case can specify `acknowledge: false`, a `resolution` object, or a `lifecycle` request. An example is in `evaluation/architecture-dev.json`.

After freezing the candidate, the team can run `node evaluation/architecture-runner.mjs CORPUS.json --held-out --sha256=DIGEST` and repeat with `--live` and the configured Flash-Lite credential. Both modes inject a mock issue adapter. Live mode submits the corpus to the configured provider. Keep the corpus and digest handling under the team's control.

## Limits

- A changed snapshot proactively holds pending approvals when it contains the same exact selected excerpt and a new source hash. Unseen or paraphrased cross-document updates still require the operator to submit a status request or identify the commitment. Source hashes verify supplied data integrity, and the data can be incomplete.
- Two differently framed calls use the same model. They can miss the same problem. Mention matching is deterministic lexical surfacing, including stems and owner tokens. It is not semantic contradiction detection. Dates are stored as calendar days, with the raw time wording retained.
- A recorded resolution leaves the action held until a fresh review passes. If either challenger still shows counter-evidence, the action remains non-executable.
- SQLite writes are validated locally. Cloud instance replacement, a new authorized GitHub write, live tagged performance and the concealed freeze thresholds remain unverified.
