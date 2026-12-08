import { describe, expect, it } from 'vitest'
import { tableSettings } from '../../src/engine/roadmaps/builtins'
import { toRoadmap } from '../../api/_lib/db-roadmaps'
import type { FieldDef } from '../../src/engine/roadmaps/types'

// A roadmap saved before tables has no builtins, layout or pivots. It must read back exactly as it looked (SC-003).
// The database side runs in db-contract.ts against the fake and, with TEST_DATABASE_URL, real Postgres.
const fields: FieldDef[] = [
  { id: 'f_team', name: 'Team', type: 'choice', options: [{ id: 'web', name: 'Web' }] },
  { id: 'f_pts', name: 'Points', type: 'number' },
]

describe('an existing roadmap reads back unchanged', () => {
  it('gets all six built-ins, today’s column order, the Title header, keys shown and no pivots', () => {
    expect(tableSettings({}, fields)).toEqual({
      builtins: ['status', 'assignee', 'start', 'due', 'sprint', 'subrows'],
      layout: { columns: ['assignee', 'start', 'due', 'sprint', 'f_team', 'f_pts'].map((id) => ({ id })), title: 'Title', keys: true },
      pivots: [],
    })
  })

  it('keeps settings that were stored', () => {
    const layout = { columns: [{ id: 'f_pts', width: 90 }, { id: 'f_team' }], title: 'Name', keys: false }
    expect(tableSettings({ builtins: [], layout, pivots: [] }, fields)).toEqual({ builtins: [], layout, pivots: [] })
  })

  it('a SQL row from before the migration (null columns) becomes the same table', () => {
    const r = toRoadmap({ id: 'rm', workspace_id: 'ws', name: 'Plan', prefix: 'PLN', fields, sprints: null, next_number: 3, seq: '7', builtins: null, layout: null, pivots: null })
    expect(r).toMatchObject({ seq: 7, builtins: ['status', 'assignee', 'start', 'due', 'sprint', 'subrows'], pivots: [] })
    expect(r.layout.columns.map((c) => c.id)).toEqual(['assignee', 'start', 'due', 'sprint', 'f_team', 'f_pts'])
  })
})
