/* A doc's linked figures on any write but recalculate (linked.ts guardLinks): links kept, dismissed or removed, never
   made; a caption edit clears the report; an edit to linked data comes back as L2. The docs PUT and the doc tools share it. */
import { editedMessage, guardLinks, type LinkedBody } from '../linked.js'
import type { Doc, FigureBlock } from './types.js'

const figures = (d: Doc) => d.blocks.filter((b): b is FigureBlock => b.type === 'figure')

/** `names` gives the table and pivot names for L2; without it the ids stand in. */
export function guardDocLinks(before: Doc | null, after: Doc, names?: (table: string, pivot: string) => [string, string]): { refused: string } | { doc: Doc; warnings: string[] } {
  const g = guardLinks(figures(before ?? { title: '', blocks: [] }).map((f) => ({ ...f, body: f.body as LinkedBody })), figures(after).map((f) => ({ ...f, body: f.body as LinkedBody })))
  if ('refused' in g) return g
  const byId = new Map(g.after.map((f) => [f.id, f]))
  const doc = { ...after, blocks: after.blocks.map((b) => (b.type === 'figure' ? ({ ...b, body: byId.get(b.id)?.body ?? b.body } as FigureBlock) : b)) }
  const warnings = g.edited.map(({ id, from }) => `#${id}: ${editedMessage(...(names?.(from.table, from.pivot) ?? [from.table, from.pivot]))}`)
  return { doc, warnings }
}
