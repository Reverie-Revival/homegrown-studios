// @ts-check
const { test, expect } = require('@playwright/test');

/** Tallest filled column of the part's waveform picture, in pixels. */
const waveHeight = (page) => page.locator('.clip.sel canvas').first().evaluate(cv => {
  const c = /** @type {HTMLCanvasElement} */ (cv), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let best = 0;
  for (let x = 0; x < c.width; x++) {
    let n = 0;
    for (let y = 0; y < c.height; y++) if (d[(y * c.width + x) * 4 + 3] > 0) n++;
    best = Math.max(best, n);
  }
  return best;
});

test('the picture on the part gets taller when the volume goes up, shorter when it goes down', async ({ page }) => {
  await page.goto('/index.html');
  await page.locator('#recBtn').click();
  await page.waitForTimeout(2400 + 2000);
  await page.locator('#recBtn').click();
  await expect(page.locator('.clip')).toHaveCount(1);

  await page.locator('#selVol').fill('1');
  await expect(page.locator('#volVal')).toHaveText('100%');
  const normal = await waveHeight(page);
  await page.locator('#selVol').fill('0.3');
  await expect(page.locator('#volVal')).toHaveText('30%');
  const quiet = await waveHeight(page);
  await page.locator('#selVol').fill('1.5');
  await expect(page.locator('#volVal')).toHaveText('150%');
  const loud = await waveHeight(page);
  expect(quiet).toBeLessThan(normal * 0.6);
  expect(loud).toBeGreaterThan(normal * 1.25);
  expect(quiet).toBeLessThan(loud);

  // it keeps the size after other changes redraw the part
  await page.locator('#swatches .sw').nth(2).click();
  expect(Math.abs((await waveHeight(page)) - loud)).toBeLessThan(3);
});
