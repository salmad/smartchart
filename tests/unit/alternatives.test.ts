import { describe, expect, it } from 'vitest'
import { STARTERS, starterSlide } from '../../src/engine/starters'
import { add, countOf, dismiss, docAdd, docDismiss, docKeep, docShow, keep, keepCheck, labelFor, listOf, MAX_ALTS, positionOf, selectShown, settleGroups, show, step, type Candidate, type DocCandidate, type Holder, type Meta } from '../../src/engine/alternatives'
import type { Slide, TemplateId } from '../../src/engine/types'
import { parseDoc } from '../../src/engine/docs/parse'
import { serializeDoc } from '../../src/engine/docs/serialize'
import type { Block, Doc } from '../../src/engine/docs/types'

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

/* Docs (spec 003, contracts/doc-format.md): a group's shown way is ordinary blocks; the others are Markdown. */

describe('doc groups', () => {
  const meta = (id: string, label: string, axis: Meta['axis'] = 'form'): Meta => ({ id, axis, label, why: 'w', by: 'Occam', trigger: 'asked', at: 1, warnings: [] })
  const table: Block = { type: 'figure', kind: 'table', id: 'fig_v', body: { table: { columns: [{ label: 'Vendor' }, { label: 'Price' }], rows: [{ cells: ['Northbeam', '£38k'] }] } } }
  const doc: Doc = { title: 'T', blocks: [
    { type: 'paragraph', text: 'Before.' },
    { type: 'alternatives', id: 'g', shown: meta('a_1', 'Paragraph', 'original'), blocks: [{ type: 'paragraph', text: 'Northbeam costs £38k.' }], others: [
      { meta: meta('a_2', 'Table'), markdown: serializeDoc({ title: 'x', blocks: [table] }).split('---\n\n')[1].trim() },
      { meta: meta('a_3', 'Bullets'), markdown: '- Northbeam: £38k' },
    ] },
  ] }
  const groupOf = (d: Doc) => { const g = d.blocks.find((b) => b.type === 'alternatives'); if (g?.type !== 'alternatives') throw new Error('no group'); return g }

  it('show puts the shown blocks into others as Markdown and the chosen Markdown into the group, in one edit', () => {
    const next = docShow(doc, 'g', 'a_2'), g = groupOf(next)
    expect(g.shown.id).toBe('a_2')
    expect(g.blocks).toEqual([table])
    expect(g.others.find((o) => o.meta.id === 'a_1')?.markdown).toBe('Northbeam costs £38k.')
    expect(g.others.map((o) => o.meta.id)).toEqual(['a_1', 'a_3'])
    expect(docShow(next, 'g', 'a_1')).toEqual(doc)
  })

  it('show leaves the doc as it was for an unknown group or way', () => {
    expect(docShow(doc, 'nope', 'a_2')).toBe(doc)
    expect(docShow(doc, 'g', 'a_9')).toBe(doc)
  })

  it('keep removes the markers and leaves the shown blocks in place', () => {
    expect(docKeep(doc, 'g').blocks).toEqual([{ type: 'paragraph', text: 'Before.' }, { type: 'paragraph', text: 'Northbeam costs £38k.' }])
  })

  it('dismiss drops another way; dismissing the shown one shows the next; one left removes the group', () => {
    expect(groupOf(docDismiss(doc, 'g', 'a_3')).others.map((o) => o.meta.id)).toEqual(['a_2'])
    const moved = groupOf(docDismiss(doc, 'g', 'a_1'))
    expect(moved.shown.id).toBe('a_2')
    expect(moved.blocks).toEqual([table])
    expect(moved.others.map((o) => o.meta.id)).toEqual(['a_3'])
    const last = docDismiss(docDismiss(doc, 'g', 'a_3'), 'g', 'a_2')
    expect(last.blocks).toEqual(docKeep(doc, 'g').blocks)
  })

  it('a group whose shown blocks were all deleted counts as dismiss: the next way is shown', () => {
    const emptied: Doc = { ...doc, blocks: doc.blocks.map((b) => (b.type === 'alternatives' ? { ...b, blocks: [] } : b)) }
    const g = groupOf(settleGroups(emptied))
    expect(g.shown.id).toBe('a_2')
    expect(g.blocks).toEqual([table])
    expect(g.others.map((o) => o.meta.id)).toEqual(['a_3'])
    expect(settleGroups(doc)).toBe(doc)
  })

  it('selectShown drops the opener and end, and keeps everything else as written', () => {
    const text = serializeDoc(doc)
    const out = selectShown(text)
    expect(out).not.toMatch(/occam:alternatives|occam:end|a_2/)
    expect(parseDoc(out).doc.blocks).toEqual(docKeep(doc, 'g').blocks)
    const plainText = '---\ntitle: T\n---\n\nNo groups here.\n'
    expect(selectShown(plainText)).toBe(plainText)
  })

  it('selectShown leaves a marker inside a code block alone', () => {
    const text = '---\ntitle: T\n---\n\n````md\n```occam:end {#g}\n```\n````\n'
    expect(selectShown(text)).toBe(text)
  })

  it('keepCheck: all words kept, facts kept with words cut, or what is dropped', () => {
    expect(keepCheck('Northbeam costs £38k a year', '- Northbeam costs **£38k** a year').keeps).toBe('all')
    const facts = keepCheck('Northbeam costs 38 a year', '- Northbeam: 38')
    expect(facts).toEqual({ keeps: 'facts', dropped: expect.arrayContaining(['costs', 'year']) })
    expect(keepCheck('Northbeam costs 38 a year', '- Northbeam').dropped).toContain('38')
  })
})

describe('docAdd', () => {
  const who = { by: 'Occam', trigger: 'asked' as const, at: 5 }
  const cand = (markdown: string, axis: 'form' | 'depth' = 'form'): DocCandidate => ({ axis, form: 'prose', why: 'w', markdown, keeps: { keeps: 'all', dropped: [] }, ...(axis === 'depth' ? { depth: 'spare' as const } : {}) })
  const doc: Doc = { title: 'T', blocks: [{ type: 'paragraph', text: 'A.' }, { type: 'paragraph', text: 'B one.' }, { type: 'paragraph', text: 'B two.' }, { type: 'paragraph', text: 'C.' }] }

  it('wraps a run of blocks in a group: the original shown, the new ways labelled by code', () => {
    const r = docAdd(doc, { from: 1, to: 2, groupId: 'g' }, [cand('- B one\n- B two'), cand('B one, two.', 'depth')], who)
    expect(r.doc.blocks.map((b) => b.type)).toEqual(['paragraph', 'alternatives', 'paragraph'])
    const g = r.doc.blocks[1]
    if (g.type !== 'alternatives') throw new Error('no group')
    expect(g.blocks).toEqual(doc.blocks.slice(1, 3))
    expect([g.shown.label, ...g.others.map((o) => o.meta.label)]).toEqual(['Paragraph', 'List', 'Spare'])
    expect(g.others[0].meta).toMatchObject({ id: 'a_2', by: 'Occam', keeps: { keeps: 'all' } })
  })

  it('adds to a group already there, refusing a repeat and any past 4', () => {
    const one = docAdd(doc, { from: 1, to: 1, groupId: 'g' }, [cand('x.'), cand('y.')], who).doc
    const r = docAdd(one, { from: 1, to: 1, groupId: 'other' }, [cand('x.'), cand('z.'), cand('w.')], who)
    expect(r.groupId).toBe('g')
    expect(r.added.map((m) => m.id)).toEqual(['a_4'])
    expect(r.refused.map((x) => x.reason)).toEqual([expect.stringMatching(/same as/), expect.stringMatching(/4 ways/)])
  })

  it('changes nothing when every way is refused', () => {
    expect(docAdd(doc, { from: 0, to: 0, groupId: 'g' }, [cand('A.')], who).doc).toBe(doc)
  })
})
