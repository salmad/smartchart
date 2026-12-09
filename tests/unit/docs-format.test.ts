/* The doc file: Markdown with front matter and occam:<kind> component blocks. Parse and serialize round-trip. */
import { test, expect } from 'vitest'
import { parseDoc } from '@/engine/docs/parse'
import { serializeDoc } from '@/engine/docs/serialize'
import type { Doc } from '@/engine/docs/types'
import { validateDoc } from '@/engine/docs/validate'
import type { Meta } from '@/engine/alternatives'

const DOC: Doc = {
  title: 'Finbridge competitor research', subtitle: 'Five issuers, **revenue** and position', theme: 'paper', accent: '#2447D1',
  blocks: [
    { type: 'paragraph', text: 'Revolut grew fastest, **[[3.1× in four years]]**; see [the chart](#rev).' },
    { type: 'heading', level: 2, id: 'growth', text: 'Revenue growth' },
    { type: 'figure', kind: 'chart', id: 'rev', body: { caption: 'Revenue · £m', chart: { kind: 'bars', categories: ['2024', '2025'], series: [{ name: 'Revolut', values: [1800, 2500], mark: 'bar' }] }, notes: [{ title: 'Fastest', text: 'Why' }] } },
    { type: 'heading', level: 3, id: 'detail', text: 'In detail' },
    { type: 'bullets', items: ['One **bold**', 'Two'] },
    { type: 'numbered', items: ['First', 'Second'] },
    { type: 'quote', text: 'Cards are a distribution business. — A founder' },
    { type: 'divider' },
    { type: 'code', lang: 'ts', text: 'const a = 1\nconst b = 2' },
    { type: 'figure', kind: 'callout', id: 'risk-1', body: { tone: 'risk', text: 'FCA approval takes **9 months**.' } },
  ],
}

test('a doc round-trips', () => {
  const { doc, errors } = parseDoc(serializeDoc(DOC))
  expect(errors).toEqual([])
  const { theme: _t, accent: _a, ...want } = DOC
  expect(doc).toEqual(want)
})

test('text that looks like syntax stays text', () => {
  for (const text of ['- not a list', '1. not a list', '## not a heading', '> not a quote', '---', '```js']) {
    const doc: Doc = { title: 'T', blocks: [{ type: 'paragraph', text }] }
    expect(parseDoc(serializeDoc(doc)).doc).toEqual(doc)
  }
})

test('code with a fence inside comes back whole', () => {
  const doc: Doc = { title: 'T', blocks: [{ type: 'code', lang: 'md', text: 'a\n```\nb' }] }
  expect(parseDoc(serializeDoc(doc)).doc).toEqual(doc)
})

test('missing ids are given', () => {
  const { doc } = parseDoc('---\ntitle: T\n---\n\n## Revenue growth\n\n## Revenue growth\n\n```occam:chart\n{}\n```')
  expect(doc.blocks.map((b) => ('id' in b ? b.id : null))).toEqual(['revenue-growth', 'revenue-growth-2', 'chart-1'])
})

test('broken JSON is kept', () => {
  const text = '```occam:table {#t}\n{ nope\n```'
  const { doc, errors } = parseDoc(text)
  expect(doc.blocks).toEqual([{ type: 'raw', text }])
  expect(errors).toHaveLength(1)
  expect(errors[0]).toMatch(/^line 1: /)
  expect(serializeDoc(doc)).toContain(text)
})

test('CRLF parses like LF', () => {
  const text = serializeDoc(DOC)
  expect(parseDoc(text.replace(/\n/g, '\r\n')).doc).toEqual(parseDoc(text).doc)
})

test('no front matter', () => {
  const { doc } = parseDoc('Hello')
  expect(doc.title).toBe('')
  expect(doc.blocks).toEqual([{ type: 'paragraph', text: 'Hello' }])
})

test('* and + start a bullet list, as - does', () => {
  const { doc } = parseDoc('---\ntitle: T\n---\n\n* one\n* two\n\n+ three\n')
  expect(doc.blocks).toEqual([{ type: 'bullets', items: ['one', 'two'] }, { type: 'bullets', items: ['three'] }])
})

test('*italic* round-trips through the file', () => {
  const text = '---\ntitle: T\n---\n\nIt is *very* ***clear***.\n'
  expect(serializeDoc(parseDoc(text).doc)).toBe(text)
})

test('a Markdown pipe table becomes a table figure', () => {
  const { doc, errors } = parseDoc('| Plan | Price | Seats |\n|---|---|---|\n| Starter | £9 | 1 |\n| Team | £29 | 5 |\n')
  expect(errors).toEqual([])
  expect(doc.blocks).toEqual([{ type: 'figure', kind: 'table', id: 'table-1', body: { table: {
    columns: [{ label: 'Plan' }, { label: 'Price' }, { label: 'Seats' }],
    rows: [{ cells: ['Starter', '£9', '1'] }, { cells: ['Team', '£29', '5'] }],
  } } }])
})

test('a pipe table reads alignment, pads short rows, keeps extra cells and escaped pipes', () => {
  const { doc } = parseDoc('| A | B | C | D |\n|:--|:-:|--:|---|\n| x |\n| a \\| b | 2 | 3 | 4 | 5 |')
  const b = doc.blocks[0]
  if (b.type !== 'figure') throw new Error('not a figure')
  expect(b.body.table?.columns).toEqual([{ label: 'A', align: 'left' }, { label: 'B', align: 'centre' }, { label: 'C', align: 'right' }, { label: 'D' }])
  expect(b.body.table?.rows).toEqual([{ cells: ['x', '', '', ''] }, { cells: ['a | b', '2', '3', '4', '5'] }])
})

test('pipe lines with no alignment row stay a paragraph; a table right after a paragraph is its own block', () => {
  expect(parseDoc('| not | a table |\n| just text |').doc.blocks).toEqual([{ type: 'paragraph', text: '| not | a table | | just text |' }])
  const { doc } = parseDoc('Prices:\n| Plan | Price |\n| --- | --- |\n| Starter | £9 |')
  expect(doc.blocks.map((b) => b.type)).toEqual(['paragraph', 'figure'])
})

/* Alternatives in the doc file (spec 003, contracts/doc-format.md): an occam:alternatives opener, the shown blocks as
   ordinary blocks, then occam:end. */

const meta = (id: string, label: string, axis: Meta['axis'] = 'form'): Meta => ({ id, axis, label, why: 'reads faster', by: 'Occam', trigger: 'asked', at: 1796770000000, warnings: [] })
const GROUP: Doc = { title: 'Vendors', blocks: [
  { type: 'paragraph', text: 'Before.' },
  { type: 'alternatives', id: 'alt_vendors', shown: meta('a_2', 'Table'), blocks: [
    { type: 'figure', kind: 'table', id: 'fig_vendors', body: { table: { columns: [{ label: 'Vendor' }, { label: 'Price' }], rows: [{ cells: ['Northbeam', '£38k'] }] } } },
    { type: 'paragraph', text: 'Sorted by price.' },
  ], others: [
    { meta: meta('a_1', 'Paragraph', 'original'), markdown: 'Northbeam costs £38k a year.' },
    { meta: { ...meta('a_3', 'Value cards'), keeps: { keeps: 'facts', dropped: ['with support on weekdays'] } }, markdown: '```occam:cards {#fig_cards}\n{}\n```' },
  ] },
  { type: 'paragraph', text: 'After.' },
] }
const opener = (id: string, json = JSON.stringify({ shown: meta('a_2', 'Table'), others: [{ meta: meta('a_1', 'Paragraph', 'original'), markdown: 'Text.' }] })) =>
  `\`\`\`occam:alternatives {#${id}}\n${json}\n\`\`\``
const end = (id: string) => `\`\`\`occam:end {#${id}}\n\`\`\``
const file = (...parts: string[]) => `---\ntitle: T\n---\n\n${parts.join('\n\n')}\n`

test('an alternatives group round-trips, its inner blocks keeping their ids', () => {
  const { doc, errors } = parseDoc(serializeDoc(GROUP))
  expect(errors).toEqual([])
  expect(doc).toEqual(GROUP)
})

test('the file writes the opener, the shown blocks as ordinary blocks, then the end', () => {
  const text = serializeDoc(GROUP)
  expect(text).toMatch(/```occam:alternatives \{#alt_vendors\}\n\{[\s\S]*\n```\n\n```occam:table \{#fig_vendors\}[\s\S]*\n\nSorted by price\.\n\n```occam:end \{#alt_vendors\}\n```/)
})

test('an inner figure with no id gets one unique across the whole doc', () => {
  const { doc } = parseDoc(file('```occam:chart {#chart-1}\n{}\n```', opener('g'), '```occam:chart\n{}\n```', end('g')))
  const g = doc.blocks[1]
  if (g.type !== 'alternatives') throw new Error('no group')
  expect(g.blocks[0]).toMatchObject({ type: 'figure', id: 'chart-2' })
})

test('an opener with no end is raw, and the blocks after it stay ordinary', () => {
  const { doc, errors } = parseDoc(file(opener('g'), 'One.', 'Two.'))
  expect(doc.blocks).toEqual([{ type: 'raw', text: opener('g') }, { type: 'paragraph', text: 'One.' }, { type: 'paragraph', text: 'Two.' }])
  expect(errors).toHaveLength(1)
})

test('an end with no opener is raw', () => {
  const { doc, errors } = parseDoc(file('One.', end('g')))
  expect(doc.blocks).toEqual([{ type: 'paragraph', text: 'One.' }, { type: 'raw', text: end('g') }])
  expect(errors).toHaveLength(1)
})

test('an opener whose JSON does not parse is raw; its end is then raw too, and the blocks between stay ordinary', () => {
  const bad = opener('g', '{ nope')
  const { doc } = parseDoc(file(bad, 'Inside.', end('g')))
  expect(doc.blocks).toEqual([{ type: 'raw', text: bad }, { type: 'paragraph', text: 'Inside.' }, { type: 'raw', text: end('g') }])
})

test('an opener with no id, or JSON with no shown meta, is raw', () => {
  const noId = '```occam:alternatives\n{}\n```'
  expect(parseDoc(file(noId, 'x')).doc.blocks[0]).toEqual({ type: 'raw', text: noId })
  const noShown = opener('g', JSON.stringify({ others: [] }))
  expect(parseDoc(file(noShown, 'x', end('g'))).doc.blocks[0]).toEqual({ type: 'raw', text: noShown })
})

test('groups do not nest: an opener inside a group is raw, and so is its end', () => {
  const { doc } = parseDoc(file(opener('a'), opener('b'), 'x', end('b'), end('a')))
  expect(doc.blocks).toHaveLength(1)
  const g = doc.blocks[0]
  if (g.type !== 'alternatives') throw new Error('no group')
  expect(g.id).toBe('a')
  expect(g.blocks).toEqual([{ type: 'raw', text: opener('b') }, { type: 'paragraph', text: 'x' }, { type: 'raw', text: end('b') }])
})

test('validate: 1 to 3 others, shown blocks not empty, no group inside a group', () => {
  const g = GROUP.blocks[1]
  if (g.type !== 'alternatives') throw new Error('no group')
  const at = (patch: Partial<typeof g>): Doc => ({ title: 'T', blocks: [{ ...g, ...patch }] })
  expect(validateDoc(at({})).errors).toEqual([])
  expect(validateDoc(at({ others: [] })).errors.join()).toMatch(/#alt_vendors.*1 to 3/)
  expect(validateDoc(at({ others: [...g.others, ...g.others] })).errors.join()).toMatch(/#alt_vendors.*1 to 3/)
  expect(validateDoc(at({ blocks: [] })).errors.join()).toMatch(/#alt_vendors.*no blocks/)
  expect(validateDoc(at({ blocks: [{ ...g, id: 'inner' }] })).errors.join()).toMatch(/#inner.*inside another/)
})

test('validate sees inside a group: its figures are checked, its ids count and links to them land', () => {
  const g = GROUP.blocks[1]
  if (g.type !== 'alternatives') throw new Error('no group')
  const doc: Doc = { title: 'T', blocks: [
    { type: 'paragraph', text: 'See [the table](#fig_vendors).' },
    { type: 'figure', kind: 'table', id: 'fig_vendors', body: { table: { columns: [{ label: 'A' }], rows: [{ cells: ['x'] }] } } },
    { ...g, blocks: [...g.blocks, { type: 'figure', kind: 'number', id: 'n1', body: { nope: true } as never }] },
  ] }
  const r = validateDoc(doc)
  expect(r.errors.join('\n')).toMatch(/#fig_vendors: used by more than one/)
  expect(r.errors.join('\n')).toMatch(/#n1\./)
  expect(r.warnings.join('\n')).not.toMatch(/link #fig_vendors/)
})
