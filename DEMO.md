# TraceHandoff judge walkthrough

Open the [final candidate preview](https://traceguard-final---tracehandoff-6qnzh7osla-el.a.run.app/). Keep the browser at 100% zoom. The public preview uses synthetic fixtures for the execution walkthrough and can call Gemini separately for extraction.

## 90-second judge walkthrough

1. Select **Run guided demo**. Point to the conditional shipment and approved alternative in the source notes.
2. Open **TraceGuard execution demo**. Select **Check conditional task**, then **Find the same work in a second meeting**. Compare the two excerpts.
3. Select **Confirm match and try the old approval**. Read the blocked version policy. Then select **Execute the new version and replay**. Show the same simulated receipt.
4. Open the separate **Download verified GitHub execution evidence** link to see what the real sandbox run established.

## Three-minute recording

| Time | Show | Say |
| --- | --- | --- |
| 0:00–0:25 | Landing page and the conditional source sentence | “If legal approves” can disappear when a summary turns into a task. TraceHandoff requires source evidence and approval before a task can leave the workspace. |
| 0:25–0:55 | Guided extraction, highlighted evidence and policy block | Gemini proposes commitments. The verifier checks exact evidence, owner, deadline and category. This conditional shipment cannot execute. |
| 0:55–1:35 | Cross-meeting match, version conflict and simulated receipt | The operator confirms two excerpts describe one commitment. Version 2 keeps that identity and invalidates the old approval. In this simulation, a second execution request returns the original receipt. |
| 1:35–2:05 | Separate public execution evidence and architecture | The private sandbox exercise created a real issue with its source excerpt and replayed the receipt after a restart. A later read-only workflow verified the same issue and produced the sanitized artifact. |
| 2:05–2:35 | Reliability table and attempt counts | On 23 completed synthetic meetings, semantically adjudicated F1 rose from 86.7% to 91.8%. Strict wording gives a wider gap. State the first-pass and eventual coverage, 18 of 34 and 23 of 34. |
| 2:35–3:00 | Live extraction or fallback, then the submission link | Show the actual provider name in the trace if confirmed. If Gemini times out, show the labelled rule-based fallback. Mention that the pilot materials are ready and cloud database durability is still being evaluated. |

Record with synthetic notes only. The public evidence link can be opened without access to the private sandbox. Use the private issue only if you want to show it in the recording. Sign out and check the final video, preview, evidence download and source links before submission. [Verification](VERIFICATION.md) · [Pilot protocol](PILOT.md)
