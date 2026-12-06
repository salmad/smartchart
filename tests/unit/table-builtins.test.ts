import { describe, expect, it } from 'vitest'
import { applyOp, rolloverDue, type OpResult } from '../../src/engine/roadmaps/ops'
import { shownState } from '../../src/engine/roadmaps/builtins'
import { issueTree } from '../../src/engine/roadmaps/tree'
import { runChecks, checksOn } from '../../src/engine/roadmaps/checks'
import { DEFAULT_VIEW, editLive, liveView, tableRows, viewChoices, type ViewSettings } from '../../src/engine/roadmaps/view'
import { mergeView } from '../../src/app/components/roadmap/useViewSettings'
import type { BuiltinId, RoadmapState } from '../../src/engine/roadmaps/types'
import { BUILTIN_IDS } from '../../src/engine/roadmaps/types'
import { ctx } from './roadmap-builders'
import { ROADMAP_STATE } from '../fixtures/tables'

const ok = (r: OpResult): RoadmapState => {
  if ('refused' in r) throw new Error(r.refused)
  return r.state
}
const refused = (r: OpResult): string => ('refused' in r ? r.refused : '')
const without = (...off: BuiltinId[]) => BUILTIN_IDS.filter((b) => !off.includes(b))
const switched = (s: RoadmapState, ...off: BuiltinId[]) => ok(applyOp(s, { op: 'roadmap', builtins: without(...off) }, ctx))

describe('sprint off', () => {
  const s = switched(ROADMAP_STATE, 'sprint')

  it('rollover does not run', () => {
    expect(rolloverDue(ROADMAP_STATE.roadmap, '2026-12-01')).toBe(true)
    expect(rolloverDue(s.roadmap, '2026-12-01')).toBe(false)
    const r = ok(applyOp(s, { op: 'rollover', today: '2026-12-01' }, ctx))
    expect(r.issues).toEqual(s.issues)
  })

  it('sprint writes are refused, naming the built-in', () => {
    expect(refused(applyOp(s, { op: 'set', ids: ['iss_5'], props: { sprint: null } }, ctx))).toBe('Sprint is switched off for this table.')
    expect(refused(applyOp(s, { op: 'roadmap', sprints: { start: '2026-11-02', weeks: 1 } }, ctx))).toBe('Sprint is switched off for this table.')
  })

  it('keeps every stored sprint value, and they are back when it is on', () => {
    const on = ok(applyOp(s, { op: 'roadmap', builtins: [...BUILTIN_IDS] }, ctx))
    expect(on.issues.map((i) => i.sprint)).toEqual(ROADMAP_STATE.issues.map((i) => i.sprint))
    expect(on.roadmap.sprints).toEqual(ROADMAP_STATE.roadmap.sprints)
  })
})

describe('other built-ins off refuse their writes', () => {
  it.each([
    ['status', { status: 'done' }, 'Status'],
    ['assignee', { assignee: 'ann' }, 'Assignee'],
    ['start', { start: '2026-11-03' }, 'Start'],
    ['due', { due: '2026-12-01' }, 'Due'],
  ] as const)('%s', (b, props, label) => {
    const s = switched(ROADMAP_STATE, b)
    expect(refused(applyOp(s, { op: 'set', ids: ['iss_5'], props }, ctx))).toBe(`${label} is switched off for this table.`)
    expect(refused(applyOp(s, { op: 'create', issues: [{ id: 'n1', parentId: null, title: 'New', props }] }, ctx))).toBe(`${label} is switched off for this table.`)
  })

  it('a plain create still works with everything off', () => {
    const s = switched(ROADMAP_STATE, ...BUILTIN_IDS)
    expect(ok(applyOp(s, { op: 'create', issues: [{ id: 'n1', parentId: null, title: 'New' }] }, ctx)).issues).toHaveLength(6)
  })
})

describe('sub-rows off', () => {
  const s = switched(ROADMAP_STATE, 'subrows')

  it('a flat tree has every row at the top, in the order the tree shows them, parentId kept', () => {
    const flat = issueTree(s.issues, { flat: true })
    expect(flat.roots.map((i) => i.id)).toEqual(['iss_1', 'iss_2', 'iss_3', 'iss_4', 'iss_5'])
    expect(flat.children('iss_1')).toEqual([])
    expect(flat.get('iss_2')?.parentId).toBe('iss_1')
  })

  it('the table shows every row as an ordinary row; the stored rows keep their parents', () => {
    const shown = shownState(s)
    const rows = tableRows(shown, DEFAULT_VIEW, '2026-12-01')
    expect(rows.map((r) => (r.kind === 'issue' ? [r.issue.id, r.depth, r.hasChildren] : null))).toEqual([
      ['iss_1', 0, false], ['iss_2', 0, false], ['iss_3', 0, false], ['iss_4', 0, false], ['iss_5', 0, false],
    ])
    expect(s.issues.find((i) => i.id === 'iss_2')?.parentId).toBe('iss_1')
    expect(shownState(ROADMAP_STATE)).toBe(ROADMAP_STATE)
  })

  it('refuses putting a row under another, and a move keeps the stored parent', () => {
    expect(refused(applyOp(s, { op: 'move', id: 'iss_5', parentId: 'iss_4' }, ctx))).toBe('Sub-rows is switched off for this table.')
    expect(refused(applyOp(s, { op: 'create', issues: [{ id: 'n1', parentId: 'iss_1', title: 'Kid' }] }, ctx))).toBe('Sub-rows is switched off for this table.')
    const moved = ok(applyOp(s, { op: 'move', id: 'iss_3', parentId: null, before: 'iss_2' }, ctx))
    expect(moved.issues.find((i) => i.id === 'iss_3')?.parentId).toBe('iss_1')
  })

  it('switching sub-rows back on puts each child under its parent again, even after a reorder', () => {
    const moved = ok(applyOp(s, { op: 'move', id: 'iss_3', parentId: null, before: 'iss_2' }, ctx))
    const on = ok(applyOp(moved, { op: 'roadmap', builtins: [...BUILTIN_IDS] }, ctx))
    expect(issueTree(on.issues).children('iss_1').map((i) => i.id)).toEqual(['iss_3', 'iss_2'])
  })
})

describe('sub-rows off: each row stands alone', () => {
  const s = switched(ROADMAP_STATE, 'subrows')

  it('a move beside a row from another family changes nothing', () => {
    const r = applyOp(s, { op: 'move', id: 'iss_3', parentId: null, before: 'iss_5' }, ctx)
    expect(ok(r).issues).toEqual(s.issues)
    expect('events' in r && r.events).toEqual([])
  })

  it('a new row after a child lands right after it, under the same stored parent', () => {
    const made = ok(applyOp(s, { op: 'create', issues: [{ id: 'n1', parentId: null, title: 'New', after: 'iss_2' }] }, ctx))
    expect(made.issues.find((i) => i.id === 'n1')?.parentId).toBe('iss_1')
    expect(issueTree(made.issues, { flat: true }).roots.map((i) => i.id)).toEqual(['iss_1', 'iss_2', 'n1', 'iss_3', 'iss_4', 'iss_5'])
  })

  it('deleting a row deletes only that row; its children move up to its parent', () => {
    const d = ok(applyOp(s, { op: 'delete', ids: ['iss_1'] }, ctx))
    const live = d.issues.filter((i) => i.deletedAt === null).map((i) => [i.id, i.parentId])
    expect(live).toEqual([['iss_2', null], ['iss_3', null], ['iss_4', null], ['iss_5', null]])
  })

  it('duplicating a row copies only that row', () => {
    const d = ok(applyOp(s, { op: 'duplicate', copies: [{ id: 'c1', sourceId: 'iss_1' }] }, ctx))
    expect(d.issues).toHaveLength(6)
    expect(d.issues.find((i) => i.id === 'c1')?.parentId).toBeNull()
  })
})

describe('status off', () => {
  it('status filters, sort and grouping and status checks are not offered', () => {
    const on = without('status')
    expect(viewChoices({ builtins: on }).filters).not.toContain('status')
    expect(viewChoices({ builtins: on }).sorts).not.toContain('status')
    expect(viewChoices({ builtins: on }).groups).not.toContain('status')
    expect(checksOn(on)).not.toContain('blocked')
    expect(checksOn(on)).not.toContain('done_open')
  })
})

describe('checks skip what is off', () => {
  it('runChecks runs only the checks the table can run', () => {
    const all = runChecks(ROADMAP_STATE.issues, { today: '2026-12-20', builtins: [...BUILTIN_IDS] })
    expect(all.cards.map((c) => c.id)).toContain('blocked')
    expect(all.alarms).toBeGreaterThan(0)
    const noStatus = runChecks(ROADMAP_STATE.issues, { today: '2026-12-20', builtins: without('status') })
    expect(noStatus.cards.map((c) => c.id)).toEqual(checksOn(without('status')))
    const none = runChecks(ROADMAP_STATE.issues, { today: '2026-12-20', builtins: [] })
    expect(none).toEqual({ alarms: 0, cards: [] })
  })
})

describe('a saved view on a built-in that is off stops applying, and comes back with it', () => {
  const saved: ViewSettings = {
    ...DEFAULT_VIEW,
    sort: 'due',
    groupBy: [{ on: 'status' }, { on: 'field', field: 'fld_team' }],
    chips: [{ on: 'assignee', is: true, values: ['ann'] }, { on: 'field', field: 'fld_team', is: true, values: ['web'] }, { on: 'check', id: 'blocked' }],
    layout: 'sprint',
  }

  it('drops sort, grouping, chips and the Sprints layout whose built-ins are off', () => {
    const r = { ...ROADMAP_STATE.roadmap, builtins: without('status', 'assignee', 'due', 'sprint') }
    const v = liveView(r, saved)
    expect(v.sort).toBe('order')
    expect(v.groupBy).toEqual([{ on: 'field', field: 'fld_team' }])
    expect(v.chips).toEqual([{ on: 'field', field: 'fld_team', is: true, values: ['web'] }])
    expect(v.layout).toBe('table')
  })

  it('keeps everything when the built-ins are on', () => {
    expect(liveView(ROADMAP_STATE.roadmap, saved)).toEqual(saved)
  })

  it('an edit made on the live view applies to it, and keeps what the live view set aside', () => {
    const r = { ...ROADMAP_STATE.roadmap, builtins: without('assignee', 'status', 'due', 'sprint') }
    // The person removes the one chip they see (live index 0), the Team chip.
    const next = editLive(r, saved, (v) => ({ ...v, chips: v.chips.filter((_, i) => i !== 0) }))
    expect(next.chips).toEqual([{ on: 'assignee', is: true, values: ['ann'] }, { on: 'check', id: 'blocked' }])
    // They add a second grouping level: the hidden status level stays stored, the two they see apply.
    const grouped = editLive(r, saved, (v) => ({ ...v, groupBy: [...v.groupBy, { on: 'field', field: 'fld_points' }] }))
    expect(liveView(r, grouped).groupBy).toEqual([{ on: 'field', field: 'fld_team' }, { on: 'field', field: 'fld_points' }])
    expect(grouped.groupBy).toContainEqual({ on: 'status' })
    // Sort and layout set aside come back unless the edit chose new ones.
    expect(editLive(r, saved, (v) => ({ ...v, search: 'x' }))).toMatchObject({ sort: 'due', layout: 'sprint', search: 'x' })
    expect(editLive(r, saved, (v) => ({ ...v, layout: 'gantt' })).layout).toBe('gantt')
  })

  it('a column hidden before its built-in went off stays hidden when it comes back', () => {
    const offColumns = ['assignee', 'due', 'sprint', 'fld_team']
    expect(mergeView({ hidden: ['start', 'fld_gone'] }, offColumns).hidden).toEqual(['start'])
  })
})
