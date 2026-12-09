import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { mcpHandler } from '../../api/_lib/mcp'
import { runTool, type Caller, type ToolReply } from '../../api/_lib/deck-service'
import { parseDoc } from '../../src/engine/docs/parse'
import { serializeDoc } from '../../src/engine/docs/serialize'
import { validateDoc } from '../../src/engine/docs/validate'
import { BLOCK_STARTERS } from '../../src/engine/starters'
import { fakeDb } from './fake-db'
import { fakeJev } from './fakes'

const caller = (id = 'u1'): Caller => ({ user: { id, email: `${id}@x.y` }, client: 'Claude Code', key: `k_${id}` })
const start = (id: string) => structuredClone(BLOCK_STARTERS.find((s) => s.id === id)?.body)
const world = () => {
  const db = fakeDb(), deps = { db, origin: 'https://app.test', jev: fakeJev(), now: () => 1_000_000 }
  const call = (name: string, input: unknown, who = 'u1'): Promise<ToolReply> => runTool(name, input, caller(who), deps)
  const ok = async (name: string, input: unknown) => { const r = await call(name, input); if (!r.ok) throw new Error(`${name}: ${r.error.message}`); return r.result }
  return { db, call, ok }
}
type Blocks = { blockId: string; type: string; kind?: string; preview: string }[]
const roundTrips = (markdown: string) => { const d = parseDoc(markdown).doc; expect(parseDoc(serializeDoc(d)).doc).toEqual(d); expect(validateDoc(d).errors).toEqual([]) }

describe('doc tools', () => {
  it('build a doc block by block: every step reads back as the same doc', async () => {
    const { ok } = world()
    const made = await ok('create_doc', { title: 'Competitor teardown', subtitle: 'Five issuers' })
    const docId = String(made.docId)
    expect(made.links).toEqual({ edit: `https://app.test/doc/${docId}` })
    const head = await ok('create_block', { docId, after: 'end', markdown: '## Where each one wins' }) as { blocks: Blocks; changed: string[] }
    expect(head.changed).toEqual(['where-each-one-wins'])
    await ok('create_block', { docId, after: 'where-each-one-wins', markdown: 'Revolut leads on speed.' })
    const fig = await ok('create_block', { docId, after: 'end', figure: { kind: 'table', body: start('table') } }) as { changed: string[] }
    const upd = await ok('update_block', { docId, blockId: fig.changed[0], set: { 'table.rows[0].cells[1]': '£75k' } }) as { blocks: Blocks }
    let got = await ok('get_doc', { docId })
    expect(String(got.markdown)).toContain('£75k')
    const para = (got.blocks as Blocks).find((b) => b.type === 'paragraph')?.blockId ?? ''
    await ok('write_doc_text', { docId, blockId: para, markdown: 'Revolut leads on speed and price.' })
    await ok('create_block', { docId, after: 'end', figure: { kind: 'callout', body: start('callout') } })
    got = await ok('get_doc', { docId })
    await ok('move_block', { docId, blockId: fig.changed[0], after: 'start' })
    const last = ((await ok('get_doc', { docId })).blocks as Blocks).at(-1)?.blockId ?? ''
    await ok('delete_block', { docId, blockId: last })
    const end = await ok('get_doc', { docId })
    roundTrips(String(end.markdown))
    expect((end.blocks as Blocks)[0].blockId).toBe(fig.changed[0])
    expect(upd.blocks.map((b) => b.type)).toEqual(['paragraph', 'figure'])
    expect(end.outline).toEqual([{ blockId: 'where-each-one-wins', level: 2, text: 'Where each one wins' }])
  })

  it('refuse a stale or unknown block, both-or-neither, a broken figure and a red accent, changing nothing', async () => {
    const { ok, call } = world()
    const docId = String((await ok('create_doc', { title: 'D' })).docId)
    await ok('create_block', { docId, after: 'end', markdown: 'Words.' })
    const before = (await ok('get_doc', { docId })).rev
    expect(await call('write_doc_text', { docId, blockId: 't_gone', markdown: 'x' })).toMatchObject({ ok: false, error: { code: 'not_found', fix: expect.stringContaining('get_doc') } })
    expect(await call('create_block', { docId, after: 'end', markdown: 'x', figure: { kind: 'table', body: {} } })).toMatchObject({ ok: false, error: { code: 'bad_input', message: expect.stringContaining('exactly one') } })
    expect(await call('create_block', { docId, after: 'end' })).toMatchObject({ ok: false, error: { code: 'bad_input' } })
    expect(await call('create_block', { docId, after: 'end', figure: { kind: 'chart', body: {} } })).toMatchObject({ ok: false, error: { code: 'bad_input', message: expect.stringContaining('.chart') } })
    expect(await call('update_doc', { docId, accent: '#ff0000' })).toMatchObject({ ok: false, error: { code: 'bad_input', message: expect.stringContaining('accent') } })
    expect(await call('update_block', { docId, blockId: 'nope', set: { a: 1 } })).toMatchObject({ ok: false, error: { code: 'not_found' } })
    expect((await ok('get_doc', { docId })).rev).toBe(before)
  })

  it('update_doc renames the doc, and the name is the title', async () => {
    const { ok, db } = world()
    const docId = String((await ok('create_doc', { title: 'Old' })).docId)
    await ok('update_doc', { docId, title: 'New', subtitle: 'Sub' })
    expect((await db.getDoc('u1', docId))?.name).toBe('New')
    expect(await ok('get_doc', { docId })).toMatchObject({ title: 'New', subtitle: 'Sub', theme: 'ink' })
    await ok('update_doc', { docId, subtitle: null })
    expect('subtitle' in await ok('get_doc', { docId })).toBe(false)
  })

  it('list_docs lists the workspace’s docs; another user’s doc is not_found', async () => {
    const { ok, call } = world()
    const docId = String((await ok('create_doc', { title: 'Mine' })).docId)
    expect(await ok('list_docs', {})).toMatchObject({ docs: [{ docId, name: 'Mine' }] })
    expect(await call('get_doc', { docId }, 'u2')).toMatchObject({ ok: false, error: { code: 'not_found' } })
    expect(await call('create_block', { docId, after: 'end', markdown: 'x' }, 'u2')).toMatchObject({ ok: false, error: { code: 'not_found' } })
  })

  it('the competitor teardown, built through the tools, checks as warnings only and check_doc writes nothing', async () => {
    const { ok, db } = world()
    const docId = String((await ok('create_doc', { title: 'Competitor teardown' })).docId)
    await ok('create_block', { docId, after: 'end', markdown: '## Where the money is' })
    await ok('create_block', { docId, after: 'end', markdown: 'Revenue follows the account.' })
    await ok('create_block', { docId, after: 'end', figure: { kind: 'chart', body: start('chart') } })
    await ok('create_block', { docId, after: 'end', markdown: '## Where each one wins' })
    await ok('create_block', { docId, after: 'end', figure: { kind: 'table', body: start('table') } })
    await ok('create_block', { docId, after: 'end', figure: { kind: 'callout', body: start('callout') } })
    // One figure left without a source, so the check has something to say.
    const bare = await ok('create_block', { docId, after: 'end', figure: { kind: 'cards', body: { caption: 'Three issuers', cards: [{ value: '£50k', title: 'A', bullets: ['x'] }, { value: '£10k', title: 'B', bullets: ['y'] }, { value: '£100k', title: 'C', bullets: ['z'] }] } } }) as { changed: string[] }
    const text = (await db.getDoc('u1', docId))?.text, rev = (await db.getDoc('u1', docId))?.rev
    const r = await ok('check_doc', { docId }) as { checks: { blockId: string; id: string; ok: boolean }[] }
    expect(r.checks.some((c) => c.blockId === bare.changed[0] && c.id === 'R8' && !c.ok)).toBe(true)
    expect(r.checks.some((c) => !c.ok)).toBe(true)
    expect((await db.getDoc('u1', docId))?.text).toBe(text)
    expect((await db.getDoc('u1', docId))?.rev).toBe(rev)
    expect(validateDoc(parseDoc(text ?? '').doc).errors).toEqual([])
  })

  it('propose_block stores a checked proposal', async () => {
    const { ok, db } = world()
    const docId = String((await ok('create_doc', { title: 'P' })).docId)
    await ok('create_block', { docId, after: 'end', markdown: 'One two three.' })
    const para = ((await ok('get_doc', { docId })).blocks as Blocks).find((b) => b.type === 'paragraph')?.blockId ?? ''
    expect(para).not.toBe('')
    const r = await ok('propose_block', { docId, blockIds: [para], mode: 'replace', markdown: 'One two three.', label: 'Same', why: 'Reformat only' }) as { proposed: string; keeps: string; mode: string }
    expect(r).toMatchObject({ keeps: 'all', mode: 'replace' })
    expect((await db.docProposals('u1', docId))?.some((p) => p.id === r.proposed)).toBe(true)
  })

  it('propose_block refuses a text proposal that drops words', async () => {
    const { ok, call } = world()
    const docId = String((await ok('create_doc', { title: 'P' })).docId)
    await ok('create_block', { docId, after: 'end', markdown: 'One two three.' })
    const para = ((await ok('get_doc', { docId })).blocks as Blocks).find((b) => b.type === 'paragraph')?.blockId ?? ''
    expect(para).not.toBe('')
    expect(await call('propose_block', { docId, blockIds: [para], mode: 'replace', markdown: 'One two.', label: 'Cut', why: 'Shorter' })).toMatchObject({
      ok: false,
      error: { code: 'bad_input', message: expect.stringContaining('every word') },
    })
  })

  it('check_doc lists D7 first on the wall-of-text fixture and makes no jev call when the doc has no tables', async () => {
    const jev = fakeJev()
    const db = fakeDb()
    const deps = { db, origin: 'https://app.test', jev, now: () => 1_000_000 }
    const call = (name: string, input: unknown) => runTool(name, input, caller(), deps)
    const ok = async (name: string, input: unknown) => { const r = await call(name, input); if (!r.ok) throw new Error(`${name}: ${r.error.message}`); return r.result }
    await db.ensureWorkspace({ id: 'u1', email: 'u1@x.y', name: '' })
    const ws = (await db.listWorkspaces('u1'))[0]?.id ?? ''
    expect(ws).not.toBe('')
    const fixture = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../fixtures/docs/wall-of-text.md'), 'utf8')
    const docId = 'doc_wall'
    await db.putDoc('u1', docId, 'Reels', serializeDoc(parseDoc(fixture).doc), 0, ws)
    const r = await ok('check_doc', { docId }) as { checks: { id: string; ok: boolean }[]; next?: string }
    expect(r.checks[0]).toMatchObject({ id: 'D7', ok: false })
    expect(jev.calls).toHaveLength(0)
    expect(r.next).toContain('Walls of text first')
  })
})

describe('a write returns what changed, the doc’s shape and every problem', () => {
  // 30 blocks: a ## heading, then 4 paragraphs, six times. Block 2 holds a readability problem (_x_ for italics).
  const markdown = Array.from({ length: 6 }, (_, s) => [`## Section ${s + 1}`, ...Array.from({ length: 4 }, (_, p) => (s === 0 && p === 0 ? 'Paragraph one has _stray_ underscores.' : `Paragraph ${s + 1}.${p + 1} says something about the market in a plain sentence.`))].join('\n\n')).join('\n\n')
  const thirty = async () => {
    const w = world(), docId = String((await w.ok('create_doc', { title: 'Thirty' })).docId)
    const full = await w.ok('create_block', { docId, after: 'end', markdown })
    const blocks = (await w.ok('get_doc', { docId })).blocks as Blocks
    return { ...w, docId, blocks, full }
  }

  it('a text write returns the block and its neighbours, the count and the whole outline', async () => {
    const { ok, docId, blocks } = await thirty()
    expect(blocks).toHaveLength(30)
    const r = await ok('write_doc_text', { docId, blockId: blocks[14].blockId, markdown: 'A new fifteenth block.' }) as { blocks: Blocks; count: number; outline: unknown[]; changed: string[] }
    expect(r.blocks.map((b) => b.preview)).toEqual([blocks[13].preview, 'A new fifteenth block.', blocks[15].preview])
    expect(r.count).toBe(30)
    expect(r.outline).toHaveLength(6)
  })

  it('create_block at the start returns it and the block after it', async () => {
    const { ok, docId, blocks } = await thirty()
    const r = await ok('create_block', { docId, after: 'start', markdown: 'First words.' }) as { blocks: Blocks }
    expect(r.blocks.map((b) => b.preview)).toEqual(['First words.', blocks[0].preview])
  })

  it('a problem in block 2 is still reported after a write to block 28, and the result is under half the old size', async () => {
    const { ok, docId, blocks, full } = await thirty()
    const r = await ok('write_doc_text', { docId, blockId: blocks[27].blockId, markdown: 'Block twenty-eight, rewritten.' }) as { suggestions?: string[] }
    expect((r.suggestions ?? []).some((x) => x.startsWith(`${blocks[1].blockId}:`))).toBe(true)
    // The write that made all 30 blocks shows them all; a one-block write on the same doc is less than half that.
    expect(JSON.stringify(r).length).toBeLessThan(JSON.stringify(full).length / 2)
  })
})

describe('create_doc takes the whole doc as Markdown', () => {
  const pipe = [`| ${Array.from({ length: 7 }, (_, j) => (j ? `Measure ${j}` : 'Market')).join(' | ')} |`, `|${' --- |'.repeat(7)}`,
    ...Array.from({ length: 25 }, (_, i) => `| ${Array.from({ length: 7 }, (_, j) => (j ? `${(i + 1) * j}` : `Market ${i + 1}`)).join(' | ')} |`)].join('\n')
  const markdown = ['## Where we stand', 'Issuers compete on _speed_ more than price.', '- Speed\n- Price', '## The markets', pipe].join('\n\n')

  it('one call makes every block, checked over the whole doc', async () => {
    const { ok } = world()
    const r = await ok('create_doc', { title: 'Markets', markdown }) as { docId: string; links: unknown; blocks: Blocks; count: number; suggestions?: string[] }
    expect(r.blocks.map((b) => b.kind ?? b.type)).toEqual(['heading', 'paragraph', 'bullets', 'heading', 'table'])
    expect(r.count).toBe(5)
    expect(r.links).toEqual({ edit: `https://app.test/doc/${r.docId}` })
    // The _italic_ in block 2 is a readability problem, reported at once.
    expect((r.suggestions ?? []).some((x) => x.startsWith(`${r.blocks[1].blockId}:`))).toBe(true)
    const got = await ok('get_doc', { docId: r.docId }) as { blocks: Blocks; markdown: string }
    expect(got.blocks).toHaveLength(5)
    roundTrips(got.markdown)
  })

  it('a bad line is refused by its line in the Markdown, and no doc is made', async () => {
    const { call, ok } = world()
    const r = await call('create_doc', { title: 'Bad', markdown: 'Intro.\n\n# A title heading' })
    expect(r.ok).toBe(false)
    if (!r.ok) { expect(r.error.code).toBe('bad_input'); expect(r.error.message).toContain('line 3') }
    expect((await ok('list_docs', {}) as { docs: unknown[] }).docs).toHaveLength(0)
  })
})

describe('guide and templates for docs', () => {
  it('get_guide doc, list_templates doc and get_template doc', async () => {
    const { ok } = world()
    const g = await ok('get_guide', { style: 'doc' }) as { guide: string }
    expect(g.guide).toContain('caption')
    expect(g.guide).toContain('wall of text'); expect(g.guide).toContain('add_alternatives'); expect(g.guide).not.toContain('propose_block')
    const l = await ok('list_templates', { style: 'doc' }) as { templates: { template: string }[] }
    expect(l.templates.map((t) => t.template)).toEqual(expect.arrayContaining(['chart', 'table', 'callout']))
    const t = await ok('get_template', { template: 'chart', style: 'doc' }) as { card: { fields: Record<string, unknown>; rules: string[] }; example: unknown }
    expect(Object.keys(t.card.fields)).not.toContain('title')
    expect(Object.keys(t.card.fields)).toContain('caption')
    const body = t.example as Record<string, unknown>
    expect(validateDoc({ title: 'x', blocks: [{ type: 'figure', kind: 'chart', id: 'c', body }] }).errors).toEqual([])
    const tab = await ok('get_template', { template: 'table', style: 'doc' })
    expect(JSON.stringify(tab)).toContain('scrolls')
    expect(await ok('get_template', { template: 'callout', style: 'doc' })).toMatchObject({ card: { fields: { tone: expect.anything() } } })
  })
})

describe('docs over MCP', () => {
  it('lists the doc tools with annotations, and serves the doc guide as a resource', async () => {
    const db = fakeDb(), handle = mcpHandler({ userFrom: async () => ({ id: 'u1', email: 'a@b.c', name: '', via: 'key' }), db: () => db, jev: fakeJev() })
    const fetcher: typeof fetch = async (input, init) => handle(new Request(input instanceof Request ? input : String(input), init))
    const c = new Client({ name: 'test', version: '1' })
    await c.connect(new StreamableHTTPClientTransport(new URL('https://app.test/mcp/v1'), { fetch: fetcher }))
    const { tools } = await c.listTools()
    expect(tools.find((t) => t.name === 'get_doc')?.annotations).toMatchObject({ readOnlyHint: true })
    expect(tools.find((t) => t.name === 'check_doc')?.annotations).toMatchObject({ readOnlyHint: true })
    expect(tools.find((t) => t.name === 'delete_block')?.annotations).toMatchObject({ destructiveHint: true })
    const made = await c.callTool({ name: 'create_doc', arguments: { title: 'Over MCP' } })
    expect(made.structuredContent).toMatchObject({ title: 'Over MCP' })
    const res = await c.readResource({ uri: 'smartchart://guide/doc' })
    expect(String((res.contents[0] as { text: string }).text)).toContain('# What a doc is')
  })
})
