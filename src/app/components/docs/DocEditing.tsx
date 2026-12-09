/* Edit mode for a doc: the draft, the editor page and its bar, ⌘S / ⌘Z, and asking before changes are dropped. */
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from 'react'
import type { Doc } from '@/engine/docs/types'
import type { Theme } from '@/engine/types'
import { toProse } from '@/engine/docs/prose'
import { DocEditor } from './DocEditor'
import { EditBar } from './DocBar'
import { AlternativesBar } from '../AlternativesBar'
import { groupAt } from './editor/alternatives'
import { useDocEdit } from './useDocEdit'
import { useLinkedFigures } from './useLinkedFigures'
import type { PageTables } from '../TablePicker'
import { DISCARD_CHANGES, useConfirm } from '../ConfirmDialog'
import { serializeDoc } from '@/engine/docs/serialize'
import { parseDoc } from '@/engine/docs/parse'
import { SourceEditor } from '../SourceEditor'
import { useDocAlternatives } from './useDocAlternatives'

interface Props {
  doc: Doc
  docId: string
  look: { theme: Theme; accent: string | undefined }
  /** Null when saved; otherwise why not, as a sentence. */
  save: (doc: Doc, opts?: { label?: string }) => Promise<string | null>
  onDone: () => void
  /** Someone else saved a newer version, or this save was refused for it. */
  stale: { by: string | null; onReload: () => void; refused: boolean } | null
  comments: { open: boolean; count: number; onToggle: () => void }
  checks?: { open: boolean; count: number; pass: boolean; label?: string; onToggle: () => void }
  /** The doc's workspace and its tables, for linked figures; absent where there are none to read. */
  tables?: PageTables
  /** Occam's models are reachable: Alternatives from a block's handle can run. */
  models?: boolean
  /** Set while editing: dismisses a linked figure's report in the draft, by block id (false when there is none). */
  reports?: MutableRefObject<((blockId: string) => boolean) | null>
  children: (bar: ReactNode, page: ReactNode) => ReactNode
}

export function DocEditing({ doc, docId, look, save, onDone, stale, comments, checks, tables, reports, models = false, children }: Props) {
  // The names a hand edit's warning uses come from the linked figures' tables, read once the editor is up.
  const names = useRef<(table: string, pivot: string) => [string, string]>((t, p) => [t, p])
  const linkNames = useCallback((t: string, p: string) => names.current(t, p), [])
  const edit = useDocEdit({ doc, theme: look.theme, accent: look.accent, save, onDone, linkNames })
  const linked = useLinkedFigures(edit, tables ?? null)
  names.current = linked.names
  useEffect(() => {
    if (!reports) return
    reports.current = linked.dismiss
    return () => { reports.current = null }
  }, [reports, linked.dismiss])
  const [confirm, ask] = useConfirm()
  const discard = useCallback(() => {
    if (!edit.dirty) { edit.discard(); return }
    void ask(DISCARD_CHANGES('this doc')).then((yes) => { if (yes) edit.discard() })
  }, [edit, ask])

  // The doc's file while it is shown in place of the page (null on the page). Lines that don't parse are kept as they
  // are and listed; nothing is refused.
  const [source, setSource] = useState<{ text: string; from: string } | null>(null)
  const sourceNotes = useMemo(() => (source ? parseDoc(source.text).errors : []), [source])
  /** The file's words into the editor (one undo step), when they changed. */
  const applySource = useCallback(() => {
    if (!source || source.text === source.from || !edit.editor) return
    const d = parseDoc(source.text).doc
    edit.editor.commands.setContent(toProse({ title: d.title, subtitle: d.subtitle ?? '', blocks: d.blocks }))
  }, [source, edit.editor])
  const toggleSource = useCallback(() => {
    if (source) { applySource(); setSource(null); return }
    const d = edit.current()
    if (!d) return
    edit.openFigure(null)
    const text = serializeDoc(d)
    setSource({ text, from: text })
  }, [source, applySource, edit])
  const saveNow = useCallback(() => { applySource(); void edit.save() }, [applySource, edit])

  // The words as they would be saved, for the clipboard.
  const copyText = useCallback(async () => {
    try {
      const text = source?.text ?? (() => { const d = edit.current(); return d && serializeDoc(d) })()
      if (!text) return false
      await navigator.clipboard.writeText(text); return true
    } catch { return false }
  }, [edit, source])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229 || edit.saving) return
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.key === 's') { e.preventDefault(); saveNow(); return }
    }
    const leave = (e: BeforeUnloadEvent) => { if (edit.dirty) e.preventDefault() }
    document.addEventListener('keydown', key); window.addEventListener('beforeunload', leave)
    return () => { document.removeEventListener('keydown', key); window.removeEventListener('beforeunload', leave) }
  }, [edit, saveNow])

  // The group of alternatives the cursor is in, or that is selected: its bar floats bottom centre while it is.
  const group = edit.editor && !source ? groupAt(edit.editor) : null
  const alts = useDocAlternatives(edit, models)
  // The bar floats at the foot of the window, centred over the page (not the window: the chat sits beside the page).
  const pageEl = useRef<HTMLDivElement>(null), barEl = useRef<HTMLDivElement>(null), hasGroup = !!group
  useEffect(() => {
    const page = pageEl.current, bar = barEl.current
    if (!hasGroup || !page || !bar) return
    const place = () => { const r = page.getBoundingClientRect(); bar.style.setProperty('--l', `${r.left}px`); bar.style.setProperty('--w', `${r.width}px`) }
    place()
    const ro = new ResizeObserver(place)
    ro.observe(page)
    window.addEventListener('resize', place)
    return () => { ro.disconnect(); window.removeEventListener('resize', place) }
  }, [hasGroup])
  // Focus goes back to the page at once (not a frame later), so ↑ ↓ and ⌘Z that follow reach the editor.
  const run = (f: (e: NonNullable<typeof edit.editor>, id: string) => void) => { if (!edit.editor || !group) return; edit.editor.view.focus(); f(edit.editor, group.id) }

  return (
    <>
      {confirm}
      {children(
        <EditBar edit={edit} onDiscard={discard} onSave={saveNow} checks={checks} comments={comments} stale={stale && { ...stale, onCopy: copyText }}
          source={{ open: !!source, onToggle: toggleSource }} />,
        <>
          {source && (
            <div className="mx-auto flex h-full w-full max-w-[860px] px-8 py-6 max-[900px]:px-4">
              <SourceEditor label="Doc source" value={source.text} onChange={(text) => setSource({ ...source, text })} error={null} notes={sourceNotes} />
            </div>
          )}
          {/* Kept while the file is open: the editor holds the draft and its undo. */}
          <div ref={pageEl} hidden={!!source}><DocEditor edit={edit} theme={look.theme} accent={look.accent} docId={docId} linked={linked} alternatives={alts} /></div>
          {(group || alts.busy) && (
            <div ref={barEl} className="pointer-events-none fixed bottom-6 left-[var(--l,0px)] z-30 flex w-[var(--w,100%)] justify-center px-4" data-print-hide>
              <AlternativesBar className="pointer-events-auto max-w-[min(100%,640px)] shadow-[0_0_0_1px_theme(colors.line-2),0_8px_24px_-12px_rgb(0_0_0/0.25)]"
                at={group ? group.alts.findIndex((m) => m.id === group.shown.id) + 1 : 1} count={group?.alts.length ?? 1} label={group?.shown.label ?? ''} why={group?.shown.why ?? ''}
                name="Alternatives to this block" keys={group?.selected ? '↑↓ alternatives' : undefined} disabled={edit.saving || alts.busy} finding={alts.busy}
                onStep={(dir) => run((e, id) => e.commands.stepAlternative(id, dir))}
                onKeep={() => run((e, id) => e.commands.keepAlternatives(id))}
                onDismiss={() => run((e, id) => { const shown = groupAt(e)?.shown.id; return !!shown && e.commands.dismissAlternative(id, shown) })} />
            </div>
          )}
        </>,
      )}
    </>
  )
}
