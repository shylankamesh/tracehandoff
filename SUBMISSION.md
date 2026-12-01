# Tracehandoff Devpost submission package

Do not paste this copy until the Gemini deployment is live and you have run the demo against it. Lines marked CONFIRM describe behaviour that has only been tested with scripted model output so far.

## Ready-to-paste project copy

**Project name:** Tracehandoff

**Tagline:** The meeting agent that has to prove every claim from your exact words.

**Inspiration.** AI note-takers are fluent and confident, and they invent commitments. "Maybe we could" becomes "the team agreed", and a student team acts on a promise nobody made. We wanted an agent whose output cannot reach the team unless it is backed by the notes and approved by a person.

**What it does.** Tracehandoff runs a bounded agent loop over meeting notes. Gemini proposes decisions, actions and open questions, each with a quote. A deterministic verifier checks every quote against the notes at exact character offsets and rejects tentative wording, type conflicts and duplicates. The model gets one chance to repair rejected evidence or withdraw the item. A rule engine cross-checks for explicit items the model missed. The reviewer sees an agent trace with every rejection and its reason, accepts or rejects each proposal, and exports approved items as Markdown or JSON. From approved items the agent drafts a follow-up for each owner and lists the questions needed to fill missing owners and deadlines. A draft that names the wrong person or invents a date is replaced with standard wording. Nothing is sent automatically, and editing the notes cancels every approval.

**How we built it.** A Node.js and Express service on Google Cloud Run calls Gemini through the Google Gen AI SDK with schema-constrained JSON output. Ajv validates each response. The verifier and the draft checks are plain JavaScript with no model involved, so a model cannot argue its way past them. Model failures, timeouts and malformed output fall back to a local rule engine and Naive Bayes classifier. Helmet sets security headers, and per-client and daily limits bound cost. A separate static build runs the rules in the browser and sends nothing.

**Challenges.** Models paraphrase when asked to quote. Feeding the verifier's rejections back for one repair round recovers real items without loosening the exact-match rule. Deciding what a rule may reject and what a person may override took several passes: grounding failures are final, while a tentative-wording rejection can be restored by the reviewer.

**What we learned.** A matching quote proves that words exist in the notes. It does not prove the interpretation, so human approval stays in the loop. CONFIRM: add one real observation from your Gemini runs here, for example how many proposals were rejected or repaired on the sample notes.

**What's next.** Measure rejection and repair rates on consented, anonymised notes from real student teams, and compare models.

**Built with.** JavaScript, Node.js, Express, Google Cloud Run, Gemini, Google Gen AI SDK, Ajv, Helmet, Wink Naive Bayes, Ollama JS, esbuild, jsdom.

**Disclosure.** AI coding assistants (OpenAI Codex and Anthropic Claude) assisted with design, implementation, tests and documentation. Upstream credits and licences are in the repository. Accuracy on real meeting notes has not been measured.

## Links for the form

- Source and credits: https://github.com/Derin-Godson/tracehandoff
- Live demo: your Cloud Run URL after deployment
- Offline build: https://derin-godson.github.io/tracehandoff/
- Video: your walkthrough URL, checked in a signed-out browser
- Official rules: https://zyrelyx-global-ai-hackathon.devpost.com/rules

## Submission check

| Requirement | Status |
| --- | --- |
| Working AI application | Agent loop built and tested with scripted model output. Not yet run against Gemini. |
| Live deployment | Pending. Follow DEPLOY.md. |
| Accessible source | Pending. This version is not on GitHub yet. |
| Recorded walkthrough | Pending. Script in DEMO.md. |
| Eligibility and team | You must confirm student status, age and country for every member, and that no company is the entrant. |
| Devpost entry | Pending. Deadline 7 December 2026, 10:30 a.m. IST. |
