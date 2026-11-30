import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBackend } from '../src/services/backend.mjs';

function fixture(handle) {
  const map = new Map();
  const backend = createBackend({
    url: 'https://campus-test.example/',
    key: 'test-key',
    storage: {
      getItem: key => map.get(key) ?? null,
      setItem: (key, value) => map.set(key, value),
      removeItem: key => map.delete(key),
    },
    fetcher: (url, init) => handle(new URL(url), init),
  });
  return { backend, map };
}
const token = (access_token, expiresIn = 3600) => ({ access_token, refresh_token: 'refresh', expires_in: expiresIn });

test('auth reports invalid credentials and requires a session for RPCs', async () => {
  const { backend, map } = fixture(() => Response.json({ msg: 'Invalid login credentials' }, { status: 400 }));
  await assert.rejects(backend.signIn('student@example.test', 'incorrect'), /Invalid login credentials/);
  await assert.rejects(backend.rpc('campus_bootstrap'), /sign in/);
  assert.equal(map.size, 0);
});

test('a near-expiry token is refreshed once and logout clears local credentials', async () => {
  let refreshes = 0;
  let loggedOut = false;
  const { backend, map } = fixture((url, init) => {
    const grant = url.searchParams.get('grant_type');
    if (grant === 'password') return Response.json(token('old', 1));
    if (grant === 'refresh_token') {
      refreshes++;
      return Response.json(token('new'));
    }
    assert.equal(init.headers.Authorization, 'Bearer new');
    if (url.pathname.endsWith('/logout')) loggedOut = true;
    return Response.json({});
  });
  await backend.signIn('student@example.test', 'valid-password');
  await Promise.all([backend.rpc('campus_bootstrap'), backend.rpc('campus_bootstrap')]);
  assert.equal(refreshes, 1);
  await backend.signOut();
  assert.equal(loggedOut, true);
  assert.equal(backend.hasSession(), false);
  assert.equal(map.size, 0);
});

test('an unusable refresh token expires the session', async () => {
  const { backend } = fixture(url => {
    if (url.searchParams.get('grant_type') === 'password') return Response.json(token('old', 1));
    return Response.json({ msg: 'Refresh token expired' }, { status: 400 });
  });
  await backend.signIn('student@example.test', 'valid-password');
  await assert.rejects(backend.rpc('campus_bootstrap'), /Refresh token expired/);
  assert.equal(backend.hasSession(), false);
});
