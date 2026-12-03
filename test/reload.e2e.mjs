// Checks the unpacked-mode auto-reload: node test/reload.e2e.mjs
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ext = fs.mkdtempSync(path.join(os.tmpdir(), 'omnipic-ext-'));
for (const p of ['manifest.json', 'icons', 'src', 'popup', 'options']) fs.cpSync(path.join(root, p), path.join(ext, p), { recursive: true });

const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'omnipic-prof-')), {
  headless: true, channel: 'chromium',
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
});
try {
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  // chrome.runtime.reload() unloads a --load-extension extension in this
  // automated browser, so record the call instead of performing it.
  await sw.evaluate(() => { chrome.runtime.reload = () => chrome.storage.local.set({ reloadCalled: true }); });
  const get = () => sw.evaluate(() => chrome.storage.local.get(['devFingerprint', 'devReloadedAt', 'reloadCalled']));
  for (let i = 0; i < 50 && !(await get()).devFingerprint; i++) await new Promise((r) => setTimeout(r, 200));
  assert.ok((await get()).devFingerprint, 'fingerprint recorded');
  await new Promise((r) => setTimeout(r, 4000));
  assert.ok(!(await get()).reloadCalled, 'no reload while nothing changed');

  fs.appendFileSync(path.join(ext, 'popup/popup.css'), '\n/* changed */\n'); // like a git pull
  let state = {};
  for (let i = 0; i < 50 && !state.reloadCalled; i++) { await new Promise((r) => setTimeout(r, 200)); state = await get(); }
  assert.ok(state.reloadCalled, 'reload requested after a file changed');
  assert.ok(state.devReloadedAt);
  console.log('ok reload: a file change triggers a reload within a few seconds, nothing otherwise');
} finally {
  await ctx.close();
}
