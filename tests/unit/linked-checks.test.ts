/* The linked-figure checks (contracts/check-messages.md): L1 the figures changed, L2 a write edited linked data, L3
   Recalculate dropped marks. L1 and L3 read what the figure or slide stores; L2 comes back from the write. (tasks.md T048, T052) */
import { describe, expect, it } from 'vitest'
import { checkDoc } from '../../src/engine/docs/checks'
import { dismissReport, guardDocLinks } from '../../src/engine/docs/links'
import type { Doc, FigureBlock } from '../../src/engine/docs/types'
import { judgmentChecks, ruleChecks } from '../../src/engine/agent/checks'
import type { JevFn } from '../../src/engine/agent/llm'
import { guardSlideLinks } from '../../src/engine/slides/links'
import type { Slide } from '../../src/engine/types'

const from = (more: object = {}) => ({ table: 'rm_1', pivot: 'pv_1', form: 'chart' as const, at: '2026-12-03T09:00:00.000Z', ...more })
const chart = (values: number[], extra: object = {}): FigureBlock => ({
  type: 'figure', kind: 'chart', id: 'pipeline',
  body: { caption: 'Pipeline doubled to £3.0m', source: 'CRM', chart: { kind: 'bars', categories: ['Intro', 'DD'], series: [{ name: 'Cheque', values, mark: 'auto' }], stacking: 'auto', format: '£{v}m' }, ...extra },
})
const doc = (...blocks: FigureBlock[]): Doc => ({ title: 'Investor update', blocks })
const linkChecks = async (d: Doc) => (await checkDoc(d)).filter((c) => /^L/.test(c.id))

describe('L1 and L3 on a doc figure', () => {
  it('L1 lists what changed and asks about the caption and the text around it', async () => {
    const d = doc(chart([1, 2], { from: from({ changed: [{ label: 'Intro', from: '£0.8m', to: '£1.0m' }, { label: 'DD', from: '£1.5m', to: '£2.0m' }], more: 3 }) }))
    expect(await linkChecks(d)).toEqual([{ blockId: 'pipeline', id: 'L1', ok: false, msg: 'The figures changed when recalculated: Intro £0.8m → £1.0m, DD £1.5m → £2.0m, and 3 more. Check the caption and the text around it.' }])
  })

  it('L3 names the marks Recalculate removed', async () => {
    const d = doc(chart([1, 2], { from: from({ dropped: ['the highlight on Seed', 'the annotation from FY24'] }) }))
    expect(await linkChecks(d)).toEqual([{ blockId: 'pipeline', id: 'L3', ok: false, msg: 'Recalculate removed the highlight on Seed and the annotation from FY24: their category is no longer in the data.' }])
  })

  it('nothing for a link with no report, or no link', async () => {
    expect(await linkChecks(doc(chart([1, 2], { from: from() })))).toEqual([])
    expect(await linkChecks(doc(chart([1, 2])))).toEqual([])
  })

  it('R11 reads the figure, not the old values in from.changed', async () => {
    // The caption names £3.0m; only the link's report still has it. R11 must say so.
    const d = doc(chart([1, 2.5], { from: from({ changed: [{ label: 'DD', from: '£3.0m', to: '£2.5m' }] }) }))
    const r11 = (await checkDoc(d)).find((c) => c.id === 'R11')
    expect(r11?.ok).toBe(false)
  })
})

describe('writes to a linked figure', () => {
  const linked = chart([1, 2], { from: from({ changed: [{ label: 'DD', from: '£1.5m', to: '£2.0m' }], dropped: ['the highlight on Seed'] }) })

  it('L2: a write that changes the linked data keeps the link and warns', () => {
    const edited: FigureBlock = { ...linked, body: { ...linked.body, chart: { ...linked.body.chart, series: [{ name: 'Cheque', values: [1, 9], mark: 'auto' }] } } }
    const g = guardDocLinks(doc(linked), doc(edited), () => ['Investors', 'Pipeline by stage'])
    expect(g).toEqual({ doc: doc(edited), warnings: ['#pipeline: Linked to Investors · Pipeline by stage: Recalculate will replace this edit. Unlink to keep it.'] })
  })

  it('a caption edit clears the report (changed, more, dropped); other edits keep it', () => {
    const captioned: FigureBlock = { ...linked, body: { ...linked.body, caption: 'Pipeline reached £2.0m' } }
    const g = guardDocLinks(doc(linked), doc(captioned))
    expect('doc' in g && (g.doc.blocks[0] as FigureBlock).body.from).toEqual(from())
    const sourced: FigureBlock = { ...linked, body: { ...linked.body, source: 'Investors CRM' } }
    const k = guardDocLinks(doc(linked), doc(sourced))
    expect('doc' in k && (k.doc.blocks[0] as FigureBlock).body.from).toEqual(linked.body.from)
    expect('doc' in k && k.warnings).toEqual([])
  })
})

describe('relinked: a hand edit in the figure editor keeps the link', () => {
  it('puts the link back; clears its report when the caption changed', async () => {
    const { relinked } = await import('../../src/engine/linked')
    const before = { caption: 'Pipeline', from: from({ changed: [{ label: 'DD', from: '£1m', to: '£2m' }] }) }
    expect(relinked(before, { caption: 'Pipeline', source: 'CRM' })).toEqual({ caption: 'Pipeline', source: 'CRM', from: before.from })
    expect(relinked(before, { caption: 'Pipeline grew' })).toEqual({ caption: 'Pipeline grew', from: from() })
    expect(relinked({ caption: 'x' }, { caption: 'y' })).toEqual({ caption: 'y' })
  })
})

describe('dismissReport', () => {
  it('clears what changed and what was dropped, keeps the link, and the checks go; null when there is nothing to clear', async () => {
    const d = doc(chart([1, 2], { from: from({ changed: [{ label: 'Intro', from: '£0.8m', to: '£1.0m' }], more: 2, dropped: ['the note on Seed'] }) }))
    const next = dismissReport(d, 'pipeline')
    expect(next?.blocks[0]).toMatchObject({ body: { from: from() } })
    expect((next?.blocks[0] as FigureBlock).body.from).toEqual(from())
    expect(await linkChecks(next ?? d)).toEqual([])
    // The guard lets it through: removing a report is allowed.
    expect(guardDocLinks(d, next ?? d)).toMatchObject({ warnings: [] })
    expect(dismissReport(next ?? d, 'pipeline')).toBeNull()
    expect(dismissReport(d, 'nope')).toBeNull()
  })
})

// ── Slides (tasks.md T052) ──

describe('L1 and L3 on a slide', () => {
  const slideFrom = (form: 'chart' | 'table' | 'number', more: object = {}) => ({ ...from(more), form })
  const changed = [{ label: 'Intro', from: '£0.8m', to: '£1.8m' }]
  const chartSlide = (extra: object = {}): Slide => ({
    template: 'chart', title: 'Pipeline [[doubled]] to £3.3m in November', subtitle: 'Pipeline grew to £3.3m', source: 'Investors',
    chart: { kind: 'bars', categories: ['Intro', 'DD'], series: [{ name: 'Cheque', values: [1.8, 1.5], mark: 'bar' }], format: '£{v}m', highlight: { series: 0, index: 0 } }, ...extra,
  } as Slide)
  const linkIds = (checks: { id: string }[]) => checks.filter((c) => /^L/.test(c.id))

  it('consulting asks about the title, pitch about the subtitle, a number slide about its caption', () => {
    const s = chartSlide({ from: slideFrom('chart', { changed }) })
    const msg = 'The figures changed when recalculated: Intro £0.8m → £1.8m.'
    expect(linkIds(ruleChecks(s, 'consulting', 1))).toEqual([{ id: 'L1', ok: false, msg: `${msg} Check the title still holds.` }])
    expect(linkIds(ruleChecks(s, 'pitch', 1))).toEqual([{ id: 'L1', ok: false, msg: `${msg} Check the subtitle still holds.` }])
    const n: Slide = { template: 'number', title: '', number: { value: '£3.8m', caption: 'Open pipeline' }, source: 'Investors', from: slideFrom('number', { changed: [{ label: 'Open pipeline', from: '£2.8m', to: '£3.8m' }] }) } as Slide
    expect(linkIds(ruleChecks(n, 'consulting', 0))).toEqual([{ id: 'L1', ok: false, msg: 'The figures changed when recalculated: Open pipeline £2.8m → £3.8m. Check the caption still holds.' }])
  })

  it('L3 names the marks Recalculate removed; nothing with no report or no link', () => {
    expect(linkIds(ruleChecks(chartSlide({ from: slideFrom('chart', { dropped: ['the highlight on Seed'] }) }), 'consulting', 1)))
      .toEqual([{ id: 'L3', ok: false, msg: 'Recalculate removed the highlight on Seed: its category is no longer in the data.' }])
    expect(linkIds(ruleChecks(chartSlide({ from: slideFrom('chart') }), 'consulting', 1))).toEqual([])
    expect(linkIds(ruleChecks(chartSlide(), 'consulting', 1))).toEqual([])
  })

  it('R11 reads the slide, not the old values in from.changed', () => {
    // The title names £3.0m; only the link's report still has it.
    const s = chartSlide({ title: 'Pipeline [[doubled]] to £3.0m in November', from: slideFrom('chart', { changed: [{ label: 'DD', from: '£3.0m', to: '£1.5m' }] }) })
    expect(ruleChecks(s, 'consulting', 1).find((c) => c.id === 'R11')?.ok).toBe(false)
  })

  it('the judgment checks never see the old values either', async () => {
    let asked = ''
    const jev = (async (prompt: string) => { asked = prompt; return { _ms: 0 } }) as unknown as JevFn
    await judgmentChecks(chartSlide({ from: slideFrom('chart', { changed: [{ label: 'DD', from: '£9.9m', to: '£1.5m' }] }) }), 'consulting', jev)
    expect(asked).toContain('Pipeline')
    expect(asked).not.toContain('9.9')
  })
})

describe('writes to a linked slide', () => {
  const linkedSlide = (extra: object = {}): Slide => ({
    template: 'chart', title: 'Pipeline grew to £3.3m', subtitle: 'In November', takeaway: 'DD is the bulk', source: 'Investors',
    chart: { kind: 'bars', categories: ['Intro', 'DD'], series: [{ name: 'Cheque', values: [1.8, 1.5], mark: 'bar' }], format: '£{v}m' },
    from: { ...from({ changed: [{ label: 'Intro', from: '£0.8m', to: '£1.8m' }], dropped: ['the highlight on Seed'] }), form: 'chart' }, ...extra,
  } as Slide)
  const items = (s: Slide) => [{ id: 's_1', slide: s }]

  it('a title, subtitle or takeaway edit clears the report; other edits keep it', () => {
    for (const edit of [{ title: 'Pipeline reached £3.3m' }, { subtitle: 'In late November' }, { takeaway: 'DD carries it' }]) {
      const g = guardSlideLinks(items(linkedSlide()), items(linkedSlide(edit)))
      expect('slides' in g && g.slides[0].slide.from).toEqual({ ...from(), form: 'chart' })
    }
    const k = guardSlideLinks(items(linkedSlide()), items(linkedSlide({ source: 'Investors CRM' })))
    expect('slides' in k && k.slides[0].slide.from).toEqual(linkedSlide().from)
    expect('slides' in k && k.warnings).toEqual([])
  })

  it("a number slide's caption edit clears it too", () => {
    const n = (caption: string): Slide => ({ template: 'number', title: '', number: { value: '£3.8m', caption }, from: { ...from({ changed: [{ label: 'Open pipeline', from: '£2.8m', to: '£3.8m' }] }), form: 'number' } } as Slide)
    const g = guardSlideLinks(items(n('Open pipeline')), items(n('Open pipeline, up a third')))
    expect('slides' in g && g.slides[0].slide.from).toEqual({ ...from(), form: 'number' })
  })

  it('L2: an edit to the linked data warns; a link is never added or altered', () => {
    const edited = linkedSlide({ chart: { ...linkedSlide().chart, series: [{ name: 'Cheque', values: [1.8, 9], mark: 'bar' }] } })
    expect(guardSlideLinks(items(linkedSlide()), items(edited), () => ['Investors', 'Pipeline by stage']))
      .toMatchObject({ warnings: ['s_1: Linked to Investors · Pipeline by stage: Recalculate will replace this edit. Unlink to keep it.'] })
    const plain = linkedSlide({ from: undefined })
    expect(guardSlideLinks(items(plain), items(linkedSlide()))).toEqual({ refused: 'Use recalculate with from to link a figure.' })
    expect(guardSlideLinks(items(linkedSlide()), items(linkedSlide({ from: { ...linkedSlide().from, pivot: 'pv_2' } })))).toEqual({ refused: 'Use recalculate with from to link a figure.' })
    // Unlink: allowed, silently.
    expect(guardSlideLinks(items(linkedSlide()), items(plain))).toEqual({ slides: items(plain), warnings: [] })
  })
})
