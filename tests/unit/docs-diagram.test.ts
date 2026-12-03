/* A diagram as a doc figure: it parses from the doc file, validates in the doc's own frame (DIAGRAM_DOC: 1440 wide at
   the doc's text sizes), refuses notes, and renders 1:1 in a frame trimmed to the drawing's height. */
import { describe, expect, test } from 'vitest'
import { parseDoc } from '@/engine/docs/parse'
import { serializeDoc } from '@/engine/docs/serialize'
import { validateDoc } from '@/engine/docs/validate'
import { figureHTML, widthOf } from '@/engine/docs/figure'
import { DIAGRAM_DOC } from '@/engine/components/diagram-frames'
import { describe as card } from '@/engine/slides/schema'
import { DOC_LIMITS } from '@/engine/docs/validate'
import { BLOCK_STARTERS } from '@/engine/starters'
import type { Doc, FigureBlock, FigureBody } from '@/engine/docs/types'
import { DOC_LAYERS, LAYERS } from '../fixtures/diagrams'

const fig = (body: FigureBody): FigureBlock => ({ type: 'figure', kind: 'diagram', id: 'arch', body })
const doc = (body: FigureBody): Doc => ({ title: 'Architecture', blocks: [fig(body)] })
const ok = { caption: 'How credit terms reach the ledger', diagram: { svg: DOC_LAYERS } }

describe('a doc diagram figure', () => {
  test('parses from the doc file and round-trips', () => {
    const file = serializeDoc(doc(ok))
    expect(file).toContain('```occam:diagram {#arch}')
    const { doc: back, errors } = parseDoc(file)
    expect(errors).toEqual([])
    expect(back.blocks[0]).toEqual(fig(ok))
  })

  test('validates clean in the doc frame; a slide-sized drawing is outside it', () => {
    expect(validateDoc(doc(ok))).toEqual({ errors: [], warnings: [] })
    const wide = validateDoc(doc({ ...ok, diagram: { svg: LAYERS } }))
    expect(wide.errors).toEqual([])
    expect(wide.warnings.some((w) => w.startsWith('#arch.diagram: ') && w.includes(`outside the frame (${DIAGRAM_DOC.frame.w}×${DIAGRAM_DOC.frame.h})`)), wide.warnings.join('\n')).toBe(true)
  })

  test('bad svg is an error at diagram.svg', () => {
    const r = validateDoc(doc({ diagram: { svg: '<script>alert(1)</script>' } }))
    expect(r.errors.join(' ')).toContain('#arch.diagram.svg: <script> is not allowed')
  })

  test('refuses notes', () => {
    const r = validateDoc(doc({ ...ok, notes: [{ title: 'Why', text: 'Because' }] } as FigureBody))
    expect(r.errors.some((e) => e.startsWith('#arch.notes: not a field')), r.errors.join('\n')).toBe(true)
    expect(Object.keys(card('diagram', 'consulting', DOC_LIMITS).fields)).not.toContain('notes')
  })

  test('renders 1:1 in the doc frame, trimmed to the drawing, with editable texts and no script', () => {
    const html = figureHTML(fig(ok), 'paper')
    const m = /<svg viewBox="0 0 (\d+) (\d+)" width="(\d+)" height="(\d+)"/.exec(html)
    expect(m?.slice(1).map(Number)).toEqual([1440, 504, 1440, 504])
    expect(html).toContain('k-diagram')
    expect(html).toContain('data-path="diagram.text[0]"')
    expect(html).not.toContain('<script')
    expect(widthOf('diagram', 300)).toBe(DIAGRAM_DOC.frame.w)
    expect(widthOf('diagram', 900)).toBe(DIAGRAM_DOC.frame.w)
  })

  test('the doc card gives the doc frame, not a slide frame', () => {
    const rules = card('diagram', 'consulting', DOC_LIMITS).rules.join('\n')
    expect(rules).toContain(`${DIAGRAM_DOC.frame.w}px wide`)
    expect(rules).toContain(`title ${DIAGRAM_DOC.em.title}px`)
    expect(rules).not.toContain('1664')
    expect(card('diagram', 'consulting').rules.join('\n')).not.toContain(`${DIAGRAM_DOC.frame.w}px wide`)
  })

  test('a diagram block starter is offered and validates', () => {
    const s = BLOCK_STARTERS.find((b) => b.kind === 'diagram')
    expect(s).toBeTruthy()
    expect(validateDoc({ title: 'x', blocks: [{ type: 'figure', kind: 'diagram', id: 'f', body: s?.body ?? {} }] })).toEqual({ errors: [], warnings: [] })
  })
})
