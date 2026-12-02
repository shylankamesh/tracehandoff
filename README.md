# Tracehandoff

Tracehandoff helps teams review what they committed to and how those commitments change. Gemini proposes decisions, actions and questions. A deterministic verifier checks source excerpts and explicit assignment details. Reviewers approve the handoff and can save it alongside earlier meetings.

## How the agent works

| Step | Who does it | What happens |
| --- | --- | --- |
| Propose | Language model | Returns items as schema-constrained JSON, each with a quote copied from the notes. |
| Verify | Rules, no model | Each quote must match the notes at exact character offsets. Tentative or conditional wording, type conflicts with explicit labels, duplicates and malformed items are rejected. Owner and deadline values that do not appear in the quote are cleared. |
| Repair | Language model, once | The model is shown the items whose quotes were not found and must return exact text or withdraw them. Repaired quotes go through the verifier again. |
| Cross-check | Rule engine | Explicit items the model missed are added and marked as rule findings. |
| Review | Person | Every proposal shows its evidence. The agent trace lists each rejection and the reason. Only accepted items can be exported. |
| Follow up | Language model, then rules | The agent drafts one message per owner from approved items. A draft that names another owner or mentions a date that is not a recorded deadline is replaced with standard wording. Nothing is sent by the app. |

Editing the notes discards all proposals, approvals and the trace. A matching quote shows that the wording exists in the notes. It does not prove the interpretation, which is why approval is required.

## Run locally

Requires Node.js 22+ and npm.

```sh
npm ci
npm test
npm start
```

Open http://127.0.0.1:4173. With no model configured the app uses the local rule engine and an embedded Naive Bayes classifier trained on 49 synthetic examples, and no agent trace is shown.

## Run the agent

The server picks the first provider that is configured.

**Gemini on Google Cloud.** Set `GOOGLE_GENAI_USE_ENTERPRISE=true`, `GOOGLE_CLOUD_PROJECT` and `GOOGLE_CLOUD_LOCATION`, and sign in with `gcloud auth application-default login`. `GEMINI_MODEL` selects the model and defaults to `gemini-3.8-flash`. A `GEMINI_API_KEY` from Google AI Studio also works. Deployment steps are in [DEPLOY.md](DEPLOY.md).

**Ollama.** Start Ollama, pull a model, and set `OLLAMA_MODEL`, for example `qwen2.5:3b`. Set `OLLAMA_HOST` if the service is not at `http://127.0.0.1:11434`.

In agent mode meeting notes are sent to the server and to the configured model. Use a model service you trust.

## Cost and abuse controls

Each client is limited to `RATE_LIMIT` requests per ten minutes (default 30). The server makes at most `DAILY_MODEL_RUNS` model-backed runs per day (default 400) and then answers with the local classifier. Requests are capped at 12,000 characters, four run at once, and each model call times out after 30 seconds. A failed, malformed or timed-out model response falls back to the local classifier with a notice. Counters are held in memory per server instance.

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
    Review -->|operator approval| TraceGuard
    TraceGuard --> SQLite[(Version, approval, execution claim)]
    SQLite --> GitHub[GitHub issue]
    GitHub --> Receipt
```

`npm test` covers the verifier, repair loop, UI, source privacy, fallback and issue approval. `node evaluation/reliability.mjs` compares identical proposals before and after verification across 33 synthetic meetings. The evaluator checks title wording against annotated alternatives and reports precision, recall, F1 and missed items. Use `--live` with configured Gemini credentials to run the same evaluation with live proposals. Alternative model paraphrases may fail the strict wording metric.

Select **Run guided demo** to load a reproducible verifier trace using synthetic notes and scripted model proposals. It shows a conditional task rejected, an invented title replaced with evidence, and a question recovered after the proposed decision category was rejected. Review and export work in the same workspace. Regenerate the fixture with `node evaluation/guided-demo.mjs`.

The verifier checks exact excerpts, sentence context and explicit owner/deadline patterns. The accepted title uses the source statement. If repeated text occurs in both tentative and confirmed contexts, only a unique compatible occurrence can pass. History lives in the browser and suggests possible matches using words and a small map of equivalent terms. Saved excerpts and manually confirmed status events can be removed with their saved handoff.

## Optional GitHub execution

Set `ISSUE_REPOSITORY` to the one permitted `owner/repository`, `ISSUE_TOKEN` to an Issues-write credential for that repository, `WORKSPACE_KEY` to a random operator key of at least 24 characters, and `EXECUTION_DB` to a SQLite file on a durable writable disk. Use one deployment with one shared database. Keep both secrets in the server environment.

The operator reviews an approved action, authenticates, and asks the server to verify and store the approval. The server derives the issue wording from an explicit action with a unique excerpt, owner and deadline. The second click creates the issue and returns a downloadable receipt containing its URL and the SHA-256 hash of the source notes. Replaying the same approval returns the existing receipt. An interrupted create requires checking the approval ID in GitHub before reconciliation.

TraceGuard returns one decision per policy on approval and execution. An atomic SQLite transaction checks the commitment version and claims the write before the network request. Notes used to recheck executable evidence are retained in that deployment's database. Receipts and timeline responses expose excerpts and hashes. Configure storage and retention for your workspace.

The commitment timeline records approval, execution and operator-confirmed changes to suspended, cancelled, completed or superseded status. A status change requires explicit source wording and the current version. The operator decides which commitment that evidence refers to. Browser meeting history still uses lexical matching and optional human confirmation. SQLite persistence requires a durable disk, and a shared cloud workspace has yet to be provisioned.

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
