import { createHash } from 'node:crypto';
import { explicitActions, sourceStatements, uncertain, conditional } from './local-extract.mjs';
import { verify } from './verify.mjs';
import { groundedAction, laterContext, laterContextMatches, mentionsMatch, relatedMentions } from './grounded-action.mjs';
import { distinctModelNames } from './challenger.mjs';

export const sourceHash = (notes) => createHash('sha256').update(notes).digest('hex');
const policy = (id, passed, explanation) => ({ id, passed: Boolean(passed), explanation });

export function taskKey({ title, owner, due }) {
  let words = title.toLowerCase();
  const subject = owner.toLowerCase();
  if (subject) {
    const marker = words.indexOf(subject + ' ');
    if (marker > 0 && /\b(?:assigned|confirmed)\s*$/.test(words.slice(0, marker)))
      words = words.slice(marker);
  }
  if (subject && (words.startsWith(subject + ' ') || words.startsWith(subject + ':')))
    words = words.slice(subject.length).replace(/^:\s*/, '');
  words = words
    .trim()
    .replace(/^(?:i['’]ll|i will|will|to|agreed to|volunteered to|is responsible for|owns)\s+/, '');
  const deadline = due.toLowerCase();
  words = words.replace(/[.!?]+$/, '');
  if (deadline && words.endsWith(deadline))
    words = words.slice(0, -deadline.length).replace(/\b(?:by|on|before)\s*$/, '');
  return words.trim().replace(/\s+/g, ' ');
}

const delivery =
  /\b(?:send(?:ing|s)?|sent|share[ds]?|sharing|deliver(?:ed|y|ing|s)?|forward(?:ed|ing|s)?)\b/g;
const taskWords = (text) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(delivery, 'send')
    .match(/[\p{L}\p{N}]+/gu) || [];
const verbs = new Set(
  'send prepare review book draft update test complete finish publish check compile label confirm record collect reconcile mark inventory order rent ship run write build set submit'.split(
    ' ',
  ),
);
const omitted = new Set(
  'a an the of to on for by in at and or with it its that this task action assignment work item is are was were has have be been will do does did not need no longer'.split(
    ' ',
  ),
);

function taskReference(action, text, { status = false, explicitStatus = false } = {}) {
  const task = taskWords(taskKey(action));
  const target = task.filter((word) => !omitted.has(word));
  const verb = target.find((word) => verbs.has(word));
  const object = target.filter((word) => word !== verb);
  if (!object.length) return false;
  const words = taskWords(text);
  const meaningful = words.filter((word) => !omitted.has(word));
  const name = taskWords(action.owner);
  const namedOwner = name.length > 0 && words.join(' ').includes(name.join(' '));
  const sameObject = meaningful.some((_, i) => object.every((word, j) => meaningful[i + j] === word));
  if (!sameObject) return false;
  if (verb && words.includes(verb)) return true;
  const taskLabel =
    status &&
    words.some(
      (_, i) =>
        object.every((word, j) => words[i + j] === word) &&
        /^(?:task|assignment|action)$/.test(words[i + object.length] || '') &&
        (!words[i - 1] || omitted.has(words[i - 1])),
    );
  // Lifecycle writes need a task reference, rather than a status word elsewhere
  // in the same sentence. Execution can abstain on broader uncertain evidence.
  return taskLabel || (!explicitStatus && (object.length >= 2 || namedOwner));
}

const reversal =
  /\b(?:cancel(?:led|ed|s)?|scrap(?:ped)?|replac(?:ed|es)|supersed(?:ed|es)|suspend(?:ed)?|paus(?:ed|e)|postpon(?:ed|e)|reschedul(?:ed|e)|defer(?:red)?|no longer|will not|won['’]t|does not need|do not|don['’]t|instead|only after|subject to|changed to|moved to)\b/i;
const contextual =
  /^(?:(?:actually|update|correction|on second thought)[,:—-]?\s*)?(?:scrap (?:that|it)|cancel (?:that|it)|(?:ignore|disregard) (?:the )?(?:(?:previous|earlier|last) (?:assignment|task|action|commitment)|that)|hold (?:that|off)|let['’]s not do that)[.!]?$/i;
const nonAssertion = /\b(?:hypothetically|for example|as an example|reported that|said that|quoted)\b/i;
const assertedReversal =
  /\b(?:is|was|are|were|has been|have been)\s+(?:now\s+)?(?:cancelled|canceled|paused|suspended|postponed|rescheduled|deferred|superseded|replaced)\b/i;

function laterConflict(action, rows, actions) {
  for (const row of rows) {
    if (row.start < action.end || nonAssertion.test(row.quote)) continue;
    // Scope explicit subject and change markers to clauses so unrelated updates
    // in the same turn do not lend evidence to another task.
    const clauses = row.quote.split(/\s*(?:;|\bbut\b|\bwhereas\b)\s*/i);
    for (const clause of clauses) {
      if (contextual.test(clause) || contextual.test(clause.replace(/^[^:]+:\s*/, ''))) {
        const intervening = actions.some((other) => other.start >= action.end && other.start < row.start);
        const reason =
          intervening || (row.speaker && action.owner.toLowerCase() !== row.speaker.toLowerCase())
            ? 'ambiguous-reference'
            : 'contextual-reversal';
        return { ...row, reason };
      }
      if (reversal.test(clause) && taskReference(action, clause, { status: true })) {
        return {
          ...row,
          reason:
            conditional.test(clause) && !assertedReversal.test(clause)
              ? 'ambiguous-reference'
              : 'later-reversal',
        };
      }
      if (
        reversal.test(clause) &&
        /\b(?:the|this|that|previous) (?:task|deadline|assignment|commitment)\b/i.test(clause) &&
        taskWords(clause).filter((word) => !omitted.has(word)).length <= 8
      )
        return { ...row, reason: 'ambiguous-reference' };
    }
    const revised = actions.find((other) => other.start === row.start);
    if (!revised || !taskReference(action, taskKey(revised))) continue;
    if (
      (revised.owner && action.owner.toLowerCase() !== revised.owner.toLowerCase()) ||
      (revised.due && action.due.toLowerCase() !== revised.due.toLowerCase())
    )
      return { ...row, reason: 'changed-owner-or-deadline' };
  }
  return null;
}

export function inspectEvidence(notes, quote) {
  const rows = sourceStatements(notes);
  const candidates = explicitActions(rows);
  const candidate = candidates.find((item) => item.quote === quote);
  const action = candidate && verify(notes, [candidate]).accepted[0];
  const conflict = action && laterConflict(action, rows, candidates);
  return { action, conflict };
}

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

export function traceGuard(input = {}) {
  const {
    notes,
    grounding,
    integrity,
    repository,
    destination,
    operator,
    authorized,
    status,
    version,
    approvedVersion,
    approvalState,
    fresh,
    claimed,
    holds,
    challenge,
    acknowledged,
    laterContextHash,
    confirmed,
  } = input;
  const inspected =
    typeof notes === 'string' && notes.length <= 12000 && grounding ? groundedAction(notes, grounding) : null;
  const { action, reasons } = inspected || { reasons: ['source-integrity'], action: null };
  const mentions = action ? relatedMentions(notes, action) : [];
  const later = action ? laterContext(notes, action) : null;
  const checks = [
    policy(
      'source-integrity',
      action && integrity === sourceHash(notes),
      'The source and chosen evidence span must match.',
    ),
    policy(
      'grounded-fields',
      action && reasons.length === 0,
      'Task, confirmed owner and parsed deadline require exact source evidence.',
    ),
    policy(
      'challenge',
      challenge?.status === 'clear' &&
        Array.isArray(challenge.calls) &&
        challenge.calls.length === 2 &&
        distinctModelNames(challenge.calls[0]?.model, challenge.calls[1]?.model) &&
        new Set(challenge.calls.map(({ framing }) => framing)).size === 2 &&
        challenge.calls.every(
          (call) =>
            call.outcome === 'none-found' && call.unverified === 0 && call.counterEvidence?.length === 0,
        ),
      'Both framed challenges must succeed with no counter-evidence.',
    ),
    policy(
      'related-mentions',
      action && mentionsMatch(acknowledged, mentions),
      'The operator must acknowledge every related mention.',
    ),
    policy('later-context', later && laterContextMatches(laterContextHash, later),
      'The operator must acknowledge the complete later source block.'),
    policy('holds', Array.isArray(holds) && holds.length === 0, 'Unresolved holds block execution.'),
    policy(
      'current-commitment',
      status === 'approved' && Number.isSafeInteger(version) && version > 0 && version === approvedVersion,
      'Only the current approved commitment version can execute.',
    ),
    policy(
      'human-authorization',
      authorized === true &&
        confirmed === true &&
        typeof operator === 'string' &&
        operator.trim() &&
        operator.length <= 60,
      'A named operator must confirm this action.',
    ),
    policy(
      'approval-state',
      approvalState === 'approved' && fresh === true,
      'The approval must be current and unrevoked.',
    ),
    policy(
      'authorized-destination',
      typeof repository === 'string' && repository.length > 0 && repository === destination,
      'The destination must match the configured repository.',
    ),
    policy(
      'execution-claim',
      claimed === false,
      'An existing or unknown execution claim blocks a GitHub write.',
    ),
  ];
  return { allowed: checks.every(({ passed }) => passed), checks, action, mentions, reasons };
}

const lifecyclePatterns = {
  suspended: /\b(?:suspended|paused)\b/i,
  cancelled: /\b(?:cancelled|canceled)\b/i,
  completed: /\b(?:completed|finished)\b/i,
  superseded: /\b(?:superseded|replaced)\b/i,
};

export function statusEvidence(status, notes, quote, action) {
  const start = notes.indexOf(quote);
  if (
    typeof status !== 'string' ||
    !Object.hasOwn(lifecyclePatterns, status) ||
    start < 0 ||
    !quote.trim() ||
    notes.indexOf(quote, start + 1) >= 0
  )
    return null;
  const sentence = sourceStatements(notes).find((row) => row.start === start && row.quote === quote);
  const clauses = quote.split(/\s*(?:;|\bbut\b|\bwhereas\b)\s*/i);
  if (
    !sentence ||
    !clauses.some(
      (clause) =>
        lifecyclePatterns[status].test(clause) &&
        taskReference(action, clause, { status: true, explicitStatus: true }),
    ) ||
    uncertain.test(quote.replace(lifecyclePatterns[status], '')) ||
    conditional.test(quote) ||
    /\b(?:not|never|no|could|would|might|should)\b/i.test(quote)
  )
    return null;
  return { quote, start, end: start + quote.length, sourceHash: sourceHash(notes) };
}
