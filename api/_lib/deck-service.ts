// Runs one tool for one caller: check input, load the deck (by the user's role in its workspace), run the handler, save with rev
// (a conflict reloads and runs again once), record events. Hosts (REST, MCP) only translate in and out.
import { checkInput } from '../../src/engine/tools/input.js'
import { userLookOf } from '../../src/engine/look.js'
import { dataFromDoc, docFromData } from '../../src/engine/tools/doc.js'
import { toolByName } from '../../src/engine/tools/index.js'
import { NO_EDIT } from '../../src/engine/pages/tree.js'
import { ToolError, type AccountPort, type ErrorCode, type ToolContext } from '../../src/engine/tools/types.js'
import type { JevFn } from '../../src/engine/agent/llm.js'
import type { Db } from './db.js'
import { serverJev } from './models.js'
import { DAILY_CALLS } from './quota.js'
import { overRate } from './rate.js'
import { recordVersion } from './versions.js'
import { runDocTool } from './doc-service.js'
import { roadmapAccount, runRoadmapTool } from './roadmap-service.js'
import { addImage, blobStore, DAILY_IMAGES, ImageError, type StoreFn } from './images.js'
import { guardSlideLinks } from '../../src/engine/slides/links.js'
import { linkNames } from '../../src/engine/linked-calc.js'
import { linkPort } from '../../src/engine/tools/recalculate.js'

/** `name`: the user's Neon Auth name, for their personal workspace when this is their first request ('' over a key). */
export interface Caller { user: { id: string; email: string; name?: string }; client: string; key: string }
export type ToolReply = { ok: true; result: Record<string, unknown> } | { ok: false; error: { code: ErrorCode; message: string; fix?: string } }

const fail = (code: ErrorCode, message: string, fix?: string): ToolReply => ({ ok: false, error: { code, message, ...(fix ? { fix } : {}) } })
const newDeckId = () => `d_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const VIEW_DECK = new ToolError('refused', 'You can view this deck, not edit it.', 'Ask an owner of its workspace to make you an editor.')
const VIEW_WORKSPACE = new ToolError('refused', 'You can view this workspace, not add to it.', 'Pick a workspace where you are an editor (list_workspaces).')
const noWorkspace = (id: string) => new ToolError('not_found', `No workspace ${id}.`, 'list_workspaces shows your workspaces.')
/** Only these write a slide's link; any other deck write may keep, dismiss or remove one (slides/links.ts). A restore puts
    back links as they were. */
const LINK_WRITERS = new Set(['recalculate', 'restore_version'])

export async function runTool(name: string, input: unknown, caller: Caller, deps: { db: Db; origin: string; jev?: JevFn; now?: () => number; store?: StoreFn | null; fetch?: typeof fetch }): Promise<ToolReply> {
  const { db, origin } = deps, now = deps.now ?? Date.now, uid = caller.user.id
  const t = toolByName(name)
  if (!t) return fail('bad_input', `Unknown tool ${name}.`, 'tools/list shows the tools.')
  const problems = checkInput(t.input, input ?? {})
  if (problems.length) return fail('bad_input', problems.join(' | '))
  if (await overRate(db, caller.key, now())) return fail('rate', 'Too many calls this minute.', 'Wait a minute, then continue.')
  // A key acts across all of its user's workspaces; their first request makes their personal one.
  await db.ensureWorkspace({ ...caller.user, name: caller.user.name ?? '' })
  /** Most recently used first: the first is the default. */
  const workspaces = () => db.listWorkspaces(uid)
  /** Why a write on a deck was refused: a viewer is told so; anyone else hears it doesn't exist. */
  const refusal = async (deckId: string) => await db.deckRole(uid, deckId) === 'viewer' ? VIEW_DECK : new ToolError('not_found', `No deck ${deckId}.`, 'list_decks shows your decks.')

  const port: AccountPort = {
    email: caller.user.email,
    callsLeftToday: async () => Math.max(0, DAILY_CALLS - await db.callsToday(uid)),
    workspaces: async () => (await workspaces()).map((w) => ({ workspaceId: w.id, name: w.name, role: w.role })),
    listDecks: async (limit, cursor, workspaceId) => {
      const mine = await workspaces(), ws = workspaceId ?? mine[0]?.id ?? ''
      if (!mine.some((w) => w.id === ws)) throw noWorkspace(ws)
      const all = await db.listDecks(uid, ws), page = all.slice(cursor, cursor + limit)
      return { workspaceId: ws, decks: page.map((d) => ({ deckId: d.id, name: d.name, style: d.style === 'pitch' ? 'pitch' : 'consulting', slides: d.slides, updated: d.updated, shared: !!d.shared, parent: d.parent })),
        ...(cursor + limit < all.length ? { next: cursor + limit } : {}) }
    },
    share: async (deckId, on) => {
      const tok = await db.shareDeck(uid, deckId, on)
      if (tok === undefined) throw await refusal(deckId)
      return tok ? `${origin}/s/${tok}` : null
    },
    newDeckId,
    newDocId: () => `doc_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    listDocs: async (limit, cursor, workspaceId) => {
      const mine = await workspaces(), ws = workspaceId ?? mine[0]?.id ?? ''
      if (!mine.some((w) => w.id === ws)) throw noWorkspace(ws)
      const all = await db.listDocs(uid, ws), page = all.slice(cursor, cursor + limit)
      return { workspaceId: ws, docs: page.map((d) => ({ docId: d.id, name: d.name, updated: d.updated, parent: d.parent })), ...(cursor + limit < all.length ? { next: cursor + limit } : {}) }
    },
    movePage: (page, to) => db.movePage(uid, page, to),
    versions: (deckId) => db.listVersions(uid, deckId),
    blobs: (deckId, hashes) => db.blobs(uid, deckId, hashes),
    docVersions: (docId) => db.listDocVersions(uid, docId),
    docBlobs: (docId, hashes) => db.docBlobs(uid, docId, hashes),
    docComments: async (docId) => {
      const c = await db.docComments(uid, docId)
      if (c === null) throw new ToolError('not_found', `No doc ${docId}.`, 'list_docs shows your docs.')
      return c
    },
    docComment: (docId, op, by, now) => db.docComment(uid, docId, op, { id: `c_${now.toString(36)}`, by, now }),
    docProposals: async (docId) => {
      const p = await db.docProposals(uid, docId)
      if (p === null) throw new ToolError('not_found', `No doc ${docId}.`, 'list_docs shows your docs.')
      return p
    },
    docProposal: (docId, op, _by, now) => db.docProposal(uid, docId, op, { id: `p_${now.toString(36)}${Math.random().toString(36).slice(2, 5)}` }),
    ...roadmapAccount(db, uid, caller.client, workspaces),
    addImage: async (img) => {
      const store = deps.store === undefined ? blobStore() : deps.store
      if (!store) throw new ToolError('refused', 'Pictures are not set up on this server.', 'Tell the user; slides without pictures still work.')
      if (await db.bumpRate(`img:${uid}`, Math.floor(now() / 86_400_000)) > DAILY_IMAGES) throw new ToolError('quota', `At most ${DAILY_IMAGES} pictures a day.`, 'Reuse a src you already have, or continue tomorrow.')
      try { return await addImage(img, { store, fetch: deps.fetch }) }
      catch (e) { if (e instanceof ImageError) throw new ToolError('bad_input', e.message, e.fix); throw e }
    },
  }
  const jev = deps.jev ?? serverJev({ userId: uid, db })
  const { deckId, docId } = input as { deckId?: string; docId?: string }
  const userLook = userLookOf(await db.getUserLook(uid))
  // A tool on any page (recalculate) runs on the deck or the doc the call names.
  if (t.scope === 'page' && (deckId === undefined) === (docId === undefined)) return fail('bad_input', 'Give deckId or docId, not both.')
  const scope = t.scope === 'page' ? (deckId !== undefined ? 'deck' : 'doc') : t.scope

  try {
    if (scope === 'doc' || scope === 'createDoc') return await runDocTool({ tool: { ...t, scope }, input, uid, client: caller.client, db, origin, now, port, jev, workspaces, userLook })
    if (t.scope === 'roadmap' || t.scope === 'createRoadmap') return await runRoadmapTool({ tool: t, input, uid, client: caller.client, db, origin, now, port, jev, workspaces, userLook })
    for (let attempt = 0; ; attempt++) {
      let ctx: ToolContext = { deck: null, rev: 0, roadmap: null, userLook, links: null, presence: {}, file: null, docPresence: {}, port, jev, now, client: caller.client }
      let row: Awaited<ReturnType<Db['getDeck']>> = null
      if (scope === 'deck') {
        row = deckId ? await db.getDeck(uid, deckId) : null
        if (!row) return fail('not_found', `No deck ${deckId}.`, 'list_decks shows your decks.')
        const meta = await db.getDeckMeta(uid, row.id)
        ctx = { ...ctx, deck: { ...docFromData(row.id, row.name, row.data, userLook), ...(row.workspaceId ? { workspaceId: row.workspaceId } : {}) }, rev: row.rev, presence: meta?.presence ?? {},
          links: { edit: `${origin}/d/${row.id}`, share: meta?.share ? `${origin}/s/${meta.share}` : null } }
      }
      if (t.scope === 'create') ctx = { ...ctx, links: { edit: '', share: null } }
      const out = await t.run(ctx, input)
      if (!out.deck) return { ok: true, result: out.result }
      // Only recalculate writes a link; a title, subtitle or takeaway edit clears its report; an edit to linked data warns (L2).
      let linkWarnings: string[] = []
      if (scope === 'deck' && ctx.deck && !LINK_WRITERS.has(t.name)) {
        const g = guardSlideLinks(ctx.deck.slides, out.deck.slides)
        if ('refused' in g) throw new ToolError('refused', g.refused, 'Nothing was changed.')
        // The write ran its checks before the guard settled a report; L1 and L3 it found there no longer hold.
        const settled = new Set(g.slides.filter((s, i) => s !== out.deck?.slides[i]).map((s) => s.id))
        if (settled.has(String(out.result.slideId)) && Array.isArray(out.result.checks)) {
          const checks = (out.result.checks as string[]).filter((c) => !/^L[13]:/.test(c))
          out.result = { ...out.result, ...(checks.length ? { checks } : {}) }
          if (!checks.length) delete out.result.checks
        }
        out.deck = { ...out.deck, slides: g.slides }
        if (g.warnings.length) {
          const named = guardSlideLinks(ctx.deck.slides, out.deck.slides, await linkNames(linkPort(ctx), out.deck.slides.flatMap((s) => (s.slide.from ? [s.slide.from] : []))))
          linkWarnings = 'warnings' in named ? named.warnings : g.warnings
        }
      }
      const base = row?.rev ?? 0, chat = (row?.chat as object | null) ?? { history: [], messages: [], working: [] }
      const data = dataFromDoc(out.deck, row?.data)
      const workspaceId = t.scope === 'create' ? out.workspaceId ?? (out.parent ? undefined : (await workspaces())[0]?.id) : undefined
      const put = await db.putDeck(uid, out.deck.id, out.deck.name, data, chat, base, { named: !!out.named, workspaceId, parent: out.parent })
      if (put === 'foreign') {
        if (t.scope !== 'create') throw await refusal(out.deck.id)
        if (out.parent) throw new ToolError('refused', NO_EDIT, 'Create it in a workspace you can edit.')
        const role = (await workspaces()).find((w) => w.id === workspaceId)?.role
        throw role === 'viewer' ? VIEW_WORKSPACE : noWorkspace(workspaceId ?? '')
      }
      if (typeof put === 'object' && 'refused' in put) return fail('refused', put.refused, 'Choose another parent.')
      if (put === 'conflict') { if (attempt === 0) continue; return fail('conflict', 'The deck changed while this ran.', 'Call it again.') }
      // One version per request: an agent's writes for the same words, close together, group into one.
      // A write with no request (a move, a delete, a resolve) is its own version, named by the tool.
      const request = (input as { request?: unknown }).request, asked = out.label ?? (typeof request === 'string' && request.trim() ? request.trim().slice(0, 300) : null)
      await recordVersion(db, uid, out.deck.id, data, { by: caller.client, turn: asked ? `mcp:${asked}` : `mcp-op:${name}:${now()}`, label: asked ?? t.title }, put.rev, now())
      if (out.events?.length) await db.addEvents(uid, out.deck.id, out.events.map((e) => ({ ...e, rev: put.rev, by: caller.client })))
      await db.markAgentConnectDone(uid)
      const result = { ...out.result }
      if (linkWarnings.length) result.warnings = [...((result.warnings as string[] | undefined) ?? []), ...linkWarnings]
      if ('rev' in result) result.rev = put.rev
      if (t.scope === 'create') result.links = { edit: `${origin}/d/${out.deck.id}` }
      return { ok: true, result }
    }
  } catch (e) {
    if (e instanceof ToolError) return fail(e.code, e.message, e.fix)
    console.error('tool failed', name, e)
    return fail('upstream', 'Something went wrong on Occam’s side.', 'Try again; if it repeats, tell the user.')
  }
}
