/* recalculate (research R9, contracts/linked-figure.md, check-messages.md): the one path that links a doc figure to a
   pivot and refreshes it. Nothing else may write `from`; a refusal writes nothing. (tasks.md T046) */
import { describe, expect, it } from 'vitest'
import { runTool } from '../../api/_lib/deck-service'
import { parseDoc } from '../../src/engine/docs/parse'
import { serializeDoc } from '../../src/engine/docs/serialize'
import type { FigureBlock } from '../../src/engine/docs/types'
import type { Slide } from '../../src/engine/types'
import { fakeJev, seedUser } from './fakes'
import { fakeDb } from './fake-db'

const ann = { id: 'u_ann', email: 'ann@x.y', name: 'Ann' }, bob = { id: 'u_bob', email: 'bob@x.y', name: 'Bob' }
const as = (u: typeof ann) => ({ user: u, client: 'Claude Code', key: `k_${u.id}` })
const INVESTORS = [['Northwind', 'Intro', 250000], ['Halcyon', 'Intro', 500000], ['Larch', 'Pitched', 750000], ['Copperleaf', 'DD', 1500000], ['Ironbark', 'Passed', 1250000], ['Quarry Hill', null, 750000]] as const
const STAGE = { name: 'Pipeline by stage', rows: 'Stage', value: { op: 'sum', column: 'Cheque' }, exclude: { Stage: 'Passed' }, form: 'chart' }
const TOTAL = { name: 'Pipeline', rows: null, value: { op: 'sum', column: 'Cheque' }, exclude: { Stage: 'Passed' }, form: 'number' }
const T0 = Date.parse('2026-12-03T09:00:00.000Z')
type Fig = { blockId: string; recalculated?: true; linked?: true; refused?: string; changed?: { label: string; from: string; to: string }[]; more?: number; dropped?: string[] }
type Out = { figures: Fig[]; next?: string[]; rev: number }

async function world() {
  const db = fakeDb()
  let now = T0
  const deps = { db, origin: 'https://app.test', jev: fakeJev(), now: () => now }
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
  const table = String((await ok('create_table', { name: 'Investors', preset: 'investors', request: 'make a CRM', workspace: acme })).table)
  await ok('write_rows', { table, action: 'create', request: 'add them', rows: INVESTORS.map(([title, stage, cheque]) => ({ title, values: { ...(stage ? { Stage: stage } : {}), Cheque: cheque } })) })
  await ok('write_pivot', { table, action: 'create', pivot: STAGE, request: 'pipeline by stage' })
  await ok('write_pivot', { table, action: 'create', pivot: TOTAL, request: 'the total' })
  const docId = String((await ok('create_doc', { title: 'Investor update', workspaceId: acme })).docId)
  await ok('create_block', { docId, after: 'end', markdown: 'November was busy.' })
  const doc = async () => parseDoc(String((await ok('get_doc', { docId })).markdown)).doc
  const figure = async (id: string) => (await doc()).blocks.find((b): b is FigureBlock => b.type === 'figure' && b.id === id)
  const link = async (pivot: string, form: string, who = ann) => call('recalculate', { docId, from: { table, pivot, form }, after: 'end', request: 'put the pipeline in' }, who)
  const linked = async (pivot: string, form: string) => {
    const r = await link(pivot, form)
    if (!r.ok) throw new Error(r.error.message)
    return (r.result as Out).figures[0].blockId
  }
  const recalc = (input: object, who = ann) => call('recalculate', { docId, request: 'recalculate', ...input }, who)
  const cheque = (row: string, v: number) => ok('write_rows', { table, action: 'update', rows: [{ row, values: { Cheque: v } }], request: 'update the cheque' })
  return { db, ok, call, acme, table, docId, doc, figure, link, linked, recalc, cheque, tick: (ms: number) => { now += ms } }
}

describe('recalculate', () => {
  it('with from: adds a figure filled from the pivot, linked, after the block named', async () => {
    const w = await world()
    const r = await w.link('Pipeline by stage', 'chart')
    expect(r).toMatchObject({ ok: true, result: { figures: [{ blockId: expect.any(String), linked: true }] } })
    const id = (r as unknown as { result: Out }).result.figures[0].blockId
    const f = await w.figure(id)
    expect(f?.kind).toBe('chart')
    expect(f?.body).toMatchObject({
      caption: 'Pipeline by stage',
      source: 'Investors',
      chart: { kind: 'bars', categories: ['Intro', 'Pitched', 'DD', 'No stage'], series: [{ name: 'Cheque', values: [0.75, 0.75, 1.5, 0.75] }], format: '£{v}m' },
      from: { table: w.table, pivot: expect.stringMatching(/^pv_/), form: 'chart', at: '2026-12-03T09:00:00.000Z' },
    })
    expect(f?.body.from?.changed).toBeUndefined()
    expect((await w.doc()).blocks.at(-1)).toMatchObject({ type: 'figure', id })
  })

  it('the table is the source only until the maker writes one: linking an existing figure keeps its own', async () => {
    const w = await world()
    const own = await w.ok('create_block', { docId: w.docId, after: 'end', figure: { kind: 'table', body: { table: { columns: [{ label: 'Stage' }, { label: 'Cheque' }], rows: [{ cells: ['Intro', '£1m'] }] }, source: 'CRM export, 3 Dec' } } }) as { changed: string[] }
    expect(await w.recalc({ figure: own.changed[0], from: { table: w.table, pivot: 'Pipeline by stage', form: 'table' } })).toMatchObject({ ok: true })
    expect((await w.figure(own.changed[0]))?.body).toMatchObject({ source: 'CRM export, 3 Dec', from: { table: w.table } })
    const bare = await w.ok('create_block', { docId: w.docId, after: 'end', figure: { kind: 'number', body: { number: { value: '3', caption: 'Funds' } } } }) as { changed: string[] }
    expect(await w.recalc({ figure: bare.changed[0], from: { table: w.table, pivot: 'Pipeline', form: 'number' } })).toMatchObject({ ok: true })
    expect((await w.figure(bare.changed[0]))?.body.source).toBe('Investors')
  })

  it('with no table change only `at` moves', async () => {
    const w = await world()
    const id = await w.linked('Pipeline by stage', 'chart')
    const before = await w.figure(id)
    w.tick(86_400_000)
    const r = await w.recalc({ figure: id })
    expect(r).toMatchObject({ ok: true, result: { figures: [{ blockId: id, recalculated: true }] } })
    expect((r as unknown as { result: Out }).result.next).toBeUndefined()
    const after = await w.figure(id)
    expect(after?.body).toEqual({ ...before?.body, from: { ...before?.body.from, at: '2026-12-04T09:00:00.000Z' } })
  })

  it('after a change: replaces the data, keeps the caption, writes changed and returns L1 in next', async () => {
    const w = await world()
    const id = await w.linked('Pipeline by stage', 'chart')
    await w.ok('update_block', { docId: w.docId, blockId: id, set: { caption: 'The pipeline in November' } })
    await w.cheque('INV-1', 1250000)
    const r = await w.recalc({ figure: id }) as { ok: true; result: Out }
    const changed = [{ label: 'Intro', from: '£0.8m', to: '£1.8m' }]
    expect(r.result.figures).toEqual([{ blockId: id, recalculated: true, changed }])
    expect(r.result.next).toEqual([`${id}: The figures changed when recalculated: Intro £0.8m → £1.8m. Check the caption and the text around it.`])
    const f = await w.figure(id)
    expect(f?.body.caption).toBe('The pipeline in November')
    expect(f?.body.chart?.series?.[0].values).toEqual([1.75, 0.75, 1.5, 0.75])
    expect(f?.body.from?.changed).toEqual(changed)
  })

  it('all: recalculates every linked figure in the doc, and writes the ones that succeed', async () => {
    const w = await world()
    const chart = await w.linked('Pipeline by stage', 'chart'), number = await w.linked('Pipeline', 'number')
    await w.cheque('INV-4', 2500000)
    await w.ok('write_pivot', { table: w.table, action: 'delete', pivot: { id: 'Pipeline by stage' }, request: 'drop it' })
    const r = await w.recalc({ all: true }) as { ok: true; result: Out }
    expect(r.result.figures).toEqual([
      { blockId: chart, refused: 'Investors no longer has the pivot this figure was made from. Unlink to keep the figure as it is.' },
      { blockId: number, recalculated: true, changed: [{ label: 'Pipeline', from: '£3.8m', to: '£4.8m' }] },
    ])
    expect((await w.figure(number))?.body.number?.value).toBe('£4.8m')
  })

  it('refuses, writing nothing: source missing, pivot broken, form no longer fits, another workspace, no write access', async () => {
    const w = await world()
    const id = await w.linked('Pipeline by stage', 'chart'), n = await w.linked('Pipeline', 'number')
    const refused = async (input: object, message: string, who = ann) => {
      const before = await w.doc()
      expect(await w.recalc(input, who)).toMatchObject({ ok: false, error: { code: 'refused', message } })
      expect(await w.doc()).toEqual(before)
    }
    // Viewers can't write the doc.
    expect(await w.recalc({ figure: id }, bob)).toMatchObject({ ok: false, error: { code: 'refused', message: 'You can view this doc, not edit it.' } })
    // A pivot that now has rows can't fill a single number.
    await w.ok('write_pivot', { table: w.table, action: 'update', pivot: { id: 'Pipeline', rows: 'Stage', form: 'table' }, request: 'by stage' })
    await refused({ figure: n }, "Pipeline now has rows, so it can't fill a single number. Make it a chart or table, or change the pivot.")
    // A pivot whose value column was deleted.
    const fields = (await w.ok('get_table', { table: w.table })).fields as { name: string }[]
    await w.ok('set_table', { table: w.table, fields: fields.filter((f) => f.name !== 'Cheque'), request: 'drop cheque' })
    await refused({ figure: id }, expect.stringMatching(/^Pipeline by stage uses a value column that was deleted/) as unknown as string)
    // The table is gone (here: a link to a table no one can read).
    const row = await w.db.getDoc(ann.id, w.docId)
    if (!row) throw new Error('no doc')
    await w.db.putDoc(ann.id, w.docId, 'Investor update', row.text.replace(w.table, 'rm_gone'), row.rev)
    await refused({ figure: id }, 'Source table not found. Unlink to keep the figure as it is.')
  })

  it('refuses a table in another workspace', async () => {
    const w = await world()
    const beta = await w.db.createWorkspace(ann.id, 'Beta')
    const other = String((await w.ok('create_table', { name: 'Beta CRM', preset: 'investors', request: 'x', workspace: beta })).table)
    await w.ok('write_pivot', { table: other, action: 'create', pivot: TOTAL, request: 'x' })
    expect(await w.call('recalculate', { docId: w.docId, from: { table: other, pivot: 'Pipeline', form: 'number' }, after: 'end', request: 'x' })).toMatchObject({
      ok: false, error: { code: 'refused', message: 'This table is in another workspace; link a table from Acme.' },
    })
  })

  it('refuses a form the pivot cannot fill when linking, and an unlinked figure', async () => {
    const w = await world()
    expect(await w.link('Pipeline by stage', 'number')).toMatchObject({ ok: false, error: { code: 'refused', message: "Pipeline by stage has rows, so it can't fill a single number. Make it a chart or table, or change the pivot." } })
    const plain = await w.ok('create_block', { docId: w.docId, after: 'end', figure: { kind: 'number', body: { number: { value: '3', caption: 'Funds' } } } }) as { changed: string[] }
    expect(await w.recalc({ figure: plain.changed[0] })).toMatchObject({ ok: false, error: { code: 'bad_input', message: `${plain.changed[0]} is not linked to a table.` } })
    expect(await w.recalc({ all: true })).toMatchObject({ ok: false, error: { code: 'bad_input', message: 'No figure in this doc is linked to a table.' } })
  })

  it('from is written only by recalculate: other writes may keep it, unlink it or dismiss changed, never add or alter it', async () => {
    const w = await world()
    const id = await w.linked('Pipeline by stage', 'chart')
    const from = (await w.figure(id))?.body.from
    const NO = 'Use recalculate with from to link a figure.'
    expect(await w.call('create_block', { docId: w.docId, after: 'end', figure: { kind: 'number', body: { number: { value: '3', caption: 'Funds' }, from: { ...from, form: 'number' } } } })).toMatchObject({ ok: false, error: { code: 'refused', message: NO } })
    expect(await w.call('update_block', { docId: w.docId, blockId: id, set: { 'from.pivot': 'pv_other' } })).toMatchObject({ ok: false, error: { code: 'refused', message: NO } })
    expect(await w.call('update_block', { docId: w.docId, blockId: id, set: { 'from.changed': [{ label: 'X', from: '1', to: '2' }] } })).toMatchObject({ ok: false, error: { code: 'refused', message: NO } })
    // Keeping it through an unrelated edit is fine, and so is the whole doc saved by hand.
    await w.ok('update_block', { docId: w.docId, blockId: id, set: { source: 'Investors CRM' } })
    expect((await w.figure(id))?.body.from).toEqual(from)
    await w.cheque('INV-1', 1250000)
    await w.recalc({ figure: id })
    expect((await w.figure(id))?.body.from?.changed).toHaveLength(1)
    await w.ok('update_block', { docId: w.docId, blockId: id, set: { 'from.changed': null } })
    expect((await w.figure(id))?.body.from?.changed).toBeUndefined()
    await w.ok('update_block', { docId: w.docId, blockId: id, set: { from: null } })
    expect((await w.figure(id))?.body.from).toBeUndefined()
    expect(serializeDoc(await w.doc())).not.toContain('"from"')
  })

  it('a restore puts back the figure as it was, link and all', async () => {
    const w = await world()
    const id = await w.linked('Pipeline by stage', 'chart')
    const before = await w.figure(id)
    await w.cheque('INV-1', 1250000)
    w.tick(60_000)
    await w.recalc({ figure: id })
    const versions = await w.ok('list_doc_versions', { docId: w.docId }) as { versions: { version: number }[] }
    const linkedAt = versions.versions[1].version
    expect(await w.call('restore_doc_version', { docId: w.docId, version: linkedAt })).toMatchObject({ ok: true })
    expect((await w.figure(id))?.body).toEqual(before?.body)
  })
})

// ── Slides (tasks.md T052, T053) ──

type SlideOut = { figures: { slideId: string; recalculated?: true; linked?: true; refused?: string; changed?: unknown[] }[]; next?: string[]; rev: number }

async function deckWorld(style: 'consulting' | 'pitch' = 'consulting') {
  const w = await world()
  const deckId = String((await w.ok('create_deck', { style, name: 'Board', workspaceId: w.acme })).deckId)
  const slide = async (id: string) => (await w.ok('read_slide', { deckId, slideId: id })).slide as Slide
  const link = (pivot: string, form: string, extra: object = {}) => w.call('recalculate', { deckId, from: { table: w.table, pivot, form }, after: 'end', request: 'put the pipeline on a slide', ...extra })
  const linked = async (pivot: string, form: string) => {
    const r = await link(pivot, form)
    if (!r.ok) throw new Error(r.error.message)
    return (r.result as SlideOut).figures[0].slideId
  }
  const recalc = (input: object, who = ann) => w.call('recalculate', { deckId, request: 'recalculate the board deck', ...input }, who)
  return { ...w, deckId, slide, link, linked, recalc }
}

describe('recalculate on a deck', () => {
  it('with from: adds a chart, table or number slide filled from the pivot, titled with its name, sourced, linked', async () => {
    const w = await deckWorld()
    const chart = await w.linked('Pipeline by stage', 'chart'), table = await w.linked('Pipeline by stage', 'table'), number = await w.linked('Pipeline', 'number')
    expect(await w.slide(chart)).toMatchObject({ template: 'chart', title: 'Pipeline by stage', source: 'Investors', chart: { categories: ['Intro', 'Pitched', 'DD', 'No stage'], format: '£{v}m' }, from: { table: w.table, form: 'chart' } })
    expect(await w.slide(table)).toMatchObject({ template: 'table', title: 'Pipeline by stage', from: { form: 'table' } })
    expect(await w.slide(number)).toMatchObject({ template: 'number', number: { value: '£3.8m' }, from: { form: 'number' } })
    const storyline = (await w.ok('get_deck', { deckId: w.deckId })).slides as { slideId: string }[]
    expect(storyline.map((s) => s.slideId)).toEqual([chart, table, number])
  })

  it('links an existing slide of the same kind, keeping its title and source', async () => {
    const w = await deckWorld()
    const made = await w.ok('create_slide', { deckId: w.deckId, request: 'x', slide: { template: 'number', number: { value: '3', caption: 'Funds in DD' }, source: 'CRM export' } }) as { slideId: string }
    expect(await w.recalc({ figure: made.slideId, from: { table: w.table, pivot: 'Pipeline', form: 'number' } })).toMatchObject({ ok: true, result: { figures: [{ slideId: made.slideId, linked: true }] } })
    expect(await w.slide(made.slideId)).toMatchObject({ number: { value: '£3.8m', caption: 'Funds in DD' }, source: 'CRM export', from: { form: 'number' } })
  })

  it('after a change: replaces the data, keeps the title, writes changed, and L1 asks about the title; none when nothing changed (SC-006)', async () => {
    const w = await deckWorld()
    const id = await w.linked('Pipeline by stage', 'chart')
    await w.ok('update_slide', { deckId: w.deckId, slideId: id, set: { title: 'Pipeline reached £3.8m in November, DD half of it' }, request: 'retitle' })
    const quiet = await w.recalc({ figure: id }) as { ok: true; result: SlideOut }
    expect(quiet.result.next).toBeUndefined()
    expect((await w.slide(id)).from?.changed).toBeUndefined()
    await w.cheque('INV-1', 1250000)
    const r = await w.recalc({ figure: id }) as { ok: true; result: SlideOut }
    expect(r.result.figures).toEqual([{ slideId: id, recalculated: true, changed: [{ label: 'Intro', from: '£0.8m', to: '£1.8m' }] }])
    expect(r.result.next).toEqual([`${id}: The figures changed when recalculated: Intro £0.8m → £1.8m. Check the title still holds.`])
    const s = await w.slide(id)
    expect(s.title).toBe('Pipeline reached £3.8m in November, DD half of it')
    expect(s.chart?.series?.[0].values).toEqual([1.75, 0.75, 1.5, 0.75])
    // R11 still fires: the title's £3.8m is no longer on the slide.
    const checks = (await w.ok('check_slide', { deckId: w.deckId, slideId: id })).checks as { id: string; ok: boolean }[]
    expect(checks.find((c) => c.id === 'L1')?.ok).toBe(false)
    expect(checks.find((c) => c.id === 'R11')?.ok).toBe(false)
    // Rewording the title clears it.
    const before = await w.ok('update_slide', { deckId: w.deckId, slideId: id, set: { 'chart.annotations': [] }, request: 'no marks' }) as { checks?: string[] }
    expect(before.checks?.some((c) => c.startsWith('L1:'))).toBe(true)
    const reworded = await w.ok('update_slide', { deckId: w.deckId, slideId: id, set: { title: 'Pipeline reached £4.8m in November' }, request: 'reword' }) as { checks?: string[]; warnings?: string[] }
    expect([...(reworded.checks ?? []), ...(reworded.warnings ?? [])].filter((c) => /^L\d/.test(c))).toEqual([])
    const after = (await w.ok('check_slide', { deckId: w.deckId, slideId: id })).checks as { id: string }[]
    expect(after.filter((c) => c.id.startsWith('L'))).toEqual([])
    expect((await w.slide(id)).from).toEqual({ table: w.table, pivot: expect.stringMatching(/^pv_/), form: 'chart', at: '2026-12-03T09:00:00.000Z' })
  })

  it('pitch: L1 asks about the subtitle', async () => {
    const w = await deckWorld('pitch')
    expect(await w.link('Pipeline by stage', 'chart')).toMatchObject({ ok: false, error: { code: 'bad_input', message: expect.stringContaining('subtitle: required') } })
    const r0 = await w.link('Pipeline by stage', 'chart', { title: 'Pipeline', subtitle: 'DD holds the most.' }) as { ok: true; result: SlideOut }
    const id = r0.result.figures[0].slideId
    expect(await w.slide(id)).toMatchObject({ title: 'Pipeline', subtitle: 'DD holds the most.' })
    await w.cheque('INV-1', 1250000)
    const r = await w.recalc({ figure: id }) as { ok: true; result: SlideOut }
    expect(r.result.next?.[0]).toMatch(/Check the subtitle still holds\.$/)
  })

  it('all: every linked slide in the deck; a hand edit of linked data warns (L2); from is never written directly', async () => {
    const w = await deckWorld()
    const chart = await w.linked('Pipeline by stage', 'chart'), number = await w.linked('Pipeline', 'number')
    const edited = await w.ok('update_slide', { deckId: w.deckId, slideId: chart, set: { 'chart.series[0].values[0]': 9 }, request: 'fix intro' }) as { warnings?: string[] }
    expect(edited.warnings).toContain(`${chart}: Linked to Investors · Pipeline by stage: Recalculate will replace this edit. Unlink to keep it.`)
    await w.cheque('INV-4', 2500000)
    const r = await w.recalc({ all: true }) as { ok: true; result: SlideOut }
    expect(r.result.figures.map((f) => [f.slideId, f.recalculated])).toEqual([[chart, true], [number, true]])
    expect((await w.slide(number)).number?.value).toBe('£4.8m')
    const NO = 'Use recalculate with from to link a figure.'
    expect(await w.call('update_slide', { deckId: w.deckId, slideId: number, set: { 'from.pivot': 'pv_other' }, request: 'x' })).toMatchObject({ ok: false, error: { code: 'refused', message: NO } })
    const from = (await w.slide(chart)).from
    expect(await w.call('create_slide', { deckId: w.deckId, request: 'x', slide: { template: 'number', number: { value: '3', caption: 'Funds' }, from: { ...from, form: 'number' } } })).toMatchObject({ ok: false, error: { code: 'refused', message: NO } })
  })

  it('refuses a table in another workspace, and a viewer', async () => {
    const w = await deckWorld()
    const beta = await w.db.createWorkspace(ann.id, 'Beta')
    const other = String((await w.ok('create_table', { name: 'Beta CRM', preset: 'investors', request: 'x', workspace: beta })).table)
    await w.ok('write_pivot', { table: other, action: 'create', pivot: TOTAL, request: 'x' })
    expect(await w.call('recalculate', { deckId: w.deckId, from: { table: other, pivot: 'Pipeline', form: 'number' }, after: 'end', request: 'x' })).toMatchObject({
      ok: false, error: { code: 'refused', message: 'This table is in another workspace; link a table from Acme.' },
    })
    const id = await w.linked('Pipeline', 'number')
    expect(await w.recalc({ figure: id }, bob)).toMatchObject({ ok: false, error: { code: 'refused' } })
  })

  it('takes a deck or a doc, not both', async () => {
    const w = await deckWorld()
    expect(await w.call('recalculate', { deckId: w.deckId, docId: w.docId, all: true, request: 'x' })).toMatchObject({ ok: false, error: { code: 'bad_input' } })
  })
})
