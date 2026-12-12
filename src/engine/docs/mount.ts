/* The doc read view in a browser: the page from docHTML, each figure's canvas laid out and scaled to its frame (as a
   slide is to its frame), then the page's behaviour: sections that fold (kept per viewer), links that unfold their
   target, the contents marking where the reader is, and on a phone a figure that opens full size. */
import type { Theme } from '../types.js'
import { allocate } from '../slides/colours.js'
import { iconSVG } from '../components/icons.js'
import { alignHalves, drawIcons, fitPictures, fitValues, sizeTable, stackIcons } from '../components/fit.js'
import { drawCharts } from '../components/charts/hosts.js'
import { asSlide, canvas, figureCanvasHTML, FIG_MAX_H, isText, MIN_CANVAS, DOC_SCALE, widthOf } from './figure.js'
import { DEFAULT_THEME, docHTML } from './render.js'
import { flatBlocks } from './nest.js'
import type { Doc, FigureBlock } from './types.js'

/** Every face a figure measures with, loaded (a face nothing has drawn yet is not loaded by `document.fonts.ready`, and a
    figure laid out on a fallback face keeps the wrong height). */
export const loadFaces = (): Promise<unknown> => Promise.all(['800 100px Archivo', '900 100px Archivo', "800 100px 'Mona Sans'", "900 100px 'Mona Sans'", '400 30px Geist', '600 30px Geist', 'italic 400 30px Geist', 'italic 600 30px Geist', 'italic 800 100px Archivo', "500 20px 'Geist Mono'"].map((f) => document.fonts.load(f))).then(() => document.fonts.ready)

/** Under this frame width the notes leave the canvas, and the figure can be expanded. */
const NARROW = MIN_CANVAS * DOC_SCALE

/** Which edges of a scrolling frame have more beyond them, for the fades (doc.css); a table scrolled sideways shows its
    label column's edge (components.css). */
const more = (frame: HTMLElement) => {
  const { scrollTop: t, scrollLeft: l, scrollHeight: h, scrollWidth: w, clientHeight: ch, clientWidth: cw } = frame
  frame.dataset.more = [t > 1 && 'top', t + ch < h - 1 && 'bottom', l > 1 && 'left', l + cw < w - 1 && 'right'].filter(Boolean).join(' ')
  frame.querySelectorAll('.tbl.wrap').forEach((tbl) => tbl.classList.toggle('scrolled-x', l > 1))
}

/** Give the frame the canvas's size at its scale (--s). Every figure but a table is absolute and scaled, so the frame
    takes its height. A table is zoomed and in flow: it gives the frame its height, and one wider than the frame or
    taller than FIG_MAX_H scrolls inside it, its header row and label column staying put; the fades start past them. */
const size = (frame: HTMLElement, fig: HTMLElement) => {
  const k = Number(fig.style.getPropertyValue('--s')) || frame.clientWidth / fig.offsetWidth
  const w = fig.offsetWidth * k, h = fig.offsetHeight * k
  if (!fig.classList.contains('k-table')) { frame.classList.remove('scrolls'); frame.style.setProperty('height', `${h}px`); return }
  const scrolls = w > frame.clientWidth + 1 || h > FIG_MAX_H
  frame.classList.toggle('scrolls', scrolls)
  frame.style.removeProperty('height')
  if (!scrolls) { delete frame.dataset.more; return }
  const tbl = fig.querySelector<HTMLElement>('.tbl.wrap'), head = tbl?.querySelector<HTMLElement>('thead')
  // The header cells that stick on the left (components.css says which) are the label column, and the group column with it.
  const stuck = tbl ? [...tbl.querySelectorAll<HTMLElement>('thead th')].filter((th) => getComputedStyle(th).left !== 'auto') : []
  frame.style.setProperty('--st', `${(head?.offsetHeight ?? 0) * k}px`)
  frame.style.setProperty('--sl', `${stuck.reduce((a, th) => a + th.offsetWidth, 0) * k}px`)
  if (!frame.dataset.fades) { frame.dataset.fades = ''; frame.addEventListener('scroll', () => more(frame), { passive: true }) }
  more(frame)
}

/** Lay out one figure: the canvas for its frame's width (notes beside, or below on a narrow frame), its colours,
    the component fitters and charts as on a slide, then its scale. `f` is null for code. */
export function mountFigure(frame: HTMLElement, f: FigureBlock | null, theme: Theme, accent: string | undefined): void {
  const fig = frame.querySelector<HTMLElement>(':scope > .fig'), w = frame.clientWidth
  if (!fig || !w) return
  // A table keeps the doc's scale: it starts at its frame's width and its fitter widens it when its columns need more
  // (the frame scrolls), except on paper, where it cannot scroll; every other figure is scaled to fit its frame.
  const kind = f?.kind ?? 'code', table = kind === 'table', beside = w >= NARROW, paper = matchMedia('print').matches
  const width = table ? w / DOC_SCALE : widthOf(kind, w), k = table && !paper ? DOC_SCALE : Math.min(DOC_SCALE, w / width)
  if (f?.body.notes?.length) fig.innerHTML = figureCanvasHTML(f, beside)
  frame.dataset.mode = beside ? 'beside' : 'narrow'
  frame.closest('.doc-fig')?.classList.toggle('narrow', !beside)
  frame.dataset.w = String(w)
  fig.style.setProperty('--w', `${width}px`)
  fig.style.setProperty('--s', String(k))
  const s = f ? asSlide(f) : null, colours = allocate(s, theme, accent)
  for (const [key, v] of Object.entries(colours.vars)) fig.style.setProperty(`--${key}`, v)
  fitValues(fig)
  sizeTable(fig, k); stackIcons(fig, k)
  if (s) drawCharts(fig, s, theme, accent, colours)
  drawIcons(fig); fitPictures(fig, k); alignHalves(fig, k)
  size(frame, fig)
}

/** Every figure under `root` laid out once it has a width, and again whenever that width changes: the scale is fixed, so a
    new width is a new layout (a figure in a folded section waits). */
export function fitFigures(root: HTMLElement, blockOf: (frame: HTMLElement) => FigureBlock | null, theme: Theme, accent: string | undefined): { disconnect(): void } {
  const fit = (frame: HTMLElement) => {
    const w = frame.clientWidth, fig = frame.querySelector<HTMLElement>(':scope > .fig')
    if (!w || !fig) return
    if (frame.dataset.w !== String(w)) mountFigure(frame, blockOf(frame), theme, accent)
    else size(frame, fig)
  }
  const sizes = new ResizeObserver((entries) => entries.forEach((e) => fit(e.target as HTMLElement)))
  root.querySelectorAll<HTMLElement>('.doc-fig > .fig-frame').forEach((frame) => { fit(frame); sizes.observe(frame) })
  return sizes
}

const load = (key: string): string[] => { try { const v: unknown = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [] } catch { return [] } }
const save = (key: string, ids: string[]) => { try { localStorage.setItem(key, JSON.stringify(ids)) } catch { /* private window: folds last this visit */ } }

/** A page of this app a link names: its kind and name, from the host's own list (the sidebar's). */
export type PageName = (href: string) => { kind: 'deck' | 'doc' | 'roadmap'; name: string } | null
const PAGE_ICON = { deck: 'presentation', doc: 'file-text', roadmap: 'gantt-chart' } as const

/** A pill that points at a page of this app shows the page's icon and name; the address stays its link and its title.
    The editor names its pills with the same function. */
export function namePill(a: HTMLAnchorElement, pageName: PageName): void {
  const page = a.dataset.page ? pageName(a.href) : null, text = a.querySelector('.pill-t')
  if (!page || !text) return
  a.querySelector('svg')?.replaceWith(document.createRange().createContextualFragment(iconSVG(PAGE_ICON[page.kind])))
  text.textContent = page.name
}
const namePills = (root: HTMLElement, pageName: PageName) => root.querySelectorAll<HTMLAnchorElement>('a.pill[data-page]').forEach((a) => namePill(a, pageName))

/** `names()` names the pills again, when the host's list of pages has changed. */
export function mountDoc(root: HTMLElement, doc: Doc, key: string, pageName?: PageName): { destroy(): void; names(): void } {
  const theme = doc.theme ?? DEFAULT_THEME, store = `occam.doc.fold.${key}`
  const blocks = new Map(flatBlocks(doc.blocks).flatMap((b) => (b.type === 'figure' ? [[b.id, b] as const] : [])))
  root.innerHTML = docHTML(doc)
  root.querySelectorAll<HTMLElement>('.fold').forEach(drawIcons)
  if (pageName) namePills(root, pageName)
  const blockOf = (frame: HTMLElement) => blocks.get(frame.closest<HTMLElement>('.doc-fig')?.dataset.block ?? '') ?? null

  const sizes = fitFigures(root, blockOf, theme, doc.accent)

  // Print: a wide table is scaled down to the page's width for the print (it cannot scroll on paper), then put back.
  const wide = () => [...root.querySelectorAll<HTMLElement>('.doc-fig > .fig-frame.scrolls')].flatMap((frame) => { const fig = frame.querySelector<HTMLElement>(':scope > .fig'); return fig ? [{ frame, fig }] : [] })
  let printed: { frame: HTMLElement; fig: HTMLElement }[] = []
  const toPaper = () => { printed = wide(); printed.forEach(({ frame, fig }) => { fig.style.setProperty('--s', String(Math.min(DOC_SCALE, frame.clientWidth / fig.offsetWidth))); size(frame, fig) }) }
  const toScreen = () => { printed.forEach(({ frame, fig }) => { fig.style.setProperty('--s', String(DOC_SCALE)); size(frame, fig) }); printed = [] }
  window.addEventListener('beforeprint', toPaper); window.addEventListener('afterprint', toScreen)

  // Expand: on a narrow frame a figure opens at a desktop figure's size, in a dialog that scrolls sideways.
  root.querySelectorAll<HTMLElement>('.doc-fig').forEach((el) => {
    if (isText(el.dataset.kind ?? '')) return
    el.insertAdjacentHTML('beforeend', '<button class="fig-expand" type="button" aria-label="Expand figure"><i data-lucide="maximize-2"></i></button>')
  })
  root.querySelectorAll<HTMLElement>('.fig-expand').forEach(drawIcons)
  const expand = (el: HTMLElement) => {
    const src = el.querySelector<HTMLElement>(':scope > .fig-frame')
    if (!src) return
    const dialog = document.createElement('dialog')
    dialog.className = 'fig-dialog'
    // A fresh canvas, notes beside: the page's own one carries its fitted sizes and drawn charts.
    const f = blockOf(src), fresh = f ? canvas(f.kind, theme, figureCanvasHTML(f, true)) : `<div class="fig-frame">${src.innerHTML}</div>`
    dialog.innerHTML = `<button class="fig-close" type="button" aria-label="Close"><i data-lucide="x"></i></button><div class="fig-scroll">${fresh}</div>`
    root.querySelector('.doc')?.append(dialog)
    drawIcons(dialog)
    dialog.addEventListener('close', () => dialog.remove())
    dialog.querySelector('.fig-close')?.addEventListener('click', () => dialog.close())
    dialog.showModal()
    const frame = dialog.querySelector<HTMLElement>('.fig-frame')
    if (frame) mountFigure(frame, f, theme, doc.accent)
  }

  // Folding, kept per viewer; a link to an id unfolds the section that holds it, then goes there.
  const folded = () => [...root.querySelectorAll<HTMLElement>('.doc-sec.folded')].map((s) => s.id)
  const setFold = (sec: HTMLElement, fold: boolean) => {
    sec.classList.toggle('folded', fold)
    sec.querySelector(':scope > h2 > .fold')?.setAttribute('aria-expanded', String(!fold))
  }
  const reveal = (id: string) => {
    const target = id ? root.querySelector<HTMLElement>(`[id="${CSS.escape(id)}"]`) : null
    if (!target) return false
    const sec = target.closest<HTMLElement>('.doc-sec')
    if (sec?.classList.contains('folded')) { setFold(sec, false); save(store, folded()) }
    target.scrollIntoView({ block: 'start' })
    return true
  }
  const click = (e: MouseEvent) => {
    const t = e.target instanceof Element ? e.target : null
    const fold = t?.closest<HTMLElement>('.fold'), sec = fold?.closest<HTMLElement>('.doc-sec')
    if (fold && sec) { setFold(sec, !sec.classList.contains('folded')); save(store, folded()); return }
    const ex = t?.closest<HTMLElement>('.fig-expand')?.closest<HTMLElement>('.doc-fig')
    if (ex) { expand(ex); return }
    const a = t?.closest<HTMLAnchorElement>('a[href^="#"]')
    if (a && reveal(a.getAttribute('href')?.slice(1) ?? '')) { e.preventDefault(); history.replaceState(null, '', a.getAttribute('href')) }
  }
  root.addEventListener('click', click)
  // Esc closes a figure's checks.
  const esc = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; const d = (e.target instanceof Element ? e.target : null)?.closest<HTMLDetailsElement>('details.fig-checks[open]'); if (d) { d.open = false; d.querySelector('summary')?.focus() } }
  root.addEventListener('keydown', esc)
  for (const id of load(store)) { const sec = root.querySelector<HTMLElement>(`.doc-sec[id="${CSS.escape(id)}"]`); if (sec) setFold(sec, true) }
  if (location.hash) reveal(decodeURIComponent(location.hash.slice(1)))

  // The contents mark the last heading the reader has passed.
  const heads = [...root.querySelectorAll<HTMLElement>('.doc-sec, .sec-body h3[id]')], links = [...root.querySelectorAll<HTMLAnchorElement>('.doc-toc a, .doc-toc-mini a')]
  let frame = 0
  const spy = () => {
    frame = 0
    const current = heads.filter((h) => h.getBoundingClientRect().top <= 120).pop()?.id
    links.forEach((a) => (a.getAttribute('href') === `#${current}` ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')))
  }
  const onScroll = () => { if (!frame) frame = requestAnimationFrame(spy) }
  window.addEventListener('scroll', onScroll, { passive: true })
  spy()

  return { names: () => { if (pageName) namePills(root, pageName) }, destroy() { sizes.disconnect(); root.removeEventListener('click', click); root.removeEventListener('keydown', esc); window.removeEventListener('scroll', onScroll); window.removeEventListener('beforeprint', toPaper); window.removeEventListener('afterprint', toScreen); if (frame) cancelAnimationFrame(frame) } }
}
