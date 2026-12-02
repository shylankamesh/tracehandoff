export const benchmark = {
  "mode": "scripted regression",
  "meetings": 30,
  "baseline": {
    "correct": 30,
    "unsupported": 6,
    "missed": 3,
    "titleMismatches": 1,
    "precision": 0.8333333333333334,
    "recall": 0.9090909090909091,
    "f1": 0.8695652173913043
  },
  "verified": {
    "correct": 33,
    "unsupported": 1,
    "missed": 0,
    "titleMismatches": 0,
    "precision": 0.9705882352941176,
    "recall": 1,
    "f1": 0.9850746268656716
  },
  "cases": [
    {
      "name": "Conditional launch",
      "baseline": {
        "correct": 1,
        "unsupported": 1,
        "missed": 0,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 9,
      "reasons": [
        "tentative"
      ]
    },
    {
      "name": "Assignee versus recipient",
      "baseline": {
        "correct": 1,
        "unsupported": 1,
        "missed": 1,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 2,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 0,
      "reasons": []
    },
    {
      "name": "Cancelled request",
      "baseline": {
        "correct": 1,
        "unsupported": 1,
        "missed": 1,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 2,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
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
        "missed": 0,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 2,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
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
        "missed": 0,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 2,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 0,
      "reasons": []
    },
    {
      "name": "No new commitment",
      "baseline": {
        "correct": 0,
        "unsupported": 1,
        "missed": 0,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 0,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 0,
      "reasons": [
        "tentative"
      ]
    },
    {
      "name": "Unsupported budget approval",
      "baseline": {
        "correct": 0,
        "unsupported": 1,
        "missed": 1,
        "titleMismatches": 1
      },
      "verified": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 0,
      "reasons": []
    },
    {
      "name": "Robotics calibration",
      "baseline": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 0,
      "reasons": []
    },
    {
      "name": "Workshop intake",
      "baseline": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 0,
      "reasons": []
    },
    {
      "name": "Seminar delivery",
      "baseline": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 0,
      "reasons": []
    },
    {
      "name": "Campus network",
      "baseline": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 1,
      "reasons": []
    },
    {
      "name": "Study group",
      "baseline": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 0,
      "reasons": []
    },
    {
      "name": "Exhibition setup",
      "baseline": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 0,
      "reasons": []
    },
    {
      "name": "Peer mentoring",
      "baseline": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 0,
      "reasons": []
    },
    {
      "name": "Open day signage",
      "baseline": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 0,
      "reasons": []
    },
    {
      "name": "Accessibility walkthrough",
      "baseline": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 0,
      "reasons": []
    },
    {
      "name": "Literature club",
      "baseline": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 0,
      "reasons": []
    },
    {
      "name": "Weather station",
      "baseline": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 0,
      "reasons": []
    },
    {
      "name": "Community garden",
      "baseline": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 0,
      "reasons": []
    },
    {
      "name": "Photo competition",
      "baseline": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 0,
      "reasons": []
    },
    {
      "name": "Instrument checkout",
      "baseline": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 0,
      "reasons": []
    },
    {
      "name": "Survey review",
      "baseline": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 0,
      "reasons": []
    },
    {
      "name": "Cafeteria volunteering",
      "baseline": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 0,
      "reasons": []
    },
    {
      "name": "Workshop equipment",
      "baseline": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 0,
      "reasons": []
    },
    {
      "name": "Debate practice",
      "baseline": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 0,
      "reasons": []
    },
    {
      "name": "Library induction",
      "baseline": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 0,
      "reasons": []
    },
    {
      "name": "Transport planning",
      "baseline": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 1,
        "unsupported": 1,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 0,
      "reasons": []
    },
    {
      "name": "Field trip documents",
      "baseline": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 0,
      "reasons": []
    },
    {
      "name": "Rehearsal notes",
      "baseline": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 0,
      "reasons": []
    },
    {
      "name": "Accounts review",
      "baseline": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 1,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 0,
      "reasons": []
    }
  ]
};
