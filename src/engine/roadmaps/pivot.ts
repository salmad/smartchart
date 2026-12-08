/* Pivots (research R7): one pure function computes a pivot's result, one maps it to a slide or doc body. The pivot view
   in the browser and Recalculate on the server call the same two. No chart choosing here: the body says `auto` and the
   chart rules decide. */
import { buildIndex } from './index.js'
import { BUILTINS, isBuiltin } from './builtins.js'
import { numberText, unitFor, type NumberUnit } from './format.js'
import type { BuiltinId, FieldDef, Issue, MemberLite, NumberFormat, Pivot, PivotAxis, Roadmap } from './types.js'
import { STATUS_LABEL, STATUSES } from './types.js'
import { emptyLabel, matchesChips, type Chip } from './view.js'

export interface PivotResult {
  /** The "No …" group last; `empty` marks a date bucket with no rows, kept so the time axis has no holes. */
  groups: { key: string; label: string; empty: boolean }[]
  split: { key: string; label: string }[] | null
  /** [group][split, or 0 without a split], in raw units. */
  cells: number[][]
  /** Each group across the split, and each split value down the groups (aggregated again, so an average stays one). */
  rowTotals: number[]
  colTotals: number[]
  total: number
  unit: NumberUnit
  /** The value field's format, for table cells; none for a count. */
  format: NumberFormat | undefined
  /** The rows column's name and the value's name, for headers: "Stage", "Cheque" (or "Count"). */
  axis: string
  title: string
}

export const MAX_PIVOTS = 20
const MAX_NAME = 60
const FORMS = ['table', 'chart', 'number'] as const
const OPS = ['count', 'sum', 'avg', 'min', 'max'] as const
const BUCKETS = ['week', 'month', 'quarter'] as const
const OP_LABEL = { sum: 'Sum', avg: 'Average', min: 'Min', max: 'Max' } as const
const GROUPABLE: readonly FieldDef['type'][] = ['choice', 'person', 'checkbox', 'date']
const AXIS_BUILTINS: readonly BuiltinId[] = ['status', 'assignee', 'start', 'due']
const NONE = '\u0000none'

type Column =
  | { kind: 'builtin'; id: 'status' | 'assignee' | 'start' | 'due'; name: string }
  | { kind: 'field'; def: FieldDef; name: string }

const article = (t: string) => (/^[aeiou]/.test(t) ? 'an' : 'a')

// ── What a pivot refers to ──

/** A column a pivot names, or why it can't: deleted, or a built-in that is off. */
function columnOf(r: Pick<Roadmap, 'fields' | 'builtins'>, id: string): Column | { gone: string } {
  if (isBuiltin(id)) {
    if (!r.builtins.includes(id)) return { gone: `${BUILTINS[id].label} is switched off for this table` }
    if (!(AXIS_BUILTINS as readonly string[]).includes(id)) return { gone: `${BUILTINS[id].label} can't group a pivot` }
    return { kind: 'builtin', id: id as 'status' | 'assignee' | 'start' | 'due', name: BUILTINS[id].label }
  }
  const def = r.fields.find((f) => f.id === id)
  return def ? { kind: 'field', def, name: def.name } : { gone: '' }
}

const isDate = (c: Column) => (c.kind === 'builtin' ? c.id === 'start' || c.id === 'due' : c.def.type === 'date')

/** The built-in a filter chip reads, if any. */
function chipBuiltin(c: Chip): BuiltinId | null {
  if (c.on === 'status' || c.on === 'assignee') return c.on
  if (c.on === 'dates') return 'due'
  if (c.on === 'check') return 'status'
  return null
}

/** Why a stored pivot shows no result, or null when it can. Reported per part: rows, split, value, a filter. */
export function pivotProblem(r: Pick<Roadmap, 'fields' | 'builtins'>, p: Pivot): string | null {
  const gone = (part: string, fix: string, why: string) =>
    why ? `${p.name} needs ${part}, but ${why}. ${fix}` : `${p.name} uses ${article(part)} ${part} column that was deleted. ${fix}`
  for (const [axis, part, fix] of [
    [p.rows, 'rows', 'Choose other rows.'],
    [p.split, 'split', 'Choose another split, or none.'],
  ] as const) {
    if (!axis) continue
    const c = columnOf(r, axis.column)
    if ('gone' in c) return gone(part, fix, c.gone)
    if (c.kind === 'field' && !GROUPABLE.includes(c.def.type)) return `${p.name} groups by ${c.name}, which is now ${c.def.type}. ${fix}`
  }
  if (p.value.op !== 'count') {
    const c = columnOf(r, p.value.field)
    if ('gone' in c) return gone('value', 'Choose another value.', c.gone)
    if (c.kind !== 'field' || c.def.type !== 'number') return `${p.name} adds up ${c.name}, which is not a number. Choose another value.`
  }
  for (const chip of p.chips) {
    const b = chipBuiltin(chip)
    if (b && !r.builtins.includes(b)) return gone('filter', 'Remove that filter.', `${BUILTINS[b].label} is switched off for this table`)
    if (chip.on === 'field' && !r.fields.some((f) => f.id === chip.field)) return gone('filter', 'Remove that filter.', '')
  }
  return null
}

const list = (v: unknown) => Array.isArray(v) && v.every((x) => x === null || typeof x === 'string')

/** A stored filter chip, shaped as the table's filter bar writes it. */
function chipOk(c: unknown): boolean {
  if (!c || typeof c !== 'object') return false
  const x = c as Record<string, unknown>
  if (x.on === 'status' || x.on === 'assignee') return typeof x.is === 'boolean' && list(x.values)
  if (x.on === 'field') return typeof x.field === 'string' && typeof x.is === 'boolean' && list(x.values)
  if (x.on === 'dates') return ['overdue', 'before', 'after'].includes(x.when as string) && (x.date === undefined || typeof x.date === 'string')
  if (x.on === 'check') return typeof x.id === 'string'
  return false
}

/** A pivot as written (by the editor or an agent): its shape, then what it refers to. Refused with the reason. */
export function checkPivot(p: Pivot, r: Pick<Roadmap, 'fields' | 'builtins' | 'pivots'>): 'ok' | string {
  if (!p || typeof p !== 'object') return 'A pivot needs a name, rows, a value and a form.'
  const name = typeof p.name === 'string' ? p.name.trim() : ''
  if (!name) return 'Every pivot needs a name.'
  if (name.length > MAX_NAME) return `A pivot's name is at most ${MAX_NAME} characters.`
  if (r.pivots.some((o) => o.id !== p.id && o.name.trim().toLowerCase() === name.toLowerCase())) return `This table already has a pivot called ${o(name)}.`
  if (!FORMS.includes(p.form)) return 'Show a pivot as a table, chart or number.'
  if (p.form === 'number' && (p.rows || p.split)) return 'A number has no rows and no split: it is one total. Show it as a table or chart, or clear the rows.'
  if (p.form !== 'number' && !p.rows) return `A ${p.form} needs rows: the column to group by.`
  if (p.split && !p.rows) return 'Choose rows before a split.'
  if (!p.value || !OPS.includes(p.value.op)) return 'The value is a count, sum, average (avg), min or max.'
  if (p.value.op !== 'count') {
    const c = typeof p.value.field === 'string' ? columnOf(r, p.value.field) : { gone: '' }
    if (!('gone' in c) && (c.kind !== 'field' || c.def.type !== 'number')) {
      return `${OP_LABEL[p.value.op]} needs a number column; ${c.name} is ${article(c.kind === 'field' ? c.def.type : 'built-in')} ${c.kind === 'field' ? c.def.type : 'built-in'}.`
    }
  }
  for (const [axis, part] of [
    [p.rows, 'rows'],
    [p.split, 'split'],
  ] as const) {
    if (!axis) continue
    if (typeof axis !== 'object' || typeof axis.column !== 'string') return `The ${part} name one column.`
    const c = columnOf(r, axis.column)
    if ('gone' in c) continue // named by pivotProblem below
    if (c.kind === 'field' && !GROUPABLE.includes(c.def.type)) return `${c.name} is ${c.def.type}; a pivot groups by a choice, person, checkbox or date column.`
    if (isDate(c) && !BUCKETS.includes(axis.bucket as (typeof BUCKETS)[number])) return `${c.name} is a date: group it by week, month or quarter.`
    if (!isDate(c) && axis.bucket !== undefined) return `Only a date column groups by ${axis.bucket}; ${c.name} is not a date.`
  }
  if (p.split && p.rows && p.split.column === p.rows.column) return 'The split is a second column; it repeats the rows.'
  if (!Array.isArray(p.chips) || !p.chips.every(chipOk)) return "The filters are the table's filter chips."
  return pivotProblem(r, { ...p, name }) ?? 'ok'
}

const o = (s: string) => `“${s}”`

// ── Grouping ──

const pad = (n: number) => String(n).padStart(2, '0')
const yy = (y: number) => `’${String(y).slice(-2)}`
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** ISO week year and week number of a YYYY-MM-DD date, in UTC. */
function isoWeek(date: string): [year: number, week: number] {
  const d = new Date(`${date}T00:00:00Z`)
  const day = (d.getUTCDay() + 6) % 7 // Monday 0
  d.setUTCDate(d.getUTCDate() - day + 3) // the Thursday of this week decides its year
  const year = d.getUTCFullYear()
  return [year, Math.ceil(((d.getTime() - Date.UTC(year, 0, 1)) / 864e5 + 1) / 7)]
}

/** A bucket as a sortable index: weeks counted from a Monday, months and quarters from year 0. */
function bucketIndex(date: string, bucket: PivotAxis['bucket']): number {
  const y = Number(date.slice(0, 4))
  const m = Number(date.slice(5, 7)) - 1
  if (bucket === 'month') return y * 12 + m
  if (bucket === 'quarter') return y * 4 + Math.floor(m / 3)
  const d = new Date(`${date}T00:00:00Z`)
  return Math.floor((d.getTime() / 864e5 + 3) / 7) // 1970-01-05 was a Monday: day 4
}

function bucketLabel(index: number, bucket: PivotAxis['bucket']): { key: string; label: string } {
  if (bucket === 'month') {
    const y = Math.floor(index / 12)
    const m = index % 12
    return { key: `${y}-${pad(m + 1)}`, label: `${MONTHS[m]} ${yy(y)}` }
  }
  if (bucket === 'quarter') {
    const y = Math.floor(index / 4)
    const q = (index % 4) + 1
    return { key: `${y}-Q${q}`, label: `Q${q} ${yy(y)}` }
  }
  const monday = new Date((index * 7 - 3) * 864e5).toISOString().slice(0, 10)
  const [y, w] = isoWeek(monday)
  return { key: `${y}-W${pad(w)}`, label: `W${w} ${yy(y)}` }
}

/** How one axis sorts the rows into groups. */
interface Axis {
  /** A row's group key; null when it has no value (the "No …" group). */
  keyOf: (i: Issue) => string | null
  /** The groups to show, given which keys have rows and each key's total. */
  order: (present: Set<string>, totals: Map<string, number>) => { key: string; label: string; empty: boolean }[]
  none: string
}

function axisOf(c: Column, a: PivotAxis, members: readonly MemberLite[]): Axis {
  const person = (id: string) => members.find((m) => m.id === id)?.name ?? id
  const byValue = (label: (k: string) => string) => (present: Set<string>, totals: Map<string, number>) =>
    [...present]
      .map((key) => ({ key, label: label(key), empty: false }))
      .sort((x, y) => (totals.get(y.key) ?? 0) - (totals.get(x.key) ?? 0) || x.label.localeCompare(y.label))
  if (c.kind === 'builtin' && c.id === 'status') {
    return {
      keyOf: (i) => i.status,
      order: (present) => STATUSES.filter((s) => present.has(s)).map((s) => ({ key: s, label: STATUS_LABEL[s], empty: false })),
      none: '',
    }
  }
  if (c.kind === 'builtin' && c.id === 'assignee') return { keyOf: (i) => i.assignee, order: byValue(person), none: 'Unassigned' }
  if (isDate(c)) {
    const raw = (i: Issue) => {
      const v = c.kind === 'builtin' ? i[c.id as 'start' | 'due'] : i.fields[c.def.id]
      return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null
    }
    return {
      keyOf: (i) => {
        const d = raw(i)
        return d === null ? null : String(bucketIndex(d, a.bucket))
      },
      order: (present) => {
        if (!present.size) return []
        const ix = [...present].map(Number)
        const out = []
        for (let n = Math.min(...ix); n <= Math.max(...ix); n++) out.push({ ...bucketLabel(n, a.bucket), key: String(n), empty: !present.has(String(n)) })
        return out
      },
      none: emptyLabel(c.name),
    }
  }
  const def = (c as Column & { kind: 'field' }).def
  if (def.type === 'choice') {
    const options = def.options ?? []
    return {
      // A value whose option was removed joins the "No …" group.
      keyOf: (i) => {
        const v = i.fields[def.id]
        return typeof v === 'string' && options.some((op) => op.id === v) ? v : null
      },
      order: (present) => options.filter((op) => present.has(op.id)).map((op) => ({ key: op.id, label: op.name, empty: false })),
      none: emptyLabel(def.name),
    }
  }
  if (def.type === 'checkbox') return { keyOf: (i) => (i.fields[def.id] === true ? 'true' : null), order: byValue(() => def.name), none: emptyLabel(def.name) }
  return {
    keyOf: (i) => {
      const v = i.fields[def.id]
      return typeof v === 'string' && v ? v : null
    },
    order: byValue(person),
    none: emptyLabel(def.name),
  }
}

/** One aggregate over a set of rows. Empty sets read 0, so a date bucket with no rows draws as a gap at zero. */
function aggregate(rows: Issue[], value: Pivot['value']): number {
  if (value.op === 'count') return rows.length
  const vs = rows.map((i) => i.fields[value.field]).filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
  if (!vs.length) return 0
  if (value.op === 'sum') return vs.reduce((a, b) => a + b, 0)
  if (value.op === 'avg') return vs.reduce((a, b) => a + b, 0) / vs.length
  return value.op === 'min' ? Math.min(...vs) : Math.max(...vs)
}

/** The ordered groups of one axis over the rows, with the "No …" group last. */
function groupsOf(axis: Axis, rows: Issue[], value: Pivot['value']) {
  const buckets = new Map<string, Issue[]>()
  for (const i of rows) {
    const k = axis.keyOf(i) ?? NONE
    buckets.set(k, [...(buckets.get(k) ?? []), i])
  }
  const totals = new Map([...buckets].map(([k, list]) => [k, aggregate(list, value)]))
  const present = new Set([...buckets.keys()].filter((k) => k !== NONE))
  const groups = axis.order(present, totals)
  if (buckets.has(NONE)) groups.push({ key: NONE, label: axis.none, empty: false })
  return { groups, buckets }
}

/** A pivot's result over the table's current rows, or why it has none. Every live row that passes the filters counts
    once, parents and sub-rows alike. */
export function pivotResult(s: { roadmap: Roadmap; issues: readonly Issue[] }, p: Pivot, members: readonly MemberLite[], today: string): PivotResult | { broken: string } {
  const problem = pivotProblem(s.roadmap, p)
  if (problem) return { broken: problem }
  const idx = buildIndex([...s.issues])
  const rows = s.issues.filter((i) => i.deletedAt === null && matchesChips(i, p.chips, today, idx))
  const valueDef = p.value.op === 'count' ? undefined : s.roadmap.fields.find((f) => f.id === (p.value as { field: string }).field)
  const col = (a: PivotAxis) => columnOf(s.roadmap, a.column) as Column
  const rowsCol = p.rows ? col(p.rows) : null

  const g = rowsCol && p.rows ? groupsOf(axisOf(rowsCol, p.rows, members), rows, p.value) : { groups: [{ key: 'all', label: p.name, empty: false }], buckets: new Map([['all', rows]]) }
  const sp = p.split ? groupsOf(axisOf(col(p.split), p.split, members), rows, p.value) : null
  const splitKey = p.split ? axisOf(col(p.split), p.split, members).keyOf : null

  const rowsIn = (gk: string) => g.buckets.get(gk) ?? []
  const cells = g.groups.map((gr) =>
    sp && splitKey ? sp.groups.map((s2) => aggregate(rowsIn(gr.key).filter((i) => (splitKey(i) ?? NONE) === s2.key), p.value)) : [aggregate(rowsIn(gr.key), p.value)],
  )
  const rowTotals = g.groups.map((gr) => aggregate(rowsIn(gr.key), p.value))
  const colTotals = sp ? sp.groups.map((s2) => aggregate(sp.buckets.get(s2.key) ?? [], p.value)) : [aggregate(rows, p.value)]
  const total = aggregate(rows, p.value)
  const format = valueDef?.format
  return {
    groups: g.groups.map((x) => ({ ...x, key: x.key === NONE ? '' : x.key })),
    split: sp ? sp.groups.map((x) => ({ key: x.key === NONE ? '' : x.key, label: x.label })) : null,
    cells,
    rowTotals,
    colTotals,
    total,
    unit: unitFor([...cells.flat(), total], format),
    format,
    axis: rowsCol?.name ?? p.name,
    title: valueDef ? valueDef.name : 'Count',
  }
}

// ── As a figure ──

export type PivotForm = Pivot['form']

/** The body a pivot fills, in the shape the chart, table and number templates take (and a doc figure of those kinds). */
export type PivotBody =
  | { focus: 'auto'; chart: { kind: 'bars'; categories: string[]; series: { name: string; values: number[]; mark: 'auto' }[]; stacking: 'auto'; format: string } }
  | { focus: 'auto'; table: { columns: { label: string }[]; rows: { cells: string[]; style?: 'total' }[] } }
  | { number: { value: string; caption: string } }

/** Chart values in the unit's scale, free of float noise; the chart rounds for display. */
const scaled = (v: number, u: NumberUnit) => Math.round((v / u.scale) * 1e4) / 1e4

/** A pivot's result as a figure. Nothing here fits or chooses: an over-full figure is warned by the template's checks,
    and `auto` leaves bars, lines, stacking and the focus (a chart's series, a table's row or column) to the rules. */
export function pivotBody(r: PivotResult, form: PivotForm, name: string): PivotBody {
  if (form === 'number') return { number: { value: numberText(r.format, r.total, unitFor([r.total], r.format)), caption: name } }
  if (form === 'chart') {
    const series = r.split
      ? r.split.map((s, j) => ({ name: s.label, values: r.cells.map((row) => scaled(row[j], r.unit)), mark: 'auto' as const }))
      : [{ name: r.title, values: r.cells.map((row) => scaled(row[0], r.unit)), mark: 'auto' as const }]
    return { focus: 'auto', chart: { kind: 'bars', categories: r.groups.map((g) => g.label), series, stacking: 'auto', format: r.unit.format } }
  }
  const text = (v: number) => numberText(r.format, v, r.unit)
  const heads = r.split ? [...r.split.map((s) => s.label), 'Total'] : [r.title]
  const rows = r.groups.map((g, n) => ({ cells: [g.label, ...(r.split ? [...r.cells[n], r.rowTotals[n]] : r.cells[n]).map(text)] }))
  const total = r.split ? [...r.colTotals, r.total] : [r.total]
  return { focus: 'auto', table: { columns: [{ label: r.axis }, ...heads.map((label) => ({ label }))], rows: [...rows, { cells: ['Total', ...total.map(text)], style: 'total' }] } }
}

// ── For the editor ──

/** The columns a pivot can group by, in the table's column order: choice, person, checkbox and date fields, and the
    built-ins status, assignee, start and due that are on. */
export function pivotColumns(r: Pick<Roadmap, 'fields' | 'builtins'>): { id: string; name: string; type: FieldDef['type'] | BuiltinId; date: boolean }[] {
  const builtins = AXIS_BUILTINS.filter((b) => r.builtins.includes(b)).map((b) => ({ id: b, name: BUILTINS[b].label, type: b, date: b === 'start' || b === 'due' }))
  const fields = r.fields.filter((f) => GROUPABLE.includes(f.type)).map((f) => ({ id: f.id, name: f.name, type: f.type, date: f.type === 'date' }))
  return [...fields, ...builtins]
}

/** A new pivot to start from: counted by the first column it can group by (month buckets for a date), as a chart; a
    table with nothing to group by starts as one number. Named "Pivot", "Pivot 2"… so it never clashes. */
export function draftPivot(r: Pick<Roadmap, 'fields' | 'builtins' | 'pivots'>, id: string): Pivot {
  const first = pivotColumns(r)[0]
  const taken = new Set(r.pivots.map((p) => p.name.trim().toLowerCase()))
  let name = 'Pivot'
  for (let n = 2; taken.has(name.toLowerCase()); n++) name = `Pivot ${n}`
  const rows = first ? { column: first.id, ...(first.date ? { bucket: 'month' as const } : {}) } : null
  return { id, name, rows, split: null, value: { op: 'count' }, chips: [], form: rows ? 'chart' : 'number' }
}
