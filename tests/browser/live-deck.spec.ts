/* Live decks (spec 003, US5): the open deck reads its revision every 12 s, so an agent's add_alternatives over MCP shows
   as the marker without a reload, and the slide the maker sees does not change. The server is mocked: after the deck
   opens it moves to revision 2, whose slide carries the alternatives add_alternatives stores. */
import { test, expect } from '@playwright/test'
import starters from '../../src/engine/starters/starters.json' with { type: 'json' }

type S = { template: string; title?: string }
const of = (t: string): S => {
  const s = (starters.slides as { consulting?: S }[]).map((x) => x.consulting).find((x) => x?.template === t)
  if (!s) throw new Error(`no ${t} starter`)
  return s
}
const user = { id: 'u1', email: 'ada@example.com', name: 'Ada', image: null }
const ws = [{ id: 'w1', name: 'Northwind', role: 'owner', personal: false, members: 1, usedAt: 1 }]
const chart = { ...of('chart'), title: 'Revenue doubled in two years' }
const meta = (id: string, axis: string, label: string) => ({ id, axis, label, why: 'w', by: id === 'a_1' ? 'You' : 'Claude Code', trigger: 'agent', at: 1, warnings: [] })
const item = (alts?: unknown) => ({ id: 's1', slide: chart, status: 'ok', errors: [], warnings: [], checks: [], ...(alts ? { alts } : {}) })
const row = (rev: number, it: unknown) => ({ id: 'd1', name: 'Revenue', named: true, updated: 100 + rev, rev, role: 'owner',
  data: { id: 'd1', style: 'consulting', theme: 'ink', accent: null, current: 0, updated: 100 + rev, items: [it], history: [], working: [], messages: [] }, chat: null })

test('an agent\'s alternatives reach the open deck within 15 s; the shown slide is unchanged', async ({ page }) => {
  let server = row(1, item())
  const events: unknown[] = []
  await page.addInitScript((u) => localStorage.setItem('occam.account.v1', JSON.stringify(u)), user)
  await page.route('**/api/auth/get-session', (r) => r.fulfill({ json: { user, session: {} } }))
  await page.route('**/api/health', (r) => r.fulfill({ json: { live: false } }))
  await page.route('**/api/docs**', (r) => r.fulfill({ json: [] }))
  await page.route('**/api/pages**', (r) => r.fulfill({ json: [{ kind: 'deck', id: 'd1', name: 'Revenue', updated: 100, slides: 1, parent: null, sortKey: null }] }))
  await page.route('**/api/workspaces**', (r) => (r.request().method() === 'PUT' ? r.fulfill({ status: 204, body: '' }) : r.fulfill({ json: ws })))
  await page.route('**/api/decks**', (r) => {
    const q = new URL(r.request().url()).searchParams
    if (r.request().method() === 'PUT') return r.fulfill({ status: 409, json: { error: 'stale' } })
    if (q.has('rev')) return r.fulfill({ json: { rev: server.rev, presence: {} } })
    if (q.has('events')) return r.fulfill({ json: events })
    if (q.has('id')) return r.fulfill({ json: server })
    return r.fulfill({ json: [{ id: 'd1', name: 'Revenue', updated: 100, slides: 1, style: 'consulting', theme: 'ink', accent: null, first: null }] })
  })
  await page.goto('/d/d1')
  await expect.poll(() => page.evaluate(() => window.__journey?.items[0]?.slide.title)).toBe(chart.title)
  await expect(page.locator('[data-alt-chip]')).toHaveCount(0)

  // An agent adds two alternatives over MCP: revision 2, the same slide shown.
  server = row(2, item({ shown: meta('a_1', 'original', 'Chart'), others: [{ meta: meta('a_2', 'form', 'Table'), slide: { ...of('table'), title: 'Revenue by year' } }, { meta: meta('a_3', 'form', 'Number'), slide: of('number') }] }))
  events.push({ rev: 2, by: 'Claude Code', slideId: 's1', what: 'updated' })

  await expect(page.locator('[data-alt-chip]')).toHaveText('1/3', { timeout: 15_000 })
  expect(await page.evaluate(() => window.__journey?.items[0]?.slide.title)).toBe(chart.title)
  await expect(page.getByRole('group', { name: 'Alternatives to slide 1' })).toContainText('Chart')
})
