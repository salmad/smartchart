/* The doc in edit mode: the page is the editor itself (Tiptap), drawn with the read view's structure and CSS, with the
   chrome around it: the slash menu, the block handle, the selection bar and the link box. The figure open in place is
   drawn by React into its slot, inside the figure's own node. */
import { useCallback, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { EditorContent } from '@tiptap/react'
import type { Theme } from '@/engine/types'
import { findFigure } from './editor/figure'
import { BlockHandle } from './BlockHandle'
import { FigureEdit } from './FigureEdit'
import { SelectionBar } from './SelectionBar'
import { SlashMenu } from './SlashMenu'
import { useSlash } from './useSlash'
import { useDocPictures } from './useDocPictures'
import { DocContents } from './DocContents'
import { useDocFold } from './useDocFold'
import type { DocEdit } from './useDocEdit'
import type { LinkedFigures } from './useLinkedFigures'
import { LinkedSource } from '../LinkedSource'
import { TablePicker } from '../TablePicker'
import './docs-edit.css'
import type { DocAlternatives } from './useDocAlternatives'

interface Props { edit: DocEdit; theme: Theme; accent: string | undefined; docId: string
  /** Linked figures' source lines and "From a table"; absent where a doc has no tables (a row's text). */
  linked?: LinkedFigures
  /** Alternatives from a block's handle; absent where Occam cannot make them. */
  alternatives?: DocAlternatives }

export function DocEditor({ edit, theme, accent, docId, linked, alternatives }: Props) {
  const frameRef = useRef<HTMLElement | null>(null)
  const { editor } = edit
  const [frame, setFrame] = useState<HTMLElement | null>(null), page = frame?.querySelector<HTMLElement>('.ProseMirror') ?? null
  useDocFold({ root: frame?.querySelector('article.doc') ?? null, docId, editor: edit.editor })
  const slash = useSlash(edit, useCallback(() => frameRef.current, []), !!linked?.tables)
  const pics = useDocPictures(edit, frame)
  const open = editor && edit.figure ? findFigure(editor, edit.figure) : null
  return (
    <div ref={(el) => { frameRef.current = el; setFrame(el) }} className={`relative theme-${theme}`}>
      <article className={`doc theme-${theme} doc-editing`} data-links>
        <DocContents edit={edit} root={frame?.querySelector('article.doc') ?? null} docId={docId} />
        <EditorContent editor={editor} className="contents" />
      </article>
      {editor && page && frame && <BlockHandle edit={edit} page={page} frame={frame} theme={theme} alternatives={alternatives} />}
      {editor && frame && <SelectionBar editor={editor} frame={frame} theme={theme} />}
      {slash.slash && <SlashMenu x={slash.slash.x} y={slash.slash.y} above={slash.slash.above} choices={slash.slash.choices} active={slash.slash.active} onPick={slash.choose} onHover={slash.hover} />}
      {linked && [...edit.linked].map(([key, el]) => createPortal(<LinkedSource key={key} source={linked.info(key)} onRecalculate={() => linked.recalc(key)} onUnlink={() => linked.unlink(key)} />, el, key))}
      {linked?.tables && <TablePicker open={!!slash.asking} tables={linked.tables} onClose={slash.doneAsking}
        onInsert={(link) => (slash.asking ? linked.insert(slash.asking, link) : Promise.resolve(null))} />}
      {edit.slot && open?.block.type === 'figure' && edit.figure && createPortal(<FigureEdit key={edit.figure} doc={edit} at={edit.figure} block={open.block} theme={theme} accent={accent} />, edit.slot)}
      {pics.error && (
        <p role="alert" className="pointer-events-auto absolute bottom-3 left-1/2 flex max-w-[min(90%,28rem)] -translate-x-1/2 items-center gap-3 rounded-lg bg-raise px-3 py-2 text-[12.5px] text-ink-2 shadow-[0_0_0_1px_theme(colors.line-2)]">
          {pics.error}<button type="button" onClick={pics.dismiss} className="text-ink-3 hover:text-ink">Dismiss</button>
        </p>
      )}
    </div>
  )
}
