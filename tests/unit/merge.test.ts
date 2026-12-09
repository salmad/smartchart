import { describe, expect, it } from 'vitest'
import { mergeDecks, type Item, type SavedDeck } from '../../src/app/store'

const item = (id: string, title: string): Item => ({ id, slide: { template: 'section' as const, title }, status: 'ok' as const, errors: [], warnings: [], checks: [] })
const deck = (items: Item[], history: { role: 'user'; content: string }[] = []): SavedDeck =>
  ({ id: 'd', style: 'consulting', theme: 'ink', accent: null, current: 0, items, history, working: [], messages: [], updated: 1 })

describe('mergeDecks', () => {
  const base = deck([item('a', 'A'), item('b', 'B')])
  it('takes server changes, keeps local changes and the local chat', () => {
    const local = deck([item('a', 'A mine'), item('b', 'B')], [{ role: 'user', content: 'hi' }])
    const server = deck([item('a', 'A'), item('b', 'B by Claude'), item('c', 'C new')])
    const m = mergeDecks(local, server, base)
    expect(m.deck.items.map((i) => [i.id, i.slide.title])).toEqual([['a', 'A mine'], ['b', 'B by Claude'], ['c', 'C new']])
    expect(m.deck.history).toEqual([{ role: 'user', content: 'hi' }])
    expect(m.changed).toEqual(['b', 'c'])
  })
  it('a slide deleted on the server goes unless it was edited here', () => {
    expect(mergeDecks(deck([item('a', 'A'), item('b', 'B')]), deck([item('a', 'A')]), base).deck.items.map((i) => i.id)).toEqual(['a'])
    expect(mergeDecks(deck([item('a', 'A'), item('b', 'B mine')]), deck([item('a', 'A')]), base).deck.items.map((i) => i.id)).toEqual(['a', 'b'])
  })
  it('a slide added here stays after its neighbour', () => {
    const local = deck([item('a', 'A'), item('x', 'X'), item('b', 'B')])
    expect(mergeDecks(local, deck([item('b', 'B'), item('a', 'A')]), base).deck.items.map((i) => i.id)).toEqual(['b', 'a', 'x'])
  })
  it('palette stays with this tab; the server cannot change it through merge', () => {
    const m = mergeDecks({ ...base, theme: 'paper', accent: '#112233' }, { ...base, theme: 'ink', accent: '#3366ff' }, base)
    expect(m.deck).toMatchObject({ theme: 'paper', accent: '#112233' })
  })
  it('a slide deleted here stays deleted when the server did not change it, and comes back when it did', () => {
    const local = deck([item('a', 'A')])
    expect(mergeDecks(local, deck([item('a', 'A'), item('b', 'B')]), base).deck.items.map((i) => i.id)).toEqual(['a'])
    expect(mergeDecks(local, deck([item('a', 'A'), item('b', 'B by Claude')]), base).deck.items.map((i) => i.id)).toEqual(['a', 'b'])
  })
  it('a move made here is kept when the server did not reorder, and a slide new on the server lands after its neighbour', () => {
    const local = deck([item('b', 'B'), item('a', 'A')])
    expect(mergeDecks(local, deck([item('a', 'A'), item('b', 'B')]), base).deck.items.map((i) => i.id)).toEqual(['b', 'a'])
    expect(mergeDecks(local, deck([item('a', 'A'), item('b', 'B'), item('c', 'C')]), base).deck.items.map((i) => i.id)).toEqual(['b', 'c', 'a'])
  })
})

describe('mergeDecks with alternatives', () => {
  const alts = (other: string) => ({ shown: { id: 'a_1', axis: 'original' as const, label: 'Chapter divider', why: 'w', by: 'You', trigger: 'asked' as const, at: 1, warnings: [] },
    others: [{ meta: { id: 'a_2', axis: 'form' as const, label: 'Table', why: 'w', by: 'Occam', trigger: 'asked' as const, at: 1, warnings: [] }, slide: { template: 'section' as const, title: other } }] })
  const base = deck([item('a', 'A'), item('b', 'B')])
  it('an item that gained alternatives on the server counts as changed and is taken', () => {
    const server = deck([{ ...item('a', 'A'), alts: alts('A2') }, item('b', 'B')])
    const m = mergeDecks(base, server, base)
    expect(m.changed).toEqual(['a'])
    expect(m.deck.items[0].alts?.others[0].slide.title).toBe('A2')
  })
  it('alternatives changed here are kept over an unchanged server item', () => {
    const local = deck([{ ...item('a', 'A'), alts: alts('mine') }, item('b', 'B')])
    expect(mergeDecks(local, base, base).deck.items[0].alts?.others[0].slide.title).toBe('mine')
  })
})

describe('mergeDecks: alternatives added on the server while the maker chose here', () => {
  const m = (id: string, label: string) => ({ id, axis: id === 'a_1' ? 'original' as const : 'form' as const, label, why: 'w', by: 'Claude Code', trigger: 'agent' as const, at: 1, warnings: [] })
  const sec = (title: string) => ({ template: 'section' as const, title })
  const two = { shown: m('a_1', 'Chapter divider'), others: [{ meta: m('a_2', 'Table'), slide: sec('A2') }] }
  const base = deck([{ ...item('a', 'A'), alts: two }])
  it('keeps the local selection and adds the server\'s new alternatives', () => {
    const local = deck([{ ...item('a', 'A2'), alts: { shown: m('a_2', 'Table'), others: [{ meta: m('a_1', 'Chapter divider'), slide: sec('A') }] } }])
    const server = deck([{ ...item('a', 'A'), alts: { ...two, others: [...two.others, { meta: m('a_3', 'Big number'), slide: sec('A3') }] } }])
    const out = mergeDecks(local, server, base)
    expect(out.deck.items[0].slide.title).toBe('A2')
    expect(out.deck.items[0].alts?.shown.id).toBe('a_2')
    expect(out.deck.items[0].alts?.others.map((o) => o.meta.id)).toEqual(['a_1', 'a_3'])
    expect(out.changed).toEqual(['a'])
  })
  it('a slide edited here gains the server\'s first alternatives', () => {
    const local = deck([item('a', 'A mine')]), plain = deck([item('a', 'A')])
    const server = deck([{ ...item('a', 'A'), alts: two }])
    const out = mergeDecks(local, server, plain)
    expect(out.deck.items[0].slide.title).toBe('A mine')
    expect(out.deck.items[0].alts?.others.map((o) => o.meta.id)).toEqual(['a_2'])
  })
  it('a Keep here wins over alternatives the server added meanwhile', () => {
    const local = deck([item('a', 'A')])
    const server = deck([{ ...item('a', 'A'), alts: { ...two, others: [...two.others, { meta: m('a_3', 'Big number'), slide: sec('A3') }] } }])
    expect(mergeDecks(local, server, base).deck.items[0].alts).toBeUndefined()
  })
})
