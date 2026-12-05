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

test('a selected part can be trimmed straight away, with no Trim button', async ({ page }) => {
  const problems = [];
  page.on('console', m => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('pageerror', e => problems.push(e.message));
  await page.goto('/index.html');
  await recordPart(page);                                           // the new part is selected automatically
  await expect(page.locator('#trimBtn')).toHaveCount(0);
  await expect(page.locator('.th')).toHaveCount(2);                // two handles, nothing to press first
  const clip = page.locator('.clip').first();
  const full = await box(clip);
  const fullWav = await wavBytes(page);

  await dragBy(page, page.locator('.th.l'), 40);                   // cut ~0.67 s off the start
  await dragBy(page, page.locator('.th.r'), -40);                  // and ~0.67 s off the end
  const mid = await box(clip);
  expect(mid.width).toBeLessThan(full.width - 60);
  expect(mid.x).toBeGreaterThan(full.x + 30);                      // the part's start moved right with the handle
  await expect(page.locator('#saveState')).toHaveText('✓ Saved on this device');   // saved without any Done button
  expect(await wavBytes(page)).toBeLessThan(fullWav - 100000);     // the saved song is shorter

  // Dragging the handles back out brings back what was cut (nothing was destroyed).
  await dragBy(page, page.locator('.th.r'), 200);                  // far past the original end
  await dragBy(page, page.locator('.th.l'), -200);                 // far past the original start
  const back = await box(clip);
  expect(Math.abs(back.width - full.width)).toBeLessThan(3);       // stops at the full recording
  expect(problems).toEqual([]);
});

test('only the selected part shows handles, and they hide while playing', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  await page.locator('#dupBtn').click();                           // the copy becomes the selected one
  await expect(page.locator('.clip')).toHaveCount(2);
  await expect(page.locator('.th')).toHaveCount(2);
  await expect(page.locator('.clip.sel .th')).toHaveCount(2);      // both handles are on the selected part
  await page.locator('#timeline').click({ position: { x: 900, y: 150 } });   // click empty space: nothing selected
  await expect(page.locator('.th')).toHaveCount(0);
  await page.locator('.clip').first().click();
  await expect(page.locator('.th')).toHaveCount(2);
  await page.locator('#playBtn').click();
  await expect(page.locator('.th.l').first()).toBeHidden();        // no trimming while playing
  await page.locator('#playBtn').click();
  await expect(page.locator('.th.l').first()).toBeVisible();
});

test('handles stop before they cross each other', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  await dragBy(page, page.locator('.th.l'), 5000);                 // try to push the left handle past the right one
  const b = await box(page.locator('.clip').first());
  expect(b.width).toBeGreaterThan(8);
});

test('a trim, and a copy of a trimmed part, survive closing the page', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  await dragBy(page, page.locator('.th.r'), -60);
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

test('dragging the middle of a part still moves it, not trims it', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  const clip = page.locator('.clip').first();
  const before = await box(clip);
  await dragBy(page, clip, 120);                                   // grab the middle
  const after = await box(clip);
  expect(after.x).toBeGreaterThan(before.x + 60);
  expect(Math.abs(after.width - before.width)).toBeLessThan(2);
});
