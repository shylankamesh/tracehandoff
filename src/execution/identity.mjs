// @ts-check
import { sourceHash as hash, taskKey } from '../traceguard.mjs';
import { relatedActions } from '../../public/history.js';

/** @typedef {Awaited<ReturnType<typeof import('./store.mjs').openStore>>} Store */
/** @param {{store: Store, repository: string}} context */
export async function createIdentityMatcher(context) {
  const { store, repository } = context;
  const { atomic, legacy, addIdentity, backfillTerms, listIdentities, listTerms } = store;

  await atomic(async () => {
    for (const { id, details } of await legacy.all(repository)) {
      const { action } = JSON.parse(details);
      await addIdentity.run(id, repository, taskKey(action), JSON.stringify(action));
    }
    await backfillTerms.run();
  });

  async function matchCommitments(action) {
    const task = taskKey(action);
    const entries = (await listIdentities.all(repository))
      .map(({ action: json, ...entry }) => ({ ...entry, action: JSON.parse(json) }));
    const terms = await listTerms.all(repository);
    const history = terms.map(({ id, task }) => ({ id, items: [{ kind: 'action', title: task }] }));
    const related = new Set(relatedActions({ title: task }, history).map(({ meeting }) => meeting.id));
    for (const term of terms) if (term.task === task) related.add(term.id);
    const matches = entries.filter(({ id }) => related.has(id));
    const revision = hash(JSON.stringify(matches.map(({ id, version }) => [id, version])));
    return {
      revision,
      candidates: matches
        .slice(0, 8)
        .map(({ id, version, status, action: { quote, owner, due } }) => ({
          id,
          version,
          status,
          quote,
          owner,
          due,
        })),
      candidateCount: matches.length,
    };
  }

  return matchCommitments;
}
