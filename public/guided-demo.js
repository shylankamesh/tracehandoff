export const guidedDemo = {
  "notes": "If legal approves, Maya will ship on Friday.\nPriya will prepare the budget report by Friday.\nWho will check the figures?",
  "report": {
    "items": [
      {
        "kind": "action",
        "title": "Priya will prepare the budget report by Friday.",
        "quote": "Priya will prepare the budget report by Friday.",
        "start": 45,
        "end": 92,
        "owner": "Priya",
        "due": "Friday",
        "taskSpan": "",
        "ownerSpan": "Priya",
        "dueSpan": "Friday",
        "verification": {
          "source": "exact",
          "interpretation": "requires review",
          "fields": {
            "owner": {
              "status": "supported",
              "quote": "Priya",
              "start": 45,
              "end": 50
            },
            "deadline": {
              "status": "supported",
              "quote": "Friday",
              "start": 85,
              "end": 91
            }
          },
          "certainty": "explicit wording",
          "currentValidity": "requires a full-source policy check",
          "executionEligibility": "requires server authorization",
          "category": "supported",
          "claim": {
            "status": "source wording",
            "replaced": true
          }
        },
        "origin": "Model proposal"
      },
      {
        "kind": "question",
        "title": "Who will check the figures?",
        "quote": "Who will check the figures?",
        "start": 93,
        "end": 120,
        "owner": "",
        "due": "",
        "verification": {
          "source": "exact",
          "interpretation": "requires review",
          "fields": {},
          "certainty": "explicit wording",
          "currentValidity": "requires a full-source policy check",
          "executionEligibility": "requires server authorization",
          "category": "supported",
          "claim": {
            "status": "source wording"
          }
        },
        "origin": "Rule cross-check"
      }
    ],
    "rejected": [
      {
        "kind": "action",
        "title": "Ship on Friday",
        "quote": "If legal approves, Maya will ship on Friday.",
        "owner": "Maya",
        "due": "Friday",
        "reason": "tentative",
        "reasonText": "The surrounding notes describe a tentative or conditional commitment.",
        "start": 0,
        "end": 44,
        "modelQuote": "Maya will ship on Friday."
      },
      {
        "kind": "decision",
        "title": "Check the figures",
        "quote": "Who will check the figures?",
        "owner": "",
        "due": "",
        "reason": "category-conflict",
        "reasonText": "The wording supports a different category.",
        "start": 93,
        "end": 120,
        "expectedKind": "question"
      }
    ],
    "trace": [
      {
        "step": "Propose",
        "detail": "Scripted demo model proposed 3 items."
      },
      {
        "step": "Verify",
        "detail": "Checked 3 quotes for exact wording and surrounding context. 1 passed, 2 rejected."
      },
      {
        "step": "Cross-check",
        "detail": "Rule engine found 1 explicit item the model missed."
      },
      {
        "step": "TraceGuard",
        "detail": "Execution blocked. The example still needs a version-bound operator approval. No GitHub request was made."
      }
    ],
    "mode": "agent",
    "model": "Scripted demo model",
    "status": "Guided demo · Scripted proposals checked by the real verifier. Approve Priya’s task and preview the handoff."
  }
};
