/* Doc checks — inspector on the right, like Comments. One honest summary (every open check counts), the open checks under the blocks they are about, then what passed and what the writer dismissed. */
import { useMemo, useState, type ReactNode } from 'react'
import { CircleCheck } from 'lucide-react'
import { cn } from '@/app/lib/utils'
import { PanelNote, SidePanel } from '@/app/components/SidePanel'
import { checkKey, type DocCheck } from '@/engine/docs/checks'
import type { Doc } from '@/engine/docs/types'
import { checkText, groupChecks } from './checkRows'
import { CheckList, type RowActions } from './CheckList'

interface Props {
  doc: Doc
  checks: DocCheck[]
  /** Open checks: the number the bar shows too, and in words ("2 checks"). */
  count: number
  countLabel: string
  quiet: ReadonlySet<string>
  canEdit: boolean
  actions: RowActions
  error?: string | null
  onClose: () => void
}

export function DocChecks({ doc, checks, count, countLabel, quiet, canEdit, actions, error, onClose }: Props) {
  // A check Occam just fixed keeps its row (with Undo) until the fix is undone or the panel closes.
  const failed = useMemo(() => {
    const open = checks.filter((c) => !c.ok), keys = new Set(open.map(checkKey))
    const fixed = Object.entries(actions.fixes).flatMap(([k, f]) => (!f.busy && f.undo !== null && f.undone !== true && !keys.has(k) ? [f.check] : []))
    return [...open, ...fixed]
  }, [checks, actions.fixes])
  const open = useMemo(() => groupChecks(doc, failed).map((g) => ({ ...g, rows: g.rows.filter((r) => !quiet.has(r.key)) })).filter((g) => g.rows.length), [doc, failed, quiet])
  const dismissed = useMemo(() => groupChecks(doc, failed).flatMap((g) => g.rows.filter((r) => quiet.has(r.key))), [doc, failed, quiet])
  const passed = useMemo(() => checks.filter((c) => c.ok), [checks])

  return (
    <SidePanel label="Checks" tour="checks-panel" title="Checks" closeLabel="Close checks" onClose={onClose} narrow="sheet-low"
      note={<>
        {count
          ? <p className="text-[13px] font-medium text-ink" data-check-summary>{countLabel}</p>
          : <p className="flex items-center gap-1.5 text-[13px] text-ink-2" data-check-summary><CircleCheck aria-hidden className="size-4 text-ok" strokeWidth={1.75} />Reads well</p>}
        <PanelNote>{count ? 'Pick one to see it in the doc.' : dismissed.length ? `Nothing open; ${dismissed.length} dismissed.` : 'Structure and every figure pass.'}</PanelNote>
      </>}>
      <div className="grid min-h-0 flex-1 content-start gap-5 overflow-y-auto px-4 pb-4">
        {error && <p className="text-[12.5px] text-bad" role="alert">{error}</p>}

        {open.length > 0 && <CheckList groups={open} actions={actions} />}

        {passed.length > 0 && (
          <Fold label={`${passed.length} passed`}>
            <ul className="grid gap-1">{passed.map((c) => <li key={`${c.blockId}-${c.id}`} className="text-[12.5px] text-ink-3">{checkText(c)}</li>)}</ul>
          </Fold>
        )}
        {dismissed.length > 0 && (
          <Fold label={`${dismissed.length} dismissed`}>
            <ul className="grid gap-1.5">{dismissed.map((r) => (
              <li key={r.key} className="flex items-baseline justify-between gap-3 text-[12.5px] text-ink-3">
                <span>{checkText(r.check)}</span>
                {canEdit && <button type="button" className="flex-none cursor-pointer text-[12px] text-ink-2 hover:text-ink" onClick={() => actions.onQuiet(r.key, false)}>Restore</button>}
              </li>
            ))}</ul>
          </Fold>
        )}
      </div>
    </SidePanel>
  )
}

function Fold({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <section className="grid gap-2 border-t border-line pt-3">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        className="flex cursor-pointer items-center gap-2 text-[12.5px] text-ink-2 hover:text-ink">
        <span className={cn('text-ink-3 transition-transform', open && 'rotate-90')} aria-hidden>›</span>{label}
      </button>
      {open && children}
    </section>
  )
}
