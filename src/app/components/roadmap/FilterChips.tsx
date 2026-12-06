import { ListFilter } from 'lucide-react'
import { useState } from 'react'
import type { Chip } from '@/engine/roadmaps/view'
import type { FieldDef, MemberLite } from '@/engine/roadmaps/types'
import type { FilterProperty } from './filterAddTypes'
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover'
import { FilterAddMenu } from './FilterAddMenu'
import { FilterChip } from './FilterChip'
import { ToolButton } from './ToolButton'
import { useFilterPut, type ChipsChange } from './useFilterPut'
import { liveChips } from '@/engine/roadmaps/view'

interface Props {
  fields: FieldDef[]
  /** The built-in filters the table offers (its built-ins that are on). */
  offered: FilterProperty['kind'][]
  members: MemberLite[]
  today: string
  chips: Chip[]
  onChips: ChipsChange
  /** Filter is offered only when there is something to filter. */
  canAdd: boolean
}

/** Filter, its chips and Clear all: one row of parts, the same on a table's bar and a pivot's. */
export function FilterChips({ fields, offered, members, today, chips, onChips, canAdd }: Props) {
  const [open, setOpen] = useState(false)
  // A menu reopened mid-close keeps its component; a fresh key starts it at the first step.
  const [menuKey, setMenuKey] = useState(0)
  const put = useFilterPut(chips, onChips)
  const shown = chips.map((chip, i) => ({ live: liveChips(fields, [chip])[0], i })).filter((c): c is { live: Chip; i: number } => Boolean(c.live))

  return (
    <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto [scrollbar-width:none]">
      {canAdd && (
        <Popover open={open} onOpenChange={(next) => { if (next) { setMenuKey((k) => k + 1); put.reset() } setOpen(next) }}>
          <PopoverTrigger asChild>
            <ToolButton className="flex-none">
              <ListFilter strokeWidth={1.75} aria-hidden />
              Filter
            </ToolButton>
          </PopoverTrigger>
          <PopoverContent align="start" sideOffset={8} className="w-[min(16rem,calc(100vw-1.5rem))] overflow-hidden p-0" aria-label="Add a filter">
            <FilterAddMenu
              key={menuKey}
              fields={fields}
              offered={offered}
              members={members}
              today={today}
              onAdd={(chip) => { put.onAdd(chip); setOpen(false) }}
              onPut={put.onPut}
            />
          </PopoverContent>
        </Popover>
      )}
      {shown.map(({ live, i }) => (
        <FilterChip key={`${live.on}-${i}`} chip={live} fields={fields} members={members} onPut={(chip) => put.putAt(i, chip)} />
      ))}
      {shown.length > 1 && (
        <ToolButton className="h-7 flex-none px-2 text-[12px]" onClick={() => onChips(() => [])}>Clear all</ToolButton>
      )}
    </div>
  )
}
