import { describe, expect, it } from 'vitest'
import { checkPivot, draftPivot, pivotColumns, pivotResult, type PivotResult } from '../../src/engine/roadmaps/pivot'
import type { MemberLite, Pivot, RoadmapState } from '../../src/engine/roadmaps/types'
import type { Chip } from '../../src/engine/roadmaps/view'
import { INVESTORS_STATE, ROADMAP_STATE } from '../fixtures/tables'

const TODAY = '2026-12-06'
const MEMBERS: MemberLite[] = [
  { id: 'ann', name: 'Ann Lee', email: 'ann@example.com' },
  { id: 'bob', name: 'Bob Roy', email: 'bob@example.com' },
]

const pivot = (over: Partial<Pivot>): Pivot => ({
  id: 'pv_1',
  name: 'Pipeline by stage',
  rows: { column: 'fld_stage' },
  split: null,
  value: { op: 'sum', field: 'fld_cheque' },
  chips: [],
  form: 'chart',
  ...over,
})

const NOT_PASSED: Chip = { on: 'field', field: 'fld_stage', is: false, values: ['passed'] }

const ok = (r: PivotResult | { broken: string }): PivotResult => {
  if ('broken' in r) throw new Error(r.broken)
  return r
}
const run = (p: Partial<Pivot>, s: RoadmapState = INVESTORS_STATE) => ok(pivotResult(s, pivot(p), MEMBERS, TODAY))
const labels = (r: PivotResult) => r.groups.map((g) => g.label)
const column = (r: PivotResult, j = 0) => r.cells.map((row) => row[j])

describe('pivotResult: groups and values', () => {
  it('sums Cheque by Stage, Passed filtered out, matching a hand count; "No stage" last', () => {
    const r = run({ chips: [NOT_PASSED] })
    expect(labels(r)).toEqual(['Intro', 'Pitched', 'DD', 'Term sheet', 'Committed', 'No stage'])
    expect(column(r)).toEqual([750_000, 1_750_000, 2_000_000, 2_000_000, 1_250_000, 1_050_000])
    expect(r.total).toBe(8_800_000)
    expect(r.unit).toEqual({ format: '£{v}m', scale: 1e6 })
    expect(r.split).toBeNull()
  })

  it('counts with a split by Owner, people ordered by value high to low', () => {
    const r = run({ value: { op: 'count' }, split: { column: 'fld_owner' } })
    expect(labels(r)).toEqual(['Intro', 'Pitched', 'DD', 'Term sheet', 'Committed', 'Passed', 'No stage'])
    expect(r.split).toEqual([{ key: 'ann', label: 'Ann Lee' }, { key: 'bob', label: 'Bob Roy' }])
    expect(r.cells).toEqual([[1, 1], [1, 1], [2, 0], [0, 1], [1, 1], [1, 0], [1, 1]])
    expect(r.colTotals).toEqual([7, 5])
    expect(r.rowTotals).toEqual([2, 2, 2, 1, 2, 1, 2])
    expect(r.total).toBe(12)
    expect(r.unit).toEqual({ format: '{v}', scale: 1 })
  })

  it('average, min and max of Cheque', () => {
    const dd = (op: 'avg' | 'min' | 'max') => {
      const r = run({ value: { op, field: 'fld_cheque' } })
      return r.cells[labels(r).indexOf('DD')][0]
    }
    expect(dd('avg')).toBe(1_000_000)
    expect(dd('min')).toBe(500_000)
    expect(dd('max')).toBe(1_500_000)
    expect(run({ value: { op: 'max', field: 'fld_cheque' } }).total).toBe(2_000_000)
  })

  it('people as rows: by value high to low, the label is the member name', () => {
    const r = run({ rows: { column: 'fld_owner' }, value: { op: 'count' } })
    expect(labels(r)).toEqual(['Ann Lee', 'Bob Roy'])
    expect(column(r)).toEqual([7, 5])
  })

  it('month buckets in date order, with the empty months between', () => {
    const s: RoadmapState = {
      ...INVESTORS_STATE,
      issues: INVESTORS_STATE.issues.map((i) => (i.title === 'Kestrel Angels' ? { ...i, fields: { ...i.fields, fld_contact: '2026-07-01' } } : i)),
    }
    const r = run({ rows: { column: 'fld_contact', bucket: 'month' }, value: { op: 'count' } }, s)
    expect(labels(r)).toEqual(['Jul ’26', 'Aug ’26', 'Sep ’26', 'Oct ’26', 'Nov ’26', 'Dec ’26'])
    expect(r.groups.map((g) => g.empty)).toEqual([false, true, false, false, false, false])
    expect(column(r)).toEqual([1, 0, 1, 1, 5, 4])
  })

  it('quarter buckets on Due, with "No due" last', () => {
    const r = run({ rows: { column: 'due', bucket: 'quarter' }, value: { op: 'count' } }, ROADMAP_STATE)
    expect(labels(r)).toEqual(['Q4 ’26', 'Q1 ’27', 'No due'])
    expect(column(r)).toEqual([3, 1, 1])
  })

  it('ISO weeks: 1 January 2027 is in week 53 of 2026', () => {
    const s: RoadmapState = { ...INVESTORS_STATE, issues: INVESTORS_STATE.issues.slice(0, 1).map((i) => ({ ...i, fields: { ...i.fields, fld_contact: '2027-01-01' } })) }
    expect(labels(run({ rows: { column: 'fld_contact', bucket: 'week' }, value: { op: 'count' } }, s))).toEqual(['W53 ’26'])
  })

  it('status rows follow status order; every row counts once, sub-rows too', () => {
    const r = run({ rows: { column: 'status' }, value: { op: 'count' } }, ROADMAP_STATE)
    expect(labels(r)).toEqual(['Backlog', 'To do', 'In progress', 'Blocked', 'Done'])
    expect(r.total).toBe(5)
    const sum = run({ rows: { column: 'fld_team' }, value: { op: 'sum', field: 'fld_points' } }, ROADMAP_STATE)
    expect(labels(sum)).toEqual(['Web', 'iOS', 'No team'])
    expect(column(sum)).toEqual([8, 13, 8])
  })

  it('deleted rows do not count', () => {
    const s: RoadmapState = { ...INVESTORS_STATE, issues: INVESTORS_STATE.issues.map((i, n) => (n === 0 ? { ...i, deletedAt: 1 } : i)) }
    expect(run({ value: { op: 'count' } }, s).total).toBe(11)
  })

  it('a removed option joins the "No …" group; a renamed one carries its new name', () => {
    const fields = INVESTORS_STATE.roadmap.fields.map((f) =>
      f.id === 'fld_stage' ? { ...f, options: f.options?.filter((o) => o.id !== 'intro').map((o) => (o.id === 'dd' ? { ...o, name: 'Diligence' } : o)) } : f,
    )
    const r = run({ value: { op: 'count' } }, { ...INVESTORS_STATE, roadmap: { ...INVESTORS_STATE.roadmap, fields } })
    expect(labels(r)).toEqual(['Pitched', 'Diligence', 'Term sheet', 'Committed', 'Passed', 'No stage'])
    expect(r.cells.at(-1)?.[0]).toBe(4)
  })

  it('a checkbox groups under its name, unticked as "No …"', () => {
    const fields = [...INVESTORS_STATE.roadmap.fields, { id: 'fld_warm', name: 'Warm intro', type: 'checkbox' as const }]
    const issues = INVESTORS_STATE.issues.map((i, n) => (n < 3 ? { ...i, fields: { ...i.fields, fld_warm: true } } : i))
    const r = run({ rows: { column: 'fld_warm' }, value: { op: 'count' } }, { roadmap: { ...INVESTORS_STATE.roadmap, fields }, issues })
    expect(labels(r)).toEqual(['Warm intro', 'No warm intro'])
    expect(column(r)).toEqual([3, 9])
  })

  it('a number pivot has one group and the total', () => {
    const r = run({ rows: null, form: 'number', chips: [NOT_PASSED] })
    expect(r.groups).toHaveLength(1)
    expect(r.total).toBe(8_800_000)
  })
})

describe('pivotResult: broken', () => {
  const without = (id: string): RoadmapState => ({ ...INVESTORS_STATE, roadmap: { ...INVESTORS_STATE.roadmap, fields: INVESTORS_STATE.roadmap.fields.filter((f) => f.id !== id) } })
  const broken = (s: RoadmapState, p: Partial<Pivot>) => {
    const r = pivotResult(s, pivot(p), MEMBERS, TODAY)
    return 'broken' in r ? r.broken : ''
  }

  it('names what is missing when the value field is deleted', () => {
    expect(broken(without('fld_cheque'), {})).toMatch(/^Pipeline by stage uses a value column that was deleted\. Choose another value\.$/)
  })
  it('names the rows, the split and a filter', () => {
    expect(broken(without('fld_stage'), {})).toMatch(/rows/)
    expect(broken(without('fld_owner'), { split: { column: 'fld_owner' } })).toMatch(/split/)
    expect(broken(without('fld_stage'), { rows: { column: 'fld_owner' }, chips: [NOT_PASSED] })).toMatch(/filter/)
  })
  it('a built-in that is off counts as missing', () => {
    expect(broken(INVESTORS_STATE, { rows: { column: 'status' } })).toMatch(/Status is switched off/)
    expect(broken(INVESTORS_STATE, { chips: [{ on: 'assignee', is: true, values: ['ann'] }] })).toMatch(/Assignee is switched off/)
  })
})

describe('checkPivot', () => {
  const r = { ...INVESTORS_STATE.roadmap, pivots: [] }
  const check = (p: Partial<Pivot>) => checkPivot(pivot(p), r)

  it('accepts the CRM pivots', () => {
    expect(check({ chips: [NOT_PASSED] })).toBe('ok')
    expect(check({ split: { column: 'fld_owner' }, value: { op: 'count' }, form: 'table' })).toBe('ok')
    expect(check({ rows: null, form: 'number' })).toBe('ok')
    expect(check({ rows: { column: 'fld_contact', bucket: 'quarter' } })).toBe('ok')
  })

  it('a name of 1 to 60 characters, unique in the table', () => {
    expect(check({ name: ' ' })).toMatch(/name/)
    expect(check({ name: 'x'.repeat(61) })).toMatch(/60/)
    expect(checkPivot(pivot({ id: 'pv_2', name: 'pipeline BY stage' }), { ...r, pivots: [pivot({})] })).toMatch(/already/)
    expect(checkPivot(pivot({}), { ...r, pivots: [pivot({})] })).toBe('ok')
  })

  it('rows and split take choice, person, checkbox and date columns', () => {
    const notes = { ...r, fields: [...r.fields, { id: 'fld_notes', name: 'Notes', type: 'text' as const }] }
    expect(checkPivot(pivot({ rows: { column: 'fld_notes' } }), notes)).toBe('Notes is text; a pivot groups by a choice, person, checkbox or date column.')
    expect(check({ rows: { column: 'fld_contact' } })).toMatch(/week, month or quarter/)
    expect(check({ rows: { column: 'fld_stage', bucket: 'month' } })).toMatch(/date/)
    expect(check({ split: { column: 'fld_stage' } })).toMatch(/split/)
  })

  it('the value is a count or a number column', () => {
    expect(check({ value: { op: 'sum', field: 'fld_stage' } })).toBe('Sum needs a number column; Stage is a choice.')
    expect(check({ value: { op: 'median' as 'sum', field: 'fld_cheque' } })).toMatch(/count, sum/)
  })

  it('a number takes no rows and no split; a table or chart needs rows', () => {
    expect(check({ form: 'number' })).toMatch(/no rows/)
    expect(check({ rows: null, form: 'chart' })).toMatch(/rows/)
    expect(check({ form: 'pie' as 'chart' })).toMatch(/table, chart or number/)
  })

  it('filters are the table chips, on columns that exist', () => {
    expect(check({ chips: 'x' as unknown as Pivot['chips'] })).toMatch(/filters/)
    expect(check({ chips: [{ on: 'field', field: 'fld_gone', is: true, values: [] }] })).toMatch(/filter/)
  })

  it('refuses a missing column with the same reason it would show broken', () => {
    expect(check({ value: { op: 'sum', field: 'fld_gone' } })).toMatch(/value column that was deleted/)
  })
})

describe('for the editor', () => {
  it('offers the columns a pivot can group by, fields first', () => {
    expect(pivotColumns(INVESTORS_STATE.roadmap).map((c) => c.name)).toEqual(['Stage', 'Last contact', 'Owner'])
    expect(pivotColumns(ROADMAP_STATE.roadmap).map((c) => c.name)).toEqual(['Team', 'Status', 'Assignee', 'Start', 'Due'])
  })
  it('starts a pivot that is valid: a count by the first column, named so it never clashes', () => {
    const r = { ...INVESTORS_STATE.roadmap, pivots: [pivot({ name: 'Pivot' })] }
    const d = draftPivot(r, 'pv_new')
    expect(d).toMatchObject({ name: 'Pivot 2', rows: { column: 'fld_stage' }, value: { op: 'count' }, form: 'chart' })
    expect(checkPivot(d, r)).toBe('ok')
    const blank = { ...INVESTORS_STATE.roadmap, fields: [], pivots: [] }
    expect(draftPivot(blank, 'pv_x')).toMatchObject({ rows: null, form: 'number' })
  })
})
