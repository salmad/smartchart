/* A long, wide doc table keeps the doc's type size and scrolls inside its figure frame; a short one does not scroll. */
import { test, expect, type Page } from '@playwright/test'

const table = (rows: number, cols: number) => ({
  caption: 'Forty markets on nine measures',
  table: {
    columns: Array.from({ length: cols }, (_, j) => ({ label: j ? `Measure ${j}` : 'Market' })),
    rows: Array.from({ length: rows }, (_, i) => ({ cells: Array.from({ length: cols }, (_, j) => (j ? `${(i + 1) * j}` : `Market ${i + 1}`)) })),
  },
})
const fence = (id: string, body: unknown) => ['```occam:table {#' + id + '}', JSON.stringify(body), '```']
const DOC = ['---', 'title: Tables', '---', '', '## Markets {#markets}', '', 'Intro.', '', ...fence('big', table(40, 9)), '', ...fence('small', table(3, 3)), ''].join('\n')

async function open(page: Page) {
  await page.addInitScript((t) => {
    localStorage.setItem('smartchart.devAccount', '1'); localStorage.setItem('smartchart.agentNudge.dismissed.dev', '1')
    localStorage.setItem('smartchart.docs.v1', JSON.stringify({ doc_t: { id: 'doc_t', name: 'Tables', text: t, updated: 1, workspaceId: 'ws_local' } }))
  }, DOC)
  await page.goto('/doc/doc_t')
  await expect(page.locator('.doc-title')).toHaveText('Tables')
}
const frame = (page: Page, id: string) => page.locator(`.doc-fig[data-block="${id}"] > .fig-frame`)
const extent = (page: Page, id: string) => frame(page, id).evaluate((f) => ({ sh: f.scrollHeight, ch: f.clientHeight, sw: f.scrollWidth, cw: f.clientWidth }))

for (const width of [1440, 390]) {
  test(`at ${width}px a 40 × 9 table scrolls both ways in its frame at the doc's size; a 3 × 3 one does not`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await open(page)
    await expect(frame(page, 'big')).toHaveClass(/scrolls/)
    const big = await extent(page, 'big')
    expect(big.sh).toBeGreaterThan(big.ch)
    expect(big.sw).toBeGreaterThan(big.cw)
    expect(big.ch).toBeLessThanOrEqual(560)
    // The doc's scale: a body cell's 30px design type draws at 15px, never shrunk to fit.
    const cell = await frame(page, 'big').locator('td').nth(1).evaluate((td) => td.getBoundingClientRect().height)
    expect(cell).toBeGreaterThan(15)
    await expect(frame(page, 'small')).not.toHaveClass(/scrolls/)
    const small = await extent(page, 'small')
    expect(small.sw).toBeLessThanOrEqual(small.cw + 1)
  })
}

test('the fades show only where more is hidden', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page)
  const f = frame(page, 'big')
  await expect(f).toHaveAttribute('data-more', 'bottom right')
  await f.evaluate((el) => { el.scrollTop = el.scrollHeight; el.scrollLeft = el.scrollWidth })
  await expect(f).toHaveAttribute('data-more', 'top left')
})

test('in print a wide, long table is scaled to the page and shown whole', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page)
  await page.emulateMedia({ media: 'print' })
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')))
  const f = frame(page, 'big')
  const r = await f.evaluate((el) => ({ h: el.clientHeight, sh: el.scrollHeight, w: el.clientWidth, sw: el.scrollWidth }))
  expect(r.sh).toBeLessThanOrEqual(r.h + 1)
  expect(r.sw).toBeLessThanOrEqual(r.w + 1)
  expect(r.h).toBeGreaterThan(560)
})
