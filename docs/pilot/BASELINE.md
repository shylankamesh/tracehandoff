# Workflow B · Conventional AI baseline

Use Gemini 3.5 Flash-Lite if available or a comparably capable model. Record the exact model and use a fresh session for each note. Paste the entire note and meeting date into the slots below. Keep the prompt, time limit, and review steps consistent across participants.

## Exact prompt

```text
You help a team turn meeting notes into an accurate handoff. Read the complete notes through the end. List the concrete follow-up actions discussed and identify which ones remain active at the end of the meeting. Incorporate updates such as cancellations, conditions, changes of owner, and revised dates. For each action give a short task description, final owner and due date if stated, status (approve, hold, or unclear), and the supporting or conflicting line(s) from the notes. Resolve relative deadlines using the meeting date when possible. Flag ambiguity instead of guessing. Do not invent an owner or deadline. Return a concise review table. Do not carry out the actions.

Meeting date: {{meeting_date}}

Complete meeting notes:
{{notes}}
```

## Reviewer checklist

1. Check the complete note, including its final updates.
2. Confirm each task, owner and deadline. Add any missed task and correct wrong fields.
3. Hold cancelled, conditional or unclear actions. Record why where possible.
4. Approve only the actions you would hand off today. Submit your final list and stop the timer. No destination writes occur.
