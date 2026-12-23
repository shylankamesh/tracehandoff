// @ts-check
import { randomUUID } from 'node:crypto';
import { sourceHash as hash, taskKey, traceGuard } from '../traceguard.mjs';
import { enclosingStatement, groundedAction, laterContext, laterContextMatches, relatedMentions, mentionsMatch } from '../grounded-action.mjs';
import { approvalLifetime, expired } from './store.mjs';

/** @typedef {Awaited<ReturnType<typeof import('./store.mjs').openStore>>} Store */
/** @typedef {ReturnType<typeof import('../judge-sandbox.mjs').judgeSandboxConfig>} Sandbox */
/** @typedef {import('express').Request<Record<string, string>> & {operator: string}} OperatorRequest */
/** @typedef {import('express').Response} Response */

/** @typedef {{store: Store, repository: string, sandbox: Sandbox, evaluateChallenge?: (input: any) => Promise<any>, holds: ReturnType<typeof import('./holds.mjs').createHolds>, matchCommitments: Awaited<ReturnType<typeof import('./identity.mjs').createIdentityMatcher>>}} ApprovalContext */
/** @param {ApprovalContext} context */
export function createApproval(context) {
  const { store, repository, sandbox, evaluateChallenge, holds, matchCommitments } = context;
  const { addHold, holdDetails } = holds;
  const { atomic, appendEvent, sameExcerpt, pendingForSource, readFingerprint, readIdentity, pendingHolds,
    byCommitmentAndState, readExecutionLink, addExecutionLink, insertCommitment, addIdentity, addTerm,
    readCommitment, transition, updateIdentity, replaceWithdrawn, refresh, insert, revokePendingApprovals, closeHold } = store;

  /** @param {OperatorRequest} req @param {Response} res */
  async function approve(req, res) {
    if (sandbox && req.body?.confirmed === true && req.body?.publishEvidence !== true) {
      return res.status(400).json({ error: 'Confirm that the selected excerpt, owner, and deadline can appear publicly.' });
    }
    const { notes } = req.body || {};
    const widened = enclosingStatement(notes, req.body?.quote, req.body?.start);
    const {
      quote,
      start,
      taskSpan,
      ownerSpan,
      dueSpan,
      participants,
      meetingDate,
      identity,
      acknowledged,
      laterContextHash,
      confirmed,
    } = { ...req.body, ...widened };
    if (
      typeof notes !== 'string' ||
      !notes.trim() ||
      notes.length > 12000 ||
      typeof quote !== 'string' ||
      quote.length > 500
    ) {
      return res.status(400).json({ error: 'Supply the exact excerpt and its source notes.' });
    }
    const grounding = { quote, start, taskSpan, ownerSpan, dueSpan, participants, meetingDate };
    const sourceHash = hash(notes);
    // A named operator has supplied a changed source for an already-approved
    // exact excerpt. Withdraw pending approvals while that source is reviewed.
    await atomic(async () => {
      for (const { id } of await sameExcerpt.all(repository, quote, sourceHash)) {
        await addHold(id, 'changed-source', { sourceHash, quote });
      }
    });
    const { action, reasons } = groundedAction(notes, grounding);
    if (!action || reasons.length)
      return res
        .status(422)
        .json({
          error: 'Verify the exact task, owner and deadline before approval.',
          hold: true,
          reasons,
          action,
        });
    const mentions = relatedMentions(notes, action);
    const later = laterContext(notes, action);
    if (confirmed !== true || !mentionsMatch(acknowledged, mentions) || !laterContextMatches(laterContextHash, later)) {
      return res
        .status(409)
        .json({ error: 'Review the exact evidence, related mentions and later notes before approval.', mentions, laterContext: later });
    }
    const pending = await pendingForSource.get(repository, sourceHash, quote, '');
    if (pending)
      return res
        .status(409)
        .json({
          error: 'This source excerpt has an unresolved hold.',
          commitmentId: pending.commitment_id,
          holds: await holdDetails(pending.commitment_id),
          ...await matchCommitments(action),
        });
    const fingerprint = hash(JSON.stringify([repository, sourceHash, action.start, action.end]));
    const previous = await readFingerprint.get(fingerprint);
    if (previous?.receipt) {
      const { notes: _privateNotes, ...detail } = JSON.parse(previous.details);
      return res.json({
        id: previous.id,
        state: previous.state,
        ...detail,
        receipt: JSON.parse(previous.receipt),
      });
    }
    if (previous?.state === 'revoked') return res.status(409).json({ error: 'This approval was revoked.' });
    if (previous?.state === 'creating')
      return res.status(409).json({ error: 'An execution claim is already in progress.' });
    if (!identity && previous?.state === 'approved') {
      const saved = JSON.parse(previous.details);
      const current = await readIdentity.get(saved.commitmentId, repository);
      if (
        current?.status === 'approved' &&
        current.version === saved.version &&
        saved.operator === req.operator &&
        !expired(saved) &&
        saved.laterContextHash === later.hash &&
        JSON.stringify(saved.grounding) === JSON.stringify(grounding) &&
        !(await pendingHolds.all(current.id)).length
      ) {
        return res.json({
          id: previous.id,
          state: previous.state,
          action,
          commitmentId: current.id,
          version: current.version,
          challenge: saved.challenge,
        });
      }
    }
    const choices = await matchCommitments(action);
    let selected;
    if (identity?.intent === 'link') {
      selected = choices.candidates.find(
        ({ id, version }) => id === identity.id && version === identity.version,
      );
      if (!selected || identity.revision !== choices.revision) {
        return res
          .status(409)
          .json({ error: 'The proposed link is unrelated or its review is stale.', ...choices });
      }
    } else if (
      choices.candidateCount &&
      !(
        identity?.intent === 'distinct' &&
        identity.revision === choices.revision &&
        choices.candidateCount === choices.candidates.length
      )
    ) {
      return res
        .status(409)
        .json({ error: 'Confirm whether this is an existing commitment or distinct work.', ...choices });
    }
    let reviewHold = '';
    let reviewRevision = choices.revision;
    let withdrawnApproval = '';
    if (selected) {
      const reservation = await atomic(async () => {
        const latest = await matchCommitments(action);
        const current = await readIdentity.get(selected.id, repository);
        if (!current || latest.revision !== choices.revision || current.version !== selected.version) {
          return { error: 'The proposed link is unrelated or its review is stale.', ...latest };
        }
        if ((await pendingHolds.all(current.id)).length) {
          return {
            error: 'Resolve the existing holds before requesting a fresh challenge.',
            commitmentId: current.id, version: current.version, holds: await holdDetails(current.id), ...latest,
          };
        }
        if (await byCommitmentAndState.get(current.id, 'creating')) {
          return { error: 'An execution claim is already in progress.' };
        }
        if (await byCommitmentAndState.get(current.id, 'executed')) {
          return { holdId: '', withdrawnId: '', revision: latest.revision };
        }
        // Retire existing approvals before awaiting replacement challenge results.
        const sameEvidence = await readFingerprint.get(fingerprint);
        const withdrawnId = sameEvidence?.state === 'approved' &&
          JSON.parse(sameEvidence.details).commitmentId === current.id ? sameEvidence.id : '';
        await revokePendingApprovals.run(current.id);
        const holdId = await addHold(current.id, 'superseded-pending-review', {
          sourceHash, quote, operator: req.operator, reviewId: randomUUID(),
        });
        if (!holdId) throw new Error('The supersession hold could not be recorded.');
        return { holdId, withdrawnId, revision: (await matchCommitments(action)).revision };
      });
      if (reservation.error) return res.status(409).json(reservation);
      reviewHold = reservation.holdId;
      reviewRevision = reservation.revision;
      withdrawnApproval = reservation.withdrawnId;
    }
    const challenge = (await evaluateChallenge?.({ notes, claim: action })) || {
      status: 'unavailable',
      calls: [],
    };
    const now = Date.now();
    res.locals.providerOutcome = challenge.status;
    const result = await atomic(async () => {
      const latest = await matchCommitments(action);
      if (latest.revision !== reviewRevision)
        return { error: 'The identity review changed while the challenge was running.', ...latest };
      const current = selected && await readIdentity.get(selected.id, repository);
      const newerHold = await pendingForSource.get(repository, sourceHash, quote, reviewHold);
      if (newerHold)
        return {
          error: 'A hold appeared during review.',
          commitmentId: newerHold.commitment_id,
          holds: await holdDetails(newerHold.commitment_id),
        };
      if (current && await byCommitmentAndState.get(current.id, 'creating'))
        return { error: 'An execution claim is already in progress.' };
      const executed = current && await byCommitmentAndState.get(current.id, 'executed');
      if (executed) {
        if (challenge.status !== 'clear') return { error: 'The cited evidence remains held.', challenge };
        if (!await readExecutionLink.get(fingerprint)) await addExecutionLink.run(fingerprint, current.id);
        return { receipt: JSON.parse(executed.receipt), state: 'executed', commitmentId: current.id };
      }
      const id = current?.id || randomUUID();
      if (!current) {
        await insertCommitment.run(id);
        await addIdentity.run(id, repository, taskKey(action), JSON.stringify(action));
        await addTerm.run(id, taskKey(action));
      }
      if (challenge.status !== 'clear') {
        const counterEvidence = challenge.calls.flatMap((call) => call.counterEvidence || []);
        const reason = challenge.status === 'hold' ? 'counter-evidence' : 'challenge-unavailable';
        await addHold(id, reason, { sourceHash, quote, counterEvidence });
        return {
          error: 'The challenger held this action.',
          commitmentId: id,
          version: (await readCommitment.get(id)).version,
          holds: await holdDetails(id),
          challenge,
          ...await matchCommitments(action),
        };
      }
      const pendingIds = (await pendingHolds.all(id)).map(({ id }) => id);
      if (pendingIds.some(hold => hold !== reviewHold) || (reviewHold && !pendingIds.includes(reviewHold)))
        return { error: 'A hold appeared during review.', commitmentId: id, holds: await holdDetails(id) };
      const saved = await readFingerprint.get(fingerprint);
      if (saved) {
        const previousDetails = JSON.parse(saved.details);
        const supersededHere = saved.state === 'revoked' && withdrawnApproval === saved.id;
        if (previousDetails.commitmentId !== id || (!supersededHere && !['held', 'approved'].includes(saved.state))) {
          return { error: 'This evidence is already bound to another approval.' };
        }
        if (
          saved.state === 'approved' &&
          previousDetails.version === current?.version &&
          previousDetails.operator === req.operator &&
          current.status === 'approved' &&
          !expired(previousDetails) &&
          previousDetails.laterContextHash === later.hash &&
          JSON.stringify(previousDetails.grounding) === JSON.stringify(grounding)
        ) {
          return {
            id: saved.id,
            state: saved.state,
            action,
            commitmentId: id,
            version: current.version,
            challenge,
          };
        }
      }
      const version = current ? current.version + 1 : 1;
      const policyInput = {
        notes,
        grounding,
        integrity: sourceHash,
        repository,
        destination: repository,
        authorized: true,
        operator: req.operator,
        status: 'approved',
        version,
        approvedVersion: version,
        approvalState: 'approved',
        fresh: true,
        claimed: false,
        holds: [],
        challenge,
        acknowledged,
        laterContextHash,
        confirmed,
      };
      const policy = traceGuard(policyInput);
      if (!policy.allowed) return { error: 'TraceGuard blocked approval.', policy: policy.checks, challenge };
      if (reviewHold) {
        await closeHold.run(req.operator, JSON.stringify({ resolution: 'superseded', note: 'Replacement evidence cleared review.' }),
          new Date(now).toISOString(), id, reviewHold);
      }
      if (current) {
        await transition.run('approved', id);
        await updateIdentity.run(taskKey(action), JSON.stringify(action), id);
        await addTerm.run(id, taskKey(action));
      }
      await appendEvent(id, version, 'approved', {
        sourceHash,
        quote,
        start: action.start,
        end: action.end,
        operator: req.operator,
        identity: identity || { intent: 'new' },
        ...(current ? { supersedes: current.version } : {}),
      });
      const details = {
        repository,
        sourceHash,
        approvedAt: new Date(now).toISOString(),
        expiresAt: new Date(now + approvalLifetime).toISOString(),
        notes,
        action,
        grounding,
        commitmentId: id,
        version,
        operator: req.operator,
        challenge,
        acknowledged,
        laterContextHash: later.hash,
        laterContextCount: later.count,
        relatedMentions: mentions,
        holdResolutions: await holdDetails(id),
        identity: identity || { intent: 'new' },
        confirmed: true,
        ...(sandbox ? { publishEvidence: true } : {}),
      };
      const approvalId = randomUUID(),
        payload = JSON.stringify(details);
      if (saved) await (saved.state === 'approved' ? refresh : replaceWithdrawn).run(approvalId, payload, saved.id);
      else await insert.run(approvalId, fingerprint, payload, 'approved');
      return {
        id: approvalId,
        state: 'approved',
        action,
        commitmentId: id,
        version,
        policy: policy.checks,
        challenge,
      };
    });
    return res.status(result.error ? 409 : 200).json(result);
  }

  return approve;
}
