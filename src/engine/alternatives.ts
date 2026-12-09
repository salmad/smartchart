/* Alternatives: other ways to show one slide (spec 003). A slide holds 1 to 4; the selected one is the slide itself
   (`holder.slide`), so every reader that is not the editor sees only it. `alts` carries the selected one's label and
   the others. The app says "Other ways" and "k of N"; "versions" stays the word for page history.
   Pure and framework-free: the editor, the in-app agent and the MCP tools all go through these ops. */
import { TEMPLATE_NAME } from "./slides/schema.js";
import { hash } from "./versions.js";
import type { Slide, TemplateId } from "./types.js";

export type Axis = "original" | "form" | "depth";
export type Trigger = "asked" | "close_call" | "agent";
/** Docs only: what a doc alternative keeps of the original's words. */
export interface Keeps { keeps: "all" | "facts" | "drops"; dropped: string[] }
/** One alternative's label. `label` is set by code; `why` is the model's one line. */
export interface Meta { id: string; axis: Axis; label: string; why: string; by: string; trigger: Trigger; at: number; keeps?: Keeps; warnings: string[] }
export interface Alt { meta: Meta; slide: Slide }
/** On a deck item, beside the slide: the shown one's meta, and the 1 to 3 others. Absent with only one. */
export interface Alts { shown: Meta; others: Alt[] }
export interface Holder { slide: Slide; alts?: Alts }
/** A new alternative before it is added. `depth` says which way a depth alternative goes, for its label. */
export interface Candidate { axis: "form" | "depth"; depth?: "fuller" | "spare"; why: string; slide: Slide; warnings?: string[] }
export interface Who { by: string; trigger: Trigger; at: number }

export const MAX_ALTS = 4;
export const LABEL_MAX = 40, WHY_MAX = 120;
/** Slides that never hold alternatives, and that an alternative never becomes. */
export const NO_ALTS: readonly TemplateId[] = ["cover", "section", "agenda"];
export const canHaveAlts = (slide: Slide) => !NO_ALTS.includes(slide.template);

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

export function labelFor(axis: Axis, template: TemplateId, depth: "fuller" | "spare" = "fuller"): string {
  const name = TEMPLATE_NAME[template] ?? template;
  return cut(axis === "depth" ? (depth === "spare" ? "Spare" : `${name} · fuller`) : name, LABEL_MAX);
}

const slideHash = (s: Slide) => hash(JSON.stringify(s));
const num = (id: string) => Number(id.slice(2)) || 0;

/** Every alternative's meta, in the order they were made: "k of N" counts in this order. */
export function listOf(h: Holder): Meta[] {
  if (!h.alts) return [];
  return [h.alts.shown, ...h.alts.others.map((o) => o.meta)].sort((a, b) => num(a.id) - num(b.id));
}
export const countOf = (h: Holder) => (h.alts ? h.alts.others.length + 1 : 1);
/** k in "k of N", from 1. */
export const positionOf = (h: Holder) => (h.alts ? listOf(h).findIndex((m) => m.id === h.alts?.shown.id) + 1 : 1);

const settle = (slide: Slide, alts: Alts): Holder => (alts.others.length ? { slide, alts } : { slide });

/** Adds candidates, refusing a cover / section / agenda slide, a duplicate of one already there and any past 4. */
export function add(h: Holder, candidates: Candidate[], who: Who): { holder: Holder; added: Meta[]; refused: { candidate: Candidate; reason: string }[] } {
  const refused: { candidate: Candidate; reason: string }[] = [];
  if (!canHaveAlts(h.slide)) {
    const name = TEMPLATE_NAME[h.slide.template].toLowerCase();
    return { holder: h, added: [], refused: candidates.map((candidate) => ({ candidate, reason: `a ${name} slide has no other ways` })) };
  }
  const original: Meta = h.alts?.shown ?? { id: "a_1", axis: "original", label: labelFor("original", h.slide.template), why: "the slide as it was", by: "You", trigger: who.trigger, at: who.at, warnings: [] };
  const others = [...(h.alts?.others ?? [])];
  const seen = new Set([h.slide, ...others.map((o) => o.slide)].map(slideHash));
  let next = Math.max(num(original.id), ...others.map((o) => num(o.meta.id))) + 1;
  const added: Meta[] = [];
  for (const c of candidates) {
    const at = slideHash(c.slide);
    if (!canHaveAlts(c.slide)) refused.push({ candidate: c, reason: `an alternative is never a ${TEMPLATE_NAME[c.slide.template].toLowerCase()} slide` });
    else if (seen.has(at)) refused.push({ candidate: c, reason: "same as one already there" });
    else if (others.length + 1 >= MAX_ALTS) refused.push({ candidate: c, reason: `already ${MAX_ALTS} ways to show this slide; dismiss one first` });
    else {
      const meta: Meta = { id: `a_${next++}`, axis: c.axis, label: labelFor(c.axis, c.slide.template, c.depth), why: cut(c.why.trim(), WHY_MAX), by: who.by, trigger: who.trigger, at: who.at, warnings: c.warnings ?? [] };
      others.push({ meta, slide: c.slide });
      seen.add(at);
      added.push(meta);
    }
  }
  return { holder: added.length ? { slide: h.slide, alts: { shown: original, others } } : h, added, refused };
}

/** Shows that alternative in the slide's place; the one shown before joins the others. */
export function show<H extends Holder>(h: H, altId: string): H {
  const i = h.alts?.others.findIndex((o) => o.meta.id === altId) ?? -1;
  if (!h.alts || i < 0) return h;
  const chosen = h.alts.others[i], others = h.alts.others.slice();
  others[i] = { meta: h.alts.shown, slide: h.slide };
  return { ...h, slide: chosen.slide, alts: { shown: chosen.meta, others } };
}

/** The previous (-1) or next (1) alternative; stays put at either end. */
export function step<H extends Holder>(h: H, dir: -1 | 1): H {
  const list = listOf(h), at = list.findIndex((m) => m.id === h.alts?.shown.id) + dir;
  return at >= 0 && at < list.length && h.alts ? show(h, list[at].id) : h;
}

/** The shown alternative becomes the slide; the others go. */
export function keep<H extends Holder>(h: H): H {
  const { alts: _alts, ...rest } = h;
  return rest as H;
}

/** Removes that alternative. If it was shown, the next one is shown (the previous at the end); one left settles it. */
export function dismiss<H extends Holder>(h: H, altId: string): H {
  if (!h.alts) return h;
  if (h.alts.shown.id !== altId) {
    const others = h.alts.others.filter((o) => o.meta.id !== altId);
    return others.length === h.alts.others.length ? h : ({ ...keep(h), ...settle(h.slide, { ...h.alts, others }) } as H);
  }
  const list = listOf(h), at = list.findIndex((m) => m.id === altId);
  const to = list[at + 1] ?? list[at - 1];
  const moved = show(h, to.id);
  return dismiss(moved, altId);
}
