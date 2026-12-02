# TraceHandoff judge walkthrough

Use the tagged Cloud Run candidate. [Open the preview](https://traceguard-preview---tracehandoff-6qnzh7osla-el.a.run.app/)

## 90-second walkthrough

- **0:00–0:20** Select **Run guided demo** and point out the scripted label. Find the conditional shipment, budget report and open question in the notes.
- **0:20–0:45** Open the trace. Show the source qualifier that blocked the shipment and the category check that recovered the question.
- **0:45–1:05** Approve Priya’s budget-report action and preview the handoff. Show the exact source wording and its policy status.
- **1:05–1:30** Select **Extract handoff** with the same notes. Show the provider in the trace. If the service reports a fallback, say so and keep the scripted path visible.

## Three-minute recording

| Time | Show | Say |
| --- | --- | --- |
| 0:00–0:20 | The notes and a conditional commitment | “A meeting assistant can turn ‘if legal approves’ into a task. TraceHandoff checks what the notes support before an action can leave the workspace.” |
| 0:20–0:55 | Guided demo, trace and source highlight | “Gemini can propose an item. TraceHandoff checks its evidence, category, owner and deadline, then asks a human to approve.” |
| 0:55–1:25 | Commitment history and two source excerpts | “When an owner or deadline changes, the reviewer can inspect both excerpts. An approval for a superseded version cannot execute.” |
| 1:25–2:05 | TraceGuard review and the existing sandbox issue | “A test run created this GitHub issue with the exact source excerpt. After restarting the server against the same SQLite file, retrying the approval returned the same receipt.” Keep GitHub open separately from the public preview, whose writes are disabled. |
| 2:05–2:35 | Reliability Lab and verification report | “Across 32 completed synthetic meetings, F1 went from 38.3% to 91.5% using paired Gemini responses. We got 24 results on the first attempt and eight on retry. Two timed out twice.” |
| 2:35–3:00 | Architecture and one live extraction | “Gemini proposes. Server policies check the evidence and destination. A human authorizes the write. We’ve measured synthetic meetings and persistence across a process restart.” |

Sign in before opening the private sandbox issue for the recording. Show the synthetic issue and source excerpt while keeping account menus out of frame. [Sandbox issue](https://github.com/shylankamesh/tracehandoff-execution-sandbox/issues/1) · [Verification report](VERIFICATION.md)

## Student team pilot

Ask two student teams to independently label commitments from consented, anonymized meeting notes. Have each team compare its normal handoff with a TraceHandoff review. Record time to handoff, missed commitments and wrong owner or deadline assignments. Collect one point of friction per team and remove the retained test excerpts once the review is complete.
