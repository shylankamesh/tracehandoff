// @ts-check
import { createHash } from 'node:crypto';

/**
 * Cache a model verdict, never an approval. Only an exact, single-use hit can
 * attach a speculative result to an approval that already passed grounding.
 * @template Input, Verdict
 * @param {{run: (input: Input) => Promise<Verdict>, clock?: () => number, ttl?: number, capacity?: number}} options
 */
export function createChallengePrecheck({ run, clock = Date.now, ttl = 120000, capacity = 64 }) {
  /** @type {Map<string, { expires: number, result: Promise<Verdict | null> }>} */
  const entries = new Map();
  const key = (input, models) => createHash('sha256').update(JSON.stringify([input, models])).digest('hex');
  return {
    start(input, models) {
      const now = clock();
      for (const [id, entry] of entries) {
        if (entry.expires <= now) entries.delete(id);
      }
      const id = key(input, models);
      if (entries.has(id) || entries.size >= capacity) return;
      const result = Promise.resolve().then(() => run(input)).catch(() => null);
      entries.set(id, { expires: now + ttl, result });
    },
    async take(input, models) {
      const id = key(input, models);
      const entry = entries.get(id);
      if (!entry) return null;
      entries.delete(id);
      if (entry.expires <= clock()) return null;
      return entry.result;
    },
  };
}
