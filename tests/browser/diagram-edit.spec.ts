/* A diagram's words typed in place (US3): a click on a label opens a field over it, typing changes that text only,
   and a label made too long is flagged on the slide. */
import { test, expect, type Page } from '@playwright/test'
import type { Slide } from '@/engine/types'
import { diagramTexts, parseDiagram, textOf, type SvgNode } from '@/engine/components/diagram-svg'
import { signInAsDev } from './dev-account'
import { LAYERS } from '../fixtures/diagrams'

signInAsDev()
test.use({ viewport: { width: 1600, height: 1000 } })
const slide: Slide = { template: 'diagram', title: 'Credit decisions hand proposed terms to one system that posts to the ledger', diagram: { svg: LAYERS } }
const deck = { active: 'd1', decks: { d1: { id: 'd1', style: 'consulting', theme: 'ink', accent: null, current: 0, updated: 1, history: [], working: [], messages: [],
  items: [{ id: 'a', slide, status: 'ok', errors: [], warnings: [], checks: [] }] } } }
test.beforeEach(async ({ page }) => {
  await page.addInitScript((d) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('smartchart.journey.decks.v1', JSON.stringify(d)); sessionStorage.setItem('seeded', '1') } }, deck)
})
const open = async (page: Page) => {
  await page.goto('/d/d1'); await page.waitForFunction(() => window.__journey?.items.length); await page.locator('[data-strip-thumb]').first().waitFor()
  await page.keyboard.press('e')
}
const saved = (page: Page): Promise<Slide> => page.evaluate(() => window.__journey?.items[0].slide as Slide)
const label = (page: Page, words: string) => page.locator('[data-editing] svg text', { hasText: words })
/** Every part's coordinates on the page: what typing a label must not move. */
const shapes = (page: Page) => page.evaluate(() => [...document.querySelectorAll('[data-editing] .diagram svg :is(rect, path, line, polyline)')]
  .map((el) => [...el.attributes].filter((a) => a.name !== 'class' && !a.name.startsWith('marker')).map((a) => `${a.name}=${a.value}`).join(' ')))
/** The tree with its editable words emptied. */
const geometry = (svg: string): SvgNode[] => { const n = parseDiagram(svg).nodes; for (const t of diagramTexts(n)) t.children = []; return n }

test('a label typed in place changes that text and nothing else', async ({ page }) => {
  await open(page)
  const before = await shapes(page)
  await label(page, 'Credit drawdown').click()
  const field = page.locator('[data-editing] .dg-edit')
  await expect(field).toBeFocused()
  await expect(field).toHaveText('Credit drawdown')
  // The field sits over the text, in its size.
  const fs = await field.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
  expect(fs).toBeGreaterThan(8)
  for (let i = 0; i < 'drawdown'.length; i++) await page.keyboard.press('Backspace')
  await page.keyboard.type('execution')
  await expect(field).toHaveText('Credit execution')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0)
  const svg = (await saved(page)).diagram?.svg ?? ''
  const texts = diagramTexts(parseDiagram(svg).nodes).map(textOf), was = diagramTexts(parseDiagram(LAYERS).nodes).map(textOf)
  expect(texts.filter((t, i) => t !== was[i])).toEqual(['Credit execution'])
  expect(geometry(svg)).toEqual(geometry(LAYERS))
  await page.keyboard.press('e')
  expect(await shapes(page)).toEqual(before)
  await expect(label(page, 'Credit execution')).toBeVisible()
})

test('a label made too long is flagged on that label', async ({ page }) => {
  await open(page)
  await label(page, 'Contracting').click()
  await page.keyboard.type(' with every term, condition and piece of evidence pinned')
  // Leaving the field redraws the slide from the draft; the check marks the overflowing label.
  await page.locator('[data-editing] [data-path="title"]').click()
  await expect(page.locator('[data-editing] .dg-edit')).toHaveCount(0)
  const flag = page.locator('[title*="text runs"]')
  await expect(flag).toHaveCount(1)
  const [f, t] = await Promise.all([flag.boundingBox(), label(page, 'Contracting with every').boundingBox()])
  expect(f && t && Math.abs(f.x - t.x) < 2).toBe(true)
})
