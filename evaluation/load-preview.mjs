import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import express from 'express';
import { createServer } from '../server.mjs';
import { proposalSchema } from '../src/agent.mjs';

const { K_REVISION: revision, TRACEHANDOFF_FIXTURE: mode, WORKSPACE_KEY: key } = process.env;
if (!['load', 'receiver'].includes(mode) || !revision?.startsWith('tracehandoff-' + mode + '-') ||
    !key || key.length < 32 || process.env.JUDGE_SANDBOX === 'true') {
  throw new Error('Use only on an isolated TraceHandoff test revision.');
}
const app = express();
const worker = randomUUID().slice(0, 12);
app.use((_req, res, next) => {
  res.set('X-TraceHandoff-Fixture-Worker', worker);
  next();
});

if (mode === 'load') {
  const fixture = {
    name: 'Load fixture A',
    async generate(input) {
      if (input.schema === proposalSchema) throw new Error('Synthetic provider unavailable');
      return { counterEvidence: [] };
    },
  };
  app.use(createServer({
    agentModel: fixture,
    challengerModelB: { ...fixture, name: 'Load fixture B' },
    // Never use an external write destination from a load fixture.
    issueRequest: async () => Response.json({ number: 1 }, { status: 201 }),
  }));
} else {
  const secret = process.env.EXECUTION_WEBHOOK_SECRET;
  if (!secret || secret.length < 32) throw new Error('Supply the receiver signing secret.');
  // The single-instance receiver is temporary and handles only synthetic data.
  const deliveries = new Map();
  app.get('/health', (_req, res) => res.json({ ok: true, fixture: 'signed-webhook-receiver' }));
  app.all('/delivery', express.text({ type: 'application/json', limit: '4kb' }), (req, res) => {
    const id = req.get('Idempotency-Key');
    const timestamp = req.get('X-TraceHandoff-Timestamp');
    const signature = req.get('X-TraceHandoff-Signature') || '';
    const body = req.method === 'POST' ? req.body : '';
    if (!['GET', 'POST'].includes(req.method) || !/^[\da-f-]{36}$/.test(id || '') ||
        !/^\d{10}$/.test(timestamp || '') || Math.abs(Date.now() / 1000 - Number(timestamp)) > 120 ||
        !/^sha256=[\da-f]{64}$/.test(signature) || typeof body !== 'string') {
      return res.sendStatus(400);
    }
    const signed = [timestamp, req.method, '/delivery', id, body].join('\n');
    const expected = createHmac('sha256', secret).update(signed).digest();
    if (!timingSafeEqual(expected, Buffer.from(signature.slice(7), 'hex'))) return res.sendStatus(403);
    let delivery = deliveries.get(id);
    if (req.method === 'GET' && !delivery) return res.sendStatus(404);
    const alreadyStored = Boolean(delivery);
    if (req.method === 'POST') {
      let event;
      try { event = JSON.parse(body); } catch { return res.sendStatus(400); }
      if (event.id !== id || typeof event.quote !== 'string' || !event.quote.includes('synthetic')) {
        return res.sendStatus(400);
      }
      if (delivery && delivery.body !== body) return res.sendStatus(409);
      if (!delivery) {
        if (deliveries.size >= 20) return res.sendStatus(429);
        const origin = new URL(process.env.TH_RECEIVER_ORIGIN);
        if (origin.protocol !== 'https:' || !origin.hostname.startsWith('signed-receiver---tracehandoff-')) {
          return res.sendStatus(503);
        }
        delivery = { body, receipt: { id, url: new URL('/delivery', origin).href } };
        deliveries.set(id, delivery);
        console.log(JSON.stringify({ event: 'synthetic-webhook-stored', id, count: deliveries.size }));
      }
    }
    return res.set('Idempotency-Key', id).status(alreadyStored ? 200 : 201).json(delivery.receipt);
  });
}
app.listen(Number(process.env.PORT || 8080), '0.0.0.0');
