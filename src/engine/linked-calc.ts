/* Recalculate's core (research R9): a link's pivot computed over its table and merged into the figure. One function for
   every writer: the recalculate tool (MCP, REST, the in-app agent) and the doc editor, which applies the result to its
   draft so Save records it as one version. The caller's port reads the table with the caller's own access. */
import { diffValues, mergeLinked, settled, type LinkedBody, type LinkedForm, type LinkedFrom } from './linked.js'
import { pivotBody, pivotResult, type PivotBody } from './roadmaps/pivot.js'
import type { Issue, MemberLite, Pivot, Roadmap } from './roadmaps/types.js'

export interface LinkedTable { roadmap: Roadmap; issues: readonly Issue[]; members: readonly MemberLite[] }
export interface LinkPort {
  /** The table, or null when it is gone or the caller can't read it. */
  table(id: string): Promise<LinkedTable | null>
  /** A workspace's name, for the refusal that names it. */
  workspaceName(id: string): Promise<string | null>
  now(): number
}

/** At most this many series in a linked chart; more reads better as a table. */
export const MAX_LINKED_SERIES = 12
export const NO_TABLE = 'Source table not found. Unlink to keep the figure as it is.'
const norm = (s: string) => s.trim().toLowerCase()
const todayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/** Why a link can't be filled now, as the maker reads it. */
export class Refused { constructor(readonly msg: string) {} }

/** Tables read once per call, however many figures name them. */
export function linkReader(port: LinkPort): LinkPort {
  const seen = new Map<string, Promise<LinkedTable | null>>()
  return { ...port, table: (id) => { let t = seen.get(id); if (!t) { t = port.table(id).catch(() => null); seen.set(id, t) } return t } }
}

/** A table's pivot (by id, or by name when linking) as a figure of `form`, or why not. `workspaceId` is the page's:
    a link never crosses workspaces. `stored`: the link exists already, so a refusal says what changed ("now has rows"). */
export async function pivotFill(port: LinkPort, link: { table: string; pivot: string; form: LinkedForm }, workspaceId: string | undefined, stored: boolean): Promise<{ body: PivotBody; pivot: Pivot; table: string } | Refused> {
  const t = await port.table(link.table)
  if (!t) return new Refused(NO_TABLE)
  if (workspaceId && t.roadmap.workspaceId !== workspaceId) {
    const name = await port.workspaceName(workspaceId)
    return new Refused(`This table is in another workspace; link a table from ${name ?? 'this page’s workspace'}.`)
  }
  const p = t.roadmap.pivots.find((x) => x.id === link.pivot) ?? t.roadmap.pivots.find((x) => norm(x.name) === norm(link.pivot))
  if (!p) return new Refused(`${t.roadmap.name} no longer has the pivot this figure was made from. Unlink to keep the figure as it is.`)
  const r = pivotResult(t, p, t.members, todayOf(port.now()))
  if ('broken' in r) return new Refused(r.broken)
  if (link.form === 'number' && (p.rows || p.split)) {
    return new Refused(`${p.name}${stored ? ' now' : ''} has ${p.rows ? 'rows' : 'a split'}, so it can't fill a single number. Make it a chart or table, or change the pivot.`)
  }
  if (link.form === 'chart' && (r.split?.length ?? 1) > MAX_LINKED_SERIES) return new Refused(`${p.name} splits into ${r.split?.length} series; a chart takes ${MAX_LINKED_SERIES}. Make it a table, or change the pivot.`)
  return { body: pivotBody(r, link.form, p.name), pivot: p, table: t.roadmap.name }
}

/** A figure being linked says where its figures come from: the table, until the maker writes their own source. */
const sourced = <B extends LinkedBody>(body: B, table: string): B => (body.source?.trim() || body.footnote?.trim() ? body : { ...body, source: table })

/** A new figure's body linked to a pivot: its data, the pivot's name as the caption (a number carries its own), the
    table as its source, and the link. */
export async function linkedBody(port: LinkPort, link: { table: string; pivot: string; form: LinkedForm }, workspaceId: string | undefined): Promise<LinkedBody & { caption?: string } | Refused> {
  const fill = await pivotFill(port, link, workspaceId, false)
  if (fill instanceof Refused) return fill
  const from: LinkedFrom = { table: link.table, pivot: fill.pivot.id, form: link.form, at: new Date(port.now()).toISOString() }
  return sourced({ ...(link.form === 'number' ? {} : { caption: fill.pivot.name }), ...fill.body, from }, fill.table)
}

export interface Recalculated { body: LinkedBody; changed?: LinkedFrom['changed']; more?: number; dropped?: string[] }

/** An existing figure linked now (`link`), or refreshed from its own link: its data replaced, its looks and words kept,
    the link's report written. A first link reports nothing: there were no linked figures to compare with. */
export async function recalculated(port: LinkPort, body: LinkedBody, workspaceId: string | undefined, link?: { table: string; pivot: string; form: LinkedForm }): Promise<Recalculated | Refused> {
  const from = link ?? body.from
  if (!from) return new Refused('This figure is not linked to a table.')
  const fill = await pivotFill(port, from, workspaceId, !link)
  if (fill instanceof Refused) return fill
  const merged = mergeLinked(body, from.form, fill.body)
  const at = new Date(port.now()).toISOString()
  if (link) return { body: sourced({ ...merged.body, from: { table: link.table, pivot: fill.pivot.id, form: link.form, at } }, fill.table) }
  const { changed, more } = diffValues(body, merged.body, from.form)
  const report = { ...(changed.length ? { changed, ...(more ? { more } : {}) } : {}), ...(merged.dropped.length ? { dropped: merged.dropped } : {}) }
  return { body: { ...merged.body, from: { ...settled(body.from as LinkedFrom), at, ...report } }, ...report }
}

/** The table and pivot names of `links`, for L2's message ("Linked to Investors · Pipeline by stage"); ids where a
    table or pivot can't be read. */
export async function linkNames(port: LinkPort, links: readonly { table: string; pivot: string }[]): Promise<(table: string, pivot: string) => [string, string]> {
  const tables = new Map<string, LinkedTable | null>()
  for (const l of links) if (!tables.has(l.table)) tables.set(l.table, await port.table(l.table))
  return (table, pivot) => {
    const t = tables.get(table)
    return [t?.roadmap.name ?? table, t?.roadmap.pivots?.find((p) => p.id === pivot)?.name ?? pivot]
  }
}
