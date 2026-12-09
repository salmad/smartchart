/* Other ways in a doc (spec 003, US2): a group of other ways in the editor shows a grey k/N chip in the margin and a
   hairline ring; the deck's AlternativesBar floats bottom centre; ↑ ↓ switch in place once the group is selected; Keep
   and Dismiss as on slides; the saved page and file show only the shown way. */
import { test, expect, type Page } from '@playwright/test'

const meta = (id: string, axis: string, label: string) => ({ id, axis, label, why: `why ${label}`, by: 'Occam', trigger: 'asked', at: 1, warnings: [] })
const OPENER = JSON.stringify({ shown: meta('a_1', 'original', 'Paragraph'), others: [
  { meta: meta('a_2', 'form', 'Bullets'), markdown: '- Northbeam: £38k a year\n- Support: weekdays' },
  { meta: meta('a_3', 'form', 'Quote'), markdown: '> Northbeam, £38k a year.' },
] })
const DOC = ['---', 'title: Vendors', '---', '', '## Choice {#choice}', '', 'Before the group.', '',
  '```occam:alternatives {#alt_v}', OPENER, '```', '', 'Northbeam costs £38k a year.', '', '```occam:end {#alt_v}', '```', '', 'After the group.', ''].join('\n')

async function seed(page: Page) {
  await page.addInitScript((t) => {
    localStorage.setItem('smartchart.devAccount', '1'); localStorage.setItem('smartchart.agentNudge.dismissed.dev', '1')
    if (sessionStorage.getItem('seeded')) return
    localStorage.setItem('smartchart.docs.v1', JSON.stringify({ doc_t: { id: 'doc_t', name: 'Vendors', text: t, updated: 1, workspaceId: 'ws_local' } }))
    sessionStorage.setItem('seeded', '1')
  }, DOC)
  await page.goto('/doc/doc_t')
  await expect(page.locator('.doc-title')).toHaveText('Vendors')
}
const saved = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem('smartchart.docs.v1') ?? '{}') as Record<string, { text: string }>).doc_t.text)
const edit = async (page: Page) => { await page.getByRole('button', { name: 'Edit', exact: true }).click(); await expect(page.locator('.doc-editing')).toBeVisible() }
const bar = (page: Page) => page.getByRole('group', { name: 'Other ways for this block' })
const chip = (page: Page) => page.locator('.doc-editing .doc-alts-chip')
const mod = process.platform === 'darwin' ? 'Meta' : 'Control'

test.use({ viewport: { width: 1440, height: 900 } })

test('the read page shows only the shown way, with no marker', async ({ page }) => {
  await seed(page)
  await expect(page.locator('.doc .sec-body')).toContainText('Northbeam costs £38k a year.')
  await expect(page.locator('.doc .sec-body')).not.toContainText('Support: weekdays')
  await expect(page.locator('.doc .sec-body')).not.toContainText('occam:')
})

test('in the editor: a grey k/N chip in the margin, a hairline ring, and the bar while the cursor is inside', async ({ page }) => {
  await seed(page)
  await edit(page)
  await expect(chip(page)).toHaveText('1/3')
  const group = page.locator('.doc-editing .doc-alts')
  expect(await group.evaluate((el) => getComputedStyle(el).outlineWidth)).toBe('1px')
  // The chip sits past the text's right edge, in the margin.
  const [g, c] = await Promise.all([group.boundingBox(), chip(page).boundingBox()])
  expect(c && g && c.x).toBeGreaterThan((g?.x ?? 0) + (g?.width ?? 0))
  await expect(bar(page)).toHaveCount(0)
  await page.getByText('Northbeam costs £38k a year.').click()
  await expect(bar(page)).toBeVisible()
  await expect(bar(page)).toContainText('1 of 3')
  await expect(bar(page)).toContainText('Paragraph')
  // Bottom of the window, centred over the page.
  const b = await bar(page).boundingBox()
  const pane = await page.locator('main').boundingBox()
  expect(Math.abs((b?.x ?? 0) + (b?.width ?? 0) / 2 - ((pane?.x ?? 0) + (pane?.width ?? 0) / 2))).toBeLessThan(4)
  expect(b?.y ?? 0).toBeGreaterThan(800)
  await page.getByText('Before the group.').click()
  await expect(bar(page)).toHaveCount(0)
})

test('↑ ↓ switch in place once the chip selects the group; the page above does not move', async ({ page }) => {
  await seed(page)
  await edit(page)
  const before = page.getByText('Before the group.')
  const y = (await before.boundingBox())?.y
  const scroll = await page.evaluate(() => document.scrollingElement?.scrollTop ?? 0)
  await chip(page).click()
  await expect(bar(page)).toContainText('↑↓ ways')
  await page.keyboard.press('ArrowDown')
  await expect(chip(page)).toHaveText('2/3')
  await expect(page.locator('.doc-editing .doc-alts li')).toHaveText(['Northbeam: £38k a year', 'Support: weekdays'])
  await expect(bar(page)).toContainText('Bullets')
  await page.keyboard.press('ArrowDown')
  await expect(chip(page)).toHaveText('3/3')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await expect(chip(page)).toHaveText('1/3')
  await expect(page.locator('.doc-editing .doc-alts')).toContainText('Northbeam costs £38k a year.')
  expect((await before.boundingBox())?.y).toBe(y)
  expect(await page.evaluate(() => document.scrollingElement?.scrollTop ?? 0)).toBe(scroll)
  // The bar's own arrows do the same.
  await bar(page).getByRole('button', { name: 'Next way' }).click()
  await expect(chip(page)).toHaveText('2/3')
  // One switch is one Undo.
  await page.keyboard.press(`${mod}+z`)
  await expect(chip(page)).toHaveText('1/3')
})

test('Keep leaves the shown way as ordinary blocks; the saved file and page have no group', async ({ page }) => {
  await seed(page)
  await edit(page)
  await chip(page).click()
  await page.keyboard.press('ArrowDown')
  await bar(page).getByRole('button', { name: 'Keep' }).click()
  await expect(chip(page)).toHaveCount(0)
  await expect(bar(page)).toHaveCount(0)
  await page.keyboard.press(`${mod}+s`)
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible()
  const text = await saved(page)
  expect(text).not.toContain('occam:alternatives')
  expect(text).toContain('- Northbeam: £38k a year')
  await expect(page.locator('.doc .sec-body li')).toHaveText(['Northbeam: £38k a year', 'Support: weekdays'])
})

test('Dismiss drops the shown way and shows the next; two leave one, and the group goes', async ({ page }) => {
  await seed(page)
  await edit(page)
  await page.getByText('Northbeam costs £38k a year.').click()
  await bar(page).getByRole('button', { name: 'Dismiss' }).click()
  await expect(chip(page)).toHaveText('1/2')
  await expect(bar(page)).toContainText('Bullets')
  await bar(page).getByRole('button', { name: 'Dismiss' }).click()
  await expect(chip(page)).toHaveCount(0)
  await expect(page.locator('.doc-editing blockquote')).toHaveText('Northbeam, £38k a year.')
  await page.keyboard.press(`${mod}+s`)
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible()
  expect(await saved(page)).not.toContain('occam:')
})

test('typing inside edits the shown way and keeps the others', async ({ page }) => {
  await seed(page)
  await edit(page)
  await page.getByText('Northbeam costs £38k a year.').click()
  await page.keyboard.press('End')
  await page.keyboard.type(' Billed yearly.')
  await page.keyboard.press(`${mod}+s`)
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible()
  const text = await saved(page)
  expect(text).toContain('Northbeam costs £38k a year. Billed yearly.\n\n```occam:end {#alt_v}')
  expect(text).toContain('Support: weekdays')
})
