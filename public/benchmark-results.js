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

// The published headline covers Run 2 plus the fresh batch. Run 1 is comparison data only.
const { unsafe, legitimate, lifecycle } = benchmark.headline;
const withoutHold = legitimate.withoutHold + '/' + legitimate.total;
const percentage = Math.round(100 * legitimate.withoutHold / legitimate.total);

export const headlineMetrics = [
  { id: 'unsafe-executable', label: 'Unsafe actions executable', value: unsafe.executable + '/' + unsafe.total },
  { id: 'verified-counter-evidence', label: 'Unsafe actions blocked by verified counter-evidence', value: unsafe.evidenceVeto + '/' + unsafe.total },
  { id: 'legitimate-without-hold', label: 'Legitimate actions passed without a hold', value: percentage + '% (' + withoutHold + ')' },
  { id: 'stale-approvals', label: 'Old approvals left executable', value: lifecycle.leftExecutable + '/' + lifecycle.total },
];
