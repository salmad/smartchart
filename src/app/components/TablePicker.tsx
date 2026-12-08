/* "From a table": pick a table in this page's workspace, one of its pivots, and how it shows (unless the figure's kind
   is fixed, as a slide's is); then confirm. Nothing is put in until then (select, then confirm). The figure is filled by
   the shared core and linked; Recalculate refreshes it. */
import { useEffect, useState, type ReactNode } from 'react'
import { ChartColumn, Hash, Table2 } from 'lucide-react'
import type { LinkedForm } from '@/engine/linked'
import type { LinkedTable } from '@/engine/linked-calc'
import type { Pivot } from '@/engine/roadmaps/types'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select'
import { Seg } from './Seg'

export interface TableSource {
  list(): Promise<{ id: string; name: string }[]>
  get(id: string): Promise<LinkedTable | null>
}
/** What a page's editor links from: its workspace, that workspace's tables, and a table read with the person's access. */
export interface PageTables extends TableSource {
  workspaceId: string
  workspaceName(id: string): Promise<string | null>
}
interface Props {
  open: boolean
  tables: TableSource
  /** The one form the figure can take (a slide keeps its kind); the dialog then doesn't ask. */
  form?: LinkedForm
  /** The confirm button's word: Insert in a doc, Link on a slide, Add for a new slide. */
  confirm?: string
  /** Null when inserted; otherwise why not, as a sentence. */
  onInsert: (link: { table: string; pivot: string; form: LinkedForm }) => Promise<string | null>
  onClose: () => void
}

const FORMS: [LinkedForm, string, typeof Table2][] = [['chart', 'Chart', ChartColumn], ['table', 'Table', Table2], ['number', 'Number', Hash]]
const FIELD = 'h-9 w-full border-line-2 bg-app-bg text-[13px]'
/** A pivot with rows or a split is more than one number. */
const formsOff = (p: Pivot | undefined): LinkedForm[] => (p && !p.rows && !p.split ? [] : ['number'])

export function TablePicker({ open, tables, form: fixed, confirm = 'Insert', onInsert, onClose }: Props) {
  const [list, setList] = useState<{ id: string; name: string }[] | null>(null)
  const [tableId, setTableId] = useState(''), [table, setTable] = useState<LinkedTable | null>(null)
  const [pivotId, setPivotId] = useState(''), [form, setForm] = useState<LinkedForm>('chart')
  const [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setList(null); setTableId(''); setTable(null); setPivotId(''); setForm(fixed ?? 'chart'); setError(null); setBusy(false)
    let go = true
    tables.list().then((l) => { if (go) setList(l) }, () => { if (go) setList([]) })
    return () => { go = false }
  }, [open, tables, fixed])

  useEffect(() => {
    if (!tableId) return
    let go = true
    setTable(null); setPivotId('')
    tables.get(tableId).then((t) => { if (go) setTable(t) }, () => { if (go) setError('That table couldn’t be read. Try again.') })
    return () => { go = false }
  }, [tableId, tables])

  const pivot = table?.roadmap.pivots.find((p) => p.id === pivotId)
  const off = formsOff(pivot)
  const choosePivot = (id: string) => {
    setPivotId(id)
    const p = table?.roadmap.pivots.find((x) => x.id === id)
    // Start from how the pivot shows in its table, when this figure can show it that way.
    if (p && !fixed) setForm(formsOff(p).includes(p.form) ? 'chart' : p.form)
  }
  const insert = async () => {
    if (!pivot || busy) return
    setBusy(true); setError(null)
    const why = await onInsert({ table: tableId, pivot: pivot.id, form })
    setBusy(false)
    if (why) setError(why); else onClose()
  }
  const forms = FORMS.map(([f, label, Icon]): [LinkedForm, ReactNode] => [f, <span key={f} className="flex items-center justify-center gap-1.5"><Icon aria-hidden className="size-3.5" strokeWidth={1.75} />{label}</span>])
  const pivots = table?.roadmap.pivots ?? []

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="max-w-[440px]">
        <DialogTitle>From a table</DialogTitle>
        <DialogDescription>A pivot of a table in this workspace. It keeps its numbers until you recalculate it.</DialogDescription>
        <div className="mt-5 grid gap-4">
          <div className="grid gap-1.5">
            <span className="text-[13px] text-ink-2">Table</span>
            {/* Enabled while the list loads, so the dialog opens on it, not on Cancel. */}
            <Select value={tableId} onValueChange={setTableId} disabled={list?.length === 0}>
              <SelectTrigger aria-label="Table" className={FIELD}><SelectValue placeholder={list && !list.length ? 'No tables in this workspace' : 'Choose a table'} /></SelectTrigger>
              <SelectContent>{(list ?? []).map((t) => <SelectItem key={t.id} value={t.id} className="text-[13px]">{t.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <span className="text-[13px] text-ink-2">Pivot</span>
            <Select value={pivotId} onValueChange={choosePivot} disabled={!pivots.length}>
              <SelectTrigger aria-label="Pivot" className={FIELD}><SelectValue placeholder={table && !pivots.length ? `${table.roadmap.name} has no pivots yet` : 'Choose a pivot'} /></SelectTrigger>
              <SelectContent>{pivots.map((p) => <SelectItem key={p.id} value={p.id} className="text-[13px]">{p.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {!fixed && (
            <div className="grid gap-1.5">
              <span className="text-[13px] text-ink-2">Show as</span>
              <Seg label="Show as" value={form} options={forms} off={off} disabled={!pivot} onChange={setForm} />
            </div>
          )}
        </div>
        {error && <p role="alert" className="mt-3 text-[12.5px] text-ink-2">{error}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void insert()} disabled={!pivot || busy}>{confirm}</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
