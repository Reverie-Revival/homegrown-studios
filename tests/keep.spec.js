// @ts-check
const { test, expect } = require('@playwright/test');

async function recordPart(page) {
  await page.locator('#recBtn').click();
  await expect(page.locator('#status')).toContainText('Recording');
  await page.waitForTimeout(2400 + 1200);
  await page.locator('#recBtn').click();
  await expect(page.locator('.clip')).toHaveCount(1);
}

test('a song is kept on the device and comes back after closing the page', async ({ page }) => {
  const problems = [];
  page.on('console', m => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
  page.on('pageerror', e => problems.push('page error: ' + e.message));

  await page.goto('/index.html');
  await expect(page.locator('#saveState')).toContainText('saves itself');   // empty start: no banner
  await expect(page.locator('#resume')).toBeHidden();

  await recordPart(page);
  await page.locator('#selName').fill('Drums');
  await page.locator('#swatches .sw').nth(2).click();
  await page.locator('#selVol').fill('0.6');
  await page.locator('#bpmUp').click();                                      // 105 BPM
  await expect(page.locator('#saveState')).toHaveText('✓ Saved on this device');
  const color = await page.locator('.clip').first().evaluate(el => el.style.background);

  // Close the page and open it again.
  await page.reload();
  await expect(page.locator('#resume')).toBeVisible();
  await expect(page.locator('#resumeMsg')).toContainText('1 part');
  await expect(page.locator('.clip')).toHaveCount(0);
  await expect(page.locator('#recBtn')).toBeDisabled();                      // must choose first

  // Reloading again without choosing must NOT wipe the saved song.
  await page.reload();
  await expect(page.locator('#resumeMsg')).toContainText('1 part');

  await page.locator('#continueBtn').click();
  await expect(page.locator('#resume')).toBeHidden();
  await expect(page.locator('.clip')).toHaveCount(1);
  await expect(page.locator('.clip .cname')).toHaveText('Drums');
  expect(await page.locator('.clip').first().evaluate(el => el.style.background)).toBe(color);
  await expect(page.locator('#bpm')).toHaveText('105');
  await page.locator('.clip').first().click();
  await expect(page.locator('#selVol')).toHaveValue('0.6');
  await expect(page.locator('#recBtn')).toBeEnabled();

  // The restored sound plays and exports.
  await page.locator('#playBtn').click();
  await expect(page.locator('#playBtn')).toHaveText('■ Stop');
  await page.locator('#playBtn').click();
  const dl = page.waitForEvent('download');
  await page.locator('#exportBtn').click();
  const bytes = require('fs').readFileSync(await (await dl).path());
  let loud = 0;
  for (let i = 44; i + 1 < bytes.length; i += 2) if (Math.abs(bytes.readInt16LE(i)) > 300) loud++;
  expect(loud).toBeGreaterThan(100);
  expect(problems).toEqual([]);
});

test('New song asks "Sure?" first, then clears the saved song', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  await expect(page.locator('#saveState')).toHaveText('✓ Saved on this device');

  await page.locator('#newSongBtn').click();
  expect(await page.locator('#newSongBtn').textContent()).toContain('Sure?');
  await expect(page.locator('.clip')).toHaveCount(1);                        // nothing lost yet
  await page.locator('#newSongBtn').click();
  await expect(page.locator('.clip')).toHaveCount(0);

  await page.reload();
  await expect(page.locator('#resume')).toBeHidden();                        // nothing saved any more
});

test('Start a new song from the welcome-back bar also asks "Sure?"', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  await expect(page.locator('#saveState')).toHaveText('✓ Saved on this device');
  await page.reload();
  await page.locator('#startNewBtn').click();
  expect(await page.locator('#startNewBtn').textContent()).toContain('Sure?');
  await expect(page.locator('#resume')).toBeVisible();
  await page.locator('#startNewBtn').click();
  await expect(page.locator('#resume')).toBeHidden();
  await expect(page.locator('#recBtn')).toBeEnabled();
  await page.reload();
  await expect(page.locator('#resume')).toBeHidden();
});

test('deleting a part removes it from the saved song', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  await page.locator('#dupBtn').click();
  await expect(page.locator('.clip')).toHaveCount(2);
  await page.locator('#delBtn').click(); await page.locator('#delBtn').click();
  await expect(page.locator('.clip')).toHaveCount(1);
  await expect(page.locator('#saveState')).toHaveText('✓ Saved on this device');
  await page.reload();
  await expect(page.locator('#resumeMsg')).toContainText('1 part');
});
