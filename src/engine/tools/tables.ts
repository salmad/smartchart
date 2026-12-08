/* Table tools: list, create and read tables and their rows. Rules, value formats and examples are in get_guide("table"). */
import { buildIndex } from '../roadmaps/index.js'
import { isPresetId, prefixFor, type PresetId } from '../roadmaps/presets.js'
import { keyOf } from '../roadmaps/fields.js'
import type { IssueEvent } from '../roadmaps/types.js'
import { matchesChips } from '../roadmaps/view.js'
import { pageArg, pageOut, pageSchema, type PageArg } from './pages.js'
import { ROW, TABLE, WORKSPACE, loaded, requireRequest, rowOf } from './table-input.js'
import { filterChips, rowOut, tableOut, todayUtc, treeRows } from './table-rows.js'
import { tableTextTools } from './table-text.js'
import { tableWriteTools } from './table-writes.js'
import { pivotTools } from './pivots.js'
import { READ, ToolError, WRITE, tool, type LoadedRoadmap } from './types.js'

function parseSince(s: string): number {
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return Date.parse(`${s}T00:00:00.000Z`)
  const ms = Date.parse(s)
  if (Number.isFinite(ms)) return ms
  throw new ToolError('bad_input', 'since: a date (YYYY-MM-DD).')
}

const eventOut = (t: LoadedRoadmap) => (e: IssueEvent) => {
  const row = e.issueId ? t.issues.find((i) => i.id === e.issueId) : undefined
  return { row: row ? keyOf(t.roadmap, row) : null, what: e.what, changes: e.changes, by: e.by, byClient: e.byClient, at: new Date(e.at).toISOString() }
}

export const tableTools = [
  tool<{ workspace?: string; limit?: number; cursor?: number }>({
    name: 'list_tables',
    title: 'List tables',
    group: 'tables',
    scope: 'account',
    annotations: READ,
    description: 'A workspace\'s tables (CRMs, trackers, roadmaps), newest first. Read get_guide("table") before your first table write.',
    input: { type: 'object', additionalProperties: false, properties: { workspace: WORKSPACE, limit: { type: 'integer', minimum: 1, maximum: 100 }, cursor: { type: 'integer', minimum: 0 } } },
    run: async (ctx, { workspace, limit = 25, cursor = 0 }) => {
      const got = await ctx.port.listRoadmaps(limit, cursor, workspace)
      return {
        result: {
          workspace: got.workspaceId,
          tables: got.roadmaps.map((r) => ({ table: r.roadmapId, name: r.name, updated: r.updated, parent: r.parent && pageOut(r.parent) })),
          ...(got.next !== undefined ? { next: got.next } : {}),
        },
      }
    },
  }),

  tool<{ name: string; preset: PresetId; request: string; workspace?: string; parent?: PageArg }>({
    name: 'create_table',
    title: 'Create a table',
    group: 'tables',
    scope: 'createRoadmap',
    annotations: WRITE,
    description: 'Start a table from a preset: blank, roadmap or investors (a CRM). Give the user links.edit.',
    input: {
      type: 'object',
      additionalProperties: false,
      required: ['name', 'preset', 'request'],
      properties: { name: { type: 'string' }, preset: { type: 'string', enum: ['blank', 'roadmap', 'investors'] }, request: { type: 'string' }, workspace: WORKSPACE, parent: pageSchema('Put the table under this page.') },
    },
    run: async (ctx, { name, preset, request, workspace, parent }) => {
      requireRequest(request)
      const trimmed = name.trim().slice(0, 200)
      if (!trimmed) throw new ToolError('bad_input', 'Every table needs a name.')
      if (!isPresetId(preset)) throw new ToolError('bad_input', 'preset: blank, roadmap or investors.')
      const under = parent === undefined ? undefined : pageArg(parent, 'parent')
      return {
        result: { table: ctx.port.newRoadmapId() },
        roadmapCreate: { name: trimmed, prefix: prefixFor(trimmed), preset },
        workspaceId: workspace,
        ...(under ? { parent: under } : {}),
      }
    },
  }),

  tool<{ table: string }>({
    name: 'get_table',
    title: 'Open a table',
    group: 'tables',
    scope: 'roadmap',
    annotations: READ,
    description: 'A table\'s columns (built-ins and fields with their options and formats), pivots, sprints and row count. Rows come from list_rows.',
    input: { type: 'object', additionalProperties: false, required: ['table'], properties: { table: TABLE } },
    run: async (ctx) => ({ result: tableOut(loaded(ctx), todayUtc(ctx.now()), ctx.links?.edit ?? '') }),
  }),

  tool<{ table: string; filter?: Record<string, unknown>; limit?: number; cursor?: number }>({
    name: 'list_rows',
    title: 'List rows',
    group: 'tables',
    scope: 'roadmap',
    annotations: READ,
    description: 'Rows in table order, with the values of the columns that are on. filter: { column: value or [values] }.',
    input: {
      type: 'object',
      additionalProperties: false,
      required: ['table'],
      properties: { table: TABLE, filter: { type: 'object', additionalProperties: true }, limit: { type: 'integer', minimum: 1, maximum: 200 }, cursor: { type: 'integer', minimum: 0 } },
    },
    run: async (ctx, { filter = {}, limit = 100, cursor = 0 }) => {
      const t = loaded(ctx), today = todayUtc(ctx.now()), idx = buildIndex([...t.issues])
      const chips = filterChips(t, filter)
      const matched = treeRows(idx).filter((i) => matchesChips(i, chips, today, idx))
      return {
        result: {
          rows: matched.slice(cursor, cursor + limit).map((i) => rowOut(t, i, today, idx)),
          ...(cursor + limit < matched.length ? { next: cursor + limit } : {}),
        },
      }
    },
  }),

  tool<{ table: string; row: string }>({
    name: 'get_row',
    title: 'Open a row',
    group: 'tables',
    scope: 'roadmap',
    annotations: READ,
    description: 'One row with its text (Markdown) and rev, comments and activity.',
    input: { type: 'object', additionalProperties: false, required: ['table', 'row'], properties: { table: TABLE, row: ROW } },
    run: async (ctx, { row }) => {
      const t = loaded(ctx), r = rowOf(t, row)
      const detail = await ctx.port.issueDetail(t.roadmap.id, r.id)
      if (!detail) throw new ToolError('not_found', `No row ${row} in this table.`, 'list_rows shows the rows and their keys.')
      return {
        result: {
          ...rowOut(t, r, todayUtc(ctx.now())),
          text: detail.body.replace(/^---\n[\s\S]*?\n---\n\n?/, ''),
          rev: detail.bodyRev,
          comments: detail.comments,
          activity: detail.events.map(eventOut(t)),
        },
      }
    },
  }),

  ...tableWriteTools,
  ...tableTextTools,
  ...pivotTools,

  tool<{ table: string; since: string }>({
    name: 'list_changes',
    title: 'List changes',
    group: 'tables',
    scope: 'roadmap',
    annotations: READ,
    description: 'What changed in a table since a date (YYYY-MM-DD or ISO time), oldest first.',
    input: { type: 'object', additionalProperties: false, required: ['table', 'since'], properties: { table: TABLE, since: { type: 'string' } } },
    run: async (ctx, { since }) => {
      const t = loaded(ctx)
      const evs = await ctx.port.roadmapEventsSince(t.roadmap.id, parseSince(since))
      if (evs === null) throw new ToolError('not_found', 'No such table.', 'list_tables shows your tables.')
      return { result: { changes: evs.map(eventOut(t)) } }
    },
  }),
]
