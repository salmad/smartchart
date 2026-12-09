/* Doc file → Doc. Line-based, over the small Markdown subset docs use (see the M2 plan's grammar); blank lines separate
   blocks. Parsing never throws and never drops text: what does not parse is kept and reported with its line. */
import { plain } from '../slides/schema.js'
import type { Meta } from '../alternatives.js'
import { flatBlocks } from './nest.js'
import { FIGURE_KINDS, type Block, type Doc, type DocAlt, type FigureBody, type FigureKind, type ListBlock, type Parsed } from './types.js'

const FRONT = ['title', 'subtitle', 'theme', 'accent'] as const
const FENCE = /^(`{3,})(.*)$/, HEADING = /^(#+)\s+(.*?)(?:\s*\{#([\w-]+)\})?\s*$/, ITEM = /^[-*+] (.*)$/, NUM = /^\d+\. (.*)$/
const isKind = (k: string): k is FigureKind => (FIGURE_KINDS as readonly string[]).includes(k)
const LIST_LINE = /^( *)(?:[-*+] |(\d+)\. )(.*)$/

/** The list whose first line is `lines[at]`, at that line's own indent: its items, and under an item the more
    indented list that follows it. A line that is indented and no item continues the item before it. Another kind of
    marker at the same indent, or a smaller indent, ends the list. */
function parseList(lines: string[], at: number): { list: ListBlock; next: number } {
  const first = lines[at].match(LIST_LINE) as RegExpMatchArray, indent = first[1].length, bullets = first[2] === undefined
  const items: string[] = [], nested: (ListBlock | null)[] = []
  let i = at
  while (i < lines.length) {
    const m = lines[i].match(LIST_LINE)
    if (m && m[1].length === indent && (m[2] === undefined) === bullets) { items.push(m[3].trim()); nested.push(null); i++; continue }
    if (m && m[1].length > indent && items.length) {
      const child = parseList(lines, i)
      if (nested[nested.length - 1]) break
      nested[nested.length - 1] = child.list; i = child.next; continue
    }
    if (!m && /^\s{2,}\S/.test(lines[i]) && items.length) { items[items.length - 1] += ` ${lines[i].trim()}`; i++; continue }
    break
  }
  const list: ListBlock = { type: bullets ? 'bullets' : 'numbered', items }
  return { list: nested.some((n) => n) ? { ...list, nested } : list, next: i }
}

/** The cells of one pipe-table line: outer pipes dropped, split on each `|` not escaped, `\\|` read as a literal pipe. */
const cellsOf = (line: string): string[] =>
  line.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'))
const ALIGN_ROW = /^\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/
const ALIGN: Record<string, 'left' | 'centre' | 'right'> = { l: 'left', c: 'centre', r: 'right' }

/** The Markdown pipe table whose header is `lines[at]`, as a table figure: header cells are the column labels, the
    alignment row's colons their align, and each later `|` line a row as written (short rows padded with '', extra
    cells kept for validation to report). Null when `lines[at + 1]` is no alignment row. */
export function readPipeTable(lines: string[], at: number): { block: Block; next: number } | null {
  if (!/^\s*\|/.test(lines[at] ?? '') || !ALIGN_ROW.test(lines[at + 1] ?? '') || !lines[at + 1].includes('-')) return null
  const aligns = cellsOf(lines[at + 1]).map((c) => (c.startsWith(':') && c.endsWith(':') ? 'c' : c.endsWith(':') ? 'r' : c.startsWith(':') ? 'l' : ''))
  const columns = cellsOf(lines[at]).map((label, k) => (ALIGN[aligns[k]] ? { label, align: ALIGN[aligns[k]] } : { label }))
  const rows: { cells: string[] }[] = []
  let i = at + 2
  for (; i < lines.length && /^\s*\|/.test(lines[i]); i++) {
    const cells = cellsOf(lines[i])
    while (cells.length < columns.length) cells.push('')
    rows.push({ cells })
  }
  return { block: { type: 'figure', kind: 'table', id: '', body: { table: { columns, rows } } }, next: i }
}

/** A line that starts a block of its own (so it ends a paragraph). */
const starts = (l: string) => FENCE.test(l) || /^#/.test(l) || l.trim() === '---' || /^>/.test(l) || ITEM.test(l) || NUM.test(l)

export const slug = (text: string): string => plain(text).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '')

export function outline(doc: Doc): { id: string; level: 2 | 3; text: string }[] {
  return flatBlocks(doc.blocks).flatMap((b) => (b.type === 'heading' ? [{ id: b.id, level: b.level, text: plain(b.text) }] : []))
}

/** Sections (##) with their subsections (###), for a contents tree that can fold by level. */
export interface OutlineSection { id: string; text: string; children: { id: string; text: string }[] }

export function outlineTree(doc: Doc): OutlineSection[] {
  const tree: OutlineSection[] = []
  let sec: OutlineSection | null = null
  for (const h of outline(doc)) {
    if (h.level === 2) { sec = { id: h.id, text: h.text, children: [] }; tree.push(sec) }
    else if (h.level === 3 && sec) sec.children.push({ id: h.id, text: h.text })
    else if (h.level === 3) tree.push({ id: h.id, text: h.text, children: [] })
  }
  return tree
}

/** Markdown with no front matter (a block's text, an issue's description) as a doc titled `title`: line numbers in
    its errors count from the Markdown's own first line. */
export function parseBody(markdown: string, title = 'x'): Parsed {
  const head = `---\ntitle: ${title.replace(/\n/g, ' ')}\n---\n\n`, shift = 4
  const r = parseDoc(`${head}${markdown}\n`)
  return { ...r, errors: r.errors.map((e) => e.replace(/^line (\d+)/, (_, n: string) => `line ${Math.max(1, Number(n) - shift)}`)) }
}

/** An alternatives opener or end fence, before groups are formed: kept whole so a stray one falls back to raw. */
interface Marker { marker: 'open' | 'end'; id: string; whole: string; line: number; shown?: Meta; others?: DocAlt[] }
const isMarker = (x: Block | Marker): x is Marker => 'marker' in x
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** The opener's JSON as a group's shown meta and others, or why it is not one. */
function readOpener(json: string): { shown: Meta; others: DocAlt[] } | string {
  let v: unknown
  try { v = JSON.parse(json || '{}') } catch (e) { return `the JSON does not parse (${e instanceof Error ? e.message : String(e)})` }
  if (!isObject(v) || !isObject(v.shown) || typeof v.shown.id !== 'string') return 'the JSON needs "shown", the shown alternative\'s label.'
  if (!Array.isArray(v.others) || !v.others.every((o) => isObject(o) && isObject(o.meta) && typeof o.markdown === 'string')) return 'the JSON needs "others", each { meta, markdown }.'
  return { shown: v.shown as unknown as Meta, others: v.others as DocAlt[] }
}

/** Forms each opener … end run into an alternatives group. A marker that does not pair (no end, no opener, one inside
    another group) becomes raw, and the blocks around it stay ordinary: nothing is lost. */
function group(flat: (Block | Marker)[], err: (n: number, msg: string) => void): Block[] {
  const out: Block[] = [], stray = (m: Marker, msg: string): Block => { err(m.line, msg); return { type: 'raw', text: m.whole } }
  for (let k = 0; k < flat.length; k++) {
    const t = flat[k]
    if (!isMarker(t)) { out.push(t); continue }
    if (t.marker === 'end') { out.push(stray(t, `occam:end {#${t.id}} has no occam:alternatives {#${t.id}} before it.`)); continue }
    const j = flat.findIndex((x, at) => at > k && isMarker(x) && x.marker === 'end' && x.id === t.id)
    if (j < 0) { out.push(stray(t, `occam:alternatives {#${t.id}} has no occam:end {#${t.id}} after it.`)); continue }
    const blocks = flat.slice(k + 1, j).map((x) => (isMarker(x) ? stray(x, 'alternatives do not nest: this marker is inside another group.') : x))
    out.push({ type: 'alternatives', id: t.id, shown: t.shown as Meta, blocks, others: t.others as DocAlt[] })
    k = j
  }
  return out
}

export function parseDoc(text: string): Parsed {
  const lines = text.replace(/\r\n?/g, '\n').split('\n'), errors: string[] = [], doc: Doc = { title: '', blocks: [] }
  const flat: (Block | Marker)[] = []
  let i = 0
  const err = (n: number, msg: string) => errors.push(`line ${n + 1}: ${msg}`)
  if (lines[0]?.trim() === '---') {
    const end = lines.indexOf('---', 1)
    if (end < 0) err(0, 'the front matter has no closing ---.')
    for (i = 1; i < (end < 0 ? lines.length : end); i++) {
      const m = lines[i].match(/^(\w+):\s?(.*)$/)
      if (!lines[i].trim()) continue
      if (!m || !(FRONT as readonly string[]).includes(m[1])) { err(i, `"${lines[i]}": the front matter takes ${FRONT.join(', ')}.`); continue }
      const v = m[2].trim()
      if (m[1] === 'title') doc.title = v
      else if (m[1] === 'subtitle') doc.subtitle = v
      else if (m[1] === 'accent') doc.accent = v
      else doc.theme = v as Doc['theme'] // validateDoc reports a theme other than ink or paper
    }
    i = end < 0 ? lines.length : end + 1
  }
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) { i++; continue }
    const fence = line.match(FENCE)
    if (fence) {
      const open = i, n = fence[1].length, info = fence[2].trim()
      let j = i + 1
      while (j < lines.length && !new RegExp(`^\`{${n},}\\s*$`).test(lines[j])) j++
      const inner = lines.slice(open + 1, j).join('\n'), whole = lines.slice(open, j + 1).join('\n')
      if (j >= lines.length) err(open, 'this block has no closing fence.')
      i = j + 1
      const occam = info.match(/^occam:(\w+)(?:\s*\{#([\w-]+)\})?$/)
      if (!occam) { flat.push({ type: 'code', lang: info, text: inner }); continue }
      const [, kind, id] = occam
      if (kind === 'end' && id) { flat.push({ marker: 'end', id, whole, line: open }); continue }
      if (kind === 'alternatives') {
        const r = id ? readOpener(inner) : 'it needs an id: occam:alternatives {#id}.'
        if (typeof r === 'string') { err(open, `occam:alternatives: ${r}`); flat.push({ type: 'raw', text: whole }) }
        else flat.push({ marker: 'open', id: id as string, whole, line: open, ...r })
        continue
      }
      let body: unknown
      try { body = JSON.parse(inner || '{}') } catch (e) { body = e instanceof Error ? e : null }
      if (!isKind(kind)) err(open, `occam:${kind} is not a component. Use one of: ${FIGURE_KINDS.join(', ')}.`)
      else if (body instanceof Error) err(open, `occam:${kind}: the JSON does not parse (${body.message}).`)
      else if (!body || typeof body !== 'object' || Array.isArray(body)) err(open, `occam:${kind}: the body must be a JSON object.`)
      if (!isKind(kind) || !body || typeof body !== 'object' || Array.isArray(body) || body instanceof Error) {
        flat.push({ type: 'raw', text: whole }); continue
      }
      flat.push({ type: 'figure', kind, id: id ?? '', body: body as FigureBody })
      continue
    }
    const h = line.match(HEADING)
    if (h && (h[1].length === 2 || h[1].length === 3)) {
      flat.push({ type: 'heading', level: h[1].length as 2 | 3, id: h[3] ?? '', text: h[2] }); i++; continue
    }
    if (h) err(i, h[1].length === 1 ? 'a # heading: the title lives in the front matter; sections are ## and ###.' : 'headings go to ### at most.')
    if (!h && line.trim() === '---') { flat.push({ type: 'divider' }); i++; continue }
    if (!h && /^>/.test(line)) {
      const parts: string[] = []
      while (i < lines.length && /^>/.test(lines[i])) parts.push(lines[i++].replace(/^>\s?/, '').trim())
      flat.push({ type: 'quote', text: parts.join(' ') }); continue
    }
    if (!h && (ITEM.test(line) || NUM.test(line))) {
      const r = parseList(lines, i)
      flat.push(r.list); i = r.next; continue
    }
    const table = readPipeTable(lines, i)
    if (table) { flat.push(table.block); i = table.next; continue }
    // A paragraph: its first line as written (a leading \ says "this is text"), then lines up to a blank or a block.
    const parts = [line.trim().replace(/^\\/, '')]
    i++
    while (i < lines.length && lines[i].trim() && !starts(lines[i]) && !readPipeTable(lines, i)) parts.push(lines[i++].trim())
    flat.push({ type: 'paragraph', text: parts.join(' ') })
  }
  doc.blocks = giveIds(group(flat, err))
  return { doc, errors }
}

/* Ids already on a block are kept as written (validation reports duplicates); a missing one is a slug for a heading and
   <kind>-<n> for a figure, made unique against every id in the doc. Returns a new list; untouched blocks are shared. */
export function giveIds(blocks: Block[]): Block[] {
  const taken = new Set(flatBlocks(blocks).flatMap((b) => ((b.type === 'heading' || b.type === 'figure') && b.id ? [b.id] : []))), count: Record<string, number> = {}
  const unique = (base: string) => { let id = base, n = 2; while (taken.has(id)) id = `${base}-${n++}`; taken.add(id); return id }
  const give = (b: Block): Block => {
    if (b.type === 'alternatives') { const inner = b.blocks.map(give); return inner.every((x, k) => x === b.blocks[k]) ? b : { ...b, blocks: inner } }
    if (b.type === 'heading') return b.id ? b : { ...b, id: unique(slug(b.text) || 'section') }
    if (b.type !== 'figure' || b.id) return b
    let id: string
    do { count[b.kind] = (count[b.kind] ?? 0) + 1; id = `${b.kind}-${count[b.kind]}` } while (taken.has(id))
    taken.add(id)
    return { ...b, id }
  }
  return blocks.map(give)
}
