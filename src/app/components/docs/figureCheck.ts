/* A doc figure edited in place: its checks (the doc's own, for this one figure, each message at its field's path), its
   body back from the slide the edit tools work on, and how that slide is drawn (the read view's canvas and fitters). */
import { validateDoc } from '@/engine/docs/validate'
import { issuePath } from '@/engine/slides/edit'
import { canvas, figureCanvasHTML, figureHTML } from '@/engine/docs/figure'
import { diagramIssuesAt } from '@/engine/slides/lints'
import { DIAGRAM_DOC } from '@/engine/components/diagram-frames'
import { parseDiagram } from '@/engine/components/diagram-svg'
import { readGeometry, textChecks } from '@/engine/components/diagram-geometry'
import { mountFigure } from '@/engine/docs/mount'
import type { FigureBody, FigureBlock, FigureKind } from '@/engine/docs/types'
import type { Slide, Theme } from '@/engine/types'
import type { Issue } from '@/app/edit/useSlideEdit'
import type { SurfaceRender } from '@/app/edit/EditSurface'

/** The figure's body: the slide without the head the edit tools need. */
export function bodyOf(s: Slide): FigureBody {
  const { template: _t, title: _h, ...body } = s
  return body as FigureBody
}

const ID = 'f', PREFIX = `#${ID}.`

/** Underlines in the figure editor. A person's edit is never refused: every rule, schema mistakes included, is a warning
    here and in the doc's bar, and Done always writes the figure back. */
export function figureCheck(kind: FigureKind): (draft: Slide) => Issue[] {
  return (draft) => {
    const block: FigureBlock = { type: 'figure', kind, id: ID, body: bodyOf(draft) }
    const issues = validateDoc({ title: 'x', blocks: [block] }, { strict: false }).warnings
      .map((e) => (e.startsWith(PREFIX) ? e.slice(PREFIX.length) : e))
      .map((msg) => ({ msg, path: issuePath(msg) }))
    return kind === 'diagram' ? measured(block, issues) : issues
  }
}

/** A diagram's text measured, as a slide's is: its canvas drawn in a hidden host at the doc's sizes and read by getBBox
    (slides/lints.ts), in place of the estimate validation made. Each message points at its text, so the label is marked. */
function measured(block: FigureBlock, issues: Issue[]): Issue[] {
  const estimated = new Set(textChecks(readGeometry(parseDiagram(block.body.diagram?.svg ?? '').nodes, DIAGRAM_DOC.em)).map((m) => `diagram: ${m}`))
  const host = document.createElement('div')
  host.className = 'fig-measure'
  host.innerHTML = canvas('diagram', 'paper', figureCanvasHTML(block, false))
  document.body.append(host)
  try { return [...issues.filter((i) => !estimated.has(i.msg)), ...diagramIssuesAt(host)] } finally { host.remove() }
}

/** The figure as the edit tools see it: the read view's figure (canvas, takeaway and source), laid out and scaled as when
    read. `fit` rescales it to the surface and gives the box the figure's height, which the surface itself can't know. */
export function figureRender(f: Pick<FigureBlock, 'kind' | 'id'>, theme: Theme, accent: string | undefined, box: () => HTMLElement | null): SurfaceRender {
  return (el, shown) => {
    const block: FigureBlock = { type: 'figure', kind: f.kind, id: f.id, body: bodyOf(shown) }
    el.innerHTML = figureHTML(block, theme)
    const node = el.firstElementChild as HTMLElement, frame = node.querySelector<HTMLElement>(':scope > .fig-frame')
    const fit = () => {
      if (frame) mountFigure(frame, block, theme, accent)
      box()?.style.setProperty('--fig-h', `${node.offsetHeight}px`)
    }
    fit()
    return { node, fit }
  }
}
