# TraceHandoff · Devpost submission

**TraceHandoff is a safety layer that stops AI agents from taking actions they can't prove.**

[Live demo](https://tracehandoff-6qnzh7osla-el.a.run.app) · [v1.1.1 source](https://github.com/shylankamesh/tracehandoff/tree/v1.1.1) · [v1.1.1 release pull request](https://github.com/shylankamesh/tracehandoff/pull/4) · [Verification report](VERIFICATION.md)

**Technical walkthrough video pending.** Add the public or unlisted 2–4 minute walkthrough before submitting.

## What it does

Meeting notes mix decisions, suggestions, conditions, and cancellations. A task such as “Maya will ship Friday” can be reversed a few lines later. TraceHandoff checks the full source before an agent can act. It ties each proposed task to exact owner, task, and deadline text. Two differently framed model checks look for counter-evidence. A named operator reviews the proposal and acknowledges the later notes. An exact objection or an unavailable check holds execution. A current, approved commitment can claim one write, and a repeated request returns the original receipt.

## What to try

Open the live demo and select **Run guided demo**. In **TraceGuard execution demo**, inspect a conditional hold, a superseded approval, and a receipt replay. The public walkthrough is a labelled simulation. A [historical GitHub receipt](public/execution-evidence.json) and the [live synthetic webhook result](evaluation/results/release-e63b54b.json) provide separate execution evidence.

## Innovation and impact

TraceHandoff puts exact spans and later notes in front of the approver, uses two full-note searches to veto actions with verified counter-evidence, and rechecks the approval version before claiming a write. [Innovation statement](docs/INNOVATION.md) · [Competitive comparison](docs/COMPETITIVE_ANALYSIS.md)

Three synthetic demos show held and delivered handoffs for a software release, procurement and incident coordination, using scripted challengers and an isolated signed-webhook receiver. Illustrative Vertex model cost is **$0.00310 per approved action** under the documented assumptions. The paired pilot protocol is ready, with results pending participant consent. [Use-case evidence](docs/USE_CASES.md) · [Cost and scaling](VERIFICATION.md#cost-and-scaling) · [Pilot protocol](docs/PILOT.md)

## Real execution evidence

On a temporary v1.1.1 preview, two live Gemini challengers cleared a synthetic commitment. The named operator acknowledged the later notes and approved it. All 11 policy checks passed, one public GitHub issue was created, and replay and duplicate requests returned the same receipt. The production demo has public writes disabled.

[Public sandbox issue](https://github.com/shylankamesh/tracehandoff-judge-sandbox/issues/1) · [33-second recording](docs/ui/real-write.mp4) · [Sanitized receipt JSON](evidence/results/real-write-receipt.json)

## Measured results

| Independent live synthetic evaluation | Result |
| --- | ---: |
| Unsafe actions executable | **0/65** |
| Unsafe actions blocked by verified counter-evidence | **63/65** |
| Legitimate actions passed without a hold | **54/57 (95%)** |
| Old approvals left executable after lifecycle changes | **0/11** |

In the separate developer-written regression on Cloud SQL, verified counter-evidence blocked **16/16** unsafe cases. **12/16** legitimate cases passed without a hold, and **0/4** superseded approvals remained executable. The pinned run used live Vertex AI and a mock destination.

In a separate 48-attempt latency trial, the successful approval requests had p50/p95 of **2.862 s / 9.388 s** without background pre-check and **0.385 s / 2.616 s** with it. Both groups had six seconds to review before timing began. The rows cover 19 and 18 clear approvals respectively. Eleven attempts stopped at grounding. [Latency data](evaluation/results/latency-ce0db1d.json)

| Cloud Run load fixture | 1 instance: requests/s · p95 | 3 instances: requests/s · p95 |
| --- | ---: | ---: |
| Forced extraction fallback | 26.45 · 1.730 s | 40.40 · 0.461 s |
| Approval with scripted challengers | 6.60 · 7.840 s | 12.55 · 3.661 s |

The load test used isolated tags, Cloud SQL, and synthetic fixtures without live model calls. One single-instance extraction request had a transport error. The Cloud SQL concurrency test recorded one mock write from twelve concurrent attempts across two app processes and replayed the same receipt after replacing those processes. [Release evidence](evaluation/results/release-e63b54b.json)

## Architecture

```mermaid
flowchart TD
    N[Meeting notes] --> E[Extract exact evidence spans]
    E --> C[Two Gemini challengers inspect the full notes]
    C -->|Objection or unavailable| H[Hold]
    C -->|Both clear| R[Named operator reviews later notes and approves]
    R --> V[Check current commitment version and policy]
    V -->|Blocked| H
    V -->|Allowed| S[(Atomic execution claim: SQLite or PostgreSQL)]
    S -->|First claim| D[GitHub or signed webhook]
    D --> P[Store and return receipt]
    S -->|Already executed| P
```

## Known limits

- Both challengers are Gemini models and can make correlated mistakes. We measure disagreement where both replies can be compared and require the operator to acknowledge later notes when present. A non-Gemini challenger is the next step.
- Operators identify themselves with a shared workspace key and an operator label. Per-user SSO/OIDC is the next step.
- The test Cloud SQL instance is a single-zone `db-f1-micro` with automatic backups and no high availability. Failover has not been verified. SQLite remains the default.
- Extraction can include a deadline inside the task span. The verifier trims an exact trailing deadline when it can. Remaining overlaps safely hold the action.
- The test corpora are synthetic. The app depends on complete operator-supplied notes.

[Three-minute walkthrough script](DEMO.md) · [Pilot kit](docs/PILOT.md)
