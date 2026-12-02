// @ts-check
import { sourceHash as hash, statusEvidence } from '../traceguard.mjs';

/** @typedef {Awaited<ReturnType<typeof import('./store.mjs').openStore>>} Store */
/** @typedef {import('express').Request<Record<string, string>> & {operator: string}} OperatorRequest */
/** @typedef {import('express').Response} Response */

/** @param {{store: Store, repository: string, holds: ReturnType<typeof import('./holds.mjs').createHolds>}} context */
export function createLifecycle(context) {
  const { store, repository, holds } = context;
  const { addHold, holdDetails } = holds;
  const { read, revokeApproval, atomic, readIdentity, byCommitmentAndState, readCommitment, events } = store;

  /** @param {OperatorRequest} req @param {Response} res */
  function revoke(req, res) {
    const row = read.get(req.params.id);
    if (!row || JSON.parse(row.details).repository !== repository)
      return res.status(404).json({ error: 'Approval was not found.' });
    if (!revokeApproval.run(req.params.id).changes) {
      return res.status(409).json({ error: 'Only a pending approval can be revoked.' });
    }
    return res.json({ state: 'revoked' });
  }

  /** @param {OperatorRequest} req @param {Response} res */
  function lifecycle(req, res) {
    const { status, notes, quote, version, confirmed } = req.body || {};
    const inputValid =
      typeof notes === 'string' &&
      notes.length <= 12000 &&
      typeof quote === 'string' &&
      quote.length <= 500 &&
      Number.isInteger(version) &&
      confirmed === true;
    const result = atomic(() => {
      const row = readIdentity.get(req.params.id, repository);
      if (!row) return { code: 404, error: 'Commitment was not found.' };
      if (byCommitmentAndState.get(row.id, 'creating'))
        return { code: 409, error: 'An execution claim is already in progress.' };
      const exact =
        inputValid && row.version === version && statusEvidence(status, notes, quote, JSON.parse(row.action));
      const evidence = {
        reportedBy: req.operator,
        requestedStatus: typeof status === 'string' ? status.slice(0, 40) : null,
        quote: typeof quote === 'string' ? quote.slice(0, 500) : null,
        sourceHash: typeof notes === 'string' && notes.length <= 12000 ? hash(notes) : null,
        ...(exact ? { start: exact.start, end: exact.end, observedStatus: status } : {}),
      };
      const reason = exact ? 'status-change' : 'unverified-status-claim';
      addHold(row.id, reason, evidence);
      return {
        code: exact ? 200 : 422,
        ...readCommitment.get(row.id),
        holds: holdDetails(row.id),
        ...(exact
          ? {}
          : { error: 'Pending approvals were withdrawn. The requested status requires clarification.' }),
      };
    });
    const { code, ...body } = result;
    return res.status(code).json(body);
  }

  /** @param {OperatorRequest} req @param {Response} res */
  function timeline(req, res) {
    const commitment = readCommitment.get(req.params.id);
    if (!commitment || !readIdentity.get(req.params.id, repository)) {
      return res.status(404).json({ error: 'Commitment was not found.' });
    }
    return res.json({
      ...commitment,
      holds: holdDetails(commitment.id),
      events: events
        .all(commitment.id)
        .map(({ evidence, ...event }) => ({ ...event, evidence: JSON.parse(evidence) })),
    });
  }

  return { revoke, lifecycle, timeline };
}
