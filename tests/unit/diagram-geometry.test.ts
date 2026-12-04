import { describe, expect, test } from 'vitest'
import { parseDiagram } from '@/engine/components/diagram-svg'
import { DIAGRAM_LIMITS, diagramChecks, readGeometry } from '@/engine/components/diagram-geometry'
import { DIAGRAM_EM, DIAGRAM_FRAMES } from '@/engine/components/diagram-frames'
import { ENGINE, LANES, LAYERS, TREE } from '../fixtures/diagrams'

const F = DIAGRAM_FRAMES.consulting
const geo = (svg: string, style: 'consulting' | 'pitch' = 'consulting') => readGeometry(parseDiagram(svg).nodes, DIAGRAM_EM[style])
const checks = (svg: string) => diagramChecks(geo(svg), F.full)
const box = (x: number, y: number, w: number, h: number, name: string, cls = '') =>
  `<g class="box${cls}"><rect x="${x}" y="${y}" width="${w}" height="${h}"/><text class="title" x="${x + 16}" y="${y + h / 2}" dominant-baseline="central">${name}</text></g>`

describe('readGeometry', () => {
  test('reads shapes, links and labels from LAYERS', () => {
    const g = geo(LAYERS)
    expect(g.shapes.filter((s) => s.kind === 'box')).toHaveLength(8)
    expect(g.shapes.filter((s) => s.kind === 'group').map((s) => s.name)).toEqual(['Credit decisioning and origination', 'Credit management system', 'Generic ledger core'])
    expect(g.links).toHaveLength(2)
    expect(g.links[1].both).toBe(true)
    const underwriting = g.shapes.find((s) => s.name === 'Underwriting')
    expect(g.shapes[underwriting?.parent ?? -1]?.name).toBe('Credit decisioning and origination')
  })

  test('translate moves what it holds', () => {
    const g = geo(`<g transform="translate(100, 50)">${box(0, 0, 200, 60, 'A')}</g>`)
    expect(g.shapes[0].rect).toEqual({ x: 100, y: 50, w: 200, h: 60 })
  })
})

describe('diagramChecks', () => {
  test('the three clean examples pass', () => {
    for (const svg of [LAYERS, LANES, TREE]) expect(checks(svg)).toEqual([])
  })

  test('LAYERS is clean in the pitch frame at pitch sizes too', () => {
    expect(diagramChecks(geo(LAYERS, 'pitch'), DIAGRAM_FRAMES.pitch.full)).toEqual([])
  })

  test('a link through a frame it does not start or end on is reported', () => {
    const out = checks(ENGINE)
    expect(out.join(' ')).toMatch(/link from 'Offer' crosses group 'Underwriting engine'/)
    expect(out).toHaveLength(1)
  })

  test('a link through a box is reported by name', () => {
    const svg = box(0, 0, 200, 60, 'A') + box(300, 0, 200, 60, 'B') + box(600, 0, 200, 60, 'C') + '<path class="link" d="M200 30 L600 30"/>'
    expect(checks(svg)).toContain("link from 'A' crosses box 'B'")
  })

  test('overlapping boxes are reported by name', () => {
    const svg = box(0, 0, 200, 50, 'A') + box(150, 10, 200, 50, 'B')
    expect(checks(svg)).toContain("box 'A' overlaps box 'B'")
  })

  test('a box inside its group is fine; one across the group edge is not', () => {
    const inside = `<g class="group"><rect x="0" y="0" width="600" height="200"/><text class="title" x="24" y="30" dominant-baseline="central">G</text></g>${box(20, 60, 200, 60, 'A')}`
    expect(checks(inside)).toEqual([])
    const across = `<g class="group"><rect x="0" y="0" width="600" height="200"/><text class="title" x="24" y="30" dominant-baseline="central">G</text></g>${box(500, 60, 200, 60, 'A')}`
    expect(checks(across)).toContain("box 'A' crosses the edge of group 'G'")
  })

  test('everything outside the frame is reported', () => {
    const out = diagramChecks(geo(LAYERS), F.side)
    expect(out.some((m) => m === `'Decisioning' is outside the frame (525×641)`)).toBe(true)
    expect(out.some((m) => m.includes("'Servicing' is outside the frame"))).toBe(true)
  })

  test('two tones need a legend', () => {
    const svg = LAYERS.replace(/<g class="legend">.*<\/g>$/, '')
    expect(svg).not.toContain('legend')
    expect(checks(svg)).toContain('2 tones and no legend')
  })

  test('a stack joined only by steps needs no legend: the order explains its tones', () => {
    const stack = box(0, 0, 300, 60, 'Scores', ' tone-focus') + '<line class="link step" x1="150" y1="60" x2="150" y2="100"/>' + box(0, 100, 300, 60, 'Asks', ' tone-2')
      + '<line class="link step" x1="150" y1="160" x2="150" y2="200"/>' + box(0, 200, 300, 60, 'Orders', ' tone-outline')
    expect(checks(stack)).toEqual([])
    // One ordinary arrow and the tones need their legend again.
    expect(checks(stack.replace('link step" x1="150" y1="160"', 'link" x1="150" y1="160"'))).toContain('3 tones and no legend')
  })

  test('a step is one straight line', () => {
    const svg = box(0, 0, 200, 60, 'A') + '<path class="link step" d="M100 60 L100 80 L300 80 L300 100"/>' + box(200, 100, 200, 60, 'B')
    expect(checks(svg)).toContain("link from 'A': a step is one straight line")
  })

  test('a chip title is measured at the line size', () => {
    const g = geo('<g class="box chip"><rect x="0" y="0" width="120" height="44"/><text class="title" x="60" y="22" text-anchor="middle" dominant-baseline="central">Deck volume</text></g>')
    expect(g.texts[0].at.h).toBe(DIAGRAM_EM.consulting.line)
    expect(checks('<g class="box chip"><rect x="0" y="0" width="160" height="44"/><text class="title" x="80" y="22" text-anchor="middle" dominant-baseline="central">Deck volume</text></g>')).toEqual([])
  })

  test('a title longer than its box is reported from the estimate', () => {
    const svg = box(0, 0, 120, 60, 'A title of forty characters, give or take')
    expect(checks(svg).join(' ')).toMatch(/^box 'A title of forty characters, give or take': text runs \d+px past its right edge$/)
  })

  test('a centred title is measured from its middle', () => {
    const svg = '<g class="box"><rect x="0" y="0" width="300" height="60"/><text class="title" x="150" y="30" text-anchor="middle" dominant-baseline="central">Twenty characters ok</text></g>'
    expect(checks(svg)).toEqual([])
  })

  test('labels may not sit on boxes, links or other labels', () => {
    const base = box(0, 0, 200, 60, 'A') + box(400, 0, 200, 60, 'B') + '<path class="link" d="M200 30 L396 30"/>'
    expect(checks(base + '<text class="label" x="220" y="36" dominant-baseline="central">On the line</text>')).toContain("label 'On the line' overlaps a link")
    expect(checks(base + '<text class="label" x="420" y="30" dominant-baseline="central">In B</text>')).toContain("label 'In B' overlaps box 'B'")
    expect(checks(base + '<text class="label" x="220" y="100" dominant-baseline="central">One</text><text class="label" x="240" y="104" dominant-baseline="central">Two</text>')).toContain("label 'One' overlaps label 'Two'")
  })

  test('density over the limits is a warning', () => {
    const many = Array.from({ length: 13 }, (_, i) => box((i % 6) * 260, Math.floor(i / 6) * 100, 200, 60, `B${i}`)).join('')
    expect(checks(many)).toContain(`13 boxes; at most ${DIAGRAM_LIMITS.boxes}. Split the diagram or merge boxes.`)
    const links = Array.from({ length: 9 }, (_, i) => `<path class="link" d="M0 ${200 + i * 20} L100 ${200 + i * 20}"/>`).join('')
    expect(checks(links).join(' ')).toContain(`9 links; at most ${DIAGRAM_LIMITS.links}.`)
  })

  test('an unnamed box is named by its position', () => {
    const svg = '<g class="box"><rect x="0" y="0" width="200" height="50"/></g><g class="box"><rect x="120" y="40" width="200" height="50"/></g>'
    expect(checks(svg)).toContain('box at 0,0 overlaps box at 120,40')
  })
})
