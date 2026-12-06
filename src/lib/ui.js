// Shared UI helpers for the popup and the setup page.
import { missingSetup } from './platforms.js';
import { t, language } from './i18n.js';

const svg = (path, size = 16) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;

export const ICON = {
  sync: svg('<path d="M21 12a9 9 0 0 1-15.4 6.4L3 16"/><path d="M3 12a9 9 0 0 1 15.4-6.4L21 8"/><path d="M21 3v5h-5"/><path d="M3 21v-5h5"/>'),
  check: svg('<path d="M20 6 9 17l-5-5"/>', 14),
  alert: svg('<circle cx="12" cy="12" r="9"/><path d="M12 8v4"/><path d="M12 16h.01"/>', 14),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', 14),
  dot: svg('<circle cx="12" cy="12" r="4" fill="currentColor" stroke="none"/>', 14),
  settings: svg('<path d="M12.2 2h-.4a2 2 0 0 0-2 2v.2a2 2 0 0 1-1 1.7l-.4.3a2 2 0 0 1-2 0l-.2-.1a2 2 0 0 0-2.7.7l-.2.4a2 2 0 0 0 .7 2.7l.2.1a2 2 0 0 1 1 1.7v.6a2 2 0 0 1-1 1.7l-.2.1a2 2 0 0 0-.7 2.7l.2.4a2 2 0 0 0 2.7.7l.2-.1a2 2 0 0 1 2 0l.4.3a2 2 0 0 1 1 1.7v.2a2 2 0 0 0 2 2h.4a2 2 0 0 0 2-2v-.2a2 2 0 0 1 1-1.7l.4-.3a2 2 0 0 1 2 0l.2.1a2 2 0 0 0 2.7-.7l.2-.4a2 2 0 0 0-.7-2.7l-.2-.1a2 2 0 0 1-1-1.7v-.6a2 2 0 0 1 1-1.7l.2-.1a2 2 0 0 0 .7-2.7l-.2-.4a2 2 0 0 0-2.7-.7l-.2.1a2 2 0 0 1-2 0l-.4-.3a2 2 0 0 1-1-1.7V4a2 2 0 0 0-2-2Z"/><circle cx="12" cy="12" r="3"/>', 18),
  camera: svg('<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3Z"/><circle cx="12" cy="13" r="3"/>', 22),
  external: svg('<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>'),
  arrow: svg('<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>'),
  copy: svg('<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'),
  chevron: svg('<path d="m6 9 6 6 6-6"/>'),
  plus: svg('<path d="M12 5v14"/><path d="M5 12h14"/>'),
};

export function monogram(platform, size = 32) {
  const el = document.createElement('span');
  el.className = 'mono';
  el.style.cssText = `--c:${platform.color};width:${size}px;height:${size}px;font-size:${Math.round(size * 0.42)}px`;
  el.textContent = platform.name[0];
  el.setAttribute('aria-hidden', 'true');
  return el;
}

export function relTime(ts) {
  if (!ts) return '';
  const rtf = new Intl.RelativeTimeFormat(language().replace('_', '-'), { numeric: 'auto' });
  const s = Math.round((ts - Date.now()) / 1000);
  const abs = Math.abs(s);
  if (abs < 45) return t('justNow');
  if (abs < 3600) return rtf.format(Math.round(s / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(s / 3600), 'hour');
  return rtf.format(Math.round(s / 86400), 'day');
}

// Maps raw status + context to what the user should see.
// tone: ok | busy | warn | error | muted
export function statusView(platform, status, settings, photo) {
  if (missingSetup(platform, settings).length) return { tone: 'warn', icon: ICON.alert, label: t('setupNeeded') };
  const s = status || {};
  switch (s.state) {
    case 'running': return { tone: 'busy', icon: ICON.sync, label: t('updatingEllipsis') };
    case 'pending': return { tone: 'busy', icon: ICON.clock, label: t('uploadingInTab') };
    case 'error': return { tone: 'error', icon: ICON.alert, label: t('updateFailed'), detail: s.message };
    case 'cancelled': return { tone: 'muted', icon: ICON.dot, label: s.message || t('cancelled') };
    case 'ok':
    case 'manual':
      if (photo && (s.photoAt || 0) < photo.updatedAt) return { tone: 'muted', icon: ICON.dot, label: t('oldPhoto') };
      return s.state === 'manual'
        ? { tone: 'muted', icon: ICON.external, label: t('settingsOpenedAt', { time: relTime(s.at) }) }
        : { tone: 'ok', icon: ICON.check, label: t('upToDateAt', { time: relTime(s.at) }) };
    default: return { tone: 'muted', icon: ICON.dot, label: t('notUpdatedYet') };
  }
}

export function isUpToDate(platform, status, photo) {
  return status?.state === 'ok' && photo && (status.photoAt || 0) >= photo.updatedAt;
}
