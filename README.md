# Tracehandoff

Tracehandoff is an extraction agent that cannot put words in your team's mouth. A language model reads meeting notes and proposes decisions, actions and open questions. A deterministic verifier rejects every proposal it cannot find in the exact wording of the notes, the model gets one bounded chance to repair its evidence, and a person approves what is shared.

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

`npm test` runs 19 tests. They cover the verifier, the repair loop, draft checks, the Gemini adapter's request shape, server limits and fallback, and the interface in jsdom. Model behaviour in these tests comes from test doubles. See [VERIFICATION.md](VERIFICATION.md) for the classifier evaluation and for what has not been tested, including results from a live model.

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
