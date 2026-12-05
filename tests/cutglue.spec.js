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
/** Click a part at a fraction of its width (low down, away from the ✂ and 🔗 buttons). */
async function tapPart(page, index, frac) {
  const loc = page.locator('.clip').nth(index), b = await box(loc);
  await page.mouse.click(b.x + b.width * frac, b.y + b.height * 0.75);
}
async function wavBytes(page) {
  const dl = page.waitForEvent('download');
  await page.locator('#exportBtn').click();
  return fs.readFileSync(await (await dl).path()).length;
}
const near = (a, b, tol) => expect(Math.abs(a - b), `${a} vs ${b}`).toBeLessThanOrEqual(tol);

test('tap the selected part, then the ✂ on it cuts it in two', async ({ page }) => {
  const problems = [];
  page.on('console', m => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('pageerror', e => problems.push(e.message));
  await page.goto('/index.html');
  await recordPart(page);
  const whole = await box(page.locator('.clip').first());
  await expect(page.locator('.cutbtn')).toHaveCount(0);               // playhead is at the start: nothing to cut there
  const clock = await page.locator('#clock').textContent();
  await tapPart(page, 0, 0.5);                                         // tap the middle of the selected part
  expect(await page.locator('#clock').textContent()).not.toBe(clock); // the cut line moved there
  await expect(page.locator('.cutbtn')).toBeVisible();
  await page.locator('.cutbtn').click();
  await expect(page.locator('.clip')).toHaveCount(2);
  const a = await box(page.locator('.clip').nth(0)), b = await box(page.locator('.clip').nth(1));
  near(a.width + b.width, whole.width, 4);                             // nothing lost
  near(b.x, a.x + a.width, 3);                                         // the pieces still touch
  expect(await page.locator('.clip').nth(1).locator('.cname').textContent()).toContain('(cut)');
  expect(problems).toEqual([]);
});

test('the ✂ Cut button works after tapping the ruler, and says what to do if the line is outside the part', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  const c = await box(page.locator('.clip').first()), ruler = await box(page.locator('#ruler'));
  await page.mouse.click(c.x + c.width * 0.4, ruler.y + ruler.height / 2);   // ruler tap keeps the part selected
  await expect(page.locator('.clip.sel')).toHaveCount(1);
  await page.locator('#cutBtn').click();
  await expect(page.locator('.clip')).toHaveCount(2);

  await page.locator('.clip').nth(0).click({ position: { x: 5, y: 50 } });   // select the first piece
  await page.mouse.click(c.x + 900, ruler.y + ruler.height / 2);              // line far away from it
  await page.locator('#cutBtn').click();
  await expect(page.locator('.clip')).toHaveCount(2);
  await expect(page.locator('#status')).toContainText('where you want to cut');
});

/** Samples from the WAV between two fractions of its length (stereo 16-bit): how many are clearly loud, and the loudest. */
async function wavSlice(page, from, to) {
  const dl = page.waitForEvent('download');
  await page.locator('#exportBtn').click();
  const bytes = fs.readFileSync(await (await dl).path());
  const frames = (bytes.length - 44) / 4;
  let loud = 0, peak = 0;
  for (let f = Math.floor(frames * from); f < Math.floor(frames * to); f++) {
    const v = Math.abs(bytes.readInt16LE(44 + f * 4)); peak = Math.max(peak, v); if (v > 500) loud++;
  }
  return { loud, peak, total: bytes.length };
}

test('cut a bad bit out, delete it, glue the rest: the bad bit is gone (silent)', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  const whole = await box(page.locator('.clip').first());
  const before = await wavSlice(page, 0, 1);
  expect(before.loud).toBeGreaterThan(100);

  await tapPart(page, 0, 0.33); await page.locator('.cutbtn').click();         // A | B
  await expect(page.locator('.clip')).toHaveCount(2);
  await tapPart(page, 1, 0.01);                                                // select B
  await tapPart(page, 1, 0.5);                                                 // cut line in the middle of B
  await page.locator('.cutbtn').click();                                       // A | B | C
  await expect(page.locator('.clip')).toHaveCount(3);

  await tapPart(page, 1, 0.5);                                                 // select the middle piece (the "bad bit")
  await page.locator('#delBtn').click(); await page.locator('#delBtn').click();
  await expect(page.locator('.clip')).toHaveCount(2);                          // A  (gap)  C

  await tapPart(page, 0, 0.5);                                                 // select A
  await page.locator('#glueBtn').click();                                      // press Glue ...
  await expect(page.locator('#status')).toContainText('Now tap the part');
  await tapPart(page, 1, 0.5);                                                 // ... then tap the part to glue it to
  await expect(page.locator('.clip')).toHaveCount(1);
  await expect(page.locator('#status')).toContainText('Glued');
  const glued = await box(page.locator('.clip').first());
  near(glued.width, whole.width, 4);                                           // everything stayed where it was in the song
  const gap = await wavSlice(page, 0.40, 0.60);                                // where the bad bit was
  expect(gap.peak).toBeLessThan(50);                                           // silent
  const rest = await wavSlice(page, 0, 1);
  expect(rest.loud).toBeGreaterThan(0);                                        // the good parts are still there
});

test('cut then glue the two pieces straight away gives back the original, whole', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  const whole = await box(page.locator('.clip').first());
  const wholeWav = await wavSlice(page, 0, 1);
  await tapPart(page, 0, 0.5); await page.locator('.cutbtn').click();
  await expect(page.locator('.clip')).toHaveCount(2);
  await page.locator('#glueBtn').click();                                      // the left piece is still selected
  await tapPart(page, 1, 0.5);                                                 // tap the right piece
  await expect(page.locator('.clip')).toHaveCount(1);
  near((await box(page.locator('.clip').first())).width, whole.width, 3);
  near((await wavSlice(page, 0, 1)).total, wholeWav.total, 400);
});

test('glue merges two separate parts side by side into one, and it survives closing the page', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  const one = await box(page.locator('.clip').first());
  await page.locator('#dupBtn').click();                                       // a second part right after the first
  await expect(page.locator('.clip')).toHaveCount(2);
  await tapPart(page, 0, 0.5);                                                 // select the first
  await page.locator('#glueBtn').click();
  await tapPart(page, 1, 0.5);                                                 // glue it to the second
  await expect(page.locator('.clip')).toHaveCount(1);
  const merged = await box(page.locator('.clip').first());
  expect(merged.width).toBeGreaterThanOrEqual(one.width * 2 - 3);              // both parts, in place (a small gap may stay silent)
  expect(merged.width).toBeLessThanOrEqual(one.width * 2 + 40);
  await expect(page.locator('#saveState')).toHaveText('✓ Saved on this device');
  await page.reload();
  await page.locator('#continueBtn').click();
  await expect(page.locator('.clip')).toHaveCount(1);
  near((await box(page.locator('.clip').first())).width, merged.width, 3);     // the joined sound came back too
  expect((await wavSlice(page, 0, 1)).loud).toBeGreaterThan(100);
});

test('glue works up and down too: two parts in different rows merge into one layered part', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);                                                      // row 1
  await page.locator('#homeBtn').click();
  await recordPart2(page);                                                     // a second take over it, lands in row 2
  await expect(page.locator('.clip')).toHaveCount(2);
  const lanes = await page.locator('.clip').evaluateAll(els => els.map(e => /** @type {HTMLElement} */ (e.parentElement).dataset.lane));
  expect(new Set(lanes).size).toBe(2);
  await page.locator('#glueBtn').click();                                      // the new take is selected
  await tapPart(page, 0, 0.5);                                                 // tap the part in the other row
  await expect(page.locator('.clip')).toHaveCount(1);
  await expect(page.locator('#status')).toContainText('Glued');
  expect((await wavSlice(page, 0, 1)).loud).toBeGreaterThan(100);
});
async function recordPart2(page) {
  await page.locator('#recBtn').click();
  await expect(page.locator('#status')).toContainText('Recording');
  await page.waitForTimeout(2400 + 2000);
  await page.locator('#recBtn').click();
  await expect(page.locator('.clip')).toHaveCount(2);
}

test('Glue needs a second part, and says so', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  await page.locator('#glueBtn').click();
  await expect(page.locator('#status')).toContainText('second part');
  await expect(page.locator('.clip')).toHaveCount(1);
  await expect(page.locator('#glueBtn')).toHaveText('🔗 Glue');
});

test('glue can be cancelled three ways, and other buttons wait while it is waiting', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  await page.locator('#dupBtn').click();
  await expect(page.locator('.clip')).toHaveCount(2);

  await page.locator('#glueBtn').click();                                      // 1. press Glue again
  await expect(page.locator('#glueBtn')).toHaveText('✖ Cancel glue');
  await expect(page.locator('#delBtn')).toBeDisabled();                        // nothing else can be done meanwhile
  await expect(page.locator('.cutbtn')).toHaveCount(0);
  await page.locator('#glueBtn').click();
  await expect(page.locator('#glueBtn')).toHaveText('🔗 Glue');
  await expect(page.locator('#status')).toContainText('cancelled');
  await expect(page.locator('#delBtn')).toBeEnabled();

  await page.locator('#glueBtn').click();                                      // 2. Escape
  await page.keyboard.press('Escape');
  await expect(page.locator('#glueBtn')).toHaveText('🔗 Glue');

  await page.locator('#glueBtn').click();                                      // 3. tap empty space
  await page.locator('#timeline').click({ position: { x: 900, y: 250 } });
  await expect(page.locator('#glueBtn')).toHaveText('🔗 Glue');
  await expect(page.locator('.clip')).toHaveCount(2);                          // nothing was merged
});

test('cut and glue are switched off while the song plays', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  await tapPart(page, 0, 0.5);
  await expect(page.locator('.cutbtn')).toBeVisible();
  await page.locator('#playBtn').click();
  await expect(page.locator('#cutBtn')).toBeDisabled();
  await expect(page.locator('#glueBtn')).toBeDisabled();
  await page.locator('#playBtn').click();
  await expect(page.locator('#cutBtn')).toBeEnabled();
});
