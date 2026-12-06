import '@/engine/docs/doc.css'
import { useEffect, useMemo, useRef } from 'react'
import { figureHTML } from '@/engine/docs/figure'
import { fitFigures, loadFaces } from '@/engine/docs/mount'
import type { FigureBlock } from '@/engine/docs/types'
import { pivotBody, pivotResult, type PivotForm } from '@/engine/roadmaps/pivot'
import type { MemberLite, Pivot, RoadmapState } from '@/engine/roadmaps/types'
import type { Theme } from '@/engine/types'

interface Props {
  pivot: Pivot
  /** The table as the views draw it; the pivot is computed from it on every change, so the view is always live. */
  state: RoadmapState
  members: MemberLite[]
  today: string
  /** How this person is looking at it: the pivot's own form, or Number for its total. */
  form: PivotForm
  look: { theme: Theme; accent?: string }
}

/** A pivot as a view: its result drawn as the doc figure it would be (the same components, colours, fitting and chart
    rules), or what it is missing. */
export function PivotView({ pivot, state, members, today, form, look }: Props) {
  const result = useMemo(() => pivotResult(state, pivot, members, today), [state, pivot, members, today])
  const block = useMemo<FigureBlock | null>(
    () => ('broken' in result ? null : { type: 'figure', kind: form, id: `pivot-${pivot.id}`, body: pivotBody(result, form, pivot.name) }),
    [result, form, pivot.id, pivot.name],
  )
  const host = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const root = host.current
    if (!root || !block) return
    root.innerHTML = figureHTML(block, look.theme)
    let go = true
    let sizes: { disconnect(): void } | null = null
    void loadFaces().then(() => {
      if (go) sizes = fitFigures(root, () => block, look.theme, look.accent)
    })
    return () => { go = false; sizes?.disconnect() }
  }, [block, look.theme, look.accent])

  return (
    <section aria-label="Pivot" className="min-h-0 flex-1 overflow-y-auto">
      {'broken' in result ? (
        <p role="status" className="mx-auto mt-24 max-w-sm px-8 text-center text-[13px] leading-[1.5] text-ink-2">{result.broken}</p>
      ) : (
        <div ref={host} className="mx-auto w-full max-w-[880px] px-8 pb-16 pt-10" />
      )}
    </section>
  )
}
