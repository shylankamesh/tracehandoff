# TraceHandoff judge walkthrough

Open the [release preview](https://traceguard-release---tracehandoff-6qnzh7osla-el.a.run.app/) at 100% zoom. Open the Reliability Lab and the public execution evidence in separate tabs before recording. Use the guided example for the main workflow so a live model delay does not interrupt the story.

## 90-second judge walkthrough

1. Select **Run guided demo**. Point to the conditional shipment and approved alternative in the source notes.
2. Open **TraceGuard execution demo**. Select **Check conditional task**, then **Find the same work in a second meeting**. Compare the two excerpts.
3. Select **Confirm match and try the old approval**. Read the blocked version policy. Then select **Execute the new version and replay**. Show the same simulated receipt.
4. Open the separate **Download verified GitHub execution evidence** link to see what the real sandbox run established.

## Three-minute recording

| Time | Show | Say |
| --- | --- | --- |
| 0:00–0:25 | Landing page, then **Run guided demo** | “If legal approves, Maya will ship Friday.” The condition can disappear as a summary becomes a task. TraceHandoff keeps the evidence attached through approval and execution. |
| 0:25–0:55 | **Check conditional task** and open its policies | Gemini proposes work. The server checks the source, owner, deadline and context. This excerpt is conditional, so TraceGuard blocks execution. |
| 0:55–1:35 | Compare the two meeting excerpts. Click **Confirm match and try the old approval**, then replay the receipt. | Ravi takes over the checklist from Priya. The operator confirms both notes describe the same task. The commitment ID stays the same, version 2 replaces version 1, and the old approval fails. The simulated replay returns the original receipt. |
| 1:35–2:05 | Open the separate public evidence file and show the architecture illustration | For the real test, TraceGuard created one GitHub issue with its exact source excerpt. After restarting the app, replay returned the same receipt. A read-only Actions run later verified the existing issue without creating another. |
| 2:05–2:38 | Show the Reliability Lab | Our first Flash trial completed 23 of 34 meetings after retry. On those pairs, F1 rose from 86.7% to 91.8% using AI-assisted title review. The new Flash-Lite preview completed all 34 on the first pass, with a 1.36-second p95 in the test. The lab reports strict scoring and failures separately. |
| 2:38–3:00 | Show the actual source label on one extraction, or point to the lab | A model timeout gives you a clearly labelled local fallback to review. It still needs the same execution policies and human approval. The public preview is ready to try. |

Record with synthetic notes only. The public evidence link can be opened without access to the private sandbox. Use the private issue only if you want to show it in the recording. Sign out and check the final video, preview, evidence download and source links before submission. [Verification](VERIFICATION.md) · [Pilot protocol](PILOT.md)
