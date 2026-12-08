import { describe, expect, it } from 'vitest'
import { viewNeeds } from '../../src/engine/roadmaps/builtins'
import type { BuiltinId, Roadmap } from '../../src/engine/roadmaps/types'
import { BUILTIN_IDS } from '../../src/engine/roadmaps/types'
import { INVESTORS_STATE, ROADMAP_STATE } from '../fixtures/tables'

const road = ROADMAP_STATE.roadmap
const crm = INVESTORS_STATE.roadmap
const off = (r: Roadmap, ...ids: BuiltinId[]): Roadmap => ({ ...r, builtins: r.builtins.filter((b) => !ids.includes(b)) })
const on = (r: Roadmap, ...ids: BuiltinId[]): Roadmap => ({ ...r, builtins: [...r.builtins, ...ids] })

describe('viewNeeds: what a view needs that the table lacks', () => {
  it('a roadmap with everything on needs nothing for any view', () => {
    for (const layout of ['table', 'gantt', 'matrix', 'sprint', 'checks'] as const) expect(viewNeeds(road, layout)).toBeNull()
  })

  it('the Gantt names Start and Due when either is off', () => {
    expect(viewNeeds(off(road, 'start'), 'gantt')).toEqual({ builtins: ['start', 'due'] })
    expect(viewNeeds(off(road, 'due'), 'gantt')).toEqual({ builtins: ['start', 'due'] })
    expect(viewNeeds(off(road, 'start', 'due'), 'gantt')).toEqual({ builtins: ['start', 'due'] })
  })

  it('a date field never stands in for Start and Due', () => {
    expect(crm.fields.some((f) => f.type === 'date')).toBe(true)
    expect(viewNeeds(crm, 'gantt')).toEqual({ builtins: ['start', 'due'] })
    expect(viewNeeds(on(crm, 'start', 'due'), 'gantt')).toBeNull()
  })

  it('Sprints needs sprint; Checks needs status', () => {
    expect(viewNeeds(off(road, 'sprint'), 'sprint')).toEqual({ builtins: ['sprint'] })
    expect(viewNeeds(off(road, 'status'), 'checks')).toEqual({ builtins: ['status'] })
    expect(viewNeeds(crm, 'checks')).toEqual({ builtins: ['status'] })
  })

  it('the Matrix needs a field to spread across, and asks for a choice column', () => {
    expect(viewNeeds(crm, 'matrix')).toBeNull()
    expect(viewNeeds({ ...road, fields: [] }, 'matrix')).toEqual({ builtins: [], field: 'choice' })
    expect(viewNeeds({ ...road, builtins: [...BUILTIN_IDS], fields: [] }, 'matrix')).toEqual({ builtins: [], field: 'choice' })
  })

  it('the table needs nothing, even with every built-in off', () => {
    expect(viewNeeds({ ...crm, builtins: [], fields: [] }, 'table')).toBeNull()
  })
})
