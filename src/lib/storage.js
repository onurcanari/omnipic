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

export async function setStatus(id, status) {
  const { statuses = {} } = await chrome.storage.local.get('statuses');
  statuses[id] = { ...status, at: Date.now() };
  await chrome.storage.local.set({ statuses });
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
