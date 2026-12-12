/* A matrix point label never sits beside a quadrant name: within a label's height the two read as one phrase
   ("Acme The gap", the pitch 2×2 before the fix). Every matrix starter, both styles, at full size. */
import { test, expect } from '@playwright/test'

test.use({ viewport: { width: 1920, height: 1080 } })

for (const style of ['consulting', 'pitch'] as const) {
  test(`${style}: matrix point labels keep a label's height clear of the quadrant names`, async ({ page }) => {
    await page.goto(`/src/dev/review.html?style=${style}`)
    await page.waitForFunction(() => window.__fit)
    const gaps = await page.$$eval('.slide:has(.mx-lbl)', (slides) => slides.map((slide) => {
      const k = slide.getBoundingClientRect().width / 1920
      const box = (e: Element) => { const r = e.getBoundingClientRect(); return { l: r.left / k, t: r.top / k, r: r.right / k, b: r.bottom / k } }
      const gap = (a: ReturnType<typeof box>, b: ReturnType<typeof box>) => Math.max(b.l - a.r, a.l - b.r, b.t - a.b, a.t - b.b)
      const lbl = parseFloat(getComputedStyle(slide.querySelector('.chart') ?? slide).getPropertyValue('--lbl')) || 26
      const labels = [...slide.querySelectorAll('.mx-lbl')].map(box), names = [...slide.querySelectorAll('.mx-q')].map(box)
      return { min: Math.min(...labels.flatMap((a) => names.map((n) => gap(a, n)))), lbl }
    }))
    expect(gaps.length).toBeGreaterThan(0)
    for (const g of gaps) expect(g.min).toBeGreaterThanOrEqual(g.lbl * .8)
  })
}
