// @ts-check
const { test, expect } = require('@playwright/test');
const fs = require('fs');

async function recordPart(page, ms = 3200) {
  await page.locator('#recBtn').click();
  await expect(page.locator('#status')).toContainText('Recording');
  await page.waitForTimeout(2400 + ms);
  await page.locator('#recBtn').click();
  await expect(page.locator('.clip')).toHaveCount(1);
}
const box = async (loc) => { const b = await loc.boundingBox(); if (!b) throw new Error('no box'); return b; };
async function dragBy(page, loc, dx) {
  const b = await box(loc);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + dx / 2, b.y + b.height / 2, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2 + dx, b.y + b.height / 2, { steps: 4 });
  await page.mouse.up();
}
async function wavBytes(page) {
  const dl = page.waitForEvent('download');
  await page.locator('#exportBtn').click();
  return fs.readFileSync(await (await dl).path()).length;
}

test('trim cuts the start and end, keeps the recording, and can be undone later', async ({ page }) => {
  const problems = [];
  page.on('console', m => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('pageerror', e => problems.push(e.message));
  await page.goto('/index.html');
  await recordPart(page);
  const clip = page.locator('.clip').first();
  const full = await box(clip);
  const fullWav = await wavBytes(page);

  await page.locator('#trimBtn').click();
  await expect(page.locator('#trimBar')).toBeVisible();
  await expect(page.locator('#recBtn')).toBeDisabled();            // locked while trimming
  await dragBy(page, page.locator('.th.l'), 40);                   // cut ~0.67 s off the start
  await dragBy(page, page.locator('.th.r'), -40);                  // and ~0.67 s off the end
  const mid = await box(clip);
  expect(mid.width).toBeLessThan(full.width - 60);
  expect(mid.x).toBeGreaterThan(full.x + 30);                      // the part's start moved right with the handle
  await page.locator('#trimDone').click();
  await expect(page.locator('#trimBar')).toBeHidden();
  await expect(page.locator('.th')).toHaveCount(0);
  await expect(page.locator('#recBtn')).toBeEnabled();

  expect(await wavBytes(page)).toBeLessThan(fullWav - 100000);     // the saved song is shorter

  // Cancel throws the changes away.
  const trimmed = await box(clip);
  await page.locator('#trimBtn').click();
  await dragBy(page, page.locator('.th.r'), -30);
  await page.locator('#trimCancel').click();
  expect(Math.abs((await box(clip)).width - trimmed.width)).toBeLessThan(2);

  // Trimming again can bring back what was cut (nothing was destroyed).
  await page.locator('#trimBtn').click();
  await dragBy(page, page.locator('.th.r'), 200);                  // far past the original end
  await dragBy(page, page.locator('.th.l'), -200);                 // far past the original start
  const back = await box(clip);
  expect(Math.abs(back.width - full.width)).toBeLessThan(3);       // stops at the full recording
  await page.locator('#trimDone').click();
  expect(problems).toEqual([]);
});

test('handles stop before they cross each other', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  await page.locator('#trimBtn').click();
  await dragBy(page, page.locator('.th.l'), 5000);                 // try to push the left handle past the right one
  const b = await box(page.locator('.clip').first());
  expect(b.width).toBeGreaterThan(8);
  await page.locator('#trimDone').click();
});

test('a trim, and a copy of a trimmed part, survive closing the page', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  await page.locator('#trimBtn').click();
  await dragBy(page, page.locator('.th.r'), -60);
  await page.locator('#trimDone').click();
  const trimmedWidth = (await box(page.locator('.clip').first())).width;
  await page.locator('#dupBtn').click();
  await expect(page.locator('.clip')).toHaveCount(2);
  expect(Math.abs((await box(page.locator('.clip').nth(1))).width - trimmedWidth)).toBeLessThan(2);   // copy is trimmed too
  await expect(page.locator('#saveState')).toHaveText('✓ Saved on this device');
  await page.reload();
  await page.locator('#continueBtn').click();
  await expect(page.locator('.clip')).toHaveCount(2);
  expect(Math.abs((await box(page.locator('.clip').first())).width - trimmedWidth)).toBeLessThan(2);
});
