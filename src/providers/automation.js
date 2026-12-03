// Platforms without a usable API: open the settings page in the user's own
// logged-in session and inject the confirmation panel + recipe engine.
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

export async function sync({ platform }) {
  const tab = await chrome.tabs.create({ url: platform.url, active: true });
  await waitForTabComplete(tab.id);
  const current = await chrome.tabs.get(tab.id);
  if (!hostAllowed(platform, current.url) || (platform.loginPattern && platform.loginPattern.test(current.url))) {
    throw new Error(`${platform.name} oturumu açık değil gibi görünüyor. Giriş yapıp tekrar dene.`);
  }
  const target = { tabId: tab.id };
  await chrome.scripting.executeScript({ target, world: 'MAIN', files: ['src/content/page-hook.js'] });
  await chrome.scripting.executeScript({ target, files: ['src/content/recipes.js', 'src/content/automation.js'] });
  await chrome.scripting.executeScript({
    target,
    func: (id, name) => globalThis.imageSyncStart(id, name),
    args: [platform.id, platform.name],
  });
  return { pending: true, message: `${platform.name} sekmesinde onayını bekliyor.` };
}
