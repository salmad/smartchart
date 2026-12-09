/* The doc page as HTML: head, contents, sections that fold, figures on a canvas with their furniture. */
import { test, expect } from 'vitest'
import { docHTML } from '@/engine/docs/render'
import { figureHTML } from '@/engine/docs/figure'
import type { Doc, FigureBlock } from '@/engine/docs/types'

const chart: FigureBlock = { type: 'figure', kind: 'chart', id: 'rev', body: {
  caption: 'Revenue · £m', source: 'Company filings', takeaway: 'Revolut grew **3.1×**.',
  chart: { kind: 'bars', categories: ['2024', '2025'], series: [{ name: 'Revolut', values: [1800, 2500], mark: 'bar' }] },
  notes: [{ title: 'Fastest', text: 'Why it grew' }, { title: 'Second', text: 'More' }, { title: 'Third', text: 'And more' }],
} }
const doc: Doc = { title: 'Research', subtitle: 'Five issuers', blocks: [
  { type: 'paragraph', text: 'Intro' },
  { type: 'heading', level: 2, id: 'a', text: 'A' },
  { type: 'paragraph', text: 'Inside A' },
  { type: 'heading', level: 3, id: 'a-1', text: 'A one' },
  chart,
  { type: 'heading', level: 2, id: 'b', text: 'B' },
  { type: 'figure', kind: 'table', id: 't', body: { table: { columns: [{ label: 'Plan' }, { label: 'Price' }], rows: [{ cells: ['Starter', '£9'] }] } } },
] }

test('sections wrap their blocks', () => {
  const html = docHTML(doc)
  const inA = html.indexOf('Inside A'), aBody = html.indexOf('id="a-body"'), b = html.indexOf('id="b"')
  expect(aBody).toBeGreaterThan(-1)
  expect(inA).toBeGreaterThan(aBody)
  expect(inA).toBeLessThan(b)
  expect(html.indexOf('Intro')).toBeLessThan(html.indexOf('class="doc-sec"'))
})

test('the TOC lists headings in order', () => {
  const nav = docHTML(doc).match(/<nav class="doc-toc"[\s\S]*?<\/nav>/)?.[0] ?? ''
  expect(nav.indexOf('href="#a"')).toBeLessThan(nav.indexOf('href="#b"'))
  expect(nav).toContain('<li class="l3"><a href="#a-1">A one</a></li>')
})

test('a figure is a canvas with its furniture', () => {
  const html = figureHTML(chart, 'paper')
  for (const s of ['class="fig style-consulting theme-paper k-chart"', 'data-chart', 'class="split grow', 'class="notes"', 'class="fig-notes"', 'class="fig-take"', 'Source:'])
    expect(html).toContain(s)
  expect(figureHTML(chart, 'paper', false)).not.toContain('class="split')
})

test('figure paths are the slide paths', () => {
  expect(docHTML(doc)).toContain('data-path="table.rows[0].cells[0]"')
})

test('a doc theme reaches the canvas', () => {
  const html = docHTML({ ...doc, theme: 'ink' })
  expect(html).toContain('class="doc theme-ink"')
  expect(html).not.toContain('theme-paper')
})

test('a figure with failed code checks has a badge that lists them; a clean one has none', () => {
  const clean: FigureBlock = { type: 'figure', kind: 'chart', id: 'ok', body: { caption: 'Revenue · £m', source: 'Filings', chart: { categories: ['2024', '2025'], format: '£{v}m', series: [{ name: 'R', mark: 'bar', color: 'focus', values: [18, 25] }] } } }
  const noSource: FigureBlock = { ...clean, id: 'no', body: { ...clean.body, source: undefined } }
  const html = docHTML({ title: 'T', blocks: [{ type: 'heading', level: 2, id: 'a', text: 'A' }, clean, noSource, { type: 'figure', kind: 'callout', id: 'c', body: { tone: 'note', text: 'x' } }] })
  expect(html.match(/class="fig-checks"/g)).toHaveLength(1)
  expect(html).toMatch(/<details class="fig-checks"><summary>1 check<\/summary><ul><li><button type="button" class="fig-check" data-check="R8" data-check-key="no:R8:Figures with no source[^"]*">Figures with no source/)
  expect(html.indexOf('fig-checks')).toBeGreaterThan(html.indexOf('id="no"'))
})

test('soft figure suggestions use a Could be better badge, not a check count', () => {
  const trend: FigureBlock = { type: 'figure', kind: 'chart', id: 'trend', body: {
    caption: 'Revenue by year · £m', source: 'Filings',
    chart: { categories: ['2021', '2022', '2023', '2024', '2025'], format: '£{v}m', series: [{ name: 'R', mark: 'bar', color: 'focus', values: [2, 3, 4, 6, 9] }] },
  } }
  const html = docHTML({ title: 'T', blocks: [{ type: 'heading', level: 2, id: 'a', text: 'A' }, trend] })
  expect(html).toMatch(/<summary>Could be better<\/summary>/)
  expect(html).toMatch(/offer a CAGR/)
})

/* Links: a bare address in a doc's prose is a pill; written links, slides and figures keep their own drawing. */
test('a bare URL in prose is one pill, the full stop after it outside', async () => {
  const { prose } = await import('@/engine/components/text')
  const h = prose('see https://github.com/salmad/smartchart.')
  expect(h.match(/<a class="pill"/g)).toHaveLength(1)
  expect(h).toContain('href="https://github.com/salmad/smartchart"')
  expect(h).toMatch(/<\/a>\.$/)
  expect(h).toContain('github.com/salmad/smartchart')
})
test('brackets around a bare URL stay outside the pill; a written link stays a plain link', async () => {
  const { prose } = await import('@/engine/components/text')
  expect(prose('(https://x.com/a)')).toMatch(/^\(<a class="pill" href="https:\/\/x\.com\/a"[^]*<\/a>\)$/)
  const link = prose('[words](https://x.com)')
  expect(link).not.toContain('pill')
  expect(link).toContain('href="https://x.com"')
})
test('a bare URL in bold or italics is a bold or italic pill, the stars outside it', async () => {
  const { prose } = await import('@/engine/components/text')
  const bold = prose('**https://x.com/a**')
  expect(bold).toMatch(/^<strong><a class="pill" href="https:\/\/x\.com\/a"[^]*<\/a><\/strong>$/)
  const it = prose('*see https://x.com/a*')
  expect(it).toMatch(/^<em>see <a class="pill" href="https:\/\/x\.com\/a"[^]*<\/a><\/em>$/)
})
test("a bare URL inside a written link's label leaves the link whole", async () => {
  const { prose } = await import('@/engine/components/text')
  const h = prose('[see https://x.com](https://y.com)')
  expect(h).not.toContain('pill')
  expect(h).toContain('href="https://y.com"')
  expect(h).not.toContain('(https://y.com)')
})
test('brackets inside an address stay in it; a bracket around it stays out', async () => {
  const { prose } = await import('@/engine/components/text')
  expect(prose('https://en.wikipedia.org/wiki/Foo_(bar)')).toContain('href="https://en.wikipedia.org/wiki/Foo_(bar)"')
  expect(prose('(see https://en.wikipedia.org/wiki/Foo_(bar))')).toMatch(/href="https:\/\/en\.wikipedia\.org\/wiki\/Foo_\(bar\)"[^]*<\/a>\)$/)
})
test('slides (md) leave a bare URL as text', async () => {
  const { md } = await import('@/engine/components/text')
  expect(md('see https://x.com/a')).toBe('see https://x.com/a')
})
test('a pill shows the host without www and a path cut to 28 characters; an Occam page carries data-page', async () => {
  const { renderPill } = await import('@/engine/components/text')
  const p = renderPill('https://www.example.com/a/very/long/path/that/goes/on/and/on', 'https://app.test')
  expect(p).toContain('target="_blank"'); expect(p).toContain('rel="noopener noreferrer"')
  expect(p).toContain('lucide-link-2')
  expect(p).toContain('example.com/a/very/long/path/that/goes…')
  expect(p).toContain('<span class="pill-t">example.com/')
  expect(p).not.toContain('data-page')
  expect(renderPill('https://app.test/doc/doc_1', 'https://app.test')).toContain('data-page="doc:doc_1"')
  expect(renderPill('https://app.test/r/rm_1', 'https://app.test')).toContain('data-page="roadmap:rm_1"')
  expect(renderPill('https://other.test/d/x', 'https://app.test')).not.toContain('data-page')
})
test('doc paragraphs draw pills; headings do not', () => {
  const h = docHTML({ title: 'T', blocks: [{ type: 'paragraph', text: 'Read https://x.com/r now.' }, { type: 'heading', level: 3, id: 'h', text: 'At https://x.com/h' }] })
  expect(h.match(/class="pill"/g)).toHaveLength(1)
})

const meta = (id: string, label: string) => ({ id, axis: 'form' as const, label, why: 'w', by: 'Occam', trigger: 'asked' as const, at: 1, warnings: [] })
const grouped: Doc = { title: 'T', blocks: [
  { type: 'paragraph', text: 'Before' },
  { type: 'alternatives', id: 'alt_x', shown: meta('a_2', 'Table'), blocks: [{ type: 'paragraph', text: 'Shown words' }, chart],
    others: [{ meta: meta('a_1', 'Paragraph'), markdown: 'Hidden other way' }] },
] }

test('a group of alternatives draws only its shown blocks, and nothing for its markers', () => {
  const html = docHTML(grouped)
  expect(html).toContain('Shown words')
  expect(html).toContain('data-block="rev"')
  expect(html).not.toContain('Hidden other way')
  expect(html).not.toMatch(/occam:|alt_x|a_1|a_2/)
})

test('a text block inside a group carries its block id, as one outside does', () => {
  const html = docHTML(grouped), flat = docHTML({ title: 'T', blocks: [{ type: 'paragraph', text: 'Before' }, { type: 'paragraph', text: 'Shown words' }, chart] })
  const ids = (h: string) => [...h.matchAll(/<p data-block="([^"]+)"/g)].map((m) => m[1])
  expect(ids(html)).toEqual(ids(flat))
})
