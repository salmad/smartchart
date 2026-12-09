/* The Checks panel's state for DocScreen: the doc's checks, dismissals, fixes, the picked check and the figure badges
   that open it. */
import { useCallback, useEffect, useMemo, useState, type MutableRefObject } from 'react'
import { sendDocTurn } from '@/app/doc-turn'
import type { ChatMessage } from '@/engine/agent/llm'
import type { Message } from '@/app/store'
import type { Doc } from '@/engine/docs/types'
import type { DocRepo } from '@/app/docs'
import type { RowActions } from './CheckList'
import { checkDoc, checkKey, type DocCheck } from '@/engine/docs/checks'
import { useCheckActions, useQuietChecks } from './useCheckActions'
import { useFigureBadges } from './useFigureBadges'

interface Options {
  docs: DocRepo
  id: string
  doc: Doc | null
  canEdit: boolean
  /** The page the doc is drawn in (read view or editor): badges are found and blocks are shown there. */
  root: HTMLElement | null
  /** What stops Occam taking a fix now. */
  gate: { editing: boolean; live: boolean; busy: boolean }
  /** The doc chat: a fix is a turn there, so the writer sees it. `reload` reads the doc again after a fix or its undo. */
  chat: { history: MutableRefObject<ChatMessage[]>; setMessages: (fn: (m: Message[]) => Message[]) => void; setBusy: (b: boolean) => void; reload: () => void }
  /** Scroll to a block and ring it; null clears the ring. */
  show: (blockId: string | null) => void
  /** Open the Checks panel (from a figure's badge). */
  openPanel: () => void
  /** A linked figure's report (L1, L3) dismissed by clearing it from the doc; null when done, else why not. */
  clearReport?: (blockId: string) => Promise<string | null>
}

/** Checks a dismissal answers in the doc itself: a linked figure's report is cleared, not hidden. */
const REPORTS = new Set(['L1', 'L3'])

/** The one count the bar and the panel both show: open checks (failed, not dismissed). */
export function badgeFor(checks: DocCheck[], quiet: ReadonlySet<string> = new Set()): { count: number; pass: boolean } {
  const count = checks.filter((c) => !c.ok && !quiet.has(checkKey(c))).length
  return { count, pass: count === 0 }
}

/** "1 check", "3 checks"; empty when there is none. */
export const countText = (b: { count: number }): string => (b.count ? `${b.count} check${b.count === 1 ? '' : 's'}` : '')

/** The doc's checks, run again whenever the doc changes, and the count less what was dismissed. */
function useChecksOf(doc: Doc | null, quiet: ReadonlySet<string>) {
  const [checks, setChecks] = useState<DocCheck[]>([])
  useEffect(() => {
    if (!doc) { setChecks([]); return }
    let go = true
    void checkDoc(doc).then((c) => { if (go) setChecks(c) })
    return () => { go = false }
  }, [doc])
  const badge = useMemo(() => badgeFor(checks, quiet), [checks, quiet])
  return { checks, badge }
}

export function useDocChecks({ docs, id, doc, canEdit, root, gate, chat, show, openPanel, clearReport }: Options) {
  const fixBlocked = !canEdit ? 'Only editors can ask Occam to fix a check.' : gate.editing ? 'Save or discard your changes to ask Occam.'
    : !gate.live ? 'Occam’s models are offline right now.' : gate.busy ? 'Occam is answering in the chat; try again when it’s done.' : null
  const { history, setMessages, setBusy, reload } = chat
  const turn = useCallback((text: string, shown: string) => {
    setBusy(true)
    return sendDocTurn(text, { docId: id, mode: 'fix', shown, getHistory: () => history.current, setHistory: (h) => { history.current = h }, setMessages, onDone: reload }).finally(() => setBusy(false))
  }, [id, history, setMessages, setBusy, reload])
  const textNow = useCallback(async () => (await docs.get(id).catch(() => null))?.text ?? null, [docs, id])
  const restore = useCallback(async ({ before, after }: { before: string; after: string }) => {
    const d = await docs.get(id).catch(() => null)
    if (!d) return 'Could not read the doc to undo the fix.'
    if (d.text !== after) return 'The doc changed after the fix; go back from Versions instead.'
    const why = await docs.save({ ...d, text: before }, { label: 'Undid a fix' })
    if (!why) reload()
    return why
  }, [docs, id, reload])
  const { quiet, setQuiet, error } = useQuietChecks(docs, id)
  const state = useChecksOf(doc, quiet)
  const acts = useCheckActions({ docId: id, fixBlocked, turn, textNow, restore })

  const [clearError, setClearError] = useState<string | null>(null)
  const quietOrClear = useCallback((key: string, on: boolean) => {
    const c = on && clearReport ? state.checks.find((x) => checkKey(x) === key) : null
    if (c && clearReport && REPORTS.has(c.id)) { void clearReport(c.blockId).then(setClearError); return }
    setClearError(null)
    void setQuiet(key, on)
  }, [clearReport, state.checks, setQuiet])

  const { select } = acts
  const pickKey = useCallback((key: string | null) => {
    select(key)
    const c = key ? state.checks.find((x) => checkKey(x) === key) : null
    show(c && c.blockId !== 'doc' ? c.blockId : null)
  }, [select, state.checks, show])
  const fromBadge = useCallback((key: string) => { openPanel(); pickKey(key) }, [openPanel, pickKey])
  useFigureBadges(root, quiet, fromBadge)

  const actions: RowActions = {
    selected: acts.selected,
    onSelect: (row) => pickKey(row?.key ?? null),
    onShow: (blockId) => show(blockId),
    canEdit,
    fixBlocked: acts.fixBlocked,
    fixes: acts.fixes,
    onFix: (row, label) => void acts.fix(row.check, label),
    onUndo: (key) => void acts.undo(key),
    onQuiet: (key, on) => { if (on) { select(null); show(null) } quietOrClear(key, on) },
  }
  /** The panel closed: nothing picked, no ring. */
  const reset = useCallback(() => { select(null); show(null) }, [select, show])
  return { state, quiet, error: error ?? clearError, actions, reset }
}
