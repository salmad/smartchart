/* The side column of a ⅔·⅓ slide: notes or a diagram, on the right or (a diagram) on the left. */
import { test, expect } from 'vitest'
import { slideHTML } from '@/engine/slides/render'
import { MENU, upgrade, validate } from '@/engine/slides/schema'
import { applyPatch } from '@/engine/agent/patch'
import { getAt } from '@/engine/slides/edit'
import { DIAGRAM_FRAMES } from '@/engine/components/diagram-frames'
import type { Slide, Style } from '@/engine/types'
import { LAYERS } from '../fixtures/diagrams'

const CTX = { page: 1, section: 0, kicker: '', footer: '' }
const html = (s: object, style: Style = 'consulting') => slideHTML(s as Slide, CTX, { style, theme: 'ink' })
const errs = (s: object, style: Style = 'consulting') => validate(s, style).errors
const warns = (s: object, style: Style = 'consulting') => validate(s, style).warnings

import { TABLE_DIAGRAM as S3, HEAT_GRID as S4 } from '../fixtures/side-diagram-slides'

test('a table with a diagram renders split, the diagram in the side column at the side frame, and no notes', () => {
  const h = html(S3), f = DIAGRAM_FRAMES.consulting
  expect(h).toContain('class="slide t-table v-split ')
  expect(h).toMatch(/<div class="split with-table [^"]*">.*<div class="main">.*<\/div><div class="diagram"><svg /s)
  expect(h).not.toContain('class="notes"')
  // A caption and a heading share the head row; the takeaway takes its own height.
  expect(h).toContain(`viewBox="0 0 ${f.side.w} ${f.side.h - f.caption - f.takeaway}"`)
  expect(h).toContain('data-path="diagram.text[0]"')
})

test('diagramSide left renders split-flip, the split marked flip', () => {
  const h = html(S4)
  expect(h).toContain('class="slide t-table v-split-flip ')
  expect(h).toMatch(/<div class="split with-table flip [^"]*">/)
})

test('a chart takes no diagram beside it (its card is at its token budget)', () => {
  const s = { template: 'chart', title: 'Spend grows four times by year 4', notesTitle: 'How spend is built', diagram: { svg: LAYERS },
    chart: { categories: ['Y1', 'Y2', 'Y3', 'Y4'], format: '£{v}m', series: [{ name: 'Spend', mark: 'bar', color: 'focus', values: [1, 2, 3, 4] }] } }
  expect(errs(s).some((e) => e.startsWith('diagram:') && /not a field/.test(e))).toBe(true)
})

test('the gallery side-diagram slides validate clean in both styles', async () => {
  const starters = (await import('../../src/engine/starters/starters.json', { with: { type: 'json' } })).default
  for (const id of ['table-flow', 'heat-grid']) for (const st of ['consulting', 'pitch'] as const) {
    const s = starters.slides.find((x) => x.id === id)?.[st]
    expect(validate(s, st), `${id} ${st}`).toEqual({ errors: [], warnings: [] })
  }
})

test('notes and a diagram together is an error; diagramSide needs a diagram; a diagram in consulting wants its heading', () => {
  expect(errs({ ...S3, notes: [{ title: 'a' }, { title: 'b' }, { title: 'c' }] }).some((e) => /notes or a diagram/.test(e))).toBe(true)
  const { diagram: _d, ...noDiagram } = S3
  expect(errs({ ...noDiagram, diagramSide: 'left' }).some((e) => e.startsWith('diagramSide'))).toBe(true)
  const { notesTitle: _n, ...noHead } = S3
  expect(warns(noHead).some((w) => w.startsWith('notesTitle'))).toBe(true)
})

test('a side diagram is checked like any diagram: bad SVG is an error at diagram.svg, geometry a warning in the side frame', () => {
  expect(errs({ ...S3, diagram: { svg: '<script/>' } }).join(' ')).toContain('diagram.svg: <script> is not allowed')
  // LAYERS is drawn 1664 wide: in the 525px side column it runs outside the frame.
  expect(warns({ ...S3, diagram: { svg: LAYERS } }).some((w) => w.startsWith('diagram: ') && /outside the frame \(525×/.test(w))).toBe(true)
})

test('a side diagram\'s label is edited in place through diagram.text[i]', () => {
  const r = applyPatch(S3 as unknown as Slide, { 'diagram.text[0]': 'From the form' })
  expect(r.errors).toBeUndefined()
  const s = r.slide as Slide
  expect(getAt(s, 'diagram.text[0]')).toBe('From the form')
  expect(s.diagram?.svg.replace('From the form', 'From the sign-up')).toBe(S3.diagram.svg)
})

test('a saved flow is dropped on load; the table stays', () => {
  const old = { ...S3, flowSide: 'left', flow: { tiers: [{ boxes: [{ text: 'In' }] }, { boxes: [{ text: 'Out' }] }] } } as unknown as Slide
  const { diagram: _d, ...noDiagram } = old
  const up = upgrade(noDiagram as Slide) as Slide & { flow?: unknown; flowSide?: unknown }
  expect(up.flow).toBeUndefined(); expect(up.flowSide).toBeUndefined()
  expect(up.table).toEqual(S3.table)
  expect(MENU.table.variant(up)).toBe('full')
})

test('a table takes a 6th column only when every cell after the first is a short figure, beside a side column or not', () => {
  const { diagram: _d, diagramSide: _s, notesTitle: _n, ...full } = S4
  expect(errs(full)).toEqual([])
  const wordy = { ...full, table: { ...full.table, rows: full.table.rows.map((r, i) => (i === 0 ? { cells: [r.cells[0], 'far too long', ...r.cells.slice(2)] } : r)) } }
  expect(errs(wordy).some((e) => e.startsWith('table.columns: 6 columns') && /8 characters/.test(e))).toBe(true)
})

test('beside a diagram or notes a table takes 6 columns when every cell after the first is at most 8 characters, else 4', () => {
  expect(errs(S4).some((e) => /columns/.test(e))).toBe(false)
  const wide = { ...S4, table: { ...S4.table, rows: S4.table.rows.map((r, i) => (i === 0 ? { cells: [r.cells[0], 'far too long', ...r.cells.slice(2)] } : r)) } }
  expect(errs(wide).some((e) => e.startsWith('table.columns: 6 columns') && /beside a diagram/.test(e))).toBe(true)
})

/* The divider between the columns: a line on every split and pair slide (CSS), and an arrow where the left produces
   the right: a diagram on the left, or a pair with link "arrow". */
const ARROW = '<span class="divider-arrow" aria-hidden="true">'
test('a split with a diagram on the left draws the arrow in the exhibit column; a diagram on the right or notes do not', () => {
  expect(html(S4).match(new RegExp(ARROW, 'g'))?.length).toBe(1)
  expect(html(S4)).toMatch(/<div class="main"><span class="divider-arrow"/)
  expect(html(S3)).not.toContain(ARROW)
})

test('a pair with link arrow draws one, in its first half; without it none', async () => {
  const bars = { categories: ['2024', '2025'], format: '£{v}m', series: [{ name: 'A', mark: 'bar', color: 'neutral', values: [1, 2] }] }
  const p = { template: 'pair', title: 'Spend in, share out: the market grows while Acme takes its share', halves: [{ caption: 'Market · £bn', chart: bars }, { caption: 'Share · %', chart: { ...bars, series: [{ ...bars.series[0], color: 'focus' }] } }] }
  expect(errs({ ...p, link: 'arrow' })).toEqual([])
  expect(html({ ...p, link: 'arrow' })).toMatch(/<div class="half"[^>]*data-grid="0">.*?<span class="divider-arrow"/s)
  expect(html(p)).not.toContain(ARROW)
  expect(errs({ ...p, link: 'line' }).some((e) => e.startsWith('link'))).toBe(true)
})
