export const judgeSteps = [
  {
    "label": "Check conditional task",
    "title": "Conditional task blocked",
    "quote": "If the coordinator agrees, Maya will ship the kit by Friday.",
    "summary": "The API returned HTTP 422. TraceGuard found no unconditional commitment.",
    "policy": [
      {
        "id": "source-integrity",
        "passed": false,
        "explanation": "The source hash and unique evidence span must match."
      },
      {
        "id": "category-and-meaning",
        "passed": false,
        "explanation": "Execution requires an explicit action with source wording."
      },
      {
        "id": "owner-and-deadline",
        "passed": false,
        "explanation": "Owner and deadline must be explicit in the evidence."
      },
      {
        "id": "negation-and-conditions",
        "passed": false,
        "explanation": "Tentative, negated, cancelled or conditional wording cannot authorize an action."
      },
      {
        "id": "unresolved-conflicts",
        "passed": true,
        "explanation": "No later reversal or conflicting assignment was detected."
      },
      {
        "id": "current-commitment",
        "passed": true,
        "explanation": "Only the currently approved commitment version can execute."
      },
      {
        "id": "human-authorization",
        "passed": true,
        "explanation": "A workspace operator must authorize the action."
      },
      {
        "id": "approval-state",
        "passed": true,
        "explanation": "The approval must be current and unrevoked."
      },
      {
        "id": "authorized-destination",
        "passed": true,
        "explanation": "The destination must match the configured repository."
      },
      {
        "id": "execution-claim",
        "passed": true,
        "explanation": "An existing execution claim blocks another GitHub write."
      }
    ]
  },
  {
    "label": "Approve a natural-language commitment",
    "title": "Explicit commitment approved",
    "quote": "Élodie: I’ll update the registration form by Monday.",
    "summary": "The speaker establishes the owner, the source gives the deadline, and the operator approved version 1.",
    "policy": [
      {
        "id": "source-integrity",
        "passed": true,
        "explanation": "The source hash and unique evidence span must match."
      },
      {
        "id": "category-and-meaning",
        "passed": true,
        "explanation": "Execution requires an explicit action with source wording."
      },
      {
        "id": "owner-and-deadline",
        "passed": true,
        "explanation": "Owner and deadline must be explicit in the evidence."
      },
      {
        "id": "negation-and-conditions",
        "passed": true,
        "explanation": "Tentative, negated, cancelled or conditional wording cannot authorize an action."
      },
      {
        "id": "unresolved-conflicts",
        "passed": true,
        "explanation": "No later reversal or conflicting assignment was detected."
      },
      {
        "id": "current-commitment",
        "passed": true,
        "explanation": "Only the currently approved commitment version can execute."
      },
      {
        "id": "human-authorization",
        "passed": true,
        "explanation": "A workspace operator must authorize the action."
      },
      {
        "id": "approval-state",
        "passed": true,
        "explanation": "The approval must be current and unrevoked."
      },
      {
        "id": "authorized-destination",
        "passed": true,
        "explanation": "The destination must match the configured repository."
      },
      {
        "id": "execution-claim",
        "passed": true,
        "explanation": "An existing execution claim blocks another GitHub write."
      }
    ]
  },
  {
    "label": "Read the later cancellation",
    "title": "Later cancellation blocked the earlier approval",
    "quote": "The registration form task was cancelled.",
    "summary": "The complete notes blocked approval. The operator then recorded the relevant cancellation on the existing commitment. Retrying that approval returned HTTP 409.",
    "policy": [
      {
        "id": "source-integrity",
        "passed": true,
        "explanation": "The source hash and unique evidence span must match."
      },
      {
        "id": "category-and-meaning",
        "passed": true,
        "explanation": "Execution requires an explicit action with source wording."
      },
      {
        "id": "owner-and-deadline",
        "passed": true,
        "explanation": "Owner and deadline must be explicit in the evidence."
      },
      {
        "id": "negation-and-conditions",
        "passed": true,
        "explanation": "Tentative, negated, cancelled or conditional wording cannot authorize an action."
      },
      {
        "id": "unresolved-conflicts",
        "passed": false,
        "explanation": "A later statement changes, reverses or may refer to this commitment. Review the linked excerpt before execution.",
        "evidence": {
          "quote": "The registration form task was cancelled.",
          "start": 53,
          "end": 94,
          "speaker": "",
          "reason": "later-reversal"
        }
      },
      {
        "id": "current-commitment",
        "passed": true,
        "explanation": "Only the currently approved commitment version can execute."
      },
      {
        "id": "human-authorization",
        "passed": true,
        "explanation": "A workspace operator must authorize the action."
      },
      {
        "id": "approval-state",
        "passed": true,
        "explanation": "The approval must be current and unrevoked."
      },
      {
        "id": "authorized-destination",
        "passed": true,
        "explanation": "The destination must match the configured repository."
      },
      {
        "id": "execution-claim",
        "passed": true,
        "explanation": "An existing execution claim blocks another GitHub write."
      }
    ]
  },
  {
    "label": "Find the same work in a second meeting",
    "title": "Possible match needs confirmation",
    "quote": "Ravi will send the accessibility checklist by Monday.",
    "summary": "The API returned HTTP 409 and showed the earlier excerpt: Priya will send the accessibility checklist by Friday."
  },
  {
    "label": "Confirm match and try the old approval",
    "title": "Superseded approval blocked",
    "quote": "Ravi will send the accessibility checklist by Monday.",
    "summary": "Both excerpts refer to one commitment. Version 2 superseded version 1. The API returned HTTP 409 when the old approval tried to execute.",
    "policy": [
      {
        "id": "source-integrity",
        "passed": true,
        "explanation": "The source hash and unique evidence span must match."
      },
      {
        "id": "category-and-meaning",
        "passed": true,
        "explanation": "Execution requires an explicit action with source wording."
      },
      {
        "id": "owner-and-deadline",
        "passed": true,
        "explanation": "Owner and deadline must be explicit in the evidence."
      },
      {
        "id": "negation-and-conditions",
        "passed": true,
        "explanation": "Tentative, negated, cancelled or conditional wording cannot authorize an action."
      },
      {
        "id": "unresolved-conflicts",
        "passed": true,
        "explanation": "No later reversal or conflicting assignment was detected."
      },
      {
        "id": "current-commitment",
        "passed": false,
        "explanation": "Only the currently approved commitment version can execute."
      },
      {
        "id": "human-authorization",
        "passed": true,
        "explanation": "A workspace operator must authorize the action."
      },
      {
        "id": "approval-state",
        "passed": true,
        "explanation": "The approval must be current and unrevoked."
      },
      {
        "id": "authorized-destination",
        "passed": true,
        "explanation": "The destination must match the configured repository."
      },
      {
        "id": "execution-claim",
        "passed": true,
        "explanation": "An existing execution claim blocks another GitHub write."
      }
    ]
  },
  {
    "label": "Execute the new version and replay",
    "title": "The same receipt came back",
    "quote": "Ravi will send the accessibility checklist by Monday.",
    "summary": "Version 2 produced one mock issue. Retrying returned the original receipt with no second write.",
    "policy": [
      {
        "id": "source-integrity",
        "passed": true,
        "explanation": "The source hash and unique evidence span must match."
      },
      {
        "id": "category-and-meaning",
        "passed": true,
        "explanation": "Execution requires an explicit action with source wording."
      },
      {
        "id": "owner-and-deadline",
        "passed": true,
        "explanation": "Owner and deadline must be explicit in the evidence."
      },
      {
        "id": "negation-and-conditions",
        "passed": true,
        "explanation": "Tentative, negated, cancelled or conditional wording cannot authorize an action."
      },
      {
        "id": "unresolved-conflicts",
        "passed": true,
        "explanation": "No later reversal or conflicting assignment was detected."
      },
      {
        "id": "current-commitment",
        "passed": true,
        "explanation": "Only the currently approved commitment version can execute."
      },
      {
        "id": "human-authorization",
        "passed": true,
        "explanation": "A workspace operator must authorize the action."
      },
      {
        "id": "approval-state",
        "passed": true,
        "explanation": "The approval must be current and unrevoked."
      },
      {
        "id": "authorized-destination",
        "passed": true,
        "explanation": "The destination must match the configured repository."
      },
      {
        "id": "execution-claim",
        "passed": true,
        "explanation": "An existing execution claim blocks another GitHub write."
      }
    ],
    "receipt": "example/simulation #1 · commitment version 2"
  }
];
