import { useCallback, useEffect, useRef, useState } from 'react'
import { builtinColumns } from '@/engine/roadmaps/builtins'
import { BUILTIN_IDS, type BuiltinId } from '@/engine/roadmaps/types'
import { DEFAULT_MATRIX, DEFAULT_VIEW, pivotIdOf, type GroupKey, type MatrixSettings, type ViewSettings } from '@/engine/roadmaps/view'

const storeKey = (id: string) => `roadmap-view:${id}`

/** A view saved before grouping was shared: one `groupBy` object for the list and Gantt, `matrix.rows` and
    `matrix.folded` for the matrix. The matrix's rows win when it had them; they were the deeper grouping. */
interface SavedView extends Omit<Partial<ViewSettings>, 'groupBy' | 'matrix'> {
  groupBy?: GroupKey[] | GroupKey | null
  /** Before tables: the columns this person showed, in their order. Read once into `hidden`. */
  columns?: string[]
  matrix?: Partial<MatrixSettings> & { rows?: string[]; folded?: string[] }
}

function mergeGroupBy(raw: SavedView): GroupKey[] {
  if (Array.isArray(raw.groupBy)) return raw.groupBy
  const rows = raw.matrix?.rows
  if (rows?.length) return rows.map((field) => ({ on: 'field', field }))
  return raw.groupBy ? [raw.groupBy] : []
}

/** Hidden columns from a saved view; a view from before tables hid every table column missing from its own list. A
    built-in's column is kept while it is off, so it is still hidden when it comes back. */
function mergeHidden(raw: SavedView, tableColumns: readonly string[]): string[] {
  if (Array.isArray(raw.hidden)) return raw.hidden.filter((id) => tableColumns.includes(id) || builtinColumns(BUILTIN_IDS).includes(id as BuiltinId))
  if (raw.columns?.length) return tableColumns.filter((id) => !raw.columns?.includes(id))
  return []
}

export function mergeView(raw: SavedView, tableColumns: readonly string[]): ViewSettings {
  const layout =
    raw.layout === 'gantt' || raw.layout === 'matrix' || raw.layout === 'checks' || raw.layout === 'sprint' || (typeof raw.layout === 'string' && pivotIdOf(raw.layout))
      ? raw.layout
      : DEFAULT_VIEW.layout
  const { rows: _rows, folded: oldFolded, ...matrixRaw } = raw.matrix ?? {}
  const { columns: _columns, ...rest } = raw
  return {
    ...DEFAULT_VIEW,
    ...rest,
    chips: raw.chips ?? DEFAULT_VIEW.chips,
    search: typeof raw.search === 'string' ? raw.search : '',
    hidden: mergeHidden(raw, tableColumns),
    collapsed: raw.collapsed ?? DEFAULT_VIEW.collapsed,
    groupBy: mergeGroupBy(raw),
    folded: raw.folded ?? oldFolded ?? DEFAULT_VIEW.folded,
    sort: raw.sort ?? DEFAULT_VIEW.sort,
    layout,
    scale: raw.scale ?? DEFAULT_VIEW.scale,
    matrix: {
      ...DEFAULT_MATRIX,
      ...matrixRaw,
      cols: matrixRaw.cols ?? DEFAULT_MATRIX.cols,
      pins: matrixRaw.pins ?? DEFAULT_MATRIX.pins,
      expanded: matrixRaw.expanded ?? DEFAULT_MATRIX.expanded,
      foldedCols: matrixRaw.foldedCols ?? DEFAULT_MATRIX.foldedCols,
      show: { ...DEFAULT_MATRIX.show, ...matrixRaw.show },
    },
  }
}

export function encodeView(v: ViewSettings): string {
  const json = JSON.stringify(v)
  const b64 = btoa(unescape(encodeURIComponent(json)))
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** A saved view and whether it was saved before tables (and so should be written back converted, once). */
function decodeView(raw: string | null, tableColumns: readonly string[]): { view: ViewSettings; old: boolean } | null {
  if (!raw) return null
  try {
    let b64 = raw.replace(/-/g, '+').replace(/_/g, '/')
    while (b64.length % 4) b64 += '='
    const json = decodeURIComponent(escape(atob(b64)))
    const saved = JSON.parse(json) as SavedView
    return { view: mergeView(saved, tableColumns), old: !Array.isArray(saved.hidden) }
  } catch {
    return null
  }
}

function readSaved(roadmapId: string, tableColumns: readonly string[]): { view: ViewSettings; old: boolean } {
  const fromUrl = decodeView(new URL(location.href).searchParams.get('v'), tableColumns)
  if (fromUrl) return fromUrl
  try {
    return decodeView(localStorage.getItem(storeKey(roadmapId)), tableColumns) ?? { view: DEFAULT_VIEW, old: false }
  } catch {
    return { view: DEFAULT_VIEW, old: false }
  }
}

const readView = (roadmapId: string, tableColumns: readonly string[]) => readSaved(roadmapId, tableColumns).view

function persist(roadmapId: string, v: ViewSettings) {
  try {
    localStorage.setItem(storeKey(roadmapId), encodeView(v))
  } catch {
    /* storage blocked */
  }
  const url = new URL(location.href)
  url.searchParams.set('v', encodeView(v))
  try {
    history.replaceState(history.state, '', url.href)
  } catch {
    /* Safari refuses a burst of URL writes (typing a search); the view still applies, and the next write catches up. */
  }
  notify()
}

const listeners = new Set<() => void>()
const notify = () => listeners.forEach((fn) => fn())

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', notify)
}

/** Filter, sort, grouping, hidden columns and collapse for one table; URL `?v=` first, then localStorage. `tableColumns`
    is the table's `layout.columns`, or null until the table has loaded: a view saved before tables converts against it once. */
export function useViewSettings(
  roadmapId: string,
  tableColumns: readonly string[] | null,
): [ViewSettings, (v: ViewSettings | ((prev: ViewSettings) => ViewSettings)) => void] {
  const columnsRef = useRef<readonly string[]>(tableColumns ?? [])
  columnsRef.current = tableColumns ?? []
  const loaded = tableColumns !== null
  const [view, setLocal] = useState(() => readView(roadmapId, columnsRef.current))

  useEffect(() => {
    const sync = () => setLocal(readView(roadmapId, columnsRef.current))
    sync()
    listeners.add(sync)
    return () => { listeners.delete(sync) }
  }, [roadmapId])

  useEffect(() => {
    if (!loaded) return
    const saved = readSaved(roadmapId, columnsRef.current)
    // Written back converted, so a column added later shows for this person too.
    if (saved.old) persist(roadmapId, saved.view)
    else setLocal(saved.view)
  }, [roadmapId, loaded])

  const setView = useCallback(
    (next: ViewSettings | ((prev: ViewSettings) => ViewSettings)) => {
      const v = typeof next === 'function' ? next(readView(roadmapId, columnsRef.current)) : next
      persist(roadmapId, v)
      setLocal(v)
    },
    [roadmapId],
  )

  return [view, setView]
}
