import { describe, expect, it } from 'vitest'
import { makeDocAlternatives, makeAlternatives } from '../../src/engine/agent/alternatives'
import { numbersIn } from '../../src/engine/agent/checks'
import type { ChatMessage, JevFn } from '../../src/engine/agent/llm'
import { STARTERS, starterSlide } from '../../src/engine/starters'
import type { Slide, TemplateId } from '../../src/engine/types'
import { fakeAgent, fakeJev, toolCall } from './fakes'

const slideOf = (t: TemplateId): Slide => {
  const s = STARTERS.find((x) => x.consulting.template === t)
  if (!s) throw new Error(`no starter for ${t}`)
  return starterSlide(s, 'consulting')
}
const table = slideOf('table'), number = slideOf('number'), cards = slideOf('cards')
/** The writers here answer with other starters as stand-in alternatives. The chart's speaker notes carry their figures, the
    maker's own, so they keep to FR-013 (a way shows no figure the original does not). */
const chart: Slide = { ...slideOf('chart'), talk: [...new Set(numbersIn(JSON.stringify([table, number, cards])))].join(' ') }
/** A Jev double whose template (or doc form) answer spreads probability over several choices. */
const spread = (p: Record<string, number>): JevFn & { calls: number } => {
  const f = Object.assign(async (_state: string, questions: Record<string, unknown>) => {
    f.calls++
    const top = Object.entries(p).sort((a, b) => b[1] - a[1])[0][0]
    const out: Record<string, unknown> = { _ms: 0 }
    for (const id of Object.keys(questions)) out[id] = id === 'template' || id === 'form' ? { choice: top, p: p[top], probabilities: p } : { choice: 'auto', p: 0.9, probabilities: {} }
    return out
  }, { calls: 0 })
  return f as unknown as JevFn & { calls: number }
}
/** The template a writer call was asked for, from its prompt. */
const asked = (m: ChatMessage[]) => /Write it as a (\w+) slide/.exec(m.map((x) => x.content ?? '').join('\n'))?.[1]
const writes = (by: Record<string, Slide>, why = 'same figures, another form', depth: 'fuller' | 'spare' = 'fuller') =>
  (m: ChatMessage[]) => {
    const t = asked(m) ?? 'chart'
    return toolCall('write_alternative', { slide: by[t], why, ...(t === 'chart' ? { depth } : {}) })
  }
const ok = () => ({ issues: [], lines: 1, warnings: [] })

describe('makeAlternatives', () => {
  it('sends a way with a figure the original does not show back to its writer, naming it, then drops it (FR-013)', async () => {
    const jev = spread({ table: 0.9 })
    const plain = slideOf('chart'), made: Slide = { ...table, footnote: 'Base case: £7.3m a year.' }
    const agentStep = fakeAgent([writes({ table: made, chart: plain }), writes({ table: made, chart: plain }), writes({ table: made, chart: plain })])
    const r = await makeAlternatives({ slide: plain, style: 'consulting', have: [plain], depths: ['fuller', 'spare'], jev, agentStep, measure: ok, repairs: 1 })
    expect(r.candidates).toEqual([])
    expect(r.dropped).toEqual([{ axis: 'form', why: expect.stringMatching(/footnote: 7.3: not on the original/) }])
    const repair = agentStep.calls[1].at(-1)?.content ?? ''
    expect(repair).toMatch(/not on the original/)
  })
  it('makes form alternatives from the runner-up templates and one depth alternative, labelled by code', async () => {
    const jev = spread({ chart: 0.5, table: 0.25, number: 0.18, cards: 0.05, cover: 0.02 })
    const fuller: Slide = { ...chart, title: `${chart.title}, marked` }
    const agentStep = fakeAgent([writes({ table, number, chart: fuller }), writes({ table, number, chart: fuller }), writes({ table, number, chart: fuller })])
    const r = await makeAlternatives({ slide: chart, style: 'consulting', have: [chart], jev, agentStep, measure: ok })
    expect(r.candidates.map((c) => [c.axis, c.slide.template, c.depth ?? null])).toEqual([['form', 'table', null], ['form', 'number', null], ['depth', 'chart', 'fuller']])
    expect(r.candidates.every((c) => c.why === 'same figures, another form')).toBe(true)
    expect(r.dropped).toEqual([])
    expect(jev.calls).toBe(1)
    // The prompt names the rules: same message, every figure, nothing invented.
    const prompt = agentStep.calls[0].map((x) => x.content ?? '').join('\n')
    expect(prompt).toMatch(/every figure/i)
    expect(prompt).toMatch(/invent/i)
  })
  it('asks the router only over templates not already there, and leaves out those below 0.15', async () => {
    const jev = fakeJev({ template: ['cards', 0.6] })
    const spreadOver = Object.assign(async (state: string, questions: Parameters<JevFn>[1]) => {
      const r = await jev(state, questions)
      return Object.assign(r, { template: { ...r.template, probabilities: { cards: 0.6, number: 0.1, quote: 0.3 } } })
    }, {}) as JevFn
    const agentStep = fakeAgent([writes({ cards, chart }), writes({ cards, chart }), writes({ cards, chart })])
    const r = await makeAlternatives({ slide: chart, style: 'consulting', have: [chart, table], jev: spreadOver, agentStep, measure: ok, repairs: 0 })
    const offered = Object.keys(jev.calls[0].questions.template.options)
    expect(offered).not.toContain('chart'); expect(offered).not.toContain('table'); expect(offered).not.toContain('section')
    expect(offered).toContain('cards')
    expect(agentStep.calls.map(asked)).toEqual(['cards', 'quote', 'chart'])
    expect(r.candidates.filter((c) => c.axis === 'form').map((c) => c.slide.template)).toEqual(['cards'])
  })
  it('makes each depth once: spare after fuller, none after both', async () => {
    const jev = spread({ table: 0.9 })
    const spare: Slide = { ...chart, title: `${chart.title}, plainly` }
    const one = fakeAgent([writes({ table, chart: spare }), writes({ table, chart: spare }, 'only what carries it', 'spare')])
    const r = await makeAlternatives({ slide: chart, style: 'consulting', have: [chart], depths: ['fuller'], jev, agentStep: one, measure: ok })
    expect(one.calls[1].map((x) => x.content ?? '').join('\n')).toMatch(/spare/)
    expect(r.candidates.find((c) => c.axis === 'depth')?.depth).toBe('spare')
    const two = fakeAgent([writes({ table, chart })])
    await makeAlternatives({ slide: chart, style: 'consulting', have: [chart], depths: ['fuller', 'spare'], jev, agentStep: two, measure: ok })
    expect(two.calls.map(asked)).toEqual(['table'])
  })
  it('drops a candidate that fails its checks or repeats one already there, with the reason', async () => {
    const jev = spread({ chart: 0.5, table: 0.3, number: 0.2 })
    const agentStep = fakeAgent([writes({ table, number, chart }), writes({ table, number, chart }), writes({ table, number, chart })])
    const measure = (s: Slide) => (s.template === 'number' ? { issues: ['number.caption overflows by 40px'], lines: 1, warnings: [] } : ok())
    const r = await makeAlternatives({ slide: chart, style: 'consulting', have: [chart], jev, agentStep, measure, shortenRounds: 0, repairs: 0 })
    expect(r.candidates.map((c) => c.slide.template)).toEqual(['table'])
    expect(r.dropped.map((d) => [d.axis, d.why])).toEqual([['form', expect.stringMatching(/overflows/)], ['depth', expect.stringMatching(/same as/)]])
  })
  it('a draft that fails its checks goes back to its writer with the issues, once', async () => {
    const jev = spread({ table: 1 })
    const bad = { ...table, halves: [] }
    const first = writes({ table: bad, chart: { ...chart, source: 'Company accounts, audited' } })
    const agentStep = fakeAgent([first, first, (m) => {
      expect(m.at(-1)?.role).toBe('tool')
      expect(m.at(-1)?.content).toMatch(/halves/)
      return toolCall('write_alternative', { slide: table, why: 'ranked' })
    }])
    const r = await makeAlternatives({ slide: chart, style: 'consulting', have: [chart], jev, agentStep, measure: ok })
    expect(r.candidates.map((c) => c.slide.template)).toEqual(['table', 'chart'])
    expect(agentStep.calls).toHaveLength(3)
  })
  it('a writer that answers without the tool is dropped, not guessed at', async () => {
    const jev = spread({ chart: 0.6, table: 0.4 })
    const agentStep = fakeAgent([{ role: 'assistant', content: 'I cannot' }, { role: 'assistant', content: 'nope' }, { role: 'assistant', content: 'no' }, { role: 'assistant', content: 'no' }])
    const r = await makeAlternatives({ slide: chart, style: 'consulting', have: [chart], jev, agentStep, measure: ok })
    expect(r.candidates).toEqual([])
    expect(r.dropped).toHaveLength(2)
  })
  it('a cover slide gets no alternatives', async () => {
    const r = await makeAlternatives({ slide: slideOf('cover'), style: 'consulting', have: [], jev: fakeJev(), agentStep: fakeAgent([]), measure: ok })
    expect(r.candidates).toEqual([])
    expect(r.dropped[0].why).toMatch(/cover/i)
  })
})

/* Doc mode (spec 003, research R5): alternatives to a run of doc blocks. Form moves between text and figure kinds;
   depth is spare. Each one is checked as the doc checks a block, and keepCheck says what it keeps of the words. */
describe('makeDocAlternatives', () => {
  const para = [{ type: 'paragraph' as const, text: 'Northbeam costs 38 a year and Cobalt costs 52 a year.' }]
  const table = { caption: 'Cost a year', table: { columns: [{ label: 'Vendor' }, { label: 'Cost' }], rows: [{ cells: ['Northbeam', '38'] }, { cells: ['Cobalt', '52'] }] } }
  /** What a writer call was asked for: a figure kind, "text" or "spare". */
  const wants = (m: ChatMessage[]) => { const t = m.map((x) => x.content ?? '').join('\n'); return /Write it spare/.test(t) ? 'spare' : /Write it as text/.test(t) ? 'text' : /Write it as a (\w+) figure/.exec(t)?.[1] ?? '?' }
  const docWrites = (by: Record<string, unknown>) => (m: ChatMessage[]) => {
    const w = wants(m), v = by[w]
    return toolCall('write_alternative', typeof v === 'string' ? { markdown: v, why: `as ${w}` } : { figure: v, why: `as ${w}` })
  }

  it('makes form ways over the kinds not there yet and one spare way; each keeps every fact and names the words it drops', async () => {
    const jev = spread({ prose: 0.4, table: 0.35, chart: 0.2, number: 0.05 })
    const chart = { caption: 'Cost a year', chart: { kind: 'bars', categories: ['Northbeam', 'Cobalt'], series: [{ name: 'Cost', values: [38, 52], mark: 'bar' }] } }
    const by = { table, chart, spare: 'Northbeam: 38 a year. Cobalt: 52 a year.' }
    const agentStep = fakeAgent([docWrites(by), docWrites(by), docWrites(by)])
    const r = await makeDocAlternatives({ blocks: para, have: ['prose'], jev, agentStep })
    expect(r.candidates.map((c) => [c.axis, c.form])).toEqual([['form', 'table'], ['form', 'chart'], ['depth', 'prose']])
    expect(r.candidates[0].markdown).toMatch(/^```occam:table/)
    expect(r.candidates[0].keeps).toEqual({ keeps: 'facts', dropped: expect.arrayContaining(['costs']) })
    expect(r.candidates[2]).toMatchObject({ depth: 'spare', keeps: { keeps: 'facts' } })
    const prompt = agentStep.calls[0].map((x) => x.content ?? '').join('\n')
    expect(prompt).toMatch(/every figure/i)
    expect(prompt).toMatch(/invent/i)
  })

  it('asks the router only over the kinds not already there', async () => {
    const jev = fakeJev({ form: ['table', 0.9] })
    const agentStep = fakeAgent([docWrites({ table, spare: 'Northbeam 38, Cobalt 52 a year.' }), docWrites({ table, spare: 'Northbeam 38, Cobalt 52 a year.' })])
    await makeDocAlternatives({ blocks: para, have: ['prose', 'chart'], jev, agentStep })
    const offered = Object.keys(jev.calls[0].questions.form.options)
    expect(offered).not.toContain('prose'); expect(offered).not.toContain('chart')
    expect(offered).toContain('table')
  })

  it('from a figure, text is one of the forms', async () => {
    const jev = spread({ prose: 0.9 })
    const fig = [{ type: 'figure' as const, kind: 'table' as const, id: 't', body: table }]
    const agentStep = fakeAgent([docWrites({ text: 'Cost a year by vendor: Northbeam 38, Cobalt 52.' })])
    const r = await makeDocAlternatives({ blocks: fig, have: ['table'], spare: true, jev, agentStep })
    expect(r.candidates.map((c) => [c.axis, c.form, c.markdown])).toEqual([['form', 'prose', 'Cost a year by vendor: Northbeam 38, Cobalt 52.']])
  })

  it('a way that drops a figure goes back to its writer once with what it dropped, then is dropped', async () => {
    const jev = spread({ table: 0.9 })
    const lossy = { ...table, table: { ...table.table, rows: [{ cells: ['Northbeam', '38'] }] } }
    const agentStep = fakeAgent([docWrites({ table: lossy }), docWrites({ table: lossy })])
    const r = await makeDocAlternatives({ blocks: para, have: ['prose'], spare: true, jev, agentStep })
    expect(agentStep.calls[1].at(-1)?.content).toMatch(/52|Cobalt/)
    expect(r.candidates).toEqual([])
    expect(r.dropped).toEqual([{ axis: 'form', why: expect.stringMatching(/52|Cobalt/) }])
  })

  it('a figure that fails the doc checks, or text that is not text, is dropped with the reason', async () => {
    const jev = spread({ table: 0.9 })
    const bad = { caption: 'x', table: { columns: [{ label: 'Only' }], rows: [{ cells: ['Northbeam 38 Cobalt 52'] }] } }
    const w = docWrites({ table: bad, spare: '```occam:chart\n{}\n```' }), agentStep = fakeAgent([w, w])
    const r = await makeDocAlternatives({ blocks: para, have: ['prose'], jev, agentStep, repairs: 0 })
    expect(r.candidates).toEqual([])
    expect(r.dropped.map((d) => d.axis)).toEqual(['form', 'depth'])
    expect(r.dropped[0].why).toMatch(/columns/)
    expect(r.dropped[1].why).toMatch(/not text|figure/i)
  })
})
