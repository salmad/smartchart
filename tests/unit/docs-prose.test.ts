/* The editor's document and the file: opening a doc and saving it writes the same bytes, for every starter; and what
   the editor can hold is exactly what the format can. */
import { expect, test } from 'vitest'
import { DOC_STARTERS, starterDoc } from '@/engine/starters'
import { parseDoc } from '@/engine/docs/parse'
import { serializeDoc } from '@/engine/docs/serialize'
import { fromProse, inline, literalMarkup, markupOf, toProse, type ProseNode } from '@/engine/docs/prose'
import type { Block, Doc } from '@/engine/docs/types'

const roundTrip = (doc: Doc, withOriginals = true): Doc => {
  const h = fromProse(toProse({ title: doc.title, subtitle: doc.subtitle ?? '', blocks: doc.blocks }), withOriginals ? doc.blocks : [])
  return { ...doc, title: h.title, subtitle: h.subtitle || undefined, blocks: h.blocks }
}

for (const s of DOC_STARTERS) {
  test(`${s.id}: through the editor's document and back, the file is the same bytes`, () => {
    const doc = starterDoc(s)
    expect(serializeDoc(roundTrip(doc))).toBe(serializeDoc(doc))
    // Without the originals, the words still come back as they were written (the starters hold only canonical markup).
    expect(serializeDoc(roundTrip(doc, false))).toBe(serializeDoc(doc))
  })
}

test('all five marks and both kinds of link survive', () => {
  const text = 'a **bold** [[focus]] [-red-] [+green+] [site](https://example.com/x) [part](#goals) **[[both]]**'
  const nodes = inline(text)
  expect(nodes.map((n) => n.marks?.map((m) => m.type).join('+') ?? '')).toEqual(['', 'bold', '', 'focus', '', 'neg', '', 'pos', '', 'link', '', 'link', '', 'bold+focus'])
  expect(markupOf(nodes)).toBe(text)
})

test('blocks before the first section, an empty doc, code, raw, nested lists, a quote and a divider', () => {
  const doc = parseDoc(['---', 'title: T', 'subtitle: S', '---', '', 'Before any section.', '', '- a', '  1. b', '', '> quoted', '', '---', '', '```ts', 'let x = 1', '```', '', '## One {#one}', '', 'Inside.', '', '### Sub {#sub}', ''].join('\n')).doc
  expect(serializeDoc(roundTrip(doc, false))).toBe(serializeDoc(doc))
  const empty: Doc = { title: 'Only a title', blocks: [] }
  expect(serializeDoc(roundTrip(empty, false))).toBe(serializeDoc(empty))
})

test('the shape is what the editor expects: title, subtitle, loose blocks, then sections of head and body', () => {
  const doc = parseDoc(['---', 'title: T', '---', '', 'Loose.', '', '## One {#one}', '', 'Inside.', ''].join('\n')).doc
  const p = toProse({ title: doc.title, subtitle: '', blocks: doc.blocks })
  expect(p.content?.map((n) => n.type)).toEqual(['docTitle', 'docSubtitle', 'paragraph', 'section'])
  expect((p.content?.[3] as ProseNode).content?.map((n) => n.type)).toEqual(['sectionHead', 'sectionBody'])
})

test('a changed block is rebuilt from its words; an unchanged one is the same Block as before', () => {
  const doc = parseDoc(['---', 'title: T', '---', '', 'One.', '', 'Two.', ''].join('\n')).doc
  const p = toProse({ title: 'T', subtitle: '', blocks: doc.blocks })
  const second = p.content?.[3] as ProseNode
  second.content = [{ type: 'text', text: 'Two, changed.' }]
  const h = fromProse(p, doc.blocks)
  expect(h.blocks[0]).toBe(doc.blocks[0])
  expect((h.blocks[1] as Extract<Block, { type: 'paragraph' }>).text).toBe('Two, changed.')
})

test('markup that is not in the format\'s own order is kept as written when the block is unchanged', () => {
  const doc = parseDoc(['---', 'title: T', '---', '', '[[**x**]] y.', ''].join('\n')).doc
  const out = roundTrip(doc)
  expect(out.blocks[0]).toBe(doc.blocks[0])
})

test('words typed as formatting that the editor did not turn into a mark are caught before they are saved', () => {
  const doc = (text: string, marks?: { type: string }[]): ProseNode => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text, ...(marks ? { marks } : {}) }] }] })
  expect(literalMarkup(doc('a [-red-] word'))).toBe('[-red-]')
  expect(literalMarkup(doc('see [x](https://a.co) now'))).toBe('[x](https://a.co)')
  expect(literalMarkup(doc('a [-red-] word', [{ type: 'bold' }]))).toBeNull()
  expect(literalMarkup(doc('plain words, [brackets] and (parens)'))).toBeNull()
})

test('the italic mark is the editor\'s italic, and back to *x*', () => {
  const nodes = inline('a *b* ***c***')
  expect(nodes).toEqual([
    { type: 'text', text: 'a ' },
    { type: 'text', text: 'b', marks: [{ type: 'italic' }] },
    { type: 'text', text: ' ' },
    { type: 'text', text: 'c', marks: [{ type: 'bold' }, { type: 'italic' }] },
  ])
  expect(markupOf(nodes)).toBe('a *b* ***c***')
})

test('a bare URL is one urlPill node in the editor and the bare URL again in the file', () => {
  const nodes = inline('Read https://x.com/r now.')
  expect(nodes).toEqual([{ type: 'text', text: 'Read ' }, { type: 'urlPill', attrs: { href: 'https://x.com/r' } }, { type: 'text', text: ' now.' }])
  expect(markupOf(nodes)).toBe('Read https://x.com/r now.')
  // A written link is a link mark, never a pill.
  expect(inline('[r](https://x.com/r)').some((n) => n.type === 'urlPill')).toBe(false)
  const doc: Doc = { title: 'T', blocks: [{ type: 'paragraph', text: 'See (https://x.com/a), then **https://x.com/b**.' }] }
  expect(roundTrip(doc, false)).toEqual(doc)
})

test('a title or heading keeps a bare URL as text, as the read view draws it', () => {
  const p = toProse({ title: 'T https://x.com/t', subtitle: '', blocks: [{ type: 'heading', level: 2, id: 'h', text: 'At https://x.com/h' }, { type: 'heading', level: 3, id: 'g', text: 'https://x.com/g' }] })
  expect(JSON.stringify(p)).not.toContain('urlPill')
})
test('the editor reads the same addresses as the read view: stars and an outer bracket outside, an inner pair in', () => {
  expect(inline('**https://x.com/a**')).toEqual([{ type: 'urlPill', attrs: { href: 'https://x.com/a' }, marks: [{ type: 'bold' }] }])
  expect(inline('https://en.wikipedia.org/wiki/Foo_(bar)')).toEqual([{ type: 'urlPill', attrs: { href: 'https://en.wikipedia.org/wiki/Foo_(bar)' } }])
  expect(inline('[see https://x.com](https://y.com)').some((n) => n.type === 'urlPill')).toBe(false)
})
