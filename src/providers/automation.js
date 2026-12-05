// Platforms without a usable API: open the settings page in the user's own
// logged-in session and inject the status panel + recipe engine.
function waitForTabComplete(tabId, timeoutMs = 30_000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      reject(new Error('Sayfa zamanında yüklenmedi.'));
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
      const err = new Error(`${platform.name} oturumu açık değil gibi görünüyor. Giriş yapıp tekrar dene.`);
      err.loggedOut = true;
      throw err;
    }
    const target = { tabId: tab.id };
    await chrome.scripting.executeScript({ target, world: 'MAIN', files: ['src/content/page-hook.js'] });
    await chrome.scripting.executeScript({ target, files: ['src/content/recipes.js', 'src/content/automation.js'] });
    return tab.id;
  } catch (e) {
    chrome.tabs.remove(tab.id).catch(() => {});
    throw e;
  }
}

// active: false opens the tab in the background (used when every platform
// runs at the same time).
export async function sync({ platform, active = true }) {
  const tabId = await openAndInject(platform, active);
  await chrome.scripting.executeScript({
    target: { tabId },
    func: (id, name) => globalThis.omnipicStart(id, name),
    args: [platform.id, platform.name],
  });
  return { pending: true, tabId, message: 'Sekmede otomatik yükleniyor.' };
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
