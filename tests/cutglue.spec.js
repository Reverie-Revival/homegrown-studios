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

async function wavTotal(page) {
  const dl = page.waitForEvent('download');
  await page.locator('#exportBtn').click();
  return fs.readFileSync(await (await dl).path()).length;
}

test('cut a bad bit out, delete it, glue the rest back together', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  const whole = await box(page.locator('.clip').first());
  const wholeWav = await wavTotal(page);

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
  await page.locator('#glueBtn').click();                                      // one press: it joins the part beside it
  await expect(page.locator('.clip')).toHaveCount(1);
  await expect(page.locator('#status')).toContainText('Glued');
  near((await box(page.locator('.clip').first())).width, whole.width * 2 / 3, 6);   // the bad third is gone and the hole is closed
  expect(await wavTotal(page)).toBeLessThan(wholeWav - 100000);
});

test('cut then glue straight away gives back the original, whole', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  const whole = await box(page.locator('.clip').first());
  const wholeWav = await wavTotal(page);
  await tapPart(page, 0, 0.5); await page.locator('.cutbtn').click();
  await expect(page.locator('.clip')).toHaveCount(2);
  await page.locator('#glueBtn').click();                                      // the left piece is still selected
  await expect(page.locator('.clip')).toHaveCount(1);
  near((await box(page.locator('.clip').first())).width, whole.width, 3);
  near(await wavTotal(page), wholeWav, 400);
});

test('glue merges two parts side by side into one, and it survives closing the page', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  const one = await box(page.locator('.clip').first());
  await page.locator('#dupBtn').click();                                       // a second part right after the first
  await expect(page.locator('.clip')).toHaveCount(2);
  await tapPart(page, 0, 0.5);                                                 // select the first
  await page.locator('#glueBtn').click();
  await expect(page.locator('.clip')).toHaveCount(1);
  near((await box(page.locator('.clip').first())).width, one.width * 2, 4);
  await expect(page.locator('#saveState')).toHaveText('✓ Saved on this device');
  await page.reload();
  await page.locator('#continueBtn').click();
  await expect(page.locator('.clip')).toHaveCount(1);
  near((await box(page.locator('.clip').first())).width, one.width * 2, 4);    // the joined sound came back too
  expect(await wavTotal(page)).toBeGreaterThan(100000);
});

test('glue joins the part on the right, or the left when there is nothing on the right', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  await page.locator('#dupBtn').click();                                       // B after A
  await page.locator('#dupBtn').click();                                       // C after B
  await expect(page.locator('.clip')).toHaveCount(3);
  await tapPart(page, 1, 0.5);                                                 // select B (parts on both sides)
  await page.locator('#glueBtn').click();
  await expect(page.locator('#status')).toContainText('on its right');
  await expect(page.locator('.clip')).toHaveCount(2);
  await tapPart(page, 1, 0.5);                                                 // select the right-hand part: only a left neighbour now
  await page.locator('#glueBtn').click();
  await expect(page.locator('#status')).toContainText('on its left');
  await expect(page.locator('.clip')).toHaveCount(1);
});

test('the 🔗 on the part shows which side it will glue to', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  await page.locator('#dupBtn').click();                                       // the copy is selected, with a left neighbour
  await expect(page.locator('.gluebtn')).toContainText('◀');
  await page.locator('.gluebtn').click();
  await expect(page.locator('.clip')).toHaveCount(1);
});

test('glue only joins parts in the same row, and says so', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);                                                      // row 1
  await page.locator('#homeBtn').click();
  await page.locator('#recBtn').click();                                       // a second take lands in row 2
  await expect(page.locator('#status')).toContainText('Recording');
  await page.waitForTimeout(2400 + 1500);
  await page.locator('#recBtn').click();
  await expect(page.locator('.clip')).toHaveCount(2);
  await page.locator('#glueBtn').click();
  await expect(page.locator('#status')).toContainText('same row');
  await expect(page.locator('.clip')).toHaveCount(2);
  await expect(page.locator('.gluebtn')).toHaveCount(0);
});

test('glue with nothing beside it explains what to do and changes nothing', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  await page.locator('#glueBtn').click();
  await expect(page.locator('#status')).toContainText('To glue');
  await expect(page.locator('.clip')).toHaveCount(1);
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
