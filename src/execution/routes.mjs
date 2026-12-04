// @ts-check
import { timingSafeEqual } from 'node:crypto';
import { sourceHash as hash } from '../traceguard.mjs';
import { judgeRepository, judgeSandboxConfig } from '../judge-sandbox.mjs';
import { openStore } from './store.mjs';
import { createIdentityMatcher } from './identity.mjs';
import { createHolds } from './holds.mjs';
import { createApproval } from './approvals.mjs';
import { createLifecycle } from './lifecycle.mjs';
import { createGitHub } from './github.mjs';

/** @param {NodeJS.ProcessEnv} env @param {typeof fetch} [request] @param {(input: any) => Promise<any>} [evaluateChallenge] */
export async function configureExecution(env, request = fetch, evaluateChallenge) {
  const { ISSUE_REPOSITORY: repository, ISSUE_TOKEN: token, WORKSPACE_KEY: key, EXECUTION_DB: path,
    EXECUTION_STORE, EXECUTION_DATABASE_SCHEMA = 'public' } = env;
  const sandbox = judgeSandboxConfig(env);
  const accessKey = sandbox ? env.JUDGE_KEY : key;
  if ((env.JUDGE_SANDBOX === 'true' || repository === judgeRepository) && !sandbox) return null;
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository || '') || !token || !accessKey || accessKey.length < 24) return null;
  if (EXECUTION_STORE && !['sqlite', 'postgres'].includes(EXECUTION_STORE)) return null;
  const databaseUrl = env.EXECUTION_DATABASE_URL || cloudSqlUrl(env);
  const storage = EXECUTION_STORE === 'postgres'
    ? databaseUrl && { connectionString: databaseUrl, schema: EXECUTION_DATABASE_SCHEMA }
    : path;
  if (!storage) return null;

  const store = await openStore(storage);
  const expectedKey = Buffer.from(hash(accessKey), 'hex');
  const holds = createHolds({ store, repository });
  const matchCommitments = await createIdentityMatcher({ store, repository });
  const approve = createApproval({ store, repository, sandbox, evaluateChallenge, holds, matchCommitments });
  const lifecycle = createLifecycle({ store, repository, holds });
  const github = createGitHub({ store, repository, sandbox, token, request });

  /** @param {import('express').Request<Record<string, string>> & {operator?: string}} req @param {import('express').Response} res @param {import('express').NextFunction} next */
  function authorize(req, res, next) {
    const supplied = req.get(sandbox ? 'X-Judge-Key' : 'X-Workspace-Key') || '';
    if (!timingSafeEqual(Buffer.from(hash(supplied), 'hex'), expectedKey)) {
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

  return { repository, sandbox: Boolean(sandbox), authorize, approve, ...lifecycle, ...github, resolveHold: holds.resolveHold };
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
