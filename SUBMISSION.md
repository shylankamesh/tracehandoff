# TraceHandoff Devpost submission package

## Project copy

**Project name**  
TraceHandoff — Evidence-Gated AI Execution

**Tagline**  
No evidence. No action.

**Inspiration**  
A student team can leave a meeting with “if legal approves, Maya will ship Friday” in the notes and “Maya will ship Friday” in its task tracker. TraceHandoff helps teams check the commitment before anyone acts on it.

**What it does**  
Gemini proposes actions, decisions and open questions. TraceHandoff highlights each source excerpt, checks the category, owner and deadline, and shows the reviewer which policies passed. The reviewer can inspect related commitments from earlier meetings and approve grounded work. In a configured GitHub sandbox, TraceGuard checks evidence integrity, the approval version and the destination server-side before creating an issue with the source excerpt and an execution receipt.

**How we built it**  
The Node.js application runs on Google Cloud Run and uses Gemini through the Google Gen AI SDK. The model returns structured proposals and can attempt one bounded repair. Server-side policy checks gate GitHub execution. SQLite stores execution claims and receipts. An offline browser build supports local extraction and review.

**What we verified**  
The 28 automated tests include blocked policy cases and execution recovery. A live sandbox exercise created a real GitHub issue and returned the same receipt after restarting the application against the same SQLite file. In a paired Gemini evaluation, TraceHandoff raised F1 from 38.3% to 91.5% on 32 completed synthetic meetings across the first attempt and one retry. Two meetings timed out twice. The scripted evaluation covers all 34 meetings. See the verification report for the exact rubric, counts and artifact upload outcome.

**What’s next**  
Run the consented student team pilot, measure performance on real notes, and test storage durability across Cloud Run instances.

**Built with**  
JavaScript, Node.js, Express, Google Cloud Run, Gemini, Google Gen AI SDK, Ajv, Helmet, SQLite, Wink and esbuild.

**Disclosure**  
AI coding assistants assisted with design, implementation, tests and documentation. Upstream credits and licenses are in the repository.

## Links and outstanding items

- [Public candidate source](https://github.com/shylankamesh/tracehandoff/tree/traceguard-candidate)
- [Cloud Run candidate preview](https://traceguard-preview---tracehandoff-6qnzh7osla-el.a.run.app/)
- [Verification report](VERIFICATION.md)
- [Three-minute recording script](DEMO.md)
- [Official rules](https://zyrelyx-global-ai-hackathon.devpost.com/rules)

The published deadline is 7 December 2026 at 10:30 a.m. IST. Record the walkthrough, add its video URL, and check the video, source and preview in a signed-out browser. Confirm each team member’s eligibility against the official rules before submitting. The sandbox issue requires sign-in, so show its source excerpt in the walkthrough.
