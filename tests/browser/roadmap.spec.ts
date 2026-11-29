/* Roadmaps on the dev account: create from the sidebar, empty table screen, kept across reload. */
import { test, expect } from '@playwright/test'
import { addStatusFilter, EMPTY, openFreshRoadmap, ROADMAPS_KEY, seedSixIssues, signInRoadmapTests } from './roadmap-helpers'

signInRoadmapTests()
test.use({ viewport: { width: 1440, height: 900 } })

test('creates a roadmap from the sidebar and shows the empty table screen', async ({ page }) => {
  await openFreshRoadmap(page, { checkPrefix: true })
  const showAgain = page.getByRole('button', { name: 'Show the sidebar' })
  if (await showAgain.isVisible()) await showAgain.click()
  const row = page.getByRole('tree', { name: 'Pages' }).getByRole('treeitem').filter({ hasText: 'SME credit launch' })
  await expect(row).toBeVisible({ timeout: 15_000 })
  await expect(row).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByText(EMPTY)).toBeVisible()
  await page.reload()
  await expect(page).toHaveURL(/\/r\/rm_[\w-]+$/)
  await expect(row).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByText(EMPTY)).toBeVisible()
})

test('adds a choice field from Fields and shows it in the table header', async ({ page }) => {
  await openFreshRoadmap(page)
  await page.getByRole('button', { name: 'Roadmap settings' }).click()
  const fields = page.getByRole('dialog', { name: 'Roadmap settings' })
  await fields.getByRole('button', { name: 'Add field' }).click()
  await page.getByRole('menuitem', { name: 'Choice' }).click()
  await fields.getByLabel('Field name').fill('Country')
  await fields.getByLabel('Field name').blur()
  await fields.getByLabel('Option name').fill('UK')
  await fields.getByLabel('Option name').blur()
  // A mark is picked from the grid, or typed at its foot: two letters work too.
  await fields.getByRole('button', { name: 'Add a mark for UK' }).click()
  await page.getByRole('dialog', { name: 'Mark for UK' }).getByRole('button', { name: '🇬🇧' }).click()
  await expect(fields.getByRole('button', { name: 'Mark for UK: 🇬🇧. Change' })).toBeVisible()
  await fields.getByRole('button', { name: 'Add option' }).click()
  await fields.getByLabel('Option name').nth(1).fill('France')
  await fields.getByLabel('Option name').nth(1).blur()
  await fields.getByRole('button', { name: 'Add a mark for France' }).click()
  await page.getByRole('dialog', { name: 'Mark for France' }).getByLabel('Type a mark').fill('fr')
  await page.keyboard.press('Enter')
  await expect(fields.getByRole('button', { name: 'Mark for France: FR. Change' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Mark for France' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('columnheader', { name: 'Country' })).toBeVisible({ timeout: 10_000 })
  await page.getByRole('button', { name: 'Roadmap settings' }).click()
  const fieldsAgain = page.getByRole('dialog', { name: 'Roadmap settings' })
  await fieldsAgain.getByRole('button', { name: 'Delete France' }).click()
  const confirm = page.getByRole('dialog', { name: 'Delete “France”?' })
  await expect(confirm).toContainText('0 issues')
  await confirm.getByRole('button', { name: 'Delete' }).click()
  await expect(fieldsAgain.getByRole('button', { name: 'Delete France' })).toHaveCount(0)
})

test('table nesting, filters, grouping and saved view', async ({ page }) => {
  await openFreshRoadmap(page)
  await seedSixIssues(page)
  await page.reload()
  await expect(page.getByText('UK launch')).toBeVisible()
  await expect(page.getByText('Shipped piece')).toBeVisible()
  await expect(page.getByText('France task A')).toBeVisible()

  await addStatusFilter(page, 'Blocked')
  await expect(page.getByRole('button', { name: 'Remove Status is Blocked' })).toBeVisible()
  await expect(page.getByText('Blocked piece')).toBeVisible()
  await expect(page.locator('tr', { hasText: 'UK launch' })).toHaveClass(/opacity-45/)
  await page.getByRole('button', { name: 'Remove Status is Blocked' }).click()

  // Several values in one filter, then the chip edited in place: tick another.
  await addStatusFilter(page, 'Blocked')
  await page.getByRole('button', { name: 'Change Status is Blocked' }).click()
  await page.getByRole('option', { name: 'Done', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Remove Status is Blocked, Done' })).toBeVisible()
  await expect(page.getByText('Shipped piece')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Remove Status is Blocked, Done' }).click()

  await addStatusFilter(page, 'To do', 'In progress', 'Blocked')
  await expect(page.getByRole('button', { name: 'Remove Status is To do, In progress, Blocked' })).toBeVisible()
  await expect(page.getByText('Shipped piece')).toHaveCount(0)
  await page.getByRole('button', { name: 'Remove Status is To do, In progress, Blocked' }).click()
  await expect(page.getByText('Shipped piece')).toBeVisible()

  await page.getByRole('button', { name: 'Collapse UK launch' }).click()
  await expect(page.getByText('Shipped piece')).toHaveCount(0)

  await addStatusFilter(page, 'To do', 'In progress', 'Blocked')

  await page.getByRole('button', { name: 'Display' }).click()
  await page.getByLabel('Display settings').getByRole('combobox', { name: 'Group by' }).click()
  await page.getByRole('option', { name: 'Country' }).click()
  await page.keyboard.press('Escape')
  await expect(page.locator('span.font-medium', { hasText: /^UK$/ })).toBeVisible()
  await expect(page.locator('span.font-medium', { hasText: /^France$/ })).toBeVisible()
  await expect(page.getByText('Grouped by', { exact: false }).filter({ hasText: 'Country' }).first()).toBeVisible()

  await page.reload()
  await expect(page.getByRole('button', { name: 'Remove Status is To do, In progress, Blocked' })).toBeVisible({ timeout: 10_000 })
  await expect(page.getByText(/Grouped by.*Country/)).toBeVisible()
})

async function seedParentWithChildren(page: import('@playwright/test').Page) {
  const id = /\/r\/(rm_[\w-]+)/.exec(page.url())?.[1]
  if (!id) throw new Error('Expected a roadmap URL')
  await page.evaluate(
    ({ roadmapId, key }) => {
      const now = Date.now()
      const row = (over: Record<string, unknown>) => ({
        parentId: null,
        sortKey: 'a',
        title: 'Issue',
        status: 'todo',
        assignee: null,
        start: null,
        due: null,
        fields: {},
        bodyRev: 0,
        seq: 1,
        createdBy: 'local',
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        body: '',
        comments: [],
        ...over,
      })
      const all = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, { issues: unknown[]; nextNumber: number; seq: number }>
      const rm = all[roadmapId] as { issues: unknown[]; nextNumber: number; seq: number; fields: unknown[] }
      if (!rm) return
      rm.issues = [
        row({ id: 'i_parent', number: 1, sortKey: 'a', title: 'Parent work', status: 'in_progress' }),
        row({ id: 'i_c1', number: 2, sortKey: 'b', parentId: 'i_parent', title: 'Child one' }),
        row({ id: 'i_c2', number: 3, sortKey: 'c', parentId: 'i_parent', title: 'Child two' }),
        row({ id: 'i_other', number: 4, sortKey: 'd', title: 'Other task', status: 'todo' }),
        row({ id: 'i_pick', number: 5, sortKey: 'e', title: 'Pick me', status: 'todo' }),
      ]
      rm.nextNumber = 6
      rm.seq = 5
      localStorage.setItem(key, JSON.stringify(all))
    },
    { roadmapId: id, key: ROADMAPS_KEY },
  )
}

test('edits in place, keyboard, bulk actions, delete undo and failed save', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('smartchart.roadmapWriteGate', '1'))
  await openFreshRoadmap(page)
  await seedParentWithChildren(page)
  await page.reload()
  await page.getByRole('table').waitFor()

  let gate: { delay: number; fail: boolean } = { delay: 1000, fail: false }
  await page.route('**/api/roadmaps?writeGate=1**', async (route) => {
    await new Promise((r) => setTimeout(r, gate.delay))
    if (gate.fail) await route.fulfill({ status: 500, body: 'fail' })
    else await route.fulfill({ status: 204, body: '' })
  })

  const parent = page.locator('tr', { hasText: 'Parent work' })
  await parent.getByRole('button', { name: 'Status: In progress' }).click()
  await page.getByLabel('Choose status').getByRole('option', { name: 'Done' }).click()
  await expect(parent.getByRole('button', { name: 'Status: Done' })).toBeVisible({ timeout: 500 })

  await page.locator('tr', { hasText: 'Other task' }).click()
  await page.keyboard.press('c')
  await page.getByLabel('New issue title').fill('Fresh item')
  await page.keyboard.press('Enter')
  await expect(page.getByText('SCL-6')).toBeVisible({ timeout: 10_000 })

  const rowA = page.locator('tr', { hasText: 'Child one' })
  const rowB = page.locator('tr', { hasText: 'Child two' })
  await rowA.getByLabel('Select Child one').check()
  await rowB.getByLabel('Select Child two').check()
  await page.getByRole('toolbar', { name: 'Selection' }).getByRole('button', { name: 'Status', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Done' }).click()
  await expect(rowA.getByRole('button', { name: 'Status: Done' })).toBeVisible({ timeout: 10_000 })
  await expect(rowB.getByRole('button', { name: 'Status: Done' })).toBeVisible()

  await parent.getByLabel('Select Parent work').check()
  await page.getByText('1 selected').locator('..').getByRole('button', { name: 'Delete' }).click()
  const deleteDialog = page.getByRole('dialog', { name: /Delete Parent work/ })
  await expect(deleteDialog).toContainText('and 2 sub-issues')
  await deleteDialog.getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText('Child one')).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByText('Child one')).toBeVisible({ timeout: 10_000 })
  await expect(page.getByText('Child two')).toBeVisible()

  gate = { delay: 0, fail: true }
  const pick = page.locator('tr', { hasText: 'Pick me' })
  await expect(pick).toBeVisible()
  await pick.getByRole('button', { name: 'Status: To do' }).click()
  await page.getByLabel('Choose status').getByRole('option', { name: 'In progress' }).click()
  await expect(pick.getByRole('button', { name: 'Status: To do' })).toBeVisible({ timeout: 10_000 })
  await expect(page.getByText(/offline|couldn't be reached|server can't be reached|Couldn’t save/i)).toBeVisible()
})

test('issue panel, body edit, comment, full page and sub-issue', async ({ page }) => {
  await openFreshRoadmap(page)
  await seedParentWithChildren(page)
  await page.reload()
  await page.getByRole('table').waitFor()

  const row = page.locator('tr', { hasText: 'Parent work' })
  await row.click()
  await page.keyboard.press('Enter')
  const panel = page.getByRole('complementary', { name: 'Issue panel' })
  await expect(panel).toBeVisible()
  await expect(panel.getByText('SCL-1')).toBeVisible()
  await expect(panel.getByLabel('Issue title')).toHaveValue('Parent work')

  await panel.getByRole('button', { name: /Assignee:/ }).click()
  await page.getByRole('menuitem', { name: 'You' }).click()
  await expect(row.getByRole('button', { name: 'Assignee: You' })).toBeVisible({ timeout: 5000 })

  await panel.getByRole('button', { name: 'Add a description…' }).click()
  const editor = page.locator('.ProseMirror').first()
  await editor.waitFor()
  await editor.locator('p:not(.doc-sub)').first().click()
  await page.keyboard.type('Launch checklist paragraph.')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: 'Edit' }).waitFor({ timeout: 15_000 })
  await expect(panel.getByText('Launch checklist paragraph.')).toBeVisible()

  await panel.getByLabel('Comment').fill('Ship when ready.')
  await panel.getByRole('button', { name: 'Post' }).click()
  const activity = panel.getByRole('region', { name: 'Activity' })
  await expect(activity.getByText(/created/)).toBeVisible()
  await expect(activity.getByText(/Ship when ready/)).toBeVisible()

  const roadmapUrl = page.url()
  const issueId = await row.getAttribute('data-issue-id')
  if (!issueId) throw new Error('missing issue id')
  await panel.getByRole('button', { name: 'Open full page' }).click()
  await expect(page).toHaveURL(new RegExp(`/r/[^/]+/${issueId}$`))
  await expect(page.getByLabel('Issue title')).toHaveValue('Parent work')
  await expect(page.getByText('Launch checklist paragraph.')).toBeVisible()

  await page.goto(roadmapUrl)
  await row.click()
  await page.keyboard.press('Enter')
  await page.getByRole('complementary', { name: 'Issue panel' }).getByRole('button', { name: 'Add sub-issue' }).click()
  await panel.getByLabel('New sub-issue title').fill('Panel child')
  await page.keyboard.press('Enter')
  await expect(page.locator('tr', { hasText: 'Panel child' })).toBeVisible()

  await page.reload()
  await row.click()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('complementary', { name: 'Issue panel' }).getByText('Launch checklist paragraph.')).toBeVisible()
})

test('removes a whole field: the confirm counts its use, the column goes, and it stays gone after reload', async ({ page }) => {
  await openFreshRoadmap(page)
  await page.getByRole('button', { name: 'Roadmap settings' }).click()
  const fields = page.getByRole('dialog', { name: 'Roadmap settings' })
  await fields.getByRole('button', { name: 'Add field' }).click()
  await page.getByRole('menuitem', { name: 'Choice' }).click()
  await fields.getByLabel('Field name').fill('Country')
  await fields.getByLabel('Field name').blur()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('columnheader', { name: 'Country' })).toBeVisible({ timeout: 10_000 })

  await page.getByRole('button', { name: 'Roadmap settings' }).click()
  await fields.getByRole('button', { name: 'Delete Country' }).click()
  const confirm = page.getByRole('dialog', { name: 'Delete “Country”?' })
  await expect(confirm).toContainText('0 issues')
  await confirm.getByRole('button', { name: 'Delete' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('columnheader', { name: 'Country' })).toHaveCount(0)
  await page.reload()
  await expect(page.getByText(EMPTY)).toBeVisible()
  await expect(page.getByRole('columnheader', { name: 'Country' })).toHaveCount(0)
})

test('panel pickers: due date from the calendar and cleared, parent moved with search', async ({ page }) => {
  await openFreshRoadmap(page)
  await seedSixIssues(page)
  await page.reload()
  const row = page.locator('tr', { hasText: 'Blocked piece' })
  await row.click()
  await page.keyboard.press('Enter')
  const panel = page.getByRole('complementary', { name: 'Issue panel' })
  await expect(panel.getByRole('button', { name: 'Parent issue' })).toContainText('UK launch')

  await panel.getByRole('button', { name: 'Due date: none' }).click()
  await page.locator('[data-radix-popper-content-wrapper] button', { hasText: /^15$/ }).first().click()
  await expect(panel.getByRole('button', { name: /^Due date: \d{4}-\d{2}-15$/ })).toBeVisible()
  await expect(row.getByRole('button', { name: /^Due date: \d{4}-\d{2}-15$/ })).toBeVisible()

  await panel.getByRole('button', { name: /^Due date: / }).click()
  await page.getByRole('button', { name: 'Clear date' }).click()
  await expect(row.getByRole('button', { name: 'Due date: none' })).toBeVisible()

  await panel.getByRole('button', { name: 'Parent issue' }).click()
  await page.getByPlaceholder('Find an issue…').fill('France launch')
  await page.getByRole('option', { name: /France launch/ }).click()
  await expect(panel.getByRole('button', { name: 'Parent issue' })).toContainText('France launch')

  await page.reload()
  await page.locator('tr', { hasText: 'Blocked piece' }).click()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('complementary', { name: 'Issue panel' }).getByRole('button', { name: 'Parent issue' })).toContainText('France launch')
})

test('with the Paper look the issue body still reads on the dark panel', async ({ page }) => {
  await openFreshRoadmap(page)
  await seedSixIssues(page)
  await page.evaluate((key) => {
    const all = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, { issues: { id: string; body: string; bodyRev: number }[] }>
    for (const rm of Object.values(all)) for (const i of rm.issues) if (i.id === 'i_uk') { i.body = '# UK launch\n\nLaunch checklist paragraph.\n'; i.bodyRev = 1 }
    localStorage.setItem(key, JSON.stringify(all))
    localStorage.setItem('smartchart.user.look.v1.dev', JSON.stringify({ theme: 'paper', accent: null, chrome: 'dark' }))
  }, ROADMAPS_KEY)
  await page.reload()
  await page.locator('tr', { hasText: 'UK launch' }).click()
  await page.keyboard.press('Enter')
  const body = page.getByRole('complementary', { name: 'Issue panel' }).getByText('Launch checklist paragraph.')
  await expect(body).toBeVisible()
  const [r, g, b] = await body.evaluate((el) => (getComputedStyle(el).color.match(/\d+/g) ?? []).slice(0, 3).map(Number))
  expect(Math.min(r, g, b)).toBeGreaterThan(150)
})

test('on light chrome the issue body reads dark on the light panel, whatever the Slides palette', async ({ page }) => {
  await openFreshRoadmap(page)
  await seedSixIssues(page)
  await page.evaluate((key) => {
    const all = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, { issues: { id: string; body: string; bodyRev: number }[] }>
    for (const rm of Object.values(all)) for (const i of rm.issues) if (i.id === 'i_uk') { i.body = '# UK launch\n\nLaunch checklist paragraph.\n'; i.bodyRev = 1 }
    localStorage.setItem(key, JSON.stringify(all))
    localStorage.setItem('smartchart.user.look.v1.dev', JSON.stringify({ theme: 'ink', accent: null, chrome: 'light' }))
  }, ROADMAPS_KEY)
  await page.reload()
  await page.locator('tr', { hasText: 'UK launch' }).click()
  await page.keyboard.press('Enter')
  const body = page.getByRole('complementary', { name: 'Issue panel' }).getByText('Launch checklist paragraph.')
  await expect(body).toBeVisible()
  const [r, g, b] = await body.evaluate((el) => (getComputedStyle(el).color.match(/\d+/g) ?? []).slice(0, 3).map(Number))
  expect(Math.max(r, g, b)).toBeLessThan(110)
})

test('apple-bar 1440 table and panel', async ({ page }) => {
  test.skip(!process.env.APPLE_BAR_CAPTURE, 'Set APPLE_BAR_CAPTURE=1 to refresh docs/temp screenshot')
  await openFreshRoadmap(page)
  await seedSixIssues(page)
  await page.reload()
  await page.getByRole('button', { name: 'Hide the sidebar' }).click()
  await page.getByRole('row', { name: /UK launch/ }).click()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('complementary', { name: 'Issue panel' })).toBeVisible()
  await page.screenshot({ path: 'docs/temp/roadmap-m1-table-panel-1440.png' })
})

test('in an issue description, a URL pasted over words links them and one on its own line is a pill', async ({ page }) => {
  await openFreshRoadmap(page)
  await seedParentWithChildren(page)
  await page.reload()
  await page.getByRole('table').waitFor()
  await page.locator('tr', { hasText: 'Parent work' }).click()
  await page.keyboard.press('Enter')
  const panel = page.getByRole('complementary', { name: 'Issue panel' })
  await panel.getByRole('button', { name: 'Add a description…' }).click()
  const editor = page.locator('.ProseMirror').first()
  await editor.waitFor()
  await editor.locator('p:not(.doc-sub)').first().click()
  await page.keyboard.type('Read the report')
  await expect(editor).toContainText('Read the report')
  await page.keyboard.press('End')
  for (let i = 0; i < 'report'.length; i++) await page.keyboard.press('Shift+ArrowLeft')
  await page.evaluate(() => new Promise(requestAnimationFrame))
  const paste = (t: string) => page.evaluate((x) => { const dt = new DataTransfer(); dt.setData('text/plain', x); document.querySelector('.ProseMirror')?.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })) }, t)
  await paste('https://x.com/r')
  await expect(editor.locator('a[href="https://x.com/r"]:not(.pill)')).toHaveText(/^report\u2060?$/)
  await page.keyboard.press('Enter')
  await page.evaluate(() => new Promise(requestAnimationFrame))
  await paste('https://x.com/r')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: 'Edit' }).waitFor({ timeout: 15_000 })
  await expect(panel.locator('.pill')).toHaveCount(1)
  await expect(panel.locator('a:not(.pill)[href="https://x.com/r"]')).toHaveText(/^report/)
})

