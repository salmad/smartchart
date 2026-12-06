/* A linked figure's source in edit mode: one quiet line under it, "From Investors · Pipeline by stage · 3 Dec", with
   Recalculate and Unlink. When the table or pivot is gone it says so and Recalculate is off; Unlink still keeps the
   figure. Never drawn outside edit mode. */
import { useState } from 'react'
import { Button } from './ui/button'

export type SourceLine = { state: 'loading' } | { state: 'ok'; table: string; pivot: string; at: string } | { state: 'missing'; msg: string }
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
