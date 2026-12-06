import { PLATFORMS, getPlatform, missingSetup, isEnabled } from './lib/platforms.js';
import { getSettings, saveSettings, getPhoto, setStatus, setAvatar } from './lib/storage.js';
import { dataUrlToBlob } from './lib/image.js';
import * as slack from './providers/slack.js';
import * as microsoft from './providers/microsoft.js';
import * as gravatar from './providers/gravatar.js';
import * as mastodon from './providers/mastodon.js';
import * as bluesky from './providers/bluesky.js';
import * as automation from './providers/automation.js';
import { startDevReload } from './dev/reload.js';
import { t, initI18n, i18nReady } from './lib/i18n.js';

initI18n();
chrome.storage.onChanged.addListener((changes) => {
  if (changes.settings && changes.settings.newValue?.language !== changes.settings.oldValue?.language) initI18n();
});

const API_PROVIDERS = { slack, microsoft, gravatar, mastodon, bluesky };
const providerFor = (platform) => (platform.kind === 'automation' ? automation : API_PROVIDERS[platform.id]);

async function okStatus(message) {
  const photo = await getPhoto();
  return { state: 'ok', message, photoAt: photo?.updatedAt || 0 };
}

async function syncOne(id, { active = true, autoStart = true } = {}) {
  const platform = getPlatform(id);
  const provider = platform && providerFor(platform);
  if (!platform || !provider) throw new Error(t('unknownPlatform', { id }));

  const [settings, photo] = await Promise.all([getSettings(), getPhoto()]);
  if (!photo) throw new Error(t('choosePhotoFirst'));
  if (missingSetup(platform, settings).length) {
    const status = { state: 'needs-setup', message: t('setupNeeded') };
    await setStatus(id, status);
    return status;
  }

  await setStatus(id, { state: 'running', message: t('updatingEllipsis') });
  try {
    const blob = await dataUrlToBlob(photo.dataUrl);
    const result = await provider.sync({ blob, settings, photo, platform, active, autoStart });
    const status = result && result.pending
      ? { state: 'pending', message: result.message, tabId: result.tabId }
      : await okStatus(result || t('updated'));
    await setStatus(id, status);
    return status;
  } catch (err) {
    const status = { state: 'error', message: String(err.message || err) };
    await setStatus(id, status);
    return status;
  }
}

// ---- "Update everywhere" run ------------------------------------------------
// API platforms run at the same time in the background. Automation platforms
// all load at once in background tabs, then upload one by one with their tab
// in front (sites throttle hidden tabs and stall halfway). Each tab closes
// when it succeeds and the next one starts. The queue lives in storage and
// advances on events (result message, tab closed), so it survives the service
// worker sleeping.

const FINAL = ['ok', 'error', 'cancelled', 'needs-setup'];

async function getRun() {
  const { run } = await chrome.storage.local.get('run');
  return run || { active: false };
}
const saveRun = (run) => chrome.storage.local.set({ run });

async function checkRunDone() {
  const run = await getRun();
  if (!run.active) return;
  const { statuses = {} } = await chrome.storage.local.get('statuses');
  const done = run.ids.every((id) => statuses[id] && statuses[id].at >= run.startedAt && FINAL.includes(statuses[id].state));
  if (done) await saveRun({ ...run, active: false, finishedAt: Date.now() });
}

async function syncAll() {
  const [settings, photo] = await Promise.all([getSettings(), getPhoto()]);
  if (!photo) throw new Error(t('choosePhotoFirst'));
  const enabled = PLATFORMS.filter((p) => isEnabled(p, settings));
  const targets = enabled.filter((p) => (p.kind === 'api' && !missingSetup(p, settings).length) || p.kind === 'automation');
  const api = targets.filter((p) => p.kind === 'api');
  const auto = targets.filter((p) => p.kind === 'automation');
  await saveRun({ active: true, ids: targets.map((p) => p.id), startedAt: Date.now(), queue: [], current: null });
  const apiDone = Promise.all(api.map((p) => syncOne(p.id)));
  const opened = await Promise.all(auto.map((p) => syncOne(p.id, { active: false, autoStart: false })));
  const run = await getRun();
  if (run.active) {
    await saveRun({ ...run, queue: auto.filter((p, i) => opened[i].state === 'pending').map((p) => p.id) });
    await nextAutomation();
  }
  await apiDone;
  await checkRunDone();
}

async function nextAutomation() {
  for (;;) {
    const run = await getRun();
    if (!run.active) return;
    const id = run.queue?.[0];
    if (!id) {
      await saveRun({ ...run, current: null });
      return checkRunDone();
    }
    await saveRun({ ...run, queue: run.queue.slice(1), current: id });
    const { statuses = {} } = await chrome.storage.local.get('statuses');
    const s = statuses[id];
    if (s?.state !== 'pending' || !s.tabId) continue;
    try {
      await focusTab(s.tabId);
      await automation.start(s.tabId);
      await setStatus(id, { ...s, message: t('uploadingAuto') });
      return; // the result message (or the tab closing) moves on
    } catch (e) {
      await setStatus(id, { state: 'error', message: String(e.message || e) });
    }
  }
}

async function cancelRun() {
  const run = await getRun();
  await saveRun({ ...run, active: false, queue: [], current: null });
  // Close tabs that are still working; onRemoved marks them cancelled.
  const { statuses = {} } = await chrome.storage.local.get('statuses');
  for (const s of Object.values(statuses)) {
    if (s.state === 'pending' && s.tabId) chrome.tabs.remove(s.tabId).catch(() => {});
  }
}

async function onAutomationResult(id, ok, message, avatar) {
  const { statuses = {} } = await chrome.storage.local.get('statuses');
  const tabId = statuses[id]?.state === 'pending' ? statuses[id].tabId : null;
  await setStatus(id, ok ? await okStatus(message) : { state: message === 'cancelled' ? 'cancelled' : 'error',
    message: message === 'cancelled' ? t('cancelled') : message });
  if (ok && avatar) await setAvatar(id, { url: avatar, loggedIn: true });
  // The tab was opened only for the upload: close it once it worked.
  if (ok && tabId) await chrome.tabs.remove(tabId).catch(() => {});
  const run = await getRun();
  if (run.active && run.current === id) await nextAutomation();
  await checkRunDone();
}

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const { statuses = {} } = await chrome.storage.local.get('statuses');
  for (const [id, s] of Object.entries(statuses)) {
    if (s.state === 'pending' && s.tabId === tabId) {
      await setStatus(id, { state: 'cancelled', message: t('tabClosed') });
      const run = await getRun();
      if (run.active && run.current === id) await nextAutomation();
    }
  }
  await checkRunDone();
});

// ---- Signed-in accounts -----------------------------------------------------
// Reads each site's sign-in cookie (no tab, nothing is sent anywhere) and turns
// on the platforms you're logged in to. A platform you turned off yourself
// (enabled === false) stays off.

async function detectSessions() {
  const settings = await getSettings();
  const found = {};
  await Promise.all(PLATFORMS.filter((p) => p.session).map(async (p) => {
    try {
      const c = await chrome.cookies.get({ url: p.session.url, name: p.session.cookie });
      found[p.id] = Boolean(c && c.value && (!p.session.value || c.value === p.session.value));
    } catch (e) {
      console.warn('session check failed', p.id, e);
    }
  }));
  await chrome.storage.local.set({ sessions: { found, at: Date.now() } });
  const enabled = { ...settings.enabled };
  const added = Object.keys(found).filter((id) => found[id] && enabled[id] === undefined);
  added.forEach((id) => { enabled[id] = true; });
  if (added.length) await saveSettings({ enabled });
  return { found, added };
}

// ---- Current profile photos -------------------------------------------------
// Opens each enabled automation platform in a background tab, reads the photo
// it shows for the signed-in user, and closes the tab.

let peeking = null;
async function peekAll() {
  if (peeking) return peeking;
  peeking = (async () => {
    const { found } = await detectSessions();
    const settings = await getSettings();
    const list = PLATFORMS.filter((p) => p.kind === 'automation' && isEnabled(p, settings) && found[p.id] !== false);
    await chrome.storage.local.set({ peek: { active: true, ids: list.map((p) => p.id), startedAt: Date.now() } });
    await Promise.all(list.map(async (p) => {
      try {
        await setAvatar(p.id, await automation.peek({ platform: p }));
      } catch (e) {
        await setAvatar(p.id, { url: null, error: String(e.message || e) });
      }
    }));
    await chrome.storage.local.set({ peek: { active: false, finishedAt: Date.now() } });
  })().finally(() => { peeking = null; });
  return peeking;
}

async function openManual(id) {
  const platform = getPlatform(id);
  const photo = await getPhoto();
  if (!platform?.url) throw new Error(t('noSettingsPage'));
  if (photo) await chrome.downloads.download({ url: photo.dataUrl, filename: 'omnipic-avatar.jpg', saveAs: false });
  await chrome.tabs.create({ url: platform.url, active: true });
  await setStatus(id, { state: 'manual', message: t('settingsOpenedDownloaded'), photoAt: photo?.updatedAt || 0 });
}

async function focusTab(tabId) {
  const tab = await chrome.tabs.update(tabId, { active: true });
  await chrome.windows.update(tab.windowId, { focused: true });
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const handle = async () => {
    await i18nReady();
    switch (msg?.type) {
      case 'sync': return syncOne(msg.id);
      case 'syncAll': syncAll().catch((e) => console.error(e)); return null; // progress is reported via storage
      case 'cancelRun': return cancelRun();
      case 'detectSessions': return detectSessions();
      case 'peekAll': peekAll().catch((e) => console.error(e)); return null; // progress is reported via storage
      case 'openManual': return openManual(msg.id);
      case 'focusTab': return focusTab(msg.tabId);
      case 'focusMe': return sender.tab ? focusTab(sender.tab.id) : null;
      case 'automationResult':
        // Only trust results from our own content script on that platform's site.
        if (sender.id !== chrome.runtime.id) return null;
        if (!getPlatform(msg.id) || !automation.hostAllowed(getPlatform(msg.id), sender.url)) return null;
        return onAutomationResult(msg.id, msg.ok, msg.message, typeof msg.avatar === 'string' && /^https:/.test(msg.avatar) ? msg.avatar : null);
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
