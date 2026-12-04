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
  async function revoke(req, res) {
    const revoked = await atomic(async () => {
      const row = await read.get(req.params.id);
      if (!row || JSON.parse(row.details).repository !== repository) return null;
      return Boolean((await revokeApproval.run(req.params.id)).changes);
    });
    if (revoked === null) return res.status(404).json({ error: 'Approval was not found.' });
    if (!revoked) {
      return res.status(409).json({ error: 'Only a pending approval can be revoked.' });
    }
    return res.json({ state: 'revoked' });
  }

  /** @param {OperatorRequest} req @param {Response} res */
  async function lifecycle(req, res) {
    const { status, notes, quote, version, confirmed } = req.body || {};
    const inputValid =
      typeof notes === 'string' &&
      notes.length <= 12000 &&
      typeof quote === 'string' &&
      quote.length <= 500 &&
      Number.isInteger(version) &&
      confirmed === true;
    const result = await atomic(async () => {
      const row = await readIdentity.get(req.params.id, repository);
      if (!row) return { code: 404, error: 'Commitment was not found.' };
      if (await byCommitmentAndState.get(row.id, 'creating'))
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
      await addHold(row.id, reason, evidence);
      return {
        code: exact ? 200 : 422,
        ...await readCommitment.get(row.id),
        holds: await holdDetails(row.id),
        ...(exact
          ? {}
          : { error: 'Pending approvals were withdrawn. The requested status requires clarification.' }),
      };
    });
    const { code, ...body } = result;
    return res.status(code).json(body);
  }

  /** @param {OperatorRequest} req @param {Response} res */
  async function timeline(req, res) {
    const commitment = await readCommitment.get(req.params.id);
    if (!commitment || !await readIdentity.get(req.params.id, repository)) {
      return res.status(404).json({ error: 'Commitment was not found.' });
    }
    return res.json({
      ...commitment,
      holds: await holdDetails(commitment.id),
      events: (await events.all(commitment.id))
        .map(({ evidence, ...event }) => ({ ...event, evidence: JSON.parse(evidence) })),
    });
  }

  return { revoke, lifecycle, timeline };
}
