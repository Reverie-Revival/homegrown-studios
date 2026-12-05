// @ts-check
const { test, expect } = require('@playwright/test');

test('the "Move along the song" bar scrolls the timeline both ways', async ({ page }) => {
  await page.goto('/index.html');
  await page.locator('#moreBtn').click();
  const bar = page.locator('#scrollBar');
  const left = () => page.locator('#timeline').evaluate(el => el.scrollLeft);
  await page.locator('#zoomIn').click(); await page.locator('#zoomIn').click(); await page.locator('#zoomIn').click();
  await expect(bar).toBeEnabled();                      // timeline is now wider than the screen
  const max = Number(await bar.getAttribute('max'));
  expect(max).toBeGreaterThan(500);

  await bar.fill(String(Math.floor(max / 2)));          // drag the bar to the middle
  expect(Math.abs((await left()) - Math.floor(max / 2))).toBeLessThan(2);

  await page.locator('#timeline').evaluate(el => { el.scrollLeft = 0; });   // scroll the timeline itself
  await expect(bar).toHaveValue('0');                    // the bar follows
});

test('the bar is greyed out when the whole song already fits', async ({ page }) => {
  await page.goto('/index.html');
  await page.locator('#moreBtn').click();
  await page.locator('#zoomOut').click(); await page.locator('#zoomOut').click(); await page.locator('#zoomOut').click();
  await page.locator('#zoomOut').click(); await page.locator('#zoomOut').click();
  await expect(page.locator('#scrollBar')).toBeDisabled();
});

test('the bar grows while recording past the end of the screen', async ({ page }) => {
  await page.goto('/index.html');
  await page.locator('#moreBtn').click();
  for (let i = 0; i < 3; i++) await page.locator('#zoomIn').click();   // ~200 px per second
  await page.locator('#countBtn').click();                              // count-in off, to keep it short
  await page.locator('#recBtn').click();
  await page.waitForTimeout(6500);
  await page.locator('#recBtn').click();
  await expect(page.locator('.clip')).toHaveCount(1);
  expect(Number(await page.locator('#scrollBar').getAttribute('max'))).toBeGreaterThan(1000);
});

test('rarely-used settings are hidden until "More settings" is pressed', async ({ page }) => {
  await page.goto('/index.html');
  for (const id of ['#clickBtn', '#countBtn', '#snapBtn', '#zoomIn', '#zoomOut', '#lat', '#meter'])
    await expect(page.locator(id)).toBeHidden();
  for (const id of ['#playBtn', '#recBtn', '#homeBtn', '#bpmUp', '#bpmDown', '#moreBtn'])
    await expect(page.locator(id)).toBeVisible();
  await page.locator('#moreBtn').click();
  for (const id of ['#clickBtn', '#countBtn', '#snapBtn', '#zoomIn', '#zoomOut', '#lat', '#meter'])
    await expect(page.locator(id)).toBeVisible();
  await expect(page.locator('#moreBtn')).toHaveText('⚙ Hide settings');
  await page.locator('#moreBtn').click();
  await expect(page.locator('#zoomIn')).toBeHidden();
});
