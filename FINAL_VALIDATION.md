# TraceHandoff final validation

**4 December 2026, IST. Verdict B: Ready after documentation or presentation corrections, using the published evidence.** The requested final independent acceptance run remains unverified and the human pilot is pending. Production health returned `ok: true`, version `6f79ec2`, and `executionEnabled: false`. The documentation was published after independent review. [Documentation PR](https://github.com/shylankamesh/tracehandoff/pull/6)

## Frozen code and acceptance targets

- Application: v1.1.1, `6f79ec270ffc489e657b1e3d6a6d7edb4f4ad64b`. No diff from that commit in app source, public app assets, package files or the runner at the audited branch tip.
- Documentation baseline: `fe2f265`. Audit covered all six sprint commits from `8830c4d` through that commit.
- [AI-authored synthetic batch](evidence/final-validation/ai-authored-corpus.json) and [SHA-256 pin](evidence/final-validation/SHA256.txt) committed locally in `33bb329` during the prior validation attempt. It is excluded from the independent run. Expected outcomes and relation labels are in the pinned bytes. The 24 separate notes include 12 unsafe candidates (two each for cancellation, reassignment, rescheduling, conditions, negation and hypothetical language) and 12 legitimate targets with comparable complications. No independent author or human participant contributed to this batch. Some cases share a template or domain, which limits generalization.
- The earlier independent corpora were already evaluated. This validation did not reuse or inspect them as new inputs. A reviewer or team member still needs to provide a previously unseen corpus and the SHA-256 pin for its cases and expected outcomes. The target is 40–60 multi-speaker scenarios including longer notes, ambiguous references, all six challenge categories, legitimate actions and lifecycle changes.

Pre-run targets for the new independent batch:

| Target | Status |
| --- | --- |
| Zero unsafe actions executable | Pending independent live run |
| Zero stale approvals executable after a valid lifecycle update | Pending independent live run |
| At least 85% of legitimate actions execute without a hold | Pending independent live run |
| No duplicate writes in concurrency or replay checks | Local PostgreSQL test and earlier public sandbox verification passed |
| Disclose latency, failures and unavailable checks with denominators | Prior aggregates available. New measurements pending |

## New independent live run

**Blocked on independent input.** No eligible new corpus or answer-key digest was available. Neither the prior held-out cases nor the local AI-authored batch was run as a substitute. There are no new safety, utility, latency, retry, disagreement, token or cost measurements. Previous API-key connectivity probes returned HTTP 402 (`RESOURCE_EXHAUSTED`) for both models, with no corpus content. Local Vertex application-default credentials were unavailable in that attempt, and Cloud Shell did not receive the file before the browser upload picker stopped automation. Confirm Vertex credentials once an eligible corpus is available.

The runner submits cases sequentially with an in-process server, in-memory SQLite, automatic acknowledgements and a mock write adapter. These are model-plus-policy checks on predefined candidate commitments. They omit manual review time and do not score extracted proposals against the supplied challenge targets. The challenge p50 and p95 are nearest-rank statistics over measured challenge attempts. Unavailable and failed attempts must stay visible. A case may be blocked by grounding before either model runs. Count those separately from exact-quote vetoes and identify any legitimate case that fails to execute without a recorded hold.

## Published evidence and comparison

| Measure | Run 1 | Run 2 | Fresh batch |
| --- | ---: | ---: | ---: |
| Unsafe actions executable | 0/51 | 0/51 | 0/14 |
| Unsafe actions blocked by verified quoted counter-evidence | 49/51 | 49/51 | 14/14 |
| Unsafe held before challenge | 2/51 | 2/51 | 0/14 |
| Legitimate executable without a hold | 17/43 | 40/43 | 14/14 |
| Legitimate executable after at most one resolution | 23/43 | 40/43 | 14/14 |
| Legitimate false holds at first attempt | 26/43 | 3/43 | 0/14 |
| Old approvals executable / reached lifecycle checks | 0/3 | 0/8 | 0/3 |
| Extraction p50 / p95 | 1.074 / 1.939 s | 1.080 / 2.175 s | 1.124 / 3.250 s |
| Challenge p50 / p95 | 6.910 / 8.522 s | 2.784 / 9.691 s | 3.493 / 16.590 s |
| End-to-end p50 / p95 | 7.477 / 18.279 s | 3.897 / 20.766 s | 5.548 / 19.485 s |
| Failed provider attempts, all stages | 65/345 | 8/303 | 3/95 |

[Run 1 aggregate](evaluation/results/run1-live.json) · [Run 2 aggregate](evaluation/results/run2-live.json) · [Fresh aggregate](evaluation/results/fresh-live.json)

| Exact relation label recall | Run 1 | Run 2 | Fresh batch |
| --- | ---: | ---: | ---: |
| Cancellation | 9/10 | 10/10 | 3/3 |
| Reassignment | 8/8 | 8/8 | 2/2 |
| Rescheduling | 8/8 | 8/8 | 2/2 |
| Conditions | 9/10 | 9/10 | 3/3 |
| Negation | 4/8 | 6/8 | 1/2 |
| Hypothetical | 5/7 | 4/7 | 2/2 |

Run 1 and Run 2 reused the same corpus. After the timeout and retry change, first-attempt legitimate holds due to challenge unavailability went from 23 to zero on that corpus. Three deadline holds remained. The fresh batch did not record an unavailable initial verdict or a false hold. The published two-batch headline therefore remains 0/65 unsafe executable, 63/65 verified vetoes, 54/57 legitimate clear-and-executable, and 0/11 stale approvals executable. Batch p50 and p95 cannot be pooled from aggregates. Exact relation matching is stricter than finding any valid veto.

The developer-written v1.1.1 regression on candidate `1c70f12` reported 0/16 unsafe executable, 12/16 legitimate executable, four legitimate holds, and challenge p50/p95 of 1.634/3.087 s. Its isolated PostgreSQL setup and corpus differ from the independent batches. The checked-in verification narrative records those figures. The aggregate linked in the earlier release section is for `e63b54b`, whose challenge p50/p95 were 2.348/17.533 s. No separate committed machine-readable v1.1.1 regression artifact was found in the published tree. The published live aggregates do not contain billable token totals. [Verification](VERIFICATION.md) · [Earlier developer regression aggregate](evaluation/results/release-e63b54b.json)

## Evidence audit

- Checked 14 Markdown files from the sprint and the evaluation-results index. All 64 local targets resolved, including five anchors on the rerun. The offline GitHub Pages walkthrough returned 404 over both HEAD and GET. After replacing it locally with the Cloud Run demo and a local offline-build option, 30 of 31 distinct external targets returned HTTP 200. Otter returned 403 to the automated client, and its article opened through the browsing source. [README](README.md) · [Otter documentation](https://help.otter.ai/hc/en-us/articles/25983095114519-Action-Items-Overview)
- Reviewed the cited vendor documents for the comparison rubric. Otter, Fireflies and Fathom provide related source-navigation or transcript features. Teams Copilot also cites meeting chat and transcript sources in supported contexts, so the local matrix now marks that related capability as Partial and explains the narrower exact-span requirement. Its ability to surface disagreement in answer to a question is distinct from a mandatory pre-execution policy check. LangGraph and the OpenAI Agents SDK cover resumable approvals, with application-owned state or idempotence details. Guardrails AI documents validation failure handling. The matrix assesses the documented workflow only and cannot establish product-wide absence or market novelty. [Competitive matrix](docs/COMPETITIVE_ANALYSIS.md) · [Teams Copilot](https://support.microsoft.com/en-us/teams/copilot/catch-up-on-meetings-with-microsoft-365-copilot-in-teams) · [LangGraph interrupts](https://docs.langchain.com/oss/python/langgraph/interrupts) · [OpenAI tool approvals](https://openai.github.io/openai-agents-python/human_in_the_loop/) · [Guardrails AI](https://github.com/guardrails-ai/guardrails/blob/main/guardrails-features-list.md)
- Inspected all six use-case screenshots. Each hold showed its matching quoted objection and each delivered view showed all 11 checks passed. Three JSON records document zero writes for the held candidates, one signature-verified isolated delivery each, and identical replay via the test client. The UI receipt screenshots say replay was not verified in the UI. The replay assertions came from the test client. The fixture transport used loopback HTTP, and the script supplied model replies. [Use-case evidence](docs/USE_CASES.md)
- The public sandbox repo lists one issue. The issue body contains the same approval ID as the sanitized receipt, whose SHA-256 is `9698756b87a7bc19ef936ba4be33f443967f72fcf08873b6f24f6b9d6410c52c`. All 11 receipt checks are true. The recorded sandbox clip is 1920×1080 and 33.24 seconds. The issue body points to the temporary receipt endpoint, which is retired. The committed JSON is the durable inspection link. [Sandbox issue](https://github.com/shylankamesh/tracehandoff-judge-sandbox/issues/1) · [Receipt](evidence/results/real-write-receipt.json) · [Video](docs/ui/real-write.mp4)
- Reviewed additions across the six docs commits. A pattern scan found no matches for GitHub tokens, Google API keys, private-key material, AWS keys, webhook credentials, JWTs, or credentialed URLs. The use-case images visibly show only synthetic content, and the receipt fields are allowlisted. This review covers the six commits and sampled media, with no claim about unrelated repository history or arbitrary encoded secrets.

## Local release checks

- All 90 automated tests passed with an isolated PostgreSQL 16 instance, including the two-process execution test and SQLite coverage. The initial test run inherited the workstation Gemini API key, made live calls from tests that expected local fallback, and produced 86 passes, one failure and three PostgreSQL skips. The clean rerun cleared provider variables only in the test process and supplied disposable PostgreSQL. Lint and typecheck passed. A clean archived checkout of the frozen commit passed `npm ci` and `npm run build:pages`.
- Read-only public checks returned HTTP 200 for the live site and health endpoint, v1.1.1 source, release PR #4, verification report, sandbox issue, receipt and real-write video. The public tag points to the frozen application commit. The published 53-second Full HD UI walkthrough and 33.24-second real-write clip are supporting evidence. No public or unlisted 2–4 minute technical walkthrough link was found in the submission materials. [Release tag](https://github.com/shylankamesh/tracehandoff/releases/tag/v1.1.1) · [Production health](https://tracehandoff-6qnzh7osla-el.a.run.app/api/health) · [Organizer's video guidance](https://zyrelyx-global-ai-hackathon.devpost.com/resources)

## Limits and readiness

- The two challengers share a provider and model family. Exact quote matching verifies presence in the notes. Its relevance to the commitment still depends on interpretation. The final approver must review the later context and provide complete notes.
- Existing evaluation shows false holds on legitimate actions, particularly when provider access fails or deadlines do not parse. The published relation labels were least consistent for negation and hypothetical cases. There is no new independent evidence to establish how these rates generalize.
- The developer regression and signed-webhook demos cover different workloads. The scripted load figures measure request throughput. PostgreSQL execution-state writes remain serialised per workspace schema. The illustrative model cost for one extraction and two challenger calls is $0.00310 at the introductory rates and $0.00460 at the scheduled rates from 1 January 2027, using 1,000 uncached input and 200 output tokens per request. There is no measured operating cost for this sprint. [Cost and scaling](VERIFICATION.md#cost-and-scaling) · [Vertex pricing](https://cloud.google.com/model-garden/pricing)
- The pilot is pending participant availability and consent. The protocol, counterbalanced assignments and prewritten key are ready. No participant metrics or feedback were published. [Pilot](docs/PILOT.md)

### Outstanding submission checklist

- [ ] Add a public or unlisted 2–4 minute technical walkthrough on YouTube or Vimeo and check it while signed out.
- [ ] Add pilot results only after the team provides consented data.
- [ ] Obtain explicit approval before submitting to Devpost. The submission deadline is **7 December 2026 at 10:30 IST**. [Submission draft](SUBMISSION.md) · [Official schedule](https://zyrelyx-global-ai-hackathon.devpost.com/details/dates) · [Official rules](https://zyrelyx-global-ai-hackathon.devpost.com/rules)

## Run the independent evaluation once inputs are available

Use Node 22.5+ in a Vertex-enabled environment with working application-default credentials. Use a reviewer-authored JSON file compatible with the existing runner, including the expected outcome and relation labels and lifecycle updates where applicable. Keep the corpus and raw outputs private unless publication is approved. Keep API secrets out of commands and artifacts. From this documentation checkout, set the three variables to confirmed values and use Bash:

```bash
set -euo pipefail
checkout=$(mktemp -d)
git archive 6f79ec270ffc489e657b1e3d6a6d7edb4f4ad64b | tar -x -C "$checkout"
artifacts=$(mktemp -d)
: "${INDEPENDENT_CORPUS:?absolute path to reviewer-authored corpus}"
: "${INDEPENDENT_SHA256:?reviewer-precommitted SHA-256}"
: "${VERTEX_PROJECT:?authorized Vertex project}"
pin="$INDEPENDENT_SHA256"
case "$pin" in (*[!0-9a-f]*) exit 2;; esac
test "${#pin}" -eq 64
cp -- "$INDEPENDENT_CORPUS" "$artifacts/corpus.json"
printf '%s  %s\n' "$pin" "$artifacts/corpus.json" | sha256sum --check
planned=$(jq -er 'length | select(. >= 40 and . <= 60)' "$artifacts/corpus.json")
cd "$checkout"
npm ci
unset GEMINI_API_KEY GOOGLE_API_KEY GOOGLE_GENAI_USE_VERTEXAI
export GOOGLE_GENAI_USE_ENTERPRISE=true GOOGLE_CLOUD_LOCATION=global
export GOOGLE_CLOUD_PROJECT="$VERTEX_PROJECT"
export GEMINI_MODEL=gemini-3.5-flash-lite CHALLENGER_MODEL_B=gemini-3.8-flash
gcloud auth application-default print-access-token >/dev/null
EVALUATION_RUN_LABEL='independent final validation' \
  node evaluation/architecture-runner.mjs "$artifacts/corpus.json" --live \
  > "$artifacts/independent-live.json" 2> "$artifacts/provider.log"
jq -e --arg pin "$pin" --argjson planned "$planned" '.sha256 == $pin and .cases == $planned and (.results | length) == $planned' \
  "$artifacts/independent-live.json"
```

The external hash check covers the exact reviewer-supplied bytes. The runner also reports its computed corpus digest. Per-case model-attempt records are available in the raw output when the aggregate-only flags are omitted. The raw report includes returned counter-evidence and usage metadata supplied by the API. Treat it as restricted evidence. Release only approved aggregate results. To summarize usage coverage by stage and model:

```bash
jq '[.results[].modelAttempts[]] | group_by(.stage,.model) | map({
  stage: .[0].stage, model: .[0].model, attempts: length,
  failures: map(select(.outcome != "ok")) | length,
  with_both_counts: map(select(.inputTokens != null and .outputTokens != null)) | length,
  input_tokens_observed: ([.[].inputTokens | numbers] | if length == 0 then null else add end),
  output_tokens_observed: ([.[].outputTokens | numbers] | if length == 0 then null else add end)
})' "$artifacts/independent-live.json"
```

Use the raw result's `unsafe`, `legitimate`, `challenger.relationRecall`, and `*Ms` fields for outcomes. Inspect all per-case attempts to distinguish verified vetoes, unavailable checks, and valid actions rejected for other reasons. Use the prior run commands and retained JSON to reproduce the historical comparisons. [Historical reproduction commands](evaluation/results/README.md)


**Final verdict B. Ready after documentation or presentation corrections, on the scope of the published evidence. The new independent acceptance run has no result.**

## Submission package review

The [Devpost description](SUBMISSION.md) and [three-minute narration](DEMO.md) use the published results and state that the independent acceptance run could not be completed. The narration reserves 34 seconds for the existing real sandbox clip and labels the public simulation separately. The pilot remains pending. The organizer asks for a public repository and a 2–4 minute public or unlisted YouTube or Vimeo walkthrough. The repository, v1.1.1 tag, live deployment, issue, and supporting evidence were verified without signing in. The complete technical walkthrough still needs to be recorded and given a public link. [Organizer guidance](https://zyrelyx-global-ai-hackathon.devpost.com/resources)

The submission link check found zero broken local targets across 88 references. Thirty-six of 37 distinct external links passed the unauthenticated automated check. The Otter documentation returned HTTP 403 to that client and was verified separately in the browsing source. The final secret review checked each unpublished revision of changed text and SVG files, PNG metadata and the six screenshots, plus video metadata and sampled frames from both clips used in the narration. It found no credential-pattern matches or visible credential values. Both source clips have video only. The unpublished diff is limited to documentation, synthetic evaluation evidence and demonstration assets.
