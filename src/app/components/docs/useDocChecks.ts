/* The Checks panel's state for DocScreen: checks and suggestions, dismissals, fixes, the picked check and the figure
   badges that open it. */
import { useCallback, useState, type MutableRefObject } from 'react'
import { sendDocTurn } from '@/app/doc-turn'
import type { ChatMessage } from '@/engine/agent/llm'
import type { Message } from '@/app/store'
import { proposeDoc } from '@/engine/agent/propose'
import type { DocProposal } from '@/engine/docs/proposals'
import type { Doc } from '@/engine/docs/types'
import type { DocRepo } from '@/app/docs'
import type { RowActions } from './CheckList'
import { checkKey } from '@/engine/docs/checks'
import { useCheckActions, useQuietChecks } from './useCheckActions'
import { useDocProposals } from './useDocProposals'
import { useFigureBadges } from './useFigureBadges'
import { docBlockSuggestionsEnabled } from '@/app/features'
import { useSuggestionMarks } from './suggestionMarks'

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
  onReview: (p: DocProposal) => void
  /** A linked figure's report (L1, L3) dismissed by clearing it from the doc; null when done, else why not. */
  clearReport?: (blockId: string) => Promise<string | null>
}

/** Checks a dismissal answers in the doc itself: a linked figure's report is cleared, not hidden. */
const REPORTS = new Set(['L1', 'L3'])

export function useDocChecks({ docs, id, doc, canEdit, root, gate, chat, show, openPanel, onReview, clearReport }: Options) {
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
  const loadStored = useCallback(() => docs.proposals(id), [docs, id])
  const dismissStored = useCallback((pid: string) => docs.proposal(id, { dismiss: pid }), [docs, id])
  const { quiet, setQuiet, error } = useQuietChecks(docs, id)
  const state = useDocProposals({ docId: id, doc, rev: docs.known(id), canEdit, loadStored, dismissStored, quiet, live: gate.live, proposeDoc })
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
  // The read view's margin marks (the editor draws its own); editors only, as only they can take one.
  useSuggestionMarks(root, state.proposals, onReview, docBlockSuggestionsEnabled() && canEdit && !gate.editing)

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
    onReview,
  }
  /** The panel closed: nothing picked, no ring. */
  const reset = useCallback(() => { select(null); show(null) }, [select, show])
  return { state, quiet, error: error ?? clearError, actions, reset }
}
