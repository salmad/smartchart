/* Diagrams at full size in the lint fixture: a clean diagram fits in both styles and themes, a long title is measured
   past its box, the text sizes are the ones the agent is told, and the frame is drawn 1:1. */
import { test, expect, type Page } from '@playwright/test'
import type { Slide, Style, Theme } from '@/engine/types'
import type { LintResult } from '@/dev/fixture'
import { DIAGRAM_DOC, DIAGRAM_EM, frameOf } from '@/engine/components/diagram-frames'
import { LAYERS } from '../fixtures/diagrams'

test.use({ viewport: { width: 1920, height: 1080 } })
const slide = (style: Style, svg = LAYERS): Slide => style === 'consulting'
  ? { template: 'diagram', title: 'Credit decisions hand proposed terms to one system that posts to the ledger', diagram: { svg } }
  : { template: 'diagram', title: 'Architecture', subtitle: 'One system owns the terms.', diagram: { svg } }

async function open(page: Page) {
  await page.goto('/src/dev/fixture.html')
  await page.waitForFunction(() => window.ready)
  return (s: Slide, style: Style, theme: Theme = 'ink') =>
    page.evaluate(([x, st, th]) => (window.lint as (s: Slide, st: Style, th: Theme) => Promise<LintResult>)(x, st, th), [s, style, theme] as const)
}

for (const style of ['consulting', 'pitch'] as const) for (const theme of ['ink', 'paper'] as const) {
  test(`LAYERS fits with no issues (${style}, ${theme})`, async ({ page }) => {
    const lint = await open(page)
    const r = await lint(slide(style), style, theme)
    expect(r.fit, JSON.stringify(r)).toEqual([])
    expect(r.issues, JSON.stringify(r)).toEqual([])
  })
}

test('a box title lengthened by 20 characters is measured past its box', async ({ page }) => {
  const lint = await open(page)
  const long = LAYERS.replace('>Underwriting<', '>Underwriting and credit risk checks<')
  for (const style of ['consulting', 'pitch'] as const) {
    const r = await lint(slide(style, long), style)
    expect(r.fit.some((m) => /^diagram: box 'Underwriting and credit risk checks': text runs \d+px past its right edge$/.test(m)), JSON.stringify(r.fit)).toBe(true)
  }
})

test('text sizes are DIAGRAM_EM and the frame is drawn 1:1', async ({ page }) => {
  const lint = await open(page)
  for (const style of ['consulting', 'pitch'] as const) {
    const s = { ...slide(style), caption: 'Credit architecture' }
    await lint(s, style)
    const got = await page.evaluate(() => {
      const el = document.querySelector('.slide') as HTMLElement, k = el.getBoundingClientRect().width / 1920
      const size = (sel: string) => parseFloat(getComputedStyle(document.querySelector(`.diagram ${sel}`) as Element).fontSize)
      const svg = (document.querySelector('.diagram > svg') as SVGSVGElement).getBoundingClientRect()
      return { title: size('.dg-title'), line: size('.dg-line'), label: size('.dg-label'), w: Math.round(svg.width / k), h: Math.round(svg.height / k) }
    })
    const f = frameOf(s, style)
    expect(got, style).toEqual({ ...DIAGRAM_EM[style], w: f.w, h: f.h })
  }
})

test('text draws at any slide scale: geometric precision, so Chromium never keeps text laid out at an earlier scale', async ({ page }) => {
  // Chromium sizes SVG text for the scale it was laid out at; a slide scaled after its first paint (thumbnail to full
  // size) kept half-size text in the wrong places, while the DOM still measured right.
  const lint = await open(page)
  await lint(slide('consulting'), 'consulting')
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.diagram .dg-title') as Element).textRendering)).toBe('geometricprecision')
})

test('links draw their arrowheads in the link colour', async ({ page }) => {
  const lint = await open(page)
  await lint(slide('consulting'), 'consulting')
  const r = await page.evaluate(() => {
    const link = document.querySelector('.diagram .dg-link') as SVGElement, head = document.querySelector('.diagram .dg-head') as SVGElement
    return { marker: link.getAttribute('marker-end'), link: getComputedStyle(link).stroke, head: getComputedStyle(head).stroke }
  })
  expect(r.marker).toMatch(/^url\(#dg-head-/)
  expect(r.head).toBe(r.link)
})

/* A doc diagram (the figure starters page): at the doc's text size on a desktop, scaled to the column on a phone with
   no sideways scroll and nothing clipped, its measured text clean. */
async function docFigure(page: Page) {
  await page.goto('/src/dev/docs.html?blocks=1')
  await page.waitForFunction(() => window.__docs)
  return page.locator('.doc-fig[data-kind="diagram"]')
}

test('a doc diagram reads at the doc text size on a desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const fig = await docFigure(page)
  const r = await fig.evaluate((el) => {
    const svg = el.querySelector('.diagram > svg') as SVGSVGElement, title = el.querySelector('.dg-title') as SVGTextElement
    return { scale: svg.getBoundingClientRect().width / svg.width.baseVal.value, title: parseFloat(getComputedStyle(title).fontSize), line: parseFloat(getComputedStyle(el.querySelector('.dg-line') as Element).fontSize) }
  })
  expect(r.scale).toBeCloseTo(0.5, 2)
  expect([r.title, r.line]).toEqual([DIAGRAM_DOC.em.title, DIAGRAM_DOC.em.line])
  expect(await page.evaluate(() => window.__docs?.issues.filter((i) => i.startsWith('#diagram')))).toEqual([])
})

test('at 600px the doc diagram scales to its column: no sideways scroll, nothing clipped', async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 900 })
  const fig = await docFigure(page)
  const r = await fig.evaluate((el) => {
    const frame = el.querySelector('.fig-frame') as HTMLElement, svg = (el.querySelector('.diagram > svg') as SVGSVGElement).getBoundingClientRect(), f = frame.getBoundingClientRect()
    return { svgW: svg.width, svgR: svg.right, svgB: svg.bottom, frameW: frame.clientWidth, frameR: f.right, frameB: f.bottom, scroll: document.documentElement.scrollWidth, view: window.innerWidth }
  })
  expect(r.svgW).toBeLessThanOrEqual(r.frameW + 1)
  expect(r.svgR).toBeLessThanOrEqual(r.frameR + 1)
  expect(r.svgB).toBeLessThanOrEqual(r.frameB + 1)
  expect(r.scroll).toBeLessThanOrEqual(r.view)
})
