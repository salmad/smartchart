/* A figure linked to a table's pivot (contracts/linked-figure.md): the link's shape, Recalculate's merge (the pivot's data
   in, the figure's own looks and words kept, marks whose category or series is gone dropped and named), and the changes
   it lists. Pure: the recalculate tool reads the table and writes the page; the renderer and the checks read the body
   without `from`. */
import { fmt } from './components/charts/chart-math.js'
import type { PivotBody } from './roadmaps/pivot.js'
import type { Annotation, Cell, Chart, Note, Series, Table } from './types.js'

export type LinkedForm = 'chart' | 'table' | 'number'
export interface Change { label: string; from: string; to: string }
export interface LinkedFrom {
  table: string
  pivot: string
  form: LinkedForm
  at: string
  changed?: Change[]
  more?: number
  dropped?: string[]
}
export const LINKED_FORMS: readonly LinkedForm[] = ['chart', 'table', 'number']
/** How many changes `from.changed` lists; the rest are counted in `more`. */
export const MAX_CHANGED = 12

/** The part of a slide or a doc figure body a link touches. */
export interface LinkedBody {
  from?: LinkedFrom
  chart?: Chart
  table?: Table
  number?: { value: string; caption: string; tone?: 'neutral' | 'focus' | 'neg' | 'pos' }
  notes?: Note[]
  source?: string
  footnote?: string
}

/** The body as the renderer and the checks read it: the link's old figures never count as figures it shows. */
export function withoutFrom<B extends { from?: unknown }>(b: B): Omit<B, 'from'> {
  if (!('from' in b)) return b
  const { from: _from, ...rest } = b
  return rest
}

/** The link with the last recalculation's report cleared: what a caption, title, subtitle or takeaway edit leaves. */
export function settled(f: LinkedFrom): LinkedFrom {
  const { changed: _c, more: _m, dropped: _d, ...rest } = f
  return rest
}

const cellText = (c: Cell | undefined): string => (c === undefined ? '' : typeof c === 'string' ? c : c.value ?? '')

// ── Merge ──

const LOOKS = ['mark', 'color', 'format', 'area', 'dashed'] as const

function mergeChart(old: Chart, fresh: Extract<PivotBody, { chart: unknown }>['chart'], notes: Note[] | undefined, dropped: string[]) {
  const oc = old.categories ?? [], os = old.series ?? []
  const cats = fresh.categories, names = fresh.series.map((s) => s.name)
  const catAt = (i: number | undefined) => (i === undefined ? -1 : cats.indexOf(oc[i] ?? '\u0000'))
  const serAt = (i: number | undefined) => (i === undefined ? -1 : names.indexOf(os[i]?.name ?? '\u0000'))
  const series: Series[] = fresh.series.map((s) => {
    const was = os.find((o) => o.name === s.name)
    const looks = Object.fromEntries(LOOKS.flatMap((k) => (was && was[k] !== undefined ? [[k, was[k]]] : [])))
    return { ...s, ...looks }
  })
  let highlight: Chart['highlight']
  if (old.highlight) {
    const s = serAt(old.highlight.series), i = catAt(old.highlight.index)
    if (s >= 0 && i >= 0) highlight = { series: s, index: i }
    else dropped.push(`the highlight on ${oc[old.highlight.index] ?? 'a category'}`)
  }
  const annotations = (old.annotations ?? []).flatMap((a): Annotation[] => {
    const from = a.from === undefined ? undefined : catAt(a.from), to = a.to === undefined ? undefined : catAt(a.to)
    const series = a.series === undefined ? undefined : serAt(a.series)
    if (from === -1 || to === -1 || series === -1) {
      const span = a.from === undefined ? (a.label ? ` “${a.label}”` : '') : ` from ${oc[a.from] ?? '?'}${a.to === undefined ? '' : ` to ${oc[a.to] ?? '?'}`}`
      dropped.push(`the annotation${span}`)
      return []
    }
    return [{ ...a, ...(from === undefined ? {} : { from }), ...(to === undefined ? {} : { to }), ...(series === undefined ? {} : { series }) }]
  })
  const nextNotes = notes?.map((n) => {
    if (!n.point) return n
    const s = serAt(n.point.series), i = catAt(n.point.index)
    if (s >= 0 && i >= 0) return { ...n, point: { series: s, index: i } }
    dropped.push(`the point of the note “${n.title}” on ${oc[n.point.index] ?? 'a category'}`)
    const { point: _p, ...rest } = n
    return rest
  })
  const stacking = old.stacking && old.stacking !== 'auto' ? old.stacking : fresh.stacking
  const { highlight: _h, annotations: _a, ...keep } = old
  const chart: Chart = {
    ...keep,
    kind: 'bars',
    stacking,
    categories: cats,
    series,
    format: fresh.format,
    ...(highlight ? { highlight } : {}),
    ...(old.annotations ? { annotations } : {}),
  }
  return { chart, notes: nextNotes }
}

const COLUMN_LOOKS: [key: keyof Table['columns'][number], name: string][] = [['focus', 'focus'], ['bars', 'bars'], ['heat', 'heat'], ['outline', 'outline'], ['target', 'target']]

function mergeTable(old: Table, fresh: Extract<PivotBody, { table: unknown }>['table'], dropped: string[]): Table {
  const columns = fresh.columns.map((c) => {
    const was = old.columns.find((o) => o.label === c.label)
    return was ? { ...was, label: c.label } : { ...c }
  })
  for (const o of old.columns) {
    if (fresh.columns.some((c) => c.label === o.label)) continue
    for (const [k, name] of COLUMN_LOOKS) if (o[k]) dropped.push(`the ${name} on the ${o.label ?? 'unnamed'} column`)
  }
  const firstOf = (r: { cells: Cell[] }) => cellText(r.cells[0])
  const rows = fresh.rows.map((r) => {
    const was = old.rows.find((o) => firstOf(o) === firstOf(r))
    return { ...r, ...(was?.style ? { style: was.style } : {}), ...(was?.focus ? { focus: true } : {}) }
  })
  for (const o of old.rows) if (o.focus && !fresh.rows.some((r) => firstOf(r) === firstOf(o))) dropped.push(`the focus on ${firstOf(o)}`)
  return { ...old, columns, rows }
}

/** The figure after Recalculate: the pivot's data in `fresh`, everything else of `body` kept per the contract. `dropped`
    names each mark that went because its category, series, row or column is gone. `from` is left as it was. */
export function mergeLinked<B extends LinkedBody>(body: B, form: LinkedForm, fresh: PivotBody): { body: B; dropped: string[] } {
  const dropped: string[] = []
  if (form === 'number' && 'number' in fresh) {
    return { body: { ...body, number: { ...(body.number ?? { caption: fresh.number.caption }), value: fresh.number.value } }, dropped }
  }
  if (form === 'table' && 'table' in fresh) {
    return { body: { ...body, table: mergeTable(body.table ?? { columns: [], rows: [] }, fresh.table, dropped) }, dropped }
  }
  if (form === 'chart' && 'chart' in fresh) {
    const { chart, notes } = mergeChart(body.chart ?? {}, fresh.chart, body.notes, dropped)
    return { body: { ...body, chart, ...(notes ? { notes } : {}) }, dropped }
  }
  throw new Error(`A ${form} figure can't take this pivot body.`)
}

// ── Diff ──

/** A chart format's scale, from its compact suffix ("£{v}m" is millions), so £2m and £2,000k read as the same value. */
const SUFFIX: Record<string, number> = { k: 1e3, m: 1e6, bn: 1e9 }
const scaleOf = (format = '{v}') => SUFFIX[/\{v\}(k|m|bn)\b/.exec(format)?.[1] ?? ''] ?? 1

/** Each value a figure shows, by its label: its text, and for a chart its value in real units, in the figure's order. */
function valuesOf(b: LinkedBody | PivotBody, form: LinkedForm): Map<string, { text: string; real?: number }> {
  const out = new Map<string, { text: string; real?: number }>()
  if (form === 'number' && 'number' in b && b.number) out.set(b.number.caption, { text: b.number.value })
  if (form === 'table' && 'table' in b && b.table) {
    const heads = b.table.columns.map((c) => c.label ?? '')
    for (const r of b.table.rows) r.cells.slice(1).forEach((c, j) => out.set(`${cellText(r.cells[0])} · ${heads[j + 1] ?? ''}`, { text: cellText(c) }))
  }
  if (form === 'chart' && 'chart' in b && b.chart) {
    const ch = b.chart, series = ch.series ?? [], one = series.length === 1
    for (const [i, cat] of (ch.categories ?? []).entries()) for (const s of series) {
      const v = s.values[i]
      const f = ('format' in s ? s.format : undefined) ?? ch.format
      if (v !== undefined) out.set(one ? cat : `${cat} · ${s.name}`, { text: fmt(f, v), real: v * scaleOf(f) })
    }
  }
  return out
}

/** What a recalculation changed, label by label (a category, a category · series, a row · column, the number's
    caption): new and changed values in the new order, then those that went. At most MAX_CHANGED listed; `more` counts the rest. */
export function diffValues(old: LinkedBody | PivotBody, next: LinkedBody | PivotBody, form: LinkedForm): { changed: Change[]; more: number } {
  const a = valuesOf(old, form), b = valuesOf(next, form), all: Change[] = []
  const same = (x: { text: string; real?: number }, y: { text: string; real?: number }) =>
    x.real !== undefined && y.real !== undefined ? Math.abs(x.real - y.real) <= 1e-9 * Math.max(1, Math.abs(x.real)) : x.text === y.text
  for (const [label, to] of b) {
    const was = a.get(label)
    if (!was || !same(was, to)) all.push({ label, from: was?.text ?? 'none', to: to.text })
  }
  for (const [label, from] of a) if (!b.has(label)) all.push({ label, from: from.text, to: 'none' })
  return { changed: all.slice(0, MAX_CHANGED), more: Math.max(0, all.length - MAX_CHANGED) }
}

// ── Shape ──

export const LINK_ONLY = '`from`: only chart, table and number figures can be linked to a table.'
const LINK_KEYS = ['table', 'pivot', 'form', 'at', 'changed', 'more', 'dropped']
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/
const str = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''

/** What is wrong with a stored link on a figure of `kind` (a template or a doc figure kind), as "from.…" errors. */
export function checkFrom(v: unknown, kind: string): string[] {
  if (!(LINKED_FORMS as readonly string[]).includes(kind)) return [LINK_ONLY]
  if (!v || typeof v !== 'object' || Array.isArray(v)) return ['from: a link, { table, pivot, form, at }.']
  const f = v as Record<string, unknown>, out: string[] = []
  if (!str(f.table)) out.push('from.table: required, a table id.')
  if (!str(f.pivot)) out.push('from.pivot: required, a pivot id.')
  if (f.form !== kind) out.push(`from.form: ${JSON.stringify(f.form)} on a ${kind}; a link fills the figure it is on: ${kind}.`)
  if (typeof f.at !== 'string' || !ISO.test(f.at)) out.push('from.at: an ISO time.')
  const change = (c: unknown) => !!c && typeof c === 'object' && ['label', 'from', 'to'].every((k) => typeof (c as Record<string, unknown>)[k] === 'string')
  if (f.changed !== undefined && !(Array.isArray(f.changed) && f.changed.length <= MAX_CHANGED && f.changed.every(change))) out.push('from.changed: a list of { label, from, to }.')
  if (f.more !== undefined && !(Number.isInteger(f.more) && (f.more as number) >= 0)) out.push('from.more: a whole number.')
  if (f.dropped !== undefined && !(Array.isArray(f.dropped) && f.dropped.every((d) => typeof d === 'string'))) out.push('from.dropped: a list of sentences.')
  for (const k of Object.keys(f)) if (!LINK_KEYS.includes(k)) out.push(`from.${k}: not part of a link. Allowed: ${LINK_KEYS.join(', ')}.`)
  return out
}

// ── The write path ──

export const LINK_BY_RECALCULATE = 'Use recalculate with from to link a figure.'
/** What a figure's caption is, for clearing `changed`: the figure's, or a number's own. */
const captionOf = (b: { caption?: string; number?: { caption?: string } }) => `${b.caption ?? ''}\u0000${b.number?.caption ?? ''}`
/** The same value, whatever order its keys were written in. */
const canon = (v: unknown): unknown => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon((v as Record<string, unknown>)[k])])) : v)
const same = (a: unknown, b: unknown) => JSON.stringify(canon(a)) === JSON.stringify(canon(b))

/** A figure's body after a hand edit that saw it without its link (the editors read asSlide): the link put back, its
    report cleared when the caption changed. */
export function relinked<B extends LinkedBody & { caption?: string }>(before: LinkedBody & { caption?: string }, after: B): B {
  const from = before.from
  if (!from) return after
  return { ...after, from: captionOf(before) === captionOf(after) ? from : settled(from) }
}

/** L2, as a write returns it. */
export const editedMessage = (tableName: string, pivotName: string) => `Linked to ${tableName} · ${pivotName}: Recalculate will replace this edit. Unlink to keep it.`

/** Any write but recalculate, on figures by id (`before` → `after`): a link may stay as it was, lose its report
    (Dismiss) or go (Unlink), never be added or altered. An edit to the words that make the claim (`wordsOf`: a doc
    figure's caption by default; a slide's title, subtitle and takeaway) clears the report: the writer has looked again.
    `edited` lists the linked figures whose data the write changed, for L2. */
export function guardLinks<F extends { id: string; body: LinkedBody }>(before: readonly F[], after: readonly F[], wordsOf: (b: F['body']) => string = captionOf): { refused: string } | { after: F[]; edited: { id: string; from: LinkedFrom }[] } {
  const was = new Map(before.map((f) => [f.id, f]))
  const edited: { id: string; from: LinkedFrom }[] = []
  const out: F[] = []
  for (const f of after) {
    const from = f.body.from
    if (!from) { out.push(f); continue }
    const prev = was.get(f.id), pf = prev?.body.from
    if (!pf || !(same(from, pf) || same(from, settled(pf)))) return { refused: LINK_BY_RECALCULATE }
    if (prev && diffValues(prev.body, f.body, from.form).changed.length) edited.push({ id: f.id, from })
    out.push(prev && wordsOf(prev.body) !== wordsOf(f.body) && !same(from, settled(from)) ? { ...f, body: { ...f.body, from: settled(from) } } : f)
  }
  return { after: out, edited }
}

/** L1 and L3 for a linked figure, from what it stores. `where` is what to check again: a consulting slide's title, a
    pitch slide's subtitle, a number slide's caption (it has no title), or a doc figure's caption and the text around it. */
export function linkMessages(from: LinkedFrom, where: 'title' | 'subtitle' | 'caption' | 'doc'): { id: 'L1' | 'L3'; msg: string }[] {
  const out: { id: 'L1' | 'L3'; msg: string }[] = []
  if (from.changed?.length) {
    const list = from.changed.map((c) => `${c.label} ${c.from} → ${c.to}`).join(', ') + (from.more ? `, and ${from.more} more` : '')
    const check = where === 'doc' ? 'Check the caption and the text around it.' : `Check the ${where} still holds.`
    out.push({ id: 'L1', msg: `The figures changed when recalculated: ${list}. ${check}` })
  }
  if (from.dropped?.length) {
    const list = from.dropped.length === 1 ? from.dropped[0] : `${from.dropped.slice(0, -1).join(', ')} and ${from.dropped.at(-1)}`
    out.push({ id: 'L3', msg: `Recalculate removed ${list}: ${from.dropped.length === 1 ? 'its' : 'their'} category is no longer in the data.` })
  }
  return out
}
