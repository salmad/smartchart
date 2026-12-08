/* The table tools (contracts/table-tools.md): create from a preset, read the columns that are on, write rows by key with
   refusals per row, change fields, and a row's text and comments. (tasks.md T020) */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { mcpHandler } from '../../api/_lib/mcp'
import { restHandler } from '../../api/_lib/rest'
import { runTool } from '../../api/_lib/deck-service'
import { TOOLS } from '../../src/engine/tools'
import { fakeJev, seedUser } from './fakes'
import { ctxFor, fakePort } from './tool-ctx'
import { issue, roadmap } from './roadmap-builders'
import { toolByName } from '../../src/engine/tools'
import { fakeDb } from './fake-db'

const ann = { id: 'u_ann', email: 'ann@x.y', name: 'Ann' }, bob = { id: 'u_bob', email: 'bob@x.y', name: 'Bob' }, cy = { id: 'u_cy', email: 'cy@x.y', name: 'Cy' }
const as = (u: typeof ann) => ({ user: u, client: 'Claude Code', key: `k_${u.id}` })
type Row = { key: string; id: string; title: string; parent?: string; status?: string; assignee?: string; due?: string; sprint?: string; values: Record<string, unknown>; checks?: string[]; ref?: string; deleted?: true }

async function world() {
  const db = fakeDb()
  const deps = { db, origin: 'https://app.test', jev: fakeJev(), now: () => Date.parse('2026-01-02T00:30:00.000Z') }
  await seedUser(db, ann)
  const acme = await db.createWorkspace(ann.id, 'Acme')
  await seedUser(db, bob)
  await db.addInvite(ann.id, acme, bob.email, 'viewer', 't_bob', 2e12)
  await db.acceptInvite(bob, 't_bob', 1)
  const call = (name: string, input: unknown, who = ann) => runTool(name, input, as(who), deps)
  const ok = async (name: string, input: unknown, who = ann) => {
    const r = await call(name, input, who)
    if (!r.ok) throw new Error(`${name}: ${r.error.message}`)
    return r.result
  }
  const make = async (preset: string, name = 'Seed round investors') => String((await ok('create_table', { name, preset, request: 'start it', workspace: acme })).table)
  return { db, call, ok, acme, make }
}

describe('create, list and open tables', () => {
  it('creates each preset with its columns, and keys come from the name', async () => {
    const { ok, make, acme } = await world()
    const crm = await make('investors')
    const got = await ok('get_table', { table: crm })
    expect(got).toMatchObject({ table: crm, name: 'Seed round investors', builtins: [], title: 'Name', rows: 0, links: { edit: `https://app.test/r/${crm}` } })
    expect(got.columns).toEqual(['Stage', 'Cheque', 'Last contact', 'Owner', 'Website'])
    expect((got.fields as { name: string; format?: unknown }[]).find((f) => f.name === 'Cheque')?.format).toEqual({ kind: 'currency', symbol: '£' })
    const plan = await make('roadmap', 'SME launch')
    expect((await ok('get_table', { table: plan })).builtins).toEqual(['status', 'assignee', 'start', 'due', 'sprint', 'subrows'])
    const blank = await make('blank', 'Notes')
    expect(await ok('get_table', { table: blank })).toMatchObject({ builtins: [], fields: [], columns: [] })
    const listed = await ok('list_tables', { workspace: acme }) as { tables: { table: string; name: string }[] }
    expect(listed.tables.map((t) => t.name).sort()).toEqual(['Notes', 'SME launch', 'Seed round investors'])
    const made = await ok('write_rows', { table: crm, action: 'create', rows: [{ title: 'Northwind' }], request: 'add Northwind' }) as { rows: Row[] }
    expect(made.rows[0].key).toBe('SRI-1')
  })

  it('create_table returns the table and its link; refuses a blank request, a viewer, a stranger and a bad preset', async () => {
    const { ok, call, acme, make } = await world()
    const made = await ok('create_table', { name: 'Pipeline', preset: 'investors', request: 'make a CRM', workspace: acme })
    expect(made).toMatchObject({ name: 'Pipeline', links: { edit: expect.stringMatching(/\/r\/rm_/) } })
    expect(await call('create_table', { name: 'X', preset: 'blank', request: '  ' })).toMatchObject({ ok: false, error: { code: 'bad_input', message: "request: the user's own words." } })
    expect(await call('create_table', { name: 'X', preset: 'kanban', request: 'add' })).toMatchObject({ ok: false, error: { code: 'bad_input' } })
    expect(await call('create_table', { name: 'X', preset: 'blank', request: 'add', workspace: acme }, bob)).toMatchObject({ ok: false, error: { code: 'refused', message: 'You can view this workspace, not add to it.' } })
    const table = await make('blank')
    expect(await call('get_table', { table }, cy)).toMatchObject({ ok: false, error: { code: 'not_found', message: `No table ${table}.` } })
    expect(await ok('get_table', { table }, bob)).toMatchObject({ table })
  })

  it('nests under a page, and pages name a table by kind "table"', async () => {
    const { ok, acme } = await world()
    const deckId = String((await ok('create_deck', { style: 'consulting', name: 'Pack', workspaceId: acme })).deckId)
    const table = String((await ok('create_table', { name: 'Pipeline', preset: 'investors', request: 'add', workspace: acme, parent: { kind: 'deck', id: deckId } })).table)
    expect((await ok('list_tables', { workspace: acme }) as { tables: { parent: unknown }[] }).tables[0].parent).toEqual({ kind: 'deck', id: deckId })
    expect(await ok('move_page', { page: { kind: 'table', id: table }, parent: null })).toMatchObject({ page: { kind: 'table', id: table }, parent: null })
  })
})

describe('write_rows and list_rows', () => {
  it('creates rows with values by column name and option name, and reads them back with only the columns that are on', async () => {
    const { ok, make } = await world()
    const table = await make('investors')
    const made = await ok('write_rows', {
      table, action: 'create', request: 'add the leads',
      rows: [
        { ref: 'n', title: 'Northwind', values: { Stage: 'Intro', Cheque: 250000, Owner: 'Ann', Website: 'https://northwind.example.com', 'Last contact': '2026-01-01' } },
        { ref: 'c', title: 'Copperleaf', values: { stage: 'dd', cheque: 1500000 } },
      ],
    }) as { rows: Row[] }
    expect(made.rows.map((r) => [r.ref, r.key])).toEqual([['n', 'SRI-1'], ['c', 'SRI-2']])
    const { rows } = await ok('list_rows', { table }) as { rows: Row[] }
    expect(rows[0]).toEqual({ key: 'SRI-1', id: expect.any(String), title: 'Northwind', values: { Stage: 'Intro', Cheque: 250000, 'Last contact': '2026-01-01', Owner: 'Ann', Website: 'https://northwind.example.com' } })
    expect(rows[1]).not.toHaveProperty('status')
    expect(rows[1]).not.toHaveProperty('checks')
    expect((await ok('list_rows', { table, filter: { Stage: 'DD' } }) as { rows: Row[] }).rows.map((r) => r.title)).toEqual(['Copperleaf'])
    expect((await ok('list_rows', { table, filter: { Owner: null } }) as { rows: Row[] }).rows.map((r) => r.title)).toEqual(['Copperleaf'])
    expect((await ok('list_rows', { table, filter: { Stage: ['Intro', 'DD'] }, limit: 1 })).next).toBe(1)
  })

  it('every field type and format: set by set_table, written, refused in plain words', async () => {
    const { ok, call, make } = await world()
    const table = await make('blank', 'Every type')
    const fields = [
      { name: 'Notes', type: 'text' },
      { name: 'Seats', type: 'number', format: { kind: 'plain' } },
      { name: 'Raise', type: 'number', format: { kind: 'currency', symbol: '$' } },
      { name: 'Share', type: 'number', format: { kind: 'percent' } },
      { name: 'Tier', type: 'choice', options: [{ name: 'Gold' }, { name: 'Silver' }] },
      { name: 'Met', type: 'date' },
      { name: 'Lead', type: 'person' },
      { name: 'Site', type: 'url' },
      { name: 'Mail', type: 'email' },
      { name: 'Warm intro', type: 'checkbox' },
    ]
    const set = await ok('set_table', { table, fields, request: 'add these columns' }) as { fields: { id: string; name: string; options?: { id: string }[] }[] }
    expect(set.fields.map((f) => f.name)).toEqual(fields.map((f) => f.name))
    expect(set.fields.every((f) => /^fld_/.test(f.id))).toBe(true)
    expect(set.fields.find((f) => f.name === 'Tier')?.options?.map((o) => o.id)).toEqual(['gold', 'silver'])
    const values = { Notes: 'Met at Slush', Seats: 3, Raise: 2_000_000, Share: 0.25, Tier: 'Gold', Met: '2026-01-01', Lead: 'ann@x.y', Site: 'https://a.example', Mail: 'x@a.example', 'Warm intro': true }
    const made = await ok('write_rows', { table, action: 'create', rows: [{ title: 'Acme', values }], request: 'add Acme' }) as { rows: Row[] }
    expect(made.rows[0].values).toEqual({ ...values, Lead: 'Ann' })
    const refused = await call('write_rows', { table, action: 'update', rows: [{ row: 'ET-1', values: { Site: 'not a link' } }], request: 'fix the site' })
    expect(refused).toMatchObject({ ok: false, error: { code: 'refused', message: 'ET-1: “Site” must be a link starting http:// or https://.' } })
    expect(await call('set_table', { table, fields: [{ name: 'Raise', type: 'number', format: { kind: 'currency' } }], request: 'x' })).toMatchObject({ ok: false, error: { message: '“Raise” is currency: give its symbol (£, $, €).' } })
    const kept = await ok('set_table', { table, fields: set.fields.map((f) => (f.name === 'Notes' ? { ...f, name: 'Note' } : f)), request: 'rename Notes' }) as { fields: { name: string }[] }
    expect(kept.fields[0].name).toBe('Note')
    expect(((await ok('list_rows', { table })) as { rows: Row[] }).rows[0].values.Note).toBe('Met at Slush')
    const cleared = await ok('write_rows', { table, action: 'update', rows: [{ row: 'ET-1', values: { 'Warm intro': false, Seats: null } }], request: 'clear them' }) as { rows: Row[] }
    expect(cleared.rows[0].values).not.toHaveProperty('Warm intro')
    expect(cleared.rows[0].values).not.toHaveProperty('Seats')
  })

  it('a refused row comes back with its reason; the others are written', async () => {
    const { ok, make } = await world()
    const table = await make('investors')
    const r = await ok('write_rows', {
      table, action: 'create', request: 'add three',
      rows: [{ title: 'A', values: { Stage: 'Intro' } }, { title: 'B', values: { Stage: 'Lost' } }, { title: 'C', values: { Colour: 'red' } }, { title: 'D' }],
    }) as { rows: Row[]; refused: { row: string; reason: string }[] }
    expect(r.rows.map((x) => x.title)).toEqual(['A', 'D'])
    expect(r.refused).toEqual([
      { row: 'B', reason: '“Stage” has no option “Lost”.' },
      { row: 'C', reason: '“Colour” isn\'t a column in this table.' },
    ])
  })

  it('when the store stops mid-batch, rows already saved are reported and the rest come back as not written', async () => {
    const t = { roadmap: roadmap({ prefix: 'INV', builtins: [] }), issues: [issue({ id: 'a', number: 1, title: 'A' })], role: 'owner' as const, members: [] }
    let calls = 0
    const port = fakePort({
      saveRoadmap: async () => (++calls === 1 ? { seq: 2, changed: [t.issues[0]] } : 'Busy, try again.'),
      loadRoadmap: async () => t,
    })
    const write = toolByName('write_rows')
    if (!write) throw new Error('no write_rows')
    const out = await write.run(ctxFor({ roadmap: t, port }), { table: t.roadmap.id, action: 'update', request: 'rename', rows: [{ row: 'INV-1', title: 'A1' }, { row: 'INV-1', title: 'A2' }, { row: 'INV-1', title: 'A3' }] })
    expect(out.result).toMatchObject({ rows: [{ key: 'INV-1' }], refused: [{ reason: 'Not written: Busy, try again.' }, { reason: 'Not written: Busy, try again.' }] })
  })

  it('a built-in that is off is refused by name', async () => {
    const { call, make } = await world()
    const table = await make('investors')
    expect(await call('write_rows', { table, action: 'create', rows: [{ title: 'A', values: { Status: 'Done' } }], request: 'add' }))
      .toMatchObject({ ok: false, error: { message: 'A: Status is switched off for this table.' } })
  })

  it('update, move, delete and restore by key; parents by ref in the same call', async () => {
    const { ok, call, make } = await world()
    const table = await make('roadmap', 'SME launch')
    await ok('write_rows', { table, action: 'create', request: 'plan it', rows: [
      { ref: 'p', title: 'Underwriting', values: { status: 'In progress', assignee: 'Ann', due: '2026-03-01' } },
      { ref: 'c', title: 'Send RFP', parent: 'p' },
      { ref: 'd', title: 'Pricing' },
    ] })
    const listed = (await ok('list_rows', { table }) as { rows: Row[] }).rows
    expect(listed.map((r) => [r.key, r.parent ?? null, r.status])).toEqual([['SL-1', null, 'in_progress'], ['SL-2', 'SL-1', 'todo'], ['SL-3', null, 'todo']])
    expect(listed[0].assignee).toBe('Ann')
    expect(await ok('write_rows', { table, action: 'update', rows: [{ row: 'sl-2', title: 'Send the RFP', values: { Status: 'done' } }], request: 'done' })).toMatchObject({ rows: [{ key: 'SL-2', title: 'Send the RFP', status: 'done' }] })
    await ok('write_rows', { table, action: 'move', rows: [{ row: 'SL-3', parent: 'SL-1' }], request: 'move Pricing under Underwriting' })
    expect((await ok('list_rows', { table }) as { rows: Row[] }).rows.map((r) => r.key)).toEqual(['SL-1', 'SL-2', 'SL-3'])
    expect(await call('write_rows', { table, action: 'move', rows: [{ row: 'SL-1', parent: 'SL-2' }], request: 'cycle' })).toMatchObject({ ok: false, error: { code: 'refused' } })
    const del = await ok('write_rows', { table, action: 'delete', rows: [{ row: 'SL-1' }], request: 'drop underwriting' })
    expect(del.deleted).toBe(3)
    expect((await ok('list_rows', { table }) as { rows: Row[] }).rows).toEqual([])
    await ok('write_rows', { table, action: 'restore', rows: [{ row: 'SL-1' }], request: 'bring it back' })
    expect((await ok('list_rows', { table }) as { rows: Row[] }).rows.map((r) => r.key)).toEqual(['SL-1', 'SL-2', 'SL-3'])
    expect(await call('write_rows', { table, action: 'update', rows: [{ row: 'SL-9', title: 'x' }], request: 'x' })).toMatchObject({ ok: false, error: { message: 'SL-9: No row SL-9 in this table.' } })
  })

  it('a viewer is refused and nothing changes', async () => {
    const { ok, call, make } = await world()
    const table = await make('investors')
    expect(await call('write_rows', { table, action: 'create', rows: [{ title: 'A' }], request: 'add' }, bob)).toMatchObject({ ok: false, error: { code: 'refused' } })
    expect((await ok('list_rows', { table }) as { rows: Row[] }).rows).toEqual([])
  })

  it('checks show on a roadmap row, and list_changes names rows by key', async () => {
    const { ok, call, make } = await world()
    const table = await make('roadmap', 'SME launch')
    await ok('write_rows', { table, action: 'create', rows: [{ title: 'Late', values: { start: '2026-01-01', due: '2026-01-01' } }], request: 'add' })
    expect((await ok('list_rows', { table, filter: { check: 'overdue' } }) as { rows: Row[] }).rows[0].checks).toContain('overdue')
    const changes = await ok('list_changes', { table, since: '2026-01-01' }) as { changes: { row: string | null }[] }
    expect(changes.changes.some((c) => c.row === 'SL-1')).toBe(true)
    expect(await call('list_changes', { table, since: 'soon' })).toMatchObject({ ok: false, error: { code: 'bad_input' } })
  })

  describe('sprints', () => {
    afterEach(() => { vi.useRealTimers() })
    it('set_table sets the rhythm and a row goes into a sprint', async () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-01-02T00:30:00.000Z'))
      const { ok, make } = await world()
      const table = await make('roadmap', 'SME launch')
      expect(await ok('set_table', { table, sprints: { start: '2025-12-29', weeks: 2 }, request: 'two-week sprints' })).toMatchObject({ sprints: { start: '2025-12-29', weeks: 2 }, currentSprint: { n: 1 } })
      const made = await ok('write_rows', { table, action: 'create', rows: [{ title: 'A', values: { sprint: '2026-01-05' } }], request: 'add' }) as { rows: Row[] }
      expect(made.rows[0].sprint).toBe('2025-12-29')
    })
  })
})

describe('set_table: built-ins and layout', () => {
  it('switches built-ins on and off by name, keeping values; writes to an off built-in are refused with the fix', async () => {
    const { ok, call, make } = await world()
    const table = await make('roadmap', 'SME launch')
    const made = await ok('write_rows', { table, action: 'create', rows: [{ title: 'A', values: { due: '2026-02-01' } }], request: 'add' }) as { rows: Row[] }
    const off = await ok('set_table', { table, builtins: ['status', 'assignee', 'start', 'Sub-rows'], request: 'no due dates or sprints' }) as { builtins: string[]; columns: string[] }
    expect(off.builtins).toEqual(['status', 'assignee', 'start', 'subrows'])
    expect(off.columns).not.toContain('Due')
    expect(await call('write_rows', { table, action: 'update', rows: [{ row: made.rows[0].key, values: { due: '2026-03-01' } }], request: 'x' }))
      .toMatchObject({ ok: false, error: { code: 'refused', message: `${made.rows[0].key}: Due is switched off for this table.`, fix: 'Switch it on with set_table builtins first.' } })
    expect(await call('set_table', { table, sprints: { start: '2025-12-29', weeks: 2 }, request: 'x' }))
      .toMatchObject({ ok: false, error: { message: 'Sprint is switched off for this table.', fix: 'Switch it on with set_table builtins first.' } })
    const on = await ok('set_table', { table, builtins: ['status', 'assignee', 'start', 'due', 'sprint', 'subrows'], request: 'due dates back' }) as { columns: string[] }
    expect(on.columns.at(-1)).toBe('Sprint')
    const row = await ok('get_row', { table, row: made.rows[0].key }) as { due?: string }
    expect(row.due).toBe('2026-02-01')
    expect(await call('set_table', { table, builtins: ['status', 'stage'], request: 'x' })).toMatchObject({ ok: false, error: { code: 'refused' } })
  })

  it('sets the column order, the title column’s name and keys; refuses a layout that leaves a column out', async () => {
    const { ok, call, make } = await world()
    const table = await make('investors')
    const got = await ok('set_table', { table, layout: { columns: ['Owner', 'Stage', 'Cheque', 'Last contact', 'Website'], title: 'Investor', keys: true }, request: 'owner first' })
    expect(got).toMatchObject({ columns: ['Owner', 'Stage', 'Cheque', 'Last contact', 'Website'], title: 'Investor' })
    expect(await call('set_table', { table, layout: { columns: ['Owner', 'Stage'] }, request: 'x' }))
      .toMatchObject({ ok: false, error: { code: 'refused', message: expect.stringContaining('leaves out Cheque') } })
    expect(await call('set_table', { table, layout: { columns: ['Owner', 'Stage', 'Cheque', 'Last contact', 'Website', 'Due'] }, request: 'x' }))
      .toMatchObject({ ok: false, error: { message: 'Due is switched off for this table.' } })
  })
})

describe('a row’s text and comments', () => {
  async function row() {
    const w = await world()
    const table = await w.make('investors')
    await w.ok('write_rows', { table, action: 'create', rows: [{ title: 'Northwind' }], request: 'add' })
    return { ...w, table }
  }

  it('write_row_text stores Markdown; get_row gives it back with rev, and a stale rev is a conflict', async () => {
    const { ok, call, table } = await row()
    expect(await ok('write_row_text', { table, row: 'SRI-1', text: 'Met at Slush.\n\n- Fintech focus', rev: 0, request: 'note it' })).toEqual({ rev: 1 })
    const got = await ok('get_row', { table, row: 'SRI-1' }) as { text: string; rev: number; activity: { byClient: string }[] }
    expect(got.text).toContain('Met at Slush.')
    expect(got.text).not.toContain('---')
    expect(got.rev).toBe(1)
    expect(got.activity.some((e) => e.byClient === 'Claude Code')).toBe(true)
    expect(await call('write_row_text', { table, row: 'SRI-1', text: 'Again.', rev: 0, request: 'x' })).toMatchObject({ ok: false, error: { code: 'conflict' } })
  })

  it('add_row_comment appends and replies; a viewer is refused', async () => {
    const { ok, call, table } = await row()
    const c = await ok('add_row_comment', { table, row: 'SRI-1', text: 'Chase next week.', request: 'note' }) as { comment: { id: string } }
    const reply = await ok('add_row_comment', { table, row: 'SRI-1', text: 'Done.', replyTo: c.comment.id, request: 'reply' }) as { comment: { replyTo: string } }
    expect(reply.comment.replyTo).toBe(c.comment.id)
    expect((await ok('get_row', { table, row: 'SRI-1' }) as { comments: { text: string }[] }).comments.map((x) => x.text)).toEqual(['Chase next week.', 'Done.'])
    expect(await call('add_row_comment', { table, row: 'SRI-1', text: 'Hi', request: 'x' }, bob)).toMatchObject({ ok: false, error: { code: 'refused' } })
  })
})

describe('write_pivot and get_pivot', () => {
  type PivotOut = { pivot: { id: string; name: string; rows: unknown; split: unknown; value: unknown; filter: unknown; form: string }; result?: { columns: { label: string }[]; rows: { cells: string[]; style?: string }[] }; broken?: string }
  const INVESTORS = [
    ['Northwind', 'Intro', 250000], ['Halcyon', 'Intro', 500000], ['Larch', 'Pitched', 750000], ['Copperleaf', 'DD', 1500000],
    ['Ironbark', 'Passed', 1250000], ['Quarry Hill', null, 750000],
  ] as const
  async function crm() {
    const w = await world()
    const table = await w.make('investors')
    await w.ok('write_rows', { table, action: 'create', request: 'add them', rows: INVESTORS.map(([title, stage, cheque], n) => ({ title, values: { ...(stage ? { Stage: stage } : {}), Cheque: cheque, Owner: n % 2 ? 'Bob' : 'Ann' } })) })
    return { ...w, table }
  }
  const stage = { name: 'Pipeline by stage', rows: 'Stage', value: { op: 'sum', column: 'Cheque' }, exclude: { Stage: 'Passed' }, form: 'chart' }

  it('creates a pivot by column names and returns its result as a table', async () => {
    const { ok, table } = await crm()
    const made = await ok('write_pivot', { table, action: 'create', pivot: stage, request: 'pipeline by stage, no passes' }) as PivotOut
    expect(made.pivot).toMatchObject({ name: 'Pipeline by stage', rows: { column: 'Stage' }, split: null, value: { op: 'sum', column: 'Cheque' }, filter: [{ column: 'Stage', is: false, values: ['Passed'] }], form: 'chart' })
    expect(made.result?.columns.map((c) => c.label)).toEqual(['Stage', 'Cheque'])
    expect(made.result?.rows.map((r) => r.cells)).toEqual([['Intro', '£0.8m'], ['Pitched', '£0.8m'], ['DD', '£1.5m'], ['No stage', '£0.8m'], ['Total', '£3.8m']])
    expect(made.broken).toBeUndefined()
    const got = await ok('get_pivot', { table, pivot: 'pipeline by stage' }) as PivotOut
    expect(got).toEqual(made)
    expect(await ok('get_pivot', { table, pivot: made.pivot.id })).toEqual(made)
    expect((await ok('get_table', { table })).pivots).toEqual([{ id: made.pivot.id, name: 'Pipeline by stage' }])
  })

  it('a split by a person, counted', async () => {
    const { ok, table } = await crm()
    const made = await ok('write_pivot', { table, action: 'create', pivot: { name: 'By owner', rows: 'Stage', split: 'Owner', value: { op: 'count' }, form: 'table' }, request: 'by owner' }) as PivotOut
    expect(made.result?.columns.map((c) => c.label)).toEqual(['Stage', 'Ann', 'Bob', 'Total'])
    expect(made.result?.rows.at(-1)).toEqual({ cells: ['Total', '3', '3', '6'], style: 'total' })
  })

  it('updates only what is given, and deletes', async () => {
    const { ok, table } = await crm()
    const { pivot } = await ok('write_pivot', { table, action: 'create', pivot: stage, request: 'x' }) as PivotOut
    const moved = await ok('write_pivot', { table, action: 'update', pivot: { id: 'Pipeline by stage', name: 'Pipeline', form: 'table' }, request: 'rename it' }) as PivotOut
    expect(moved.pivot).toMatchObject({ id: pivot.id, name: 'Pipeline', form: 'table', rows: { column: 'Stage' } })
    const number = await ok('write_pivot', { table, action: 'update', pivot: { id: pivot.id, rows: null, form: 'number' }, request: 'one number' }) as PivotOut
    expect(number.result?.rows.at(-1)?.cells).toEqual(['Total', '£3.8m'])
    expect(await ok('write_pivot', { table, action: 'delete', pivot: { id: pivot.id }, request: 'drop it' })).toEqual({ deleted: pivot.id })
    expect((await ok('get_table', { table })).pivots).toEqual([])
  })

  it('refuses in the words of check-messages.md', async () => {
    const { ok, call, table } = await crm()
    expect(await call('write_pivot', { table, action: 'create', pivot: { ...stage, value: { op: 'sum', column: 'Stage' } }, request: 'x' })).toMatchObject({ ok: false, error: { code: 'refused', message: 'Sum needs a number column; Stage is a choice.' } })
    expect(await call('write_pivot', { table, action: 'create', pivot: { ...stage, rows: 'Website' }, request: 'x' })).toMatchObject({ ok: false, error: { code: 'refused', message: 'Website is url; a pivot groups by a choice, person, checkbox or date column.' } })
    expect(await call('write_pivot', { table, action: 'create', pivot: { ...stage, rows: 'Colour' }, request: 'x' })).toMatchObject({ ok: false, error: { code: 'refused', message: '“Colour” isn\'t a column in this table.' } })
    await ok('write_pivot', { table, action: 'create', pivot: stage, request: 'x' })
    expect(await call('write_pivot', { table, action: 'create', pivot: stage, request: 'x' })).toMatchObject({ ok: false, error: { code: 'refused', message: expect.stringMatching(/already/) } })
    expect(await call('write_pivot', { table, action: 'update', pivot: { id: 'Nope', form: 'table' }, request: 'x' })).toMatchObject({ ok: false, error: { code: 'not_found' } })
    expect(await call('get_pivot', { table, pivot: 'Nope' })).toMatchObject({ ok: false, error: { code: 'not_found' } })
    expect(await call('write_pivot', { table, action: 'create', pivot: stage, request: ' ' })).toMatchObject({ ok: false, error: { code: 'bad_input' } })
  })

  it('a pivot whose field was deleted is broken, with the reason, and no result', async () => {
    const { ok, table } = await crm()
    await ok('write_pivot', { table, action: 'create', pivot: stage, request: 'x' })
    const fields = (await ok('get_table', { table })).fields as { name: string }[]
    await ok('set_table', { table, fields: fields.filter((f) => f.name !== 'Cheque'), request: 'drop cheque' })
    const got = await ok('get_pivot', { table, pivot: 'Pipeline by stage' }) as PivotOut
    expect(got.broken).toBe('Pipeline by stage uses a value column that was deleted. Choose another value.')
    expect(got.result).toBeUndefined()
  })
})

describe('the old names are gone', () => {
  const OLD = ['list_roadmaps', 'create_roadmap', 'get_roadmap', 'list_issues', 'get_issue', 'create_issues', 'update_issue', 'move_issue', 'delete_issue', 'set_fields', 'set_sprints', 'write_issue_body', 'add_issue_comment']

  it('no tool keeps an old name, and the tables group holds the new ones', () => {
    const names = TOOLS.map((t) => t.name)
    for (const old of OLD) expect(names).not.toContain(old)
    expect(TOOLS.filter((t) => t.group === 'tables').map((t) => t.name).sort()).toEqual(
      ['add_row_comment', 'create_table', 'get_pivot', 'get_row', 'get_table', 'list_changes', 'list_rows', 'list_tables', 'recalculate', 'set_table', 'write_pivot', 'write_row_text', 'write_rows'])
  })

  it('serves the table guide as an MCP resource, and REST knows create_table but not create_roadmap', async () => {
    const db = fakeDb()
    const user = async () => ({ id: 'u1', email: 'a@b.c', name: '', via: 'key' as const })
    const handle = mcpHandler({ userFrom: user, db: () => db, jev: fakeJev() })
    const fetcher: typeof fetch = async (input, init) => handle(new Request(input instanceof Request ? input : String(input), init))
    const c = new Client({ name: 'test', version: '1' })
    await c.connect(new StreamableHTTPClientTransport(new URL('https://app.test/mcp/v1'), { fetch: fetcher }))
    expect((await c.listResources()).resources.map((r) => r.uri)).toContain('smartchart://guide/table')
    const rest = restHandler({ userFrom: user, db: () => db, jev: fakeJev() })
    const created = await rest(new Request('https://app.test/api/v1/create_table', { method: 'POST', body: JSON.stringify({ name: 'P', preset: 'blank', request: 'add' }) }))
    expect(created.status).toBe(200)
    expect((await created.json()).links.edit).toMatch(/\/r\/rm_/)
    const old = await rest(new Request('https://app.test/api/v1/create_roadmap', { method: 'POST', body: '{}' }))
    expect(old.status).toBe(400)
  })
})
