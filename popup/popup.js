import { PLATFORMS, KIND_LABEL, KIND_HELP, getPlatform, missingSetup, isEnabled } from '../src/lib/platforms.js';
import { getSettings } from '../src/lib/storage.js';
import { ICON, monogram, relTime, statusView, isUpToDate } from '../src/lib/ui.js';

const OUTPUT_MAX = 1024;   // Slack ≤1024, Gravatar square only, Graph <4 MB
const MIN_GOOD = 400;      // below this the photo looks blurry on most sites
const STAGE = 232;

const $ = (sel) => document.querySelector(sel);
const send = (msg) => chrome.runtime.sendMessage(msg);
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

let state = { settings: null, photo: null, statuses: {}, avatars: {}, sessions: {}, peek: { active: false }, run: { active: false } };
let editing = null; // crop editor state while open

function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 2600);
}

const openSetup = (hash = '') => chrome.tabs.create({ url: chrome.runtime.getURL(`options/options.html${hash}`) });

// ---- Photo ------------------------------------------------------------------

function pickFile() { $('#file').click(); }

async function startCrop(file) {
  if (!file || !file.type.startsWith('image/')) return toast('Bu dosya bir görsel değil.');
  let bitmap;
  try { bitmap = await createImageBitmap(file); } catch {
    return toast('Bu görsel açılamadı. HEIC ise önce JPG’ye çevir.');
  }
  const base = Math.max(STAGE / bitmap.width, STAGE / bitmap.height);
  editing = { bitmap, base, zoom: 1, ox: (STAGE - bitmap.width * base) / 2, oy: (STAGE - bitmap.height * base) / 2 };
  render();
}

function clampCrop() {
  const e = editing;
  const s = e.base * e.zoom;
  e.ox = Math.min(0, Math.max(STAGE - e.bitmap.width * s, e.ox));
  e.oy = Math.min(0, Math.max(STAGE - e.bitmap.height * s, e.oy));
}

function setZoom(z) {
  const e = editing;
  const prev = e.base * e.zoom;
  e.zoom = Math.min(4, Math.max(1, z));
  const next = e.base * e.zoom;
  const c = STAGE / 2; // zoom around the center
  e.ox = c - ((c - e.ox) * next) / prev;
  e.oy = c - ((c - e.oy) * next) / prev;
  clampCrop();
}

function sourceSide() { return STAGE / (editing.base * editing.zoom); }

function drawCrop(canvas) {
  const e = editing;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = STAGE * dpr; canvas.height = STAGE * dpr;
  canvas.style.width = canvas.style.height = `${STAGE}px`;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingQuality = 'high';
  const s = e.base * e.zoom;
  ctx.drawImage(e.bitmap, e.ox, e.oy, e.bitmap.width * s, e.bitmap.height * s);
}

async function saveCrop() {
  const e = editing;
  const s = e.base * e.zoom;
  const side = sourceSide();
  const out = Math.round(Math.min(OUTPUT_MAX, side));
  const canvas = new OffscreenCanvas(out, out);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, out, out);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(e.bitmap, -e.ox / s, -e.oy / s, side, side, 0, 0, out, out);
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
  const dataUrl = await new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.readAsDataURL(blob);
  });
  editing = null;
  await chrome.storage.local.set({ photo: { dataUrl, updatedAt: Date.now(), size: out } });
  toast('Fotoğraf kaydedildi.');
}

function cropView() {
  const e = editing;
  const canvas = h('canvas', { 'aria-hidden': 'true' });
  const stage = h('div', { class: 'stage', tabindex: '0', role: 'application',
    'aria-label': 'Kırpma alanı. Sürükle ya da ok tuşlarıyla kaydır, artı ve eksi ile yakınlaştır.' }, canvas, h('div', { class: 'mask' }));
  const slider = h('input', { type: 'range', min: '1', max: '4', step: '0.01', value: String(e.zoom), 'aria-label': 'Yakınlaştırma' });
  const quality = h('p', { class: 'hint' });
  const redraw = () => {
    drawCrop(canvas);
    slider.value = String(e.zoom);
    const side = Math.round(sourceSide());
    quality.className = side < MIN_GOOD ? 'warn' : 'hint';
    quality.textContent = side < MIN_GOOD
      ? `Çözünürlük düşük (${side}px). Daha büyük bir fotoğraf daha net görünür.`
      : `Çıktı: ${Math.min(OUTPUT_MAX, side)}×${Math.min(OUTPUT_MAX, side)} px`;
  };

  let drag = null;
  stage.addEventListener('pointerdown', (ev) => { drag = { x: ev.clientX, y: ev.clientY, ox: e.ox, oy: e.oy }; stage.setPointerCapture(ev.pointerId); });
  stage.addEventListener('pointermove', (ev) => {
    if (!drag) return;
    e.ox = drag.ox + ev.clientX - drag.x;
    e.oy = drag.oy + ev.clientY - drag.y;
    clampCrop(); redraw();
  });
  stage.addEventListener('pointerup', () => { drag = null; });
  stage.addEventListener('wheel', (ev) => { ev.preventDefault(); setZoom(e.zoom * (ev.deltaY < 0 ? 1.08 : 1 / 1.08)); redraw(); }, { passive: false });
  stage.addEventListener('keydown', (ev) => {
    const step = ev.shiftKey ? 20 : 6;
    const moves = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (moves[ev.key]) { e.ox += moves[ev.key][0]; e.oy += moves[ev.key][1]; clampCrop(); }
    else if (ev.key === '+' || ev.key === '=') setZoom(e.zoom * 1.1);
    else if (ev.key === '-') setZoom(e.zoom / 1.1);
    else if (ev.key === 'Enter') return saveCrop();
    else return;
    ev.preventDefault(); redraw();
  });
  slider.addEventListener('input', () => { setZoom(Number(slider.value)); redraw(); });

  const view = h('div', { class: 'crop' },
    h('h2', {}, 'Fotoğrafı ayarla'),
    stage,
    h('div', { class: 'zoom' }, h('span', { 'aria-hidden': 'true' }, '−'), slider, h('span', { 'aria-hidden': 'true' }, '+')),
    quality,
    h('div', { class: 'actions' },
      h('button', { class: 'btn', onclick: () => { editing = null; render(); } }, 'Vazgeç'),
      h('button', { class: 'btn primary', onclick: saveCrop }, 'Kaydet')));
  requestAnimationFrame(() => { redraw(); stage.focus(); });
  return view;
}

function photoView() {
  if (editing) return cropView();
  const { photo } = state;
  if (!photo) {
    return h('button', { class: 'drop', onclick: pickFile },
      h('div', { class: 'ic', html: ICON.camera }),
      h('b', {}, 'Profil fotoğrafını seç'),
      h('span', {}, 'Sürükleyip bırakabilirsin · JPG, PNG, WebP'));
  }
  const targets = activeTargets();
  const fresh = targets.filter((p) => isUpToDate(p, state.statuses[p.id], photo)).length;
  return h('div', { class: 'current' },
    h('button', { class: 'avatar', onclick: pickFile, 'aria-label': 'Fotoğrafı değiştir', title: 'Fotoğrafı değiştir' },
      h('img', { src: photo.dataUrl, alt: '' }), h('span', { class: 'ov', html: ICON.camera })),
    h('div', { class: 'meta' },
      h('div', { class: 'title' }, 'Profil fotoğrafın'),
      h('div', { class: 'sub' }, targets.length
        ? `${fresh}/${targets.length} platform güncel`
        : `Seçildi ${relTime(photo.updatedAt)}`),
      targets.length ? h('div', { class: 'progress-ring', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(targets.length), 'aria-valuenow': String(fresh), 'aria-label': 'Güncel platformlar' },
        Object.assign(h('i'), { style: `width:${(fresh / targets.length) * 100}%` })) : null),
    h('button', { class: 'btn', onclick: pickFile }, 'Değiştir'));
}

// ---- Platforms --------------------------------------------------------------

const enabledPlatforms = () => PLATFORMS.filter((p) => isEnabled(p, state.settings));
// Platforms "Update everywhere" will touch.
const activeTargets = () => enabledPlatforms().filter((p) => p.kind !== 'manual' && !missingSetup(p, state.settings).length);

function rowAction(p, status) {
  const label = (verb) => `${p.name}: ${verb}`;
  if (missingSetup(p, state.settings).length) {
    return h('button', { class: 'btn', onclick: () => openSetup(`#p-${p.id}`) }, 'Kur');
  }
  if (status?.state === 'pending' && status.tabId) {
    return h('button', { class: 'btn', onclick: () => send({ type: 'focusTab', tabId: status.tabId }) }, 'Sekmeye git');
  }
  if (p.kind === 'manual') {
    return h('button', { class: 'btn ghost icon', html: ICON.external, title: 'Ayar sayfasını aç ve fotoğrafı indir',
      'aria-label': label('ayar sayfasını aç'), disabled: !state.photo, onclick: () => send({ type: 'openManual', id: p.id }) });
  }
  const running = status?.state === 'running';
  return h('button', { class: 'btn ghost icon', html: ICON.sync, title: 'Şimdi güncelle', 'aria-label': label('şimdi güncelle'),
    disabled: !state.photo || running || state.run.active, onclick: () => send({ type: 'sync', id: p.id }) });
}

// The photo the platform shows now (read from its page), with the platform's
// monogram as a small badge; just the monogram when we haven't seen one yet.
function faceView(p) {
  const av = state.avatars[p.id];
  if (!av?.url) return monogram(p, 32);
  const img = h('img', { src: av.url, alt: '', referrerpolicy: 'no-referrer',
    title: `${p.name} profilindeki fotoğraf · ${relTime(av.at)}` });
  const face = h('span', { class: 'face' }, img, monogram(p, 14));
  img.addEventListener('error', () => face.replaceWith(monogram(p, 32)));
  return face;
}

function rowView(p) {
  const status = state.statuses[p.id];
  const v = statusView(p, status, state.settings, state.photo);
  const av = state.avatars[p.id];
  const busy = ['running', 'pending'].includes(status?.state);
  const signedOut = state.sessions[p.id] === false || av?.loggedIn === false;
  return h('li', { class: 'row' },
    faceView(p),
    h('div', { class: 'info' },
      h('div', { class: 'name' }, p.name, p.hint ? h('small', {}, p.hint) : null),
      h('div', { class: `st tone-${v.tone}${status?.state === 'pending' ? ' no-spin' : ''}` },
        h('i', { html: v.icon, style: 'display:inline-flex' }), h('span', {}, v.label)),
      signedOut && !busy ? h('div', { class: 'st tone-warn' }, h('span', {}, 'Oturum kapalı, sitede giriş yap')) : null,
      v.detail ? h('div', { class: 'detail' }, v.detail) : null),
    h('div', { class: 'act' }, rowAction(p, status)));
}

function platformsView() {
  const enabled = enabledPlatforms();
  if (!enabled.length) {
    return h('div', { class: 'empty' },
      h('b', {}, 'Hangi platformları kullanıyorsun?'),
      h('p', {}, 'Seçtiğin platformlar burada listelenir.'),
      h('button', { class: 'btn primary', onclick: () => openSetup() }, 'Platformları seç'));
  }
  const groups = ['api', 'automation', 'manual']
    .map((kind) => [kind, enabled.filter((p) => p.kind === kind)])
    .filter(([, list]) => list.length);
  const peekBtn = () => h('button', { class: 'peek', disabled: state.peek.active || state.run.active,
    title: 'Oturumun açık olduğu siteleri bulur, listeye ekler ve her sitedeki mevcut profil fotoğrafını arka planda okur',
    onclick: () => { send({ type: 'peekAll' }); toast('Oturum açık hesapların bulunuyor, siteler arka planda açılıp kapanacak.'); } },
  state.peek.active ? 'Bakılıyor…' : 'Hesaplarımı bul');
  return h('div', {}, ...groups.map(([kind, list]) => h('div', { class: 'group' },
    h('h3', {}, KIND_LABEL[kind], h('span', { class: 'tools' },
      kind === 'automation' ? peekBtn() : null, h('span', { title: KIND_HELP[kind] }, 'ⓘ'))),
    h('ul', {}, ...list.map(rowView)))),
  h('div', { class: 'group' }, h('button', { class: 'btn ghost', style: 'margin-left:-8px;color:var(--fg-2)', onclick: () => openSetup() },
    h('i', { html: ICON.plus, style: 'display:inline-flex' }), 'Platform ekle veya kaldır')));
}

// ---- Footer -----------------------------------------------------------------

function footerView() {
  if (!state.photo || editing || !enabledPlatforms().length) return null;
  const { run, statuses } = state;

  if (run.active) {
    const finished = (run.ids || []).filter((id) => {
      const s = statuses[id];
      return s && s.at >= run.startedAt && ['ok', 'error', 'cancelled', 'needs-setup'].includes(s.state);
    }).length;
    const total = run.ids?.length || 1;
    const current = run.current && getPlatform(run.current);
    const waiting = (run.queue || []).map(getPlatform).filter(Boolean);
    return h('div', { class: 'run' },
      h('div', { class: 'line' }, h('b', {}, 'Güncelleniyor', h('span', { class: 'count' }, `${finished}/${total}`)),
        h('button', { class: 'btn ghost', onclick: () => send({ type: 'cancelRun' }) }, 'Durdur')),
      h('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(total), 'aria-valuenow': String(finished) },
        Object.assign(h('i'), { style: `width:${(finished / total) * 100}%` })),
      current ? h('div', { class: 'now' }, monogram(current, 20),
        h('span', {}, `${current.name} güncelleniyor${waiting.length ? ` · ${waiting.length} sırada` : ''}`),
        statuses[current.id]?.tabId ? h('button', { class: 'btn', onclick: () => send({ type: 'focusTab', tabId: statuses[current.id].tabId }) }, 'Sekmeye git') : null) : null);
  }

  const targets = activeTargets();
  const outdated = targets.filter((p) => !isUpToDate(p, statuses[p.id], state.photo));
  const autos = outdated.filter((p) => p.kind === 'automation').length;
  const btn = h('button', { class: `btn block ${outdated.length ? 'primary' : 'done'}`, disabled: !outdated.length,
    onclick: () => { send({ type: 'syncAll' }); if (autos) toast('Sekmeler hepsi birden açılıp sırayla güncellenecek, biten kapanacak.'); } },
  outdated.length ? h('span', {}, `Her yerde güncelle · ${outdated.length}`) : h('span', {}, 'Hepsi güncel'),
  outdated.length ? h('i', { html: ICON.arrow, style: 'display:inline-flex' }) : h('i', { html: ICON.check, style: 'display:inline-flex' }));
  return h('div', {}, btn,
    autos ? h('div', { class: 'note' }, `${autos} platformun sekmesi birlikte açılıp sırayla güncellenecek.`) : null);
}

// ---- Render -----------------------------------------------------------------

function render() {
  $('#photo').replaceChildren(photoView());
  $('#platforms').replaceChildren(editing ? '' : platformsView());
  const f = footerView();
  $('#footer').replaceChildren(...(f ? [f] : []));
}

let loadSeq = 0;
async function load() {
  const seq = ++loadSeq;
  const [settings, data] = await Promise.all([getSettings(), chrome.storage.local.get(['photo', 'statuses', 'run', 'avatars', 'peek', 'sessions'])]);
  if (seq !== loadSeq) return; // a newer load is in flight; don't render stale data
  state = { settings, photo: data.photo || null, statuses: data.statuses || {}, avatars: data.avatars || {}, sessions: data.sessions?.found || {},
    peek: data.peek || { active: false }, run: data.run || { active: false } };
  render();
}

$('#openSettings').innerHTML = ICON.settings;
$('#openSettings').addEventListener('click', () => openSetup());
$('#file').addEventListener('change', (e) => { startCrop(e.target.files[0]); e.target.value = ''; });

// Drag & drop anywhere in the popup.
document.addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('dragging'); });
document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('dragging'); });
document.addEventListener('drop', (e) => {
  e.preventDefault();
  document.body.classList.remove('dragging');
  startCrop(e.dataTransfer.files[0]);
});

chrome.storage.onChanged.addListener(() => { if (!editing) load(); });
load();

// Every time the popup opens: find the accounts you're signed in to (cookie
// check only, no tabs) and add the new ones to the list.
send({ type: 'detectSessions' }).then((res) => {
  const added = (res?.value?.added || []).map((id) => getPlatform(id)?.name).filter(Boolean);
  if (added.length) toast(`Oturumun açık olduğu için eklendi: ${added.join(', ')}`);
}).catch(() => {});
