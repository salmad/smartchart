import { useRef, type ReactNode } from 'react'
import { ArrowDownUp, ArrowLeft, ArrowRight, EyeOff, Hash, ListFilter, ListTree, Pencil, Rows3, ToggleLeft, Trash2, Type } from 'lucide-react'
import { BUILTINS, isBuiltin } from '@/engine/roadmaps/builtins'
import type { FieldDef, NumberFormat } from '@/engine/roadmaps/types'
import { viewChoices, type GroupKey, type SortKey, type ViewSettings } from '@/engine/roadmaps/view'
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem,
  DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from '../ui/dropdown-menu'
import { MENU_ICON } from '../menu'
import { FieldTypeItems } from './FieldTypeMenu'
import type { FilterProperty } from './filterAddTypes'

type ViewChange = (v: ViewSettings | ((prev: ViewSettings) => ViewSettings)) => void

/** Number formats offered, by value: plain, three currencies, percent. */
const FORMATS: { value: string; label: string; format: NumberFormat }[] = [
  { value: 'plain', label: 'Number (1,200)', format: { kind: 'plain' } },
  { value: '£', label: 'Pounds (£1.5m)', format: { kind: 'currency', symbol: '£' } },
  { value: '$', label: 'Dollars ($1.5m)', format: { kind: 'currency', symbol: '$' } },
  { value: '€', label: 'Euros (€1.5m)', format: { kind: 'currency', symbol: '€' } },
  { value: 'percent', label: 'Percent (25%)', format: { kind: 'percent' } },
]
const formatValue = (f: NumberFormat | undefined) => (!f || f.kind === 'plain' ? 'plain' : f.kind === 'percent' ? 'percent' : f.symbol ?? 'plain')

/** What a column can be sorted, filtered and grouped by: a field by its type, a built-in only where the views offer it. */
export function columnAbilities(id: string, def: FieldDef | undefined, table: { builtins: Parameters<typeof viewChoices>[0]['builtins'] }) {
  const offered = viewChoices(table)
  const sort: SortKey | null = def ? `field:${def.id}` : id === 'due' || id === 'start' ? (offered.sorts.includes(id) ? id : null) : null
  const group: GroupKey | null = def
    ? def.type === 'choice' || def.type === 'person' || def.type === 'checkbox' ? { on: 'field', field: def.id } : null
    : id === 'assignee' && offered.groups.includes('assignee') ? { on: 'assignee' } : null
  const filter: FilterProperty | null = def
    ? { kind: 'field', def }
    : id === 'assignee' && offered.filters.includes('assignee') ? { kind: 'assignee' } : id === 'due' && offered.filters.includes('dates') ? { kind: 'dates' } : null
  return { sort, group, filter }
}

const sameGroup = (a: GroupKey | undefined, b: GroupKey) =>
  !!a && a.on === b.on && (a.on !== 'field' || (b.on === 'field' && a.field === b.field))

interface Props {
  id: string
  def: FieldDef | undefined
  table: { builtins: Parameters<typeof viewChoices>[0]['builtins'] }
  view: ViewSettings
  onView: ViewChange
  canEdit: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Neighbours it can move past; null at either end. */
  canMove: { left: boolean; right: boolean }
  onMove: (dir: -1 | 1) => void
  onRename: () => void
  onType: (type: FieldDef['type']) => void
  onFormat: (format: NumberFormat) => void
  onOptions: () => void
  onFilter: (property: FilterProperty) => void
  onDelete: () => void
  /** A built-in column is switched off for everyone instead of deleted; its values stay. */
  onSwitchOff: () => void
  children: ReactNode
}

/** A column's menu, opened from its header: what the column is (name, type, format, options), how this person's view
    uses it (sort, filter, group, hide), where it sits, and delete. Settings live here; there is no settings dialog. */
export function ColumnMenu(p: Props) {
  const { id, def, view, onView, canEdit } = p
  const name = def?.name ?? (isBuiltin(id) ? BUILTINS[id].label : id)
  const able = columnAbilities(id, def, p.table)
  const sorted = able.sort !== null && view.sort === able.sort
  const grouped = able.group !== null && sameGroup(view.groupBy[0], able.group)
  const editField = canEdit && def !== undefined
  const viewItems = able.sort || able.filter || able.group
  // A panel (rename, options, filter) opens once the menu has closed, and keeps focus: opened while the menu still
  // held it, or with focus handed back to the header, it would close at once.
  const next = useRef<(() => void) | null>(null)
  const panel = (open: () => void) => () => { next.current = open }

  return (
    <DropdownMenu open={p.open} onOpenChange={p.onOpenChange}>
      <DropdownMenuTrigger asChild>{p.children}</DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={4}
        className="w-56"
        onCloseAutoFocus={(e) => {
          const open = next.current
          if (!open) return
          e.preventDefault()
          next.current = null
          open()
        }}
      >
        {editField && (
          <>
            <DropdownMenuItem onSelect={panel(p.onRename)}><Pencil {...MENU_ICON} aria-hidden />Rename</DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger><Type {...MENU_ICON} aria-hidden />Type</DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-[280px]">
                <FieldTypeItems current={def.type} onPick={(t) => { if (t !== def.type) p.onType(t) }} />
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            {def.type === 'number' && (
              <DropdownMenuSub>
                <DropdownMenuSubTrigger><Hash {...MENU_ICON} aria-hidden />Format</DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-48">
                  <DropdownMenuRadioGroup value={formatValue(def.format)} onValueChange={(v) => { const f = FORMATS.find((x) => x.value === v); if (f) p.onFormat(f.format) }}>
                    {FORMATS.map((f) => <DropdownMenuRadioItem key={f.value} value={f.value}>{f.label}</DropdownMenuRadioItem>)}
                  </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            )}
            {def.type === 'choice' && <DropdownMenuItem onSelect={panel(p.onOptions)}><ListTree {...MENU_ICON} aria-hidden />Edit options</DropdownMenuItem>}
            {viewItems && <DropdownMenuSeparator />}
          </>
        )}
        {able.sort && (
          <DropdownMenuCheckboxItem check="end" checked={sorted} onCheckedChange={(on) => { const s = able.sort; onView((v) => ({ ...v, sort: on && s ? s : 'order' })) }}>
            <ArrowDownUp {...MENU_ICON} aria-hidden />Sort by {name}
          </DropdownMenuCheckboxItem>
        )}
        {able.filter && (
          <DropdownMenuItem onSelect={panel(() => { const f = able.filter; if (f) p.onFilter(f) })}><ListFilter {...MENU_ICON} aria-hidden />Filter…</DropdownMenuItem>
        )}
        {able.group && (
          <DropdownMenuCheckboxItem check="end" checked={grouped} onCheckedChange={(on) => { const g = able.group; onView((v) => ({ ...v, groupBy: on && g ? [g] : [] })) }}>
            <Rows3 {...MENU_ICON} aria-hidden />Group by {name}
          </DropdownMenuCheckboxItem>
        )}
        {viewItems && <DropdownMenuSeparator />}
        {canEdit && p.canMove.left && <DropdownMenuItem onSelect={() => p.onMove(-1)}><ArrowLeft {...MENU_ICON} aria-hidden />Move left</DropdownMenuItem>}
        {canEdit && p.canMove.right && <DropdownMenuItem onSelect={() => p.onMove(1)}><ArrowRight {...MENU_ICON} aria-hidden />Move right</DropdownMenuItem>}
        <DropdownMenuItem onSelect={() => onView((v) => ({ ...v, hidden: [...v.hidden.filter((h) => h !== id), id] }))}>
          <EyeOff {...MENU_ICON} aria-hidden />Hide from my view
        </DropdownMenuItem>
        {editField && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={p.onDelete}><Trash2 {...MENU_ICON} aria-hidden />Delete column…</DropdownMenuItem>
          </>
        )}
        {canEdit && isBuiltin(id) && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={p.onSwitchOff}><ToggleLeft {...MENU_ICON} aria-hidden />Switch off</DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
