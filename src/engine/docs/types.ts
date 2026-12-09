/* A doc: front matter, then blocks. Text blocks are Markdown; a figure is a shared component whose body is the slide
   schema's JSON (no title, subtitle, kicker or talk), plus its furniture (caption, notes, source, footnote, takeaway). */
import type { Callout, Slide, Theme } from '../types.js'
import type { Meta } from '../alternatives.js'

export const FIGURE_KINDS = ['chart', 'table', 'number', 'cards', 'steps', 'summary', 'pair', 'image', 'team', 'logos', 'diagram', 'callout'] as const
export type FigureKind = (typeof FIGURE_KINDS)[number]
export type FigureBody = Omit<Partial<Slide>, 'template' | 'title' | 'subtitle' | 'kicker' | 'talk'> & Partial<Callout>

/** A list. `nested[i]` is the list under item i, when it has one (a bullet list may sit under a numbered item and the
    other way round); a list nests to `MAX_LIST_DEPTH` levels in all. */
export interface ListBlock { type: 'bullets' | 'numbered'; items: string[]; nested?: (ListBlock | null)[] }
export const MAX_LIST_DEPTH = 3

export type Block =
  | { type: 'heading'; level: 2 | 3; id: string; text: string }
  | { type: 'paragraph'; text: string }
  | ListBlock
  | { type: 'quote'; text: string }
  | { type: 'divider' }
  | { type: 'code'; lang: string; text: string }
  | { type: 'figure'; kind: FigureKind; id: string; body: FigureBody }
  /** A component block that did not parse: kept verbatim, so a typo never loses content. */
  | { type: 'raw'; text: string }
  /** Alternatives to show a run of blocks (spec 003): `blocks` is the shown alternative, ordinary and editable; `others` are the
      alternatives as Markdown, as the file writes them. Groups do not nest. */
  | { type: 'alternatives'; id: string; shown: Meta; blocks: Block[]; others: DocAlt[] }
export type FigureBlock = Extract<Block, { type: 'figure' }>
export interface DocAlt { meta: Meta; markdown: string }
export type AlternativesBlock = Extract<Block, { type: 'alternatives' }>
export type CodeBlock = Extract<Block, { type: 'code' }>

export interface Doc { title: string; subtitle?: string; theme?: Theme; accent?: string; blocks: Block[] }
/** `errors` read "line 12: …", counting from the file's first line. */
export interface Parsed { doc: Doc; errors: string[] }
