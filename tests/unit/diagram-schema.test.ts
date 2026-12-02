import { describe, expect, test } from 'vitest'
import { MENU, PICKING_GUIDE, describe as card, validate } from '@/engine/slides/schema'
import { DIAGRAM_FRAMES, frameOf } from '@/engine/components/diagram-frames'
import { ENGINE, LAYERS } from '../fixtures/diagrams'

const title = 'Credit decisions hand proposed terms to one system that posts to the ledger'

describe('the diagram template', () => {
  test('a diagram slide validates; bad svg is an error at diagram.svg', () => {
    expect(validate({ template: 'diagram', title, diagram: { svg: LAYERS } }, 'consulting')).toEqual({ errors: [], warnings: [] })
    const bad = validate({ template: 'diagram', title, diagram: { svg: '<script/>' } }, 'consulting')
    expect(bad.errors.join(' ')).toContain('diagram.svg: <script> is not allowed')
    expect(validate({ template: 'diagram', title }, 'consulting').errors.join(' ')).toContain('diagram: required')
    expect(validate({ template: 'diagram', title, diagram: { svg: LAYERS, colour: 'red' } }, 'consulting').errors.join(' ')).toContain('diagram.colour')
  })

  test('geometry problems are warnings prefixed "diagram: ", not errors', () => {
    const v = validate({ template: 'diagram', title, diagram: { svg: ENGINE } }, 'consulting')
    expect(v.errors).toEqual([])
    expect(v.warnings).toContain("diagram: link from 'Offer' crosses group 'Underwriting engine'")
  })

  test('the frame shrinks with a caption and a takeaway, and the checks use it', () => {
    const f = DIAGRAM_FRAMES.consulting
    expect(frameOf({ template: 'diagram' }, 'consulting')).toEqual(f.full)
    expect(frameOf({ template: 'diagram', caption: 'C', takeaway: 'T' }, 'consulting')).toEqual({ w: f.full.w, h: f.full.h - f.caption - f.takeaway })
    // LAYERS ends at y 546: clean in the full consulting frame, partly outside once a caption and a takeaway take 179px.
    const v = validate({ template: 'diagram', title, caption: 'Credit architecture', takeaway: 'One system owns the terms.', diagram: { svg: LAYERS } }, 'consulting')
    expect(v.warnings.some((w) => w.startsWith('diagram: ') && w.includes('outside the frame (1664×462)'))).toBe(true)
  })

  test('the card offers the diagram with the exhibit furniture', () => {
    expect(MENU.diagram.summary).toBe('A diagram: boxes, groups and the links between them.')
    expect(Object.keys(card('diagram', 'consulting').fields)).toEqual(expect.arrayContaining(['diagram', 'caption', 'takeaway', 'source', 'footnote']))
    expect(MENU.diagram.variant({ template: 'diagram', title })).toBe('full')
  })

  test('the picking guide routes how-things-connect to diagram; the picture no longer claims diagrams', () => {
    expect(PICKING_GUIDE.find(([, id]) => id === 'diagram')?.[0]).toMatch(/architecture.*workflow.*driver tree/)
    expect(PICKING_GUIDE.find(([, id]) => id === 'image')?.[0]).not.toMatch(/diagram/)
    expect(MENU.image.use).toContain('A diagram of boxes and links: diagram.')
  })
})

test('autofix leaves a diagram\'s SVG as written', async () => {
  const { autofix } = await import('@/engine/agent/autofix')
  const s = { template: 'diagram', title, diagram: { svg: LAYERS } }
  expect(autofix(s, 'consulting').slide.diagram?.svg).toBe(LAYERS)
})
