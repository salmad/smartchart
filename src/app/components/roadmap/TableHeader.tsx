import { useCallback, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Plus, ToggleLeft, ToggleRight } from 'lucide-react'
import { toast } from 'sonner'
import { BUILTINS, isBuiltin } from '@/engine/roadmaps/builtins'
import { fieldUndoOps } from '@/engine/roadmaps/fields'
import type { RoadmapOp } from '@/engine/roadmaps/ops'
import type { BuiltinId, FieldDef, FieldType, Issue, MemberLite, NumberFormat, Roadmap, TableLayout } from '@/engine/roadmaps/types'
import { BUILTIN_IDS } from '@/engine/roadmaps/types'
import { viewChoices, type ViewSettings } from '@/engine/roadmaps/view'
import { cn } from '@/app/lib/utils'
import { useConfirm } from '../ConfirmDialog'
import { Input } from '../ui/input'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '../ui/dropdown-menu'
import { Popover, PopoverAnchor, PopoverContent } from '../ui/popover'
import { MENU_ICON } from '../menu'
import { ColumnMenu } from './ColumnMenu'
import { FieldIcon } from './FieldIcon'
import { FieldOptions } from './FieldOptions'
import { FieldTypeItems, typeLabel } from './FieldTypeMenu'
import { FilterAddMenu } from './FilterAddMenu'
import type { FilterProperty } from './filterAddTypes'
import { countFieldUse, countOptionUse, newFieldId, newOptionId } from './fieldCounts'
import { columnProps, headCell, plusColumn, progressColumn, titleColumn, type TableShape } from './issueTableView'
import { useFilterPut, type ChipsChange } from './useFilterPut'
import { offerDeleteUndo } from './UndoToast'

type ViewChange = (v: ViewSettings | ((prev: ViewSettings) => ViewSettings)) => void

const MIN_W = 60
const MAX_W = 640
const TITLE = '__title'
const clampW = (w: number) => Math.round(Math.min(MAX_W, Math.max(MIN_W, w)))

/** Where a dragged column would land: a short bar on the target header's near edge. */
const dropMark =
  'before:pointer-events-none before:absolute before:inset-y-1.5 before:w-0.5 before:rounded-full before:bg-ink-3 data-[drop=before]:before:left-0 data-[drop=after]:before:right-0 [&:not([data-drop])]:before:hidden'

interface Props {
  table: Roadmap
  shape: TableShape
  issues: Issue[]
  members: MemberLite[]
  today: string
  view: ViewSettings
  onView: ViewChange
  canEdit: boolean
  act: (op: RoadmapOp) => 'ok' | string
  /** A width while its edge is dragged (undefined: back to the stored one); the table's cells follow it live. */
  onLiveWidth: (id: string, width: number | undefined) => void
}

/** "Number", or "Number 2" when the table already has one. */
function freshName(type: FieldType, fields: FieldDef[]): string {
  const base = typeLabel(type)
  const taken = new Set(fields.map((f) => f.name.trim().toLowerCase()))
  for (let n = 1; ; n++) {
    const name = n === 1 ? base : `${base} ${n}`
    if (!taken.has(name.toLowerCase())) return name
  }
}

/** The table's header: the title column, each column's menu (drag to reorder, drag an edge to resize), ＋ to add a
    column, and Progress. Every change is one write to the table, shared with everyone; hiding is this person's own. */
export function TableHeader({ table, shape, issues, members, today, view, onView, canEdit, act, onLiveWidth }: Props) {
  const { fields, columns } = shape
  const [menu, setMenu] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [panel, setPanel] = useState<{ id: string; kind: 'options' } | { id: string; kind: 'filter'; property: FilterProperty } | null>(null)
  const [drop, setDrop] = useState<{ id: string; side: 'before' | 'after' } | null>(null)
  const [confirm, ask] = useConfirm()
  const onChips = useCallback<ChipsChange>((next) => onView((v) => ({ ...v, chips: next(v.chips) })), [onView])
  const put = useFilterPut(view.chips, onChips)
  const row = useRef<HTMLTableRowElement>(null)
  // The last panel shown, so a closing panel keeps its name and contents through its exit.
  const shownPanel = useRef(panel)
  if (panel) shownPanel.current = panel
  const open = shownPanel.current

  // The toast's Undo runs after later renders: it reads the table from here, not from the render that deleted.
  const latest = useRef({ table })
  latest.current = { table }

  const write = (op: RoadmapOp) => {
    const out = act(op)
    if (out !== 'ok') toast(out)
    return out === 'ok'
  }
  const writeFields = (next: FieldDef[]) => write({ op: 'roadmap', fields: next })
  const writeLayout = (layout: TableLayout) => write({ op: 'roadmap', layout })
  const patchField = (id: string, patch: Partial<FieldDef>) => writeFields(fields.map((f) => (f.id === id ? { ...f, ...patch } : f)))
  const nameOf = (id: string) => fields.find((f) => f.id === id)?.name ?? (isBuiltin(id) ? BUILTINS[id].label : id)

  /** Put `id` beside `target` in the shared order. */
  const place = (id: string, target: string, side: 'before' | 'after') => {
    if (id === target) return
    const all = table.layout.columns.filter((c) => c.id !== id)
    const moving = table.layout.columns.find((c) => c.id === id)
    const at = all.findIndex((c) => c.id === target)
    if (!moving || at < 0) return
    all.splice(side === 'before' ? at : at + 1, 0, moving)
    writeLayout({ ...table.layout, columns: all })
  }

  const setWidth = (id: string, width: number | undefined) =>
    writeLayout({ ...table.layout, columns: table.layout.columns.map((c) => (c.id !== id ? c : width === undefined ? { id: c.id } : { id: c.id, width })) })

  const addColumn = (type: FieldType) => {
    const id = newFieldId()
    const def: FieldDef = type === 'choice' ? { id, name: freshName(type, fields), type, options: [{ id: newOptionId(), name: 'Option 1' }] } : { id, name: freshName(type, fields), type }
    if (writeFields([...fields, def])) {
      // A column someone hid before is theirs to keep hidden; a new one shows, ready to be named.
      onView((v) => (v.hidden.includes(id) ? { ...v, hidden: v.hidden.filter((h) => h !== id) } : v))
      setRenaming(id)
    }
  }

  /** Switch a built-in on or off for everyone; its values stay. Switching one on shows it, as adding a field does. */
  const switchBuiltin = (b: BuiltinId, on: boolean) => {
    const builtins = BUILTIN_IDS.filter((x) => (x === b ? on : table.builtins.includes(x)))
    if (write({ op: 'roadmap', builtins }) && on) onView((v) => (v.hidden.includes(b) ? { ...v, hidden: v.hidden.filter((h) => h !== b) } : v))
  }
  const offBuiltins = BUILTIN_IDS.filter((b) => !table.builtins.includes(b))
  // Status and sub-rows draw in the title column, so they switch off from its menu.
  const titleBuiltins = (['status', 'subrows'] as const).filter((b) => table.builtins.includes(b))

  const changeType = (def: FieldDef, type: FieldType) => {
    const next: FieldDef = { id: def.id, name: def.name, type }
    if (type === 'choice') next.options = def.options?.length ? def.options : [{ id: newOptionId(), name: 'Option 1' }]
    writeFields(fields.map((f) => (f.id === def.id ? next : f)))
  }

  const deleteColumn = async (def: FieldDef) => {
    const n = countFieldUse(issues, def.id)
    const yes = await ask({
      title: `Delete “${def.name}”?`,
      description: n ? `${n} ${n === 1 ? 'row has a value' : 'rows have values'} in this column. ${n === 1 ? 'It' : 'They'} will be cleared; you can undo it straight after.` : 'No row has a value in this column.',
      action: 'Delete',
      cancel: 'Cancel',
    })
    if (!yes) return
    const before = { fields, layout: table.layout, issues }
    if (!writeFields(fields.filter((f) => f.id !== def.id))) return
    // Undo puts the column, its place and every value back, against the table as it is when Undo is pressed.
    offerDeleteUndo(`Deleted “${def.name}”.`, () => {
      const now = latest.current
      for (const op of fieldUndoOps(before, { fields: now.table.fields, layout: now.table.layout }, def.id)) if (!write(op)) return
    })
  }

  const deleteOption = async (def: FieldDef, optionId: string, name: string) => {
    const n = countOptionUse(issues, def.id, optionId)
    const yes = await ask({
      title: `Delete “${name}”?`,
      description: n ? `${n} ${n === 1 ? 'row uses' : 'rows use'} this option. ${n === 1 ? 'Its' : 'Their'} ${def.name} will be cleared.` : 'No row uses this option.',
      action: 'Delete',
      cancel: 'Cancel',
    })
    if (yes) patchField(def.id, { options: def.options?.filter((o) => o.id !== optionId) })
  }

  /** A press on a header: a click opens its menu, a drag past 4px moves the column (editors only). */
  const press = (id: string) => (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    const button = e.currentTarget
    button.setPointerCapture(e.pointerId)
    const x0 = e.clientX
    let moved = false
    let target: { id: string; side: 'before' | 'after' } | null = null
    const onMove = (ev: PointerEvent) => {
      if (!canEdit) return
      if (!moved && Math.abs(ev.clientX - x0) < 4) return
      moved = true
      const heads = [...(row.current?.querySelectorAll<HTMLElement>('th[data-col]') ?? [])]
      const over = heads.find((h) => { const b = h.getBoundingClientRect(); return ev.clientX >= b.left && ev.clientX <= b.right })
      const overId = over?.dataset.col
      if (over && overId && overId !== id) {
        const b = over.getBoundingClientRect()
        target = { id: overId, side: ev.clientX < b.left + b.width / 2 ? 'before' : 'after' }
      } else target = null
      setDrop(target)
    }
    const onUp = () => {
      button.removeEventListener('pointermove', onMove)
      button.removeEventListener('pointerup', onUp)
      button.removeEventListener('pointercancel', onUp)
      setDrop(null)
      if (!moved) setMenu(id)
      else if (target) place(id, target.id, target.side)
    }
    button.addEventListener('pointermove', onMove)
    button.addEventListener('pointerup', onUp)
    button.addEventListener('pointercancel', onUp)
  }

  /** Drag a header's right edge; double-click it to go back to the column's natural width. */
  const resize = (id: string) => (e: ReactPointerEvent<HTMLSpanElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const handle = e.currentTarget
    const head = handle.closest('th')
    if (!head) return
    handle.setPointerCapture(e.pointerId)
    const x0 = e.clientX
    const w0 = head.getBoundingClientRect().width
    let w = w0
    const onMove = (ev: PointerEvent) => {
      w = clampW(w0 + ev.clientX - x0)
      onLiveWidth(id, w)
    }
    const onUp = () => {
      handle.removeEventListener('pointermove', onMove)
      handle.removeEventListener('pointerup', onUp)
      handle.removeEventListener('pointercancel', onUp)
      if (Math.round(w) !== Math.round(w0)) setWidth(id, w)
      onLiveWidth(id, undefined)
    }
    handle.addEventListener('pointermove', onMove)
    handle.addEventListener('pointerup', onUp)
    handle.addEventListener('pointercancel', onUp)
  }

  const renameInput = (id: string, current: string, commit: (name: string) => void) => (
    <Input
      autoFocus
      defaultValue={current}
      aria-label={`Name of ${current}`}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={(e) => {
        const name = e.currentTarget.value.trim()
        setRenaming(null)
        if (name && name !== current) commit(name)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); e.currentTarget.value = current; e.currentTarget.blur() }
      }}
      className="h-7 rounded-md border-line-2 bg-panel px-1.5 text-[12px] text-ink shadow-none md:text-[12px]"
      data-rename={id}
    />
  )

  const headButton = 'flex h-full w-full min-w-0 items-center gap-1.5 rounded-md px-1.5 text-left outline-none transition-colors duration-120 hover:text-ink-2 focus-visible:ring-1 focus-visible:ring-ring data-[state=open]:text-ink-2'

  return (
    <thead>
      <tr ref={row}>
        <th scope="col" className={cn(headCell, titleColumn, 'z-30 w-full min-w-[320px] pl-[30px] pr-3')}>
          {renaming === TITLE ? (
            renameInput(TITLE, table.layout.title, (title) => writeLayout({ ...table.layout, title }))
          ) : canEdit ? (
            <DropdownMenu>
              <DropdownMenuTrigger className={cn(headButton, 'w-auto')}>{table.layout.title}</DropdownMenuTrigger>
              <DropdownMenuContent align="start" sideOffset={4} className="w-44">
                <DropdownMenuItem onSelect={() => setRenaming(TITLE)}>Rename</DropdownMenuItem>
                {titleBuiltins.length > 0 && <DropdownMenuSeparator />}
                {titleBuiltins.map((b) => (
                  <DropdownMenuItem key={b} onSelect={() => switchBuiltin(b, false)}>
                    <ToggleLeft {...MENU_ICON} aria-hidden />Switch off {BUILTINS[b].label.toLowerCase()}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <span className="px-1.5">{table.layout.title}</span>
          )}
        </th>
        {columns.map((c, i) => {
          const def = fields.find((f) => f.id === c)
          const width = columnProps(c, shape)
          const label = nameOf(c)
          return (
            <th
              key={c}
              ref={width.ref}
              scope="col"
              data-col={c}
              data-drop={drop?.id === c ? drop.side : undefined}
              className={cn(headCell, width.className, dropMark, 'z-20 px-1.5')}
            >
              <Popover open={panel?.id === c} onOpenChange={(o) => { if (!o) setPanel(null) }}>
                <PopoverAnchor asChild>
                  <div className="h-full">
                    {renaming === c && def ? (
                      <div className="flex h-full items-center">{renameInput(c, def.name, (name) => patchField(c, { name }))}</div>
                    ) : (
                      <ColumnMenu
                        id={c}
                        def={def}
                        table={table}
                        view={view}
                        onView={onView}
                        canEdit={canEdit}
                        open={menu === c}
                        onOpenChange={(o) => setMenu(o ? c : null)}
                        canMove={{ left: i > 0, right: i < columns.length - 1 }}
                        onMove={(dir) => { const n = columns[i + dir]; if (n) place(c, n, dir < 0 ? 'before' : 'after') }}
                        onRename={() => setRenaming(c)}
                        onType={(t) => def && changeType(def, t)}
                        onFormat={(format: NumberFormat) => patchField(c, { format })}
                        onOptions={() => setPanel({ id: c, kind: 'options' })}
                        onFilter={(property) => { put.reset(); setPanel({ id: c, kind: 'filter', property }) }}
                        onDelete={() => def && deleteColumn(def)}
                        onSwitchOff={() => isBuiltin(c) && switchBuiltin(c, false)}
                      >
                        <button type="button" className={cn(headButton, canEdit && 'cursor-grab active:cursor-grabbing')} onPointerDown={press(c)} title={label}>
                          {def && <FieldIcon type={def.type} />}
                          <span className="truncate">{label}</span>
                        </button>
                      </ColumnMenu>
                    )}
                  </div>
                </PopoverAnchor>
                <PopoverContent align="start" sideOffset={4} className={cn('p-0', open?.kind === 'options' ? 'w-72 p-3' : 'w-[min(16rem,calc(100vw-1.5rem))] overflow-hidden')} aria-label={open?.kind === 'options' ? `${label} options` : `Filter by ${label}`}>
                  {open?.id === c && open.kind === 'options' && def?.type === 'choice' && def.options && (
                    <FieldOptions
                      fieldId={def.id}
                      fieldName={def.name}
                      options={def.options}
                      onPatch={(options) => patchField(def.id, { options })}
                      onDelete={(optionId, name) => deleteOption(def, optionId, name)}
                      onMove={(from, to) => {
                        const opts = [...(def.options ?? [])]
                        const [o] = opts.splice(from, 1)
                        opts.splice(to, 0, o)
                        patchField(def.id, { options: opts })
                      }}
                    />
                  )}
                  {open?.id === c && open.kind === 'filter' && (
                    <FilterAddMenu
                      fields={fields}
                      offered={viewChoices(table).filters}
                      members={members}
                      today={today}
                      start={open.property}
                      onAdd={(chip) => { put.onAdd(chip); setPanel(null) }}
                      onPut={put.onPut}
                    />
                  )}
                </PopoverContent>
              </Popover>
              {canEdit && (
                <span
                  aria-hidden
                  onPointerDown={resize(c)}
                  onDoubleClick={() => setWidth(c, undefined)}
                  className="absolute inset-y-0 -right-[3px] z-10 w-1.5 cursor-col-resize after:absolute after:inset-y-2 after:left-[2px] after:w-0.5 after:rounded-full after:bg-line-2 after:opacity-0 after:transition-opacity after:duration-120 hover:after:opacity-100"
                />
              )}
            </th>
          )
        })}
        {shape.plus && (
          <th scope="col" className={cn(headCell, plusColumn, 'z-20 px-1')}>
            <DropdownMenu>
              <DropdownMenuTrigger aria-label="Add a column" className="grid size-7 place-items-center rounded-md text-ink-3 outline-none transition-colors duration-120 hover:bg-raise hover:text-ink focus-visible:ring-1 focus-visible:ring-ring data-[state=open]:bg-raise data-[state=open]:text-ink">
                <Plus className="size-4" {...MENU_ICON} aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" sideOffset={4} className="w-[280px]">
                <FieldTypeItems onPick={addColumn} />
                {offBuiltins.length > 0 && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel className="px-2 pb-1 pt-1.5 font-mono text-[10.5px] font-medium uppercase tracking-[.1em] text-ink-3">Built-in</DropdownMenuLabel>
                    {offBuiltins.map((b) => (
                      <DropdownMenuItem key={b} className="items-start" aria-label={BUILTINS[b].label} aria-description={BUILTINS[b].hint} onSelect={() => switchBuiltin(b, true)}>
                        <ToggleRight {...MENU_ICON} className="mt-0.5" aria-hidden />
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="text-ink">{BUILTINS[b].label}</span>
                          <span className="text-[12px] leading-[1.4] text-ink-3">{BUILTINS[b].hint}</span>
                        </span>
                      </DropdownMenuItem>
                    ))}
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </th>
        )}
        {shape.progress && <th scope="col" className={cn(headCell, progressColumn, 'z-20 pl-3 pr-4')}>Progress</th>}
      </tr>
      {confirm}
    </thead>
  )
}
