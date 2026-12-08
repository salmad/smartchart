import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { PRESETS, prefixFor, type PresetId } from '@/engine/roadmaps/presets'
import { cn } from '@/app/lib/utils'
import { Button } from '../ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog'
import { Input } from '../ui/input'

interface Props {
  open: boolean
  onCreate: (name: string, prefix: string, preset: PresetId) => Promise<void>
  onClose: () => void
}

/** A new table: its name, and what it starts as (Blank, Roadmap, Investor CRM). Pick, then create. */
export function NewTable({ open, onCreate, onClose }: Props) {
  const [name, setName] = useState(''), [preset, setPreset] = useState<PresetId>('blank')
  const [error, setError] = useState<string | null>(null), [making, setMaking] = useState(false)
  useEffect(() => {
    if (open) { setName(''); setPreset('blank'); setError(null); setMaking(false) }
  }, [open])
  const create = async () => {
    if (making) return
    const n = name.trim()
    if (!n) { setError('Give the table a name.'); return }
    setMaking(true)
    try { await onCreate(n, prefixFor(n), preset); onClose() } catch (e) { setError(e instanceof Error ? e.message : 'That didn’t work. Try again.'); setMaking(false) }
  }
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="max-w-[440px]">
        <DialogTitle>New table</DialogTitle>
        <DialogDescription>Name it and pick what it starts as. Columns can change any time.</DialogDescription>
        <div className="mt-5 grid gap-4">
          <div className="grid gap-1.5">
            <label htmlFor="table-name" className="text-[13px] text-ink-2">Name</label>
            <Input id="table-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Seed round investors" autoFocus
              onKeyDown={(e) => { if (e.key === 'Enter') void create() }} />
          </div>
          <div role="radiogroup" aria-label="Start as" className="grid gap-1.5">
            {PRESETS.map((p) => {
              const on = p.id === preset
              return (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setPreset(p.id)}
                  onKeyDown={(e) => {
                    const i = PRESETS.findIndex((x) => x.id === preset)
                    const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0
                    if (!step) return
                    e.preventDefault()
                    const next = PRESETS[(i + step + PRESETS.length) % PRESETS.length]
                    setPreset(next.id)
                    ;(e.currentTarget.parentElement?.querySelector<HTMLElement>(`[data-preset="${next.id}"]`))?.focus()
                  }}
                  tabIndex={on ? 0 : -1}
                  data-preset={p.id}
                  className={cn(
                    'flex items-center gap-3 rounded-lg border px-3 py-2.5 text-left outline-none transition-colors duration-120 focus-visible:ring-1 focus-visible:ring-ring',
                    on ? 'border-line-2 bg-panel' : 'border-line hover:bg-panel',
                  )}
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-[13px] text-ink">{p.label}</span>
                    <span className="text-[12px] text-ink-3">{p.hint}</span>
                  </span>
                  <Check className={cn('size-4 shrink-0 text-ink transition-opacity duration-120', !on && 'opacity-0')} strokeWidth={2} aria-hidden />
                </button>
              )
            })}
          </div>
        </div>
        {error && <p role="alert" className="mt-3 text-[12.5px] text-ink-2">{error}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void create()} disabled={making}>Create table</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
