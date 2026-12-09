/* A figure kind's card for a doc: what an agent (over MCP, or Occam's own writer) reads before writing that figure. */
import { describe as card } from "../slides/schema.js";
import { BLOCK_STARTERS } from "../starters/index.js";
import { CALLOUT_FIELDS, DOC_LIMITS } from "./validate.js";
import type { FigureKind } from "./types.js";

const DOC_HEAD = ["title", "subtitle", "kicker", "talk"];

/** A figure kind's card for a doc: the slide card without the slide's head, its fields at the doc's limits, and an example from the figure starters. */
export function docCard(kind: FigureKind): { card: unknown; example: unknown } {
  const example = BLOCK_STARTERS.find((b) => b.kind === kind)?.body ?? null;
  if (kind === "callout") return { card: { template: "callout", summary: "A boxed note: what a reader must not miss.", fields: Object.fromEntries(Object.entries(CALLOUT_FIELDS).map(([k, v]) => [k, { type: v.type, description: v.desc, required: !!v.required, ...(v.values ? { values: v.values } : {}), ...(v.max ? { maxChars: v.max } : {}) }])), rules: ["A callout has no caption, source or notes."] }, example };
  const c = card(kind as Parameters<typeof card>[0], "consulting", DOC_LIMITS);
  // A slide's row budget and cell caps are its fixed height; a doc table takes its own height and scrolls.
  const rules = kind === "table" ? c.rules.filter((r) => !/^(Budget|Cells):/.test(r)) : c.rules;
  return { card: { ...c, fields: Object.fromEntries(Object.entries(c.fields).filter(([k]) => !DOC_HEAD.includes(k))), rules: [...rules, "In a doc the figure has no title: its caption says what it shows."] }, example };
}
