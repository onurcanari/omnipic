// End-to-end check in real Chromium: node test/e2e.mjs
// Loads the unpacked extension, picks a photo in the popup, then runs the
// LinkedIn flow against a local mock of the profile page.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import assert from 'node:assert/strict';
import https from 'node:https';
import { execFileSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mock = fs.readFileSync(path.join(root, 'test/mock-linkedin.html'), 'utf8');
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'imgsync-'));

// Serve the mock over HTTPS and point www.linkedin.com at it, so the real
// extension code (chrome.tabs.create + chrome.scripting) runs unchanged.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'imgsync-cert-'));
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=www.linkedin.com',
  '-keyout', path.join(tmp, 'k.pem'), '-out', path.join(tmp, 'c.pem')], { stdio: 'ignore' });
const server = https.createServer({ key: fs.readFileSync(path.join(tmp, 'k.pem')), cert: fs.readFileSync(path.join(tmp, 'c.pem')) },
  (req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end(mock); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const ctx = await chromium.launchPersistentContext(userDataDir, {
  headless: true,
  channel: 'chromium',
  ignoreHTTPSErrors: true,
  args: [`--disable-extensions-except=${root}`, `--load-extension=${root}`,
    `--host-resolver-rules=MAP www.linkedin.com:443 127.0.0.1:${port}`, '--ignore-certificate-errors', '--no-proxy-server'],
});
try {
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = new URL(sw.url()).host;

  const popup = await ctx.newPage();
  await popup.goto(`chrome-extension://${extId}/popup/popup.html`);
  // 1200x800 test image -> should become a 800x800 square JPEG.
  const png = await popup.evaluate(async () => {
    const c = new OffscreenCanvas(1200, 800); const g = c.getContext('2d');
    g.fillStyle = '#e11d48'; g.fillRect(0, 0, 1200, 800);
    const b = await c.convertToBlob({ type: 'image/png' });
    return [...new Uint8Array(await b.arrayBuffer())];
  });
  await popup.setInputFiles('#file', { name: 'me.png', mimeType: 'image/png', buffer: Buffer.from(png) });
  await popup.waitForFunction(() => document.getElementById('preview').src.startsWith('data:image/jpeg'));
  const dims = await popup.evaluate(async () => {
    const { photo } = await chrome.storage.local.get('photo');
    const bm = await createImageBitmap(await (await fetch(photo.dataUrl)).blob());
    return [bm.width, bm.height];
  });
  assert.deepEqual(dims, [800, 800]);
  console.log('ok popup: photo cropped to', dims.join('x'));

  const rows = await popup.locator('li').count();
  assert.equal(rows, 9);
  assert.match(await popup.locator('#api li').first().innerText(), /Kurulum gerekli/);
  console.log('ok popup: 9 platforms listed, API ones ask for setup');
  await popup.screenshot({ path: path.join(root, 'test/popup.png') });

  const tabPromise = ctx.waitForEvent('page');
  const res = await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'sync', id: 'linkedin' }));
  assert.equal(res.value.state, 'pending', JSON.stringify(res));
  const li = await tabPromise;
  await li.locator('#go').click();
  await li.waitForFunction(() => window.result, null, { timeout: 30000 });
  const result = await li.evaluate(() => window.result);
  assert.equal(result.type, 'image/jpeg');
  assert.ok(result.size > 1000);
  await popup.waitForFunction(async () => (await chrome.storage.local.get('statuses')).statuses?.linkedin?.state === 'ok');
  console.log('ok linkedin: uploaded', result, 'and status is ok');
} finally {
  await ctx.close();
  server.close();
}
