import type { FieldDef, Issue, RoadmapState } from '../../src/engine/roadmaps/types'
import { issue, roadmap } from '../unit/roadmap-builders'

/** Two tables the tables-and-pivots tests share: a roadmap using every built-in, and the Investor CRM preset filled in. */

const row = (n: number, over: Partial<Issue>): Issue =>
  issue({ id: `iss_${n}`, number: n, sortKey: `a${String(n).padStart(2, '0')}`, ...over })

// ── Roadmap: all six built-ins, sprints, sub-rows, dates, three fields ──

const ROADMAP_FIELDS: FieldDef[] = [
  { id: 'fld_team', name: 'Team', type: 'choice', options: [{ id: 'web', name: 'Web' }, { id: 'ios', name: 'iOS' }] },
  { id: 'fld_points', name: 'Points', type: 'number' },
  { id: 'fld_note', name: 'Note', type: 'text' },
]

export const ROADMAP_STATE: RoadmapState = {
  roadmap: roadmap({
    id: 'rm_road',
    name: 'Product roadmap',
    prefix: 'APP',
    fields: ROADMAP_FIELDS,
    nextNumber: 6,
    sprints: { start: '2026-11-02', weeks: 2, rolled: null },
  }),
  issues: [
    row(1, { title: 'Billing', status: 'in_progress', assignee: 'ann', start: '2026-11-02', due: '2026-12-11', sprint: '2026-11-30', fields: { fld_team: 'web', fld_points: 8 } }),
    row(2, { title: 'Invoices page', parentId: 'iss_1', status: 'done', assignee: 'bob', start: '2026-11-02', due: '2026-11-13', sprint: '2026-11-02', fields: { fld_points: 3 } }),
    row(3, { title: 'Card retries', parentId: 'iss_1', status: 'todo', assignee: 'ann', due: '2026-12-11', sprint: '2026-11-30', fields: { fld_points: 5, fld_note: 'Needs Stripe webhooks' } }),
    row(4, { title: 'iOS widgets', status: 'blocked', assignee: 'bob', start: '2026-11-16', due: '2027-01-15', fields: { fld_team: 'ios', fld_points: 13 } }),
    row(5, { title: 'Dark mode', status: 'backlog', fields: { fld_team: 'ios' } }),
  ],
}

// ── Investor CRM preset (data-model.md Preset), twelve rows ──

const STAGES = ['Intro', 'Pitched', 'DD', 'Term sheet', 'Committed', 'Passed'] as const
const stageId = (s: (typeof STAGES)[number]) => s.toLowerCase().replace(' ', '_')

export const INVESTOR_FIELDS: FieldDef[] = [
  { id: 'fld_stage', name: 'Stage', type: 'choice', options: STAGES.map(s => ({ id: stageId(s), name: s })) },
  { id: 'fld_cheque', name: 'Cheque', type: 'number', format: { kind: 'currency', symbol: '£' } },
  { id: 'fld_contact', name: 'Last contact', type: 'date' },
  { id: 'fld_owner', name: 'Owner', type: 'person' },
  { id: 'fld_site', name: 'Website', type: 'url' },
]

type Investor = [name: string, stage: (typeof STAGES)[number] | null, cheque: number, contact: string, owner: string]

const INVESTORS: Investor[] = [
  ['Northwind Ventures', 'Intro', 250_000, '2026-11-03', 'ann'],
  ['Halcyon Capital', 'Intro', 500_000, '2026-11-10', 'bob'],
  ['Larch Partners', 'Pitched', 750_000, '2026-11-12', 'ann'],
  ['Meridian Seed', 'Pitched', 1_000_000, '2026-11-19', 'bob'],
  ['Copperleaf', 'DD', 1_500_000, '2026-11-24', 'ann'],
  ['Saltmarsh Fund', 'DD', 500_000, '2026-12-01', 'ann'],
  ['Brightwater', 'Term sheet', 2_000_000, '2026-12-02', 'bob'],
  ['Foxglove VC', 'Committed', 1_000_000, '2026-10-28', 'ann'],
  ['Kestrel Angels', 'Committed', 250_000, '2026-10-14', 'bob'],
  ['Ironbark', 'Passed', 1_250_000, '2026-09-30', 'ann'],
  ['Quarry Hill', null, 750_000, '2026-12-03', 'bob'],
  ['Juniper & Co', null, 300_000, '2026-12-04', 'ann'],
]

export const INVESTORS_STATE: RoadmapState = {
  roadmap: roadmap({
    id: 'rm_inv',
    name: 'Investors',
    prefix: 'INV',
    fields: INVESTOR_FIELDS,
    nextNumber: INVESTORS.length + 1,
    builtins: [],
    layout: { columns: INVESTOR_FIELDS.map((f) => ({ id: f.id })), title: 'Name', keys: false },
  }),
  issues: INVESTORS.map(([title, stage, cheque, contact, owner], i) =>
    row(i + 1, {
      title,
      fields: {
        ...(stage ? { fld_stage: stageId(stage) } : {}),
        fld_cheque: cheque,
        fld_contact: contact,
        fld_owner: owner,
        fld_site: `https://${title.toLowerCase().replace(/[^a-z]+/g, '')}.example.com`,
      },
    }),
  ),
}
