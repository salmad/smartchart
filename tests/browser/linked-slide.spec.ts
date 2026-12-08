/* A slide linked to a table's pivot (US5): "From a table" on a chart slide in edit mode and from Add slide (a table and
   a number slide), the source line in edit mode only; present mode, the share link and the PDF show the stored figures;
   Recalculate lists what changed (L1) in the checks, a new title clears it, and a hand edit of a bar value warns (L2).
   (tasks.md T054) */
import { test, expect, type Page } from '@playwright/test'
import type { Slide } from '@/engine/types'
import { openFreshTable, ROADMAPS_KEY, seedInvestors, signInRoadmapTests } from './roadmap-helpers'

signInRoadmapTests()
test.use({ viewport: { width: 1440, height: 900 } })
const DECKS = 'smartchart.journey.decks.v1'
const PIPELINE = { id: 'pv_stage', name: 'Pipeline by stage', rows: { column: 'fld_stage' }, split: null, value: { op: 'sum', field: 'fld_cheque' }, chips: [{ on: 'field', field: 'fld_stage', is: false, values: ['passed'] }], form: 'chart' }
const COMMITTED = { id: 'pv_committed', name: 'Committed', rows: null, split: null, value: { op: 'sum', field: 'fld_cheque' }, chips: [{ on: 'field', field: 'fld_stage', is: true, values: ['committed'] }], form: 'number' }
const TITLE = 'Pipeline doubled to £7.5m in November'
const chartSlide = { template: 'chart', title: TITLE, caption: 'Pipeline · £m', source: 'CRM', chart: { categories: ['Oct', 'Nov'], series: [{ name: 'Pipeline', values: [3.7, 7.5], mark: 'bar' }] } }

/** The Investors table with its twelve rows and two pivots, and a deck with one chart slide. */
async function setup(page: Page) {
  // The write pipeline asks Jev about the pivot chart's "auto" choices: no answers, so it takes its fallbacks.
  await page.route('**/api/jev', (r) => r.fulfill({ json: { answers: {} } }))
  await openFreshTable(page, 'Investor CRM', 'Investors')
  await seedInvestors(page)
  const table = /\/r\/(rm_[\w-]+)/.exec(page.url())?.[1] ?? ''
  await page.evaluate(({ key, id, pivots, decks, slide }) => {
    const all = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, { pivots?: unknown[] }>
    all[id].pivots = pivots
    localStorage.setItem(key, JSON.stringify(all))
    const item = { id: 'a', slide, status: 'ok', errors: [], warnings: [], checks: [] }
    localStorage.setItem(decks, JSON.stringify({ active: 'd1', decks: { d1: { id: 'd1', style: 'consulting', theme: 'ink', accent: null, current: 0, updated: 1, history: [], working: [], messages: [], items: [item] } } }))
  }, { key: ROADMAPS_KEY, id: table, pivots: [PIPELINE, COMMITTED], decks: DECKS, slide: chartSlide })
  await open(page)
  return table
}
const open = async (page: Page) => {
  await page.goto('/d/d1')
  await page.waitForFunction(() => window.__journey?.items.length)
  await page.locator('[data-strip-thumb]').first().waitFor()
}
/** The deck's slides as stored in this browser: what a reload opens. */
const stored = (page: Page): Promise<Slide[]> => page.evaluate((k) => (JSON.parse(localStorage.getItem(k) ?? '{}') as { decks: Record<string, { items: { slide: Slide }[] }> }).decks.d1.items.map((it) => it.slide), DECKS)
const saved = (page: Page, i = 0): Promise<Slide> => page.evaluate((k) => window.__journey?.items[k].slide as Slide, i)
const source = (page: Page) => page.getByRole('group', { name: 'Linked to a table' })
const editing = (page: Page) => page.locator('[data-editing]')
const save = async (page: Page) => { await page.getByRole('button', { name: 'Save' }).click(); await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0) }
const setCheque = (page: Page, table: string, row: string, v: number) => page.evaluate(({ key, id, row, v }) => {
  const all = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, { issues: { id: string; fields: Record<string, unknown> }[] }>
  const r = all[id].issues.find((i) => i.id === row)
  if (r) r.fields.fld_cheque = v
  localStorage.setItem(key, JSON.stringify(all))
}, { key: ROADMAPS_KEY, id: table, row, v })

/** Table and pivot picked in the dialog, then its confirm button. `form`: the Show as choice, when the dialog offers one. */
async function pick(page: Page, pivot: string, confirm: string, form?: 'Chart' | 'Table' | 'Number') {
  const picker = page.getByRole('dialog', { name: 'From a table' })
  await expect(picker).toBeVisible()
  await expect(picker.getByRole('button', { name: confirm })).toBeDisabled()
  await picker.getByRole('combobox', { name: 'Table' }).click()
  await page.getByRole('option', { name: 'Investors' }).click()
  await picker.getByRole('combobox', { name: 'Pivot' }).click()
  await page.getByRole('option', { name: pivot }).click()
  if (form) await picker.getByRole('group', { name: 'Show as' }).getByRole('button', { name: form }).click()
  await picker.getByRole('button', { name: confirm }).click()
  await expect(picker).toHaveCount(0)
}

/** A new linked slide from Add slide, after the current one. */
async function addFromTable(page: Page, pivot: string, form: 'Table' | 'Number') {
  await page.getByRole('button', { name: 'Add a slide' }).click()
  await page.getByRole('button', { name: 'From a table' }).click()
  await pick(page, pivot, 'Add', form)
}

test('From a table on a chart, table and number slide; present, share and PDF show the stored figures', async ({ page, context }) => {
  const table = await setup(page)

  // The chart slide in edit mode: linked in place, its words kept.
  await page.keyboard.press('e')
  await expect(source(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'From a table' }).click()
  // A chart slide is linked as a chart: the dialog offers no other form.
  await expect(page.getByRole('dialog', { name: 'From a table' }).getByRole('group', { name: 'Show as' })).toHaveCount(0)
  await pick(page, 'Pipeline by stage', 'Link')
  await expect(source(page)).toContainText(/From Investors · Pipeline by stage · \d{1,2} \w{3}/)
  await expect(editing(page)).toContainText('Intro')
  await save(page)
  await expect(source(page)).toHaveCount(0)
  const chart = await saved(page)
  expect(chart.title).toBe(TITLE)
  expect(chart.from).toMatchObject({ table, pivot: 'pv_stage', form: 'chart' })
  expect(chart.chart?.categories).toEqual(['Intro', 'Pitched', 'DD', 'Term sheet', 'Committed', 'No stage'])
  expect(chart.chart?.series?.[0].values).toEqual([0.75, 1.75, 2, 2, 1.25, 1.05])

  // A table slide and a number slide, from Add slide.
  await addFromTable(page, 'Pipeline by stage', 'Table')
  const tbl = await saved(page, 1)
  expect(tbl.template).toBe('table')
  expect(tbl.from).toMatchObject({ table, pivot: 'pv_stage', form: 'table' })
  expect(tbl.title).toBe('Pipeline by stage')
  await addFromTable(page, 'Committed', 'Number')
  const num = await saved(page, 2)
  expect(num.template).toBe('number')
  expect(num.from).toMatchObject({ table, pivot: 'pv_committed', form: 'number' })
  expect(num.number?.value).toMatch(/^£1\.(25|3)m$/)
  // Laid out and checked like a hand-made slide: it fits.
  await expect.poll(() => page.evaluate(() => window.__journey?.items.map((it) => it.errors.length))).toEqual([0, 0, 0])

  // The table changes; the deck does not, on screen, in present mode, on the share link or in the PDF.
  await expect.poll(async () => (await stored(page)).length).toBe(3)
  const before = await page.evaluate(() => window.__journey?.items.map((it) => it.slide))
  expect(await stored(page)).toEqual(before)
  await setCheque(page, table, 'inv_1', 1250000)
  await setCheque(page, table, 'inv_8', 2000000)
  await open(page)
  expect(await page.evaluate(() => window.__journey?.items.map((it) => it.slide))).toEqual(before)

  await page.locator('[data-strip-thumb]').first().click()
  const opened = context.waitForEvent('page')
  await page.keyboard.press('f')
  const show = await opened
  await expect(show.locator('.slide')).toContainText(TITLE)
  // Intro £0.8m and Committed £1.3m as stored; the table now says £1.8m and £2.3m.
  await expect(show.locator('.slide [data-chart]')).toContainText('£0.8m£1.8m£2m£2m£1.3m£1.1m')
  await show.close()

  const shared = { kind: 'deck', name: 'Board update', style: 'consulting', theme: 'ink', accent: null, slides: before, rev: 1, ids: ['a', 'b', 'c'] }
  await page.route('**/api/share?s=tok_link', (r) => r.fulfill({ json: shared }))
  await page.addInitScript(() => { window.print = () => { (window as unknown as { printed: boolean }).printed = true } })
  await page.goto('/s/tok_link')
  const frames = page.getByRole('button', { name: /^Present from slide/ })
  await expect(frames).toHaveCount(3)
  await expect(frames.nth(0).locator('[data-chart]')).toContainText('£0.8m£1.8m£2m£2m£1.3m£1.1m')
  await expect(frames.nth(2).locator('.slide')).toContainText(num.number?.value ?? '')
  await expect(frames.nth(2).locator('.slide')).not.toContainText('2.25')
  await page.getByRole('button', { name: 'Download' }).click()
  await page.getByRole('button', { name: /^PDF/ }).click()
  const pages = page.locator('.print-deck .print-slide')
  await expect(pages).toHaveCount(3)
  await expect(pages.nth(0).locator('[data-chart]')).toContainText('£0.8m£1.8m£2m£2m£1.3m£1.1m')
  await expect(pages.nth(2)).toContainText(num.number?.value ?? '')
})

test('Recalculate lists what changed in the checks; a new title clears it; a hand edit of a bar warns', async ({ page }) => {
  const table = await setup(page)
  await page.keyboard.press('e')
  await page.getByRole('button', { name: 'From a table' }).click()
  await pick(page, 'Pipeline by stage', 'Link')
  await save(page)
  await expect.poll(async () => (await stored(page))[0].from?.pivot).toBe('pv_stage')

  // The table changes; Recalculate in edit mode brings the new figures and says what changed.
  await setCheque(page, table, 'inv_1', 1250000)
  await open(page)
  await page.keyboard.press('e')
  await expect(source(page).getByRole('button', { name: 'Recalculate' })).toBeEnabled()
  await source(page).getByRole('button', { name: 'Recalculate' }).click()
  await save(page)
  const after = await saved(page)
  expect(after.chart?.series?.[0].values).toEqual([1.75, 1.75, 2, 2, 1.25, 1.05])
  expect(after.from?.changed).toEqual([{ label: 'Intro', from: '£0.8m', to: '£1.8m' }])
  expect(after.title).toBe(TITLE)
  const checks = page.getByRole('dialog', { name: 'Slide checks' })
  await page.locator('[data-tour="checks"]').getByRole('button').click()
  await expect(checks).toContainText('The figures changed when recalculated: Intro £0.8m → £1.8m. Check the title still holds.')
  await page.keyboard.press('Escape')

  // The maker rewords the title: the report goes.
  await page.keyboard.press('e')
  await page.locator('[data-editing] [data-path="title"]').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('Pipeline reached £9.8m in November')
  await save(page)
  const reworded = await saved(page)
  expect(reworded.from).toMatchObject({ table, pivot: 'pv_stage' })
  expect(reworded.from?.changed).toBeUndefined()
  await page.locator('[data-tour="checks"]').getByRole('button').click()
  await expect(checks).toBeVisible()
  await expect(checks).not.toContainText('figures changed when recalculated')
  await page.keyboard.press('Escape')

  // A bar's value typed by hand: the link stays, and the slide warns that Recalculate will replace it.
  await page.keyboard.press('e')
  await page.locator('[data-editing] [data-chart]').click()
  await page.locator('[role=gridcell][data-r="1"][data-c="1"]').click()
  await page.keyboard.type('3')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Done' }).click()
  const warn = 'Linked to Investors · Pipeline by stage: Recalculate will replace this edit. Unlink to keep it.'
  await page.getByRole('button', { name: /^\d+ warnings?$/ }).click()
  await expect(page.getByText(warn)).toBeVisible()
  await page.keyboard.press('Escape')
  await save(page)
  expect((await saved(page)).from).toMatchObject({ table, pivot: 'pv_stage' })
  await page.locator('[data-tour="checks"]').getByRole('button').click()
  await expect(checks).toContainText(warn)
  await page.keyboard.press('Escape')

  // Unlink keeps the slide as it is, an ordinary one.
  await page.keyboard.press('e')
  await source(page).getByRole('button', { name: 'Unlink' }).click()
  await expect(source(page)).toHaveCount(0)
  await save(page)
  const unlinked = await saved(page)
  expect(unlinked.from).toBeUndefined()
  expect(unlinked.chart?.series?.[0].values).toContain(3)
})
