/* A slide linked to a table, in edit mode: its table read with the person's own access, the source line's words, and
   "From a table", Recalculate and Unlink run on the draft through the same core as the recalculate tool
   (engine/linked-calc.ts), so Save records each and ⌘Z undoes it. What the table last gave the slide is the base a
   hand edit is measured against (slides/links.ts handEdit): L2 while editing, and on Save. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { withoutFrom, type LinkedBody, type LinkedForm } from '@/engine/linked'
import { recalculated, Refused, type LinkedTable, type LinkPort } from '@/engine/linked-calc'
import { handEdit } from '@/engine/slides/links'
import type { Slide } from '@/engine/types'
import { linkNames, sourceLine, type SourceLine } from '@/app/components/LinkedSource'
import type { PageTables } from '@/app/components/TablePicker'
import type { SlideEdit } from './useSlideEdit'

const FORMS: readonly string[] = ['chart', 'table', 'number']

export function useLinkedSlide(edit: SlideEdit, saved: Slide, tables: PageTables | null) {
  const from = edit.draft.from
  // The table the link names, read once per editing session and again after a Recalculate; undefined while reading.
  const [table, setTable] = useState<{ id: string; t: LinkedTable | null } | null>(null)
  const base = useRef(saved)
  const load = useCallback(async (id: string): Promise<LinkedTable | null> => {
    const t = tables ? await tables.get(id).catch(() => null) : null
    setTable({ id, t })
    return t
  }, [tables])
  useEffect(() => { if (from && table?.id !== from.table) void load(from.table) }, [from, table, load])

  const port = useMemo<LinkPort | null>(() => (tables ? { table: load, workspaceName: (id) => tables.workspaceName(id), now: () => Date.now() } : null), [tables, load])
  const read = from && table?.id === from.table ? table.t : undefined
  const source: SourceLine | null = from ? sourceLine(from, read) : null
  const names = useCallback((_t: string, pivot: string) => linkNames(read, pivot), [read])

  /** The core's body into the draft as one undo step; it becomes the base. */
  const take = useCallback(async (link?: { table: string; pivot: string; form: LinkedForm }): Promise<string | null> => {
    if (!port || !tables) return null
    const r = await recalculated(port, edit.draft as LinkedBody, tables.workspaceId, link)
    if (r instanceof Refused) return r.msg
    const slide = r.body as Slide
    base.current = slide
    edit.replace(slide, [...edit.samples])
    return null
  }, [port, tables, edit])

  return {
    /** "From a table" is offered on a chart, table or number slide not linked yet. */
    can: !!tables && !from && FORMS.includes(edit.draft.template),
    form: edit.draft.template as LinkedForm,
    source,
    tables,
    link: (l: { table: string; pivot: string; form: LinkedForm }) => take(l),
    recalc: () => take(),
    /** Unlink: the slide stays as it is, an ordinary one. */
    unlink: () => edit.replace(withoutFrom(edit.draft) as Slide, [...edit.samples]),
    /** The draft as it is saved, and L2 when its linked data was edited by hand. */
    finish: (draft: Slide) => handEdit(base.current, draft, names),
  }
}

export type LinkedSlide = ReturnType<typeof useLinkedSlide>
