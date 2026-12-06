/* recalculate (research R9): links a doc figure to a table's pivot, or refreshes linked figures, through the shared core
   (linked-calc.ts) with the caller's own access, and returns the doc for the doc service to save, so versions record it.
   Every other agent write may keep, dismiss or remove a link, never make one (docs/links.ts). */
import { createFigure, identify } from '../docs/ops.js'
import type { Doc, FigureBlock, FigureBody } from '../docs/types.js'
import { LINKED_FORMS, linkMessages, type LinkedBody, type LinkedForm } from '../linked.js'
import { linkedBody, linkReader, recalculated, Refused, type LinkPort } from '../linked-calc.js'
import { ToolError, WRITE, tool, type ToolContext } from './types.js'

/** The core's port over the caller's account. */
export const linkPort = (ctx: ToolContext): LinkPort => linkReader({
  table: (id) => ctx.port.loadRoadmap(id),
  workspaceName: async (id) => (await ctx.port.workspaces()).find((w) => w.workspaceId === id)?.name ?? null,
  now: ctx.now,
})

const figuresOf = (doc: Doc) => identify(doc).flatMap(({ id, block }) => (block.type === 'figure' ? [{ id, block }] : []))
const refused = (r: Refused) => new ToolError('refused', r.msg, 'Nothing was changed.')

export const recalculateTools = [
  tool<{ docId: string; request: string; figure?: string; all?: boolean; from?: { table: string; pivot: string; form: LinkedForm }; after?: string }>({
    name: 'recalculate',
    title: 'Recalculate linked figures',
    group: 'tables',
    scope: 'doc',
    annotations: WRITE,
    description: 'Refresh a doc figure linked to a table Pivot (figure, or all), or link one: from { table, pivot, form } with after (a new figure) or figure. The only way to write a link.',
    input: {
      type: 'object',
      additionalProperties: false,
      required: ['docId', 'request'],
      properties: {
        docId: { type: 'string' },
        request: { type: 'string' },
        figure: { type: 'string', description: 'A figure blockId.' },
        all: { type: 'boolean' },
        from: { type: 'object', additionalProperties: false, required: ['table', 'pivot', 'form'], properties: { table: { type: 'string' }, pivot: { type: 'string' }, form: { type: 'string', enum: [...LINKED_FORMS] } } },
        after: { type: 'string', description: 'A blockId, "start" or "end".' },
      },
    },
    run: async (ctx, { request, figure, all, from, after }) => {
      if (!request?.trim()) throw new ToolError('bad_input', "request: the user's own words.")
      const file = ctx.file
      if (!file) throw new ToolError('bad_input', 'No doc.', 'Pass docId.')
      if ([figure !== undefined || from !== undefined, !!all].filter(Boolean).length !== 1 || (from && (figure === undefined) === (after === undefined))) {
        throw new ToolError('bad_input', 'Give figure, all, or from with after (a new figure) or figure.')
      }
      const port = linkPort(ctx), ws = file.workspaceId, figures = figuresOf(file.doc)
      const target = figure === undefined ? null : figures.find((f) => f.id === figure)
      if (figure !== undefined && !target) throw new ToolError('not_found', `No figure ${figure}.`, 'get_doc shows the blocks.')
      const put = (doc: Doc, bodies: Map<FigureBlock, LinkedBody>): Doc => ({ ...doc, blocks: doc.blocks.map((b) => (b.type === 'figure' && bodies.has(b) ? { ...b, body: bodies.get(b) as FigureBody } : b)) })

      // Link: a new figure after a block, or an existing one of the same kind.
      if (from) {
        if (target && target.block.kind !== from.form) throw new ToolError('bad_input', `${figure} is a ${target.block.kind}; link it as one, or add a new figure with after.`)
        if (target) {
          const r = await recalculated(port, target.block.body as LinkedBody, ws, from)
          if (r instanceof Refused) throw refused(r)
          return { result: { figures: [{ blockId: target.id, linked: true }], rev: ctx.rev }, file: { ...file, doc: put(file.doc, new Map([[target.block, r.body]])) } }
        }
        const body = await linkedBody(port, from, ws)
        if (body instanceof Refused) throw refused(body)
        const made = createFigure(file.doc, after ?? 'end', from.form, body as FigureBody)
        if (typeof made === 'string') throw new ToolError(made.startsWith('No block') ? 'not_found' : 'bad_input', made)
        return { result: { figures: [{ blockId: made.ids[0], linked: true }], rev: ctx.rev }, file: { ...file, doc: made.doc } }
      }

      // Refresh: one figure, or every linked one.
      const linked = figures.filter((f) => (f.block.body as LinkedBody).from)
      const chosen = all ? linked : linked.filter((f) => f.id === figure)
      if (!all && !chosen.length) throw new ToolError('bad_input', `${figure} is not linked to a table.`, 'Link it with from.')
      if (!chosen.length) throw new ToolError('bad_input', 'No figure in this doc is linked to a table.')
      const out: Record<string, unknown>[] = [], next: string[] = [], bodies = new Map<FigureBlock, LinkedBody>()
      for (const { id, block } of chosen) {
        const r = await recalculated(port, block.body as LinkedBody, ws)
        if (r instanceof Refused) { out.push({ blockId: id, refused: r.msg }); continue }
        bodies.set(block, r.body)
        out.push({ blockId: id, recalculated: true, ...(r.changed ? { changed: r.changed } : {}), ...(r.more ? { more: r.more } : {}), ...(r.dropped ? { dropped: r.dropped } : {}) })
        if (r.body.from) for (const m of linkMessages(r.body.from, 'doc')) next.push(`${id}: ${m.msg}`)
      }
      if (!bodies.size) throw new ToolError('refused', String(out[0].refused), 'Nothing was changed.')
      return { result: { figures: out, ...(next.length ? { next } : {}), rev: ctx.rev }, file: { ...file, doc: put(file.doc, bodies) } }
    },
  }),
]
