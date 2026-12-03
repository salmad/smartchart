/* A diagram's words, typed in place. SVG text cannot take a caret (no browser edits <text>), so a click on one opens an
   HTML field laid exactly over it, in its font, size and colour, carrying its data-path: from then on it is an ordinary
   field and EditSurface's typing, paste and leave handlers run unchanged. The SVG text hides while the field is open;
   leaving the field puts it back with the words typed, and the commit redraws the slide from the draft. */

const OPEN = 'dg-edit'

/** The diagram text an event is on, when it is an editable one. */
export const diagramTextOf = (t: EventTarget | null) => (t instanceof Element ? t.closest<SVGTextElement>('svg text[data-path]') : null)

/** Lay `field` over `text`, in `frame`'s coordinates (the unscaled host the slide is drawn in). */
function place(field: HTMLElement, text: SVGTextElement, frame: HTMLElement) {
  const svg = text.ownerSVGElement, f = frame.getBoundingClientRect(), r = text.getBoundingClientRect(), cs = getComputedStyle(text)
  const scale = svg ? svg.getBoundingClientRect().width / (svg.viewBox.baseVal.width || 1) : 1, anchor = cs.textAnchor
  const x = anchor === 'middle' ? r.left + r.width / 2 : anchor === 'end' ? r.right : r.left, size = parseFloat(cs.fontSize) * scale
  const vars: Record<string, string> = {
    '--dg-x': `${x - f.left}px`, '--dg-y': `${r.top + r.height / 2 - f.top}px`, '--dg-size': `${size}px`,
    '--dg-weight': cs.fontWeight, '--dg-font': cs.fontFamily, '--dg-colour': cs.fill,
  }
  for (const [k, v] of Object.entries(vars)) field.style.setProperty(k, v)
  field.dataset.anchor = anchor
}

/** Open the field over `text` and put the caret at the end of its words. */
export function openDiagramText(text: SVGTextElement, frame: HTMLElement): HTMLElement {
  const path = text.dataset.path ?? '', field = document.createElement('span')
  field.className = OPEN
  field.dataset.path = path
  field.dataset.kind = 'esc'
  field.contentEditable = 'true'
  field.spellcheck = true
  field.textContent = text.textContent
  // One element per path while the field is open: the editor's lookups find the field, not the hidden text.
  text.removeAttribute('data-path')
  text.classList.add('dg-editing')
  place(field, text, frame)
  field.addEventListener('focusout', () => {
    text.textContent = field.textContent
    text.dataset.path = path
    text.classList.remove('dg-editing')
    field.remove()
  }, { once: true })
  frame.append(field)
  field.focus()
  const sel = window.getSelection(), range = document.createRange()
  range.selectNodeContents(field)
  range.collapse(false)
  sel?.removeAllRanges()
  sel?.addRange(range)
  return field
}

/** Keep an open field over its text when the slide is rescaled. */
export function replaceDiagramText(frame: HTMLElement) {
  const field = frame.querySelector<HTMLElement>(`.${OPEN}`), text = frame.querySelector<SVGTextElement>('svg text.dg-editing')
  if (field && text) place(field, text, frame)
}
