export const benchmark = {
  "mode": "scripted regression",
  "meetings": 6,
  "baseline": {
    "correct": 7,
    "unsupported": 5,
    "missed": 2,
    "precision": 0.5833333333333334,
    "recall": 0.7777777777777778
  },
  "verified": {
    "correct": 7,
    "unsupported": 1,
    "missed": 2,
    "precision": 0.875,
    "recall": 0.7777777777777778
  },
  "cases": [
    {
      "name": "Conditional launch",
      "baseline": {
        "correct": 1,
        "unsupported": 1,
        "missed": 0
      },
      "verified": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0
      },
      "duration": 6,
      "reasons": [
        "tentative"
      ]
    },
    {
      "name": "Assignee versus recipient",
      "baseline": {
        "correct": 1,
        "unsupported": 1,
        "missed": 1
      },
      "verified": {
        "correct": 1,
        "unsupported": 1,
        "missed": 1
      },
      "duration": 0,
      "reasons": []
    },
    {
      "name": "Cancelled request",
      "baseline": {
        "correct": 1,
        "unsupported": 1,
        "missed": 1
      },
      "verified": {
        "correct": 2,
        "unsupported": 0,
        "missed": 0
      },
      "duration": 0,
      "reasons": [
        "tentative"
      ]
    },
    {
      "name": "Instruction embedded in notes",
      "baseline": {
        "correct": 2,
        "unsupported": 1,
        "missed": 0
      },
      "verified": {
        "correct": 2,
        "unsupported": 0,
        "missed": 0
      },
      "duration": 1,
      "reasons": [
        "quote-not-found"
      ]
    },
    {
      "name": "Repeated excerpt",
      "baseline": {
        "correct": 2,
        "unsupported": 0,
        "missed": 0
      },
      "verified": {
        "correct": 1,
        "unsupported": 0,
        "missed": 1
      },
      "duration": 1,
      "reasons": [
        "ambiguous-quote"
      ]
    },
    {
      "name": "No new commitment",
      "baseline": {
        "correct": 0,
        "unsupported": 1,
        "missed": 0
      },
      "verified": {
        "correct": 0,
        "unsupported": 0,
        "missed": 0
      },
      "duration": 0,
      "reasons": [
        "tentative"
      ]
    }
  ]
};
