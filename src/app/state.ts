/* App state as a pure reducer, so React components stay thin. */
import type { Deck, Slide, Style, Theme } from '@/engine/types'
import type { ChatMessage } from '@/engine/agent/llm'
import type { Pill } from '@/engine/agent/suggest'
import { plain } from '@/engine/slides/schema'
import { commentsOf, type DeckComment } from '@/engine/comments'
import type { PageRef } from '@/engine/pages/tree'
import { newDeckId, type Item, type Message, type SavedDeck } from './store'
import type { Role } from './workspaces'
import { dismiss, keep, show, step } from '@/engine/alternatives'

export type View = 'landing' | 'editor' | 'add'
export interface AppState {
  deckId: string | null; style: Style; theme: Theme; accent: string | null
  /** What the maker called the deck; null while it follows its first title. */
  name: string | null
  items: Item[]; current: number; history: ChatMessage[]; working: Set<string>
  messages: Message[]
  busy: boolean; live: boolean; view: View
  pills: Record<string, { key: string; pending: boolean; pills: Pill[] }>
  /** The last slide deleted and where it was, so it can come back (Undo). */
  removed: { item: Item; at: number } | null
  /** The slide being edited by hand; while set, nothing else writes the deck (spec 4). */
  editing: string | null
  /** Slides saved by hand since the last turn: the next turn's deck state names them, then this clears. */
  edited: string[]
  /** Notes people left on slides; agents address them when asked. */
  comments: DeckComment[]
  /** The workspace open in the app (the first in the list, the most recently used) and the user's role in it. */
  workspaceId: string | null
  role: Role | null
  /** Where a new deck goes on its first save (Add subpage → Deck); null for the top level. Kept after the save (the repos ignore it for a deck that exists) so the sidebar still shows the deck there. */
  pendingParent: PageRef | null
}
export type Action =
  | { type: 'open'; deck: SavedDeck } | { type: 'new'; parent?: PageRef } | { type: 'set'; patch: Partial<AppState> }
  | { type: 'select'; index: number } | { type: 'message'; message: Message } | { type: 'items'; items: Item[]; focusId?: string }
  | { type: 'pickStarter'; slide: Slide; id: string } | { type: 'insertStarter'; slide: Slide; id: string }
  | { type: 'removeSlide'; id: string } | { type: 'restoreSlide' } | { type: 'moveSlide'; id: string; to: number }
  | { type: 'edit'; id: string | null }
  | { type: 'alts'; id: string; op: AltOp }

/** What the maker does with a slide's alternatives (spec 003): step with ↑ ↓, show one, Keep, Dismiss. */
export type AltOp = { kind: 'step'; dir: -1 | 1 } | { kind: 'show'; altId: string } | { kind: 'keep' } | { kind: 'dismiss'; altId: string }

const PICKED = "Here's your slide. Tell me what to change: your numbers, your words, a different chart."

export function initialState(): AppState {
  return {
    deckId: null, name: null, style: 'consulting', theme: 'ink', accent: null,
    items: [], current: 0, history: [], working: new Set(), messages: [],
    busy: false, live: false, view: 'landing', pills: {}, removed: null, editing: null, edited: [], comments: [],
    workspaceId: null, role: null, pendingParent: null,
  }
}

/** A turn runs or a slide is being edited: nothing else may change the deck. */
export const locked = (s: Pick<AppState, 'busy' | 'editing'>) => s.busy || s.editing !== null

const clamp = (i: number, items: Item[]) => Math.max(0, Math.min(i, items.length - 1))
/** A different alternative is now the slide: the checks of the one before don't describe it, so they are cleared and
    rerun (checksPending); its warnings are those it was added with. The one leaving keeps its warnings on its label. */
function swapped(before: Item, after: Item): Item {
  const others = after.alts?.others.map((o) => (o.slide === before.slide ? { ...o, meta: { ...o.meta, warnings: before.warnings } } : o))
  return { ...after, ...(after.alts && others ? { alts: { ...after.alts, others } } : {}), status: 'ok', errors: [], checks: [], checksPending: true, warnings: after.alts?.shown.warnings ?? [] }
}
const starterItem = (id: string, slide: Slide): Item => ({ id, slide, status: 'ok', errors: [], warnings: [], checks: [] })

export function reducer(s: AppState, a: Action): AppState {
  switch (a.type) {
    case 'open': {
      if (s.editing) return s
      const d = a.deck, items = d.items || []
      return {
        ...s, deckId: d.id, name: d.name ?? null, style: d.style,
        items, current: clamp(d.current || 0, items), history: d.history || [], working: new Set(d.working || []),
        messages: d.messages ?? [], comments: commentsOf(d.comments),
        view: items.length ? 'editor' : 'landing', pills: {}, removed: null, editing: null, edited: [], pendingParent: null,
      }
    }
    case 'new':
      if (s.editing) return s
      return { ...initialState(), deckId: newDeckId(), live: s.live, style: s.style, theme: s.theme, accent: s.accent, view: 'landing', workspaceId: s.workspaceId, role: s.role, pendingParent: a.parent ?? null }
    case 'set':
      return { ...s, ...a.patch }
    case 'edit':
      if (a.id === null) return { ...s, editing: null }
      if (locked(s) || !s.items.some((it) => it.id === a.id)) return s
      return { ...s, editing: a.id }
    case 'select':
      if (s.editing) return s
      return { ...s, current: clamp(a.index, s.items) }
    case 'message':
      return { ...s, messages: [...s.messages, a.message] }
    case 'items': {
      const at = a.focusId ? a.items.findIndex((it) => it.id === a.focusId) : -1
      return { ...s, items: a.items, current: at >= 0 ? at : clamp(s.current, a.items) }
    }
    case 'pickStarter':
      // Double clicks and clicks while busy must still give one deck with one slide.
      if (locked(s) || s.items.length) return s
      return {
        ...s, deckId: s.deckId ?? newDeckId(), items: [starterItem(a.id, a.slide)], current: 0, view: 'editor',
        messages: [...s.messages, { kind: 'bot', text: PICKED }],
      }
    case 'insertStarter': {
      if (locked(s)) return s
      const at = Math.min(s.current + 1, s.items.length), items = s.items.slice()
      items.splice(at, 0, starterItem(a.id, a.slide))
      return { ...s, items, current: at, view: 'editor' }
    }
    // Deleting and moving wait for a running turn: the agent is writing to these slides.
    case 'removeSlide': {
      const at = s.items.findIndex((it) => it.id === a.id)
      if (locked(s) || at < 0) return s
      const items = s.items.filter((it) => it.id !== a.id), working = new Set(s.working)
      working.delete(a.id)
      return { ...s, items, working, removed: { item: s.items[at], at }, current: clamp(at < s.current || (at === s.current && at === items.length) ? s.current - 1 : s.current, items) }
    }
    case 'restoreSlide': {
      if (locked(s) || !s.removed) return s
      const at = Math.min(s.removed.at, s.items.length), items = s.items.slice()
      items.splice(at, 0, s.removed.item)
      return { ...s, items, current: at, removed: null }
    }
    case 'alts': {
      const at = s.items.findIndex((it) => it.id === a.id), it = s.items[at]
      if (locked(s) || !it?.alts) return s
      const op = a.op
      const next = op.kind === 'step' ? step(it, op.dir) : op.kind === 'show' ? show(it, op.altId) : op.kind === 'keep' ? keep(it) : dismiss(it, op.altId)
      if (next === it) return s
      const items = s.items.slice()
      items[at] = next.slide === it.slide ? next : swapped(it, next)
      return { ...s, items }
    }
    case 'moveSlide': {
      const from = s.items.findIndex((it) => it.id === a.id), to = Math.max(0, Math.min(a.to, s.items.length - 1))
      if (locked(s) || from < 0 || from === to) return s
      const items = s.items.slice(), [it] = items.splice(from, 1)
      items.splice(to, 0, it)
      const cur = s.items[s.current]?.id
      return { ...s, items, current: Math.max(0, items.findIndex((x) => x.id === cur)) }
    }
  }
}

/** The deck as saved; null for an empty deck, which is not kept. */
export function toSaved(s: AppState): SavedDeck | null {
  if (!s.deckId || (!s.items.length && !s.history.length)) return null
  return {
    id: s.deckId, name: s.name, style: s.style, theme: s.theme, accent: s.accent, current: s.current,
    items: s.items.map(({ checksPending: _pending, ...it }) => it), history: s.history, working: [...s.working],
    messages: s.messages, comments: s.comments,
    updated: Date.now(),
    ...(s.pendingParent ? { parent: s.pendingParent } : {}),
  }
}

/** What counts as an edit: the slides and their order, the name, the style, and the chat. Palette is a user preference. */
export const editKey = (d: SavedDeck): string =>
  JSON.stringify([d.name ?? null, d.style, d.items.map((it) => [it.id, it.slide, it.alts ?? null]), (d.messages ?? []).map((m) => [m.kind, m.text]), d.history.length, d.comments ?? []])

/** The engine's deck: the footer is the cover title; with no cover, only the page number. */
export function deckOf(s: AppState): Deck {
  const cover = s.items.find((i) => i.slide.template === 'cover')
  const footer = cover ? plain(cover.slide.title) : ''
  return { style: s.style, theme: s.theme, accent: s.accent, footer, slides: s.items.map((i) => i.slide), ids: s.items.map((i) => i.id) }
}
