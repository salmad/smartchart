import { useEffect, useState, type ReactNode } from 'react'
import type { TourShow } from '@/app/tour'
import { describeDiff, diffTrees, type TreeDiff, type Version } from '@/engine/versions'
import type { VersionsApi } from '@/app/useVersions'
import type { CommentActions } from '@/app/useComments'
import { openComments, quoteOf } from '@/engine/comments'
import { getAt } from '@/engine/slides/edit'
import type { Item } from '@/app/store'
import type { Pill } from '@/engine/agent/suggest'
import type { Deck, Slide, Style } from '@/engine/types'
import { locked, type AltOp, type AppState } from '@/app/state'
import { canHaveAlts, countOf, listOf, positionOf } from '@/engine/alternatives'
import { AlternativesBar } from './AlternativesBar'
import type { Measurer } from '@/app/measure'
import { EditMode } from '@/app/edit/EditMode'
import type { Attached } from '@/app/files'
import { deckName } from '@/app/store'
import { phaseLinesOf } from '@/app/phase'
import { Bar, type BarProps, type DeckView } from './Bar'
import { ChatPanel } from './ChatPanel'
import { Checks } from './Checks'
import { CommentsPanel } from './Comments'
import { ScreenBody } from './AppBar'
import { SourceDialog } from './SourceEditor'
import { deckSource } from '@/app/edit/source'
import { SLIDE_W, Stage, UNDER_SLIDE } from './Stage'
import { Storyline } from './Storyline'
import { Strip } from './Strip'
import { VersionPreview } from './VersionPreview'
import { VersionsPanel } from './VersionsPanel'
import { ReviewDeck } from './ReviewDeck'
import type { Attached as File } from '@/app/files'
import type { PageTables } from './TablePicker'

export interface EditorProps {
  state: AppState; healthKnown: boolean; deck: Deck; chips: Pill[] | null
  bar: Omit<BarProps, 'title' | 'hasSlides' | 'busy' | 'live' | 'view' | 'onView' | 'onVersions' | 'deckStyle' | 'onSource' | 'comments' | 'onEdit' | 'onAlternatives'> & { onAdd: () => void; onAlternatives: () => void }
  onSend: (text: string, files?: Attached[]) => void; onClear: () => void; onSelect: (index: number) => void
  onMove: (id: string, to: number) => void; onTalk: (id: string, talk: string) => void; onRemove: (id: string) => void; onRestore: () => void
  /** Replaces the slide, checks and strip: the starter picker (a new deck, or Add slide). */
  stage?: ReactNode
  /** Your decks, down the left; null while hidden. */
  decks: ReactNode
  edit: { measurer: () => Measurer; save: (id: string, draft: Slide, notes?: string[]) => Promise<string | null> }
  /** The deck's workspace's tables, for slides linked to one; null when there are none to read. */
  tables: PageTables | null
  onEdit: (id: string | null) => void
  /** Null when the decks' store keeps no versions; `saves` counts saves that landed. */
  versions: { api: VersionsApi; saves: number } | null
  onUndo: ((turn: string) => void) | null
  comments: CommentActions
  /** What the tour has the editor show right now. */
  tourShow: TourShow | null
  /** Rebuild in Occam: a new deck, written from a reviewed deck's text. */
  onRebuild: (brief: string, file: File, style: Style) => void
  /** Step, Keep or Dismiss one of a slide's alternatives (spec 003). */
  onAlts: (id: string, op: AltOp) => void
}

type Preview = { v: Version; diff: TreeDiff; current: boolean; items: Item[] | null | 'missing' }

/** The editor screen: the bar, the chat, and the deck in one of three views (one slide, every slide, the storyline),
    with its versions or the open slide's comments as a panel on the right while one is open. */
export function Editor({ state: s, healthKnown, deck, chips, bar, onSend, onClear, onSelect, onMove, onTalk, onRemove, onRestore, stage, decks, edit, tables, onEdit, versions, onUndo, comments, tourShow, onRebuild, onAlts }: EditorProps) {
  const { items, current } = s, cur = items[current] as Item | undefined
  // The open slide's alternatives, when it holds a choice (spec 003): which is shown, and its label.
  const shownAlt = cur?.alts ? listOf(cur)[positionOf(cur) - 1] : null
  const lock = locked(s), editing = s.editing !== null && items[current]?.id === s.editing
  const [view, setView] = useState<DeckView>('slide')
  // The right panel: the deck's versions, or the open slide's comments (one at a time).
  const [side, setSide] = useState<'versions' | 'comments' | null>(null), [source, setSource] = useState(false)
  // Comments: the part of the slide the next note is about, and the part a row points at while the pointer is on it.
  const [target, setTarget] = useState<string | null>(null), [ring, setRing] = useState<string | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null), [reviewing, setReviewing] = useState(false)
  // The right slot: an inspector open takes the agent's place, and closing it brings the agent back. The agent's toggle
  // (and ⌘L) while an inspector is up goes back to the agent, rather than hiding an agent already out of sight.
  const panelShown = (side === 'versions' && !!versions) || (side === 'comments' && !!items[current] && !editing && !preview)
  // A new deck asks at the centre of the page (EmptyDeck); the agent's panel comes in with the first message.
  const asking = s.view === 'landing' && !items.length && !s.messages.length
  const chatShown = bar.chatOpen && !panelShown && !asking
  const toAgent = () => { setSide(null); setPreview(null); setTarget(null); setRing(null); if (!bar.chatOpen) bar.onToggleChat?.() }
  useEffect(() => {
    if (!panelShown) return
    const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'l') { e.preventDefault(); e.stopPropagation(); toAgent() } }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [panelShown, bar.chatOpen]) // eslint-disable-line react-hooks/exhaustive-deps -- toAgent reads the latest bar
  const closeVersions = () => { setSide(null); setPreview(null) }
  // A note's target belongs to one slide.
  useEffect(() => { setTarget(null); setRing(null) }, [items[current]?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const closeComments = () => { setSide(null); setTarget(null); setRing(null) }
  const toggleComments = () => { if (side === 'comments') closeComments(); else { setPreview(null); setSide('comments') } }
  const showVersion = (v: Version, before: Version | null, current: boolean) => {
    const p: Preview = { v, diff: diffTrees(before?.tree ?? null, v.tree), current, items: null }
    setPreview(p)
    versions?.api.items(v).then((items) => setPreview((now) => (now?.v.n === v.n ? { ...now, items: items ?? 'missing' } : now)), () => setPreview((now) => (now?.v.n === v.n ? { ...now, items: 'missing' } : now)))
  }
  // The tour's step shows its part of the editor, and puts it back when the step ends.
  useEffect(() => {
    if (tourShow === 'grid') setView('grid')
    if (tourShow === 'comments') setSide('comments')
    if (tourShow === 'chat') setSide(null)
    return () => { setView('slide'); if (tourShow === 'comments') closeComments() }
  }, [tourShow])
  // The view switch only applies when the stage shows the deck.
  const shown = items.length && !stage && !editing && !preview ? view : null
  const open = (i: number) => { onSelect(i); setView('slide') }
  // Open comments per slide, for the strip's badges.
  const noted = Object.fromEntries(items.map((it) => [it.id, openComments(s.comments, it.id).length]))

  // F presents, E edits, C opens comments, A asks for alternatives; the arrows move through the deck. Typing in a field is left alone.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (stage || preview || s.editing || e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement || (e.target instanceof HTMLElement && e.target.isContentEditable)) return
      if (e.key === 'e' && items[current] && !lock) { e.preventDefault(); onEdit(items[current].id) }
      if (e.key === 'c' && items[current] && !lock && !editing) { e.preventDefault(); toggleComments() }
      if (e.key === 'a' && items[current] && canHaveAlts(items[current].slide) && !lock && !editing && (s.live || !healthKnown)) { e.preventDefault(); bar.onAlternatives() }
      if (e.key === 'f') bar.onPresent()
      if (e.key === 'ArrowRight' && current < items.length - 1) onSelect(current + 1)
      if (e.key === 'ArrowLeft' && current > 0) onSelect(current - 1)
      // ↑ ↓ step through the open slide's alternatives, in the slide view only; ← → stay for slides.
      const it = items[current]
      if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && it?.alts && view === 'slide' && !lock) { e.preventDefault(); onAlts(it.id, { kind: 'step', dir: e.key === 'ArrowUp' ? -1 : 1 }) }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bar, current, items, onSelect, onEdit, stage, preview, s.editing, lock, side, view, onAlts])

  const strip = (layout: 'row' | 'grid') => (
    <Strip key={s.deckId ?? 'new'} items={items} current={current} deck={deck} busy={lock} noted={noted} onSelect={onSelect} onAdd={bar.onAdd} layout={layout}
      onOpen={layout === 'grid' ? open : undefined} onMove={onMove} onRemove={onRemove} removed={s.removed?.item ?? null} onRestore={onRestore}
      onNextAlt={(id) => onAlts(id, { kind: 'step', dir: 1 })} />
  )

  return (
    <>
      <Bar {...bar} chatOpen={chatShown} onToggleChat={asking ? undefined : panelShown ? toAgent : bar.onToggleChat} title={deckName({ name: s.name, items })} hasSlides={items.length > 0} busy={lock} live={s.live || !healthKnown}
        view={shown || null} onView={setView} deckStyle={s.style} onSource={() => setSource(true)}
        comments={items[current] && !editing ? { open: side === 'comments', count: openComments(s.comments, items[current].id).length, onToggle: toggleComments } : null}
        onEdit={items[current] && !editing && !stage ? () => onEdit(items[current].id) : null}
        onAlternatives={cur && canHaveAlts(cur.slide) && !editing && !stage && !preview ? bar.onAlternatives : null}
        onVersions={versions && (() => { if (side === 'versions') closeVersions(); else setSide('versions') })} onReview={() => setReviewing(true)} />
      <SourceDialog title="Deck source" text={source ? deckSource(s.style, items) : ''} open={source} onOpenChange={setSource} />
      <ScreenBody>
        {decks}
        {preview
          ? <main className="grid min-h-0 min-w-0 flex-1 grid-cols-[minmax(0,1fr)] max-[900px]:contents">
              <VersionPreview version={preview.v} items={preview.items} diff={preview.diff} current={preview.current} busy={lock} onBack={() => setPreview(null)}
                onRestore={() => { if (Array.isArray(preview.items)) { versions?.api.restore(preview.v, preview.items); setPreview(null) } }} />
            </main>
          : stage
          ? <main className="grid min-h-0 min-w-0 flex-1 max-[900px]:contents">{stage}</main>
          : editing
          ? <main className="flex min-h-0 min-w-0 flex-1 flex-col justify-center max-[900px]:contents">
              <EditMode key={items[current].id} item={items[current]} index={current} deck={deck} deckStyle={s.style} measurer={edit.measurer} save={edit.save} tables={tables} onDone={() => onEdit(null)} />
            </main>
          : shown === 'grid'
          ? <main key="grid" data-tour="grid" className="min-h-0 min-w-0 flex-1 animate-in fade-in-0 overflow-y-auto px-8 py-8 duration-200 max-[900px]:contents">{strip('grid')}</main>
          : shown === 'story'
          ? <main key="story" className="grid min-h-0 min-w-0 flex-1 animate-in fade-in-0 duration-200 max-[900px]:contents">
              <Storyline items={items} deckStyle={s.style} live={s.live} busy={lock} onOpen={open}
                onMove={(id, to) => { onMove(id, to); onSelect(to) }} onAsk={(prompt) => onSend(prompt)} onTalk={onTalk} />
            </main>
          : <main key="slide" className="flex min-h-0 min-w-0 flex-1 animate-in fade-in-0 flex-col justify-center duration-200 max-[900px]:contents">
              <Stage deck={deck} current={current} onGo={(id) => { const i = items.findIndex((it) => it.id === id); if (i >= 0) onSelect(i) }} pick={side === 'comments' && !lock && items[current] ? { target, ring, onPick: setTarget } : undefined} slideId={items[current]?.id} phase={s.busy ? phaseLinesOf(s.messages.at(-1)?.trace) : null} onPresent={bar.onPresent}
                alts={cur?.alts ? { at: positionOf(cur), count: countOf(cur) } : null} />
              {/* Under the slide and as wide as it: how its checks stand, then the deck as a filmstrip. */}
              <section className={`mx-auto flex min-w-0 max-w-[calc(100%-4rem)] flex-col gap-2 pb-5 max-[900px]:contents ${SLIDE_W} ${UNDER_SLIDE}`}>
                <div className="flex h-7 items-center justify-between gap-4 max-[900px]:order-1 max-[900px]:h-auto max-[900px]:flex-wrap max-[900px]:gap-y-2 max-[900px]:px-4">
                  <div data-tour="checks" className="min-w-0 flex-none"><Checks item={items[current]} /></div>
                  {cur?.alts && shownAlt && (
                    <AlternativesBar className="max-w-[min(100%,640px)] max-[900px]:w-full max-[900px]:max-w-full" at={positionOf(cur)} count={countOf(cur)} label={shownAlt.label} why={shownAlt.why}
                      name={`Alternatives to slide ${current + 1}`} keys="↑↓ alternatives · ←→ slides" disabled={lock}
                      onStep={(dir) => onAlts(cur.id, { kind: 'step', dir })} onKeep={() => onAlts(cur.id, { kind: 'keep' })}
                      onDismiss={() => onAlts(cur.id, { kind: 'dismiss', altId: cur.alts?.shown.id ?? '' })} />
                  )}
                </div>
                {strip('row')}
              </section>
            </main>}
        {/* Not there at all while a new deck asks at its centre: one prompt box on the page, one drop target. */}
        {!asking && <ChatPanel open={chatShown} messages={s.messages} offline={healthKnown && !s.live} onUndo={onUndo} busy={lock} fresh={!items.length} chips={chips}
          canSend={s.live && !lock} composerBusy={s.busy} hint={s.editing ? 'Save or discard to keep chatting' : undefined} onSend={onSend} onClear={onClear}
          start={items.length ? undefined : { style: s.style, onStyle: bar.onStyle }} />}
        {side === 'versions' && versions && <VersionsPanel list={versions.api.list} describe={(v, before) => describeDiff(diffTrees(before?.tree ?? null, v.tree))} noun="deck" saves={versions.saves} selected={preview?.v.n ?? null}
          onPreview={showVersion} onClose={closeVersions} />}
        {side === 'comments' && items[current] && !editing && !preview && (
          <CommentsPanel key={items[current].id} n={current + 1} comments={s.comments.filter((c) => c.slideId === items[current].id)} busy={lock} canAsk={s.live}
            exists={(p) => getAt(items[current].slide, p) !== undefined} target={target} onTarget={setTarget} onHover={setRing} onClose={closeComments}
            onAdd={(t) => { comments.add(items[current].id, t, target, target ? quoteOf(getAt(items[current].slide, target)) : undefined); setTarget(null) }}
            onResolve={comments.resolve} onDelete={comments.remove} onAsk={() => comments.ask(items[current].id)} />
        )}
        <ReviewDeck open={reviewing} onOpenChange={setReviewing} live={s.live} onRebuild={onRebuild} />
      </ScreenBody>
    </>
  )
}
