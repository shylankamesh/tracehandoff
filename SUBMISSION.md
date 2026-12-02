# TraceHandoff Devpost submission package

**Project name**  
TraceHandoff — Evidence-Gated AI Execution

**Tagline**  
No evidence. No action.

**Inspiration**  
Suppose a meeting note says, “If legal approves, Maya will ship Friday.” A task tracker might only receive “Maya will ship Friday.” We built TraceHandoff to keep the evidence and the conditions attached all the way from meeting to action.

**What it does**  
Gemini proposes meeting actions, decisions and open questions. TraceHandoff checks the evidence, shows reviewers the exact source excerpt, and records their decisions. A reviewer can link new meeting evidence to an existing commitment. TraceGuard keeps the task identity stable, increments its version, and rejects attempts to execute an earlier approval. In a configured workspace, the authorized version can create a GitHub issue and return an audit receipt.

**How we built it**  
The Node.js service on Google Cloud Run validates Gemini's structured output, allows one repair, and falls back to local rules when the model cannot finish. Server-side policy and a SQLite transaction gate GitHub creation. SQLite records approvals, execution claims and receipts. A separate public simulation lets judges inspect each decision without credentials.

**What we verified**  
The sandbox created one real issue with the source evidence. An application restart preserved the receipt, and a later read-only workflow verified the existing issue. In a 34-meeting Gemini trial, 18 meetings completed on the first pass and 23 completed after bounded retries. On those 23 paired results, semantically adjudicated F1 went from 86.7% to 91.8%. The strict title rubric gave 13.3% to 91.8%. The case data, timing and omitted requests are public.

**What’s next**  
Run the consent-first student team pilot, assess real-meeting accuracy, and verify durable storage across cloud instance replacement.

**Built with**  
JavaScript, Node.js, Express, Google Cloud Run, Gemini, Google Gen AI SDK, Ajv, Helmet, SQLite, Wink and esbuild.

**Disclosure**  
AI coding assistants assisted with design, implementation and testing. Source and upstream licenses are in the repository.

## Submission readiness

- [Public release candidate source and credits](https://github.com/shylankamesh/tracehandoff/tree/traceguard-final)
- [Final candidate preview](https://traceguard-final---tracehandoff-6qnzh7osla-el.a.run.app/)
- [Public execution evidence](public/execution-evidence.json)
- [Verification report and limits](VERIFICATION.md)
- [Three-minute script](DEMO.md)
- [Official rules](https://zyrelyx-global-ai-hackathon.devpost.com/rules)

The published deadline is 7 December 2026 at 10:30 a.m. IST. Record and attach the final walkthrough, confirm team eligibility, and check all links from a signed-out session. Entry submission still needs approval.
