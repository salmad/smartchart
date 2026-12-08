/* Edit mode: the editable slide where the stage was, the edit bar where the strip and checks were (spec 4). */
import { useCallback, useMemo, useRef, useState } from 'react'
import { contexts } from '@/engine/slides/render'
import type { Deck, Slide, Style } from '@/engine/types'
import { SLIDE_W, SlideFrame, UNDER_SLIDE } from '@/app/components/Stage'
import type { Measurer } from '../measure'
import type { Item } from '../store'
import { EditBar } from './EditBar'
import { EditTalk } from './EditTalk'
import { EditOverlay } from './EditOverlay'
import { PictureButtons, usePictures } from './EditPictures'
import { ActionBar } from './ActionBar'
import { EditMenu } from './EditMenu'
import { EditSurface, slideRender } from './EditSurface'
import { IconPicker } from './IconPicker'
import { ChartGrid } from './ChartGrid'
import { useSlideEdit } from './useSlideEdit'
import { deckCheck } from './check'
import { useEditKeys } from './useEditKeys'
import { DISCARD_CHANGES, useConfirm } from '@/app/components/ConfirmDialog'
import type { Surface } from './surface'
import { SourceEditor } from '@/app/components/SourceEditor'
import { readSlideSource, slideSource } from './source'
import { LinkedSource } from '@/app/components/LinkedSource'
import { TablePicker, type PageTables } from '@/app/components/TablePicker'
import { useLinkedSlide } from './useLinkedSlide'

const SAVE_KEYS = ['s', 'Enter']

interface Props {
  item: Item; index: number; deck: Deck; deckStyle: Style; measurer: () => Measurer
  /** `notes`: warnings the save adds to the slide's (L2). */
  save: (id: string, draft: Slide, notes?: string[]) => Promise<string | null>
  onDone: () => void
  /** The deck's workspace's tables, for a slide linked to one; null when there are none to read. */
  tables: PageTables | null
}

const L2 = (edited: string | null) => (edited ? [`L2: ${edited}`] : [])

export function EditMode({ item, index, deck, deckStyle: style, measurer, save, onDone, tables }: Props) {
  // A linked slide's draft as it is saved, and L2 on its hand edits (useLinkedSlide); set once the edit exists.
  const finish = useRef((d: Slide): { slide: Slide; edited: string | null } => ({ slide: d, edited: null }))
  const saveDraft = useCallback((d: Slide) => { const f = finish.current(d); return save(item.id, f.slide, L2(f.edited)) }, [save, item.id])
  const check = useMemo(() => {
    const c = deckCheck(deck, index, style, measurer)
    return (d: Slide) => [...c(d), ...L2(finish.current(d).edited).map((msg) => ({ msg }))]
  }, [deck, index, style, measurer])
  const edit = useSlideEdit({ slide: item.slide, check, save: saveDraft, onDone })
  const linked = useLinkedSlide(edit, item.slide, tables)
  finish.current = linked.finish
  const [picking, setPicking] = useState(false)
  const [surface, setSurface] = useState<Surface | null>(null), [grid, setGrid] = useState<number | null>(null)
  // The slide's file while it is shown in place of the slide; null on the slide.
  const [source, setSource] = useState<{ text: string; from: Slide } | null>(null)
  const read = useMemo(() => (source === null ? null : readSlideSource(source.text, style, source.from)), [source, style])
  /** The file's slide into the draft (one undo step), when it reads; false when it doesn't and the file stays open. */
  const applySource = useCallback(() => {
    if (source === null || !read) return true
    if (!read.slide) return false
    if (source.text !== slideSource(source.from)) edit.replace(read.slide, [...edit.samples])
    return true
  }, [source, read, edit])
  const toggleSource = useCallback(() => {
    if (source === null) { edit.commit(); setSource({ text: slideSource(edit.draft), from: edit.draft }); return }
    if (applySource()) setSource(null)
  }, [source, applySource, edit])
  const [confirm, ask] = useConfirm()
  const discard = useCallback(() => {
    if (!edit.dirty) { edit.discard(); return }
    void ask(DISCARD_CHANGES('this slide')).then((yes) => { if (yes) edit.discard() })
  }, [edit, ask])

  // ⌘S / ⌘↵ save; the rest are the edit keys a figure in a doc uses too.
  const saveNow = useCallback(() => { if (applySource()) void edit.save() }, [edit, applySource])
  useEditKeys(edit, style, { grid: grid !== null, discard, save: saveNow, saveKeys: SAVE_KEYS })

  const pictures = usePictures(edit, style)
  const ctx = useMemo(() => contexts({ ...deck, slides: deck.slides.map((s, i) => (i === index ? edit.shown : s)) })[index], [deck, index, edit.shown])
  // Primitives only: a new ctx or deck object with the same values (the agenda's chapters included) must not remount the
  // slide under the cursor.
  const chapters = JSON.stringify(ctx.sections ?? []), { theme, accent } = deck
  const render = useMemo(
    () => slideRender({ page: ctx.page, section: ctx.section, kicker: ctx.kicker, footer: ctx.footer, sections: JSON.parse(chapters) }, { style, theme, accent }),
    [ctx.page, ctx.section, ctx.kicker, ctx.footer, chapters, style, theme, accent],
  )
  return (
    <>
      <div className="grid min-h-0 place-items-center px-8 pb-4 pt-7 max-[900px]:order-1 max-[900px]:px-4">
        {source !== null && read ? (
          <div className={`aspect-video ${SLIDE_W} max-[900px]:w-full`}>
            <SourceEditor label="Slide source" value={source.text} onChange={(text) => setSource({ ...source, text })} error={read.error} notes={read.notes} />
          </div>
        ) : <SlideFrame>
          <EditMenu edit={edit} surface={surface} deckStyle={style} onChart={(which) => setGrid(which)}>
            <EditSurface edit={edit} deckStyle={style} render={render} onSurface={setSurface}>
              <EditOverlay edit={edit} surface={surface} deckStyle={style} onChart={(which) => setGrid(which)} onAddPicture={pictures.add} />
              <PictureButtons surface={surface} pictures={pictures} />
              <ActionBar edit={edit} surface={surface} deckStyle={style} />
              <IconPicker edit={edit} surface={surface} deckStyle={style} />
              {grid !== null && (edit.draft.chart || edit.draft.table || edit.draft.halves) && <ChartGrid edit={edit} deckStyle={style} which={grid} onClose={() => setGrid(null)} />}
            </EditSurface>
          </EditMenu>
        </SlideFrame>}
      </div>
      <section className={`mx-auto min-w-0 max-w-[calc(100%-4rem)] pb-5 max-[900px]:order-2 max-[900px]:max-w-full max-[900px]:px-4 ${SLIDE_W} ${UNDER_SLIDE}`}>
        {linked.source && <LinkedSource source={linked.source} onRecalculate={linked.recalc} onUnlink={linked.unlink} />}
        <EditTalk edit={edit} />
        {confirm}
        <EditBar edit={edit} deckStyle={style} onDiscard={discard} onSave={saveNow} source={{ open: source !== null, onToggle: toggleSource }}
          onFromTable={linked.can && source === null ? () => setPicking(true) : undefined} />
        {linked.tables && <TablePicker open={picking} tables={linked.tables} form={linked.form} confirm="Link" onInsert={linked.link} onClose={() => setPicking(false)} />}
      </section>
    </>
  )
}
