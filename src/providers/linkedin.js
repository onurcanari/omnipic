// LinkedIn has no API for changing a member's own photo. We open the profile
// in the user's logged-in session and inject a content script that asks for a
// one-click confirmation before it drives the upload dialog.
function waitForTabComplete(tabId, timeoutMs = 30_000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      reject(new Error('LinkedIn sayfası zamanında yüklenmedi.'));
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

export async function sync() {
  const tab = await chrome.tabs.create({ url: 'https://www.linkedin.com/in/me/', active: true });
  await waitForTabComplete(tab.id);
  const current = await chrome.tabs.get(tab.id);
  if (!current.url || !current.url.startsWith('https://www.linkedin.com/in/')) {
    throw new Error('LinkedIn oturumu açık değil gibi görünüyor. Giriş yapıp tekrar dene.');
  }
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['src/content/linkedin.js'] });
  return { pending: true, message: 'LinkedIn sekmesinde onayını bekliyor.' };
}
