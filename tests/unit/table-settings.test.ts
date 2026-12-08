import { describe, expect, it } from 'vitest'
import { applyOp, type OpResult } from '../../src/engine/roadmaps/ops'
import type { Pivot, RoadmapState } from '../../src/engine/roadmaps/types'
import { pivotProblem } from '../../src/engine/roadmaps/pivot'
import { fieldUndoOps } from '../../src/engine/roadmaps/fields'
import { ctx } from './roadmap-builders'
import { INVESTORS_STATE, ROADMAP_STATE } from '../fixtures/tables'

const ok = (r: OpResult): RoadmapState => {
  if ('refused' in r) throw new Error(r.refused)
  return r.state
}
const refused = (r: OpResult): string => ('refused' in r ? r.refused : '')
const ids = (s: RoadmapState) => s.roadmap.layout.columns.map((c) => c.id)

describe('table settings: built-ins', () => {
  it('a roadmap has every built-in, and its columns in the order they have always had', () => {
    expect(ROADMAP_STATE.roadmap.builtins).toEqual(['status', 'assignee', 'start', 'due', 'sprint', 'subrows'])
    expect(ids(ROADMAP_STATE)).toEqual(['assignee', 'start', 'due', 'sprint', 'fld_team', 'fld_points', 'fld_note'])
  })

  it('switching a built-in off removes its column and keeps every stored value', () => {
    const s = ok(applyOp(ROADMAP_STATE, { op: 'roadmap', builtins: ['status', 'assignee', 'due', 'sprint', 'subrows'] }, ctx))
    expect(s.roadmap.builtins).not.toContain('start')
    expect(ids(s)).toEqual(['assignee', 'due', 'sprint', 'fld_team', 'fld_points', 'fld_note'])
    expect(s.issues.find((i) => i.id === 'iss_1')?.start).toBe('2026-11-02')
  })

  it('switching it back on appends its column, values intact', () => {
    const off = ok(applyOp(ROADMAP_STATE, { op: 'roadmap', builtins: ['status', 'assignee', 'due', 'sprint', 'subrows'] }, ctx))
    const on = ok(applyOp(off, { op: 'roadmap', builtins: ['status', 'assignee', 'start', 'due', 'sprint', 'subrows'] }, ctx))
    expect(ids(on)).toEqual(['assignee', 'due', 'sprint', 'fld_team', 'fld_points', 'fld_note', 'start'])
    expect(on.issues.find((i) => i.id === 'iss_1')?.start).toBe('2026-11-02')
  })

  it('status and sub-rows switch without touching the columns: they draw none', () => {
    const s = ok(applyOp(ROADMAP_STATE, { op: 'roadmap', builtins: ['assignee', 'start', 'due', 'sprint'] }, ctx))
    expect(ids(s)).toEqual(ids(ROADMAP_STATE))
  })

  it('refuses an unknown or repeated built-in', () => {
    expect(refused(applyOp(ROADMAP_STATE, { op: 'roadmap', builtins: ['status', 'stage' as 'status'] }, ctx))).toMatch(/stage/)
    expect(refused(applyOp(ROADMAP_STATE, { op: 'roadmap', builtins: ['due', 'due'] }, ctx))).toMatch(/once/)
  })

  it('records the change as an event', () => {
    const r = applyOp(ROADMAP_STATE, { op: 'roadmap', builtins: ['status'] }, ctx)
    expect('events' in r && r.events.some((e) => e.changes.some((c) => c.path === 'builtins'))).toBe(true)
  })
})

describe('table settings: layout', () => {
  const reordered = { columns: [{ id: 'fld_points', width: 120 }, { id: 'due' }, { id: 'assignee' }, { id: 'start' }, { id: 'sprint' }, { id: 'fld_team' }, { id: 'fld_note' }], title: 'Work', keys: false }

  it('stores a new order, widths, title header and keys setting', () => {
    const s = ok(applyOp(ROADMAP_STATE, { op: 'roadmap', layout: reordered }, ctx))
    expect(s.roadmap.layout).toEqual(reordered)
  })

  it('refuses a column missing, repeated, unknown or switched off', () => {
    const cols = reordered.columns
    expect(refused(applyOp(ROADMAP_STATE, { op: 'roadmap', layout: { ...reordered, columns: cols.slice(1) } }, ctx))).toMatch(/Points/)
    expect(refused(applyOp(ROADMAP_STATE, { op: 'roadmap', layout: { ...reordered, columns: [...cols, { id: 'due' }] } }, ctx))).toMatch(/Due.*once/)
    expect(refused(applyOp(ROADMAP_STATE, { op: 'roadmap', layout: { ...reordered, columns: [...cols, { id: 'fld_gone' }] } }, ctx))).toMatch(/fld_gone/)
    const noStart = { ...reordered, columns: cols.filter((c) => c.id !== 'start') }
    const off = ok(applyOp(ROADMAP_STATE, { op: 'roadmap', builtins: ['status', 'assignee', 'due', 'sprint', 'subrows'] }, ctx))
    expect(refused(applyOp(off, { op: 'roadmap', layout: { ...noStart, columns: [...noStart.columns, { id: 'start' }] } }, ctx))).toMatch(/Start/)
    expect(refused(applyOp(ROADMAP_STATE, { op: 'roadmap', layout: { ...reordered, columns: [...cols.slice(0, 6), { id: 'status' }] } }, ctx))).toMatch(/Note|Status/)
  })

  it('refuses widths outside 60–640 and a title header of 0 or over 40 characters', () => {
    const wide = (width: number) => ({ ...reordered, columns: [{ id: 'fld_points', width }, ...reordered.columns.slice(1)] })
    expect(refused(applyOp(ROADMAP_STATE, { op: 'roadmap', layout: wide(59) }, ctx))).toMatch(/60/)
    expect(refused(applyOp(ROADMAP_STATE, { op: 'roadmap', layout: wide(641) }, ctx))).toMatch(/640/)
    expect('state' in applyOp(ROADMAP_STATE, { op: 'roadmap', layout: wide(60) }, ctx)).toBe(true)
    expect('state' in applyOp(ROADMAP_STATE, { op: 'roadmap', layout: wide(640) }, ctx)).toBe(true)
    expect(refused(applyOp(ROADMAP_STATE, { op: 'roadmap', layout: { ...reordered, title: '  ' } }, ctx))).toMatch(/40/)
    expect(refused(applyOp(ROADMAP_STATE, { op: 'roadmap', layout: { ...reordered, title: 'x'.repeat(41) } }, ctx))).toMatch(/40/)
  })

  it('validates a layout sent with built-ins against the new built-ins', () => {
    const cols = reordered.columns.filter((c) => c.id !== 'sprint')
    const s = ok(applyOp(ROADMAP_STATE, { op: 'roadmap', builtins: ['status', 'assignee', 'start', 'due', 'subrows'], layout: { ...reordered, columns: cols } }, ctx))
    expect(ids(s)).toEqual(cols.map((c) => c.id))
  })
})

describe('table settings: fields keep the layout in step', () => {
  it('adding a field appends its column; deleting one removes it', () => {
    const website = { id: 'fld_web', name: 'Deck link', type: 'text' as const }
    const added = ok(applyOp(INVESTORS_STATE, { op: 'roadmap', fields: [...INVESTORS_STATE.roadmap.fields, website] }, ctx))
    expect(ids(added).at(-1)).toBe('fld_web')
    const removed = ok(applyOp(added, { op: 'roadmap', fields: added.roadmap.fields.filter((f) => f.id !== 'fld_cheque') }, ctx))
    expect(ids(removed)).not.toContain('fld_cheque')
    expect(ids(removed)).toContain('fld_web')
  })

  it('keeps widths and order of the columns that stay', () => {
    const wide = ok(applyOp(INVESTORS_STATE, { op: 'roadmap', layout: { ...INVESTORS_STATE.roadmap.layout, columns: INVESTORS_STATE.roadmap.layout.columns.map((c) => (c.id === 'fld_owner' ? { ...c, width: 200 } : c)).reverse() } }, ctx))
    const s = ok(applyOp(wide, { op: 'roadmap', fields: wide.roadmap.fields.filter((f) => f.id !== 'fld_site') }, ctx))
    expect(s.roadmap.layout.columns).toEqual(wide.roadmap.layout.columns.filter((c) => c.id !== 'fld_site'))
  })
})

describe('table settings: pivots', () => {
  const stage: Pivot = { id: 'pv_1', name: 'Pipeline by stage', rows: { column: 'fld_stage' }, split: null, value: { op: 'sum', field: 'fld_cheque' }, chips: [{ on: 'field', field: 'fld_stage', is: false, values: ['passed'] }], form: 'chart' }
  const owner: Pivot = { ...stage, id: 'pv_2', name: 'Cheques by owner', split: { column: 'fld_owner' }, value: { op: 'count' }, chips: [], form: 'table' }
  const withPivots = (s: RoadmapState, pivots: Pivot[]) => applyOp(s, { op: 'roadmap', pivots }, ctx)

  it('stores pivots and records the change', () => {
    const r = withPivots(INVESTORS_STATE, [stage, owner])
    expect(ok(r).roadmap.pivots).toEqual([stage, owner])
    expect('events' in r && r.events.some((e) => e.changes.some((c) => c.path === 'pivots'))).toBe(true)
  })

  it('does not share the stored pivots with the state before', () => {
    const s = ok(withPivots(INVESTORS_STATE, [stage]))
    const t = ok(applyOp(s, { op: 'roadmap', name: 'Investors 2027' }, ctx))
    t.roadmap.pivots[0].name = 'changed'
    expect(s.roadmap.pivots[0].name).toBe('Pipeline by stage')
  })

  it('at most 20, names unique ignoring case', () => {
    const many = Array.from({ length: 21 }, (_, n) => ({ ...owner, id: `pv_${n}`, name: `Pivot ${n}` }))
    expect(refused(withPivots(INVESTORS_STATE, many))).toMatch(/20/)
    expect('state' in withPivots(INVESTORS_STATE, many.slice(0, 20))).toBe(true)
    expect(refused(withPivots(INVESTORS_STATE, [stage, { ...owner, name: 'PIPELINE by stage' }]))).toMatch(/already/)
    expect(refused(withPivots(INVESTORS_STATE, [stage, { ...owner, id: 'pv_1' }]))).toMatch(/id/)
  })

  it('refuses a pivot that names a column the table does not have', () => {
    expect(refused(withPivots(INVESTORS_STATE, [{ ...stage, value: { op: 'sum', field: 'fld_stage' } }]))).toBe('Sum needs a number column; Stage is a choice.')
    expect(refused(withPivots(INVESTORS_STATE, [{ ...stage, rows: { column: 'status' } }]))).toMatch(/Status is switched off/)
  })

  it('deleting a field leaves its pivots broken; putting it back restores them', () => {
    const s = ok(withPivots(INVESTORS_STATE, [stage, owner]))
    const cheque = s.roadmap.fields.find((f) => f.id === 'fld_cheque')
    if (!cheque) throw new Error('no Cheque field')
    const gone = ok(applyOp(s, { op: 'roadmap', fields: s.roadmap.fields.filter((f) => f.id !== 'fld_cheque') }, ctx))
    expect(gone.roadmap.pivots).toEqual([stage, owner])
    expect(pivotProblem(gone.roadmap, stage)).toMatch(/value column that was deleted/)
    expect(pivotProblem(gone.roadmap, owner)).toBeNull()
    // A broken pivot does not block writes to the others, or its own deletion.
    expect(ok(withPivots(gone, [stage, { ...owner, name: 'By owner' }])).roadmap.pivots[1].name).toBe('By owner')
    expect(ok(withPivots(gone, [owner])).roadmap.pivots).toEqual([owner])
    const back = ok(applyOp(gone, { op: 'roadmap', fields: [...gone.roadmap.fields, cheque] }, ctx))
    expect(pivotProblem(back.roadmap, stage)).toBeNull()
  })

  it('Undo after deleting a field puts back the column, its place and width, every value, and the pivots; later changes stay', () => {
    const wide = ok(applyOp(INVESTORS_STATE, { op: 'roadmap', layout: { ...INVESTORS_STATE.roadmap.layout, columns: INVESTORS_STATE.roadmap.layout.columns.map((c) => (c.id === 'fld_cheque' ? { id: c.id, width: 180 } : c)) } }, ctx))
    const s = ok(withPivots(wide, [stage]))
    const before = { fields: s.roadmap.fields, layout: s.roadmap.layout, issues: s.issues }
    const gone = ok(applyOp(s, { op: 'roadmap', fields: s.roadmap.fields.filter((f) => f.id !== 'fld_cheque') }, ctx))
    expect(gone.issues.some((i) => 'fld_cheque' in i.fields)).toBe(false)
    // Someone adds a field before Undo is pressed.
    const later = ok(applyOp(gone, { op: 'roadmap', fields: [...gone.roadmap.fields, { id: 'fld_new', name: 'Region', type: 'text' }] }, ctx))
    const ops = fieldUndoOps(before, { fields: later.roadmap.fields, layout: later.roadmap.layout }, 'fld_cheque')
    expect(ops.length).toBeLessThan(s.issues.length) // rows sharing a value are one write
    const back = ops.reduce((st, op) => ok(applyOp(st, op, ctx)), later)
    expect(back.roadmap.fields.map((f) => f.id)).toEqual([...s.roadmap.fields.map((f) => f.id), 'fld_new'])
    expect(back.roadmap.layout.columns).toEqual([...s.roadmap.layout.columns, { id: 'fld_new' }])
    for (const i of s.issues) expect(back.issues.find((x) => x.id === i.id)?.fields.fld_cheque).toBe(i.fields.fld_cheque)
    expect(pivotProblem(back.roadmap, stage)).toBeNull()
    // Nothing to undo once the field is back.
    expect(fieldUndoOps(before, { fields: back.roadmap.fields, layout: back.roadmap.layout }, 'fld_cheque')).toEqual([])
  })
})
