# TraceHandoff · Devpost submission

Paste each section into the matching Devpost field.

## Tagline

AI agents act on commitments that were cancelled five minutes later. TraceHandoff catches it before the action happens.

## Inspiration

A team agrees to ship on Friday. Five lines later someone says "actually, hold the rollout". An AI agent that turns the first sentence into a ticket has already acted on a plan that no longer exists. An approval button doesn't help if the reviewer never sees the cancellation.

## What it does

TraceHandoff is an evidence gate between meeting notes and any external action.

1. **Extract.** Gemini proposes action items. Each one carries a quote copied from the notes.
2. **Verify.** Deterministic rules check that the quote, owner and deadline appear at exact positions in the notes.
3. **Challenge.** Two different Gemini models search the whole meeting for text that cancels, reassigns, reschedules or conditions the action. Either model can veto with a quote, but neither can approve. A check that cannot run also holds the action.
4. **Approve.** A named person confirms the exact fields and acknowledges everything said later in the meeting. The approval is bound to one version of the commitment.
5. **Execute.** 11 policy checks run, the write is claimed atomically, and one action is delivered: a GitHub issue or a signed webhook. Replay returns the same receipt and never a second write.
6. **Watch.** When a newer meeting arrives, open commitments it mentions are challenged again. A change of plan pauses the commitment and blocks delivery until a person resolves it.

The rule throughout: **the AI can stop an action, but it can never start one alone.**

## Try it (no key needed)

The public site runs the real pipeline in live judge mode. Paste your own synthetic notes and you get:

- live Gemini extraction;
- the real two-model challenge;
- your named approval;
- the 11 checks;
- one HMAC-signed delivery to a sandbox receiver inside the service, with a receipt you can replay.

Then paste a later meeting that changes the plan into the Commitment watcher and watch it pause the commitment.

**Live site:** https://tracehandoff-6qnzh7osla-el.a.run.app/

## How we built it

- **Agent:** propose, then deterministic verify, then one repair round, then rule cross-check. Model output is schema-validated with Ajv.
- **Challenge:** two distinct Gemini models (`gemini-3.5-flash-lite` and `gemini-3.8-flash`) on Vertex AI through `@google/genai`. They run in parallel under per-call deadlines, with one retry and fail-closed handling. Objections must quote text that exists in the notes.
- **Policy gate (TraceGuard):** 11 checks covering:
  - source integrity;
  - grounded fields;
  - both challenges clear;
  - related mentions acknowledged;
  - later context acknowledged;
  - no open holds;
  - current commitment version;
  - human authorization;
  - fresh approval;
  - authorized destination;
  - unclaimed execution.
- **Execution:** a transactional claim in SQLite or Cloud SQL PostgreSQL before the network write, and idempotent receipts.
- **Hosting:** Express 5 on Cloud Run (asia-south1), with per-client rate limits and a daily model budget.
- **Tests:** more than 100 `node:test` tests, run in GitHub Actions CI.

## Results

These are measured on team-written synthetic meetings. The cases were hidden from the AI coding agent during development and SHA-256-pinned before each run. They were not written by outside reviewers. The runs used live Gemini and a mock destination.

- **0/65** unsafe actions executable. **63/65** were blocked by verified quoted counter-evidence; the other 2 were blocked during grounding.
- **54/57 (95%)** legitimate actions executable without a hold.
- **0/11** old approvals still executable after a lifecycle change.
- Challenge median about **3 s**, p95 about **10–17 s**.

Two live checks on the public site, run on 23 December 2026:

- **Cancelled task:** in a meeting where a task was cancelled, both models independently quoted the cancellation and held the task. The clear task in the same meeting was delivered with 11/11 checks.
- **Commitment watcher:** a later meeting said *"The robotics lab booking is off, the club is moving to the hall instead"*. The watcher paused that commitment and blocked its delivery. It left a confirmed commitment valid and skipped one that wasn't mentioned.

[Results and reproduction commands](https://github.com/shylankamesh/tracehandoff/blob/main/evaluation/results/README.md)

## Pilot feedback

We closed the [pilot](https://github.com/shylankamesh/tracehandoff/blob/main/docs/PILOT.md) with two feedback submissions. The clearest suggestion was to show conflicting statements beside the proposed task and explain why an action is on hold.

## Challenges we ran into

- **Speaker labels.** Live testing showed that models quote a sentence without its speaker label ("Omar will…" inside "Lena: Omar will…"). Strict grounding rejected every labelled transcript. The fix widens a quote to its whole source line only when it sits at its exact position in exactly one line.
- **Timeouts.** Challenger timeouts caused false holds. Raising the per-call deadline and adding one jittered retry took first-attempt unavailability holds from 23 to 0 on the same corpus.

## Limits (stated honestly)

- Both challengers are Gemini models and can share mistakes.
- All evaluation cases are synthetic and team-written. No outside-reviewer corpus has been evaluated.
- Language checks can miss unfamiliar paraphrases.

## What's next

- A non-Gemini challenger.
- An outside-reviewer evaluation corpus.
- Test the revised review flow with a larger group of participants.
- Per-user sign-in.

## Built with

gemini, vertex-ai, google-cloud-run, cloud-sql, postgresql, sqlite, node.js, express, ajv, chrono-node, javascript

## Links

- **Live site:** https://tracehandoff-6qnzh7osla-el.a.run.app/
- **Source:** https://github.com/shylankamesh/tracehandoff
- **Architecture and setup:** [README](https://github.com/shylankamesh/tracehandoff#readme) and [DEPLOY.md](https://github.com/shylankamesh/tracehandoff/blob/main/DEPLOY.md)
- **Video:** add your 2–4 minute walkthrough link here after recording. The script is in [DEMO.md](DEMO.md).
