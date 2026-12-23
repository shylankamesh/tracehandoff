# TraceHandoff · video script (about 3 minutes)

Record the live site at https://tracehandoff-6qnzh7osla-el.a.run.app/ in one browser window at 1920×1080, with zoom at 110%. Read the narration at a calm pace. Everything shown is live: no edits, no scripted responses.

## Before you record

1. Do one full practice run, because the first Gemini call of the day can be slower.
2. Copy the two note blocks below into a text file so you can paste them quickly.
3. Use the name **Judge Demo** when the app asks for one.

**Meeting 1**, pasted into the notes:

```
Lena: Omar will book the robotics lab by Monday.
Lena: Priya will print the posters by Thursday.
Lena: Ravi will order the batteries by Friday.
Ravi: Actually, cancel the batteries, the club already has spares.
```

**Meeting 2**, pasted into the Commitment watcher:

```
Lena: Quick follow-up.
Omar: The robotics lab booking is off, the club is moving to the hall instead.
Priya: Posters are on track for Thursday.
```

## Script

| Time | On screen | Narration |
|---|---|---|
| 0:00–0:20 | Top of the site: "No evidence. No action." Scroll slowly through the 3D story. | "AI agents are starting to act on meeting notes: creating tickets, sending messages. But plans change. A team agrees to something, and five minutes later it's cancelled. TraceHandoff makes sure an AI never acts on a commitment that no longer stands." |
| 0:20–0:40 | Keep scrolling through Extract, Verify, Challenge and Authorize. | "Every action needs three things: exact evidence from the notes, two Gemini models that find nothing against it, and a named human who approves that exact version. The AI can stop an action, but it can never start one alone." |
| 0:40–1:00 | Scroll to **TraceGuard execution demo**, then select **Start a live run**. Paste Meeting 1, select **Extract handoff**, and wait for the cards. | "This is the live public site, with no key and no script. I paste a meeting. Gemini proposes the actions, and every one carries a quote that is checked character by character against the notes." |
| 1:00–1:25 | On Ravi's batteries card, select Accept and then **Prepare webhook delivery**. Fill in the task text, tick the box, select **Load source review**, acknowledge the later note, then select **Approve evidence**. Show the challenge panel: both models **Held**, each with its quote. | "Ravi's battery order looks fine on its own line. But two different Gemini models search the whole meeting, and both find 'Actually, cancel the batteries' and quote it. Either model can veto, and neither can approve. This action is held." |
| 1:25–1:55 | Close the dialog. On Priya's posters card, select Accept and then **Prepare webhook delivery**. Enter **Judge Demo**, confirm the fields and approve; both models show **Clear**. Select **Send to webhook**. Show the **11 checks passed** receipt, then select **Replay receipt**. | "Priya's posters are clear. I approve them by name. Before the write, TraceGuard runs 11 policy checks: the evidence, both challenges, the approved version, and an atomic claim so it can only ever execute once. It's delivered as a signed webhook, and replaying it returns the same receipt, not a second action." |
| 1:55–2:10 | Approve Omar's lab booking the same way, but **don't** send it. Close the dialog. | "Omar's lab booking is approved too, but it hasn't gone out yet." |
| 2:10–2:45 | Scroll to **Commitment watcher**. Paste Meeting 2, enter **Judge Demo**, and select **Recheck commitments**. Show the results: Omar **Paused**, with the quote "The robotics lab booking is off…", and Priya *Already delivered*. | "Now the next meeting arrives. Nobody said 'cancel', only that the booking is off and the club is moving to the hall. The watcher rechecks my open commitments, and both models catch it. Omar's booking is paused, with the exact quote as the reason, and it can't be delivered until a person reviews it. The AI stopped an action. It never started one." |
| 2:45–3:00 | Open the GitHub README and scroll to Results and Known limits. | "On team-written synthetic tests with live Gemini: zero of 65 unsafe actions could execute, and 95% of legitimate ones went through without a hold. The tests are synthetic and both checkers are Gemini models, so a non-Gemini checker and real user testing are next. TraceHandoff: no evidence, no action." |

## Tips

- Select **Start a live run** at the start of every take. It begins a fresh workspace, so your practice run won't affect the recording.
- If a step takes a few seconds, keep talking. The pause shows that the models are really running.
- Don't speed up or cut the challenge wait. The live timing is part of the proof.
- Upload the video to YouTube as Unlisted and paste the link into Devpost and into `SUBMISSION.md`.
