// @ts-check
import { createHash } from 'node:crypto';

export const judgeRepository = 'shylankamesh/tracehandoff-judge-sandbox';

export function judgeSandboxConfig(env) {
  if (env.JUDGE_SANDBOX !== 'true') return null;
  if (
    env.ISSUE_REPOSITORY !== judgeRepository ||
    env.K_SERVICE !== 'tracehandoff' ||
    !env.K_REVISION ||
    env.K_REVISION !== env.JUDGE_REVISION ||
    !/^[a-f0-9]{64}$/.test(env.JUDGE_EVALUATION_SHA256 || '') ||
    env.JUDGE_KEY?.length < 24 ||
    !env.JUDGE_KEY ||
    env.JUDGE_KEY === env.WORKSPACE_KEY
  ) return null;
  try {
    const origin = new URL(env.JUDGE_RECEIPT_ORIGIN);
    if (
      origin.origin !== env.JUDGE_RECEIPT_ORIGIN ||
      origin.protocol !== 'https:' ||
      !origin.hostname.startsWith('judge-sandbox---tracehandoff-') ||
      !origin.hostname.endsWith('.run.app')
    ) return null;
    return { origin: origin.origin, evaluation: env.JUDGE_EVALUATION_SHA256 };
  } catch {
    return null;
  }
}

export const sqliteJudgeQuotaSchema = `CREATE TABLE IF NOT EXISTS judge_write_claims (
    id TEXT PRIMARY KEY, client TEXT NOT NULL, created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS judge_claims_time ON judge_write_claims(created_at);
  CREATE INDEX IF NOT EXISTS judge_claims_client_time ON judge_write_claims(client,created_at);`;

export function judgeQuota(db, { perDay = 20, perClientHour = 3 } = {}) {
  const count = db.prepare('SELECT count(*) AS total FROM judge_write_claims WHERE created_at >= ?');
  const countClient = db.prepare(
    'SELECT count(*) AS total FROM judge_write_claims WHERE client = ? AND created_at >= ?',
  );
  const insert = db.prepare('INSERT INTO judge_write_claims VALUES (?,?,?)');
  return async (id, address, now = Date.now()) => {
    const client = createHash('sha256').update(address || 'unknown').digest('hex');
    const startOfDay = Math.floor(now / 86400000) * 86400000;
    if ((await count.get(startOfDay)).total >= perDay || (await countClient.get(client, now - 3600000)).total >= perClientHour) return false;
    await insert.run(id, client, now);
    return true;
  };
}

export function publicJudgeReceipt(receipt, evaluation) {
  return {
    id: receipt.id,
    issueUrl: receipt.issueUrl,
    executedAt: receipt.executedAt,
    evaluationSha256: evaluation,
    version: receipt.version,
    laterContextCount: receipt.laterContextCount,
    policy: receipt.policy.map(({ id, passed }) => ({ id, passed })),
    models: receipt.challenge?.calls?.map(({ model, outcome, attempts }) => ({
      model, outcome, ...(attempts ? { attempts } : {}),
    })) ?? [],
  };
}
