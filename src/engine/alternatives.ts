/* Alternatives: other forms or depths of one slide (spec 003). A slide holds 1 to 4; the selected one is the slide itself
   (`holder.slide`), so every reader that is not the editor sees only it. `alts` carries the selected one's label and
   the others. The app and the tools say "alternatives" and "k of N"; "versions" stays the word for page history.
   Pure and framework-free: the editor, the in-app agent and the MCP tools all go through these ops. */
import { close, numbersIn } from "./agent/checks.js";
import { flatBlocks } from "./docs/nest.js";
import { giveIds, parseBody } from "./docs/parse.js";
import { serializeDoc } from "./docs/serialize.js";
import { recomputed } from "./derived-figures.js";
import { pictureAsWords } from "./slides/images.js";
import { plain, TEMPLATE_NAME } from "./slides/schema.js";
import { hash } from "./versions.js";
import type { AlternativesBlock, Block, Doc, FigureKind } from "./docs/types.js";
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
    return { holder: h, added: [], refused: candidates.map((candidate) => ({ candidate, reason: `a ${name} slide has no alternatives` })) };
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
    else if (others.length + 1 >= MAX_ALTS) refused.push({ candidate: c, reason: `already ${MAX_ALTS} alternatives for this slide; dismiss one first` });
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

/* Docs: a group's shown alternative is ordinary blocks in the doc; the others are Markdown, as the file writes them
   (contracts/doc-format.md). Each op is one edit of the doc, so Undo reverses it. */

/** Blocks as the doc file writes them, without the front matter. */
export const markdownOf = (blocks: readonly Block[]): string => serializeDoc({ title: "x", blocks: [...blocks] }).replace(/^---\n[\s\S]*?\n---\n\n/, "").trim();

/** The doc with that group changed by `f`: a block list in the group's place (the group itself, or its blocks once it
    settles). The same doc when there is no such group or `f` changes nothing. */
function atGroup(doc: Doc, groupId: string, f: (g: AlternativesBlock, doc: Doc) => Block[] | null): Doc {
  const i = doc.blocks.findIndex((b) => b.type === "alternatives" && b.id === groupId);
  const g = doc.blocks[i];
  if (g?.type !== "alternatives") return doc;
  const next = f(g, doc);
  return next ? { ...doc, blocks: [...doc.blocks.slice(0, i), ...next, ...doc.blocks.slice(i + 1)] } : doc;
}

/** The group showing that alternative: the shown blocks join the others as Markdown, the chosen Markdown becomes blocks (a
    figure keeps its id; a missing one is given against the doc). */
function showIn(g: AlternativesBlock, doc: Doc, altId: string): AlternativesBlock | null {
  const i = g.others.findIndex((o) => o.meta.id === altId);
  if (i < 0) return null;
  const chosen = g.others[i], others = g.others.slice();
  others[i] = { meta: g.shown, markdown: markdownOf(g.blocks) };
  const rest = doc.blocks.filter((b) => b !== g), fresh = parseBody(chosen.markdown).doc.blocks;
  const blocks = giveIdsAgainst(rest, fresh);
  return { ...g, shown: chosen.meta, blocks, others };
}

/** Ids for new blocks, unique against the rest of the doc: a figure or heading whose id is taken elsewhere gets a fresh
    one, as a pasted figure does. */
function giveIdsAgainst(rest: Block[], fresh: Block[]): Block[] {
  const taken = new Set(flatBlocks(rest).flatMap((b) => (b.type === "heading" || b.type === "figure" ? [b.id] : [])));
  const cleared = fresh.map((b): Block => ((b.type === "heading" || b.type === "figure") && taken.has(b.id) ? { ...b, id: "" } : b));
  return giveIds([...rest, ...cleared]).slice(rest.length);
}

/** Every alternative's meta in the order they were made, as on slides. */
const docList = (g: AlternativesBlock): Meta[] => [g.shown, ...g.others.map((o) => o.meta)].sort((a, b) => num(a.id) - num(b.id));

export const docShow = (doc: Doc, groupId: string, altId: string): Doc => atGroup(doc, groupId, (g, d) => { const n = showIn(g, d, altId); return n && [n]; });

/** The shown blocks stay where they are; the markers and the alternatives go. */
export const docKeep = (doc: Doc, groupId: string): Doc => atGroup(doc, groupId, (g) => g.blocks);

/** Removes that alternative. The shown one: the next is shown first (the previous at the end). One left: the group goes. */
export const docDismiss = (doc: Doc, groupId: string, altId: string): Doc => atGroup(doc, groupId, (g, d) => {
  let at: AlternativesBlock = g;
  if (g.shown.id === altId) {
    const list = docList(g), k = list.findIndex((m) => m.id === altId), to = list[k + 1] ?? list[k - 1];
    const moved = to && showIn(g, d, to.id);
    if (!moved) return null;
    at = moved;
  }
  const others = at.others.filter((o) => o.meta.id !== altId);
  if (others.length === at.others.length) return null;
  return others.length ? [{ ...at, others }] : at.blocks;
});

/** The doc file with the opener and end markers dropped: what readers, share links and the Markdown export see. Text
    inside any other fence (a code block) is left as written. */
export function selectShown(text: string): string {
  const lines = text.split("\n"), out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const fence = lines[i].match(/^(`{3,})(.*)$/);
    if (!fence) { out.push(lines[i]); continue; }
    let j = i + 1;
    while (j < lines.length && !new RegExp(`^\`{${fence[1].length},}\\s*$`).test(lines[j])) j++;
    if (/^occam:(alternatives|end)\b/.test(fence[2].trim())) {
      i = j;
      if (lines[i + 1] === "" && out.length && out[out.length - 1] === "") i++;
      continue;
    }
    out.push(...lines.slice(i, j + 1));
    i = j;
  }
  return out.join("\n");
}

const STOP = new Set(["a", "an", "the", "and", "or", "in", "on", "at", "to", "for", "of", "per", "is", "was", "are", "be", "as", "it", "its"]);
const WORD = /\b[a-z0-9']+\b/gi, QUOTE = /"([^"]+)"/g, NAME = /\b[A-Z][a-z]{2,}\b/g;
const wordsOf = (text: string) => plain(text).toLowerCase().match(WORD)?.filter((w) => !STOP.has(w)) ?? [];
const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** What a doc alternative keeps of the original's words: all of them, every fact (numbers, names, quoted words) with some
    words cut, or the facts it drops. `next` is the alternative's Markdown (a figure's JSON counts as its words). */
export function keepCheck(original: string, next: string): Keeps {
  const origWords = wordsOf(original), nextWords = new Set(wordsOf(next));
  const cut = [...new Set(origWords.filter((w) => !nextWords.has(w)))];
  if (!cut.length) return { keeps: "all", dropped: [] };
  const nextPlain = plain(next), nextNums = new Set(numbersIn(nextPlain).map(String));
  const nums = numbersIn(plain(original)).map(String);
  const words = [...plain(original).matchAll(QUOTE)].map((m) => m[1]).concat([...plain(original).matchAll(NAME)].map((m) => m[0]));
  const missing = [...new Set([...nums.filter((n) => !nextNums.has(n)), ...words.filter((w) => !new RegExp(`(^|[^\\w])${escRe(w)}($|[^\\w])`, "i").test(nextPlain))])];
  return missing.length ? { keeps: "drops", dropped: missing } : { keeps: "facts", dropped: cut };
}

/** Numeric fields that say where something sits (an index, a period, a position in a series), not a figure. */
const PLACES = new Set(["from", "to", "start", "end", "at", "highlight"]);
const LINK = /https?:\/\/[^\s)\]"']+/g;
interface Found { path: string; n?: number; link?: string; words?: boolean }
/** The figures and links in a slide, by path: numbers in its words (a diagram's labels, never its coordinates; a
    picture as what it shows) and in its data. */
function figuresOf(v: unknown, path = ""): Found[] {
  const key = path.slice(path.lastIndexOf(".") + 1);
  if (PLACES.has(key)) return [];
  if (typeof v === "number") return [{ path, n: v }];
  if (typeof v === "string") {
    const words = key === "svg" ? v.replace(/<[^>]*>/g, " ") : v;
    const links = [...words.matchAll(LINK)].map((m) => m[0]);
    return [...numbersIn(plain(words.replace(LINK, " "))).map((n) => ({ path, n, words: true })), ...links.map((link) => ({ path, link }))];
  }
  const w = pictureAsWords(key, v);
  if (typeof w === "string") return figuresOf(w, path);
  if (Array.isArray(v)) return v.flatMap((x, i) => figuresOf(x, `${path}[${i}]`));
  if (v && typeof v === "object") return Object.entries(v).flatMap(([k, x]) => figuresOf(x, path ? `${path}.${k}` : k));
  return [];
}

/** FR-013: figures and links a slide alternative shows that the original does not, as "path: figure". In words, a whole number
    up to 10 is a count or an ordinal ("Step 2", "8 tools" for "eight") and is let through; in the data it is a claim.
    A total or share that code recomputes from the original's figures in the same table or chart passes
    (derived-figures.ts). */
export function newFigures(original: Slide, alt: Slide): string[] {
  // The original's speaker notes are the maker's own figures; an alternative's are not shown, so they are not read.
  const was = figuresOf(original), { talk: _talk, ...shown } = alt;
  const nums = was.flatMap((f) => (f.n === undefined ? [] : [Math.abs(f.n)])), links = new Set(was.flatMap((f) => (f.link ? [f.link] : [])));
  const on = (n: number) => nums.some((h) => close(h, n)), worked = recomputed(alt, on);
  return figuresOf(shown).filter((f) => (f.link !== undefined ? !links.has(f.link)
    : f.n !== undefined && !(f.words && Number.isInteger(f.n) && f.n >= 0 && f.n <= 10) && !on(Math.abs(f.n)) && !worked.has(f.path)))
    .map((f) => `${f.path}: ${f.link ?? f.n}`);
}

/* Making doc alternatives (spec 003, research R5): an alternative's form is text or a figure kind; its label is set here. */

/** Text (paragraphs, lists, quotes) or one figure kind. */
export type DocForm = "prose" | FigureKind;
/** A new doc alternative before it is added: its Markdown as the file writes it, and what it keeps of the original's words. */
export interface DocCandidate { axis: "form" | "depth"; depth?: "spare"; form: DocForm; why: string; markdown: string; keeps: Keeps; warnings?: string[] }

const PROSE_NAME: Partial<Record<Block["type"], string>> = { paragraph: "Paragraph", bullets: "List", numbered: "Numbered list", quote: "Quote" };
const KIND_NAME = (k: FigureKind) => (k === "callout" ? "Callout" : TEMPLATE_NAME[k] ?? k);

/** The form a run of blocks is: one figure's kind, else text. */
export const formOf = (blocks: readonly Block[]): DocForm => (blocks.length === 1 && blocks[0].type === "figure" ? blocks[0].kind : "prose");

/** A doc alternative's label: the figure kind's name, or what its text is ("Paragraph", "List"); "Spare" for a spare alternative. */
function docLabel(blocks: readonly Block[], axis: Axis = "form", depth?: "spare"): string {
  if (axis === "depth" && depth === "spare") return "Spare";
  const first = blocks[0];
  return cut(first?.type === "figure" ? KIND_NAME(first.kind) : (first && PROSE_NAME[first.type]) ?? "Text", LABEL_MAX);
}

/** The words a reader sees in blocks: text, and a figure's string and number values (never its field names). */
export function factText(blocks: readonly Block[]): string {
  const values = (v: unknown): string[] => (typeof v === "string" ? [v] : typeof v === "number" ? [String(v)] : Array.isArray(v) ? v.flatMap(values) : v && typeof v === "object" ? Object.values(v).flatMap(values) : []);
  return blocks.map((b) => (b.type === "figure" ? values(b.body).join(" ") : b.type === "bullets" || b.type === "numbered" ? b.items.join("\n") : "text" in b ? b.text : "")).join("\n\n");
}

/** Adds doc alternatives to a run of top-level blocks (`from`..`to`, inclusive), making the group on first use, or to the
    group at `from`. Refuses a repeat of an alternative already there and any past 4 in all. `groupId` names a new group. */
export function docAdd(doc: Doc, at: { from: number; to: number; groupId: string }, candidates: DocCandidate[], who: Who):
  { doc: Doc; groupId: string; added: Meta[]; refused: { candidate: DocCandidate; reason: string }[] } {
  const first = doc.blocks[at.from], existing = first?.type === "alternatives" ? first : null;
  const run = existing ? existing.blocks : doc.blocks.slice(at.from, at.to + 1);
  const group: AlternativesBlock = existing ?? { type: "alternatives", id: at.groupId, blocks: run, others: [],
    shown: { id: "a_1", axis: "original", label: docLabel(run), why: "as written", by: "You", trigger: who.trigger, at: who.at, warnings: [] } };
  const others = [...group.others], seen = new Set([markdownOf(group.blocks), ...others.map((o) => o.markdown)]);
  let next = Math.max(num(group.shown.id), ...others.map((o) => num(o.meta.id))) + 1;
  const added: Meta[] = [], refused: { candidate: DocCandidate; reason: string }[] = [];
  for (const c of candidates) {
    if (seen.has(c.markdown)) refused.push({ candidate: c, reason: "same as one already there" });
    else if (others.length + 1 >= MAX_ALTS) refused.push({ candidate: c, reason: `already ${MAX_ALTS} alternatives here; dismiss one first` });
    else {
      const meta: Meta = { id: `a_${next++}`, axis: c.axis, label: docLabel(parseBody(c.markdown).doc.blocks, c.axis, c.depth), why: cut(c.why.trim(), WHY_MAX),
        by: who.by, trigger: who.trigger, at: who.at, keeps: c.keeps, warnings: c.warnings ?? [] };
      others.push({ meta, markdown: c.markdown });
      seen.add(c.markdown);
      added.push(meta);
    }
  }
  if (!added.length) return { doc, groupId: group.id, added, refused };
  const span = existing ? 1 : at.to - at.from + 1;
  const blocks = [...doc.blocks.slice(0, at.from), { ...group, others }, ...doc.blocks.slice(at.from + span)];
  return { doc: { ...doc, blocks }, groupId: group.id, added, refused };
}
