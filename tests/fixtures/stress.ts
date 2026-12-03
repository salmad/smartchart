/* Stress deck (?stress=1 on the review page): every field filled to its limit, within the rules.
   Moved out of the engine's examples unchanged; only tests and the dev review page use it. */
import { CELL_MAX, fieldsFor, MIXED_HALVES, WIDE_CELL_MAX, type FieldDef } from "@/engine/slides/schema";
import type { Chart, Slide, Style, TemplateId } from "@/engine/types";
import { DIAGRAM_EM, frameOf } from "@/engine/components/diagram-frames";
import { AVG_CHAR, TEXT_PAD } from "@/engine/components/diagram-geometry";

/* The claim under test: if a slide passes validate(), it fits. */
const WORDS = ["market", "credit", "the", "growth", "customers", "revenue", "and", "for", "business", "card", "a", "lending", "of", "spend"];
const W = (n: number) => { let t = "", i = 0; while (t.length < n) t += (t ? " " : "") + WORDS[i++ % WORDS.length]; return t.slice(0, n).trim(); };
const TIMES = (n: number) => Array.from({ length: n });
/** A side diagram that fills its frame: boxes 64 high with 40 between them, linked top to bottom, each title as long as
    the estimate lets it be; the last box in the focus tone. */
function sideDiagram(s: Pick<Slide, "template" | "caption" | "notesTitle" | "takeaway">, st: Style): { svg: string } {
  const f = frameOf(s, st), em = DIAGRAM_EM[st].title, w = f.w - 3, n = Math.floor((f.h + 40) / 104);
  const chars = Math.floor((w - 2 * TEXT_PAD - 4) / (AVG_CHAR * em));
  const box = (i: number) => `<g class="box${i === n - 1 ? " tone-focus" : ""}"><rect x="1" y="${1 + i * 104}" width="${w}" height="64" rx="6"/><text class="title" x="${1 + w / 2}" y="${33 + i * 104}" text-anchor="middle" dominant-baseline="central">${W(chars)}</text></g>`;
  const link = (i: number) => `<path class="link" d="M${1 + Math.round(w / 2)} ${65 + i * 104} L${1 + Math.round(w / 2)} ${103 + i * 104}"/>`;
  return { svg: TIMES(n).map((_, i) => box(i) + (i < n - 1 ? link(i) : "")).join("") };
}

/** The limit of a field path for a style, read from the registry so the stress deck follows the schema. */
function max(id: TemplateId, style: Style, ...path: string[]): number {
  let d: Partial<FieldDef> | undefined = { fields: fieldsFor(id, style) };
  for (const k of path) d = d?.fields?.[k] || d?.of?.fields?.[k];
  if (d?.type === "list") d = d.of;
  // A field with no limit gives 0, which W() turns into empty text.
  return (typeof d?.max === "object" ? d.max[style] : d?.max) ?? 0;
}

export function stressFor(st: Style): (Slide & { name: string })[] {
  const c = st === "consulting";
  const frame = (id: TemplateId) => ({
    ...(c ? { kicker: W(40) } : { subtitle: W(max(id, st, "subtitle")) }),
    title: W(max(id, st, "title")), takeaway: W(max(id, st, "takeaway")), footnote: W(110), source: W(110),
  });
  const bars: Chart = { categories: ["Year 1", "Year 2", "Year 3", "Year 4", "Year 5", "Year 6"], format: "£{v}m", series: [
    { name: "Interest income", mark: "bar", color: "neutral", values: [1, 3, 14, 42, 85, 99] }, { name: "Interchange", mark: "bar", color: "focus", values: [1, 2, 11, 36, 80, 95] },
    { name: "Gross margin", mark: "line", color: "contrast", format: "{v}%", values: [12, 24, 31, 36, 38, 40] }] };
  // The notes share 300 characters (60 + 120 + 120), or 200 beside a takeaway (50 + 75 + 75).
  const notes = (n: number, withPoint: boolean, full = false) => TIMES(n).map((_, i) => ({ title: W(28), ...(c ? { text: W(full ? (i ? 120 : 60) : i ? 75 : 50) } : {}), ...(withPoint ? { point: { series: 1, index: i + 2 } } : {}) }));
  const rows = (n: number, noted: boolean) => TIMES(n).map(() => ({ cells: [W(noted ? 40 : 24), noted ? { value: "(1,234)", note: "8% × £10.5k" } : "(1,234)", "12,345", "(34)"] }));
  return [
    { template: "cover", name: "Stress · cover", title: W(max("cover", st, "title")), subtitle: W(max("cover", st, "subtitle")) },
    { template: "section", name: "Stress · section", title: W(max("section", st, "title")), subtitle: W(max("section", st, "subtitle")) },
    { template: "number", name: "Stress · number", number: { value: "€4,000bn".slice(0, 7), caption: W(max("number", st, "number", "caption")) }, footnote: W(110), source: W(110) },
    { template: "quote", name: "Stress · quote", quote: W(max("quote", st, "quote")), who: W(70), footnote: W(110) },
    { template: "chart", name: "Stress · chart + notes", ...frame("chart"), chart: bars, notes: notes(3, false) },
    { template: "chart", name: "Stress · chart full", ...frame("chart"), chart: { categories: TIMES(12).map((_, i) => `Q${i % 4 + 1} ’${27 + (i >> 2)}`), format: "£{v}m",
      series: [{ name: "Base case", mark: "line", color: "focus", area: true, values: TIMES(12).map((_, i) => (i + 1) ** 2) }, { name: "Downside", mark: "line", color: "contrast", dashed: true, values: TIMES(12).map((_, i) => (i + 1) ** 2 * .6) }, { name: "Market", mark: "line", color: "neutral", values: TIMES(12).map((_, i) => 20 + i * 5) }] } },
    { template: "chart", name: "Stress · chart stacked", ...frame("chart"), chart: { stacking: "stacked", categories: TIMES(6).map((_, i) => `Year ${i + 1}`), format: "£{v}m",
      series: [{ name: `${W(22)} 1`, mark: "bar", color: "focus", values: [4, 9, 15, 24, 33, 41] }, { name: `${W(22)} 2`, mark: "bar", color: "neutral", values: [2, 5, 9, 14, 20, 26] },
        { name: `${W(22)} 3`, mark: "bar", color: "contrast", values: [1, 2, 4, 7, 11, 15] }, { name: "Margin", mark: "line", color: "contrast", format: "{v}%", values: [12, 18, 24, 29, 33, 36] }] } },
    { template: "chart", name: "Stress · bars + 3 annotations", ...frame("chart"), chart: { categories: TIMES(6).map((_, i) => `Year ${i + 1}`), format: "£{v}m",
      series: [{ name: "Interest income", mark: "bar", color: "neutral", values: [4, 9, 15, 24, 33, 41] }, { name: "Interchange", mark: "bar", color: "focus", values: [2, 6, 13, 26, 40, 58] }],
      annotations: [{ type: "cagr", from: 0, to: 5 }, { type: "difference", from: 3, to: 5, series: 0 }, { type: "target", value: 50, label: W(16) }] } },
    { template: "chart", name: "Stress · axis break", ...frame("chart"), chart: { categories: TIMES(6).map((_, i) => `Region ${i + 1}`), format: "£{v}m",
      series: [{ name: "Spend", mark: "bar", color: "focus", values: [240, 38, 31, 26, 20, 12] }] } },
    { template: "chart", name: "Stress · waterfall 10", ...frame("chart"), chart: { kind: "waterfall", format: "£{v}m",
      items: [{ label: W(12), value: 120 }, ...TIMES(7).map((_, i) => ({ label: W(12), value: i % 3 === 2 ? -14.5 : 18.5 })), { label: W(12), total: true, value: 183.5 }, { label: W(12), value: -30.5 }] } },
    { template: "chart", name: "Stress · waterfall + notes", ...frame("chart"), notes: notes(3, false), chart: { kind: "waterfall", format: "£{v}m",
      items: [{ label: W(12), value: 120 }, ...TIMES(5).map((_, i) => ({ label: W(12), value: i % 2 ? -21.5 : 34.5, focus: i === 2 })), { label: W(12), total: true }] } },
    { template: "chart", name: "Stress · waterfall below zero", ...frame("chart"), chart: { kind: "waterfall", format: "£{v}m",
      items: [{ label: "Start", value: 4 }, { label: "Loss", value: -9 }, { label: "Low", total: true }, { label: "Raise", value: 12 }, { label: "End", total: true }] } },
    { template: "chart", name: "Stress · timeline 8×16", ...frame("chart"), chart: { kind: "timeline", periods: TIMES(16).map((_, i) => `M${i + 1}`),
      rows: TIMES(8).map((_, i) => ({ label: W(28), start: i, end: Math.min(15, i + 7), focus: i === 3 })),
      milestones: TIMES(4).map((_, i) => ({ label: W(16), at: 2 + i * 4 })) } },
    { template: "chart", name: "Stress · timeline + notes", ...frame("chart"), notes: notes(3, false), chart: { kind: "timeline", periods: TIMES(8).map((_, i) => `Q${i % 4 + 1} ’${27 + (i >> 2)}`),
      rows: TIMES(4).map((_, i) => ({ label: W(20), start: i, end: Math.min(7, i + 3) })), milestones: [{ label: W(16), at: 1 }, { label: W(16), at: 2 }, { label: W(16), at: 6 }] } },
    { template: "chart", name: "Stress · six bars and lines", ...frame("chart"), chart: { categories: TIMES(6).map((_, i) => `Year ${i + 1}`), format: "£{v}m",
      series: [1, 2, 3, 4, 5, 6].map((k) => ({ name: `${W(22)} ${k}`, mark: k <= 3 ? "bar" : "line", color: k === 1 ? "focus" : k === 4 ? "contrast" : "neutral",
        values: [[4, 9, 15, 24, 33, 41], [2, 5, 9, 14, 20, 26], [1, 2, 4, 7, 11, 15], [3, 6, 10, 16, 22, 30], [5, 8, 12, 18, 25, 35], [1, 3, 6, 9, 13, 20]][k - 1] })) } },
    // Below zero: the scale takes in every negative value, bar or line, and keeps them clear of the category labels.
    { template: "chart", name: "Stress · bars + line below zero", ...frame("chart"), chart: { categories: ["2027", "2028", "2029"], format: "£{v}m",
      series: [{ name: "Hub revenue", mark: "bar", color: "neutral", values: [4.2, 11.5, 16.3] }, { name: "Hub EBITDA", mark: "line", color: "focus", values: [-1.9, 0.8, 3.1] }] } },
    { template: "chart", name: "Stress · bars below zero", ...frame("chart"), chart: { categories: TIMES(6).map((_, i) => `Year ${i + 1}`), format: "£{v}m",
      series: [{ name: "EBITDA", mark: "bar", color: "focus", values: [-6.5, -3.2, -0.8, 2.4, 7.1, 12.6] }, { name: "Plan", mark: "line", color: "contrast", dashed: true, values: [-5, -2, 1, 4, 8, 12] }] } },
    { template: "chart", name: "Stress · lines below zero", ...frame("chart"), chart: { categories: TIMES(8).map((_, i) => `Q${i % 4 + 1} ’${27 + (i >> 2)}`), format: "£{v}m",
      series: [{ name: "Net cash flow", mark: "line", color: "focus", values: [-8, -6.5, -4, -1.5, 1, 4.5, 8, 12] }, { name: "Plan", mark: "line", color: "neutral", dashed: true, values: [-6, -4, -2, 0, 2, 4, 6, 8] }] } },
    { template: "chart", name: "Stress · ranked", ...frame("chart"), chart: { kind: "ranked", format: "{v}%",
      ranking: TIMES(c ? 8 : 6).map((_, i) => ({ label: W(30), value: 88 - i * 11, focus: i === 1 })) } },
    { template: "chart", name: "Stress · ranked + notes", ...frame("chart"), notes: notes(3, false), chart: { kind: "ranked", format: "£{v}bn",
      ranking: TIMES(c ? 7 : 6).map((_, i) => ({ label: W(24), value: 1234 - i * 150, focus: i === 0 })) } },
    // Crowded on purpose: clusters of points close together, so every label has to find a clear side.
    { template: "chart", name: "Stress · matrix", ...frame("chart"), chart: { kind: "matrix", axes: { x: W(16), y: W(16) }, quadrants: TIMES(4).map(() => W(16)),
      points: [[22, 70], [30, 62], [18, 58], [70, 36], [78, 30], [62, 42], [84, 78], [48, 56]].map(([x, y], i) => ({ label: W(20), x, y, focus: i === 6 })) } },
    { template: "chart", name: "Stress · matrix + notes", ...frame("chart"), takeaway: undefined, notes: notes(3, false, true), chart: { kind: "matrix", axes: { x: W(16), y: W(16) }, quadrants: TIMES(4).map(() => W(16)),
      points: [[20, 72], [30, 64], [84, 80], [72, 34], [80, 26], [46, 56]].map(([x, y], i) => ({ label: W(20), x, y, focus: i === 2 })) } },
    { template: "pair", name: "Stress · two charts + bullets", ...frame("pair"), takeaway: undefined, halves: TIMES(2).map((_, i) => ({ caption: `${W(30)} · £m`,
      chart: { categories: TIMES(6).map((_, j) => `Year ${j + 1}`), format: "£{v}m", series: [{ name: W(16), mark: "bar", color: i ? "focus" : "neutral", values: [4, 9, 15, 24, 33, 41] },
        { name: `${W(14)} 2`, mark: "bar", color: "neutral", values: [2, 5, 9, 14, 20, 26] }] },
      bullets: TIMES(2).map(() => W(max("pair", st, "halves", "bullets"))) })) },
    { template: "pair", name: "Stress · two charts + takeaway", ...frame("pair"), halves: [
      { caption: `${W(30)} · £m`, chart: { kind: "ranked", format: "{v}%", ranking: TIMES(6).map((_, j) => ({ label: W(20), value: 60 - j * 9, focus: j === 0 })) }, bullets: [W(max("pair", st, "halves", "bullets"))] },
      { caption: `${W(30)} · £m`, chart: { kind: "waterfall", format: "£{v}m", items: [{ label: W(8), value: 120 }, ...TIMES(c ? 4 : 3).map((_, j) => ({ label: W(8), value: j % 2 ? -14.5 : 18.5 })), { label: W(8), total: true }] }, bullets: [W(max("pair", st, "halves", "bullets"))] }] },
    // Mixed halves, while they are off for agents (schema MIXED_HALVES), stay out of the stress deck.
    ...(MIXED_HALVES ? ([
      { template: "pair", name: "Stress · chart + table", ...frame("pair"), takeaway: undefined, halves: [
      { caption: `${W(30)} · £m`, chart: { categories: TIMES(6).map((_, i) => `Y${i + 1}`), format: "£{v}m", series: [{ name: W(16), mark: "bar", color: "neutral", values: [3, 5, 8, 12, 17, 23] }] }, bullets: TIMES(2).map(() => W(max("pair", st, "halves", "bullets"))) },
      { caption: `${W(30)} · £m`, table: { columns: [{ label: W(12) }, { label: W(10) }, { label: W(10) }], rows: TIMES(5).map((_, i) => ({ cells: [W(14), { value: "(1,234)", note: "8% × £10.5k" }, "12,345"], focus: i === 4 })) } }] },
      { template: "pair", name: "Stress · number + points", ...frame("pair"), halves: [
      { number: { value: "€4,000b", caption: W(c ? 80 : 60) } },
      { caption: W(36), points: TIMES(c ? 4 : 3).map(() => W(max("pair", st, "halves", "points"))) }] },
    ] as (Slide & { name: string })[]) : []),
    { template: "summary", name: "Stress · summary + takeaway", ...frame("summary"), points: TIMES(3).map(() => ({ title: W(40), text: W(100) })) },
    { template: "summary", name: "Stress · summary ×4", ...frame("summary"), takeaway: undefined, points: TIMES(4).map(() => ({ title: W(40), text: W(100) })) },
    { template: "table", name: "Stress · table full", ...frame("table"), table: { columns: [{ label: W(26) }, ...TIMES(4).map((_, i) => ({ label: W(12), focus: i === 0 }))],
      rows: c ? [...TIMES(5).map(() => ({ cells: [W(40), { value: "(1,234)", note: "8% × £10.5k" }, "12,345", "(34)", "—"] })), { cells: [W(30), "£179", "£10", "£128", "£95"], style: "total" }]
              : [...TIMES(4).map(() => ({ cells: [W(30), "(1,234)", "12,345", "(34)", "—"] })), { cells: [W(24), "£179", "£10", "£128", "£95"], style: "total" }] } },
    { template: "table", name: "Stress · table + notes", ...frame("table"), notes: notes(3, false), table: { columns: [{ label: W(20) }, ...TIMES(3).map((_, i) => ({ label: W(12), focus: i === 0 }))],
      rows: c ? [...rows(5, false), { cells: [W(24), "£179", "£10", "£128"], style: "total" }] : [...rows(4, false), { cells: [W(24), "£179", "£10", "£128"], style: "total" }] } },
    // A diagram at its limits beside a table: a column of boxes filling the side frame, each title as long as the box holds.
    { template: "table", name: "Stress · table + diagram", ...frame("table"), ...(c ? { notesTitle: W(max("table", st, "notesTitle")) } : {}), diagram: sideDiagram({ template: "table", ...frame("table"), ...(c ? { notesTitle: "x" } : {}) }, st),
      table: { columns: [{ label: W(20) }, ...TIMES(3).map((_, i) => ({ label: W(12), focus: i === 0 }))],
        rows: c ? [...rows(5, false), { cells: [W(24), "£179", "£10", "£128"], style: "total" }] : [...rows(4, false), { cells: [W(24), "£179", "£10", "£128"], style: "total" }] } },
    // A heat grid at 6 columns of short figures, struck cells, an outlined column and a key, with a diagram on its left.
    { template: "table", name: "Stress · heat table + diagram left", ...frame("table"), ...(c ? { notesTitle: W(max("table", st, "notesTitle")) } : {}), diagramSide: "left" as const, diagram: sideDiagram({ template: "table", ...frame("table"), ...(c ? { notesTitle: "x" } : {}) }, st),
      table: { columns: [{ label: W(12) }, ...TIMES(5).map((_, j) => ({ label: W(8), heat: true, ...(j === 0 ? { outline: true } : {}) }))],
        rows: TIMES(c ? 6 : 4).map((_, r) => ({ cells: [W(12), ...TIMES(5).map((_, j) => (j === 0 && r < 2 ? { value: "−£1,234", struck: true } : r === 2 && j === 2 ? "[[£8,888]]" : `£${(r + 1) * (j + 2) * 97}`))] })),
        key: { focus: W(14), struck: W(14), outline: W(14) } } },
    // 2 rows of two one-line bullets (2.7 each) and 2 scored rows (1.15 each) under two short group headings (a column, 0), with icons (8.7).
    { template: "table", name: "Stress · table rich", ...frame("table"), takeaway: undefined, table: {
      columns: [{ label: W(20) }, { label: W(12), icon: "zap" }, { label: W(12), icon: "clock" }, { label: W(12), icon: "users" }],
      rows: [
        { cells: [W(18)], style: "group" },
        ...TIMES(2).map((_, i) => ({ cells: [W(20), { value: "✓", note: W(20) }, { value: "Live", status: true }, { value: W(16), bullets: [W(34), W(34)] }], focus: i === 0 })),
        { cells: [W(18)], style: "group" },
        ...TIMES(2).map(() => ({ cells: [W(20), "✗", { value: "Pilot", status: true }, W(30)] })),
      ] } },
    // Group headings at the budget, in both layouts. Long headings are rows: consulting 2 + 7 rows + takeaway 1.5 = 10.5,
    // pitch 2 + 5 rows = 7. Short ones (18 characters) are a first column and cost nothing: consulting 7 scored rows ×
    // 1.15 + takeaway 1.5 = 9.55 (an 8th row would pass the budget), pitch 6 × 1.15 = 6.9. Pitch takes no takeaway here.
    { template: "table", name: "Stress · table groups as rows", ...frame("table"), ...(c ? {} : { takeaway: undefined }), table: { columns: [{ label: W(20) }, { label: W(12) }, { label: W(12) }],
      rows: [{ cells: [W(30)], style: "group" }, ...TIMES(c ? 4 : 3).map(() => ({ cells: [W(24), "(1,234)", "12,345"] })), { cells: [W(30)], style: "group" }, ...TIMES(c ? 3 : 2).map(() => ({ cells: [W(24), "(1,234)", "12,345"] }))] } },
    { template: "table", name: "Stress · table groups as a column", ...frame("table"), ...(c ? {} : { takeaway: undefined }), table: { columns: [{ label: W(20) }, { label: W(12) }, { label: W(12) }, { label: W(12) }],
      rows: [{ cells: [W(18)], style: "group" }, ...TIMES(c ? 4 : 3).map(() => ({ cells: [W(24), "✓", "✗", "12,345"] })), { cells: [W(18)], style: "group" }, ...TIMES(3).map(() => ({ cells: [W(24), "✗", "✓", "12,345"] }))] } },
    // Header icons over labels too long to sit beside them: every icon goes above, and the budget costs it (1). Consulting
    // 8 rows + 1 + takeaway 1.5 = 10.5; pitch 6 + 1 = 7, no takeaway.
    { template: "table", name: "Stress · table icons above", ...frame("table"), ...(c ? {} : { takeaway: undefined }), table: {
      columns: [{ label: W(20) }, ...["zap", "clock", "users", "wallet"].map((icon) => ({ label: W(20), icon }))],
      rows: TIMES(c ? 8 : 6).map(() => ({ cells: [W(24), "(1,234)", "12,345", "(34)", "£95"] })) } },
    { template: "steps", name: "Stress · steps", ...frame("steps"), steps: TIMES(c ? 5 : 3).map((_, i) => ({ when: "Q3 2027+", title: W(max("steps", st, "steps", "title")), text: W(max("steps", st, "steps", "text")), focus: i === 1 })) },
    { template: "cards", name: "Stress · cards icon ×3", ...frame("cards"), cards: TIMES(3).map(() => c ? { icon: "zap", title: W(24), bullets: TIMES(3).map(() => W(40)) } : { icon: "zap", title: W(22), text: W(50) }) },
    { template: "cards", name: "Stress · cards icon ×4", ...frame("cards"), cards: TIMES(4).map(() => c ? { icon: "zap", title: W(24), bullets: TIMES(2).map(() => W(48)) } : { icon: "zap", title: W(22), text: W(30) }) },
    { template: "cards", name: "Stress · cards value ×4", ...frame("cards"), cards: TIMES(4).map((_, i) => ({ value: "€400bn", title: W(c ? 24 : 22), text: W(c ? 80 : 44), tone: i === 1 ? "focus" : "neutral" })) },
    { template: "cards", name: "Stress · cards framed", ...frame("cards"), framed: true, cards: TIMES(2).map((_, i) => ({ tone: i ? "focus" : "neg", label: W(30), title: W(14),
      ...(c ? { bullets: TIMES(3).map(() => W(48)), facts: TIMES(2).map(() => ({ label: W(14), text: W(38) })) } : { text: W(50) }) })) },
    ...pictures(st, frame, notes),
    // Numbered and plain cards at their limits; a long title wraps to two lines in one card while the others stay short,
    // which is where the shared rows are tested; the grid is four cards two over two; two cards read as two halves.
    { template: "cards", name: "Stress · cards numbered ×3", ...frame("cards"), lead: "number", cards: TIMES(3).map((_, i) => c ? { title: W(i === 1 ? 24 : 10), bullets: TIMES(3).map(() => W(40)) } : { title: W(i === 1 ? 22 : 10), text: W(50) }) },
    { template: "cards", name: "Stress · cards plain ×3", ...frame("cards"), lead: "none", cards: TIMES(3).map((_, i) => c ? { title: W(i === 1 ? 24 : 10), bullets: TIMES(3).map(() => W(40)) } : { title: W(i === 1 ? 22 : 10), text: W(50) }) },
    { template: "cards", name: "Stress · cards grid 2×2", ...frame("cards"), lead: "number", arrange: "grid", cards: TIMES(4).map((_, i) => c ? { title: W(i === 1 ? 24 : 12), bullets: TIMES(2).map(() => W(52)) } : { title: W(i === 1 ? 22 : 12), text: W(44) }) },
    { template: "cards", name: "Stress · cards icon ×2", ...frame("cards"), cards: TIMES(2).map(() => c ? { icon: "zap", title: W(24), bullets: TIMES(3).map(() => W(40)) } : { icon: "zap", title: W(22), text: W(50) }) },
    { template: "table", name: "Stress · table with bars", ...frame("table"), ...(c ? {} : { takeaway: undefined }), table: {
      columns: [{ label: W(20) }, { label: W(12), bars: true, focus: true }, { label: W(12) }, { label: W(12), bars: true }],
      rows: [...TIMES(c ? 6 : 5).map((_, i) => ({ cells: [W(20), `£${[1240, 860, 2310, 415, 1980, 95][i]}k`, "✓", `${[31, 12, 48, 7, 22, 3][i]}%`], ...(i === 2 ? { focus: true } : {}) })),
        ...(c ? [{ cells: ["Total", "£6,900k", "", "100%"], style: "total" as const }] : [])] } },
    // Cards at the room each layout takes (schema checkRules, cards): a takeaway takes one bullet's room on every card.
    { template: "cards", name: "Stress · cards icon ×2, 4 bullets + takeaway", ...frame("cards"), cards: TIMES(2).map(() => c ? { icon: "zap", title: W(24), bullets: TIMES(4).map(() => W(80)) } : { icon: "zap", title: W(22), text: W(50) }) },
    { template: "cards", name: "Stress · cards icon ×2, 5 bullets", ...frame("cards"), takeaway: undefined, cards: TIMES(2).map(() => c ? { icon: "zap", title: W(24), bullets: TIMES(5).map(() => W(80)) } : { icon: "zap", title: W(22), text: W(50) }) },
    { template: "cards", name: "Stress · cards logo ×2, 5 bullets", ...frame("cards"), takeaway: undefined, cards: TIMES(2).map((_, i) => c ? { logo: logo(i), title: W(24), bullets: TIMES(5).map(() => W(80)) } : { logo: logo(i), title: W(22), text: W(50) }) },
    { template: "cards", name: "Stress · cards icon ×3, 3 × 60", ...frame("cards"), takeaway: undefined, cards: TIMES(3).map(() => c ? { icon: "zap", title: W(24), bullets: TIMES(3).map(() => W(60)) } : { icon: "zap", title: W(22), text: W(50) }) },
    { template: "cards", name: "Stress · cards numbered ×3, 3 × 60", ...frame("cards"), takeaway: undefined, lead: "number", cards: TIMES(3).map((_, i) => c ? { title: W(i === 1 ? 24 : 10), bullets: TIMES(3).map(() => W(60)) } : { title: W(i === 1 ? 22 : 10), text: W(50) }) },
    { template: "cards", name: "Stress · cards grid 2×2, 3 bullets", ...frame("cards"), takeaway: undefined, lead: "number", arrange: "grid", cards: TIMES(4).map((_, i) => c ? { title: W(i === 1 ? 24 : 12), bullets: TIMES(3).map(() => W(52)) } : { title: W(i === 1 ? 22 : 12), text: W(44) }) },
    { template: "cards", name: "Stress · cards icon ×4, 2 × 52 + takeaway", ...frame("cards"), cards: TIMES(4).map(() => c ? { icon: "zap", title: W(24), bullets: TIMES(2).map(() => W(52)) } : { icon: "zap", title: W(22), text: W(30) }) },
    { template: "cards", name: "Stress · cards icon ×4, 3 bullets", ...frame("cards"), takeaway: undefined, cards: TIMES(4).map(() => c ? { icon: "zap", title: W(24), bullets: TIMES(3).map(() => W(48)) } : { icon: "zap", title: W(22), text: W(30) }) },
    // Two columns of words are drawn full width; in consulting the second column takes the wide limit.
    { template: "table", name: "Stress · table two columns of words", ...frame("table"), ...(c ? {} : { takeaway: undefined }), table: { columns: [{ label: W(20) }, { label: W(26) }],
      rows: TIMES(c ? 8 : 6).map((_, i) => ({ cells: c ? [W(CELL_MAX), W(WIDE_CELL_MAX)] : [W(24), W(24)], ...(i === 2 ? { focus: true } : {}) })) } },
  ].map((s) => withExhibitHeads(s as Slide & { name: string }, st));
}

/** Charts take a caption at its limit. A table takes one only where its row budget leaves room (the full consulting
    table is already at 10 of 10.5 rows; pitch tables stay plain). A notes heading does not go with a takeaway, so
    the waterfall with notes trades its takeaway for a heading at its limit. */
/* Pictures: the starters' bundled files, so the stress deck needs no network. */
const IMG = "/starters/img/";
const LOGOS = ["ledgerline-logo-731x150", "northwind-logo-861x192", "tally-logo-764x159", "shopwell-logo-797x264", "payroo-logo-796x130", "kiln-logo-453x600", "fieldbook-logo-750x216", "brightdesk-logo-812x190", "harbour-logo-686x122", "quill-logo-352x183", "mosaic-logo-590x161", "lumen-logo-576x96"].map((f) => `${IMG}${f}.png`);
const PHOTOS = ["priya", "tom", "grace", "daniel"].map((n) => `${IMG}${n}-photo-1024x1024.webp`);
const logo = (i: number) => ({ src: LOGOS[i % LOGOS.length] });
function pictures(st: Style, frame: (id: TemplateId) => Partial<Slide>, notes: (n: number, p: boolean, full?: boolean) => Slide["notes"]): (Slide & { name: string })[] {
  const c = st === "consulting", shot = { src: `${IMG}acme-app-screenshot-2400x1500.webp`, alt: W(140) };
  const person = (i: number, photo: boolean) => ({ ...(photo ? { photo: { src: PHOTOS[i % 4] } } : {}), name: W(24), role: W(34), text: W(max("team", st, "people", "text")) });
  const names = (n: number) => TIMES(n).map((_, i) => ({ logo: logo(i), name: `${W(20)} ${i}` }));
  return [
    { template: "image", name: "Stress · picture + notes", ...frame("image"), image: shot, notes: notes(3, false) },
    { template: "image", name: "Stress · photo full", ...frame("image"), image: { src: PHOTOS[0], alt: W(60) } },
    { template: "team", name: "Stress · team ×4", ...frame("team"), takeaway: undefined, people: TIMES(4).map((_, i) => person(i, true)) },
    { template: "team", name: "Stress · team ×6", ...frame("team"), takeaway: undefined, people: TIMES(6).map((_, i) => person(i, true)) },
    { template: "team", name: "Stress · team ×3, no photos + takeaway", ...frame("team"), people: TIMES(3).map((_, i) => person(i, false)) },
    { template: "logos", name: "Stress · logos ×3", ...frame("logos"), logos: names(3) },
    { template: "logos", name: "Stress · logos ×5", ...frame("logos"), takeaway: undefined, logos: names(5) },
    { template: "logos", name: "Stress · logos ×12", ...frame("logos"), logos: names(12) },
    { template: "table", name: "Stress · table with logos", ...frame("table"), ...(c ? {} : { takeaway: undefined }), table: {
      columns: [{ label: W(20) }, { label: W(12), focus: true }, { label: W(12) }, { label: W(12) }],
      rows: TIMES(c ? 6 : 5).map((_, i) => ({ cells: [{ value: `${W(14)} ${i}`, logo: logo(i) }, "£25,000", "✓", "0.9%"], ...(i === 0 ? { focus: true } : {}) })) } },
    { template: "table", name: "Stress · table with header logos", ...frame("table"), ...(c ? {} : { takeaway: undefined }), table: {
      columns: [{ label: W(20) }, ...TIMES(4).map((_, i) => ({ label: `${W(10)} ${i}`, logo: logo(i + 1), focus: i === 0 }))],
      rows: TIMES(c ? 6 : 5).map(() => ({ cells: [W(24), "◕", "◑", "●", "○"] })) } },
    { template: "cards", name: "Stress · cards logo ×3", ...frame("cards"), cards: TIMES(3).map((_, i) => c ? { logo: logo(i), title: W(24), bullets: TIMES(3).map(() => W(40)), tone: i === 1 ? "focus" : "neutral" } : { logo: logo(i), title: W(22), text: W(50) }) },
    { template: "cards", name: "Stress · cards logo ×4", ...frame("cards"), cards: TIMES(4).map((_, i) => c ? { logo: logo(i + 4), title: W(24), bullets: TIMES(2).map(() => W(48)) } : { logo: logo(i + 4), title: W(22), text: W(30) }) },
  ] as (Slide & { name: string })[];
}

function withExhibitHeads(s: Slide & { name: string }, st: Style): Slide & { name: string } {
  const caption = s.template === "chart" || (s.template === "table" && st === "consulting" && s.notes?.length) ? { caption: `${W(max(s.template, st, "caption") - 5)} · £m` } : {};
  // Consulting labels every set of notes, at its longest; pitch only when asked (the waterfall case shows one).
  const label = { notesTitle: W(max(s.template, st, "notesTitle")) };
  if (st === "consulting" && s.notes?.length) return { ...s, ...caption, ...label };
  if (s.name !== "Stress · waterfall + notes") return { ...s, ...caption };
  const { takeaway: _dropped, ...rest } = s;
  return { ...rest, ...caption, ...label };
}
