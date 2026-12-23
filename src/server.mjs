// @ts-check
import express from 'express';
import helmet from 'helmet';
import { fileURLToPath } from 'node:url';
import { extractLocally } from './local-extract.mjs';
import { runAgent } from './agent.mjs';
import { draftFollowups } from './followup-agent.mjs';
import { templateFollowups } from './followups.mjs';
import { geminiModel, ollamaModel, geminiConfigured, challengerModelIds } from './providers.mjs';
import { configureExecution } from './execution/routes.mjs';
import { challenge, distinctModelNames } from './challenger.mjs';
import { requestLog } from './observability.mjs';
import { groundedAction } from './grounded-action.mjs';
import { createChallengePrecheck } from './challenge-precheck.mjs';
import { liveJudgeConfig, sandboxReceiver } from './execution/live-judge.mjs';

/** @typedef {{name: string, label?: string, generate?: (input: any) => Promise<any>}} Model */
/** @typedef {{model?: string, host?: string, request?: typeof fetch, agentModel?: Model, challengerModelB?: Model, issueRequest?: typeof fetch, env?: NodeJS.ProcessEnv, perClient?: number, dailyModelRuns?: number}} ServerOptions */

export function clientLimiter({ limit, capacity = 5000, windowMs = 600000, clock = Date.now }) {
  // First-seen order also orders expiration. Full capacity rejects new clients
  // until a bucket expires. Requests already denied never allocate more memory.
  const buckets = new Map();
  return (ip) => {
    const now = clock();
    for (const [key, bucket] of buckets) {
      if (now < bucket.expiresAt) break;
      buckets.delete(key);
    }
    const existing = buckets.get(ip);
    if (existing) {
      if (existing.count >= limit) return true;
      existing.count++;
      return false;
    }
    if (limit <= 0 || buckets.size >= capacity) return true;
    buckets.set(ip, { count: 1, expiresAt: now + windowMs });
    return false;
  };
}

// Provider order: an injected model (tests), Gemini when Google credentials are
// configured, Ollama when a model name is given, otherwise the local classifier.
/** @param {ServerOptions} [options] */
export function createServer({
  model = process.env.OLLAMA_MODEL,
  host = process.env.OLLAMA_HOST || 'http://127.0.0.1:11434',
  request,
  agentModel,
  challengerModelB,
  issueRequest,
  env = process.env,
  perClient = Number(env.RATE_LIMIT || 30),
  dailyModelRuns = Number(env.DAILY_MODEL_RUNS || 400),
} = {}) {
  const app = express();
  app.use(requestLog(env.K_SERVICE != null || env.STRUCTURED_LOGS === 'true'));
  if (env.K_SERVICE) app.set('trust proxy', 1);
  const gemini = !agentModel && geminiConfigured(env);
  const [modelAId, modelBId] = challengerModelIds(env);
  let llm = agentModel || (gemini ? null : model ? ollamaModel({ model, host, request }) : null);
  let secondModel = challengerModelB;
  const ready = gemini
    ? geminiModel({ model: modelAId })
        .then((value) => {
          llm = value;
        })
        .catch((error) => console.error('Model setup failed:', error?.name || 'Error'))
    : Promise.resolve();
  const readySecond = gemini && !secondModel
    ? geminiModel({ model: modelBId }).then((value) => { secondModel = value; })
      .catch((error) => console.error('Second challenger setup failed:', error?.name || 'Error'))
    : Promise.resolve();
  const label = () => llm?.label || (gemini ? 'Gemini' : 'Model');
  const local = (notes, reason, explanation = '') => {
    const report = extractLocally(notes);
    return {
      ...report,
      mode: reason ? 'fallback' : 'local',
      ...(reason ? { fallbackReason: reason } : {}),
      status: explanation + report.status,
    };
  };
  let running = 0,
    day = '',
    used = 0;
  const limited = clientLimiter({ limit: perClient });
  const sharedLimits = env.EXECUTION_STORE === 'postgres';
  const budget = async (calls = 1) => {
    if (sharedLimits) {
      try { return await (await execution)?.counters?.model(dailyModelRuns, calls) ?? false; }
      catch { return false; }
    }
    const today = new Date().toISOString().slice(0, 10);
    if (today !== day) {
      day = today;
      used = 0;
    }
    if (used + calls > dailyModelRuns) return false;
    used += calls;
    return true;
  };
  app.use(
    helmet({
      strictTransportSecurity: false,
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'"],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'none'"],
          upgradeInsecureRequests: null,
        },
      },
    }),
  );
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  const live = liveJudgeConfig(env);
  const receiver = live && sandboxReceiver({ secret: live.secret, origin: live.origin });
  if (receiver) app.use(receiver.router);
  app.get('/api/status', async (_req, res) => {
    if (gemini || agentModel) {
      await ready;
      return res.json({
        model: true,
        available: Boolean(llm),
        provider: label(),
        name: llm?.name || env.GEMINI_MODEL || 'gemini',
      });
    }
    let available = false;
    if (model) {
      try {
        const response = await (request || fetch)(new URL('/api/tags', host), {
          signal: AbortSignal.timeout(2000),
        });
        const models = response.ok ? (await response.json()).models : [];
        available = models.some(({ name }) => name === model || name === model + ':latest');
      } catch {
        available = false;
      }
    }
    return res.json({ model: Boolean(model), available });
  });
  const guard = async (req, res, next) => {
    if (!req.is('application/json')) return res.status(415).json({ error: 'Expected JSON.' });
    let rateLimited;
    try {
      if (sharedLimits) {
        const counters = (await execution)?.counters;
        if (!counters) return res.status(503).json({ error: 'Shared request limits are unavailable.' });
        rateLimited = !(await counters.client(req.ip, perClient));
      } else rateLimited = limited(req.ip);
    } catch {
      return res.status(503).json({ error: 'Shared request limits are unavailable.' });
    }
    if (rateLimited)
      return res.status(429).json({ error: 'Too many requests. Try again in a few minutes.' });
    if (running >= 4) return res.status(429).json({ error: 'Extraction is busy. Try again shortly.' });
    return next();
  };
  const evaluateChallenge = async (input) => {
    await Promise.all([ready, readySecond]);
    const models = [llm, secondModel];
    const onFailure = (failure) => console.error(JSON.stringify({ event: 'challenger-attempt-failed', ...failure }));
    if (!distinctModelNames(llm?.name, secondModel?.name) || running >= 4) {
      return challenge(input, models.map((value) => value && { name: value.name }), { onFailure });
    }
    running++;
    try {
      if (!(await budget(2))) {
        return challenge(input, models.map((value) => value && { name: value.name }), { onFailure });
      }
      return await challenge(input, models, {
        reserveRetry: () => budget(), earlyHold: env.CHALLENGE_EARLY_HOLD === 'true',
        hedgeAfterMs: env.CHALLENGE_HEDGE === 'true' ? 6000 : 0, onFailure,
      });
    } finally {
      running--;
    }
  };
  const precheckEnabled = env.CHALLENGE_PRECHECK === 'true';
  const precheck = createChallengePrecheck({ run: evaluateChallenge });
  const modelsForKey = () => [llm?.name, secondModel?.name];
  const execution = configureExecution(env, receiver ? receiver.deliver : issueRequest, async (input) => {
    const cached = precheckEnabled && await precheck.take(input, modelsForKey());
    if (cached && cached.status !== 'unavailable') return { ...cached, background: true };
    return evaluateChallenge(input);
  }, live).catch(() => {
    console.error('Issue execution storage could not be opened.');
    return null;
  });
  app.locals.closeExecution = async () => (await execution)?.close();
  app.get('/api/health', async (_req, res) => {
    const [, , integration] = await Promise.all([ready, readySecond, execution]);
    const modelReady = Boolean(llm);
    const executionEnabled = Boolean(integration);
    const policyReady = distinctModelNames(llm?.name, secondModel?.name);
    const ok = (!gemini || modelReady) && (!executionEnabled || policyReady);
    return res.status(ok ? 200 : 503).json({
      ok,
      version: env.APP_VERSION || null,
      models: {
        extraction: { name: llm?.name || (gemini ? modelAId : null), available: modelReady },
        challengerB: { name: secondModel?.name || (gemini ? modelBId : null), available: Boolean(secondModel) },
      },
      executionEnabled,
      ...(integration?.live ? { liveJudge: true } : {}),
    });
  });
  app.get('/api/execution/status', async (_req, res) => {
    const integration = await execution;
    return res.json({
      repository: integration?.destination.kind === 'github' ? integration.repository : null,
      ...(integration?.destination.kind === 'webhook'
        ? { destination: { kind: 'webhook', label: integration.destination.label } } : {}),
      ...(integration?.sandbox ? { judgeSandbox: true } : {}),
      ...(integration?.live ? { liveJudge: true } : {}),
    });
  });
  app.get('/api/execution/receipt/:id', async (req, res) => {
    const integration = await execution;
    return integration?.sandbox ? integration.receipt(req, res) : res.sendStatus(404);
  });
  const executionRoute = (handler) => async (req, res, next) => {
    const integration = await execution;
    if (!integration)
      return res.status(503).json({ error: 'Execution is unavailable in this workspace.' });
    return integration.authorize(req, res, () => Promise.resolve(integration[handler](req, res)).catch(next));
  };
  app.post('/api/execution/approve', express.json({ limit: '80kb' }), guard, executionRoute('approve'));
  app.post(
    '/api/execution/commitments/:id/status',
    express.json({ limit: '80kb' }),
    guard,
    executionRoute('lifecycle'),
  );
  app.post(
    '/api/execution/commitments/:id/holds/:holdId/resolve',
    express.json({ limit: '2kb' }),
    guard,
    executionRoute('resolveHold'),
  );
  app.get('/api/execution/commitments/:id', executionRoute('timeline'));
  app.post('/api/execution/:id/revoke', guard, executionRoute('revoke'));
  app.post(
    '/api/execution/:id/reconcile',
    express.json({ limit: '2kb' }),
    guard,
    executionRoute('reconcile'),
  );
  app.post('/api/execution/watch', express.json({ limit: '80kb' }), guard, executionRoute('watch'));
  app.post('/api/execution/:id', guard, executionRoute('execute'));
  app.post('/api/extract', express.json({ limit: '80kb' }), guard, async (req, res) => {
    const notes = req.body?.notes;
    if (typeof notes !== 'string' || !notes.trim() || notes.length > 12000) {
      return res.status(400).json({ error: 'Enter 1–12,000 characters of meeting notes.' });
    }
    running++;
    try {
      await ready;
      if (!llm)
        return res.json(
          gemini ? local(notes, 'model-unavailable', 'Gemini could not start. ') : local(notes),
        );
      if (!(await budget())) {
        res.locals.providerOutcome = 'budget-exceeded';
        return res.json(local(notes, 'model-budget', 'The shared demo reached its daily model limit. '));
      }
      const report = await runAgent(notes, llm);
      if (precheckEnabled && typeof req.body.meetingDate === 'string') {
        const meetingDate = req.body.meetingDate;
        void Promise.all([execution, readySecond]).then(([integration]) => {
          if (!integration || running >= 3 || !distinctModelNames(llm?.name, secondModel?.name)) return;
          // Reserve one existing concurrency slot for foreground requests.
          const limit = 3 - running;
          let scheduled = 0;
          for (const item of report.items) {
            if (scheduled >= limit) break;
            if (item.kind !== 'action' || !item.ownerSpan) continue;
            const { action, reasons } = groundedAction(notes, {
              quote: item.quote, start: item.start, taskSpan: item.taskSpan,
              ownerSpan: item.ownerSpan, dueSpan: item.dueSpan,
              participants: [item.ownerSpan], meetingDate,
            });
            if (action && reasons.length === 0) {
              precheck.start({ notes, claim: action }, modelsForKey());
              scheduled++;
            }
          }
        }).catch(() => {});
      }
      res.locals.providerOutcome = 'completed';
      return res.json(report);
    } catch (error) {
      console.error(
        'Model run failed:',
        error?.name || 'Error',
        typeof error?.status === 'number' ? error.status : '',
      );
      res.locals.providerOutcome = 'failed-fallback';
      return res.json(local(notes, 'model-failed', label() + ' did not return usable output. '));
    } finally {
      running--;
    }
  });
  app.post('/api/followups', express.json({ limit: '80kb' }), guard, async (req, res) => {
    const { items, meeting } = req.body || {};
    if (!Array.isArray(items) || !items.length || items.length > 24) {
      return res.status(400).json({ error: 'Approve 1–24 items first.' });
    }
    const title = typeof meeting === 'string' ? meeting.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
    running++;
    try {
      await ready;
      return res.json(
        llm && await budget() ? await draftFollowups(items, title, llm) : templateFollowups(items, title),
      );
    } catch {
      return res.json(templateFollowups(items, title));
    } finally {
      running--;
    }
  });
  app.use(
    express.static(fileURLToPath(new URL('../public', import.meta.url)), {
      cacheControl: false,
      etag: false,
      lastModified: false,
    }),
  );
  app.use((_req, res) => res.status(404).json({ error: 'Route not found.' }));
  app.use((error, _req, res, _next) => {
    const code = [400, 413, 415].includes(error.status) ? error.status : 500;
    return res
      .status(code)
      .json({
        error: {
          400: 'Invalid JSON.',
          413: 'Request is too large.',
          415: 'Unsupported request encoding.',
          500: 'Could not process request.',
        }[code],
      });
  });
  return app;
}
