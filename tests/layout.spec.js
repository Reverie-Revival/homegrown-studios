// @ts-check
const { test, expect } = require('@playwright/test');

// Screens the app should fit on without scrolling up and down: [name, width, height].
const SCREENS = [
  ['MacBook Air', 1440, 780], ['small laptop', 1280, 650], ['big monitor', 1920, 1000],
  ['iPad landscape (Safari)', 1180, 700], ['iPad landscape (Home Screen)', 1180, 820],
  ['iPad portrait', 820, 1100], ['iPad mini landscape', 1024, 650],
];

for (const [name, width, height] of SCREENS) {
  test(`fits on one screen without scrolling: ${name} ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/index.html');
    const overflow = () => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
    const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(await overflow()).toBeLessThanOrEqual(1);                     // empty song
    expect(await sideways()).toBeLessThanOrEqual(1);

    await page.locator('#recBtn').click();                                // a song with a selected part
    await page.waitForTimeout(2400 + 1000);
    await page.locator('#recBtn').click();
    await expect(page.locator('.clip')).toHaveCount(1);
    expect(await overflow()).toBeLessThanOrEqual(1);
    expect(await sideways()).toBeLessThanOrEqual(1);

    // the timeline itself is still big enough to use
    const tl = await page.locator('#timeline').boundingBox();
    expect(tl && tl.height).toBeGreaterThan(190);
    expect(tl && tl.width).toBeGreaterThan(width - 60);                   // uses the full width
    // all the main controls are on screen
    for (const id of ['#playBtn', '#recBtn', '#scrollBar', '#selName', '#selVol', '#exportBtn', '#newSongBtn']) {
      const b = await page.locator(id).boundingBox();
      expect(b && b.y + b.height).toBeLessThanOrEqual(height + 1);
    }
  });
}

test('opening More settings still fits on an iPad landscape screen', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 700 });
  await page.goto('/index.html');
  await page.locator('#moreBtn').click();
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(1);
});
