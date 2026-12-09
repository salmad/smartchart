import { describe, expect, it } from 'vitest'
import { STARTERS, starterSlide } from '../../src/engine/starters'
import { add, countOf, dismiss, keep, labelFor, listOf, MAX_ALTS, positionOf, show, step, type Candidate, type Holder } from '../../src/engine/alternatives'
import type { Slide, TemplateId } from '../../src/engine/types'

const slideOf = (t: TemplateId): Slide => {
  const s = STARTERS.find((x) => x.consulting.template === t)
  if (!s) throw new Error(`no starter for ${t}`)
  return starterSlide(s, 'consulting')
}
const chart = slideOf('chart'), table = slideOf('table'), number = slideOf('number')
const fuller: Slide = { ...chart, title: `${chart.title} (fuller)` }
const ctx = { by: 'Occam', trigger: 'asked' as const, at: 1000 }
const form = (slide: Slide, why = 'same figures, ranked'): Candidate => ({ axis: 'form', why, slide })

describe('labels', () => {
  it('form takes the template menu name; depth says fuller or spare', () => {
    expect(labelFor('form', 'table')).toBe('Table')
    expect(labelFor('original', 'chart')).toBe('Chart')
    expect(labelFor('depth', 'chart', 'fuller')).toBe('Chart · fuller')
    expect(labelFor('depth', 'chart', 'spare')).toBe('Spare')
  })
})

describe('add', () => {
  it('creates alternatives with the original first, and labels set by code', () => {
    const r = add({ slide: chart }, [form(table), { axis: 'depth', depth: 'fuller', why: 'marks the growth', slide: fuller }], ctx)
    expect(r.refused).toEqual([])
    expect(countOf(r.holder)).toBe(3)
    expect(r.holder.slide).toBe(chart)
    const list = listOf(r.holder)
    expect(list.map((m) => m.label)).toEqual(['Chart', 'Table', 'Chart · fuller'])
    expect(list[0].axis).toBe('original')
    expect(list.every((m) => /^a_\w+$/.test(m.id))).toBe(true)
    expect(new Set(list.map((m) => m.id)).size).toBe(3)
    expect(list[1]).toMatchObject({ why: 'same figures, ranked', by: 'Occam', trigger: 'asked', at: 1000, warnings: [] })
    expect(positionOf(r.holder)).toBe(1)
  })
  it('caps why at 120 characters and keeps the label within 40', () => {
    const r = add({ slide: chart }, [form(table, 'x'.repeat(300))], ctx)
    const m = listOf(r.holder)[1]
    expect(m.why.length).toBeLessThanOrEqual(120)
    expect(m.label.length).toBeLessThanOrEqual(40)
  })
  it('refuses past four in all, and duplicates of what is already there', () => {
    const r = add({ slide: chart }, [form(table), form(number), form(chart), form(table), { axis: 'depth', depth: 'fuller', why: 'w', slide: fuller }], ctx)
    expect(countOf(r.holder)).toBe(MAX_ALTS)
    expect(r.refused.map((x) => x.reason)).toEqual(['same as one already there', 'same as one already there'])
    const again = add(r.holder, [form({ ...table, title: 'New' })], ctx)
    expect(again.refused[0].reason).toMatch(/4/)
    expect(countOf(again.holder)).toBe(4)
  })
  it('refuses cover, section and agenda slides, and never turns a slide into one', () => {
    const cover = slideOf('cover')
    expect(add({ slide: cover }, [form(table)], ctx).refused[0].reason).toMatch(/cover/i)
    const r = add({ slide: chart }, [form(cover)], ctx)
    expect(r.refused).toHaveLength(1)
    expect(r.holder.alts).toBeUndefined()
  })
})

describe('show, keep, dismiss', () => {
  const three = (): Holder => add({ slide: chart }, [form(table), form(number)], ctx).holder
  it('show swaps the slide in place and keeps the order', () => {
    const h = three(), [, t] = listOf(h)
    const s = show(h, t.id)
    expect(s.slide).toBe(table)
    expect(positionOf(s)).toBe(2)
    expect(listOf(s).map((m) => m.label)).toEqual(['Chart', 'Table', 'Number'])
    expect(step(s, 1).slide).toBe(number)
    expect(step(step(s, 1), 1).slide).toBe(number)
    expect(step(h, -1)).toBe(h)
  })
  it('keep makes the shown one the slide and removes the rest', () => {
    const h = step(three(), 1), k = keep(h)
    expect(k.slide).toBe(table)
    expect(k.alts).toBeUndefined()
    expect('alts' in k).toBe(false)
  })
  it('dismiss removes one; the next is shown when the shown one goes; one left settles it', () => {
    const h = three(), [orig, t, n] = listOf(h)
    const a = dismiss(h, t.id)
    expect(countOf(a)).toBe(2)
    expect(a.slide).toBe(chart)
    const b = dismiss(show(h, n.id), n.id)
    expect(b.slide).toBe(table)
    const c = dismiss(dismiss(h, orig.id), t.id)
    expect(c.slide).toBe(number)
    expect(c.alts).toBeUndefined()
  })
  it('an edit to the shown slide leaves the others as they were', () => {
    const h = three(), edited = { ...h, slide: { ...h.slide, title: 'Edited' } }
    expect(edited.alts?.others).toEqual(h.alts?.others)
    expect(show(edited, listOf(h)[1].id).alts?.others.find((o) => o.meta.axis === 'original')?.slide.title).toBe('Edited')
  })
})
