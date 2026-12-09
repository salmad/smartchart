import { describe, expect, it } from 'vitest'
import { fakeDb, type FakeDb } from './fake-db'
import { fakeJev } from './fakes'
import { runTool } from '../../api/_lib/deck-service'
import { carryAll, carryDoc, LABEL, type CarryPort, type CarryRow, type StoredProposal } from '../../scripts/carry-proposals'
import { recordDocVersion } from '../../api/_lib/versions'
import { identify } from '../../src/engine/docs/ops'
import { parseDoc } from '../../src/engine/docs/parse'
import type { AlternativesBlock } from '../../src/engine/docs/types'

const TEXT = `---
title: Memo
---

## Plan {#plan}

Revenue reached **774** in Q3 per "Board pack".

Costs held flat.
`

const ids = (text: string) => identify(parseDoc(text).doc).filter((x) => x.block.type === 'paragraph').map((x) => x.id)
const groupsOf = (text: string) => parseDoc(text).doc.blocks.filter((b): b is AlternativesBlock => b.type === 'alternatives')
const proposal = (over: Partial<StoredProposal>): StoredProposal =>
  ({ id: 'p1', blockIds: [], mode: 'replace', label: 'Tighter', why: 'Easier to scan', by: 'Occam', at: 5, rev: 1, ...over })
const table = (cells: string[][]) => ({ kind: 'table' as const, body: { caption: 'Revenue', source: 'Board pack',
  table: { columns: [{ label: 'Quarter' }, { label: 'Revenue' }], rows: cells.map((c) => ({ cells: c })) } } })

describe('carryDoc', () => {
  it('a text proposal becomes a group: the original shown, the proposal as the first other way', () => {
    const [first] = ids(TEXT)
    const r = carryDoc(TEXT, [proposal({ blockIds: [first], markdown: 'Revenue reached **774** in Q3, per "Board pack".' })])
    expect(r.carried).toBe(1)
    const [g] = groupsOf(r.text)
    expect(g.shown.axis).toBe('original')
    expect(g.blocks).toHaveLength(1)
    expect(g.blocks[0]).toMatchObject({ type: 'paragraph', text: 'Revenue reached **774** in Q3 per "Board pack".' })
    expect(g.others).toHaveLength(1)
    expect(g.others[0].markdown).toBe('Revenue reached **774** in Q3, per "Board pack".')
    expect(g.others[0].meta).toMatchObject({ by: 'Occam', trigger: 'agent', at: 5, why: 'Easier to scan' })
    // The rest of the doc is untouched.
    expect(r.text).toContain('Costs held flat.')
    expect(r.text).toContain('## Plan {#plan}')
  })

  it('a figure that drops words is added in front of the original, as approving it did', () => {
    const [first] = ids(TEXT)
    // The table leaves out 774, so approving it put the table above the paragraph.
    const r = carryDoc(TEXT, [proposal({ blockIds: [first], figure: table([['Q3', '100']]) })])
    const [g] = groupsOf(r.text)
    const other = parseDoc(`---\ntitle: x\n---\n\n${g.others[0].markdown}\n`).doc.blocks
    expect(other.map((b) => b.type)).toEqual(['figure', 'paragraph'])
    expect(g.others[0].meta.keeps?.keeps).not.toBe('drops')
  })

  it('a figure that keeps every fact replaces the run in its way', () => {
    const [, second] = ids(TEXT)
    const fig = { kind: 'table' as const, body: { caption: 'Costs held flat', source: 'Memo', table: { columns: [{ label: 'Costs' }, { label: 'Change' }], rows: [{ cells: ['Costs', 'flat'] }] } } }
    const r = carryDoc(TEXT, [proposal({ blockIds: [second], figure: fig })])
    const [g] = groupsOf(r.text)
    const other = parseDoc(`---\ntitle: x\n---\n\n${g.others[0].markdown}\n`).doc.blocks
    expect(other.map((b) => b.type)).toEqual(['figure'])
  })

  it('two proposals on the same block join one group', () => {
    const [first] = ids(TEXT)
    const r = carryDoc(TEXT, [
      proposal({ id: 'p1', blockIds: [first], markdown: 'Revenue reached **774** in Q3, per "Board pack".' }),
      proposal({ id: 'p2', blockIds: [first], figure: table([['Q3', '774']]) }),
    ])
    expect(r.carried).toBe(2)
    const gs = groupsOf(r.text)
    expect(gs).toHaveLength(1)
    expect(gs[0].others).toHaveLength(2)
  })

  it('a proposal whose blocks are gone is skipped with the reason, and the doc is unchanged', () => {
    const r = carryDoc(TEXT, [proposal({ blockIds: ['p-gone'], markdown: 'x' })])
    expect(r.carried).toBe(0)
    expect(r.text).toBe(TEXT)
    expect(r.skipped).toEqual([{ id: 'p1', why: expect.stringContaining('p-gone') }])
  })
})

const caller = { user: { id: 'u1', email: 'u1@x.y' }, client: 'Claude Code', key: 'k' }

/** The script's port over the fake db: docs and versions in the fake, proposals beside them (the column goes in T056). */
function portOver(db: FakeDb, proposals: Map<string, StoredProposal[]>): CarryPort & { saves: number } {
  const port = {
    saves: 0,
    pending: async (): Promise<CarryRow[]> => [...proposals.entries()].filter(([, ps]) => ps.length).flatMap(([id, ps]) => {
      const d = db.docs.get(id)
      return d ? [{ id, user: d.user, name: d.name, text: d.text, rev: d.rev, proposals: structuredClone(ps) }] : []
    }),
    save: async (row: CarryRow, text: string | null) => {
      if (text === null) { proposals.set(row.id, []); return row.rev }
      const r = await db.putDoc(row.user, row.id, row.name, text, row.rev)
      if (typeof r !== 'object' || !('rev' in r)) return null
      port.saves++
      proposals.set(row.id, [])
      return r.rev
    },
    version: (row: CarryRow, text: string, rev: number) => recordDocVersion(db, row.user, row.id, text, 'Occam', rev, LABEL, 1_000_000),
  }
  return port
}

async function setup() {
  const db = fakeDb(), d = { db, origin: 'https://app.test', jev: fakeJev(), now: () => 1_000_000 }
  const made = await runTool('create_doc', { title: 'Memo' }, caller, d)
  const id = made.ok ? String(made.result.docId) : ''
  const doc = db.docs.get(id)
  if (!doc) throw new Error('no doc')
  doc.text = TEXT
  const [first, second] = ids(TEXT)
  const proposals = new Map([[id, [
    proposal({ id: 'p1', blockIds: [first], markdown: 'Revenue reached **774** in Q3, per "Board pack".' }),
    proposal({ id: 'p2', blockIds: [second], markdown: 'Costs held **flat**.' }),
  ]]])
  return { db, id, proposals, port: portOver(db, proposals) }
}

describe('carryAll', () => {
  it('saves each doc once, with the label, and the proposals are gone', async () => {
    const { db, id, proposals, port } = await setup()
    const before = db.docs.get(id)?.rev ?? 0
    const r = await carryAll(port, true)
    expect(r).toMatchObject({ docs: 1, carried: 2, skipped: 0, conflicts: 0 })
    expect(port.saves).toBe(1)
    expect(db.docs.get(id)?.rev).toBe(before + 1)
    expect(groupsOf(db.docs.get(id)?.text ?? '')).toHaveLength(2)
    expect(proposals.get(id)).toEqual([])
    const versions = db.docVersions.filter((v) => v.doc === id)
    expect(versions.at(-1)).toMatchObject({ label: LABEL, by: 'Occam' })
  })

  it('running twice changes nothing (SC-010)', async () => {
    const { db, id, port } = await setup()
    await carryAll(port, true)
    const text = db.docs.get(id)?.text, rev = db.docs.get(id)?.rev, versions = db.docVersions.length
    expect(await carryAll(port, true)).toMatchObject({ docs: 0, carried: 0 })
    expect(db.docs.get(id)?.text).toBe(text)
    expect(db.docs.get(id)?.rev).toBe(rev)
    expect(db.docVersions.length).toBe(versions)
  })

  it('a dry run counts and writes nothing', async () => {
    const { db, id, proposals, port } = await setup()
    expect(await carryAll(port, false)).toMatchObject({ docs: 1, carried: 2 })
    expect(db.docs.get(id)?.text).toBe(TEXT)
    expect(proposals.get(id)).toHaveLength(2)
  })

  it('a doc saved meanwhile is a conflict: left as it was, its proposals kept for the next run', async () => {
    const { db, id, proposals, port } = await setup()
    const pending = port.pending
    port.pending = async () => { const rows = await pending(); const d = db.docs.get(id); if (d) d.rev++; return rows }
    expect(await carryAll(port, true)).toMatchObject({ docs: 0, conflicts: 1 })
    expect(db.docs.get(id)?.text).toBe(TEXT)
    expect(proposals.get(id)).toHaveLength(2)
  })

  it('a doc whose proposals all point at blocks that are gone has them cleared without a save', async () => {
    const { db, id, proposals, port } = await setup()
    proposals.set(id, [proposal({ blockIds: ['p-gone'], markdown: 'x' })])
    const rev = db.docs.get(id)?.rev
    expect(await carryAll(port, true)).toMatchObject({ docs: 0, carried: 0, skipped: 1 })
    expect(db.docs.get(id)?.rev).toBe(rev)
    expect(proposals.get(id)).toEqual([])
  })
})
