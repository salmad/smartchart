import { test, expect } from 'vitest'
import { sendTurn, type TurnDeps } from '@/app/turn'
import { initialState, reducer, type Action, type AppState } from '@/app/state'
import type { ChatMessage } from '@/engine/agent/llm'
import { fakeAgent, fakeJev, toolCall } from './fakes'

const COVER = { template: 'cover', title: 'Acme', subtitle: 'Cards for small businesses.' }
const reservedId = (m: ChatMessage[]) => JSON.parse(m.filter((x) => x.role === 'tool').at(-1)?.content ?? '{}').slideId

/** A reducer-backed store and the deps a turn needs, with a stub measurer and no judgment checks. */
function harness(models: TurnDeps['models']) {
  let state: AppState = { ...initialState(), deckId: 'd_test', live: true }
  const deps: TurnDeps = {
    measurer: { measure: () => [], lines: 1, warnings: [], located: [] },
    dispatch: (a: Action) => { state = reducer(state, a) },
    getState: () => state,
    models,
    judge: async () => ({ checks: [], ms: 0 }),
  }
  return { deps, state: () => state }
}

test('a turn that writes a cover ends with one slide, one user and one bot message, not busy', async () => {
  const agentStep = fakeAgent([(m) => toolCall('edit_slide', { slideId: reservedId(m), slide: COVER, reply: 'Added the cover.' })])
  const h = harness({ agentStep, jev: fakeJev({ intent: ['new_slide', 0.95], template: ['cover', 0.9] }) })
  const r = await sendTurn('A cover for Acme', h.deps)
  const s = h.state()
  expect(s.items).toHaveLength(1)
  expect(s.items[0].slide.title).toBe('Acme')
  expect(s.busy).toBe(false)
  expect(s.messages.map((m) => m.kind)).toEqual(['user', 'bot'])
  expect(s.messages[1].text).toBe('Added the cover.')
  expect(s.history.length).toBeGreaterThan(0)
  expect(r.reply).toBe('Added the cover.')
  expect(r.items).toHaveLength(1)
})

test('a turn whose model call fails ends with an error message and not busy', async () => {
  const agentStep = async () => { throw new Error('api down') }
  const h = harness({ agentStep, jev: fakeJev({ intent: ['other', 0.9] }) })
  const r = await sendTurn('hello', h.deps)
  const s = h.state()
  expect(s.busy).toBe(false)
  expect(s.messages.map((m) => m.kind)).toEqual(['user', 'error'])
  expect(s.messages[1].text).toContain('api down')
  expect(r.error).toContain('api down')
})

test('a failed turn leaves the conversation as it was, so the next turn can run', async () => {
  let calls = 0
  const agentStep = fakeAgent([(m) => { calls++; return toolCall('edit_slide', { slideId: reservedId(m), slide: COVER, reply: 'x' }) }])
  const h = harness({ agentStep: async (a) => { if (calls > 0) throw new Error('api down'); return agentStep(a) }, jev: async () => { throw new Error('jev down') } })
  const before = structuredClone(h.state().history)
  await sendTurn('A cover', h.deps)
  expect(h.state().history).toEqual(before)
  expect(h.state().history.some((m) => m.tool_calls?.length)).toBe(false)
})

test('a failed judgment check shows in the reply, before its closing question, and in the history', async () => {
  const agentStep = fakeAgent([(m) => toolCall('edit_slide', { slideId: reservedId(m), slide: COVER, reply: 'Added the cover. What next?' })])
  const h = harness({ agentStep, jev: fakeJev({ intent: ['new_slide', 0.95], template: ['cover', 0.9] }) })
  h.deps.judge = async () => ({ checks: [{ id: 'J1', ok: false, msg: 'Title reads like a topic label' }], ms: 0 })
  const r = await sendTurn('A cover', h.deps)
  const want = 'Added the cover. Worth a look: title reads like a topic label. What next?'
  expect(r.reply).toBe(want)
  expect(h.state().messages[1].text).toBe(want)
  expect(h.state().history.at(-1)?.content).toBe(want)
})

test('passing checks leave the reply as the agent wrote it', async () => {
  const agentStep = fakeAgent([(m) => toolCall('edit_slide', { slideId: reservedId(m), slide: COVER, reply: 'Done.' })])
  const h = harness({ agentStep, jev: fakeJev({ intent: ['new_slide', 0.95], template: ['cover', 0.9] }) })
  h.deps.judge = async () => ({ checks: [{ id: 'J1', ok: true, msg: 'Title states a so-what' }], ms: 0 })
  expect((await sendTurn('A cover', h.deps)).reply).toBe('Done.')
})

test('a rate-limited model call reads as a plain sentence, not the API JSON', async () => {
  const agentStep = async () => { throw new Error('{"code":"1302","message":"Rate limit reached for requests"}') }
  const h = harness({ agentStep, jev: fakeJev({ intent: ['other', 0.9] }) })
  const r = await sendTurn('hello', h.deps)
  expect(h.state().messages[1].text).toBe('Something went wrong: the model is busy right now. Wait a few seconds and send it again.')
  expect(r.error).toContain('1302')
})

test('judgment checks land on the slide written this turn and the pending flag clears', async () => {
  const agentStep = fakeAgent([(m) => toolCall('edit_slide', { slideId: reservedId(m), slide: COVER, reply: 'Done.' })])
  const h = harness({ agentStep, jev: fakeJev({ intent: ['new_slide', 0.95], template: ['cover', 0.9] }) })
  h.deps.judge = async () => ({ checks: [{ id: 'J2', ok: true, msg: 'Body supports the claim' }], ms: 0 })
  await sendTurn('A cover', h.deps)
  const it = h.state().items[0]
  expect(it.checks.map((c) => c.id)).toContain('J2')
  expect(it.checksPending).toBe(false)
})

test('a chat edit to a slide with alternatives changes the shown one and keeps the others, on it and on other slides (spec 003)', async () => {
  const sec = (title: string) => ({ template: 'section' as const, title })
  const meta = (id: string, axis: 'original' | 'form') => ({ id, axis, label: 'Chapter divider', why: 'w', by: 'Occam', trigger: 'asked' as const, at: 1, warnings: [] })
  const alts = (other: string) => ({ shown: meta('a_1', 'original'), others: [{ meta: meta('a_2', 'form'), slide: sec(other) }] })
  const agentStep = fakeAgent([() => toolCall('patch_slide', { slideId: 's1', set: { title: 'Edited' }, reply: 'Done.' })])
  const h = harness({ agentStep, jev: fakeJev({ intent: ['other', 0.9] }) })
  h.deps.dispatch({ type: 'items', items: [
    { id: 's1', slide: sec('One'), status: 'ok', errors: [], warnings: [], checks: [], alts: alts('One other') },
    { id: 's2', slide: sec('Two'), status: 'ok', errors: [], warnings: [], checks: [], alts: alts('Two other') }] })
  await sendTurn('Retitle slide 1 to Edited', h.deps)
  const [a, b] = h.state().items
  expect(a.slide.title).toBe('Edited')
  expect(a.alts?.others[0].slide.title).toBe('One other')
  expect(b.alts?.others[0].slide.title).toBe('Two other')
})

test('Alternatives adds alternatives without re-checking the shown slide or nudging in the reply', async () => {
  const CHART = { template: 'chart', title: 'Revenue grew [[4.5×]] from £2.1m to £9.4m', source: 'Company accounts',
    chart: { categories: ['2022', '2023', '2024', '2025'], format: '£{v}m', series: [{ name: 'Revenue', mark: 'bar', color: 'focus', values: [2.1, 4.8, 7.2, 9.4] }] } }
  const agentStep = fakeAgent([() => toolCall('write_alternative', { slide: { ...CHART, footnote: 'Audited accounts.' }, why: 'with its source noted', depth: 'fuller' })])
  const h = harness({ agentStep, jev: fakeJev({ template: ['quote', 0.05] }) })
  let judged = 0
  h.deps.judge = async () => { judged++; return { checks: [{ id: 'J1', ok: false, msg: 'Body supports the claim only partly' }], ms: 0 } }
  h.deps.dispatch({ type: 'set', patch: { items: [{ id: 's1', slide: CHART as never, status: 'ok', errors: [], warnings: [], checks: [] }], current: 0 } })
  const r = await sendTurn('Alternatives to show slide 1', h.deps, [], 'alternatives')
  expect(h.state().items[0].alts?.others.map((o) => o.meta.label)).toEqual(['Chart · fuller'])
  expect(judged).toBe(0)
  expect(r.reply).not.toMatch(/Worth a look/)
})

/* Close calls (spec 003, US4): the reply comes first; the runner-up joins the slide afterwards, if it is unchanged. */
const CLOSE_CHART = { template: 'chart', title: 'Revenue grew [[4.5×]] from £2.1m to £9.4m', source: 'Company accounts',
  chart: { categories: ['2022', '2023', '2024', '2025'], format: '£{v}m', series: [{ name: 'Revenue', mark: 'bar', color: 'focus', values: [2.1, 4.8, 7.2, 9.4] }] } }
const CLOSE_TABLE = { template: 'table', title: 'Revenue grew [[4.5×]] from £2.1m to £9.4m', source: 'Company accounts',
  table: { columns: [{ label: 'Year' }, { label: 'Revenue', align: 'right' }], rows: [['2022', '£2.1m'], ['2023', '£4.8m'], ['2024', '£7.2m'], ['2025', '£9.4m']].map((r) => ({ cells: r.map((value) => ({ value })) })) } }
const closeModels = () => {
  const jev: TurnDeps['models'] = { jev: Object.assign(async (_s: string, q: Record<string, unknown>) => Object.assign(Object.fromEntries(Object.keys(q).map((id) =>
    [id, id === 'intent' ? { choice: 'new_slide', p: 0.95, probabilities: {} } : id === 'template' ? { choice: 'chart', p: 0.5, probabilities: { chart: 0.5, table: 0.42 } } : { choice: id === 'after' ? 'end' : 'icon', p: 0.9, probabilities: {} }])), { _ms: 0 }), {}) as never }
  return { ...jev, agentStep: fakeAgent([(m) => toolCall('edit_slide', { slideId: reservedId(m), slide: CLOSE_CHART, reply: 'Revenue grew 4.5×.' }), () => toolCall('write_alternative', { slide: CLOSE_TABLE, why: 'exact figures by year' })]) }
}

test('a close call: the reply shows first, then the runner-up joins the slide as a second way', async () => {
  const h = harness(closeModels())
  const r = await sendTurn('Revenue £2.1m, 4.8, 7.2, 9.4 for 2022–25', h.deps)
  expect(h.state().messages[1].text).toBe('Revenue grew 4.5×.')
  expect(h.state().items[0].alts).toBeUndefined()
  const apply = await r.runnerUp
  expect(apply?.()).toBe(true)
  const it = h.state().items[0]
  expect(it.slide.template).toBe('chart')
  expect(it.alts?.others.map((o) => [o.meta.label, o.meta.trigger])).toEqual([['Table', 'close_call']])
})

test('a close call: a slide changed before the runner-up arrives keeps no runner-up', async () => {
  const h = harness(closeModels())
  const r = await sendTurn('Revenue £2.1m, 4.8, 7.2, 9.4 for 2022–25', h.deps)
  h.deps.dispatch({ type: 'items', items: h.state().items.map((it) => ({ ...it, slide: { ...it.slide, title: 'Edited' } })) })
  const apply = await r.runnerUp
  expect(apply?.()).toBe(false)
  expect(h.state().items[0].alts).toBeUndefined()
})
