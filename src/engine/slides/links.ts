/* A deck's linked slides on any write but recalculate (linked.ts guardLinks): links kept, dismissed or removed, never
   made; an edit to the title, subtitle or takeaway (a big number's caption) clears the report; an edit to linked data
   comes back as L2. The deck tools share it with the deck service. */
import { diffValues, editedMessage, guardLinks, settled, type LinkedBody, type LinkedForm } from '../linked.js'
import type { Slide, Style } from '../types.js'
import { MENU } from './schema.js'

interface SlideItem { id: string; slide: Slide }

/** The words a slide claims with: what L1 asks the writer to check again. */
const claimOf = (s: Slide) => [s.title, s.subtitle, s.takeaway, s.number?.caption].map((t) => t ?? '').join('\u0000')

/** What L1 asks to check again on a slide: the title in consulting, the subtitle in pitch, the caption on a big
    number (it has no title). */
export const linkWhere = (s: Slide, style: Style): 'title' | 'subtitle' | 'caption' => (MENU[s.template].frame === false ? 'caption' : style === 'pitch' ? 'subtitle' : 'title')

/** A new slide of `form` from a linked body (linked-calc.ts linkedBody): the writer's words when given (a pitch slide
    needs its subtitle), else the pivot's name as its title. */
export function linkedSlide(body: LinkedBody & { caption?: string }, form: LinkedForm, words: { title?: string; subtitle?: string } = {}): Slide {
  const { caption, ...rest } = body, head = words.title?.trim() || caption
  return { template: form, ...(head ? { title: head } : {}), ...(words.subtitle?.trim() ? { subtitle: words.subtitle.trim() } : {}), ...rest } as Slide
}

/** A slide edited by hand, as it is saved. A person is never refused: the link stays as `draft` has it. `base` is what
    the table last gave the slide in this editing session (its link, its Recalculate), else the saved slide. A change to
    the words that claim since then clears the report; a change to linked data comes back as L2. */
export function handEdit(base: Slide, draft: Slide, names?: (table: string, pivot: string) => [string, string]): { slide: Slide; edited: string | null } {
  const from = draft.from
  if (!from) return { slide: draft, edited: null }
  const reworded = claimOf(base) !== claimOf(draft)
  const slide = reworded && (from.changed || from.dropped) ? { ...draft, from: settled(from) } : draft
  const changed = base.from && diffValues(base as LinkedBody, draft as LinkedBody, from.form).changed.length > 0
  return { slide, edited: changed ? editedMessage(...(names?.(from.table, from.pivot) ?? [from.table, from.pivot])) : null }
}

/** The slides as they may be written, with the L2 warnings, or why the write is refused. `names` gives a link's
    table and pivot names for L2 (ids when not given). */
export function guardSlideLinks<I extends SlideItem>(before: readonly I[], after: readonly I[], names?: (table: string, pivot: string) => [string, string]): { refused: string } | { slides: I[]; warnings: string[] } {
  const as = (items: readonly I[]) => items.map((it) => ({ id: it.id, body: it.slide }))
  const g = guardLinks(as(before), as(after), claimOf)
  if ('refused' in g) return g
  const byId = new Map(g.after.map((f) => [f.id, f.body]))
  const slides = after.map((it) => { const s = byId.get(it.id); return s && s !== it.slide ? { ...it, slide: s } : it })
  const warnings = g.edited.map(({ id, from }) => `${id}: ${editedMessage(...(names?.(from.table, from.pivot) ?? [from.table, from.pivot]))}`)
  return { slides, warnings }
}
