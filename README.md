# TraceHandoff — Evidence-Gated AI Execution

[![CI](https://github.com/shylankamesh/tracehandoff/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/shylankamesh/tracehandoff/actions/workflows/ci.yml)

**No evidence. No action. The AI can stop an action, but it can never start one alone.**

AI agents turn meeting notes into tickets, messages and tasks. But plans change: a team agrees to ship on Friday, and five lines later someone cancels it. TraceHandoff sits between the notes and the action. An action goes out only when three things hold:

- it has exact source evidence;
- two Gemini models find nothing against it;
- a named person approves that exact version.

Any failed check holds the action, and so does a check that cannot run.

**[Open the live site](https://tracehandoff-6qnzh7osla-el.a.run.app/)** · [Deployment](DEPLOY.md) · [Published results](evaluation/results/README.md) · [Verification report](VERIFICATION.md)

## Try it live in two minutes

The public site runs the real pipeline. No key is needed.

1. Open the site, scroll to **TraceGuard execution demo** and select **Start a live run**.
2. Paste any synthetic meeting notes and select **Extract handoff**. Gemini proposes the actions, each with a quote from the notes.
3. Accept an action and choose **Prepare webhook delivery**. Enter your name, confirm the fields, read the later notes and select **Approve evidence**. Both challenger models search the whole meeting for anything that cancels or changes the action.
4. If both are clear, select **Send to webhook**. All 11 TraceGuard checks run. The action becomes one HMAC-signed delivery to a sandbox receiver inside the service, and you get a receipt you can replay.
5. In **Commitment watcher**, paste a later meeting that changes the plan, for example *"Omar: The lab booking is off, we are moving to the hall."* The watcher pauses the commitment and quotes the reason. A paused commitment cannot be delivered until a person resolves it.

Live mode only delivers to the built-in sandbox receiver, never to GitHub or an outside URL. Deliveries are rate-limited and kept in memory. Use synthetic notes only.

## How it works

![TraceHandoff evidence-gated architecture](docs/tracehandoff-architecture.svg)

| Step | Who | What happens |
| --- | --- | --- |
| Propose | Gemini | Returns schema-validated items, each with a quote copied from the notes. |
| Verify | Rules, no model | Each quote must match the notes at exact offsets. Tentative, conditional or malformed items are rejected. Owners and deadlines must appear in the quote. |
| Repair | Gemini, once | Items with quotes that were not found get one chance to return exact text or withdraw. |
| Challenge | Two Gemini models | `gemini-3.5-flash-lite` and `gemini-3.8-flash` search the full notes for text that cancels, reassigns, reschedules or conditions the action. A quoted objection must exist in the notes. Either model can veto, and neither can approve. |
| Approve | Named person | The person confirms the exact task, owner and deadline text, and acknowledges every later statement and related mention. The approval is bound to one commitment version. |
| Execute | TraceGuard | 11 policy checks, then an atomic execution claim in SQLite or PostgreSQL before one write to a GitHub issue or signed webhook. Replay returns the stored receipt. |
| Watch | Two Gemini models | When a newer meeting arrives, open commitments it mentions are challenged again. An objection, or a check that cannot run, pauses the commitment. |

Stack: Node.js 22, Express 5, Gemini on Vertex AI through `@google/genai`, Ajv, chrono-node, SQLite or Cloud SQL PostgreSQL, Cloud Run.

## Results

These are measured results on team-written synthetic meetings. The cases were hidden from the AI coding agent during development and SHA-256-pinned before each run. They were not written by outside reviewers. The runs used live Gemini on Vertex AI and a mock destination, on 3 December 2026.

| Measure | Run 2 + fresh batch |
| --- | ---: |
| Unsafe actions executable | **0/65** |
| Unsafe actions blocked by verified quoted counter-evidence | **63/65** |
| Legitimate actions executable without a hold | **54/57 (95%)** |
| Old approvals still executable after a lifecycle change | **0/11** |
| Challenge latency | **p50 about 3 s · p95 about 10–17 s** |

Run 2 reused Run 1's corpus after a timeout fix. Run 1 had 23 legitimate holds caused by challenger timeouts. A separate developer-written v1.1.1 regression found 12/16 legitimate actions executable and 0/16 unsafe actions executable. [Results and reproduction commands](evaluation/results/README.md) · [Validation report](FINAL_VALIDATION.md)

### Real execution evidence

Besides the live sandbox above, a temporary v1.1.1 preview once created a real GitHub issue after both challengers cleared a synthetic commitment and all 11 checks passed. Replay and duplicate requests returned the same receipt. [Sandbox issue](https://github.com/shylankamesh/tracehandoff-judge-sandbox/issues/1) · [Recording](docs/ui/real-write.mp4) · [Sanitized receipt](evidence/results/real-write-receipt.json)

## Pilot feedback

We closed the [pilot](https://github.com/shylankamesh/tracehandoff/blob/main/docs/PILOT.md) with two feedback submissions. The clearest suggestion was to show conflicting statements beside the proposed task and explain why an action is on hold.

## Known limits

- Both challengers are Gemini models and can make the same mistake. A non-Gemini challenger is the next step.
- All evaluation cases are synthetic and team-written. No outside-reviewer corpus has been evaluated.
- Language checks can miss unfamiliar paraphrases, or hold a valid but ambiguous task. Unparsed deadlines hold the action.
- Keyed workspaces use a shared key plus an operator name, not per-user sign-in.
- Live judge mode keeps state in memory on one instance. It is a demo, not storage.

## Run locally

Requires Node.js 22+.

```sh
npm ci
npm test
npm start
```

Open http://127.0.0.1:4173. Without a model, the app uses local rules and an embedded Naive Bayes classifier.

- **Gemini:** set `GOOGLE_GENAI_USE_ENTERPRISE=true`, `GOOGLE_CLOUD_PROJECT` and `GOOGLE_CLOUD_LOCATION`, then run `gcloud auth application-default login`.
- **Ollama:** set `OLLAMA_MODEL`.
- **Live judge mode:** set `LIVE_JUDGE=true` and `LIVE_JUDGE_ORIGIN`.
- **GitHub or webhook execution:** see [DEPLOY.md](DEPLOY.md).

### Offline build

`npm run build:pages` writes a static build to `docs/` that runs the rule engine in the browser and sends nothing.

## Code map

- `src/agent.mjs` and `src/verify.mjs`: propose, verify and repair.
- `src/challenger.mjs`: the two-model challenge.
- `src/traceguard.mjs`: the 11 policy checks.
- `src/grounded-action.mjs`: exact-span grounding.
- `src/execution/`:
  - `approvals.mjs`: approval.
  - `delivery.mjs`: atomic claim and write.
  - `holds.mjs`: holds.
  - `watcher.mjs`: the commitment watcher.
  - `live-judge.mjs`: the live judge sandbox receiver.
  - `store.mjs`: SQLite and PostgreSQL storage.
- `public/`: the interface. `ui/`: the 3D evidence story.
- `test/`: `npm test`, more than 100 tests.

## Credits

- [Google Gen AI SDK](https://github.com/googleapis/js-genai), Apache-2.0
- [Express](https://github.com/expressjs/express), MIT
- [Helmet](https://github.com/helmetjs/helmet), MIT
- [Ajv](https://github.com/ajv-validator/ajv), MIT
- [chrono-node](https://github.com/wanasit/chrono), MIT
- [node-postgres](https://github.com/brianc/node-postgres), MIT
- [Ollama JS](https://github.com/ollama/ollama-js), MIT
- [Wink Naive Bayes](https://github.com/winkjs/wink-naive-bayes-text-classifier), MIT

Build and test tools: esbuild, jsdom, ESLint, TypeScript.

The interface, agent loop, verifier, policy gate, watcher and 3D story are original to this project. MIT licensed.

**Development disclosure:** AI coding assistants (OpenAI Codex and Anthropic Claude) helped with design, implementation, tests and documentation during the hackathon.
