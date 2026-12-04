// @ts-check
import { sourceHash } from '../traceguard.mjs';

/** @param {Awaited<ReturnType<typeof import('./store.mjs').openStore>>} store */
export function postgresCounters(store) {
  const { db, atomic } = store;
  const use = db.prepare(`INSERT INTO operational_counters(scope, counter_key, expires_at, used)
    VALUES (?, ?, ?, ?)
    ON CONFLICT (scope, counter_key) DO UPDATE SET
      used = CASE WHEN operational_counters.expires_at <= ? THEN excluded.used
                  ELSE operational_counters.used + excluded.used END,
      expires_at = CASE WHEN operational_counters.expires_at <= ? THEN excluded.expires_at
                        ELSE operational_counters.expires_at END
    WHERE operational_counters.expires_at <= ? OR operational_counters.used + excluded.used <= ?`);
  const clean = db.prepare("DELETE FROM operational_counters WHERE scope = 'client' AND expires_at <= ?");
  const count = db.prepare("SELECT count(*) AS total FROM operational_counters WHERE scope = 'client'");
  const exists = db.prepare("SELECT 1 FROM operational_counters WHERE scope = 'client' AND counter_key = ?");
  let cleanedAt = 0;

  function reserve(scope, key, limit, units, now, expiry) {
    const instant = new Date(now).toISOString();
    return use.run(scope, key, new Date(expiry).toISOString(), units, instant, instant, instant, limit);
  }

  return {
    async client(address, limit, now = Date.now()) {
      if (!Number.isFinite(limit) || limit < 1) return false;
      const key = sourceHash(address || 'unknown');
      return atomic(async () => {
        if (now - cleanedAt >= 60000) {
          await clean.run(new Date(now).toISOString());
          cleanedAt = now;
        }
        if (!await exists.get(key) && Number((await count.get()).total) >= 5000) return false;
        return Boolean((await reserve('client', key, limit, 1, now, now + 600000)).changes);
      });
    },
    async model(limit, units, now = Date.now()) {
      if (!Number.isFinite(limit) || limit < units) return false;
      const expiry = (Math.floor(now / 86400000) + 1) * 86400000;
      return Boolean((await reserve('model', 'utc-day', limit, units, now, expiry)).changes);
    },
  };
}
