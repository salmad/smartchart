import { describe, expect, test } from 'vitest'
import { DIAGRAM_CLASSES, diagramTexts, parseDiagram, serializeDiagram } from '@/engine/components/diagram-svg'
import { ENGINE, LANES, LAYERS, TREE } from '../fixtures/diagrams'

describe('parseDiagram', () => {
  test('accepts the vocabulary and round-trips', () => {
    const src = '<g class="box tone-focus"><rect x="10" y="10" width="200" height="52" rx="6"/><text class="title" x="26" y="36">R&amp;D</text></g><path class="link dashed" d="M210 36 L300 36"/>'
    const { nodes, errors } = parseDiagram(src)
    expect(errors).toEqual([])
    expect(serializeDiagram(nodes)).toBe(src)
  })

  test('the four fixtures parse and round-trip', () => {
    for (const svg of [LAYERS, LANES, TREE, ENGINE]) {
      const { nodes, errors } = parseDiagram(svg)
      expect(errors).toEqual([])
      expect(serializeDiagram(nodes)).toBe(svg)
    }
  })

  test.each([
    ['<script>alert(1)</script>', 'script'],
    ['<rect onload="x()" x="0" y="0" width="1" height="1"/>', 'onload'],
    ['<rect style="fill:red" x="0" y="0" width="1" height="1"/>', 'style'],
    ['<rect fill="red" x="0" y="0" width="1" height="1"/>', 'fill'],
    ['<foreignObject></foreignObject>', 'foreignObject'],
    ['<g class="box shiny"></g>', 'shiny'],
    ['<path class="link" d="M0 0 C 10 10 20 20 30 30"/>', 'C'],
    ['<g transform="rotate(45)"></g>', 'rotate'],
    ['<text x="0" y="0">a</svg><script>', 'script'],
    ['<g class="box"><rect x="0" y="0" width="10" height="10"/><text x="0" y="0">a</text></g><a href="javascript:x()">b</a>', 'href'],
    ['<rect x="0" y="0" width="1" height="1" id="dg-head"/>', 'id'],
    ['<text x="0" y="0">&nbsp;</text>', 'nbsp'],
    ['<!-- note --><g></g>', 'malformed'],
  ])('refuses %s, naming %s', (src, word) => {
    const r = parseDiagram(src)
    expect(r.nodes).toEqual([])
    expect(r.errors.join(' ')).toContain(word)
    expect(r.errors.every((e) => e.startsWith('diagram.svg: '))).toBe(true)
  })

  test.each(['', '   ', '<g>', '<rect x=1/>', 'a < b', '<g></rect>', '<rect x="1', '<', '<g class="box"'])('malformed %j is an error, never a throw', (src) => {
    expect(() => parseDiagram(src)).not.toThrow()
    const r = parseDiagram(src)
    expect(r.errors.length).toBeGreaterThan(0)
    expect(r.nodes).toEqual([])
  })

  test('empty is its own error', () => {
    expect(parseDiagram('').errors).toEqual(['diagram.svg: empty'])
  })

  test('a malformed input names the position', () => {
    expect(parseDiagram('<g></g>a < b').errors.join(' ')).toMatch(/malformed at character \d+/)
  })

  test('numbers, anchors and classes on the wrong element are refused', () => {
    expect(parseDiagram('<rect x="ten" y="0" width="1" height="1"/>').errors.join(' ')).toContain('"x"')
    expect(parseDiagram('<text x="0" y="0" text-anchor="left">a</text>').errors.join(' ')).toContain('text-anchor')
    expect(parseDiagram('<rect class="box" x="0" y="0" width="1" height="1"/>').errors.join(' ')).toContain('"box"')
    expect(parseDiagram('<path class="link" d="m0 0 l10 0"/>').errors.join(' ')).toContain('found m')
  })

  test('text with XML characters decodes and re-escapes', () => {
    const { nodes } = parseDiagram('<text class="label" x="0" y="0">&lt;10% &quot;core&quot;</text>')
    expect(diagramTexts(nodes)[0].children[0]).toBe('<10% "core"')
    expect(serializeDiagram(nodes)).toContain('&lt;10% &quot;core&quot;')
  })

  test('the editable texts are the title, line and label texts in document order', () => {
    const { nodes } = parseDiagram(TREE)
    const texts = diagramTexts(nodes).map((t) => t.children.join(''))
    expect(texts[0]).toBe('Profit')
    expect(texts).not.toContain('×')
    expect(texts.at(-1)).toBe('+6% is the lever')
  })

  test('the vocabulary is the contract list', () => {
    expect([...DIAGRAM_CLASSES].sort()).toEqual(['both', 'box', 'caps', 'chip', 'dashed', 'group', 'label', 'lane', 'legend', 'line', 'link', 'op', 'plain', 'step', 'title', 'tone-2', 'tone-3', 'tone-focus', 'tone-outline'])
  })

  test('chips, the outline tone, steps and caps labels go on their own elements', () => {
    expect(parseDiagram('<g class="box chip"><rect x="0" y="0" width="90" height="40"/><text class="title" x="8" y="20">Role</text></g><g class="box tone-outline"><rect x="0" y="60" width="90" height="40"/></g><line class="link step" x1="45" y1="40" x2="45" y2="60"/><text class="label caps" x="0" y="120">Feeds</text>').errors).toEqual([])
    expect(parseDiagram('<rect class="chip" x="0" y="0" width="1" height="1"/>').errors[0]).toMatch(/class "chip" goes on <g>/)
    expect(parseDiagram('<g class="step"/>').errors[0]).toMatch(/class "step" goes on <line>/)
    expect(parseDiagram('<g class="caps"/>').errors[0]).toMatch(/class "caps" goes on <text>/)
  })
})
