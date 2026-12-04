import autocannon from 'autocannon';
import { randomBytes } from 'node:crypto';

const [url, mode, maximum] = process.argv.slice(2);
if (!['extraction', 'approval'].includes(mode) || !['1', '3'].includes(maximum) ||
    !/^https:\/\/load-[13]---tracehandoff-[a-z0-9-]+\.a\.run\.app$/.test(url || '') ||
    !url.startsWith('https://load-' + maximum + '---')) {
  throw new Error('Use a dedicated load-1 or load-3 preview URL and select extraction or approval.');
}
const secret = process.env.LOAD_PREVIEW_KEY;
if (!secret || secret.length < 32) throw new Error('Set the isolated preview operator key.');
const status = await fetch(url + '/api/health').then(r => r.json());
if (!status.ok || !status.models.extraction.name.startsWith('Load fixture')) throw new Error('Fixture health check failed.');
const workers = new Set();
const responseTimes = [];
let verifiedResponses = 0;
const prefix = randomBytes(5).toString('hex');
let sequence = 0;
function input() {
  const ownerSpan = 'Mira';
  const taskSpan = 'inspect artifact' + prefix + (++sequence);
  const dueSpan = '2026-12-11';
  const notes = ownerSpan + ' will ' + taskSpan + ' by ' + dueSpan + '.';
  return mode === 'approval' ? {
    notes, quote: notes, start: 0, ownerSpan, taskSpan, dueSpan, meetingDate: '2026-12-04',
    participants: [ownerSpan], confirmed: true, acknowledged: [],
  } : { notes };
}
const run = autocannon({
  url,
  connections: 24,
  duration: 20,
  overallRate: 45,
  timeout: 15,
  requests: [{
    method: 'POST',
    path: mode === 'extraction' ? '/api/extract' : '/api/execution/approve',
    headers: { 'Content-Type': 'application/json', 'X-Workspace-Key': secret, 'X-Operator': 'Synthetic load operator' },
    setupRequest: request => ({ ...request, body: JSON.stringify(input()) }),
    onResponse: (status, body, _context, headers) => {
      const worker = Object.entries(headers || {}).find(([name]) =>
        name.toLowerCase() === 'x-tracehandoff-fixture-worker')?.[1];
      if (worker) workers.add(worker);
      if (status === 200) {
        try {
          const result = JSON.parse(body);
          if (mode === 'extraction' ? result.mode === 'fallback' : result.challenge?.status === 'clear') {
            verifiedResponses++;
          }
        } catch {}
      }
    },
  }],
}, (error, result) => {
  if (error) {
    console.error(error.message);
    process.exitCode = 1;
    return;
  }
  responseTimes.sort((a, b) => a - b);
  console.log(JSON.stringify({
    mode, maxInstances: Number(maximum), workerCountObserved: workers.size,
    requestsPerSecond: result.requests.average,
    p95Ms: responseTimes[Math.ceil(responseTimes.length * 0.95) - 1] ?? null,
    http: result.statusCodeStats, transportErrors: result.errors, timeouts: result.timeouts,
    non2xx: result.non2xx, verifiedResponses, totalRequests: result.requests.total, durationSeconds: result.duration,
  }, null, 2));
});
run.on('response', (_client, _statusCode, _responseBytes, duration) => {
  if (Number.isFinite(duration)) responseTimes.push(duration);
});
run.on('error', () => { process.exitCode = 1; });
