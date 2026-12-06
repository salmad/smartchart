import type { LinkedFrom } from './linked.js'

export type Style = 'consulting' | 'pitch'
export type Theme = 'ink' | 'paper'
export type TemplateId = 'chart' | 'pair' | 'table' | 'number' | 'quote' | 'steps' | 'cards' | 'summary' | 'image' | 'team' | 'logos' | 'agenda' | 'cover' | 'section' | 'diagram'
export type Tone = 'neutral' | 'focus' | 'neg' | 'pos'
export type SeriesColor = 'focus' | 'neutral' | 'contrast'

export interface Series { name: string; values: number[]; mark: 'bar' | 'line' | 'auto'; color?: SeriesColor; format?: string; area?: boolean; dashed?: boolean }
export interface Annotation { type: 'cagr' | 'difference' | 'target'; from?: number; to?: number; series?: number; relative?: boolean; value?: number; label?: string }
export interface WaterfallItem { label: string; value?: number; total?: boolean; focus?: boolean; tone?: 'neg' | 'pos' }
export interface TimelineRow { label: string; start?: number; end?: number; level?: 0 | 1; focus?: boolean }
export interface Milestone { label: string; at: number }
export interface RankItem { label: string; value: number; focus?: boolean }
export interface MatrixPoint { label: string; x: number; y: number; focus?: boolean }
export interface Chart {
  kind?: 'bars' | 'waterfall' | 'timeline' | 'ranked' | 'matrix'
  stacking?: 'none' | 'stacked' | 'percent' | 'auto'
  categories?: string[]; format?: string; series?: Series[]; highlight?: { series: number; index: number }; annotations?: Annotation[]
  items?: WaterfallItem[]
  periods?: string[]; rows?: TimelineRow[]; milestones?: Milestone[]
  ranking?: RankItem[]
  axes?: { x: string; y: string }; quadrants?: string[]; points?: MatrixPoint[]
}
export interface Note { title: string; text?: string; point?: { series: number; index: number } }
/** An Occam picture (slides/images.ts): `src` names its kind and size; `alt` is what it shows, in words. */
export interface ImageRef { src: string; alt?: string }
export type Cell = string | { value?: string; note?: string; bullets?: string[]; status?: boolean; logo?: ImageRef; icon?: string; struck?: boolean }
/** A target on a bars column: a dashed line at `value`, named by `label`; bars on the `better` side take the focus colour. */
export interface TableTarget { value: number; label: string; better?: 'below' | 'above' }
/** A one-line key under a table: what its focus cell, struck cells and outlined column mean. */
export interface TableKey { focus?: string; struck?: string; outline?: string }
export interface Table { columns: { label?: string; icon?: string; logo?: ImageRef; bars?: boolean; target?: TableTarget; heat?: boolean; outline?: boolean; focus?: boolean; muted?: boolean; bold?: boolean; italic?: boolean; align?: 'left' | 'centre' | 'right' | 'auto' }[]; rows: { cells: Cell[]; style?: 'muted' | 'total' | 'group'; focus?: boolean }[]; key?: TableKey }
export interface Card { icon?: string; value?: string; logo?: ImageRef; label?: string; title: string; bullets?: string[]; text?: string; tone?: Tone; facts?: { label: string; text: string }[] }
export interface Step { when: string; title: string; text: string; focus?: boolean }
export interface Point { title: string; text: string }
export interface Person { photo?: ImageRef; name: string; role: string; text?: string }
export interface LogoItem { logo: ImageRef; name: string }
/** A diagram: SVG contents in the closed vocabulary of components/diagram-svg.ts, drawn in its slot's frame
    (components/diagram-frames.ts). Occam themes it by class and checks it; it never rewrites it. */
export interface Diagram { svg: string }
/** One half of a pair: a caption and exactly one body (a chart with optional bullets, a table, a number or points). */
/** A callout: one line of label and text, for a note, a decision or a risk (docs: PRDs and legal memos). */
export type CalloutTone = 'note' | 'decision' | 'risk'
export interface Callout { tone: CalloutTone; label?: string; text: string }

export interface Half { caption?: string; chart?: Chart; bullets?: string[]; table?: Table; number?: { value: string; caption: string; tone?: Tone }; points?: string[] }

export interface Slide {
  template: TemplateId
  title: string
  subtitle?: string; kicker?: string; takeaway?: string; footnote?: string; source?: string
  focus?: 'auto'
  chart?: Chart; notes?: Note[]
  table?: Table; caption?: string; notesTitle?: string
  /** The diagram template's body; beside a table, instead of notes (`diagramSide` left puts it before the table). */
  diagram?: Diagram; diagramSide?: 'left' | 'right'
  number?: { value: string; caption: string; tone?: Tone }
  quote?: string; who?: string
  steps?: Step[]
  framed?: boolean; lead?: 'icon' | 'number' | 'value' | 'logo' | 'none'; arrange?: 'row' | 'grid'; cards?: Card[]
  points?: Point[]
  halves?: Half[]
  /** A pair whose left half produces the right: an arrow on the line between them. */
  link?: 'arrow'
  image?: ImageRef; people?: Person[]; logos?: LogoItem[]
  /** Speaker notes: what to say over the slide. Never drawn on it; the presenter view shows it. */
  talk?: string
  /** A chart, table or number filled from a table's pivot (linked.ts); never drawn, and the checks read the body without it. */
  from?: LinkedFrom
}

/** `ids`: each slide's id, in the slides' order, where the deck has them: a link to a slide names its id. */
export interface Deck { style: Style; theme: Theme; accent?: string | null; footer: string; slides: Slide[]; ids?: string[] }
/** `sections`: every chapter divider in the deck, in order (the agenda lists them). */
/** `pages`: each slide id's page now, for links to a slide. */
export interface SlideContext { page: number; section: number; kicker: string; footer: string; sections?: { title: string; subtitle?: string }[]; pages?: Record<string, number> }
export interface Validation { errors: string[]; warnings: string[] }
