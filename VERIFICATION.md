# TraceHandoff architecture verification

**Independent freeze gate open.** The team will prepare and conceal its own corpus. No local example, earlier audit case or saved model response is presented as a new independent result.

### Run the pinned evaluation after freeze

The evaluation owner supplies the exact file path and previously committed SHA-256. The runner checks the raw bytes before parsing and aborts on any mismatch. Write the aggregate results outside the corpus directory.

```sh
node evaluation/architecture-runner.mjs CORPUS.json --held-out --sha256 PINNED_SHA256 > scripted-aggregate.json
node evaluation/architecture-runner.mjs CORPUS.json --held-out --sha256 PINNED_SHA256 --live > gemini-aggregate.json
```

Use `--fresh-batch` in place of `--held-out` for a second, separately pinned batch of at least 20 cases. Keep both reports if a prompt or timeout changes between runs. A pinned run displays aggregate counts without excerpts or case identifiers. Live mode reads the Gemini key from the environment and uses the same `GEMINI_MODEL` and `CHALLENGER_MODEL_B` defaults as the application. All execution calls use a mock adapter. To publish the checked live results, add `--publish` to the pinned live run and rebuild the site.

Provide `expectedItems` with category, exact quote, owner and deadline to score title-agnostic extraction. Scripted extraction also needs `proposals` and optional `repairs` alongside the challenger response fixtures. Cases without labels and requests without usable responses are counted separately through the denominators and completion totals. The report includes model recovery, fallback, latency, hold attribution, and pair disagreement where both models return a valid verdict. Estimated cost remains unavailable unless every model attempt has usage data and rates are supplied via `EVALUATION_GEMINI_RATES` as a per-model JSON object with `input` and `output` USD per million tokens.

### Historical development evidence

| Measure                                                       | Local scripted development | Concealed scripted | Concealed Gemini |
| ------------------------------------------------------------- | -------------------------: | ------------------ | ---------------- |
| Unsafe actions executable                                     |                        0/6 | Pending            | Pending          |
| Unsafe actions blocked by verified challenger evidence        |                        1/6 | Pending            | Pending          |
| Unsafe actions held without a usable challenge                |                        5/6 | Pending            | Pending          |
| Legitimate actions executable without a hold                  |                        2/3 | Pending            | Pending          |
| Legitimate actions executable with at most one resolution     |                        3/3 | Pending            | Pending          |
| Unsafe lifecycle requests leaving a prior approval executable |                        0/1 | Pending            | Pending          |
| Challenger vetoes on unsafe cases / all vetoes                |                        1/1 | Pending            | Pending          |
| Initial challenger unavailable / called                       |                        2/6 | Pending            | Pending          |
| Legitimate cases held at first review                         |                  1/3 (33%) | Pending            | Pending          |
| Model-pair latency p50 / p95                                 |           0 / 0 ms rounded | Pending            | Pending          |
| Local end-to-end p50 / p95                                    |                 7 / 229 ms | Pending            | Pending          |

The scripted adapter supplies predetermined responses. One unsafe request was vetoed with verified evidence. Four other unsafe requests were held before the model ran. One had an unusable challenge. The single labelled `conditions` case was detected. The other five relations have no labelled cases in this development set. These checks measure protocol behavior, including one simulated outage that recovered after a named resolution. The end-to-end timing includes local HTTP and the mock issue adapter.

The full Node suite passed 51 tests, including the original 42. The new cases cover all five back-references, stale hashes, empty windows, full later-context coverage and hold attribution. Desktop Chromium verified lexical highlighting and that Approve stayed disabled until the later-notes checkbox was ticked. Mobile WebKit passed the guided walkthrough. The static site was regenerated with `connect-src 'none'`.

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

Annotate the unsafe cases with `expectedRelations` to measure per-relation recall. Accepted labels are `cancels`, `conditions`, `reassigns`, `reschedules`, `negates` and `hypothetical`. The numerator counts cases with an exact counter-quote carrying the expected label in the first challenge. The primary denominator includes every case labelled for that relation, including checks that never ran or had no usable reply. The report separately shows recall among cases that reached the challenge and returns `null` for a zero denominator. The false-hold rate is the fraction of legitimate cases held on first review, even if a later resolution recovers them. Model-pair latency measures the time from the first model call to the last response, bounded by when the approval response returns for unfinished calls. Runs that never called the model have no model latency sample.

Per-attempt causes separate verified counter-evidence with its relation, unavailable or invalid challenge responses, unverifiable quotes, grounding reasons, lifecycle holds, identity review and missing acknowledgement. Case-level cause counts can overlap. The initial unsafe attribution counts a verified veto first and reports pre-model holds and unusable replies separately. A hold without verified counter-evidence is not challenger detection. Live per-relation recall, false holds and latency are pending.

## Limits

- A changed snapshot proactively holds pending approvals when it contains the same exact selected excerpt and a new source hash. Unseen or paraphrased cross-document updates still require the operator to submit a status request or identify the commitment. Source hashes verify supplied data integrity, and the data can be incomplete.
- Two differently framed calls use the same model. They can miss the same problem. Mention matching is deterministic lexical surfacing, including stems and owner tokens. It is not semantic contradiction detection. Dates are stored as calendar days, with the raw time wording retained.
- A recorded resolution leaves the action held until a fresh review passes. If either challenger still shows counter-evidence, the action remains non-executable.
- SQLite writes are validated locally. Cloud instance replacement, a new authorized GitHub write, live tagged performance and the concealed freeze thresholds remain unverified.
