// @ts-check
const { test, expect } = require('@playwright/test');
const fs = require('fs');

async function recordPart(page, ms = 2500) {
  await page.locator('#recBtn').click();
  await expect(page.locator('#status')).toContainText('Recording');
  await page.waitForTimeout(2400 + ms);
  await page.locator('#recBtn').click();
}
const box = async (loc) => { const b = await loc.boundingBox(); if (!b) throw new Error('no box'); return b; };
async function tapPart(page, index, frac) {
  const b = await box(page.locator('.clip').nth(index));
  await page.mouse.click(b.x + b.width * frac, b.y + b.height * 0.75);
}
async function wavBytes(page) {
  const dl = page.waitForEvent('download');
  await page.locator('#exportBtn').click();
  return fs.readFileSync(await (await dl).path()).length;
}
const near = (a, b, tol) => expect(Math.abs(a - b), `${a} vs ${b}`).toBeLessThanOrEqual(tol);

test('Undo and Redo are off until there is something to take back', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page.locator('#undoBtn')).toBeDisabled();
  await expect(page.locator('#redoBtn')).toBeDisabled();
  await recordPart(page);
  await expect(page.locator('#undoBtn')).toBeEnabled();
  await expect(page.locator('#redoBtn')).toBeDisabled();
});

test('undo takes back a recording and redo puts it back', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  await expect(page.locator('.clip')).toHaveCount(1);
  await page.locator('#undoBtn').click();
  await expect(page.locator('.clip')).toHaveCount(0);
  await expect(page.locator('#status')).toContainText('Undid recording');
  await expect(page.locator('#undoBtn')).toBeDisabled();
  await page.locator('#redoBtn').click();
  await expect(page.locator('.clip')).toHaveCount(1);
  await expect(page.locator('#status')).toContainText('Redid recording');
});

test('undo steps back through rename, colour, volume, move, mute and trim one at a time', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  const clip = page.locator('.clip').first();
  const colour0 = await clip.evaluate(el => el.style.background);
  const x0 = (await box(clip)).x, w0 = (await box(clip)).width;

  await page.locator('#selName').fill('Drums');
  await page.locator('#swatches .sw').nth(3).click();
  await page.locator('#selVol').fill('0.4');
  const b = await box(clip);                                              // move it right
  await page.mouse.move(b.x + b.width / 2, b.y + b.height * 0.75);
  await page.mouse.down(); await page.mouse.move(b.x + b.width / 2 + 150, b.y + b.height * 0.75, { steps: 6 }); await page.mouse.up();
  await page.locator('#muteBtn').click();
  const tb = await box(page.locator('.th.r'));                            // trim the end
  await page.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2);
  await page.mouse.down(); await page.mouse.move(tb.x + tb.width / 2 - 40, tb.y + tb.height / 2, { steps: 5 }); await page.mouse.up();
  near((await box(clip)).width, w0 - 40, 4);

  await page.locator('#undoBtn').click();                                 // trim
  near((await box(clip)).width, w0, 3);
  await page.locator('#undoBtn').click();                                 // mute
  await expect(page.locator('#muteBtn')).toContainText('Mute');
  await page.locator('#undoBtn').click();                                 // move
  near((await box(clip)).x, x0, 3);
  await page.locator('#undoBtn').click();                                 // volume
  await expect(page.locator('#selVol')).toHaveValue('1');
  await expect(page.locator('#volVal')).toHaveText('100%');
  await page.locator('#undoBtn').click();                                 // colour
  expect(await clip.evaluate(el => el.style.background)).toBe(colour0);
  await page.locator('#undoBtn').click();                                 // rename
  await expect(page.locator('#selName')).toHaveValue('Part 1');
  await page.locator('#redoBtn').click();                                 // and forward again
  await expect(page.locator('#selName')).toHaveValue('Drums');
});

test('undo brings back a deleted part, its sound included', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  await page.locator('#selName').fill('Keeper');
  const before = await wavBytes(page);
  await page.locator('#delBtn').click(); await page.locator('#delBtn').click();
  await expect(page.locator('.clip')).toHaveCount(0);
  await expect(page.locator('#status')).toContainText('Undo');
  await page.locator('#undoBtn').click();
  await expect(page.locator('.clip')).toHaveCount(1);
  await expect(page.locator('.clip .cname')).toHaveText('Keeper');
  near(await wavBytes(page), before, 400);
});

test('undo takes back a cut and a glue, and the sound comes back too', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  const whole = await box(page.locator('.clip').first());
  const wholeWav = await wavBytes(page);
  await tapPart(page, 0, 0.5); await page.locator('.cutbtn').click();
  await expect(page.locator('.clip')).toHaveCount(2);
  await page.locator('#undoBtn').click();                                  // un-cut
  await expect(page.locator('.clip')).toHaveCount(1);
  near((await box(page.locator('.clip').first())).width, whole.width, 3);

  await page.locator('#dupBtn').click();                                   // two parts, then merge them
  await tapPart(page, 0, 0.5);
  await page.locator('#glueBtn').click();
  await tapPart(page, 1, 0.5);
  await expect(page.locator('.clip')).toHaveCount(1);
  await page.locator('#undoBtn').click();                                  // un-glue
  await expect(page.locator('.clip')).toHaveCount(2);
  near((await box(page.locator('.clip').nth(0))).width, whole.width, 3);
  near((await box(page.locator('.clip').nth(1))).width, whole.width, 3);
  await page.locator('#undoBtn').click();                                  // un-copy
  await expect(page.locator('.clip')).toHaveCount(1);
  near(await wavBytes(page), wholeWav, 400);
});

test('an undone glue stays undone after closing the page (the old sound is saved again)', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  const one = (await box(page.locator('.clip').first())).width;
  await page.locator('#dupBtn').click();
  await tapPart(page, 0, 0.5);
  await page.locator('#glueBtn').click();
  await tapPart(page, 1, 0.5);
  await expect(page.locator('.clip')).toHaveCount(1);
  await expect(page.locator('#saveState')).toHaveText('✓ Saved on this device');
  await page.locator('#undoBtn').click();
  await expect(page.locator('.clip')).toHaveCount(2);
  await expect(page.locator('#saveState')).toHaveText('✓ Saved on this device');
  await page.reload();
  await page.locator('#continueBtn').click();
  await expect(page.locator('.clip')).toHaveCount(2);
  near((await box(page.locator('.clip').first())).width, one, 3);          // not the merged double-length sound
});

test('undo takes back New song', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  await page.locator('#newSongBtn').click(); await page.locator('#newSongBtn').click();
  await expect(page.locator('.clip')).toHaveCount(0);
  await page.locator('#undoBtn').click();
  await expect(page.locator('.clip')).toHaveCount(1);
  await expect(page.locator('#saveState')).toHaveText('✓ Saved on this device');
  await page.reload();
  await expect(page.locator('#resumeMsg')).toContainText('1 part');        // it was saved again
});

test('a new edit clears Redo; Ctrl+Z and Ctrl+Shift+Z work; buttons are off while playing', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  await page.locator('#selName').fill('A');
  await page.locator('#undoBtn').click();
  await expect(page.locator('#redoBtn')).toBeEnabled();
  await page.locator('#muteBtn').click();                                  // a new edit
  await expect(page.locator('#redoBtn')).toBeDisabled();
  await page.locator('#timeline').click({ position: { x: 900, y: 200 } });  // click empty space so no text box has focus
  await page.keyboard.press('Control+z');
  await expect(page.locator('#muteBtn')).toHaveCount(1);
  await page.keyboard.press('Control+Shift+z');
  await page.locator('.clip').first().click();
  await expect(page.locator('#muteBtn')).toContainText('Unmute');
  await page.locator('#playBtn').click();
  await expect(page.locator('#undoBtn')).toBeDisabled();
  await page.locator('#playBtn').click();
  await expect(page.locator('#undoBtn')).toBeEnabled();
});
