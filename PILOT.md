# Student-team pilot

Run a 20-minute paired session with at least two consenting student development teams. Ask one person from each team to maintain the handoff, and have two facilitators agree on a reference before the tasks start. Use the two prepared synthetic sets below by default. For real notes, use a consented, anonymized excerpt, the offline build, and the same scoring process.

## Invitation and consent

> We’re testing TraceHandoff, a tool that checks whether meeting notes support each action item. Would your student team try a 20-minute session? You’ll do one short handoff using your usual method and one using TraceHandoff. We’ll record the time, how many commitments were missed or assigned incorrectly, and your voluntary usability feedback. Participation is optional. We’ll use synthetic notes, record no audio or video, and report only aggregate results unless you separately opt in to an anonymous quote.

Before starting, confirm that each participant agrees to the exercise and the aggregate reporting. Assign aliases such as T01, ask separately about quoting any feedback, and provide a private way to withdraw before aggregation. Keep raw notes and participant responses private, then delete them within 14 days or sooner if requested. Do not collect credentials, real customer information or private repository data. GitHub execution stays disabled for this pilot.

## Session

1. Give both methods the same prompt. “List each genuine commitment with its owner, due date, and supporting line.” Let each participant use their ordinary tools for the baseline. Give a 60-second orientation before the TraceHandoff condition, outside timed work.
2. Alternate assignment. T01 uses the usual method with Set A first, then TraceHandoff with Set B. T02 starts with TraceHandoff on Set A, then uses the usual method with Set B. Repeat the pattern for later teams.
3. Start timing when the notes are revealed. Stop when the final handoff is saved or at six minutes. Record the six-minute cutoff as incomplete where applicable. Compare the handoff against the pre-agreed reference. Count missed commitments, incorrect or missing owners, incorrect or missing deadlines, and unsupported additions separately.
4. Ask both methods' users “How easy was it to produce a handoff you would send?” on a 1–5 scale. Ask “Where did you hesitate?” and “What would you change first?” Record an anonymous quote only with separate consent.

### Set A

> Priya will send the accessibility checklist by Friday. If sponsorship comes through, Ravi will rent a second microphone by Wednesday. Mina will book the electronics lab by Thursday. Alex suggested moving the event, but no date was agreed. Omar will publish the test schedule by Tuesday. Who has the spare batteries?

Reference commitments are Priya/Friday, Mina/Thursday and Omar/Tuesday. The conditional rental, suggestion and open question are excluded.

### Set B

> Leo will send the release notes by Friday. Nadia will update the inventory by Wednesday. If the venue confirms, Isha will order signage by Thursday. The team discussed changing the sign-in form without making a decision. Arjun will check the camera batteries by Tuesday. Who is opening the venue?

Reference commitments are Leo/Friday, Nadia/Wednesday and Arjun/Tuesday. The conditional order, discussion and open question are excluded.

## Blank capture sheet

| Team alias | Notes | Method | Seconds | Complete? | Missed | Wrong/missing owner | Wrong/missing deadline | Unsupported | Ease 1–5 |
| --- | --- | --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| | | | | | | | | | |

Compute paired time saved as usual-method seconds minus TraceHandoff seconds. Report median paired time saved, the raw counts from both methods, number of teams and cutoffs. Summarize themes from consented responses. Small samples and different meeting excerpts limit inference. The capture sheet is blank until real sessions take place.

Run the two cases once as a facilitator before inviting a team. Record the method actually used, including whether TraceHandoff showed model-assisted or local fallback results. Keep fallback participants in the paired analysis and summarize the fallback count separately. A session which ends before the handoff is saved stays incomplete.
