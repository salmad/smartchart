import { useEffect, useState, type ReactNode } from 'react'
import { Settings2, Trash2 } from 'lucide-react'
import { BUILTINS, isBuiltin } from '@/engine/roadmaps/builtins'
import { pivotColumns } from '@/engine/roadmaps/pivot'
import type { Pivot, PivotAxis, Roadmap } from '@/engine/roadmaps/types'
import { Input } from '../ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover'
import { FieldIcon } from './FieldIcon'
import { MenuSection, MenuSelect, type MenuOption } from './MenuParts'
import { ToolButton } from './ToolButton'

type Bucket = NonNullable<PivotAxis['bucket']>
const BUCKETS: MenuOption<Bucket>[] = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'quarter', label: 'Quarter' },
]
const OPS = [['sum', 'Sum'], ['avg', 'Average'], ['min', 'Min'], ['max', 'Max']] as const
const NONE = 'none'

interface Props {
  table: Roadmap
  pivot: Pivot
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Write the changed pivot; refusals are said by the caller. */
  onSave: (next: Pivot) => void
  onDelete: () => void
}

/** A value as a select's value, and back. */
const valueKey = (v: Pivot['value']) => (v.op === 'count' ? 'count' : `${v.op}:${v.field}`)
const valueOf = (k: string): Pivot['value'] => {
  if (k === 'count') return { op: 'count' }
  const [op, field] = k.split(':') as [Exclude<Pivot['value']['op'], 'count'>, string]
  return { op, field }
}

/** The pivot's settings, from Edit pivot in its bar: its name, what makes the rows and the split, and the value. Each
    change is written at once, so the view behind follows; Show as and the filters stay in the bar. */
export function PivotEditor({ table, pivot, open, onOpenChange, onSave, onDelete }: Props) {
  const [name, setName] = useState(pivot.name)
  useEffect(() => setName(pivot.name), [pivot.name, open])
  const commitName = () => {
    const next = name.trim()
    if (next && next !== pivot.name) onSave({ ...pivot, name: next })
    else setName(pivot.name)
  }

  const columns = pivotColumns(table)
  const icon = (type: string): ReactNode => (isBuiltin(type) ? undefined : <FieldIcon type={type as Parameters<typeof FieldIcon>[0]['type']} />)
  // The built-ins first, then the table's own fields, as Display lists them.
  const columnOptions: MenuOption[] = [
    ...columns.filter((c) => isBuiltin(c.id)).map((c) => ({ value: c.id, label: BUILTINS[c.id as keyof typeof BUILTINS].label })),
    ...columns.filter((c) => !isBuiltin(c.id)).map((c) => ({ value: c.id, label: c.name, icon: icon(c.type), section: 'Fields' })),
  ]
  const isDate = (id: string | undefined) => columns.some((c) => c.id === id && c.date)
  const axisOf = (id: string, was: PivotAxis | null): PivotAxis | null =>
    id === NONE ? null : isDate(id) ? { column: id, bucket: was?.bucket ?? 'month' } : { column: id }

  const setRows = (id: string) => {
    const rows = axisOf(id, pivot.rows)
    // No rows is one total: a number. Rows again bring the chart back.
    if (!rows) onSave({ ...pivot, rows: null, split: null, form: 'number' })
    else onSave({ ...pivot, rows, split: pivot.split?.column === id ? null : pivot.split, form: pivot.form === 'number' ? 'chart' : pivot.form })
  }
  const setSplit = (id: string) => onSave({ ...pivot, split: axisOf(id, pivot.split) })
  const values: MenuOption[] = [
    { value: 'count', label: 'Count' },
    ...table.fields.filter((f) => f.type === 'number').flatMap((f) => OPS.map(([op, label]) => ({ value: `${op}:${f.id}`, label: `${label} of ${f.name}` }))),
  ]
  // A rows or split column that is gone shows as none here; the view says what is missing.
  const shown = (a: PivotAxis | null) => (a && columnOptions.some((o) => o.value === a.column) ? a.column : NONE)
  const valueShown = values.some((o) => o.value === valueKey(pivot.value)) ? valueKey(pivot.value) : 'count'

  return (
    <Popover open={open} onOpenChange={(next) => { if (!next) commitName(); onOpenChange(next) }} modal={false}>
      <PopoverTrigger asChild>
        <ToolButton>
          <Settings2 strokeWidth={1.75} aria-hidden />
          Edit pivot
        </ToolButton>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} collisionPadding={12} className="w-[18.5rem] p-2 text-[13px]" aria-label="Pivot settings">
        <div className="grid gap-2">
          <label className="grid gap-1 px-2 pb-1 pt-0.5 text-[11px] text-ink-3">
            Name
            <Input
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              onBlur={commitName}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitName() } }}
              className="h-8 text-[13px] text-ink"
            />
          </label>
          <MenuSection title="Group">
            <MenuSelect label="Rows" value={shown(pivot.rows)} options={[{ value: NONE, label: 'None' }, ...columnOptions]} onChange={setRows} />
            {pivot.rows && isDate(pivot.rows.column) && (
              <MenuSelect label="By" value={pivot.rows.bucket ?? 'month'} options={BUCKETS} onChange={(bucket) => pivot.rows && onSave({ ...pivot, rows: { ...pivot.rows, bucket } })} />
            )}
            {pivot.rows && (
              <MenuSelect label="Split" value={shown(pivot.split)} options={[{ value: NONE, label: 'None' }, ...columnOptions.filter((o) => o.value !== pivot.rows?.column)]} onChange={setSplit} />
            )}
            {pivot.split && isDate(pivot.split.column) && (
              <MenuSelect label="Split by" value={pivot.split.bucket ?? 'month'} options={BUCKETS} onChange={(bucket) => pivot.split && onSave({ ...pivot, split: { ...pivot.split, bucket } })} />
            )}
          </MenuSection>
          <MenuSection title="Measure">
            <MenuSelect label="Value" value={valueShown} options={values} onChange={(k) => onSave({ ...pivot, value: valueOf(k) })} />
            <p className="px-2 pb-1 pt-0.5 text-[12px] leading-[1.45] text-ink-3">Every row that passes the filters counts once, sub-rows too.</p>
          </MenuSection>
          <div className="border-t border-hair pt-2">
            <ToolButton className="w-full justify-start px-2 text-ink-2" onClick={onDelete}>
              <Trash2 strokeWidth={1.75} aria-hidden />
              Delete pivot
            </ToolButton>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
