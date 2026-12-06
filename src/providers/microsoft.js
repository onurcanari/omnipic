import { t } from '../lib/i18n.js';
// Microsoft Graph: PUT /me/photo/$value (scope User.ReadWrite).
// Works for work/school (Entra ID) accounts; Teams and Outlook pick it up.
import { implicitToken, redirectUri } from '../lib/auth.js';
import { clearToken } from '../lib/storage.js';

async function token(settings) {
  return implicitToken('microsoft', 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize', {
    client_id: settings.msClientId,
    response_type: 'token',
    response_mode: 'fragment',
    redirect_uri: redirectUri(),
    scope: 'User.ReadWrite',
  });
}

export async function sync({ blob, settings }) {
  const res = await fetch('https://graph.microsoft.com/v1.0/me/photo/$value', {
    method: 'PUT',
    headers: { Authorization: `Bearer ${await token(settings)}`, 'Content-Type': blob.type || 'image/jpeg' },
    body: blob,
  });
  if (res.status === 401) await clearToken('microsoft');
  if (!res.ok) throw new Error(`Microsoft Graph ${res.status}: ${await res.text()}`);
  return t('photoUpdated', { name: 'Microsoft 365' });
}
