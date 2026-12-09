/* Alternatives in the editor (spec 003, US1): a slide holding alternatives shows a grey chip and a small stack in the
   strip, a dot rail on the stage and the pill under it; ↑ ↓ swap in place while ← → still move between slides; nothing
   shifts; Dismiss drops one; Keep settles it and records one "Kept: …" version; restoring the version before brings the
   alternatives back. Seeded through localStorage (the dev account), with no model calls. */
import { test, expect, type Page } from '@playwright/test'
import starters from '../../src/engine/starters/starters.json' with { type: 'json' }
import { signInAsDev } from './dev-account'
import { pageMenu } from './bar'

signInAsDev()
type S = { template: string; title?: string }
const of = (t: string): S => {
  const s = (starters.slides as { consulting?: S }[]).map((x) => x.consulting).find((x) => x?.template === t)
  if (!s) throw new Error(`no ${t} starter`)
  return s
}
const table = { ...of('table'), title: 'Revenue by year, ranked' }, number = of('number')
/* The stubbed writers answer with other starters. The chart's speaker notes carry their figures, the maker's own, so
   they pass the alternatives' figures check (FR-013). */
const figures = (v: unknown) => [...new Set((JSON.stringify(v).match(/\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g) ?? []).map((n) => n.replace(/,/g, '')))].join(' ')
const chart = { ...of('chart'), title: 'Revenue doubled in two years', talk: figures([table, number]) }
const meta = (id: string, axis: string, label: string, why: string) => ({ id, axis, label, why, by: 'Occam', trigger: 'asked', at: 1, warnings: [] })
const plain = (id: string, slide: S) => ({ id, slide, status: 'ok', errors: [], warnings: [], checks: [] })
const deck = { id: 'alt_ed', style: 'consulting', theme: 'ink', accent: null, current: 1, updated: 2000, history: [], working: [], messages: [],
  items: [plain('s1', { template: 'section', title: 'Where we are' }),
    { ...plain('s2', chart), alts: { shown: meta('a_1', 'original', 'Chart', 'the slide as it was'),
      others: [{ meta: meta('a_2', 'form', 'Table', 'the same figures, ranked'), slide: table }, { meta: meta('a_3', 'form', 'Number', 'one figure to remember'), slide: number }] } },
    plain('s3', { template: 'section', title: 'What comes next' })] }

async function open(page: Page) {
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('seeded')) return
    localStorage.setItem('smartchart.journey.decks.v1', JSON.stringify({ active: 'alt_ed', decks: { alt_ed: JSON.parse(d) } }))
    sessionStorage.setItem('seeded', '1')
  }, JSON.stringify(deck))
  await page.goto('/d/alt_ed')
  await expect.poll(() => page.evaluate(() => window.__journey?.items.length)).toBe(3)
}
const title = (page: Page, i = 1) => page.evaluate((n) => window.__journey?.items[n]?.slide.title, i)
const template = (page: Page, i = 1) => page.evaluate((n) => window.__journey?.items[n]?.slide.template, i)
const box = async (page: Page, sel: string) => (await page.locator(sel).first().boundingBox())

test('step through alternatives in place, dismiss one and keep another; the strip keeps its numbering and nothing shifts', async ({ page }) => {
  await open(page)
  const bar = page.getByRole('group', { name: 'Alternatives to slide 2' })
  await expect(bar).toContainText('1 of 3')
  await expect(bar).toContainText('Chart')
  await expect(page.locator('[data-alt-chip]')).toHaveText('1/3')
  await expect(page.locator('[data-stack]')).toHaveCount(1)
  await expect(page.locator('[data-alt-rail] i')).toHaveCount(3)
  const stage = await box(page, '[data-frame]'), strip = await box(page, '[aria-label="Slides"]')

  await page.keyboard.press('ArrowDown')
  await expect.poll(() => title(page)).toBe('Revenue by year, ranked')
  await expect(bar).toContainText('2 of 3')
  await expect(bar).toContainText('the same figures, ranked')
  await expect(page.locator('[data-frame]')).toContainText('Revenue by year, ranked')
  await expect(page.locator('[data-strip-thumb]')).toHaveCount(3)
  await expect(page.locator('[data-strip-thumb] > span > b')).toHaveText(['01', '02', '03'])
  expect(await box(page, '[data-frame]')).toEqual(stage)
  expect(await box(page, '[aria-label="Slides"]')).toEqual(strip)
  await page.keyboard.press('ArrowUp')
  await expect.poll(() => title(page)).toBe('Revenue doubled in two years')
  // ← → still move between slides; ↑ ↓ on a slide without alternatives do nothing, and the pill goes.
  await page.keyboard.press('ArrowRight')
  await expect(bar).toHaveCount(0)
  expect(await box(page, '[data-frame]')).toEqual(stage)
  expect(await box(page, '[aria-label="Slides"]')).toEqual(strip)
  await page.keyboard.press('ArrowDown')
  expect(await title(page, 2)).toBe('What comes next')
  await page.keyboard.press('ArrowLeft')
  await expect(bar).toBeVisible()

  // The chip steps down too.
  await page.locator('[data-alt-chip]').click()
  await expect(bar).toContainText('2 of 3')
  await bar.getByRole('button', { name: 'Dismiss' }).click()
  await expect(bar).toContainText('of 2')
  await expect.poll(() => page.evaluate(() => window.__journey?.items[1]?.alts?.others.length)).toBe(1)
  // The table went; the one after it is shown.
  await expect.poll(() => template(page)).toBe('number')
  await bar.getByRole('button', { name: 'Keep' }).click()
  await expect(bar).toHaveCount(0)
  await expect(page.locator('[data-alt-chip]')).toHaveCount(0)
  await expect(page.locator('[data-alt-rail]')).toHaveCount(0)
  expect(await template(page)).toBe('number')
  expect(await page.evaluate(() => window.__journey?.items[1]?.alts)).toBeUndefined()

  // One version for Keep, and restoring the one before brings the alternatives back.
  await pageMenu(page, 'deck', 'Version history')
  const panel = page.getByRole('complementary', { name: 'Versions' })
  await expect(panel).toContainText('Kept: Number')
  await panel.getByRole('button', { name: /Dismissed: Table/ }).click()
  await page.getByRole('button', { name: 'Restore this version' }).click()
  await expect.poll(() => page.evaluate(() => window.__journey?.items[1]?.alts?.others.length)).toBe(1)
  await expect(page.getByRole('group', { name: 'Alternatives to slide 2' })).toContainText('of 2')
})

/* The Alternatives button runs a turn: Jev and the model are stubbed here (the test server has no keys). */
async function models(page: Page, write: (prompt: string) => unknown) {
  await page.route('**/api/health', (r) => r.fulfill({ json: { ok: true, live: true } }))
  await page.route('**/api/jev', (r) => {
    const { questions } = JSON.parse(r.request().postData() ?? '{}') as { questions: Record<string, { criteria: Record<string, string> }> }
    const answers = Object.fromEntries(Object.entries(questions).map(([id, q]) => {
      const keys = Object.keys(q.criteria)
      const probabilities = id === 'template' ? { chart: 0.45, table: 0.35, number: 0.2 } : { [keys[0]]: 0.9 }
      return [id, { choice: id === 'template' ? 'chart' : keys[0], probabilities }]
    }))
    return r.fulfill({ json: { answers } })
  })
  await page.route('**/api/glm', (r) => {
    const body = JSON.parse(r.request().postData() ?? '{}') as { messages: { content?: string }[] }
    const message = write(body.messages.map((m) => m.content ?? '').join('\n'))
    return r.fulfill({ json: { choices: [{ message }] } })
  })
}
const tool = (args: unknown) => ({ role: 'assistant', content: '', tool_calls: [{ id: `c_${Math.random()}`, type: 'function', function: { name: 'write_alternative', arguments: JSON.stringify(args) } }] })

test('Alternatives adds checked alternatives to the open slide; cover-like slides have no button', async ({ page }) => {
  const one = { ...deck, current: 1, items: deck.items.map((it) => ({ ...it, alts: undefined })) }
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('seeded')) return
    localStorage.setItem('smartchart.journey.decks.v1', JSON.stringify({ active: 'alt_ed', decks: { alt_ed: JSON.parse(d) } }))
    sessionStorage.setItem('seeded', '1')
  }, JSON.stringify(one))
  await models(page, (prompt) => /Write it as a table slide/.test(prompt) ? tool({ slide: table, why: 'the same figures, ranked' })
    : /Write it as a number slide/.test(prompt) ? tool({ slide: number, why: 'one figure to remember' }) : { role: 'assistant', content: 'no' })
  await page.goto('/d/alt_ed')
  await expect.poll(() => page.evaluate(() => window.__journey?.items.length)).toBe(3)
  await page.locator('[data-strip-thumb]').nth(0).click()
  await expect(page.getByRole('button', { name: 'Alternatives' })).toHaveCount(0)
  await page.locator('[data-strip-thumb]').nth(1).click()
  // An icon in the bar's panel group, before Comments: no word, never pressed, its key in the tooltip (contracts/ui.md).
  const button = page.getByRole('banner').getByRole('button', { name: 'Alternatives', exact: true })
  await expect(button).toHaveText('')
  await expect(button).not.toHaveAttribute('aria-pressed')
  await expect(button).toHaveAttribute('title', 'Alternatives (A)')
  const order = await page.getByRole('banner').getByRole('button').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label') ?? ''))
  expect(order.indexOf('Alternatives')).toBe(order.indexOf('Comments') - 1)
  await button.click()
  const bar = page.getByRole('group', { name: 'Alternatives to slide 2' })
  await expect(bar).toContainText('1 of', { timeout: 20_000 })
  await expect(bar).toContainText('1 of 3')
  expect(await page.evaluate(() => window.__journey?.items[1]?.alts?.others.map((o) => o.meta.label))).toEqual(['Table', 'Number'])
  expect(await title(page)).toBe('Revenue doubled in two years')
  await expect(page.getByRole('complementary', { name: 'Chat' })).toContainText('Slide 2 now has 3 alternatives')
})

test('the A key with nothing that passes says so and adds no marker', async ({ page }) => {
  const one = { ...deck, current: 1, items: deck.items.map((it) => ({ ...it, alts: undefined })) }
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('seeded')) return
    localStorage.setItem('smartchart.journey.decks.v1', JSON.stringify({ active: 'alt_ed', decks: { alt_ed: JSON.parse(d) } }))
    sessionStorage.setItem('seeded', '1')
  }, JSON.stringify(one))
  await models(page, () => ({ role: 'assistant', content: 'no' }))
  await page.goto('/d/alt_ed')
  await expect.poll(() => page.evaluate(() => window.__journey?.items.length)).toBe(3)
  await page.keyboard.press('a')
  await expect(page.getByText('No alternative fits this slide.').first()).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('[data-alt-chip]')).toHaveCount(0)
  await expect(page.getByRole('group', { name: 'Alternatives to slide 2' })).toHaveCount(0)
})
