// @ts-check
import { randomUUID } from 'node:crypto';

/** @typedef {Awaited<ReturnType<typeof import('./store.mjs').openStore>>} Store */
/** @typedef {import('express').Request<Record<string, string>> & {operator: string}} OperatorRequest */
/** @typedef {import('express').Response} Response */

/** @param {{store: Store, repository: string}} context */
export function createHolds(context) {
  const { store, repository } = context;
  const { readHolds, readIdentity, byCommitmentAndState, storeHold, suspendApprovals,
    transition, appendEvent, atomic, closeHold, readCommitment } = store;

  const holdDetails = (id) =>
    readHolds
      .all(id)
      .map(({ evidence, resolution, ...row }) => ({
        ...row,
        evidence: JSON.parse(evidence),
        resolution: resolution && JSON.parse(resolution),
      }));

  function addHold(id, reason, evidence) {
    const row = readIdentity.get(id, repository);
    if (!row || byCommitmentAndState.get(id, 'creating')) return false;
    const stored = storeHold.run(
      randomUUID(),
      id,
      reason,
      JSON.stringify(evidence),
      new Date().toISOString(),
    );
    if (stored.changes) {
      suspendApprovals.run(id);
      transition.run('hold', id);
      appendEvent(id, row.version + 1, 'hold', { reason, ...evidence });
    }
    return true;
  }

  /** @param {OperatorRequest} req @param {Response} res */
  function resolveHold(req, res) {
    const { resolution, note } = req.body || {};
    if (
      !['not-applicable', 'confirmed-still-valid'].includes(resolution) ||
      typeof note !== 'string' ||
      !note.trim() ||
      note.length > 280
    ) {
      return res.status(400).json({ error: 'Select a resolution and describe it in 1–280 characters.' });
    }
    const result = atomic(() => {
      const row = readIdentity.get(req.params.id, repository);
      if (!row) return null;
      if (
        !closeHold.run(
          req.operator,
          JSON.stringify({ resolution, note: note.trim() }),
          new Date().toISOString(),
          row.id,
          req.params.holdId,
        ).changes
      )
        return false;
      return { ...readCommitment.get(row.id), holds: holdDetails(row.id) };
    });
    if (!result) return res.status(result === null ? 404 : 409).json({ error: 'No pending hold was found.' });
    return res.json(result);
  }

  return { addHold, holdDetails, resolveHold };
}
