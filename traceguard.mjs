import {createHash} from 'node:crypto';
import {extractLocally, uncertain, conditional} from './local-extract.mjs';
import {verify} from './verify.mjs';

export const sourceHash = (notes) => createHash('sha256').update(notes).digest('hex');
const policy = (id, passed, explanation) => ({id,passed:Boolean(passed),explanation});

export function taskKey({title,owner,due}) {
  let words = title.toLowerCase();
  const subject = owner.toLowerCase();
  if (subject && words.startsWith(subject + ' ')) words = words.slice(subject.length);
  words = words.trim().replace(/^(?:will|agreed to|volunteered to|is responsible for)\s+/,'');
  const deadline = due.toLowerCase();
  words = words.replace(/[.!?]+$/,'');
  if (deadline && words.endsWith(deadline)) words = words.slice(0,-deadline.length).replace(/\b(?:by|on|before)\s*$/,'');
  return words.trim().replace(/\s+/g,' ');
}

export function inspectEvidence(notes, quote) {
  const candidates = extractLocally(notes).items.filter((item) => item.kind === 'action' && item.origin !== 'Classifier suggestion');
  const candidate = candidates.find((item) => item.quote === quote);
  const action = candidate && verify(notes,[candidate]).accepted[0];
  const key = action && taskKey(action);
  const conflict = key && candidates.some((other) => other.quote !== quote && taskKey(other) === key &&
    ((other.owner && action.owner && other.owner.toLowerCase() !== action.owner.toLowerCase()) ||
      (other.due && action.due && other.due.toLowerCase() !== action.due.toLowerCase())));
  return {action,conflict};
}

export function traceGuard({notes,quote,action:storedAction,integrity,repository,destination,authorized,
  status,version,approvedVersion,approvalState,fresh,claimed = false}) {
  const {action,conflict} = inspectEvidence(notes,quote);
  const checks = [
    policy('source-integrity',integrity === sourceHash(notes) && action && !action.verification.occurrence &&
      (!storedAction || (storedAction.start === action.start && storedAction.end === action.end && storedAction.title === action.title &&
        storedAction.owner === action.owner && storedAction.due === action.due)),
    'The source hash and unique evidence span must match.'),
    policy('category-and-meaning',action?.verification.category === 'supported',
      'Execution requires an explicit action with source wording.'),
    policy('owner-and-deadline',action?.verification.fields.owner?.status === 'supported' &&
      action?.verification.fields.deadline?.status === 'supported','Owner and deadline must be explicit in the evidence.'),
    policy('negation-and-conditions',action && !/\b(?:not|never|no longer|should|would|could)\b/i.test(action.title),
      'Tentative, negated, cancelled or conditional wording cannot authorize an action.'),
    policy('unresolved-conflicts',!conflict,'Conflicting assignments or deadlines in the submitted notes require clarification.'),
    policy('current-commitment',status === 'approved' && version === approvedVersion,
      'Only the currently approved commitment version can execute.'),
    policy('human-authorization',authorized,'A workspace operator must authorize the action.'),
    policy('approval-state',approvalState === 'approved' && fresh,'The approval must be current and unrevoked.'),
    policy('authorized-destination',Boolean(repository) && repository === destination,'The destination must match the configured repository.'),
    policy('execution-claim',!claimed,'An existing execution claim blocks another GitHub write.')
  ];
  return {allowed:checks.every(({passed}) => passed),checks,action};
}

const lifecyclePatterns = {
  suspended:/\b(?:suspended|paused)\b/i,
  cancelled:/\b(?:cancelled|canceled)\b/i,
  completed:/\b(?:completed|finished)\b/i,
  superseded:/\b(?:superseded|replaced)\b/i
};

export function statusEvidence(status,notes,quote) {
  const start = notes.indexOf(quote);
  if (typeof status !== 'string' || !Object.hasOwn(lifecyclePatterns,status) ||
      start < 0 || !quote.trim() || notes.indexOf(quote,start + 1) >= 0) return null;
  const sentences = new Intl.Segmenter('en',{granularity:'sentence'}).segment(notes);
  const sentence = sentences.containing(start);
  if (sentence?.segment.trim() !== quote || !lifecyclePatterns[status].test(quote) ||
      uncertain.test(quote.replace(lifecyclePatterns[status],'')) || conditional.test(quote) ||
      /\b(?:not|never|no|could|would|might|should)\b/i.test(quote)) return null;
  return {quote,start,end:start + quote.length,sourceHash:sourceHash(notes)};
}
