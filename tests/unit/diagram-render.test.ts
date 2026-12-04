import { describe, expect, test } from 'vitest'
import { diagramHTML } from '@/engine/components/diagram'
import { DIAGRAM_FRAMES } from '@/engine/components/diagram-frames'
import { slideHTML } from '@/engine/slides/render'
import { LANES, LAYERS } from '../fixtures/diagrams'

const ctx = { page: 1, section: 0, kicker: '', footer: 'F' }

describe('diagramHTML', () => {
  test('renders the frame 1:1 with the slot viewBox and its own arrow marker', () => {
    const h = diagramHTML({ svg: LAYERS }, 'diagram', { w: 1664, h: 641 })
    expect(h).toContain('viewBox="0 0 1664 641"')
    expect(h).toContain('width="1664" height="641"')
    expect(h).toMatch(/<marker id="dg-head-[a-z0-9]+"/)
  })

  test('two diagrams get different marker ids, and each link points at its own', () => {
    const a = diagramHTML({ svg: LAYERS }, 'diagram', DIAGRAM_FRAMES.consulting.full), b = diagramHTML({ svg: LANES }, 'diagram', DIAGRAM_FRAMES.consulting.full)
    const id = (h: string) => /<marker id="(dg-head-[a-z0-9]+)"/.exec(h)?.[1]
    expect(id(a)).not.toBe(id(b))
    expect(a).toContain(`marker-end="url(#${id(a)})"`)
    // The two-way link carries a head at both ends; a plain link none.
    expect(a).toContain(`marker-start="url(#${id(a)})"`)
    expect(diagramHTML({ svg: '<path class="link plain" d="M0 0 L10 0"/>' }, 'diagram', { w: 10, h: 10 })).not.toContain('marker-end')
  })

  test('a step draws as a chevron at the middle of its line, with no head', () => {
    const h = diagramHTML({ svg: '<line class="link step" x1="100" y1="40" x2="100" y2="80"/>' }, 'diagram', { w: 200, h: 100 })
    expect(h).toContain('<line class="dg-link dg-step" x1="100" y1="40" x2="100" y2="80"/>')
    expect(h).toContain('<path class="dg-chevron" d="M89 55L100 65L111 55"/>')
    expect(h).not.toContain('marker-end')
    // Sideways, the chevron turns with the line.
    expect(diagramHTML({ svg: '<path class="link step" d="M0 50 L40 50"/>' }, 'diagram', { w: 100, h: 100 })).toContain('d="M15 61L25 50L15 39"')
  })

  test('chips and the outline tone are prefixed like any class', () => {
    const h = diagramHTML({ svg: '<g class="box chip"><rect x="0" y="0" width="90" height="40"/></g><g class="box tone-outline"><rect x="0" y="60" width="90" height="40"/></g><text class="label caps" x="0" y="120">Feeds</text>' }, 'diagram', { w: 100, h: 130 })
    expect(h).toContain('class="dg-box dg-chip"')
    expect(h).toContain('class="dg-box dg-tone-outline"')
    expect(h).toContain('class="dg-label dg-caps"')
  })

  test('classes are prefixed, so slide styles never reach in', () => {
    const h = diagramHTML({ svg: LAYERS }, 'diagram', DIAGRAM_FRAMES.consulting.full)
    expect(h).toContain('class="dg-group dg-tone-focus"')
    expect(h).toContain('class="dg-title"')
    expect(h).not.toMatch(/class="title"/)
  })

  test('editable texts carry their edit path in document order; operators do not', () => {
    const h = diagramHTML({ svg: LAYERS }, 'diagram', DIAGRAM_FRAMES.consulting.full)
    expect(h).toContain('class="dg-title" x="25" y="34" dominant-baseline="central" data-path="diagram.text[0]" data-kind="esc"')
    const op = diagramHTML({ svg: '<text class="op" x="0" y="0">×</text><text class="label" x="20" y="0">Seats</text>' }, 'side', { w: 100, h: 20 })
    expect(op).toContain('<text class="dg-op" x="0" y="0">×</text>')
    expect(op).toContain('data-path="side.text[0]"')
  })

  test('raw input never reaches the page', () => {
    const h = diagramHTML({ svg: '<g class="box"><text x="0" y="0">&lt;b&gt;</text></g><script>x</script>' }, 'diagram', { w: 10, h: 10 })
    expect(h).not.toContain('<script>')
    expect(h).not.toContain('<b>')
    expect(h).toContain('class="diagram"')
  })

  test('a valid label with XML characters renders escaped', () => {
    expect(diagramHTML({ svg: '<text class="label" x="0" y="0">R&amp;D &lt;10%</text>' }, 'diagram', { w: 10, h: 10 })).toContain('>R&amp;D &lt;10%<')
  })

  test('the slide renders a diagram body', () => {
    const h = slideHTML({ template: 'diagram', title: 'T', caption: 'Credit architecture', diagram: { svg: LAYERS } }, ctx, { style: 'consulting', theme: 'ink' })
    expect(h).toContain('class="slide t-diagram v-full')
    expect(h).toContain('class="diagram"')
    // A caption takes its height from the frame.
    expect(h).toContain(`viewBox="0 0 1664 ${DIAGRAM_FRAMES.consulting.full.h - DIAGRAM_FRAMES.consulting.caption}"`)
  })
})
