import { describe, expect, it } from 'vitest'
import { mergeView } from '@/app/components/roadmap/useViewSettings'
import { DEFAULT_VIEW, liveView, pivotIdOf, shownColumns, viewChoices } from '@/engine/roadmaps/view'
import { INVESTORS_STATE, ROADMAP_STATE } from '../fixtures/tables'

const table = ROADMAP_STATE.roadmap.layout.columns.map((c) => c.id) // assignee, start, due, sprint, fld_team, fld_points, fld_note

describe('a saved view converts once: hidden = table columns not in its old list', () => {
  it('an old view showing four columns hides the rest', () => {
    const v = mergeView({ columns: ['status', 'assignee', 'due', 'fld_team'] }, table)
    expect(v.hidden).toEqual(['start', 'sprint', 'fld_points', 'fld_note'])
    expect('columns' in v).toBe(false)
  })

  it('an old view with no column list hides nothing', () => {
    expect(mergeView({}, table).hidden).toEqual([])
    expect(mergeView({ columns: [] }, table).hidden).toEqual([])
  })

  it('a new view keeps its hidden list, dropping ids that are no longer columns', () => {
    expect(mergeView({ hidden: ['due', 'fld_gone'] }, table).hidden).toEqual(['due'])
  })

  it('the default view hides nothing', () => {
    expect(DEFAULT_VIEW.hidden).toEqual([])
  })
})

describe('columns shown = layout.columns minus hidden, in the table’s order', () => {
  it('follows the shared order and leaves out what this person hid', () => {
    const layout = { ...ROADMAP_STATE.roadmap.layout, columns: [...ROADMAP_STATE.roadmap.layout.columns].reverse() }
    expect(shownColumns(layout, { ...DEFAULT_VIEW, hidden: ['sprint', 'fld_note'] })).toEqual(['fld_points', 'fld_team', 'due', 'start', 'assignee'])
  })

  it('a column someone adds shows for everyone who has not hidden it', () => {
    const layout = { ...ROADMAP_STATE.roadmap.layout, columns: [...ROADMAP_STATE.roadmap.layout.columns, { id: 'fld_new' }] }
    expect(shownColumns(layout, { ...DEFAULT_VIEW, hidden: ['start'] })).toContain('fld_new')
  })
})

describe('filters, sort and grouping offer only columns that are on', () => {
  it('a roadmap offers every built-in', () => {
    const c = viewChoices(ROADMAP_STATE.roadmap)
    expect(c.sorts).toEqual(['order', 'due', 'start', 'status', 'updated'])
    expect(c.groups).toEqual(['status', 'assignee'])
    expect(c.filters).toEqual(['status', 'assignee', 'dates'])
  })

  it('the investor CRM, with no built-ins, offers only its fields and the manual and updated sorts', () => {
    const c = viewChoices(INVESTORS_STATE.roadmap)
    expect(c.sorts).toEqual(['order', 'updated'])
    expect(c.groups).toEqual([])
    expect(c.filters).toEqual([])
  })

  it('due alone offers its sort and the dates filter; start alone only its sort', () => {
    expect(viewChoices({ builtins: ['due'] })).toEqual({ sorts: ['order', 'due', 'updated'], groups: [], filters: ['dates'] })
    expect(viewChoices({ builtins: ['start'] })).toEqual({ sorts: ['order', 'start', 'updated'], groups: [], filters: [] })
  })
})

describe('a pivot as a view', () => {
  const pivots = [{ id: 'pv_stage' }]
  it('keeps a pivot layout while the pivot exists, and falls back to Table when it is gone', () => {
    const v = { ...DEFAULT_VIEW, layout: 'pivot:pv_stage' as const }
    expect(liveView({ builtins: [], pivots }, v).layout).toBe('pivot:pv_stage')
    expect(liveView({ builtins: [], pivots: [] }, v).layout).toBe('table')
    expect(pivotIdOf('pivot:pv_stage')).toBe('pv_stage')
    expect(pivotIdOf('gantt')).toBeNull()
  })
  it('a saved pivot layout reads back', () => {
    expect(mergeView({ layout: 'pivot:pv_stage' }, []).layout).toBe('pivot:pv_stage')
    expect(mergeView({ layout: 'pie' as 'table' }, []).layout).toBe('table')
  })
})
