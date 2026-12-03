import { PLATFORMS, missingSetup } from '../src/lib/platforms.js';
import { getSettings } from '../src/lib/storage.js';

const SIZE = 1024; // square output; fits Slack (512–1024), Gravatar (square only), Graph (<4 MB)

// Center-crop to a square and re-encode as JPEG.
async function toSquareJpeg(file) {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const out = Math.min(SIZE, side);
  const canvas = new OffscreenCanvas(out, out);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, out, out);
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, out, out);
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(blob);
  });
}

const send = (msg) => chrome.runtime.sendMessage(msg);

function row(platform, status, settings) {
  const li = document.createElement('li');
  const missing = missingSetup(platform, settings);
  const state = missing.length ? 'needs-setup' : status?.state || '';
  li.className = state;
  const text = missing.length ? 'Kurulum gerekli' : status?.message || '';
  li.innerHTML = `<div class="name"><b></b><span class="status"></span></div><button></button>`;
  li.querySelector('b').textContent = platform.name;
  li.querySelector('.status').textContent = text;
  li.querySelector('.status').title = text;
  const btn = li.querySelector('button');
  if (missing.length) {
    btn.textContent = 'Kur';
    btn.onclick = () => chrome.runtime.openOptionsPage();
  } else if (platform.kind === 'manual') {
    btn.textContent = 'Aç';
    btn.onclick = () => send({ type: 'openManual', id: platform.id });
  } else {
    btn.textContent = state === 'running' ? '…' : 'Senkronla';
    btn.disabled = state === 'running';
    btn.onclick = () => send({ type: 'sync', id: platform.id });
  }
  return li;
}

async function render() {
  const [settings, { photo, statuses = {} }] = await Promise.all([
    getSettings(),
    chrome.storage.local.get(['photo', 'statuses']),
  ]);
  if (photo) document.getElementById('preview').src = photo.dataUrl;
  for (const kind of ['api', 'automation', 'manual']) {
    const ul = document.getElementById(kind);
    ul.replaceChildren(...PLATFORMS.filter((p) => p.kind === kind).map((p) => row(p, statuses[p.id], settings)));
  }
  document.getElementById('syncAll').disabled = !photo;
}

document.getElementById('file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const dataUrl = await toSquareJpeg(file);
  await chrome.storage.local.set({ photo: { dataUrl, updatedAt: Date.now() }, statuses: {} });
});

document.getElementById('syncAll').addEventListener('click', () => send({ type: 'syncAll' }));
document.getElementById('settings').addEventListener('click', (e) => { e.preventDefault(); chrome.runtime.openOptionsPage(); });
chrome.storage.onChanged.addListener(render);
render();
