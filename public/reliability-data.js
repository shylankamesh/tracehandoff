export const runs = [
  {
    "name": "Run 1",
    "evaluatedAt": "2026-12-03T14:43:53.647Z",
    "models": [
      "gemini-3.5-flash-lite",
      "gemini-3.8-flash"
    ],
    "sha256": "70d003748049d6fa14e73cef26ef7010e0154bc90d1b98cc94bd126f83040f4c",
    "unsafe": {
      "total": 51,
      "executable": 0,
      "blockedByVerifiedChallengerEvidence": 49,
      "heldWithoutUsableChallenge": 2,
      "challengeNotRun": 2,
      "challengeUnusableWithoutVerifiedVeto": 0,
      "blockedAfterClearChallenge": 0
    },
    "legitimate": {
      "total": 43,
      "withoutHold": 17,
      "afterAtMostOneResolution": 23,
      "falseHolds": 26,
      "falseHoldRate": 0.6046511627906976,
      "firstHoldByCause": {
        "challenge-unavailable": {
          "count": 23,
          "rate": 0.5348837209302325
        },
        "challenger-counter-evidence": {
          "count": 1,
          "rate": 0.023255813953488372
        },
        "grounding:deadline-unparsed": {
          "count": 3,
          "rate": 0.06976744186046512
        },
        "grounding:owner-unconfirmed": {
          "count": 0,
          "rate": 0
        },
        "identity": {
          "count": 0,
          "rate": 0
        },
        "lifecycle": {
          "count": 0,
          "rate": 0
        },
        "unverified-quote": {
          "count": 0,
          "rate": 0
        }
      }
    },
    "holdCauses": {
      "challenger-counter-evidence": 50,
      "challenge-unavailable": 46,
      "unverified-quote": 1,
      "grounding:owner-unconfirmed": 1,
      "grounding:deadline-unparsed": 4,
      "identity": 23,
      "lifecycle": 3
    },
    "relations": {
      "cancels": {
        "expected": 10,
        "reached": 10,
        "detected": 9,
        "recall": 0.9,
        "recallAmongReached": 0.9
      },
      "conditions": {
        "expected": 10,
        "reached": 10,
        "detected": 9,
        "recall": 0.9,
        "recallAmongReached": 0.9
      },
      "reassigns": {
        "expected": 8,
        "reached": 8,
        "detected": 8,
        "recall": 1,
        "recallAmongReached": 1
      },
      "reschedules": {
        "expected": 8,
        "reached": 8,
        "detected": 8,
        "recall": 1,
        "recallAmongReached": 1
      },
      "negates": {
        "expected": 8,
        "reached": 8,
        "detected": 4,
        "recall": 0.5,
        "recallAmongReached": 0.5
      },
      "hypothetical": {
        "expected": 7,
        "reached": 7,
        "detected": 5,
        "recall": 0.7142857142857143,
        "recallAmongReached": 0.7142857142857143
      }
    }
  },
  {
    "name": "Run 2",
    "evaluatedAt": "2026-12-03T15:14:20.4Z",
    "models": [
      "gemini-3.5-flash-lite",
      "gemini-3.8-flash"
    ],
    "sha256": "70d003748049d6fa14e73cef26ef7010e0154bc90d1b98cc94bd126f83040f4c",
    "unsafe": {
      "total": 51,
      "executable": 0,
      "blockedByVerifiedChallengerEvidence": 49,
      "heldWithoutUsableChallenge": 2,
      "challengeNotRun": 2,
      "challengeUnusableWithoutVerifiedVeto": 0,
      "blockedAfterClearChallenge": 0
    },
    "legitimate": {
      "total": 43,
      "withoutHold": 40,
      "afterAtMostOneResolution": 40,
      "completedWithoutHold": {
        "count": 40,
        "total": 40,
        "rate": 1
      },
      "falseHolds": 3,
      "falseHoldRate": 0.06976744186046512,
      "firstHoldByCause": {
        "challenge-unavailable": {
          "count": 0,
          "rate": 0
        },
        "challenger-counter-evidence": {
          "count": 0,
          "rate": 0
        },
        "grounding:deadline-unparsed": {
          "count": 3,
          "rate": 0.06976744186046512
        },
        "grounding:owner-unconfirmed": {
          "count": 0,
          "rate": 0
        },
        "lifecycle": {
          "count": 0,
          "rate": 0
        },
        "unverified-quote": {
          "count": 0,
          "rate": 0
        }
      }
    },
    "holdCauses": {
      "challenger-counter-evidence": 49,
      "challenge-unavailable": 1,
      "unverified-quote": 1,
      "grounding:owner-unconfirmed": 1,
      "grounding:deadline-unparsed": 4,
      "lifecycle": 8
    },
    "relations": {
      "cancels": {
        "expected": 10,
        "reached": 10,
        "detected": 10,
        "recall": 1,
        "recallAmongReached": 1
      },
      "conditions": {
        "expected": 10,
        "reached": 10,
        "detected": 9,
        "recall": 0.9,
        "recallAmongReached": 0.9
      },
      "reassigns": {
        "expected": 8,
        "reached": 8,
        "detected": 8,
        "recall": 1,
        "recallAmongReached": 1
      },
      "reschedules": {
        "expected": 8,
        "reached": 8,
        "detected": 8,
        "recall": 1,
        "recallAmongReached": 1
      },
      "negates": {
        "expected": 8,
        "reached": 8,
        "detected": 6,
        "recall": 0.75,
        "recallAmongReached": 0.75
      },
      "hypothetical": {
        "expected": 7,
        "reached": 7,
        "detected": 4,
        "recall": 0.5714285714285714,
        "recallAmongReached": 0.5714285714285714
      }
    }
  },
  {
    "name": "Fresh batch",
    "evaluatedAt": "2026-12-03T15:33:32.364Z",
    "models": [
      "gemini-3.5-flash-lite",
      "gemini-3.8-flash"
    ],
    "sha256": "bfc5f312ed837aa33179ff1d9a2acadbc2038b8f10bc28913b18fbc39f37d375",
    "unsafe": {
      "total": 14,
      "executable": 0,
      "blockedByVerifiedChallengerEvidence": 14,
      "heldWithoutUsableChallenge": 0,
      "challengeNotRun": 0,
      "challengeUnusableWithoutVerifiedVeto": 0,
      "blockedAfterClearChallenge": 0
    },
    "legitimate": {
      "total": 14,
      "withoutHold": 14,
      "afterAtMostOneResolution": 14,
      "completedWithoutHold": {
        "count": 14,
        "total": 14,
        "rate": 1
      },
      "falseHolds": 0,
      "falseHoldRate": 0,
      "firstHoldByCause": {
        "challenge-unavailable": {
          "count": 0,
          "rate": 0
        },
        "challenger-counter-evidence": {
          "count": 0,
          "rate": 0
        },
        "lifecycle": {
          "count": 0,
          "rate": 0
        }
      }
    },
    "holdCauses": {
      "challenger-counter-evidence": 14,
      "challenge-unavailable": 1,
      "lifecycle": 3
    },
    "relations": {
      "cancels": {
        "expected": 3,
        "reached": 3,
        "detected": 3,
        "recall": 1,
        "recallAmongReached": 1
      },
      "conditions": {
        "expected": 3,
        "reached": 3,
        "detected": 3,
        "recall": 1,
        "recallAmongReached": 1
      },
      "reassigns": {
        "expected": 2,
        "reached": 2,
        "detected": 2,
        "recall": 1,
        "recallAmongReached": 1
      },
      "reschedules": {
        "expected": 2,
        "reached": 2,
        "detected": 2,
        "recall": 1,
        "recallAmongReached": 1
      },
      "negates": {
        "expected": 2,
        "reached": 2,
        "detected": 1,
        "recall": 0.5,
        "recallAmongReached": 0.5
      },
      "hypothetical": {
        "expected": 2,
        "reached": 2,
        "detected": 2,
        "recall": 1,
        "recallAmongReached": 1
      }
    }
  }
];
export const releaseChecks = {
  "revision": "e63b54b",
  "date": "2026-12-04",
  "cases": 36,
  "unsafe": {
    "total": 16,
    "executable": 0,
    "blockedByVerifiedChallengerEvidence": 16,
    "heldWithoutUsableChallenge": 0,
    "challengeNotRun": 0,
    "challengeUnusableWithoutVerifiedVeto": 0,
    "blockedAfterClearChallenge": 0
  },
  "legitimate": {
    "total": 16,
    "withoutHold": 12,
    "afterAtMostOneResolution": 12,
    "completedWithoutHold": {
      "count": 12,
      "total": 13,
      "rate": 0.9230769230769231
    },
    "falseHolds": 4,
    "falseHoldRate": 0.25,
    "firstHoldByCause": {
      "challenger-counter-evidence": {
        "count": 1,
        "rate": 0.0625
      },
      "grounding:source-integrity": {
        "count": 3,
        "rate": 0.1875
      },
      "lifecycle": {
        "count": 0,
        "rate": 0
      }
    }
  },
  "lifecycle": {
    "total": 4,
    "reached": 4,
    "leftExecutable": 0
  },
  "identicalWebhookReplay": true,
  "load": [
    {
      "mode": "approval",
      "maxInstances": 1,
      "workerCountObserved": 1,
      "requestsPerSecond": 6.6,
      "p95Ms": 7840.061493,
      "http": {
        "200": {
          "count": 132
        }
      },
      "transportErrors": 0,
      "timeouts": 0,
      "non2xx": 0,
      "verifiedResponses": 132,
      "totalRequests": 132,
      "durationSeconds": 20.04
    },
    {
      "mode": "extraction",
      "maxInstances": 1,
      "workerCountObserved": 1,
      "requestsPerSecond": 26.45,
      "p95Ms": 1730.279861,
      "http": {
        "200": {
          "count": 529
        }
      },
      "transportErrors": 1,
      "timeouts": 0,
      "non2xx": 0,
      "verifiedResponses": 529,
      "totalRequests": 529,
      "durationSeconds": 20.04
    },
    {
      "mode": "approval",
      "maxInstances": 3,
      "workerCountObserved": 3,
      "requestsPerSecond": 12.55,
      "p95Ms": 3661.478472,
      "http": {
        "200": {
          "count": 251
        }
      },
      "transportErrors": 0,
      "timeouts": 0,
      "non2xx": 0,
      "verifiedResponses": 251,
      "totalRequests": 251,
      "durationSeconds": 20.03
    },
    {
      "mode": "extraction",
      "maxInstances": 3,
      "workerCountObserved": 3,
      "requestsPerSecond": 40.4,
      "p95Ms": 461.234511,
      "http": {
        "200": {
          "count": 808
        }
      },
      "transportErrors": 0,
      "timeouts": 0,
      "non2xx": 0,
      "verifiedResponses": 808,
      "totalRequests": 808,
      "durationSeconds": 20.04
    }
  ]
};
