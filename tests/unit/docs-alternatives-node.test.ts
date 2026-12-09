// @vitest-environment jsdom
/* The doc editor's group of alternatives (spec 003, contracts/doc-format.md): a container node whose content is the
   shown way's blocks and whose attributes are the shown meta and the others. */
import { afterEach, describe, expect, it } from 'vitest'
import { Editor } from '@tiptap/core'
import { docExtensions } from '@/app/components/docs/editor'
import { addAlternativesAt, alternativesSource } from '@/app/components/docs/editor/alternatives'
import type { DocCandidate } from '@/engine/alternatives'
import type { FigureHost } from '@/app/components/docs/editor/figure'
import { fromProse, toProse, type ProseNode } from '@/engine/docs/prose'
import type { Meta } from '@/engine/alternatives'
import type { AlternativesBlock, Block, Doc } from '@/engine/docs/types'

const meta = (id: string, label: string, axis: Meta['axis'] = 'form'): Meta => ({ id, axis, label, why: 'w', by: 'Occam', trigger: 'asked', at: 1, warnings: [] })
const GROUP: AlternativesBlock = { type: 'alternatives', id: 'g', shown: meta('a_1', 'Paragraph', 'original'),
  blocks: [{ type: 'paragraph', text: 'Northbeam costs £38k.' }],
  others: [{ meta: meta('a_2', 'Bullets'), markdown: '- Northbeam: £38k\n- Support: weekdays' }, { meta: meta('a_3', 'Quote'), markdown: '> Northbeam, £38k.' }] }
const DOC: Doc = { title: 'Vendors', blocks: [{ type: 'paragraph', text: 'Before.' }, GROUP, { type: 'paragraph', text: 'After.' }] }

// jsdom draws no fonts; the figure view waits for them.
Object.defineProperty(document, 'fonts', { value: { load: async () => [], ready: Promise.resolve() }, configurable: true })
const host: FigureHost = { theme: () => 'paper', accent: () => undefined, open: () => {}, slotFor: () => document.createElement('div'), slot: () => {} }
let editor: Editor | null = null
afterEach(() => { editor?.destroy(); editor = null })
const open = (doc: Doc) => {
  editor = new Editor({ extensions: docExtensions(host, { originals: () => doc.blocks, slash: () => false }), content: toProse({ title: doc.title, subtitle: '', blocks: doc.blocks }) })
  return editor
}
const blocksOf = (e: Editor, doc: Doc = DOC): Block[] => fromProse(e.getJSON() as ProseNode, doc.blocks).blocks
const groupIn = (blocks: Block[]) => { const g = blocks.find((b) => b.type === 'alternatives'); if (g?.type !== 'alternatives') throw new Error('no group'); return g }
/** Where `text` starts in the editor's document. */
const posOf = (e: Editor, text: string) => {
  let at = -1
  e.state.doc.descendants((n, pos) => { if (at < 0 && n.isText && n.text?.includes(text)) at = pos + (n.text.indexOf(text)) })
  if (at < 0) throw new Error(`no "${text}"`)
  return at
}

describe('the group node', () => {
  it('round-trips through the editor schema: an untouched group comes back as the very block', () => {
    const e = open(DOC)
    expect(() => e.state.doc.check()).not.toThrow()
    const blocks = blocksOf(e)
    expect(blocks).toEqual(DOC.blocks)
    expect(blocks[1]).toBe(GROUP)
  })

  it('typing inside changes only the shown blocks', () => {
    const e = open(DOC)
    e.chain().insertContentAt(posOf(e, '£38k') + 4, ' a year').run()
    const g = groupIn(blocksOf(e))
    expect(g.blocks).toEqual([{ type: 'paragraph', text: 'Northbeam costs £38k a year.' }])
    expect(g.others).toEqual(GROUP.others)
    expect(g.shown).toEqual(GROUP.shown)
  })

  it('splitting inside keeps both halves in the group', () => {
    const e = open(DOC)
    e.chain().setTextSelection(posOf(e, 'costs')).splitBlock().run()
    const blocks = blocksOf(e), g = groupIn(blocks)
    expect(g.blocks).toEqual([{ type: 'paragraph', text: 'Northbeam ' }, { type: 'paragraph', text: 'costs £38k.' }])
    expect(blocks).toHaveLength(3)
  })

  it('deleting every shown word counts as Dismiss: the next way is shown', () => {
    const e = open(DOC)
    const from = posOf(e, 'Northbeam costs'), to = from + 'Northbeam costs £38k.'.length
    e.chain().deleteRange({ from, to }).run()
    const g = groupIn(blocksOf(e))
    expect(g.shown.id).toBe('a_2')
    expect(g.blocks).toEqual([{ type: 'bullets', items: ['Northbeam: £38k', 'Support: weekdays'] }])
    expect(g.others.map((o) => o.meta.id)).toEqual(['a_3'])
  })

  it('switching is one Undo step', () => {
    const e = open(DOC)
    expect(e.commands.showAlternative('g', 'a_3')).toBe(true)
    const g = groupIn(blocksOf(e))
    expect(g.shown.id).toBe('a_3')
    expect(g.blocks).toEqual([{ type: 'quote', text: 'Northbeam, £38k.' }])
    expect(g.others.find((o) => o.meta.id === 'a_1')?.markdown).toBe('Northbeam costs £38k.')
    e.commands.undo()
    expect(blocksOf(e)).toEqual(DOC.blocks)
  })

  it('Keep leaves the shown blocks in place; Dismiss of the shown one shows the next; both undo', () => {
    const e = open(DOC)
    e.commands.keepAlternatives('g')
    expect(blocksOf(e)).toEqual([DOC.blocks[0], GROUP.blocks[0], DOC.blocks[2]])
    e.commands.undo()
    expect(blocksOf(e)).toEqual(DOC.blocks)
    e.commands.dismissAlternative('g', 'a_1')
    expect(groupIn(blocksOf(e)).shown.id).toBe('a_2')
  })
})

describe('stepping', () => {
  it('↑ ↓ on a selected group switch ways and keep it selected', () => {
    const e = open(DOC)
    let pos = -1
    e.state.doc.descendants((n, p) => { if (n.type.name === 'alternatives') pos = p })
    e.commands.setNodeSelection(pos)
    expect(e.commands.stepAlternative('g', 1)).toBe(true)
    expect(groupIn(blocksOf(e)).shown.id).toBe('a_2')
    expect(e.state.selection.toJSON()).toMatchObject({ type: 'node', anchor: pos })
    e.view.someProp('handleKeyDown', (f) => f(e.view, new KeyboardEvent('keydown', { key: 'ArrowDown' })))
    expect(groupIn(blocksOf(e)).shown.id).toBe('a_3')
  })
})

describe('Alternatives from the block handle', () => {
  const cand = (markdown: string): DocCandidate => ({ axis: 'form', form: 'prose', why: 'listed', markdown, keeps: { keeps: 'all', dropped: [] } })
  const WITH_HEAD: Doc = { title: 'Vendors', blocks: [{ type: 'heading', level: 2, id: 'cost', text: 'Cost' }, { type: 'paragraph', text: 'Northbeam costs 38.' }, GROUP] }

  it('reads a block as its blocks and form, a group as its shown blocks and every way\'s form; a heading has none', () => {
    const e = open(WITH_HEAD)
    expect(alternativesSource(e, 0)).toBeNull()
    expect(alternativesSource(e, 1)).toMatchObject({ blocks: [{ type: 'paragraph', text: 'Northbeam costs 38.' }], have: ['prose'], spare: false })
    expect(alternativesSource(e, 2)).toMatchObject({ blocks: GROUP.blocks, have: ['prose', 'prose', 'prose'], spare: false })
  })

  it('wraps the block in a group with the new alternatives, selected, in one undo step', () => {
    const e = open(WITH_HEAD), src = alternativesSource(e, 1)
    if (!src) throw new Error('no source')
    expect(addAlternativesAt(e, src.node, [cand('- Northbeam: 38')])).toBeNull()
    const blocks = blocksOf(e, WITH_HEAD), g = blocks[1]
    expect(g).toMatchObject({ type: 'alternatives', id: 'alts', blocks: [{ type: 'paragraph', text: 'Northbeam costs 38.' }], shown: { label: 'Paragraph' } })
    expect(g.type === 'alternatives' && g.others.map((o) => [o.meta.label, o.markdown])).toEqual([['List', '- Northbeam: 38']])
    expect(e.state.selection.toJSON()).toMatchObject({ type: 'node' })
    // ↓ steps to the new way, as on any group.
    expect(e.commands.stepAlternative('alts', 1)).toBe(true)
    expect(groupIn(blocksOf(e, WITH_HEAD)).shown.label).toBe('List')
    e.commands.undo()
    e.commands.undo()
    expect(blocksOf(e, WITH_HEAD)).toEqual(WITH_HEAD.blocks)
  })

  it('adds to a group already there; says gone when the block changed meanwhile', () => {
    const e = open(WITH_HEAD), src = alternativesSource(e, 2)
    if (!src) throw new Error('no source')
    expect(addAlternativesAt(e, src.node, [cand('Northbeam: 38k.')])).toBeNull()
    expect(groupIn(blocksOf(e, WITH_HEAD)).others).toHaveLength(3)
    const para = alternativesSource(e, 1)
    if (!para) throw new Error('no source')
    e.commands.insertContentAt(posOf(e, 'Northbeam costs 38.'), 'Now ')
    expect(addAlternativesAt(e, para.node, [cand('x')])).toBe('gone')
  })
})
