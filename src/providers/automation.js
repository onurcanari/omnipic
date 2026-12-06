// Platforms without a usable API: open the settings page in the user's own
// logged-in session and inject the status panel + recipe engine.
import { t, panelStrings } from '../lib/i18n.js';

function waitForTabComplete(tabId, timeoutMs = 30_000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      reject(new Error(t('pageTimeout')));
    }, timeoutMs);
    function listener(id, info) {
      if (id === tabId && info.status === 'complete') {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(listener);
        resolve();
      }
    }
    chrome.tabs.onUpdated.addListener(listener);
  });
}

export function hostAllowed(platform, url) {
  try {
    return platform.hosts.includes(new URL(url).host);
  } catch {
    return false;
  }
}

const loggedOut = (platform, url) => !hostAllowed(platform, url) || (platform.loginPattern && platform.loginPattern.test(url));

// Opens the settings page and injects the engine. Returns the tab id.
async function openAndInject(platform, active) {
  const tab = await chrome.tabs.create({ url: platform.url, active });
  try {
    await waitForTabComplete(tab.id);
    const current = await chrome.tabs.get(tab.id);
    if (loggedOut(platform, current.url)) {
      const err = new Error(t('notSignedIn', { name: platform.name }));
      err.loggedOut = true;
      throw err;
    }
    const target = { tabId: tab.id };
    await chrome.scripting.executeScript({ target, world: 'MAIN', files: ['src/content/page-hook.js'] });
    await chrome.scripting.executeScript({ target, func: (s) => { globalThis.OMNIPIC_T = s; }, args: [panelStrings()] });
    await chrome.scripting.executeScript({ target, files: ['src/content/recipes.js', 'src/content/automation.js'] });
    return tab.id;
  } catch (e) {
    chrome.tabs.remove(tab.id).catch(() => {});
    throw e;
  }
}

// active: false opens the tab in the background; autoStart: false loads the
// page and waits for start() (Update everywhere loads every tab at once, then
// runs them one by one in front, because sites stall in background tabs).
export async function sync({ platform, active = true, autoStart = true }) {
  const tabId = await openAndInject(platform, active);
  await chrome.scripting.executeScript({
    target: { tabId },
    func: (id, name, auto) => globalThis.omnipicStart(id, name, { autoStart: auto }),
    args: [platform.id, platform.name, autoStart],
  });
  return { pending: true, tabId, message: autoStart ? t('uploadingAuto') : t('waitingInLine') };
}

export async function start(tabId) {
  const [res] = await chrome.scripting.executeScript({ target: { tabId }, func: () => (globalThis.omnipicGo ? globalThis.omnipicGo() : false) });
  if (!res?.result) throw new Error(t('panelNotFound'));
}

// Reads the profile photo the platform currently shows, in a background tab
// that is closed again right after. Returns { url } or { loggedIn: false }.
export async function peek({ platform }) {
  let tabId;
  try {
    tabId = await openAndInject(platform, false);
  } catch (e) {
    if (e.loggedOut) return { loggedIn: false };
    throw e;
  }
  try {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId },
      func: (id) => globalThis.omnipicPeek(id),
      args: [platform.id],
    });
    return { loggedIn: true, url: res?.result || null };
  } finally {
    chrome.tabs.remove(tabId).catch(() => {});
  }
}
