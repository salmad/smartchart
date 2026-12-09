/* add_alternatives and choose_alternative on a doc (spec 003): alternatives to a run of adjacent blocks. Each alternative is
   written and checked as create_block checks a block, and must keep every figure, name and date of the run (FR-013,
   FR-014). Code sets the label; nothing the maker sees changes on add. The same pure ops as the doc editor's ↑ ↓,
   Keep and Dismiss (src/engine/alternatives.ts). */
import { docAdd, docDismiss, docKeep, docShow, factText, formOf, keepCheck, markdownOf, MAX_ALTS, type DocCandidate } from "../alternatives.js";
import { createFigure, createText, identify, refusal } from "../docs/ops.js";
import { validateDoc } from "../docs/validate.js";
import { FIGURE_KINDS, type AlternativesBlock, type Block, type Doc, type FigureBody, type FigureKind } from "../docs/types.js";
import { ToolError, type DocFile, type HandlerOut, type ToolContext } from "./types.js";

interface DocAltIn { axis?: unknown; depth?: unknown; why?: unknown; markdown?: unknown; figure?: unknown; slide?: unknown }

const EMPTY: Doc = { title: "x", blocks: [] };
const fileOf = (ctx: ToolContext): DocFile => { if (!ctx.file) throw new ToolError("bad_input", "No doc.", "Pass docId."); return ctx.file; };
const groups = (doc: Doc) => doc.blocks.filter((b): b is AlternativesBlock => b.type === "alternatives");
const countIn = (g: AlternativesBlock | undefined) => (g ? g.others.length + 1 : 1);
const docState = (g: AlternativesBlock | undefined) => (g ? { count: countIn(g), shown: g.shown.label } : null);
const editLink = (ctx: ToolContext) => ({ edit: ctx.links?.edit ?? "" });

/** The top-level run `blockIds` name: adjacent blocks outside any group, or exactly the blocks a group shows (or
    the group's own id). Anything else is refused with what to pass. */
export function runOf(doc: Doc, blockIds: unknown): { from: number; to: number; group?: AlternativesBlock } {
  if (!Array.isArray(blockIds) || !blockIds.length || blockIds.some((x) => typeof x !== "string")) throw new ToolError("bad_input", "blockIds: the ids of the adjacent blocks to show another way, in order.", "get_doc lists them.");
  const ids = blockIds as string[];
  if (ids.length === 1) { const i = doc.blocks.findIndex((b) => b.type === "alternatives" && b.id === ids[0]); if (i >= 0) return { from: i, to: i, group: doc.blocks[i] as AlternativesBlock }; }
  // Each flat block's top-level index and the group that holds it.
  const where: { id: string; top: number; group?: AlternativesBlock }[] = [];
  const flat = identify(doc);
  let k = 0;
  doc.blocks.forEach((b, top) => {
    if (b.type === "alternatives") for (let j = 0; j < b.blocks.length; j++) where.push({ id: flat[k++].id, top, group: b });
    else where.push({ id: flat[k++].id, top });
  });
  const at = ids.map((id) => { const i = where.findIndex((w) => w.id === id); if (i < 0) throw new ToolError("not_found", `No block ${id} in this doc.`, "Read the doc again (get_doc): a text block's id changes when its words do."); return i; });
  const sorted = [...at].sort((a, b) => a - b);
  if (new Set(sorted).size !== sorted.length || sorted.some((x, i) => i && x !== sorted[i - 1] + 1)) throw new ToolError("refused", "blockIds: the blocks must be adjacent, with none between them.", "Pass a run of blocks next to each other, as get_doc lists them.");
  const run = sorted.map((i) => where[i]), group = run[0].group;
  if (run.some((w) => w.group !== group) || (group && run.length !== group.blocks.length)) {
    const g = group ?? run.find((w) => w.group)?.group;
    throw new ToolError("refused", `blockIds: some of these are what the group ${g?.id} shows and some are not; a group's blocks get alternatives together.`, `Pass ${g?.id} (or every block it shows) for that group, or only blocks outside it.`);
  }
  return group ? { from: run[0].top, to: run[0].top, group } : { from: run[0].top, to: run.at(-1)?.top ?? run[0].top };
}

/** A new group's id: "alts", then "alts-2", … whichever no block or group in the doc has. */
export function freeGroupId(doc: Doc): string {
  const taken = new Set(identify(doc).map((x) => x.id).concat(groups(doc).map((g) => g.id)));
  let id = "alts";
  for (let n = 2; taken.has(id); n++) id = `alts-${n}`;
  return id;
}

/** One item checked as create_block checks a block: its blocks and warnings, or why not. */
function written(a: DocAltIn, i: number): { blocks: Block[]; warnings: string[] } | string {
  const has = (a.markdown !== undefined ? 1 : 0) + (a.figure !== undefined ? 1 : 0);
  if (has !== 1) throw new ToolError("bad_input", `alternatives[${i}]: give exactly one of markdown (text) and figure ({ kind, body }).`);
  let e;
  if (a.markdown !== undefined) {
    if (typeof a.markdown !== "string") throw new ToolError("bad_input", `alternatives[${i}].markdown: a string of Markdown.`);
    e = createText(EMPTY, "end", a.markdown);
  } else {
    const f = a.figure as { kind?: unknown; body?: unknown; id?: unknown } | null;
    if (!f || typeof f !== "object" || !FIGURE_KINDS.includes(f.kind as FigureKind) || !f.body || typeof f.body !== "object") throw new ToolError("bad_input", `alternatives[${i}].figure: { kind, body }, kind one of ${FIGURE_KINDS.join(", ")}.`, "get_template with style \"doc\" gives the card.");
    e = createFigure(EMPTY, "end", f.kind as FigureKind, f.body as FigureBody, typeof f.id === "string" ? f.id : undefined);
  }
  return typeof e === "string" ? e : { blocks: e.doc.blocks, warnings: validateDoc(e.doc).warnings };
}

export function addDocAlternatives(ctx: ToolContext, input: { blockIds?: unknown; alternatives: unknown }): HandlerOut {
  const file = fileOf(ctx), doc = file.doc, list = input.alternatives;
  if (!Array.isArray(list) || list.length < 1 || list.length > 3) throw new ToolError("bad_input", "alternatives: pass 1 to 3.", "One per alternative.");
  const items = list as DocAltIn[];
  items.forEach((a, i) => {
    if (!a || typeof a !== "object") throw new ToolError("bad_input", `alternatives[${i}]: must be an object { axis, why, markdown | figure }.`);
    if (a.slide !== undefined) throw new ToolError("bad_input", `alternatives[${i}].slide: a doc takes markdown or figure, not slide.`);
    if (a.axis !== "form" && a.axis !== "depth") throw new ToolError("bad_input", `alternatives[${i}].axis: "form" (text or another figure kind) or "depth" (spare); never a reword.`);
    if (a.depth !== undefined && a.depth !== "spare") throw new ToolError("bad_input", `alternatives[${i}].depth: in a doc a depth alternative is "spare".`);
  });
  const run = runOf(doc, input.blockIds), shown = run.group ? run.group.blocks : doc.blocks.slice(run.from, run.to + 1);
  const room = MAX_ALTS - countIn(run.group);
  if (items.length > room) throw new ToolError("refused", `These blocks have ${countIn(run.group)} alternatives; at most ${MAX_ALTS} in all.`,
    room ? `Pass at most ${room}, or ask the user which to drop (choose_alternative dismiss).` : "Ask the user which to drop first (choose_alternative dismiss).");
  const facts = factText(shown), shownForm = formOf(shown);
  const dropped: { axis: DocCandidate["axis"]; why: string }[] = [], candidates: DocCandidate[] = [];
  items.forEach((a, i) => {
    const axis = a.axis as DocCandidate["axis"], w = written(a, i);
    if (typeof w === "string") { dropped.push({ axis, why: w }); return; }
    const form = formOf(w.blocks);
    if (axis === "form" && form === shownForm) { dropped.push({ axis, why: `a form alternative shows the blocks as ${shownForm === "prose" ? "a figure" : "text or another figure kind"}; this one is ${form === "prose" ? "text" : `a ${form}`}, like the blocks now. Use axis "depth" for a spare version.` }); return; }
    const keeps = keepCheck(facts, factText(w.blocks));
    if (keeps.keeps === "drops") { dropped.push({ axis, why: `it drops ${keeps.dropped.join(", ")}: keep every figure, name and date.` }); return; }
    candidates.push({ axis, form, why: typeof a.why === "string" ? a.why : "", markdown: markdownOf(w.blocks), keeps, warnings: w.warnings, ...(axis === "depth" ? { depth: "spare" as const } : {}) });
  });
  const r = docAdd(doc, { ...run, groupId: freeGroupId(doc) }, candidates, { by: ctx.client ?? "An agent", trigger: "agent", at: ctx.now() });
  dropped.push(...r.refused.map((x) => ({ axis: x.candidate.axis, why: x.reason })));
  if (!r.added.length) throw new ToolError("refused", `No alternative was added: ${dropped.map((d) => d.why).join(" ; ")}`, "Fix each reason and call again.");
  const why = refusal(doc, r.doc);
  if (why) throw new ToolError("refused", why, "Fix it and call again; nothing was changed.");
  const g = groups(r.doc).find((x) => x.id === r.groupId);
  return { result: { added: r.added.map((m) => ({ id: m.id, label: m.label, warnings: m.warnings })), dropped, groupId: r.groupId, alternatives: docState(g), links: editLink(ctx),
    next: `Tell the user in one or two sentences, with links.edit, that these blocks have ${countIn(g)} alternatives and they pick in the editor (↑ ↓, Keep); do not describe each alternative. Choose for them only if they ask.` },
    file: { ...file, doc: r.doc } };
}

export function chooseDocAlternative(ctx: ToolContext, { groupId, action, altId }: { groupId?: string; action: "show" | "keep" | "dismiss"; altId?: string }): HandlerOut {
  const file = fileOf(ctx), doc = file.doc;
  if (!groupId) throw new ToolError("bad_input", "groupId: which group of alternatives.", "get_doc names each group in a <!-- {#id} N alternatives --> line.");
  const g = groups(doc).find((x) => x.id === groupId);
  if (!g) throw new ToolError("not_found", `No group ${groupId} in this doc.`, "get_doc names each group in a <!-- {#id} N alternatives --> line.");
  const ids = [g.shown, ...g.others.map((o) => o.meta)].map((m) => m.id);
  if ((action === "show" || action === "dismiss") && !altId) throw new ToolError("bad_input", `altId: required for ${action}.`, `One of ${ids.join(", ")}.`);
  if (altId !== undefined && !ids.includes(altId)) throw new ToolError("bad_input", `altId: no ${altId} in group ${groupId} (valid: ${ids.join(", ")}).`, "get_doc lists them.");
  if (action === "show" && altId === g.shown.id) return { result: { alternatives: docState(g), links: editLink(ctx) } };
  const shown = altId && action !== "dismiss" ? docShow(doc, groupId, altId) : doc;
  const next = action === "dismiss" ? docDismiss(doc, groupId, altId as string) : action === "keep" ? docKeep(shown, groupId) : shown;
  const label = groups(shown).find((x) => x.id === groupId)?.shown.label ?? g.shown.label;
  return { result: { alternatives: docState(groups(next).find((x) => x.id === groupId)), links: editLink(ctx) }, file: { ...file, doc: next },
    ...(action === "keep" ? { what: `Kept: ${label}` } : {}) };
}

/** A group as get_doc reads it: one line naming its alternatives, the shown one marked, then its shown blocks. */
export function alternativesLine(g: AlternativesBlock): string {
  const all = [g.shown, ...g.others.map((o) => o.meta)].sort((a, b) => Number(a.id.slice(2)) - Number(b.id.slice(2)));
  return `<!-- {#${g.id}} ${all.length} alternatives: ${all.map((m) => (m === g.shown ? `${m.label} (shown)` : m.label)).join(" · ")} -->`;
}
