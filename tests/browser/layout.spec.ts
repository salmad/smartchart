/* The editor gives the slide the room: the decks start hidden on a laptop, the agent and the inspectors share one slot
   on the right, and E does not move the slide. On a phone, Present and the avatar sit at the right edge. */
import { test, expect, type Page } from '@playwright/test'
import { signInAsDev } from './dev-account'

signInAsDev()

const COVER = { template: 'cover', title: 'Acme', subtitle: 'Cards for small businesses.' }
async function open(page: Page, width: number, height = 900) {
  await page.setViewportSize({ width, height })
  await page.route('**/api/health', (r) => r.fulfill({ json: { live: false } }))
  await page.goto('/new')
  await page.waitForFunction(() => window.__journey)
  await page.waitForFunction(() => window.__journey?.booted)
  await page.evaluate((s) => window.__journey?.load(s as never, 'consulting'), [COVER, { ...COVER, title: 'Second' }])
  await expect(page.locator('[data-strip-thumb]')).toHaveCount(2)
}
const decks = (page: Page) => page.getByRole('navigation', { name: 'Workspace' })

test('the agent is docked right; comments take its place without moving the slide, and the agent button brings it back', async ({ page }) => {
  await open(page, 1440)
  await expect(decks(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Show the sidebar' }).click()
  await expect(decks(page)).toBeVisible()
  const chat = page.getByRole('complementary', { name: 'Chat' })
  if (!(await chat.isVisible())) await page.getByRole('button', { name: 'Show the agent' }).click()
  await expect(chat).toBeVisible()
  const slide = page.locator('main .aspect-video').first()
  // It slides in from the right: measured once it has landed.
  await expect.poll(() => chat.evaluate((e) => e.getBoundingClientRect().right)).toBe(1440)
  const before = await slide.evaluate((e) => e.getBoundingClientRect().left)
  await page.getByRole('button', { name: /^Comments/ }).click()
  await expect(page.getByRole('complementary', { name: /^Comments on slide/ })).toBeVisible()
  await expect(chat).toBeHidden()
  await expect(decks(page)).toBeVisible()
  expect(await slide.evaluate((e) => e.getBoundingClientRect().left)).toBe(before)
  await page.getByRole('button', { name: 'Show the agent' }).click()
  await expect(page.getByRole('complementary', { name: /^Comments on slide/ })).toHaveCount(0)
  await expect(chat).toBeVisible()
})

test('a wide window opens with the decks, and keeps them beside a panel', async ({ page }) => {
  await open(page, 1600)
  await expect(decks(page)).toBeVisible()
  await page.getByRole('button', { name: /^Comments/ }).click()
  await expect(decks(page)).toBeVisible()
})

test('E edits the slide where it stands', async ({ page }) => {
  await open(page, 1440)
  const top = () => page.locator('main .aspect-video').first().evaluate((e) => e.getBoundingClientRect().top)
  const before = await top()
  await page.keyboard.press('e')
  await expect(page.getByRole('button', { name: 'Discard' })).toBeVisible()
  expect(await top()).toBe(before)
})

test('on a phone, Present and the avatar sit at the right edge', async ({ page }) => {
  await open(page, 390, 844)
  const right = await page.getByRole('button', { name: 'Present' }).evaluate((e) => e.parentElement?.getBoundingClientRect().right ?? 0)
  expect(right).toBeGreaterThan(390 - 20)
})

test('on a phone, the sidebar and agent toggles open the workspace and chat', async ({ page }) => {
  await open(page, 390, 844)
  await expect(decks(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Show the sidebar' }).click()
  await expect(decks(page)).toBeVisible()
  // The backdrop fills the screen under the sidebar: tap the strip the sidebar leaves uncovered, as a person would.
  await page.getByRole('button', { name: 'Close the sidebar' }).click({ position: { x: 380, y: 420 } })
  await expect(decks(page)).toHaveCount(0)
  if (await page.getByRole('button', { name: 'Hide the agent' }).isVisible()) await page.getByRole('button', { name: 'Hide the agent' }).click()
  await expect(page.getByRole('complementary', { name: 'Chat' })).toBeHidden()
  await page.getByRole('button', { name: 'Show the agent' }).click()
  await expect(page.getByRole('complementary', { name: 'Chat' })).toBeVisible()
})

// Spec 004: a sidebar left open on a laptop does not trap a phone, and the bar's controls never overlap.
test('on a phone, a sidebar saved open starts closed, closes on a tap over the agent, and keeps the laptop choice', async ({ page }) => {
  await page.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('smartchart.decksOpen', '1'); localStorage.setItem('smartchart.chatOpen', '1'); sessionStorage.setItem('seeded', '1') } })
  await open(page, 375, 812)
  await expect(decks(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Show the sidebar' }).click()
  await expect(decks(page)).toBeVisible()
  // Where the agent's sheet is: the backdrop is on top, so the tap closes the sidebar.
  await page.mouse.click(360, 700)
  await expect(decks(page)).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('smartchart.decksOpen'))).toBe('1')
})

test('on a phone, no two controls in the bar overlap', async ({ page }) => {
  await open(page, 375, 812)
  const boxes = await page.locator('header').first().evaluate((h) => [...h.querySelectorAll('button, a')]
    .map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0).map((r) => [r.left, r.right]))
  boxes.sort((a, b) => a[0] - b[0])
  for (let i = 1; i < boxes.length; i++) expect(boxes[i][0]).toBeGreaterThanOrEqual(boxes[i - 1][1] - 0.5)
  expect(boxes.at(-1)?.[1] ?? 0).toBeLessThanOrEqual(375)
})
