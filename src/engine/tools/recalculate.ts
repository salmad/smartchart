/* recalculate (research R9): links a doc figure or a slide to a table's pivot, or refreshes linked ones, through the
   shared core (linked-calc.ts) with the caller's own access, and returns the page for its service to save, so versions
   record it. Every other agent write may keep, dismiss or remove a link, never make one (docs/links.ts, slides/links.ts). */
import { createFigure, identify } from '../docs/ops.js'
import type { Doc, FigureBlock, FigureBody } from '../docs/types.js'
import { LINKED_FORMS, linkMessages, type LinkedBody, type LinkedForm } from '../linked.js'
import { linkedBody, linkReader, recalculated, Refused, type LinkPort } from '../linked-calc.js'
import { linkWhere } from '../slides/links.js'
import type { Slide } from '../types.js'
import { insertIndex, newSlideId } from './doc.js'
import { ToolError, WRITE, tool, type DeckDoc, type HandlerOut, type ToolContext } from './types.js'
import { writeSlide } from './write.js'

/** The core's port over the caller's account. */
export const linkPort = (ctx: ToolContext): LinkPort => linkReader({
  table: (id) => ctx.port.loadRoadmap(id),
  workspaceName: async (id) => (await ctx.port.workspaces()).find((w) => w.workspaceId === id)?.name ?? null,
  now: ctx.now,
})

const figuresOf = (doc: Doc) => identify(doc).flatMap(({ id, block }) => (block.type === 'figure' ? [{ id, block }] : []))
const refused = (r: Refused) => new ToolError('refused', r.msg, 'Nothing was changed.')

type Input = { docId?: string; deckId?: string; request: string; figure?: string; all?: boolean; from?: { table: string; pivot: string; form: LinkedForm }; after?: string; title?: string; subtitle?: string }
type Report = { changed?: unknown; more?: number; dropped?: string[] }
const reported = (r: Report) => ({ ...(r.changed ? { changed: r.changed } : {}), ...(r.more ? { more: r.more } : {}), ...(r.dropped ? { dropped: r.dropped } : {}) })

/** A slide written through the one slide write (autofix, validate, resolve "auto", fit), the link kept as recalculate made it. */
async function written(ctx: ToolContext, slide: Slide, request: string) {
  try { return await writeSlide(ctx, slide, request) }
  catch (e) { if (e instanceof ToolError) return new Refused(e.message); throw e }
}

async function onDeck(ctx: ToolContext, deck: DeckDoc, { request, figure, all, from, after, title, subtitle }: Input): Promise<HandlerOut> {
  const port = linkPort(ctx), ws = deck.workspaceId, doc = structuredClone(deck)
  const target = figure === undefined ? null : doc.slides.find((s) => s.id === figure)
  if (figure !== undefined && !target) throw new ToolError('not_found', `No slide ${figure}.`, 'get_deck shows the slides.')
  const place = (id: string, w: Exclude<Awaited<ReturnType<typeof written>>, Refused>) => {
    const i = doc.slides.findIndex((s) => s.id === id)
    doc.slides[i] = { ...doc.slides[i], slide: w.slide, issues: w.issues, warnings: w.warnings, checks: [] }
  }

  // Link: a new slide after another, or an existing one of the same kind.
  if (from) {
    if (target && target.slide.template !== from.form) throw new ToolError('bad_input', `${figure} is a ${target.slide.template} slide; link it as one, or add a new slide with after.`)
    if (target) {
      const r = await recalculated(port, target.slide as LinkedBody, ws, from)
      if (r instanceof Refused) throw refused(r)
      const w = await written(ctx, r.body as Slide, request)
      if (w instanceof Refused) throw refused(w)
      place(target.id, w)
      return { result: { figures: [{ slideId: target.id, linked: true }], rev: ctx.rev }, deck: doc, events: [{ slideId: target.id, what: 'updated', paths: ['from'] }] }
    }
    const body = await linkedBody(port, from, ws)
    if (body instanceof Refused) throw refused(body)
    // The slide's words are the writer's (a pitch slide needs its subtitle); the pivot's name titles it otherwise.
    const { caption, ...rest } = body, head = title?.trim() || caption
    const w = await writeSlide(ctx, { template: from.form, ...(head ? { title: head } : {}), ...(subtitle?.trim() ? { subtitle: subtitle.trim() } : {}), ...rest }, request)
    const id = newSlideId(doc)
    doc.slides.splice(insertIndex(doc, after), 0, { id, slide: w.slide, issues: w.issues, warnings: w.warnings, checks: [] })
    return { result: { figures: [{ slideId: id, linked: true }], rev: ctx.rev }, deck: doc, events: [{ slideId: id, what: 'created', paths: [] }] }
  }

  // Refresh: one slide, or every linked one.
  const linked = doc.slides.filter((s) => s.slide.from)
  const chosen = all ? linked : linked.filter((s) => s.id === figure)
  if (!all && !chosen.length) throw new ToolError('bad_input', `${figure} is not linked to a table.`, 'Link it with from.')
  if (!chosen.length) throw new ToolError('bad_input', 'No slide in this deck is linked to a table.')
  const out: Record<string, unknown>[] = [], next: string[] = [], done: string[] = []
  for (const { id, slide } of chosen) {
    const r = await recalculated(port, slide as LinkedBody, ws)
    const w = r instanceof Refused ? r : await written(ctx, r.body as Slide, request)
    if (w instanceof Refused) { out.push({ slideId: id, refused: w.msg }); continue }
    place(id, w)
    done.push(id)
    out.push({ slideId: id, recalculated: true, ...reported(r as Report) })
    if (w.slide.from) for (const m of linkMessages(w.slide.from, linkWhere(w.slide, doc.style))) next.push(`${id}: ${m.msg}`)
  }
  if (!done.length) throw new ToolError('refused', String(out[0].refused), 'Nothing was changed.')
  return { result: { figures: out, ...(next.length ? { next } : {}), rev: ctx.rev }, deck: doc, events: done.map((slideId) => ({ slideId, what: 'updated' as const, paths: ['from'] })) }
}

export const recalculateTools = [
  tool<Input>({
    name: 'recalculate',
    title: 'Recalculate linked figures',
    group: 'tables',
    scope: 'page',
    annotations: WRITE,
    description: 'Refresh a doc figure or slide linked to a table Pivot (figure, or all), or link one: from { table, pivot, form } with after (a new one) or figure. The only way to write a link.',
    input: {
      type: 'object',
      additionalProperties: false,
      required: ['request'],
      properties: {
        docId: { type: 'string' },
        deckId: { type: 'string' },
        request: { type: 'string' },
        figure: { type: 'string', description: 'A figure blockId or a slideId.' },
        all: { type: 'boolean' },
        from: { type: 'object', additionalProperties: false, required: ['table', 'pivot', 'form'], properties: { table: { type: 'string' }, pivot: { type: 'string' }, form: { type: 'string', enum: [...LINKED_FORMS] } } },
        after: { type: 'string', description: 'A blockId or slideId, "start" or "end".' },
        title: { type: 'string', description: "A new slide's title; else the pivot's name." },
        subtitle: { type: 'string', description: "A new slide's subtitle (pitch needs one)." },
      },
    },
    run: async (ctx, input) => {
      const { request, figure, all, from, after } = input
      if (!request?.trim()) throw new ToolError('bad_input', "request: the user's own words.")
      if ([figure !== undefined || from !== undefined, !!all].filter(Boolean).length !== 1 || (from && (figure === undefined) === (after === undefined))) {
        throw new ToolError('bad_input', 'Give figure, all, or from with after (a new one) or figure.')
      }
      if (ctx.deck) return onDeck(ctx, ctx.deck, input)
      const file = ctx.file
      if (!file) throw new ToolError('bad_input', 'No doc or deck.', 'Pass docId or deckId.')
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
        out.push({ blockId: id, recalculated: true, ...reported(r) })
        if (r.body.from) for (const m of linkMessages(r.body.from, 'doc')) next.push(`${id}: ${m.msg}`)
      }
      if (!bodies.size) throw new ToolError('refused', String(out[0].refused), 'Nothing was changed.')
      return { result: { figures: out, ...(next.length ? { next } : {}), rev: ctx.rev }, file: { ...file, doc: put(file.doc, bodies) } }
    },
  }),
]
