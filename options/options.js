import { getSettings, saveSettings, clearToken } from '../src/lib/storage.js';
import { instanceOrigin } from '../src/providers/mastodon.js';

const FIELDS = ['slackToken', 'msClientId', 'gravatarClientId', 'gravatarEmail',
  'mastodonInstance', 'mastodonToken', 'bskyHandle', 'bskyAppPassword', 'bskyService'];

document.getElementById('redirect').textContent = chrome.identity.getRedirectURL();

const settings = await getSettings();
for (const f of FIELDS) document.getElementById(f).value = settings[f] || '';

// Mastodon instances and self-hosted Bluesky servers are user-chosen hosts, so
// ask for access to just that host (must happen inside the click handler).
function extraOrigins(patch) {
  const origins = [];
  try { if (patch.mastodonInstance) origins.push(`${instanceOrigin(patch.mastodonInstance)}/*`); } catch {}
  try { if (patch.bskyService) origins.push(`${new URL(patch.bskyService).origin}/*`); } catch {}
  return origins;
}

document.getElementById('save').addEventListener('click', async () => {
  const patch = Object.fromEntries(FIELDS.map((f) => [f, document.getElementById(f).value.trim()]));
  const origins = extraOrigins(patch);
  if (origins.length) await chrome.permissions.request({ origins }).catch(() => false);
  if (patch.msClientId !== settings.msClientId) await clearToken('microsoft');
  if (patch.gravatarClientId !== settings.gravatarClientId) await clearToken('gravatar');
  Object.assign(settings, await saveSettings(patch));
  const saved = document.getElementById('saved');
  saved.textContent = 'Kaydedildi';
  setTimeout(() => { saved.textContent = ''; }, 2000);
});
