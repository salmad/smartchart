/* The alternatives pill (spec 003): ↑ ↓, "k of N", the shown alternative's label and why, the keys, Dismiss and Keep.
   One part for decks (under the stage, in the checks row) and docs. Editors only. */
import { ChevronDown, ChevronUp } from 'lucide-react'
import { Button } from '@/app/components/ui/button'
import { cn } from '@/app/lib/utils'

interface Props {
  /** k and N in "k of N", from 1. */
  at: number; count: number
  label: string; why: string
  /** What the group is: "Alternatives to slide 2". */
  name: string
  /** "↑↓ alternatives · ←→ slides" on a deck. */
  keys?: string
  /** Occam is still finding more: Keep and Dismiss wait. */
  finding?: boolean
  /** A turn runs or the slide is being edited: nothing can change. */
  disabled?: boolean
  onStep: (dir: -1 | 1) => void; onKeep: () => void; onDismiss: () => void
  className?: string
}

export function AlternativesBar({ at, count, label, why, name, keys, finding = false, disabled = false, onStep, onKeep, onDismiss, className }: Props) {
  const still = disabled || finding
  // Nothing to step through yet: only what is happening, no count or buttons that cannot act.
  if (finding && count <= 1) return (
    <div role="group" aria-label={name} data-alternatives
      className={cn('flex h-7 min-w-0 items-center gap-2 rounded-full bg-raise px-3 text-[12px] text-ink-2 shadow-[0_0_0_1px_theme(colors.line-2)]', className)}>
      <i className="spinner" aria-hidden /><b className="font-medium text-ink" role="status">Finding alternatives…</b>
    </div>
  )
  return (
    <div role="group" aria-label={name} data-alternatives
      className={cn('flex h-7 min-w-0 items-center gap-1 rounded-full bg-raise pl-1 pr-0.5 text-[12px] text-ink-2 shadow-[0_0_0_1px_theme(colors.line-2)]', className)}>
      <Button variant="quiet" size="icon-sm" className="size-6 rounded-full" aria-label="Previous alternative" disabled={disabled || at <= 1} onClick={() => onStep(-1)}>
        <ChevronUp aria-hidden className="!size-3.5" strokeWidth={2} />
      </Button>
      <Button variant="quiet" size="icon-sm" className="size-6 rounded-full" aria-label="Next alternative" disabled={disabled || at >= count} onClick={() => onStep(1)}>
        <ChevronDown aria-hidden className="!size-3.5" strokeWidth={2} />
      </Button>
      <span className="flex-none font-mono text-[11px] tabular-nums text-ink-2" aria-live="polite">{at} of {count}</span>
      <i aria-hidden className="mx-1 h-3.5 w-px flex-none bg-line-2" />
      <span className="flex min-w-0 items-baseline gap-2">
        <b className="min-w-0 truncate font-medium text-ink">{finding ? 'Finding alternatives…' : label}</b>
        {!finding && why && <span className="truncate text-ink-2 max-[900px]:hidden" title={why}>{why}</span>}
      </span>
      {keys && <kbd className="ml-2 flex-none font-sans text-[11px] text-ink-3 max-[1300px]:hidden">{keys}</kbd>}
      <span className="ml-auto flex flex-none items-center gap-0.5 pl-2">
        <Button variant="ghost" size="sm" className="h-6 rounded-full px-2.5" disabled={still} onClick={onDismiss}>Dismiss</Button>
        <Button size="sm" className="h-6 rounded-full px-3" disabled={still} onClick={onKeep}>Keep</Button>
      </span>
    </div>
  )
}
