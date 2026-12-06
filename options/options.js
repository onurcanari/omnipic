import { PLATFORMS, KIND_LABEL, KIND_HELP, missingSetup } from '../src/lib/platforms.js';
import { getSettings, saveSettings, clearToken } from '../src/lib/storage.js';
import { ICON, monogram } from '../src/lib/ui.js';
import { t, initI18n, applyI18n, LANGUAGES } from '../src/lib/i18n.js';

const hintEl = (p) => (p.hintKey || p.hint ? h('small', {}, p.hintKey ? t(p.hintKey) : p.hint) : null);
const SUGGESTED = ['linkedin', 'instagram', 'facebook', 'x', 'github', 'slack'];
const $ = (s) => document.querySelector(s);
const h = (tag, attrs = {}, ...children) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.filter((c) => c != null));
  return el;
};

let settings = await getSettings();
await initI18n();
applyI18n();
const redirect = chrome.identity.getRedirectURL();

function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 2200);
}

async function setEnabled(id, on) {
  settings = await saveSettings({ enabled: { ...settings.enabled, [id]: on } });
  renderSetups();
  renderWelcome();
}

// ---- Step 1: choose platforms -----------------------------------------------
function renderGroups() {
  $('#groups').replaceChildren(...['api', 'automation', 'manual'].map((kind) => h('div', { class: 'kind' },
    h('h3', {}, t(KIND_LABEL[kind])),
    h('p', {}, t(KIND_HELP[kind])),
    h('div', { class: 'grid' }, ...PLATFORMS.filter((p) => p.kind === kind).map((p) => {
      const input = h('input', { type: 'checkbox', id: `en-${p.id}`, checked: settings.enabled[p.id] === true,
        onchange: (e) => setEnabled(p.id, e.target.checked) });
      return h('label', { class: 'pick', for: `en-${p.id}` }, input, monogram(p, 28),
        h('span', { class: 'txt' }, p.name, hintEl(p)),
        h('span', { class: 'tick', html: ICON.check }));
    })))));
}

// ---- Step 2: connections ----------------------------------------------------
const pending = {};
function saveField(platform, key, value, savedEl) {
  clearTimeout(pending[key]);
  pending[key] = setTimeout(async () => {
    const before = settings[key];
    settings = await saveSettings({ [key]: value.trim() });
    if (before !== settings[key] && (key === 'msClientId' || key === 'gravatarClientId')) await clearToken(platform.id);
    savedEl.classList.add('show');
    setTimeout(() => savedEl.classList.remove('show'), 1500);
    updatePill(platform);
  }, 400);
}

function pill(platform) {
  const missing = missingSetup(platform, settings).length;
  return h('span', { class: `pill ${missing ? 'warn' : 'ok'}` }, missing ? t('missing') : h('span', { html: ICON.check, style: 'display:inline-flex' }), missing ? null : t('ready'));
}
function updatePill(platform) {
  const old = document.querySelector(`#p-${platform.id} .pill`);
  if (old) old.replaceWith(pill(platform));
}

function setupCard(p) {
  const s = p.setup;
  const saved = h('span', { class: 'saved', 'aria-live': 'polite' }, h('span', { html: ICON.check, style: 'display:inline-flex' }), t('saved'));
  const body = h('div', { class: 'body' },
    h('ol', {}, ...s.steps.map((step) => h('li', { html: t(step) }))),
    s.note ? h('p', { class: 'note' }, t(s.note)) : null,
    s.redirect ? h('div', { class: 'field' }, h('label', {}, t('redirectUrl')),
      h('div', { class: 'redirect' }, h('code', {}, redirect),
        h('button', { class: 'btn icon', html: ICON.copy, 'aria-label': t('copyRedirect'), title: t('copy'),
          onclick: async () => { await navigator.clipboard.writeText(redirect); toast(t('copied')); } }))) : null,
    ...s.fields.map((f) => h('div', { class: 'field' },
      h('label', { for: `f-${f.key}` }, f.labelKey ? t(f.labelKey) : f.label, f.optional ? h('small', {}, ` · ${t('optional')}`) : null),
      h('input', { id: `f-${f.key}`, type: f.type || 'text', placeholder: f.placeholderKey ? t(f.placeholderKey) : f.placeholder || '', autocomplete: 'off', spellcheck: 'false',
        value: settings[f.key] || '', oninput: (e) => saveField(p, f.key, e.target.value, saved) }))),
    h('div', { class: 'row-links' },
      s.link ? h('a', { href: s.link, target: '_blank', rel: 'noopener' }, t('openSettingsPage'), h('span', { html: ICON.external, style: 'display:inline-flex' })) : null,
      saved));
  return h('details', { class: 'setup', id: `p-${p.id}`, open: missingSetup(p, settings).length > 0 },
    h('summary', {}, monogram(p, 32), h('span', { class: 't' }, p.name, hintEl(p)), pill(p),
      h('span', { class: 'chev', html: ICON.chevron })),
    body);
}

function renderSetups() {
  const list = PLATFORMS.filter((p) => p.setup && settings.enabled[p.id]);
  $('#setups').replaceChildren(...(list.length ? list.map(setupCard)
    : [h('p', { class: 'empty-note' }, t('noSetupNeeded'))]));
}

function renderWelcome() {
  $('#welcome').hidden = Object.values(settings.enabled).some(Boolean);
}

$('#pickSuggested').addEventListener('click', async () => {
  const enabled = { ...settings.enabled };
  SUGGESTED.forEach((id) => { enabled[id] = true; });
  settings = await saveSettings({ enabled });
  renderGroups(); renderSetups(); renderWelcome();
  toast(t('popularSelected'));
});

$('#openPopup').addEventListener('click', async () => {
  try { await chrome.action.openPopup(); } catch { toast(t('clickToolbarIcon')); }
});

// Language picker: 'auto' follows the browser. Changing it re-renders the page.
const langSelect = $('#language');
langSelect.replaceChildren(h('option', { value: 'auto' }, t('languageAuto')),
  ...LANGUAGES.map(([code, name]) => h('option', { value: code }, name)));
langSelect.value = settings.language || 'auto';
langSelect.addEventListener('change', async () => {
  settings = await saveSettings({ language: langSelect.value });
  location.reload();
});

renderGroups();
renderSetups();
renderWelcome();

// Deep link from the popup's "Set up" button: #p-<id>
const target = location.hash && document.querySelector(location.hash);
if (target) {
  target.open = true;
  target.scrollIntoView({ block: 'center' });
  target.querySelector('input')?.focus({ preventScroll: true });
}
