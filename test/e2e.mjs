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
const MOCKS = {
  'www.linkedin.com': 'linkedin', 'www.facebook.com': 'facebook', 'github.com': 'github', 'x.com': 'x',
};
const mockFor = (host) => fs.readFileSync(path.join(root, 'test/mocks', `${MOCKS[host]}.html`), 'utf8');
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'imgsync-'));

// Serve the mock over HTTPS and point www.linkedin.com at it, so the real
// extension code (chrome.tabs.create + chrome.scripting) runs unchanged.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'imgsync-cert-'));
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=mock',
  '-keyout', path.join(tmp, 'k.pem'), '-out', path.join(tmp, 'c.pem')], { stdio: 'ignore' });
const server = https.createServer({ key: fs.readFileSync(path.join(tmp, 'k.pem')), cert: fs.readFileSync(path.join(tmp, 'c.pem')) },
  (req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end(mockFor(req.headers.host.split(':')[0])); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const ctx = await chromium.launchPersistentContext(userDataDir, {
  headless: true,
  channel: 'chromium',
  ignoreHTTPSErrors: true,
  args: [`--disable-extensions-except=${root}`, `--load-extension=${root}`,
    `--host-resolver-rules=${Object.keys(MOCKS).map((h) => `MAP ${h}:443 127.0.0.1:${port}`).join(',')}`, '--ignore-certificate-errors', '--no-proxy-server'],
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
  assert.equal(rows, 17);
  assert.match(await popup.locator('#api li').first().innerText(), /Kurulum gerekli/);
  console.log('ok popup: 17 platforms listed, API ones ask for setup');
  await popup.screenshot({ path: path.join(root, 'test/popup.png') });

  for (const id of ['linkedin', 'facebook', 'github', 'x']) {
    const tabPromise = ctx.waitForEvent('page');
    const res = await popup.evaluate((pid) => chrome.runtime.sendMessage({ type: 'sync', id: pid }), id);
    assert.equal(res.value.state, 'pending', `${id}: ${JSON.stringify(res)}`);
    const tab = await tabPromise;
    await tab.locator('#image-sync-panel #go').click();
    await tab.waitForFunction(() => window.result, null, { timeout: 40000 });
    const result = await tab.evaluate(() => window.result);
    assert.equal(result.type, 'image/jpeg', id);
    assert.ok(result.size > 1000, id);
    if (id === 'x') assert.equal(result.input, 'avatar');
    await popup.waitForFunction(async (pid) => (await chrome.storage.local.get('statuses')).statuses?.[pid]?.state === 'ok', id);
    console.log(`ok ${id}: uploaded`, JSON.stringify(result), 'and status is ok');
    await tab.close();
  }
} finally {
  await ctx.close();
  server.close();
}
