// @ts-check
const { test, expect } = require('@playwright/test');
const fs = require('fs');

// Record a part, rename + recolor it, drag it, copy it, play the song, save the WAV.
test('record, edit, move, copy, play and save a song', async ({ page }) => {
  const problems = [];
  page.on('console', m => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
  page.on('pageerror', e => problems.push('page error: ' + e.message));

  await page.goto('/index.html');

  // 1. Record a part (count-in is 4 beats at 100 BPM = about 2.4 s), then record for ~1.5 s.
  await page.locator('#recBtn').click();
  await expect(page.locator('#status')).toContainText('Recording');
  await page.waitForTimeout(2400 + 1500);
  await page.locator('#recBtn').click();
  const clips = page.locator('.clip');
  await expect(clips).toHaveCount(1);
  await expect(page.locator('#status')).toContainText('Recorded');

  // 2. Rename it and change its color.
  await page.locator('#selName').fill('Guitar');
  await expect(clips.first().locator('.cname')).toHaveText('Guitar');
  const before = await clips.first().evaluate(el => el.style.background);
  await page.locator('#swatches .sw').nth(3).click();
  const after = await clips.first().evaluate(el => el.style.background);
  expect(after).not.toBe(before);
  await expect(clips.first().locator('.cname')).toHaveText('Guitar'); // survives the color re-draw

  // 3. Drag it to a new spot (right and down one row).
  const laneOf = async () => clips.first().evaluate(el => Number(/** @type {HTMLElement} */ (el.parentElement).dataset.lane));
  const startBox = await clips.first().boundingBox();
  if (!startBox) throw new Error('part has no box');
  const lane0 = await laneOf();
  const cx = startBox.x + startBox.width / 2, cy = startBox.y + startBox.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 120, cy + 40, { steps: 5 });
  await page.mouse.move(cx + 240, cy + 92, { steps: 5 });
  await page.mouse.up();
  const endBox = await clips.first().boundingBox();
  if (!endBox) throw new Error('part has no box after drag');
  expect(endBox.x).toBeGreaterThan(startBox.x + 100);
  expect(await laneOf()).toBe(lane0 + 1);

  // 4. Copy it.
  await page.locator('#dupBtn').click();
  await expect(clips).toHaveCount(2);

  // 5. Play the song, then stop it.
  await page.locator('#playBtn').click();
  await expect(page.locator('#playBtn')).toHaveText('■ Stop');
  await page.waitForTimeout(800);
  await page.locator('#playBtn').click();
  await expect(page.locator('#playBtn')).toHaveText('▶ Play');

  // 6. Save the WAV and check it is a real, non-empty, non-silent file.
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#exportBtn').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('homegrown-song.wav');
  const file = await download.path();
  const bytes = fs.readFileSync(file);
  expect(bytes.length).toBeGreaterThan(44 + 1000);
  expect(bytes.toString('ascii', 0, 4)).toBe('RIFF');
  expect(bytes.toString('ascii', 8, 12)).toBe('WAVE');
  let loud = 0;
  for (let i = 44; i + 1 < bytes.length; i += 2) if (Math.abs(bytes.readInt16LE(i)) > 500) loud++;
  expect(loud).toBeGreaterThan(100);

  expect(problems).toEqual([]);
});
