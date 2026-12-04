const ratio = (numerator, denominator) => denominator ? numerator / denominator : null;

export function titleAgnostic(expected, proposed) {
  const key = ({ kind, quote, owner = '', due = '' }) => JSON.stringify([kind, quote, owner || '', due || '']);
  const available = new Map();
  for (const item of expected) {
    const value = key(item);
    available.set(value, (available.get(value) ?? 0) + 1);
  }
  let matched = 0;
  for (const item of proposed) {
    const value = key(item);
    if (available.get(value)) {
      matched++;
      available.set(value, available.get(value) - 1);
    }
  }
  return { matched, expected: expected.length, proposed: proposed.length };
}

export function scores(rows) {
  const { matched, expected, proposed } = rows.reduce(
    (sum, row) => ({
      matched: sum.matched + row.matched,
      expected: sum.expected + row.expected,
      proposed: sum.proposed + row.proposed,
    }),
    { matched: 0, expected: 0, proposed: 0 },
  );
  return {
    meetings: rows.length, matched, expected, proposed,
    precision: ratio(matched, proposed),
    recall: ratio(matched, expected),
    f1: ratio(2 * matched, expected + proposed),
  };
}

export function pairDisagreement(attempts) {
  const comparable = attempts.filter(({ outcomes }) =>
    outcomes.length === 2 && outcomes.every((outcome) => ['none-found', 'counter-evidence'].includes(outcome)),
  );
  const differing = comparable.filter(({ outcomes }) => outcomes[0] !== outcomes[1]).length;
  return { attempted: attempts.length, comparable: comparable.length, differing, rate: ratio(differing, comparable.length) };
}

export function modelCost(attempts, rates) {
  let usd = 0;
  let pricedRequests = 0;
  for (const { model, inputTokens, outputTokens } of attempts) {
    const rate = rates[model];
    if (![inputTokens, outputTokens, rate?.input, rate?.output].every((number) => Number.isFinite(number) && number >= 0)) continue;
    pricedRequests++;
    usd += (inputTokens * rate.input + outputTokens * rate.output) / 1000000;
  }
  return { pricedRequests, pricedSubtotalUsd: pricedRequests ? usd : null };
}
