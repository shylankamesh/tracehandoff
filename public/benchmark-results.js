export const benchmark = {
  "mode": "scripted regression",
  "meetings": 34,
  "baseline": {
    "correct": 38,
    "unsupported": 10,
    "missed": 7,
    "titleMismatches": 1,
    "precision": 0.7916666666666666,
    "recall": 0.8444444444444444,
    "f1": 0.8172043010752689
  },
  "verified": {
    "correct": 45,
    "unsupported": 1,
    "missed": 0,
    "titleMismatches": 0,
    "precision": 0.9782608695652174,
    "recall": 1,
    "f1": 0.989010989010989
  },
  "medianMs": {
    "baseline": 0,
    "verified": 0
  },
  "execution": {
    "denied": 7,
    "total": 7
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
      "baselineMs": 1,
      "verifiedMs": 6,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 1,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
      "reasons": []
    },
    {
      "name": "Paraphrase control",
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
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
      "baselineMs": 0,
      "verifiedMs": 0,
      "reasons": []
    }
  ]
};
