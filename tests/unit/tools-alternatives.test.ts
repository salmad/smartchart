import { describe, expect, it } from 'vitest'
import { alternativeTools } from '../../src/engine/tools/alternatives'
import { slideTools } from '../../src/engine/tools/slides'
import { deckTools } from '../../src/engine/tools/decks'
import { versionTools } from '../../src/engine/tools/versions'
import { fakePort } from './tool-ctx'
import { treeOf } from '../../src/engine/versions'
import { STARTERS, starterSlide } from '../../src/engine/starters'
import { ctxFor, emptyDeck } from './tool-ctx'
import { must } from './must'
import type { Slide, TemplateId } from '../../src/engine/types'
import type { DeckDoc, DocSlide } from '../../src/engine/tools/types'
import type { Alts } from '../../src/engine/alternatives'

const t = (name: string) => must([...alternativeTools, ...slideTools, ...deckTools, ...versionTools].find((x) => x.name === name), name)
const slideOf = (tpl: TemplateId): Slide => starterSlide(must(STARTERS.find((x) => x.consulting.template === tpl), tpl), 'consulting')
const chart = slideOf('chart'), table = slideOf('table'), number = slideOf('number'), cards = slideOf('cards')
const cover: Slide = { template: 'cover', title: 'Acme', subtitle: 'Card for small firms' }
const row = (id: string, slide: Slide, alts?: Alts): DocSlide => ({ id, slide, issues: [], warnings: [], checks: [], ...(alts ? { alts } : {}) })
const deckWith = (...slides: DocSlide[]): DeckDoc => emptyDeck({ slides })
const ctx = (deck: DeckDoc) => ctxFor({ deck, client: 'Claude Code' })
const add = (deck: DeckDoc, input: Record<string, unknown>) => t('add_alternatives').run(ctx(deck), { deckId: 'd_1', slideId: 's_a', request: 'another version of slide 1', ...input })
const asForm = (slide: Slide, why = 'same figures, ranked') => ({ axis: 'form', why, slide })
const three = (): Alts => ({
  shown: { id: 'a_1', axis: 'original', label: 'Chart', why: 'the slide as it was', by: 'You', trigger: 'asked', at: 1, warnings: [] },
  others: [
    { meta: { id: 'a_2', axis: 'form', label: 'Table', why: 'ranked', by: 'Occam', trigger: 'asked', at: 1, warnings: [] }, slide: table },
    { meta: { id: 'a_3', axis: 'form', label: 'Big number', why: 'one figure', by: 'Occam', trigger: 'asked', at: 1, warnings: ['W1'] }, slide: number },
  ],
})

describe('add_alternatives on a deck', () => {
  it('adds a passing candidate beside the slide; the shown slide never changes', async () => {
    const out = await add(deckWith(row('s_a', chart)), { alternatives: [asForm(table)] })
    const item = must(out.deck?.slides[0], 'slide')
    expect(item.slide).toEqual(chart)
    expect(item.alts?.shown).toMatchObject({ id: 'a_1', axis: 'original', label: 'Chart' })
    expect(item.alts?.others[0].meta).toMatchObject({ id: 'a_2', axis: 'form', label: 'Table', by: 'Claude Code', trigger: 'agent', at: 1000, why: 'same figures, ranked' })
    expect(out.result).toMatchObject({ added: [{ id: 'a_2', label: 'Table' }], dropped: [], alternatives: { count: 2, shown: 'Chart' }, links: { edit: 'https://x/d/d_1' } })
    expect(String(out.result.next)).toMatch(/2 ways/)
    expect(out.events).toEqual([{ slideId: 's_a', what: 'updated', paths: ['alternatives'] }])
  })
  it('labels come from code: the template name, or "· fuller" / "Spare" for depth', async () => {
    const out = await add(deckWith(row('s_a', chart)), { alternatives: [{ axis: 'depth', depth: 'spare', why: 'only the point', slide: { ...chart, title: `${chart.title}.` } }, asForm(number, 'one figure')] })
    expect((out.result.added as { label: string }[]).map((a) => a.label)).toEqual(['Spare', 'Number'])
  })
  it('a candidate that fails its checks is dropped with the reason; the others are added', async () => {
    const out = await add(deckWith(row('s_a', chart)), { alternatives: [asForm(table), asForm({ template: 'number' } as unknown as Slide, 'bare')] })
    expect((out.result.added as unknown[]).length).toBe(1)
    expect(out.result.dropped).toEqual([{ axis: 'form', why: expect.stringMatching(/not written|number/i) }])
  })
  it('a form alternative must use another template', async () => {
    const out = await add(deckWith(row('s_a', chart)), { alternatives: [asForm({ ...chart, title: `${chart.title}!` }), asForm(table)] })
    expect(out.result.dropped).toEqual([{ axis: 'form', why: expect.stringMatching(/another template/) }])
  })
  it('a duplicate of one already there is dropped', async () => {
    const out = await add(deckWith(row('s_a', chart)), { alternatives: [asForm(table), asForm(table)] })
    expect((out.result.added as { label: string }[]).map((a) => a.label)).toEqual(['Table'])
    expect(out.result.dropped).toEqual([{ axis: 'form', why: expect.stringMatching(/same as one already there/) }])
  })
  it('refuses before any write: past 4 in all, a cover, a missing slide, a doc target, every candidate dropped', async () => {
    await expect(add(deckWith(row('s_a', chart, three())), { alternatives: [asForm(cards), asForm(table)] })).rejects.toMatchObject({ code: 'refused', fix: expect.stringMatching(/choose_alternative|at most 1/) })
    await expect(add(deckWith(row('s_a', cover)), { alternatives: [asForm(table)] })).rejects.toMatchObject({ code: 'refused' })
    await expect(add(deckWith(row('s_b', chart)), { alternatives: [asForm(table)] })).rejects.toMatchObject({ code: 'not_found' })
    await expect(t('add_alternatives').run(ctx(deckWith(row('s_a', chart))), { docId: 'doc_1', blockIds: ['b_1'], request: 'x', alternatives: [asForm(table)] })).rejects.toMatchObject({ code: 'refused' })
    await expect(add(deckWith(row('s_a', chart)), { alternatives: [asForm({ template: 'number' } as unknown as Slide)] })).rejects.toMatchObject({ code: 'refused', message: expect.stringMatching(/not written|number/i) })
  })
  it('checks the input: 1 to 3 alternatives, each with an axis and a slide', async () => {
    await expect(add(deckWith(row('s_a', chart)), { alternatives: [] })).rejects.toMatchObject({ code: 'bad_input' })
    await expect(add(deckWith(row('s_a', chart)), { alternatives: [asForm(table), asForm(number), asForm(cards), asForm(table)] })).rejects.toMatchObject({ code: 'bad_input' })
    await expect(add(deckWith(row('s_a', chart)), { alternatives: [{ axis: 'reword', why: 'x', slide: table }] })).rejects.toMatchObject({ code: 'bad_input' })
    await expect(add(deckWith(row('s_a', chart)), { alternatives: [{ axis: 'form', why: 'x' }] })).rejects.toMatchObject({ code: 'bad_input' })
  })
})

describe('choose_alternative on a deck', () => {
  const choose = (input: Record<string, unknown>) =>
    t('choose_alternative').run(ctx(deckWith(row('s_a', chart, three()))), { deckId: 'd_1', slideId: 's_a', request: 'go with the table', ...input })
  it('show puts that alternative in the slide\'s place', async () => {
    const out = await choose({ action: 'show', altId: 'a_2' })
    const item = must(out.deck?.slides[0], 'slide')
    expect(item.slide).toEqual(table)
    expect(item.alts?.shown.id).toBe('a_2')
    expect(out.result).toEqual({ alternatives: { count: 3, shown: 'Table' }, links: { edit: 'https://x/d/d_1' } })
  })
  it('keep settles the shown one and records "Kept: <label>"', async () => {
    const out = await choose({ action: 'keep' })
    expect(out.deck?.slides[0].alts).toBeUndefined()
    expect(out.deck?.slides[0].slide).toEqual(chart)
    expect(out.label).toBe('Kept: Chart')
    expect(out.result).toEqual({ alternatives: null, links: { edit: 'https://x/d/d_1' } })
  })
  it('keep with altId shows that one first, then keeps it', async () => {
    const out = await choose({ action: 'keep', altId: 'a_3' })
    expect(out.deck?.slides[0].slide).toEqual(number)
    expect(out.label).toBe('Kept: Big number')
  })
  it('dismiss removes one; the shown one moves on when it is dismissed', async () => {
    const out = await choose({ action: 'dismiss', altId: 'a_1' })
    expect(out.deck?.slides[0].slide).toEqual(table)
    expect(out.result).toMatchObject({ alternatives: { count: 2, shown: 'Table' } })
  })
  it('altId is required for show and dismiss and must be one of the slide\'s', async () => {
    await expect(choose({ action: 'show' })).rejects.toMatchObject({ code: 'bad_input' })
    await expect(choose({ action: 'dismiss', altId: 'a_9' })).rejects.toMatchObject({ code: 'bad_input', message: expect.stringMatching(/a_1, a_2, a_3/) })
    await expect(t('choose_alternative').run(ctx(deckWith(row('s_a', chart))), { deckId: 'd_1', slideId: 's_a', action: 'keep' })).rejects.toMatchObject({ code: 'refused' })
  })
  it('showing the one already shown changes nothing', async () => {
    const out = await choose({ action: 'show', altId: 'a_1' })
    expect(out.deck).toBeUndefined()
    expect(out.result).toMatchObject({ alternatives: { count: 3, shown: 'Chart' } })
  })
})

describe('reads and writes see the alternatives', () => {
  it('get_deck rows carry count, shown and labels in order; a plain slide has none', async () => {
    const r = (await t('get_deck').run(ctx(deckWith(row('s_a', chart, three()), row('s_b', cards))), { deckId: 'd_1' })).result as { slides: Record<string, unknown>[] }
    expect(r.slides[0].alternatives).toEqual({ count: 3, shown: 'Chart', labels: ['Chart', 'Table', 'Big number'] })
    expect(r.slides[1].alternatives).toBeUndefined()
  })
  it('read_slide lists every alternative with id, label, axis, why and by; the others carry their slide', async () => {
    const r = (await t('read_slide').run(ctx(deckWith(row('s_a', chart, three()))), { deckId: 'd_1', slideId: 's_a' })).result as { alternatives: Record<string, unknown>[] }
    expect(r.alternatives.map((a) => [a.id, a.label, a.axis, a.by, !!a.shown, !!a.slide])).toEqual([
      ['a_1', 'Chart', 'original', 'You', true, false], ['a_2', 'Table', 'form', 'Occam', false, true], ['a_3', 'Big number', 'form', 'Occam', false, true]])
    expect(r.alternatives[1].why).toBe('ranked')
  })
  it('update_slide changes only the shown one and says so in next', async () => {
    const out = await t('update_slide').run(ctx(deckWith(row('s_a', chart, three()))), { deckId: 'd_1', slideId: 's_a', set: { title: 'Revenue doubled in two years' } })
    expect(out.deck?.slides[0].alts?.others.map((o) => o.slide)).toEqual([table, number])
    expect(String(out.result.next)).toMatch(/only the shown one \(Chart\) changed/)
  })
  it('change_template renames the shown one for its new template', async () => {
    const out = await t('change_template').run(ctx(deckWith(row('s_a', chart, three()))), { deckId: 'd_1', slideId: 's_a', slide: cards })
    expect(out.deck?.slides[0].alts?.shown.label).toBe('Cards')
    expect(String(out.result.next)).toMatch(/only the shown one \(Cards\) changed/)
  })
  it('restore_version reads a slide stored with its alternatives and one stored alone', async () => {
    const data = (items: unknown[]) => ({ style: 'consulting', items })
    const old = treeOf(data([{ id: 's_a', slide: chart, alts: three() }, { id: 's_b', slide: cards }])), now = treeOf(data([{ id: 's_a', slide: chart }]))
    const port = fakePort({ versions: async () => [{ n: 2, rev: 2, by: 'You', turn: null, label: null, at: 2, tree: now.tree }, { n: 1, rev: 1, by: 'You', turn: null, label: null, at: 1, tree: old.tree }],
      blobs: async (_id, hashes) => hashes.map((hash) => ({ hash, slide: must(old.blobs.get(hash), hash) })) })
    const out = await t('restore_version').run(ctxFor({ deck: deckWith(row('s_a', chart)), port }), { deckId: 'd_1', version: 1 })
    expect(out.deck?.slides[0].alts?.others.length).toBe(2)
    expect(out.deck?.slides[1].alts).toBeUndefined()
  })
})
