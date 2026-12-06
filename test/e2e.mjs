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
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'omnipic-'));

// Serve the mock over HTTPS and point www.linkedin.com at it, so the real
// extension code (chrome.tabs.create + chrome.scripting) runs unchanged.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'omnipic-cert-'));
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

  const shots = path.join(root, 'docs/screenshots');
  fs.mkdirSync(shots, { recursive: true });
  // page.waitForFunction does not await async predicates, so poll explicitly.
  const until = async (page, fn, arg, timeout = 30000) => {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      if (await page.evaluate(fn, arg)) return;
      await new Promise((r) => setTimeout(r, 200));
    }
    throw new Error(`timed out: ${fn}`);
  };
  const shot = (page, name) => page.screenshot({ path: path.join(shots, `${name}.png`) });

  // Setup page: welcome state, then pick platforms.
  const setup = await ctx.newPage();
  await setup.setViewportSize({ width: 900, height: 1100 });
  await setup.goto(`chrome-extension://${extId}/options/options.html`);
  assert.ok(await setup.locator('#welcome').isVisible());
  for (const id of ['slack', 'linkedin', 'facebook', 'x', 'github']) await setup.locator(`label[for="en-${id}"]`).click();
  await until(setup, async () => (await chrome.storage.local.get('settings')).settings?.enabled?.github === true);
  assert.equal(await setup.locator('details.setup').count(), 1); // only Slack needs a connection
  assert.ok(await setup.locator('#welcome').isHidden());
  await shot(setup, 'setup');
  console.log('ok setup: platforms picked, only Slack asks for a connection');

  const popup = await ctx.newPage();
  await popup.setViewportSize({ width: 380, height: 600 });
  popup.on('console', (m) => console.log('POPUP', m.type(), m.text()));
  popup.on('pageerror', (e) => console.log('POPUP ERR', e.message));
  await popup.goto(`chrome-extension://${extId}/popup/popup.html`);
  assert.ok(await popup.locator('.drop').isVisible());
  await shot(popup, 'popup-empty');

  // 1200x800 test image -> crop editor -> 800x800 square JPEG.
  const png = await popup.evaluate(async () => {
    const c = new OffscreenCanvas(1200, 800); const g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 1200, 800); grd.addColorStop(0, '#6366f1'); grd.addColorStop(1, '#ec4899');
    g.fillStyle = grd; g.fillRect(0, 0, 1200, 800);
    g.fillStyle = '#fde68a'; g.beginPath(); g.arc(600, 330, 150, 0, 7); g.fill();
    g.beginPath(); g.ellipse(600, 800, 260, 230, 0, 0, 7); g.fill();
    const b = await c.convertToBlob({ type: 'image/png' });
    return [...new Uint8Array(await b.arrayBuffer())];
  });
  await popup.setInputFiles('#file', { name: 'me.png', mimeType: 'image/png', buffer: Buffer.from(png) });
  await popup.locator('.crop').waitFor();
  await shot(popup, 'popup-crop');
  await popup.getByRole('button', { name: 'Kaydet' }).click();
  await popup.locator('.current').waitFor();
  const dims = await popup.evaluate(async () => {
    const { photo } = await chrome.storage.local.get('photo');
    const bm = await createImageBitmap(await (await fetch(photo.dataUrl)).blob());
    return [bm.width, bm.height];
  });
  assert.deepEqual(dims, [800, 800]);
  console.log('ok popup: crop editor saved', dims.join('x'));

  assert.equal(await popup.locator('li.row').count(), 5);
  assert.match(await popup.locator('li.row').first().innerText(), /Kurulum gerekli/);
  assert.match(await popup.locator('footer').innerText(), /Update everywhere · 4/);
  await shot(popup, 'popup-ready');
  console.log('ok popup: 5 chosen platforms listed, CTA targets 4');

  // "Update everywhere": all automation tabs load at once, then upload one by one in front;
  // upload on their own and close when done.
  const opened = [];
  const onPage = (p) => opened.push(p);
  ctx.on('page', onPage);
  await popup.locator('footer .btn.primary').click();
  const deadline = Date.now() + 30000;
  while (opened.length < 4 && Date.now() < deadline) await popup.waitForTimeout(200);
  ctx.off('page', onPage);
  assert.equal(opened.length, 4, 'all four automation tabs open at once');
  await popup.waitForTimeout(300);
  await shot(popup, 'popup-running');
  const done = await Promise.all(opened.map(async (tab, i) => {
    await tab.waitForLoadState();
    await tab.locator('#omnipic-panel').waitFor({ timeout: 20000 });
    if (i === 0) {
      await tab.setViewportSize({ width: 900, height: 420 });
      await tab.screenshot({ path: path.join(shots, 'panel.png') });
    }
    // No click: the panel starts the upload on its own.
    const host = new URL(tab.url()).host;
    const handle = await tab.waitForFunction(() => window.result, null, { timeout: 120000 });
    const result = await handle.jsonValue();
    assert.equal(result.type, 'image/jpeg');
    if (host === 'x.com') assert.equal(result.input, 'avatar');
    await tab.waitForEvent('close', { timeout: 20000 });
    return host;
  }));
  console.log('ok run: 4 tabs loaded together, uploaded in turn and closed', done.join(', '));
  await until(popup, async () => {
    const { run, statuses } = await chrome.storage.local.get(['run', 'statuses']);
    return !run.active && ['linkedin', 'facebook', 'x', 'github'].every((id) => statuses[id]?.state === 'ok');
  });
  await popup.waitForTimeout(300);
  assert.match(await popup.locator('footer').innerText(), /All up to date/);
  assert.match(await popup.locator('.current .sub').innerText(), /4\/4 platforms up to date/);
  await shot(popup, 'popup-done');
  await popup.emulateMedia({ colorScheme: 'dark' });
  await popup.mouse.move(0, 0);
  await popup.waitForTimeout(400); // let colour transitions finish
  await shot(popup, 'popup-dark');
  await popup.emulateMedia({ colorScheme: 'light' });
  console.log('ok run: all platforms up to date');

  // Cancelling in a tab is reported as cancelled, not as an error.
  const tabPromise = ctx.waitForEvent('page');
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'sync', id: 'github' }));
  const t = await tabPromise;
  await t.locator('#omnipic-panel #cancel').click();
  await until(popup, async () => (await chrome.storage.local.get('statuses')).statuses.github.state === 'cancelled');
  console.log('ok cancel: status is cancelled');
} finally {
  await ctx.close();
  server.close();
}
