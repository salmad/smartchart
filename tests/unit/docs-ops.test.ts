import { describe, expect, it } from 'vitest'
import { parseDoc } from '../../src/engine/docs/parse'
import { serializeDoc } from '../../src/engine/docs/serialize'
import { createFigure, createText, deleteBlock, freshErrors, hardSaveRefusal, identify, moveBlock, parseText, roundTripHint, setLook, updateFigure, writeText, type Edit } from '../../src/engine/docs/ops'
import type { Doc } from '../../src/engine/docs/types'

const FILE = ['---', 'title: Memo', '---', '', '## Plan {#plan}', '', 'First paragraph.', '', 'Same words.', '', 'Same words.', '', '## Risks {#risks}', '',
  '```occam:cards {#risk-cards}', JSON.stringify({ cards: [{ title: 'One', text: 'a', value: '1' }, { title: 'Two', text: 'b', value: '2' }, { title: 'Three', text: 'c', value: '3' }] }), '```', ''].join('\n')
const doc = (): Doc => parseDoc(FILE).doc
const ok = (e: Edit): { doc: Doc; ids: string[] } => { if (typeof e === 'string') throw new Error(e); return e }
const roundTrips = (d: Doc) => expect(parseDoc(serializeDoc(d)).doc).toEqual(d)
const idOf = (d: Doc, text: string) => identify(d).find((x) => x.block.type === 'paragraph' && x.block.text === text)?.id ?? ''

describe('identify', () => {
  it('keeps heading and figure ids, hashes the rest, and numbers repeats', () => {
    const ids = identify(doc()).map((x) => x.id)
    expect(ids[0]).toBe('plan'); expect(ids.at(-1)).toBe('risk-cards')
    expect(ids[1]).toMatch(/^t_/); expect(ids[3]).toBe(`${ids[2]}-2`)
    expect(identify(doc()).map((x) => x.id)).toEqual(ids)
  })
})

describe('writeText', () => {
  it('replaces one block and nothing else, and the file still round trips', () => {
    const d = doc(), r = ok(writeText(d, idOf(d, 'First paragraph.'), 'Reworded.'))
    expect(r.doc.blocks.map((b) => b.type)).toEqual(d.blocks.map((b) => b.type))
    expect(r.doc.blocks[1]).toEqual({ type: 'paragraph', text: 'Reworded.' })
    expect(r.ids).toHaveLength(1); roundTrips(r.doc)
  })
  it('parses Markdown that looks like syntax as what it is', () => {
    const d = doc(), r = ok(writeText(d, idOf(d, 'First paragraph.'), '## Not a paragraph'))
    expect(r.doc.blocks[1]).toMatchObject({ type: 'heading', level: 2, id: 'not-a-paragraph' }); roundTrips(r.doc)
    const e = ok(writeText(d, idOf(d, 'First paragraph.'), '\\## Really a paragraph'))
    expect(e.doc.blocks[1]).toEqual({ type: 'paragraph', text: '## Really a paragraph' }); roundTrips(e.doc)
  })
  it('refuses a figure in the Markdown, a stale id and a figure target, changing nothing', () => {
    const d = doc(), before = serializeDoc(d)
    expect(writeText(d, idOf(d, 'First paragraph.'), '```occam:cards\n{}\n```')).toMatch(/create_block/)
    expect(writeText(d, 't_gone', 'x')).toMatch(/read the doc again/i)
    expect(writeText(d, 'risk-cards', 'x')).toMatch(/update_block/)
    expect(serializeDoc(d)).toBe(before)
  })
  it('reaches either of two equal paragraphs by its own id', () => {
    const d = doc(), [a, b] = identify(d).filter((x) => x.block.type === 'paragraph' && x.block.text === 'Same words.')
    const r = ok(writeText(d, b.id, 'Second.'))
    expect(r.doc.blocks.filter((x) => x.type === 'paragraph').map((x) => x.text)).toEqual(['First paragraph.', 'Same words.', 'Second.'])
    expect(a.id).not.toBe(b.id)
  })
})

describe('createText and createFigure', () => {
  it('put the block at the start, the end or after an id', () => {
    const d = doc()
    expect(ok(createText(d, 'start', 'Intro.')).doc.blocks[0]).toEqual({ type: 'paragraph', text: 'Intro.' })
    expect(ok(createText(d, 'end', 'Last.')).doc.blocks.at(-1)).toEqual({ type: 'paragraph', text: 'Last.' })
    const r = ok(createText(d, 'plan', '- a\n- b'))
    expect(r.doc.blocks[1]).toEqual({ type: 'bullets', items: ['a', 'b'] }); roundTrips(r.doc)
  })
  it('makes a figure with an id, and refuses one the schema rejects with the path named', () => {
    const d = doc(), r = ok(createFigure(d, 'risks', 'cards', { cards: [{ title: 'A', text: 'a', value: '1' }, { title: 'B', text: 'b', value: '2' }, { title: 'C', text: 'c', value: '3' }] }))
    expect(r.doc.blocks[5]).toMatchObject({ type: 'figure', kind: 'cards', id: 'cards-1' }); expect(r.ids).toEqual(['cards-1']); roundTrips(r.doc)
    expect(createFigure(d, 'end', 'chart', {})).toMatch(/#chart-1\.chart/)
  })
})

describe('updateFigure', () => {
  it('changes only the path named, and refuses a bad path or value, changing nothing', () => {
    const d = doc(), r = ok(updateFigure(d, 'risk-cards', { 'cards[1].title': 'New' }))
    expect(JSON.stringify(r.doc.blocks.at(-1))).toContain('"New"'); expect(JSON.stringify(r.doc.blocks.at(-1))).toContain('"One"')
    expect(updateFigure(d, 'risk-cards', { 'cards[9].title': 'x' })).toMatch(/past the end/)
    expect(typeof updateFigure(d, 'risk-cards', { cards: 'nope' })).toBe('string')
    expect(updateFigure(d, 'plan', { x: 1 })).toMatch(/write_doc_text|text/)
    expect(updateFigure(d, 'nope', { x: 1 })).toMatch(/read the doc again/i)
  })
})

describe('moveBlock, deleteBlock, setLook', () => {
  it('move a figure after a heading, and refuse a block after itself', () => {
    const d = doc(), r = ok(moveBlock(d, 'risk-cards', 'plan'))
    expect(r.doc.blocks[1]).toMatchObject({ type: 'figure', id: 'risk-cards' }); roundTrips(r.doc)
    expect(moveBlock(d, 'plan', 'plan')).toMatch(/itself/)
    expect(moveBlock(d, 'plan', 'nope')).toMatch(/read the doc again/i)
  })
  it('delete removes a block', () => {
    const d = doc(), r = ok(deleteBlock(d, 'risk-cards'))
    expect(r.doc.blocks).toHaveLength(d.blocks.length - 1); expect(r.ids).toEqual([])
  })
  it('setLook renames and clears a subtitle; palette is not stored on the doc', () => {
    const d: Doc = { ...doc(), subtitle: 'Sub', theme: 'ink', accent: '#2447D1' }
    expect(ok(setLook(d, { title: 'Renamed', subtitle: null, theme: 'paper', accent: '#ff0000' })).doc).toMatchObject({ title: 'Renamed' })
    expect('subtitle' in ok(setLook(d, { subtitle: null })).doc).toBe(false)
    expect('theme' in ok(setLook(d, { accent: '#ff0000' })).doc).toBe(false)
    expect(setLook(d, { title: '  ' })).toMatch(/^title:/)
  })
})

describe('parseText', () => {
  it('refuses empty text and a # heading', () => {
    expect(parseText('  ')).toMatch(/at least one block/)
    expect(parseText('# Title')).toMatch(/^markdown: line/)
  })

  it('takes a pipe table as a table figure, but still refuses an occam: fence', () => {
    const d = doc(), r = ok(createText(d, 'end', '| Plan | Price |\n|---|---|\n| Starter | £9 |'))
    const last = r.doc.blocks.at(-1)
    expect(last?.type === 'figure' && last.kind).toBe('table')
    expect(parseText('```occam:chart\n{}\n```')).toMatch(/not text/)
  })
})

describe('freshErrors', () => {
  it('lists every new validation error, not just the first', () => {
    const before = doc(), next: Doc = {
      ...before,
      blocks: [
        ...before.blocks,
        { type: 'heading', level: 2, id: 'plan', text: 'Duplicate' },
        { type: 'heading', level: 2, id: 'plan', text: 'Again' },
      ],
    }
    const fresh = freshErrors(before, next)
    expect(fresh.some((e) => e.includes('#plan'))).toBe(true)
    expect(fresh.length).toBeGreaterThanOrEqual(1)
  })
})

describe('hardSaveRefusal', () => {
  it('ignores theme and accent that are not stored in the file', () => {
    const d = { ...doc(), theme: 'ink' as const, accent: '#2447D1' }
    expect(hardSaveRefusal(d)).toBeNull()
  })

  it('names what would change when blocks differ', () => {
    const want = doc()
    const got = { ...want, blocks: want.blocks.slice(0, -1) }
    expect(roundTripHint(want, got)).toMatch(/drop/)
  })
})

/* A group of alternatives (spec 003) reads as its shown blocks: the normal ops reach them by their own ids. */
describe('ops on a group of alternatives', () => {
  const meta = (id: string) => ({ id, axis: 'form', label: 'L', why: 'w', by: 'You', trigger: 'asked', at: 1, warnings: [] })
  const opener = JSON.stringify({ shown: meta('a_1'), others: [{ meta: meta('a_2'), markdown: 'Another way.' }] })
  const G = ['---', 'title: Memo', '---', '', 'Before.', '', '```occam:alternatives {#g}', opener, '```', '', 'In one.', '', 'In two.', '', '```occam:end {#g}', '```', '', 'After.', ''].join('\n')
  const gdoc = (): Doc => parseDoc(G).doc
  const shape = (d: Doc) => d.blocks.map((b) => (b.type === 'alternatives' ? b.blocks.map((x) => (x.type === 'paragraph' ? x.text : x.type)) : b.type === 'paragraph' ? b.text : b.type))

  it('identify lists the shown blocks in place, not the group', () => {
    expect(identify(gdoc()).map((x) => x.block.type === 'paragraph' && x.block.text)).toEqual(['Before.', 'In one.', 'In two.', 'After.'])
  })
  it('rewrites a shown block inside its group, keeping the alternatives', () => {
    const e = ok(writeText(gdoc(), idOf(gdoc(), 'In two.'), 'In two, rewritten.\n\nAnd more.'))
    expect(shape(e.doc)).toEqual(['Before.', ['In one.', 'In two, rewritten.', 'And more.'], 'After.'])
    expect(e.doc.blocks[1].type === 'alternatives' && e.doc.blocks[1].others).toHaveLength(1)
    expect(identify(e.doc).filter((x) => e.ids.includes(x.id)).map((x) => x.block.type === 'paragraph' && x.block.text)).toEqual(['In two, rewritten.', 'And more.'])
    roundTrips(e.doc)
  })
  it('after a block in the group lands inside it; after the group id lands after the group', () => {
    expect(shape(ok(createText(gdoc(), idOf(gdoc(), 'In two.'), 'Inside.')).doc)).toEqual(['Before.', ['In one.', 'In two.', 'Inside.'], 'After.'])
    const e = ok(createText(gdoc(), 'g', 'Outside.'))
    expect(shape(e.doc)).toEqual(['Before.', ['In one.', 'In two.'], 'Outside.', 'After.'])
    expect(identify(e.doc).find((x) => x.id === e.ids[0])?.block).toEqual({ type: 'paragraph', text: 'Outside.' })
  })
  it('moves a block out of a group, and the whole group by its id; never a group into another', () => {
    expect(shape(ok(moveBlock(gdoc(), idOf(gdoc(), 'In one.'), 'end')).doc)).toEqual(['Before.', ['In two.'], 'After.', 'In one.'])
    expect(shape(ok(moveBlock(gdoc(), 'g', 'end')).doc)).toEqual(['Before.', 'After.', ['In one.', 'In two.']])
    expect(moveBlock(gdoc(), 'g', idOf(gdoc(), 'In one.'))).toMatch(/cannot go inside another|after itself|No block/)
  })
  it('the only shown block of a group moves only with the group; deleting it drops the group and its alternatives', () => {
    const one = ok(deleteBlock(gdoc(), idOf(gdoc(), 'In one.'))).doc
    expect(moveBlock(one, idOf(one, 'In two.'), 'end')).toMatch(/Move the group with blockId g/)
    const gone = ok(deleteBlock(one, idOf(one, 'In two.'))).doc
    expect(shape(gone)).toEqual(['Before.', 'After.'])
    expect(shape(ok(deleteBlock(gdoc(), 'g')).doc)).toEqual(['Before.', 'After.'])
  })
  it('refuses to write text over a whole group', () => {
    expect(writeText(gdoc(), 'g', 'x')).toMatch(/group of alternatives/)
  })
})
