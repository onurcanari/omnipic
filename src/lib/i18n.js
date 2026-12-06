// Translations. Strings live in _locales/<code>/messages.json (Chrome's own
// format, so the store listing and manifest are localized too), but we load
// them ourselves so the user can pick a language that differs from the
// browser's. Messages use {name} placeholders. English is the fallback.

export const LANGUAGES = [
  ['en', 'English'],
  ['es', 'Español'],
  ['zh_CN', '简体中文'],
  ['hi', 'हिन्दी'],
  ['ar', 'العربية'],
  ['pt_BR', 'Português (Brasil)'],
  ['ru', 'Русский'],
  ['ja', '日本語'],
  ['de', 'Deutsch'],
  ['fr', 'Français'],
  ['tr', 'Türkçe'],
];
const CODES = LANGUAGES.map(([c]) => c);
const RTL = new Set(['ar']);

// 'auto' (or nothing) follows the browser's language when we have it.
export function resolveLanguage(pref, uiLanguage = '') {
  if (pref && pref !== 'auto' && CODES.includes(pref)) return pref;
  const ui = String(uiLanguage).replace('-', '_');
  if (CODES.includes(ui)) return ui;
  const base = ui.split('_')[0].toLowerCase();
  if (base === 'zh') return 'zh_CN';
  if (base === 'pt') return 'pt_BR';
  return CODES.includes(base) ? base : 'en';
}

let current = 'en';
let messages = {};
let fallback = {};
let ready = null;

async function loadFile(code) {
  const res = await fetch(chrome.runtime.getURL(`_locales/${code}/messages.json`));
  const json = await res.json();
  return Object.fromEntries(Object.entries(json).map(([k, v]) => [k, v.message]));
}

async function load() {
  const { settings } = await chrome.storage.local.get('settings');
  current = resolveLanguage(settings?.language, chrome.i18n?.getUILanguage?.() || '');
  fallback = await loadFile('en');
  messages = current === 'en' ? fallback : await loadFile(current).catch(() => fallback);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = current.replace('_', '-');
    document.documentElement.dir = RTL.has(current) ? 'rtl' : 'ltr';
  }
  return current;
}

export function initI18n() {
  ready = load();
  return ready;
}
export const i18nReady = () => ready || initI18n();
export const language = () => current;

export function format(text, vars = {}) {
  return String(text).replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m));
}
export function t(key, vars) {
  return format(messages[key] ?? fallback[key] ?? key, vars);
}

// The messages the in-page panel needs, handed to the content script.
export function panelStrings() {
  const keys = Object.keys(fallback).filter((k) => k.startsWith('panel') || ['cancel', 'close', 'upload', 'uploading', 'photoUpdated'].includes(k));
  return Object.fromEntries(keys.map((k) => [k, messages[k] ?? fallback[k]]));
}

// Static HTML: data-i18n (text), data-i18n-html, data-i18n-label (aria-label + title).
export function applyI18n(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });
  root.querySelectorAll('[data-i18n-label]').forEach((el) => {
    el.setAttribute('aria-label', t(el.dataset.i18nLabel));
    el.title = t(el.dataset.i18nLabel);
  });
}
