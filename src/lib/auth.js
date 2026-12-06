// OAuth via chrome.identity.launchWebAuthFlow using the implicit grant, so
// the extension never needs a client secret or a backend.
import { getCachedToken, cacheToken } from './storage.js';

export function redirectUri() {
  // https://<extension-id>.chromiumapp.org/  — register this in each provider app.
  return chrome.identity.getRedirectURL();
}

export async function implicitToken(id, authUrl, params) {
  const cached = await getCachedToken(id);
  if (cached) return cached;

  const url = new URL(authUrl);
  for (const [key, value] of Object.entries(params)) {
    if (Array.isArray(value)) value.forEach((v, i) => url.searchParams.append(`${key}[${i}]`, v));
    else url.searchParams.set(key, value);
  }

  const responseUrl = await chrome.identity.launchWebAuthFlow({ url: url.toString(), interactive: true });
  const fragment = new URLSearchParams(new URL(responseUrl).hash.slice(1));
  const error = fragment.get('error');
  if (error) throw new Error(`${error}: ${fragment.get('error_description') || ''}`.trim());
  const token = fragment.get('access_token');
  if (!token) throw new Error('No access_token in the authorization response.');
  const expiresIn = Number(fragment.get('expires_in') || 3600);
  await cacheToken(id, token, Date.now() + expiresIn * 1000);
  return token;
}
