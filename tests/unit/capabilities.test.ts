import { test, expect } from 'vitest'
import { describe, validate, MENU, MIXED_HALVES } from '@/engine/slides/schema'
import type { Slide, Style, TemplateId } from '@/engine/types'

const frame = (id: TemplateId, style: Style) => ({ template: id, title: 'Title', ...(style === 'pitch' ? { subtitle: 'A claim.' } : {}) })

test('every capability sample validates in the styles it declares', () => {
  for (const id of Object.keys(MENU) as TemplateId[]) for (const style of ['consulting', 'pitch'] as const) {
    for (const cap of MENU[id].capabilities ?? []) {
      if (cap.styles && !cap.styles.includes(style)) continue
      const r = validate({ ...frame(id, style), ...cap.sample } as Slide, style)
      expect(r.errors, `${id} / ${cap.name} / ${style}`).toEqual([])
    }
  }
})

test('guidance only where there is a choice; at most 7 entries; use and avoid one sentence each', () => {
  const withCaps = (Object.keys(MENU) as TemplateId[]).filter((id) => MENU[id].capabilities?.length)
  expect(withCaps.sort()).toEqual(['cards', 'chart', 'diagram', 'image', 'pair', 'steps', 'table', 'team'])
  for (const id of withCaps) {
    const caps = MENU[id].capabilities ?? []
    expect(caps.length, id).toBeLessThanOrEqual(7)
    for (const c of caps) { expect(c.use.split(/\.\s/).length, `${id}/${c.name} use`).toBeLessThanOrEqual(2); expect(c.avoid.split(/\.\s/).length, `${id}/${c.name} avoid`).toBeLessThanOrEqual(2); expect(c.avoid.length).toBeGreaterThan(0) }
  }
})

test('the card carries capabilities and shapes, filtered by style', () => {
  const t = describe('table', 'consulting')
  expect(t.capabilities?.map((c) => c.name)).toContain('Scoring')
  expect(t.shapes?.length).toBe(4)
  expect(describe('pair', 'pitch').shapes?.length).toBe(MIXED_HALVES ? 6 : 1)
  expect(describe('cover', 'consulting').capabilities).toBeUndefined()
  expect(describe('chart', 'consulting').capabilities?.map((c) => c.name)).toEqual(expect.arrayContaining(['Waterfall', 'Ranked', 'Matrix', 'Timeline']))
  expect(describe('table', 'pitch').capabilities?.map((c) => c.name)).not.toContain('Bullets in a cell')
})

test('the table guides the side column (notes or a diagram) and heat shading, still at 7 entries', () => {
  const caps = MENU.table.capabilities ?? []
  expect(caps.length).toBe(7)
  const side = caps.find((c) => c.name === 'Side column: notes or a diagram')
  expect(side?.use).toMatch(/diagramSide/)
  expect(caps.find((c) => c.name === 'Scoring')?.use).toMatch(/shading/)
  expect(caps.map((c) => c.name)).not.toContain('Notes')
  expect(MENU.chart.capabilities?.map((c) => c.name)).toContain('Notes')
})

test('diagram samples draw clean: no warnings in either style', () => {
  for (const style of ['consulting', 'pitch'] as const) for (const cap of MENU.diagram.capabilities ?? []) {
    expect(validate({ ...frame('diagram', style), ...cap.sample } as Slide, style).warnings.filter((w) => w.startsWith('diagram')), `${cap.name} / ${style}`).toEqual([])
  }
})

test('options against criteria: an icon on each criterion, whichever way the table runs (spec 003, T064)', () => {
  const shape = describe('table', 'consulting').shapes?.find((s) => s.content === 'Options against criteria')?.shape ?? ''
  expect(shape).toMatch(/row icons/)
  expect(shape).toMatch(/header icons/)
  const icons = (MENU.table.capabilities ?? []).find((c) => c.name === 'Icons')
  expect(icons?.use).toMatch(/criteri/)
  // Sizes are measured by code (icons above their labels cost a row in the budget); the card says when, not how wide.
  expect(icons?.use).not.toMatch(/characters/)
})

test('a cell note also says why a value is missing (spec 003, T064)', () => {
  const note = (MENU.table.capabilities ?? []).find((c) => c.name === 'Cell note')
  expect(note?.use).toMatch(/not applicable|missing/)
})

test('bullets in a cell: two or more points, never joined by semicolons (spec 003, T064)', () => {
  const bullets = (MENU.table.capabilities ?? []).find((c) => c.name === 'Bullets in a cell')
  expect(bullets?.use).toMatch(/two or more points/)
  expect(bullets?.use).toMatch(/semicolon/)
})
