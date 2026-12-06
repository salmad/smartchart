/* Built-in columns switch off and on for everyone, and the views follow them: an existing roadmap is unchanged, a view
   missing its columns says what it needs, and the Gantt draws only from Start and Due. (tasks.md T029; US2) */
import { test, expect, type Page } from '@playwright/test'
import { openFreshRoadmap, openFreshTable, ROADMAPS_KEY, seedInvestors, seedSixIssues, signInRoadmapTests } from './roadmap-helpers'

signInRoadmapTests()
test.use({ viewport: { width: 1440, height: 900 } })

const header = (page: Page, name: string) => page.getByRole('columnheader', { name, exact: true })
const headButton = (page: Page, name: string) => header(page, name).getByRole('button', { name, exact: true })
const views = (page: Page) => page.getByRole('navigation', { name: 'Table views' })
const addBuiltin = async (page: Page, name: string) => {
  await page.getByRole('button', { name: 'Add a column' }).click()
  await page.getByRole('menuitem', { name }).click()
}

test('an existing roadmap shows every view and column as before', async ({ page }) => {
  await openFreshRoadmap(page)
  await seedSixIssues(page)
  await page.reload()
  for (const v of ['Table', 'Gantt', 'Matrix', 'Sprint', 'Checks']) await expect(views(page).getByRole('button', { name: v })).toBeVisible()
  for (const h of ['Assignee', 'Start', 'Due', 'Country', 'Progress']) await expect(header(page, h)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Collapse UK launch' })).toBeVisible()
})

test('switching a built-in off hides its column and view; on brings both back with their values', async ({ page }) => {
  await openFreshRoadmap(page)
  await seedSixIssues(page, { i_fr_a: { start: '2027-04-01', due: '2027-04-09' } })
  // The Sprint column shows once the table has a rhythm.
  await page.evaluate(({ id, key }) => {
    const all = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, { sprints: unknown }>
    all[id].sprints = { start: '2026-11-02', weeks: 2, rolled: null }
    localStorage.setItem(key, JSON.stringify(all))
  }, { id: /\/r\/(rm_[\w-]+)/.exec(page.url())?.[1] ?? '', key: ROADMAPS_KEY })
  await page.reload()
  const startCell = page.locator('tr', { hasText: 'France task A' }).getByRole('button', { name: /Start date/ })
  await expect(startCell).toContainText('1 Apr')

  await headButton(page, 'Start').click()
  await page.getByRole('menuitem', { name: 'Switch off' }).click()
  await expect(header(page, 'Start')).toHaveCount(0)
  await addBuiltin(page, 'Start')
  await expect(header(page, 'Start')).toBeVisible()
  await expect(startCell).toContainText('1 Apr')

  await headButton(page, 'Sprint').click()
  await page.getByRole('menuitem', { name: 'Switch off' }).click()
  await expect(header(page, 'Sprint')).toHaveCount(0)
  await expect(views(page).getByRole('button', { name: 'Sprint' })).toHaveCount(0)
  await addBuiltin(page, 'Sprint')
  await expect(views(page).getByRole('button', { name: 'Sprint' })).toBeVisible()
})

test('sub-rows off shows every row as an ordinary row; on puts children back under their parents', async ({ page }) => {
  await openFreshRoadmap(page)
  await seedSixIssues(page)
  await page.reload()
  await page.getByRole('columnheader', { name: 'Title' }).getByRole('button').click()
  await page.getByRole('menuitem', { name: 'Switch off sub-rows' }).click()
  await expect(page.getByRole('button', { name: /^(Collapse|Expand) / })).toHaveCount(0)
  await expect(page.getByText('Shipped piece')).toBeVisible()
  await expect(header(page, 'Progress')).toHaveCount(0)

  await addBuiltin(page, 'Sub-rows')
  await expect(page.getByRole('button', { name: 'Collapse UK launch' })).toBeVisible()
})

test('the Gantt with Start or Due off names both and switching them on draws it; Last contact never makes a bar', async ({ page }) => {
  await openFreshTable(page, 'Investor CRM')
  await seedInvestors(page)
  await page.reload()
  await views(page).getByRole('button', { name: 'Gantt' }).click()
  const needs = page.getByRole('region', { name: 'Gantt' })
  await expect(needs.getByRole('heading', { name: 'The Gantt needs Start and Due' })).toBeVisible()
  await needs.getByRole('button', { name: 'Switch on Start and Due' }).click()
  await expect(page.getByRole('region', { name: 'Timeline' })).toBeVisible()

  const id = /\/r\/(rm_[\w-]+)/.exec(page.url())?.[1] ?? ''
  await page.evaluate(({ id, key }) => {
    const all = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, { issues: { id: string; start: string | null; due: string | null; fields: Record<string, unknown> }[] }>
    const rows = all[id].issues
    Object.assign(rows[0], { start: '2027-01-04', due: '2027-01-29' })
    rows[1].fields.fld_contact = '2027-01-12'
    localStorage.setItem(key, JSON.stringify(all))
  }, { id, key: ROADMAPS_KEY })
  await page.reload()
  const timeline = page.getByRole('region', { name: 'Timeline' })
  await expect(timeline.locator('[data-issue="inv_1"]')).toHaveAttribute('data-mark', 'bar')
  await expect(timeline.locator('[data-issue="inv_2"]')).not.toHaveAttribute('data-mark', 'bar')
})

test('a view missing its parts says what it needs', async ({ page }) => {
  await openFreshTable(page, 'Investor CRM')
  await expect(views(page).getByRole('button', { name: 'Sprint' })).toHaveCount(0)
  await views(page).getByRole('button', { name: 'Checks' }).click()
  await expect(page.getByRole('heading', { name: 'Checks need Status' })).toBeVisible()
  await page.getByRole('button', { name: 'Switch on Status' }).click()
  await expect(page.getByRole('heading', { name: 'Checks need Status' })).toHaveCount(0)

  await openFreshTable(page, 'Blank', 'Empty table')
  await views(page).getByRole('button', { name: 'Matrix' }).click()
  await expect(page.getByRole('heading', { name: 'The matrix needs a choice column' })).toBeVisible()
})
