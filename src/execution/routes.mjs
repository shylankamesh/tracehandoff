// @ts-check
import { timingSafeEqual } from 'node:crypto';
import { sourceHash as hash } from '../traceguard.mjs';
import { judgeRepository, judgeSandboxConfig } from '../judge-sandbox.mjs';
import { openStore } from './store.mjs';
import { createIdentityMatcher } from './identity.mjs';
import { createHolds } from './holds.mjs';
import { createApproval } from './approvals.mjs';
import { createLifecycle } from './lifecycle.mjs';
import { createDelivery } from './delivery.mjs';
import { githubDestination, webhookDestination } from './destinations.mjs';
import { postgresCounters } from './counters.mjs';
import { liveJudgeConfig } from './live-judge.mjs';
import { createWatcher } from './watcher.mjs';

/** @param {NodeJS.ProcessEnv} env @param {typeof fetch} [request] @param {(input: any) => Promise<any>} [evaluateChallenge] @param {ReturnType<typeof liveJudgeConfig>} [live] */
export async function configureExecution(env, request = fetch, evaluateChallenge, live = liveJudgeConfig(env)) {
  const { ISSUE_REPOSITORY, ISSUE_TOKEN: token, WORKSPACE_KEY: key, EXECUTION_DB: path,
    EXECUTION_STORE, EXECUTION_DATABASE_SCHEMA = 'public' } = env;
  const sandbox = judgeSandboxConfig(env);
  if (env.LIVE_JUDGE === 'true' && !live) return null;
  const accessKey = sandbox ? env.JUDGE_KEY : key;
  if ((env.JUDGE_SANDBOX === 'true' || ISSUE_REPOSITORY === judgeRepository) && !sandbox) return null;
  if (!live && (!accessKey || accessKey.length < 24)) return null;
  let destination;
  if (live) {
    destination = webhookDestination(live.endpoint, live.secret, request);
    if (destination) destination.label = 'Built-in sandbox receiver';
  } else if (env.EXECUTION_DESTINATION === 'webhook' && !sandbox) {
    destination = webhookDestination(env.EXECUTION_WEBHOOK_URL, env.EXECUTION_WEBHOOK_SECRET, request);
  } else if (!env.EXECUTION_DESTINATION || env.EXECUTION_DESTINATION === 'github') {
    if (/^[\w.-]+\/[\w.-]+$/.test(ISSUE_REPOSITORY || '') && token) {
      destination = githubDestination(ISSUE_REPOSITORY, token, sandbox, request);
    }
  }
  if (!destination) return null;
  const { id: repository } = destination;
  if (EXECUTION_STORE && !['sqlite', 'postgres'].includes(EXECUTION_STORE)) return null;
  const databaseUrl = env.EXECUTION_DATABASE_URL || cloudSqlUrl(env);
  const storage = EXECUTION_STORE === 'postgres'
    ? databaseUrl && { connectionString: databaseUrl, schema: EXECUTION_DATABASE_SCHEMA }
    : path || (live ? ':memory:' : undefined);
  if (!storage) return null;

  const store = await openStore(storage);
  const expectedKey = live ? null : Buffer.from(hash(accessKey), 'hex');
  const holds = createHolds({ store, repository });
  const matchCommitments = await createIdentityMatcher({ store, repository });
  const approve = createApproval({ store, repository, sandbox, evaluateChallenge, holds, matchCommitments });
  const lifecycle = createLifecycle({ store, repository, holds });
  const delivery = createDelivery({ store, destination, sandbox, live });
  // Public modes share one store between visitors, so they must name the commitments to recheck.
  const { watch } = createWatcher({ store, repository, holds, evaluateChallenge, requireIds: Boolean(live || sandbox) });

  /** @param {import('express').Request<Record<string, string>> & {operator?: string}} req @param {import('express').Response} res @param {import('express').NextFunction} next */
  function authorize(req, res, next) {
    const supplied = req.get(sandbox ? 'X-Judge-Key' : 'X-Workspace-Key') || '';
    // Live judge mode needs no key: its only destination is the built-in receiver.
    if (expectedKey && !timingSafeEqual(Buffer.from(hash(supplied), 'hex'), expectedKey)) {
      return res.status(401).json({ error: 'A workspace operator key is required.' });
    }
    const operator = req.get('X-Operator')?.trim();
    if (sandbox && operator !== 'Judge') {
      return res.status(400).json({ error: 'Judge sandbox execution requires the operator name Judge.' });
    }
    if (!operator || operator.length > 60 || [...operator].some((value) => value.charCodeAt(0) < 32)) {
      return res.status(400).json({ error: 'A named operator is required in X-Operator.' });
    }
    req.operator = operator;
    next();
  }

  return { repository, destination, sandbox: Boolean(sandbox), live, authorize, approve, watch, ...lifecycle, ...delivery,
    close: store.db.close,
    counters: store.postgres ? postgresCounters(store) : null, resolveHold: holds.resolveHold };
}

/** @param {NodeJS.ProcessEnv} env */
function cloudSqlUrl(env) {
  const { EXECUTION_CLOUD_SQL_INSTANCE: instance, EXECUTION_DATABASE_USER: user,
    EXECUTION_DATABASE_PASSWORD: password, EXECUTION_DATABASE_NAME: name } = env;
  if (!instance || !/^[\w.-]+:[\w-]+:[\w-]+$/.test(instance) || !user || !password || !name) return null;
  const url = new URL('postgresql://localhost/');
  url.username = user;
  url.password = password;
  url.pathname = '/' + encodeURIComponent(name);
  url.searchParams.set('host', '/cloudsql/' + instance);
  return url.href;
}
