// Run: node --test test/
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// Minimal chrome.* stub for the service-worker modules.
const store = {};
globalThis.chrome = {
  storage: { local: {
    get: async (k) => (typeof k === 'string' ? { [k]: store[k] } : Object.fromEntries(k.map((x) => [x, store[x]]))),
    set: async (o) => Object.assign(store, o),
  } },
  identity: {
    getRedirectURL: () => 'https://abc.chromiumapp.org/',
    launchWebAuthFlow: async ({ url }) => { globalThis.lastAuthUrl = url; return 'https://abc.chromiumapp.org/#access_token=TOK&expires_in=3600&token_type=bearer'; },
  },
};

let calls;
beforeEach(() => {
  calls = [];
  for (const k of Object.keys(store)) delete store[k];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url).includes('slack.com')) return new Response(JSON.stringify({ ok: true }));
    return new Response('{}', { status: 200 });
  };
});

const blob = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' });

test('slack posts multipart image with bearer token', async () => {
  const slack = await import('../src/providers/slack.js');
  await slack.sync({ blob, settings: { slackToken: 'xoxp-1' } });
  assert.equal(calls[0].url, 'https://slack.com/api/users.setPhoto');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer xoxp-1');
  assert.ok(calls[0].init.body.get('image') instanceof Blob);
});

test('slack surfaces API errors', async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({ ok: false, error: 'missing_scope' }));
  const slack = await import('../src/providers/slack.js');
  await assert.rejects(slack.sync({ blob, settings: { slackToken: 'x' } }), /missing_scope/);
});

test('microsoft PUTs raw bytes to /me/photo/$value after implicit auth', async () => {
  const ms = await import('../src/providers/microsoft.js');
  await ms.sync({ blob, settings: { msClientId: 'cid' } });
  const auth = new URL(globalThis.lastAuthUrl);
  assert.equal(auth.searchParams.get('response_type'), 'token');
  assert.equal(auth.searchParams.get('scope'), 'User.ReadWrite');
  assert.equal(calls[0].url, 'https://graph.microsoft.com/v1.0/me/photo/$value');
  assert.equal(calls[0].init.method, 'PUT');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer TOK');
});

test('gravatar uploads with select_avatar and email hash, indexed scopes', async () => {
  const g = await import('../src/providers/gravatar.js');
  await g.sync({ blob, settings: { gravatarClientId: 'gid', gravatarEmail: ' Me@Example.com ' } });
  const auth = new URL(globalThis.lastAuthUrl);
  assert.equal(auth.searchParams.get('scope[0]'), 'auth');
  assert.equal(auth.searchParams.get('scope[1]'), 'gravatar-profile:manage');
  const u = new URL(calls[0].url);
  assert.equal(u.pathname, '/v3/me/avatars');
  assert.equal(u.searchParams.get('select_avatar'), 'true');
  // sha256("me@example.com")
  assert.equal(u.searchParams.get('selected_email_hash'), '8c2a47d3bdb8d3096a6479f53eac3b724291db5f1c31611100f675be5537329d');
});

test('cached token is reused until expiry', async () => {
  const g = await import('../src/providers/gravatar.js');
  await g.sync({ blob, settings: { gravatarClientId: 'gid' } });
  globalThis.lastAuthUrl = null;
  await g.sync({ blob, settings: { gravatarClientId: 'gid' } });
  assert.equal(globalThis.lastAuthUrl, null);
});
