# Zyrelyx technical walkthrough

## 90-second judge walkthrough

- **0:00–0:20** Select **Run guided demo**. Point out the scripted demonstration label. Show the tentative shipment, the budget report and the open question in the source notes.
- **0:20–0:45** Open the trace. Show the qualifier that blocked the shipment and the category check that recovered the open question. TraceGuard explains why the demo has no execution authorization.
- **0:45–1:05** Approve Priya’s budget-report action and preview the handoff. The source wording stays visible throughout.
- **1:05–1:30** Select **Extract handoff** with the same notes and show the Gemini provider in the live trace. If the model is unavailable, show the fallback state and use the scripted trace.

For the three-minute recording, add the policy-to-receipt path in an authorized sandbox, then finish with the Reliability lab’s counts and metric limitations. If sandbox execution is still simulated, label it on screen. Show how an existing issue can be reconciled after a lost response.

## Student team pilot

Ask two student teams to compare a normal handoff with Tracehandoff on a consented, anonymized meeting. Have them label commitments independently first. Measure time to approved handoff, missed commitments and wrong owner or deadline assignments. Record one point of friction per team and delete saved excerpts once feedback is collected.

Record against the deployed Cloud Run URL with Gemini running. Aim for under three minutes.

## Recording script

Start with **Run guided demo**. It uses scripted proposals so the rejection and category correction can be repeated without an account or a model call. Approve Priya’s task and select **Preview**. For a live Gemini example, select **Extract handoff** on the same notes and read the provider shown in the trace.

Use the [current Cloud Run preview](https://hackathon-v3---tracehandoff-6qnzh7osla-el.a.run.app). For a reproducible claim-grounding example, run `node --test --test-name-pattern="invented title" test/execution.test.mjs`. The scripted model attaches a real quote to an invented budget approval. The verifier returns the source statement about preparing a report and recovers the confirmed occurrence of the repeated quote. On screen, label this a scripted regression. The Reliability Lab shows the 30-meeting scripted result.

After the first handoff, approve “Ravi will send the accessibility checklist today” and save the handoff. Replace the notes with “Priya will send the accessibility checklist by Friday” and run extraction again. Open **Commitment history** and expand the possible change to show both excerpts. Then open **Reliability lab** and show the measured before-and-after counts, including the two expected items missed after verification. Use the benchmark’s scripted label on screen.

Use this short example to explain the context check: “If legal approves, Maya will ship on Friday. Ravi will send the checklist today.” Approve and export Ravi’s task. If Gemini leaves Maya out, show the regression test below to demonstrate what happens when a model proposes Maya’s task using an exact excerpt that drops the condition. Identify the scripted response when showing the test.

```sh
node --test --test-name-pattern="excerpts that omit conditions" test/agent.test.mjs
```

- **0:00–0:20. The problem.** “AI note-takers invent commitments. A model writes ‘the team agreed’ when the notes say ‘maybe’, and nobody checks. Tracehandoff is an extraction agent that has to prove every claim from your exact words.”
- **0:20–0:55. The agent run.** Click Load messy notes (typo-filled notes from a team call), then Extract handoff. Open the agent trace and read the four steps aloud: propose, verify, repair, cross-check. Say how many items the model proposed and how many the verifier rejected.
- **0:55–1:25. Proof, not trust.** Click Show in notes on two accepted items so the exact source text is selected, typos and all. Point out line 7 (“Vikram might look into it”), which the agent left out because nobody committed to it. If a run shows a rejection or an item marked “evidence repaired”, show it. Do not claim the verifier caught a mistake unless this run shows one: in our test runs Gemini's quotes all matched. Say instead that the check is a guarantee that holds whichever model is used, and show the failing cases in `test/agent.test.mjs`.
- **1:25–1:55. Human control.** Accept two items, reject one, edit one item's wording and show it needs approval again. Change one character in the notes and show that every proposal and approval disappears.
- **1:55–2:25. Follow-ups.** Extract again, accept the items, click Draft follow-ups. Show one message per owner, the “Questions to resolve” list for missing owners and deadlines, and say that a draft which invents a date or names the wrong person is replaced. Say that nothing is sent.
- **2:25–2:50. Engineering.** Show the README table. Gemini on Google Cloud returns schema-constrained JSON. Ajv validates it. The verifier is plain code, so the model cannot talk its way past it. Failures fall back to a local classifier. Requests are rate limited.
- **2:50–3:00. Limits.** “A matching quote proves the words exist, not the interpretation, so a person approves every item. We have not measured accuracy on real meeting notes yet.”

## Slides

1. The problem: AI summaries invent commitments, and student teams act on them.
2. The loop: propose, verify, repair, cross-check, human approval.
3. One caught mistake, with the model's quote next to the verifier's reason.
4. Architecture: Gemini on Cloud Run, verifier, fallback, offline build.
5. What is tested and what is not.

## Questions a judge could ask

- **Why is this an agent and not a prompt?** The model's output is checked by a tool, the result is fed back, and the model must repair or withdraw. A second model step drafts follow-ups that are checked again. The loop is bounded to one repair round.
- **What stops hallucinated commitments?** The quote must match the notes at exact offsets, and tentative or conditional wording is rejected by rule. The model cannot override either check.
- **What if the model is wrong but quotes real text?** That is possible. The interface shows the quote beside the proposal and nothing is exported without approval.
- **Where do notes go?** In agent mode, to the server and to Gemini on Google Cloud, held in memory for the request. The offline build sends nothing.
- **How was accuracy measured?** The rule engine has a 40-case synthetic fixture. The agent loop is tested with scripted model output, and was run by hand against Gemini on three synthetic note sets. None of this estimates accuracy on real notes.
- **What happens if Gemini fails?** The API returns the local classifier's result with a notice.

## Final checklist

- Run the full script once against the deployed URL before recording.
- Use synthetic notes only.
- Check audio, zoom and readability. Keep the original file.
- Open the video, source and demo links in a signed-out browser.
- Confirm team members and eligibility before submitting.
