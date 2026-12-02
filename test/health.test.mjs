import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from '../server.mjs';

test('health exposes the build, adapter initialization and write availability without credentials', async (t) => {
  const env = { APP_VERSION: 'a'.repeat(40), WORKSPACE_KEY: 'private-fixture-key' };
  const server = createServer({ env }).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/health');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('X-Request-ID'), /^[0-9a-f-]{36}$/i);
  assert.deepEqual(await response.json(), {
    ok: true,
    version: env.APP_VERSION,
    models: { extraction: { name: null, available: false }, challengerB: { name: null, available: false } },
    executionEnabled: false,
  });
});
