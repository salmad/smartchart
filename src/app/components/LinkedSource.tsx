/* A linked figure's source in edit mode: one quiet line under it, "From Investors · Pipeline by stage · 3 Dec", with
   Recalculate and Unlink. When the table or pivot is gone it says so and Recalculate is off; Unlink still keeps the
   figure. Never drawn outside edit mode. */
import { useState } from 'react'
import type { LinkedFrom } from '@/engine/linked'
import type { LinkedTable } from '@/engine/linked-calc'
import { Button } from './ui/button'

export type SourceLine = { state: 'loading' } | { state: 'ok'; table: string; pivot: string; at: string } | { state: 'missing'; msg: string }

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
export const atText = (iso: string) => DAY.format(new Date(iso))

/** A link's line from its table as read: `undefined` while it is being read, null when it is gone. */
export function sourceLine(from: LinkedFrom, t: LinkedTable | null | undefined): SourceLine {
  if (t === undefined) return { state: 'loading' }
  if (!t) return { state: 'missing', msg: 'Source table not found' }
  const p = t.roadmap.pivots.find((x) => x.id === from.pivot)
  if (!p) return { state: 'missing', msg: `Pivot not found in ${t.roadmap.name}` }
  return { state: 'ok', table: t.roadmap.name, pivot: p.name, at: atText(from.at) }
}

/** The names a warning uses: the table's and the pivot's, as far as they are known. */
export function linkNames(t: LinkedTable | null | undefined, pivot: string): [string, string] {
  return [t?.roadmap.name ?? 'a table', t?.roadmap.pivots.find((p) => p.id === pivot)?.name ?? 'its pivot']
}
interface Props {
  source: SourceLine
  /** Null when done; otherwise why not, as a sentence. */
  onRecalculate: () => Promise<string | null>
  onUnlink: () => void
}

export function LinkedSource({ source, onRecalculate, onUnlink }: Props) {
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null)
  const recalc = async () => {
    setBusy(true); setError(null)
    setError(await onRecalculate())
    setBusy(false)
  }
  return (
    <div role="group" aria-label="Linked to a table" className="mt-2 flex min-h-7 items-center gap-2 font-sans text-[12.5px] text-ink-3">
      <span role={error ? 'alert' : undefined} className="min-w-0 truncate">
        {error ?? (source.state === 'ok' ? `From ${source.table} · ${source.pivot} · ${source.at}` : source.state === 'missing' ? source.msg : '')}
      </span>
      <span className="ml-auto flex flex-none items-center gap-1">
        <Button size="sm" variant="ghost" className="h-7 px-2 text-[12.5px]" disabled={source.state !== 'ok' || busy} onClick={() => void recalc()}>
          Recalculate
        </Button>
        <Button size="sm" variant="ghost" className="h-7 px-2 text-[12.5px]" onClick={onUnlink}>Unlink</Button>
      </span>
    </div>
  )
}
