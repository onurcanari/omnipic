import { t } from '../lib/i18n.js';
// Bluesky (AT Protocol): log in with an App Password, upload the image as a
// blob, then write it into the app.bsky.actor.profile "self" record while
// keeping the rest of the profile (name, bio, banner) unchanged.
const DEFAULT_SERVICE = 'https://bsky.social';

async function xrpc(base, method, { token, json, body, contentType, query } = {}) {
  const url = new URL(`/xrpc/${method}`, base);
  for (const [k, v] of Object.entries(query || {})) url.searchParams.set(k, v);
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (json) headers['Content-Type'] = 'application/json';
  else if (contentType) headers['Content-Type'] = contentType;
  const res = await fetch(url, {
    method: json || body ? 'POST' : 'GET',
    headers,
    body: json ? JSON.stringify(json) : body,
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export async function sync({ blob, settings }) {
  const service = settings.bskyService || DEFAULT_SERVICE;
  const login = await xrpc(service, 'com.atproto.server.createSession', {
    json: { identifier: settings.bskyHandle.replace(/^@/, ''), password: settings.bskyAppPassword },
  });
  if (!login.ok) throw new Error(`Bluesky sign-in: ${login.data.message || login.status}`);
  const { accessJwt: token, did, didDoc } = login.data;
  const pds = didDoc?.service?.find((s) => s.id === '#atproto_pds')?.serviceEndpoint || service;

  const upload = await xrpc(pds, 'com.atproto.repo.uploadBlob', { token, body: blob, contentType: blob.type || 'image/jpeg' });
  if (!upload.ok) throw new Error(`Bluesky upload: ${upload.data.message || upload.status}`);

  const current = await xrpc(pds, 'com.atproto.repo.getRecord', {
    token, query: { repo: did, collection: 'app.bsky.actor.profile', rkey: 'self' },
  });
  const record = { ...(current.ok ? current.data.value : {}), $type: 'app.bsky.actor.profile', avatar: upload.data.blob };
  const put = await xrpc(pds, 'com.atproto.repo.putRecord', {
    token,
    json: {
      repo: did, collection: 'app.bsky.actor.profile', rkey: 'self', record,
      ...(current.ok && current.data.cid ? { swapRecord: current.data.cid } : {}),
    },
  });
  if (!put.ok) throw new Error(`Bluesky profile: ${put.data.message || put.status}`);
  return t('photoUpdated', { name: 'Bluesky' });
}
