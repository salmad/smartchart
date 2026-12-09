import { describe, expect, it } from 'vitest'
import { checkInput } from '../../src/engine/tools/input'
import { dataFromDoc, docFromData, insertIndex, slideAt, storylineRows } from '../../src/engine/tools/doc'
import { estimate } from '../../src/engine/tools/estimate'
import { writeSlide } from '../../src/engine/tools/write'
import { STARTERS, starterSlide } from '../../src/engine/starters'
import { fakeJev } from './fakes'
import { ctxFor } from './tool-ctx'

const schema = { type: 'object', additionalProperties: false, required: ['deckId'], properties: {
  deckId: { type: 'string' }, on: { type: 'boolean' }, style: { type: 'string', enum: ['consulting', 'pitch'] },
  set: { type: 'object', additionalProperties: true } } }

describe('checkInput', () => {
  it('accepts a good input', () => expect(checkInput(schema, { deckId: 'd', on: true, set: { 'a[0]': 1 } })).toEqual([]))
  it('names missing, extra, wrong type and enum', () => {
    expect(checkInput(schema, { on: 'yes', style: 'fancy', extra: 1 })).toEqual([
      'deckId: required', 'on: must be a boolean', 'style: must be one of consulting, pitch', 'extra: not a known field (known: deckId, on, style, set)'])
  })
  it('says when an object came as JSON text', () => {
    expect(checkInput(schema, { deckId: 'd', set: '{"a":1}' })).toEqual(['set: must be an object, not JSON text: pass the object itself'])
  })
})

describe('deck document', () => {
  const slide = starterSlide(STARTERS[0], 'consulting')
  const data = { style: 'consulting', theme: 'ink', accent: null, current: 0, updated: 5,
    items: [{ id: 's_a', slide, status: 'ok', errors: [], warnings: [], checks: [] }], history: [], working: [] }
  it('round-trips the app’s saved data', () => {
    const doc = docFromData('d_1', 'Deck', data)
    expect(doc.slides[0]).toMatchObject({ id: 's_a', issues: [] })
    const saved = dataFromDoc(doc, data)
    expect(saved).toMatchObject({ current: 0, items: [{ id: 's_a', status: 'ok', errors: [] }] })
    expect(saved).not.toHaveProperty('theme')
    expect(saved).not.toHaveProperty('accent')
  })
  it('storyline and lookups', () => {
    const doc = docFromData('d_1', 'Deck', data)
    expect(storylineRows(doc)[0]).toMatchObject({ slideId: 's_a', n: 1 })
    expect(() => slideAt(doc, 's_zz')).toThrow(/valid ids: s_a/)
    expect(insertIndex(doc, 'start')).toBe(0)
    expect(insertIndex(doc, 's_a')).toBe(1)
    expect(insertIndex(doc, undefined)).toBe(1)
  })
})

describe('estimate and write', () => {
  it('estimates title lines from characters', () => {
    const m = estimate('consulting')({ template: 'chart', title: 'x'.repeat(100) } as never)
    expect(m.lines).toBe(2)
    expect(m.issues).toEqual([])
  })
  it('writeSlide runs the write path and splits rule checks from warnings', async () => {
    const ctx = ctxFor({ jev: fakeJev() })
    const w = await writeSlide(ctx, starterSlide(STARTERS[0], 'consulting'), 'make it')
    expect(w.slide.template).toBe(STARTERS[0].consulting.template)
    expect(w.warnings.every((x) => !/^R\d+:/.test(x))).toBe(true)
  })
  it('writeSlide refuses unknown templates and bad shapes with the fix', async () => {
    const ctx = ctxFor({ jev: fakeJev() })
    await expect(writeSlide(ctx, { template: 'gauge', title: 'x' }, '')).rejects.toMatchObject({ code: 'bad_input' })
    await expect(writeSlide(ctx, { template: 'chart' }, '')).rejects.toMatchObject({ code: 'bad_input' })
  })
})

describe('deck document with alternatives', () => {
  const slide = starterSlide(STARTERS[0], 'consulting'), other = { ...slide, title: 'Another way' }
  const alts = { shown: { id: 'a_1', axis: 'original' as const, label: 'Chart', why: 'w', by: 'You', trigger: 'asked' as const, at: 1, warnings: [] },
    others: [{ meta: { id: 'a_2', axis: 'form' as const, label: 'Table', why: 'w', by: 'Occam', trigger: 'asked' as const, at: 1, warnings: [] }, slide: other }] }
  const data = { style: 'consulting', items: [{ id: 's_a', slide, status: 'ok', errors: [], warnings: [], checks: [], alts }, { id: 's_b', slide, status: 'ok', errors: [], warnings: [], checks: [] }] }
  it('carries alternatives through the MCP projection and back', () => {
    const doc = docFromData('d_1', 'Deck', data)
    expect(doc.slides[0].alts).toEqual(alts)
    expect(doc.slides[1]).not.toHaveProperty('alts')
    const saved = dataFromDoc(doc, data) as { items: { alts?: unknown }[] }
    expect(saved.items[0].alts).toEqual(alts)
    expect(saved.items[1]).not.toHaveProperty('alts')
  })
  it('a tool edit to the slide changes only the shown alternative', () => {
    const doc = docFromData('d_1', 'Deck', data), { item, index } = slideAt(doc, 's_a')
    doc.slides[index] = { ...item, slide: { ...item.slide, title: 'Edited' } }
    const saved = dataFromDoc(doc, data) as { items: { slide: { title: string }; alts?: typeof alts }[] }
    expect(saved.items[0].slide.title).toBe('Edited')
    expect(saved.items[0].alts?.others[0].slide.title).toBe('Another way')
  })
})
