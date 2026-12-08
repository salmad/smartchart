import { useCallback } from 'react'
import type { ViewSettings } from '@/engine/roadmaps/view'
import type { MemberLite, Roadmap } from '@/engine/roadmaps/types'
import { viewChoices } from '@/engine/roadmaps/view'
import { DisplayMenu, groupByLabel } from './DisplayMenu'
import { FilterChips } from './FilterChips'
import { GanttControls } from './GanttControls'
import { RoadmapSearch } from './RoadmapSearch'
import type { ChipsChange } from './useFilterPut'

type ViewChange = ViewSettings | ((prev: ViewSettings) => ViewSettings)

interface Props {
  /** The table: its fields, the built-ins that are on, and its shared column layout. */
  table: Roadmap
  members: MemberLite[]
  today: string
  view: ViewSettings
  issueCount: number
  /** How many issues the filters keep, when any are on. */
  matchCount?: number
  onChange: (v: ViewChange) => void
  onToday: () => void
  /** The view can't draw yet (it needs a built-in or a column): its own controls step back. */
  waiting?: boolean
}

/** The one row under the bar, the same height on every view. Left: search, Filter and its chips. Right: the count, the Gantt's
    scale and Today, and Display. */
export function FilterBar({ table, members, today, view, issueCount, matchCount, onChange, onToday, waiting }: Props) {
  const fields = table.fields
  const group = view.layout === 'checks' || view.layout === 'sprint' ? null : groupByLabel(view, fields)
  const onChips = useCallback<ChipsChange>((next) => onChange((v) => ({ ...v, chips: next(v.chips) })), [onChange])

  return (
    <div role="toolbar" aria-label="Table toolbar" className="flex h-11 flex-none items-center gap-3 border-b border-hair pl-3 pr-4">
      {issueCount > 0 && view.layout !== 'checks' && (
        <RoadmapSearch value={view.search ?? ''} onChange={(search) => onChange((v) => ({ ...v, search }))} />
      )}
      <FilterChips
        fields={fields}
        offered={viewChoices(table).filters}
        members={members}
        today={today}
        chips={view.chips}
        onChips={onChips}
        canAdd={issueCount > 0}
      />
      <div className="flex flex-none items-center gap-1">
        {issueCount > 0 && (
          <p className="whitespace-nowrap px-2 text-[12px] tabular-nums text-ink-3">
            {group && <span className="max-[1100px]:hidden">Grouped by <span className="text-ink-2">{group}</span>{' · '}</span>}
            {matchCount !== undefined && matchCount < issueCount ? `${matchCount} of ${issueCount}` : issueCount} {issueCount === 1 ? 'issue' : 'issues'}
          </p>
        )}
        {view.layout === 'gantt' && !waiting && <GanttControls scale={view.scale} onScale={(scale) => onChange((v) => ({ ...v, scale }))} onToday={onToday} />}
        {view.layout !== 'checks' && view.layout !== 'sprint' && !waiting && <DisplayMenu table={table} view={view} onChange={onChange} />}
      </div>
    </div>
  )
}
