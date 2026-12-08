import type { ReactNode } from 'react'
import { ChartColumn, Hash, Table2 } from 'lucide-react'
import type { PivotForm } from '@/engine/roadmaps/pivot'
import type { MemberLite, Pivot, Roadmap } from '@/engine/roadmaps/types'
import { viewChoices } from '@/engine/roadmaps/view'
import { Seg } from '../Seg'
import { FilterChips } from './FilterChips'
import { PivotEditor } from './PivotEditor'
import type { ChipsChange } from './useFilterPut'

const FORMS: [PivotForm, string, typeof Table2][] = [['chart', 'Chart', ChartColumn], ['table', 'Table', Table2], ['number', 'Number', Hash]]

interface Props {
  table: Roadmap
  pivot: Pivot
  members: MemberLite[]
  today: string
  form: PivotForm
  onForm: (form: PivotForm) => void
  /** Absent for a viewer: the pivot's filters show, and nothing changes it. */
  edit?: {
    onChips: ChipsChange
    onSave: (next: Pivot) => void
    onDelete: () => void
    editing: boolean
    onEditing: (open: boolean) => void
  }
}

/** A pivot's row under the bar, the same height as the table's: its filters (saved with the pivot, so everyone sees the
    same figure) on the left; Show as and Edit pivot on the right. */
export function PivotBar({ table, pivot, members, today, form, onForm, edit }: Props) {
  const forms = FORMS.map(([f, label, Icon]): [PivotForm, ReactNode] => [f, (
    <span key={f} className="flex items-center gap-1.5"><Icon aria-hidden className="size-3.5" strokeWidth={1.75} />{label}</span>
  )])
  return (
    <div role="toolbar" aria-label="Pivot toolbar" className="flex h-11 flex-none items-center gap-3 border-b border-hair pl-3 pr-4">
      <FilterChips
        fields={table.fields}
        offered={viewChoices(table).filters}
        members={members}
        today={today}
        chips={pivot.chips}
        onChips={edit?.onChips ?? (() => {})}
        canAdd={Boolean(edit)}
      />
      <div className="flex flex-none items-center gap-2">
        <Seg label="Show as" value={form} onChange={onForm} options={forms} className="flex rounded-[9px] bg-line p-[3px] [&>button]:py-[3px] [&>button]:text-[12px]" />
        {edit && <PivotEditor table={table} pivot={pivot} open={edit.editing} onOpenChange={edit.onEditing} onSave={edit.onSave} onDelete={edit.onDelete} />}
      </div>
    </div>
  )
}
