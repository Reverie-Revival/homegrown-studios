// @ts-check
const { test, expect } = require('@playwright/test');

/** Record one short part (4 beats of count-in, then ~1 s). */
async function recordPart(page) {
  await page.locator('#recBtn').click();
  await expect(page.locator('#status')).toContainText('Recording');
  await page.waitForTimeout(2400 + 1000);
  await page.locator('#recBtn').click();
  await expect(page.locator('.clip')).toHaveCount(1);
}

test('Delete "Sure?" only counts for the part it was pressed on', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  await page.locator('#dupBtn').click();
  const clips = page.locator('.clip');
  await expect(clips).toHaveCount(2);

  await clips.nth(0).click();             // select part A (the original)
  await page.locator('#delBtn').click();  // arms "Sure?" for A
  await expect(page.locator('#delBtn')).toHaveText('Sure?');
  await clips.nth(1).click();             // switch to part B quickly
  expect(await page.locator('#delBtn').textContent()).toBe('🗑 Delete');   // checked at once, not retried: the old bug only lasts 2.5 s
  await page.locator('#delBtn').click();  // first press on B only asks
  await expect(clips).toHaveCount(2);
  await expect(page.locator('#delBtn')).toHaveText('Sure?');
  await page.locator('#delBtn').click();  // second press deletes B
  await expect(clips).toHaveCount(1);
});

test('Space after clicking Play stops it and does not restart it', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  await page.locator('#playBtn').click();
  await expect(page.locator('#playBtn')).toHaveText('■ Stop');
  await page.keyboard.press('Space');
  await page.waitForTimeout(500);
  await expect(page.locator('#playBtn')).toHaveText('▶ Play');
});

test('a touch swipe on the timeline does not move the playhead, a tap does', async ({ page }) => {
  await page.goto('/index.html');
  const touch = (type, x) => page.locator('#timeline').evaluate((el, a) => {
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new PointerEvent(a.type, { pointerType: 'touch', pointerId: 7, bubbles: true, clientX: r.left + a.x, clientY: r.top + 60 }));
  }, { type, x });
  const clockBefore = await page.locator('#clock').textContent();
  await touch('pointerdown', 600); await touch('pointerup', 450);     // swipe
  expect(await page.locator('#clock').textContent()).toBe(clockBefore);
  await touch('pointerdown', 600); await touch('pointerup', 602);     // tap
  expect(await page.locator('#clock').textContent()).not.toBe(clockBefore);
});

test('a cancelled drag leaves the part where it is and lets go of it', async ({ page }) => {
  await page.goto('/index.html');
  await recordPart(page);
  const clip = page.locator('.clip').first();
  const box = await clip.boundingBox();
  if (!box) throw new Error('no box');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2, { steps: 4 });
  await clip.dispatchEvent('pointercancel');
  await expect(page.locator('.clip.dragging')).toHaveCount(0);
});
