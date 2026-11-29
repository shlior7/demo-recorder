import { test, expect, type Page } from '@playwright/test';
import { autoDepth, begin, click, configure, hud, resetCursor, shot, slowType } from '../demo-recorder';

// Regression: motion.autoZoom plans its own shots, sparsely — wide opening, only small click targets,
// one zoom for nearby clicks, at most one shot per caption beat, wide on a far target / a new caption,
// 8 s wide between zooms, typing never starts a shot, big targets stay wide.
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
  <input id="f" style="position:absolute;left:800px;top:120px;width:200px;height:30px">
  <button id="d" style="position:absolute;left:40px;top:300px;width:900px;height:500px">D (too big)</button>
</body>`;

test('auto-zoom plans few shots from the clicks', async ({ page }) => {
  test.setTimeout(120_000);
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

  await page.waitForTimeout(8100);
  await click(page, btn('a'));
  expect(await settled(page), 'one shot per caption beat').toBe(1);

  await hud(page, 'Next beat');
  await click(page, btn('c'));
  expect(await settled(page), 'a new beat, long after going wide, zooms').toBe(1.8);

  await hud(page, 'Third beat');
  expect(await settled(page), 'a new caption opens wide').toBe(1);
  await click(page, btn('a'));
  expect(await settled(page), 'no zoom within 8 s of going wide').toBe(1);

  await page.waitForTimeout(8100);
  await hud(page, 'Fourth beat');
  await slowType(page, page.locator('#f'), 'hi');
  expect(await settled(page), 'typing never starts a shot').toBe(1);
  await click(page, btn('d'));
  expect(await settled(page), 'a target too big for 1.5× stays wide').toBe(1);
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

test('auto depth: deepest of 1.8× / 1.5× that frames the box with a 12% margin', () => {
  configure({ motion: { zoom: 1 } });
  expect(autoDepth(120, 40, 1680, 1050)).toBe(1.8);
  expect(autoDepth(550, 60, 1680, 1050)).toBe(1.5); // a TodoMVC row
  expect(autoDepth(800, 60, 1680, 1050)).toBe(0); // would only fit 1.25×
});
