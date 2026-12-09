/* The doc as the editor's document (ProseMirror's JSON, written here without the library so it is tested in node):
   `doc: title subtitle block* section*`, a section being `sectionHead` and a `sectionBody` of blocks, as the read view
   draws them. Text is marks over characters (markup.ts). A figure, code or raw block is one atom holding its Block; a group of alternatives
   holds its shown blocks as nodes and its others in its attributes.
   fromProse is toProse's inverse; a block the editor did not change comes back as the very Block it started from, so
   opening a doc and saving it writes the same file. */
import { parse, serialize, type Char, type Mark } from '../slides/markup.js'
import { emphasis } from '../slides/emphasis.js'
import { BARE_URL } from '../components/text.js'
import type { AlternativesBlock, Block, ListBlock } from './types.js'

export interface ProseMark { type: string; attrs?: { href: string } }
export interface ProseNode { type: string; attrs?: Record<string, unknown>; content?: ProseNode[]; text?: string; marks?: ProseMark[] }
export interface Head { title: string; subtitle: string; blocks: Block[] }

const MARK: Record<string, Mark> = { bold: 'b', italic: 'i', focus: 'f', neg: 'neg', pos: 'pos' }
const NAME: Record<string, string> = { b: 'bold', i: 'italic', f: 'focus', neg: 'neg', pos: 'pos' }
const ORDER = ['bold', 'italic', 'focus', 'neg', 'pos', 'link']

const marksOf = (c: Char): ProseMark[] => c.marks.map((m) => (m.startsWith('link:') ? { type: 'link', attrs: { href: m.slice(5) } } : { type: NAME[m] }))

/** The bare addresses among `chars` (components/text.ts BARE_URL): start → end, each one address under one set of marks
    and no link, as the read view draws a pill. */
function pills(chars: Char[]): Map<number, number> {
  const text = chars.map((c) => c.ch).join(''), out = new Map<number, number>()
  for (const m of text.matchAll(BARE_URL)) {
    const from = m.index ?? 0, to = from + m[0].length, run = chars.slice(from, to), key = run[0].marks.join()
    if (run.every((c) => c.marks.join() === key && !c.marks.some((x) => x.startsWith('link:')))) out.set(from, to)
  }
  return out
}

/** Markup as text nodes: a run of characters with the same marks is one node, and in prose (not a title or heading,
    as the read view draws them) a bare address one urlPill. */
export function inline(markup: string, withPills = true): ProseNode[] {
  const out: ProseNode[] = [], chars = parse(markup), at = withPills ? pills(chars) : new Map<number, number>()
  let last = ''
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i], marks = marksOf(c), end = at.get(i)
    if (end !== undefined) {
      out.push({ type: 'urlPill', attrs: { href: chars.slice(i, end).map((x) => x.ch).join('') }, ...(marks.length ? { marks } : {}) })
      last = ''; i = end - 1; continue
    }
    const key = JSON.stringify(marks), prev = out[out.length - 1]
    if (prev && prev.type === 'text' && key === last) prev.text += c.ch
    else { out.push({ type: 'text', text: c.ch, ...(marks.length ? { marks } : {}) }); last = key }
  }
  return out
}

/** Text nodes back to markup. Marks are put in the order the format writes them. */
export function markupOf(nodes: readonly ProseNode[] | undefined): string {
  const chars: Char[] = []
  for (const n of nodes ?? []) {
    const marks = [...(n.marks ?? [])].sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type))
      .map((m): Mark => (m.type === 'link' ? `link:${m.attrs?.href ?? ''}` : MARK[m.type]))
    for (const ch of n.type === 'urlPill' ? String(n.attrs?.href ?? '') : n.text ?? '') chars.push({ ch, marks })
  }
  return serialize(chars)
}

const para = (text: string): ProseNode => ({ type: 'paragraph', ...(text ? { content: inline(text) } : {}) })
const list = (l: ListBlock): ProseNode => ({
  type: l.type === 'bullets' ? 'bulletList' : 'orderedList',
  content: l.items.map((x, i) => ({ type: 'listItem', content: [para(x), ...(l.nested?.[i] ? [list(l.nested[i] as ListBlock)] : [])] })),
})

/** One block as its node. `key` names a figure for the editor's open figure; it is never saved. */
export function toNode(b: Block, key: () => string): ProseNode {
  switch (b.type) {
    case 'paragraph': return para(b.text)
    case 'heading': return { type: 'heading', attrs: { level: 3, id: b.id }, ...(b.text ? { content: inline(b.text, false) } : {}) }
    case 'bullets': case 'numbered': return list(b)
    case 'quote': return { type: 'blockquote', content: [para(b.text)] }
    case 'divider': return { type: 'horizontalRule' }
    case 'code': case 'figure': case 'raw': return { type: 'figure', attrs: { block: b, key: key() } }
    // A group of alternatives holds the shown alternative's blocks; the others ride in its attributes (spec 003).
    case 'alternatives': return { type: 'alternatives', attrs: { id: b.id, shown: b.shown, others: b.others }, content: b.blocks.map((x) => toNode(x, key)) }
  }
}

/** `keyFor` names a figure's atom: a figure keeps its key across a rebuild, so the one open in place stays open. */
export function toProse(d: Head, keyFor?: (b: Block) => string | undefined): ProseNode {
  let n = 0
  const fresh = () => `f${++n}`, content: ProseNode[] = [
    { type: 'docTitle', ...(d.title ? { content: inline(d.title, false) } : {}) },
    { type: 'docSubtitle', ...(d.subtitle ? { content: inline(d.subtitle, false) } : {}) },
  ]
  let body: ProseNode[] | null = null
  for (const b of d.blocks) {
    if (b.type === 'heading' && b.level === 2) {
      body = []
      content.push({ type: 'section', content: [{ type: 'sectionHead', attrs: { id: b.id }, ...(b.text ? { content: inline(b.text, false) } : {}) }, { type: 'sectionBody', content: body }] })
    } else (body ?? content).push(toNode(b, () => keyFor?.(b) ?? fresh()))
  }
  return { type: 'doc', content }
}

const textOf = (n: ProseNode) => markupOf(n.content)
function listOf(n: ProseNode): ListBlock {
  const items: string[] = [], nested: (ListBlock | null)[] = []
  for (const li of n.content ?? []) {
    const [p, sub] = li.content ?? []
    items.push(p ? textOf(p) : ''); nested.push(sub ? listOf(sub) : null)
  }
  const l: ListBlock = { type: n.type === 'bulletList' ? 'bullets' : 'numbered', items }
  return nested.some((x) => x) ? { ...l, nested } : l
}

/** The node without what the editor adds (a figure's key), as a string: how an unchanged block is recognised. */
const same = (n: ProseNode): string => JSON.stringify(n, (k, v: unknown) => (k === 'key' ? undefined : v))

export function fromNode(n: ProseNode, inner: (c: ProseNode) => Block = fromNode): Block {
  switch (n.type) {
    case 'alternatives': return { type: 'alternatives', id: String(n.attrs?.id ?? ''), shown: n.attrs?.shown as AlternativesBlock['shown'], others: n.attrs?.others as AlternativesBlock['others'], blocks: (n.content ?? []).map(inner) }
    case 'heading': return { type: 'heading', level: 3, id: String(n.attrs?.id ?? ''), text: textOf(n) }
    case 'bulletList': case 'orderedList': return listOf(n)
    case 'blockquote': return { type: 'quote', text: n.content?.[0] ? textOf(n.content[0]) : '' }
    case 'horizontalRule': return { type: 'divider' }
    case 'figure': return structuredClone(n.attrs?.block as Block)
    default: return { type: 'paragraph', text: textOf(n) }
  }
}

/** `originals` are the blocks the editor opened with: a node that is what one of them draws as gives that block back. */
export function fromProse(doc: ProseNode, originals: readonly Block[] = []): Head {
  const pool = new Map<string, Block[]>(), key = (b: Block, k: () => string) => same(b.type === 'heading' && b.level === 2 ? { type: 'sectionHead', attrs: { id: b.id }, ...(b.text ? { content: inline(b.text, false) } : {}) } : toNode(b, k))
  // A group's own blocks are originals too: an edit inside a group gives back the blocks it did not touch.
  for (const o of originals.flatMap((b) => (b.type === 'alternatives' ? [b, ...b.blocks] : [b]))) { const s = key(o, () => ''), q = pool.get(s) ?? []; q.push(o); pool.set(s, q) }
  const reuse = (n: ProseNode, make: () => Block): Block => { const q = pool.get(same(n)); return q?.length ? (q.shift() as Block) : make() }
  const build = (n: ProseNode): Block => reuse(n, () => fromNode(n, build))
  const [title, subtitle, ...rest] = doc.content ?? []
  const blocks: Block[] = []
  for (const n of rest) {
    if (n.type === 'section') {
      const [head, body] = n.content ?? []
      blocks.push(reuse(head, () => ({ type: 'heading', level: 2, id: String(head.attrs?.id ?? ''), text: textOf(head) })))
      for (const c of body?.content ?? []) blocks.push(build(c))
    } else blocks.push(build(n))
  }
  return { title: title ? textOf(title) : '', subtitle: subtitle ? textOf(subtitle) : '', blocks }
}

const TOKENS = /\[\[.+?\]\]|\[-.+?-\]|\[\+.+?\+\]|\[[^\][]+\]\((?:https?:\/\/[^\s)]+|#[\w-]+)\)/

/** The first piece of `text` the file would read as formatting: paired stars (bold, italic) or a token. */
const literalIn = (text: string): string | null => {
  const e = emphasis(text).sort((a, b) => a.open[0] - b.open[0])[0], m = text.match(TOKENS)
  if (e && (!m || e.open[0] <= (m.index ?? 0))) return text.slice(e.open[0], e.close[1])
  return m ? m[0] : null
}

/** The first words typed as plain text that the file would read as formatting (the format has no escape for these), or
    null. The editor turns `**x**` and `[[x]]` into marks as they are typed; this is for the rest. */
export function literalMarkup(doc: ProseNode): string | null {
  const walk = (n: ProseNode): string | null => {
    if (n.type === 'text') return !n.marks?.length && n.text ? literalIn(n.text) : null
    if (n.type === 'figure') return null
    for (const c of n.content ?? []) { const r = walk(c); if (r) return r }
    return null
  }
  return walk(doc)
}
