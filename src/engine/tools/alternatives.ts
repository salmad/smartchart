/* add_alternatives and choose_alternative: an agent offers other ways to show a slide, and chooses among them only when
   the user asked. Every candidate is written and checked like any slide; code sets the label; nothing the maker sees as
   selected changes on add. The same pure ops as the editor's ↑ ↓, Keep and Dismiss (src/engine/alternatives.ts).
   Doc blocks come in a later release: the input names them now so the contract only grows. */
import { add, canHaveAlts, countOf, dismiss, keep, listOf, MAX_ALTS, show, type Candidate, type Holder } from "../alternatives.js";
import { TEMPLATE_NAME } from "../slides/schema.js";
import { slideAt } from "./doc.js";
import { guardedWrite } from "./slides.js";
import { ToolError, WRITE, tool, type DeckDoc, type DocSlide, type ToolContext } from "./types.js";

const DECK = { type: "string", description: "The deck id." } as const;
const SLIDE_ID = { type: "string", description: "A slide id from get_deck, e.g. s_a1b2." } as const;
const DOC = { type: "string", description: "Doc blocks get other ways in a later release; pass deckId and slideId." } as const;
const REQUEST = { type: "string", description: "The user's own words for this change; always pass them." } as const;
const NOT_YET = new ToolError("refused", "Other ways for doc blocks are not available yet; only slides have them.", "Pass deckId and slideId.");

interface AltIn { axis?: unknown; depth?: unknown; why?: unknown; slide?: unknown }
const state = (h: Holder) => (h.alts ? { count: countOf(h), shown: h.alts.shown.label } : null);
const editLink = (ctx: ToolContext) => ({ edit: ctx.links?.edit ?? "" });
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Shape errors refuse the whole call; a candidate that fails its checks is dropped, with the reason. */
function candidatesIn(list: unknown): AltIn[] {
  if (!Array.isArray(list) || list.length < 1 || list.length > 3) throw new ToolError("bad_input", "alternatives: pass 1 to 3.", "One per other way to show the slide.");
  list.forEach((a: AltIn, i) => {
    if (!a || typeof a !== "object") throw new ToolError("bad_input", `alternatives[${i}]: must be an object { axis, why, slide }.`);
    if (a.axis !== "form" && a.axis !== "depth") throw new ToolError("bad_input", `alternatives[${i}].axis: "form" (another template) or "depth" (fuller or spare); never a reword.`);
    if (a.depth !== undefined && a.depth !== "fuller" && a.depth !== "spare") throw new ToolError("bad_input", `alternatives[${i}].depth: "fuller" or "spare".`);
    if (a.slide === undefined) throw new ToolError("bad_input", `alternatives[${i}].slide: the whole slide JSON for its template.`, "get_template gives the card.");
  });
  return list as AltIn[];
}

function writeTo(doc: DeckDoc, index: number, item: DocSlide, h: Holder): void {
  const { alts: _gone, ...rest } = item;
  doc.slides[index] = { ...rest, slide: h.slide, ...(h.alts ? { alts: h.alts } : {}) };
}

export const alternativeTools = [
  tool<{ deckId?: string; slideId?: string; docId?: string; blockIds?: string[]; request?: string; alternatives: unknown }>({ name: "add_alternatives", title: "Add other ways to show a slide", group: "slides", scope: "page", annotations: WRITE,
    description: "Add 1–3 other ways to show one slide, when the user asks for another version or another way to show it (never change_template for that). Each must differ in form (another template) or depth (fuller, using more of the template's options, or spare); never reword only. Keep every figure; invent none. Each is written and checked like create_slide; one that fails is dropped with the reason. Nothing the maker sees as selected changes; they choose in the editor (↑ ↓, Keep). At most 4 ways in all; never on a cover, section or agenda slide.",
    input: { type: "object", additionalProperties: false, required: ["alternatives"], properties: {
      deckId: DECK, slideId: SLIDE_ID, docId: DOC, blockIds: { type: "array", items: { type: "string" }, description: "Doc blocks get other ways in a later release." }, request: REQUEST,
      alternatives: { type: "array", description: "1 to 3 other ways.", items: { type: "object", additionalProperties: false, required: ["axis", "why", "slide"], properties: {
        axis: { type: "string", enum: ["form", "depth"], description: "form: another template. depth: the same message fuller or spare." },
        depth: { type: "string", enum: ["fuller", "spare"], description: "For depth: which way it goes. Default fuller." },
        why: { type: "string", description: "One line: what this way shows better." },
        slide: { description: "The whole slide JSON for its template ({ template, ...fields }), per get_template's card." } } } } } },
    run: async (ctx, input) => {
      if (input.docId !== undefined || input.blockIds !== undefined) throw NOT_YET;
      if (!input.slideId) throw new ToolError("bad_input", "slideId: which slide to add other ways to.", "get_deck lists the slides.");
      const list = candidatesIn(input.alternatives), request = input.request ?? "";
      const doc = structuredClone(ctx.deck as DeckDoc), { item, index } = slideAt(doc, input.slideId), n = index + 1;
      if (!canHaveAlts(item.slide)) throw new ToolError("refused", `Slide ${n} is a ${TEMPLATE_NAME[item.slide.template].toLowerCase()} slide; those have no other ways.`, "Pick a content slide.");
      const room = MAX_ALTS - countOf(item);
      if (list.length > room) throw new ToolError("refused", `Slide ${n} has ${countOf(item)} ways to show it; at most ${MAX_ALTS} in all.`,
        room ? `Pass at most ${room}, or ask the user which to drop (choose_alternative dismiss).` : "Ask the user which to drop first (choose_alternative dismiss).");
      const dropped: { axis: Candidate["axis"]; why: string }[] = [], candidates: Candidate[] = [];
      for (const a of list) {
        const axis = a.axis as Candidate["axis"];
        try {
          const w = await guardedWrite(ctx, doc, a.slide, request);
          if (w.issues.length) { dropped.push({ axis, why: w.issues.join(" | ") }); continue; }
          if (axis === "form" && w.slide.template === item.slide.template) { dropped.push({ axis, why: `a form alternative uses another template; this one is ${w.slide.template}, like the slide. Use axis "depth" for the same template fuller or spare.` }); continue; }
          candidates.push({ axis, ...(a.depth ? { depth: a.depth as "fuller" | "spare" } : {}), why: typeof a.why === "string" ? a.why : "", slide: w.slide, warnings: [...w.warnings, ...w.checks] });
        } catch (e) { dropped.push({ axis, why: message(e) }); }
      }
      const r = add(item, candidates, { by: ctx.client ?? "An agent", trigger: "agent", at: ctx.now() });
      dropped.push(...r.refused.map((x) => ({ axis: x.candidate.axis, why: x.reason })));
      if (!r.added.length) throw new ToolError("refused", `No alternative was added: ${dropped.map((d) => d.why).join(" ; ")}`, "Fix each reason and call again.");
      writeTo(doc, index, item, r.holder);
      return { result: { added: r.added.map((m) => ({ id: m.id, label: m.label, warnings: m.warnings })), dropped, alternatives: state(r.holder), links: editLink(ctx),
        next: `If check_slide has not judged slide ${n} since its last write, run it now. Then tell the user in one or two sentences, with links.edit, that slide ${n} has ${countOf(r.holder)} ways to show it and they pick in the editor (↑ ↓, Keep); do not describe each way. Choose for them only if they ask.` },
        deck: doc, events: [{ slideId: input.slideId, what: "updated", paths: ["alternatives"] }] };
    } }),

  tool<{ deckId?: string; slideId?: string; docId?: string; groupId?: string; action: "show" | "keep" | "dismiss"; altId?: string; request?: string }>({ name: "choose_alternative", title: "Choose a slide's way", group: "slides", scope: "page", annotations: WRITE,
    description: "Show, keep or dismiss one of a slide's alternatives (read_slide lists them with ids). Only when the user asked you to choose; otherwise leave the choice to them in the editor. show: put altId in the slide's place. keep: settle the shown one (or altId) and drop the others. dismiss: remove altId.",
    input: { type: "object", additionalProperties: false, required: ["action"], properties: {
      deckId: DECK, slideId: SLIDE_ID, docId: DOC, groupId: { type: "string", description: "Doc blocks get other ways in a later release." },
      action: { type: "string", enum: ["show", "keep", "dismiss"] }, altId: { type: "string", description: "An alternative's id from read_slide, e.g. a_2. Required for show and dismiss." }, request: REQUEST } },
    run: async (ctx, { docId, groupId, slideId, action, altId }) => {
      if (docId !== undefined || groupId !== undefined) throw NOT_YET;
      if (!slideId) throw new ToolError("bad_input", "slideId: which slide.", "get_deck lists the slides.");
      const doc = structuredClone(ctx.deck as DeckDoc), { item, index } = slideAt(doc, slideId);
      if (!item.alts) throw new ToolError("refused", `Slide ${index + 1} has no other ways to choose from.`, "add_alternatives adds some.");
      const ids = listOf(item).map((m) => m.id);
      if ((action === "show" || action === "dismiss") && !altId) throw new ToolError("bad_input", `altId: required for ${action}.`, `One of ${ids.join(", ")}.`);
      if (altId !== undefined && !ids.includes(altId)) throw new ToolError("bad_input", `altId: no ${altId} on this slide (valid: ${ids.join(", ")}).`, "read_slide lists them.");
      if (action === "show" && altId === item.alts.shown.id) return { result: { alternatives: state(item), links: editLink(ctx) } };
      const shown = altId && action !== "dismiss" ? show(item, altId) : item;
      const next = action === "dismiss" ? dismiss(item, altId as string) : action === "keep" ? keep(shown) : shown;
      // The slide shown now carries its own warnings; the checks run again on the next write or check_slide.
      const alts = item.alts, metaOf = (sl: typeof item.slide) => (sl === item.slide ? alts.shown : alts.others.find((o) => o.slide === sl)?.meta);
      const swapped = next.slide !== item.slide ? { issues: [], checks: [], warnings: metaOf(next.slide)?.warnings ?? [] } : {};
      writeTo(doc, index, { ...item, ...swapped }, next);
      return { result: { alternatives: state(next), links: editLink(ctx) }, deck: doc, events: [{ slideId, what: "updated", paths: ["alternatives"] }],
        ...(action === "keep" ? { label: `Kept: ${shown.alts?.shown.label ?? item.alts.shown.label}` } : {}) };
    } }),
];
