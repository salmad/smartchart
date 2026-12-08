/* A linked figure as the read tools show it (contracts/table-tools.md "Linked figures from other tools"): the stored link
   with its table's and pivot's names. The stored `from` keeps ids, so a slide or figure read and written back is the
   same link; this view sits beside it. Reads never fail on a link: a source that is gone is said. */
import { NO_TABLE, linkReader, type LinkPort } from '../linked-calc.js'
import type { LinkedFrom } from '../linked.js'
import type { ToolContext } from './types.js'

/** The link core's port over the caller's account; tables are read once per call. */
export const linkPort = (ctx: ToolContext): LinkPort => linkReader({
  table: (id) => ctx.port.loadRoadmap(id),
  workspaceName: async (id) => (await ctx.port.workspaces()).find((w) => w.workspaceId === id)?.name ?? null,
  now: ctx.now,
})

export interface LinkView extends LinkedFrom { tableName?: string; pivotName?: string; missing?: string }

/** Each link with its names, or what is missing. */
export function linkViewer(ctx: ToolContext): (from: LinkedFrom) => Promise<LinkView> {
  const port = linkPort(ctx)
  return async (from) => {
    const t = await port.table(from.table)
    if (!t) return { missing: NO_TABLE, ...from }
    const p = t.roadmap.pivots.find((x) => x.id === from.pivot)
    return { tableName: t.roadmap.name, ...(p ? { pivotName: p.name } : { missing: `${t.roadmap.name} no longer has this pivot. Unlink to keep the figure as it is.` }), ...from }
  }
}
