import type { FieldDef, Roadmap } from '@/engine/roadmaps/types'
import type { MatrixRow } from '@/engine/roadmaps/matrix'
import { useCallback } from 'react'
import { liveGroupBy, shownColumns, toggleFolded, type TableRow, type ViewSettings } from '@/engine/roadmaps/view'

export const ROW_H = 36
export const VIRT = 200
const OVERSCAN = 8

type WalkRow = TableRow | MatrixRow

/** The rows whose parents are all open. Under a filter, the view hands in its own folds (see `useFilterFolds`). */
export function visibleRows<T extends WalkRow>(rows: T[]): T[] {
  const out: T[] = []
  const openAt: boolean[] = []
  for (const row of rows) {
    if (row.kind === 'group') {
      out.push(row)
      continue
    }
    const { depth, open, hasChildren } = row
    while (openAt.length > depth) openAt.pop()
    let show = true
    for (let i = 0; i < depth; i++) {
      if (!openAt[i]) {
        show = false
        break
      }
    }
    if (show) {
      out.push(row)
      openAt[depth] = !hasChildren || open
    }
  }
  return out
}

/** The columns shown: the table's, in its shared order, less those this person hid, any the rows are grouped by (every
    row in a group would repeat it), and Sprint while the table has no sprint rhythm. */
export function liveColumns(view: ViewSettings, table: Pick<Roadmap, 'layout' | 'fields' | 'sprints'>): string[] {
  const grouped = new Set(liveGroupBy(table.fields, view.groupBy).map((g) => (g.on === 'field' ? g.field : g.on)))
  return shownColumns(table.layout, view).filter((id) => (id in BUILT_IN || table.fields.some((f) => f.id === id)) && !grouped.has(id) && (id !== 'sprint' || table.sprints !== null))
}

const BUILT_IN: Record<string, { name: string; type: FieldDef['type'] }> = {
  assignee: { name: 'Assignee', type: 'person' },
  start: { name: 'Start', type: 'date' },
  due: { name: 'Due', type: 'date' },
  sprint: { name: 'Sprint', type: 'date' },
}

/** One width per kind of value, so a column never reflows as its cells change. */
const COLUMN_W: Record<FieldDef['type'], string> = {
  person: 'w-[84px] min-w-[84px]',
  date: 'w-[112px] min-w-[112px]',
  choice: 'w-[148px] min-w-[148px] max-w-[148px]',
  number: 'w-[104px] min-w-[104px] max-w-[104px]',
  text: 'w-[176px] min-w-[176px] max-w-[176px]',
  url: 'w-[160px] min-w-[160px] max-w-[160px]',
  email: 'w-[176px] min-w-[176px] max-w-[176px]',
  checkbox: 'w-[72px] min-w-[72px]',
}

/** The width classes of a property column, shared by its header and its cells. */
export function columnWidth(id: string, fields: FieldDef[]): string {
  return COLUMN_W[BUILT_IN[id]?.type ?? fields.find((f) => f.id === id)?.type ?? 'text']
}

/** What the table draws besides its rows: its columns with any widths someone dragged (shared, `layout.columns`),
    the ＋ column for an editor, and Progress, which reads status across sub-rows and so needs both. */
export interface TableShape {
  fields: FieldDef[]
  columns: string[]
  widths: Readonly<Record<string, number>>
  plus: boolean
  progress: boolean
}

export const colSpanOf = (s: Pick<TableShape, 'columns' | 'plus' | 'progress'>) => 1 + s.columns.length + (s.plus ? 1 : 0) + (s.progress ? 1 : 0)

const DRAGGED_W = 'w-[var(--cw)] min-w-[var(--cw)] max-w-[var(--cw)]'

/** A column's width, header and cells alike: its kind's width, or the one dragged, set through `--cw`. */
export function columnProps(id: string, s: Pick<TableShape, 'fields' | 'widths'>): { className: string; ref?: (el: HTMLElement | null) => void } {
  const w = s.widths[id]
  if (w === undefined) return { className: columnWidth(id, s.fields) }
  return { className: DRAGGED_W, ref: (el) => el?.style.setProperty('--cw', `${w}px`) }
}

export const plusColumn = 'w-9 min-w-9'

/** The title column is pinned left; once the table has scrolled sideways a hairline marks its edge. */
export const titleColumn = 'sticky left-0 bg-app-bg group-data-[scrolled]/table:shadow-[1px_0_0_theme(colors.line)]'
export const progressColumn = 'w-[136px] min-w-[136px]'

/** Whether a group row groups by person, so its header shows their initials. */
export function personGroup(key: string): boolean {
  return (key.split('/').pop() ?? '').startsWith('assignee=')
}

type ViewChange = (v: ViewSettings | ((prev: ViewSettings) => ViewSettings)) => void

/** Folds a group (by its path) or, with `all`, every group shown at its level. Shared by the list, the Gantt and
    the matrix: the fold list is one, so a group folded in one view is folded in all. */
export function useGroupToggle(rows: WalkRow[], onView: ViewChange): (key: string, all: boolean) => void {
  return useCallback(
    (key: string, all: boolean) => {
      const depth = key.split('/').length
      const level = rows.flatMap((r) => (r.kind === 'group' && r.key.split('/').length === depth ? [r.key] : []))
      onView((v) => ({ ...v, folded: toggleFolded(v.folded, key, level, all) }))
    },
    [rows, onView],
  )
}

export const headCell = 'sticky top-0 h-9 whitespace-nowrap border-b border-line bg-app-bg text-[12px] font-normal text-ink-3'

export function rowSlice(length: number, scrollTop: number, viewHeight: number, rowH = ROW_H): { start: number; end: number } {
  if (length <= VIRT) return { start: 0, end: length }
  let start = Math.max(0, Math.floor(scrollTop / rowH) - OVERSCAN)
  let end = Math.min(length, Math.ceil((scrollTop + viewHeight) / rowH) + OVERSCAN)
  if (start >= length) {
    start = Math.max(0, length - VIRT)
    end = length
  }
  return { start, end }
}
