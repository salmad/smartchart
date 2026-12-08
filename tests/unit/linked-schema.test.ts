/* Where `from` may be written (contracts/linked-figure.md): chart, table and number slides and doc figures, in the shape
   data-model.md gives LinkedFrom; refused elsewhere; ignored by rendering. (tasks.md T044) */
import { describe, expect, it } from 'vitest'
import { validate, validateComponent } from '../../src/engine/slides/schema'
import { validateDoc, DOC_LIMITS } from '../../src/engine/docs/validate'
import { figureHTML } from '../../src/engine/docs/figure'
import { slideHTML } from '../../src/engine/slides/render'
import type { FigureBlock } from '../../src/engine/docs/types'
import type { Slide } from '../../src/engine/types'

const AT = '2026-12-03T09:00:00.000Z'
const from = (form: 'chart' | 'table' | 'number', more: object = {}) => ({ table: 'rm_abc', pivot: 'pv_stage', form, at: AT, ...more })
const TITLE = 'The pipeline is £8.8m across six stages, led by diligence and term sheets'
const BODIES = {
  chart: { chart: { kind: 'bars', categories: ['Intro', 'DD'], series: [{ name: 'Cheque', values: [0.75, 2], mark: 'auto' }], stacking: 'auto', format: '£{v}m' }, source: 'CRM' },
  table: { table: { columns: [{ label: 'Stage' }, { label: 'Cheque' }], rows: [{ cells: ['DD', '£2m'] }, { cells: ['Total', '£2m'], style: 'total' }] }, source: 'CRM' },
  number: { number: { value: '£8.8m', caption: 'Pipeline' }, source: 'CRM' },
} as const
const ONLY = '`from`: only chart, table and number figures can be linked to a table.'

describe('from on slides and doc figures', () => {
  for (const kind of ['chart', 'table', 'number'] as const) {
    it(`${kind}: accepted with a matching form, on a slide and as a doc figure`, () => {
      const slide = { template: kind, ...(kind === 'number' ? {} : { title: TITLE }), ...BODIES[kind], from: from(kind) }
      expect(validate(slide, 'consulting').errors).toEqual([])
      expect(validateComponent(kind, { ...BODIES[kind], from: from(kind, { changed: [{ label: 'DD', from: '£1m', to: '£2m' }], more: 2, dropped: ['the highlight on Seed'] }) }, 'consulting', DOC_LIMITS).errors).toEqual([])
    })
  }

  it('refuses a form that does not match, and a malformed link', () => {
    expect(validate({ template: 'chart', title: TITLE, ...BODIES.chart, from: from('table') }).errors).toEqual(['from.form: "table" on a chart; a link fills the figure it is on: chart.'])
    const bad = validateComponent('number', { ...BODIES.number, from: { table: '', pivot: 'pv_stage', form: 'number', at: 'yesterday', changed: 'lots' } }, 'consulting', DOC_LIMITS).errors
    expect(bad).toEqual(['from.table: required, a table id.', 'from.at: an ISO time.', 'from.changed: a list of { label, from, to }.'])
    expect(validate({ template: 'chart', title: TITLE, ...BODIES.chart, from: from('chart', { extra: 1 }) }).errors).toEqual(['from.extra: not part of a link. Allowed: table, pivot, form, at, changed, more, dropped.'])
  })

  it('is refused on every other template and figure kind', () => {
    expect(validate({ template: 'cards', title: TITLE, cards: [{ title: 'A' }, { title: 'B' }], from: from('chart') }).errors).toContain(ONLY)
    expect(validateComponent('steps', { steps: [{ when: 'Q1', title: 'A', text: 'B' }], from: from('chart') }, 'consulting', DOC_LIMITS).errors).toContain(ONLY)
    const doc = { title: 'Update', blocks: [{ type: 'figure' as const, kind: 'callout' as const, id: 'f1', body: { tone: 'note' as const, text: 'Hi', from: from('chart') } }] }
    expect(validateDoc(doc as never).errors).toContain(`#f1.${ONLY}`)
  })

  it('rendering ignores from', () => {
    const fig = (body: object): FigureBlock => ({ type: 'figure', kind: 'chart', id: 'f1', body })
    expect(figureHTML(fig({ ...BODIES.chart, from: from('chart', { changed: [{ label: 'DD', from: '£1m', to: '£2m' }] }) }), 'paper')).toBe(figureHTML(fig(BODIES.chart), 'paper'))
    const slide = { template: 'chart', title: TITLE, ...BODIES.chart } as unknown as Slide
    const ctx = { page: 2, section: 0, kicker: '', footer: 'Acme' }, deck = { style: 'consulting' as const, theme: 'paper' as const }
    expect(slideHTML({ ...slide, from: from('chart') } as Slide, ctx, deck)).toBe(slideHTML(slide, ctx, deck))
  })
})
