/* The table space model (engine/slides/table-space.ts) prices a table's notes without drawing it. Held here to the drawn
   slide: it never counts fewer note lines than are drawn (a refusal on the safe side at most one line early), its row
   heights match, and a table the validator passes never runs past the body. */
import { test, expect } from '@playwright/test'
import type { Slide, Table } from '@/engine/types'
import type { LintResult } from '@/dev/fixture'
import { validate } from '@/engine/slides/schema'
import { noteLines, notedRowPx } from '@/engine/slides/table-space'
import { STARTERS } from '@/engine/starters'
import { stressFor } from '../fixtures/stress'

test.use({ viewport: { width: 1920, height: 1080 } })

const title = 'What we do that other SME lenders don’t: [[AI makes the decision at every stage]]'
const lifecycle: Table = {
  columns: [{ label: 'Stage' }, { label: 'Most lenders', muted: true }, { bold: true, label: 'FinBridge' }],
  rows: [
    { cells: [{ icon: 'target', value: 'Marketing' }, { note: 'No model based targeting', value: 'Bought lists' }, { note: 'Targets fast-payback and activation', value: 'Acquisition engine' }] },
    { cells: [{ icon: 'scale', value: 'Origination' }, { note: 'Risk cut-offs, no price/limit elasticity', value: 'Bureau scorecard' }, { note: 'Profitability cut-offs, price & limit optimised together', value: 'NPV decision engine' }] },
    { cells: [{ icon: 'users', value: 'Customer management' }, { note: 'Rules-based', value: 'Periodic reviews' }, { note: 'NPV-based engine, every customer', value: 'Next Best Action' }] },
    { cells: [{ icon: 'database', value: 'Data' }, { note: 'Open Banking at best', value: 'Bureaus, Companies House' }, { note: 'Plus our card & test data', value: 'AI-read web, director network' }] },
  ],
}
const long = 'Profitability cut-offs with price and limit optimised together for every single applicant, each month'
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x))
const variant = (f: (t: Table) => void): Table => { const t = clone(lifecycle); f(t); return t }

const CASES: { name: string; slide: Slide }[] = [
  { name: 'lifecycle with a takeaway', slide: { template: 'table', title, caption: 'SME card lifecycle, most lenders vs FinBridge', takeaway: 'Same three stages as every lender. Different decisions, better data.', table: lifecycle } },
  { name: 'lifecycle, no takeaway', slide: { template: 'table', title, caption: 'SME card lifecycle', table: lifecycle } },
  { name: 'two-line notes', slide: { template: 'table', title, table: variant((t) => t.rows.forEach((r) => { (r.cells[2] as { note: string }).note = long.slice(0, 80) })) } },
  { name: 'three-line notes', slide: { template: 'table', title, table: variant((t) => t.rows.forEach((r) => { (r.cells[2] as { note: string }).note = long })) } },
  { name: 'four columns', slide: { template: 'table', title, table: variant((t) => { t.columns.push({ label: 'Banks' }); t.rows.forEach((r) => r.cells.push({ value: 'Branch scorecard', note: 'Rules and a relationship manager' })) }) } },
  { name: 'beside notes', slide: { template: 'table', title, notesTitle: 'Why it wins', notes: [{ title: 'Better data' }, { title: 'Priced together' }], table: lifecycle } },
  { name: 'short labels', slide: { template: 'table', title, table: variant((t) => t.rows.forEach((r) => { (r.cells[0] as { value: string }).value = 'Cards' })) } },
  { name: 'six rows', slide: { template: 'table', title, table: variant((t) => t.rows.push(clone(t.rows[0]), clone(t.rows[1]))) } },
]
const noted = (s: Slide) => s.template === 'table' && !!s.table?.rows.some((r) => r.cells.some((c) => typeof c === 'object' && c.note))
const ALL = [
  ...CASES,
  ...STARTERS.flatMap((s) => (s.consulting && noted(s.consulting) ? [{ name: `starter ${s.id}`, slide: s.consulting }] : [])),
  ...stressFor('consulting').filter(noted).map(({ name, ...slide }) => ({ name, slide: slide as Slide })),
]

test('the space model matches the drawn table, and a table that validates fits', async ({ page }) => {
  await page.goto('/src/dev/fixture.html')
  await page.waitForFunction(() => window.ready)
  for (const { name, slide } of ALL) {
    const fit = await page.evaluate((s) => (window.lint as (s: Slide, st: 'consulting') => Promise<LintResult>)(s, 'consulting'), slide)
    const drawn = await page.$eval('#frame .tbl', (tbl) => [...tbl.querySelectorAll('tbody tr')].map((tr) => ({
      h: tr.getBoundingClientRect().height,
      lines: [...tr.children].map((td) => { const s = td.querySelector('small'); return s && td.classList.contains('al-text') ? Math.round(s.getBoundingClientRect().height / parseFloat(getComputedStyle(s).lineHeight)) : 0 }),
    })))
    const side = !!(slide.notes?.length || slide.diagram), t = slide.table as Table, model = noteLines(t, side)
    drawn.forEach((row, i) => row.lines.forEach((n, j) => {
      const m = model[i]?.[j] ?? 0
      expect(m >= n && m <= n + 1, `${name}: row ${i} column ${j} note draws ${n} lines, model ${m}`).toBe(true)
      const px = notedRowPx(t, side, i)
      // Rows grow to fill a body with room to spare (L5); a table that overflows draws them at their natural height.
      if (px && model[i].every((k, c) => k === drawn[i].lines[c])) {
        expect(px, `${name}: row ${i} draws ${row.h}px, model ${px}`).toBeLessThan(row.h + 4)
        if (fit.fit.length) expect(Math.abs(px - row.h), `${name}: row ${i} draws ${row.h}px at its natural height, model ${px}`).toBeLessThan(4)
      }
    }))
    if (!validate(slide, 'consulting').errors.length) expect(fit.fit, `${name} validates but does not fit`).toEqual([])
  }
})
