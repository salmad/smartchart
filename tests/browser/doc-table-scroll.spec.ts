/* A long, wide doc table keeps the doc's type size and scrolls inside its figure frame, its header row and label column
   staying put; a short one does not scroll. Columns are sized from their contents: none is narrower than what it holds. */
import { test, expect, type Page } from '@playwright/test'

const table = (rows: number, cols: number) => ({
  caption: 'Forty markets on thirteen measures',
  table: {
    columns: Array.from({ length: cols }, (_, j) => ({ label: j ? `Measure ${j}` : 'Market' })),
    rows: Array.from({ length: rows }, (_, i) => ({ cells: Array.from({ length: cols }, (_, j) => (j ? `${(i + 1) * j}` : `Market ${i + 1}`)) })),
  },
})
const fence = (id: string, body: unknown) => ['```occam:table {#' + id + '}', JSON.stringify(body), '```']
/* The shape that jammed: a label with a note, marks with notes, a Yes/No column and a column of words, in groups. */
const mark = (v: string, note: string) => ({ value: v, note })
const coverage = { caption: 'Coverage', table: { columns: ['Component', 'Sumsub', 'Paynetics', 'In-house', 'Other'].map((label) => ({ label })), rows: [
  { cells: ['Auth, settlement'], style: 'group' },
  { cells: [mark('Tokenisation / Apple Pay and Google Pay', 'incl. scheme/network tokens'), '○', mark('●', 'Apple Pay; Google Pay split'), 'No', 'Monavate: Apple and Google Pay'] },
  { cells: ['Real-time authorisation decisioning', '○', mark('◑', 'Thredd; credit decision in-house'), 'Yes', 'Monavate ●; credit FB (judgment)'] },
  { cells: ['Data and security'], style: 'group' },
  { cells: [mark('Pre-auth and incremental auth', 'Facilities may hold (judgment)'), '○', mark('◑', 'Acquiring docs; issuing unconf.'), 'No', 'Monavate unconfirmed'] },
  { cells: ['Multi-currency / FX on the card', mark('◑', 'KYC/KYB SDK, not journey'), mark('●', 'Multi-currency; ATM/POS FX'), 'Undefined', 'Monavate: GBP EUR USD CHF CAD'] },
] } }
const DOC = ['---', 'title: Tables', '---', '', '## Markets {#markets}', '', 'Intro.', '', ...fence('big', table(40, 14)), '', ...fence('small', table(3, 3)), '', ...fence('cov', coverage), ''].join('\n')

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
  test(`at ${width}px a 40 × 14 table scrolls both ways in its frame at the doc's size; a 3 × 3 one does not`, async ({ page }) => {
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

for (const width of [1440, 390]) {
  test(`at ${width}px the header row and the label column stay on the frame's edges while it scrolls`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await open(page)
    const f = frame(page, 'big')
    await f.evaluate((el) => { el.scrollTop = 300; el.scrollLeft = 200 })
    const r = await f.evaluate((el) => {
      const fb = el.getBoundingClientRect(), th = el.querySelector('thead th:last-child')!.getBoundingClientRect()
      const label = el.querySelectorAll('tbody tr')[20].querySelector('td')!.getBoundingClientRect(), corner = el.querySelector('thead th')!.getBoundingClientRect()
      return { head: th.top - fb.top, label: label.left - fb.left, cornerTop: corner.top - fb.top, cornerLeft: corner.left - fb.left }
    })
    // The caption scrolls away above the table; the header then sits on the frame's top.
    expect(Math.abs(r.head)).toBeLessThanOrEqual(1)
    expect(Math.abs(r.label)).toBeLessThanOrEqual(1)
    expect(Math.abs(r.cornerTop)).toBeLessThanOrEqual(1)
    expect(Math.abs(r.cornerLeft)).toBeLessThanOrEqual(1)
  })

  test(`at ${width}px no column is narrower than what it holds, and a Yes/No column takes no more than it needs`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await open(page)
    const r = await frame(page, 'cov').evaluate((el) => {
      const cells = [...el.querySelectorAll<HTMLElement>('th, tbody tr:not(.group) td')]
      // A cell's contents never reach past its column into the next one.
      const spill = cells.filter((c) => c.scrollWidth > c.clientWidth + 1).map((c) => c.textContent)
      const head = [...el.querySelectorAll<HTMLElement>('thead th')].map((th) => th.getBoundingClientRect().width)
      // Every mark in a row sits at one height, a bare one and one leading its note alike.
      const uneven = [...el.querySelectorAll('tbody tr:not(.group)')].map((tr) => [...tr.querySelectorAll('.mk-ball')].map((b) => Math.round(b.getBoundingClientRect().top))).filter((t) => t.length > 1 && Math.max(...t) - Math.min(...t) > 1)
      return { spill, head, uneven }
    })
    expect(r.spill).toEqual([])
    expect(r.uneven).toEqual([])
    const [, label, sumsub, paynetics, inHouse, other] = r.head
    // In-house (Yes/No/Undefined) is the narrowest data column with words; the columns of words get the room.
    expect(inHouse).toBeLessThan(paynetics)
    expect(inHouse).toBeLessThan(other)
    expect(sumsub).toBeGreaterThan(0)
    // The label column folds rather than taking the table.
    expect(label).toBeLessThan(r.head.reduce((a, b) => a + b, 0) * 0.34)
  })
}
