/* Linked figures in the doc editor: their tables read with the person's own access, the source line's words, and
   Recalculate, Unlink and "From a table" run on the draft through the same core as the recalculate tool
   (engine/linked-calc.ts), so Save records each as one version and ⌘Z undoes it. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { settled, withoutFrom, type LinkedBody, type LinkedForm, type LinkedFrom } from '@/engine/linked'
import { linkedBody, recalculated, Refused, type LinkedTable, type LinkPort } from '@/engine/linked-calc'
import type { Block, FigureBody } from '@/engine/docs/types'
import { applyBlocks } from './editor/structure'
import { findFigure } from './editor/figure'
import { place } from './slash'
import type { SourceLine } from '../LinkedSource'
import type { DocEdit } from './useDocEdit'

/** What the doc screen gives the editor: the doc's workspace, its tables, and a table read with the person's access. */
export interface DocTables {
  workspaceId: string
  list(): Promise<{ id: string; name: string }[]>
  get(id: string): Promise<LinkedTable | null>
  workspaceName(id: string): Promise<string | null>
}
export interface Link { table: string; pivot: string; form: LinkedForm }

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
export const atText = (iso: string) => DAY.format(new Date(iso))

export function useLinkedFigures(edit: DocEdit, tables: DocTables | null) {
  const { editor } = edit
  // Each table once per editing session, read again after a Recalculate.
  const [read, setRead] = useState<ReadonlyMap<string, LinkedTable | null>>(() => new Map())
  const pending = useRef(new Set<string>())
  const load = useCallback(async (id: string, again = false): Promise<LinkedTable | null> => {
    if (!tables) return null
    if (!again && read.has(id)) return read.get(id) ?? null
    const t = await tables.get(id).catch(() => null)
    setRead((m) => new Map(m).set(id, t))
    return t
  }, [tables, read])

  const port = useMemo<LinkPort | null>(() => (tables ? { table: (id) => load(id, true), workspaceName: (id) => tables.workspaceName(id), now: () => Date.now() } : null), [tables, load])

  const fromOf = useCallback((key: string): LinkedFrom | null => {
    const f = editor ? findFigure(editor, key) : null
    return f?.block.type === 'figure' ? (f.block.body as LinkedBody).from ?? null : null
  }, [editor])

  // The tables the linked figures on screen name.
  useEffect(() => {
    for (const key of edit.linked.keys()) {
      const id = fromOf(key)?.table
      if (!id || read.has(id) || pending.current.has(id)) continue
      pending.current.add(id)
      void load(id).finally(() => pending.current.delete(id))
    }
  }, [edit.linked, fromOf, load, read])

  const info = useCallback((key: string): SourceLine => {
    const from = fromOf(key)
    if (!from || !read.has(from.table)) return { state: 'loading' }
    const t = read.get(from.table)
    if (!t) return { state: 'missing', msg: 'Source table not found' }
    const p = t.roadmap.pivots.find((x) => x.id === from.pivot)
    if (!p) return { state: 'missing', msg: `Pivot not found in ${t.roadmap.name}` }
    return { state: 'ok', table: t.roadmap.name, pivot: p.name, at: atText(from.at) }
  }, [fromOf, read])

  /** The names a warning uses: the table's and the pivot's, as far as they are known. */
  const names = useCallback((table: string, pivot: string): [string, string] => {
    const t = read.get(table)
    return [t?.roadmap.name ?? 'a table', t?.roadmap.pivots.find((p) => p.id === pivot)?.name ?? 'its pivot']
  }, [read])

  /** Recalculate one figure in the draft; the refusal, if any. */
  const recalc = useCallback(async (key: string): Promise<string | null> => {
    const f = editor ? findFigure(editor, key) : null
    if (!port || !tables || f?.block.type !== 'figure') return null
    const r = await recalculated(port, f.block.body as LinkedBody, tables.workspaceId)
    if (r instanceof Refused) return r.msg
    edit.setFigure(key, r.body as FigureBody, true)
    return null
  }, [editor, port, tables, edit])

  /** Unlink: the figure stays as it is, an ordinary one. */
  const unlink = useCallback((key: string) => {
    const f = editor ? findFigure(editor, key) : null
    if (f?.block.type === 'figure') edit.setFigure(key, withoutFrom(f.block.body) as FigureBody)
  }, [editor, edit])

  /** A figure's report dismissed in the draft, by its block id; false when it isn't in the draft or has none. */
  const dismiss = useCallback((blockId: string): boolean => {
    let hit: { key: string; body: LinkedBody } | null = null
    editor?.state.doc.descendants((n) => {
      const b = n.attrs.block as Block | null
      if (n.type.name === 'figure' && b?.type === 'figure' && b.id === blockId) hit = { key: String(n.attrs.key), body: b.body as LinkedBody }
      return !hit && n.type.name !== 'figure'
    })
    const found = hit as { key: string; body: LinkedBody } | null
    if (!found?.body.from || (!found.body.from.changed && !found.body.from.dropped)) return false
    edit.setFigure(found.key, { ...found.body, from: settled(found.body.from) } as FigureBody)
    return true
  }, [editor, edit])

  /** "From a table": the paragraph the slash was typed in (where the caret was) becomes the linked figure. */
  const insert = useCallback(async (at: { index: number; offset: number }, link: Link): Promise<string | null> => {
    if (!port || !tables || !editor) return null
    const body = await linkedBody(port, link, tables.workspaceId)
    if (body instanceof Refused) return body.msg
    const block: Block = { type: 'figure', kind: link.form, id: '', body: body as FigureBody }
    applyBlocks(editor, edit.originals, (list, i) => place(list, list[i].key, block), at)
    // The new figure's key, found by its block (the editor keeps the block it was given).
    editor.state.doc.descendants((n) => { if (n.attrs.block === block) edit.fromTable(String(n.attrs.key), block.body); return n.type.name !== 'figure' })
    editor.view.focus()
    return null
  }, [port, tables, editor, edit])

  return { info, names, recalc, unlink, dismiss, insert, tables }
}

export type LinkedFigures = ReturnType<typeof useLinkedFigures>
