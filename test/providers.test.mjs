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

test('mastodon PATCHes update_credentials with avatar', async () => {
  const m = await import('../src/providers/mastodon.js');
  await m.sync({ blob, settings: { mastodonInstance: 'mastodon.social', mastodonToken: 'mt' } });
  assert.equal(calls[0].url, 'https://mastodon.social/api/v1/accounts/update_credentials');
  assert.equal(calls[0].init.method, 'PATCH');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer mt');
  assert.ok(calls[0].init.body.get('avatar') instanceof Blob);
});

test('bluesky logs in, uploads blob, keeps existing profile fields', async () => {
  const b = await import('../src/providers/bluesky.js');
  const blobRef = { $type: 'blob', ref: { $link: 'bafy' }, mimeType: 'image/jpeg', size: 3 };
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const u = new URL(url);
    const m = u.pathname.replace('/xrpc/', '');
    if (m === 'com.atproto.server.createSession') return Response.json({ accessJwt: 'jwt', did: 'did:plc:me',
      didDoc: { service: [{ id: '#atproto_pds', serviceEndpoint: 'https://pds.example' }] } });
    if (m === 'com.atproto.repo.uploadBlob') return Response.json({ blob: blobRef });
    if (m === 'com.atproto.repo.getRecord') return Response.json({ cid: 'cid1', value: { $type: 'app.bsky.actor.profile', displayName: 'Onur', description: 'bio' } });
    if (m === 'com.atproto.repo.putRecord') return Response.json({ uri: 'at://x', cid: 'cid2' });
    return new Response('{}', { status: 404 });
  };
  await b.sync({ blob, settings: { bskyHandle: '@me.bsky.social', bskyAppPassword: 'app-pw' } });
  assert.equal(JSON.parse(calls[0].init.body).identifier, 'me.bsky.social');
  assert.equal(new URL(calls[1].url).origin, 'https://pds.example');
  const put = JSON.parse(calls[3].init.body);
  assert.equal(put.swapRecord, 'cid1');
  assert.equal(put.record.displayName, 'Onur');
  assert.equal(put.record.description, 'bio');
  assert.deepEqual(put.record.avatar, blobRef);
});

test('every automation platform has a recipe and matching hosts', async () => {
  const { PLATFORMS } = await import('../src/lib/platforms.js');
  await import('../src/content/recipes.js');
  for (const p of PLATFORMS.filter((x) => x.kind === 'automation')) {
    const r = globalThis.OMNIPIC_RECIPES[p.id];
    assert.ok(r, `recipe for ${p.id}`);
    assert.deepEqual(r.hosts, p.hosts, `hosts for ${p.id}`);
    assert.ok(r.steps.some((s) => s.file), `file step for ${p.id}`);
    assert.ok(p.hosts.includes(new URL(p.url).host), `url host for ${p.id}`);
  }
});

test('dev reload watches every extension source file', async () => {
  const { WATCHED_FILES } = await import('../src/dev/reload.js');
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const root = fileURLToPath(new URL('..', import.meta.url));
  const walk = (d) => fs.readdirSync(path.join(root, d), { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(path.posix.join(d, e.name)) : [path.posix.join(d, e.name)]));
  const actual = ['manifest.json', ...['src', 'popup', 'options', '_locales'].flatMap(walk)].filter((f) => /\.(js|css|html|json)$/.test(f)).sort();
  assert.deepEqual([...WATCHED_FILES].sort(), actual);
});

test('every session cookie check has host permission for its site', async () => {
  const { PLATFORMS } = await import('../src/lib/platforms.js');
  const fs = await import('node:fs');
  const manifest = JSON.parse(fs.readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
  assert.ok(manifest.permissions.includes('cookies'));
  const allowed = (url) => manifest.host_permissions.some((pat) => {
    const re = new RegExp(`^${pat.replace(/[.]/g, '\.').replace(/\*/g, '[^/]*')}$`);
    return re.test(url) || re.test(`${url}x`);
  });
  for (const p of PLATFORMS.filter((x) => x.session)) {
    assert.ok(allowed(p.session.url), `host permission for ${p.id} session check`);
    assert.ok(p.session.cookie, `cookie name for ${p.id}`);
  }
});

test('recipes never match on visible text or localized labels', async () => {
  await import('../src/content/recipes.js');
  for (const [id, r] of Object.entries(globalThis.OMNIPIC_RECIPES)) {
    const all = [...(r.avatar || []), ...r.steps.flatMap((s) => [s.click, s.save, s.file, s.when, s.frame].flat().filter(Boolean))];
    for (const v of all) {
      assert.equal(typeof v, 'string', `${id}: selectors only, no RegExp`);
      assert.ok(!/aria-label|title=|alt=|placeholder/i.test(v), `${id}: no localized attribute in ${v}`);
    }
    for (const s of r.steps) assert.ok(!('text' in s), `${id}: no text matching`);
  }
});

test('manifest and every locale fit Chrome Web Store limits', async () => {
  const fs = await import('node:fs');
  const manifest = JSON.parse(fs.readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
  assert.equal(manifest.default_locale, 'en');
  assert.match(manifest.version, /^\d+(\.\d+){0,3}$/);
  const { LANGUAGES } = await import('../src/lib/i18n.js');
  const { PLATFORMS } = await import('../src/lib/platforms.js');
  for (const [code] of LANGUAGES) {
    const msgs = JSON.parse(fs.readFileSync(new URL(`../_locales/${code}/messages.json`, import.meta.url), 'utf8'));
    assert.ok(msgs.extName.message.length <= 75, `${code} name`);
    assert.ok(msgs.extDescription.message.length <= 132, `${code} description is ${msgs.extDescription.message.length} chars (max 132)`);
    // Store policy ("excessive keywords"): the summary must not list platform names.
    const brands = PLATFORMS.map((p) => p.name).filter((n) => msgs.extDescription.message.includes(n));
    assert.ok(brands.length <= 1, `${code} description lists platforms: ${brands.join(', ')}`);
  }
});

test('every language has every message with the same placeholders', async () => {
  const fs = await import('node:fs');
  const { LANGUAGES } = await import('../src/lib/i18n.js');
  const read = (code) => JSON.parse(fs.readFileSync(new URL(`../_locales/${code}/messages.json`, import.meta.url), 'utf8'));
  const en = read('en');
  const vars = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  assert.deepEqual(fs.readdirSync(new URL('../_locales/', import.meta.url)).sort(), LANGUAGES.map(([c]) => c).sort());
  for (const [code] of LANGUAGES) {
    const msgs = read(code);
    assert.deepEqual(Object.keys(msgs).sort(), Object.keys(en).sort(), `${code} keys`);
    for (const k of Object.keys(en)) {
      assert.equal(vars(msgs[k].message), vars(en[k].message), `${code}.${k} placeholders`);
      assert.ok(!msgs[k].message.includes('$'), `${code}.${k} has $ (Chrome placeholder syntax)`);
    }
  }
});

test('every message key used in code exists in English', async () => {
  const fs = await import('node:fs');
  const en = JSON.parse(fs.readFileSync(new URL('../_locales/en/messages.json', import.meta.url), 'utf8'));
  const files = ['popup/popup.js', 'popup/popup.html', 'options/options.js', 'options/options.html', 'src/lib/ui.js', 'src/background.js',
    'src/providers/automation.js', 'src/providers/slack.js', 'src/content/automation.js'];
  const used = new Set();
  for (const f of files) {
    const src = fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    for (const m of src.matchAll(/T?t\('(\w+)'/g)) used.add(m[1]);
    for (const m of src.matchAll(/T\('(\w+)'/g)) used.add(m[1]);
    for (const m of src.matchAll(/data-i18n(?:-html|-label)?="(\w+)"/g)) used.add(m[1]);
  }
  const { PLATFORMS, KIND_LABEL, KIND_HELP } = await import('../src/lib/platforms.js');
  for (const p of PLATFORMS) {
    if (p.hintKey) used.add(p.hintKey);
    if (p.setup) {
      p.setup.steps.forEach((s) => used.add(s));
      if (p.setup.note) used.add(p.setup.note);
      p.setup.fields.forEach((f) => { if (f.labelKey) used.add(f.labelKey); if (f.placeholderKey) used.add(f.placeholderKey); });
    }
  }
  Object.values(KIND_LABEL).concat(Object.values(KIND_HELP)).forEach((k) => used.add(k));
  const missing = [...used].filter((k) => !(k in en));
  assert.deepEqual(missing, []);
});
