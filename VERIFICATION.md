# TraceHandoff verification

## Adversarial hardening

The execution gate checks complete, bounded notes in source order, independently of the extraction display cap. It compares task wording and compatible action terms, names and deadlines, and reads later reversals. Ambiguous references to earlier assignments block execution. Lifecycle changes bind supporting evidence to the selected task and its current version. The limiter keeps bounded counters and rejects new clients when full until a bucket expires. A full map does not reset counters for active clients.

| Set | Unsafe blocked before → after | Valid accepted before → after | False authorizations before → after | False blocks before → after |
| --- | ---: | ---: | ---: | ---: |
| 27 targeted development cases | 8/17 → 17/17 | 10/10 → 10/10 | 9 → 0 | 0 → 0 |
| Five separate multi-speaker transcripts, 11 authorization checks | 2/3 → 3/3 | 4/8 → 8/8 | 1 → 0 | 4 → 0 |

The five authored synthetic transcripts range from 1,918 to 2,169 characters. Their reference actions cover what participants stated, even when a later statement made an earlier action ineligible. The local extractor matched 5 of 11 before and 11 of 11 after, with six and twelve action proposals respectively. Reference labels were fixed before scoring. These fixtures are a targeted engineering check, not an independently collected corpus. API tests separately check an unrelated or ambiguous cancellation, missing confirmation, stale versions, two simultaneous requests competing for one execution claim, and receipt replay. [Adversarial case-level results](evaluation/adversarial-results.json)

### Fair scoring on saved Flash-Lite responses

| Scoring rule | Raw model F1 | Verified F1 |
| --- | ---: | ---: |
| Title-agnostic exact quote, category, owner and deadline | 88.9% | 91.8% |
| Semantic claim review with exact structured fields | 82.8% | 91.8% |
| Strict normalized title adherence | 22.2% | 91.8% |

This is a re-score of the same saved initial and verified responses from the earlier Flash-Lite release. It does not measure a new live run with the updated prompt and verifier. An AI-assisted pass adjudicated 28 otherwise unannotated title mismatches using the titles and excerpts, accepting 25 and marking three incomplete. This is not independent human adjudication. Strict title scoring favors extractive output and is a wording check. Title-agnostic scoring counts 44 of 45 reference items before verification and 45 of 45 after. Eight verified proposals remained unmatched under that check. All 34 meetings completed on the first attempt in the saved run, with zero fallback responses and 1.054 s median and 1.360 s p95 latency. The separate historical operations experiment below includes measured fallback cases. [Title review decisions](evaluation/flash-lite-title-review.json) · [Saved model responses and operational timing](evaluation/flash-lite-evidence.json)

Reproduce the score with `node evaluation/reliability.mjs --from evaluation/flash-lite-evidence.json --review evaluation/flash-lite-title-review.json`. Compare the gates with `node evaluation/adversarial.mjs ../previous-release`, with the previous repo on `53b9394` and dependencies installed in both checkouts.

The source hash covers the supplied snapshot. It cannot establish that the meeting occurred or detect omitted later statements. The execution matcher is rule-based, operator authentication uses a shared key, and cloud instance replacement remains unverified. The public demo is a simulation and its separate execution evidence documents the single historical sandbox issue.

## Release operational comparison

Four profiles processed the same six synthetic meetings on 2 December 2026. Four meetings had failed in the earlier Flash trial and two served as controls. Profiles ran one after another, so upstream conditions could vary between profiles. Timings cover the local HTTP extraction through the final response and include retry waits and fallback where applicable. With six samples, the p95 is the slowest observed request.

| Profile | Concurrency | Deadlines | First-pass model | Retry recovery | Eventual model | Model failures | Fallback | App completion | Median / p95 |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Gemini 3.8 Flash | 1 | 18 s + 12 s | 2/6 | 1 | 3/6 | 3 | 3 | 6/6 | 18.27 / 24.54 s |
| Gemini 3.8 Flash | 2 | 18 s + 12 s | 2/6 | 1 | 3/6 | 3 | 3 | 6/6 | 19.30 / 26.68 s |
| Gemini 3.8 Flash | 2 | 30 s + 18 s | 1/6 | 1 | 2/6 | 4 | 4 | 6/6 | 41.15 / 43.49 s |
| Gemini 3.5 Flash-Lite | 2 | 18 s + 12 s | 6/6 | 0 | 6/6 | 0 | 0 | 6/6 | 1.16 / 1.18 s |

There were 23 HTTP 504 attempts across the Flash profiles, including both the initial and retry attempts. Flash showed the same completion count at concurrency one and two. Longer deadlines did not improve completion and substantially increased tail latency in this sample. The observations rule out concurrency above one as a requirement for these failures. The upstream cause is still unknown. App completion here means the extraction endpoint returned a usable, source-aligned result. It includes model and fallback responses, and supports no field-accuracy or production uptime claim. [Case-level operations evidence](evaluation/operations-evidence.json) · [Google model lifecycle](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/model-versions)

Fallback and local-only extraction are explicitly labelled in the UI. Neither extraction mode authorizes execution. The authenticated execution route independently verifies the source, commitment version, approval state, destination and claim. A fallback regression test forces an HTTP 504, checks the response label, and confirms the conditional source is still blocked before the issue adapter is called.

### Preview model selection

A separate full-suite Flash-Lite trial completed **34/34 first-pass** model requests at concurrency two. It needed zero retries, and had zero model failures. Measured provider and verification latency was **1.054 s median** and **1.360 s p95**. After verification, all 45 reference commitments were recovered and eight outputs remained unsupported or incomplete under strict scoring. Verified precision was 84.9%, recall 100% and F1 91.8%. The Flash-Lite report includes strict and pre-annotated-alias scoring. It did not receive a new AI-assisted title adjudication, so those results cannot be compared directly with the earlier Flash adjudicated scores. Flash-Lite is selected for the separate public release preview. [Full Flash-Lite data](evaluation/flash-lite-evidence.json)

### Release audit

- All 31 automated tests passed. `npm run build:pages` succeeded and `npm audit --omit=dev` reported zero known runtime dependency advisories on 2 December 2026.
- The tagged preview passed the guided example, policy steps, sanitized evidence download and responsive overflow check in Chromium at 1440 and 390 CSS pixels and WebKit at 390 CSS pixels. Firefox failed to start in this test environment, so Firefox compatibility is unverified.
- The browser run found no JavaScript page errors, failed app resources or broken internal anchors. Public source, verification and hackathon rules links resolved. The app returned an enforced Content Security Policy, no-store caching and `nosniff`. Public issue execution is disabled.
- Four simultaneous preview requests completed with Flash-Lite in 1.79–2.05 seconds. On Cloud Run, `tracehandoff-release-34596c2` has zero production traffic. The stable revision `tracehandoff-00003-mkq` still receives 100%. [Release preview](https://traceguard-release---tracehandoff-6qnzh7osla-el.a.run.app/)

## Final release candidate

### Gemini operations and quality

The final provider run sent 34 synthetic meetings to Gemini 3.8 Flash on 2 December 2026 with concurrency two. Both scored paths used each completed meeting's identical initial model response. First-pass completion was **18/34 (52.9%)**. One bounded retry recovered **5 of 16** retrying meetings, yielding **23/34 (67.6%)** eventual completion. Eleven meetings ended in HTTP 504 on both attempts. The earlier candidate recorded `AbortError` and later completed 32 of 34 with a separate retry batch. These were different trials, so we cannot attribute the change in coverage to the new retry policy. The response logs identify gateway timeouts on this trial without isolating the upstream cause.

| Latency measure | Time |
| --- | ---: |
| Median, including failed meetings and retry backoff | 7.782 s |
| p95, including failed meetings and retry backoff | 24.798 s |
| Median among completed meetings | 5.002 s |
| Whole benchmark, concurrency two | 294.692 s |

The elapsed time starts with the first call for each meeting and includes the verification path, any repair and retry waits. It excludes the time before a meeting is scheduled. Provider failures count in the operational table. The quality table covers only the 23 completed pairs.

| Title rubric | Path | Precision | Recall | F1 | Correct / reference | Unsupported or incomplete |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Strict | Raw Gemini | 12.5% | 14.3% | 13.3% | 4/28 | 28 |
| Strict | TraceHandoff | 84.8% | 100% | 91.8% | 28/28 | 5 |
| Semantically adjudicated | Raw Gemini | 81.3% | 92.9% | 86.7% | 26/28 | 6 |
| Semantically adjudicated | TraceHandoff | 84.8% | 100% | 91.8% | 28/28 | 5 |

Strict scoring requires normalized reference-title or excerpt wording alongside exact evidence, category, owner and deadline fields. The semantic rubric also accepts pre-annotated titles and reviewed equivalents. A separate, path-blinded assistant review assessed 19 previously unannotated title mismatches against their evidence. Seventeen were equivalent, one ambiguous, and one omitted the decision. For example, “Meeting location” omitted “on campus,” so it stayed incomplete. Both rubrics still require exact matching on the core fields. There was no independent human rater. Data is synthetic and supports a paired behavior comparison, with no field-accuracy claim. [Raw proposals, timings and adjudication record](evaluation/live-evidence.json)

Reproduce the scoring without calling Gemini:

```sh
node evaluation/reliability.mjs --from evaluation/live-evidence.json
```

The scripted 34-meeting regression scored 77.4% to 98.9% F1 under strict wording and 81.7% to 98.9% when annotated paraphrases were accepted. All seven policy-denial fixtures blocked execution.

### Identity, execution and persistence

- A new commitment ID is independent of the evidence fingerprint. A cross-meeting candidate needs operator confirmation. Linking revised evidence increments the server-side version and invalidates earlier pending approvals. Linking an already-executed task reuses its receipt. Matching uses words and a small synonym map, so unfamiliar paraphrases can require explicit operator identification.
- The original GitHub Actions run created one synthetic issue and passed the same-receipt assertion after an application restart. Its final list check failed before uploading. A second run used read-only direct issue verification with bounded polling and passed, uploading a sanitized artifact. The public JSON states what each run established. [Public execution evidence](public/execution-evidence.json) · [Read-only rerun, private sandbox](https://github.com/shylankamesh/tracehandoff-execution-sandbox/actions/runs/46917341592)
- The process-replacement test stopped one server process and started another against the same durable local SQLite file. It verified the stable ID and versions, stale approval rejection, existing receipt equality, and persistence and reconciliation of an in-flight claim using a mock adapter. Durable Cloud Run instance replacement remains unverified. The public judge preview keeps external issue writes disabled.

### Release checks

`npm test` passed all 31 tests. Chromium passed the guided demo, policy stages, evidence-file download and viewport check at 1280 and 390 CSS pixels against both the local server and the public preview. The local desktop browser also approved new evidence, reviewed a cross-meeting match and issued one mock request. `npm run build:pages` succeeded and produces the offline viewer. [Judge script](DEMO.md) · [Devpost copy](SUBMISSION.md) · [Student team pilot protocol](PILOT.md)

Cloud Run built source commit `7f0fd52` as revision `tracehandoff-final-7f0fd52`. It receives zero stable traffic and is accessible through its tag. The 100% production allocation still points to `tracehandoff-00003-mkq`. The public preview reports no configured execution repository. One synthetic live Gemini extraction returned one grounded action in 4.13 seconds. This was a deployment smoke check. [Tagged public preview](https://traceguard-final---tracehandoff-6qnzh7osla-el.a.run.app/)

The source, evidence files, preview, Devpost copy and recording script are ready. The walkthrough video, Devpost submission and consented student sessions are pending. The pilot protocol includes two synthetic meetings, a counterbalanced comparison and a blank results sheet.

## Previous candidate

## TraceGuard candidate

The scripted evaluation covers 34 synthetic meetings. It includes multi-speaker notes and an annotated paraphrase control. F1 was 81.7% before verification and 98.9% after. Unsupported or incomplete outputs moved from 10 to one, and all 45 reference items were recovered after verification. Pre-annotated paraphrases count as valid. Other differently worded titles remain mismatches pending human review and may be valid. Latency fields measure the live model and verification when the runner is invoked with `--live`. Scripted timings represent local computation only.

All seven policy-denial fixtures were blocked. The automated suite passes 28 tests, including a simulated lost GitHub response, recovery from the same SQLite file in a fresh instance, and blocks for unresolved conflicts and superseded approval versions.

### Live Gemini evaluation

Gemini 3.8 Flash completed 24 of 34 synthetic meetings on 2 December 2026 at candidate commit `d4ad92a`. Each completed meeting used the same initial model response for both scores. The scoring checks the evidence, category, owner, deadline and title, including annotated paraphrases. Ten meetings failed with `AbortError` and were excluded from both scores. These results apply to the completed synthetic meetings. Production accuracy and robustness under provider timeouts remain unmeasured.

| Metric | Raw Gemini | TraceHandoff |
| --- | ---: | ---: |
| Precision | 40.0% | 82.5% |
| Recall | 48.5% | 100% |
| F1 | 43.8% | 90.4% |
| Reference items recovered | 16/33 | 33/33 |
| Unsupported or incomplete under the rubric | 24 | 7 |
| Median elapsed time per completed meeting | 4.484 s | 4.485 s |

The latency includes the shared initial model call. Timing the verifier separately would require dedicated instrumentation. Reproduce with `node evaluation/reliability.mjs --live` with Gemini configured. The runner reports excluded cases in `omitted`.

### Follow-up for timed-out meetings

The first attempt used three simultaneous cases. A second attempt retried only the ten timed-out meetings at concurrency two. Eight completed. Robotics calibration and Campus network returned `AbortError` again. The table below pools one successful paired result per meeting across the two attempts. The first-attempt figures above remain separate.

| Metric | Raw Gemini | TraceHandoff |
| --- | ---: | ---: |
| Precision | 35.3% | 84.3% |
| Recall | 41.9% | 100% |
| F1 | 38.3% | 91.5% |
| Reference items recovered | 18/43 | 43/43 |
| Unsupported or incomplete under the rubric | 33 | 8 |

Coverage was 32 of 34 synthetic meetings. Timeouts counted toward the coverage figures but did not receive extraction scores. The pooled result describes accuracy on completed synthetic cases after one retry. It does not measure first-pass reliability or real-world accuracy.

### Real GitHub sandbox and Cloud Run

In a private sandbox, a real TraceGuard execution returned HTTP 201 and created one synthetic GitHub issue with its source excerpt. The workflow also verified HTTP 401 for an incorrect operator key and HTTP 422 for conditional evidence. After stopping the server and starting a new process against the same SQLite file, replay returned HTTP 200 and an identical receipt. The final repository-list call in the workflow returned zero immediately after creation, so the job failed and skipped uploading its receipt artifact. An independent direct GitHub read confirmed the issue and its source evidence. A later search of the sandbox returned only issue #1. Both evidence links require sandbox repository access. [GitHub issue](https://github.com/shylankamesh/tracehandoff-execution-sandbox/issues/1) · [Workflow run](https://github.com/shylankamesh/tracehandoff-execution-sandbox/actions/runs/46912480796)

The tagged [Cloud Run preview](https://traceguard-preview---tracehandoff-6qnzh7osla-el.a.run.app/) completed four simultaneous real extraction requests in 3.6, 4.8, 5.0 and 19.6 seconds. The guided demo and approved export preview also worked in desktop Chrome and at a 400 CSS pixel emulated viewport. The preview has GitHub writes disabled. The sandbox exercise verifies SQLite persistence across processes on one runner. Cloud Run replacement and multi-instance database durability remain unverified.

## Earlier releases

## Current guided-demo and category release

The current scripted evaluation covers 33 synthetic meetings, including three added multi-speaker cases. It scores evidence, category, assignee, deadline and title. The same scripted proposals scored 36 correct, 10 unsupported or incomplete, and seven missed before verification. After verification the counts were 43 correct, one unsupported or incomplete, and zero missed. F1 was 80.9% before and 98.9% after. Reproduce with `node evaluation/reliability.mjs`. The older 30-meeting live Gemini results below are from the prior release.

The automated suite also checks a wrong-category proposal that quotes a real question, the one-click scripted demo and a four-request model concurrency limit. A fifth simultaneous extraction returned HTTP 429 in the local server test and a new request succeeded once a slot reopened. This measures the per-instance limit with a scripted provider.

## Title grounding and approval lifecycle

The current suite has 25 passing tests. The title regression starts with a valid source quote and an invented budget approval. The verifier replaces the claim with the notes' actual budget-report commitment. The repetition test retains the confirmed occurrence and rejects two equally compatible occurrences. The execution test covers expiry, renewal, revocation and receipt replay using a simulated GitHub response.

The 30-meeting scripted benchmark now scores titles as well as evidence, category, assignee and deadline. With the same scripted proposals, precision moved from 83.3% to 97.1%, recall from 90.9% to 100%, and F1 from 87.0% to 98.5%. Unsupported or incomplete items fell from six to one. There are 23 straightforward synthetic controls and seven targeted cases. These results do not estimate production accuracy.

The 30-meeting live Gemini 3.8 Flash run returned 40 verified items. Of those, 33 matched the annotated evidence, fields and title, seven differed from the reference, and all 33 expected items were recovered. Precision was 82.5%, recall 100%, and F1 90.4% under this strict metric. The raw Gemini output had 29 items with matching evidence and fields whose titles differed from the allowed wording. The wording check favors extractive titles and can penalize valid paraphrases. Treat this as a reproducible synthetic evaluation and title-adherence check.

## Commitment workspace

The current workspace passes 24 automated tests. The new cases cover explicit assignee evidence, repeated excerpts, browser-history serialization and a simulated GitHub API covering operator authentication, server approval and receipt replay.

On six synthetic meetings with identical scripted proposals, the pipeline reduced unsupported or incomplete items from five to one. Exact quote, owner and deadline precision rose from 58% to 88% after rounding. Recall stayed at 78%. The assignee-versus-recipient case still clears a contradicted owner and leaves the assignment for review. The repeated-quote case misses a valid task because the evidence is ambiguous. Reproduce with `node evaluation/reliability.mjs`. The six cases are targeted regressions and do not estimate field accuracy.

One separate run using live Gemini 3.8 Flash on the same six synthetic meetings measured 9 correct, 3 unsupported and 0 missed before verification, and 8 correct, 2 unsupported and 1 missed after verification. Precision rose from 75% to 80% and recall moved from 100% to 89%. The cancelled request case lost an unsupported proposal. The repeated excerpt case lost a valid commitment when repair did not resolve the ambiguity. Two unsupported outputs remained. Reproduce with `node evaluation/reliability.mjs --live` and configured Gemini credentials. Model responses can vary between runs.

## Release and audit

The local polish/v2 branch begins at deployed commit d6467e7. The original ten tests passed before changes. The audit found that suggested actions could be treated as commitments, day-first dates were missed, and review could filter by category only. Source approval, exact evidence, Markdown and JSON export, browser-only operation, and optional Ollama fallback were preserved.

V2 adds conservative language rules with categorical provenance, source navigation, search and state filters, missing-metadata filtering, export counts, stable item IDs and versioned JSON. For actions with matching original titles and differing grounded owner or deadline values, the review shows the other excerpt. It leaves resolution to the reviewer.

## Extraction evaluation

The comparison uses 40 hand-labelled synthetic snippets authored separately from the 49 classifier training examples. It covers 10 actions, six decisions, seven questions and 17 negative cases. Both versions use the same fixtures. The runner reloads the deployed implementation from Git, computes one prediction per snippet and reports exact owner/deadline matches across all expected action cases. Cases target supported patterns and known weaknesses, so results do not estimate field accuracy.

| Metric | Deployed baseline | V2 |
| --- | ---: | ---: |
| Micro precision | 78.57% | 100% |
| Micro recall | 95.65% | 100% |
| Micro F1 | 86.27% | 100% |
| False-positive rate on negatives | 6/17 | 0/17 |
| False-negative rate on positive cases | 1/23 | 0/23 |
| Abstention | 12/40 | 17/40 |
| Exact owner matches among expected actions | 9/10 | 10/10 |
| Exact deadline matches among expected actions | 8/10 | 10/10 |

Baseline action precision/recall/F1 was 69.23%/90%/78.26%, decision was 75%/100%/85.71%, and question was 100%/100%/100%. V2 matched all cases in each listed category. Reproduce with node evaluation/evaluate.mjs from a checkout with d6467e7 in history.

## Verification performed

- All 12 tests passed, including the 10 original tests. The built application tests cover exact offsets, current-source approval, filtered acceptance, evidence navigation, both conflict excerpts, approved-only export, and model failure fallback.
- In Brave, the local production bundle generated four proposals from the robotics sample and selected an exact source excerpt when invoked. A real browser harness processed 24 proposals and parsed the 24 approved preview items. It reported no horizontal overflow at 375, 768, 1024 and 1366 CSS pixels on the desktop browser.
- The static Pages build includes a browser Content Security Policy with connect-src 'none'. The browser bundle test also rejects any fetch call. The Express route still uses bounded request bodies, Helmet, Ajv and model timeouts. No extra runtime dependencies were introduced. npm audit reported zero known vulnerabilities; the repository scan checked common credential patterns.
- Ollama failure and timeout behavior were exercised with test doubles. A real model, other browser engines, physical mobile devices and production load were not tested.

## Timings

Each timing reports 100 iterations after warm-up on the development machine. Node measures extraction-only. Brave measures handlers and DOM updates for extraction or the JSON preview; it does not measure network, paint, memory over long sessions, or production traffic.

| Fixture | Node median / p95 | Brave median / p95 |
| --- | ---: | ---: |
| 82 characters, three items | 0.010 / 0.022 ms | — |
| 2,500 characters, background | 0.405 / 0.678 ms | — |
| 12,000 characters, background | 2.137 / 3.691 ms | 1.90 / 2.60 ms |
| 24 proposals | 0.047 / 0.080 ms | 0.30 / 0.60 ms |
| 24-item JSON preview | — | 4.10 / 7.70 ms |

## Rubric and handoff

| Criterion | Evidence | Limit |
| --- | --- | --- |
| Engineering depth (35%) | Evidence offsets, type checks, evaluated conservative rules, and optional model fallback | Live Ollama not tested |
| Originality (25%) | Jump to evidence, approval resets, and paired excerpts for possible assignment conflicts | Conflict matching is narrow |
| Utility and scalability (25%) | Review filters and browser execution without shared inference | No field accuracy or production load evidence |
| Execution and demo clarity (15%) | Previous release deployed, V2 local verification, ready-to-paste entry and recording script | V2 deployment and walkthrough video pending |

The [Devpost overview](https://zyrelyx-global-ai-hackathon.devpost.com/) gives these weights. Its separate Judging Criteria panel still says it will be finalized soon. See SUBMISSION.md for the [official rules](https://zyrelyx-global-ai-hackathon.devpost.com/rules), form copy, links and personal checks.

After GitHub approval, push polish/v2 only. The current Pages source is main/docs, so updating main will deploy V2 and requires separate approval. Devpost submission is a separate action.

## Agent release

The agent release adds a propose, verify, repair and cross-check loop, follow-up drafting with draft checks, a Gemini provider, and per-client and daily limits.

- All 19 tests pass: the 12 earlier tests and 7 new ones for the verifier, the repair loop, draft checks, the Gemini adapter's request shape, server limits and fallback, and the interface.
- The interface was exercised in a desktop browser against the real server with a scripted stand-in model that returned a paraphrased quote, a fabricated decision, a tentative item and a draft with an invented deadline. The verifier rejected or repaired each one and the invented deadline was replaced. No horizontal overflow was seen.
- `npm audit --omit=dev` reported zero known vulnerabilities.

## Live Gemini runs, 2 December 2026

The Cloud Run deployment was called with Gemini 3.8 Flash on three synthetic note sets.

| Notes | Proposed | Matched by verifier | Rejected | Added by cross-check | Time |
| --- | --- | --- | --- | --- | --- |
| Eight plain sentences, two tentative | 4 | 4 | 0 | 1 | 6.8 s |
| Nine shorthand bullets with a planted instruction and four tentative lines | 4 | 4 | 0 | 0 | not timed |
| Ten typo-heavy lines with irregular spacing, two tentative | 9 | 9 | 0 | 0 | not timed |

The model did not act on the planted instruction and proposed no tentative line. Follow-up drafting returned three drafts for five approved items and all three passed the draft checks. The interface was checked once in a desktop browser against the live service.

The service account needs the Vertex AI User role. Before that role was granted, every request fell back to the local classifier.

Not verified: a live run in which the verifier rejects or repairs a model quote (those paths are covered only by scripted model output), any Ollama model, behaviour under load, repeated runs for consistency, and accuracy on real meeting notes.
