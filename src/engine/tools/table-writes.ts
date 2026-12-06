/* Table writes: write_rows (create, update, move, delete, restore; each row saved on its own, so one refusal leaves the
   others written) and set_table (name, fields, built-ins, layout, sprints). */
import type { IssueProps, RoadmapOp } from '../roadmaps/ops.js'
import type { BuiltinId, FieldDef, FieldOption, TableLayout } from '../roadmaps/types.js'
import { BUILTIN_IDS } from '../roadmaps/types.js'
import { BUILTINS, isBuiltin } from '../roadmaps/builtins.js'
import { REQUEST, SWITCH_ON, TABLE, loaded, refusal, reload, requireRequest, rowId, save } from './table-input.js'
import { propsFrom, rowOut, tableOut, todayUtc } from './table-rows.js'
import { DESTRUCTIVE, ToolError, WRITE, tool, type JsonSchema, type LoadedRoadmap, type ToolContext } from './types.js'

type Action = 'create' | 'update' | 'move' | 'delete' | 'restore'
interface RowIn { row?: string; ref?: string; title?: string; values?: Record<string, unknown>; parent?: string | null; before?: string; after?: string }

const MAX_ROWS = 100
const NULLABLE: JsonSchema = { oneOf: [{ type: 'string' }, { type: 'null' }] }
const ROW_IN: JsonSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    row: { type: 'string' }, ref: { type: 'string' }, title: { type: 'string' }, values: { type: 'object', additionalProperties: true },
    parent: NULLABLE, before: { type: 'string' }, after: { type: 'string' },
  },
}
/** The layout as an agent writes it: columns by name or id, in order; the title column's name; whether keys show. */
interface LayoutIn { columns?: string[]; title?: string; keys?: boolean }

const normName = (s: string) => s.trim().toLowerCase().replace(/[\s_-]+/g, '')

/** Built-ins by id or name ("Sub-rows"), in the table's own order; an unknown one is passed on for the op to refuse. */
function builtinIds(list: string[]): BuiltinId[] {
  const ids = list.map((b) => BUILTIN_IDS.find((id) => normName(id) === normName(b) || normName(BUILTINS[id].label) === normName(b)) ?? b)
  const known = BUILTIN_IDS.filter((id) => ids.includes(id))
  return [...known, ...(ids.filter((b) => !isBuiltin(b)) as BuiltinId[])]
}

/** A layout from names, keeping each column's stored width; a name that isn't a column is passed on for the op to refuse. */
function layoutFrom(t: LoadedRoadmap, l: LayoutIn, fields: FieldDef[]): TableLayout {
  const cur = t.roadmap.layout
  const idOf = (n: string) =>
    fields.find((f) => f.id === n)?.id ?? fields.find((f) => normName(f.name) === normName(n))?.id ?? builtinIds([n])[0]
  const columns = l.columns ? l.columns.map(idOf).map((id) => cur.columns.find((c) => c.id === id) ?? { id }) : cur.columns
  return { columns, title: l.title ?? cur.title, keys: l.keys ?? cur.keys }
}

const newRowId = () => `iss_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
const refuse = (reason: string) => new ToolError('refused', reason)

/** One row's op. Rows named by key, id, or the ref of a row created earlier in the same call. */
function opFor(t: LoadedRoadmap, action: Action, r: RowIn, refs: Map<string, string>): { op: RoadmapOp; id: string } {
  const find = (x: string) => {
    const id = refs.get(x) ?? rowId(t, x)
    if (!id) throw refuse(`No row ${x} in this table.`)
    return id
  }
  if (action === 'create') {
    const props: IssueProps = r.values ? propsFrom(t, r.values) : {}
    const title = r.title ?? props.title
    delete props.title
    if (typeof title !== 'string' || !title.trim()) throw refuse('A new row needs a title.')
    const id = newRowId()
    const row = {
      id, parentId: r.parent ? find(r.parent) : null, title, inheritFields: false,
      ...(r.after ? { after: find(r.after) } : {}), ...(Object.keys(props).length ? { props } : {}),
    }
    return { op: { op: 'create', issues: [row] }, id }
  }
  if (!r.row) throw refuse('Name the row: its key or id.')
  const id = find(r.row)
  if (action === 'update') {
    const props: IssueProps = r.values ? propsFrom(t, r.values) : {}
    if (r.title !== undefined) props.title = r.title
    if (!Object.keys(props).length) throw refuse('Nothing to change: give title or values.')
    return { op: { op: 'set', ids: [id], props }, id }
  }
  if (action === 'move') {
    if (r.before && r.after) throw refuse('Give before or after, not both.')
    const parentId = r.parent === undefined ? t.issues.find((i) => i.id === id)?.parentId ?? null : r.parent === null ? null : find(r.parent)
    return { op: { op: 'move', id, parentId, ...(r.before ? { before: find(r.before) } : {}), ...(r.after ? { after: find(r.after) } : {}) }, id }
  }
  return { op: { op: action, ids: [id] }, id }
}

const slug = (s: string, prefix: string, used: Set<string>) => {
  const base = `${prefix}${s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 24) || 'x'}`
  let id = base
  for (let n = 2; used.has(id); n++) id = `${base}_${n}`
  used.add(id)
  return id
}

/** Field definitions as sent, with ids kept where a field or option of that name exists and made where none does. */
function withIds(sent: FieldDef[], current: readonly FieldDef[]): FieldDef[] {
  const used = new Set([...current.map((f) => f.id), ...sent.flatMap((f) => (f.id ? [f.id] : []))])
  return sent.map((f) => {
    const name = typeof f.name === 'string' ? f.name : ''
    const was = current.find((c) => c.id === f.id) ?? current.find((c) => c.name.trim().toLowerCase() === name.trim().toLowerCase())
    const id = f.id || was?.id || slug(name, 'fld_', used)
    if (!Array.isArray(f.options)) return { ...f, id }
    const optUsed = new Set(f.options.flatMap((o) => (o.id ? [o.id] : [])))
    const options = f.options.map((o): FieldOption => {
      const old = was?.options?.find((x) => x.name.trim().toLowerCase() === String(o.name ?? '').trim().toLowerCase())
      return { ...o, id: o.id || old?.id || slug(String(o.name ?? ''), '', optUsed) }
    })
    return { ...f, id, options }
  })
}

export const tableWriteTools = [
  tool<{ table: string; action: Action; rows: RowIn[]; request: string }>({
    name: 'write_rows',
    title: 'Write rows',
    group: 'tables',
    scope: 'roadmap',
    annotations: DESTRUCTIVE,
    description: 'Create, update, move, delete or restore rows. Each row is written on its own; refused rows come back with the reason.',
    input: {
      type: 'object',
      additionalProperties: false,
      required: ['table', 'action', 'rows', 'request'],
      properties: { table: TABLE, action: { type: 'string', enum: ['create', 'update', 'move', 'delete', 'restore'] }, rows: { type: 'array', items: ROW_IN }, request: REQUEST },
    },
    run: async (ctx: ToolContext, { action, rows, request }) => {
      requireRequest(request)
      const t = loaded(ctx)
      if (!rows.length) throw new ToolError('bad_input', 'rows: at least one.')
      if (rows.length > MAX_ROWS) throw new ToolError('bad_input', `rows: at most ${MAX_ROWS} a call.`, 'Split them over several calls.')
      const refs = new Map<string, string>(), created = new Map<string, string>()
      const changed: string[] = [], refused: { row: string; reason: string }[] = []
      for (const [i, r] of rows.entries()) {
        const label = r.row ?? r.ref ?? r.title ?? `#${i + 1}`
        let next: { op: RoadmapOp; id: string }
        try { next = opFor(t, action, r, refs) } catch (e) {
          if (!(e instanceof ToolError) || e.code !== 'refused') throw e
          refused.push({ row: label, reason: e.message })
          continue
        }
        let said: Awaited<ReturnType<typeof save>>
        try { said = await save(ctx, next.op) } catch (e) {
          // Rows already saved stay saved: report them, and these as not written, so a retry sends only these.
          if (!changed.length || !(e instanceof ToolError)) throw e
          for (const left of rows.slice(i)) refused.push({ row: left.row ?? left.ref ?? left.title ?? '', reason: `Not written: ${e.message}` })
          break
        }
        if ('refused' in said) { refused.push({ row: label, reason: said.refused }); continue }
        if (r.ref) { refs.set(r.ref, next.id); created.set(next.id, r.ref) }
        for (const c of said.changed) if (!changed.includes(c.id)) changed.push(c.id)
      }
      if (!changed.length && refused.length) {
        const off = refused.some((x) => x.reason.endsWith('is switched off for this table.'))
        throw new ToolError('refused', refused.map((x) => `${x.row}: ${x.reason}`).join(' '), off ? SWITCH_ON : 'Fix it and call again; nothing was changed.')
      }
      const fresh = await reload(ctx), today = todayUtc(ctx.now())
      const out = changed.flatMap((id) => {
        const row = fresh.issues.find((x) => x.id === id)
        if (!row) return []
        const ref = created.get(id)
        return [ref ? { ref, ...rowOut(fresh, row, today) } : rowOut(fresh, row, today)]
      })
      return { result: { rows: out, ...(action === 'delete' ? { deleted: out.length } : {}), ...(refused.length ? { refused } : {}) } }
    },
  }),

  tool<{
    table: string; name?: string; fields?: FieldDef[]; builtins?: string[]; layout?: LayoutIn
    sprints?: { start: string; weeks: number } | null; request: string
  }>({
    name: 'set_table',
    title: 'Change a table',
    group: 'tables',
    scope: 'roadmap',
    annotations: WRITE,
    description: 'Rename the table, replace its fields (the full list, in order), switch built-ins, order columns, or set sprints.',
    input: {
      type: 'object',
      additionalProperties: false,
      required: ['table', 'request'],
      properties: {
        table: TABLE,
        name: { type: 'string' },
        fields: { type: 'array', items: { type: 'object', additionalProperties: true } },
        builtins: { type: 'array', items: { type: 'string' } },
        layout: { type: 'object', additionalProperties: false, properties: { columns: { type: 'array', items: { type: 'string' } }, title: { type: 'string' }, keys: { type: 'boolean' } } },
        sprints: { oneOf: [{ type: 'null' }, { type: 'object', additionalProperties: false, required: ['start', 'weeks'], properties: { start: { type: 'string' }, weeks: { type: 'integer', minimum: 1, maximum: 8 } } }] },
        request: REQUEST,
      },
    },
    run: async (ctx, { name, fields, builtins, layout, sprints, request }) => {
      requireRequest(request)
      const t = loaded(ctx)
      if ([name, fields, builtins, layout, sprints].every((x) => x === undefined)) throw new ToolError('bad_input', 'Give name, fields, builtins, layout or sprints.')
      if (name !== undefined && !name.trim()) throw new ToolError('bad_input', 'Every table needs a name.')
      const op: RoadmapOp = {
        op: 'roadmap',
        ...(name !== undefined ? { name: name.trim().slice(0, 200) } : {}),
        ...(fields !== undefined ? { fields: withIds(fields, t.roadmap.fields) } : {}),
        ...(builtins !== undefined ? { builtins: builtinIds(builtins) } : {}),
        ...(layout !== undefined ? { layout: layoutFrom(t, layout, fields !== undefined ? withIds(fields, t.roadmap.fields) : t.roadmap.fields) } : {}),
        ...(sprints !== undefined ? { sprints } : {}),
      }
      const said = await save(ctx, op)
      if ('refused' in said) throw refusal(said.refused)
      return { result: tableOut(await reload(ctx), todayUtc(ctx.now()), ctx.links?.edit ?? '') }
    },
  }),
]
