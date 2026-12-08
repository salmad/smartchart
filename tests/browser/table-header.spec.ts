/* The table's header is where columns are made and changed: ＋, each column's menu, drag to reorder, drag an edge to
   resize. There is no settings dialog. (tasks.md T017; SC-002, SC-009) */
import { test, expect, type Page } from '@playwright/test'
import { openFreshTable, ROADMAPS_KEY, seedInvestors, signInRoadmapTests } from './roadmap-helpers'

signInRoadmapTests()
test.use({ viewport: { width: 1440, height: 900 } })

const header = (page: Page, name: string) => page.getByRole('columnheader', { name, exact: true })
const headButton = (page: Page, name: string) => header(page, name).getByRole('button', { name, exact: true })
const cheque = (page: Page, row: string) => page.getByRole('row', { name: new RegExp(row) }).getByRole('textbox', { name: 'Cheque' })
const tableId = (page: Page) => /\/r\/(rm_[\w-]+)/.exec(page.url())?.[1] ?? ''
const storedColumns = (page: Page) =>
  page.evaluate(({ id, key }) => {
    const all = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, { layout?: { columns: { id: string; width?: number }[] } }>
    return all[id]?.layout?.columns ?? []
  }, { id: tableId(page), key: ROADMAPS_KEY })

async function openCrm(page: Page) {
  await openFreshTable(page, 'Investor CRM')
  await seedInvestors(page)
  await page.reload()
  await expect(page.getByText('Northwind Ventures')).toBeVisible()
}

test('＋ → type → name adds a column, named in place, in three actions', async ({ page }) => {
  await openFreshTable(page, 'Blank')
  await expect(header(page, 'Name')).toBeVisible()
  await page.getByRole('button', { name: 'Add a column' }).click() // 1
  await page.getByRole('menuitem', { name: 'Number' }).click() // 2
  const name = page.getByLabel('Name of Number')
  await expect(name).toBeFocused()
  await name.fill('Cheque')
  await page.keyboard.press('Enter') // 3
  await expect(header(page, 'Cheque')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Roadmap settings' })).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('a header menu works from the keyboard and gives focus back', async ({ page }) => {
  await openCrm(page)
  const stage = headButton(page, 'Stage')
  await stage.focus()
  await page.keyboard.press('Enter')
  const menu = page.getByRole('menu', { name: 'Stage' })
  await expect(menu).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await expect(menu.getByRole('menuitem').nth(1)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await expect(stage).toBeFocused()
})

test('rename, change type (refused with the count), format, options', async ({ page }) => {
  await openCrm(page)

  await headButton(page, 'Website').click()
  await page.getByRole('menuitem', { name: 'Rename' }).click()
  await page.getByLabel('Name of Website').fill('Site')
  await page.keyboard.press('Enter')
  await expect(header(page, 'Site')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Open northwindventures.example.com' })).toHaveAttribute('target', '_blank')

  await headButton(page, 'Cheque').click()
  await page.getByRole('menuitem', { name: 'Type' }).hover()
  await page.getByRole('menuitem', { name: 'Date' }).click()
  await expect(page.getByText("12 values in Cheque can't become dates. Clear them first, or keep the type.")).toBeVisible()
  await expect(header(page, 'Cheque')).toBeVisible()
  await expect(page.locator('tr', { hasText: 'Copperleaf' }).getByLabel('Cheque')).toHaveValue('£1.5m')

  await headButton(page, 'Cheque').click()
  await page.getByRole('menuitem', { name: 'Format' }).hover()
  await page.getByRole('menuitemradio', { name: 'Number (1,200)' }).click()
  await expect(page.locator('tr', { hasText: 'Copperleaf' }).getByLabel('Cheque')).toHaveValue('1,500,000')

  await headButton(page, 'Stage').click()
  await page.getByRole('menuitem', { name: 'Edit options' }).click()
  const options = page.getByRole('dialog', { name: 'Stage options' })
  await options.getByRole('button', { name: 'Add option' }).click()
  await options.getByLabel('Option name').last().fill('Lost')
  await options.getByLabel('Option name').last().blur()
  await options.getByRole('button', { name: 'Delete Intro' }).click()
  const confirm = page.getByRole('dialog', { name: 'Delete “Intro”?' })
  await expect(confirm).toContainText('2 rows use this option')
  await confirm.getByRole('button', { name: 'Delete' }).click()
  await expect(page.locator('tr', { hasText: 'Northwind Ventures' })).not.toContainText('Intro')
})

test('sort, filter, group by and hide, from the header', async ({ page }) => {
  await openCrm(page)
  const titles = () => page.locator('tbody tr td:first-child').allInnerTexts()

  await headButton(page, 'Cheque').click()
  await page.getByRole('menuitemcheckbox', { name: 'Sort by Cheque' }).click()
  await expect.poll(async () => (await titles())[0]).toContain('Northwind Ventures')
  await expect.poll(async () => (await titles()).at(-1)).toContain('Brightwater')

  await headButton(page, 'Stage').click()
  await page.getByRole('menuitem', { name: 'Filter…' }).click()
  const filter = page.getByLabel('Filter by Stage')
  await filter.getByRole('option', { name: 'DD', exact: true }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Remove Stage is DD' })).toBeVisible()
  await expect(page.getByText('Copperleaf')).toBeVisible()
  await expect(page.getByText('Northwind Ventures')).toHaveCount(0)
  await page.getByRole('button', { name: 'Remove Stage is DD' }).click()

  await headButton(page, 'Stage').click()
  await page.getByRole('menuitemcheckbox', { name: 'Group by Stage' }).click()
  await expect(page.getByRole('row', { name: /Term sheet 1$/ })).toBeVisible()
  await expect(page.getByRole('row', { name: /No stage 2$/ })).toBeVisible()

  await headButton(page, 'Owner').click()
  await page.getByRole('menuitem', { name: 'Hide from my view' }).click()
  await expect(header(page, 'Owner')).toHaveCount(0)
})

test('delete a column: the confirm counts the filled cells', async ({ page }) => {
  await openCrm(page)
  await headButton(page, 'Website').click()
  await page.getByRole('menuitem', { name: 'Delete column…' }).click()
  const confirm = page.getByRole('dialog', { name: 'Delete “Website”?' })
  await expect(confirm).toContainText('12 rows have values in this column')
  await confirm.getByRole('button', { name: 'Delete' }).click()
  await expect(header(page, 'Website')).toHaveCount(0)
  await page.reload()
  await expect(header(page, 'Website')).toHaveCount(0)
})

test('Undo after deleting a column puts back the column in its place and every value', async ({ page }) => {
  await openCrm(page)
  const order = (await storedColumns(page)).map((c) => c.id)
  await headButton(page, 'Cheque').click()
  await page.getByRole('menuitem', { name: 'Delete column…' }).click()
  await page.getByRole('dialog', { name: 'Delete “Cheque”?' }).getByRole('button', { name: 'Delete' }).click()
  await expect(header(page, 'Cheque')).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(header(page, 'Cheque')).toBeVisible()
  await expect(cheque(page, 'Northwind Ventures')).toHaveValue('£250k')
  // Saves are queued: wait for the last value to be stored before reading the table back.
  await expect.poll(() => page.evaluate(({ id, key }) => {
    const all = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, { issues: { fields: Record<string, unknown> }[] }>
    return all[id]?.issues.filter((i) => 'fld_cheque' in i.fields).length
  }, { id: tableId(page), key: ROADMAPS_KEY })).toBe(12)
  expect((await storedColumns(page)).map((c) => c.id)).toEqual(order)
  await page.reload()
  await expect(cheque(page, 'Northwind Ventures')).toHaveValue('£250k')
  await expect(cheque(page, 'Brightwater')).toHaveValue('£2m')
})

test('drag to reorder and drag an edge to resize: saved with the table, not the view', async ({ page }) => {
  await openCrm(page)
  const stage = await header(page, 'Stage').boundingBox()
  const owner = await header(page, 'Owner').boundingBox()
  if (!stage || !owner) throw new Error('headers not drawn')
  await page.mouse.move(stage.x + 20, stage.y + stage.height / 2)
  await page.mouse.down()
  await page.mouse.move(stage.x + 60, stage.y + stage.height / 2, { steps: 4 })
  await page.mouse.move(owner.x + owner.width - 4, owner.y + owner.height / 2, { steps: 8 })
  await page.mouse.up()
  await expect.poll(async () => (await storedColumns(page)).map((c) => c.id)).toEqual(['fld_cheque', 'fld_contact', 'fld_owner', 'fld_stage', 'fld_site'])
  await expect(page.getByRole('menu')).toHaveCount(0)

  const cheque = await header(page, 'Cheque').boundingBox()
  if (!cheque) throw new Error('header not drawn')
  await page.mouse.move(cheque.x + cheque.width - 1, cheque.y + cheque.height / 2)
  await page.mouse.down()
  await page.mouse.move(cheque.x + cheque.width + 80, cheque.y + cheque.height / 2, { steps: 6 })
  await page.mouse.up()
  await expect.poll(async () => (await storedColumns(page)).find((c) => c.id === 'fld_cheque')?.width ?? 0).toBeGreaterThan(cheque.width + 60)

  // Another member: no view settings of their own, the same order and widths.
  await page.evaluate((id) => localStorage.removeItem(`roadmap-view:${id}`), tableId(page))
  await page.goto(page.url().split('?')[0])
  await expect(page.getByText('Northwind Ventures')).toBeVisible()
  await expect.poll(async () => (await page.getByRole('columnheader').allInnerTexts()).map((h) => h.trim()).filter(Boolean)).toEqual(['Name', 'Cheque', 'Last contact', 'Owner', 'Stage', 'Website'])
  const wide = await header(page, 'Cheque').boundingBox()
  expect(wide?.width ?? 0).toBeGreaterThan(cheque.width + 60)
})
