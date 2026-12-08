import { SlidersHorizontal } from 'lucide-react'
import { BUILTINS, isBuiltin } from '@/engine/roadmaps/builtins'
import type { FieldDef, Roadmap } from '@/engine/roadmaps/types'
import { liveGroupBy, viewChoices, type GroupKey, type ViewSettings } from '@/engine/roadmaps/view'
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover'
import { MatrixDisplay } from './MatrixDisplay'
import { MenuMulti, MenuSection, MenuSelect, type MenuOption } from './MenuParts'
import { FieldIcon } from './FieldIcon'
import { ToolButton } from './ToolButton'

type Sort = ViewSettings['sort']

const SORTS: MenuOption<Sort>[] = [
  { value: 'order', label: 'Manual order' },
  { value: 'due', label: 'Due date' },
  { value: 'start', label: 'Start date' },
  { value: 'status', label: 'Status' },
  { value: 'updated', label: 'Last updated' },
]

export type ViewChange = ViewSettings | ((prev: ViewSettings) => ViewSettings)

interface Props {
  table: Roadmap
  view: ViewSettings
  onChange: (v: ViewChange) => void
}

/** A grouping level as a select's value, and back. */
const levelValue = (g: GroupKey | undefined): string => (!g ? 'none' : g.on === 'field' ? `field:${g.field}` : g.on)
const levelOf = (v: string): GroupKey | null =>
  v === 'none' ? null : v === 'status' || v === 'assignee' ? { on: v } : { on: 'field', field: v.slice('field:'.length) }

/** How every view is drawn, in one menu with the same rows in the same order: the grouping (shared by the views),
    the sort, then what only this view has. Each row is one dropdown, so the menu stays short. */
export function DisplayMenu({ table, view, onChange }: Props) {
  const { fields } = table
  const offered = viewChoices(table)
  const sorts: MenuOption<Sort>[] = [
    ...SORTS.filter((s) => offered.sorts.includes(s.value)),
    ...fields.map((f): MenuOption<Sort> => ({ value: `field:${f.id}`, label: f.name, icon: <FieldIcon type={f.type} />, section: 'Fields' })),
  ]
  const matrix = view.layout === 'matrix'
  const levels = liveGroupBy(fields, view.groupBy)
  // The matrix groups by field values only; the list and the Gantt also by status and person.
  const choices = [
    { value: 'none', label: 'Nothing' },
    ...(matrix ? [] : offered.groups.map((g) => ({ value: g, label: BUILTINS[g].label }))),
    ...fields.filter((f) => matrix || f.type !== 'date').map((f) => ({ value: `field:${f.id}`, label: f.name, icon: <FieldIcon type={f.type} />, section: 'Fields' })),
  ]
  const shown = (g: GroupKey | undefined) => (choices.some((c) => c.value === levelValue(g)) ? levelValue(g) : 'none')
  const [outer, inner] = levels
  const setLevel = (at: 0 | 1, value: string) =>
    onChange((v) => {
      const next = liveGroupBy(fields, v.groupBy).slice(0, at)
      const picked = levelOf(value)
      if (picked) next.push(picked)
      // Picking the outer level again keeps the inner one when it still differs.
      const kept = at === 0 && picked ? liveGroupBy(fields, v.groupBy)[1] : undefined
      if (kept && levelValue(kept) !== value) next.push(kept)
      return { ...v, groupBy: next }
    })
  const toggleCol = (id: string) =>
    onChange((v) => ({ ...v, hidden: v.hidden.includes(id) ? v.hidden.filter((c) => c !== id) : [...v.hidden, id] }))
  // The table's columns in its shared order; Sprint only while the table has a sprint rhythm.
  const columnOptions = table.layout.columns
    .filter((c) => c.id !== 'sprint' || table.sprints !== null)
    .flatMap((c): MenuOption[] => {
      if (isBuiltin(c.id)) return [{ value: c.id, label: BUILTINS[c.id].label }]
      const f = fields.find((d) => d.id === c.id)
      return f ? [{ value: f.id, label: f.name, icon: <FieldIcon type={f.type} />, section: 'Fields' }] : []
    })

  return (
    <Popover modal={false}>
      <PopoverTrigger asChild>
        <ToolButton>
          <SlidersHorizontal strokeWidth={1.75} aria-hidden />
          Display
        </ToolButton>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        collisionPadding={12}
        className="w-[18.5rem] p-2 text-[13px]"
        aria-label="Display settings"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <div className="grid gap-2">
          <MenuSection title="Rows">
            <MenuSelect label="Group by" value={shown(outer)} options={choices} onChange={(v) => setLevel(0, v)} />
            {shown(outer) !== 'none' && (
              <MenuSelect label="Then by" value={shown(inner)} options={choices.filter((c) => c.value !== levelValue(outer))} onChange={(v) => setLevel(1, v)} />
            )}
            <MenuSelect label="Sort by" value={sorts.some((s) => s.value === view.sort) ? view.sort : 'order'} options={sorts} onChange={(sort) => onChange((v) => ({ ...v, sort }))} />
          </MenuSection>
          {view.layout === 'table' && (
            <MenuSection title="List">
              <MenuMulti
                label="Columns"
                options={columnOptions.map((o) => ({ ...o, on: !view.hidden.includes(o.value) }))}
                onToggle={toggleCol}
              />
            </MenuSection>
          )}
          {matrix && <MatrixDisplay fields={fields} view={view} onChange={onChange} />}
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** The grouping in words for the bar: "Workstream, Country". */
export function groupByLabel(view: ViewSettings, fields: FieldDef[]): string | null {
  const names = liveGroupBy(fields, view.groupBy)
    .filter((g) => view.layout !== 'matrix' || g.on === 'field')
    .map((g) => (g.on === 'status' ? 'Status' : g.on === 'assignee' ? 'Assignee' : fields.find((d) => d.id === g.field)?.name ?? ''))
    .filter(Boolean)
  return names.length ? names.join(', ') : null
}
