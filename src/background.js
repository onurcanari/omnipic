import { PLATFORMS, getPlatform, missingSetup } from './lib/platforms.js';
import { getSettings, getPhoto, setStatus } from './lib/storage.js';
import { dataUrlToBlob } from './lib/image.js';
import * as slack from './providers/slack.js';
import * as microsoft from './providers/microsoft.js';
import * as gravatar from './providers/gravatar.js';
import * as mastodon from './providers/mastodon.js';
import * as bluesky from './providers/bluesky.js';
import * as automation from './providers/automation.js';

const API_PROVIDERS = { slack, microsoft, gravatar, mastodon, bluesky };
const providerFor = (platform) => (platform.kind === 'automation' ? automation : API_PROVIDERS[platform.id]);

async function syncOne(id) {
  const platform = getPlatform(id);
  const provider = platform && providerFor(platform);
  if (!platform || !provider) throw new Error(`Bilinmeyen platform: ${id}`);

  const [settings, photo] = await Promise.all([getSettings(), getPhoto()]);
  if (!photo) throw new Error('Önce bir fotoğraf yükle.');
  const missing = missingSetup(platform, settings);
  if (missing.length) {
    const status = { state: 'needs-setup', message: 'Ayarlar sayfasında kurulum gerekli.' };
    await setStatus(id, status);
    return status;
  }

  await setStatus(id, { state: 'running', message: 'Güncelleniyor…' });
  try {
    const blob = await dataUrlToBlob(photo.dataUrl);
    const result = await provider.sync({ blob, settings, photo, platform });
    const status = result && result.pending
      ? { state: 'pending', message: result.message }
      : { state: 'ok', message: result || 'Güncellendi.' };
    await setStatus(id, status);
    return status;
  } catch (err) {
    const status = { state: 'error', message: String(err.message || err) };
    await setStatus(id, status);
    return status;
  }
}

async function syncAll() {
  const settings = await getSettings();
  const targets = PLATFORMS.filter(
    (p) => p.kind === 'api' && settings.enabled[p.id] !== false && missingSetup(p, settings).length === 0,
  );
  // API platforms run in parallel; automation platforms open tabs, so they are
  // started one by one only when the user asks for them explicitly.
  const results = await Promise.all(targets.map(async (p) => [p.id, await syncOne(p.id)]));
  return Object.fromEntries(results);
}

async function openManual(id) {
  const platform = getPlatform(id);
  const photo = await getPhoto();
  if (!platform?.url) throw new Error('Bu platformun ayar sayfası tanımlı değil.');
  if (photo) await chrome.downloads.download({ url: photo.dataUrl, filename: 'image-sync-avatar.jpg', saveAs: false });
  await chrome.tabs.create({ url: platform.url, active: true });
  await setStatus(id, { state: 'manual', message: 'Ayar sayfası açıldı, fotoğraf indirildi.' });
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const handle = async () => {
    switch (msg?.type) {
      case 'sync': return syncOne(msg.id);
      case 'syncAll': return syncAll();
      case 'openManual': return openManual(msg.id);
      case 'automationResult':
        // Only trust results from our own content script on that platform's site.
        if (sender.id !== chrome.runtime.id) return null;
        if (!getPlatform(msg.id) || !automation.hostAllowed(getPlatform(msg.id), sender.url)) return null;
        await setStatus(msg.id, { state: msg.ok ? 'ok' : 'error', message: msg.message });
        return null;
      default: return null;
    }
  };
  handle().then(
    (value) => sendResponse({ ok: true, value }),
    (err) => sendResponse({ ok: false, error: String(err.message || err) }),
  );
  return true; // async response
});

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') chrome.runtime.openOptionsPage();
});
