import { t } from '../lib/i18n.js';
// Mastodon (and compatible servers): PATCH /api/v1/accounts/update_credentials
// with multipart "avatar". Token from Preferences > Development, scope write:accounts.
export function instanceOrigin(instance) {
  const url = new URL(/^https?:\/\//.test(instance) ? instance : `https://${instance}`);
  return url.origin;
}

export async function sync({ blob, settings }) {
  const form = new FormData();
  form.append('avatar', blob, 'avatar.jpg');
  const res = await fetch(`${instanceOrigin(settings.mastodonInstance)}/api/v1/accounts/update_credentials`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${settings.mastodonToken}` },
    body: form,
  });
  if (!res.ok) throw new Error(`Mastodon ${res.status}: ${await res.text()}`);
  return t('photoUpdated', { name: 'Mastodon' });
}
