/* Linked figures from the read tools (contracts/table-tools.md): get_deck, read_slide and get_doc show a figure's link
   with its table's and pivot's names, `at` and the last recalculation's report; the stored `from` keeps ids so a
   read-then-write keeps the link; a source that is gone is said, never an error. (tasks.md T057) */
import { describe, expect, it } from 'vitest'
import { runTool } from '../../api/_lib/deck-service'
import { fakeJev, seedUser } from './fakes'
import { fakeDb } from './fake-db'

const ann = { id: 'u_ann', email: 'ann@x.y', name: 'Ann' }
const as = { user: ann, client: 'Claude Code', key: 'k_ann' }
const INVESTORS = [['Northwind', 'Intro', 250000], ['Larch', 'Pitched', 750000], ['Copperleaf', 'DD', 1500000]] as const
const STAGE = { name: 'Pipeline by stage', rows: 'Stage', value: { op: 'sum', column: 'Cheque' }, form: 'chart' }
const TOTAL = { name: 'Pipeline', rows: null, value: { op: 'sum', column: 'Cheque' }, form: 'number' }
const AT = '2026-12-03T09:00:00.000Z'
type Row = { slideId?: string; blockId?: string; from?: Record<string, unknown> }
type Figs = { figures: { slideId?: string; blockId?: string; recalculated?: true; refused?: string; changed?: unknown[] }[]; next?: string[] }

async function world() {
  const db = fakeDb()
  const deps = { db, origin: 'https://app.test', jev: fakeJev(), now: () => Date.parse(AT) }
  await seedUser(db, ann)
  const acme = await db.createWorkspace(ann.id, 'Acme')
  const call = (name: string, input: unknown) => runTool(name, input, as, deps)
  const ok = async (name: string, input: unknown) => {
    const r = await call(name, input)
    if (!r.ok) throw new Error(`${name}: ${r.error.message}`)
    return r.result
  }
  const table = String((await ok('create_table', { name: 'Investors', preset: 'investors', request: 'make a CRM', workspace: acme })).table)
  await ok('write_rows', { table, action: 'create', request: 'add them', rows: INVESTORS.map(([title, Stage, Cheque]) => ({ title, values: { Stage, Cheque } })) })
  await ok('write_pivot', { table, action: 'create', pivot: STAGE, request: 'pipeline by stage' })
  await ok('write_pivot', { table, action: 'create', pivot: TOTAL, request: 'the total' })
  const deckId = String((await ok('create_deck', { style: 'consulting', name: 'Board', workspaceId: acme })).deckId)
  const docId = String((await ok('create_doc', { title: 'Investor update', workspaceId: acme })).docId)
  const link = async (on: object, pivot: string, form: string) => ((await ok('recalculate', { ...on, from: { table, pivot, form }, after: 'end', request: 'put the pipeline in' })) as Figs).figures[0]
  const cheque = (row: string, v: number) => ok('write_rows', { table, action: 'update', rows: [{ row, values: { Cheque: v } }], request: 'update the cheque' })
  const rows = async () => (await ok('get_deck', { deckId })).slides as Row[]
  const blocks = async () => (await ok('get_doc', { docId })).blocks as Row[]
  return { db, ok, call, table, deckId, docId, link, cheque, rows, blocks }
}

describe('read tools show a figure’s link', () => {
  it('get_deck: a linked slide’s row carries from with the table and pivot names; an unlinked one has no from', async () => {
    const w = await world()
    const plain = await w.ok('create_slide', { deckId: w.deckId, request: 'x', slide: { template: 'number', number: { value: '3', caption: 'Funds in DD' } } }) as { slideId: string }
    const { slideId } = await w.link({ deckId: w.deckId }, 'Pipeline by stage', 'chart')
    const [first, second] = await w.rows()
    expect(first).toEqual(expect.not.objectContaining({ from: expect.anything() }))
    expect(first.slideId).toBe(plain.slideId)
    expect(second).toMatchObject({ slideId, from: { tableName: 'Investors', pivotName: 'Pipeline by stage', table: w.table, pivot: expect.stringMatching(/^pv_/), form: 'chart', at: AT } })
    expect(second.from).not.toHaveProperty('changed')
  })

  it('read_slide: from beside the slide; the slide keeps the stored link, so writing it back keeps the link', async () => {
    const w = await world()
    const { slideId } = await w.link({ deckId: w.deckId }, 'Pipeline', 'number')
    const read = await w.ok('read_slide', { deckId: w.deckId, slideId }) as { slide: { from: object }; from: object }
    expect(read.from).toMatchObject({ tableName: 'Investors', pivotName: 'Pipeline', form: 'number', at: AT })
    expect(read.slide.from).toEqual({ table: w.table, pivot: expect.stringMatching(/^pv_/), form: 'number', at: AT })
    expect(await w.ok('read_slide', { deckId: w.deckId, slideId, path: 'number' })).toMatchObject({ from: { pivotName: 'Pipeline' } })
    expect(await w.call('change_template', { deckId: w.deckId, slideId, slide: read.slide, request: 'keep it' })).toMatchObject({ ok: true })
    expect((await w.rows())[0].from).toMatchObject({ pivotName: 'Pipeline' })
  })

  it('after a recalculation that changed figures: changed shows in get_deck, read_slide and get_doc until dismissed', async () => {
    const w = await world()
    const { slideId } = await w.link({ deckId: w.deckId }, 'Pipeline by stage', 'chart')
    const { blockId } = await w.link({ docId: w.docId }, 'Pipeline', 'number')
    await w.cheque('INV-1', 1250000)
    await w.ok('recalculate', { deckId: w.deckId, all: true, request: 'recalculate' })
    await w.ok('recalculate', { docId: w.docId, all: true, request: 'recalculate' })
    const changed = [{ label: 'Intro', from: '£0.3m', to: '£1.3m' }]
    expect((await w.rows())[0].from).toMatchObject({ pivotName: 'Pipeline by stage', changed })
    expect(await w.ok('read_slide', { deckId: w.deckId, slideId })).toMatchObject({ from: { changed } })
    expect((await w.blocks()).find((b) => b.blockId === blockId)?.from).toMatchObject({ tableName: 'Investors', pivotName: 'Pipeline', changed: [{ label: 'Pipeline', from: '£2.5m', to: '£3.5m' }] })
    await w.ok('update_slide', { deckId: w.deckId, slideId, set: { title: 'Intro grew to £1.3m' }, request: 'retitle' })
    expect((await w.rows())[0].from).not.toHaveProperty('changed')
  })

  it('get_doc: only linked figures carry from', async () => {
    const w = await world()
    await w.ok('create_block', { docId: w.docId, after: 'end', markdown: 'November was busy.' })
    const { blockId } = await w.link({ docId: w.docId }, 'Pipeline by stage', 'table')
    const blocks = await w.blocks()
    expect(blocks.filter((b) => b.from).map((b) => b.blockId)).toEqual([blockId])
    expect(blocks.find((b) => b.blockId === blockId)?.from).toMatchObject({ tableName: 'Investors', pivotName: 'Pipeline by stage', form: 'table', at: AT })
  })

  it('a source that is gone is said, not an error: a deleted pivot, a table no one can read', async () => {
    const w = await world()
    const { slideId } = await w.link({ deckId: w.deckId }, 'Pipeline', 'number')
    const { blockId } = await w.link({ docId: w.docId }, 'Pipeline', 'number')
    await w.ok('write_pivot', { table: w.table, action: 'delete', pivot: { id: 'Pipeline' }, request: 'drop it' })
    expect((await w.rows())[0].from).toMatchObject({ tableName: 'Investors', missing: 'Investors no longer has this pivot. Unlink to keep the figure as it is.' })
    expect((await w.rows())[0].from).not.toHaveProperty('pivotName')
    expect(await w.ok('read_slide', { deckId: w.deckId, slideId })).toMatchObject({ from: { missing: expect.stringContaining('no longer has this pivot') } })
    const row = await w.db.getDoc(ann.id, w.docId)
    if (!row) throw new Error('no doc')
    await w.db.putDoc(ann.id, w.docId, 'Investor update', row.text.replace(w.table, 'rm_gone'), row.rev)
    const from = (await w.blocks()).find((b) => b.blockId === blockId)?.from
    expect(from).toMatchObject({ table: 'rm_gone', missing: 'Source table not found. Unlink to keep the figure as it is.' })
    expect(from).not.toHaveProperty('tableName')
  })
})

describe('recalculate results', () => {
  it('all: an outcome per figure, the refused ones with their reason, and L1 in next', async () => {
    const w = await world()
    const chart = (await w.link({ deckId: w.deckId }, 'Pipeline by stage', 'chart')).slideId
    const number = (await w.link({ deckId: w.deckId }, 'Pipeline', 'number')).slideId
    await w.ok('write_pivot', { table: w.table, action: 'update', pivot: { id: 'Pipeline', rows: 'Stage', form: 'table' }, request: 'by stage' })
    await w.cheque('INV-1', 1250000)
    const r = await w.ok('recalculate', { deckId: w.deckId, all: true, request: 'recalculate' }) as Figs
    expect(r.figures).toEqual([
      { slideId: chart, recalculated: true, changed: [{ label: 'Intro', from: '£0.3m', to: '£1.3m' }] },
      { slideId: number, refused: "Pipeline now has rows, so it can't fill a single number. Make it a chart or table, or change the pivot." },
    ])
    expect(r.next).toEqual([`${chart}: The figures changed when recalculated: Intro £0.3m → £1.3m. Check the title still holds.`])
  })
})
