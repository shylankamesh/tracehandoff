# TraceHandoff · Devpost submission

**Project tagline**

TraceHandoff turns meeting commitments into actions that require source evidence, a counter-evidence check, and named human approval.

## Project description

A team agrees to ship on Friday. Five lines later, someone cancels the rollout. If an AI agent proposes a ticket from the first sentence, an approval button alone may never bring the cancellation into view.

TraceHandoff is an evidence gate between meeting notes and an external action. It checks the exact text for the task, owner, and deadline. The reviewer sees the later notes, and two distinct Gemini models search the full supplied notes for counter-evidence. A verified objection or a challenge that cannot be completed holds the action. A named approval applies to one version of the commitment. Before a write, TraceHandoff checks that version and claims the execution transactionally. Replaying a completed approval returns the stored receipt.

Try the guided demo to inspect a held commitment, a superseded approval, and receipt replay. The public walkthrough is a labelled simulation with writes disabled. In a separate recorded run on a temporary v1.1.1 sandbox, two live challengers cleared a synthetic commitment, all 11 policy checks passed, and TraceHandoff created one public GitHub issue. Replay returned the identical receipt. A duplicate request reused the same issue. The three local signed-webhook demos separately show handoffs for a software release, procurement, and incident coordination using scripted challengers and an isolated receiver.

Across two independently authored synthetic batches evaluated with live Gemini and a mock destination, **0/65 unsafe actions were executable**, **63/65 were blocked by verified quoted counter-evidence**, **54/57 legitimate actions were executable without a hold**, and **0/11 lifecycle changes left an old approval executable**. Challenge median was about **3 seconds**, with p95 about **10–17 seconds** across the two batches. These are results for the tested notes. The challengers share a model family and can make correlated errors. The final independent acceptance run could not be completed because a new reviewer-authored corpus was unavailable. The human pilot is pending.

[Live demo](https://tracehandoff-6qnzh7osla-el.a.run.app/) · [v1.1.1 source](https://github.com/shylankamesh/tracehandoff/tree/v1.1.1) · [Published verification](https://github.com/shylankamesh/tracehandoff/blob/main/VERIFICATION.md) · [Public sandbox issue](https://github.com/shylankamesh/tracehandoff-judge-sandbox/issues/1) · [Recorded sandbox write](https://github.com/shylankamesh/tracehandoff/blob/main/docs/ui/real-write.mp4) · [Sanitized receipt](https://github.com/shylankamesh/tracehandoff/blob/main/evidence/results/real-write-receipt.json)

## Submission checklist

- **Project video field pending.** Add the public or unlisted 2–4 minute technical walkthrough after recording. [Three-minute narration](DEMO.md) · [Organizer guidance](https://zyrelyx-global-ai-hackathon.devpost.com/resources)
- **Pilot results pending.** Add only consented participant results. [Pilot protocol](docs/PILOT.md)
- **Documentation branch pending approval to publish.** [Final validation and evidence audit](FINAL_VALIDATION.md) · [Innovation](docs/INNOVATION.md) · [Comparison](docs/COMPETITIVE_ANALYSIS.md) · [Use cases](docs/USE_CASES.md) · [Cost assumptions and load results](VERIFICATION.md#cost-and-scaling)
