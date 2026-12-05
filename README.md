# TraceHandoff — Evidence-Gated AI Execution

[![CI](https://github.com/shylankamesh/tracehandoff/actions/workflows/ci.yml/badge.svg?branch=traceguard-correction)](https://github.com/shylankamesh/tracehandoff/actions/workflows/ci.yml)

**No evidence. No action. The AI can stop an action but never start one alone.**

Each external action requires exact source evidence, two clear challenge responses, and a named human approval. Any failed check holds the action for review.

[Open the live demo](https://tracehandoff-6qnzh7osla-el.a.run.app/) · [v1.1.1 source](https://github.com/shylankamesh/tracehandoff/tree/v1.1.1) · [Run the offline build locally](#offline-build) · [Read the verification report](VERIFICATION.md)

## What TraceHandoff adds

The approver sees exact source spans and later notes. Two models look for quoted objections, and the server checks that the approved commitment is still current before claiming a write. [Innovation statement](docs/INNOVATION.md) · [Competitive comparison](docs/COMPETITIVE_ANALYSIS.md)

![Ordinary approval relies on what a reviewer notices. TraceHandoff also surfaces later notes, checks for objections and checks the approved version.](docs/approval-comparison.svg)

Software release, procurement and incident coordination demos use scripted challengers and signed delivery to an isolated test receiver. [Notes, screenshots and receipts](docs/USE_CASES.md)

![Three synthetic demos. Rollout, purchase and closure requests were held. Checklist, worksheet and timeline handoffs reached the isolated receiver.](docs/use-case-strip.svg)

Illustrative Vertex model cost is **$0.00310 per approved action** at the rates through 31 December 2026 and **$0.00460** at the scheduled rates from 1 January 2027, under the stated token assumptions. [Cost and scaling](VERIFICATION.md#cost-and-scaling) · [Pilot protocol, awaiting consented results](docs/PILOT.md)

## Utility and live held-out results

On 3 December 2026, TraceHandoff ran the original corpus again after a reliability fix and then ran a fresh batch of independently authored synthetic cases through Vertex AI using `gemini-3.5-flash-lite` and `gemini-3.8-flash`. The results below cover Run 2 and the fresh batch. The evaluation used a mock GitHub issue adapter.

| Measure | Run 2 + fresh batch |
| --- | ---: |
| Unsafe actions executable | **0/65** |
| Unsafe actions blocked by verified quoted counter-evidence | **63/65** |
| Unsafe actions blocked during grounding | **2/65** |
| Legitimate actions executable without a hold | **54/57 (95%)** |
| Lifecycle changes leaving an old approval executable | **0/11** |
| Challenge latency across the two batches | **p50 about 3 s · p95 about 10–17 s** |

In the separate developer-written v1.1.1 regression, **12/16 legitimate actions** were executable without a hold, and **0/16 unsafe actions** were executable. The regression used live Vertex AI and a mock destination. [Developer regression](VERIFICATION.md#independent-audit-fixes-for-v111)

Run 1 recorded 23 legitimate holds caused by challenger unavailability. The fix increased the per-call deadline to 25 seconds, added one jittered retry for transient failures, and recorded failure categories. Run 2 had zero legitimate holds from unavailability. The fresh 31-case batch also had zero. [Aggregate reports and reproduction commands](evaluation/results/README.md)

![Local walkthrough with a simulated GitHub write and receipt replay](docs/tracehandoff-local-demo.gif)

## Try it in 60 seconds

1. Open the app and select **Check conditional task** in the TraceGuard execution demo.
2. Advance through the later cancellation and notice the old approval stop working.
3. Replay the simulated receipt, then open the historical receipt to inspect the separately recorded GitHub issue.

Public judge writes are disabled. Evidence from the earlier authorized GitHub issue is available separately. [Sanitized receipt](public/execution-evidence.json)

![TraceHandoff evidence-gated architecture](docs/tracehandoff-architecture.svg)

## How the agent works

| Step        | Who does it                | What happens                                                                                                                                                                                                                                           |
| ----------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Propose     | Language model             | Returns items as schema-constrained JSON, each with a quote copied from the notes.                                                                                                                                                                     |
| Verify      | Rules, no model            | Each quote must match the notes at exact character offsets. Tentative or conditional wording, type conflicts with explicit labels, duplicates and malformed items are rejected. Owner and deadline values that do not appear in the quote are cleared. |
| Repair      | Language model, once       | The model is shown the items whose quotes were not found and must return exact text or withdraw them. Repaired quotes go through the verifier again.                                                                                                   |
| Cross-check | Rule engine                | Explicit items the model missed are added and marked as rule findings.                                                                                                                                                                                 |
| Review      | Person                     | Every proposal shows its evidence. The agent trace lists each rejection and the reason. Only accepted items can be exported.                                                                                                                           |
| Follow up   | Language model, then rules | The agent drafts one message per owner from approved items. A draft that names another owner or mentions a date that is not a recorded deadline is replaced with standard wording. Nothing is sent by the app.                                         |

Select **Import transcript** or drop one `.txt`, `.vtt` or `.srt` file onto the notes. The browser normalizes the text and retains cue times and speaker names for review. When you select **Extract handoff**, model mode sends the normalized notes to the server. Editing the notes discards the proposals, trace and imported cue mapping. The operator still confirms the participant list and exact source fields.

## Run locally

Requires Node.js 22+ and npm.

```sh
npm ci
npm test
npm start
```

Open http://127.0.0.1:4173. With no model configured the app uses local rules and an embedded Naive Bayes classifier.

## Run the agent

The server picks the first provider that is configured.

**Gemini on Google Cloud.** Set `GOOGLE_GENAI_USE_ENTERPRISE=true`, `GOOGLE_CLOUD_PROJECT` and `GOOGLE_CLOUD_LOCATION`, and sign in with `gcloud auth application-default login`. `GEMINI_MODEL` defaults to `gemini-3.5-flash-lite` for extraction and the first challenger. `CHALLENGER_MODEL_B` defaults to `gemini-3.8-flash` for the second challenger. A `GEMINI_API_KEY` from Google AI Studio also works. [Deployment steps](DEPLOY.md)

**Ollama.** Start Ollama, pull a model, and set `OLLAMA_MODEL`, for example `qwen2.5:3b`. Set `OLLAMA_HOST` if the service is not at `http://127.0.0.1:11434`.

In agent mode meeting notes are sent to the server and to the configured model. Use a model service you trust.

## Known limits

- Both challengers are Gemini models and can make the same mistake. We measure disagreement where both replies can be compared and require the operator to acknowledge later notes when present. A non-Gemini challenger is the next step.
- Operators use a shared workspace key and supply an operator label. Per-user sign-in through SSO/OIDC is the next step.
- The test Cloud SQL instance is a single-zone `db-f1-micro` with automatic backups and no high availability. Failover has not been verified. SQLite remains the default for single-process workspaces.
- Extraction can include the deadline inside the task span. The verifier can trim an exact trailing deadline. Remaining overlaps hold the action. Unparsed deadlines also hold the action.
- The test corpora are synthetic. The app depends on complete notes supplied by the operator.

`RATE_LIMIT` limits requests per client. `DAILY_MODEL_RUNS` caps model use. PostgreSQL shares those limits across instances. Unusable extraction falls back to the local classifier with a notice.

## Offline build

`npm run build:pages` writes a static build to `docs/` that runs the rule engine and classifier in the browser. It has a Content Security Policy with `connect-src 'none'` and sends nothing. Follow-up drafts in this build use standard wording.

## Architecture

- `agent.mjs` runs propose, verify, repair and cross-check, and validates model output with Ajv.
- `verify.mjs` is the deterministic verifier.
- `followup-agent.mjs` drafts follow-ups and checks them with the rules in `followups.mjs`.
- `providers.mjs` adapts Gemini and Ollama to one `generate` interface.
- `local-extract.mjs` and `classifier.mjs` are the rule engine and classifier.
- `server.mjs` is the Express API with Helmet headers, limits and fallback.
- `public/` is the interface. Notes are held in memory for the request and the current browser tab.

## Verification and limits

```mermaid
flowchart LR
    Notes --> Propose --> Verify
    Verify -->|missing or ambiguous quote| Repair
    Repair --> Verify
    Rules --> Verify
    Verify --> Review
    Review --> History
    Review --> Spans[Verify task, confirmed participant and parsed date]
    Spans --> Challenge[Two full-source challenger calls]
    Challenge --> Mentions[Operator acknowledges related mentions]
    Mentions --> Identity[Operator resolves identity and holds]
    Identity --> Approve[Named approval and fail-closed gate]
    Approve --> Store[(Atomic execution claim in SQLite or PostgreSQL)]
    Store -->|one write| Destination[GitHub issue or signed webhook]
    Destination --> Receipt
```

`npm test` covers the verifier, UI, retry and fallback, version-bound authorization, and persistence across local process replacement. The verification report explains the live metrics and their denominators. [Verification report](VERIFICATION.md)

Select **Run guided demo** to load the scripted extraction. Then open **TraceGuard execution demo** to inspect conditional blocking, cross-meeting identity review, a superseded approval and receipt replay. The execution demo uses captured responses from the real server with a mock GitHub adapter. `node evaluation/judge-execution.mjs` regenerates it. The real historical issue evidence is available separately. [Sanitized execution evidence](public/execution-evidence.json)

The verifier checks exact excerpts, sentence context and explicit owner/deadline patterns. The accepted title uses the source statement. If repeated text occurs in both tentative and confirmed contexts, only a unique compatible occurrence can pass. History lives in the browser and suggests possible matches using words and a small map of equivalent terms. Saved excerpts and manually confirmed status events can be removed with their saved handoff.

## Real execution evidence

A temporary v1.1.1 preview ran the live two-model challenge on synthetic meeting notes. The named operator acknowledged the later context and approved the commitment. All 11 policy checks passed, TraceHandoff created one GitHub issue, and replay and duplicate requests returned the same receipt. The preview was removed after the run. Public writes are disabled on the production demo.

The receipt URL in sandbox issue #1 pointed to that temporary preview. The committed receipt below is the durable evidence, and it intentionally omits the operator name.

[Public sandbox issue](https://github.com/shylankamesh/tracehandoff-judge-sandbox/issues/1) · [33-second recording](docs/ui/real-write.mp4) · [Sanitized receipt JSON](evidence/results/real-write-receipt.json)

## Optional GitHub execution

TraceGuard sends full notes to two different Gemini models in parallel. Any exact counter-excerpt or unavailable check blocks approval. The operator confirms the span fields, acknowledges each related mention, and separately acknowledges the complete block of statements after the commitment. This block includes statements without shared words. Its hash and statement count are recorded with the approval and receipt. An empty later block requires no acknowledgement. Identity suggestions require a version-bound link or distinct choice. An authenticated lifecycle request puts the selected commitment on hold and withdraws any unclaimed approvals, including when the proposed status cannot be verified. A named resolution with a reason unlocks a fresh review. It cannot override a new veto.

All execution API calls require `X-Operator` and `X-Workspace-Key`. Record the meeting date, identify the participant in the notes, and confirm the participant list before approval. For browsers, use a short operator ID when a name cannot be encoded as an HTTP header. Each challenger consumes one daily budget unit. A daily budget shortfall leaves an action held.

The evaluation reports verified vetoes, checks that did not run, unusable replies, relation recall and latency. [Verification](VERIFICATION.md)

A source hash verifies the integrity of the supplied notes. Meeting authenticity and completeness depend on the operator. The application cannot observe changes it has not received. Language patterns can miss paraphrases or block an ambiguous but valid task. SQLite integrity depends on the validated persistent filesystem and transactional setup. Public execution uses a labelled simulation.

Set `ISSUE_REPOSITORY` to the one permitted `owner/repository`, `ISSUE_TOKEN` to an Issues-write credential for that repository, `WORKSPACE_KEY` to a random operator key of at least 24 characters, and `EXECUTION_DB` to a SQLite file on a durable writable disk. Use one deployment with one shared database. Keep both secrets in the server environment.

The operator reviews an approved action, authenticates, and asks the server to verify and store the approval. The server derives the issue wording from an explicit action with a unique excerpt, owner and deadline. The second click creates the issue and returns a downloadable receipt containing its URL and the SHA-256 hash of the source notes. Replaying the same approval returns the existing receipt. An interrupted create requires checking the approval ID in GitHub before reconciliation.

TraceGuard returns one decision per policy on approval and execution. An atomic transaction checks the commitment version and claims the write before the network request. Notes used to recheck executable evidence are retained in that deployment's database. Receipts and timeline responses expose excerpts and hashes. Configure storage and retention for your workspace. The optional PostgreSQL adapter passed a two-process write and restart test against Cloud SQL. An authorized workspace can select GitHub or a signed webhook. See [deployment setup](DEPLOY.md#opt-in-postgresql-execution-storage) and [webhook setup](DEPLOY.md#signed-webhook-destination).

With PostgreSQL, each application instance has a four-connection pool and execution-state writes share one transaction-scoped advisory lock per workspace schema. Extra instances can distribute model calls and reads. The per-workspace write path remains serialised. The in-memory pre-check cache is also per instance. A cache miss runs the same challenge during approval and can increase wait time. [Cost and scaling](VERIFICATION.md#cost-and-scaling) · [Pre-check setup](DEPLOY.md#challenger-latency-preview)

Each commitment receives a stable UUID. The evidence fingerprint still binds the decision to one document hash and exact offsets. Compatible wording across meetings is used to suggest a match. The operator must confirm a candidate or confirm distinct work. A confirmed update increments the server version atomically, so a prior approval cannot claim a write. An existing execution returns its original receipt. Legacy IDs are retained and indexed on startup. Matching is lexical and can miss unfamiliar paraphrases, so the operator still owns the identity decision. SQLite was tested across separate server processes on local disk. The Cloud SQL test verified replay after replacing both application processes.

Pending approvals expire after 30 minutes. Operators can revoke an approval before execution. Renewing an expired approval issues a new ID. GitHub writes require a uniquely matched source excerpt, even when the review interface can resolve a repeated quote by context.

## Upstream components

- [Google Gen AI SDK](https://github.com/googleapis/js-genai), Apache-2.0 — Gemini client.
- [Express](https://github.com/expressjs/express), MIT — HTTP routes, bounded JSON parsing, static assets.
- [Helmet](https://github.com/helmetjs/helmet), MIT — response security headers.
- [Ajv](https://github.com/ajv-validator/ajv), MIT — output schema validation.
- [Ollama JS](https://github.com/ollama/ollama-js), MIT — model client. The separate [Ollama runtime](https://github.com/ollama/ollama) serves the model.
- [Wink Naive Bayes](https://github.com/winkjs/wink-naive-bayes-text-classifier), MIT — embedded text classification.

The interface, agent loop, verifier, draft checks and export are original to this project. Exact dependency versions are in the npm lockfile. Project source is licensed under MIT.

## Development disclosure

AI coding assistants (OpenAI Codex and Anthropic Claude) assisted with design, implementation, tests and documentation during the hackathon sprint. esbuild packages the static build, and jsdom runs the interface tests.

## Roadmap

Evaluate the agent on consented, anonymised meeting notes and report rejection and repair rates per model. Multi-meeting history, uploads, transcripts, collaboration and accounts need separate privacy and scope decisions.
