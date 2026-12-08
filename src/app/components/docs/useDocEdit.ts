/* The doc being edited: a Tiptap editor holds the draft (the truth), Save turns it into the file. Agents go through
   refusal in ops; a person is never refused: every check is a warning in the bar. One figure at a time is open in
   place and is written back (its Done) before Save. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useEditor, type Editor } from '@tiptap/react'
import { Node as PMNode } from '@tiptap/pm/model'
import { giveIds } from '@/engine/docs/parse'
import { tidy } from '@/engine/docs/tidy'
import { hardSaveRefusal } from '@/engine/docs/ops'
import { validateDoc } from '@/engine/docs/validate'
import { fromProse, literalMarkup, toProse, type ProseNode } from '@/engine/docs/prose'
import { plainOf } from '@/engine/slides/markup'
import type { Block, Doc, FigureBlock, FigureBody } from '@/engine/docs/types'
import type { Theme } from '@/engine/types'
import { docExtensions } from './editor'
import type { ProposalOptions, ProposalView } from './editor/proposal'
import { refreshProposalDecorations } from './editor/proposal'
import { findFigure, setOpenKey, type FigureHost } from './editor/figure'
import { diffValues, editedMessage, type LinkedBody } from '@/engine/linked'

export interface DocEdit {
  editor: Editor | null
  /** The blocks the editor opened with (an unchanged block is written back as it was). */
  originals: readonly Block[]
  dirty: boolean; saving: boolean; error: string | null
  /** Schema, links and title notes: shown, never block a person’s Save. */
  warnings: string[]
  canUndo: boolean; canRedo: boolean
  undo(): void; redo(): void
  /** The doc as Save would write it, or null before the editor exists. */
  current(): Doc | null
  save(): Promise<void>
  discard(): void
  /** The figure open in place, by key. Opening another, or saving, first runs the open one's Done. */
  figure: string | null
  /** Where the open figure's edit surface goes (its element), when it is open. */
  slot: HTMLElement | null
  openFigure(key: string | null): void
  /** The open figure's Done, held while it is open: it writes the figure back. Discard lets go of it (null), then
      closes the figure. */
  holdFigure(done: (() => void) | null): void
  /** Done on a changed figure: its new body, one undo step. `fromTable`: the body is what Recalculate or "From a
      table" wrote, so a later edit of its data is warned against this (L2). */
  setFigure(key: string, body: FigureBody, fromTable?: boolean): void
  /** A linked figure put in another way ("From a table" inserts one): its data as the table gave it, for L2. */
  fromTable(key: string, body: FigureBody): void
  /** For the slash menu: the editor hands it every key first. */
  onKey: { current: (e: KeyboardEvent) => boolean }
  /** Where each linked figure's source line is drawn, by figure key (edit mode only). */
  linked: ReadonlyMap<string, HTMLElement>
}
interface Options {
  doc: Doc
  theme: Theme
  accent: string | undefined
  save: (doc: Doc, opts?: { label?: string }) => Promise<string | null>
  onDone: () => void
  proposalView?: () => ProposalView | null
  /** Bumped when the active proposal or Original/Suggestion mode changes. */
  proposalTick?: number
  /** A linked figure's table and pivot names, for the warning a hand edit of its data gets (L2). */
  linkNames?: (table: string, pivot: string) => [string, string]
}

const MEASURE_MS = 300

/** L2 in the editor: each linked figure whose data differs from what the table last gave it, by Recalculate or
    "From a table" in this session (`wrote`, by figure key), or else from the doc as it was opened. */
export function draftLinkEdits(pm: PMNode, originals: readonly Block[], wrote: ReadonlyMap<string, FigureBody>, linkNames?: Options['linkNames']): string[] {
  const out: string[] = []
  pm.descendants((n) => {
    if (n.type.name !== 'figure') return true
    const b = n.attrs.block as Block | null
    if (b?.type !== 'figure') return false
    const body = b.body as LinkedBody, from = body.from
    if (!from) return false
    const opened = originals.find((o): o is FigureBlock => o.type === 'figure' && !!b.id && o.id === b.id)
    const base = (wrote.get(String(n.attrs.key)) ?? opened?.body) as LinkedBody | undefined
    if (base && diffValues(base, body, from.form).changed.length) out.push(editedMessage(...(linkNames?.(from.table, from.pivot) ?? [from.table, from.pivot])))
    return false
  })
  return out
}

/** Every schema issue on the draft, as warnings (relaxed doc rules), after the linked figures whose data was edited (L2). */
export function docEditWarnings(next: Doc, json: ProseNode, links: readonly string[] = []): string[] {
  const notes: string[] = [...links]
  if (!plainOf(next.title).trim()) notes.push('Title is empty; Save keeps the previous title until you add one.')
  const typed = literalMarkup(json)
  if (typed) notes.push(`“${typed.slice(0, 40)}” looks like formatting in plain text. Save anyway; use the toolbar for bold and links if you meant styling.`)
  notes.push(...validateDoc(next, { strict: false }).warnings)
  const trip = hardSaveRefusal(next)
  if (trip) notes.push(trip)
  return notes
}

/** Title used in the file when the field is empty (so Save never drops the draft). */
export function titleForSave(base: Doc, next: Doc): Doc {
  if (plainOf(next.title).trim()) return next
  const kept = plainOf(base.title).trim()
  return { ...next, title: kept || 'Untitled' }
}

/** The doc to save: the editor's words, empty blocks gone, new headings and figures named. */
export function docOf(base: Doc, json: ProseNode): Doc {
  const h = fromProse(json, base.blocks)
  const subtitle = plainOf(h.subtitle).trim() ? h.subtitle : undefined
  return { ...base, title: h.title, subtitle, blocks: giveIds(tidy(h.blocks)) }
}

export function useDocEdit({ doc, theme, accent, save, onDone, proposalView, proposalTick = 0, linkNames }: Options): DocEdit {
  const [linked, setLinked] = useState<ReadonlyMap<string, HTMLElement>>(() => new Map())
  const names = useRef(linkNames)
  names.current = linkNames
  const [figure, setFigureKey] = useState<string | null>(null), [slot, setSlot] = useState<HTMLElement | null>(null)
  const [saving, setSaving] = useState(false), [error, setError] = useState<string | null>(null), [warnings, setWarnings] = useState<string[]>([]), [tick, setTick] = useState(0)
  const done = useRef<(() => void) | null>(null), initial = useRef<PMNode | null>(null), look = useRef({ theme, accent }), onKey = useRef<(e: KeyboardEvent) => boolean>(() => false)
  look.current = { theme, accent }
  const editorRef = useRef<Editor | null>(null)
  // What the table last gave each linked figure in this session, by figure key (L2 compares with it).
  const wrote = useRef(new Map<string, FigureBody>())

  const host = useMemo<FigureHost>(() => ({
    theme: () => look.current.theme, accent: () => look.current.accent,
    open: (key) => open.current(key),
    slotFor: (key) => { let el = slots.current.get(key); if (!el) { el = document.createElement('div'); slots.current.set(key, el) } return el },
    slot: (key, el) => { setSlot(el); if (!el) slots.current.delete(key) },
    linked: (key, el, on) => setLinked((m) => {
      if (on ? m.get(key) === el : m.get(key) !== el) return m
      const next = new Map(m)
      if (on) next.set(key, el); else next.delete(key)
      return next
    }),
  }), [])
  const open = useRef<(key: string | null) => void>(() => {}), slots = useRef(new Map<string, HTMLElement>())

  const proposalOpts = useMemo<ProposalOptions | undefined>(() => (proposalView ? {
    getDoc: () => { const e = editorRef.current; return e ? docOf(doc, e.getJSON() as ProseNode) : doc },
    view: proposalView,
    theme: () => look.current.theme,
    accent: () => look.current.accent,
  } : undefined), [doc, proposalView])

  const editor = useEditor({
    extensions: docExtensions(host, { originals: () => doc.blocks, slash: (e) => onKey.current(e) }, proposalOpts),
    content: toProse({ title: doc.title, subtitle: doc.subtitle ?? '', blocks: doc.blocks }),
    editorProps: { attributes: { class: 'doc-body', spellcheck: 'true' } },
    shouldRerenderOnTransaction: false,
    onCreate: ({ editor: e }) => { initial.current = e.state.doc },
    onTransaction: () => setTick((t) => t + 1),
  }, [doc, proposalOpts])

  useEffect(() => {
    if (editor && proposalView) refreshProposalDecorations(editor)
  }, [editor, proposalView, proposalTick])

  editorRef.current = editor
  useEffect(() => { wrote.current = new Map() }, [editor])
  // A figure deleted while it was open is no longer open.
  useEffect(() => {
    if (editor && figure && !findFigure(editor, figure)) { done.current = null; slots.current.delete(figure); setFigureKey(null); setSlot(null); setOpenKey(editor, null) }
  }, [editor, figure, tick])
  useEffect(() => { editor?.setEditable(!saving) }, [editor, saving])

  useEffect(() => {
    const t = setTimeout(() => {
      if (!editor) { setWarnings([]); return }
      const json = editor.getJSON() as ProseNode, next = docOf(doc, json)
      setWarnings(docEditWarnings(next, json, draftLinkEdits(editor.state.doc, doc.blocks, wrote.current, names.current)))
    }, MEASURE_MS)
    return () => clearTimeout(t)
  }, [editor, doc, tick])

  const closeFigure = useCallback(() => {
    done.current?.()
    done.current = null; setFigureKey(null); setSlot(null)
    if (editorRef.current) setOpenKey(editorRef.current, null)
  }, [])
  open.current = (key) => {
    if (key === figure) return
    closeFigure()
    if (key && editorRef.current) { setFigureKey(key); setOpenKey(editorRef.current, key) }
  }

  const current = useCallback((): Doc | null => (editor ? docOf(doc, editor.getJSON() as ProseNode) : null), [editor, doc])

  return useMemo<DocEdit>(() => ({
    editor, originals: doc.blocks,
    dirty: !!editor && !!initial.current && !editor.state.doc.eq(initial.current), saving, error, warnings,
    canUndo: !!editor?.can().undo(), canRedo: !!editor?.can().redo(),
    undo: () => { editor?.commands.undo() }, redo: () => { editor?.commands.redo() },
    current, figure, slot, onKey, linked,
    openFigure: (key) => open.current(key),
    holdFigure: (d) => { done.current = d },
    setFigure: (key, body, fromTable) => {
      const f = editor && findFigure(editor, key)
      if (!editor || !f || f.block.type !== 'figure') return
      if (fromTable) wrote.current.set(key, body)
      const n = editor.state.doc.nodeAt(f.pos)
      if (n) editor.view.dispatch(editor.state.tr.setNodeMarkup(f.pos, undefined, { ...n.attrs, block: { ...f.block, body } }))
    },
    fromTable: (key, body) => { wrote.current.set(key, body) },
    save: async () => {
      if (!editor) return
      closeFigure()
      const json = editor.getJSON() as ProseNode, next = titleForSave(doc, docOf(doc, json))
      // Nothing changed: nothing is written, and no version is made.
      if (initial.current && editor.state.doc.eq(initial.current)) { onDone(); return }
      setSaving(true); setError(null)
      const reason = await save(next)
      setSaving(false)
      if (reason) setError(reason); else onDone()
    },
    discard: onDone,
  // eslint-disable-next-line react-hooks/exhaustive-deps -- tick: the editor's state changed; the memo reads it
  }), [editor, doc, tick, saving, error, warnings, figure, slot, current, closeFigure, save, onDone, linked]) as DocEdit
}
