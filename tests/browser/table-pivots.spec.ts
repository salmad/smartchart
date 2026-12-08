/* Pivots: ＋ Pivot makes a named view of the table, saved with it for everyone; its editor sits in the view bar; it shows
   as a table, a chart or a number; a pivot whose column is gone says what is missing; deleting the pivot falls back to
   the table. (tasks.md T038; US3) */
import { test, expect, type Page } from '@playwright/test'
import { openFreshTable, ROADMAPS_KEY, seedInvestors, signInRoadmapTests } from './roadmap-helpers'

signInRoadmapTests()
test.use({ viewport: { width: 1440, height: 900 } })

const views = (page: Page) => page.getByRole('navigation', { name: 'Table views' })
const bar = (page: Page) => page.getByRole('toolbar', { name: 'Pivot toolbar' })
const tableId = (page: Page) => /\/r\/(rm_[\w-]+)/.exec(page.url())?.[1] ?? ''
const figureRows = (page: Page) => page.getByRole('region', { name: 'Pivot' }).locator('tbody tr')

async function makePipeline(page: Page) {
  await openFreshTable(page, 'Investor CRM')
  await seedInvestors(page)
  await page.reload()
  await views(page).getByRole('button', { name: 'New pivot' }).click()
  const editor = page.getByRole('dialog', { name: 'Pivot settings' })
  await expect(editor).toBeVisible()
  await editor.getByLabel('Name').fill('Pipeline by stage')
  await editor.getByLabel('Name').press('Enter')
  await expect(editor.getByRole('combobox', { name: 'Rows' })).toHaveText('Stage')
  await editor.getByRole('combobox', { name: 'Value' }).click()
  await page.getByRole('option', { name: 'Sum of Cheque' }).click()
  await expect(editor.getByText('Every row that passes the filters counts once, sub-rows too.')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(editor).toHaveCount(0)

  await bar(page).getByRole('button', { name: 'Filter' }).click()
  await page.getByRole('dialog', { name: 'Add a filter' }).getByText('Stage', { exact: true }).click()
  await page.getByRole('option', { name: 'Passed' }).click()
  await page.keyboard.press('Escape')
  await bar(page).getByRole('button', { name: 'Change to is not' }).click()
  await expect(bar(page).getByText('is not')).toBeVisible()
}

test('＋ Pivot makes "Pipeline by stage": sum of Cheque by Stage, Passed left out, seen by a second member', async ({ page }) => {
  await makePipeline(page)
  await expect(views(page).getByRole('button', { name: 'Pipeline by stage' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('region', { name: 'Pivot' }).locator('[data-kind="chart"]')).toBeVisible()

  await bar(page).getByRole('group', { name: 'Show as' }).getByRole('button', { name: 'Table' }).click()
  await expect.poll(async () => (await figureRows(page).allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim())).toEqual([
    'Intro £0.8m', 'Pitched £1.8m', 'DD £2m', 'Term sheet £2m', 'Committed £1.3m', 'No stage £1.1m', 'Total £8.8m',
  ])

  await bar(page).getByRole('group', { name: 'Show as' }).getByRole('button', { name: 'Number' }).click()
  await expect(page.getByRole('region', { name: 'Pivot' })).toContainText('£8.8m')
  await bar(page).getByRole('group', { name: 'Show as' }).getByRole('button', { name: 'Chart' }).click()
  await expect(page.getByRole('region', { name: 'Pivot' }).locator('[data-kind="chart"]')).toBeVisible()

  // Another member: no view settings of their own; the pivot is in the switcher and opens.
  await page.evaluate((id) => localStorage.removeItem(`roadmap-view:${id}`), tableId(page))
  await page.goto(page.url().split('?')[0])
  await expect(views(page).getByRole('button', { name: 'Table', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await views(page).getByRole('button', { name: 'Pipeline by stage' }).click()
  await expect(page.getByRole('region', { name: 'Pivot' }).locator('[data-kind="chart"]')).toBeVisible()
})

test('a pivot whose value column is deleted names what is missing; deleting the pivot falls back to the table', async ({ page }) => {
  await makePipeline(page)
  await page.evaluate(({ id, key }) => {
    const all = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, { fields: { id: string }[]; layout: { columns: { id: string }[] } }>
    all[id].fields = all[id].fields.filter((f) => f.id !== 'fld_cheque')
    all[id].layout.columns = all[id].layout.columns.filter((c) => c.id !== 'fld_cheque')
    localStorage.setItem(key, JSON.stringify(all))
  }, { id: tableId(page), key: ROADMAPS_KEY })
  await page.reload()
  await expect(page.getByRole('region', { name: 'Pivot' })).toContainText('Pipeline by stage uses a value column that was deleted. Choose another value.')

  await bar(page).getByRole('button', { name: 'Edit pivot' }).click()
  await page.getByRole('dialog', { name: 'Pivot settings' }).getByRole('button', { name: 'Delete pivot' }).click()
  await expect(views(page).getByRole('button', { name: 'Pipeline by stage' })).toHaveCount(0)
  await expect(views(page).getByRole('button', { name: 'Table', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('columnheader', { name: 'Name', exact: true })).toBeVisible()
})
