// @ts-check
const { test, expect } = require('@playwright/test');

async function recordPart(page, ms = 1500) {
  await page.locator('#recBtn').click();
  await expect(page.locator('#status')).toContainText('Recording');
  await page.waitForTimeout(2400 + ms);
  await page.locator('#recBtn').click();
}

test('the mic is closed after recording and reopened for the next take', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  await expect(page.locator('.clip')).toHaveCount(1);
  expect(await page.evaluate('micStream === null')).toBe(true);        // no mic light, normal playback volume
  await page.locator('#timeline').click({ position: { x: 700, y: 120 } });
  await recordPart(page);
  await expect(page.locator('.clip')).toHaveCount(2);                   // the second take got a fresh mic
  expect(await page.evaluate('micStream === null')).toBe(true);
});

test('iPad audio mode: playback normally, play-and-record only while the mic is needed', async ({ page }) => {
  await page.addInitScript(() => {
    const log = [];
    let t = 'auto';
    Object.defineProperty(navigator, 'audioSession', { value: { get type() { return t; }, set type(v) { t = v; log.push(v); } } });
    // @ts-ignore
    window.__audioModes = log;
  });
  await page.goto('/index.html');
  await recordPart(page);
  await expect(page.locator('.clip')).toHaveCount(1);
  const modes = await page.evaluate('window.__audioModes');
  expect(modes[0]).toBe('playback');                                    // set before any sound plays (ignores the silent switch)
  expect(modes).toContain('play-and-record');
  expect(modes[modes.length - 1]).toBe('playback');                     // and back again after recording
});

test('on a touch screen, saving offers the share sheet with a real WAV file', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, permissions: ['microphone'], baseURL: 'http://127.0.0.1:8123' });
  const page = await context.newPage();
  await page.addInitScript(() => {
    navigator.canShare = () => true;
    // @ts-ignore
    navigator.share = async (d) => { window.__shared = d.files[0].type + ':' + d.files[0].size + ':' + d.files[0].name; };
  });
  await page.goto('/index.html');
  await recordPart(page);
  await expect(page.locator('.clip')).toHaveCount(1);
  await page.locator('#exportBtn').click();
  await expect(page.locator('#exportLink')).toContainText('save or share');
  await page.locator('#exportLink').click();
  const shared = String(await page.waitForFunction('window.__shared').then(h => h.jsonValue()));
  const [type, size, name] = shared.split(':');
  expect(type).toBe('audio/wav');
  expect(Number(size)).toBeGreaterThan(1000);
  expect(name).toBe('homegrown-song.wav');
  await context.close();
});

test('recording with the count-in off still works and lands at the playhead', async ({ page }) => {
  await page.goto('/index.html');
  await page.locator('#moreBtn').click();
  await page.locator('#countBtn').click();
  await page.locator('#recBtn').click();
  await expect(page.locator('#status')).toContainText('Recording');
  await page.waitForTimeout(1800);
  await page.locator('#recBtn').click();
  await expect(page.locator('#status')).toContainText('Recorded');
  const b = await page.locator('.clip').first().boundingBox();
  expect(b && b.width).toBeGreaterThan(60);                             // about 1.8 s, not clipped short
});

test('a call or Siri taking the sound away stops playback with a clear message', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page, 1000);
  await expect(page.locator('.clip')).toHaveCount(1);
  await page.locator('#playBtn').click();
  await expect(page.locator('#playBtn')).toHaveText('■ Stop');
  await page.evaluate('ctx.suspend()');                                 // what an interruption looks like to the page
  await expect(page.locator('#playBtn')).toHaveText('▶ Play');
  await expect(page.locator('#status')).toContainText('interrupted');
  await page.locator('#playBtn').click();                               // and Play works again afterwards
  await expect(page.locator('#playBtn')).toHaveText('■ Stop');
});

test('if the mic disappears mid-recording the take is kept and recording stops', async ({ page }) => {
  await page.goto('/index.html');
  await page.locator('#recBtn').click();
  await expect(page.locator('#status')).toContainText('Recording');
  await page.waitForTimeout(2400 + 1200);
  await page.evaluate(`micStream.getTracks().forEach(t => { t.stop(); t.dispatchEvent(new Event('ended')); })`);
  await expect(page.locator('#recBtn')).toHaveText('🔴 Record');
  await expect(page.locator('.clip')).toHaveCount(1);
});

test('Home Screen files exist and are linked', async ({ page, request }) => {
  await page.goto('/index.html');
  expect(await page.locator('link[rel=manifest]').getAttribute('href')).toBe('manifest.webmanifest');
  for (const path of ['/manifest.webmanifest', '/icons/apple-touch-icon.png', '/icons/icon-192.png', '/icons/icon-512.png']) {
    const r = await request.get(path);
    expect(r.status(), path).toBe(200);
  }
  const m = await (await request.get('/manifest.webmanifest')).json();
  expect(m.display).toBe('standalone');
});
