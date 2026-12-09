/* The open deck merges in writes made elsewhere (an agent over MCP, another tab): it reads the deck's revision every 12 s
   while the deck is on screen and the tab visible, and at once when the tab comes back; and when a save of ours is refused
   as stale. A new revision fetches the deck, merges by slide id and tells the agent which slides changed. Never while a
   turn runs or a slide is being edited by hand. */
import { useCallback, useEffect, useRef } from 'react'
import { mergeDecks, type DeckRepo } from './store'
import { locked, toSaved, type Action, type AppState } from './state'

interface AppStore { getState(): AppState; dispatch(a: Action): void }

/** Reads the server when revision moved; merges by slide id. `force`: after opening from cache. */
export async function syncLiveDeck(
  app: AppStore,
  repo: DeckRepo,
  onMerged: (changed: string[], by: string[]) => void,
  force = false,
): Promise<'gone' | undefined> {
  const s = app.getState(), id = s.deckId
  if (!id || locked(s) || !repo.rev || !repo.known || !repo.base) return
  const known = repo.known(id)
  const head = await repo.rev(id)
  if (head && head.rev <= known) return
  if (!force && !head) return
  const base = repo.base(id)
  const [server, events] = await Promise.all([repo.get(id), repo.events ? repo.events(id, known) : Promise.resolve([])])
  const local = toSaved(app.getState())
  if (!server && force) return 'gone'
  if (!server || !local || locked(app.getState()) || app.getState().deckId !== id) return
  const { deck, changed } = mergeDecks(local, server, base)
  app.dispatch({ type: 'items', items: deck.items, focusId: changed.at(-1) })
  app.dispatch({ type: 'set', patch: { name: deck.name ?? null, style: deck.style, comments: deck.comments ?? [] } })
  onMerged(changed, [...new Set(events.map((e) => e.by))])
}

export function useLiveDeck({ app, repo, onMerged }: { app: AppStore; repo: DeckRepo; onMerged: (changed: string[], by: string[]) => void }) {
  const running = useRef(false)
  const syncNow = useCallback(async (force = false): Promise<'gone' | undefined> => {
    if (running.current) return
    const s = app.getState()
    if (!s.deckId || locked(s) || !repo.rev || !repo.known || !repo.base) return
    running.current = true
    try { return await syncLiveDeck(app, repo, onMerged, force) }
    finally { running.current = false }
  }, [app, repo, onMerged])

  return syncNow
}

export const LIVE_POLL_MS = 12_000

interface Page { hidden: boolean; addEventListener(type: 'visibilitychange', f: () => void): void; removeEventListener(type: 'visibilitychange', f: () => void): void }

/** Calls `tick` every `every` ms while the page is visible, and once when it becomes visible again. Returns stop. */
export function startPoll({ every, doc, tick }: { every: number; doc: Page; tick: () => void }): () => void {
  const t = setInterval(() => { if (!doc.hidden) tick() }, every)
  const shown = () => { if (!doc.hidden) tick() }
  doc.addEventListener('visibilitychange', shown)
  return () => { clearInterval(t); doc.removeEventListener('visibilitychange', shown) }
}

/** Polls the open deck while `on` (the deck is the screen showing). `syncNow` skips while locked or unchanged. */
export function useDeckPoll(syncNow: () => Promise<unknown>, on: boolean) {
  useEffect(() => (on ? startPoll({ every: LIVE_POLL_MS, doc: document, tick: () => void syncNow() }) : undefined), [syncNow, on])
}
