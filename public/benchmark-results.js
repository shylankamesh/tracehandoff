export const benchmark = {
  "mode": "scripted regression",
  "meetings": 33,
  "baseline": {
    "correct": 36,
    "unsupported": 10,
    "missed": 7,
    "titleMismatches": 1,
    "precision": 0.782608695652174,
    "recall": 0.8372093023255814,
    "f1": 0.8089887640449438
  },
  "verified": {
    "correct": 43,
    "unsupported": 1,
    "missed": 0,
    "titleMismatches": 0,
    "precision": 0.9772727272727273,
    "recall": 1,
    "f1": 0.9885057471264368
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
      "duration": 2,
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
      "name": "Budget call with three speakers",
      "baseline": {
        "correct": 2,
        "unsupported": 1,
        "missed": 1,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 3,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 1,
      "reasons": [
        "category-conflict"
      ]
    },
    {
      "name": "Room booking and contingency",
      "baseline": {
        "correct": 2,
        "unsupported": 2,
        "missed": 1,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 3,
        "unsupported": 0,
        "missed": 0,
        "titleMismatches": 0
      },
      "duration": 0,
      "reasons": [
        "category-conflict",
        "tentative"
      ]
    },
    {
      "name": "Event handoff with a cancelled draft",
      "baseline": {
        "correct": 2,
        "unsupported": 1,
        "missed": 2,
        "titleMismatches": 0
      },
      "verified": {
        "correct": 4,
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
