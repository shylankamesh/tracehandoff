import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('the live harness accepts the app’s Vertex configuration without an API key', () => {
  const cwd = fileURLToPath(new URL('../', import.meta.url));
  const env = {
    ...process.env,
    GEMINI_API_KEY: '',
    GOOGLE_API_KEY: '',
    GOOGLE_GENAI_USE_VERTEXAI: 'false',
    GOOGLE_GENAI_USE_ENTERPRISE: 'true',
    GOOGLE_CLOUD_PROJECT: 'test-project',
    GOOGLE_CLOUD_LOCATION: 'global',
    GEMINI_MODEL: 'test-model',
    CHALLENGER_MODEL_B: 'test-model',
  };
  const args = ['evaluation/architecture-runner.mjs', 'evaluation/architecture-dev.json', '--live'];
  const vertex = spawnSync(process.execPath, args, { cwd, env, encoding: 'utf8' });
  assert.equal(vertex.status, 1);
  // This validation keeps the test offline while proving the Vertex-only gate passed.
  assert.match(vertex.stderr, /requires two distinct model IDs/);
  const unconfigured = spawnSync(process.execPath, args, {
    cwd,
    env: { ...env, GOOGLE_CLOUD_PROJECT: '' },
    encoding: 'utf8',
  });
  assert.equal(unconfigured.status, 1);
  assert.match(unconfigured.stderr, /needs a Gemini API key or Vertex AI project configuration/);
});
