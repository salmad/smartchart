/* The room sees one slide (spec 003, US3): with slide 2 showing its third alternative, present mode, the presenter view
   and the PDF show that alternative only, with no marker. Share links and viewers are covered in
   tests/unit/api-workspaces.test.ts (the server never sends them the others). */
import { test, expect, type Page } from '@playwright/test'
import { signInAsDev } from './dev-account'

signInAsDev()
const section = (title: string) => ({ template: 'section', title })
const meta = (id: string, axis: string, label: string) => ({ id, axis, label, why: `why ${label}`, by: 'Occam', trigger: 'asked', at: 1, warnings: [] })
const deck = { id: 'alt_room', style: 'consulting', theme: 'ink', accent: null, current: 1, updated: 2000, history: [], working: [], messages: [],
  items: [
    { id: 's1', slide: section('First slide'), status: 'ok', errors: [], warnings: [], checks: [] },
    { id: 's2', slide: section('Third way'), status: 'ok', errors: [], warnings: [], checks: [], alts: {
      shown: meta('a_3', 'form', 'Chapter divider'),
      others: [{ meta: meta('a_1', 'original', 'Chapter divider'), slide: section('First way') }, { meta: meta('a_2', 'form', 'Chapter divider'), slide: section('Second way') }] } },
    { id: 's3', slide: section('Last slide'), status: 'ok', errors: [], warnings: [], checks: [] },
  ] }

async function open(page: Page) {
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('seeded')) return
    localStorage.setItem('smartchart.journey.decks.v1', JSON.stringify({ active: 'alt_room', decks: { alt_room: JSON.parse(d) } }))
    sessionStorage.setItem('seeded', '1')
  }, JSON.stringify(deck))
  await page.goto('/d/alt_room')
  await expect.poll(() => page.evaluate(() => window.__journey?.items.length)).toBe(3)
}

test('present, the presenter view and the PDF show the selected alternative only, with no marker', async ({ page, context }) => {
  await open(page)
  await page.locator('[data-strip-thumb]').nth(1).click()
  const opened = context.waitForEvent('page')
  await page.keyboard.press('f')
  const show = await opened
  await expect(show.locator('.slide')).toContainText('Third way')
  await expect(show.getByText(/\d+ of \d+|\d+\/\d+/)).toHaveCount(0)
  await expect(show.locator('[data-alternatives]')).toHaveCount(0)
  const presenterOpened = context.waitForEvent('page')
  await show.keyboard.press('p')
  const presenter = await presenterOpened
  await presenter.waitForLoadState()
  await expect(presenter.locator('.slide').first()).toContainText('Third way')
  await expect(presenter.getByText(/First way|Second way/)).toHaveCount(0)
  await presenter.close()
  await show.close()

  await page.evaluate(() => { window.print = () => undefined })
  await page.getByRole('button', { name: 'Deck menu' }).click()
  await page.getByRole('menuitem', { name: 'Download' }).hover()
  await page.getByRole('menuitem', { name: /^PDF/ }).click()
  const pages = page.locator('.print-deck .print-slide')
  await expect(pages).toHaveCount(3)
  await expect(pages.nth(1)).toContainText('Third way')
  await expect(page.locator('.print-deck')).not.toContainText(/First way|Second way/)
  await expect(page.locator('.print-deck [data-alternatives]')).toHaveCount(0)
})
