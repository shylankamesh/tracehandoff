// @ts-check
import express from 'express';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

// Live judge mode lets anyone run the real gate on their own notes: live
// extraction, the two-model challenge, named approval, the 11 TraceGuard checks
// and one signed delivery. The only destination is the sandbox receiver below.
// It runs inside this service, verifies every HMAC signature itself and keeps
// deliveries in memory, so nothing is published outside the deployment.
export const receiverPath = '/api/sandbox-receiver/deliveries';
const maxDeliveries = 500;
const toleranceSeconds = 300;

/** @param {NodeJS.ProcessEnv} env */
export function liveJudgeConfig(env) {
  if (env.LIVE_JUDGE !== 'true' || env.JUDGE_SANDBOX === 'true') return null;
  let origin;
  try {
    origin = new URL(env.LIVE_JUDGE_ORIGIN || '');
  } catch {
    return null;
  }
  if (origin.protocol !== 'https:' || origin.origin !== env.LIVE_JUDGE_ORIGIN) return null;
  const limit = (value, fallback) => {
    const number = Number(value ?? fallback);
    return Number.isSafeInteger(number) && number > 0 ? number : fallback;
  };
  return {
    origin: origin.origin,
    endpoint: origin.origin + receiverPath,
    // Signing and verification happen in the same process, so a fresh secret
    // per instance is enough and no secret needs to be configured.
    secret: randomBytes(32).toString('hex'),
    perClientHour: limit(env.LIVE_JUDGE_WRITES_PER_HOUR, 6),
    perDay: limit(env.LIVE_JUDGE_WRITES_PER_DAY, 60),
  };
}

/** @typedef {{id: string, title: string, owner: string, due: string, quote: string, receivedAt: string, url: string}} Delivery */

/** @param {{secret: string, origin: string, now?: () => number}} options */
export function sandboxReceiver({ secret, origin, now = Date.now }) {
  /** @type {Map<string, Delivery>} */
  const deliveries = new Map();
  const endpoint = origin + receiverPath;
  const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');

  /** @param {string} method @param {Record<string, string>} headers @param {string} body */
  function verified(method, headers, body) {
    const id = headers['Idempotency-Key'] || '';
    const timestamp = headers['X-TraceHandoff-Timestamp'] || '';
    const supplied = headers['X-TraceHandoff-Signature'] || '';
    if (!/^[\w-]{8,80}$/.test(id) || !/^\d{1,12}$/.test(timestamp)) return null;
    if (Math.abs(now() / 1000 - Number(timestamp)) > toleranceSeconds) return null;
    const signed = [timestamp, method, receiverPath, id, body].join('\n');
    const expected = Buffer.from('sha256=' + createHmac('sha256', secret).update(signed).digest('hex'));
    const given = Buffer.from(supplied);
    return given.length === expected.length && timingSafeEqual(given, expected) ? id : null;
  }

  const reply = (status, saved) =>
    Response.json({ id: saved.id, url: saved.url }, { status, headers: { 'Idempotency-Key': saved.id } });

  /**
   * A fetch-compatible handler for the execution destination. Any other URL is
   * refused, so this deployment can only deliver to its own sandbox.
   * @param {string | URL | Request} url @param {RequestInit} [init]
   */
  async function deliver(url, init = {}) {
    if (String(url) !== endpoint) throw new Error('Live judge mode only delivers to the sandbox receiver.');
    const method = init.method || 'GET';
    const headers = /** @type {Record<string, string>} */ (init.headers || {});
    const body = typeof init.body === 'string' ? init.body : '';
    const id = verified(method, headers, body);
    if (!id) return Response.json({ error: 'Signature check failed.' }, { status: 401 });
    const existing = deliveries.get(id);
    if (method === 'GET') return existing ? reply(200, existing) : new Response(null, { status: 404 });
    if (method !== 'POST') return new Response(null, { status: 405 });
    if (existing) return reply(200, existing);
    let item;
    try {
      item = JSON.parse(body);
    } catch {
      return Response.json({ error: 'Invalid delivery.' }, { status: 400 });
    }
    if (item?.id !== id) return Response.json({ error: 'Delivery ID mismatch.' }, { status: 400 });
    /** @type {Delivery} */
    const saved = {
      id,
      title: text(item.title, 200),
      owner: text(item.owner, 80),
      due: text(item.due, 120),
      quote: text(item.quote, 500),
      receivedAt: new Date(now()).toISOString(),
      url: endpoint + '/' + id,
    };
    deliveries.set(id, saved);
    while (deliveries.size > maxDeliveries) deliveries.delete(deliveries.keys().next().value);
    return reply(201, saved);
  }

  // Public, read-only view of one delivery. IDs are random approval UUIDs.
  const router = express.Router();
  router.get(receiverPath + '/:id', (req, res) => {
    const saved = deliveries.get(String(req.params.id));
    if (!saved) return res.status(404).json({ error: 'No delivery with this ID is stored on this instance.' });
    return res.json({
      ...saved,
      receiver: 'TraceHandoff sandbox receiver',
      signature: 'HMAC-SHA256 verified on receipt',
      note: 'Sandbox record held in memory by this deployment. It is removed when the instance restarts.',
    });
  });

  return { router, deliver, deliveries };
}
