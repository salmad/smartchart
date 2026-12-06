/* The built-in columns a table can switch on and off, and the shared column layout that follows them. */
import type { BuiltinId, FieldDef, Pivot, Roadmap, RoadmapState, TableLayout } from './types.js'
import { BUILTIN_IDS } from './types.js'
import { issueTree } from './tree.js'

/** What each built-in brings (data-model.md "Built-in → what it enables"), said where it is switched on. Status draws in
    the title cell and sub-rows as indent, so only the four with `column` take a place in `layout.columns`. */
export const BUILTINS: Record<BuiltinId, { label: string; column: boolean; hint: string }> = {
  status: { label: 'Status', column: false, hint: 'Backlog to Done, with progress and Checks.' },
  assignee: { label: 'Assignee', column: true, hint: 'Who owns each row.' },
  start: { label: 'Start', column: true, hint: 'When work starts; with Due, the Gantt.' },
  due: { label: 'Due', column: true, hint: 'When it is due; with Start, the Gantt.' },
  sprint: { label: 'Sprint', column: true, hint: 'Sprints, the Sprint view and rollover.' },
  subrows: { label: 'Sub-rows', column: false, hint: 'Rows under rows, with roll-ups.' },
}

export const isBuiltin = (id: string): id is BuiltinId => (BUILTIN_IDS as readonly string[]).includes(id)

/** Built-ins that draw a column, in the order roadmaps have always shown them. */
export const builtinColumns = (on: readonly BuiltinId[]): BuiltinId[] => BUILTIN_IDS.filter((b) => BUILTINS[b].column && on.includes(b))

/** The layout a table gets when none is stored: today's order, no widths, "Title", keys shown. */
export function defaultLayout(builtins: readonly BuiltinId[], fields: readonly FieldDef[]): TableLayout {
  return { columns: [...builtinColumns(builtins), ...fields.map((f) => f.id)].map((id) => ({ id })), title: 'Title', keys: true }
}

export function checkBuiltins(list: unknown): 'ok' | string {
  if (!Array.isArray(list)) return 'Built-ins are a list: status, assignee, start, due, sprint, subrows.'
  const seen = new Set<string>()
  for (const b of list) {
    if (typeof b !== 'string' || !isBuiltin(b)) return `${String(b)} is not a built-in column. Use status, assignee, start, due, sprint or subrows.`
    if (seen.has(b)) return `List ${BUILTINS[b].label} once.`
    seen.add(b)
  }
  return 'ok'
}

const MIN_W = 60
const MAX_W = 640
const MAX_TITLE = 40

/** A layout must list each column that is on exactly once and nothing else. */
export function checkLayout(layout: TableLayout, builtins: readonly BuiltinId[], fields: readonly FieldDef[]): 'ok' | string {
  if (!layout || !Array.isArray(layout.columns)) return 'The layout needs its columns.'
  const title = typeof layout.title === 'string' ? layout.title.trim() : ''
  if (!title || title.length > MAX_TITLE) return `The title column's name is 1 to ${MAX_TITLE} characters.`
  if (typeof layout.keys !== 'boolean') return 'keys is true or false.'
  const nameOf = (id: string) => (isBuiltin(id) ? BUILTINS[id].label : fields.find((f) => f.id === id)?.name ?? id)
  const expected = [...builtinColumns(builtins), ...fields.map((f) => f.id)]
  const seen = new Set<string>()
  for (const c of layout.columns) {
    const id = c?.id
    if (typeof id !== 'string' || !expected.includes(id)) {
      if (typeof id === 'string' && isBuiltin(id)) {
        return BUILTINS[id].column ? `${BUILTINS[id].label} is switched off for this table.` : `${BUILTINS[id].label} has no column of its own.`
      }
      return `${String(id)} isn't a column in this table.`
    }
    if (seen.has(id)) return `List ${nameOf(id)} once.`
    seen.add(id)
    if (c.width !== undefined && (typeof c.width !== 'number' || !Number.isFinite(c.width) || c.width < MIN_W || c.width > MAX_W)) {
      return `Column widths are ${MIN_W} to ${MAX_W}.`
    }
  }
  const missing = expected.find((id) => !seen.has(id))
  if (missing) return `The layout leaves out ${nameOf(missing)}; list every column once.`
  return 'ok'
}

/** Keep `layout.columns` in step with what is on: drop columns that went, append the ones that came, keep the rest. */
export function syncLayout(layout: TableLayout, builtins: readonly BuiltinId[], fields: readonly FieldDef[]): TableLayout {
  const expected = [...builtinColumns(builtins), ...fields.map((f) => f.id)]
  const kept = layout.columns.filter((c) => expected.includes(c.id))
  const added = expected.filter((id) => !kept.some((c) => c.id === id)).map((id) => ({ id }))
  return { ...layout, columns: [...kept, ...added] }
}

/** A table's settings as stored, with the defaults a roadmap saved before tables gets: every built-in on, today's
    layout for its fields, no pivots. The server, the browser's local copy and the test database all read through this. */
export function tableSettings(
  stored: { builtins?: BuiltinId[] | null; layout?: TableLayout | null; pivots?: Pivot[] | null },
  fields: readonly FieldDef[],
): { builtins: BuiltinId[]; layout: TableLayout; pivots: Pivot[] } {
  const builtins = stored.builtins ?? [...BUILTIN_IDS]
  // A stored layout is read in step with the fields, so a column written past it (an import, a seed) still shows.
  const layout = stored.layout ? syncLayout(stored.layout, builtins, fields) : defaultLayout(builtins, fields)
  return { builtins, layout, pivots: stored.pivots ?? [] }
}

/** The table as its views draw it. With sub-rows off every row is an ordinary top-level row, in the order the tree
    would show them; the stored rows keep their parents, so switching sub-rows on puts each child back. */
export function shownState(s: RoadmapState): RoadmapState {
  if (s.roadmap.builtins.includes('subrows')) return s
  const rank = new Map(issueTree(s.issues, { flat: true }).roots.map((i, n) => [i.id, `f${String(n).padStart(6, '0')}`]))
  return { ...s, issues: s.issues.map((i) => ({ ...i, parentId: null, sortKey: rank.get(i.id) ?? i.sortKey })) }
}

/** The refusal for a write to a built-in that is off. */
export const switchedOff = (b: BuiltinId) => `${BUILTINS[b].label} is switched off for this table.`

/** What a view needs that the table lacks: built-ins to switch on, or a choice column to add. Null when it can draw.
    The Gantt draws only from Start and Due (never a date field), so it names both when either is off; the Matrix spreads
    across a field's values, so a table without fields is asked for a choice column. */
export function viewNeeds(
  r: Pick<Roadmap, 'builtins' | 'fields'>,
  layout: 'table' | 'gantt' | 'matrix' | 'sprint' | 'checks',
): { builtins: BuiltinId[]; field?: 'choice' } | null {
  const missing = (...ids: BuiltinId[]) => (ids.every((b) => r.builtins.includes(b)) ? null : { builtins: ids })
  if (layout === 'gantt') return missing('start', 'due')
  if (layout === 'sprint') return missing('sprint')
  if (layout === 'checks') return missing('status')
  if (layout === 'matrix') return r.fields.length ? null : { builtins: [], field: 'choice' }
  return null
}
