// @ts-check
import { sourceHash as hash, taskKey } from '../traceguard.mjs';
import { relatedActions } from '../../public/history.js';

/** @typedef {Awaited<ReturnType<typeof import('./store.mjs').openStore>>} Store */
/** @param {{store: Store, repository: string}} context */
export function createIdentityMatcher(context) {
  const { store, repository } = context;
  const { atomic, legacy, addIdentity, db, listIdentities, listTerms } = store;

  atomic(() => {
    for (const { id, details } of legacy.all(repository)) {
      const { action } = JSON.parse(details);
      addIdentity.run(id, repository, taskKey(action), JSON.stringify(action));
    }
    db.exec('INSERT OR IGNORE INTO commitment_terms SELECT id,task FROM commitment_identities');
  });

  function matchCommitments(action) {
    const task = taskKey(action);
    const entries = listIdentities
      .all(repository)
      .map(({ action: json, ...entry }) => ({ ...entry, action: JSON.parse(json) }));
    const terms = listTerms.all(repository);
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
