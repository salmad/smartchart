/* The doc tools: list, create, read, change and check a doc. Blocks are addressed by blockId (see docs/ops.ts); every write
   returns the doc's blocks again, because a text block's id changes when its words do. Edits are pure functions of the doc:
   the service saves what they return. */
import { alternativesLine } from "./doc-alternatives.js";
import { checkDoc, figureSuggestions } from "../docs/checks.js";
import { readabilityChecks } from "../docs/readability.js";
import type { LinkedBody } from "../linked.js";
import { FIGURE_KINDS, type Block, type Doc, type FigureBody, type FigureKind } from "../docs/types.js";
import { createFigure, createText, deleteBlock, identify, moveBlock, setLook, updateFigure, writeText, type Edit } from "../docs/ops.js";
import { textsOf } from "../docs/nest.js";
import { serializeDoc } from "../docs/serialize.js";
import { validateDoc } from "../docs/validate.js";
import { plain } from "../slides/schema.js";
import { FORMAT } from "./guide-text.js";
import { linkViewer } from "./linked-view.js";
import { pageArg, pageOut, pageSchema, type PageArg } from "./pages.js";
import { DESTRUCTIVE, IDEMPOTENT, READ, ToolError, WRITE, tool, type DocFile, type HandlerOut, type ToolContext } from "./types.js";

const DOC_ID = { type: "string", description: "The doc id from list_docs or create_doc." } as const;
const BLOCK_ID = { type: "string", description: "A blockId from get_doc: a heading's or figure's own id, or a text block's t_… id. Read the doc again after any write." } as const;
const AFTER = { type: "string", description: "A blockId, \"start\" or \"end\"." } as const;
const WORKSPACE_ID = { type: "string", description: "A workspaceId from list_workspaces. Leave it out for the workspace the user opened most recently." } as const;

const preview = (b: Block): string => {
  switch (b.type) {
    case "figure": return plain(String(b.body.caption ?? b.body.text ?? "")).slice(0, 80);
    case "bullets": case "numbered": return plain(textsOf(b).join("; ")).slice(0, 80);
    case "divider": return "";
    case "alternatives": return "";
    default: return plain(b.text).slice(0, 80);
  }
};
/** Which group shows each block, by block. */
const groupOf = (doc: Doc) => new Map(doc.blocks.flatMap((b) => (b.type === "alternatives" ? b.blocks.map((x) => [x, b.id] as const) : [])));
export const blocksOf = (doc: Doc) => { const g = groupOf(doc); return identify(doc).map(({ id, block }) => ({ blockId: id, type: block.type, ...(g.has(block) ? { group: g.get(block) } : {}), ...(block.type === "figure" ? { kind: block.kind } : {}), ...(block.type === "heading" ? { level: block.level } : {}), preview: preview(block) })); };

/** The blocks a write made or changed, each run of them with the block before and after it, in doc order: enough to
    place the next block, without repeating every untouched block on every write (get_doc has them all). */
export function blocksAround(doc: Doc, ids: string[]): ReturnType<typeof blocksOf> {
  const all = blocksOf(doc), changed = new Set(ids), keep = new Set<number>()
  all.forEach((b, i) => { if (changed.has(b.blockId)) for (const j of [i - 1, i, i + 1]) if (j >= 0 && j < all.length) keep.add(j) })
  return all.filter((_, i) => keep.has(i))
}

const outlineOf = (doc: Doc) => identify(doc).flatMap(({ id, block }) => (block.type === "heading" ? [{ blockId: id, level: block.level, text: plain(block.text) }] : []));

function docView(ctx: ToolContext, file: DocFile, rev: number): Record<string, unknown> {
  const doc = file.doc, editing = ctx.docPresence.editing && ctx.docPresence.editing.until > ctx.now() ? ctx.docPresence.editing : null;
  const { theme, accent } = ctx.userLook;
  return { docId: file.id, title: doc.title, ...(doc.subtitle !== undefined ? { subtitle: doc.subtitle } : {}), theme, ...(accent ? { accent } : {}), rev,
    links: { edit: ctx.links?.edit ?? "" }, ...(editing ? { presence: { editing } } : {}),
    outline: outlineOf(doc),
    // A group of alternatives reads as its shown blocks, after a line naming its alternatives; the others stay out (spec 003).
    blocks: blocksOf(doc), markdown: serializeDoc({ ...doc, blocks: doc.blocks.flatMap((b) => (b.type === "alternatives" ? [{ type: "raw" as const, text: alternativesLine(b) }, ...b.blocks] : [b])) }) };
}

const fileOf = (ctx: ToolContext): DocFile => { if (!ctx.file) throw new ToolError("bad_input", "No doc.", "Pass docId."); return ctx.file; };
const refuse = (m: string) => (m.startsWith("No block") ? new ToolError("not_found", m, "get_doc shows the blocks.") : new ToolError("bad_input", m, "Fix it and call again; nothing was changed."));
const object = (v: unknown, what: string): Record<string, unknown> => {
  const x = typeof v === "string" && /^\s*\{/.test(v) ? (() => { try { return JSON.parse(v) as unknown; } catch { return v; } })() : v;
  if (!x || typeof x !== "object" || Array.isArray(x)) throw new ToolError("bad_input", `${what}: must be a JSON object, not a string.`);
  return x as Record<string, unknown>;
};

/** What a write returns: which blocks it made or changed and the blocks around them, the doc's size and outline, and every
    problem in the whole doc (warnings and suggestions are never cut to the changed blocks), and what to do next. */
function written(ctx: ToolContext, file: DocFile, e: Edit, extra: Record<string, unknown> = {}): HandlerOut {
  if (typeof e === "string") throw refuse(e);
  const v = validateDoc(e.doc), next = file.doc.blocks.length < 2 && e.doc.blocks.length < 2 ? "" : "When the doc says what the user asked, check_doc judges it.";
  const read = v.errors.length ? [] : readabilityChecks(e.doc).filter((c) => !c.ok);
  const suggestions = v.errors.length ? [] : [...read.map((c) => `${c.blockId}: [${c.id}] ${c.msg}`), ...figureSuggestions(e.doc, e.ids)];
  return { result: { applied: true, rev: ctx.rev, changed: e.ids, blocks: blocksAround(e.doc, e.ids), count: e.doc.blocks.length, outline: outlineOf(e.doc), ...(v.warnings.length ? { warnings: v.warnings } : {}), ...(suggestions.length ? { suggestions } : {}), ...extra, ...(next ? { next } : {}) }, file: { ...file, doc: e.doc } };
}

export const docTools = [
  tool<{ limit?: number; cursor?: number; workspaceId?: string }>({ name: "list_docs", title: "List docs", group: "docs", scope: "account", annotations: READ,
    description: "A workspace's docs, newest first: id, name, last change and parent (the page it sits under, a doc, a deck or a table, or null at the top level). Open one with get_doc. Before your first doc write, read get_guide with style \"doc\". Without workspaceId: the workspace the user opened most recently (list_workspaces shows the others).",
    input: { type: "object", additionalProperties: false, properties: { limit: { type: "integer", minimum: 1, maximum: 100 }, cursor: { type: "integer", minimum: 0 }, workspaceId: WORKSPACE_ID } },
    run: async (ctx, { limit = 25, cursor = 0, workspaceId }) => {
      const got = await ctx.port.listDocs(limit, cursor, workspaceId);
      return { result: { ...got, docs: got.docs.map((x) => ({ ...x, parent: x.parent && pageOut(x.parent) })) } };
    } }),

  tool<{ title: string; subtitle?: string; markdown?: string; workspaceId?: string; parent?: PageArg }>({ name: "create_doc", title: "Create a doc", group: "docs", scope: "createDoc", annotations: WRITE,
    description: "Start a new doc: a title (it is the doc's name) and an optional subtitle. With markdown, the whole doc in one call: everything after the title. Without it the doc starts empty. It goes into workspaceId, else the workspace the user opened most recently. With parent (a doc, a deck or a table) it goes last under that page, in that page's workspace; without it, at the top level. Returns the doc with its editor link: give it to the user so they can watch. Then add or change sections and figures with create_block. " + FORMAT,
    input: { type: "object", additionalProperties: false, required: ["title"], properties: { title: { type: "string" }, subtitle: { type: "string" }, markdown: { type: "string", description: "The doc's body as Markdown: ## sections, paragraphs, lists, quotes, code and | pipe | tables." }, workspaceId: WORKSPACE_ID, parent: pageSchema("Put the doc under this page.") } },
    run: async (ctx, { title, subtitle, markdown, workspaceId, parent }) => {
      const under = parent === undefined ? undefined : pageArg(parent, "parent");
      const doc: Doc = { title: title.trim(), ...(subtitle?.trim() ? { subtitle: subtitle.trim() } : {}), blocks: [] };
      const bad = validateDoc(doc).errors[0];
      if (bad) throw new ToolError("bad_input", bad, "Fix it and call again.");
      const empty = { id: ctx.port.newDocId(), name: doc.title, doc }, placed = { workspaceId, ...(under ? { parent: under } : {}) };
      if (markdown === undefined) return { result: { ...docView(ctx, empty, 1), parent: under ? pageOut(under) : null }, file: empty, ...placed };
      // The whole body at once: blocks, warnings and suggestions over the whole doc, as any write returns them.
      const out = written({ ...ctx, rev: 1 }, empty, createText(doc, "end", markdown));
      const { blocks: _all, markdown: _md, ...view } = docView(ctx, out.file as DocFile, 1);
      return { ...out, result: { ...view, ...out.result, parent: under ? pageOut(under) : null }, ...placed };
    } }),

  tool<{ docId: string }>({ name: "get_doc", title: "Open a doc", group: "docs", scope: "doc", annotations: READ,
    description: "A doc's title, editor link, outline and every block (its blockId, type and the first words), and the doc as Markdown. Palette and accent come from the user's Look settings. Use blockIds from here in every block call, and read the doc again after a write: a text block's id changes when its words do. Before your first doc write, read get_guide with style \"doc\".",
    input: { type: "object", additionalProperties: false, required: ["docId"], properties: { docId: DOC_ID } },
    run: async (ctx) => {
      const file = fileOf(ctx), view = docView(ctx, file, ctx.rev), link = linkViewer(ctx);
      const linked = new Map(identify(file.doc).flatMap(({ id, block }) => { const from = block.type === "figure" ? (block.body as LinkedBody).from : undefined; return from ? [[id, from] as const] : []; }));
      const blocks = await Promise.all(blocksOf(file.doc).map(async (b) => { const from = linked.get(b.blockId); return from ? { ...b, from: await link(from) } : b; }));
      return { result: { ...view, blocks } };
    } }),

  tool<{ docId: string; title?: string; subtitle?: string | null }>({ name: "update_doc", title: "Rename a doc", group: "docs", scope: "doc", annotations: IDEMPOTENT,
    description: "Rename the doc (its title is its name) or set or clear its subtitle (null clears).",
    input: { type: "object", additionalProperties: false, required: ["docId"], properties: { docId: DOC_ID, title: { type: "string" }, subtitle: { oneOf: [{ type: "string" }, { type: "null" }], description: "text, or null to clear" } } },
    run: async (ctx, { docId: _id, ...look }) => written(ctx, fileOf(ctx), setLook(fileOf(ctx).doc, look)) }),

  tool<{ docId: string; blockId: string; markdown: string }>({ name: "write_doc_text", title: "Rewrite a text block", group: "docs", scope: "doc", annotations: DESTRUCTIVE,
    description: "Replace one text block (a paragraph, list, quote, heading or code block) with Markdown: it becomes the block or blocks the Markdown is; start a line with \\ to keep a mark as plain text. Figures are not text: use update_block. Only the block named changes. " + FORMAT,
    input: { type: "object", additionalProperties: false, required: ["docId", "blockId", "markdown"], properties: { docId: DOC_ID, blockId: BLOCK_ID, markdown: { type: "string" } } },
    run: async (ctx, { blockId, markdown }) => written(ctx, fileOf(ctx), writeText(fileOf(ctx).doc, blockId, markdown)) }),

  tool<{ docId: string; after: string; markdown?: string; figure?: { kind: FigureKind; body: FigureBody; id?: string } }>({ name: "create_block", title: "Add a block", group: "docs", scope: "doc", annotations: WRITE,
    description: "Add text or a figure after a block (or at the start or end). Text: give markdown. A figure: give figure { kind, body, id? } where body is the fields of that kind's card (get_template with style \"doc\") and holds everything: the caption, source, notes and takeaway go inside body, not beside it. Exactly one of markdown and figure. A new heading or figure gets its id from its words or kind. " + FORMAT,
    input: { type: "object", additionalProperties: false, required: ["docId", "after"], properties: { docId: DOC_ID, after: AFTER, markdown: { type: "string" },
      figure: { type: "object", additionalProperties: false, required: ["kind", "body"], properties: { kind: { type: "string", enum: [...FIGURE_KINDS] }, body: { description: "The figure's fields, as the card gives them." }, id: { type: "string" } } } } },
    run: async (ctx, { after, markdown, figure }) => {
      if ((markdown === undefined) === (figure === undefined)) throw new ToolError("bad_input", "Give exactly one of markdown (text) and figure (a component).", "Text: markdown. A chart, table, cards…: figure.");
      const file = fileOf(ctx);
      return written(ctx, file, figure ? createFigure(file.doc, after, figure.kind, object(figure.body, "figure.body") as FigureBody, figure.id) : createText(file.doc, after, markdown ?? ""));
    } }),

  tool<{ docId: string; blockId: string; set: Record<string, unknown> }>({ name: "update_block", title: "Edit a figure", group: "docs", scope: "doc", annotations: DESTRUCTIVE,
    description: "Change parts of a figure at exact paths; everything else stays. { \"caption\": \"…\", \"chart.series[1].values[3]\": 42, \"cards[2]\": null } — a value replaces, null removes an item, the next index appends. All or nothing. Text blocks are changed with write_doc_text.",
    input: { type: "object", additionalProperties: false, required: ["docId", "blockId", "set"], properties: { docId: DOC_ID, blockId: BLOCK_ID, set: { type: "object", additionalProperties: true, description: "{ path: value }" } } },
    run: async (ctx, { blockId, set }) => written(ctx, fileOf(ctx), updateFigure(fileOf(ctx).doc, blockId, object(set, "set"))) }),

  tool<{ docId: string; blockId: string; after: string }>({ name: "move_block", title: "Move a block", group: "docs", scope: "doc", annotations: IDEMPOTENT,
    description: "Move one block to just after another, or to the start or end. A heading moves alone, not its section.",
    input: { type: "object", additionalProperties: false, required: ["docId", "blockId", "after"], properties: { docId: DOC_ID, blockId: BLOCK_ID, after: AFTER } },
    run: async (ctx, { blockId, after }) => written(ctx, fileOf(ctx), moveBlock(fileOf(ctx).doc, blockId, after)) }),

  tool<{ docId: string; blockId: string }>({ name: "delete_block", title: "Delete a block", group: "docs", scope: "doc", annotations: DESTRUCTIVE,
    description: "Remove one block. Only when the user asked to remove it. A heading goes alone; the text under it stays.",
    input: { type: "object", additionalProperties: false, required: ["docId", "blockId"], properties: { docId: DOC_ID, blockId: BLOCK_ID } },
    run: async (ctx, { blockId }) => { const file = fileOf(ctx), b = identify(file.doc).find((x) => x.id === blockId)?.block; return written(ctx, file, deleteBlock(file.doc, blockId), b ? { deleted: { blockId, preview: preview(b) } } : {}); } }),

  tool<{ docId: string }>({ name: "check_doc", title: "Check the doc", group: "checks", scope: "doc", annotations: READ,
    description: "Judge the doc's figures and structure: units, sources, one focus, sorted bars, figures the caption claims, table judgements that read faster as marks, a figure with no caption, an empty section, and walls of text (D4–D7). By blockId; D4–D7 rank first. Advice only: fix what a small edit fixes and tell the user about the rest; never invent a source or a figure to clear a check. Writes nothing. No model call when the doc has no tables.",
    input: { type: "object", additionalProperties: false, required: ["docId"], properties: { docId: DOC_ID } },
    run: async (ctx) => {
      const doc = fileOf(ctx).doc;
      const hasTables = doc.blocks.some((b) => b.type === "figure" && b.kind === "table");
      const all = await checkDoc(doc, hasTables ? ctx.jev : undefined);
      const soft = all.filter((c) => /^S\d/.test(c.id));
      const readOrder = ["D7", "D6", "D5", "D4"];
      const rank = (id: string) => { const i = readOrder.indexOf(id); return i >= 0 ? i : 50; };
      const checks = all.filter((c) => !/^S\d/.test(c.id)).sort((a, b) => rank(a.id) - rank(b.id) || Number(a.ok) - Number(b.ok));
      const wall = checks.some((c) => /^D[4-7]$/.test(c.id) && !c.ok);
      const next = wall
        ? "Walls of text first: for each D4–D6 block, restructure it (grouped tables where rows fall into categories, steps for sequences, value cards for figures in sentences, bold-label bullets for long paragraphs). Write it yourself; when it rewrites the user's own words, offer it beside them with add_alternatives instead."
        : undefined;
      return { result: { checks, ...(soft.length ? { suggestions: soft.map((c) => `${c.blockId}: ${c.msg}`) } : {}), ...(next ? { next } : {}) } };
    } }),
];
