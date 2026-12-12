/* Line-count lock (spec 4.1): every leaf text element of every starter (locked from the 788f4d7 examples), in both styles on Ink, keeps its
   number of lines. WRITE_LINES=1 records tests/fixtures/example-lines.json; otherwise the test compares. */
import { test, expect } from '@playwright/test'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { STARTERS } from '@/engine/starters'

const FILE = fileURLToPath(new URL('../fixtures/example-lines.json', import.meta.url))
type Lines = Record<string, number[]>[]
test.use({ viewport: { width: 1920, height: 1080 } })

test('example line counts are locked', async ({ page }) => {
  const got: Lines = []
  for (let i = 0; i < STARTERS.length; i++) {
    got[i] = {}
    for (const style of ['consulting', 'pitch'] as const) {
      // A starter with no version in this style (Them vs us in pitch) has no lines to lock.
      if (!STARTERS[i][style]) { got[i][style] = []; continue }
      await page.goto(`/src/dev/review.html?style=${style}&full=1&only=${i}`)
      await page.waitForFunction(() => window.__fit)
      got[i][style] = await page.$eval('.frame .slide', (slide) => {
        const k = slide.getBoundingClientRect().width / 1920
        return [...slide.querySelectorAll('*')]
          .filter((el) => !el.children.length && el.textContent?.trim())
          // An inline run (a highlight inside a title) counts its line boxes: its height is the face's ascent plus
          // descent per line, taller than the line height in faces with tall metrics (Mona Sans).
          .map((el) => getComputedStyle(el).display === 'inline'
            ? new Set([...el.getClientRects()].map((r) => Math.round(r.top))).size
            : Math.round(el.getBoundingClientRect().height / k / parseFloat(getComputedStyle(el).lineHeight)))
      })
    }
  }
  // ONLY=<id,id> re-locks just those starters (a deliberate structure change); everything else stays as locked.
  const only = process.env.ONLY?.split(',')
  if (process.env.WRITE_LINES) {
    // A new starter has no lock yet, so it is written whatever ONLY names.
    const prev = only ? (JSON.parse(readFileSync(FILE, 'utf8')) as Lines) : []
    const next = only ? got.map((g, i) => (only.includes(STARTERS[i].id) || prev[i] === undefined ? g : prev[i])) : got
    writeFileSync(FILE, JSON.stringify(next, null, 1)); return
  }
  expect(existsSync(FILE), 'run with WRITE_LINES=1 first').toBe(true)
  const locked = JSON.parse(readFileSync(FILE, 'utf8')) as Lines
  got.forEach((g, i) => expect(g, STARTERS[i].id).toEqual(locked[i]))
})
