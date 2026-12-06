// Development auto-reload. Only active when the extension is loaded unpacked
// ("Load unpacked"). Chrome serves an unpacked extension straight from disk,
// so we fingerprint our own files every few seconds and reload when they
// change (for example after `git pull`). Packed / store installs never run this.
export const WATCHED_FILES = [
  'manifest.json',
  'src/background.js',
  'src/dev/reload.js',
  'src/lib/auth.js', 'src/lib/i18n.js', 'src/lib/image.js', 'src/lib/platforms.js', 'src/lib/storage.js', 'src/lib/ui.js', 'src/lib/theme.css',
  'src/providers/automation.js', 'src/providers/bluesky.js', 'src/providers/gravatar.js', 'src/providers/mastodon.js',
  'src/providers/microsoft.js', 'src/providers/slack.js',
  'src/content/automation.js', 'src/content/page-hook.js', 'src/content/recipes.js',
  'popup/popup.html', 'popup/popup.css', 'popup/popup.js',
  'options/options.html', 'options/options.css', 'options/options.js',
  '_locales/ar/messages.json',
  '_locales/de/messages.json',
  '_locales/en/messages.json',
  '_locales/es/messages.json',
  '_locales/fr/messages.json',
  '_locales/hi/messages.json',
  '_locales/ja/messages.json',
  '_locales/pt_BR/messages.json',
  '_locales/ru/messages.json',
  '_locales/tr/messages.json',
  '_locales/zh_CN/messages.json',
];

const ALARM = 'omnipic-dev-reload';

async function fingerprint() {
  const parts = await Promise.all(WATCHED_FILES.map(async (f) => {
    try {
      const res = await fetch(chrome.runtime.getURL(f), { cache: 'no-store' });
      return `${f}:${res.ok ? await res.text() : 'missing'}`;
    } catch {
      return `${f}:missing`;
    }
  }));
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(parts.join('\n')));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function check() {
  const current = await fingerprint();
  const { devFingerprint, run } = await chrome.storage.local.get(['devFingerprint', 'run']);
  if (!devFingerprint) return chrome.storage.local.set({ devFingerprint: current });
  if (devFingerprint === current) return;
  if (run?.active) return; // don't interrupt an "update everywhere" run; try again next tick
  await chrome.storage.local.set({ devFingerprint: current, devReloadedAt: Date.now() });
  chrome.runtime.reload();
}

// Registered synchronously so an alarm that wakes a suspended service worker
// is not missed.
globalThis.chrome?.alarms?.onAlarm.addListener((a) => { if (a.name === ALARM) check().catch(() => {}); });

export async function startDevReload() {
  const self = await chrome.management.getSelf();
  if (self.installType !== 'development') {
    await chrome.alarms.clear(ALARM);
    return false;
  }
  // Unpacked extensions are allowed alarms shorter than the usual 30 s minimum.
  if (!(await chrome.alarms.get(ALARM))) await chrome.alarms.create(ALARM, { periodInMinutes: 0.05 });
  await check();
  return true;
}
