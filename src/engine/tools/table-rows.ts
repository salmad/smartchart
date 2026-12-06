/* A table and its rows as an agent reads and writes them: columns by name, choices by option name, people by name. Only the columns
   that are on show; an empty value is left out. */
import { currentSprint } from '../roadmaps/sprints.js'
import { CHECK_IDS, checksOn, issueFailsCheck, type CheckId } from '../roadmaps/checks.js'
import { BUILTINS, isBuiltin } from '../roadmaps/builtins.js'
import { keyOf } from '../roadmaps/fields.js'
import { buildIndex, type IssueIndex } from '../roadmaps/index.js'
import type { IssueProps } from '../roadmaps/ops.js'
import { STATUS_LABEL, STATUSES, type BuiltinId, type FieldDef, type FieldValue, type Issue, type Status } from '../roadmaps/types.js'
import type { Chip } from '../roadmaps/view.js'
import { SWITCH_ON } from './table-input.js'
import { ToolError, type LoadedRoadmap } from './types.js'

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')
const VALUE_BUILTINS = ['status', 'assignee', 'start', 'due', 'sprint'] as const
type ValueBuiltin = (typeof VALUE_BUILTINS)[number]

export const todayUtc = (now: number) => new Date(now).toISOString().slice(0, 10)

export interface RowOut {
  key: string
  id: string
  title: string
  parent?: string
  status?: Status
  assignee?: string
  start?: string
  due?: string
  sprint?: string
  values: Record<string, FieldValue>
  checks?: CheckId[]
  deleted?: true
}

const memberName = (t: LoadedRoadmap, id: string) => t.members.find((m) => m.id === id)?.name ?? id

function shown(t: LoadedRoadmap, def: FieldDef, v: FieldValue): FieldValue {
  if (def.type === 'choice') return def.options?.find((o) => o.id === v)?.name ?? v
  if (def.type === 'person' && typeof v === 'string') return memberName(t, v)
  return v
}

export function rowOut(t: LoadedRoadmap, row: Issue, today: string, idx: IssueIndex = buildIndex([...t.issues])): RowOut {
  const on = new Set<BuiltinId>(t.roadmap.builtins)
  const out: RowOut = { key: keyOf(t.roadmap, row), id: row.id, title: row.title, values: {} }
  if (on.has('subrows') && row.parentId) {
    const p = idx.byId.get(row.parentId)
    if (p) out.parent = keyOf(t.roadmap, p)
  }
  if (on.has('status')) out.status = row.status
  if (on.has('assignee') && row.assignee) out.assignee = memberName(t, row.assignee)
  if (on.has('start') && row.start) out.start = row.start
  if (on.has('due') && row.due) out.due = row.due
  if (on.has('sprint') && row.sprint) out.sprint = row.sprint
  for (const def of t.roadmap.fields) {
    const v = row.fields[def.id]
    if (v !== undefined && v !== '') out.values[def.name] = shown(t, def, v)
  }
  if (row.deletedAt !== null) out.deleted = true
  else {
    const checks = checksOn(t.roadmap.builtins).filter((id) => issueFailsCheck(id, row, idx, today))
    if (checks.length) out.checks = checks
  }
  return out
}

/** Live rows in tree order. */
export function treeRows(idx: IssueIndex): Issue[] {
  const out: Issue[] = []
  const walk = (parentId: string | null) => {
    for (const child of idx.children(parentId)) { out.push(child); walk(child.id) }
  }
  walk(null)
  return out
}

export type Column = { builtin: ValueBuiltin } | { title: true } | { def: FieldDef }

/** A column by its name or id, as the agent names it. */
export function column(t: LoadedRoadmap, name: string): Column {
  const n = norm(name)
  if (n === 'title' || n === norm(t.roadmap.layout.title)) return { title: true }
  const def = t.roadmap.fields.find((f) => f.id === name) ?? t.roadmap.fields.find((f) => norm(f.name) === n)
  if (def) return { def }
  const b = VALUE_BUILTINS.find((id) => id === n || norm(BUILTINS[id].label) === n)
  if (b) {
    if (!t.roadmap.builtins.includes(b)) throw new ToolError('refused', `${BUILTINS[b].label} is switched off for this table.`, SWITCH_ON)
    return { builtin: b }
  }
  if (isBuiltin(n)) throw new ToolError('refused', `${BUILTINS[n].label} has no value of its own.`)
  throw new ToolError('refused', `“${name}” isn't a column in this table.`, 'get_table lists the columns.')
}

const memberId = (t: LoadedRoadmap, v: unknown) => {
  if (typeof v !== 'string') return v
  const n = norm(v)
  return t.members.find((m) => m.id === v || norm(m.name) === n || norm(m.email) === n)?.id ?? v
}
const statusId = (v: unknown) => {
  if (typeof v !== 'string') return v
  const n = norm(v).replace(/ /g, '_')
  return STATUSES.find((s) => s === n || norm(STATUS_LABEL[s]).replace(/ /g, '_') === n) ?? v
}

/** A value as stored: a choice by its option id, a person by member id; anything else as given, for the table to check. */
function stored(t: LoadedRoadmap, def: FieldDef, v: unknown): unknown {
  if (v === null) return null
  if (def.type === 'choice' && typeof v === 'string') {
    const n = norm(v)
    return def.options?.find((o) => o.id === v)?.id ?? def.options?.find((o) => norm(o.name) === n)?.id ?? v
  }
  if (def.type === 'person') return memberId(t, v)
  if (def.type === 'checkbox' && v === false) return null
  return v
}

/** A row's new values (by column name or id) as the props a write takes. Unknown columns and off built-ins are refused. */
export function propsFrom(t: LoadedRoadmap, values: Record<string, unknown>): IssueProps {
  const props: IssueProps = {}
  const fields: Record<string, FieldValue | null> = {}
  for (const [name, v] of Object.entries(values)) {
    const c = column(t, name)
    if ('title' in c) {
      if (typeof v !== 'string') throw new ToolError('refused', 'The title is text.')
      props.title = v
    } else if ('builtin' in c) {
      const b = c.builtin
      const val = b === 'status' ? statusId(v) : b === 'assignee' ? memberId(t, v) : v
      if (b === 'status') {
        if (typeof val !== 'string' || !(STATUSES as readonly string[]).includes(val)) throw new ToolError('refused', `Status is one of ${STATUSES.map((s) => STATUS_LABEL[s]).join(', ')}.`)
        props.status = val as Status
      } else {
        if (val !== null && typeof val !== 'string') throw new ToolError('refused', `${BUILTINS[b].label} is text or null.`)
        props[b] = val
      }
    } else {
      fields[c.def.id] = stored(t, c.def, v) as FieldValue | null
    }
  }
  if (Object.keys(fields).length) props.fields = fields
  return props
}

/** list_rows' filter: each column with the value (or any of the values) a row must have; null means empty. */
export function filterChips(t: LoadedRoadmap, filter: Record<string, unknown>): Chip[] {
  const list = (v: unknown) => (Array.isArray(v) ? v : [v])
  return Object.entries(filter).map(([name, v]): Chip => {
    if (norm(name) === 'check') {
      const id = String(v)
      if (!(CHECK_IDS as readonly string[]).includes(id)) throw new ToolError('bad_input', `check is one of ${CHECK_IDS.join(', ')}.`)
      return { on: 'check', id: id as CheckId }
    }
    const c = column(t, name)
    if ('title' in c) throw new ToolError('bad_input', 'Filter on a column, not the title.')
    if ('builtin' in c) {
      if (c.builtin === 'status') return { on: 'status', is: true, values: list(v).map(statusId).filter((s): s is Status => (STATUSES as readonly unknown[]).includes(s)) }
      if (c.builtin === 'assignee') return { on: 'assignee', is: true, values: list(v).map((x) => (x === null ? null : String(memberId(t, x)))) }
      throw new ToolError('bad_input', `Filter on ${BUILTINS[c.builtin].label} isn't offered; list the rows and read it.`)
    }
    const def = c.def
    return { on: 'field', field: def.id, is: true, values: list(v).map((x) => (x === null ? null : String(stored(t, def, x)))) }
  })
}

/** get_table's view: what the table is, not its rows. */
export function tableOut(t: LoadedRoadmap, today: string, edit: string) {
  const r = t.roadmap
  const name = (id: string) => r.fields.find((f) => f.id === id)?.name ?? (isBuiltin(id) ? BUILTINS[id].label : id)
  return {
    table: r.id,
    name: r.name,
    builtins: r.builtins,
    title: r.layout.title,
    columns: r.layout.columns.map((c) => name(c.id)),
    fields: r.fields,
    pivots: r.pivots.map((p) => ({ id: p.id, name: p.name })),
    ...(r.sprints ? { sprints: { start: r.sprints.start, weeks: r.sprints.weeks }, currentSprint: currentSprint(r.sprints, today) } : {}),
    rows: t.issues.filter((i) => i.deletedAt === null).length,
    links: { edit },
  }
}
