/* SC-007: a slide made from a table is indistinguishable from the same data typed by hand. On the review page's linked
   set every linked slide is drawn, validated and rule-checked beside its hand-made twin, in both styles and palettes. */
import { test, expect } from '@playwright/test'

test.use({ viewport: { width: 1920, height: 1080 } })

for (const theme of ['ink', 'paper']) test(`every linked slide is the same as its hand-made twin and fits: ${theme}`, async ({ page }) => {
  await page.goto(`/src/dev/review.html?linked=1&theme=${theme}`)
  await page.waitForFunction(() => window.__fit, null, { timeout: 60_000 })
  const bad = await page.locator('.issues div:not(.ok):not(.w)').allTextContents()
  expect(bad).toEqual([])
  // A chart, a table and a number, each in consulting and pitch.
  await expect(page.locator('.issues .ok')).toHaveCount(6)
  expect(await page.evaluate(() => window.__fit?.issues)).toBe(0)
})
