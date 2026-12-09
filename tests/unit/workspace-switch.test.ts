import { afterEach, beforeEach, test, expect, vi } from 'vitest'
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import type { PageSummary } from '@/engine/pages/tree'
import { pageOnSwitch } from '@/app/components/sidebar/pageOnSwitch'

beforeEach(() => { vi.stubGlobal('indexedDB', new IDBFactory()); vi.stubGlobal('IDBKeyRange', IDBKeyRange) })
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() })

const page = (kind: PageSummary['kind'], id: string, updated: number, slides: number | null = null): PageSummary =>
  ({ kind, id, name: id, updated, slides, parent: null, sortKey: id }) as PageSummary
const never = async (): Promise<never> => { throw new Error('asked the server') }

test('the last page of any kind is remembered per workspace, in memory and in this browser', async () => {
  const { touchLastPage, lastPageIn } = await import('@/app/last-page')
  touchLastPage('u1', 'w2', { kind: 'doc', id: 'doc1' })
  expect(await lastPageIn('u1', 'w2')).toEqual({ kind: 'doc', id: 'doc1' })
  expect(await lastPageIn('u1', 'w3')).toBeNull()
  await vi.waitFor(async () => {
    vi.resetModules()
    expect(await (await import('@/app/last-page')).lastPageIn('u1', 'w2')).toEqual({ kind: 'doc', id: 'doc1' })
  })
})

test('a switch opens the last page when the list still has it, without asking the server', async () => {
  const pages = [page('deck', 'd1', 9, 4), page('roadmap', 'r1', 1)]
  expect(await pageOnSwitch({ last: { kind: 'roadmap', id: 'r1' }, pages, hasCopy: never, listDecks: never })).toEqual({ kind: 'roadmap', id: 'r1' })
})

test('a last page gone from the list gives way to the page changed most recently, skipping empty decks', async () => {
  const pages = [page('deck', 'empty', 9, 0), page('doc', 'doc2', 5), page('deck', 'd1', 3, 2)]
  expect(await pageOnSwitch({ last: { kind: 'doc', id: 'gone' }, pages, hasCopy: never, listDecks: never })).toEqual({ kind: 'doc', id: 'doc2' })
  expect(await pageOnSwitch({ last: null, pages: [page('deck', 'empty', 9, 0)], hasCopy: never, listDecks: never })).toBeNull()
})

test('without the list, a kept copy opens the last page; with neither, the server picks a deck', async () => {
  const last = { kind: 'deck' as const, id: 'd1' }
  expect(await pageOnSwitch({ last, pages: null, hasCopy: async () => true, listDecks: never })).toEqual(last)
  expect(await pageOnSwitch({ last, pages: null, hasCopy: async () => false, listDecks: async () => [{ id: 'd0', slides: 0 }, { id: 'd2', slides: 3 }] })).toEqual({ kind: 'deck', id: 'd2' })
  expect(await pageOnSwitch({ last: null, pages: null, hasCopy: never, listDecks: never })).toBeNull()
})
