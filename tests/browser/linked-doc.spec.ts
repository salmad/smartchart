/* A doc figure linked to a table's pivot (US4): "From a table" in the slash menu, the source line in edit mode only, a
   table change that changes nothing until Recalculate, Recalculate listing what changed, a caption edit clearing that,
   a hand edit that keeps the link and warns, Unlink, and a pivot that is gone. (tasks.md T050) */
import { test, expect, type Page } from '@playwright/test'
import { parseDoc } from '@/engine/docs/parse'
import type { FigureBlock } from '@/engine/docs/types'
import { openFreshTable, ROADMAPS_KEY, seedInvestors, signInRoadmapTests } from './roadmap-helpers'

signInRoadmapTests()
test.use({ viewport: { width: 1440, height: 900 } })
const mod = process.platform === 'darwin' ? 'Meta' : 'Control'
const DOCS = 'smartchart.docs.v1'
const PIPELINE = { id: 'pv_stage', name: 'Pipeline by stage', rows: { column: 'fld_stage' }, split: null, value: { op: 'sum', field: 'fld_cheque' }, chips: [{ on: 'field', field: 'fld_stage', is: false, values: ['passed'] }], form: 'chart' }

/** The Investors table with its twelve rows and one pivot, and a doc beside it in the same workspace. */
async function setup(page: Page) {
  await openFreshTable(page, 'Investor CRM', 'Investors')
  await seedInvestors(page)
  const table = /\/r\/(rm_[\w-]+)/.exec(page.url())?.[1] ?? ''
  await page.evaluate(({ key, id, pivot, docs }) => {
    const all = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, { pivots?: unknown[]; workspaceId: string }>
    all[id].pivots = [pivot]
    localStorage.setItem(key, JSON.stringify(all))
    const text = ['---', 'title: Investor update', '---', '', '## Pipeline {#pipeline}', '', 'November was busy.', ''].join('\n')
    localStorage.setItem(docs, JSON.stringify({ doc_u: { id: 'doc_u', name: 'Investor update', text, updated: 1, workspaceId: all[id].workspaceId } }))
  }, { key: ROADMAPS_KEY, id: table, pivot: PIPELINE, docs: DOCS })
  await page.goto('/doc/doc_u')
  await expect(page.locator('.doc-title')).toHaveText('Investor update')
  return table
}
const savedText = (page: Page) => page.evaluate((k) => (JSON.parse(localStorage.getItem(k) ?? '{}') as Record<string, { text: string }>).doc_u.text, DOCS)
/** The saved doc's one figure. */
const savedFigure = async (page: Page) => parseDoc(await savedText(page)).doc.blocks.find((b): b is FigureBlock => b.type === 'figure')
const edit = async (page: Page) => { await page.getByRole('button', { name: 'Edit', exact: true }).click(); await expect(page.locator('.doc-editing')).toBeVisible() }
const save = async (page: Page) => { await page.keyboard.press(`${mod}+s`); await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible() }
const source = (page: Page) => page.getByRole('group', { name: 'Linked to a table' })
/** A row's cheque, as the table's own editor would store it. */
const setCheque = (page: Page, table: string, row: string, v: number) => page.evaluate(({ key, id, row, v }) => {
  const all = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, { issues: { id: string; fields: Record<string, unknown> }[] }>
  const r = all[id].issues.find((i) => i.id === row)
  if (r) r.fields.fld_cheque = v
  localStorage.setItem(key, JSON.stringify(all))
}, { key: ROADMAPS_KEY, id: table, row, v })

async function insertFromTable(page: Page, form: 'Chart' | 'Table' | 'Number') {
  const last = page.locator('.doc-editing .sec-body > p').last()
  await last.click()
  await last.evaluate((el) => { const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); const s = getSelection(); s?.removeAllRanges(); s?.addRange(r) })
  await page.keyboard.press('Enter')
  await page.keyboard.type('/from')
  await expect(page.getByRole('option', { name: /From a table/ })).toBeVisible()
  await page.keyboard.press('Enter')
  const picker = page.getByRole('dialog', { name: 'From a table' })
  await expect(picker).toBeVisible()
  // Select, then confirm: nothing is inserted until Insert.
  await expect(picker.getByRole('button', { name: 'Insert' })).toBeDisabled()
  await picker.getByRole('combobox', { name: 'Table' }).click()
  await page.getByRole('option', { name: 'Investors' }).click()
  await picker.getByRole('combobox', { name: 'Pivot' }).click()
  await page.getByRole('option', { name: 'Pipeline by stage' }).click()
  // A pivot with rows can't be one number.
  await expect(picker.getByRole('group', { name: 'Show as' }).getByRole('button', { name: 'Number' })).toBeDisabled()
  await picker.getByRole('group', { name: 'Show as' }).getByRole('button', { name: form }).click()
  await picker.getByRole('button', { name: 'Insert' }).click()
  await expect(picker).toHaveCount(0)
}

test('From a table inserts a linked chart; the source shows in edit mode only; the table changes nothing until Recalculate', async ({ page }) => {
  const table = await setup(page)
  await edit(page)
  await insertFromTable(page, 'Chart')
  await expect(page.locator('.doc-editing .sec-body > figure[data-kind="chart"]')).toHaveCount(1)
  await expect(source(page)).toContainText(/From Investors · Pipeline by stage · \d{1,2} \w{3}/)
  await expect(source(page).getByRole('button', { name: 'Recalculate' })).toBeEnabled()
  await save(page)
  await expect(source(page)).toHaveCount(0)
  const first = await savedText(page)
  expect((await savedFigure(page))?.body.from).toMatchObject({ table, pivot: 'pv_stage', form: 'chart' })
  expect((await savedFigure(page))?.body.source).toBe('Investors')
  expect((await savedFigure(page))?.body.chart?.series?.[0].values).toEqual([0.75, 1.75, 2, 2, 1.25, 1.05])

  // The table changes: the doc does not, in the read view or the editor.
  await setCheque(page, table, 'inv_1', 1250000)
  await page.reload()
  await expect(page.locator('.doc figure[data-kind="chart"]')).toBeVisible()
  expect(await savedText(page)).toBe(first)
  await edit(page)
  await expect(source(page)).toBeVisible()

  // Recalculate: the new figures, and the check that lists what changed.
  await source(page).getByRole('button', { name: 'Recalculate' }).click()
  const badge = page.locator('.doc-editing figure[data-kind="chart"] details.fig-checks')
  await badge.locator('summary').click()
  await expect(badge).toContainText('figures changed when recalculated: Intro £0.8m → £1.8m')
  await save(page)
  expect((await savedFigure(page))?.body.chart?.series?.[0].values).toEqual([1.75, 1.75, 2, 2, 1.25, 1.05])
  expect((await savedFigure(page))?.body.from?.changed).toEqual([{ label: 'Intro', from: '£0.8m', to: '£1.8m' }])

  // A new caption is the maker's answer: the check goes.
  await edit(page)
  await page.locator('.doc-editing figure[data-kind="chart"]').click()
  const caption = page.locator('[data-figure-edit] [data-path="caption"]')
  await caption.click()
  await page.keyboard.press(`${mod}+a`)
  await page.keyboard.type('Intro more than doubled in November')
  await page.locator('[data-figure-edit]').getByRole('button', { name: 'Done' }).click()
  await save(page)
  const third = await savedFigure(page)
  expect(third?.body.caption).toBe('Intro more than doubled in November')
  expect(third?.body.from).toMatchObject({ table, pivot: 'pv_stage' })
  expect(third?.body.from?.changed).toBeUndefined()

  // Dismissed in the Checks panel, the list of what changed leaves the file; the link stays.
  await setCheque(page, table, 'inv_1', 250000)
  await page.reload()
  await edit(page)
  await source(page).getByRole('button', { name: 'Recalculate' }).click()
  await save(page)
  expect((await savedFigure(page))?.body.from?.changed).toHaveLength(1)
  await page.getByRole('button', { name: /^Checks/ }).click()
  const row = page.getByRole('listitem').filter({ hasText: 'figures changed when recalculated' })
  await row.click()
  await row.getByRole('button', { name: 'Dismiss' }).click()
  await expect.poll(async () => (await savedFigure(page))?.body.from?.changed).toBeUndefined()
  expect((await savedFigure(page))?.body.from).toMatchObject({ table, pivot: 'pv_stage' })
  await expect(page.getByText('figures changed when recalculated')).toHaveCount(0)
})

test('a hand edit keeps the link and warns; Unlink keeps the figure; a pivot that is gone disables Recalculate', async ({ page }) => {
  const table = await setup(page)
  await edit(page)
  await insertFromTable(page, 'Table')
  // Edited straight after it went in, before any save: the warning compares with what the table gave it.
  const fig = page.locator('.doc-editing figure[data-kind="table"]')
  await fig.click()
  await page.locator('[data-figure-edit] td[data-path]').nth(1).click()
  await page.keyboard.press('End')
  await page.keyboard.type('0')
  await page.locator('[data-figure-edit]').getByRole('button', { name: 'Done' }).click()
  await expect(page.getByText('Linked to Investors · Pipeline by stage: Recalculate will replace this edit. Unlink to keep it.')).toBeVisible()
  await save(page)
  expect((await savedFigure(page))?.body.from).toMatchObject({ table, pivot: 'pv_stage', form: 'table' })

  // The pivot is deleted: the line says so and Recalculate is off.
  await page.evaluate(({ key, id }) => {
    const all = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, { pivots: unknown[] }>
    all[id].pivots = []
    localStorage.setItem(key, JSON.stringify(all))
  }, { key: ROADMAPS_KEY, id: table })
  await page.reload()
  await edit(page)
  await expect(source(page)).toContainText('Pivot not found in Investors')
  await expect(source(page).getByRole('button', { name: 'Recalculate' })).toBeDisabled()

  // Unlink: the figure stays, an ordinary one.
  await source(page).getByRole('button', { name: 'Unlink' }).click()
  await expect(source(page)).toHaveCount(0)
  await expect(page.locator('.doc-editing .sec-body > figure[data-kind="table"]')).toHaveCount(1)
  await save(page)
  const unlinked = await savedFigure(page)
  expect(unlinked?.body.from).toBeUndefined()
  expect(unlinked?.body.caption).toBe('Pipeline by stage')
})

test('the picker opens on its Table field, and cancelling it leaves an empty line, not the typed command (T061)', async ({ page }) => {
  await setup(page)
  await edit(page)
  const last = page.locator('.doc-editing .sec-body > p').last()
  await last.click()
  await last.evaluate((el) => { const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); const s = getSelection(); s?.removeAllRanges(); s?.addRange(r) })
  await page.keyboard.press('Enter')
  await page.keyboard.type('/from')
  await expect(page.getByRole('option', { name: /From a table/ })).toBeVisible()
  await page.keyboard.press('Enter')
  const picker = page.getByRole('dialog', { name: 'From a table' })
  await expect(picker.getByRole('combobox', { name: 'Table' })).toBeFocused()
  await picker.getByRole('button', { name: 'Cancel' }).click()
  await expect(picker).toHaveCount(0)
  await expect(page.locator('.doc-editing .sec-body > p')).toHaveText(['November was busy.', ''])
})
