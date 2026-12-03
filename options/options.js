import { getSettings, saveSettings, clearToken } from '../src/lib/storage.js';

const FIELDS = ['slackToken', 'msClientId', 'gravatarClientId', 'gravatarEmail'];

document.getElementById('redirect').textContent = chrome.identity.getRedirectURL();

const settings = await getSettings();
for (const f of FIELDS) document.getElementById(f).value = settings[f] || '';

document.getElementById('save').addEventListener('click', async () => {
  const patch = Object.fromEntries(FIELDS.map((f) => [f, document.getElementById(f).value.trim()]));
  if (patch.msClientId !== settings.msClientId) await clearToken('microsoft');
  if (patch.gravatarClientId !== settings.gravatarClientId) await clearToken('gravatar');
  Object.assign(settings, await saveSettings(patch));
  const saved = document.getElementById('saved');
  saved.textContent = 'Kaydedildi';
  setTimeout(() => { saved.textContent = ''; }, 2000);
});
