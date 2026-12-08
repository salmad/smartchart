import { describe, expect, it } from 'vitest'
import { pivotBody, pivotResult, type PivotResult } from '../../src/engine/roadmaps/pivot'
import type { MemberLite, Pivot } from '../../src/engine/roadmaps/types'
import type { Chip } from '../../src/engine/roadmaps/view'
import { DOC_LIMITS } from '../../src/engine/docs/validate'
import { validate, validateComponent } from '../../src/engine/slides/schema'
import { INVESTORS_STATE } from '../fixtures/tables'

const MEMBERS: MemberLite[] = [
  { id: 'ann', name: 'Ann Lee', email: 'ann@example.com' },
  { id: 'bob', name: 'Bob Roy', email: 'bob@example.com' },
]
const NOT_PASSED: Chip = { on: 'field', field: 'fld_stage', is: false, values: ['passed'] }
const base: Pivot = { id: 'pv_1', name: 'Pipeline by stage', rows: { column: 'fld_stage' }, split: null, value: { op: 'sum', field: 'fld_cheque' }, chips: [NOT_PASSED], form: 'chart' }
const result = (p: Partial<Pivot> = {}): PivotResult => {
  const r = pivotResult(INVESTORS_STATE, { ...base, ...p }, MEMBERS, '2026-12-06')
  if ('broken' in r) throw new Error(r.broken)
  return r
}
const errors = (template: 'chart' | 'table' | 'number', body: object) => [
  ...validate({ template, ...(template === 'number' ? {} : { title: 'The pipeline is £8.8m across six stages, led by diligence and term sheets' }), ...body }, 'consulting').errors,
  ...validateComponent(template, body, 'consulting', DOC_LIMITS).errors,
]

describe('pivotBody', () => {
  it('chart: bars, one series without a split, auto mark, stacking and focus, the unit as format', () => {
    const body = pivotBody(result(), 'chart', base.name)
    expect(body).toEqual({
      focus: 'auto',
      chart: {
        kind: 'bars',
        categories: ['Intro', 'Pitched', 'DD', 'Term sheet', 'Committed', 'No stage'],
        series: [{ name: 'Cheque', values: [0.75, 1.75, 2, 2, 1.25, 1.05], mark: 'auto' }],
        stacking: 'auto',
        format: '£{v}m',
      },
    })
    expect(errors('chart', body)).toEqual([])
  })

  it('chart: one series per split value', () => {
    const body = pivotBody(result({ value: { op: 'count' }, split: { column: 'fld_owner' }, chips: [] }), 'chart', 'Cheques by owner')
    if (!('chart' in body)) throw new Error('not a chart')
    expect(body.chart.series.map((s) => s.name)).toEqual(['Ann Lee', 'Bob Roy'])
    expect(body.chart.series[1].values).toEqual([1, 1, 0, 1, 1, 0, 1])
    expect(body.chart.format).toBe('{v}')
    expect(errors('chart', body)).toEqual([])
  })

  it('table: the label column, the value, a Total row, and focus left to the rules', () => {
    const body = pivotBody(result(), 'table', base.name)
    expect(body).toEqual({
      focus: 'auto',
      table: {
        columns: [{ label: 'Stage' }, { label: 'Cheque' }],
        rows: [
          { cells: ['Intro', '£0.8m'] },
          { cells: ['Pitched', '£1.8m'] },
          { cells: ['DD', '£2m'] },
          { cells: ['Term sheet', '£2m'] },
          { cells: ['Committed', '£1.3m'] },
          { cells: ['No stage', '£1.1m'] },
          { cells: ['Total', '£8.8m'], style: 'total' },
        ],
      },
    })
    expect(errors('table', body)).toEqual([])
  })

  it('table with a split: a column per split value and a Total column', () => {
    const body = pivotBody(result({ value: { op: 'count' }, split: { column: 'fld_owner' }, chips: [] }), 'table', 'Cheques by owner')
    if (!('table' in body)) throw new Error('not a table')
    expect(body.table.columns.map((c) => c.label)).toEqual(['Stage', 'Ann Lee', 'Bob Roy', 'Total'])
    expect(body.table.rows[2]).toEqual({ cells: ['DD', '2', '0', '2'] })
    expect(body.table.rows.at(-1)).toEqual({ cells: ['Total', '7', '5', '12'], style: 'total' })
    expect(errors('table', body)).toEqual([])
  })

  it('number: the formatted total, the pivot name as caption', () => {
    const body = pivotBody(result({ rows: null, form: 'number' }), 'number', 'Pipeline')
    expect(body).toEqual({ number: { value: '£8.8m', caption: 'Pipeline' } })
    expect(errors('number', body)).toEqual([])
  })
})
