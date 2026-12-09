/* What a writer can do with one check: pick it (the doc scrolls to its block and rings it), dismiss it for everyone who
   opens the doc, or ask Occam to fix it. A fix is written straight into the doc, with Undo; where it would rewrite the
   writer's own words, Occam shows it as another way beside them instead (FR-020). */
import { useCallback, useEffect, useState } from 'react'
import { checkKey, type DocCheck } from '@/engine/docs/checks'
import type { DocRepo } from '@/app/docs'

/** Where a fix stands: Occam at work, or what it said. `undo`: the doc's text before and after the fix when it changed
    the doc (null when it changed nothing); `undone` once it was taken back, or why that failed. `check`: the check it
    fixed, so its row (and Undo) stays in the panel once the check passes. */
export type FixState = { busy: true } | { busy: false; check: DocCheck; reply: string | null; undo: { before: string; after: string } | null; undone?: true | string }

interface Options {
  docs: DocRepo
  docId: string
  /** Why Occam cannot take a fix now, as a sentence; null when it can. */
  fixBlocked: string | null
  /** One fix turn of the agent; its reply, or null when it failed. */
  turn: (text: string, shown: string) => Promise<string | null>
  /** The doc's text as saved now; null when it cannot be read. */
  textNow: () => Promise<string | null>
  /** Saves `before` over the doc if it still reads `after`; null when done, else why not. */
  restore: (undo: { before: string; after: string }) => Promise<string | null>
}

/** What the agent is told: the check, its block and that the writer agrees. How to fix it is the agent's call. */
export function fixAsk(c: DocCheck, label: string): { text: string; shown: string } {
  const where = c.blockId === 'doc' ? 'the whole doc' : `block ${c.blockId} (${label})`
  return {
    text: `I agree with this check and want it fixed. Check ${c.id} on ${where}: ${c.msg}. Fix it in the doc.`,
    shown: `Fix: ${c.msg} (${label})`,
  }
}

/** The checks a writer dismissed on this doc, kept with the doc for everyone who opens it. */
export function useQuietChecks(docs: DocRepo, docId: string) {
  const [quiet, setQuietList] = useState<ReadonlySet<string>>(new Set())
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let go = true
    setQuietList(new Set()); setError(null)
    void docs.quiet?.(docId).then((k) => { if (go) setQuietList(new Set(k)) })
    return () => { go = false }
  }, [docs, docId])

  const setQuiet = useCallback(async (key: string, on: boolean) => {
    if (!docs.setQuiet) return
    // Shown at once; put back if the server says no.
    const flip = (add: boolean) => setQuietList((s) => { const n = new Set(s); if (add) n.add(key); else n.delete(key); return n })
    flip(on)
    const r = await docs.setQuiet(docId, { key, on })
    if (typeof r === 'string') { setError(r); flip(!on) } else { setError(null); setQuietList(new Set(r)) }
  }, [docs, docId])
  return { quiet, setQuiet, error }
}

/** The picked check, and the fixes asked for (by checkKey). */
export function useCheckActions({ docId, fixBlocked, turn, textNow, restore }: Omit<Options, 'docs'>) {
  const [selected, setSelected] = useState<string | null>(null)
  const [fixes, setFixes] = useState<Record<string, FixState>>({})
  useEffect(() => { setSelected(null); setFixes({}) }, [docId])

  const fix = useCallback(async (c: DocCheck, label: string) => {
    if (fixBlocked) return
    const key = checkKey(c)
    setFixes((f) => ({ ...f, [key]: { busy: true } }))
    // The text on each side of the fix, not version numbers: saves by one writer fold into one version.
    const before = await textNow()
    const ask = fixAsk(c, label)
    const reply = await turn(ask.text, ask.shown)
    const after = await textNow()
    setFixes((f) => ({ ...f, [key]: { busy: false, check: c, reply, undo: before !== null && after !== null && after !== before ? { before, after } : null } }))
  }, [fixBlocked, turn, textNow])

  /** Takes a fix back: the doc as it was before it, saved over it unless someone changed the doc since. */
  const undo = useCallback(async (key: string) => {
    const s = fixes[key]
    if (!s || s.busy || !s.undo || s.undone === true) return
    const why = await restore(s.undo)
    setFixes((f) => ({ ...f, [key]: { ...s, undone: why ?? true } }))
  }, [fixes, restore])

  return { selected, select: setSelected, fixes, fix, undo, fixBlocked }
}
