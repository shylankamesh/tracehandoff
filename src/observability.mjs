// @ts-check
import { randomUUID } from 'node:crypto';

/** @param {boolean} enabled @returns {import('express').RequestHandler} */
export function requestLog(enabled) {
  return (req, res, next) => {
    const requestId = randomUUID();
    const started = performance.now();
    res.set('X-Request-ID', requestId);
    if (enabled) {
      res.on('finish', () => {
        console.log(JSON.stringify({
          event: 'http-request',
          requestId,
          method: req.method,
          route: req.route?.path || 'static-or-unmatched',
          status: res.statusCode,
          latencyMs: Math.round(performance.now() - started),
          providerOutcome: res.locals.providerOutcome ?? 'not-run',
        }));
      });
    }
    next();
  };
}
