import { test, expect } from '@playwright/test';
import { drag } from '../demo-recorder';

// Run from runner/ (Playwright installed, e.g. node_modules linked to ~/.demo-recorder's):
//   DEMO_TEST_DIR=$PWD/check DEMO_NO_VIDEO=1 npx playwright test --config playwright.config.ts drag

const slider = `<body style="margin:40px">
  <input id=s type=range min=0 max=100 value=0 style="display:block;width:400px;margin:0">
  <input id=v type=range min=0 max=100 value=0 style="writing-mode:vertical-lr;height:300px;margin:60px 0 0">
</body>`;

test('drag moves a slider thumb to a fraction of its rail', async ({ page }) => {
  await page.setContent(slider);
  const s = page.locator('#s');
  // A range input takes the press anywhere on its track, so the input is both the handle and the rail.
  await drag(page, s, s, { x: 0.75 });
  expect(Math.abs(Number(await s.inputValue()) - 75)).toBeLessThanOrEqual(3);
  const v = page.locator('#v');
  await drag(page, v, v, { y: 0.25 });
  expect(Math.abs(Number(await v.inputValue()) - 25)).toBeLessThanOrEqual(3);
});
