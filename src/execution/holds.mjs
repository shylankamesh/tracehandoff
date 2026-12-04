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

  const holdDetails = async (id) =>
    (await readHolds.all(id))
      .map(({ evidence, resolution, ...row }) => ({
        ...row,
        evidence: JSON.parse(evidence),
        resolution: resolution && JSON.parse(resolution),
      }));

  async function addHold(id, reason, evidence) {
    const row = await readIdentity.get(id, repository);
    if (!row || await byCommitmentAndState.get(id, 'creating')) return null;
    const holdId = randomUUID();
    const stored = await storeHold.run(
      holdId,
      id,
      reason,
      JSON.stringify(evidence),
      new Date().toISOString(),
    );
    if (stored.changes) {
      await suspendApprovals.run(id);
      await transition.run('hold', id);
      await appendEvent(id, row.version + 1, 'hold', { reason, ...evidence });
      return holdId;
    }
    return null;
  }

  /** @param {OperatorRequest} req @param {Response} res */
  async function resolveHold(req, res) {
    const { resolution, note } = req.body || {};
    if (
      !['not-applicable', 'confirmed-still-valid'].includes(resolution) ||
      typeof note !== 'string' ||
      !note.trim() ||
      note.length > 280
    ) {
      return res.status(400).json({ error: 'Select a resolution and describe it in 1–280 characters.' });
    }
    const result = await atomic(async () => {
      const row = await readIdentity.get(req.params.id, repository);
      if (!row) return null;
      if (
        !(await closeHold.run(
          req.operator,
          JSON.stringify({ resolution, note: note.trim() }),
          new Date().toISOString(),
          row.id,
          req.params.holdId,
        )).changes
      )
        return false;
      return { ...await readCommitment.get(row.id), holds: await holdDetails(row.id) };
    });
    if (!result) return res.status(result === null ? 404 : 409).json({ error: 'No pending hold was found.' });
    return res.json(result);
  }

  return { addHold, holdDetails, resolveHold };
}
