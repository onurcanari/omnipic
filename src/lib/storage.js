// Small typed wrappers around chrome.storage.local.

const DEFAULT_SETTINGS = {
  slackToken: '',
  mastodonInstance: '',
  mastodonToken: '',
  bskyHandle: '',
  bskyAppPassword: '',
  bskyService: '',
  msClientId: '',
  gravatarClientId: '',
  gravatarEmail: '',
  enabled: {},
  language: 'auto',
};

export async function getSettings() {
  const { settings } = await chrome.storage.local.get('settings');
  return { ...DEFAULT_SETTINGS, ...(settings || {}) };
}

export async function saveSettings(patch) {
  const current = await getSettings();
  const next = { ...current, ...patch };
  await chrome.storage.local.set({ settings: next });
  return next;
}

export async function getPhoto() {
  const { photo } = await chrome.storage.local.get('photo');
  return photo || null; // { dataUrl, updatedAt }
}

// Read-modify-write updates run one at a time, so platforms syncing in
// parallel don't overwrite each other's entries.
let writeChain = Promise.resolve();
function serialized(fn) {
  const next = writeChain.then(fn, fn);
  writeChain = next.catch(() => {});
  return next;
}

export function setStatus(id, status) {
  return serialized(async () => {
    const { statuses = {} } = await chrome.storage.local.get('statuses');
    statuses[id] = { ...status, at: Date.now() };
    await chrome.storage.local.set({ statuses });
  });
}

// The profile photo currently shown on a platform, as read from its page.
export function setAvatar(id, avatar) {
  return serialized(async () => {
    const { avatars = {} } = await chrome.storage.local.get('avatars');
    avatars[id] = { ...avatar, at: Date.now() };
    await chrome.storage.local.set({ avatars });
  });
}

export async function getCachedToken(id) {
  const { tokens = {} } = await chrome.storage.local.get('tokens');
  const t = tokens[id];
  if (t && t.expiresAt - 60_000 > Date.now()) return t.token;
  return null;
}

export async function cacheToken(id, token, expiresAt) {
  const { tokens = {} } = await chrome.storage.local.get('tokens');
  tokens[id] = { token, expiresAt };
  await chrome.storage.local.set({ tokens });
}

export async function clearToken(id) {
  const { tokens = {} } = await chrome.storage.local.get('tokens');
  delete tokens[id];
  await chrome.storage.local.set({ tokens });
}
