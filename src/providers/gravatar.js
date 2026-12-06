import { t } from '../lib/i18n.js';
// Gravatar REST API v3 (https://api.gravatar.com/v3/openapi):
// POST /me/avatars (multipart "image", square only) with select_avatar=true,
// optionally selected for a specific email via its SHA-256 hash.
import { implicitToken, redirectUri } from '../lib/auth.js';
import { clearToken } from '../lib/storage.js';
import { sha256Hex } from '../lib/image.js';

async function token(settings) {
  return implicitToken('gravatar', 'https://public-api.wordpress.com/oauth2/authorize', {
    client_id: settings.gravatarClientId,
    response_type: 'token',
    redirect_uri: redirectUri(),
    scope: ['auth', 'gravatar-profile:manage'],
  });
}

export async function sync({ blob, settings }) {
  const url = new URL('https://api.gravatar.com/v3/me/avatars');
  url.searchParams.set('select_avatar', 'true');
  if (settings.gravatarEmail) {
    url.searchParams.set('selected_email_hash', await sha256Hex(settings.gravatarEmail.trim().toLowerCase()));
  }
  const form = new FormData();
  form.append('image', blob, 'avatar.jpg');
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await token(settings)}` },
    body: form,
  });
  if (res.status === 401) await clearToken('gravatar');
  if (!res.ok) throw new Error(`Gravatar ${res.status}: ${await res.text()}`);
  return t('photoUpdated', { name: 'Gravatar' });
}
