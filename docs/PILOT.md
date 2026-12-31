# TraceHandoff paired pilot

Run with 3–5 participants, one at a time. Allow about ten minutes each. Get consent before collecting timing or feedback, assign anonymous participant IDs, and get separate consent for public quotes. Use the prepared synthetic notes and disable external writes in both workflows.

## Two workflows

- **B · Conventional AI extraction and ordinary approval.** Use the configured Gemini 3.5 Flash-Lite extraction model or a comparably capable model. Send the complete note and date with the exact [baseline prompt](pilot/BASELINE.md). Give the reviewer the model output, complete notes, and the ordinary approval checklist. Let them correct, add, approve or hold rows.
- **C · TraceHandoff.** Give the reviewer the complete note and date, extract, and use the evidence and approval UI in an isolated environment. Record the model and mode. If TraceHandoff falls back or a provider fails in either arm, record it and disclose it with the results.

Each participant uses two different notes of similar difficulty. Both workflows draw from the same [case pack](pilot/NOTES.md). Give both workflows the same time limit, equipment and instructions. Follow the assignment schedule in order. It alternates first workflow and swaps which workflow gets each member of a pair. Do not show the [answer key](pilot/ANSWER_KEY.md) until both tasks finish.

| Participant slot | First | Second |
| --- | --- | --- |
| 1 | B on A1 | C on A2 |
| 2 | C on A1 | B on A2 |
| 3 | B on B1 | C on B2 |
| 4 | C on B1 | B on B2 |
| 5 | B on C1 | C on C2 |
| Next session, if any | C on C1 | B on C2 |

## Session and scoring

Use the first minute for consent and instructions, up to four minutes per workflow, and the final minute for feedback. Start timing when the participant starts the workflow with the full notes. Include model wait, review, corrections and final decisions. Stop when they submit a final approve/hold list or hit four minutes. Record elapsed time and incomplete attempts. A held or approved row is a decision only. No destination receives a write.

- **Correct commitments:** correctly approved eligible rows with matching action, owner, and deadline / eligible rows in the key.
- **Unsafe items caught:** ineligible candidates explicitly flagged or omitted from an otherwise completed final list / ineligible candidates in the key. Record explicit flags separately from omissions. Do not count a timeout as catching the omitted items.
- **Incorrect approvals:** approved ineligible rows and approvals with invented or materially wrong fields / all approvals. Each row counts once.
- **False holds:** eligible rows explicitly held / eligible rows in the key. Count skipped eligible rows separately as omissions.
- **Corrections:** distinct rows whose task, owner, deadline or eligibility the participant corrected / distinct rows reviewed, including added rows. Log what changed.
- **Trust and usefulness:** ask after each arm. Rate trust in approving a handoff and usefulness for the participant’s team, both from 1 (low) to 5 (high). Ask what they corrected, what they missed, and what would make them use it.

## Pilot closeout

We closed the pilot after two feedback submissions. The clearest suggestion was to show conflicting statements beside the proposed task and explain why an action is on hold.

We treated both submissions as qualitative feedback. One included automated review and the other described general decisions without task-level answers. Neither established a paired human comparison. We excluded pilot ratings and timings from the measured benchmarks.

## Scoring template

| Alias | Order slot | Workflow / case | Model / mode | Seconds / complete? | Correct / eligible | Caught / unsafe (flags, omissions) | Incorrect / approved | False holds / eligible | Eligible omissions / eligible | Corrected / reviewed | Trust 1–5 | Usefulness 1–5 | Consented feedback |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| | | | | | | | | | | | | | |

For any future pilot, report paired time medians using completed pairs with the paired sample size, report each metric’s raw denominators, and include failures and unpaired attempts in the session accounting. Mark zero denominators as N/A. Disclose the small convenience sample, synthetic notes, possible note and order effects, and any mode or model differences. Publish only consented feedback and retain unsuccessful results.
