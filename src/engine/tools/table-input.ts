/* How the table tools take their arguments and save: the table they act on, the user's words, and one op written
   through the port with its refusal in plain words. */
import { NO_EDIT } from '../pages/tree.js'
import type { RoadmapOp } from '../roadmaps/ops.js'
import type { Issue } from '../roadmaps/types.js'
import { ToolError, type LoadedRoadmap, type ToolContext } from './types.js'

export const TABLE = { type: 'string', description: 'The table id from list_tables or create_table.' } as const
export const ROW = { type: 'string', description: 'A row key (INV-3) or id.' } as const
export const REQUEST = { type: 'string', description: "The user's own words." } as const
export const WORKSPACE = { type: 'string', description: 'A workspaceId from list_workspaces; leave it out for the one the user opened last.' } as const

export function requireRequest(request: string): string {
  const trimmed = request.trim()
  if (!trimmed) throw new ToolError('bad_input', "request: the user's own words.")
  return trimmed.slice(0, 300)
}

export const loaded = (ctx: ToolContext): LoadedRoadmap => {
  if (!ctx.roadmap) throw new ToolError('bad_input', 'No table.', 'Pass table.')
  return ctx.roadmap
}

/** A row's id from its id or its key (INV-3, the prefix in any case); deleted rows count. */
export function rowId(t: LoadedRoadmap, idOrKey: string): string | null {
  if (t.issues.some((i) => i.id === idOrKey)) return idOrKey
  const m = idOrKey.trim().match(/^([A-Za-z][A-Za-z0-9]*)-(\d+)$/)
  if (!m || m[1].toUpperCase() !== t.roadmap.prefix.toUpperCase()) return null
  return t.issues.find((i) => i.number === Number(m[2]))?.id ?? null
}

export function rowOf(t: LoadedRoadmap, idOrKey: string): Issue {
  const id = rowId(t, idOrKey)
  const row = id ? t.issues.find((i) => i.id === id) : undefined
  if (!row) throw new ToolError('not_found', `No row ${idOrKey} in this table.`, 'list_rows shows the rows and their keys.')
  return row
}

const BUSY = 'Busy, try again.'

/** A store's refusal as the agent reads it. */
export function refusal(said: string): ToolError {
  if (said === 'foreign') return new ToolError('not_found', 'No such table or row.', 'list_tables shows your tables.')
  if (said === BUSY || said === 'conflict') return new ToolError('conflict', BUSY, 'Call it again.')
  if (said === NO_EDIT) return new ToolError('refused', NO_EDIT, 'Ask an owner of the workspace to make you an editor.')
  if (said.endsWith('is switched off for this table.')) return new ToolError('refused', said, SWITCH_ON)
  return new ToolError('refused', said, 'Fix it and call again; nothing was changed.')
}

/** The fix for a write to a built-in that is off (contracts/check-messages.md). */
export const SWITCH_ON = 'Switch it on with set_table builtins first.'

/** Save one op; a refusal comes back as its sentence so a batch can go on. */
export async function save(ctx: ToolContext, op: RoadmapOp): Promise<{ changed: Issue[] } | { refused: string }> {
  const t = loaded(ctx)
  const said = await ctx.port.saveRoadmap(t.roadmap.id, op, ctx.client ?? 'agent')
  if (typeof said !== 'string') return { changed: said.changed }
  if (said === 'foreign' || said === BUSY || said === NO_EDIT) throw refusal(said)
  return { refused: said }
}

/** The table as it is after a write. */
export async function reload(ctx: ToolContext): Promise<LoadedRoadmap> {
  const fresh = await ctx.port.loadRoadmap(loaded(ctx).roadmap.id)
  if (!fresh) throw refusal('foreign')
  return fresh
}
