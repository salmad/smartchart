/* Pivot tools: write_pivot (create, update, delete) and get_pivot. Columns, people and options by name, as the other
   table tools take them; the result is the pivot as a table body. Rules are in get_guide("table"). */
import type { Pivot, PivotAxis } from '../roadmaps/types.js'
import { pivotBody, pivotResult } from '../roadmaps/pivot.js'
import type { Chip } from '../roadmaps/view.js'
import { REQUEST, TABLE, loaded, refusal, reload, requireRequest, save } from './table-input.js'
import { column, filterChips, todayUtc } from './table-rows.js'
import { BUILTINS, isBuiltin } from '../roadmaps/builtins.js'
import { STATUS_LABEL, type Status } from '../roadmaps/types.js'
import { READ, ToolError, WRITE, tool, type JsonSchema, type LoadedRoadmap } from './types.js'

type AxisIn = string | { column: string; bucket?: PivotAxis['bucket'] } | null
interface PivotIn {
  id?: string
  name?: string
  rows?: AxisIn
  split?: AxisIn
  value?: { op: Pivot['value']['op']; column?: string }
  filter?: Record<string, unknown>
  exclude?: Record<string, unknown>
  form?: Pivot['form']
}

const AXIS: JsonSchema = {
  oneOf: [
    { type: 'null' },
    { type: 'string' },
    { type: 'object', additionalProperties: false, required: ['column'], properties: { column: { type: 'string' }, bucket: { type: 'string', enum: ['week', 'month', 'quarter'] } } },
  ],
}
const PIVOT_IN: JsonSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'string' },
    name: { type: 'string' },
    rows: AXIS,
    split: AXIS,
    value: { type: 'object', additionalProperties: false, required: ['op'], properties: { op: { type: 'string', enum: ['count', 'sum', 'avg', 'min', 'max'] }, column: { type: 'string' } } },
    filter: { type: 'object', additionalProperties: true },
    exclude: { type: 'object', additionalProperties: true },
    form: { type: 'string', enum: ['table', 'chart', 'number'] },
  },
}

const norm = (s: string) => s.trim().toLowerCase()

/** A stored pivot by its id or name. */
function pivotOf(t: LoadedRoadmap, ref: string | undefined): Pivot {
  const p = ref === undefined ? undefined : t.roadmap.pivots.find((x) => x.id === ref) ?? t.roadmap.pivots.find((x) => norm(x.name) === norm(ref))
  if (!p) throw new ToolError('not_found', `No pivot ${ref ?? ''} in this table.`.replace('  ', ' '), 'get_table lists its pivots.')
  return p
}

/** A column's id as a pivot stores it: a field id or a built-in id. */
function columnId(t: LoadedRoadmap, name: string): string {
  const c = column(t, name)
  if ('title' in c) throw new ToolError('refused', 'A pivot groups and adds up columns, not the title.')
  return 'def' in c ? c.def.id : c.builtin
}

function axisIn(t: LoadedRoadmap, a: AxisIn | undefined): PivotAxis | null | undefined {
  if (a === undefined || a === null) return a
  const { column: name, bucket } = typeof a === 'string' ? { column: a, bucket: undefined } : a
  return { column: columnId(t, name), ...(bucket ? { bucket } : {}) }
}

function chipsIn(t: LoadedRoadmap, filter: Record<string, unknown> = {}, exclude: Record<string, unknown> = {}): Chip[] {
  const out = filterChips(t, exclude).map((c): Chip => {
    if (c.on === 'check') throw new ToolError('bad_input', 'exclude takes columns; filter by check instead.')
    return 'is' in c ? { ...c, is: false } : c
  })
  return [...filterChips(t, filter), ...out]
}

/** The pivot as sent, over the one it changes (update) or nothing (create). */
function pivotIn(t: LoadedRoadmap, sent: PivotIn, was: Pivot | null, id: string): Pivot {
  const rows = axisIn(t, sent.rows)
  const split = axisIn(t, sent.split)
  const value = sent.value === undefined ? undefined : sent.value.op === 'count' ? { op: 'count' as const } : { op: sent.value.op, field: columnId(t, sent.value.column ?? '') }
  const chips = sent.filter === undefined && sent.exclude === undefined ? undefined : chipsIn(t, sent.filter, sent.exclude)
  if (!was && (sent.name === undefined || rows === undefined && sent.form !== 'number' || value === undefined || sent.form === undefined)) {
    throw new ToolError('bad_input', 'A new pivot needs name, rows, value and form.')
  }
  return {
    id,
    name: sent.name ?? was?.name ?? '',
    rows: rows !== undefined ? rows : was?.rows ?? null,
    split: split !== undefined ? split : sent.rows === null ? null : was?.split ?? null,
    value: value ?? was?.value ?? { op: 'count' },
    chips: chips ?? was?.chips ?? [],
    form: sent.form ?? was?.form ?? 'table',
  }
}

function newId(t: LoadedRoadmap, name: string): string {
  const base = `pv_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 24) || 'x'}`
  let id = base
  for (let n = 2; t.roadmap.pivots.some((p) => p.id === id); n++) id = `${base}_${n}`
  return id
}

// ── Out, by name ──

function nameOf(t: LoadedRoadmap, id: string): string {
  return t.roadmap.fields.find((f) => f.id === id)?.name ?? (isBuiltin(id) ? BUILTINS[id].label : id)
}

function chipOut(t: LoadedRoadmap, c: Chip) {
  if (c.on === 'check') return { check: c.id }
  if (c.on === 'dates') return { due: c.when, ...(c.date ? { date: c.date } : {}) }
  const member = (v: string | null) => (v === null ? null : t.members.find((m) => m.id === v)?.name ?? v)
  if (c.on === 'status') return { column: 'Status', is: c.is, values: c.values.map((v: Status) => STATUS_LABEL[v]) }
  if (c.on === 'assignee') return { column: 'Assignee', is: c.is, values: c.values.map(member) }
  const def = t.roadmap.fields.find((f) => f.id === c.field)
  const value = (v: string | null) => (v === null ? null : def?.type === 'choice' ? def.options?.find((o) => o.id === v)?.name ?? v : def?.type === 'person' ? member(v) : v)
  return { column: def?.name ?? c.field, is: c.is, values: c.values.map(value) }
}

const axisOut = (t: LoadedRoadmap, a: PivotAxis | null) => (a ? { column: nameOf(t, a.column), ...(a.bucket ? { bucket: a.bucket } : {}) } : null)

/** A pivot as get_pivot shows it: the definition by name, then its result as a table, or why it is broken. */
function pivotOut(t: LoadedRoadmap, p: Pivot, today: string) {
  const r = pivotResult(t, p, t.members, today)
  const body = 'broken' in r ? null : pivotBody(r, 'table', p.name)
  return {
    pivot: {
      id: p.id,
      name: p.name,
      rows: axisOut(t, p.rows),
      split: axisOut(t, p.split),
      value: p.value.op === 'count' ? { op: 'count' } : { op: p.value.op, column: nameOf(t, p.value.field) },
      filter: p.chips.map((c) => chipOut(t, c)),
      form: p.form,
    },
    ...('broken' in r ? { broken: r.broken } : body && 'table' in body ? { result: body.table } : {}),
  }
}

export const pivotTools = [
  tool<{ table: string; action: 'create' | 'update' | 'delete'; pivot: PivotIn; request: string }>({
    name: 'write_pivot',
    title: 'Write a pivot',
    group: 'tables',
    scope: 'roadmap',
    annotations: WRITE,
    description: 'Create, update or delete a Pivot: a named summary of a table (rows, optional split, value, filters, form). Returns its result.',
    input: {
      type: 'object',
      additionalProperties: false,
      required: ['table', 'action', 'pivot', 'request'],
      properties: { table: TABLE, action: { type: 'string', enum: ['create', 'update', 'delete'] }, pivot: PIVOT_IN, request: REQUEST },
    },
    run: async (ctx, { action, pivot, request }) => {
      requireRequest(request)
      const t = loaded(ctx)
      const was = action === 'create' ? null : pivotOf(t, pivot.id ?? pivot.name)
      const next = action === 'delete' || !was ? null : pivotIn(t, pivot, was, was.id)
      const made = action === 'create' ? pivotIn(t, pivot, null, newId(t, pivot.name ?? '')) : null
      const pivots =
        action === 'delete' ? t.roadmap.pivots.filter((p) => p.id !== was?.id)
          : made ? [...t.roadmap.pivots, made]
            : t.roadmap.pivots.map((p) => (p.id === was?.id && next ? next : p))
      const said = await save(ctx, { op: 'roadmap', pivots })
      if ('refused' in said) throw refusal(said.refused)
      if (action === 'delete') return { result: { deleted: was?.id } }
      const fresh = await reload(ctx)
      return { result: pivotOut(fresh, pivotOf(fresh, (made ?? next)?.id), todayUtc(ctx.now())) }
    },
  }),

  tool<{ table: string; pivot: string }>({
    name: 'get_pivot',
    title: 'Open a pivot',
    group: 'tables',
    scope: 'roadmap',
    annotations: READ,
    description: "A Pivot's definition and its current result as a table, or `broken` with the reason.",
    input: { type: 'object', additionalProperties: false, required: ['table', 'pivot'], properties: { table: TABLE, pivot: { type: 'string', description: 'A pivot id or name from get_table.' } } },
    run: async (ctx, { pivot }) => {
      const t = loaded(ctx)
      return { result: pivotOut(t, pivotOf(t, pivot), todayUtc(ctx.now())) }
    },
  }),
]
