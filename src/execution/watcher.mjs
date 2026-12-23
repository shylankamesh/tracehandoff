// @ts-check
import { sourceHash as hash } from '../traceguard.mjs';
import { relatedMentions } from '../grounded-action.mjs';

// The commitment watcher rechecks open commitments when a newer meeting
// arrives. It can only pause: a verified objection, or a check that cannot
// run, adds a hold that withdraws pending approvals. It never approves,
// resumes or delivers anything. Resuming needs a named person to resolve the
// hold and approve again.
export const maxWatched = 5;

/** @typedef {Awaited<ReturnType<typeof import('./store.mjs').openStore>>} Store */
/** @typedef {import('express').Request<Record<string, string>> & {operator: string}} OperatorRequest */
/** @typedef {import('express').Response} Response */

/** @param {{store: Store, repository: string, holds: ReturnType<typeof import('./holds.mjs').createHolds>, evaluateChallenge?: (input: any) => Promise<any>, requireIds: boolean}} context */
export function createWatcher(context) {
  const { store, repository, holds, evaluateChallenge, requireIds } = context;
  const { readIdentity, listIdentities, byCommitmentAndState, atomic } = store;

  async function candidates(ids) {
    if (ids) return Promise.all(ids.map(async (id) => ({ id, row: await readIdentity.get(id, repository) })));
    const open = (await listIdentities.all(repository)).filter(({ status }) => status === 'approved');
    return open.slice(0, maxWatched).map((row) => ({ id: row.id, row }));
  }

  /** @param {OperatorRequest} req @param {Response} res */
  async function watch(req, res) {
    const { notes, commitmentIds } = req.body || {};
    if (typeof notes !== 'string' || !notes.trim() || notes.length > 12000) {
      return res.status(400).json({ error: 'Enter 1–12,000 characters of the newer meeting notes.' });
    }
    const ids = commitmentIds === undefined && !requireIds ? null : commitmentIds;
    if (
      ids !== null &&
      (!Array.isArray(ids) || !ids.length || ids.length > maxWatched ||
        !ids.every((id) => typeof id === 'string' && /^[\w-]{8,80}$/.test(id)) || new Set(ids).size !== ids.length)
    ) {
      return res.status(400).json({ error: `Choose 1–${maxWatched} commitments to recheck.` });
    }
    const sourceHash = hash(notes);
    const results = [];
    for (const { id, row } of await candidates(ids)) {
      if (!row) {
        results.push({ commitmentId: id, outcome: 'not-found' });
        continue;
      }
      const action = JSON.parse(row.action);
      const base = { commitmentId: id, title: action.title, owner: action.owner, due: action.due };
      if (row.status !== 'approved') {
        results.push({ ...base, outcome: row.status === 'executed' ? 'already-delivered' : 'already-paused', status: row.status });
        continue;
      }
      // Free deterministic screen: a meeting that never names the owner or a
      // task word cannot refer to this commitment, so no model call is spent.
      const mentions = relatedMentions(notes, { ...action, start: -1 });
      if (!mentions.length) {
        results.push({ ...base, outcome: 'not-mentioned', status: row.status });
        continue;
      }
      const challenge = (await evaluateChallenge?.({ notes, claim: action })) || { status: 'unavailable', calls: [] };
      const counterEvidence = challenge.calls.flatMap((call) => call.counterEvidence || []);
      if (challenge.status === 'clear') {
        results.push({ ...base, outcome: 'still-valid', status: row.status, mentions, challenge });
        continue;
      }
      const reason = challenge.status === 'hold' ? 'later-meeting' : 'later-meeting-unchecked';
      const paused = await atomic(async () => {
        const current = await readIdentity.get(id, repository);
        if (current?.status !== 'approved' || await byCommitmentAndState.get(id, 'creating')) return null;
        return holds.addHold(id, reason, {
          sourceHash,
          quote: counterEvidence[0]?.quote || mentions[0].quote,
          counterEvidence,
          watchedBy: req.operator,
        });
      });
      const latest = await readIdentity.get(id, repository);
      results.push({
        ...base,
        outcome: paused ? (challenge.status === 'hold' ? 'paused' : 'paused-unchecked') : 'not-paused',
        status: latest?.status,
        mentions,
        challenge,
        ...(paused ? { holdId: paused } : {}),
      });
    }
    res.locals.providerOutcome = 'watch';
    return res.json({ sourceHash, results });
  }

  return { watch };
}
