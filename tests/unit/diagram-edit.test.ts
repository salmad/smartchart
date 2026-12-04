import { describe, expect, test } from 'vitest'
import { diagramText, diagramTexts, parseDiagram, setDiagramText, textOf, type SvgNode } from '@/engine/components/diagram-svg'
import { applyPatch } from '@/engine/agent/patch'
import { getAt } from '@/engine/slides/edit'
import { validate } from '@/engine/slides/schema'
import type { Slide } from '@/engine/types'
import { LAYERS } from '../fixtures/diagrams'

const title = 'Credit decisions hand proposed terms to one system that posts to the ledger'
const slide = (svg = LAYERS): Slide => ({ template: 'diagram', title, diagram: { svg } })
const nodesOf = (svg: string) => parseDiagram(svg).nodes

/** The tree with every editable text emptied: what must not change when a label is edited. */
function geometry(svg: string): SvgNode[] {
  const nodes = nodesOf(svg)
  for (const t of diagramTexts(nodes)) t.children = []
  return nodes
}

describe('setDiagramText', () => {
  test('changes one text and nothing else', () => {
    const out = setDiagramText(LAYERS, 1, 'Credit drawdown')
    expect(out).not.toBeNull()
    const before = diagramTexts(nodesOf(LAYERS)).map(textOf), after = diagramTexts(nodesOf(out ?? '')).map(textOf)
    expect(after[1]).toBe('Credit drawdown')
    expect(after.filter((_, i) => i !== 1)).toEqual(before.filter((_, i) => i !== 1))
    expect(geometry(out ?? '')).toEqual(geometry(LAYERS))
  })

  test('out of range, a negative index or invalid svg gives null', () => {
    const n = diagramTexts(nodesOf(LAYERS)).length
    expect(setDiagramText(LAYERS, n, 'x')).toBeNull()
    expect(setDiagramText(LAYERS, -1, 'x')).toBeNull()
    expect(setDiagramText('<script/>', 0, 'x')).toBeNull()
  })

  test('characters that need escaping round-trip', () => {
    const out = setDiagramText(LAYERS, 0, 'a < b & "c"') ?? ''
    expect(parseDiagram(out).errors).toEqual([])
    expect(diagramText(out, 0)).toBe('a < b & "c"')
  })

  test('operators are not editable texts', () => {
    const svg = '<g class="box"><rect x="0" y="0" width="200" height="60"/><text class="title" x="10" y="30">Profit</text></g><text class="op" x="220" y="30">×</text><text class="label" x="260" y="30">Driver</text>'
    expect(diagramTexts(nodesOf(svg)).map(textOf)).toEqual(['Profit', 'Driver'])
    expect(diagramText(setDiagramText(svg, 1, 'Seats') ?? '', 1)).toBe('Seats')
  })
})

describe('diagram.text[i] as a path', () => {
  test('applyPatch writes through to the svg and getAt reads it back', () => {
    const r = applyPatch(slide(), { 'diagram.text[0]': 'New' })
    expect(r.errors).toBeUndefined()
    expect(getAt(r.slide as Slide, 'diagram.text[0]')).toBe('New')
    expect(diagramText(r.slide?.diagram?.svg ?? '', 0)).toBe('New')
    expect(Object.keys(r.slide?.diagram ?? {})).toEqual(['svg'])
    expect(getAt(slide(), 'diagram.text[0]')).toBe(diagramText(LAYERS, 0))
  })

  test('out of range, removal and a non-string are refused', () => {
    const n = diagramTexts(nodesOf(LAYERS)).length
    expect(applyPatch(slide(), { [`diagram.text[${n}]`]: 'x' }).errors?.[0]).toContain(`the diagram has ${n} texts (0–${n - 1})`)
    expect(applyPatch(slide(), { 'diagram.text[0]': null }).errors?.[0]).toContain('redraw')
    expect(applyPatch(slide(), { 'diagram.text[0]': 3 }).errors?.[0]).toContain('text')
    expect(getAt(slide(), `diagram.text[${n}]`)).toBeUndefined()
  })

  test('a longer label is applied and its overflow reported', () => {
    const r = applyPatch(slide(), { 'diagram.text[1]': 'A much longer box title than this box can hold on one line' })
    expect(r.errors).toBeUndefined()
    const v = validate(r.slide as Slide, 'consulting')
    expect(v.errors).toEqual([])
    expect(v.warnings.some((w) => w.startsWith("diagram: box 'A much longer box title") && w.includes('text runs'))).toBe(true)
  })
})
