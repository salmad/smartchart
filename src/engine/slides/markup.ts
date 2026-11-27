/* A markup field as characters with marks (spec 4.1): hand editing works in plain-text offsets and writes the
   markup string back, so the string stays the truth and the marks keep their place around the text that changed. */
import { emphasis } from "./emphasis.js";

export type Mark = "b" | "i" | "f" | "neg" | "pos" | `link:${string}`;
export interface Char { ch: string; marks: Mark[] }

type Plain = "b" | "i" | "f" | "neg" | "pos";
const ORDER: Plain[] = ["b", "i", "f", "neg", "pos"];
const TOKENS: Record<Plain, [string, string]> = { b: ["**", "**"], i: ["*", "*"], f: ["[[", "]]"], neg: ["[-", "-]"], pos: ["[+", "+]"] };
const LINK = /\[([^\][]+)\]\((https?:\/\/[^\s)]+|#[\w-]+)\)/g;
const open = (m: Mark) => (m.startsWith("link:") ? "[" : TOKENS[m as Plain][0]);
const close = (m: Mark) => (m.startsWith("link:") ? `](${m.slice(5)})` : TOKENS[m as Plain][1]);
// The same pairs md() draws, so a string means the same thing here and on the slide. Bold and italic are emphasis.ts's.
const PAIRS: [Plain, RegExp][] = [["f", /\[\[(.+?)\]\]/g], ["neg", /\[-(.+?)-\]/g], ["pos", /\[\+(.+?)\+\]/g]];

export function parse(markup: string): Char[] {
  const token = new Array<boolean>(markup.length).fill(false);
  const marks = Array.from({ length: markup.length }, () => new Set<Mark>());
  for (const e of emphasis(markup)) {
    for (const [a, b] of [e.open, e.close]) for (let i = a; i < b; i++) token[i] = true;
    for (let i = e.open[1]; i < e.close[0]; i++) marks[i].add(e.mark);
  }
  for (const [mark, re] of PAIRS) for (const m of markup.matchAll(re)) {
    const start = m.index ?? 0, end = start + m[0].length, o = TOKENS[mark][0].length, c = TOKENS[mark][1].length;
    for (let i = start; i < start + o; i++) token[i] = true;
    for (let i = end - c; i < end; i++) token[i] = true;
    for (let i = start + o; i < end - c; i++) marks[i].add(mark);
  }
  // A link keeps its address in the mark, so editing the words around it never loses where it goes.
  for (const m of markup.matchAll(LINK)) {
    const start = m.index ?? 0, end = start + m[0].length, label = start + 1, labelEnd = label + m[1].length;
    for (let i = start; i < label; i++) token[i] = true;
    for (let i = labelEnd; i < end; i++) token[i] = true;
    for (let i = label; i < labelEnd; i++) marks[i].add(`link:${m[2]}`);
  }
  const out: Char[] = [];
  for (let i = 0; i < markup.length; i++) if (!token[i]) out.push({ ch: markup[i], marks: [...ORDER.filter((m) => marks[i].has(m)), ...[...marks[i]].filter((m) => m.startsWith("link:"))] });
  return out;
}

/** Bold and italic never start or end on a space (Markdown would not read `**a **` as bold): a space at the edge of
    such a run is written outside it, which looks the same. Spaces inside a run keep it. */
function edgeSpaces(chars: Char[]): Char[] {
  const out = chars.map((c) => ({ ch: c.ch, marks: c.marks.slice() }));
  const drop = (i: number, m: Mark) => { out[i].marks = out[i].marks.filter((x) => x !== m); };
  for (const m of ["b", "i"] as const) {
    for (let changed = true; changed;) {
      changed = false;
      out.forEach((c, i) => {
        if (!/\s/.test(c.ch) || !c.marks.includes(m)) return;
        if (!out[i - 1]?.marks.includes(m) || !out[i + 1]?.marks.includes(m)) { drop(i, m); changed = true; }
      });
    }
  }
  return out;
}

/** Characters back to markup: a mark opens where a run starts having it and closes where it stops. */
export function serialize(input: Char[]): string {
  const chars = edgeSpaces(input);
  let out = "";
  const opened: Mark[] = [];
  const closeTo = (keep: number) => { while (opened.length > keep) out += close(opened.pop() as Mark); };
  for (const c of chars) {
    let k = 0;
    while (k < opened.length && c.marks.includes(opened[k])) k++;
    closeTo(k);
    for (const m of c.marks) if (!opened.includes(m)) { out += open(m); opened.push(m); }
    out += c.ch;
  }
  closeTo(0);
  return out;
}

export const plainOf = (markup: string): string => parse(markup).map((c) => c.ch).join("");

/** The field's new plain text written into its markup: the changed span takes the marks of the character before it
    (or after it, at the start), the rest keep theirs. */
export function applyText(markup: string, next: string): string {
  const chars = parse(markup), prev = chars.map((c) => c.ch).join("");
  if (prev === next) return markup;
  let p = 0;
  while (p < prev.length && p < next.length && prev[p] === next[p]) p++;
  let s = 0;
  while (s < prev.length - p && s < next.length - p && prev[prev.length - 1 - s] === next[next.length - 1 - s]) s++;
  const inherit = (p > 0 ? chars[p - 1] : chars[prev.length - s])?.marks ?? [];
  const inserted = next.slice(p, next.length - s).split("").map((ch) => ({ ch, marks: inherit.slice() }));
  return serialize([...chars.slice(0, p), ...inserted, ...chars.slice(prev.length - s)]);
}

export function hasMark(markup: string, from: number, to: number, mark: Mark): boolean {
  const [a, b] = from <= to ? [from, to] : [to, from], chars = parse(markup).slice(a, b);
  return chars.length > 0 && chars.every((c) => c.marks.includes(mark));
}

/** Bold or Focus over a plain-text range: on unless every character already has it. */
export function toggle(markup: string, from: number, to: number, mark: Mark): string {
  const [a, b] = from <= to ? [from, to] : [to, from];
  if (a === b) return markup;
  const on = !hasMark(markup, a, b, mark);
  return serialize(parse(markup).map((c, i) => (i < a || i >= b ? c : { ch: c.ch, marks: [...ORDER.filter((m) => (m === mark ? on : c.marks.includes(m))), ...c.marks.filter((m) => m.startsWith("link:"))] })));
}

/** One mark over a span in each of several fields (text selected across table cells): on unless every span has it. */
export function toggleSpans(spans: { markup: string; from: number; to: number }[], mark: Mark): string[] {
  const live = spans.filter((s) => s.from !== s.to);
  const on = !live.length || !live.every((s) => hasMark(s.markup, s.from, s.to, mark));
  return spans.map((s) => {
    if (s.from === s.to) return s.markup;
    const has = hasMark(s.markup, s.from, s.to, mark);
    return has === on ? s.markup : toggle(s.markup, s.from, s.to, mark);
  });
}

/** A link over a plain-text range, or none (`url` null): the range's old link goes, its other marks stay. */
export function setLink(markup: string, from: number, to: number, url: string | null): string {
  const [a, b] = from <= to ? [from, to] : [to, from];
  return serialize(parse(markup).map((c, i) => (i < a || i >= b ? c : { ch: c.ch, marks: [...c.marks.filter((m) => !m.startsWith("link:")), ...(url ? [`link:${url}` as Mark] : [])] })));
}
