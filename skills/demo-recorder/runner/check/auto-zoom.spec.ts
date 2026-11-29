import { test, expect, type Page } from '@playwright/test';
import { autoDepth, begin, click, configure, hud, resetCursor, shot } from '../demo-recorder';

// Regression: motion.autoZoom plans its own shots — wide opening, one zoom for nearby clicks, wide on
// a far target / a new caption, no zoom right after going wide, no zoom on a target too big to frame.
// Run from runner/ (Playwright installed, e.g. node_modules linked to ~/.demo-recorder's):
//   DEMO_TEST_DIR=$PWD/check DEMO_NO_VIDEO=1 npx playwright test --config playwright.config.ts

const scale = (page: Page) =>
  page.evaluate(() => {
    const m = getComputedStyle(document.body).transform;
    return m === 'none' ? 1 : Number(m.slice(7).split(',')[0]);
  });
const settled = async (page: Page) => Number((await scale(page)).toFixed(2));

const PAGE = `<body style="margin:0;height:100vh;font:16px sans-serif">
  <button id="a" style="position:absolute;left:200px;top:200px;width:120px;height:40px">A</button>
  <button id="b" style="position:absolute;left:340px;top:200px;width:120px;height:40px">B</button>
  <button id="c" style="position:absolute;left:1400px;top:900px;width:120px;height:40px">C</button>
  <button id="d" style="position:absolute;left:40px;top:300px;width:1500px;height:600px">D (too big)</button>
</body>`;

test('auto-zoom plans shots from the actions', async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1680, height: 1050 });
  await page.setContent(PAGE);
  begin();
  resetCursor();
  configure({ motion: { autoZoom: true, zoom: 1, pace: 1 } });
  const btn = (id: string) => page.locator(`#${id}`);

  await click(page, btn('a'));
  expect(await settled(page), 'opening stays wide').toBe(1);

  await page.waitForTimeout(2600);
  await click(page, btn('a'));
  expect(await settled(page), 'a small target zooms to the deepest depth').toBe(1.8);

  await click(page, btn('b'));
  expect(await settled(page), 'a target still in frame keeps the shot').toBe(1.8);

  await click(page, btn('c'));
  expect(await settled(page), 'a far target goes wide, and does not zoom straight back in').toBe(1);

  await page.waitForTimeout(1600);
  await click(page, btn('c'));
  expect(await settled(page), 'after the wide gap it zooms again').toBe(1.8);

  await hud(page, 'Next beat');
  expect(await settled(page), 'a new caption opens wide').toBe(1);

  await page.waitForTimeout(1600);
  await click(page, btn('d'));
  expect(await settled(page), 'a target too big to frame stays wide').toBe(1);
});

test('auto-zoom keeps stills unzoomed', async ({ page }) => {
  test.setTimeout(30_000);
  process.env.DEMO_SHOTS_DIR ??= test.info().outputPath('shots');
  await page.setViewportSize({ width: 1680, height: 1050 });
  await page.setContent(PAGE);
  begin();
  resetCursor();
  configure({ motion: { autoZoom: true, zoom: 1, pace: 1 } });
  await page.waitForTimeout(2600);
  await click(page, page.locator('#a'));
  expect(await settled(page)).toBe(1.8);
  await shot(page, 'after-a');
  expect(await settled(page), 'a still goes wide first').toBe(1);
});

test('auto depth: deepest that frames the box with a 12% margin', () => {
  configure({ motion: { zoom: 1 } });
  expect(autoDepth(120, 40, 1680, 1050)).toBe(1.8);
  expect(autoDepth(550, 60, 1680, 1050)).toBe(1.5); // a TodoMVC row
  expect(autoDepth(800, 60, 1680, 1050)).toBe(1.25);
  expect(autoDepth(1000, 60, 1680, 1050)).toBe(0);
});
