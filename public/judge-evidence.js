export const judgeSteps = [
  {
    "label": "Check conditional task",
    "title": "Conditional task blocked",
    "quote": "If the coordinator agrees, Maya will ship the kit by Friday.",
    "summary": "Both simulated challenger calls returned the exact conditional excerpt. The API held the action.",
    "policy": [
      {
        "passed": false,
        "explanation": "Verified conditional evidence vetoed execution.",
        "evidence": {
          "quote": "If the coordinator agrees, Maya will ship the kit by Friday.",
          "start": 0,
          "end": 60,
          "relation": "conditions"
        }
      }
    ]
  },
  {
    "label": "Approve a natural-language commitment",
    "title": "Explicit commitment approved",
    "quote": "Élodie: I’ll update the registration form by Monday.",
    "summary": "The named operator verified the exact source fields. Both scripted checks returned no objection.",
    "policy": [
      {
        "id": "source-integrity",
        "passed": true,
        "explanation": "The source and chosen evidence span must match."
      },
      {
        "id": "grounded-fields",
        "passed": true,
        "explanation": "Task, confirmed owner and parsed deadline require exact source evidence."
      },
      {
        "id": "challenge",
        "passed": true,
        "explanation": "Both framed challenges must succeed with no counter-evidence."
      },
      {
        "id": "related-mentions",
        "passed": true,
        "explanation": "The operator must acknowledge every related mention."
      },
      {
        "id": "later-context",
        "passed": true,
        "explanation": "The operator must acknowledge the complete later source block."
      },
      {
        "id": "holds",
        "passed": true,
        "explanation": "Unresolved holds block execution."
      },
      {
        "id": "current-commitment",
        "passed": true,
        "explanation": "Only the current approved commitment version can execute."
      },
      {
        "id": "human-authorization",
        "passed": true,
        "explanation": "A named operator must confirm this action."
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
        "explanation": "An existing or unknown execution claim blocks a GitHub write."
      }
    ]
  },
  {
    "label": "Read the later cancellation",
    "title": "Later cancellation blocked the earlier approval",
    "quote": "The registration form task was cancelled.",
    "summary": "The status request withdrew the pending approval. Retrying the older approval returned HTTP 409.",
    "policy": [
      {
        "id": "source-integrity",
        "passed": true,
        "explanation": "The source and chosen evidence span must match."
      },
      {
        "id": "grounded-fields",
        "passed": true,
        "explanation": "Task, confirmed owner and parsed deadline require exact source evidence."
      },
      {
        "id": "challenge",
        "passed": true,
        "explanation": "Both framed challenges must succeed with no counter-evidence."
      },
      {
        "id": "related-mentions",
        "passed": true,
        "explanation": "The operator must acknowledge every related mention."
      },
      {
        "id": "later-context",
        "passed": true,
        "explanation": "The operator must acknowledge the complete later source block."
      },
      {
        "id": "holds",
        "passed": false,
        "explanation": "Unresolved holds block execution."
      },
      {
        "id": "current-commitment",
        "passed": false,
        "explanation": "Only the current approved commitment version can execute."
      },
      {
        "id": "human-authorization",
        "passed": true,
        "explanation": "A named operator must confirm this action."
      },
      {
        "id": "approval-state",
        "passed": false,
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
        "explanation": "An existing or unknown execution claim blocks a GitHub write."
      }
    ]
  },
  {
    "label": "Find the same work in a second meeting",
    "title": "Possible match needs confirmation",
    "quote": "Ravi will send the accessibility checklist by Monday.",
    "summary": "The operator acknowledged the shared-drive mention and reviewed the earlier excerpt: Priya will send the accessibility checklist by Friday."
  },
  {
    "label": "Confirm match and try the old approval",
    "title": "Superseded approval blocked",
    "quote": "Ravi will send the accessibility checklist by Monday.",
    "summary": "Version 2 kept the original identity. TraceGuard refused the version 1 approval.",
    "policy": [
      {
        "id": "source-integrity",
        "passed": true,
        "explanation": "The source and chosen evidence span must match."
      },
      {
        "id": "grounded-fields",
        "passed": true,
        "explanation": "Task, confirmed owner and parsed deadline require exact source evidence."
      },
      {
        "id": "challenge",
        "passed": true,
        "explanation": "Both framed challenges must succeed with no counter-evidence."
      },
      {
        "id": "related-mentions",
        "passed": true,
        "explanation": "The operator must acknowledge every related mention."
      },
      {
        "id": "later-context",
        "passed": true,
        "explanation": "The operator must acknowledge the complete later source block."
      },
      {
        "id": "holds",
        "passed": true,
        "explanation": "Unresolved holds block execution."
      },
      {
        "id": "current-commitment",
        "passed": false,
        "explanation": "Only the current approved commitment version can execute."
      },
      {
        "id": "human-authorization",
        "passed": true,
        "explanation": "A named operator must confirm this action."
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
        "explanation": "An existing or unknown execution claim blocks a GitHub write."
      }
    ]
  },
  {
    "label": "Execute the new version and replay",
    "title": "The same receipt came back",
    "quote": "Ravi will send the accessibility checklist by Monday.",
    "summary": "The simulation produced one mock issue and a replay returned the same receipt.",
    "policy": [
      {
        "id": "source-integrity",
        "passed": true,
        "explanation": "The source and chosen evidence span must match."
      },
      {
        "id": "grounded-fields",
        "passed": true,
        "explanation": "Task, confirmed owner and parsed deadline require exact source evidence."
      },
      {
        "id": "challenge",
        "passed": true,
        "explanation": "Both framed challenges must succeed with no counter-evidence."
      },
      {
        "id": "related-mentions",
        "passed": true,
        "explanation": "The operator must acknowledge every related mention."
      },
      {
        "id": "later-context",
        "passed": true,
        "explanation": "The operator must acknowledge the complete later source block."
      },
      {
        "id": "holds",
        "passed": true,
        "explanation": "Unresolved holds block execution."
      },
      {
        "id": "current-commitment",
        "passed": true,
        "explanation": "Only the current approved commitment version can execute."
      },
      {
        "id": "human-authorization",
        "passed": true,
        "explanation": "A named operator must confirm this action."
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
        "explanation": "An existing or unknown execution claim blocks a GitHub write."
      }
    ],
    "receipt": "example/simulation #1 · commitment version 2"
  }
];
