import { describe, test, expect, vi } from 'vitest'
import { LIVE_POLL_MS, startPoll, syncLiveDeck } from '@/app/live'
import type { DeckRepo, SavedDeck } from '@/app/store'
import { initialState, reducer } from '@/app/state'

const saved = (id: string): SavedDeck => ({
  id, style: 'consulting', theme: 'ink', accent: null, current: 0, history: [], working: [], messages: [], updated: 1,
  items: [{ id: 's', slide: { template: 'cover', title: 'T', subtitle: '' }, status: 'ok', errors: [], warnings: [], checks: [] }],
})

test('forced sync skips the full deck when the server revision is unchanged', async () => {
  const get = vi.fn(async () => saved('d1'))
  const rev = vi.fn(async () => ({ rev: 2, presence: {} }))
  const repo: DeckRepo = { list: async () => [], get, save: async () => null, remove: async () => true, rev, known: () => 2, base: () => saved('d1') }
  let state = reducer(initialState(), { type: 'open', deck: saved('d1') })
  const app = { getState: () => state, dispatch: (a: Parameters<typeof reducer>[1]) => { state = reducer(state, a) } }
  const merged = vi.fn()
  await syncLiveDeck(app, repo, merged, true)
  expect(rev).toHaveBeenCalledTimes(1)
  expect(get).not.toHaveBeenCalled()
  expect(merged).not.toHaveBeenCalled()
})

describe('startPoll: the open deck reads its revision every 12 s while visible', () => {
  const page = () => {
    const doc = { hidden: false, on: null as null | (() => void),
      addEventListener: (_: string, f: () => void) => { doc.on = f }, removeEventListener: () => { doc.on = null } }
    return doc
  }
  test('ticks every 12 s, pauses while hidden, syncs at once when shown again, stops cleanly', () => {
    vi.useFakeTimers()
    const doc = page(), tick = vi.fn()
    const stop = startPoll({ every: LIVE_POLL_MS, doc, tick })
    expect(LIVE_POLL_MS).toBe(12_000)
    vi.advanceTimersByTime(12_000)
    expect(tick).toHaveBeenCalledTimes(1)
    doc.hidden = true
    vi.advanceTimersByTime(36_000)
    expect(tick).toHaveBeenCalledTimes(1)
    doc.hidden = false
    doc.on?.()
    expect(tick).toHaveBeenCalledTimes(2)
    stop()
    vi.advanceTimersByTime(60_000)
    expect(tick).toHaveBeenCalledTimes(2)
    expect(doc.on).toBeNull()
    vi.useRealTimers()
  })
})

describe('syncLiveDeck with alternatives', () => {
  const meta = (id: string, label: string) => ({ id, axis: id === 'a_1' ? 'original' as const : 'form' as const, label, why: 'w', by: 'Claude Code', trigger: 'agent' as const, at: 1, warnings: [] })
  const slide = (title: string) => ({ template: 'chart' as const, title } as unknown as SavedDeck['items'][number]['slide'])
  const item = (alts?: SavedDeck['items'][number]['alts'], title = 'Chart') => ({ id: 's', slide: slide(title), status: 'ok' as const, errors: [], warnings: [], checks: [], ...(alts ? { alts } : {}) })
  const deckOf = (it: SavedDeck['items'][number]): SavedDeck => ({ ...saved('d1'), items: [it] })

  test('skips while locked: a turn runs or a slide is edited by hand', async () => {
    const rev = vi.fn(async () => ({ rev: 5, presence: {} }))
    const repo: DeckRepo = { list: async () => [], get: async () => saved('d1'), save: async () => null, remove: async () => true, rev, known: () => 2, base: () => saved('d1') }
    let state = reducer(initialState(), { type: 'open', deck: saved('d1') })
    state = { ...state, busy: true }
    const app = { getState: () => state, dispatch: (a: Parameters<typeof reducer>[1]) => { state = reducer(state, a) } }
    await syncLiveDeck(app, repo, vi.fn())
    expect(rev).not.toHaveBeenCalled()
  })

  test('keeps the maker\'s selected alternative when the server item gained others', async () => {
    // Base: two ways, the original shown. Here: the maker showed a_2 (not yet saved). Server: an agent added a_3.
    const two = { shown: meta('a_1', 'Chart'), others: [{ meta: meta('a_2', 'Table'), slide: slide('As table') }] }
    const base = deckOf(item(two))
    const local = deckOf(item({ shown: meta('a_2', 'Table'), others: [{ meta: meta('a_1', 'Chart'), slide: slide('Chart') }] }, 'As table'))
    const server = deckOf(item({ ...two, others: [...two.others, { meta: meta('a_3', 'Big number'), slide: slide('As number') }] }))
    const repo: DeckRepo = { list: async () => [], get: async () => server, save: async () => null, remove: async () => true,
      rev: async () => ({ rev: 3, presence: {} }), known: () => 2, base: () => base, events: async () => [{ rev: 3, by: 'Claude Code', slideId: 's', what: 'updated' }] }
    let state = reducer(initialState(), { type: 'open', deck: local })
    const app = { getState: () => state, dispatch: (a: Parameters<typeof reducer>[1]) => { state = reducer(state, a) } }
    const merged = vi.fn()
    await syncLiveDeck(app, repo, merged)
    const it = state.items[0]
    expect(it.slide.title).toBe('As table')
    expect(it.alts?.shown.id).toBe('a_2')
    expect(it.alts?.others.map((o) => o.meta.id).sort()).toEqual(['a_1', 'a_3'])
    expect(merged).toHaveBeenCalledWith(['s'], ['Claude Code'])
  })
})
