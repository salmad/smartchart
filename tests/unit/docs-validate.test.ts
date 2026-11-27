/* Doc validation: every figure through the slide schema (doc limits), plus the doc's own rules. */
import { test, expect } from 'vitest'
import { validateDoc } from '@/engine/docs/validate'
import { validate } from '@/engine/slides/schema'
import { STARTERS } from '@/engine/starters'
import type { Doc, FigureBody } from '@/engine/docs/types'
import type { Slide, Table } from '@/engine/types'

/** A starter slide as a figure body: its frame fields dropped. */
const bodyOf = (id: string): FigureBody => {
  const { template: _t, title: _ti, kicker: _k, subtitle: _s, ...body } = STARTERS.find((s) => s.id === id)?.consulting as Slide
  return body
}
const doc = (blocks: Doc['blocks'], title = 'T'): Doc => ({ title, blocks })
const rows = (n: number): Table['rows'] => Array.from({ length: n }, (_, i) => ({ cells: [`Country ${i + 1}`, 'Licensed'] }))

test('a valid doc has no errors', () => {
  const r = validateDoc(doc([
    { type: 'heading', level: 2, id: 'growth', text: 'Growth' },
    { type: 'figure', kind: 'chart', id: 'rev', body: bodyOf('chart-notes') },
    { type: 'figure', kind: 'callout', id: 'c', body: { tone: 'decision', text: 'We launch in **Ireland** first.' } },
  ]))
  expect(r.errors).toEqual([])
})

test('figure errors carry the figure id', () => {
  const columns = Array.from({ length: 13 }, (_, i) => ({ label: `C${i}` }))
  const r = validateDoc(doc([{ type: 'figure', kind: 'table', id: 'cmp', body: { table: { columns, rows: [{ cells: columns.map(() => 'x') }] } } }]))
  expect(r.errors.some((e) => e.startsWith('#cmp.table.columns'))).toBe(true)
})

test('relaxed validation keeps Save unblocked', () => {
  const table = { columns: [{ label: 'Country' }, { label: 'Status' }], rows: rows(201) }
  const strict = validateDoc(doc([{ type: 'figure', kind: 'table', id: 'reg', body: { table } }]))
  expect(strict.errors.join(' ')).toMatch(/#reg\.table/)
  const relaxed = validateDoc(doc([{ type: 'figure', kind: 'table', id: 'reg', body: { table } }]), { strict: false })
  expect(relaxed.errors).toEqual([])
  expect(relaxed.warnings.join(' ')).toMatch(/#reg\.table/)
})

test('a doc table takes 200 rows, a slide table 8', () => {
  const table = { columns: [{ label: 'Country' }, { label: 'Status' }], rows: rows(40) }
  const r = validateDoc(doc([{ type: 'figure', kind: 'table', id: 'reg', body: { caption: 'Regulation by country', table } }]))
  expect(r.errors).toEqual([])
  expect(validate({ template: 'table', kicker: 'K', title: 'Twelve markets regulate SME credit cards in four different ways', table }).errors.join(' ')).toMatch(/at most 8/)
  const over = validateDoc(doc([{ type: 'figure', kind: 'table', id: 'reg', body: { table: { ...table, rows: rows(201) } } }]))
  expect(over.errors.join(' ')).toMatch(/#reg\.table/)
})

test('a 40 × 9 doc table with one long cell has no errors, and warns about its width and the cell', () => {
  const columns = Array.from({ length: 9 }, (_, i) => ({ label: `Col ${i + 1}` }))
  const rows = Array.from({ length: 40 }, (_, i) => ({ cells: columns.map((_, j) => (j === 0 ? `Market ${i + 1}` : `${i * j}`)) }))
  rows[3].cells[2] = 'x'.repeat(120)
  const r = validateDoc(doc([{ type: 'figure', kind: 'table', id: 'wide', body: { caption: 'Forty markets on nine measures', source: 'Occam research', table: { columns, rows } } }]))
  expect(r.errors).toEqual([])
  expect(r.warnings.join(' ')).toMatch(/9 columns; it scrolls sideways/)
  expect(r.warnings.join(' ')).toMatch(/rows\[3\]\.cells\[2\]: 120 characters/)
})

test('caption is allowed on any figure', () => {
  const r = validateDoc(doc([{ type: 'figure', kind: 'cards', id: 'sw', body: { caption: 'Why SMEs switch', ...bodyOf('cards-icon') } }]))
  expect(r.errors.filter((e) => /not a field/.test(e))).toEqual([])
})

test('title, duplicate ids and dead links', () => {
  const r = validateDoc(doc([
    { type: 'heading', level: 2, id: 'a', text: 'A' },
    { type: 'heading', level: 2, id: 'a', text: 'A again' },
    { type: 'paragraph', text: 'See [the chart](#nowhere).' },
  ], ''))
  expect(r.errors).toContain('title: required. The doc\'s title, in the front matter.')
  expect(r.errors).toContain('#a: used by more than one heading or figure.')
  expect(r.warnings).toContain('link #nowhere: no heading or figure has this id.')
})

test('callouts are checked', () => {
  const r = validateDoc(doc([{ type: 'figure', kind: 'callout', id: 'c', body: { tone: 'urgent' as 'risk', text: 'x' } }]))
  expect(r.errors.some((e) => e.startsWith('#c.tone'))).toBe(true)
})

test('theme and accent are checked', () => {
  const r = validateDoc({ ...doc([]), theme: 'neon' as 'ink', accent: 'blue' })
  expect(r.errors.some((e) => e.startsWith('theme:'))).toBe(true)
  expect(r.errors.some((e) => e.startsWith('accent:'))).toBe(true)
})
