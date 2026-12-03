import { PLATFORMS, getPlatform, missingSetup, isEnabled } from './lib/platforms.js';
import { getSettings, getPhoto, setStatus } from './lib/storage.js';
import { dataUrlToBlob } from './lib/image.js';
import * as slack from './providers/slack.js';
import * as microsoft from './providers/microsoft.js';
import * as gravatar from './providers/gravatar.js';
import * as mastodon from './providers/mastodon.js';
import * as bluesky from './providers/bluesky.js';
import * as automation from './providers/automation.js';
import { startDevReload } from './dev/reload.js';

const API_PROVIDERS = { slack, microsoft, gravatar, mastodon, bluesky };
const providerFor = (platform) => (platform.kind === 'automation' ? automation : API_PROVIDERS[platform.id]);

async function okStatus(message) {
  const photo = await getPhoto();
  return { state: 'ok', message, photoAt: photo?.updatedAt || 0 };
}

async function syncOne(id) {
  const platform = getPlatform(id);
  const provider = platform && providerFor(platform);
  if (!platform || !provider) throw new Error(`Bilinmeyen platform: ${id}`);

  const [settings, photo] = await Promise.all([getSettings(), getPhoto()]);
  if (!photo) throw new Error('Önce bir fotoğraf seç.');
  if (missingSetup(platform, settings).length) {
    const status = { state: 'needs-setup', message: 'Kurulum gerekli.' };
    await setStatus(id, status);
    return status;
  }

  await setStatus(id, { state: 'running', message: 'Güncelleniyor…' });
  try {
    const blob = await dataUrlToBlob(photo.dataUrl);
    const result = await provider.sync({ blob, settings, photo, platform });
    const status = result && result.pending
      ? { state: 'pending', message: result.message, tabId: result.tabId }
      : await okStatus(result || 'Güncellendi.');
    await setStatus(id, status);
    return status;
  } catch (err) {
    const status = { state: 'error', message: String(err.message || err) };
    await setStatus(id, status);
    return status;
  }
}

// ---- "Update everywhere" run ------------------------------------------------
// API platforms run in parallel. Automation platforms each need the user's
// click in their own tab, so they run one at a time. The queue lives in
// storage and advances on events (result message, tab closed), so it survives
// the service worker being suspended between steps.

async function getRun() {
  const { run } = await chrome.storage.local.get('run');
  return run || { active: false };
}
const saveRun = (run) => chrome.storage.local.set({ run });

async function syncAll() {
  const [settings, photo] = await Promise.all([getSettings(), getPhoto()]);
  if (!photo) throw new Error('Önce bir fotoğraf seç.');
  const enabled = PLATFORMS.filter((p) => isEnabled(p, settings));
  const api = enabled.filter((p) => p.kind === 'api' && !missingSetup(p, settings).length);
  const auto = enabled.filter((p) => p.kind === 'automation');
  await saveRun({ active: true, ids: [...api, ...auto].map((p) => p.id), queue: auto.map((p) => p.id), current: null, startedAt: Date.now() });
  await Promise.all(api.map((p) => syncOne(p.id)));
  await nextAutomation();
}

async function nextAutomation() {
  const run = await getRun();
  if (!run.active) return;
  const id = run.queue.shift();
  if (!id) {
    await saveRun({ ...run, active: false, current: null, finishedAt: Date.now() });
    return;
  }
  await saveRun({ ...run, current: { id } });
  const status = await syncOne(id);
  if (status.state !== 'pending') return nextAutomation();
  const latest = await getRun();
  await saveRun({ ...latest, current: { id, tabId: status.tabId } });
}

async function cancelRun() {
  const run = await getRun();
  await saveRun({ ...run, active: false, queue: [], current: null });
}

async function onAutomationResult(id, ok, message) {
  await setStatus(id, ok ? await okStatus(message) : { state: message === 'cancelled' ? 'cancelled' : 'error',
    message: message === 'cancelled' ? 'İptal edildi.' : message });
  const run = await getRun();
  if (run.active && run.current?.id === id) {
    if (ok && run.current.tabId) setTimeout(() => chrome.tabs.remove(run.current.tabId).catch(() => {}), 1200);
    await nextAutomation();
  }
}

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const { statuses = {} } = await chrome.storage.local.get('statuses');
  for (const [id, s] of Object.entries(statuses)) {
    if (s.state === 'pending' && s.tabId === tabId) {
      await setStatus(id, { state: 'cancelled', message: 'Sekme kapatıldı.' });
      const run = await getRun();
      if (run.active && run.current?.id === id) await nextAutomation();
    }
  }
});

async function openManual(id) {
  const platform = getPlatform(id);
  const photo = await getPhoto();
  if (!platform?.url) throw new Error('Bu platformun ayar sayfası tanımlı değil.');
  if (photo) await chrome.downloads.download({ url: photo.dataUrl, filename: 'omnipic-avatar.jpg', saveAs: false });
  await chrome.tabs.create({ url: platform.url, active: true });
  await setStatus(id, { state: 'manual', message: 'Ayar sayfası açıldı, fotoğraf indirildi.', photoAt: photo?.updatedAt || 0 });
}

async function focusTab(tabId) {
  const tab = await chrome.tabs.update(tabId, { active: true });
  await chrome.windows.update(tab.windowId, { focused: true });
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const handle = async () => {
    switch (msg?.type) {
      case 'sync': return syncOne(msg.id);
      case 'syncAll': syncAll().catch((e) => console.error(e)); return null; // progress is reported via storage
      case 'cancelRun': return cancelRun();
      case 'openManual': return openManual(msg.id);
      case 'focusTab': return focusTab(msg.tabId);
      case 'automationResult':
        // Only trust results from our own content script on that platform's site.
        if (sender.id !== chrome.runtime.id) return null;
        if (!getPlatform(msg.id) || !automation.hostAllowed(getPlatform(msg.id), sender.url)) return null;
        return onAutomationResult(msg.id, msg.ok, msg.message);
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

startDevReload().catch((e) => console.warn('dev reload off:', e));
