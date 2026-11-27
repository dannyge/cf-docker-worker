import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';

test('normalizes mirror prefixes without changing repository names', async () => {
  const originalFetch = globalThis.fetch;
  const forwarded = [];
  globalThis.fetch = async (url) => {
    forwarded.push(url);
    return new Response(null, { status: 401, headers: {
      'WWW-Authenticate': 'Bearer realm="https://auth.docker.io/token",service="registry.docker.io",scope="repository:calciumion/new-api:pull"',
    } });
  };
  try {
    for (const path of [
      '/v2/secret/v2/calciumion/new-api/manifests/latest',
      '/v2/secret/calciumion/new-api/manifests/latest',
      '/secret/v2/calciumion/new-api/manifests/latest',
      '/v2/calciumion/new-api/manifests/latest?token=secret',
    ]) {
      const response = await worker.fetch(new Request('https://mirror.example' + path), { SECRET_TOKEN: 'secret' });
      assert.equal(response.status, 401);
      assert.match(response.headers.get('WWW-Authenticate'), /repository:calciumion\/new-api:pull/);
    }
    assert.deepEqual(forwarded, Array(4).fill('https://registry-1.docker.io/v2/calciumion/new-api/manifests/latest'));
    await worker.fetch(new Request('https://mirror.example/v2/secret/v2/myorg/auth-service/manifests/latest'), { SECRET_TOKEN: 'secret' });
    assert.equal(forwarded.at(-1), 'https://registry-1.docker.io/v2/myorg/auth-service/manifests/latest');
    assert.equal((await worker.fetch(new Request('https://mirror.example/v2/secret/v2/'), { SECRET_TOKEN: 'secret' })).status, 200);
    assert.equal((await worker.fetch(new Request('https://mirror.example/v2/other/v2/'), { SECRET_TOKEN: 'secret' })).status, 404);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
