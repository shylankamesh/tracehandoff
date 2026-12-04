// @ts-check
import { inspectEvidence, sourceHash } from './traceguard.mjs';

const policy = (id, passed, explanation) => ({ id, passed: Boolean(passed), explanation });

// Kept for reproducible comparisons against the previous candidate. The API uses traceGuard below.
export function historicalTraceGuard({
  notes,
  quote,
  action: storedAction,
  integrity,
  repository,
  destination,
  authorized,
  status,
  version,
  approvedVersion,
  approvalState,
  fresh,
  claimed = false,
}) {
  const { action, conflict } = inspectEvidence(notes, quote);
  const checks = [
    policy(
      'source-integrity',
      integrity === sourceHash(notes) &&
        action &&
        !action.verification.occurrence &&
        (!storedAction ||
          (storedAction.start === action.start &&
            storedAction.end === action.end &&
            storedAction.title === action.title &&
            storedAction.owner === action.owner &&
            storedAction.due === action.due)),
      'The source hash and unique evidence span must match.',
    ),
    policy(
      'category-and-meaning',
      action?.verification.category === 'supported',
      'Execution requires an explicit action with source wording.',
    ),
    policy(
      'owner-and-deadline',
      action?.verification.fields.owner?.status === 'supported' &&
        action?.verification.fields.deadline?.status === 'supported',
      'Owner and deadline must be explicit in the evidence.',
    ),
    policy(
      'negation-and-conditions',
      action && !/\b(?:not|never|no longer|should|would|could)\b/i.test(action.title),
      'Tentative, negated, cancelled or conditional wording cannot authorize an action.',
    ),
    {
      ...policy(
        'unresolved-conflicts',
        !conflict,
        conflict
          ? 'A later statement changes, reverses or may refer to this commitment. Review the linked excerpt before execution.'
          : 'No later reversal or conflicting assignment was detected.',
      ),
      ...(conflict ? { evidence: conflict } : {}),
    },
    policy(
      'current-commitment',
      status === 'approved' && version === approvedVersion,
      'Only the currently approved commitment version can execute.',
    ),
    policy('human-authorization', authorized, 'A workspace operator must authorize the action.'),
    policy(
      'approval-state',
      approvalState === 'approved' && fresh,
      'The approval must be current and unrevoked.',
    ),
    policy(
      'authorized-destination',
      Boolean(repository) && repository === destination,
      'The destination must match the configured repository.',
    ),
    policy('execution-claim', !claimed, 'An existing execution claim blocks another GitHub write.'),
  ];
  return { allowed: checks.every(({ passed }) => passed), checks, action };
}

