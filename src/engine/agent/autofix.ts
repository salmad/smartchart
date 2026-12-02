/* Code fixes what has one right answer and reports it (spec 9.4); it never shortens text or changes meaning.
   Idempotent: the write path runs it before and after `auto` choices are resolved. */
import { ICONS, KIND_FIELDS, MENU, NOTE_POINTS } from "../slides/schema.js";
import type { Cell, Chart, Series, Slide, Style, Table } from "../types.js";

/* Autofix reads model output before validation, so any field may hold anything; the slide types describe
   what it expects, and every access is guarded as in a raw object. Extra keys are reached by name. */
type Loose<T> = T & Record<string, unknown>;
type Draft = Loose<Slide>;

const CHART_KEYS = new Set(Object.values(KIND_FIELDS).flat());

const cellText = (c: Cell | null | undefined) => String(c && typeof c === "object" ? c.value : c ?? "").trim();
/** "£1,000" → 1000, "(200)" → -200, "12%" → 12; null when the cell is not a number. */
const num = (c: Cell | null | undefined): number | null => {
  const t = cellText(c), m = t.match(/^\(?[+−-]?[£$€]?(\d[\d,]*(?:\.\d+)?)\s?[%kmbn×x]*\)?$/i);
  return m ? (t.startsWith("(") || /^[−-]/.test(t) ? -1 : 1) * parseFloat(m[1].replace(/,/g, "")) : null;
};

/** Input is the model's slide as parsed JSON; the result is still unvalidated. */
export function autofix(slide: unknown, style: Style): { slide: Slide; fixes: string[] } {
  const fixes: string[] = [];
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return v.trim().replace(/\s+/g, " ").replace(/(\d)\s?percent\b/gi, "$1%").replace(/(^|[\s(])"(\S)/g, "$1“$2").replace(/(\S)"/g, "$1”").replace(/(\w)'(\w)/g, "$1’$2");
    if (Array.isArray(v)) return v.map(walk);
    // A diagram's SVG is markup, not prose: its quotes delimit attributes and its spacing is the agent's.
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null && x !== undefined && x !== "").map(([k, x]) => [k, k === "svg" ? x : walk(x)]));
    return v;
  };
  const out = walk(slide) as Draft;
  if (typeof out.source === "string" && /^source:\s*/i.test(out.source)) { out.source = out.source.replace(/^source:\s*/i, ""); fixes.push("removed 'Source:' prefix"); }
  if (style === "consulting" && MENU[out.template]?.frame !== false && /[^.]\.$/.test(out.title || "")) { out.title = out.title.slice(0, -1); fixes.push("removed title full stop"); }
  if (style === "pitch") delete out.kicker;
  // `focus` is a slide field; models often put it inside the chart or table.
  for (const k of ["chart", "table"]) {
    const box = out[k];
    if (!(box && typeof box === "object" && !Array.isArray(box) && "focus" in box && typeof box.focus !== "boolean")) continue;
    if (out.focus === undefined) out.focus = box.focus as Slide["focus"];
    delete box.focus; fixes.push(`focus: moved from ${k} to the slide`);
  }
  if (out.template === "cards" && Array.isArray(out.cards)) out.cards.forEach((c, i) => {
    if (!c || typeof c !== "object") return;
    if (c.icon && c.icon !== "auto" && !ICONS.includes(c.icon)) { fixes.push(`cards[${i}].icon: auto ("${c.icon}" is not in the icon set)`); c.icon = "auto"; }
    if (!out.framed && c.label !== undefined) { delete c.label; fixes.push(`cards[${i}].label: removed (only framed cards have a label)`); }
    if (style === "pitch" && Array.isArray(c.bullets)) {
      if (!c.text) c.text = c.bullets.join(". ").replace(/\.\./g, ".");
      delete c.bullets; fixes.push(`cards[${i}].bullets: joined into text (pitch cards have text)`);
    }
  });
  // A card row with no lead gets icons, picked by code (the same as icon "auto").
  if (out.template === "cards" && !out.framed && Array.isArray(out.cards) && !out.lead && out.cards.every((c) => c && !c.icon && !c.value && !c.logo)) {
    out.cards.forEach((c) => { c.icon = "auto"; }); fixes.push("cards[].icon: auto (no lead given)");
  }
  // Chart fields written at the slide's top level belong inside `chart` (no slide field shares their names).
  if (out.template === "chart") for (const k of Object.keys(out)) {
    if (!CHART_KEYS.has(k)) continue;
    const chart = (out.chart ||= {}) as Loose<Chart>;
    if (chart[k] === undefined) { chart[k] = out[k]; fixes.push(`${k}: moved into chart`); }
    delete out[k];
  }
  // `items` belong only to a waterfall, `periods`/`rows` only to a timeline, `ranking` only to ranked bars and `points`
  // only to a matrix, so a missing kind is certain.
  if (out.template === "chart" && out.chart && !out.chart.kind && !out.chart.series) {
    const c = out.chart;
    const kind = Array.isArray(c.items) ? "waterfall" : Array.isArray(c.rows) && Array.isArray(c.periods) ? "timeline" : Array.isArray(c.ranking) ? "ranked" : Array.isArray(c.points) ? "matrix" : null;
    if (kind) { out.chart.kind = kind; fixes.push(`chart.kind: ${kind} (inferred from its fields)`); }
  }
  if (out.template === "chart" && out.chart && Array.isArray(out.chart.series)) fixChart(out, out.chart, out.chart.series, fixes);
  if (out.template === "table" && out.table) fixTable(out.table, fixes);
  return { slide: out, fixes };
}

function fixChart(s: Slide, c: Chart, series: Series[], fixes: string[]) {
  const fmt = (x: Series | undefined) => x?.format || c.format || "{v}";
  series.forEach((x, i) => {
    if (x?.mark === "bar" && (x.area || x.dashed)) { delete x.area; delete x.dashed; fixes.push(`chart.series[${i}]: removed area/dashed (bar series)`); }
    if (x && !x.color && s.focus !== "auto") x.color = "neutral";
  });
  const bars = series.filter((x) => x?.mark === "bar");
  if (c.stacking === "stacked" && (bars.length < 2 || new Set(bars.map(fmt)).size > 1)) { c.stacking = "none"; fixes.push("chart.stacking: none (needs 2 or more bar series in one unit)"); }
  if (s.focus !== "auto") {
    const focus = series.map((x, i) => (x?.color === "focus" ? i : -1)).filter((i) => i >= 0);
    focus.slice(1).forEach((i) => { series[i].color = "neutral"; fixes.push(`chart.series[${i}].color: neutral (only one series is the focus)`); });
  }
  // A flat line in the bars' unit is a reference: it becomes a target, labelled once instead of on every point.
  // "auto" marks are still undecided here, so any non-line series may be the bars.
  const barLike = series.filter((x) => x && x.mark !== "line" && x.values?.every((y) => typeof y === "number"));
  const barUnit = barLike[0] && fmt(barLike[0]);
  for (let i = series.length - 1; i >= 0; i--) {
    // Gaps (null) do not count: a plan written only at its year is still one flat reference.
    const x = series[i], v = Array.isArray(x?.values) ? x.values.filter((y) => typeof y === "number") : [];
    const gaps = Array.isArray(x?.values) && x.values.some((y) => y === null);
    if ((x?.mark !== "line" && !gaps) || x.color === "focus" || !barUnit || fmt(x) !== barUnit || !v.length || v.some((y) => y !== v[0])) continue;
    if ((c.annotations || []).length >= 3 || (s.notes || []).some((n) => n?.point?.series === i)) continue;
    (c.annotations ||= []).push({ type: "target", value: v[0], label: String(x.name).replace(/\s*\(.*\)$/, "").slice(0, 16) });
    series.splice(i, 1);
    (s.notes || []).forEach((n) => { if (n?.point && n.point.series > i) n.point.series -= 1; });
    fixes.push(`chart.series[${i}]: a flat reference line, drawn as a target`);
  }
  const allLines = series.length && series.every((x) => x?.mark === "line");
  (s.notes || []).forEach((n, i) => {
    if (!n?.point) return;
    if (!NOTE_POINTS) { delete n.point; fixes.push(`notes[${i}].point: removed (note numbers on the chart are off)`); return; }
    if (allLines || !series[n.point.series] || !(n.point.index >= 0 && n.point.index < (c.categories || []).length)) { delete n.point; fixes.push(`notes[${i}].point: removed (${allLines ? "a chart of only lines has no points" : "it points past the data"})`); }
  });
}

function fixTable(t: Table, fixes: string[]) {
  (t.columns || []).forEach((col, j) => { if (col && "num" in col) { delete col.num; fixes.push(`table.columns[${j}].num: removed (alignment is set by code)`); } });
  const rows = t.rows || [], last = rows.at(-1);
  if (rows.length < 2 || !last || last.style) return;
  const n = (t.columns || []).length;
  const sums = Array.from({ length: n }, (_, j) => j).slice(1).filter((j) => rows.every((r) => num(r.cells?.[j]) !== null));
  const isSum = sums.length > 0 && sums.every((j) => {
    // Every row holds a number in a `sums` column (filtered above).
    const total = rows.slice(0, -1).reduce((sum, r) => sum + (num(r.cells[j]) ?? 0), 0), v = num(last.cells[j]) ?? 0;
    return Math.abs(total - v) <= Math.max(1e-9, Math.abs(v) * 0.01);
  });
  if (/^\s*(total|sum|overall)\b/i.test(cellText(last.cells?.[0])) || isSum) { last.style = "total"; fixes.push(`table.rows[${rows.length - 1}].style: total`); }
}
