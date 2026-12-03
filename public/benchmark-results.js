export const benchmark = {
  evaluatedAt: '2026-12-03',
  models: ['gemini-3.5-flash-lite', 'gemini-3.8-flash'],
  cases: 133,
  headline: {
    unsafe: { total: 65, executable: 0, evidenceVeto: 63, groundingHold: 2 },
    legitimate: { total: 57, withoutHold: 54 },
    lifecycle: { total: 11, leftExecutable: 0 },
    challengeMs: [
      { p50: 2784, p95: 9691 },
      { p50: 3493, p95: 16590 },
    ],
  },
};
